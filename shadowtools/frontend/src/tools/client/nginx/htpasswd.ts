/* Client-side htpasswd entries: apr1 (Apache MD5), bcrypt ($2y$) and {SHA}. Passwords never leave the browser. */
import { md5, sha1 } from "@noble/hashes/legacy.js";

const ITOA64 = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const enc = new TextEncoder();

const concat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

function to64(v: number, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    s += ITOA64[v & 0x3f];
    v >>>= 6;
  }
  return s;
}

/** Random salt of 8 characters from the crypt alphabet. */
export function randomSalt(len = 8): string {
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => ITOA64[x & 0x3f]).join("");
}

/** Apache MD5-crypt (apr1), identical to `htpasswd -m` and `openssl passwd -apr1`. */
export function apr1(password: string, salt = randomSalt()): string {
  const pw = enc.encode(password);
  const sl = enc.encode(salt.slice(0, 8));
  const magic = enc.encode("$apr1$");
  let fin = md5(concat(pw, sl, pw));
  let ctx = concat(pw, magic, sl);
  for (let pl = pw.length; pl > 0; pl -= 16) ctx = concat(ctx, fin.subarray(0, Math.min(16, pl)));
  for (let i = pw.length; i; i >>= 1) ctx = concat(ctx, i & 1 ? new Uint8Array([0]) : pw.subarray(0, 1));
  fin = md5(ctx);
  for (let i = 0; i < 1000; i++) {
    let c = i & 1 ? pw : fin;
    if (i % 3) c = concat(c, sl);
    if (i % 7) c = concat(c, pw);
    c = concat(c, i & 1 ? fin : pw);
    fin = md5(c);
  }
  const f = (i: number) => fin[i];
  const out =
    to64((f(0) << 16) | (f(6) << 8) | f(12), 4) +
    to64((f(1) << 16) | (f(7) << 8) | f(13), 4) +
    to64((f(2) << 16) | (f(8) << 8) | f(14), 4) +
    to64((f(3) << 16) | (f(9) << 8) | f(15), 4) +
    to64((f(4) << 16) | (f(10) << 8) | f(5), 4) +
    to64(f(11), 2);
  return `$apr1$${salt.slice(0, 8)}$${out}`;
}

/** `{SHA}` entry (unsalted SHA-1, legacy: prefer bcrypt or apr1). */
export function shaHash(password: string): string {
  const d = sha1(enc.encode(password));
  let s = "";
  for (const b of d) s += String.fromCharCode(b);
  return `{SHA}${btoa(s)}`;
}

export type HtpasswdAlgo = "bcrypt" | "apr1" | "sha1";

/** One `user:hash` line. bcrypt is loaded on demand. */
export async function htpasswdLine(user: string, password: string, algo: HtpasswdAlgo, cost = 10): Promise<string> {
  if (algo === "apr1") return `${user}:${apr1(password)}`;
  if (algo === "sha1") return `${user}:${shaHash(password)}`;
  const bcrypt = await import("bcryptjs");
  const hash = bcrypt.hashSync(password, cost).replace(/^\$2[aby]\$/, "$2y$");
  return `${user}:${hash}`;
}
