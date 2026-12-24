import { useMemo } from "react";
import { digestFor } from "@/lib/digest";
import { daysText, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

/** Settings: what this week's Monday digest email holds for the signed-in person (the whole book for the CS Lead and the demo). */
export function DigestPreview() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { p } = ws;
  const d = useMemo(() => {
    const names = new Map(p.accounts.map((a) => [a.id, a.name]));
    return digestFor(
      p.active.map((a) => ({ id: a.id, name: a.name, owner_id: a.owner_id, band: a.health?.band ?? null, score: a.health?.score ?? null, renewalInDays: a.renewalInDays, annual_revenue: Number(a.annual_revenue) })),
      p.tasks.map((k) => ({ ...k, account: names.get(k.account_id) ?? "" })),
      ws.isDemo || ws.isLead ? null : ws.userId,
      p.today,
    );
  }, [p, ws.isDemo, ws.isLead, ws.userId]);
  const groups: [string, string[]][] = [
    [t("Red accounts", "Comptes rouges"), d.red.map((a) => `${a.name} · ${a.score ?? "–"} · ${f.eur(a.annual_revenue)}`)],
    [t("At-risk renewals in the next 90 days", "Renouvellements à risque sous 90 jours"), d.renewals.map((a) => `${a.name} · ${a.renewalInDays ? t(`in ${daysText(t, a.renewalInDays)}`, `dans ${daysText(t, a.renewalInDays)}`) : t("today", "aujourd'hui")}`)],
    [t("Overdue tasks", "Tâches en retard"), d.overdue.map((k) => `${t(k.title, k.title_fr || k.title)} · ${k.account} · ${f.date(k.due_date)}`)],
  ];
  return (
    <div className="rounded-md border p-3 text-sm">
      <p className="text-xs text-muted-foreground">{t("Sent every Monday morning with the daily scores. Viewers don't receive it. This is what yours would hold today:", "Envoyé chaque lundi matin avec les scores. Les lecteurs ne le reçoivent pas. Voici ce que le vôtre contiendrait aujourd'hui :")}</p>
      {d.empty ? <p className="mt-2">{t("Nothing urgent: a quiet week.", "Rien d'urgent : une semaine calme.")}</p> : (
        <div className="mt-2 grid gap-3 md:grid-cols-3">
          {groups.map(([h, l]) => (
            <div key={h} className="min-w-0">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{h} ({l.length})</h3>
              <ul className="mt-1 space-y-0.5">{l.slice(0, 5).map((x) => <li key={x} className="truncate">{x}</li>)}{l.length > 5 ? <li className="text-muted-foreground">{t(`and ${l.length - 5} more`, `et ${l.length - 5} autres`)}</li> : null}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
