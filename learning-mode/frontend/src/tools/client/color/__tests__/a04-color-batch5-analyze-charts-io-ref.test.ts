/* Output-correctness known-answer tests (Task A04, Color Batch 5): all 62 remaining NOT TESTED Color tools across
 * Analysis & Comparison (8), Charts (20), Palette Import/Export (4), and Learning & References (30),
 * verified against independent parsers (ExcelJS, fast-png, PDF header/EOF), WCAG 2.x, CIEDE2000, and published charts. */
import ExcelJS from "exceljs";
import { decode as decodeFastPng } from "fast-png";
import { expect } from "vitest";
import { FileOut } from "@/tools/client/shared/report";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "color-tools";

async function runText(slug: string, options: Record<string, unknown>): Promise<string> {
  const result: unknown = await run(category, slug, options);
  expect(typeof result).toBe("string");
  return result as string;
}

async function runReport<T = Record<string, unknown>>(slug: string, options: Record<string, unknown>): Promise<T> {
  const result: unknown = await run(category, slug, options);
  expect(result).toBeTruthy();
  expect(typeof result).toBe("object");
  return result as T;
}

async function runFile(slug: string, options: Record<string, unknown>): Promise<FileOut> {
  const result: unknown = await run(category, slug, options);
  expect(result).toBeInstanceOf(FileOut);
  return result as FileOut;
}

function wcagLuminanceHex(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) throw new Error(`Expected hex color, got ${hex}`);
  const lin = (u8: number) => {
    const c = u8 / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(parseInt(m[1], 16)) + 0.7152 * lin(parseInt(m[2], 16)) + 0.0722 * lin(parseInt(m[3], 16));
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

// --------------------------------------------------------------------------- Group 10: Analysis & Comparison (8)

kat(category, "color-similarity-checker", "Exact CIEDE2000 similarity score (100% for identical, 0% for black/white)", async () => {
  const same = await runReport<{ deltaE2000: number; similarityScorePercent: number; withinThreshold: boolean }>(
    "color-similarity-checker",
    { colorA: "#000000", colorB: "#000000", threshold: 10 },
  );
  expect(same).toMatchObject({ deltaE2000: 0, similarityScorePercent: 100, withinThreshold: true });

  const opp = await runReport<{ deltaE2000: number; similarityScorePercent: number; withinThreshold: boolean }>(
    "color-similarity-checker",
    { colorA: "#000000", colorB: "#ffffff", threshold: 10 },
  );
  expect(opp).toMatchObject({ deltaE2000: 100, similarityScorePercent: 0, withinThreshold: false });
});

kat(category, "nearest-color-finder", "CIEDE2000 nearest-neighbor ranking from custom candidate palette", async () => {
  const res = await runReport<{ target: string; nearest: { name: string; hex: string; deltaE2000: number }[] }>("nearest-color-finder", {
    target: "#ff0000",
    palette: "Blue: #0000ff\nNearRed: #fe0101\nGreen: #00ff00",
    count: 2,
  });
  expect(res.target).toBe("#ff0000");
  expect(res.nearest).toHaveLength(2);
  expect(res.nearest[0].name).toBe("NearRed");
  expect(res.nearest[0].hex).toBe("#fe0101");
  expect(res.nearest[0].deltaE2000).toBeLessThan(1);
});

kat(category, "color-gamut-visualizer", "Gamut membership flags and strictly increasing OKLCH lightness ramp", async () => {
  const res = await runReport<{ view: string; base: string; inSrgb: boolean; inDisplayP3: boolean; steps: string[] }>(
    "color-gamut-visualizer",
    { color: "#1e90ff", steps: 6 },
  );
  expect(res.view).toBe("gamut");
  expect(res.base).toBe("#1e90ff");
  expect(res.inSrgb).toBe(true);
  expect(res.inDisplayP3).toBe(true);
  expect(res.steps).toHaveLength(6);
  const lums = res.steps.map(wcagLuminanceHex);
  for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeGreaterThan(lums[i - 1]);
});

kat(
  category,
  "color-profile-comparison",
  "Multi-profile coordinates and nested gamut hierarchy for black and Display P3 vivid red",
  async () => {
    const black = await runReport<{
      srgb: string;
      displayP3: string;
      adobeRgb: string;
      rec2020: string;
      prophoto: string;
      gamutMembership: Record<string, boolean>;
    }>("color-profile-comparison", { color: "#000000" });
    expect(black.srgb).toBe("rgb(0, 0, 0)");
    expect(black.displayP3).toBe("color(display-p3 0 0 0)");
    expect(black.adobeRgb).toBe("color(a98-rgb 0 0 0)");
    expect(black.rec2020).toBe("color(rec2020 0 0 0)");
    expect(black.prophoto).toBe("color(prophoto-rgb 0 0 0)");
    expect(black.gamutMembership).toEqual({ srgb: true, displayP3: true, adobeRgb: true, rec2020: true, prophoto: true });

    const wide = await runReport<{ gamutMembership: Record<string, boolean> }>("color-profile-comparison", {
      color: "color(display-p3 0.98 0.05 0.05)",
    });
    expect(wide.gamutMembership).toMatchObject({ srgb: false, displayP3: true, rec2020: true, prophoto: true });
  },
);

kat(category, "color-harmony-analyzer", "OKLCH hue difference classification for complementary and triadic primaries", async () => {
  const comp = await runReport<{ detectedHarmony: string }>("color-harmony-analyzer", { colors: "#ff0000\n#00ffff" });
  expect(comp.detectedHarmony).toBe("complementary");

  const triad = await runReport<{ count: number; detectedHarmony: string }>("color-harmony-analyzer", {
    colors: "#ff0000\n#00ff00\n#0000ff",
  });
  expect(triad.count).toBe(3);
  expect(triad.detectedHarmony).toBe("triadic");
});

kat(category, "color-space-visualizer", "Monotonic lightness steps across requested step count", async () => {
  const res = await runReport<{ view: string; base: string; steps: string[] }>("color-space-visualizer", { color: "#1e90ff", steps: 5 });
  expect(res.view).toBe("space");
  expect(res.base).toBe("#1e90ff");
  expect(res.steps).toHaveLength(5);
  const lums = res.steps.map(wcagLuminanceHex);
  for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeGreaterThan(lums[i - 1]);
});

kat(category, "interactive-color-wheel", "12 distinct hue-wheel steps around base color", async () => {
  const res = await runReport<{ view: string; steps: string[] }>("interactive-color-wheel", { color: "#1e90ff", steps: 12 });
  expect(res.view).toBe("wheel");
  expect(res.steps).toHaveLength(12);
  expect(new Set(res.steps).size).toBe(12);
});

kat(category, "color-spectrum-visualizer", "6 distinct spectrum samples spanning full 360-degree hue ring", async () => {
  const res = await runReport<{ view: string; steps: string[] }>("color-spectrum-visualizer", { color: "#1e90ff", steps: 6 });
  expect(res.view).toBe("spectrum");
  expect(res.steps).toHaveLength(6);
  expect(new Set(res.steps).size).toBe(6);
});

// --------------------------------------------------------------------------- Group 11: Charts (20)

for (const slug of ["html-color-names-chart", "css-named-colors-chart"] as const) {
  kat(category, slug, "CSS Color 4 148-color named table and exact rebeccapurple lookup", async () => {
    const res = await runReport<{ totalCssNamedColors: number; matching: number; colors: { name: string; hex: string; rgb: string }[] }>(
      slug,
      { search: "rebeccapurple", limit: 20 },
    );
    expect(res.totalCssNamedColors).toBe(148);
    expect(res.matching).toBe(1);
    expect(res.colors[0]).toEqual({ name: "rebeccapurple", hex: "#663399", rgb: "rgb(102, 51, 153)" });
  });
}

for (const [slug, model, pattern] of [
  ["hex-color-chart", "HEX", /^#[0-9a-f]{6}$/],
  ["rgb-color-chart", "RGB", /^rgb\(\d+, \d+, \d+\)$/],
  ["hsl-color-chart", "HSL", /^hsl\([0-9.]+, [0-9.]+%, [0-9.]+%\)$/],
  ["hsv-color-chart", "HSV", /^hsv\([0-9.]+, [0-9.]+%, [0-9.]+%\)$/],
  ["cmyk-color-chart", "CMYK", /^cmyk\([0-9.]+%, [0-9.]+%, [0-9.]+%, [0-9.]+%\)$/],
] as const) {
  kat(category, slug, `6-step ${model} hue chart with valid ${model} syntax and distinct hex swatches`, async () => {
    const res = await runReport<{ model: string; entries: { step: number; hex: string; value: string }[] }>(slug, { steps: 6 });
    expect(res.model).toBe(model);
    expect(res.entries).toHaveLength(6);
    expect(new Set(res.entries.map((e) => e.hex)).size).toBe(6);
    for (const e of res.entries) expect(e.value).toMatch(pattern);
  });
}

kat(category, "web-safe-color-chart", "Complete 216-color 6x6x6 web-safe cube from #000000 to #ffffff", async () => {
  const res = await runReport<{ totalWebSafeColors: number; shown: number; colors: { hex: string }[] }>("web-safe-color-chart", {
    limit: 216,
  });
  expect(res.totalWebSafeColors).toBe(216);
  expect(res.shown).toBe(216);
  expect(res.colors[0].hex).toBe("#000000");
  expect(res.colors[215].hex).toBe("#ffffff");
  for (const c of res.colors) expect(c.hex).toMatch(/^#(?:00|33|66|99|cc|ff){3}$/);
});

kat(
  category,
  "material-design-color-chart",
  "Published Material Design 2 blue family (50-900 with 500=#2196f3 and 900=#0d47a1)",
  async () => {
    const res = await runReport<{ system: string; count: number; colors: { shade: string; hex: string }[] }>(
      "material-design-color-chart",
      {
        family: "blue",
      },
    );
    expect(res.system).toBe("Material Design 2");
    expect(res.count).toBe(10);
    const byShade = Object.fromEntries(res.colors.map((c) => [c.shade, c.hex]));
    expect(byShade["500"]).toBe("#2196f3");
    expect(byShade["900"]).toBe("#0d47a1");
  },
);

kat(category, "tailwind-css-color-chart", "Published Tailwind CSS v3 blue family (50-950 with 500=#3b82f6 and 950=#172554)", async () => {
  const res = await runReport<{ system: string; count: number; colors: { shade: string; hex: string }[] }>("tailwind-css-color-chart", {
    family: "blue",
  });
  expect(res.system).toBe("Tailwind CSS v3");
  expect(res.count).toBe(11);
  const byShade = Object.fromEntries(res.colors.map((c) => [c.shade, c.hex]));
  expect(byShade["500"]).toBe("#3b82f6");
  expect(byShade["950"]).toBe("#172554");
});

kat(category, "bootstrap-color-chart", "Published Bootstrap 5.3 theme (8) and all (18) palette entries", async () => {
  const theme = await runReport<{ count: number; colors: { name: string; hex: string }[] }>("bootstrap-color-chart", { group: "theme" });
  expect(theme.count).toBe(8);
  const map = Object.fromEntries(theme.colors.map((c) => [c.name, c.hex]));
  expect(map.primary).toBe("#0d6efd");
  expect(map.danger).toBe("#dc3545");

  const all = await runReport<{ count: number }>("bootstrap-color-chart", { group: "all" });
  expect(all.count).toBe(18);
});

kat(category, "ral-color-reference", "RAL Classic search lookup for RAL 9010 Pure white and RAL 9005 Jet black", async () => {
  const white = await runReport<{ count: number; colors: { code: string; name: string; hex: string }[] }>("ral-color-reference", {
    search: "RAL 9010",
  });
  expect(white.count).toBe(1);
  expect(white.colors[0]).toMatchObject({ code: "RAL 9010", name: "Pure white", hex: "#ffffff" });

  const black = await runReport<{ colors: { code: string; hex: string }[] }>("ral-color-reference", { search: "RAL 9005" });
  expect(black.colors[0]).toMatchObject({ code: "RAL 9005", hex: "#0a0a0a" });
});

kat(category, "color-temperature-chart", "Tanner Helland curve endpoints 1000K (#ff4400) to 6600K (#ffffff)", async () => {
  const res = await runReport<{ entries: { kelvin: number; hex: string }[] }>("color-temperature-chart", {
    minKelvin: 1000,
    maxKelvin: 6600,
    steps: 3,
  });
  expect(res.entries[0]).toEqual({ kelvin: 1000, hex: "#ff4400" });
  expect(res.entries[1].kelvin).toBe(3800);
  expect(res.entries[2]).toEqual({ kelvin: 6600, hex: "#ffffff" });
});

kat(category, "color-harmony-chart", "Triadic OKLCH harmony preserves base color and returns 3 distinct hues", async () => {
  const res = await runReport<{ harmony: string; base: string; colors: string[] }>("color-harmony-chart", {
    base: "#2563eb",
    harmony: "triadic",
  });
  expect(res.harmony).toBe("triadic");
  expect(res.base).toBe("#2563eb");
  expect(res.colors).toHaveLength(3);
  expect(res.colors[0]).toBe("#2563eb");
  expect(new Set(res.colors).size).toBe(3);
});

kat(category, "color-wheel-reference", "12-division 30-degree angle spacing across 0..330 deg", async () => {
  const res = await runReport<{ divisions: number; wheel: { angleDeg: number; hex: string }[] }>("color-wheel-reference", {
    divisions: 12,
  });
  expect(res.divisions).toBe(12);
  expect(res.wheel.map((w) => w.angleDeg)).toEqual([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]);
});

kat(category, "color-shades-chart", "5-step shade ramp from #ff0000 (0%) to #000000 (100%) with decreasing luminance", async () => {
  const res = await runReport<{ kind: string; steps: { percent: number; hex: string }[] }>("color-shades-chart", {
    base: "#ff0000",
    steps: 5,
  });
  expect(res.kind).toBe("shades");
  expect(res.steps[0]).toEqual({ percent: 0, hex: "#ff0000" });
  expect(res.steps[4]).toEqual({ percent: 100, hex: "#000000" });
  const lums = res.steps.map((s) => wcagLuminanceHex(s.hex));
  for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeLessThan(lums[i - 1]);
});

kat(category, "color-tints-chart", "5-step tint ramp from #ff0000 (0%) to #ffffff (100%) with increasing luminance", async () => {
  const res = await runReport<{ kind: string; steps: { percent: number; hex: string }[] }>("color-tints-chart", {
    base: "#ff0000",
    steps: 5,
  });
  expect(res.kind).toBe("tints");
  expect(res.steps[0]).toEqual({ percent: 0, hex: "#ff0000" });
  expect(res.steps[4]).toEqual({ percent: 100, hex: "#ffffff" });
  const lums = res.steps.map((s) => wcagLuminanceHex(s.hex));
  for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeGreaterThan(lums[i - 1]);
});

kat(category, "color-tones-chart", "5-step tone ramp from #000000 (0%) to #808080 (100%) with increasing luminance", async () => {
  const res = await runReport<{ kind: string; steps: { percent: number; hex: string }[] }>("color-tones-chart", {
    base: "#000000",
    steps: 5,
  });
  expect(res.kind).toBe("tones");
  expect(res.steps[0]).toEqual({ percent: 0, hex: "#000000" });
  expect(res.steps[4]).toEqual({ percent: 100, hex: "#808080" });
  const lums = res.steps.map((s) => wcagLuminanceHex(s.hex));
  for (let i = 1; i < lums.length; i++) expect(lums[i]).toBeGreaterThan(lums[i - 1]);
});

for (const slug of ["color-accessibility-chart", "color-contrast-reference"] as const) {
  kat(category, slug, "WCAG 2.x reference rows on white (#000000 = 21:1 AAA, #ffffff = 1:1 fail)", async () => {
    const res = await runReport<{ background: string; rows: { hex: string; ratio: number; normalAA: boolean; normalAAA: boolean }[] }>(
      slug,
      { background: "#ffffff" },
    );
    expect(res.background).toBe("#ffffff");
    const black = res.rows.find((r) => r.hex === "#000000");
    const white = res.rows.find((r) => r.hex === "#ffffff");
    expect(black).toMatchObject({ ratio: 21, normalAA: true, normalAAA: true });
    expect(white).toMatchObject({ ratio: 1, normalAA: false, normalAAA: false });
  });
}

// --------------------------------------------------------------------------- Group 12: Palette Import & Export (4)

kat(
  category,
  "color-palette-to-excel",
  "Independent ExcelJS workbook parsing verifies Palette sheet rows and hex/RGB/HSL values",
  async () => {
    const file = await runFile("color-palette-to-excel", { colors: "Red: #ff0000\nBlue: #0000ff", name: "brand" });
    expect(file.filename).toBe("brand.xlsx");
    const bytes = await blobBytes(file.blob);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Uint8Array.from(bytes).buffer);
    const ws = wb.getWorksheet("Palette");
    expect(ws).toBeDefined();
    expect(ws!.getRow(1).values).toEqual([undefined, "Name", "HEX", "RGB", "HSL", "OKLCH"]);
    expect(ws!.getRow(2).getCell(1).value).toBe("Red");
    expect(ws!.getRow(2).getCell(2).value).toBe("#ff0000");
    expect(ws!.getRow(2).getCell(3).value).toBe("rgb(255, 0, 0)");
    expect(ws!.getRow(2).getCell(4).value).toBe("hsl(0, 100%, 50%)");
    expect(ws!.getRow(3).getCell(1).value).toBe("Blue");
    expect(ws!.getRow(3).getCell(2).value).toBe("#0000ff");
  },
);

kat(category, "color-palette-to-png", "Independent fast-png decoding verifies 160x80 two-swatch PNG exact RGB pixels", async () => {
  const file = await runFile("color-palette-to-png", { colors: "Red: #ff0000\nBlue: #0000ff", name: "swatches" });
  expect(file.filename).toBe("swatches.png");
  const dec = decodeFastPng(await blobBytes(file.blob));
  expect(dec.width).toBe(160);
  expect(dec.height).toBe(80);
  const ch = dec.channels;
  // Swatch 1 (x=10, y=10) = pure red; Swatch 2 (x=100, y=10) = pure blue.
  const p1 = (10 * dec.width + 10) * ch;
  const p2 = (10 * dec.width + 100) * ch;
  expect([dec.data[p1], dec.data[p1 + 1], dec.data[p1 + 2]]).toEqual([255, 0, 0]);
  expect([dec.data[p2], dec.data[p2 + 1], dec.data[p2 + 2]]).toEqual([0, 0, 255]);
});

kat(category, "color-palette-to-pdf", "Binary PDF magic header (%PDF-), EOF trailer, and embedded swatch labels", async () => {
  const file = await runFile("color-palette-to-pdf", { colors: "Red: #ff0000\nBlue: #0000ff", name: "brand" });
  expect(file.filename).toBe("brand.pdf");
  const bytes = await blobBytes(file.blob);
  const text = new TextDecoder("latin1").decode(bytes);
  expect(text.startsWith("%PDF-")).toBe(true);
  expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  expect(text).toContain("brand");
  expect(text).toContain("#ff0000");
  expect(text).toContain("#0000ff");
});

kat(category, "bulk-color-exporter", "Multi-format bulk export across JSON, CSS variables, and PNG swatch sheet", async () => {
  const jsonText = await runText("bulk-color-exporter", { colors: "Red: #ff0000\nBlue: #0000ff", format: "json", name: "set" });
  const parsed = JSON.parse(jsonText) as { name: string; hex: string; rgb: string }[];
  expect(parsed).toHaveLength(2);
  expect(parsed[0]).toMatchObject({ name: "Red", hex: "#ff0000", rgb: "rgb(255, 0, 0)" });
  expect(parsed[1]).toMatchObject({ name: "Blue", hex: "#0000ff", rgb: "rgb(0, 0, 255)" });

  const cssText = await runText("bulk-color-exporter", { colors: "Red: #ff0000", format: "css", name: "brand" });
  expect(cssText).toBe(":root {\n  --brand-red: #ff0000;\n}\n");

  const pngFile = await runFile("bulk-color-exporter", { colors: "#ff0000\n#00ff00", format: "png", name: "set" });
  const dec = decodeFastPng(await blobBytes(pngFile.blob));
  expect(dec.width).toBe(160);
  expect(dec.height).toBe(80);
});

// --------------------------------------------------------------------------- Group 13: Learning & References (30)

const REF_CHECKS: readonly [string, string, string][] = [
  ["color-theory-reference", "additive", "RGB"],
  ["color-space-reference", "Display P3", "display-p3"],
  ["hex-color-reference", "#RRGGBBAA", "alpha"],
  ["rgb-and-rgba-reference", "Linear sRGB", "srgb-linear"],
  ["hsl-and-hsla-reference", "Hue angle", "120"],
  ["hsv-reference", "Difference from HSL", "L=50%"],
  ["cmyk-reference", "Total ink coverage", "280%"],
  ["lab-color-reference", "D50 vs D65", "D50"],
  ["lch-color-reference", "Polar coordinates", "atan2"],
  ["oklab-reference", "Coordinates", "oklab"],
  ["oklch-reference", "Gamut mapping", "chroma"],
  ["hwb-color-reference", "Normalization", "100%"],
  ["display-p3-reference", "CSS syntax", "display-p3"],
  ["color-gamut-reference", "CSS Color 4 gamut mapping", "OKLCH"],
  ["color-temperature-reference", "Neutral daylight", "D65"],
  ["color-harmony-reference", "Complementary", "180"],
  ["color-mixing-reference", "Linear sRGB", "gamma"],
  ["color-gradient-reference", "Angle convention", "0deg"],
  ["css-color-functions-reference", "color-mix()", "interpolation"],
  ["css-blend-modes-reference", "Darkening modes", "multiply"],
  ["css-color-filter-reference", "Order matters", "sequentially"],
  ["color-accessibility-reference", "Text contrast", "4.5:1"],
  ["wcag-color-contrast-reference", "Contrast ratio", "21:1"],
  ["apca-contrast-reference", "Polarity awareness", "Positive Lc"],
  ["color-blindness-reference", "Red-green", "Protan"],
  ["color-psychology-reference", "Cultural context", "regions"],
  ["design-system-color-reference", "Semantic tokens", "light and dark"],
  ["light-and-dark-theme-reference", "halation", "#0f172a"],
  ["color-management-reference", "Rendering intents", "Perceptual"],
  ["color-design-best-practices", "60-30-10", "60%"],
];

for (const [slug, query, expectedFact] of REF_CHECKS) {
  kat(category, slug, `Search filter (${query}), zero-match exclusion, and live #000000 WCAG/CIEDE2000 calculation`, async () => {
    const hit = await runReport<{
      title: string;
      standard: string;
      entries: { term: string; detail: string; example?: string }[];
      liveExample: { hex: string; rgb: string; inSrgb: boolean; wcagContrastOnWhite: number; deltaE2000ToWhite: number };
    }>(slug, { search: query, sampleColor: "#000000" });
    expect(hit.title.length).toBeGreaterThan(0);
    expect(hit.standard.length).toBeGreaterThan(0);
    expect(hit.entries.length).toBeGreaterThanOrEqual(1);
    const joined = hit.entries.map((e) => `${e.term} ${e.detail} ${e.example ?? ""}`).join(" ");
    expect(joined).toContain(expectedFact);
    expect(hit.liveExample).toMatchObject({
      hex: "#000000",
      rgb: "rgb(0, 0, 0)",
      inSrgb: true,
      wcagContrastOnWhite: 21,
      deltaE2000ToWhite: 100,
    });

    const miss = await runReport<{ entries: unknown[] }>(slug, { search: "zzzz-no-match-a04", sampleColor: "#000000" });
    expect(miss.entries).toEqual([]);
  });
}
