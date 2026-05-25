"use client";

import * as React from "react";
import { useSubscription } from "@apollo/client";
import { QUOTE_UPDATED_SUBSCRIPTION } from "@/lib/graphql/operations";

export interface LiveQuote {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  timestamp: number;
}

// Single subscription per page that fans out updates into a Map keyed by symbol.
// Components read from the Map and only re-render the cells whose symbol ticked.
export function useRealtimeQuotes(symbols: string[]): Map<string, LiveQuote> {
  const [quotes, setQuotes] = React.useState<Map<string, LiveQuote>>(new Map());

  const stableSymbols = React.useMemo(
    () => [...symbols].sort(),
    // Re-subscribe only when the actual set changes, not on every render
    [symbols.join(",")],
  );

  useSubscription(QUOTE_UPDATED_SUBSCRIPTION, {
    variables: { symbols: stableSymbols },
    skip: stableSymbols.length === 0,
    onData: ({ data }) => {
      const q = data.data?.quoteUpdated as LiveQuote | undefined;
      if (!q) return;
      setQuotes((prev) => {
        const next = new Map(prev);
        next.set(q.symbol, q);
        return next;
      });
    },
  });

  return quotes;
}
