"use client";

import * as React from "react";
import { Search, Sun, Moon } from "lucide-react";
import { useThemeStore } from "@/stores/themeStore";

export function TopBar() {
  const { theme, toggle } = useThemeStore();
  return (
    <header className="flex h-14 items-center gap-4 border-b border-border bg-bg-base px-6">
      <div className="flex h-9 max-w-md flex-1 items-center gap-2 rounded-md border border-border bg-bg-subtle px-3">
        <Search className="h-4 w-4 text-fg-muted" strokeWidth={1.8} />
        <input
          placeholder="Search ticker or company"
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-fg-muted"
        />
        <kbd className="hidden sm:inline rounded border border-border bg-bg-base px-1.5 py-0.5 text-[10px] text-fg-muted">
          ⌘K
        </kbd>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <button
          onClick={toggle}
          className="flex h-9 w-9 items-center justify-center rounded-md text-fg-secondary hover:text-fg-primary hover:bg-bg-subtle"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" strokeWidth={1.8} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.8} />
          )}
        </button>
        <div className="h-8 w-8 rounded-full bg-bg-muted flex items-center justify-center text-xs font-medium text-fg-secondary">
          DU
        </div>
      </div>
    </header>
  );
}
