/* Small shared primitives of the HTTP tools: RFC 9110 token / field-value checks, HTTP dates, byte helpers and digests.
 * No dependency on other API core files, so every HTTP core file can import it. */

export type IssueLevel = "error" | "warn" | "info";
export interface Issue {
  level: IssueLevel;
  code: string;
  message: string;
}
export const issue = (level: IssueLevel, code: string, message: string): Issue => ({ level, code, message });

/** RFC 9110 5.6.2 token. */
export const TOKEN_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
export const isToken = (s: string): boolean => TOKEN_RE.test(s);

/** RFC 9110 5.5 field-value: visible chars, SP, HTAB and obs-text; no CR, LF, NUL or other controls. */
export function fieldValueProblem(v: string): string | null {
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    if (c === 0) return "contains a NUL byte";
    if (c === 10 || c === 13) return "contains a line break (header injection risk)";
    if ((c < 32 && c !== 9) || c === 127) return `contains the control character 0x${c.toString(16).padStart(2, "0")}`;
    if (c > 255)
      return "contains characters above U+00FF (not representable as a header byte; encode them, for example with percent-encoding or RFC 8187)";
  }
  return null;
}

/** Throws-free removal of anything that could split a header line (used by generators on untrusted values). */
export const stripCtl = (s: string): string => s.replace(/[\u0000-\u0008\u000a-\u001f\u007f]/g, "");

// ------------------------------------------------------------------ dates

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface HttpDate {
  ms: number;
  form: "imf-fixdate" | "rfc850" | "asctime";
}

function build(y: number, mon: string, d: number, h: number, mi: number, s: number): number | null {
  const m = MONTHS.findIndex((x) => x.toLowerCase() === mon.slice(0, 3).toLowerCase());
  if (m < 0 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 60) return null;
  const t = Date.UTC(y, m, d, h, mi, Math.min(s, 59));
  const back = new Date(t);
  return back.getUTCMonth() === m && back.getUTCDate() === d ? t : null;
}

/** Parses the three HTTP-date forms of RFC 9110 5.6.7. Returns null for anything else. */
export function parseHttpDate(raw: string): HttpDate | null {
  const s = raw.trim();
  let m =
    /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/.exec(
      s,
    );
  if (m) {
    const ms = build(+m[4], m[3], +m[2], +m[5], +m[6], +m[7]);
    return ms === null ? null : { ms, form: "imf-fixdate" };
  }
  m =
    /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{2}) (\d{2}):(\d{2}):(\d{2}) GMT$/.exec(
      s,
    );
  if (m) {
    const yy = +m[4];
    const ms = build(yy >= 70 ? 1900 + yy : 2000 + yy, m[3], +m[2], +m[5], +m[6], +m[7]);
    return ms === null ? null : { ms, form: "rfc850" };
  }
  m = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ([ \d]\d) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/.exec(s);
  if (m) {
    const ms = build(+m[7], m[2], +m[3].trim(), +m[4], +m[5], +m[6]);
    return ms === null ? null : { ms, form: "asctime" };
  }
  return null;
}

/** IMF-fixdate (the only form a sender may generate). */
export function formatHttpDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${DAYS[d.getUTCDay()]}, ${p(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${p(d.getUTCFullYear(), 4)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} GMT`;
}

/** Accepts an HTTP date, an ISO 8601 date or epoch seconds; returns ms or null. */
export function parseFlexibleDate(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const h = parseHttpDate(s);
  if (h) return h.ms;
  if (/^\d{9,11}$/.test(s)) return Number(s) * 1000;
  if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(s)) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(s)
      ? `${s}T00:00:00Z`
      : /(Z|[+-]\d{2}:?\d{2})$/.test(s)
        ? s.replace(" ", "T")
        : `${s.replace(" ", "T")}Z`;
    const t = Date.parse(iso);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

export { FULL_DAYS };

// ------------------------------------------------------------------ bytes

const enc = new TextEncoder();
export const utf8 = (s: string): Uint8Array => enc.encode(s);
export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

export function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const toBase64Url = (b: Uint8Array): string => toBase64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function fromBase64(s: string): Uint8Array | null {
  const clean = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) return null;
  try {
    const bin = atob(clean.padEnd(Math.ceil(clean.length / 4) * 4, "="));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function fromHex(s: string): Uint8Array | null {
  const clean = s.replace(/0x/gi, "").replace(/[\s,:-]+/g, "");
  if (!clean || clean.length % 2 || !/^[0-9a-fA-F]+$/.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function shaDigest(alg: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512", data: Uint8Array): Promise<Uint8Array> {
  const buf = new Uint8Array(data).buffer as ArrayBuffer;
  return new Uint8Array(await crypto.subtle.digest(alg, buf));
}

/** FNV-1a 32 bit (synchronous, non-cryptographic). */
export function fnv1a32(data: Uint8Array): string {
  let h = 0x811c9dc5;
  for (const b of data) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** FNV-1a 64 bit (synchronous, non-cryptographic). */
export function fnv1a64(data: Uint8Array): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const b of data) {
    h ^= BigInt(b);
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, "0");
}

/** MD5 (needed only for legacy HTTP Digest authentication and Content-MD5; not a security primitive). */
export function md5(data: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const len = data.length;
  const padded = new Uint8Array((((len + 8) >> 6) << 6) + 64);
  padded.set(data);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, (len << 3) >>> 0, true);
  dv.setUint32(padded.length - 4, Math.floor(len / 2 ** 29), true);
  let a0 = 0x67452301,
    b0 = 0xefcdab89,
    c0 = 0x98badcfe,
    d0 = 0x10325476;
  for (let off = 0; off < padded.length; off += 64) {
    const M = Array.from({ length: 16 }, (_, i) => dv.getUint32(off + i * 4, true));
    let A = a0,
      B = b0,
      C = c0,
      D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16);
  const odv = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => odv.setUint32(i * 4, v, true));
  return toHex(out);
}

/** Percent-encodes a string for use inside a cookie value or RFC 3986 component (UTF-8). */
export const pct = (s: string): string =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
