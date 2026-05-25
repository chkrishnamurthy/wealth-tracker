import * as React from "react";
import { CalendarPlus } from "lucide-react";

interface EarningsEntry {
  month: string; // "MAY"
  day: number; // 27
  name: string;
  fullDate: string; // "May 27, 2026"
}

// In production, derive from a real earnings calendar feed.
const SAMPLE: EarningsEntry[] = [
  { month: "MAY", day: 27, name: "Orient Technologies Ltd", fullDate: "May 27, 2026" },
  { month: "MAY", day: 28, name: "Kcp Ltd.", fullDate: "May 28, 2026, 9:08 AM" },
  { month: "JUN", day: 3, name: "Salesforce Inc.", fullDate: "Jun 3, 2026" },
];

export function EarningsCalendarCard() {
  return (
    <div className="rounded-2xl border border-border bg-bg-base p-5">
      <h3 className="text-sm font-semibold text-fg-primary">Earnings calendar</h3>
      <p className="text-xs text-fg-muted mt-0.5">Based on your watchlist</p>
      <ul className="mt-4 space-y-3">
        {SAMPLE.map((e) => (
          <li key={e.fullDate} className="flex items-center gap-3">
            <div className="flex h-12 w-12 flex-col items-center justify-center rounded-lg border border-border shrink-0">
              <span className="text-[10px] font-medium uppercase tracking-wide text-brand">
                {e.month}
              </span>
              <span className="text-base font-semibold text-fg-primary leading-none">
                {e.day}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm text-fg-primary truncate">{e.name}</div>
              <div className="text-xs text-fg-muted truncate">{e.fullDate}</div>
            </div>
            <button
              className="h-8 w-8 flex items-center justify-center rounded-full text-fg-muted hover:bg-bg-subtle hover:text-fg-primary"
              aria-label="Add to calendar"
            >
              <CalendarPlus className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
