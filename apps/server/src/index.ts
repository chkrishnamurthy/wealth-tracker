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

// Services
import { MarketDataService } from "./services/market/MarketDataService.js";
import { ProviderRouter } from "./services/market/ProviderRouter.js";
import { MockMarketDataProvider } from "./services/market/MockMarketDataProvider.js";
import { HoldingService } from "./services/portfolio/HoldingService.js";
import { AnalyticsService } from "./services/analytics/AnalyticsService.js";
import { PortfolioService } from "./services/portfolio/PortfolioService.js";
import { WatchlistService } from "./services/watchlist/WatchlistService.js";
import { SubscriptionService } from "./services/subscription/SubscriptionService.js";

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

    // 2. Setup health checks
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

    // 4. Auth context
    const authContext = new AuthContextImpl(config.auth.devUserId, "dev@portfolio.local", ["user"]);

    // 5. Service container
    const services = createServiceContainer({
      prisma,
      logger,
      cache,
      eventBus,
      rateLimiter,
      marketData: market,
      holdings,
      auth: authContext,
    });

    // 6. Worker queue
    const queue = new InMemoryQueue();
    const workerHandlers = createWorkerHandlers(prisma, analytics, logger);

    for (const [jobType, handler] of Object.entries(workerHandlers)) {
      queue.register(jobType, handler as any);
    }

    // Subscribe to events and enqueue jobs
    await eventBus.subscribe("portfolio.transaction.created", async (payload) => {
      await queue.enqueue("portfolio.analytics.recalc", {
        portfolioId: (payload as any).portfolioId,
      });
    });

    // 7. GraphQL server
    const yoga = createYoga({
      schema,
      context: () =>
        buildContext({
          prisma,
          market,
          holdings,
          services,
          devUserId: config.auth.devUserId,
        }),
      graphqlEndpoint: "/graphql",
      cors: {
        origin: config.cors.origins,
        credentials: config.cors.credentials,
      },
      landingPage: false,
    });

    const httpServer = createServer(yoga);

    // 8. WebSocket server
    const wsServer = new WebSocketServer({
      server: httpServer,
      path: "/graphql",
    });

    useServer(
      {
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
      },
      wsServer,
    );

    // 9. Health check routes
    httpServer.on("request", (req, res) => {
      if (req.url === "/health/live") {
        health.live().then((result) => {
          res.writeHead(result.status === "ok" ? 200 : 503);
          res.end(JSON.stringify(result));
        });
      } else if (req.url === "/health/ready") {
        health.ready().then((result) => {
          res.writeHead(result.status === "ok" ? 200 : 503);
          res.end(JSON.stringify(result));
        });
      }
    });

    // 10. Start server
    httpServer.listen(config.port, () => {
      logger.info("Server started", {
        graphqlUrl: `http://localhost:${config.port}/graphql`,
        wsUrl: `ws://localhost:${config.port}/graphql`,
      });
    });

    // 11. Graceful shutdown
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

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
