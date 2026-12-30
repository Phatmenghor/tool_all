/* HTTP status code registry (IANA HTTP Status Code Registry + the common unofficial codes) and the HTTP method table.
 * Reused by the HTTP tools and by the Learning & References tools: import STATUS_CODES / METHODS_TABLE instead of copying them. */

export type StatusClass = "informational" | "success" | "redirection" | "client-error" | "server-error";

export interface StatusInfo {
  code: number;
  reason: string;
  cls: StatusClass;
  desc: string;
  /** Typical use in a real API or site. */
  use: string;
  /** RFC section / document that defines the code. */
  rfc: string;
  /** Link to the defining document. */
  link: string;
  /** Deprecated, obsoleted or reserved by the IANA registry. */
  deprecated?: boolean;
  /** Not in the IANA registry (nginx, Cloudflare ...). */
  unofficial?: string;
  /** Headers the response SHOULD / MUST carry. */
  headers?: string[];
  /** The response never has a body. */
  noBody?: boolean;
  /** Safe to retry automatically (idempotent methods). */
  retry?: "yes" | "after-delay" | "no";
}

export type Cacheability = "n/a" | "heuristic" | "explicit-only" | "special";

export const classOfStatus = (code: number): StatusClass =>
  code < 200 ? "informational" : code < 300 ? "success" : code < 400 ? "redirection" : code < 500 ? "client-error" : "server-error";

const R9110 = (s: string): [string, string] => [`RFC 9110 section ${s}`, `https://www.rfc-editor.org/rfc/rfc9110#section-${s}`];
const rfc = (n: number, s?: string): [string, string] => [
  `RFC ${n}${s ? ` section ${s}` : ""}`,
  `https://www.rfc-editor.org/rfc/rfc${n}${s ? `#section-${s}` : ""}`,
];

type Row = [code: number, reason: string, desc: string, use: string, ref: [string, string], extra?: Partial<StatusInfo>];

const ROWS: Row[] = [
  [
    100,
    "Continue",
    "The initial part of the request was received and the client should continue (used with Expect: 100-continue).",
    "A client sends large uploads and waits for permission before sending the body.",
    R9110("15.2.1"),
    { noBody: true },
  ],
  [
    101,
    "Switching Protocols",
    "The server accepts the Upgrade request and switches protocol on this connection.",
    "WebSocket handshake, h2c upgrade.",
    R9110("15.2.2"),
    { headers: ["Upgrade", "Connection"], noBody: true },
  ],
  [
    102,
    "Processing",
    "WebDAV: the server has accepted the request but has no final answer yet.",
    "Long WebDAV operations (obsolete, avoid).",
    rfc(2518, "10.1"),
    { deprecated: true, noBody: true },
  ],
  [
    103,
    "Early Hints",
    "Preliminary response carrying Link headers so the client can preload resources before the final response.",
    "Preload CSS/JS while the server renders the page.",
    rfc(8297),
    { headers: ["Link"], noBody: true },
  ],
  [
    200,
    "OK",
    "The request succeeded; the content depends on the method.",
    "GET returns the resource, POST returns the result of the action.",
    R9110("15.3.1"),
  ],
  [
    201,
    "Created",
    "The request created a new resource, normally identified by the Location header.",
    "Successful POST that creates a record.",
    R9110("15.3.2"),
    { headers: ["Location"] },
  ],
  [
    202,
    "Accepted",
    "The request was accepted for processing but is not finished.",
    "Asynchronous jobs: return a status URL the client can poll.",
    R9110("15.3.3"),
  ],
  [
    203,
    "Non-Authoritative Information",
    "The content was modified by a transforming proxy from the origin's 200.",
    "Rare; a proxy that rewrites content.",
    R9110("15.3.4"),
  ],
  [204, "No Content", "Success with no body.", "DELETE and PUT that return nothing, preflight answers.", R9110("15.3.5"), { noBody: true }],
  [
    205,
    "Reset Content",
    "Success; the client should reset the document view (clear the form).",
    "Form submission that should clear the form.",
    R9110("15.3.6"),
    { noBody: true },
  ],
  [
    206,
    "Partial Content",
    "The server returns only the requested byte range(s).",
    "Resumable downloads, video seeking, Range requests.",
    R9110("15.3.7"),
    { headers: ["Content-Range", "ETag"] },
  ],
  [
    207,
    "Multi-Status",
    "WebDAV: an XML body with several independent status codes.",
    "WebDAV PROPFIND, batch endpoints.",
    rfc(4918, "11.1"),
  ],
  [208, "Already Reported", "WebDAV: members were already listed earlier in this response.", "WebDAV bindings.", rfc(5842, "7.1")],
  [
    226,
    "IM Used",
    "The response is the result of instance manipulations (delta encoding) applied to the resource.",
    "Delta encoding (very rare).",
    rfc(3229, "10.4.1"),
  ],
  [
    300,
    "Multiple Choices",
    "Several representations exist; the client or user should choose one.",
    "Content negotiation without an automatic choice (rare).",
    R9110("15.4.1"),
    { headers: ["Location"] },
  ],
  [
    301,
    "Moved Permanently",
    "The resource has a new permanent URL. Clients may change POST to GET when following.",
    "Permanent site moves, http to https, canonical host. Use 308 when the method must be kept.",
    R9110("15.4.2"),
    { headers: ["Location"] },
  ],
  [
    302,
    "Found",
    "Temporary redirect. Many clients change POST to GET when following (historic behaviour).",
    "Temporary moves, login redirects. Prefer 303 or 307 to be explicit.",
    R9110("15.4.3"),
    { headers: ["Location"] },
  ],
  [
    303,
    "See Other",
    "Redirect to another URL that must be fetched with GET (or HEAD).",
    "Post/Redirect/Get after a form submission.",
    R9110("15.4.4"),
    { headers: ["Location"] },
  ],
  [
    304,
    "Not Modified",
    "The conditional request matched: reuse your cached copy.",
    "Answer to If-None-Match / If-Modified-Since.",
    R9110("15.4.5"),
    { headers: ["ETag", "Cache-Control", "Date"], noBody: true },
  ],
  [
    305,
    "Use Proxy",
    "Deprecated: access the resource through the proxy in Location.",
    "Do not use (security concerns).",
    R9110("15.4.6"),
    { deprecated: true },
  ],
  [306, "(Unused)", "Reserved; was used by an earlier draft (Switch Proxy).", "Never use.", R9110("15.4.7"), { deprecated: true }],
  [
    307,
    "Temporary Redirect",
    "Temporary redirect that keeps the method and body.",
    "Temporary move of POST/PUT endpoints.",
    R9110("15.4.8"),
    { headers: ["Location"] },
  ],
  [
    308,
    "Permanent Redirect",
    "Permanent redirect that keeps the method and body.",
    "Permanent API moves where POST must stay POST.",
    R9110("15.4.9"),
    { headers: ["Location"] },
  ],
  [
    400,
    "Bad Request",
    "The server cannot process the request because of a client error (syntax, invalid framing, bad parameters).",
    "Malformed JSON, missing required fields, invalid query.",
    R9110("15.5.1"),
  ],
  [
    401,
    "Unauthorized",
    "The request lacks valid authentication credentials (it really means unauthenticated).",
    "Missing or expired token. Send the WWW-Authenticate challenge.",
    R9110("15.5.2"),
    { headers: ["WWW-Authenticate"], retry: "no" },
  ],
  [
    402,
    "Payment Required",
    "Reserved for future use; some APIs use it for billing limits.",
    "Quota exhausted or subscription lapsed (convention only).",
    R9110("15.5.3"),
  ],
  [
    403,
    "Forbidden",
    "The server understood the request but refuses to authorise it; credentials will not help.",
    "Authenticated user lacks permission.",
    R9110("15.5.4"),
    { retry: "no" },
  ],
  [
    404,
    "Not Found",
    "No current representation was found for the target resource.",
    "Unknown URL or id (also used to hide the existence of a resource).",
    R9110("15.5.5"),
  ],
  [
    405,
    "Method Not Allowed",
    "The method is known but not supported for this resource; the Allow header lists the valid ones.",
    "POST to a read-only endpoint.",
    R9110("15.5.6"),
    { headers: ["Allow"] },
  ],
  [
    406,
    "Not Acceptable",
    "No representation matches the proactive negotiation headers (Accept, Accept-Language ...).",
    "Client asks for application/xml but only JSON exists.",
    R9110("15.5.7"),
  ],
  [
    407,
    "Proxy Authentication Required",
    "Like 401 but the client must authenticate with the proxy.",
    "Corporate proxies.",
    R9110("15.5.8"),
    { headers: ["Proxy-Authenticate"] },
  ],
  [
    408,
    "Request Timeout",
    "The server timed out waiting for the request; the client may repeat it.",
    "Slow or idle connection closed by the server.",
    R9110("15.5.9"),
    { retry: "yes" },
  ],
  [
    409,
    "Conflict",
    "The request conflicts with the current state of the resource.",
    "Edit conflict, duplicate unique key, version mismatch.",
    R9110("15.5.10"),
  ],
  [
    410,
    "Gone",
    "The resource was intentionally removed and will not come back.",
    "Retired API versions or deleted content.",
    R9110("15.5.11"),
  ],
  [
    411,
    "Length Required",
    "The server refuses the request without a Content-Length.",
    "Servers that do not accept chunked uploads.",
    R9110("15.5.12"),
  ],
  [
    412,
    "Precondition Failed",
    "A condition in the request headers (If-Match, If-Unmodified-Since ...) evaluated to false.",
    "Optimistic locking: update rejected because the ETag changed.",
    R9110("15.5.13"),
  ],
  [
    413,
    "Content Too Large",
    "The request content is larger than the server accepts (formerly Payload Too Large).",
    "Upload bigger than the limit; may send Retry-After.",
    R9110("15.5.14"),
  ],
  [
    414,
    "URI Too Long",
    "The request target is longer than the server accepts.",
    "Query strings abused for data; use POST.",
    R9110("15.5.15"),
  ],
  [
    415,
    "Unsupported Media Type",
    "The Content-Type or Content-Encoding of the request is not supported.",
    "Sending XML to a JSON-only endpoint; may send Accept-Post.",
    R9110("15.5.16"),
  ],
  [
    416,
    "Range Not Satisfiable",
    "None of the requested ranges overlap the resource; Content-Range: bytes */length is returned.",
    "Range start beyond the end of the file.",
    R9110("15.5.17"),
    { headers: ["Content-Range"] },
  ],
  [417, "Expectation Failed", "The Expect header requirement cannot be met.", "Server rejects Expect: 100-continue.", R9110("15.5.18")],
  [
    418,
    "I'm a teapot",
    "April Fools' joke from RFC 2324 (HTCPCP); reserved by IANA and not to be reused.",
    "Easter egg; some APIs use it to reject bots.",
    rfc(2324, "2.3.2"),
    { unofficial: "Reserved by IANA (RFC 9110 15.5.19, unused)" },
  ],
  [
    421,
    "Misdirected Request",
    "The request was sent to a server that cannot produce a response for the authority (HTTP/2 connection reuse).",
    "TLS wildcard/shared connection reuse; retry on a new connection.",
    R9110("15.5.20"),
    { retry: "yes" },
  ],
  [
    422,
    "Unprocessable Content",
    "The content is syntactically valid but semantically wrong (formerly Unprocessable Entity).",
    "Validation errors on a well-formed JSON body.",
    R9110("15.5.21"),
  ],
  [423, "Locked", "WebDAV: the resource is locked.", "WebDAV locks.", rfc(4918, "11.3")],
  [
    424,
    "Failed Dependency",
    "WebDAV: the request failed because a previous request in the batch failed.",
    "WebDAV batches.",
    rfc(4918, "11.4"),
  ],
  [
    425,
    "Too Early",
    "The server will not risk processing a request that might be replayed (TLS 1.3 early data).",
    "0-RTT requests; client retries after the handshake.",
    rfc(8470, "5.2"),
    { retry: "yes" },
  ],
  [
    426,
    "Upgrade Required",
    "The server refuses the current protocol and requires an upgrade (see Upgrade header).",
    "Old TLS or HTTP version no longer accepted.",
    R9110("15.5.22"),
    { headers: ["Upgrade", "Connection"] },
  ],
  [
    428,
    "Precondition Required",
    "The server requires the request to be conditional (If-Match).",
    "Prevents lost updates: forces clients to send If-Match.",
    rfc(6585, "3"),
  ],
  [
    429,
    "Too Many Requests",
    "The client sent too many requests in a given time (rate limiting).",
    "API rate limits; send Retry-After and RateLimit headers.",
    rfc(6585, "4"),
    { headers: ["Retry-After"], retry: "after-delay" },
  ],
  [431, "Request Header Fields Too Large", "A single header or all headers together are too large.", "Oversized cookies.", rfc(6585, "5")],
  [
    451,
    "Unavailable For Legal Reasons",
    "The resource is blocked for legal reasons (named after Fahrenheit 451).",
    "Court orders, geo legal blocks; add a Link rel=blocked-by.",
    rfc(7725, "3"),
    { headers: ["Link"] },
  ],
  [
    500,
    "Internal Server Error",
    "The server hit an unexpected condition.",
    "Unhandled exception. Never leak stack traces.",
    R9110("15.6.1"),
    { retry: "after-delay" },
  ],
  [
    501,
    "Not Implemented",
    "The server does not support the functionality (unknown method).",
    "Unsupported method such as PATCH on a legacy server.",
    R9110("15.6.2"),
  ],
  [
    502,
    "Bad Gateway",
    "A gateway or proxy received an invalid response from the upstream server.",
    "Reverse proxy cannot reach or understand the app.",
    R9110("15.6.3"),
    { retry: "after-delay" },
  ],
  [
    503,
    "Service Unavailable",
    "The server is overloaded or down for maintenance; Retry-After may say when to return.",
    "Maintenance windows, load shedding.",
    R9110("15.6.4"),
    { headers: ["Retry-After"], retry: "after-delay" },
  ],
  [
    504,
    "Gateway Timeout",
    "A gateway or proxy did not get a timely response from the upstream server.",
    "Slow upstream behind a proxy or CDN.",
    R9110("15.6.5"),
    { retry: "after-delay" },
  ],
  [
    505,
    "HTTP Version Not Supported",
    "The HTTP version of the request is not supported.",
    "HTTP/0.9 or an unknown major version.",
    R9110("15.6.6"),
  ],
  [
    506,
    "Variant Also Negotiates",
    "Transparent content negotiation is configured circularly.",
    "Misconfigured negotiation.",
    rfc(2295, "8.1"),
  ],
  [507, "Insufficient Storage", "WebDAV: the server cannot store the representation.", "Disk quota exceeded.", rfc(4918, "11.5")],
  [508, "Loop Detected", "WebDAV: an infinite loop was detected while processing.", "WebDAV bindings with cycles.", rfc(5842, "7.2")],
  [
    510,
    "Not Extended",
    "Obsoleted: further extensions are required (HTTP Extension Framework).",
    "Do not use.",
    rfc(2774, "7"),
    { deprecated: true },
  ],
  [
    511,
    "Network Authentication Required",
    "The client must authenticate to gain network access (captive portal).",
    "Wi-Fi sign-in pages intercepting traffic.",
    rfc(6585, "6"),
  ],
  /* Unofficial but common */
  [
    444,
    "No Response",
    "nginx: the server closed the connection without sending a response.",
    "nginx deny rules; only appears in logs.",
    ["nginx documentation", "https://nginx.org/en/docs/http/ngx_http_rewrite_module.html#return"],
    { unofficial: "nginx" },
  ],
  [
    499,
    "Client Closed Request",
    "nginx: the client closed the connection before the server answered.",
    "Appears in nginx access logs when users abort.",
    ["nginx documentation", "https://nginx.org/en/docs/"],
    { unofficial: "nginx" },
  ],
  [
    520,
    "Web Server Returned an Unknown Error",
    "Cloudflare: the origin returned an empty, unknown or unexpected response.",
    "Origin crashed or closed the connection.",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
  [
    521,
    "Web Server Is Down",
    "Cloudflare: the origin server refused the connection.",
    "Origin offline or firewall blocks Cloudflare.",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
  [
    522,
    "Connection Timed Out",
    "Cloudflare: the TCP connection to the origin timed out.",
    "Overloaded origin or blocked IPs.",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
  [
    523,
    "Origin Is Unreachable",
    "Cloudflare: the origin cannot be reached (DNS or routing).",
    "Wrong origin IP in DNS.",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
  [
    524,
    "A Timeout Occurred",
    "Cloudflare: the origin accepted the connection but did not answer in time.",
    "Slow request (default 100 seconds).",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
  [
    525,
    "SSL Handshake Failed",
    "Cloudflare: the TLS handshake with the origin failed.",
    "Origin certificate or cipher problem.",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
  [
    526,
    "Invalid SSL Certificate",
    "Cloudflare: the origin certificate is not valid.",
    "Expired or self-signed origin certificate in Full (strict) mode.",
    ["Cloudflare documentation", "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/"],
    { unofficial: "Cloudflare" },
  ],
];

export const STATUS_CODES: readonly StatusInfo[] = ROWS.map(([code, reason, desc, use, [ref, link], extra]) => ({
  code,
  reason,
  cls: classOfStatus(code),
  desc,
  use,
  rfc: ref,
  link,
  ...extra,
})).sort((a, b) => a.code - b.code);

export const STATUS_BY_CODE: ReadonlyMap<number, StatusInfo> = new Map(STATUS_CODES.map((s) => [s.code, s]));

/** Codes that are cacheable by default (RFC 9110 15.1) so a cache may reuse them without explicit freshness. */
const HEURISTIC = new Set([200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414, 501]);

export function cacheabilityOf(code: number): Cacheability {
  if (code < 200) return "n/a";
  if (code === 304) return "special";
  return HEURISTIC.has(code) ? "heuristic" : "explicit-only";
}

export const CACHEABILITY_TEXT: Record<Cacheability, string> = {
  "n/a": "Interim response, never cached.",
  heuristic: "Cacheable by default (heuristic freshness allowed) unless Cache-Control says otherwise.",
  "explicit-only": "Cached only when the response has explicit freshness (max-age, Expires) or another cache directive that allows it.",
  special: "Not stored itself: it refreshes the stored response that the conditional request matched.",
};

/** Looks a status code up; unknown codes still get their class. */
export function lookupStatus(code: number): StatusInfo | undefined {
  return STATUS_BY_CODE.get(code);
}

/** Free-text / range search: "404", "4xx", "teapot", "redirect", "class:client-error". */
export function searchStatus(q: string): StatusInfo[] {
  const s = q.trim().toLowerCase();
  if (!s) return [...STATUS_CODES];
  if (/^\d{3}$/.test(s)) return STATUS_BY_CODE.has(Number(s)) ? [STATUS_BY_CODE.get(Number(s))!] : [];
  const range = /^([1-5])(?:xx|\*\*)$/.exec(s);
  if (range) return STATUS_CODES.filter((c) => String(c.code)[0] === range[1]);
  const cls = /^class:(.+)$/.exec(s);
  if (cls) return STATUS_CODES.filter((c) => c.cls === cls[1].trim());
  const terms = s.split(/\s+/);
  return STATUS_CODES.filter((c) => {
    const hay = `${c.code} ${c.reason} ${c.desc} ${c.use} ${c.cls} ${c.rfc} ${c.unofficial ?? ""}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

// ------------------------------------------------------------------ methods

export interface MethodInfo {
  method: string;
  safe: boolean;
  idempotent: boolean;
  cacheable: "yes" | "no" | "rare";
  requestBody: "none" | "allowed" | "expected" | "no-semantics";
  responseBody: "yes" | "no";
  desc: string;
  use: string;
  rfc: string;
  link: string;
  /** In the core HTTP RFC or an extension. */
  source: "core" | "extension" | "draft";
}

const M = (
  method: string,
  safe: boolean,
  idempotent: boolean,
  cacheable: MethodInfo["cacheable"],
  requestBody: MethodInfo["requestBody"],
  responseBody: "yes" | "no",
  desc: string,
  use: string,
  ref: [string, string],
  source: MethodInfo["source"] = "core",
): MethodInfo => ({ method, safe, idempotent, cacheable, requestBody, responseBody, desc, use, rfc: ref[0], link: ref[1], source });

export const METHODS_TABLE: readonly MethodInfo[] = [
  M(
    "GET",
    true,
    true,
    "yes",
    "no-semantics",
    "yes",
    "Transfer a current representation of the target resource.",
    "Read a resource or a collection.",
    R9110("9.3.1"),
  ),
  M(
    "HEAD",
    true,
    true,
    "yes",
    "no-semantics",
    "no",
    "Same as GET but the server must not send content: only the headers.",
    "Check existence, size, ETag or Last-Modified without downloading.",
    R9110("9.3.2"),
  ),
  M(
    "POST",
    false,
    false,
    "rare",
    "expected",
    "yes",
    "Process the enclosed content according to the resource's own semantics.",
    "Create a record, submit a form, run an action. Use an Idempotency-Key to make it retry-safe.",
    R9110("9.3.3"),
  ),
  M(
    "PUT",
    false,
    true,
    "no",
    "expected",
    "yes",
    "Replace the target resource's state with the enclosed representation.",
    "Create or fully replace a resource at a known URL.",
    R9110("9.3.4"),
  ),
  M(
    "DELETE",
    false,
    true,
    "no",
    "allowed",
    "yes",
    "Remove the association between the target resource and its functionality.",
    "Delete a resource; repeating it keeps the same end state.",
    R9110("9.3.5"),
  ),
  M(
    "CONNECT",
    false,
    false,
    "no",
    "no-semantics",
    "yes",
    "Establish a tunnel to the server identified by the target.",
    "HTTPS through a proxy.",
    R9110("9.3.6"),
  ),
  M(
    "OPTIONS",
    true,
    true,
    "no",
    "allowed",
    "yes",
    "Describe the communication options for the target resource.",
    "CORS preflight, discover Allow.",
    R9110("9.3.7"),
  ),
  M(
    "TRACE",
    true,
    true,
    "no",
    "no-semantics",
    "yes",
    "Echo the received request (loop-back test). Often disabled for security (cross-site tracing).",
    "Diagnostics only; disable in production.",
    R9110("9.3.8"),
  ),
  M(
    "PATCH",
    false,
    false,
    "no",
    "expected",
    "yes",
    "Apply a partial modification described by the patch document.",
    "Partial update (JSON Merge Patch, JSON Patch). Not idempotent by definition.",
    rfc(5789),
    "extension",
  ),
  M(
    "QUERY",
    true,
    true,
    "yes",
    "expected",
    "yes",
    "Safe, idempotent query whose parameters travel in the body (IETF draft).",
    "Complex searches that do not fit in a URL.",
    ["draft-ietf-httpbis-safe-method-w-body", "https://datatracker.ietf.org/doc/draft-ietf-httpbis-safe-method-w-body/"],
    "draft",
  ),
  M(
    "PROPFIND",
    true,
    true,
    "no",
    "expected",
    "yes",
    "WebDAV: retrieve properties of a resource.",
    "WebDAV file listing.",
    rfc(4918, "9.1"),
    "extension",
  ),
  M("MKCOL", false, true, "no", "allowed", "yes", "WebDAV: create a collection (folder).", "WebDAV.", rfc(4918, "9.3"), "extension"),
  M("COPY", false, true, "no", "allowed", "yes", "WebDAV: copy a resource.", "WebDAV.", rfc(4918, "9.8"), "extension"),
  M("MOVE", false, true, "no", "allowed", "yes", "WebDAV: move a resource.", "WebDAV.", rfc(4918, "9.9"), "extension"),
  M("LOCK", false, false, "no", "expected", "yes", "WebDAV: lock a resource.", "WebDAV.", rfc(4918, "9.10"), "extension"),
  M("UNLOCK", false, true, "no", "no-semantics", "no", "WebDAV: remove a lock.", "WebDAV.", rfc(4918, "9.11"), "extension"),
];

export const METHOD_BY_NAME: ReadonlyMap<string, MethodInfo> = new Map(METHODS_TABLE.map((m) => [m.method, m]));
