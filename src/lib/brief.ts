// Account brief: parsing the AI text into lines with a source tag. Pure.
export type BriefLine = { text: string; source: string | null };
export type Brief = { changed: BriefLine[]; next: BriefLine[] };

const TAG = /\s*\[([A-Za-zÀ-ÿ ]+)\]\s*$/;
export function parseBrief(text: string): Brief {
  const out: Brief = { changed: [], next: [] };
  let section: keyof Brief = "changed";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^(what to do next|à faire)/i.test(line)) { section = "next"; continue; }
    if (/^(what changed|ce qui a changé)/i.test(line)) { section = "changed"; continue; }
    if (!line.startsWith("-")) continue;
    const body = line.replace(/^-\s*/, "");
    const m = body.match(TAG);
    out[section].push({ text: m ? body.slice(0, m.index).trim() : body, source: m?.[1]?.trim() ?? null });
  }
  return out;
}
