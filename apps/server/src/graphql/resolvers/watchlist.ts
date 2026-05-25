import type { GraphQLContext } from "../context.js";

async function loadWatchlistGraph(ctx: GraphQLContext, id: string) {
  const wl = await ctx.prisma.watchlist.findFirst({
    where: { id, userId: ctx.userId },
    include: { items: { include: { stock: true } } },
  });
  if (!wl) return null;
  return {
    id: wl.id,
    name: wl.name,
    items: wl.items.map((i) => i.stock),
  };
}

export const watchlistResolvers = {
  Query: {
    watchlists: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const lists = await ctx.prisma.watchlist.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: "asc" },
        include: { items: { include: { stock: true } } },
      });
      return lists.map((wl) => ({
        id: wl.id,
        name: wl.name,
        items: wl.items.map((i) => i.stock),
      }));
    },

    watchlist: async (
      _: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => loadWatchlistGraph(ctx, args.id),
  },

  Mutation: {
    createWatchlist: async (
      _: unknown,
      args: { name: string },
      ctx: GraphQLContext,
    ) => {
      const wl = await ctx.prisma.watchlist.create({
        data: { name: args.name, userId: ctx.userId },
      });
      return { id: wl.id, name: wl.name, items: [] };
    },

    addToWatchlist: async (
      _: unknown,
      args: { watchlistId: string; symbol: string },
      ctx: GraphQLContext,
    ) => {
      const symbol = args.symbol.toUpperCase();
      const owned = await ctx.prisma.watchlist.findFirst({
        where: { id: args.watchlistId, userId: ctx.userId },
        select: { id: true },
      });
      if (!owned) throw new Error("Watchlist not found");
      await ctx.prisma.watchlistItem.upsert({
        where: {
          watchlistId_symbol: { watchlistId: args.watchlistId, symbol },
        },
        create: { watchlistId: args.watchlistId, symbol },
        update: {},
      });
      return loadWatchlistGraph(ctx, args.watchlistId);
    },

    removeFromWatchlist: async (
      _: unknown,
      args: { watchlistId: string; symbol: string },
      ctx: GraphQLContext,
    ) => {
      const symbol = args.symbol.toUpperCase();
      await ctx.prisma.watchlistItem.deleteMany({
        where: {
          watchlistId: args.watchlistId,
          symbol,
          watchlist: { userId: ctx.userId },
        },
      });
      return loadWatchlistGraph(ctx, args.watchlistId);
    },
  },
};
