/* Palette encoders and decoders: JSON, CSV, Excel, CSS, SCSS, LESS, SVG, PNG, PDF, Tailwind, JS, TS,
 * W3C Design Tokens, Adobe Swatch Exchange (ASE binary big-endian), Adobe Color Table (ACO binary big-endian),
 * GIMP Palette (GPL) and Sketch Palette (JSON). */
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import { encodePng } from "../../shared/png";
import { parsePaletteText, type PaletteItem } from "./kit";
import { alphaOf, bad, clamp, formatColor, fromBytes, hexOf, parseColor, round, toBytes, toSrgb, tryParse, type Col } from "./space";

export const safeName = (s: string | undefined, i: number) => (s && s.trim() ? s.trim() : `Color ${i + 1}`);
const safeCssIdent = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "color";
const safeJsIdent = (s: string) =>
  s
    .replace(/[^a-zA-Z0-9_$]+/g, "_")
    .replace(/^[0-9]/, "_$&")
    .replace(/^_+|_+$/g, "") || "color";
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const csvCell = (s: string) => {
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

// ----------------------------------------------------------------------------------------------------------------- text formats

export function encodeJson(items: PaletteItem[]): string {
  return (
    JSON.stringify(
      items.map((it, i) => ({
        name: safeName(it.name, i),
        hex: hexOf(it.color, "map", alphaOf(it.color) < 1),
        rgb: formatColor(it.color, "rgb").text,
        hsl: formatColor(it.color, "hsl").text,
        oklch: formatColor(it.color, "oklch").text,
      })),
      null,
      2,
    ) + "\n"
  );
}

export function encodeCsv(items: PaletteItem[]): string {
  const header = "name,hex,rgb,hsl,oklch";
  const rows = items.map((it, i) =>
    [
      csvCell(safeName(it.name, i)),
      csvCell(hexOf(it.color, "map", alphaOf(it.color) < 1)),
      csvCell(formatColor(it.color, "rgb").text),
      csvCell(formatColor(it.color, "hsl").text),
      csvCell(formatColor(it.color, "oklch").text),
    ].join(","),
  );
  return [header, ...rows].join("\n") + "\n";
}

export function decodeCsv(text: string): PaletteItem[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const out: PaletteItem[] = [];
  let colorColumn = -1;
  let nameColumn = -1;
  for (let idx = 0; idx < lines.length; idx++) {
    const cols: string[] = [];
    let cur = "";
    let inQ = false;
    const line = lines[idx];
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') inQ = false;
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ",") {
        cols.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    cols.push(cur.trim());
    if (idx === 0) {
      colorColumn = cols.findIndex((column) => /^(hex|color)$/i.test(column));
      if (colorColumn >= 0) {
        nameColumn = cols.findIndex((column) => /^name$/i.test(column));
        continue;
      }
    }
    if (colorColumn >= 0) {
      const color = tryParse(cols[colorColumn] ?? "");
      const name = cols[nameColumn]?.replace(/^'/, "") || undefined;
      if (color) out.push({ color, name, source: hexOf(color) });
      continue;
    }
    let found: Col | undefined;
    let name: string | undefined;
    for (const c of cols) {
      const p = tryParse(c);
      if (p && !found) found = p;
      else if (!name && c) name = c.replace(/^'/, "");
    }
    if (found) out.push({ color: found, name, source: hexOf(found) });
  }
  return out;
}

export function encodeCss(items: PaletteItem[], prefix = "color"): string {
  const p = safeCssIdent(prefix);
  const lines = items.map((it, i) => `  --${p}-${safeCssIdent(safeName(it.name, i))}: ${hexOf(it.color, "map", alphaOf(it.color) < 1)};`);
  return `:root {\n${lines.join("\n")}\n}\n`;
}

export function encodeScss(items: PaletteItem[]): string {
  return (
    items.map((it, i) => `$${safeCssIdent(safeName(it.name, i))}: ${hexOf(it.color, "map", alphaOf(it.color) < 1)};`).join("\n") + "\n"
  );
}

export function encodeLess(items: PaletteItem[]): string {
  return (
    items.map((it, i) => `@${safeCssIdent(safeName(it.name, i))}: ${hexOf(it.color, "map", alphaOf(it.color) < 1)};`).join("\n") + "\n"
  );
}

export function encodeTailwind(items: PaletteItem[]): string {
  const obj = Object.fromEntries(items.map((it, i) => [safeCssIdent(safeName(it.name, i)), hexOf(it.color, "map", alphaOf(it.color) < 1)]));
  return `// tailwind.config.js\nexport default {\n  theme: {\n    extend: {\n      colors: ${JSON.stringify(obj, null, 8).replace(/\n/g, "\n      ")},\n    },\n  },\n};\n`;
}

export function encodeJs(items: PaletteItem[], ts = false): string {
  const lines = items.map(
    (it, i) => `  ${safeJsIdent(safeName(it.name, i))}: ${JSON.stringify(hexOf(it.color, "map", alphaOf(it.color) < 1))},`,
  );
  return ts
    ? `export const palette = {\n${lines.join("\n")}\n} as const;\nexport type PaletteKey = keyof typeof palette;\n`
    : `export const palette = {\n${lines.join("\n")}\n};\n`;
}

export function encodeDesignTokens(items: PaletteItem[]): string {
  const tokens: Record<string, { $value: string; $type: "color" }> = {};
  items.forEach((it, i) => {
    tokens[safeCssIdent(safeName(it.name, i))] = { $value: hexOf(it.color, "map", alphaOf(it.color) < 1), $type: "color" };
  });
  return JSON.stringify({ color: tokens }, null, 2) + "\n";
}

export function encodeSvg(items: PaletteItem[], swatchW = 120, swatchH = 120): string {
  const w = Math.max(1, items.length) * swatchW;
  const rects = items
    .map((it, i) => {
      const hex = hexOf(it.color, "map", alphaOf(it.color) < 1);
      const label = escapeXml(safeName(it.name, i));
      return `  <g transform="translate(${i * swatchW},0)"><rect width="${swatchW}" height="${swatchH}" fill="${hex}" /><text x="8" y="${swatchH - 10}" font-family="sans-serif" font-size="11" fill="#ffffff">${label}</text></g>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${swatchH}" viewBox="0 0 ${w} ${swatchH}">\n${rects}\n</svg>\n`;
}

export function decodeSvg(svg: string): PaletteItem[] {
  const out: PaletteItem[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const c = tryParse(raw);
    if (!c) return;
    const h = hexOf(c, "map", alphaOf(c) < 1);
    if (seen.has(h)) return;
    seen.add(h);
    out.push({ color: c, name: h, source: raw });
  };
  const noText = svg.replace(/<text\b[^>]*>[\s\S]*?<\/text>/gi, "");
  const re = /(?:fill|stroke)\s*=\s*["']([^"']+)["']|#[0-9a-fA-F]{3,8}\b/gi;
  for (const m of noText.matchAll(re)) add((m[1] ?? m[0]).trim());
  return out;
}

export function encodeGpl(items: PaletteItem[], paletteName = "Color Palette"): string {
  const lines = ["GIMP Palette", `Name: ${paletteName.replace(/[\r\n]/g, " ")}`, "Columns: 4", "#"];
  items.forEach((it, i) => {
    const b = toBytes(it.color);
    const pad = (n: number) => String(n).padStart(3, " ");
    lines.push(`${pad(b.r)} ${pad(b.g)} ${pad(b.b)}\t${safeName(it.name, i).replace(/[\r\n\t]/g, " ")}`);
  });
  return lines.join("\n") + "\n";
}

export function decodeGpl(text: string): PaletteItem[] {
  const lines = text.split(/\r?\n/);
  const out: PaletteItem[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || /^(GIMP Palette|Name:|Columns:)/i.test(line)) continue;
    const m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(.*))?$/.exec(line);
    if (!m) continue;
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (r > 255 || g > 255 || b > 255) continue;
    const col = fromBytes(r, g, b);
    out.push({ color: col, name: m[4]?.trim() || hexOf(col), source: line });
  }
  return out;
}

export function encodeSketch(items: PaletteItem[]): string {
  const colors = items.map((it) => {
    const s = toSrgb(it.color);
    return { red: round(s.r, 6), green: round(s.g, 6), blue: round(s.b, 6), alpha: round(s.a, 4) };
  });
  return JSON.stringify({ compatibleVersion: "2.0", pluginVersion: "2.2", colors }, null, 2) + "\n";
}

export function decodeSketch(text: string): PaletteItem[] {
  const parsed = JSON.parse(text) as { colors?: { red: number; green: number; blue: number; alpha?: number; name?: string }[] };
  if (!Array.isArray(parsed.colors)) throw bad("BAD_PALETTE", "Missing colors array in Sketch palette JSON.");
  return parsed.colors.map((c, i) => {
    const col: Col = { mode: "rgb", r: clamp(c.red), g: clamp(c.green), b: clamp(c.blue), alpha: clamp(c.alpha ?? 1) };
    return { color: col, name: c.name ?? `Color ${i + 1}`, source: hexOf(col) };
  });
}

// ----------------------------------------------------------------------------------------------------------------- binary formats: ASE & ACO

function utf16be(str: string, withNull: boolean): Uint8Array {
  const len = str.length + (withNull ? 1 : 0);
  const buf = new Uint8Array(len * 2);
  const dv = new DataView(buf.buffer);
  for (let i = 0; i < str.length; i++) dv.setUint16(i * 2, str.charCodeAt(i), false);
  if (withNull) dv.setUint16(str.length * 2, 0, false);
  return buf;
}

function readUtf16be(dv: DataView, offset: number, codeUnits: number): string {
  let s = "";
  for (let i = 0; i < codeUnits; i++) {
    const u = dv.getUint16(offset + i * 2, false);
    if (u !== 0) s += String.fromCharCode(u);
  }
  return s;
}

/** Adobe Swatch Exchange (ASE) v1.0 binary big-endian encoder (RGB float32 swatches). */
export function encodeAse(items: PaletteItem[]): Uint8Array {
  const blocks: Uint8Array[] = [];
  items.forEach((it, i) => {
    const name = safeName(it.name, i);
    const nameBytes = utf16be(name, true);
    const bodyLen = 2 + nameBytes.length + 4 + 12 + 2; // nameLen + utf16be + "RGB " + 3*float32 + type(2)
    const block = new Uint8Array(6 + bodyLen);
    const dv = new DataView(block.buffer);
    dv.setUint16(0, 0x0001, false); // color entry block
    dv.setUint32(2, bodyLen, false);
    dv.setUint16(6, name.length + 1, false);
    block.set(nameBytes, 8);
    let off = 8 + nameBytes.length;
    block[off++] = 0x52;
    block[off++] = 0x47;
    block[off++] = 0x42;
    block[off++] = 0x20; // "RGB "
    const s = toSrgb(it.color);
    dv.setFloat32(off, s.r, false);
    off += 4;
    dv.setFloat32(off, s.g, false);
    off += 4;
    dv.setFloat32(off, s.b, false);
    off += 4;
    dv.setUint16(off, 2, false); // normal color
    blocks.push(block);
  });
  const total = 12 + blocks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  out.set([0x41, 0x53, 0x45, 0x46], 0); // "ASEF"
  dv.setUint16(4, 1, false);
  dv.setUint16(6, 0, false);
  dv.setUint32(8, blocks.length, false);
  let off = 12;
  for (const b of blocks) {
    out.set(b, off);
    off += b.length;
  }
  return out;
}

/** Adobe Swatch Exchange (ASE) binary big-endian decoder (supports RGB, CMYK, LAB, GRAY). */
export function decodeAse(bytes: Uint8Array): PaletteItem[] {
  if (bytes.length < 12 || bytes[0] !== 0x41 || bytes[1] !== 0x53 || bytes[2] !== 0x45 || bytes[3] !== 0x46) {
    throw bad("BAD_PALETTE", "Not a valid Adobe Swatch Exchange (ASEF) file.");
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = dv.getUint32(8, false);
  if (count > 50_000) throw bad("BAD_PALETTE", "ASE block count exceeds safety limit.");
  let off = 12;
  const out: PaletteItem[] = [];
  for (let i = 0; i < count && off + 6 <= bytes.length; i++) {
    const type = dv.getUint16(off, false);
    const len = dv.getUint32(off + 2, false);
    off += 6;
    if (off + len > bytes.length) break;
    if (type === 0x0001 && len >= 20) {
      const nameUnits = dv.getUint16(off, false);
      const name = readUtf16be(dv, off + 2, nameUnits);
      const mOff = off + 2 + nameUnits * 2;
      if (mOff + 8 <= off + len) {
        const model = String.fromCharCode(bytes[mOff], bytes[mOff + 1], bytes[mOff + 2], bytes[mOff + 3]);
        const vOff = mOff + 4;
        let col: Col | null = null;
        if (model === "RGB " && vOff + 12 <= off + len) {
          col = {
            mode: "rgb",
            r: clamp(dv.getFloat32(vOff, false)),
            g: clamp(dv.getFloat32(vOff + 4, false)),
            b: clamp(dv.getFloat32(vOff + 8, false)),
          };
        } else if (model === "CMYK" && vOff + 16 <= off + len) {
          const [c, m, y, k] = [0, 4, 8, 12].map((d) => clamp(dv.getFloat32(vOff + d, false)));
          col = { mode: "rgb", r: (1 - c) * (1 - k), g: (1 - m) * (1 - k), b: (1 - y) * (1 - k) };
        } else if (model === "GRAY" && vOff + 4 <= off + len) {
          const g = clamp(dv.getFloat32(vOff, false));
          col = { mode: "rgb", r: g, g, b: g };
        } else if (model === "LAB " && vOff + 12 <= off + len) {
          col = { mode: "lab", l: dv.getFloat32(vOff, false) * 100, a: dv.getFloat32(vOff + 4, false), b: dv.getFloat32(vOff + 8, false) };
        }
        if (col) out.push({ color: col, name: name || hexOf(col), source: hexOf(col) });
      }
    }
    off += len;
  }
  return out;
}

/** Adobe Color Table (ACO) binary big-endian encoder (writes version 1 + version 2 with names). */
export function encodeAco(items: PaletteItem[]): Uint8Array {
  const parts: Uint8Array[] = [];
  // Version 1 header + entries
  const v1 = new Uint8Array(4 + items.length * 10);
  const dv1 = new DataView(v1.buffer);
  dv1.setUint16(0, 1, false);
  dv1.setUint16(2, items.length, false);
  items.forEach((it, i) => {
    const s = toSrgb(it.color);
    const o = 4 + i * 10;
    dv1.setUint16(o, 0, false); // RGB
    dv1.setUint16(o + 2, Math.round(s.r * 65535), false);
    dv1.setUint16(o + 4, Math.round(s.g * 65535), false);
    dv1.setUint16(o + 6, Math.round(s.b * 65535), false);
    dv1.setUint16(o + 8, 0, false);
  });
  parts.push(v1);
  // Version 2 header + entries with UTF-16BE names
  const v2Hdr = new Uint8Array(4);
  const dv2h = new DataView(v2Hdr.buffer);
  dv2h.setUint16(0, 2, false);
  dv2h.setUint16(2, items.length, false);
  parts.push(v2Hdr);
  items.forEach((it, i) => {
    const s = toSrgb(it.color);
    const name = safeName(it.name, i);
    const nameBytes = utf16be(name, true);
    const rec = new Uint8Array(10 + 4 + nameBytes.length);
    const dv = new DataView(rec.buffer);
    dv.setUint16(0, 0, false);
    dv.setUint16(2, Math.round(s.r * 65535), false);
    dv.setUint16(4, Math.round(s.g * 65535), false);
    dv.setUint16(6, Math.round(s.b * 65535), false);
    dv.setUint16(8, 0, false);
    dv.setUint32(10, name.length + 1, false);
    rec.set(nameBytes, 14);
    parts.push(rec);
  });
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** Adobe Color Table (ACO) binary big-endian decoder (prefers v2 names when present, falls back to v1). */
export function decodeAco(bytes: Uint8Array): PaletteItem[] {
  if (bytes.length < 4) throw bad("BAD_PALETTE", "ACO file is too short.");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const v1Ver = dv.getUint16(0, false);
  const count = dv.getUint16(2, false);
  if (v1Ver !== 1 && v1Ver !== 2) throw bad("BAD_PALETTE", "Unsupported ACO version.");
  const v1End = 4 + count * 10;
  if (v1Ver === 1 && v1End + 4 <= bytes.length && dv.getUint16(v1End, false) === 2) {
    // Parse v2 section
    const c2 = dv.getUint16(v1End + 2, false);
    let off = v1End + 4;
    const out: PaletteItem[] = [];
    for (let i = 0; i < c2 && off + 14 <= bytes.length; i++) {
      const space = dv.getUint16(off, false);
      const w = dv.getUint16(off + 2, false);
      const x = dv.getUint16(off + 4, false);
      const y = dv.getUint16(off + 6, false);
      const nameLen = dv.getUint32(off + 10, false);
      const name = readUtf16be(dv, off + 14, nameLen);
      off += 14 + nameLen * 2;
      if (space === 0) {
        const col: Col = { mode: "rgb", r: w / 65535, g: x / 65535, b: y / 65535 };
        out.push({ color: col, name: name || hexOf(col), source: hexOf(col) });
      }
    }
    if (out.length) return out;
  }
  const out: PaletteItem[] = [];
  for (let i = 0; i < count && 4 + (i + 1) * 10 <= bytes.length; i++) {
    const o = 4 + i * 10;
    const space = dv.getUint16(o, false);
    const w = dv.getUint16(o + 2, false);
    const x = dv.getUint16(o + 4, false);
    const y = dv.getUint16(o + 6, false);
    if (space === 0) {
      const col: Col = { mode: "rgb", r: w / 65535, g: x / 65535, b: y / 65535 };
      out.push({ color: col, name: `Color ${i + 1}`, source: hexOf(col) });
    }
  }
  return out;
}

// ----------------------------------------------------------------------------------------------------------------- PNG / Excel / PDF

export function encodePalettePng(items: PaletteItem[], swatchW = 80, swatchH = 80): Uint8Array {
  const cols = Math.max(1, items.length);
  const w = cols * swatchW;
  const h = swatchH;
  const rgba = new Uint8Array(w * h * 4);
  items.forEach((it, idx) => {
    const b = toBytes(it.color);
    const a = Math.round(b.a * 255);
    for (let y = 0; y < h; y++) {
      for (let x = idx * swatchW; x < (idx + 1) * swatchW; x++) {
        const p = (y * w + x) * 4;
        rgba[p] = b.r;
        rgba[p + 1] = b.g;
        rgba[p + 2] = b.b;
        rgba[p + 3] = a;
      }
    }
  });
  return encodePng(w, h, rgba);
}

export async function encodePaletteExcel(items: PaletteItem[]): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Palette");
  ws.addRow(["Name", "HEX", "RGB", "HSL", "OKLCH"]);
  items.forEach((it, i) => {
    const hex = hexOf(it.color, "map", alphaOf(it.color) < 1);
    const row = ws.addRow([
      safeName(it.name, i),
      hex,
      formatColor(it.color, "rgb").text,
      formatColor(it.color, "hsl").text,
      formatColor(it.color, "oklch").text,
    ]);
    row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${hexOf(it.color).slice(1).toUpperCase()}` } };
  });
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

export function encodePalettePdf(items: PaletteItem[], title = "Color Palette"): Uint8Array {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFontSize(16);
  doc.text(title, 40, 48);
  let y = 76;
  items.forEach((it, i) => {
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    const b = toBytes(it.color);
    doc.setFillColor(b.r, b.g, b.b);
    doc.rect(40, y, 36, 22, "F");
    doc.setFontSize(10);
    doc.setTextColor(20, 20, 20);
    doc.text(`${safeName(it.name, i)}  ${hexOf(it.color)}  ${formatColor(it.color, "rgb").text}`, 88, y + 15);
    y += 30;
  });
  return new Uint8Array(doc.output("arraybuffer"));
}

export function decodePaletteByFormat(format: string, textOrBytes: string | Uint8Array): PaletteItem[] {
  if (format === "ase") return decodeAse(typeof textOrBytes === "string" ? base64ToBytes(textOrBytes) : textOrBytes);
  if (format === "aco") return decodeAco(typeof textOrBytes === "string" ? base64ToBytes(textOrBytes) : textOrBytes);
  const text = typeof textOrBytes === "string" ? textOrBytes : new TextDecoder().decode(textOrBytes);
  if (format === "csv") return decodeCsv(text);
  if (format === "svg") return decodeSvg(text);
  if (format === "gpl") return decodeGpl(text);
  if (format === "sketch") return decodeSketch(text);
  return parsePaletteText(text);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export { parseColor };
