import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useT } from "@/lib/i18n";
import { rulesJson, type Targets } from "@/lib/targets";
import { useWorkspace } from "@/lib/workspace";
import { Field } from "./fields";

/** Settings card where the CS Lead sets GRR, NRR and red-share targets. */
export function TargetsSection() {
  const t = useT();
  const ws = useWorkspace();
  const { p } = ws;
  const [v, setV] = useState({ grr: String(p.targets.grr), nrr: String(p.targets.nrr), redShare: String(p.targets.redShare) });
  const nums: Targets = { grr: Number(v.grr), nrr: Number(v.nrr), redShare: Number(v.redShare) };
  const filled = Object.values(v).every((x) => x.trim() !== ""); // an emptied field is not a target of 0
  const valid = filled && Object.values(nums).every((n) => Number.isFinite(n) && n >= 0 && n <= 200);
  const save = async () => {
    if (ws.isDemo) return void ws.guard();
    if (!ws.isLead) return void toast.info(t("Only the CS Lead can change this.", "Seul le responsable CS peut modifier ceci."));
    if (!valid) return;
    await ws.save(supabase.from("settings").update({ expansion_rules: rulesJson(p, { targets: nums }) as unknown as NonNullable<Json> }).eq("workspace_id", ws.wsId), t("Targets saved.", "Objectifs enregistrés."));
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("GRR at least (%)", "GRR au moins (%)")}><Input type="number" min={0} max={200} value={v.grr} onChange={(e) => setV({ ...v, grr: e.target.value })} /></Field>
        <Field label={t("NRR at least (%)", "NRR au moins (%)")}><Input type="number" min={0} max={200} value={v.nrr} onChange={(e) => setV({ ...v, nrr: e.target.value })} /></Field>
        <Field label={t("Red accounts at most (%)", "Comptes rouges au plus (%)")}><Input type="number" min={0} max={100} value={v.redShare} onChange={(e) => setV({ ...v, redShare: e.target.value })} /></Field>
      </div>
      <Button onClick={save} disabled={!valid}>{t("Save targets", "Enregistrer les objectifs")}</Button>
    </div>
  );
}
