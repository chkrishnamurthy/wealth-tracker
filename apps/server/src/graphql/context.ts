import type { PrismaClient } from "@prisma/client";
import type { MarketDataService } from "../services/market/MarketDataService.js";

export interface GraphQLContext {
  prisma: PrismaClient;
  market: MarketDataService;
  userId: string;
}

export interface ContextDeps {
  prisma: PrismaClient;
  market: MarketDataService;
  devUserId: string;
}

// Stub auth: every request resolves to the seeded dev user.
// Replace with Clerk JWT verification at the middleware layer.
export function buildContext(deps: ContextDeps): GraphQLContext {
  return {
    prisma: deps.prisma,
    market: deps.market,
    userId: deps.devUserId,
  };
}
