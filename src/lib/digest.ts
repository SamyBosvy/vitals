// Weekly digest for one CSM: red accounts, renewals inside 90 days, overdue tasks. Pure.

export type DigestAccount = { id: string; name: string; owner_id: string | null; band: "green" | "amber" | "red" | null; score: number | null; renewalInDays: number | null; annual_revenue: number };
export type DigestTask = { title: string; title_fr?: string | null; due_date: string; owner_id: string | null; done_at: string | null; account: string };
export type Digest = { red: DigestAccount[]; renewals: DigestAccount[]; overdue: DigestTask[]; empty: boolean };

/** `owner` null means the whole workspace (the CS Lead's copy). */
export function digestFor(accounts: DigestAccount[], tasks: DigestTask[], owner: string | null, today: string): Digest {
  const mine = accounts.filter((a) => a.band !== null && (!owner || a.owner_id === owner));
  const red = mine.filter((a) => a.band === "red").sort((a, b) => b.annual_revenue - a.annual_revenue).slice(0, 10);
  const renewals = mine
    .filter((a) => a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90 && a.band !== "green")
    .sort((a, b) => (a.renewalInDays ?? 0) - (b.renewalInDays ?? 0))
    .slice(0, 10);
  const overdue = tasks.filter((k) => !k.done_at && k.due_date < today && (!owner || k.owner_id === owner)).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 10);
  return { red, renewals, overdue, empty: !red.length && !renewals.length && !overdue.length };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Email body (HTML and text) for a digest, in English or French. */
export function digestEmail(d: Digest, name: string, lang: "en" | "fr", appUrl: string): { subject: string; html: string; text: string } {
  const fr = lang === "fr";
  const T = (en: string, f: string) => (fr ? f : en);
  const eurF = new Intl.NumberFormat(fr ? "fr-FR" : "en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const eur = (n: number) => eurF.format(Math.round(n));
  const sections: [string, string[]][] = [
    [T("Red accounts", "Comptes rouges"), d.red.map((a) => `${a.name} · ${a.score ?? "–"} · ${eur(a.annual_revenue)}`)],
    [T("At-risk renewals in the next 90 days", "Renouvellements à risque sous 90 jours"), d.renewals.map((a) => `${a.name} · ${T(`in ${a.renewalInDays} days`, `dans ${a.renewalInDays} jours`)} · ${eur(a.annual_revenue)}`)],
    [T("Overdue tasks", "Tâches en retard"), d.overdue.map((k) => `${k.title} · ${k.account} · ${k.due_date}`)],
  ];
  const subject = d.empty ? T("Vitals: a quiet week ahead", "Vitals : une semaine calme") : T(`Vitals: ${d.red.length} red, ${d.renewals.length} at-risk renewals, ${d.overdue.length} overdue`, `Vitals : ${d.red.length} compte${d.red.length > 1 ? "s" : ""} rouge${d.red.length > 1 ? "s" : ""}, ${d.renewals.length} renouvellement${d.renewals.length > 1 ? "s" : ""} à risque, ${d.overdue.length} tâche${d.overdue.length > 1 ? "s" : ""} en retard`);
  const hello = T(`Good morning ${name},`, `Bonjour ${name},`);
  const body = sections.filter(([, l]) => l.length);
  const html = `<div style="font-family:Arial,sans-serif;color:#0F172A;max-width:560px;margin:0 auto;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">Vitals</h1><p style="font-size:15px">${esc(hello)}</p>
${d.empty ? `<p style="font-size:15px">${esc(T("Nothing needs you urgently this week.", "Rien d'urgent cette semaine."))}</p>` : body.map(([h, l]) => `<h2 style="font-size:15px;margin:20px 0 6px">${esc(h)}</h2><ul style="padding-left:18px;margin:0">${l.map((x) => `<li style="font-size:14px;line-height:1.6">${esc(x)}</li>`).join("")}</ul>`).join("")}
<p style="margin:24px 0"><a href="${esc(appUrl)}" style="background:#047857;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold;display:inline-block">${esc(T("Open Today", "Ouvrir Aujourd'hui"))}</a></p></div>`;
  const text = [hello, "", ...(d.empty ? [T("Nothing needs you urgently this week.", "Rien d'urgent cette semaine.")] : body.flatMap(([h, l]) => [h, ...l.map((x) => `- ${x}`), ""])), appUrl].join("\n");
  return { subject, html, text };
}
