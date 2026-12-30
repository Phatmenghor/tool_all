/* Byte, hex, bigint and base-N helpers shared by every ID engine. Random helpers are unbiased (rejection sampling). */
import { env } from "./env";
import { fail } from "./errors";

const HEX = "0123456789abcdef";
const enc = new TextEncoder();
export const utf8 = (s: string): Uint8Array => enc.encode(s);
export const utf8Decode = (b: Uint8Array): string => new TextDecoder("utf-8", { fatal: false }).decode(b);

export function toHex(b: Uint8Array, upper = false): string {
  let out = "";
  for (const x of b) out += HEX[x >> 4] + HEX[x & 15];
  return upper ? out.toUpperCase() : out;
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, "");
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) fail("invalidHex");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export function bytesToBig(b: Uint8Array): bigint {
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  return n;
}

export function bigToBytes(n: bigint, length: number): Uint8Array {
  if (n < 0n || n >> BigInt(length * 8) !== 0n) fail("valueTooLarge");
  const out = new Uint8Array(length);
  let v = n;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

export function toBase64(b: Uint8Array, url = false, pad = true): string {
  let bin = "";
  for (const x of b) bin += String.fromCharCode(x);
  let s = btoa(bin);
  if (url) s = s.replace(/\+/g, "-").replace(/\//g, "_");
  return pad ? s : s.replace(/=+$/, "");
}

export function fromBase64(raw: string, url = false): Uint8Array {
  let s = raw.trim();
  if (url) s = s.replace(/-/g, "+").replace(/_/g, "/");
  else if (/[-_]/.test(s)) fail("invalidBase64");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) fail("invalidBase64");
  s = s.replace(/=+$/, "");
  if (s.length % 4 === 1) fail("invalidBase64");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Unbiased random integer in [0, max). */
export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max < 1 || max > 2 ** 32) fail("invalidRange");
  if (max === 1) return 0;
  const limit = Math.floor(2 ** 32 / max) * max;
  for (;;) {
    const b = env.random(4);
    const v = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
    if (v < limit) return v % max;
  }
}

/** Random bigint with exactly `bits` random bits. */
export function randomBits(bits: number): bigint {
  const n = Math.ceil(bits / 8);
  const v = bytesToBig(env.random(n));
  return v & ((1n << BigInt(bits)) - 1n);
}

/** A random string over `alphabet` (unbiased, chunked so very long strings stay cheap). */
export function randomString(alphabet: string, length: number): string {
  const chars = [...alphabet];
  if (chars.length < 2) fail("alphabetTooShort");
  const out: string[] = [];
  const mask = (2 << Math.floor(Math.log2(chars.length - 1))) - 1;
  const step = Math.max(8, Math.ceil((mask / chars.length) * length * 1.6));
  while (out.length < length) {
    for (const b of env.random(step)) {
      const idx = b & mask;
      if (idx < chars.length) out.push(chars[idx]);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

/** Encodes a big number in an arbitrary alphabet (no leading-zero preservation; callers handle padding). */
export function bigToBase(n: bigint, alphabet: string, minLength = 0): string {
  const chars = [...alphabet];
  const base = BigInt(chars.length);
  let out = "";
  let v = n;
  if (v === 0n) out = chars[0];
  while (v > 0n) {
    out = chars[Number(v % base)] + out;
    v /= base;
  }
  return out.padStart(minLength, chars[0]);
}

export function baseToBig(s: string, alphabet: string): bigint {
  const chars = [...alphabet];
  const map = new Map(chars.map((c, i) => [c, BigInt(i)]));
  const base = BigInt(chars.length);
  let n = 0n;
  for (const c of s) {
    const d = map.get(c);
    if (d === undefined) fail("invalidCharacter", { char: c });
    n = n * base + d;
  }
  return n;
}

export const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Fixed-width big-endian base-N encoding of bytes: leading zero bytes are preserved with the first alphabet character. */
export function bytesToBaseN(b: Uint8Array, alphabet: string, leadingZeroBytes = true): string {
  let zeros = 0;
  if (leadingZeroBytes) while (zeros < b.length && b[zeros] === 0) zeros += 1;
  const rest = bytesToBig(b.subarray(zeros));
  const body = rest === 0n ? "" : bigToBase(rest, alphabet);
  return [...alphabet][0].repeat(zeros) + body;
}

export function baseNToBytes(s: string, alphabet: string, leadingZeroBytes = true): Uint8Array {
  const first = [...alphabet][0];
  let zeros = 0;
  if (leadingZeroBytes) while (zeros < s.length && s[zeros] === first) zeros += 1;
  const rest = s.slice(zeros);
  const n = rest === "" ? 0n : baseToBig(rest, alphabet);
  const body = n === 0n ? new Uint8Array(0) : bigToBytes(n, Math.ceil(n.toString(16).length / 2));
  return concat(new Uint8Array(zeros), body);
}

/** Splits text into non-empty trimmed lines (also on commas/whitespace when `loose`). */
export function lines(text: string, loose = false): string[] {
  const parts = loose ? text.split(/[\s,;]+/) : text.split(/\r?\n/);
  return parts.map((s) => s.trim()).filter(Boolean);
}
