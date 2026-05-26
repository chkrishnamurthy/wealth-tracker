// Analytics service. Computes portfolio metrics on-demand with caching.
// Handles P&L, allocation, performance, and risk calculations.

import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import type { Cache } from "../../platform/cache/Cache.js";
import { CacheKeys, CacheTTL } from "../../platform/cache/keys.js";
import type { MarketDataService } from "../market/MarketDataService.js";

export interface PortfolioMetrics {
  totalValue: number;
  totalCost: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
  realizedPnL: number;
  dayPnL: number;
  dayPnLPercent: number;
  holdingsCount: number;
}

export interface HoldingMetrics {
  symbol: string;
  quantity: number;
  avgCostBasis: number;
  totalCost: number;
  currentValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
  dayChange: number;
  dayChangePercent: number;
  allocationPercent: number;
}

export interface AllocationByAsset {
  symbol: string;
  value: number;
  percent: number;
}

export class AnalyticsService {
  constructor(
    private prisma: PrismaClient,
    private cache: Cache,
    private market: MarketDataService,
  ) {}

  async getPortfolioMetrics(portfolioId: string, version: number): Promise<PortfolioMetrics | null> {
    const cacheKey = CacheKeys.portfolioMetrics(portfolioId, version);
    const cached = await this.cache.get(cacheKey);
    if (cached) return cached as any;

    // Compute from holdings + current quotes
    const holdings = await this.prisma.holding.findMany({
      where: { portfolioId },
      include: { asset: true },
    });

    if (holdings.length === 0) {
      const empty: PortfolioMetrics = {
        totalValue: 0,
        totalCost: 0,
        unrealizedPnL: 0,
        unrealizedPnLPercent: 0,
        realizedPnL: 0,
        dayPnL: 0,
        dayPnLPercent: 0,
        holdingsCount: 0,
      };
      await this.cache.set(cacheKey, empty, CacheTTL.portfolioMetrics);
      return empty;
    }

    const symbols = holdings.map((h) => h.asset.symbol);
    const quotes = await this.market.getQuotes(symbols);
    const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));

    let totalValue = 0;
    let totalCost = 0;
    let unrealizedPnL = 0;
    let dayPnL = 0;
    let previousDayValue = 0;

    for (const h of holdings) {
      const symbol = h.asset.symbol;
      const quote = quoteBySymbol.get(symbol);
      const qty = Number(h.quantity);
      const cost = Number(h.totalCost);
      const price = quote?.price ?? Number(h.avgCostBasis);
      const previousClose = quote?.previousClose ?? price;

      const value = qty * price;
      const pnl = value - cost;
      const dayChange = qty * (price - previousClose);

      totalValue += value;
      totalCost += cost;
      unrealizedPnL += pnl;
      dayPnL += dayChange;
      previousDayValue += qty * previousClose;
    }

    const realizedPnL = holdings.reduce((sum, h) => sum + Number(h.realizedPnL), 0);
    const dayPnLPercent = previousDayValue > 0 ? (dayPnL / previousDayValue) * 100 : 0;
    const unrealizedPnLPercent = totalCost > 0 ? (unrealizedPnL / totalCost) * 100 : 0;

    const metrics: PortfolioMetrics = {
      totalValue,
      totalCost,
      unrealizedPnL,
      unrealizedPnLPercent,
      realizedPnL,
      dayPnL,
      dayPnLPercent,
      holdingsCount: holdings.length,
    };

    await this.cache.set(cacheKey, metrics as any, CacheTTL.portfolioMetrics);
    return metrics;
  }

  async getHoldingMetrics(portfolioId: string, assetId: string): Promise<HoldingMetrics | null> {
    const holding = await this.prisma.holding.findUnique({
      where: { portfolioId_assetId: { portfolioId, assetId } },
      include: { asset: true },
    });

    if (!holding) return null;

    const quote = await this.market.getQuote(holding.asset.symbol);
    const qty = Number(holding.quantity);
    const cost = Number(holding.totalCost);
    const avgCost = Number(holding.avgCostBasis);
    const price = quote?.price ?? avgCost;
    const previousClose = quote?.previousClose ?? price;

    const value = qty * price;
    const unrealizedPnL = value - cost;
    const dayChange = qty * (price - previousClose);

    // Allocation percent computed by caller
    return {
      symbol: holding.asset.symbol,
      quantity: qty,
      avgCostBasis: avgCost,
      totalCost: cost,
      currentValue: value,
      unrealizedPnL,
      unrealizedPnLPercent: cost > 0 ? (unrealizedPnL / cost) * 100 : 0,
      dayChange,
      dayChangePercent: previousClose > 0 ? (dayChange / (qty * previousClose)) * 100 : 0,
      allocationPercent: 0, // Filled in by caller
    };
  }

  async getAllocationByAsset(portfolioId: string): Promise<AllocationByAsset[]> {
    const metrics = await this.getPortfolioMetrics(portfolioId, 1); // Version stub
    if (!metrics) return [];

    const holdings = await this.prisma.holding.findMany({
      where: { portfolioId },
      include: { asset: true },
    });

    const symbols = holdings.map((h) => h.asset.symbol);
    const quotes = await this.market.getQuotes(symbols);
    const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));

    return holdings.map((h) => {
      const quote = quoteBySymbol.get(h.asset.symbol);
      const price = quote?.price ?? Number(h.avgCostBasis);
      const value = Number(h.quantity) * price;
      return {
        symbol: h.asset.symbol,
        value,
        percent: metrics.totalValue > 0 ? (value / metrics.totalValue) * 100 : 0,
      };
    });
  }

  // Invalidate portfolio metrics by bumping version
  async invalidatePortfolioMetrics(portfolioId: string): Promise<void> {
    const key = CacheKeys.portfolioVersion(portfolioId);
    const current = ((await this.cache.get(key)) as number | null) ?? 0;
    await this.cache.set(key, current + 1);
  }
}
