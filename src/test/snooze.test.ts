import { describe, expect, it } from "vitest";
import { derive, type Raw } from "@/lib/derive";

const raw = (until: string) =>
  ({
    accounts: [{ id: "a", name: "A", stage: "Mature", owner_id: null, renewal_date: "2027-06-01", sector: "cafe", plan: "Growth", annual_revenue: 100 }],
    members: [], products: [], tpv: [], scoresBefore: [], templates: [], runs: [], tasks: [], outcomes: [], settings: null,
    signals: [{ account_id: "a", last_login: "2026-12-20", tickets_opened: 0, tickets_escalated: 0, complaints: 0, csat: 4.5, billing_status: "Paid", chargeback_rate: 0, last_contact: "2026-12-20", main_contact_left: true }],
    alertStates: [{ account_id: "a", type: "contact_left", status: "snoozed", snoozed_until: until, note: "", updated_at: "2026-12-20T00:00:00Z" }],
  }) as unknown as Raw;
const state = (until: string) => derive(raw(until), "2026-12-24").accounts[0]?.alerts.find((x) => x.type === "contact_left")?.state;

describe("snoozed alerts", () => {
  it("stay away until their date and are back that day", () => {
    expect(state("2026-12-25")).toBe("snoozed");
    expect(state("2026-12-24")).toBe("open");
  });
});
