// DataLoaders for common entities. Organized by domain.
// Prevents N+1 queries and provider calls within a single request.

import type { PrismaClient } from "@prisma/client";
import { DataLoader } from "../platform/dataloader/DataLoader.js";
import type { Quote } from "@portfolio/shared";
import type { MarketDataService } from "../services/market/MarketDataService.js";

export interface Loaders {
  userById: DataLoader<string, any>;
  assetById: DataLoader<string, any>;
  quoteBySymbol: DataLoader<string, Quote | null>;
  holdingsByPortfolio: DataLoader<string, any[]>;
}

export function createLoaders(
  prisma: PrismaClient,
  market: MarketDataService,
): Loaders {
  return {
    userById: new DataLoader({
      load: (ids: string[]) =>
        prisma.user.findMany({
          where: { id: { in: ids } },
        }),
    }),

    assetById: new DataLoader({
      load: (ids: string[]) =>
        prisma.asset.findMany({
          where: { id: { in: ids } },
          include: { stock: true, etf: true },
        }),
    }),

    quoteBySymbol: new DataLoader({
      load: (symbols: string[]) => market.getQuotes(symbols),
    }),

    holdingsByPortfolio: new DataLoader({
      load: (portfolioIds: string[]) =>
        prisma.holding
          .findMany({
            where: { portfolioId: { in: portfolioIds } },
            include: { asset: { include: { stock: true } } },
          })
          .then((holdings) => {
            const map = new Map<string, any[]>();
            for (const h of holdings) {
              if (!map.has(h.portfolioId)) map.set(h.portfolioId, []);
              map.get(h.portfolioId)!.push(h);
            }
            return portfolioIds.map((pid: string) => map.get(pid) ?? []);
          }),
    }),
  };
}
