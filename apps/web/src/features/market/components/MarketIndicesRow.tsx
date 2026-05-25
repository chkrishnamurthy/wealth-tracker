"use client";

import * as React from "react";
import { useQuery } from "@apollo/client";
import { ArrowUp, ArrowDown } from "lucide-react";
import { MARKET_INDICES_QUERY } from "@/lib/graphql/operations";
import { cn } from "@/lib/utils/cn";

interface MarketIndex {
  symbol: string;
  name: string;
  value: number;
  change: number;
  changePercent: number;
}

const REGIONS = ["US", "Europe", "India", "Currencies", "Crypto", "Futures"];

export function MarketIndicesRow() {
  const { data } = useQuery(MARKET_INDICES_QUERY);
  const indices: MarketIndex[] = data?.marketIndices ?? [];

  return (
    <section className="bg-bg-subtle border-b border-border">
      <div className="mx-auto max-w-7xl px-6 py-4">
        <div className="flex items-center gap-6 mb-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Markets
          </span>
          <nav className="flex items-center gap-1 overflow-x-auto">
            {REGIONS.map((region, i) => (
              <button
                key={region}
                className={cn(
                  "px-3 py-1 rounded-full text-sm whitespace-nowrap",
                  i === 0
                    ? "bg-brand/10 text-brand font-medium"
                    : "text-fg-secondary hover:text-fg-primary hover:bg-bg-base",
                )}
              >
                {region}
              </button>
            ))}
          </nav>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {indices.map((idx) => (
            <IndexCard key={idx.symbol} index={idx} />
          ))}
        </div>
      </div>
    </section>
  );
}

function IndexCard({ index }: { index: MarketIndex }) {
  const isGain = index.changePercent >= 0;
  const Arrow = isGain ? ArrowUp : ArrowDown;
  return (
    <div className="flex items-center gap-3 rounded-lg bg-bg-base px-4 py-2.5 border border-border">
      <div
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-full shrink-0",
          isGain ? "bg-gain-bg text-gain" : "bg-loss-bg text-loss",
        )}
      >
        <Arrow className="h-4 w-4" strokeWidth={2.5} />
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-fg-primary truncate">
            {index.name}
          </span>
          <span
            className={cn(
              "text-sm tabular-nums",
              isGain ? "text-gain" : "text-loss",
            )}
          >
            {isGain ? "+" : ""}
            {index.changePercent.toFixed(2)}%
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3 mt-0.5">
          <span className="text-xs tabular-nums text-fg-secondary">
            {index.value.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
          <span
            className={cn(
              "text-xs tabular-nums",
              isGain ? "text-gain" : "text-loss",
            )}
          >
            {isGain ? "+" : ""}
            {index.change.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
