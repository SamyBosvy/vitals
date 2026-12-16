import { describe, expect, it } from "vitest";
import { DEFAULT_AUTOMATIONS } from "@/lib/automation";
import { DEFAULT_TARGETS, meets, readTargets, rulesJson } from "@/lib/targets";

describe("targets", () => {
  it("reads saved numbers over the defaults and ignores junk", () => {
    expect(readTargets({ targets: { grr: 92, nrr: "x" } })).toEqual({ ...DEFAULT_TARGETS, grr: 92 });
    expect(readTargets(undefined)).toEqual(DEFAULT_TARGETS);
  });
  it("keeps every part when one is saved", () => {
    const rules = { reader_no_checkout: { enabled: true, min_reader_tpv: 1 } } as never;
    const j = rulesJson({ rules, automations: DEFAULT_AUTOMATIONS, targets: DEFAULT_TARGETS }, { targets: { grr: 95, nrr: 105, redShare: 5 } });
    expect(j).toMatchObject({ reader_no_checkout: { enabled: true }, automations: DEFAULT_AUTOMATIONS, targets: { grr: 95 } });
  });
  it("compares in the right direction", () => {
    expect(meets("grr", 91, 90)).toBe(true);
    expect(meets("redShare", 12, 10)).toBe(false);
    expect(meets("nrr", null, 100)).toBeNull();
  });
});
