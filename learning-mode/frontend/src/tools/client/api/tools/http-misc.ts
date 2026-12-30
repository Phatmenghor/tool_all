/* HTTP Tools (2/3): status code lookup, method reference, cookies (parser, generator, validator, Set-Cookie generator), ETag,
 * conditional requests and range requests. All pure. */
import {
  CACHEABILITY_TEXT,
  METHODS_TABLE,
  METHOD_BY_NAME,
  buildCookieHeader,
  buildSetCookie,
  cacheabilityOf,
  evaluateConditional,
  fieldValueProblem,
  formatHttpDate,
  fromBase64,
  fromHex,
  generateEtag,
  isToken,
  parseCookieHeader,
  parseEtag,
  parseFlexibleDate,
  parseContentRange,
  parseRangeHeader,
  parseSetCookie,
  pct,
  resolveRange,
  searchStatus,
  splitList,
  strongMatch,
  utf8,
  validateSetCookie,
  weakMatch,
  type EtagAlgo,
  type Issue,
  type SetCookieSpec,
} from "../core/http";
import { shq } from "../core/request";
import {
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  fromForm,
  fromText,
  inputOpt,
  numOpt,
  out,
  selectOpt,
  textOpt,
  type ApiTool,
  ERR,
  pick,
} from "../core/spec";
import { countIssues, fmtIssues, redactOpt, section, table, verdict } from "./http-common";

const metaOf = (issues: readonly Issue[], extra: Record<string, unknown> = {}) => ({ ...countIssues(issues), ...extra });

// ------------------------------------------------------------------ Status Code Lookup

const statusLookup = defineTool({
  nameKh: "ឧបករណ៍ស្វែងរក HTTP Status Code",
  desc: [
    "Looks up HTTP status codes in the full IANA registry (1xx to 5xx, WebDAV and common unofficial codes): meaning, typical use, cacheability, required headers and the defining RFC.",
    "ស្វែងរកកូដស្ថានភាព HTTP ក្នុងបញ្ជី IANA ពេញលេញ (1xx ដល់ 5xx, WebDAV និងកូដមិនផ្លូវការទូទៅ)៖ អត្ថន័យ ការប្រើប្រាស់ ការ cache header ចាំបាច់ និង RFC កំណត់។",
  ],
  use: [
    'Answer "what does 422 mean and when do I send it" quickly: search by number (404), class (4xx), name (teapot) or word (redirect).',
    'ឆ្លើយបានលឿនថា "422 មានន័យអ្វី ហើយពេលណាត្រូវផ្ញើ"៖ ស្វែងរកតាមលេខ (404) ថ្នាក់ (4xx) ឈ្មោះ (teapot) ឬពាក្យ (redirect)។',
  ],
  kind: "reference",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: [
        "Code (404), class (4xx), name or word (teapot, redirect); empty lists all.",
        "កូដ (404) ថ្នាក់ (4xx) ឈ្មោះ ឬពាក្យ (teapot, redirect); ទទេ បង្ហាញទាំងអស់។",
      ],
    },
    selectOpt("format", ["auto", "table", "detail", "json", "markdown"], "auto", [
      "Output layout (auto: detail for one result, table for many).",
      "ទម្រង់លទ្ធផល (auto៖ លម្អិតសម្រាប់មួយ តារាងសម្រាប់ច្រើន)។",
    ]),
    boolOpt("officialOnly", false, [
      "Only codes in the IANA registry (hide nginx and Cloudflare codes).",
      "តែកូដក្នុងបញ្ជី IANA (លាក់កូដ nginx និង Cloudflare)។",
    ]),
  ],
  samples: [{ input: "404" }, { input: "redirect", options: { format: "markdown" } }],
  related: ["http-status-code-inspector", "http-method-reference", "http-header-validator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    let list = searchStatus(text);
    if (o.bool("officialOnly", false)) list = list.filter((s) => !s.unofficial || s.unofficial.startsWith("Reserved"));
    if (!list.length) {
      const n = /^\d{3}$/.test(text.trim()) ? Number(text.trim()) : null;
      if (n !== null)
        return out(
          `${n} is not in the registry. Clients treat an unknown ${Math.floor(n / 100)}xx code like ${Math.floor(n / 100)}00.\n`,
          "status.txt",
          "text/plain",
          { found: 0 },
        );
      fail("NOT_FOUND", ["No status code matches that search.", "រកមិនឃើញកូដស្ថានភាពដែលត្រូវនឹងការស្វែងរកនេះទេ។"]);
    }
    const fmt = o.choice("format", ["auto", "table", "detail", "json", "markdown"] as const, "auto");
    const detail = (s: (typeof list)[number]) =>
      [
        `${s.code} ${s.reason}${s.deprecated ? "  [deprecated / reserved]" : ""}${s.unofficial ? `  [unofficial: ${s.unofficial}]` : ""}`,
        `Class:       ${s.cls}`,
        `Meaning:     ${s.desc}`,
        `Typical use: ${s.use}`,
        `Cacheable:   ${CACHEABILITY_TEXT[cacheabilityOf(s.code)]}`,
        `Headers:     ${s.headers?.join(", ") ?? "none required"}`,
        `Body:        ${s.noBody ? "never" : "allowed"}`,
        `Retry:       ${s.retry === "yes" ? "safe to retry" : s.retry === "after-delay" ? "retry after a delay (honour Retry-After)" : s.retry === "no" ? "do not retry without changing the request" : "depends on the method"}`,
        `Defined in:  ${s.rfc} (${s.link})`,
      ].join("\n");
    if (fmt === "json")
      return out(
        JSON.stringify(
          list.map((s) => ({ ...s, cacheability: cacheabilityOf(s.code) })),
          null,
          2,
        ) + "\n",
        "status.json",
        "application/json",
        { found: list.length },
      );
    if (fmt === "markdown")
      return out(
        `| Code | Reason | Class | Meaning |\n|---|---|---|---|\n${list.map((s) => `| ${s.code} | ${s.reason} | ${s.cls} | ${s.desc.replace(/\|/g, "\\|")} |`).join("\n")}\n`,
        "status.md",
        "text/markdown",
        { found: list.length },
      );
    if (fmt === "detail" || (fmt === "auto" && list.length <= 3))
      return out(list.map(detail).join("\n\n") + "\n", "status.txt", "text/plain", { found: list.length });
    return out(
      table(
        ["Code", "Reason", "Class", "Meaning"],
        list.map((s) => [String(s.code), s.reason, s.cls, s.desc.length > 90 ? s.desc.slice(0, 87) + "..." : s.desc]),
      ) + "\n",
      "status.txt",
      "text/plain",
      { found: list.length },
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Method Reference

const methodReference = defineTool({
  nameKh: "ឯកសារយោង HTTP Method",
  desc: [
    "Reference table of HTTP methods (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, TRACE, CONNECT, QUERY and WebDAV): safe, idempotent, cacheable and body semantics, with the defining RFC.",
    "តារាងយោង HTTP method (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, TRACE, CONNECT, QUERY និង WebDAV)៖ safe, idempotent, cacheable និងអត្ថន័យ body ជាមួយ RFC កំណត់។",
  ],
  use: [
    "Decide which method fits an operation and whether a client or proxy may retry or cache it.",
    "សម្រេចថា method មួយណាសមស្របនឹងប្រតិបត្តិការ ហើយថា client ឬ proxy អាចព្យាយាមម្តងទៀត ឬ cache វាដែរឬទេ។",
  ],
  kind: "reference",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: ["A method name (PATCH) or empty for the full table.", "ឈ្មោះ method (PATCH) ឬទទេសម្រាប់តារាងពេញ។"],
    },
    selectOpt("format", ["table", "json", "markdown"], "table", ["Output layout for the full table.", "ទម្រង់លទ្ធផលសម្រាប់តារាងពេញ។"]),
  ],
  samples: [{ input: "" }, { input: "patch", options: { format: "table" } }],
  related: ["http-status-code-lookup", "http-header-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const q = text.trim().toUpperCase();
    if (q) {
      const m = METHOD_BY_NAME.get(q);
      if (!m)
        fail(
          "UNKNOWN_METHOD",
          [
            "Unknown method {m}. Methods are case-sensitive tokens; custom methods are allowed but have no registered semantics.",
            "មិនស្គាល់ method {m}។ Method ជា token ប្រកាន់អក្សរធំតូច method ផ្ទាល់ខ្លួនអាចប្រើបាន ប៉ុន្តែគ្មានអត្ថន័យចុះបញ្ជី។",
          ],
          { m: q.slice(0, 30) },
        );
      return out(
        [
          `${m.method}  (${m.source === "core" ? "core HTTP" : m.source === "draft" ? "IETF draft" : "extension"})`,
          m.desc,
          `Use:          ${m.use}`,
          `Safe:         ${m.safe ? "yes (read-only semantics)" : "no"}`,
          `Idempotent:   ${m.idempotent ? "yes (repeating has the same effect)" : "no (retry needs an Idempotency-Key)"}`,
          `Cacheable:    ${m.cacheable}`,
          `Request body: ${m.requestBody}`,
          `Response body: ${m.responseBody}`,
          `Defined in:   ${m.rfc} (${m.link})`,
        ].join("\n") + "\n",
        "method.txt",
        "text/plain",
        { found: 1 },
      );
    }
    const fmt = o.choice("format", ["table", "json", "markdown"] as const, "table");
    if (fmt === "json")
      return out(JSON.stringify(METHODS_TABLE, null, 2) + "\n", "methods.json", "application/json", { found: METHODS_TABLE.length });
    const labels: Record<string, string> = {
      yes: "បាទ/ចាស",
      no: "ទេ",
      rare: "កម្រ",
      none: "គ្មាន",
      allowed: "អនុញ្ញាត",
      expected: "រំពឹងថាមាន",
      "no-semantics": "គ្មានន័យកំណត់",
    };
    const label = (key: string) => (fmt === "table" ? pick([key, labels[key] ?? key]) : key);
    const yn = (b: boolean) => label(b ? "yes" : "no");
    const rows = METHODS_TABLE.map((m) => [
      m.method,
      yn(m.safe),
      yn(m.idempotent),
      label(m.cacheable),
      label(m.requestBody),
      m.rfc.replace(/ section.*/, ""),
    ]);
    if (fmt === "markdown")
      return out(
        `| Method | Safe | Idempotent | Cacheable | Request body | Defined in |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`,
        "methods.md",
        "text/markdown",
        { found: rows.length },
      );
    return out(
      table(["Method", "Safe", "Idempotent", "Cacheable", "Request body", "Defined in"], rows) + "\n",
      "methods.txt",
      "text/plain",
      { found: rows.length },
    );
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Cookies

type CookieKind = "auto" | "set-cookie" | "cookie";

function cookieLines(text: string, kind: CookieKind): { setCookies: string[]; cookie: string | null } {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const sets: string[] = [];
  let cookie: string | null = null;
  for (const l of lines) {
    const sc = /^set-cookie\s*:\s*(.*)$/i.exec(l);
    const ck = /^cookie\s*:\s*(.*)$/i.exec(l);
    if (sc) sets.push(sc[1]);
    else if (ck) cookie = (cookie ? cookie + "; " : "") + ck[1];
    else if (kind === "set-cookie") sets.push(l);
    else if (kind === "cookie") cookie = (cookie ? cookie + "; " : "") + l;
    else if (
      /;\s*(path|domain|expires|max-age|secure|httponly|samesite|partitioned|priority)\b/i.test(l) ||
      (lines.length > 1 && /^[^=;]+=[^;]*$/.test(l) === false)
    )
      sets.push(l);
    else if (/;/.test(l)) cookie = (cookie ? cookie + "; " : "") + l;
    else sets.push(l);
  }
  return { setCookies: sets, cookie };
}

const MAX_COOKIES = 200;

const cookieKindOpt = selectOpt("kind", ["auto", "set-cookie", "cookie"], "auto", [
  "Treat the lines as Set-Cookie headers, a Cookie header, or detect it.",
  "ចាត់ទុកបន្ទាត់ជា header Set-Cookie, Cookie ឬរកឃើញដោយស្វ័យប្រវត្តិ។",
]);

const cookieParser = defineTool({
  nameKh: "ឧបករណ៍វិភាគ HTTP Cookie",
  desc: [
    "Parses Set-Cookie headers and Cookie request headers into name, value (with percent-decoding), domain, path, expiry, Secure, HttpOnly, SameSite and Partitioned.",
    "វិភាគ header Set-Cookie និង Cookie ជាឈ្មោះ តម្លៃ (ឌិកូដ percent) domain path ការផុតកំណត់ Secure HttpOnly SameSite និង Partitioned។",
  ],
  use: [
    "Understand what a server is setting (or a browser sending) and how long, where and to whom each cookie applies.",
    "យល់ពីអ្វីដែលម៉ាស៊ីនមេកំពុងកំណត់ (ឬកម្មវិធីរុករកកំពុងផ្ញើ) និងរយៈពេល កន្លែង និងអ្នកដែលខូគីនីមួយៗអនុវត្តចំពោះ។",
  ],
  kind: "parser",
  options: [
    {
      ...inputOpt,
      desc: [
        "Set-Cookie lines or a Cookie header (with or without the header name).",
        "បន្ទាត់ Set-Cookie ឬ header Cookie (មានឬគ្មានឈ្មោះ header)។",
      ],
    },
    cookieKindOpt,
    redactOpt(false),
  ],
  samples: [
    {
      input:
        "Set-Cookie: sid=abc123; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600\nSet-Cookie: theme=dark%20mode; Domain=example.com; Expires=Wed, 21 Oct 2037 07:28:00 GMT",
    },
    { input: "Cookie: a=1; b=hello%20world; c=3", options: { redact: true } },
  ],
  sensitive: true,
  related: ["http-cookie-validator", "http-set-cookie-generator", "http-cookie-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const { setCookies, cookie } = cookieLines(text, o.choice("kind", ["auto", "set-cookie", "cookie"] as const, "auto"));
    if (setCookies.length + (cookie ? 1 : 0) === 0) fail("NO_COOKIES", ERR.empty);
    if (setCookies.length > MAX_COOKIES) fail("TOO_MANY", ["At most {n} cookies.", "ខូគីអតិបរមា {n}។"], { n: MAX_COOKIES });
    const redact = o.bool("redact", false);
    const dec = (v: string) => {
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    };
    const parts: string[] = [];
    const issues: Issue[] = [];
    setCookies.forEach((raw, i) => {
      const c = parseSetCookie(raw);
      const v = redact ? "<redacted>" : c.value;
      const rows: string[][] = [
        [pick(["Name", "ឈ្មោះ"]), c.name || "(empty)"],
        [pick(["Value", "តម្លៃ"]), v + (!redact && dec(c.value) !== c.value ? `   (decoded: ${dec(c.value)})` : "")],
      ];
      rows.push(["Domain", c.domain ? `${c.domain} (and its subdomains)` : "(host-only: the exact host that set it)"]);
      rows.push(["Path", c.path ?? "(default: directory of the request path)"]);
      const life =
        c.maxAge != null
          ? `Max-Age=${c.maxAge} s${c.maxAge <= 0 ? " (deleted)" : ""}`
          : c.expiresMs != null
            ? `Expires ${new Date(c.expiresMs).toISOString()}`
            : "session cookie (until the browser closes)";
      rows.push(["Lifetime", life]);
      rows.push(
        ["Secure", c.secure ? pick(["yes", "មាន"]) : pick(["no", "គ្មាន"])],
        ["HttpOnly", c.httpOnly ? pick(["yes (hidden from JavaScript)", "មាន (លាក់ពី JavaScript)"]) : pick(["no", "គ្មាន"])],
        ["SameSite", c.sameSite ?? "(not set: browsers use Lax)"],
        ["Partitioned", c.partitioned ? pick(["yes (CHIPS)", "មាន (CHIPS)"]) : pick(["no", "គ្មាន"])],
      );
      if (c.priority) rows.push(["Priority", c.priority]);
      if (c.unknown.length) rows.push(["Unknown", c.unknown.join("; ")]);
      parts.push(section(`Set-Cookie #${i + 1}`, table(["Field", "Value"], rows)));
      issues.push(...validateSetCookie(c));
    });
    if (cookie) {
      const r = parseCookieHeader(cookie);
      parts.push(
        section(
          `Cookie header (${r.pairs.length} cookie(s))`,
          table(
            ["Name", "Value", "Decoded"],
            r.pairs.map((p) => [p.name, redact ? "<redacted>" : p.value, redact ? "" : dec(p.value) !== p.value ? dec(p.value) : ""]),
          ),
        ),
      );
      issues.push(...r.issues);
    }
    parts.push(section("Findings", fmtIssues(issues, true) || "No problems found."));
    return out(
      parts.join("\n"),
      "cookies.txt",
      "text/plain",
      metaOf(issues, { cookies: setCookies.length + (cookie ? parseCookieHeader(cookie).pairs.length : 0) }),
    );
  }),
}) as ApiTool;

const cookieValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ HTTP Cookie",
  desc: [
    "Validates cookies against RFC 6265bis: name and value characters, the 4096-byte limit, __Host-/__Secure- prefix rules, SameSite=None requires Secure, Partitioned, Max-Age/Expires caps and Domain/Path syntax.",
    "ផ្ទៀងផ្ទាត់ខូគីតាម RFC 6265bis៖ តួអក្សរឈ្មោះ និងតម្លៃ ដែនកំណត់ 4096 បៃ ច្បាប់ prefix __Host-/__Secure- SameSite=None ត្រូវការ Secure Partitioned ដែនកំណត់ Max-Age/Expires និងវាក្យសម្ព័ន្ធ Domain/Path។",
  ],
  use: [
    "Find out why a browser silently drops a cookie (Chrome and Firefox do not report it in the console in every case).",
    "រកមូលហេតុដែលកម្មវិធីរុករកទម្លាក់ខូគីដោយស្ងៀមស្ងាត់ (Chrome និង Firefox មិនរាយការណ៍ក្នុង console គ្រប់ករណីទេ)។",
  ],
  kind: "validator",
  options: [
    { ...inputOpt, desc: ["Set-Cookie lines or a Cookie header.", "បន្ទាត់ Set-Cookie ឬ header Cookie។"] },
    cookieKindOpt,
    selectOpt("context", ["first-party", "third-party"], "first-party", [
      "Where the cookie is used: third-party (iframe, cross-site fetch) needs SameSite=None; Secure.",
      "កន្លែងប្រើខូគី៖ third-party (iframe, fetch ឆ្លងគេហទំព័រ) ត្រូវការ SameSite=None; Secure។",
    ]),
    boolOpt("https", true, [
      "The site is served over HTTPS (browsers reject Secure cookies set over plain HTTP, except localhost).",
      "គេហទំព័រផ្តល់តាម HTTPS (កម្មវិធីរុករកបដិសេធខូគី Secure ដែលកំណត់តាម HTTP ធម្មតា លើកលែង localhost)។",
    ]),
    boolOpt("strict", false),
  ],
  samples: [
    { input: "Set-Cookie: __Host-sid=abc; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600" },
    {
      input: "Set-Cookie: __Host-id=1; Domain=example.com; Path=/app\nSet-Cookie: track=1; SameSite=None\nSet-Cookie: bad name=1",
      options: { context: "third-party", https: false, strict: true },
    },
  ],
  sensitive: true,
  related: ["http-cookie-parser", "http-set-cookie-generator", "http-header-validator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  limits: [
    "The Public Suffix List is not checked, so Domain=co.uk style mistakes are only flagged when the domain has no dot. Browser-specific extras (Chrome's 400-day cap, Safari ITP) are described, not simulated.",
    "មិនបានពិនិត្យ Public Suffix List ទេ ដូច្នេះកំហុសបែប Domain=co.uk ត្រូវបានចង្អុលតែពេល domain គ្មានចំណុច។ ច្បាប់ពិសេសរបស់កម្មវិធីរុករក (ដែនកំណត់ 400 ថ្ងៃរបស់ Chrome, Safari ITP) ត្រូវបានពិពណ៌នា មិនត្រូវបានក្លែងធ្វើទេ។",
  ],
  run: fromText((text, o) => {
    const { setCookies, cookie } = cookieLines(text, o.choice("kind", ["auto", "set-cookie", "cookie"] as const, "auto"));
    if (setCookies.length + (cookie ? 1 : 0) === 0) fail("NO_COOKIES", ERR.empty);
    if (setCookies.length > MAX_COOKIES) fail("TOO_MANY", ["At most {n} cookies.", "ខូគីអតិបរមា {n}។"], { n: MAX_COOKIES });
    const third = o.choice("context", ["first-party", "third-party"] as const, "first-party") === "third-party";
    const https = o.bool("https", true);
    let issues: Issue[] = [];
    const parts: string[] = [];
    for (const raw of setCookies) {
      const c = parseSetCookie(raw);
      const local: Issue[] = validateSetCookie(c);
      if (third && c.sameSite?.toLowerCase() !== "none")
        local.push({
          level: "error",
          code: "THIRD_PARTY",
          message: "Used in a third-party context but SameSite is not None: browsers will not send it cross-site.",
        });
      if (!https && c.secure)
        local.push({
          level: "error",
          code: "SECURE_OVER_HTTP",
          message: "Secure cookies set over plain HTTP are rejected by browsers (except on localhost).",
        });
      if (third && c.sameSite?.toLowerCase() === "none" && !c.partitioned)
        local.push({
          level: "info",
          code: "CHIPS",
          message: "Third-party cookies are being phased out in several browsers; consider Partitioned (CHIPS) for embedded widgets.",
        });
      const mine = local.map((i) => ({ ...i, message: `${c.name || "(unnamed)"}: ${i.message}` }));
      issues = issues.concat(mine);
      parts.push(
        `${c.name || "(unnamed)"}: ${local.some((i) => i.level === "error") ? "REJECTED or broken" : local.some((i) => i.level === "warn") ? "accepted with warnings" : "OK"}`,
      );
    }
    if (cookie) {
      const r = parseCookieHeader(cookie);
      issues = issues.concat(r.issues);
      parts.push(`Cookie header: ${r.pairs.length} cookie(s), ${r.issues.length} note(s)`);
    }
    if (o.bool("strict", false)) issues = issues.map((i) => (i.level === "warn" ? { ...i, level: "error" as const } : i));
    return out(
      `${verdict(issues)}\n\n${parts.join("\n")}\n\n${section("Findings", fmtIssues(issues) || "No problems found.")}`,
      "cookie-validation.txt",
      "text/plain",
      metaOf(issues),
    );
  }),
}) as ApiTool;

const cookieGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Cookie",
  desc: [
    "Builds a Cookie request header from name=value lines (optionally percent-encoded) and the matching cURL -b flag, document.cookie statements and a Python / Node snippet.",
    "បង្កើត header Cookie សម្រាប់សំណើ ពីបន្ទាត់ name=value (អាចអ៊ិនកូដ percent) និងជម្រើស cURL -b ដែលត្រូវគ្នា ពាក្យបញ្ជា document.cookie និងកូដ Python / Node។",
  ],
  use: [
    "Reproduce a browser session in curl or a test script, or set client-side cookies from the console safely.",
    "ផលិតឡើងវិញនូវ session កម្មវិធីរុករកក្នុង curl ឬស្គ្រីបសាកល្បង ឬកំណត់ខូគីខាង client ពី console ដោយសុវត្ថិភាព។",
  ],
  kind: "builder",
  options: [
    { ...inputOpt, desc: ["One cookie per line as name=value.", "មួយខូគីក្នុងមួយបន្ទាត់ជា name=value។"] },
    boolOpt("encode", true, [
      "Percent-encode values (recommended for spaces, commas, semicolons and non-ASCII).",
      "អ៊ិនកូដ percent តម្លៃ (ណែនាំសម្រាប់ចន្លោះ ក្បៀស semicolon និងអក្សរមិនមែន ASCII)។",
    ]),
    redactOpt(false),
  ],
  samples: [{ input: "session=abc123\nlang=en" }, { input: "note=hello world; ok\nname=Zoë", options: { encode: true, redact: true } }],
  sensitive: true,
  related: ["http-set-cookie-generator", "http-cookie-parser"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const pairs = text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const i = l.indexOf("=");
        if (i < 1) fail("PAIR", ['Line "{l}" must be name=value.', 'បន្ទាត់ "{l}" ត្រូវតែជា name=value។'], { l: l.slice(0, 40) });
        const name = l.slice(0, i).trim();
        if (!isToken(name))
          fail("NAME", ['Cookie name "{n}" contains characters that are not allowed.', 'ឈ្មោះខូគី "{n}" មានតួអក្សរដែលមិនអនុញ្ញាត។'], {
            n: name.slice(0, 40),
          });
        return { name, value: l.slice(i + 1).trim() };
      });
    if (pairs.length > MAX_COOKIES) fail("TOO_MANY", ["At most {n} cookies.", "ខូគីអតិបរមា {n}។"], { n: MAX_COOKIES });
    const enc = o.bool("encode", true);
    const redact = o.bool("redact", false);
    const shown = pairs.map((p) => ({ name: p.name, value: redact ? "<redacted>" : p.value }));
    const header = buildCookieHeader(shown, enc && !redact);
    const bad = fieldValueProblem(header);
    if (bad) fail("UNSAFE_VALUE", ["The cookie header {bad}; enable encoding.", "header ខូគី {bad}; សូមបើកការអ៊ិនកូដ។"], { bad });
    const issues: Issue[] = [];
    if (!enc && /[;,\s"\\]/.test(pairs.map((p) => p.value).join("")))
      issues.push({
        level: "warn",
        code: "VALUE_CHARS",
        message: "A value contains whitespace, a comma, a semicolon, a quote or a backslash: enable percent-encoding.",
      });
    if (header.length > 8192)
      issues.push({
        level: "warn",
        code: "LARGE",
        message: `The Cookie header is ${header.length} bytes; servers often reject more than 8 KB.`,
      });
    const js = (s: string) => JSON.stringify(s);
    const body = [
      `Cookie: ${header}`,
      "",
      "cURL:",
      `curl -H ${shq(`Cookie: ${header}`)} https://example.com/`,
      "",
      "document.cookie (one statement per cookie; HttpOnly cookies cannot be set from JavaScript):",
      ...shown.map((p) => `document.cookie = ${js(`${p.name}=${enc && !redact ? pct(p.value) : p.value}; path=/; SameSite=Lax`)};`),
      "",
      "Python requests:",
      `requests.get("https://example.com/", cookies={${shown.map((p) => `${js(p.name)}: ${js(p.value)}`).join(", ")}})`,
      "",
      "Node fetch (the Cookie header can be set outside browsers):",
      `await fetch("https://example.com/", { headers: { Cookie: ${js(header)} } });`,
      "",
      "Browsers forbid setting the Cookie header in fetch/XHR: they send stored cookies themselves.",
      "",
      section("Checks", fmtIssues(issues) || "No problems found."),
    ].join("\n");
    return out(body, "cookie.txt", "text/plain", { cookies: pairs.length });
  }),
}) as ApiTool;

const SNIPPET_LANGS = ["header", "express", "spring", "flask", "php", "go", "aspnet"] as const;

const setCookieGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Set-Cookie",
  desc: [
    "Builds a Set-Cookie header with every attribute (Domain, Path, Max-Age, Expires, Secure, HttpOnly, SameSite, Partitioned, Priority, __Host-/__Secure- prefix), fixes dependent attributes automatically and writes Express, Spring, Flask, PHP, Go and ASP.NET code.",
    "បង្កើត header Set-Cookie ជាមួយគ្រប់ attribute (Domain, Path, Max-Age, Expires, Secure, HttpOnly, SameSite, Partitioned, Priority, prefix __Host-/__Secure-) កែ attribute ពាក់ព័ន្ធដោយស្វ័យប្រវត្តិ និងសរសេរកូដ Express, Spring, Flask, PHP, Go និង ASP.NET។",
  ],
  use: [
    "Create a session or preference cookie that browsers will accept, with safe defaults, in the language of your server.",
    "បង្កើតខូគី session ឬចំណូលចិត្តដែលកម្មវិធីរុករកទទួលយក ជាមួយតម្លៃលំនាំដើមសុវត្ថិភាព ជាភាសានៃម៉ាស៊ីនមេរបស់អ្នក។",
  ],
  kind: "builder",
  options: [
    textOpt("name", "sid", ["Cookie name (an RFC 9110 token).", "ឈ្មោះខូគី (token តាម RFC 9110)។"]),
    {
      name: "value",
      type: "text",
      default: "abc123",
      desc: ["Cookie value (percent-encoded below when encoding is on).", "តម្លៃខូគី (អ៊ិនកូដ percent ខាងក្រោមពេលបើកការអ៊ិនកូដ)។"],
    },
    selectOpt("prefix", ["", "__Host-", "__Secure-"], "__Host-", [
      "Name prefix that makes browsers enforce Secure (and for __Host-: no Domain, Path=/).",
      "prefix ដែលធ្វើឱ្យកម្មវិធីរុករកបង្ខំ Secure (និង __Host-: គ្មាន Domain, Path=/)។",
    ]),
    textOpt("domain", "", ["Domain attribute (empty = host-only, recommended).", "attribute Domain (ទទេ = host-only ណែនាំ)។"]),
    textOpt("path", "/", ["Path attribute.", "attribute Path។"]),
    numOpt("maxAge", 3600, -1, 34560000, [
      "Max-Age in seconds (-1 = session cookie, 0 = delete).",
      "Max-Age វិនាទី (-1 = ខូគី session, 0 = លុប)។",
    ]),
    textOpt("expires", "", [
      "Optional Expires (HTTP date, ISO date or epoch seconds).",
      "Expires តាមជម្រើស (កាលបរិច្ឆេទ HTTP, ISO ឬ epoch វិនាទី)។",
    ]),
    boolOpt("secure", true, ["Secure attribute.", "attribute Secure។"]),
    boolOpt("httpOnly", true, ["HttpOnly attribute.", "attribute HttpOnly។"]),
    selectOpt("sameSite", ["Lax", "Strict", "None", ""], "Lax", [
      "SameSite attribute (empty = omit).",
      "attribute SameSite (ទទេ = មិនដាក់)។",
    ]),
    boolOpt("partitioned", false, ["Partitioned (CHIPS) for third-party cookies.", "Partitioned (CHIPS) សម្រាប់ខូគី third-party។"]),
    selectOpt("priority", ["", "Low", "Medium", "High"], "", ["Chromium Priority attribute.", "attribute Priority របស់ Chromium។"]),
    boolOpt("encodeValue", true, ["Percent-encode the value.", "អ៊ិនកូដ percent តម្លៃ។"]),
    selectOpt("language", SNIPPET_LANGS, "header", ["Also write code for this server stack.", "សរសេរកូដសម្រាប់ stack ម៉ាស៊ីនមេនេះផងដែរ។"]),
  ],
  samples: [
    { options: { name: "sid", value: "abc123", prefix: "__Host-" } },
    {
      options: {
        name: "consent",
        value: "yes; analytics",
        prefix: "",
        domain: "example.com",
        path: "/",
        maxAge: 31536000,
        sameSite: "None",
        partitioned: true,
        httpOnly: false,
        language: "express",
      },
    },
  ],
  sensitive: true,
  related: ["http-cookie-validator", "http-cookie-parser", "http-cookie-generator"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const name = (o.str("name", "", false, null, 256) ?? "").trim();
    if (!name || !isToken(name))
      fail("COOKIE_NAME", [
        "The cookie name must be a non-empty HTTP token (no spaces, semicolons or quotes).",
        "ឈ្មោះខូគីត្រូវតែជា HTTP token មិនទទេ (គ្មានចន្លោះ semicolon ឬសញ្ញាសម្រង់)។",
      ]);
    const maxAge = o.int("maxAge", 3600, -1, 34560000);
    const exp = (o.str("expires", "", false, null, 100) ?? "").trim();
    let expires: number | null = null;
    if (exp) {
      expires = parseFlexibleDate(exp);
      if (expires === null) fail("EXPIRES", ["Expires is not a valid date.", "Expires មិនមែនជាកាលបរិច្ឆេទត្រឹមត្រូវទេ។"]);
    }
    const spec: SetCookieSpec = {
      name,
      value: o.str("value", "", false, null, 4096) ?? "",
      prefix: o.choice("prefix", ["", "__Host-", "__Secure-"] as const, "__Host-"),
      domain: (o.str("domain", "", false, null, 255) ?? "").trim() || undefined,
      path: (o.str("path", "/", false, null, 1024) ?? "").trim() || undefined,
      maxAge: maxAge < 0 ? null : maxAge,
      expires,
      secure: o.bool("secure", true),
      httpOnly: o.bool("httpOnly", true),
      sameSite: o.choice("sameSite", ["Lax", "Strict", "None", ""] as const, "Lax"),
      partitioned: o.bool("partitioned", false),
      priority: o.choice("priority", ["", "Low", "Medium", "High"] as const, ""),
      encodeValue: o.bool("encodeValue", true),
    };
    const built = buildSetCookie(spec);
    if (built.issues.some((i) => i.level === "error"))
      fail("UNSAFE", ["{m}", "{m}"], { m: built.issues.find((i) => i.level === "error")!.message });
    const issues = [...built.issues, ...validateSetCookie(parseSetCookie(built.header))];
    const s = built.spec;
    const full = `${s.prefix ?? ""}${name.replace(/^__(host|secure)-/i, (m) => (s.prefix ? "" : m))}`;
    const val = s.encodeValue === false ? s.value : pct(s.value);
    const lang = o.choice("language", SNIPPET_LANGS, "header");
    const q = (x: string) => JSON.stringify(x);
    const py = (x: string) => `'${x.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
    const sec = s.maxAge ?? null;
    let code = "";
    if (lang === "express")
      code = `res.cookie(${q(full)}, ${q(s.value)}, {\n${[s.domain && `  domain: ${q(s.domain)}`, s.path && `  path: ${q(s.path)}`, sec !== null && `  maxAge: ${sec * 1000}, // milliseconds`, s.expires != null && `  expires: new Date(${s.expires}),`, `  secure: ${!!s.secure}`, `  httpOnly: ${!!s.httpOnly}`, s.sameSite && `  sameSite: ${q(s.sameSite.toLowerCase())}`, s.partitioned && "  partitioned: true"].filter(Boolean).join(",\n")}\n});`;
    else if (lang === "spring")
      code = `ResponseCookie cookie = ResponseCookie.from(${q(full)}, ${q(s.value)})\n${[s.domain && `    .domain(${q(s.domain)})`, s.path && `    .path(${q(s.path)})`, sec !== null && `    .maxAge(java.time.Duration.ofSeconds(${sec}))`, `    .secure(${!!s.secure})`, `    .httpOnly(${!!s.httpOnly})`, s.sameSite && `    .sameSite(${q(s.sameSite)})`, s.partitioned && "    .partitioned(true) // Spring Framework 6.2+"].filter(Boolean).join("\n")}\n    .build();\nresponse.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());`;
    else if (lang === "flask")
      code = `resp.set_cookie(\n${[`    ${py(full)}`, `    ${py(s.value)}`, sec !== null && `    max_age=${sec}`, s.path && `    path=${py(s.path)}`, s.domain && `    domain=${py(s.domain)}`, `    secure=${s.secure ? "True" : "False"}`, `    httponly=${s.httpOnly ? "True" : "False"}`, s.sameSite && `    samesite=${py(s.sameSite)}`, s.partitioned && "    partitioned=True  # Werkzeug 3.1+"].filter(Boolean).join(",\n")},\n)`;
    else if (lang === "php")
      code = `setcookie(${py(full)}, ${py(s.value)}, [\n${[sec !== null && `    'expires' => time() + ${sec}`, s.path && `    'path' => ${py(s.path)}`, s.domain && `    'domain' => ${py(s.domain)}`, `    'secure' => ${s.secure ? "true" : "false"}`, `    'httponly' => ${s.httpOnly ? "true" : "false"}`, s.sameSite && `    'samesite' => ${py(s.sameSite)}`].filter(Boolean).join(",\n")},\n]); // PHP 7.3+; PHP urlencodes the value itself${s.partitioned ? "\n// Partitioned is not supported by setcookie(): add it with header('Set-Cookie: ...') instead." : ""}`;
    else if (lang === "go")
      code = `http.SetCookie(w, &http.Cookie{\n${[`    Name: ${q(full)}`, `    Value: ${q(s.value)}`, s.path && `    Path: ${q(s.path)}`, s.domain && `    Domain: ${q(s.domain)}`, sec !== null && `    MaxAge: ${sec}`, `    Secure: ${!!s.secure}`, `    HttpOnly: ${!!s.httpOnly}`, s.sameSite && `    SameSite: http.SameSite${s.sameSite}Mode`, s.partitioned && "    Partitioned: true, // Go 1.23+"].filter(Boolean).join(",\n")},\n})`;
    else if (lang === "aspnet")
      code = `Response.Cookies.Append(${q(full)}, ${q(s.value)}, new CookieOptions\n{\n${[s.domain && `    Domain = ${q(s.domain)}`, s.path && `    Path = ${q(s.path)}`, sec !== null && `    MaxAge = TimeSpan.FromSeconds(${sec})`, `    Secure = ${s.secure ? "true" : "false"}`, `    HttpOnly = ${s.httpOnly ? "true" : "false"}`, s.sameSite && `    SameSite = SameSiteMode.${s.sameSite}`].filter(Boolean).join(",\n")}\n});`;
    const body = [
      `Set-Cookie: ${built.header}`,
      "",
      `Size: ${new TextEncoder().encode(`${full}=${val}`).length} bytes of the 4096 allowed`,
      "",
      code ? `${lang}:\n${code}\n` : "",
      section("Checks", fmtIssues(issues) || "No problems found."),
      `Check it: curl -i https://example.com/ | grep -i set-cookie`,
    ].join("\n");
    return out(body + "\n", "set-cookie.txt", "text/plain", metaOf(issues));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ ETag Generator

function readBytes(text: string, fmt: string): Uint8Array {
  if (fmt === "hex") return fromHex(text) ?? fail("BAD_HEX", ["The hex input is not valid.", "ទិន្នន័យ hex មិនត្រឹមត្រូវ។"]);
  if (fmt === "base64") return fromBase64(text) ?? fail("BAD_BASE64", ["The Base64 input is not valid.", "ទិន្នន័យ Base64 មិនត្រឹមត្រូវ។"]);
  return utf8(text);
}

const etagGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP ETag",
  desc: [
    "Generates strong or weak ETags from content with SHA-256, SHA-1, SHA-512, MD5 or FNV-1a, in hash, size-hash (nginx / Apache style) or Base64 form, and compares them with other ETags using strong and weak comparison.",
    "បង្កើត ETag ខ្លាំង ឬខ្សោយពីខ្លឹមសារដោយ SHA-256, SHA-1, SHA-512, MD5 ឬ FNV-1a ជាទម្រង់ hash, size-hash (បែប nginx / Apache) ឬ Base64 ហើយប្រៀបធៀបជាមួយ ETag ផ្សេងដោយការប្រៀបធៀបខ្លាំង និងខ្សោយ។",
  ],
  use: [
    "Produce validators for conditional GETs (If-None-Match) and optimistic locking (If-Match) and check how two ETags compare.",
    "បង្កើត validator សម្រាប់ GET មានលក្ខខណ្ឌ (If-None-Match) និង optimistic locking (If-Match) ហើយពិនិត្យថា ETag ពីរប្រៀបធៀបគ្នាយ៉ាងណា។",
  ],
  kind: "generator",
  options: [
    { ...inputOpt, desc: ["The content to fingerprint (text, hex or Base64).", "ខ្លឹមសារត្រូវធ្វើស្នាមម្រាមដៃ (អត្ថបទ hex ឬ Base64)។"] },
    selectOpt("inputFormat", ["text", "hex", "base64"], "text", ["How to read the content.", "របៀបអានខ្លឹមសារ។"]),
    selectOpt("algorithm", ["sha256", "sha1", "sha512", "md5", "fnv1a32", "fnv1a64"], "sha256", [
      "Hash algorithm (FNV-1a is fast but not collision resistant).",
      "ក្បួន hash (FNV-1a លឿនប៉ុន្តែមិនទប់ទល់ការប៉ះទង្គិច)។",
    ]),
    boolOpt("weak", false, ["Weak ETag (W/): semantically equal, not byte-identical.", "ETag ខ្សោយ (W/)៖ ស្មើគ្នាតាមអត្ថន័យ មិនមែនបៃដូចគ្នា។"]),
    numOpt("length", 32, 8, 128, ["Hex characters of the digest to keep (8 to 128).", "ចំនួនខ្ទង់ hex នៃ digest ដែលរក្សា (8 ដល់ 128)។"]),
    selectOpt("style", ["hash", "size-hash", "base64"], "hash", ["ETag layout.", "ទម្រង់ ETag។"]),
    textOpt("compareWith", "", ["Optional ETag(s) to compare with (comma separated).", "ETag ដែលត្រូវប្រៀបធៀបតាមជម្រើស (បំបែកដោយក្បៀស)។"]),
  ],
  samples: [
    { input: "hello world" },
    {
      input: "68656c6c6f20776f726c64",
      options: { inputFormat: "hex", weak: true, algorithm: "fnv1a64", style: "size-hash", compareWith: 'W/"b-9c5bc3d6a8e1c0b5", "other"' },
    },
  ],
  related: ["http-conditional-request-builder", "http-cache-control-generator", "http-range-request-builder"],
  ui: { outputLanguage: "text" },
  limits: [
    "An ETag is only valid for the exact bytes (and content coding) it was computed from; hashing the response of a dynamic page needs the final rendered bytes.",
    "ETag ត្រឹមត្រូវសម្រាប់តែបៃ (និង content coding) ដែលវាត្រូវបានគណនាពីប៉ុណ្ណោះ ការ hash ទំព័រថាមវន្តត្រូវការបៃដែលបានបង្ហាញចុងក្រោយ។",
  ],
  run: fromText(async (text, o) => {
    const bytes = readBytes(text, o.choice("inputFormat", ["text", "hex", "base64"] as const, "text"));
    const algo = o.choice("algorithm", ["sha256", "sha1", "sha512", "md5", "fnv1a32", "fnv1a64"] as const, "sha256") as EtagAlgo;
    const weak = o.bool("weak", false);
    const g = await generateEtag(bytes, {
      algo,
      weak,
      length: o.int("length", 32, 8, 128),
      style: o.choice("style", ["hash", "size-hash", "base64"] as const, "hash"),
    });
    const cur = parseEtag(g.etag);
    const lines = [
      `ETag: ${g.etag}`,
      "",
      `Algorithm: ${algo}  (digest ${g.digestHex.length * 4} bits, ${bytes.length} input bytes)`,
      `Full digest (hex): ${g.digestHex}`,
      "",
      "Server response headers:",
      `ETag: ${g.etag}`,
      "Cache-Control: no-cache",
      "",
      "Client revalidation:",
      `If-None-Match: ${g.etag}`,
      `curl -H ${shq(`If-None-Match: ${g.etag}`)} -i https://example.com/resource  # expect 304 Not Modified`,
      `If-Match: ${g.etag}   # for PUT/DELETE: 412 if the resource changed`,
    ];
    const cmp = splitList(o.str("compareWith", "", false, null, 4000) ?? "");
    if (cmp.length) {
      lines.push(
        "",
        section(
          "Comparison",
          table(
            ["Other ETag", "Strong (If-Match, If-Range)", "Weak (If-None-Match)"],
            cmp.map((c) => {
              const p = parseEtag(c);
              return [
                c,
                p.valid ? (strongMatch(cur, p) ? "match" : "no match") : "invalid ETag",
                p.valid ? (weakMatch(cur, p) ? "match" : "no match") : "invalid ETag",
              ];
            }),
          ),
        ),
      );
    }
    if (weak) lines.push("", "A weak ETag never matches under strong comparison, so it cannot be used with If-Match or If-Range.");
    return out(lines.join("\n") + "\n", "etag.txt", "text/plain", { bytes: bytes.length });
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Conditional Request Builder

const dateInput = (label: string, raw: string): string => {
  if (!raw) return "";
  const ms = parseFlexibleDate(raw);
  if (ms === null)
    fail(
      "BAD_DATE",
      [
        "{label} is not a valid date (use an HTTP date, ISO date or epoch seconds).",
        "{label} មិនមែនជាកាលបរិច្ឆេទត្រឹមត្រូវទេ (ប្រើកាលបរិច្ឆេទ HTTP, ISO ឬ epoch វិនាទី)។",
      ],
      { label },
    );
  return formatHttpDate(ms);
};

const conditionalBuilder = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Conditional Request",
  desc: [
    "Builds If-Match, If-None-Match, If-Modified-Since, If-Unmodified-Since and If-Range requests and evaluates them against a simulated server state in the exact RFC 9110 13.2.2 precedence order, showing the resulting status.",
    "បង្កើតសំណើ If-Match, If-None-Match, If-Modified-Since, If-Unmodified-Since និង If-Range ហើយវាយតម្លៃទៅនឹងស្ថានភាពម៉ាស៊ីនមេក្លែងធ្វើតាមលំដាប់អាទិភាព RFC 9110 13.2.2 ពិតប្រាកដ ដោយបង្ហាញស្ថានភាពលទ្ធផល។",
  ],
  use: [
    "Understand why you get 304, 412 or 200 and design cache revalidation, resumable downloads and lost-update protection.",
    "យល់ពីមូលហេតុដែលបាន 304, 412 ឬ 200 និងរចនាការផ្ទៀងផ្ទាត់ cache ការទាញយកដែលបន្តបាន និងការការពារការកែដែលបាត់បង់។",
  ],
  kind: "builder",
  options: [
    textOpt("url", "https://api.example.com/items/7", ["Resource URL.", "URL នៃធនធាន។"]),
    selectOpt("method", ["GET", "HEAD", "PUT", "PATCH", "DELETE", "POST"], "GET", [
      "Request method (conditions behave differently for GET/HEAD).",
      "វិធីសាស្ត្រសំណើ (លក្ខខណ្ឌដំណើរការខុសគ្នាសម្រាប់ GET/HEAD)។",
    ]),
    textOpt("ifMatch", "", ["If-Match value (ETag list or *).", "តម្លៃ If-Match (បញ្ជី ETag ឬ *)។"]),
    textOpt("ifNoneMatch", '"v1"', ["If-None-Match value (ETag list or *).", "តម្លៃ If-None-Match (បញ្ជី ETag ឬ *)។"]),
    textOpt("ifModifiedSince", "", [
      "If-Modified-Since date (HTTP date, ISO or epoch).",
      "កាលបរិច្ឆេទ If-Modified-Since (HTTP, ISO ឬ epoch)។",
    ]),
    textOpt("ifUnmodifiedSince", "", ["If-Unmodified-Since date.", "កាលបរិច្ឆេទ If-Unmodified-Since។"]),
    textOpt("ifRange", "", ["If-Range value (strong ETag or HTTP date).", "តម្លៃ If-Range (ETag ខ្លាំង ឬកាលបរិច្ឆេទ HTTP)។"]),
    textOpt("range", "", ["Range header value, for example bytes=0-99.", "តម្លៃ header Range ឧ. bytes=0-99។"]),
    boolOpt("serverExists", true, ["Simulated server: the resource exists.", "ម៉ាស៊ីនមេក្លែងធ្វើ៖ ធនធានមាន។"]),
    textOpt("serverEtag", '"v1"', ["Simulated server: current ETag.", "ម៉ាស៊ីនមេក្លែងធ្វើ៖ ETag បច្ចុប្បន្ន។"]),
    textOpt("serverLastModified", "2024-01-01T00:00:00Z", [
      "Simulated server: current Last-Modified.",
      "ម៉ាស៊ីនមេក្លែងធ្វើ៖ Last-Modified បច្ចុប្បន្ន។",
    ]),
  ],
  samples: [{ options: { ifNoneMatch: '"v1"' } }, { options: { method: "PUT", ifMatch: '"v0"', ifNoneMatch: "", serverEtag: '"v2"' } }],
  related: ["http-etag-generator", "http-range-request-builder", "http-status-code-inspector"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const url = (o.str("url", "", false, null, 2000) ?? "").trim();
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return fail("BAD_URL", ERR.badUrl, { detail: "not an absolute URL" });
    }
    if (!/^https?:$/.test(u.protocol)) fail("BAD_URL", ERR.badUrl, { detail: u.protocol });
    const method = o.choice("method", ["GET", "HEAD", "PUT", "PATCH", "DELETE", "POST"] as const, "GET");
    const text = (k: string) => (o.str(k, "", false, null, 2000) ?? "").trim();
    const inp = {
      method,
      ifMatch: text("ifMatch"),
      ifNoneMatch: text("ifNoneMatch"),
      ifModifiedSince: dateInput("If-Modified-Since", text("ifModifiedSince")),
      ifUnmodifiedSince: dateInput("If-Unmodified-Since", text("ifUnmodifiedSince")),
      ifRange: text("ifRange") && /^(W\/)?"/.test(text("ifRange")) ? text("ifRange") : dateInput("If-Range", text("ifRange")),
      range: text("range"),
    };
    const hs: [string, string][] = [
      ["If-Match", inp.ifMatch],
      ["If-None-Match", inp.ifNoneMatch],
      ["If-Modified-Since", inp.ifModifiedSince],
      ["If-Unmodified-Since", inp.ifUnmodifiedSince],
      ["If-Range", inp.ifRange],
      ["Range", inp.range],
    ];
    const used = hs.filter(([, v]) => v);
    for (const [n, v] of used) {
      const bad = fieldValueProblem(v);
      if (bad) fail("UNSAFE_VALUE", ["{n} {bad}.", "{n} {bad}។"], { n, bad });
    }
    if (!used.length) fail("NO_CONDITION", ["Set at least one condition header.", "សូមកំណត់ header លក្ខខណ្ឌយ៉ាងហោចណាស់មួយ។"]);
    const issues: Issue[] = [];
    if (inp.ifMatch && inp.ifNoneMatch)
      issues.push({ level: "info", code: "BOTH", message: "If-Match and If-None-Match together are legal but rarely useful." });
    if (inp.ifRange && !inp.range)
      issues.push({ level: "warn", code: "IFRANGE_NO_RANGE", message: "If-Range is ignored without a Range header." });
    if (/^W\//.test(inp.ifRange))
      issues.push({ level: "error", code: "IFRANGE_WEAK", message: "If-Range must use a strong ETag; a weak one never matches." });
    if (inp.ifModifiedSince && inp.ifNoneMatch)
      issues.push({ level: "info", code: "IMS_IGNORED", message: "If-Modified-Since is ignored when If-None-Match is present." });
    if (inp.ifUnmodifiedSince && inp.ifMatch)
      issues.push({ level: "info", code: "IUS_IGNORED", message: "If-Unmodified-Since is ignored when If-Match is present." });
    if (inp.ifModifiedSince && !["GET", "HEAD"].includes(method))
      issues.push({ level: "info", code: "IMS_METHOD", message: "If-Modified-Since only applies to GET and HEAD." });
    for (const [n, v] of [
      ["If-Match", inp.ifMatch],
      ["If-None-Match", inp.ifNoneMatch],
    ] as const)
      if (v && v !== "*")
        for (const t of splitList(v))
          if (!parseEtag(t).valid) issues.push({ level: "error", code: "ETAG_FORMAT", message: `${n}: ${t} is not a quoted entity-tag.` });
    const lm = text("serverLastModified");
    const lmMs = lm ? parseFlexibleDate(lm) : null;
    const state = { exists: o.bool("serverExists", true), etag: text("serverEtag") || undefined, lastModified: lmMs };
    const res = evaluateConditional(inp, state);
    const raw = [`${method} ${u.pathname}${u.search} HTTP/1.1`, `Host: ${u.host}`, ...used.map(([n, v]) => `${n}: ${v}`)].join("\r\n");
    const curl = `curl -i -X ${method} ${used.map(([n, v]) => `-H ${shq(`${n}: ${v}`)}`).join(" ")} ${shq(u.toString())}`;
    const body = [
      section("Request", raw.replace(/\r\n/g, "\n")),
      section("cURL", curl),
      section(
        "Simulated server",
        `exists: ${state.exists}\nETag: ${state.etag ?? "(none)"}\nLast-Modified: ${lmMs !== null ? formatHttpDate(lmMs) : "(none)"}`,
      ),
      section(
        "Evaluation (RFC 9110 13.2.2)",
        table(
          ["Step", "Header", "Result"],
          res.steps.map((s) => [String(s.step), s.header, s.result]),
        ),
      ),
      section("Outcome", `${res.status}  ${res.reason}`),
      section("Checks", fmtIssues(issues) || "No problems found."),
    ].join("\n");
    return out(body, "conditional-request.txt", "text/plain", metaOf(issues, { status: res.status }));
  }),
}) as ApiTool;

// ------------------------------------------------------------------ Range Request Builder

const rangeBuilder = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HTTP Range Request",
  desc: [
    "Builds and validates byte Range headers (bytes=0-99,-500,100-), predicts the server answer for a known size (206, 416 or 200 with Content-Range), detects overlapping ranges and validates Content-Range values.",
    "បង្កើត និងផ្ទៀងផ្ទាត់ header Range បៃ (bytes=0-99,-500,100-) ទាយចម្លើយម៉ាស៊ីនមេសម្រាប់ទំហំដែលស្គាល់ (206, 416 ឬ 200 ជាមួយ Content-Range) រកឃើញជួរត្រួតគ្នា និងផ្ទៀងផ្ទាត់តម្លៃ Content-Range។",
  ],
  use: [
    "Plan resumable downloads, video seeking and parallel chunked fetches, and understand 416 errors.",
    "រៀបចំការទាញយកបន្ត ការរំលងវីដេអូ និងការទាញយកជាផ្នែកស្របគ្នា ហើយយល់ពីកំហុស 416។",
  ],
  kind: "builder",
  options: [
    {
      ...inputOpt,
      required: false,
      desc: [
        "Ranges: `bytes=0-99,-500` or just `0-99,-500`; or a Content-Range value to validate (`bytes 0-99/1000`).",
        "ជួរ៖ `bytes=0-99,-500` ឬ `0-99,-500`; ឬតម្លៃ Content-Range ដើម្បីផ្ទៀងផ្ទាត់ (`bytes 0-99/1000`)។",
      ],
    },
    textOpt("url", "https://cdn.example.com/video.mp4", ["URL for the generated commands.", "URL សម្រាប់ពាក្យបញ្ជាដែលបង្កើត។"]),
    numOpt("size", 1000, 0, Number.MAX_SAFE_INTEGER, ["Total resource size in bytes (0 = unknown).", "ទំហំធនធានសរុបជាបៃ (0 = មិនស្គាល់)។"]),
    textOpt("ifRange", "", [
      "Optional If-Range validator (strong ETag or HTTP date).",
      "validator If-Range តាមជម្រើស (ETag ខ្លាំង ឬកាលបរិច្ឆេទ HTTP)។",
    ]),
  ],
  samples: [
    { input: "bytes=0-99", options: { size: 1000 } },
    { input: "0-99,-500,900-,2000-", options: { size: 1000, ifRange: '"abc"' } },
  ],
  related: ["http-conditional-request-builder", "http-etag-generator", "api-file-download-tester"],
  ui: { outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const t = text.trim();
    const url = (o.str("url", "https://example.com/file", false, null, 2000) ?? "").trim();
    if (/^\w+\s+(\d+-\d+|\*)\/(\d+|\*)$/.test(t)) {
      const c = parseContentRange(t);
      const lines = [
        `Content-Range: ${t}`,
        `Unit: ${c.unit}`,
        c.start !== null ? `Bytes ${c.start}-${c.end} (${(c.end ?? 0) - c.start + 1} bytes)` : "Unsatisfied range (used with 416)",
        `Complete length: ${c.size ?? "unknown (*)"}`,
        c.valid
          ? "Valid."
          : "INVALID: the last byte must not be before the first, nor beyond the complete length, and `*/*` is not allowed.",
      ];
      return out(lines.join("\n") + "\n", "content-range.txt", "text/plain", { valid: c.valid });
    }
    if (!t) fail("MISSING_INPUT", ERR.empty);
    const value = /^\s*[A-Za-z][\w-]*\s*=/.test(t) ? t : `bytes=${t}`;
    const r = parseRangeHeader(value);
    const issues = [...r.issues];
    const bad = fieldValueProblem(value);
    if (bad) fail("UNSAFE_VALUE", ["The Range value {bad}.", "តម្លៃ Range {bad}។"], { bad });
    const ifRange = (o.str("ifRange", "", false, null, 500) ?? "").trim();
    if (/^W\//.test(ifRange)) issues.push({ level: "error", code: "IFRANGE_WEAK", message: "If-Range must use a strong ETag." });
    const hdr = [`Range: ${value}`, ...(ifRange ? [`If-Range: ${ifRange}`] : [])];
    const flag = r.specs.length === 1 && r.unit === "bytes" ? `-r ${shq(value.replace(/^bytes=/, ""))}` : `-H ${shq(`Range: ${value}`)}`;
    const size = o.int("size", 0, 0, Number.MAX_SAFE_INTEGER);
    const parts = [
      section("Request headers", hdr.join("\n")),
      section("cURL", `curl -i ${flag}${ifRange ? ` -H ${shq(`If-Range: ${ifRange}`)}` : ""} ${shq(url)}`),
      section(
        "fetch",
        `await fetch(${JSON.stringify(url)}, { headers: { Range: ${JSON.stringify(value)}${ifRange ? `, "If-Range": ${JSON.stringify(ifRange)}` : ""} } });`,
      ),
    ];
    if (size > 0 && r.valid) {
      const res = resolveRange(r, size);
      const lines = [
        `Status: ${res.status}${res.status === 206 ? " Partial Content" : res.status === 416 ? " Range Not Satisfiable" : " OK (range ignored)"}`,
      ];
      if (res.contentRange) lines.push(`Content-Range: ${res.contentRange}`);
      if (res.status !== 416) lines.push(`Bytes returned: ${res.bytes} of ${size}`);
      res.ranges.forEach((x) => lines.push(`  bytes ${x.start}-${x.end}  (${x.end - x.start + 1} bytes)`));
      lines.push(...res.notes);
      if (res.status === 206 && res.ranges.length === 1) lines.push("Accept-Ranges: bytes, Content-Length: " + res.bytes);
      parts.push(section(`Server answer for a ${size}-byte resource`, lines.join("\n")));
    } else if (!r.valid)
      parts.push(section("Server answer", "Invalid Range syntax: a server ignores it and sends 200 with the full body."));
    parts.push(section("Checks", fmtIssues(issues) || "No problems found."));
    return out(parts.join("\n"), "range.txt", "text/plain", metaOf(issues, { ranges: r.specs.length }));
  }),
}) as ApiTool;

export const HTTP_MISC_TOOLS: Record<string, ApiTool> = {
  "http-status-code-lookup": statusLookup,
  "http-method-reference": methodReference,
  "http-cookie-parser": cookieParser,
  "http-cookie-validator": cookieValidator,
  "http-cookie-generator": cookieGenerator,
  "http-set-cookie-generator": setCookieGenerator,
  "http-etag-generator": etagGenerator,
  "http-conditional-request-builder": conditionalBuilder,
  "http-range-request-builder": rangeBuilder,
};
