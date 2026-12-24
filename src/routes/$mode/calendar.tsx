import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { PageHeader } from "@/components/bits";
import { Select } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { monthGrid, shiftMonth, toIcs, type CalEvent } from "@/lib/calendar";
import { download } from "@/lib/csv";
import { useLang, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/calendar")({
  head: () => ({ meta: [{ title: "Calendar — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: CalendarPage,
});

const DOT: Record<CalEvent["kind"], string> = { task: "bg-primary", renewal: "bg-band-amber", goal: "bg-chart-3" };

function CalendarPage() {
  const t = useT();
  const { lang } = useLang();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const [month, setMonth] = useState(p.today.slice(0, 7));
  const [owner, setOwner] = useState<string>(ws.isDemo || ws.isLead || !ws.userId ? "all" : ws.userId);
  const [picked, setPicked] = useState<string | null>(null);

  const events = useMemo<CalEvent[]>(() => {
    const name = new Map(p.accounts.map((a) => [a.id, a]));
    const out: CalEvent[] = [];
    for (const k of p.tasks) {
      if (k.done_at) continue;
      const a = name.get(k.account_id);
      out.push({ id: k.id, date: k.due_date, kind: "task", title: t(k.title, k.title_fr || k.title), accountId: k.account_id, account: a?.name ?? "", ownerId: k.owner_id, late: k.due_date < p.today });
    }
    for (const a of p.active) if (a.renewal_date) out.push({ id: a.id, date: a.renewal_date, kind: "renewal", title: t("Renewal", "Renouvellement"), accountId: a.id, account: a.name, ownerId: a.owner_id, late: false });
    for (const g of p.goals) {
      if (!g.due_on || g.status !== "On track") continue;
      const a = name.get(g.account_id);
      out.push({ id: g.id, date: g.due_on, kind: "goal", title: t(`Goal due: ${g.goal}`, `Échéance d'objectif : ${g.goal}`), accountId: g.account_id, account: a?.name ?? "", ownerId: a?.owner_id ?? null, late: false });
    }
    return out.filter((e) => owner === "all" || e.ownerId === owner);
  }, [p, owner, t]);

  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) (m.get(e.date) ?? m.set(e.date, []).get(e.date)!).push(e);
    return m;
  }, [events]);
  const grid = monthGrid(month);
  const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const weekdays = lang === "fr" ? ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const go = (m: string) => { setMonth(m); setPicked(null); };
  const dayName = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const exportIcs = () => {
    const end = new Date(Date.parse(p.today) + 180 * 86_400_000).toISOString().slice(0, 10);
    const list = events.filter((e) => e.date >= p.today && e.date <= end);
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    download("vitals-calendar.ics", toIcs(list, stamp), "text/calendar");
  };
  const dayEvents = picked ? byDay.get(picked) ?? [] : [];

  return (
    <>
      <PageHeader title={t("Calendar", "Calendrier")} subtitle={t("Tasks, renewals and goal dates by month.", "Tâches, renouvellements et échéances d'objectifs par mois.")}>
        <Select aria-label={t("Owner", "Responsable")} value={owner} onChange={(e) => setOwner(e.target.value)} className="w-44">
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.id === ws.userId ? t("My book", "Mon portefeuille") : m.full_name}</option>)}
        </Select>
        <Button variant="outline" onClick={exportIcs} title={t("Next 6 months, for Google Calendar or Outlook", "6 prochains mois, pour Google Agenda ou Outlook")}><Download className="h-4 w-4" aria-hidden="true" />{t("Add to my calendar (.ics)", "Ajouter à mon agenda (.ics)")}</Button>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => go(shiftMonth(month, -1))} aria-label={t("Previous month", "Mois précédent")}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="outline" size="sm" onClick={() => { setMonth(p.today.slice(0, 7)); setPicked(p.today); }}>{t("Today", "Aujourd'hui")}</Button>
          <Button variant="outline" size="sm" onClick={() => go(shiftMonth(month, 1))} aria-label={t("Next month", "Mois suivant")}><ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
          <h2 className="ml-2 text-lg font-semibold capitalize">{title}</h2>
        </div>
        <ul className="flex items-center gap-3 text-xs text-muted-foreground">
          <li className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${DOT.task}`} />{t("Task", "Tâche")}</li>
          <li className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${DOT.renewal}`} />{t("Renewal", "Renouvellement")}</li>
          <li className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${DOT.goal}`} />{t("Goal", "Objectif")}</li>
        </ul>
      </div>

      <div className="grid grid-cols-7 overflow-hidden rounded-lg border bg-card text-sm">
        {weekdays.map((d) => <div key={d} className="border-b bg-muted/60 px-2 py-1.5 text-xs font-medium text-muted-foreground">{d}</div>)}
        {grid.map((d) => {
          const list = byDay.get(d) ?? [];
          const inMonth = d.startsWith(month);
          return (
            <button
              key={d}
              type="button"
              onClick={() => setPicked(d)}
              aria-label={`${dayName(d)}, ${t(`${list.length} ${list.length === 1 ? "event" : "events"}`, `${list.length} événement${list.length > 1 ? "s" : ""}`)}`}
              aria-pressed={picked === d}
              className={`min-h-16 border-b border-r p-1 text-left align-top hover:bg-accent/40 sm:min-h-24 ${inMonth ? "" : "bg-muted/30 text-muted-foreground"} ${picked === d ? "ring-2 ring-inset ring-primary" : ""}`}
            >
              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums ${d === p.today ? "bg-primary font-semibold text-primary-foreground" : ""}`}>{Number(d.slice(8))}</span>
              <ul className="mt-0.5 hidden space-y-0.5 sm:block">
                {list.slice(0, 3).map((e) => (
                  <li key={e.kind + e.id} className={`flex items-center gap-1 truncate text-[11px] ${e.late ? "text-band-red-fg" : ""}`}><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[e.kind]}`} /><span className="truncate">{e.account}</span></li>
                ))}
                {list.length > 3 ? <li className="text-[11px] text-muted-foreground">{t(`+${list.length - 3} more`, `+${list.length - 3} autres`)}</li> : null}
              </ul>
              {list.length ? <span className="mt-1 flex gap-0.5 sm:hidden">{list.slice(0, 4).map((e) => <span key={e.kind + e.id} className={`h-1.5 w-1.5 rounded-full ${DOT[e.kind]}`} />)}</span> : null}
            </button>
          );
        })}
      </div>

      {picked ? (
        <section className="mt-4 rounded-lg border bg-card p-4" aria-live="polite">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4" aria-hidden="true" /><span className="first-letter:uppercase">{dayName(picked)}</span></h2>
          {dayEvents.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{t("Nothing on this day.", "Rien ce jour-là.")}</p> : (
            <ul className="mt-2 space-y-1 text-sm">
              {dayEvents.map((e) => (
                <li key={e.kind + e.id} className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[e.kind]}`} />
                  <span className={e.late ? "text-band-red-fg" : ""}>{e.title}</span>
                  <Link to="/$mode/accounts/$id" params={{ mode, id: e.accountId }} className="truncate text-muted-foreground underline-offset-4 hover:underline">{e.account}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}
