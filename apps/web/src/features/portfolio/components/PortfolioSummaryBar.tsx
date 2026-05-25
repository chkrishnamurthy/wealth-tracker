"use client";

import * as React from "react";
import { StatCard } from "@/components/data-display/StatCard";
import { PriceChange } from "@/components/data-display/PriceChange";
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
      <StatCard
        label="Total Value"
        value={formatCurrency(summary.totalValue)}
        sub={
          <PriceChange value={summary.dayPnLPercent} size="sm" />
        }
      />
      <StatCard
        label="Day P&L"
        value={
          <span className={summary.dayPnL >= 0 ? "text-gain" : "text-loss"}>
            {summary.dayPnL >= 0 ? "+" : ""}
            {formatCurrency(summary.dayPnL)}
          </span>
        }
        sub={<PriceChange value={summary.dayPnLPercent} size="sm" />}
      />
      <StatCard
        label="Total Return"
        value={
          <span className={summary.totalPnL >= 0 ? "text-gain" : "text-loss"}>
            {summary.totalPnL >= 0 ? "+" : ""}
            {formatCurrency(summary.totalPnL)}
          </span>
        }
        sub={<PriceChange value={summary.totalPnLPercent} size="sm" />}
      />
      <StatCard
        label="Invested"
        value={formatCurrency(summary.totalInvested)}
        sub={
          <span className="text-fg-muted text-xs">
            {summary.holdingsCount} holdings
          </span>
        }
      />
    </div>
  );
}
