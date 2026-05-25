import type { GraphQLContext } from "../context.js";
import type { Quote } from "@portfolio/shared";
import { mergeAsyncIterators } from "../utils/mergeIterators.js";
import { generateHistory } from "../../services/market/HistoryGenerator.js";
import { sectorCodeToEnum } from "../../services/market/sectorMapping.js";

// Synthetic market indices. Production: backed by a real index feed.
const INDICES = [
  { symbol: "SPX", name: "S&P 500", baseValue: 5635.42 },
  { symbol: "DJI", name: "Dow Jones", baseValue: 41250.18 },
  { symbol: "IXIC", name: "Nasdaq", baseValue: 17890.36 },
  { symbol: "RUT", name: "Russell 2000", baseValue: 2218.55 },
];

function indexTick(base: number, seed: string) {
  const bucket = Math.floor(Date.now() / 60000);
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  h = (h ^ bucket) >>> 0;
  const driftPct = (h % 400) / 10000 - 0.02;
  const value = base * (1 + driftPct);
  const change = value - base;
  return {
    value: Math.round(value * 100) / 100,
    change: Math.round(change * 100) / 100,
    changePercent: Math.round(driftPct * 100 * 100) / 100,
  };
}

interface AssetWithStock {
  id: string;
  symbol: string;
  name: string;
  exchangeCode: string;
  stock: { sectorCode: string | null } | null;
}

function shapeStock(asset: AssetWithStock) {
  return {
    symbol: asset.symbol,
    name: asset.name,
    exchange: asset.exchangeCode,
    sector: sectorCodeToEnum(asset.stock?.sectorCode),
    logoUrl: null,
  };
}

// Returns a partial Stock that the type-level resolvers can extend.
// Inner fields like marketCap, peRatio, etc. resolve via field resolvers below.
function shapeFullStockBase(asset: AssetWithStock & { id: string }) {
  return {
    ...shapeStock(asset),
    _assetId: asset.id,
    _sector: asset.stock?.sectorCode ?? null,
  };
}

export const marketResolvers = {
  Query: {
    stock: async (
      _: unknown,
      args: { symbol: string },
      ctx: GraphQLContext,
    ) => {
      const asset = await ctx.prisma.asset.findFirst({
        where: { symbol: args.symbol.toUpperCase(), isActive: true },
        include: { stock: true },
      });
      if (!asset) return null;
      return shapeFullStockBase(asset);
    },

    searchStocks: async (
      _: unknown,
      args: { query: string; limit?: number },
      ctx: GraphQLContext,
    ) => {
      const q = args.query.trim();
      if (!q) return [];
      const assets = await ctx.prisma.asset.findMany({
        where: {
          isActive: true,
          OR: [
            { symbol: { contains: q.toUpperCase() } },
            { name: { contains: q, mode: "insensitive" } },
          ],
        },
        include: { stock: true },
        take: args.limit ?? 10,
      });
      return assets.map(shapeFullStockBase);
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
      const all = await ctx.prisma.asset.findMany({
        where: { type: "STOCK", isActive: true },
        include: { stock: true },
      });
      const quotes = await ctx.market.getQuotes(all.map((a) => a.symbol));
      const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));
      return all
        .slice()
        .sort((a, b) => {
          const qa = quoteBySymbol.get(a.symbol)?.changePercent ?? 0;
          const qb = quoteBySymbol.get(b.symbol)?.changePercent ?? 0;
          return Math.abs(qb) - Math.abs(qa);
        })
        .slice(0, args.limit ?? 8)
        .map(shapeFullStockBase);
    },

    marketIndices: async () => {
      return INDICES.map((idx) => {
        const tick = indexTick(idx.baseValue, idx.symbol);
        return {
          symbol: idx.symbol,
          name: idx.name,
          value: tick.value,
          change: tick.change,
          changePercent: tick.changePercent,
        };
      });
    },
  },

  Stock: {
    quote: async (
      parent: { symbol: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => ctx.market.getQuote(parent.symbol),

    history: async (
      parent: { symbol: string },
      args: { range: string },
      ctx: GraphQLContext,
    ) => {
      const quote = await ctx.market.getQuote(parent.symbol);
      const price = quote?.price ?? 100;
      return generateHistory(
        parent.symbol,
        args.range as Parameters<typeof generateHistory>[1],
        price,
      );
    },

    peers: async (
      parent: { symbol: string; sector: string; _sector?: string | null },
      _: unknown,
      ctx: GraphQLContext,
    ) => {
      // Find stocks in the same GICS sector code
      const sectorCode = parent._sector;
      if (!sectorCode) return [];
      const assets = await ctx.prisma.asset.findMany({
        where: {
          type: "STOCK",
          isActive: true,
          symbol: { not: parent.symbol },
          stock: { sectorCode },
        },
        include: { stock: true },
        take: 6,
      });
      return assets.map(shapeFullStockBase);
    },

    // Per-stock numeric/text fields resolve via lazy lookup. Avoids loading
    // the heavy Stock specialization on list queries (e.g. searchStocks)
    // unless the client actually selects them.
    marketCap: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "marketCap"),
    peRatio: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "peRatio"),
    dividendYield: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "dividendYield"),
    yearHigh: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "yearHigh"),
    yearLow: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "yearLow"),
    avgVolume: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "avgVolume"),
    founded: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "founded"),
    employees: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "employees"),
    website: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "website"),
    description: async (
      parent: { symbol: string; _assetId?: string },
      _: unknown,
      ctx: GraphQLContext,
    ) => loadStockField(ctx, parent, "description"),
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

// Per-request memoization cache for Stock specialization lookups.
// In production this would be a DataLoader.
const STOCK_CACHE_KEY = Symbol("stockSpecCache");
type StockSpec = {
  marketCap: number | null;
  peRatio: number | null;
  dividendYield: number | null;
  yearHigh: number | null;
  yearLow: number | null;
  avgVolume: number | null;
  founded: number | null;
  employees: number | null;
  website: string | null;
  description: string | null;
};

async function loadStockField(
  ctx: GraphQLContext,
  parent: { symbol: string; _assetId?: string },
  field: keyof StockSpec,
) {
  const cacheBag = ctx as unknown as Record<symbol, Map<string, StockSpec>>;
  let cache = cacheBag[STOCK_CACHE_KEY];
  if (!cache) {
    cache = new Map();
    cacheBag[STOCK_CACHE_KEY] = cache;
  }
  const key = parent._assetId ?? parent.symbol;
  let spec = cache.get(key);
  if (!spec) {
    const asset = parent._assetId
      ? await ctx.prisma.asset.findUnique({
          where: { id: parent._assetId },
          include: { stock: true },
        })
      : await ctx.prisma.asset.findFirst({
          where: { symbol: parent.symbol, isActive: true },
          include: { stock: true },
        });
    const s = asset?.stock;
    spec = {
      marketCap: s?.marketCap ? Number(s.marketCap) : null,
      peRatio: s?.peRatio ? Number(s.peRatio) : null,
      dividendYield: s?.dividendYield ? Number(s.dividendYield) : null,
      yearHigh: s?.yearHigh ? Number(s.yearHigh) : null,
      yearLow: s?.yearLow ? Number(s.yearLow) : null,
      avgVolume: s?.avgVolume ? Number(s.avgVolume) : null,
      founded: s?.founded ?? null,
      employees: s?.employees ?? null,
      website: s?.website ?? null,
      description: s?.description ?? null,
    };
    cache.set(key, spec);
  }
  return spec[field];
}
