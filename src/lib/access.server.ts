// Server-only: sends the invite email through Resend (connector gateway). Never imported by components.
const GATEWAY_URL = "https://connector-gateway.lovable.dev/resend";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendInviteEmail(input: {
  to: string;
  link: string;
  lang: "en" | "fr";
  role: "csm" | "viewer";
}): Promise<{ sent: boolean; error?: string }> {
  const fr = input.lang === "fr";
  const roleName = input.role === "viewer" ? (fr ? "lecteur" : "viewer") : "CSM";
  const subject = fr ? "Votre invitation à Vitals" : "Your invitation to Vitals";
  const intro = fr
    ? `Vous êtes invité(e) à rejoindre Vitals en tant que ${roleName}. Créez votre compte avec cette adresse e-mail :`
    : `You have been invited to join Vitals as a ${roleName}. Set up your account with this email address:`;
  const cta = fr ? "Créer mon compte" : "Set up my account";
  const foot = fr
    ? "Si vous n'attendiez pas cette invitation, ignorez cet e-mail."
    : "If you were not expecting this invitation, you can ignore this email.";
  const html = `<div style="font-family:Arial,sans-serif;color:#0F172A;max-width:480px;margin:0 auto;padding:24px">
<h1 style="font-size:20px;margin:0 0 16px">Vitals</h1>
<p style="font-size:15px;line-height:1.5">${esc(intro)}</p>
<p style="margin:24px 0"><a href="${esc(input.link)}" style="background:#047857;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;display:inline-block">${esc(cta)}</a></p>
<p style="font-size:13px;line-height:1.5;color:#475569">${esc(input.link)}</p>
<p style="font-size:13px;line-height:1.5;color:#475569">${esc(foot)}</p></div>`;
  return sendEmail({ to: input.to, subject, html, text: `${intro}\n${input.link}\n\n${foot}` });
}

/** Sends one email through Resend (connector gateway). Never throws; returns whether it was accepted. */
export async function sendEmail(input: { to: string; subject: string; html: string; text: string }): Promise<{ sent: boolean; error?: string }> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const resendKey = process.env["RESEND_API_KEY"];
  if (!lovableKey || !resendKey) return { sent: false, error: "Email sending is not set up yet." };
  const from = process.env["INVITE_FROM_EMAIL"] || "Vitals <onboarding@resend.dev>";
  try {
    const res = await fetch(`${GATEWAY_URL}/emails`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": resendKey,
      },
      body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`Resend request failed [${res.status}]: ${body}`);
      return { sent: false, error: `Resend [${res.status}]: ${body.slice(0, 300)}` };
    }
    return { sent: true };
  } catch (e) {
    console.error("Resend request failed", e);
    return { sent: false, error: "The email service could not be reached." };
  }
}
