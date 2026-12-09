// Server-only: stores today's health score for every active account in the real workspace.
import { MAIN_WS } from "./constants";
import { derive, type Raw } from "./derive";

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

export async function snapshotScores(): Promise<number> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const ws = MAIN_WS;
  const today = new Date().toISOString().slice(0, 10);
  const [accounts, products, tpv, signals, settings] = await Promise.all([
    all((f, t) => db.from("accounts").select("*").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("account_products").select("*").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("tpv_monthly").select("account_id, month, tpv").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("signals").select("*").eq("workspace_id", ws).order("account_id").range(f, t)),
    db.from("settings").select("*").eq("workspace_id", ws).maybeSingle(),
  ]);
  const raw: Raw = {
    accounts,
    members: [],
    products,
    tpv,
    signals,
    settings: settings.data,
    alertStates: [],
    templates: [],
    runs: [],
    tasks: [],
    outcomes: [],
    goals: [],
    scoresBefore: [],
  };
  const rows = derive(raw, today)
    .active.filter((a) => a.health)
    .map((a) => ({ account_id: a.id, day: today, workspace_id: ws, score: a.health?.score ?? 0 }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("score_history").upsert(rows.slice(i, i + 500), { onConflict: "account_id,day" });
    if (error) throw new Error(error.message);
  }
  return rows.length;
}
