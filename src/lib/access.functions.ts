import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { inviteOrigin, inviteRole, isOwnerEmail, normalizeEmail } from "./access-rules";
import { sendInviteEmail } from "./access.server";

const emailSchema = z.string().trim().email().max(255);

const newSetupToken = () => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");

/** Before sign-up: says whether this email may create an account. The owner is recognised only from OWNER_EMAIL. */
export const prepareSetup = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: emailSchema, token: z.string().max(128).optional() }).parse(d))
  .handler(async ({ data }) => {
    const email = normalizeEmail(data.email);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (isOwnerEmail(email, process.env["OWNER_EMAIL"])) {
      const { error } = await supabaseAdmin
        .from("allowed_emails")
        .upsert({ email, role: "owner", revoked_at: null }, { onConflict: "email" });
      if (error) {
        console.error("prepareSetup owner upsert failed", error.message);
        return { allowed: false, failed: true };
      }
      return { allowed: true, failed: false };
    }
    const { data: row, error } = await supabaseAdmin
      .from("allowed_emails")
      .select("role, revoked_at, setup_token")
      .eq("email", email)
      .maybeSingle();
    if (error) {
      console.error("prepareSetup lookup failed", error.message);
      return { allowed: false, failed: true };
    }
    if (row && row.role === "owner") {
      // An owner row for an email that is no longer OWNER_EMAIL must never grant the owner role.
      await supabaseAdmin.from("allowed_emails").update({ role: "viewer" }).eq("email", email);
    }
    // Only someone holding the private code from their invite link learns that the email is invited.
    const tokenOk = !!row && !!data.token && data.token === row.setup_token;
    return { allowed: !!row && tokenOk && !row.revoked_at, failed: false };
  });

type AuthCtx = { supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "owner" }) => PromiseLike<{ data: boolean | null; error: unknown }> }; userId: string };
async function isOwner(context: AuthCtx): Promise<boolean> {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "owner" });
  return !error && data === true;
}

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ email: emailSchema, role: z.enum(["csm", "viewer"]), lang: z.enum(["en", "fr"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!(await isOwner(context))) return { ok: false as const, error: "forbidden" };
    const email = normalizeEmail(data.email);
    if (isOwnerEmail(email, process.env["OWNER_EMAIL"])) return { ok: false as const, error: "owner" };
    const role = inviteRole(data.role);
    const token = newSetupToken();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("allowed_emails").upsert(
      {
        email,
        role,
        invited_by: context.userId,
        invited_at: new Date().toISOString(),
        revoked_at: null,
        setup_token: token,
        email_sent: false,
        email_error: null,
      },
      { onConflict: "email" },
    );
    if (error) {
      console.error("invite upsert failed", error.message);
      return { ok: false as const, error: "save" };
    }
    // Someone whose access was revoked gets their role back when re-invited.
    const { data: member } = await supabaseAdmin.from("members").select("user_id").eq("email", email).maybeSingle();
    if (member?.user_id) {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", member.user_id);
      const { error: roleError } = await supabaseAdmin.from("user_roles").insert({ user_id: member.user_id, role });
      if (roleError) return { ok: false as const, error: "save" };
    }
    const origin = inviteOrigin(getRequestHeader("origin"));
    const link = `${origin}/?setup=1&email=${encodeURIComponent(email)}&token=${token}`;
    const mail = await sendInviteEmail({ to: email, link, lang: data.lang, role });
    await supabaseAdmin
      .from("allowed_emails")
      .update({ email_sent: mail.sent, email_error: mail.error ?? null })
      .eq("email", email);
    return { ok: true as const, emailSent: mail.sent, link };
  });

export const changeRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: emailSchema, role: z.enum(["csm", "viewer"]) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await isOwner(context))) return { ok: false, error: "forbidden" };
    const email = normalizeEmail(data.email);
    if (isOwnerEmail(email, process.env["OWNER_EMAIL"])) return { ok: false, error: "owner" };
    const role = inviteRole(data.role);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("allowed_emails").update({ role }).eq("email", email);
    if (error) return { ok: false, error: "save" };
    const { data: member } = await supabaseAdmin.from("members").select("user_id").eq("email", email).maybeSingle();
    if (member?.user_id) {
      const { error: e2 } = await supabaseAdmin.from("user_roles").update({ role }).eq("user_id", member.user_id);
      if (e2) return { ok: false, error: "save" };
    }
    return { ok: true, error: null };
  });

export const revokeAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: emailSchema }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await isOwner(context))) return { ok: false, error: "forbidden" };
    const email = normalizeEmail(data.email);
    if (isOwnerEmail(email, process.env["OWNER_EMAIL"])) return { ok: false, error: "owner" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("allowed_emails")
      .update({ revoked_at: new Date().toISOString() })
      .eq("email", email);
    if (error) return { ok: false, error: "save" };
    const { data: member } = await supabaseAdmin.from("members").select("user_id").eq("email", email).maybeSingle();
    if (member?.user_id) {
      const { error: e2 } = await supabaseAdmin.from("user_roles").delete().eq("user_id", member.user_id);
      if (e2) return { ok: false, error: "save" };
    }
    return { ok: true, error: null };
  });

/** GDPR: a member removes their own sign-in and profile. Their accounts stay, without an owner. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The email comes from the sign-in record, never from the editable member row.
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const member = { email: authUser?.user?.email ? normalizeEmail(authUser.user.email) : null };
    const { error: e1 } = await supabaseAdmin.from("members").delete().eq("id", context.userId);
    if (e1) return { ok: false };
    if (member?.email && !isOwnerEmail(member.email, process.env["OWNER_EMAIL"])) {
      await supabaseAdmin.from("allowed_emails").delete().eq("email", member.email);
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) {
      console.error("deleteUser failed", error.message);
      return { ok: false };
    }
    return { ok: true };
  });
