/* CSS gradient model: parse, serialise, sample, render to pixels and to SVG. Positions are percentages along the gradient line. */
import { interpolate } from "culori/fn";
import {
  alphaOf,
  bad,
  channel,
  clamp,
  convert,
  formatColor,
  hexOf,
  parseColor,
  round,
  toSrgb,
  tryParse,
  type Col,
  type FormatId,
} from "./space";

export type GradientType = "linear" | "radial" | "conic";
export const INTERPOLATIONS = ["srgb", "srgb-linear", "oklab", "oklch", "lab", "lch", "hsl", "hwb"] as const;
export type Interpolation = (typeof INTERPOLATIONS)[number];
export interface Stop {
  color: Col;
  pos: number | null;
  /** Second position of a double-position stop (`red 10% 30%`). */
  pos2?: number | null;
}
export interface Gradient {
  type: GradientType;
  repeating: boolean;
  /** Degrees; linear direction or conic start angle. */
  angle: number;
  /** Raw CSS prelude for radial/conic (shape, size, `at x y`). */
  shape: string;
  position: string;
  stops: Stop[];
  interpolation: Interpolation;
}

export const MAX_STOPS = 100;

const CSS_SPACE: Record<Interpolation, string> = {
  srgb: "",
  "srgb-linear": "srgb-linear",
  oklab: "oklab",
  oklch: "oklch",
  lab: "lab",
  lch: "lch",
  hsl: "hsl",
  hwb: "hwb",
};
const CULORI_MODE: Record<Interpolation, string> = {
  srgb: "rgb",
  "srgb-linear": "lrgb",
  oklab: "oklab",
  oklch: "oklch",
  lab: "lab65",
  lch: "lch65",
  hsl: "hsl",
  hwb: "hwb",
};

/** Fills in missing stop positions the way CSS does: first 0%, last 100%, the rest evenly between known neighbours. */
export function resolveStops(stops: Stop[]): { color: Col; pos: number }[] {
  const s = stops.flatMap(({ color, pos, pos2 }) =>
    pos2 === undefined || pos2 === null
      ? [{ color, pos }]
      : [
          { color, pos },
          { color, pos: pos2 },
        ],
  );
  if (s.length < 2) throw bad("INVALID_OPTION", "A gradient needs at least two colour stops.");
  if (s[0].pos === null) s[0].pos = 0;
  if (s[s.length - 1].pos === null) s[s.length - 1].pos = 100;
  let max = s[0].pos as number;
  for (const x of s) {
    if (x.pos !== null) {
      x.pos = Math.max(x.pos, max);
      max = x.pos;
    }
  }
  for (let i = 1; i < s.length; i++) {
    if (s[i].pos === null) {
      let j = i;
      while (s[j].pos === null) j++;
      const a = s[i - 1].pos as number;
      const b = s[j].pos as number;
      for (let k = i; k < j; k++) s[k].pos = a + ((b - a) * (k - i + 1)) / (j - i + 1);
    }
  }
  return s.map(({ color, pos }) => ({ color, pos: pos as number }));
}

/** Parses "color [pos%] [pos%]" lines (or comma-separated) into stops. */
export function parseStops(text: string): Stop[] {
  const items = splitTop(text.replace(/\n+/g, ","));
  const stops = items.map(parseStopItem).filter((x): x is Stop => x !== null);
  if (stops.length > MAX_STOPS) throw bad("TOO_MANY_COLORS", `At most ${MAX_STOPS} colour stops are allowed.`);
  return stops;
}

function parseStopItem(raw: string): Stop | null {
  const t = raw.trim();
  if (!t) return null;
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of t) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  const pos: number[] = [];
  while (parts.length > 1 && /^-?\d*\.?\d+(%|$)/.test(parts[parts.length - 1])) {
    const p = parts.pop() as string;
    if (/[a-z]/i.test(p)) break;
    pos.unshift(Number(p.replace("%", "")));
  }
  const color = tryParse(parts.join(" "));
  if (!color) throw bad("INVALID_COLOR", `"${t.slice(0, 40)}" is not a colour stop (use "color" or "color 40%").`);
  if (pos.length > 2) throw bad("INVALID_OPTION", `"${t.slice(0, 40)}" has too many positions.`);
  return { color, pos: pos[0] ?? null, pos2: pos[1] ?? null };
}

/** Splits at commas outside parentheses. */
export function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

const n = (v: number) => String(round(v, 2));
export function stopCss(s: { color: Col; pos: number | null; pos2?: number | null }, fmt: FormatId, precision = 2, modern = false): string {
  const stopFormat = fmt === "hex" && alphaOf(s.color) < 1 ? "hex8" : fmt;
  const col = formatColor(s.color, stopFormat, { precision, modern }).text;
  return [col, s.pos === null ? "" : `${n(s.pos)}%`, s.pos2 === null || s.pos2 === undefined ? "" : `${n(s.pos2)}%`]
    .filter(Boolean)
    .join(" ");
}

/** The CSS gradient function for this model. */
export function gradientCss(g: Gradient, fmt: FormatId = "hex", precision = 2, modern = false): string {
  const fn = `${g.repeating ? "repeating-" : ""}${g.type}-gradient`;
  const space = CSS_SPACE[g.interpolation];
  const inClause = space
    ? `in ${space}${g.interpolation === "oklch" || g.interpolation === "lch" || g.interpolation === "hsl" || g.interpolation === "hwb" ? " shorter hue" : ""}`
    : "";
  let prelude = "";
  if (g.type === "linear") prelude = `${n(g.angle)}deg`;
  else if (g.type === "radial")
    prelude = [g.shape, g.position && g.position !== "center" ? `at ${g.position}` : ""].filter(Boolean).join(" ");
  else prelude = [`from ${n(g.angle)}deg`, g.position && g.position !== "center" ? `at ${g.position}` : ""].filter(Boolean).join(" ");
  const head = [prelude, inClause].filter(Boolean).join(" ");
  const stops = g.stops.map((s) => stopCss(s, fmt, precision, modern));
  return `${fn}(${[head, ...stops].filter(Boolean).join(", ")})`;
}

export function reverseGradient(g: Gradient): Gradient {
  const stops = [...g.stops].reverse().map((s) => ({
    ...s,
    pos: s.pos === null ? null : 100 - s.pos,
    pos2: s.pos2 === null || s.pos2 === undefined ? s.pos2 : 100 - s.pos2,
  }));
  // A double-position stop lists its positions in ascending order.
  for (const s of stops) if (s.pos2 !== null && s.pos2 !== undefined && s.pos !== null && s.pos2 < s.pos) [s.pos, s.pos2] = [s.pos2, s.pos];
  return { ...g, stops };
}

// ----------------------------------------------------------------------------------------------------------------- parsing CSS

const DIRS: Record<string, number> = {
  top: 0,
  right: 90,
  bottom: 180,
  left: 270,
  "top right": 45,
  "right top": 45,
  "bottom right": 135,
  "right bottom": 135,
  "bottom left": 225,
  "left bottom": 225,
  "top left": 315,
  "left top": 315,
};

/** Parses a CSS linear-, radial- or conic-gradient (optionally repeating-). Only percentage stop positions are supported. */
export function parseGradientCss(text: string): Gradient {
  const t = text
    .trim()
    .replace(/;$/, "")
    .replace(/^background(?:-image)?\s*:\s*/i, "");
  const m = /^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/is.exec(t);
  if (!m) throw bad("INVALID_OPTION", "Expected a CSS linear-gradient(), radial-gradient() or conic-gradient() (optionally repeating-).");
  const items = splitTop(m[3]).map((x) => x.trim());
  const g: Gradient = {
    type: m[2] as GradientType,
    repeating: Boolean(m[1]),
    angle: m[2] === "linear" ? 180 : 0,
    shape: m[2] === "radial" ? "ellipse" : "",
    position: "center",
    stops: [],
    interpolation: "srgb",
  };
  const first = items[0] ?? "";
  const firstIsColorStop = (() => {
    try {
      return (
        parseStopItem(first) !== null &&
        !/^(to |from |at |in |circle|ellipse|closest|farthest|-?\d+(\.\d+)?(deg|turn|rad|grad)\b)/i.test(first)
      );
    } catch {
      return false;
    }
  })();
  let rest = items;
  if (!firstIsColorStop) {
    rest = items.slice(1);
    let p = first;
    const inM = /\bin\s+([a-z-]+)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/i.exec(p);
    if (inM) {
      const sp = inM[1].toLowerCase() as Interpolation;
      if ((INTERPOLATIONS as readonly string[]).includes(sp)) g.interpolation = sp;
      p = p.replace(inM[0], " ");
    }
    const at = /\bat\s+(.+)$/i.exec(p);
    if (at) {
      g.position = at[1].trim();
      p = p.replace(at[0], " ");
    }
    if (g.type === "linear") {
      const to = /to\s+((?:top|bottom|left|right)(?:\s+(?:top|bottom|left|right))?)/i.exec(p);
      const ang = /(-?\d*\.?\d+)(deg|turn|rad|grad)/i.exec(p);
      if (to) g.angle = DIRS[to[1].toLowerCase()] ?? 180;
      else if (ang) g.angle = toDeg(Number(ang[1]), ang[2].toLowerCase());
    } else if (g.type === "conic") {
      const fr = /from\s+(-?\d*\.?\d+)(deg|turn|rad|grad)/i.exec(p);
      if (fr) g.angle = toDeg(Number(fr[1]), fr[2].toLowerCase());
    } else g.shape = p.trim() || "ellipse";
  }
  g.stops = rest.map(parseStopItem).filter((x): x is Stop => x !== null);
  if (g.stops.length < 2) throw bad("INVALID_OPTION", "A gradient needs at least two colour stops.");
  return g;
}
const toDeg = (v: number, unit: string) =>
  unit === "turn" ? v * 360 : unit === "rad" ? (v * 180) / Math.PI : unit === "grad" ? v * 0.9 : v;

// ----------------------------------------------------------------------------------------------------------------- sampling and rendering

/** A function t (0..100 percent along the gradient) -> colour, interpolating each segment in the gradient's colour space. */
export function sampler(g: Gradient): (p: number) => Col {
  const stops = resolveStops(g.stops);
  const mode = CULORI_MODE[g.interpolation];
  const segs = stops.slice(0, -1).map((s, i) => interpolate([s.color, stops[i + 1].color], mode));
  const first = stops[0].pos;
  const last = stops[stops.length - 1].pos;
  return (p0: number) => {
    let p = p0;
    if (g.repeating && last > first) p = first + ((((p - first) % (last - first)) + (last - first)) % (last - first));
    if (p <= first) return stops[0].color;
    if (p >= last) return stops[stops.length - 1].color;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i].pos;
      const b = stops[i + 1].pos;
      if (p >= a && p <= b) return b === a ? stops[i + 1].color : segs[i]((p - a) / (b - a));
    }
    return stops[stops.length - 1].color;
  };
}

/** Evenly spaced samples along the gradient (0..100%). */
export const sample = (g: Gradient, count: number): Col[] => {
  const f = sampler(g);
  return Array.from({ length: count }, (_, i) => f(count === 1 ? 0 : (i / (count - 1)) * 100));
};

export const MAX_PIXELS = 16_000_000;

/** Renders the gradient to RGBA bytes (non-premultiplied). */
export function renderGradient(g: Gradient, w: number, h: number): Uint8Array {
  if (w < 1 || h < 1 || w * h > MAX_PIXELS)
    throw bad("INVALID_OPTION", `Image size must be between 1x1 and ${MAX_PIXELS / 1_000_000} megapixels.`);
  const f = sampler(g);
  const LUT = 1024;
  const stops = resolveStops(g.stops);
  const lo = g.repeating ? stops[0].pos : Math.min(0, stops[0].pos);
  const hi = Math.max(100, stops[stops.length - 1].pos);
  const lut: [number, number, number, number][] = [];
  for (let i = 0; i <= LUT; i++) {
    const c = toSrgb(f(lo + ((hi - lo) * i) / LUT));
    lut.push([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), Math.round(c.a * 255)]);
  }
  const out = new Uint8Array(w * h * 4);
  const cx = w / 2;
  const cy = h / 2;
  const a = (g.angle * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const len = Math.abs(w * sin) + Math.abs(h * cos) || 1;
  const rx = Math.hypot(cx, cy) || 1;
  const ellipse = !/circle/.test(g.shape);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let p: number;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (g.type === "linear") p = ((dx * sin - dy * cos) / len + 0.5) * 100;
      else if (g.type === "radial")
        p = ellipse ? Math.hypot(dx / (cx * Math.SQRT2 || 1), dy / (cy * Math.SQRT2 || 1)) * 100 : (Math.hypot(dx, dy) / rx) * 100;
      else p = (((((Math.atan2(dx, -dy) * 180) / Math.PI - g.angle) % 360) + 360) % 360) / 3.6;
      const idx = Math.max(0, Math.min(LUT, Math.round(((p - lo) / (hi - lo)) * LUT)));
      const px = lut[idx];
      const o = (y * w + x) * 4;
      out[o] = px[0];
      out[o + 1] = px[1];
      out[o + 2] = px[2];
      out[o + 3] = px[3];
    }
  }
  return out;
}

// ----------------------------------------------------------------------------------------------------------------- SVG

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** SVG for a linear or radial gradient. SVG interpolates in sRGB only, so other spaces are approximated with extra stops. */
export function gradientSvg(g: Gradient, w: number, h: number, id = "g"): string {
  if (g.type === "conic")
    throw bad("INVALID_OPTION", "SVG has no conic gradient. Use the gradient image tool (PNG) or keep CSS conic-gradient().");
  const stops = resolveStops(g.stops);
  const f = sampler(g);
  const approx = g.interpolation !== "srgb" || g.repeating;
  const pts = approx
    ? Array.from({ length: 17 }, (_, i) => {
        const p = stops[0].pos + ((stops[stops.length - 1].pos - stops[0].pos) * i) / 16;
        return { color: f(p), pos: p };
      })
    : stops;
  const stopXml = pts
    .map(
      (s) =>
        `    <stop offset="${n(clamp(s.pos / 100, 0, 1) * 100)}%" stop-color="${hexOf(s.color)}"${alphaOf(s.color) < 1 ? ` stop-opacity="${round(alphaOf(s.color), 3)}"` : ""}/>`,
    )
    .join("\n");
  const a = (g.angle * Math.PI) / 180;
  const sin = Math.sin(a);
  const cos = Math.cos(a);
  const len = Math.abs(w * sin) + Math.abs(h * cos) || 1;
  const hx = (sin * len) / 2 / w;
  const hy = (-cos * len) / 2 / h;
  const defs =
    g.type === "linear"
      ? `  <linearGradient id="${esc(id)}" x1="${n((0.5 - hx) * 100)}%" y1="${n((0.5 - hy) * 100)}%" x2="${n((0.5 + hx) * 100)}%" y2="${n((0.5 + hy) * 100)}%">\n${stopXml}\n  </linearGradient>`
      : `  <radialGradient id="${esc(id)}" cx="50%" cy="50%" r="70.71%">\n${stopXml}\n  </radialGradient>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <defs>\n${defs}\n  </defs>\n  <rect width="${w}" height="${h}" fill="url(#${esc(id)})"/>\n</svg>\n`;
}

/** Builds a gradient from loose options. */
export function makeGradient(p: Partial<Gradient> & { stops: Stop[] }): Gradient {
  return { type: "linear", repeating: false, angle: 90, shape: "ellipse", position: "center", interpolation: "srgb", ...p };
}

export const approxHexStops = (g: Gradient) =>
  resolveStops(g.stops).map((s) => ({ hex: hexOf(s.color, "map", alphaOf(s.color) < 1), position: round(s.pos, 2) }));
void channel;
void convert;
void parseColor;
