/* Output-correctness known-answer tests (Task A04): 80 previously unverified Color tools asserted against
 * independent hand computations and published standards (CSS Color 4, CSS Images 4, CSS Filter Effects 1,
 * IEC 61966-2-1 sRGB, IEC 61966-2-5 Adobe RGB, ITU-R BT.2020, ISO 22028-2 ProPhoto RGB, WCAG 2.x,
 * Machado 2009 & Vienot 1999 CVD matrices, Okabe-Ito CUD, Bootstrap 5.3, W3C Design Tokens, Adobe ASE/ACO). */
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

/** Independent WCAG 2.x relative luminance from a 6-digit hex color (IEC 61966-2-1 transfer). */
function wcagLuminanceHex(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) throw new Error(`Expected hex color, got ${hex}`);
  const lin = (u8: number) => {
    const c = u8 / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = lin(parseInt(m[1], 16));
  const g = lin(parseInt(m[2], 16));
  const b = lin(parseInt(m[3], 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Independent WCAG 2.x contrast ratio from two 6-digit hex colors. */
function wcagContrastHex(a: string, b: string): number {
  const l1 = wcagLuminanceHex(a);
  const l2 = wcagLuminanceHex(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Parses `color(<space> r g b)` into numeric channels. */
function parseColorFn(line: string, space: string): [number, number, number] {
  const m = new RegExp(`^color\\(${space}\\s+([+-]?\\d*\\.?\\d+)\\s+([+-]?\\d*\\.?\\d+)\\s+([+-]?\\d*\\.?\\d+)\\)$`).exec(line.trim());
  if (!m) throw new Error(`Expected color(${space} ...), got "${line}"`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Parses `rgb(r, g, b)` into numeric channels. */
function parseRgbTriple(line: string): [number, number, number] {
  const m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(line.trim());
  if (!m) throw new Error(`Expected rgb(r, g, b), got "${line}"`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Reads raw bytes from a Blob in both Node and jsdom environments. */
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

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

// --------------------------------------------------------------------------- Group 1: Pickers & Generators (8)

kat(category, "color-picker-inspector", "CSS Color 4 dodgerblue and WCAG 2.x luminance on white/black", async () => {
  const blue = await runReport<{
    hex: string;
    bytes: { r: number; g: number; b: number };
    exactCssName: string | null;
    relativeLuminance: number;
    contrastOnWhite: number;
    contrastOnBlack: number;
    bestTextColor: string;
    inSrgb: boolean;
  }>("color-picker-inspector", { color: "#1e90ff" });
  expect(blue.hex).toBe("#1e90ff");
  expect(blue.bytes).toEqual({ r: 30, g: 144, b: 255 });
  expect(blue.exactCssName).toBe("dodgerblue");
  expect(blue.inSrgb).toBe(true);
  // Hand-computed IEC 61966-2-1 luminance of (30, 144, 255) ~= 0.2744 -> 3.24:1 on white, 6.49:1 on black.
  expect(blue.relativeLuminance).toBeCloseTo(0.2744, 3);
  expect(blue.contrastOnWhite).toBeCloseTo(3.24, 1);
  expect(blue.contrastOnBlack).toBeCloseTo(6.49, 1);
  expect(blue.bestTextColor).toBe("#000000");

  const black = await runReport<{
    exactCssName: string | null;
    relativeLuminance: number;
    contrastOnWhite: number;
    contrastOnBlack: number;
    bestTextColor: string;
  }>("color-picker-inspector", { color: "#000000" });
  expect(black.exactCssName).toBe("black");
  expect(black.relativeLuminance).toBe(0);
  expect(black.contrastOnWhite).toBe(21);
  expect(black.contrastOnBlack).toBe(1);
  expect(black.bestTextColor).toBe("#ffffff");
});

kat(category, "oklch-color-picker", "OKLCH achromatic endpoints (L=0/1 C=0) and wide-gamut sRGB detection", async () => {
  const black = await runReport<{ hex: string; bytes: { r: number; g: number; b: number }; inSrgb: boolean }>("oklch-color-picker", {
    lightness: 0,
    chroma: 0,
    hue: 0,
    alpha: 1,
  });
  expect(black.hex).toBe("#000000");
  expect(black.bytes).toEqual({ r: 0, g: 0, b: 0 });
  expect(black.inSrgb).toBe(true);

  const white = await runReport<{ hex: string; bytes: { r: number; g: number; b: number }; inSrgb: boolean }>("oklch-color-picker", {
    lightness: 1,
    chroma: 0,
    hue: 0,
    alpha: 1,
  });
  expect(white.hex).toBe("#ffffff");
  expect(white.bytes).toEqual({ r: 255, g: 255, b: 255 });
  expect(white.inSrgb).toBe(true);

  // OKLCH C=0.4 at L=0.7 H=150 lies far outside the sRGB gamut cube.
  const wide = await runReport<{ hex: string; inSrgb: boolean; gamutNote?: string }>("oklch-color-picker", {
    lightness: 0.7,
    chroma: 0.4,
    hue: 150,
    alpha: 1,
  });
  expect(wide.inSrgb).toBe(false);
  expect(wide.gamutNote).toContain("Outside sRGB");
  expect(wide.hex).toMatch(/^#[0-9a-f]{6}$/);
});

kat(category, "web-safe-color-generator", "216-color web-safe cube invariant (0x33 channel steps) and seed determinism", async () => {
  const first = await runText("web-safe-color-generator", { count: 15, seed: "web-safe-a04", unique: true });
  const second = await runText("web-safe-color-generator", { count: 15, seed: "web-safe-a04", unique: true });
  expect(first).toBe(second);
  const lines = first.split("\n");
  expect(lines).toHaveLength(15);
  expect(new Set(lines).size).toBe(15);
  for (const hex of lines) {
    expect(hex).toMatch(/^#(?:00|33|66|99|cc|ff){3}$/);
  }
});

kat(category, "random-hex-color-generator", "6-digit uppercase hex syntax uniqueness and deterministic seed replay", async () => {
  const first = await runText("random-hex-color-generator", { count: 10, seed: "hex-a04", unique: true, uppercase: true });
  const second = await runText("random-hex-color-generator", { count: 10, seed: "hex-a04", unique: true, uppercase: true });
  const other = await runText("random-hex-color-generator", { count: 10, seed: "hex-other", unique: true, uppercase: true });
  expect(first).toBe(second);
  expect(first).not.toBe(other);
  const lines = first.split("\n");
  expect(lines).toHaveLength(10);
  expect(new Set(lines).size).toBe(10);
  for (const hex of lines) {
    expect(hex).toMatch(/^#[0-9A-F]{6}$/);
  }
});

kat(category, "random-rgb-color-generator", "CSS rgb(r g b) 0-255 integer range and deterministic seed replay", async () => {
  const first = await runText("random-rgb-color-generator", { count: 8, seed: "rgb-a04", unique: true });
  const second = await runText("random-rgb-color-generator", { count: 8, seed: "rgb-a04", unique: true });
  expect(first).toBe(second);
  const lines = first.split("\n");
  expect(lines).toHaveLength(8);
  for (const line of lines) {
    const [r, g, b] = parseRgbTriple(line);
    expect(r).toBeGreaterThanOrEqual(0);
    expect(r).toBeLessThanOrEqual(255);
    expect(g).toBeGreaterThanOrEqual(0);
    expect(g).toBeLessThanOrEqual(255);
    expect(b).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThanOrEqual(255);
  }
});

kat(category, "random-hsl-color-generator", "CSS hsl(h s% l%) channel bounds and deterministic seed replay", async () => {
  const first = await runText("random-hsl-color-generator", { count: 8, seed: "hsl-a04", unique: true });
  const second = await runText("random-hsl-color-generator", { count: 8, seed: "hsl-a04", unique: true });
  expect(first).toBe(second);
  const lines = first.split("\n");
  expect(lines).toHaveLength(8);
  for (const line of lines) {
    const m = /^hsl\(([0-9.]+),\s*([0-9.]+)%,\s*([0-9.]+)%\)$/.exec(line);
    expect(m).not.toBeNull();
    const h = Number(m![1]);
    const s = Number(m![2]);
    const l = Number(m![3]);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThanOrEqual(360);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(100);
    expect(l).toBeGreaterThanOrEqual(0);
    expect(l).toBeLessThanOrEqual(100);
  }
});

kat(category, "seed-based-color-generator", "Deterministic seed replay and web-safe style constraint", async () => {
  const a = await runReport<{ seed: string; colors: string[] }>("seed-based-color-generator", {
    seed: "deterministic-42",
    count: 6,
    style: "web-safe",
    format: "hex",
  });
  const b = await runReport<{ seed: string; colors: string[] }>("seed-based-color-generator", {
    seed: "deterministic-42",
    count: 6,
    style: "web-safe",
    format: "hex",
  });
  const c = await runReport<{ seed: string; colors: string[] }>("seed-based-color-generator", {
    seed: "deterministic-99",
    count: 6,
    style: "web-safe",
    format: "hex",
  });
  expect(a.seed).toBe("deterministic-42");
  expect(a.colors).toHaveLength(6);
  expect(a.colors).toEqual(b.colors);
  expect(a.colors).not.toEqual(c.colors);
  for (const hex of a.colors) {
    expect(hex).toMatch(/^#(?:00|33|66|99|cc|ff){3}$/);
  }
});

kat(category, "color-name-generator", "CSS Color 4 exact named keyword match (rebeccapurple) and achromatic White/Black", async () => {
  const purple = await runReport<{ names: { hex: string; nearestCssName: string; nearestCssDistance: number }[] }>("color-name-generator", {
    color: "#663399",
  });
  expect(purple.names[0].hex).toBe("#663399");
  expect(purple.names[0].nearestCssName).toBe("rebeccapurple");
  expect(purple.names[0].nearestCssDistance).toBe(0);

  const white = await runReport<{ names: { descriptiveName: string; nearestCssName: string; nearestCssDistance: number }[] }>(
    "color-name-generator",
    { color: "#ffffff" },
  );
  expect(white.names[0].descriptiveName).toBe("White");
  expect(white.names[0].nearestCssName).toBe("white");
  expect(white.names[0].nearestCssDistance).toBe(0);

  const black = await runReport<{ names: { descriptiveName: string; nearestCssName: string }[] }>("color-name-generator", {
    color: "#000000",
  });
  expect(black.names[0].descriptiveName).toBe("Black");
  expect(black.names[0].nearestCssName).toBe("black");
});

// --------------------------------------------------------------------------- Group 2: Converters (5)

kat(category, "universal-color-converter", "Exact multi-space definitions for pure red (#ff0000) and white (#ffffff)", async () => {
  const res = await runReport<{ count: number; results: Record<string, string>[] }>("universal-color-converter", {
    input: "#ff0000\n#ffffff",
  });
  expect(res.count).toBe(2);
  expect(res.results[0].hex).toBe("#ff0000");
  expect(res.results[0].rgb).toBe("rgb(255, 0, 0)");
  expect(res.results[0].hsl).toBe("hsl(0, 100%, 50%)");
  expect(res.results[0].hsv).toBe("hsv(0, 100%, 100%)");
  expect(res.results[0].hwb).toBe("hwb(0 0% 0%)");
  expect(res.results[0].cmyk).toBe("cmyk(0%, 100%, 100%, 0%)");
  expect(res.results[0].name).toBe("red");

  expect(res.results[1].hex).toBe("#ffffff");
  expect(res.results[1].rgb).toBe("rgb(255, 255, 255)");
  expect(res.results[1].hsl).toBe("hsl(0, 0%, 100%)");
  expect(res.results[1].hwb).toBe("hwb(0 100% 0%)");
  expect(res.results[1].cmyk).toBe("cmyk(0%, 0%, 0%, 0%)");
  expect(res.results[1].oklab).toBe("oklab(1 0 0)");
  expect(res.results[1].name).toBe("white");
});

kat(category, "adobe-rgb-converter", "IEC 61966-2-5 Adobe RGB primaries (shared sRGB red/blue rays) and 563/256 gamma", async () => {
  const fwd = (
    await runText("adobe-rgb-converter", {
      input: "#000000\n#ffffff\n#ff0000\n#0000ff",
      direction: "srgb-to-adobe-rgb",
    })
  ).split("\n");
  expect(fwd[0]).toBe("color(a98-rgb 0 0 0)");
  expect(fwd[1]).toBe("color(a98-rgb 1 1 1)");
  // sRGB and Adobe RGB share red (0.64, 0.33) and blue (0.15, 0.06) primaries and D65 white:
  // Y_sRGB_R / Y_A98_R = 0.212639 / 0.297345 = 0.715126; 0.715126^(256/563) = 0.85859; G = B = 0.
  const [rr, rg, rb] = parseColorFn(fwd[2], "a98-rgb");
  expect(rr).toBeCloseTo(0.8586, 3);
  expect(rg).toBeCloseTo(0, 4);
  expect(rb).toBeCloseTo(0, 4);
  // Y_sRGB_B / Y_A98_B = 0.072192 / 0.075291 = 0.95884; 0.95884^(256/563) = 0.98107; R = G = 0.
  const [br, bg, bb] = parseColorFn(fwd[3], "a98-rgb");
  expect(br).toBeCloseTo(0, 4);
  expect(bg).toBeCloseTo(0, 4);
  expect(bb).toBeCloseTo(0.9811, 3);

  const rev = (
    await runText("adobe-rgb-converter", {
      input: "0 0 0\n1 1 1\n0.8586 0 0",
      direction: "adobe-rgb-to-srgb",
    })
  ).split("\n");
  expect(rev).toEqual(["rgb(0, 0, 0)", "rgb(255, 255, 255)", "rgb(255, 0, 0)"]);
});

kat(category, "rec2020-color-converter", "ITU-R BT.2020 linear matrix and OETF transfer for sRGB red and neutral endpoints", async () => {
  const fwd = (
    await runText("rec2020-color-converter", {
      input: "#000000\n#ffffff\n#ff0000",
      direction: "srgb-to-rec2020",
    })
  ).split("\n");
  expect(fwd[0]).toBe("color(rec2020 0 0 0)");
  expect(fwd[1]).toBe("color(rec2020 1 1 1)");
  // Linear BT.2020 of sRGB red = (0.627404, 0.069097, 0.016391) -> OETF (0.79198, 0.23097, 0.07376).
  const [r, g, b] = parseColorFn(fwd[2], "rec2020");
  expect(r).toBeCloseTo(0.792, 3);
  expect(g).toBeCloseTo(0.231, 3);
  expect(b).toBeCloseTo(0.0738, 3);

  const rev = (
    await runText("rec2020-color-converter", {
      input: "0 0 0\n1 1 1\n0.79198 0.23097 0.07376",
      direction: "rec2020-to-srgb",
    })
  ).split("\n");
  expect(rev[0]).toBe("rgb(0, 0, 0)");
  expect(rev[1]).toBe("rgb(255, 255, 255)");
  const [sr, sg, sb] = parseRgbTriple(rev[2]);
  expect(sr).toBe(255);
  expect(sg).toBeLessThanOrEqual(1);
  expect(sb).toBeLessThanOrEqual(1);
});

kat(category, "prophoto-rgb-converter", "ISO 22028-2 ProPhoto RGB D50 Bradford transform and gamma 1.8", async () => {
  const fwd = (
    await runText("prophoto-rgb-converter", {
      input: "#000000\n#ffffff\n#ff0000",
      direction: "srgb-to-prophoto",
    })
  ).split("\n");
  expect(fwd[0]).toBe("color(prophoto-rgb 0 0 0)");
  expect(fwd[1]).toBe("color(prophoto-rgb 1 1 1)");
  // CSS Color 4 ProPhoto RGB of sRGB red: linear (0.5293, 0.0984, 0.0169)^(1/1.8) ~= (0.7023, 0.2758, 0.1036).
  const [r, g, b] = parseColorFn(fwd[2], "prophoto-rgb");
  expect(r).toBeCloseTo(0.7023, 2);
  expect(g).toBeCloseTo(0.2758, 2);
  expect(b).toBeCloseTo(0.1036, 2);

  const rev = (
    await runText("prophoto-rgb-converter", {
      input: "0 0 0\n1 1 1",
      direction: "prophoto-to-srgb",
    })
  ).split("\n");
  expect(rev).toEqual(["rgb(0, 0, 0)", "rgb(255, 255, 255)"]);
});

kat(category, "color-temperature-to-rgb", "Tanner Helland black-body curve fit at 1000 K 1900 K 6600 K and 12000 K", async () => {
  const res = await runReport<{ results: { kelvin: number; hex: string }[] }>("color-temperature-to-rgb", {
    input: "1000\n1900\n6600\n12000",
    format: "hex",
  });
  // Hand-evaluated Tanner Helland equations:
  // 1000K (t=10): R=255, G=round(99.4708*ln(10)-161.1196)=68 (0x44), B=0 -> #ff4400.
  expect(res.results[0]).toMatchObject({ kelvin: 1000, hex: "#ff4400" });
  // 1900K (t=19): R=255, G=round(99.4708*ln(19)-161.1196)=132 (0x84), B=0 -> #ff8400.
  expect(res.results[1]).toMatchObject({ kelvin: 1900, hex: "#ff8400" });
  // 6600K (t=66): R=255, G=clamped 255, B=255 -> #ffffff.
  expect(res.results[2]).toMatchObject({ kelvin: 6600, hex: "#ffffff" });
  // 12000K (t=120): R=round(329.6987*60^-0.133205)=191 (0xbf), B=255.
  expect(res.results[3].kelvin).toBe(12000);
  const coolHex = res.results[3].hex;
  expect(parseInt(coolHex.slice(1, 3), 16)).toBe(191);
  expect(parseInt(coolHex.slice(5, 7), 16)).toBe(255);

  await expect(runReport("color-temperature-to-rgb", { input: "500" })).rejects.toThrow();
});

// --------------------------------------------------------------------------- Group 3: Palettes (10)

kat(category, "bootstrap-color-palette-generator", "Bootstrap 5.3 tint-color/shade-color sRGB mix on #0000ff", async () => {
  const res = await runReport<{ colors: { name: string; hex: string }[] }>("bootstrap-color-palette-generator", {
    color: "#0000ff",
  });
  const byName = Object.fromEntries(res.colors.map((c) => [c.name, c.hex]));
  // Exact 20% sRGB steps toward #ffffff / #000000 (0.2 * 255 = 51 = 0x33):
  expect(byName["100"]).toBe("#ccccff");
  expect(byName["200"]).toBe("#9999ff");
  expect(byName["300"]).toBe("#6666ff");
  expect(byName["400"]).toBe("#3333ff");
  expect(byName["500"]).toBe("#0000ff");
  expect(byName["600"]).toBe("#0000cc");
  expect(byName["700"]).toBe("#000099");
  expect(byName["800"]).toBe("#000066");
  expect(byName["900"]).toBe("#000033");
  expect(byName["bg-subtle"]).toBe("#ccccff");
  expect(byName["border-subtle"]).toBe("#9999ff");
  expect(byName["text-emphasis"]).toBe("#000066");
});

kat(category, "monochromatic-color-palette-generator", "HSL monochromatic lightness ladder [25% 40% 55% 70% 85%] on pure red", async () => {
  const res = await runReport<{ count: number; hexList: string[] }>("monochromatic-color-palette-generator", {
    color: "#ff0000",
    space: "hsl",
    count: 5,
  });
  expect(res.count).toBe(5);
  // Exact HSL(0, 100%, L) values at L=25% (#800000), 40% (#cc0000), 70% (#ff6666).
  expect(res.hexList[0]).toBe("#800000");
  expect(res.hexList[1]).toBe("#cc0000");
  expect(res.hexList[3]).toBe("#ff6666");
  // Strictly increasing luminance across the 5-step ladder.
  const lums = res.hexList.map(wcagLuminanceHex);
  for (let i = 1; i < lums.length; i++) {
    expect(lums[i]).toBeGreaterThan(lums[i - 1]);
  }
});

kat(category, "custom-color-palette-builder", "Semantic deduplication luminance sort and WCAG contrast on white/black", async () => {
  const res = await runReport<{
    count: number;
    hexList: string[];
    contrast: { hex: string; onWhite: number; onBlack: number }[];
  }>("custom-color-palette-builder", {
    colors: "#ffffff\n#000000\nblack\n#ff0000",
    removeDuplicates: true,
    sort: "luminance",
    autoName: true,
  });
  expect(res.count).toBe(3);
  expect(res.hexList).toEqual(["#000000", "#ff0000", "#ffffff"]);
  expect(res.contrast[0]).toEqual({ hex: "#000000", onWhite: 21, onBlack: 1 });
  expect(res.contrast[2]).toEqual({ hex: "#ffffff", onWhite: 1, onBlack: 21 });
});

kat(category, "color-palette-editor", "Duplicate removal reversal name prefixing and OKLCH lightness shift", async () => {
  const res = await runReport<{ count: number; hexList: string[]; colors: { name: string; hex: string }[] }>("color-palette-editor", {
    palette: "#ff0000\n#00ff00\n#ff0000\n#0000ff",
    removeDuplicates: true,
    reverse: true,
    namePrefix: "swatch",
  });
  expect(res.count).toBe(3);
  expect(res.hexList).toEqual(["#0000ff", "#00ff00", "#ff0000"]);
  expect(res.colors.map((c) => c.name)).toEqual(["swatch-1", "swatch-2", "swatch-3"]);

  const lighter = await runReport<{ hexList: string[] }>("color-palette-editor", {
    palette: "#404040",
    lightness: 20,
  });
  expect(wcagLuminanceHex(lighter.hexList[0])).toBeGreaterThan(wcagLuminanceHex("#404040"));
});

kat(category, "color-palette-comparison", "CIEDE2000 identity (dE=0) and black-to-white exact distance (dE=100)", async () => {
  const same = await runReport<{ averageNearestDeltaE: number; onlyInA: string[]; onlyInB: string[] }>("color-palette-comparison", {
    paletteA: "#000000\n#ffffff",
    paletteB: "#ffffff\n#000000",
  });
  expect(same.averageNearestDeltaE).toBe(0);
  expect(same.onlyInA).toEqual([]);
  expect(same.onlyInB).toEqual([]);

  const opp = await runReport<{
    matches: { from: string; nearest: string; deltaE2000: number; similar: boolean }[];
    onlyInA: string[];
    onlyInB: string[];
  }>("color-palette-comparison", {
    paletteA: "#000000",
    paletteB: "#ffffff",
    threshold: 2.3,
  });
  expect(opp.matches[0]).toEqual({ from: "#000000", nearest: "#ffffff", deltaE2000: 100, similar: false });
  expect(opp.onlyInA).toEqual(["#000000"]);
  expect(opp.onlyInB).toEqual(["#ffffff"]);
});

kat(category, "color-palette-sorter", "WCAG luminance ascending/descending and hex lexicographic order", async () => {
  const asc = await runReport<{ hexList: string[] }>("color-palette-sorter", {
    palette: "#ffffff\n#000000\n#808080",
    by: "luminance",
    descending: false,
  });
  expect(asc.hexList).toEqual(["#000000", "#808080", "#ffffff"]);

  const desc = await runReport<{ hexList: string[] }>("color-palette-sorter", {
    palette: "#ffffff\n#000000\n#808080",
    by: "luminance",
    descending: true,
  });
  expect(desc.hexList).toEqual(["#ffffff", "#808080", "#000000"]);
});

kat(category, "color-palette-randomizer", "Fisher-Yates zero-jitter permutation invariant and seed reproducibility", async () => {
  const input = "#ff0000\n#00ff00\n#0000ff\n#ffff00";
  const a = await runReport<{ hexList: string[] }>("color-palette-randomizer", { palette: input, seed: "shuffle-1", jitter: 0 });
  const b = await runReport<{ hexList: string[] }>("color-palette-randomizer", { palette: input, seed: "shuffle-1", jitter: 0 });
  expect(a.hexList).toEqual(b.hexList);
  expect([...a.hexList].sort()).toEqual(["#0000ff", "#00ff00", "#ff0000", "#ffff00"]);
});

kat(category, "color-palette-merger", "Multi-palette separator merge exact deduplication and luminance sort", async () => {
  const res = await runReport<{
    inputPalettes: number;
    before: number;
    removedDuplicates: number;
    count: number;
    hexList: string[];
  }>("color-palette-merger", {
    palettes: "#ffffff\n#000000\n---\n#000000\n#808080",
    threshold: 0,
    sort: "luminance",
  });
  expect(res.inputPalettes).toBe(2);
  expect(res.before).toBe(4);
  expect(res.removedDuplicates).toBe(1);
  expect(res.count).toBe(3);
  expect(res.hexList).toEqual(["#000000", "#808080", "#ffffff"]);
});

kat(category, "tailwind-css-color-palette-generator", "11-step 50-950 scale preserving base color and monotonic lightness", async () => {
  const res = await runReport<{ count: number; colors: { name: string; hex: string }[]; tailwindConfig: string }>(
    "tailwind-css-color-palette-generator",
    { color: "#3b82f6" },
  );
  expect(res.count).toBe(11);
  expect(res.colors.map((c) => c.name)).toEqual(["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"]);
  expect(res.colors.some((c) => c.hex === "#3b82f6")).toBe(true);
  expect(res.tailwindConfig).toContain("500:");
  const lums = res.colors.map((c) => wcagLuminanceHex(c.hex));
  for (let i = 1; i < lums.length; i++) {
    expect(lums[i]).toBeLessThan(lums[i - 1]);
  }
});

kat(
  category,
  "material-design-color-palette-generator",
  "14-step Material Design 2 scale (50-900 + A100-A700) anchored at 500",
  async () => {
    const res = await runReport<{ count: number; colors: { name: string; hex: string }[] }>("material-design-color-palette-generator", {
      color: "#2196f3",
    });
    expect(res.count).toBe(14);
    const byKey = Object.fromEntries(res.colors.map((c) => [c.name, c.hex]));
    expect(byKey["500"]).toBe("#2196f3");
    expect(Object.keys(byKey)).toEqual([
      "50",
      "100",
      "200",
      "300",
      "400",
      "500",
      "600",
      "700",
      "800",
      "900",
      "A100",
      "A200",
      "A400",
      "A700",
    ]);
    const baseKeys = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"];
    const lums = baseKeys.map((k) => wcagLuminanceHex(byKey[k]));
    for (let i = 1; i < lums.length; i++) {
      expect(lums[i]).toBeLessThan(lums[i - 1]);
    }
  },
);

// --------------------------------------------------------------------------- Group 4: Gradients (12)

kat(category, "css-gradient-generator", "CSS Images 4 linear and conic gradient syntax with oklch interpolation clause", async () => {
  const lin = await runReport<{ css: string; declaration: string; stops: { hex: string; position: number }[] }>("css-gradient-generator", {
    type: "linear",
    stops: "#ff0000\n#0000ff",
    angle: 135,
  });
  expect(lin.css).toBe("linear-gradient(135deg, #ff0000, #0000ff)");
  expect(lin.declaration).toBe("background: linear-gradient(135deg, #ff0000, #0000ff);");
  expect(lin.stops).toEqual([
    { hex: "#ff0000", position: 0 },
    { hex: "#0000ff", position: 100 },
  ]);

  const conic = await runReport<{ css: string }>("css-gradient-generator", {
    type: "conic",
    stops: "#ff0000\n#0000ff",
    angle: 90,
    position: "top right",
    interpolation: "oklch",
  });
  expect(conic.css).toBe("conic-gradient(from 90deg at top right in oklch shorter hue, #ff0000, #0000ff)");
});

kat(category, "linear-gradient-generator", "CSS Images 4 linear-gradient explicit stop percentages and oklab space", async () => {
  const res = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("linear-gradient-generator", {
    stops: "#ff0000 0%\n#00ff00 50%\n#0000ff 100%",
    angle: 45,
    interpolation: "oklab",
  });
  expect(res.css).toBe("linear-gradient(45deg in oklab, #ff0000 0%, #00ff00 50%, #0000ff 100%)");
  expect(res.stops).toEqual([
    { hex: "#ff0000", position: 0 },
    { hex: "#00ff00", position: 50 },
    { hex: "#0000ff", position: 100 },
  ]);
});

kat(category, "radial-gradient-generator", "CSS Images 4 radial-gradient circle shape and position prelude", async () => {
  const res = await runReport<{ css: string }>("radial-gradient-generator", {
    stops: "#ffffff\n#000000",
    shape: "circle",
    position: "top left",
  });
  expect(res.css).toBe("radial-gradient(circle at top left, #ffffff, #000000)");
});

kat(category, "conic-gradient-generator", "CSS Images 4 conic-gradient start angle position and equal 3-stop resolution", async () => {
  const res = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("conic-gradient-generator", {
    stops: "#ff0000\n#00ff00\n#0000ff",
    angle: 180,
    position: "bottom left",
  });
  expect(res.css).toBe("conic-gradient(from 180deg at bottom left, #ff0000, #00ff00, #0000ff)");
  expect(res.stops).toEqual([
    { hex: "#ff0000", position: 0 },
    { hex: "#00ff00", position: 50 },
    { hex: "#0000ff", position: 100 },
  ]);
});

kat(category, "repeating-linear-gradient-generator", "CSS repeating-linear-gradient 0%..repeatLength% stop assignment", async () => {
  const res = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("repeating-linear-gradient-generator", {
    stops: "#000000\n#ffffff",
    angle: 45,
    repeatLength: 20,
  });
  expect(res.css).toBe("repeating-linear-gradient(45deg, #000000 0%, #ffffff 20%)");
  expect(res.stops).toEqual([
    { hex: "#000000", position: 0 },
    { hex: "#ffffff", position: 20 },
  ]);
});

kat(category, "repeating-radial-gradient-generator", "CSS repeating-radial-gradient circle shape and 10% repeat period", async () => {
  const res = await runReport<{ css: string }>("repeating-radial-gradient-generator", {
    stops: "#000000\n#ffffff",
    shape: "circle",
    repeatLength: 10,
  });
  expect(res.css).toBe("repeating-radial-gradient(circle, #000000 0%, #ffffff 10%)");
});

kat(category, "repeating-conic-gradient-generator", "CSS repeating-conic-gradient start angle and 25% repeat period", async () => {
  const res = await runReport<{ css: string }>("repeating-conic-gradient-generator", {
    stops: "#000000\n#ffffff",
    angle: 90,
    repeatLength: 25,
  });
  expect(res.css).toBe("repeating-conic-gradient(from 90deg, #000000 0%, #ffffff 25%)");
});

kat(category, "transparent-gradient-generator", "Same-RGB zero-alpha stop to avoid premultiplied grey fringe", async () => {
  const out = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("transparent-gradient-generator", {
    color: "#1e90ff",
    fade: "out",
    angle: 180,
    format: "rgba",
  });
  expect(out.css).toBe("linear-gradient(180deg, rgba(30, 144, 255, 1) 0%, rgba(30, 144, 255, 0) 100%)");
  expect(out.stops).toEqual([
    { hex: "#1e90ff", position: 0 },
    { hex: "#1e90ff00", position: 100 },
  ]);

  const both = await runReport<{ css: string; previewCss: string; stops: { hex: string; position: number }[] }>(
    "transparent-gradient-generator",
    {
      color: "#ff0000",
      fade: "both",
      angle: 90,
    },
  );
  const expectedFade = "linear-gradient(90deg, #ff000000 0%, #ff0000 50%, #ff000000 100%)";
  expect(both.css).toBe(expectedFade);
  expect(both.previewCss).toBe(expectedFade);
  expect(both.stops).toEqual([
    { hex: "#ff000000", position: 0 },
    { hex: "#ff0000", position: 50 },
    { hex: "#ff000000", position: 100 },
  ]);
});

kat(category, "gradient-reverser", "Exact stop-order mirror and 100-p position reflection keeping angle", async () => {
  const res = await runReport<{ css: string; stops: { hex: string; position: number }[] }>("gradient-reverser", {
    gradient: "linear-gradient(90deg, #ff0000 10%, #0000ff 80%)",
  });
  expect(res.css).toBe("linear-gradient(90deg, #0000ff 20%, #ff0000 90%)");
  expect(res.stops).toEqual([
    { hex: "#0000ff", position: 20 },
    { hex: "#ff0000", position: 90 },
  ]);
});

kat(category, "gradient-angle-calculator", "CSS Images 3/4 magic-corners angle atan2(h w) and gradient line length", async () => {
  // For w=400, h=200, "to top right" is perpendicular to the TL-BR diagonal:
  // A = atan2(200, 400) = 26.565deg; L = |400*sin(A)| + |200*cos(A)| = 800/sqrt(5) = 357.77px.
  const corner = await runReport<{ angleDegrees: number; cssValue: string; gradientLinePx: number }>("gradient-angle-calculator", {
    mode: "keyword",
    keyword: "to top right",
    width: 400,
    height: 200,
  });
  expect(corner.angleDegrees).toBe(26.565);
  expect(corner.cssValue).toBe("26.57deg");
  expect(corner.gradientLinePx).toBe(357.77);

  const right = await runReport<{
    angleDegrees: number;
    gradientLinePx: number;
    svgCoordinatesObjectBoundingBox: { x1: number; y1: number; x2: number; y2: number };
  }>("gradient-angle-calculator", {
    mode: "keyword",
    keyword: "to right",
    width: 400,
    height: 200,
  });
  expect(right.angleDegrees).toBe(90);
  expect(right.gradientLinePx).toBe(400);
  expect(right.svgCoordinatesObjectBoundingBox).toEqual({ x1: 0, y1: 0.5, x2: 1, y2: 0.5 });

  // Screen-space diagonal (0,0) -> (100,100) points down-right = 135deg; L on 200x200 = 200*sqrt(2) = 282.84.
  const pts = await runReport<{ angleDegrees: number; gradientLinePx: number }>("gradient-angle-calculator", {
    mode: "points",
    x1: 0,
    y1: 0,
    x2: 100,
    y2: 100,
    width: 200,
    height: 200,
  });
  expect(pts.angleDegrees).toBe(135);
  expect(pts.gradientLinePx).toBe(282.84);
});

kat(category, "gradient-color-extractor", "CSS gradient parser angle interpolation space and auto-spaced stops", async () => {
  const res = await runReport<{
    type: string;
    angleDegrees: number;
    interpolation: string;
    stops: { hex: string; position: number }[];
  }>("gradient-color-extractor", {
    gradient: "linear-gradient(135deg in oklab, #ff0000, #00ff00, #0000ff)",
  });
  expect(res.type).toBe("linear");
  expect(res.angleDegrees).toBe(135);
  expect(res.interpolation).toBe("oklab");
  expect(res.stops.map((s) => ({ hex: s.hex, position: s.position }))).toEqual([
    { hex: "#ff0000", position: 0 },
    { hex: "#00ff00", position: 50 },
    { hex: "#0000ff", position: 100 },
  ]);
});

kat(category, "gradient-interpolation-tool", "sRGB vs srgb-linear midpoint (0.5 linear -> IEC 61966-2-1 #bcbcbc)", async () => {
  const srgb = await runReport<{ samples: { position: number; value: string }[] }>("gradient-interpolation-tool", {
    gradient: "linear-gradient(#000000, #ffffff)",
    positions: "0, 50, 100",
    format: "hex",
  });
  expect(srgb.samples.map((s) => s.value)).toEqual(["#000000", "#808080", "#ffffff"]);

  // Linear midpoint 0.5 encoded to sRGB: 1.055 * 0.5^(1/2.4) - 0.055 = 0.73536 -> round(187.52) = 188 = 0xbc.
  const linear = await runReport<{ samples: { position: number; value: string }[] }>("gradient-interpolation-tool", {
    gradient: "linear-gradient(#000000, #ffffff)",
    positions: "50",
    interpolation: "srgb-linear",
    format: "hex",
  });
  expect(linear.samples[0].value).toBe("#bcbcbc");
});

// --------------------------------------------------------------------------- Group 5: Mixing & Adjustment (17)

kat(category, "cmyk-color-mixer", "Naive device CMYK linear ink average on cyan+yellow and black+white", async () => {
  // Cyan (100,0,0,0) + Yellow (0,0,100,0) at 50% -> CMYK (50,0,50,0) -> RGB (0.5, 1.0, 0.5) -> #80ff80.
  const cy = await runReport<{ result: string; cmyk: number[] }>("cmyk-color-mixer", {
    colorA: "#00ffff",
    colorB: "#ffff00",
    ratio: 50,
    format: "hex",
  });
  expect(cy.cmyk).toEqual([50, 0, 50, 0]);
  expect(cy.result).toBe("#80ff80");

  // Black (0,0,0,100) + White (0,0,0,0) at 50% -> CMYK (0,0,0,50) -> #808080.
  const bw = await runReport<{ result: string; cmyk: number[] }>("cmyk-color-mixer", {
    colorA: "#000000",
    colorB: "#ffffff",
    ratio: 50,
    format: "hex",
  });
  expect(bw.cmyk).toEqual([0, 0, 0, 50]);
  expect(bw.result).toBe("#808080");
});

kat(category, "color-interpolation-tool", "5-step sRGB linear ramp between #000000 and #ffffff (quarter steps)", async () => {
  const res = await runReport<{ steps: number; values: string[] }>("color-interpolation-tool", {
    colors: "#000000\n#ffffff",
    steps: 5,
    space: "rgb",
    format: "hex",
  });
  expect(res.steps).toBe(5);
  // 0, 63.75->64 (0x40), 127.5->128 (0x80), 191.25->191 (0xbf), 255 (0xff).
  expect(res.values).toEqual(["#000000", "#404040", "#808080", "#bfbfbf", "#ffffff"]);
});

kat(category, "color-tone-generator", "sRGB mixing toward mid-grey #808080 at 50% and 100%", async () => {
  const res = await runReport<{ kind: string; values: string[] }>("color-tone-generator", {
    color: "#000000",
    steps: 2,
    maxPercent: 100,
    space: "rgb",
    format: "hex",
  });
  expect(res.kind).toBe("tone");
  // 50% of 128 = 64 (#404040); 100% of 128 = 128 (#808080).
  expect(res.values).toEqual(["#404040", "#808080"]);
});

kat(category, "color-brightness-adjuster", "Additive sRGB channel shift (+0.2 on exact fifths and clamping at 1.0)", async () => {
  // #336699 = (51,102,153)/255 = (0.2, 0.4, 0.6); +0.2 -> (0.4, 0.6, 0.8) = #6699cc.
  const res = await runReport<{ results: { hex: string }[] }>("color-brightness-adjuster", {
    colors: "#336699\n#ffffff",
    amount: 20,
    format: "hex",
  });
  expect(res.results.map((r) => r.hex)).toEqual(["#6699cc", "#ffffff"]);
});

kat(category, "color-contrast-adjuster", "Centered sRGB contrast formula (v - 0.5)*(1 + a/100) + 0.5", async () => {
  // At -50% (factor 0.5): 1.0 -> 0.75 (#bfbfbf), 0.0 -> 0.25 (#404040).
  const half = await runReport<{ results: { hex: string }[] }>("color-contrast-adjuster", {
    colors: "#ffffff\n#000000",
    amount: -50,
    format: "hex",
  });
  expect(half.results.map((r) => r.hex)).toEqual(["#bfbfbf", "#404040"]);

  // At -100% (factor 0): every color collapses to 0.5 (#808080).
  const flat = await runReport<{ results: { hex: string }[] }>("color-contrast-adjuster", {
    colors: "#ffffff\n#000000",
    amount: -100,
    format: "hex",
  });
  expect(flat.results.map((r) => r.hex)).toEqual(["#808080", "#808080"]);
});

kat(category, "color-saturation-adjuster", "HSL multiplicative saturation scaling (0% collapses to grey and 2x saturates)", async () => {
  const zero = await runReport<{ results: { hex: string }[] }>("color-saturation-adjuster", {
    colors: "#ff0000",
    amount: -100,
    space: "hsl",
    format: "hex",
  });
  expect(zero.results[0].hex).toBe("#808080");

  // hsl(0, 50%, 50%) at +100% doubles saturation from 50% to 100% -> pure red #ff0000.
  const boosted = await runReport<{ results: { hex: string }[] }>("color-saturation-adjuster", {
    colors: "hsl(0, 50%, 50%)",
    amount: 100,
    space: "hsl",
    format: "hex",
  });
  expect(boosted.results[0].hex).toBe("#ff0000");
});

kat(category, "color-hue-adjuster", "HSL hue wheel rotation (+120 deg green +180 deg cyan +240 deg blue)", async () => {
  const g = await runReport<{ results: { hex: string }[] }>("color-hue-adjuster", {
    colors: "#ff0000",
    amount: 120,
    space: "hsl",
    format: "hex",
  });
  const c = await runReport<{ results: { hex: string }[] }>("color-hue-adjuster", {
    colors: "#ff0000",
    amount: 180,
    space: "hsl",
    format: "hex",
  });
  const b = await runReport<{ results: { hex: string }[] }>("color-hue-adjuster", {
    colors: "#ff0000",
    amount: 240,
    space: "hsl",
    format: "hex",
  });
  expect(g.results[0].hex).toBe("#00ff00");
  expect(c.results[0].hex).toBe("#00ffff");
  expect(b.results[0].hex).toBe("#0000ff");
});

kat(category, "color-lightness-adjuster", "HSL additive lightness shift (+50% -> #ffffff and -50% -> #000000 from L=50%)", async () => {
  const up = await runReport<{ results: { hex: string }[] }>("color-lightness-adjuster", {
    colors: "#000000\n#ff0000",
    amount: 50,
    space: "hsl",
    format: "hex",
  });
  expect(up.results.map((r) => r.hex)).toEqual(["#808080", "#ffffff"]);

  const down = await runReport<{ results: { hex: string }[] }>("color-lightness-adjuster", {
    colors: "#ff0000",
    amount: -50,
    space: "hsl",
    format: "hex",
  });
  expect(down.results[0].hex).toBe("#000000");
});

kat(category, "color-opacity-adjuster", "Alpha set mode (50% -> 0x80) and multiply mode (0.5 * 50% -> 0x40)", async () => {
  const setMode = await runReport<{ results: { output: string; hex: string }[] }>("color-opacity-adjuster", {
    colors: "#1e90ff",
    amount: 50,
    mode: "set",
    format: "hex8",
  });
  expect(setMode.results[0].output).toBe("#1e90ff80");
  expect(setMode.results[0].hex).toBe("#1e90ff80");

  const mulMode = await runReport<{ results: { output: string; hex: string }[] }>("color-opacity-adjuster", {
    colors: "rgba(255, 0, 0, 0.5)",
    amount: 50,
    mode: "multiply",
    format: "hex8",
  });
  expect(mulMode.results[0].output).toBe("#ff000040");
  expect(mulMode.results[0].hex).toBe("#ff000040");
});

kat(
  category,
  "color-exposure-adjuster",
  "Linear-light 2^EV stop scaling with IEC 61966-2-1 sRGB encoding (-1 EV #bcbcbc -2 EV #898989)",
  async () => {
    // White (linear 1.0) * 2^-1 = 0.5 -> sRGB 187.52 -> 188 (#bcbcbc); black stays #000000.
    const minus1 = await runReport<{ results: { hex: string }[] }>("color-exposure-adjuster", {
      colors: "#ffffff\n#000000",
      amount: -1,
      format: "hex",
    });
    expect(minus1.results.map((r) => r.hex)).toEqual(["#bcbcbc", "#000000"]);

    // White (linear 1.0) * 2^-2 = 0.25 -> sRGB 136.96 -> 137 (#898989).
    const minus2 = await runReport<{ results: { hex: string }[] }>("color-exposure-adjuster", {
      colors: "#ffffff",
      amount: -2,
      format: "hex",
    });
    expect(minus2.results[0].hex).toBe("#898989");
  },
);

kat(category, "complementary-color-finder", "180-degree HSL complement on primary red green and blue", async () => {
  const red = await runReport<{ hex: string }>("complementary-color-finder", { color: "#ff0000", space: "hsl" });
  const green = await runReport<{ hex: string }>("complementary-color-finder", { color: "#00ff00", space: "hsl" });
  const blue = await runReport<{ hex: string }>("complementary-color-finder", { color: "#0000ff", space: "hsl" });
  expect(red.hex).toBe("#00ffff");
  expect(green.hex).toBe("#ff00ff");
  expect(blue.hex).toBe("#ffff00");
});

kat(category, "opposite-color-finder", "RGB 255-c channel inverse and OKLab L/a/b negation on neutral endpoints", async () => {
  // #1e90ff (30, 144, 255) -> (225, 111, 0) = #e16f00.
  const blue = await runReport<{ rgbInverse: string }>("opposite-color-finder", { color: "#1e90ff", format: "hex" });
  expect(blue.rgbInverse).toBe("#e16f00");

  const black = await runReport<{ rgbInverse: string; oklabOpposite: string }>("opposite-color-finder", {
    color: "#000000",
    format: "hex",
  });
  expect(black.rgbInverse).toBe("#ffffff");
  expect(black.oklabOpposite).toBe("#ffffff");
});

kat(category, "desaturate-color-tool", "HSL saturation reduction s*(1 - a/100) by 50% (#bf4040) and 100% (#808080)", async () => {
  const half = await runReport<{ results: { hex: string }[] }>("desaturate-color-tool", {
    colors: "#ff0000",
    amount: 50,
    space: "hsl",
    format: "hex",
  });
  // HSL(0, 50%, 50%) -> RGB (0.75, 0.25, 0.25) -> (191, 64, 64) = #bf4040.
  expect(half.results[0].hex).toBe("#bf4040");

  const full = await runReport<{ results: { hex: string }[] }>("desaturate-color-tool", {
    colors: "#ff0000",
    amount: 100,
    space: "hsl",
    format: "hex",
  });
  expect(full.results[0].hex).toBe("#808080");
});

kat(category, "lighten-color-tool", "HSL relative lightness move toward white l + (1-l)*a/100", async () => {
  // #ff0000 (L=0.5) + 50% of remaining 0.5 -> L=0.75 -> RGB (1, 0.5, 0.5) = #ff8080.
  const mid = await runReport<{ results: { hex: string }[] }>("lighten-color-tool", {
    colors: "#ff0000",
    amount: 50,
    space: "hsl",
    format: "hex",
  });
  expect(mid.results[0].hex).toBe("#ff8080");

  const max = await runReport<{ results: { hex: string }[] }>("lighten-color-tool", {
    colors: "#ff0000",
    amount: 100,
    space: "hsl",
    format: "hex",
  });
  expect(max.results[0].hex).toBe("#ffffff");
});

kat(category, "darken-color-tool", "HSL relative lightness move toward black l*(1 - a/100)", async () => {
  // #ff0000 (L=0.5) * 0.5 -> L=0.25 -> RGB (0.5, 0, 0) = #800000.
  const mid = await runReport<{ results: { hex: string }[] }>("darken-color-tool", {
    colors: "#ff0000",
    amount: 50,
    space: "hsl",
    format: "hex",
  });
  expect(mid.results[0].hex).toBe("#800000");

  const min = await runReport<{ results: { hex: string }[] }>("darken-color-tool", {
    colors: "#ff0000",
    amount: 100,
    space: "hsl",
    format: "hex",
  });
  expect(min.results[0].hex).toBe("#000000");
});

kat(category, "transparent-color-generator", "Exact 8-bit alpha byte mapping (0% 25% 50% 75% 100% -> 00 40 80 bf ff)", async () => {
  const res = await runReport<{ results: { alphaPercent: number; hex8: string; rgba: string }[] }>("transparent-color-generator", {
    color: "#ff0000",
    alphas: "0, 25, 50, 75, 100",
  });
  expect(res.results.map((r) => r.hex8)).toEqual(["#ff000000", "#ff000040", "#ff000080", "#ff0000bf", "#ff0000ff"]);
  expect(res.results.map((r) => r.rgba)).toEqual([
    "rgba(255, 0, 0, 0)",
    "rgba(255, 0, 0, 0.25)",
    "rgba(255, 0, 0, 0.5)",
    "rgba(255, 0, 0, 0.75)",
    "rgba(255, 0, 0, 1)",
  ]);
});

kat(category, "tints-and-shades-generator", "Exact sRGB 50% tint shade and tone midpoints", async () => {
  const both = await runReport<{ tints: string[]; shades: string[]; tones: string[] }>("tints-and-shades-generator", {
    color: "#0000ff",
    steps: 1,
    mode: "both",
    space: "rgb",
    format: "hex",
  });
  expect(both.tints).toEqual(["#8080ff"]);
  expect(both.shades).toEqual(["#000080"]);
  expect(both.tones).toEqual([]);

  const tones = await runReport<{ tones: string[] }>("tints-and-shades-generator", {
    color: "#000000",
    steps: 1,
    mode: "tones",
    space: "rgb",
    format: "hex",
  });
  expect(tones.tones).toEqual(["#404040"]);
});

// --------------------------------------------------------------------------- Group 6: Accessibility (10)

kat(category, "accessible-text-color-finder", "WCAG 2.x maximum 21:1 text contrast on pure black and pure white", async () => {
  const onBlack = await runReport<{ recommended: { hex: string; contrastRatio: number; passes: boolean } }>(
    "accessible-text-color-finder",
    { fixedColor: "#000000", target: "7" },
  );
  expect(onBlack.recommended).toMatchObject({ hex: "#ffffff", contrastRatio: 21, passes: true });

  const onWhite = await runReport<{ recommended: { hex: string; contrastRatio: number; passes: boolean } }>(
    "accessible-text-color-finder",
    { fixedColor: "#ffffff", target: "7" },
  );
  expect(onWhite.recommended).toMatchObject({ hex: "#000000", contrastRatio: 21, passes: true });
});

kat(
  category,
  "accessible-background-color-finder",
  "WCAG 2.x maximum 21:1 background contrast for pure white and pure black text",
  async () => {
    const forWhite = await runReport<{ recommended: { hex: string; contrastRatio: number; passes: boolean } }>(
      "accessible-background-color-finder",
      { fixedColor: "#ffffff", target: "7" },
    );
    expect(forWhite.recommended).toMatchObject({ hex: "#000000", contrastRatio: 21, passes: true });

    const forBlack = await runReport<{ recommended: { hex: string; contrastRatio: number; passes: boolean } }>(
      "accessible-background-color-finder",
      { fixedColor: "#000000", target: "7" },
    );
    expect(forBlack.recommended).toMatchObject({ hex: "#ffffff", contrastRatio: 21, passes: true });
  },
);

kat(category, "accessible-color-generator", "Independent WCAG 2.x contrast verification >= 4.5 on white and >= 7 on black", async () => {
  const aa = await runReport<{ colors: { hex: string; contrastRatio: number }[] }>("accessible-color-generator", {
    background: "#ffffff",
    hue: 220,
    target: "4.5",
    count: 4,
    seed: "a04-aa",
  });
  expect(aa.colors).toHaveLength(4);
  for (const c of aa.colors) {
    expect(wcagContrastHex(c.hex, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  }

  const aaa = await runReport<{ colors: { hex: string; contrastRatio: number }[] }>("accessible-color-generator", {
    background: "#000000",
    hue: 160,
    target: "7",
    count: 4,
    seed: "a04-aaa",
  });
  expect(aaa.colors).toHaveLength(4);
  for (const c of aaa.colors) {
    expect(wcagContrastHex(c.hex, "#000000")).toBeGreaterThanOrEqual(7);
  }
});

kat(category, "accessible-color-palette-generator", "All 6 semantic roles independently verified >= WCAG AAA 7:1 on white", async () => {
  const res = await runReport<{ palette: { role: string; hex: string; contrastRatio: number; passes: boolean }[] }>(
    "accessible-color-palette-generator",
    { base: "#38bdf8", background: "#ffffff", target: "7" },
  );
  expect(res.palette.map((p) => p.role)).toEqual(["primary", "secondary", "accent", "success", "warning", "danger"]);
  for (const entry of res.palette) {
    expect(entry.passes).toBe(true);
    expect(wcagContrastHex(entry.hex, "#ffffff")).toBeGreaterThanOrEqual(7);
  }
});

kat(
  category,
  "protanopia-simulator",
  "Machado (2009) and Vienot (1999) linear-sRGB protanopia matrices and neutral invariance",
  async () => {
    // Machado protan on #0000ff: linear [0, 0.099216, 1] -> sRGB #0059ff; neutral #808080 invariant.
    const machado = await runReport<{ results: { original: string; simulated: string; deltaE2000: number }[] }>("protanopia-simulator", {
      colors: "#0000ff\n#808080",
      severity: 1,
      method: "machado",
    });
    expect(machado.results[0].simulated).toBe("#0059ff");
    expect(machado.results[1].simulated).toBe("#808080");
    expect(machado.results[1].deltaE2000).toBe(0);

    // Vienot protan on #ff0000: linear [0.11238, 0.11238, 0.00401] -> sRGB #5e5e0d (R == G dichromatic plane).
    const vienot = await runReport<{ results: { simulated: string }[] }>("protanopia-simulator", {
      colors: "#ff0000",
      severity: 1,
      method: "vienot",
    });
    expect(vienot.results[0].simulated).toBe("#5e5e0d");
  },
);

kat(
  category,
  "deuteranopia-simulator",
  "Vienot (1999) and Machado (2009) linear-sRGB deuteranopia matrices and neutral invariance",
  async () => {
    // Vienot deutan on #ff0000: linear [0.29275, 0.29275, 0] -> sRGB #939300.
    const vienot = await runReport<{ results: { simulated: string }[] }>("deuteranopia-simulator", {
      colors: "#ff0000",
      severity: 1,
      method: "vienot",
    });
    expect(vienot.results[0].simulated).toBe("#939300");

    // Machado deutan on #00ff00: linear [0.860646, 0.672501, 0.04294] -> sRGB #efd63a; #808080 invariant.
    const machado = await runReport<{ results: { simulated: string; deltaE2000: number }[] }>("deuteranopia-simulator", {
      colors: "#00ff00\n#808080",
      severity: 1,
      method: "machado",
    });
    expect(machado.results[0].simulated).toBe("#efd63a");
    expect(machado.results[1].simulated).toBe("#808080");
    expect(machado.results[1].deltaE2000).toBe(0);
  },
);

kat(category, "tritanopia-simulator", "Machado (2009) linear-sRGB tritanopia matrix on red blue and neutral grey", async () => {
  // Machado tritan: #ff0000 -> linear [1, 0, 0.004733] -> #ff000f; #0000ff -> linear [0, 0.147602, 0.3039] -> #006b96.
  const res = await runReport<{ results: { simulated: string; deltaE2000: number }[] }>("tritanopia-simulator", {
    colors: "#ff0000\n#0000ff\n#808080",
    severity: 1,
    method: "machado",
  });
  expect(res.results[0].simulated).toBe("#ff000f");
  expect(res.results[1].simulated).toBe("#006b96");
  expect(res.results[2].simulated).toBe("#808080");
  expect(res.results[2].deltaE2000).toBe(0);
});

kat(
  category,
  "achromatopsia-simulator",
  "Rec. 709 linear-light luminance projection on sRGB primaries (#7f7f7f #dcdcdc #4c4c4c)",
  async () => {
    // Linear Y: R=0.2126729 -> #7f7f7f (127); G=0.7151522 -> #dcdcdc (220); B=0.072175 -> #4c4c4c (76).
    const res = await runReport<{ results: { simulated: string }[] }>("achromatopsia-simulator", {
      colors: "#ff0000\n#00ff00\n#0000ff\n#ffffff",
      severity: 1,
    });
    expect(res.results.map((r) => r.simulated)).toEqual(["#7f7f7f", "#dcdcdc", "#4c4c4c", "#ffffff"]);
  },
);

kat(
  category,
  "color-blindness-friendly-palette-generator",
  "Published Okabe-Ito (2008) CUD and Paul Tol (2021) Muted hex palettes",
  async () => {
    const okabe = await runReport<{ colors: { name: string; hex: string }[]; minSimulatedDeltaE2000: number }>(
      "color-blindness-friendly-palette-generator",
      { preset: "okabe-ito", count: 6 },
    );
    expect(okabe.colors.map((c) => c.hex)).toEqual(["#e69f00", "#56b4e9", "#009e73", "#f0e442", "#0072b2", "#d55e00"]);
    expect(okabe.minSimulatedDeltaE2000).toBeGreaterThan(5);

    const tol = await runReport<{ colors: { hex: string }[] }>("color-blindness-friendly-palette-generator", {
      preset: "paul-tol-muted",
      count: 4,
    });
    expect(tol.colors.map((c) => c.hex)).toEqual(["#332288", "#88ccee", "#44aa99", "#117733"]);
  },
);

kat(
  category,
  "color-accessibility-report-generator",
  "WCAG 2.x directed pair matrix including #767676 AA boundary (4.54:1 on white)",
  async () => {
    // 3 colors -> 3*2 = 6 directed pairs:
    // #000/#fff (21:1, AA+AAA x2), #767676/#fff (4.54:1, AA only x2), #767676/#000 (4.62:1, AA only x2).
    const res = await runReport<{
      colorCount: number;
      pairCount: number;
      passingAA: number;
      passingAAA: number;
      passingLargeAA: number;
      pairs: { fg: string; bg: string; ratio: number; aa: boolean; aaa: boolean }[];
    }>("color-accessibility-report-generator", {
      colors: "#000000\n#ffffff\n#767676",
    });
    expect(res.colorCount).toBe(3);
    expect(res.pairCount).toBe(6);
    expect(res.passingAA).toBe(6);
    expect(res.passingAAA).toBe(2);
    expect(res.passingLargeAA).toBe(6);
    const greyOnWhite = res.pairs.find((p) => p.fg === "#767676" && p.bg === "#ffffff");
    expect(greyOnWhite).toMatchObject({ ratio: 4.54, aa: true, aaa: false });
  },
);

// --------------------------------------------------------------------------- Group 8: CSS & Frontend (6)

kat(category, "css-color-parser", "CSS Color 4 rgba() and display-p3 parsing mode alpha and sRGB gamut flag", async () => {
  const rgba = await runReport<{ parsedMode: string; alpha: number; inSrgb: boolean; srgbHex: string }>("css-color-parser", {
    color: "rgba(30, 144, 255, 0.5)",
  });
  expect(rgba.parsedMode).toBe("rgb");
  expect(rgba.alpha).toBe(0.5);
  expect(rgba.inSrgb).toBe(true);
  expect(rgba.srgbHex).toBe("#1e90ff80");

  const p3 = await runReport<{ parsedMode: string; inSrgb: boolean }>("css-color-parser", {
    color: "color(display-p3 1 0 0)",
  });
  expect(p3.parsedMode).toBe("p3");
  expect(p3.inSrgb).toBe(false);
});

kat(category, "css-color-formatter", "CSS Color 4 modern space-separated rgb() and legacy hsl() formatting", async () => {
  const modern = await runText("css-color-formatter", {
    colors: "#ff0000\n#00ff00",
    format: "rgb",
    modernSyntax: true,
  });
  expect(modern).toBe("rgb(255 0 0)\nrgb(0 255 0)\n");

  const legacyHsl = await runText("css-color-formatter", {
    colors: "#ff0000\n#00ff00",
    format: "hsl",
    modernSyntax: false,
  });
  expect(legacyHsl).toBe("hsl(0, 100%, 50%)\nhsl(120, 100%, 50%)\n");
});

kat(category, "css-color-variable-generator", "CSS custom properties block with sanitized prefix and selector", async () => {
  const css = await runText("css-color-variable-generator", {
    colors: "primary: #ff0000\naccent: #0000ff",
    prefix: "brand",
    selector: ":root",
    format: "hex",
  });
  expect(css).toBe(":root {\n  --brand-primary: #ff0000;\n  --brand-accent: #0000ff;\n}\n");
});

kat(
  category,
  "css-filter-to-hex-approximation-tool",
  "W3C Filter Effects Level 1 invert grayscale sepia and brightness matrices",
  async () => {
    const inv = await runReport<{ approximateHex: string }>("css-filter-to-hex-approximation-tool", {
      filter: "invert(100%)",
      base: "#1e90ff",
    });
    expect(inv.approximateHex).toBe("#e16f00");

    // W3C grayscale(1): 0.2126 * 255 = 54.21 -> 54 (0x36).
    const gray = await runReport<{ approximateHex: string }>("css-filter-to-hex-approximation-tool", {
      filter: "grayscale(100%)",
      base: "#ff0000",
    });
    expect(gray.approximateHex).toBe("#363636");

    // W3C sepia(1) on #808080 (128/255): R=173 (0xad), G=154 (0x9a), B=120 (0x78).
    const sep = await runReport<{ approximateHex: string }>("css-filter-to-hex-approximation-tool", {
      filter: "sepia(100%)",
      base: "#808080",
    });
    expect(sep.approximateHex).toBe("#ad9a78");

    const br = await runReport<{ approximateHex: string }>("css-filter-to-hex-approximation-tool", {
      filter: "brightness(50%)",
      base: "#ffffff",
    });
    expect(br.approximateHex).toBe("#808080");
  },
);

kat(
  category,
  "svg-color-replacer",
  "Cross-notation SVG fill/stroke color replacement (#hex and rgb()) preserving other fills",
  async () => {
    const out = await runText("svg-color-replacer", {
      svg: '<svg><rect fill="#2563eb"/><circle stroke="rgb(37, 99, 235)"/><path fill="#ef4444"/></svg>',
      fromColor: "#2563eb",
      toColor: "#10b981",
    });
    expect(out).toBe('<svg><rect fill="#10b981"/><circle stroke="#10b981"/><path fill="#ef4444"/></svg>');
  },
);

kat(
  category,
  "shadcn-theme-color-generator",
  "shadcn/ui bare HSL tokens WCAG primary-foreground contrast and :root/.dark scopes",
  async () => {
    // #ff0000 has WCAG contrast 5.25:1 against black vs 4.00:1 against white -> black foreground (0 0% 0%).
    const light = await runText("shadcn-theme-color-generator", { primary: "#ff0000", dark: false });
    expect(light).toContain(":root {");
    expect(light).toContain("--background: 0 0% 100%;");
    expect(light).toContain("--primary: 0 100% 50%;");
    expect(light).toContain("--primary-foreground: 0 0% 0%;");

    // #0000ff has WCAG contrast 8.59:1 against white vs 2.44:1 against black -> white foreground (0 0% 100%).
    const dark = await runText("shadcn-theme-color-generator", { primary: "#0000ff", dark: true });
    expect(dark).toContain(".dark {");
    expect(dark).toContain("--primary: 240 100% 50%;");
    expect(dark).toContain("--primary-foreground: 0 0% 100%;");
  },
);

// --------------------------------------------------------------------------- Group 10: Analysis & Comparison (7)

kat(category, "color-comparison-tool", "CIE76 CIE94 CIEDE2000 and WCAG contrast for identical and black/white pairs", async () => {
  const same = await runReport<{ deltaE76: number; deltaE94: number; deltaE2000: number; contrastRatio: number }>("color-comparison-tool", {
    colorA: "#2563eb",
    colorB: "#2563eb",
  });
  expect(same).toMatchObject({ deltaE76: 0, deltaE94: 0, deltaE2000: 0, contrastRatio: 1 });

  const bw = await runReport<{ deltaE76: number; deltaE94: number; deltaE2000: number; contrastRatio: number; meaning: string }>(
    "color-comparison-tool",
    { colorA: "#000000", colorB: "#ffffff" },
  );
  expect(bw).toMatchObject({
    deltaE76: 100,
    deltaE94: 100,
    deltaE2000: 100,
    contrastRatio: 21,
    meaning: "colours are clearly different",
  });
});

kat(category, "color-distance-calculator", "Hand-computed Euclidean RGB Redmean weighted RGB and CIEDE2000 distances", async () => {
  // #000000 vs #ffffff: Euclidean = 255*sqrt(3) = 441.673; Redmean = sqrt((8 + 255/256)*255^2) = 764.834; dE2000 = 100.
  const bw = await runReport<{ srgbEuclidean: number; redmeanWeightedRgb: number; ciede2000: number }>("color-distance-calculator", {
    colorA: "#000000",
    colorB: "#ffffff",
  });
  expect(bw.srgbEuclidean).toBe(441.673);
  expect(bw.redmeanWeightedRgb).toBe(764.834);
  expect(bw.ciede2000).toBe(100);

  // #ff0000 vs #000000: Euclidean = 255; Redmean = 255*sqrt(2 + 127.5/256) = 403.033.
  const rb = await runReport<{ srgbEuclidean: number; redmeanWeightedRgb: number }>("color-distance-calculator", {
    colorA: "#ff0000",
    colorB: "#000000",
  });
  expect(rb.srgbEuclidean).toBe(255);
  expect(rb.redmeanWeightedRgb).toBe(403.033);
});

kat(category, "color-brightness-calculator", "YIQ (299R+587G+114B)/1000 and HSP weighted RMS brightness formulas", async () => {
  // #ff0000: YIQ = 255*0.299 = 76.245 -> 76.25; HSP = 255*sqrt(0.299) = 139.436 -> 139.44.
  const res = await runReport<{
    results: { hex: string; perceivedBrightnessYiq: number; hspBrightness: number; oklchLightness: number }[];
  }>("color-brightness-calculator", {
    colors: "#ff0000\n#ffffff\n#000000",
  });
  expect(res.results[0]).toMatchObject({ hex: "#ff0000", perceivedBrightnessYiq: 76.25, hspBrightness: 139.44 });
  expect(res.results[1]).toEqual({ hex: "#ffffff", perceivedBrightnessYiq: 255, hspBrightness: 255, oklchLightness: 1 });
  expect(res.results[2]).toEqual({ hex: "#000000", perceivedBrightnessYiq: 0, hspBrightness: 0, oklchLightness: 0 });
});

kat(category, "color-hue-calculator", "Exact HSL hue angles (0 60 120 180 240 300 deg) of the 6 RGB cube corners", async () => {
  const res = await runReport<{ results: { hex: string; hslHueDeg: number }[] }>("color-hue-calculator", {
    colors: "#ff0000\n#ffff00\n#00ff00\n#00ffff\n#0000ff\n#ff00ff",
  });
  expect(res.results.map((r) => r.hslHueDeg)).toEqual([0, 60, 120, 180, 240, 300]);
});

kat(category, "color-gamut-checker", "Nested RGB gamut hierarchy (sRGB inside Display P3 inside Rec.2020 inside ProPhoto)", async () => {
  // Note: pure Display P3 red (1,0,0) lies ~0.0017 outside the Rec.2020 R-G chord; (0.98,0.05,0.05) is out of sRGB and inside P3/Rec.2020/ProPhoto.
  const res = await runReport<{
    results: { srgb: boolean; displayP3: boolean; a98Rgb: boolean; rec2020: boolean; prophotoRgb: boolean }[];
  }>("color-gamut-checker", {
    colors: "#1e90ff\ncolor(display-p3 0.98 0.05 0.05)\ncolor(rec2020 0.05 0.98 0.05)",
  });
  expect(res.results[0]).toMatchObject({ srgb: true, displayP3: true, a98Rgb: true, rec2020: true, prophotoRgb: true });
  expect(res.results[1]).toMatchObject({ srgb: false, displayP3: true, rec2020: true, prophotoRgb: true });
  expect(res.results[2]).toMatchObject({ srgb: false, displayP3: false, a98Rgb: false, rec2020: true, prophotoRgb: true });
});

kat(category, "color-gamut-mapping-tool", "In-gamut no-op Display P3 red sRGB clip (#ff0000) and CSS Color 4 OKLCH map", async () => {
  const clipped = await runReport<{
    results: { wasOutOfSrgb: boolean; action: string; mappedHex: string; deltaE2000: number }[];
  }>("color-gamut-mapping-tool", {
    colors: "#1e90ff\ncolor(display-p3 1 0 0)",
    policy: "clip",
  });
  expect(clipped.results[0]).toMatchObject({ wasOutOfSrgb: false, action: "none", mappedHex: "#1e90ff", deltaE2000: 0 });
  // Linear Display P3 (1,0,0) -> unbounded linear sRGB (1.2249, -0.0420, -0.0196) -> clipped to (1,0,0) = #ff0000.
  expect(clipped.results[1]).toMatchObject({ wasOutOfSrgb: true, action: "clip", mappedHex: "#ff0000" });

  const mapped = await runReport<{
    results: { wasOutOfSrgb: boolean; action: string; mappedHex: string; deltaE2000: number }[];
  }>("color-gamut-mapping-tool", {
    colors: "color(display-p3 1 0 0)",
    policy: "map",
  });
  expect(mapped.results[0].wasOutOfSrgb).toBe(true);
  expect(mapped.results[0].action).toBe("css-gamut-map");
  expect(mapped.results[0].mappedHex).toMatch(/^#[0-9a-f]{6}$/);
  expect(mapped.results[0].deltaE2000).toBeGreaterThan(0);
});

kat(category, "color-duplicate-remover", "Cross-format semantic deduplication (#ff0000 == red == rgb(255 0 0))", async () => {
  const res = await runReport<{
    inputCount: number;
    uniqueCount: number;
    removedCount: number;
    duplicates: { hex: string; count: number }[];
    cleanedHexList: string[];
  }>("color-duplicate-remover", {
    colors: "#ff0000\n#00ff00\nred\nrgb(255, 0, 0)\n#0000ff",
    tolerance: 0,
  });
  expect(res.inputCount).toBe(5);
  expect(res.uniqueCount).toBe(3);
  expect(res.removedCount).toBe(2);
  expect(res.duplicates).toEqual([{ hex: "#ff0000", count: 3 }]);
  expect(res.cleanedHexList).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
});

// --------------------------------------------------------------------------- Group 12: Palette Import & Export (5)

kat(
  category,
  "color-palette-to-adobe-swatch-exchange",
  "Adobe ASE v1.0 big-endian binary header UTF-16BE name and RGB float32",
  async () => {
    const file = await runFile("color-palette-to-adobe-swatch-exchange", {
      colors: "Red: #ff0000\nBlue: #0000ff",
      name: "primary",
    });
    expect(file.filename).toBe("primary.ase");
    const bytes = await blobBytes(file.blob);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // ASE header: "ASEF" signature, version 1.0, block count = 2.
    expect(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])).toBe("ASEF");
    expect(dv.getUint16(4, false)).toBe(1);
    expect(dv.getUint16(6, false)).toBe(0);
    expect(dv.getUint32(8, false)).toBe(2);
    // Block 1 ("Red", #ff0000): type 0x0001, nameLen 4 (UTF-16BE "Red\0"), model "RGB ", floats (1, 0, 0).
    expect(dv.getUint16(12, false)).toBe(0x0001);
    expect(dv.getUint32(14, false)).toBe(28);
    expect(dv.getUint16(18, false)).toBe(4);
    expect(dv.getUint16(20, false)).toBe("R".charCodeAt(0));
    expect(dv.getUint16(26, false)).toBe(0);
    expect(String.fromCharCode(bytes[28], bytes[29], bytes[30], bytes[31])).toBe("RGB ");
    expect(dv.getFloat32(32, false)).toBeCloseTo(1, 5);
    expect(dv.getFloat32(36, false)).toBeCloseTo(0, 5);
    expect(dv.getFloat32(40, false)).toBeCloseTo(0, 5);
  },
);

kat(category, "color-palette-to-adobe-color-table", "Photoshop ACO v1+v2 big-endian binary 16-bit RGB channels and v2 header", async () => {
  const file = await runFile("color-palette-to-adobe-color-table", {
    colors: "Red: #ff0000\nGreen: #00ff00",
    name: "swatch",
  });
  expect(file.filename).toBe("swatch.aco");
  const bytes = await blobBytes(file.blob);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Version 1 section: version=1, count=2, RGB space=0, 16-bit channels 0..65535.
  expect(dv.getUint16(0, false)).toBe(1);
  expect(dv.getUint16(2, false)).toBe(2);
  expect(dv.getUint16(4, false)).toBe(0);
  expect(dv.getUint16(6, false)).toBe(65535);
  expect(dv.getUint16(8, false)).toBe(0);
  expect(dv.getUint16(10, false)).toBe(0);
  expect(dv.getUint16(14, false)).toBe(0);
  expect(dv.getUint16(16, false)).toBe(0);
  expect(dv.getUint16(18, false)).toBe(65535);
  expect(dv.getUint16(20, false)).toBe(0);
  // Version 2 section starts at byte 24 (4 + 2*10): version=2, count=2.
  expect(dv.getUint16(24, false)).toBe(2);
  expect(dv.getUint16(26, false)).toBe(2);
});

kat(category, "adobe-swatch-exchange-importer", "Independent hand-built ASE v1.0 RGB and GRAY binary swatch decoding", async () => {
  // Hand-build a 2-block ASE v1.0 binary buffer directly from the Adobe ASE specification:
  // Block 1: "Red\0" (4 units = 8B), "RGB ", float32(1, 0, 0), type 2 -> bodyLen = 28, total = 34B.
  // Block 2: "MidGray\0" (8 units = 16B), "GRAY", float32(0.5), type 2 -> bodyLen = 28, total = 34B.
  const buf = new Uint8Array(12 + 34 + 34);
  const dv = new DataView(buf.buffer);
  buf.set([0x41, 0x53, 0x45, 0x46], 0); // "ASEF"
  dv.setUint16(4, 1, false);
  dv.setUint16(6, 0, false);
  dv.setUint32(8, 2, false);

  let o = 12;
  dv.setUint16(o, 0x0001, false);
  dv.setUint32(o + 2, 28, false);
  dv.setUint16(o + 6, 4, false);
  for (const [i, ch] of ["R", "e", "d", "\0"].entries()) dv.setUint16(o + 8 + i * 2, ch.charCodeAt(0), false);
  buf.set([0x52, 0x47, 0x42, 0x20], o + 16); // "RGB "
  dv.setFloat32(o + 20, 1.0, false);
  dv.setFloat32(o + 24, 0.0, false);
  dv.setFloat32(o + 28, 0.0, false);
  dv.setUint16(o + 32, 2, false);

  o = 46;
  dv.setUint16(o, 0x0001, false);
  dv.setUint32(o + 2, 28, false);
  dv.setUint16(o + 6, 8, false);
  for (const [i, ch] of ["M", "i", "d", "G", "r", "a", "y", "\0"].entries()) dv.setUint16(o + 8 + i * 2, ch.charCodeAt(0), false);
  buf.set([0x47, 0x52, 0x41, 0x59], o + 24); // "GRAY"
  dv.setFloat32(o + 28, 0.5, false);
  dv.setUint16(o + 32, 2, false);

  const res = await runReport<{ format: string; count: number; colors: { name: string; hex: string }[] }>(
    "adobe-swatch-exchange-importer",
    { base64: toBase64(buf) },
  );
  expect(res.format).toBe("ase");
  expect(res.count).toBe(2);
  expect(res.colors).toEqual([
    { name: "Red", hex: "#ff0000" },
    { name: "MidGray", hex: "#808080" },
  ]);
});

kat(category, "adobe-color-table-importer", "Independent hand-built Photoshop ACO v1+v2 binary swatch decoding", async () => {
  // Hand-build ACO v1+v2 for 2 colors: "Green" (0, 65535, 0) and "Blue" (0, 0, 65535).
  // v1: 4 + 2*10 = 24B. v2 header: 4B. v2 entry 1 ("Green\0", 6 units=12B): 14+12=26B. v2 entry 2 ("Blue\0", 5 units=10B): 14+10=24B.
  const buf = new Uint8Array(24 + 4 + 26 + 24);
  const dv = new DataView(buf.buffer);
  dv.setUint16(0, 1, false);
  dv.setUint16(2, 2, false);
  // v1 entries
  dv.setUint16(4, 0, false);
  dv.setUint16(8, 65535, false);
  dv.setUint16(14, 0, false);
  dv.setUint16(20, 65535, false);
  // v2 header
  dv.setUint16(24, 2, false);
  dv.setUint16(26, 2, false);
  // v2 entry 1: Green
  let o = 28;
  dv.setUint16(o, 0, false);
  dv.setUint16(o + 4, 65535, false);
  dv.setUint32(o + 10, 6, false);
  for (const [i, ch] of ["G", "r", "e", "e", "n", "\0"].entries()) dv.setUint16(o + 14 + i * 2, ch.charCodeAt(0), false);
  // v2 entry 2: Blue
  o = 54;
  dv.setUint16(o, 0, false);
  dv.setUint16(o + 6, 65535, false);
  dv.setUint32(o + 10, 5, false);
  for (const [i, ch] of ["B", "l", "u", "e", "\0"].entries()) dv.setUint16(o + 14 + i * 2, ch.charCodeAt(0), false);

  const res = await runReport<{ format: string; count: number; colors: { name: string; hex: string }[] }>("adobe-color-table-importer", {
    base64: toBase64(buf),
  });
  expect(res.format).toBe("aco");
  expect(res.count).toBe(2);
  expect(res.colors).toEqual([
    { name: "Green", hex: "#00ff00" },
    { name: "Blue", hex: "#0000ff" },
  ]);
});

kat(category, "color-palette-to-design-tokens", "W3C Design Tokens Format Module ($value and $type color schema)", async () => {
  const jsonText = await runText("color-palette-to-design-tokens", {
    colors: "Primary: #ff0000\nSurface: #ffffff",
    name: "brand",
  });
  const doc = JSON.parse(jsonText) as Record<string, Record<string, { $value: string; $type: string }>>;
  expect(doc).toEqual({
    color: {
      primary: { $value: "#ff0000", $type: "color" },
      surface: { $value: "#ffffff", $type: "color" },
    },
  });
});
