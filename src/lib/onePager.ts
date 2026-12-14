// Internal account one-pager (for the team, not the merchant): a printable A4 page built from
// already-formatted text. Pure, so it can be tested; the page opens it in a new window and prints.
export type OnePagerModel = {
  lang: "en" | "fr";
  title: string;
  internal: string;
  subtitle: string;
  facts: [string, string][];
  score: { value: string; band: "green" | "amber" | "red" | null; label: string };
  sections: { heading: string; rows: [string, string, ("bad" | "watch" | "good" | "")?][]; empty: string }[];
  tpv: { label: string; value: number; text: string }[];
  tpvHeading: string;
  footer: string;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BAND: Record<string, string> = { green: "#059669", amber: "#D97706", red: "#DC2626" };

export function onePagerHtml(m: OnePagerModel): string {
  const max = Math.max(1, ...m.tpv.map((x) => x.value));
  const bars = m.tpv.map((x) => `<div class="bar"><div class="fill" style="height:${Math.round((x.value / max) * 100)}%"></div><div class="v">${esc(x.text)}</div><div class="m">${esc(x.label)}</div></div>`).join("");
  const section = (s: OnePagerModel["sections"][number]) =>
    `<h2>${esc(s.heading)}</h2>${s.rows.length ? `<table>${s.rows.map(([k, v, tone]) => `<tr${tone ? ` class="${tone}"` : ""}><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>` : `<p class="muted">${esc(s.empty)}</p>`}`;
  return `<!doctype html><html lang="${m.lang}"><head><meta charset="utf-8"><title>${esc(m.title)}</title>
<style>@page{size:A4;margin:14mm}body{font-family:"IBM Plex Sans",Arial,sans-serif;color:#0F172A;font-size:11px;margin:0}
.tag{display:inline-block;background:#0F172A;color:#fff;font-size:9px;font-weight:700;letter-spacing:.08em;padding:2px 6px;border-radius:3px;text-transform:uppercase}
h1{font-size:20px;margin:6px 0 2px}.sub{color:#475569;margin:0 0 10px}
.top{display:flex;gap:16px;align-items:flex-start}.score{min-width:110px;text-align:center;border:2px solid ${BAND[m.score.band ?? ""] ?? "#94A3B8"};border-radius:8px;padding:8px}
.score b{display:block;font-size:28px;color:${BAND[m.score.band ?? ""] ?? "#475569"}}.facts{flex:1}
h2{font-size:11px;margin:14px 0 4px;text-transform:uppercase;letter-spacing:.05em;color:#047857;break-after:avoid}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:4px 6px;border-bottom:1px solid #E2E8F0;vertical-align:top}th{width:34%;font-weight:600}
tr.bad td{color:#B91C1C;font-weight:600}tr.watch td{color:#B45309}.muted{color:#64748B}
.bars{display:flex;gap:4px;align-items:flex-end;height:90px;margin-top:4px}.bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%;text-align:center}
.fill{background:#10B981;border-radius:2px 2px 0 0;min-height:1px}.v{font-size:8px;color:#334155}.m{font-size:8px;color:#64748B}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}.foot{margin-top:16px;color:#64748B;font-size:9px}</style></head><body>
<span class="tag">${esc(m.internal)}</span><h1>${esc(m.title)}</h1><p class="sub">${esc(m.subtitle)}</p>
<div class="top"><div class="score"><b>${esc(m.score.value)}</b>${esc(m.score.label)}</div><div class="facts"><table>${m.facts.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table></div></div>
${m.tpv.length ? `<h2>${esc(m.tpvHeading)}</h2><div class="bars">${bars}</div>` : ""}
<div class="cols"><div>${m.sections.slice(0, 2).map(section).join("")}</div><div>${m.sections.slice(2).map(section).join("")}</div></div>
<p class="foot">${esc(m.footer)}</p>
<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script></body></html>`;
}
