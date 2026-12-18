import { useMemo, useState } from "react";
import { BellOff, Boxes, CalendarCheck, CheckCircle2, Flag, ListChecks, MessageSquare, Pencil, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Tables } from "@/integrations/supabase/types";
import type { AccountView } from "@/lib/derive";
import type { AlertType } from "@/lib/health";
import { alertTitle, labels, useFormat, useT } from "@/lib/i18n";
import { buildTimeline, type TimelineItem, type TimelineKind } from "@/lib/timeline";
import { useWorkspace } from "@/lib/workspace";
import { Empty } from "./bits";
import { ListPlaceholder } from "./Placeholders";

type Filter = "all" | "contact" | "alerts" | "commercial";
const FILTERS: Record<Filter, TimelineKind[]> = {
  all: ["activity", "alert", "playbook", "renewal", "product", "score", "goal"],
  contact: ["activity"],
  alerts: ["alert", "playbook", "score"],
  commercial: ["renewal", "product", "goal"],
};
const ICON = { activity: MessageSquare, alert: BellOff, playbook: ListChecks, renewal: CalendarCheck, product: Boxes, score: TrendingDown, goal: Flag } as const;

export function Timeline({ account: a, activities, scores, loading, onEditActivity }: {
  account: AccountView;
  activities: Tables<"activities">[];
  scores: { day: string; score: number }[];
  loading: boolean;
  onEditActivity: (x: Tables<"activities">) => void;
}) {
  const t = useT();
  const f = useFormat();
  const { p } = useWorkspace();
  const [filter, setFilter] = useState<Filter>("all");

  const items = useMemo(() => {
    const runs = p.runs.filter((r) => r.account_id === a.id).map((r) => {
      const tasks = p.tasks.filter((k) => k.run_id === r.id);
      const finished = r.status !== "cancelled" && tasks.length > 0 && tasks.every((k) => k.done_at) ? tasks.map((k) => (k.done_at ?? "").slice(0, 10)).sort().at(-1) ?? null : null;
      return { id: r.id, name: r.name, name_fr: r.name_fr, started_on: r.started_on, finished_on: finished };
    });
    return buildTimeline({
      activities,
      alertStates: p.alertStates.filter((s) => s.account_id === a.id),
      runs,
      outcomes: p.outcomes.filter((o) => o.account_id === a.id).map((o) => ({ ...o, previous_revenue: Number(o.previous_revenue), new_revenue: Number(o.new_revenue) })),
      products: a.products,
      scores,
      goals: p.goals.filter((g) => g.account_id === a.id),
      today: p.today,
    });
  }, [a, activities, scores, p]);
  const shown = items.filter((x) => FILTERS[filter].includes(x.kind));
  const byId = new Map(activities.map((x) => [x.id, x]));
  const names = new Map(p.members.map((m) => [m.id, m.full_name]));
  const authorOf = (id: string) => { const aid = byId.get(id)?.author_id; return aid ? names.get(aid) ?? "" : ""; };

  const line = (x: TimelineItem): { title: string; detail?: string | undefined } => {
    const d = x.data;
    switch (x.kind) {
      case "activity": {
        const by = authorOf(String(d.id));
        if (d.type === "note") return { title: by ? t(`Note by ${by}`, `Note de ${by}`) : labels.activity(t, "note"), detail: String(d.summary) };
        const outcome = d.outcome ? `${t("Outcome:", "Résultat :")} ${d.outcome}` : "";
        return { title: `${labels.activity(t, String(d.type))} · ${d.summary}`, detail: [outcome, by ? t(`by ${by}`, `par ${by}`) : ""].filter(Boolean).join(" · ") || undefined };
      }
      case "alert":
        return d.status === "snoozed"
          ? { title: t(`Alert snoozed: ${alertTitle(t, d.type as AlertType)}`, `Alerte en pause : ${alertTitle(t, d.type as AlertType)}`), detail: [d.until ? `${t("until", "jusqu'au")} ${f.date(String(d.until))}` : "", String(d.note ?? "")].filter(Boolean).join(" · ") }
          : { title: t(`Alert resolved: ${alertTitle(t, d.type as AlertType)}`, `Alerte résolue : ${alertTitle(t, d.type as AlertType)}`), detail: d.note ? String(d.note) : undefined };
      case "playbook": {
        const name = t(String(d.name), String(d.name_fr || d.name));
        return { title: d.event === "finished" ? t(`Playbook finished: ${name}`, `Plan d'action terminé : ${name}`) : t(`Playbook started: ${name}`, `Plan d'action lancé : ${name}`) };
      }
      case "renewal":
        return {
          title: t(`Renewal: ${labels.outcome(t, String(d.outcome))}`, `Renouvellement : ${labels.outcome(t, String(d.outcome))}`),
          detail: `${f.eur(Number(d.previous))} → ${f.eur(Number(d.next))}${d.reason ? ` · ${labels.reason(t, String(d.reason))}` : ""}`,
        };
      case "product":
        return { title: t(`Product activated: ${labels.product(t, String(d.product))}`, `Produit activé : ${labels.product(t, String(d.product))}`) };
      case "score":
        return { title: t(`Health score dropped ${Number(d.from) - Number(d.to)} points`, `Score de santé en baisse de ${Number(d.from) - Number(d.to)} points`), detail: `${d.from} → ${d.to} ${t("in 14 days", "en 14 jours")}` };
      case "goal":
        return d.status === "agreed"
          ? { title: t(`Goal agreed: ${d.goal}`, `Objectif convenu : ${d.goal}`) }
          : { title: t(`Goal ${labels.goalStatus(t, String(d.status)).toLowerCase()}: ${d.goal}`, `Objectif ${labels.goalStatus(t, String(d.status)).toLowerCase()} : ${d.goal}`) };
    }
  };

  return (
    <div className="space-y-3">
      <div role="group" aria-label={t("Show", "Afficher")} className="flex flex-wrap gap-1">
        {(Object.keys(FILTERS) as Filter[]).map((k) => (
          <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {{ all: t("Everything", "Tout"), contact: t("Contact", "Contacts"), alerts: t("Alerts, playbooks and score", "Alertes, plans d'action et score"), commercial: t("Renewals, products and goals", "Renouvellements, produits et objectifs") }[k]}
          </Button>
        ))}
      </div>
      {shown.length === 0 ? (
        loading ? <ListPlaceholder /> : <Empty>{t("Nothing here yet.", "Rien pour l'instant.")}</Empty>
      ) : (
        <ol className="relative space-y-2 border-l pl-5">
          {shown.map((x) => {
            const Icon = x.kind === "alert" && x.data.status === "resolved" ? CheckCircle2 : ICON[x.kind];
            const { title, detail } = line(x);
            const act = x.kind === "activity" ? byId.get(String(x.data.id)) : undefined;
            return (
              <li key={x.key} className="relative rounded-lg border bg-card p-3 text-sm">
                <span className="absolute -left-[31px] top-3 flex h-5 w-5 items-center justify-center rounded-full border bg-background">
                  <Icon className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{title}</span>
                  <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                    {f.date(x.date)}
                    {act ? (
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={t("Edit activity", "Modifier l'activité")} onClick={() => onEditActivity(act)}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </span>
                </div>
                {detail ? <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{detail}</p> : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
