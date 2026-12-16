import { describe, expect, it } from "vitest";
import { parseBrief } from "@/lib/brief";

describe("account brief parsing", () => {
  it("splits sections and source tags", () => {
    const b = parseBrief("What changed\n- Score fell 14 points in two weeks. [Score]\n- An invoice is overdue. [Billing]\n\nWhat to do next\n- Call the owner about the invoice. [Billing]\n- No tag here");
    expect(b.changed).toEqual([{ text: "Score fell 14 points in two weeks.", source: "Score" }, { text: "An invoice is overdue.", source: "Billing" }]);
    expect(b.next).toEqual([{ text: "Call the owner about the invoice.", source: "Billing" }, { text: "No tag here", source: null }]);
  });
  it("reads the French headings", () => {
    const b = parseBrief("Ce qui a changé\n- Rien de notable. [Score]\nÀ faire\n- Appeler. [Tasks]");
    expect(b.changed).toHaveLength(1);
    expect(b.next[0]?.source).toBe("Tasks");
  });
});
