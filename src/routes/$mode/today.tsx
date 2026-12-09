import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { BellOff, Check, ListChecks, Mail } from "lucide-react";
import { DraftDialog, PlaybookDialog, ResolveDialog, snoozeAlert, templateName } from "@/components/dialogs";
import { Empty, HealthBadge, PageHeader, Stat } from "@/components/bits";
import { Select } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import type { Situation } from "@/lib/constants";
import { addDays } from "@/lib/data";
import type { AccountView, AlertView } from "@/lib/derive";
import { ALERT_PLAYBOOK, type AlertType } from "@/lib/health";
import { alertText, alertTitle, useFormat, useT } from "@/lib/i18n";
import { VALUE_TASK } from "@/lib/value";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/today")({
  head: () => ({ meta: [{ title: "Today — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Today,
});

const SITUATION_FOR: Record<AlertType, Situation> = {
  score_drop: "at_risk", tpv_drop: "at_risk", renewal_risk: "renewal", no_contact: "check_in", contact_left: "check_in", billing_overdue: "at_risk", chargeback: "at_risk",
};
const SEVERITY: Record<AlertType, number> = { score_drop: 0, tpv_drop: 1, renewal_risk: 2, billing_overdue: 3, contact_left: 4, chargeback: 5, no_contact: 6 };

function Today() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const mine = p.members.find((m) => m.id === ws.userId);
  const [csm, setCsm] = useState<string>(mine && ws.role === "csm" ? mine.id : "all");
  const [view, setView] = useState<"open" | "snoozed" | "resolved">("open");
  const [shown, setShown] = useState(25);
  const [playbook, setPlaybook] = useState<{ account: AccountView; key: string } | null>(null);
  const [draft, setDraft] = useState<{ account: AccountView; situation: Situation; reason: string } | null>(null);
  const [resolve, setResolve] = useState<{ account: AccountView; type: AlertType } | null>(null);

  const accounts = useMemo(() => p.active.filter((a) => csm === "all" || a.owner_id === csm), [p.active, csm]);
  const alerts = useMemo(() => {
    const rows: { account: AccountView; alert: AlertView }[] = [];
    for (const a of accounts) for (const al of a.alerts) rows.push({ account: a, alert: al });
    return rows.sort((x, y) => SEVERITY[x.alert.type] - SEVERITY[y.alert.type] || (x.account.health?.score ?? 0) - (y.account.health?.score ?? 0));
  }, [accounts]);
  const visible = alerts.filter((r) => r.alert.state === view);
  const byId = useMemo(() => new Map(p.accounts.map((a) => [a.id, a])), [p.accounts]);
  const tasks = p.tasks.filter((k) => !k.done_at && (csm === "all" || k.owner_id === csm));
  const dueSoon = tasks.filter((k) => k.due_date <= addDays(p.today, 14)).slice(0, 40);
  const overdue = tasks.filter((k) => k.due_date < p.today).length;

  const toggleTask = async (taskId: string, accountId: string, done: boolean) => {
    const acc = byId.get(accountId);
    if (!ws.guard(acc)) return;
    await ws.save(supabase.from("tasks").update({ done_at: done ? new Date().toISOString() : null }).eq("id", taskId));
  };

  return (
    <>
      <PageHeader
        title={t("Today", "Aujourd'hui")}
        subtitle={t("Alerts and tasks that need attention.", "Les alertes et les tâches qui demandent votre attention.")}
      >
        <Select aria-label={t("CSM", "CSM")} value={csm} onChange={(e) => { setCsm(e.target.value); setShown(25); }} className="w-52">
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.id === ws.userId ? t("My accounts", "Mes comptes") : m.full_name}</option>)}
        </Select>
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Open alerts", "Alertes ouvertes")} value={alerts.filter((r) => r.alert.state === "open").length} />
        <Stat label={t("Tasks due", "Tâches à faire")} value={tasks.filter((k) => k.due_date <= p.today).length} hint={overdue ? t(`${overdue} overdue`, `${overdue} en retard`) : t("None overdue", "Aucune en retard")} />
        <Stat label={t("Red accounts", "Comptes rouges")} value={accounts.filter((a) => a.health?.band === "red").length} />
        <Stat label={t("Renewals in 90 days", "Renouvellements sous 90 jours")} value={accounts.filter((a) => a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90).length} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="alerts-h">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="alerts-h" className="text-lg font-semibold">{t("Alert inbox", "Boîte d'alertes")}</h2>
            <div className="flex gap-1 rounded-md border p-1" role="tablist">
              {(["open", "snoozed", "resolved"] as const).map((s) => (
                <button key={s} role="tab" aria-selected={view === s} onClick={() => { setView(s); setShown(25); }} className={`rounded px-3 py-1 text-sm font-medium ${view === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>
                  {s === "open" ? t("Open", "Ouvertes") : s === "snoozed" ? t("Snoozed", "En pause") : t("Resolved", "Résolues")} <span className="tabular-nums">({alerts.filter((r) => r.alert.state === s).length})</span>
                </button>
              ))}
            </div>
          </div>
          {visible.length === 0 ? (
            <Empty>{view === "open" ? t("No open alerts. Nothing needs you right now.", "Aucune alerte ouverte. Rien ne demande votre attention.") : t("Nothing here.", "Rien ici.")}</Empty>
          ) : (
            <ul className="space-y-3">
              {visible.slice(0, shown).map(({ account, alert }) => {
                const band = account.health?.band ?? "amber";
                const key = ALERT_PLAYBOOK[alert.type];
                const tpl = p.templates.find((x) => x.key === key);
                const text = alertText(t, alert, band);
                return (
                  <li key={account.id + alert.type} className="rounded-lg border bg-card p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{alertTitle(t, alert.type)}</div>
                        <Link to="/$mode/accounts/$id" params={{ mode, id: account.id }} className="block truncate font-semibold underline-offset-4 hover:underline">{account.name}</Link>
                        <p className="mt-1 text-sm">{text}</p>
                        {alert.state === "snoozed" && alert.snoozedUntil ? <p className="mt-1 text-xs text-muted-foreground">{t("Snoozed until", "En pause jusqu'au")} {f.date(alert.snoozedUntil)}</p> : null}
                        {alert.state === "resolved" && alert.note ? <p className="mt-1 text-xs text-muted-foreground">{t("Note:", "Note :")} {alert.note}</p> : null}
                      </div>
                      {account.health ? <HealthBadge score={account.health.score} band={account.health.band} /> : null}
                    </div>
                    {alert.state !== "resolved" ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {tpl ? (
                          <Button size="sm" onClick={() => setPlaybook({ account, key })}>
                            <ListChecks className="h-4 w-4" aria-hidden="true" />
                            {t("Start", "Lancer")}: {templateName(t, tpl)}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="outline" onClick={() => setDraft({ account, situation: SITUATION_FOR[alert.type], reason: text })}>
                          <Mail className="h-4 w-4" aria-hidden="true" />{t("Draft email", "Rédiger un e-mail")}
                        </Button>
                        {alert.state === "open" ? (
                          <Button size="sm" variant="outline" onClick={() => void snoozeAlert(ws, account, alert.type, t("Snoozed for 7 days.", "En pause pour 7 jours."))}>
                            <BellOff className="h-4 w-4" aria-hidden="true" />{t("Snooze 7 days", "Pause 7 jours")}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="outline" onClick={() => setResolve({ account, type: alert.type })}>
                          <Check className="h-4 w-4" aria-hidden="true" />{t("Resolve", "Résoudre")}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {visible.length > shown ? (
            <Button variant="outline" className="mt-3 w-full" onClick={() => setShown((n) => n + 25)}>
              {t(`Show more (${visible.length - shown} left)`, `Afficher plus (${visible.length - shown} restantes)`)}
            </Button>
          ) : null}
        </section>

        <section aria-labelledby="tasks-h">
          <h2 id="tasks-h" className="mb-3 text-lg font-semibold">{t("Tasks", "Tâches")}</h2>
          {dueSoon.length === 0 ? (
            <Empty>{t("No tasks due. Start a playbook to create some.", "Aucune tâche à faire. Lancez un playbook pour en créer.")}</Empty>
          ) : (
            <ul className="space-y-2">
              {dueSoon.map((k) => {
                const acc = byId.get(k.account_id);
                const late = k.due_date < p.today;
                return (
                  <li key={k.id} className="flex items-start gap-3 rounded-lg border bg-card p-3">
                    <Checkbox className="mt-0.5 h-5 w-5" aria-label={t("Mark done", "Marquer comme fait")} checked={false} onCheckedChange={() => void toggleTask(k.id, k.account_id, true)} />
                    <div className="min-w-0 flex-1 text-sm">
                      {k.title === VALUE_TASK && acc ? (
                        <Link to="/$mode/accounts/$id" params={{ mode, id: acc.id }} search={{ tab: "value" }} className="font-medium underline underline-offset-4">{t(k.title, k.title_fr || k.title)}</Link>
                      ) : (
                        <div className="font-medium">{t(k.title, k.title_fr || k.title)}</div>
                      )}
                      {acc ? <Link to="/$mode/accounts/$id" params={{ mode, id: acc.id }} className="block truncate text-muted-foreground underline-offset-4 hover:underline">{acc.name}</Link> : null}
                    </div>
                    <span className={`shrink-0 text-xs tabular-nums ${late ? "font-semibold text-band-red-fg" : "text-muted-foreground"}`}>
                      {late ? t("Overdue · ", "En retard · ") : ""}{f.date(k.due_date)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <PlaybookDialog open={!!playbook} onOpenChange={(o) => !o && setPlaybook(null)} account={playbook?.account ?? null} {...(playbook ? { suggested: playbook.key } : {})} />
      <DraftDialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)} account={draft?.account ?? null} {...(draft ? { situation: draft.situation, reason: draft.reason } : {})} />
      <ResolveDialog open={!!resolve} onOpenChange={(o) => !o && setResolve(null)} account={resolve?.account ?? null} type={resolve?.type ?? null} />
    </>
  );
}
