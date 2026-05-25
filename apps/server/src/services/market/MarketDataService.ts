import type { Quote } from "@portfolio/shared";
import { createPubSub } from "graphql-yoga";
import type { IMarketDataProvider } from "./IMarketDataProvider.js";

// Topic-typed pub/sub. Swap createPubSub for a Redis-backed PubSub
// (e.g., @graphql-yoga/redis-event-target) without touching consumers.
export type QuotePubSubEvents = {
  [topic: `quote:${string}`]: [Quote];
};

export class MarketDataService {
  readonly pubsub = createPubSub<QuotePubSubEvents>();
  private latest = new Map<string, Quote>();
  private unsubscribeProvider: (() => void) | null = null;

  constructor(private readonly provider: IMarketDataProvider) {}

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
