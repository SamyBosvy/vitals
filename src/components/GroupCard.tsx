import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Store } from "lucide-react";
import type { AccountView } from "@/lib/derive";
import { groupOf } from "@/lib/groups";
import { useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { HealthBadge } from "./bits";

export const toGroupAccounts = (list: AccountView[]) =>
  list.map((a) => ({ id: a.id, name: a.name, parent_id: a.parent_id, annual_revenue: Number(a.annual_revenue), latestTpv: a.latestTpv, score: a.health?.score ?? null, band: a.health?.band ?? null, stage: a.stage }));

/** Account page: the merchant's group (all locations) with roll-up figures, when it belongs to one. */
export function GroupCard({ account }: { account: AccountView }) {
  const t = useT();
  const f = useFormat();
  const { mode, p } = useWorkspace();
  const g = useMemo(() => groupOf(account.id, toGroupAccounts(p.accounts)), [account.id, p.accounts]);
  if (!g) return null;
  return (
    <section aria-labelledby="group-h" className="mb-5 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="group-h" className="flex items-center gap-2 text-sm font-semibold"><Store className="h-4 w-4" aria-hidden="true" />{t(`${g.parent.name} group · ${g.members.length} locations`, `Groupe ${g.parent.name} · ${g.members.length} sites`)}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          {t(`Together: ${f.eur(g.revenue)} a year · TPV ${f.eur(g.tpv)} last month · average score ${g.avgScore ?? "–"}${g.red ? ` · ${g.red} red` : ""}`, `Ensemble : ${f.eur(g.revenue)} par an · TPV ${f.eur(g.tpv)} le mois dernier · score moyen ${g.avgScore ?? "–"}${g.red ? ` · ${g.red} rouges` : ""}`)}
        </span>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {g.members.map((m) => (
          <li key={m.id}>
            <Link to="/$mode/accounts/$id" params={{ mode, id: m.id }} className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent/40 ${m.id === account.id ? "ring-2 ring-primary/40" : ""}`}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{m.name}</span>
                <span className="block text-xs text-muted-foreground">{m.id === g.parent.id ? t("Group account", "Compte de groupe") : t("Location", "Site")} · {f.eur(m.latestTpv)}</span>
              </span>
              {m.score !== null && m.band ? <HealthBadge score={m.score} band={m.band} /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
