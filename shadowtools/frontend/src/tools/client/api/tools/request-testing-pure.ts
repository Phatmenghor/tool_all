/* API Request & Testing: the pure tools (nothing is sent): request builder / editor / validator / formatter / comparison and the response tools. */
import { Opts } from "../../shared/opts";
import {
  defineTool,
  fail,
  fromBoth,
  fromText,
  out,
  selectOpt,
  textOf,
  boolOpt,
  type ApiOption,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { METHODS, getHeader, parseAnyRequest, parseHttpUrl, toCurl, toRawHttp, type HeaderPair, type RequestSpec } from "../core/request";
import { FORBIDDEN_HEADERS, classifyHost } from "../core/send";
import { isSecretHeader } from "../core/request";
import {
  assertionReport,
  byteLength,
  diffHeaders,
  diffJson,
  diffLines,
  evaluateAssertions,
  formatBytes,
  headerValue,
  parseResponseAny,
  prettyBody,
  tryJson,
  type DiffEntry,
  type ParsedResponse,
} from "../core/http-assert";
import { findVariables } from "../core/vars";
import { buildRequest, inputBox, netOptions, parseHeaderLines } from "../core/net-tool";

const reqInput = (desc: Pair): ApiOption => ({ name: "input", type: "textarea", default: "", required: true, desc });
const REQ_IN: Pair = [
  "The request: a cURL command, a raw HTTP request or a JSON spec {method,url,headers,body,auth}.",
  "សំណើ៖ ពាក្យបញ្ជា cURL សំណើ HTTP ឆៅ ឬ JSON spec {method,url,headers,body,auth}។",
];
const RES_IN: Pair = [
  "The response: a raw HTTP response (HTTP/1.1 200 OK ...) or JSON {status, headers, body}.",
  "ការឆ្លើយតប៖ ការឆ្លើយតប HTTP ឆៅ (HTTP/1.1 200 OK ...) ឬ JSON {status, headers, body}។",
];
const formatOpt = (def: string, vals: readonly string[] = ["curl", "http", "json"]): ApiOption =>
  selectOpt("format", vals, def, ["Output format of the request.", "ទម្រង់លទ្ធផលនៃសំណើ។"]);

// ------------------------------------------------------------------ request writers

const canonicalName = (n: string): string =>
  n
    .split("-")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join("-");

function redactSpec(spec: RequestSpec): RequestSpec {
  return {
    ...spec,
    headers: spec.headers.map((h) => (isSecretHeader(h.name) ? { ...h, value: "<redacted>" } : h)),
    auth:
      spec.auth?.type === "bearer"
        ? { type: "bearer", token: "<redacted>" }
        : spec.auth?.type === "basic"
          ? { type: "basic", user: spec.auth.user, pass: "<redacted>" }
          : spec.auth,
  };
}

export function specToJson(spec: RequestSpec, pretty = true): string {
  const dup = new Set(spec.headers.map((h) => h.name.toLowerCase())).size !== spec.headers.length;
  const headers = dup
    ? spec.headers.map((h) => ({ name: h.name, value: h.value }))
    : Object.fromEntries(spec.headers.map((h) => [h.name, h.value]));
  const body =
    spec.body.kind === "none"
      ? undefined
      : spec.body.kind === "json"
        ? tryJson(spec.body.text ?? "")
        : spec.body.kind === "multipart"
          ? { multipart: spec.body.fields }
          : (spec.body.text ?? "");
  const o = {
    method: spec.method,
    url: spec.url,
    ...(spec.headers.length ? { headers } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(spec.auth ? { auth: spec.auth } : {}),
  };
  return JSON.stringify(o, null, pretty ? 2 : undefined);
}

function writeSpec(spec: RequestSpec, format: string, redact: boolean, multiline = true): string {
  const s = redact ? redactSpec(spec) : spec;
  if (format === "curl") return toCurl(s, { multiline, redact: false, flags: "long" });
  if (format === "http") return toRawHttp(s).replace(/\r\n/g, "\n");
  return specToJson(s);
}

const detectFormat = (text: string): string =>
  /^(\$\s*)?(sudo\s+)?(\S*\/)?curl(\.exe)?\s/i.test(text.trim()) ? "cURL" : text.trim().startsWith("{") ? "JSON spec" : "raw HTTP";

const SHARED_TIPS: Pair[] = [
  [
    "Secrets (Authorization, API keys, cookies, passwords) are redacted by default; switch redact off only for private use.",
    "សម្ងាត់ (Authorization សោ API cookie ពាក្យសម្ងាត់) ត្រូវបានលាក់តាមលំនាំដើម។ បិទ redact តែពេលប្រើឯកជន។",
  ],
];

// ------------------------------------------------------------------ builder / editor

const FORMS_OFF = ["timeoutMs", "followRedirects", "maxBodyKb", "dryRun"];

const BUILDER = defineTool({
  nameKh: "កម្មវិធីបង្កើតសំណើ HTTP",
  desc: [
    "Builds an HTTP request from form fields (method, URL, query, headers, body, auth, variables) and writes it as cURL, a raw HTTP message and a JSON spec at once.",
    "បង្កើតសំណើ HTTP ពីវាលទម្រង់ (វិធីសាស្ត្រ URL query ក្បាល ខ្លឹមសារ auth អថេរ) ហើយសរសេរជា cURL សារ HTTP ឆៅ និង JSON spec ក្នុងពេលតែមួយ។",
  ],
  use: [
    "Use it to assemble a request before testing or sharing it; nothing is sent. Use the editor when you start from an existing request.",
    "ប្រើដើម្បីផ្គុំសំណើមុនសាកល្បង ឬចែករំលែក។ គ្មានអ្វីត្រូវបានផ្ញើទេ។ ប្រើកម្មវិធីកែសម្រួលពេលចាប់ផ្តើមពីសំណើដែលមានស្រាប់។",
  ],
  kind: "builder",
  sensitive: true,
  related: ["api-request-editor", "api-request-validator", "rest-api-client", "curl-command-generator"],
  options: [inputBox(), ...netOptions({ methodDefault: "GET", omit: FORMS_OFF }), formatOpt("all", ["all", "curl", "http", "json"])],
  samples: [
    { options: { method: "GET", url: "https://api.example.com/v1/users", query: "page=2\nsort=name", format: "curl" } },
    {
      options: {
        method: "POST",
        url: "https://{{host}}/v1/orders",
        headers: "Accept: application/json\nX-Idempotency-Key: 9f1",
        body: '{"sku":"A1","qty":2}',
        token: "demo-token",
        vars: "host=api.example.com",
        format: "all",
      },
    },
  ],
  limits: [
    "Builds text only and sends nothing. File parts of multipart bodies are written as placeholders.",
    "បង្កើតតែអត្ថបទ ហើយមិនផ្ញើអ្វីទេ។ ផ្នែកឯកសារនៃខ្លឹមសារ multipart ត្រូវបានសរសេរជា placeholder។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const built = buildRequest(text, opts);
    const f = opts.choice("format", ["all", "curl", "http", "json"] as const, "all");
    const redact = opts.bool("redact", true);
    const parts: string[] = [];
    for (const fmt of f === "all" ? (["curl", "http", "json"] as const) : [f])
      parts.push(
        f === "all" ? `# ${fmt === "curl" ? "cURL" : fmt === "http" ? "Raw HTTP" : "JSON spec"}` : "",
        writeSpec(built.spec, fmt, redact),
        "",
      );
    if (built.undefinedNames.length) parts.push(`# UNDEFINED variables: ${built.undefinedNames.join(", ")}`);
    return out(
      parts
        .filter((x, i) => x !== "" || i > 0)
        .join("\n")
        .trim() + "\n",
      "request.txt",
      "text/plain",
      { method: built.spec.method, headers: built.spec.headers.length },
    );
  }),
});

const EDITOR = defineTool({
  nameKh: "កម្មវិធីកែសម្រួលសំណើ API",
  desc: [
    "Loads a request from cURL, raw HTTP or JSON, applies your edits (method, URL, headers, body, auth, header removal) and exports it in the format you choose, listing what changed.",
    "ផ្ទុកសំណើពី cURL HTTP ឆៅ ឬ JSON អនុវត្តការកែរបស់អ្នក (វិធីសាស្ត្រ URL ក្បាល ខ្លឹមសារ auth ការលុបក្បាល) ហើយនាំចេញជាទម្រង់ដែលអ្នកជ្រើស ព្រមទាំងរាយការផ្លាស់ប្តូរ។",
  ],
  use: [
    "Use it to convert between request formats while tweaking a captured request, for example to swap the token or host before replaying it.",
    "ប្រើដើម្បីបំប្លែងរវាងទម្រង់សំណើ ខណៈកែសំណើដែលបានចាប់ ឧទាហរណ៍ប្តូរ token ឬ host មុនចាក់ឡើងវិញ។",
  ],
  kind: "converter",
  sensitive: true,
  related: ["api-request-builder", "api-request-formatter", "http-request-parser", "curl-command-parser"]
    .filter((s) => s !== "api-request-builder")
    .concat("http-request-builder"),
  options: [
    reqInput(REQ_IN),
    ...netOptions({
      omit: [...FORMS_OFF, "vars"].filter((n) => n !== "vars"),
      extras: [
        {
          name: "removeHeaders",
          type: "text",
          default: "",
          desc: ["Header names to remove, comma separated.", "ឈ្មោះក្បាលដែលត្រូវលុប បំបែកដោយសញ្ញាក្បៀស។"],
        },
      ],
    }),
    formatOpt("json"),
  ],
  samples: [
    {
      input: "curl https://api.example.com/v1/users -H 'Authorization: Bearer old-token' -H 'Accept: */*'",
      options: { token: "new-token", format: "json" },
    },
    {
      input: 'POST /v1/items HTTP/1.1\nHost: staging.example.com\nContent-Type: application/json\nX-Debug: 1\n\n{"a":1}',
      options: { removeHeaders: "X-Debug", url: "https://api.example.com/v1/items", format: "curl" },
    },
  ],
  limits: [
    "Edits one request at a time. Exotic cURL flags that a request model cannot express are reported as warnings, not silently dropped.",
    "កែសំណើម្តងមួយ។ ជម្រើស cURL ចម្លែកដែលម៉ូដែលសំណើមិនអាចបង្ហាញ ត្រូវបានរាយការជាការព្រមាន មិនត្រូវបានលុបដោយស្ងាត់ៗទេ។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const src = textOf(text, opts);
    const original = parseAnyRequest(src);
    const built = buildRequest(src, opts);
    const spec = built.spec;
    const remove = (opts.str("removeHeaders", "", false, null, 2000) ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (remove.length) spec.headers = spec.headers.filter((h) => !remove.includes(h.name.toLowerCase()));
    const changes: string[] = [];
    if (original.method !== spec.method) changes.push(`method: ${original.method} -> ${spec.method}`);
    if (original.url !== spec.url) changes.push(`url: ${original.url} -> ${spec.url}`);
    const norm = (h: HeaderPair[]) => new Map(h.map((x) => [x.name.toLowerCase(), x.value]));
    const a = norm(original.headers);
    const b = norm(spec.headers);
    for (const k of new Set([...a.keys(), ...b.keys()])) {
      if (!b.has(k)) changes.push(`header removed: ${k}`);
      else if (!a.has(k)) changes.push(`header added: ${k}`);
      else if (a.get(k) !== b.get(k)) changes.push(`header changed: ${k}`);
    }
    if (original.body.text !== spec.body.text) changes.push("body changed");
    if (JSON.stringify(original.auth) !== JSON.stringify(spec.auth)) changes.push("auth changed");
    const fmt = opts.choice("format", ["curl", "http", "json"] as const, "json");
    const lines = [
      `# Loaded as ${detectFormat(src)}; exported as ${fmt}`,
      `# Changes: ${changes.length ? changes.join("; ") : "none"}`,
      ...[...original.warnings, ...spec.warnings.filter((w) => !original.warnings.includes(w))].map((w) => `# warning: ${w}`),
      "",
      writeSpec(spec, fmt, opts.bool("redact", true)),
    ];
    return out(lines.join("\n") + "\n", "request.txt", "text/plain", { changes: changes.length });
  }),
});

// ------------------------------------------------------------------ validator

type Level = "error" | "warning" | "info";
interface Finding {
  level: Level;
  msg: string;
}

const SECRET_QUERY =
  /^(api[-_]?key|apikey|access[-_]?token|token|auth|password|passwd|pwd|secret|client[-_]?secret|signature|sig|session|jwt)$/i;

export function validateRequest(spec: RequestSpec, strictBrowser = true): Finding[] {
  const f: Finding[] = [];
  const add = (level: Level, msg: string) => f.push({ level, msg });
  const method = spec.method.toUpperCase();
  if (!METHODS.includes(method as (typeof METHODS)[number])) add("error", `Unknown method "${spec.method}".`);
  if (method === "TRACE" || method === "CONNECT") add("error", `${method} cannot be sent by browser fetch.`);
  let u: URL | null = null;
  try {
    u = parseHttpUrl(spec.url);
  } catch {
    add("error", `URL "${spec.url.slice(0, 80)}" is not a valid http(s) URL.`);
  }
  if (u) {
    if (u.protocol === "http:" && classifyHost(u.hostname) === "public")
      add("warning", "Plain http to a public host: the request and any credentials are readable on the network. Use https.");
    if (u.username || u.password)
      add("warning", "Credentials in the URL: fetch ignores them and logs record them. Use the Authorization header.");
    for (const [k] of u.searchParams)
      if (SECRET_QUERY.test(k))
        add("warning", `Secret-looking query parameter "${k}": URLs end up in logs, history and referrers. Send it in a header.`);
    if (/\s/.test(spec.url)) add("error", "The URL contains whitespace.");
    if (classifyHost(u.hostname) !== "public")
      add("info", `Target host ${u.hostname} is ${classifyHost(u.hostname)}: only test systems you own.`);
  }
  const seen = new Map<string, number>();
  for (const h of spec.headers) {
    const n = h.name.toLowerCase();
    seen.set(n, (seen.get(n) ?? 0) + 1);
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(h.name)) add("error", `Invalid header name "${h.name}".`);
    if (/[\r\n\0]/.test(h.value)) add("error", `Header "${h.name}" contains a line break or NUL (header injection).`);
    if (strictBrowser && (FORBIDDEN_HEADERS.has(n) || /^(sec-|proxy-)/.test(n)))
      add("warning", `Header "${h.name}" is controlled by the browser: fetch ignores it (cURL would send it).`);
  }
  for (const [n, c] of seen)
    if (c > 1 && !["set-cookie", "accept", "cache-control"].includes(n)) add("warning", `Header "${n}" appears ${c} times.`);
  const ct =
    getHeader(spec, "content-type") ??
    (spec.body.kind === "json" ? "application/json" : spec.body.kind === "form" ? "application/x-www-form-urlencoded" : undefined);
  const body = spec.body.text ?? "";
  if (["GET", "HEAD"].includes(method) && spec.body.kind !== "none")
    add("error", `${method} with a body: browsers refuse it and many servers ignore it.`);
  if (["POST", "PUT", "PATCH"].includes(method) && spec.body.kind === "none") add("info", `${method} without a body.`);
  if (spec.body.kind !== "none" && !ct && spec.body.kind !== "multipart") add("warning", "A body is sent without a Content-Type header.");
  if (ct && spec.body.kind !== "none" && spec.body.kind !== "multipart") {
    const isJsonType = /json/i.test(ct);
    let parses = true;
    try {
      JSON.parse(body);
    } catch {
      parses = false;
    }
    if (isJsonType && !parses) add("error", "Content-Type is JSON but the body is not valid JSON.");
    if (!isJsonType && parses && /^\s*[[{]/.test(body)) add("warning", `The body is JSON but Content-Type is "${ct}".`);
    if (/x-www-form-urlencoded/i.test(ct) && body && !/^[^=&]+=[^&]*(&[^=&]+=[^&]*)*$/.test(body.trim()))
      add("warning", "Content-Type is urlencoded but the body is not name=value pairs.");
    if (/multipart/i.test(ct) && !/boundary=/i.test(ct)) add("warning", "multipart Content-Type without a boundary parameter.");
  }
  const cl = getHeader(spec, "content-length");
  if (cl && spec.body.text !== undefined && Number(cl) !== byteLength(body))
    add("warning", `Content-Length ${cl} differs from the body size ${byteLength(body)}.`);
  if (spec.auth?.type === "bearer" && !spec.auth.token) add("error", "Bearer auth with an empty token.");
  if (spec.auth?.type === "basic" && !spec.auth.user) add("error", "Basic auth with an empty user.");
  const authH = getHeader(spec, "authorization");
  if (authH && !/^(Bearer|Basic|Digest|Token|ApiKey|AWS4-HMAC-SHA256|OAuth|Negotiate)\s+\S+/i.test(authH))
    add("warning", "Authorization header has no recognised scheme (Bearer, Basic, ...).");
  const vars = findVariables([spec.url, ...spec.headers.map((h) => h.value), body].join("\n"));
  if (vars.length) add("warning", `Unresolved variables: ${vars.join(", ")}.`);
  if (!getHeader(spec, "accept") && method !== "HEAD") add("info", "No Accept header: the server picks the representation.");
  for (const w of spec.warnings) add("info", `parser: ${w}`);
  return f;
}

const VALIDATOR = defineTool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់សំណើ API",
  desc: [
    "Checks a request for method, URL, header and body consistency: forbidden browser headers, Content-Type versus body, secrets in the URL, header injection and unresolved variables.",
    "ពិនិត្យសំណើអំពីភាពស៊ីសង្វាក់នៃវិធីសាស្ត្រ URL ក្បាល និងខ្លឹមសារ៖ ក្បាលដែលកម្មវិធីរុករកហាមឃាត់ Content-Type ធៀបនឹងខ្លឹមសារ សម្ងាត់ក្នុង URL header injection និងអថេរមិនទាន់ដោះស្រាយ។",
  ],
  use: [
    "Run it before sending or sharing a request; errors mean the request is broken, warnings mean it works but is risky or surprising.",
    "ដំណើរការមុនផ្ញើ ឬចែករំលែកសំណើ។ កំហុសមានន័យថាសំណើខូច ការព្រមានមានន័យថាដំណើរការ ប៉ុន្តែមានហានិភ័យ ឬគួរឲ្យភ្ញាក់ផ្អើល។",
  ],
  kind: "validator",
  sensitive: true,
  related: ["api-request-formatter", "api-request-editor", "rest-api-client", "http-header-validator"],
  options: [
    reqInput(REQ_IN),
    boolOpt("strictBrowser", true, [
      "Warn about headers a browser will not send (Host, Cookie, Origin, User-Agent ...).",
      "ព្រមានអំពីក្បាលដែលកម្មវិធីរុករកមិនផ្ញើ (Host Cookie Origin User-Agent ...)។",
    ]),
  ],
  samples: [
    { input: "curl -X POST https://api.example.com/v1/users -H 'Content-Type: application/json' -d '{\"name\":\"Ada\"}'" },
    {
      input:
        "GET http://api.example.com/v1/users?api_key=abc123 HTTP/1.1\nHost: api.example.com\nCookie: s=1\nContent-Type: application/json\n\n{bad json}",
      options: { strictBrowser: true },
    },
  ],
  limits: [
    "Static checks only: it cannot know what the server accepts. The browser-header rules follow the Fetch standard.",
    "ការពិនិត្យឋិតិវន្តតែប៉ុណ្ណោះ៖ វាមិនអាចដឹងថាម៉ាស៊ីនមេទទួលអ្វីទេ។ ច្បាប់ក្បាលកម្មវិធីរុករកតាមស្តង់ដារ Fetch។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const spec = parseAnyRequest(textOf(text, opts));
    const findings = validateRequest(spec, opts.bool("strictBrowser", true));
    const c = (l: Level) => findings.filter((x) => x.level === l).length;
    const lines = [
      `Request: ${spec.method} ${spec.url}`,
      `Result: ${c("error") ? "INVALID" : c("warning") ? "VALID with warnings" : "VALID"}  (${c("error")} errors, ${c("warning")} warnings, ${c("info")} notes)`,
      "",
    ];
    for (const l of ["error", "warning", "info"] as Level[])
      for (const x of findings.filter((y) => y.level === l)) lines.push(`${l.toUpperCase().padEnd(7)} ${x.msg}`);
    if (!findings.length) lines.push("No problems found.");
    return out(lines.join("\n") + "\n", "request-validation.txt", "text/plain", {
      valid: c("error") === 0,
      errors: c("error"),
      warnings: c("warning"),
    });
  }),
});

// ------------------------------------------------------------------ formatter

const FORMATTER = defineTool({
  nameKh: "កម្មវិធីតម្រឹមទម្រង់សំណើ API",
  desc: [
    "Rewrites a request in a clean, consistent layout: one cURL option per line, canonical or lower-case header names, sorted headers and a pretty or minified JSON body.",
    "សរសេរសំណើឡើងវិញក្នុងទម្រង់ស្អាត និងស្របគ្នា៖ ជម្រើស cURL មួយក្នុងមួយបន្ទាត់ ឈ្មោះក្បាលស្តង់ដារ ឬអក្សរតូច ក្បាលតម្រៀប និងខ្លឹមសារ JSON ស្អាត ឬបង្រួម។",
  ],
  use: [
    "Use it to tidy a request before committing it to docs or a ticket; it keeps the meaning and only changes layout.",
    "ប្រើដើម្បីរៀបចំសំណើមុនដាក់ក្នុងឯកសារ ឬ ticket។ វារក្សាអត្ថន័យ ហើយផ្លាស់ប្តូរតែប្លង់។",
  ],
  kind: "formatter",
  sensitive: true,
  related: ["api-request-editor", "api-request-validator", "curl-command-formatter"],
  options: [
    reqInput(REQ_IN),
    formatOpt("curl"),
    selectOpt("headerCase", ["keep", "canonical", "lower"], "canonical", [
      "Header name casing: keep, Canonical-Case or lower-case.",
      "អក្សរធំតូចនៃឈ្មោះក្បាល៖ រក្សា Canonical-Case ឬអក្សរតូច។",
    ]),
    boolOpt("sortHeaders", true, ["Sort headers alphabetically.", "តម្រៀបក្បាលតាមអក្ខរក្រម។"]),
    selectOpt("body", ["pretty", "minify", "keep"], "pretty", [
      "JSON body layout: pretty, minified or unchanged.",
      "ប្លង់ខ្លឹមសារ JSON៖ ស្អាត បង្រួម ឬមិនប្តូរ។",
    ]),
    boolOpt("redact", true),
  ],
  samples: [
    {
      input:
        'curl -X POST \'https://api.example.com/v1/users\' -H \'content-type: application/json\' -H \'accept: application/json\' -d \'{"name":"Ada","tags":["a","b"]}\'',
    },
    {
      input: 'PUT /v1/users/1 HTTP/1.1\nHost: api.example.com\nauthorization: Bearer abc\nx-b: 2\nX-A: 1\n\n{"a":1}',
      options: { format: "http", headerCase: "lower", body: "minify" },
    },
  ],
  limits: [
    "Layout only: values are never rewritten, except that secrets are replaced by placeholders when redact is on.",
    "ប្លង់តែប៉ុណ្ណោះ៖ តម្លៃមិនត្រូវបានសរសេរឡើងវិញទេ លើកលែងតែសម្ងាត់ត្រូវបានជំនួសដោយ placeholder ពេល redact បើក។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = parseAnyRequest(text);
    const hc = opts.choice("headerCase", ["keep", "canonical", "lower"] as const, "canonical");
    spec.headers = spec.headers.map((h) => ({
      name: hc === "canonical" ? canonicalName(h.name) : hc === "lower" ? h.name.toLowerCase() : h.name,
      value: h.value,
    }));
    if (opts.bool("sortHeaders", true)) spec.headers.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const bm = opts.choice("body", ["pretty", "minify", "keep"] as const, "pretty");
    if (spec.body.text && bm !== "keep") {
      try {
        spec.body.text = JSON.stringify(JSON.parse(spec.body.text), null, bm === "pretty" ? 2 : undefined);
      } catch {
        /* not JSON: unchanged */
      }
    }
    const fmt = opts.choice("format", ["curl", "http", "json"] as const, "curl");
    return out(writeSpec(spec, fmt, opts.bool("redact", true)) + "\n", "request.txt", "text/plain", { headers: spec.headers.length });
  }),
});

// ------------------------------------------------------------------ comparison

function compareRequests(a: RequestSpec, b: RequestSpec, ignore: Set<string>): string[] {
  const lines: string[] = [];
  const diff = (label: string, x: string, y: string) => {
    if (x !== y) lines.push(`~ ${label}: ${x}  ->  ${y}`);
  };
  diff("method", a.method, b.method);
  let ua: URL | null = null;
  let ub: URL | null = null;
  try {
    ua = new URL(a.url);
    ub = new URL(b.url);
  } catch {
    diff("url", a.url, b.url);
  }
  if (ua && ub) {
    diff("scheme", ua.protocol, ub.protocol);
    diff("host", ua.host, ub.host);
    diff("path", ua.pathname, ub.pathname);
    const qa = new Map<string, string[]>();
    const qb = new Map<string, string[]>();
    for (const [k, v] of ua.searchParams) qa.set(k, [...(qa.get(k) ?? []), v]);
    for (const [k, v] of ub.searchParams) qb.set(k, [...(qb.get(k) ?? []), v]);
    for (const k of new Set([...qa.keys(), ...qb.keys()])) {
      if (!qa.has(k)) lines.push(`+ query ${k}=${qb.get(k)!.join(",")}`);
      else if (!qb.has(k)) lines.push(`- query ${k}=${qa.get(k)!.join(",")}`);
      else diff(`query ${k}`, qa.get(k)!.join(","), qb.get(k)!.join(","));
    }
  }
  lines.push(...diffLines(diffHeaders(a.headers, b.headers, ignore)).map((l) => `${l[0]} header ${l.slice(2)}`));
  diff("auth", a.auth ? a.auth.type : "none", b.auth ? b.auth.type : "none");
  diff("body kind", a.body.kind, b.body.kind);
  const ja = tryJson(a.body.text ?? "");
  const jb = tryJson(b.body.text ?? "");
  if (typeof ja === "object" && ja !== null && typeof jb === "object" && jb !== null)
    lines.push(...diffLines(diffJson(ja, jb)).map((l) => `${l[0]} body ${l.slice(2)}`));
  else diff("body", a.body.text ?? "", b.body.text ?? "");
  return lines;
}

const parseIgnore = (raw: string): Set<string> =>
  new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

const COMPARISON = defineTool({
  nameKh: "កម្មវិធីប្រៀបធៀបសំណើ API",
  desc: [
    "Compares two requests structurally: method, scheme, host, path, each query parameter, headers (case-insensitive) and the JSON body path by path.",
    "ប្រៀបធៀបសំណើពីរតាមរចនាសម្ព័ន្ធ៖ វិធីសាស្ត្រ scheme host path ប៉ារ៉ាម៉ែត្រ query នីមួយៗ ក្បាល (មិនប្រកាន់អក្សរធំតូច) និងខ្លឹមសារ JSON តាម path។",
  ],
  use: [
    "Use it to find why two calls behave differently, for example a working cURL from docs versus the one your code sends. Formats may differ: cURL against raw HTTP is fine.",
    "ប្រើដើម្បីរកមូលហេតុដែលការហៅពីរមានឥរិយាបថខុសគ្នា ឧទាហរណ៍ cURL ដែលដំណើរការពីឯកសារ ធៀបនឹងអ្វីដែលកូដរបស់អ្នកផ្ញើ។ ទម្រង់អាចខុសគ្នា៖ cURL ធៀបនឹង HTTP ឆៅមិនអីទេ។",
  ],
  kind: "comparison",
  sensitive: true,
  related: ["api-request-validator", "api-response-comparison", "http-header-comparison"],
  options: [
    reqInput(REQ_IN),
    {
      name: "other",
      type: "textarea",
      default: "",
      required: true,
      desc: ["The second request, in any supported format.", "សំណើទីពីរ ក្នុងទម្រង់ណាមួយដែលគាំទ្រ។"],
    },
    {
      name: "ignoreHeaders",
      type: "text",
      default: "user-agent,accept-encoding,content-length,host",
      desc: ["Header names to ignore, comma separated.", "ឈ្មោះក្បាលដែលមិនយកមកប្រៀបធៀប បំបែកដោយសញ្ញាក្បៀស។"],
    },
  ],
  samples: [
    {
      input: "curl https://api.example.com/v1/users?page=1 -H 'Accept: application/json'",
      options: { other: "GET /v1/users?page=2 HTTP/1.1\nHost: api.example.com\nAccept: application/xml" },
    },
    {
      input:
        '{"method":"POST","url":"https://a.example.com/x","headers":{"Content-Type":"application/json"},"body":{"a":1,"b":[1,2],"c":{"d":true}}}',
      options: {
        other: 'curl -X POST https://b.example.com/x -H \'content-type: application/json\' -d \'{"a":2,"b":[1],"c":{"d":true,"e":1}}\'',
      },
    },
  ],
  limits: [
    "Compares the request model, not what the server will do. Secrets in both requests are compared by value but shown only as changed.",
    "ប្រៀបធៀបម៉ូដែលសំណើ មិនមែនអ្វីដែលម៉ាស៊ីនមេនឹងធ្វើទេ។ សម្ងាត់ក្នុងសំណើទាំងពីរត្រូវបានប្រៀបធៀបតាមតម្លៃ តែបង្ហាញតែថាបានផ្លាស់ប្តូរ។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const a = parseAnyRequest(textOf(text, opts));
    const b = parseAnyRequest(textOf("", opts, "other"));
    const diffs = compareRequests(a, b, parseIgnore(opts.str("ignoreHeaders", "", false, null, 2000) ?? ""));
    const secret = (l: string) => /header (authorization|cookie|x-api-key|proxy-authorization)/i.test(l);
    const shown = diffs.map((l) => (secret(l) ? l.replace(/:.*$/, ": (secret value differs)") : l));
    const lines = [
      `A: ${a.method} ${a.url}`,
      `B: ${b.method} ${b.url}`,
      "",
      diffs.length ? `${diffs.length} difference(s):` : "The requests are equivalent.",
      ...shown,
    ];
    return out(lines.join("\n") + "\n", "request-diff.txt", "text/plain", { differences: diffs.length, identical: diffs.length === 0 });
  }),
});

// ------------------------------------------------------------------ response tools

const STATUS_CLASS: Record<number, string> = { 1: "informational", 2: "success", 3: "redirection", 4: "client error", 5: "server error" };

function cookiesOf(headers: HeaderPair[]): string[] {
  return headers
    .filter((h) => h.name.toLowerCase() === "set-cookie")
    .map((h) => {
      const parts = h.value.split(";").map((s) => s.trim());
      const flags = parts.slice(1).map((p) => p.split("=")[0].toLowerCase());
      const missing = ["secure", "httponly", "samesite"].filter((f) => !flags.includes(f));
      return `${parts[0].split("=")[0]} (${flags.join(", ") || "no attributes"})${missing.length ? `  missing: ${missing.join(", ")}` : ""}`;
    });
}

function writeResponse(
  r: ParsedResponse,
  o: { sort?: boolean; header?: "keep" | "canonical" | "lower"; body?: "pretty" | "minify" | "keep" },
): string {
  const hs = r.headers.map((h) => ({
    name: o.header === "canonical" ? canonicalName(h.name) : o.header === "lower" ? h.name.toLowerCase() : h.name,
    value: h.value,
  }));
  if (o.sort) hs.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  let body = r.body;
  if (o.body && o.body !== "keep") {
    try {
      body = JSON.stringify(JSON.parse(r.body), null, o.body === "pretty" ? 2 : undefined);
    } catch {
      /* not JSON */
    }
  }
  return [`HTTP/${r.version ?? "1.1"} ${r.status} ${r.statusText}`.trim(), ...hs.map((h) => `${h.name}: ${h.value}`), "", body].join("\n");
}

const respInput = (): ApiOption => reqInput(RES_IN);

const VIEWER = defineTool({
  nameKh: "កម្មវិធីមើលការឆ្លើយតប API",
  desc: [
    "Shows a pasted HTTP response as a readable report: status meaning, content type and size, cache and CORS headers, cookie flags, security headers and the pretty-printed body.",
    "បង្ហាញការឆ្លើយតប HTTP ដែលបិទភ្ជាប់ជារបាយការណ៍ដែលអាចអានបាន៖ អត្ថន័យស្ថានភាព ប្រភេទមាតិកា និងទំហំ ក្បាល cache និង CORS ទង់ cookie ក្បាលសុវត្ថិភាព និងខ្លឹមសារដែលតម្រឹមស្អាត។",
  ],
  use: [
    "Use it to read a response copied from DevTools, a log or a test run without sending anything.",
    "ប្រើដើម្បីអានការឆ្លើយតបដែលចម្លងពី DevTools log ឬការសាកល្បង ដោយមិនផ្ញើអ្វីទាំងអស់។",
  ],
  kind: "analyzer",
  sensitive: true,
  related: ["api-response-formatter", "api-response-validator", "http-response-parser"],
  options: [respInput(), boolOpt("showBody", true, ["Include the body in the report.", "បញ្ចូលខ្លឹមសារក្នុងរបាយការណ៍។"]), boolOpt("redact", true)],
  samples: [
    {
      input:
        'HTTP/1.1 200 OK\nContent-Type: application/json; charset=utf-8\nCache-Control: max-age=60\nSet-Cookie: sid=abc; Path=/; HttpOnly\n\n{"id":7,"name":"Ada"}',
    },
    {
      input: JSON.stringify({
        status: 404,
        statusText: "Not Found",
        headers: {
          "Content-Type": "application/problem+json",
          "Strict-Transport-Security": "max-age=31536000",
          "Access-Control-Allow-Origin": "*",
        },
        body: { type: "about:blank", title: "Not Found", status: 404 },
        timeMs: 83,
      }),
      options: { showBody: true },
    },
  ],
  limits: [
    "Reads what you paste; it cannot tell whether a header was really sent. Body parsing assumes UTF-8 text.",
    "អានអ្វីដែលអ្នកបិទភ្ជាប់ វាមិនអាចប្រាប់ថាក្បាលត្រូវបានផ្ញើពិតប្រាកដទេ។ ការញែកខ្លឹមសារសន្មតថាជាអត្ថបទ UTF-8។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const r = parseResponseAny(textOf(text, opts));
    const redact = opts.bool("redact", true);
    const ct = headerValue(r.headers, "content-type");
    const cc = headerValue(r.headers, "cache-control");
    const lines = [
      `Status: ${r.status} ${r.statusText} (${STATUS_CLASS[Math.floor(r.status / 100)] ?? "unknown class"})`,
      `Content-Type: ${ct ?? "(none)"}`,
      `Body size: ${formatBytes(byteLength(r.body))}${r.timeMs !== undefined ? `   Time: ${r.timeMs} ms (as recorded)` : ""}`,
      `Cache-Control: ${cc ?? "(none)"}${headerValue(r.headers, "etag") ? `   ETag: ${headerValue(r.headers, "etag")}` : ""}`,
      "",
      `Headers (${r.headers.length}):`,
      ...r.headers.map((h) => `  ${h.name}: ${redact && /^(set-cookie|authorization)$/i.test(h.name) ? "<redacted>" : h.value}`),
    ];
    const cookies = cookiesOf(r.headers);
    if (cookies.length) lines.push("", "Cookies:", ...cookies.map((c) => `  ${c}`));
    const cors = r.headers.filter((h) => /^access-control-/i.test(h.name));
    if (cors.length) lines.push("", "CORS: " + cors.map((h) => `${h.name.slice(15)}=${h.value}`).join("; "));
    const sec = [
      "strict-transport-security",
      "content-security-policy",
      "x-content-type-options",
      "x-frame-options",
      "referrer-policy",
    ].filter((n) => headerValue(r.headers, n) === undefined);
    lines.push("", `Security headers missing: ${sec.length ? sec.join(", ") : "none of the five common ones"}`);
    if (r.status >= 300 && r.status < 400) lines.push(`Redirect target: ${headerValue(r.headers, "location") ?? "(no Location header)"}`);
    if (opts.bool("showBody", true)) {
      const p = prettyBody(r.body, ct);
      lines.push("", `Body${p.isJson ? " (JSON)" : ""}:`, r.body ? p.text : "(empty)");
    }
    return out(lines.join("\n") + "\n", "response-view.txt", "text/plain", {
      status: r.status,
      headers: r.headers.length,
      bodyBytes: byteLength(r.body),
    });
  }),
});

const RESPONSE_FORMATTER = defineTool({
  nameKh: "កម្មវិធីតម្រឹមទម្រង់ការឆ្លើយតប API",
  desc: [
    "Rewrites a response as a clean raw HTTP message, a JSON object or just the body, with sorted headers, header-name casing and a pretty or minified JSON body.",
    "សរសេរការឆ្លើយតបឡើងវិញជាសារ HTTP ឆៅស្អាត JSON object ឬគ្រាន់តែខ្លឹមសារ ជាមួយក្បាលតម្រៀប អក្សរធំតូចនៃឈ្មោះក្បាល និងខ្លឹមសារ JSON ស្អាត ឬបង្រួម។",
  ],
  use: [
    "Use it to normalise a captured response before pasting it into documentation, a test fixture or a bug report.",
    "ប្រើដើម្បីធ្វើឲ្យការឆ្លើយតបដែលបានចាប់ឲ្យមានទម្រង់ត្រឹមត្រូវ មុនបិទភ្ជាប់ក្នុងឯកសារ test fixture ឬរបាយការណ៍កំហុស។",
  ],
  kind: "formatter",
  sensitive: true,
  related: ["api-response-viewer", "api-response-validator", "json-formatter"].filter((s) => s !== "json-formatter"),
  options: [
    respInput(),
    selectOpt("format", ["http", "json", "body"], "http", [
      "Output: raw HTTP message, JSON object or only the body.",
      "លទ្ធផល៖ សារ HTTP ឆៅ JSON object ឬតែខ្លឹមសារ។",
    ]),
    selectOpt("headerCase", ["keep", "canonical", "lower"], "canonical", [
      "Header name casing: keep, Canonical-Case or lower-case.",
      "អក្សរធំតូចនៃឈ្មោះក្បាល៖ រក្សា Canonical-Case ឬអក្សរតូច។",
    ]),
    boolOpt("sortHeaders", true, ["Sort headers alphabetically.", "តម្រៀបក្បាលតាមអក្ខរក្រម។"]),
    selectOpt("body", ["pretty", "minify", "keep"], "pretty", [
      "JSON body layout: pretty, minified or unchanged.",
      "ប្លង់ខ្លឹមសារ JSON៖ ស្អាត បង្រួម ឬមិនប្តូរ។",
    ]),
  ],
  samples: [
    {
      input: 'HTTP/1.1 201 Created\ncontent-type: application/json\nlocation: /v1/users/9\n\n{"id":9,"name":"Ada","roles":["admin","dev"]}',
    },
    {
      input: JSON.stringify({ status: 200, headers: { "x-b": "2", "X-A": "1" }, body: { ok: true, items: [1, 2] } }),
      options: { format: "json", body: "minify", headerCase: "lower" },
    },
  ],
  limits: ["Changes layout only. A non-JSON body is passed through unchanged.", "ផ្លាស់ប្តូរតែប្លង់។ ខ្លឹមសារដែលមិនមែន JSON ត្រូវបានបញ្ចូនតាមដោយមិនប្តូរ។"],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const r = parseResponseAny(textOf(text, opts));
    const hc = opts.choice("headerCase", ["keep", "canonical", "lower"] as const, "canonical");
    const bm = opts.choice("body", ["pretty", "minify", "keep"] as const, "pretty");
    const fmt = opts.choice("format", ["http", "json", "body"] as const, "http");
    if (fmt === "body") {
      let b = r.body;
      try {
        if (bm !== "keep") b = JSON.stringify(JSON.parse(r.body), null, bm === "pretty" ? 2 : undefined);
      } catch {
        /* keep */
      }
      return out(b + "\n", "response-body.txt", "text/plain", { bytes: byteLength(b) });
    }
    if (fmt === "json") {
      const hs = r.headers.map(
        (h) => [hc === "canonical" ? canonicalName(h.name) : hc === "lower" ? h.name.toLowerCase() : h.name, h.value] as const,
      );
      if (opts.bool("sortHeaders", true)) hs.sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
      const parsed = bm === "keep" ? r.body : tryJson(r.body);
      return out(
        JSON.stringify(
          { status: r.status, statusText: r.statusText, headers: Object.fromEntries(hs), body: parsed },
          null,
          bm === "minify" ? undefined : 2,
        ) + "\n",
        "response.json",
        "application/json",
        { status: r.status },
      );
    }
    return out(writeResponse(r, { sort: opts.bool("sortHeaders", true), header: hc, body: bm }) + "\n", "response.http", "text/plain", {
      status: r.status,
    });
  }),
});

const ASSERT_DEFAULT = "status in 200..299\nheader content-type contains json\njson $.id exists";

const RESPONSE_VALIDATOR = defineTool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ការឆ្លើយតប API",
  desc: [
    "Checks a response against assertion lines such as `status == 200`, `header content-type contains json` and `json $.items.length > 0`, and reports PASS or FAIL for each.",
    "ពិនិត្យការឆ្លើយតបធៀបនឹងបន្ទាត់ assertion ដូចជា `status == 200` `header content-type contains json` និង `json $.items.length > 0` ហើយរាយការណ៍ PASS ឬ FAIL សម្រាប់នីមួយៗ។",
  ],
  use: [
    "Use it to turn a manual response check into a repeatable list; the same assertion lines work in the request chain builder.",
    "ប្រើដើម្បីបំប្លែងការពិនិត្យការឆ្លើយតបដោយដៃទៅជាបញ្ជីដែលអាចធ្វើឡើងវិញ។ បន្ទាត់ assertion ដូចគ្នាប្រើបានក្នុងកម្មវិធីបង្កើតខ្សែសង្វាក់សំណើ។",
  ],
  kind: "validator",
  sensitive: true,
  related: ["api-response-viewer", "api-request-chain-builder", "api-response-comparison"],
  options: [
    respInput(),
    {
      name: "assertions",
      type: "textarea",
      default: ASSERT_DEFAULT,
      required: false,
      desc: [
        "One assertion per line: status|time|size OP value, header NAME OP value, body OP value, json PATH OP value. OPs: == != < <= > >= contains startsWith endsWith matches in exists missing type length. # starts a comment.",
        "មួយ assertion ក្នុងមួយបន្ទាត់៖ status|time|size OP value, header NAME OP value, body OP value, json PATH OP value។ OP៖ == != < <= > >= contains startsWith endsWith matches in exists missing type length។ # ចាប់ផ្តើមមតិយោបល់។",
      ],
    },
  ],
  samples: [
    { input: 'HTTP/1.1 200 OK\nContent-Type: application/json\n\n{"id":7,"name":"Ada","items":[1,2,3]}' },
    {
      input: JSON.stringify({
        status: 422,
        headers: { "content-type": "application/json" },
        body: { errors: [{ field: "email" }], code: "E42" },
        timeMs: 120,
      }),
      options: {
        assertions:
          "status == 422\ntime < 500\njson $.errors.length >= 1\njson $.code matches /^E\\d+$/\njson $.errors[0].field == email\nbody not contains secret\nheader x-request-id exists",
      },
    },
  ],
  limits: [
    "Assertions run on the pasted response only (the recorded time is used for `time`). Regular expressions are limited to 200 characters and nested quantifiers are rejected.",
    "assertion ដំណើរការលើការឆ្លើយតបដែលបិទភ្ជាប់តែប៉ុណ្ណោះ (ពេលវេលាដែលបានកត់ត្រាប្រើសម្រាប់ `time`)។ កន្សោមទៀងទាត់កំណត់ត្រឹម 200 តួអក្សរ ហើយ quantifier ជាន់គ្នាត្រូវបានបដិសេធ។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const r = parseResponseAny(textOf(text, opts));
    const raw = opts.str("assertions", ASSERT_DEFAULT, false, null, 100_000) ?? ASSERT_DEFAULT;
    const results = evaluateAssertions(raw, r);
    if (!results.length) fail("NO_ASSERTIONS", ["Add at least one assertion line.", "សូមបន្ថែមបន្ទាត់ assertion យ៉ាងហោចណាស់មួយ។"]);
    const passed = results.filter((x) => x.ok).length;
    const lines = [
      `Response: ${r.status} ${r.statusText}`,
      `Result: ${passed === results.length ? "ALL PASSED" : "FAILED"} (${passed} of ${results.length} assertions passed)`,
      "",
      ...assertionReport(results),
    ];
    return out(lines.join("\n") + "\n", "response-validation.txt", "text/plain", {
      passed,
      failed: results.length - passed,
      valid: passed === results.length,
    });
  }),
});

const RESPONSE_COMPARISON = defineTool({
  nameKh: "កម្មវិធីប្រៀបធៀបការឆ្លើយតប API",
  desc: [
    "Compares two responses: status, headers (volatile ones can be ignored) and the JSON body path by path, with added, removed and changed values.",
    "ប្រៀបធៀបការឆ្លើយតបពីរ៖ ស្ថានភាព ក្បាល (ក្បាលដែលប្រែប្រួលអាចមិនយកមកគិត) និងខ្លឹមសារ JSON តាម path ជាមួយតម្លៃដែលបានបន្ថែម លុប និងផ្លាស់ប្តូរ។",
  ],
  use: [
    "Use it for regression checks: the response before and after a deploy, or production against staging.",
    "ប្រើសម្រាប់ការពិនិត្យ regression៖ ការឆ្លើយតបមុន និងក្រោយ deploy ឬ production ធៀបនឹង staging។",
  ],
  kind: "comparison",
  sensitive: true,
  related: ["api-response-viewer", "api-response-validator", "api-request-comparison"],
  options: [
    respInput(),
    {
      name: "other",
      type: "textarea",
      default: "",
      required: true,
      desc: ["The second response, in the same formats.", "ការឆ្លើយតបទីពីរ ក្នុងទម្រង់ដូចគ្នា។"],
    },
    {
      name: "ignoreHeaders",
      type: "text",
      default: "date,age,x-request-id,x-amzn-requestid,cf-ray,server-timing,set-cookie",
      desc: ["Header names to ignore, comma separated.", "ឈ្មោះក្បាលដែលមិនយកមកប្រៀបធៀប បំបែកដោយសញ្ញាក្បៀស។"],
    },
  ],
  samples: [
    {
      input: 'HTTP/1.1 200 OK\nContent-Type: application/json\nDate: Mon\n\n{"id":1,"name":"Ada"}',
      options: { other: 'HTTP/1.1 200 OK\nContent-Type: application/json\nDate: Tue\n\n{"id":1,"name":"Ada L"}' },
    },
    {
      input: JSON.stringify({ status: 200, headers: { "x-v": "1" }, body: { items: [{ id: 1 }, { id: 2 }], total: 2 } }),
      options: {
        other: JSON.stringify({
          status: 500,
          headers: { "x-v": "2", "x-new": "y" },
          body: { items: [{ id: 1 }], total: 1, error: "boom" },
        }),
      },
    },
  ],
  limits: [
    "Compares pasted data only. The JSON diff caps at depth 24 and 500 differences; non-JSON bodies are compared as text.",
    "ប្រៀបធៀបតែទិន្នន័យដែលបិទភ្ជាប់។ ភាពខុសគ្នា JSON ត្រឹមជម្រៅ 24 និង 500 ភាពខុសគ្នា ខ្លឹមសារដែលមិនមែន JSON ត្រូវបានប្រៀបធៀបជាអត្ថបទ។",
  ],
  tips: SHARED_TIPS,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const a = parseResponseAny(textOf(text, opts));
    const b = parseResponseAny(textOf("", opts, "other"));
    const entries: DiffEntry[] = [];
    if (a.status !== b.status) entries.push({ path: "status", kind: "changed", a: String(a.status), b: String(b.status) });
    const hd = diffHeaders(a.headers, b.headers, parseIgnore(opts.str("ignoreHeaders", "", false, null, 2000) ?? ""));
    const ja = tryJson(a.body);
    const jb = tryJson(b.body);
    const body: DiffEntry[] =
      typeof ja === "object" && ja !== null && typeof jb === "object" && jb !== null
        ? diffJson(ja, jb)
        : a.body !== b.body
          ? [{ path: "body", kind: "changed", a: `${a.body.slice(0, 60)}`, b: `${b.body.slice(0, 60)}` }]
          : [];
    const total = entries.length + hd.length + body.length;
    const lines = [
      total ? `${total} difference(s):` : "The responses are equivalent.",
      ...diffLines(entries),
      ...diffLines(hd).map((l) => `${l[0]} header ${l.slice(2)}`),
      ...diffLines(body).map((l) => `${l[0]} body ${l.slice(2)}`),
    ];
    return out(lines.join("\n") + "\n", "response-diff.txt", "text/plain", { differences: total, identical: total === 0 });
  }),
});

export const PURE_TOOLS: ApiToolMap = {
  "http-request-builder": BUILDER,
  "api-request-editor": EDITOR,
  "api-request-validator": VALIDATOR,
  "api-request-formatter": FORMATTER,
  "api-request-comparison": COMPARISON,
  "api-response-viewer": VIEWER,
  "api-response-formatter": RESPONSE_FORMATTER,
  "api-response-validator": RESPONSE_VALIDATOR,
  "api-response-comparison": RESPONSE_COMPARISON,
};

export { parseHeaderLines, Opts };
