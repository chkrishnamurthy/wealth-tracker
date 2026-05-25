"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { ChangePill } from "@/components/data-display/ChangePill";
import { formatCurrency } from "@/lib/utils/format";

interface Peer {
  symbol: string;
  name: string;
  quote: { price: number; changePercent: number } | null;
}

export function CompareCards({ peers }: { peers: Peer[] }) {
  return (
    <div>
      <button className="flex items-center gap-2 text-sm font-medium text-brand hover:text-brand-hover mb-3">
        <Search className="h-4 w-4" strokeWidth={1.8} />
        Compare to
      </button>
      <div className="relative">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {peers.slice(0, 4).map((p) => (
            <Link
              key={p.symbol}
              href={`/stock/${p.symbol}`}
              className="rounded-xl border border-border bg-bg-base p-4 hover:bg-bg-subtle/60 transition-colors"
            >
              <div className="text-sm text-fg-secondary truncate">
                {p.name}
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-base font-semibold text-fg-primary tabular-nums">
                  {p.quote ? formatCurrency(p.quote.price) : "—"}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-fg-muted">
                  {p.symbol}
                </span>
                {p.quote && (
                  <ChangePill value={p.quote.changePercent} size="sm" />
                )}
              </div>
            </Link>
          ))}
        </div>
        {peers.length > 4 && (
          <button
            className="absolute -right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-bg-base border border-border shadow flex items-center justify-center text-fg-secondary hover:text-fg-primary"
            aria-label="More peers"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
