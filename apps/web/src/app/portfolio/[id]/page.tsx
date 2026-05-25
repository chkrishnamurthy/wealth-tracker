"use client";

import * as React from "react";
import { use } from "react";
import { useQuery } from "@apollo/client";
import { PORTFOLIO_QUERY } from "@/lib/graphql/operations";
import { PortfolioSummaryBar } from "@/features/portfolio/components/PortfolioSummaryBar";
import { HoldingsTable } from "@/features/portfolio/components/HoldingsTable";
import { SectorAllocation } from "@/features/portfolio/components/SectorAllocation";

export default function PortfolioDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data, loading, error } = useQuery(PORTFOLIO_QUERY, {
    variables: { id },
  });

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="h-8 w-48 bg-bg-muted rounded animate-pulse" />
        <div className="mt-6 grid grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-lg border border-border bg-bg-base animate-pulse"
            />
          ))}
        </div>
        <div className="mt-6 h-96 rounded-lg border border-border bg-bg-base animate-pulse" />
      </div>
    );
  }

  if (error || !data?.portfolio) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-8">
        <p className="text-fg-secondary">Portfolio not found.</p>
      </div>
    );
  }

  const portfolio = data.portfolio;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {portfolio.name}
          </h1>
          {portfolio.description && (
            <p className="text-sm text-fg-secondary mt-1">
              {portfolio.description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-fg-muted">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-gain opacity-75 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-gain" />
            </span>
            Live
          </div>
        </div>
      </header>

      <PortfolioSummaryBar summary={portfolio.summary} />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Holdings</h2>
            <span className="text-xs text-fg-muted">
              {portfolio.holdings.length} positions
            </span>
          </div>
          <HoldingsTable holdings={portfolio.holdings} />
        </div>
        <aside className="space-y-4">
          <SectorAllocation sectors={portfolio.sectorAllocation} />
        </aside>
      </div>
    </div>
  );
}
