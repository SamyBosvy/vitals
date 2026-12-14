import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/lib/i18n";

/** Grey shapes in the layout of what's coming, so the page doesn't jump when data arrives. */
function Wrap({ children, className }: { children: ReactNode; className?: string | undefined }) {
  const t = useT();
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{t("Loading…", "Chargement…")}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

/** A list of rows: a short title line and a longer detail line each (timeline, notes, contacts, audit). */
export function ListPlaceholder({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <Wrap className={className}>
      <ul className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex gap-3 rounded-lg border bg-card p-3">
            <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5" style={{ width: `${45 + ((i * 17) % 35)}%` }} />
              <Skeleton className="h-3" style={{ width: `${70 + ((i * 11) % 25)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Wrap>
  );
}

/** A grid of stat cards followed by a chart block (value tab, dashboards). */
export function CardsPlaceholder({ cards = 4, chart = true, className }: { cards?: number; chart?: boolean; className?: string }) {
  return (
    <Wrap className={className}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="space-y-2 rounded-lg border bg-card p-3">
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-6 w-1/2" />
          </div>
        ))}
      </div>
      {chart ? <Skeleton className="mt-3 h-40 w-full rounded-lg" /> : null}
    </Wrap>
  );
}

/** A single chart-sized block. */
export function ChartPlaceholder({ className = "h-40" }: { className?: string }) {
  return (
    <Wrap>
      <Skeleton className={`w-full rounded-lg ${className}`} />
    </Wrap>
  );
}
