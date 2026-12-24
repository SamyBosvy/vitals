// Accounts list: filters, saved views and sorting. Pure.
export type Filters = {
  band: string; owner: string; stage: string; country: string; segment: string; product: string;
  renew: "all" | "90" | "quarter"; expansion: boolean;
};
export const NO_FILTERS: Filters = { band: "all", owner: "all", stage: "active", country: "all", segment: "all", product: "all", renew: "all", expansion: false };

export type SortKey = "name" | "score" | "tpv" | "revenue" | "renewal" | "alerts";
export type Dir = "asc" | "desc";
export const DEFAULT_DIR: Record<SortKey, Dir> = { name: "asc", score: "asc", tpv: "desc", revenue: "desc", renewal: "asc", alerts: "desc" };

type Row = {
  id: string; name: string; owner_id: string | null; stage: string; country: string; segment: string;
  health: { band: string; score: number } | null; renewalInDays: number | null; renewal_date: string | null;
  products: { product: string }[]; expansions: unknown[]; latestTpv: number; annual_revenue: number; alerts: { state: string }[];
};

/** Days left in the calendar quarter that contains `today` (inclusive of today). */
export function daysToQuarterEnd(today: string): number {
  const d = new Date(today + "T00:00:00Z");
  const end = new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3 + 3, 0));
  return Math.round((end.getTime() - d.getTime()) / 86_400_000);
}

export function filterAccounts<R extends Row>(rows: R[], f: Filters, today: string, matchIds?: Set<string> | null): R[] {
  const qEnd = daysToQuarterEnd(today);
  return rows.filter((a) => {
    if (matchIds && !matchIds.has(a.id)) return false;
    // "risk" is the app-wide meaning of at risk: amber or red.
    if (f.band === "risk" ? !a.health || a.health.band === "green" : f.band !== "all" && a.health?.band !== f.band) return false;
    if (f.owner !== "all" && a.owner_id !== f.owner) return false;
    if (f.stage !== "all" && (f.stage === "active" ? a.stage === "Churned" : a.stage !== f.stage)) return false;
    if (f.country !== "all" && a.country !== f.country) return false;
    if (f.segment !== "all" && a.segment !== f.segment) return false;
    if (f.product !== "all") {
      const held = a.products.some((p) => p.product === f.product);
      if (f.product.startsWith("no:") ? a.products.some((p) => p.product === f.product.slice(3)) : !held) return false;
    }
    if (f.renew !== "all") {
      const limit = f.renew === "90" ? 90 : qEnd;
      if (a.renewalInDays === null || a.renewalInDays < 0 || a.renewalInDays > limit) return false;
    }
    if (f.expansion && a.expansions.length === 0) return false;
    return true;
  });
}

export function sortAccounts<R extends Row>(rows: R[], key: SortKey, dir: Dir): R[] {
  const val = (a: R): number | string => {
    switch (key) {
      case "name": return a.name.toLowerCase();
      case "score": return a.health?.score ?? 999;
      case "tpv": return a.latestTpv;
      case "revenue": return a.annual_revenue;
      case "renewal": return a.renewal_date ?? "9999";
      case "alerts": return a.alerts.filter((x) => x.state === "open").length;
    }
  };
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((x, y) => {
    const a = val(x);
    const b = val(y);
    const c = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
    return c * sign || x.name.localeCompare(y.name);
  });
}

/** Whether the list shows exactly this view, to highlight its button. */
export function sameView(v: SavedView, now: Omit<SavedView, "name">): boolean {
  const keys = Object.keys(NO_FILTERS) as (keyof Filters)[];
  return v.sort === now.sort && v.dir === now.dir && keys.every((k) => (v.filters[k] ?? NO_FILTERS[k]) === now.filters[k]);
}

/** How many filters differ from the default list. */
export const activeFilters = (f: Filters): number => (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((k) => f[k] !== NO_FILTERS[k]).length;

export type SavedView = { name: string; filters: Filters; sort: SortKey; dir: Dir };
