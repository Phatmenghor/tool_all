/* HTTP Tools (3/3): status inspector, redirect checker and chain analyzer, compression inspector, content negotiation tester and
 * version inspector. The network ones send from the browser through core/send.ts (never a server proxy) and ALSO analyse pasted data,
 * because a browser cannot see redirect hops, the negotiated protocol of a cross-origin response or a decoded Content-Encoding. */
import {
  STATUS_BY_CODE,
  CACHEABILITY_TEXT,
  cacheabilityOf,
  canonicalHeaderName,
  firstHeader,
  headerValues,
  negotiate,
  parseHeaderBlock,
  redactHeaderValue,
  splitList,
  type HeaderLine,
  type Issue,
} from "../core/http";
import {
  VERSION_FACTS,
  analyzeChain,
  analyzeCompression,
  detectVersions,
  estimateCompression,
  inspectStatusHeaders,
  parseChain,
} from "../core/http-analyze";
import { parseHttpMessage, shq } from "../core/request";
import type { SendResult } from "../core/send";
import { isKhmer, ERR, defineTool, fail, fromBoth, fromText, inputOpt, out, selectOpt, textOpt, areaOpt, type ApiTool } from "../core/spec";
import { countIssues, fmtIssues, isUrlInput, netOptions, requestSpec, runNetwork, section, table } from "./http-common";

const metaOf = (issues: readonly Issue[], extra: Record<string, unknown> = {}) => ({ ...countIssues(issues), ...extra });

const NO_BROWSER_HOPS: [string, string] = [
  "A browser cannot observe redirect hops, the negotiated HTTP version of a cross-origin response or the raw Content-Encoding of a decoded body. This tool reports what the browser can see and analyses pasted `curl` output; run the shown curl command locally for the full picture.",
  "កម្មវិធីរុករកមិនអាចមើលឃើញជំហានបញ្ជូនបន្ត កំណែ HTTP ដែលបានចរចា (ឆ្លងដែន) ឬ Content-Encoding ដើមនៃខ្លឹមសារដែលបានឌិកូដទេ។ ឧបករណ៍នេះរាយការណ៍អ្វីដែលកម្មវិធីរុករកឃើញ និងវិភាគលទ្ធផល `curl` ដែលបិទភ្ជាប់ សូមដំណើរការពាក្យបញ្ជា curl ដែលបង្ហាញដើម្បីទទួលបានរូបភាពពេញលេញ។",
];
const LIMIT_OPT: [string, string] = NO_BROWSER_HOPS;

function resultBlock(res: SendResult, redact: boolean): string {
  const hs = res.headers.map((h) => [canonicalHeaderName(h.name), redact ? redactHeaderValue(h.name, h.value) : h.value]);
  return [
    `Status: ${res.status} ${res.statusText}`.trim(),
    `Final URL: ${res.url}${res.redirected ? "  (the browser followed at least one redirect)" : ""}`,
    `Response type: ${res.type}, ${res.bodyBytes} body bytes, ${res.timeMs} ms`,
    "",
    "Headers visible to the browser (cross-origin responses expose only CORS-safelisted and Access-Control-Expose-Headers headers):",
    table(["Name", "Value"], hs),
    ...res.notes.map((n) => `Note: ${n}`),
  ].join("\n");
}

const headerText = (hs: { name: string; value: string }[]): string => hs.map((h) => `${h.name}: ${h.value}`).join("\n");

const urlOrPasteInput = (en: string, kh: string) => ({ ...inputOpt, desc: [en, kh] as [string, string] });

// ------------------------------------------------------------------ Status Code Inspector

const statusInspector = defineTool({
  nameKh: "ឧបករណ៍ត្រួតពិនិត្យ HTTP Status Code",
  desc: [
    "Inspects a status code, a pasted response or a live URL: what the code means, which headers it requires (Location, WWW-Authenticate, Allow, Content-Range, Retry-After), body rules, cacheability and retry guidance, and flags responses that break them.",
    "ត្រួតពិនិត្យកូដស្ថានភាព ការឆ្លើយតបដែលបិទភ្ជាប់ ឬ URL ផ្ទាល់៖ អត្ថន័យ header ដែលតម្រូវ (Location, WWW-Authenticate, Allow, Content-Range, Retry-After) ច្បាប់ body ការ cache និងការណែនាំព្យាយាមម្តងទៀត ហើយចង្អុលការឆ្លើយតបដែលបំពាន។",
  ],
  use: [
    "Check that a real response uses its status code correctly (for example a 401 without WWW-Authenticate, a 204 with a body, a 301 without Location).",
    "ពិនិត្យថាការឆ្លើយតបពិតប្រាកដប្រើកូដស្ថានភាពរបស់វាត្រឹមត្រូវ (ឧ. 401 គ្មាន WWW-Authenticate, 204 មាន body, 301 គ្មាន Location)។",
  ],
  kind: "network",
  options: [
    urlOrPasteInput(
      "A status code (503), a pasted response, or an http(s) URL to request.",
      "កូដស្ថានភាព (503) ការឆ្លើយតបដែលបិទភ្ជាប់ ឬ URL http(s) ដើម្បីស្នើ។",
    ),
    selectOpt("method", ["GET", "HEAD"], "HEAD", ["Method used when the input is a URL.", "វិធីសាស្ត្រដែលប្រើពេលទិន្នន័យជា URL។"]),
    ...netOptions(),
  ],
  samples: [
    { input: "HTTP/1.1 401 Unauthorized\nContent-Type: text/plain\nContent-Length: 12\n\nlogin please", options: { dryRun: true } },
    { input: "https://api.example.com/health", options: { dryRun: true, method: "GET" } },
  ],
  related: ["http-status-code-lookup", "http-response-parser", "http-redirect-checker"],
  sensitive: true,
  limits: LIMIT_OPT,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText(async (text, o) => {
    const t = text.trim();
    let code: number;
    let headers: HeaderLine[] = [];
    let bodyLen: number | undefined;
    const parts: string[] = [];
    if (/^\d{3}$/.test(t)) code = Number(t);
    else if (isUrlInput(t)) {
      const f = await runNetwork(requestSpec(o.choice("method", ["GET", "HEAD"] as const, "HEAD"), t), o);
      parts.push(f.text);
      if (!f.res) return out(parts.join("\n") + "\n", "status-inspection.txt", "text/plain", { sent: !o.bool("dryRun", false) ? 1 : 0 });
      parts.push("", resultBlock(f.res, o.bool("redact", true)));
      code = f.res.status;
      headers = f.res.headers.map((h, i) => ({ ...h, line: i + 1 }));
      bodyLen = f.res.bodyBytes;
      if (f.res.redirected)
        parts.push("The browser followed redirects: the status above is the FINAL one. Use the Redirect Checker for the chain.");
    } else {
      const m = parseHttpMessage(text);
      if (m.kind !== "response")
        fail("NOT_RESPONSE", [
          "Paste a status code, a response (HTTP/1.1 200 OK ...) or a URL.",
          "សូមបិទភ្ជាប់កូដស្ថានភាព ការឆ្លើយតប (HTTP/1.1 200 OK ...) ឬ URL។",
        ]);
      code = m.status!;
      headers = m.headers.map((h, i) => ({ ...h, line: i + 2 }));
      bodyLen = m.body.replace(/\n$/, "").length || undefined;
    }
    if (code < 100 || code > 599) fail("BAD_STATUS", ["A status code is three digits from 100 to 599.", "កូដស្ថានភាពមានបីខ្ទង់ពី 100 ដល់ 599។"]);
    const info = STATUS_BY_CODE.get(code);
    const issues = inspectStatusHeaders(code, headers, bodyLen);
    const lines = [
      info ? `${code} ${info.reason}  (${info.cls})` : `${code}  (not registered: treated as ${Math.floor(code / 100)}00)`,
      info?.desc ?? "",
      info ? `Typical use: ${info.use}` : "",
      `Cacheability: ${CACHEABILITY_TEXT[cacheabilityOf(code)]}`,
      `Required / expected headers: ${info?.headers?.join(", ") ?? "none"}`,
      `Response body: ${info?.noBody ? "must not have one" : "allowed"}`,
      `Retry: ${info?.retry === "yes" ? "safe to retry" : info?.retry === "after-delay" ? "retry later (honour Retry-After, add jitter)" : info?.retry === "no" ? "do not retry unchanged" : "depends on method idempotency"}`,
      info ? `Defined in: ${info.rfc}` : "",
    ].filter(Boolean);
    return out(
      [
        ...parts,
        section("Status", lines.join("\n")),
        section(
          "Checks",
          fmtIssues(issues) ||
            (headers.length ? "The headers agree with the status." : "Paste headers or a response to check them against the status."),
        ),
        section("Command line", `curl -s -o /dev/null -D - ${shq(isUrlInput(t) ? t : "https://example.com/")}`),
      ].join("\n"),
      "status-inspection.txt",
      "text/plain",
      metaOf(issues, { status: code }),
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Redirect Checker

function sameOriginInfo(from: string, to: string): string[] {
  const notes: string[] = [];
  try {
    const a = new URL(from);
    const b = new URL(to);
    if (a.protocol === "https:" && b.protocol === "http:")
      notes.push("[ERROR] The final URL is plain http while you started on https: a downgrade.");
    if (a.protocol === "http:" && b.protocol === "https:") notes.push("[INFO] http was upgraded to https.");
    if (a.host !== b.host) notes.push(`[INFO] The host changed: ${a.host} -> ${b.host}.`);
    if (a.pathname !== b.pathname) notes.push(`[INFO] The path changed: ${a.pathname} -> ${b.pathname}.`);
    if (a.search && !b.search) notes.push("[INFO] The query string was dropped.");
  } catch {
    /* ignore */
  }
  return notes;
}

const redirectChecker = defineTool({
  nameKh: "ឧបករណ៍ត្រួតពិនិត្យ HTTP Redirect",
  desc: [
    "Requests a URL from the browser and reports whether and where it ends up, or analyses a pasted `curl -sIL` chain hop by hop; prints the exact curl command that shows every hop.",
    "ស្នើ URL ពីកម្មវិធីរុករក ហើយរាយការណ៍ថាតើវាបញ្ជូនបន្តទៅកន្លែងណា ឬវិភាគខ្សែ `curl -sIL` ដែលបិទភ្ជាប់ម្តងមួយជំហាន ហើយបោះពុម្ពពាក្យបញ្ជា curl ពិតប្រាកដដែលបង្ហាញគ្រប់ជំហាន។",
  ],
  use: [
    "Check where a short link, http URL or old page really lands, and whether the chain is clean (HTTPS, few hops, 301/308 for permanent moves).",
    "ពិនិត្យថាតំណខ្លី URL http ឬទំព័រចាស់ ទៅដល់កន្លែងណាពិតប្រាកដ និងថាខ្សែស្អាតឬអត់ (HTTPS ជំហានតិច 301/308 សម្រាប់ការផ្លាស់ទីអចិន្ត្រៃយ៍)។",
  ],
  kind: "network",
  options: [
    urlOrPasteInput(
      "An http(s) URL to request, or pasted `curl -sIL` output / a hop list.",
      "URL http(s) ដើម្បីស្នើ ឬលទ្ធផល `curl -sIL` / បញ្ជីជំហានដែលបិទភ្ជាប់។",
    ),
    selectOpt("method", ["HEAD", "GET"], "HEAD", ["Method used for the live request.", "វិធីសាស្ត្រសម្រាប់សំណើផ្ទាល់។"]),
    textOpt("startUrl", "", [
      "The URL that produced a pasted curl chain (curl -I does not print it).",
      "URL ដែលបង្កើតខ្សែ curl ដែលបិទភ្ជាប់ (curl -I មិនបោះពុម្ពវាទេ)។",
    ]),
    selectOpt("startMethod", ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"], "GET", [
      "Method of the first request, to show how redirects rewrite it.",
      "វិធីសាស្ត្រនៃសំណើដំបូង ដើម្បីបង្ហាញថាការបញ្ជូនបន្តកែវាយ៉ាងណា។",
    ]),
    ...netOptions(),
  ],
  samples: [
    { input: "https://example.com/old-page", options: { dryRun: true } },
    {
      input:
        "HTTP/1.1 301 Moved Permanently\nLocation: https://example.com/\n\nHTTP/2 302\nlocation: /login?next=/\n\nHTTP/2 200\ncontent-type: text/html",
      options: { dryRun: true, startUrl: "http://example.com/", startMethod: "POST" },
    },
  ],
  related: ["http-redirect-chain-analyzer", "http-status-code-inspector", "http-version-inspector"],
  sensitive: true,
  limits: LIMIT_OPT,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText(async (text, o) => {
    const t = text.trim();
    const cmd = (u: string) =>
      `curl -sIL -o /dev/null -w '%{url_effective} %{num_redirects} %{http_code}\\n' ${shq(u)}\ncurl -sIL ${shq(u)}   # prints every hop's status line and Location`;
    if (!isUrlInput(t)) {
      const chain = parseChain(text, (o.str("startUrl", "", false, null, 2000) ?? "").trim() || undefined);
      const rep = analyzeChain(chain.hops, o.choice("startMethod", ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"] as const, "GET"));
      const issues = [...chain.issues, ...rep.issues];
      return out(
        [
          section(
            "Chain",
            table(
              ["#", "URL", "Status", "Kind", "Method", "Cache / note"],
              rep.rows.map((r) => [String(r.index), r.url, r.status, r.kind, r.method, [r.cache, r.note].filter(Boolean).join("; ")]),
            ),
          ),
          section("Summary", `${rep.redirects} redirect(s); final status ${rep.finalStatus ?? "unknown"}; format read as ${chain.format}`),
          section("Findings", fmtIssues(issues) || "No problems found."),
        ].join("\n"),
        "redirects.txt",
        "text/plain",
        metaOf(issues, { redirects: rep.redirects }),
      );
    }
    const f = await runNetwork(requestSpec(o.choice("method", ["HEAD", "GET"] as const, "HEAD"), t), o, {
      noteForBrowser: ["Browsers follow redirects internally: only the final URL and a redirected flag are visible, not the hops."],
    });
    const parts = [f.text, ""];
    if (f.res) {
      parts.push(resultBlock(f.res, o.bool("redact", true)), "");
      const notes = f.res.redirected ? sameOriginInfo(t, f.res.url) : [];
      parts.push(
        section(
          "Result",
          f.res.redirected ? `Redirected: ${t}\n        -> ${f.res.url}` : "No redirect observed (the final URL equals the requested URL).",
        ),
        section("Findings", notes.join("\n") || "Nothing to flag."),
      );
    }
    parts.push(section("See every hop (run locally)", cmd(t)));
    return out(parts.join("\n"), "redirects.txt", "text/plain", { redirected: f.res?.redirected ? 1 : 0 });
  }),
}) as ApiTool;

const chainAnalyzer = defineTool({
  nameKh: "ឧបករណ៍វិភាគ HTTP Redirect Chain",
  desc: [
    "Analyses a redirect chain from pasted `curl -sIL` output or a hop list: loops, https to http downgrades, 301 vs 302 vs 307/308 method preservation, chain length, cross-host hops and cacheability of each hop.",
    "វិភាគខ្សែបញ្ជូនបន្តពីលទ្ធផល `curl -sIL` ឬបញ្ជីជំហានដែលបិទភ្ជាប់៖ រង្វិលជុំ ការបន្ទាបពី https ទៅ http ការរក្សា method របស់ 301 ទល់ 302 ទល់ 307/308 ប្រវែងខ្សែ ជំហានឆ្លង host និងការ cache នៃជំហាននីមួយៗ។",
  ],
  use: [
    "Debug a redirect loop, a lost POST body or a slow multi-hop chain without touching the network.",
    "ដោះស្រាយបញ្ហារង្វិលជុំបញ្ជូនបន្ត body POST បាត់ ឬខ្សែច្រើនជំហានយឺត ដោយមិនប្រើបណ្តាញ។",
  ],
  kind: "analyzer",
  options: [
    urlOrPasteInput(
      "Hop list (`301 http://a/ -> https://a/`, `https://a/ 302`) or `curl -sIL` output.",
      "បញ្ជីជំហាន (`301 http://a/ -> https://a/`, `https://a/ 302`) ឬលទ្ធផល `curl -sIL`។",
    ),
    textOpt("startUrl", "", [
      "The first URL, needed to resolve relative Location headers of a curl chain.",
      "URL ដំបូង ត្រូវការដើម្បីដោះស្រាយ Location ទាក់ទងនៃខ្សែ curl។",
    ]),
    selectOpt("startMethod", ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"], "GET", [
      "Method of the first request.",
      "វិធីសាស្ត្រនៃសំណើដំបូង។",
    ]),
  ],
  samples: [
    {
      input:
        "301 http://example.com/ -> https://example.com/\n301 https://example.com/ -> https://www.example.com/\n200 https://www.example.com/",
      options: { startMethod: "GET" },
    },
    {
      input:
        "302 https://a.example/login -> https://a.example/auth\n302 https://a.example/auth -> https://a.example/login\n302 https://a.example/login -> https://a.example/auth",
      options: { startMethod: "POST" },
    },
  ],
  related: ["http-redirect-checker", "http-status-code-lookup"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    if (isUrlInput(text.trim()))
      fail("PASTE_CHAIN", [
        "Paste a redirect chain here (curl -sIL output or a hop list). To request a URL use the HTTP Redirect Checker.",
        "សូមបិទភ្ជាប់ខ្សែបញ្ជូនបន្តនៅទីនេះ (លទ្ធផល curl -sIL ឬបញ្ជីជំហាន)។ ដើម្បីស្នើ URL សូមប្រើ HTTP Redirect Checker។",
      ]);
    const chain = parseChain(text, (o.str("startUrl", "", false, null, 2000) ?? "").trim() || undefined);
    const rep = analyzeChain(chain.hops, o.choice("startMethod", ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"] as const, "GET"));
    const issues = [...chain.issues, ...rep.issues];
    return out(
      [
        section(
          "Chain",
          table(
            ["#", "URL", "Status", "Kind", "Method", "Cache / note"],
            rep.rows.map((r) => [String(r.index), r.url, r.status, r.kind, r.method, [r.cache, r.note].filter(Boolean).join("; ")]),
          ),
        ),
        section("Summary", `${rep.redirects} redirect(s); final status ${rep.finalStatus ?? "unknown"}; input read as ${chain.format}`),
        section("Findings", fmtIssues(issues) || "No problems found."),
        section("Reproduce locally", "curl -sIL <url>"),
      ].join("\n"),
      "redirect-chain.txt",
      "text/plain",
      metaOf(issues, { redirects: rep.redirects }),
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Compression Inspector

const CODINGS = ["gzip", "br", "zstd", "deflate", "identity"];

const compressionInspector = defineTool({
  nameKh: "ឧបករណ៍ត្រួតពិនិត្យ HTTP Compression",
  desc: [
    "Analyses response headers for compression: Content-Encoding, Vary: Accept-Encoding, compressibility of the Content-Type, ETag handling and double compression, estimates gzip / deflate sizes of a sample body, and prints the curl commands that measure each coding.",
    "វិភាគ header ការឆ្លើយតបសម្រាប់ការបង្ហាប់៖ Content-Encoding, Vary: Accept-Encoding លទ្ធភាពបង្ហាប់នៃ Content-Type ការគ្រប់គ្រង ETag និងការបង្ហាប់ពីរដង ប៉ាន់ស្មានទំហំ gzip / deflate នៃ body គំរូ ហើយបោះពុម្ពពាក្យបញ្ជា curl ដែលវាស់ coding នីមួយៗ។",
  ],
  use: [
    "Find out whether a server compresses what it should (JSON, HTML, CSS, JS) and whether caches are protected with Vary.",
    "ដឹងថាម៉ាស៊ីនមេបង្ហាប់អ្វីដែលគួរបង្ហាប់ (JSON, HTML, CSS, JS) ឬអត់ និងថា cache ត្រូវបានការពារដោយ Vary ឬអត់។",
  ],
  kind: "network",
  options: [
    urlOrPasteInput(
      "Pasted response headers (curl -sI output) or an http(s) URL.",
      "header ការឆ្លើយតបដែលបិទភ្ជាប់ (លទ្ធផល curl -sI) ឬ URL http(s)។",
    ),
    textOpt("acceptEncoding", "gzip, br, zstd", [
      "Accept-Encoding to show in the curl commands (browsers set it themselves and scripts cannot override it).",
      "Accept-Encoding សម្រាប់បង្ហាញក្នុងពាក្យបញ្ជា curl (កម្មវិធីរុករកកំណត់ខ្លួនឯង ស្គ្រីបមិនអាចបដិសេធទេ)។",
    ]),
    areaOpt("sampleBody", "", [
      "Optional sample body (text) to measure real gzip/deflate sizes in this browser.",
      "ខ្លឹមសារគំរូតាមជម្រើស (អត្ថបទ) ដើម្បីវាស់ទំហំ gzip/deflate ពិតក្នុងកម្មវិធីរុករកនេះ។",
    ]),
    ...netOptions(),
  ],
  samples: [
    {
      input:
        'HTTP/1.1 200 OK\nContent-Type: application/json\nContent-Encoding: gzip\nContent-Length: 512\nVary: Accept-Encoding\nETag: W/"abc"',
      options: { dryRun: true },
    },
    {
      input: 'HTTP/1.1 200 OK\nContent-Type: text/html; charset=utf-8\nContent-Length: 20480\nETag: "x"',
      options: { dryRun: true, sampleBody: "<html><body>" + "<p>Hello compression</p>".repeat(40) + "</body></html>" },
    },
  ],
  related: ["http-content-negotiation-tester", "http-header-validator", "http-version-inspector"],
  sensitive: true,
  limits: LIMIT_OPT,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText(async (text, o) => {
    const t = text.trim();
    const ae = (o.str("acceptEncoding", "gzip, br, zstd", false, null, 200) ?? "gzip, br, zstd").trim();
    const parts: string[] = [];
    let headers = t;
    if (isUrlInput(t)) {
      const f = await runNetwork(requestSpec("GET", t, [{ name: "Accept-Encoding", value: ae }]), o, {
        noteForBrowser: [
          "Browsers always set Accept-Encoding themselves and fetch() decodes the body, so Content-Encoding is often hidden. The pasted-headers mode is exact.",
        ],
      });
      parts.push(f.text);
      if (!f.res) return out(parts.join("\n") + "\n", "compression.txt", "text/plain", {});
      headers = headerText(f.res.headers);
      parts.push("", resultBlock(f.res, o.bool("redact", true)));
    }
    const hb = parseHeaderBlock(headers);
    if (!hb.headers.length) fail("NO_HEADERS", ["Paste response headers or a URL.", "សូមបិទភ្ជាប់ header ការឆ្លើយតប ឬ URL។"]);
    const rep = analyzeCompression(headers);
    const body = o.str("sampleBody", "", false, null, 2_000_000) ?? "";
    const parts2: string[] = [
      section(
        "Facts",
        table(
          ["Field", "Value"],
          rep.facts.map(([key, value]) => {
            if (isKhmer() && key === "Content-Encoding" && value === "(none: identity)") return [key, "(គ្មាន៖ identity)"];
            if (isKhmer() && key === "Vary" && value === "(none)") return [key, "(គ្មាន)"];
            return [key, value];
          }),
        ),
      ),
      section("Findings", fmtIssues(rep.issues) || "No problems found."),
    ];
    if (body) {
      const est = await estimateCompression(body);
      const base = est[0].bytes;
      parts2.push(
        section(
          "Measured on the sample body",
          table(
            ["Coding", "Bytes", "Saved"],
            est.map((e) => [e.format, String(e.bytes), e.format === "identity" ? "-" : `${Math.round((1 - e.bytes / base) * 100)}%`]),
          ),
        ),
        "Brotli and Zstandard cannot be measured in the browser; they usually beat gzip by 10 to 25 percent on text.\n",
      );
    }
    const url = isUrlInput(t) ? t : "https://example.com/";
    const cmds = CODINGS.map(
      (c) =>
        `curl -s -o /dev/null -D - -H ${shq(`Accept-Encoding: ${c}`)} -w 'size_download=%{size_download}\\n' ${shq(url)} | grep -i 'content-encoding\\|vary\\|size_download'`,
    );
    parts2.push(
      section("Measure each coding locally", cmds.join("\n") + `\ncurl --compressed -sI ${shq(url)}   # lets curl pick what it supports`),
    );
    return out(
      [...parts, ...parts2].join("\n"),
      "compression.txt",
      "text/plain",
      metaOf(rep.issues, { compressed: rep.compressed ? 1 : 0 }),
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Content Negotiation Tester

function compat(headersText: string, accept: string, lang: string, enc: string): Issue[] {
  const hs = parseHeaderBlock(headersText).headers;
  const out2: Issue[] = [];
  const vary = splitList(headerValues(hs, "vary").join(", ")).map((x) => x.toLowerCase());
  const check = (what: string, header: string, value: string | undefined, req: string, kind: "media" | "language" | "encoding") => {
    if (!req.trim()) return;
    if (value) {
      const r = negotiate(kind, req, kind === "encoding" ? splitList(value) : [value]);
      if (!r.chosen)
        out2.push({ level: "error", code: "NOT_ACCEPTABLE", message: `${what} "${value}" is not acceptable for ${header}: ${req}` });
      else out2.push({ level: "info", code: "ACCEPTABLE", message: `${what} "${value}" satisfies ${header} (q=${r.rows[0].q}).` });
    } else if (kind !== "encoding")
      out2.push({ level: "info", code: "NO_VALUE", message: `The response has no ${what}; nothing to compare.` });
    if (!vary.includes(header.toLowerCase()) && !vary.includes("*") && value)
      out2.push({
        level: "warn",
        code: "NO_VARY",
        message: `The answer depends on ${header} but Vary does not list it: a cache may serve this representation to other clients.`,
      });
  };
  check("Content-Type", "Accept", firstHeader(hs, "content-type"), accept, "media");
  check("Content-Language", "Accept-Language", firstHeader(hs, "content-language"), lang, "language");
  const ce = firstHeader(hs, "content-encoding");
  if (enc.trim()) {
    if (ce) check("Content-Encoding", "Accept-Encoding", ce, enc, "encoding");
    else if (!negotiate("encoding", enc, ["identity"]).chosen)
      out2.push({
        level: "error",
        code: "IDENTITY_REFUSED",
        message: "The client refuses identity but the response has no Content-Encoding.",
      });
  }
  return out2;
}

const negotiationTester = defineTool({
  nameKh: "ឧបករណ៍សាកល្បង HTTP Content Negotiation",
  desc: [
    "Runs the HTTP content negotiation algorithm (Accept, Accept-Language, Accept-Encoding with q-values and most-specific-range rules) against the representations a server offers, checks a pasted response against the request preferences, or sends a live request with your Accept headers.",
    "ដំណើរការក្បួនចរចាមាតិកា HTTP (Accept, Accept-Language, Accept-Encoding ជាមួយ q-value និងច្បាប់ជួរជាក់លាក់បំផុត) ទៅនឹងតំណាងដែលម៉ាស៊ីនមេផ្តល់ ពិនិត្យការឆ្លើយតបដែលបិទភ្ជាប់ទៅនឹងចំណូលចិត្តសំណើ ឬផ្ញើសំណើផ្ទាល់ជាមួយ header Accept របស់អ្នក។",
  ],
  use: [
    "Predict (or verify) which representation a server will pick, find 406 causes and missing Vary headers.",
    "ទាយ (ឬផ្ទៀងផ្ទាត់) ថាម៉ាស៊ីនមេនឹងជ្រើសតំណាងមួយណា រកមូលហេតុ 406 និង header Vary ដែលបាត់។",
  ],
  kind: "network",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: [
        "Optional: an http(s) URL to request, or pasted response headers to check against the Accept values.",
        "ជម្រើស៖ URL http(s) ដើម្បីស្នើ ឬ header ការឆ្លើយតបដែលបិទភ្ជាប់ដើម្បីពិនិត្យនឹងតម្លៃ Accept។",
      ],
    },
    textOpt("accept", "application/json, text/html;q=0.8, */*;q=0.1", ["Accept header value.", "តម្លៃ header Accept។"]),
    textOpt("acceptLanguage", "km-KH, en;q=0.8", ["Accept-Language header value.", "តម្លៃ header Accept-Language។"]),
    textOpt("acceptEncoding", "br, gzip;q=0.8", [
      "Accept-Encoding header value (the browser overrides it on live requests).",
      "តម្លៃ header Accept-Encoding (កម្មវិធីរុករកបដិសេធវាលើសំណើផ្ទាល់)។",
    ]),
    textOpt("serverTypes", "application/json, application/xml, text/html", [
      "Media types the server can produce, in server preference order.",
      "ប្រភេទ media ដែលម៉ាស៊ីនមេអាចផលិត តាមលំដាប់ចំណូលចិត្តម៉ាស៊ីនមេ។",
    ]),
    textOpt("serverLanguages", "en, km", ["Languages the server offers.", "ភាសាដែលម៉ាស៊ីនមេផ្តល់។"]),
    textOpt("serverEncodings", "gzip, br, identity", ["Content codings the server offers.", "content coding ដែលម៉ាស៊ីនមេផ្តល់។"]),
    ...netOptions(),
  ],
  samples: [
    { options: { dryRun: true } },
    {
      input: "https://api.example.com/items",
      options: { dryRun: true, accept: "application/xml;q=0, text/*;q=0.5", serverTypes: "application/json, text/csv" },
    },
  ],
  related: ["http-accept-header-generator", "http-compression-inspector", "http-content-type-detector"],
  sensitive: true,
  limits: LIMIT_OPT,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const accept = (o.str("accept", "", false, null, 2000) ?? "").trim();
    const lang = (o.str("acceptLanguage", "", false, null, 2000) ?? "").trim();
    const enc = (o.str("acceptEncoding", "", false, null, 2000) ?? "").trim();
    const list = (k: string) => splitList(o.str(k, "", false, null, 4000) ?? "");
    const parts: string[] = [];
    const rows = (r: ReturnType<typeof negotiate>) =>
      table(
        ["Offer", "q", "Matched range", "Note"],
        r.rows.map((x) => [x.offer, String(x.q), x.matchedRange ?? "-", x.note]),
      );
    const sims: [string, ReturnType<typeof negotiate>][] = [];
    const types = list("serverTypes");
    if (types.length) sims.push(["Media type (Accept)", negotiate("media", accept || null, types)]);
    const langs = list("serverLanguages");
    if (langs.length) sims.push(["Language (Accept-Language)", negotiate("language", lang || null, langs)]);
    const encs = list("serverEncodings");
    if (encs.length) sims.push(["Content coding (Accept-Encoding)", negotiate("encoding", enc || null, encs)]);
    for (const [title, r] of sims)
      parts.push(
        section(
          `${title}: ${r.chosen ?? "no acceptable representation (406)"}`,
          rows(r) + (r.notes.length ? "\n" + r.notes.join("\n") : ""),
        ),
      );
    const issues: Issue[] = [];
    const t = text.trim();
    if (isUrlInput(t)) {
      const hdr = [
        { name: "Accept", value: accept },
        { name: "Accept-Language", value: lang },
        { name: "Accept-Encoding", value: enc },
      ].filter((h) => h.value);
      const f = await runNetwork(requestSpec("GET", t, hdr), o, {
        noteForBrowser: ["Accept-Encoding cannot be set from a browser script; the browser sends its own."],
      });
      parts.unshift(f.text, "");
      if (f.res) {
        parts.push(section("Live response", resultBlock(f.res, o.bool("redact", true))));
        issues.push(...compat(headerText(f.res.headers), accept, lang, enc));
      }
    } else if (t) {
      issues.push(...compat(t, accept, lang, enc));
    } else if (!sims.length) fail("MISSING_INPUT", ERR.empty);
    if (issues.length) parts.push(section("Response vs request preferences", fmtIssues(issues)));
    parts.push(
      section(
        "Try it locally",
        `curl -sI -H ${shq(`Accept: ${accept}`)} -H ${shq(`Accept-Language: ${lang}`)} -H ${shq(`Accept-Encoding: ${enc}`)} ${shq(isUrlInput(t) ? t : "https://example.com/")}`,
      ),
    );
    return out(parts.join("\n"), "negotiation.txt", "text/plain", metaOf(issues, { simulations: sims.length }));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Version Inspector

const versionInspector = defineTool({
  nameKh: "ឧបករណ៍ត្រួតពិនិត្យ HTTP Version",
  desc: [
    "Finds the HTTP version in pasted evidence (status line, curl -v / -w output, ALPN lines, Alt-Svc, Upgrade, Via) or from a live request (via the Resource Timing nextHopProtocol where the browser exposes it), and explains HTTP/1.1, 2 and 3.",
    "រកកំណែ HTTP ក្នុងភស្តុតាងដែលបិទភ្ជាប់ (បន្ទាត់ស្ថានភាព លទ្ធផល curl -v / -w បន្ទាត់ ALPN Alt-Svc Upgrade Via) ឬពីសំណើផ្ទាល់ (តាម nextHopProtocol របស់ Resource Timing ពេលកម្មវិធីរុករកបង្ហាញ) ហើយពន្យល់ HTTP/1.1, 2 និង 3។",
  ],
  use: [
    "Confirm that a site really serves HTTP/2 or HTTP/3 and whether it advertises HTTP/3 through Alt-Svc.",
    "បញ្ជាក់ថាគេហទំព័រផ្តល់ HTTP/2 ឬ HTTP/3 ពិតប្រាកដ និងថាវាផ្សព្វផ្សាយ HTTP/3 តាម Alt-Svc ឬអត់។",
  ],
  kind: "network",
  options: [
    urlOrPasteInput(
      "Pasted evidence (HTTP/2 200, curl -v output, `h2`, Alt-Svc ...) or an http(s) URL.",
      "ភស្តុតាងដែលបិទភ្ជាប់ (HTTP/2 200 លទ្ធផល curl -v `h2` Alt-Svc ...) ឬ URL http(s)។",
    ),
    ...netOptions(),
  ],
  samples: [
    { input: 'HTTP/2 200\ncontent-type: text/html\nalt-svc: h3=":443"; ma=86400\nvia: 1.1 google', options: { dryRun: true } },
    { input: "https://example.com/", options: { dryRun: true } },
  ],
  related: ["http-compression-inspector", "http-redirect-checker", "http-header-validator"],
  sensitive: true,
  limits: LIMIT_OPT,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText(async (text, o) => {
    const t = text.trim();
    const parts: string[] = [];
    let evidence = t;
    let hop = "";
    if (isUrlInput(t)) {
      const f = await runNetwork(requestSpec("GET", t), o, {
        noteForBrowser: [
          "The status line of a browser response carries no version: the version is only visible through Resource Timing (same-origin, or when the server sends Timing-Allow-Origin).",
        ],
      });
      parts.push(f.text);
      if (f.res) {
        evidence = headerText(f.res.headers);
        parts.push("", resultBlock(f.res, o.bool("redact", true)));
        const perf = (globalThis as { performance?: Performance }).performance;
        const e = perf
          ?.getEntriesByType?.("resource")
          ?.filter((x) => x.name === f.res!.url)
          .pop() as PerformanceResourceTiming | undefined;
        hop = e?.nextHopProtocol ?? "";
        parts.push(
          hop
            ? `Resource Timing nextHopProtocol: ${hop}`
            : "Resource Timing nextHopProtocol: not available (cross-origin without Timing-Allow-Origin, or no entry).",
        );
        if (hop) evidence += `\n${hop}`;
      } else return out(parts.join("\n") + "\n", "http-version.txt", "text/plain", {});
    }
    const km = isKhmer();
    const descriptions: Record<string, [string, string]> = {
      "1.0": ["អត្ថបទ សំណើមួយក្នុងការតភ្ជាប់មួយ", "មិនតម្រូវឱ្យមាន Host ហើយតាមលំនាំដើមមិនរក្សាការតភ្ជាប់ទេ។"],
      "1.1": ["អត្ថបទ រក្សាការតភ្ជាប់ បញ្ជូនជាកំណាត់", "តម្រូវឱ្យមាន Host។ សំណើមុនអាចរារាំងសំណើក្រោយក្នុងការតភ្ជាប់តែមួយ។"],
      "2": ["ស៊ុមគោលពីរ ស្ទ្រីមច្រើន HPACK", "ឈ្មោះបឋមកថាជាអក្សរតូច គ្មាន Connection ឬ Upgrade។ ការរាំងស្ទះកើតនៅកម្រិត TCP។"],
      "3": ["ស៊ុមគោលពីរលើស្ទ្រីម QUIC ប្រើ QPACK", "រកឃើញតាម Alt-Svc ឬកំណត់ត្រា DNS ប្រភេទ HTTPS។ ត្រូវអាចភ្ជាប់ទៅ UDP 443។"],
    };
    const labels = new Map([
      ["negotiated", "បានព្រមព្រៀង"],
      ["advertised", "បានប្រកាស"],
      ["single token (curl %{http_version} or nextHopProtocol)", "តម្លៃតែមួយ (curl %{http_version} ឬ nextHopProtocol)"],
      ["response status line", "បន្ទាត់ស្ថានភាពឆ្លើយតប"],
      ["curl -v connection note", "កំណត់ចំណាំការតភ្ជាប់ curl -v"],
      ["alternatives cleared", "បានលុបជម្រើស"],
      ["2 (cleartext, h2c)", "2 (មិនអ៊ិនគ្រីប h2c)"],
      ["WebSocket upgrade (HTTP/1.1 only)", "ប្ដូរទៅ WebSocket (តែ HTTP/1.1)"],
    ]);
    const label = (value: string) =>
      km ? (labels.get(value) ?? value.replace(/^(Alt-Svc|Upgrade|HTTP2-Settings) header$/, "បឋមកថា $1")) : value;
    const found = detectVersions(evidence);
    const neg = found.filter((f) => f.kind === "negotiated");
    const adv = found.filter((f) => f.kind === "advertised");
    const issues: Issue[] = [];
    if (!found.length && !isUrlInput(t))
      issues.push({
        level: "warn",
        code: "NO_EVIDENCE",
        message: km
          ? "គ្មានភស្តុតាងពិធីការ។ បិទភ្ជាប់បន្ទាត់ស្ថានភាព (HTTP/2 200) លទ្ធផល curl -v ឬ `curl -w '%{http_version}'`។"
          : "No protocol evidence found. Paste a status line (HTTP/2 200), curl -v output or `curl -w '%{http_version}'`.",
      });
    if (!neg.length && found.length)
      issues.push({
        level: "info",
        code: "NOT_NEGOTIATED",
        message: km
          ? "បង្ហាញតែជម្រើសដែលបានប្រកាស។ គ្មានកំណែដែលបានព្រមព្រៀងទេ។"
          : "The negotiated version is not shown; only advertised alternatives are.",
      });
    if (adv.some((a) => a.version === "3") && !neg.some((n) => n.version === "3"))
      issues.push({
        level: "info",
        code: "H3_ADVERTISED",
        message: km
          ? "Alt-Svc ប្រកាស HTTP/3។ នៅសំណើបន្ទាប់ កម្មវិធីនឹងសាកល្បង QUIC លើ UDP 443 ហើយប្រើ HTTP/2 វិញបើបរាជ័យ។"
          : "HTTP/3 is advertised through Alt-Svc: clients try QUIC on UDP 443 on a later request and fall back to HTTP/2 if it fails.",
      });
    if (new Set(neg.map((n) => n.version)).size > 1)
      issues.push({
        level: "info",
        code: "MIXED",
        message: km
          ? "មានកំណែច្រើន។ ការតភ្ជាប់នីមួយៗព្រមព្រៀងលើកំណែរៀងៗខ្លួន។"
          : "Several versions appear: each hop (client to proxy, proxy to origin) negotiates its own.",
      });
    parts.push(
      section(
        km ? "ភស្តុតាង" : "Evidence",
        found.length
          ? table(
              km ? ["ប្រភេទ", "កំណែ", "ប្រភព", "បន្ទាត់"] : ["Kind", "Version", "Source", "Line"],
              found.map((f) => [label(f.kind), label(f.version), label(f.source), f.evidence]),
            )
          : km
            ? "(គ្មាន)"
            : "(none)",
      ),
      section(km ? "លទ្ធផល" : "Findings", fmtIssues(issues) || (km ? "រកមិនឃើញបញ្ហាទេ។" : "No problems found.")),
      section(
        km ? "សង្ខេបកំណែ" : "Versions at a glance",
        table(
          km ? ["HTTP", "ការដឹកជញ្ជូន", "ទម្រង់ស៊ុម", "កំណត់ចំណាំ", "ស្តង់ដារ"] : ["HTTP", "Transport", "Framing", "Notes", "Spec"],
          VERSION_FACTS.map((v) => [
            v.version,
            km ? v.transport.replace(" over ", " លើ ") : v.transport,
            ...(km ? (descriptions[v.version] ?? [v.framing, v.notes]) : [v.framing, v.notes]),
            v.rfc,
          ]),
        ),
      ),
    );
    const u = isUrlInput(t) ? t : "https://example.com/";
    parts.push(
      section(
        km ? "ពិនិត្យនៅលើម៉ាស៊ីនរបស់អ្នក" : "Check it locally",
        [
          `curl -sI --http2 -o /dev/null -w '%{http_version}\\n' ${shq(u)}`,
          `curl -sI --http3 -o /dev/null -w '%{http_version}\\n' ${shq(u)}   # ${km ? "ត្រូវការ curl ដែលគាំទ្រ HTTP/3" : "needs a curl built with HTTP/3"}`,
          `curl -sI --http1.1 -o /dev/null -w '%{http_version}\\n' ${shq(u)}`,
          `curl -svI --http2 ${shq(u)} 2>&1 | grep -i 'alpn\\|< HTTP/\\|alt-svc'`,
        ].join("\n"),
      ),
    );
    return out(parts.join("\n"), "http-version.txt", "text/plain", metaOf(issues, { evidence: found.length }));
  }),
}) as ApiTool;

export const HTTP_NETWORK_TOOLS: Record<string, ApiTool> = {
  "http-status-code-inspector": statusInspector,
  "http-redirect-checker": redirectChecker,
  "http-redirect-chain-analyzer": chainAnalyzer,
  "http-compression-inspector": compressionInspector,
  "http-content-negotiation-tester": negotiationTester,
  "http-version-inspector": versionInspector,
};
