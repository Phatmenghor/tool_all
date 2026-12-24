/* X.509 helpers for JWK conversion: certificate facts and a labelled self-signed certificate builder (no extensions). */
import { b64uEncode, concat, toHex, utf8, type Bytes } from "./bytes";
import { derInt, derOid, oidOf, parseDer, seq, tlv, toPem, type Der } from "./der";
import { failErr } from "./errors";
import { jwkToSpki, thumbprint, type Jwk } from "./keys";
import { signBytes } from "./sign";

const NAME_OIDS: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
};
const SIG_OIDS: Record<string, string> = {
  "1.2.840.113549.1.1.11": "sha256WithRSAEncryption",
  "1.2.840.113549.1.1.12": "sha384WithRSAEncryption",
  "1.2.840.113549.1.1.13": "sha512WithRSAEncryption",
  "1.2.840.113549.1.1.5": "sha1WithRSAEncryption (weak)",
  "1.2.840.10045.4.3.2": "ecdsa-with-SHA256",
  "1.2.840.10045.4.3.3": "ecdsa-with-SHA384",
  "1.2.840.10045.4.3.4": "ecdsa-with-SHA512",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
};

function nameText(n: Der): string {
  const parts: string[] = [];
  for (const rdn of n.kids ?? [])
    for (const atv of rdn.kids ?? []) {
      const [oid, val] = atv.kids ?? [];
      if (oid && val) parts.push(`${NAME_OIDS[oidOf(oid)] ?? oidOf(oid)}=${new TextDecoder().decode(val.body).slice(0, 120)}`);
    }
  return parts.join(", ");
}
function timeText(n: Der): string | null {
  const s = new TextDecoder().decode(n.body);
  const m =
    n.tag === 0x17 ? s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/) : s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/);
  if (!m) return null;
  const y = n.tag === 0x17 ? (Number(m[1]) >= 50 ? 1900 : 2000) + Number(m[1]) : Number(m[1]);
  return `${String(y).padStart(4, "0")}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}Z`;
}

export interface CertFacts {
  subject: string;
  issuer: string;
  serialHex: string;
  notBefore: string | null;
  notAfter: string | null;
  signatureAlgorithm: string;
  selfIssued: boolean;
  version: number;
}
export function certFacts(cert: Uint8Array): CertFacts {
  const c = parseDer(cert);
  const tbs = c.kids?.[0];
  if (!tbs?.kids || !c.kids?.[1]) failErr("badKey", { reason: "not an X.509 certificate" });
  const k = tbs!.kids!;
  const v3 = k[0].tag === 0xa0;
  const o = v3 ? 1 : 0;
  const sigOid = oidOf(k[o + 1].kids![0]);
  const subject = nameText(k[o + 4]);
  const issuer = nameText(k[o + 2]);
  return {
    version: v3 ? (k[0].kids?.[0]?.body[0] ?? 0) + 1 : 1,
    serialHex: toHex(k[o].body),
    signatureAlgorithm: SIG_OIDS[sigOid] ?? sigOid,
    issuer,
    subject,
    notBefore: timeText(k[o + 3].kids![0]),
    notAfter: timeText(k[o + 3].kids![1]),
    selfIssued: subject === issuer,
  };
}
export async function certThumbprints(der: Uint8Array): Promise<{ x5tS256: string; x5t: string }> {
  const d = der.slice() as Bytes;
  return {
    x5tS256: b64uEncode(new Uint8Array(await crypto.subtle.digest("SHA-256", d))),
    x5t: b64uEncode(new Uint8Array(await crypto.subtle.digest("SHA-1", d))),
  };
}

const pos = (b: Uint8Array): Bytes => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const t = b.slice(i);
  return tlv(0x02, t[0] & 0x80 ? concat(Uint8Array.from([0]), t) : t);
};
const two = (n: number) => String(n).padStart(2, "0");
function derTime(sec: number): Bytes {
  const d = new Date(sec * 1000);
  const y = d.getUTCFullYear();
  const rest = `${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}${two(d.getUTCHours())}${two(d.getUTCMinutes())}${two(d.getUTCSeconds())}Z`;
  return y < 2050 ? tlv(0x17, utf8(`${two(y % 100)}${rest}`)) : tlv(0x18, utf8(`${y}${rest}`));
}
const name = (cn: string): Bytes => seq(tlv(0x31, seq(derOid("2.5.4.3"), tlv(0x0c, utf8(cn)))));

/** Self-signed X.509 v3 certificate (no extensions) for a PRIVATE JWK. RSA (SHA-256), EC P-256/384/521 (matching SHA) and Ed25519. */
export async function selfSignedCertificate(jwk: Jwk, o: { commonName: string; notBefore: number; days: number }): Promise<string> {
  if (typeof jwk.d !== "string")
    failErr("badKey", {
      reason: "a certificate must be signed: give the PRIVATE key (a certificate cannot be created from a public key alone)",
    });
  let alg: string;
  let sigAlgId: Bytes;
  if (jwk.kty === "RSA") {
    alg = "RS256";
    sigAlgId = seq(derOid("1.2.840.113549.1.1.11"), tlv(0x05, new Uint8Array(0)));
  } else if (jwk.kty === "EC" && ["P-256", "P-384", "P-521"].includes(String(jwk.crv))) {
    alg = { "P-256": "ES256", "P-384": "ES384", "P-521": "ES512" }[String(jwk.crv)]!;
    sigAlgId = seq(derOid({ ES256: "1.2.840.10045.4.3.2", ES384: "1.2.840.10045.4.3.3", ES512: "1.2.840.10045.4.3.4" }[alg]!));
  } else if (jwk.kty === "OKP" && jwk.crv === "Ed25519") {
    alg = "EdDSA";
    sigAlgId = seq(derOid("1.3.101.112"));
  } else return failErr("badKey", { reason: "self-signed certificates are supported for RSA, EC P-256/384/521 and Ed25519 keys" });
  const tp = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(await thumbprint(jwk))));
  const serial = tlv(0x02, Uint8Array.from([1, ...tp.slice(0, 7)]));
  const nm = name(o.commonName);
  const tbs = seq(
    tlv(0xa0, derInt(2)),
    serial,
    sigAlgId,
    nm,
    seq(derTime(o.notBefore), derTime(o.notBefore + o.days * 86400)),
    nm,
    jwkToSpki(jwk),
  );
  let sig = await signBytes(alg, jwk, tbs);
  if (jwk.kty === "EC") {
    const h = sig.length / 2;
    sig = seq(pos(sig.slice(0, h)), pos(sig.slice(h))) as Bytes;
  }
  return toPem("CERTIFICATE", seq(tbs, sigAlgId, tlv(0x03, concat(Uint8Array.from([0]), sig))));
}
