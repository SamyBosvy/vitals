import { describe, expect, it } from "vitest";
import { changesOf, filterAudit, type AuditRow } from "@/lib/audit";

const row = (id: number, entity: string, changed_by: string | null, changed_at: string, account_id: string | null = "a1", changes: unknown = {}): AuditRow => ({ id, entity, action: "update", changed_by, changed_at, account_id, changes });

describe("audit log", () => {
  it("turns the JSON into typed field changes", () => {
    const c = changesOf({ changes: { owner_id: { from: "u1", to: "u2" }, annual_revenue: { from: 100, to: 200 }, plan: { from: "Starter", to: "Growth" } } });
    expect(c.map((x) => [x.field, x.kind])).toEqual([["annual_revenue", "money"], ["owner_id", "member"], ["plan", "text"]]);
    expect(c[1]).toMatchObject({ from: "u1", to: "u2" });
  });
  it("tolerates malformed changes", () => {
    expect(changesOf({ changes: null })).toEqual([]);
    expect(changesOf({ changes: [1, 2] })).toEqual([]);
    expect(changesOf({ changes: { csat: "weird" } })).toEqual([{ field: "csat", kind: "number", from: null, to: null }]);
  });
  it("filters by entity, author, age and account", () => {
    const now = Date.parse("2026-12-12T00:00:00Z");
    const rows = [row(1, "account", "u1", "2026-12-11T10:00:00Z"), row(2, "signals", "u2", "2026-12-01T10:00:00Z"), row(3, "account", "u2", "2026-08-01T10:00:00Z", "a2"), row(4, "account", null, "2026-12-11T10:00:00Z", null)];
    expect(filterAudit(rows, { entity: "account", who: "all", days: null, accountIds: null }, now).map((r) => r.id)).toEqual([1, 3, 4]);
    expect(filterAudit(rows, { entity: "all", who: "u2", days: 30, accountIds: null }, now).map((r) => r.id)).toEqual([2]);
    expect(filterAudit(rows, { entity: "all", who: "all", days: null, accountIds: new Set(["a2"]) }, now).map((r) => r.id)).toEqual([3]);
  });
});
