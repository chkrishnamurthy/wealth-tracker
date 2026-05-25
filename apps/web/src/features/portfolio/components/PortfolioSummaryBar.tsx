"use client";

import * as React from "react";
import { ChangePill } from "@/components/data-display/ChangePill";
import { formatCurrency } from "@/lib/utils/format";

interface Summary {
  totalValue: number;
  totalInvested: number;
  totalPnL: number;
  totalPnLPercent: number;
  dayPnL: number;
  dayPnLPercent: number;
  holdingsCount: number;
}

export function PortfolioSummaryBar({ summary }: { summary: Summary }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <Stat
        label="Total value"
        value={formatCurrency(summary.totalValue)}
        sub={<ChangePill value={summary.dayPnLPercent} size="sm" />}
      />
      <Stat
        label="Day P&L"
        valueClassName={summary.dayPnL >= 0 ? "text-gain" : "text-loss"}
        value={
          (summary.dayPnL >= 0 ? "+" : "") + formatCurrency(summary.dayPnL)
        }
        sub={<ChangePill value={summary.dayPnLPercent} size="sm" />}
      />
      <Stat
        label="Total return"
        valueClassName={summary.totalPnL >= 0 ? "text-gain" : "text-loss"}
        value={
          (summary.totalPnL >= 0 ? "+" : "") + formatCurrency(summary.totalPnL)
        }
        sub={<ChangePill value={summary.totalPnLPercent} size="sm" />}
      />
      <Stat
        label="Invested"
        value={formatCurrency(summary.totalInvested)}
        sub={
          <span className="text-xs text-fg-muted">
            {summary.holdingsCount} holdings
          </span>
        }
      />
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  valueClassName,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-bg-base p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-fg-muted">
        {label}
      </div>
      <div
        className={`mt-2 text-2xl font-semibold tabular-nums text-fg-primary ${
          valueClassName ?? ""
        }`}
      >
        {value}
      </div>
      {sub && <div className="mt-2">{sub}</div>}
    </div>
  );
}
