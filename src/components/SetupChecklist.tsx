import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

const KEY = "vitals-setup-hidden";

/**
 * First-run checklist for the real workspace, shown on Today to the CS Lead until every step is done
 * (or it is hidden). Each step is read from the data, never ticked by hand.
 */
export function SetupChecklist() {
  const t = useT();
  const ws = useWorkspace();
  const { p, mode } = ws;
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem(KEY) === "1"); } catch { setHidden(false); } }, []);
  const show = !ws.isDemo && ws.isLead && !hidden;
  const contacts = useQuery({
    queryKey: ["setup-contacts", mode],
    enabled: show,
    queryFn: async () => {
      const { count, error } = await supabase.from("contacts").select("id", { count: "exact", head: true }).eq("workspace_id", ws.wsId);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
  if (!show) return null;
  const steps = [
    { done: p.accounts.length > 0, label: t("Import your merchant accounts", "Importer vos comptes commerçants"), to: "/$mode/settings" as const },
    { done: p.products.length > 0, label: t("Import the products each merchant holds", "Importer les produits de chaque commerçant"), to: "/$mode/settings" as const },
    { done: (contacts.data ?? 0) > 0, label: t("Import contacts", "Importer les contacts"), to: "/$mode/settings" as const },
    { done: p.signals.length > 0 && p.tpv.length > 0, label: t("Import monthly TPV and signals", "Importer le TPV mensuel et les signaux"), to: "/$mode/settings" as const },
    { done: p.members.length > 1, label: t("Invite a CSM", "Inviter un CSM"), to: "/$mode/access" as const },
    { done: Object.values(p.automations).some(Boolean), label: t("Switch on an automation", "Activer une automatisation"), to: "/$mode/settings" as const },
  ];
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return null;
  const hide = () => { try { localStorage.setItem(KEY, "1"); } catch { /* storage unavailable */ } setHidden(true); };
  return (
    <section aria-labelledby="setup-h" className="mb-5 rounded-lg border border-pulse/40 bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="setup-h" className="text-base font-semibold">{t("Set up your workspace", "Configurez votre espace")}</h2>
          <p className="text-sm text-muted-foreground">{t(`${n} of ${steps.length} done. Scores and alerts start as soon as accounts, TPV and signals are in.`, `${n} sur ${steps.length} terminées. Les scores et les alertes démarrent dès que les comptes, le TPV et les signaux sont importés.`)}</p>
        </div>
        <button type="button" onClick={hide} aria-label={t("Hide the checklist", "Masquer la liste")} className="tap flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"><X className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      <div className="mt-3 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-pulse transition-[width]" style={{ width: `${(n / steps.length) * 100}%` }} /></div>
      <ol className="mt-3 grid gap-1 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.label}>
            <Link to={s.to} params={{ mode }} className={`flex min-h-10 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent ${s.done ? "text-muted-foreground line-through" : "font-medium"}`}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${s.done ? "border-pulse bg-pulse text-white" : ""}`}>{s.done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}</span>
              {s.label}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
