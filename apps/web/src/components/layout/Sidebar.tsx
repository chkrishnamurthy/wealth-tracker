"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LineChart,
  Briefcase,
  Eye,
  BellRing,
  Search,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

const NAV = [
  { href: "/", label: "Markets", icon: LineChart },
  { href: "/portfolio", label: "Portfolios", icon: Briefcase },
  { href: "/watchlist", label: "Watchlists", icon: Eye },
  { href: "/screener", label: "Screener", icon: Search },
  { href: "/alerts", label: "Alerts", icon: BellRing },
] as const;

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-border bg-bg-base">
      <div className="flex h-14 items-center gap-2 px-5 border-b border-border">
        <div className="h-7 w-7 rounded-md bg-fg-primary flex items-center justify-center">
          <span className="text-bg-base text-sm font-bold">P</span>
        </div>
        <span className="text-sm font-semibold tracking-tight">Portfolio</span>
      </div>
      <nav className="flex-1 px-2 py-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-bg-subtle text-fg-primary font-medium"
                  : "text-fg-secondary hover:text-fg-primary hover:bg-bg-subtle",
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={1.8} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-border p-2">
        <Link
          href="/settings"
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-fg-secondary hover:text-fg-primary hover:bg-bg-subtle"
        >
          <Settings className="h-4 w-4" strokeWidth={1.8} />
          Settings
        </Link>
      </div>
    </aside>
  );
}
