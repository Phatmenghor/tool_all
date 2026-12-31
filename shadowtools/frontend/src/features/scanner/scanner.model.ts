/* Request and response types of the public scanner API (docs/api/scan.md). */
type ScanMethod = "GET" | "HEAD";

export interface HttpScanRequest {
  url: string;
  method?: ScanMethod;
  followRedirects?: boolean;
  maxRedirects?: number;
  headers?: Record<string, string>;
  includeBody?: boolean;
  bodyLimit?: number;
}

export interface ScanTiming {
  dnsMs: number;
  connectMs: number;
  tlsMs: number;
  ttfbMs?: number;
  totalMs: number;
}

interface HeaderPair {
  name: string;
  value: string;
}

interface HttpHop {
  index: number;
  url: string;
  method: string;
  status: number | null;
  location: string | null;
  remoteAddress: string | null;
  tlsProtocol: string | null;
  blocked: boolean;
  blockReason: string | null;
  error?: string | null;
  timing: ScanTiming;
}

type HttpOutcome =
  | "OK"
  | "REDIRECT_BLOCKED"
  | "TOO_MANY_REDIRECTS"
  | "REDIRECT_INVALID"
  | "DNS_FAILED"
  | "CONNECT_FAILED"
  | "TLS_FAILED"
  | "TIMEOUT"
  | "RESPONSE_INVALID";

export interface HttpScanResult {
  outcome: HttpOutcome;
  finalUrl: string | null;
  status: number | null;
  statusText: string | null;
  protocol: string | null;
  http2Supported: boolean | null;
  http3Advertised: boolean;
  altSvc: string | null;
  remoteAddress: string | null;
  tlsProtocol: string | null;
  headers: HeaderPair[];
  contentType: string | null;
  contentEncoding: string | null;
  contentLength: number | null;
  bodyBytes: number;
  bodyTruncated: boolean;
  bodySample: string | null;
  timing: ScanTiming | null;
  redirectCount: number;
  hops: HttpHop[];
  totalMs: number;
}

export interface TlsScanRequest {
  host: string;
  port?: number;
  checkProtocols?: boolean;
  checkCiphers?: boolean;
  checkHsts?: boolean;
}

interface CertSan {
  type: string;
  value: string;
}

export interface CertInfo {
  index: number;
  role: string;
  subject: string;
  issuer: string;
  serialNumber: string;
  notBefore: string;
  notAfter: string;
  daysToExpiry: number;
  expired: boolean;
  selfSigned: boolean;
  isCa: boolean;
  sans: CertSan[];
  keyAlgorithm: string;
  keySize: number;
  signatureAlgorithm: string;
  sha256Fingerprint: string;
  ocspUrls: string[];
  crlUrls: string[];
  caIssuerUrls: string[];
}

interface CipherInfo {
  name: string;
  forwardSecrecy: boolean;
}

interface HstsInfo {
  checked: boolean;
  present: boolean;
  header: string | null;
  maxAgeSeconds: number | null;
  includeSubDomains: boolean;
  preload: boolean;
}

type TlsOutcome = "OK" | "DNS_FAILED" | "CONNECT_FAILED" | "TLS_FAILED" | "TIMEOUT";

export interface TlsScanResult {
  outcome: TlsOutcome;
  host: string;
  port: number;
  remoteAddress: string | null;
  negotiated: { protocol: string; cipherSuite: string; alpn: string | null } | null;
  alpn: { offered: string[]; negotiated: string | null; http2: boolean } | null;
  certificates: CertInfo[];
  daysToExpiry: number | null;
  chainComplete: boolean;
  trust: { trusted: boolean; errorCode: string | null; hostnameMatches: boolean } | null;
  protocols: Record<string, boolean | null>;
  ciphers: Record<string, CipherInfo[]>;
  hsts: HstsInfo | null;
  partial: boolean;
  timing: ScanTiming | null;
}

export type DnsType = "A" | "AAAA" | "CNAME" | "MX" | "TXT" | "NS" | "SOA" | "CAA" | "PTR";

export interface DnsScanRequest {
  name: string;
  types?: DnsType[];
}

export interface DnsRecord {
  name: string;
  ttl: number;
  data: string;
  fields: Record<string, unknown>;
}

export type DnsStatus = "OK" | "NODATA" | "NXDOMAIN" | "SERVFAIL" | "REFUSED" | "TIMEOUT" | "ERROR";

interface DnsTypeResult {
  type: DnsType;
  status: DnsStatus;
  records: DnsRecord[];
}

export interface DnsScanResult {
  name: string;
  results: DnsTypeResult[];
  totalMs: number;
}

/** Request-level error codes the scanner returns (data.errorCode). */
export type ScanErrorCode =
  "VALIDATION_ERROR" | "INVALID_TARGET" | "TARGET_NOT_ALLOWED" | "RATE_LIMITED" | "SCAN_BUSY" | "INTERNAL_SERVER_ERROR";

/** A scan request that failed: the stable code, the HTTP status and a readable explanation. */
export interface ScanFailure {
  code: ScanErrorCode | "NETWORK";
  status: number | null;
  reason: string | null;
  message: string;
}
