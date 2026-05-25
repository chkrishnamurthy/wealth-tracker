"use client";

import * as React from "react";
import Link from "next/link";
import { X, TrendingDown, TrendingUp } from "lucide-react";
import { TickerBadge } from "@/components/data-display/TickerBadge";
import { ChangePill } from "@/components/data-display/ChangePill";
import { cn } from "@/lib/utils/cn";

interface Stock {
  symbol: string;
  name: string;
}

interface Quote {
  price: number;
  change: number;
  changePercent: number;
}

interface WatchlistRowProps {
  stock: Stock;
  quote: Quote | null;
  onRemove?: () => void;
}

function formatPrice(value: number): string {
  return "$" + value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSignedChange(value: number): string {
  const sign = value >= 0 ? "+" : "-";
  return (
    sign +
    "$" +
    Math.abs(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function WatchlistRow({ stock, quote, onRemove }: WatchlistRowProps) {
  const change = quote?.change ?? 0;
  const changePercent = quote?.changePercent ?? 0;
  const Trend = changePercent >= 0 ? TrendingUp : TrendingDown;
  const trendColor = changePercent >= 0 ? "text-gain" : "text-loss";

  return (
    <Link
      href={`/stock/${stock.symbol}`}
      className="group grid grid-cols-[1fr_auto_auto_auto_24px] items-center gap-6 px-5 py-4 border-b border-border last:border-0 hover:bg-bg-subtle/60 transition-colors"
    >
      {/* Symbol + name */}
      <div className="flex items-center gap-3 min-w-0">
        <TickerBadge symbol={stock.symbol} />
        <span className="text-sm text-fg-primary truncate">
          {stock.name}
        </span>
        <Trend
          className={cn("h-4 w-4 shrink-0", trendColor)}
          strokeWidth={2}
        />
      </div>

      {/* Price */}
      <span data-numeric className="text-sm text-fg-primary tabular-nums w-24 text-right">
        {quote ? formatPrice(quote.price) : "—"}
      </span>

      {/* Change in dollars */}
      <span
        data-numeric
        className={cn(
          "text-sm tabular-nums w-20 text-right",
          changePercent >= 0 ? "text-gain" : "text-loss",
        )}
      >
        {quote ? formatSignedChange(change) : "—"}
      </span>

      {/* Change percent pill */}
      <div className="w-20 flex justify-end">
        {quote && <ChangePill value={changePercent} />}
      </div>

      {/* Hover remove button */}
      <button
        onClick={(e) => {
          e.preventDefault();
          onRemove?.();
        }}
        className="opacity-0 group-hover:opacity-100 h-6 w-6 flex items-center justify-center rounded-full text-fg-muted hover:bg-bg-muted hover:text-fg-primary transition-opacity"
        aria-label="Remove from watchlist"
      >
        <X className="h-4 w-4" strokeWidth={1.8} />
      </button>
    </Link>
  );
}
