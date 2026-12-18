import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GatewayError, PaymentRequiredError, RateLimitError, streamResponse } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAIN_WS, SITUATIONS } from "./constants";
import { tpvTrend } from "./health";
import { computeValue, periodOf } from "./value";

const INSTRUCTIONS = `You draft one short outreach email from a customer success manager at a payments company to a merchant.
Rules:
- Write in the language given in "language" (FR = French, EN = English).
- When the language is French, write as a French payments professional would: "commerçant" (never "marchand"), "impayés" (never "rétrofacturations"), "plan d'action" (never "playbook"), "mise en route" (never "onboarding"), "remonté au niveau 2" (never "escaladé"), and format numbers the French way: decimal comma, a space before % and €, a space between thousands (2,8 · 1,5 % · 12 400 €).
- Under 150 words. Warm, professional, calm. Plain text only. First line is "Subject: ...", then a blank line, then the email body.
- Use only the facts in the JSON. Never invent numbers, discounts, prices, dates or promises.
- If something you need is missing (for example a name or a meeting time), write a placeholder in [brackets].
- Match the situation: check_in, at_risk (offer help, no blame), renewal, expansion (suggest the named next step using the account's own figures), or win_back (a former merchant: thank them, acknowledge the reason they left in "win_back" without arguing, use "reason_for_outreach" for what may have changed, ask for a short call; no discounts, offers or claims that something changed unless the facts say so).
- For renewal and expansion you may cite "value_review_last_12_months" (payments processed, growth, goals met, products added). Cite only what is there.
- Sign with the sender name if present, otherwise [Your name].`;

export const draftOutreach = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        accountId: z.string().uuid(),
        situation: z.enum(SITUATIONS),
        language: z.enum(["FR", "EN"]),
        reason: z.string().max(300).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: member, error: memberError } = await db.rpc("is_member", { _user_id: context.userId });
    if (memberError || member !== true) return { text: null, error: "forbidden" as const };
    // Facts come from the database, not from the browser, so a draft can only cite real account data.
    const [acc, prods, sig, tpv, contacts, me, goals] = await Promise.all([
      db.from("accounts").select("*").eq("id", data.accountId).eq("workspace_id", MAIN_WS).maybeSingle(),
      db.from("account_products").select("product, activated_on, active_30d, monthly_tpv").eq("account_id", data.accountId),
      db.from("signals").select("*").eq("account_id", data.accountId).maybeSingle(),
      db.from("tpv_monthly").select("month, tpv").eq("account_id", data.accountId).order("month"),
      db.from("contacts").select("name, role, is_owner, is_decision_maker").eq("account_id", data.accountId),
      db.from("members").select("full_name").eq("id", context.userId).maybeSingle(),
      db.from("success_goals").select("goal, status").eq("account_id", data.accountId),
    ]);
    if (acc.error || !acc.data) return { text: null, error: "not_found" as const };
    const a = acc.data;
    const series = (tpv.data ?? []).map((r) => Number(r.tpv));
    const trend = tpvTrend(series);
    const today = new Date().toISOString().slice(0, 10);
    const review = computeValue({
      period: periodOf("12m", today, a.contract_start),
      tpv: (tpv.data ?? []).map((r) => ({ month: r.month, tpv: Number(r.tpv) })),
      products: (prods.data ?? []).map((p) => ({ product: p.product, activated_on: p.activated_on, monthly_tpv: Number(p.monthly_tpv) })),
      history: [],
      goals: goals.data ?? [],
    });
    const contact = (contacts.data ?? []).find((c) => c.is_decision_maker) ?? (contacts.data ?? [])[0];
    const facts = {
      language: data.language,
      situation: data.situation,
      reason_for_outreach: data.reason ?? null,
      sender_name: me.data?.full_name ?? null,
      merchant: { name: a.name, sector: a.sector, country: a.country, plan: a.plan },
      contact: contact ? { name: contact.name, role: contact.role } : null,
      products_held: (prods.data ?? []).map((p) => ({
        product: p.product,
        active_since: p.activated_on,
        used_in_last_30_days: p.active_30d,
        monthly_tpv_eur: Number(p.monthly_tpv),
      })),
      products_not_held: ["card_reader", "online_checkout", "invoicing"].filter(
        (p) => !(prods.data ?? []).some((x) => x.product === p),
      ),
      latest_monthly_tpv_eur: series[series.length - 1] ?? null,
      tpv_trend_3_months_pct: trend === null ? null : Math.round(trend),
      renewal_date: a.renewal_date,
      last_contact_date: sig.data?.last_contact ?? null,
      open_support_tickets_30d: sig.data?.tickets_opened ?? null,
      complaints_30d: sig.data?.complaints ?? null,
      billing_status: sig.data?.billing_status ?? null,
      win_back:
        data.situation === "win_back"
          ? { churned_on: a.churned_on, churn_reason: a.churn_reason, annual_revenue_before_leaving_eur: Number(a.annual_revenue) }
          : null,
      value_review_last_12_months:
        data.situation === "renewal" || data.situation === "expansion"
          ? {
              payments_processed_eur: review.tpv,
              growth_vs_previous_12_months_pct: review.growthPct === null ? null : Math.round(review.growthPct),
              goals_met: (goals.data ?? []).filter((g) => g.status === "Met").map((g) => g.goal),
              products_added: review.adopted.map((p) => p.product),
            }
          : null,
    };
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        instructions: INSTRUCTIONS,
        input: JSON.stringify(facts),
      });
      let text = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
      }
      text = text.trim();
      if (!text) return { text: null, error: "failed" as const };
      return { text, error: null };
    } catch (e) {
      if (e instanceof PaymentRequiredError) return { text: null, error: "credits" as const };
      if (e instanceof RateLimitError) return { text: null, error: "busy" as const };
      if (e instanceof GatewayError) console.error("draft failed", e.code, e.httpStatus);
      else console.error("draft failed", e);
      return { text: null, error: "failed" as const };
    }
  });
