/* Every option of every Data Generators tool has a written label and description in English and Khmer. */
import { describe, expect, it } from "vitest";
import { DG_TOOLS } from "..";
import { OPTION_TEXT, describeOption, label, labelKh } from "../core/option-docs";

describe("data generator option texts", () => {
  it("covers every option name in both languages", () => {
    const names = new Set(Object.values(DG_TOOLS).flatMap((t) => t.options.map((o) => o.name)));
    expect([...names].filter((n) => !OPTION_TEXT[n])).toEqual([]);
    expect(Object.keys(OPTION_TEXT).filter((n) => !names.has(n))).toEqual([]);
    for (const [name, [en, kh, descEn, descKh]] of Object.entries(OPTION_TEXT)) {
      expect(en.length, name).toBeGreaterThan(0);
      expect(descEn.length, name).toBeGreaterThan(5);
      expect(descKh, name).toMatch(/[\u1780-\u17ff]/);
      if (name !== "salt") expect(kh, name).toMatch(/[\u1780-\u17ff]/);
    }
  });
  it("replaces code-like names with readable labels", () => {
    expect(label("stdDev")).toBe("Standard deviation");
    expect(label("p")).toBe("Success probability (p)");
    expect(labelKh("stdDev")).toBe("គម្លាតស្តង់ដារ");
    expect(describeOption({ name: "batch", type: "number" })[0]).toBe("How many rows go into each INSERT statement.");
  });
});
