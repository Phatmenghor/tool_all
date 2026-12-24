/* Signing and verification for HS/RS/PS/ES/ES256K/EdDSA, with secure defaults: no `none`, algorithm chosen by the caller, key type checked against it. */
import { ed25519 } from "@noble/curves/ed25519.js";
import { ed448 } from "@noble/curves/ed448.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { b64uDecode, ctEqual, utf8, type Bytes } from "./bytes";
import { ERR, fail, failErr, reasonOf } from "./errors";
import { describeJwk, type Jwk } from "./keys";

export type Family = "HS" | "RS" | "PS" | "ES" | "ES256K" | "EdDSA";
export interface AlgInfo {
  alg: string;
  family: Family;
  hash: "SHA-256" | "SHA-384" | "SHA-512" | null;
  kty: "oct" | "RSA" | "EC" | "OKP";
  crv?: string;
  /** signature size in bytes for fixed-size algorithms */
  sigBytes?: number;
  /** RFC reference */
  rfc: string;
}

const hs = (n: 256 | 384 | 512): AlgInfo => ({
  alg: `HS${n}`,
  family: "HS",
  hash: `SHA-${n}`,
  kty: "oct",
  sigBytes: n / 8,
  rfc: "RFC 7518 3.2",
});
const rs = (n: 256 | 384 | 512): AlgInfo => ({ alg: `RS${n}`, family: "RS", hash: `SHA-${n}`, kty: "RSA", rfc: "RFC 7518 3.3" });
const ps = (n: 256 | 384 | 512): AlgInfo => ({ alg: `PS${n}`, family: "PS", hash: `SHA-${n}`, kty: "RSA", rfc: "RFC 7518 3.5" });
const es = (n: 256 | 384 | 512, crv: string, size: number): AlgInfo => ({
  alg: `ES${n}`,
  family: "ES",
  hash: `SHA-${n}`,
  kty: "EC",
  crv,
  sigBytes: size * 2,
  rfc: "RFC 7518 3.4",
});

export const ALG_TABLE: Record<string, AlgInfo> = Object.fromEntries(
  [
    hs(256),
    hs(384),
    hs(512),
    rs(256),
    rs(384),
    rs(512),
    ps(256),
    ps(384),
    ps(512),
    es(256, "P-256", 32),
    es(384, "P-384", 48),
    es(512, "P-521", 66),
    { alg: "ES256K", family: "ES256K", hash: "SHA-256", kty: "EC", crv: "secp256k1", sigBytes: 64, rfc: "RFC 8812" },
    { alg: "EdDSA", family: "EdDSA", hash: null, kty: "OKP", crv: "Ed25519", rfc: "RFC 8037" },
  ].map((a) => [a.alg, a as AlgInfo]),
);
export const SIGNING_ALGS = Object.keys(ALG_TABLE);
export const algInfo = (alg: string): AlgInfo => ALG_TABLE[alg] ?? failErr("badAlg", { alg: JSON.stringify(alg).slice(0, 40) });
export const isKnownAlg = (alg: unknown): alg is string => typeof alg === "string" && Object.prototype.hasOwnProperty.call(ALG_TABLE, alg);

const HASH_BYTES = { "SHA-256": 32, "SHA-384": 48, "SHA-512": 64 } as const;

/** Does the key fit the algorithm? Returns a problem text or null. */
export function keyProblem(alg: string, jwk: Jwk, purpose: "sign" | "verify"): string | null {
  const a = algInfo(alg);
  if (jwk.kty !== a.kty) return `${alg} needs a ${a.kty} key but the key is ${jwk.kty}`;
  if (a.family === "EdDSA" && jwk.crv !== "Ed25519" && jwk.crv !== "Ed448")
    return `EdDSA needs an Ed25519 or Ed448 key (got ${String(jwk.crv)})`;
  if (a.crv && a.family !== "EdDSA" && jwk.crv !== a.crv) return `${alg} needs curve ${a.crv} (got ${String(jwk.crv)})`;
  if (purpose === "sign" && a.kty !== "oct" && typeof jwk.d !== "string")
    return "signing needs a private key (the key has no private part)";
  if (a.kty === "RSA" && describeJwk(jwk).bits! < 2048) return "RSA keys shorter than 2048 bits are refused (RFC 7518 3.3)";
  return null;
}

function cleanJwk(j: Jwk, purpose: "sign" | "verify"): JsonWebKey {
  const c: Record<string, unknown> = { ...j };
  for (const m of ["alg", "use", "key_ops", "kid", "x5c", "x5t", "x5t#S256", "x5u", "ext"]) delete c[m];
  if (purpose === "verify") for (const m of ["d", "p", "q", "dp", "dq", "qi", "oth"]) delete c[m];
  c.ext = true;
  return c as JsonWebKey;
}

async function subtleKey(alg: string, jwk: Jwk, purpose: "sign" | "verify"): Promise<CryptoKey> {
  const a = algInfo(alg);
  const usage: KeyUsage[] = [purpose];
  try {
    if (a.family === "HS")
      return await crypto.subtle.importKey("raw", b64uDecode(String(jwk.k), "k"), { name: "HMAC", hash: a.hash! }, false, usage);
    const k = cleanJwk(jwk, purpose);
    if (a.family === "RS") return await crypto.subtle.importKey("jwk", k, { name: "RSASSA-PKCS1-v1_5", hash: a.hash! }, false, usage);
    if (a.family === "PS") return await crypto.subtle.importKey("jwk", k, { name: "RSA-PSS", hash: a.hash! }, false, usage);
    return await crypto.subtle.importKey("jwk", k, { name: "ECDSA", namedCurve: a.crv! }, false, usage);
  } catch (e) {
    return failErr("badKey", { reason: reasonOf(e) });
  }
}

/** Signs `input` bytes. Throws on a key that does not fit `alg`. */
export async function signBytes(alg: string, jwk: Jwk, input: Bytes): Promise<Bytes> {
  const a = algInfo(alg);
  const p = keyProblem(alg, jwk, "sign");
  if (p) failErr("badKey", { reason: p });
  try {
    if (a.family === "ES256K") return secp256k1.sign(input, b64uDecode(String(jwk.d), "d")) as Bytes;
    if (a.family === "EdDSA") {
      const d = b64uDecode(String(jwk.d), "d");
      return (jwk.crv === "Ed448" ? ed448.sign(input, d) : ed25519.sign(input, d)) as Bytes;
    }
    const key = await subtleKey(alg, jwk, "sign");
    const params =
      a.family === "HS"
        ? "HMAC"
        : a.family === "RS"
          ? "RSASSA-PKCS1-v1_5"
          : a.family === "PS"
            ? { name: "RSA-PSS", saltLength: HASH_BYTES[a.hash!] }
            : { name: "ECDSA", hash: a.hash! };
    return new Uint8Array(await crypto.subtle.sign(params, key, input)) as Bytes;
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return fail("CRYPTO_FAILED", ERR.cryptoFailed, { reason: reasonOf(e) });
  }
}

export interface VerifyResult {
  valid: boolean;
  /** why a false result happened, in plain English (never includes key material) */
  reason?: string;
}

/** Verifies a signature. A malformed signature is `valid: false`, never an exception; a key that does not fit the algorithm throws. */
export async function verifyBytes(alg: string, jwk: Jwk, input: Bytes, sig: Bytes): Promise<VerifyResult> {
  const a = algInfo(alg);
  const p = keyProblem(alg, jwk, "verify");
  if (p) failErr("badKey", { reason: p });
  try {
    if (a.family === "HS") {
      const key = await subtleKey(alg, jwk, "sign");
      const want = new Uint8Array(await crypto.subtle.sign("HMAC", key, input));
      return ctEqual(want, sig) ? { valid: true } : { valid: false, reason: "the HMAC does not match" };
    }
    if (a.sigBytes && sig.length !== a.sigBytes)
      return { valid: false, reason: `the signature must be ${a.sigBytes} bytes for ${alg} but is ${sig.length}` };
    if (a.family === "ES256K") {
      const pub = new Uint8Array([4, ...b64uDecode(String(jwk.x), "x"), ...b64uDecode(String(jwk.y), "y")]);
      return secp256k1.verify(sig, input, pub, { lowS: false })
        ? { valid: true }
        : { valid: false, reason: "the signature does not match" };
    }
    if (a.family === "EdDSA") {
      const x = b64uDecode(String(jwk.x), "x");
      const ok = jwk.crv === "Ed448" ? ed448.verify(sig, input, x) : ed25519.verify(sig, input, x);
      return ok ? { valid: true } : { valid: false, reason: "the signature does not match" };
    }
    const key = await subtleKey(alg, jwk, "verify");
    const params =
      a.family === "RS"
        ? "RSASSA-PKCS1-v1_5"
        : a.family === "PS"
          ? { name: "RSA-PSS", saltLength: HASH_BYTES[a.hash!] }
          : { name: "ECDSA", hash: a.hash! };
    const ok = await crypto.subtle.verify(params, key, sig, input);
    return ok ? { valid: true } : { valid: false, reason: "the signature does not match" };
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return { valid: false, reason: "the signature could not be checked: " + reasonOf(e) };
  }
}

/** Signing-input bytes of a compact JWS: ASCII(b64u(header) "." b64u(payload)). */
export const signingInput = (h: string, p: string): Bytes => utf8(`${h}.${p}`);
