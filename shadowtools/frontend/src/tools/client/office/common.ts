import type { ToolParams } from "../shared/params";
/* Shared OOXML/ODF/RTF helpers, ZIP security checks, block IR & DOCX writer for document-office-tools. */
import { zipSync } from "fflate";
import JSZip from "jszip";
import { FileOut, TextOut, type ReportData } from "../shared/report";
import { asciiName, asciiStem, needInputs as needInputsRaw, type UploadedFile } from "../shared/tabular";
import { khOffice } from "./kh";
import { xErr } from "../shared/xkit";
import { runtimeT } from "@/i18n/runtime";

/** needInputs with the file-type label in the page language. */
export const needInputs = (files: File[], nMin: number, nMax: number, accept: string[] | "*", label = "file"): Promise<UploadedFile[]> =>
  needInputsRaw(files, nMin, nMax, accept, khOffice(label));

export type OfficeHandler = (p: ToolParams, files: File[]) => FileOut | ReportData | TextOut | Promise<FileOut | ReportData | TextOut>;

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const ODT_MIME = "application/vnd.oasis.opendocument.text";
const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";
const ODP_MIME = "application/vnd.oasis.opendocument.presentation";

export const ODF_MIMES: Record<string, string> = { odt: ODT_MIME, ods: ODS_MIME, odp: ODP_MIME };

const MAX_XML_BYTES = 100 * 1024 * 1024;
const CTRL_BAD = /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g;

export function xmlText(s: string, limit = 1_000_000): string {
  return s.replace(CTRL_BAD, "").slice(0, limit);
}

export function escXml(s: string): string {
  return xmlText(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function stemOf(name: string, def = "document"): string {
  return asciiStem(name, def);
}

export function safeLink(url: string | null | undefined): string | null {
  const u = (url ?? "").trim();
  if (!u || u.length > 2000 || /[\x00-\x20]/.test(u)) return null;
  return /^(https?:\/\/|mailto:)/i.test(u) ? u : null;
}

export function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let i = 2;
  while (used.has(`${stem}-${i}${ext}`)) i++;
  const out = `${stem}-${i}${ext}`;
  used.add(out);
  return out;
}

export async function openOfficeZip(data: Uint8Array, kind: string): Promise<JSZip> {
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) {
    throw xErr("INVALID_OFFICE", runtimeT("engineErrors.office.thisFileIsNotA", { kind }));
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw xErr("INVALID_OFFICE", runtimeT("engineErrors.office.thisFileIsDamagedAnd", { kind }));
  }
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  if (names.length > 10000) throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.office.theDocumentContainsTooMany"));
  for (const n of names) {
    if (n.includes("..") || n.startsWith("/") || n.includes("\\")) {
      throw xErr("UNSAFE_DOCUMENT", runtimeT("engineErrors.office.thisDocumentContainsUnsafeFile"));
    }
    if (/vbaProject\.bin$/i.test(n)) {
      throw xErr("MACROS_NOT_ALLOWED", runtimeT("engineErrors.office.macroEnabledDocumentsAreRejected"));
    }
  }
  const reqPart: Record<string, string> = {
    docx: "word/document.xml",
    xlsx: "xl/workbook.xml",
    pptx: "ppt/presentation.xml",
    odt: "content.xml",
    ods: "content.xml",
    odp: "content.xml",
  };
  if (reqPart[kind] && !names.some((n) => n.toLowerCase() === reqPart[kind])) {
    throw xErr("INVALID_OFFICE", runtimeT("engineErrors.office.thisFileDoesNotAppear", { kind }));
  }
  return zip;
}

export async function readZipBytes(zip: JSZip, name: string, max = MAX_XML_BYTES): Promise<Uint8Array> {
  const f = zip.file(name);
  if (!f) throw xErr("INVALID_OFFICE", runtimeT("engineErrors.office.missingRequiredPart", { name }));
  const bytes = await f.async("uint8array");
  if (bytes.length > max) throw xErr("DOCUMENT_TOO_LARGE", runtimeT("engineErrors.office.documentPartExceedsSizeLimit"));
  if (name.toLowerCase().endsWith(".xml") || name.toLowerCase().endsWith(".rels")) {
    const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 4096));
    if (/<!DOCTYPE\b|<!ENTITY\b/i.test(head)) {
      throw xErr("UNSAFE_DOCUMENT", runtimeT("engineErrors.office.xmlExternalEntitiesAndDoctype"));
    }
  }
  return bytes;
}

export function parseXmlDoc(xml: Uint8Array | string): Document {
  const text = typeof xml === "string" ? xml : new TextDecoder("utf-8", { fatal: false }).decode(xml);
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw xErr("UNSAFE_DOCUMENT", runtimeT("engineErrors.office.aPartOfThisDocument"));
  }
  return doc;
}

export function rasterInfo(blob: Uint8Array): { bytes: Uint8Array; ext: "png" | "jpg" | "gif"; w: number; h: number } | null {
  if (blob.length >= 24 && blob[0] === 0x89 && blob[1] === 0x50 && blob[2] === 0x4e && blob[3] === 0x47) {
    const dv = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
    return { bytes: blob, ext: "png", w: dv.getUint32(16, false), h: dv.getUint32(20, false) };
  }
  if (blob.length >= 10 && blob[0] === 0x47 && blob[1] === 0x49 && blob[2] === 0x46) {
    const dv = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
    return { bytes: blob, ext: "gif", w: dv.getUint16(6, true), h: dv.getUint16(8, true) };
  }
  if (blob.length >= 4 && blob[0] === 0xff && blob[1] === 0xd8 && blob[2] === 0xff) {
    let i = 2;
    while (i + 9 < blob.length) {
      if (blob[i] !== 0xff) break;
      const m = blob[i + 1];
      if (m === 0xd9 || m === 0xda) break;
      const len = (blob[i + 2] << 8) | blob[i + 3];
      if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb)) {
        const h = (blob[i + 5] << 8) | blob[i + 6];
        const w = (blob[i + 7] << 8) | blob[i + 8];
        return { bytes: blob, ext: "jpg", w, h };
      }
      i += 2 + Math.max(2, len);
    }
    return { bytes: blob, ext: "jpg", w: 400, h: 300 };
  }
  return null;
}

export function buildZipMap(members: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const rec: Record<string, Uint8Array> = {};
  for (const m of members) rec[m.name] = m.data;
  return zipSync(rec, { level: 6 });
}

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: string | null;
  br?: boolean;
}

export type Block =
  | { type: "para"; runs: Run[]; kind: string; level: number; ordered: boolean }
  | { type: "table"; rows: Run[][][]; header: boolean }
  | { type: "img"; bytes: Uint8Array; ext: "png" | "jpg" | "gif"; alt: string; width: number; height: number };

export class Budget {
  chars = 0;
  blocks = 0;
  imgBytes = 0;
  skippedImages = 0;
  block(chars = 0): void {
    this.blocks++;
    this.chars += chars;
    if (this.blocks > 50_000 || this.chars > 10_000_000) {
      throw xErr("DOCUMENT_TOO_LARGE", runtimeT("engineErrors.office.thisDocumentIsTooLarge"));
    }
  }
  image(bytesLen: number): boolean {
    if (this.imgBytes + bytesLen > 40 * 1024 * 1024) {
      this.skippedImages++;
      return false;
    }
    this.imgBytes += bytesLen;
    return true;
  }
}

function blockText(b: Block): string {
  if (b.type === "para") return b.runs.map((r) => (r.br ? "\n" : r.text)).join("");
  if (b.type === "table") return b.rows.map((r) => r.map((c) => c.map((x) => x.text).join("")).join(" ")).join(" ");
  return "";
}

export function countWords(blocks: Block[]): number {
  let n = 0;
  for (const b of blocks) {
    const s = blockText(b).trim();
    if (s) n += s.split(/\s+/).length;
  }
  return n;
}

export function writeTxt(blocks: Block[], tables = true, blankLines = true): string {
  const out: string[] = [];
  const counters = new Map<number, number>();
  let prevLi = false;
  for (const b of blocks) {
    const isLi = b.type === "para" && b.kind === "li";
    if (!isLi) {
      counters.clear();
      if (prevLi && blankLines) out.push("");
    }
    prevLi = isLi;
    if (b.type === "para") {
      if (b.kind === "li") {
        const lvl = Math.min(b.level, 8);
        for (const k of [...counters.keys()]) if (k > lvl) counters.delete(k);
        let prefix = "- ";
        if (b.ordered) {
          const next = (counters.get(lvl) ?? 0) + 1;
          counters.set(lvl, next);
          prefix = `${next}. `;
        }
        out.push(`${"  ".repeat(lvl)}${prefix}${b.runs.map((r) => (r.br ? "\n" : r.text)).join("")}`);
        continue;
      }
      if (b.kind === "hr") out.push("-".repeat(20));
      else if (b.kind === "pagebreak") out.push("");
      else out.push(b.runs.map((r) => (r.br ? "\n" : r.text)).join(""));
    } else if (b.type === "table" && tables) {
      for (const row of b.rows) {
        out.push(row.map((c) => c.map((r) => (r.br ? " " : r.text)).join("")).join("\t"));
      }
    }
    if (blankLines && !(b.type === "para" && b.kind === "li")) out.push("");
  }
  let text = out.join("\n");
  if (blankLines) text = text.replace(/\n{3,}/g, "\n\n");
  return `${text.replace(/^\n+|\n+$/g, "")}\n`;
}

export function asciiSafe(name: string): string {
  return asciiName(name);
}

export async function readCoreProps(zip: JSZip, fields: Array<[string, string]>, utcSuffix = ""): Promise<Record<string, string | number>> {
  const f = zip.file("docProps/core.xml");
  if (!f) return {};
  const doc = parseXmlDoc(await readZipBytes(zip, "docProps/core.xml"));
  const out: Record<string, string | number> = {};
  const els = Array.from(doc.getElementsByTagName("*"));
  for (const [xmlLocal, outKey] of fields) {
    const el = els.find((e) => e.localName === xmlLocal);
    const raw = (el?.textContent ?? "").trim();
    if (!raw) continue;
    if (xmlLocal === "revision" && /^\d+$/.test(raw)) {
      const n = Number(raw);
      if (n !== 0) out[outKey] = n;
    } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(raw)) {
      out[outKey] = raw.slice(0, 19).replace("T", " ") + utcSuffix;
    } else {
      out[outKey] = raw;
    }
  }
  return out;
}
