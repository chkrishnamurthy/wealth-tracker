"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { TickerBadge } from "@/components/data-display/TickerBadge";
import { ChangePill } from "@/components/data-display/ChangePill";

interface Related {
  symbol: string;
  name: string;
  changePercent: number;
}

export function RelatedStocksCard({ items }: { items: Related[] }) {
  return (
    <div className="rounded-2xl border border-border bg-bg-base p-5">
      <h3 className="text-sm font-semibold text-fg-primary">
        Related to your watchlist
      </h3>
      <ul className="mt-4 space-y-3">
        {items.slice(0, 6).map((s) => (
          <li key={s.symbol} className="flex items-center gap-3">
            <Link
              href={`/stock/${s.symbol}`}
              className="flex items-center gap-3 flex-1 min-w-0"
            >
              <TickerBadge symbol={s.symbol} />
              <div className="text-sm text-fg-primary truncate flex-1">
                {s.name}
              </div>
            </Link>
            <ChangePill value={s.changePercent} size="sm" />
            <button
              className="h-7 w-7 flex items-center justify-center rounded-full text-fg-muted hover:bg-bg-subtle hover:text-fg-primary"
              aria-label="Add to watchlist"
            >
              <Plus className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
