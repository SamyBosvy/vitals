import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAIN_WS } from "./constants";

/** A CSM or the CS Lead gets the survey link for an account they can edit (real workspace only). */
export const surveyLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ accountId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: ok, error } = await context.supabase.rpc("can_edit_account", { _account_id: data.accountId });
    if (error || ok !== true) return { token: null };
    const { data: acc } = await context.supabase.from("accounts").select("workspace_id").eq("id", data.accountId).maybeSingle();
    if (acc?.workspace_id !== MAIN_WS) return { token: null };
    const { surveyToken } = await import("./survey.server");
    return { token: await surveyToken(data.accountId) };
  });

/** What the merchant sees on the survey page: the merchant name only, after checking the token. */
export const surveyInfo = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ accountId: z.string().uuid(), token: z.string().min(10).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const { validToken } = await import("./survey.server");
    if (!(await validToken(data.accountId, data.token))) return { name: null, language: "EN" };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: acc } = await db.from("accounts").select("name, language, workspace_id").eq("id", data.accountId).maybeSingle();
    return acc && acc.workspace_id === MAIN_WS ? { name: acc.name, language: acc.language } : { name: null, language: "EN" };
  });

/** Records the answer: CSAT (1–5) and NPS (0–10) into the account's signals, the comment as a note. */
export const submitSurvey = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ accountId: z.string().uuid(), token: z.string().min(10).max(64), csat: z.number().int().min(1).max(5), nps: z.number().int().min(0).max(10), comment: z.string().max(1000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { validToken } = await import("./survey.server");
    if (!(await validToken(data.accountId, data.token))) return { ok: false };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: acc } = await db.from("accounts").select("workspace_id").eq("id", data.accountId).maybeSingle();
    if (acc?.workspace_id !== MAIN_WS) return { ok: false };
    const today = new Date().toISOString().slice(0, 10);
    // NPS is stored as the classic score for a single answer: promoter +100, passive 0, detractor −100.
    const nps = data.nps >= 9 ? 100 : data.nps <= 6 ? -100 : 0;
    const { error } = await db.from("signals").upsert({ account_id: data.accountId, workspace_id: MAIN_WS, csat: data.csat, nps, as_of: today }, { onConflict: "account_id" });
    if (error) return { ok: false };
    const comment = data.comment.trim();
    await db.from("activities").insert({
      workspace_id: MAIN_WS, account_id: data.accountId, type: "note", occurred_on: today, author_id: null,
      summary: `Survey: CSAT ${data.csat}/5, likely to recommend ${data.nps}/10.${comment ? ` "${comment}"` : ""}`,
    });
    return { ok: true };
  });
