/* Small BER/DER parser, OID table and X.509 reader shared by the ASN.1, PEM and certificate tools (nothing leaves the tab). */
import { sha256 } from "@noble/hashes/sha2.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { toHex, utf8Lossy } from "./bytes";
import { fail, type Pair } from "./errors";

export interface Asn1Node {
  cls: number; // 0 universal, 1 application, 2 context, 3 private
  constructed: boolean;
  tag: number;
  offset: number;
  headerLen: number;
  /** Content length (for indefinite length: the bytes up to and including nothing of the EOC marker). */
  length: number;
  indefinite: boolean;
  content: Uint8Array;
  children: Asn1Node[];
  depth: number;
}

export interface Asn1Limits {
  maxDepth: number;
  maxNodes: number;
}
export const ASN1_LIMITS: Asn1Limits = { maxDepth: 40, maxNodes: 50_000 };

const ERR_ASN1: Pair = ["Invalid ASN.1 data at byte {pos}: {detail}.", "ទិន្នន័យ ASN.1 មិនត្រឹមត្រូវនៅបៃ {pos}៖ {detail}។"];
const bad = (pos: number, detail: string): never => fail("BAD_ASN1", ERR_ASN1, { pos, detail });

/** Parses all top-level TLVs of the buffer (BER with definite and indefinite lengths, DER). */
export function parseAsn1(data: Uint8Array, limits: Asn1Limits = ASN1_LIMITS): Asn1Node[] {
  const state = { nodes: 0 };
  const out: Asn1Node[] = [];
  let pos = 0;
  while (pos < data.length) {
    const node = readNode(data, pos, data.length, 0, limits, state);
    out.push(node);
    pos = node.offset + node.headerLen + node.length + (node.indefinite ? 2 : 0);
  }
  return out;
}

function readNode(data: Uint8Array, start: number, end: number, depth: number, limits: Asn1Limits, state: { nodes: number }): Asn1Node {
  if (depth > limits.maxDepth) bad(start, `nesting deeper than ${limits.maxDepth}`);
  if (++state.nodes > limits.maxNodes) bad(start, `more than ${limits.maxNodes} elements`);
  let p = start;
  const b0 = data[p++];
  const cls = b0 >> 6;
  const constructed = (b0 & 0x20) !== 0;
  let tag = b0 & 0x1f;
  if (tag === 0x1f) {
    tag = 0;
    let n = 0;
    for (;;) {
      if (p >= end) bad(start, "truncated tag");
      const b = data[p++];
      tag = tag * 128 + (b & 0x7f);
      if (++n > 5 || tag > 0xffffffff) bad(start, "tag number too large");
      if (!(b & 0x80)) break;
    }
  }
  if (p >= end) bad(start, "truncated length");
  const l0 = data[p++];
  let length = 0;
  let indefinite = false;
  if (l0 < 0x80) length = l0;
  else if (l0 === 0x80) {
    if (!constructed) bad(start, "indefinite length on a primitive element");
    indefinite = true;
  } else if (l0 === 0xff) bad(start, "reserved length byte 0xFF");
  else {
    const n = l0 & 0x7f;
    if (n > 4) bad(start, `length uses ${n} bytes (more than 4 is not supported)`);
    if (p + n > end) bad(start, "truncated length");
    for (let i = 0; i < n; i++) length = length * 256 + data[p++];
  }
  const headerLen = p - start;
  const node: Asn1Node = {
    cls,
    constructed,
    tag,
    offset: start,
    headerLen,
    length,
    indefinite,
    content: data.subarray(p, p),
    children: [],
    depth,
  };
  if (indefinite) {
    let q = p;
    for (;;) {
      if (q + 2 > end) bad(start, "indefinite-length element is missing its end-of-contents marker");
      if (data[q] === 0 && data[q + 1] === 0) break;
      const child = readNode(data, q, end, depth + 1, limits, state);
      node.children.push(child);
      q = child.offset + child.headerLen + child.length + (child.indefinite ? 2 : 0);
    }
    node.length = q - p;
    node.content = data.subarray(p, q);
    return node;
  }
  if (p + length > end) bad(start, `length ${length} runs past the end of the data`);
  node.content = data.subarray(p, p + length);
  if (constructed) {
    let q = p;
    while (q < p + length) {
      const child = readNode(data, q, p + length, depth + 1, limits, state);
      node.children.push(child);
      q = child.offset + child.headerLen + child.length + (child.indefinite ? 2 : 0);
    }
  }
  return node;
}

// ---- OIDs ----------------------------------------------------------------------------------------------------------
export function decodeOid(b: Uint8Array): string {
  if (!b.length) return "";
  const arcs: bigint[] = [];
  let v = 0n;
  for (let i = 0; i < b.length; i++) {
    v = (v << 7n) | BigInt(b[i] & 0x7f);
    if (!(b[i] & 0x80)) {
      arcs.push(v);
      v = 0n;
    }
  }
  if (b[b.length - 1] & 0x80 || !arcs.length) fail("BAD_ASN1", ERR_ASN1, { pos: b.length, detail: "truncated OBJECT IDENTIFIER" });
  const first = arcs[0];
  const head = first < 40n ? [0n, first] : first < 80n ? [1n, first - 40n] : [2n, first - 80n];
  return [...head, ...arcs.slice(1)].join(".");
}

export function encodeOid(oid: string): Uint8Array {
  const parts = oid.trim().split(".");
  if (parts.length < 2 || !parts.every((x) => /^\d+$/.test(x))) fail("BAD_OID", ["Invalid OID {oid}.", "OID មិនត្រឹមត្រូវ {oid}។"], { oid });
  const arcs = parts.map((x) => BigInt(x));
  const out: number[] = [];
  const push = (n: bigint) => {
    const tmp = [Number(n & 0x7fn)];
    n >>= 7n;
    while (n > 0n) {
      tmp.unshift(Number(n & 0x7fn) | 0x80);
      n >>= 7n;
    }
    out.push(...tmp);
  };
  push(arcs[0] * 40n + arcs[1]);
  for (const a of arcs.slice(2)) push(a);
  return Uint8Array.from(out);
}

const OIDS =
  "1.2.840.113549.1.1.1 rsaEncryption|1.2.840.113549.1.1.4 md5WithRSAEncryption|1.2.840.113549.1.1.5 sha1WithRSAEncryption|1.2.840.113549.1.1.7 rsaOAEP|1.2.840.113549.1.1.8 mgf1|1.2.840.113549.1.1.10 rsassa-pss|1.2.840.113549.1.1.11 sha256WithRSAEncryption|1.2.840.113549.1.1.12 sha384WithRSAEncryption|1.2.840.113549.1.1.13 sha512WithRSAEncryption|1.2.840.113549.1.1.14 sha224WithRSAEncryption|" +
  "1.2.840.10045.2.1 ecPublicKey|1.2.840.10045.3.1.7 prime256v1 (P-256)|1.3.132.0.34 secp384r1 (P-384)|1.3.132.0.35 secp521r1 (P-521)|1.3.132.0.10 secp256k1|1.2.840.10045.3.1.1 prime192v1|1.2.840.10045.4.1 ecdsa-with-SHA1|1.2.840.10045.4.3.1 ecdsa-with-SHA224|1.2.840.10045.4.3.2 ecdsa-with-SHA256|1.2.840.10045.4.3.3 ecdsa-with-SHA384|1.2.840.10045.4.3.4 ecdsa-with-SHA512|" +
  "1.3.101.110 X25519|1.3.101.111 X448|1.3.101.112 Ed25519|1.3.101.113 Ed448|1.2.840.10040.4.1 dsa|1.2.840.10040.4.3 dsa-with-sha1|1.2.840.113549.1.3.1 dhKeyAgreement|" +
  "1.3.14.3.2.26 sha1|2.16.840.1.101.3.4.2.1 sha256|2.16.840.1.101.3.4.2.2 sha384|2.16.840.1.101.3.4.2.3 sha512|2.16.840.1.101.3.4.2.4 sha224|2.16.840.1.101.3.4.2.8 sha3-256|1.2.840.113549.2.5 md5|1.2.840.113549.2.7 hmacWithSHA1|1.2.840.113549.2.9 hmacWithSHA256|" +
  "2.5.4.3 commonName (CN)|2.5.4.4 surname (SN)|2.5.4.5 serialNumber|2.5.4.6 countryName (C)|2.5.4.7 localityName (L)|2.5.4.8 stateOrProvinceName (ST)|2.5.4.9 streetAddress|2.5.4.10 organizationName (O)|2.5.4.11 organizationalUnitName (OU)|2.5.4.12 title|2.5.4.42 givenName (GN)|2.5.4.17 postalCode|2.5.4.97 organizationIdentifier|2.5.4.15 businessCategory|1.2.840.113549.1.9.1 emailAddress|0.9.2342.19200300.100.1.25 domainComponent (DC)|0.9.2342.19200300.100.1.1 userId (UID)|1.3.6.1.4.1.311.60.2.1.3 jurisdictionCountry|1.3.6.1.4.1.311.60.2.1.2 jurisdictionState|" +
  "2.5.29.9 subjectDirectoryAttributes|2.5.29.14 subjectKeyIdentifier|2.5.29.15 keyUsage|2.5.29.16 privateKeyUsagePeriod|2.5.29.17 subjectAltName|2.5.29.18 issuerAltName|2.5.29.19 basicConstraints|2.5.29.30 nameConstraints|2.5.29.31 cRLDistributionPoints|2.5.29.32 certificatePolicies|2.5.29.33 policyMappings|2.5.29.35 authorityKeyIdentifier|2.5.29.36 policyConstraints|2.5.29.37 extKeyUsage|2.5.29.54 inhibitAnyPolicy|2.5.29.20 cRLNumber|2.5.29.21 cRLReason|1.3.6.1.5.5.7.1.1 authorityInfoAccess|1.3.6.1.5.5.7.1.11 subjectInfoAccess|1.3.6.1.4.1.11129.2.4.2 signedCertificateTimestampList (CT SCT)|1.3.6.1.4.1.11129.2.4.3 ctPoison|2.5.29.32.0 anyPolicy|2.23.140.1.2.1 domain-validated (DV)|2.23.140.1.2.2 organization-validated (OV)|2.23.140.1.1 extended-validation (EV)|" +
  "1.3.6.1.5.5.7.3.1 serverAuth|1.3.6.1.5.5.7.3.2 clientAuth|1.3.6.1.5.5.7.3.3 codeSigning|1.3.6.1.5.5.7.3.4 emailProtection|1.3.6.1.5.5.7.3.8 timeStamping|1.3.6.1.5.5.7.3.9 OCSPSigning|2.5.29.37.0 anyExtendedKeyUsage|1.3.6.1.5.5.7.48.1 ocsp|1.3.6.1.5.5.7.48.2 caIssuers|1.3.6.1.5.5.7.2.1 cps|1.3.6.1.5.5.7.2.2 unotice|1.3.6.1.4.1.311.20.2.3 msUPN|1.3.6.1.4.1.311.10.3.3 msSGC|" +
  "1.2.840.113549.1.7.1 data|1.2.840.113549.1.7.2 signedData|1.2.840.113549.1.7.3 envelopedData|1.2.840.113549.1.7.6 encryptedData|1.2.840.113549.1.9.3 contentType|1.2.840.113549.1.9.4 messageDigest|1.2.840.113549.1.9.5 signingTime|1.2.840.113549.1.9.14 extensionRequest|1.2.840.113549.1.9.20 friendlyName|1.2.840.113549.1.9.21 localKeyId|1.2.840.113549.1.9.7 challengePassword|1.2.840.113549.1.9.16.1.4 timestampToken (id-ct-TSTInfo)|" +
  "1.2.840.113549.1.5.12 pbkdf2|1.2.840.113549.1.5.13 pbes2|1.2.840.113549.1.12.1.3 pbeWithSHAAnd3-KeyTripleDES-CBC|1.2.840.113549.1.12.10.1.1 keyBag|1.2.840.113549.1.12.10.1.2 pkcs8ShroudedKeyBag|1.2.840.113549.1.12.10.1.3 certBag|2.16.840.1.101.3.4.1.2 aes128-CBC|2.16.840.1.101.3.4.1.42 aes256-CBC|2.16.840.1.101.3.4.1.6 aes128-GCM|2.16.840.1.101.3.4.1.46 aes256-GCM|1.2.840.113549.3.7 des-EDE3-CBC|" +
  "1.3.6.1.5.5.7.1.24 tlsFeature (OCSP must-staple)|1.3.6.1.4.1.311.2.1.4 spcIndirectDataContent|2.16.840.1.113730.1.1 netscapeCertType|1.2.840.113635.100.6.1.2 appleCodeSigning";
const OID_NAMES = new Map<string, string>(OIDS.split("|").map((e) => [e.slice(0, e.indexOf(" ")), e.slice(e.indexOf(" ") + 1)]));
export const oidName = (oid: string): string | undefined => OID_NAMES.get(oid);
export const OID_COUNT = OID_NAMES.size;

// ---- Value rendering -----------------------------------------------------------------------------------------------
const UNIVERSAL: Record<number, string> = {
  0: "EOC",
  1: "BOOLEAN",
  2: "INTEGER",
  3: "BIT STRING",
  4: "OCTET STRING",
  5: "NULL",
  6: "OBJECT IDENTIFIER",
  7: "ObjectDescriptor",
  8: "EXTERNAL",
  9: "REAL",
  10: "ENUMERATED",
  11: "EMBEDDED PDV",
  12: "UTF8String",
  13: "RELATIVE-OID",
  16: "SEQUENCE",
  17: "SET",
  18: "NumericString",
  19: "PrintableString",
  20: "T61String",
  21: "VideotexString",
  22: "IA5String",
  23: "UTCTime",
  24: "GeneralizedTime",
  25: "GraphicString",
  26: "VisibleString",
  27: "GeneralString",
  28: "UniversalString",
  30: "BMPString",
};
export function tagName(n: Asn1Node): string {
  if (n.cls === 0) return UNIVERSAL[n.tag] ?? `UNIVERSAL ${n.tag}`;
  return `[${["UNIVERSAL", "APPLICATION", "", "PRIVATE"][n.cls] ? ["UNIVERSAL", "APPLICATION", "", "PRIVATE"][n.cls] + " " : ""}${n.tag}]`;
}

export function intValue(b: Uint8Array): bigint {
  if (!b.length) return 0n;
  let v = 0n;
  for (const x of b) v = (v << 8n) | BigInt(x);
  return b[0] & 0x80 ? v - (1n << BigInt(8 * b.length)) : v;
}

export const bitLength = (b: Uint8Array): number => {
  let i = 0;
  while (i < b.length && b[i] === 0) i++;
  return i === b.length ? 0 : (b.length - i) * 8 - Math.clz32(b[i]) + 24;
};

function decodeBmp(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]);
  return s;
}

export function parseAsn1Time(s: string): string | null {
  const m = /^(\d{2}|\d{4})(\d{2})(\d{2})(\d{2})(\d{2})?(\d{2})?(?:\.\d+)?(Z|[+-]\d{4})?$/.exec(s);
  if (!m) return null;
  let y = m[1];
  if (y.length === 2) y = (Number(y) >= 50 ? "19" : "20") + y;
  const tz = !m[7] || m[7] === "Z" ? "Z" : `${m[7].slice(0, 3)}:${m[7].slice(3)}`;
  return `${y}-${m[2]}-${m[3]}T${m[4]}:${m[5] ?? "00"}:${m[6] ?? "00"}${tz}`;
}

const STRING_TAGS = new Set([12, 18, 19, 20, 21, 22, 25, 26, 27]);
const printable = (s: string): boolean => /^[\x20-\x7e\u00a0-\uffff]*$/u.test(s);

/** Human-readable value of a primitive node (empty for constructed). */
export function describeValue(n: Asn1Node): string {
  const c = n.content;
  if (n.constructed) return "";
  if (n.cls !== 0) return c.length ? `${toHex(c.subarray(0, 32), " ")}${c.length > 32 ? " …" : ""}` : "";
  switch (n.tag) {
    case 1:
      return c.length === 1 ? (c[0] ? "TRUE" : "FALSE") : `invalid (${c.length} bytes)`;
    case 2:
    case 10: {
      const v = intValue(c);
      const s = v.toString();
      return s.length > 40
        ? `${s.slice(0, 20)}… (${c.length} bytes, 0x${toHex(c.subarray(0, 16))}…)`
        : `${s}${v > 255n || v < 0n ? ` (0x${(v < 0n ? -v : v).toString(16)})` : ""}`;
    }
    case 3:
      return c.length
        ? `${(c.length - 1) * 8 - c[0]} bits${c[0] ? `, ${c[0]} unused` : ""}: ${toHex(c.subarray(1, 25), " ")}${c.length > 25 ? " …" : ""}`
        : "empty";
    case 4: {
      const txt = utf8Lossy(c.subarray(0, 40));
      return `${c.length} bytes: ${toHex(c.subarray(0, 24), " ")}${c.length > 24 ? " …" : ""}${c.length && printable(txt) && c.length <= 40 && !/\ufffd/.test(txt) ? ` "${txt}"` : ""}`;
    }
    case 5:
      return "";
    case 6: {
      const o = decodeOid(c);
      const nm = oidName(o);
      return nm ? `${o} (${nm})` : o;
    }
    case 13:
      return decodeOid(Uint8Array.of(0x28, ...c))
        .split(".")
        .slice(2)
        .join(".");
    case 23:
    case 24: {
      const s = utf8Lossy(c);
      const iso = parseAsn1Time(s);
      return iso ? `${s} (${iso})` : s;
    }
    case 30:
      return JSON.stringify(decodeBmp(c));
    case 28:
      return `${c.length / 4} characters`;
    default:
      return STRING_TAGS.has(n.tag) ? JSON.stringify(utf8Lossy(c)) : c.length ? toHex(c.subarray(0, 32), " ") : "";
  }
}

/** Tries to read OCTET/BIT STRING content as nested DER; returns the nodes when the whole content parses cleanly. */
export function peekNested(n: Asn1Node): Asn1Node[] | null {
  if (n.cls !== 0 || n.constructed || (n.tag !== 4 && n.tag !== 3)) return null;
  const inner = n.tag === 3 ? n.content.subarray(1) : n.content;
  if (inner.length < 2 || (n.tag === 3 && n.content[0] !== 0)) return null;
  const first = inner[0];
  if (!(
    first === 0x30 ||
    first === 0x31 ||
    (first & 0xe0) === 0xa0 ||
    first === 0x02 ||
    first === 0x06 ||
    first === 0x04 ||
    first === 0x03
  ))
    return null;
  try {
    const nodes = parseAsn1(inner, { maxDepth: 10, maxNodes: 2000 });
    const base = n.offset + n.headerLen + (n.tag === 3 ? 1 : 0);
    shift(nodes, base, n.depth + 1);
    return nodes;
  } catch {
    return null;
  }
}
function shift(nodes: Asn1Node[], base: number, depth: number): void {
  for (const x of nodes) {
    x.offset += base;
    x.depth += depth;
    shift(x.children, base, depth);
  }
}

export interface FlatRow {
  depth: number;
  offset: number;
  headerLen: number;
  length: number;
  tag: string;
  value: string;
  constructed: boolean;
  nested: boolean;
}

/** Flattens a tree into rows (pre-order); `peek` descends into OCTET/BIT STRINGs that hold valid DER. */
export function flatten(nodes: Asn1Node[], peek: boolean, out: FlatRow[] = []): FlatRow[] {
  for (const n of nodes) {
    const nested = peek ? peekNested(n) : null;
    out.push({
      depth: n.depth,
      offset: n.offset,
      headerLen: n.headerLen,
      length: n.length,
      tag: tagName(n) + (n.indefinite ? " (indefinite)" : ""),
      value: describeValue(n),
      constructed: n.constructed,
      nested: !!nested,
    });
    flatten(n.children, peek, out);
    if (nested) flatten(nested, peek, out);
  }
  return out;
}

export function treeText(rows: FlatRow[]): string {
  return rows
    .map(
      (r) =>
        `${String(r.offset).padStart(5)}:${String(r.headerLen).padStart(2)}+${String(r.length).padEnd(5)}${"  ".repeat(r.depth)}${r.tag}${r.nested ? " (encapsulated)" : ""}${r.value ? `  ${r.value}` : ""}`,
    )
    .join("\n");
}

// ---- X.509 ---------------------------------------------------------------------------------------------------------
const SHORT: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.5": "serialNumber",
  "2.5.4.9": "street",
  "2.5.4.4": "SN",
  "2.5.4.42": "GN",
  "1.2.840.113549.1.9.1": "emailAddress",
  "0.9.2342.19200300.100.1.25": "DC",
  "0.9.2342.19200300.100.1.1": "UID",
};

function strOf(n: Asn1Node): string {
  return n.tag === 30 ? decodeBmp(n.content) : n.tag === 28 ? "" : utf8Lossy(n.content);
}

function nameText(n: Asn1Node): string {
  const parts: string[] = [];
  for (const rdn of n.children)
    parts.push(
      rdn.children
        .map((atv) => {
          const oid = decodeOid(atv.children[0]?.content ?? new Uint8Array());
          return `${SHORT[oid] ?? oidName(oid)?.replace(/ .*/, "") ?? oid}=${atv.children[1] ? strOf(atv.children[1]) : ""}`;
        })
        .join("+"),
    );
  return parts.join(", ");
}

const KEY_USAGE = [
  "digitalSignature",
  "nonRepudiation",
  "keyEncipherment",
  "dataEncipherment",
  "keyAgreement",
  "keyCertSign",
  "cRLSign",
  "encipherOnly",
  "decipherOnly",
];

function ipText(b: Uint8Array): string {
  if (b.length === 4) return Array.from(b).join(".");
  if (b.length === 16) return Array.from({ length: 8 }, (_, i) => ((b[2 * i] << 8) | b[2 * i + 1]).toString(16)).join(":");
  return toHex(b);
}

function generalName(n: Asn1Node): string {
  switch (n.tag) {
    case 1:
      return `email:${utf8Lossy(n.content)}`;
    case 2:
      return `DNS:${utf8Lossy(n.content)}`;
    case 6:
      return `URI:${utf8Lossy(n.content)}`;
    case 7:
      return `IP:${ipText(n.content)}`;
    case 4:
      return `dirName:${n.children[0] ? nameText(n.children[0]) : ""}`;
    case 8:
      return `RID:${decodeOid(n.content)}`;
    default:
      return `other[${n.tag}]:${toHex(n.content)}`;
  }
}

function extensionValue(oid: string, ext: Uint8Array): unknown {
  let inner: Asn1Node | undefined;
  try {
    inner = parseAsn1(ext)[0];
  } catch {
    return `0x${toHex(ext)}`;
  }
  if (!inner) return "";
  try {
    switch (oid) {
      case "2.5.29.19": {
        const ca = inner.children.find((c) => c.tag === 1);
        const pl = inner.children.find((c) => c.tag === 2);
        return `CA=${ca ? ca.content[0] !== 0 : false}${pl ? `, pathLen=${intValue(pl.content)}` : ""}`;
      }
      case "2.5.29.15": {
        const bits = inner.content.subarray(1);
        return KEY_USAGE.filter((_, i) => (bits[i >> 3] ?? 0) & (0x80 >> (i & 7)));
      }
      case "2.5.29.37":
        return inner.children.map((c) => oidName(decodeOid(c.content)) ?? decodeOid(c.content));
      case "2.5.29.17":
      case "2.5.29.18":
        return inner.children.map(generalName);
      case "2.5.29.14":
        return toHex(inner.content, ":");
      case "2.5.29.35": {
        const k = inner.children.find((c) => c.tag === 0 && c.cls === 2);
        return k ? `keyid:${toHex(k.content, ":")}` : "";
      }
      case "2.5.29.31":
        return flatten([inner], false)
          .filter((r) => r.value.startsWith('"http') || r.value.startsWith('"ldap'))
          .map((r) => r.value.replace(/"/g, ""));
      case "1.3.6.1.5.5.7.1.1":
        return inner.children.map(
          (ad) => `${oidName(decodeOid(ad.children[0].content)) ?? decodeOid(ad.children[0].content)}: ${generalName(ad.children[1])}`,
        );
      case "2.5.29.32":
        return inner.children.map((p) => oidName(decodeOid(p.children[0].content)) ?? decodeOid(p.children[0].content));
      default:
        return `0x${toHex(ext.subarray(0, 64))}${ext.length > 64 ? "…" : ""}`;
    }
  } catch {
    return `0x${toHex(ext.subarray(0, 64))}`;
  }
}

export interface CertInfo {
  version: number;
  serialNumber: string;
  signatureAlgorithm: string;
  issuer: string;
  subject: string;
  notBefore: string;
  notAfter: string;
  publicKeyAlgorithm: string;
  publicKeyDetail: string;
  publicKeyBits: number;
  selfSigned: boolean;
  isCa: boolean;
  keyUsage: string[];
  extKeyUsage: string[];
  subjectAltNames: string[];
  extensions: { oid: string; name: string; critical: boolean; value: unknown }[];
  sha256Fingerprint: string;
  sha1Fingerprint: string;
}

const toBytesHex = (b: Uint8Array): string => toHex(b, ":", true);

/** Reads an X.509 certificate from DER bytes. */
export function readCertificate(der: Uint8Array): CertInfo {
  const notCert = (): never =>
    fail("BAD_CERT", ["This is not a valid X.509 certificate: {detail}.", "នេះមិនមែនជាវិញ្ញាបនបត្រ X.509 ត្រឹមត្រូវទេ៖ {detail}។"], {
      detail: "unexpected structure",
    });
  const top = parseAsn1(der, { maxDepth: 12, maxNodes: 4000 });
  const cert = top[0];
  if (top.length !== 1 || !cert || cert.tag !== 16 || cert.children.length !== 3) return notCert();
  const [tbs, sigAlg] = cert.children;
  let i = 0;
  let version = 1;
  if (tbs.children[0]?.cls === 2 && tbs.children[0].tag === 0) {
    version = Number(intValue(tbs.children[0].children[0].content)) + 1;
    i = 1;
  }
  const c = tbs.children;
  if (c.length < i + 6) return notCert();
  const serial = c[i];
  const issuer = c[i + 2];
  const validity = c[i + 3];
  const subject = c[i + 4];
  const spki = c[i + 5];
  if (serial.tag !== 2 || validity.children.length !== 2 || spki.children.length !== 2) return notCert();
  const algOid = decodeOid(spki.children[0].children[0].content);
  const keyBits = spki.children[1].content.subarray(1);
  let bits = 0;
  let detail = "";
  if (algOid === "1.2.840.113549.1.1.1") {
    const rsa = parseAsn1(keyBits, { maxDepth: 4, maxNodes: 10 })[0];
    bits = bitLength(rsa.children[0].content);
    detail = `RSA ${bits} bits, e=${intValue(rsa.children[1].content)}`;
  } else if (algOid === "1.2.840.10045.2.1") {
    const curve = decodeOid(spki.children[0].children[1]?.content ?? new Uint8Array());
    bits = (keyBits.length - 1) * 4;
    detail = `EC ${oidName(curve) ?? curve}`;
  } else {
    bits = keyBits.length * 8;
    detail = oidName(algOid) ?? algOid;
  }
  const exts: CertInfo["extensions"] = [];
  const extWrap = c.slice(i + 6).find((x) => x.cls === 2 && x.tag === 3);
  for (const e of extWrap?.children[0]?.children ?? []) {
    const oid = decodeOid(e.children[0].content);
    const crit = e.children[1].tag === 1 && e.children[1].content[0] !== 0;
    const val = e.children[e.children.length - 1].content;
    exts.push({ oid, name: oidName(oid) ?? "unknown", critical: crit, value: extensionValue(oid, val) });
  }
  const ext = (oid: string) => exts.find((e) => e.oid === oid)?.value;
  const when = (n: Asn1Node) => parseAsn1Time(utf8Lossy(n.content)) ?? utf8Lossy(n.content);
  const sigOid = decodeOid(sigAlg.children[0].content);
  const issuerText = nameText(issuer);
  const subjectText = nameText(subject);
  return {
    version,
    serialNumber: toBytesHex(serial.content),
    signatureAlgorithm: oidName(sigOid) ?? sigOid,
    issuer: issuerText,
    subject: subjectText,
    notBefore: when(validity.children[0]),
    notAfter: when(validity.children[1]),
    publicKeyAlgorithm: oidName(algOid) ?? algOid,
    publicKeyDetail: detail,
    publicKeyBits: bits,
    selfSigned: issuerText === subjectText,
    isCa: String(ext("2.5.29.19") ?? "").startsWith("CA=true"),
    keyUsage: (ext("2.5.29.15") as string[]) ?? [],
    extKeyUsage: (ext("2.5.29.37") as string[]) ?? [],
    subjectAltNames: (ext("2.5.29.17") as string[]) ?? [],
    extensions: exts,
    sha256Fingerprint: toBytesHex(sha256(der)),
    sha1Fingerprint: toBytesHex(sha1(der)),
  };
}
