/**
 * Encrypted route state: any JSON-serialisable list state (search, filters, pageNo, pageSize, sort ...) is packed into ONE
 * URL-safe query parameter  ?q=<token>  so nothing readable (emails, searches, page numbers) shows up in the address bar.
 *
 * - Fully SYNCHRONOUS (pure TypeScript, no WebCrypto promises) so the state can be read during the first render:
 *   no hydration mismatch and no "fetch with defaults, then fetch again" flicker.
 * - Authenticated: random 8-byte nonce per encode, HMAC-SHA256 keystream (CTR style) and a 12-byte HMAC tag over nonce+ciphertext.
 *   A tampered, truncated or foreign token fails verification and decodes to null (callers then use the default view).
 * - Keys equal to their default (or empty) are removed before encrypting, so a default view has NO ?q= at all.
 *
 * This hides values from casual view and prevents hand-editing; it is NOT a security boundary (the key ships in the bundle).
 * Authorization is always enforced by the API.
 */

export const ROUTE_STATE_PARAM = "q";

const SECRET = process.env.NEXT_PUBLIC_ROUTE_STATE_SECRET || "shadowtools-route-state-v1-change-me";
const NONCE_LEN = 8;
const TAG_LEN = 12;

/* ───────────── SHA-256 / HMAC (synchronous) ───────────── */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be,
  0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa,
  0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85,
  0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f,
  0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256(data: Uint8Array): Uint8Array {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const len = data.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((len * 8) / 0x100000000));
  view.setUint32(padded.length - 4, (len * 8) >>> 0);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  h.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}

function hmac(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const block = 64;
  let k = key.length > block ? sha256(key) : key;
  if (k.length < block) {
    const p = new Uint8Array(block);
    p.set(k);
    k = p;
  }
  const ipad = new Uint8Array(block + msg.length);
  const opad = new Uint8Array(block + 32);
  for (let i = 0; i < block; i++) {
    ipad[i] = k[i] ^ 0x36;
    opad[i] = k[i] ^ 0x5c;
  }
  ipad.set(msg, block);
  opad.set(sha256(ipad), block);
  return sha256(opad);
}

/* ───────────── helpers ───────────── */
const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let keys: { enc: Uint8Array; mac: Uint8Array } | null = null;
function getKeys() {
  if (!keys) {
    const root = sha256(enc.encode(SECRET));
    keys = { enc: hmac(root, enc.encode("route-state/enc")), mac: hmac(root, enc.encode("route-state/mac")) };
  }
  return keys;
}

function randomNonce(): Uint8Array {
  const n = new Uint8Array(NONCE_LEN);
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) c.getRandomValues(n);
  else for (let i = 0; i < n.length; i++) n[i] = Math.floor(Math.random() * 256);
  return n;
}

/** XOR the data with an HMAC-SHA256 keystream (nonce + block counter). Same call encrypts and decrypts. */
function applyKeystream(data: Uint8Array, nonce: Uint8Array): Uint8Array {
  const { enc: k } = getKeys();
  const out = new Uint8Array(data.length);
  for (let block = 0, pos = 0; pos < data.length; block++) {
    const counter = new Uint8Array(4);
    new DataView(counter.buffer).setUint32(0, block);
    const stream = hmac(k, concat(nonce, counter));
    for (let i = 0; i < stream.length && pos < data.length; i++, pos++) out[pos] = data[pos] ^ stream[i];
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

/* ───────────── public API ───────────── */
export type RouteState = object;

const isEmpty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** Drops empty values and values equal to their default, so default views serialise to {}. */
export function stripDefaults<S extends RouteState>(state: S, defaults: Partial<S> = {}): Partial<S> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(state)) {
    if (isEmpty(v)) continue;
    const d = (defaults as Record<string, unknown>)[k];
    if (d !== undefined && JSON.stringify(d) === JSON.stringify(v)) continue;
    out[k] = v;
  }
  return out as Partial<S>;
}

/** Stable string of the non-default state (sorted keys). Used to tell "same view" from "different view". */
export function stateKey<S extends RouteState>(state: S, defaults: Partial<S> = {}): string {
  const s = stripDefaults(state, defaults) as Record<string, unknown>;
  return JSON.stringify(
    Object.keys(s)
      .sort()
      .map((k) => [k, s[k]]),
  );
}

/** Encrypts the state (minus defaults) into a URL-safe token. Returns "" when nothing differs from the defaults. */
export function encodeRouteState<S extends RouteState>(state: S, defaults: Partial<S> = {}): string {
  const s = stripDefaults(state, defaults);
  if (Object.keys(s).length === 0) return "";
  const nonce = randomNonce();
  const cipher = applyKeystream(enc.encode(JSON.stringify(s)), nonce);
  const tag = hmac(getKeys().mac, concat(nonce, cipher)).slice(0, TAG_LEN);
  return toBase64Url(concat(nonce, tag, cipher));
}

/** Decrypts a token. Returns null for anything empty, malformed, tampered or not produced by encodeRouteState. */
export function decodeRouteState<S extends RouteState = RouteState>(token: string | null | undefined): Partial<S> | null {
  if (!token || token.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const raw = fromBase64Url(token);
    if (raw.length <= NONCE_LEN + TAG_LEN) return null;
    const nonce = raw.slice(0, NONCE_LEN);
    const tag = raw.slice(NONCE_LEN, NONCE_LEN + TAG_LEN);
    const cipher = raw.slice(NONCE_LEN + TAG_LEN);
    const expected = hmac(getKeys().mac, concat(nonce, cipher)).slice(0, TAG_LEN);
    if (!constantTimeEqual(tag, expected)) return null;
    const parsed = JSON.parse(dec.decode(applyKeystream(cipher, nonce)));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Partial<S>) : null;
  } catch {
    return null;
  }
}
