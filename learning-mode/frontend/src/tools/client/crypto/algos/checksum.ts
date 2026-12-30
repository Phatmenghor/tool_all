/* Non-cryptographic checksums and fast hashes (CRC family, Adler, Fletcher, FNV, MurmurHash3, SipHash, xxHash via hash-wasm). Detect accidents, never attacks. */
import { fromHex, toHex } from "../core/bytes";

export interface CrcModel {
  width: 8 | 16 | 32 | 64;
  poly: bigint;
  init: bigint;
  refin: boolean;
  refout: boolean;
  xorout: bigint;
  check: string;
}

/** Catalogue entries of the Rocksoft CRC model (check = CRC of the ASCII text 123456789). */
export const CRC_MODELS: Record<string, CrcModel> = {
  crc8: { width: 8, poly: 0x07n, init: 0n, refin: false, refout: false, xorout: 0n, check: "f4" },
  "crc8-maxim": { width: 8, poly: 0x31n, init: 0n, refin: true, refout: true, xorout: 0n, check: "a1" },
  "crc16-arc": { width: 16, poly: 0x8005n, init: 0n, refin: true, refout: true, xorout: 0n, check: "bb3d" },
  "crc16-ccitt-false": { width: 16, poly: 0x1021n, init: 0xffffn, refin: false, refout: false, xorout: 0n, check: "29b1" },
  "crc16-xmodem": { width: 16, poly: 0x1021n, init: 0n, refin: false, refout: false, xorout: 0n, check: "31c3" },
  "crc16-modbus": { width: 16, poly: 0x8005n, init: 0xffffn, refin: true, refout: true, xorout: 0n, check: "4b37" },
  "crc16-kermit": { width: 16, poly: 0x1021n, init: 0n, refin: true, refout: true, xorout: 0n, check: "2189" },
  "crc16-x25": { width: 16, poly: 0x1021n, init: 0xffffn, refin: true, refout: true, xorout: 0xffffn, check: "906e" },
  crc32: { width: 32, poly: 0x04c11db7n, init: 0xffffffffn, refin: true, refout: true, xorout: 0xffffffffn, check: "cbf43926" },
  "crc32-bzip2": { width: 32, poly: 0x04c11db7n, init: 0xffffffffn, refin: false, refout: false, xorout: 0xffffffffn, check: "fc891918" },
  crc32c: { width: 32, poly: 0x1edc6f41n, init: 0xffffffffn, refin: true, refout: true, xorout: 0xffffffffn, check: "e3069283" },
  "crc64-xz": {
    width: 64,
    poly: 0x42f0e1eba9ea3693n,
    init: 0xffffffffffffffffn,
    refin: true,
    refout: true,
    xorout: 0xffffffffffffffffn,
    check: "995dc9bbdf1939fa",
  },
  "crc64-ecma-182": { width: 64, poly: 0x42f0e1eba9ea3693n, init: 0n, refin: false, refout: false, xorout: 0n, check: "6c40df5f0b497347" },
};

const tables = new Map<string, bigint[]>();
const reflect = (v: bigint, w: number): bigint => {
  let r = 0n;
  for (let i = 0; i < w; i++) if ((v >> BigInt(i)) & 1n) r |= 1n << BigInt(w - 1 - i);
  return r;
};

/** CRC of the data under a catalogue model; returns the value as fixed-width hex. */
export function crc(model: string, data: Uint8Array): string {
  const m = CRC_MODELS[model];
  const w = BigInt(m.width);
  const mask = (1n << w) - 1n;
  let t = tables.get(model);
  if (!t) {
    t = [];
    const rpoly = reflect(m.poly, m.width);
    for (let i = 0; i < 256; i++) {
      let r = m.refin ? BigInt(i) : BigInt(i) << (w - 8n);
      for (let k = 0; k < 8; k++) {
        if (m.refin) r = r & 1n ? (r >> 1n) ^ rpoly : r >> 1n;
        else r = (r >> (w - 1n)) & 1n ? ((r << 1n) ^ m.poly) & mask : (r << 1n) & mask;
      }
      t.push(r);
    }
    tables.set(model, t);
  }
  let c = m.refin ? reflect(m.init, m.width) : m.init;
  if (m.width <= 32) {
    // fast path with plain numbers
    let n = Number(c);
    const tn = t.map(Number);
    if (m.refin) for (const b of data) n = (tn[(n ^ b) & 0xff] ^ (n >>> 8)) >>> 0;
    else {
      const sh = m.width - 8;
      const mk = m.width === 32 ? 0xffffffff : (1 << m.width) - 1;
      for (const b of data) n = (((n << 8) >>> 0) ^ tn[((n >>> sh) ^ b) & 0xff]) & mk;
      n >>>= 0;
    }
    c = BigInt(n);
  } else if (m.refin) for (const b of data) c = t[Number((c ^ BigInt(b)) & 0xffn)] ^ (c >> 8n);
  else for (const b of data) c = ((c << 8n) & mask) ^ t[Number(((c >> (w - 8n)) ^ BigInt(b)) & 0xffn)];
  if (m.refin !== m.refout) c = reflect(c, m.width);
  c = (c ^ m.xorout) & mask;
  return c.toString(16).padStart(m.width / 4, "0");
}

export function adler32(data: Uint8Array): string {
  let a = 1;
  let b = 0;
  for (const x of data) {
    a = (a + x) % 65521;
    b = (b + a) % 65521;
  }
  return (((b << 16) | a) >>> 0).toString(16).padStart(8, "0");
}

/** Fletcher-16/32/64 over little-endian words (zero padded), as in the usual reference descriptions. */
export function fletcher(bits: 16 | 32 | 64, data: Uint8Array): string {
  const wordBytes = bits / 16;
  const mod = (1n << BigInt(bits / 2)) - 1n;
  let s1 = 0n;
  let s2 = 0n;
  for (let i = 0; i < data.length; i += wordBytes) {
    let w = 0n;
    for (let j = wordBytes - 1; j >= 0; j--) w = (w << 8n) | BigInt(data[i + j] ?? 0);
    s1 = (s1 + w) % mod;
    s2 = (s2 + s1) % mod;
  }
  return ((s2 << BigInt(bits / 2)) | s1).toString(16).padStart(bits / 4, "0");
}

const FNV: Record<number, { offset: bigint; prime: bigint }> = {
  32: { offset: 0x811c9dc5n, prime: 0x01000193n },
  64: { offset: 0xcbf29ce484222325n, prime: 0x100000001b3n },
  128: { offset: 0x6c62272e07bb014262b821756295c58dn, prime: 0x0000000001000000000000000000013bn },
};

export function fnv(bits: 32 | 64 | 128, variant: "1" | "1a", data: Uint8Array): string {
  const { offset, prime } = FNV[bits];
  const mask = (1n << BigInt(bits)) - 1n;
  let h = offset;
  for (const b of data) {
    if (variant === "1") h = ((h * prime) & mask) ^ BigInt(b);
    else h = ((h ^ BigInt(b)) * prime) & mask;
  }
  return h.toString(16).padStart(bits / 4, "0");
}

const rotl32 = (x: number, r: number) => ((x << r) | (x >>> (32 - r))) >>> 0;
const M32 = 0xffffffffn;

export function murmur3_32(data: Uint8Array, seed = 0): string {
  let h = seed >>> 0;
  const n = data.length;
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let i = 0;
  for (; i + 4 <= n; i += 4) {
    let k = view.getUint32(i, true);
    k = Math.imul(k, c1);
    k = rotl32(k, 15);
    k = Math.imul(k, c2);
    h ^= k;
    h = rotl32(h, 13);
    h = (Math.imul(h, 5) + 0xe6546b64) >>> 0;
  }
  let k = 0;
  const rest = n & 3;
  if (rest >= 3) k ^= data[i + 2] << 16;
  if (rest >= 2) k ^= data[i + 1] << 8;
  if (rest >= 1) {
    k ^= data[i];
    k = Math.imul(k, c1);
    k = rotl32(k, 15);
    k = Math.imul(k, c2);
    h ^= k;
  }
  h ^= n;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0).toString(16).padStart(8, "0");
}

const M64 = (1n << 64n) - 1n;
const rotl64 = (x: bigint, r: bigint) => ((x << r) | (x >> (64n - r))) & M64;
const fmix64 = (k: bigint) => {
  k ^= k >> 33n;
  k = (k * 0xff51afd7ed558ccdn) & M64;
  k ^= k >> 33n;
  k = (k * 0xc4ceb9fe1a85ec53n) & M64;
  return k ^ (k >> 33n);
};

/** MurmurHash3 x64 128-bit (the 128-bit output as the reference prints it: h1 then h2, each big-endian hex of the little-endian words). */
export function murmur3_x64_128(data: Uint8Array, seed = 0): string {
  const c1 = 0x87c37b91114253d5n;
  const c2 = 0x4cf5ad432745937fn;
  let h1 = BigInt(seed >>> 0);
  let h2 = h1;
  const n = data.length;
  const rd = (o: number) => {
    let v = 0n;
    for (let j = 7; j >= 0; j--) v = (v << 8n) | BigInt(data[o + j] ?? 0);
    return v;
  };
  const nb = Math.floor(n / 16);
  for (let b = 0; b < nb; b++) {
    let k1 = rd(b * 16);
    let k2 = rd(b * 16 + 8);
    k1 = (rotl64((k1 * c1) & M64, 31n) * c2) & M64;
    h1 ^= k1;
    h1 = (((rotl64(h1, 27n) + h2) & M64) * 5n + 0x52dce729n) & M64;
    k2 = (rotl64((k2 * c2) & M64, 33n) * c1) & M64;
    h2 ^= k2;
    h2 = (((rotl64(h2, 31n) + h1) & M64) * 5n + 0x38495ab5n) & M64;
  }
  const tail = data.subarray(nb * 16);
  let k1 = 0n;
  let k2 = 0n;
  for (let i = tail.length - 1; i >= 0; i--) {
    if (i >= 8) k2 = (k2 << 8n) | BigInt(tail[i]);
  }
  for (let i = Math.min(tail.length, 8) - 1; i >= 0; i--) k1 = (k1 << 8n) | BigInt(tail[i]);
  if (tail.length > 8) {
    k2 = (rotl64((k2 * c2) & M64, 33n) * c1) & M64;
    h2 ^= k2;
  }
  if (tail.length > 0) {
    k1 = (rotl64((k1 * c1) & M64, 31n) * c2) & M64;
    h1 ^= k1;
  }
  h1 ^= BigInt(n);
  h2 ^= BigInt(n);
  h1 = (h1 + h2) & M64;
  h2 = (h2 + h1) & M64;
  h1 = fmix64(h1);
  h2 = fmix64(h2);
  h1 = (h1 + h2) & M64;
  h2 = (h2 + h1) & M64;
  return h1.toString(16).padStart(16, "0") + h2.toString(16).padStart(16, "0");
}
void M32;

/** SipHash-c-d with a 128-bit key (64-bit output). Defaults to the standard SipHash-2-4. */
export function siphash(key: Uint8Array, data: Uint8Array, c = 2, d = 4): string {
  const rd = (b: Uint8Array, o: number) => {
    let v = 0n;
    for (let j = 7; j >= 0; j--) v = (v << 8n) | BigInt(b[o + j] ?? 0);
    return v;
  };
  const k0 = rd(key, 0);
  const k1 = rd(key, 8);
  let v0 = 0x736f6d6570736575n ^ k0;
  let v1 = 0x646f72616e646f6dn ^ k1;
  let v2 = 0x6c7967656e657261n ^ k0;
  let v3 = 0x7465646279746573n ^ k1;
  const round = () => {
    v0 = (v0 + v1) & M64;
    v1 = rotl64(v1, 13n);
    v1 ^= v0;
    v0 = rotl64(v0, 32n);
    v2 = (v2 + v3) & M64;
    v3 = rotl64(v3, 16n);
    v3 ^= v2;
    v0 = (v0 + v3) & M64;
    v3 = rotl64(v3, 21n);
    v3 ^= v0;
    v2 = (v2 + v1) & M64;
    v1 = rotl64(v1, 17n);
    v1 ^= v2;
    v2 = rotl64(v2, 32n);
  };
  const n = data.length;
  const end = n - (n % 8);
  for (let i = 0; i < end; i += 8) {
    const m = rd(data, i);
    v3 ^= m;
    for (let r = 0; r < c; r++) round();
    v0 ^= m;
  }
  let b = BigInt(n & 0xff) << 56n;
  for (let i = 0; i < n % 8; i++) b |= BigInt(data[end + i]) << BigInt(8 * i);
  v3 ^= b;
  for (let r = 0; r < c; r++) round();
  v0 ^= b;
  v2 ^= 0xffn;
  for (let r = 0; r < d; r++) round();
  const out = v0 ^ v1 ^ v2 ^ v3;
  // reference prints the 8 output bytes little-endian
  const bytes = new Uint8Array(8);
  for (let i = 0; i < 8; i++) bytes[i] = Number((out >> BigInt(8 * i)) & 0xffn);
  return toHex(bytes);
}

/** xxHash family through hash-wasm (WASM). */
export async function xxhash(kind: "xxh32" | "xxh64" | "xxh3" | "xxh128", data: Uint8Array): Promise<string> {
  const hw = await import("hash-wasm");
  if (kind === "xxh32") return hw.xxhash32(data);
  if (kind === "xxh64") return hw.xxhash64(data);
  if (kind === "xxh3") return hw.xxhash3(data);
  return hw.xxhash128(data);
}

void fromHex;
