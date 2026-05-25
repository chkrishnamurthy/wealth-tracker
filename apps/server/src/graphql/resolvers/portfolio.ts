import type { GraphQLContext } from "../context.js";
import { computeHoldings } from "../../services/portfolio/HoldingCalculator.js";
import type { Quote } from "@portfolio/shared";

async function loadPortfolio(ctx: GraphQLContext, portfolioId: string) {
  const portfolio = await ctx.prisma.portfolio.findFirst({
    where: { id: portfolioId, userId: ctx.userId },
    include: {
      transactions: { orderBy: { executedAt: "desc" } },
    },
  });
  return portfolio;
}

async function buildPortfolioGraph(
  ctx: GraphQLContext,
  portfolio: NonNullable<Awaited<ReturnType<typeof loadPortfolio>>>,
) {
  const symbols = Array.from(
    new Set(portfolio.transactions.map((t) => t.symbol)),
  );
  const quotes = await ctx.market.getQuotes(symbols);
  const quoteMap = new Map<string, Quote | null>(
    symbols.map((s) => [s, quotes.find((q) => q.symbol === s) ?? null]),
  );

  const holdings = computeHoldings(portfolio.transactions, quoteMap);
  const totalValue = holdings.reduce((a, h) => a + h.currentValue, 0);
  const totalInvested = holdings.reduce((a, h) => a + h.invested, 0);
  const dayPnL = holdings.reduce((a, h) => a + h.dayChange, 0);
  const previousDayValue = totalValue - dayPnL;

  const stocks = await ctx.prisma.stock.findMany({
    where: { symbol: { in: symbols } },
  });
  const stockMap = new Map(stocks.map((s) => [s.symbol, s]));

  const enrichedHoldings = holdings.map((h) => ({
    ...h,
    allocationPercent: totalValue > 0 ? (h.currentValue / totalValue) * 100 : 0,
    stock: stockMap.get(h.symbol) ?? {
      symbol: h.symbol,
      name: h.symbol,
      exchange: "UNKNOWN",
      sector: "TECHNOLOGY",
      logoUrl: null,
    },
  }));

  const sectorAggregate = new Map<string, number>();
  for (const h of enrichedHoldings) {
    const sector = h.stock.sector;
    sectorAggregate.set(
      sector,
      (sectorAggregate.get(sector) ?? 0) + h.currentValue,
    );
  }
  const sectorAllocation = Array.from(sectorAggregate.entries()).map(
    ([sector, value]) => ({
      sector,
      value,
      percent: totalValue > 0 ? (value / totalValue) * 100 : 0,
    }),
  );

  return {
    id: portfolio.id,
    name: portfolio.name,
    description: portfolio.description,
    currency: portfolio.currency,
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
      holdingsCount: enrichedHoldings.length,
    },
    holdings: enrichedHoldings,
    transactions: portfolio.transactions.map((t) => ({
      ...t,
      stock: stockMap.get(t.symbol) ?? {
        symbol: t.symbol,
        name: t.symbol,
        exchange: "UNKNOWN",
        sector: "TECHNOLOGY",
        logoUrl: null,
      },
    })),
    sectorAllocation,
  };
}

export const portfolioResolvers = {
  Query: {
    portfolios: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const portfolios = await ctx.prisma.portfolio.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: "asc" },
        include: { transactions: true },
      });
      return Promise.all(portfolios.map((p) => buildPortfolioGraph(ctx, p)));
    },

    portfolio: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      const portfolio = await loadPortfolio(ctx, args.id);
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
          currency: args.input.currency ?? "USD",
        },
        include: { transactions: true },
      });
      return buildPortfolioGraph(ctx, created);
    },

    deletePortfolio: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      await ctx.prisma.portfolio.deleteMany({
        where: { id: args.id, userId: ctx.userId },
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
      const owned = await ctx.prisma.portfolio.findFirst({
        where: { id: args.input.portfolioId, userId: ctx.userId },
        select: { id: true },
      });
      if (!owned) throw new Error("Portfolio not found");

      const tx = await ctx.prisma.transaction.create({
        data: {
          portfolioId: args.input.portfolioId,
          symbol: args.input.symbol.toUpperCase(),
          type: args.input.type,
          quantity: args.input.quantity,
          price: args.input.price,
          fees: args.input.fees ?? 0,
          executedAt: args.input.executedAt ?? new Date(),
          notes: args.input.notes,
        },
      });

      const stock = await ctx.prisma.stock.findUnique({
        where: { symbol: tx.symbol },
      });

      return {
        ...tx,
        stock: stock ?? {
          symbol: tx.symbol,
          name: tx.symbol,
          exchange: "UNKNOWN",
          sector: "TECHNOLOGY",
          logoUrl: null,
        },
      };
    },

    deleteTransaction: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      const tx = await ctx.prisma.transaction.findUnique({
        where: { id: args.id },
        select: { portfolio: { select: { userId: true } } },
      });
      if (!tx || tx.portfolio.userId !== ctx.userId) return false;
      await ctx.prisma.transaction.delete({ where: { id: args.id } });
      return true;
    },
  },
};
