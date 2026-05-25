import type { PrismaClient } from "@prisma/client";
import type { MarketDataService } from "../services/market/MarketDataService.js";
import type { HoldingService } from "../services/portfolio/HoldingService.js";

export interface GraphQLContext {
  prisma: PrismaClient;
  market: MarketDataService;
  holdings: HoldingService;
  userId: string;
}

export interface ContextDeps {
  prisma: PrismaClient;
  market: MarketDataService;
  holdings: HoldingService;
  devUserId: string;
}

// Stub auth: every request resolves to the seeded dev user.
// Replace with Clerk JWT verification at the middleware layer.
export function buildContext(deps: ContextDeps): GraphQLContext {
  return {
    prisma: deps.prisma,
    market: deps.market,
    holdings: deps.holdings,
    userId: deps.devUserId,
  };
}
