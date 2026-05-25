"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@apollo/client";
import { ArrowRight } from "lucide-react";
import { PORTFOLIOS_QUERY, TOP_MOVERS_QUERY } from "@/lib/graphql/operations";
import { MarketIndicesRow } from "@/features/market/components/MarketIndicesRow";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ChangePill } from "@/components/data-display/ChangePill";
import { TickerBadge } from "@/components/data-display/TickerBadge";
import { formatCurrency } from "@/lib/utils/format";

export default function HomePage() {
  const { data: pData, loading: pLoading } = useQuery(PORTFOLIOS_QUERY);
  const { data: mData } = useQuery(TOP_MOVERS_QUERY, {
    variables: { limit: 8 },
  });
  const portfolios = pData?.portfolios ?? [];
  const movers = mData?.topMovers ?? [];

  return (
    <>
      <MarketIndicesRow />
      <div className="mx-auto max-w-7xl px-6 py-6">
        <Breadcrumbs items={[{ label: "Home" }]} />

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
          <div className="space-y-8 min-w-0">
            <section>
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-base font-semibold text-fg-primary">
                  Your portfolios
                </h2>
                <Link
                  href="/portfolio"
                  className="text-sm font-medium text-brand hover:text-brand-hover"
                >
                  View all
                </Link>
              </div>
              {pLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-32 rounded-2xl border border-border bg-bg-base animate-pulse"
                    />
                  ))}
                </div>
              ) : (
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
                        className="group rounded-2xl border border-border bg-bg-base p-5 hover:bg-bg-subtle/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-sm font-medium text-fg-primary truncate">
                              {p.name}
                            </h3>
                            {p.description && (
                              <p className="text-xs text-fg-muted mt-0.5 line-clamp-1">
                                {p.description}
                              </p>
                            )}
                          </div>
                          <ArrowRight className="h-4 w-4 text-fg-muted group-hover:text-fg-primary shrink-0" />
                        </div>
                        <div className="mt-4 flex items-baseline gap-2">
                          <span className="text-xl font-semibold tabular-nums text-fg-primary">
                            {formatCurrency(p.summary.totalValue)}
                          </span>
                          <ChangePill
                            value={p.summary.dayPnLPercent}
                            size="sm"
                          />
                        </div>
                        <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs">
                          <span className="text-fg-muted">
                            {p.summary.holdingsCount} holdings
                          </span>
                          <span
                            className={`tabular-nums ${
                              p.summary.totalPnL >= 0
                                ? "text-gain"
                                : "text-loss"
                            }`}
                          >
                            {p.summary.totalPnL >= 0 ? "+" : ""}
                            {formatCurrency(p.summary.totalPnL)}
                          </span>
                        </div>
                      </Link>
                    ),
                  )}
                </div>
              )}
            </section>

            <section>
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-base font-semibold text-fg-primary">
                  Most active
                </h2>
                <Link
                  href="/watchlist"
                  className="text-sm font-medium text-brand hover:text-brand-hover"
                >
                  See lists
                </Link>
              </div>
              <div className="rounded-2xl border border-border bg-bg-base overflow-hidden">
                {movers.map(
                  (
                    s: {
                      symbol: string;
                      name: string;
                      quote?: { price: number; changePercent: number };
                    },
                    i: number,
                  ) => (
                    <Link
                      key={s.symbol}
                      href={`/stock/${s.symbol}`}
                      className={`grid grid-cols-[1fr_auto_auto] items-center gap-6 px-5 py-3.5 hover:bg-bg-subtle/60 transition-colors ${
                        i < movers.length - 1 ? "border-b border-border" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <TickerBadge symbol={s.symbol} />
                        <span className="text-sm text-fg-primary truncate">
                          {s.name}
                        </span>
                      </div>
                      <span className="text-sm text-fg-primary tabular-nums w-24 text-right">
                        {s.quote ? formatCurrency(s.quote.price) : "—"}
                      </span>
                      <div className="w-20 flex justify-end">
                        {s.quote && (
                          <ChangePill value={s.quote.changePercent} />
                        )}
                      </div>
                    </Link>
                  ),
                )}
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <Link
              href="/watchlist"
              className="block rounded-2xl border border-border bg-bg-base p-5 hover:bg-bg-subtle/40 transition-colors"
            >
              <h3 className="text-sm font-semibold text-fg-primary">
                Your watchlists
              </h3>
              <p className="text-xs text-fg-muted mt-1">
                Track stocks you don't own yet
              </p>
              <div className="mt-4 text-sm font-medium text-brand">
                View lists →
              </div>
            </Link>
          </aside>
        </div>
      </div>
    </>
  );
}
