// Stored text can carry a French version in a sibling "*_fr" column (the demo content does).
// These helpers swap it in for display when the interface is in French; English stays untouched.
type Lang = "en" | "fr";

const PAIRS: Record<string, string> = { summary: "summary_fr", outcome: "outcome_fr", notes: "notes_fr", note: "note_fr" };

function swap<T>(row: T): T {
  if (typeof row !== "object" || row === null) return row;
  const r = row as Record<string, unknown>;
  let out: Record<string, unknown> | null = null;
  for (const [k, kf] of Object.entries(PAIRS)) {
    const v = r[kf];
    if (typeof v === "string" && v !== "") {
      out ??= { ...r };
      out[k] = v;
    }
  }
  return (out ?? row) as T;
}

/** Every list in the object gets its rows' French text swapped in; the same row always maps to the same copy. */
export function localize<T extends object>(data: T, lang: Lang): T {
  if (lang !== "fr") return data;
  const seen = new Map<unknown, unknown>();
  const one = (row: unknown) => {
    if (!seen.has(row)) seen.set(row, swap(row));
    return seen.get(row);
  };
  const out: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  for (const [k, v] of Object.entries(out)) if (Array.isArray(v)) out[k] = v.map(one);
  return out as T;
}
