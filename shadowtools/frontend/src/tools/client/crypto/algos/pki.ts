/* PKI helpers: certificate / CSR decoding (pkijs), ASN.1 dump, PKCS#12 (node-forge) and JKS (Sun proprietary keystore, implemented from the file-format description). */
import * as asn1js from "asn1js";
import { Certificate, CertificationRequest } from "pkijs";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { md5 } from "@noble/hashes/legacy.js";
import { concat, toBase64, toHex, utf8, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { children, fromPemAll, oidString, parseDer, readTlv, toPem, type Tlv } from "./der";

const NAME_ATTR: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.5": "serialNumber",
  "1.2.840.113549.1.9.1": "emailAddress",
  "2.5.4.9": "street",
  "0.9.2342.19200300.100.1.25": "DC",
};
const SIG_ALG: Record<string, string> = {
  "1.2.840.113549.1.1.5": "sha1WithRSAEncryption (legacy)",
  "1.2.840.113549.1.1.11": "sha256WithRSAEncryption",
  "1.2.840.113549.1.1.12": "sha384WithRSAEncryption",
  "1.2.840.113549.1.1.13": "sha512WithRSAEncryption",
  "1.2.840.113549.1.1.10": "RSASSA-PSS",
  "1.2.840.10045.4.3.2": "ecdsa-with-SHA256",
  "1.2.840.10045.4.3.3": "ecdsa-with-SHA384",
  "1.2.840.10045.4.3.4": "ecdsa-with-SHA512",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  "1.2.840.113549.1.1.4": "md5WithRSAEncryption (broken)",
};
const CURVE_OID: Record<string, [string, number]> = {
  "1.2.840.10045.3.1.7": ["P-256", 256],
  "1.3.132.0.34": ["P-384", 384],
  "1.3.132.0.35": ["P-521", 521],
  "1.3.132.0.10": ["secp256k1", 256],
};

const ab = (b: Uint8Array): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const colon = (h: string) => h.match(/../g)!.join(":");

export function pemOrDer(text: string, labels: RegExp): Bytes[] {
  const t = text.trim();
  const blocks = fromPemAll(t).filter((b) => labels.test(b.label));
  if (blocks.length) return blocks.map((b) => b.der);
  const compact = t.replace(/\s+/g, "");
  if (/^[0-9a-fA-F]+$/.test(compact) && compact.length % 2 === 0 && compact.length > 20)
    return [Uint8Array.from(compact.match(/../g)!, (h) => parseInt(h, 16)) as Bytes];
  if (/^[A-Za-z0-9+/=_-]+$/.test(compact) && compact.length > 20)
    return [Uint8Array.from(atob(compact.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)) as Bytes];
  return fail("badPem", { what: labels.source });
}

function names(seq: asn1js.Sequence): { text: string; fields: Record<string, string[]> } {
  const fields: Record<string, string[]> = {};
  const parts: string[] = [];
  for (const set of seq.valueBlock.value as asn1js.Set[])
    for (const atv of set.valueBlock.value as asn1js.Sequence[]) {
      const [t, v] = atv.valueBlock.value as [asn1js.ObjectIdentifier, asn1js.BaseStringBlock];
      const key = NAME_ATTR[t.valueBlock.toString()] ?? t.valueBlock.toString();
      const val =
        "getValue" in v
          ? (v as asn1js.BaseStringBlock).getValue()
          : String((v as unknown as { valueBlock: { value: unknown } }).valueBlock.value);
      (fields[key] ??= []).push(val);
      parts.unshift(`${key}=${val}`);
    }
  return { text: parts.join(", "), fields };
}

function spkiInfo(spki: {
  algorithm: { algorithmId: string; algorithmParams?: unknown };
  subjectPublicKey: { valueBlock: { valueHexView: Uint8Array } };
}) {
  const id = spki.algorithm.algorithmId;
  if (id === "1.2.840.113549.1.1.1") {
    const rsa = asn1js.fromBER(ab(spki.subjectPublicKey.valueBlock.valueHexView)).result as asn1js.Sequence;
    const [mod, exp] = rsa.valueBlock.value as [asn1js.Integer, asn1js.Integer];
    const m = mod.valueBlock.valueHexView;
    const lead = m[0] === 0 ? 1 : 0;
    return {
      type: "RSA",
      bits: (m.length - lead) * 8 - Math.clz32(m[lead]) + 24,
      exponent: Number(BigInt("0x" + toHex(exp.valueBlock.valueHexView))),
    };
  }
  if (id === "1.2.840.10045.2.1") {
    const [curve, bits] = CURVE_OID[(spki.algorithm.algorithmParams as asn1js.ObjectIdentifier)?.valueBlock?.toString?.() ?? ""] ?? [
      "unknown curve",
      0,
    ];
    return { type: "EC", curve, bits };
  }
  return {
    type: id === "1.3.101.112" ? "Ed25519" : id === "1.3.101.113" ? "Ed448" : id === "1.3.101.110" ? "X25519" : id,
    bits: id === "1.3.101.113" ? 448 : 256,
  };
}

export function parseCertificate(der: Uint8Array): Certificate {
  const asn = asn1js.fromBER(ab(der));
  if (asn.offset === -1) fail("badFormat", { what: "certificate", reason: "not valid DER" });
  try {
    return new Certificate({ schema: asn.result });
  } catch {
    return fail("badFormat", { what: "certificate", reason: "not an X.509 certificate" });
  }
}

export function describeCertificate(der: Uint8Array, now = new Date()) {
  const c = parseCertificate(der);
  const subj = names(c.subject.toSchema() as asn1js.Sequence);
  const iss = names(c.issuer.toSchema() as asn1js.Sequence);
  const san: string[] = [];
  let ca: boolean | null = null;
  const usage: string[] = [];
  const eku: string[] = [];
  for (const ext of c.extensions ?? []) {
    const v = ext.parsedValue as
      { altNames?: { type: number; value: string }[]; cA?: boolean; keyUsage?: unknown; keyPurposes?: string[] } | undefined;
    if (ext.extnID === "2.5.29.17" && v?.altNames)
      for (const a of v.altNames)
        san.push(
          `${["other", "email", "DNS", "x400", "dirName", "ediParty", "URI", "IP"][a.type] ?? a.type}:${typeof a.value === "string" ? a.value : "(binary)"}`,
        );
    if (ext.extnID === "2.5.29.19") ca = Boolean(v?.cA);
    if (ext.extnID === "2.5.29.15") {
      const bits = (ext.parsedValue as { valueBlock?: { valueHexView?: Uint8Array } })?.valueBlock?.valueHexView;
      const names2 = [
        "digitalSignature",
        "contentCommitment",
        "keyEncipherment",
        "dataEncipherment",
        "keyAgreement",
        "keyCertSign",
        "cRLSign",
      ];
      if (bits?.length) names2.forEach((n, i) => (bits[0] >> (7 - i)) & 1 && usage.push(n));
    }
    if (ext.extnID === "2.5.29.37" && v?.keyPurposes)
      eku.push(
        ...v.keyPurposes.map(
          (k) =>
            ({
              "1.3.6.1.5.5.7.3.1": "serverAuth",
              "1.3.6.1.5.5.7.3.2": "clientAuth",
              "1.3.6.1.5.5.7.3.3": "codeSigning",
              "1.3.6.1.5.5.7.3.4": "emailProtection",
            })[k] ?? k,
        ),
      );
  }
  const nb = c.notBefore.value;
  const na = c.notAfter.value;
  const days = Math.floor((na.getTime() - now.getTime()) / 86400000);
  const sigId = c.signatureAlgorithm.algorithmId;
  const key = spkiInfo(c.subjectPublicKeyInfo as never);
  const warnings: string[] = [];
  if (days < 0) warnings.push("certificate has expired");
  else if (days < 30) warnings.push(`expires in ${days} days`);
  if (now < nb) warnings.push("not valid yet");
  if (/sha1|md5/i.test(SIG_ALG[sigId] ?? "")) warnings.push("weak signature algorithm");
  if (key.type === "RSA" && key.bits < 2048) warnings.push("RSA key shorter than 2048 bits");
  return {
    version: c.version + 1,
    serialNumberHex: toHex(new Uint8Array(c.serialNumber.valueBlock.valueHexView)),
    subject: subj.text,
    subjectFields: subj.fields,
    issuer: iss.text,
    selfIssued: subj.text === iss.text,
    notBefore: nb.toISOString(),
    notAfter: na.toISOString(),
    daysRemaining: days,
    expired: days < 0,
    signatureAlgorithm: SIG_ALG[sigId] ?? sigId,
    publicKey: key,
    subjectAltNames: san,
    basicConstraintsCA: ca,
    keyUsage: usage,
    extendedKeyUsage: eku,
    fingerprints: { sha256: colon(toHex(sha256(der))), sha1: colon(toHex(sha1(der))), md5: colon(toHex(md5(der))) },
    warnings,
  };
}

export function describeCsr(der: Uint8Array) {
  const asn = asn1js.fromBER(ab(der));
  if (asn.offset === -1) fail("badFormat", { what: "CSR", reason: "not valid DER" });
  const r = new CertificationRequest({ schema: asn.result });
  const subj = names(r.subject.toSchema() as asn1js.Sequence);
  return {
    subject: subj.text,
    subjectFields: subj.fields,
    publicKey: spkiInfo(r.subjectPublicKeyInfo as never),
    signatureAlgorithm: SIG_ALG[r.signatureAlgorithm.algorithmId] ?? r.signatureAlgorithm.algorithmId,
    fingerprintSha256: colon(toHex(sha256(der))),
  };
}

const TAGS: Record<number, string> = {
  0x01: "BOOLEAN",
  0x02: "INTEGER",
  0x03: "BIT STRING",
  0x04: "OCTET STRING",
  0x05: "NULL",
  0x06: "OID",
  0x0c: "UTF8String",
  0x13: "PrintableString",
  0x16: "IA5String",
  0x17: "UTCTime",
  0x18: "GeneralizedTime",
  0x30: "SEQUENCE",
  0x31: "SET",
};
/** Indented ASN.1 tree of a DER blob (depth and node caps against hostile input). */
export function dumpAsn1(der: Uint8Array, maxNodes = 400): string[] {
  const out: string[] = [];
  const walk = (t: Tlv, depth: number): void => {
    if (out.length >= maxNodes || depth > 24) return;
    const name = TAGS[t.tag] ?? ((t.tag & 0xc0) === 0x80 ? `[${t.tag & 0x1f}]` : `0x${t.tag.toString(16)}`);
    let val = "";
    if (t.tag === 0x06) val = oidString(t.value);
    else if (t.tag === 0x02)
      val =
        t.value.length <= 8
          ? BigInt("0x" + (toHex(t.value) || "0")).toString()
          : `0x${toHex(t.value).slice(0, 32)}… (${t.value.length} bytes)`;
    else if ([0x0c, 0x13, 0x16, 0x17, 0x18].includes(t.tag)) val = new TextDecoder().decode(t.value);
    else if (!(t.tag & 0x20)) val = `${t.value.length} bytes ${toHex(t.value.slice(0, 16))}${t.value.length > 16 ? "…" : ""}`;
    out.push(`${"  ".repeat(depth)}${name}${val ? " " + val : ""}`);
    if (t.tag & 0x20) for (const c of children(t)) walk(c, depth + 1);
    else if ((t.tag === 0x04 || t.tag === 0x03) && t.value.length > 2) {
      try {
        const inner = t.tag === 0x03 ? t.value.subarray(1) : t.value;
        if ((inner[0] & 0x1f) === 0x10 || inner[0] === 0x30) {
          const r = readTlv(inner);
          if (r.next === inner.length) walk(r.tlv, depth + 1);
        }
      } catch {
        /* not nested DER */
      }
    }
  };
  walk(parseDer(der), 0);
  return out;
}

/* ---------- JKS (Sun proprietary keystore, version 2) ---------- */
const JKS_MAGIC = 0xfeedfeed;
const JKS_KEY_OID = "1.3.6.1.4.1.42.2.17.1.1";
const pw16 = (p: string) => {
  const b = new Uint8Array(p.length * 2);
  [...p].forEach((c, i) => {
    b[2 * i] = c.charCodeAt(0) >> 8;
    b[2 * i + 1] = c.charCodeAt(0) & 255;
  });
  return b;
};
const be32 = (n: number) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const be16 = (n: number) => Uint8Array.of(n >> 8, n & 255);

export interface JksEntry {
  alias: string;
  type: "trustedCert" | "privateKey";
  created: number;
  certs: Bytes[];
  protectedKey?: Bytes;
}

export function parseJks(data: Uint8Array, password?: string): { entries: JksEntry[]; integrityOk: boolean | null } {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let p = 0;
  const need = (n: number) => {
    if (p + n > data.length) fail("badFormat", { what: "JKS", reason: "truncated" });
  };
  const u32 = () => {
    need(4);
    const v = dv.getUint32(p);
    p += 4;
    return v;
  };
  const u16 = () => {
    need(2);
    const v = dv.getUint16(p);
    p += 2;
    return v;
  };
  const bytes = (n: number) => {
    need(n);
    const b = data.slice(p, p + n) as Bytes;
    p += n;
    return b;
  };
  if (data.length < 12 || u32() !== JKS_MAGIC)
    fail("badFormat", { what: "JKS", reason: "magic 0xFEEDFEED expected (this may be a PKCS#12 keystore)" });
  const ver = u32();
  if (ver !== 2 && ver !== 1) fail("badFormat", { what: "JKS", reason: `unsupported version ${ver}` });
  const count = u32();
  if (count > 10000) fail("tooLarge", { limit: "10,000 entries" });
  const entries: JksEntry[] = [];
  const cert = () => {
    if (ver === 2) {
      const tl = u16();
      bytes(tl);
    }
    return bytes(u32());
  };
  for (let i = 0; i < count; i++) {
    const tag = u32();
    const alias = new TextDecoder().decode(bytes(u16()));
    const hi = u32();
    const lo = u32();
    const created = hi * 4294967296 + lo;
    if (tag === 1) {
      const protectedKey = bytes(u32());
      const n = u32();
      if (n > 1000) fail("tooLarge", { limit: "1,000 certificates" });
      entries.push({ alias, type: "privateKey", created, protectedKey, certs: Array.from({ length: n }, cert) });
    } else if (tag === 2) entries.push({ alias, type: "trustedCert", created, certs: [cert()] });
    else fail("badFormat", { what: "JKS", reason: `unknown entry tag ${tag}` });
  }
  let integrityOk: boolean | null = null;
  const body = data.subarray(0, p);
  const digest = data.subarray(p, p + 20);
  if (password !== undefined && digest.length === 20)
    integrityOk = toHex(sha1(concat(pw16(password), utf8("Mighty Aphrodite"), body))) === toHex(digest);
  return { entries, integrityOk };
}

export function buildJks(entries: JksEntry[], password: string): Bytes {
  const parts: Uint8Array[] = [be32(JKS_MAGIC), be32(2), be32(entries.length)];
  const cert = (c: Uint8Array) => [be16(5), utf8("X.509"), be32(c.length), c];
  for (const e of entries) {
    const a = utf8(e.alias);
    parts.push(
      be32(e.type === "privateKey" ? 1 : 2),
      be16(a.length),
      a,
      be32(Math.floor(e.created / 4294967296)),
      be32(e.created % 4294967296),
    );
    if (e.type === "privateKey") parts.push(be32(e.protectedKey!.length), e.protectedKey!, be32(e.certs.length), ...e.certs.flatMap(cert));
    else parts.push(...cert(e.certs[0]));
  }
  const body = concat(...parts);
  return concat(body, sha1(concat(pw16(password), utf8("Mighty Aphrodite"), body)));
}

/** Sun key protector: PKCS#8 plaintext <-> EncryptedPrivateKeyInfo with the proprietary SHA-1 keystream. */
function keystream(password: string, salt: Uint8Array, len: number): Uint8Array {
  const out = new Uint8Array(len);
  let cur = salt as Uint8Array;
  for (let o = 0; o < len; o += 20) {
    cur = sha1(concat(pw16(password), cur));
    out.set(cur.subarray(0, Math.min(20, len - o)), o);
  }
  return out;
}
export function jksUnprotect(protectedKey: Uint8Array, password: string): Bytes {
  const epki = children(parseDer(protectedKey));
  if (oidString(children(epki[0])[0].value) !== JKS_KEY_OID)
    fail("unsupported", { what: "JKS key protection other than the Sun proprietary scheme" });
  const d = epki[1].value;
  const salt = d.subarray(0, 20);
  const enc = d.subarray(20, d.length - 20);
  const ks = keystream(password, salt, enc.length);
  const plain = enc.map((b, i) => b ^ ks[i]);
  if (toHex(sha1(concat(pw16(password), plain))) !== toHex(d.subarray(d.length - 20))) fail("authFailed");
  return plain as Bytes;
}
export function jksProtect(pkcs8: Uint8Array, password: string, salt: Uint8Array): Bytes {
  const ks = keystream(password, salt, pkcs8.length);
  const enc = pkcs8.map((b, i) => b ^ ks[i]);
  const data = concat(salt, enc, sha1(concat(pw16(password), pkcs8)));
  const algId = concat(Uint8Array.of(0x06, 0x0a, 0x2b, 0x06, 0x01, 0x04, 0x01, 0x2a, 0x02, 0x11, 0x01, 0x01), Uint8Array.of(0x05, 0x00));
  const wrapLen = (tag: number, body: Uint8Array) =>
    concat(
      Uint8Array.of(tag),
      body.length < 128
        ? Uint8Array.of(body.length)
        : body.length < 256
          ? Uint8Array.of(0x81, body.length)
          : Uint8Array.of(0x82, body.length >> 8, body.length & 255),
      body,
    );
  return wrapLen(0x30, concat(wrapLen(0x30, algId), wrapLen(0x04, data)));
}

export { toBase64, toPem };
