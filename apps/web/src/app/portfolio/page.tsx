"use client";

import * as React from "react";
import { useQuery } from "@apollo/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PORTFOLIOS_QUERY } from "@/lib/graphql/operations";

export default function PortfolioIndexPage() {
  const { data, loading } = useQuery(PORTFOLIOS_QUERY);
  const router = useRouter();

  React.useEffect(() => {
    if (!loading && data?.portfolios?.[0]) {
      router.replace(`/portfolio/${data.portfolios[0].id}`);
    }
  }, [data, loading, router]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Portfolios</h1>
      {loading && <p className="text-sm text-fg-muted mt-4">Loading…</p>}
      {!loading && data?.portfolios?.length === 0 && (
        <p className="text-sm text-fg-secondary mt-4">
          No portfolios yet.{" "}
          <Link href="/" className="text-brand hover:underline">
            Go to markets
          </Link>
        </p>
      )}
    </div>
  );
}
