/* Text in any language for PDF tools.
 * The built-in PDF fonts only know Western European letters, so Khmer, Chinese, Arabic, Thai, Cyrillic and so on
 * would turn into blanks. Text like that is drawn with the browser's own fonts onto a small picture and placed on the page
 * (it looks right, but cannot be selected). Plain English / Latin text keeps using real PDF text. */
import { degrees, type PDFDocument, type PDFPage } from "@cantoo/pdf-lib";
import { PDF_FONT_FACES } from "./pdf-font-manifest";

/** True when the text has a character the standard PDF fonts cannot show. */
export const needsUnicode = (t: string) => /[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/.test(t);

/** Bundled Noto faces first (Khmer, Thai, Arabic, Devanagari, Hebrew, Cyrillic, Greek, Vietnamese, extended Latin), then the
 *  system's own fonts, which is where Chinese, Japanese and Korean letters come from. */
export const FONT_STACK =
  '"SP Khmer", "SP Thai", "SP Arabic", "SP Devanagari", "SP Hebrew", "SP Sans", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Yu Gothic", "Malgun Gothic", "Leelawadee UI", "Segoe UI", system-ui, sans-serif';
export const SERIF_STACK = `"SP Khmer Serif", ${FONT_STACK}`;

const parseRanges = (r: string): [number, number][] =>
  r.split(",").map((x) => {
    const [a, b] = x.trim().replace(/^U\+/i, "").split("-");
    return [parseInt(a, 16), parseInt(b ?? a, 16)] as [number, number];
  });
const FACE_RANGES = PDF_FONT_FACES.map((f) => parseRanges(f.range));
const loadedFaces = new Set<number>();

/** Fetches the bundled fonts that hold the letters of `text` (each file only once, only when needed). Call before measuring or drawing. */
export async function loadFontsFor(text: string): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined" || !document.fonts) return;
  const points = new Set<number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp > 0xff) points.add(cp);
  }
  if (!points.size) return;
  const jobs: Promise<unknown>[] = [];
  PDF_FONT_FACES.forEach((face, i) => {
    if (loadedFaces.has(i)) return;
    if (
      !FACE_RANGES[i].some(([lo, hi]) => {
        for (const cp of points) if (cp >= lo && cp <= hi) return true;
        return false;
      })
    )
      return;
    loadedFaces.add(i);
    const ff = new FontFace(face.family, `url(/fonts/pdf/${face.file})`, { weight: String(face.weight), unicodeRange: face.range });
    jobs.push(
      ff
        .load()
        .then((f) => document.fonts.add(f))
        .catch(() => loadedFaces.delete(i)),
    );
  });
  await Promise.all(jobs);
}
const SCALE = 4;

let measureCtx: CanvasRenderingContext2D | null | undefined;
const ctx = () => (measureCtx === undefined ? (measureCtx = document.createElement("canvas").getContext("2d")) : measureCtx);

export interface InkStyle {
  bold?: boolean;
  italic?: boolean;
  /** Serif look for the "serif" / "script" watermark fonts. */
  serif?: boolean;
}

const fontOf = (px: number, s: InkStyle) =>
  `${s.italic ? "italic " : ""}${s.bold ? "bold " : ""}${px}px ${s.serif ? SERIF_STACK : FONT_STACK}`;

/** Width in PDF points of `text` at `size`, using the browser font. */
export function measureUnicode(text: string, size: number, s: InkStyle = {}): number {
  const c = ctx();
  if (!c) return text.length * size * 0.6;
  c.font = fontOf(size * SCALE, s);
  return c.measureText(text).width / SCALE;
}

/** pdf-lib colour ({red, green, blue} 0-1) or a CSS string to a CSS colour. */
export function cssColour(c: unknown): string {
  if (typeof c === "string") return c;
  const o = c as { red?: number; green?: number; blue?: number } | undefined;
  const to = (v?: number) => Math.round(Math.max(0, Math.min(1, v ?? 0)) * 255);
  return `rgb(${to(o?.red)}, ${to(o?.green)}, ${to(o?.blue)})`;
}

/** Breaks `text` into lines no wider than `maxWidth`. Splits at spaces and, for languages written without spaces
 *  (Khmer, Thai, Chinese…), between letters. */
export function wrapMeasured(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  const graphemes = (s: string) => (seg ? Array.from(seg.segment(s), (x) => x.segment) : Array.from(s));
  for (const para of text.split(/\r?\n/)) {
    if (!para) {
      out.push("");
      continue;
    }
    let cur = "";
    for (const word of para.split(/( +)/)) {
      if (!word) continue;
      if (measure(cur + word) <= maxWidth) {
        cur += word;
        continue;
      }
      if (cur.trim()) {
        out.push(cur.trimEnd());
        cur = "";
      }
      if (/^ +$/.test(word)) continue;
      if (measure(word) <= maxWidth) {
        cur = word;
        continue;
      }
      // one very long word: break between letters
      for (const g of graphemes(word)) {
        if (cur && measure(cur + g) > maxWidth) {
          out.push(cur);
          cur = "";
        }
        cur += g;
      }
    }
    out.push(cur.trimEnd());
  }
  return out;
}

interface Queued {
  page: PDFPage;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
  rotate: number;
  style: InkStyle;
}

/** Collects text to be drawn as pictures; call `flush()` before `doc.save()`. */
export class UnicodeInk {
  private queue: Queued[] = [];
  constructor(private readonly doc: PDFDocument) {}

  /** Queues `text` with its baseline-left corner at (x, y), like `page.drawText`. `rotate` in degrees. */
  draw(
    page: PDFPage,
    text: string,
    o: { x: number; y: number; size: number; color: unknown; opacity?: number; rotate?: number } & InkStyle,
  ) {
    if (!text.trim()) return;
    this.queue.push({
      page,
      text,
      x: o.x,
      y: o.y,
      size: o.size,
      color: cssColour(o.color),
      opacity: o.opacity ?? 1,
      rotate: o.rotate ?? 0,
      style: { bold: o.bold, italic: o.italic, serif: o.serif },
    });
  }

  async flush() {
    const cache = new Map<string, Awaited<ReturnType<PDFDocument["embedPng"]>>>();
    for (const q of this.queue) {
      const w = Math.max(2, measureUnicode(q.text, q.size, q.style) + q.size * 0.1);
      const h = q.size * 1.7;
      const key = `${q.text}|${q.size}|${q.color}|${q.style.bold}|${q.style.italic}|${q.style.serif}`;
      let img = cache.get(key);
      if (!img) {
        const c = document.createElement("canvas");
        c.width = Math.ceil(w * SCALE);
        c.height = Math.ceil(h * SCALE);
        const g = c.getContext("2d");
        if (!g) continue;
        g.font = fontOf(q.size * SCALE, q.style);
        g.fillStyle = q.color;
        g.textBaseline = "alphabetic";
        g.fillText(q.text, q.size * 0.05 * SCALE, q.size * 1.25 * SCALE);
        const bytes = Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0));
        img = await this.doc.embedPng(bytes);
        cache.set(key, img);
      }
      // the baseline sits 1.25 * size above the image bottom edge's opposite side: move the image down by (h - 1.25 * size)
      const drop = h - q.size * 1.25;
      const rad = (q.rotate * Math.PI) / 180;
      q.page.drawImage(img, {
        x: q.x + Math.sin(rad) * drop,
        y: q.y - Math.cos(rad) * drop,
        width: w,
        height: h,
        rotate: degrees(q.rotate),
        opacity: q.opacity,
      });
    }
    this.queue = [];
  }
}
