/* Certificate views from the TLS scan API or from pasted PEM / openssl output, plus the checks that the certificate tools share. */
import type { CertInfo, TlsScanResult } from "@/features/scanner";
import { parseCertificate, pemCertificates } from "./x509";
import { add, type ScanReport } from "./report-model";

export interface CertView {
  index: number;
  role: string;
  subject: string;
  issuer: string;
  serialNumber: string;
  notBefore: string | null;
  notAfter: string | null;
  daysToExpiry: number | null;
  expired: boolean;
  selfSigned: boolean;
  isCa: boolean | null;
  sans: { type: string; value: string }[];
  keyAlgorithm: string | null;
  keySize: number | null;
  signatureAlgorithm: string | null;
  sha256Fingerprint: string | null;
  ocspUrls: string[];
  crlUrls: string[];
  caIssuerUrls: string[];
}

const DAY = 86_400_000;

export const daysUntil = (d: Date | string | null, now = Date.now()): number | null => {
  if (!d) return null;
  const t = typeof d === "string" ? Date.parse(d) : d.getTime();
  return Number.isNaN(t) ? null : Math.floor((t - now) / DAY);
};

export const fromScanCert = (c: CertInfo): CertView => ({
  ...c,
  notBefore: c.notBefore,
  notAfter: c.notAfter,
  keyAlgorithm: c.keyAlgorithm,
  keySize: c.keySize,
  signatureAlgorithm: c.signatureAlgorithm,
  sha256Fingerprint: c.sha256Fingerprint,
});

/** Parse every PEM certificate in the text. Unreadable blocks are reported by count. */
export async function viewsFromPem(text: string, now = Date.now()): Promise<{ views: CertView[]; failed: number }> {
  const ders = pemCertificates(text);
  const views: CertView[] = [];
  let failed = 0;
  for (const [i, der] of ders.entries()) {
    try {
      const x = await parseCertificate(der);
      const days = daysUntil(x.notAfter, now);
      views.push({
        index: i,
        role: i === 0 ? "LEAF" : x.selfSigned ? "ROOT" : "INTERMEDIATE",
        subject: x.subject,
        issuer: x.issuer,
        serialNumber: x.serialNumber,
        notBefore: Number.isNaN(x.notBefore.getTime()) ? null : x.notBefore.toISOString(),
        notAfter: Number.isNaN(x.notAfter.getTime()) ? null : x.notAfter.toISOString(),
        daysToExpiry: days,
        expired: days !== null && days < 0,
        selfSigned: x.selfSigned,
        isCa: x.isCa,
        sans: x.sans,
        keyAlgorithm: x.keyAlgorithm,
        keySize: x.keySize,
        signatureAlgorithm: x.signatureAlgorithm,
        sha256Fingerprint: x.sha256Fingerprint,
        ocspUrls: x.ocspUrls,
        crlUrls: x.crlUrls,
        caIssuerUrls: x.caIssuerUrls,
      });
    } catch {
      failed += 1;
    }
  }
  return { views, failed };
}

export interface SclientFacts {
  protocol: string | null;
  cipher: string | null;
  alpn: string | null;
  verifyCode: string | null;
  chain: {
    subject: string;
    issuer: string;
    sigAlg: string | null;
    keyInfo: string | null;
    notBefore: string | null;
    notAfter: string | null;
  }[];
  notAfter: string | null;
  notBefore: string | null;
  subject: string | null;
  issuer: string | null;
}

/** Read the human lines of `openssl s_client` / `openssl x509 -dates -subject` output. */
export function parseSclient(text: string): SclientFacts {
  const f: SclientFacts = {
    protocol: null,
    cipher: null,
    alpn: null,
    verifyCode: null,
    chain: [],
    notAfter: null,
    notBefore: null,
    subject: null,
    issuer: null,
  };
  const lines = text.replace(/\r/g, "").split("\n");
  let inChain = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!.trim();
    let m: RegExpExecArray | null;
    if ((m = /^(?:New, )?(TLSv[\d.]+|SSLv\d|DTLSv[\d.]+),?/.exec(l)) && /Cipher is/.test(l)) {
      f.protocol = m[1]!;
      f.cipher = /Cipher is (\S+)/.exec(l)?.[1] ?? null;
    }
    if ((m = /^Protocol\s*:\s*(\S+)/.exec(l))) f.protocol = m[1]!;
    if ((m = /^Cipher\s*:\s*(\S+)/.exec(l)) && m[1] !== "0000") f.cipher = m[1]!;
    if ((m = /^ALPN protocol:\s*(\S+)/.exec(l))) f.alpn = m[1]!;
    if ((m = /^Verif(?:y|ication) return code:\s*(.+)$/i.exec(l)) ?? (m = /^Verification:\s*(.+)$/.exec(l))) f.verifyCode = m[1]!;
    if (/^Certificate chain/.test(l)) {
      inChain = true;
      continue;
    }
    if (inChain && /^(Server certificate|---$)/.test(l) && f.chain.length) inChain = false;
    if (inChain && (m = /^\d+ s:(.*)$/.exec(l))) {
      const entry = {
        subject: m[1]!.trim(),
        issuer: "",
        sigAlg: null as string | null,
        keyInfo: null as string | null,
        notBefore: null as string | null,
        notAfter: null as string | null,
      };
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        const n = lines[j]!.trim();
        let k: RegExpExecArray | null;
        if ((k = /^i:(.*)$/.exec(n))) entry.issuer = k[1]!.trim();
        else if ((k = /^a:PKEY:\s*([^,]+),\s*(\d+)\s*\(bit\);\s*sigalg:\s*(\S+)/i.exec(n))) {
          entry.keyInfo = `${k[1]} ${k[2]}`;
          entry.sigAlg = k[3]!;
        } else if ((k = /^v:NotBefore:\s*(.+?);\s*NotAfter:\s*(.+)$/.exec(n))) {
          entry.notBefore = k[1]!;
          entry.notAfter = k[2]!;
        } else if (/^\d+ s:/.test(n) || /^-----BEGIN/.test(n)) break;
      }
      f.chain.push(entry);
    }
    if ((m = /^notAfter=(.+)$/.exec(l))) f.notAfter = m[1]!;
    if ((m = /^notBefore=(.+)$/.exec(l))) f.notBefore = m[1]!;
    if ((m = /^subject=\s*(.+)$/.exec(l))) f.subject = m[1]!;
    if ((m = /^issuer=\s*(.+)$/.exec(l))) f.issuer = m[1]!;
  }
  return f;
}

/** Does a certificate name (with one leading wildcard label) match the host? */
export function nameMatches(pattern: string, host: string): boolean {
  const p = pattern.toLowerCase();
  const h = host.toLowerCase();
  if (p === h) return true;
  if (p.startsWith("*.")) {
    const rest = p.slice(2);
    const dot = h.indexOf(".");
    return dot > 0 && h.slice(dot + 1) === rest;
  }
  return false;
}

export const hostMatches = (v: CertView, host: string): boolean => {
  const names = v.sans.filter((s) => s.type === "DNS" || s.type === "IP").map((s) => s.value);
  if (names.length) return names.some((n) => nameMatches(n, host));
  const cn = /CN\s*=\s*([^,/]+)/.exec(v.subject)?.[1]?.trim();
  return !!cn && nameMatches(cn, host);
};

/** Expiry findings for one certificate (shared by the checker and the expiry tool). */
export function expiryFindings(r: ScanReport, v: CertView, label = "Certificate"): void {
  const d = v.daysToExpiry;
  if (d === null) return;
  const where = `${label} ${v.subject}`;
  const fix =
    "Renew the certificate (for Let's Encrypt: `certbot renew`), then `nginx -t && nginx -s reload`. Automate renewal with a timer and monitor the expiry date.";
  if (d < 0)
    add(r, {
      id: "CERT_EXPIRED",
      severity: "critical",
      title: `${label} expired ${-d} day(s) ago`,
      detail: "Browsers show a full-page warning and API clients refuse the connection.",
      fix,
      evidence: `notAfter ${v.notAfter}`,
    });
  else if (d <= 7)
    add(r, {
      id: "CERT_EXPIRES_7",
      severity: "critical",
      title: `${label} expires in ${d} day(s)`,
      detail: "Renew now: automatic renewal normally runs at 30 days left, so something is not working.",
      fix,
      evidence: where,
    });
  else if (d <= 14)
    add(r, {
      id: "CERT_EXPIRES_14",
      severity: "high",
      title: `${label} expires in ${d} days`,
      detail: "Under two weeks left.",
      fix,
      evidence: where,
    });
  else if (d <= 30)
    add(r, {
      id: "CERT_EXPIRES_30",
      severity: "medium",
      title: `${label} expires in ${d} days`,
      detail: "Under 30 days left; renewal should already have happened with Let's Encrypt.",
      fix,
      evidence: where,
    });
  else
    add(r, {
      id: "CERT_EXPIRY_OK",
      severity: "pass",
      title: `${label} valid for ${d} more days`,
      detail: `Expires ${v.notAfter?.slice(0, 10)}.`,
    });
}

/** Key, signature and name findings for one certificate. */
export function strengthFindings(r: ScanReport, v: CertView): void {
  const sig = (v.signatureAlgorithm ?? "").toLowerCase();
  if (/sha1|md5|md2/.test(sig))
    add(r, {
      id: "CERT_WEAK_SIGNATURE",
      severity: "high",
      title: `Weak signature algorithm (${v.signatureAlgorithm})`,
      detail: "SHA-1 and MD5 signatures are broken and rejected by modern clients.",
      fix: "Reissue the certificate (SHA-256 or better).",
    });
  if (v.keyAlgorithm === "RSA" && v.keySize !== null && v.keySize < 2048)
    add(r, {
      id: "CERT_WEAK_KEY",
      severity: "high",
      title: `RSA key too small (${v.keySize} bits)`,
      detail: "Keys under 2048 bits can be factored and are refused by CAs.",
      fix: "Generate a new 2048-bit (or 3072-bit) RSA key or an ECDSA P-256 key and reissue.",
    });
  else if (v.keySize)
    add(r, {
      id: "CERT_KEY_OK",
      severity: "pass",
      title: `Key ${v.keyAlgorithm} ${v.keySize} bits`,
      detail: "Key strength is acceptable.",
    });
  if (v.role === "LEAF" && v.isCa === true)
    add(r, {
      id: "CERT_LEAF_IS_CA",
      severity: "medium",
      title: "The server certificate is a CA certificate",
      detail: "A leaf certificate should have CA:FALSE.",
      fix: "Issue a normal end-entity certificate.",
    });
  if (v.role === "LEAF" && v.selfSigned)
    add(r, {
      id: "CERT_SELF_SIGNED",
      severity: "high",
      title: "Self-signed certificate",
      detail: "Browsers and clients do not trust it unless it is installed manually.",
      fix: "Use a certificate from a public CA (Let's Encrypt is free) for public sites.",
    });
  if (v.role === "LEAF" && v.sans.length === 0)
    add(r, {
      id: "CERT_NO_SAN",
      severity: "high",
      title: "No Subject Alternative Name",
      detail: "Modern browsers ignore the CN and require SAN entries.",
      fix: "Reissue the certificate with the host names in subjectAltName.",
    });
}

/** The certificate table used by every certificate tool. */
export function certTable(views: CertView[]): ScanReport["tables"][number] {
  return {
    title: "Certificates in the chain",
    columns: ["#", "Role", "Subject", "Issuer", "Valid until", "Days left", "Key", "Signature"],
    rows: views.map((v) => [
      v.index,
      v.role,
      v.subject,
      v.issuer,
      v.notAfter?.slice(0, 10) ?? "",
      v.daysToExpiry,
      v.keyAlgorithm ? `${v.keyAlgorithm} ${v.keySize ?? ""}`.trim() : "",
      v.signatureAlgorithm ?? "",
    ]),
  };
}

export const viewsFromScan = (r: TlsScanResult): CertView[] => r.certificates.map(fromScanCert);

/** Chain order check from subject/issuer links (works for PEM and API data). */
export function chainLinks(views: CertView[]): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  for (let i = 0; i + 1 < views.length; i++) {
    if (views[i]!.issuer !== views[i + 1]!.subject)
      problems.push(
        `Certificate ${i} (${views[i]!.subject}) is not issued by certificate ${i + 1} (${views[i + 1]!.subject}); the issuer is "${views[i]!.issuer}".`,
      );
  }
  return { ok: problems.length === 0, problems };
}
