"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";
import { formatSignedPercent, formatSignedCurrency } from "@/lib/utils/format";

interface PriceChangeProps {
  value: number;
  format?: "percent" | "currency";
  className?: string;
  showSign?: boolean;
  size?: "sm" | "md" | "lg";
}

export function PriceChange({
  value,
  format = "percent",
  className,
  size = "md",
}: PriceChangeProps) {
  const isGain = value > 0;
  const isLoss = value < 0;
  const text =
    format === "percent"
      ? formatSignedPercent(value)
      : formatSignedCurrency(value);

  return (
    <span
      data-numeric
      className={cn(
        "tabular-nums",
        size === "sm" && "text-xs",
        size === "md" && "text-data-md",
        size === "lg" && "text-data-lg font-semibold",
        isGain && "text-gain",
        isLoss && "text-loss",
        !isGain && !isLoss && "text-fg-muted",
        className,
      )}
    >
      {text}
    </span>
  );
}
