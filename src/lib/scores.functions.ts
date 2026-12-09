import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { snapshotScores } from "./scores.server";

/** Members can refresh today's stored scores after changing signals; the daily job does the same. */
export const refreshScores = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("is_member", { _user_id: context.userId });
    if (error || data !== true) return { ok: false, count: 0 };
    try {
      return { ok: true, count: await snapshotScores() };
    } catch (e) {
      console.error("refreshScores failed", e);
      return { ok: false, count: 0 };
    }
  });
