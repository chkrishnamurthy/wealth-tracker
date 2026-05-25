import type { PrismaClient } from "@prisma/client";
import type { Quote } from "@portfolio/shared";
import { createPubSub } from "graphql-yoga";
import type { IMarketDataProvider } from "./IMarketDataProvider.js";

// Pub/sub topics are symbol-keyed because that's what the GraphQL client passes.
// Internal joins still use assetId; this service owns the symbol <-> assetId map.
export type QuotePubSubEvents = {
  [topic: `quote:${string}`]: [Quote];
};

export class MarketDataService {
  readonly pubsub = createPubSub<QuotePubSubEvents>();
  private latest = new Map<string, Quote>();
  private symbolToAssetId = new Map<string, string>();
  private unsubscribeProvider: (() => void) | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly provider: IMarketDataProvider,
  ) {}

  // Loads the symbol <-> assetId map from the DB and hydrates initial in-memory
  // quotes from the persisted Quote table so resolvers respond instantly even
  // before the mock provider's first tick.
  async hydrate(): Promise<void> {
    const assetsWithQuote = await this.prisma.asset.findMany({
      where: { isActive: true, quote: { isNot: null } },
      include: { quote: true },
    });
    for (const a of assetsWithQuote) {
      this.symbolToAssetId.set(a.symbol, a.id);
      if (a.quote) {
        this.latest.set(a.symbol, {
          symbol: a.symbol,
          price: Number(a.quote.price),
          change: Number(a.quote.change),
          changePercent: Number(a.quote.changePercent),
          volume: Number(a.quote.volume),
          dayHigh: a.quote.dayHigh ? Number(a.quote.dayHigh) : Number(a.quote.price),
          dayLow: a.quote.dayLow ? Number(a.quote.dayLow) : Number(a.quote.price),
          previousClose: Number(a.quote.previousClose),
          timestamp: a.quote.timestamp.getTime(),
        });
      }
    }
  }

  start(): void {
    this.unsubscribeProvider = this.provider.onTick((quote) => {
      this.latest.set(quote.symbol, quote);
      this.pubsub.publish(`quote:${quote.symbol}`, quote);
    });
    this.provider.start();
  }

  stop(): void {
    this.unsubscribeProvider?.();
    this.provider.stop();
  }

  getAssetIdForSymbol(symbol: string): string | undefined {
    return this.symbolToAssetId.get(symbol);
  }

  async getQuote(symbol: string): Promise<Quote | null> {
    const cached = this.latest.get(symbol);
    if (cached) return cached;
    const fresh = await this.provider.getQuote(symbol);
    if (fresh) this.latest.set(symbol, fresh);
    return fresh;
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    const results: Quote[] = [];
    const missing: string[] = [];
    for (const symbol of symbols) {
      const cached = this.latest.get(symbol);
      if (cached) results.push(cached);
      else missing.push(symbol);
    }
    if (missing.length > 0) {
      const fetched = await this.provider.getQuotes(missing);
      for (const q of fetched) this.latest.set(q.symbol, q);
      results.push(...fetched);
    }
    return results;
  }

}
