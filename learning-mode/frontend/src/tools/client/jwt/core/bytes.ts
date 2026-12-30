/* Byte, Base64URL and hex helpers for JWT tooling. Strict by default: tokens never use padding or the standard alphabet. */
import { b64Decode, b64Encode } from "../../encoding/core/filebytes";
import { ERR, failErr } from "./errors";

export type Bytes = Uint8Array<ArrayBuffer>;
export const MAX_TOKEN_CHARS = 1_000_000;

const enc = new TextEncoder();
export const utf8 = (s: string): Bytes => enc.encode(s) as Bytes;
export const fromUtf8 = (b: Uint8Array): string => new TextDecoder("utf-8", { fatal: false }).decode(b);
export function strictUtf8(b: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return null;
  }
}

export function toHex(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
export function fromHex(s: string): Bytes | null {
  const t = s.replace(/[\s:]/g, "").replace(/^0x/i, "");
  if (t.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(t)) return null;
  const out = new Uint8Array(t.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(t.slice(i * 2, i * 2 + 2), 16);
  return out as Bytes;
}

export const toB64 = (b: Uint8Array): string => b64Encode(b);
export const b64uEncode = (b: Uint8Array): string => b64Encode(b, { urlSafe: true, padding: false });
export const b64uEncodeText = (s: string): string => b64uEncode(utf8(s));

/** Why a string is not strict Base64URL, or null when it is. */
export function b64uProblem(s: string): string | null {
  if (/=/.test(s)) return "padding '=' is not allowed in JWT Base64URL";
  if (/[+/]/.test(s)) return "contains '+' or '/' (standard Base64, not Base64URL)";
  if (/\s/.test(s)) return "contains whitespace";
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return "contains characters outside A-Z a-z 0-9 - _";
  if (s.length % 4 === 1) return "impossible length (a single trailing character carries no data)";
  return null;
}
/** Strict decode; throws a bilingual error naming `what`. */
export function b64uDecode(s: string, what = "Value"): Bytes {
  const p = b64uProblem(s);
  if (p) failErr("badB64", { what, reason: p });
  return b64Decode(s) as Bytes;
}
/** Lenient decode used for secrets and keys: accepts Base64 or Base64URL with or without padding. */
export function b64Any(s: string): Bytes | null {
  const t = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]*$/.test(t) || t.length % 4 === 1) return null;
  return b64Decode(t) as Bytes;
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

/** Constant-time equality for equal-purpose secrets (length difference is still observable). */
export function ctEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

export function randomBytes(n: number): Bytes {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out as Bytes;
}

/** Checks a text input: not empty, not too large, no NUL. */
export function checkText(s: string, max = MAX_TOKEN_CHARS): string {
  if (!s.trim()) failErr("empty");
  if (s.length > max) failErr("tooLarge", { limit: `${max.toLocaleString("en-US")} characters` });
  if (s.includes("\u0000")) failErr("badOption", { name: "input", reason: "contains a NUL character" });
  return s;
}
export const ERR_REF = ERR;
