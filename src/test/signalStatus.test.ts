import { describe, expect, it } from "vitest";
import { deltaOf, toneOf, type SignalValues } from "@/lib/signalStatus";

const base: SignalValues = { logins_per_week: 3, last_login: "2026-12-10", tickets_opened: 1, tickets_escalated: 0, complaints: 0, csat: 4.2, nps: 30, billing_status: "Paid", chargeback_rate: 0.2, last_contact: "2026-12-01", main_contact_left: false };
const today = "2026-12-13";

describe("signal tiles", () => {
  it("is green when everything is healthy", () => {
    for (const k of ["last_login", "last_contact", "tickets_opened", "tickets_escalated", "complaints", "csat", "billing_status", "chargeback_rate", "main_contact_left"] as const)
      expect(toneOf(k, base, today)).toBe("good");
  });
  it("follows the health score thresholds", () => {
    expect(toneOf("csat", { ...base, csat: 3.2 }, today)).toBe("watch");
    expect(toneOf("csat", { ...base, csat: 2.8 }, today)).toBe("bad");
    expect(toneOf("chargeback_rate", { ...base, chargeback_rate: 0.6 }, today)).toBe("watch");
    expect(toneOf("chargeback_rate", { ...base, chargeback_rate: 1.43 }, today)).toBe("bad");
    expect(toneOf("tickets_opened", { ...base, tickets_opened: 6 }, today)).toBe("bad");
    expect(toneOf("complaints", { ...base, complaints: 2 }, today)).toBe("bad");
    expect(toneOf("billing_status", { ...base, billing_status: "Overdue" }, today)).toBe("bad");
    expect(toneOf("last_contact", { ...base, last_contact: "2026-11-01" }, today)).toBe("watch");
    expect(toneOf("last_login", { ...base, last_login: null }, today)).toBe("bad");
  });
  it("leaves unscored signals neutral", () => {
    expect(toneOf("nps", { ...base, nps: -40 }, today)).toBe("neutral");
    expect(toneOf("logins_per_week", { ...base, logins_per_week: 0 }, today)).toBe("neutral");
  });
  it("computes the change since the last point", () => {
    expect(deltaOf(2.8, 3.5)).toBe(-0.7);
    expect(deltaOf(3, 3)).toBeNull();
    expect(deltaOf(3, undefined)).toBeNull();
  });
});

import { staleDays } from "@/lib/signalStatus";
describe("signal freshness", () => {
  it("flags data older than 30 days", () => {
    expect(staleDays("2026-11-16", "2026-12-16")).toBeNull();
    expect(staleDays("2026-11-15", "2026-12-16")).toBe(31);
    expect(staleDays(null, "2026-12-16")).toBeNull();
  });
});
