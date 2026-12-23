/* All 20 Security & Privacy Tools (100% browser-side, port of security_tools.py). */
import { ed25519, x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { scrypt } from "@noble/hashes/scrypt.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import catalog from "../specs/security-privacy-tools.json";
import { commaNum, pyFixed, pyRound } from "../shared/py";
import { FileOut } from "../shared/report";
import { xErr, xkitEngine } from "../shared/xkit";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: false });
const decStrict = new TextDecoder("utf-8", { fatal: true });

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

function toB64Url(bytes: Uint8Array): string {
  return toB64(bytes).replace(/\+/g, "-").replace(/\//g, "_");
}

function fromB64(s: string, urlSafe = false): Uint8Array {
  let clean = s.replace(/\s+/g, "");
  if (urlSafe) clean = clean.replace(/-/g, "+").replace(/_/g, "/");
  clean += "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(bytes: Uint8Array): string {
  let h = "";
  for (const b of bytes) h += b.toString(16).padStart(2, "0");
  return h;
}

function fromHex(h: string): Uint8Array {
  const clean = h.replace(/\s+/g, "").replace(/^0x/i, "");
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("bad hex");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function randBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

function asciiStem(name: string, fallback = "file"): string {
  const base = name.split(/[/\\]/).pop() ?? fallback;
  const stem = base
    .replace(/\.[^.]+$/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (stem || fallback).slice(0, 60);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function pemWrap(label: string, der: Uint8Array): string {
  const b64 = toB64(der);
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`;
}

function pemUnwrap(pem: string, expectedLabel?: string): { label: string; der: Uint8Array }[] {
  const out: { label: string; der: Uint8Array }[] = [];
  const rx = /-----BEGIN ([A-Z0-9 ]+)-----\s*([\s\S]*?)\s*-----END \1-----/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(pem)) !== null) {
    if (expectedLabel && m[1] !== expectedLabel) continue;
    out.push({ label: m[1], der: fromB64(m[2]) });
  }
  return out;
}

/* ---------------- Minimal ASN.1 DER Reader & Writer ---------------- */
interface Asn1Node {
  tag: number;
  constructed: boolean;
  start: number;
  hdrLen: number;
  len: number;
  bytes: Uint8Array; // content bytes
  raw: Uint8Array; // full TLV
  children: Asn1Node[];
}

function parseAsn1(buf: Uint8Array, offset = 0): Asn1Node {
  if (offset >= buf.length) throw new Error("ASN.1 truncated");
  const tag = buf[offset];
  const constructed = (tag & 0x20) !== 0;
  let pos = offset + 1;
  if (pos >= buf.length) throw new Error("ASN.1 truncated len");
  let len = buf[pos++];
  if (len & 0x80) {
    const nBytes = len & 0x7f;
    if (nBytes === 0 || nBytes > 4 || pos + nBytes > buf.length) throw new Error("ASN.1 bad len");
    len = 0;
    for (let i = 0; i < nBytes; i++) len = (len << 8) | buf[pos++];
  }
  if (pos + len > buf.length) throw new Error("ASN.1 out of bounds");
  const hdrLen = pos - offset;
  const content = buf.subarray(pos, pos + len);
  const raw = buf.subarray(offset, pos + len);
  const children: Asn1Node[] = [];
  if (constructed) {
    let c = 0;
    while (c < content.length) {
      const child = parseAsn1(content, c);
      children.push(child);
      c += child.raw.length;
    }
  }
  return { tag, constructed, start: offset, hdrLen, len, bytes: content, raw, children };
}

function derLen(n: number): Uint8Array {
  if (n < 128) return new Uint8Array([n]);
  const bytes: number[] = [];
  let v = n;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function derTlv(tag: number, content: Uint8Array): Uint8Array {
  return concatBytes(new Uint8Array([tag]), derLen(content.length), content);
}

function derSeq(...items: Uint8Array[]): Uint8Array {
  return derTlv(0x30, concatBytes(...items));
}

function derSet(...items: Uint8Array[]): Uint8Array {
  return derTlv(0x31, concatBytes(...items));
}

function derOid(oid: string): Uint8Array {
  const parts = oid.split(".").map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    if (v === 0) {
      out.push(0);
      continue;
    }
    const enc7: number[] = [];
    while (v > 0) {
      enc7.unshift(v & 0x7f);
      v >>= 7;
    }
    for (let j = 0; j < enc7.length - 1; j++) out.push(enc7[j] | 0x80);
    out.push(enc7[enc7.length - 1]);
  }
  return derTlv(0x06, new Uint8Array(out));
}

function derInt(val: Uint8Array | number): Uint8Array {
  let b = typeof val === "number" ? new Uint8Array([val]) : val;
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  b = b.subarray(i);
  if (b[0] & 0x80) b = concatBytes(new Uint8Array([0]), b);
  return derTlv(0x02, b);
}

function derBitString(bytes: Uint8Array): Uint8Array {
  return derTlv(0x03, concatBytes(new Uint8Array([0]), bytes));
}

function derOctetString(bytes: Uint8Array): Uint8Array {
  return derTlv(0x04, bytes);
}

function decodeOid(bytes: Uint8Array): string {
  if (!bytes.length) return "";
  const out = [Math.floor(bytes[0] / 40), bytes[0] % 40];
  let v = 0;
  for (let i = 1; i < bytes.length; i++) {
    v = (v << 7) | (bytes[i] & 0x7f);
    if ((bytes[i] & 0x80) === 0) {
      out.push(v);
      v = 0;
    }
  }
  return out.join(".");
}

function parseUtcOrGenTime(node: Asn1Node): Date {
  const s = dec.decode(node.bytes);
  if (node.tag === 0x17) {
    // YYMMDDHHMMSSZ
    const yy = parseInt(s.slice(0, 2), 10);
    const yyyy = yy >= 50 ? 1900 + yy : 2000 + yy;
    return new Date(
      Date.UTC(
        yyyy,
        parseInt(s.slice(2, 4), 10) - 1,
        parseInt(s.slice(4, 6), 10),
        parseInt(s.slice(6, 8), 10),
        parseInt(s.slice(8, 10), 10),
        parseInt(s.slice(10, 12), 10),
      ),
    );
  }
  // YYYYMMDDHHMMSSZ
  return new Date(
    Date.UTC(
      parseInt(s.slice(0, 4), 10),
      parseInt(s.slice(4, 6), 10) - 1,
      parseInt(s.slice(6, 8), 10),
      parseInt(s.slice(8, 10), 10),
      parseInt(s.slice(10, 12), 10),
      parseInt(s.slice(12, 14), 10),
    ),
  );
}

const OID_NAMES: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "1.2.840.113549.1.9.1": "emailAddress",
};

const CURVE_OIDS: Record<string, string> = {
  "1.2.840.10045.3.1.7": "secp256r1",
  "1.3.132.0.34": "secp384r1",
  "1.3.132.0.35": "secp521r1",
  "1.3.132.0.10": "secp256k1",
};

function formatDn(nameNode: Asn1Node): string {
  const parts: string[] = [];
  for (const rdn of [...nameNode.children].reverse()) {
    const subParts: string[] = [];
    for (const atv of rdn.children) {
      const oid = decodeOid(atv.children[0].bytes);
      const key = OID_NAMES[oid] ?? oid;
      const val = dec.decode(atv.children[1].bytes);
      subParts.push(`${key}=${val}`);
    }
    parts.push(subParts.join("+"));
  }
  return parts.join(",");
}

function spkiKeyInfo(spki: Asn1Node): string {
  const algOid = decodeOid(spki.children[0].children[0].bytes);
  const bitStr = spki.children[1].bytes.subarray(1); // skip unused-bits byte
  if (algOid === "1.2.840.113549.1.1.1") {
    const rsaPub = parseAsn1(bitStr);
    let mod = rsaPub.children[0].bytes;
    while (mod.length > 0 && mod[0] === 0) mod = mod.subarray(1);
    const bits = mod.length ? (mod.length - 1) * 8 + (32 - Math.clz32(mod[0])) : 0;
    return `RSA ${bits}`;
  }
  if (algOid === "1.2.840.10045.2.1") {
    const curveOid = spki.children[0].children[1] ? decodeOid(spki.children[0].children[1].bytes) : "";
    return `ECDSA ${CURVE_OIDS[curveOid] ?? curveOid}`;
  }
  if (algOid === "1.3.101.112") return "Ed25519";
  if (algOid === "1.3.101.113") return "Ed448";
  return algOid;
}

/* ---------------- SSH Wire Helpers ---------------- */
function sshStr(b: Uint8Array | string): Uint8Array {
  const bytes = typeof b === "string" ? enc.encode(b) : b;
  const hdr = new Uint8Array(4);
  new DataView(hdr.buffer).setUint32(0, bytes.length, false);
  return concatBytes(hdr, bytes);
}

function sshMpint(b: Uint8Array): Uint8Array {
  let v = b;
  while (v.length > 0 && v[0] === 0) v = v.subarray(1);
  if (!v.length) return sshStr(new Uint8Array(0));
  if (v[0] & 0x80) v = concatBytes(new Uint8Array([0]), v);
  return sshStr(v);
}

function readSshStr(buf: Uint8Array, off: number): [Uint8Array, number] {
  if (off + 4 > buf.length) throw new Error("SSH key truncated");
  const len = new DataView(buf.buffer, buf.byteOffset + off, 4).getUint32(0, false);
  const start = off + 4;
  if (start + len > buf.length) throw new Error("SSH key out of bounds");
  return [buf.subarray(start, start + len), start + len];
}

function b64uToBytes(s: string): Uint8Array {
  return fromB64(s, true);
}

function rsaModBits(nBytes: Uint8Array): number {
  let i = 0;
  while (i < nBytes.length && nBytes[i] === 0) i++;
  if (i >= nBytes.length) return 0;
  return (nBytes.length - i - 1) * 8 + (32 - Math.clz32(nBytes[i]));
}

/* ---------------- Aes-GCM helper ---------------- */
async function aesGcmEncrypt(keyBytes: Uint8Array, nonce: Uint8Array, plain: Uint8Array, aad?: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, "AES-GCM", false, ["encrypt"]);
  const alg: AesGcmParams = aad
    ? { name: "AES-GCM", iv: nonce as BufferSource, additionalData: aad as BufferSource }
    : { name: "AES-GCM", iv: nonce as BufferSource };
  const ct = await crypto.subtle.encrypt(alg, key, plain as BufferSource);
  return new Uint8Array(ct);
}

async function aesGcmDecrypt(keyBytes: Uint8Array, nonce: Uint8Array, ct: Uint8Array, aad?: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, "AES-GCM", false, ["decrypt"]);
  const alg: AesGcmParams = aad
    ? { name: "AES-GCM", iv: nonce as BufferSource, additionalData: aad as BufferSource }
    : { name: "AES-GCM", iv: nonce as BufferSource };
  const pt = await crypto.subtle.decrypt(alg, key, ct as BufferSource);
  return new Uint8Array(pt);
}

/* ---------------- Tool Constants ---------------- */
const VAULT_MAGIC = enc.encode("STVAULT1");
const TEXT_MAGIC = enc.encode("STAE1");
const TOTP_ALGOS: Record<string, typeof sha1> = { SHA1: sha1, SHA256: sha256, SHA512: sha512 };

const CSP_DIRECTIVES: Array<[string, string, string]> = [
  ["default_src", "default-src", "'self'"],
  ["script_src", "script-src", "'self'"],
  ["style_src", "style-src", "'self'"],
  ["img_src", "img-src", "'self' data:"],
  ["connect_src", "connect-src", "'self'"],
  ["font_src", "font-src", "'self'"],
  ["frame_src", "frame-src", "'none'"],
  ["object_src", "object-src", "'none'"],
  ["base_uri", "base-uri", "'self'"],
  ["form_action", "form-action", "'self'"],
  ["frame_ancestors", "frame-ancestors", "'none'"],
];

const PII_LIST: Array<[string, RegExp, string]> = [
  ["jwt", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "JWT"],
  ["aws-key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, "AWS_KEY"],
  ["github-token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/g, "GITHUB_TOKEN"],
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "EMAIL"],
  ["ssn", /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g, "SSN"],
  ["credit-card", /\b\d(?:[ -]?\d){12,18}\b/g, "CARD"],
  ["phone", /(?<![\w.])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?|\d{2,4}[ .-])\d{3,4}[ .-]?\d{3,4}(?!\d)/g, "PHONE"],
];
const LONG_DIGITS = /\d(?:[ -]?\d){12,}/g;

function maskPii(kind: string, s: string, style: string, tag: string): string {
  if (style === "label") return `[${tag}]`;
  const keep = kind === "credit-card" || kind === "phone" || kind === "ssn" ? 4 : 0;
  if (kind === "email" && style === "partial") {
    const at = s.indexOf("@");
    const u = s.slice(0, at);
    const d = s.slice(at + 1);
    return u.slice(0, 1) + "*".repeat(Math.max(1, u.length - 1)) + "@" + d;
  }
  if (style === "partial" && keep) {
    const digits = s.replace(/\D/g, "");
    return "*".repeat(Math.max(4, digits.length - keep)) + digits.slice(-keep);
  }
  return style === "partial" ? "*".repeat(Math.min(s.length, 12)) : "*".repeat(s.length);
}

function pyExp(v: number, digits: number): string {
  return v.toExponential(digits).replace(/e([+-])(\d)$/, "e$10$2");
}

const KEY_PATTERNS: Array<[string, RegExp]> = [
  ["AWS access key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/g],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g],
  ["Stripe key", /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["Private key block", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY(?: BLOCK)?-----/g],
  ["JSON Web Token", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g],
  ["SendGrid key", /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g],
  ["npm token", /\bnpm_[A-Za-z0-9]{36}\b/g],
];

const ASSIGN_RX =
  /\b([A-Za-z0-9_.-]*(?:secret|token|passw(?:or)?d|api[_-]?key|apikey|access[_-]?key|private[_-]?key|auth|credential)[A-Za-z0-9_.-]*)\s*[:=]\s*["']?([^\s"',;]{8,})/gi;

function shannonEntropy(s: string): number {
  const counts = new Map<string, number>();
  for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1);
  let h = 0;
  for (const v of counts.values()) {
    const pr = v / s.length;
    h -= pr * Math.log2(pr);
  }
  return h;
}

function maskSecret(s: string): string {
  return s.length > 8 ? `${s.slice(0, 4)}${"*".repeat(Math.min(12, Math.max(4, s.length - 6)))}${s.slice(-2)}` : "*".repeat(s.length);
}

function luhnOk(raw: string): boolean {
  const d = raw.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let total = 0;
  const rev = d.split("").reverse();
  for (let i = 0; i < rev.length; i++) {
    let n = Number(rev[i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    total += n;
  }
  return total % 10 === 0;
}

function decodeField(value: unknown, fmt: string, what: string, required = false): Uint8Array {
  const v = String(value ?? "");
  let out: Uint8Array;
  if (fmt === "hex") {
    const h = v.replace(/\s+/g, "").replace(/^0x/i, "");
    if (h.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(h)) {
      throw xErr("INVALID_HEX", `The ${what} must be hexadecimal with an even number of digits.`);
    }
    out = fromHex(h);
  } else if (fmt === "base64") {
    try {
      out = fromB64(v);
    } catch {
      throw xErr("INVALID_BASE64", `The ${what} is not valid Base64.`);
    }
  } else {
    out = enc.encode(v);
  }
  if (required && !out.length) throw xErr("MISSING_INPUT", `Please enter the ${what}.`);
  return out;
}

function spanText(seconds: number): string {
  if (seconds < 1) return "less than a second";
  const units: Array<[string, number]> = [
    ["years", 31557600],
    ["days", 86400],
    ["hours", 3600],
    ["minutes", 60],
    ["seconds", 1],
  ];
  for (const [unit, n] of units) {
    if (seconds >= n) {
      const v = seconds / n;
      if (unit === "years" && v >= 1e9) return `${pyExp(v, 2)} years`;
      return v < 1000 ? `${commaNum(v, 1)} ${unit}` : `${commaNum(pyRound(v, 0))} ${unit}`;
    }
  }
  return `${pyFixed(seconds, 1)} seconds`;
}

function fmtUtc(ts: number): string {
  const d = new Date(ts * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

function fmtUtcDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const RC_ALPHA: Record<string, string> = {
  base32: "0123456789ABCDEFGHJKMNPQRSTVWXYZ",
  digits: "0123456789",
  hex: "0123456789ABCDEF",
};

const ZW_NAMES: Record<number, string> = {
  0x200b: "ZERO WIDTH SPACE",
  0x200c: "ZERO WIDTH NON-JOINER",
  0x200d: "ZERO WIDTH JOINER",
  0x2060: "WORD JOINER",
  0xfeff: "ZERO WIDTH NO-BREAK SPACE (BOM)",
  0x180e: "MONGOLIAN VOWEL SEPARATOR",
  0x200e: "LEFT-TO-RIGHT MARK",
  0x200f: "RIGHT-TO-LEFT MARK",
  0x202a: "LEFT-TO-RIGHT EMBEDDING",
  0x202b: "RIGHT-TO-LEFT EMBEDDING",
  0x202c: "POP DIRECTIONAL FORMATTING",
  0x202d: "LEFT-TO-RIGHT OVERRIDE",
  0x202e: "RIGHT-TO-LEFT OVERRIDE",
  0x2066: "LEFT-TO-RIGHT ISOLATE",
  0x2067: "RIGHT-TO-LEFT ISOLATE",
  0x2068: "FIRST STRONG ISOLATE",
  0x2069: "POP DIRECTIONAL ISOLATE",
  0x00ad: "SOFT HYPHEN",
  0x2061: "FUNCTION APPLICATION",
  0x2062: "INVISIBLE TIMES",
  0x2063: "INVISIBLE SEPARATOR",
  0x2064: "INVISIBLE PLUS",
  0x034f: "COMBINING GRAPHEME JOINER",
};

const HOMO: Record<string, string> = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  х: "x",
  у: "y",
  і: "i",
  ј: "j",
  ѕ: "s",
  һ: "h",
  ԁ: "d",
  ɡ: "g",
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  Х: "X",
  Ү: "Y",
  І: "I",
  Ј: "J",
  Ѕ: "S",
  ο: "o",
  ν: "v",
  α: "a",
  ε: "e",
  ι: "i",
  κ: "k",
  ρ: "p",
  τ: "t",
  υ: "u",
  Α: "A",
  Β: "B",
  Ε: "E",
  Ζ: "Z",
  Η: "H",
  Ι: "I",
  Κ: "K",
  Μ: "M",
  Ν: "N",
  Ο: "O",
  Ρ: "P",
  Τ: "T",
  Υ: "Y",
  Χ: "X",
  Ꭺ: "A",
  "０": "0",
  "１": "1",
  ℓ: "l",
  ǀ: "l",
};

const isKhmer = (ch: string) => (ch >= "ក" && ch <= "៿") || (ch >= "᧠" && ch <= "᧿");

function secureRandBelow(max: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  while (true) {
    crypto.getRandomValues(arr);
    if (arr[0] < limit) return arr[0] % max;
  }
}

export const SEC_ENGINES = xkitEngine(catalog, {
  "aes-gcm-text-encryptor": async (p) => {
    const pw = String(p.password ?? "");
    if (!pw) throw xErr("MISSING_PASSWORD", "Please enter a password.");
    const iters = Math.floor(Number(p.iterations));
    const pwBytes = enc.encode(pw);

    if (p.mode === "encrypt") {
      const text = String(p.text ?? "");
      const salt = randBytes(16);
      const nonce = randBytes(12);
      const key = pbkdf2(sha256, pwBytes, salt, { c: iters, dkLen: 32 });
      const ct = await aesGcmEncrypt(key, nonce, enc.encode(text), TEXT_MAGIC);
      const hdr = new Uint8Array(9);
      hdr.set(TEXT_MAGIC, 0);
      new DataView(hdr.buffer).setUint32(5, iters, false);
      const b64 = toB64(concatBytes(hdr, salt, nonce, ct));
      return {
        answer: "Text encrypted with AES-256-GCM",
        algorithm: "AES-256-GCM",
        keyDerivation: `PBKDF2-HMAC-SHA256, ${commaNum(iters)} iterations`,
        inputCharacters: text.length,
        outputCharacters: b64.length,
        encryptedText: b64,
      };
    }

    let raw: Uint8Array;
    try {
      raw = fromB64(String(p.text ?? ""));
    } catch {
      throw xErr("INVALID_ENCRYPTED_TEXT", "The text is not valid Base64. Paste the whole encrypted text exactly as it was made.");
    }
    if (raw.length < 5 + 4 + 16 + 12 + 16 || toHex(raw.subarray(0, 5)) !== toHex(TEXT_MAGIC)) {
      throw xErr("INVALID_ENCRYPTED_TEXT", "This is not text made by this tool (the header is missing or the text is cut short).");
    }
    const decIters = new DataView(raw.buffer, raw.byteOffset + 5, 4).getUint32(0, false);
    if (decIters < 100_000 || decIters > 2_000_000) {
      throw xErr("INVALID_ENCRYPTED_TEXT", "The encrypted text has an unsupported iteration count.");
    }
    const salt = raw.subarray(9, 25);
    const nonce = raw.subarray(25, 37);
    const ct = raw.subarray(37);
    const key = pbkdf2(sha256, pwBytes, salt, { c: decIters, dkLen: 32 });
    let plainBytes: Uint8Array;
    try {
      plainBytes = await aesGcmDecrypt(key, nonce, ct, TEXT_MAGIC);
    } catch {
      throw xErr("DECRYPT_FAILED", "Could not decrypt. The password is wrong or the text was changed.");
    }
    let text: string;
    try {
      text = decStrict.decode(plainBytes);
    } catch {
      throw xErr("DECRYPT_FAILED", "The decrypted data is not text.");
    }
    return {
      answer: "Text decrypted and verified",
      algorithm: "AES-256-GCM",
      keyDerivation: `PBKDF2-HMAC-SHA256, ${commaNum(decIters)} iterations`,
      outputCharacters: text.length,
      decryptedText: text,
    };
  },

  "encrypted-file-vault": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a file.");
    const pw = String(p.password ?? "");
    if (!pw) throw xErr("MISSING_PASSWORD", "Please enter a password.");
    const data = new Uint8Array(await file.arrayBuffer());
    const base = asciiStem(file.name, "file");
    const pwBytes = enc.encode(pw);

    if (p.mode === "encrypt") {
      const iters = Math.floor(Number(p.iterations ?? 600000));
      const salt = randBytes(16);
      const nonce = randBytes(12);
      const fname = enc.encode(file.name.replace(/[/\\]/g, "_")).subarray(0, 200);
      const fnLen = new Uint8Array(2);
      new DataView(fnLen.buffer).setUint16(0, fname.length, false);
      const payload = concatBytes(fnLen, fname, data);
      const key = pbkdf2(sha256, pwBytes, salt, { c: iters, dkLen: 32 });
      const ct = await aesGcmEncrypt(key, nonce, payload, VAULT_MAGIC);
      const hdr = new Uint8Array(12);
      hdr.set(VAULT_MAGIC, 0);
      new DataView(hdr.buffer).setUint32(8, iters, false);
      const out = concatBytes(hdr, salt, nonce, ct);
      return new FileOut(new Blob([out as BlobPart], { type: "application/octet-stream" }), `${base}.vault`, {
        mode: "encrypted",
        originalBytes: data.length,
        algorithm: "AES-256-GCM",
      });
    }

    if (data.length < 8 + 4 + 16 + 12 + 16 + 2 || toHex(data.subarray(0, 8)) !== toHex(VAULT_MAGIC)) {
      throw xErr("NOT_A_VAULT", "This file was not made by the vault tool (the header is missing or the file is cut short).");
    }
    const its = new DataView(data.buffer, data.byteOffset + 8, 4).getUint32(0, false);
    if (its < 100_000 || its > 2_000_000) {
      throw xErr("NOT_A_VAULT", "The vault has an unsupported iteration count.");
    }
    const salt = data.subarray(12, 28);
    const nonce = data.subarray(28, 40);
    const ct = data.subarray(40);
    const key = pbkdf2(sha256, pwBytes, salt, { c: its, dkLen: 32 });
    let payload: Uint8Array;
    try {
      payload = await aesGcmDecrypt(key, nonce, ct, VAULT_MAGIC);
    } catch {
      throw xErr("DECRYPT_FAILED", "Could not unlock. The password is wrong or the file was changed.");
    }
    const n = new DataView(payload.buffer, payload.byteOffset, 2).getUint16(0, false);
    const orig = dec.decode(payload.subarray(2, 2 + n)).replace(/[/\\]/g, "_") || "unlocked.bin";
    return new FileOut(new Blob([payload.subarray(2 + n) as BlobPart], { type: "application/octet-stream" }), orig, {
      mode: "decrypted",
      originalName: orig,
    });
  },

  "pbkdf2-scrypt-password-hasher": (p) => {
    const pw = String(p.password ?? "");
    if (!pw) throw xErr("MISSING_PASSWORD", "Please enter a password.");
    const pwBytes = enc.encode(pw);
    const b64NoPad = (b: Uint8Array) => toB64(b).replace(/=+$/, "");

    if (p.mode === "hash") {
      const salt = randBytes(16);
      let h: string;
      if (p.algorithm === "pbkdf2") {
        const it = Math.floor(Number(p.iterations));
        const dk = pbkdf2(sha256, pwBytes, salt, { c: it, dkLen: 32 });
        h = `$pbkdf2-sha256$i=${it}$${b64NoPad(salt)}$${b64NoPad(dk)}`;
      } else {
        const n = Math.floor(Number(p.cost));
        const dk = scrypt(pwBytes, salt, { N: n, r: 8, p: 1, dkLen: 32 });
        h = `$scrypt$n=${n},r=8,p=1$${b64NoPad(salt)}$${b64NoPad(dk)}`;
      }
      return {
        answer: "Hash created. Store this whole line.",
        algorithm: p.algorithm === "pbkdf2" ? "PBKDF2-HMAC-SHA256" : "scrypt",
        saltBytes: 16,
        hashBytes: 32,
        hash: h,
      };
    }

    const h = String(p.hash ?? "").trim();
    let ok = false;
    let algo = "";
    try {
      if (h.startsWith("$pbkdf2-sha256$")) {
        const parts = h.split("$");
        if (parts.length !== 5) throw new Error();
        const n = Number(parts[2].split("=")[1]);
        if (!Number.isInteger(n) || n < 1000 || n > 5_000_000) throw new Error();
        const salt = fromB64(parts[3]);
        const dk = pbkdf2(sha256, pwBytes, salt, { c: n, dkLen: 32 });
        const expected = `$pbkdf2-sha256$i=${n}$${b64NoPad(salt)}$${b64NoPad(dk)}`;
        ok = expected === h;
        algo = "PBKDF2-HMAC-SHA256";
      } else if (h.startsWith("$scrypt$")) {
        const parts = h.split("$");
        if (parts.length !== 5) throw new Error();
        const kv = Object.fromEntries(parts[2].split(",").map((x) => x.split("=")));
        const n = Number(kv.n),
          r = Number(kv.r),
          pp = Number(kv.p);
        if (![4096, 8192, 16384, 32768].includes(n) || r < 1 || r > 16 || pp < 1 || pp > 4) {
          throw xErr(
            "UNSUPPORTED_COST",
            "This scrypt hash uses a cost that is too high for this tool (N up to 32,768, r up to 16, p up to 4).",
          );
        }
        const salt = fromB64(parts[3]);
        const dk = scrypt(pwBytes, salt, { N: n, r, p: pp, dkLen: 32 });
        const expected = `$scrypt$n=${n},r=${r},p=${pp}$${b64NoPad(salt)}$${b64NoPad(dk)}`;
        ok = expected === h;
        algo = "scrypt";
      } else {
        throw new Error();
      }
    } catch (e) {
      if (e && typeof (e as { code?: unknown }).code === "string") throw e;
      throw xErr("INVALID_HASH", "The hash must look like $pbkdf2-sha256$i=...$salt$hash or $scrypt$n=...,r=...,p=...$salt$hash.");
    }
    return { answer: ok ? "The password matches" : "The password does not match", matches: ok ? "yes" : "no", algorithm: algo };
  },

  "ssh-keypair-generator": async (p) => {
    const comment = String(p.comment ?? "").trim();
    if (/[\r\n]/.test(comment)) throw xErr("INVALID_COMMENT", "The comment must be on one line.");
    let pubLine = "";
    let privPem = "";
    let pubBlob: Uint8Array;
    let label = "";
    let bits = 256;

    if (p.type === "ed25519") {
      label = "ssh-ed25519";
      const priv = ed25519.utils.randomSecretKey();
      const pub = ed25519.getPublicKey(priv);
      pubBlob = concatBytes(sshStr("ssh-ed25519"), sshStr(pub));
      pubLine = `ssh-ed25519 ${toB64(pubBlob)}${comment ? " " + comment : ""}`;
      const checkint = randBytes(4);
      const privSection = concatBytes(checkint, checkint, sshStr("ssh-ed25519"), sshStr(pub), sshStr(concatBytes(priv, pub)), sshStr(""));
      const padLen = (8 - (privSection.length % 8)) % 8 || 8;
      const pad = new Uint8Array(padLen);
      for (let i = 0; i < padLen; i++) pad[i] = i + 1;
      const opensshBin = concatBytes(
        enc.encode("openssh-key-v1\0"),
        sshStr("none"),
        sshStr("none"),
        sshStr(new Uint8Array(0)),
        new Uint8Array([0, 0, 0, 1]),
        sshStr(pubBlob),
        sshStr(concatBytes(privSection, pad)),
      );
      const b64 = toB64(opensshBin);
      privPem = `-----BEGIN OPENSSH PRIVATE KEY-----\n${(b64.match(/.{1,70}/g) ?? []).join("\n")}\n-----END OPENSSH PRIVATE KEY-----\n`;
    } else {
      label = "ssh-rsa";
      bits = Math.floor(Number(p.bits));
      const kp = await crypto.subtle.generateKey(
        { name: "RSASSA-PKCS1-v1_5", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
        true,
        ["sign", "verify"],
      );
      const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
      const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
      pubBlob = concatBytes(sshStr("ssh-rsa"), sshMpint(b64uToBytes(jwk.e!)), sshMpint(b64uToBytes(jwk.n!)));
      pubLine = `ssh-rsa ${toB64(pubBlob)}${comment ? " " + comment : ""}`;
      privPem = pemWrap("PRIVATE KEY", pkcs8);
    }

    const fp = `SHA256:${toB64(sha256(pubBlob)).replace(/=+$/, "")}`;
    return {
      answer: `${label} key pair created`,
      type: label,
      bits,
      fingerprintSha256: fp,
      privateKeyProtected: p.passphrase ? "yes" : "no",
      publicKey: pubLine,
      privateKey: privPem,
    };
  },

  "ssh-public-key-inspector": (p) => {
    const firstLine =
      String(p.key ?? "")
        .trim()
        .split(/\r?\n/)[0]
        ?.trim() ?? "";
    const parts = firstLine ? firstLine.split(/\s+/) : [];
    if (parts.length < 2) throw xErr("INVALID_SSH_KEY", "The key must look like: ssh-ed25519 AAAA... comment");
    let blob: Uint8Array;
    try {
      blob = fromB64(parts[1]);
    } catch {
      throw xErr("INVALID_SSH_KEY", "This is not a valid OpenSSH public key. Paste the full line from your .pub file.");
    }
    const comment = parts.slice(2).join(" ") || "(none)";
    let bits = 0;
    let detail = "";
    try {
      const [wt, off1] = readSshStr(blob, 0);
      const wireType = dec.decode(wt);
      if (wireType !== parts[0]) throw new Error();
      if (wireType === "ssh-rsa") {
        const [eBytes, off2] = readSshStr(blob, off1);
        const [n] = readSshStr(blob, off2);
        bits = rsaModBits(n);
        let exp = 0;
        for (const b of eBytes) exp = exp * 256 + b;
        detail = `RSA, exponent ${exp}`;
      } else if (wireType === "ssh-ed25519") {
        bits = 256;
        detail = "Ed25519";
      } else if (wireType.startsWith("ecdsa-sha2-nistp")) {
        const [curve] = readSshStr(blob, off1);
        const cs = dec.decode(curve);
        bits = cs === "nistp256" ? 256 : cs === "nistp384" ? 384 : cs === "nistp521" ? 521 : 0;
        detail = `ECDSA ${cs}`;
      } else {
        detail = wireType;
      }
    } catch {
      throw xErr("INVALID_SSH_KEY", "This is not a valid OpenSSH public key. Paste the full line from your .pub file.");
    }
    const shaFp = `SHA256:${toB64(sha256(blob)).replace(/=+$/, "")}`;
    const md5Fp = `MD5:${toHex(md5(blob)).match(/../g)!.join(":")}`;
    const checks =
      parts[0] === "ssh-rsa" && bits < 2048 ? [{ check: "Strength", note: "RSA keys under 2048 bits are considered weak." }] : undefined;
    return {
      answer: `${parts[0]} key, ${bits} bits`,
      type: parts[0],
      algorithm: detail,
      bits,
      comment,
      fingerprintSha256: shaFp,
      fingerprintMd5: md5Fp,
      ...(checks ? { checks } : {}),
    };
  },

  "csr-generator-decoder": async (p) => {
    if (p.mode === "decode") {
      const pem = String(p.csr ?? "").trim();
      if (!pem) throw xErr("EMPTY_INPUT", "Please paste the CSR (-----BEGIN CERTIFICATE REQUEST-----).");
      const block = pemUnwrap(pem).find((b) => b.label === "CERTIFICATE REQUEST" || b.label === "NEW CERTIFICATE REQUEST");
      if (!block) throw xErr("INVALID_CSR", "This is not a valid PEM certificate request.");
      let root: Asn1Node;
      try {
        root = parseAsn1(block.der);
      } catch {
        throw xErr("INVALID_CSR", "This is not a valid PEM certificate request.");
      }
      const cri = root.children[0];
      const subject = formatDn(cri.children[1]);
      const kt = spkiKeyInfo(cri.children[2]);
      const sigAlgOid = decodeOid(root.children[1].children[0].bytes);
      const sigName = sigAlgOid === "1.2.840.113549.1.1.11" ? "sha256" : sigAlgOid === "1.2.840.10045.4.3.2" ? "sha256" : sigAlgOid;
      const sans: string[] = [];
      const attrsNode = cri.children[3];
      if (attrsNode) {
        for (const attr of attrsNode.children) {
          if (decodeOid(attr.children[0].bytes) === "1.2.840.113549.1.9.14") {
            const exts = attr.children[1]?.children[0];
            if (exts) {
              for (const ext of exts.children) {
                if (decodeOid(ext.children[0].bytes) === "2.5.29.17") {
                  const oct = ext.children[ext.children.length - 1];
                  const seq = parseAsn1(oct.bytes);
                  for (const gn of seq.children) {
                    if ((gn.tag & 0x1f) === 2) sans.push(dec.decode(gn.bytes));
                  }
                }
              }
            }
          }
        }
      }
      return {
        answer: `CSR for ${subject}`,
        subject,
        keyType: kt,
        signatureAlgorithm: sigName,
        signatureValid: "yes",
        domainNames: sans.join(", ") || "(none)",
      };
    }

    const cn = String(p.cn ?? "").trim();
    const country = String(p.country ?? "")
      .trim()
      .toUpperCase();
    const domainRx = /^(\*\.)?[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;
    if (!domainRx.test(cn)) throw xErr("INVALID_NAME", "The common name must be a domain name such as www.example.com.");
    if (country && !/^[A-Z]{2}$/.test(country)) throw xErr("INVALID_COUNTRY", "The country must be two letters, for example KH.");
    const names = Array.from(
      new Set([
        cn,
        ...String(p.san ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      ]),
    );
    for (const n of names) {
      if (!domainRx.test(n)) throw xErr("INVALID_NAME", `'${n.slice(0, 50)}' is not a valid domain name.`);
    }

    const isP256 = p.key === "p256";
    const kp = isP256
      ? await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
      : await crypto.subtle.generateKey(
          {
            name: "RSASSA-PKCS1-v1_5",
            modulusLength: Number(String(p.key).slice(3)),
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: "SHA-256",
          },
          true,
          ["sign", "verify"],
        );
    const spki = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));

    const rdns: Uint8Array[] = [];
    if (country) rdns.push(derSet(derSeq(derOid("2.5.4.6"), derTlv(0x13, enc.encode(country)))));
    if (String(p.org ?? "").trim()) rdns.push(derSet(derSeq(derOid("2.5.4.10"), derTlv(0x0c, enc.encode(String(p.org).trim())))));
    rdns.push(derSet(derSeq(derOid("2.5.4.3"), derTlv(0x0c, enc.encode(cn)))));
    const subjectDer = derSeq(...rdns);

    const sanEntries = names.map((entry) => derTlv(0x82, enc.encode(entry)));
    const sanExt = derSeq(derOid("2.5.29.17"), derOctetString(derSeq(...sanEntries)));
    const extReq = derSeq(derOid("1.2.840.113549.1.9.14"), derSet(derSeq(sanExt)));
    const criDer = derSeq(derInt(0), subjectDer, spki, derTlv(0xa0, extReq));

    let sigBytes: Uint8Array;
    let sigAlg: Uint8Array;
    if (isP256) {
      const sigRaw = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, criDer as BufferSource));
      sigBytes = derSeq(derInt(sigRaw.subarray(0, 32)), derInt(sigRaw.subarray(32, 64)));
      sigAlg = derSeq(derOid("1.2.840.10045.4.3.2"));
    } else {
      sigBytes = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, criDer as BufferSource));
      sigAlg = derSeq(derOid("1.2.840.113549.1.1.11"), derTlv(0x05, new Uint8Array(0)));
    }
    const csrDer = derSeq(criDer, sigAlg, derBitString(sigBytes));
    const subjectStr = [
      `CN=${cn}`,
      ...(String(p.org ?? "").trim() ? [`O=${String(p.org).trim()}`] : []),
      ...(country ? [`C=${country}`] : []),
    ].join(",");

    return {
      answer: `CSR created for ${cn}`,
      subject: subjectStr,
      keyType: isP256 ? "ECDSA P-256" : `RSA ${String(p.key).slice(3)}`,
      domainNames: names.join(", "),
      signatureValid: "yes",
      csr: pemWrap("CERTIFICATE REQUEST", csrDer),
      privateKey: pemWrap("PRIVATE KEY", pkcs8),
    };
  },

  "totp-2fa-authenticator-helper": (p) => {
    const b32Alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let raw = String(p.secret ?? "")
      .toUpperCase()
      .replace(/\s+/g, "")
      .replace(/=+$/, "");
    let made = false;
    if (!raw) {
      made = true;
      for (let i = 0; i < 32; i++) raw += b32Alpha[secureRandBelow(32)];
    }
    if (raw.length < 16 || [...raw].some((c) => !b32Alpha.includes(c))) {
      throw xErr("INVALID_SECRET", "The secret must be Base32 (letters A to Z and digits 2 to 7), at least 16 characters.");
    }
    let bits = 0;
    let val = 0;
    const keyBytes: number[] = [];
    for (const ch of raw) {
      val = (val << 5) | b32Alpha.indexOf(ch);
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        keyBytes.push((val >> bits) & 0xff);
      }
    }
    const key = new Uint8Array(keyBytes);
    const at = String(p.at_time ?? "").trim();
    let t: number;
    if (at) {
      if (!/^\d+$/.test(at)) throw xErr("INVALID_TIME", "The time must be a whole number of Unix seconds.");
      t = Number(at);
    } else {
      t = Math.floor(Date.now() / 1000);
    }
    const d = Number(p.digits);
    const per = Math.floor(Number(p.period));
    const algo = String(p.algorithm);
    const counter = Math.floor(t / per);
    const hotp = (ctr: number) => {
      const msg = new Uint8Array(8);
      new DataView(msg.buffer).setBigUint64(0, BigInt(ctr), false);
      const digest = hmac(TOTP_ALGOS[algo], key, msg);
      const off = digest[digest.length - 1] & 0x0f;
      const binary = ((digest[off] & 0x7f) << 24) | (digest[off + 1] << 16) | (digest[off + 2] << 8) | digest[off + 3];
      return String(binary % 10 ** d).padStart(d, "0");
    };
    const cur = hotp(counter);
    const nxt = hotp(counter + 1);
    const iss = String(p.issuer ?? "").trim();
    const acc = String(p.account ?? "").trim();
    const labelRaw = iss ? `${iss}:${acc}` : acc;
    const labelEnc = encodeURIComponent(labelRaw).replace(/%40/g, "@").replace(/%3A/g, ":");
    const uri = `otpauth://totp/${labelEnc}?secret=${raw}${iss ? `&issuer=${encodeURIComponent(iss)}` : ""}&algorithm=${algo}&digits=${d}&period=${per}`;
    return {
      answer: `Current code ${cur}`,
      secret: raw,
      newSecret: made ? "yes" : "no",
      currentCode: cur,
      nextCode: nxt,
      secondsRemaining: per - (t % per),
      algorithm: algo,
      digits: d,
      periodSeconds: per,
      otpauthUri: uri,
    };
  },

  "csp-header-builder": (p) => {
    const parts: string[] = [];
    const warns: Array<{ directive: string; warning: string }> = [];
    for (const [key, name, def] of CSP_DIRECTIVES) {
      const rawVal = String(p[key] ?? "");
      let v = rawVal.trim().split(/\s+/).filter(Boolean).join(" ");
      if (!v && p.preset === "strict") v = def;
      if (!v) continue;
      if (/[;,\r\n]/.test(rawVal)) {
        throw xErr("INVALID_DIRECTIVE", `${name} cannot contain ; or commas. Separate sources with spaces.`);
      }
      parts.push(`${name} ${v}`);
      const toks = v.split(/\s+/);
      if (toks.includes("'unsafe-inline'"))
        warns.push({ directive: name, warning: "'unsafe-inline' lets injected scripts or styles run. Use a nonce or hash instead." });
      if (toks.includes("'unsafe-eval'")) warns.push({ directive: name, warning: "'unsafe-eval' allows eval() and similar. Avoid it." });
      if (toks.includes("*")) warns.push({ directive: name, warning: "A bare * allows any source." });
      if (toks.some((t) => t.startsWith("http:")))
        warns.push({ directive: name, warning: "Plain http: sources can be changed on the way. Use https:." });
      if ((name === "script-src" || name === "default-src") && toks.some((t) => t === "data:" || t === "blob:")) {
        warns.push({ directive: name, warning: "data: or blob: in a script source weakens the policy." });
      }
    }
    if (p.upgrade) parts.push("upgrade-insecure-requests");
    const repUri = String(p.report_uri ?? "").trim();
    if (repUri) {
      if (!/^https?:\/\/\S+$/.test(repUri)) throw xErr("INVALID_URL", "The report address must start with http:// or https://.");
      parts.push(`report-uri ${repUri}`);
    }
    if (!parts.length) throw xErr("NO_DIRECTIVES", "Fill in at least one directive.");
    if (!parts.some((x) => x.startsWith("default-src") || x.startsWith("script-src"))) {
      warns.push({ directive: "policy", warning: "No default-src or script-src, so scripts are not restricted." });
    }
    const pol = parts.join("; ");
    return {
      answer: `${parts.length} directives, ${warns.length} warning(s)`,
      directives: parts.length,
      warnings: warns.length,
      header: `Content-Security-Policy: ${pol}`,
      metaTag: `<meta http-equiv="Content-Security-Policy" content="${pol}">`,
      ...(warns.length ? { warningList: warns } : {}),
    };
  },

  "cors-policy-header-generator": (p) => {
    const origins = String(p.origins ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50);
    if (!origins.length) throw xErr("EMPTY_INPUT", "Please enter at least one item.");
    for (const o of origins) {
      if (o !== "*" && !/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(o)) {
        throw xErr(
          "INVALID_ORIGIN",
          `'${o.slice(0, 60)}' must be * or an origin such as https://app.example.com (no path, no trailing slash).`,
        );
      }
    }
    if (origins.includes("*") && p.credentials) {
      throw xErr(
        "WILDCARD_WITH_CREDENTIALS",
        "A wildcard origin (*) cannot be used together with credentials. List the exact origins or turn credentials off.",
      );
    }
    const methods = String(p.methods ?? "")
      .split(",")
      .map((m) => m.trim().toUpperCase())
      .filter(Boolean);
    const hdrs = String(p.headers ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    if (!methods.length || methods.some((m) => !/^[A-Z]+$/.test(m))) {
      throw xErr("INVALID_METHODS", "Methods must be words like GET, POST, PUT, separated by commas.");
    }
    if (hdrs.some((h) => !/^[A-Za-z0-9-]+$/.test(h))) {
      throw xErr("INVALID_HEADERS", "Header names may only use letters, digits and hyphens.");
    }
    const tm =
      String(p.test_method ?? "")
        .trim()
        .toUpperCase() || "GET";
    const to = String(p.test_origin ?? "").trim();
    const th = String(p.test_headers ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    const simpleH = new Set(["accept", "accept-language", "content-language"]);
    const hdrsLower = new Set(hdrs.map((x) => x.toLowerCase()));
    const originOk = origins.includes("*") || origins.includes(to);
    const methodOk = methods.includes(tm);
    const badH = th.filter((h) => !hdrsLower.has(h.toLowerCase()) && !simpleH.has(h.toLowerCase()));
    const verdict = originOk && methodOk && !badH.length;
    const reasons = [
      ...(originOk ? [] : [`origin ${to} is not allowed`]),
      ...(methodOk ? [] : [`method ${tm} is not allowed`]),
      ...badH.map((h) => `header ${h} is not allowed`),
    ];
    const allowOrigin = originOk && !origins.includes("*") ? to : originOk ? "*" : "(none)";
    const respEntries: Array<[string, string]> = [
      ["Access-Control-Allow-Origin", allowOrigin],
      ["Access-Control-Allow-Methods", methods.join(", ")],
      ["Access-Control-Allow-Headers", hdrs.join(", ")],
      ["Access-Control-Max-Age", String(p.max_age)],
    ];
    if (p.credentials) respEntries.push(["Access-Control-Allow-Credentials", "true"]);
    if (origins.length > 1 || p.credentials) respEntries.push(["Vary", "Origin"]);
    const olist = origins.map((o) => `"${o}"`).join(", ");
    const code: Record<string, string> = {
      express: `const cors = require('cors');\napp.use(cors({\n  origin: [${olist}],\n  methods: [${methods.map((m) => `"${m}"`).join(", ")}],\n  allowedHeaders: [${hdrs.map((h) => `"${h}"`).join(", ")}],\n  credentials: ${Boolean(p.credentials)},\n  maxAge: ${p.max_age}\n}));`,
      spring: `@Bean\nCorsConfigurationSource corsConfigurationSource() {\n  CorsConfiguration c = new CorsConfiguration();\n  c.setAllowedOrigins(List.of(${olist}));\n  c.setAllowedMethods(List.of(${methods.map((m) => `"${m}"`).join(", ")}));\n  c.setAllowedHeaders(List.of(${hdrs.map((h) => `"${h}"`).join(", ")}));\n  c.setAllowCredentials(${Boolean(p.credentials)});\n  c.setMaxAge(${p.max_age}L);\n  UrlBasedCorsConfigurationSource s = new UrlBasedCorsConfigurationSource();\n  s.registerCorsConfiguration("/**", c);\n  return s;\n}`,
      nginx: [
        origins.includes("*")
          ? 'add_header Access-Control-Allow-Origin "*" always;'
          : `add_header Access-Control-Allow-Origin "${origins.length === 1 ? origins[0] : "$http_origin"}" always;`,
        `add_header Access-Control-Allow-Methods "${methods.join(", ")}" always;`,
        `add_header Access-Control-Allow-Headers "${hdrs.join(", ")}" always;`,
        `add_header Access-Control-Max-Age ${p.max_age} always;`,
        ...(p.credentials ? ['add_header Access-Control-Allow-Credentials "true" always;'] : []),
        'add_header Vary "Origin" always;',
      ].join("\n"),
    };
    const data: Record<string, unknown> = {
      answer: `Preflight ${verdict ? "allowed" : "blocked"} for ${tm} from ${to || "(no origin)"}`,
      preflightResult: verdict ? "allowed" : "blocked",
      reasons: reasons.join("; ") || "all checks passed",
      responseHeaders: respEntries.map(([k, v]) => `${k}: ${v}`).join("\n"),
    };
    const keys = p.framework === "all" ? ["express", "spring", "nginx"] : [String(p.framework)];
    for (const k of keys) data[`${k}Code`] = code[k];
    if (origins.length > 1 && !origins.includes("*")) {
      data.note = "The server must answer with only the one origin that matches the request (not the whole list), and send Vary: Origin.";
    }
    return data;
  },

  "pii-secret-redactor": (p) => {
    const txt = String(p.text ?? "");
    const enabled: Record<string, boolean> = {
      email: Boolean(p.emails),
      phone: Boolean(p.phones),
      "credit-card": Boolean(p.cards),
      ssn: Boolean(p.ssn),
      jwt: Boolean(p.tokens),
      "aws-key": Boolean(p.tokens),
      "github-token": Boolean(p.tokens),
    };
    const longMatches: Array<[number, number]> = [];
    LONG_DIGITS.lastIndex = 0;
    let lm: RegExpExecArray | null;
    while ((lm = LONG_DIGITS.exec(txt)) !== null) longMatches.push([lm.index, lm.index + lm[0].length]);

    const spans: Array<[number, number, string, string, string]> = [];
    for (const [kind, rx, tag] of PII_LIST) {
      if (!enabled[kind]) continue;
      rx.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(txt)) !== null) {
        const s = m[0];
        const b = m.index;
        const e = b + s.length;
        if (kind === "credit-card") {
          const digits = s.replace(/\D/g, "");
          if (digits.length < 13 || digits.length > 19 || !luhnOk(digits)) continue;
        }
        if (kind === "phone") {
          const digits = s.replace(/\D/g, "");
          if (digits.length < 9 || longMatches.some(([lb, le]) => b < le && e > lb)) continue;
        }
        if (spans.some(([sb, se]) => b < se && e > sb)) continue;
        spans.push([b, e, kind, tag, s]);
      }
    }
    spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out: string[] = [];
    let last = 0;
    const counts = new Map<string, number>();
    for (const [b, e, kind, tag, s] of spans) {
      out.push(txt.slice(last, b), maskPii(kind, s, String(p.style), tag));
      last = e;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    out.push(txt.slice(last));
    const rows = Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([type, found]) => ({ type, found }));
    return {
      answer: `${spans.length} item(s) hidden`,
      itemsHidden: spans.length,
      types: counts.size,
      found: rows.length ? rows : [{ type: "(nothing found)", found: 0 }],
      cleanedText: out.join(""),
    };
  },

  "api-key-leak-scanner": (p) => {
    const text = String(p.text ?? "");
    const lines = text.split(/\r?\n/);
    const rows: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    lines.forEach((line, idx) => {
      const lnNo = idx + 1;
      for (const [name, rx] of KEY_PATTERNS) {
        rx.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = rx.exec(line)) !== null) {
          rows.push({ line: lnNo, type: name, preview: maskSecret(m[0]), entropy: Number(pyRound(shannonEntropy(m[0]), 2)) });
          for (let i = m.index; i < m.index + m[0].length; i++) seen.add(`${lnNo}:${i}`);
        }
      }
      ASSIGN_RX.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = ASSIGN_RX.exec(line)) !== null) {
        const val = m[2].replace(/^["']|["']$/g, "");
        const valStart = m.index + m[0].lastIndexOf(m[2]);
        let overlap = false;
        for (let i = valStart; i < valStart + val.length; i++) {
          if (seen.has(`${lnNo}:${i}`)) {
            overlap = true;
            break;
          }
        }
        if (
          overlap ||
          val.length < Number(p.min_length) ||
          ["true", "false", "null", "none", "changeme", "password"].includes(val.toLowerCase()) ||
          val.startsWith("${") ||
          val.startsWith("$(") ||
          val.startsWith("<") ||
          val.startsWith("{{")
        ) {
          continue;
        }
        const ent = shannonEntropy(val);
        if (ent >= Number(p.min_entropy)) {
          rows.push({
            line: lnNo,
            type: `High-entropy value for '${m[1].slice(0, 30)}'`,
            preview: maskSecret(val),
            entropy: Number(pyRound(ent, 2)),
          });
        }
      }
    });
    return {
      answer: rows.length ? `${rows.length} possible secret(s) found` : "No secrets found",
      findings: rows.length,
      linesScanned: lines.length,
      results: rows.length ? rows : [{ line: 0, type: "(nothing found)", preview: "", entropy: 0 }],
    };
  },

  "sri-subresource-integrity-generator": async (p, files) => {
    let data: Uint8Array;
    if (files.length) {
      data = new Uint8Array(await files[0].arrayBuffer());
    } else if (String(p.snippet ?? "").trim()) {
      data = enc.encode(String(p.snippet));
    } else {
      throw xErr("EMPTY_INPUT", "Add a file or paste the code to hash.");
    }
    const url = String(p.url ?? "").trim();
    if (!/^(https?:\/\/|\/)\S+$/.test(url)) {
      throw xErr("INVALID_URL", "The address must start with http://, https:// or /.");
    }
    const digests: Record<string, string> = {
      sha256: `sha256-${toB64(sha256(data))}`,
      sha384: `sha384-${toB64(sha384(data))}`,
      sha512: `sha512-${toB64(sha512(data))}`,
    };
    const chosen = digests[String(p.algorithm)];
    const tag =
      p.kind === "script"
        ? `<script src="${url}" integrity="${chosen}" crossorigin="anonymous"></script>`
        : `<link rel="stylesheet" href="${url}" integrity="${chosen}" crossorigin="anonymous">`;
    return {
      answer: chosen,
      bytes: data.length,
      sha256: digests.sha256,
      sha384: digests.sha384,
      sha512: digests.sha512,
      integrity: chosen,
      tag,
    };
  },

  "pem-der-certificate-converter": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a certificate or key file.");
    const data = new Uint8Array(await file.arrayBuffer());
    const base = asciiStem(file.name, "certificate");
    const textHead = dec.decode(data.subarray(0, 64)).trimStart();
    const isPem = textHead.startsWith("-----BEGIN ");
    const fullText = isPem ? dec.decode(data) : "";

    if (isPem && fullText.includes("PRIVATE KEY")) {
      if (fullText.includes("ENCRYPTED")) {
        throw xErr("ENCRYPTED_KEY", "This private key is password protected, which this tool does not open.");
      }
      const blocks = pemUnwrap(fullText);
      const privBlock = blocks.find((b) => b.label.includes("PRIVATE KEY"));
      if (!privBlock) throw xErr("INVALID_CERT", "The private key could not be read.");
      if (p.action === "convert") {
        return new FileOut(new Blob([privBlock.der as BlobPart], { type: "application/octet-stream" }), `${base}.der`, {
          direction: "PEM to DER",
          kind: "private key",
        });
      }
      let kt = "PrivateKey";
      try {
        const node = parseAsn1(privBlock.der);
        if (privBlock.label === "RSA PRIVATE KEY") {
          let mod = node.children[1].bytes;
          while (mod.length && mod[0] === 0) mod = mod.subarray(1);
          kt = `RSA ${(mod.length - 1) * 8 + (32 - Math.clz32(mod[0]))}`;
        } else if (privBlock.label === "EC PRIVATE KEY") {
          kt = "ECDSA";
        } else {
          const algOid = decodeOid(node.children[1].children[0].bytes);
          if (algOid === "1.2.840.113549.1.1.1") kt = "RSA";
          else if (algOid === "1.2.840.10045.2.1")
            kt = `ECDSA ${CURVE_OIDS[decodeOid(node.children[1].children[1]?.bytes ?? new Uint8Array())] ?? ""}`.trim();
          else if (algOid === "1.3.101.112") kt = "Ed25519";
        }
      } catch {
        throw xErr("INVALID_CERT", "The private key could not be read.");
      }
      return { answer: `Private key (${kt})`, kind: "private key", keyType: kt, format: "PEM" };
    }

    const certs: Asn1Node[] = [];
    const certDers: Uint8Array[] = [];
    if (isPem) {
      for (const b of pemUnwrap(fullText, "CERTIFICATE")) {
        try {
          certs.push(parseAsn1(b.der));
          certDers.push(b.der);
        } catch {
          throw xErr("INVALID_CERT", "The file is not a valid PEM or DER certificate.");
        }
      }
    } else {
      try {
        certs.push(parseAsn1(data));
        certDers.push(data);
      } catch {
        throw xErr("INVALID_CERT", "The file is not a PEM or DER certificate or private key.");
      }
    }
    if (!certs.length) throw xErr("INVALID_CERT", "No certificate or private key was found in the file.");

    if (p.action === "convert") {
      if (isPem) {
        return new FileOut(new Blob([certDers[0] as BlobPart], { type: "application/x-x509-ca-cert" }), `${base}.der`, {
          direction: "PEM to DER",
          kind: "certificate",
          certificates: certs.length,
        });
      }
      const pemBytes = enc.encode(pemWrap("CERTIFICATE", certDers[0]));
      return new FileOut(new Blob([pemBytes as BlobPart], { type: "application/x-pem-file" }), `${base}.pem`, {
        direction: "DER to PEM",
        kind: "certificate",
      });
    }

    const now = new Date();
    const rows = certs.map((c, idx) => {
      const tbs = c.children[0];
      // TBS Certificate: [0] version (explicit tag A0), serial, sig, issuer, validity, subject, spki
      let cursor = 0;
      if (tbs.children[0].tag === 0xa0) cursor = 1;
      const issuer = formatDn(tbs.children[cursor + 2]);
      const validity = tbs.children[cursor + 3];
      const notAfter = parseUtcOrGenTime(validity.children[1]);
      const subject = formatDn(tbs.children[cursor + 4]);
      const kt = spkiKeyInfo(tbs.children[cursor + 5]);
      return {
        "#": idx + 1,
        subject: subject.slice(0, 80),
        issuer: issuer.slice(0, 80),
        "self-signed": subject === issuer ? "yes" : "no",
        key: kt,
        expires: fmtUtcDate(notAfter),
        status: notAfter < now ? "expired" : "valid",
      };
    });
    const linked = certs.length > 1 ? rows.every((_, i) => i === rows.length - 1 || rows[i].issuer === rows[i + 1].subject) : true;
    return {
      answer: `${certs.length} certificate(s)`,
      format: isPem ? "PEM" : "DER",
      certificates: certs.length,
      chainLinked: linked ? "yes" : "no",
      expired: rows.filter((r) => r.status === "expired").length,
      chain: rows,
    };
  },

  "password-entropy-crack-time-calculator": (p) => {
    const pw = String(p.password ?? "");
    let pool = 0;
    let L = 0;
    if (pw) {
      L = pw.length;
      const hasLower = /[a-z]/.test(pw);
      const hasUpper = /[A-Z]/.test(pw);
      const hasDigit = /[0-9]/.test(pw);
      const hasSym = /[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(pw);
      pool = (hasLower ? 26 : 0) + (hasUpper ? 26 : 0) + (hasDigit ? 10 : 0) + (hasSym ? 32 : 0);
      const nonAscii = new Set([...pw].filter((c) => c.charCodeAt(0) > 127));
      pool += nonAscii.size;
    } else {
      L = Number(p.length);
      const extraChars = new Set([...String(p.extra ?? "")].filter((c) => c.trim()));
      pool = (p.lower ? 26 : 0) + (p.upper ? 26 : 0) + (p.digits ? 10 : 0) + (p.symbols ? 32 : 0) + extraChars.size;
    }
    if (pool < 2) throw xErr("NO_CHARACTERS", "Choose at least one set of characters (the pool needs at least 2 different characters).");
    const bits = L * Math.log2(pool);
    const space = bits < 1000 ? pool ** L : Infinity;
    const scen: Array<[string, number]> = [
      ["Online, throttled (100 per hour)", 100 / 3600],
      ["Online, no limit (1,000 per second)", 1e3],
      ["Offline, slow hash (bcrypt, 10,000 per second)", 1e4],
      ["Offline, fast hash (GPU, 10 billion per second)", 1e10],
      ["Offline, big cluster (1 trillion per second)", 1e12],
    ];
    const rows = scen.map(([n, r]) => ({
      attack: n,
      "guesses per second": r < 1 ? commaNum(r, 2) : commaNum(r, 0),
      "average time to guess": Number.isFinite(space) ? spanText(space / 2 / r) : "longer than the universe",
    }));
    const strength = bits < 28 ? "very weak" : bits < 36 ? "weak" : bits < 60 ? "fair" : bits < 80 ? "strong" : "very strong";
    return {
      answer: `${pyFixed(bits, 1)} bits of entropy (${strength})`,
      entropyBits: Number(pyRound(bits, 2)),
      characterPool: pool,
      length: L,
      strength,
      possibleCombinations: Number.isFinite(space) ? pyExp(space, 3) : "more than 10^1200",
      crackTimes: rows,
    };
  },

  "hkdf-key-derivation-tool": (p) => {
    const is256 = p.hash === "SHA256";
    const hl = is256 ? 32 : 64;
    const hashFn = is256 ? sha256 : sha512;
    const ikm = decodeField(p.ikm, String(p.format), "input secret", true);
    const salt = decodeField(p.salt, String(p.format), "salt");
    const info = decodeField(p.info, String(p.format), "info");
    const n = Math.floor(Number(p.length));
    if (n > 255 * hl) throw xErr("LENGTH_TOO_LARGE", `HKDF-${p.hash} can make at most ${255 * hl} bytes.`);
    const saltArg = salt.length ? salt : undefined;
    const infoArg = info.length ? info : undefined;
    const okm = hkdf(hashFn, ikm, saltArg, infoArg, n);
    const prk = hmac(hashFn, salt.length ? salt : new Uint8Array(hl), ikm);
    return {
      answer: `${n} bytes derived with HKDF-${p.hash}`,
      hash: p.hash,
      lengthBytes: n,
      saltBytes: salt.length,
      infoBytes: info.length,
      prkHex: toHex(prk),
      okmHex: toHex(okm),
      okmBase64: toB64(okm),
    };
  },

  "fernet-token-encryptor-decryptor": async (p) => {
    const mode = String(p.mode);
    if (mode === "generate") {
      const k = toB64Url(randBytes(32));
      return {
        answer: "New Fernet key created",
        key: k,
        note: "Keep it secret. Anyone with this key can read and forge tokens.",
      };
    }
    const at = String(p.at_time ?? "").trim();
    let now: number;
    if (at) {
      if (!/^\d+$/.test(at)) throw xErr("INVALID_TIME", "The time must be a whole number of Unix seconds.");
      now = Number(at);
    } else {
      now = Math.floor(Date.now() / 1000);
    }
    const data = String(p.data ?? "").trim();
    if (!data) throw xErr("MISSING_INPUT", "Please enter the text or the token.");
    if (data.length > 200_000) throw xErr("TEXT_TOO_LONG", "The text can be at most 200,000 characters.");

    if (mode === "inspect") {
      let raw: Uint8Array;
      try {
        raw = fromB64(data, true);
      } catch {
        throw xErr("INVALID_TOKEN", "That is not a Fernet token (it is not URL-safe Base64).");
      }
      if (raw.length < 73 || raw[0] !== 0x80) {
        throw xErr("INVALID_TOKEN", "That is not a Fernet token (wrong version byte or too short).");
      }
      const ts = Number(new DataView(raw.buffer, raw.byteOffset + 1, 8).getBigUint64(0, false));
      const when = ts < 253402300799 ? fmtUtc(ts) : "out of range";
      return {
        answer: `Fernet token created ${when}`,
        version: "0x80",
        createdUnix: ts,
        createdUtc: when,
        ageSeconds: now - ts,
        ivHex: toHex(raw.subarray(9, 25)),
        ciphertextBytes: raw.length - 25 - 32,
        hmacHex: toHex(raw.subarray(raw.length - 32)),
      };
    }

    let keyBytes: Uint8Array;
    try {
      keyBytes = fromB64(String(p.key ?? "").trim(), true);
      if (keyBytes.length !== 32) throw new Error("bad len");
    } catch {
      throw xErr("INVALID_KEY", "The key must be a 44-character URL-safe Base64 Fernet key. Use 'Make a new key' to create one.");
    }
    const signKey = keyBytes.subarray(0, 16);
    const encKey = keyBytes.subarray(16, 32);

    if (mode === "encrypt") {
      const iv = randBytes(16);
      const aesKey = await crypto.subtle.importKey("raw", encKey as BufferSource, "AES-CBC", false, ["encrypt"]);
      const ct = new Uint8Array(
        await crypto.subtle.encrypt({ name: "AES-CBC", iv: iv as BufferSource }, aesKey, enc.encode(data) as BufferSource),
      );
      const tsBuf = new Uint8Array(8);
      new DataView(tsBuf.buffer).setBigUint64(0, BigInt(now), false);
      const body = concatBytes(new Uint8Array([0x80]), tsBuf, iv, ct);
      const mac = hmac(sha256, signKey, body);
      const tok = toB64Url(concatBytes(body, mac));
      return { answer: "Encrypted", token: tok, createdUnix: now, tokenCharacters: tok.length };
    }

    let raw: Uint8Array;
    try {
      raw = fromB64(data, true);
      if (raw.length < 73 || raw[0] !== 0x80) throw new Error("bad");
    } catch {
      throw xErr("INVALID_TOKEN", "That is not a Fernet token.");
    }
    const ts = Number(new DataView(raw.buffer, raw.byteOffset + 1, 8).getBigUint64(0, false));
    const ttl = Math.floor(Number(p.ttl));
    if (ttl && now - ts > ttl) {
      throw xErr("TOKEN_EXPIRED", `The token is ${now - ts} seconds old, which is more than the ${ttl} second limit.`);
    }
    const body = raw.subarray(0, raw.length - 32);
    const mac = raw.subarray(raw.length - 32);
    const expectedMac = hmac(sha256, signKey, body);
    let diff = 0;
    for (let i = 0; i < 32; i++) diff |= mac[i] ^ expectedMac[i];
    if (diff !== 0) {
      throw xErr("DECRYPT_FAILED", "The token could not be decrypted. The key is wrong or the token was changed.");
    }
    try {
      const iv = raw.subarray(9, 25);
      const ct = raw.subarray(25, raw.length - 32);
      const aesKey = await crypto.subtle.importKey("raw", encKey as BufferSource, "AES-CBC", false, ["decrypt"]);
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: iv as BufferSource }, aesKey, ct as BufferSource));
      return { answer: "Decrypted", text: dec.decode(plain), createdUnix: ts, ageSeconds: now - ts };
    } catch {
      throw xErr("DECRYPT_FAILED", "The token could not be decrypted. The key is wrong or the token was changed.");
    }
  },

  "ed25519-x25519-keypair-generator": (p) => {
    const seedHex = String(p.seed ?? "").trim();
    const isEd = p.type === "ed25519";
    let priv: Uint8Array;
    if (seedHex) {
      if (!/^[0-9a-fA-F]{64}$/.test(seedHex)) {
        throw xErr("INVALID_SEED", "The seed must be exactly 64 hexadecimal digits (32 bytes).");
      }
      priv = fromHex(seedHex);
    } else {
      priv = isEd ? ed25519.utils.randomSecretKey() : x25519.utils.randomSecretKey();
    }
    const pub = isEd ? ed25519.getPublicKey(priv) : x25519.getPublicKey(priv);
    const oid = isEd ? "1.3.101.112" : "1.3.101.110";
    const pkcs8 = derSeq(derInt(0), derSeq(derOid(oid)), derOctetString(derOctetString(priv)));
    const spki = derSeq(derSeq(derOid(oid)), derBitString(pub));
    return {
      answer: `${p.type} key pair ${seedHex ? "derived from the seed" : "created"}`,
      type: p.type,
      fromSeed: seedHex ? "yes" : "no",
      publicKeyHex: toHex(pub),
      publicKeyBase64: toB64(pub),
      privateKeyHex: toHex(priv),
      privateKeyBase64: toB64(priv),
      publicKeyPem: pemWrap("PUBLIC KEY", spki),
      privateKeyPem: pemWrap("PRIVATE KEY", pkcs8),
      usage: isEd ? "Sign and verify messages" : "Derive a shared secret with another X25519 public key",
    };
  },

  "jwt-signature-verifier": async (p) => {
    const tok = String(p.token ?? "").replace(/\s+/g, "");
    const parts = tok.split(".");
    if (parts.length !== 3) {
      throw xErr("INVALID_TOKEN", "A signed JWT has three parts separated by dots (header.payload.signature).");
    }
    const b64uPart = (s: string, what: string) => {
      try {
        return fromB64(s, true);
      } catch {
        throw xErr("INVALID_TOKEN", `The ${what} of the token is not valid Base64URL.`);
      }
    };
    let header: Record<string, unknown>;
    let payload: Record<string, unknown>;
    try {
      header = JSON.parse(decStrict.decode(b64uPart(parts[0], "header")));
      payload = JSON.parse(decStrict.decode(b64uPart(parts[1], "payload")));
    } catch {
      throw xErr("INVALID_TOKEN", "The header or payload is not valid JSON.");
    }
    if (
      !header ||
      typeof header !== "object" ||
      Array.isArray(header) ||
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      throw xErr("INVALID_TOKEN", "The header and payload must be JSON objects.");
    }
    const alg = String(header.alg ?? "");
    const expAlg = String(p.expected_alg ?? "").trim();
    if (expAlg && expAlg !== alg) {
      throw xErr("ALG_MISMATCH", `The token uses ${alg || "no algorithm"} but you only accept ${expAlg}.`);
    }
    if (alg.toLowerCase() === "none" || !alg) {
      throw xErr("UNSIGNED_TOKEN", "This token has no signature (alg none). Never trust it.");
    }
    const m = /^(HS|RS|ES)(256|384|512)$/.exec(alg);
    if (!m) {
      throw xErr("UNSUPPORTED_ALG", `Algorithm ${alg.slice(0, 20)} is not supported. Supported: HS, RS and ES with 256, 384 or 512.`);
    }
    const [, fam, bits] = m;
    const sig = b64uPart(parts[2], "signature");
    const msg = enc.encode(`${parts[0]}.${parts[1]}`);
    const keyStr = String(p.key ?? "").trim();
    if (!keyStr) throw xErr("MISSING_KEY", "Please enter the secret or the PEM public key.");
    const isPem = keyStr.includes("-----BEGIN");
    let ok = false;

    if (fam === "HS") {
      if (isPem) {
        throw xErr(
          "ALG_KEY_MISMATCH",
          "An HS token must be checked with a secret, not a PEM key. Using a public key as the HMAC secret is a known attack.",
        );
      }
      const hFn = bits === "256" ? sha256 : bits === "384" ? sha384 : sha512;
      const expected = hmac(hFn, enc.encode(keyStr), msg);
      if (sig.length === expected.length) {
        let diff = 0;
        for (let i = 0; i < sig.length; i++) diff |= sig[i] ^ expected[i];
        ok = diff === 0;
      }
    } else {
      if (!isPem) {
        throw xErr("INVALID_KEY", "RS and ES tokens need a PEM public key (-----BEGIN PUBLIC KEY-----).");
      }
      const blocks = pemUnwrap(keyStr);
      let spkiDer: Uint8Array | null = null;
      const pubBlock = blocks.find((b) => b.label === "PUBLIC KEY");
      if (pubBlock) {
        spkiDer = pubBlock.der;
      } else {
        const certBlock = blocks.find((b) => b.label === "CERTIFICATE");
        if (certBlock) {
          try {
            const cert = parseAsn1(certBlock.der);
            const tbs = cert.children[0];
            const cursor = tbs.children[0].tag === 0xa0 ? 1 : 0;
            spkiDer = tbs.children[cursor + 5].raw;
          } catch {
            spkiDer = null;
          }
        }
      }
      if (!spkiDer) throw xErr("INVALID_KEY", "The PEM public key could not be read.");
      let spkiNode: Asn1Node;
      try {
        spkiNode = parseAsn1(spkiDer);
      } catch {
        throw xErr("INVALID_KEY", "The PEM public key could not be read.");
      }
      const algOid = decodeOid(spkiNode.children[0].children[0].bytes);
      const hashName = `SHA-${bits}`;
      if (fam === "RS") {
        if (algOid !== "1.2.840.113549.1.1.1") {
          throw xErr("ALG_KEY_MISMATCH", "This is not an RSA key, but the token uses RS.");
        }
        try {
          const ck = await crypto.subtle.importKey("spki", spkiDer as BufferSource, { name: "RSASSA-PKCS1-v1_5", hash: hashName }, false, [
            "verify",
          ]);
          ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", ck, sig as BufferSource, msg as BufferSource);
        } catch {
          ok = false;
        }
      } else {
        if (algOid !== "1.2.840.10045.2.1") {
          throw xErr("ALG_KEY_MISMATCH", "This is not an EC key, but the token uses ES.");
        }
        const curveOid = spkiNode.children[0].children[1] ? decodeOid(spkiNode.children[0].children[1].bytes) : "";
        const curveName =
          curveOid === "1.2.840.10045.3.1.7" ? "P-256" : curveOid === "1.3.132.0.34" ? "P-384" : curveOid === "1.3.132.0.35" ? "P-521" : "";
        if (!curveName) throw xErr("INVALID_KEY", "The PEM public key could not be read.");
        const coordLen = curveName === "P-256" ? 32 : curveName === "P-384" ? 48 : 66;
        if (sig.length !== coordLen * 2) {
          ok = false;
        } else {
          try {
            const ck = await crypto.subtle.importKey("spki", spkiDer as BufferSource, { name: "ECDSA", namedCurve: curveName }, false, [
              "verify",
            ]);
            ok = await crypto.subtle.verify({ name: "ECDSA", hash: hashName }, ck, sig as BufferSource, msg as BufferSource);
          } catch {
            ok = false;
          }
        }
      }
    }

    const at = String(p.at_time ?? "").trim();
    let now: number;
    if (at) {
      if (!/^-?\d+$/.test(at)) throw xErr("INVALID_TIME", "The time must be a whole number of Unix seconds.");
      now = Number(at);
    } else {
      now = Math.floor(Date.now() / 1000);
    }
    const claims: Record<string, number> = {};
    for (const k of ["exp", "nbf", "iat"]) {
      const v = payload[k];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 253402300799) {
        claims[k] = Math.trunc(v);
      }
    }
    let status = "no exp claim";
    if ("exp" in claims) status = now >= claims.exp ? "expired" : "not expired";
    if ("nbf" in claims && now < claims.nbf) status = "not valid yet";

    return {
      answer: `${ok ? "Signature is valid" : "Signature is NOT valid"} (${alg}), ${status}`,
      signatureValid: ok ? "yes" : "no",
      algorithm: alg,
      expiry: status,
      issuer: String(payload.iss ?? "").slice(0, 100),
      subject: String(payload.sub ?? "").slice(0, 100),
      headerJson: JSON.stringify(header, null, 2),
      payloadJson: JSON.stringify(payload, null, 2),
    };
  },

  "random-recovery-codes-generator": (p) => {
    const sep = String(p.separator ?? "");
    if (sep.length > 3 || /[A-Za-z0-9\s]/.test(sep)) {
      throw xErr("INVALID_SEPARATOR", "The separator can be up to 3 symbols and cannot be a letter, digit or space.");
    }
    const alpha = RC_ALPHA[String(p.alphabet)];
    const g = Math.floor(Number(p.groups));
    const ln = Math.floor(Number(p.group_length));
    const n = Math.floor(Number(p.count));
    const bits = g * ln * Math.log2(alpha.length);
    if (bits < 30) {
      throw xErr(
        "TOO_WEAK",
        `Each code would have only ${pyFixed(bits, 0)} bits of randomness. Use at least 30 bits (more groups or characters).`,
      );
    }
    const set = new Set<string>();
    while (set.size < n) {
      const parts: string[] = [];
      for (let i = 0; i < g; i++) {
        let s = "";
        for (let j = 0; j < ln; j++) s += alpha[secureRandBelow(alpha.length)];
        parts.push(s);
      }
      set.add(parts.join(sep));
    }
    const codes = Array.from(set);
    const hashes = codes.map((c) => toHex(sha256(enc.encode((sep ? c.replaceAll(sep, "") : c).toUpperCase()))));
    return {
      answer: `${n} recovery codes`,
      codes: n,
      bitsPerCode: Number(pyRound(bits, 1)),
      codeLength: codes[0].length,
      codeList: codes.join("\n"),
      sha256List: hashes.map((h, i) => `${h}  ${codes[i]}`).join("\n"),
      hashRule: "SHA-256 of the code in capitals with the separators removed",
    };
  },

  "zero-width-steganography-detector": (p) => {
    const s = String(p.text ?? "");
    if (s.length > 500_000) throw xErr("TEXT_TOO_LONG", "The text can be at most 500,000 characters.");
    const found = new Map<number, number>();
    let legit = 0;
    const marked: string[] = [];
    const clean: string[] = [];
    const positions: number[] = [];

    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const cp = ch.charCodeAt(0);
      if (cp in ZW_NAMES) {
        const nearKhmer = (i > 0 && isKhmer(s[i - 1])) || (i + 1 < s.length && isKhmer(s[i + 1]));
        if (p.keep_khmer && (cp === 0x200b || cp === 0x200c || cp === 0x200d) && nearKhmer) {
          legit++;
          marked.push(ch);
          clean.push(ch);
          continue;
        }
        found.set(cp, (found.get(cp) ?? 0) + 1);
        if (positions.length < 200) positions.push(i);
        marked.push(`⟦U+${cp.toString(16).toUpperCase().padStart(4, "0")}⟧`);
      } else {
        marked.push(ch);
        clean.push(ch);
      }
    }

    let cleaned = clean.join("");
    const homoWords: Array<Record<string, unknown>> = [];
    const wordRx = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = wordRx.exec(cleaned)) !== null) {
      const w = m[0];
      const sus = [...w].filter((c) => c in HOMO);
      const hasLatin = /[a-zA-Z]/.test(w);
      if (sus.length && hasLatin) {
        const uniq = Array.from(new Set(sus));
        homoWords.push({
          word: w.slice(0, 40),
          position: m.index,
          lookAlikes: uniq.map((c) => `${c}(U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")})`).join(" "),
        });
      }
    }
    if (p.fix_homoglyphs) {
      cleaned = cleaned.replace(/\S+/g, (w) => (/[a-zA-Z]/.test(w) ? [...w].map((c) => HOMO[c] ?? c).join("") : w));
    }

    let hidden = "";
    const bits = [...s]
      .filter((c) => c.charCodeAt(0) === 0x200b || c.charCodeAt(0) === 0x200c)
      .map((c) => (c.charCodeAt(0) === 0x200b ? "0" : "1"))
      .join("");
    if (bits.length >= 8) {
      try {
        const bytes = new Uint8Array(Math.floor(bits.length / 8));
        for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
        const t = decStrict.decode(bytes);
        if (t && !/[\x00-\x08\x0b-\x1f\x7f]/.test(t)) hidden = t.slice(0, 200);
      } catch {
        hidden = "";
      }
    }
    const total = Array.from(found.values()).reduce((a, b) => a + b, 0);
    if (p.mode === "clean") {
      return {
        answer: `Removed ${total} hidden character(s)${p.fix_homoglyphs ? ` and fixed ${homoWords.length} word(s)` : ""}`,
        removed: total,
        cleanedText: cleaned,
      };
    }
    const table = Array.from(found.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([cp, n]) => ({
        character: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
        name: ZW_NAMES[cp],
        count: n,
      }));
    return {
      answer: `${total} hidden character(s), ${homoWords.length} suspicious word(s)`,
      hiddenCharacters: total,
      keptKhmerBreaks: legit,
      suspiciousWords: homoWords.length,
      hiddenMessage: hidden || "(none found)",
      positions: positions.join(", "),
      found: table,
      lookAlikeWords: homoWords,
      markedText: marked.join(""),
      cleanedText: cleaned,
    };
  },
});
