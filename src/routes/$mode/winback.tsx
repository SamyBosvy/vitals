import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Download, ListChecks, Mail } from "lucide-react";
import { DraftDialog, PlaybookDialog } from "@/components/dialogs";
import { Empty, PageHeader, Stat } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { download, toCsv } from "@/lib/csv";
import type { AccountView } from "@/lib/derive";
import { labels, useFormat, useT } from "@/lib/i18n";
import { WINBACK, angleOf, winbackList, type Angle, type WinbackRow, type WinbackStatus } from "@/lib/winback";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/winback")({
  head: () => ({ meta: [{ title: "Win-back — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: WinbackPage,
});

function WinbackPage() {
  const t = useT();
  const f = useFormat();
  const { mode, p } = useWorkspace();
  const [playbook, setPlaybook] = useState<AccountView | null>(null);
  const [draft, setDraft] = useState<{ account: AccountView; reason: string } | null>(null);

  const winTpl = p.templates.find((x) => x.key === "win_back");
  const running = useMemo(() => new Set(p.runs.filter((r) => r.status !== "cancelled" && (r.template_id === winTpl?.id || r.name === winTpl?.name) && p.tasks.some((k) => k.run_id === r.id && !k.done_at)).map((r) => r.account_id)), [p.runs, p.tasks, winTpl]);
  const rows = useMemo(() => winbackList(p.accounts, p.outcomes.map((o) => ({ ...o, previous_revenue: Number(o.previous_revenue) })), running, p.today), [p.accounts, p.outcomes, running, p.today]);
  const byId = useMemo(() => new Map(p.accounts.map((a) => [a.id, a])), [p.accounts]);
  const ready = rows.filter((r) => r.status === "ready");

  const angle = (k: Angle) => ({
    price: t("Left on price. Check whether today's plans fit their volume better, and lead with total cost, not the rate.", "Parti pour une question de prix. Vérifiez si les offres actuelles conviennent mieux à son volume, et parlez coût total plutôt que taux."),
    feature: t("Left for a missing feature. Check whether it has shipped since; if so, that is the reason to call.", "Parti faute d'une fonctionnalité. Vérifiez si elle est disponible depuis ; si oui, c'est une bonne raison d'appeler."),
    adoption: t("Never got value from the product. Offer a guided restart with a named CSM and a 30-day check.", "N'a jamais tiré parti du produit. Proposez un redémarrage accompagné, avec un CSM dédié et un point à 30 jours."),
    support: t("Left over support. Acknowledge it, say what changed, and offer a direct line to their CSM.", "Parti à cause du support. Reconnaissez-le, expliquez ce qui a changé et proposez une ligne directe avec son CSM."),
    competitor: t("Moved to a competitor. Ask how the switch went; the first contract renewal there is the opening.", "Parti chez un concurrent. Demandez comment s'est passée la transition ; son premier renouvellement chez ce concurrent est une bonne occasion."),
    other: t("Reason unclear. Ask what would have made them stay before proposing anything.", "Motif incertain. Demandez ce qui l'aurait fait rester avant de proposer quoi que ce soit."),
  })[k];
  const statusText = (s: WinbackStatus) => ({
    ready: t("Ready to approach", "Prêts à recontacter"),
    too_soon: t(`Too soon (under ${WINBACK.minMonths} months)`, `Trop tôt (moins de ${WINBACK.minMonths} mois)`),
    cold: t(`Gone cold (over ${WINBACK.maxMonths} months)`, `Trop anciens (plus de ${WINBACK.maxMonths} mois)`),
    not_winnable: t("Nothing to win back (closed or acquired)", "Rien à reconquérir (fermés ou rachetés)"),
  })[s];

  const exportCsv = () =>
    download("vitals-win-back.csv", toCsv(rows.map((r) => {
      const a = byId.get(r.id);
      return { name: a?.name ?? "", status: r.status, churn_reason: r.reason ?? "", churned_on: r.churnedOn ?? "", months_since_churn: r.months ?? "", annual_revenue_lost_eur: r.lost, owner: a?.owner?.full_name ?? "", win_back_running: r.running ? "yes" : "no" };
    })));

  const Row = ({ r }: { r: WinbackRow }) => {
    const a = byId.get(r.id);
    if (!a) return null;
    const why = `${t("Churned", "Perdu")} ${r.churnedOn ? f.date(r.churnedOn) : "–"}${r.reason ? ` · ${labels.reason(t, r.reason)}` : ""}`;
    return (
      <li className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="truncate font-semibold underline-offset-4 hover:underline">{a.name}</Link>
              {r.running ? <span className="rounded-full border border-pulse/40 bg-accent px-2 py-0.5 text-xs font-medium">{t("Win-back running", "Reconquête en cours")}</span> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{why}{r.months !== null ? ` · ${t(`${r.months} ${r.months === 1 ? "month" : "months"} ago`, `il y a ${r.months} mois`)}` : ""} · {labels.country(t, a.country)} · {labels.sector(t, a.sector)} · {a.owner?.full_name ?? "–"}</p>
            {r.status !== "not_winnable" ? <p className="mt-2 text-sm">{angle(angleOf(r.reason))}</p> : null}
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold tabular-nums">{f.eur(r.lost)}</div>
            <div className="text-xs text-muted-foreground">{t("annual revenue lost", "revenu annuel perdu")}</div>
          </div>
        </div>
        {r.status !== "not_winnable" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {!r.running && winTpl ? <Button size="sm" variant={r.status === "ready" ? "default" : "outline"} onClick={() => setPlaybook(a)}><ListChecks className="h-4 w-4" aria-hidden="true" />{t("Start win-back playbook", "Lancer le plan d'action de reconquête")}</Button> : null}
            <Button size="sm" variant="outline" onClick={() => setDraft({ account: a, reason: `${why}. ${angle(angleOf(r.reason))}` })}><Mail className="h-4 w-4" aria-hidden="true" />{t("Draft win-back email", "Rédiger l'e-mail de reconquête")}</Button>
          </div>
        ) : null}
      </li>
    );
  };

  const groups: WinbackStatus[] = ["ready", "too_soon", "cold", "not_winnable"];
  return (
    <>
      <PageHeader title={t("Win-back", "Reconquête")} subtitle={t(`Churned merchants worth approaching again. The window opens ${WINBACK.minMonths} months after churn.`, `Commerçants perdus à recontacter. La fenêtre s'ouvre ${WINBACK.minMonths} mois après le départ.`)}>
        <Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Ready to approach", "Prêts à recontacter")} value={ready.length} />
        <Stat label={t("Revenue to win back", "Revenu à reconquérir")} value={f.eur(ready.reduce((s, r) => s + r.lost, 0))} hint={t("Annual, ready accounts", "Annuel, comptes prêts")} />
        <Stat label={t("Win-backs running", "Reconquêtes en cours")} value={rows.filter((r) => r.running).length} />
        <Stat label={t("Churned merchants", "Commerçants perdus")} value={rows.length} />
      </div>
      {!winTpl ? <p className="mb-4 rounded-md border border-band-amber/40 bg-band-amber-bg px-3 py-2 text-sm text-band-amber-fg">{t("This workspace has no Win-back playbook yet, so only drafts are available.", "Cet espace n'a pas encore de plan d'action de reconquête : seuls les brouillons sont disponibles.")}</p> : null}
      {rows.length === 0 ? <Empty>{t("No churned merchants. Nothing to win back.", "Aucun commerçant perdu. Rien à reconquérir.")}</Empty> : (
        <div className="space-y-6">
          {groups.map((g) => {
            const list = rows.filter((r) => r.status === g);
            if (!list.length) return null;
            const body = <ul className="space-y-3">{list.map((r) => <Row key={r.id} r={r} />)}</ul>;
            return g === "ready" ? (
              <section key={g} aria-labelledby={`wb-${g}`}>
                <h2 id={`wb-${g}`} className="mb-2 text-lg font-semibold">{statusText(g)} <span className="text-sm font-normal tabular-nums text-muted-foreground">({list.length})</span></h2>
                {body}
              </section>
            ) : (
              <details key={g} className="group">
                <summary className="mb-2 flex min-h-10 cursor-pointer items-center text-base font-semibold">{statusText(g)} <span className="ml-1 text-sm font-normal tabular-nums text-muted-foreground">({list.length})</span></summary>
                {body}
              </details>
            );
          })}
        </div>
      )}
      <PlaybookDialog open={!!playbook} onOpenChange={(o) => !o && setPlaybook(null)} account={playbook} suggested="win_back" />
      <DraftDialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)} account={draft?.account ?? null} situation="win_back" {...(draft ? { reason: draft.reason } : {})} />
    </>
  );
}
