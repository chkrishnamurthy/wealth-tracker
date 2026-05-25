import * as React from "react";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
} from "@/lib/utils/format";

interface Stock {
  marketCap?: number | null;
  peRatio?: number | null;
  dividendYield?: number | null;
  yearHigh?: number | null;
  yearLow?: number | null;
  avgVolume?: number | null;
  exchange: string;
}

interface Quote {
  previousClose?: number;
  dayHigh?: number;
  dayLow?: number;
}

function formatCap(value?: number | null): string {
  if (value == null) return "—";
  if (value >= 1e12) return (value / 1e12).toFixed(2) + "T USD";
  if (value >= 1e9) return (value / 1e9).toFixed(2) + "B USD";
  if (value >= 1e6) return (value / 1e6).toFixed(2) + "M USD";
  return formatNumber(value);
}

function formatVol(value?: number | null): string {
  if (value == null) return "—";
  if (value >= 1e9) return (value / 1e9).toFixed(2) + "B";
  if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
  if (value >= 1e3) return (value / 1e3).toFixed(2) + "K";
  return formatNumber(value);
}

export function KeyStatsCard({ stock, quote }: { stock: Stock; quote?: Quote }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: "Previous close",
      value: quote?.previousClose ? formatCurrency(quote.previousClose) : "—",
    },
    {
      label: "Day range",
      value:
        quote?.dayLow != null && quote?.dayHigh != null
          ? `${formatCurrency(quote.dayLow)} - ${formatCurrency(quote.dayHigh)}`
          : "—",
    },
    {
      label: "Year range",
      value:
        stock.yearLow != null && stock.yearHigh != null
          ? `${formatCurrency(stock.yearLow)} - ${formatCurrency(stock.yearHigh)}`
          : "—",
    },
    { label: "Market cap", value: formatCap(stock.marketCap) },
    { label: "Avg volume", value: formatVol(stock.avgVolume) },
    {
      label: "P/E ratio",
      value: stock.peRatio != null ? stock.peRatio.toFixed(2) : "—",
    },
    {
      label: "Dividend yield",
      value:
        stock.dividendYield != null
          ? formatPercent(stock.dividendYield)
          : "—",
    },
    { label: "Primary exchange", value: stock.exchange },
  ];

  return (
    <div className="rounded-2xl border border-border bg-bg-base p-5">
      <div className="flex items-center gap-2 mb-4">
        <span className="rounded-full bg-bg-subtle px-3 py-1 text-xs text-fg-secondary">
          Stock
        </span>
        <span className="rounded-full bg-bg-subtle px-3 py-1 text-xs text-fg-secondary">
          US listed security
        </span>
      </div>
      <dl className="divide-y divide-border">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between py-3"
          >
            <dt className="text-xs uppercase tracking-wide text-fg-muted">
              {row.label}
            </dt>
            <dd className="text-sm font-medium text-fg-primary tabular-nums">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
