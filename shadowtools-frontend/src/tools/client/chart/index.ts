/* All 20 Data Visualization & Chart Tools (100% browser-side, port of chart_tools.py + chart_common.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/data-visualization-tools.json";
import { addDays, parseIsoDate, toOrdinal, weekday } from "../shared/dates";
import { pyRound } from "../shared/py";
import { csvRead } from "../shared/pytext";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const MAX_ROWS = 500;
const MAX_COLS = 12;
const MAX_PX = 4000;
const FONT = "DejaVu Sans, Arial, Helvetica, sans-serif";

const THEMES: Record<string, Record<string, string>> = {
  light: { bg: "#FFFFFF", fg: "#1F2937", grid: "#E5E7EB", muted: "#6B7280", axis: "#9CA3AF" },
  dark: { bg: "#111827", fg: "#F3F4F6", grid: "#374151", muted: "#9CA3AF", axis: "#6B7280" },
};

const PALETTES: Record<string, string[]> = {
  default: ["#2563EB", "#F59E0B", "#10B981", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899", "#84CC16", "#F97316", "#14B8A6", "#6366F1", "#A16207"],
  colorblind: ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#F0E442", "#999999", "#332288", "#44AA99", "#882255", "#117733"],
  pastel: ["#93C5FD", "#FCD34D", "#6EE7B7", "#FCA5A5", "#C4B5FD", "#67E8F9", "#F9A8D4", "#BEF264", "#FDBA74", "#5EEAD4", "#A5B4FC", "#FDE68A"],
  blues: ["#1E3A8A", "#1D4ED8", "#3B82F6", "#60A5FA", "#93C5FD", "#BFDBFE", "#2563EB", "#1E40AF", "#3730A3", "#4F46E5", "#6366F1", "#818CF8"],
};

const HELV_WIDTHS = [
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761,
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761, 761,
  278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];

const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);
const xesc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const utf8 = (s: string) => new TextEncoder().encode(s);

function w_(s: string, size: number): number {
  let total = 0;
  for (const c of s) {
    const code = c.charCodeAt(0);
    total += code < 256 ? (HELV_WIDTHS[code] * size) / 1000 : size;
  }
  return total * 1.08;
}

function clip(s: string, size: number, maxw: number): string {
  if (w_(s, size) <= maxw) return s;
  let cur = s;
  while (cur && w_(`${cur}...`, size) > maxw) cur = cur.slice(0, -1);
  return `${cur.replace(/\s+$/, "")}...`;
}

function pyGenG(x: number, nd = 6): string {
  if (x === 0) return "0";
  if (!Number.isFinite(x)) return "n/a";
  const rounded = Number(x.toPrecision(nd));
  const p = Math.floor(Math.log10(Math.abs(rounded)));
  if (p < -4 || p >= nd) {
    const s = rounded.toExponential(nd - 1);
    const [mant, expStr] = s.split("e");
    const cleanMant = mant.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
    const expNum = Number(expStr);
    return `${cleanMant}e${expNum >= 0 ? "+" : "-"}${String(Math.abs(expNum)).padStart(2, "0")}`;
  }
  const dec = Math.max(0, nd - 1 - p);
  return rounded.toFixed(dec).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function fnum(v: number): string {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e9) return `${pyGenG(v / 1e9, 3)}B`;
  if (a >= 1e6) return `${pyGenG(v / 1e6, 3)}M`;
  if (a >= 1e4) return `${pyGenG(v / 1e3, 3)}k`;
  if (a >= 100) return fN(v, 0);
  if (a >= 1) return pyGenG(v, 3);
  return pyGenG(v, 2);
}

function niceTicks(loIn: number, hiIn: number, n = 5): number[] {
  let lo = loIn;
  let hi = hiIn;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const span = hi - lo;
  const raw = span / Math.max(1, n);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  let v = start;
  while (v <= hi + step * 0.999 && ticks.length < 40) {
    ticks.push(rPy(v, 10));
    v += step;
    if (v - step >= hi) break;
  }
  return ticks;
}

class Svg {
  t: Record<string, string>;
  pal: string[];
  parts: string[] = [];
  constructor(
    readonly w: number,
    readonly h: number,
    theme: string,
    readonly title = "",
    palette = "default",
    readonly desc = "",
  ) {
    this.t = THEMES[theme];
    this.pal = PALETTES[palette];
  }
  color(i: number): string {
    return this.pal[i % this.pal.length];
  }
  add(s: string) {
    this.parts.push(s);
  }
  rect(x: number, y: number, w: number, h: number, fill: string, rx = 0, stroke: string | null = null, opacity: number | null = null) {
    this.add(
      `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(w, 0).toFixed(2)}" height="${Math.max(h, 0).toFixed(2)}" fill="${fill}"${rx ? ` rx="${rx}"` : ""}${stroke ? ` stroke="${stroke}"` : ""}${opacity !== null ? ` opacity="${opacity}"` : ""}/>`,
    );
  }
  line(x1: number, y1: number, x2: number, y2: number, stroke: string, width = 1, dash: string | null = null) {
    this.add(
      `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
    );
  }
  circle(x: number, y: number, r: number, fill: string, stroke: string | null = null, opacity: number | null = null) {
    this.add(
      `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${Math.max(r, 0).toFixed(2)}" fill="${fill}"${stroke ? ` stroke="${stroke}"` : ""}${opacity !== null ? ` fill-opacity="${opacity}"` : ""}/>`,
    );
  }
  path(d: string, fill = "none", stroke: string | null = null, width = 1, opacity: number | null = null, join = true) {
    this.add(
      `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${width}"${join ? ' stroke-linejoin="round" stroke-linecap="round"' : ""}` : ""}${opacity !== null ? ` fill-opacity="${opacity}"` : ""}/>`,
    );
  }
  text(x: number, y: number, s: unknown, size: number | string = 12, anchor = "start", fill: string | null = null, weight = "normal", rotate: number | null = null) {
    const tr = rotate !== null ? ` transform="rotate(${rotate} ${x.toFixed(2)} ${y.toFixed(2)})"` : "";
    this.add(
      `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${size}" text-anchor="${anchor}" fill="${fill || this.t.fg}" font-weight="${weight}"${tr}>${xesc(String(s))}</text>`,
    );
  }
  head(top = 0): number {
    if (this.title) {
      this.text(this.w / 2, 28, clip(this.title, 18, this.w - 40), 18, "middle", null, "bold");
      return 44;
    }
    return top + 12;
  }
  legend(names: string[], y: number, x0: number | null = null, colors: string[] | null = null) {
    if (names.length < 2 && x0 === null) return;
    let items = names.map((n, i) => [clip(n, 12, 140), this.color(i)] as [string, string]);
    const total = items.reduce((a, [n]) => a + w_(n, 12) + 30, 0);
    let x = x0 === null ? (this.w - total) / 2 : x0;
    if (colors) items = items.map(([n], i) => [n, colors[i]]);
    for (const [n, c] of items) {
      this.rect(x, y - 9, 12, 12, c, 2);
      this.text(x + 17, y + 2, n, 12, "start", this.t.muted);
      x += w_(n, 12) + 30;
    }
  }
  render(): string {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" font-family="${FONT}">` +
      `<title>${xesc(this.title || "Chart")}</title>` +
      (this.desc ? `<desc>${xesc(this.desc)}</desc>` : "") +
      `<rect width="100%" height="100%" fill="${this.t.bg}"/>` +
      this.parts.join("") +
      "</svg>"
    );
  }
}

async function svgToPngBlob(svg: string, w: number, h: number, scale: number): Promise<Blob> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw xErr("RENDER_FAILED", "The chart could not be drawn as a PNG. Try SVG.");
  }
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("img load failed"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d ctx");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, w, h);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!pngBlob) throw new Error("toBlob failed");
    return pngBlob;
  } catch {
    throw xErr("RENDER_FAILED", "The chart could not be drawn as a PNG. Try SVG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function outPicture(p: Record<string, any>, svg: string, name: string, meta?: Record<string, unknown>): Promise<FileOut | TextOut> {
  if (p.format === "png") {
    if (p.width * p.scale > MAX_PX || p.height * p.scale > MAX_PX) {
      throw xErr("PICTURE_TOO_LARGE", `The PNG would be larger than ${MAX_PX} pixels on a side. Lower the size or the sharpness.`);
    }
    const blob = await svgToPngBlob(svg, p.width, p.height, p.scale);
    return new FileOut(blob, `${name}.png`, meta);
  }
  return new TextOut(svg, `${name}.svg`, "image/svg+xml", meta);
}

function toNum(s: unknown, where = ""): number {
  let t = String(s).trim().replace(/\u00a0/g, " ").replace(/ /g, "");
  t = t.replace(/[$€£%]/g, "");
  if (t.includes(",") && !t.includes(".") && /^-?\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, "");
  const v = t === "" ? NaN : Number(t);
  if (Number.isNaN(v)) throw xErr("INVALID_NUMBER", `'${String(s).slice(0, 30)}'${where} is not a number.`);
  if (!Number.isFinite(v)) throw xErr("INVALID_NUMBER", `'${String(s).slice(0, 30)}'${where} is not a usable number.`);
  return v;
}

function isNum(s: unknown): boolean {
  try {
    toNum(s);
    return true;
  } catch {
    return false;
  }
}

function parseTable(rawIn: string, header: boolean | null = null, minCols = 1, label = "data"): [string[], unknown[][]] {
  const raw = String(rawIn).trim();
  if (!raw) throw xErr("EMPTY_INPUT", `Please paste your ${label}.`);
  let rows: unknown[][] = [];
  let heads: string[] | null = null;
  if (raw[0] === "[" || raw[0] === "{") {
    let obj: unknown;
    try {
      obj = JSON.parse(raw);
    } catch {
      throw xErr("INVALID_JSON", "The data looks like JSON but cannot be read. Check the brackets and quotes.");
    }
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      const rec = obj as Record<string, unknown>;
      const vals = Object.values(rec);
      if (vals.every((v) => typeof v === "number")) {
        heads = ["label", "value"];
        rows = Object.entries(rec).map(([k, v]) => [k, v]);
      } else if (vals.every((v) => Array.isArray(v))) {
        heads = Object.keys(rec);
        const maxLen = Math.max(0, ...vals.map((v) => (v as unknown[]).length));
        rows = Array.from({ length: maxLen }, (_, i) => heads!.map((k) => (i < (rec[k] as unknown[]).length ? (rec[k] as unknown[])[i] : "")));
      } else {
        throw xErr("INVALID_JSON", "A JSON object must map names to numbers, or names to lists.");
      }
    } else if (Array.isArray(obj) && obj.length && obj.every((r) => r && typeof r === "object" && !Array.isArray(r))) {
      heads = Object.keys(obj[0] as Record<string, unknown>);
      rows = obj.map((r) => heads!.map((k) => (r as Record<string, unknown>)[k] ?? ""));
    } else if (Array.isArray(obj) && obj.length && obj.every((r) => Array.isArray(r))) {
      rows = obj as unknown[][];
    } else if (Array.isArray(obj) && obj.length && obj.every((r) => typeof r === "number")) {
      heads = ["index", "value"];
      rows = obj.map((v, i) => [String(i + 1), v]);
    } else {
      throw xErr("INVALID_JSON", "Use a list of rows, a list of objects, or an object of lists.");
    }
  } else {
    const first = raw.split(/\r?\n/)[0];
    const delims = [",", "\t", ";", "|"];
    let delim = ",";
    let bestCnt = 0;
    for (const d of delims) {
      const cnt = first.split(d).length - 1;
      if (cnt > bestCnt) {
        bestCnt = cnt;
        delim = d;
      }
    }
    rows = csvRead(raw, delim).filter((r) => r.some((c) => c.trim() !== ""));
  }
  if (!rows.length) throw xErr("EMPTY_INPUT", `No rows were found in your ${label}.`);
  rows = rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : c)));
  if (heads === null) {
    const r0 = rows[0];
    let auto =
      header !== null
        ? header
        : !r0.slice(1).filter((c) => String(c).trim() !== "").every(isNum) ||
          (!r0.slice(1).some(isNum) && rows.length > 1 && rows[1].slice(1).some(isNum));
    if (r0.length === 1 && header === null) auto = false;
    if (auto) {
      heads = r0.map((c, i) => String(c).trim() || `Column ${i + 1}`);
      rows = rows.slice(1);
    } else {
      heads = r0.map((_, i) => (i ? `Series ${i}` : "Label"));
    }
  }
  let n = rows.length ? Math.max(...rows.map((r) => r.length)) : heads.length;
  n = Math.max(n, heads.length);
  const fullHeads = [...heads];
  for (let i = fullHeads.length; i < n; i++) fullHeads.push(`Series ${i}`);
  const paddedRows = rows.map((r) => [...r, ...Array(n - r.length).fill("")]);
  if (paddedRows.length > MAX_ROWS) throw xErr("TOO_MANY_ROWS", `Too many rows (${paddedRows.length}). The limit is ${MAX_ROWS}.`);
  if (n > MAX_COLS + 1) throw xErr("TOO_MANY_COLUMNS", `Too many columns (${n}). The limit is ${MAX_COLS + 1}.`);
  if (n < minCols || !paddedRows.length) throw xErr("NOT_ENOUGH_DATA", `The ${label} needs at least ${minCols} columns and one row.`);
  return [fullHeads.map(String), paddedRows];
}

function seriesTable(raw: string, label = "data", needSeries = 1): [string[], string[], number[][]] {
  const [heads, rows] = parseTable(raw, null, 2, label);
  const cats = rows.map((r, i) => String(r[0]).trim() || String(i + 1));
  const names = heads.slice(1);
  const mat = names.map((_, j) => rows.map((r, i) => toNum(r[j + 1], ` in row ${i + 1}`)));
  if (names.length < needSeries) throw xErr("NOT_ENOUGH_DATA", `Add at least ${needSeries} number column(s) after the labels.`);
  return [cats, names, mat];
}

function numbersFrom(raw: string, label = "numbers", minN = 1): number[] {
  const toks = String(raw).trim().split(/[\s,;]+/).filter(Boolean);
  const vals = toks.map((t) => toNum(t));
  if (vals.length < minN) throw xErr("NOT_ENOUGH_DATA", `Please give at least ${minN} ${label}.`);
  if (vals.length > 5000) throw xErr("TOO_MANY_ROWS", "Too many numbers (the limit is 5,000).");
  return vals;
}

const makeSvg = (p: Record<string, any>, desc = "") =>
  new Svg(p.width, p.height, p.theme, String(p.title ?? "").trim(), p.palette, desc);

function frame(
  s: Svg,
  valsMin: number,
  valsMax: number,
  names: string[],
  opts: { left?: number | null; bottom?: number; horizontal?: boolean; zero?: boolean } = {},
): [[number, number, number, number], (v: number) => number, [number, number]] {
  const { left = null, bottom = 40, horizontal = false, zero = true } = opts;
  let top = s.head();
  if (names.length > 1) {
    s.legend(names, top + 8);
    top += 26;
  }
  let lo = zero ? Math.min(0, valsMin) : valsMin;
  let hi = zero ? Math.max(0, valsMax) : valsMax;
  if (hi === lo) hi = lo + 1;
  const ticks = niceTicks(lo, hi, 5);
  lo = Math.min(lo, ticks[0]);
  hi = Math.max(hi, ticks[ticks.length - 1]);
  const lw = left ?? Math.max(...ticks.map((t) => w_(fnum(t), 11))) + 16;
  const x0 = lw + 10;
  const x1 = s.w - 20;
  const y0 = top + 8;
  const y1 = s.h - bottom;
  if (x1 - x0 < 40 || y1 - y0 < 40) throw xErr("PICTURE_TOO_SMALL", "The picture is too small for this chart. Make it larger.");
  let f: (v: number) => number;
  if (horizontal) {
    f = (v: number) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
    for (const t of ticks) {
      s.line(f(t), y0, f(t), y1, s.t.grid);
      s.text(f(t), y1 + 16, fnum(t), 11, "middle", s.t.muted);
    }
    s.line(x0, y0, x0, y1, s.t.axis);
  } else {
    f = (v: number) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
    for (const t of ticks) {
      s.line(x0, f(t), x1, f(t), s.t.grid);
      s.text(x0 - 8, f(t) + 4, fnum(t), 11, "end", s.t.muted);
    }
    s.line(x0, y1, x1, y1, s.t.axis);
  }
  return [[x0, y0, x1, y1], f, [lo, hi]];
}

function arcPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const pt = (r: number, a: number): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = pt(r1, a0);
  const [x1, y1] = pt(r1, a1);
  const d = `M${x0.toFixed(2)},${y0.toFixed(2)} A${r1.toFixed(2)},${r1.toFixed(2)} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  if (r0 > 0) {
    const [x2, y2] = pt(r0, a1);
    const [x3, y3] = pt(r0, a0);
    return `${d} L${x2.toFixed(2)},${y2.toFixed(2)} A${r0.toFixed(2)},${r0.toFixed(2)} 0 ${large} 0 ${x3.toFixed(2)},${y3.toFixed(2)} Z`;
  }
  return `${d} L${cx.toFixed(2)},${cy.toFixed(2)} Z`;
}

function percentileSorted(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function npHistogram(arr: number[], binsSpec: number | "auto"): [number[], number[]] {
  const sorted = [...arr].sort((a, b) => a - b);
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  let nBins: number;
  if (binsSpec === "auto") {
    const sturges = Math.ceil(Math.log2(sorted.length)) + 1;
    const q1 = percentileSorted(sorted, 25);
    const q3 = percentileSorted(sorted, 75);
    const iqr = q3 - q1;
    const h = iqr > 0 ? (2 * iqr) / Math.cbrt(sorted.length) : 0;
    const fd = h > 0 ? Math.ceil((hi - lo) / h) : 0;
    nBins = Math.max(1, Math.max(sturges, fd));
  } else {
    nBins = Math.max(1, binsSpec);
  }
  const span = hi - lo || 1;
  const edges = Array.from({ length: nBins + 1 }, (_, i) => lo + (span * i) / nBins);
  const counts = new Array<number>(nBins).fill(0);
  for (const v of sorted) {
    let idx = Math.floor(((v - lo) / span) * nBins);
    if (idx >= nBins) idx = nBins - 1;
    if (idx < 0) idx = 0;
    counts[idx] += 1;
  }
  return [counts, edges];
}

const SCALES: Record<string, string[]> = {
  blue: ["#EFF6FF", "#93C5FD", "#1D4ED8", "#1E3A8A"],
  red: ["#FEF2F2", "#FCA5A5", "#DC2626", "#7F1D1D"],
  green: ["#F0FDF4", "#86EFAC", "#16A34A", "#14532D"],
  viridis: ["#440154", "#3B528B", "#21908C", "#5DC863", "#FDE725"],
  diverging: ["#2563EB", "#BFDBFE", "#F3F4F6", "#FCA5A5", "#DC2626"],
};

function lerpColor(stops: string[], tIn: number): string {
  const t = Math.min(1, Math.max(0, tIn));
  const x = t * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const a = stops[i];
  const b = stops[i + 1];
  const f = x - i;
  const ca = [1, 3, 5].map((k) => Number.parseInt(a.slice(k, k + 2), 16));
  const cb = [1, 3, 5].map((k) => Number.parseInt(b.slice(k, k + 2), 16));
  return `#${[0, 1, 2].map((k) => rPy(ca[k] + (cb[k] - ca[k]) * f).toString(16).toUpperCase().padStart(2, "0")).join("")}`;
}

function lum(hexc: string): number {
  const r = Number.parseInt(hexc.slice(1, 3), 16);
  const g = Number.parseInt(hexc.slice(3, 5), 16);
  const b = Number.parseInt(hexc.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

const STATUS_COL: Record<string, string> = { planned: "#9CA3AF", "in-progress": "#2563EB", done: "#10B981", blocked: "#EF4444" };
const MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function squarify(itemsIn: [number, number][], xIn: number, yIn: number, wIn: number, hIn: number): Record<number, [number, number, number, number]> {
  const out: Record<number, [number, number, number, number]> = {};
  const rest = [...itemsIn];
  let x = xIn;
  let y = yIn;
  let w = wIn;
  let h = hIn;
  const worst = (row: [number, number][], side: number) => {
    const s = row.reduce((acc, [a]) => acc + a, 0);
    return Math.max(...row.map(([a]) => Math.max((side * side * a) / (s * s), (s * s) / (side * side * a))));
  };
  while (rest.length) {
    const side = Math.min(w, h);
    const row: [number, number][] = [rest.shift()!];
    while (rest.length && worst([...row, rest[0]], side) <= worst(row, side)) row.push(rest.shift()!);
    const tot = row.reduce((acc, [a]) => acc + a, 0);
    if (w >= h) {
      const cw = tot / h;
      let yy = y;
      for (const [a, i] of row) {
        out[i] = [x, yy, cw, a / cw];
        yy += a / cw;
      }
      x += cw;
      w -= cw;
    } else {
      const rh = tot / w;
      let xx = x;
      for (const [a, i] of row) {
        out[i] = [xx, y, a / rh, rh];
        xx += a / rh;
      }
      y += rh;
      h -= rh;
    }
  }
  return out;
}

const WORD_STOP = new Set(
  "a an and are as at be but by for from has have he her his i in is it its me my not of on or our she that the their them they this to was we were what when which who will with you your".split(" "),
);

async function drawBarChart(p: Record<string, any>) {
  const [cats, names, mat] = seriesTable(p.data);
  const n = cats.length;
  const k = names.length;
  const stacked = p.mode === "stacked" && k > 1;
  if (stacked && mat.some((row) => row.some((v) => v < 0))) {
    throw xErr("NEGATIVE_STACK", "Stacked bars cannot hold negative numbers. Use side by side.");
  }
  const totals = Array.from({ length: n }, (_, i) => mat.reduce((acc, row) => acc + row[i], 0));
  const vmax = stacked ? Math.max(...totals) : Math.max(...mat.flat());
  const vmin = stacked ? 0 : Math.min(...mat.flat());
  const horiz = p.orientation === "horizontal";
  const s = makeSvg(p, `Bar chart of ${names.join(", ")} across ${n} categories`);
  const labW = Math.min(160, Math.max(...cats.map((c) => w_(c, 11))) + 12);
  if (horiz) {
    const [[x0, y0, , y1], f] = frame(s, vmin, vmax, names, { left: labW, bottom: 34, horizontal: true });
    const band = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const c = cats[i];
      const yc = y0 + band * i;
      s.text(x0 - 8, yc + band / 2 + 4, clip(c, 11, labW - 8), 11, "end", s.t.muted);
      const bw = (band * 0.7) / (stacked ? 1 : k);
      let acc = 0.0;
      for (let j = 0; j < k; j++) {
        const v = mat[j][i];
        if (stacked) {
          s.rect(f(acc), yc + band * 0.15, f(acc + v) - f(acc), bw, s.color(j), 2);
          acc += v;
        } else {
          const [a, b] = [f(0), f(v)].sort((u, w) => u - w);
          s.rect(a, yc + band * 0.15 + bw * j, b - a, bw * 0.92, s.color(j), 2);
          if (p.values) {
            s.text(v >= 0 ? b + 4 : a - 4, yc + band * 0.15 + bw * j + bw * 0.62, fnum(v), 10, v >= 0 ? "start" : "end", s.t.muted);
          }
        }
      }
      if (stacked && p.values) s.text(f(acc) + 4, yc + band / 2 + 4, fnum(acc), 10, "start", s.t.muted);
    }
  } else {
    const [[x0, , x1, y1], f] = frame(s, vmin, vmax, names, { bottom: 44 });
    const band = (x1 - x0) / n;
    const rot = band < Math.max(...cats.map((c) => w_(c, 11))) + 6;
    for (let i = 0; i < n; i++) {
      const c = cats[i];
      const xc = x0 + band * i;
      if (rot) s.text(xc + band / 2, y1 + 14, clip(c, 11, 70), 11, "end", s.t.muted, "normal", -35);
      else s.text(xc + band / 2, y1 + 16, clip(c, 11, band - 4), 11, "middle", s.t.muted);
      const bw = (band * 0.7) / (stacked ? 1 : k);
      let acc = 0.0;
      for (let j = 0; j < k; j++) {
        const v = mat[j][i];
        if (stacked) {
          s.rect(xc + band * 0.15, f(acc + v), bw, f(acc) - f(acc + v), s.color(j), 2);
          acc += v;
        } else {
          const [a, b] = [f(0), f(v)].sort((u, w) => u - w);
          s.rect(xc + band * 0.15 + bw * j, a, bw * 0.92, b - a, s.color(j), 2);
          if (p.values && bw > 18) {
            s.text(xc + band * 0.15 + bw * j + bw * 0.46, v >= 0 ? a - 4 : b + 12, fnum(v), 10, "middle", s.t.muted);
          }
        }
      }
      if (stacked && p.values && bw > 18) s.text(xc + band / 2, f(acc) - 4, fnum(acc), 10, "middle", s.t.muted);
    }
  }
  return outPicture(p, s.render(), "bar-chart", { categories: n, series: k, tallestBar: fnum(vmax), mode: stacked ? "stacked" : "grouped" });
}

async function drawLineArea(p: Record<string, any>) {
  const [cats, names, mat] = seriesTable(p.data);
  const n = cats.length;
  const k = names.length;
  const s = makeSvg(p, `${p.kind} chart of ${names.join(", ")}`);
  const allv = mat.flat();
  const [[x0, , x1, y1], f, [lo, hi]] = frame(s, Math.min(...allv), Math.max(...allv), names, { bottom: 44, zero: p.kind === "area" });
  const xs = Array.from({ length: n }, (_, i) => x0 + (x1 - x0) * (n === 1 ? 0.5 : i / (n - 1)));
  const maxLab = Math.max(...cats.map((c) => w_(c, 11))) + 14;
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.trunc((x1 - x0) / maxLab))));
  cats.forEach((c, i) => {
    if (i % step === 0) s.text(xs[i], y1 + 16, clip(c, 11, 90), 11, "middle", s.t.muted);
  });
  for (let j = 0; j < k; j++) {
    const pts = Array.from({ length: n }, (_, i) => [xs[i], f(mat[j][i])] as [number, number]);
    let d: string;
    if (p.smooth && n > 2) {
      d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mx = (a[0] + b[0]) / 2;
        d += ` C${mx.toFixed(2)},${a[1].toFixed(2)} ${mx.toFixed(2)},${b[1].toFixed(2)} ${b[0].toFixed(2)},${b[1].toFixed(2)}`;
      }
    } else {
      d = `M${pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L")}`;
    }
    if (p.kind === "area") {
      const yBase = f(Math.max(lo, Math.min(0, hi)));
      s.path(`${d} L${pts[pts.length - 1][0].toFixed(2)},${yBase.toFixed(2)} L${pts[0][0].toFixed(2)},${yBase.toFixed(2)} Z`, s.color(j), null, 1, k > 1 ? 0.25 : 0.35);
    }
    s.path(d, "none", s.color(j), 2.5);
    if (p.markers) {
      for (const [x, y] of pts) s.circle(x, y, 3.5, s.color(j), s.t.bg);
    }
  }
  return outPicture(p, s.render(), "line-chart", { points: n, series: k, highest: fnum(Math.max(...allv)), lowest: fnum(Math.min(...allv)) });
}

async function drawPieDonut(p: Record<string, any>) {
  const [cats, , mat] = seriesTable(p.data);
  const vals = mat[0];
  if (vals.some((v) => v < 0)) throw xErr("NEGATIVE_VALUE", "A pie chart cannot show negative values.");
  const tot = vals.reduce((a, b) => a + b, 0);
  if (tot <= 0) throw xErr("NO_TOTAL", "The values add up to zero, so there is nothing to draw.");
  if (vals.length > 24) throw xErr("TOO_MANY_SLICES", "A pie chart can show at most 24 slices.");
  const s = makeSvg(p, `${p.kind} chart of ${vals.length} parts`);
  const top = s.head();
  const legendW = Math.min(280, Math.max(...cats.map((c) => w_(`${c} (100.0%)`, 12))) + 44);
  const cx = (s.w - legendW) / 2;
  const cy = top + (s.h - top) / 2;
  const r = Math.max(20, Math.min((s.w - legendW) / 2, (s.h - top) / 2) - 18);
  const inner = p.kind === "donut" ? r * 0.55 : 0;
  let a = 0.0;
  const rows: [string, number][] = [];
  vals.forEach((v, i) => {
    if (v === 0) return;
    const sweep = (v / tot) * 2 * Math.PI;
    if (sweep >= 2 * Math.PI - 1e-9) {
      s.circle(cx, cy, r, s.color(i));
      if (inner) s.circle(cx, cy, inner, s.t.bg);
    } else {
      s.path(arcPath(cx, cy, inner, r, a, a + sweep), s.color(i), s.t.bg, 1.5, null, true);
    }
    if (p.percent && sweep > 0.28) {
      const mid = a + sweep / 2;
      const rr = inner ? (r + inner) / 2 : r * 0.65;
      s.text(cx + rr * Math.sin(mid), cy - rr * Math.cos(mid) + 4, `${fN((v / tot) * 100, 1)}%`, 12, "middle", "#FFFFFF", "bold");
    }
    a += sweep;
    rows.push([cats[i], (v / tot) * 100]);
  });
  let ly = top + 14;
  const lx = s.w - legendW + 6;
  cats.forEach((c, i) => {
    s.rect(lx, ly - 9, 12, 12, s.color(i), 2);
    s.text(lx + 18, ly + 2, clip(`${c} (${fN((vals[i] / tot) * 100, 1)}%)`, 12, legendW - 30), 12, "start", s.t.muted);
    ly += 20;
  });
  const big = rows.reduce((best, cur) => (cur[1] > best[1] ? cur : best), rows[0]);
  return outPicture(p, s.render(), "pie-chart", { slices: rows.length, total: fnum(tot), largestSlice: `${big[0]} (${fN(big[1], 1)}%)` });
}

async function drawScatterBubble(p: Record<string, any>) {
  const [heads, rows] = parseTable(p.data, null, 2);
  const xs = rows.map((r, i) => toNum(r[0], ` in row ${i + 1}`));
  const ys = rows.map((r, i) => toNum(r[1], ` in row ${i + 1}`));
  const sizes = heads.length > 2 ? rows.map((r, i) => toNum(r[2], ` in row ${i + 1}`)) : null;
  if (sizes && sizes.some((v) => v < 0)) throw xErr("NEGATIVE_VALUE", "Bubble sizes cannot be negative.");
  if (xs.length < 2 && p.trend) throw xErr("NOT_ENOUGH_DATA", "A trend line needs at least 2 points.");
  const s = makeSvg(p, `Scatter plot of ${xs.length} points`);
  const [[x0, y0, x1, y1], fy] = frame(s, Math.min(...ys), Math.max(...ys), [], { bottom: 50, zero: false });
  const xt = niceTicks(Math.min(...xs), Math.max(...xs), 6);
  const xlo = Math.min(xt[0], Math.min(...xs));
  let xhi = Math.max(xt[xt.length - 1], Math.max(...xs));
  if (xhi === xlo) xhi = xlo + 1;
  const fx = (v: number) => x0 + ((v - xlo) / (xhi - xlo)) * (x1 - x0);
  for (const t of xt) {
    if (xlo <= t && t <= xhi) {
      s.line(fx(t), y0, fx(t), y1, s.t.grid);
      s.text(fx(t), y1 + 16, fnum(t), 11, "middle", s.t.muted);
    }
  }
  if (p.labels) {
    s.text((x0 + x1) / 2, s.h - 8, clip(heads[0], 12, x1 - x0), 12, "middle", s.t.muted);
    s.text(14, (y0 + y1) / 2, clip(heads[1], 12, y1 - y0), 12, "middle", s.t.muted, "normal", -90);
  }
  const smax = sizes && Math.max(...sizes) > 0 ? Math.max(...sizes) : 1;
  for (let i = 0; i < xs.length; i++) {
    const r = !sizes ? 5 : 4 + 22 * Math.sqrt(sizes[i] / smax);
    s.circle(fx(xs[i]), fy(ys[i]), r, s.color(0), s.t.bg, sizes ? 0.65 : 0.9);
  }
  const meta: Record<string, unknown> = { points: xs.length };
  if (p.trend && new Set(xs).size > 1) {
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((acc, x, i) => acc + (x - mx) * (ys[i] - my), 0);
    const den = xs.reduce((acc, x) => acc + (x - mx) ** 2, 0);
    const m = num / den;
    const b = my - m * mx;
    const ssRes = ys.reduce((acc, y, i) => acc + (y - (m * xs[i] + b)) ** 2, 0);
    const ssTot = ys.reduce((acc, y) => acc + (y - my) ** 2, 0);
    const r2 = ssTot ? 1 - ssRes / ssTot : 1.0;
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    s.line(fx(minX), fy(m * minX + b), fx(maxX), fy(m * maxX + b), s.color(3), 2, "6 4");
    meta.slope = rPy(m, 6);
    meta.intercept = rPy(b, 6);
    meta.rSquared = rPy(r2, 6);
  }
  return outPicture(p, s.render(), !sizes ? "scatter-plot" : "bubble-plot", meta);
}

async function drawHistogram(p: Record<string, any>) {
  const vals = numbersFrom(p.data, "numbers", 2);
  let [counts, edges] = npHistogram(vals, p.bins ? p.bins : "auto");
  if (counts.length > 100) [counts, edges] = npHistogram(vals, 100);
  const s = makeSvg(p, `Histogram of ${vals.length} numbers`);
  const [[x0, y0, x1, y1], fy] = frame(s, 0, Math.max(...counts), [], { bottom: 44 });
  const lo = edges[0];
  const hi = edges[edges.length - 1];
  const fx = (v: number) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
  counts.forEach((c, i) => {
    s.rect(fx(edges[i]) + 0.5, fy(c), Math.max(1, fx(edges[i + 1]) - fx(edges[i]) - 1), fy(0) - fy(c), s.color(0));
  });
  for (const t of niceTicks(lo, hi, 6)) {
    if (lo <= t && t <= hi) s.text(fx(t), y1 + 16, fnum(t), 11, "middle", s.t.muted);
  }
  const sorted = [...vals].sort((a, b) => a - b);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const med = percentileSorted(sorted, 50);
  const stdDev = Math.sqrt(vals.reduce((a, x) => a + (x - mean) ** 2, 0) / (vals.length - 1));
  if (p.markers) {
    s.line(fx(mean), y0, fx(mean), y1, s.color(3), 2, "6 4");
    s.line(fx(med), y0, fx(med), y1, s.color(2), 2, "2 3");
    s.legend([`Mean ${fnum(mean)}`, `Median ${fnum(med)}`], s.h - 8, x0, [s.color(3), s.color(2)]);
  }
  return outPicture(p, s.render(), "histogram", {
    values: vals.length,
    bins: counts.length,
    mean: rPy(mean, 6),
    median: rPy(med, 6),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    stdDev: rPy(stdDev, 6),
  });
}

export const CHART_ENGINES = xkitEngine(catalog, {
  "bar-chart-generator": drawBarChart,
  "line-area-chart-generator": drawLineArea,
  "pie-donut-chart-generator": drawPieDonut,
  "scatter-bubble-plot-generator": drawScatterBubble,
  "histogram-distribution-chart": drawHistogram,

  "box-whisker-plot-generator": async (p) => {
    const [heads, rows] = parseTable(p.data, true, 1);
    const groups: [string, number[]][] = heads.map((h, j) => {
      const col = rows.filter((r) => String(r[j]).trim() !== "").map((r) => toNum(r[j], ` in column '${h}'`));
      if (col.length < 2) throw xErr("NOT_ENOUGH_DATA", `Group '${h}' needs at least 2 numbers.`);
      return [h, [...col].sort((a, b) => a - b)];
    });
    const stats = groups.map(([h, a]) => {
      const q1 = percentileSorted(a, 25);
      const med = percentileSorted(a, 50);
      const q3 = percentileSorted(a, 75);
      const iqr = q3 - q1;
      const inside = a.filter((v) => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
      const outliers = a.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr);
      return { group: h, min: inside[0], q1, median: med, q3, max: inside[inside.length - 1], outliers };
    });
    const s = makeSvg(p, `Box plots of ${groups.length} groups`);
    const allv = p.outliers ? groups.flatMap(([, a]) => a) : stats.flatMap((st) => [st.min, st.max]);
    const [[x0, , x1, y1], f] = frame(s, Math.min(...allv), Math.max(...allv), [], { bottom: 40, zero: false });
    const band = (x1 - x0) / stats.length;
    stats.forEach((st, i) => {
      const cx = x0 + band * (i + 0.5);
      const bw = Math.min(60, band * 0.5);
      const c = s.color(i);
      s.line(cx, f(st.max), cx, f(st.min), s.t.fg, 1.5);
      for (const v of [st.min, st.max]) s.line(cx - bw / 4, f(v), cx + bw / 4, f(v), s.t.fg, 1.5);
      s.rect(cx - bw / 2, f(st.q3), bw, Math.max(1, f(st.q1) - f(st.q3)), c, 3, null, 0.8);
      s.line(cx - bw / 2, f(st.median), cx + bw / 2, f(st.median), s.t.bg, 3);
      if (p.outliers) {
        for (const v of st.outliers) s.circle(cx, f(v), 3.5, "none", c);
      }
      s.text(cx, y1 + 18, clip(st.group, 12, band - 6), 12, "middle", s.t.muted);
    });
    const best = stats.reduce((a, b) => (b.median > a.median ? b : a), stats[0]);
    return outPicture(p, s.render(), "box-plot", {
      groups: stats.length,
      highestMedian: `${best.group} (${pyGenG(best.median, 6)})`,
      outliers: stats.reduce((a, x) => a + x.outliers.length, 0),
      firstGroupQ1: stats[0].q1,
      firstGroupMedian: stats[0].median,
      firstGroupQ3: stats[0].q3,
    });
  },

  "radar-spider-chart-generator": async (p) => {
    const [cats, names, mat] = seriesTable(p.data);
    if (cats.length < 3) throw xErr("NOT_ENOUGH_DATA", "A radar chart needs at least 3 axes (rows).");
    if (cats.length > 16 || names.length > 5) throw xErr("TOO_MUCH_DATA", "A radar chart can show at most 16 axes and 5 profiles.");
    if (mat.some((r) => r.some((v) => v < 0))) throw xErr("NEGATIVE_VALUE", "A radar chart cannot show negative values.");
    let mx = p.max_value || Math.max(...mat.flat()) || 1;
    const ticks = niceTicks(0, mx, 4);
    mx = !p.max_value ? ticks[ticks.length - 1] : mx;
    const s = makeSvg(p, `Radar chart of ${names.length} profiles on ${cats.length} axes`);
    let top = s.head();
    if (names.length > 1) {
      s.legend(names, top + 8);
      top += 22;
    }
    const cx = s.w / 2;
    const cy = top + (s.h - top) / 2;
    const R = Math.max(30, Math.min(s.w / 2 - 80, (s.h - top) / 2 - 28));
    const n = cats.length;
    const pt = (i: number, v: number): [number, number] => [cx + ((R * v) / mx) * Math.sin((2 * Math.PI * i) / n), cy - ((R * v) / mx) * Math.cos((2 * Math.PI * i) / n)];
    for (const t of ticks.slice(1)) {
      const pts = Array.from({ length: n }, (_, i) => pt(i, t).map((z) => z.toFixed(2)).join(",")).join(" L");
      s.path(`M${pts} Z`, "none", s.t.grid, 1);
    }
    cats.forEach((c, i) => {
      const [x, y] = pt(i, mx);
      s.line(cx, cy, x, y, s.t.grid);
      const [lx, ly] = pt(i, mx * 1.1);
      s.text(lx, ly + 4, clip(c, 12, 90), 12, Math.abs(lx - cx) < 8 ? "middle" : lx > cx ? "start" : "end", s.t.muted);
    });
    for (let j = 0; j < names.length; j++) {
      const d = `M${Array.from({ length: n }, (_, i) => pt(i, mat[j][i]).map((z) => z.toFixed(2)).join(",")).join(" L")} Z`;
      if (p.fill) s.path(d, s.color(j), null, 1, 0.2);
      s.path(d, "none", s.color(j), 2.5);
      for (let i = 0; i < n; i++) {
        const [px, py] = pt(i, mat[j][i]);
        s.circle(px, py, 3.5, s.color(j));
      }
    }
    return outPicture(p, s.render(), "radar-chart", { axes: n, profiles: names.length, scaleMaximum: fnum(mx) });
  },

  "heatmap-matrix-chart-generator": async (p) => {
    const [cats, names, mat] = seriesTable(p.data, "matrix");
    if (cats.length * names.length > 2500) throw xErr("TOO_MUCH_DATA", "The matrix has more than 2,500 cells.");
    const allv = mat.flat();
    const lo = Math.min(...allv);
    const hi = Math.max(...allv);
    const stops = SCALES[p.colors];
    const s = makeSvg(p, `Heatmap with ${cats.length} rows and ${names.length} columns`);
    const top = s.head() + 22;
    const labW = Math.min(150, Math.max(...cats.map((c) => w_(c, 11))) + 14);
    const x0 = labW + 8;
    const y0 = top;
    const x1 = s.w - 70;
    const y1 = s.h - 14;
    const cw = (x1 - x0) / names.length;
    const ch = (y1 - y0) / cats.length;
    if (cw < 8 || ch < 6) throw xErr("PICTURE_TOO_SMALL", "The picture is too small for this many cells. Make it larger.");
    names.forEach((n, j) => s.text(x0 + cw * (j + 0.5), y0 - 8, clip(n, 11, cw - 2), 11, "middle", s.t.muted));
    cats.forEach((c, i) => {
      s.text(x0 - 8, y0 + ch * (i + 0.5) + 4, clip(c, 11, labW - 6), 11, "end", s.t.muted);
      for (let j = 0; j < names.length; j++) {
        const v = mat[j][i];
        const col = lerpColor(stops, hi > lo ? (v - lo) / (hi - lo) : 0.5);
        s.rect(x0 + cw * j, y0 + ch * i, cw - 1, ch - 1, col);
        if (p.cells && cw > 28 && ch > 14) {
          s.text(x0 + cw * (j + 0.5), y0 + ch * (i + 0.5) + 4, fnum(v), 11, "middle", lum(col) < 140 ? "#FFFFFF" : "#111827");
        }
      }
    });
    for (let k = 0; k < 40; k++) {
      s.rect(s.w - 52, y0 + (y1 - y0) * (1 - (k + 1) / 40), 14, (y1 - y0) / 40 + 0.5, lerpColor(stops, k / 39));
    }
    s.text(s.w - 34, y0 + 8, fnum(hi), 11, "start", s.t.muted);
    s.text(s.w - 34, y1, fnum(lo), 11, "start", s.t.muted);
    return outPicture(p, s.render(), "heatmap", { rows: cats.length, columns: names.length, lowest: fnum(lo), highest: fnum(hi) });
  },

  "funnel-chart-generator": async (p) => {
    const [cats, , mat] = seriesTable(p.data);
    const vals = mat[0];
    if (vals.length < 2 || vals.some((v) => v < 0) || vals[0] <= 0) {
      throw xErr("INVALID_FUNNEL", "A funnel needs at least 2 stages, no negative numbers and a first stage above zero.");
    }
    if (vals.length > 12) throw xErr("TOO_MANY_STAGES", "A funnel can show at most 12 stages.");
    const s = makeSvg(p, `Funnel with ${vals.length} stages`);
    const top = s.head();
    const areaH = s.h - top - 12;
    const W = s.w - 40;
    const bh = areaH / vals.length;
    const cx = s.w / 2;
    const rows: number[] = [];
    let worst: [number, string] = [0.0, ""];
    vals.forEach((v, i) => {
      const w1 = Math.max(72, (W * 0.62 * v) / vals[0]);
      const w2 = Math.max(72, (W * 0.62 * (i + 1 < vals.length ? vals[i + 1] : v)) / vals[0]);
      const y = top + bh * i;
      s.path(`M${(cx - w1 / 2).toFixed(2)},${y.toFixed(2)} L${(cx + w1 / 2).toFixed(2)},${y.toFixed(2)} L${(cx + w2 / 2).toFixed(2)},${(y + bh - 3).toFixed(2)} L${(cx - w2 / 2).toFixed(2)},${(y + bh - 3).toFixed(2)} Z`, s.color(i));
      s.text(cx, y + bh / 2 + 2, fnum(v), 14, "middle", "#FFFFFF", "bold");
      s.text(20, y + bh / 2 + 4, clip(cats[i], 12, (W - W * 0.62) / 2 + 40), 12, "start", s.t.fg);
      if (i) {
        const drop = vals[i - 1] ? (1 - v / vals[i - 1]) * 100 : 0;
        rows.push(drop);
        if (drop > worst[0]) worst = [drop, `${cats[i - 1]} to ${cats[i]}`];
        if (p.dropoff) s.text(s.w - 20, y - 2, `-${fN(drop, 1)}%`, 12, "end", s.color(3), "bold");
      }
    });
    return outPicture(p, s.render(), "funnel-chart", {
      stages: vals.length,
      overallConversion: `${fN((vals[vals.length - 1] / vals[0]) * 100, 2)}%`,
      biggestDropOff: `${worst[1]} (-${fN(worst[0], 1)}%)`,
      firstStep: `${cats[0]} to ${cats[1]}: -${fN(rows[0], 1)}%`,
    });
  },

  "gauge-kpi-meter-generator": async (p) => {
    const lo = p.minimum;
    const hi = p.maximum;
    const v = p.value;
    if (hi <= lo) throw xErr("INVALID_RANGE", "The highest value must be above the lowest value.");
    if (p.warn >= p.good) throw xErr("INVALID_ZONES", "The green zone must start after the amber zone.");
    const tgt = String(p.target).trim() ? toNum(p.target) : null;
    const s = makeSvg(p, `Gauge showing ${v} on a scale of ${lo} to ${hi}`);
    const top = s.head();
    const cx = s.w / 2;
    const R = Math.max(40, Math.min(s.w / 2 - 80, s.h - top - 100));
    const cy = top + R + 14;
    const frac = (x: number) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
    const ang = (fr: number) => -Math.PI / 2 + fr * Math.PI;
    const zones: [number, number, string][] = [
      [0, p.warn / 100, "#EF4444"],
      [p.warn / 100, p.good / 100, "#F59E0B"],
      [p.good / 100, 1, "#10B981"],
    ];
    for (const [a, b, c] of zones) s.path(arcPath(cx, cy, R * 0.68, R, ang(a), ang(b)), c, s.t.bg, 1.5);
    const fr = frac(v);
    s.line(cx, cy, cx + R * 0.86 * Math.sin(ang(fr)), cy - R * 0.86 * Math.cos(ang(fr)), s.t.fg, 4);
    s.circle(cx, cy, 9, s.t.fg);
    if (tgt !== null) {
      const tf = frac(tgt);
      s.line(
        cx + R * 0.62 * Math.sin(ang(tf)),
        cy - R * 0.62 * Math.cos(ang(tf)),
        cx + R * 1.06 * Math.sin(ang(tf)),
        cy - R * 1.06 * Math.cos(ang(tf)),
        s.t.fg,
        3,
      );
      s.text(cx + R * 1.12 * Math.sin(ang(tf)), cy - R * 1.12 * Math.cos(ang(tf)) + 4, `Target ${fnum(tgt)}`, 11, tf > 0.5 ? "start" : "end", s.t.muted);
    }
    s.text(cx - R * 0.84, cy + 18, fnum(lo), 11, "middle", s.t.muted);
    s.text(cx + R * 0.84, cy + 18, fnum(hi), 11, "middle", s.t.muted);
    const unit = String(p.unit).trim();
    s.text(cx, cy + 42, `${fnum(v)}${unit}`, 26, "middle", null, "bold");
    if (String(p.label).trim()) s.text(cx, Math.min(cy + 66, s.h - 6), clip(String(p.label).trim(), 13, s.w - 30), 13, "middle", s.t.muted);
    const zone = fr * 100 >= p.good ? "green" : fr * 100 >= p.warn ? "amber" : "red";
    const meta: Record<string, unknown> = { value: fnum(v), percentOfRange: `${fN(fr * 100, 1)}%`, zone };
    if (tgt !== null) meta.vsTarget = `${v - tgt >= 0 ? "+" : ""}${pyGenG(v - tgt, 6)}`;
    return outPicture(p, s.render(), "gauge", meta);
  },

  "gantt-timeline-chart-generator": async (p) => {
    const firstLn = String(p.data).split(/\r?\n/)[0] ?? "";
    const hdr = firstLn.includes(",") && !String(p.data).toLowerCase().startsWith("task") ? false : null;
    const [, rows] = parseTable(p.data, hdr, 3);
    const tasks: [string, number, number, string][] = [];
    rows.forEach((r, i) => {
      const da = parseIsoDate(String(r[1]).trim());
      const db = parseIsoDate(String(r[2]).trim());
      if (!da || !db) throw xErr("INVALID_DATE", `Row ${i + 1}: the dates must be real dates like 2026-01-31.`);
      const a = toOrdinal(da);
      const b = toOrdinal(db);
      if (b < a) throw xErr("INVALID_DATES", `Row ${i + 1} ('${String(r[0]).slice(0, 30)}') ends before it starts.`);
      const st = r.length > 3 && String(r[3]).trim() ? String(r[3]).trim().toLowerCase().replace(/ /g, "-") : "planned";
      if (!(st in STATUS_COL)) throw xErr("INVALID_STATUS", `Row ${i + 1}: the status '${st}' must be one of planned, in-progress, done, blocked.`);
      tasks.push([String(r[0]).trim() || `Task ${i + 1}`, a, b, st]);
    });
    if (tasks.length > 40) throw xErr("TOO_MANY_TASKS", "A Gantt chart can show at most 40 tasks.");
    const t0Ord = Math.min(...tasks.map((t) => t[1]));
    const t1Ord = Math.max(...tasks.map((t) => t[2])) + 1;
    const span = t1Ord - t0Ord;
    const ordToStr = (ord: number) => {
      const d = addDays({ y: 1, m: 1, d: 1 }, ord - 1);
      return `${String(d.y).padStart(4, "0")}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
    };
    const s = makeSvg(p, `Gantt chart of ${tasks.length} tasks from ${ordToStr(t0Ord)} to ${ordToStr(t1Ord)}`);
    const top = s.head() + 22;
    const labW = Math.min(180, Math.max(...tasks.map((t) => w_(t[0], 12))) + 16);
    const x0 = labW + 10;
    const x1 = s.w - 20;
    const y1 = s.h - 36;
    const rh = (y1 - top) / tasks.length;
    const fx = (ord: number) => x0 + ((ord - t0Ord) / span) * (x1 - x0);
    const t0Ymd = addDays({ y: 1, m: 1, d: 1 }, t0Ord - 1);
    let dOrd = t0Ord - weekday(t0Ymd);
    const step = span <= 120 ? 7 : 30;
    while (dOrd <= t1Ord) {
      if (dOrd >= t0Ord && p.grid) s.line(fx(dOrd), top, fx(dOrd), y1, s.t.grid);
      if (dOrd >= t0Ord) {
        const dYmd = addDays({ y: 1, m: 1, d: 1 }, dOrd - 1);
        s.text(fx(dOrd) + 3, top - 6, `${String(dYmd.d).padStart(2, "0")} ${MON_SHORT[dYmd.m - 1]}`, 10, "start", s.t.muted);
      }
      dOrd += step;
    }
    tasks.forEach(([n, a, b, st], i) => {
      const y = top + rh * i;
      s.text(x0 - 8, y + rh / 2 + 4, clip(n, 12, labW - 6), 12, "end");
      s.rect(fx(a), y + rh * 0.2, Math.max(3, fx(b + 1) - fx(a)), rh * 0.6, STATUS_COL[st], 4);
    });
    let lx = x0;
    for (const [k, c] of Object.entries(STATUS_COL)) {
      s.rect(lx, s.h - 22, 12, 12, c, 2);
      s.text(lx + 17, s.h - 12, k, 11, "start", s.t.muted);
      lx += w_(k, 11) + 38;
    }
    return outPicture(p, s.render(), "gantt-chart", {
      tasks: tasks.length,
      start: ordToStr(t0Ord),
      end: ordToStr(t1Ord - 1),
      spanDays: span,
      done: tasks.filter((t) => t[3] === "done").length,
    });
  },

  "sparkline-svg-generator": async (p) => {
    const col = String(p.color).trim();
    if (!/^#[0-9A-Fa-f]{6}$/.test(col)) throw xErr("INVALID_COLOR", "The colour must look like #2563EB.");
    const series = linesOf(p.data, 40).map((ln, i): [string, number[]] => {
      const idx = ln.indexOf(":");
      const name = idx !== -1 ? ln.slice(0, idx) : "";
      const rest = idx !== -1 ? ln.slice(idx + 1) : ln;
      return [name.trim() || `Row ${i + 1}`, numbersFrom(rest, "numbers", 2)];
    });
    const nameW = p.names ? 110 : 0;
    const valW = p.names ? 54 : 0;
    const hTotal = p.height * series.length + 8 + (String(p.title).trim() ? 24 : 0);
    const q = { ...p, width: p.width + nameW + valW + 12, height: hTotal, palette: "default" };
    if (q.width * p.scale > MAX_PX || hTotal * p.scale > MAX_PX) {
      throw xErr("PICTURE_TOO_LARGE", "The picture would be too large. Lower the size or the sharpness.");
    }
    const s = new Svg(q.width, hTotal, p.theme, String(p.title).trim());
    const oy = s.title ? 20 : 0;
    if (s.title) s.text(6, 15, clip(s.title, 13, q.width - 12), 13, "start", null, "bold");
    series.forEach(([name, vals], r) => {
      const y0 = oy + 4 + r * p.height;
      const h = p.height;
      const x0 = 6 + nameW;
      const w = p.width;
      const lo = Math.min(...vals);
      let hi = Math.max(...vals);
      if (hi === lo) hi = lo + 1;
      const fy = (v: number) => y0 + h - 4 - ((v - lo) / (hi - lo)) * (h - 8);
      const n = vals.length;
      if (p.names) {
        s.text(6, y0 + h / 2 + 4, clip(name, 12, nameW - 8), 12, "start", s.t.muted);
        s.text(x0 + w + 6, y0 + h / 2 + 4, fnum(vals[n - 1]), 12, "start", null, "bold");
      }
      if (p.kind === "line") {
        const pts = vals.map((v, i) => [x0 + w * (i / (n - 1)), fy(v)] as [number, number]);
        s.path(`M${pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L")}`, "none", col, 1.8);
        if (p.dot) s.circle(pts[n - 1][0], pts[n - 1][1], 3, col);
      } else if (p.kind === "bar") {
        const bw = w / n;
        const base = fy(Math.max(lo, Math.min(0, hi)));
        vals.forEach((v, i) => {
          const [a, b] = [base, fy(v)].sort((u, z) => u - z);
          s.rect(x0 + bw * i + 0.5, a, Math.max(1, bw - 1.5), Math.max(1, b - a), p.dot && i === n - 1 ? "#EF4444" : col);
        });
      } else {
        const bw = w / n;
        vals.forEach((v, i) => {
          const up = v >= 0;
          s.rect(x0 + bw * i + 0.5, y0 + h / 2 - (up ? h / 2 - 4 : 0), Math.max(1, bw - 1.5), h / 2 - 4, up ? col : "#EF4444");
        });
      }
    });
    return outPicture(q, s.render(), "sparkline", { rows: series.length, points: series[0][1].length, kind: p.kind });
  },

  "kpi-summary-card-generator": async (p) => {
    const accent = String(p.accent).trim();
    if (!/^#[0-9A-Fa-f]{6}$/.test(accent)) throw xErr("INVALID_COLOR", "The accent colour must look like #2563EB.");
    if (!String(p.value).trim() || !String(p.label).trim()) throw xErr("EMPTY_INPUT", "Please fill in the metric name and the value.");
    const ch = String(p.change).trim() ? toNum(p.change) : null;
    const s = makeSvg(p, `${p.label}: ${p.value}`);
    s.rect(0.5, 0.5, s.w - 1, s.h - 1, s.t.bg, 14, s.t.grid);
    s.rect(0, 14, 5, s.h - 28, accent, 2);
    s.text(24, 40, clip(String(p.label).trim(), 14, s.w - 48), 14, "start", s.t.muted);
    s.text(24, 40 + (s.h - 70) * 0.5 + 12, clip(String(p.value).trim(), 40, s.w - 48), Math.min(44, Math.max(20, s.h / 4.4)), "start", null, "bold");
    let good: boolean | null = null;
    if (ch !== null) {
      good = (ch >= 0) !== Boolean(p.lower_is_better);
      let c = good ? "#10B981" : "#EF4444";
      if (ch === 0) c = "#6B7280";
      const txt = `${ch > 0 ? "▲" : ch < 0 ? "▼" : "■"} ${pyGenG(Math.abs(ch), 6)}%`;
      const bw = w_(txt, 13) + 18;
      const by = s.h - 46;
      s.rect(24, by, bw, 26, c, 13, null, 0.18);
      s.text(24 + bw / 2, by + 18, txt, 13, "middle", c, "bold");
      if (String(p.change_label).trim()) {
        s.text(24 + bw + 8, by + 18, clip(String(p.change_label).trim(), 12, s.w - bw - 48), 12, "start", s.t.muted);
      }
    }
    if (String(p.trend).trim()) {
      const vals = numbersFrom(p.trend, "trend numbers", 2);
      const lo = Math.min(...vals);
      let hi = Math.max(...vals);
      if (hi === lo) hi = lo + 1;
      const tw = Math.min(120, s.w * 0.35);
      const th = 38;
      const tx = s.w - tw - 20;
      const ty = 24;
      const pts = vals.map((v, i) => [tx + (tw * i) / (vals.length - 1), ty + th - ((v - lo) / (hi - lo)) * th] as [number, number]);
      s.path(`M${pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L")}`, "none", accent, 2);
      s.circle(pts[pts.length - 1][0], pts[pts.length - 1][1], 3, accent);
    }
    const meta: Record<string, unknown> = { metric: String(p.label).trim(), value: String(p.value).trim() };
    if (ch !== null) {
      meta.change = `${ch >= 0 ? "+" : ""}${pyGenG(ch, 6)}%`;
      meta.direction = good ? "improving" : "worsening";
    }
    return outPicture(p, s.render(), "kpi-card", meta);
  },

  "csv-quick-chart-recommender": async (p) => {
    const [heads, rows] = parseTable(p.data, true, 1);
    const colKind = (vals: unknown[]) => {
      const filled = vals.filter((v) => String(v).trim() !== "");
      if (!filled.length) return "empty";
      if (filled.every(isNum)) return "number";
      if (filled.every((v) => parseIsoDate(String(v).trim().slice(0, 10)) !== null)) return "date";
      return "text";
    };
    const kinds = heads.map((_, j) => colKind(rows.map((r) => r[j])));
    const nums = kinds.map((k, j) => (k === "number" ? j : -1)).filter((j) => j >= 0);
    const textCols = kinds.map((k, j) => (k === "text" ? j : -1)).filter((j) => j >= 0);
    const dateCols = kinds.map((k, j) => (k === "date" ? j : -1)).filter((j) => j >= 0);
    const stats = nums.map((j) => {
      const a = rows.filter((r) => String(r[j]).trim() !== "").map((r) => toNum(r[j])).sort((u, v) => u - v);
      const mean = a.reduce((acc, x) => acc + x, 0) / a.length;
      const sd = a.length > 1 ? Math.sqrt(a.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (a.length - 1)) : 0.0;
      return {
        column: heads[j],
        count: a.length,
        min: a[0],
        max: a[a.length - 1],
        mean: rPy(mean, 4),
        median: percentileSorted(a, 50),
        "std dev": rPy(sd, 4),
      };
    });
    if (!nums.length) throw xErr("NO_NUMBER_COLUMNS", "No column of numbers was found, so there is nothing to chart.");
    const mkTable = (cols: number[]) =>
      [
        cols.map((c) => `"${heads[c].replace(/"/g, "")}"`).join(","),
        ...rows.map((r) => cols.map((c) => `"${String(r[c]).replace(/"/g, "")}"`).join(",")),
      ].join("\n");
    let kind: "bar" | "line" | "pie" | "scatter" | "histogram";
    let why: string;
    let sub: Record<string, any>;
    if ((dateCols.length || textCols.length) && rows.length >= 2) {
      const lead = dateCols.length ? dateCols[0] : textCols[0];
      const cols = [lead, ...nums.slice(0, 4)];
      if (dateCols.length) {
        kind = "line";
        why = `'${heads[lead]}' holds dates, so a line chart shows the trend over time.`;
      } else if (
        nums.length === 1 &&
        rows.length <= 6 &&
        rows.every((r) => toNum(r[nums[0]]) >= 0) &&
        rows.reduce((a, r) => a + toNum(r[nums[0]]), 0) > 0
      ) {
        kind = "pie";
        why = `One number column over ${rows.length} categories that add up to a whole: a pie chart shows the shares.`;
      } else {
        kind = "bar";
        why = `'${heads[lead]}' holds categories, so a bar chart compares '${heads[nums[0]]}' across them.`;
      }
      sub = { ...p, data: mkTable(cols) };
    } else if (nums.length >= 2) {
      kind = "scatter";
      why = `${nums.length} number columns and no labels: a scatter plot shows how '${heads[nums[0]]}' and '${heads[nums[1]]}' relate.`;
      sub = { ...p, data: mkTable(nums.slice(0, 2)), trend: true, labels: true };
    } else {
      kind = "histogram";
      why = "A single number column: a histogram shows how the values are spread.";
      sub = { ...p, data: rows.map((r) => String(r[nums[0]])).join("\n"), bins: 0, markers: true };
    }
    Object.assign(sub, {
      kind: kind === "line" ? "line" : "donut",
      orientation: "vertical",
      mode: "grouped",
      values: true,
      markers: true,
      smooth: false,
      percent: true,
      format: p.result === "chart" ? p.format : "svg",
    });
    const fnMap = {
      bar: drawBarChart,
      line: drawLineArea,
      pie: drawPieDonut,
      scatter: drawScatterBubble,
      histogram: drawHistogram,
    };
    const res = await fnMap[kind](sub);
    const colRows = heads.map((h, j) => ({
      column: h,
      type: kinds[j],
      filled: rows.filter((r) => String(r[j]).trim() !== "").length,
    }));
    if (p.result === "report") {
      return {
        answer: `Best chart: ${kind}`,
        recommendedChart: kind,
        reason: why,
        rows: rows.length,
        columns: heads.length,
        columnTypes: colRows,
        numberSummary: stats,
      };
    }
    const extraMeta = {
      ...(res instanceof TextOut ? res.meta : res.summary ?? {}),
      recommendedChart: kind,
      reason: why,
      rows: rows.length,
      columns: heads.length,
    };
    return res instanceof TextOut
      ? new TextOut(res.text, res.filename, res.mime, extraMeta)
      : new FileOut(res.blob, res.filename, extraMeta);
  },

  "waterfall-chart-generator": async (p) => {
    const [cats, , mat] = seriesTable(p.data);
    const vals = mat[0];
    if (vals.length < 2) throw xErr("NOT_ENOUGH_DATA", "A waterfall needs a start row and at least one change.");
    if (vals.length > 40) throw xErr("TOO_MANY_STEPS", "A waterfall can show at most 40 steps.");
    let run = 0.0;
    const bars: [string, number, number, string][] = [];
    vals.forEach((v, i) => {
      if (i === 0) {
        bars.push([cats[i], 0.0, v, "start"]);
        run = v;
      } else {
        bars.push([cats[i], run, run + v, v >= 0 ? "up" : "down"]);
        run += v;
      }
    });
    if (p.total) bars.push(["Total", 0.0, run, "total"]);
    const lo = Math.min(...bars.flatMap((b) => [b[1], b[2]]));
    const hi = Math.max(...bars.flatMap((b) => [b[1], b[2]]));
    const s = makeSvg(p, `Waterfall from ${fnum(vals[0])} to ${fnum(run)}`);
    const [[x0, , x1, y1], f] = frame(s, lo, hi, [], { bottom: 46 });
    const n = bars.length;
    const band = (x1 - x0) / n;
    const bw = band * 0.64;
    const cols: Record<string, string> = { start: s.color(0), total: s.color(0), up: "#10B981", down: "#EF4444" };
    bars.forEach(([lab, a, b, kind], i) => {
      const xa = x0 + band * i + (band - bw) / 2;
      const ya = f(Math.max(a, b));
      const yb = f(Math.min(a, b));
      s.rect(xa, ya, bw, Math.max(1.0, yb - ya), cols[kind], 2);
      if (i + 1 < n) s.line(xa + bw, f(b), xa + band, f(b), s.t.axis, 1, "3 3");
      if (p.values) {
        const d = kind === "up" || kind === "down" ? b - a : b;
        s.text(xa + bw / 2, d >= 0 ? ya - 5 : yb + 14, (kind === "up" ? "+" : "") + fnum(d), 11, "middle", s.t.fg);
      }
      s.text(xa + bw / 2, y1 + 16, clip(lab, 11, band - 4), 11, "middle", s.t.muted);
    });
    const ups = vals.slice(1).filter((v) => v > 0).reduce((a, b) => a + b, 0);
    const downs = vals.slice(1).filter((v) => v < 0).reduce((a, b) => a + b, 0);
    return outPicture(p, s.render(), "waterfall-chart", {
      start: fnum(vals[0]),
      end: fnum(run),
      totalIncrease: fnum(ups),
      totalDecrease: fnum(downs),
      netChange: fnum(run - vals[0]),
      steps: vals.length - 1,
    });
  },

  "treemap-chart-generator": async (p) => {
    const [cats, , mat] = seriesTable(p.data);
    const vals = mat[0];
    if (vals.some((v) => v < 0)) throw xErr("NEGATIVE_VALUE", "A treemap cannot show negative sizes.");
    const keep: [number, string][] = vals
      .map((v, i) => [v, cats[i]] as [number, string])
      .filter(([v]) => v > 0)
      .sort((a, b) => b[0] - a[0]);
    if (!keep.length) throw xErr("NOT_ENOUGH_DATA", "Give at least one size above zero.");
    const total = keep.reduce((a, [v]) => a + v, 0);
    const s = makeSvg(p, `Treemap of ${keep.length} items`);
    const top = s.head();
    const X = 10;
    const Y = top;
    const W = s.w - 20;
    const H = s.h - top - 10;
    if (W < 60 || H < 60) throw xErr("PICTURE_TOO_SMALL", "The picture is too small for this chart. Make it larger.");
    const rects = squarify(keep.map(([v], i) => [(v / total) * W * H, i]), X, Y, W, H);
    keep.forEach(([v, c], i) => {
      const [x, y, w, h] = rects[i];
      s.rect(x, y, w, h, s.color(i), 0, s.t.bg);
      if (w > 46 && h > 30) {
        s.text(x + 6, y + 18, clip(c, 13, w - 12), 13, "start", "#FFFFFF", "bold");
        s.text(x + 6, y + 34, fnum(v) + (p.percent ? `  (${fN((v / total) * 100, 1)}%)` : ""), 11, "start", "#FFFFFF");
      }
    });
    return outPicture(p, s.render(), "treemap-chart", {
      items: keep.length,
      total: fnum(total),
      largest: `${keep[0][1]} (${fN((keep[0][0] / total) * 100, 1)}%)`,
      skippedZero: vals.length - keep.length,
    });
  },

  "stacked-area-100-chart-generator": async (p) => {
    const [cats, names, mat] = seriesTable(p.data, "data", 2);
    const n = cats.length;
    const k = names.length;
    if (n < 2) throw xErr("NOT_ENOUGH_DATA", "Give at least 2 rows to draw an area.");
    if (mat.some((r) => r.some((v) => v < 0))) throw xErr("NEGATIVE_STACK", "A 100% stack cannot hold negative numbers.");
    const tot = Array.from({ length: n }, (_, i) => mat.reduce((acc, row) => acc + row[i], 0));
    if (tot.some((t) => t === 0)) throw xErr("ZERO_TOTAL", "Every row needs a total above zero.");
    const s = makeSvg(p, `100% stacked area of ${names.join(", ")}`);
    const [[x0, , x1, y1], f] = frame(s, 0, 100, names, { bottom: 44 });
    const xs = Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * i) / (n - 1));
    const maxLab = Math.max(...cats.map((c) => w_(c, 11))) + 14;
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.trunc((x1 - x0) / maxLab))));
    cats.forEach((c, i) => {
      if (i % step === 0) s.text(xs[i], y1 + 16, clip(c, 11, 90), 11, "middle", s.t.muted);
    });
    let base = new Array<number>(n).fill(0.0);
    for (let j = 0; j < k; j++) {
      const up = Array.from({ length: n }, (_, i) => base[i] + (mat[j][i] / tot[i]) * 100);
      const topPts = Array.from({ length: n }, (_, i) => `${xs[i].toFixed(2)},${f(up[i]).toFixed(2)}`).join(" L");
      const botPts = Array.from({ length: n }, (_, idx) => {
        const i = n - 1 - idx;
        return `${xs[i].toFixed(2)},${f(base[i]).toFixed(2)}`;
      }).join(" L");
      s.path(`M${topPts} L${botPts} Z`, s.color(j), null, 1, 0.9);
      base = up;
    }
    const first = Array.from({ length: k }, (_, j) => (mat[j][0] / tot[0]) * 100);
    const last = Array.from({ length: k }, (_, j) => (mat[j][n - 1] / tot[n - 1]) * 100);
    let gIdx = 0;
    for (let j = 1; j < k; j++) if (last[j] - first[j] > last[gIdx] - first[gIdx]) gIdx = j;
    return outPicture(p, s.render(), "stacked-area-100", {
      points: n,
      series: k,
      biggestGainer: `${names[gIdx]} (${fN(first[gIdx], 1)}% to ${fN(last[gIdx], 1)}%)`,
    });
  },

  "candlestick-ohlc-chart-generator": async (p) => {
    const [, rows] = parseTable(p.data, null, 5, "price rows");
    const cats: string[] = [];
    const ohlc: [number, number, number, number][] = [];
    rows.forEach((r, i) => {
      const [o, h, l, c] = [1, 2, 3, 4].map((j) => toNum(r[j], ` in row ${i + 1}`));
      if (h < Math.max(o, c, l) || l > Math.min(o, c, h)) {
        throw xErr("INVALID_OHLC", `Row ${i + 1}: High must be the highest and Low the lowest of the four prices.`);
      }
      cats.push(String(r[0]).trim() || String(i + 1));
      ohlc.push([o, h, l, c]);
    });
    const n = ohlc.length;
    const s = makeSvg(p, `Candlestick chart with ${n} candles`);
    const [[x0, , x1, y1], f] = frame(s, Math.min(...ohlc.map((x) => x[2])), Math.max(...ohlc.map((x) => x[1])), [], { bottom: 44, zero: false });
    const band = (x1 - x0) / n;
    const bw = Math.max(2.0, Math.min(band * 0.7, 40));
    const maxLab = Math.max(...cats.map((c) => w_(c, 11))) + 14;
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.trunc((x1 - x0) / maxLab))));
    let upN = 0;
    ohlc.forEach(([o, h, l, c], i) => {
      const cx = x0 + band * (i + 0.5);
      const col = c >= o ? "#10B981" : "#EF4444";
      if (c >= o) upN += 1;
      s.line(cx, f(h), cx, f(l), col, 1.5);
      s.rect(cx - bw / 2, f(Math.max(o, c)), bw, Math.max(1.5, Math.abs(f(o) - f(c))), col);
      if (i % step === 0) s.text(cx, y1 + 16, clip(cats[i], 11, 90), 11, "middle", s.t.muted);
    });
    return outPicture(p, s.render(), "candlestick-chart", {
      candles: n,
      risingCandles: upN,
      fallingCandles: n - upN,
      periodChange: ohlc[0][0] ? `${fN(((ohlc[n - 1][3] - ohlc[0][0]) / ohlc[0][0]) * 100, 2)}%` : "n/a",
      highest: fnum(Math.max(...ohlc.map((x) => x[1]))),
      lowest: fnum(Math.min(...ohlc.map((x) => x[2]))),
    });
  },

  "dot-plot-lollipop-chart-generator": async (p) => {
    const [cats, , mat] = seriesTable(p.data);
    const pairs = cats.map((c, i) => [c, mat[0][i]] as [string, number]);
    if (p.sort === "desc") pairs.sort((a, b) => b[1] - a[1]);
    else if (p.sort === "asc") pairs.sort((a, b) => a[1] - b[1]);
    const n = pairs.length;
    const labW = Math.min(170, Math.max(...pairs.map(([c]) => w_(c, 12))) + 14);
    const s = makeSvg(p, `Lollipop chart of ${n} categories`);
    const vmin = Math.min(...pairs.map(([, v]) => v));
    const vmax = Math.max(...pairs.map(([, v]) => v));
    const [[x0, y0, , y1], f, [lo, hi]] = frame(s, vmin, vmax, [], { left: labW, bottom: 34, horizontal: true });
    const band = (y1 - y0) / n;
    const zero = f(Math.max(lo, Math.min(0, hi)));
    pairs.forEach(([c, v], i) => {
      const cy = y0 + band * (i + 0.5);
      s.text(x0 - 8, cy + 4, clip(c, 12, labW - 8), 12, "end", s.t.muted);
      if (p.style === "lollipop") s.line(zero, cy, f(v), cy, s.color(0), 2);
      s.circle(f(v), cy, Math.min(8, Math.max(4, band * 0.28)), s.color(0));
      s.text(f(v) + (v >= 0 ? 12 : -12), cy + 4, fnum(v), 11, v >= 0 ? "start" : "end", s.t.fg);
    });
    const topItem = pairs.reduce((a, b) => (b[1] > a[1] ? b : a), pairs[0]);
    const lowItem = pairs.reduce((a, b) => (b[1] < a[1] ? b : a), pairs[0]);
    return outPicture(p, s.render(), "lollipop-chart", {
      categories: n,
      highest: `${topItem[0]} (${fnum(topItem[1])})`,
      lowest: lowItem[0],
      average: fnum(pairs.reduce((a, [, v]) => a + v, 0) / n),
    });
  },

  "word-cloud-frequency-svg-generator": async (p) => {
    const raw = String(p.data).trim();
    if (!raw) throw xErr("EMPTY_INPUT", "Please paste some text.");
    if (raw.length > 200_000) throw xErr("TEXT_TOO_LONG", "The text is too long (the limit is 200,000 characters).");
    const words = Array.from(raw.matchAll(/\p{L}[\p{L}\p{N}_'’]*/gu))
      .map((m) => m[0].toLowerCase().replace(/^['’]+|['’]+$/g, ""))
      .filter((w) => w.length >= p.min_length && !(p.stopwords && WORD_STOP.has(w)));
    if (!words.length) {
      throw xErr("NO_WORDS", "No words are left after filtering. Lower the shortest word length or untick the common-words filter.");
    }
    const freq: Record<string, number> = {};
    for (const w of words) freq[w] = (freq[w] ?? 0) + 1;
    const top = Object.entries(freq)
      .sort(([aw, ac], [bw, bc]) => (bc !== ac ? bc - ac : aw < bw ? -1 : aw > bw ? 1 : 0))
      .slice(0, p.max_words);
    const s = makeSvg(p, `Word cloud of ${top.length} words`);
    const t0 = s.head();
    const cx = s.w / 2;
    const cy = (t0 + s.h) / 2;
    const mx = top[0][1];
    const mn = top[top.length - 1][1];
    const big = Math.min(s.w, s.h) / 7;
    const placed: [number, number, number, number][] = [];
    let shown = 0;
    top.forEach(([w, c], i) => {
      const size = mx > mn ? 12 + (big - 12) * ((c - mn) / (mx - mn)) ** 0.8 : big * 0.6;
      const tw = w_(w, size);
      const th = size * 1.05;
      let ok = false;
      for (let k = 0; k < 1500; k++) {
        const ang = k * 0.35;
        const rad = 2.2 * Math.sqrt(k) * (size / 14 + 1) * 1.6;
        const x = cx + rad * Math.cos(ang) * 1.6 - tw / 2;
        const y = cy + rad * Math.sin(ang);
        if (x < 6 || x + tw > s.w - 6 || y - th < t0 || y + th * 0.25 > s.h - 6) continue;
        if (placed.every(([a, b, aw, bh]) => x + tw < a || x > a + aw || y - th > b + bh * 0.25 || y + th * 0.25 < b - bh)) {
          placed.push([x, y, tw, th]);
          const sz = rPy(size, 1);
          s.text(x, y, w, Number.isInteger(sz) ? `${sz}.0` : sz, "start", s.color(i), "bold");
          ok = true;
          break;
        }
      }
      if (ok) shown += 1;
    });
    const table = top.map(([w, c], i) => `${i + 1}. ${w} - ${c}`).join("\n");
    return outPicture(p, s.render(), "word-cloud", {
      totalWords: words.length,
      uniqueWords: Object.keys(freq).length,
      wordsShown: shown,
      topWord: `${top[0][0]} (${top[0][1]})`,
      frequencyTable: table,
    });
  },
});
