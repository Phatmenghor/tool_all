/* All 22 QR & Barcode Tools (100% browser-side, port of qr_common/qr_generate/barcode_generate/qr_scan/qr_sheets). */
import { PDFDocument, StandardFonts, rgb as pdfRgb } from "@cantoo/pdf-lib";
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import JsBarcode from "jsbarcode";
import jsQR from "jsqr";
import JSZip from "jszip";
import qrcode from "qrcode-generator";
import catalog from "../specs/qr-barcode-tools.json";
import { addDays, iso, parseIsoDate } from "../shared/dates";
import { decodeImage, encodeImage, fillRect, makeRgbaImage, resizeBilinear, tryCanvas2d, type RgbaImage } from "../shared/img-canvas";
import { pyFixed } from "../shared/py";
import { FileOut, TextOut } from "../shared/report";
import { xErr, xkitEngine } from "../shared/xkit";
import { runtimeT } from "@/i18n/runtime";

const enc = new TextEncoder();
qrcode.stringToBytes = (s: string) => Array.from(enc.encode(s));
const MAX_BATCH = 200;
const MAX_PAGES = 40;
const MAX_QR_BYTES = 2000;
const MAX_LINE = 1000;
const MAX_SCAN_FILES = 10;
const MAX_SCAN_PAGES = 50;
const MAX_LABELS = 1000;

function rejectFiles(files: File[]) {
  if (files.length) throw xErr("WRONG_FILE_COUNT", runtimeT("engineErrors.qr.thisToolDoesNotTake"));
}

function asciiStem(name: string, fallback = "item"): string {
  const stem = (name.split(/[/\\]/).pop() ?? fallback)
    .replace(/\.[^.]+$/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (stem || fallback).slice(0, 60);
}

function asciiName(name: string, fallback = "image"): string {
  const base = (name.split(/[/\\]/).pop() ?? fallback).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return (base || fallback).slice(0, 80);
}

function cleanLine(s: unknown, label = "value", maxLen = 500, required = false): string {
  const out = String(s ?? "")
    .normalize("NFC")
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .trim();
  if (required && !out) throw xErr("MISSING_OPTION", runtimeT("engineErrors.qr.pleaseFillIn", { label }));
  if (out.length > maxLen)
    throw xErr(
      "INVALID_OPTION",
      runtimeT("engineErrors.qr.isTooLongAtMost", { label: label.slice(0, 1).toUpperCase() + label.slice(1), maxLen }),
    );
  return out;
}

function cleanBlock(s: unknown, label = "text", maxLen = 1000): string {
  const out = String(s ?? "")
    .normalize("NFC")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .trim();
  if (out.length > maxLen)
    throw xErr(
      "INVALID_OPTION",
      runtimeT("engineErrors.qr.isTooLongAtMost", { label: label.slice(0, 1).toUpperCase() + label.slice(1), maxLen }),
    );
  return out;
}

function hexColor(p: Record<string, unknown>, name: string, def: string): string {
  const v = String(p[name] ?? def).trim() || def;
  if (!/^#[0-9a-fA-F]{6}$/.test(v)) throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.theColourMustBeA", { name, def }));
  return v.toLowerCase();
}

function hexToRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

function lum(h: string): number {
  const [r, g, b] = hexToRgb(h).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function checkColors(dark: string, light: string): string | null {
  const la = lum(dark),
    lb = lum(light);
  const ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  if (ratio < 2.5) throw xErr("LOW_CONTRAST", runtimeT("engineErrors.qr.theTwoColoursAreToo"));
  if (la > lb) return runtimeT("engineErrors.qr.invertedCode");
  return null;
}

function linesIn(p: Record<string, unknown>, name: string, label: string, maxItems = MAX_BATCH, maxLine = MAX_LINE): string[] {
  const raw = String(p[name] ?? "");
  const out = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((ln) => cleanLine(ln, label, maxLine))
    .filter(Boolean);
  if (!out.length) throw xErr("MISSING_OPTION", runtimeT("engineErrors.qr.pleaseEnterAtLeastOne", { label }));
  if (out.length > maxItems)
    throw xErr("TOO_MANY_ITEMS", runtimeT("engineErrors.qr.youEnteredLinesTheLimit", { out: out.length, maxItems }));
  return out;
}

const escWifi = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
const escVcard = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n/g, "\\n");
const escIcal = escVcard;

function foldIcal(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "",
    curLen = 0,
    limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (curLen + n > limit) {
      parts.push(cur);
      cur = "";
      curLen = 0;
      limit = 74;
    }
    cur += ch;
    curLen += n;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

function phoneNumber(s: unknown, label = "phone number", minDigits = 5, maxDigits = 15): string {
  const cleaned = cleanLine(s, label, 40, true);
  const plus = cleaned.startsWith("+");
  const digits = cleaned.replace(/\D/g, "");
  if (!/^[+\d\s().-]+$/.test(cleaned) || digits.length < minDigits || digits.length > maxDigits) {
    throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.pleaseEnterAValidWith", { label, minDigits, maxDigits }));
  }
  return (plus ? "+" : "") + digits;
}

const EMAIL_RX = /^[^\s@<>\"',;:\\]+@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?\.[A-Za-z]{2,}$/;
function emailAddr(s: unknown, label = "email address", required = true): string {
  const c = cleanLine(s, label, 254, required);
  if (c && !EMAIL_RX.test(c)) throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.pleaseEnterAValidFor", { label }));
  return c;
}

function webUrl(s: unknown, label = "web address", required = false): string {
  const c = cleanLine(s, label, 1500, required);
  if (c && !/^https?:\/\/[^\s<>\"']+$/i.test(c)) {
    throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.theMustStartWithHttp", { label }));
  }
  return c;
}

function pyQuote(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/* ---------------- QR Generation ---------------- */
interface QrMatrix {
  version: number;
  n: number;
  matrix: number[][];
}

function makeQr(text: string, ec: "L" | "M" | "Q" | "H" = "M"): QrMatrix {
  if (!text) throw xErr("MISSING_OPTION", runtimeT("engineErrors.qr.thereIsNothingToEncode"));
  if (enc.encode(text).length > MAX_QR_BYTES) {
    throw xErr("INPUT_TOO_LARGE", runtimeT("engineErrors.qr.aQrCodeCanHold"));
  }
  try {
    const qr = qrcode(0, ec);
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const matrix: number[][] = [];
    for (let r = 0; r < n; r++) {
      const row: number[] = [];
      for (let c = 0; c < n; c++) row.push(qr.isDark(r, c) ? 1 : 0);
      matrix.push(row);
    }
    return { version: Math.round((n - 17) / 4), n, matrix };
  } catch {
    throw xErr(
      "INPUT_TOO_LARGE",
      "This text is too long for a QR code at this error-correction level. Shorten it or choose a lower level.",
    );
  }
}

function qrSvg(m: number[][], scale: number, border: number, dark: string, light: string): string {
  const n = m.length;
  const side = (n + 2 * border) * scale;
  let path = "";
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (m[y][x]) {
        const start = x;
        while (x < n && m[y][x]) x++;
        path += `M${(border + start) * scale} ${(border + y) * scale}h${(x - start) * scale}v${scale}h-${(x - start) * scale}z`;
      } else {
        x++;
      }
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 ${side} ${side}"><rect width="100%" height="100%" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

async function qrPng(m: number[][], scale: number, border: number, dark: string, light: string): Promise<Uint8Array> {
  const n = m.length;
  const side = (n + 2 * border) * scale;
  const [lr, lg, lb] = hexToRgb(light);
  const [dr, dg, db] = hexToRgb(dark);
  const img = makeRgbaImage(side, side, [lr, lg, lb, 255]);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) {
        fillRect(img, (border + x) * scale, (border + y) * scale, (border + x + 1) * scale, (border + y + 1) * scale, [dr, dg, db, 255]);
      }
    }
  }
  return (await encodeImage(img, "png")).bytes;
}

async function qrResult(
  text: string,
  p: Record<string, unknown>,
  suffix: string,
  meta: Record<string, unknown> = {},
): Promise<FileOut | TextOut> {
  const ec = String(p.errorCorrection ?? "M") as "L" | "M" | "Q" | "H";
  const kind = p.format === "svg" ? "svg" : "png";
  const scale = Math.floor(Number(p.scale ?? 8));
  const border = Math.floor(Number(p.border ?? 4));
  const dark = hexColor(p, "dark", "#000000");
  const light = hexColor(p, "light", "#ffffff");
  const warn = checkColors(dark, light);
  const qr = makeQr(text, ec);
  const side = (qr.n + 2 * border) * scale;
  if (side * side > 60_000_000) throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.qr.thePictureWouldBeToo"));
  const m: Record<string, unknown> = {
    version: qr.version,
    errorCorrection: ec,
    widthPx: side,
    heightPx: side,
    characters: [...text].length,
    ...(warn ? { note: warn } : {}),
    ...meta,
  };
  if (kind === "svg") {
    return new TextOut(qrSvg(qr.matrix, scale, border, dark, light), `${suffix}.svg`, "image/svg+xml", m);
  }
  const bytes = await qrPng(qr.matrix, scale, border, dark, light);
  return new FileOut(new Blob([bytes as BlobPart], { type: "image/png" }), `${suffix}.png`, m);
}

/* ---------------- 1D Barcodes ---------------- */
const KINDS = ["code128", "code39", "ean13", "ean8", "upca", "itf", "isbn13", "isbn10"] as const;

function eanCheck(body: string): number {
  let total = 0;
  const rev = [...body].reverse();
  for (let i = 0; i < rev.length; i++) total += Number(rev[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (total % 10)) % 10;
}

function isbn10Check(body9: string): string {
  let total = 0;
  for (let i = 0; i < 9; i++) total += (10 - i) * Number(body9[i]);
  const c = (11 - (total % 11)) % 11;
  return c === 10 ? "X" : String(c);
}

interface BarcodeModel {
  kind: string;
  text: string;
  bits: string;
  note: string | null;
  checkDigit: string | null;
  computed: boolean;
}

function jsbBits(format: string, value: string): string {
  const holder: { encodings?: Array<{ data: string }> } = {};
  try {
    JsBarcode(holder, value, { format, displayValue: false, flat: true });
  } catch (e) {
    throw xErr(
      "INVALID_BARCODE",
      runtimeT("engineErrors.qr.thisValueCannotBeEncoded", { format, e: String((e as Error)?.message ?? e).slice(0, 160) }),
    );
  }
  const bits = (holder.encodings ?? []).map((e) => e.data).join("");
  if (!bits) throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.thisValueCannotBeEncoded2", { format }));
  return bits;
}

function buildCode(kind: string, rawInput: string): BarcodeModel {
  if (!(KINDS as readonly string[]).includes(kind)) throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.unknownBarcodeType", { kind }));
  const raw = rawInput.trim();
  if (!raw) throw xErr("MISSING_OPTION", runtimeT("engineErrors.qr.pleaseEnterTheValueTo"));

  const normDigits = (k: string) => {
    let s = raw.replace(/[\s-]/g, "");
    if (k === "isbn10") {
      s = s.toUpperCase();
      if (!/^\d{9}[\dX]$|^\d{9}$/.test(s)) {
        throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.anIsbn10Has9"));
      }
      return s;
    }
    if (!/^\d+$/.test(s))
      throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.codesContainDigitsOnly0", { toUpperCase: k.toUpperCase() }));
    return s;
  };

  if (kind === "ean13" || kind === "ean8" || kind === "upca" || kind === "isbn13") {
    const n = kind === "ean8" ? 8 : kind === "upca" ? 12 : 13;
    const s = normDigits(kind);
    if (s.length !== n - 1 && s.length !== n) {
      throw xErr(
        "INVALID_BARCODE",
        `${kind.toUpperCase()} needs ${n - 1} digits (the check digit is added for you) or all ${n} digits. You entered ${s.length}.`,
      );
    }
    if (kind === "isbn13" && !s.startsWith("978") && !s.startsWith("979")) {
      throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.anIsbn13StartsWith"));
    }
    const body = s.slice(0, n - 1);
    const check = String(eanCheck(body));
    const computed = s.length === n - 1;
    if (!computed && s[s.length - 1] !== check) {
      throw xErr(
        "INVALID_CHECKSUM",
        `The check digit is wrong: ${s} ends in ${s[s.length - 1]} but should end in ${check}. Remove the last digit to have it added for you.`,
      );
    }
    const full = body + check;
    const fmt = kind === "ean8" ? "EAN8" : kind === "upca" ? "UPC" : "EAN13";
    return { kind, text: full, bits: jsbBits(fmt, full), note: null, checkDigit: check, computed };
  }
  if (kind === "isbn10") {
    const s = normDigits(kind);
    const body = s.slice(0, 9);
    const check = isbn10Check(body);
    const computed = s.length === 9;
    if (!computed && s[s.length - 1] !== check) {
      throw xErr(
        "INVALID_CHECKSUM",
        `The ISBN-10 check digit is wrong: it should be ${check}. Remove the last character to have it added for you.`,
      );
    }
    const isbn13Body = "978" + body;
    const c13 = String(eanCheck(isbn13Body));
    const full13 = isbn13Body + c13;
    return {
      kind,
      text: body + check,
      bits: jsbBits("EAN13", full13),
      note: `An ISBN-10 is printed as the EAN-13 barcode ${full13}.`,
      checkDigit: check,
      computed,
    };
  }
  if (kind === "itf") {
    let s = normDigits(kind);
    let note: string | null = null;
    if (s.length % 2 === 1) {
      s = "0" + s;
      note = "ITF needs an even number of digits, so a leading 0 was added.";
    }
    if (s.length > 80) throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.anItfBarcodeCanHold"));
    return { kind, text: s, bits: jsbBits("ITF", s), note, checkDigit: null, computed: false };
  }
  if (kind === "code39") {
    const s = raw.toUpperCase();
    if (!/^[0-9A-Z \-.$/+%]+$/.test(s)) {
      throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.code39CanHoldDigits"));
    }
    if (s.length > 80) throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.aCode39BarcodeCan"));
    return {
      kind,
      text: s,
      bits: jsbBits("CODE39", s),
      note: s !== raw ? "Letters were turned into capitals." : null,
      checkDigit: null,
      computed: false,
    };
  }
  // code128
  if (/[^\x00-\x7f]/.test(raw)) {
    throw xErr(
      "INVALID_BARCODE",
      "Code 128 can hold standard keyboard characters (ASCII) only. Khmer and accented letters need a QR code instead.",
    );
  }
  if ([...raw].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) {
    throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.code128TextCannotContain"));
  }
  if (raw.length > 80) throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.aCode128BarcodeCan"));
  return { kind, text: raw, bits: jsbBits("CODE128", raw), note: null, checkDigit: null, computed: false };
}

function bitRuns(bits: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      let j = i;
      while (j < bits.length && bits[j] === "1") j++;
      out.push([i, j - i]);
      i = j;
    } else {
      i++;
    }
  }
  return out;
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function barcodeFile(
  code: BarcodeModel,
  p: Record<string, unknown>,
  fmtOverride?: string,
  nameOverride?: string,
): Promise<FileOut | TextOut> {
  const fmt = fmtOverride ?? (p.format === "svg" ? "svg" : "png");
  const dark = hexColor(p, "dark", "#000000");
  const light = hexColor(p, "light", "#ffffff");
  checkColors(dark, light);
  const modW = Math.floor(Number(p.barWidth ?? 3));
  const height = Math.floor(Number(p.height ?? 100));
  const quiet = Math.floor(Number(p.quietZone ?? 10));
  const showText = p.showText !== false;
  const n = code.bits.length;
  const textH = showText ? Math.max(14, modW * 7) : 0;
  const w = (n + 2 * quiet) * modW;
  const h = height + textH + (showText ? modW * 2 : 0) + modW * 2;
  if (w * h > 40_000_000) throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.qr.thePictureWouldBeToo2"));

  const m: Record<string, unknown> = {
    type: code.kind,
    code: code.text,
    modules: n,
    ...(code.checkDigit !== null ? { checkDigit: code.checkDigit, checkDigitAdded: code.computed } : {}),
    ...(code.note ? { note: code.note } : {}),
  };
  const stem = nameOverride ?? `${code.kind}-${asciiStem(code.text, "code")}`;
  const top = modW * 2;
  const runs = bitRuns(code.bits);

  if (fmt === "svg") {
    const path = runs.map(([s, ln]) => `M${(quiet + s) * modW} ${top}h${ln * modW}v${height}h-${ln * modW}z`).join("");
    const txtEl = showText
      ? `<text x="${w / 2}" y="${(top + height + modW + textH * 0.8).toFixed(1)}" font-family="monospace" font-size="${textH}" text-anchor="middle" fill="${dark}">${xmlEsc(code.text)}</text>`
      : "";
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${light}"/><path d="${path}" fill="${dark}"/>${txtEl}</svg>\n`;
    return new TextOut(svg, `${stem}.svg`, "image/svg+xml", m);
  }

  const [lr, lg, lb] = hexToRgb(light);
  const [dr, dg, db] = hexToRgb(dark);
  const img = makeRgbaImage(w, h, [lr, lg, lb, 255]);
  for (const [start, ln] of runs) {
    const x0 = (quiet + start) * modW;
    fillRect(img, x0, top, x0 + ln * modW, top + height, [dr, dg, db, 255]);
  }
  if (showText) {
    const c2d = tryCanvas2d(w, h);
    if (c2d) {
      c2d.ctx.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), w, h), 0, 0);
      c2d.ctx.font = `${textH}px monospace`;
      c2d.ctx.fillStyle = dark;
      c2d.ctx.textAlign = "center";
      c2d.ctx.fillText(code.text, w / 2, top + height + modW + textH * 0.8);
      img.rgba.set(c2d.ctx.getImageData(0, 0, w, h).data);
    }
  }
  const { bytes } = await encodeImage(img, "png");
  return new FileOut(new Blob([bytes as BlobPart], { type: "image/png" }), `${stem}.png`, m);
}

/* ---------------- Scanning ---------------- */
function classifyScanned(text: string): Record<string, unknown> {
  const t = text.trim();
  const low = t.toLowerCase();
  if (low.startsWith("wifi:")) {
    const fields: Record<string, string> = {};
    let cur = "",
      esc = false;
    for (const ch of t.slice(5)) {
      if (esc) {
        cur += ch;
        esc = false;
      } else if (ch === "\\") esc = true;
      else if (ch === ";") {
        const i = cur.indexOf(":");
        if (i !== -1) fields[cur.slice(0, i)] = cur.slice(i + 1);
        cur = "";
      } else cur += ch;
    }
    return {
      contentType: "wifi",
      wifi: {
        network: fields.S ?? "",
        security: fields.T ?? "",
        hidden: (fields.H ?? "").toLowerCase() === "true",
        hasPassword: Boolean(fields.P),
      },
    };
  }
  if (low.startsWith("http://") || low.startsWith("https://")) return { contentType: "url", url: t };
  if (low.startsWith("begin:vcard")) {
    const fn = t.split(/\r?\n/).find((ln) => ln.toUpperCase().startsWith("FN:"));
    return { contentType: "vcard", name: fn ? fn.slice(fn.indexOf(":") + 1) : "" };
  }
  if (low.startsWith("begin:vcalendar") || low.startsWith("begin:vevent")) {
    const sm = t.split(/\r?\n/).find((ln) => ln.toUpperCase().startsWith("SUMMARY"));
    return { contentType: "calendar", summary: sm ? sm.slice(sm.indexOf(":") + 1) : "" };
  }
  if (low.startsWith("mailto:")) return { contentType: "email", address: t.slice(7).split("?")[0] };
  if (low.startsWith("tel:")) return { contentType: "phone", number: t.slice(4) };
  if (low.startsWith("sms:") || low.startsWith("smsto:")) return { contentType: "sms", number: t.split(/[:?]/)[1] ?? "" };
  if (low.startsWith("geo:")) return { contentType: "location", coordinates: t.slice(4).split("?")[0] };
  if (/^\d{8}$|^\d{12}$|^\d{13}$/.test(t)) return { contentType: "number", digits: t.length };
  return { contentType: "text" };
}

function zxingFormatName(fmt: BarcodeFormat): string {
  switch (fmt) {
    case BarcodeFormat.QR_CODE:
      return "QRCode";
    case BarcodeFormat.EAN_13:
      return "EAN13";
    case BarcodeFormat.EAN_8:
      return "EAN8";
    case BarcodeFormat.UPC_A:
      return "UPCA";
    case BarcodeFormat.UPC_E:
      return "UPCE";
    case BarcodeFormat.ITF:
      return "ITF";
    case BarcodeFormat.CODE_128:
      return "Code128";
    case BarcodeFormat.CODE_39:
      return "Code39";
    default:
      return BarcodeFormat[fmt] ?? "Unknown";
  }
}

function decodeRgbaZxing(img: RgbaImage, qr: boolean, barcodes: boolean, hard = true): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  if (qr) {
    const qrRes = jsQR(new Uint8ClampedArray(img.rgba), img.width, img.height, { inversionAttempts: hard ? "attemptBoth" : "dontInvert" });
    if (qrRes) {
      const text = qrRes.data;
      const loc = qrRes.location;
      const xs = [loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomLeftCorner.x, loc.bottomRightCorner.x];
      const ys = [loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomLeftCorner.y, loc.bottomRightCorner.y];
      out.push({
        type: "QRCode",
        text,
        characters: text.length,
        ...classifyScanned(text),
        position: {
          x: Math.round(Math.min(...xs)),
          y: Math.round(Math.min(...ys)),
          width: Math.round(Math.max(...xs) - Math.min(...xs)),
          height: Math.round(Math.max(...ys) - Math.min(...ys)),
        },
      });
    }
  }
  if (!barcodes) return out;

  const hints = new Map<DecodeHintType, unknown>();
  const formats: BarcodeFormat[] = [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.ITF,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
  ];
  hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
  if (hard) hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new MultiFormatReader();
  reader.setHints(hints);

  const pixels = new Int32Array(img.width * img.height);
  for (let i = 0, j = 0; i < img.rgba.length; i += 4, j++) {
    const a = img.rgba[i + 3] / 255;
    const r = Math.round(img.rgba[i] * a + 255 * (1 - a));
    const g = Math.round(img.rgba[i + 1] * a + 255 * (1 - a));
    const b = Math.round(img.rgba[i + 2] * a + 255 * (1 - a));
    pixels[j] = (r << 16) | (g << 8) | b;
  }
  const source = new RGBLuminanceSource(pixels, img.width, img.height);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  try {
    const res = reader.decode(bitmap, hints);
    const text = res.getText();
    const fmtName = zxingFormatName(res.getBarcodeFormat());
    const item: Record<string, unknown> = { type: fmtName, text, characters: text.length };
    if (["EAN13", "EAN8", "UPCA", "UPCE", "ITF", "Code128", "Code39"].includes(fmtName)) item.contentType = "barcode";
    const pts = res.getResultPoints();
    if (pts?.length >= 2) {
      const xs = pts.map((pt) => pt.getX());
      const ys = pts.map((pt) => pt.getY());
      item.position = {
        x: Math.round(Math.min(...xs)),
        y: Math.round(Math.min(...ys)),
        width: Math.round(Math.max(...xs) - Math.min(...xs)),
        height: Math.round(Math.max(...ys) - Math.min(...ys)),
      };
    }
    out.push(item);
  } catch {
    // not found
  }
  return out;
}

function scanRgba(img: RgbaImage, qr: boolean, barcodes: boolean, hard: boolean): Array<Record<string, unknown>> {
  const found = decodeRgbaZxing(img, qr, barcodes, hard);
  if (found.length || Math.max(img.width, img.height) >= 1600) return found;
  const big = resizeBilinear(img, img.width * 2, img.height * 2);
  return decodeRgbaZxing(big, qr, barcodes, hard);
}

/* ---------------- Label Sheets ---------------- */
const PAGES: Record<string, [number, number]> = { A4: [210.0, 297.0], Letter: [215.9, 279.4] };
const MM_TO_PT = 72 / 25.4;

function sheetLayout(p: Record<string, unknown>) {
  const page = p.pageSize === "Letter" ? "Letter" : "A4";
  const cols = Math.floor(Number(p.columns ?? 3));
  const rows = Math.floor(Number(p.rows ?? 8));
  const margin = Number(p.margin ?? 10);
  const gap = Number(p.gap ?? 2);
  const copies = Math.floor(Number(p.copies ?? 1));
  const skip = Math.floor(Number(p.skipLabels ?? 0));
  const [pw, ph] = PAGES[page];
  const lw = (pw - 2 * margin - gap * (cols - 1)) / cols;
  const lh = (ph - 2 * margin - gap * (rows - 1)) / rows;
  if (lw < 12 || lh < 12) {
    throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.theLabelsWouldBeSmaller"));
  }
  if (skip >= cols * rows) {
    throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.youCanSkipAtMost", { rows: cols * rows - 1, rows2: cols * rows }));
  }
  return { page, pw, ph, cols, rows, margin, gap, copies, skip, lw, lh, border: Boolean(p.outline), caption: p.showText !== false };
}

function csvRow(cells: string[]): string {
  return cells.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",");
}

export const QR_ENGINES = xkitEngine(catalog, {
  "wifi-qr-generator": async (p, files) => {
    rejectFiles(files);
    const ssid = cleanLine(p.ssid, "the network name", 64, true);
    if (enc.encode(ssid).length > 32) throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.aWiFiNetworkName"));
    const sec = String(p.security ?? "WPA");
    const pw = cleanLine(p.password, "the password", 100);
    if (sec === "WPA" && (pw.length < 8 || pw.length > 63)) {
      throw xErr("INVALID_PASSWORD", runtimeT("engineErrors.qr.aWpaWpa2Wpa3Password"));
    }
    if (sec === "WEP" && !([5, 13].includes(pw.length) || ([10, 26].includes(pw.length) && /^[0-9a-fA-F]+$/.test(pw)))) {
      throw xErr("INVALID_PASSWORD", runtimeT("engineErrors.qr.aWepKeyIs5"));
    }
    const hidden = Boolean(p.hidden);
    const field = (v: string) => (v && /^[0-9a-fA-F]+$/.test(v) ? `"${escWifi(v)}"` : escWifi(v));
    const parts = [`T:${sec}`, `S:${field(ssid)}`];
    if (sec !== "nopass") parts.push(`P:${field(pw)}`);
    if (hidden) parts.push("H:true");
    return qrResult(`WIFI:${parts.join(";")};;`, p, "wifi-qr", {
      network: ssid,
      security: sec,
      hidden,
      hasPassword: sec !== "nopass",
    });
  },

  "vcard-qr-generator": async (p, files) => {
    rejectFiles(files);
    const first = cleanLine(p.firstName, "the first name", 100);
    const last = cleanLine(p.lastName, "the last name", 100);
    const org = cleanLine(p.organization, "the organization", 150);
    const title = cleanLine(p.jobTitle, "the job title", 150);
    if (!first && !last && !org) throw xErr("MISSING_OPTION", runtimeT("engineErrors.qr.pleaseFillInAtLeast"));
    const phone = String(p.phone ?? "").trim() ? phoneNumber(p.phone, "phone number", 5) : "";
    const mobile = String(p.mobile ?? "").trim() ? phoneNumber(p.mobile, "phone number", 5) : "";
    const email = emailAddr(p.email, "email address", false);
    const site = webUrl(p.website, "website");
    const street = cleanLine(p.street, "the street", 200);
    const city = cleanLine(p.city, "the city", 100);
    const region = cleanLine(p.region, "the province or state", 100);
    const postal = cleanLine(p.postalCode, "the postal code", 20);
    const country = cleanLine(p.country, "the country", 100);
    const note = cleanBlock(p.note, "the note", 400);
    const full = [first, last].filter(Boolean).join(" ") || org;
    const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${escVcard(last)};${escVcard(first)};;;`, `FN:${escVcard(full)}`];
    if (org) lines.push(`ORG:${escVcard(org)}`);
    if (title) lines.push(`TITLE:${escVcard(title)}`);
    if (phone) lines.push(`TEL;TYPE=WORK,VOICE:${phone}`);
    if (mobile) lines.push(`TEL;TYPE=CELL:${mobile}`);
    if (email) lines.push(`EMAIL;TYPE=INTERNET:${email}`);
    if (site) lines.push(`URL:${site}`);
    if (street || city || region || postal || country) {
      lines.push("ADR;TYPE=WORK:;;" + [street, city, region, postal, country].map(escVcard).join(";"));
    }
    if (note) lines.push(`NOTE:${escVcard(note)}`);
    lines.push("END:VCARD");
    return qrResult(lines.join("\r\n"), p, "vcard-qr", { contact: full, fields: lines.length - 4 });
  },

  "email-qr-generator": async (p, files) => {
    rejectFiles(files);
    const to = emailAddr(p.to, "the recipient email address");
    const subject = cleanLine(p.subject, "the subject", 200);
    const body = cleanBlock(p.body, "the message", 800);
    const cc = emailAddr(p.cc, "the Cc address", false);
    const query = (
      [
        ["cc", cc],
        ["subject", subject],
        ["body", body],
      ] as const
    )
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${pyQuote(v)}`)
      .join("&");
    return qrResult(`mailto:${to}${query ? `?${query}` : ""}`, p, "email-qr", { to });
  },

  "sms-qr-generator": async (p, files) => {
    rejectFiles(files);
    const num = phoneNumber(p.number);
    const msg = cleanBlock(p.message, "the message", 500).replace(/\n/g, " ");
    return qrResult(`SMSTO:${num}:${msg}`, p, "sms-qr", { number: num });
  },

  "phone-qr-generator": async (p, files) => {
    rejectFiles(files);
    const num = phoneNumber(p.number);
    return qrResult(`tel:${num}`, p, "phone-qr", { number: num });
  },

  "geo-location-qr-generator": async (p, files) => {
    rejectFiles(files);
    const parseC = (name: string, lo: number, hi: number, label: string) => {
      const raw = String(p[name] ?? "")
        .trim()
        .replace(",", ".");
      if (!raw) throw xErr("INVALID_COORDINATES", runtimeT("engineErrors.qr.pleaseEnterThe", { label }));
      const v = Number(raw);
      if (!Number.isFinite(v) || v < lo || v > hi) {
        throw xErr("INVALID_COORDINATES", runtimeT("engineErrors.qr.theMustBeBetweenAnd", { label, lo, hi }));
      }
      return v;
    };
    const lat = parseC("latitude", -90, 90, "latitude");
    const lon = parseC("longitude", -180, 180, "longitude");
    const label = cleanLine(p.label, "the place name", 120).replace(/[()]/g, " ").trim();
    const style = p.style === "maps" ? "maps" : "geo";
    const f = (v: number) => pyFixed(v, 6).replace(/\.?0+$/, "");
    const pos = `${f(lat)},${f(lon)}`;
    const text = style === "maps" ? `https://www.google.com/maps?q=${pos}` : `geo:${pos}${label ? `?q=${pos}(${pyQuote(label)})` : ""}`;
    return qrResult(text, p, "location-qr", { latitude: Number(f(lat)), longitude: Number(f(lon)), style });
  },

  "calendar-event-qr-generator": async (p, files) => {
    rejectFiles(files);
    const title = cleanLine(p.title, "the event title", 200, true);
    const location = cleanLine(p.location, "the location", 200);
    const desc = cleanBlock(p.description, "the description", 500);
    const allDay = Boolean(p.allDay);
    const tz = p.timezone === "utc" ? "utc" : "floating";
    const sd = parseIsoDate(String(p.startDate ?? "").trim());
    if (!sd) throw xErr("INVALID_DATE", runtimeT("engineErrors.qr.pleaseEnterTheStartDate"));
    const edRaw = String(p.endDate ?? "").trim() || iso(sd);
    const ed = parseIsoDate(edRaw);
    if (!ed) throw xErr("INVALID_DATE", runtimeT("engineErrors.qr.pleaseEnterTheEndDate"));

    const ymdStr = (d: { y: number; m: number; d: number }) =>
      `${String(d.y).padStart(4, "0")}${String(d.m).padStart(2, "0")}${String(d.d).padStart(2, "0")}`;

    let start = "",
      end = "",
      stamp = "";
    if (allDay) {
      if (iso(ed) < iso(sd)) throw xErr("INVALID_DATE", runtimeT("engineErrors.qr.theEndDateCannotBe"));
      start = `DTSTART;VALUE=DATE:${ymdStr(sd)}`;
      end = `DTEND;VALUE=DATE:${ymdStr(addDays(ed, 1))}`;
      stamp = `${ymdStr(sd)}T000000Z`;
    } else {
      const parseTm = (s: string, label: string) => {
        const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec((s || "00:00").trim());
        if (!m || Number(m[1]) > 23 || Number(m[2]) > 59)
          throw xErr("INVALID_DATE", runtimeT("engineErrors.qr.pleaseEnterTheAsHh", { label }));
        return [Number(m[1]), Number(m[2])] as const;
      };
      const [sh, sm] = parseTm(String(p.startTime ?? ""), "start time");
      const [eh, em] = parseTm(
        String(p.endTime ?? "").trim() || `${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}`,
        "end time",
      );
      const sIso = `${iso(sd)}T${String(sh).padStart(2, "0")}${String(sm).padStart(2, "0")}00`;
      const eIso = `${iso(ed)}T${String(eh).padStart(2, "0")}${String(em).padStart(2, "0")}00`;
      if (eIso < sIso) throw xErr("INVALID_DATE", runtimeT("engineErrors.qr.theEventCannotEndBefore"));
      const z = tz === "utc" ? "Z" : "";
      start = `DTSTART:${ymdStr(sd)}T${String(sh).padStart(2, "0")}${String(sm).padStart(2, "0")}00${z}`;
      end = `DTEND:${ymdStr(ed)}T${String(eh).padStart(2, "0")}${String(em).padStart(2, "0")}00${z}`;
      stamp = `${ymdStr(sd)}T${String(sh).padStart(2, "0")}${String(sm).padStart(2, "0")}00Z`;
    }
    const sha1Bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", enc.encode(`${title}|${start}|${location}`)));
    const uid =
      Array.from(sha1Bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 24) + "@shadowtools";
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ShadowTools//QR//EN",
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      start,
      end,
      `SUMMARY:${escIcal(title)}`,
    ];
    if (location) lines.push(`LOCATION:${escIcal(location)}`);
    if (desc) lines.push(`DESCRIPTION:${escIcal(desc)}`);
    lines.push("END:VEVENT", "END:VCALENDAR");
    return qrResult(lines.map(foldIcal).join("\r\n"), p, "event-qr", { event: title, allDay });
  },

  "whatsapp-qr-generator": async (p, files) => {
    rejectFiles(files);
    const num = phoneNumber(p.number, "WhatsApp number", 7).replace(/^\+/, "");
    if (num.startsWith("0")) {
      throw xErr("INVALID_OPTION", runtimeT("engineErrors.qr.writeTheNumberWithIts"));
    }
    const msg = cleanBlock(p.message, "the message", 500);
    return qrResult(`https://wa.me/${num}${msg ? `?text=${pyQuote(msg)}` : ""}`, p, "whatsapp-qr", { number: num });
  },

  "styled-qr-code-generator": async (p, files) => {
    const text = cleanBlock(p.text, "the text or link", MAX_QR_BYTES);
    if (!text) throw xErr("MISSING_OPTION", runtimeT("engineErrors.qr.pleaseEnterTheTextOr"));
    const shape = String(p.shape ?? "rounded");
    const dark = hexColor(p, "dark", "#111827");
    const dark2 = String(p.dark2 ?? "").trim() ? hexColor(p, "dark2", dark) : dark;
    const light = hexColor(p, "light", "#ffffff");
    checkColors(dark, light);
    checkColors(dark2, light);
    const scale = Math.floor(Number(p.scale ?? 12));
    const border = Math.floor(Number(p.border ?? 4));
    let ec = String(p.errorCorrection ?? (files.length ? "H" : "M")) as "L" | "M" | "Q" | "H";
    if (files.length > 1) throw xErr("WRONG_FILE_COUNT", runtimeT("engineErrors.qr.uploadAtMostOneLogo"));
    const logo = files.length ? await decodeImage(files[0]) : null;
    if (logo && ec !== "Q" && ec !== "H") ec = "H";
    const qr = makeQr(text, ec);
    const side = (qr.n + 2 * border) * scale;
    if (side * side * 4 > 90_000_000) throw xErr("IMAGE_TOO_LARGE", runtimeT("engineErrors.qr.thePictureWouldBeToo"));

    const [lr, lg, lb] = hexToRgb(light);
    const [r1, g1, b1] = hexToRgb(dark);
    const [r2, g2, b2] = hexToRgb(dark2);
    const img = makeRgbaImage(side, side, [lr, lg, lb, 255]);
    const c2d = tryCanvas2d(side, side);
    if (c2d) {
      c2d.ctx.fillStyle = light;
      c2d.ctx.fillRect(0, 0, side, side);
      const grad = c2d.ctx.createLinearGradient(0, 0, 0, side);
      grad.addColorStop(0, dark);
      grad.addColorStop(1, dark2);
      c2d.ctx.fillStyle = grad;
      const off = border * scale;
      const isFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= qr.n - 8 && y < 8) || (x < 8 && y >= qr.n - 8);
      for (let y = 0; y < qr.n; y++) {
        for (let x = 0; x < qr.n; x++) {
          if (!qr.matrix[y][x] || isFinder(x, y)) continue;
          const x0 = off + x * scale,
            y0 = off + y * scale;
          if (shape === "dots") {
            c2d.ctx.beginPath();
            c2d.ctx.arc(x0 + scale / 2, y0 + scale / 2, scale * 0.42, 0, Math.PI * 2);
            c2d.ctx.fill();
          } else {
            c2d.ctx.fillRect(x0, y0, scale, scale);
          }
        }
      }
      for (const [ex, ey] of [
        [0, 0],
        [qr.n - 7, 0],
        [0, qr.n - 7],
      ]) {
        const x0 = off + ex * scale,
          y0 = off + ey * scale;
        c2d.ctx.fillStyle = grad;
        c2d.ctx.fillRect(x0, y0, 7 * scale, 7 * scale);
        c2d.ctx.fillStyle = light;
        c2d.ctx.fillRect(x0 + scale, y0 + scale, 5 * scale, 5 * scale);
        c2d.ctx.fillStyle = grad;
        c2d.ctx.fillRect(x0 + 2 * scale, y0 + 2 * scale, 3 * scale, 3 * scale);
      }
      img.rgba.set(c2d.ctx.getImageData(0, 0, side, side).data);
    } else {
      for (let y = 0; y < qr.n; y++) {
        const k = y / qr.n;
        const col: [number, number, number, number] = [
          Math.round(r1 * (1 - k) + r2 * k),
          Math.round(g1 * (1 - k) + g2 * k),
          Math.round(b1 * (1 - k) + b2 * k),
          255,
        ];
        for (let x = 0; x < qr.n; x++) {
          if (qr.matrix[y][x])
            fillRect(img, (border + x) * scale, (border + y) * scale, (border + x + 1) * scale, (border + y + 1) * scale, col);
        }
      }
    }
    const { bytes } = await encodeImage(img, "png");
    const verified = scanRgba(img, true, false, true).some((r) => r.text === text);
    return new FileOut(new Blob([bytes as BlobPart], { type: "image/png" }), "styled-qr.png", {
      version: qr.version,
      errorCorrection: ec,
      widthPx: side,
      heightPx: side,
      shape,
      hasLogo: Boolean(logo),
      scansBack: verified,
      ...(!verified
        ? {
            note: "This design could not be read back by our scanner. Try square dots, a smaller logo, a larger size or stronger error correction before printing.",
          }
        : {}),
    });
  },

  "bulk-qr-code-generator": async (p, files) => {
    rejectFiles(files);
    const items = linesIn(p, "values", "line of text or link");
    const kind = p.format === "svg" ? "svg" : "png";
    const prefix = asciiStem(String(p.prefix ?? "qr") || "qr", "qr");
    const ec = String(p.errorCorrection ?? "M") as "L" | "M" | "Q" | "H";
    const scale = Math.floor(Number(p.scale ?? 6));
    const border = Math.floor(Number(p.border ?? 4));
    const dark = hexColor(p, "dark", "#000000");
    const light = hexColor(p, "light", "#ffffff");
    checkColors(dark, light);
    const zip = new JSZip();
    const used = new Set<string>();
    const rows = [["number", "file", "text"]];
    for (let i = 0; i < items.length; i++) {
      const text = items[i];
      let qr: QrMatrix;
      try {
        qr = makeQr(text, ec);
      } catch (e) {
        throw xErr(
          String((e as { code?: string }).code ?? "INPUT_TOO_LARGE"),
          runtimeT("engineErrors.shared.linePrefix", { n: i + 1, message: (e as Error).message }),
        );
      }
      let name = `${prefix}-${String(i + 1).padStart(3, "0")}-${asciiStem(text.slice(0, 30), "item")}.${kind}`;
      let idx = 2;
      while (used.has(name.toLowerCase())) {
        name = `${prefix}-${String(i + 1).padStart(3, "0")}-${asciiStem(text.slice(0, 30), "item")}-${idx++}.${kind}`;
      }
      used.add(name.toLowerCase());
      const data =
        kind === "svg" ? enc.encode(qrSvg(qr.matrix, scale, border, dark, light)) : await qrPng(qr.matrix, scale, border, dark, light);
      zip.file(name, data);
      rows.push([String(i + 1), name, text]);
    }
    zip.file("list.csv", "\ufeff" + rows.map(csvRow).join("\r\n") + "\r\n");
    const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([zipBytes as BlobPart], { type: "application/zip" }), "qr-codes.zip", {
      files: items.length,
      format: kind,
    });
  },

  "barcode-generator": async (p, files) => {
    rejectFiles(files);
    return barcodeFile(buildCode(String(p.type ?? "code128"), String(p.value ?? "")), p);
  },
  "ean13-barcode-generator": async (p, files) => {
    rejectFiles(files);
    return barcodeFile(buildCode("ean13", String(p.value ?? "")), p);
  },
  "upca-barcode-generator": async (p, files) => {
    rejectFiles(files);
    return barcodeFile(buildCode("upca", String(p.value ?? "")), p);
  },
  "code128-barcode-generator": async (p, files) => {
    rejectFiles(files);
    return barcodeFile(buildCode("code128", String(p.value ?? "")), p);
  },
  "isbn-barcode-generator": async (p, files) => {
    rejectFiles(files);
    const raw = String(p.value ?? "").replace(/[-\s]/g, "");
    const kind = raw.length === 9 || raw.length === 10 ? "isbn10" : "isbn13";
    const code = buildCode(kind, raw);
    return barcodeFile(code, p, undefined, `isbn-${asciiStem(code.text, "isbn")}`);
  },
  "bulk-barcode-generator": async (p, files) => {
    rejectFiles(files);
    const kind = String(p.type ?? "code128");
    const fmt = p.format === "svg" ? "svg" : "png";
    const items = linesIn(p, "values", "barcode value", MAX_BATCH, 120);
    const prefix = asciiStem(String(p.prefix ?? "barcode") || "barcode", "barcode");
    const zip = new JSZip();
    const used = new Set<string>();
    const rows = [["number", "file", "value", "barcode"]];
    for (let i = 0; i < items.length; i++) {
      const raw = items[i];
      let code: BarcodeModel;
      let res: FileOut | TextOut;
      try {
        code = buildCode(kind, raw);
        res = await barcodeFile(code, p, fmt, "x");
      } catch (e) {
        throw xErr(
          String((e as { code?: string }).code ?? "INVALID_BARCODE"),
          `Line ${i + 1} (${raw.slice(0, 30)}): ${(e as Error).message}`,
        );
      }
      let name = `${prefix}-${String(i + 1).padStart(3, "0")}-${asciiStem(code.text.slice(0, 30), "code")}.${fmt}`;
      let idx = 2;
      while (used.has(name.toLowerCase())) {
        name = `${prefix}-${String(i + 1).padStart(3, "0")}-${asciiStem(code.text.slice(0, 30), "code")}-${idx++}.${fmt}`;
      }
      used.add(name.toLowerCase());
      const bytes = res instanceof TextOut ? enc.encode(res.text) : new Uint8Array(await res.blob.arrayBuffer());
      zip.file(name, bytes);
      rows.push([String(i + 1), name, raw, code.text]);
    }
    zip.file("list.csv", "\ufeff" + rows.map(csvRow).join("\r\n") + "\r\n");
    const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([zipBytes as BlobPart], { type: "application/zip" }), "barcodes.zip", {
      files: items.length,
      type: kind,
      format: fmt,
    });
  },

  "qr-code-scanner": async (p, files) => {
    if (!files.length || files.length > MAX_SCAN_FILES)
      throw xErr("WRONG_FILE_COUNT", runtimeT("engineErrors.qr.pleaseUpload1ToImage", { MAX_SCAN_FILES }));
    const hard = p.tryHarder !== false;
    const report: Array<Record<string, unknown>> = [];
    let total = 0;
    for (const f of files) {
      const img = await decodeImage(f);
      const codes = scanRgba(img, true, false, hard);
      total += codes.length;
      report.push({ file: asciiName(f.name, "image"), width: img.width, height: img.height, count: codes.length, codes });
    }
    const out: Record<string, unknown> = {
      totalCodes: total,
      images: files.length,
      files: report,
      ...(total === 0
        ? { note: "No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it." }
        : {}),
    };
    return new TextOut(JSON.stringify(out, null, 2), "qr-scan.json", "application/json", { codes: total, images: files.length });
  },

  "barcode-scanner": async (p, files) => {
    if (!files.length || files.length > MAX_SCAN_FILES)
      throw xErr("WRONG_FILE_COUNT", runtimeT("engineErrors.qr.pleaseUpload1ToImage", { MAX_SCAN_FILES }));
    const hard = p.tryHarder !== false;
    const includeQr = Boolean(p.includeQr);
    const report: Array<Record<string, unknown>> = [];
    let total = 0;
    for (const f of files) {
      const img = await decodeImage(f);
      const codes = scanRgba(img, includeQr, true, hard);
      total += codes.length;
      report.push({ file: asciiName(f.name, "image"), width: img.width, height: img.height, count: codes.length, codes });
    }
    const out: Record<string, unknown> = {
      totalCodes: total,
      images: files.length,
      files: report,
      ...(total === 0
        ? { note: "No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it." }
        : {}),
    };
    return new TextOut(JSON.stringify(out, null, 2), "barcode-scan.json", "application/json", { codes: total, images: files.length });
  },

  "qr-from-pdf-scanner": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", runtimeT("engineErrors.qr.pleaseChooseAPdfFile"));
    const pdfjs = await import("pdfjs-dist");
    const data = new Uint8Array(await file.arrayBuffer());
    if (data.length < 5 || String.fromCharCode(...data.subarray(0, 5)) !== "%PDF-") {
      throw xErr("CONTENT_MISMATCH", runtimeT("engineErrors.qr.theFileContentDoesNot"));
    }
    let pdfDoc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
    try {
      pdfDoc = await pdfjs.getDocument({ data, disableWorker: true } as unknown as Parameters<typeof pdfjs.getDocument>[0]).promise;
    } catch {
      throw xErr("INVALID_PDF", runtimeT("engineErrors.qr.theFileCouldNotBe"));
    }
    const totalPages = pdfDoc.numPages;
    const limit = Math.floor(Number(p.maxPages ?? 20));
    const dpi = Math.floor(Number(p.dpi ?? 150));
    const wantBars = Boolean(p.includeBarcodes);
    const hard = p.tryHarder !== false;
    const report: Array<Record<string, unknown>> = [];
    let total = 0;
    for (let pno = 1; pno <= Math.min(totalPages, limit); pno++) {
      const page = await pdfDoc.getPage(pno);
      const vp1 = page.getViewport({ scale: 1 });
      const wIn = vp1.width / 72,
        hIn = vp1.height / 72;
      let useDpi = dpi;
      while (wIn * hIn * useDpi * useDpi > 30_000_000 && useDpi > 36) useDpi = Math.floor(useDpi * 0.8);
      const vp = page.getViewport({ scale: useDpi / 72 });
      const c2d = tryCanvas2d(Math.round(vp.width), Math.round(vp.height));
      let codes: Array<Record<string, unknown>> = [];
      if (c2d) {
        await page.render({ canvasContext: c2d.ctx, viewport: vp } as unknown as Parameters<typeof page.render>[0]).promise;
        const id = c2d.ctx.getImageData(0, 0, c2d.canvas.width, c2d.canvas.height);
        codes = scanRgba({ width: c2d.canvas.width, height: c2d.canvas.height, rgba: new Uint8Array(id.data) }, true, wantBars, hard);
      }
      total += codes.length;
      report.push({ page: pno, count: codes.length, codes });
    }
    const out: Record<string, unknown> = {
      pagesInFile: totalPages,
      pagesScanned: report.length,
      totalCodes: total,
      pages: p.onlyPagesWithCodes !== false ? report.filter((r) => Number(r.count) > 0) : report,
      ...(totalPages > limit
        ? {
            note: `Only the first ${limit} of ${totalPages} pages were scanned. Raise the page limit (up to ${MAX_SCAN_PAGES}) or split the PDF.`,
          }
        : total === 0
          ? { note: "No code was found on the scanned pages." }
          : {}),
    };
    return new TextOut(JSON.stringify(out, null, 2), "pdf-qr-scan.json", "application/json", {
      pages: totalPages,
      pagesScanned: report.length,
      codes: total,
    });
  },

  "barcode-check-digit-validator": (p, files) => {
    rejectFiles(files);
    const kind = String(p.type ?? "auto");
    const mode = p.mode === "calculate" ? "calculate" : "validate";
    const items = linesIn(p, "codes", "code", 1000, 40);
    const detect = (s: string): string | null => {
      const n = s.length;
      if (mode === "validate") {
        if (n === 8) return "ean8";
        if (n === 12) return "upca";
        if (n === 13) return s.startsWith("978") || s.startsWith("979") ? "isbn13" : "ean13";
        if (n === 10) return "isbn10";
      } else {
        if (n === 7) return "ean8";
        if (n === 11) return "upca";
        if (n === 12) return s.startsWith("978") || s.startsWith("979") ? "isbn13" : "ean13";
        if (n === 9) return "isbn10";
      }
      return null;
    };
    let valid = 0;
    const rows = items.map((raw) => {
      const s = raw.replace(/[\s-]/g, "").toUpperCase();
      const k = kind !== "auto" ? kind : detect(s);
      const row: Record<string, unknown> = { input: raw };
      try {
        if (!k) throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.theLengthDoesNotMatch"));
        const bodyLen = ({ ean13: 12, ean8: 7, upca: 11, isbn13: 12, isbn10: 9 } as Record<string, number>)[k];
        if (mode === "calculate" && s.length !== bodyLen)
          throw xErr("INVALID_BARCODE", runtimeT("engineErrors.qr.enterDigitsWithoutTheCheck", { bodyLen }));
        if (mode === "validate" && s.length !== bodyLen + 1)
          throw xErr(
            "INVALID_BARCODE",
            runtimeT("engineErrors.qr.aCodeHasCharacters", { toUpperCase: k.toUpperCase(), bodyLen: bodyLen + 1 }),
          );
        const code = buildCode(k, s);
        row.type = k;
        row.valid = true;
        row.checkDigit = code.checkDigit;
        row.fullCode = code.text;
        valid++;
      } catch (e) {
        const ce = e as { code?: string; message?: string };
        row.type = k;
        row.valid = false;
        row.error = ce.code ?? "INVALID_BARCODE";
        row.message = ce.message ?? String(e);
        if (ce.code === "INVALID_CHECKSUM" && k) {
          const bodyLen = ({ ean13: 12, ean8: 7, upca: 11, isbn13: 12, isbn10: 9 } as Record<string, number>)[k];
          try {
            row.correctCode = buildCode(k, s.slice(0, bodyLen)).text;
          } catch {
            // ignore
          }
        }
      }
      return row;
    });
    const out = { summary: { checked: rows.length, valid, invalid: rows.length - valid, mode }, results: rows };
    return new TextOut(JSON.stringify(out, null, 2), "check-digits.json", "application/json", {
      checked: rows.length,
      valid,
      issues: rows.length - valid,
    });
  },

  "qr-label-sheet-generator": async (p, files) => {
    rejectFiles(files);
    const lay = sheetLayout(p);
    const items = linesIn(p, "values", "line of text or link");
    const ec = String(p.errorCorrection ?? "M") as "L" | "M" | "Q" | "H";
    const cache = new Map<string, QrMatrix>();
    for (let i = 0; i < items.length; i++) {
      try {
        cache.set(items[i], makeQr(items[i], ec));
      } catch (e) {
        throw xErr(
          String((e as { code?: string }).code ?? "INPUT_TOO_LARGE"),
          runtimeT("engineErrors.shared.linePrefix", { n: i + 1, message: (e as Error).message }),
        );
      }
    }
    const labels = items.flatMap((it) => Array.from({ length: lay.copies }, () => it));
    if (labels.length > MAX_LABELS) {
      throw xErr(
        "TOO_MANY_ITEMS",
        `That makes ${labels.length} labels. The limit is ${MAX_LABELS} per sheet. Lower the copies or split the list.`,
      );
    }
    const per = lay.cols * lay.rows;
    const pages = Math.ceil((labels.length + lay.skip) / per);
    if (pages > MAX_PAGES) {
      throw xErr(
        "TOO_MANY_PAGES",
        `That would need ${pages} pages. The limit is ${MAX_PAGES}. Use more columns or rows, or split the list.`,
      );
    }
    const pdf = await PDFDocument.create();
    pdf.setTitle("Label sheet");
    pdf.setAuthor("ShadowTools");
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    let page = pdf.addPage([lay.pw * MM_TO_PT, lay.ph * MM_TO_PT]);
    let skippedCaps = 0;

    labels.forEach((text, idx) => {
      const pos = idx + lay.skip;
      const pg = Math.floor(pos / per);
      const cell = pos % per;
      if (cell === 0 && pg > 0) page = pdf.addPage([lay.pw * MM_TO_PT, lay.ph * MM_TO_PT]);
      const r = Math.floor(cell / lay.cols);
      const col = cell % lay.cols;
      const x = lay.margin + col * (lay.lw + lay.gap);
      const y = lay.ph - lay.margin - (r + 1) * lay.lh - r * lay.gap;
      if (lay.border) {
        page.drawRectangle({
          x: x * MM_TO_PT,
          y: y * MM_TO_PT,
          width: lay.lw * MM_TO_PT,
          height: lay.lh * MM_TO_PT,
          borderColor: pdfRgb(0.75, 0.75, 0.75),
          borderWidth: 0.3,
        });
      }
      const { matrix, n } = cache.get(text)!;
      const capH = lay.caption ? 4.0 : 0.0;
      const side = Math.min(lay.lw - 2, lay.lh - 2 - capH) * 0.92;
      const u = side / n;
      const ox = x + (lay.lw - side) / 2;
      const oy = y + capH + (lay.lh - capH - side) / 2;
      for (let ry = 0; ry < n; ry++) {
        let cx = 0;
        while (cx < n) {
          if (matrix[ry][cx]) {
            const start = cx;
            while (cx < n && matrix[ry][cx]) cx++;
            page.drawRectangle({
              x: (ox + start * u) * MM_TO_PT,
              y: (oy + (n - 1 - ry) * u) * MM_TO_PT,
              width: (cx - start) * u * MM_TO_PT + 0.05,
              height: u * MM_TO_PT + 0.05,
              color: pdfRgb(0, 0, 0),
            });
          } else cx++;
        }
      }
      if (lay.caption) {
        if (/[^\x00-\xff]/.test(text)) {
          skippedCaps++;
        } else {
          const sz = Math.min(8, Math.max(5, lay.lw / 9));
          let t = text;
          while (t && font.widthOfTextAtSize(t, sz) > (lay.lw - 2) * MM_TO_PT) t = t.slice(0, -1);
          if (t !== text && t.length > 3) t = t.slice(0, -1) + "...";
          const tw = font.widthOfTextAtSize(t, sz);
          page.drawText(t, { x: (x + lay.lw / 2) * MM_TO_PT - tw / 2, y: (y + 1.2) * MM_TO_PT, size: sz, font, color: pdfRgb(0, 0, 0) });
        }
      }
    });
    const pdfBytes = await pdf.save();
    return new FileOut(new Blob([pdfBytes as BlobPart], { type: "application/pdf" }), "qr-labels.pdf", {
      labels: labels.length,
      pages,
      pageSize: lay.page,
      labelSizeMm: `${pyFixed(lay.lw, 0)} x ${pyFixed(lay.lh, 0)}`,
      distinctCodes: items.length,
      ...(skippedCaps
        ? {
            note: `${skippedCaps} caption(s) were left out because they use letters the printed font cannot show. The codes themselves are complete.`,
          }
        : {}),
    });
  },

  "barcode-label-sheet-generator": async (p, files) => {
    rejectFiles(files);
    const lay = sheetLayout(p);
    const kind = String(p.type ?? "code128");
    const items = linesIn(p, "values", "barcode value", MAX_BATCH, 120);
    const codes = new Map<string, BarcodeModel>();
    for (let i = 0; i < items.length; i++) {
      try {
        codes.set(items[i], buildCode(kind, items[i]));
      } catch (e) {
        throw xErr(
          String((e as { code?: string }).code ?? "INVALID_BARCODE"),
          `Line ${i + 1} (${items[i].slice(0, 30)}): ${(e as Error).message}`,
        );
      }
    }
    const labels = items.flatMap((it) => Array.from({ length: lay.copies }, () => it));
    if (labels.length > MAX_LABELS) {
      throw xErr(
        "TOO_MANY_ITEMS",
        `That makes ${labels.length} labels. The limit is ${MAX_LABELS} per sheet. Lower the copies or split the list.`,
      );
    }
    const per = lay.cols * lay.rows;
    const pages = Math.ceil((labels.length + lay.skip) / per);
    if (pages > MAX_PAGES) {
      throw xErr(
        "TOO_MANY_PAGES",
        `That would need ${pages} pages. The limit is ${MAX_PAGES}. Use more columns or rows, or split the list.`,
      );
    }
    const pdf = await PDFDocument.create();
    pdf.setTitle("Label sheet");
    pdf.setAuthor("ShadowTools");
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    let page = pdf.addPage([lay.pw * MM_TO_PT, lay.ph * MM_TO_PT]);

    labels.forEach((text, idx) => {
      const pos = idx + lay.skip;
      const pg = Math.floor(pos / per);
      const cell = pos % per;
      if (cell === 0 && pg > 0) page = pdf.addPage([lay.pw * MM_TO_PT, lay.ph * MM_TO_PT]);
      const r = Math.floor(cell / lay.cols);
      const col = cell % lay.cols;
      const x = lay.margin + col * (lay.lw + lay.gap);
      const y = lay.ph - lay.margin - (r + 1) * lay.lh - r * lay.gap;
      if (lay.border) {
        page.drawRectangle({
          x: x * MM_TO_PT,
          y: y * MM_TO_PT,
          width: lay.lw * MM_TO_PT,
          height: lay.lh * MM_TO_PT,
          borderColor: pdfRgb(0.75, 0.75, 0.75),
          borderWidth: 0.3,
        });
      }
      const code = codes.get(text)!;
      const quiet = 10;
      const capH = lay.caption ? 4.0 : 0.0;
      const u = (lay.lw - 2) / (code.bits.length + 2 * quiet);
      const barH = Math.max(6.0, (lay.lh - 2 - capH) * 0.8);
      const ox = x + 1 + quiet * u;
      const oy = y + capH + (lay.lh - capH - barH) / 2;
      for (const [start, ln] of bitRuns(code.bits)) {
        page.drawRectangle({
          x: (ox + start * u) * MM_TO_PT,
          y: oy * MM_TO_PT,
          width: ln * u * MM_TO_PT + 0.03,
          height: barH * MM_TO_PT,
          color: pdfRgb(0, 0, 0),
        });
      }
      if (lay.caption) {
        const sz = Math.min(9, Math.max(5, lay.lw / 9));
        let t = code.text;
        while (t && font.widthOfTextAtSize(t, sz) > (lay.lw - 2) * MM_TO_PT) t = t.slice(0, -1);
        if (t !== code.text && t.length > 3) t = t.slice(0, -1) + "...";
        const tw = font.widthOfTextAtSize(t, sz);
        page.drawText(t, { x: (x + lay.lw / 2) * MM_TO_PT - tw / 2, y: (y + 1.2) * MM_TO_PT, size: sz, font, color: pdfRgb(0, 0, 0) });
      }
    });
    const pdfBytes = await pdf.save();
    return new FileOut(new Blob([pdfBytes as BlobPart], { type: "application/pdf" }), "barcode-labels.pdf", {
      labels: labels.length,
      pages,
      pageSize: lay.page,
      labelSizeMm: `${pyFixed(lay.lw, 0)} x ${pyFixed(lay.lh, 0)}`,
      type: kind,
      distinctCodes: items.length,
    });
  },
});
