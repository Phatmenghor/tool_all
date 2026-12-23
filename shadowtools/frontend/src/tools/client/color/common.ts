/* Shared colour maths & parser for all 22 Color Tools (port of color_common.py). */
import CSS_COLORS from "../shared/css-colors.json";
import { ClientToolError } from "../shared/report";
import { Opts } from "../shared/opts";
import { runtimeT } from "@/i18n/runtime";

export interface Color {
  r: number;
  g: number;
  b: number;
  a: number;
  clipped: boolean;
}

export const NAMED: Record<string, [number, number, number]> = Object.fromEntries(
  Object.entries(CSS_COLORS as Record<string, string>).map(([k, hex]) => [
    k,
    [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)],
  ]),
);

export const UNIQUE: Record<string, [number, number, number]> = (() => {
  const seen = new Map<string, string>();
  for (const name of Object.keys(NAMED).sort()) {
    if (name.includes("grey")) continue;
    const key = NAMED[name].join(",");
    if (!seen.has(key)) seen.set(key, name);
  }
  const out: Record<string, [number, number, number]> = {};
  for (const [k, name] of seen.entries()) {
    const [r, g, b] = k.split(",").map(Number);
    out[name] = [r, g, b];
  }
  return out;
})();

export const err = (code: string, msg: string) => new ClientToolError(code, msg);
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const byte = (v: number) => Math.floor(clamp(v, 0, 255) + 0.5);
export const hexOf = (c: Color | [number, number, number]) => {
  const [r, g, b] = Array.isArray(c) ? c : [c.r, c.g, c.b];
  return `#${byte(r).toString(16).padStart(2, "0").toUpperCase()}${byte(g).toString(16).padStart(2, "0").toUpperCase()}${byte(b).toString(16).padStart(2, "0").toUpperCase()}`;
};
export const hex8Of = (c: Color) =>
  hexOf(c) +
  byte(c.a * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
export const rgbStr = (c: Color | [number, number, number]) => {
  const [r, g, b] = Array.isArray(c) ? c : [c.r, c.g, c.b];
  return `rgb(${byte(r)}, ${byte(g)}, ${byte(b)})`;
};
export const mk = (r: number, g: number, b: number, a = 1, clipped = false): Color => ({
  r: clamp(r, 0, 255),
  g: clamp(g, 0, 255),
  b: clamp(b, 0, 255),
  a: clamp(a),
  clipped: clipped || !(r >= -0.0005 && r <= 255.0005 && g >= -0.0005 && g <= 255.0005 && b >= -0.0005 && b <= 255.0005),
});
export const rgb01 = (c: Color): [number, number, number] => [c.r / 255, c.g / 255, c.b / 255];
export const from01 = (r: number, g: number, b: number, a = 1) => mk(r * 255, g * 255, b * 255, a);

// ------------------------------------------------------------------------------------------------- spaces
export const srgbToLin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linToSrgb = (v: number) => {
  const x = Math.max(v, 0);
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};
export const linOf = (c: Color): [number, number, number] => {
  const [r, g, b] = rgb01(c);
  return [srgbToLin(r), srgbToLin(g), srgbToLin(b)];
};
export const fromLin = (r: number, g: number, b: number, a = 1) => from01(linToSrgb(r), linToSrgb(g), linToSrgb(b), a);

const mul3 = (m: readonly (readonly [number, number, number])[], v: [number, number, number]): [number, number, number] => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

const M_RGB_XYZ = [
  [0.4124564, 0.3575761, 0.1804375],
  [0.2126729, 0.7151522, 0.072175],
  [0.0193339, 0.119192, 0.9503041],
] as const;
const M_XYZ_RGB = [
  [3.2404542, -1.5371385, -0.4985314],
  [-0.969266, 1.8760108, 0.041556],
  [0.0556434, -0.2040259, 1.0572252],
] as const;
const M_D65_D50 = [
  [1.0478112, 0.0228866, -0.050127],
  [0.0295424, 0.9904844, -0.0170491],
  [-0.0092345, 0.0150436, 0.7521316],
] as const;
const M_D50_D65 = [
  [0.9555766, -0.0230393, 0.0631636],
  [-0.0282895, 1.0099416, 0.0210077],
  [0.0122982, -0.020483, 1.3299098],
] as const;
const WHITE: Record<"d65" | "d50", [number, number, number]> = { d65: [0.95047, 1.0, 1.08883], d50: [0.96422, 1.0, 0.82521] };
const EPS = 216 / 24389;
const KAPPA = 24389 / 27;

export const xyzOf = (c: Color) => mul3(M_RGB_XYZ, linOf(c));

export function rgbToLab(c: Color, wp: "d65" | "d50" = "d65"): [number, number, number] {
  let xyz = xyzOf(c);
  if (wp === "d50") xyz = mul3(M_D65_D50, xyz);
  const w = WHITE[wp];
  const f = [xyz[0] / w[0], xyz[1] / w[1], xyz[2] / w[2]].map((t) => (t > EPS ? t ** (1 / 3) : (KAPPA * t + 16) / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}

export function labToLin(L: number, a: number, b: number, wp: "d65" | "d50" = "d65"): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > EPS ? t ** 3 : (116 * t - 16) / KAPPA);
  const xr = inv(fx),
    zr = inv(fz);
  const yr = L > KAPPA * EPS ? ((L + 16) / 116) ** 3 : L / KAPPA;
  const w = WHITE[wp];
  let xyz: [number, number, number] = [xr * w[0], yr * w[1], zr * w[2]];
  if (wp === "d50") xyz = mul3(M_D50_D65, xyz);
  return mul3(M_XYZ_RGB, xyz);
}

export function labToLch(L: number, a: number, b: number): [number, number, number] {
  const c = Math.hypot(a, b);
  const h = c > 1e-4 ? ((((Math.atan2(b, a) * 180) / Math.PI) % 360) + 360) % 360 : 0;
  return [L, c, h];
}

export function rgbToOklab(c: Color): [number, number, number] {
  const [r, g, b] = linOf(c);
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const cbrt = (v: number) => (v < 0 ? -((-v) ** (1 / 3)) : v ** (1 / 3));
  const l_ = cbrt(l),
    m_ = cbrt(m),
    s_ = cbrt(s);
  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

export function oklabToLin(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3,
    m = m_ ** 3,
    s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const oklabToColor = (L: number, a: number, b: number, alpha = 1) => {
  const [r, g, bb] = oklabToLin(L, a, b);
  return mk(linToSrgb(r) * 255, linToSrgb(g) * 255, linToSrgb(bb) * 255, alpha);
};

export function rgbToHsl(c: Color): [number, number, number] {
  const [r, g, b] = rgb01(c);
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    l = (mx + mn) / 2,
    d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = l > 0 && l < 1 ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const hRaw = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(((hRaw * 60) % 360) + 360) % 360, s, l];
}

export function hslToColor(h: number, s: number, l: number, a = 1): Color {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  const table: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r, g, b] = table[Math.floor(hh / 60) % 6];
  return from01(r + m, g + m, b + m, a);
}

export function rgbToHsv(c: Color): [number, number, number] {
  const [r, g, b] = rgb01(c);
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    d = mx - mn;
  if (d === 0) return [0, 0, mx];
  const hRaw = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(((hRaw * 60) % 360) + 360) % 360, mx === 0 ? 0 : d / mx, mx];
}

export function hsvToColor(h: number, s: number, v: number, a = 1): Color {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  const table: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r, g, b] = table[Math.floor(hh / 60) % 6];
  return from01(r + m, g + m, b + m, a);
}

export function rgbToCmyk(c: Color): [number, number, number, number] {
  const [r, g, b] = rgb01(c);
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 1];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k];
}

export function luminance(c: Color): number {
  const [r, g, b] = linOf(c);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Color, b: Color): number {
  const la = luminance(a),
    lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function nearestName(c: Color, n = 1): [string, string][] {
  const lab = rgbToLab(c);
  const dist2 = (x: [number, number, number], y: [number, number, number]) => (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2;
  const ranked = Object.entries(UNIQUE).sort(
    (a, b) =>
      dist2(rgbToLab({ r: a[1][0], g: a[1][1], b: a[1][2], a: 1, clipped: false }), lab) -
      dist2(rgbToLab({ r: b[1][0], g: b[1][1], b: b[1][2], a: 1, clipped: false }), lab),
  );
  return ranked.slice(0, n).map(([name, rgb]) => [name, hexOf(rgb)]);
}

export const mixSrgb = (a: Color, b: Color, t: number) =>
  mk(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t);

export const SPACES = ["srgb", "linear", "oklab", "hsl", "oklch"] as const;

export function mixIn(space: string, a: Color, b: Color, t: number): Color {
  if (space === "srgb") return mixSrgb(a, b, t);
  if (space === "linear") {
    const la = linOf(a),
      lb = linOf(b);
    return fromLin(la[0] + (lb[0] - la[0]) * t, la[1] + (lb[1] - la[1]) * t, la[2] + (lb[2] - la[2]) * t, a.a + (b.a - a.a) * t);
  }
  if (space === "oklab") {
    const la = rgbToOklab(a),
      lb = rgbToOklab(b);
    return oklabToColor(la[0] + (lb[0] - la[0]) * t, la[1] + (lb[1] - la[1]) * t, la[2] + (lb[2] - la[2]) * t, a.a + (b.a - a.a) * t);
  }
  if (space === "hsl" || space === "oklch") {
    let ha: number, hb: number, sa: number, sb: number, la_: number, lb_: number;
    if (space === "hsl") {
      [ha, sa, la_] = rgbToHsl(a);
      [hb, sb, lb_] = rgbToHsl(b);
      if (sa < 1e-6) ha = hb;
      if (sb < 1e-6) hb = ha;
    } else {
      const o1 = rgbToOklab(a),
        o2 = rgbToOklab(b);
      [, sa, ha] = labToLch(o1[0], o1[1], o1[2]);
      [, sb, hb] = labToLch(o2[0], o2[1], o2[2]);
      if (sa < 1e-4) ha = hb;
      if (sb < 1e-4) hb = ha;
      la_ = o1[0];
      lb_ = o2[0];
    }
    const d = ((((hb - ha + 180) % 360) + 360) % 360) - 180;
    const h = (((ha + d * t) % 360) + 360) % 360;
    const s = sa + (sb - sa) * t,
      l = la_ + (lb_ - la_) * t,
      al = a.a + (b.a - a.a) * t;
    if (space === "hsl") return hslToColor(h, s, l, al);
    const rad = (h * Math.PI) / 180;
    return oklabToColor(l, s * Math.cos(rad), s * Math.sin(rad), al);
  }
  throw err("INVALID_OPTION", runtimeT("engineErrors.color.unknownColourSpace", { space }));
}

// ------------------------------------------------------------------------------------------------- parsing
const NUM_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/;

function parseNum(tok: string, what: string, opts: { pctScale?: number; hue?: boolean; src: string }): number {
  const t = tok.trim().toLowerCase();
  if (t === "none") return 0;
  const m = NUM_RE.exec(t);
  if (!m)
    throw err(
      "INVALID_COLOR",
      runtimeT("engineErrors.color.isNotAValidColourIs", { opts: opts.src.slice(0, 40), what, tok: tok.slice(0, 20) }),
    );
  const v = Number(m[0]);
  const unit = t.slice(m[0].length);
  if (!Number.isFinite(v)) throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColour", { opts: opts.src.slice(0, 40) }));
  if (opts.hue) {
    if (unit === "" || unit === "deg") return v;
    if (unit === "turn") return v * 360;
    if (unit === "rad") return (v * 180) / Math.PI;
    if (unit === "grad") return v * 0.9;
    throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColourUnknown", { opts: opts.src.slice(0, 40), unit }));
  }
  if (unit === "%") {
    if (opts.pctScale === undefined)
      throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColourA", { opts: opts.src.slice(0, 40), what }));
    return (v / 100) * opts.pctScale;
  }
  if (unit)
    throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColourUnexpected", { opts: opts.src.slice(0, 40), unit, what }));
  return v;
}

function parseAlpha(tok: string, src: string): number {
  const a = parseNum(tok, "alpha", { pctScale: 1, src });
  if (a < 0 || a > 1) throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColourAlpha", { src: src.slice(0, 40) }));
  return a;
}

function rng(v: number, lo: number, hi: number, what: string, src: string): number {
  if (v < lo || v > hi)
    throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColourMust", { src: src.slice(0, 40), what, lo, hi }));
  return v;
}

export function parseColor(raw: unknown, label = "color"): Color {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    throw err("INVALID_COLOR", runtimeT("engineErrors.color.pleaseEnterAForExample1e90ff", { label }));
  }
  const s = String(raw).trim();
  if (s.length > 80) throw err("INVALID_COLOR", runtimeT("engineErrors.color.thatIsTooLongToBe", { label }));
  const low = s.toLowerCase();
  if (low === "transparent") return { r: 0, g: 0, b: 0, a: 0, clipped: false };
  if (low in NAMED) {
    const [r, g, b] = NAMED[low];
    return { r, g, b, a: 1, clipped: false };
  }
  const h = low.startsWith("#") ? low.slice(1) : low;
  if (/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(h) && (low.startsWith("#") || [3, 6, 8].includes(h.length))) {
    const exp = h.length === 3 || h.length === 4 ? [...h].map((ch) => ch + ch).join("") : h;
    const v = [0, 2, 4].map((i) => parseInt(exp.slice(i, i + 2), 16));
    const a = exp.length === 8 ? parseInt(exp.slice(6, 8), 16) / 255 : 1;
    return { r: v[0], g: v[1], b: v[2], a, clipped: false };
  }
  const m = /^([a-z]+)\(\s*(.*?)\s*\)$/.exec(low);
  if (!m) throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAColourICan", { s: s.slice(0, 40) }));
  const fn = m[1];
  const args = m[2]
    .trim()
    .split(/[\s,/]+/)
    .filter(Boolean);
  const n = args.length;
  if (fn === "rgb" || fn === "rgba") {
    if (n !== 3 && n !== 4) throw err("INVALID_COLOR", runtimeT("engineErrors.color.needs3ColourValuesAndAn", { s: s.slice(0, 40) }));
    const ch = args.slice(0, 3).map((a) => rng(parseNum(a, "a channel", { pctScale: 255, src: s }), 0, 255, "each RGB channel", s));
    return { r: ch[0], g: ch[1], b: ch[2], a: n === 4 ? parseAlpha(args[3], s) : 1, clipped: false };
  }
  if (["hsl", "hsla", "hsv", "hsb", "hsva"].includes(fn)) {
    if (n !== 3 && n !== 4) throw err("INVALID_COLOR", runtimeT("engineErrors.color.needs3ValuesAndAnOptional", { s: s.slice(0, 40) }));
    const hh = ((parseNum(args[0], "hue", { hue: true, src: s }) % 360) + 360) % 360;
    const sa = rng(parseNum(args[1], "saturation", { pctScale: 100, src: s }), 0, 100, "saturation", s) / 100;
    const li = rng(parseNum(args[2], "lightness", { pctScale: 100, src: s }), 0, 100, "lightness or value", s) / 100;
    const a = n === 4 ? parseAlpha(args[3], s) : 1;
    return fn.startsWith("hsl") ? hslToColor(hh, sa, li, a) : hsvToColor(hh, sa, li, a);
  }
  if (fn === "cmyk") {
    if (n !== 4) throw err("INVALID_COLOR", runtimeT("engineErrors.color.needs4ValuesCmykCyanMagenta", { s: s.slice(0, 40) }));
    const [c, mg, y, k] = args.map((a) => rng(parseNum(a, "an ink value", { pctScale: 100, src: s }), 0, 100, "each CMYK value", s) / 100);
    return from01((1 - c) * (1 - k), (1 - mg) * (1 - k), (1 - y) * (1 - k));
  }
  if (["lab", "lch", "oklab", "oklch"].includes(fn)) {
    if (n !== 3 && n !== 4) throw err("INVALID_COLOR", runtimeT("engineErrors.color.needs3ValuesAndAnOptional", { s: s.slice(0, 40) }));
    const ok = fn.startsWith("ok");
    const lscale = ok ? 1 : 100;
    const L = rng(parseNum(args[0], "lightness", { pctScale: lscale, src: s }), 0, lscale, "lightness", s);
    const a_ = n === 4 ? parseAlpha(args[3], s) : 1;
    let x: number, y: number;
    if (fn.endsWith("lab")) {
      const ab = ok ? 0.4 : 125;
      x = parseNum(args[1], "a", { pctScale: ab, src: s });
      y = parseNum(args[2], "b", { pctScale: ab, src: s });
    } else {
      const cmax = ok ? 0.4 : 150;
      const cc = parseNum(args[1], "chroma", { pctScale: cmax, src: s });
      if (cc < 0) throw err("INVALID_COLOR", runtimeT("engineErrors.color.isNotAValidColourChroma", { s: s.slice(0, 40) }));
      const hh = (parseNum(args[2], "hue", { hue: true, src: s }) * Math.PI) / 180;
      x = cc * Math.cos(hh);
      y = cc * Math.sin(hh);
    }
    const lin = ok ? oklabToLin(L, x, y) : labToLin(L, x, y, "d50");
    const rgb = lin.map((v) => (v >= 0 ? linToSrgb(clamp(v, -1, 2)) : -linToSrgb(-clamp(v, -1, 2))));
    return mk(rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, a_);
  }
  throw err("INVALID_COLOR", runtimeT("engineErrors.color.usesWhichIsNotSupportedUse", { s: s.slice(0, 40), fn }));
}

export function colorOpt(o: Opts, name: string, def: string | null, label: string): Color {
  const v = o.raw[name];
  const val = v === null || v === undefined || String(v).trim() === "" ? def : v;
  return parseColor(val, label);
}

export function linesIn(o: Opts, name: string, label: string, minN = 1, maxN = 50): string[] {
  const raw = String(o.raw[name] ?? "");
  const out = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (out.length < minN)
    throw err("EMPTY_LIST", runtimeT("engineErrors.color.pleaseEnterAtLeastOne", { minN, label, s: minN > 1 ? "s" : "" }));
  if (out.length > maxN) throw err("INVALID_RANGE", runtimeT("engineErrors.color.tooManySMaximumIs", { label, maxN }));
  return out;
}

export function colorsList(o: Opts, name: string, label: string, minN = 1, maxN = 50): [string | null, Color][] {
  const out: [string | null, Color][] = [];
  for (const ln of linesIn(o, name, label, minN, maxN)) {
    let nm: string | null = null;
    let val = ln;
    const m = /^(.*?)\s*[:=;]\s*(.+)$/.exec(ln) || /^([^,()]+?)\s*,\s*([^,]+(?:\([^)]*\))?)$/.exec(ln);
    if (m && !/^\s*(?:rgb|hsl|hsv|hsb|cmyk|lab|lch|oklab|oklch)a?\(/i.test(ln)) {
      try {
        parseColor(m[2]);
        nm = m[1].trim();
        val = m[2].trim();
      } catch {
        /* use whole line */
      }
    }
    out.push([nm, parseColor(val, label)]);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- Delta E
export const deltaE76 = (l1: [number, number, number], l2: [number, number, number]) =>
  Math.hypot(l1[0] - l2[0], l1[1] - l2[1], l1[2] - l2[2]);

export function deltaE94(l1: [number, number, number], l2: [number, number, number]): number {
  const dL = l1[0] - l2[0],
    c1 = Math.hypot(l1[1], l1[2]),
    c2 = Math.hypot(l2[1], l2[2]),
    dC = c1 - c2;
  const dH2 = (l1[1] - l2[1]) ** 2 + (l1[2] - l2[2]) ** 2 - dC ** 2;
  const sc = 1 + 0.045 * c1,
    sh = 1 + 0.015 * c1;
  return Math.sqrt(dL ** 2 + (dC / sc) ** 2 + Math.max(dH2, 0) / sh ** 2);
}

export function deltaE2000(l1: [number, number, number], l2: [number, number, number]): number {
  const [L1, a1, b1] = l1,
    [L2, a2, b2] = l2;
  const C1 = Math.hypot(a1, b1),
    C2 = Math.hypot(a2, b2),
    Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1,
    a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1),
    C2p = Math.hypot(a2p, b2);
  const deg = (r: number) => ((((r * 180) / Math.PI) % 360) + 360) % 360;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h1p = b1 || a1p ? deg(Math.atan2(b1, a1p)) : 0;
  const h2p = b2 || a2p ? deg(Math.atan2(b2, a2p)) : 0;
  const dLp = L2 - L1,
    dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    const dh = h2p - h1p;
    dhp = dh > 180 ? dh - 360 : dh < -180 ? dh + 360 : dh;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2));
  const Lbp = (L1 + L2) / 2,
    Cbp = (C1p + C2p) / 2;
  let hbp: number;
  if (C1p * C2p === 0) hbp = h1p + h2p;
  else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
  else hbp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
  const T =
    1 -
    0.17 * Math.cos(rad(hbp - 30)) +
    0.24 * Math.cos(rad(2 * hbp)) +
    0.32 * Math.cos(rad(3 * hbp + 6)) -
    0.2 * Math.cos(rad(4 * hbp - 63));
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp,
    Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(rad(2 * dTheta)) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}
