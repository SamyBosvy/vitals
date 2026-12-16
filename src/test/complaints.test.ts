import { describe, expect, it } from "vitest";
import { addBusinessDays, businessDaysBetween, complaintStats, deadlineOf } from "@/lib/complaints";

describe("complaint deadlines", () => {
  it("counts business days and skips weekends", () => {
    expect(addBusinessDays("2026-12-04", 1)).toBe("2026-12-07"); // Friday → Monday
    expect(addBusinessDays("2026-12-01", 15)).toBe("2026-12-22");
    expect(businessDaysBetween("2026-12-04", "2026-12-07")).toBe(1);
    expect(businessDaysBetween("2026-12-07", "2026-12-04")).toBe(-1);
  });
  it("flags due soon and overdue", () => {
    expect(deadlineOf({ opened_on: "2026-12-01", status: "open", resolved_on: null }, "2026-12-02").state).toBe("on_track");
    expect(deadlineOf({ opened_on: "2026-12-01", status: "open", resolved_on: null }, "2026-12-18").state).toBe("due_soon");
    expect(deadlineOf({ opened_on: "2026-11-01", status: "escalated", resolved_on: null }, "2026-12-16").state).toBe("overdue");
    expect(deadlineOf({ opened_on: "2026-11-01", status: "resolved", resolved_on: "2026-11-05" }, "2026-12-16").state).toBe("done");
  });
  it("summarises a list", () => {
    const s = complaintStats([
      { id: "1", account_id: "a", opened_on: "2026-11-02", category: "fees", status: "resolved", resolved_on: "2026-11-06", redress_eur: 50 },
      { id: "2", account_id: "a", opened_on: "2026-11-02", category: "fees", status: "resolved", resolved_on: "2026-11-12", redress_eur: 0 },
      { id: "3", account_id: "a", opened_on: "2026-11-01", category: "payouts", status: "open", resolved_on: null, redress_eur: 0 },
      { id: "4", account_id: "a", opened_on: "2026-12-15", category: "payouts", status: "escalated", resolved_on: null, redress_eur: 0 },
    ], "2026-12-16");
    expect(s).toEqual({ open: 1, escalated: 1, overdue: 1, dueSoon: 0, resolved12m: 2, medianDaysToResolve: 6, redress12m: 50 });
  });
});

import { churnByComplaints } from "@/lib/complaints";
describe("complaints as a churn signal", () => {
  it("splits renewals by a complaint in the 90 days before", () => {
    const r = churnByComplaints(
      [{ account_id: "a", outcome: "Churned", renewal_date: "2026-10-01" }, { account_id: "b", outcome: "Renewed", renewal_date: "2026-10-01" }, { account_id: "c", outcome: "Renewed", renewal_date: "2026-10-01" }],
      [{ account_id: "a", opened_on: "2026-08-01" }, { account_id: "c", opened_on: "2026-05-01" }],
    );
    expect(r.with).toEqual({ renewals: 1, bad: 1, rate: 100 });
    expect(r.without).toEqual({ renewals: 2, bad: 0, rate: 0 });
  });
});
