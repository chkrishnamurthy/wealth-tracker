"use client";

import * as React from "react";
import { useQuery } from "@apollo/client";
import { useRouter } from "next/navigation";
import {
  WATCHLISTS_QUERY,
  TOP_MOVERS_QUERY,
} from "@/lib/graphql/operations";

// Default to the first watchlist (matches Google Finance behavior on /lists)
export default function WatchlistIndexPage() {
  const { data, loading } = useQuery(WATCHLISTS_QUERY);
  const router = useRouter();

  React.useEffect(() => {
    if (!loading && data?.watchlists?.[0]) {
      router.replace(`/watchlist/${data.watchlists[0].id}`);
    }
  }, [data, loading, router]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      {loading ? (
        <div className="h-12 w-48 bg-bg-subtle rounded animate-pulse" />
      ) : (
        <div className="text-sm text-fg-secondary">No lists yet</div>
      )}
    </div>
  );
}
