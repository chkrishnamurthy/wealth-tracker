// Service container / dependency injection.
// Wires up all services and makes them available throughout the request lifecycle.

import type { PrismaClient } from "@prisma/client";
import type { Cache } from "./cache/Cache.js";
import type { EventBus } from "./pubsub/EventBus.js";
import type { RateLimiter } from "./ratelimit/RateLimiter.js";
import type { Logger } from "./logging/logger.js";
import type { AuthContext } from "./auth/AuthContext.js";

// Service definitions are minimal stubs; implementations follow.
export interface Services {
  // Core
  logger: Logger;
  cache: Cache;
  eventBus: EventBus;
  rateLimiter: RateLimiter;

  // Market
  marketData: any;

  // Portfolio
  holdings: any;

  // Auth
  auth: AuthContext;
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
  };
}
