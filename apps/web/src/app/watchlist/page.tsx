"use client";

import * as React from "react";
import { useQuery } from "@apollo/client";
import { WATCHLISTS_QUERY } from "@/lib/graphql/operations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

export default function WatchlistPage() {
  const { data, loading } = useQuery(WATCHLISTS_QUERY);
  const lists = data?.watchlists ?? [];

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Watchlists</h1>
        <p className="text-sm text-fg-secondary mt-1">
          Track stocks you don't own yet.
        </p>
      </header>

      {loading && (
        <div className="h-48 rounded-lg border border-border bg-bg-base animate-pulse" />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {lists.map(
          (wl: {
            id: string;
            name: string;
            items: { symbol: string; name: string; sector: string }[];
          }) => (
            <Card key={wl.id}>
              <CardHeader>
                <CardTitle>{wl.name}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {wl.items.length === 0 ? (
                  <p className="p-5 text-sm text-fg-muted">Empty</p>
                ) : (
                  <ul>
                    {wl.items.map((s) => (
                      <li
                        key={s.symbol}
                        className="flex items-center justify-between px-5 py-3 border-b border-border last:border-0"
                      >
                        <div>
                          <div className="text-sm font-medium">{s.symbol}</div>
                          <div className="text-xs text-fg-muted">{s.name}</div>
                        </div>
                        <span className="text-xs text-fg-muted">
                          {s.sector}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ),
        )}
      </div>
    </div>
  );
}
