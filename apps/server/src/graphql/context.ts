import type { IncomingMessage } from "node:http";
import type { PrismaClient } from "@prisma/client";
import type { MarketDataService } from "../services/market/MarketDataService.js";
import type { HoldingService } from "../services/portfolio/HoldingService.js";
import type { Services } from "../platform/container.js";
import type { AuthContext } from "../platform/auth/AuthContext.js";
import { AnonymousAuth } from "../platform/auth/AuthContext.js";
import type { JwtService } from "../auth/jwt/jwt.js";
import type { SessionService } from "../auth/services/SessionService.js";
import { parseAuth } from "../auth/middleware/parseAuth.js";
import { buildDeviceContext, type DeviceContext } from "../auth/security/deviceContext.js";
import type { Loaders } from "./loaders.js";
import { createLoaders } from "./loaders.js";
import { runWithCorrelation, newCorrelationId } from "../platform/logging/correlation.js";

export interface GraphQLContext {
  prisma: PrismaClient;
  market: MarketDataService;
  holdings: HoldingService;
  services: Services;
  loaders: Loaders;
  auth: AuthContext;
  device: DeviceContext;
  // Legacy alias: existing resolvers read `ctx.userId`. Derived from
  // ctx.auth.userId; empty string when anonymous so the existing code
  // paths fall through to "no resource found" rather than crashing.
  userId: string;
}

export interface ContextDeps {
  prisma: PrismaClient;
  market: MarketDataService;
  holdings: HoldingService;
  services: Services;
  jwt: JwtService;
  sessions: SessionService;
  accessCookieName: string;
  // Dev fallback userId — used when no real auth is present and the
  // server is running in development. Lets the existing resolvers keep
  // working pre-frontend-integration. Set to null in non-dev environments.
  devFallbackUserId: string | null;
}

// Build per-request context. Auth is resolved up-front (cheap: cookie +
// JWT verify + Redis hit) so resolvers can synchronously read ctx.auth.
export async function buildContext(
  deps: ContextDeps,
  req: IncomingMessage,
): Promise<GraphQLContext> {
  const auth = await parseAuth(req, {
    jwt: deps.jwt,
    sessions: deps.sessions,
    prisma: deps.prisma,
    accessCookieName: deps.accessCookieName,
  });
  const device = buildDeviceContext(req);

  // Dev convenience: when there's no real auth and we have a fallback
  // user, expose it as the legacy userId field so existing resolvers
  // continue to find data without forcing a full SPA login flow.
  const effectiveUserId = auth.isAuthenticated
    ? auth.userId
    : deps.devFallbackUserId ?? "";

  const correlationId = newCorrelationId();
  return runWithCorrelation(
    { correlationId, userId: effectiveUserId || undefined },
    () => ({
      prisma: deps.prisma,
      market: deps.market,
      holdings: deps.holdings,
      services: deps.services,
      loaders: createLoaders(deps.prisma, deps.market),
      auth: auth ?? AnonymousAuth,
      device,
      userId: effectiveUserId,
    }),
  );
}
