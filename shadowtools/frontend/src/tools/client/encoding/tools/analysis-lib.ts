/* Shared helpers of the analysis tools: byte sniffing, text codecs, chain steps, encoding detection and layer peeling. */
import pako from "pako";
import { unescapeHtml } from "../../shared/html";
import { ALPHABETS, BASE_NAMES, decodeBase, encodeBase, parseBase58Check, type BaseName } from "../core/base-codecs";
import { LIMITS, checkBytes, fromHex, shannonEntropy, toHex, utf8, utf8Strict } from "../core/bytes";
import { ERR, fail, pick, type Pair } from "../core/errors";
import { parseBytes } from "../core/io";
import { sel } from "../core/spec";

/** Input interpretation shared by the byte-oriented analyzers. */
export const INPUT_FORMATS = ["text", "hex", "base64", "binary", "decimal"] as const;
export const inputFormatOpt = (def = "text") =>
  ({
    ...sel("inputFormat", INPUT_FORMATS, def),
    desc: [
      "How the input is read: as text (UTF-8) or as bytes written in hex, Base64, binary or decimal.",
      "របៀបអានទិន្នន័យ៖ ជាអត្ថបទ (UTF-8) ឬជាបៃសរសេរជា hex, Base64, binary ឬ decimal។",
    ] as Pair,
  }) as const;

/** Reads the input as bytes in the chosen format with the byte-size limit applied. */
export function readBytes(text: string, fmt: string): Uint8Array {
  const b = fmt === "text" ? utf8(text) : parseBytes(text, fmt as "hex" | "base64" | "binary" | "decimal");
  checkBytes(b.length);
  return b;
}

export const round = (n: number, d = 4): number => (Number.isFinite(n) ? Number(n.toFixed(d)) : 0);

/** Short, safe preview of a byte string for reports. */
export function previewBytes(b: Uint8Array, max = 120): string {
  try {
    const t = new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, max * 4));
    const cut = Array.from(t).slice(0, max).join("");
    return (
      cut.replace(/[\u0000-\u001f\u007f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, "0")}`) +
      (Array.from(t).length > max ? "…" : "")
    );
  } catch {
    return `0x${toHex(b.subarray(0, 24))}${b.length > 24 ? "…" : ""}`;
  }
}

// ---- magic numbers ------------------------------------------------------------------------------------------------
const MAGIC: [string, number[], number?][] = [
  ["gzip", [0x1f, 0x8b, 0x08]],
  ["png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ["jpeg", [0xff, 0xd8, 0xff]],
  ["gif", [0x47, 0x49, 0x46, 0x38]],
  ["pdf", [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ["zip", [0x50, 0x4b, 0x03, 0x04]],
  ["bzip2", [0x42, 0x5a, 0x68]],
  ["zstd", [0x28, 0xb5, 0x2f, 0xfd]],
  ["xz", [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]],
  ["7z", [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]],
  ["wasm", [0x00, 0x61, 0x73, 0x6d]],
  ["elf", [0x7f, 0x45, 0x4c, 0x46]],
  ["webp", [0x57, 0x45, 0x42, 0x50], 8],
  ["bmp", [0x42, 0x4d]],
];

/** Magic-number name of the bytes (gzip, zlib, png ...) or null. */
export function magicOf(b: Uint8Array): string | null {
  if (b.length >= 2 && b[0] === 0x78 && [0x01, 0x5e, 0x9c, 0xda].includes(b[1]) && ((b[0] << 8) | b[1]) % 31 === 0) return "zlib";
  for (const [name, sig, off = 0] of MAGIC) {
    if (b.length >= off + sig.length && sig.every((v, i) => b[off + i] === v)) return name;
  }
  return null;
}

/** Kind of a decoded payload: text / json / xml / html / a magic name / binary / empty. */
export function payloadKind(b: Uint8Array): string {
  if (!b.length) return "empty";
  const m = magicOf(b);
  if (m) return m;
  let t: string;
  try {
    t = new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return "binary";
  }
  if (printableRatio(t) < 0.95) return "binary";
  const s = t.trim();
  if (/^[{[]/.test(s) && b.length < 2_000_000) {
    try {
      JSON.parse(s);
      return "json";
    } catch {
      /* plain text */
    }
  }
  if (/^<\?xml|^<svg[\s>]/i.test(s)) return /^<svg/i.test(s) ? "svg" : "xml";
  if (/^<!doctype html|^<html[\s>]/i.test(s)) return "html";
  return "text";
}

export function printableRatio(t: string): number {
  if (!t) return 1;
  let ok = 0;
  let n = 0;
  for (const ch of t) {
    n++;
    const c = ch.codePointAt(0)!;
    if (c === 9 || c === 10 || c === 13 || (c >= 32 && c !== 127 && !(c >= 0x80 && c < 0xa0) && c !== 0xfffd)) ok++;
  }
  return ok / n;
}

// ---- text codecs --------------------------------------------------------------------------------------------------
export function percentEncodeBytes(b: Uint8Array): string {
  let out = "";
  for (const x of b) {
    const keep =
      (x >= 0x30 && x <= 0x39) ||
      (x >= 0x41 && x <= 0x5a) ||
      (x >= 0x61 && x <= 0x7a) ||
      x === 0x2d ||
      x === 0x2e ||
      x === 0x5f ||
      x === 0x7e;
    out += keep ? String.fromCharCode(x) : `%${x.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  return out;
}

/** Lenient percent decoding to bytes (a stray % stays literal); `plus` turns + into a space. */
export function percentDecodeBytes(s: string, plus = false): Uint8Array {
  const out: number[] = [];
  const enc = new TextEncoder();
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === "%" && /^[0-9a-fA-F]{2}$/.test(s.slice(i + 1, i + 3))) {
      out.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 3;
    } else if (c === "+" && plus) {
      out.push(32);
      i++;
    } else {
      const cp = s.codePointAt(i)!;
      const ch = String.fromCodePoint(cp);
      out.push(...enc.encode(ch.length === 1 && cp >= 0xd800 && cp <= 0xdfff ? "\ufffd" : ch));
      i += ch.length;
    }
  }
  return Uint8Array.from(out);
}

export function htmlEncode(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "&") out += "&amp;";
    else if (ch === "<") out += "&lt;";
    else if (ch === ">") out += "&gt;";
    else if (ch === '"') out += "&quot;";
    else if (ch === "'") out += "&#39;";
    else if (c > 126 || (c < 32 && c !== 10 && c !== 9 && c !== 13)) out += `&#x${c.toString(16).toUpperCase()};`;
    else out += ch;
  }
  return out;
}

export function unicodeEscape(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c > 126 || c < 32 ? `\\u${c.toString(16).padStart(4, "0")}` : s[i] === "\\" ? "\\\\" : s[i];
  }
  return out;
}

export function unicodeUnescape(s: string): string {
  return s.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|\\\\/g, (m, a?: string, b?: string, c?: string) => {
    if (m === "\\\\") return "\\";
    const v = parseInt((a ?? b ?? c)!, 16);
    return v > 0x10ffff ? m : String.fromCodePoint(v);
  });
}

export const rot13 = (s: string): string =>
  s.replace(/[A-Za-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - (c <= "Z" ? 65 : 97) + 13) % 26) + (c <= "Z" ? 65 : 97)));

export function quotedPrintableDecode(s: string): Uint8Array {
  const t = s.replace(/=\r?\n/g, "");
  const out: number[] = [];
  const enc = new TextEncoder();
  for (let i = 0; i < t.length;) {
    if (t[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) {
      out.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 3;
    } else {
      const ch = String.fromCodePoint(t.codePointAt(i)!);
      out.push(...enc.encode(ch));
      i += ch.length;
    }
  }
  return Uint8Array.from(out);
}

export function uudecode(s: string): Uint8Array {
  const out: number[] = [];
  for (const raw of s.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, "");
    if (!line || /^begin\s/.test(line) || line === "end" || line === "`") continue;
    const len = (line.charCodeAt(0) - 32) & 63;
    if (len === 0) continue;
    const chunk: number[] = [];
    for (let i = 1; i < line.length; i += 4) {
      const v = [0, 1, 2, 3].map((k) => ((line.charCodeAt(i + k) || 32) - 32) & 63);
      chunk.push((v[0] << 2) | (v[1] >> 4), ((v[1] & 15) << 4) | (v[2] >> 2), ((v[2] & 3) << 6) | v[3]);
    }
    out.push(...chunk.slice(0, len));
    if (out.length > LIMITS.outputBytes) break;
  }
  return Uint8Array.from(out);
}

// ---- compression with a bomb guard --------------------------------------------------------------------------------
export function inflate(b: Uint8Array, raw = false): Uint8Array {
  const cap = Math.min(LIMITS.outputBytes, Math.max(1024, b.length * LIMITS.ratio));
  const parts: Uint8Array[] = [];
  let total = 0;
  const inf = new pako.Inflate({ windowBits: raw ? -15 : 15 + 32 });
  inf.onData = (chunk: Uint8Array) => {
    total += chunk.length;
    if (total > cap) throw new RangeError("bomb");
    parts.push(chunk);
  };
  try {
    inf.push(b, true);
  } catch (e) {
    if (e instanceof RangeError)
      return fail("DECOMPRESSION_BOMB", ERR.badInput, { detail: "decompressed data exceeds the safe size or ratio limit" });
    return fail("BAD_COMPRESSED", ERR.badInput, { detail: "the data is not valid gzip, zlib or deflate" });
  }
  if (inf.err) return fail("BAD_COMPRESSED", ERR.badInput, { detail: inf.msg || "the data is not valid gzip, zlib or deflate" });
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---- chain steps (bytes -> bytes) ---------------------------------------------------------------------------------
export interface Step {
  enc: (b: Uint8Array) => Uint8Array;
  dec: (b: Uint8Array) => Uint8Array;
}
const asText = (b: Uint8Array): string => utf8Strict(b);
const textStep = (f: (s: string) => string, g: (s: string) => string): Step => ({
  enc: (b) => utf8(f(asText(b))),
  dec: (b) => utf8(g(asText(b))),
});
const baseStep = (name: BaseName): Step => ({
  enc: (b) => utf8(encodeBase(name, b)),
  dec: (b) => decodeBase(name, asText(b), { strict: false }),
});
const reverseText = (s: string): string => Array.from(s).reverse().join("");

export const STEPS: Record<string, Step> = {
  ...Object.fromEntries(BASE_NAMES.map((n) => [n, baseStep(n)])),
  hex: { enc: (b) => utf8(toHex(b)), dec: (b) => fromHex(asText(b)) },
  binary: { enc: (b) => utf8(Array.from(b, (x) => x.toString(2).padStart(8, "0")).join(" ")), dec: (b) => parseBytes(asText(b), "binary") },
  decimal: { enc: (b) => utf8(Array.from(b).join(" ")), dec: (b) => parseBytes(asText(b), "decimal") },
  percent: { enc: (b) => utf8(percentEncodeBytes(b)), dec: (b) => percentDecodeBytes(asText(b)) },
  "html-entities": textStep(htmlEncode, unescapeHtml),
  "unicode-escape": textStep(unicodeEscape, unicodeUnescape),
  rot13: textStep(rot13, rot13),
  reverse: textStep(reverseText, reverseText),
  gzip: { enc: (b) => pako.gzip(b), dec: (b) => inflate(b) },
  zlib: { enc: (b) => pako.deflate(b), dec: (b) => inflate(b) },
  deflate: { enc: (b) => pako.deflateRaw(b), dec: (b) => inflate(b, true) },
  utf8: { enc: (b) => b, dec: (b) => (asText(b), b) },
  utf16le: {
    enc: (b) => {
      const s = asText(b);
      const out = new Uint8Array(s.length * 2);
      for (let i = 0; i < s.length; i++) {
        out[2 * i] = s.charCodeAt(i) & 255;
        out[2 * i + 1] = s.charCodeAt(i) >> 8;
      }
      return out;
    },
    dec: (b) => utf8(new TextDecoder("utf-16le", { fatal: true }).decode(b)),
  },
};

const ALIASES: Record<string, string> = {
  urlencode: "percent",
  url: "percent",
  uri: "percent",
  b16: "base16",
  b32: "base32",
  b32hex: "base32hex",
  b36: "base36",
  b45: "base45",
  b58: "base58",
  b58check: "base58check",
  b62: "base62",
  b64: "base64",
  b64url: "base64url",
  b85: "base85",
  a85: "ascii85",
  b91: "base91",
  html: "html-entities",
  htmlentities: "html-entities",
  entities: "html-entities",
  unicode: "unicode-escape",
  "utf-8": "utf8",
  "utf-16le": "utf16le",
  utf16: "utf16le",
  base2: "binary",
  bin: "binary",
  dec: "decimal",
};

export const STEP_NAMES = Object.keys(STEPS);

/** Parses `utf8,gzip,base64,urlencode` (comma, space, newline, `->`, `>` or `|` separated) into canonical step names. */
export function parseChain(spec: string): string[] {
  const names = spec
    .toLowerCase()
    .replace(/->|→/g, ",")
    .split(/[\s,;>|]+/)
    .filter(Boolean)
    .map((n) => ALIASES[n] ?? n);
  if (names.length > 32) fail("CHAIN_TOO_LONG", ["A chain can have at most 32 steps.", "ខ្សែចង្កោមអាចមានជំហានច្រើនបំផុត ៣២។"]);
  const bad = names.find((n) => !STEPS[n]);
  if (bad)
    fail("UNKNOWN_STEP", ['Unknown step "{step}". Supported: {list}.', 'មិនស្គាល់ជំហាន "{step}"។ ជំហានដែលគាំទ្រ៖ {list}។'], {
      step: bad.slice(0, 40),
      list: STEP_NAMES.join(", "),
    });
  return names;
}

// ---- detection ----------------------------------------------------------------------------------------------------
export interface Candidate {
  id: string;
  confidence: number;
  reason: Pair;
  /** Bytes the candidate decodes to (when it can be decoded). */
  bytes?: Uint8Array;
}

const STOP = ["the", "and", "of", "to", "is", "in", "that", "it", "for", "you", "with", "this", "are", "hello", "world"];
const stopHits = (t: string): number => (t.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => STOP.includes(w)).length;

function quality(b: Uint8Array): number {
  if (!b.length) return 0;
  const m = magicOf(b);
  if (m) return 0.9;
  try {
    const t = new TextDecoder("utf-8", { fatal: true }).decode(b);
    return printableRatio(t) >= 0.97 ? (b.length < 2 ? 0.5 : 1) : 0.3;
  } catch {
    return 0.2;
  }
}

const SETS: Record<string, string> = {
  base16: "0123456789ABCDEFabcdef",
  base32: ALPHABETS.base32 + "=",
  base32hex: ALPHABETS.base32hex + "=",
  base36: ALPHABETS.base36 + ALPHABETS.base36.toUpperCase(),
  base45: ALPHABETS.base45,
  base58: ALPHABETS.base58.bitcoin,
  base62: ALPHABETS.base62.digitsFirst,
  base64: ALPHABETS.base64 + "=",
  base64url: ALPHABETS.base64url + "=",
  base85: ALPHABETS.base85,
  ascii85: Array.from({ length: 85 }, (_, i) => String.fromCharCode(33 + i)).join("") + "z",
  z85: ALPHABETS.z85,
  base91: ALPHABETS.base91,
};

function within(s: string, set: string): boolean {
  for (const ch of s) if (!set.includes(ch)) return false;
  return true;
}

function prior(name: string, s: string): number {
  const hasLower = /[a-z]/.test(s);
  const hasUpper = /[A-Z]/.test(s);
  switch (name) {
    case "base16":
      return s.length % 2 === 0 && !(hasLower && hasUpper) ? 0.62 : 0;
    case "base32":
      return s.length % 8 === 0 && !hasLower ? (s.endsWith("=") ? 0.85 : 0.6) : !hasLower && !/=/.test(s) && s.length >= 8 ? 0.35 : 0;
    case "base32hex":
      return s.length % 8 === 0 && !hasLower && /[0-9]/.test(s) ? (s.endsWith("=") ? 0.7 : 0.3) : 0;
    case "base36":
      return !(hasLower && hasUpper) ? 0.18 : 0;
    case "base45":
      return !hasLower && /[ $%*+\-./:]/.test(s) && s.length % 3 !== 1 ? 0.5 : 0;
    case "base58":
      return 0.25;
    case "base62":
      return 0.15;
    case "base64":
      return s.length % 4 === 0 ? (/[+/=]/.test(s) ? 0.85 : 0.65) : s.length % 4 !== 1 && !/=/.test(s) ? 0.4 : 0;
    case "base64url":
      return /[-_]/.test(s) ? 0.85 : s.length % 4 !== 0 && s.length % 4 !== 1 && !/=/.test(s) ? 0.5 : 0;
    case "base85":
      return 0.12;
    case "ascii85":
      return 0.1;
    case "z85":
      return s.length % 5 === 0 ? 0.12 : 0;
    case "base91":
      return 0.1;
    default:
      return 0;
  }
}

/** Ranks the encodings the text may be in, with a confidence in 0..1 and the reason. Never throws. */
export function detectEncodings(input: string): Candidate[] {
  const out: Candidate[] = [];
  const text = input.replace(/^\ufeff/, "").trim();
  if (!text || text.length > LIMITS.inputChars) return out;
  const add = (id: string, confidence: number, reason: Pair, bytes?: Uint8Array) => {
    out.push({ id, confidence: round(Math.min(confidence, 0.99), 2), reason, bytes });
  };
  const tryBytes = (f: () => Uint8Array): Uint8Array | undefined => {
    try {
      return f();
    } catch {
      return undefined;
    }
  };

  const uri = /^data:([^,;]{0,100})((?:;[^,;]{0,100})*),/i.exec(text);
  if (uri) {
    const isB64 = /;base64$/i.test(uri[2]);
    const body = text.slice(uri[0].length);
    const bytes = tryBytes(() => (isB64 ? decodeBase("base64", body, { strict: false }) : percentDecodeBytes(body)));
    add(
      "data-uri",
      0.98,
      [
        `Starts with a data: URI header (${uri[1] || "text/plain"}${isB64 ? ", base64" : ""}).`,
        `ចាប់ផ្ដើមដោយបឋមកថា data: URI (${uri[1] || "text/plain"}${isB64 ? ", base64" : ""})។`,
      ],
      bytes,
    );
  }
  const jwt = /^([A-Za-z0-9_-]{4,})\.([A-Za-z0-9_-]{2,})\.([A-Za-z0-9_-]*)$/.exec(text);
  if (jwt) {
    const head = tryBytes(() => decodeBase("base64url", jwt[1], { strict: false }));
    let isJwt = false;
    try {
      const j = JSON.parse(utf8Strict(head ?? new Uint8Array()));
      isJwt = !!j && typeof j === "object" && ("alg" in j || "typ" in j);
    } catch {
      /* not a JWT */
    }
    if (isJwt)
      add(
        "jwt",
        0.97,
        [
          "Three Base64URL parts and the first is a JSON header with alg/typ: a JWT. Decoding shows the payload; it does not verify the signature.",
          "បីផ្នែក Base64URL ហើយផ្នែកទីមួយជា JSON header មាន alg/typ ជា JWT។ ការឌីកូដបង្ហាញ payload តែមិនផ្ទៀងផ្ទាត់ signature ទេ។",
        ],
        tryBytes(() => decodeBase("base64url", jwt[2], { strict: false })),
      );
  }
  if (/^<~[\s\S]*~>$/.test(text)) {
    add(
      "ascii85",
      0.97,
      ["Wrapped in the <~ ~> Ascii85 delimiters.", "ស្ថិតក្នុងសញ្ញា <~ ~> របស់ Ascii85។"],
      tryBytes(() => decodeBase("ascii85", text, { strict: false, delimiters: true })),
    );
  }
  if (/^begin\s+[0-7]{3,4}\s+\S+/m.test(text))
    add(
      "uuencode",
      0.97,
      ["Has a uuencode `begin <mode> <name>` header.", "មានបឋមកថា uuencode `begin <mode> <name>`។"],
      tryBytes(() => uudecode(text)),
    );

  const pct = text.match(/%[0-9a-fA-F]{2}/g)?.length ?? 0;
  if (pct > 0) {
    const stray = /%(?![0-9a-fA-F]{2})/.test(text);
    add(
      "percent",
      stray ? 0.5 : Math.min(0.95, 0.55 + 0.08 * pct),
      [
        `${pct} percent-encoded byte(s) like %20${stray ? " (and a stray %)" : ""}.`,
        `មាន ${pct} បៃ percent-encoded ដូច %20${stray ? " (និង % មួយដែលមិនត្រឹមត្រូវ)" : ""}។`,
      ],
      percentDecodeBytes(text, /\+/.test(text) && !/%2B/i.test(text)),
    );
  }
  const ent = text.match(/&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/g)?.length ?? 0;
  if (ent > 0)
    add(
      "html-entities",
      Math.min(0.95, 0.55 + 0.08 * ent),
      [`${ent} HTML entity reference(s) like &amp; or &#65;.`, `មាន ${ent} entity របស់ HTML ដូច &amp; ឬ &#65;។`],
      utf8(unescapeHtml(text)),
    );
  const esc = text.match(/\\u[0-9a-fA-F]{4}|\\u\{[0-9a-fA-F]{1,6}\}/g)?.length ?? 0;
  if (esc > 0)
    add(
      "unicode-escape",
      Math.min(0.95, 0.6 + 0.08 * esc),
      [`${esc} \\uXXXX style escape(s).`, `មាន ${esc} escape ទម្រង់ \\uXXXX។`],
      utf8(unicodeUnescape(text)),
    );
  const qp = text.match(/=[0-9A-F]{2}|=\r?\n/g)?.length ?? 0;
  if (qp > 0 && !/^[A-Za-z0-9+/]+=*$/.test(text))
    add(
      "quoted-printable",
      Math.min(0.9, 0.5 + 0.08 * qp),
      [`${qp} Quoted-Printable sequence(s) like =C3=A9 or soft line breaks.`, `មាន ${qp} លំដាប់ Quoted-Printable ដូច =C3=A9 ឬការបំបែកបន្ទាត់ទន់។`],
      quotedPrintableDecode(text),
    );

  const compact = text.replace(/\s+/g, "");
  const hexSep = /^(?:(?:0x|\\x)?[0-9a-fA-F]{2}(?:[\s,:;-]+|$))+$/.test(text) && /[\s,:;\\-]|0x/.test(text);
  if (hexSep)
    add(
      "hex",
      0.8,
      ["Byte pairs separated by spaces, commas, 0x or \\x prefixes.", "គូបៃដែលបំបែកដោយចន្លោះ ក្បៀស 0x ឬ \\x។"],
      tryBytes(() => fromHex(text)),
    );
  const binSep = /^[01]{8}(?:[\s,]+[01]{8})+$/.test(text);
  if (binSep || (/^[01]{16,}$/.test(text) && text.length % 8 === 0)) {
    const grouped = binSep ? text : (text.match(/.{8}/g) ?? []).join(" ");
    add(
      "binary",
      binSep ? 0.92 : 0.8,
      ["Only 0 and 1 in groups of 8 bits.", "មានតែ 0 និង 1 ជាក្រុម ៨ ប៊ីត។"],
      tryBytes(() => parseBytes(grouped, "binary")),
    );
  }
  const nums = text.split(/[\s,]+/);
  if (nums.length >= 2 && nums.every((n) => /^\d{1,3}$/.test(n) && Number(n) <= 255) && /[\s,]/.test(text)) {
    const bytes = tryBytes(() => Uint8Array.from(nums, Number));
    add(
      "decimal-bytes",
      bytes && quality(bytes) === 1 ? 0.8 : 0.45,
      ["Numbers 0-255 separated by spaces or commas (decimal byte values).", "លេខ 0-255 បំបែកដោយចន្លោះ ឬក្បៀស (តម្លៃបៃទសភាគ)។"],
      bytes,
    );
  }

  if (compact.length >= 4 && !hexSep) {
    for (const name of BASE_NAMES) {
      if (name === "base58check") continue;
      const subject = name === "base45" ? text : compact;
      if (name !== "base45" && /[ \t]/.test(text)) continue;
      if (!within(subject, SETS[name])) continue;
      if (name === "ascii85" && /^[A-Za-z0-9+/=]+$/.test(subject)) continue;
      const pr = prior(name, subject);
      if (!pr) continue;
      const bytes = tryBytes(() => decodeBase(name, subject, { strict: false }));
      if (!bytes?.length) continue;
      const q = quality(bytes);
      if (q < 0.25 && pr < 0.4) continue;
      const kind = payloadKind(bytes);
      add(
        name,
        pr * (0.3 + 0.7 * q),
        [
          `Uses only the ${name} alphabet and decodes to ${bytes.length} byte(s) (${kind}).`,
          `ប្រើតែអក្សរក្នុង ${name} ហើយឌីកូដបាន ${bytes.length} បៃ (${kind})។`,
        ],
        bytes,
      );
    }
    const chk = tryBytes(() => parseBase58Check(compact).payload);
    if (chk && within(compact, SETS.base58) && parseBase58Check(compact).checksumValid) {
      add(
        "base58check",
        0.96,
        ["Valid Base58 and the 4-byte double-SHA-256 checksum matches.", "Base58 ត្រឹមត្រូវ ហើយ checksum double-SHA-256 ៤ បៃត្រូវគ្នា។"],
        chk,
      );
    }
  }
  const rotated = rot13(text);
  if (/^[A-Za-z\s.,!?'"-]{8,}$/.test(text) && stopHits(rotated) >= 2 && stopHits(rotated) > stopHits(text)) {
    add(
      "rot13",
      0.4,
      [
        "Letters only, and ROT13 turns it into readable English words (a hint, not proof).",
        "មានតែអក្សរ ហើយ ROT13 ប្ដូរវាទៅជាពាក្យអង់គ្លេសអានបាន (គ្រាន់តែជាតម្រុយ)។",
      ],
      utf8(rotated),
    );
  }
  return out.sort((a, b) => b.confidence - a.confidence);
}

export interface Layer {
  layer: number;
  encoding: string;
  confidence: number;
  inputSize: number;
  outputBytes: number;
  kind: string;
  result: string;
}

export interface PeelResult {
  layers: Layer[];
  finalBytes: Uint8Array;
  finalText: string | null;
  stopReason: Pair;
}

/** Peels encoding layers one by one (decode only, nothing is executed). Stops on plain text, binary, the depth or size cap. */
export function peel(text: string, maxDepth: number, minConfidence: number): PeelResult {
  const layers: Layer[] = [];
  let cur = text;
  let bytes = utf8(text);
  let stop: Pair = ["Reached the depth limit.", "ដល់ដែនកំណត់ជម្រៅ។"];
  const seen = new Set<string>([text]);
  for (let depth = 1; depth <= maxDepth; depth++) {
    const cand = detectEncodings(cur).find((c) => c.bytes && c.bytes.length && c.id !== "rot13" && c.confidence >= minConfidence);
    if (!cand?.bytes) {
      stop = ["No further encoding recognised: the data looks like its final form.", "រកមិនឃើញការអ៊ិនកូដបន្ថែមទៀតទេ៖ ទិន្នន័យហាក់ដូចជាទម្រង់ចុងក្រោយ។"];
      break;
    }
    let out = cand.bytes;
    let label = cand.id;
    const m = magicOf(out);
    if (m === "gzip" || m === "zlib") {
      layers.push(layerRow(layers.length + 1, label, cand.confidence, bytes.length, out));
      try {
        out = inflate(out);
        label = m;
      } catch {
        bytes = out;
        stop = ["A compressed layer was found but it could not be inflated safely.", "រកឃើញស្រទាប់បង្ហាប់ ប៉ុន្តែមិនអាចពន្លាកដោយសុវត្ថិភាពបានទេ។"];
        break;
      }
    }
    if (out.length > LIMITS.outputBytes) {
      stop = ["The output size cap was reached.", "ដល់ដែនកំណត់ទំហំលទ្ធផល។"];
      break;
    }
    layers.push(layerRow(layers.length + 1, label, cand.confidence, bytes.length, out));
    bytes = out;
    let next: string;
    try {
      next = new TextDecoder("utf-8", { fatal: true }).decode(out);
    } catch {
      stop = ["The result is binary data, not text: stopping here.", "លទ្ធផលជាទិន្នន័យ binary មិនមែនអត្ថបទទេ៖ ឈប់នៅទីនេះ។"];
      cur = "";
      break;
    }
    if (seen.has(next) || printableRatio(next) < 0.9) {
      cur = next;
      stop = ["The result is not text that can be decoded further.", "លទ្ធផលមិនមែនជាអត្ថបទដែលអាចឌីកូដបន្ថែមទៀតទេ។"];
      break;
    }
    seen.add(next);
    cur = next;
  }
  let finalText: string | null = null;
  try {
    finalText = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    finalText = null;
  }
  return { layers, finalBytes: bytes, finalText, stopReason: stop };
}

function layerRow(layer: number, encoding: string, confidence: number, inputSize: number, out: Uint8Array): Layer {
  return { layer, encoding, confidence, inputSize, outputBytes: out.length, kind: payloadKind(out), result: previewBytes(out, 1000) };
}

export { shannonEntropy, pick };
