/* F012 known-answer tests for colour tools whose existing tests only asserted shape/substrings.
 * Oracles are independent of the engine: Sharma, Wu & Dalal (2005) CIEDE2000 test pairs, Machado et al. (2009) and
 * Vienot et al. (1999) matrices applied with a local IEC 61966-2-1 implementation, Bjorn Ottosson's published OKLab
 * matrices, WCAG 2.x thresholds and CSS Color 4 / CSS Images 4 facts. */
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "color-tools";
const go = (slug: string, options: Record<string, unknown>) => run(category, slug, options);

const toLin = (u8: number) => {
  const c = u8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLin = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
};
const hex2 = (n: number) => n.toString(16).padStart(2, "0");
const rgbOf = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

type M3 = number[][];
function applyMatrix(m: M3, hex: string): string {
  const lin = rgbOf(hex).map(toLin);
  const out = m.map((row) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]);
  return `#${out.map((v) => hex2(fromLin(v))).join("")}`;
}

/** Hue angle of OKLCH (Ottosson 2020 matrices) from an sRGB hex. */
function oklchHue(hex: string): number {
  const [r, g, b] = rgbOf(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
}
const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

// Published matrices (not read from the engine).
const MACHADO_DEUTAN: M3 = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];
const MACHADO_PROTAN: M3 = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
];
const MACHADO_TRITAN: M3 = [
  [1.255528, -0.076749, -0.178779],
  [-0.078411, 0.930809, 0.147602],
  [0.004733, 0.691367, 0.3039],
];
const VIENOT_DEUTAN: M3 = [
  [0.29275, 0.70725, 0],
  [0.29275, 0.70725, 0],
  [-0.02234, 0.02234, 1],
];

kat(
  category,
  "color-blindness-simulator",
  "Machado 2009 and Vienot 1999 matrices applied with an independent sRGB implementation",
  async () => {
    const colors = ["#ff0000", "#00ff00", "#0000ff", "#1e90ff", "#808080"];
    const res = await go("color-blindness-simulator", { colors: colors.join("\n"), method: "machado" });
    const by = Object.fromEntries(res.simulations.map((s: { type: string; colors: string[] }) => [s.type, s.colors]));
    expect(by.protan).toEqual(colors.map((c) => applyMatrix(MACHADO_PROTAN, c)));
    expect(by.deutan).toEqual(colors.map((c) => applyMatrix(MACHADO_DEUTAN, c)));
    expect(by.tritan).toEqual(colors.map((c) => applyMatrix(MACHADO_TRITAN, c)));
    // Achromatopsia: Rec.709 luma on linear light.
    const lum = (c: string) => {
      const [r, g, b] = rgbOf(c).map(toLin);
      const y = fromLin(0.2126 * r + 0.7152 * g + 0.0722 * b);
      return `#${hex2(y)}${hex2(y)}${hex2(y)}`;
    };
    expect(by.achromat).toEqual(colors.map(lum));
    const v = await go("color-blindness-simulator", { colors: colors.join("\n"), method: "vienot" });
    const vd = v.simulations.find((s: { type: string }) => s.type === "deutan").colors;
    expect(vd).toEqual(colors.map((c) => applyMatrix(VIENOT_DEUTAN, c)));
  },
);

// Sharma, Wu and Dalal (2005) CIEDE2000 supplementary test data (CIELAB inputs, expected dE00 to 4 d.p.).
const SHARMA: [string, string, number][] = [
  ["lab(50 2.6772 -79.7751)", "lab(50 0 -82.7485)", 2.0425],
  ["lab(50 3.1571 -77.2803)", "lab(50 0 -82.7485)", 2.8615],
  ["lab(50 2.8361 -74.02)", "lab(50 0 -82.7485)", 3.4412],
  ["lab(50 2.5 0)", "lab(73 25 -18)", 27.1492],
  ["lab(60.2574 -34.0099 36.2677)", "lab(60.4626 -34.1751 39.4387)", 1.2644],
];
kat(category, "color-comparison-tool", "Sharma 2005 CIEDE2000 published test pairs (D50 CIELAB) and CIE76 definition", async () => {
  for (const [a, b, expected] of SHARMA) {
    const r = await go("color-comparison-tool", { colorA: a, colorB: b, whitePoint: "d50" });
    expect(Math.abs(r.deltaE2000 - expected)).toBeLessThan(0.002);
  }
  // CIE76 is the Euclidean Lab distance: (50,2.6772,-79.7751) vs (50,0,-82.7485).
  const r = await go("color-comparison-tool", { colorA: SHARMA[0][0], colorB: SHARMA[0][1], whitePoint: "d50" });
  expect(Math.abs(r.deltaE76 - Math.hypot(2.6772, 82.7485 - 79.7751))).toBeLessThan(0.002);
});

kat(category, "color-harmony-chart", "Triadic harmony: OKLCH hues 120 degrees apart (Ottosson matrices)", async () => {
  const res = await go("color-harmony-chart", { base: "#2563eb", harmony: "triadic" });
  const h = res.colors.map(oklchHue);
  expect(hueGap(h[0], h[1])).toBeGreaterThan(115);
  expect(hueGap(h[0], h[1])).toBeLessThan(125);
  expect(hueGap(h[1], h[2])).toBeGreaterThan(115);
  expect(hueGap(h[1], h[2])).toBeLessThan(125);
  const comp = await go("color-harmony-chart", { base: "#2563eb", harmony: "complementary" });
  expect(comp.colors).toHaveLength(2);
  expect(Math.abs(hueGap(oklchHue(comp.colors[0]), oklchHue(comp.colors[1])) - 180)).toBeLessThan(6);
});

kat(category, "color-gamut-visualizer", "Gamut flags for in-gamut, P3-only and Rec.2020-only colours", async () => {
  const p3 = await go("color-gamut-visualizer", { color: "color(display-p3 0.98 0.05 0.05)", steps: 6 });
  expect(p3.inSrgb).toBe(false);
  expect(p3.inDisplayP3).toBe(true);
  const wide = await go("color-gamut-visualizer", { color: "color(rec2020 0.05 0.98 0.05)", steps: 6 });
  expect(wide.inSrgb).toBe(false);
  expect(wide.inDisplayP3).toBe(false);
  const srgb = await go("color-gamut-visualizer", { color: "#1e90ff", steps: 4 });
  expect(srgb.steps).toHaveLength(4);
  // Ramp runs dark to light: first step is darker than 0.15 OKLab L means a dark colour, last a light one.
  const sum = (h: string) => rgbOf(h).reduce((x, y) => x + y, 0);
  expect(sum(srgb.steps[0])).toBeLessThan(sum(srgb.steps[3]));
});

kat(category, "color-gamut-mapping-tool", "CSS Color 4 mapping keeps hue and lands inside sRGB (vs clipping)", async () => {
  const p3red = "color(display-p3 1 0 0)";
  const r = await go("color-gamut-mapping-tool", { colors: p3red, policy: "map" });
  const mapped = r.results[0].mappedHex as string;
  // OKLCH hue of Display P3 red is about 29.2 degrees (Ottosson matrices applied to P3->XYZ->linear sRGB);
  // gamut mapping by chroma reduction must keep hue within a few degrees, clipping alone shifts it.
  expect(hueGap(oklchHue(mapped), 29.2)).toBeLessThan(4);
  expect(mapped).not.toBe("#ff0000");
  const [R, G, B] = rgbOf(mapped);
  expect(R).toBeGreaterThan(G);
  expect(R).toBeGreaterThan(B);
});

kat(category, "color-interpolation-tool", "Linear-light vs gamma midpoints of red and green (gamma darkening reference fact)", async () => {
  const gamma = await go("color-interpolation-tool", { colors: "#ff0000\n#00ff00", steps: 3, space: "rgb", format: "hex" });
  expect(gamma.values).toEqual(["#ff0000", "#808000", "#00ff00"]);
  // Linear light: 0.5 -> sRGB 0.7354 -> 188 (0xbc).
  const lin = await go("color-interpolation-tool", { colors: "#ff0000\n#00ff00", steps: 3, space: "lrgb", format: "hex" });
  expect(lin.values).toEqual(["#ff0000", "#bcbc00", "#00ff00"]);
});

// Reference tools: assert specific facts against the standards they cite, plus the live calculation for a non-trivial colour.
const entryText = (r: { entries: { term: string; detail: string }[] }) => r.entries.map((e) => `${e.term} :: ${e.detail}`);
const SLUGS_FACTS: [string, string, RegExp[]][] = [
  ["cmyk-reference", "ISO 12647", [/K = 1 - max\(R, G, B\)/, /280%-320%/, /C=40% M=30% Y=30% K=100%/]],
  [
    "color-accessibility-reference",
    "WCAG 2.1 / 2.2",
    [/4\.5:1 for normal text \(AA\), 3:1 for large text \(AA\), 7:1 for enhanced \(AAA\)/, /SC 1\.4\.1/, /SC 1\.4\.11/, /3:1/],
  ],
  ["color-blindness-reference", "Machado", [/~8% of males/, /~0\.5% of females/, /S-cone/, /Machado 2009/]],
  ["color-gamut-reference", "CSS Color Module Level 4", [/\[0, 1\]/, /OKLCH chroma/, /0\.02/]],
  ["color-harmony-reference", "Color Wheel", [/Complementary \(180°\)/, /Analogous \(±30°\)/, /Triadic \(120°\)/, /150°\/210°/]],
  [
    "color-management-reference",
    "ICC.1:2022",
    [/Lab D50/, /Perceptual, Relative Colorimetric, Saturation, and Absolute Colorimetric/, /sRGB/],
  ],
  ["color-mixing-reference", "CSS Color Module Level 4", [/Gamma sRGB/, /Linear sRGB/, /OKLab \/ OKLCH/]],
  ["color-gradient-reference", "CSS Images Module Level 4", [/0deg points up/, /90deg points right/, /clockwise/, /in oklab/]],
  ["color-design-best-practices", "Checklist", [/~60%/, /~30%/, /~10%/, /greyscale/]],
];
for (const [slug, standardPart, facts] of SLUGS_FACTS) {
  kat(category, slug, "Cited standard, stated facts and live WCAG/CIEDE2000 numbers for #1e90ff", async () => {
    const r = await go(slug, { sampleColor: "#1e90ff" });
    expect(r.standard).toContain(standardPart);
    const text = entryText(r).join("\n");
    for (const f of facts) expect(text).toMatch(f);
    // Hand-computed: dodgerblue luminance 0.2744 -> (1.05)/(0.3244) = 3.24:1 on white.
    expect(r.liveExample.hex).toBe("#1e90ff");
    expect(r.liveExample.rgb).toBe("rgb(30, 144, 255)");
    expect(r.liveExample.wcagContrastOnWhite).toBeCloseTo(3.24, 2);
    expect(r.liveExample.inSrgb).toBe(true);
    expect(r.liveExample.deltaE2000ToWhite).toBeGreaterThan(35);
    expect(r.liveExample.deltaE2000ToWhite).toBeLessThan(42);
  });
}

kat(category, "color-gradient-reference", "0deg points up, 90deg points right, exact stated convention", async () => {
  const ref = await go("color-gradient-reference", { search: "Angle convention" });
  expect(ref.entries).toHaveLength(1);
  expect(ref.entries[0].detail).toBe("0deg points up (to top); 90deg points right (to right); angles increase clockwise.");
});
