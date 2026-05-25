"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@apollo/client";
import { PORTFOLIOS_QUERY } from "@/lib/graphql/operations";
import { PriceChange } from "@/components/data-display/PriceChange";
import { formatCurrency } from "@/lib/utils/format";
import { ArrowRight } from "lucide-react";

export default function MarketsPage() {
  const { data, loading } = useQuery(PORTFOLIOS_QUERY);
  const portfolios = data?.portfolios ?? [];

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Markets</h1>
        <p className="text-sm text-fg-secondary mt-1">
          Your portfolios at a glance.
        </p>
      </header>

      {loading && <SkeletonGrid />}

      {!loading && portfolios.length === 0 && (
        <div className="rounded-lg border border-border bg-bg-base p-12 text-center">
          <h3 className="text-base font-semibold text-fg-primary">
            No portfolios yet
          </h3>
          <p className="text-sm text-fg-secondary mt-1">
            Create your first portfolio to start tracking.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {portfolios.map(
          (p: {
            id: string;
            name: string;
            description: string | null;
            summary: {
              totalValue: number;
              totalPnL: number;
              totalPnLPercent: number;
              dayPnLPercent: number;
              holdingsCount: number;
            };
          }) => (
            <Link
              key={p.id}
              href={`/portfolio/${p.id}`}
              className="group rounded-lg border border-border bg-bg-base p-5 hover:border-border-strong transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-fg-primary truncate">
                    {p.name}
                  </h3>
                  {p.description && (
                    <p className="text-xs text-fg-muted mt-1 line-clamp-1">
                      {p.description}
                    </p>
                  )}
                </div>
                <ArrowRight className="h-4 w-4 text-fg-muted group-hover:text-fg-primary transition-colors shrink-0" />
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <span
                  data-numeric
                  className="text-data-xl font-semibold text-fg-primary"
                >
                  {formatCurrency(p.summary.totalValue)}
                </span>
                <PriceChange value={p.summary.dayPnLPercent} size="sm" />
              </div>

              <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs">
                <span className="text-fg-muted">
                  {p.summary.holdingsCount} holdings
                </span>
                <span
                  data-numeric
                  className={
                    p.summary.totalPnL >= 0 ? "text-gain" : "text-loss"
                  }
                >
                  {p.summary.totalPnL >= 0 ? "+" : ""}
                  {formatCurrency(p.summary.totalPnL)}
                </span>
              </div>
            </Link>
          ),
        )}
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-lg border border-border bg-bg-base p-5 h-32 animate-pulse"
        />
      ))}
    </div>
  );
}
