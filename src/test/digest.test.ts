import { describe, expect, it } from "vitest";
import { digestEmail, digestFor } from "@/lib/digest";

const a = (id: string, o: Partial<Parameters<typeof digestFor>[0][number]> = {}) => ({ id, name: id.toUpperCase(), owner_id: "me", band: "green" as const, score: 80, renewalInDays: 200, annual_revenue: 1000, ...o });

describe("weekly digest", () => {
  it("picks red accounts, at-risk renewals and overdue tasks for one owner", () => {
    const d = digestFor(
      [a("r", { band: "red", score: 30 }), a("n", { band: "amber", renewalInDays: 40 }), a("g", { renewalInDays: 20 }), a("other", { band: "red", owner_id: "x" })],
      [{ title: "Call", due_date: "2026-12-10", owner_id: "me", done_at: null, account: "R" }, { title: "Later", due_date: "2026-12-20", owner_id: "me", done_at: null, account: "R" }],
      "me",
      "2026-12-16",
    );
    expect(d.red.map((x) => x.id)).toEqual(["r"]);
    expect(d.renewals.map((x) => x.id)).toEqual(["n"]);
    expect(d.overdue.map((x) => x.title)).toEqual(["Call"]);
    const mail = digestEmail(d, "Sanne", "en", "https://example.test/app/today");
    expect(mail.subject).toBe("Vitals: 1 red, 1 at-risk renewals, 1 overdue");
    expect(mail.text).toContain("- R · 30 · €1,000");
  });
  it("says so when the week is quiet", () => {
    const d = digestFor([a("g")], [], "me", "2026-12-16");
    expect(d.empty).toBe(true);
    expect(digestEmail(d, "Liam", "fr", "u").subject).toBe("Vitals : une semaine calme");
  });
});

import { sendsDigest } from "@/lib/scores.server";
describe("when the digest is sent", () => {
  it("only on Mondays, and only from the scheduled job", () => {
    expect(sendsDigest("2026-12-21", true)).toBe(true); // Monday
    expect(sendsDigest("2026-12-21", false)).toBe(false); // a member saving signals on a Monday
    expect(sendsDigest("2026-12-22", true)).toBe(false); // Tuesday
  });
});
