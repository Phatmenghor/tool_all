/* Minimal X.509 reader (PEM -> DER -> the fields a certificate checker needs). Runs in the browser; the certificate never leaves it. */
export interface X509Info {
  subject: string;
  issuer: string;
  serialNumber: string;
  notBefore: Date;
  notAfter: Date;
  sans: { type: string; value: string }[];
  keyAlgorithm: string;
  keySize: number | null;
  signatureAlgorithm: string;
  isCa: boolean | null;
  selfSigned: boolean;
  sha256Fingerprint: string;
  ocspUrls: string[];
  caIssuerUrls: string[];
  crlUrls: string[];
}

interface Tlv {
  tag: number;
  start: number;
  hdr: number;
  len: number;
}

const OIDS: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.5": "serialNumber",
  "1.2.840.113549.1.1.1": "RSA",
  "1.2.840.10045.2.1": "EC",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  "1.2.840.113549.1.1.5": "sha1WithRSAEncryption",
  "1.2.840.113549.1.1.11": "sha256WithRSAEncryption",
  "1.2.840.113549.1.1.12": "sha384WithRSAEncryption",
  "1.2.840.113549.1.1.13": "sha512WithRSAEncryption",
  "1.2.840.113549.1.1.4": "md5WithRSAEncryption",
  "1.2.840.113549.1.1.10": "RSASSA-PSS",
  "1.2.840.10045.4.3.2": "ecdsa-with-SHA256",
  "1.2.840.10045.4.3.3": "ecdsa-with-SHA384",
  "1.2.840.10045.4.3.4": "ecdsa-with-SHA512",
  "1.2.840.10045.4.1": "ecdsa-with-SHA1",
};
const CURVES: Record<string, number> = { "1.2.840.10045.3.1.7": 256, "1.3.132.0.34": 384, "1.3.132.0.35": 521 };

const rd = (b: Uint8Array, p: number): Tlv => {
  const tag = b[p]!;
  let len = b[p + 1]!;
  let hdr = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[p + 2 + i]!;
    hdr = 2 + n;
  }
  return { tag, start: p, hdr, len };
};

const children = (b: Uint8Array, t: Tlv): Tlv[] => {
  const out: Tlv[] = [];
  let p = t.start + t.hdr;
  const end = p + t.len;
  while (p < end) {
    const c = rd(b, p);
    out.push(c);
    p = c.start + c.hdr + c.len;
  }
  return out;
};

const content = (b: Uint8Array, t: Tlv) => b.subarray(t.start + t.hdr, t.start + t.hdr + t.len);

function oid(b: Uint8Array, t: Tlv): string {
  const c = content(b, t);
  const parts: number[] = [Math.floor(c[0]! / 40), c[0]! % 40];
  let v = 0;
  for (let i = 1; i < c.length; i++) {
    v = v * 128 + (c[i]! & 0x7f);
    if (!(c[i]! & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join(".");
}

const text = (b: Uint8Array, t: Tlv): string => {
  const c = content(b, t);
  if (t.tag === 0x1e) {
    let s = "";
    for (let i = 0; i + 1 < c.length; i += 2) s += String.fromCharCode(c[i]! * 256 + c[i + 1]!);
    return s;
  }
  return new TextDecoder(t.tag === 0x0c ? "utf-8" : "latin1").decode(c);
};

function time(b: Uint8Array, t: Tlv): Date {
  const s = new TextDecoder().decode(content(b, t));
  const m = t.tag === 0x17 ? /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/.exec(s) : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/.exec(s);
  if (!m) return new Date(NaN);
  let y = Number(m[1]);
  if (t.tag === 0x17) y += y >= 50 ? 1900 : 2000;
  return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
}

function name(b: Uint8Array, t: Tlv): string {
  const parts: string[] = [];
  for (const rdn of children(b, t)) {
    for (const atv of children(b, rdn)) {
      const [o, v] = children(b, atv);
      if (o && v) parts.push(`${OIDS[oid(b, o)] ?? oid(b, o)}=${text(b, v)}`);
    }
  }
  return parts.join(", ");
}

const hex = (c: Uint8Array) => Array.from(c, (x) => x.toString(16).padStart(2, "0")).join("");

/** Extract every PEM CERTIFICATE block from text as DER bytes. */
export function pemCertificates(textIn: string): Uint8Array[] {
  const out: Uint8Array[] = [];
  const re = /-----BEGIN (?:TRUSTED |X509 )?CERTIFICATE-----([\s\S]*?)-----END (?:TRUSTED |X509 )?CERTIFICATE-----/g;
  for (const m of textIn.matchAll(re)) {
    const b64 = m[1]!.replace(/[^A-Za-z0-9+/=]/g, "");
    try {
      const bin = atob(b64);
      out.push(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
    } catch {
      /* skip a damaged block */
    }
  }
  return out;
}

/** Parse one DER certificate. Throws when it is not a certificate. */
export async function parseCertificate(der: Uint8Array): Promise<X509Info> {
  const top = rd(der, 0);
  if (top.tag !== 0x30) throw new Error("Not a DER certificate");
  const [tbs, sigAlg] = children(der, top);
  if (!tbs || !sigAlg) throw new Error("Truncated certificate");
  const f = children(der, tbs);
  let i = 0;
  if (f[0]!.tag === 0xa0) i = 1;
  const serial = f[i]!;
  const issuer = f[i + 2]!;
  const validity = f[i + 3]!;
  const subject = f[i + 4]!;
  const spki = f[i + 5]!;
  const [nb, na] = children(der, validity);
  const spkiKids = children(der, spki);
  const algId = children(der, spkiKids[0]!);
  const keyOid = oid(der, algId[0]!);
  let keySize: number | null = null;
  if (keyOid === "1.2.840.113549.1.1.1") {
    const bits = content(der, spkiKids[1]!).subarray(1);
    const rsa = rd(bits, 0);
    const mod = children(bits, rsa)[0]!;
    const m = content(bits, mod);
    keySize = (m.length - (m[0] === 0 ? 1 : 0)) * 8;
  } else if (keyOid === "1.2.840.10045.2.1" && algId[1]) keySize = CURVES[oid(der, algId[1])] ?? null;
  else if (keyOid === "1.3.101.112") keySize = 256;
  const info: X509Info = {
    subject: name(der, subject),
    issuer: name(der, issuer),
    serialNumber: hex(content(der, serial)).replace(/^0+(?=.)/, ""),
    notBefore: time(der, nb!),
    notAfter: time(der, na!),
    sans: [],
    keyAlgorithm: OIDS[keyOid] ?? keyOid,
    keySize,
    signatureAlgorithm: OIDS[oid(der, children(der, sigAlg)[0]!)] ?? oid(der, children(der, sigAlg)[0]!),
    isCa: null,
    selfSigned: false,
    sha256Fingerprint: "",
    ocspUrls: [],
    caIssuerUrls: [],
    crlUrls: [],
  };
  info.selfSigned = info.subject === info.issuer;
  const ext = f.find((x) => x.tag === 0xa3);
  if (ext) {
    for (const e of children(der, children(der, ext)[0]!)) {
      const kids = children(der, e);
      const id = oid(der, kids[0]!);
      const val = kids[kids.length - 1]!;
      const inner = content(der, val);
      if (id === "2.5.29.17") {
        const seq = rd(inner, 0);
        for (const g of children(inner, seq)) {
          const v = new TextDecoder("latin1").decode(content(inner, g));
          if (g.tag === 0x82) info.sans.push({ type: "DNS", value: v });
          else if (g.tag === 0x87) {
            const c = content(inner, g);
            info.sans.push({
              type: "IP",
              value:
                c.length === 4
                  ? Array.from(c).join(".")
                  : Array.from({ length: c.length / 2 }, (_, k) => ((c[2 * k]! << 8) | c[2 * k + 1]!).toString(16)).join(":"),
            });
          } else if (g.tag === 0x81) info.sans.push({ type: "EMAIL", value: v });
        }
      } else if (id === "2.5.29.19") {
        const seq = rd(inner, 0);
        const k = children(inner, seq);
        info.isCa = k.length > 0 && k[0]!.tag === 0x01 && content(inner, k[0]!)[0] !== 0;
      } else if (id === "1.3.6.1.5.5.7.1.1") {
        const seq = rd(inner, 0);
        for (const ad of children(inner, seq)) {
          const [m, loc] = children(inner, ad);
          if (!m || !loc) continue;
          const url = new TextDecoder("latin1").decode(content(inner, loc));
          const mo = oid(inner, m);
          if (mo === "1.3.6.1.5.5.7.48.1") info.ocspUrls.push(url);
          else if (mo === "1.3.6.1.5.5.7.48.2") info.caIssuerUrls.push(url);
        }
      } else if (id === "2.5.29.31") {
        const urls = new TextDecoder("latin1").decode(inner).match(/https?:\/\/[\x21-\x7e]+/g);
        if (urls) info.crlUrls.push(...urls);
      }
    }
  }
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", der.slice(0, top.hdr + top.len)));
    info.sha256Fingerprint = Array.from(digest, (x) => x.toString(16).padStart(2, "0").toUpperCase()).join(":");
  }
  return info;
}
