/* Minimal DER reader/writer and PEM helpers (enough for PKCS#8, SPKI, SEC1 and signatures). */
import { concat, fromBase64, toBase64, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";

export interface Tlv {
  tag: number;
  value: Bytes;
  /** Whole encoding. */
  raw: Bytes;
}

export function readTlv(b: Uint8Array, off = 0): { tlv: Tlv; next: number } {
  if (off + 2 > b.length) fail("badFormat", { what: "DER", reason: "truncated" });
  const tag = b[off];
  let len = b[off + 1];
  let p = off + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || p + n > b.length) fail("badFormat", { what: "DER", reason: "bad length" });
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[p++];
  }
  if (p + len > b.length) fail("badFormat", { what: "DER", reason: "truncated" });
  return { tlv: { tag, value: b.slice(p, p + len) as Bytes, raw: b.slice(off, p + len) as Bytes }, next: p + len };
}

export function children(t: Tlv): Tlv[] {
  const out: Tlv[] = [];
  for (let o = 0; o < t.value.length;) {
    const r = readTlv(t.value, o);
    out.push(r.tlv);
    o = r.next;
  }
  return out;
}

export const parseDer = (b: Uint8Array): Tlv => readTlv(b).tlv;

const lenBytes = (n: number): number[] =>
  n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255];
export const tlv = (tag: number, ...parts: Uint8Array[]): Bytes => {
  const body = concat(...parts);
  return concat(Uint8Array.from([tag, ...lenBytes(body.length)]), body);
};
export const seq = (...p: Uint8Array[]) => tlv(0x30, ...p);
export const oct = (p: Uint8Array) => tlv(0x04, p);
export const bitStr = (p: Uint8Array) => tlv(0x03, Uint8Array.of(0), p);
export const intDer = (v: number | Uint8Array): Bytes => {
  let b = typeof v === "number" ? Uint8Array.of(v) : v;
  let start = 0;
  while (start < b.length - 1 && b[start] === 0 && !(b[start + 1] & 0x80)) start++;
  b = b.subarray(start);
  return tlv(0x02, b[0] & 0x80 ? concat(Uint8Array.of(0), b) : b);
};
export const ctx = (n: number, ...p: Uint8Array[]) => tlv(0xa0 | n, ...p);

export function oid(dotted: string): Bytes {
  const p = dotted.split(".").map(Number);
  const out = [p[0] * 40 + p[1]];
  for (const v of p.slice(2)) {
    const chunk = [v & 0x7f];
    for (let x = v >> 7; x > 0; x >>= 7) chunk.unshift((x & 0x7f) | 0x80);
    out.push(...chunk);
  }
  return tlv(0x06, Uint8Array.from(out));
}

export function oidString(v: Uint8Array): string {
  const out = [Math.floor(v[0] / 40), v[0] % 40];
  let acc = 0;
  for (const x of v.subarray(1)) {
    acc = acc * 128 + (x & 0x7f);
    if (!(x & 0x80)) {
      out.push(acc);
      acc = 0;
    }
  }
  return out.join(".");
}

export function toPem(label: string, der: Uint8Array): string {
  const b64 = toBase64(der);
  return `-----BEGIN ${label}-----\n${(b64.match(/.{1,64}/g) ?? []).join("\n")}\n-----END ${label}-----\n`;
}

export interface PemBlock {
  label: string;
  der: Bytes;
  headers: Record<string, string>;
}

/** All PEM blocks found in the text (labels like "PRIVATE KEY" or "RSA PRIVATE KEY"). */
export function fromPemAll(text: string): PemBlock[] {
  const out: PemBlock[] = [];
  for (const m of text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g)) {
    const headers: Record<string, string> = {};
    const body: string[] = [];
    for (const l of m[2].split(/\r?\n/)) {
      const h = /^([A-Za-z-]+):\s*(.*)$/.exec(l.trim());
      if (h) headers[h[1]] = h[2];
      else if (l.trim()) body.push(l.trim());
    }
    out.push({ label: m[1], der: fromBase64(body.join(""), "PEM"), headers });
  }
  return out;
}

export function fromPem(text: string, what = "PEM"): PemBlock {
  const all = fromPemAll(text);
  if (!all.length) fail("badPem", { what });
  return all[0];
}

/** ECDSA signature DER <-> raw r||s. */
export function ecdsaDerToRaw(der: Uint8Array, size: number): Bytes {
  const [r, s] = children(parseDer(der));
  const fit = (v: Uint8Array) => {
    const t = v[0] === 0 ? v.subarray(1) : v;
    const o = new Uint8Array(size);
    o.set(t, size - t.length);
    return o;
  };
  return concat(fit(r.value), fit(s.value));
}
export function ecdsaRawToDer(raw: Uint8Array): Bytes {
  const h = raw.length / 2;
  return seq(intDer(raw.slice(0, h)), intDer(raw.slice(h)));
}
