/* Signature generation and verification over RSA (PKCS#1 v1.5 / PSS via node-forge), ECDSA, EdDSA (noble-curves) and educational DSA. Keys come as PEM or JWK; DSA keys as a small JSON object. */
import { digest } from "./hash";
import { dsaSign, dsaVerify, ffKeyPair } from "./asym";
import { ecdsaDerToRaw, ecdsaRawToDer, fromPemAll, oidString, parseDer, children } from "./der";
import { CURVES, generate, importKey, privatePem, publicPem, type RawKey } from "./keys";
import { generateRsa, rsaSign, rsaVerify, RSA_HASHES, type RsaHash } from "./rsa";
import { bigToBytes, bytesToBig, fromHex, toHex, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";

export type SigAlg = "rsa-pkcs1" | "rsa-pss" | "ecdsa" | "ed25519" | "ed448" | "dsa";
export const SIG_ALGS: readonly SigAlg[] = ["rsa-pkcs1", "rsa-pss", "ecdsa", "ed25519", "ed448", "dsa"];
export const SIG_HASHES = ["sha256", "sha384", "sha512", "sha1"] as const;

const RSA_OID = "1.2.840.113549.1.1.1";

/** True when the PEM holds an RSA key (PKCS#1, PKCS#8, SPKI, encrypted or certificate). */
export function isRsaPem(text: string): boolean {
  const b = fromPemAll(text)[0];
  if (!b) return false;
  if (/^RSA |ENCRYPTED|CERTIFICATE/.test(b.label)) return true;
  try {
    const parts = children(parseDer(b.der));
    const alg = b.label === "PUBLIC KEY" ? parts[0] : parts[1];
    return oidString(children(alg)[0].value) === RSA_OID;
  } catch {
    return false;
  }
}

const dsaKey = (text: string): { bits: 1536 | 2048 | 3072; x?: bigint; y?: bigint } => {
  try {
    const j = JSON.parse(text);
    return { bits: j.bits, x: j.x ? BigInt("0x" + j.x) : undefined, y: j.y ? BigInt("0x" + j.y) : undefined };
  } catch {
    return fail("badKey", { reason: "DSA key must be JSON {bits, x} or {bits, y}" });
  }
};

const defaultEcHash = (curve: string) => (curve === "p384" ? "sha384" : curve === "p521" ? "sha512" : "sha256");

export interface SignOut {
  signature: Bytes;
  /** Public key to verify with (PEM or DSA JSON). */
  publicKey: string;
  /** Present when no private key was given and an ephemeral pair was generated. */
  generatedPrivateKey?: string;
  format: string;
}

export async function signData(
  alg: SigAlg,
  keyText: string,
  pass: string,
  data: Uint8Array,
  hash: string,
  fmt: "der" | "raw",
  salt?: number,
): Promise<SignOut> {
  let key = keyText.trim();
  let generated: string | undefined;
  if (alg === "rsa-pkcs1" || alg === "rsa-pss") {
    if (!RSA_HASHES.includes(hash as RsaHash)) fail("badChoice", { field: "hash", choices: RSA_HASHES.join(", ") });
    if (!key) {
      const pair = await generateRsa(2048);
      key = pair.privatePkcs8;
      generated = key;
    }
    const { rsaPublicPems } = await import("./rsa");
    const sig = await rsaSign(key, pass, data, alg === "rsa-pkcs1" ? "pkcs1" : "pss", hash as RsaHash, salt);
    return {
      signature: sig,
      publicKey: (await rsaPublicPems(key, pass)).spki,
      generatedPrivateKey: generated,
      format: alg === "rsa-pss" ? "RSASSA-PSS" : "RSASSA-PKCS1-v1_5",
    };
  }
  if (alg === "dsa") {
    let k = key
      ? dsaKey(key)
      : (() => {
          const p = ffKeyPair(2048);
          return { bits: 2048 as const, x: p.x, y: p.y };
        })();
    if (!key) generated = JSON.stringify({ bits: 2048, x: k.x!.toString(16) });
    if (!k.x) fail("badKey", { reason: "private value x missing" });
    const bits = k.bits;
    const d = await digest(hash, data);
    const { r, s } = await dsaSign(bits, k.x, d);
    const pub = k.y ?? (await import("./asym")).modPow(4n, k.x, (await import("./asym")).modpPrime(bits));
    k = { ...k, y: pub };
    const q = bits / 8;
    return {
      signature: new Uint8Array([...bigToBytes(r, q), ...bigToBytes(s, q)]) as Bytes,
      publicKey: JSON.stringify({ bits, y: pub.toString(16) }),
      generatedPrivateKey: generated,
      format: "DSA (educational group, r||s)",
    };
  }
  const want = alg === "ecdsa" ? null : alg;
  let rk: RawKey;
  if (!key) {
    rk = generate(want ?? "p256");
    generated = privatePem(rk);
  } else rk = importKey(key);
  if (!rk.priv) fail("badKey", { reason: "a private key is required to sign" });
  const c = rk.curve;
  if (alg === "ecdsa" ? c.family !== "ec" : c.id !== alg) fail("badKey", { reason: `key curve ${c.label} does not match ${alg}` });
  if (alg === "ecdsa") {
    const d = await digest(hash === "auto" ? defaultEcHash(c.id) : hash, data);
    const sig = new Uint8Array(c.impl.sign(d, rk.priv, { prehash: false, format: fmt === "der" ? "der" : "compact" })) as Bytes;
    return { signature: sig, publicKey: publicPem(rk), generatedPrivateKey: generated, format: fmt === "der" ? "ASN.1 DER" : "raw r||s" };
  }
  return {
    signature: new Uint8Array(c.impl.sign(data, rk.priv)) as Bytes,
    publicKey: publicPem(rk),
    generatedPrivateKey: generated,
    format: "EdDSA (RFC 8032)",
  };
}

export async function verifyData(
  alg: SigAlg,
  keyText: string,
  data: Uint8Array,
  sig: Uint8Array,
  hash: string,
  fmt: "der" | "raw",
  salt?: number,
): Promise<boolean> {
  const key = keyText.trim();
  if (!key) fail("fieldRequired", { field: "publicKey" });
  try {
    if (alg === "rsa-pkcs1" || alg === "rsa-pss")
      return await rsaVerify(key, data, sig, alg === "rsa-pkcs1" ? "pkcs1" : "pss", hash as RsaHash, salt);
    if (alg === "dsa") {
      const k = dsaKey(key);
      if (!k.y || sig.length % 2) return false;
      const h = sig.length / 2;
      return dsaVerify(k.bits, k.y, await digest(hash, data), bytesToBig(sig.slice(0, h)), bytesToBig(sig.slice(h)));
    }
    const rk = importKey(key);
    const c = rk.curve;
    if (alg === "ecdsa") {
      if (c.family !== "ec") return false;
      const d = await digest(hash === "auto" ? defaultEcHash(c.id) : hash, data);
      return c.impl.verify(fmt === "der" ? new Uint8Array(ecdsaDerToRaw(sig, c.size)) : sig, d, rk.pub, {
        prehash: false,
        format: "compact",
        // OpenSSL, Java and HSMs emit either S half; noble rejects high-S unless told otherwise.
        lowS: false,
      });
    }
    return c.id === alg && c.impl.verify(sig, data, rk.pub);
  } catch {
    return false;
  }
}

export const derToRaw = ecdsaDerToRaw;
export const rawToDer = ecdsaRawToDer;
export { CURVES, fromHex, toHex };
