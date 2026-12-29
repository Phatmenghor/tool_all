/* Report helpers shared by the tools: swatch lists, the colour inspection report, palette parsing and descriptive colour names. */
import type { ReportData } from "../../shared/report";
import { apcaContrast, contrastRatio, flatten, relativeLuminance, wcagLevels } from "./metrics";
import type { Opts } from "../../shared/opts";
import { formatOptions, type SwatchItem } from "./spec";
import {
  allFormats,
  alphaOf,
  channel,
  convert,
  formatColor,
  hexOf,
  isInSrgb,
  nearestNamed,
  round,
  toBytes,
  tryParse,
  type Col,
  type FormatOptions,
} from "./space";
import { inGamut } from "culori/fn";
import { khActive, khColorName } from "./kh";

export const WHITE: Col = { mode: "rgb", r: 1, g: 1, b: 1 };
export const BLACK: Col = { mode: "rgb", r: 0, g: 0, b: 0 };

export const hexList = (cols: Col[], f: Partial<FormatOptions> = {}) =>
  cols.map((c) => hexOf(c, f.gamut ?? "map", false, f.upper ?? false));
export const swatches = (cols: Col[], labels?: string[]): SwatchItem[] =>
  cols.map((c, i) => ({ hex: hexOf(c, "map", true), ...(labels?.[i] ? { label: labels[i] } : {}) }));

/** Best readable text colour (black or white) on a background by WCAG contrast. */
export function bestText(bg: Col): { color: Col; hex: string; ratio: number } {
  const w = contrastRatio(WHITE, bg);
  const b = contrastRatio(BLACK, bg);
  return w >= b ? { color: WHITE, hex: "#ffffff", ratio: round(w, 2) } : { color: BLACK, hex: "#000000", ratio: round(b, 2) };
}

/** The standard "inspect one colour" report used by the pickers. */
export function inspect(c: Col, o: Opts | null = null): ReportData {
  const fo = o ? formatOptions(o) : {};
  const b = toBytes(c, fo.gamut ?? "map");
  const white = contrastRatio(WHITE, c);
  const black = contrastRatio(BLACK, c);
  const named = nearestNamed(c)[0];
  const text = bestText(c);
  const out: ReportData = {
    input: formatColor(c, "css").text,
    hex: hexOf(c, fo.gamut ?? "map", false, fo.upper ?? false),
    swatches: swatches([c], ["color"]),
    formats: allFormats(c, fo),
    alpha: round(alphaOf(c), 4),
    nearestCssName: named.name,
    nearestCssNameDistance: named.distance,
    exactCssName: named.distance === 0 ? named.name : null,
    relativeLuminance: round(relativeLuminance(c), 5),
    contrastOnWhite: round(white, 2),
    contrastOnBlack: round(black, 2),
    bestTextColor: text.hex,
    wcagOnBestText: wcagLevels(text.ratio),
    apcaLcOnWhite: round(apcaContrast(c, WHITE), 1),
    inSrgb: isInSrgb(c),
    inDisplayP3: inGamut("p3")(c),
    bytes: { r: b.r, g: b.g, b: b.b },
  };
  if (!isInSrgb(c))
    out.gamutNote = `Outside sRGB: mapped with ${b.how === "css-gamut-map" ? "the CSS Color 4 gamut-mapping algorithm" : "clipping"} for sRGB formats.`;
  return out;
}

// ----------------------------------------------------------------------------------------------------------------- palettes

export interface PaletteItem {
  color: Col;
  name?: string;
  source: string;
}

const NAME_COLOR = /^(.*?)\s*[:=]\s*(.+)$/;

/** Reads a palette from JSON (array of strings or {name, hex} objects, or a name-to-colour object), CSS custom properties or lines. */
export function parsePaletteText(text: string, max = 5000): PaletteItem[] {
  const t = text.trim();
  const out: PaletteItem[] = [];
  const push = (raw: string, name?: string) => {
    const c = tryParse(raw);
    if (c && out.length < max) out.push({ color: c, name: name?.trim() || undefined, source: raw.trim() });
  };
  if (t.startsWith("[") || t.startsWith("{")) {
    try {
      const data: unknown = JSON.parse(t);
      const walk = (v: unknown, key?: string) => {
        if (typeof v === "string") push(v, key);
        else if (Array.isArray(v)) v.forEach((x) => walk(x));
        else if (v && typeof v === "object") {
          const obj = v as Record<string, unknown>;
          const val = obj.hex ?? obj.color ?? obj.value ?? obj.$value;
          if (typeof val === "string") push(val, typeof obj.name === "string" ? obj.name : key);
          else for (const [k, x] of Object.entries(obj)) walk(x, k);
        }
      };
      walk(data);
      if (out.length) return out;
    } catch {
      /* not JSON: fall through to the line reader */
    }
  }
  for (const rawLine of t.split(/[\n\r;]+/)) {
    const line = rawLine
      .replace(/\/\*.*?\*\//g, "")
      .replace(/^[\s-]*/, "")
      .trim();
    if (!line || line.startsWith("//") || line.startsWith("#!")) continue;
    const full = tryParse(line);
    if (full) {
      push(line);
      continue;
    }
    const m = NAME_COLOR.exec(line.replace(/^(?:--|\$|@)/, "").replace(/;$/, ""));
    if (m && tryParse(m[2].trim())) {
      push(m[2].trim(), m[1]);
      continue;
    }
    const hex = /(#[0-9a-fA-F]{3,8})\b/.exec(line);
    if (hex) {
      push(
        hex[1],
        line
          .replace(hex[1], "")
          .replace(/[,\s]+$/, "")
          .replace(/^[,\s]+/, ""),
      );
      continue;
    }
    const fn = /([a-z-]+\([^()]*\))/i.exec(line);
    if (fn && tryParse(fn[1])) push(fn[1], line.replace(fn[1], "").trim());
    else if (line.split(/[\s,]+/).every((w) => tryParse(w))) for (const w of line.split(/[\s,]+/)) push(w);
  }
  return out;
}

// ----------------------------------------------------------------------------------------------------------------- descriptive names

const HUE_NAMES: [number, string][] = [
  [15, "Red"],
  [40, "Orange"],
  [65, "Yellow"],
  [95, "Lime"],
  [150, "Green"],
  [185, "Teal"],
  [215, "Cyan"],
  [255, "Blue"],
  [285, "Indigo"],
  [320, "Purple"],
  [345, "Pink"],
  [361, "Red"],
];

/** A descriptive English name such as "Vivid Dark Blue", built from OKLCH lightness, chroma and hue (not a trademarked colour name). */
export function describeColor(c: Col): string {
  const en = describeColorEn(c);
  return khActive() ? (khColorName(en) ?? en) : en;
}

function describeColorEn(c: Col): string {
  const o = convert("oklch", c);
  const l = channel(o, "l");
  const ch = channel(o, "c");
  const h = ((channel(o, "h") % 360) + 360) % 360;
  if (alphaOf(c) === 0) return "Transparent";
  if (ch < 0.02) return l > 0.95 ? "White" : l < 0.15 ? "Black" : l > 0.75 ? "Light Grey" : l < 0.4 ? "Dark Grey" : "Grey";
  const hue = HUE_NAMES.find(([max]) => h < max)?.[1] ?? "Red";
  const tone = l > 0.88 ? "Pale" : l > 0.72 ? "Light" : l < 0.3 ? "Deep" : l < 0.5 ? "Dark" : "";
  const sat = ch > 0.22 ? "Vivid" : ch < 0.06 ? "Muted" : "";
  return [sat, tone, hue].filter(Boolean).join(" ");
}

export const luminanceOver = (fg: Col, bg: Col) => relativeLuminance(alphaOf(fg) < 1 ? flatten(fg, bg) : fg);
