"use client";

import * as React from "react";
import { formatCurrency } from "@/lib/utils/format";

interface SectorRow {
  sector: string;
  value: number;
  percent: number;
}

const SECTOR_COLORS: Record<string, string> = {
  TECHNOLOGY: "#1A73E8",
  COMMUNICATION: "#9334E6",
  FINANCIALS: "#0F9D58",
  CONSUMER: "#F4B400",
  HEALTHCARE: "#E91E63",
  ENERGY: "#EA4335",
  INDUSTRIALS: "#00ACC1",
  UTILITIES: "#5F6368",
  MATERIALS: "#7CB342",
  REAL_ESTATE: "#FF6D01",
};

const SECTOR_LABEL: Record<string, string> = {
  TECHNOLOGY: "Technology",
  COMMUNICATION: "Communication",
  FINANCIALS: "Financials",
  CONSUMER: "Consumer",
  HEALTHCARE: "Healthcare",
  ENERGY: "Energy",
  INDUSTRIALS: "Industrials",
  UTILITIES: "Utilities",
  MATERIALS: "Materials",
  REAL_ESTATE: "Real Estate",
};

export function SectorAllocation({ sectors }: { sectors: SectorRow[] }) {
  const sorted = [...sectors].sort((a, b) => b.value - a.value);

  return (
    <div className="rounded-2xl border border-border bg-bg-base p-5">
      <h3 className="text-sm font-semibold text-fg-primary mb-4">
        Sector allocation
      </h3>

      <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg-subtle">
        {sorted.map((s) => (
          <div
            key={s.sector}
            className="h-full transition-all"
            style={{
              width: `${s.percent}%`,
              backgroundColor: SECTOR_COLORS[s.sector] ?? "#94a3b8",
            }}
            title={`${SECTOR_LABEL[s.sector] ?? s.sector}: ${s.percent.toFixed(1)}%`}
          />
        ))}
      </div>

      <div className="mt-4 space-y-2">
        {sorted.map((s) => (
          <div key={s.sector} className="flex items-center gap-3 text-sm">
            <div
              className="h-2.5 w-2.5 rounded-sm shrink-0"
              style={{
                backgroundColor: SECTOR_COLORS[s.sector] ?? "#94a3b8",
              }}
            />
            <span className="text-fg-secondary flex-1 text-sm">
              {SECTOR_LABEL[s.sector] ?? s.sector}
            </span>
            <span className="text-xs text-fg-muted tabular-nums">
              {formatCurrency(s.value)}
            </span>
            <span className="text-xs font-medium text-fg-primary tabular-nums w-12 text-right">
              {s.percent.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
