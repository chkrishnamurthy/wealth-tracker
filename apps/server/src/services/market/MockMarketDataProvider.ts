import type { Quote } from "@portfolio/shared";
import type { IMarketDataProvider } from "./IMarketDataProvider.js";

// Deterministic seeded base prices so dev sessions feel consistent
const BASE_PRICES: Record<string, number> = {
  AAPL: 192.5,
  MSFT: 432.1,
  GOOGL: 178.2,
  AMZN: 186.3,
  NVDA: 875.4,
  META: 502.8,
  TSLA: 245.6,
  AVGO: 1620.0,
  AMD: 158.9,
  NFLX: 685.2,
  JPM: 198.4,
  V: 282.5,
  MA: 478.3,
  WMT: 80.2,
  XOM: 118.7,
  CVX: 159.8,
  PG: 167.1,
  KO: 62.4,
  PEP: 168.3,
  DIS: 95.6,
};

interface SymbolState {
  price: number;
  previousClose: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
}

export class MockMarketDataProvider implements IMarketDataProvider {
  private state = new Map<string, SymbolState>();
  private handlers = new Set<(quote: Quote) => void>();
  private timer: NodeJS.Timeout | null = null;
  private readonly tickIntervalMs: number;

  constructor(tickIntervalMs = 1500) {
    this.tickIntervalMs = tickIntervalMs;
    for (const [symbol, base] of Object.entries(BASE_PRICES)) {
      this.state.set(symbol, {
        price: base,
        previousClose: base * (1 - (Math.random() * 0.04 - 0.02)),
        dayHigh: base * 1.01,
        dayLow: base * 0.99,
        volume: Math.floor(1_000_000 + Math.random() * 50_000_000),
      });
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), this.tickIntervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  onTick(handler: (quote: Quote) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  async getQuote(symbol: string): Promise<Quote | null> {
    const s = this.state.get(symbol);
    if (!s) return null;
    return this.toQuote(symbol, s);
  }

  async getQuotes(symbols: string[]): Promise<Quote[]> {
    return symbols
      .map((symbol) => {
        const s = this.state.get(symbol);
        return s ? this.toQuote(symbol, s) : null;
      })
      .filter((q): q is Quote => q !== null);
  }

  private tick(): void {
    for (const [symbol, s] of this.state.entries()) {
      // Random walk: drift centered around 0, volatility ~0.3%
      const driftPercent = (Math.random() - 0.5) * 0.006;
      const newPrice = Math.max(0.01, s.price * (1 + driftPercent));
      s.price = newPrice;
      if (newPrice > s.dayHigh) s.dayHigh = newPrice;
      if (newPrice < s.dayLow) s.dayLow = newPrice;
      s.volume += Math.floor(Math.random() * 10_000);

      const quote = this.toQuote(symbol, s);
      for (const handler of this.handlers) {
        try {
          handler(quote);
        } catch {
          // Swallow handler errors to keep ticker alive
        }
      }
    }
  }

  private toQuote(symbol: string, s: SymbolState): Quote {
    const change = s.price - s.previousClose;
    const changePercent = (change / s.previousClose) * 100;
    return {
      symbol,
      price: round(s.price),
      change: round(change),
      changePercent: round(changePercent),
      volume: s.volume,
      dayHigh: round(s.dayHigh),
      dayLow: round(s.dayLow),
      previousClose: round(s.previousClose),
      timestamp: Date.now(),
    };
  }
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
