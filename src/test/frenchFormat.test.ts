import { describe, expect, it } from "vitest";
import { frNum, makeFormat } from "@/lib/i18n";
import { localize } from "@/lib/localize";

describe("French number formatting", () => {
  it("uses a decimal comma in French and leaves English as it was", () => {
    expect(frNum(2.8)).toBe("2,8");
    expect(frNum(1.43)).toBe("1,43");
    expect(frNum(2.9, 1)).toBe("2,9");
    expect(makeFormat("fr").num(2.8)).toBe("2,8");
    expect(makeFormat("en").num(2.8)).toBe("2.8");
  });
  it("puts a space before the percent sign in French only", () => {
    expect(makeFormat("fr").percent(1.5)).toBe("1,5\u00a0%");
    expect(makeFormat("en").percent(1.5)).toBe("1.5%");
    expect(makeFormat("fr").pct(4)).toBe("+4\u00a0%");
    expect(makeFormat("en").pct(4)).toBe("+4%");
  });
});

describe("French version of stored text", () => {
  const data = { activities: [{ id: "1", summary: "Call", summary_fr: "Appel", outcome: "Fine", outcome_fr: null }, { id: "2", summary: "Visit", summary_fr: null, outcome: "", outcome_fr: null }] };
  it("is shown in French when it exists, and falls back to the original text", () => {
    const fr = localize(data, "fr");
    expect(fr.activities.map((x) => x.summary)).toEqual(["Appel", "Visit"]);
    expect(fr.activities[0]?.outcome).toBe("Fine");
  });
  it("leaves English untouched", () => {
    expect(localize(data, "en")).toBe(data);
  });
});
