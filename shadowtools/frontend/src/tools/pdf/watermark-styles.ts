/* Watermark styles: one definition drives both the PDF drawing (annotate-engines) and the gallery thumbnails (watermark-style-picker),
 * so the card a user taps looks like what lands on the page. */
export type WatermarkFont = "sans" | "serif" | "mono" | "script";
export type WatermarkAnchor = "tl" | "tr" | "bl" | "br" | "top" | "bottom" | "left" | "right";

export interface WatermarkStyle {
  id: string;
  label: string;
  group: "Center" | "Repeat" | "Stamp" | "Band" | "Edge";
  kind: "center" | "tile" | "anchor" | "stack";
  /** Degrees, counter-clockwise like PDF. */
  rotation: number;
  /** Multiplies the font-size option. */
  sizeScale?: number;
  opacity?: number;
  /** Suggested colour; picking the style sets it (the colour stays editable). */
  color?: string;
  /** Rectangle border around the text (a rubber stamp). */
  box?: boolean;
  /** Filled stripe behind the text. */
  band?: boolean;
  /** Tile only: every other row is shifted by half a column. */
  stagger?: boolean;
  /** Tile only: columns / rows used by the thumbnail and as density hints. */
  stack?: number;
  anchor?: WatermarkAnchor;
}

const GREY = "#64748b";
const RED = "#dc2626";
const BLUE = "#1d4ed8";
const GREEN = "#15803d";

export const WATERMARK_STYLES: WatermarkStyle[] = [
  { id: "diagonal", label: "Diagonal", group: "Center", kind: "center", rotation: 45, opacity: 0.25, color: GREY },
  {
    id: "diagonal-soft",
    label: "Soft diagonal",
    group: "Center",
    kind: "center",
    rotation: 30,
    sizeScale: 1.25,
    opacity: 0.14,
    color: GREY,
  },
  { id: "horizontal", label: "Horizontal", group: "Center", kind: "center", rotation: 0, opacity: 0.25, color: GREY },
  { id: "big-bold", label: "Big and faint", group: "Center", kind: "center", rotation: 0, sizeScale: 1.7, opacity: 0.1, color: GREY },
  { id: "triple", label: "Three lines", group: "Center", kind: "stack", rotation: 0, stack: 3, sizeScale: 0.8, opacity: 0.18, color: GREY },
  {
    id: "triple-diagonal",
    label: "Three diagonals",
    group: "Center",
    kind: "stack",
    rotation: 35,
    stack: 3,
    sizeScale: 0.8,
    opacity: 0.18,
    color: GREY,
  },

  { id: "tiled", label: "Tiled diagonal", group: "Repeat", kind: "tile", rotation: 45, sizeScale: 0.7, opacity: 0.2, color: GREY },
  { id: "tiled-straight", label: "Tiled straight", group: "Repeat", kind: "tile", rotation: 0, sizeScale: 0.6, opacity: 0.18, color: GREY },
  {
    id: "tiled-stagger",
    label: "Staggered tiles",
    group: "Repeat",
    kind: "tile",
    rotation: 30,
    stagger: true,
    sizeScale: 0.6,
    opacity: 0.2,
    color: GREY,
  },
  { id: "tiled-dense", label: "Dense tiles", group: "Repeat", kind: "tile", rotation: 45, sizeScale: 0.4, opacity: 0.16, color: GREY },

  {
    id: "stamp-red",
    label: "Red stamp",
    group: "Stamp",
    kind: "center",
    rotation: 18,
    box: true,
    sizeScale: 0.95,
    opacity: 0.6,
    color: RED,
  },
  {
    id: "stamp-straight",
    label: "Straight stamp",
    group: "Stamp",
    kind: "center",
    rotation: 0,
    box: true,
    sizeScale: 0.95,
    opacity: 0.55,
    color: BLUE,
  },
  {
    id: "stamp-green",
    label: "Approved stamp",
    group: "Stamp",
    kind: "center",
    rotation: 12,
    box: true,
    sizeScale: 0.95,
    opacity: 0.55,
    color: GREEN,
  },

  {
    id: "ribbon",
    label: "Diagonal ribbon",
    group: "Band",
    kind: "center",
    rotation: 45,
    band: true,
    sizeScale: 0.9,
    opacity: 0.4,
    color: GREY,
  },
  { id: "banner", label: "Banner", group: "Band", kind: "center", rotation: 0, band: true, sizeScale: 0.9, opacity: 0.4, color: BLUE },
  {
    id: "banner-red",
    label: "Red banner",
    group: "Band",
    kind: "center",
    rotation: 0,
    band: true,
    sizeScale: 0.9,
    opacity: 0.4,
    color: RED,
  },

  {
    id: "corner-tl",
    label: "Top left",
    group: "Edge",
    kind: "anchor",
    anchor: "tl",
    rotation: 0,
    sizeScale: 0.4,
    opacity: 0.5,
    color: GREY,
  },
  {
    id: "corner-tr",
    label: "Top right",
    group: "Edge",
    kind: "anchor",
    anchor: "tr",
    rotation: 0,
    sizeScale: 0.4,
    opacity: 0.5,
    color: GREY,
  },
  {
    id: "corner-bl",
    label: "Bottom left",
    group: "Edge",
    kind: "anchor",
    anchor: "bl",
    rotation: 0,
    sizeScale: 0.4,
    opacity: 0.5,
    color: GREY,
  },
  {
    id: "corner-br",
    label: "Bottom right",
    group: "Edge",
    kind: "anchor",
    anchor: "br",
    rotation: 0,
    sizeScale: 0.4,
    opacity: 0.5,
    color: GREY,
  },
  { id: "header", label: "Header", group: "Edge", kind: "anchor", anchor: "top", rotation: 0, sizeScale: 0.5, opacity: 0.5, color: GREY },
  {
    id: "footer",
    label: "Footer",
    group: "Edge",
    kind: "anchor",
    anchor: "bottom",
    rotation: 0,
    sizeScale: 0.5,
    opacity: 0.5,
    color: GREY,
  },
  {
    id: "side-left",
    label: "Left edge",
    group: "Edge",
    kind: "anchor",
    anchor: "left",
    rotation: 90,
    sizeScale: 0.5,
    opacity: 0.5,
    color: GREY,
  },
  {
    id: "side-right",
    label: "Right edge",
    group: "Edge",
    kind: "anchor",
    anchor: "right",
    rotation: -90,
    sizeScale: 0.5,
    opacity: 0.5,
    color: GREY,
  },
];

export const DEFAULT_WATERMARK_STYLE = "diagonal";
export const watermarkStyleById = (id: string | undefined): WatermarkStyle =>
  WATERMARK_STYLES.find((s) => s.id === id) ?? WATERMARK_STYLES[0];

/** Curated 10 common styles shared by watermark-pdf and watermark-image (drag handles custom placement). */
export const COMMON_WATERMARK_STYLE_OPTIONS: { value: string; label: string }[] = [
  { value: "diagonal", label: "Diagonal" },
  { value: "horizontal", label: "Horizontal" },
  { value: "tiled", label: "Grid — Diagonal tiles" },
  { value: "tiled-straight", label: "Grid — Straight tiles" },
  { value: "tiled-stagger", label: "Grid — Staggered tiles" },
  { value: "tiled-dense", label: "Grid — Dense tiles" },
  { value: "stamp-red", label: "Stamp — Red stamp" },
  { value: "stamp-green", label: "Stamp — Approved stamp" },
  { value: "ribbon", label: "Band — Diagonal ribbon" },
  { value: "banner", label: "Band — Horizontal banner" },
];

/** Old `layout` option values map onto styles so existing callers keep working. */
export const LEGACY_LAYOUT_STYLE: Record<string, string> = { diagonal: "diagonal", center: "horizontal", tiled: "tiled" };

export const WATERMARK_FONT_OPTIONS: { value: WatermarkFont; label: string }[] = [
  { value: "sans", label: "Sans bold" },
  { value: "serif", label: "Serif bold" },
  { value: "mono", label: "Monospace bold" },
  { value: "script", label: "Serif italic" },
];

/* ---------- shared layout: the PDF engine draws these ops, the live preview paints the very same ones ---------- */

export type OverlayOp =
  | { type: "text"; text: string; x: number; y: number; size: number; rot: number; color: string; opacity: number; font: WatermarkFont }
  | {
      type: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      rot: number;
      color: string;
      opacity: number;
      fill: boolean;
      border: number;
    };

export interface WatermarkLayoutInput {
  text: string;
  style: WatermarkStyle;
  /** The "Font size" option (the style scales it). */
  baseSize: number;
  opacity: number;
  /** Degrees. */
  angle: number;
  color: string;
  font: WatermarkFont;
  /** Drag offset, % of the page (x right, y down). */
  offsetX?: number;
  offsetY?: number;
  pageW: number;
  pageH: number;
  /** Width of the text at a font size, in the same units as the page. */
  measure: (size: number) => number;
}

/** All drawing positions in PDF space (origin bottom-left, points). */
export function layoutWatermark(i: WatermarkLayoutInput): OverlayOp[] {
  const { style, text, pageW, pageH, color, font } = i;
  const size = Math.max(6, i.baseSize * (style.sizeScale ?? 1));
  const opacity = Math.max(0.05, Math.min(1, i.opacity));
  const rad = (i.angle * Math.PI) / 180;
  const textW = i.measure(size);
  const capH = size * 0.72;
  const dx = ((i.offsetX ?? 0) / 100) * pageW;
  const dy = -((i.offsetY ?? 0) / 100) * pageH;
  const at = (ox: number, oy: number, lx: number, ly: number) => ({
    x: ox + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: oy + lx * Math.sin(rad) + ly * Math.cos(rad),
  });
  const ops: OverlayOp[] = [];
  const centered = (cx: number, cy: number) => {
    if (style.band) {
      const len = Math.hypot(pageW, pageH) * 1.2;
      const h = size * 1.9;
      const o = at(cx, cy, -len / 2, -h / 2);
      ops.push({ type: "rect", x: o.x, y: o.y, w: len, h, rot: i.angle, color, opacity: opacity * 0.5, fill: true, border: 0 });
    }
    if (style.box) {
      const w = textW + size;
      const h = capH + size * 0.6;
      const o = at(cx, cy, -w / 2, -h / 2);
      ops.push({ type: "rect", x: o.x, y: o.y, w, h, rot: i.angle, color, opacity, fill: false, border: Math.max(2, size * 0.09) });
    }
    const t = at(cx, cy, -textW / 2, -capH / 2);
    ops.push({
      type: "text",
      text,
      x: t.x,
      y: t.y,
      size,
      rot: i.angle,
      color,
      opacity: style.band ? Math.min(1, opacity + 0.35) : opacity,
      font,
    });
  };

  if (style.kind === "center") {
    centered(pageW / 2 + dx, pageH / 2 + dy);
  } else if (style.kind === "stack") {
    const n = style.stack ?? 3;
    for (let k = 0; k < n; k++) centered(pageW / 2 + dx, (pageH * (k + 1)) / (n + 1) + dy);
  } else if (style.kind === "tile") {
    const stepX = Math.max(120, textW + size * 1.6);
    const stepY = Math.max(90, size * 3);
    const reach = Math.hypot(pageW, pageH);
    const cx = pageW / 2 + dx;
    const cy = pageH / 2 + dy;
    let row = 0;
    for (let ly = -reach; ly <= reach; ly += stepY, row++) {
      const shift = style.stagger && row % 2 ? stepX / 2 : 0;
      for (let lx = -reach + shift; lx <= reach; lx += stepX) {
        const c = at(cx, cy, lx, ly);
        if (c.x < -textW || c.x > pageW + textW || c.y < -size || c.y > pageH + size) continue;
        const p = at(cx, cy, lx - textW / 2, ly - capH / 2);
        ops.push({ type: "text", text, x: p.x, y: p.y, size, rot: i.angle, color, opacity, font });
      }
    }
  } else {
    const m = 28;
    let x = m,
      y = m;
    switch (style.anchor) {
      case "tl":
        x = m;
        y = pageH - m - capH;
        break;
      case "tr":
        x = pageW - m - textW;
        y = pageH - m - capH;
        break;
      case "bl":
        x = m;
        y = m;
        break;
      case "br":
        x = pageW - m - textW;
        y = m;
        break;
      case "top":
        x = (pageW - textW) / 2;
        y = pageH - m - capH;
        break;
      case "bottom":
        x = (pageW - textW) / 2;
        y = m;
        break;
      case "left":
        x = m + capH;
        y = (pageH - textW) / 2;
        break;
      case "right":
        x = pageW - m - capH;
        y = (pageH + textW) / 2;
        break;
    }
    ops.push({ type: "text", text, x: x + dx, y: y + dy, size, rot: i.angle, color, opacity, font });
  }
  return ops;
}

export interface PageNumberLayoutInput {
  text: string;
  position: "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
  size: number;
  margin: number;
  color: string;
  offsetX?: number;
  offsetY?: number;
  pageW: number;
  pageH: number;
  measure: (size: number) => number;
}

export function layoutPageNumber(i: PageNumberLayoutInput): OverlayOp[] {
  const textW = i.measure(i.size);
  const y = i.position.startsWith("top") ? i.pageH - i.margin - i.size : i.margin;
  const x = i.position.endsWith("left")
    ? i.margin
    : i.position.endsWith("right")
      ? Math.max(i.margin, i.pageW - i.margin - textW)
      : Math.max(i.margin, (i.pageW - textW) / 2);
  return [
    {
      type: "text",
      text: i.text,
      x: x + ((i.offsetX ?? 0) / 100) * i.pageW,
      y: y - ((i.offsetY ?? 0) / 100) * i.pageH,
      size: i.size,
      rot: 0,
      color: i.color,
      opacity: 1,
      font: "sans",
    },
  ];
}

/* ---------- page number formats (engine + live preview share this) ---------- */
export const PAGE_NUMBER_FORMATS: { value: string; label: string }[] = [
  { value: "n", label: "1, 2, 3" },
  { value: "n-of-total", label: "1 / 10" },
  { value: "n-of-total-word", label: "1 of 10" },
  { value: "page-n", label: "Page 1" },
  { value: "page-n-of-total", label: "Page 1 of 10" },
  { value: "p-n", label: "p. 1" },
  { value: "dash", label: "- 1 -" },
  { value: "paren", label: "(1)" },
  { value: "bracket", label: "[1]" },
  { value: "pad2", label: "01, 02, 03" },
  { value: "pad3", label: "001, 002, 003" },
  { value: "roman-lower", label: "i, ii, iii" },
  { value: "roman-upper", label: "I, II, III" },
  { value: "alpha-upper", label: "A, B, C" },
  { value: "alpha-lower", label: "a, b, c" },
];

const toRoman = (n: number) => {
  if (n < 1 || n > 3999) return String(n);
  const t: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [v, s] of t)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
};
const toAlpha = (n: number) => {
  if (n < 1) return String(n);
  let out = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) out = String.fromCharCode(65 + ((k - 1) % 26)) + out;
  return out;
};

/** `last` is the final number in the run (for "of total"). */
export function formatPageNumber(format: string, n: number, last: number): string {
  switch (format) {
    case "n-of-total":
      return `${n} / ${last}`;
    case "n-of-total-word":
      return `${n} of ${last}`;
    case "page-n":
      return `Page ${n}`;
    case "page-n-of-total":
      return `Page ${n} of ${last}`;
    case "p-n":
      return `p. ${n}`;
    case "dash":
      return `- ${n} -`;
    case "paren":
      return `(${n})`;
    case "bracket":
      return `[${n}]`;
    case "pad2":
      return String(n).padStart(2, "0");
    case "pad3":
      return String(n).padStart(3, "0");
    case "roman-lower":
      return toRoman(n).toLowerCase();
    case "roman-upper":
      return toRoman(n);
    case "alpha-upper":
      return toAlpha(n);
    case "alpha-lower":
      return toAlpha(n).toLowerCase();
    default:
      return String(n);
  }
}
