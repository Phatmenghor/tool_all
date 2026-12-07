/* Font pairing, preview PNGs, inspection, coverage, and CSS Base64 encoder (port of font_preview.py + font_files.py). */
import { encodeImage, makeRgbaImage, strokeRect } from "../shared/img-canvas";
import { FileOut, TextOut } from "../shared/report";
import { asciiStem, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import {
  checkFontSignature,
  extractSfntExtras,
  FONT_EXTS,
  MAX_PIXELS,
  openParsedFont,
  parseColor,
  pretty,
} from "./common";

const PAIRS: Array<[string, string, string[], string[], string]> = [
  ["Playfair Display", "Source Sans 3", ["elegant", "classic"], ["blog", "portfolio", "news", "ecommerce"], "A high-contrast serif headline over a calm, neutral sans body."],
  ["Montserrat", "Merriweather", ["modern", "classic"], ["blog", "news", "business"], "A geometric sans headline with a sturdy serif for long reading."],
  ["Poppins", "Inter", ["modern", "friendly"], ["saas", "business", "app"], "Round geometric headings with the most legible UI body font."],
  ["Space Grotesk", "IBM Plex Sans", ["technical", "modern"], ["saas", "docs", "app"], "A quirky tech heading with an engineered body font."],
  ["DM Serif Display", "DM Sans", ["elegant", "modern"], ["portfolio", "ecommerce", "business"], "One family designer, two voices: a showy serif and a clean sans."],
  ["Raleway", "Open Sans", ["modern", "friendly"], ["business", "portfolio", "blog"], "A thin, stylish heading with the most widely used body font."],
  ["Oswald", "Roboto", ["bold", "modern"], ["news", "sport", "ecommerce"], "A tall, condensed headline for punchy titles with a neutral body."],
  ["Lora", "Roboto", ["classic", "friendly"], ["blog", "news"], "A warm calligraphic serif with a neutral sans for captions."],
  ["Abril Fatface", "Poppins", ["bold", "playful"], ["portfolio", "ecommerce", "event"], "A heavy fashion headline with a friendly geometric body."],
  ["Fraunces", "Work Sans", ["playful", "elegant"], ["blog", "portfolio", "ecommerce"], "A soft, wonky serif with a plain, readable sans."],
  ["Nunito", "Nunito", ["friendly", "playful"], ["kids", "app", "education"], "One rounded family at different weights: simple and gentle."],
  ["Baloo 2", "Nunito", ["playful", "friendly"], ["kids", "education", "event"], "A chunky, cheerful heading with a rounded body for children."],
  ["Libre Baskerville", "Source Sans 3", ["classic", "elegant"], ["news", "education", "business"], "A traditional book serif with a modern sans."],
  ["Cormorant Garamond", "Montserrat", ["elegant", "classic"], ["ecommerce", "event", "portfolio"], "A delicate display serif for luxury with a clear sans body."],
  ["Bebas Neue", "Lato", ["bold", "modern"], ["sport", "event", "ecommerce"], "All-caps impact headings with a warm, rounded body."],
  ["Archivo", "Archivo", ["modern", "bold"], ["business", "news", "saas"], "A grotesque family with width variants, good for dense layouts."],
  ["Manrope", "Inter", ["modern", "technical"], ["saas", "app", "docs"], "Two clean UI sans fonts with subtle differences. Ideal for dashboards."],
  ["IBM Plex Serif", "IBM Plex Sans", ["technical", "classic"], ["docs", "education", "business"], "A matched serif and sans from one superfamily."],
  ["JetBrains Mono", "Inter", ["technical"], ["docs", "saas", "app"], "A code font for headings or snippets with a neutral body."],
  ["Josefin Sans", "Lato", ["elegant", "friendly"], ["portfolio", "ecommerce", "blog"], "A vintage geometric heading with a friendly body."],
  ["Roboto Slab", "Roboto", ["bold", "friendly"], ["news", "blog", "education"], "A sturdy slab serif with its sans sibling."],
  ["Rubik", "Karla", ["playful", "modern"], ["app", "kids", "saas"], "Soft-cornered headings with an easy grotesque body."],
  ["Noto Serif Khmer", "Noto Sans Khmer", ["classic", "elegant"], ["news", "blog", "education"], "Khmer serif headings with a Khmer sans body from one family."],
  ["Poppins", "Noto Sans Khmer", ["modern", "friendly"], ["business", "app", "saas"], "Latin and Khmer on one page: Poppins for English, Noto Sans Khmer for Khmer text."],
  ["Koulen", "Kantumruy Pro", ["bold", "modern"], ["news", "event", "ecommerce"], "A strong Khmer display headline over a modern Khmer sans body."],
  ["Inter", "Battambang", ["modern", "classic"], ["business", "education", "docs"], "A UI sans for English with a classic Khmer text face."],
  ["Moul", "Hanuman", ["classic", "elegant"], ["event", "news", "education"], "A traditional Khmer title face with a readable Khmer serif body."],
];

const KIND_LABEL: Record<string, string> = {
  ttf: "TrueType (.ttf)",
  otf: "OpenType (.otf)",
  woff: "WOFF (.woff)",
};
const WEIGHT_NAMES: Record<number, string> = {
  100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium",
  600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black",
};
const WIDTH_NAMES: Record<number, string> = {
  1: "UltraCondensed", 2: "ExtraCondensed", 3: "Condensed", 4: "SemiCondensed",
  5: "Normal", 6: "SemiExpanded", 7: "Expanded", 8: "ExtraExpanded", 9: "UltraExpanded",
};

const BLOCKS: Array<[string, number, number, number?]> = [
  ["Basic Latin", 0x0000, 0x007f, 95],
  ["Latin-1 Supplement", 0x0080, 0x00ff, 96],
  ["Latin Extended-A", 0x0100, 0x017f, 128],
  ["Latin Extended-B", 0x0180, 0x024f, 208],
  ["IPA Extensions", 0x0250, 0x02af, 96],
  ["Spacing Modifier Letters", 0x02b0, 0x02ff, 80],
  ["Combining Diacritical Marks", 0x0300, 0x036f, 112],
  ["Greek and Coptic", 0x0370, 0x03ff, 135],
  ["Cyrillic", 0x0400, 0x04ff, 256],
  ["Armenian", 0x0530, 0x058f, 91],
  ["Hebrew", 0x0590, 0x05ff, 88],
  ["Arabic", 0x0600, 0x06ff, 256],
  ["Devanagari", 0x0900, 0x097f, 128],
  ["Bengali", 0x0980, 0x09ff, 96],
  ["Tamil", 0x0b80, 0x0bff, 72],
  ["Thai", 0x0e00, 0x0e7f, 87],
  ["Lao", 0x0e80, 0x0eff, 83],
  ["Myanmar", 0x1000, 0x109f, 160],
  ["Georgian", 0x10a0, 0x10ff, 88],
  ["Hangul Jamo", 0x1100, 0x11ff, 256],
  ["Khmer", 0x1780, 0x17ff, 114],
  ["Khmer Symbols", 0x19e0, 0x19ff, 32],
  ["Latin Extended Additional", 0x1e00, 0x1eff, 256],
  ["Greek Extended", 0x1f00, 0x1fff, 233],
  ["General Punctuation", 0x2000, 0x206f, 111],
  ["Superscripts and Subscripts", 0x2070, 0x209f, 42],
  ["Currency Symbols", 0x20a0, 0x20cf, 34],
  ["Letterlike Symbols", 0x2100, 0x214f, 80],
  ["Number Forms", 0x2150, 0x218f, 60],
  ["Arrows", 0x2190, 0x21ff, 112],
  ["Mathematical Operators", 0x2200, 0x22ff, 256],
  ["Box Drawing", 0x2500, 0x257f, 128],
  ["Geometric Shapes", 0x25a0, 0x25ff, 96],
  ["Miscellaneous Symbols", 0x2600, 0x26ff, 256],
  ["Dingbats", 0x2700, 0x27bf, 192],
  ["CJK Symbols and Punctuation", 0x3000, 0x303f, 64],
  ["Hiragana", 0x3040, 0x309f, 93],
  ["Katakana", 0x30a0, 0x30ff, 96],
  ["CJK Unified Ideographs", 0x4e00, 0x9fff, 20992],
  ["Hangul Syllables", 0xac00, 0xd7af, 11172],
  ["Alphabetic Presentation Forms", 0xfb00, 0xfb4f, 58],
  ["Arabic Presentation Forms-B", 0xfe70, 0xfeff, 141],
  ["Halfwidth and Fullwidth Forms", 0xff00, 0xffef, 225],
  ["Emoticons (emoji)", 0x1f600, 0x1f64f, 80],
];

function embeddingText(fs: number): string {
  const base = fs & 0x0002
    ? "Restricted: the font must not be embedded"
    : fs & 0x0004
      ? "Preview and print: it may be embedded for viewing and printing only"
      : fs & 0x0008
        ? "Editable: it may be embedded and the document may be edited"
        : "Installable: it may be embedded and installed";
  const extra: string[] = [];
  if (fs & 0x0100) extra.push("subsetting is not allowed");
  if (fs & 0x0200) extra.push("only bitmap embedding is allowed");
  return extra.length ? `${base} (${extra.join("; ")})` : base;
}

function rnd4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function bytesToB64(data: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < data.length; i += 0x8000) {
    bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

/** Rasterizes simple polygon contours from an opentype Path onto an RGBA image. */
function rasterizePath(
  img: { width: number; height: number; rgba: Uint8Array },
  path: { commands: Array<{ type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }> },
  fg: [number, number, number],
): void {
  const polys: Array<Array<[number, number]>> = [];
  let cur: Array<[number, number]> = [];
  let cx = 0, cy = 0;
  for (const cmd of path.commands) {
    if (cmd.type === "M") {
      if (cur.length > 2) polys.push(cur);
      cx = cmd.x ?? 0; cy = cmd.y ?? 0;
      cur = [[cx, cy]];
    } else if (cmd.type === "L") {
      cx = cmd.x ?? 0; cy = cmd.y ?? 0;
      cur.push([cx, cy]);
    } else if (cmd.type === "Q") {
      const x1 = cmd.x1 ?? 0, y1 = cmd.y1 ?? 0, x2 = cmd.x ?? 0, y2 = cmd.y ?? 0;
      for (let t = 1; t <= 4; t++) {
        const s = t / 4, u = 1 - s;
        cur.push([u * u * cx + 2 * u * s * x1 + s * s * x2, u * u * cy + 2 * u * s * y1 + s * s * y2]);
      }
      cx = x2; cy = y2;
    } else if (cmd.type === "C") {
      const x1 = cmd.x1 ?? 0, y1 = cmd.y1 ?? 0, x2 = cmd.x2 ?? 0, y2 = cmd.y2 ?? 0, x3 = cmd.x ?? 0, y3 = cmd.y ?? 0;
      for (let t = 1; t <= 6; t++) {
        const s = t / 6, u = 1 - s;
        cur.push([u * u * u * cx + 3 * u * u * s * x1 + 3 * u * s * s * x2 + s * s * s * x3, u * u * u * cy + 3 * u * u * s * y1 + 3 * u * s * s * y2 + s * s * s * y3]);
      }
      cx = x3; cy = y3;
    } else if (cmd.type === "Z") {
      if (cur.length > 2) polys.push(cur);
      cur = [];
    }
  }
  if (cur.length > 2) polys.push(cur);
  if (!polys.length) return;
  let minY = img.height, maxY = 0;
  for (const poly of polys) for (const [, py] of poly) {
    minY = Math.min(minY, Math.floor(py));
    maxY = Math.max(maxY, Math.ceil(py));
  }
  minY = Math.max(0, minY);
  maxY = Math.min(img.height - 1, maxY);
  for (let y = minY; y <= maxY; y++) {
    const sy = y + 0.5;
    const xs: number[] = [];
    for (const poly of polys) {
      for (let i = 0; i < poly.length; i++) {
        const [x0, y0] = poly[i];
        const [x1, y1] = poly[(i + 1) % poly.length];
        if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) {
          xs.push(x0 + ((sy - y0) / (y1 - y0)) * (x1 - x0));
        }
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xStart = Math.max(0, Math.round(xs[k]));
      const xEnd = Math.min(img.width - 1, Math.round(xs[k + 1]));
      for (let x = xStart; x <= xEnd; x++) {
        const i = (y * img.width + x) * 4;
        img.rgba[i] = fg[0];
        img.rgba[i + 1] = fg[1];
        img.rgba[i + 2] = fg[2];
        img.rgba[i + 3] = 255;
      }
    }
  }
}

function rangeList(spec: string): number[] {
  const cps: number[] = [];
  for (const tok of spec.trim().split(/[,\s]+/).filter(Boolean)) {
    const m = /^(?:[Uu]\+)?([0-9A-Fa-f]{1,6})(?:-(?:[Uu]\+)?([0-9A-Fa-f]{1,6}))?$/.exec(tok);
    if (!m) throw xErr("INVALID_RANGE", `'${tok.slice(0, 20)}' is not a Unicode range. Write U+0020-007E or U+1780-17FF.`);
    const a = parseInt(m[1], 16);
    const b = m[2] ? parseInt(m[2], 16) : a;
    if (b < a || b > 0x10ffff || b - a > 0x20000) throw xErr("INVALID_RANGE", `The range '${tok.slice(0, 20)}' is not valid or is too large.`);
    for (let c = a; c <= b; c++) cps.push(c);
  }
  return cps;
}

export const FONT_FILE_HANDLERS: Record<
  string,
  (p: Record<string, any>, files: File[]) => Promise<Record<string, unknown> | FileOut | TextOut>
> = {
  "font-pairing-recommender": async (p) => {
    const mood = String(p.mood ?? "any");
    const use = String(p.use_case ?? "any");
    const khmer = String(p.language ?? "any");
    const n = Math.floor(Number(p.count ?? 5));
    const hw = String(p.heading_weight ?? "700");
    const bw = String(p.body_weight ?? "400");
    const scored: Array<{ score: number; h: string; b: string; note: string; k: boolean }> = [];
    for (const [h, b, moods, uses, note] of PAIRS) {
      const hasK = h.includes("Khmer") || b.includes("Khmer") || ["Koulen", "Moul"].includes(h) || ["Battambang", "Hanuman", "Kantumruy Pro"].includes(b);
      if (khmer === "khmer" && !hasK) continue;
      if (khmer === "latin" && hasK) continue;
      const score = (mood === "any" || moods.includes(mood) ? 2 : 0) + (use === "any" || uses.includes(use) ? 2 : 0);
      if (mood !== "any" && !moods.includes(mood) && use !== "any" && !uses.includes(use)) continue;
      scored.push({ score, h, b, note, k: hasK });
    }
    if (!scored.length) throw xErr("INVALID_SELECTION", "No pairing matches those choices. Try 'any' for the mood or the use case.");
    scored.sort((a, b) => b.score - a.score || (a.h < b.h ? -1 : a.h > b.h ? 1 : a.b < b.b ? -1 : a.b > b.b ? 1 : 0));
    const picks = scored.slice(0, n);
    const rows = picks.map((r, i) => ({
      rank: i + 1,
      heading: r.h,
      body: r.b,
      match: r.score >= 4 ? "Best match" : r.score >= 2 ? "Good match" : "Possible",
      khmer: r.k ? "Yes" : "No",
      why: r.note,
    }));
    const { h, b } = picks[0];
    const fams = [`family=${h.replace(/ /g, "+")}:wght@${hw}`, ...(b === h ? [] : [`family=${b.replace(/ /g, "+")}:wght@${bw}`])]
      .sort((a, z) => a.toLowerCase().localeCompare(z.toLowerCase()));
    const url = `https://fonts.googleapis.com/css2?${fams.join("&")}&display=swap`;
    return {
      answer: `${h} + ${b}`,
      headingFont: h,
      bodyFont: b,
      matches: rows.length,
      mood,
      useCase: use,
      pairings: rows,
      css: `h1, h2, h3 {\n  font-family: "${h}", Georgia, serif;\n  font-weight: ${hw};\n  line-height: 1.2;\n}\nbody {\n  font-family: "${b}", system-ui, sans-serif;\n  font-weight: ${bw};\n  line-height: 1.6;\n}`,
      htmlHead: `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="${url}" rel="stylesheet">`,
      rules: "Pair fonts that contrast (serif with sans, display with plain) but share proportions. Use at most two families and vary size and weight for the rest.",
      note: "Pairings are a curated list of Google Fonts families. Nothing was loaded from the network: the link is only text to paste into your page.",
    };
  },

  "font-specimen-waterfall-generator": async (p, files) => {
    const up = await needInputs(files, 1, 1, [...FONT_EXTS, ".woff2", ".ttc", ".eot", ".otc"], "font file");
    const parsed = openParsedFont(up[0].name, up[0].bytes);
    const ex = extractSfntExtras(parsed, up[0].bytes.length);
    const sample = String(p.text || "The quick brown fox jumps over the lazy dog").trim().replace(/\s+/g, " ").slice(0, 120) || "The quick brown fox jumps over the lazy dog";
    const toks = String(p.sizes ?? "12, 14, 16, 18, 24, 32, 48, 64").trim().split(/[,\s]+/).filter(Boolean);
    const sizes: number[] = [];
    for (const tok of toks) {
      if (!/^\d{1,3}(?:\.\d)?$/.test(tok)) throw xErr("INVALID_NUMBER", `'${tok.slice(0, 12)}' is not a font size. Write sizes in pixels, like 12, 16, 24.`);
      const v = Number(tok);
      if (v < 6 || v > 200) throw xErr("INVALID_RANGE", "Each size must be between 6 and 200 px.");
      sizes.push(v);
    }
    if (!sizes.length) throw xErr("EMPTY_LIST", "Please enter at least one size.");
    if (sizes.length > 14) throw xErr("INVALID_RANGE", "Please use at most 14 sizes.");
    const uniqSizes = Array.from(new Set(sizes)).sort((a, b) => a - b);
    const fg = parseColor(p.text_color || "#111111", "text color");
    const bg = parseColor(p.background || "#FFFFFF", "background color");
    const showLabels = Boolean(p.show_labels ?? true);
    const width = Math.floor(Number(p.width ?? 1200));
    const pad = 24;
    const total = pad * 2 + uniqSizes.reduce((acc, s) => acc + Math.round(s * 1.2) + (showLabels ? 18 : 0) + 22, 0);
    if (width * total > MAX_PIXELS) throw xErr("INVALID_RANGE", "That picture would be too large.");
    const img = makeRgbaImage(width, total, [Math.round(bg.r), Math.round(bg.g), Math.round(bg.b), 255]);
    let y = pad;
    const fgArr: [number, number, number] = [Math.round(fg.r), Math.round(fg.g), Math.round(fg.b)];
    for (const s of uniqSizes) {
      if (showLabels) y += 18;
      const gp = parsed.font.getPath(sample, pad, y + s, s);
      rasterizePath(img, gp as unknown as { commands: Array<{ type: string }> }, fgArr);
      y += Math.round(s * 1.2) + 22;
    }
    const enc = await encodeImage(img, "png");
    const missing = Array.from(new Set(Array.from(sample).filter((c) => c !== " " && !parsed.cmap.has(c.codePointAt(0)!)))).sort();
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: "image/png" }), `${asciiStem(up[0].name, "font")}-specimen.png`, {
      widthPx: width,
      heightPx: total,
      family: ex.family,
      sizes: uniqSizes.map((s) => pretty(s)).join(", "),
      missingCharacters: missing.length ? missing.join(" ") : "none",
    });
  },

  "font-glyph-sheet-generator": async (p, files) => {
    const up = await needInputs(files, 1, 1, [...FONT_EXTS, ".woff2", ".ttc", ".eot", ".otc"], "font file");
    const parsed = openParsedFont(up[0].name, up[0].bytes);
    const ex = extractSfntExtras(parsed, up[0].bytes.length);
    const spec = String(p.range ?? "").trim();
    const rawCps = spec
      ? rangeList(spec).filter((c) => parsed.cmap.has(c))
      : Array.from(parsed.cmap.keys()).sort((a, b) => a - b);
    const cps = rawCps.filter((c) => c >= 0x20 && !(c >= 0x7f && c <= 0x9f) && !(c >= 0xd800 && c <= 0xdfff));
    const limit = Math.floor(Number(p.max_glyphs ?? 240));
    const start = Math.floor(Number(p.start_at ?? 1));
    if (!cps.length) throw xErr("INVALID_SELECTION", "This font has no characters in that range. Leave the range empty to show everything.");
    if (start > cps.length) throw xErr("INVALID_RANGE", `This font has only ${cps.length.toLocaleString("en-US")} glyphs in that range, so the sheet cannot start at ${start.toLocaleString("en-US")}.`);
    const page = cps.slice(start - 1, start - 1 + limit);
    const cols = Math.floor(Number(p.columns ?? 12));
    const cell = Math.floor(Number(p.cell_size ?? 72));
    const labels = Boolean(p.show_codes ?? true);
    const fg = parseColor(p.text_color || "#111111", "text color");
    const bg = parseColor(p.background || "#FFFFFF", "background color");
    const rowsN = Math.ceil(page.length / cols);
    const labelH = labels ? 14 : 0;
    const w = cols * cell + 2, h = rowsN * (cell + labelH) + 2;
    if (w * h > MAX_PIXELS || w > 3400) throw xErr("INVALID_RANGE", "That sheet would be too large. Use fewer columns, a smaller cell size or fewer glyphs.");
    const img = makeRgbaImage(w, h, [Math.round(bg.r), Math.round(bg.g), Math.round(bg.b), 255]);
    const lineCol: [number, number, number, number] = [Math.round(bg.r * 0.85 + 30), Math.round(bg.g * 0.85 + 30), Math.round(bg.b * 0.85 + 30), 255];
    const fgArr: [number, number, number] = [Math.round(fg.r), Math.round(fg.g), Math.round(fg.b)];
    page.forEach((cp, i) => {
      const cx = (i % cols) * cell, cy = Math.floor(i / cols) * (cell + labelH);
      strokeRect(img, cx, cy, cell, cell + labelH, lineCol);
      const glyph = parsed.font.charToGlyph(String.fromCodePoint(cp));
      const gp = glyph.getPath(cx + cell * 0.25, cy + cell * 0.68, cell * 0.5);
      rasterizePath(img, gp as unknown as { commands: Array<{ type: string }> }, fgArr);
    });
    const enc = await encodeImage(img, "png");
    const hex4 = (n: number) => `U+${n.toString(16).toUpperCase().padStart(4, "0")}`;
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: "image/png" }), `${asciiStem(up[0].name, "font")}-glyphs.png`, {
      widthPx: w,
      heightPx: h,
      family: ex.family,
      glyphsOnSheet: page.length,
      glyphsInRange: cps.length,
      firstCode: hex4(page[0]),
      lastCode: hex4(page[page.length - 1]),
    });
  },

  "font-metadata-license-inspector": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [...FONT_EXTS, ".woff2", ".ttc", ".eot", ".otc"], "font file");
    const parsed = openParsedFont(up[0].name, up[0].bytes);
    const ex = extractSfntExtras(parsed, up[0].bytes.length);
    const lic = parsed.names.get(13);
    const licUrl = parsed.names.get(14);
    const scripts = Array.from(new Set([...ex.gsub.scripts, ...ex.gpos.scripts])).sort();
    const feats = Array.from(new Set([...ex.gsub.features, ...ex.gpos.features])).sort();
    const tables = [...parsed.tables].sort((a, b) => (a.tag < b.tag ? -1 : 1)).map((t) => ({ table: t.tag, bytes: t.length }));
    const isItalic = Boolean((ex.fsSelection & 1) || (ex.macStyle & 2));
    const isBold = Boolean((ex.fsSelection & 32) || (ex.macStyle & 1));
    const fullTitle = `${ex.family} ${ex.style}`.trim();
    const dataOut: Record<string, unknown> = {
      answer: `${fullTitle} - ${KIND_LABEL[parsed.kind]}, ${parsed.font.numGlyphs.toLocaleString("en-US")} glyphs`,
      file: ex.asciiName(up[0].name),
      format: KIND_LABEL[parsed.kind],
      fileSize: ex.fileSize,
      outlines: ex.outlineKind,
      glyphs: parsed.font.numGlyphs,
      variableFont: ex.axes.length ? "Yes" : "No",
      family: ex.family,
      style: ex.style,
      fullName: parsed.names.get(4) ?? "",
      postScriptName: parsed.names.get(6) ?? "",
      version: parsed.names.get(5) ?? "",
      uniqueId: parsed.names.get(3) ?? "",
      copyright: parsed.names.get(0) ?? "",
      trademark: parsed.names.get(7) ?? "",
      manufacturer: parsed.names.get(8) ?? "",
      designer: parsed.names.get(9) ?? "",
      description: parsed.names.get(10) ?? "",
      vendorUrl: parsed.names.get(11) ?? "",
      designerUrl: parsed.names.get(12) ?? "",
      license: lic || "No license text is stored in this font.",
      licenseUrl: licUrl || "No license URL is stored in this font.",
      embeddingPermission: ex.weightClass !== null ? embeddingText(ex.fsType) : "Unknown (no OS/2 table)",
      embeddingFlags: `fsType = ${ex.fsType}`,
      weightClass: ex.weightClass ? `${ex.weightClass} (${WEIGHT_NAMES[ex.weightClass] ?? "custom"})` : "Unknown",
      widthClass: ex.widthClass ? `${ex.widthClass} (${WIDTH_NAMES[ex.widthClass] ?? "custom"})` : "Unknown",
      italic: isItalic ? "Yes" : "No",
      bold: isBold ? "Yes" : "No",
      monospaced: ex.isFixedPitch ? "Yes" : "No",
      italicAngle: ex.italicAngle,
      unitsPerEm: ex.unitsPerEm,
      created: ex.created,
      modified: ex.modified,
      vendorId: ex.achVendID,
      scripts: scripts.join(", ") || "none listed",
      layoutFeatures: feats.join(", ") || "none",
      licenseNote: "The license text and embedding flags come from the font itself. They are a guide, not legal advice: read the real license before you use a font on a website, in an app or in print.",
      axesTable: ex.axes.length ? ex.axes : null,
      tablesTable: tables,
    };
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dataOut)) if (v !== null && v !== undefined && v !== "") cleaned[k] = v;
    return cleaned;
  },

  "font-metrics-baseline-analyzer": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [...FONT_EXTS, ".woff2", ".ttc", ".eot", ".otc"], "font file");
    const parsed = openParsedFont(up[0].name, up[0].bytes);
    const ex = extractSfntExtras(parsed, up[0].bytes.length);
    const upm = ex.unitsPerEm || 1000;
    const asc = ex.ascender, desc = ex.descender, gap = ex.lineGap;
    const useTypo = Boolean(ex.fsSelection & 128);
    let cap: number | null = ex.sCapHeight || null;
    let xh: number | null = ex.sxHeight || null;
    let capSrc = "OS/2 table", xhSrc = "OS/2 table";
    if (!cap) {
      capSrc = "measured from the glyph H";
      if (parsed.cmap.has(72)) cap = Math.round(parsed.font.charToGlyph("H").getBoundingBox().y2) || null;
    }
    if (!xh) {
      xhSrc = "measured from the glyph x";
      if (parsed.cmap.has(120)) xh = Math.round(parsed.font.charToGlyph("x").getBoundingBox().y2) || null;
    }
    const em = (v: number | null | undefined) => (v === null || v === undefined ? null : rnd4(v / upm));
    const rows: Array<[string, number | string, string]> = [
      ["unitsPerEm", upm, "Size of the design grid"],
      ["hhea ascender", asc, "Used by macOS, iOS and Linux browsers"],
      ["hhea descender", desc, ""],
      ["hhea lineGap", gap, "Extra space between lines"],
    ];
    if (ex.sTypoAscender !== undefined) {
      rows.push(
        ["typo ascender", ex.sTypoAscender, "Used by Windows when USE_TYPO_METRICS is on"],
        ["typo descender", ex.sTypoDescender ?? 0, ""],
        ["typo lineGap", ex.sTypoLineGap ?? 0, ""],
      );
    }
    if (ex.usWinAscent !== undefined) {
      rows.push(
        ["win ascent", ex.usWinAscent, "Used by Windows browsers (clips glyphs beyond it)"],
        ["win descent", ex.usWinDescent ?? 0, ""],
      );
    }
    if (cap) rows.push(["capHeight", cap, `Height of capitals (${capSrc})`]);
    if (xh) rows.push(["xHeight", xh, `Height of lowercase x (${xhSrc})`]);
    rows.push(["bounding box", `${ex.xMin}, ${ex.yMin} to ${ex.xMax}, ${ex.yMax}`, "Smallest box that holds every glyph"]);
    const table = rows.map(([metric, units, meaning]) => ({
      metric,
      units,
      inEm: typeof units === "number" ? em(units) : "",
      meaning,
    }));
    const lineNormal = (asc - desc + gap) / upm;
    const warnings: Array<Record<string, string>> = [];
    if (ex.sTypoAscender !== undefined && (ex.sTypoAscender !== asc || ex.sTypoDescender !== desc || ex.sTypoLineGap !== gap)) {
      warnings.push({ warning: "hhea and typo metrics differ", detail: "Windows and macOS may space lines differently. Check the font on both." });
    }
    if (ex.usWinAscent !== undefined && (ex.usWinAscent < Math.max(asc, 0) || (ex.usWinDescent ?? 0) < Math.abs(Math.min(desc, 0)))) {
      warnings.push({ warning: "Windows metrics are smaller than hhea", detail: "Tall letters or marks (for example Khmer vowels) can be clipped on Windows." });
    }
    const overrides = `@font-face {\n  font-family: "${ex.family} Fallback";\n  src: local("Arial");\n  ascent-override: ${pretty((asc / upm) * 100, 2)}%;\n  descent-override: ${pretty((Math.abs(desc) / upm) * 100, 2)}%;\n  line-gap-override: ${pretty((gap / upm) * 100, 2)}%;\n}`;
    return {
      answer: `${upm} units per em, ascender ${asc}, descender ${desc}, line height normal ${lineNormal.toFixed(3)}`,
      family: ex.family,
      format: KIND_LABEL[parsed.kind],
      unitsPerEm: upm,
      ascender: asc,
      descender: desc,
      lineGap: gap,
      lineHeightNormal: rnd4(lineNormal),
      capHeight: cap,
      xHeight: xh,
      capHeightEm: em(cap),
      xHeightEm: em(xh),
      useTypoMetrics: useTypo ? "Yes" : "No",
      underlinePosition: ex.underlinePosition,
      underlineThickness: ex.underlineThickness,
      italicAngle: ex.italicAngle,
      formula: "CSS line-height: normal = (ascender - descender + lineGap) / unitsPerEm, from the hhea table. Em ratios divide a value by unitsPerEm.",
      metricsTable: table,
      ...(warnings.length ? { warningsTable: warnings } : {}),
      fallbackOverrideCss: overrides,
      note: "The override descriptors above make a fallback font take the same space as this font, which reduces layout shift while the web font loads.",
    };
  },

  "font-glyph-unicode-coverage-checker": async (p, files) => {
    const up = await needInputs(files, 1, 1, [...FONT_EXTS, ".woff2", ".ttc", ".eot", ".otc"], "font file");
    const parsed = openParsedFont(up[0].name, up[0].bytes);
    const ex = extractSfntExtras(parsed, up[0].bytes.length);
    const sample = String(p.text ?? "");
    if (sample.length > 5000) throw xErr("INVALID_RANGE", "Please enter at most 5,000 characters to check.");
    const showBlocks = Boolean(p.show_blocks ?? true);
    const uniq = Array.from(new Set(Array.from(sample).filter((c) => !"\r\n\t".includes(c)).map((c) => c.codePointAt(0)!))).sort((a, b) => a - b);
    const missing = uniq.filter((c) => !parsed.cmap.has(c));
    const rows: Array<Record<string, unknown>> = [];
    const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");
    if (showBlocks) {
      for (const [bname, lo, hi, assignedCnt] of BLOCKS) {
        let have = 0;
        for (const cp of parsed.cmap.keys()) {
          if (cp >= lo && cp <= hi && !(cp < 0x20 || (cp >= 0x7f && cp <= 0x9f))) have++;
        }
        if (have) {
          const total = assignedCnt ?? (hi - lo + 1);
          rows.push({ block: bname, range: `U+${hex4(lo)}-${hex4(hi)}`, supported: have, characters: total, coverage: `${((have / total) * 100).toFixed(1)}%` });
        }
      }
    }
    const hasAll = (lo: number, hi: number) => {
      for (let c = lo; c <= hi; c++) if (!parsed.cmap.has(c)) return false;
      return true;
    };
    const hasAny = (lo: number, hi: number) => {
      for (let c = lo; c <= hi; c++) if (parsed.cmap.has(c)) return true;
      return false;
    };
    const latinFull = hasAll(0x41, 0x5a) && hasAll(0x61, 0x7a) && hasAll(0x30, 0x39);
    let khmerCm = 0;
    for (const cp of parsed.cmap.keys()) if (cp >= 0x1780 && cp <= 0x17ff) khmerCm++;
    const checks = [
      { script: "Latin (A-Z, a-z, digits)", result: latinFull ? "Full" : "Incomplete" },
      { script: "Khmer", result: khmerCm >= 114 ? "Full" : khmerCm ? `${khmerCm} of 114` : "None" },
      { script: "Cyrillic", result: hasAll(0x0410, 0x044f) ? "Full" : hasAny(0x0400, 0x04ff) ? "Partial" : "None" },
      { script: "Greek", result: hasAll(0x0391, 0x03c9) ? "Full" : hasAny(0x0370, 0x03ff) ? "Partial" : "None" },
      { script: "Thai", result: hasAll(0x0e01, 0x0e3a) ? "Full" : hasAny(0x0e00, 0x0e7f) ? "Partial" : "None" },
      { script: "CJK ideographs", result: Array.from({ length: 128 }, (_, i) => parsed.cmap.has(0x4e00 + i)).filter(Boolean).length > 64 ? "Yes" : hasAny(0x4e00, 0x9fff) ? "Partial" : "No" },
    ];
    const gscripts = ex.gsub.scripts;
    const out: Record<string, unknown> = {
      answer: uniq.length
        ? `${uniq.length - missing.length} of ${uniq.length} characters supported`
        : `${parsed.cmap.size.toLocaleString("en-US")} characters mapped to ${parsed.font.numGlyphs.toLocaleString("en-US")} glyphs`,
      family: ex.family,
      glyphs: parsed.font.numGlyphs,
      mappedCharacters: parsed.cmap.size,
      scriptTags: gscripts.join(", ") || "none",
      scriptChecks: checks,
    };
    if (khmerCm) {
      out.khmerShaping = gscripts.includes("khmr") || gscripts.includes("khm2")
        ? "Khmer layout tables found (khmr / khm2)"
        : "No Khmer layout script found: Khmer vowels and subscripts may not form correctly";
    }
    if (uniq.length) {
      out.checkedCharacters = uniq.length;
      out.supportedCharacters = uniq.length - missing.length;
      out.missingCount = missing.length;
      out.textCoverage = `${(((uniq.length - missing.length) / uniq.length) * 100).toFixed(1)}%`;
      if (missing.length) {
        out.missingCharacters = missing.map((c) => String.fromCodePoint(c)).join(" ");
        out.missingTable = missing.slice(0, 100).map((c) => {
          const ch = c >= 32 ? String.fromCodePoint(c) : "";
          const DIGS = ["ZERO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE"];
          const uName = c >= 0x41 && c <= 0x5a ? `LATIN CAPITAL LETTER ${ch}`
            : c >= 0x61 && c <= 0x7a ? `LATIN SMALL LETTER ${ch.toUpperCase()}`
            : c >= 0x30 && c <= 0x39 ? `DIGIT ${DIGS[c - 0x30]}`
            : c === 0x20 ? "SPACE" : "unnamed";
          return { character: ch, code: `U+${hex4(c)}`, name: uName };
        });
      }
    }
    if (rows.length) out.blockTable = rows;
    return out;
  },

  "font-base64-data-uri-encoder": async (p, files) => {
    const up = await needInputs(files, 1, 1, [...FONT_EXTS, ".woff2", ".ttc", ".eot", ".otc"], "font file");
    const data = up[0].bytes;
    const kind = checkFontSignature(up[0].name, data);
    if (data.length > 3 * 1024 * 1024) {
      throw xErr("FILE_TOO_LARGE", "Fonts over 3 MB make very large CSS. Subset the font first (Font Subsetter) or link it as a file instead.");
    }
    const parsed = openParsedFont(up[0].name, data);
    const ex = extractSfntExtras(parsed, data.length);
    const family = String(p.family ?? "").trim() || ex.family || "My Font";
    if (/[\x00-\x1f\x7f"'`;{}<>\\()]/.test(family) || family.length > 80) {
      throw xErr("INVALID_FONT_NAME", "The font family can use letters, numbers, spaces and dashes only: no quotes, brackets or semicolons.");
    }
    const weight = Math.floor(Number(p.weight ?? 400));
    const style = String(p.style ?? "normal");
    const display = String(p.display ?? "swap");
    const [mime, fmt] = ({ ttf: ["font/ttf", "truetype"], otf: ["font/otf", "opentype"], woff: ["font/woff", "woff"] } as const)[kind];
    const b64 = bytesToB64(data);
    const css = `@font-face {\n  font-family: "${family}";\n  font-style: ${style};\n  font-weight: ${weight};\n  font-display: ${display};\n  src: url("data:${mime};base64,${b64}") format("${fmt}");\n}\n`;
    const inc = Math.round(((css.length / data.length) - 1) * 1000) / 10;
    return new TextOut(css, `${asciiStem(up[0].name, "font")}-base64.css`, "text/css", {
      fontBytes: data.length,
      cssBytes: css.length,
      sizeIncrease: `${inc}%`,
      family,
      note: "Base64 makes the font about 33% bigger and it cannot be cached on its own. Use it for small fonts (icons, one heading) or single-file emails and demos; use a normal file for the rest.",
    });
  },
};
