"use client";

import * as React from "react";
import { LivePriceCell } from "@/components/data-display/LivePriceCell";
import { PriceChange } from "@/components/data-display/PriceChange";
import { Badge } from "@/components/ui/Badge";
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
      <div className="rounded-lg border border-border bg-bg-base p-10 text-center">
        <p className="text-fg-secondary text-sm">No holdings yet.</p>
        <p className="text-fg-muted text-xs mt-1">
          Add a transaction to start tracking.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-bg-base overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-bg-subtle/40">
              <Th className="text-left">Symbol</Th>
              <Th className="text-right">Price</Th>
              <Th className="text-right">Day</Th>
              <Th className="text-right hidden md:table-cell">Qty</Th>
              <Th className="text-right hidden md:table-cell">Avg Cost</Th>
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
                  className="border-b border-border last:border-0 hover:bg-bg-subtle/50 transition-colors"
                >
                  <Td className="py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-md bg-bg-muted flex items-center justify-center shrink-0">
                        <span className="text-[10px] font-bold text-fg-secondary">
                          {h.symbol.slice(0, 3)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-fg-primary text-sm">
                          {h.symbol}
                        </div>
                        <div className="text-xs text-fg-muted truncate max-w-[180px]">
                          {h.stock.name}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td className="text-right">
                    {livePrice != null ? (
                      <LivePriceCell price={livePrice} />
                    ) : (
                      <span data-numeric className="text-data-md text-fg-muted">
                        —
                      </span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <PriceChange value={liveDayPercent} />
                  </Td>
                  <Td className="text-right hidden md:table-cell">
                    <span data-numeric className="text-data-md text-fg-secondary">
                      {formatNumber(h.quantity)}
                    </span>
                  </Td>
                  <Td className="text-right hidden md:table-cell">
                    <span data-numeric className="text-data-md text-fg-secondary">
                      {formatCurrency(h.avgCostBasis)}
                    </span>
                  </Td>
                  <Td className="text-right">
                    <span
                      data-numeric
                      className="text-data-md font-medium text-fg-primary"
                    >
                      {formatCurrency(liveValue)}
                    </span>
                  </Td>
                  <Td className="text-right">
                    <div className="flex flex-col items-end">
                      <span
                        data-numeric
                        className={`text-data-md font-medium ${
                          livePnL >= 0 ? "text-gain" : "text-loss"
                        }`}
                      >
                        {livePnL >= 0 ? "+" : ""}
                        {formatCurrency(livePnL)}
                      </span>
                      <PriceChange value={livePnLPct} size="sm" />
                    </div>
                  </Td>
                  <Td className="text-right hidden lg:table-cell">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-bg-muted overflow-hidden">
                        <div
                          className="h-full bg-brand"
                          style={{
                            width: `${Math.min(100, h.allocationPercent)}%`,
                          }}
                        />
                      </div>
                      <Badge variant="outline" className="font-data">
                        {h.allocationPercent.toFixed(1)}%
                      </Badge>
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
      className={`px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-fg-muted ${className}`}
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
  return <td className={`px-4 py-3 align-middle ${className}`}>{children}</td>;
}
