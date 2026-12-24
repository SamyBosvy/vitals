import { useMemo, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Info, Printer } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { PageHeader, Stat } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { download, toCsv } from "@/lib/csv";
import { Select } from "@/components/fields";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CHURN_REASONS, PRODUCTS } from "@/lib/constants";
import { addDays, scoreHistoryQuery } from "@/lib/data";
import { portfolioTrend } from "@/lib/trends";
import { retention, type Band } from "@/lib/health";
import { lifecycle, timeToFirstPayment } from "@/lib/lifecycle";
import { meets } from "@/lib/targets";
import { SMALL_SAMPLE, churnByTenure, retentionBy, type BreakdownRow, type Dimension } from "@/lib/retentionBreakdown";
import { reviewPrepared } from "@/lib/value";
import { frNum, labels, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { ChartPlaceholder } from "@/components/Placeholders";

export const Route = createFileRoute("/$mode/dashboards")({
  head: () => ({ meta: [{ title: "Dashboards — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Dashboards,
});

const BANDS: Band[] = ["green", "amber", "red"];
const FILL: Record<Band, string> = { green: "var(--band-green)", amber: "var(--band-amber)", red: "var(--band-red)" };
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 };

type CsvRows = () => Record<string, string | number | null>[];
function Card({ title, children, note, className, csv }: { title: string; children: React.ReactNode; note?: string; className?: string; csv?: { name: string; rows: CsvRows } }) {
  const t = useT();
  return (
    <section className={`min-w-0 rounded-lg border bg-card p-4 ${className ?? ""}`}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {csv ? (
          <button type="button" onClick={() => download(`vitals-${csv.name}.csv`, toCsv(csv.rows()))} aria-label={t(`Export ${title} as CSV`, `Exporter ${title} en CSV`)} title={t("Export CSV", "Exporter en CSV")} className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Dashboards() {
  const t = useT();
  const f = useFormat();
  const { p, mode } = useWorkspace();
  const navigate = useNavigate();
  const [months, setMonths] = useState(12);
  const [dim, setDim] = useState<Dimension>("segment");
  const hist = useQuery(scoreHistoryQuery(mode, p.shift.days));
  const life = useMemo(() => ({
    rows: lifecycle(p.accounts.map((a) => ({ stage: a.stage, annual_revenue: Number(a.annual_revenue), contract_start: a.contract_start, band: a.health?.band ?? null }))),
    ttfp: timeToFirstPayment(p.accounts, p.tpv.map((r) => ({ ...r, tpv: Number(r.tpv) })), addDays(p.today, -365)),
  }), [p.accounts, p.tpv, p.today]);
  // All accounts, churned included: a merchant lost in October was still at risk in September (no survivorship bias).
  const trend = useMemo(() => portfolioTrend(hist.data ?? [], p.accounts, p.outcomes), [hist.data, p.accounts, p.outcomes]);

  const d = useMemo(() => {
    const byBand = BANDS.map((b) => {
      const list = p.active.filter((a) => a.health?.band === b);
      return { band: b, name: labels.band(t, b), accounts: list.length, revenue: list.reduce((s, a) => s + a.annual_revenue, 0) };
    });
    const due90 = p.active.filter((a) => a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90);
    const atRisk = due90.filter((a) => a.health && a.health.band !== "green");
    const from = addDays(p.today, -Math.round(months * 30.44));
    const periodRows = p.outcomes.filter((o) => o.recorded_on >= from && o.recorded_on <= p.today).map((o) => ({ ...o, previous_revenue: Number(o.previous_revenue), new_revenue: Number(o.new_revenue) }));
    const period = periodRows.map((o) => ({ previous_revenue: o.previous_revenue, new_revenue: o.new_revenue }));
    const churn = CHURN_REASONS.map((r) => ({ key: r, name: labels.reason(t, r), count: p.outcomes.filter((o) => o.outcome === "Churned" && o.churn_reason === r).length })).filter((x) => x.count > 0);
    const adoption = PRODUCTS.map((k) => {
      const held = p.active.filter((a) => a.products.some((x) => x.product === k));
      return { name: labels.product(t, k), held: held.length, active: held.filter((a) => a.products.some((x) => x.product === k && x.active_30d)).length };
    });
    const workload = p.members.map((m) => {
      const list = p.active.filter((a) => a.owner_id === m.id);
      return { id: m.id, name: m.full_name, accounts: list.length, revenue: list.reduce((s, a) => s + a.annual_revenue, 0), red: list.filter((a) => a.health?.band === "red").length, alerts: list.reduce((s, a) => s + a.alerts.filter((x) => x.state === "open").length, 0) };
    }).filter((w) => w.accounts > 0 || p.members.length <= 8);
    return {
      byBand, due90, atRisk, ret: retention(period), periodCount: period.length, churn, adoption, workload,
      split: retentionBy(periodRows, p.accounts, dim),
      byOwner: retentionBy(periodRows, p.accounts, "owner"),
      tenure: churnByTenure(periodRows, p.accounts),
      bySector: retentionBy(periodRows, p.accounts, "sector").sort((x, y) => y.churnRate - x.churnRate || y.renewals - x.renewals),
      pipeline: p.active.reduce((s, a) => s + a.expansions.reduce((x, e) => x + e.estimate, 0), 0),
      candidates: p.active.filter((a) => a.expansions.length).length,
      prepared: due90.filter((a) => reviewPrepared(a.value_review_on, a.renewal_date)).length,
      goals: (["Met", "On track", "Missed"] as const).map((st) => ({ status: st, count: p.goals.filter((g) => g.status === st && p.active.some((a) => a.id === g.account_id)).length })),
    };
  }, [p, t, months, dim]);
  const memberName = (id: string) => (id === "none" ? t("Unassigned", "Non attribué") : p.members.find((m) => m.id === id)?.full_name ?? t("Former teammate", "Ancien membre"));
  const groupName = (k: string) => (dim === "owner" ? memberName(k) : dim === "segment" ? labels.segment(t, k) : dim === "country" ? labels.country(t, k) : labels.sector(t, k));
  const tenureName = (k: string) => ({ lt1: t("First year", "Première année"), "1to2": t("1–2 years", "1 à 2 ans"), "2to3": t("2–3 years", "2 à 3 ans"), "3plus": t("3 years or more", "3 ans ou plus"), unknown: t("Start date unknown", "Date de début inconnue") })[k] ?? k;

  const pct = (n: number | null) => (n === null ? "–" : f.percent(n));
  const total = p.active.length || 1;

  return (
    <TooltipProvider>
      <PageHeader title={t("Dashboards", "Tableaux de bord")} subtitle={t(`${p.active.length} active merchants · ${f.date(p.today)}`, `${p.active.length} commerçants actifs · ${f.date(p.today)}`)}>
        <Button variant="outline" onClick={() => window.print()} className="print:hidden"><Printer className="h-4 w-4" aria-hidden="true" />{t("Print or save as PDF", "Imprimer ou enregistrer en PDF")}</Button>
      </PageHeader>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to="/$mode/accounts" params={{ mode }} search={{ risk: "90" }} className="rounded-lg outline-offset-2 transition-shadow hover:shadow-md" aria-label={t("Open the accounts at risk", "Ouvrir les comptes à risque")}>
          <Stat label={t("Revenue at risk (90 days)", "Revenu à risque (90 jours)")} value={f.eur(d.atRisk.reduce((s, a) => s + a.annual_revenue, 0))} hint={t(`${d.atRisk.length} amber or red accounts renewing →`, `${d.atRisk.length} comptes orange ou rouges à renouveler →`)} />
        </Link>
        <Link to="/$mode/renewals" params={{ mode }} className="rounded-lg outline-offset-2 transition-shadow hover:shadow-md">
          <Stat label={t("Renewals due in 90 days", "Renouvellements sous 90 jours")} value={d.due90.length} hint={`${f.eur(d.due90.reduce((s, a) => s + a.annual_revenue, 0))} →`} />
        </Link>
        <Stat label={t("Expansion pipeline", "Opportunités de développement")} value={f.eur(d.pipeline)} hint={t(`${d.candidates} candidates, estimated per year`, `${d.candidates} opportunités, estimation annuelle`)} />
        <Stat label={t("Portfolio revenue", "Revenu du portefeuille")} value={f.eur(p.active.reduce((s, a) => s + a.annual_revenue, 0))} hint={t("Annual, active accounts", "Annuel, comptes actifs")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 min-[1700px]:grid-cols-3">
        <Card title={t("Portfolio health distribution", "Répartition de la santé du portefeuille")} csv={{ name: "health-distribution", rows: () => trend.map((x) => ({ day: x.day, green: x.green, amber: x.amber, red: x.red, average_score: Math.round(x.avg) })) }}>
          <div className="flex h-4 overflow-hidden rounded-full" role="img" aria-label={d.byBand.map((b) => `${b.name}: ${b.accounts}`).join(", ")}>
            {d.byBand.map((b) => <div key={b.band} style={{ width: `${(b.accounts / total) * 100}%`, background: FILL[b.band] }} />)}
          </div>
          <ul className="mt-3 grid grid-cols-3 gap-2 text-sm">
            {d.byBand.map((b) => (
              <li key={b.band}>
                <Link to="/$mode/accounts" params={{ mode }} search={{ band: b.band }} className="block rounded-md border p-2 hover:bg-accent/50">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ background: FILL[b.band] }} aria-hidden="true" />{b.name}</div>
                  <div className="text-xl font-semibold tabular-nums">{b.accounts}</div>
                  <div className="text-xs tabular-nums text-muted-foreground">{f.percent((b.accounts / total) * 100)} →</div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <div className="mb-1 text-xs font-medium text-muted-foreground">{t("Accounts per band, last 90 days", "Comptes par niveau, 90 derniers jours")}</div>
            {trend.length > 1 ? (
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="day" tickFormatter={(x: string) => f.date(x).replace(/ \d{4}$/, "")} minTickGap={40} tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <ChartTooltip labelFormatter={(x) => f.date(String(x))} formatter={(v, n) => [String(v), labels.band(t, n as Band)]} contentStyle={tip} />
                    {(["red", "amber", "green"] as Band[]).map((b) => <Area key={b} type="monotone" dataKey={b} stackId="1" stroke={FILL[b]} fill={FILL[b]} fillOpacity={0.35} isAnimationActive={false} />)}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : hist.isLoading ? <ChartPlaceholder /> : <p className="text-sm text-muted-foreground">{t("The trend fills in as scores are stored each day.", "La tendance se remplit au fil des scores enregistrés chaque jour.")}</p>}
          </div>
        </Card>

        <Card csv={{ name: "revenue-at-risk", rows: () => trend.map((x) => ({ day: x.day, revenue_at_risk_eur: Math.round(x.atRisk) })) }} title={t("Revenue at risk over time", "Revenu à risque dans le temps")} note={t("Amber and red accounts renewing within 90 days of each day, at today's revenue", "Comptes orange et rouges dont le renouvellement tombe dans les 90 jours suivant chaque date, au revenu actuel")}>
          {trend.length > 1 ? (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="day" tickFormatter={(x: string) => f.date(x).replace(/ \d{4}$/, "")} minTickGap={40} tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                  <ChartTooltip labelFormatter={(x) => f.date(String(x))} formatter={(v, n) => [n === "avg" ? String(v) : f.eur(Number(v)), n === "avg" ? t("Average score", "Score moyen") : t("Revenue at risk", "Revenu à risque")]} contentStyle={tip} />
                  <Line type="monotone" dataKey="atRisk" stroke="var(--band-red)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : hist.isLoading ? <ChartPlaceholder /> : <p className="text-sm text-muted-foreground">{t("Not enough history yet.", "Pas encore assez d'historique.")}</p>}
          {trend.length > 1 ? (() => {
            const first = trend[0]!; const last = trend[trend.length - 1]!;
            return <p className="mt-2 text-xs tabular-nums text-muted-foreground">{t(`Average score ${first.avg} → ${last.avg} over the period.`, `Score moyen ${frNum(first.avg)} → ${frNum(last.avg)} sur la période.`)} <Link to="/$mode/model" params={{ mode }} className="font-medium text-foreground underline-offset-4 hover:underline">{t("Does the score predict churn? →", "Le score prédit-il les pertes ? →")}</Link></p>;
          })() : null}
        </Card>

        <Card csv={{ name: "revenue-by-band", rows: () => d.byBand.map((b) => ({ band: b.band, accounts: b.accounts, annual_revenue_eur: b.revenue })) }} title={t("Revenue by health band", "Revenu par niveau de santé")} note={t("Annual revenue, EUR", "Revenu annuel, EUR")}>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.byBand} margin={{ top: 5, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                <ChartTooltip formatter={(v) => [f.eur(Number(v)), t("Revenue", "Revenu")]} contentStyle={tip} cursor={{ fill: "var(--muted)" }} />
                <Bar dataKey="revenue" isAnimationActive={false} radius={[4, 4, 0, 0]}>{d.byBand.map((b) => <Cell key={b.band} fill={FILL[b.band]} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title={t("Revenue retention", "Rétention du revenu")} csv={{ name: "revenue-retention", rows: () => [{ period_months: months, renewals: d.periodCount, starting_revenue_eur: Math.round(d.ret.starting), grr_pct: d.ret.grr === null ? null : Math.round(d.ret.grr * 10) / 10, nrr_pct: d.ret.nrr === null ? null : Math.round(d.ret.nrr * 10) / 10 }] }}>
          <div className="mb-3 flex items-center gap-2">
            <Select aria-label={t("Period", "Période")} value={months} onChange={(e) => setMonths(Number(e.target.value))} className="w-48">
              <option value={3}>{t("Last 3 months", "3 derniers mois")}</option>
              <option value={6}>{t("Last 6 months", "6 derniers mois")}</option>
              <option value={12}>{t("Last 12 months", "12 derniers mois")}</option>
            </Select>
            <span className="text-xs text-muted-foreground tabular-nums">{t(`${d.periodCount} renewals recorded`, `${d.periodCount} renouvellements enregistrés`)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { k: "GRR", name: t("Gross revenue retention", "Rétention brute du revenu"), v: d.ret.grr, formula: t("GRR = revenue kept from renewing accounts, without counting upsell ÷ their revenue before renewal. Sum of min(new, previous) ÷ sum of previous.", "GRR = revenu conservé sur les comptes arrivés à renouvellement, hors ventes additionnelles ÷ leur revenu avant renouvellement. Somme de min(nouveau, précédent) ÷ somme du précédent.") },
              { k: "NRR", name: t("Net revenue retention", "Rétention nette du revenu"), v: d.ret.nrr, formula: t("NRR = revenue after renewal, including upsell and downgrades ÷ revenue before renewal. Sum of new ÷ sum of previous.", "NRR = revenu après renouvellement, ventes additionnelles et révisions à la baisse comprises ÷ revenu avant renouvellement. Somme du nouveau ÷ somme du précédent.") },
            ].map((x) => (
              <div key={x.k} className="rounded-md border p-3">
                <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                  <span>{x.name}</span>
                  <Tooltip>
                    <TooltipTrigger asChild><button type="button" aria-label={t(`${x.k} formula`, `Formule ${x.k}`)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-accent"><Info className="h-4 w-4" aria-hidden="true" /></button></TooltipTrigger>
                    <TooltipContent className="max-w-xs">{x.formula}</TooltipContent>
                  </Tooltip>
                </div>
                <div className="text-2xl font-semibold tabular-nums">{pct(x.v)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground tabular-nums">{t("Revenue up for renewal in the period:", "Revenu à renouveler sur la période :")} {f.eur(d.ret.starting)}</p>
        </Card>

        <Card className="lg:col-span-2 min-[1700px]:col-span-3" csv={{ name: `retention-by-${dim}`, rows: () => d.split.map((r) => ({ [dim]: groupName(r.key), renewals: r.renewals, up_for_renewal_eur: Math.round(r.starting), grr_pct: r.grr === null ? null : Math.round(r.grr * 10) / 10, nrr_pct: r.nrr === null ? null : Math.round(r.nrr * 10) / 10, churned: r.churned })) }} title={t("Retention breakdown", "Rétention détaillée")} note={t(`Renewals recorded in the last ${months} months (change the period in Revenue retention). Groups with fewer than ${SMALL_SAMPLE} renewals are marked *: too few to read much into.`, `Renouvellements enregistrés sur les ${months} derniers mois (période modifiable dans Rétention du revenu). Les groupes de moins de ${SMALL_SAMPLE} renouvellements sont marqués * : trop peu pour conclure.`)}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t("Split by", "Répartir par")} className="flex flex-wrap gap-1">
              {(["segment", "country", "sector", "owner"] as Dimension[]).map((k) => (
                <button key={k} type="button" aria-pressed={dim === k} onClick={() => setDim(k)} className={`min-h-8 rounded-full border px-3 text-sm ${dim === k ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
                  {{ segment: t("Segment", "Segment"), country: t("Country", "Pays"), sector: t("Sector", "Secteur"), owner: "CSM" }[k]}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">{t("Portfolio:", "Portefeuille :")} GRR {pct(d.ret.grr)} · NRR {pct(d.ret.nrr)}</span>
          </div>
          {d.split.length === 0 ? <p className="text-sm text-muted-foreground">{t("No renewals recorded in this period.", "Aucun renouvellement sur cette période.")}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-3">{{ segment: t("Segment", "Segment"), country: t("Country", "Pays"), sector: t("Sector", "Secteur"), owner: "CSM" }[dim]}</th>
                    <th className="py-1 pr-3 text-right">{t("Renewals", "Renouv.")}</th>
                    <th className="py-1 pr-3 text-right">{t("Up for renewal", "À renouveler")}</th>
                    <th className="py-1 pr-3">GRR</th>
                    <th className="py-1 pr-3 text-right">NRR</th>
                    <th className="py-1 text-right">{t("Churned", "Perdus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.split.map((r) => {
                    const below = r.grr !== null && d.ret.grr !== null && r.grr < d.ret.grr - 5;
                    return (
                      <tr key={r.key} className="border-t">
                        <td className="py-1.5 pr-3 font-medium">
                          {dim === "owner" && r.key !== "none" ? <Link to="/$mode/accounts" params={{ mode }} search={{ owner: r.key, stage: "all" }} className="hover:underline">{groupName(r.key)}</Link> : groupName(r.key)}
                          {r.renewals < SMALL_SAMPLE ? <span className="text-muted-foreground" title={t("Too few renewals to read much into", "Trop peu de renouvellements pour conclure")}> *</span> : null}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{r.renewals}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{f.eur(r.starting)}</td>
                        <td className="py-1.5 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full" style={{ width: `${Math.min(100, r.grr ?? 0)}%`, background: below ? "var(--band-red)" : "var(--band-green)" }} /></div>
                            <span className={`tabular-nums ${below ? "font-semibold text-destructive" : ""}`}>{pct(r.grr)}</span>
                          </div>
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{pct(r.nrr)}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.churned ? `${r.churned} (${f.percent(r.churnRate)})` : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-muted-foreground">{t("GRR in red: more than 5 points below the portfolio.", "GRR en rouge : plus de 5 points en dessous du portefeuille.")}</p>
            </div>
          )}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <ChurnBars title={t("Churn by tenure at renewal", "Pertes selon l'ancienneté au renouvellement")} rows={d.tenure} name={tenureName} f={f} t={t} />
            <ChurnBars title={t("Churn by sector", "Pertes par secteur")} rows={d.bySector} name={(k) => labels.sector(t, k)} f={f} t={t} />
          </div>
        </Card>

        <Card csv={{ name: "product-adoption", rows: () => d.adoption.map((x) => ({ product: x.name, merchants_holding: x.held, used_last_30_days: x.active })) }} title={t("Product adoption", "Adoption des produits")} note={t("Active merchants holding each product, and using it in the last 30 days", "Commerçants actifs ayant souscrit chaque produit, et l'ayant utilisé au cours des 30 derniers jours")}>
          <ul className="space-y-3">
            {d.adoption.map((a) => (
              <li key={a.name}>
                <div className="flex justify-between text-sm"><span className="font-medium">{a.name}</span><span className="tabular-nums text-muted-foreground">{a.held} {t("held", "souscrits")} ({f.percent((a.held / total) * 100)}) · {a.active} {t("active", "actifs")}</span></div>
                <div className="relative mt-1 h-3 overflow-hidden rounded-full bg-muted">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-pulse/40" style={{ width: `${(a.held / total) * 100}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full bg-pulse" style={{ width: `${(a.active / total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card csv={{ name: "value-reviews", rows: () => d.due90.map((a) => ({ merchant: a.name, renewal_date: a.renewal_date, value_review_on: a.value_review_on, prepared: reviewPrepared(a.value_review_on, a.renewal_date) ? "yes" : "no" })) }} title={t("Value reviews for upcoming renewals", "Revues de valeur avant renouvellement")} note={t("Renewals in the next 90 days with a value review prepared in the 120 days before the renewal date", "Renouvellements sous 90 jours avec une revue de valeur préparée dans les 120 jours avant la date")}>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-semibold tabular-nums">{d.prepared} / {d.due90.length}</span>
            <span className="text-sm tabular-nums text-muted-foreground">{d.due90.length ? `${f.percent((d.prepared / d.due90.length) * 100)}` : "–"}</span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={t(`${d.prepared} of ${d.due90.length} prepared`, `${d.prepared} sur ${d.due90.length} préparées`)}>
            <div className="h-full rounded-full bg-pulse" style={{ width: `${d.due90.length ? (d.prepared / d.due90.length) * 100 : 0}%` }} />
          </div>
        </Card>

        <Card csv={{ name: "success-goals", rows: () => d.goals.map((g) => ({ status: g.status, goals: g.count })) }} title={t("Success goals across the portfolio", "Objectifs de réussite du portefeuille")} note={t("Active accounts; dropped goals are left out", "Comptes actifs ; objectifs abandonnés exclus")}>
          <ul className="grid grid-cols-3 gap-2 text-sm">
            {d.goals.map((g) => (
              <li key={g.status} className="rounded-md border p-2">
                <div className="text-xs text-muted-foreground">{labels.goalStatus(t, g.status)}</div>
                <div className="text-xl font-semibold tabular-nums">{g.count}</div>
              </li>
            ))}
          </ul>
          {(() => { const met = d.goals[0]?.count ?? 0; const missed = d.goals[2]?.count ?? 0; return met + missed ? <p className="mt-2 text-xs tabular-nums text-muted-foreground">{t(`${f.percent((met / (met + missed)) * 100)} of closed goals were met.`, `${f.num((met / (met + missed)) * 100)} % des objectifs clos ont été atteints.`)}</p> : null; })()}
        </Card>

        <Card csv={{ name: "churn-reasons", rows: () => d.churn.map((c) => ({ reason: c.name, churned_renewals: c.count })) }} title={t("Churn reasons", "Motifs de perte")} note={t("All recorded churned renewals", "Toutes les pertes enregistrées")}>
          <Link to="/$mode/winback" params={{ mode }} className="-mt-1 mb-2 inline-flex min-h-8 items-center text-sm font-medium underline-offset-4 hover:underline">{t("Open the win-back list →", "Ouvrir la liste de reconquête →")}</Link>
          {d.churn.length === 0 ? <p className="text-sm text-muted-foreground">{t("No churn recorded.", "Aucune perte enregistrée.")}</p> : (<>
            <div style={{ height: Math.max(120, d.churn.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.churn} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 8 }}>
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
                  <ChartTooltip formatter={(v) => [String(v), t("Merchants", "Commerçants")]} contentStyle={tip} cursor={{ fill: "var(--muted)" }} />
                  <Bar dataKey="count" fill="var(--chart-3)" isAnimationActive={false} radius={[0, 4, 4, 0]} cursor="pointer" onClick={(_: unknown, i: number) => { const key = d.churn[i]?.key; if (key) void navigate({ to: "/$mode/accounts", params: { mode }, search: { reason: key } }); }} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 flex flex-wrap gap-1 text-xs">
              {d.churn.map((c) => <li key={c.key}><Link to="/$mode/accounts" params={{ mode }} search={{ reason: c.key }} className="inline-flex min-h-8 items-center rounded-full border px-2.5 hover:bg-accent">{c.name} · {c.count}</Link></li>)}
            </ul>
          </>)}
        </Card>

        <Card title={t("Targets", "Objectifs")} note={t(`Set by the CS Lead in Settings. Retention covers the last ${months} months.`, `Fixés par le responsable CS dans Paramètres. La rétention couvre les ${months} derniers mois.`)}>
          {(() => {
            const redShare = p.active.length ? Math.round((d.byBand.find((b) => b.band === "red")?.accounts ?? 0) / p.active.length * 1000) / 10 : null;
            const row = (label: string, kind: "grr" | "nrr" | "redShare", actual: number | null) => {
              const ok = meets(kind, actual, p.targets[kind]);
              return (
                <tr key={label} className="border-t">
                  <td className="py-1.5 pr-3">{label}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{actual === null ? "–" : `${f.percent(actual)}`}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-muted-foreground">{kind === "redShare" ? "≤" : "≥"} {f.percent(p.targets[kind])}</td>
                  <td className={`py-1.5 text-right font-medium ${ok === null ? "text-muted-foreground" : ok ? "text-band-green-fg" : "text-band-red-fg"}`}>{ok === null ? "–" : ok ? t("On target", "Atteint") : t("Off target", "Non atteint")}</td>
                </tr>
              );
            };
            const pct = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
            return (
              <>
                <table className="mt-2 w-full text-sm"><tbody>
                  {row(t("Team GRR", "GRR de l'équipe"), "grr", pct(d.ret.grr))}
                  {row(t("Team NRR", "NRR de l'équipe"), "nrr", pct(d.ret.nrr))}
                  {row(t("Red accounts", "Comptes rouges"), "redShare", redShare)}
                </tbody></table>
                <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("By CSM", "Par CSM")}</h3>
                <table className="mt-1 w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1 pr-3 font-medium">{t("CSM", "CSM")}</th><th className="py-1 pr-3 text-right font-medium">GRR</th><th className="py-1 pr-3 text-right font-medium">NRR</th><th className="py-1 text-right font-medium">{t("Red", "Rouges")}</th></tr></thead>
                  <tbody>
                    {d.workload.map((w) => {
                      const r = d.byOwner.find((x) => x.key === w.id);
                      const red = w.accounts ? Math.round((w.red / w.accounts) * 1000) / 10 : null;
                      const cell = (kind: "grr" | "nrr" | "redShare", v: number | null) => <td className={`py-1 pr-3 text-right tabular-nums ${meets(kind, v, p.targets[kind]) === false ? "text-band-red-fg" : ""}`}>{v === null ? "–" : `${f.percent(v)}`}</td>;
                      return <tr key={w.id} className="border-t"><td className="py-1 pr-3">{w.name}</td>{cell("grr", pct(r?.grr ?? null))}{cell("nrr", pct(r?.nrr ?? null))}{cell("redShare", red)}</tr>;
                    })}
                  </tbody>
                </table>
              </>
            );
          })()}
        </Card>
        <Card title={t("Lifecycle", "Cycle de vie")} note={t(`Accounts and annual revenue by stage. New merchants since ${f.date(addDays(p.today, -365))}: median ${life.ttfp.median === null ? "–" : `${life.ttfp.median} days`} from contract start to first payment (${life.ttfp.n} merchants).`, `Comptes et revenu annuel par étape. Nouveaux commerçants depuis le ${f.date(addDays(p.today, -365))} : médiane de ${life.ttfp.median === null ? "–" : `${life.ttfp.median} jours`} entre le début du contrat et le premier paiement (${life.ttfp.n} commerçants).`)} csv={{ name: "lifecycle", rows: () => life.rows.map((r) => ({ stage: r.stage, accounts: r.accounts, annual_revenue_eur: r.revenue, red_accounts: r.red })) }}>
          <ul className="mt-3 space-y-2 text-sm">
            {life.rows.map((r) => {
              const max = Math.max(1, ...life.rows.map((x) => x.accounts));
              return (
                <li key={r.stage}>
                  <Link to="/$mode/accounts" params={{ mode }} search={{ stage: r.stage }} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1 py-0.5 hover:bg-accent/40">
                    <span>{labels.stage(t, r.stage)}</span>
                    <span className="h-3 rounded-full bg-muted"><span className={`block h-3 rounded-full ${r.stage === "Churned" ? "bg-muted-foreground/50" : r.stage === "At risk" ? "bg-band-red" : "bg-pulse"}`} style={{ width: `${(r.accounts / max) * 100}%` }} /></span>
                    <span className="text-right tabular-nums">{r.accounts} <span className="text-xs text-muted-foreground">· {f.eur(r.revenue)}{r.red && r.stage !== "At risk" ? ` · ${t(`${r.red} red`, `${r.red} rouges`)}` : ""}</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title={t("CSM workload", "Charge par CSM")} csv={{ name: "csm-workload", rows: () => d.workload.map((w) => ({ csm: w.name, accounts: w.accounts, annual_revenue_eur: w.revenue, red_accounts: w.red, open_alerts: w.alerts })) }}>
          <Link to="/$mode/workload" params={{ mode }} className="-mt-1 mb-2 inline-flex min-h-8 items-center text-sm font-medium underline-offset-4 hover:underline">{t("Rebalance accounts →", "Rééquilibrer les comptes →")}</Link>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="py-1 pr-3">CSM</th><th className="py-1 pr-3 text-right">{t("Accounts", "Comptes")}</th><th className="py-1 pr-3 text-right">{t("Revenue", "Revenu")}</th><th className="py-1 pr-3 text-right">{t("Red", "Rouges")}</th><th className="py-1 text-right">{t("Open alerts", "Alertes")}</th></tr>
              </thead>
              <tbody>
                {d.workload.map((w) => (
                  <tr key={w.id} className="border-t"><td className="py-2 pr-3 font-medium"><Link to="/$mode/accounts" params={{ mode }} search={{ owner: w.id }} className="underline-offset-4 hover:underline">{w.name}</Link></td><td className="py-2 pr-3 text-right tabular-nums">{w.accounts}</td><td className="py-2 pr-3 text-right tabular-nums">{f.eur(w.revenue)}</td><td className="py-2 pr-3 text-right tabular-nums">{w.red}</td><td className="py-2 text-right tabular-nums">{w.alerts}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </TooltipProvider>
  );
}

function ChurnBars({ title, rows, name, f, t }: { title: string; rows: BreakdownRow[]; name: (k: string) => string; f: ReturnType<typeof useFormat>; t: ReturnType<typeof useT> }) {
  const max = Math.max(1, ...rows.map((r) => r.churnRate));
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium text-muted-foreground">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("No renewals recorded in this period.", "Aucun renouvellement sur cette période.")}</p> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="text-sm">
              <div className="flex justify-between gap-2">
                <span>{name(r.key)}{r.renewals < SMALL_SAMPLE ? <span className="text-muted-foreground"> *</span> : null}</span>
                <span className="tabular-nums text-muted-foreground">{t(`${r.churned} of ${r.renewals}`, `${r.churned} sur ${r.renewals}`)} · <span className="font-medium text-foreground">{f.percent(r.churnRate)}</span></span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full" style={{ width: `${(r.churnRate / max) * 100}%`, background: "var(--chart-3)" }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
