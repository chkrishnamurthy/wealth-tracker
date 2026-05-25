import * as React from "react";
import Link from "next/link";
import { Plus, BarChart3 } from "lucide-react";

export function PortfolioCTACard() {
  return (
    <div className="rounded-2xl border border-border bg-bg-base p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand/10 shrink-0">
          <BarChart3 className="h-5 w-5 text-brand" strokeWidth={1.8} />
        </div>
        <div className="flex-1 text-sm text-fg-primary">
          Create a portfolio to view your investments in one place
        </div>
      </div>
      <Link
        href="/portfolio"
        className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-full border border-border text-sm font-medium text-brand hover:bg-bg-subtle"
      >
        <Plus className="h-4 w-4" strokeWidth={2} />
        New portfolio
      </Link>
    </div>
  );
}
