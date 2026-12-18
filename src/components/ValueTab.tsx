import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, FileDown, Info, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import type { AccountView, Goal, SignalPoint } from "@/lib/derive";
import { alertText, driverLine, labels, makeFormat, makeT, ruleText, useFormat, useLang, useT, type Format, type T } from "@/lib/i18n";
import { GOAL_METRICS, GOAL_SOURCES, GOAL_STATUSES, VALUE_TASK, computeValue, periodOf, type PeriodKind, type ValueReview } from "@/lib/value";
import { useWorkspace } from "@/lib/workspace";
import { HealthBadge } from "./bits";
import { Field, Select } from "./fields";
import { Modal } from "./Modal";

const STATUS_CLASS: Record<string, string> = {
  Met: "bg-band-green-bg text-band-green-fg border-band-green/40",
  "On track": "bg-accent text-accent-foreground border-border",
  Missed: "bg-band-red-bg text-band-red-fg border-band-red/40",
  Dropped: "bg-muted text-muted-foreground border-border",
};

function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent print:hidden">
          <Info className="h-4 w-4" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{children}</TooltipContent>
    </Tooltip>
  );
}

function Metric({ title, value, sub, formula, t }: { title: string; value: ReactNode; sub?: ReactNode; formula: string; t: T }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-1">
        <div className="text-xs font-medium text-muted-foreground">{title}</div>
        <InfoTip label={t("How this is calculated", "Mode de calcul")}>{formula}</InfoTip>
      </div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums">{value}</div>
      {sub ? <div className="mt-1 text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

export function goalsOf(goals: Goal[], accountId: string) {
  return goals.filter((g) => g.account_id === accountId).sort((a, b) => (a.due_on ?? "").localeCompare(b.due_on ?? ""));
}

/** Text lines of the merchant-facing review, shared by the screen and the PDF. */
function merchantLines(a: AccountView, v: ValueReview, goals: Goal[], mt: T, mf: Format) {
  const nd = mt("Not enough data", "Données insuffisantes");
  const next = a.expansions[0];
  return {
    title: mt(`Value review — ${a.name}`, `Revue de valeur — ${a.name}`),
    period: mt(`${mf.month(v.period.from)} to ${mf.month(v.period.to)} (${v.period.months} months)`, `${mf.month(v.period.from)} à ${mf.month(v.period.to)} (${v.period.months} mois)`),
    tpv: v.tpv === null ? nd : mf.eur(v.tpv),
    growth: v.growthPct === null ? mt("Growth: not enough history yet", "Croissance : historique insuffisant") : mt(`${mf.pct(Math.round(v.growthPct))} vs the previous ${v.period.months} months`, `${mf.pct(Math.round(v.growthPct))} par rapport aux ${v.period.months} mois précédents`),
    channels: v.channels.length ? v.channels.map((c) => `${labels.product(mt, c.product)} ${mf.percent(Math.round(c.share))}`).join(" · ") : nd,
    adopted: v.adopted.length ? v.adopted.map((p) => `${labels.product(mt, p.product)} (${mf.date(p.activated_on)})`).join(", ") : mt("No new product in this period", "Aucun nouveau produit sur la période"),
    support: v.ticketsOpened === null ? nd : mt(`${v.ticketsOpened} tickets opened, ${v.ticketsEscalated ?? 0} escalated, ${v.complaints ?? 0} complaints`, `${v.ticketsOpened} tickets ouverts, ${v.ticketsEscalated ?? 0} remontés au niveau 2, ${v.complaints ?? 0} réclamations`),
    csat: v.csatLast === null ? nd : v.csatFirst === null ? `${mf.num(v.csatLast)} / 5` : `${mf.num(v.csatFirst)} → ${mf.num(v.csatLast)} / 5`,
    chargebacks: v.chargebackLast === null ? nd : v.chargebackFirst === null ? `${mf.percent(v.chargebackLast)}` : `${mf.percent(v.chargebackFirst)} → ${mf.percent(v.chargebackLast)}`,
    goals: goals.filter((g) => g.status !== "Dropped").map((g) => ({ text: g.goal, status: labels.goalStatus(mt, g.status), due: g.due_on ? mf.date(g.due_on) : "" })),
    next: next ? labels.product(mt, next.next) : null,
  };
}

function exportPdf(a: AccountView, v: ValueReview, goals: Goal[], lang: "en" | "fr"): boolean {
  const mt = makeT(lang);
  const mf = makeFormat(lang);
  const m = merchantLines(a, v, goals, mt, mf);
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const row = (k: string, val: string) => `<tr><th>${esc(k)}</th><td>${esc(val)}</td></tr>`;
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(m.title)}</title>
<style>@page{size:A4;margin:16mm}body{font-family:"IBM Plex Sans",Arial,sans-serif;color:#0F172A;font-size:12px;margin:0}
h1{font-size:20px;margin:0 0 4px}.sub{color:#475569;margin:0 0 16px}.band{height:4px;background:#059669;margin:0 0 16px;border-radius:2px}
h2{font-size:13px;margin:18px 0 6px;text-transform:uppercase;letter-spacing:.04em;color:#047857}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #E2E8F0;vertical-align:top}th{width:38%;font-weight:600}
.big{font-size:22px;font-weight:700}.foot{margin-top:22px;color:#64748B;font-size:10px}</style></head><body>
<div class="band"></div><h1>${esc(m.title)}</h1><p class="sub">${esc(m.period)}</p>
<p class="big">${esc(m.tpv)}</p><p class="sub">${esc(mt("Payments processed with Northwind in the period", "Paiements traités avec Northwind sur la période"))} · ${esc(m.growth)}</p>
<h2>${esc(mt("Value delivered", "Valeur apportée"))}</h2><table>
${row(mt("Payments by channel", "Paiements par canal"), m.channels)}
${row(mt("Products added in the period", "Produits ajoutés sur la période"), m.adopted)}
${row(mt("Support", "Support"), m.support)}
${row(mt("Customer satisfaction (CSAT)", "Satisfaction (CSAT)"), m.csat)}
${row(mt("Chargeback rate", "Taux d'impayés"), m.chargebacks)}
</table>
<h2>${esc(mt("Our goals together", "Nos objectifs communs"))}</h2><table>
${m.goals.length ? m.goals.map((g) => row(g.text, `${g.status}${g.due ? ` · ${g.due}` : ""}`)).join("") : row(mt("Goals", "Objectifs"), mt("No goals recorded yet", "Aucun objectif enregistré"))}
</table>
${m.next ? `<h2>${esc(mt("Suggested next step", "Prochaine étape proposée"))}</h2><p>${esc(m.next)}</p>` : ""}
<p class="foot">${esc(mt("Figures come from your Northwind account data. Prepared by your account manager.", "Chiffres issus des données de votre compte Northwind. Préparé par votre chargé de compte."))}</p>
<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script></body></html>`;
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

export function ValueTab({ account: a, signalHistory, scoreBefore }: { account: AccountView; signalHistory: SignalPoint[]; scoreBefore: number | null }) {
  const t = useT();
  const f = useFormat();
  const { lang } = useLang();
  const ws = useWorkspace();
  const { p } = ws;
  const [kind, setKind] = useState<PeriodKind>("12m");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [merchantView, setMerchantView] = useState(false);
  const [mlang, setMlang] = useState<"en" | "fr">(a.language === "FR" ? "fr" : "en");
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  useEffect(() => setMlang(a.language === "FR" ? "fr" : "en"), [a.language]);

  const goals = goalsOf(p.goals, a.id);
  const period = periodOf(kind, p.today, a.contract_start, custom.from && custom.to ? { from: `${custom.from}-01`, to: `${custom.to}-01` } : undefined);
  const v = useMemo(
    () =>
      computeValue({
        period,
        tpv: a.tpv,
        products: a.products.map((x) => ({ product: x.product, activated_on: x.activated_on, monthly_tpv: Number(x.monthly_tpv) })),
        history: signalHistory.map((h) => ({ as_of: h.as_of, tickets_opened: h.tickets_opened, tickets_escalated: h.tickets_escalated, complaints: h.complaints, csat: h.csat === null ? null : Number(h.csat), chargeback_rate: Number(h.chargeback_rate) })),
        goals,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period.from, period.to, a, signalHistory, goals.length, p.goals],
  );
  const mt = merchantView ? makeT(mlang) : t;
  const mf = merchantView ? makeFormat(mlang) : f;
  const m = merchantLines(a, v, goals, mt, mf);
  const openAlerts = a.alerts.filter((x) => x.state === "open");
  const next = a.expansions[0];

  const markPrepared = async () => {
    if (!ws.guard(a)) return;
    const open = p.tasks.filter((k) => k.account_id === a.id && !k.done_at && k.title === VALUE_TASK);
    const ops = [supabase.from("accounts").update({ value_review_on: p.today }).eq("id", a.id)];
    if (open.length) ops.push(supabase.from("tasks").update({ done_at: new Date().toISOString() }).in("id", open.map((k) => k.id)) as never);
    await ws.save(ops, t("Value review marked as prepared.", "Revue de valeur marquée comme prête."));
  };
  const pdf = () => {
    if (!exportPdf(a, v, goals, mlang)) toast.error(t("Allow pop-ups for Vitals to export the PDF.", "Autorisez les fenêtres pop-up pour Vitals afin d'exporter le PDF."));
  };

  return (
    <TooltipProvider>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("Period", "Période")}>
              <Select value={kind} onChange={(e) => setKind(e.target.value as PeriodKind)} className="w-48">
                <option value="12m">{t("Last 12 months", "12 derniers mois")}</option>
                <option value="contract">{t("Since contract start", "Depuis le début du contrat")}</option>
                <option value="custom">{t("Custom", "Personnalisée")}</option>
              </Select>
            </Field>
            {kind === "custom" ? (
              <>
                <Field label={t("From", "Du")}><Input type="month" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} /></Field>
                <Field label={t("To", "Au")}><Input type="month" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} /></Field>
              </>
            ) : null}
            <label className="flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm font-medium">
              <Switch checked={merchantView} onCheckedChange={setMerchantView} />
              {t("Show as merchant sees it", "Afficher la vue commerçant")}
            </label>
            <Field label={t("Merchant view and PDF language", "Langue de la vue commerçant et du PDF")}>
              <Select value={mlang} onChange={(e) => setMlang(e.target.value === "fr" ? "fr" : "en")} className="w-40">
                <option value="en">English</option>
                <option value="fr">Français</option>
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            {!merchantView ? (
              <Button variant="outline" onClick={markPrepared}><CheckCircle2 className="h-4 w-4" aria-hidden="true" />{t("Mark review prepared", "Marquer la revue comme prête")}</Button>
            ) : null}
            <Button onClick={pdf}><FileDown className="h-4 w-4" aria-hidden="true" />{t("Export PDF", "Exporter en PDF")}</Button>
          </div>
        </div>

        {!merchantView ? (
          <p className="text-sm text-muted-foreground">
            {a.value_review_on
              ? t(`Value review last prepared on ${f.date(a.value_review_on)}.`, `Revue de valeur préparée le ${f.date(a.value_review_on)}.`)
              : t("No value review prepared yet.", "Aucune revue de valeur préparée pour l'instant.")}{" "}
            {t("Internal view: revenue, health and alerts are hidden in the merchant view and the PDF.", "Vue interne : le revenu, la santé et les alertes sont masqués dans la vue commerçant et le PDF.")}
          </p>
        ) : (
          <div className="rounded-lg border bg-accent/50 p-3">
            <div className="text-lg font-semibold">{m.title}</div>
            <div className="text-sm text-muted-foreground">{m.period}</div>
          </div>
        )}

        <section aria-labelledby="value-h" className="space-y-3">
          <h2 id="value-h" className="text-base font-semibold">{mt("Value delivered", "Valeur apportée")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Metric t={t} title={mt("Payments processed", "Paiements traités")} value={m.tpv} sub={m.growth}
              formula={t(`Sum of monthly TPV from ${f.month(v.period.from)} to ${f.month(v.period.to)}. Growth compares it with the ${v.period.months} months before; shown only when both periods are complete.`, `Somme du TPV mensuel de ${f.month(v.period.from)} à ${f.month(v.period.to)}. La croissance compare avec les ${v.period.months} mois précédents ; affichée seulement si les deux périodes sont complètes.`)} />
            <Metric t={t} title={mt("Payments by channel", "Paiements par canal")} value={<span className="text-sm font-medium">{m.channels}</span>}
              formula={t("Each product's latest monthly TPV as a share of the total. Vitals keeps no monthly history per channel, so the change over time is not shown.", "TPV mensuel le plus récent de chaque produit, en part du total. Vitals ne conserve pas d'historique par canal : l'évolution n'est pas affichée.")} />
            <Metric t={t} title={mt("Products added in the period", "Produits ajoutés sur la période")} value={<span className="text-sm font-medium">{m.adopted}</span>}
              formula={t("Products whose activation date falls inside the period.", "Produits dont la date d'activation est dans la période.")} />
            <Metric t={t} title={mt("Support", "Support")} value={<span className="text-sm font-medium">{m.support}</span>}
              formula={t("Sum of the monthly 30-day signal snapshots inside the period.", "Somme des relevés mensuels sur 30 jours inclus dans la période.")} />
            <Metric t={t} title={mt("Customer satisfaction (CSAT)", "Satisfaction (CSAT)")} value={m.csat}
              formula={t("First and last CSAT recorded in the period, out of 5.", "Premier et dernier CSAT enregistrés sur la période, sur 5.")} />
            <Metric t={t} title={mt("Chargeback rate", "Taux d'impayés")} value={m.chargebacks}
              formula={t("First and last chargeback rate recorded in the period.", "Premier et dernier taux d'impayés enregistrés sur la période.")} />
          </div>
        </section>

        <section aria-labelledby="goals-h" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 id="goals-h" className="text-base font-semibold">{mt("Success goals", "Objectifs de réussite")} <span className="text-sm font-normal text-muted-foreground tabular-nums">· {mt(`met ${v.goals.met} · on track ${v.goals.onTrack} · missed ${v.goals.missed}`, `atteints ${v.goals.met} · en bonne voie ${v.goals.onTrack} · manqués ${v.goals.missed}`)}</span></h2>
            {!merchantView ? <Button size="sm" variant="outline" onClick={() => { if (ws.guard(a)) setEditing("new"); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add goal", "Ajouter un objectif")}</Button> : null}
          </div>
          {goals.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{mt("No goals recorded yet. Agree one at onboarding or the next business review.", "Aucun objectif enregistré. Convenez-en un lors de la mise en route ou de la prochaine revue d'activité.")}</p>
          ) : (
            <ul className="space-y-2">
              {goals.filter((g) => !merchantView || g.status !== "Dropped").map((g) => (
                <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium">{g.goal}</div>
                    <div className="text-xs text-muted-foreground">
                      {labels.metric(mt, g.metric)}{g.target !== null && g.metric !== "none" ? ` · ${mt("target", "cible")} ${mf.num(Number(g.target))}${g.metric === "invoices_paid" ? "" : "%"}` : ""}
                      {g.due_on ? ` · ${mt("due", "échéance")} ${mf.date(g.due_on)}` : ""}
                      {!merchantView ? ` · ${labels.source(t, g.source)}${g.agreed_on ? ` ${f.date(g.agreed_on)}` : ""}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[g.status] ?? ""}`}>{labels.goalStatus(mt, g.status)}</span>
                    {!merchantView ? (
                      <Button size="icon" variant="ghost" aria-label={t("Edit goal", "Modifier l'objectif")} onClick={() => { if (ws.guard(a)) setEditing(g); }}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!merchantView && a.health ? (
          <section aria-labelledby="renewal-case-h" className="rounded-lg border bg-card p-4">
            <h2 id="renewal-case-h" className="mb-2 text-base font-semibold">{t("Renewal case (internal)", "Dossier de renouvellement (interne)")}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{t("Renewal date", "Date de renouvellement")}</dt><dd className="tabular-nums">{f.date(a.renewal_date)}{a.renewalInDays !== null ? ` · ${t(`${a.renewalInDays} days`, `${a.renewalInDays} jours`)}` : ""}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{t("Annual revenue", "Revenu annuel")}</dt><dd className="tabular-nums">{f.eur(a.annual_revenue)}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">{t("Health", "Santé")}</dt><dd className="flex items-center gap-2"><HealthBadge score={a.health.score} band={a.health.band} />{scoreBefore !== null ? <span className="text-xs tabular-nums text-muted-foreground">{a.health.score - scoreBefore >= 0 ? "+" : "−"}{Math.abs(a.health.score - scoreBefore)} {t("in 14 days", "en 14 jours")}</span> : null}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{t("Products they would lose", "Produits qu'il perdrait")}</dt><dd className="text-right">{a.products.filter((x) => x.active_30d).map((x) => labels.product(t, x.product)).join(", ") || "–"}</dd></div>
              </dl>
              <div className="text-sm">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Main drivers", "Principaux facteurs")}</div>
                {a.health.drivers.length ? <ul className="space-y-0.5 tabular-nums">{a.health.drivers.slice(0, 3).map((d) => <li key={d.key}>{driverLine(t, d)}</li>)}</ul> : <p className="text-muted-foreground">{t("No negative signals.", "Aucun signal négatif.")}</p>}
                <div className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Open risks", "Risques ouverts")}</div>
                {openAlerts.length ? <ul className="space-y-0.5">{openAlerts.map((al) => <li key={al.type}>{alertText(t, al, a.health?.band ?? "amber")}</li>)}</ul> : <p className="text-muted-foreground">{t("No open alerts.", "Aucune alerte ouverte.")}</p>}
              </div>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="expansion-case-h" className="rounded-lg border bg-card p-4">
          <h2 id="expansion-case-h" className="mb-2 text-base font-semibold">{merchantView ? mt("Suggested next step", "Prochaine étape proposée") : t("Expansion case", "Potentiel de développement")}</h2>
          {next ? (
            <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
              <div>
                <div className="font-medium">{labels.product(mt, next.next)}</div>
                {!merchantView ? <div className="text-muted-foreground">{ruleText(t, next.rule, next, f.eur)}</div> : null}
              </div>
              {!merchantView ? <div className="text-right"><div className="text-lg font-semibold tabular-nums">+{f.eur(next.estimate)}</div><div className="text-xs text-muted-foreground">{t("per year, estimated", "par an (estimation)")}</div></div> : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{mt("No clear next product right now.", "Pas de prochain produit évident pour l'instant.")}</p>
          )}
        </section>
        {lang !== mlang && merchantView ? <p className="text-xs text-muted-foreground">{t("The merchant view uses the merchant's language.", "La vue commerçant utilise la langue du commerçant.")}</p> : null}
      </div>
      <GoalDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} account={a} goal={editing === "new" ? null : editing} />
    </TooltipProvider>
  );
}

function GoalDialog({ open, onOpenChange, account: a, goal }: { open: boolean; onOpenChange: (o: boolean) => void; account: AccountView; goal: Goal | null }) {
  const t = useT();
  const ws = useWorkspace();
  const blank = { goal: "", metric: "none", target: "", due_on: "", agreed_on: ws.p.today, source: "Call", status: "On track" };
  const [v, setV] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setV(goal ? { goal: goal.goal, metric: goal.metric, target: goal.target === null ? "" : String(goal.target), due_on: goal.due_on ?? "", agreed_on: goal.agreed_on ?? "", source: goal.source, status: goal.status } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  const valid = v.goal.trim().length > 0;
  const save = async () => {
    if (!valid || !ws.guard(a)) return;
    const row = {
      goal: v.goal.trim().slice(0, 200), metric: v.metric, target: v.target === "" || !Number.isFinite(Number(v.target)) ? null : Number(v.target),
      due_on: v.due_on || null, agreed_on: v.agreed_on || null, source: v.source, status: v.status,
    };
    const ok = goal
      ? await ws.save(supabase.from("success_goals").update(row).eq("id", goal.id), t("Goal saved.", "Objectif enregistré."))
      : await ws.save(supabase.from("success_goals").insert({ ...row, account_id: a.id, created_by: ws.userId }), t("Goal added.", "Objectif ajouté."));
    if (ok) onOpenChange(false);
  };
  const remove = async () => {
    if (!goal || !ws.guard(a)) return;
    if (await ws.save(supabase.from("success_goals").delete().eq("id", goal.id), t("Goal removed.", "Objectif supprimé."))) onOpenChange(false);
  };
  return (
    <Modal open={open} onOpenChange={onOpenChange} wide title={goal ? t("Edit goal", "Modifier l'objectif") : t("Add goal", "Ajouter un objectif")} description={a.name}
      footer={<>
        {goal ? <Button variant="outline" onClick={remove}><Trash2 className="h-4 w-4" aria-hidden="true" />{t("Remove", "Supprimer")}</Button> : null}
        <Button variant="outline" onClick={() => onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
        <Button onClick={save} disabled={!valid}>{t("Save goal", "Enregistrer")}</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Goal, in the merchant's words", "Objectif, avec les mots du commerçant")} className="sm:col-span-2"><Input value={v.goal} maxLength={200} onChange={set("goal")} /></Field>
        <Field label={t("Linked metric", "Indicateur lié")}><Select value={v.metric} onChange={set("metric")}>{GOAL_METRICS.map((x) => <option key={x} value={x}>{labels.metric(t, x)}</option>)}</Select></Field>
        <Field label={t("Target", "Cible")} hint={t("% for TPV growth, online share and chargebacks; a count for invoices.", "% pour la croissance du TPV, la part en ligne et les impayés ; un nombre pour les factures.")}><Input type="number" inputMode="decimal" value={v.target} onChange={set("target")} disabled={v.metric === "none"} /></Field>
        <Field label={t("Due date", "Échéance")}><Input type="date" value={v.due_on} onChange={set("due_on")} /></Field>
        <Field label={t("Agreed on", "Convenu le")}><Input type="date" value={v.agreed_on} onChange={set("agreed_on")} /></Field>
        <Field label={t("Agreed during", "Convenu lors de")}><Select value={v.source} onChange={set("source")}>{GOAL_SOURCES.map((x) => <option key={x} value={x}>{labels.source(t, x)}</option>)}</Select></Field>
        <Field label={t("Status", "Statut")}><Select value={v.status} onChange={set("status")}>{GOAL_STATUSES.map((x) => <option key={x} value={x}>{labels.goalStatus(t, x)}</option>)}</Select></Field>
      </div>
    </Modal>
  );
}
