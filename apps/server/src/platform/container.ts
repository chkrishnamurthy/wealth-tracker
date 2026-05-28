// Service container / dependency injection.
// Wires up all services and makes them available throughout the request lifecycle.

import type { PrismaClient } from "@prisma/client";
import type { Cache } from "./cache/Cache.js";
import type { EventBus } from "./pubsub/EventBus.js";
import type { RateLimiter } from "./ratelimit/RateLimiter.js";
import type { Logger } from "./logging/logger.js";
import type { AuthContext } from "./auth/AuthContext.js";
import type { SessionService } from "../auth/services/SessionService.js";
import type { AuthService } from "../auth/services/AuthService.js";
import type { OAuthService } from "../auth/services/OAuthService.js";
import type { AuditService } from "../auth/services/AuditService.js";

// Service container exposed on the GraphQL context. Anything that
// resolvers, route handlers, or workers may need lives here. Keep it
// shallow; nested optionals lead to defensive-coding rot in resolvers.
export interface Services {
  // Core platform
  logger: Logger;
  cache: Cache;
  eventBus: EventBus;
  rateLimiter: RateLimiter;

  // Domain
  marketData: any;
  holdings: any;

  // Auth
  auth: AuthContext;         // legacy boot-time placeholder; per-request
                             // resolvers should prefer ctx.auth
  sessions: SessionService;
  authService: AuthService;
  oauthService: OAuthService;
  audit: AuditService;
}

export interface ServiceDeps {
  prisma: PrismaClient;
  logger: Logger;
  cache: Cache;
  eventBus: EventBus;
  rateLimiter: RateLimiter;
  marketData: any;
  holdings: any;
  auth: AuthContext;
  sessions: SessionService;
  authService: AuthService;
  oauthService: OAuthService;
  audit: AuditService;
}

export function createServiceContainer(deps: ServiceDeps): Services {
  return {
    logger: deps.logger,
    cache: deps.cache,
    eventBus: deps.eventBus,
    rateLimiter: deps.rateLimiter,
    marketData: deps.marketData,
    holdings: deps.holdings,
    auth: deps.auth,
    sessions: deps.sessions,
    authService: deps.authService,
    oauthService: deps.oauthService,
    audit: deps.audit,
  };
}
