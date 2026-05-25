"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Search, Sun, Moon } from "lucide-react";
import { useThemeStore } from "@/stores/themeStore";

export function Header() {
  const { theme, toggle } = useThemeStore();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-border bg-bg-base px-4 lg:px-6">
      {/* Hamburger + Logo */}
      <button
        className="flex h-10 w-10 items-center justify-center rounded-full text-fg-secondary hover:bg-bg-subtle"
        aria-label="Menu"
      >
        <Menu className="h-5 w-5" strokeWidth={1.8} />
      </button>
      <Link href="/" className="flex items-center gap-1 shrink-0 mr-2">
        <span className="text-[22px] font-normal tracking-tight">
          <span className="text-[#4285F4]">G</span>
          <span className="text-[#EA4335]">o</span>
          <span className="text-[#FBBC05]">o</span>
          <span className="text-[#4285F4]">g</span>
          <span className="text-[#34A853]">l</span>
          <span className="text-[#EA4335]">e</span>
        </span>
        <span className="text-[22px] font-normal text-fg-secondary">
          Finance
        </span>
      </Link>

      {/* Centered search bar */}
      <div className="flex-1 flex justify-center">
        <SearchBar />
      </div>

      {/* Classic / Beta toggle */}
      <div className="flex items-center rounded-full border border-border bg-bg-base p-1 text-sm shrink-0">
        <button className="flex items-center gap-1.5 rounded-full bg-gain-bg px-3 py-1 text-gain font-medium">
          <span className="text-xs">✓</span>
          Classic
        </button>
        <button className="px-3 py-1 text-fg-secondary hover:text-fg-primary">
          Beta
        </button>
      </div>

      <button
        onClick={toggle}
        className="flex h-10 w-10 items-center justify-center rounded-full text-fg-secondary hover:bg-bg-subtle"
        aria-label="Toggle theme"
      >
        {theme === "dark" ? (
          <Sun className="h-5 w-5" strokeWidth={1.8} />
        ) : (
          <Moon className="h-5 w-5" strokeWidth={1.8} />
        )}
      </button>
    </header>
  );
}

function SearchBar() {
  return (
    <div className="w-full max-w-[720px]">
      <div className="flex h-12 items-center gap-3 rounded-full bg-bg-subtle px-4 hover:shadow-md focus-within:bg-bg-base focus-within:shadow-md transition-shadow">
        <Search className="h-5 w-5 text-fg-muted shrink-0" strokeWidth={1.8} />
        <input
          placeholder="Search for stocks, ETFs & more"
          className="flex-1 bg-transparent text-base outline-none placeholder:text-fg-muted"
        />
      </div>
    </div>
  );
}
