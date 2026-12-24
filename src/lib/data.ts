// Loads a workspace's rows with the signed-in (or anonymous demo) session; row-level security decides what comes back.
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_WS, MAIN_WS } from "./constants";
import { derive, type Portfolio, type Raw } from "./derive";

export type Mode = "demo" | "app";
export const wsOf = (mode: Mode) => (mode === "demo" ? DEMO_WS : MAIN_WS);
/** Today in the user's own time zone (a Sydney morning is already "tomorrow" in UTC). */
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function addMonths(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** Demo dates are stored relative to an anchor day and moved forward so the demo never goes stale. */
export type Shift = { days: number; months: number };
export function shiftRows<R extends Record<string, unknown>>(rows: R[], fields: string[], days: number): R[] {
  if (days === 0) return rows;
  return rows.map((r) => {
    const copy: Record<string, unknown> = { ...r };
    for (const f of fields) {
      const v = copy[f];
      if (typeof v === "string") copy[f] = addDays(v.slice(0, 10), days);
    }
    return copy as R;
  });
}

type Res<T> = { data: T[] | null; error: { message: string } | null };
async function all<T>(build: (from: number, to: number) => PromiseLike<Res<T>>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/** Like `all`, but counts first and fetches every page at once (large tables only). */
async function allParallel<T>(count: () => PromiseLike<{ count: number | null; error: { message: string } | null }>, build: (from: number, to: number) => PromiseLike<Res<T>>): Promise<T[]> {
  const { count: n, error } = await count();
  if (error) throw new Error(error.message);
  const pages = Math.max(1, Math.ceil((n ?? 0) / 1000));
  const res = await Promise.all(Array.from({ length: pages }, (_, i) => build(i * 1000, i * 1000 + 999)));
  const out: T[] = [];
  for (const r of res) {
    if (r.error) throw new Error(r.error.message);
    out.push(...(r.data ?? []));
  }
  // Rows added between the count and the pages land in a last sequential pass.
  if ((res.at(-1)?.data?.length ?? 0) === 1000) out.push(...(await all((f, t) => build(pages * 1000 + f, pages * 1000 + t))));
  return out;
}

export async function getShift(ws: string): Promise<Shift> {
  if (ws !== DEMO_WS) return { days: 0, months: 0 };
  const { data, error } = await supabase.from("workspaces").select("demo_anchor").eq("id", ws).maybeSingle();
  if (error) throw new Error(error.message);
  const anchor = data?.demo_anchor;
  if (!anchor) return { days: 0, months: 0 };
  const today = todayIso();
  const now = new Date(today + "T00:00:00Z");
  const a = new Date(anchor + "T00:00:00Z");
  return {
    days: Math.max(0, Math.round((now.getTime() - a.getTime()) / 86_400_000)),
    months: Math.max(0, (now.getUTCFullYear() - a.getUTCFullYear()) * 12 + now.getUTCMonth() - a.getUTCMonth()),
  };
}

export async function loadPortfolio(mode: Mode): Promise<Portfolio & { shift: Shift }> {
  const ws = wsOf(mode);
  const today = todayIso();
  const shift = await getShift(ws);
  const storedBefore = addDays(today, -14 - shift.days);
  const [accounts, members, products, tpv, signals, settings, alertStates, templates, runs, tasks, outcomes, goals, scoresBefore] =
    await Promise.all([
      all((f, t) => supabase.from("accounts").select("*").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) => supabase.from("members").select("*").eq("workspace_id", ws).order("full_name").range(f, t)),
      all((f, t) => supabase.from("account_products").select("*").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) => supabase.from("tpv_monthly").select("account_id, month, tpv").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) => supabase.from("signals").select("*").eq("workspace_id", ws).order("account_id").range(f, t)),
      supabase.from("settings").select("*").eq("workspace_id", ws).maybeSingle(),
      all((f, t) => supabase.from("alert_states").select("*").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) => supabase.from("playbook_templates").select("*").eq("workspace_id", ws).order("name").range(f, t)),
      all((f, t) => supabase.from("playbook_runs").select("*").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) => supabase.from("tasks").select("*").eq("workspace_id", ws).order("due_date").order("id").range(f, t)),
      all((f, t) => supabase.from("renewal_outcomes").select("*").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) => supabase.from("success_goals").select("*").eq("workspace_id", ws).order("id").range(f, t)),
      all((f, t) =>
        supabase.from("score_history").select("account_id, score").eq("workspace_id", ws).eq("day", storedBefore).order("account_id").range(f, t),
      ),
    ]);
  if (settings.error) throw new Error(settings.error.message);
  const d = shift.days;
  const raw: Raw = {
    accounts: shiftRows(accounts, ["contract_start", "renewal_date", "churned_on", "value_review_on"], d),
    members,
    products: shiftRows(products, ["activated_on"], d),
    tpv: shift.months ? tpv.map((r) => ({ ...r, month: addMonths(r.month, shift.months) })) : tpv,
    signals: shiftRows(signals, ["as_of", "last_login", "last_contact"], d),
    settings: settings.data,
    alertStates: shiftRows(alertStates, ["snoozed_until", "updated_at"], d),
    templates,
    runs: shiftRows(runs, ["started_on"], d),
    tasks: shiftRows(tasks, ["due_date"], d),
    outcomes: shiftRows(outcomes, ["renewal_date", "recorded_on"], d),
    goals: shiftRows(goals, ["due_on", "agreed_on"], d),
    scoresBefore,
  };
  if (mode === "demo") saveDemoCache({ day: today, at: Date.now(), shift, raw });
  return { ...derive(raw, today), shift };
}

// The demo portfolio is kept in the browser for the same day, so a return visit opens at once
// while fresh data loads in the background. Demo only: the real workspace is never stored locally.
const DEMO_CACHE = "vitals-demo-cache-v1";
type DemoCache = { day: string; at: number; shift: Shift; raw: Raw };
function saveDemoCache(c: DemoCache) {
  try {
    localStorage.setItem(DEMO_CACHE, JSON.stringify(c));
  } catch {
    /* storage full or blocked: the cache is optional */
  }
}
function readDemoCache(): DemoCache | null {
  try {
    if (typeof window === "undefined") return null;
    const c = JSON.parse(localStorage.getItem(DEMO_CACHE) ?? "null") as DemoCache | null;
    return c && c.day === todayIso() && c.raw ? c : null;
  } catch {
    return null;
  }
}

export const portfolioQuery = (mode: Mode) =>
  queryOptions({
    queryKey: ["portfolio", mode],
    queryFn: () => loadPortfolio(mode),
    staleTime: 60_000,
    initialData: () => {
      if (mode !== "demo") return undefined;
      const c = readDemoCache();
      return c ? { ...derive(c.raw, c.day), shift: c.shift } : undefined;
    },
    initialDataUpdatedAt: () => (mode === "demo" ? (readDemoCache()?.at ?? 0) : 0),
  });

/** The last 90 days of stored daily scores, for the portfolio trend on Dashboards. */
export async function loadScoreHistory(mode: Mode, shiftDays: number) {
  const ws = mode === "demo" ? DEMO_WS : MAIN_WS;
  const since = addDays(todayIso(), -90 - shiftDays);
  const rows = await allParallel(
    () => supabase.from("score_history").select("account_id", { count: "exact", head: true }).eq("workspace_id", ws).gte("day", since),
    (f, t) => supabase.from("score_history").select("account_id, day, score").eq("workspace_id", ws).gte("day", since).order("day").order("account_id").range(f, t),
  );
  return shiftRows(rows, ["day"], shiftDays);
}
export const scoreHistoryQuery = (mode: Mode, shiftDays: number) =>
  queryOptions({ queryKey: ["score-history", mode, shiftDays], queryFn: () => loadScoreHistory(mode, shiftDays), staleTime: 5 * 60_000 });

/** Stored scores of the given accounts (for the health model check), shifted like the rest. */
export async function loadScoresFor(ids: string[], shiftDays: number) {
  if (!ids.length) return [];
  const rows = await allParallel(
    () => supabase.from("score_history").select("account_id", { count: "exact", head: true }).in("account_id", ids),
    (f, t) => supabase.from("score_history").select("account_id, day, score").in("account_id", ids).order("account_id").order("day").range(f, t),
  );
  return shiftRows(rows, ["day"], shiftDays);
}

/** The latest audit entries of the workspace (CS Lead only outside the demo; RLS returns nothing to others). */
export async function loadAudit(mode: Mode) {
  const ws = mode === "demo" ? DEMO_WS : MAIN_WS;
  const { data, error } = await supabase.from("audit_log").select("id, account_id, entity, action, changes, changed_by, changed_at").eq("workspace_id", ws).order("changed_at", { ascending: false }).limit(2000);
  if (error) throw new Error(error.message);
  return data ?? [];
}
export const auditQuery = (mode: Mode) => queryOptions({ queryKey: ["audit", mode], queryFn: () => loadAudit(mode), staleTime: 30_000 });

export async function loadAccountDetail(accountId: string, shiftDays: number) {
  // Histories are read newest first, so the limit drops the oldest rows, then put back in date order.
  const [contacts, activities, history, signalHistory, complaints] = await Promise.all([
    supabase.from("contacts").select("*").eq("account_id", accountId).order("name"),
    supabase.from("activities").select("*").eq("account_id", accountId).order("occurred_on", { ascending: false }),
    supabase.from("score_history").select("day, score").eq("account_id", accountId).order("day", { ascending: false }).limit(400),
    supabase.from("signal_history").select("*").eq("account_id", accountId).order("as_of", { ascending: false }).limit(400),
    supabase.from("complaints").select("*").eq("account_id", accountId).order("opened_on", { ascending: false }),
  ]);
  const err = contacts.error ?? activities.error ?? history.error ?? signalHistory.error ?? complaints.error;
  if (err) throw new Error(err.message);
  return {
    contacts: contacts.data ?? [],
    activities: shiftRows(activities.data ?? [], ["occurred_on"], shiftDays),
    history: shiftRows((history.data ?? []).reverse(), ["day"], shiftDays),
    signalHistory: shiftRows((signalHistory.data ?? []).reverse(), ["as_of"], shiftDays),
    complaints: shiftRows(complaints.data ?? [], ["opened_on", "resolved_on"], shiftDays),
  };
}
export const accountDetailQuery = (mode: Mode, accountId: string, shiftDays: number) =>
  queryOptions({
    queryKey: ["account-detail", mode, accountId, shiftDays],
    queryFn: () => loadAccountDetail(accountId, shiftDays),
  });
