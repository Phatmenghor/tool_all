import type { ToolParams } from "../shared/params";
/* File inspection, checksums & comparison tools (port of file_inspect.py). */
import { blake2b } from "@noble/hashes/blake2.js";
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { sha3_256 } from "@noble/hashes/sha3.js";
import pako from "pako";
import { TextOut } from "../shared/report";
import { splitLines } from "../shared/py";
import { asciiStem, decodeText, looksBinary, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import {
  crc32,
  extOf,
  humanSize,
  inspectZipCentralDir,
  isGzipBytes,
  isTarBytes,
  isZipBytes,
  ratioText,
  readTarMembers,
  showName,
} from "./common";
import { archiveLabel } from "./kh";
import { runtimeT } from "@/i18n/runtime";

const ANY = "*" as const;
const HASH_LABELS: Record<string, string> = {
  md5: "MD5",
  sha1: "SHA-1",
  sha256: "SHA-256",
  sha512: "SHA-512",
  "sha3-256": "SHA3-256",
  blake2b: "BLAKE2b",
  crc32: "CRC32",
};
const MAX_HEX_BYTES = 256 * 1024;
const MAX_DIFF_LINES = 3000;

function toHex(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
  return s;
}

function digestBytes(algo: string, data: Uint8Array): string {
  switch (algo) {
    case "crc32":
      return crc32(data).toString(16).padStart(8, "0");
    case "md5":
      return toHex(md5(data));
    case "sha1":
      return toHex(sha1(data));
    case "sha256":
      return toHex(sha256(data));
    case "sha512":
      return toHex(sha512(data));
    case "sha3-256":
      return toHex(sha3_256(data));
    case "blake2b":
      return toHex(blake2b(data, { dkLen: 64 }));
    default:
      throw xErr("INVALID_OPTION", runtimeT("engineErrors.archive.unsupportedAlgorithm", { algo }));
  }
}

// ----------------------------------------------------------------------------- detection
const SIGS: Array<[number, number[], string, string, string[], string]> = [
  [0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "PNG image", "image/png", [".png"], "image"],
  [0, [0xff, 0xd8, 0xff], "JPEG image", "image/jpeg", [".jpg", ".jpeg", ".jpe"], "image"],
  [0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], "GIF image", "image/gif", [".gif"], "image"],
  [0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], "GIF image", "image/gif", [".gif"], "image"],
  [0, [0x49, 0x49, 0x2a, 0x00], "TIFF image", "image/tiff", [".tif", ".tiff"], "image"],
  [0, [0x4d, 0x4d, 0x00, 0x2a], "TIFF image", "image/tiff", [".tif", ".tiff"], "image"],
  [0, [0x00, 0x00, 0x01, 0x00], "ICO icon", "image/x-icon", [".ico"], "image"],
  [0, [0x38, 0x42, 0x50, 0x53], "Photoshop document", "image/vnd.adobe.photoshop", [".psd"], "image"],
  [0, [0x25, 0x50, 0x44, 0x46, 0x2d], "PDF document", "application/pdf", [".pdf"], "document"],
  [0, [0x7b, 0x5c, 0x72, 0x74, 0x66], "Rich Text document", "application/rtf", [".rtf"], "document"],
  [
    0,
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1],
    "Legacy Microsoft Office file (Word / Excel / PowerPoint 97-2003)",
    "application/x-ole-storage",
    [".doc", ".xls", ".ppt", ".msi", ".msg"],
    "document",
  ],
  [0, [0x1f, 0x8b], "Gzip-compressed data", "application/gzip", [".gz", ".tgz"], "archive"],
  [0, [0x42, 0x5a, 0x68], "Bzip2-compressed data", "application/x-bzip2", [".bz2"], "archive"],
  [0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00], "XZ-compressed data", "application/x-xz", [".xz"], "archive"],
  [0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], "7-Zip archive", "application/x-7z-compressed", [".7z"], "archive"],
  [0, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07], "RAR archive", "application/vnd.rar", [".rar"], "archive"],
  [0, [0x28, 0xb5, 0x2f, 0xfd], "Zstandard-compressed data", "application/zstd", [".zst"], "archive"],
  [257, [0x75, 0x73, 0x74, 0x61, 0x72], "TAR archive", "application/x-tar", [".tar"], "archive"],
  [
    0,
    [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00],
    "SQLite database",
    "application/vnd.sqlite3",
    [".sqlite", ".sqlite3", ".db", ".db3"],
    "database",
  ],
  [
    0,
    [0x7f, 0x45, 0x4c, 0x46],
    "Linux / Unix executable (ELF)",
    "application/x-executable",
    [".elf", ".so", ".o", ".bin", ".out"],
    "executable",
  ],
  [0, [0xfe, 0xed, 0xfa, 0xce], "macOS executable (Mach-O)", "application/x-mach-binary", [".dylib", ".o", ".bin"], "executable"],
  [0, [0xfe, 0xed, 0xfa, 0xcf], "macOS executable (Mach-O)", "application/x-mach-binary", [".dylib", ".o", ".bin"], "executable"],
  [0, [0xce, 0xfa, 0xed, 0xfe], "macOS executable (Mach-O)", "application/x-mach-binary", [".dylib", ".o", ".bin"], "executable"],
  [0, [0xcf, 0xfa, 0xed, 0xfe], "macOS executable (Mach-O)", "application/x-mach-binary", [".dylib", ".o", ".bin"], "executable"],
  [
    0,
    [0x4d, 0x5a],
    "Windows program (EXE / DLL)",
    "application/vnd.microsoft.portable-executable",
    [".exe", ".dll", ".sys", ".scr"],
    "executable",
  ],
  [0, [0x49, 0x44, 0x33], "MP3 audio", "audio/mpeg", [".mp3"], "audio"],
  [0, [0xff, 0xfb], "MP3 audio", "audio/mpeg", [".mp3"], "audio"],
  [0, [0xff, 0xf3], "MP3 audio", "audio/mpeg", [".mp3"], "audio"],
  [0, [0xff, 0xf2], "MP3 audio", "audio/mpeg", [".mp3"], "audio"],
  [0, [0x4f, 0x67, 0x67, 0x53], "Ogg media", "application/ogg", [".ogg", ".oga", ".ogv", ".opus"], "audio"],
  [0, [0x66, 0x4c, 0x61, 0x43], "FLAC audio", "audio/flac", [".flac"], "audio"],
  [0, [0x4d, 0x54, 0x68, 0x64], "MIDI music", "audio/midi", [".mid", ".midi"], "audio"],
  [0, [0x1a, 0x45, 0xdf, 0xa3], "Matroska / WebM video", "video/x-matroska", [".mkv", ".webm", ".mka"], "video"],
  [0, [0x77, 0x4f, 0x46, 0x46], "WOFF font", "font/woff", [".woff"], "font"],
  [0, [0x77, 0x4f, 0x46, 0x32], "WOFF2 font", "font/woff2", [".woff2"], "font"],
  [0, [0x4f, 0x54, 0x54, 0x4f], "OpenType font", "font/otf", [".otf"], "font"],
  [0, [0x00, 0x01, 0x00, 0x00, 0x00], "TrueType font", "font/ttf", [".ttf"], "font"],
];

const TEXT_EXTS = new Set([
  ".txt",
  ".text",
  ".csv",
  ".tsv",
  ".json",
  ".md",
  ".markdown",
  ".log",
  ".xml",
  ".html",
  ".htm",
  ".svg",
  ".css",
  ".js",
  ".mjs",
  ".ts",
  ".py",
  ".java",
  ".c",
  ".h",
  ".cpp",
  ".sql",
  ".ini",
  ".cfg",
  ".conf",
  ".yml",
  ".yaml",
  ".toml",
  ".sh",
  ".bat",
  ".ps1",
  ".php",
  ".rb",
  ".go",
  ".rs",
  ".env",
  ".properties",
  ".srt",
  ".vtt",
  ".tex",
  ".rtf",
  ".diff",
  ".patch",
  ".gitignore",
]);

function startsAt(buf: Uint8Array, off: number, sig: number[]): boolean {
  if (buf.length < off + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (buf[off + i] !== sig[i]) return false;
  return true;
}

function utf8Ok(sample: Uint8Array): boolean {
  const td = new TextDecoder("utf-8", { fatal: true });
  for (let cut = 0; cut < 4; cut++) {
    try {
      td.decode(cut ? sample.subarray(0, Math.max(0, sample.length - cut)) : sample);
      return true;
    } catch {
      /* retry partial tail */
    }
  }
  return false;
}

function textKind(data: Uint8Array): [string, string, string[], string, Record<string, unknown>] | null {
  const head = data.subarray(0, 65536);
  const boms: Array<[number[], string]> = [
    [[0xef, 0xbb, 0xbf], "UTF-8 with BOM"],
    [[0xff, 0xfe, 0x00, 0x00], "UTF-32 LE"],
    [[0x00, 0x00, 0xfe, 0xff], "UTF-32 BE"],
    [[0xff, 0xfe], "UTF-16 LE"],
    [[0xfe, 0xff], "UTF-16 BE"],
  ];
  for (const [bom, enc] of boms) {
    if (startsAt(head, 0, bom)) return [`Text file (${enc})`, "text/plain", [".txt"], "text", { encoding: enc }];
  }
  for (let i = 0; i < Math.min(head.length, 8192); i++) if (head[i] === 0) return null;
  let enc: string;
  if (utf8Ok(head)) {
    enc = head.some((b) => b > 127) ? "UTF-8" : "ASCII";
  } else {
    let ctrl = 0;
    for (let i = 0; i < head.length; i++) if (head[i] < 9 || (head[i] > 13 && head[i] < 32)) ctrl++;
    if (ctrl > Math.max(8, Math.floor(head.length / 50))) return null;
    enc = "a legacy 8-bit encoding (probably Windows-1252)";
  }
  const sStr = new TextDecoder("utf-8", { fatal: false }).decode(head.subarray(0, 1200)).replace(/^[\ufeff \t\r\n]+/, "");
  const low = sStr.slice(0, 600).toLowerCase();
  let label = "Plain text";
  let mime = "text/plain";
  let exts = [".txt"];
  if (low.startsWith("<?xml")) {
    [label, mime, exts] = low.includes("<svg")
      ? ["SVG image (XML)", "image/svg+xml", [".svg"]]
      : ["XML document", "application/xml", [".xml"]];
  } else if (low.slice(0, 300).includes("<svg")) {
    [label, mime, exts] = ["SVG image", "image/svg+xml", [".svg"]];
  } else if (low.startsWith("<!doctype html") || low.startsWith("<html")) {
    [label, mime, exts] = ["HTML page", "text/html", [".html", ".htm"]];
  } else if ((sStr[0] === "{" || sStr[0] === "[") && data.length <= 5 * 1024 * 1024) {
    try {
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^\ufeff/, ""));
      [label, mime, exts] = ["JSON data", "application/json", [".json"]];
    } catch {
      /* plain text */
    }
  } else if (sStr.startsWith("#!")) {
    [label, mime, exts] = ["Script (starts with #!)", "text/x-script", [".sh", ".py", ".pl", ".rb"]];
  } else {
    const lines = new TextDecoder("utf-8", { fatal: false })
      .decode(head)
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .slice(0, 6);
    const commaCount = (l: string) => l.split(",").length - 1;
    const csvLike = lines.length >= 2 && commaCount(lines[0]) >= 1 && lines.every((l) => commaCount(l) === commaCount(lines[0]));
    if (csvLike) [label, mime, exts] = ["Comma-separated text (CSV)", "text/csv", [".csv"]];
  }
  return [label, mime, exts, "text", { encoding: enc }];
}

function detectFileType(name: string, data: Uint8Array): Record<string, unknown> {
  const head = data.subarray(0, 2048);
  const ascii4 = (a: number, b: number) => new TextDecoder("latin1").decode(head.subarray(a, b));
  let label: string | null = null;
  let mime = "application/octet-stream";
  let exts: string[] = [];
  let catalog = "unknown";
  let details: Record<string, unknown> = {};

  if (head.length >= 12 && ascii4(0, 4) === "RIFF" && ascii4(8, 12) === "WEBP") {
    [label, mime, exts, catalog] = ["WebP image", "image/webp", [".webp"], "image"];
  } else if (head.length >= 12 && ascii4(0, 4) === "RIFF" && ascii4(8, 12) === "WAVE") {
    [label, mime, exts, catalog] = ["WAV audio", "audio/wav", [".wav"], "audio"];
  } else if (head.length >= 12 && ascii4(0, 4) === "RIFF" && ascii4(8, 12) === "AVI ") {
    [label, mime, exts, catalog] = ["AVI video", "video/x-msvideo", [".avi"], "video"];
  } else if (head.length >= 12 && ascii4(4, 8) === "ftyp") {
    const brand = ascii4(8, 12);
    if (["heic", "heix", "mif1", "msf1", "hevc"].includes(brand))
      [label, mime, exts, catalog] = ["HEIC image", "image/heic", [".heic", ".heif"], "image"];
    else if (["M4A ", "M4B "].includes(brand)) [label, mime, exts, catalog] = ["M4A audio", "audio/mp4", [".m4a", ".m4b"], "audio"];
    else if (brand === "qt  ") [label, mime, exts, catalog] = ["QuickTime video", "video/quicktime", [".mov"], "video"];
    else [label, mime, exts, catalog] = ["MP4 video", "video/mp4", [".mp4", ".m4v", ".3gp"], "video"];
  } else if (
    head.length >= 14 &&
    head[0] === 0x42 &&
    head[1] === 0x4d &&
    head[6] === 0 &&
    head[7] === 0 &&
    head[8] === 0 &&
    head[9] === 0
  ) {
    [label, mime, exts, catalog] = ["BMP image", "image/bmp", [".bmp"], "image"];
  } else if (startsAt(head, 0, [0xca, 0xfe, 0xba, 0xbe])) {
    const val = head.length >= 8 ? ((head[4] << 24) | (head[5] << 16) | (head[6] << 8) | head[7]) >>> 0 : 0;
    [label, mime, exts, catalog] =
      val >= 45
        ? ["Java class file", "application/java-vm", [".class"], "executable"]
        : ["macOS universal executable", "application/x-mach-binary", [".bin"], "executable"];
  } else {
    const pdfIdx = new TextDecoder("latin1").decode(head.subarray(0, 1024)).indexOf("%PDF-");
    if (pdfIdx > 0 && pdfIdx < 1024) {
      [label, mime, exts, catalog] = ["PDF document", "application/pdf", [".pdf"], "document"];
    } else {
      for (const [off, sig, lab, mm, ee, cat] of SIGS) {
        if (startsAt(head, off, sig)) {
          [label, mime, exts, catalog] = [lab, mm, ee, cat];
          break;
        }
      }
      if (!label && isTarBytes(data)) [label, mime, exts, catalog] = ["TAR archive", "application/x-tar", [".tar"], "archive"];
    }
  }

  if (!label && isZipBytes(data)) {
    try {
      const { entries } = inspectZipCentralDir(data);
      const names = entries.map((e) => e.filename);
      details = { entries: names.length };
      if (names.includes("[Content_Types].xml")) {
        if (names.some((n) => n.startsWith("word/")))
          [label, mime, exts, catalog] = [
            "Word document (DOCX)",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            [".docx", ".docm", ".dotx"],
            "document",
          ];
        else if (names.some((n) => n.startsWith("xl/")))
          [label, mime, exts, catalog] = [
            "Excel workbook (XLSX)",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            [".xlsx", ".xlsm", ".xltx"],
            "document",
          ];
        else if (names.some((n) => n.startsWith("ppt/")))
          [label, mime, exts, catalog] = [
            "PowerPoint presentation (PPTX)",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            [".pptx", ".pptm", ".potx"],
            "document",
          ];
        else [label, mime, exts, catalog] = ["ZIP archive", "application/zip", [".zip"], "archive"];
      } else {
        [label, mime, exts, catalog] = ["ZIP archive", "application/zip", [".zip"], "archive"];
      }
    } catch {
      [label, mime, exts, catalog] = ["ZIP archive (damaged table of contents)", "application/zip", [".zip"], "archive"];
    }
  }

  if (label && isGzipBytes(data)) {
    try {
      const inner = pako.ungzip(data);
      if (isTarBytes(inner)) {
        label = "TAR archive, gzip-compressed (.tar.gz)";
        exts = [".gz", ".tgz"];
        details = { inner: "tar" };
      }
    } catch {
      /* plain gz */
    }
  }

  if (!label) {
    const t = textKind(data);
    if (t) [label, mime, exts, catalog, details] = t;
    else [label, mime, exts, catalog] = ["Unknown binary data", "application/octet-stream", [], "unknown"];
  }

  const declared = extOf(name);
  let matches: boolean | null;
  if (!declared) matches = null;
  else if (catalog === "text" || /^(Text|Plain|XML|HTML|JSON|SVG|Comma|Script)/.test(label)) {
    matches = TEXT_EXTS.has(declared) || exts.includes(declared);
  } else if (!exts.length) {
    matches = null;
  } else {
    matches = exts.includes(declared) || (label.startsWith("TAR archive, gzip") && (declared === ".gz" || declared === ".tgz"));
  }

  let warning: string | null = null;
  if (matches === false) {
    warning =
      catalog === "executable"
        ? `Careful: this is a program (${label}) but the name says '${declared}'. Do not open it unless you trust the source.`
        : `The name says '${declared}' but the content looks like: ${label}.`;
  } else if (catalog === "executable") {
    warning = "This is a program. Only run programs you trust.";
  }

  const hex = Array.from(head.subarray(0, 16))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join(" ");
  return {
    file: showName(name),
    sizeBytes: data.length,
    sizeHuman: humanSize(data.length),
    type: label,
    mime,
    catalog,
    typicalExtension: exts[0] ?? null,
    declaredExtension: declared || null,
    extensionMatches: matches,
    warning,
    details: Object.keys(details).length ? details : null,
    firstBytesHex: hex,
  };
}

// ----------------------------------------------------------------------------- unified diff
function unifiedDiff(a: string[], b: string[], fromFile: string, toFile: string, ctx: number): string[] {
  const n = a.length,
    m = b.length;
  const dp: Int32Array[] = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: Array<{ op: " " | "-" | "+"; line: string; ia: number; ib: number }> = [];
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      ops.push({ op: " ", line: a[i], ia: i, ib: j });
      i++;
      j++;
    } else if (i < n && (j === m || dp[i + 1][j] >= dp[i][j + 1])) {
      ops.push({ op: "-", line: a[i], ia: i, ib: j });
      i++;
    } else {
      ops.push({ op: "+", line: b[j], ia: i, ib: j });
      j++;
    }
  }
  const changes: number[] = [];
  ops.forEach((o, k) => {
    if (o.op !== " ") changes.push(k);
  });
  if (!changes.length) return [];
  const hunks: Array<[number, number]> = [];
  let s = Math.max(0, changes[0] - ctx);
  let e = Math.min(ops.length, changes[0] + ctx + 1);
  for (let k = 1; k < changes.length; k++) {
    const ns = Math.max(0, changes[k] - ctx);
    const ne = Math.min(ops.length, changes[k] + ctx + 1);
    if (ns <= e) e = ne;
    else {
      hunks.push([s, e]);
      s = ns;
      e = ne;
    }
  }
  hunks.push([s, e]);
  const out = [`--- ${fromFile}`, `+++ ${toFile}`];
  for (const [hs, he] of hunks) {
    const slice = ops.slice(hs, he);
    const aStart = slice[0].ia + 1;
    const bStart = slice[0].ib + 1;
    const aLen = slice.filter((x) => x.op !== "+").length;
    const bLen = slice.filter((x) => x.op !== "-").length;
    const fmtRange = (st: number, len: number) => (len === 1 ? `${st}` : `${st},${len}`);
    out.push(`@@ -${fmtRange(aStart, aLen)} +${fmtRange(bStart, bLen)} @@`);
    for (const o of slice) out.push(`${o.op}${o.line}`);
  }
  return out;
}

export const ARCHIVE_INSPECT_HANDLERS: Record<string, (p: ToolParams, files: File[]) => Promise<TextOut>> = {
  "file-hash-generator": async (p, files) => {
    const up = await needInputs(files, 1, 10, ANY, archiveLabel("Files"));
    const algo = String(p.algorithm ?? "sha256");
    const upper = Boolean(p.uppercase);
    const fmt = (s: string) => (upper ? s.toUpperCase() : s);
    const lines: string[] = [];
    if (algo === "all") {
      up.forEach((f, idx) => {
        if (idx > 0) lines.push("");
        lines.push(`${showName(f.name)}  (${f.bytes.length.toLocaleString("en-US")} bytes)`);
        for (const [a, lab] of Object.entries(HASH_LABELS)) {
          lines.push(`  ${lab.padEnd(8)} ${fmt(digestBytes(a, f.bytes))}`);
        }
      });
    } else {
      for (const f of up) lines.push(`${fmt(digestBytes(algo, f.bytes))}  ${showName(f.name)}`);
    }
    return new TextOut(lines.join("\n") + "\n", "hashes.txt", "text/plain", {
      files: up.length,
      algorithm: HASH_LABELS[algo] ?? "all",
    });
  },

  "file-checksum-verifier": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANY, archiveLabel("File"));
    const raw = String(p.expected ?? "").trim();
    if (!raw) throw xErr("MISSING_OPTION", runtimeT("engineErrors.archive.pasteTheExpectedChecksum"));
    const m = /\b[0-9a-fA-F]{8,128}\b/.exec(raw);
    const CANDS: Record<number, string[]> = {
      8: ["crc32"],
      32: ["md5"],
      40: ["sha1"],
      64: ["sha256", "sha3-256"],
      128: ["sha512", "blake2b"],
    };
    if (!m || !(m[0].length in CANDS)) {
      throw xErr("INVALID_CHECKSUM", runtimeT("engineErrors.archive.pasteAChecksumWrittenIn"));
    }
    const expected = m[0].toLowerCase();
    const chosen = String(p.algorithm ?? "auto");
    const cands = chosen === "auto" ? CANDS[expected.length] : [chosen];
    if (chosen !== "auto" && !CANDS[expected.length].includes(chosen)) {
      throw xErr("INVALID_CHECKSUM", runtimeT("engineErrors.archive.aValueHasADifferent", { chosen: HASH_LABELS[chosen] }));
    }
    const actual: Record<string, string> = {};
    for (const c of cands) actual[c] = digestBytes(c, up[0].bytes);
    const matched = cands.find((c) => actual[c] === expected) ?? null;
    const first = cands[0];
    const report = {
      match: matched !== null,
      verdict: matched
        ? `MATCH: this file is exactly the one the ${HASH_LABELS[matched]} checksum was made from.`
        : "NO MATCH: this file is different from the one the checksum was made from. Do not trust it.",
      algorithm: cands.length === 1 || matched ? HASH_LABELS[matched ?? first] : cands.map((c) => HASH_LABELS[c]).join(" / "),
      expected,
      actual: matched ? actual[matched] : cands.length === 1 ? actual[first] : actual,
      file: showName(up[0].name),
      sizeBytes: up[0].bytes.length,
    };
    return new TextOut(JSON.stringify(report, null, 2), "checksum-result.json", "application/json", { match: report.match });
  },

  "file-type-detector": async (_p, files) => {
    const up = await needInputs(files, 1, 10, ANY, archiveLabel("Files"));
    const results = up.map((f) => detectFileType(f.name, f.bytes));
    const report =
      results.length === 1
        ? results[0]
        : { count: results.length, mismatches: results.filter((r) => r.extensionMatches === false).length, files: results };
    const meta =
      results.length === 1
        ? { type: results[0].type, mismatch: results[0].extensionMatches === false }
        : { files: results.length, mismatches: (report as { mismatches: number }).mismatches };
    return new TextOut(JSON.stringify(report, null, 2), "file-type.json", "application/json", meta);
  },

  "file-size-analyzer": async (p, files) => {
    const up = await needInputs(files, 1, 20, ANY, archiveLabel("Files"));
    const top = Math.max(1, Math.min(50, Math.floor(Number(p.top ?? 10))));
    let total = 0,
      totalGz = 0;
    const rows = up.map((f) => {
      const gz = pako.deflate(f.bytes, { level: 6 }).length + 18;
      total += f.bytes.length;
      totalGz += gz;
      const row: Record<string, unknown> = {
        file: showName(f.name),
        bytes: f.bytes.length,
        human: humanSize(f.bytes.length),
        kilobytes: Math.round((f.bytes.length / 1024) * 100) / 100,
        megabytes: Math.round((f.bytes.length / 1048576) * 10000) / 10000,
        gzipEstimateBytes: gz,
        gzipEstimateHuman: humanSize(gz),
        gzipSavedPercent: f.bytes.length ? Math.round(1000 * (1 - gz / f.bytes.length)) / 10 : 0,
        type: detectFileType(f.name, f.bytes).type,
      };
      if (!looksBinary(f.bytes)) {
        let nl = 0;
        for (let i = 0; i < f.bytes.length; i++) if (f.bytes[i] === 10) nl++;
        row.lines = nl + (f.bytes[f.bytes.length - 1] === 10 ? 0 : 1);
      }
      let archiveView: Record<string, unknown> | null = null;
      if (isZipBytes(f.bytes)) {
        try {
          const { entries } = inspectZipCentralDir(f.bytes);
          const sz = entries.filter((e) => !e.isDir).map((e) => [e.filename.slice(0, 200), e.fileSize] as const);
          const folders = entries.filter((e) => e.isDir).length;
          archiveView = summarizeSizes(sz, folders, f.bytes.length, top);
        } catch {
          archiveView = { error: runtimeT("engineErrors.archive.thisZipArchiveIsDamaged2") };
        }
      } else if (isGzipBytes(f.bytes) || isTarBytes(f.bytes)) {
        try {
          const ms = readTarMembers(f.bytes, false);
          const sz = ms.filter((m) => m.data !== null).map((m) => [m.name, m.data!.length] as const);
          const folders = ms.filter((m) => m.data === null).length;
          if (sz.length) archiveView = summarizeSizes(sz, folders, f.bytes.length, top);
        } catch (e) {
          archiveView = { error: (e as Error).message };
        }
      }
      if (archiveView) row.contents = archiveView;
      return row;
    });
    const report = {
      files: rows.length,
      totalBytes: total,
      totalHuman: humanSize(total),
      totalGzipEstimateBytes: totalGz,
      totalGzipEstimateHuman: humanSize(totalGz),
      list: rows,
    };
    return new TextOut(JSON.stringify(report, null, 2), "size-report.json", "application/json", { files: rows.length, totalBytes: total });
  },

  "compare-two-files": async (p, files) => {
    const up = await needInputs(files, 2, 2, ANY, archiveLabel("The two files"));
    const [fa, fb] = up;
    const ws = Boolean(p.ignoreWhitespace),
      ic = Boolean(p.ignoreCase);
    const ctx = Math.max(0, Math.min(10, Math.floor(Number(p.context ?? 3))));
    const ha = toHex(sha256(fa.bytes)).slice(0, 16),
      hb = toHex(sha256(fb.bytes)).slice(0, 16);
    const head = [
      `A: ${showName(fa.name)}  (${fa.bytes.length.toLocaleString("en-US")} bytes, SHA-256 ${ha}...)`,
      `B: ${showName(fb.name)}  (${fb.bytes.length.toLocaleString("en-US")} bytes, SHA-256 ${hb}...)`,
      "",
    ];
    if (fa.bytes.length === fb.bytes.length && fa.bytes.every((v, i) => v === fb.bytes[i])) {
      return new TextOut(
        head.concat(["RESULT: IDENTICAL. Both files are exactly the same, byte for byte."]).join("\n") + "\n",
        "comparison.txt",
        "text/plain",
        {
          identical: true,
          sizeA: fa.bytes.length,
          sizeB: fb.bytes.length,
        },
      );
    }
    const meta: Record<string, unknown> = { identical: false, sizeA: fa.bytes.length, sizeB: fb.bytes.length };
    if (looksBinary(fa.bytes) || looksBinary(fb.bytes)) {
      const n = Math.min(fa.bytes.length, fb.bytes.length);
      let pos: number | null = fa.bytes.length !== fb.bytes.length ? n : null;
      for (let i = 0; i < n; i++)
        if (fa.bytes[i] !== fb.bytes[i]) {
          pos = i;
          break;
        }
      const sample = Math.min(n, 8 * 1024 * 1024);
      let diff = 0;
      for (let i = 0; i < sample; i++) if (fa.bytes[i] !== fb.bytes[i]) diff++;
      const lines = [
        ...head,
        "RESULT: DIFFERENT (binary files).",
        `Size difference: ${Math.abs(fa.bytes.length - fb.bytes.length).toLocaleString("en-US")} bytes (${fb.bytes.length > fa.bytes.length ? "B is larger" : fa.bytes.length > fb.bytes.length ? "A is larger" : "same size"}).`,
        pos !== null ? `First difference at byte offset ${pos.toLocaleString("en-US")} (0x${pos.toString(16).toUpperCase()}).` : "",
        `Different bytes in the first ${sample.toLocaleString("en-US")} bytes: ${diff.toLocaleString("en-US")}.`,
      ].filter((x, i) => i < 4 || x !== "");
      meta.firstDifferenceOffset = pos;
      meta.differentBytes = diff;
      return new TextOut(lines.join("\n") + "\n", "comparison.txt", "text/plain", meta);
    }
    const [ta] = decodeText(fa.bytes, "auto"),
      [tb] = decodeText(fb.bytes, "auto");
    const norm = (s: string) =>
      splitLines(s).map((ln) => {
        let x = ws ? ln.trim().replace(/\s+/g, " ") : ln;
        if (ic) x = x.toLowerCase();
        return x;
      });
    const la = norm(ta),
      lb = norm(tb);
    if (la.length === lb.length && la.every((v, i) => v === lb[i])) {
      const notes = [
        ["whitespace", ws],
        ["upper/lower case", ic],
        ["line endings", true],
      ]
        .filter(([, f]) => f)
        .map(([x]) => x)
        .join(", ");
      meta.identical = true;
      return new TextOut(
        head.concat([`RESULT: IDENTICAL once ${notes} are ignored. The bytes differ only in those.`]).join("\n") + "\n",
        "comparison.txt",
        "text/plain",
        meta,
      );
    }
    const diffLines = unifiedDiff(la, lb, showName(fa.name), showName(fb.name), ctx);
    let added = 0,
      removed = 0;
    const shown: string[] = [];
    for (const ln of diffLines) {
      if (ln.startsWith("+") && !ln.startsWith("+++")) added++;
      else if (ln.startsWith("-") && !ln.startsWith("---")) removed++;
      if (shown.length < MAX_DIFF_LINES) shown.push(ln.slice(0, 400));
    }
    let summary = `RESULT: DIFFERENT. ${added.toLocaleString("en-US")} line(s) added in B, ${removed.toLocaleString("en-US")} line(s) removed from A.`;
    if (ws || ic) {
      const tags = [...(ws ? ["whitespace ignored"] : []), ...(ic ? ["case ignored"] : [])].join(", ");
      summary += ` (${tags})`;
    }
    meta.linesAdded = added;
    meta.linesRemoved = removed;
    return new TextOut([...head, summary, "", ...shown].join("\n") + "\n", "comparison.txt", "text/plain", meta);
  },

  "hex-file-viewer": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANY, archiveLabel("File"));
    const data = up[0].bytes;
    const start = Math.max(0, Math.min(Math.max(0, data.length - 1), Math.floor(Number(p.offset ?? 0))));
    const length = Math.max(1, Math.min(MAX_HEX_BYTES, Math.floor(Number(p.length ?? 4096))));
    const perRow = Number(p.bytesPerRow ?? "16");
    const showAscii = p.showAscii !== false;
    const header = p.header !== false;
    const chunk = data.subarray(start, start + length);
    const width = Math.max(8, (start + chunk.length).toString(16).length);
    const lines: string[] = [];
    if (header) {
      const cols = Array.from(
        { length: perRow },
        (_, i) => i.toString(16).padStart(2, "0") + (i % 8 === 7 && i !== perRow - 1 ? " " : ""),
      ).join(" ");
      lines.push(`${"offset".padEnd(width)}  ${cols}`);
    }
    for (let i = 0; i < chunk.length; i += perRow) {
      const row = chunk.subarray(i, i + perRow);
      const parts: string[] = [];
      for (let j = 0; j < perRow; j++) {
        parts.push(j < row.length ? row[j].toString(16).padStart(2, "0") : "  ");
        if (j % 8 === 7 && j !== perRow - 1) parts.push("");
      }
      let line = `${(start + i).toString(16).padStart(width, "0")}  ${parts.join(" ")}`;
      if (showAscii) {
        const asc = Array.from(row)
          .map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : "."))
          .join("");
        line += `  |${asc}|`;
      }
      lines.push(line.replace(/\s+$/, ""));
    }
    const tail =
      chunk.length < data.length
        ? `\n\n[showing bytes ${start.toLocaleString("en-US")} to ${(start + chunk.length - 1).toLocaleString("en-US")} of ${data.length.toLocaleString("en-US")}]`
        : "";
    return new TextOut(lines.join("\n") + tail + "\n", `${asciiStem(up[0].name, "file")}-hex.txt`, "text/plain", {
      fileBytes: data.length,
      shown: chunk.length,
      from: start,
    });
  },
};

function summarizeSizes(sz: ReadonlyArray<readonly [string, number]>, folders: number, archiveBytes: number, top: number) {
  const total = sz.reduce((s, [, n]) => s + n, 0);
  const byExt = new Map<string, number>();
  const cntExt = new Map<string, number>();
  for (const [p, s] of sz) {
    const e = extOf(p) || "(none)";
    byExt.set(e, (byExt.get(e) ?? 0) + s);
    cntExt.set(e, (cntExt.get(e) ?? 0) + 1);
  }
  return {
    entries: sz.length + folders,
    files: sz.length,
    folders,
    uncompressedBytes: total,
    uncompressedHuman: humanSize(total),
    ratio: ratioText(total, archiveBytes),
    byExtension: Array.from(byExt.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([e, b]) => ({
        extension: e,
        files: cntExt.get(e) ?? 0,
        bytes: b,
        human: humanSize(b),
        percent: total ? Math.round((1000 * b) / total) / 10 : 0,
      })),
    largest: [...sz]
      .sort((a, b) => b[1] - a[1])
      .slice(0, top)
      .map(([p, s]) => ({
        path: p,
        bytes: s,
        human: humanSize(s),
        percent: total ? Math.round((1000 * s) / total) / 10 : 0,
      })),
  };
}
