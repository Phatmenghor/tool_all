// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { UNIT_ENGINES } from "..";

const run = (slug: string, options: Record<string, unknown>) =>
  UNIT_ENGINES[slug]({ options, files: [] } as never) as Record<string, unknown> & { allUnits?: { unit: string }[] };

afterEach(() => {
  document.documentElement.lang = "en";
});

describe("unit report names follow the page language", () => {
  it("uses the Khmer names the dropdowns use", () => {
    document.documentElement.lang = "km";
    const r = run("length-distance-converter", { value: 1, from_unit: "km", to_unit: "m" });
    expect(r.quantity).toBe("ប្រវែង");
    expect(r.from).toBe("គីឡូម៉ែត្រ (km)");
    expect(r.to).toBe("ម៉ែត្រ (m)");
    expect(r.inBaseUnit).toBe("1000 ម៉ែត្រ (m)");
    expect(r.allUnits?.map((u) => u.unit)).toContain("គីឡូម៉ែត្រ");
    expect(() => run("length-distance-converter", { value: "abc" })).toThrow(/^(?!The value)/);
    // "Volume" is translated elsewhere as loudness
    expect(run("volume-capacity-converter", { value: 1 }).quantity).toBe("Volume");
  });

  it("stays English on an English page", () => {
    const r = run("length-distance-converter", { value: 1, from_unit: "km", to_unit: "m" });
    expect([r.quantity, r.from, r.inBaseUnit]).toEqual(["Length", "Kilometre (km)", "1000 metre (m)"]);
    expect(() => run("length-distance-converter", { value: "abc" })).toThrow(/^The value must be/);
  });
});
