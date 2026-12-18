// Server-only: stores today's health score for every active account in the real workspace.
import { MAIN_WS } from "./constants";
import { derive, type Raw } from "./derive";
import { dueDates, planAutomations, type StepLike } from "./automation";
import { digestEmail, digestFor } from "./digest";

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

/** The weekly digest goes out on Mondays (UTC), and only from the scheduled job. */
export function sendsDigest(today: string, fromJob: boolean): boolean {
  return fromJob && new Date(today + "T00:00:00Z").getUTCDay() === 1;
}

/** `fromJob` is true only for the scheduled daily job: a member's manual refresh must never send email. */
export async function snapshotScores(opts: { fromJob?: boolean } = {}): Promise<number> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const ws = MAIN_WS;
  const today = new Date().toISOString().slice(0, 10);
  const [accounts, products, tpv, signals, settings, templates, runs, tasks, members] = await Promise.all([
    all((f, t) => db.from("accounts").select("*").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("account_products").select("*").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("tpv_monthly").select("account_id, month, tpv").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("signals").select("*").eq("workspace_id", ws).order("account_id").range(f, t)),
    db.from("settings").select("*").eq("workspace_id", ws).maybeSingle(),
    all((f, t) => db.from("playbook_templates").select("*").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("playbook_runs").select("*").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("tasks").select("id, run_id, done_at, title, due_date, owner_id, account_id").eq("workspace_id", ws).order("id").range(f, t)),
    all((f, t) => db.from("members").select("*").eq("workspace_id", ws).order("id").range(f, t)),
  ]);
  const raw: Raw = {
    accounts,
    members,
    products,
    tpv,
    signals,
    settings: settings.data,
    alertStates: [],
    templates,
    runs,
    tasks: [],
    outcomes: [],
    goals: [],
    scoresBefore: [],
  };
  const p = derive(raw, today);
  const rows = p.active.filter((a) => a.health)
    .map((a) => ({ account_id: a.id, day: today, workspace_id: ws, score: a.health?.score ?? 0 }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("score_history").upsert(rows.slice(i, i + 500), { onConflict: "account_id,day" });
    if (error) throw new Error(error.message);
  }
  await runAutomations(db, p, runs, tasks, today);
  // Mondays, scheduled job only: the weekly digest to every member with an email (the CS Lead gets the whole workspace).
  if (sendsDigest(today, opts.fromJob === true)) await sendDigests(db, p, tasks, today);
  return rows.length;
}

/** Starts the playbooks the enabled automation rules call for (see src/lib/automation.ts). */
async function runAutomations(
  db: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  p: ReturnType<typeof derive>,
  runs: { id: string; account_id: string; template_id: string | null; started_on: string; status: string }[],
  tasks: { run_id: string | null; done_at: string | null }[],
  today: string,
) {
  const plan = planAutomations(
    p.active.map((a) => ({ id: a.id, name: a.name, stage: a.stage, band: a.health?.band ?? null, renewalInDays: a.renewalInDays, contactLeft: !!a.signals?.main_contact_left })),
    p.templates,
    runs.map((r) => ({ ...r, open: tasks.some((k) => k.run_id === r.id && !k.done_at) })),
    p.automations,
    today,
  );
  for (const x of plan) {
    const tpl = p.templates.find((y) => y.id === x.templateId);
    const acc = p.active.find((a) => a.id === x.accountId);
    if (!tpl || !acc) continue;
    const runId = crypto.randomUUID();
    const { error } = await db.from("playbook_runs").insert({ id: runId, workspace_id: MAIN_WS, account_id: acc.id, template_id: tpl.id, name: tpl.name, name_fr: tpl.name_fr, started_on: today, started_by: null });
    if (error) throw new Error(error.message);
    const steps = Array.isArray(tpl.steps) ? (tpl.steps as unknown as StepLike[]) : [];
    const { error: e2 } = await db.from("tasks").insert(
      dueDates(steps, acc.renewal_date, today).map((s) => ({ workspace_id: MAIN_WS, account_id: acc.id, run_id: runId, title: s.title, title_fr: s.title_fr ?? null, due_date: s.due, owner_id: acc.owner_id })),
    );
    if (e2) throw new Error(e2.message);
  }
}

async function sendDigests(
  db: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  p: ReturnType<typeof derive>,
  tasks: { title: string; due_date: string; owner_id: string | null; done_at: string | null; account_id: string }[],
  today: string,
) {
  const { sendEmail } = await import("./access.server");
  const { data: roles } = await db.from("user_roles").select("user_id, role");
  const appUrl = `${process.env["APP_URL"] || "https://vitals.samybosvy.com"}/app/today`;
  const accounts = p.active.map((a) => ({ id: a.id, name: a.name, owner_id: a.owner_id, band: a.health?.band ?? null, score: a.health?.score ?? null, renewalInDays: a.renewalInDays, annual_revenue: Number(a.annual_revenue) }));
  const names = new Map(p.accounts.map((a) => [a.id, a.name]));
  const list = tasks.map((k) => ({ ...k, account: names.get(k.account_id) ?? "" }));
  for (const m of p.members) {
    if (!m.email || !m.user_id) continue;
    const role = (roles ?? []).find((r) => r.user_id === m.user_id)?.role;
    if (role === "viewer") continue;
    const d = digestFor(accounts, list, role === "owner" ? null : m.id, today);
    const mail = digestEmail(d, m.full_name.split(" ")[0] ?? m.full_name, "en", appUrl);
    const r = await sendEmail({ to: m.email, ...mail });
    if (!r.sent) console.error("digest not sent", m.id, r.error);
  }
}
