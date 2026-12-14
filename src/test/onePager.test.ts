import { describe, expect, it } from "vitest";
import { onePagerHtml, type OnePagerModel } from "@/lib/onePager";

const model: OnePagerModel = {
  lang: "en", title: "Bistro <Vondel>", internal: "Internal", subtitle: "Cafe · NL", facts: [["Owner", "Claire & co"]],
  score: { value: "22", band: "red", label: "Red" },
  sections: [{ heading: "Score drivers", rows: [["−20", "Invoice overdue", "bad"]], empty: "None" }, { heading: "Open alerts", rows: [], empty: "No open alerts" }],
  tpv: [{ label: "Oct", value: 100, text: "€100" }, { label: "Nov", value: 50, text: "€50" }], tpvHeading: "TPV", footer: "Internal use only",
};

describe("one-pager", () => {
  it("escapes merchant text and marks the page internal", () => {
    const html = onePagerHtml(model);
    expect(html).toContain("Bistro &#60;Vondel&#62;");
    expect(html).toContain("Claire &#38; co");
    expect(html).not.toContain("<Vondel>");
    expect(html).toContain('class="tag">Internal');
  });
  it("renders problem rows, empty sections and scaled bars", () => {
    const html = onePagerHtml(model);
    expect(html).toContain('<tr class="bad"><th>−20</th><td>Invoice overdue</td></tr>');
    expect(html).toContain("No open alerts");
    expect(html).toContain("height:100%");
    expect(html).toContain("height:50%");
  });
});
