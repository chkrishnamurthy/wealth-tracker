import type { Quote } from "@portfolio/shared";

export interface IMarketDataProvider {
  getQuote(symbol: string): Promise<Quote | null>;
  getQuotes(symbols: string[]): Promise<Quote[]>;
  start(): void;
  stop(): void;
  onTick(handler: (quote: Quote) => void): () => void;
}
