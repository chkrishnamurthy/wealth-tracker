"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/utils/format";

interface SectorRow {
  sector: string;
  value: number;
  percent: number;
}

const SECTOR_COLORS: Record<string, string> = {
  TECHNOLOGY: "#3b82f6",
  COMMUNICATION: "#8b5cf6",
  FINANCIALS: "#0ecb81",
  CONSUMER: "#f59e0b",
  HEALTHCARE: "#ec4899",
  ENERGY: "#ef4444",
  INDUSTRIALS: "#06b6d4",
  UTILITIES: "#64748b",
  MATERIALS: "#84cc16",
  REAL_ESTATE: "#a855f7",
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
    <Card>
      <CardHeader>
        <CardTitle>Sector Allocation</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg-muted">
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
        <div className="space-y-1.5">
          {sorted.map((s) => (
            <div key={s.sector} className="flex items-center gap-3 text-sm">
              <div
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: SECTOR_COLORS[s.sector] ?? "#94a3b8" }}
              />
              <span className="text-fg-secondary flex-1">
                {SECTOR_LABEL[s.sector] ?? s.sector}
              </span>
              <span
                data-numeric
                className="text-fg-muted text-xs tabular-nums"
              >
                {formatCurrency(s.value)}
              </span>
              <span
                data-numeric
                className="text-fg-primary text-xs font-medium tabular-nums w-12 text-right"
              >
                {s.percent.toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
