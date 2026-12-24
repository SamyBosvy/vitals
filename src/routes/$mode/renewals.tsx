import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { OutcomeDialog } from "@/components/dialogs";
import { BandTag, Empty, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { download, toCsv } from "@/lib/csv";
import type { AccountView } from "@/lib/derive";
import type { Band } from "@/lib/health";
import { agoText, labels, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { RENEW_CHANCE, forecast, type ForecastLine } from "@/lib/forecast";
import { daysBetween } from "@/lib/health";
import { reviewPrepared } from "@/lib/value";
import { Select } from "@/components/fields";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Info } from "lucide-react";

const lineOf = (a: AccountView): ForecastLine => ({ revenue: a.annual_revenue, band: a.health?.band ?? null, upside: a.expansions[0]?.estimate ?? 0 });

function ForecastStat({ label, value, info, tone }: { label: string; value: string; info?: string; tone?: "risk" }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-1">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        {info ? (
          <Tooltip>
            <TooltipTrigger asChild><button type="button" aria-label={label} className="-m-2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"><Info className="h-4 w-4" aria-hidden="true" /></button></TooltipTrigger>
            <TooltipContent className="max-w-xs">{info}</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "risk" ? "text-band-red-fg" : ""}`}>{value}</div>
    </div>
  );
}

export const Route = createFileRoute("/$mode/renewals")({
  head: () => ({ meta: [{ title: "Renewals — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Renewals,
});

const BORDER: Record<Band, string> = { green: "border-l-band-green", amber: "border-l-band-amber", red: "border-l-band-red" };
const quarterOf = (d: string) => `${d.slice(0, 4)} Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;

function Renewals() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const [target, setTarget] = useState<AccountView | null>(null);
  const [owner, setOwner] = useState("all");

  const columns = useMemo(() => {
    const map = new Map<string, AccountView[]>();
    for (const a of p.active) {
      if (owner !== "all" && a.owner_id !== owner) continue;
      if (!a.renewal_date || a.renewalInDays === null || a.renewalInDays > 366) continue;
      const key = a.renewalInDays < 0 ? "overdue" : quarterOf(a.renewal_date);
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()]
      .sort(([x], [y]) => (x === "overdue" ? -1 : y === "overdue" ? 1 : x.localeCompare(y)))
      .map(([key, list]) => ({
        key,
        list: list.sort((x, y) => (x.renewal_date ?? "").localeCompare(y.renewal_date ?? "")),
        fc: forecast(list.map(lineOf)),
      }));
  }, [p.active, owner]);
  const total = useMemo(() => forecast(columns.flatMap((c) => c.list).map(lineOf)), [columns]);
  const prepId = p.templates.find((x) => x.key === "renewal")?.id ?? "";
  const quarterName = (k: string) => (k === "overdue" ? t("Past due, no outcome", "Échus, sans résultat") : t(k, k.replace(/^(\d{4}) Q(\d)$/, "T$2 $1")));
  const outcomes = useMemo(() => {
    const ownerOf = new Map(p.accounts.map((a) => [a.id, a.owner_id]));
    return p.outcomes.filter((o) => owner === "all" || ownerOf.get(o.account_id) === owner).sort((x, y) => y.recorded_on.localeCompare(x.recorded_on));
  }, [p.outcomes, p.accounts, owner]);
  const prep = (a: AccountView) => {
    const running = p.runs.some((r) => r.account_id === a.id && r.status !== "cancelled" && (r.template_id === prepId || r.name.startsWith("Renewal prep")) && p.tasks.some((k) => k.run_id === r.id && !k.done_at));
    const contact = a.signals?.last_contact ? daysBetween(a.signals.last_contact, p.today) : null;
    return { running, review: reviewPrepared(a.value_review_on, a.renewal_date), contact };
  };

  const exportCsv = () =>
    download("vitals-renewals.csv", toCsv([
      ...columns.flatMap((c) => c.list.map((a) => ({ name: a.name, renewal_date: a.renewal_date, quarter: c.key, status: "Due", health_score: a.health?.score ?? "", health_band: a.health?.band ?? "", annual_revenue_eur: a.annual_revenue, new_annual_revenue_eur: "", churn_reason: "", owner: a.owner?.full_name ?? "" }))),
      ...outcomes.map((o) => { const a = p.accounts.find((x) => x.id === o.account_id); return { name: a?.name ?? "", renewal_date: o.renewal_date, quarter: o.renewal_date ? quarterOf(o.renewal_date) : "", status: o.outcome, health_score: "", health_band: "", annual_revenue_eur: Number(o.previous_revenue), new_annual_revenue_eur: Number(o.new_revenue), churn_reason: o.churn_reason ?? "", owner: a?.owner?.full_name ?? "" }; }),
    ]));

  return (
    <>
      <PageHeader title={t("Renewals", "Renouvellements")} subtitle={t("Contracts renewing in the next 12 months, by quarter.", "Contrats à renouveler dans les 12 prochains mois, par trimestre.")}>
        <Select aria-label={t("Owner", "Responsable")} value={owner} onChange={(e) => setOwner(e.target.value)} className="w-48">
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      {columns.length ? (
        <TooltipProvider>
          <section aria-label={t("Forecast, next 12 months", "Prévision, 12 prochains mois")} className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ForecastStat label={t("Commit (green)", "Engagé (vert)")} value={f.eur(total.commit)} />
            <ForecastStat label={t("At risk (amber and red)", "À risque (orange et rouge)")} value={f.eur(total.atRisk)} tone="risk" />
            <ForecastStat label={t("Upside (expansion)", "Potentiel (développement)")} value={`+${f.eur(total.upside)}`} />
            <ForecastStat label={t("Expected renewal revenue", "Revenu de renouvellement attendu")} value={f.eur(total.expected)}
              info={t(`Each renewal's annual revenue × its chance of renewing: green ${RENEW_CHANCE.green * 100}%, amber ${RENEW_CHANCE.amber * 100}%, red ${RENEW_CHANCE.red * 100}%. Upside is the expansion estimate and is not included.`, `Revenu annuel de chaque renouvellement × sa probabilité : vert ${RENEW_CHANCE.green * 100} %, orange ${RENEW_CHANCE.amber * 100} %, rouge ${RENEW_CHANCE.red * 100} %. Le potentiel de développement n'est pas inclus.`)} />
          </section>
        </TooltipProvider>
      ) : null}
      {columns.length === 0 ? <Empty>{t("No renewals coming up. Renewal dates are set on each account.", "Aucun renouvellement à venir. Les dates se définissent sur chaque compte.")}</Empty> : (
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0 lg:grid lg:auto-cols-[minmax(12rem,1fr)] lg:grid-flow-col lg:overflow-x-auto">
          {columns.map((c) => (
            <section key={c.key} className="w-72 shrink-0 lg:w-auto lg:min-w-0" aria-label={quarterName(c.key)}>
              <header className="sticky top-0 z-10 mb-2 rounded-md bg-muted px-3 py-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-semibold">{quarterName(c.key)}</h2>
                  <span className="text-xs tabular-nums text-muted-foreground">{c.list.length} · {f.eur(c.list.reduce((s, a) => s + a.annual_revenue, 0))}</span>
                </div>
                <dl className="mt-1 grid grid-cols-3 gap-1 text-[11px] tabular-nums text-muted-foreground">
                  <div><dt>{t("Commit", "Engagé")}</dt><dd className="font-medium text-foreground">{f.eur(c.fc.commit)}</dd></div>
                  <div><dt>{t("At risk", "À risque")}</dt><dd className="font-medium text-band-red-fg">{f.eur(c.fc.atRisk)}</dd></div>
                  <div><dt>{t("Expected", "Attendu")}</dt><dd className="font-medium text-foreground">{f.eur(c.fc.expected)}</dd></div>
                </dl>
              </header>
              <ul className="space-y-2">
                {c.list.map((a) => (
                  <li key={a.id} className={`rounded-lg border border-l-4 bg-card p-3 ${BORDER[a.health?.band ?? "amber"]}`}>
                    <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="block truncate text-sm font-medium underline-offset-4 hover:underline">{a.name}</Link>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                      <span>{f.date(a.renewal_date)}</span><span>{f.eur(a.annual_revenue)}</span>
                    </div>
                    {(() => {
                      const st = prep(a);
                      const late = st.contact === null || st.contact > 30;
                      return (
                        <ul className="mt-2 flex flex-wrap gap-1 text-[11px]">
                          <li className={`rounded-full border px-2 py-0.5 ${st.running ? "border-pulse/40 bg-accent" : "text-muted-foreground"}`}>{st.running ? t("Renewal prep running", "Préparation en cours") : t("No renewal prep", "Pas de préparation")}</li>
                          <li className={`rounded-full border px-2 py-0.5 ${st.review ? "border-pulse/40 bg-accent" : "text-muted-foreground"}`}>{st.review ? t("Value review ready", "Revue de valeur prête") : t("No value review", "Pas de revue de valeur")}</li>
                          <li className={`rounded-full border px-2 py-0.5 tabular-nums ${late ? "border-band-amber/40 bg-band-amber-bg text-band-amber-fg" : "text-muted-foreground"}`}>{st.contact === null ? t("No contact logged", "Aucun contact") : `Contact ${agoText(t, st.contact)}`}</li>
                        </ul>
                      );
                    })()}
                    {a.expansions[0] ? <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">{t("Upside", "Potentiel")} +{f.eur(a.expansions[0].estimate)} · {labels.product(t, a.expansions[0].next)}</div> : null}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      {a.health ? <span className="flex items-center gap-1.5"><BandTag band={a.health.band} /><span className="text-xs tabular-nums text-muted-foreground">{a.health.score}</span></span> : <span />}
                      <Button size="sm" variant="outline" onClick={() => { if (ws.guard(a)) setTarget(a); }}>{t("Record", "Enregistrer")}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-6 text-lg font-semibold">{t("Recorded outcomes", "Résultats enregistrés")}</h2>
      {outcomes.length === 0 ? <Empty>{t("No renewal outcome recorded yet.", "Aucun résultat de renouvellement enregistré.")}</Empty> : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs font-medium text-muted-foreground">
              <tr><th className="px-3 py-2">{t("Merchant", "Commerçant")}</th><th className="px-3 py-2">{t("Recorded", "Enregistré le")}</th><th className="px-3 py-2">{t("Outcome", "Résultat")}</th><th className="px-3 py-2 text-right">{t("Before", "Avant")}</th><th className="px-3 py-2 text-right">{t("After", "Après")}</th><th className="px-3 py-2">{t("Churn reason", "Motif de la perte")}</th></tr>
            </thead>
            <tbody>
              {outcomes.slice(0, 60).map((o) => (
                <tr key={o.id} className="border-t">
                  <td className="px-3 py-2"><Link to="/$mode/accounts/$id" params={{ mode, id: o.account_id }} className="font-medium underline-offset-4 hover:underline">{p.accounts.find((a) => a.id === o.account_id)?.name ?? "–"}</Link></td>
                  <td className="px-3 py-2 tabular-nums">{f.date(o.recorded_on)}</td>
                  <td className="px-3 py-2">{labels.outcome(t, o.outcome)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{f.eur(Number(o.previous_revenue))}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{f.eur(Number(o.new_revenue))}</td>
                  <td className="px-3 py-2">{o.churn_reason ? labels.reason(t, o.churn_reason) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <OutcomeDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)} account={target} />
    </>
  );
}
