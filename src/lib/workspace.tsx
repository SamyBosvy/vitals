import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { AppRole } from "./access-rules";
import { wsOf, type Mode, type Shift } from "./data";
import type { Portfolio } from "./derive";
import { useLang, useT } from "./i18n";
import { localize } from "./localize";

type WriteResult = { error: { message: string } | null };
export type Workspace = {
  mode: Mode;
  wsId: string;
  isDemo: boolean;
  role: AppRole | null;
  userId: string | null;
  isLead: boolean;
  p: Portfolio & { shift: Shift };
  canEdit: (account: { owner_id: string | null }) => boolean;
  /** False (with a toast) when this person may not change data here. */
  guard: (account?: { owner_id: string | null }) => boolean;
  /** Runs writes, shows a failure toast on any error, refreshes data on success. */
  save: (ops: PromiseLike<WriteResult> | PromiseLike<WriteResult>[], okMessage?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
};

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider(props: {
  mode: Mode;
  role: AppRole | null;
  userId: string | null;
  portfolio: Portfolio & { shift: Shift };
  children: ReactNode;
}) {
  const t = useT();
  const { lang } = useLang();
  const qc = useQueryClient();
  const { mode, role, userId } = props;
  // Stored text with a French version (the demo content) is shown in French when the interface is.
  const portfolio = useMemo(() => localize(props.portfolio, lang), [props.portfolio, lang]);
  const isDemo = mode === "demo";
  const isLead = !isDemo && role === "owner";

  const canEdit = useCallback(
    (a: { owner_id: string | null }) => !isDemo && (role === "owner" || (role === "csm" && a.owner_id === userId)),
    [isDemo, role, userId],
  );
  const guard = useCallback(
    (a?: { owner_id: string | null }) => {
      if (isDemo) {
        toast.info(t("The demo is read-only. Ask for an invite to use Vitals.", "La démo est en lecture seule. Demandez une invitation pour utiliser Vitals."));
        return false;
      }
      if (role !== "owner" && role !== "csm") {
        toast.info(t("You have view-only access.", "Votre accès est en lecture seule."));
        return false;
      }
      if (a && !canEdit(a)) {
        toast.info(t("Only the account owner or the CS Lead can change this account.", "Seul le responsable du compte ou le responsable CS peut modifier ce compte."));
        return false;
      }
      return true;
    },
    [isDemo, role, canEdit, t],
  );
  const refresh = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["portfolio", mode] }),
      qc.invalidateQueries({ queryKey: ["account-detail", mode] }),
    ]);
  }, [qc, mode]);
  const save = useCallback(
    async (ops: PromiseLike<WriteResult> | PromiseLike<WriteResult>[], okMessage?: string) => {
      try {
        const results = await Promise.all(Array.isArray(ops) ? ops : [ops]);
        const failed = results.find((r) => r.error);
        if (failed?.error) {
          toast.error(t("That change could not be saved.", "Cette modification n'a pas pu être enregistrée."), { description: failed.error.message });
          await refresh();
          return false;
        }
      } catch {
        toast.error(t("That change could not be saved.", "Cette modification n'a pas pu être enregistrée."));
        return false;
      }
      await refresh();
      if (okMessage) toast.success(okMessage);
      return true;
    },
    [refresh, t],
  );

  const value = useMemo<Workspace>(
    () => ({ mode, wsId: wsOf(mode), isDemo, role, userId, isLead, p: portfolio, canEdit, guard, save, refresh }),
    [mode, isDemo, role, userId, isLead, portfolio, canEdit, guard, save, refresh],
  );
  return <WorkspaceContext.Provider value={value}>{props.children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): Workspace {
  const ws = useContext(WorkspaceContext);
  if (!ws) throw new Error("useWorkspace must be used inside a workspace route");
  return ws;
}
