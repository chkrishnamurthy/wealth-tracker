import * as React from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface ChangePillProps {
  value: number;
  format?: "percent" | "currency";
  size?: "sm" | "md";
  className?: string;
}

function formatValue(value: number, format: "percent" | "currency"): string {
  const abs = Math.abs(value);
  if (format === "percent") {
    // Match Google Finance: 2 decimals for normal, more for tiny values
    if (abs < 0.1 && abs > 0) return abs.toFixed(3) + "%";
    return abs.toFixed(2) + "%";
  }
  return abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function ChangePill({
  value,
  format = "percent",
  size = "md",
  className,
}: ChangePillProps) {
  const isGain = value > 0;
  const isFlat = value === 0;
  const Arrow = isGain ? ArrowUp : ArrowDown;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md font-medium",
        size === "sm" ? "h-5 px-1.5 text-[11px]" : "h-6 px-2 text-xs",
        isGain && "bg-gain-bg text-gain",
        !isGain && !isFlat && "bg-loss-bg text-loss",
        isFlat && "bg-bg-subtle text-fg-secondary",
        className,
      )}
    >
      {!isFlat && (
        <Arrow
          className={cn(size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3")}
          strokeWidth={2.5}
        />
      )}
      {formatValue(value, format)}
    </span>
  );
}
