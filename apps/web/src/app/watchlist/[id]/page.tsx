"use client";

import * as React from "react";
import { use } from "react";
import { useQuery } from "@apollo/client";
import { ArrowUpDown, Plus } from "lucide-react";
import {
  WATCHLISTS_QUERY,
  TOP_MOVERS_QUERY,
} from "@/lib/graphql/operations";
import { useRealtimeQuotes } from "@/features/market/hooks/useRealtimeQuotes";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ListTabs } from "@/features/watchlist/components/ListTabs";
import { WatchlistRow } from "@/features/watchlist/components/WatchlistRow";
import { PortfolioCTACard } from "@/features/watchlist/components/PortfolioCTACard";
import { EarningsCalendarCard } from "@/features/watchlist/components/EarningsCalendarCard";
import { RelatedStocksCard } from "@/features/watchlist/components/RelatedStocksCard";

interface Stock {
  symbol: string;
  name: string;
  quote: { price: number; change: number; changePercent: number } | null;
}

interface Watchlist {
  id: string;
  name: string;
  items: Stock[];
}

type SortMode = "default" | "dayPctDesc" | "dayPctAsc";

export default function WatchlistDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data, loading } = useQuery(WATCHLISTS_QUERY);
  const movers = useQuery(TOP_MOVERS_QUERY, { variables: { limit: 6 } });

  const [sortMode, setSortMode] = React.useState<SortMode>("default");

  const list = data?.watchlists?.find((w: Watchlist) => w.id === id);
  const tabs =
    data?.watchlists?.map((w: Watchlist) => ({
      id: w.id,
      name: w.name,
      count: w.items.length,
      href: `/watchlist/${w.id}`,
    })) ?? [];

  const symbols = React.useMemo(
    () => list?.items.map((s: Stock) => s.symbol) ?? [],
    [list],
  );
  const liveQuotes = useRealtimeQuotes(symbols);

  type Row = {
    stock: { symbol: string; name: string };
    quote: { price: number; change: number; changePercent: number } | null;
  };

  const enrichedRows = React.useMemo<Row[]>(() => {
    if (!list) return [];
    return list.items.map((s: Stock) => {
      const live = liveQuotes.get(s.symbol);
      const q = live ?? s.quote;
      return {
        stock: { symbol: s.symbol, name: s.name },
        quote: q
          ? {
              price: q.price,
              change: q.change,
              changePercent: q.changePercent,
            }
          : null,
      };
    });
  }, [list, liveQuotes]);

  const sortedRows = React.useMemo<Row[]>(() => {
    if (sortMode === "default") return enrichedRows;
    const copy = [...enrichedRows];
    const dir = sortMode === "dayPctDesc" ? -1 : 1;
    copy.sort((a, b) => {
      const ap = a.quote?.changePercent ?? 0;
      const bp = b.quote?.changePercent ?? 0;
      return dir * (ap - bp);
    });
    return copy;
  }, [enrichedRows, sortMode]);

  const toggleSort = () => {
    setSortMode((m) => (m === "dayPctDesc" ? "dayPctAsc" : "dayPctDesc"));
  };

  if (loading) return <SkeletonPage />;
  if (!list)
    return (
      <div className="mx-auto max-w-7xl px-6 py-10">
        <p className="text-sm text-fg-secondary">Watchlist not found.</p>
      </div>
    );

  const relatedItems =
    movers.data?.topMovers?.map(
      (m: { symbol: string; name: string; quote?: { changePercent: number } }) => ({
        symbol: m.symbol,
        name: m.name,
        changePercent: m.quote?.changePercent ?? 0,
      }),
    ) ?? [];

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <Breadcrumbs
        items={[{ label: "Home", href: "/" }, { label: "Your lists" }]}
      />

      <div className="mt-5 border-b border-border">
        <ListTabs tabs={tabs} activeId={list.id} />
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
        {/* Main list */}
        <div>
          <div className="flex items-center justify-between mb-3 px-1">
            <h1 className="text-base text-fg-primary">{list.name}</h1>
            <div className="flex items-center gap-3">
              <button
                onClick={toggleSort}
                className="flex items-center gap-1 text-sm font-medium text-brand hover:text-brand-hover"
              >
                <ArrowUpDown className="h-4 w-4" strokeWidth={2} />
                Sort by day % change
              </button>
              <button className="flex items-center gap-1.5 rounded-full bg-brand text-white text-sm font-medium px-4 py-2 hover:bg-brand-hover">
                <Plus className="h-4 w-4" strokeWidth={2} />
                Investment
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-bg-base overflow-hidden">
            {sortedRows.length === 0 ? (
              <div className="p-10 text-center text-sm text-fg-muted">
                This list is empty.
              </div>
            ) : (
              sortedRows.map((row) => (
                <WatchlistRow
                  key={row.stock.symbol}
                  stock={row.stock}
                  quote={row.quote}
                />
              ))
            )}
          </div>
        </div>

        {/* Right rail */}
        <aside className="space-y-4">
          <PortfolioCTACard />
          <EarningsCalendarCard />
          <RelatedStocksCard items={relatedItems} />
        </aside>
      </div>
    </div>
  );
}

function SkeletonPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-6 space-y-6">
      <div className="h-4 w-48 bg-bg-subtle rounded animate-pulse" />
      <div className="flex gap-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-10 w-32 bg-bg-subtle rounded-full animate-pulse"
          />
        ))}
      </div>
      <div className="grid grid-cols-[1fr_320px] gap-8">
        <div className="rounded-2xl border border-border h-[500px] bg-bg-base animate-pulse" />
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl border border-border bg-bg-base animate-pulse"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
