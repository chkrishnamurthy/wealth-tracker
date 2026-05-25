import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

interface Crumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-fg-muted">
      {items.map((c, i) => (
        <React.Fragment key={i}>
          {c.href ? (
            <Link href={c.href} className="hover:text-fg-primary">
              {c.label}
            </Link>
          ) : (
            <span className="text-fg-primary">{c.label}</span>
          )}
          {i < items.length - 1 && (
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
