import { describe, expect, it } from "vitest";
import { alertKey, bellItems, openAlertKeys, type BellAccount, type BellTask } from "@/lib/bell";

const acc = (id: string, owner: string, renewalInDays: number | null, alerts: [string, string][] = [], stage = "Mature", rev = 1000): BellAccount => ({ id, name: id.toUpperCase(), owner_id: owner, annual_revenue: rev, renewalInDays, stage, alerts: alerts.map(([type, state]) => ({ type, state })) });
const task = (id: string, account_id: string, due_date: string, owner_id: string, done_at: string | null = null): BellTask => ({ id, account_id, title: id, due_date, owner_id, done_at });

const accounts = [acc("a", "u1", 85, [["score_drop", "open"], ["no_contact", "snoozed"]], "Mature", 5000), acc("b", "u2", 40, [["billing_overdue", "open"]]), acc("c", "u1", 95), acc("d", "u1", 88, [["tpv_drop", "open"]], "Churned")];
const tasks = [task("t1", "a", "2026-12-10", "u1"), task("t2", "b", "2026-12-20", "u2"), task("t3", "b", "2026-12-01", "u2", "2026-12-02T00:00:00Z")];

describe("bell", () => {
  it("lists open alerts as new on a first visit, skipping churned accounts", () => {
    const r = bellItems(accounts, tasks, "2026-12-15", null, null);
    expect(r.newAlerts.map((x) => `${x.accountId}:${x.type}`)).toEqual(["a:score_drop", "b:billing_overdue"]);
    expect(r.overdue.map((x) => x.id)).toEqual(["t1"]);
    expect(r.entering.map((x) => x.accountId)).toEqual(["a"]);
    expect(r.count).toBe(4);
  });
  it("hides alerts already seen", () => {
    const seen = new Set(openAlertKeys(accounts));
    expect(bellItems(accounts, tasks, "2026-12-15", seen, null).newAlerts).toEqual([]);
    expect(seen.has(alertKey("a", "no_contact"))).toBe(false);
  });
  it("limits to one CSM's book", () => {
    const r = bellItems(accounts, tasks, "2026-12-15", null, "u2");
    expect(r.newAlerts.map((x) => x.accountId)).toEqual(["b"]);
    expect(r.overdue).toEqual([]);
    expect(r.entering).toEqual([]);
  });
});
