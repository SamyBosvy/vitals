import { describe, expect, it } from "vitest";
import { mentionsOf } from "@/lib/mentions";

const team = [{ id: "s", full_name: "Sanne de Vries" }, { id: "l", full_name: "Liam O'Connor" }, { id: "x", full_name: "" }];
describe("mentions", () => {
  it("finds full-name mentions, any case", () => {
    expect(mentionsOf("Owner upset. @sanne de vries can you call? cc @Liam O'Connor", team)).toEqual(["s", "l"]);
  });
  it("ignores names without the @ and empty names", () => {
    expect(mentionsOf("Sanne de Vries called. @ nobody", team)).toEqual([]);
  });
});
