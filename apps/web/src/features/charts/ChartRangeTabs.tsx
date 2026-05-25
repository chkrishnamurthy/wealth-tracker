"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";

export type ChartRange =
  | "DAY"
  | "WEEK"
  | "MONTH"
  | "QUARTER"
  | "YEAR"
  | "FIVE_YEAR"
  | "MAX";

const RANGES: { value: ChartRange; label: string }[] = [
  { value: "DAY", label: "1D" },
  { value: "WEEK", label: "5D" },
  { value: "MONTH", label: "1M" },
  { value: "QUARTER", label: "6M" },
  { value: "YEAR", label: "YTD" },
  { value: "YEAR", label: "1Y" },
  { value: "FIVE_YEAR", label: "5Y" },
  { value: "MAX", label: "MAX" },
];

export function ChartRangeTabs({
  value,
  onChange,
}: {
  value: ChartRange;
  onChange: (v: ChartRange) => void;
}) {
  // Dedupe — YTD and 1Y share the YEAR enum (Google Finance shows both labels)
  const items = RANGES.map((r, i) => ({ ...r, key: `${r.value}-${i}` }));

  return (
    <div className="flex items-center gap-1">
      {items.map((r) => {
        const active = r.value === value;
        return (
          <button
            key={r.key}
            onClick={() => onChange(r.value)}
            className={cn(
              "relative px-2.5 py-1.5 text-sm font-medium transition-colors",
              active
                ? "text-brand"
                : "text-fg-secondary hover:text-fg-primary",
            )}
          >
            {r.label}
            {active && (
              <span className="absolute -bottom-px left-1.5 right-1.5 h-0.5 rounded-full bg-brand" />
            )}
          </button>
        );
      })}
    </div>
  );
}
