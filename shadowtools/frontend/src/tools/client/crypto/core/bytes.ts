/* Byte helpers shared by every crypto tool: text/hex/Base64 parsing and formatting, secure randomness, constant-time compare. */
import { fail } from "./errors";

export const MAX_BYTES = 8 * 1024 * 1024;
export type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: false });

export const utf8 = (s: string): Bytes => enc.encode(s) as Bytes;
export const fromUtf8 = (b: Uint8Array): string => dec.decode(b);
export const strictUtf8 = (b: Uint8Array): string | null => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return null;
  }
};

export function toHex(b: Uint8Array, upper = false): string {
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return upper ? s.toUpperCase() : s;
}

export function fromHex(s: string, field = "hex"): Bytes {
  const t = s.replace(/[\s:]/g, "").replace(/^0x/i, "");
  if (t.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(t)) fail("badHex", { field });
  const out = new Uint8Array(t.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(t.slice(i * 2, i * 2 + 2), 16);
  return out as Bytes;
}

export function toBase64(b: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(s: string, field = "base64"): Bytes {
  const t = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]*$/.test(t) || t.length % 4 === 1) fail("badBase64", { field });
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out as Bytes;
}

export const toBase64Url = (b: Uint8Array): string => toBase64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export type InEnc = "utf8" | "hex" | "base64" | "base64url";
export type OutEnc = "hex" | "HEX" | "base64" | "base64url";
export const IN_ENCODINGS: readonly InEnc[] = ["utf8", "hex", "base64", "base64url"];
export const OUT_ENCODINGS: readonly OutEnc[] = ["hex", "HEX", "base64", "base64url"];

/** Parses user text as bytes in the chosen encoding. */
export function parseBytes(value: string, e: InEnc, field = "input"): Bytes {
  const out = e === "utf8" ? utf8(value) : e === "hex" ? fromHex(value, field) : fromBase64(value, field);
  if (out.length > MAX_BYTES) fail("tooLarge", { limit: "8 MiB" });
  return out;
}

/** Formats bytes in the chosen output encoding. */
export function formatBytes(b: Uint8Array, e: OutEnc = "hex"): string {
  return e === "hex" ? toHex(b) : e === "HEX" ? toHex(b, true) : e === "base64" ? toBase64(b) : toBase64Url(b);
}

/** Secure random bytes (WebCrypto). */
export function randomBytes(n: number): Bytes {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out as Bytes;
}

/** Uniform random integer in [0, max) without modulo bias. */
export function randomInt(max: number): number {
  if (!Number.isSafeInteger(max) || max < 1 || max > 2 ** 32) fail("badNumber", { field: "max", min: 1, max: 2 ** 32 });
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out as Bytes;
}

/** Constant-time equality of two byte strings. */
export function ctEqual(a: Uint8Array, b: Uint8Array): boolean {
  let d = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) d |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return d === 0;
}

export const bigToBytes = (n: bigint, len?: number): Bytes => {
  let h = n.toString(16);
  if (h.length % 2) h = "0" + h;
  const b = fromHex(h);
  if (len === undefined || len === b.length) return b;
  const out = new Uint8Array(len);
  out.set(b.length > len ? b.subarray(b.length - len) : b, Math.max(0, len - b.length));
  return out as Bytes;
};
export const bytesToBig = (b: Uint8Array): bigint => (b.length ? BigInt("0x" + toHex(b)) : 0n);
