// Calendar: tasks, renewals and value reviews as dated events, plus an .ics export. Pure.

export type CalEvent = { id: string; date: string; kind: "task" | "renewal" | "goal"; title: string; accountId: string; account: string; ownerId: string | null; late: boolean };

/** The 6×7 grid of ISO dates (Monday first) that shows the month containing `month` (YYYY-MM). */
export function monthGrid(month: string): string[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(first.getTime() - offset * 86_400_000);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Folds lines at 75 octets as RFC 5545 asks, counting accents and symbols by their real size and never splitting one. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) { out += "\r\n "; size = 1; }
    out += ch;
    size += n;
  }
  return out;
}

/** An iCalendar file of all-day events (one per event), importable into Google Calendar or Outlook. */
export function toIcs(events: CalEvent[], stamp: string, calName = "Vitals"): string {
  const dt = (d: string) => d.replace(/-/g, "");
  const next = (d: string) => new Date(new Date(d + "T00:00:00Z").getTime() + 86_400_000).toISOString().slice(0, 10);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vitals//Customer success//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(calName)}`];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.kind}-${e.id}@vitals`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dt(e.date)}`,
      `DTEND;VALUE=DATE:${dt(next(e.date))}`,
      fold(`SUMMARY:${esc(`${e.title} · ${e.account}`)}`),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
