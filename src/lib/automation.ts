// Automation rules: start the right playbook when an account meets a condition. Pure, no browser APIs.
// The toggles are stored under `automations` inside settings.expansion_rules (JSON), so no schema change.

export type RuleKey = "red_rescue" | "renewal_prep" | "contact_change";
export type Automations = Record<RuleKey, boolean>;
export const RULES: { key: RuleKey; template: string }[] = [
  { key: "red_rescue", template: "at_risk" },
  { key: "renewal_prep", template: "renewal" },
  { key: "contact_change", template: "contact_change" },
];
export const DEFAULT_AUTOMATIONS: Automations = { red_rescue: false, renewal_prep: false, contact_change: false };
/** A playbook is not started again on the same account within this many days of the last one. */
export const COOLDOWN_DAYS = 60;
/** Renewal prep starts this many days before the renewal date. */
export const RENEWAL_LEAD_DAYS = 90;

export function readAutomations(expansionRules: unknown): Automations {
  const saved = (expansionRules && typeof expansionRules === "object" ? (expansionRules as { automations?: Partial<Automations> }).automations : undefined) ?? {};
  return { ...DEFAULT_AUTOMATIONS, ...saved };
}

export type AutoAccount = {
  id: string;
  name: string;
  stage: string;
  band: "green" | "amber" | "red" | null;
  renewalInDays: number | null;
  contactLeft: boolean;
};
export type AutoRun = { account_id: string; template_id: string | null; started_on: string; status: string; open: boolean };
export type Planned = { accountId: string; name: string; rule: RuleKey; templateId: string };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * Which playbooks the rules would start today. One per account at most (the first matching rule in
 * RULES order), never on churned accounts, never when the same playbook is running on that account
 * or was started within COOLDOWN_DAYS.
 */
export function planAutomations(
  accounts: AutoAccount[],
  templates: { id: string; key: string }[],
  runs: AutoRun[],
  rules: Automations,
  today: string,
): Planned[] {
  const tplId = new Map(templates.map((x) => [x.key, x.id]));
  const out: Planned[] = [];
  for (const a of accounts) {
    if (a.stage === "Churned" || a.band === null) continue;
    for (const r of RULES) {
      if (!rules[r.key]) continue;
      const id = tplId.get(r.template);
      if (!id) continue;
      const hit =
        r.key === "red_rescue" ? a.band === "red" :
        r.key === "renewal_prep" ? a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= RENEWAL_LEAD_DAYS :
        a.contactLeft;
      if (!hit) continue;
      const recent = runs.some((x) => x.account_id === a.id && x.template_id === id && x.status !== "cancelled" && (x.open || daysBetween(x.started_on, today) < COOLDOWN_DAYS));
      if (recent) continue;
      out.push({ accountId: a.id, name: a.name, rule: r.key, templateId: id });
      break;
    }
  }
  return out;
}

export type StepLike = { title: string; title_fr?: string | null; offset: number; anchor: "start" | "renewal" };
/** Due dates for a playbook's tasks, the same way the Start playbook dialog sets them (never in the past). */
export function dueDates<S extends StepLike>(steps: S[], renewalDate: string | null, today: string): (S & { due: string })[] {
  return steps.map((s) => {
    const base = s.anchor === "renewal" && renewalDate ? renewalDate : today;
    const d = new Date(base + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + s.offset);
    const due = d.toISOString().slice(0, 10);
    return { ...s, due: due < today ? today : due };
  });
}
