/* Group 1: pickers and generators (25 tools). */
import type { Opts } from "../../shared/opts";
import type { ReportData } from "../../shared/report";
import { generateColor, STYLES, type Style } from "../core/generate";
import { describeColor, hexList, inspect, swatches } from "../core/kit";
import { apcaContrast, contrastRatio, harmonyColors, oklchOf, fromOklch, wcagLevels } from "../core/metrics";
import {
  boolOpt,
  colorOpt,
  countOpt,
  formatOpt,
  formatOptions,
  makeTool,
  modernOpt,
  numOpt,
  precisionOpt,
  randomSource,
  readColor,
  seedOpt,
  sel,
  textOpt,
  textOut,
  upperOpt,
  type ColorOption,
  type ColorTool,
} from "../core/spec";
import { bad, formatColor, nearestNamed, round, tryParse, type Col, type FormatId } from "../core/space";

const FMT: ColorOption[] = [precisionOpt, upperOpt, modernOpt];
/** Same hue and chroma, lightness stepped from near-white to near-black. */
const lightnessRamp = (c: Col, n: number): Col[] => {
  const { c: chroma, h } = oklchOf(c);
  return Array.from({ length: n }, (_, i) => fromOklch(0.97 - (0.9 * i) / (n - 1), chroma, h));
};
const ONE: [Record<string, unknown>, Record<string, unknown>] = [
  { color: "#1e90ff" },
  { color: "oklch(0.7 0.25 150)", precision: 3, modernSyntax: true },
];

/** Channel-slider pickers: numbers in, every format out. */
function channelPicker(
  channels: { name: string; min: number; max: number; def: number }[],
  build: (v: number[], o: Opts) => Col,
  examples: ColorTool["examples"],
  extra: ColorOption[] = [],
): ColorTool {
  return makeTool(
    [...channels.map((c) => numOpt(c.name, c.def, c.min, c.max)), ...extra, ...FMT],
    (o) =>
      inspect(
        build(
          channels.map((c) => o.num(c.name, c.def, c.min, c.max)),
          o,
        ),
        o,
      ),
    examples,
  );
}

const shortHexColor = (o: Opts): Col => {
  const raw = (o.str("hex", "#1e90ff", true, null, 20) ?? "").trim();
  const c = tryParse(raw, "hex");
  if (!c || !/^#?[0-9a-fA-F]{3,8}$/.test(raw))
    throw bad("INVALID_COLOR", `"${raw.slice(0, 20)}" is not a hex colour (3, 4, 6 or 8 digits).`);
  return c;
};

// ----------------------------------------------------------------------------------------------------------------- random

interface RandomSpec {
  style: Style;
  fixedFormat?: FormatId;
}
function randomTool({ style, fixedFormat }: RandomSpec, defCount = 8): ColorTool {
  return makeTool(
    [countOpt(defCount, 1000), ...(fixedFormat ? [] : [formatOpt("format", "hex")]), seedOpt, boolOpt("unique", true), ...FMT],
    (o) => {
      const count = o.int("count", defCount, 1, 1000);
      const fmt =
        fixedFormat ?? (o.choice("format", ["hex", "rgb", "hsl", "oklch", "lab", "display-p3", "cmyk", "hsv", "hwb"], "hex") as FormatId);
      const seed = o.str("seed", null);
      const src = randomSource(seed);
      const f = formatOptions(o);
      const out: string[] = [];
      const cols: Col[] = [];
      const seen = new Set<string>();
      let guard = 0;
      while (out.length < count && guard++ < count * 40) {
        const c = generateColor(style, src.next);
        const text = formatColor(c, fmt, f).text;
        const key = formatColor(c, "hex").text;
        if (o.bool("unique", true) && seen.has(key)) continue;
        seen.add(key);
        out.push(text);
        cols.push(c);
      }
      return textOut(out.join("\n"), `random-${style}-colors.txt`, "text/plain", {
        count: out.length,
        style,
        seeded: src.seeded,
        format: fmt,
      });
    },
    [
      { count: 5, seed: "demo" },
      { count: 12, format: "oklch", seed: "brand-2026", precision: 3 },
    ],
  );
}

const seedBased = makeTool(
  [textOpt("seed", "shadowtools", true), countOpt(5, 100), sel("style", STYLES, "any"), formatOpt("format", "hex"), ...FMT],
  (o) => {
    const seed = o.str("seed", "", true) ?? "";
    const src = randomSource(seed);
    const style = o.choice<Style>("style", STYLES, "any");
    const fmt = o.choice("format", ["hex", "rgb", "hsl", "oklch", "lab", "display-p3", "cmyk", "hsv", "hwb"], "hex") as FormatId;
    const cols = Array.from({ length: o.int("count", 5, 1, 100) }, () => generateColor(style, src.next));
    const f = formatOptions(o);
    return {
      seed,
      algorithm: "mulberry32 seeded from the UTF-16 text of the seed",
      note: "The same seed, style and count always give the same colours.",
      swatches: swatches(cols),
      colors: cols.map((c) => formatColor(c, fmt, f).text),
    } satisfies ReportData;
  },
  [
    { seed: "Sokha Chan", count: 4 },
    { seed: "avatar-42", count: 6, style: "pastel", format: "oklch", precision: 3 },
  ],
);

const colorNameGenerator = makeTool(
  [colorOpt("color", "#e9967a", false), seedOpt, countOpt(1, 12), ...FMT],
  (o) => {
    const inputs: Col[] = [];
    const txt = o.str("color", "");
    if (o.str("seed", null) || !txt) {
      const src = randomSource(o.str("seed", null));
      const n = o.int("count", 1, 1, 12);
      for (let i = 0; i < n; i++) inputs.push(generateColor("any", src.next));
    } else inputs.push(readColor(o));
    return {
      names: inputs.map((c) => ({
        hex: formatColor(c, "hex").text,
        descriptiveName: describeColor(c),
        nearestCssName: nearestNamed(c)[0].name,
        nearestCssDistance: nearestNamed(c)[0].distance,
        closestThree: nearestNamed(c, 3).map((n) => n.name),
      })),
      swatches: swatches(inputs),
      note: "Descriptive names are generated from OKLCH lightness, chroma and hue; CSS names are the 148 standard keywords.",
    } satisfies ReportData;
  },
  [{ color: "#e9967a" }, { color: "", seed: "names", count: 4 }],
);

/** Advanced picker: the inspection report plus a lightness ramp, the hue harmonies and a contrast check against a second colour. */
const advancedPicker = makeTool(
  [colorOpt(), colorOpt("compareWith", "#ffffff", false), numOpt("rampSteps", 9, 3, 21), ...FMT],
  (o) => {
    const c = readColor(o);
    const report = inspect(c, o);
    const ramp = lightnessRamp(c, o.int("rampSteps", 9, 3, 21));
    report.lightnessRamp = { swatches: swatches(ramp), hex: hexList(ramp) };
    report.harmonies = Object.fromEntries(
      (["complementary", "triadic", "analogous", "split-complementary"] as const).map((h) => [h, hexList(harmonyColors(c, h, "oklch"))]),
    );
    const other = o.str("compareWith", null);
    if (other) {
      const b = readColor(o, "compareWith", "compareWith");
      const ratio = contrastRatio(c, b);
      report.contrast = {
        against: formatColor(b, "hex").text,
        ratio: round(ratio, 2),
        wcag: wcagLevels(ratio),
        apcaLc: round(apcaContrast(c, b), 1),
      };
    }
    return report;
  },
  [{ color: "#1e90ff" }, { color: "#8a2be2", compareWith: "#fefefe", rampSteps: 11, precision: 3 }],
);

export const pickTools: Record<string, ColorTool> = {
  "color-picker-inspector": makeTool([colorOpt(), ...FMT], (o) => inspect(readColor(o), o), ONE),
  "color-picker": makeTool([colorOpt(), ...FMT], (o) => inspect(readColor(o), o), ONE),
  "advanced-color-picker": advancedPicker,
  "hex-color-picker": makeTool([textOpt("hex", "#1e90ff", true), ...FMT], (o) => inspect(shortHexColor(o), o), [
    { hex: "#1e90ff" },
    { hex: "#f80c", precision: 3 },
  ]),
  "rgb-color-picker": channelPicker(
    [
      { name: "red", min: 0, max: 255, def: 30 },
      { name: "green", min: 0, max: 255, def: 144 },
      { name: "blue", min: 0, max: 255, def: 255 },
    ],
    (v) => ({ mode: "rgb", r: v[0] / 255, g: v[1] / 255, b: v[2] / 255 }),
    [
      { red: 30, green: 144, blue: 255 },
      { red: 255, green: 99, blue: 71, precision: 3 },
    ],
  ),
  "rgba-color-picker": channelPicker(
    [
      { name: "red", min: 0, max: 255, def: 30 },
      { name: "green", min: 0, max: 255, def: 144 },
      { name: "blue", min: 0, max: 255, def: 255 },
      { name: "alpha", min: 0, max: 1, def: 0.5 },
    ],
    (v) => ({ mode: "rgb", r: v[0] / 255, g: v[1] / 255, b: v[2] / 255, alpha: v[3] }),
    [
      { red: 30, green: 144, blue: 255, alpha: 0.5 },
      { red: 255, green: 99, blue: 71, alpha: 0.25 },
    ],
  ),
  "hsl-color-picker": channelPicker(
    [
      { name: "hue", min: 0, max: 360, def: 210 },
      { name: "saturation", min: 0, max: 100, def: 100 },
      { name: "lightness", min: 0, max: 100, def: 56 },
    ],
    (v) => ({ mode: "hsl", h: v[0], s: v[1] / 100, l: v[2] / 100 }),
    [
      { hue: 210, saturation: 100, lightness: 56 },
      { hue: 14, saturation: 80, lightness: 55 },
    ],
  ),
  "hsla-color-picker": channelPicker(
    [
      { name: "hue", min: 0, max: 360, def: 210 },
      { name: "saturation", min: 0, max: 100, def: 100 },
      { name: "lightness", min: 0, max: 100, def: 56 },
      { name: "alpha", min: 0, max: 1, def: 0.5 },
    ],
    (v) => ({ mode: "hsl", h: v[0], s: v[1] / 100, l: v[2] / 100, alpha: v[3] }),
    [
      { hue: 210, saturation: 100, lightness: 56, alpha: 0.5 },
      { hue: 140, saturation: 60, lightness: 40, alpha: 0.8 },
    ],
  ),
  "hsv-color-picker": channelPicker(
    [
      { name: "hue", min: 0, max: 360, def: 210 },
      { name: "saturation", min: 0, max: 100, def: 88 },
      { name: "value", min: 0, max: 100, def: 100 },
    ],
    (v) => ({ mode: "hsv", h: v[0], s: v[1] / 100, v: v[2] / 100 }),
    [
      { hue: 210, saturation: 88, value: 100 },
      { hue: 30, saturation: 70, value: 90 },
    ],
  ),
  "cmyk-color-picker": channelPicker(
    [
      { name: "cyan", min: 0, max: 100, def: 88 },
      { name: "magenta", min: 0, max: 100, def: 44 },
      { name: "yellow", min: 0, max: 100, def: 0 },
      { name: "black", min: 0, max: 100, def: 0 },
    ],
    (v) => ({
      mode: "rgb",
      r: (1 - v[0] / 100) * (1 - v[3] / 100),
      g: (1 - v[1] / 100) * (1 - v[3] / 100),
      b: (1 - v[2] / 100) * (1 - v[3] / 100),
    }),
    [
      { cyan: 88, magenta: 44, yellow: 0, black: 0 },
      { cyan: 0, magenta: 80, yellow: 90, black: 10 },
    ],
  ),
  "oklch-color-picker": channelPicker(
    [
      { name: "lightness", min: 0, max: 1, def: 0.7 },
      { name: "chroma", min: 0, max: 0.5, def: 0.15 },
      { name: "hue", min: 0, max: 360, def: 250 },
      { name: "alpha", min: 0, max: 1, def: 1 },
    ],
    (v) => ({ mode: "oklch", l: v[0], c: v[1], h: v[2], alpha: v[3] }),
    [
      { lightness: 0.7, chroma: 0.15, hue: 250, alpha: 1 },
      { lightness: 0.7, chroma: 0.4, hue: 150, alpha: 1 },
    ],
  ),
  "random-color-generator": randomTool({ style: "any" }),
  "random-hex-color-generator": randomTool({ style: "any", fixedFormat: "hex" }),
  "random-rgb-color-generator": randomTool({ style: "any", fixedFormat: "rgb" }),
  "random-hsl-color-generator": randomTool({ style: "any", fixedFormat: "hsl" }),
  "pastel-color-generator": randomTool({ style: "pastel" }),
  "neon-color-generator": randomTool({ style: "neon" }),
  "dark-color-generator": randomTool({ style: "dark" }),
  "light-color-generator": randomTool({ style: "light" }),
  "warm-color-generator": randomTool({ style: "warm" }),
  "cool-color-generator": randomTool({ style: "cool" }),
  "neutral-color-generator": randomTool({ style: "neutral" }),
  "web-safe-color-generator": randomTool({ style: "web-safe", fixedFormat: "hex" }),
  "bulk-color-generator": makeTool(
    [countOpt(100, 1000), sel("style", STYLES, "any"), formatOpt("format", "hex"), seedOpt, ...FMT],
    (o) => {
      const style = o.choice<Style>("style", STYLES, "any");
      const fmt = o.choice("format", ["hex", "rgb", "hsl", "oklch", "lab", "display-p3", "cmyk", "hsv", "hwb"], "hex") as FormatId;
      const src = randomSource(o.str("seed", null));
      const f = formatOptions(o);
      const n = o.int("count", 100, 1, 1000);
      const lines = Array.from({ length: n }, () => formatColor(generateColor(style, src.next), fmt, f).text);
      return textOut(lines.join("\n"), "bulk-colors.txt", "text/plain", { count: n, style, format: fmt, seeded: src.seeded });
    },
    [
      { count: 10, style: "pastel", seed: "bulk" },
      { count: 50, style: "neon", format: "rgb", seed: "bulk-2" },
    ],
  ),
  "seed-based-color-generator": seedBased,
  "color-name-generator": colorNameGenerator,
};
