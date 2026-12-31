/* Key handling for every JWT/JWS/JWK tool: JWK/JWKS/PEM/X.509/secret parsing, JWK <-> PEM, thumbprints (RFC 7638), generation. */
import { ed25519 } from "@noble/curves/ed25519.js";
import { ed448 } from "@noble/curves/ed448.js";
import { p256, p384, p521 } from "@noble/curves/nist.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { b64Any, b64uDecode, b64uEncode, concat, fromHex, randomBytes, utf8, type Bytes } from "./bytes";
import { OID, bitString, derInt, derOid, octets, parseDer, pemBlocks, seq, spkiFromCertificate, tlv, toPem, type Der, oidOf } from "./der";
import { ERR, fail, failErr, reasonOf } from "./errors";

export type Jwk = { kty: string; [k: string]: unknown };
export type Crv = "P-256" | "P-384" | "P-521" | "secp256k1" | "Ed25519" | "Ed448" | "X25519" | "X448";

export const PRIVATE_MEMBERS = ["d", "p", "q", "dp", "dq", "qi", "oth", "k"] as const;
export const isPrivateJwk = (j: Jwk): boolean => j.kty === "oct" || typeof j.d === "string";
/** The public half of a JWK (oct keys have none: returns null). */
export function publicJwk(j: Jwk): Jwk | null {
  if (j.kty === "oct") return null;
  const out: Jwk = { ...j };
  for (const m of PRIVATE_MEMBERS) delete out[m];
  delete out.key_ops;
  return out;
}

const CURVES: Record<string, { oid: string; size: number }> = {
  "P-256": { oid: OID.p256, size: 32 },
  "P-384": { oid: OID.p384, size: 48 },
  "P-521": { oid: OID.p521, size: 66 },
  secp256k1: { oid: OID.secp256k1, size: 32 },
};
const OKP: Record<string, { oid: string; size: number }> = {
  Ed25519: { oid: OID.ed25519, size: 32 },
  Ed448: { oid: OID.ed448, size: 57 },
  X25519: { oid: OID.x25519, size: 32 },
  X448: { oid: OID.x448, size: 56 },
};
const crvByOid = (oid: string): Crv | null =>
  ([...Object.entries(CURVES), ...Object.entries(OKP)].find(([, v]) => v.oid === oid)?.[0] as Crv | undefined) ?? null;

const unsignedInt = (b: Bytes): Bytes => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  return b.slice(i) as Bytes;
};
const intJwk = (n: Der): string => b64uEncode(unsignedInt(n.body));
const derUInt = (b64u: string): Bytes => {
  const b = b64uDecode(b64u, "JWK integer");
  const t = unsignedInt(b);
  return tlv(0x02, t[0] & 0x80 ? concat(Uint8Array.from([0]), t) : t);
};

// ------------------------------------------------------------------------------------ noble curve glue
type EcCurve = typeof p256;
const nobleCurve = (crv: string): EcCurve | null =>
  crv === "P-256" ? p256 : crv === "P-384" ? p384 : crv === "P-521" ? p521 : crv === "secp256k1" ? (secp256k1 as unknown as EcCurve) : null;

function okpPublic(crv: string, d: Uint8Array): Bytes {
  if (crv === "Ed25519") return ed25519.getPublicKey(d) as Bytes;
  if (crv === "Ed448") return ed448.getPublicKey(d) as Bytes;
  return fail("UNSUPPORTED", ERR.unsupported, { what: `${crv} private-key derivation` });
}
function ecPublic(crv: string, d: Uint8Array): { x: Bytes; y: Bytes } {
  const c = nobleCurve(crv);
  if (!c) return fail("UNSUPPORTED", ERR.unsupported, { what: crv });
  const pt = c.getPublicKey(d, false);
  const n = CURVES[crv].size;
  return { x: pt.slice(1, 1 + n) as Bytes, y: pt.slice(1 + n) as Bytes };
}

// ------------------------------------------------------------------------------------ DER -> JWK
function rsaPublicFromSeq(s: Der): Jwk {
  if (!s.kids || s.kids.length < 2) throw new Error("malformed RSAPublicKey");
  return { kty: "RSA", n: intJwk(s.kids[0]), e: intJwk(s.kids[1]) };
}
function ecPointToJwk(crv: string, point: Uint8Array): Jwk {
  const size = CURVES[crv].size;
  if (point[0] !== 4 || point.length !== 1 + 2 * size) throw new Error("only uncompressed EC points are supported");
  return { kty: "EC", crv, x: b64uEncode(point.slice(1, 1 + size)), y: b64uEncode(point.slice(1 + size)) };
}
/** SubjectPublicKeyInfo DER to a public JWK. */
export function spkiToJwk(der: Uint8Array): Jwk {
  const s = parseDer(der);
  const [algId, bits] = s.kids ?? [];
  if (!algId?.kids || !bits || bits.tag !== 0x03) throw new Error("not a SubjectPublicKeyInfo");
  const oid = oidOf(algId.kids[0]);
  const key = bits.body.subarray(1);
  if (oid === OID.rsa) return rsaPublicFromSeq(parseDer(key));
  if (oid === OID.ec) {
    const crv = algId.kids[1] ? crvByOid(oidOf(algId.kids[1])) : null;
    if (!crv || !CURVES[crv]) throw new Error("unsupported EC curve");
    return ecPointToJwk(crv, key);
  }
  const okp = crvByOid(oid);
  if (okp && OKP[okp]) return { kty: "OKP", crv: okp, x: b64uEncode(key) };
  throw new Error(`unsupported public key algorithm ${oid}`);
}
function ecPrivateToJwk(ecKey: Der, crvHint: string | null): Jwk {
  const kids = ecKey.kids ?? [];
  const d = kids[1]?.body;
  if (!d) throw new Error("malformed ECPrivateKey");
  let crv = crvHint;
  let pub: Uint8Array | null = null;
  for (const k of kids.slice(2)) {
    if (k.tag === 0xa0 && k.kids?.[0]) crv = crvByOid(oidOf(k.kids[0])) ?? crv;
    if (k.tag === 0xa1 && k.kids?.[0]) pub = k.kids[0].body.subarray(1);
  }
  if (!crv || !CURVES[crv]) throw new Error("unsupported EC curve");
  const size = CURVES[crv].size;
  const dd = new Uint8Array(size);
  dd.set(d.length > size ? d.subarray(d.length - size) : d, size - Math.min(size, d.length));
  const xy = pub && pub.length === 1 + 2 * size ? pub : null;
  const j = xy
    ? ecPointToJwk(crv, xy)
    : (() => {
        const p = ecPublic(crv, dd);
        return { kty: "EC", crv, x: b64uEncode(p.x), y: b64uEncode(p.y) } as Jwk;
      })();
  return { ...j, d: b64uEncode(dd) };
}
/** PKCS#8 PrivateKeyInfo DER to a private JWK. */
export function pkcs8ToJwk(der: Uint8Array): Jwk {
  const s = parseDer(der);
  const [, algId, priv] = s.kids ?? [];
  if (!algId?.kids || !priv || priv.tag !== 0x04) throw new Error("not a PKCS#8 PrivateKeyInfo");
  const oid = oidOf(algId.kids[0]);
  if (oid === OID.rsa) {
    const k = parseDer(priv.body).kids ?? [];
    if (k.length < 9) throw new Error("malformed RSAPrivateKey");
    const [, n, e, d, p, q, dp, dq, qi] = k.map(intJwk);
    return { kty: "RSA", n, e, d, p, q, dp, dq, qi };
  }
  if (oid === OID.ec) return ecPrivateToJwk(parseDer(priv.body), algId.kids[1] ? crvByOid(oidOf(algId.kids[1])) : null);
  const crv = crvByOid(oid);
  if (crv && OKP[crv]) {
    const d = parseDer(priv.body).body; // CurvePrivateKey ::= OCTET STRING
    return { kty: "OKP", crv, d: b64uEncode(d), x: b64uEncode(okpPublic(crv, d)) };
  }
  throw new Error(`unsupported private key algorithm ${oid}`);
}

// ------------------------------------------------------------------------------------ JWK -> DER
const nullParams = tlv(0x05, new Uint8Array(0));
export function jwkToSpki(j: Jwk): Bytes {
  if (j.kty === "RSA") return seq(seq(derOid(OID.rsa), nullParams), bitString(seq(derUInt(String(j.n)), derUInt(String(j.e)))));
  if (j.kty === "EC") {
    const c = CURVES[String(j.crv)];
    if (!c) fail("UNSUPPORTED", ERR.unsupported, { what: String(j.crv) });
    const pt = concat(Uint8Array.from([4]), b64uDecode(String(j.x), "x"), b64uDecode(String(j.y), "y"));
    return seq(seq(derOid(OID.ec), derOid(c.oid)), bitString(pt));
  }
  if (j.kty === "OKP" && OKP[String(j.crv)]) return seq(seq(derOid(OKP[String(j.crv)].oid)), bitString(b64uDecode(String(j.x), "x")));
  return fail("UNSUPPORTED", ERR.unsupported, { what: `kty ${String(j.kty)}` });
}
export function jwkToPkcs8(j: Jwk): Bytes {
  if (j.kty === "RSA") {
    const f = ["n", "e", "d", "p", "q", "dp", "dq", "qi"].map((m) => derUInt(String(j[m])));
    return seq(derInt(0), seq(derOid(OID.rsa), nullParams), octets(seq(derInt(0), ...f)));
  }
  if (j.kty === "EC") {
    const c = CURVES[String(j.crv)];
    if (!c) fail("UNSUPPORTED", ERR.unsupported, { what: String(j.crv) });
    const d = b64uDecode(String(j.d), "d");
    const pt = concat(Uint8Array.from([4]), b64uDecode(String(j.x), "x"), b64uDecode(String(j.y), "y"));
    const ecKey = seq(derInt(1), octets(d), tlv(0xa1, bitString(pt)));
    return seq(derInt(0), seq(derOid(OID.ec), derOid(c.oid)), octets(ecKey));
  }
  if (j.kty === "OKP" && OKP[String(j.crv)]) {
    return seq(derInt(0), seq(derOid(OKP[String(j.crv)].oid)), octets(octets(b64uDecode(String(j.d), "d"))));
  }
  return fail("UNSUPPORTED", ERR.unsupported, { what: `kty ${String(j.kty)}` });
}
export const jwkToPem = (j: Jwk, kind: "public" | "private"): string =>
  kind === "private" ? toPem("PRIVATE KEY", jwkToPkcs8(j)) : toPem("PUBLIC KEY", jwkToSpki(j));

// ------------------------------------------------------------------------------------ parse any key text
export interface ParsedKey {
  jwk: Jwk;
  source: "jwk" | "jwks" | "pem-public" | "pem-private" | "certificate" | "secret";
  kid?: string;
}

function validateJwkShape(j: unknown): Jwk {
  if (!j || typeof j !== "object" || Array.isArray(j) || typeof (j as Jwk).kty !== "string")
    throw new Error("a JWK needs a string kty member");
  const k = j as Jwk;
  const need: Record<string, string[]> = { RSA: ["n", "e"], EC: ["crv", "x", "y"], OKP: ["crv", "x"], oct: ["k"] };
  const req = need[k.kty];
  if (!req) throw new Error(`unsupported kty ${k.kty}`);
  for (const m of req) if (typeof k[m] !== "string") throw new Error(`${k.kty} JWK is missing member ${m}`);
  for (const m of [...req, ...(typeof k.d === "string" ? ["d"] : [])]) if (m !== "crv") b64uDecode(String(k[m]), `JWK member ${m}`);
  return k;
}

function rsaPkcs1Public(der: Uint8Array): Jwk {
  return rsaPublicFromSeq(parseDer(der));
}
function wrapRsaPrivate(der: Uint8Array): Bytes {
  return seq(derInt(0), seq(derOid(OID.rsa), nullParams), octets(der));
}
function wrapEcPrivate(der: Uint8Array): Bytes {
  const ec = parseDer(der);
  const params = ec.kids?.find((k) => k.tag === 0xa0)?.kids?.[0];
  if (!params) throw new Error("SEC1 key without curve parameters");
  return seq(derInt(0), seq(derOid(OID.ec), derOid(oidOf(params))), octets(der));
}

/** Options for reading secrets typed as text. */
export interface KeyReadOpts {
  /** how a bare (non-JSON, non-PEM) string is read */
  secretEncoding?: "utf8" | "base64url" | "base64" | "hex";
  kid?: string;
}

/** Parses key text: JWK, JWKS, PEM (SPKI, PKCS#8, PKCS#1, SEC1, certificate) or a bare secret. */
export function parseKeys(text: string, o: KeyReadOpts = {}): ParsedKey[] {
  const t = text.trim();
  if (!t) failErr("noKey");
  try {
    if (t.startsWith("{")) {
      const obj = JSON.parse(t) as Record<string, unknown>;
      if (Array.isArray(obj.keys)) {
        const keys = (obj.keys as unknown[]).map((k) => ({ jwk: validateJwkShape(k), source: "jwks" as const }));
        return keys.map((k) => ({ ...k, kid: typeof k.jwk.kid === "string" ? k.jwk.kid : undefined }));
      }
      const jwk = validateJwkShape(obj);
      return [{ jwk, source: "jwk", kid: typeof jwk.kid === "string" ? jwk.kid : undefined }];
    }
    if (t.startsWith("-----BEGIN")) {
      const blocks = pemBlocks(t);
      if (!blocks.length) throw new Error("no complete PEM block found");
      return blocks.map((b) => {
        switch (b.label) {
          case "PUBLIC KEY":
            return { jwk: spkiToJwk(b.der), source: "pem-public" as const };
          case "CERTIFICATE":
          case "TRUSTED CERTIFICATE":
            return { jwk: spkiToJwk(spkiFromCertificate(b.der)), source: "certificate" as const };
          case "RSA PUBLIC KEY":
            return { jwk: rsaPkcs1Public(b.der), source: "pem-public" as const };
          case "PRIVATE KEY":
            return { jwk: pkcs8ToJwk(b.der), source: "pem-private" as const };
          case "RSA PRIVATE KEY":
            return { jwk: pkcs8ToJwk(wrapRsaPrivate(b.der)), source: "pem-private" as const };
          case "EC PRIVATE KEY":
            return { jwk: pkcs8ToJwk(wrapEcPrivate(b.der)), source: "pem-private" as const };
          case "ENCRYPTED PRIVATE KEY":
            throw new Error("encrypted PKCS#8 keys are not supported: decrypt them first (the browser never asks for your passphrase)");
          default:
            throw new Error(`unsupported PEM label ${b.label}`);
        }
      });
    }
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return failErr("badKey", { reason: reasonOf(e) });
  }
  const enc = o.secretEncoding ?? "utf8";
  let raw: Bytes | null;
  if (enc === "utf8") raw = utf8(text.replace(/\r?\n$/, ""));
  else if (enc === "hex") raw = fromHex(t);
  else raw = enc === "base64url" ? (/[+/=]/.test(t) ? null : b64Any(t)) : b64Any(t);
  if (!raw || raw.length === 0) return failErr("badKey", { reason: `the secret is not valid ${enc}` });
  return [{ jwk: { kty: "oct", k: b64uEncode(raw) }, source: "secret" }];
}

/** Picks one key from a parse result by kid (or the only key). */
export function selectKey(keys: ParsedKey[], kid?: string): ParsedKey {
  if (kid) {
    const hit = keys.find((k) => k.kid === kid);
    if (!hit) return failErr("badKey", { reason: `no key with kid "${kid}" in the set` });
    return hit;
  }
  if (keys.length === 1) return keys[0];
  return failErr("badKey", { reason: "the set has several keys: select one by kid" });
}

// ------------------------------------------------------------------------------------ thumbprint
const TP_MEMBERS: Record<string, string[]> = {
  RSA: ["e", "kty", "n"],
  EC: ["crv", "kty", "x", "y"],
  OKP: ["crv", "kty", "x"],
  oct: ["k", "kty"],
};
/** RFC 7638 canonical JSON of the required members. */
export function thumbprintInput(j: Jwk): string {
  const members = TP_MEMBERS[j.kty];
  if (!members) return failErr("badKey", { reason: `no thumbprint rule for kty ${j.kty}` });
  const o: Record<string, unknown> = {};
  for (const m of members) {
    if (typeof j[m] !== "string") failErr("badKey", { reason: `missing member ${m}` });
    o[m] = j[m];
  }
  return JSON.stringify(o);
}
export async function thumbprint(j: Jwk, hash: "SHA-256" | "SHA-384" | "SHA-512" | "SHA-1" = "SHA-256"): Promise<string> {
  return b64uEncode(new Uint8Array(await crypto.subtle.digest(hash, utf8(thumbprintInput(j)))));
}

// ------------------------------------------------------------------------------------ generation
export type GenSpec =
  | { kty: "RSA"; bits?: number }
  | { kty: "EC"; crv: "P-256" | "P-384" | "P-521" | "secp256k1" }
  | { kty: "OKP"; crv: "Ed25519" | "Ed448" | "X25519" | "X448" }
  | { kty: "oct"; bits?: number };

/** Generates a private JWK using the browser's CSPRNG. RSA is limited to 2048..4096 bits. */
export async function generateJwk(spec: GenSpec): Promise<Jwk> {
  if (spec.kty === "oct") {
    const bits = spec.bits ?? 256;
    if (bits < 112 || bits > 8192 || bits % 8) failErr("badOption", { name: "bits", reason: "use a multiple of 8 between 112 and 8192" });
    return { kty: "oct", k: b64uEncode(randomBytes(bits / 8)) };
  }
  if (spec.kty === "RSA") {
    const bits = spec.bits ?? 2048;
    if (![2048, 3072, 4096].includes(bits)) failErr("badOption", { name: "bits", reason: "RSA keys must be 2048, 3072 or 4096 bits" });
    const kp = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    );
    const j = (await crypto.subtle.exportKey("jwk", kp.privateKey)) as Jwk;
    for (const m of ["alg", "ext", "key_ops"]) delete j[m];
    return j;
  }
  if (spec.kty === "EC") {
    if (spec.crv === "secp256k1") {
      const d = secp256k1.utils.randomSecretKey();
      const p = ecPublic("secp256k1", d);
      return { kty: "EC", crv: "secp256k1", x: b64uEncode(p.x), y: b64uEncode(p.y), d: b64uEncode(d) };
    }
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: spec.crv }, true, ["sign", "verify"]);
    const j = (await crypto.subtle.exportKey("jwk", kp.privateKey)) as Jwk;
    for (const m of ["alg", "ext", "key_ops"]) delete j[m];
    return j;
  }
  const crv = spec.crv;
  if (crv === "Ed25519" || crv === "Ed448") {
    const d = (crv === "Ed25519" ? ed25519 : ed448).utils.randomSecretKey();
    return { kty: "OKP", crv, x: b64uEncode(okpPublic(crv, d)), d: b64uEncode(d) };
  }
  const { x25519 } = await import("@noble/curves/ed25519.js");
  const { x448 } = await import("@noble/curves/ed448.js");
  const c = crv === "X25519" ? x25519 : x448;
  const d = c.utils.randomSecretKey();
  return { kty: "OKP", crv, x: b64uEncode(c.getPublicKey(d)), d: b64uEncode(d) };
}

/** Strength facts about a JWK for analyzers. */
export function describeJwk(j: Jwk): { type: string; bits: number | null; strength: "strong" | "acceptable" | "weak"; note: string } {
  if (j.kty === "oct") {
    const bits = b64uDecode(String(j.k), "k").length * 8;
    return {
      type: "oct",
      bits,
      strength: bits >= 256 ? "strong" : bits >= 128 ? "acceptable" : "weak",
      note: bits >= 256 ? "256 bits or more" : "HS256 needs at least 256 bits (RFC 7518 3.2)",
    };
  }
  if (j.kty === "RSA") {
    const n = unsignedInt(b64uDecode(String(j.n), "n"));
    const bits = (n.length - 1) * 8 + (32 - Math.clz32(n[0] ?? 0));
    return {
      type: "RSA",
      bits,
      strength: bits >= 3072 ? "strong" : bits >= 2048 ? "acceptable" : "weak",
      note: bits >= 2048 ? "meets the 2048-bit minimum of RFC 7518 3.3" : "RSA keys under 2048 bits are insecure and refused by RFC 7518",
    };
  }
  if (j.kty === "EC") {
    const bits = j.crv === "P-256" || j.crv === "secp256k1" ? 256 : j.crv === "P-384" ? 384 : 521;
    return { type: `EC ${String(j.crv)}`, bits, strength: bits >= 384 ? "strong" : "acceptable", note: "elliptic-curve key" };
  }
  if (j.kty === "OKP")
    return {
      type: `OKP ${String(j.crv)}`,
      bits: j.crv === "Ed448" || j.crv === "X448" ? 448 : 255,
      strength: "strong",
      note: "Edwards/Montgomery curve key",
    };
  return { type: String(j.kty), bits: null, strength: "weak", note: "unknown key type" };
}

export const CURVE_SIZES = CURVES;
export const OKP_SIZES = OKP;
export { nobleCurve, okpPublic, ecPublic };
