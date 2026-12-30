/* Finite-field Diffie-Hellman, ElGamal and DSA over RFC 3526 MODP groups (BigInt), ECIES-style and hybrid envelopes. The MODP primes are derived from pi at first use, so no hand-typed constants exist. */
import { gcm } from "@noble/ciphers/aes.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bigToBytes, bytesToBig, concat, ctEqual, randomBytes, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { CURVES, generate, type CurveId } from "./keys";

/** pi * 2^bits (floor) by Machin's formula in fixed point. */
function piScaled(bits: number): bigint {
  const guard = 64;
  const one = 1n << BigInt(bits + guard);
  const arctanInv = (x: bigint) => {
    let term = one / x;
    let sum = term;
    const x2 = x * x;
    for (let n = 1n; term > 0n; n++) {
      term /= x2;
      const t = term / (2n * n + 1n);
      sum += n % 2n ? -t : t;
    }
    return sum;
  };
  return (16n * arctanInv(5n) - 4n * arctanInv(239n)) >> BigInt(guard);
}

const MODP: Record<number, { shift: number; add: bigint }> = {
  1536: { shift: 1406, add: 741804n },
  2048: { shift: 1918, add: 124476n },
  3072: { shift: 2942, add: 1690314n },
};
const cache = new Map<number, bigint>();

/** The RFC 3526 safe prime of 1536, 2048 or 3072 bits. */
export function modpPrime(bits: 1536 | 2048 | 3072): bigint {
  let p = cache.get(bits);
  if (!p) {
    const { shift, add } = MODP[bits];
    const B = BigInt(bits);
    p = (1n << B) - (1n << (B - 64n)) - 1n + (1n << 64n) * ((piScaled(shift) >> 0n) + add);
    cache.set(bits, p);
  }
  return p;
}

export function modPow(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}
const modInv = (a: bigint, m: bigint): bigint => modPow(a, m - 2n, m);

const randBelow = (max: bigint): bigint => {
  const len = Math.ceil(max.toString(16).length / 2) + 8;
  return (bytesToBig(randomBytes(len)) % (max - 2n)) + 2n;
};

export interface FfKeyPair {
  bits: number;
  p: bigint;
  g: bigint;
  x: bigint;
  y: bigint;
}

export function ffKeyPair(bits: 1536 | 2048 | 3072, g = 2n): FfKeyPair {
  const p = modpPrime(bits);
  const x = randBelow((p - 1n) / 2n);
  return { bits, p, g, x, y: modPow(g, x, p) };
}

/** Diffie-Hellman shared secret; rejects degenerate public values. */
export function dhShared(bits: 1536 | 2048 | 3072, x: bigint, peerPublic: bigint): bigint {
  const p = modpPrime(bits);
  if (peerPublic <= 1n || peerPublic >= p - 1n) fail("weakParam", { what: "peer public value", reason: "must be in 2..p-2" });
  if (modPow(peerPublic, (p - 1n) / 2n, p) !== 1n)
    fail("weakParam", { what: "peer public value", reason: "not in the prime-order subgroup" });
  return modPow(peerPublic, x, p);
}

/** Textbook ElGamal over the quadratic-residue subgroup (educational, malleable). Message is encoded as a residue by squaring-free embedding m' = m (must be < q). */
export function elgamalEncrypt(bits: 1536 | 2048 | 3072, y: bigint, msg: Uint8Array): { c1: bigint; c2: bigint } {
  const p = modpPrime(bits);
  const q = (p - 1n) / 2n;
  const m = bytesToBig(concat(Uint8Array.of(1), msg));
  if (m >= q) fail("tooLarge", { limit: `${Math.floor((bits - 16) / 8)} bytes` });
  const k = randBelow(q);
  const g = 4n; // generator of the order-q subgroup
  return { c1: modPow(g, k, p), c2: (m * modPow(y, k, p)) % p };
}
export function elgamalDecrypt(bits: 1536 | 2048 | 3072, x: bigint, c1: bigint, c2: bigint): Bytes {
  const p = modpPrime(bits);
  const s = modPow(c1, x, p);
  const m = (c2 * modInv(s, p)) % p;
  const b = bigToBytes(m);
  if (b[0] !== 1) fail("authFailed");
  return b.slice(1) as Bytes;
}
export const elgamalKeyPair = (bits: 1536 | 2048 | 3072) => {
  const p = modpPrime(bits);
  const q = (p - 1n) / 2n;
  const x = randBelow(q);
  return { bits, p, x, y: modPow(4n, x, p) };
};

/** DSA math over the MODP safe-prime group with q = (p-1)/2, g = 4 (educational, not FIPS 186 parameters). */
export async function dsaSign(bits: 1536 | 2048 | 3072, x: bigint, digest: Uint8Array): Promise<{ r: bigint; s: bigint }> {
  const p = modpPrime(bits);
  const q = (p - 1n) / 2n;
  const z = bytesToBig(digest) % q;
  for (;;) {
    const k = randBelow(q);
    const r = modPow(4n, k, p) % q;
    if (r === 0n) continue;
    const s = (modInv(k, q) * (z + x * r)) % q;
    if (s !== 0n) return { r, s };
  }
}
export function dsaVerify(bits: 1536 | 2048 | 3072, y: bigint, digest: Uint8Array, r: bigint, s: bigint): boolean {
  const p = modpPrime(bits);
  const q = (p - 1n) / 2n;
  if (r <= 0n || r >= q || s <= 0n || s >= q) return false;
  const z = bytesToBig(digest) % q;
  const w = modInv(s, q);
  const u1 = (z * w) % q;
  const u2 = (r * w) % q;
  return ((modPow(4n, u1, p) * modPow(y, u2, p)) % p) % q === r;
}

/** ECIES-style envelope: ephemeral ECDH (X25519 or P-256) + HKDF-SHA-256 + AES-256-GCM. Layout: ephemeralPublic || nonce(12) || ciphertext || tag. */
export function eciesEncrypt(curve: "x25519" | "p256", recipientPub: Uint8Array, data: Uint8Array, info = new Uint8Array()): Bytes {
  const c = CURVES[curve as CurveId];
  const eph = generate(curve);
  const shared = new Uint8Array(c.impl.getSharedSecret(eph.priv!, recipientPub, ...(curve === "p256" ? [true] : [])));
  const key = hkdf(sha256, shared, eph.pub, info, 32);
  const nonce = randomBytes(12);
  return concat(eph.pub, nonce, gcm(key, nonce).encrypt(data));
}
export function eciesDecrypt(curve: "x25519" | "p256", priv: Uint8Array, blob: Uint8Array, info = new Uint8Array()): Bytes {
  const c = CURVES[curve as CurveId];
  const pl = curve === "x25519" ? 32 : 65;
  if (blob.length < pl + 12 + 16) fail("badFormat", { what: "ECIES envelope", reason: "too short" });
  const eph = blob.subarray(0, pl);
  const key = hkdf(sha256, new Uint8Array(c.impl.getSharedSecret(priv, eph, ...(curve === "p256" ? [true] : []))), eph, info, 32);
  try {
    return new Uint8Array(gcm(key, blob.subarray(pl, pl + 12)).decrypt(blob.subarray(pl + 12))) as Bytes;
  } catch {
    return fail("authFailed");
  }
}

export { ctEqual };
