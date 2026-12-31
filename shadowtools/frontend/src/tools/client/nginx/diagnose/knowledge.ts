/* Bundled reference data: HTTP status codes, common header notes, MIME types by extension and nginx versions with known advisories. No network needed. */

export const STATUS_INFO: Record<number, [string, string]> = {
  100: ["Continue", "The client may send the request body."],
  101: ["Switching Protocols", "WebSocket or HTTP upgrade accepted."],
  200: ["OK", "Success."],
  201: ["Created", "A resource was created (POST/PUT)."],
  202: ["Accepted", "Accepted for asynchronous processing."],
  204: ["No Content", "Success without a body."],
  206: ["Partial Content", "A byte range was served (video seeking, resumed downloads)."],
  301: ["Moved Permanently", "Permanent redirect; browsers and search engines cache it."],
  302: ["Found", "Temporary redirect."],
  303: ["See Other", "Redirect to a GET after a POST."],
  304: ["Not Modified", "The cached copy is still valid (conditional request)."],
  307: ["Temporary Redirect", "Temporary redirect that keeps the method."],
  308: ["Permanent Redirect", "Permanent redirect that keeps the method."],
  400: ["Bad Request", "Malformed request: bad syntax, oversized header, invalid cookie."],
  401: ["Unauthorized", "Authentication needed or failed."],
  403: ["Forbidden", "Refused: permissions, allow/deny rule, missing index, WAF."],
  404: ["Not Found", "No such resource: wrong path, root/alias mistake, missing try_files."],
  405: ["Method Not Allowed", "The method is not accepted for this URL."],
  408: ["Request Timeout", "The client was too slow to send its request (client_header_timeout)."],
  409: ["Conflict", "State conflict."],
  413: ["Payload Too Large", "The body exceeds client_max_body_size."],
  414: ["URI Too Long", "The URL is longer than large_client_header_buffers."],
  416: ["Range Not Satisfiable", "An invalid byte range was requested."],
  429: ["Too Many Requests", "Rate limit hit (limit_req_status or the application)."],
  499: ["Client Closed Request", "nginx specific: the client closed the connection before the response."],
  500: ["Internal Server Error", "The application or nginx failed unexpectedly."],
  501: ["Not Implemented", "The method or feature is not supported."],
  502: ["Bad Gateway", "The upstream refused, reset or sent an invalid response."],
  503: ["Service Unavailable", "Overloaded, in maintenance, or no live upstream (limit_req/limit_conn also use 503)."],
  504: ["Gateway Timeout", "The upstream did not answer in time (proxy_read_timeout)."],
};

/** Name and meaning of a status code (class fallback for unknown codes). */
export function statusInfo(code: number): [string, string] {
  const known = STATUS_INFO[code];
  if (known) return known;
  const cls = Math.floor(code / 100);
  return [
    String(code),
    cls === 2 ? "Success." : cls === 3 ? "Redirection." : cls === 4 ? "Client error." : cls === 5 ? "Server error." : "Informational.",
  ];
}

export const HEADER_INFO: Record<string, string> = {
  "content-type": "Media type and charset of the body.",
  "content-length": "Body size in bytes (absent with chunked transfer).",
  "content-encoding": "Compression applied to the body (gzip, br, zstd).",
  "transfer-encoding": "Chunked transfer: the body is streamed without a length.",
  "cache-control": "Caching rules for browsers and shared caches.",
  expires: "Absolute expiry time (overridden by Cache-Control max-age).",
  etag: "Validator for conditional requests (If-None-Match).",
  "last-modified": "Validator for conditional requests (If-Modified-Since).",
  age: "Seconds the response has spent in a shared cache.",
  vary: "Request headers that change the response (cache key).",
  date: "When the server generated the response.",
  server: "Server software (and maybe its version).",
  location: "Redirect target.",
  "set-cookie": "A cookie the browser should store.",
  connection: "Connection handling (keep-alive, close, upgrade).",
  "keep-alive": "Keep-alive parameters.",
  "alt-svc": "Advertises alternative protocols such as HTTP/3.",
  via: "Proxies the response passed through.",
  "x-powered-by": "Application framework (information leak).",
  "x-request-id": "Request id for tracing.",
  "strict-transport-security": "HSTS: force HTTPS for a period.",
  "content-security-policy": "Restricts where content may load from.",
  "x-content-type-options": "nosniff stops MIME sniffing.",
  "x-frame-options": "Clickjacking protection.",
  "referrer-policy": "How much Referer is sent.",
  "permissions-policy": "Browser features allowed for the page.",
  "access-control-allow-origin": "CORS: which origin may read the response.",
  "access-control-allow-credentials": "CORS: whether cookies are allowed.",
  "access-control-allow-methods": "CORS preflight: allowed methods.",
  "access-control-allow-headers": "CORS preflight: allowed request headers.",
  "access-control-max-age": "CORS preflight cache time in seconds.",
  "x-cache": "Cache hit/miss marker set by a proxy or CDN.",
  "cf-cache-status": "Cloudflare cache status.",
  "x-forwarded-for": "Client address chain added by proxies.",
  "content-disposition": "Download name or inline display.",
  "accept-ranges": "Whether byte ranges are supported.",
  "www-authenticate": "Authentication scheme requested with 401.",
  link: "Related resources (preload hints, canonical).",
  "retry-after": "When to retry after 429/503.",
};

export const DEPRECATED_HEADERS: Record<string, string> = {
  "x-xss-protection": "Obsolete: the XSS auditor was removed from browsers.",
  pragma: "Legacy HTTP/1.0 cache header; Cache-Control replaces it.",
  "expect-ct": "Obsolete: Certificate Transparency is enforced by browsers.",
  "public-key-pins": "Removed: HPKP is no longer supported.",
  "feature-policy": "Replaced by Permissions-Policy.",
  p3p: "Obsolete.",
};

/** Extension -> expected MIME type(s). */
export const MIME_BY_EXT: Record<string, string[]> = {
  html: ["text/html"],
  htm: ["text/html"],
  css: ["text/css"],
  js: ["text/javascript", "application/javascript"],
  mjs: ["text/javascript", "application/javascript"],
  json: ["application/json"],
  map: ["application/json"],
  xml: ["application/xml", "text/xml"],
  txt: ["text/plain"],
  csv: ["text/csv"],
  md: ["text/markdown", "text/plain"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  avif: ["image/avif"],
  svg: ["image/svg+xml"],
  ico: ["image/x-icon", "image/vnd.microsoft.icon"],
  woff: ["font/woff", "application/font-woff"],
  woff2: ["font/woff2"],
  ttf: ["font/ttf", "application/x-font-ttf"],
  otf: ["font/otf"],
  eot: ["application/vnd.ms-fontobject"],
  pdf: ["application/pdf"],
  zip: ["application/zip"],
  gz: ["application/gzip", "application/x-gzip"],
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mp3: ["audio/mpeg"],
  wav: ["audio/wav", "audio/x-wav"],
  wasm: ["application/wasm"],
  webmanifest: ["application/manifest+json", "application/json"],
  rss: ["application/rss+xml", "application/xml"],
  atom: ["application/atom+xml", "application/xml"],
};

/** MIME types worth compressing. */
export const COMPRESSIBLE =
  /^(text\/|application\/(json|javascript|xml|x-javascript|ld\+json|manifest\+json|rss\+xml|atom\+xml|wasm|xhtml\+xml)|image\/svg\+xml|font\/(ttf|otf)|application\/(x-font-ttf|vnd\.ms-fontobject))/i;

export interface NginxAdvisory {
  cve: string;
  title: string;
  /** Inclusive affected range. */
  from: string;
  to: string;
  fixed: string[];
  severity: "high" | "medium" | "low";
}

/** Advisories from nginx.org/en/security_advisories.html (bundled; check the page for anything newer). */
export const NGINX_ADVISORIES: NginxAdvisory[] = [
  {
    cve: "CVE-2017-7529",
    title: "Integer overflow in the range filter leaks memory",
    from: "0.5.6",
    to: "1.13.2",
    fixed: ["1.12.1", "1.13.3"],
    severity: "medium",
  },
  {
    cve: "CVE-2018-16843",
    title: "HTTP/2 excessive memory consumption",
    from: "1.9.5",
    to: "1.15.5",
    fixed: ["1.14.1", "1.15.6"],
    severity: "high",
  },
  {
    cve: "CVE-2018-16844",
    title: "HTTP/2 excessive CPU usage",
    from: "1.9.5",
    to: "1.15.5",
    fixed: ["1.14.1", "1.15.6"],
    severity: "high",
  },
  {
    cve: "CVE-2019-9511",
    title: "HTTP/2 data dribble denial of service",
    from: "1.9.5",
    to: "1.17.2",
    fixed: ["1.16.1", "1.17.3"],
    severity: "high",
  },
  {
    cve: "CVE-2019-20372",
    title: "HTTP request smuggling through error_page",
    from: "0.6.7",
    to: "1.17.6",
    fixed: ["1.17.7"],
    severity: "medium",
  },
  {
    cve: "CVE-2021-23017",
    title: "Resolver off-by-one (DNS response) can crash or compromise a worker",
    from: "0.6.18",
    to: "1.20.0",
    fixed: ["1.20.1", "1.21.0"],
    severity: "high",
  },
  {
    cve: "CVE-2022-41741",
    title: "ngx_http_mp4_module memory corruption",
    from: "1.0.7",
    to: "1.23.1",
    fixed: ["1.22.1", "1.23.2"],
    severity: "high",
  },
  {
    cve: "CVE-2024-7347",
    title: "ngx_http_mp4_module worker over-read",
    from: "1.5.13",
    to: "1.27.0",
    fixed: ["1.26.2", "1.27.1"],
    severity: "medium",
  },
  {
    cve: "CVE-2024-24989",
    title: "HTTP/3 (QUIC) module null pointer crash",
    from: "1.25.0",
    to: "1.25.3",
    fixed: ["1.25.4"],
    severity: "high",
  },
  {
    cve: "CVE-2025-23419",
    title: "TLS session resumption can bypass client certificate checks across servers",
    from: "1.11.4",
    to: "1.27.3",
    fixed: ["1.26.3", "1.27.4"],
    severity: "medium",
  },
  {
    cve: "CVE-2025-53859",
    title: "ngx_mail_smtp_module memory disclosure",
    from: "1.3.9",
    to: "1.29.0",
    fixed: ["1.28.1", "1.29.1"],
    severity: "medium",
  },
];

/** Release lines: nginx.org supports only the newest stable and mainline line. */
export const NGINX_LINES: { line: string; kind: "stable" | "mainline"; status: "current" | "eol"; note: string }[] = [
  { line: "1.29", kind: "mainline", status: "current", note: "Current mainline: new features, fixes land here first." },
  { line: "1.28", kind: "stable", status: "current", note: "Current stable: only critical fixes are backported." },
  { line: "1.26", kind: "stable", status: "eol", note: "Previous stable: no more upstream fixes." },
  { line: "1.24", kind: "stable", status: "eol", note: "End of life." },
  { line: "1.22", kind: "stable", status: "eol", note: "End of life." },
  { line: "1.20", kind: "stable", status: "eol", note: "End of life." },
  { line: "1.18", kind: "stable", status: "eol", note: "End of life (Ubuntu 20.04 ships it; the distribution patches it)." },
];

export const LATEST_STABLE = "1.28";
export const LATEST_MAINLINE = "1.29";

/** Compare dotted versions numerically. */
export function cmpVer(a: string, b: string): number {
  const pa = a.split(".").map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Advisories that affect a version (an advisory with a fix on the same line as the version is fixed there). */
export function advisoriesFor(version: string): NginxAdvisory[] {
  return NGINX_ADVISORIES.filter((a) => cmpVer(version, a.from) >= 0 && cmpVer(version, a.to) <= 0);
}
