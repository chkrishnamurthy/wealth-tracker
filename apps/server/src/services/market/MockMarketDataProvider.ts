import type { Quote } from "@portfolio/shared";
import type { IMarketDataProvider } from "./IMarketDataProvider.js";

interface SymbolState {
  price: number;
  previousClose: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
}

// In the new schema the provider works in symbol-space (how the outside world
// references securities). The MarketDataService maps symbol <-> assetId at the
// boundary, so this class stays unaware of internal IDs.
export class MockMarketDataProvider implements IMarketDataProvider {
  private state = new Map<string, SymbolState>();
  private handlers = new Set<(quote: Quote) => void>();
  private timer: NodeJS.Timeout | null = null;
  private readonly tickIntervalMs: number;

  constructor(
    initialStates: Array<{ symbol: string; price: number; previousClose: number; volume: number }>,
    tickIntervalMs = 1500,
  ) {
    this.tickIntervalMs = tickIntervalMs;
    for (const init of initialStates) {
      this.state.set(init.symbol, {
        price: init.price,
        previousClose: init.previousClose,
        dayHigh: Math.max(init.price, init.previousClose) * 1.005,
        dayLow: Math.min(init.price, init.previousClose) * 0.995,
        volume: init.volume,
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
      const driftPercent = (Math.random() - 0.5) * 0.006;
      s.price = Math.max(0.01, s.price * (1 + driftPercent));
      if (s.price > s.dayHigh) s.dayHigh = s.price;
      if (s.price < s.dayLow) s.dayLow = s.price;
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
