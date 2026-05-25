import * as React from "react";
import { cn } from "@/lib/utils/cn";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  className?: string;
}

export function StatCard({ label, value, sub, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border border-border bg-bg-base px-5 py-4",
        className,
      )}
    >
      <span className="text-xs font-medium uppercase tracking-wide text-fg-muted">
        {label}
      </span>
      <span
        data-numeric
        className="text-data-2xl font-semibold text-fg-primary tabular-nums"
      >
        {value}
      </span>
      {sub && <div className="text-data-sm">{sub}</div>}
    </div>
  );
}
