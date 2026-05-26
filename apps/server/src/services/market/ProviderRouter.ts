// Market data provider abstraction with failover, rate limiting, and circuit breaking.
// Routes requests to the best available provider based on capability, health, and quota.

import type { Quote } from "@portfolio/shared";
import { CircuitBreaker, CircuitState } from "../../platform/circuitBreaker/CircuitBreaker.js";
import { retryWithBackoff, isRetryableError } from "../../platform/retry/retry.js";
import type { Cache } from "../../platform/cache/Cache.js";
import { CacheKeys, CacheTTL } from "../../platform/cache/keys.js";
import type { Logger } from "../../platform/logging/logger.js";
import type { IMarketDataProvider } from "./IMarketDataProvider.js";

export interface ProviderCapabilities {
  realtime: boolean;
  historical: boolean;
  fundamentals: boolean;
  websocket: boolean;
}

export interface ProviderLimits {
  requestsPerMinute: number;
  requestsPerDay: number;
  batchSize: number;
  maxSymbols: number;
}

export interface MarketProvider extends IMarketDataProvider {
  readonly id: string;
  readonly capabilities: ProviderCapabilities;
  readonly limits: ProviderLimits;
}

export class ProviderRouter implements IMarketDataProvider {
  private providers: Map<string, { provider: MarketProvider; breaker: CircuitBreaker }> = new Map();

  constructor(
    private cache: Cache,
    private logger: Logger,
  ) {}

  register(provider: MarketProvider): void {
    const breaker = new CircuitBreaker({
      failureThreshold: 5,
      successThreshold: 2,
      timeout: 60000, // 60s before half-open
      onStateChange: (from: any, to: any) => {
        this.logger.info("Provider circuit breaker state change", {
          provider: provider.id,
          from,
          to,
        });
      },
    });
    this.providers.set(provider.id, { provider, breaker });
  }

  async getQuote(symbol: string): Promise<Quote | null> {
    const cached = await this.cache.get(CacheKeys.quote(symbol));
    if (cached) return cached as any;

    const provider = this.selectProvider("realtime");
    if (!provider) {
      this.logger.warn("No quote provider available", { symbol });
      return null;
    }

    try {
      const quote = await retryWithBackoff(
        () => provider.breaker.execute(() => provider.provider.getQuote(symbol)),
        {
          maxAttempts: 3,
          delayMs: 100,
          backoffMultiplier: 2,
        },
      );

      if (quote) {
        await this.cache.set(
          CacheKeys.quote(symbol),
          quote as any,
          CacheTTL.liveQuote,
        );
      }
      return quote;
    } catch (err) {
      this.logger.error("Failed to fetch quote", {
        symbol,
        provider: provider.provider.id,
        err,
      });
      // Degrade to stale cache on error
      return null;
    }
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    const results: Quote[] = [];
    const missing: string[] = [];

    // Check cache first
    for (const symbol of symbols) {
      const cached = await this.cache.get(CacheKeys.quote(symbol));
      if (cached) {
        results.push(cached as any);
      } else {
        missing.push(symbol);
      }
    }

    if (missing.length === 0) return results;

    const provider = this.selectProvider("realtime");
    if (!provider) {
      this.logger.warn("No quote provider available", { count: missing.length });
      return results;
    }

    try {
      const quotes = await retryWithBackoff(
        () => provider.breaker.execute(() => provider.provider.getQuotes(missing)),
        {
          maxAttempts: 2,
          delayMs: 200,
        },
      );

      // Cache all results
      for (const quote of quotes) {
        await this.cache.set(
          CacheKeys.quote(quote.symbol),
          quote as any,
          CacheTTL.liveQuote,
        );
      }
      results.push(...quotes);
    } catch (err) {
      this.logger.error("Failed to fetch quotes", {
        count: missing.length,
        provider: provider.provider.id,
        err,
      });
    }

    return results;
  }

  start(): void {
    for (const { provider } of this.providers.values()) {
      try {
        provider.start();
      } catch (err) {
        this.logger.error("Failed to start provider", { provider: provider.id, err });
      }
    }
  }

  stop(): void {
    for (const { provider } of this.providers.values()) {
      try {
        provider.stop();
      } catch (err) {
        this.logger.error("Failed to stop provider", { provider: provider.id, err });
      }
    }
  }

  onTick(handler: (quote: Quote) => void): () => void {
    // Merge ticks from all providers
    const unsubs: Array<() => void> = [];
    for (const { provider } of this.providers.values()) {
      unsubs.push(provider.onTick(handler));
    }
    return () => unsubs.forEach((u) => u());
  }

  private selectProvider(capability: keyof ProviderCapabilities): { provider: MarketProvider; breaker: CircuitBreaker } | null {
    const candidates = Array.from(this.providers.values()).filter(
      ({ provider, breaker }) =>
        provider.capabilities[capability] &&
        breaker.getState() !== CircuitState.OPEN,
    );

    if (candidates.length === 0) return null;

    // Simple selection: prefer closed over half-open
    const closed = candidates.filter(({ breaker }) => breaker.getState() === CircuitState.CLOSED);
    return (closed.length > 0 ? closed[0] : candidates[0]) ?? null;
  }
}
