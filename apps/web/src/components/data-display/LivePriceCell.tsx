"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";

interface LivePriceCellProps {
  price: number;
  className?: string;
}

// Flashes green/red on every tick. The flash class is removed via animationend,
// so React only renders when the underlying price prop changes — not on flash.
export function LivePriceCell({ price, className }: LivePriceCellProps) {
  const prevRef = React.useRef(price);
  const elRef = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    const prev = prevRef.current;
    if (price === prev) return;
    const el = elRef.current;
    if (!el) return;
    const cls = price > prev ? "flash-gain" : "flash-loss";
    el.classList.remove("flash-gain", "flash-loss");
    // Force reflow so the animation restarts cleanly
    void el.offsetWidth;
    el.classList.add(cls);
    prevRef.current = price;
  }, [price]);

  return (
    <span
      ref={elRef}
      data-numeric
      className={cn(
        "inline-block px-1 rounded transition-colors text-data-md tabular-nums text-fg-primary",
        className,
      )}
    >
      {formatCurrency(price)}
    </span>
  );
}
