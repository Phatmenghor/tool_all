/* Shared helpers & SFNT/WOFF parser for font-typography-tools (port of font_common.py). */
import * as opentype from "opentype.js";
import pako from "pako";
import { humanSize } from "../archive/common";
import { asciiName } from "../shared/tabular";
import { xErr } from "../shared/xkit";

export const MAX_PIXELS = 4_000_000;
export const MAX_GLYPHS = 70_000;
export const FONT_EXTS = [".ttf", ".otf", ".woff"];

export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseColor(raw: unknown, label = "color"): RgbColor {
  const s = String(raw ?? "").trim();
  const h = s.startsWith("#") ? s.slice(1) : s;
  if (/^[0-9a-fA-F]{3}$/.test(h)) {
    return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 };
  }
  if (/^[0-9a-fA-F]{4}$/.test(h)) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
      a: parseInt(h[3] + h[3], 16) / 255,
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(h)) {
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  if (/^[0-9a-fA-F]{8}$/.test(h)) {
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: parseInt(h.slice(6, 8), 16) / 255,
    };
  }
  const m = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(s);
  if (m) {
    return {
      r: Math.max(0, Math.min(255, Number(m[1]))),
      g: Math.max(0, Math.min(255, Number(m[2]))),
      b: Math.max(0, Math.min(255, Number(m[3]))),
      a: m[4] !== undefined ? Math.max(0, Math.min(1, Number(m[4]))) : 1,
    };
  }
  throw xErr("INVALID_COLOR", `'${s.slice(0, 30)}' is not a valid ${label}. Use #RRGGBB or #RRGGBBAA.`);
}

export function hexOf(c: RgbColor): string {
  const h2 = (v: number) => Math.round(v).toString(16).toUpperCase().padStart(2, "0");
  return `#${h2(c.r)}${h2(c.g)}${h2(c.b)}`;
}

function srgbLin(c255: number): number {
  const v = c255 / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function luminance(c: RgbColor): number {
  return 0.2126 * srgbLin(c.r) + 0.7152 * srgbLin(c.g) + 0.0722 * srgbLin(c.b);
}

export function contrastRatio(a: RgbColor, b: RgbColor): number {
  const la = luminance(a), lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function pretty(n: number, digits = 4): string {
  let s = n.toFixed(digits);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s === "" || s === "-0" ? "0" : s;
}

export function linesIn(raw: unknown, label: string, minN = 1, maxN = 100): string[] {
  const lines = String(raw ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < minN) throw xErr("EMPTY_LIST", `Please enter at least ${minN} ${label}${minN === 1 ? "" : "s"}.`);
  if (lines.length > maxN) throw xErr("INVALID_RANGE", `Please enter at most ${maxN} ${label}s.`);
  return lines;
}

export function familyName(raw: unknown, label = "font family", def = ""): string {
  const s = String(raw ?? def).trim();
  if (!s) throw xErr("INVALID_FONT_NAME", `Please enter a ${label}.`);
  if (/[\x00-\x1f\x7f"'`;{}<>\\()]/.test(s) || s.length > 80) {
    throw xErr("INVALID_FONT_NAME", `The ${label} can use letters, numbers, spaces and dashes only: no quotes, brackets, semicolons or slashes.`);
  }
  return s;
}

// ----------------------------------------------------------------------------- SFNT & WOFF parser
const SIG_MAP: Record<string, "ttf" | "otf" | "woff" | "woff2" | "ttc"> = {
  "\x00\x01\x00\x00": "ttf",
  true: "ttf",
  OTTO: "otf",
  wOFF: "woff",
  wOF2: "woff2",
  ttcf: "ttc",
};

export function checkFontSignature(name: string, data: Uint8Array): "ttf" | "otf" | "woff" {
  const ext = (/\.[^.]+$/.exec(name || "")?.[0] ?? "").toLowerCase();
  const head4 = new TextDecoder("latin1").decode(data.subarray(0, 4));
  const kind = SIG_MAP[head4];
  if (ext === ".woff2" || kind === "woff2") {
    throw xErr("UNSUPPORTED_TYPE", "WOFF2 fonts are not supported here (they need the Brotli library). Convert the font to WOFF or TTF first, or upload the TTF or OTF file.");
  }
  if (ext === ".ttc" || ext === ".otc" || kind === "ttc") {
    throw xErr("UNSUPPORTED_TYPE", "Font collections (.ttc / .otc) are not supported. Upload a single .ttf, .otf or .woff file.");
  }
  if (!FONT_EXTS.includes(ext)) {
    throw xErr("UNSUPPORTED_TYPE", `Unsupported file type '${ext || "unknown"}'. Upload a .ttf, .otf or .woff font.`);
  }
  if (!kind) {
    throw xErr("INVALID_FONT", "This file does not look like a TrueType, OpenType or WOFF font (its first bytes are wrong), so it was not opened.");
  }
  return kind;
}

function u16be(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}
function u32be(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function i16be(b: Uint8Array, o: number): number {
  const v = u16be(b, o);
  return v & 0x8000 ? v - 0x10000 : v;
}
function fixed16(b: Uint8Array, o: number): number {
  const raw = (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
  return raw / 65536;
}
function writeU16be(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 8) & 0xff;
  b[o + 1] = v & 0xff;
}
function writeU32be(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 24) & 0xff;
  b[o + 1] = (v >>> 16) & 0xff;
  b[o + 2] = (v >>> 8) & 0xff;
  b[o + 3] = v & 0xff;
}

export function unwrapWoffToSfnt(data: Uint8Array): Uint8Array {
  if (new TextDecoder("latin1").decode(data.subarray(0, 4)) !== "wOFF") return data;
  if (data.length < 44) throw xErr("INVALID_FONT", "This WOFF font is too small.");
  const flavor = u32be(data, 4);
  const numTables = u16be(data, 12);
  if (data.length < 44 + numTables * 20) throw xErr("INVALID_FONT", "This WOFF font is damaged.");

  const tables: Array<{ tagBytes: Uint8Array; raw: Uint8Array; origChecksum: number }> = [];
  for (let i = 0; i < numTables; i++) {
    const rec = 44 + i * 20;
    const tagBytes = data.subarray(rec, rec + 4);
    const offset = u32be(data, rec + 4);
    const compLen = u32be(data, rec + 8);
    const origLen = u32be(data, rec + 12);
    const origChecksum = u32be(data, rec + 16);
    if (offset + compLen > data.length) throw xErr("INVALID_FONT", "This WOFF font table goes out of bounds.");
    const chunk = data.subarray(offset, offset + compLen);
    const raw = compLen < origLen ? pako.inflate(chunk) : chunk;
    if (raw.length !== origLen) throw xErr("INVALID_FONT", "This WOFF table size does not match its header.");
    tables.push({ tagBytes, raw, origChecksum });
  }
  const hdrLen = 12 + numTables * 16;
  let total = hdrLen;
  for (const t of tables) total += Math.ceil(t.raw.length / 4) * 4;
  const out = new Uint8Array(total);
  writeU32be(out, 0, flavor);
  writeU16be(out, 4, numTables);
  let maxPow2 = 1, entrySel = 0;
  while (maxPow2 * 2 <= numTables) { maxPow2 *= 2; entrySel++; }
  const searchRange = maxPow2 * 16;
  writeU16be(out, 6, searchRange);
  writeU16be(out, 8, entrySel);
  writeU16be(out, 10, numTables * 16 - searchRange);
  let pos = hdrLen;
  tables.forEach((t, i) => {
    const rec = 12 + i * 16;
    out.set(t.tagBytes, rec);
    writeU32be(out, rec + 4, t.origChecksum);
    writeU32be(out, rec + 8, pos);
    writeU32be(out, rec + 12, t.raw.length);
    out.set(t.raw, pos);
    pos += Math.ceil(t.raw.length / 4) * 4;
  });
  return out;
}

export interface ParsedSfnt {
  kind: "ttf" | "otf" | "woff";
  sfnt: Uint8Array;
  font: opentype.Font;
  tables: Array<{ tag: string; offset: number; length: number }>;
  cmap: Map<number, number>;
  names: Map<number, string>;
}

function readSfntTables(sfnt: Uint8Array): Array<{ tag: string; offset: number; length: number }> {
  const num = u16be(sfnt, 4);
  const td = new TextDecoder("latin1");
  const out: Array<{ tag: string; offset: number; length: number }> = [];
  for (let i = 0; i < num; i++) {
    const o = 12 + i * 16;
    if (o + 16 > sfnt.length) break;
    out.push({ tag: td.decode(sfnt.subarray(o, o + 4)), offset: u32be(sfnt, o + 8), length: u32be(sfnt, o + 12) });
  }
  return out;
}

function readFeatureScriptTags(sfnt: Uint8Array, table: { offset: number; length: number } | undefined): {
  features: string[];
  scripts: string[];
} {
  if (!table || table.length < 10) return { features: [], scripts: [] };
  const base = table.offset;
  const scriptOff = u16be(sfnt, base + 4);
  const featOff = u16be(sfnt, base + 6);
  const td = new TextDecoder("latin1");
  const scripts = new Set<string>();
  const features = new Set<string>();
  if (scriptOff && base + scriptOff + 2 <= sfnt.length) {
    const cnt = u16be(sfnt, base + scriptOff);
    for (let i = 0; i < cnt; i++) {
      const p = base + scriptOff + 2 + i * 6;
      if (p + 4 <= sfnt.length) scripts.add(td.decode(sfnt.subarray(p, p + 4)));
    }
  }
  if (featOff && base + featOff + 2 <= sfnt.length) {
    const cnt = u16be(sfnt, base + featOff);
    for (let i = 0; i < cnt; i++) {
      const p = base + featOff + 2 + i * 6;
      if (p + 4 <= sfnt.length) features.add(td.decode(sfnt.subarray(p, p + 4)));
    }
  }
  return { features: Array.from(features).sort(), scripts: Array.from(scripts).sort() };
}

function macDateToIso(sfnt: Uint8Array, off: number): string | null {
  if (off + 8 > sfnt.length) return null;
  const hi = u32be(sfnt, off);
  const lo = u32be(sfnt, off + 4);
  const secs = hi * 4294967296 + lo;
  // fontTools regards very low head timestamps (< macEpoch 2082844800) as Unix seconds directly
  const unixMs = (secs < 2082844800 ? secs : secs - 2082844800) * 1000;
  if (!Number.isFinite(unixMs)) return null;
  const d = new Date(unixMs);
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, " ");
  return `${DAYS[d.getUTCDay()]} ${MONS[d.getUTCMonth()]} ${day} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} ${d.getUTCFullYear()}`;
}

function readSfntNames(sfnt: Uint8Array, table: { offset: number; length: number } | undefined): Map<number, string> {
  const out = new Map<number, string>();
  if (!table || table.length < 6) return out;
  const b = table.offset;
  const count = u16be(sfnt, b + 2);
  const strOff = b + u16be(sfnt, b + 4);
  const rank = (p: number, e: number, l: number) =>
    p === 3 && e === 1 && l === 0x409 ? 0 : p === 1 && e === 0 && l === 0 ? 1 : p === 3 && e === 1 ? 2 : 3;
  const bestRank = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const r = b + 6 + i * 12;
    if (r + 12 > sfnt.length) break;
    const plat = u16be(sfnt, r), enc = u16be(sfnt, r + 2), lang = u16be(sfnt, r + 4);
    const id = u16be(sfnt, r + 6), len = u16be(sfnt, r + 8), off = u16be(sfnt, r + 10);
    if (strOff + off + len > sfnt.length) continue;
    const rk = rank(plat, enc, lang);
    if (bestRank.has(id) && bestRank.get(id)! <= rk) continue;
    const raw = sfnt.subarray(strOff + off, strOff + off + len);
    let txt = "";
    if (plat === 3 || plat === 0) {
      for (let j = 0; j + 1 < raw.length; j += 2) txt += String.fromCharCode((raw[j] << 8) | raw[j + 1]);
    } else {
      txt = new TextDecoder("latin1").decode(raw);
    }
    txt = txt.replace(/[\x00-\x1f\x7f]/g, "").trim();
    if (txt) {
      out.set(id, txt);
      bestRank.set(id, rk);
    }
  }
  return out;
}

export function openParsedFont(name: string, data: Uint8Array): ParsedSfnt {
  const kind = checkFontSignature(name, data);
  const sfnt = unwrapWoffToSfnt(data);
  const tables = readSfntTables(sfnt);
  const tags = new Set(tables.map((t) => t.tag));
  if (!tags.has("head") || !tags.has("maxp")) {
    throw xErr("INVALID_FONT", "This font is missing its required 'head' or 'maxp' table, so it cannot be used.");
  }
  let font: opentype.Font;
  try {
    font = opentype.parse(sfnt.slice().buffer);
  } catch {
    throw xErr("INVALID_FONT", "This font file is damaged or incomplete and could not be read.");
  }
  if (font.numGlyphs > MAX_GLYPHS) {
    throw xErr("INVALID_FONT", `This font has more than ${MAX_GLYPHS.toLocaleString("en-US")} glyphs, which is beyond the safe limit.`);
  }
  const cmap = new Map<number, number>();
  const glyphMap = (font.tables.cmap as { glyphIndexMap?: Record<string, number> })?.glyphIndexMap ?? {};
  for (const [k, v] of Object.entries(glyphMap)) {
    const cp = Number(k);
    if (Number.isInteger(cp) && cp >= 0) cmap.set(cp, v);
  }
  const byTag = new Map(tables.map((t) => [t.tag, t]));
  const names = readSfntNames(sfnt, byTag.get("name"));
  return { kind, sfnt, font, tables, cmap, names };
}

export function extractSfntExtras(parsed: ParsedSfnt, origLen: number) {
  const { sfnt, font, tables, names } = parsed;
  const byTag = new Map(tables.map((t) => [t.tag, t]));
  const headTbl = byTag.get("head");
  const hheaTbl = byTag.get("hhea");
  const os2Tbl = byTag.get("OS/2");
  const postTbl = byTag.get("post");
  const fvarTbl = byTag.get("fvar");
  const gsub = readFeatureScriptTags(sfnt, byTag.get("GSUB"));
  const gpos = readFeatureScriptTags(sfnt, byTag.get("GPOS"));
  const outlineKind = byTag.has("CFF ") || byTag.has("CFF2")
    ? "CFF (PostScript outlines)"
    : byTag.has("glyf")
      ? "TrueType (glyf outlines)"
      : "no outlines";

  const os2Raw = os2Tbl ? sfnt.subarray(os2Tbl.offset, os2Tbl.offset + os2Tbl.length) : null;
  const os2 = font.tables.os2 as Record<string, unknown> | undefined;
  const head = font.tables.head as Record<string, unknown> | undefined;
  const hhea = font.tables.hhea as Record<string, unknown> | undefined;
  const post = font.tables.post as Record<string, unknown> | undefined;

  const fsType = Number(os2?.fsType ?? (os2Raw && os2Raw.length >= 10 ? u16be(os2Raw, 8) : 0));
  const fsSelection = Number(os2?.fsSelection ?? 0);
  const weightClass = (os2?.usWeightClass as number | undefined) ?? null;
  const widthClass = (os2?.usWidthClass as number | undefined) ?? null;

  const axes: Array<Record<string, unknown>> = [];
  if (fvarTbl && fvarTbl.length >= 16) {
    const b = fvarTbl.offset;
    const axOff = u16be(sfnt, b + 4);
    const axCnt = u16be(sfnt, b + 8);
    const axSz = u16be(sfnt, b + 10);
    const td = new TextDecoder("latin1");
    for (let i = 0; i < axCnt; i++) {
      const p = b + axOff + i * axSz;
      if (p + 20 > sfnt.length) break;
      const tag = td.decode(sfnt.subarray(p, p + 4));
      axes.push({
        axis: tag,
        name: tag,
        min: fixed16(sfnt, p + 4),
        default: fixed16(sfnt, p + 8),
        max: fixed16(sfnt, p + 12),
      });
    }
  }

  return {
    outlineKind,
    fileSize: humanSize(origLen),
    fsType,
    fsSelection,
    weightClass,
    widthClass,
    created: headTbl ? macDateToIso(sfnt, headTbl.offset + 20) : null,
    modified: headTbl ? macDateToIso(sfnt, headTbl.offset + 28) : null,
    macStyle: headTbl && headTbl.length >= 46 ? u16be(sfnt, headTbl.offset + 44) : Number(head?.macStyle ?? 0),
    xMin: Number(head?.xMin ?? 0),
    yMin: Number(head?.yMin ?? 0),
    xMax: Number(head?.xMax ?? 0),
    yMax: Number(head?.yMax ?? 0),
    italicAngle: Number(post?.italicAngle ?? 0),
    isFixedPitch: Number(post?.isFixedPitch ?? 0),
    underlinePosition: Number(post?.underlinePosition ?? 0),
    underlineThickness: Number(post?.underlineThickness ?? 0),
    unitsPerEm: font.unitsPerEm || 1000,
    ascender: Number(hhea?.ascender ?? font.ascender ?? 0),
    descender: Number(hhea?.descender ?? font.descender ?? 0),
    lineGap: Number(hhea?.lineGap ?? (hheaTbl && hheaTbl.length >= 10 ? i16be(sfnt, hheaTbl.offset + 8) : 0)),
    sTypoAscender: os2?.sTypoAscender as number | undefined,
    sTypoDescender: os2?.sTypoDescender as number | undefined,
    sTypoLineGap: os2?.sTypoLineGap as number | undefined,
    usWinAscent: os2?.usWinAscent as number | undefined,
    usWinDescent: os2?.usWinDescent as number | undefined,
    sCapHeight: Number(os2?.sCapHeight ?? 0),
    sxHeight: Number(os2?.sxHeight ?? 0),
    achVendID: String(os2?.achVendID ?? "").trim() || null,
    gsub,
    gpos,
    axes,
    family: names.get(16) || names.get(1) || "Font",
    style: names.get(17) || names.get(2) || "",
    asciiName: asciiName,
  };
}
