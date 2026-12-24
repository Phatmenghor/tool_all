/* gzip / zlib / raw deflate through pako with a streaming bomb guard, header parsers and feature-detected native streams. */
import pako from "pako";
import { ERR, fail } from "../errors";
import { concat } from "../bytes";
import { Guard, corrupt, crc32 } from "./guard";

export type DeflateFormat = "gzip" | "zlib" | "raw";
const SLICE = 4096;
const ended = (inf: pako.Inflate): boolean => (inf as unknown as { ended: boolean }).ended;

/** Compresses with pako (deterministic: gzip header mtime is 0). */
export function deflateBytes(data: Uint8Array, format: DeflateFormat, level: number): Uint8Array {
  const opts = { level: level as pako.DeflateOptions["level"], gzip: format === "gzip", raw: format === "raw" };
  return pako.deflate(data, opts);
}

/** Inflates in small slices so a bomb is stopped early; `auto` detects gzip or zlib. Concatenated gzip members are supported. */
export function inflateBytes(data: Uint8Array, format: DeflateFormat | "auto", guard: Guard = new Guard(data.length)): Uint8Array {
  const parts: Uint8Array[] = [];
  const inf = new pako.Inflate(
    format === "raw"
      ? { raw: true }
      : format === "auto"
        ? { windowBits: 15 + 32 }
        : format === "gzip"
          ? { windowBits: 31 }
          : { windowBits: 15 },
  );
  inf.onData = (chunk: Uint8Array) => {
    guard.add(chunk.length);
    parts.push(chunk);
  };
  for (let i = 0; i < data.length; i += SLICE) {
    inf.push(data.subarray(i, Math.min(i + SLICE, data.length)), false);
    if (inf.err) corrupt(format, inf.msg || "invalid stream");
    if (ended(inf)) break;
  }
  if (!ended(inf)) {
    inf.push(new Uint8Array(0), true);
    if (inf.err) corrupt(format, inf.msg || "invalid stream");
    if (!ended(inf)) corrupt(format, "the stream is truncated (no end marker)");
  }
  return parts.length === 1 ? parts[0] : concat(...parts);
}

export interface GzipInfo {
  method: number;
  flags: number;
  mtime: number;
  os: number;
  xfl: number;
  name: string | null;
  comment: string | null;
  headerBytes: number;
  crc32: number | null;
  isize: number | null;
}

const OS_NAMES = [
  "FAT",
  "Amiga",
  "VMS",
  "Unix",
  "VM/CMS",
  "Atari TOS",
  "HPFS",
  "Macintosh",
  "Z-System",
  "CP/M",
  "TOPS-20",
  "NTFS",
  "QDOS",
  "Acorn RISCOS",
];
export const gzipOsName = (os: number): string => (os === 255 ? "unknown" : (OS_NAMES[os] ?? `os ${os}`));

/** Parses a gzip header (RFC 1952) and, when the stream is complete, the CRC-32 / ISIZE trailer. Returns null when it is not gzip. */
export function parseGzip(b: Uint8Array): GzipInfo | null {
  if (b.length < 18 || b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) return null;
  const flags = b[3];
  let p = 10;
  const cstr = (): string | null => {
    const s = p;
    while (p < b.length && b[p] !== 0) p++;
    if (p >= b.length) return null;
    const v = new TextDecoder("latin1").decode(b.subarray(s, p));
    p++;
    return v;
  };
  if (flags & 4) {
    if (p + 2 > b.length) return null;
    p += 2 + (b[p] | (b[p + 1] << 8));
  }
  const name = flags & 8 ? cstr() : null;
  const comment = flags & 16 ? cstr() : null;
  if (flags & 2) p += 2;
  if (p > b.length - 8) return null;
  const t = b.length - 8;
  return {
    method: b[2],
    flags,
    mtime: (b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24)) >>> 0,
    xfl: b[8],
    os: b[9],
    name,
    comment,
    headerBytes: p,
    crc32: (b[t] | (b[t + 1] << 8) | (b[t + 2] << 16) | (b[t + 3] << 24)) >>> 0,
    isize: (b[t + 4] | (b[t + 5] << 8) | (b[t + 6] << 16) | (b[t + 7] << 24)) >>> 0,
  };
}

export interface ZlibInfo {
  method: number;
  windowBits: number;
  level: "fastest" | "fast" | "default" | "best";
  presetDictionary: boolean;
}

/** Validates the 2-byte zlib header (RFC 1950: CM 8, CINFO <= 7, FCHECK) and describes it, or returns null. */
export function parseZlib(b: Uint8Array): ZlibInfo | null {
  if (b.length < 6) return null;
  const cmf = b[0];
  const flg = b[1];
  if ((cmf & 15) !== 8 || cmf >>> 4 > 7 || ((cmf << 8) | flg) % 31 !== 0) return null;
  return {
    method: 8,
    windowBits: (cmf >>> 4) + 8,
    level: (["fastest", "fast", "default", "best"] as const)[flg >>> 6],
    presetDictionary: (flg & 0x20) !== 0,
  };
}

/** True when the CRC-32 of the data equals the gzip trailer (used by the inspectors). */
export const gzipCrcOk = (data: Uint8Array, info: GzipInfo): boolean => info.crc32 === crc32(data);

/** Native CompressionStream / DecompressionStream formats the current runtime supports (feature-detected once). */
const nativeCache = new Map<string, boolean>();
export function nativeSupported(format: "brotli" | "zstd", dir: "compress" | "decompress"): boolean {
  const key = `${format}:${dir}`;
  let ok = nativeCache.get(key);
  if (ok === undefined) {
    try {
      const Ctor =
        dir === "compress"
          ? (globalThis as { CompressionStream?: new (f: string) => unknown }).CompressionStream
          : (globalThis as { DecompressionStream?: new (f: string) => unknown }).DecompressionStream;
      ok = typeof Ctor === "function" && !!new Ctor(format);
    } catch {
      ok = false;
    }
    nativeCache.set(key, ok);
  }
  return ok;
}

/** Runs bytes through a native stream, charging output to the guard while reading. */
export async function nativeTransform(
  format: "brotli" | "zstd",
  dir: "compress" | "decompress",
  data: Uint8Array,
  guard: Guard,
): Promise<Uint8Array> {
  if (!nativeSupported(format, dir)) {
    const what = `${format === "brotli" ? "Brotli" : "Zstandard"} ${dir === "compress" ? "compression" : "decompression"} (CompressionStream)`;
    return fail("UNSUPPORTED", ERR.unsupported, { what });
  }
  const g = globalThis as unknown as {
    CompressionStream: new (f: string) => GenericTransformStream;
    DecompressionStream: new (f: string) => GenericTransformStream;
  };
  const ts = dir === "compress" ? new g.CompressionStream(format) : new g.DecompressionStream(format);
  const writer = ts.writable.getWriter();
  const writing = writer.write(data as BufferSource).then(() => writer.close());
  writing.catch(() => undefined);
  const reader = ts.readable.getReader();
  const parts: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      guard.add(value.length);
      parts.push(value);
    }
    await writing;
  } catch (e) {
    await reader.cancel().catch(() => undefined);
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return corrupt(format === "brotli" ? "Brotli" : "Zstandard", "invalid or truncated stream");
  }
  return concat(...parts);
}
