import * as React from "react";
import { Calendar, Globe, Users, ChevronDown } from "lucide-react";

interface Stock {
  founded?: number | null;
  website?: string | null;
  employees?: number | null;
  description?: string | null;
}

export function AboutCard({ stock }: { stock: Stock }) {
  return (
    <div className="rounded-2xl border border-border bg-bg-base">
      <div className="flex items-center justify-between p-5 pb-3">
        <h3 className="text-sm font-semibold text-fg-primary">About</h3>
        <button className="text-fg-muted hover:text-fg-primary">
          <ChevronDown className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
      <dl className="px-5 pb-5 space-y-3">
        {stock.founded != null && (
          <Row icon={Calendar} label="Founded" value={stock.founded} />
        )}
        {stock.website && (
          <Row
            icon={Globe}
            label="Website"
            value={
              <a
                href={`https://${stock.website}`}
                target="_blank"
                rel="noreferrer"
                className="text-brand hover:underline"
              >
                {stock.website}
              </a>
            }
          />
        )}
        {stock.employees != null && (
          <Row
            icon={Users}
            label="Employees"
            value={stock.employees.toLocaleString("en-US")}
          />
        )}
      </dl>
      {stock.description && (
        <div className="border-t border-border p-5 text-sm text-fg-secondary leading-relaxed">
          {stock.description}
        </div>
      )}
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="flex items-center gap-2 text-xs uppercase tracking-wide text-fg-muted">
        <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
        {label}
      </dt>
      <dd className="text-sm text-fg-primary tabular-nums">{value}</dd>
    </div>
  );
}
