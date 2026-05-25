"use client";

import * as React from "react";
import { use } from "react";
import { useQuery } from "@apollo/client";
import { PORTFOLIO_QUERY } from "@/lib/graphql/operations";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { MarketIndicesRow } from "@/features/market/components/MarketIndicesRow";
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
      <>
        <MarketIndicesRow />
        <div className="mx-auto max-w-7xl px-6 py-6">
          <div className="h-4 w-48 bg-bg-subtle rounded animate-pulse" />
          <div className="h-8 w-72 bg-bg-subtle rounded animate-pulse mt-4" />
          <div className="mt-6 grid grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl border border-border bg-bg-base animate-pulse"
              />
            ))}
          </div>
          <div className="mt-6 h-96 rounded-2xl border border-border bg-bg-base animate-pulse" />
        </div>
      </>
    );
  }

  if (error || !data?.portfolio) {
    return (
      <>
        <MarketIndicesRow />
        <div className="mx-auto max-w-7xl px-6 py-10">
          <p className="text-fg-secondary">Portfolio not found.</p>
        </div>
      </>
    );
  }

  const portfolio = data.portfolio;

  return (
    <>
      <MarketIndicesRow />

      <div className="mx-auto max-w-7xl px-6 py-6 space-y-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Portfolios", href: "/portfolio" },
            { label: portfolio.name },
          ]}
        />

        <header className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-normal tracking-tight text-fg-primary">
              {portfolio.name}
            </h1>
            {portfolio.description && (
              <p className="text-sm text-fg-secondary mt-1">
                {portfolio.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-fg-muted">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-gain opacity-75 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-gain" />
            </span>
            Live
          </div>
        </header>

        <PortfolioSummaryBar summary={portfolio.summary} />

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6">
          <div className="space-y-4 min-w-0">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-fg-primary">
                Holdings
              </h2>
              <span className="text-sm text-fg-muted">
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
    </>
  );
}
