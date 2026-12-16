import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Info, ListChecks, Mail } from "lucide-react";
import { DraftDialog, PlaybookDialog } from "@/components/dialogs";
import { Empty, HealthBadge, PageHeader, Stat } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/fields";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { download, toCsv } from "@/lib/csv";
import type { AccountView } from "@/lib/derive";
import { ESTIMATE, type Expansion } from "@/lib/health";
import { labels, ruleText, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/expansion")({
  head: () => ({ meta: [{ title: "Expansion — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: ExpansionPage,
});

function ExpansionPage() {
  const t = useT();
  const f = useFormat();
  const { mode, p } = useWorkspace();
  const [playbook, setPlaybook] = useState<AccountView | null>(null);
  const [draft, setDraft] = useState<{ account: AccountView; reason: string } | null>(null);
  type SortKey = "name" | "health" | "tpv" | "estimate";
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "estimate", dir: -1 });
  const [owner, setOwner] = useState("all");
  const all = useMemo(() => {
    const out: { account: AccountView; e: Expansion }[] = [];
    for (const a of p.active) for (const e of a.expansions) out.push({ account: a, e });
    return out;
  }, [p.active]);
  const rows = useMemo(() => {
    const val = (r: (typeof all)[number]): string | number =>
      sort.key === "name" ? r.account.name : sort.key === "health" ? (r.account.health?.score ?? -1) : sort.key === "tpv" ? r.account.latestTpv : r.e.estimate;
    return all
      .filter((r) => owner === "all" || r.account.owner_id === owner)
      .sort((x, y) => { const a = val(x), b = val(y); return (typeof a === "string" ? a.localeCompare(String(b)) : a - Number(b)) * sort.dir || y.e.estimate - x.e.estimate; });
  }, [all, sort, owner]);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));
  const Head = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => (
    <th className={`px-3 py-2 ${right ? "text-right" : ""}`} aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => toggle(k)} className={`inline-flex items-center gap-1 hover:text-foreground ${right ? "flex-row-reverse" : ""}`}>
        {children}
        {sort.key === k ? (sort.dir === 1 ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />) : <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />}
      </button>
    </th>
  );
  const total = rows.reduce((s, r) => s + r.e.estimate, 0);
  const how = (e: Expansion) =>
    e.rule === "reader_no_checkout"
      ? t(`Assumes online sales add ${ESTIMATE.onlineShareOfReaderTpv * 100}% of card-reader TPV, at a ${(ESTIMATE.onlineFee * 100).toFixed(1)}% fee.`, `Hypothèse : les ventes en ligne ajoutent ${ESTIMATE.onlineShareOfReaderTpv * 100} % du TPV terminal, avec des frais de ${(ESTIMATE.onlineFee * 100).toFixed(1)} %.`)
      : e.rule === "checkout_no_invoicing"
        ? t(`Assumes ${f.eur(ESTIMATE.invoicingYearlyFee)} a year plus ${(ESTIMATE.invoicingFee * 100).toFixed(1)}% on ${ESTIMATE.invoicingShareOfTpv * 100}% of TPV paid by invoice.`, `Hypothèse : ${f.eur(ESTIMATE.invoicingYearlyFee)} par an plus ${(ESTIMATE.invoicingFee * 100).toFixed(1)} % sur ${ESTIMATE.invoicingShareOfTpv * 100} % du TPV payé par facture.`)
        : t(`Assumes the Growth plan fee of ${f.eur(ESTIMATE.growthPlanYearlyFee)} a year plus ${ESTIMATE.growthPlanRevenueUplift * 100}% more revenue.`, `Hypothèse : l'offre Growth à ${f.eur(ESTIMATE.growthPlanYearlyFee)} par an plus ${ESTIMATE.growthPlanRevenueUplift * 100} % de revenu.`);

  const exportCsv = () =>
    download("vitals-expansion-candidates.csv", toCsv(rows.map(({ account: a, e }) => ({
      name: a.name, health_score: a.health?.score ?? "", health_band: a.health?.band ?? "", rule: ruleText(t, e.rule, e, f.eur), next_step: labels.product(t, e.next),
      estimated_extra_annual_revenue_eur: e.estimate, monthly_tpv_eur: a.latestTpv, plan: a.plan, owner: a.owner?.full_name ?? "",
    }))));

  return (
    <TooltipProvider>
      <PageHeader title={t("Expansion", "Expansion")} subtitle={t("Green and amber accounts with a clear next step.", "Comptes verts et orange avec une prochaine étape claire.")}>
        <Select aria-label={t("Owner", "Responsable")} value={owner} onChange={(e) => setOwner(e.target.value)} className="w-44">
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label={t("Candidates", "Opportunités")} value={rows.length} />
        <Stat label={t("Estimated extra annual revenue", "Revenu annuel supplémentaire estimé")} value={f.eur(total)} />
      </div>
      {rows.length === 0 ? <Empty>{t("No expansion candidates right now. Rules can be adjusted in Settings.", "Aucune opportunité pour l'instant. Les règles se modifient dans Réglages.")}</Empty> : (
        <>
        <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted/60 text-left text-xs font-medium text-muted-foreground">
              <tr>
                <Head k="name">{t("Merchant", "Marchand")}</Head>
                <Head k="health">{t("Health", "Santé")}</Head>
                <th className="px-3 py-2">{t("Why and next step", "Pourquoi et prochaine étape")}</th>
                <Head k="tpv" right>{t("TPV / month", "TPV / mois")}</Head>
                <Head k="estimate" right>{t("Uplift / year", "Gain / an")}</Head>
                <th className="px-3 py-2 text-right"><span className="sr-only">{t("Actions", "Actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ account: a, e }) => {
                const reason = ruleText(t, e.rule, e, f.eur);
                return (
                  <tr key={a.id + e.rule} className="border-t align-top hover:bg-accent/40">
                    <td className="px-3 py-2.5">
                      <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="font-semibold underline-offset-4 hover:underline">{a.name}</Link>
                      <div className="text-xs text-muted-foreground">{a.owner?.full_name ?? "–"}</div>
                    </td>
                    <td className="px-3 py-2.5">{a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : null}</td>
                    <td className="px-3 py-2.5"><div>{reason}</div><div className="text-xs text-muted-foreground">{t("Next:", "Ensuite :")} <span className="font-medium text-foreground">{labels.product(t, e.next)}</span></div></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{f.eur(a.latestTpv)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">+{f.eur(e.estimate)}
                        <Tooltip>
                          <TooltipTrigger asChild><button type="button" aria-label={t("How this is estimated", "Mode de calcul de l'estimation")} className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"><Info className="h-3.5 w-3.5" aria-hidden="true" /></button></TooltipTrigger>
                          <TooltipContent className="max-w-xs">{how(e)}</TooltipContent>
                        </Tooltip>
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => setPlaybook(a)} title={t("Start expansion playbook", "Lancer le playbook d'expansion")}><ListChecks className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t("Start expansion playbook", "Lancer le playbook d'expansion")}</span></Button>
                        <Button size="sm" variant="outline" onClick={() => setDraft({ account: a, reason })} title={t("Draft email", "Rédiger un e-mail")}><Mail className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t("Draft email", "Rédiger un e-mail")}</span></Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="space-y-3 md:hidden">
          {rows.map(({ account: a, e }) => {
            const reason = ruleText(t, e.rule, e, f.eur);
            return (
              <li key={a.id + e.rule} className="rounded-lg border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="block truncate font-semibold underline-offset-4 hover:underline">{a.name}</Link>
                    <p className="mt-1 text-sm">{reason}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{t("Next step:", "Prochaine étape :")} <span className="font-medium text-foreground">{labels.product(t, e.next)}</span> · {a.owner?.full_name ?? "–"}</p>
                  </div>
                  <div className="text-right">
                    {a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : null}
                    <div className="mt-2 flex items-center justify-end gap-1 text-lg font-semibold tabular-nums">
                      +{f.eur(e.estimate)}
                      <Tooltip>
                        <TooltipTrigger asChild><button type="button" aria-label={t("How this is estimated", "Mode de calcul de l'estimation")} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"><Info className="h-4 w-4" aria-hidden="true" /></button></TooltipTrigger>
                        <TooltipContent className="max-w-xs">{how(e)}</TooltipContent>
                      </Tooltip>
                    </div>
                    <div className="text-xs text-muted-foreground">{t("per year, estimated", "par an, estimation")}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPlaybook(a)}><ListChecks className="h-4 w-4" aria-hidden="true" />{t("Start expansion playbook", "Lancer le playbook d'expansion")}</Button>
                  <Button size="sm" variant="outline" onClick={() => setDraft({ account: a, reason })}><Mail className="h-4 w-4" aria-hidden="true" />{t("Draft email", "Rédiger un e-mail")}</Button>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}
      <PlaybookDialog open={!!playbook} onOpenChange={(o) => !o && setPlaybook(null)} account={playbook} suggested="expansion" />
      <DraftDialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)} account={draft?.account ?? null} situation="expansion" {...(draft ? { reason: draft.reason } : {})} />
    </TooltipProvider>
  );
}
