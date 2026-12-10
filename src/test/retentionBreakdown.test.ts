import { describe, expect, it } from "vitest";
import { churnByTenure, retentionBy, tenureAt } from "@/lib/retentionBreakdown";

const acc = (id: string, segment: string, owner_id: string | null, contract_start: string | null) => ({ id, segment, country: "IE", sector: "cafe", owner_id, contract_start });
const out = (account_id: string, outcome: string, previous_revenue: number, new_revenue: number, renewal_date: string | null = "2026-06-01") => ({ account_id, outcome, previous_revenue, new_revenue, recorded_on: "2026-06-02", renewal_date });
const accounts = [acc("a", "SMB", "u1", "2025-09-01"), acc("b", "SMB", "u2", "2023-01-01"), acc("c", "Mid-market", "u1", "2020-05-01"), acc("d", "Mid-market", null, null)];
const outcomes = [out("a", "Churned", 1000, 0), out("b", "Expanded", 1000, 1500), out("c", "Downgraded", 4000, 3000), out("d", "Renewed", 2000, 2000), out("zz", "Renewed", 999, 999)];

describe("retention breakdown", () => {
  it("computes GRR, NRR and churn per segment, biggest first", () => {
    const rows = retentionBy(outcomes, accounts, "segment");
    expect(rows.map((r) => r.key)).toEqual(["Mid-market", "SMB"]);
    const smb = rows[1];
    expect(smb).toMatchObject({ renewals: 2, churned: 1, starting: 2000, churnRate: 50 });
    expect(smb?.grr).toBeCloseTo(50);
    expect(smb?.nrr).toBeCloseTo(75);
    expect(rows[0]?.grr).toBeCloseTo((3000 + 2000) / 6000 * 100);
  });
  it("groups by CSM, with unowned accounts under 'none'", () => {
    const rows = retentionBy(outcomes, accounts, "owner");
    expect(rows.find((r) => r.key === "u1")?.renewals).toBe(2);
    expect(rows.find((r) => r.key === "none")?.renewals).toBe(1);
  });
  it("buckets tenure at renewal", () => {
    expect(tenureAt("2025-09-01", { renewal_date: "2026-06-01", recorded_on: "x" })).toBe("lt1");
    expect(tenureAt("2025-01-01", { renewal_date: null, recorded_on: "2026-06-01" })).toBe("1to2");
    expect(tenureAt(null, { renewal_date: "2026-06-01", recorded_on: "2026-06-01" })).toBe("unknown");
    expect(tenureAt("2027-01-01", { renewal_date: "2026-06-01", recorded_on: "2026-06-01" })).toBe("unknown");
    expect(churnByTenure(outcomes, accounts).map((r) => [r.key, r.renewals, r.churned])).toEqual([["lt1", 1, 1], ["3plus", 2, 0], ["unknown", 1, 0]]);
  });
});
