/* Decompression-bomb guard and checksums shared by the compression codecs. */
import { LIMITS } from "../bytes";
import { fail, type Pair } from "../errors";

const BOMB: Pair = [
  "Decompression stopped: the output would exceed the safe limit ({limit}) or expand more than {ratio}x. This looks like a decompression bomb.",
  "ការពន្លាត្រូវបានបញ្ឈប់៖ លទ្ធផលនឹងលើសដែនកំណត់សុវត្ថិភាព ({limit}) ឬពង្រីកលើស {ratio} ដង។ នេះប្រហែលជា decompression bomb។",
];
export const CORRUPT: Pair = ["The {format} data is corrupt or truncated: {detail}.", "ទិន្នន័យ {format} ខូច ឬមិនពេញលេញ៖ {detail}។"];
export const corrupt = (format: string, detail: string): never => fail("CORRUPT_DATA", CORRUPT, { format, detail });

/** Tracks decompressed output size against the absolute cap and the expansion-ratio cap (small outputs are always allowed). */
export class Guard {
  total = 0;
  readonly max: number;
  constructor(inputLen: number, maxBytes: number = LIMITS.outputBytes) {
    this.max = Math.min(maxBytes, Math.max(64 * 1024, inputLen * LIMITS.ratio));
  }
  add(n: number): void {
    this.total += n;
    this.limit(this.total);
  }
  /** Throws when a total output size of `n` bytes is not allowed. */
  limit(n: number): void {
    if (n > this.max) fail("DECOMPRESSION_BOMB", BOMB, { limit: `${Math.round(LIMITS.outputBytes / 1048576)} MiB`, ratio: LIMITS.ratio });
  }
}

/** Growable output buffer that charges every byte to a Guard. */
export class Sink {
  buf: Uint8Array;
  len = 0;
  constructor(
    readonly guard: Guard,
    initial = 1 << 16,
  ) {
    this.buf = new Uint8Array(initial);
  }
  reserve(extra: number): void {
    const need = this.len + extra;
    if (need <= this.buf.length) return;
    this.guard.limit(need);
    const next = new Uint8Array(Math.min(Math.max(need, this.buf.length * 2), this.guard.max));
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }
  push(b: number): void {
    if (this.len === this.buf.length) this.reserve(1);
    this.buf[this.len++] = b;
  }
  write(src: Uint8Array): void {
    this.reserve(src.length);
    this.buf.set(src, this.len);
    this.len += src.length;
  }
  result(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

let crcTable: Uint32Array | undefined;
/** CRC-32 (IEEE, reflected) with a running value. */
export function crc32(data: Uint8Array, prev = 0): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = ~prev >>> 0;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

let crc32cTable: Uint32Array | undefined;
/** CRC-32C (Castagnoli, reflected), used by the Snappy framing format. */
export function crc32c(data: Uint8Array): number {
  if (!crc32cTable) {
    crc32cTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0x82f63b78 ^ (c >>> 1) : c >>> 1;
      crc32cTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crc32cTable[(c ^ data[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

/** xxHash32 (used by the LZ4 frame format). */
export function xxh32(data: Uint8Array, seed = 0): number {
  const P1 = 2654435761;
  const P2 = 2246822519;
  const P3 = 3266489917;
  const P4 = 668265263;
  const P5 = 374761393;
  const rotl = (x: number, r: number) => (x << r) | (x >>> (32 - r));
  const rd = (i: number) => (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24)) >>> 0;
  const n = data.length;
  let i = 0;
  let h: number;
  if (n >= 16) {
    let v1 = (seed + P1 + P2) | 0;
    let v2 = (seed + P2) | 0;
    let v3 = seed | 0;
    let v4 = (seed - P1) | 0;
    const round = (v: number, w: number) => Math.imul(rotl((v + Math.imul(w, P2)) | 0, 13), P1);
    for (; i <= n - 16; i += 16) {
      v1 = round(v1, rd(i));
      v2 = round(v2, rd(i + 4));
      v3 = round(v3, rd(i + 8));
      v4 = round(v4, rd(i + 12));
    }
    h = (rotl(v1, 1) + rotl(v2, 7) + rotl(v3, 12) + rotl(v4, 18)) | 0;
  } else h = (seed + P5) | 0;
  h = (h + n) | 0;
  for (; i <= n - 4; i += 4) h = Math.imul(rotl((h + Math.imul(rd(i), P3)) | 0, 17), P4);
  for (; i < n; i++) h = Math.imul(rotl((h + Math.imul(data[i], P5)) | 0, 11), P1);
  h ^= h >>> 15;
  h = Math.imul(h, P2);
  h ^= h >>> 13;
  h = Math.imul(h, P3);
  h ^= h >>> 16;
  return h >>> 0;
}
