/* Byte-level helpers shared by every encoding tool: limits, UTF-8, hex, byte formats and small utilities. */
import { ERR, fail } from "./errors";

/** Safe processing limits (everything runs in the user's tab, so a huge input must never freeze it). */
export const LIMITS = {
  inputChars: 2_000_000,
  inputBytes: 8 * 1024 * 1024,
  fileBytes: 16 * 1024 * 1024,
  outputBytes: 32 * 1024 * 1024,
  /** Maximum decompression ratio (output / input) before a stream is treated as a bomb. */
  ratio: 1000,
  bigRadixBytes: 64 * 1024,
} as const;

const enc = new TextEncoder();
export const utf8 = (s: string): Uint8Array => enc.encode(s);
/** Strict UTF-8 decode: throws a friendly error on invalid sequences. */
export function utf8Strict(b: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    return fail("NOT_UTF8", ERR.notUtf8);
  }
}
/** Lenient UTF-8 decode (invalid sequences become U+FFFD). */
export const utf8Lossy = (b: Uint8Array): string => new TextDecoder("utf-8", { fatal: false, ignoreBOM: true }).decode(b);

export function checkChars(s: string, max: number = LIMITS.inputChars): void {
  if (s.length > max) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${max.toLocaleString("en-US")} characters` });
}
export function checkBytes(len: number, max: number = LIMITS.inputBytes): void {
  if (len > max) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: formatSize(max) });
}

export function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(1)} MiB`;
}

export const toHex = (b: Uint8Array, sep = "", upper = false): string => {
  const s = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(sep);
  return upper ? s.toUpperCase() : s;
};

/** Parses hex that may contain whitespace, `0x`, `\x`, commas or colons between bytes. */
export function fromHex(text: string): Uint8Array {
  const s = text.replace(/0x|\\x|[\s,:;_-]/gi, "");
  if (!/^[0-9a-fA-F]*$/.test(s)) {
    const pos = s.search(/[^0-9a-fA-F]/);
    return fail("BAD_HEX", ERR.badChar, { char: JSON.stringify(s[pos]), pos: pos + 1 });
  }
  if (s.length % 2) return fail("BAD_HEX", ERR.badLength, { detail: "hex needs an even number of digits" });
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16);
  return out;
}

export const concat = (...parts: Uint8Array[]): Uint8Array => concatAll(parts);
/** Same as concat for lists too long to pass as arguments. */
export const concatAll = (parts: readonly Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

export const equalBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Latin-1 view of bytes (one char per byte). */
export const bytesToLatin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x4000) s += String.fromCharCode(...b.subarray(i, i + 0x4000));
  return s;
};

export const latin1ToBytes = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);

/** Splits a string into fixed-width lines. */
export function wrapLines(s: string, width: number, eol = "\n"): string {
  if (width <= 0) return s;
  const parts: string[] = [];
  for (let i = 0; i < s.length; i += width) parts.push(s.slice(i, i + width));
  return parts.join(eol);
}

/** Shannon entropy in bits per symbol of a sequence of symbols (bytes or code points). */
export function shannonEntropy(symbols: ArrayLike<number | string>): number {
  const n = symbols.length;
  if (!n) return 0;
  const counts = new Map<number | string, number>();
  for (let i = 0; i < n; i++) counts.set(symbols[i], (counts.get(symbols[i]) ?? 0) + 1);
  let h = 0;
  for (const c of counts.values()) h -= (c / n) * Math.log2(c / n);
  return h;
}

/** Splits text into Unicode code points (lone surrogates stay as single units). */
export const codePoints = (s: string): number[] => Array.from(s, (c) => c.codePointAt(0)!);
