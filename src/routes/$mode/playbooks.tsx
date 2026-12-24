import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PlaybookDialog, stepsOf, templateName } from "@/components/dialogs";
import { Empty, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/playbooks")({
  head: () => ({ meta: [{ title: "Playbooks — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Playbooks,
});

function Playbooks() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const [start, setStart] = useState<string | null>(null);
  const all = p.runs
    .map((r) => {
      const tasks = p.tasks.filter((k) => k.run_id === r.id);
      const done = tasks.filter((k) => k.done_at).length;
      return { r, total: tasks.length, done, next: tasks.filter((k) => !k.done_at).sort((x, y) => x.due_date.localeCompare(y.due_date))[0], account: p.accounts.find((a) => a.id === r.account_id) };
    })
  ;
  const runs = all.filter((x) => x.r.status !== "cancelled" && x.total > 0 && x.done < x.total).sort((x, y) => (x.next?.due_date ?? "").localeCompare(y.next?.due_date ?? ""));
  const finished = all.filter((x) => !runs.includes(x) && (x.total > 0 || x.r.status === "cancelled")).sort((x, y) => y.r.started_on.localeCompare(x.r.started_on)).slice(0, 30);

  return (
    <>
      <PageHeader title={t("Playbooks", "Plans d'action")} subtitle={t("Task sequences to rescue or grow an account.", "Des séquences de tâches pour redresser ou développer un compte.")}>
        <Button onClick={() => { if (ws.guard()) setStart(""); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Start a playbook", "Lancer un plan d'action")}</Button>
      </PageHeader>

      <h2 className="mb-2 text-lg font-semibold">{t("In progress", "En cours")} <span className="text-sm font-normal tabular-nums text-muted-foreground">({runs.length})</span></h2>
      {runs.length === 0 ? <Empty>{t("No playbook in progress.", "Aucun plan d'action en cours.")}</Empty> : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {runs.map(({ r, total, done, next, account }) => (
            <li key={r.id} className="rounded-lg border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium">{t(r.name, r.name_fr || r.name)}</div>
                  {account ? <Link to="/$mode/accounts/$id" params={{ mode, id: account.id }} className="block truncate text-sm text-muted-foreground underline-offset-4 hover:underline">{account.name}</Link> : null}
                </div>
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{done}/{total}</span>
              </div>
              <Progress value={(done / total) * 100} className="mt-3 h-2" aria-label={t("Progress", "Progression")} />
              {next ? <p className="mt-2 text-sm">{t("Next:", "Ensuite :")} {t(next.title, next.title_fr || next.title)} · <span className={`tabular-nums ${next.due_date < p.today ? "font-semibold text-band-red-fg" : "text-muted-foreground"}`}>{f.date(next.due_date)}</span></p> : null}
            </li>
          ))}
        </ul>
      )}

      {finished.length ? (
        <details className="mt-6 rounded-lg border bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold">{t(`Finished and cancelled (${finished.length})`, `Terminés et annulés (${finished.length})`)}</summary>
          <ul className="mt-2 divide-y text-sm">
            {finished.map(({ r, total, done, account }) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">{t(r.name, r.name_fr || r.name)}{account ? <> · <Link to="/$mode/accounts/$id" params={{ mode, id: account.id }} className="underline-offset-4 hover:underline">{account.name}</Link></> : null}</span>
                <span className="tabular-nums text-muted-foreground">{r.status === "cancelled" ? t("Cancelled", "Annulé") : t("Finished", "Terminé")} · {done}/{total} · {f.date(r.started_on)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <h2 className="mb-2 mt-8 text-lg font-semibold">{t("Templates", "Modèles")}</h2>
      <ul className="grid gap-3 lg:grid-cols-2">
        {p.templates.map((tpl) => (
          <li key={tpl.id} className="rounded-lg border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-medium">{templateName(t, tpl)}</h3>
                <p className="text-sm text-muted-foreground">{t(tpl.description, tpl.description_fr || tpl.description)}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => { if (ws.guard()) setStart(tpl.key); }}>{t("Start", "Lancer")}</Button>
            </div>
            <ol className="mt-3 space-y-1 text-sm">
              {stepsOf(tpl).map((s, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>{t(s.title, s.title_fr || s.title)}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {s.anchor === "renewal" ? t(`${-s.offset} days before renewal`, `${-s.offset} jours avant le renouvellement`) : t(`Day ${s.offset}`, `Jour ${s.offset}`)}
                  </span>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">{t("The CS Lead can edit templates in Settings.", "Le responsable CS peut modifier les modèles dans Paramètres.")}</p>
      <PlaybookDialog open={start !== null} onOpenChange={(o) => !o && setStart(null)} account={null} {...(start ? { suggested: start } : {})} />
    </>
  );
}
