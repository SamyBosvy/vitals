import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GatewayError, PaymentRequiredError, RateLimitError, streamResponse } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAIN_WS } from "./constants";
import { tpvTrend } from "./health";

/** Source tags a brief line may cite; the card links each one to the tab that holds the data. */
export const BRIEF_SOURCES = ["Score", "TPV", "Support", "Billing", "Engagement", "Renewal", "Notes", "Tasks", "Products"] as const;

const INSTRUCTIONS = `You write a short internal brief for a customer success manager at a payments company about one merchant account.
Rules:
- Language: "language" (FR = French, EN = English).
- When the language is French, write as a French payments professional would: "commerçant" (never "marchand"), "impayés" (never "rétrofacturations"), "plan d'action" (never "playbook"), "mise en route" (never "onboarding"), "remonté au niveau 2" (never "escaladé"), and format numbers the French way: decimal comma, a space before % and €, a space between thousands (2,8 · 1,5 % · 12 400 €).
- Exactly two sections. First line "What changed" (FR: "Ce qui a changé"), then 2 or 3 lines starting with "- ". Then "What to do next" (FR: "À faire"), then 2 or 3 lines starting with "- ".
- Each line is one plain sentence under 25 words and ends with one source tag in square brackets, chosen from: ${BRIEF_SOURCES.join(", ")}.
- Use only the facts in the JSON. Never invent numbers, names, dates or events. If little changed, say so.
- Next steps are concrete actions for the CSM this week, not advice to the merchant.
- Plain text only, no other headings or formatting.`;

export const accountBrief = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ accountId: z.string().uuid(), language: z.enum(["FR", "EN"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: member, error: memberError } = await db.rpc("is_member", { _user_id: context.userId });
    if (memberError || member !== true) return { text: null, error: "forbidden" as const };
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    // Facts come from the database (under the user's own access rules), never from the browser.
    const [acc, prods, sig, tpv, scores, acts, tasks, alerts] = await Promise.all([
      db.from("accounts").select("name, sector, country, plan, stage, renewal_date, annual_revenue, notes").eq("id", data.accountId).eq("workspace_id", MAIN_WS).maybeSingle(),
      db.from("account_products").select("product, active_30d").eq("account_id", data.accountId),
      db.from("signals").select("*").eq("account_id", data.accountId).maybeSingle(),
      db.from("tpv_monthly").select("month, tpv").eq("account_id", data.accountId).order("month"),
      db.from("score_history").select("day, score").eq("account_id", data.accountId).gte("day", since).order("day"),
      db.from("activities").select("type, occurred_on, summary, outcome").eq("account_id", data.accountId).gte("occurred_on", since).order("occurred_on", { ascending: false }).limit(8),
      db.from("tasks").select("title, due_date, done_at").eq("account_id", data.accountId).is("done_at", null).order("due_date").limit(6),
      db.from("alert_states").select("type, status, note, updated_at").eq("account_id", data.accountId),
    ]);
    if (acc.error || !acc.data) return { text: null, error: "not_found" as const };
    const series = (tpv.data ?? []).map((r) => Number(r.tpv));
    const trend = tpvTrend(series);
    const sc = scores.data ?? [];
    const facts = {
      language: data.language,
      today: new Date().toISOString().slice(0, 10),
      merchant: { name: acc.data.name, sector: acc.data.sector, country: acc.data.country, plan: acc.data.plan, stage: acc.data.stage },
      health_score_now: sc[sc.length - 1]?.score ?? null,
      health_score_30_days_ago: sc[0]?.score ?? null,
      renewal_date: acc.data.renewal_date,
      latest_monthly_tpv_eur: series[series.length - 1] ?? null,
      tpv_trend_3_months_pct: trend === null ? null : Math.round(trend),
      products: (prods.data ?? []).map((p) => ({ product: p.product, used_in_last_30_days: p.active_30d })),
      signals: sig.data
        ? { csat: sig.data.csat, complaints_30d: sig.data.complaints, tickets_opened_30d: sig.data.tickets_opened, tickets_escalated_30d: sig.data.tickets_escalated, billing_status: sig.data.billing_status, chargeback_rate_pct: sig.data.chargeback_rate, last_login: sig.data.last_login, last_contact: sig.data.last_contact, main_contact_left: sig.data.main_contact_left }
        : null,
      pinned_summary: acc.data.notes || null,
      activities_last_30_days: acts.data ?? [],
      open_tasks: tasks.data ?? [],
      alert_states: alerts.data ?? [],
    };
    try {
      const stream = await streamResponse({ model: "openai/gpt-6-astra", instructions: INSTRUCTIONS, input: JSON.stringify(facts) });
      let text = "";
      for await (const event of stream) if (event.type === "response.output_text.delta") text += event.delta;
      text = text.trim();
      return text ? { text, error: null } : { text: null, error: "failed" as const };
    } catch (e) {
      if (e instanceof PaymentRequiredError) return { text: null, error: "credits" as const };
      if (e instanceof RateLimitError) return { text: null, error: "busy" as const };
      if (e instanceof GatewayError) console.error("brief failed", e.code, e.httpStatus);
      else console.error("brief failed", e);
      return { text: null, error: "failed" as const };
    }
  });
