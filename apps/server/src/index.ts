// Main server bootstrap. Wires up all infrastructure and starts HTTP + WS servers.

import { createServer } from "node:http";
import { createYoga } from "graphql-yoga";
import { useServer } from "graphql-ws/use/ws";
import { WebSocketServer } from "ws";
import { prisma } from "./db/client.js";
import { schema } from "./graphql/schema.js";
import { buildContext } from "./graphql/context.js";

// Platform
import { loadConfig } from "./platform/config/env.js";
import { initLogger, getLogger } from "./platform/logging/logger.js";
import { createCache } from "./platform/cache/Cache.js";
import { createEventBus } from "./platform/pubsub/EventBus.js";
import { RateLimiter } from "./platform/ratelimit/RateLimiter.js";
import { createHealthChecks } from "./platform/healthcheck/health.js";
import { createServiceContainer } from "./platform/container.js";
import { AuthContextImpl } from "./platform/auth/AuthContext.js";
import { InMemoryQueue } from "./platform/queue/Queue.js";

// Domain services
import { MarketDataService } from "./services/market/MarketDataService.js";
import { ProviderRouter } from "./services/market/ProviderRouter.js";
import { MockMarketDataProvider } from "./services/market/MockMarketDataProvider.js";
import { HoldingService } from "./services/portfolio/HoldingService.js";
import { AnalyticsService } from "./services/analytics/AnalyticsService.js";
import { PortfolioService } from "./services/portfolio/PortfolioService.js";
import { WatchlistService } from "./services/watchlist/WatchlistService.js";
import { SubscriptionService } from "./services/subscription/SubscriptionService.js";

// Auth
import { loadKeyRing } from "./auth/jwt/keys.js";
import { JwtService } from "./auth/jwt/jwt.js";
import { PasswordService } from "./auth/services/PasswordService.js";
import { SessionService } from "./auth/services/SessionService.js";
import { RefreshTokenService } from "./auth/services/RefreshTokenService.js";
import { VerificationTokenService } from "./auth/services/VerificationTokenService.js";
import { AuditService } from "./auth/services/AuditService.js";
import { AuthService } from "./auth/services/AuthService.js";
import { OAuthService } from "./auth/services/OAuthService.js";
import { GoogleOAuthProvider } from "./auth/providers/GoogleOAuthProvider.js";
import { BruteForceService } from "./auth/security/bruteForce.js";
import { SuspiciousActivityService } from "./auth/security/suspiciousActivity.js";
import { EncryptionService } from "./auth/security/encryption.js";
import { ConsoleEmailTransport, ResendEmailTransport, type EmailTransport } from "./auth/email/EmailService.js";
import { RateLimitMiddleware } from "./auth/middleware/rateLimit.js";
import { dispatchAuth } from "./auth/routes/router.js";
import { parseCookies, extractBearer } from "./auth/cookies/cookies.js";

// Workers
import { createWorkerHandlers } from "./workers/handlers.js";

const config = loadConfig();
const logger = initLogger(config.logLevel, "server");

async function ensureDevUser() {
  await prisma.user.upsert({
    where: { id: config.auth.devUserId },
    create: {
      id: config.auth.devUserId,
      email: "dev@portfolio.local",
      emailNormalized: "dev@portfolio.local",
      emailVerified: new Date(),
      status: "ACTIVE",
      name: "Dev User",
    },
    update: {},
  });
}

async function main() {
  logger.info("Starting server", { env: config.env, port: config.port });

  try {
    // 1. Bootstrap infrastructure
    await ensureDevUser();

    const cache = await createCache(config.redis.url ?? undefined);
    const eventBus = await createEventBus(config.redis.url ?? undefined);
    const rateLimiter = new RateLimiter(cache);

    // 2. Health checks
    const health = createHealthChecks(prisma, cache, eventBus);
    const ready = await health.ready();
    if (ready.status === "degraded") {
      logger.warn("Server starting in degraded mode", { checks: ready.checks });
    }

    // 3. Market data + providers
    const bootstrapAssets = await prisma.asset.findMany({
      where: { isActive: true, quote: { isNot: null } },
      include: { quote: true },
    });

    const initialState = bootstrapAssets.flatMap((a) =>
      a.quote
        ? [{
            symbol: a.symbol,
            price: Number(a.quote.price),
            previousClose: Number(a.quote.previousClose),
            volume: Number(a.quote.volume),
          }]
        : [],
    );

    const mockProvider = new MockMarketDataProvider(initialState, config.market.tickIntervalMs);
    const providerRouter = new ProviderRouter(cache, logger);
    providerRouter.register({
      id: "mock",
      capabilities: { realtime: true, historical: false, fundamentals: false, websocket: true },
      limits: { requestsPerMinute: 10000, requestsPerDay: 500000, batchSize: 100, maxSymbols: 50 },
      getQuote: mockProvider.getQuote.bind(mockProvider),
      getQuotes: mockProvider.getQuotes.bind(mockProvider),
      start: mockProvider.start.bind(mockProvider),
      stop: mockProvider.stop.bind(mockProvider),
      onTick: mockProvider.onTick.bind(mockProvider),
    });

    const market = new MarketDataService(prisma, mockProvider);
    await market.hydrate();
    market.start();

    const holdings = new HoldingService(prisma);
    const analytics = new AnalyticsService(prisma, cache, market);
    const portfolio = new PortfolioService(prisma, eventBus, analytics, logger);
    const watchlist = new WatchlistService(prisma, eventBus);
    const subscription = new SubscriptionService(eventBus, logger);

    // 4. Auth services
    const keyring = await loadKeyRing({
      jwtPrivateKeyJwk: config.auth.jwtPrivateKeyJwk,
      jwtPrivateKeyJwkPrevious: config.auth.jwtPrivateKeyJwkPrevious,
      env: config.env,
    });
    const jwt = new JwtService(keyring, {
      issuer: config.auth.jwtIssuer,
      audience: config.auth.jwtAudience,
      accessTtlSec: config.auth.jwtAccessTtlSec,
    });
    const passwordSvc = new PasswordService({
      timeCost: config.auth.bcryptOrArgonRounds,
      memoryCostKb: config.auth.argonMemoryKb,
      parallelism: 1,
    });
    const audit = new AuditService(prisma, logger);
    const sessions = new SessionService(prisma, cache, eventBus, logger, {
      sessionTtlSec: config.auth.sessionTtlSec,
      cacheTtlSec: config.auth.sessionCacheTtlSec,
    });
    const refreshTokens = new RefreshTokenService(prisma, sessions, audit, {
      refreshTtlSec: config.auth.jwtRefreshTtlSec,
    });
    const verification = new VerificationTokenService(prisma);
    const bruteForce = new BruteForceService(prisma, audit);
    const suspicious = new SuspiciousActivityService(prisma);
    const encryption = EncryptionService.fromConfig({
      tokenEncKey: config.auth.tokenEncKey,
      tokenEncKid: config.auth.tokenEncKid,
    });
    if (!encryption && config.env === "production") {
      logger.fatal("TOKEN_ENC_KEY_BASE64 is required in production");
      process.exit(1);
    }

    const emailTransport: EmailTransport =
      process.env.RESEND_API_KEY
        ? new ResendEmailTransport(
            process.env.RESEND_API_KEY,
            process.env.EMAIL_FROM ?? "no-reply@portfolio.local",
            logger,
          )
        : new ConsoleEmailTransport(logger);

    const authService = new AuthService(
      prisma,
      passwordSvc,
      jwt,
      sessions,
      refreshTokens,
      verification,
      emailTransport,
      audit,
      bruteForce,
      suspicious,
      {
        appUrl: config.auth.appUrl,
        emailVerifyTtlSec: 60 * 60,
        passwordResetTtlSec: 30 * 60,
      },
    );

    const oauthProviders = new Map();
    if (config.oauth.google.clientId && config.oauth.google.clientSecret) {
      oauthProviders.set(
        "google",
        new GoogleOAuthProvider({
          clientId: config.oauth.google.clientId,
          clientSecret: config.oauth.google.clientSecret,
          redirectUri: config.oauth.google.redirectUri,
        }),
      );
    } else {
      logger.warn("Google OAuth not configured — /auth/oauth/google will 404");
    }
    const oauthService = new OAuthService(
      prisma,
      oauthProviders,
      jwt,
      sessions,
      refreshTokens,
      audit,
      encryption,
    );

    const rateLimitMw = new RateLimitMiddleware(rateLimiter);

    // 5. Service container
    const bootAuthContext = new AuthContextImpl(
      config.auth.devUserId,
      "dev@portfolio.local",
      "ADMIN",
      "boot-session",
      true,
      true,
      prisma,
    );
    const services = createServiceContainer({
      prisma,
      logger,
      cache,
      eventBus,
      rateLimiter,
      marketData: market,
      holdings,
      auth: bootAuthContext,
      sessions,
      authService,
      oauthService,
      audit,
    });

    // 6. Worker queue
    const queue = new InMemoryQueue();
    const workerHandlers = createWorkerHandlers(prisma, analytics, logger);
    for (const [jobType, handler] of Object.entries(workerHandlers)) {
      queue.register(jobType, handler as any);
    }
    await eventBus.subscribe("portfolio.transaction.created", async (payload) => {
      await queue.enqueue("portfolio.analytics.recalc", {
        portfolioId: (payload as any).portfolioId,
      });
    });

    // 7. GraphQL server
    const ctxDeps = {
      prisma,
      market,
      holdings,
      services,
      jwt,
      sessions,
      accessCookieName: config.auth.accessCookieName,
      devFallbackUserId: config.env === "development" ? config.auth.devUserId : null,
    };

    const yoga = createYoga({
      schema,
      context: ({ request }) => buildContext(ctxDeps, requestToIncoming(request)),
      graphqlEndpoint: "/graphql",
      cors: {
        origin: config.cors.origins,
        credentials: config.cors.credentials,
      },
      landingPage: false,
      // GraphQL hardening: disable batching, enforce introspection toggle.
      batching: false,
      graphiql: config.graphql.introspection,
    });

    const httpServer = createServer(async (req, res) => {
      // Mount REST auth router first; everything else falls through to
      // health endpoints and Yoga.
      const authRouterDeps = {
        auth: authService,
        oauth: oauthService,
        sessions,
        jwt,
        rateLimit: rateLimitMw,
        cookies: {
          accessName: config.auth.accessCookieName,
          refreshName: config.auth.refreshCookieName,
          csrfName: config.auth.csrfCookieName,
          domain: config.auth.cookieDomain,
          secure: config.auth.cookieSecure,
          accessTtlSec: config.auth.jwtAccessTtlSec,
          refreshTtlSec: config.auth.jwtRefreshTtlSec,
        },
        parseAuth: {
          jwt,
          sessions,
          prisma,
          accessCookieName: config.auth.accessCookieName,
        },
        appUrl: config.auth.appUrl,
        oauthStateCookieName: "pf_oauth_state",
      };
      const handledByAuth = await dispatchAuth(req, res, authRouterDeps);
      if (handledByAuth) return;

      // Health endpoints.
      if (req.url === "/health/live") {
        const result = await health.live();
        res.writeHead(result.status === "ok" ? 200 : 503, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
        return;
      }
      if (req.url === "/health/ready") {
        const result = await health.ready();
        res.writeHead(result.status === "ok" ? 200 : 503, { "Content-Type": "application/json" });
        res.end(JSON.stringify(result));
        return;
      }

      // Everything else: GraphQL. graphql-yoga's exported handler accepts
      // Node's (req, res) shape directly at runtime; the type signature
      // models the Fetch API request, so we cast.
      return (yoga as unknown as (req: typeof req, res: typeof res) => unknown)(req, res);
    });

    // 8. WebSocket server with auth
    const wsServer = new WebSocketServer({ server: httpServer, path: "/graphql" });

    useServer(
      {
        onConnect: async (ctx) => {
          // graphql-ws gives us the upgrade request via ctx.extra.request.
          const upgradeReq = ctx.extra.request;
          const cookies = parseCookies(upgradeReq.headers.cookie);
          const fromCookie = cookies[config.auth.accessCookieName];
          const headerAuth =
            (ctx.connectionParams?.authorization as string | undefined) ??
            (ctx.connectionParams?.Authorization as string | undefined);
          const token = fromCookie ?? extractBearer(headerAuth ?? undefined);
          if (!token) {
            // In dev we tolerate anonymous connections; in prod we refuse.
            return config.env !== "production";
          }
          try {
            const claims = await jwt.verifyAccess(token);
            const session = await sessions.touch(claims.sid);
            if (!session) return false;
            if (session.user.tokenVersion !== claims.ver) return false;

            // Stash for onSubscribe + onClose.
            (ctx.extra as any).sessionId = claims.sid;
            (ctx.extra as any).userId = claims.sub;

            // Subscribe to session revocation so we can close the socket
            // the moment the session dies (cross-process via Redis pub/sub).
            const unsub = await sessions.onRevoke(claims.sid, () => {
              try {
                ctx.extra.socket.close(4401, "session_revoked");
              } catch {
                // socket may already be closing
              }
            });
            (ctx.extra as any).unsubRevoke = unsub;
            return true;
          } catch {
            return false;
          }
        },
        onClose: async (ctx) => {
          const unsub = (ctx.extra as any).unsubRevoke as (() => Promise<void>) | undefined;
          if (unsub) await unsub();
        },
        execute: (args: any) => args.rootValue.execute(args),
        subscribe: (args: any) => args.rootValue.subscribe(args),
        onSubscribe: async (ctx, _id, params) => {
          const {
            schema: yogaSchema,
            execute,
            subscribe,
            contextFactory,
            parse,
            validate,
          } = yoga.getEnveloped({
            ...ctx,
            req: ctx.extra.request,
            socket: ctx.extra.socket,
            params,
          });

          const args = {
            schema: yogaSchema,
            operationName: params.operationName,
            document: parse(params.query),
            variableValues: params.variables,
            contextValue: await contextFactory(),
            rootValue: { execute, subscribe },
          };
          const errors = validate(args.schema, args.document);
          if (errors.length) return errors;
          return args;
        },
        // graphql-ws 6.x heartbeats are driven by the client; we
        // rely on the TCP keepalive of the `ws` library underneath.
      },
      wsServer,
    );

    // 9. Start
    httpServer.listen(config.port, () => {
      logger.info("Server started", {
        graphqlUrl: `http://localhost:${config.port}/graphql`,
        wsUrl: `ws://localhost:${config.port}/graphql`,
        authBase: `http://localhost:${config.port}/auth`,
      });
    });

    // 10. Graceful shutdown
    const shutdown = async () => {
      logger.info("Shutting down...");
      market.stop();
      await prisma.$disconnect();
      httpServer.close();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (err) {
    logger.fatal("Server startup failed", { err });
    process.exit(1);
  }
}

// graphql-yoga's request adapter passes a Fetch-style Request, but our
// auth helpers want a node:http IncomingMessage. We re-derive the bits
// they need (headers + cookie) into a minimal IncomingMessage-compatible
// shape — full IncomingMessage isn't needed for parseAuth or device ctx.
function requestToIncoming(request: Request): import("node:http").IncomingMessage {
  const headers: Record<string, string> = {};
  request.headers.forEach((v, k) => { headers[k] = v; });
  // Synthesize the minimum that buildDeviceContext/parseAuth need.
  return {
    headers,
    socket: { remoteAddress: headers["x-real-ip"] ?? null } as any,
    method: request.method,
    url: new URL(request.url).pathname + new URL(request.url).search,
  } as unknown as import("node:http").IncomingMessage;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
