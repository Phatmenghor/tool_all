/* RSA via node-forge (key parsing, OAEP, PKCS#1 v1.5, PSS) and WebCrypto (key generation). */
import { fromBase64, toBase64, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { fromPem } from "./der";

export const RSA_HASHES = ["sha1", "sha256", "sha384", "sha512"] as const;
export type RsaHash = (typeof RSA_HASHES)[number];

type Forge = typeof import("node-forge");
const forgeLib = async (): Promise<Forge> => (await import("node-forge")).default as unknown as Forge;
const bin = (b: Uint8Array) => Array.from(b, (x) => String.fromCharCode(x)).join("");
const unbin = (s: string): Bytes => Uint8Array.from(s, (c) => c.charCodeAt(0)) as Bytes;

const subtle = (): SubtleCrypto => {
  if (!globalThis.crypto?.subtle) fail("engineMissing", { what: "WebCrypto" });
  return globalThis.crypto.subtle;
};

export interface RsaPair {
  privatePkcs8: string;
  privatePkcs1: string;
  publicSpki: string;
  publicPkcs1: string;
  bits: number;
}

export async function generateRsa(bits: number, exponent = 65537): Promise<RsaPair> {
  if (![2048, 3072, 4096].includes(bits)) fail("weakParam", { what: `${bits}-bit RSA`, reason: "use 2048, 3072 or 4096 bits" });
  const pair = await subtle().generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: bits,
      publicExponent: exponent === 3 ? Uint8Array.of(3) : Uint8Array.of(1, 0, 1),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await subtle().exportKey("pkcs8", pair.privateKey));
  const spki = new Uint8Array(await subtle().exportKey("spki", pair.publicKey));
  const pem = (label: string, d: Uint8Array) =>
    `-----BEGIN ${label}-----\n${(toBase64(d).match(/.{1,64}/g) ?? []).join("\n")}\n-----END ${label}-----\n`;
  const forge = await forgeLib();
  const key = forge.pki.privateKeyFromPem(pem("PRIVATE KEY", pkcs8));
  return {
    privatePkcs8: pem("PRIVATE KEY", pkcs8),
    privatePkcs1: forge.pki.privateKeyToPem(key),
    publicSpki: pem("PUBLIC KEY", spki),
    publicPkcs1: forge.pki.publicKeyToRSAPublicKeyPem(forge.pki.rsa.setPublicKey(key.n, key.e)),
    bits,
  };
}

export async function parsePrivate(pem: string, passphrase = "") {
  const forge = await forgeLib();
  try {
    const t = pem.trim();
    if (/ENCRYPTED PRIVATE KEY/.test(t) || /Proc-Type: 4,ENCRYPTED/.test(t)) {
      const k = forge.pki.decryptRsaPrivateKey(t, passphrase);
      if (!k) throw new Error("wrong passphrase or unsupported encryption");
      return k;
    }
    return forge.pki.privateKeyFromPem(t);
  } catch (e) {
    return fail("badKey", { reason: (e as Error).message.slice(0, 120) });
  }
}

/** Public key from SPKI, PKCS#1 public, a private key or an X.509 certificate PEM. */
export async function parsePublic(pem: string) {
  const forge = await forgeLib();
  const t = pem.trim();
  try {
    if (/BEGIN CERTIFICATE/.test(t)) return forge.pki.certificateFromPem(t).publicKey as import("node-forge").pki.rsa.PublicKey;
    if (/PRIVATE KEY/.test(t)) {
      const k = forge.pki.privateKeyFromPem(t);
      return forge.pki.rsa.setPublicKey(k.n, k.e);
    }
    return forge.pki.publicKeyFromPem(t) as import("node-forge").pki.rsa.PublicKey;
  } catch (e) {
    return fail("badKey", { reason: (e as Error).message.slice(0, 120) });
  }
}

const md = (forge: Forge, h: RsaHash) => forge.md[h].create();

export async function rsaEncrypt(pubPem: string, data: Uint8Array, scheme: "oaep" | "pkcs1", hash: RsaHash): Promise<Bytes> {
  const forge = await forgeLib();
  const pub = await parsePublic(pubPem);
  try {
    if (scheme === "pkcs1") return unbin(pub.encrypt(bin(data), "RSAES-PKCS1-V1_5"));
    return unbin(pub.encrypt(bin(data), "RSA-OAEP", { md: md(forge, hash), mgf1: { md: md(forge, hash) } }));
  } catch {
    return fail("tooLarge", { limit: `${Math.floor(pub.n.bitLength() / 8)} bytes minus padding` });
  }
}

export async function rsaDecrypt(
  privPem: string,
  passphrase: string,
  data: Uint8Array,
  scheme: "oaep" | "pkcs1",
  hash: RsaHash,
): Promise<Bytes> {
  const forge = await forgeLib();
  const key = await parsePrivate(privPem, passphrase);
  try {
    if (scheme === "pkcs1") return unbin(key.decrypt(bin(data), "RSAES-PKCS1-V1_5"));
    return unbin(key.decrypt(bin(data), "RSA-OAEP", { md: md(forge, hash), mgf1: { md: md(forge, hash) } }));
  } catch {
    return fail("authFailed");
  }
}

export async function rsaSign(
  privPem: string,
  passphrase: string,
  data: Uint8Array,
  scheme: "pkcs1" | "pss",
  hash: RsaHash,
  saltLength?: number,
): Promise<Bytes> {
  const forge = await forgeLib();
  const key = await parsePrivate(privPem, passphrase);
  const m = md(forge, hash);
  m.update(bin(data));
  if (scheme === "pkcs1") return unbin(key.sign(m));
  const pss = forge.pss.create({
    md: md(forge, hash),
    mgf: forge.mgf.mgf1.create(md(forge, hash)),
    saltLength: saltLength ?? m.digestLength,
  });
  return unbin(key.sign(m, pss));
}

export async function rsaVerify(
  pubPem: string,
  data: Uint8Array,
  sig: Uint8Array,
  scheme: "pkcs1" | "pss",
  hash: RsaHash,
  saltLength?: number,
): Promise<boolean> {
  const forge = await forgeLib();
  const pub = await parsePublic(pubPem);
  const m = md(forge, hash);
  m.update(bin(data));
  try {
    if (scheme === "pkcs1") return pub.verify(m.digest().getBytes(), bin(sig));
    const pss = forge.pss.create({
      md: md(forge, hash),
      mgf: forge.mgf.mgf1.create(md(forge, hash)),
      saltLength: saltLength ?? m.digestLength,
    });
    return pub.verify(m.digest().getBytes(), bin(sig), pss);
  } catch {
    return false;
  }
}

/** Structural checks of a private key: n = p*q, e*d = 1 mod (p-1)(q-1), CRT values, size and exponent policy. */
export async function inspectRsa(pem: string, passphrase = "") {
  const forge = await forgeLib();
  const t = pem.trim();
  const isPrivate = /PRIVATE KEY/.test(t);
  const pub = await parsePublic(t);
  const bits = pub.n.bitLength();
  const e = pub.e.intValue();
  const problems: string[] = [];
  if (bits < 2048) problems.push(`modulus is only ${bits} bits (use at least 2048)`);
  if (e < 65537) problems.push(`public exponent ${e} is small (65537 recommended)`);
  const out: Record<string, unknown> = {
    type: isPrivate ? "private" : "public",
    modulusBits: bits,
    publicExponent: e,
    fingerprintSha256: forge.pki.getPublicKeyFingerprint(pub, { md: forge.md.sha256.create(), encoding: "hex" }),
  };
  if (isPrivate) {
    const k = await parsePrivate(t, passphrase);
    const BI = forge.jsbn.BigInteger;
    const phi = k.p.subtract(BI.ONE).multiply(k.q.subtract(BI.ONE));
    const ok = {
      nEqualsPQ: k.p.multiply(k.q).equals(k.n),
      edInverse: k.d
        .multiply(k.e)
        .mod(phi.divide(k.p.subtract(BI.ONE).gcd(k.q.subtract(BI.ONE))))
        .equals(BI.ONE),
      pAndQProbablyPrime: k.p.isProbablePrime(20) && k.q.isProbablePrime(20),
      crtConsistent: k.q.multiply(k.qInv).mod(k.p).equals(BI.ONE),
    };
    out.checks = ok;
    for (const [name, v] of Object.entries(ok)) if (!v) problems.push(`check failed: ${name}`);
  }
  out.valid = problems.length === 0;
  out.problems = problems;
  return out;
}

export async function rsaPublicPems(pem: string, passphrase = ""): Promise<{ spki: string; pkcs1: string }> {
  const forge = await forgeLib();
  const pub = /PRIVATE KEY/.test(pem) ? (() => null)() : null;
  void pub;
  const p = /PRIVATE KEY/.test(pem) ? await parsePrivate(pem, passphrase) : await parsePublic(pem);
  const pk = forge.pki.rsa.setPublicKey(p.n, p.e);
  return { spki: forge.pki.publicKeyToPem(pk), pkcs1: forge.pki.publicKeyToRSAPublicKeyPem(pk) };
}

export { fromBase64, fromPem };
