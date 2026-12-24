/* LZ4 block and frame (v1.6.x) compressor and decompressor in pure TypeScript. */
import { concat } from "../bytes";
import { Guard, Sink, corrupt, xxh32 } from "./guard";

const MAGIC = 0x184d2204;
const MIN_MATCH = 4;
const MF_LIMIT = 12;
const LAST_LITERALS = 5;
export const LZ4_BLOCK_SIZES: Record<string, number> = { "64k": 65536, "256k": 262144, "1m": 1048576, "4m": 4194304 };
const BD_ID: Record<string, number> = { "64k": 4, "256k": 5, "1m": 6, "4m": 7 };
const u32 = (d: Uint8Array, i: number) => (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24)) >>> 0;
const le32 = (n: number) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);

function writeLen(out: number[], n: number): void {
  while (n >= 255) {
    out.push(255);
    n -= 255;
  }
  out.push(n);
}

/** Compresses one independent block (no frame header). */
export function lz4CompressBlock(src: Uint8Array): Uint8Array {
  const n = src.length;
  const out: number[] = [];
  const emit = (litStart: number, litEnd: number, matchLen: number, offset: number) => {
    const lit = litEnd - litStart;
    const ml = matchLen > 0 ? matchLen - MIN_MATCH : 0;
    out.push((Math.min(lit, 15) << 4) | (matchLen > 0 ? Math.min(ml, 15) : 0));
    if (lit >= 15) writeLen(out, lit - 15);
    for (let i = litStart; i < litEnd; i++) out.push(src[i]);
    if (matchLen > 0) {
      out.push(offset & 255, offset >>> 8);
      if (ml >= 15) writeLen(out, ml - 15);
    }
  };
  if (n < MF_LIMIT + 1) {
    emit(0, n, 0, 0);
    return Uint8Array.from(out);
  }
  const table = new Int32Array(1 << 16).fill(-1);
  const hash = (i: number) => Math.imul(u32(src, i), 2654435761) >>> 16;
  const matchEnd = n - LAST_LITERALS;
  const limit = n - MF_LIMIT;
  let anchor = 0;
  let i = 0;
  while (i < limit) {
    const h = hash(i);
    const ref = table[h];
    table[h] = i;
    if (ref >= 0 && i - ref <= 65535 && u32(src, ref) === u32(src, i)) {
      let len = MIN_MATCH;
      while (i + len < matchEnd && src[ref + len] === src[i + len]) len++;
      emit(anchor, i, len, i - ref);
      i += len;
      anchor = i;
    } else i++;
  }
  emit(anchor, n, 0, 0);
  return Uint8Array.from(out);
}

/** Decodes one block, appending to `sink` (matches may point into earlier output for linked blocks). */
export function lz4DecodeBlock(src: Uint8Array, sink: Sink, minPos = 0): void {
  let i = 0;
  const n = src.length;
  const readLen = (base: number): number => {
    let len = base;
    if (base === 15) {
      let b: number;
      do {
        if (i >= n) corrupt("LZ4", "length runs past the end of the block");
        b = src[i++];
        len += b;
      } while (b === 255);
    }
    return len;
  };
  while (i < n) {
    const token = src[i++];
    const lit = readLen(token >>> 4);
    if (i + lit > n) corrupt("LZ4", "literal run exceeds the block");
    sink.reserve(lit);
    sink.buf.set(src.subarray(i, i + lit), sink.len);
    sink.len += lit;
    i += lit;
    if (i >= n) break;
    if (i + 2 > n) corrupt("LZ4", "missing match offset");
    const offset = src[i] | (src[i + 1] << 8);
    i += 2;
    if (offset === 0 || offset > sink.len - minPos) corrupt("LZ4", "invalid match offset");
    const len = readLen(token & 15) + MIN_MATCH;
    sink.reserve(len);
    let from = sink.len - offset;
    for (let k = 0; k < len; k++) sink.buf[sink.len++] = sink.buf[from++];
  }
}

export interface Lz4Options {
  blockSize?: "64k" | "256k" | "1m" | "4m";
  contentChecksum?: boolean;
  contentSize?: boolean;
}

/** Compresses to an LZ4 frame with independent blocks. */
export function lz4CompressFrame(src: Uint8Array, o: Lz4Options = {}): Uint8Array {
  const bs = o.blockSize ?? "4m";
  const cs = o.contentChecksum ?? true;
  const withSize = o.contentSize ?? true;
  const flg = 0x40 | 0x20 | (cs ? 0x04 : 0) | (withSize ? 0x08 : 0);
  const desc: number[] = [flg, BD_ID[bs] << 4];
  if (withSize)
    for (let k = 0; k < 8; k++)
      desc.push(k < 4 ? (src.length >>> (8 * k)) & 255 : (Math.floor(src.length / 2 ** 32) >>> (8 * (k - 4))) & 255);
  const descBytes = Uint8Array.from(desc);
  const parts: Uint8Array[] = [le32(MAGIC), descBytes, Uint8Array.of((xxh32(descBytes) >>> 8) & 255)];
  const max = LZ4_BLOCK_SIZES[bs];
  for (let p = 0; p < src.length; p += max) {
    const chunk = src.subarray(p, Math.min(p + max, src.length));
    const c = lz4CompressBlock(chunk);
    if (c.length < chunk.length) parts.push(le32(c.length), c);
    else parts.push(le32(chunk.length | 0x80000000), chunk);
  }
  parts.push(le32(0));
  if (cs) parts.push(le32(xxh32(src)));
  return concat(...parts);
}

export interface Lz4FrameInfo {
  frames: number;
  blockIndependent: boolean;
  blockChecksum: boolean;
  contentChecksum: boolean;
  contentSize: number | null;
  blockMaxBytes: number;
  checksumVerified: boolean;
}

/** Decodes one or more concatenated LZ4 frames (skippable frames are ignored), verifying every checksum. */
export function lz4DecompressFrame(src: Uint8Array, guard: Guard = new Guard(src.length)): { data: Uint8Array; info: Lz4FrameInfo } {
  const sink = new Sink(guard);
  let p = 0;
  const info: Lz4FrameInfo = {
    frames: 0,
    blockIndependent: true,
    blockChecksum: false,
    contentChecksum: false,
    contentSize: null,
    blockMaxBytes: 0,
    checksumVerified: false,
  };
  const need = (n: number) => {
    if (p + n > src.length) corrupt("LZ4", "frame is truncated");
  };
  while (p < src.length) {
    need(4);
    const magic = u32(src, p);
    if ((magic & 0xfffffff0) >>> 0 === 0x184d2a50) {
      need(8);
      p += 8 + u32(src, p + 4);
      if (p > src.length) corrupt("LZ4", "skippable frame is truncated");
      continue;
    }
    if (magic !== MAGIC) corrupt("LZ4", `bad magic number 0x${magic.toString(16)}`);
    p += 4;
    need(3);
    const flg = src[p];
    const bd = src[p + 1];
    if (flg >>> 6 !== 1) corrupt("LZ4", "unsupported frame version");
    if ((flg & 0x02) !== 0 || (bd & 0x8f) !== 0) corrupt("LZ4", "reserved header bits are set");
    const hasSize = (flg & 0x08) !== 0;
    const hasDict = (flg & 0x01) !== 0;
    const blockSum = (flg & 0x10) !== 0;
    const contentSum = (flg & 0x04) !== 0;
    const descLen = 2 + (hasSize ? 8 : 0) + (hasDict ? 4 : 0);
    need(descLen + 1);
    if (((xxh32(src.subarray(p, p + descLen)) >>> 8) & 255) !== src[p + descLen]) corrupt("LZ4", "frame header checksum mismatch");
    const bsId = (bd >>> 4) & 7;
    if (bsId < 4) corrupt("LZ4", "invalid block size id");
    info.frames++;
    info.blockIndependent = (flg & 0x20) !== 0;
    info.blockChecksum = blockSum;
    info.contentChecksum = contentSum;
    info.blockMaxBytes = 1 << (8 + 2 * bsId);
    if (hasSize) info.contentSize = u32(src, p + 2) + u32(src, p + 6) * 2 ** 32;
    p += descLen + 1;
    const frameStart = sink.len;
    for (;;) {
      need(4);
      const raw = u32(src, p);
      p += 4;
      if (raw === 0) break;
      const stored = (raw & 0x80000000) !== 0;
      const size = raw & 0x7fffffff;
      if (size > info.blockMaxBytes) corrupt("LZ4", "block is larger than the declared maximum");
      need(size + (blockSum ? 4 : 0));
      const block = src.subarray(p, p + size);
      if (blockSum && xxh32(block) !== u32(src, p + size)) corrupt("LZ4", "block checksum mismatch");
      if (stored) sink.write(block);
      else {
        const before = sink.len;
        lz4DecodeBlock(block, sink, info.blockIndependent ? before : frameStart);
        if (sink.len - before > info.blockMaxBytes) corrupt("LZ4", "block expands beyond the declared maximum");
      }
      p += size + (blockSum ? 4 : 0);
    }
    if (contentSum) {
      need(4);
      if (xxh32(sink.buf.subarray(frameStart, sink.len)) !== u32(src, p)) corrupt("LZ4", "content checksum mismatch");
      info.checksumVerified = true;
      p += 4;
    }
    if (info.contentSize !== null && info.contentSize !== sink.len - frameStart)
      corrupt("LZ4", "content size does not match the decoded data");
  }
  if (info.frames === 0) corrupt("LZ4", "no LZ4 frame found");
  return { data: sink.result(), info };
}
