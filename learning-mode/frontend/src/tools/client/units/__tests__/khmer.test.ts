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
    // "Volume" is translated elsewhere as loudness, so the units tools use their own word
    expect(run("volume-capacity-converter", { value: 1 }).quantity).toBe("មាឌ (ចំណុះ)");
  });

  it("stays English on an English page", () => {
    const r = run("length-distance-converter", { value: 1, from_unit: "km", to_unit: "m" });
    expect([r.quantity, r.from, r.inBaseUnit]).toEqual(["Length", "Kilometre (km)", "1000 metre (m)"]);
    expect(() => run("length-distance-converter", { value: "abc" })).toThrow(/^The value must be/);
  });
});

describe("notes, remarks and unit names are Khmer on a Khmer page", () => {
  const slugs = [
    "weight-mass-converter",
    "temperature-converter",
    "volume-capacity-converter",
    "speed-velocity-converter",
    "data-storage-converter",
    "css-typography-unit-converter",
  ];
  it("has no English sentence left", () => {
    document.documentElement.lang = "km";
    for (const slug of slugs) {
      const r = run(slug, { value: 1 }) as Record<string, unknown>;
      for (const k of ["note", "factor"])
        if (typeof r[k] === "string" && !/^1 /.test(r[k] as string)) expect(r[k]).toMatch(/[\u1780-\u17ff]/);
      expect(String(r.note ?? "")).not.toMatch(/\b(is shown|follow|Decimal|different)\b/);
    }
    const names = (run("length-distance-converter", { value: 1 }).allUnits ?? []).map((u) => u.unit);
    expect(names).not.toContain("Thou (mil)");
    const st = (run("data-storage-converter", { value: 1 }).allUnits ?? []).map((u) => u.unit).join("|");
    expect(st).not.toContain("Nibble (4 bits)");
  });
  it("English notes are unchanged", () => {
    expect(run("temperature-converter", { value: 1 }).factor).toBe(
      "Temperature scales have different zero points, so one factor is not enough.",
    );
    expect(run("speed-velocity-converter", { value: 1 }).note).toMatch(/^Mach is shown at sea level/);
    expect(run("length-distance-converter", { value: 1 }).allUnits?.map((u) => u.unit)).toContain("Thou (mil)");
  });
});
