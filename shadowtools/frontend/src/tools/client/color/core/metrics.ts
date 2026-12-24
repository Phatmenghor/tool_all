/* Colour science helpers: WCAG 2.x contrast, APCA, Delta E, colour-vision simulation, colour temperature, blending and hue harmonies. */
import { converter, interpolate, wcagLuminance } from "culori/fn";
import { alphaOf, channel, clamp, convert, fromBytes, mapToSrgb, round, toSrgb, type Col } from "./space";

// ----------------------------------------------------------------------------------------------------------------- compositing

/** Source-over compositing of `fg` onto an opaque `bg` in gamma-encoded sRGB (what browsers do). */
export function flatten(fg: Col, bg: Col): Col {
  const f = toSrgb(fg);
  const b = toSrgb(bg);
  const a = f.a;
  const mixc = (x: number, y: number) => x * a + y * b.a * (1 - a);
  const outA = a + b.a * (1 - a);
  const div = outA || 1;
  return { mode: "rgb", r: mixc(f.r, b.r) / div, g: mixc(f.g, b.g) / div, b: mixc(f.b, b.b) / div, alpha: outA };
}

// ----------------------------------------------------------------------------------------------------------------- luminance / WCAG

/** WCAG 2.x relative luminance (0 black .. 1 white) of the sRGB-mapped colour. */
export function relativeLuminance(c: Col): number {
  const s = mapToSrgb(c);
  return wcagLuminance({ ...s, alpha: undefined });
}

/** WCAG 2.x contrast ratio (1..21). Semi-transparent foregrounds are composited over `bg` first. */
export function contrastRatio(fg: Col, bg: Col): number {
  const bgOpaque = flatten(bg, { mode: "rgb", r: 1, g: 1, b: 1 });
  const front = alphaOf(fg) < 1 ? flatten(fg, bgOpaque) : fg;
  const l1 = relativeLuminance(front);
  const l2 = relativeLuminance(bgOpaque);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export interface WcagLevels {
  normalAA: boolean;
  normalAAA: boolean;
  largeAA: boolean;
  largeAAA: boolean;
  uiAA: boolean;
}
export const wcagLevels = (ratio: number): WcagLevels => ({
  normalAA: ratio >= 4.5,
  normalAAA: ratio >= 7,
  largeAA: ratio >= 3,
  largeAAA: ratio >= 4.5,
  uiAA: ratio >= 3,
});

// ----------------------------------------------------------------------------------------------------------------- APCA

/** APCA-W3 version implemented here; experimental, not part of WCAG 2.x. */
export const APCA_VERSION = "APCA-W3 0.0.98G-4g (sRGB, 'SAPC' constants)";

const APCA = {
  trc: 2.4,
  co: [0.2126729, 0.7151522, 0.072175],
  normBG: 0.56,
  normTXT: 0.57,
  revTXT: 0.62,
  revBG: 0.65,
  blkThrs: 0.022,
  blkClmp: 1.414,
  scale: 1.14,
  offset: 0.027,
  deltaYmin: 0.0005,
  loClip: 0.1,
};

function apcaY(c: Col): number {
  const s = toSrgb(c);
  return [s.r, s.g, s.b].reduce((acc, v, i) => acc + APCA.co[i] * v ** APCA.trc, 0);
}

/** APCA lightness contrast Lc (about -108 .. +106): positive = dark text on a light background, negative = light text on dark. */
export function apcaContrast(text: Col, background: Col): number {
  const bgFlat = flatten(background, { mode: "rgb", r: 1, g: 1, b: 1 });
  const txtFlat = alphaOf(text) < 1 ? flatten(text, bgFlat) : text;
  let txtY = apcaY(txtFlat);
  let bgY = apcaY(bgFlat);
  const soft = (y: number) => (y < APCA.blkThrs ? y + (APCA.blkThrs - y) ** APCA.blkClmp : y);
  txtY = soft(txtY);
  bgY = soft(bgY);
  if (Math.abs(bgY - txtY) < APCA.deltaYmin) return 0;
  let out: number;
  if (bgY > txtY) {
    const sapc = (bgY ** APCA.normBG - txtY ** APCA.normTXT) * APCA.scale;
    out = sapc < APCA.loClip ? 0 : sapc - APCA.offset;
  } else {
    const sapc = (bgY ** APCA.revBG - txtY ** APCA.revTXT) * APCA.scale;
    out = sapc > -APCA.loClip ? 0 : sapc + APCA.offset;
  }
  return out * 100;
}

/** Rough APCA guidance bands for body text (bronze simple lookup, indicative only). */
export function apcaGuidance(lc: number): string {
  const a = Math.abs(lc);
  if (a >= 90) return "Lc 90+: preferred for body text and fluent reading";
  if (a >= 75) return "Lc 75+: minimum for body text";
  if (a >= 60) return "Lc 60+: minimum for large or non-body content text";
  if (a >= 45) return "Lc 45+: minimum for large headlines";
  if (a >= 30) return "Lc 30+: minimum for incidental text and placeholders";
  if (a >= 15) return "Lc 15+: non-text elements only";
  return "Lc below 15: not readable";
}

// ----------------------------------------------------------------------------------------------------------------- Delta E

export type Lab = [number, number, number];

export const labOf = (c: Col, whitePoint: "d50" | "d65" = "d65"): Lab => {
  const l = convert(whitePoint === "d50" ? "lab" : "lab65", c);
  return [channel(l, "l"), channel(l, "a"), channel(l, "b")];
};

/** CIE 1976 Delta E*ab. */
export const deltaE76 = (x: Lab, y: Lab) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);

/** CIE 1994 Delta E*94 (graphic arts weights by default, textiles with `textiles`). */
export function deltaE94(x: Lab, y: Lab, textiles = false): number {
  const [kL, k1, k2] = textiles ? [2, 0.048, 0.014] : [1, 0.045, 0.015];
  const dL = x[0] - y[0];
  const c1 = Math.hypot(x[1], x[2]);
  const c2 = Math.hypot(y[1], y[2]);
  const dC = c1 - c2;
  const dH2 = Math.max(0, (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2 - dC ** 2);
  const sC = 1 + k1 * c1;
  const sH = 1 + k2 * c1;
  return Math.sqrt((dL / kL) ** 2 + (dC / sC) ** 2 + dH2 / sH ** 2);
}

/** CIEDE2000, following Sharma, Wu and Dalal (2005). */
export function deltaE2000(x: Lab, y: Lab): number {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const [L1, a1, b1] = x;
  const [L2, a2, b2] = y;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const hp = (b: number, a: number) => (b === 0 && a === 0 ? 0 : (Math.atan2(b, a) * deg + 360) % 360);
  const h1p = hp(b1, a1p);
  const h2p = hp(b2, a2p);
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lbp = (L1 + L2) / 2;
  const Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbp += h1p + h2p < 360 ? 360 : -360;
    hbp /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hbp - 30) * rad) +
    0.24 * Math.cos(2 * hbp * rad) +
    0.32 * Math.cos((3 * hbp + 6) * rad) -
    0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp;
  const Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}

export type DeltaMethod = "cie76" | "cie94" | "ciede2000";
export function deltaE(a: Col, b: Col, method: DeltaMethod = "ciede2000", whitePoint: "d50" | "d65" = "d65"): number {
  const x = labOf(a, whitePoint);
  const y = labOf(b, whitePoint);
  return method === "cie76" ? deltaE76(x, y) : method === "cie94" ? deltaE94(x, y) : deltaE2000(x, y);
}

/** Plain-language reading of a Delta E value. */
export function deltaEMeaning(d: number): string {
  if (d < 1) return "not perceptible by the human eye";
  if (d < 2) return "perceptible only by close observation";
  if (d < 10) return "perceptible at a glance";
  if (d < 50) return "colours are more similar than opposite";
  return "colours are clearly different";
}

// ----------------------------------------------------------------------------------------------------------------- colour vision deficiency

export type CvdType = "protan" | "deutan" | "tritan" | "achromat";
export type CvdMethod = "machado" | "vienot";

type M3 = [[number, number, number], [number, number, number], [number, number, number]];
/** Machado, Oliveira and Fernandes (2009) matrices at severity 1.0, applied to linear sRGB. */
const MACHADO: Record<Exclude<CvdType, "achromat">, M3> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};
/** Viene, Brettel and Mollon (1999) dichromat matrices for linear sRGB (protan and deutan only). */
const VIENOT: Partial<Record<CvdType, M3>> = {
  protan: [
    [0.11238, 0.88762, 0],
    [0.11238, 0.88762, 0],
    [0.00401, -0.00401, 1],
  ],
  deutan: [
    [0.29275, 0.70725, 0],
    [0.29275, 0.70725, 0],
    [-0.02234, 0.02234, 1],
  ],
};

export const CVD_SOURCES = {
  machado:
    "Machado, Oliveira & Fernandes (2009), severity 1.0 matrices; intermediate severities are a linear blend with identity (approximation)",
  vienot: "Viénot, Brettel & Mollon (1999) dichromat matrices (protanopia and deuteranopia only)",
} as const;

/** Simulates colour-vision deficiency. `severity` 1 = dichromacy (-opia), 0.5-0.6 = anomalous trichromacy (-omaly). A simulation, not a diagnosis. */
export function simulateCvd(c: Col, type: CvdType, severity = 1, method: CvdMethod = "machado"): Col {
  const s = clamp(severity);
  const lin = convert("lrgb", mapToSrgb(c));
  const v: [number, number, number] = [channel(lin, "r"), channel(lin, "g"), channel(lin, "b")];
  let out: [number, number, number];
  if (type === "achromat") {
    const y = 0.2126729 * v[0] + 0.7151522 * v[1] + 0.072175 * v[2];
    out = [v[0] + (y - v[0]) * s, v[1] + (y - v[1]) * s, v[2] + (y - v[2]) * s];
  } else {
    const m = (method === "vienot" ? VIENOT[type] : undefined) ?? MACHADO[type];
    out = [0, 1, 2].map((i) => {
      const full = m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2];
      return v[i] + (full - v[i]) * s;
    }) as [number, number, number];
  }
  const back = convert("rgb", { mode: "lrgb", r: clamp(out[0]), g: clamp(out[1]), b: clamp(out[2]), alpha: alphaOf(c) });
  return back;
}

// ----------------------------------------------------------------------------------------------------------------- temperature

/** Approximate sRGB colour of a black body at `kelvin` (Tanner Helland's curve fit; 1000-40000 K). Approximate, not CIE Planckian-locus exact. */
export function kelvinToRgb(kelvin: number): Col {
  const t = clamp(kelvin, 1000, 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const cl = (v: number) => Math.round(clamp(v, 0, 255));
  return fromBytes(cl(r), cl(g), cl(b));
}

/** Correlated colour temperature by McCamy's approximation (valid roughly 2000-12500 K near the Planckian locus). */
export function mccamyCct(c: Col): number {
  const x = convert("xyz65", mapToSrgb(c));
  const X = channel(x, "x");
  const Y = channel(x, "y");
  const Z = channel(x, "z");
  const sum = X + Y + Z || 1;
  const cx = X / sum;
  const cy = Y / sum;
  const n = (cx - 0.332) / (0.1858 - cy);
  return 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33;
}

// ----------------------------------------------------------------------------------------------------------------- mixing / interpolation

export const MIX_SPACES = ["rgb", "lrgb", "hsl", "hwb", "lab", "lch", "oklab", "oklch"] as const;
export type MixSpace = (typeof MIX_SPACES)[number];

/** Interpolates between colours in a colour space (hue takes the shorter arc); `t` runs 0..1 over the whole list. */
export function interpolateIn(colors: Col[], space: MixSpace, t: number): Col {
  if (colors.length === 1) return colors[0];
  return interpolate(colors, space)(clamp(t));
}
export const steps = (colors: Col[], space: MixSpace, n: number): Col[] =>
  Array.from({ length: n }, (_, i) => interpolateIn(colors, space, n === 1 ? 0 : i / (n - 1)));

/** Lightness, chroma and hue of the colour in OKLCH (hue 0 for greys). */
export function oklchOf(c: Col): { l: number; c: number; h: number } {
  const o = converter("oklch")(c);
  return { l: channel(o, "l"), c: channel(o, "c"), h: typeof o.h === "number" && Number.isFinite(o.h) ? o.h : 0 };
}
export const fromOklch = (l: number, c: number, h: number, alpha = 1): Col => ({ mode: "oklch", l, c, h, alpha });

// ----------------------------------------------------------------------------------------------------------------- blend modes (W3C Compositing and Blending Level 1)

export const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
] as const;
export type BlendMode = (typeof BLEND_MODES)[number];

type V3 = [number, number, number];
const lum = (c: V3) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const clipColor = (c: V3): V3 => {
  const l = lum(c);
  const n = Math.min(...c);
  const x = Math.max(...c);
  let o = c;
  if (n < 0) o = o.map((v) => l + ((v - l) * l) / (l - n)) as V3;
  if (x > 1) o = o.map((v) => l + ((v - l) * (1 - l)) / (x - l)) as V3;
  return o;
};
const setLum = (c: V3, l: number): V3 => {
  const d = l - lum(c);
  return clipColor([c[0] + d, c[1] + d, c[2] + d]);
};
const sat = (c: V3) => Math.max(...c) - Math.min(...c);
const setSat = (c: V3, s: number): V3 => {
  const idx = [0, 1, 2].sort((a, b) => c[a] - c[b]);
  const out: V3 = [0, 0, 0];
  const [mn, md, mx] = idx;
  if (c[mx] > c[mn]) {
    out[md] = ((c[md] - c[mn]) * s) / (c[mx] - c[mn]);
    out[mx] = s;
  }
  return out;
};

function blendChannel(mode: BlendMode, cb: number, cs: number): number {
  switch (mode) {
    case "multiply":
      return cb * cs;
    case "screen":
      return cb + cs - cb * cs;
    case "overlay":
      return blendChannel("hard-light", cs, cb);
    case "darken":
      return Math.min(cb, cs);
    case "lighten":
      return Math.max(cb, cs);
    case "color-dodge":
      return cb === 0 ? 0 : cs >= 1 ? 1 : Math.min(1, cb / (1 - cs));
    case "color-burn":
      return cb >= 1 ? 1 : cs <= 0 ? 0 : 1 - Math.min(1, (1 - cb) / cs);
    case "hard-light":
      return cs <= 0.5 ? cb * 2 * cs : blendChannel("screen", cb, 2 * cs - 1);
    case "soft-light": {
      if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
      const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
      return cb + (2 * cs - 1) * (d - cb);
    }
    case "difference":
      return Math.abs(cb - cs);
    case "exclusion":
      return cb + cs - 2 * cb * cs;
    default:
      return cs;
  }
}

/** Blends a source colour over a backdrop with a CSS blend mode (gamma-encoded sRGB, then source-over with the source alpha). */
export function blend(source: Col, backdrop: Col, mode: BlendMode): Col {
  const s = toSrgb(source);
  const b = toSrgb(backdrop);
  const cs: V3 = [s.r, s.g, s.b];
  const cb: V3 = [b.r, b.g, b.b];
  let mixed: V3;
  if (mode === "hue") mixed = setLum(setSat(cs, sat(cb)), lum(cb));
  else if (mode === "saturation") mixed = setLum(setSat(cb, sat(cs)), lum(cb));
  else if (mode === "color") mixed = setLum(cs, lum(cb));
  else if (mode === "luminosity") mixed = setLum(cb, lum(cs));
  else mixed = [0, 1, 2].map((i) => blendChannel(mode, cb[i], cs[i])) as V3;
  const ab = b.a;
  const as = s.a;
  const ar = as + ab * (1 - as);
  const comp = (i: number) => {
    const blended = (1 - ab) * cs[i] + ab * mixed[i];
    return ar === 0 ? 0 : (as * blended + (1 - as) * ab * cb[i]) / ar;
  };
  return { mode: "rgb", r: clamp(comp(0)), g: clamp(comp(1)), b: clamp(comp(2)), alpha: ar };
}

// ----------------------------------------------------------------------------------------------------------------- harmonies

export const HARMONIES = [
  "complementary",
  "split-complementary",
  "analogous",
  "triadic",
  "tetradic",
  "square",
  "monochromatic",
  "double-split-complementary",
] as const;
export type Harmony = (typeof HARMONIES)[number];
export type HueSpace = "hsl" | "oklch";

const HUE_OFFSETS: Record<Exclude<Harmony, "monochromatic">, number[]> = {
  complementary: [0, 180],
  "split-complementary": [0, 150, 210],
  analogous: [-30, 0, 30],
  triadic: [0, 120, 240],
  tetradic: [0, 60, 180, 240],
  square: [0, 90, 180, 270],
  "double-split-complementary": [-30, 0, 30, 150, 210],
};

/** Rotates the hue of a colour by `deg` in HSL or OKLCH. */
export function rotateHue(c: Col, deg: number, space: HueSpace = "hsl"): Col {
  const o = convert(space, c);
  const h = typeof o.h === "number" && Number.isFinite(o.h) ? o.h : 0;
  return { ...o, h: (((h + deg) % 360) + 360) % 360 };
}

/** The colours of a harmony around `base`. `angle` sets the analogous spread. */
export function harmonyColors(base: Col, harmony: Harmony, space: HueSpace = "hsl", angle = 30): Col[] {
  if (harmony === "monochromatic") {
    const o = convert(space, base);
    const key = space === "hsl" ? "l" : "l";
    return [0.25, 0.4, 0.55, 0.7, 0.85].map((v) => ({ ...o, [key]: v }));
  }
  const offsets = harmony === "analogous" ? [-angle, 0, angle] : HUE_OFFSETS[harmony];
  return offsets.map((d) => rotateHue(base, d, space));
}

export const fmtNum = (v: number, p = 2) => String(round(v, p));
