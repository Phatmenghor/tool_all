/* Minimal strict DER reader/writer, enough for SPKI, PKCS#8, RSA/EC key structures and X.509 certificate public keys. */
import { concat, type Bytes } from "./bytes";

export interface Der {
  tag: number;
  /** content bytes */
  body: Bytes;
  /** children when constructed (SEQUENCE/SET) or parsed on demand */
  kids?: Der[];
  /** full encoding */
  raw: Bytes;
}

const MAX_DEPTH = 12;
const MAX_NODES = 5000;

/** Reads one DER element at the start of `b`; throws on any malformation (indefinite length, overruns, non-minimal length). */
export function readDer(b: Uint8Array, depth = 0, counter = { n: 0 }): { node: Der; used: number } {
  if (depth > MAX_DEPTH || ++counter.n > MAX_NODES) throw new Error("DER structure too deep or large");
  if (b.length < 2) throw new Error("DER truncated");
  const tag = b[0];
  if ((tag & 0x1f) === 0x1f) throw new Error("multi-byte DER tags are not supported");
  let len = b[1];
  let off = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4) throw new Error("unsupported DER length");
    if (b.length < 2 + n) throw new Error("DER truncated");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[2 + i];
    if (len < 0x80 || (n > 1 && b[2] === 0)) throw new Error("non-minimal DER length");
    off = 2 + n;
  }
  if (off + len > b.length) throw new Error("DER length overruns the input");
  const body = b.slice(off, off + len) as Bytes;
  const node: Der = { tag, body, raw: b.slice(0, off + len) as Bytes };
  if (tag & 0x20) node.kids = readSeq(body, depth + 1, counter);
  return { node, used: off + len };
}
function readSeq(b: Uint8Array, depth: number, counter: { n: number }): Der[] {
  const out: Der[] = [];
  let o = 0;
  while (o < b.length) {
    const { node, used } = readDer(b.subarray(o), depth, counter);
    out.push(node);
    o += used;
  }
  return out;
}
/** Parses a single complete DER value (no trailing bytes). */
export function parseDer(b: Uint8Array): Der {
  const { node, used } = readDer(b);
  if (used !== b.length) throw new Error("trailing bytes after DER value");
  return node;
}

export function oidOf(n: Der): string {
  if (n.tag !== 0x06) throw new Error("expected OBJECT IDENTIFIER");
  const b = n.body;
  const parts: number[] = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join(".");
}

function lenBytes(n: number): number[] {
  if (n < 0x80) return [n];
  const out: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return [0x80 | out.length, ...out];
}
export const tlv = (tag: number, body: Uint8Array): Bytes => concat(Uint8Array.from([tag, ...lenBytes(body.length)]), body);
export const seq = (...kids: Uint8Array[]): Bytes => tlv(0x30, concat(...kids));
export const derInt = (v: number): Bytes => tlv(0x02, Uint8Array.from([v]));
export const octets = (b: Uint8Array): Bytes => tlv(0x04, b);
export const bitString = (b: Uint8Array): Bytes => tlv(0x03, concat(Uint8Array.from([0]), b));
export function derOid(oid: string): Bytes {
  const p = oid.split(".").map(Number);
  const out: number[] = [p[0] * 40 + p[1]];
  for (const v of p.slice(2)) {
    const chunk: number[] = [v & 0x7f];
    for (let x = Math.floor(v / 128); x > 0; x = Math.floor(x / 128)) chunk.unshift((x & 0x7f) | 0x80);
    out.push(...chunk);
  }
  return tlv(0x06, Uint8Array.from(out));
}

export const OID = {
  rsa: "1.2.840.113549.1.1.1",
  ec: "1.2.840.10045.2.1",
  p256: "1.2.840.10045.3.1.7",
  p384: "1.3.132.0.34",
  p521: "1.3.132.0.35",
  secp256k1: "1.3.132.0.10",
  ed25519: "1.3.101.112",
  ed448: "1.3.101.113",
  x25519: "1.3.101.110",
  x448: "1.3.101.111",
} as const;

/** PEM text to blocks (label + DER). Rejects anything malformed rather than guessing. */
export function pemBlocks(text: string): { label: string; der: Bytes }[] {
  const out: { label: string; der: Bytes }[] = [];
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;
  for (const m of text.matchAll(re)) {
    const b64 = m[2].replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) throw new Error("PEM body is not valid Base64");
    const bin = atob(b64);
    const der = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
    out.push({ label: m[1], der: der as Bytes });
  }
  return out;
}
export function toPem(label: string, der: Uint8Array): string {
  let bin = "";
  for (const x of der) bin += String.fromCharCode(x);
  const b64 = btoa(bin).replace(/(.{64})/g, "$1\n");
  return `-----BEGIN ${label}-----\n${b64.replace(/\n$/, "")}\n-----END ${label}-----\n`;
}

/** Extracts the SubjectPublicKeyInfo DER from an X.509 certificate DER. */
export function spkiFromCertificate(cert: Uint8Array): Bytes {
  const c = parseDer(cert);
  const tbs = c.kids?.[0];
  if (!tbs?.kids) throw new Error("not an X.509 certificate");
  let i = 0;
  if (tbs.kids[0].tag === 0xa0) i = 1; // explicit version
  const spki = tbs.kids[i + 5]; // serial, sigAlg, issuer, validity, subject, spki
  if (!spki || spki.tag !== 0x30) throw new Error("certificate has no SubjectPublicKeyInfo");
  return spki.raw;
}
