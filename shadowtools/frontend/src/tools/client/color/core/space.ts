/* Colour spaces, parsing, formatting and CSS Color 4 gamut mapping for every Color Tool. The maths is culori (MIT, `culori/fn`, tree-shaken);
 * this file only registers the modes we use, adds the formats culori lacks (CMYK, YUV, YCbCr, HSV text) and decides when a colour was mapped or clipped. */
import {
  clampRgb,
  converter,
  formatCss,
  inGamut,
  modeA98,
  modeHsi,
  modeHsl,
  modeHsv,
  modeHwb,
  modeLab,
  modeLab65,
  modeLch,
  modeLch65,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeP3,
  modeProphoto,
  modeRec2020,
  modeRgb,
  modeXyz50,
  modeXyz65,
  parse,
  toGamut,
  useMode as registerMode,
  type CuloriColor,
} from "culori/fn";
import CSS_COLORS from "../../shared/css-colors.json";
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";

for (const mode of [
  modeRgb,
  modeLrgb,
  modeHsl,
  modeHsv,
  modeHwb,
  modeHsi,
  modeLab,
  modeLch,
  modeLab65,
  modeLch65,
  modeOklab,
  modeOklch,
  modeXyz50,
  modeXyz65,
  modeP3,
  modeA98,
  modeProphoto,
  modeRec2020,
]) {
  registerMode(mode);
}

export type Col = CuloriColor;
export const MAX_COLOR_TEXT = 300;

export const NAMED_HEX: Readonly<Record<string, string>> = CSS_COLORS as Record<string, string>;

export const bad = (code: string, message: string) => new ClientToolError(code, message);
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const num = (c: Col, k: string): number => {
  const v = c[k];
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
};
export const alphaOf = (c: Col): number => (typeof c.alpha === "number" ? clamp(c.alpha) : 1);
export const round = (v: number, p = 2) => {
  const m = 10 ** p;
  const r = Math.round((v + Number.EPSILON * Math.sign(v)) * m) / m;
  return Object.is(r, -0) ? 0 : r;
};

const toRgb = converter("rgb");
const to = (mode: string, c: Col): Col => converter(mode)(c);

/** Builds an sRGB colour from 0-255 channels. */
export const fromBytes = (r: number, g: number, b: number, a = 1): Col => ({ mode: "rgb", r: r / 255, g: g / 255, b: b / 255, alpha: a });

// ----------------------------------------------------------------------------------------------------------------- gamut

export type GamutPolicy = "map" | "clip";
const EPS = 1e-4;

export interface Srgb {
  r: number;
  g: number;
  b: number;
  a: number;
  /** True when the source colour is outside the sRGB gamut. */
  outOfGamut: boolean;
  /** How an out-of-gamut colour was brought into sRGB. */
  how: "none" | "css-gamut-map" | "clip";
}

/** The colour as sRGB 0-1 channels, mapped with the CSS Color 4 algorithm (OKLCH chroma reduction) or clipped. */
export function toSrgb(c: Col, policy: GamutPolicy = "map"): Srgb {
  const a = alphaOf(c);
  const raw = toRgb(c);
  const inside = [raw.r, raw.g, raw.b].every((v) => typeof v === "number" && v >= -EPS && v <= 1 + EPS);
  if (inside) {
    return { r: clamp(num(raw, "r")), g: clamp(num(raw, "g")), b: clamp(num(raw, "b")), a, outOfGamut: false, how: "none" };
  }
  const out = policy === "map" ? toGamut("rgb", "oklch")(c) : clampRgb(raw);
  return {
    r: clamp(num(out, "r")),
    g: clamp(num(out, "g")),
    b: clamp(num(out, "b")),
    a,
    outOfGamut: true,
    how: policy === "map" ? "css-gamut-map" : "clip",
  };
}

export const isInSrgb = (c: Col): boolean => inGamut("rgb")(c);

export const byte = (v: number) => Math.round(clamp(v) * 255);
export interface Bytes {
  r: number;
  g: number;
  b: number;
  a: number;
}
export function toBytes(c: Col, policy: GamutPolicy = "map"): Bytes & { outOfGamut: boolean; how: Srgb["how"] } {
  const s = toSrgb(c, policy);
  return { r: byte(s.r), g: byte(s.g), b: byte(s.b), a: round(s.a, 4), outOfGamut: s.outOfGamut, how: s.how };
}

/** The colour mapped into sRGB, as a culori object. */
export function mapToSrgb(c: Col, policy: GamutPolicy = "map"): Col {
  const s = toSrgb(c, policy);
  return { mode: "rgb", r: s.r, g: s.g, b: s.b, alpha: s.a };
}

// ----------------------------------------------------------------------------------------------------------------- hex / names

const two = (n: number) => n.toString(16).padStart(2, "0");
export function hexOf(c: Col, policy: GamutPolicy = "map", withAlpha = false, upper = false): string {
  const b = toBytes(c, policy);
  let h = `#${two(b.r)}${two(b.g)}${two(b.b)}`;
  if (withAlpha || b.a < 1) h += two(Math.round(b.a * 255));
  return upper ? h.toUpperCase() : h;
}

// ----------------------------------------------------------------------------------------------------------------- parsing

const FN_ARGS = /^([a-z0-9-]+)\(\s*([^()]*?)\s*\)$/;
const splitArgs = (s: string) => s.split(/[\s,/]+/).filter(Boolean);
const tok = (t: string, pctScale: number): number => {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|turn|rad|grad)?$/i.exec(t);
  if (!m) return NaN;
  const v = Number(m[1]);
  if (m[2] === "%") return (v / 100) * pctScale;
  if (m[2] === "turn") return v * 360;
  if (m[2] === "rad") return (v * 180) / Math.PI;
  if (m[2] === "grad") return v * 0.9;
  return v;
};

/** The shape of a bare "a, b, c" triple for each format. `pct` channels are 0-100 as typed, stored as 0-1. */
const BARE: Record<string, { n: number; make: (v: number[]) => Col }> = {
  rgb: { n: 3, make: (v) => fromBytes(v[0], v[1], v[2]) },
  hsl: { n: 3, make: (v) => ({ mode: "hsl", h: v[0], s: v[1] / 100, l: v[2] / 100 }) },
  hsv: { n: 3, make: (v) => ({ mode: "hsv", h: v[0], s: v[1] / 100, v: v[2] / 100 }) },
  hwb: { n: 3, make: (v) => ({ mode: "hwb", h: v[0], w: v[1] / 100, b: v[2] / 100 }) },
  hsi: { n: 3, make: (v) => ({ mode: "hsi", h: v[0], s: v[1] / 100, i: v[2] / 100 }) },
  cmyk: {
    n: 4,
    make: (v) => ({
      mode: "rgb",
      r: (1 - v[0] / 100) * (1 - v[3] / 100),
      g: (1 - v[1] / 100) * (1 - v[3] / 100),
      b: (1 - v[2] / 100) * (1 - v[3] / 100),
    }),
  },
  lab: { n: 3, make: (v) => ({ mode: "lab", l: v[0], a: v[1], b: v[2] }) },
  lch: { n: 3, make: (v) => ({ mode: "lch", l: v[0], c: v[1], h: v[2] }) },
  oklab: { n: 3, make: (v) => ({ mode: "oklab", l: v[0] > 1 ? v[0] / 100 : v[0], a: v[1], b: v[2] }) },
  oklch: { n: 3, make: (v) => ({ mode: "oklch", l: v[0] > 1 ? v[0] / 100 : v[0], c: v[1], h: v[2] }) },
  xyz: { n: 3, make: (v) => ({ mode: "xyz65", x: v[0], y: v[1], z: v[2] }) },
  "linear-rgb": { n: 3, make: (v) => ({ mode: "lrgb", r: v[0], g: v[1], b: v[2] }) },
  "display-p3": { n: 3, make: (v) => ({ mode: "p3", r: v[0], g: v[1], b: v[2] }) },
  "adobe-rgb": { n: 3, make: (v) => ({ mode: "a98", r: v[0], g: v[1], b: v[2] }) },
  rec2020: { n: 3, make: (v) => ({ mode: "rec2020", r: v[0], g: v[1], b: v[2] }) },
  prophoto: { n: 3, make: (v) => ({ mode: "prophoto", r: v[0], g: v[1], b: v[2] }) },
  yuv: { n: 3, make: (v) => yuvToColor(v[0], v[1], v[2]) },
  ycbcr: { n: 3, make: (v) => ycbcrToColor(v[0], v[1], v[2]) },
};

/** Parses a bare numeric triple ("255, 128, 0" or "210 50% 40%") for the given format; undefined when it is not numeric. */
export function parseBare(format: string, text: string): Col | undefined {
  const def = BARE[format];
  if (!def) return undefined;
  const parts = splitArgs(text);
  if (parts.length !== def.n && parts.length !== def.n + 1) return undefined;
  const vals = parts.map((p) => tok(p, 1) * (p.endsWith("%") ? 100 : 1));
  if (vals.some((v) => !Number.isFinite(v))) return undefined;
  const c = def.make(vals.slice(0, def.n));
  if (parts.length === def.n + 1) {
    const al = parts[def.n].endsWith("%") ? vals[def.n] / 100 : vals[def.n];
    c.alpha = clamp(al);
  }
  return c;
}

/** CSS-style functions culori lacks: cmyk(), hsv()/hsb(), device-cmyk(). */
function parseExtra(fn: string, args: string): Col | undefined {
  const parts = splitArgs(args);
  if (fn === "cmyk" || fn === "device-cmyk") {
    if (parts.length !== 4) return undefined;
    const v = parts.map((p) => {
      const t = tok(p, 100);
      return p.endsWith("%") ? t : fn === "device-cmyk" ? t * 100 : t;
    });
    return v.some((x) => !Number.isFinite(x)) ? undefined : BARE.cmyk.make(v);
  }
  if (fn === "hsv" || fn === "hsb" || fn === "hsva") {
    if (parts.length < 3) return undefined;
    const h = tok(parts[0], 360);
    const s = tok(parts[1], 100);
    const v = tok(parts[2], 100);
    if (![h, s, v].every(Number.isFinite)) return undefined;
    const c = BARE.hsv.make([h, s, v]);
    if (parts[3] !== undefined) c.alpha = clamp(parts[3].endsWith("%") ? tok(parts[3], 1) : Number(parts[3]));
    return c;
  }
  return undefined;
}

/** Any CSS colour string (hex, names, rgb/hsl/hwb/lab/lch/oklab/oklch/color()) plus cmyk() and hsv(); undefined when it is not a colour. */
export function tryParse(text: string, bareFormat?: string): Col | undefined {
  const s = text.trim();
  if (!s || s.length > MAX_COLOR_TEXT || /[\u0000-\u001f]/.test(s)) return undefined;
  const low = s.toLowerCase();
  if (low === "transparent") return { mode: "rgb", r: 0, g: 0, b: 0, alpha: 0 };
  const m = FN_ARGS.exec(low);
  if (m) {
    const extra = parseExtra(m[1], m[2]);
    if (extra) return extra;
    if (m[1] === "rgb" || m[1] === "rgba" || m[1] === "hsl" || m[1] === "hsla") {
      const parsed = parse(low);
      if (parsed) return parsed;
    }
  }
  if (/^#?[0-9a-f]+$/i.test(low) && !(low in NAMED_HEX)) {
    const body = low.replace("#", "");
    if ([3, 4, 6, 8].includes(body.length) && (low.startsWith("#") || bareFormat === "hex")) {
      return parse(`#${body}`) ?? undefined;
    }
  }
  if (bareFormat && !low.startsWith("#") && !m) {
    const bare = parseBare(bareFormat, low);
    if (bare) return bare;
  }
  if (/^[a-z]+$/.test(low)) return low in NAMED_HEX ? parse(NAMED_HEX[low]) : undefined;
  if (low === "currentcolor") return undefined;
  const p = parse(low);
  return p ?? undefined;
}

/** Parses a colour or throws a friendly error that quotes the offending text. */
export function parseColor(text: unknown, label = "color", bareFormat?: string): Col {
  const s = typeof text === "string" ? text : text === undefined || text === null ? "" : String(text);
  if (!s.trim()) throw bad("INVALID_COLOR", runtimeT("colorTools.errors.empty", { label }));
  if (s.length > MAX_COLOR_TEXT) throw bad("INVALID_COLOR", runtimeT("colorTools.errors.tooLong", { label, max: MAX_COLOR_TEXT }));
  const c = tryParse(s, bareFormat);
  if (!c) throw bad("INVALID_COLOR", runtimeT("colorTools.errors.invalid", { label, value: s.trim().slice(0, 40) }));
  return c;
}

// ----------------------------------------------------------------------------------------------------------------- YUV / YCbCr / CMYK

/** BT.601 analogue YUV (Y 0-1, U about +-0.436, V about +-0.615) from gamma-encoded sRGB. */
export function rgbToYuv(r: number, g: number, b: number): [number, number, number] {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return [y, 0.492 * (b - y), 0.877 * (r - y)];
}
export function yuvToColor(y: number, u: number, v: number): Col {
  const r = y + v / 0.877;
  const b = y + u / 0.492;
  const g = (y - 0.299 * r - 0.114 * b) / 0.587;
  return { mode: "rgb", r, g, b };
}
/** JPEG / JFIF full-range BT.601 YCbCr, 0-255. */
export function rgbToYcbcr(r: number, g: number, b: number): [number, number, number] {
  const R = r * 255;
  const G = g * 255;
  const B = b * 255;
  return [0.299 * R + 0.587 * G + 0.114 * B, 128 - 0.168736 * R - 0.331264 * G + 0.5 * B, 128 + 0.5 * R - 0.418688 * G - 0.081312 * B];
}
export function ycbcrToColor(y: number, cb: number, cr: number): Col {
  return fromBytes(y + 1.402 * (cr - 128), y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128), y + 1.772 * (cb - 128));
}
/** Naive device CMYK (no ICC profile): K = 1 - max(R, G, B). */
export function rgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}

// ----------------------------------------------------------------------------------------------------------------- formats

export const FORMAT_IDS = [
  "hex",
  "hex8",
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hsv",
  "hwb",
  "cmyk",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "xyz",
  "yuv",
  "ycbcr",
  "hsi",
  "linear-rgb",
  "display-p3",
  "adobe-rgb",
  "rec2020",
  "prophoto",
  "name",
  "css",
] as const;
export type FormatId = (typeof FORMAT_IDS)[number];

export interface FormatOptions {
  precision: number;
  upper: boolean;
  /** CSS Color 4 space-separated syntax instead of the legacy comma syntax. */
  modern: boolean;
  gamut: GamutPolicy;
  whitePoint: "d50" | "d65";
}
export const DEFAULT_FORMAT: FormatOptions = { precision: 2, upper: false, modern: false, gamut: "map", whitePoint: "d65" };

export interface Formatted {
  text: string;
  /** Named channel values (unrounded to the precision only where the format is a plain number list). */
  values: Record<string, number | string>;
  outOfGamut: boolean;
  how: Srgb["how"];
}

const pct = (v: number, p: number) => `${round(v * 100, p)}%`;
const alphaPart = (a: number, o: FormatOptions, force = false) => (a < 1 || force ? `${o.modern ? " / " : ", "}${round(a, 3)}` : "");
const join = (parts: (string | number)[], o: FormatOptions) => parts.join(o.modern ? " " : ", ");

/** The nearest CSS named colour by sRGB distance (exact when the colour is a CSS colour). */
export function nearestNamed(c: Col, count = 1): { name: string; hex: string; distance: number }[] {
  const s = toBytes(c);
  const list = Object.entries(NAMED_HEX).map(([name, hex]) => {
    const d = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
    const dist = Math.sqrt((d[0] - s.r) ** 2 + (d[1] - s.g) ** 2 + (d[2] - s.b) ** 2);
    return { name, hex, distance: round(dist, 2) };
  });
  list.sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name));
  return list.slice(0, count);
}

/** Formats a colour. Out-of-sRGB colours are gamut-mapped only for the sRGB-bound formats (hex, rgb, hsl, hsv, hwb, cmyk, yuv, ycbcr, hsi). */
export function formatColor(c: Col, id: FormatId, opt: Partial<FormatOptions> = {}): Formatted {
  const o = { ...DEFAULT_FORMAT, ...opt };
  const p = o.precision;
  const srgb = toSrgb(c, o.gamut);
  const sRgbCol: Col = { mode: "rgb", r: srgb.r, g: srgb.g, b: srgb.b, alpha: srgb.a };
  const meta = (text: string, values: Record<string, number | string>, own = false): Formatted => ({
    text,
    values,
    outOfGamut: own ? false : srgb.outOfGamut,
    how: own ? "none" : srgb.how,
  });
  const a = srgb.a;
  switch (id) {
    case "hex": {
      const h = hexOf(c, o.gamut, false, o.upper);
      return meta(h.length === 9 ? h.slice(0, 7) : h, { hex: h.length === 9 ? h.slice(0, 7) : h });
    }
    case "hex8": {
      const h = hexOf(c, o.gamut, true, o.upper);
      return meta(h, { hex8: h });
    }
    case "rgb":
    case "rgba": {
      const b = toBytes(c, o.gamut);
      const withA = id === "rgba" || b.a < 1;
      const fn = withA && !o.modern ? "rgba" : "rgb";
      const text = `${fn}(${join([b.r, b.g, b.b], o)}${withA ? alphaPart(b.a, o, true) : ""})`;
      return meta(text, { r: b.r, g: b.g, b: b.b, a: b.a });
    }
    case "hsl":
    case "hsla": {
      const h = to("hsl", sRgbCol);
      const [hh, s, l] = [num(h, "h"), num(h, "s"), num(h, "l")];
      const withA = id === "hsla" || a < 1;
      const fn = withA && !o.modern ? "hsla" : "hsl";
      return meta(`${fn}(${join([round(hh, p), pct(s, p), pct(l, p)], o)}${withA ? alphaPart(a, o, true) : ""})`, {
        h: round(hh, p),
        s: round(s * 100, p),
        l: round(l * 100, p),
        a: round(a, 3),
      });
    }
    case "hsv": {
      const h = to("hsv", sRgbCol);
      const v = [round(num(h, "h"), p), round(num(h, "s") * 100, p), round(num(h, "v") * 100, p)];
      return meta(`hsv(${join([v[0], `${v[1]}%`, `${v[2]}%`], o)}${alphaPart(a, o)})`, { h: v[0], s: v[1], v: v[2], a: round(a, 3) });
    }
    case "hwb": {
      const h = to("hwb", sRgbCol);
      const v = [round(num(h, "h"), p), round(num(h, "w") * 100, p), round(num(h, "b") * 100, p)];
      return meta(`hwb(${v[0]} ${v[1]}% ${v[2]}%${alphaPart(a, { ...o, modern: true })})`, { h: v[0], w: v[1], b: v[2], a: round(a, 3) });
    }
    case "hsi": {
      const h = to("hsi", sRgbCol);
      const v = [round(num(h, "h"), p), round(num(h, "s") * 100, p), round(num(h, "i") * 100, p)];
      return meta(`hsi(${join([v[0], `${v[1]}%`, `${v[2]}%`], o)})`, { h: v[0], s: v[1], i: v[2] });
    }
    case "cmyk": {
      const k = rgbToCmyk(srgb.r, srgb.g, srgb.b).map((x) => round(x * 100, p));
      return meta(
        `cmyk(${join(
          k.map((x) => `${x}%`),
          o,
        )})`,
        { c: k[0], m: k[1], y: k[2], k: k[3] },
      );
    }
    case "yuv": {
      const y = rgbToYuv(srgb.r, srgb.g, srgb.b).map((x) => round(x, Math.max(p, 3)));
      return meta(`yuv(${join(y, o)})`, { y: y[0], u: y[1], v: y[2] });
    }
    case "ycbcr": {
      const y = rgbToYcbcr(srgb.r, srgb.g, srgb.b).map((x) => round(x, p));
      return meta(`ycbcr(${join(y, o)})`, { y: y[0], cb: y[1], cr: y[2] });
    }
    case "lab":
    case "lch": {
      const mode = (id === "lab" ? "lab" : "lch") + (o.whitePoint === "d65" ? "65" : "");
      const v = to(mode, c);
      const keys = id === "lab" ? ["l", "a", "b"] : ["l", "c", "h"];
      const vals = keys.map((k) => round(num(v, k), p));
      const wp = o.whitePoint === "d65" ? "D65" : "D50";
      return meta(
        `${id}(${vals.join(" ")}${alphaPart(alphaOf(c), { ...o, modern: true })})`,
        { [keys[0]]: vals[0], [keys[1]]: vals[1], [keys[2]]: vals[2], whitePoint: wp },
        true,
      );
    }
    case "oklab":
    case "oklch": {
      const v = to(id, c);
      const keys = id === "oklab" ? ["l", "a", "b"] : ["l", "c", "h"];
      const vals = keys.map((k, i) => round(num(v, k), i === 0 ? 4 : id === "oklch" && k === "h" ? p : 4));
      return meta(
        `${id}(${vals.join(" ")}${alphaPart(alphaOf(c), { ...o, modern: true })})`,
        { [keys[0]]: vals[0], [keys[1]]: vals[1], [keys[2]]: vals[2] },
        true,
      );
    }
    case "xyz": {
      const v = to(o.whitePoint === "d50" ? "xyz50" : "xyz65", c);
      const vals = ["x", "y", "z"].map((k) => round(num(v, k), 5));
      return meta(
        `color(xyz-${o.whitePoint} ${vals.join(" ")}${alphaPart(alphaOf(c), { ...o, modern: true })})`,
        { x: vals[0], y: vals[1], z: vals[2] },
        true,
      );
    }
    case "linear-rgb":
    case "display-p3":
    case "adobe-rgb":
    case "rec2020":
    case "prophoto": {
      const mode = { "linear-rgb": "lrgb", "display-p3": "p3", "adobe-rgb": "a98", rec2020: "rec2020", prophoto: "prophoto" }[id];
      const css = {
        "linear-rgb": "srgb-linear",
        "display-p3": "display-p3",
        "adobe-rgb": "a98-rgb",
        rec2020: "rec2020",
        prophoto: "prophoto-rgb",
      }[id];
      const v = to(mode, c);
      const raw = ["r", "g", "b"].map((k) => num(v, k));
      // A colour outside the target gamut is mapped with the CSS Color 4 algorithm, not silently clamped.
      const inside = raw.every((x) => x >= -EPS && x <= 1 + EPS);
      const m = inside ? v : toGamut(mode, "oklch")(c);
      const vals = ["r", "g", "b"].map((k) => round(clamp(num(m, k)), 5));
      return {
        text: `color(${css} ${vals.join(" ")}${alphaPart(alphaOf(c), { ...o, modern: true })})`,
        values: { r: vals[0], g: vals[1], b: vals[2] },
        outOfGamut: !inside,
        how: inside ? "none" : "css-gamut-map",
      };
    }
    case "name": {
      const near = nearestNamed(c)[0];
      return meta(near.distance === 0 ? near.name : `${near.name} (nearest)`, { name: near.name, distance: near.distance });
    }
    case "css":
    default: {
      // Channels from 8-bit pixels are long fractions (160/255): five decimals, like the other color() formats.
      const short = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === "number" ? round(v, 5) : v])) as unknown as Col;
      return meta(formatCss(short), { css: formatCss(short) }, true);
    }
  }
}

/** The colour in each common format, for reports. */
export function allFormats(c: Col, opt: Partial<FormatOptions> = {}): Record<string, string> & { hex: string } {
  const ids: FormatId[] = ["rgb", "hsl", "hsv", "hwb", "cmyk", "lab", "lch", "oklab", "oklch", "display-p3"];
  const out: Record<string, string> & { hex: string } = { hex: formatColor(c, "hex", opt).text };
  for (const id of ids) out[id] = formatColor(c, id, opt).text;
  if (alphaOf(c) < 1) out.hex8 = formatColor(c, "hex8", opt).text;
  out.name = formatColor(c, "name", opt).text;
  return out;
}

/** Linear-light sRGB channels of the (mapped) colour. */
export function linearSrgb(c: Col, policy: GamutPolicy = "map"): [number, number, number] {
  const l = to("lrgb", mapToSrgb(c, policy));
  return [num(l, "r"), num(l, "g"), num(l, "b")];
}

export const channel = num;
export const convert = to;
