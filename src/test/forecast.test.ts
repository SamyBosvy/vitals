import { describe, expect, it } from "vitest";
import { forecast } from "@/lib/forecast";

describe("renewal forecast", () => {
  it("splits commit and at risk by band and weights the expected revenue", () => {
    expect(
      forecast([
        { revenue: 1000, band: "green", upside: 200 },
        { revenue: 1000, band: "amber", upside: 0 },
        { revenue: 1000, band: "red", upside: 0 },
      ]),
    ).toEqual({ commit: 1000, atRisk: 2000, upside: 200, expected: 2100, count: 3 });
  });
  it("an empty quarter forecasts nothing", () => expect(forecast([]).expected).toBe(0));
});
