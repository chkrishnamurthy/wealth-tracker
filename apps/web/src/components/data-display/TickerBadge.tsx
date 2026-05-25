import * as React from "react";
import { cn } from "@/lib/utils/cn";

// Stable color palette per ticker. Matches the Google Finance vibe where
// each ticker carries a small colored chip in the list view.
const PALETTE = [
  { bg: "#1A73E8", fg: "#fff" }, // blue
  { bg: "#0F9D58", fg: "#fff" }, // green
  { bg: "#EA4335", fg: "#fff" }, // red
  { bg: "#9334E6", fg: "#fff" }, // purple
  { bg: "#F4B400", fg: "#202124" }, // yellow
  { bg: "#FF6D01", fg: "#fff" }, // orange
  { bg: "#202124", fg: "#fff" }, // black
  { bg: "#E91E63", fg: "#fff" }, // pink
  { bg: "#00ACC1", fg: "#fff" }, // cyan
  { bg: "#5F6368", fg: "#fff" }, // gray
];

function pickColor(symbol: string) {
  let h = 0;
  for (let i = 0; i < symbol.length; i++) {
    h = (h * 31 + symbol.charCodeAt(i)) >>> 0;
  }
  return PALETTE[h % PALETTE.length]!;
}

interface TickerBadgeProps {
  symbol: string;
  size?: "sm" | "md";
  className?: string;
}

export function TickerBadge({ symbol, size = "md", className }: TickerBadgeProps) {
  const { bg, fg } = pickColor(symbol);
  const text = symbol.length > 8 ? symbol.slice(0, 8) : symbol;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded font-bold tracking-tight shrink-0",
        size === "sm" ? "h-5 px-1.5 text-[10px]" : "h-6 px-2 text-[11px]",
        className,
      )}
      style={{ backgroundColor: bg, color: fg }}
    >
      {text}
    </span>
  );
}
