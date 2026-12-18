import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { COOLDOWN_DAYS, RENEWAL_LEAD_DAYS, RULES, dueDates, planAutomations, type Automations, type RuleKey } from "@/lib/automation";
import { useT } from "@/lib/i18n";
import { rulesJson } from "@/lib/targets";
import { useWorkspace } from "@/lib/workspace";
import { stepsOf, templateName } from "./dialogs";

/** Settings card: switch the automation rules on or off, preview what they would start today, run them now. */
export function AutomationsSection() {
  const t = useT();
  const ws = useWorkspace();
  const { p } = ws;
  const [rules, setRules] = useState<Automations>(p.automations);
  const [busy, setBusy] = useState(false);
  const text: Record<RuleKey, [string, string]> = {
    red_rescue: [t("When an account turns red", "Quand un compte passe au rouge"), t("start At-risk rescue for its owner.", "lancer le plan de redressement pour son responsable.")],
    renewal_prep: [t(`${RENEWAL_LEAD_DAYS} days before renewal`, `${RENEWAL_LEAD_DAYS} jours avant le renouvellement`), t("start Renewal prep (90 / 60 / 30 days).", "lancer la préparation du renouvellement (90 / 60 / 30 jours).")],
    contact_change: [t("When the main contact leaves", "Quand le contact principal part"), t("start Main contact change.", "lancer le changement de contact.")],
  };
  const runs = useMemo(
    () => p.runs.map((r) => ({ ...r, open: p.tasks.some((k) => k.run_id === r.id && !k.done_at) })),
    [p.runs, p.tasks],
  );
  const plan = useMemo(
    () =>
      planAutomations(
        p.active.map((a) => ({ id: a.id, name: a.name, stage: a.stage, band: a.health?.band ?? null, renewalInDays: a.renewalInDays, contactLeft: !!a.signals?.main_contact_left })),
        p.templates,
        runs,
        rules,
        p.today,
      ),
    [p.active, p.templates, runs, rules, p.today],
  );
  const dirty = RULES.some((r) => rules[r.key] !== p.automations[r.key]);
  const leadOnly = () => {
    if (ws.isDemo) return ws.guard();
    if (!ws.isLead) { toast.info(t("Only the CS Lead can change this.", "Seul le responsable CS peut modifier ceci.")); return false; }
    return true;
  };
  const save = async () => {
    if (!leadOnly()) return;
    await ws.save(supabase.from("settings").update({ expansion_rules: rulesJson(p, { automations: rules }) as unknown as NonNullable<Json> }).eq("workspace_id", ws.wsId), t("Automations saved. They run every morning.", "Automatisations enregistrées. Elles s'exécutent chaque matin."));
  };
  const runNow = async () => {
    if (!leadOnly() || !plan.length) return;
    setBusy(true);
    const runRows = plan.map((x) => {
      const tpl = p.templates.find((y) => y.id === x.templateId);
      return { id: crypto.randomUUID(), account_id: x.accountId, template_id: x.templateId, name: tpl?.name ?? "", name_fr: tpl?.name_fr ?? null, started_on: p.today, started_by: ws.userId };
    });
    const taskRows = runRows.flatMap((r) => {
      const tpl = p.templates.find((y) => y.id === r.template_id);
      const acc = p.active.find((a) => a.id === r.account_id);
      if (!tpl || !acc) return [];
      return dueDates(stepsOf(tpl), acc.renewal_date, p.today).map((s) => ({ account_id: acc.id, run_id: r.id, title: s.title, title_fr: s.title_fr ?? null, due_date: s.due, owner_id: acc.owner_id ?? ws.userId }));
    });
    const ok = await ws.save(supabase.from("playbook_runs").insert(runRows));
    if (ok) await ws.save(supabase.from("tasks").insert(taskRows), t(`${runRows.length} ${runRows.length === 1 ? "playbook" : "playbooks"} started.`, `${runRows.length} plan${runRows.length > 1 ? "s" : ""} d'action lancé${runRows.length > 1 ? "s" : ""}.`));
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {RULES.map((r) => {
          const tpl = p.templates.find((x) => x.key === r.template);
          return (
            <li key={r.key} className="flex items-start justify-between gap-3">
              <label htmlFor={`auto-${r.key}`} className="text-sm">
                <span className="font-medium">{text[r.key][0]}</span>, {text[r.key][1]}
                {!tpl ? <span className="block text-xs text-band-red-fg">{t("Its playbook template is missing.", "Le modèle de plan d'action est introuvable.")}</span> : null}
              </label>
              <Switch id={`auto-${r.key}`} checked={rules[r.key]} onCheckedChange={(c) => setRules((v) => ({ ...v, [r.key]: c }))} />
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{t(`One playbook per account at a time; the same playbook is not restarted within ${COOLDOWN_DAYS} days. Churned accounts are skipped. Rules run every morning with the daily scores.`, `Un plan d'action par compte à la fois ; le même plan d'action n'est pas relancé avant ${COOLDOWN_DAYS} jours. Les comptes perdus sont ignorés. Les règles s'exécutent chaque matin, avec le calcul des scores.`)}</p>
      <div className="rounded-md border p-3">
        <div className="text-sm font-medium">{plan.length ? t(`With these rules, ${plan.length} ${plan.length === 1 ? "playbook" : "playbooks"} would start today`, `Avec ces règles, ${plan.length} plan${plan.length > 1 ? "s" : ""} d'action démarrerai${plan.length > 1 ? "ent" : "t"} aujourd'hui`) : t("With these rules, nothing would start today.", "Avec ces règles, rien ne démarrerait aujourd'hui.")}</div>
        {plan.length ? (
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm">
            {plan.map((x) => {
              const tpl = p.templates.find((y) => y.id === x.templateId);
              return <li key={x.accountId} className="flex justify-between gap-2"><span className="truncate">{x.name}</span><span className="shrink-0 text-muted-foreground">{tpl ? templateName(t, tpl) : ""}</span></li>;
            })}
          </ul>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={!dirty}>{t("Save automations", "Enregistrer les automatisations")}</Button>
        <Button variant="outline" onClick={runNow} disabled={busy || !plan.length || dirty}>{t("Run now", "Lancer maintenant")}</Button>
      </div>
    </div>
  );
}
