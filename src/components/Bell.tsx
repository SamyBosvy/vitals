import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { addDays } from "@/lib/data";
import { mentionsOf } from "@/lib/mentions";
import { Bell as BellIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { bellItems, openAlertKeys } from "@/lib/bell";
import type { AlertType } from "@/lib/health";
import { alertTitle, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

const KEY = (mode: string, user: string | null) => `vitals-bell-${mode}-${user ?? "anon"}`;
function readSeen(key: string): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

/** In-app notifications: new alerts since you last marked them seen, overdue tasks, renewals entering 90 days. */
export function Bell({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const key = KEY(mode, ws.userId);
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [open, setOpen] = useState(false);
  // First visit: today's open alerts become the baseline, so the badge counts only what is new from here on
  // (plus overdue tasks and renewals entering the window), instead of opening on "99+".
  useEffect(() => {
    const saved = readSeen(key);
    if (saved) { setSeen(saved); return; }
    const keys = openAlertKeys(p.accounts.map((a) => ({ ...a, annual_revenue: Number(a.annual_revenue) })));
    try { window.localStorage.setItem(key, JSON.stringify(keys)); } catch { /* storage unavailable */ }
    setSeen(new Set(keys));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // A CSM sees their own book; the CS Lead and demo visitors see everyone's.
  const owner = !ws.isDemo && !ws.isLead ? ws.userId : null;
  const r = useMemo(() => bellItems(p.accounts.map((a) => ({ ...a, annual_revenue: Number(a.annual_revenue) })), p.tasks, p.today, seen, owner), [p.accounts, p.tasks, p.today, seen, owner]);
  const markSeen = () => {
    const keys = openAlertKeys(p.accounts.map((a) => ({ ...a, annual_revenue: Number(a.annual_revenue) })));
    try { window.localStorage.setItem(key, JSON.stringify(keys)); } catch { /* storage unavailable: clears for this visit only */ }
    setSeen(new Set(keys));
  };
  // Notes from the last 30 days that @mention me (real workspace only; the demo has no "me").
  const me = p.members.find((m) => m.id === ws.userId) ?? null;
  const mKey = `vitals-mentions-${ws.userId ?? "anon"}`;
  const [seenMentions, setSeenMentions] = useState<Set<string>>(new Set());
  useEffect(() => { try { setSeenMentions(new Set(JSON.parse(localStorage.getItem(mKey) ?? "[]") as string[])); } catch { /* storage unavailable */ } }, [mKey]);
  const notes = useQuery({
    queryKey: ["mentions", mode, ws.userId],
    enabled: !ws.isDemo && !!me,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("activities").select("id, account_id, summary, author_id, occurred_on").eq("workspace_id", ws.wsId).eq("type", "note").gte("occurred_on", addDays(p.today, -30)).ilike("summary", `%@${me?.full_name ?? ""}%`).order("occurred_on", { ascending: false }).limit(30);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  const mentions = (notes.data ?? []).filter((n) => n.author_id !== ws.userId && me && mentionsOf(n.summary, [me]).length && !seenMentions.has(n.id));
  const count = r.count + mentions.length;
  const markMentions = () => {
    const ids = [...seenMentions, ...mentions.map((n) => n.id)];
    try { localStorage.setItem(mKey, JSON.stringify(ids.slice(-200))); } catch { /* storage unavailable */ }
    setSeenMentions(new Set(ids));
  };
  const close = () => setOpen(false);
  const badge = count > 99 ? "99+" : String(count);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={t(`Notifications, ${count} new`, `Notifications, ${count} nouvelles`)}
        className={`tap relative flex items-center justify-center rounded-md hover:bg-accent ${compact ? "h-12 w-12" : "h-9 w-9 border"}`}
      >
        <BellIcon className="h-5 w-5" aria-hidden="true" />
        {count ? <span className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-[18px] text-primary-foreground tabular-nums ring-2 ring-sidebar">{badge}</span> : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <span className="text-sm font-semibold">{t("Notifications", "Notifications")}</span>
          {r.newAlerts.length ? <Button size="sm" variant="ghost" onClick={markSeen}>{t("Mark alerts as seen", "Marquer les alertes comme vues")}</Button> : null}
        </div>
        <div className="max-h-[60vh] overflow-y-auto text-sm">
          {count === 0 ? <p className="p-4 text-muted-foreground">{t("You're all caught up.", "Vous êtes à jour.")}</p> : null}
          <Section title={t(`Mentions (${mentions.length})`, `Mentions (${mentions.length})`)} show={mentions.length > 0}>
            {mentions.slice(0, 6).map((n) => (
              <Item key={n.id} to={n.account_id} mode={mode} onClick={() => { markMentions(); close(); }} title={`${p.members.find((m) => m.id === n.author_id)?.full_name ?? t("A teammate", "Un collègue")} · ${p.accounts.find((a) => a.id === n.account_id)?.name ?? ""}`} detail={n.summary} />
            ))}
          </Section>
          <Section title={t(`New alerts (${r.newAlerts.length})`, `Nouvelles alertes (${r.newAlerts.length})`)} show={r.newAlerts.length > 0}>
            {r.newAlerts.slice(0, 8).map((x) => (
              <Item key={`${x.accountId}:${x.type}`} to={x.accountId} mode={mode} onClick={close} title={x.name} detail={alertTitle(t, x.type as AlertType)} />
            ))}
            {r.newAlerts.length > 8 ? <Link to="/$mode/today" params={{ mode }} onClick={close} className="block px-3 py-1.5 text-xs font-medium hover:underline">{t(`See all ${r.newAlerts.length} on Today →`, `Voir les ${r.newAlerts.length} dans Aujourd'hui →`)}</Link> : null}
          </Section>
          <Section title={t(`Overdue tasks (${r.overdue.length})`, `Tâches en retard (${r.overdue.length})`)} show={r.overdue.length > 0}>
            {r.overdue.slice(0, 6).map((k) => <Item key={k.id} to={k.account_id} mode={mode} onClick={close} title={t(k.title, k.title_fr || k.title)} detail={`${k.name} · ${t("due", "échéance")} ${f.date(k.due_date)}`} tone="bad" />)}
          </Section>
          <Section title={t(`Renewals now within 90 days (${r.entering.length})`, `Renouvellements désormais à moins de 90 jours (${r.entering.length})`)} show={r.entering.length > 0}>
            {r.entering.map((x) => <Item key={x.accountId} to={x.accountId} mode={mode} onClick={close} title={x.name} detail={`${t(`${x.days} days`, `${x.days} jours`)} · ${f.eur(x.revenue)}`} />)}
          </Section>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Section({ title, show, children }: { title: string; show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <section className="border-b py-1 last:border-b-0">
      <h3 className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      <ul>{children}</ul>
    </section>
  );
}

function Item({ to, mode, title, detail, onClick, tone }: { to: string; mode: "demo" | "app"; title: string; detail: string; onClick: () => void; tone?: "bad" }) {
  return (
    <li>
      <Link to="/$mode/accounts/$id" params={{ mode, id: to }} onClick={onClick} className="block px-3 py-1.5 hover:bg-accent">
        <span className="block truncate font-medium">{title}</span>
        <span className={`block truncate text-xs ${tone === "bad" ? "text-band-red-fg" : "text-muted-foreground"}`}>{detail}</span>
      </Link>
    </li>
  );
}
