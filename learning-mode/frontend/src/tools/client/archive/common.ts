/* Shared binary/archive helpers for file-archive-tools (port of file_common.py). */
import JSZip from "jszip";
import pako from "pako";
import { FileOut, TextOut } from "../shared/report";
import { asciiName, asciiStem, decodeText } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { runtimeT } from "@/i18n/runtime";

export const MAX_UNCOMPRESSED = 64 * 1024 * 1024;
export const MAX_ENTRIES = 2000;
export const MAX_RATIO = 100;
const RATIO_FLOOR = 1024 * 1024;

export interface ArchiveMember {
  name: string;
  data: Uint8Array | null; // null = folder
}

const MIME_MAP: Record<string, string> = {
  ".txt": "text/plain",
  ".log": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".tsv": "text/tab-separated-values",
  ".json": "application/json",
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".tgz": "application/gzip",
  ".tar": "application/x-tar",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".bin": "application/octet-stream",
};

const TEXT_MIMES = new Set([
  "application/json",
  "application/xml",
  "application/sql",
  "application/yaml",
  "application/toml",
  "image/svg+xml",
]);

export function extOf(name: string): string {
  const base = (name || "").replace(/\\/g, "/").split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot).toLowerCase() : "";
}

export function safeMime(filename: string): string {
  return MIME_MAP[extOf(filename)] ?? "application/octet-stream";
}

export function showName(name: string): string {
  const base = (name || "file").replace(/\\/g, "/").split("/").pop() || "file";
  let out = "";
  for (let i = 0; i < base.length && out.length < 200; i++) {
    const c = base.charCodeAt(i);
    out += c < 32 || c === 127 ? "_" : base[i];
  }
  return out || "file";
}

export function humanSize(n: number): string {
  let v = n;
  for (const unit of ["B", "KB", "MB", "GB", "TB"]) {
    if (Math.abs(v) < 1024 || unit === "TB") {
      return unit === "B" ? `${Math.trunc(v)} B` : `${v.toFixed(2)} ${unit}`;
    }
    v /= 1024;
  }
  return `${v.toFixed(2)} TB`;
}

export function ratioText(raw: number, packed: number): number {
  return Math.round((raw / Math.max(packed, 1)) * 100) / 100;
}

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c ^= data[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function smartFileOrText(
  bytes: Uint8Array,
  filename: string,
  mime: string,
  meta: Record<string, unknown>,
  preferBinary = false,
): TextOut | FileOut {
  const isText = !preferBinary && (mime.startsWith("text/") || TEXT_MIMES.has(mime));
  if (isText) {
    const [decoded] = decodeText(bytes, "utf-8");
    return new TextOut(decoded, filename, mime, meta);
  }
  return new FileOut(new Blob([bytes.slice().buffer], { type: mime }), filename, meta);
}

// ----------------------------------------------------------------------------- path hygiene
export function cleanSegment(seg: string, preserveUnicode = false): string {
  const cleaned = seg
    .replace(preserveUnicode ? /\p{C}/gu : /[^\x20-\x7e]/g, "_")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  return [...cleaned].slice(0, 80).join("") || "item";
}

function isJunkPath(path: string): boolean {
  const parts = path.split("/");
  if (parts.includes("__MACOSX")) return true;
  const leaf = parts[parts.length - 1];
  return leaf.startsWith("._") || leaf.toLowerCase() === ".ds_store" || leaf.toLowerCase() === "thumbs.db";
}

function cleanMemberPath(raw: string, preserveUnicode = false): string {
  const s = raw.replace(/\\/g, "/").replace(/\x00/g, "");
  if (s.startsWith("/") || /^[A-Za-z]:/.test(s)) {
    throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theArchiveContainsAnUnsafe"));
  }
  const parts = s.split("/").filter((p) => p !== "" && p !== ".");
  if (parts.includes("..")) {
    throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theArchiveTriesToWrite"));
  }
  if (!parts.length) {
    throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theArchiveContainsAnEmpty"));
  }
  return parts.map((part) => cleanSegment(part, preserveUnicode)).join("/");
}

export function uniqueMemberName(path: string, used: Set<string>): string {
  const slash = path.lastIndexOf("/");
  const dir = slash === -1 ? "" : path.slice(0, slash + 1);
  const leaf = slash === -1 ? path : path.slice(slash + 1);
  const dot = leaf.lastIndexOf(".");
  const stem = dot > 0 ? leaf.slice(0, dot) : leaf;
  const ext = dot > 0 ? leaf.slice(dot) : "";
  let cand = path;
  let n = 1;
  while (used.has(cand.toLowerCase())) {
    n++;
    cand = `${dir}${stem} (${n})${ext}`;
  }
  used.add(cand.toLowerCase());
  return cand;
}

export function membersSummary(members: ArchiveMember[]): Record<string, unknown> {
  const files = members.filter((m) => m.data !== null);
  const preview = files.slice(0, 8).map((m) => (m.name.length <= 40 ? m.name : `${m.name.slice(0, 37)}...`));
  const bytes = files.reduce((s, m) => s + (m.data?.length ?? 0), 0);
  return { files: files.length, folders: members.length - files.length, bytes, preview };
}

export function findArchiveMember(members: ArchiveMember[], entry: string, preserveUnicode = false): ArchiveMember {
  let wanted = "";
  try {
    wanted = cleanMemberPath(entry, preserveUnicode).toLowerCase();
  } catch {
    throw xErr("ENTRY_NOT_FOUND", runtimeT("engineErrors.archive.thatEntryNameIsNot"));
  }
  const m = members.find((x) => x.data !== null && x.name.toLowerCase() === wanted);
  if (!m) throw xErr("ENTRY_NOT_FOUND", runtimeT("engineErrors.archive.noFileWithThatName"));
  return m;
}

// ----------------------------------------------------------------------------- ZIP
export interface ZipCdEntry {
  filename: string;
  isDir: boolean;
  fileSize: number;
  compressSize: number;
  compressType: number;
  flagBits: number;
  crc32: number;
  dateTime: [number, number, number, number, number, number];
  externalAttr: number;
  createSystem: number;
  problem: string | null;
}

export function isZipBytes(b: Uint8Array): boolean {
  return b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05);
}

export function isGzipBytes(b: Uint8Array): boolean {
  return b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b;
}

export function isTarBytes(b: Uint8Array): boolean {
  if (b.length < 512) return false;
  const magic = new TextDecoder("latin1").decode(b.subarray(257, 263));
  return magic.startsWith("ustar");
}

function u16(b: Uint8Array, off: number): number {
  return b[off] | (b[off + 1] << 8);
}

function u32(b: Uint8Array, off: number): number {
  return (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;
}

function zipEntryProblem(e: { filename: string; flagBits: number; externalAttr: number; createSystem: number }): string | null {
  if (e.flagBits & 0x1) return "password protected";
  if (e.createSystem === 3) {
    const mode = (e.externalAttr >>> 16) & 0o170000;
    if (mode === 0o120000) return "symbolic link";
    if (mode !== 0 && mode !== 0o100000 && mode !== 0o040000) return "special file";
  }
  const s = e.filename.replace(/\\/g, "/");
  if (s.startsWith("/") || /^[A-Za-z]:/.test(s)) return "absolute path";
  if (s.split("/").includes("..")) return "parent directory traversal ('..')";
  return null;
}

export function inspectZipCentralDir(data: Uint8Array): { entries: ZipCdEntry[]; comment: string } {
  if (!isZipBytes(data)) throw xErr("NOT_ZIP", runtimeT("engineErrors.archive.thisFileIsNotA"));
  let eocd = -1;
  const startMin = Math.max(0, data.length - 65557);
  for (let i = data.length - 22; i >= startMin; i--) {
    if (data[i] === 0x50 && data[i + 1] === 0x4b && data[i + 2] === 0x05 && data[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw xErr("ARCHIVE_INVALID", runtimeT("engineErrors.archive.thisZipArchiveIsDamaged"));
  const cdSize = u32(data, eocd + 12);
  const cdOff = u32(data, eocd + 16);
  const commentLen = u16(data, eocd + 20);
  const comment = new TextDecoder("utf-8", { fatal: false }).decode(data.subarray(eocd + 22, eocd + 22 + commentLen)).slice(0, 300);
  if (cdOff + cdSize > eocd) throw xErr("ARCHIVE_INVALID", runtimeT("engineErrors.archive.thisZipArchiveIsDamaged"));

  const entries: ZipCdEntry[] = [];
  let p = cdOff;
  const cdEnd = cdOff + cdSize;
  const td = new TextDecoder("utf-8", { fatal: false });
  while (p + 46 <= cdEnd) {
    if (u32(data, p) !== 0x02014b50) break;
    const versionMade = u16(data, p + 4);
    const createSystem = versionMade >> 8;
    const flagBits = u16(data, p + 8);
    const compressType = u16(data, p + 10);
    const mTime = u16(data, p + 12);
    const mDate = u16(data, p + 14);
    const crc = u32(data, p + 16);
    const compressSize = u32(data, p + 20);
    const fileSize = u32(data, p + 24);
    const fnLen = u16(data, p + 28);
    const exLen = u16(data, p + 30);
    const cmLen = u16(data, p + 32);
    const externalAttr = u32(data, p + 38);
    const fnBytes = data.subarray(p + 46, p + 46 + fnLen);
    const filename = td.decode(fnBytes);
    const yr = ((mDate >> 9) & 0x7f) + 1980;
    const mo = (mDate >> 5) & 0x0f;
    const dy = mDate & 0x1f;
    const hr = (mTime >> 11) & 0x1f;
    const mn = (mTime >> 5) & 0x3f;
    const sc = (mTime & 0x1f) * 2;
    const isDir = filename.endsWith("/");
    const problem = zipEntryProblem({ filename, flagBits, externalAttr, createSystem });
    entries.push({
      filename,
      isDir,
      fileSize,
      compressSize,
      compressType,
      flagBits,
      crc32: crc,
      dateTime: [yr, mo, dy, hr, mn, sc],
      externalAttr,
      createSystem,
      problem,
    });
    if (entries.length > 100_000) throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.archive.thisZipListsTooMany"));
    p += 46 + fnLen + exLen + cmLen;
  }
  return { entries, comment };
}

export async function readZipMembers(data: Uint8Array, skipJunk = true): Promise<ArchiveMember[]> {
  const { entries } = inspectZipCentralDir(data);
  if (entries.length > MAX_ENTRIES) {
    throw xErr(
      "ARCHIVE_TOO_LARGE",
      runtimeT("engineErrors.archive.thisArchiveIsLargerThan2", {
        US: MAX_ENTRIES.toLocaleString("en-US"),
        MAX_UNCOMPRESSED: MAX_UNCOMPRESSED / 1048576,
      }),
    );
  }
  for (const e of entries) {
    if (e.flagBits & 0x1) {
      throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.passwordProtectedEntriesInsideZip"));
    }
    if (e.problem) {
      throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theZipEntryContainsAn", { problem: e.problem }));
    }
  }
  let zf: JSZip;
  try {
    zf = await JSZip.loadAsync(data);
  } catch {
    throw xErr("ARCHIVE_INVALID", runtimeT("engineErrors.archive.thisZipArchiveIsDamaged"));
  }
  const out: ArchiveMember[] = [];
  const used = new Set<string>();
  let budget = MAX_UNCOMPRESSED;
  for (const e of entries) {
    const clean = cleanMemberPath(e.filename, true);
    const junk = skipJunk && (isJunkPath(clean) || isJunkPath(e.filename.replace(/\\/g, "/")));
    if (e.isDir) {
      if (!used.has(clean.toLowerCase()) && !junk) {
        used.add(clean.toLowerCase());
        out.push({ name: clean, data: null });
      }
      continue;
    }
    if (e.fileSize > budget)
      throw xErr(
        "ARCHIVE_TOO_LARGE",
        runtimeT("engineErrors.archive.thisArchiveIsLargerThan", { MAX_UNCOMPRESSED: MAX_UNCOMPRESSED / 1048576 }),
      );
    const entryObj = zf.file(e.filename);
    if (!entryObj) continue;
    const raw = await entryObj.async("uint8array");
    if (raw.length > budget || raw.length > MAX_UNCOMPRESSED)
      throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.archive.theExtractedArchiveExceedsSize"));
    budget -= raw.length;
    if (junk) continue;
    out.push({ name: uniqueMemberName(clean, used), data: raw });
  }
  return out;
}

export async function buildZipBytes(members: ArchiveMember[], level = 6): Promise<Uint8Array> {
  const zip = new JSZip();
  const epoch = new Date(Date.UTC(1980, 0, 1, 0, 0, 0));
  const opts: JSZip.JSZipFileOptions =
    level > 0 ? { date: epoch, compression: "DEFLATE", compressionOptions: { level } } : { date: epoch, compression: "STORE" };
  for (const m of members) {
    if (m.data === null) {
      zip.folder(m.name);
    } else {
      zip.file(m.name, m.data, opts);
    }
  }
  return zip.generateAsync({ type: "uint8array", ...opts });
}

// ----------------------------------------------------------------------------- GZIP & TAR
export function inflateGzipBytes(data: Uint8Array, maxOut = MAX_UNCOMPRESSED): Uint8Array {
  if (!isGzipBytes(data)) {
    throw xErr("NOT_GZIP", runtimeT("engineErrors.archive.thisFileIsNotGzip"));
  }
  try {
    const out = pako.ungzip(data);
    if (out.length > maxOut) throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.archive.thisGzipFileExpandsPast"));
    if (out.length > RATIO_FLOOR && out.length / Math.max(data.length, 1) > MAX_RATIO) {
      throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theArchiveExpandsFarMore"));
    }
    return out;
  } catch (e) {
    if (typeof (e as { code?: unknown })?.code === "string") throw e;
    throw xErr("ARCHIVE_INVALID", runtimeT("engineErrors.archive.thisGzipFileIsDamaged"));
  }
}

export function gzipBytes(data: Uint8Array, level = 6): Uint8Array {
  return pako.gzip(data, { level: Math.max(1, Math.min(9, level)) as 1 | 6 | 9 });
}

function readTarStr(buf: Uint8Array, off: number, len: number): string {
  let end = off;
  while (end < off + len && buf[end] !== 0) end++;
  return new TextDecoder("utf-8", { fatal: false }).decode(buf.subarray(off, end));
}

function readTarOctal(buf: Uint8Array, off: number, len: number): number {
  const s = readTarStr(buf, off, len).trim();
  if (!s) return 0;
  return Number.parseInt(s, 8) || 0;
}

export function readTarMembers(data: Uint8Array, skipJunk = true): ArchiveMember[] {
  let tar: Uint8Array;
  if (isGzipBytes(data)) {
    tar = inflateGzipBytes(data);
  } else if (isTarBytes(data)) {
    tar = data;
  } else {
    throw xErr("NOT_TAR", runtimeT("engineErrors.archive.thisFileIsNotA2"));
  }
  const out: ArchiveMember[] = [];
  const used = new Set<string>();
  let budget = MAX_UNCOMPRESSED;
  let count = 0;
  let pos = 0;
  let paxPath: string | null = null;
  let gnuLongName: string | null = null;

  while (pos + 512 <= tar.length) {
    const hdr = tar.subarray(pos, pos + 512);
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (hdr[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const rawName = readTarStr(hdr, 0, 100);
    const size = readTarOctal(hdr, 124, 12);
    const typeFlag = String.fromCharCode(hdr[156] || 48);
    const prefix = readTarStr(hdr, 345, 155);
    pos += 512;
    const blocks = Math.ceil(size / 512) * 512;
    const payload = tar.subarray(pos, pos + size);
    if (pos + size > tar.length) throw xErr("ARCHIVE_INVALID", runtimeT("engineErrors.archive.thisArchiveIsDamagedAnd"));
    pos += blocks;

    if (typeFlag === "x") {
      // PAX extended header
      const paxText = new TextDecoder("utf-8", { fatal: false }).decode(payload);
      for (const ln of paxText.split("\n")) {
        const sp = ln.indexOf(" ");
        if (sp !== -1 && ln.slice(sp + 1).startsWith("path=")) {
          paxPath = ln.slice(sp + 6);
        }
      }
      continue;
    }
    if (typeFlag === "L") {
      gnuLongName = new TextDecoder("utf-8", { fatal: false }).decode(payload).replace(/\x00+$/, "");
      continue;
    }
    if (typeFlag === "g" || typeFlag === "X") continue;

    count++;
    if (count > MAX_ENTRIES) throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.archive.moreThanEntriesInArchive", { MAX_ENTRIES }));
    if (typeFlag === "1" || typeFlag === "2") {
      throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theArchiveContainsASymbolic"));
    }
    if (typeFlag !== "0" && typeFlag !== "\x00" && typeFlag !== "5") {
      throw xErr("UNSAFE_ARCHIVE", runtimeT("engineErrors.archive.theArchiveContainsASpecial"));
    }

    const combined = gnuLongName ?? paxPath ?? (prefix ? `${prefix}/${rawName}` : rawName);
    paxPath = null;
    gnuLongName = null;
    const name = cleanMemberPath(combined);

    if (typeFlag === "5") {
      if (!used.has(name.toLowerCase()) && !(skipJunk && isJunkPath(name))) {
        used.add(name.toLowerCase());
        out.push({ name, data: null });
      }
      continue;
    }
    if (size > budget) throw xErr("ARCHIVE_TOO_LARGE", runtimeT("engineErrors.archive.theArchiveExpandsPastThe"));
    budget -= size;
    if (skipJunk && isJunkPath(name)) continue;
    out.push({ name: uniqueMemberName(name, used), data: new Uint8Array(payload) });
  }
  return out;
}

function writeOctal(dst: Uint8Array, off: number, len: number, val: number): void {
  const s = val.toString(8).padStart(len - 1, "0");
  const te = new TextEncoder().encode(s.slice(-(len - 1)));
  dst.set(te, off);
  dst[off + len - 1] = 0;
}

export function buildTarGzBytes(members: ArchiveMember[], level = 6): Uint8Array {
  const blocks: Uint8Array[] = [];
  const te = new TextEncoder();
  for (const m of members) {
    const hdr = new Uint8Array(512);
    let pathBytes = te.encode(m.name);
    if (pathBytes.length > 100) pathBytes = pathBytes.subarray(0, 100);
    hdr.set(pathBytes, 0);
    writeOctal(hdr, 100, 8, m.data === null ? 0o755 : 0o644);
    writeOctal(hdr, 108, 8, 0);
    writeOctal(hdr, 116, 8, 0);
    writeOctal(hdr, 124, 12, m.data === null ? 0 : m.data.length);
    writeOctal(hdr, 136, 12, 0);
    hdr.fill(0x20, 148, 156);
    hdr[156] = m.data === null ? 53 : 48; // '5' : '0'
    hdr.set(te.encode("ustar\0"), 257);
    hdr.set(te.encode("00"), 263);
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += hdr[i];
    const chk = sum.toString(8).padStart(6, "0");
    hdr.set(te.encode(chk), 148);
    hdr[154] = 0;
    hdr[155] = 0x20;
    blocks.push(hdr);
    if (m.data !== null && m.data.length > 0) {
      const padded = Math.ceil(m.data.length / 512) * 512;
      const body = new Uint8Array(padded);
      body.set(m.data);
      blocks.push(body);
    }
  }
  blocks.push(new Uint8Array(1024));
  const total = blocks.reduce((s, b) => s + b.length, 0);
  const tar = new Uint8Array(total);
  let pos = 0;
  for (const b of blocks) {
    tar.set(b, pos);
    pos += b.length;
  }
  return gzipBytes(tar, level);
}

export { asciiName, asciiStem };
