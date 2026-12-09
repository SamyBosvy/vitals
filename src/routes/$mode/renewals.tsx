import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { OutcomeDialog } from "@/components/dialogs";
import { BandTag, Empty, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { download, toCsv } from "@/lib/csv";
import type { AccountView } from "@/lib/derive";
import type { Band } from "@/lib/health";
import { labels, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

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

  const columns = useMemo(() => {
    const map = new Map<string, AccountView[]>();
    for (const a of p.active) {
      if (!a.renewal_date || a.renewalInDays === null || a.renewalInDays > 366) continue;
      const key = a.renewalInDays < 0 ? "overdue" : quarterOf(a.renewal_date);
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()]
      .sort(([x], [y]) => (x === "overdue" ? -1 : y === "overdue" ? 1 : x.localeCompare(y)))
      .map(([key, list]) => ({ key, list: list.sort((x, y) => (x.renewal_date ?? "").localeCompare(y.renewal_date ?? "")) }));
  }, [p.active]);

  const exportCsv = () =>
    download("vitals-renewals.csv", toCsv([
      ...columns.flatMap((c) => c.list.map((a) => ({ name: a.name, renewal_date: a.renewal_date, quarter: c.key, status: "Due", health_score: a.health?.score ?? "", health_band: a.health?.band ?? "", annual_revenue_eur: a.annual_revenue, new_annual_revenue_eur: "", churn_reason: "", owner: a.owner?.full_name ?? "" }))),
      ...p.outcomes.map((o) => { const a = p.accounts.find((x) => x.id === o.account_id); return { name: a?.name ?? "", renewal_date: o.renewal_date, quarter: o.renewal_date ? quarterOf(o.renewal_date) : "", status: o.outcome, health_score: "", health_band: "", annual_revenue_eur: Number(o.previous_revenue), new_annual_revenue_eur: Number(o.new_revenue), churn_reason: o.churn_reason ?? "", owner: a?.owner?.full_name ?? "" }; }),
    ]));

  return (
    <>
      <PageHeader title={t("Renewals", "Renouvellements")} subtitle={t("Contracts renewing in the next 12 months, by quarter.", "Contrats à renouveler dans les 12 prochains mois, par trimestre.")}>
        <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      {columns.length === 0 ? <Empty>{t("No renewals coming up. Renewal dates are set on each account.", "Aucun renouvellement à venir. Les dates se définissent sur chaque compte.")}</Empty> : (
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
          {columns.map((c) => (
            <section key={c.key} className="w-72 shrink-0" aria-label={c.key}>
              <header className="mb-2 flex items-baseline justify-between rounded-md bg-muted px-3 py-2">
                <h2 className="text-sm font-semibold">{c.key === "overdue" ? t("Past due, no outcome", "Échus, sans résultat") : c.key}</h2>
                <span className="text-xs tabular-nums text-muted-foreground">{c.list.length} · {f.eur(c.list.reduce((s, a) => s + a.annual_revenue, 0))}</span>
              </header>
              <ul className="space-y-2">
                {c.list.map((a) => (
                  <li key={a.id} className={`rounded-lg border border-l-4 bg-card p-3 ${BORDER[a.health?.band ?? "amber"]}`}>
                    <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="block truncate text-sm font-medium underline-offset-4 hover:underline">{a.name}</Link>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                      <span>{f.date(a.renewal_date)}</span><span>{f.eur(a.annual_revenue)}</span>
                    </div>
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
      {p.outcomes.length === 0 ? <Empty>{t("No renewal outcome recorded yet.", "Aucun résultat de renouvellement enregistré.")}</Empty> : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs font-medium text-muted-foreground">
              <tr><th className="px-3 py-2">{t("Merchant", "Marchand")}</th><th className="px-3 py-2">{t("Recorded", "Enregistré le")}</th><th className="px-3 py-2">{t("Outcome", "Résultat")}</th><th className="px-3 py-2 text-right">{t("Before", "Avant")}</th><th className="px-3 py-2 text-right">{t("After", "Après")}</th><th className="px-3 py-2">{t("Churn reason", "Raison de la perte")}</th></tr>
            </thead>
            <tbody>
              {[...p.outcomes].sort((x, y) => y.recorded_on.localeCompare(x.recorded_on)).slice(0, 60).map((o) => (
                <tr key={o.id} className="border-t">
                  <td className="px-3 py-2">{p.accounts.find((a) => a.id === o.account_id)?.name ?? "–"}</td>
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
