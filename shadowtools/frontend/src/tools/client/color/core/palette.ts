/* Palette building blocks: scales, role palettes, seasonal and nature generators, sorting and deduplication. */
import { BLACK, WHITE, describeColor, hexList, swatches, type PaletteItem } from "./kit";
import { deltaE, fromOklch, interpolateIn, oklchOf, type MixSpace } from "./metrics";
import type { Opts } from "../../shared/opts";
import { alphaOf, channel, convert, formatColor, hexOf, round, type Col } from "./space";
import { formatOptions } from "./spec";
import type { ReportData } from "../../shared/report";

export const mix = (a: Col, b: Col, t: number, space: MixSpace = "oklab"): Col => interpolateIn([a, b], space, t);
export const tint = (c: Col, t: number, space: MixSpace = "oklab") => mix(c, WHITE, t, space);
export const shade = (c: Col, t: number, space: MixSpace = "oklab") => mix(c, BLACK, t, space);

/** Lightness targets (OKLCH) and chroma weights for an 11-step 50-950 scale; calibrated on Tailwind v3 hues, so the result is an approximation. */
export const SCALE_KEYS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const L_CURVE = [0.975, 0.94, 0.885, 0.82, 0.72, 0.63, 0.555, 0.49, 0.43, 0.375, 0.28];
const C_CURVE = [0.13, 0.27, 0.48, 0.72, 0.9, 1, 1, 0.94, 0.8, 0.66, 0.46];

/** An 11-step scale from one base colour: the step whose lightness is nearest the base keeps the exact base colour. */
export function colorScale(base: Col): { key: number; color: Col }[] {
  const o = oklchOf(base);
  const peak = Math.max(o.c, 0.0001);
  const nearest = L_CURVE.reduce((best, l, i) => (Math.abs(l - o.l) < Math.abs(L_CURVE[best] - o.l) ? i : best), 0);
  const norm = C_CURVE[nearest] || 1;
  return SCALE_KEYS.map((key, i) => ({
    key,
    color: i === nearest ? base : fromOklch(L_CURVE[i], o.c < 0.012 ? o.c : (peak * C_CURVE[i]) / norm, o.h),
  }));
}

/** Material Design 2-style scale: 50-900 plus A100-A700 accents (approximation, lightness curve in OKLCH, base placed at 500). */
export function materialScale(base: Col): { key: string; color: Col }[] {
  const o = oklchOf(base);
  const ls = [0.97, 0.92, 0.85, 0.77, 0.68, o.l, o.l - 0.06, o.l - 0.12, o.l - 0.19, o.l - 0.26];
  const keys = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"];
  const out = keys.map((key, i) => ({
    key,
    color:
      i === 5 ? base : fromOklch(Math.max(0.12, Math.min(0.98, ls[i])), i < 5 ? o.c * (0.18 + 0.164 * i) : o.c * (1 - 0.03 * (i - 5)), o.h),
  }));
  for (const [i, key] of ["A100", "A200", "A400", "A700"].entries())
    out.push({ key, color: fromOklch(0.8 - i * 0.07, Math.min(0.37, o.c * (1.15 + 0.08 * i)), o.h) });
  return out;
}

/** Bootstrap 5.3 tint/shade colour functions: a weighted mix with white or black in sRGB. */
export function bootstrapScale(base: Col): { key: string; color: Col }[] {
  const w = (c: Col, t: number) => mix(c, WHITE, t, "rgb");
  const b = (c: Col, t: number) => mix(c, BLACK, t, "rgb");
  return [
    { key: "100", color: w(base, 0.8) },
    { key: "200", color: w(base, 0.6) },
    { key: "300", color: w(base, 0.4) },
    { key: "400", color: w(base, 0.2) },
    { key: "500", color: base },
    { key: "600", color: b(base, 0.2) },
    { key: "700", color: b(base, 0.4) },
    { key: "800", color: b(base, 0.6) },
    { key: "900", color: b(base, 0.8) },
    { key: "bg-subtle", color: w(base, 0.8) },
    { key: "border-subtle", color: w(base, 0.6) },
    { key: "text-emphasis", color: b(base, 0.6) },
  ];
}

// ----------------------------------------------------------------------------------------------------------------- sorting / dedupe

export const SORT_KEYS = ["hue", "lightness", "chroma", "luminance", "hex", "name"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export function sortItems(items: PaletteItem[], key: SortKey, descending = false): PaletteItem[] {
  const val = (it: PaletteItem): number | string => {
    const o = oklchOf(it.color);
    if (key === "hue") return o.c < 0.02 ? -1 : o.h;
    if (key === "lightness") return o.l;
    if (key === "chroma") return o.c;
    if (key === "luminance")
      return (
        0.2126 * channel(convert("lrgb", it.color), "r") +
        0.7152 * channel(convert("lrgb", it.color), "g") +
        0.0722 * channel(convert("lrgb", it.color), "b")
      );
    if (key === "name") return (it.name ?? hexOf(it.color)).toLowerCase();
    return hexOf(it.color);
  };
  const out = [...items].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    return typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
  });
  return descending ? out.reverse() : out;
}

/** Drops later colours closer than `threshold` CIEDE2000 to an earlier one (0 keeps only exact duplicates removed). */
export function dedupeItems(items: PaletteItem[], threshold = 0): PaletteItem[] {
  const kept: PaletteItem[] = [];
  for (const it of items) {
    const dup = kept.some((k) =>
      threshold <= 0 ? hexOf(k.color, "map", true) === hexOf(it.color, "map", true) : deltaE(k.color, it.color, "ciede2000") < threshold,
    );
    if (!dup) kept.push(it);
  }
  return kept;
}

// ----------------------------------------------------------------------------------------------------------------- output

export const asItems = (cols: Col[], names?: string[]): PaletteItem[] =>
  cols.map((color, i) => ({ color, name: names?.[i], source: hexOf(color) }));

/** The report shape every palette tool returns. */
export function paletteReport(items: PaletteItem[], o: Opts, extra: ReportData = {}): ReportData {
  const f = formatOptions(o);
  const fmt = (o.str("format", "hex") ?? "hex") as Parameters<typeof formatColor>[1];
  const cols = items.map((i) => i.color);
  const labels = items.map((i) => i.name ?? describeColor(i.color));
  return {
    ...extra,
    count: items.length,
    swatches: swatches(
      cols,
      items.map((i) => i.name ?? ""),
    ),
    colors: items.map((i, idx) => ({
      name: labels[idx],
      value: formatColor(i.color, fmt, f).text,
      hex: hexOf(i.color, "map", alphaOf(i.color) < 1, f.upper ?? false),
    })),
    paletteText: items.map((i, idx) => `${labels[idx]}: ${hexOf(i.color, "map", alphaOf(i.color) < 1)}`).join("\n"),
    hexList: hexList(cols, f),
  };
}

export const round2 = (v: number) => round(v, 2);

// ----------------------------------------------------------------------------------------------------------------- seasonal and nature recipes

interface Recipe {
  hues: [number, number][];
  l: [number, number];
  c: [number, number];
}
export const SEASONS: Record<string, Recipe> = {
  spring: {
    hues: [
      [95, 150],
      [330, 360],
      [60, 95],
    ],
    l: [0.78, 0.92],
    c: [0.07, 0.16],
  },
  summer: {
    hues: [
      [190, 250],
      [40, 100],
      [10, 30],
    ],
    l: [0.7, 0.9],
    c: [0.1, 0.2],
  },
  autumn: {
    hues: [
      [25, 75],
      [75, 115],
      [10, 30],
    ],
    l: [0.4, 0.7],
    c: [0.07, 0.15],
  },
  winter: {
    hues: [
      [230, 290],
      [200, 230],
      [290, 330],
    ],
    l: [0.35, 0.92],
    c: [0.02, 0.1],
  },
};
export const NATURE: Record<string, Recipe> = {
  forest: {
    hues: [
      [110, 160],
      [60, 100],
      [40, 70],
    ],
    l: [0.3, 0.7],
    c: [0.05, 0.14],
  },
  ocean: {
    hues: [
      [190, 250],
      [160, 200],
    ],
    l: [0.35, 0.85],
    c: [0.05, 0.14],
  },
  desert: {
    hues: [
      [50, 85],
      [25, 50],
    ],
    l: [0.55, 0.88],
    c: [0.05, 0.13],
  },
  meadow: {
    hues: [
      [100, 150],
      [330, 360],
      [80, 100],
    ],
    l: [0.6, 0.9],
    c: [0.08, 0.17],
  },
  sky: {
    hues: [
      [220, 260],
      [30, 60],
      [330, 360],
    ],
    l: [0.6, 0.95],
    c: [0.03, 0.13],
  },
};

export function fromRecipe(r: Recipe, n: number, rand: () => number): Col[] {
  return Array.from({ length: n }, (_, i) => {
    const [h0, h1] = r.hues[i % r.hues.length];
    return fromOklch(r.l[0] + (r.l[1] - r.l[0]) * rand(), r.c[0] + (r.c[1] - r.c[0]) * rand(), h0 + (h1 - h0) * rand());
  });
}
