/* Snappy raw block and framing format (with masked CRC-32C) in pure TypeScript. */
import { concat } from "../bytes";
import { Guard, Sink, corrupt, crc32c } from "./guard";

const STREAM_ID = Uint8Array.of(0xff, 0x06, 0x00, 0x00, 0x73, 0x4e, 0x61, 0x50, 0x70, 0x59);
const CHUNK = 65536;
const u32 = (d: Uint8Array, i: number) => (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24)) >>> 0;
const maskCrc = (c: number) => ((((c >>> 15) | (c << 17)) >>> 0) + 0xa282ead8) >>> 0;
const le32 = (n: number) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);

function varint(n: number): number[] {
  const out: number[] = [];
  while (n >= 128) {
    out.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return out;
}

function emitLiteral(out: number[], src: Uint8Array, start: number, end: number): void {
  const len = end - start;
  if (len <= 0) return;
  const m = len - 1;
  if (m < 60) out.push(m << 2);
  else if (m < 256) out.push(60 << 2, m);
  else if (m < 65536) out.push(61 << 2, m & 255, m >>> 8);
  else if (m < 1 << 24) out.push(62 << 2, m & 255, (m >>> 8) & 255, m >>> 16);
  else out.push(63 << 2, m & 255, (m >>> 8) & 255, (m >>> 16) & 255, m >>> 24);
  for (let i = start; i < end; i++) out.push(src[i]);
}

function emitCopy(out: number[], offset: number, len: number): void {
  while (len > 0) {
    const l = len >= 68 ? 64 : len > 64 ? 60 : len;
    if (l >= 4 && l <= 11 && offset < 2048) out.push(1 | ((l - 4) << 2) | ((offset >>> 8) << 5), offset & 255);
    else out.push(2 | ((l - 1) << 2), offset & 255, offset >>> 8);
    len -= l;
  }
}

/** Compresses one raw Snappy block (varint length preamble + elements); offsets are limited to 64 KiB. */
export function snappyCompressBlock(src: Uint8Array): Uint8Array {
  const n = src.length;
  const out = varint(n);
  const table = new Int32Array(1 << 14).fill(-1);
  const hash = (i: number) => Math.imul(u32(src, i), 0x1e35a7bd) >>> 18;
  let anchor = 0;
  let i = 0;
  while (i + 4 <= n) {
    const h = hash(i);
    const ref = table[h];
    table[h] = i;
    if (ref >= 0 && i - ref < 65536 && u32(src, ref) === u32(src, i)) {
      let len = 4;
      while (i + len < n && src[ref + len] === src[i + len]) len++;
      emitLiteral(out, src, anchor, i);
      emitCopy(out, i - ref, len);
      i += len;
      anchor = i;
    } else i++;
  }
  emitLiteral(out, src, anchor, n);
  return Uint8Array.from(out);
}

/** Reads the varint preamble: the declared uncompressed length and the header size. */
export function snappyHeader(src: Uint8Array): { length: number; headerBytes: number } {
  let length = 0;
  let shift = 1;
  for (let i = 0; i < Math.min(5, src.length); i++) {
    length += (src[i] & 127) * shift;
    if (!(src[i] & 128)) return { length, headerBytes: i + 1 };
    shift *= 128;
  }
  return corrupt("Snappy", "invalid length preamble");
}

/** Decodes a raw Snappy block. */
export function snappyDecompressBlock(src: Uint8Array, guard: Guard = new Guard(src.length)): Uint8Array {
  const { length, headerBytes } = snappyHeader(src);
  guard.limit(length);
  const out = new Uint8Array(length);
  let o = 0;
  let i = headerBytes;
  const n = src.length;
  while (i < n) {
    const tag = src[i++];
    const kind = tag & 3;
    if (kind === 0) {
      let len = tag >>> 2;
      if (len >= 60) {
        const extra = len - 59;
        if (i + extra > n) corrupt("Snappy", "literal length is truncated");
        len = 0;
        for (let k = 0; k < extra; k++) len += src[i + k] * 2 ** (8 * k);
        i += extra;
      }
      len += 1;
      if (i + len > n || o + len > length) corrupt("Snappy", "literal exceeds the block");
      out.set(src.subarray(i, i + len), o);
      i += len;
      o += len;
    } else {
      let len: number;
      let offset: number;
      if (kind === 1) {
        if (i + 1 > n) corrupt("Snappy", "copy is truncated");
        len = ((tag >>> 2) & 7) + 4;
        offset = ((tag >>> 5) << 8) | src[i++];
      } else if (kind === 2) {
        if (i + 2 > n) corrupt("Snappy", "copy is truncated");
        len = (tag >>> 2) + 1;
        offset = src[i] | (src[i + 1] << 8);
        i += 2;
      } else {
        if (i + 4 > n) corrupt("Snappy", "copy is truncated");
        len = (tag >>> 2) + 1;
        offset = u32(src, i);
        i += 4;
      }
      if (offset === 0 || offset > o || o + len > length) corrupt("Snappy", "invalid copy offset or length");
      for (let k = 0; k < len; k++, o++) out[o] = out[o - offset];
    }
  }
  if (o !== length) corrupt("Snappy", `decoded ${o} bytes but the preamble says ${length}`);
  return out;
}

/** Compresses to the Snappy framing format (stream identifier + 64 KiB chunks with masked CRC-32C). */
export function snappyCompressFramed(src: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [STREAM_ID];
  for (let p = 0; p < src.length; p += CHUNK) {
    const chunk = src.subarray(p, Math.min(p + CHUNK, src.length));
    const crc = le32(maskCrc(crc32c(chunk)));
    const c = snappyCompressBlock(chunk);
    const useRaw = c.length >= chunk.length;
    const body = useRaw ? chunk : c;
    const len = body.length + 4;
    parts.push(Uint8Array.of(useRaw ? 1 : 0, len & 255, (len >>> 8) & 255, len >>> 16), crc, body);
  }
  return concat(...parts);
}

/** Decodes the Snappy framing format, verifying every chunk CRC. */
export function snappyDecompressFramed(src: Uint8Array, guard: Guard = new Guard(src.length)): { data: Uint8Array; chunks: number } {
  const sink = new Sink(guard);
  let p = 0;
  let chunks = 0;
  let seenId = false;
  while (p < src.length) {
    if (p + 4 > src.length) corrupt("Snappy", "chunk header is truncated");
    const type = src[p];
    const len = src[p + 1] | (src[p + 2] << 8) | (src[p + 3] << 16);
    p += 4;
    if (p + len > src.length) corrupt("Snappy", "chunk is truncated");
    const body = src.subarray(p, p + len);
    p += len;
    if (type === 0xff) {
      if (len !== 6 || String.fromCharCode(...body) !== "sNaPpY") corrupt("Snappy", "bad stream identifier");
      seenId = true;
      continue;
    }
    if (!seenId) corrupt("Snappy", "the stream does not start with the sNaPpY identifier");
    if (type === 0 || type === 1) {
      if (len < 4) corrupt("Snappy", "chunk is too short");
      const data = type === 0 ? snappyDecompressBlock(body.subarray(4), new Guard(src.length, guard.max - sink.len)) : body.subarray(4);
      if (data.length > CHUNK) corrupt("Snappy", "chunk is larger than 64 KiB");
      if (maskCrc(crc32c(data)) !== u32(body, 0)) corrupt("Snappy", "chunk checksum mismatch");
      sink.write(data);
      chunks++;
    } else if (type >= 2 && type <= 0x7f) corrupt("Snappy", `unskippable reserved chunk type 0x${type.toString(16)}`);
  }
  if (!seenId) corrupt("Snappy", "empty stream");
  return { data: sink.result(), chunks };
}
