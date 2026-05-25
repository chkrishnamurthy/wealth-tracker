import { Prisma } from "@prisma/client";
import type { GraphQLContext } from "../context.js";
import { sectorCodeToEnum } from "../../services/market/sectorMapping.js";

// Map UI-facing TransactionType enum to Prisma's expanded enum.
const TX_TYPE_MAP: Record<string, string> = {
  BUY: "BUY",
  SELL: "SELL",
  DIVIDEND: "DIVIDEND_REINVEST",
  SPLIT: "SPLIT_ADJUST",
};

const TX_TYPE_MAP_REVERSE: Record<string, string> = {
  BUY: "BUY",
  SELL: "SELL",
  DIVIDEND_REINVEST: "DIVIDEND",
  SPLIT_ADJUST: "SPLIT",
  TRANSFER_IN: "BUY",
  TRANSFER_OUT: "SELL",
  FEE: "SELL",
};

interface AssetWithStock {
  id: string;
  symbol: string;
  name: string;
  exchangeCode: string;
  stock: {
    sectorCode: string | null;
  } | null;
}

// Shapes an Asset+Stock join into the GraphQL Stock type the frontend expects.
function shapeStock(asset: AssetWithStock) {
  return {
    symbol: asset.symbol,
    name: asset.name,
    exchange: asset.exchangeCode,
    sector: sectorCodeToEnum(asset.stock?.sectorCode),
    logoUrl: null,
  };
}

async function buildPortfolioGraph(
  ctx: GraphQLContext,
  portfolio: {
    id: string;
    name: string;
    description: string | null;
    baseCurrency: string;
    createdAt: Date;
  },
) {
  // Read holdings + their assets + stock specializations in a single query
  const holdings = await ctx.prisma.holding.findMany({
    where: { portfolioId: portfolio.id },
    include: { asset: { include: { stock: true } } },
  });

  const symbols = holdings.map((h) => h.asset.symbol);
  const quotes = await ctx.market.getQuotes(symbols);
  const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));

  // Compute live values per holding from materialized cost basis + live quote
  const enriched = holdings.map((h) => {
    const symbol = h.asset.symbol;
    const quote = quoteBySymbol.get(symbol);
    const quantity = Number(h.quantity);
    const avgCost = Number(h.avgCostBasis);
    const invested = Number(h.totalCost);
    const price = quote?.price ?? avgCost;
    const previousClose = quote?.previousClose ?? price;
    const currentValue = quantity * price;
    const unrealizedPnL = currentValue - invested;
    const unrealizedPnLPercent =
      invested > 0 ? (unrealizedPnL / invested) * 100 : 0;
    const dayChange = (price - previousClose) * quantity;
    const dayChangePercent =
      previousClose > 0 ? ((price - previousClose) / previousClose) * 100 : 0;

    return {
      symbol,
      stock: shapeStock(h.asset),
      quantity,
      avgCostBasis: avgCost,
      invested,
      currentValue,
      unrealizedPnL,
      unrealizedPnLPercent,
      dayChange,
      dayChangePercent,
      // allocationPercent filled in below
      allocationPercent: 0,
      _sector: sectorCodeToEnum(h.asset.stock?.sectorCode),
    };
  });

  const totalValue = enriched.reduce((a, h) => a + h.currentValue, 0);
  const totalInvested = enriched.reduce((a, h) => a + h.invested, 0);
  const dayPnL = enriched.reduce((a, h) => a + h.dayChange, 0);
  const previousDayValue = totalValue - dayPnL;

  for (const h of enriched) {
    h.allocationPercent = totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0;
  }

  // Sector allocation (denormalize per portfolio-graph response)
  const sectorTotals = new Map<string, number>();
  for (const h of enriched) {
    sectorTotals.set(h._sector, (sectorTotals.get(h._sector) ?? 0) + h.currentValue);
  }
  const sectorAllocation = Array.from(sectorTotals.entries()).map(
    ([sector, value]) => ({
      sector,
      value,
      percent: totalValue > 0 ? (value / totalValue) * 100 : 0,
    }),
  );

  // Transactions: most recent first, joined with assets
  const txs = await ctx.prisma.transaction.findMany({
    where: { portfolioId: portfolio.id, deletedAt: null },
    orderBy: { executedAt: "desc" },
    include: { asset: { include: { stock: true } } },
  });

  const transactions = txs.map((t) => ({
    id: t.id,
    portfolioId: t.portfolioId,
    symbol: t.asset.symbol,
    stock: shapeStock(t.asset),
    type: TX_TYPE_MAP_REVERSE[t.type] ?? "BUY",
    quantity: Number(t.quantity),
    price: Number(t.price),
    fees: Number(t.fees),
    executedAt: t.executedAt,
    notes: t.notes,
  }));

  return {
    id: portfolio.id,
    name: portfolio.name,
    description: portfolio.description,
    currency: portfolio.baseCurrency,
    createdAt: portfolio.createdAt,
    summary: {
      totalValue,
      totalInvested,
      totalPnL: totalValue - totalInvested,
      totalPnLPercent:
        totalInvested > 0
          ? ((totalValue - totalInvested) / totalInvested) * 100
          : 0,
      dayPnL,
      dayPnLPercent:
        previousDayValue > 0 ? (dayPnL / previousDayValue) * 100 : 0,
      holdingsCount: enriched.length,
    },
    holdings: enriched,
    transactions,
    sectorAllocation,
  };
}

export const portfolioResolvers = {
  Query: {
    portfolios: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const portfolios = await ctx.prisma.portfolio.findMany({
        where: { userId: ctx.userId, deletedAt: null },
        orderBy: { createdAt: "asc" },
      });
      return Promise.all(portfolios.map((p) => buildPortfolioGraph(ctx, p)));
    },

    portfolio: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      const portfolio = await ctx.prisma.portfolio.findFirst({
        where: { id: args.id, userId: ctx.userId, deletedAt: null },
      });
      if (!portfolio) return null;
      return buildPortfolioGraph(ctx, portfolio);
    },
  },

  Mutation: {
    createPortfolio: async (
      _: unknown,
      args: {
        input: { name: string; description?: string; currency?: string };
      },
      ctx: GraphQLContext,
    ) => {
      const created = await ctx.prisma.portfolio.create({
        data: {
          userId: ctx.userId,
          name: args.input.name,
          description: args.input.description,
          baseCurrency: args.input.currency ?? "USD",
        },
      });
      return buildPortfolioGraph(ctx, created);
    },

    deletePortfolio: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      // Soft delete
      await ctx.prisma.portfolio.updateMany({
        where: { id: args.id, userId: ctx.userId },
        data: { deletedAt: new Date() },
      });
      return true;
    },

    addTransaction: async (
      _: unknown,
      args: {
        input: {
          portfolioId: string;
          symbol: string;
          type: string;
          quantity: number;
          price: number;
          fees?: number;
          executedAt?: Date;
          notes?: string;
        };
      },
      ctx: GraphQLContext,
    ) => {
      const portfolio = await ctx.prisma.portfolio.findFirst({
        where: {
          id: args.input.portfolioId,
          userId: ctx.userId,
          deletedAt: null,
        },
        select: { id: true, baseCurrency: true },
      });
      if (!portfolio) throw new Error("Portfolio not found");

      const symbol = args.input.symbol.toUpperCase();
      const asset = await ctx.prisma.asset.findFirst({
        where: { symbol, isActive: true },
        include: { stock: true },
      });
      if (!asset) throw new Error(`Unknown symbol: ${symbol}`);

      const prismaType =
        TX_TYPE_MAP[args.input.type] ?? args.input.type;

      const tx = await ctx.prisma.transaction.create({
        data: {
          portfolioId: portfolio.id,
          assetId: asset.id,
          type: prismaType as "BUY" | "SELL",
          quantity: new Prisma.Decimal(args.input.quantity),
          price: new Prisma.Decimal(args.input.price),
          fees: new Prisma.Decimal(args.input.fees ?? 0),
          currency: portfolio.baseCurrency,
          executedAt: args.input.executedAt ?? new Date(),
          notes: args.input.notes,
        },
      });

      // Recompute the materialized Holding synchronously.
      // Production: enqueue OutboxEvent and let a worker rebuild.
      await ctx.holdings.rebuildHolding(portfolio.id, asset.id);

      return {
        id: tx.id,
        portfolioId: tx.portfolioId,
        symbol: asset.symbol,
        stock: shapeStock(asset),
        type: TX_TYPE_MAP_REVERSE[tx.type] ?? "BUY",
        quantity: Number(tx.quantity),
        price: Number(tx.price),
        fees: Number(tx.fees),
        executedAt: tx.executedAt,
        notes: tx.notes,
      };
    },

    deleteTransaction: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      const tx = await ctx.prisma.transaction.findFirst({
        where: {
          id: args.id,
          portfolio: { userId: ctx.userId },
        },
        select: { id: true, portfolioId: true, assetId: true },
      });
      if (!tx) return false;

      await ctx.prisma.transaction.update({
        where: { id: tx.id },
        data: { deletedAt: new Date() },
      });
      await ctx.holdings.rebuildHolding(tx.portfolioId, tx.assetId);
      return true;
    },
  },
};
