/* HTTP Tools (1/3): header generator, parser, validator, formatter, comparison, request/response parsers, Authorization, Accept,
 * Content-Type generator and detector, Cache-Control generator. All pure: nothing is sent. */
import {
  CACHE_PRESETS,
  KNOWN_HEADER_BY_LOWER,
  MIME_BY_EXT,
  MIME_TABLE,
  analyzeCacheControl,
  basicAuthValue,
  buildAccept,
  buildCacheControl,
  canonicalHeaderName,
  digestAuthorization,
  fieldValueProblem,
  fnv1a64,
  formatMediaType,
  fromBase64,
  fromHex,
  guessMode,
  headerValues,
  firstHeader,
  isCompressibleType,
  isToken,
  mergeDuplicates,
  parseAccept,
  parseCacheControl,
  parseCookieHeader,
  parseHeaderBlock,
  parseHttpDate,
  parseMediaType,
  parseSetCookie,
  pct,
  redactHeaderValue,
  sniffBytes,
  sniffText,
  sortAccept,
  TOKEN68_RE,
  utf8,
  validateHeaders,
  validateSetCookie,
  type CacheControlSpec,
  type HeaderLine,
  type Issue,
} from "../core/http";
import { parseAnyRequest, parseHttpMessage, shq, toRawHttp } from "../core/request";
import { STATUS_BY_CODE } from "../core/http-status";
import {
  ERR,
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  fromForm,
  fromText,
  inputOpt,
  numOpt,
  otherOpt,
  out,
  selectOpt,
  textOpt,
  areaOpt,
  type ApiTool,
} from "../core/spec";
import { HEADERS_IN, countIssues, fmtIssues, modeOption, redactOpt, section, table, verdict } from "./http-common";

const metaOf = (issues: readonly Issue[], extra: Record<string, unknown> = {}) => ({ ...countIssues(issues), ...extra });
const inputHeaders = (desc = HEADERS_IN) => ({ ...inputOpt, desc });

function headerList(text: string): { block: ReturnType<typeof parseHeaderBlock>; headers: HeaderLine[] } {
  const block = parseHeaderBlock(text);
  if (!block.headers.length)
    fail("NO_HEADERS", [
      "No header lines were found. Use `Name: value`, one per line.",
      "រកមិនឃើញបន្ទាត់ header ទេ។ សូមប្រើ `ឈ្មោះ: តម្លៃ` មួយបន្ទាត់ក្នុងមួយ header។",
    ]);
  return { block, headers: block.headers };
}

const curlHeaders = (hs: readonly { name: string; value: string }[]): string =>
  hs.map((h) => `-H ${shq(`${h.name}: ${h.value}`)}`).join(" \\\n  ");

// ------------------------------------------------------------------ Header Generator

const PRESETS = [
  "json-api-request",
  "browser-navigation-request",
  "form-post-request",
  "cors-preflight-request",
  "cors-response",
  "security-response",
  "static-asset-response",
  "download-response",
] as const;

function contentDisposition(kind: "attachment" | "inline", filename: string): string {
  const clean = filename.replace(/[\u0000-\u001f\u007f/\\]/g, "_");
  const ascii = clean.replace(/[^\x20-\x7e]/g, "_").replace(/["\\%]/g, "_");
  const same = ascii === clean;
  return `${kind}; filename="${ascii}"${same ? "" : `; filename*=UTF-8''${pct(clean)}`}`;
}

const headerGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Header",
  desc: [
    "Builds a ready-to-use header set from a preset (JSON API request, CORS preflight, security response headers, static asset caching, file download ...) and validates the result.",
    "បង្កើតសំណុំ header ដែលរួចរាល់ពី preset (សំណើ JSON API, CORS preflight, security header, cache ឯកសារ static, ទាញយកឯកសារ ...) ហើយផ្ទៀងផ្ទាត់លទ្ធផល។",
  ],
  use: [
    "Start a new request or a server configuration from a correct baseline instead of typing headers by hand; extra lines are checked for injection.",
    "ចាប់ផ្តើមសំណើ ឬការកំណត់ម៉ាស៊ីនមេពីមូលដ្ឋានត្រឹមត្រូវ ជំនួសឱ្យការវាយ header ដោយដៃ ហើយបន្ទាត់បន្ថែមត្រូវបានពិនិត្យការចាក់បញ្ចូល។",
  ],
  kind: "builder",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: [
        "Optional extra header lines appended to the preset (`Name: value`).",
        "បន្ទាត់ header បន្ថែមតាមជម្រើស ដែលបន្ថែមទៅ preset (`ឈ្មោះ: តម្លៃ`)។",
      ],
    },
    selectOpt("preset", PRESETS, "json-api-request", ["Which header set to build.", "សំណុំ header ដែលត្រូវបង្កើត។"]),
    textOpt("host", "api.example.com", ["Host (and port) the request is sent to.", "Host (និង port) ដែលសំណើត្រូវផ្ញើទៅ។"]),
    textOpt("origin", "https://app.example.com", ["Origin of the calling page (CORS presets).", "Origin នៃទំព័រដែលហៅ (preset CORS)។"]),
    textOpt("filename", "report 2024.pdf", [
      "File name for the download preset (non-ASCII is encoded per RFC 8187).",
      "ឈ្មោះឯកសារសម្រាប់ preset ទាញយក (អក្សរមិនមែន ASCII ត្រូវបានអ៊ិនកូដតាម RFC 8187)។",
    ]),
    selectOpt("format", ["http", "curl", "json"], "http", ["Output format of the header set.", "ទម្រង់លទ្ធផលនៃសំណុំ header។"]),
  ],
  samples: [
    { options: { preset: "json-api-request" } },
    { input: "X-Request-ID: 7f3a", options: { preset: "security-response", format: "http" } },
  ],
  related: ["http-header-validator", "http-cache-control-generator", "http-authorization-header-generator"],
  ui: { outputLanguage: "text" },
  limits: [
    "Presets are sound defaults, not a security audit: a Content-Security-Policy must be tuned to your site.",
    "Preset ទាំងនោះជាតម្លៃលំនាំដើមល្អ មិនមែនការត្រួតពិនិត្យសុវត្ថិភាពទេ៖ Content-Security-Policy ត្រូវកែតាមគេហទំព័ររបស់អ្នក។",
  ],
  run: fromBoth((text, o) => {
    const preset = o.choice("preset", PRESETS, "json-api-request");
    const host = (o.str("host", "api.example.com", false, null, 255) ?? "").trim();
    const origin = (o.str("origin", "https://app.example.com", false, null, 255) ?? "").trim();
    const filename = o.str("filename", "report.pdf", false, null, 255) ?? "report.pdf";
    for (const [k, v] of [
      ["host", host],
      ["origin", origin],
    ] as const) {
      const bad = fieldValueProblem(v);
      if (bad) fail("UNSAFE_VALUE", ["{k} {bad}.", "{k} {bad}។"], { k, bad });
    }
    let hs: [string, string][];
    switch (preset) {
      case "json-api-request":
        hs = [
          ["Host", host],
          ["Accept", "application/json"],
          ["Accept-Encoding", "gzip, br"],
          ["Content-Type", "application/json"],
          ["User-Agent", "Example-Client/1.0"],
          ["Idempotency-Key", "<uuid>"],
        ];
        break;
      case "browser-navigation-request":
        hs = [
          ["Host", host],
          ["Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"],
          ["Accept-Language", "en-US,en;q=0.9"],
          ["Accept-Encoding", "gzip, deflate, br"],
          ["Upgrade-Insecure-Requests", "1"],
          ["Sec-Fetch-Dest", "document"],
          ["Sec-Fetch-Mode", "navigate"],
          ["Sec-Fetch-Site", "none"],
        ];
        break;
      case "form-post-request":
        hs = [
          ["Host", host],
          ["Content-Type", "application/x-www-form-urlencoded"],
          ["Accept", "text/html"],
          ["Origin", origin],
        ];
        break;
      case "cors-preflight-request":
        hs = [
          ["Host", host],
          ["Origin", origin],
          ["Access-Control-Request-Method", "POST"],
          ["Access-Control-Request-Headers", "content-type, authorization"],
        ];
        break;
      case "cors-response":
        hs = [
          ["Access-Control-Allow-Origin", origin],
          ["Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS"],
          ["Access-Control-Allow-Headers", "Content-Type, Authorization"],
          ["Access-Control-Max-Age", "600"],
          ["Vary", "Origin"],
        ];
        break;
      case "security-response":
        hs = [
          ["Strict-Transport-Security", "max-age=31536000; includeSubDomains"],
          ["Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"],
          ["X-Content-Type-Options", "nosniff"],
          ["Referrer-Policy", "strict-origin-when-cross-origin"],
          ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
          ["Cross-Origin-Opener-Policy", "same-origin"],
          ["Cross-Origin-Resource-Policy", "same-origin"],
        ];
        break;
      case "static-asset-response":
        hs = [
          ["Content-Type", "text/css; charset=utf-8"],
          ["Cache-Control", "public, max-age=31536000, immutable"],
          ["Vary", "Accept-Encoding"],
          ["ETag", '"33a64df5"'],
          ["X-Content-Type-Options", "nosniff"],
        ];
        break;
      default:
        hs = [
          ["Content-Type", "application/pdf"],
          ["Content-Disposition", contentDisposition("attachment", filename)],
          ["X-Content-Type-Options", "nosniff"],
          ["Cache-Control", "private, no-store"],
        ];
    }
    const extra = text.trim() ? parseHeaderBlock(text) : null;
    const issues: Issue[] = [];
    if (extra) {
      issues.push(...extra.issues);
      for (const h of extra.headers) {
        const bad = fieldValueProblem(h.value);
        if (bad || !isToken(h.name))
          fail("UNSAFE_VALUE", ["Extra header {n} {bad}.", "header បន្ថែម {n} {bad}។"], { n: h.name, bad: bad ?? "has an invalid name" });
        hs.push([h.name, h.value]);
      }
    }
    const list = hs.map(([name, value]) => ({ name, value, line: 0 }));
    const isReq = preset.endsWith("request");
    issues.push(...validateHeaders({ headers: list, issues: [], body: "" }, isReq ? "request" : "response"));
    const fmt = o.choice("format", ["http", "curl", "json"] as const, "http");
    const body =
      fmt === "curl"
        ? `curl ${curlHeaders(list)}`
        : fmt === "json"
          ? JSON.stringify(Object.fromEntries(hs), null, 2)
          : hs.map(([n, v]) => `${n}: ${v}`).join("\n");
    const placeholder = hs.some(([, v]) => v.includes("<"));
    return out(
      section(`${preset} (${isReq ? "request" : "response"} headers)`, body) +
        "\n" +
        section("Checks", fmtIssues(issues) || "No problems found.") +
        (placeholder ? "\nReplace the <placeholders> before use.\n" : ""),
      "headers.txt",
      "text/plain",
      metaOf(issues, { headers: hs.length }),
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Header Parser

const headerParser = defineTool({
  nameKh: "ឧបករណ៍វិភាគ HTTP Header",
  desc: [
    "Parses a pasted header block into name, canonical name and value, keeps duplicates in order, unfolds obsolete folded lines and expands Cookie, Set-Cookie, Accept, Cache-Control and Content-Type.",
    "វិភាគប្លុក header ដែលបានបិទភ្ជាប់ជាឈ្មោះ ឈ្មោះស្តង់ដារ និងតម្លៃ រក្សាលំដាប់ស្ទួន ដាក់បន្ទាត់បត់ចាស់ឱ្យត្រង់ ហើយពន្យល់ Cookie, Set-Cookie, Accept, Cache-Control និង Content-Type។",
  ],
  use: [
    "Read the headers copied from DevTools, curl -i or a log line and see exactly what each one says.",
    "អានអ្វីដែលចម្លងពី DevTools, curl -i ឬកំណត់ហេតុ ហើយមើលឱ្យច្បាស់ថា header នីមួយៗនិយាយអ្វី។",
  ],
  kind: "parser",
  options: [
    inputHeaders(),
    modeOption(),
    selectOpt("format", ["report", "json"], "report", ["Report or JSON output.", "លទ្ធផលជារបាយការណ៍ ឬ JSON។"]),
    redactOpt(false),
  ],
  samples: [
    {
      input:
        "HTTP/1.1 200 OK\nContent-Type: application/json; charset=utf-8\ncache-control: public, max-age=60\nSet-Cookie: sid=abc; Path=/; HttpOnly\nSet-Cookie: theme=dark; Max-Age=3600\nVary: Accept-Encoding",
    },
    {
      input:
        "POST /v1/items HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer abc.def.ghi\nAccept: application/json, text/*;q=0.5\nCookie: a=1; b=2\nX-Trace-Id: 9\n  continued-value",
      options: { redact: true },
    },
  ],
  sensitive: true,
  related: ["http-header-validator", "http-header-formatter", "http-cookie-parser"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const { block, headers } = headerList(text);
    const redact = o.bool("redact", false);
    const mode = o.choice("mode", ["auto", "request", "response"] as const, "auto");
    const m = mode === "auto" ? guessMode(block) : mode;
    const val = (h: HeaderLine) => (redact ? redactHeaderValue(h.name, h.value) : h.value);
    if (o.choice("format", ["report", "json"] as const, "report") === "json") {
      const json = {
        start: block.start ?? null,
        type: m,
        headers: headers.map((h) => ({ name: h.name, canonical: canonicalHeaderName(h.name), value: val(h), line: h.line })),
        issues: block.issues,
      };
      return out(
        JSON.stringify(json, null, 2) + "\n",
        "headers.json",
        "application/json",
        metaOf(block.issues, { headers: headers.length }),
      );
    }
    const parts: string[] = [];
    if (block.start) parts.push(section("Start line", block.start));
    parts.push(
      section(
        `Headers (${headers.length}, looks like a ${m})`,
        table(
          ["#", "Name", "Canonical", "Value"],
          headers.map((h, i) => [String(i + 1), h.name, canonicalHeaderName(h.name), val(h)]),
        ),
      ),
    );
    const dup = new Map<string, number>();
    for (const h of headers) dup.set(h.name.toLowerCase(), (dup.get(h.name.toLowerCase()) ?? 0) + 1);
    const dups = [...dup].filter(([, n]) => n > 1).map(([n, c]) => `${canonicalHeaderName(n)} x${c}`);
    if (dups.length) parts.push(section("Duplicates", dups.join("\n")));
    const detail: string[] = [];
    const ct = firstHeader(headers, "content-type");
    if (ct) {
      const mt = parseMediaType(ct);
      detail.push(
        `Content-Type: ${mt.type}/${mt.subtype}${mt.suffix ? ` (suffix +${mt.suffix})` : ""}${mt.charset ? `, charset ${mt.charset}` : ""}${mt.params
          .filter((p) => p.name !== "charset")
          .map((p) => `, ${p.name}=${p.value}`)
          .join("")}`,
      );
    }
    for (const v of headerValues(headers, "cache-control"))
      detail.push(...analyzeCacheControl(parseCacheControl(v), m).summary.map((s) => `Cache-Control: ${s}`));
    for (const n of ["accept", "accept-language", "accept-encoding"] as const) {
      const v = firstHeader(headers, n);
      if (v)
        detail.push(
          `${canonicalHeaderName(n)}: ${sortAccept(
            parseAccept(v, n === "accept" ? "media" : n === "accept-language" ? "language" : "token").items,
          )
            .map((i) => `${i.value} (q=${i.q})`)
            .join(" > ")}`,
        );
    }
    const ck = firstHeader(headers, "cookie");
    if (ck)
      detail.push(
        `Cookie: ${parseCookieHeader(ck)
          .pairs.map((p) => (redact ? `${p.name}=<redacted>` : `${p.name}=${p.value}`))
          .join(", ")}`,
      );
    for (const v of headerValues(headers, "set-cookie")) {
      const c = parseSetCookie(v);
      detail.push(
        `Set-Cookie: ${c.name} [${[c.secure && "Secure", c.httpOnly && "HttpOnly", c.sameSite && `SameSite=${c.sameSite}`, c.path && `Path=${c.path}`, c.domain && `Domain=${c.domain}`, c.maxAge != null && `Max-Age=${c.maxAge}`, c.partitioned && "Partitioned"].filter(Boolean).join(", ")}]`,
      );
    }
    for (const n of ["date", "expires", "last-modified"]) {
      const v = firstHeader(headers, n);
      const d = v ? parseHttpDate(v) : null;
      if (v && d) detail.push(`${canonicalHeaderName(n)}: ${new Date(d.ms).toISOString()}`);
    }
    if (detail.length) parts.push(section("Decoded", detail.join("\n")));
    if (block.issues.length) parts.push(section("Syntax notes", fmtIssues(block.issues)));
    return out(parts.join("\n"), "headers.txt", "text/plain", metaOf(block.issues, { headers: headers.length, duplicates: dups.length }));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Header Validator

const headerValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ HTTP Header",
  desc: [
    "Validates headers against RFC 9110 and 9111: token and field-value syntax, duplicates, Content-Length vs Transfer-Encoding, dates, Cache-Control conflicts, cookies, CORS, HSTS and more.",
    "ផ្ទៀងផ្ទាត់ header តាម RFC 9110 និង 9111៖ វាក្យសម្ព័ន្ធ token និង field-value ស្ទួន Content-Length ទល់នឹង Transfer-Encoding កាលបរិច្ឆេទ ជម្លោះ Cache-Control cookie CORS HSTS និងផ្សេងទៀត។",
  ],
  use: [
    "Find the exact reason a proxy, browser or server rejects or misreads a message, including request-smuggling and header-injection patterns.",
    "រកមូលហេតុពិតប្រាកដដែល proxy កម្មវិធីរុករក ឬម៉ាស៊ីនមេបដិសេធ ឬអានខុសសារ រួមទាំងលំនាំ request smuggling និង header injection។",
  ],
  kind: "validator",
  options: [
    inputHeaders(),
    modeOption(),
    selectOpt("httpVersion", ["1.1", "2", "3"], "1.1", [
      "HTTP version, for the connection-specific and lowercase rules of HTTP/2 and HTTP/3.",
      "កំណែ HTTP សម្រាប់ច្បាប់ connection-specific និងអក្សរតូចរបស់ HTTP/2 និង HTTP/3។",
    ]),
    boolOpt("strict", false),
    boolOpt("hideInfo", false, ["Hide informational notes.", "លាក់កំណត់ចំណាំព័ត៌មាន។"]),
  ],
  samples: [
    { input: "HTTP/1.1 200 OK\nContent-Type: application/json\nContent-Length: 42\nCache-Control: no-store, max-age=60\nDate: yesterday" },
    {
      input:
        "GET /x HTTP/1.1\nHost: a.example\nHost: b.example\nContent-Length: 5\nTransfer-Encoding: chunked\nAuthorization: Basic dXNlcjpwYXNz\nX-Debug : 1",
      options: { strict: true },
    },
  ],
  sensitive: true,
  related: ["http-header-parser", "http-cookie-validator", "http-cache-control-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const { block } = headerList(text);
    let issues = validateHeaders(
      block,
      o.choice("mode", ["auto", "request", "response"] as const, "auto"),
      o.choice("httpVersion", ["1.1", "2", "3"] as const, "1.1"),
    );
    if (o.bool("strict", false)) issues = issues.map((i) => (i.level === "warn" ? { ...i, level: "error" as const } : i));
    return out(
      `${verdict(issues)}\n\n${fmtIssues(issues, o.bool("hideInfo", false)) || "No problems found."}\n`,
      "header-validation.txt",
      "text/plain",
      metaOf(issues, { headers: block.headers.length }),
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Header Formatter

const RANK: Record<string, number> = {
  host: 0,
  date: 1,
  "cache-control": 2,
  connection: 3,
  authorization: 10,
  "user-agent": 11,
  accept: 12,
  "accept-language": 13,
  "accept-encoding": 14,
  "content-type": 20,
  "content-length": 21,
  "content-encoding": 22,
};
const rankOf = (n: string): number => RANK[n.toLowerCase()] ?? 50;

const headerFormatter = defineTool({
  nameKh: "ឧបករណ៍រៀបចំ HTTP Header",
  desc: [
    "Normalises a header block: unfolds lines, fixes casing, sorts, merges duplicate list headers and writes it as raw HTTP, cURL flags, a JSON object or a fetch() Headers snippet.",
    "ធ្វើឱ្យប្លុក header មានទម្រង់ត្រឹមត្រូវ៖ ដាក់បន្ទាត់ឱ្យត្រង់ ជួសជុលអក្សរធំតូច តម្រៀប បញ្ចូលស្ទួន ហើយសរសេរជា HTTP ឆៅ ជម្រើស cURL វត្ថុ JSON ឬកូដ fetch()។",
  ],
  use: [
    "Clean up headers copied from different tools, or turn them into the format the next tool (curl, fetch, a config file) needs.",
    "សម្អាត header ដែលចម្លងពីឧបករណ៍ផ្សេងៗ ឬបម្លែងទៅទម្រង់ដែលឧបករណ៍បន្ទាប់ត្រូវការ (curl, fetch, ឯកសារកំណត់)។",
  ],
  kind: "formatter",
  options: [
    inputHeaders(),
    selectOpt("style", ["http", "curl", "json", "fetch"], "http", ["Output style.", "រចនាប័ទ្មលទ្ធផល។"]),
    selectOpt("casing", ["canonical", "lower", "keep"], "canonical", [
      "Header name casing (lower is required by HTTP/2).",
      "អក្សរធំតូចនៃឈ្មោះ header (HTTP/2 តម្រូវឱ្យអក្សរតូច)។",
    ]),
    selectOpt("sort", ["none", "alpha", "recommended"], "none", ["Sort order.", "លំដាប់តម្រៀប។"]),
    boolOpt("merge", false, ["Merge duplicate list-based headers (not Set-Cookie).", "បញ្ចូល header បញ្ជីដែលស្ទួន (មិនមែន Set-Cookie)។"]),
    redactOpt(false),
  ],
  samples: [
    {
      input: "content-TYPE: application/json\nACCEPT: text/html\naccept: application/json\nauthorization: Bearer tok123",
      options: { style: "http" },
    },
    {
      input: "X-A: 1\nHost: example.com\nAccept-Encoding: gzip\nAccept-Encoding: br\nContent-Type: text/plain",
      options: { style: "curl", sort: "recommended", merge: true, redact: true },
    },
  ],
  sensitive: true,
  related: ["http-header-parser", "http-header-comparison"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const { block, headers } = headerList(text);
    let hs: HeaderLine[] = o.bool("merge", false) ? mergeDuplicates(headers) : headers.map((h) => ({ ...h }));
    const casing = o.choice("casing", ["canonical", "lower", "keep"] as const, "canonical");
    hs = hs.map((h) => ({
      ...h,
      name: casing === "lower" ? h.name.toLowerCase() : casing === "canonical" ? canonicalHeaderName(h.name) : h.name,
      value: o.bool("redact", false) ? redactHeaderValue(h.name, h.value) : h.value,
    }));
    const sort = o.choice("sort", ["none", "alpha", "recommended"] as const, "none");
    if (sort === "alpha") hs.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    if (sort === "recommended")
      hs.sort((a, b) => rankOf(a.name) - rankOf(b.name) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const style = o.choice("style", ["http", "curl", "json", "fetch"] as const, "http");
    let body: string;
    if (style === "curl") body = `curl ${curlHeaders(hs)}`;
    else if (style === "json") {
      const obj: Record<string, string | string[]> = Object.create(null) as Record<string, string | string[]>;
      for (const h of hs) {
        const cur = obj[h.name];
        obj[h.name] = cur === undefined ? h.value : Array.isArray(cur) ? [...cur, h.value] : [cur, h.value];
      }
      body = JSON.stringify(obj, null, 2);
    } else if (style === "fetch")
      body = `const headers = new Headers();\n${hs.map((h) => `headers.append(${JSON.stringify(h.name)}, ${JSON.stringify(h.value)});`).join("\n")}\n// fetch(url, { headers });`;
    else body = hs.map((h) => `${h.name}: ${h.value}`).join("\n");
    const notes = block.issues.length ? "\n" + section("Fixed while reading", fmtIssues(block.issues)) : "";
    return out(
      body + "\n" + notes,
      style === "json" ? "headers.json" : "headers.txt",
      style === "json" ? "application/json" : "text/plain",
      { headers: hs.length },
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Header Comparison

const headerComparison = defineTool({
  nameKh: "ឧបករណ៍ប្រៀបធៀប HTTP Header",
  desc: [
    "Compares two header blocks case-insensitively and reports headers only in A, only in B, changed values and identical ones; ignore volatile headers such as Date.",
    "ប្រៀបធៀបប្លុក header ពីរដោយមិនប្រកាន់អក្សរធំតូច ហើយរាយការណ៍ header ដែលមានតែក្នុង A តែក្នុង B តម្លៃផ្លាស់ប្តូរ និងដូចគ្នា។ អាចរំលង header ដែលប្រែប្រួលដូចជា Date។",
  ],
  use: [
    "See what a CDN, proxy or new release changed in a response, or why two environments behave differently.",
    "មើលអ្វីដែល CDN, proxy ឬកំណែថ្មីបានផ្លាស់ប្តូរក្នុងការឆ្លើយតប ឬហេតុអ្វីបរិស្ថានពីរដំណើរការខុសគ្នា។",
  ],
  kind: "comparison",
  options: [
    inputHeaders(["Header block A (before).", "ប្លុក header A (មុន)។"]),
    { ...otherOpt, desc: ["Header block B (after).", "ប្លុក header B (ក្រោយ)។"] },
    textOpt("ignore", "date, age, x-request-id", ["Comma separated header names to ignore.", "ឈ្មោះ header ដែលត្រូវរំលង បំបែកដោយក្បៀស។"]),
    boolOpt("valuesCaseSensitive", true, ["Compare values case-sensitively.", "ប្រៀបធៀបតម្លៃដោយប្រកាន់អក្សរធំតូច។"]),
    redactOpt(true),
  ],
  samples: [
    {
      input: "Content-Type: text/html\nCache-Control: max-age=60\nServer: nginx",
      options: { other: "content-type: text/html\nCache-Control: max-age=300\nVia: 1.1 cdn" },
    },
    {
      input: "HTTP/1.1 200 OK\nSet-Cookie: a=1\nSet-Cookie: b=2\nDate: Mon, 01 Jan 2024 00:00:00 GMT\nAuthorization: Bearer old",
      options: {
        other: "HTTP/2 200\nset-cookie: b=2\nset-cookie: a=1\nDate: Tue, 02 Jan 2024 00:00:00 GMT\nAuthorization: Bearer new",
        ignore: "",
        valuesCaseSensitive: false,
      },
    },
  ],
  sensitive: true,
  related: ["http-header-parser", "http-header-formatter"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const a = headerList(text).headers;
    const bText = o.str("other", "", false, null, 2_000_000) ?? "";
    if (!bText.trim()) fail("MISSING_OTHER", ERR.empty);
    const b = headerList(bText).headers;
    const ignore = new Set(
      (o.str("ignore", "", false, null, 2000) ?? "")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean),
    );
    const cs = o.bool("valuesCaseSensitive", true);
    const redact = o.bool("redact", true);
    const group = (hs: HeaderLine[]) => {
      const m = new Map<string, string[]>();
      for (const h of hs) {
        const k = h.name.toLowerCase();
        if (ignore.has(k)) continue;
        m.set(k, [...(m.get(k) ?? []), h.value]);
      }
      return m;
    };
    const ga = group(a);
    const gb = group(b);
    const show = (k: string, v: string[]) => v.map((x) => redactHeaderValue(k, x)).join(redact ? " | " : " | ");
    const norm = (v: string[], k: string) => {
      const list = k === "set-cookie" || KNOWN_HEADER_BY_LOWER.get(k)?.list ? [...v].sort() : v;
      return list.map((x) => (cs ? x : x.toLowerCase())).join("\u0000");
    };
    const onlyA: string[] = [];
    const onlyB: string[] = [];
    const changed: string[] = [];
    const same: string[] = [];
    for (const [k, v] of ga) {
      const w = gb.get(k);
      const shownA = redact ? show(k, v) : v.join(" | ");
      if (!w) onlyA.push(`${canonicalHeaderName(k)}: ${shownA}`);
      else if (norm(v, k) === norm(w, k)) same.push(`${canonicalHeaderName(k)}: ${shownA}`);
      else changed.push(`${canonicalHeaderName(k)}\n  A: ${shownA}\n  B: ${redact ? show(k, w) : w.join(" | ")}`);
    }
    for (const [k, w] of gb) if (!ga.has(k)) onlyB.push(`${canonicalHeaderName(k)}: ${redact ? show(k, w) : w.join(" | ")}`);
    const identical = !onlyA.length && !onlyB.length && !changed.length;
    const text2 = [
      identical
        ? "The header sets are identical (ignoring case, order and the ignored names)."
        : `${onlyA.length} only in A, ${onlyB.length} only in B, ${changed.length} changed, ${same.length} same.`,
      "",
      section("Only in A", onlyA.join("\n")),
      section("Only in B", onlyB.join("\n")),
      section("Changed", changed.join("\n")),
      section("Same", same.join("\n")),
    ].join("\n");
    return out(text2, "header-diff.txt", "text/plain", {
      onlyA: onlyA.length,
      onlyB: onlyB.length,
      changed: changed.length,
      same: same.length,
    });
  }),
}) as ApiTool;

// ------------------------------------------------------------------ chunked decoding + message helpers

/** Decodes a chunked body (LF-normalised) into text. Returns null when it is not valid chunked data. */
export function decodeChunked(body: string): { text: string; chunks: number; trailers: string[] } | null {
  const bytes = utf8(body);
  let i = 0;
  const parts: Uint8Array[] = [];
  let chunks = 0;
  const readLine = (): string | null => {
    const s = i;
    while (i < bytes.length && bytes[i] !== 10) i++;
    if (i >= bytes.length) return null;
    const l = new TextDecoder().decode(bytes.subarray(s, i)).replace(/\r$/, "");
    i++;
    return l;
  };
  for (let guard = 0; guard < 100_000; guard++) {
    const line = readLine();
    if (line === null) return null;
    const m = /^([0-9a-fA-F]+)(?:;.*)?$/.exec(line.trim());
    if (!m) return null;
    const size = parseInt(m[1], 16);
    if (size === 0) {
      const trailers: string[] = [];
      for (;;) {
        const t = readLine();
        if (t === null || t === "") break;
        trailers.push(t);
      }
      return { text: new TextDecoder().decode(concat(parts)), chunks, trailers };
    }
    if (i + size > bytes.length) return null;
    parts.push(bytes.subarray(i, i + size));
    i += size;
    chunks++;
    if (bytes[i] === 13) i++;
    if (bytes[i] !== 10) return null;
    i++;
  }
  return null;
}
function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const r = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    r.set(p, at);
    at += p.length;
  }
  return r;
}

function describeBody(body: string, ct: string | undefined): string[] {
  const lines: string[] = [];
  if (!body) return ["(empty)"];
  const bytes = utf8(body).length;
  lines.push(`${bytes} bytes`);
  const mt = ct ? parseMediaType(ct) : null;
  if (mt?.valid && (mt.subtype === "json" || mt.suffix === "json")) {
    try {
      const j: unknown = JSON.parse(body);
      lines.push(
        `valid JSON (${Array.isArray(j) ? `array of ${j.length}` : j && typeof j === "object" ? `object with ${Object.keys(j).length} keys` : typeof j})`,
      );
    } catch (e) {
      lines.push(`NOT valid JSON: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else if (mt?.valid && `${mt.type}/${mt.subtype}` === "application/x-www-form-urlencoded") {
    const ps = [...new URLSearchParams(body)];
    lines.push(
      `${ps.length} form field(s): ${ps
        .slice(0, 20)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ")}`,
    );
  }
  return lines;
}

// ------------------------------------------------------------------ Request Parser

const requestParser = defineTool({
  nameKh: "ឧបករណ៍វិភាគ HTTP Request",
  desc: [
    "Parses a raw HTTP request (or a cURL command) into method, target, version, URL parts, decoded query, headers, cookies and body, and checks Host, Content-Length and framing.",
    "វិភាគសំណើ HTTP ឆៅ (ឬពាក្យបញ្ជា cURL) ជា method target កំណែ ផ្នែក URL query ដែលបានឌិកូដ header cookie និងខ្លឹមសារ ហើយពិនិត្យ Host Content-Length និងការរៀបចំ។",
  ],
  use: [
    "Understand a request captured from a log, packet dump or proxy and see how a server will interpret each part.",
    "យល់ពីសំណើដែលចាប់បានពីកំណត់ហេតុ packet ឬ proxy ហើយមើលថាម៉ាស៊ីនមេនឹងបកស្រាយផ្នែកនីមួយៗយ៉ាងណា។",
  ],
  kind: "parser",
  options: [{ ...inputOpt, desc: ["The raw HTTP request or a cURL command.", "សំណើ HTTP ឆៅ ឬពាក្យបញ្ជា cURL។"] }, redactOpt(false)],
  samples: [
    {
      input:
        'POST /v1/users?role=admin&tag=a%20b&tag=c HTTP/1.1\nHost: api.example.com\nContent-Type: application/json\nContent-Length: 17\nCookie: sid=abc; theme=dark\n\n{"name":"Ana"}',
    },
    {
      input:
        "curl -X PUT 'https://api.example.com/items/7?dry=1' -H 'Authorization: Bearer abc' -H 'Content-Type: application/x-www-form-urlencoded' -d 'a=1&b=two'",
      options: { redact: true },
    },
  ],
  sensitive: true,
  related: ["http-response-parser", "http-header-parser", "curl-command-parser"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const t = text.trim();
    const fromCurl = /^(\$\s*)?(sudo\s+)?(\S*\/)?curl(\.exe)?\s/i.test(t);
    const msg = parseHttpMessage(fromCurl ? toRawHttp(parseAnyRequest(t)) : text);
    if (msg.kind !== "request")
      fail("NOT_REQUEST", ["This is a response, use the HTTP Response Parser.", "នេះជាការឆ្លើយតប សូមប្រើ HTTP Response Parser។"]);
    const redact = o.bool("redact", false);
    const issues: Issue[] = [...msg.warnings.map((w) => ({ level: "warn" as const, code: "PARSE", message: w }))];
    const hs: HeaderLine[] = msg.headers.map((h, i) => ({ ...h, line: i + 2 }));
    issues.push(
      ...validateHeaders({ start: msg.startLine, headers: hs, issues: [], body: msg.body }, "request", msg.version).filter(
        (i) => i.level !== "info",
      ),
    );
    const target = msg.target ?? "/";
    const host = firstHeader(hs, "host");
    let u: URL | null = null;
    try {
      u = new URL(
        /^https?:\/\//i.test(target) ? target : `http://${host ?? "unknown.invalid"}${target.startsWith("/") ? target : `/${target}`}`,
      );
    } catch {
      issues.push({ level: "error", code: "TARGET", message: `The request target "${target.slice(0, 80)}" is not a valid URL.` });
    }
    const parts: string[] = [];
    parts.push(section("Request line", `Method:  ${msg.method}\nTarget:  ${target}\nVersion: HTTP/${msg.version}`));
    if (u) {
      const q = [...u.searchParams];
      parts.push(
        section(
          "URL",
          `Host:   ${host ?? "(none)"}\nPath:   ${u.pathname}\nQuery:  ${u.search || "(none)"}\n` +
            (q.length ? q.map(([k, v]) => `  ${k} = ${v}`).join("\n") : ""),
        ),
      );
    }
    parts.push(
      section(
        "Headers",
        table(
          ["Name", "Value"],
          hs.map((h) => [canonicalHeaderName(h.name), redact ? redactHeaderValue(h.name, h.value) : h.value]),
        ),
      ),
    );
    const ck = firstHeader(hs, "cookie");
    if (ck)
      parts.push(
        section(
          "Cookies",
          parseCookieHeader(ck)
            .pairs.map((p) => `${p.name} = ${redact ? "<redacted>" : p.value}`)
            .join("\n"),
        ),
      );
    const bodyLen = utf8(msg.body.replace(/\n$/, "")).length;
    const cl = firstHeader(hs, "content-length");
    if (cl && /^\d+$/.test(cl) && Number(cl) !== bodyLen && msg.body)
      issues.push({
        level: "warn",
        code: "CL_MISMATCH",
        message: `Content-Length is ${cl} but the pasted body is ${bodyLen} bytes (pasting often loses the final newline).`,
      });
    if (msg.body) parts.push(section("Body", describeBody(msg.body.replace(/\n$/, ""), firstHeader(hs, "content-type")).join("\n")));
    else if (["POST", "PUT", "PATCH"].includes(msg.method ?? ""))
      issues.push({ level: "info", code: "NO_BODY", message: `${msg.method} without a body.` });
    if (["GET", "HEAD"].includes(msg.method ?? "") && msg.body)
      issues.push({
        level: "warn",
        code: "GET_BODY",
        message: `${msg.method} with a body has no defined semantics; many servers and caches ignore or reject it.`,
      });
    parts.push(section("Checks", fmtIssues(issues) || "No problems found."));
    return out(parts.join("\n"), "request.txt", "text/plain", metaOf(issues, { headers: hs.length }));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Response Parser

const responseParser = defineTool({
  nameKh: "ឧបករណ៍វិភាគ HTTP Response",
  desc: [
    "Parses a raw HTTP response: status line, headers, chunked body decoding, cookies, content analysis and how long a cache may keep it (freshness).",
    "វិភាគការឆ្លើយតប HTTP ឆៅ៖ បន្ទាត់ស្ថានភាព header ការឌិកូដ body chunked cookie ការវិភាគខ្លឹមសារ និងរយៈពេលដែល cache អាចរក្សាទុក (freshness)។",
  ],
  use: [
    "Make sense of a response copied from curl -i, a proxy log or a packet capture, including why it is or is not cacheable.",
    "យល់ពីការឆ្លើយតបដែលចម្លងពី curl -i កំណត់ហេតុ proxy ឬ packet capture រួមទាំងមូលហេតុដែលវាអាច ឬមិនអាចត្រូវបាន cache។",
  ],
  kind: "parser",
  options: [{ ...inputOpt, desc: ["The raw HTTP response.", "ការឆ្លើយតប HTTP ឆៅ។"] }, redactOpt(false)],
  samples: [
    {
      input:
        'HTTP/1.1 200 OK\nDate: Mon, 01 Jan 2024 10:00:00 GMT\nContent-Type: application/json; charset=utf-8\nCache-Control: public, max-age=600\nETag: "abc"\n\n{"ok":true,"items":[1,2]}',
    },
    {
      input:
        "HTTP/1.1 404 Not Found\nTransfer-Encoding: chunked\nContent-Type: text/plain\nLast-Modified: Sun, 31 Dec 2023 10:00:00 GMT\nDate: Mon, 01 Jan 2024 10:00:00 GMT\nSet-Cookie: sid=x; Secure; HttpOnly; SameSite=Lax\n\n5\nhello\n6\n world\n0\n\n",
      options: { redact: true },
    },
  ],
  sensitive: true,
  related: ["http-request-parser", "http-header-parser", "http-status-code-inspector"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const msg = parseHttpMessage(text);
    if (msg.kind !== "response")
      fail("NOT_RESPONSE", ["This is a request, use the HTTP Request Parser.", "នេះជាសំណើ សូមប្រើ HTTP Request Parser។"]);
    const redact = o.bool("redact", false);
    const hs: HeaderLine[] = msg.headers.map((h, i) => ({ ...h, line: i + 2 }));
    const code = msg.status!;
    const info = STATUS_BY_CODE.get(code);
    const issues: Issue[] = [
      ...msg.warnings.map((w) => ({ level: "warn" as const, code: "PARSE", message: w })),
      ...validateHeaders({ start: msg.startLine, headers: hs, issues: [], body: msg.body }, "response", msg.version).filter(
        (i) => i.level !== "info",
      ),
    ];
    const parts: string[] = [
      section(
        "Status line",
        `HTTP/${msg.version} ${code} ${msg.reason || info?.reason || ""}\nClass:  ${info?.cls ?? "unregistered"}\n${info ? info.desc : "Not in the IANA registry."}`,
      ),
    ];
    parts.push(
      section(
        "Headers",
        table(
          ["Name", "Value"],
          hs.map((h) => [canonicalHeaderName(h.name), redact ? redactHeaderValue(h.name, h.value) : h.value]),
        ),
      ),
    );
    let body = msg.body;
    const te = firstHeader(hs, "transfer-encoding");
    if (te && /chunked/i.test(te) && body) {
      const dec = decodeChunked(body);
      if (dec) {
        parts.push(
          section("Chunked body", `${dec.chunks} chunk(s) decoded${dec.trailers.length ? `, trailers: ${dec.trailers.join("; ")}` : ""}`),
        );
        body = dec.text;
      } else
        issues.push({
          level: "error",
          code: "CHUNKED",
          message: "Transfer-Encoding is chunked but the body is not valid chunked data (size line, data, CRLF, final 0 chunk).",
        });
    } else body = body.replace(/\n$/, "");
    const cl = firstHeader(hs, "content-length");
    if (cl && /^\d+$/.test(cl) && body && Number(cl) !== utf8(body).length)
      issues.push({
        level: "warn",
        code: "CL_MISMATCH",
        message: `Content-Length ${cl} differs from the pasted body (${utf8(body).length} bytes).`,
      });
    parts.push(section("Body", describeBody(body, firstHeader(hs, "content-type")).join("\n")));
    const sc = headerValues(hs, "set-cookie").map((v) => {
      const c = parseSetCookie(v);
      return `${c.name} (${validateSetCookie(c).filter((i) => i.level !== "info").length} issue(s))`;
    });
    if (sc.length) parts.push(section("Cookies set", sc.join("\n")));
    const cc = analyzeCacheControl(parseCacheControl(headerValues(hs, "cache-control").join(", ")), "response");
    const date = parseHttpDate(firstHeader(hs, "date") ?? "")?.ms;
    const exp = parseHttpDate(firstHeader(hs, "expires") ?? "")?.ms;
    const lm = parseHttpDate(firstHeader(hs, "last-modified") ?? "")?.ms;
    const maxAge = cc.directives.find((d) => d.name === "max-age");
    let fresh = "";
    if (cc.directives.some((d) => d.name === "no-store")) fresh = "Not stored (no-store).";
    else if (maxAge && /^\d+$/.test(maxAge.value ?? "")) fresh = `Fresh for ${maxAge.value} s from the Date header (max-age).`;
    else if (exp !== undefined && date !== undefined)
      fresh = `Fresh for ${Math.max(0, Math.round((exp - date) / 1000))} s (Expires minus Date).`;
    else if (lm !== undefined && date !== undefined && date > lm)
      fresh = `No explicit freshness: heuristic freshness is about ${Math.round((date - lm) / 10000)} s (10% of the time since Last-Modified), only for cacheable status codes.`;
    else fresh = "No freshness information: caches must revalidate or may not store it.";
    parts.push(section("Caching", [fresh, ...cc.summary].join("\n")));
    parts.push(section("Checks", fmtIssues(issues) || "No problems found."));
    return out(parts.join("\n"), "response.txt", "text/plain", metaOf(issues, { status: code, headers: hs.length }));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Authorization Header Generator

const SCHEMES = ["basic", "bearer", "api-key", "digest", "custom"] as const;

const authorizationGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Authorization Header",
  desc: [
    "Builds Authorization headers: Basic (UTF-8 Base64), Bearer, API-key headers, HTTP Digest (MD5 or SHA-256, computed from the challenge) and custom schemes, with syntax checks.",
    "បង្កើត Authorization header៖ Basic (Base64 UTF-8) Bearer API-key HTTP Digest (MD5 ឬ SHA-256 គណនាពី challenge) និង scheme ផ្ទាល់ខ្លួន ជាមួយការពិនិត្យវាក្យសម្ព័ន្ធ។",
  ],
  use: [
    "Get a correct header and the matching cURL/fetch line for testing an API; use throw-away credentials.",
    "ទទួលបាន header ត្រឹមត្រូវ និងបន្ទាត់ cURL/fetch ដែលត្រូវគ្នាសម្រាប់សាកល្បង API ដោយប្រើព័ត៌មានសម្ងាត់បណ្ដោះអាសន្ន។",
  ],
  kind: "builder",
  options: [
    selectOpt("scheme", SCHEMES, "basic", ["Authentication scheme.", "scheme នៃការផ្ទៀងផ្ទាត់។"]),
    textOpt("username", "Aladdin", [
      "User name (Basic, Digest). Basic user names cannot contain a colon.",
      "ឈ្មោះអ្នកប្រើ (Basic, Digest)។ ឈ្មោះ Basic មិនអាចមានសញ្ញា colon ទេ។",
    ]),
    {
      name: "password",
      type: "password",
      default: "open sesame",
      desc: ["Password (Basic, Digest). Use a test value.", "ពាក្យសម្ងាត់ (Basic, Digest)។ ប្រើតម្លៃសាកល្បង។"],
    },
    {
      name: "token",
      type: "password",
      default: "",
      desc: ["Bearer token, API key value or custom credentials.", "Bearer token តម្លៃ API key ឬព័ត៌មានសម្ងាត់ផ្ទាល់ខ្លួន។"],
    },
    textOpt("headerName", "X-API-Key", [
      "Header name for the API-key scheme, or the scheme name for a custom scheme.",
      "ឈ្មោះ header សម្រាប់ scheme API-key ឬឈ្មោះ scheme សម្រាប់ custom។",
    ]),
    textOpt("realm", "testrealm@host.com", [
      "Digest realm from the WWW-Authenticate challenge.",
      "Digest realm ពី challenge WWW-Authenticate។",
    ]),
    textOpt("nonce", "dcd98b7102dd2f0e8b11d0f600bfb0c093", ["Digest nonce from the challenge.", "Digest nonce ពី challenge។"]),
    textOpt("uri", "/dir/index.html", ["Digest request URI (path and query).", "Digest request URI (path និង query)។"]),
    textOpt("method", "GET", ["Request method (Digest).", "វិធីសាស្ត្រសំណើ (Digest)។"]),
    selectOpt("algorithm", ["MD5", "SHA-256"], "MD5", ["Digest algorithm.", "ក្បួនដោះស្រាយ Digest។"]),
    selectOpt("qop", ["auth", "none"], "auth", ["Digest quality of protection.", "គុណភាពនៃការការពារ Digest។"]),
    textOpt("cnonce", "0a4f113b", ["Digest client nonce.", "Digest client nonce។"]),
    textOpt("opaque", "5ccc069c403ebaf9f0171e9517f40e41", [
      "Digest opaque value from the challenge (optional).",
      "តម្លៃ opaque របស់ Digest ពី challenge (ជម្រើស)។",
    ]),
    redactOpt(false),
  ],
  samples: [
    { options: { scheme: "basic", username: "Aladdin", password: "open sesame" } },
    { options: { scheme: "digest", username: "Mufasa", password: "Circle Of Life" } },
  ],
  sensitive: true,
  related: ["http-header-validator", "http-header-generator"],
  ui: { outputLanguage: "text" },
  tips: [
    [
      "Basic is only Base64: always use HTTPS, never put real passwords in shared links.",
      "Basic គ្រាន់តែជា Base64៖ ប្រើ HTTPS ជានិច្ច កុំដាក់ពាក្យសម្ងាត់ពិតក្នុងតំណចែករំលែក។",
    ],
  ],
  verify: { label: ["Send it with curl", "ផ្ញើដោយ curl"], command: "curl -i -H 'Authorization: <value>' https://example.com/" },
  run: fromForm(async (o) => {
    const scheme = o.choice("scheme", SCHEMES, "basic");
    const user = o.str("username", "", false, null, 512) ?? "";
    const pass = o.str("password", "", false, null, 2048) ?? "";
    const token = (o.str("token", "", false, null, 8192) ?? "").trim();
    const hname = (o.str("headerName", "X-API-Key", false, null, 128) ?? "X-API-Key").trim();
    let name = "Authorization";
    let value: string;
    const notes: string[] = [];
    const check = (v: string, what: string) => {
      const bad = fieldValueProblem(v);
      if (bad) fail("UNSAFE_VALUE", ["{what} {bad}.", "{what} {bad}។"], { what, bad });
    };
    if (scheme === "basic") {
      if (!user) fail("MISSING_USER", ["Enter a user name.", "សូមបញ្ចូលឈ្មោះអ្នកប្រើ។"]);
      if (user.includes(":"))
        fail("USER_COLON", ["A Basic user name must not contain a colon (RFC 7617).", "ឈ្មោះអ្នកប្រើ Basic មិនត្រូវមាន colon ទេ (RFC 7617)។"]);
      value = basicAuthValue(user, pass);
      notes.push("Basic: user:password in Base64 (UTF-8), not encrypted. HTTPS only.");
    } else if (scheme === "bearer") {
      if (!token) fail("MISSING_TOKEN", ["Enter the token.", "សូមបញ្ចូល token។"]);
      if (!TOKEN68_RE.test(token))
        fail("TOKEN68", [
          "A Bearer token may only contain A-Z a-z 0-9 - . _ ~ + / and trailing =.",
          "Bearer token អាចមានតែ A-Z a-z 0-9 - . _ ~ + / និង = នៅចុងប៉ុណ្ណោះ។",
        ]);
      value = `Bearer ${token}`;
      if (/^eyJ/.test(token)) notes.push("Looks like a JWT: decode it with the JWT tools; never log it.");
    } else if (scheme === "api-key") {
      if (!token) fail("MISSING_TOKEN", ["Enter the API key.", "សូមបញ្ចូល API key។"]);
      if (!isToken(hname)) fail("HEADER_NAME", ["The header name must be an HTTP token.", "ឈ្មោះ header ត្រូវតែជា HTTP token។"]);
      check(token, "The key");
      name = canonicalHeaderName(hname);
      value = token;
      notes.push("Prefer a header over a query parameter: URLs end up in logs, history and Referer.");
    } else if (scheme === "digest") {
      const alg = o.choice("algorithm", ["MD5", "SHA-256"] as const, "MD5");
      const qop = o.choice("qop", ["auth", "none"] as const, "auth");
      value = await digestAuthorization({
        username: user,
        password: pass,
        realm: o.str("realm", "", false, null, 256) ?? "",
        nonce: o.str("nonce", "", false, null, 256) ?? "",
        uri: o.str("uri", "/", false, null, 2048) ?? "/",
        method: o.str("method", "GET", false, null, 16) ?? "GET",
        algorithm: alg,
        qop: qop === "none" ? "" : "auth",
        nc: "00000001",
        cnonce: o.str("cnonce", "0a4f113b", false, null, 128) ?? "",
        opaque: o.str("opaque", "", false, null, 256) ?? "",
      });
      for (const v of [user, value]) check(v, "A Digest field");
      notes.push(
        "Digest sends a hash of the password, not the password; MD5 is weak: prefer SHA-256 or Bearer over HTTPS.",
        "The response is computed for the given nonce, nc=00000001 and cnonce; a server accepts it only for its own challenge.",
      );
    } else {
      if (!isToken(hname)) fail("SCHEME_NAME", ["The scheme name must be an HTTP token.", "ឈ្មោះ scheme ត្រូវតែជា HTTP token។"]);
      if (!token) fail("MISSING_TOKEN", ["Enter the credentials.", "សូមបញ្ចូលព័ត៌មានសម្ងាត់។"]);
      check(token, "The credentials");
      value = `${hname} ${token}`;
    }
    const shown = o.bool("redact", false) ? redactHeaderValue(name, value) : value;
    const text = [
      `${name}: ${shown}`,
      "",
      "cURL:",
      `curl -H ${shq(`${name}: ${shown}`)} https://api.example.com/`,
      "",
      "fetch:",
      `fetch(url, { headers: { ${JSON.stringify(name)}: ${JSON.stringify(shown)} } });`,
      "",
      ...notes.map((n) => `Note: ${n}`),
    ].join("\n");
    return out(text + "\n", "authorization.txt", "text/plain", { scheme });
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Accept Header Generator

const ACCEPT_KINDS = ["Accept", "Accept-Language", "Accept-Encoding", "Accept-Charset"] as const;
const ACCEPT_PRESETS: Record<string, [string, string[]]> = {
  browser: ["Accept", ["text/html", "application/xhtml+xml", "application/xml;q=0.9", "image/avif", "image/webp", "*/*;q=0.8"]],
  "json-api": ["Accept", ["application/json", "application/problem+json;q=0.9", "*/*;q=0.1"]],
  "english-first": ["Accept-Language", ["en-US", "en;q=0.9", "km;q=0.7", "*;q=0.1"]],
  "modern-compression": ["Accept-Encoding", ["br", "zstd", "gzip", "identity;q=0"]],
};

const acceptGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Accept Header",
  desc: [
    "Builds Accept, Accept-Language, Accept-Encoding and Accept-Charset headers from a list, with automatic q-values, validation and the resulting preference order.",
    "បង្កើត header Accept, Accept-Language, Accept-Encoding និង Accept-Charset ពីបញ្ជី ជាមួយ q-value ស្វ័យប្រវត្តិ ការផ្ទៀងផ្ទាត់ និងលំដាប់ចំណូលចិត្តលទ្ធផល។",
  ],
  use: [
    "Express client preferences correctly (for example JSON first, HTML as fallback) and see how a server will rank them.",
    "បង្ហាញចំណូលចិត្តរបស់ client ឱ្យត្រឹមត្រូវ (ឧ. JSON មុន HTML ជាជម្រើសបម្រុង) ហើយមើលថាម៉ាស៊ីនមេនឹងចាត់ថ្នាក់យ៉ាងណា។",
  ],
  kind: "builder",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: ["One value per line, optionally with ;q=. Empty uses the preset.", "មួយតម្លៃក្នុងមួយបន្ទាត់ អាចមាន ;q=។ ទទេ ប្រើ preset។"],
    },
    selectOpt("header", ACCEPT_KINDS, "Accept", ["Which header to build.", "header ដែលត្រូវបង្កើត។"]),
    selectOpt("preset", ["none", ...Object.keys(ACCEPT_PRESETS)], "none", [
      "Start from a common preset when the list is empty.",
      "ចាប់ផ្តើមពី preset ទូទៅពេលបញ្ជីទទេ។",
    ]),
    boolOpt("autoQ", false, [
      "Assign descending q-values (1, 0.9, 0.8 ...) to values without one.",
      "កំណត់ q-value ចុះក្រោម (1, 0.9, 0.8 ...) ដល់តម្លៃដែលគ្មាន q។",
    ]),
  ],
  samples: [
    { input: "application/json\ntext/html;q=0.9\n*/*;q=0.1", options: { header: "Accept" } },
    { input: "km-KH\nen-US\nfr", options: { header: "Accept-Language", autoQ: true } },
  ],
  related: ["http-content-negotiation-tester", "http-header-validator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    let header = o.choice("header", ACCEPT_KINDS, "Accept");
    let lines = text
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const preset = o.str("preset", "none", false, null, 64) ?? "none";
    if (!lines.length) {
      const p = ACCEPT_PRESETS[preset];
      if (!p) fail("MISSING_INPUT", ERR.empty);
      header = p[0] as typeof header;
      lines = p[1];
    }
    if (lines.length > 100) fail("TOO_MANY", ["At most 100 values.", "អតិបរមា ១០០ តម្លៃ។"]);
    const values = lines.map((l) => {
      const m = /^(.*?);\s*q=([^;]+)$/i.exec(l);
      if (m) return { value: m[1].trim(), q: Number(m[2]), raw: l };
      return { value: l, q: null as number | null, raw: l };
    });
    const hasQ = values.some((v) => v.q !== null);
    const badQ = values.some((v) => v.q !== null && !(v.q >= 0 && v.q <= 1));
    const built =
      badQ || values.some((v) => v.value.includes(";q=")) ? lines.join(", ") : buildAccept(values, o.bool("autoQ", false) && !hasQ);
    const kind = header === "Accept" ? "media" : header === "Accept-Language" ? "language" : "token";
    const parsed = parseAccept(built, kind);
    const issues = parsed.issues;
    const order = sortAccept(parsed.items);
    const text2 = [
      `${header}: ${built}`,
      "",
      section(
        "Preference order",
        order
          .map(
            (i, n) =>
              `${n + 1}. ${i.value}${i.params.length ? ";" + i.params.map((p) => `${p.name}=${p.value}`).join(";") : ""}  q=${i.q}${i.q === 0 ? "  (not acceptable)" : ""}`,
          )
          .join("\n"),
      ),
      section("Checks", fmtIssues(issues) || "No problems found."),
      `cURL: curl -H ${shq(`${header}: ${built}`)} https://api.example.com/`,
    ].join("\n");
    return out(text2 + "\n", "accept-header.txt", "text/plain", metaOf(issues, { values: parsed.items.length }));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Content-Type Generator

const CT_TYPES: Record<string, string> = {
  json: "application/json",
  "problem-json": "application/problem+json",
  "json-patch": "application/json-patch+json",
  "merge-patch": "application/merge-patch+json",
  ndjson: "application/x-ndjson",
  graphql: "application/graphql-response+json",
  xml: "application/xml",
  html: "text/html",
  plain: "text/plain",
  css: "text/css",
  javascript: "text/javascript",
  csv: "text/csv",
  "event-stream": "text/event-stream",
  "form-urlencoded": "application/x-www-form-urlencoded",
  "multipart-form-data": "multipart/form-data",
  "multipart-mixed": "multipart/mixed",
  "octet-stream": "application/octet-stream",
  pdf: "application/pdf",
  png: "image/png",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  custom: "",
};
const BCHARS = /^[0-9A-Za-z'()+_,\-./:=?]([0-9A-Za-z'()+_,\-./:= ?]{0,68}[0-9A-Za-z'()+_,\-./:=?])?$/;

const contentTypeGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Content-Type",
  desc: [
    "Builds a Content-Type header for common media types with charset, multipart boundary and extra parameters, quoting values correctly and warning about wrong or redundant parameters.",
    "បង្កើត header Content-Type សម្រាប់ប្រភេទ media ទូទៅ ជាមួយ charset multipart boundary និងប៉ារ៉ាម៉ែត្របន្ថែម ដោយដាក់សញ្ញាសម្រង់ត្រឹមត្រូវ និងព្រមានពីប៉ារ៉ាម៉ែត្រខុស ឬលើស។",
  ],
  use: [
    "Get the exact header for a request body or response, for example multipart/form-data with a safe boundary, instead of guessing.",
    "ទទួលបាន header ត្រឹមត្រូវសម្រាប់ body សំណើ ឬការឆ្លើយតប ឧ. multipart/form-data ជាមួយ boundary សុវត្ថិភាព ជំនួសឱ្យការទាយ។",
  ],
  kind: "builder",
  options: [
    selectOpt("type", Object.keys(CT_TYPES), "json", [
      "Media type preset (custom uses the field below).",
      "preset ប្រភេទ media (custom ប្រើវាលខាងក្រោម)។",
    ]),
    textOpt("mediaType", "application/vnd.example.v1+json", [
      "Media type for the custom preset (type/subtype).",
      "ប្រភេទ media សម្រាប់ preset custom (type/subtype)។",
    ]),
    selectOpt("charset", ["", "utf-8", "iso-8859-1", "utf-16"], "", [
      "Charset parameter (empty = none).",
      "ប៉ារ៉ាម៉ែត្រ charset (ទទេ = គ្មាន)។",
    ]),
    textOpt("boundary", "", ["Multipart boundary (empty = generated from the seed).", "boundary របស់ multipart (ទទេ = បង្កើតពី seed)។"]),
    textOpt("seed", "shadowtools", [
      "Seed for the generated boundary (same seed, same boundary).",
      "Seed សម្រាប់ boundary ដែលបានបង្កើត (seed ដូចគ្នា boundary ដូចគ្នា)។",
    ]),
    areaOpt("params", "", [
      "Extra parameters, one name=value per line (for example profile=...).",
      "ប៉ារ៉ាម៉ែត្របន្ថែម មួយ name=value ក្នុងមួយបន្ទាត់ (ឧ. profile=...)។",
    ]),
  ],
  samples: [{ options: { type: "json", charset: "utf-8" } }, { options: { type: "multipart-form-data", seed: "demo", params: "" } }],
  related: ["http-content-type-detector", "http-accept-header-generator", "multipart-form-data-tester"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const t = o.choice("type", Object.keys(CT_TYPES) as [string, ...string[]], "json");
    const mime = (t === "custom" ? (o.str("mediaType", "", false, null, 200) ?? "").trim() : CT_TYPES[t]).toLowerCase();
    if (!/^[^/\s;]+\/[^/\s;]+$/.test(mime) || !mime.split("/").every(isToken))
      fail("BAD_MEDIA_TYPE", ["Enter a media type like type/subtype.", "សូមបញ្ចូលប្រភេទ media ដូច type/subtype។"]);
    const [type, subtype] = mime.split("/");
    const params: { name: string; value: string }[] = [];
    const charset = o.str("charset", "", false, null, 32) ?? "";
    if (charset) params.push({ name: "charset", value: charset });
    const issues: Issue[] = [];
    if (type === "multipart") {
      let b = (o.str("boundary", "", false, null, 200) ?? "").trim();
      if (!b) b = `----LearningModeBoundary${fnv1a64(utf8(o.str("seed", "shadowtools", false, null, 200) ?? ""))}`;
      if (!BCHARS.test(b))
        fail("BOUNDARY", [
          "The boundary must be 1 to 70 characters from RFC 2046 bchars and not end with a space.",
          "boundary ត្រូវមាន ១ ដល់ ៧០ តួអក្សរពី RFC 2046 bchars ហើយមិនបញ្ចប់ដោយចន្លោះ។",
        ]);
      params.push({ name: "boundary", value: b });
      issues.push({
        level: "info",
        code: "BOUNDARY_NOTE",
        message:
          "The boundary must not occur inside any part; random boundaries make that practically certain. Delimiters in the body are `--boundary`, closing `--boundary--`.",
      });
    }
    for (const line of (o.str("params", "", false, null, 4000) ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)) {
      const i = line.indexOf("=");
      if (i < 1) fail("PARAM", ["Parameter lines must be name=value.", "បន្ទាត់ប៉ារ៉ាម៉ែត្រត្រូវតែជា name=value។"]);
      const name = line.slice(0, i).trim().toLowerCase();
      const value = line.slice(i + 1).trim();
      if (!isToken(name) || fieldValueProblem(value))
        fail("PARAM", ["Invalid parameter {line}.", "ប៉ារ៉ាម៉ែត្រមិនត្រឹមត្រូវ {line}។"], { line: line.slice(0, 40) });
      params.push({ name, value });
    }
    if (/json$/.test(subtype) && charset)
      issues.push({
        level: "warn",
        code: "JSON_CHARSET",
        message: "JSON is always UTF-8: omit charset (it is not defined for application/json).",
      });
    if (type === "text" && !charset && !["event-stream"].includes(subtype))
      issues.push({ level: "info", code: "TEXT_CHARSET", message: "For text/* add charset=utf-8 so clients do not guess." });
    if (type === "image" && charset)
      issues.push({ level: "warn", code: "IMG_CHARSET", message: "charset has no meaning for binary types." });
    if (mime === "application/x-www-form-urlencoded" && charset)
      issues.push({
        level: "info",
        code: "FORM_CHARSET",
        message: "charset is ignored for form-urlencoded; the body is percent-encoded ASCII.",
      });
    if (mime === "multipart/form-data")
      issues.push({
        level: "info",
        code: "FORM_NOTE",
        message: "Let your HTTP client set this header: it must carry the boundary it used for the body.",
      });
    const header = formatMediaType({ type, subtype, params });
    const re = parseMediaType(header);
    issues.push(...re.issues);
    const body = [
      `Content-Type: ${header}`,
      "",
      `cURL: curl -H ${shq(`Content-Type: ${header}`)} --data-binary @body https://api.example.com/`,
      "",
      section("Checks", fmtIssues(issues) || "No problems found."),
      isCompressibleType(mime)
        ? "Compressible: enable gzip/brotli on the wire."
        : "Usually already compressed or binary: do not compress again.",
    ].join("\n");
    return out(body + "\n", "content-type.txt", "text/plain", metaOf(issues));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Content-Type Detector

function readInput(text: string, format: string): { bytes: Uint8Array; how: string } {
  const t = text.trim();
  const dataUrl = /^data:([^,;]*)(;base64)?,(.*)$/is.exec(t);
  if (dataUrl && format === "auto") {
    if (dataUrl[2]) {
      const b = fromBase64(dataUrl[3]);
      if (b) return { bytes: b, how: "data URL (Base64)" };
    } else return { bytes: utf8(decodeURIComponent(dataUrl[3])), how: "data URL" };
  }
  if (format === "hex" || (format === "auto" && /^(0x)?([0-9a-fA-F]{2}[\s:,-]?){4,}$/.test(t) && /[\s:,-]|^0x/.test(t))) {
    const b = fromHex(t);
    if (!b) fail("BAD_HEX", ["The hex input is not valid (pairs of hex digits).", "ទិន្នន័យ hex មិនត្រឹមត្រូវ (គូខ្ទង់ hex)។"]);
    return { bytes: b, how: "hex" };
  }
  if (format === "base64" || (format === "auto" && /^[A-Za-z0-9+/_-]{12,}={0,2}$/.test(t))) {
    const b = fromBase64(t);
    if (b && (format === "base64" || sniffBytes(b))) return { bytes: b, how: "Base64" };
    if (format === "base64") fail("BAD_BASE64", ["The Base64 input is not valid.", "ទិន្នន័យ Base64 មិនត្រឹមត្រូវ។"]);
  }
  return { bytes: utf8(text), how: "text (UTF-8)" };
}

const contentTypeDetector = defineTool({
  nameKh: "ឧបករណ៍រក HTTP Content-Type",
  desc: [
    "Detects the media type of content from magic bytes (PNG, PDF, ZIP, gzip, WASM ...) or text structure (JSON, XML, HTML, SVG, CSV, form data), a file name and an optional declared Content-Type, and flags mismatches.",
    "រកប្រភេទ media នៃខ្លឹមសារពី magic bytes (PNG, PDF, ZIP, gzip, WASM ...) ឬរចនាសម្ព័ន្ធអត្ថបទ (JSON, XML, HTML, SVG, CSV, form) ឈ្មោះឯកសារ និង Content-Type ដែលប្រកាស ហើយបង្ហាញភាពមិនត្រូវគ្នា។",
  ],
  use: [
    "Choose the right Content-Type for a download or API response, or find out why a browser treats a file differently from what the server declared.",
    "ជ្រើស Content-Type ត្រឹមត្រូវសម្រាប់ការទាញយក ឬការឆ្លើយតប API ឬរកមូលហេតុដែលកម្មវិធីរុករកចាត់ទុកឯកសារខុសពីអ្វីដែលម៉ាស៊ីនមេប្រកាស។",
  ],
  kind: "analyzer",
  options: [
    {
      ...inputOpt,
      desc: [
        "The content: text, hex bytes (89 50 4E 47), Base64 or a data: URL.",
        "ខ្លឹមសារ៖ អត្ថបទ បៃ hex (89 50 4E 47) Base64 ឬ data: URL។",
      ],
    },
    selectOpt("inputFormat", ["auto", "text", "hex", "base64"], "auto", ["How to read the input.", "របៀបអានទិន្នន័យ។"]),
    textOpt("filename", "", ["Optional file name; the extension gives a second opinion.", "ឈ្មោះឯកសារតាមជម្រើស ផ្នែកបន្ថែមផ្តល់ការគិតទីពីរ។"]),
    textOpt("declared", "", [
      "Optional declared Content-Type header value to compare with.",
      "តម្លៃ Content-Type ដែលប្រកាសតាមជម្រើស សម្រាប់ប្រៀបធៀប។",
    ]),
  ],
  samples: [
    { input: "89 50 4E 47 0D 0A 1A 0A 00 00 00 0D 49 48 44 52", options: { filename: "logo.png" } },
    { input: '{"id": 7, "tags": ["a", "b"]}', options: { declared: "text/plain; charset=utf-8", filename: "data.json" } },
  ],
  related: ["http-content-type-generator", "http-content-negotiation-tester"],
  limits: [
    "Detection is heuristic (like browser MIME sniffing) and covers common formats, not the whole IANA registry; Office files are reported as ZIP.",
    "ការរកឃើញជា heuristic (ដូច MIME sniffing របស់កម្មវិធីរុករក) គ្របដណ្តប់ទម្រង់ទូទៅ មិនមែនបញ្ជី IANA ទាំងមូលទេ ឯកសារ Office ត្រូវបានរាយការណ៍ជា ZIP។",
  ],
  run: fromText((text, o) => {
    const { bytes, how } = readInput(text, o.choice("inputFormat", ["auto", "text", "hex", "base64"] as const, "auto"));
    const sig = sniffBytes(bytes);
    const textual = sig ? null : sniffText(new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 200_000)));
    const found = sig ?? textual!;
    const issues: Issue[] = [];
    const fname = (o.str("filename", "", false, null, 255) ?? "").trim();
    const ext = /\.([A-Za-z0-9]+)$/.exec(fname)?.[1].toLowerCase();
    const extMime = ext ? MIME_BY_EXT.get(ext) : undefined;
    const declared = (o.str("declared", "", false, null, 500) ?? "").trim();
    const lines = [
      `Read as:    ${how}, ${bytes.length} bytes`,
      `Detected:   ${found.mime}  (${found.label}; ${found.via}, ${found.confidence} confidence)`,
    ];
    if (fname) lines.push(`File name:  ${fname} -> ${extMime ?? (ext ? `unknown extension .${ext}` : "no extension")}`);
    if (
      extMime &&
      extMime !== found.mime &&
      !(found.mime === "application/zip" && /officedocument|java|zip/.test(extMime)) &&
      !(found.mime === "text/plain")
    )
      issues.push({
        level: "warn",
        code: "EXT_MISMATCH",
        message: `The extension suggests ${extMime} but the content looks like ${found.mime}.`,
      });
    if (declared) {
      const d = parseMediaType(declared);
      issues.push(...d.issues);
      const dm = d.valid ? `${d.type}/${d.subtype}` : "";
      lines.push(`Declared:   ${declared}`);
      if (d.valid && dm !== found.mime && dm !== "application/octet-stream") {
        const fuzzy =
          (dm === "text/plain" && found.mime.startsWith("text/")) ||
          (dm === "application/xml" && /xml/.test(found.mime)) ||
          (found.mime === "application/zip" && /zip|officedocument|java/.test(dm));
        if (!fuzzy)
          issues.push({
            level: "warn",
            code: "TYPE_MISMATCH",
            message: `Declared ${dm} but the content looks like ${found.mime}. Browsers may sniff it; send the correct type and X-Content-Type-Options: nosniff.`,
          });
        if (dm.startsWith("text/") && /html|svg/.test(found.mime))
          issues.push({
            level: "error",
            code: "SNIFF_XSS",
            message:
              "The content is HTML/SVG but is declared as another text type: without nosniff an old browser may execute it (stored XSS risk).",
          });
      }
      if (d.valid && dm === found.mime && found.mime.startsWith("text/") && !d.charset)
        issues.push({ level: "info", code: "CHARSET", message: "Add charset=utf-8 to the declared type." });
    }
    const recommended =
      found.mime.startsWith("text/") || /json|xml/.test(found.mime)
        ? found.mime === "application/json"
          ? found.mime
          : `${found.mime}; charset=utf-8`
        : found.mime;
    lines.push(`Recommended Content-Type: ${recommended}`, `Compressible on the wire: ${isCompressibleType(found.mime) ? "yes" : "no"}`);
    const same = MIME_TABLE.filter((m) => m.mime === found.mime).map((m) => `.${m.ext}`);
    if (same.length) lines.push(`Typical extensions: ${same.join(" ")}`);
    return out(
      lines.join("\n") + "\n\n" + section("Checks", fmtIssues(issues) || "No problems found."),
      "content-type.txt",
      "text/plain",
      metaOf(issues, { mime: found.mime, bytes: bytes.length }),
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Cache-Control Generator

const ccPresetKeys = ["custom", ...Object.keys(CACHE_PRESETS)];

const cacheControlGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Cache-Control",
  desc: [
    "Builds a Cache-Control header from presets or individual directives, or analyses an existing one: conflicts (public+private, no-store+max-age), plain-language freshness summary and server snippets.",
    "បង្កើត header Cache-Control ពី preset ឬ directive នីមួយៗ ឬវិភាគ header ដែលមាន៖ ជម្លោះ (public+private, no-store+max-age) សង្ខេប freshness ជាភាសាសាមញ្ញ និងកូដម៉ាស៊ីនមេ។",
  ],
  use: [
    "Decide how browsers and CDNs may cache a response and prove the header says what you intend before deploying it.",
    "សម្រេចថាកម្មវិធីរុករក និង CDN អាច cache ការឆ្លើយតបយ៉ាងណា ហើយបញ្ជាក់ថា header និយាយអ្វីដែលអ្នកចង់បានមុនដាក់ដាច់ដោយឡែក។",
  ],
  kind: "builder",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: [
        "Optional existing Cache-Control value to analyse instead of building.",
        "តម្លៃ Cache-Control ដែលមានស្រាប់ សម្រាប់វិភាគជំនួសការបង្កើត។",
      ],
    },
    selectOpt("direction", ["response", "request"], "response", [
      "Whether the header is on a response or a request.",
      "header នៅលើការឆ្លើយតប ឬសំណើ។",
    ]),
    selectOpt("preset", ccPresetKeys, "static-immutable", ["Preset (custom uses the switches below).", "preset (custom ប្រើកុងតាក់ខាងក្រោម)។"]),
    boolOpt("public", false, ["Allow shared caches to store it.", "អនុញ្ញាត shared cache ឱ្យរក្សាទុក។"]),
    boolOpt("private", false, ["Only the browser cache may store it.", "មានតែ cache កម្មវិធីរុករកអាចរក្សាទុក។"]),
    boolOpt("noCache", false, ["Store but revalidate before every use.", "រក្សាទុកប៉ុន្តែផ្ទៀងផ្ទាត់ឡើងវិញមុនប្រើរាល់ដង។"]),
    boolOpt("noStore", false, ["Never store.", "កុំរក្សាទុក។"]),
    boolOpt("noTransform", false, ["Intermediaries must not modify the body.", "ស្ថានីយកណ្តាលមិនត្រូវកែប្រែខ្លឹមសារ។"]),
    boolOpt("mustRevalidate", false, ["Never serve stale.", "កុំបម្រើខ្លឹមសារហួសសុពលភាព។"]),
    boolOpt("proxyRevalidate", false, ["Like must-revalidate for shared caches only.", "ដូច must-revalidate សម្រាប់ shared cache តែប៉ុណ្ណោះ។"]),
    boolOpt("immutable", false, ["The response never changes while fresh.", "ការឆ្លើយតបមិនប្តូរពេលនៅ fresh។"]),
    numOpt("maxAge", -1, -1, 2147483648, ["max-age in seconds (-1 = omit).", "max-age គិតជាវិនាទី (-1 = មិនដាក់)។"]),
    numOpt("sMaxAge", -1, -1, 2147483648, [
      "s-maxage in seconds for shared caches (-1 = omit).",
      "s-maxage គិតជាវិនាទី សម្រាប់ shared cache (-1 = មិនដាក់)។",
    ]),
    numOpt("staleWhileRevalidate", -1, -1, 2147483648, [
      "stale-while-revalidate seconds (-1 = omit).",
      "stale-while-revalidate វិនាទី (-1 = មិនដាក់)។",
    ]),
    numOpt("staleIfError", -1, -1, 2147483648, ["stale-if-error seconds (-1 = omit).", "stale-if-error វិនាទី (-1 = មិនដាក់)។"]),
  ],
  samples: [
    { options: { preset: "static-immutable" } },
    { input: "public, private, no-store, max-age=60, immutable, foo=bar", options: {} },
  ],
  related: ["http-header-validator", "http-etag-generator", "http-conditional-request-builder"],
  ui: { outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const direction = o.choice("direction", ["response", "request"] as const, "response");
    let value = text.trim();
    if (value) {
      const bad = fieldValueProblem(value);
      if (bad) fail("UNSAFE_VALUE", ["The value {bad}.", "តម្លៃ {bad}។"], { bad });
    } else {
      const preset = o.str("preset", "static-immutable", false, null, 64) ?? "";
      const n = (k: string) => {
        const v = o.int(k, -1, -1, 2147483648);
        return v < 0 ? null : v;
      };
      const spec: CacheControlSpec =
        preset !== "custom" && CACHE_PRESETS[preset]
          ? CACHE_PRESETS[preset]
          : {
              public: o.bool("public"),
              private: o.bool("private"),
              noCache: o.bool("noCache"),
              noStore: o.bool("noStore"),
              noTransform: o.bool("noTransform"),
              mustRevalidate: o.bool("mustRevalidate"),
              proxyRevalidate: o.bool("proxyRevalidate"),
              immutable: o.bool("immutable"),
              maxAge: n("maxAge"),
              sMaxAge: n("sMaxAge"),
              staleWhileRevalidate: n("staleWhileRevalidate"),
              staleIfError: n("staleIfError"),
            };
      value = buildCacheControl(spec);
      if (!value) fail("EMPTY_RESULT", ["No directive selected.", "មិនបានជ្រើស directive ទេ។"]);
    }
    const a = analyzeCacheControl(parseCacheControl(value), direction);
    const safe = /^[\w=, -]+$/.test(value);
    const snippets = safe
      ? [
          section(
            "Server snippets",
            [
              `nginx:   add_header Cache-Control "${value}" always;`,
              `Apache:  Header set Cache-Control "${value}"`,
              `Express: res.set("Cache-Control", ${JSON.stringify(value)});`,
              `Spring:  ResponseEntity.ok().header("Cache-Control", ${JSON.stringify(value)})`,
            ].join("\n"),
          ),
        ]
      : [];
    const body = [
      `Cache-Control: ${value}`,
      "",
      section("What it means", a.summary.join("\n")),
      section("Checks", fmtIssues(a.issues) || "No problems found."),
      ...snippets,
    ].join("\n");
    return out(body, "cache-control.txt", "text/plain", metaOf(a.issues));
  }),
}) as ApiTool;

export const HTTP_HEADER_TOOLS: Record<string, ApiTool> = {
  "http-header-generator": headerGenerator,
  "http-header-parser": headerParser,
  "http-header-validator": headerValidator,
  "http-header-formatter": headerFormatter,
  "http-header-comparison": headerComparison,
  "http-request-parser": requestParser,
  "http-response-parser": responseParser,
  "http-content-type-detector": contentTypeDetector,
  "http-content-type-generator": contentTypeGenerator,
  "http-accept-header-generator": acceptGenerator,
  "http-authorization-header-generator": authorizationGenerator,
  "http-cache-control-generator": cacheControlGenerator,
};
