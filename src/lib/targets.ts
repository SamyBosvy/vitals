// Team targets set by the CS Lead: GRR, NRR and the share of red accounts. Stored under `targets`
// inside settings.expansion_rules (with `automations`), so no schema change. Pure.
import type { Automations } from "./automation";
import type { ExpansionRules } from "./health";

export type Targets = { grr: number; nrr: number; redShare: number };
export const DEFAULT_TARGETS: Targets = { grr: 90, nrr: 100, redShare: 10 };

export function readTargets(expansionRules: unknown): Targets {
  const saved = (expansionRules && typeof expansionRules === "object" ? (expansionRules as { targets?: Partial<Targets> }).targets : undefined) ?? {};
  const out = { ...DEFAULT_TARGETS };
  for (const k of Object.keys(out) as (keyof Targets)[]) if (typeof saved[k] === "number" && Number.isFinite(saved[k])) out[k] = saved[k] as number;
  return out;
}

/** The whole JSON written to settings.expansion_rules, so saving one part never drops the others. */
export function rulesJson(p: { rules: ExpansionRules; automations: Automations; targets: Targets }, patch: Partial<{ rules: ExpansionRules; automations: Automations; targets: Targets }> = {}) {
  return { ...(patch.rules ?? p.rules), automations: patch.automations ?? p.automations, targets: patch.targets ?? p.targets };
}

/** Met when at or above target (GRR, NRR) or at or below it (red share). Null when there is no figure. */
export function meets(kind: keyof Targets, actual: number | null, target: number): boolean | null {
  if (actual === null) return null;
  return kind === "redShare" ? actual <= target : actual >= target;
}
