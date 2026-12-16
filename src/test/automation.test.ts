import { describe, expect, it } from "vitest";
import { DEFAULT_AUTOMATIONS, dueDates, planAutomations, readAutomations } from "@/lib/automation";

const tpls = [{ id: "t-risk", key: "at_risk" }, { id: "t-ren", key: "renewal" }, { id: "t-con", key: "contact_change" }];
const acc = (o: Partial<Parameters<typeof planAutomations>[0][number]> = {}) => ({ id: "a", name: "A", stage: "Mature", band: "red" as const, renewalInDays: 200, contactLeft: false, ...o });
const all = { red_rescue: true, renewal_prep: true, contact_change: true };

describe("automation rules", () => {
  it("reads saved toggles over the defaults", () => {
    expect(readAutomations({ automations: { red_rescue: true } })).toEqual({ ...DEFAULT_AUTOMATIONS, red_rescue: true });
    expect(readAutomations(null)).toEqual(DEFAULT_AUTOMATIONS);
  });
  it("starts nothing when every rule is off", () => {
    expect(planAutomations([acc()], tpls, [], DEFAULT_AUTOMATIONS, "2026-12-16")).toEqual([]);
  });
  it("starts one playbook per account, first matching rule wins", () => {
    const plan = planAutomations([acc({ renewalInDays: 30, contactLeft: true })], tpls, [], all, "2026-12-16");
    expect(plan).toEqual([{ accountId: "a", name: "A", rule: "red_rescue", templateId: "t-risk" }]);
  });
  it("skips churned accounts, running playbooks and the cooldown", () => {
    expect(planAutomations([acc({ stage: "Churned" })], tpls, [], all, "2026-12-16")).toEqual([]);
    const running = [{ account_id: "a", template_id: "t-risk", started_on: "2026-08-01", status: "active", open: true }];
    expect(planAutomations([acc()], tpls, running, all, "2026-12-16")).toEqual([]);
    const recent = [{ account_id: "a", template_id: "t-risk", started_on: "2026-11-01", status: "active", open: false }];
    expect(planAutomations([acc()], tpls, recent, all, "2026-12-16")).toEqual([]);
    const old = [{ account_id: "a", template_id: "t-risk", started_on: "2026-09-01", status: "active", open: false }];
    expect(planAutomations([acc()], tpls, old, all, "2026-12-16")).toHaveLength(1);
    const cancelled = [{ account_id: "a", template_id: "t-risk", started_on: "2026-12-10", status: "cancelled", open: false }];
    expect(planAutomations([acc()], tpls, cancelled, all, "2026-12-16")).toHaveLength(1);
  });
  it("renewal prep only inside the 90-day window", () => {
    const g = acc({ band: "green" });
    expect(planAutomations([{ ...g, renewalInDays: 91 }], tpls, [], all, "2026-12-16")).toEqual([]);
    expect(planAutomations([{ ...g, renewalInDays: 90 }], tpls, [], all, "2026-12-16")[0]?.rule).toBe("renewal_prep");
    expect(planAutomations([{ ...g, renewalInDays: -1 }], tpls, [], all, "2026-12-16")).toEqual([]);
  });
  it("due dates anchor on start or renewal and never fall in the past", () => {
    const d = dueDates([{ title: "x", offset: 3, anchor: "start" }, { title: "y", offset: -90, anchor: "renewal" }, { title: "z", offset: -30, anchor: "renewal" }], "2027-02-01", "2026-12-16");
    expect(d.map((x) => x.due)).toEqual(["2026-12-19", "2026-12-16", "2027-01-02"]);
  });
});
