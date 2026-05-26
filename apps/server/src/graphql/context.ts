import type { PrismaClient } from "@prisma/client";
import type { MarketDataService } from "../services/market/MarketDataService.js";
import type { HoldingService } from "../services/portfolio/HoldingService.js";
import type { Services } from "../platform/container.js";
import type { Loaders } from "./loaders.js";
import { createLoaders } from "./loaders.js";
import { runWithCorrelation, newCorrelationId } from "../platform/logging/correlation.js";

export interface GraphQLContext {
  prisma: PrismaClient;
  market: MarketDataService;
  holdings: HoldingService;
  userId: string;
  services: Services;
  loaders: Loaders;
}

export interface ContextDeps {
  prisma: PrismaClient;
  market: MarketDataService;
  holdings: HoldingService;
  services: Services;
  devUserId: string;
}

// Build per-request context with correlation, loaders, and services wired in.
export function buildContext(deps: ContextDeps): GraphQLContext {
  const correlationId = newCorrelationId();

  return runWithCorrelation(
    { correlationId, userId: deps.devUserId },
    () => ({
      prisma: deps.prisma,
      market: deps.market,
      holdings: deps.holdings,
      userId: deps.devUserId,
      services: deps.services,
      loaders: createLoaders(deps.prisma, deps.market),
    }),
  );
}
