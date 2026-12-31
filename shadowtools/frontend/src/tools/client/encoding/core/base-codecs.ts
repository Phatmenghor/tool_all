/* Byte-level Base16/32/32hex/36/45/58/58Check/62/64/64URL/85/Ascii85/Z85/91 codecs with strict and lenient decoding. */
import { sha256 } from "@noble/hashes/sha2.js";
import { LIMITS, concat, equalBytes } from "./bytes";
import { ERR, fail, type Pair } from "./errors";

export const BASE_NAMES = [
  "base16",
  "base32",
  "base32hex",
  "base36",
  "base45",
  "base58",
  "base58check",
  "base62",
  "base64",
  "base64url",
  "base85",
  "ascii85",
  "z85",
  "base91",
] as const;
export type BaseName = (typeof BASE_NAMES)[number];

export interface BaseOpts {
  /** Strict: reject whitespace, wrong padding, non-zero trailing bits, lower-case where the spec forbids it. */
  strict?: boolean;
  /** Emit/expect `=` padding (Base32, Base64). */
  padding?: boolean;
  /** Output letter case where the alphabet allows both (Base16, Base32, Base36). */
  upper?: boolean;
  /** Alphabet variant for Base58 (bitcoin | flickr | ripple), Base62 and Base85 (rfc1924 | ascii85). */
  alphabet?: string;
  /** Base58Check version byte. */
  version?: number;
  /** Ascii85 `<~ ~>` delimiters. */
  delimiters?: boolean;
}

export const ALPHABETS = {
  base32: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
  base32hex: "0123456789ABCDEFGHIJKLMNOPQRSTUV",
  base36: "0123456789abcdefghijklmnopqrstuvwxyz",
  base45: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:",
  base58: {
    bitcoin: "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
    flickr: "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ",
    ripple: "rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz",
  },
  base62: {
    digitsFirst: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
    lettersFirst: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  },
  base64: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
  base64url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
  /** RFC 1924 */
  base85: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~",
  z85: "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#",
  base91: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~"',
} as const;

const invalidChar = (ch: string, pos: number): never => fail("BAD_CHAR", ERR.badChar, { char: JSON.stringify(ch), pos: pos + 1 });

function lookup(alphabet: string): Int16Array {
  const t = new Int16Array(65536).fill(-1);
  for (let i = 0; i < alphabet.length; i++) t[alphabet.charCodeAt(i)] = i;
  return t;
}
const stripWs = (s: string, strict?: boolean, label = "whitespace"): string => {
  if (strict && /\s/.test(s)) return fail("BAD_CHAR", ERR.badInput, { detail: `${label} is not allowed in strict mode` });
  return s.replace(/\s+/g, "");
};

// ---- Base16 / Base32 / Base32hex / Base64 / Base64URL: RFC 4648 bit-group codecs -------------------------------
function bitEncode(bytes: Uint8Array, alphabet: string, bits: number, pad: string): string {
  let out = "";
  let acc = 0;
  let n = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    n += 8;
    while (n >= bits) {
      n -= bits;
      out += alphabet[(acc >> n) & ((1 << bits) - 1)];
    }
    acc &= (1 << n) - 1;
  }
  if (n > 0) out += alphabet[(acc << (bits - n)) & ((1 << bits) - 1)];
  if (pad) {
    const group = bits === 5 ? 8 : 4;
    while (out.length % group) out += pad;
  }
  return out;
}

function bitDecode(text: string, alphabet: string, bits: number, o: BaseOpts, name: string, caseless = false): Uint8Array {
  const strict = o.strict ?? false;
  let s = stripWs(text, strict);
  const group = bits === 5 ? 8 : bits === 6 ? 4 : 2;
  const table = lookup(alphabet);
  if (caseless) {
    for (let i = 0; i < alphabet.length; i++) table[alphabet[i].toLowerCase().charCodeAt(0)] = i;
  }
  const padStart = s.indexOf("=");
  let padCount = 0;
  if (padStart >= 0 && bits !== 4) {
    padCount = s.length - padStart;
    if (/[^=]/.test(s.slice(padStart))) return fail("BAD_PADDING", ERR.badPadding);
    s = s.slice(0, padStart);
    if (strict && (s.length + padCount) % group) return fail("BAD_PADDING", ERR.badPadding);
  } else if (strict && o.padding === true && bits !== 4 && s.length % group) {
    return fail("BAD_PADDING", ERR.badPadding);
  }
  const rem = s.length % (bits === 5 ? 8 : bits === 6 ? 4 : 2);
  const validRems = bits === 5 ? [0, 2, 4, 5, 7] : bits === 6 ? [0, 2, 3] : [0];
  if (!validRems.includes(rem))
    return fail("BAD_LENGTH", ERR.badLength, { detail: `${name} cannot end with ${rem} leftover character(s)` });
  const out: number[] = [];
  let acc = 0;
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const v = table[s.charCodeAt(i)];
    if (v < 0) return invalidChar(s[i], i);
    acc = (acc << bits) | v;
    n += bits;
    if (n >= 8) {
      n -= 8;
      out.push((acc >> n) & 255);
      acc &= (1 << n) - 1;
    }
  }
  if (strict && acc !== 0) return fail("BAD_TRAILING_BITS", ERR.badInput, { detail: "non-zero trailing bits" });
  return Uint8Array.from(out);
}

// ---- Big-number radix (Base36 / Base58 / Base62) ----------------------------------------------------------------
function bigEncode(bytes: Uint8Array, alphabet: string): string {
  if (bytes.length > LIMITS.bigRadixBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "64 KiB for this encoding" });
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  let hex = "";
  for (let i = zeros; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
  let v = hex ? BigInt("0x" + hex) : 0n;
  const radix = BigInt(alphabet.length);
  // divide by radix^k chunks so each division handles several digits at once
  let k = 1;
  let chunk = radix;
  while (chunk * radix < 1n << 52n) {
    chunk *= radix;
    k++;
  }
  const digits: string[] = [];
  while (v > 0n) {
    let r = Number(v % chunk);
    v /= chunk;
    for (let i = 0; i < k; i++) {
      digits.push(alphabet[r % alphabet.length]);
      r = Math.floor(r / alphabet.length);
      if (v === 0n && r === 0) break;
    }
  }
  return alphabet[0].repeat(zeros) + digits.reverse().join("");
}

function bigDecode(text: string, alphabet: string, o: BaseOpts, caseless = false): Uint8Array {
  const s = stripWs(text, o.strict);
  if (s.length > LIMITS.bigRadixBytes * 2) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "128 Ki characters for this encoding" });
  const table = lookup(alphabet);
  if (caseless) for (let i = 0; i < alphabet.length; i++) table[alphabet[i].toUpperCase().charCodeAt(0)] = i;
  let zeros = 0;
  while (zeros < s.length && table[s.charCodeAt(zeros)] === 0) zeros++;
  const radix = BigInt(alphabet.length);
  let v = 0n;
  for (let i = zeros; i < s.length; i++) {
    const d = table[s.charCodeAt(i)];
    if (d < 0) return invalidChar(s[i], i);
    v = v * radix + BigInt(d);
  }
  let hex = v === 0n ? "" : v.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const body = new Uint8Array(hex.length / 2);
  for (let i = 0; i < body.length; i++) body[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return concat(new Uint8Array(zeros), body);
}

const dsha = (b: Uint8Array): Uint8Array => sha256(sha256(b));

function base58Alphabet(o: BaseOpts): string {
  const a = o.alphabet ?? "bitcoin";
  return (
    (ALPHABETS.base58 as Record<string, string>)[a] ?? fail("BAD_ALPHABET", ERR.badInput, { detail: `unknown Base58 alphabet "${a}"` })
  );
}

export interface Base58CheckResult {
  version: number;
  payload: Uint8Array;
  checksum: Uint8Array;
  checksumValid: boolean;
}
/** Decodes Base58Check and reports the checksum instead of throwing, so tools can show both halves. */
export function parseBase58Check(text: string, o: BaseOpts = {}): Base58CheckResult {
  const raw = bigDecode(text, base58Alphabet(o), o);
  if (raw.length < 5) return fail("BAD_LENGTH", ERR.badLength, { detail: "Base58Check needs at least 5 bytes (version + checksum)" });
  const body = raw.subarray(0, raw.length - 4);
  const checksum = raw.subarray(raw.length - 4);
  return { version: body[0], payload: body.subarray(1), checksum, checksumValid: equalBytes(checksum, dsha(body).subarray(0, 4)) };
}

// ---- Base45 (RFC 9285) -----------------------------------------------------------------------------------------
function base45Encode(bytes: Uint8Array): string {
  const A = ALPHABETS.base45;
  let out = "";
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const v = bytes[i] * 256 + bytes[i + 1];
      out += A[v % 45] + A[Math.floor(v / 45) % 45] + A[Math.floor(v / 2025)];
    } else out += A[bytes[i] % 45] + A[Math.floor(bytes[i] / 45)];
  }
  return out;
}
function base45Decode(text: string, o: BaseOpts): Uint8Array {
  const s = o.strict ? text : text.replace(/[\r\n]+/g, "");
  if (s.length % 3 === 1) return fail("BAD_LENGTH", ERR.badLength, { detail: "Base45 length must not be 1 more than a multiple of 3" });
  const t = lookup(ALPHABETS.base45);
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 3) {
    const d = [0, 1, 2].map((j) => (i + j < s.length ? t[s.charCodeAt(i + j)] : 0));
    for (let j = 0; j < Math.min(3, s.length - i); j++) if (d[j] < 0) return invalidChar(s[i + j], i + j);
    if (s.length - i >= 3) {
      const v = d[0] + d[1] * 45 + d[2] * 2025;
      if (v > 0xffff) return fail("BAD_VALUE", ERR.badInput, { detail: `group at position ${i + 1} exceeds 65535` });
      out.push(v >> 8, v & 255);
    } else {
      const v = d[0] + d[1] * 45;
      if (v > 255) return fail("BAD_VALUE", ERR.badInput, { detail: `final pair exceeds 255` });
      out.push(v);
    }
  }
  return Uint8Array.from(out);
}

// ---- Base85 family ----------------------------------------------------------------------------------------------
function group85(bytes: Uint8Array, i: number): { v: number; n: number } {
  const n = Math.min(4, bytes.length - i);
  let v = 0;
  for (let j = 0; j < 4; j++) v = v * 256 + (j < n ? bytes[i + j] : 0);
  return { v, n };
}
function enc85(v: number, alphabet: (d: number) => string): string {
  const d = new Array<string>(5);
  for (let k = 4; k >= 0; k--) {
    d[k] = alphabet(v % 85);
    v = Math.floor(v / 85);
  }
  return d.join("");
}

function ascii85Encode(bytes: Uint8Array, o: BaseOpts): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 4) {
    const { v, n } = group85(bytes, i);
    if (v === 0 && n === 4) out += "z";
    else out += enc85(v, (d) => String.fromCharCode(33 + d)).slice(0, n + 1);
  }
  return o.delimiters ? `<~${out}~>` : out;
}
function ascii85Decode(text: string, o: BaseOpts): Uint8Array {
  let s = text.trim();
  if (s.startsWith("<~")) s = s.slice(2);
  if (s.endsWith("~>")) s = s.slice(0, -2);
  else if (o.strict && text.trim().startsWith("<~")) return fail("BAD_PADDING", ERR.badInput, { detail: "missing ~> terminator" });
  s = stripWs(s, false);
  const out: number[] = [];
  let group: number[] = [];
  const flush = (full: boolean) => {
    const n = group.length;
    while (group.length < 5) group.push(84);
    let v = 0;
    for (const d of group) v = v * 85 + d;
    if (v > 0xffffffff) return fail("BAD_VALUE", ERR.badInput, { detail: "group value exceeds 2^32-1" });
    const bytes = [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    out.push(...(full ? bytes : bytes.slice(0, n - 1)));
    group = [];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (s[i] === "z") {
      if (group.length) return fail("BAD_CHAR", ERR.badInput, { detail: `"z" inside a group at position ${i + 1}` });
      out.push(0, 0, 0, 0);
    } else if (c >= 33 && c <= 117) {
      group.push(c - 33);
      if (group.length === 5) flush(true);
    } else return invalidChar(s[i], i);
  }
  if (group.length === 1) return fail("BAD_LENGTH", ERR.badLength, { detail: "a lone trailing character cannot encode a byte" });
  if (group.length) flush(false);
  return Uint8Array.from(out);
}

function alphabet85(o: BaseOpts, name: "base85" | "z85"): string {
  if (name === "z85") return ALPHABETS.z85;
  return o.alphabet === "ascii" ? Array.from({ length: 85 }, (_, i) => String.fromCharCode(33 + i)).join("") : ALPHABETS.base85;
}
function base85Encode(bytes: Uint8Array, a: string): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 4) {
    const { v, n } = group85(bytes, i);
    out += enc85(v, (d) => a[d]).slice(0, n + 1);
  }
  return out;
}
function base85Decode(text: string, a: string, o: BaseOpts): Uint8Array {
  const s = stripWs(text, o.strict);
  const t = lookup(a);
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 5) {
    const n = Math.min(5, s.length - i);
    if (n === 1) return fail("BAD_LENGTH", ERR.badLength, { detail: "a lone trailing character cannot encode a byte" });
    let v = 0;
    for (let j = 0; j < 5; j++) {
      const d = j < n ? t[s.charCodeAt(i + j)] : 84;
      if (d < 0) return invalidChar(s[i + j], i + j);
      v = v * 85 + d;
    }
    if (v > 0xffffffff) return fail("BAD_VALUE", ERR.badInput, { detail: `group at position ${i + 1} exceeds 2^32-1` });
    const bytes = [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    out.push(...(n === 5 ? bytes : bytes.slice(0, n - 1)));
  }
  return Uint8Array.from(out);
}

function z85Encode(bytes: Uint8Array): string {
  if (bytes.length % 4) fail("BAD_LENGTH", ERR.badLength, { detail: "Z85 input length must be a multiple of 4 bytes" });
  return base85Encode(bytes, ALPHABETS.z85);
}
function z85Decode(text: string, o: BaseOpts): Uint8Array {
  const s = stripWs(text, o.strict);
  if (s.length % 5) fail("BAD_LENGTH", ERR.badLength, { detail: "Z85 text length must be a multiple of 5 characters" });
  return base85Decode(s, ALPHABETS.z85, { ...o, strict: false });
}

// ---- Base91 (basE91) ---------------------------------------------------------------------------------------------
function base91Encode(bytes: Uint8Array): string {
  const A = ALPHABETS.base91;
  let b = 0;
  let n = 0;
  let out = "";
  for (const byte of bytes) {
    b |= byte << n;
    n += 8;
    if (n > 13) {
      let v = b & 8191;
      if (v > 88) {
        b >>= 13;
        n -= 13;
      } else {
        v = b & 16383;
        b >>= 14;
        n -= 14;
      }
      out += A[v % 91] + A[Math.floor(v / 91)];
    }
  }
  if (n) {
    out += A[b % 91];
    if (n > 7 || b > 90) out += A[Math.floor(b / 91)];
  }
  return out;
}
function base91Decode(text: string, o: BaseOpts): Uint8Array {
  const s = stripWs(text, o.strict);
  const t = lookup(ALPHABETS.base91);
  const out: number[] = [];
  let v = -1;
  let b = 0;
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const d = t[s.charCodeAt(i)];
    if (d < 0) return invalidChar(s[i], i);
    if (v < 0) v = d;
    else {
      v += d * 91;
      b |= v << n;
      n += (v & 8191) > 88 ? 13 : 14;
      do {
        out.push(b & 255);
        b >>= 8;
        n -= 8;
      } while (n > 7);
      v = -1;
    }
  }
  if (v + 1) out.push((b | (v << n)) & 255);
  return Uint8Array.from(out);
}

// ---- Public API ---------------------------------------------------------------------------------------------------
export function encodeBase(name: BaseName, bytes: Uint8Array, o: BaseOpts = {}): string {
  switch (name) {
    case "base16": {
      const s = bitEncode(bytes, "0123456789ABCDEF", 4, "");
      return o.upper === false ? s.toLowerCase() : s;
    }
    case "base32":
    case "base32hex": {
      const s = bitEncode(bytes, ALPHABETS[name], 5, (o.padding ?? true) ? "=" : "");
      return o.upper === false ? s.toLowerCase() : s;
    }
    case "base36": {
      const s = bigEncode(bytes, ALPHABETS.base36);
      return o.upper ? s.toUpperCase() : s;
    }
    case "base45":
      return base45Encode(bytes);
    case "base58":
      return bigEncode(bytes, base58Alphabet(o));
    case "base58check": {
      const body = concat(Uint8Array.of(o.version ?? 0), bytes);
      return bigEncode(concat(body, dsha(body).subarray(0, 4)), base58Alphabet(o));
    }
    case "base62": {
      const a = o.alphabet === "lettersFirst" ? ALPHABETS.base62.lettersFirst : ALPHABETS.base62.digitsFirst;
      return bigEncode(bytes, a);
    }
    case "base64":
      return bitEncode(bytes, ALPHABETS.base64, 6, (o.padding ?? true) ? "=" : "");
    case "base64url":
      return bitEncode(bytes, ALPHABETS.base64url, 6, o.padding ? "=" : "");
    case "base85":
      return base85Encode(bytes, alphabet85(o, "base85"));
    case "ascii85":
      return ascii85Encode(bytes, o);
    case "z85":
      return z85Encode(bytes);
    case "base91":
      return base91Encode(bytes);
  }
}

export function decodeBase(name: BaseName, text: string, o: BaseOpts = {}): Uint8Array {
  switch (name) {
    case "base16":
      return bitDecode(text, "0123456789ABCDEF", 4, o, "Base16", true);
    case "base32":
    case "base32hex":
      return bitDecode(text, ALPHABETS[name], 5, { ...o, padding: o.padding ?? true }, name === "base32" ? "Base32" : "Base32hex", true);
    case "base36":
      return bigDecode(text, ALPHABETS.base36, o, true);
    case "base45":
      return base45Decode(text, o);
    case "base58":
      return bigDecode(text, base58Alphabet(o), o);
    case "base58check": {
      const r = parseBase58Check(text, o);
      if (!r.checksumValid) return fail("BAD_CHECKSUM", ERR.badInput, { detail: "Base58Check checksum does not match" });
      return r.payload;
    }
    case "base62":
      return bigDecode(text, o.alphabet === "lettersFirst" ? ALPHABETS.base62.lettersFirst : ALPHABETS.base62.digitsFirst, o);
    case "base64":
      return bitDecode(
        o.strict ? text : text.replace(/-/g, "+").replace(/_/g, "/"),
        ALPHABETS.base64,
        6,
        { ...o, padding: o.padding ?? true },
        "Base64",
      );
    case "base64url":
      return bitDecode(o.strict ? text : text.replace(/\+/g, "-").replace(/\//g, "_"), ALPHABETS.base64url, 6, o, "Base64URL");
    case "base85":
      return base85Decode(text, alphabet85(o, "base85"), o);
    case "ascii85":
      return ascii85Decode(text, o);
    case "z85":
      return z85Decode(text, o);
    case "base91":
      return base91Decode(text, o);
  }
}

/** Validation without throwing: `{ ok, reason }`. */
export function validateBase(name: BaseName, text: string, o: BaseOpts = {}): { ok: boolean; reason?: string; bytes?: number } {
  try {
    const b = decodeBase(name, text, { strict: true, ...o });
    return { ok: true, bytes: b.length };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

export const BASE_TITLES: Record<BaseName, Pair> = {
  base16: ["Base16", "Base16"],
  base32: ["Base32", "Base32"],
  base32hex: ["Base32hex", "Base32hex"],
  base36: ["Base36", "Base36"],
  base45: ["Base45", "Base45"],
  base58: ["Base58", "Base58"],
  base58check: ["Base58Check", "Base58Check"],
  base62: ["Base62", "Base62"],
  base64: ["Base64", "Base64"],
  base64url: ["Base64URL", "Base64URL"],
  base85: ["Base85", "Base85"],
  ascii85: ["Ascii85", "Ascii85"],
  z85: ["Z85", "Z85"],
  base91: ["Base91", "Base91"],
};
