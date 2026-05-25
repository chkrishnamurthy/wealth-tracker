"use client";

import * as React from "react";
import Link from "next/link";
import { List, Plus } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface ListTab {
  id: string;
  name: string;
  count: number;
  href: string;
}

interface ListTabsProps {
  tabs: ListTab[];
  activeId: string;
  onNewList?: () => void;
}

export function ListTabs({ tabs, activeId, onNewList }: ListTabsProps) {
  return (
    <div className="flex items-center gap-3 overflow-x-auto pb-px">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={cn(
              "relative flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors whitespace-nowrap",
              active
                ? "border-brand bg-bg-base text-brand"
                : "border-border bg-bg-base text-fg-secondary hover:border-border-strong hover:text-fg-primary",
            )}
          >
            <List className="h-4 w-4" strokeWidth={1.8} />
            <span className="font-medium">{tab.name}</span>
            <span
              className={cn(
                "text-xs tabular-nums",
                active ? "text-brand" : "text-fg-muted",
              )}
            >
              {tab.count}
            </span>
            {active && (
              <span className="absolute -bottom-[1px] left-4 right-4 h-0.5 rounded-full bg-brand" />
            )}
          </Link>
        );
      })}
      <button
        onClick={onNewList}
        className="flex items-center gap-1 px-3 py-2 text-sm font-medium text-brand hover:text-brand-hover whitespace-nowrap"
      >
        <Plus className="h-4 w-4" strokeWidth={2} />
        New list
      </button>
    </div>
  );
}
