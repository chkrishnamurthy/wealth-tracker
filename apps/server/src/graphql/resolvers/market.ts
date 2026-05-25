import type { GraphQLContext } from "../context.js";
import type { Quote } from "@portfolio/shared";
import { mergeAsyncIterators } from "../utils/mergeIterators.js";

export const marketResolvers = {
  Query: {
    stock: async (
      _: unknown,
      args: { symbol: string },
      ctx: GraphQLContext,
    ) => {
      return ctx.prisma.stock.findUnique({
        where: { symbol: args.symbol.toUpperCase() },
      });
    },

    searchStocks: async (
      _: unknown,
      args: { query: string; limit?: number },
      ctx: GraphQLContext,
    ) => {
      const q = args.query.trim();
      if (!q) return [];
      return ctx.prisma.stock.findMany({
        where: {
          OR: [
            { symbol: { contains: q.toUpperCase() } },
            { name: { contains: q } },
          ],
        },
        take: args.limit ?? 10,
      });
    },

    quote: async (
      _: unknown,
      args: { symbol: string },
      ctx: GraphQLContext,
    ) => {
      return ctx.market.getQuote(args.symbol.toUpperCase());
    },

    quotes: async (
      _: unknown,
      args: { symbols: string[] },
      ctx: GraphQLContext,
    ) => {
      return ctx.market.getQuotes(args.symbols.map((s) => s.toUpperCase()));
    },

    topMovers: async (
      _: unknown,
      args: { limit?: number },
      ctx: GraphQLContext,
    ) => {
      const all = await ctx.prisma.stock.findMany();
      const quotes = await ctx.market.getQuotes(all.map((s) => s.symbol));
      const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));
      return all
        .slice()
        .sort((a, b) => {
          const qa = quoteMap.get(a.symbol)?.changePercent ?? 0;
          const qb = quoteMap.get(b.symbol)?.changePercent ?? 0;
          return Math.abs(qb) - Math.abs(qa);
        })
        .slice(0, args.limit ?? 8);
    },
  },

  Stock: {
    quote: async (parent: { symbol: string }, _: unknown, ctx: GraphQLContext) => {
      return ctx.market.getQuote(parent.symbol);
    },
  },

  Subscription: {
    quoteUpdated: {
      subscribe: (
        _: unknown,
        args: { symbols: string[] },
        ctx: GraphQLContext,
      ) => {
        const symbols = args.symbols.map((s) => s.toUpperCase());
        const streams = symbols.map((s) =>
          ctx.market.pubsub.subscribe(`quote:${s}`),
        );
        return mergeAsyncIterators(streams);
      },
      resolve: (payload: Quote) => payload,
    },
  },
};
