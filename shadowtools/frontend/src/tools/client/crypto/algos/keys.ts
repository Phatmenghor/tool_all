/* Key generation, import and export for EC (NIST P-curves, secp256k1), EdDSA and Montgomery curves (noble-curves) with PKCS#8 / SPKI / SEC1 PEM and JWK; RSA is handled with node-forge in rsa.ts. */
import { ed25519, x25519 } from "@noble/curves/ed25519.js";
import { ed448, x448 } from "@noble/curves/ed448.js";
import { p256, p384, p521 } from "@noble/curves/nist.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { concat, fromBase64, randomBytes, toBase64Url, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { bitStr, children, ctx, fromPem, intDer, oct, oid, oidString, parseDer, seq, toPem } from "./der";

export type CurveId = "p256" | "p384" | "p521" | "secp256k1" | "ed25519" | "ed448" | "x25519" | "x448";

export interface CurveInfo {
  id: CurveId;
  label: string;
  family: "ec" | "ed" | "x";
  oid: string;
  size: number;
  jwkCrv: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  impl: any;
}

export const CURVES: Record<CurveId, CurveInfo> = {
  p256: { id: "p256", label: "NIST P-256 (secp256r1)", family: "ec", oid: "1.2.840.10045.3.1.7", size: 32, jwkCrv: "P-256", impl: p256 },
  p384: { id: "p384", label: "NIST P-384 (secp384r1)", family: "ec", oid: "1.3.132.0.34", size: 48, jwkCrv: "P-384", impl: p384 },
  p521: { id: "p521", label: "NIST P-521 (secp521r1)", family: "ec", oid: "1.3.132.0.35", size: 66, jwkCrv: "P-521", impl: p521 },
  secp256k1: { id: "secp256k1", label: "secp256k1", family: "ec", oid: "1.3.132.0.10", size: 32, jwkCrv: "secp256k1", impl: secp256k1 },
  ed25519: { id: "ed25519", label: "Ed25519", family: "ed", oid: "1.3.101.112", size: 32, jwkCrv: "Ed25519", impl: ed25519 },
  ed448: { id: "ed448", label: "Ed448", family: "ed", oid: "1.3.101.113", size: 57, jwkCrv: "Ed448", impl: ed448 },
  x25519: { id: "x25519", label: "X25519", family: "x", oid: "1.3.101.110", size: 32, jwkCrv: "X25519", impl: x25519 },
  x448: { id: "x448", label: "X448", family: "x", oid: "1.3.101.111", size: 56, jwkCrv: "X448", impl: x448 },
};

const byOid = (o: string) => Object.values(CURVES).find((c) => c.oid === o);
const ID_EC = "1.2.840.10045.2.1";

export interface RawKey {
  curve: CurveInfo;
  /** Raw private scalar / seed, when this is a private key. */
  priv?: Bytes;
  /** Public key bytes (uncompressed point for EC, raw for Ed / X). */
  pub: Bytes;
}

export function generate(id: CurveId): RawKey {
  const c = CURVES[id];
  if (c.family === "ec") {
    const sk = c.impl.utils.randomSecretKey();
    return { curve: c, priv: new Uint8Array(sk) as Bytes, pub: new Uint8Array(c.impl.getPublicKey(sk, false)) as Bytes };
  }
  const sk = randomBytes(c.size);
  return { curve: c, priv: sk, pub: new Uint8Array(c.impl.getPublicKey(sk)) as Bytes };
}

export function publicOf(priv: Uint8Array, id: CurveId): Bytes {
  const c = CURVES[id];
  return new Uint8Array(c.family === "ec" ? c.impl.getPublicKey(priv, false) : c.impl.getPublicKey(priv)) as Bytes;
}

const algId = (c: CurveInfo) => (c.family === "ec" ? seq(oid(ID_EC), oid(c.oid)) : seq(oid(c.oid)));

export const toSpki = (k: RawKey): Bytes => seq(algId(k.curve), bitStr(k.pub));
export function toPkcs8(k: RawKey): Bytes {
  if (!k.priv) fail("badKey", { reason: "not a private key" });
  const inner = k.curve.family === "ec" ? seq(intDer(1), oct(k.priv), ctx(1, bitStr(k.pub))) : oct(k.priv);
  return seq(intDer(0), algId(k.curve), oct(inner));
}
export const publicPem = (k: RawKey) => toPem("PUBLIC KEY", toSpki(k));
export const privatePem = (k: RawKey) => toPem("PRIVATE KEY", toPkcs8(k));

export function toJwk(k: RawKey): Record<string, string> {
  const c = k.curve;
  const jwk: Record<string, string> = { kty: c.family === "ec" ? "EC" : "OKP", crv: c.jwkCrv };
  if (c.family === "ec") {
    jwk.x = toBase64Url(k.pub.slice(1, 1 + c.size));
    jwk.y = toBase64Url(k.pub.slice(1 + c.size));
  } else jwk.x = toBase64Url(k.pub);
  if (k.priv) jwk.d = toBase64Url(k.priv);
  return jwk;
}

/** Parses a PKCS#8 / SPKI / SEC1 PEM or a JWK of a supported curve. */
export function importKey(text: string): RawKey {
  const t = text.trim();
  if (t.startsWith("{")) return fromJwk(t);
  const blk = fromPem(t, "PRIVATE KEY / PUBLIC KEY");
  const parts = children(parseDer(blk.der));
  if (blk.label === "EC PRIVATE KEY") {
    const priv = parts[1].value;
    const params = parts.find((p) => p.tag === 0xa0);
    const curve = params ? byOid(oidString(children({ tag: 0, value: params.value, raw: params.value })[0].value)) : undefined;
    if (!curve) fail("badKey", { reason: "unsupported or missing curve" });
    return { curve, priv: priv as Bytes, pub: publicOf(priv, curve.id) };
  }
  if (blk.label === "PUBLIC KEY") {
    const alg = children(parts[0]);
    const algo = oidString(alg[0].value);
    const curve = algo === ID_EC ? byOid(oidString(alg[1].value)) : byOid(algo);
    if (!curve) fail("badKey", { reason: `unsupported key algorithm ${algo}` });
    return { curve, pub: parts[1].value.slice(1) as Bytes };
  }
  if (blk.label === "PRIVATE KEY") {
    const alg = children(parts[1]);
    const algo = oidString(alg[0].value);
    const curve = algo === ID_EC ? byOid(oidString(alg[1].value)) : byOid(algo);
    if (!curve) fail("badKey", { reason: `unsupported key algorithm ${algo}` });
    const inner = parts[2].value;
    const priv = curve.family === "ec" ? children(parseDer(inner))[1].value : parseDer(inner).value;
    return { curve, priv: priv as Bytes, pub: publicOf(priv, curve.id) };
  }
  return fail("badKey", { reason: `unsupported PEM label ${blk.label}` });
}

function fromJwk(text: string): RawKey {
  let j: Record<string, string>;
  try {
    j = JSON.parse(text);
  } catch {
    return fail("badJson", { reason: "JWK" });
  }
  const curve = Object.values(CURVES).find((c) => c.jwkCrv === j.crv);
  if (!curve) fail("badKey", { reason: "unsupported JWK curve" });
  const x = fromBase64(j.x, "x");
  const priv = j.d ? { priv: fromBase64(j.d, "d") } : {};
  if (curve.family === "ec") return { curve, ...priv, pub: concat(Uint8Array.of(4), x, fromBase64(j.y, "y")) };
  return { curve, ...priv, pub: x };
}
