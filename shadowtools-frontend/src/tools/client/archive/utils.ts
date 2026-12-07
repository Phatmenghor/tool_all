/* File chunking, Base64, line endings, encodings, and SQLite inspector (port of file_utils.py). */
import { sha256 } from "@noble/hashes/sha2.js";
import iconv from "iconv-lite";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { FileOut, TextOut } from "../shared/report";
import { asciiName, asciiStem, decodeText, looksBinary, needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { buildZipBytes, extOf, humanSize, safeMime, smartFileOrText } from "./common";
import { detectFileType } from "./inspect";

const ANY = "*" as const;
const MAX_PARTS = 200;
const MIN_CHUNK = 1024;
const MAX_B64_INPUT = 15 * 1024 * 1024;
const MANIFEST_FORMAT = "shadowtools-split-v1";
const PREVIEW_CAP = 100;
const MAX_SQLITE_OBJECTS = 200;

function toHex(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
  return s;
}

function bytesToB64(data: Uint8Array, urlsafe: boolean): string {
  let bin = "";
  for (let i = 0; i < data.length; i += 0x8000) {
    bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  const b64 = btoa(bin);
  return urlsafe ? b64.replace(/\+/g, "-").replace(/\//g, "_") : b64;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function naturalKey(name: string): Array<number | string> {
  return name.split(/(\d+)/).filter(Boolean).map((t) => (/^\d+$/.test(t) ? Number(t) : t.toLowerCase()));
}

function cmpNatural(a: string, b: string): number {
  const ka = naturalKey(a), kb = naturalKey(b);
  for (let i = 0; i < Math.min(ka.length, kb.length); i++) {
    if (ka[i] === kb[i]) continue;
    if (typeof ka[i] === "number" && typeof kb[i] === "number") return (ka[i] as number) - (kb[i] as number);
    return String(ka[i]).localeCompare(String(kb[i]));
  }
  return ka.length - kb.length;
}

// ----------------------------------------------------------------------------- sqlite
let sqlPromise: Promise<SqlJsStatic> | null = null;
function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const isBrowser = typeof window !== "undefined" && typeof process === "undefined";
    sqlPromise = initSqlJs(isBrowser ? { locateFile: (f: string) => `/wasm/${f}` } : undefined);
  }
  return sqlPromise;
}

function u32be(b: Uint8Array, off: number): number {
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}
function i32be(b: Uint8Array, off: number): number {
  return (b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3];
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function formatSqliteCell(v: unknown): unknown {
  if (v instanceof Uint8Array) {
    const head = Array.from(v.subarray(0, 16)).map((x) => x.toString(16).padStart(2, "0")).join("");
    return `<blob ${v.length.toLocaleString("en-US")} bytes: ${head}${v.length > 16 ? "..." : ""}>`;
  }
  if (typeof v === "number" && !Number.isFinite(v)) return String(v);
  if (typeof v === "string" && v.length > 200) return `${v.slice(0, 200)}...`;
  return v;
}

const FROM_ICONV: Record<string, string> = {
  auto: "auto",
  "utf-8": "utf8",
  "utf-16": "utf16",
  "utf-16le": "utf16le",
  "utf-16be": "utf16be",
  "utf-32": "utf32",
  "windows-1252": "win1252",
  "iso-8859-1": "latin1",
  "iso-8859-15": "iso885915",
  "windows-1250": "win1250",
  "windows-1251": "win1251",
  "windows-874": "win874",
  "shift-jis": "shift_jis",
  "euc-jp": "euc-jp",
  "euc-kr": "euc-kr",
  gb18030: "gb18030",
  big5: "big5",
  ascii: "ascii",
};
const TO_ICONV: Record<string, { codec: string; pyName: string; bom?: Uint8Array }> = {
  "utf-8": { codec: "utf8", pyName: "utf-8" },
  "utf-8-bom": { codec: "utf8", pyName: "utf-8-sig", bom: new Uint8Array([0xef, 0xbb, 0xbf]) },
  "utf-16": { codec: "utf16le", pyName: "utf-16", bom: new Uint8Array([0xff, 0xfe]) },
  "utf-16be": { codec: "utf16be", pyName: "utf-16-be" },
  "utf-32": { codec: "utf32le", pyName: "utf-32", bom: new Uint8Array([0xff, 0xfe, 0x00, 0x00]) },
  "windows-1252": { codec: "win1252", pyName: "cp1252" },
  "iso-8859-1": { codec: "latin1", pyName: "latin-1" },
  "iso-8859-15": { codec: "iso885915", pyName: "iso8859-15" },
  "windows-1250": { codec: "win1250", pyName: "cp1250" },
  "windows-1251": { codec: "win1251", pyName: "cp1251" },
  "windows-874": { codec: "win874", pyName: "cp874" },
  "shift-jis": { codec: "shift_jis", pyName: "shift_jis" },
  "euc-kr": { codec: "euc-kr", pyName: "euc_kr" },
  gb18030: { codec: "gb18030", pyName: "gb18030" },
  big5: { codec: "big5", pyName: "big5" },
  ascii: { codec: "ascii", pyName: "ascii" },
};

const EXT_GUESS_MAP: Record<string, string> = {
  "text/plain": ".txt",
  "application/json": ".json",
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "application/zip": ".zip",
  "text/csv": ".csv",
};

export const ARCHIVE_UTILS_HANDLERS: Record<
  string,
  (p: Record<string, any>, files: File[]) => Promise<FileOut | TextOut>
> = {
  "split-file-into-chunks": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANY, "File");
    const data = up[0].bytes;
    let size: number;
    if (p.mode === "parts") {
      const n = Math.max(2, Math.min(MAX_PARTS, Math.floor(Number(p.parts ?? 3))));
      size = Math.max(MIN_CHUNK, Math.ceil(data.length / n));
    } else {
      const unit = p.unit === "MB" ? 1024 * 1024 : 1024;
      size = Math.max(MIN_CHUNK, Math.floor(Number(p.chunkSize ?? 5) * unit));
    }
    const pieces: Uint8Array[] = [];
    for (let i = 0; i < data.length; i += size) pieces.push(data.subarray(i, i + size));
    if (pieces.length < 2) {
      throw xErr("FILE_TOO_SMALL", "This file is smaller than one chunk, so there is nothing to split. Choose a smaller chunk size.");
    }
    if (pieces.length > MAX_PARTS) {
      throw xErr("TOO_MANY_PARTS", `That would make ${pieces.length.toLocaleString("en-US")} chunks. The most is ${MAX_PARTS}. Choose a bigger chunk size.`);
    }
    const base = asciiName(up[0].name, "file");
    const members = pieces.map((piece, i) => ({
      name: `${base}.part${String(i + 1).padStart(3, "0")}`,
      data: piece as Uint8Array | null,
    }));
    const partsMeta = pieces.map((piece, i) => ({
      name: `${base}.part${String(i + 1).padStart(3, "0")}`,
      bytes: piece.length,
      sha256: toHex(sha256(piece)),
    }));
    const manifest = {
      format: MANIFEST_FORMAT,
      original: base,
      bytes: data.length,
      sha256: toHex(sha256(data)),
      parts: partsMeta,
    };
    members.push({ name: `${base}.manifest.json`, data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
    const out = await buildZipBytes(members, 0);
    return new FileOut(new Blob([out.slice().buffer], { type: "application/zip" }), `${asciiStem(up[0].name, "file")}-chunks.zip`, {
      parts: pieces.length,
      chunkBytes: size,
      bytes: data.length,
      note: "Upload every .part file (and the .manifest.json file) to the Merge File Chunks tool to put the file back together and verify it.",
    });
  },

  "merge-file-chunks": async (p, files) => {
    const up = await needInputs(files, 2, MAX_PARTS + 1, ANY, "File chunks");
    const named = up.map((f) => ({ safe: asciiName(f.name, "chunk"), data: f.bytes }));
    let manifest: Record<string, unknown> | null = null;
    const pieces: Array<[string, Uint8Array]> = [];
    for (const item of named) {
      if (item.safe.toLowerCase().endsWith(".manifest.json") && !manifest) {
        try {
          const doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(item.data));
          if (doc && typeof doc === "object" && doc.format === MANIFEST_FORMAT && Array.isArray(doc.parts)) {
            manifest = doc;
            continue;
          }
        } catch { /* ignore invalid manifest */ }
      }
      pieces.push([item.safe, item.data]);
    }
    let ordered: Array<[string, Uint8Array]> = [];
    let verified = false;
    let outName = "merged.bin";
    if (manifest) {
      const byName = new Map(pieces);
      for (const part of (manifest.parts as Array<{ name?: string; bytes?: number; sha256?: string }>).slice(0, MAX_PARTS)) {
        const pn = part?.name;
        if (!pn || !byName.has(pn)) {
          throw xErr("CHUNK_MISSING", `The chunk '${String(pn ?? "").slice(0, 80)}' listed in the manifest was not uploaded.`);
        }
        const d = byName.get(pn)!;
        if (d.length !== part.bytes || toHex(sha256(d)) !== part.sha256) {
          throw xErr("CHUNK_CORRUPT", `The chunk '${pn.slice(0, 80)}' is different from the one that was split (it is damaged or incomplete).`);
        }
        ordered.push([pn, d]);
      }
      const usedSet = new Set(ordered.map(([n]) => n));
      for (const [n] of pieces) {
        if (!usedSet.has(n)) {
          throw xErr("CHUNK_UNEXPECTED", `'${n.slice(0, 80)}' is not listed in the manifest. Remove it and try again.`);
        }
      }
      verified = true;
      outName = asciiName(String(manifest.original ?? ""), "merged");
    } else {
      if (pieces.length < 2) throw xErr("WRONG_FILE_COUNT", "Upload at least two chunks.");
      ordered = p.order === "name" ? [...pieces].sort((a, b) => cmpNatural(a[0], b[0])) : pieces;
      const rx = /^(.*?)[._-]?(?:part|chunk|piece)?[._-]?(\d{1,4})$/i;
      const matches = ordered.map(([n]) => rx.exec(n));
      if (matches.every(Boolean) && new Set(matches.map((m) => m![1].toLowerCase())).size === 1) {
        const nums = matches.map((m) => Number(m![2]));
        if (p.order === "name") {
          const seen = new Set(nums);
          for (let x = nums[0]; x <= nums[nums.length - 1]; x++) {
            if (!seen.has(x) || seen.size !== nums.length) {
              throw xErr("CHUNK_MISSING", `The chunk numbers have a gap or a repeat (for example ${x}). Upload every part.`);
            }
          }
        }
        const stem = matches[0]![1].replace(/[._-]+$/, "");
        outName = stem ? asciiName(stem, "merged") : "merged.bin";
      }
    }
    const total = ordered.reduce((s, [, d]) => s + d.length, 0);
    const joined = new Uint8Array(total);
    let pos = 0;
    for (const [, d] of ordered) { joined.set(d, pos); pos += d.length; }
    if (manifest && (joined.length !== manifest.bytes || toHex(sha256(joined)) !== manifest.sha256)) {
      throw xErr("CHUNK_CORRUPT", "The merged file does not match the original checksum, so it was not produced.");
    }
    if (String(p.outputName ?? "").trim()) outName = asciiName(String(p.outputName).trim(), outName);
    return smartFileOrText(joined, outName, safeMime(outName), {
      parts: ordered.length,
      sizeAfter: joined.length,
      verified,
    });
  },

  "file-to-base64": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANY, "File");
    const data = up[0].bytes;
    if (data.length > MAX_B64_INPUT) {
      throw xErr("FILE_TOO_LARGE", `Files up to ${MAX_B64_INPUT / 1048576} MB can be converted to Base64 here.`);
    }
    let enc = bytesToB64(data, Boolean(p.urlSafe));
    const fmt = String(p.format ?? "plain");
    if (fmt === "wrapped") {
      const lines: string[] = [];
      for (let i = 0; i < enc.length; i += 76) lines.push(enc.slice(i, i + 76));
      enc = lines.join("\n");
    } else if (fmt === "datauri") {
      const mime = String(detectFileType(up[0].name, data).mime ?? "application/octet-stream");
      enc = `data:${mime};base64,${enc}`;
    }
    return new TextOut(`${enc}\n`, `${asciiStem(up[0].name, "file")}-base64.txt`, "text/plain", {
      fileBytes: data.length,
      base64Chars: enc.length,
    });
  },

  "base64-file-decoder": async (p) => {
    let raw = String(p.input ?? "").trim();
    if (!raw) throw xErr("MISSING_OPTION", "Paste Base64 text to decode.");
    let mimeHint: string | null = null;
    if (raw.slice(0, 5).toLowerCase() === "data:") {
      const idx = raw.indexOf(",");
      if (idx === -1 || !raw.slice(0, idx).toLowerCase().includes(";base64")) {
        throw xErr("INVALID_OPTION", "Only Base64 data URIs (data:...;base64,...) are supported.");
      }
      mimeHint = raw.slice(5, idx).split(";")[0].trim().toLowerCase() || null;
      raw = raw.slice(idx + 1);
    }
    let cleaned = raw.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    if (!cleaned || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.replace(/=+$/, "").length % 4 === 1) {
      throw xErr("INVALID_BASE64", "That text is not valid Base64.");
    }
    while (cleaned.length % 4 !== 0) cleaned += "=";
    let data: Uint8Array;
    try {
      data = b64ToBytes(cleaned);
    } catch {
      throw xErr("INVALID_BASE64", "That text is not valid Base64.");
    }
    if (!data.length) throw xErr("INVALID_BASE64", "That Base64 decodes to nothing.");
    const info = detectFileType("file", data);
    const guessedExt = String(info.typicalExtension ?? "") || (mimeHint ? EXT_GUESS_MAP[mimeHint] ?? "" : "") || ".bin";
    const given = String(p.filename ?? "").trim();
    let fname: string;
    if (given) {
      fname = asciiName(given, "decoded");
      if (!fname.includes(".")) fname += guessedExt;
    } else {
      let ext = guessedExt;
      if ([".html", ".htm", ".svg", ".xml", ".js", ".sh", ".py", ".rb", ".pl"].includes(ext)) ext = ".txt";
      fname = `decoded${ext}`;
    }
    return smartFileOrText(data, fname, safeMime(fname), { bytes: data.length, type: info.type });
  },

  "line-ending-converter": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANY, "Text file");
    const data = up[0].bytes;
    if (looksBinary(data)) {
      throw xErr("BINARY_FILE", "This looks like a binary file, not a text file, so its line endings were left alone.");
    }
    const target = String(p.to ?? "lf");
    const nl = target === "crlf" ? "\r\n" : target === "cr" ? "\r" : "\n";
    const final = String(p.finalNewline ?? "keep");
    const [text] = decodeText(data, "auto");
    let crlfCount = 0;
    const rawStr = text.replace(/\r\n/g, () => { crlfCount++; return "\x00CRLF\x00"; });
    const lfCount = (rawStr.match(/\n/g) ?? []).length;
    const crCount = (rawStr.match(/\r/g) ?? []).length;
    let out = text.replace(/\r\n|\r|\n/g, nl);
    if (final === "add" && out && !out.endsWith(nl)) out += nl;
    else if (final === "remove") out = out.replace(/[\r\n]+$/, "");
    const fname = asciiName(up[0].name, "file");
    const guessed = safeMime(fname);
    const mime = guessed === "application/octet-stream" ? "text/plain" : guessed;
    return new TextOut(out, fname, mime, {
      crlf: crlfCount, lf: lfCount, cr: crCount, to: target.toUpperCase(),
    });
  },

  "file-encoding-converter": async (p, files) => {
    const up = await needInputs(files, 1, 1, ANY, "Text file");
    const data = up[0].bytes;
    const srcKey = String(p.from ?? "auto");
    const dstKey = String(p.to ?? "utf-8");
    const onError = String(p.onError ?? "strict");
    const hasBom = (data[0] === 0xff && data[1] === 0xfe) || (data[0] === 0xfe && data[1] === 0xff)
      || (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf);
    if (looksBinary(data) && !hasBom && !["utf-16", "utf-16le", "utf-16be", "utf-32"].includes(srcKey)) {
      throw xErr("BINARY_FILE", "This looks like a binary file, not a text file.");
    }
    let text: string;
    let detected: string;
    if (srcKey === "auto") {
      [text, detected] = decodeText(data, "auto");
    } else {
      const codec = FROM_ICONV[srcKey] ?? srcKey;
      text = iconv.decode(Buffer.from(data), codec);
      detected = srcKey === "iso-8859-1" ? "latin-1" : srcKey.replace("windows-", "cp");
    }
    if (text.startsWith("\ufeff")) text = text.slice(1);
    const dstSpec = TO_ICONV[dstKey] ?? { codec: "utf8", pyName: dstKey };
    let encoded: Uint8Array;
    if (dstKey === "ascii" && onError === "strict") {
      for (let i = 0; i < text.length; i++) {
        if (text.charCodeAt(i) > 127) {
          const ch = text[i];
          throw xErr("ENCODING_ERROR", `The character '${ch}' (U+${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}) cannot be written as ASCII. Choose UTF-8, or tick 'Replace'.`);
        }
      }
    }
    const rawBuf = iconv.encode(text, dstSpec.codec);
    if (dstSpec.bom) {
      encoded = new Uint8Array(dstSpec.bom.length + rawBuf.length);
      encoded.set(dstSpec.bom);
      encoded.set(rawBuf, dstSpec.bom.length);
    } else {
      encoded = new Uint8Array(rawBuf);
    }
    const tag = dstKey.replace(/[^a-z0-9]/g, "");
    let ext = extOf(up[0].name);
    if (!/^\.[a-z0-9]{1,8}$/.test(ext)) ext = ".txt";
    const fname = `${asciiStem(up[0].name, "file")}-${tag}${ext}`;
    const meta = { from: detected, to: dstSpec.pyName, characters: text.length, replaced: 0 };
    if (dstKey === "utf-8-bom") return new TextOut(`\ufeff${text}`, fname, "text/plain", meta);
    return smartFileOrText(encoded, fname, "text/plain", meta, dstKey.startsWith("utf-16") || dstKey.startsWith("utf-32"));
  },

  "sqlite-db-inspector": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".sqlite", ".sqlite3", ".db", ".db3"], "SQLite database");
    const data = up[0].bytes;
    const hdrStr = new TextDecoder("latin1").decode(data.subarray(0, 16));
    if (data.length < 512 || hdrStr !== "SQLite format 3\0") {
      throw xErr("NOT_SQLITE", "This is not a SQLite database file (its header is wrong).");
    }
    let page = (data[16] << 8) | data[17];
    if (page === 1) page = 65536;
    if (page < 512 || page > 65536 || (page & (page - 1)) !== 0) {
      throw xErr("SQLITE_INVALID", "This SQLite database is damaged (its page size is not valid).");
    }
    const ENCS: Record<number, string> = { 1: "UTF-8", 2: "UTF-16le", 3: "UTF-16be" };
    const header = {
      pageSize: page,
      pageCount: u32be(data, 28),
      textEncoding: ENCS[u32be(data, 56)] ?? "unknown",
      userVersion: i32be(data, 60),
      applicationId: u32be(data, 68),
      journalMode: data[18] === 2 ? "WAL" : "rollback journal",
    };
    const previewRows = p.previewRows === undefined ? 10 : Math.max(0, Math.min(PREVIEW_CAP, Math.floor(Number(p.previewRows))));
    const includeSql = Boolean(p.includeSql);
    const warnings: string[] = [];
    if (data.length % page !== 0) {
      warnings.push("The file size is not a whole number of pages, so the database may be cut short.");
    }
    let db: Database | null = null;
    try {
      const SQL = await getSql();
      db = new SQL.Database(data);
      db.run("PRAGMA query_only = ON;");
      const quick = db.exec("PRAGMA quick_check(1)");
      const qv = quick[0]?.values[0]?.[0];
      if (qv && qv !== "ok") warnings.push(`Integrity check: ${String(qv).slice(0, 160)}`);
      const masterRes = db.exec("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY type, name");
      const objects = masterRes[0]?.values ?? [];
      const tablesMeta: Array<{
        typ: string; name: string; sql: string | null;
        cols: Array<{ name: string; type: string; primaryKey: boolean }>;
        fks: string[]; idx: string[];
      }> = [];
      for (const row of objects) {
        const typ = String(row[0]), oname = String(row[1]), sql = row[3] ? String(row[3]) : null;
        if (typ !== "table" && typ !== "view") continue;
        if (tablesMeta.length >= MAX_SQLITE_OBJECTS) {
          warnings.push(`Only the first ${MAX_SQLITE_OBJECTS} tables and views are shown.`);
          break;
        }
        const tiRes = db.exec(`SELECT cid, name, type, "notnull", dflt_value, pk FROM pragma_table_info(${quoteIdent(oname)})`);
        const cols = (tiRes[0]?.values ?? []).map((c) => ({
          name: String(c[1]),
          type: String(c[2] ?? ""),
          primaryKey: Boolean(c[5]),
        }));
        const fks = typ === "table"
          ? (db.exec(`SELECT id, seq, "table", "from", "to" FROM pragma_foreign_key_list(${quoteIdent(oname)})`)[0]?.values ?? [])
              .map((f) => `${String(f[3])} -> ${String(f[2])}.${String(f[4])}`)
          : [];
        const idx = typ === "table"
          ? (db.exec(`SELECT seq, name FROM pragma_index_list(${quoteIdent(oname)})`)[0]?.values ?? [])
              .map((i) => String(i[1]))
          : [];
        tablesMeta.push({ typ, name: oname, sql, cols, fks, idx });
      }
      const indexes = objects
        .filter((o) => String(o[0]) === "index")
        .map((o) => (includeSql ? { name: String(o[1]), table: String(o[2]), sql: o[3] ? String(o[3]) : null } : { name: String(o[1]), table: String(o[2]) }));
      const triggers = objects
        .filter((o) => String(o[0]) === "trigger")
        .map((o) => ({ name: String(o[1]), table: String(o[2]) }));

      const summary: Array<Record<string, unknown>> = [];
      const previews: Record<string, unknown> = {};
      for (const tm of tablesMeta) {
        const q = quoteIdent(tm.name);
        let count: number | null = null;
        try {
          count = Number(db.exec(`SELECT COUNT(*) FROM ${q}`)[0]?.values[0]?.[0] ?? 0);
        } catch { count = null; }
        const colSummary = tm.cols.map((c) => `${c.name} ${c.type}`.trim() + (c.primaryKey ? " PK" : "")).join(", ");
        const item: Record<string, unknown> = {
          name: tm.name,
          type: tm.typ,
          rows: count,
          columns: colSummary,
          indexes: tm.idx.join(", "),
          foreignKeys: tm.fks.join("; "),
        };
        if (includeSql && tm.sql) item.sql = tm.sql.slice(0, 2000);
        summary.push(item);
        if (previewRows > 0) {
          try {
            const pRes = db.exec(`SELECT * FROM ${q} LIMIT ${previewRows}`);
            const cols = pRes[0]?.columns ?? (db.exec(`SELECT * FROM ${q} LIMIT 0`)[0]?.columns ?? tm.cols.map((c) => c.name));
            const rows = (pRes[0]?.values ?? []).map((r) => r.map(formatSqliteCell));
            previews[tm.name] = { columns: cols, rows };
          } catch {
            previews[tm.name] = { columns: [], rows: [], error: "Could not read this table." };
          }
        }
      }
      const tablesCount = summary.filter((r) => r.type === "table").length;
      const viewsCount = summary.filter((r) => r.type === "view").length;
      const report = {
        file: asciiName(up[0].name),
        sizeBytes: data.length,
        sizeHuman: humanSize(data.length),
        ...header,
        tables: tablesCount,
        views: viewsCount,
        indexCount: indexes.length,
        triggerCount: triggers.length,
        warnings,
        objects: summary,
        previews,
        indexes,
        triggers,
      };
      return new TextOut(JSON.stringify(report, null, 2), `${asciiStem(up[0].name, "database")}-inspection.json`, "application/json", {
        tables: tablesCount,
        views: viewsCount,
      });
    } catch (e) {
      if (typeof (e as { code?: unknown })?.code === "string") throw e;
      throw xErr("SQLITE_INVALID", "This SQLite database is damaged and could not be read.");
    } finally {
      db?.close();
    }
  },
};
