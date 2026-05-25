import type { Quote } from "@portfolio/shared";

export interface TransactionLike {
  symbol: string;
  type: string;
  quantity: number;
  price: number;
  fees: number;
}

export interface ComputedHolding {
  symbol: string;
  quantity: number;
  avgCostBasis: number;
  invested: number;
  currentValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
  dayChange: number;
  dayChangePercent: number;
}

// Weighted-average cost basis. SELL transactions reduce quantity but do not
// alter avg cost — realized P&L is computed separately if needed.
export function computeHoldings(
  transactions: TransactionLike[],
  quoteBySymbol: Map<string, Quote | null>,
): ComputedHolding[] {
  const bySymbol = new Map<
    string,
    { quantity: number; invested: number }
  >();

  for (const t of transactions) {
    const existing = bySymbol.get(t.symbol) ?? { quantity: 0, invested: 0 };
    if (t.type === "BUY") {
      existing.quantity += t.quantity;
      existing.invested += t.quantity * t.price + t.fees;
    } else if (t.type === "SELL") {
      const avgCost =
        existing.quantity > 0 ? existing.invested / existing.quantity : 0;
      existing.quantity -= t.quantity;
      existing.invested -= t.quantity * avgCost;
      if (existing.quantity < 1e-9) {
        existing.quantity = 0;
        existing.invested = 0;
      }
    }
    bySymbol.set(t.symbol, existing);
  }

  const holdings: ComputedHolding[] = [];
  for (const [symbol, agg] of bySymbol.entries()) {
    if (agg.quantity <= 0) continue;
    const quote = quoteBySymbol.get(symbol) ?? null;
    const price = quote?.price ?? 0;
    const previousClose = quote?.previousClose ?? price;
    const avgCostBasis = agg.invested / agg.quantity;
    const currentValue = agg.quantity * price;
    const unrealizedPnL = currentValue - agg.invested;
    const unrealizedPnLPercent =
      agg.invested > 0 ? (unrealizedPnL / agg.invested) * 100 : 0;
    const dayChange = (price - previousClose) * agg.quantity;
    const dayChangePercent =
      previousClose > 0 ? ((price - previousClose) / previousClose) * 100 : 0;

    holdings.push({
      symbol,
      quantity: agg.quantity,
      avgCostBasis,
      invested: agg.invested,
      currentValue,
      unrealizedPnL,
      unrealizedPnLPercent,
      dayChange,
      dayChangePercent,
    });
  }
  return holdings;
}
