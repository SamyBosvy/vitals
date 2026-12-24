import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Download, Search } from "lucide-react";
import { Empty, PageHeader } from "@/components/bits";
import { Select } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changesOf, filterAudit, type AuditEntity, type Change } from "@/lib/audit";
import { download, toCsv } from "@/lib/csv";
import { auditQuery } from "@/lib/data";
import { labels, useFormat, useLang, useT } from "@/lib/i18n";
import { plain } from "@/lib/textSearch";
import { useWorkspace } from "@/lib/workspace";
import { ListPlaceholder } from "@/components/Placeholders";

export const Route = createFileRoute("/$mode/audit")({
  head: () => ({ meta: [{ title: "Audit log — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AuditPage,
});

function AuditPage() {
  const t = useT();
  const f = useFormat();
  const { lang } = useLang();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const allowed = ws.isDemo || ws.isLead;
  const q = useQuery({ ...auditQuery(mode), enabled: allowed });
  const [entity, setEntity] = useState<"all" | AuditEntity>("all");
  const [who, setWho] = useState("all");
  const [days, setDays] = useState<string>("30");
  const [text, setText] = useState("");
  const [shown, setShown] = useState(100);

  const accName = useMemo(() => new Map(p.accounts.map((a) => [a.id, a.name])), [p.accounts]);
  const memberName = (id: unknown) => (typeof id === "string" ? p.members.find((m) => m.id === id)?.full_name ?? t("Former teammate", "Ancien membre") : t("Unassigned", "Non attribué"));
  const needle = plain(text);
  const accountIds = useMemo(() => (needle ? new Set(p.accounts.filter((a) => plain(a.name).includes(needle)).map((a) => a.id)) : null), [needle, p.accounts]);
  const rows = useMemo(() => filterAudit(q.data ?? [], { entity, who, days: days === "all" ? null : Number(days), accountIds }, Date.now()), [q.data, entity, who, days, accountIds]);

  const fieldName = (k: string) => ({
    owner_id: t("Owner", "Responsable"), annual_revenue: t("Annual revenue", "Revenu annuel"), stage: t("Stage", "Étape"), renewal_date: t("Renewal date", "Date de renouvellement"),
    plan: t("Plan", "Offre"), segment: t("Segment", "Segment"), name: t("Name", "Nom"), churn_reason: t("Churn reason", "Motif de la perte"), churned_on: t("Churned on", "Perdu le"),
    csat: "CSAT", nps: "NPS", billing_status: t("Billing", "Facturation"), chargeback_rate: t("Chargeback rate", "Taux d'impayés"), complaints: t("Complaints", "Réclamations"),
    tickets_opened: t("Tickets opened", "Tickets ouverts"), tickets_escalated: t("Tickets escalated", "Tickets remontés au niveau 2"), logins_per_week: t("Logins per week", "Connexions par semaine"),
    main_contact_left: t("Main contact left", "Contact principal parti"), outcome: t("Outcome", "Résultat"), previous_revenue: t("Previous revenue", "Revenu précédent"),
    new_revenue: t("New revenue", "Nouveau revenu"), recorded_on: t("Recorded on", "Enregistré le"),
  })[k] ?? k;
  const value = (c: Change, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "–";
    switch (c.kind) {
      case "member": return memberName(v);
      case "money": return f.eur(Number(v));
      case "date": return f.date(String(v));
      case "percent": return `${f.percent(Number(v))}`;
      case "number": return f.num(Number(v));
      case "bool": return v ? t("Yes", "Oui") : t("No", "Non");
      case "stage": return labels.stage(t, String(v));
      case "outcome": return labels.outcome(t, String(v));
      case "reason": return labels.reason(t, String(v));
      case "billing": return labels.billing(t, String(v));
      case "segment": return labels.segment(t, String(v));
      default: return String(v);
    }
  };
  const entityName = (e: string) => ({ account: t("Account", "Compte"), signals: t("Signals", "Signaux"), renewal_outcome: t("Renewal outcome", "Résultat du renouvellement") })[e] ?? e;
  const actionName = (a: string) => ({ insert: t("created", "créé"), update: t("changed", "modifié"), delete: t("deleted", "supprimé") })[a] ?? a;
  const who_ = (id: string | null) => (id ? memberName(id) : t("System or import", "Système ou import"));
  const time = (iso: string) => new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-IE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const exportCsv = () =>
    download("vitals-audit-log.csv", toCsv(rows.flatMap((r) => changesOf(r).map((c) => ({
      changed_at: r.changed_at, changed_by: who_(r.changed_by), merchant: (r.account_id && accName.get(r.account_id)) || "", record: entityName(r.entity), action: r.action,
      field: fieldName(c.field), from: value(c, c.from), to: value(c, c.to),
    })))));

  if (!allowed) return <Empty>{t("Only the CS Lead can see the audit log.", "Seul le responsable CS peut consulter le journal d'audit.")}</Empty>;

  return (
    <>
      <PageHeader title={t("Audit log", "Journal d'audit")} subtitle={t("Who changed owners, revenue, stages, renewals, signals and renewal outcomes, and when. Entries are written by the database and can't be edited.", "Qui a modifié les responsables, les revenus, les étapes, les renouvellements, les signaux et les résultats de renouvellement, et quand. Les entrées sont écrites par la base de données et ne peuvent pas être modifiées.")}>
        <Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input aria-label={t("Search merchants", "Rechercher un commerçant")} placeholder={t("Search merchants", "Rechercher un commerçant")} value={text} onChange={(e) => { setText(e.target.value); setShown(100); }} className="pl-9" />
        </div>
        <Select aria-label={t("Record", "Élément")} value={entity} onChange={(e) => { setEntity(e.target.value as "all" | AuditEntity); setShown(100); }}>
          <option value="all">{t("Everything", "Tout")}</option>
          <option value="account">{entityName("account")}</option>
          <option value="signals">{entityName("signals")}</option>
          <option value="renewal_outcome">{entityName("renewal_outcome")}</option>
        </Select>
        <Select aria-label={t("Changed by", "Modifié par")} value={who} onChange={(e) => { setWho(e.target.value); setShown(100); }}>
          <option value="all">{t("Anyone", "Tout le monde")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Select aria-label={t("Period", "Période")} value={days} onChange={(e) => { setDays(e.target.value); setShown(100); }}>
          <option value="7">{t("Last 7 days", "7 derniers jours")}</option>
          <option value="30">{t("Last 30 days", "30 derniers jours")}</option>
          <option value="90">{t("Last 90 days", "90 derniers jours")}</option>
          <option value="all">{t("All time", "Depuis le début")}</option>
        </Select>
      </div>
      {q.isLoading ? <ListPlaceholder rows={8} /> : q.isError ? <Empty>{t("The audit log couldn't be loaded.", "Le journal d'audit n'a pas pu être chargé.")}</Empty> : rows.length === 0 ? (
        <Empty>{t("No changes match these filters.", "Aucune modification ne correspond à ces filtres.")}</Empty>
      ) : (
        <>
          <ol className="divide-y rounded-lg border bg-card" aria-label={t("Changes, newest first", "Modifications, les plus récentes d'abord")}>
            {rows.slice(0, shown).map((r) => {
              const name = r.account_id ? accName.get(r.account_id) : undefined;
              return (
                <li key={r.id} className="grid gap-1 p-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <div className="text-xs text-muted-foreground">
                    <time dateTime={r.changed_at} className="tabular-nums">{time(r.changed_at)}</time>
                    <div className="font-medium text-foreground">{who_(r.changed_by)}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2">
                      {name && r.account_id ? <Link to="/$mode/accounts/$id" params={{ mode, id: r.account_id }} className="font-semibold hover:underline">{name}</Link> : <span className="font-semibold">{t("Deleted account", "Compte supprimé")}</span>}
                      <span className="text-xs text-muted-foreground">{entityName(r.entity)} {actionName(r.action)}</span>
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {changesOf(r).map((c) => (
                        <li key={c.field} className="flex flex-wrap items-center gap-x-1.5">
                          <span className="text-muted-foreground">{fieldName(c.field)}:</span>
                          {r.action === "insert" ? <span className="font-medium">{value(c, c.to)}</span> : (
                            <>
                              <span className="tabular-nums line-through decoration-muted-foreground/60">{value(c, c.from)}</span>
                              <ArrowRight className="h-3 w-3 text-muted-foreground" aria-label={t("changed to", "devient")} />
                              <span className="font-medium tabular-nums">{value(c, c.to)}</span>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ol>
          {rows.length > shown ? <div className="mt-3 text-center"><Button variant="outline" onClick={() => setShown((n) => n + 100)}>{t(`Show more (${rows.length - shown} left)`, `Afficher plus (${rows.length - shown} restantes)`)}</Button></div> : null}
        </>
      )}
    </>
  );
}
