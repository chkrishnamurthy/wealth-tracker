"use client";

import * as React from "react";
import Link from "next/link";
import { LivePriceCell } from "@/components/data-display/LivePriceCell";
import { ChangePill } from "@/components/data-display/ChangePill";
import { TickerBadge } from "@/components/data-display/TickerBadge";
import { formatCurrency, formatNumber } from "@/lib/utils/format";
import { useRealtimeQuotes } from "@/features/market/hooks/useRealtimeQuotes";

interface Holding {
  symbol: string;
  quantity: number;
  avgCostBasis: number;
  invested: number;
  currentValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercent: number;
  dayChangePercent: number;
  allocationPercent: number;
  stock: {
    symbol: string;
    name: string;
    exchange: string;
    sector: string;
  };
}

export function HoldingsTable({ holdings }: { holdings: Holding[] }) {
  const symbols = React.useMemo(
    () => holdings.map((h) => h.symbol),
    [holdings],
  );
  const liveQuotes = useRealtimeQuotes(symbols);

  if (holdings.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-bg-base p-10 text-center">
        <p className="text-fg-secondary text-sm">No holdings yet.</p>
        <p className="text-fg-muted text-xs mt-1">
          Add a transaction to start tracking.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-bg-base overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              <Th className="text-left">Symbol</Th>
              <Th className="text-right">Price</Th>
              <Th className="text-right">Day</Th>
              <Th className="text-right hidden md:table-cell">Qty</Th>
              <Th className="text-right hidden md:table-cell">Avg cost</Th>
              <Th className="text-right">Value</Th>
              <Th className="text-right">Total P&L</Th>
              <Th className="text-right hidden lg:table-cell">Allocation</Th>
            </tr>
          </thead>
          <tbody>
            {holdings.map((h) => {
              const live = liveQuotes.get(h.symbol);
              const livePrice = live?.price;
              const liveDayPercent = live?.changePercent ?? h.dayChangePercent;
              const liveValue = livePrice
                ? livePrice * h.quantity
                : h.currentValue;
              const livePnL = liveValue - h.invested;
              const livePnLPct =
                h.invested > 0 ? (livePnL / h.invested) * 100 : 0;

              return (
                <tr
                  key={h.symbol}
                  className="border-b border-border last:border-0 hover:bg-bg-subtle/60 transition-colors"
                >
                  <Td>
                    <Link
                      href={`/stock/${h.symbol}`}
                      className="flex items-center gap-3"
                    >
                      <TickerBadge symbol={h.symbol} />
                      <div className="min-w-0">
                        <div className="font-medium text-fg-primary text-sm hover:text-brand transition-colors">
                          {h.symbol}
                        </div>
                        <div className="text-xs text-fg-muted truncate max-w-[180px]">
                          {h.stock.name}
                        </div>
                      </div>
                    </Link>
                  </Td>
                  <Td className="text-right">
                    {livePrice != null ? (
                      <LivePriceCell price={livePrice} />
                    ) : (
                      <span className="text-sm text-fg-muted">—</span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end">
                      <ChangePill value={liveDayPercent} />
                    </div>
                  </Td>
                  <Td className="text-right hidden md:table-cell">
                    <span className="text-sm text-fg-secondary tabular-nums">
                      {formatNumber(h.quantity)}
                    </span>
                  </Td>
                  <Td className="text-right hidden md:table-cell">
                    <span className="text-sm text-fg-secondary tabular-nums">
                      {formatCurrency(h.avgCostBasis)}
                    </span>
                  </Td>
                  <Td className="text-right">
                    <span className="text-sm font-medium text-fg-primary tabular-nums">
                      {formatCurrency(liveValue)}
                    </span>
                  </Td>
                  <Td className="text-right">
                    <div className="flex flex-col items-end gap-0.5">
                      <span
                        className={`text-sm font-medium tabular-nums ${
                          livePnL >= 0 ? "text-gain" : "text-loss"
                        }`}
                      >
                        {livePnL >= 0 ? "+" : ""}
                        {formatCurrency(livePnL)}
                      </span>
                      <ChangePill value={livePnLPct} size="sm" />
                    </div>
                  </Td>
                  <Td className="text-right hidden lg:table-cell">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-bg-muted overflow-hidden">
                        <div
                          className="h-full bg-brand rounded-full"
                          style={{
                            width: `${Math.min(100, h.allocationPercent)}%`,
                          }}
                        />
                      </div>
                      <span className="text-xs text-fg-secondary tabular-nums w-12 text-right">
                        {h.allocationPercent.toFixed(1)}%
                      </span>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Th({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`px-5 py-3 text-[11px] font-medium uppercase tracking-wide text-fg-muted ${className}`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={`px-5 py-4 align-middle ${className}`}>{children}</td>;
}
