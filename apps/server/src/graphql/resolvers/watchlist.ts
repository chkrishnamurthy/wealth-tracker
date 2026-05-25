import type { GraphQLContext } from "../context.js";
import { sectorCodeToEnum } from "../../services/market/sectorMapping.js";

interface AssetWithStock {
  id: string;
  symbol: string;
  name: string;
  exchangeCode: string;
  stock: { sectorCode: string | null } | null;
}

function shapeStockBase(asset: AssetWithStock) {
  return {
    symbol: asset.symbol,
    name: asset.name,
    exchange: asset.exchangeCode,
    sector: sectorCodeToEnum(asset.stock?.sectorCode),
    logoUrl: null,
    _assetId: asset.id,
    _sector: asset.stock?.sectorCode ?? null,
  };
}

async function loadWatchlistGraph(ctx: GraphQLContext, id: string) {
  const wl = await ctx.prisma.watchlist.findFirst({
    where: { id, userId: ctx.userId, deletedAt: null },
    include: {
      items: {
        orderBy: { sortOrder: "asc" },
        include: { asset: { include: { stock: true } } },
      },
    },
  });
  if (!wl) return null;
  return {
    id: wl.id,
    name: wl.name,
    items: wl.items.map((i) => shapeStockBase(i.asset)),
  };
}

export const watchlistResolvers = {
  Query: {
    watchlists: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const lists = await ctx.prisma.watchlist.findMany({
        where: { userId: ctx.userId, deletedAt: null },
        orderBy: { createdAt: "asc" },
        include: {
          items: {
            orderBy: { sortOrder: "asc" },
            include: { asset: { include: { stock: true } } },
          },
        },
      });
      return lists.map((wl) => ({
        id: wl.id,
        name: wl.name,
        items: wl.items.map((i) => shapeStockBase(i.asset)),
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
      const owned = await ctx.prisma.watchlist.findFirst({
        where: { id: args.watchlistId, userId: ctx.userId, deletedAt: null },
        select: { id: true },
      });
      if (!owned) throw new Error("Watchlist not found");

      const symbol = args.symbol.toUpperCase();
      const asset = await ctx.prisma.asset.findFirst({
        where: { symbol, isActive: true },
        select: { id: true },
      });
      if (!asset) throw new Error(`Unknown symbol: ${symbol}`);

      await ctx.prisma.watchlistItem.upsert({
        where: {
          watchlistId_assetId: {
            watchlistId: args.watchlistId,
            assetId: asset.id,
          },
        },
        create: { watchlistId: args.watchlistId, assetId: asset.id },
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
          asset: { symbol },
          watchlist: { userId: ctx.userId },
        },
      });
      return loadWatchlistGraph(ctx, args.watchlistId);
    },
  },
};
