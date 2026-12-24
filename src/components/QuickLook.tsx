import { Link } from "@tanstack/react-router";
import { ExternalLink, Phone } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import type { AccountView } from "@/lib/derive";
import { alertText, driverLine, labels, renewalText, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { HealthBadge, Sparkline, Trend } from "./bits";

/**
 * Side panel with the essentials of one account, so a CSM can work through the inbox
 * without leaving Today. Opened with the eye button on a card or the space bar on the selected card.
 */
export function QuickLook({ account, onOpenChange }: { account: AccountView | null; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const f = useFormat();
  const { mode } = useWorkspace();
  const a = account;
  return (
    <Sheet open={!!a} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {a ? (
          <>
            <SheetHeader className="text-left">
              <SheetTitle className="flex items-center gap-2 pr-6">{a.name}</SheetTitle>
              <SheetDescription>{[labels.segment(t, a.segment), labels.country(t, a.country), a.owner?.full_name].filter(Boolean).join(" · ")}</SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-5 text-sm">
              <div className="flex items-center justify-between">
                {a.health ? <HealthBadge score={a.health.score} band={a.health.band} size="lg" /> : null}
                {a.scoreBefore !== null && a.health ? <span className="text-xs text-muted-foreground">{t(`${a.health.score - a.scoreBefore >= 0 ? "+" : ""}${a.health.score - a.scoreBefore} in 14 days`, `${a.health.score - a.scoreBefore >= 0 ? "+" : ""}${a.health.score - a.scoreBefore} en 14 jours`)}</span> : null}
              </div>
              <dl className="grid grid-cols-3 gap-2">
                <div className="rounded-md border p-2"><dt className="text-[11px] text-muted-foreground">{t("Fees / year", "Frais / an")}</dt><dd className="font-semibold tabular-nums">{f.eur(a.annual_revenue)}</dd></div>
                <div className="rounded-md border p-2"><dt className="text-[11px] text-muted-foreground">{t("Renewal", "Renouvellement")}</dt><dd className="font-semibold tabular-nums">{a.renewalInDays !== null ? renewalText(t, a.renewalInDays) : "–"}</dd></div>
                <div className="rounded-md border p-2"><dt className="text-[11px] text-muted-foreground">{t("TPV / month", "TPV / mois")}</dt><dd className="font-semibold tabular-nums">{f.eur(a.latestTpv)}</dd></div>
              </dl>
              <div className="flex items-center gap-2">
                <Sparkline values={a.tpv.slice(-6).map((x) => x.tpv)} className="h-8 w-40" label={t("TPV, last 6 months", "TPV, 6 derniers mois")} />
                <Trend pct={a.trend} text={f.pct(a.trend === null ? null : Math.round(a.trend))} />
              </div>
              {a.alerts.some((x) => x.state === "open") ? (
                <section>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Open alerts", "Alertes ouvertes")}</h3>
                  <ul className="space-y-1">{a.alerts.filter((x) => x.state === "open").map((x) => <li key={x.type}>{alertText(t, x, a.health?.band ?? "amber")}</li>)}</ul>
                </section>
              ) : null}
              {a.health?.drivers.length ? (
                <section>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Why this score", "Pourquoi ce score")}</h3>
                  <ul className="space-y-1 text-muted-foreground">{a.health.drivers.slice(0, 5).map((d) => <li key={d.key}>{driverLine(t, d)}</li>)}</ul>
                </section>
              ) : null}
              {a.notes ? (
                <section>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Pinned summary", "Résumé épinglé")}</h3>
                  <p className="whitespace-pre-line">{a.notes}</p>
                </section>
              ) : null}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button asChild><Link to="/$mode/accounts/$id" params={{ mode, id: a.id }}><ExternalLink className="h-4 w-4" aria-hidden="true" />{t("Open account", "Ouvrir le compte")}</Link></Button>
                <Button asChild variant="outline"><Link to="/$mode/prep/$id" params={{ mode, id: a.id }}><Phone className="h-4 w-4" aria-hidden="true" />{t("Call prep", "Préparer l'appel")}</Link></Button>
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
