// Turns raw rows into the portfolio view: scores, alerts and expansion candidates. Pure, used by the app and the daily job.
import type { Tables } from "@/integrations/supabase/types";
import { PRODUCTS } from "./constants";
import { readAutomations, type Automations } from "./automation";
import { readTargets, type Targets } from "./targets";
import {
  DEFAULT_RULES,
  DEFAULT_WEIGHTS,
  computeHealth,
  daysBetween,
  detectAlerts,
  findExpansions,
  tpvTrend,
  type Alert,
  type Expansion,
  type ExpansionRules,
  type Health,
  type HealthInput,
  type Weights,
} from "./health";

export type Account = Tables<"accounts">;
export type Member = Tables<"members">;
export type Product = Tables<"account_products">;
export type Signals = Tables<"signals">;
export type Task = Tables<"tasks">;
export type Run = Tables<"playbook_runs">;
export type Template = Tables<"playbook_templates">;
export type Outcome = Tables<"renewal_outcomes">;
export type AlertState = Tables<"alert_states">;
export type Goal = Tables<"success_goals">;
export type SignalPoint = Tables<"signal_history">;
export type Step = { title: string; title_fr?: string; offset: number; anchor: "start" | "renewal" };

export type Raw = {
  accounts: Account[];
  members: Member[];
  products: Product[];
  tpv: Pick<Tables<"tpv_monthly">, "account_id" | "month" | "tpv">[];
  signals: Signals[];
  settings: Tables<"settings"> | null;
  alertStates: AlertState[];
  templates: Template[];
  runs: Run[];
  tasks: Task[];
  outcomes: Outcome[];
  goals: Goal[];
  scoresBefore: { account_id: string; score: number }[];
};

export type AlertView = Alert & {
  state: "open" | "snoozed" | "resolved";
  note: string;
  snoozedUntil: string | null;
};
export type AccountView = Account & {
  owner: Member | null;
  products: Product[];
  tpv: { month: string; tpv: number }[];
  latestTpv: number;
  trend: number | null;
  signals: Signals | null;
  health: Health | null; // null once churned
  healthInput: HealthInput | null;
  scoreBefore: number | null;
  alerts: AlertView[];
  expansions: Expansion[];
  renewalInDays: number | null;
};
export type Portfolio = Omit<Raw, "accounts" | "settings"> & {
  accounts: AccountView[];
  automations: Automations;
  targets: Targets;
  active: AccountView[];
  weights: Weights;
  rules: ExpansionRules;
  today: string;
};

function group<T, K extends string>(rows: T[], key: (r: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

export function derive(raw: Raw, today: string): Portfolio {
  const weights = { ...DEFAULT_WEIGHTS, ...((raw.settings?.health_weights ?? {}) as Partial<Weights>) };
  const savedRules = (raw.settings?.expansion_rules ?? {}) as Partial<ExpansionRules>;
  const rules: ExpansionRules = {
    reader_no_checkout: { ...DEFAULT_RULES.reader_no_checkout, ...savedRules.reader_no_checkout },
    checkout_no_invoicing: { ...DEFAULT_RULES.checkout_no_invoicing, ...savedRules.checkout_no_invoicing },
    growth_entry_plan: { ...DEFAULT_RULES.growth_entry_plan, ...savedRules.growth_entry_plan },
  };
  const members = new Map(raw.members.map((m) => [m.id, m]));
  const products = group(raw.products, (p) => p.account_id);
  const tpv = group(raw.tpv, (p) => p.account_id);
  const signals = new Map(raw.signals.map((s) => [s.account_id, s]));
  const before = new Map(raw.scoresBefore.map((s) => [s.account_id, s.score]));
  const states = group(raw.alertStates, (s) => s.account_id);

  const accounts: AccountView[] = raw.accounts.map((a) => {
    const prods = products.get(a.id) ?? [];
    const series = (tpv.get(a.id) ?? [])
      .map((x) => ({ month: x.month, tpv: Number(x.tpv) }))
      .sort((x, y) => x.month.localeCompare(y.month));
    const trend = tpvTrend(series.map((x) => x.tpv));
    const latestTpv = series[series.length - 1]?.tpv ?? 0;
    const sig = signals.get(a.id) ?? null;
    const churned = a.stage === "Churned";
    const renewalInDays = a.renewal_date ? daysBetween(today, a.renewal_date) : null;
    const healthInput: HealthInput | null = churned
      ? null
      : {
          trendPct: trend,
          productsHeld: prods.length,
          productsActive: prods.filter((p) => p.active_30d).length,
          productsAvailable: PRODUCTS.length,
          signals: sig,
          today,
        };
    const health = healthInput ? computeHealth(healthInput, weights) : null;
    const scoreBefore = before.get(a.id) ?? null;
    const accStates = states.get(a.id) ?? [];
    const alerts: AlertView[] = health
      ? detectAlerts({
          score: health.score,
          band: health.band,
          scoreBefore,
          trendPct: trend,
          renewalInDays,
          signals: sig,
          today,
        }).map((al) => {
          const st = accStates.find((s) => s.type === al.type);
          let state: AlertView["state"] = "open";
          // "Bring back on" a date means the alert is open again that morning.
          if (st?.status === "snoozed" && st.snoozed_until && st.snoozed_until > today) state = "snoozed";
          if (st?.status === "resolved" && daysBetween(st.updated_at.slice(0, 10), today) <= 30) state = "resolved";
          return { ...al, state, note: st?.note ?? "", snoozedUntil: st?.snoozed_until ?? null };
        })
      : [];
    const expansions = health
      ? findExpansions(
          {
            band: health.band,
            sector: a.sector,
            plan: a.plan,
            annualRevenue: Number(a.annual_revenue),
            latestTpv,
            trendPct: trend,
            products: prods.map((p) => ({ product: p.product, monthly_tpv: Number(p.monthly_tpv) })),
          },
          rules,
        )
      : [];
    return {
      ...a,
      annual_revenue: Number(a.annual_revenue),
      owner: a.owner_id ? (members.get(a.owner_id) ?? null) : null,
      products: prods,
      tpv: series,
      latestTpv,
      trend,
      signals: sig,
      health,
      healthInput,
      scoreBefore,
      alerts,
      expansions,
      renewalInDays,
    };
  });
  accounts.sort((x, y) => x.name.localeCompare(y.name));
  return {
    ...raw,
    accounts,
    active: accounts.filter((a) => a.health !== null),
    weights,
    rules,
    automations: readAutomations(raw.settings?.expansion_rules),
    targets: readTargets(raw.settings?.expansion_rules),
    today,
  };
}
