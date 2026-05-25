"use client";

import * as React from "react";
import { use } from "react";
import { useQuery } from "@apollo/client";
import Link from "next/link";
import { Check, Share2 } from "lucide-react";
import { STOCK_DETAIL_QUERY } from "@/lib/graphql/operations";
import { useRealtimeQuotes } from "@/features/market/hooks/useRealtimeQuotes";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { MarketIndicesRow } from "@/features/market/components/MarketIndicesRow";
import { ChangePill } from "@/components/data-display/ChangePill";
import { StockChart } from "@/features/charts/StockChart";
import { ChartRangeTabs, type ChartRange } from "@/features/charts/ChartRangeTabs";
import { KeyStatsCard } from "@/features/stock/components/KeyStatsCard";
import { CompareCards } from "@/features/stock/components/CompareCards";
import { AboutCard } from "@/features/stock/components/AboutCard";
import { formatCurrency } from "@/lib/utils/format";

export default function StockDetailPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol: rawSymbol } = use(params);
  const symbol = rawSymbol.toUpperCase();
  const [range, setRange] = React.useState<ChartRange>("DAY");

  const { data, loading } = useQuery(STOCK_DETAIL_QUERY, {
    variables: { symbol, range },
  });

  // Realtime: replace the static quote with live ticks
  const liveQuotes = useRealtimeQuotes([symbol]);
  const live = liveQuotes.get(symbol);

  const stock = data?.stock;
  const quote = stock?.quote;
  const livePrice = live?.price ?? quote?.price;
  const liveChange = live?.change ?? quote?.change ?? 0;
  const liveChangePct = live?.changePercent ?? quote?.changePercent ?? 0;
  const isGain = liveChangePct >= 0;

  if (loading && !stock) {
    return (
      <>
        <MarketIndicesRow />
        <div className="mx-auto max-w-7xl px-6 py-6 space-y-4">
          <div className="h-4 w-48 bg-bg-subtle rounded animate-pulse" />
          <div className="h-10 w-64 bg-bg-subtle rounded animate-pulse" />
          <div className="h-16 w-48 bg-bg-subtle rounded animate-pulse" />
          <div className="h-80 bg-bg-subtle rounded animate-pulse" />
        </div>
      </>
    );
  }

  if (!stock) {
    return (
      <>
        <MarketIndicesRow />
        <div className="mx-auto max-w-7xl px-6 py-10">
          <p className="text-sm text-fg-secondary">
            Stock not found.{" "}
            <Link href="/watchlist" className="text-brand hover:underline">
              Back to lists
            </Link>
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <MarketIndicesRow />

      <div className="mx-auto max-w-7xl px-6 py-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: `${stock.symbol} · ${stock.exchange}` },
          ]}
        />

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
          {/* Main column */}
          <div className="min-w-0 space-y-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h1 className="text-3xl font-normal tracking-tight text-fg-primary">
                  {stock.name}
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 rounded-full bg-brand/10 px-4 h-9 text-sm font-medium text-brand hover:bg-brand/20">
                  <Check className="h-4 w-4" strokeWidth={2} />
                  Following
                </button>
                <button className="flex items-center gap-1.5 rounded-full border border-border px-4 h-9 text-sm font-medium text-fg-secondary hover:text-fg-primary hover:bg-bg-subtle">
                  <Share2 className="h-4 w-4" strokeWidth={1.8} />
                  Share
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-[40px] leading-none font-normal text-fg-primary tabular-nums">
                  {livePrice != null ? formatCurrency(livePrice) : "—"}
                </span>
                <ChangePill value={liveChangePct} size="md" />
                <span
                  className={`text-sm tabular-nums ${
                    isGain ? "text-gain" : "text-loss"
                  }`}
                >
                  {isGain ? "+" : ""}
                  {liveChange.toFixed(2)} Today
                </span>
              </div>
              <div className="mt-2 text-xs text-fg-muted">
                {new Date().toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}{" "}
                · USD · {stock.exchange} ·{" "}
                <a href="#" className="hover:text-fg-primary underline">
                  Disclaimer
                </a>
              </div>
            </div>

            <div>
              <ChartRangeTabs value={range} onChange={setRange} />
              <div className="mt-3 rounded-xl border border-border bg-bg-base p-4">
                <StockChart
                  data={stock.history ?? []}
                  previousClose={quote?.previousClose}
                  isGain={isGain}
                  height={360}
                />
              </div>
            </div>

            <CompareCards peers={stock.peers ?? []} />

            <NewsSection />
          </div>

          {/* Right rail */}
          <aside className="space-y-4">
            <KeyStatsCard stock={stock} quote={quote} />
            <AboutCard stock={stock} />
          </aside>
        </div>
      </div>
    </>
  );
}

function NewsSection() {
  return (
    <section>
      <h2 className="text-base font-semibold text-fg-primary mb-3">
        In the news
      </h2>
      <div className="space-y-3">
        {[
          {
            source: "Simply Wall Street",
            time: "1 hour ago",
            title:
              "Just Beat Earnings Expectations: Here's What Analysts Are Forecasting For Next Year",
          },
          {
            source: "Reuters",
            time: "3 hours ago",
            title: "Sector rotation lifts large-cap shares to fresh highs",
          },
          {
            source: "Bloomberg",
            time: "Yesterday",
            title:
              "Institutional positioning ahead of next quarter's earnings cycle",
          },
        ].map((n, i) => (
          <article
            key={i}
            className="flex items-start gap-4 rounded-xl border border-border bg-bg-base p-4 hover:bg-bg-subtle/40 transition-colors cursor-pointer"
          >
            <div className="flex-1 min-w-0">
              <div className="text-xs text-fg-muted">
                {n.source} · {n.time}
              </div>
              <div className="text-sm text-fg-primary mt-1 leading-snug">
                {n.title}
              </div>
            </div>
            <div className="h-16 w-24 rounded-lg bg-bg-subtle shrink-0" />
          </article>
        ))}
      </div>
    </section>
  );
}
