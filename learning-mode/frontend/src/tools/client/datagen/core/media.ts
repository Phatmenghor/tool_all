/* Real file builders for the media tools: a tiny raster with a 5x7 label font, PNG/JPEG/GIF/WebP(VP8L)/SVG images, WAV audio, MJPEG-AVI video, PDF, DOCX, ZIP. Nothing here is a placeholder: every function returns a valid file. */
import { encodePng } from "../../shared/png";
import type { Rng } from "./rng";

export type Rgb = [number, number, number];
export const hexRgb = (h: string): Rgb => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  if (!m) return [128, 128, 128];
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
export const rgbHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export const PALETTES: Rgb[] = [
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#0d9488",
  "#0891b2",
  "#475569",
].map(hexRgb);
export const luminance = ([r, g, b]: Rgb) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
export const textOn = (bg: Rgb): Rgb => (luminance(bg) > 0.6 ? [17, 24, 39] : [255, 255, 255]);

// 5x7 glyphs, one hex byte per row (bit 4 = leftmost pixel)
const GLYPHS: Record<string, string> = {
  "0": "0E11131519110E",
  "1": "040C040404040E",
  "2": "0E11010204081F",
  "3": "1F02040201110E",
  "4": "02060A121F0202",
  "5": "1F101E0101110E",
  "6": "0608101E11110E",
  "7": "1F010204080808",
  "8": "0E11110E11110E",
  "9": "0E11110F01020C",
  A: "0E11111F111111",
  B: "1E11111E11111E",
  C: "0E11101010110E",
  D: "1C12111111121C",
  E: "1F10101E10101F",
  F: "1F10101E101010",
  G: "0E11101711110F",
  H: "1111111F111111",
  I: "0E04040404040E",
  J: "0702020202120C",
  K: "11121418141211",
  L: "1010101010101F",
  M: "111B1515111111",
  N: "11111915131111",
  O: "0E11111111110E",
  P: "1E11111E101010",
  Q: "0E11111115120D",
  R: "1E11111E141211",
  S: "0F10100E01011E",
  T: "1F040404040404",
  U: "1111111111110E",
  V: "11111111110A04",
  W: "1111111515150A",
  X: "11110A040A1111",
  Y: "11110A04040404",
  Z: "1F01020408101F",
  "-": "0000001F000000",
  ".": "00000000000C0C",
  ":": "000C0C000C0C00",
  "/": "01020408102000",
  "+": "0004041F040400",
  x: "0000110A040A11",
};
const GLYPH_ROWS = (c: string): number[] => {
  const g = GLYPHS[c] ?? GLYPHS[c.toUpperCase()];
  if (!g || g.length < 14) return [0, 0, 0, 0, 0, 0, 0];
  return Array.from({ length: 7 }, (_, i) => parseInt(g.slice(i * 2, i * 2 + 2), 16));
};

export class Raster {
  readonly data: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
    bg: Rgb = [255, 255, 255],
  ) {
    this.data = new Uint8Array(w * h * 4);
    this.fill(bg);
  }
  fill([r, g, b]: Rgb) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = 255;
    }
  }
  px(x: number, y: number, [r, g, b]: Rgb) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (y * this.w + x) * 4;
    this.data[o] = r;
    this.data[o + 1] = g;
    this.data[o + 2] = b;
    this.data[o + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, c: Rgb) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  circle(cx: number, cy: number, r: number, c: Rgb) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) this.px(cx + x, cy + y, c);
  }
  gradient(a: Rgb, b: Rgb, vertical = false) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const t = vertical ? y / Math.max(1, this.h - 1) : x / Math.max(1, this.w - 1);
        this.px(x, y, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round) as Rgb);
      }
  }
  /** Draws Latin letters, digits and a few symbols, centred; other characters are skipped. */
  label(s: string, color: Rgb, maxScale = 12) {
    const chars = [...s].filter((c) => c === " " || GLYPHS[c] || GLYPHS[c.toUpperCase()]);
    if (!chars.length) return;
    const scale = Math.max(1, Math.min(maxScale, Math.floor((this.w * 0.8) / (chars.length * 6)), Math.floor((this.h * 0.5) / 7)));
    const tw = chars.length * 6 * scale - scale;
    let x0 = Math.round((this.w - tw) / 2);
    const y0 = Math.round((this.h - 7 * scale) / 2);
    for (const ch of chars) {
      GLYPH_ROWS(ch).forEach((row, ry) => {
        for (let rx = 0; rx < 5; rx++) if (row & (1 << (4 - rx))) this.rect(x0 + rx * scale, y0 + ry * scale, scale, scale, color);
      });
      x0 += 6 * scale;
    }
  }
}

export type Pattern = "solid" | "gradient" | "checker" | "stripes" | "circles" | "noise" | "blocks";
export const PATTERNS: readonly Pattern[] = ["solid", "gradient", "checker", "stripes", "circles", "noise", "blocks"];

export function paint(r: Raster, pattern: Pattern, a: Rgb, b: Rgb, rng: Rng) {
  switch (pattern) {
    case "gradient":
      r.gradient(a, b, false);
      break;
    case "checker": {
      const s = Math.max(4, Math.round(Math.min(r.w, r.h) / 8));
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) r.px(x, y, (Math.floor(x / s) + Math.floor(y / s)) % 2 ? a : b);
      break;
    }
    case "stripes": {
      const s = Math.max(4, Math.round(r.w / 12));
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) r.px(x, y, Math.floor((x + y) / s) % 2 ? a : b);
      break;
    }
    case "circles":
      r.fill(a);
      for (let i = 0; i < 12; i++)
        r.circle(rng.int(0, r.w), rng.int(0, r.h), rng.int(Math.max(2, r.w / 20), Math.max(4, r.w / 5)), i % 2 ? b : [255, 255, 255]);
      break;
    case "noise":
      for (let y = 0; y < r.h; y++)
        for (let x = 0; x < r.w; x++) {
          const t = rng.next();
          r.px(x, y, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round) as Rgb);
        }
      break;
    case "blocks": {
      const s = Math.max(4, Math.round(Math.min(r.w, r.h) / 10));
      for (let y = 0; y < r.h; y += s)
        for (let x = 0; x < r.w; x += s) {
          const t = rng.next();
          r.rect(x, y, s, s, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round) as Rgb);
        }
      break;
    }
    default:
      r.fill(a);
  }
}

// ---- encoders
export const pngBytes = (r: Raster): Uint8Array => encodePng(r.w, r.h, r.data);
export async function jpegBytes(r: Raster, quality = 85): Promise<Uint8Array> {
  const jmod = (await import("jpeg-js")) as unknown as { default?: unknown; encode?: unknown };
  const jpeg = (jmod.encode ? jmod : jmod.default) as unknown as {
    encode: (i: { data: Uint8Array; width: number; height: number }, q: number) => { data: Uint8Array };
  };
  return jpeg.encode({ data: r.data, width: r.w, height: r.h }, quality).data;
}
export async function gifBytes(frames: Raster[], delayMs = 200): Promise<Uint8Array> {
  const gmod = (await import("gifenc")) as unknown as { GIFEncoder?: unknown; default?: unknown };
  const { GIFEncoder, quantize, applyPalette } = (gmod.GIFEncoder ? gmod : gmod.default) as typeof import("gifenc");
  const enc = GIFEncoder();
  for (const f of frames) {
    const pal = quantize(f.data, 256, { format: "rgb565" });
    enc.writeFrame(applyPalette(f.data, pal, "rgb565"), f.w, f.h, { palette: pal, delay: delayMs, repeat: 0 });
  }
  enc.finish();
  return enc.bytes();
}

/** Lossless WebP (VP8L). Works for images that use at most two distinct values per channel (any two-colour picture). */
export function webpBytes(r: Raster): Uint8Array {
  const vals: Set<number>[] = [new Set(), new Set(), new Set(), new Set()]; // r g b a
  for (let i = 0; i < r.data.length; i += 4) for (let c = 0; c < 4; c++) vals[c].add(r.data[i + c]);
  if (vals.some((s) => s.size > 2)) throw new Error("webp: more than two distinct values in a channel");
  const bits: number[] = [];
  const put = (v: number, n: number) => {
    for (let i = 0; i < n; i++) bits.push((v >> i) & 1);
  };
  put(0x2f, 8);
  put(r.w - 1, 14);
  put(r.h - 1, 14);
  put(0, 1);
  put(0, 3);
  put(0, 1); // no transform
  put(0, 1); // no colour cache
  put(0, 1); // single prefix group
  const codes: (number[] | null)[] = [];
  const writeCode = (symbols: number[]) => {
    const s = [...symbols].sort((a, b) => a - b);
    put(1, 1); // simple code
    put(s.length - 1, 1);
    put(1, 1); // first symbol uses 8 bits
    put(s[0], 8);
    if (s.length === 2) put(s[1], 8);
    codes.push(s);
  };
  const order = [1, 0, 2, 3]; // green, red, blue, alpha
  for (const c of order) writeCode([...vals[c]]);
  put(1, 1);
  put(0, 1);
  put(0, 1);
  put(0, 1); // distance code: one symbol (0), zero bits per use
  for (let i = 0; i < r.data.length; i += 4)
    order.forEach((c, k) => {
      const s = codes[k]!;
      if (s.length === 2) put(r.data[i + c] === s[1] ? 1 : 0, 1);
    });
  const payload = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => {
    if (b) payload[i >> 3] |= 1 << (i & 7);
  });
  const padded = payload.length % 2 ? payload.length + 1 : payload.length;
  const out = new Uint8Array(20 + padded);
  const dv = new DataView(out.buffer);
  out.set([0x52, 0x49, 0x46, 0x46]);
  dv.setUint32(4, 12 + padded, true);
  out.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c], 8);
  dv.setUint32(16, payload.length, true);
  out.set(payload, 20);
  return out;
}

// ---- audio
export function wavBytes(samples: Float32Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2);
  const dv = new DataView(out.buffer);
  const tag = (o: number, s: string) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  dv.setUint32(4, 36 + samples.length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  tag(36, "data");
  dv.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => dv.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true));
  return out;
}
export function tone(freqs: number[], secondsPerNote: number, rate: number, volume = 0.4): Float32Array {
  const n = Math.round(secondsPerNote * rate);
  const out = new Float32Array(n * freqs.length);
  freqs.forEach((f, k) => {
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / (rate * 0.01), (n - i) / (rate * 0.02));
      out[k * n + i] = f > 0 ? Math.sin((2 * Math.PI * f * i) / rate) * volume * env : 0;
    }
  });
  return out;
}

// ---- video: MJPEG in an AVI container (plays in VLC, ffmpeg; no browser codec needed)
export async function aviMjpegBytes(frames: Raster[], fps: number): Promise<Uint8Array> {
  const jpgs = await Promise.all(frames.map((f) => jpegBytes(f, 80)));
  const w = frames[0].w,
    h = frames[0].h;
  const u32 = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  const u16 = (v: number) => [v & 255, (v >> 8) & 255];
  const fcc = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const chunk = (id: string, data: number[] | Uint8Array) => {
    const d = [...data];
    if (d.length % 2) d.push(0);
    return [...fcc(id), ...u32(data.length), ...d];
  };
  const list = (type: string, body: number[]) => [...fcc("LIST"), ...u32(body.length + 4), ...fcc(type), ...body];
  const maxFrame = Math.max(...jpgs.map((j) => j.length));
  const avih = [
    ...u32(Math.round(1e6 / fps)),
    ...u32(maxFrame * fps),
    ...u32(0),
    ...u32(0x10),
    ...u32(frames.length),
    ...u32(0),
    ...u32(1),
    ...u32(maxFrame),
    ...u32(w),
    ...u32(h),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...u32(0),
  ];
  const strh = [
    ...fcc("vids"),
    ...fcc("MJPG"),
    ...u32(0),
    ...u16(0),
    ...u16(0),
    ...u32(0),
    ...u32(1),
    ...u32(fps),
    ...u32(0),
    ...u32(frames.length),
    ...u32(maxFrame),
    ...u32(0xffffffff),
    ...u32(0),
    ...u16(0),
    ...u16(0),
    ...u16(w),
    ...u16(h),
  ];
  const strf = [
    ...u32(40),
    ...u32(w),
    ...u32(h),
    ...u16(1),
    ...u16(24),
    ...fcc("MJPG"),
    ...u32(w * h * 3),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...u32(0),
  ];
  const hdrl = list("hdrl", [...chunk("avih", avih), ...list("strl", [...chunk("strh", strh), ...chunk("strf", strf)])]);
  const moviBody: number[] = [];
  const idx: number[] = [];
  let off = 4;
  for (const j of jpgs) {
    const c = chunk("00dc", j);
    idx.push(...fcc("00dc"), ...u32(0x10), ...u32(off), ...u32(j.length));
    moviBody.push(...c);
    off += c.length;
  }
  const movi = list("movi", moviBody);
  const body = [...fcc("AVI "), ...hdrl, ...movi, ...chunk("idx1", idx)];
  return new Uint8Array([...fcc("RIFF"), ...u32(body.length), ...body]);
}

// ---- documents
const pdfSafe = (s: string) => s.replace(/[^\x20-\x7e\u00a1-\u00ff]/g, "?");
export async function pdfBytes(title: string, pages: string[][]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("@cantoo/pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(title));
  doc.setProducer("Learning Mode Data Generators");
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  pages.forEach((lines, pi) => {
    const page = doc.addPage([595, 842]);
    page.drawText(pdfSafe(title), { x: 50, y: 790, size: 20, font: bold, color: rgb(0.1, 0.2, 0.5) });
    lines.forEach((l, i) => page.drawText(pdfSafe(l).slice(0, 95), { x: 50, y: 755 - i * 16, size: 11, font }));
    page.drawText(`Page ${pi + 1} of ${pages.length}`, { x: 50, y: 30, size: 9, font });
  });
  return doc.save({ useObjectStreams: false });
}

const xml = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function docxBytes(title: string, paragraphs: string[], table?: string[][]): Promise<Uint8Array> {
  const JSZip = (await import("jszip")).default;
  const z = new JSZip();
  const p = (t: string, style = "") =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${xml(t)}</w:t></w:r></w:p>`;
  const tbl = table
    ? `<w:tbl><w:tblPr><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:color="888888"/>`).join("")}</w:tblBorders></w:tblPr>${table.map((r) => `<w:tr>${r.map((c) => `<w:tc><w:p><w:r><w:t xml:space="preserve">${xml(c)}</w:t></w:r></w:p></w:tc>`).join("")}</w:tr>`).join("")}</w:tbl><w:p/>`
    : "";
  z.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  z.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  z.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  z.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Khmer OS"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style></w:styles>`,
  );
  z.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${p(title, "Title")}${paragraphs.map((t) => p(t)).join("")}${tbl}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`,
  );
  return z.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export async function zipBytes(files: Record<string, string | Uint8Array>): Promise<Uint8Array> {
  const JSZip = (await import("jszip")).default;
  const z = new JSZip();
  for (const [name, data] of Object.entries(files)) z.file(name, data, { date: new Date(0) });
  return z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** Wraps bytes for download. */
export const blobOf = (b: Uint8Array, mime: string): Blob => new Blob([b as BlobPart], { type: mime });
