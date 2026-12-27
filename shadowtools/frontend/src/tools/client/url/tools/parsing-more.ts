/* URL Tools: parsing module, part 2 (inspector, analyzer, credential detector, length, structure, comparison, format detector,
 * character analyzer and path segment extractor). */
import { components, hostKind } from "../core/info";
import { O, bo, limit, listReport, mk, nu, type UrlTool } from "../core/kit";
import { DEFAULT_PORTS, normalizeUri, parseUri, pctDecode, referenceKind } from "../core/rfc3986";
import { fail } from "../core/errors";
import { out } from "../core/spec";
import { MASK, cleanText, isSensitiveParam, maskQueryText, maskUrl, parseQuery, readLines } from "../core/url-common";
import { isTrackingParam } from "../core/normalize";
import { INVALID, comps, parseOpts, shown } from "./parsing-common";

const enc = new TextEncoder();
const cpHex = (c: number): string => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`;
const yn = (b: boolean): string => (b ? "yes" : "no");

// ------------------------------------------------------------------------------------------------- inspector
function inspect(line: string, assume: boolean): { check: string; result: string; note: string }[] {
  const t = line.trim();
  const p = parseUri(t);
  const rows: { check: string; result: string; note: string }[] = [];
  const add = (check: string, result: string, note = ""): void => void rows.push({ check, result, note });
  const w = components(t, "whatwg", assume, true);
  add("whatwgAccepts", yn(w !== null), w ? "" : "browsers reject this text");
  const host = p.host ?? w?.hostname ?? "";
  add("asciiOnly", yn(/^[\x20-\x7e]*$/.test(t)), "RFC 3986 allows ASCII only");
  add("hostKind", w ? hostKind(w.hostname) : p.host === undefined ? "none" : hostKind(host), "");
  add("idnHost", yn(/[^\x00-\x7f]/.test(host) || /(^|\.)xn--/i.test(host)), "internationalized or punycode host");
  add("hostHasUpperCase", yn(host !== host.toLowerCase()), "hosts are case-insensitive; normalize to lower case");
  add("hostTrailingDot", yn(host.endsWith(".") && !host.startsWith("[")), "fully qualified form; may break TLS name matching");
  const odd =
    /^(0x[0-9a-f]+|0[0-7]+|\d+)(\.(0x[0-9a-f]+|0[0-7]+|\d+)){0,3}$/i.test(host) &&
    !/^\d{1,3}(\.\d{1,3}){3}$/.test(host) &&
    /^[0-9a-fx.]+$/i.test(host);
  add("nonDecimalIpv4", yn(odd), odd ? "WHATWG reads this as an IPv4 address in hex, octal or integer form (a classic filter bypass)" : "");
  add(
    "hasCredentials",
    yn(p.userinfo !== undefined),
    p.userinfo !== undefined ? "credentials in a URL leak through logs, history and referrers" : "",
  );
  add(
    "userinfoLooksLikeHost",
    yn(p.userinfo !== undefined && /[.]/.test(p.userinfo) && !p.userinfo.includes(":")),
    "text before @ that looks like a domain can disguise the real host",
  );
  const sc = (p.scheme ?? "").toLowerCase();
  add("explicitDefaultPort", yn(p.port !== undefined && DEFAULT_PORTS[sc] === String(Number(p.port))), "the default port can be removed");
  add("backslashes", yn(t.includes("\\")), "WHATWG treats \\ as / for web schemes, RFC 3986 does not");
  add("tabsNewlines", yn(/[\t\r\n]/.test(t)), "WHATWG silently removes tabs and newlines");
  add("outerWhitespace", yn(t !== line), "leading or trailing whitespace");
  add("controlCharacters", yn(/[\u0000-\u001f\u007f]/.test(t)), "");
  add("dotSegments", yn(/(^|\/)\.\.?(\/|$|\?|#)/.test(p.path)), "../ or ./ segments");
  add("doubleSlashInPath", yn(/\/\//.test(p.path)), "empty path segments");
  const escapes = t.match(/%[0-9A-Fa-f]{2}/g) ?? [];
  add("percentEscapes", String(escapes.length), "");
  add("lowercaseEscapes", yn(escapes.some((e) => e !== e.toUpperCase())), "RFC 3986 prefers upper-case hex");
  add("malformedEscapes", yn(/%(?![0-9A-Fa-f]{2})/.test(t)), "");
  add("encodedSlashOrDot", yn(/%2f|%5c|%2e/i.test(t)), "%2F, %5C or %2E can bypass path checks when decoded later");
  add("doubleEncoding", yn(/%25[0-9A-Fa-f]{2}/.test(t)), "an escape of a percent sign: the value may have been encoded twice");
  const bytes = pctDecode(t);
  add("escapesAreValidUtf8", yn(bytes.valid && !bytes.text.includes("\uFFFD")), "");
  add(
    "length",
    `${t.length} characters, ${enc.encode(t).length} bytes`,
    t.length > 2000 ? "longer than the common safe limit of 2,000" : "",
  );
  return rows;
}

// ------------------------------------------------------------------------------------------------- analyzer
const SESSION = /^(jsessionid|phpsessid|sessionid|sid|aspsessionid|cfid|cftoken|session_id)$/i;
function analyze(line: string, assume: boolean): { level: "info" | "warning" | "risk"; code: string; note: string }[] {
  const f: { level: "info" | "warning" | "risk"; code: string; note: string }[] = [];
  const c = components(line, "whatwg", assume, true);
  if (!c) return [{ level: "risk", code: "unparsable", note: "The browser URL engine rejects this text." }];
  const q = parseQuery(c.query);
  if (c.scheme === "http")
    f.push({ level: "warning", code: "notHttps", note: "Plain HTTP: content can be read or changed on the way. Prefer https." });
  if (/^(javascript|data|vbscript)$/.test(c.scheme))
    f.push({
      level: "risk",
      code: "activeScheme",
      note: `The ${c.scheme}: scheme runs or embeds code; never place it in a link you do not control.`,
    });
  if (c.username || c.password)
    f.push({ level: "risk", code: "credentialsInUrl", note: "Credentials are part of the URL and leak to logs, history and referrers." });
  if (hostKind(c.hostname) === "ipv4" || hostKind(c.hostname) === "ipv6")
    f.push({ level: "info", code: "ipHost", note: "The host is an IP address, so TLS names and cookies behave differently." });
  if (c.hostname.includes("xn--"))
    f.push({ level: "info", code: "punycodeHost", note: "Internationalized host; check for look-alike characters." });
  if (c.port !== "" && c.port !== DEFAULT_PORTS[c.scheme])
    f.push({ level: "info", code: "customPort", note: `Non-default port ${c.port}.` });
  if (c.href.length > 2000)
    f.push({ level: "warning", code: "tooLong", note: `${c.href.length} characters: some tools and servers cut URLs near 2,000.` });
  if (/[A-Z]/.test(c.path))
    f.push({ level: "info", code: "upperCasePath", note: "Paths are case-sensitive on most servers; mixed case invites duplicate pages." });
  if (/_/.test(c.path)) f.push({ level: "info", code: "underscores", note: "Hyphens are the usual word separator in readable URLs." });
  const depth = c.path.split("/").filter(Boolean).length;
  if (depth > 5) f.push({ level: "info", code: "deepPath", note: `${depth} path levels; flatter URLs are easier to read and share.` });
  if (q.length > 5) f.push({ level: "info", code: "manyParameters", note: `${q.length} query parameters.` });
  const tracking = q.filter((p) => isTrackingParam(p.key)).map((p) => p.key);
  if (tracking.length)
    f.push({ level: "info", code: "trackingParameters", note: `Tracking parameters: ${[...new Set(tracking)].join(", ")}.` });
  if (q.some((p) => SESSION.test(p.key)) || /;jsessionid=/i.test(c.path))
    f.push({
      level: "warning",
      code: "sessionId",
      note: "A session identifier is in the URL; it can be shared by mistake and creates duplicate pages.",
    });
  const secret = q.filter((p) => isSensitiveParam(p.key)).map((p) => p.key);
  if (secret.length)
    f.push({
      level: "warning",
      code: "secretParameters",
      note: `Secret-looking parameters (${[...new Set(secret)].join(", ")}) belong in headers or request bodies.`,
    });
  const dup = q.map((p) => p.key).filter((k, i, a) => a.indexOf(k) !== i);
  if (dup.length) f.push({ level: "info", code: "duplicateParameters", note: `Repeated names: ${[...new Set(dup)].join(", ")}.` });
  if (/^\/?(#|!)/.test(c.fragment) || c.fragment.startsWith("/"))
    f.push({
      level: "info",
      code: "fragmentRoute",
      note: "The fragment looks like a client-side route; servers and crawlers never see it.",
    });
  if (/(^|\/)(www\.)/.test(c.hostname) === false && c.hostname.startsWith("www."))
    f.push({ level: "info", code: "www", note: "Host starts with www." });
  if (f.length === 0) f.push({ level: "info", code: "noFindings", note: "No common problems found by these rules." });
  return f;
}

// ------------------------------------------------------------------------------------------------- credentials
const VALUE_PATTERNS: [string, RegExp][] = [
  ["jwt", /^eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*$/],
  ["awsAccessKeyId", /^(AKIA|ASIA)[0-9A-Z]{16}$/],
  ["githubToken", /^gh[pousr]_[A-Za-z0-9]{30,}$/],
  ["slackToken", /^xox[abprs]-[A-Za-z0-9-]{10,}$/],
  ["longHex", /^[0-9a-fA-F]{32,}$/],
  ["longBase64", /^[A-Za-z0-9+/_-]{40,}={0,2}$/],
];
const URL_IN_TEXT = /[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s"'<>]+/g;

function detectCredentials(text: string, reveal: boolean): Record<string, unknown>[] {
  const findings: Record<string, unknown>[] = [];
  const lines = readLines(text, false, true);
  lines.forEach((line, idx) => {
    const found =
      line.match(URL_IN_TEXT) ??
      (/^\s*[^\s]+\s*$/.test(line) && !line.includes("://") && (line.includes("@") || line.includes("?")) ? [line.trim()] : []);
    for (const u of found) {
      const p = parseUri(u);
      const where = `line ${idx + 1}`;
      if (p.userinfo !== undefined) {
        const [user, ...rest] = p.userinfo.split(":");
        const hasPass = p.userinfo.includes(":");
        findings.push({
          where,
          kind: hasPass ? "userinfoPassword" : "userinfoUser",
          name: pctDecode(user).text,
          value: hasPass ? (reveal ? pctDecode(rest.join(":")).text : MASK) : "",
          risk: hasPass ? "high" : "medium",
          url: reveal ? u : maskUrl(u),
        });
      }
      for (const [src, qs] of [
        ["query", p.query],
        ["fragment", p.fragment?.includes("=") ? p.fragment : undefined],
      ] as const) {
        if (!qs) continue;
        for (const q of parseQuery(qs)) {
          const byName = isSensitiveParam(q.key);
          const byValue = VALUE_PATTERNS.find(([, re]) => re.test(q.value))?.[0];
          if (byName || byValue)
            findings.push({
              where,
              kind: `${src}Parameter`,
              name: q.key,
              value: reveal ? q.value : MASK,
              risk: byValue && byValue !== "longBase64" && byValue !== "longHex" ? "high" : "medium",
              reason: byName ? (byValue ? `name and ${byValue}` : "name") : `value looks like ${byValue}`,
              url: reveal ? u : maskUrl(u),
            });
        }
      }
    }
  });
  return findings;
}

// ------------------------------------------------------------------------------------------------- length
const LIMITS_TABLE: { name: string; max: number; unit: "characters" | "bytes" }[] = [
  { name: "Sitemaps protocol URL", max: 2048, unit: "characters" },
  { name: "Common safe limit (old browsers, proxies)", max: 2000, unit: "characters" },
  { name: "Internet Explorer (legacy)", max: 2083, unit: "characters" },
  { name: "Apache LimitRequestLine default (whole request line)", max: 8190, unit: "bytes" },
  { name: "nginx large_client_header_buffers default (request line)", max: 8192, unit: "bytes" },
];

// ------------------------------------------------------------------------------------------------- format detector
function detectFormat(raw: string): { format: string; detail: string; absolute: boolean } {
  const s = raw.trim();
  if (/^[A-Za-z]:[\\/]/.test(s))
    return { format: "windowsPath", detail: "Windows drive path; convert to a file: URL with the File URL Generator", absolute: false };
  if (/^\\\\[^\\]/.test(s)) return { format: "uncPath", detail: "Windows network (UNC) path", absolute: false };
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(s))
    return { format: "emailAddress", detail: "Looks like an email address; mailto: would make it a URI", absolute: false };
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(s);
  if (m && !/^[A-Za-z0-9.-]+:\d+([/?#]|$)/.test(s)) {
    const sc = m[1].toLowerCase();
    const known: Record<string, string> = {
      http: "webUrl",
      https: "webUrl",
      ftp: "ftpUrl",
      ftps: "ftpUrl",
      ws: "webSocketUrl",
      wss: "webSocketUrl",
      mailto: "mailto",
      tel: "tel",
      sms: "sms",
      file: "fileUrl",
      data: "dataUrl",
      javascript: "javascriptUrl",
      urn: "urn",
      blob: "blobUrl",
      about: "about",
      geo: "geoUri",
      magnet: "magnetLink",
      ssh: "sshUrl",
      git: "gitUrl",
    };
    return { format: known[sc] ?? "customScheme", detail: `scheme ${sc}:`, absolute: true };
  }
  if (s.startsWith("//"))
    return { format: "schemeRelative", detail: "network-path reference: inherits the scheme of the page", absolute: false };
  if (s.startsWith("/")) return { format: "absolutePath", detail: "absolute-path reference: keeps the host of the page", absolute: false };
  if (s.startsWith("?")) return { format: "queryOnly", detail: "keeps the path and replaces the query", absolute: false };
  if (s.startsWith("#")) return { format: "fragmentOnly", detail: "same-document reference", absolute: false };
  if (/^\[[0-9a-fA-F:.]+\](:\d+)?([/?#]|$)/.test(s))
    return { format: "ipv6Host", detail: "IPv6 literal without a scheme", absolute: false };
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#]|$)/.test(s))
    return { format: "ipv4Host", detail: "IPv4 address without a scheme", absolute: false };
  if (/^(localhost|[^\s/?#:]+\.[^\s/?#:.]{2,})(:\d+)?([/?#].*)?$/i.test(s) && !/^\.\.?\//.test(s)) {
    return {
      format: /[/?#]/.test(s) ? "hostAndPath" : "bareDomain",
      detail: /xn--|[^\x00-\x7f]/.test(s)
        ? "internationalized host without a scheme"
        : "host without a scheme; browsers add https:// or http://",
      absolute: false,
    };
  }
  if (s === "") return { format: "empty", detail: "", absolute: false };
  return { format: "relativePath", detail: "relative-path reference: resolved against a base URL", absolute: false };
}

// ------------------------------------------------------------------------------------------------- characters
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/;
const ZERO = /[\u200b-\u200d\u2060\ufeff\u00ad]/;
const SCRIPTS = ["Latin", "Cyrillic", "Greek", "Han", "Arabic", "Hebrew", "Hiragana", "Katakana", "Hangul", "Thai", "Khmer", "Devanagari"];

function charClass(ch: string): string {
  const c = ch.codePointAt(0) as number;
  if (c < 32 || c === 127) return "control";
  if (BIDI.test(ch)) return "bidiControl";
  if (ZERO.test(ch)) return "invisible";
  if (c > 127) return "nonAscii";
  if (/[A-Za-z0-9\-._~]/.test(ch)) return "unreserved";
  if (":/?#[]@".includes(ch)) return "genDelim";
  if ("!$&'()*+,;=".includes(ch)) return "subDelim";
  if (ch === "%") return "percent";
  return "unsafe";
}

export const parsingMoreTools: Record<string, UrlTool> = {
  "url-inspector": mk({
    kh: "កម្មវិធីត្រួតពិនិត្យ URL",
    ov: [
      "Runs about twenty low-level checks on a URL: ASCII only, host kind, IDN, non-decimal IPv4, credentials, backslashes, hidden tabs, dot segments, percent escapes, double encoding and length. Each check says what it found and why it matters.",
      "ដំណើរការការត្រួតពិនិត្យកម្រិតទាបប្រហែលម្ភៃលើ URL៖ ASCII តែប៉ុណ្ណោះ ប្រភេទម៉ាស៊ីន IDN IPv4 មិនមែនទសភាគ ព័ត៌មានផ្ទៀងផ្ទាត់ backslash tab ដែលលាក់ ផ្នែក dot percent escape ការអ៊ិនកូដពីរដង និងប្រវែង។ ការពិនិត្យនីមួយៗប្រាប់អ្វីដែលវាបានរកឃើញ និងមូលហេតុដែលសំខាន់។",
    ],
    use: [
      "Use it when a link behaves differently in two systems: the cause is usually one of these invisible details.",
      "ប្រើពេលតំណប្រព្រឹត្តខុសគ្នាក្នុងប្រព័ន្ធពីរ៖ មូលហេតុជាធម្មតាជាព័ត៌មានលម្អិតមើលមិនឃើញមួយក្នុងចំណោមទាំងនេះ។",
    ],
    lim: limit(
      "The checks are facts about the text and common pitfalls, not a security verdict: a URL that passes every check can still be harmful, and a flagged one can be legitimate. Only the first URL is inspected.",
      "ការពិនិត្យគឺជាអំពីអត្ថបទ និងចំណុចទូទៅដែលងាយខុស មិនមែនសេចក្តីសម្រេចសុវត្ថិភាពទេ៖ URL ដែលឆ្លងគ្រប់ការពិនិត្យអាចនៅតែគ្រោះថ្នាក់ ហើយ URL ដែលត្រូវបានដាក់ទង់អាចស្របច្បាប់។ មានតែ URL ដំបូងទេដែលត្រូវបានត្រួតពិនិត្យ។",
      { whatwg: true },
    ),
    opts: [O.assume, O.reveal],
    s: [{ input: "https://User@Example.com:443/a/../b//c%2f%252e?x=1" }, { input: "http://0x7f.1/admin\\panel" }],
    rel: ["url-analyzer", "url-character-analyzer", "url-parser"],
    refs: ["rfc3986", "whatwg-url", "owasp-ssrf"],
    sensitive: true,
    run: (o, text) => {
      const line = readLines(text)[0];
      return { input: shown(o, line), checks: inspect(line, o.bool("assumeScheme", true)) };
    },
  }),
  "url-analyzer": mk({
    kh: "កម្មវិធីវិភាគ URL",
    ov: [
      "Reviews a URL and returns findings with a level (info, warning, risk): plain HTTP, credentials, IP host, custom port, tracking and session parameters, secret-looking parameters, length, deep paths and client-side routes.",
      "ពិនិត្យ URL ហើយត្រឡប់លទ្ធផលជាមួយកម្រិត (info, warning, risk)៖ HTTP ធម្មតា ព័ត៌មានផ្ទៀងផ្ទាត់ ម៉ាស៊ីន IP ច្រកផ្ទាល់ខ្លួន ប៉ារ៉ាម៉ែត្រតាមដាន និង session ប៉ារ៉ាម៉ែត្រដែលមើលទៅសម្ងាត់ ប្រវែង path ជ្រៅ និងផ្លូវខាងកម្មវិធីអតិថិជន។",
    ],
    use: [
      "Use it as a quick quality and hygiene review of a link before publishing it in an email, a page or documentation.",
      "ប្រើជាការពិនិត្យគុណភាព និងអនាម័យរហ័សនៃតំណមុនផ្សព្វផ្សាយក្នុងអ៊ីមែល ទំព័រ ឬឯកសារ។",
    ],
    lim: limit(
      "Rule-based and heuristic: it reads only the text of the URL, never contacts the site, and a finding is advice, not proof of a problem. Tracking and secret-parameter detection works on well-known names only.",
      "ផ្អែកលើច្បាប់ និងការទស្សន៍ទាយ៖ វាអានតែអត្ថបទនៃ URL មិនទាក់ទងគេហទំព័រទេ ហើយលទ្ធផលគឺជាដំបូន្មាន មិនមែនភស្តុតាងនៃបញ្ហាទេ។ ការរកឃើញប៉ារ៉ាម៉ែត្រតាមដាន និងសម្ងាត់ដំណើរការលើឈ្មោះដែលស្គាល់ច្បាស់ប៉ុណ្ណោះ។",
      { whatwg: true, bulk: true },
    ),
    opts: [O.assume],
    s: [
      { input: "http://user:pw@192.168.0.5:8080/Shop_Items/a/b/c/d/e/f?utm_source=x&sid=abc&token=1" },
      { input: "https://example.com/products/shoes\nhttp://example.org/page?jsessionid=1" },
    ],
    rel: ["url-inspector", "url-structure-analyzer", "url-tracking-parameter-remover"],
    refs: ["rfc3986", "google-url-structure", "owasp-redirects"],
    run: (o, text) => {
      const lines = readLines(text);
      return listReport(
        lines,
        (l) => ({ url: maskUrl(l), findings: analyze(l, o.bool("assumeScheme", true)) }),
        (r) => ({
          url: r.url,
          findings: r.findings.map((f) => f.code).join(", "),
          worst: r.findings.some((f) => f.level === "risk") ? "risk" : r.findings.some((f) => f.level === "warning") ? "warning" : "info",
        }),
        (r) => !r.findings.some((f) => f.level === "risk" || f.level === "warning"),
      );
    },
  }),
  "url-credentials-detector": mk({
    kh: "កម្មវិធីរកព័ត៌មានផ្ទៀងផ្ទាត់ក្នុង URL",
    ov: [
      "Scans URLs or any pasted text for credentials: user:password@ in the authority and secret-looking query or fragment parameters (token, key, signature, JWT, AWS key id, GitHub token). Every value is masked as ***.",
      "ស្កេន URL ឬអត្ថបទដែលបិទភ្ជាប់ណាមួយរកព័ត៌មានផ្ទៀងផ្ទាត់៖ user:password@ ក្នុង authority និងប៉ារ៉ាម៉ែត្រ query ឬ fragment ដែលមើលទៅសម្ងាត់ (token, key, signature, JWT, លេខសម្គាល់គន្លឹះ AWS, token GitHub)។ គ្រប់តម្លៃត្រូវបានបិទបាំងជា ***។",
    ],
    use: [
      "Use it before sharing logs, screenshots, configuration or bug reports to find links that leak a password or token. Rotate any secret that was already exposed.",
      "ប្រើមុនចែករំលែកកំណត់ហេតុ រូបថតអេក្រង់ ការកំណត់ ឬរបាយការណ៍កំហុស ដើម្បីរកតំណដែលលេចធ្លាយពាក្យសម្ងាត់ ឬ token។ ប្តូរអាថ៌កំបាំងណាដែលបានលេចរួចហើយ។",
    ],
    lim: limit(
      "Detection is by parameter name and by a few well-known value shapes; secrets under ordinary names, split across lines or encoded twice are missed, and harmless values with secret-like names are flagged. Nothing is verified against any service. The text stays in this tab and is never stored in history.",
      "ការរកឃើញដោយឈ្មោះប៉ារ៉ាម៉ែត្រ និងរូបរាងតម្លៃស្គាល់ច្បាស់ពីរបី៖ អាថ៌កំបាំងក្រោមឈ្មោះធម្មតា បំបែកលើច្រើនបន្ទាត់ ឬអ៊ិនកូដពីរដងនឹងត្រូវខកខាន ហើយតម្លៃគ្មានគ្រោះថ្នាក់ដែលមានឈ្មោះដូចសម្ងាត់ត្រូវបានដាក់ទង់។ គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់នឹងសេវាកម្មណាទេ។ អត្ថបទនៅក្នុងផ្ទាំងនេះ ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិទេ។",
      { bulk: true },
    ),
    opts: [O.reveal],
    s: [
      {
        input: "curl https://admin:hunter2@example.com/api?token=abc123&page=1\nhttps://example.com/?sig=0123456789abcdef0123456789abcdef",
      },
      { input: "https://cdn.example.com/a.png?v=2\nhttps://x.test/cb#access_token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc12345&state=ok" },
    ],
    rel: ["url-credential-remover", "url-analyzer", "url-sanitizer"],
    refs: ["rfc3986", "owasp-redirects"],
    sensitive: true,
    run: (o, text) => {
      const findings = detectCredentials(cleanText(text), o.bool("reveal", false));
      return { found: findings.length, highRisk: findings.filter((f) => f.risk === "high").length, findings: findings.slice(0, 1000) };
    },
  }),
  "url-length-calculator": mk({
    kh: "កម្មវិធីគណនាប្រវែង URL",
    ov: [
      "Measures every URL in characters, code points, UTF-8 bytes and percent-encoded length, per component, and compares it with common limits (Sitemaps 2,048, the safe 2,000, legacy IE 2,083, Apache 8,190, nginx 8,192).",
      "វាស់ URL នីមួយៗជាតួអក្សរ code point បៃ UTF-8 និងប្រវែងបន្ទាប់ពី percent-encode តាមផ្នែក ហើយប្រៀបធៀបនឹងដែនកំណត់ទូទៅ (Sitemaps 2,048, សុវត្ថិភាព 2,000, IE ចាស់ 2,083, Apache 8,190, nginx 8,192)។",
    ],
    use: [
      "Use it when long links with many parameters are cut by a proxy, an email client or a sitemap validator.",
      "ប្រើពេលតំណវែងដែលមានប៉ារ៉ាម៉ែត្រច្រើនត្រូវបានកាត់ដោយ proxy កម្មវិធីអ៊ីមែល ឬកម្មវិធីផ្ទៀងផ្ទាត់ sitemap។",
    ],
    lim: limit(
      "The limits are common defaults and published figures, not guarantees: your server, CDN, browser and proxy each have their own, and they count the request line (method, path, protocol), not just the URL.",
      "ដែនកំណត់គឺជាលំនាំដើមទូទៅ និងតួលេខដែលបានផ្សព្វផ្សាយ មិនមែនការធានាទេ៖ ម៉ាស៊ីនបម្រើ CDN កម្មវិធីរុករក និង proxy របស់អ្នកម្នាក់ៗមានដែនកំណត់ផ្ទាល់ខ្លួន ហើយពួកវារាប់បន្ទាត់សំណើ (method, path, protocol) មិនមែនគ្រាន់តែ URL ទេ។",
      { whatwg: true, bulk: true },
    ),
    opts: [O.assume],
    s: [
      { input: "https://example.com/search?q=hello%20world&lang=en#results" },
      { input: `https://example.com/${"a".repeat(2100)}\nhttps://example.org/short` },
    ],
    rel: ["url-analyzer", "url-structure-analyzer", "query-parameter-formatter"],
    refs: ["sitemaps", "rfc9110", "google-url-structure"],
    run: (o, text) => {
      const lines = readLines(text);
      const one = (l: string): Record<string, unknown> => {
        const c = components(l, "whatwg", o.bool("assumeScheme", true), true);
        const href = c?.href ?? l;
        const bytes = enc.encode(l).length;
        return {
          url: l.length > 200 ? `${l.slice(0, 200)}…` : l,
          characters: l.length,
          codePoints: [...l].length,
          utf8Bytes: bytes,
          encodedLength: href.length,
          parts: c
            ? { scheme: c.scheme.length, host: c.host.length, path: c.path.length, query: c.query.length, fragment: c.fragment.length }
            : null,
          exceeds: LIMITS_TABLE.filter((t) => (t.unit === "bytes" ? enc.encode(href).length : href.length) > t.max).map(
            (t) => `${t.name} (${t.max})`,
          ),
        };
      };
      const rep = listReport(
        lines,
        one,
        (r) => ({
          url: r.url,
          characters: r.characters,
          utf8Bytes: r.utf8Bytes,
          encodedLength: r.encodedLength,
          exceeds: (r.exceeds as string[]).length,
        }),
        (r) => (r.exceeds as string[]).length === 0,
      );
      return { ...rep, limits: LIMITS_TABLE.map((t) => `${t.name}: ${t.max} ${t.unit}`) };
    },
  }),
  "url-structure-analyzer": mk({
    kh: "កម្មវិធីវិភាគរចនាសម្ព័ន្ធ URL",
    ov: [
      "Draws the structure of a URL: a labelled diagram of scheme, credentials, host, port, path levels, query parameters and fragment, with path depth, parameter counts, repeated names and numeric segments.",
      "គូររចនាសម្ព័ន្ធនៃ URL៖ ដ្យាក្រាមមានស្លាកនៃ scheme ព័ត៌មានផ្ទៀងផ្ទាត់ ម៉ាស៊ីន ច្រក កម្រិត path ប៉ារ៉ាម៉ែត្រ query និង fragment ជាមួយជម្រៅ path ចំនួនប៉ារ៉ាម៉ែត្រ ឈ្មោះដែលស្ទួន និងផ្នែកជាលេខ។",
    ],
    use: [
      "Use it to teach how a URL is built, to document an API route or to see at a glance which part of a long link carries the data.",
      "ប្រើដើម្បីបង្រៀនពីរបៀបដែល URL ត្រូវបានសាងសង់ ចងក្រងឯកសារផ្លូវ API ឬមើលភ្លាមៗថាផ្នែកណានៃតំណវែងផ្ទុកទិន្នន័យ។",
    ],
    lim: limit(
      "The diagram is plain text for one URL (the first line) and uses the browser URL engine; numeric segments are only a hint that a segment is an identifier, and nothing is guessed about the site.",
      "ដ្យាក្រាមជាអត្ថបទធម្មតាសម្រាប់ URL មួយ (បន្ទាត់ដំបូង) ហើយប្រើម៉ាស៊ីន URL របស់កម្មវិធីរុករក; ផ្នែកជាលេខគ្រាន់តែជាគន្លឹះថាផ្នែកគឺជាលេខសម្គាល់ ហើយគ្មានអ្វីត្រូវបានទាយអំពីគេហទំព័រទេ។",
      { whatwg: true },
    ),
    opts: [O.assume, O.reveal],
    s: [
      { input: "https://user:pw@api.example.com:8443/v2/users/42/orders?status=open&page=2&page=3#list" },
      { input: "https://example.com/" },
    ],
    rel: ["url-parser", "url-path-segment-extractor", "url-analyzer"],
    refs: ["rfc3986", "whatwg-url", "mdn-url"],
    sensitive: true,
    run: (o, text) => {
      const line = readLines(text)[0];
      const c = components(line, "whatwg", o.bool("assumeScheme", true), o.bool("reveal", false));
      if (!c) return { input: shown(o, line), valid: false };
      const segs = c.path.split("/").filter(Boolean);
      const params = parseQuery(c.query);
      const names = params.map((p) => p.key);
      const dup = [...new Set(names.filter((k, i) => names.indexOf(k) !== i))];
      const parts: [string, string][] = [["scheme", `${c.scheme}://`]];
      if (c.username || c.password) parts.push(["credentials", `${c.username}${c.password ? `:${c.password}` : ""}@`]);
      parts.push(["host", c.hostname]);
      if (c.port) parts.push(["port", `:${c.port}`]);
      if (c.path !== "/" && c.path !== "") parts.push(["path", c.path]);
      if (c.hasQuery) parts.push(["query", `?${o.bool("reveal", false) ? c.query : maskUrl(`?${c.query}`).slice(1)}`]);
      if (c.hasFragment) parts.push(["fragment", `#${c.fragment}`]);
      const pad = Math.max(...parts.map(([k]) => k.length));
      return {
        input: shown(o, line),
        diagram: parts.map(([k, v]) => `${k.padEnd(pad)}  ${v}`),
        pathDepth: segs.length,
        pathSegments: segs.map((s, i) => ({ level: i + 1, segment: s, numeric: /^\d+$/.test(s) })),
        parameterCount: params.length,
        uniqueParameterNames: new Set(names).size,
        repeatedParameters: dup,
        hostLabels: c.hostname.split(".").length,
        hasFileName: c.filename !== "" && c.extension !== "",
      };
    },
  }),
  "url-comparison-tool": mk({
    kh: "ឧបករណ៍ប្រៀបធៀប URL",
    ov: [
      "Compares URLs two lines at a time (line 1 with 2, line 3 with 4) component by component and tells whether they are identical, equivalent after RFC 3986 normalization, equal in the browser, or the same origin, and which query parameters differ.",
      "ប្រៀបធៀប URL ម្តងពីរបន្ទាត់ (បន្ទាត់ ១ ជាមួយ ២ បន្ទាត់ ៣ ជាមួយ ៤) តាមផ្នែក ហើយប្រាប់ថាតើវាដូចគ្នា សមមូលបន្ទាប់ពីធ្វើឲ្យជាស្តង់ដារ RFC 3986 ស្មើក្នុងកម្មវិធីរុករក ឬ origin ដូចគ្នា និងប៉ារ៉ាម៉ែត្រ query ណាខុសគ្នា។",
    ],
    use: [
      "Use it to check that two links point at the same page, to find why a redirect or a canonical tag does not match, or to diff old and new URLs of a migration.",
      "ប្រើដើម្បីពិនិត្យថាតំណពីរចង្អុលទៅទំព័រដូចគ្នា រកមូលហេតុដែលការបញ្ជូនបន្ត ឬ canonical tag មិនត្រូវគ្នា ឬប្រៀបធៀប URL ចាស់ និងថ្មីនៃការផ្លាស់ប្តូរ។",
    ],
    lim: limit(
      "Equivalent here means equal under syntax and scheme-based normalization; two different URLs can still serve the same page (and one URL can serve different pages), which only a request can show. Query parameter order is ignored in the parameter comparison but not in the strict comparison.",
      "សមមូលនៅទីនេះមានន័យថាស្មើក្រោមការធ្វើឲ្យជាស្តង់ដារតាមវាក្យសម្ព័ន្ធ និង scheme; URL ខុសគ្នាពីរនៅតែអាចបម្រើទំព័រដូចគ្នា (ហើយ URL មួយអាចបម្រើទំព័រផ្សេងគ្នា) ដែលមានតែសំណើទេទើបបង្ហាញបាន។ លំដាប់ប៉ារ៉ាម៉ែត្រ query ត្រូវបានមិនអើពើក្នុងការប្រៀបធៀបប៉ារ៉ាម៉ែត្រ ប៉ុន្តែមិនមែនក្នុងការប្រៀបធៀបតឹងរ៉ឹងទេ។",
      { whatwg: true },
    ),
    opts: [O.assume, O.reveal],
    s: [
      { input: "HTTP://Example.COM:80/a/./b/../c?x=1&y=2\nhttp://example.com/a/c?y=2&x=1" },
      { input: "https://example.com/a?id=1\nhttps://example.org/a?id=2&lang=en" },
    ],
    rel: ["url-normalizer", "query-parameter-comparison", "url-canonicalizer"],
    refs: ["rfc3986", "whatwg-url", "google-canonical"],
    sensitive: true,
    run: (o, text) => {
      const lines = readLines(text);
      if (lines.length < 2) fail("needTwoLines");
      const assume = o.bool("assumeScheme", true);
      const pairs: Record<string, unknown>[] = [];
      for (let i = 0; i + 1 < lines.length; i += 2) {
        const a = lines[i];
        const b = lines[i + 1];
        const ca = components(a, "rfc3986", false, true);
        const cb = components(b, "rfc3986", false, true);
        const wa = components(a, "whatwg", assume, true);
        const wb = components(b, "whatwg", assume, true);
        const rows = (["scheme", "userinfo", "hostname", "port", "path", "query", "fragment"] as const).map((k) => {
          const x = ca ? String(ca[k]) : "";
          const y = cb ? String(cb[k]) : "";
          const mask = (v: string): string =>
            k === "userinfo" && !o.bool("reveal", false) && v.includes(":") ? `${v.split(":")[0]}:${MASK}` : v;
          const hide = (v: string): string => (k === "query" && !o.bool("reveal", false) ? maskQueryText(v) : mask(v));
          return { component: k, a: hide(x), b: hide(y), same: x === y };
        });
        const pa = new Map<string, string[]>();
        const pb = new Map<string, string[]>();
        for (const p of parseQuery(ca?.query ?? "")) pa.set(p.key, [...(pa.get(p.key) ?? []), p.value]);
        for (const p of parseQuery(cb?.query ?? "")) pb.set(p.key, [...(pb.get(p.key) ?? []), p.value]);
        const diff: string[] = [];
        for (const k of new Set([...pa.keys(), ...pb.keys()])) {
          const x = (pa.get(k) ?? []).slice().sort().join("|");
          const y = (pb.get(k) ?? []).slice().sort().join("|");
          if (!pa.has(k)) diff.push(`only in B: ${k}`);
          else if (!pb.has(k)) diff.push(`only in A: ${k}`);
          else if (x !== y) diff.push(`different value: ${k}`);
        }
        const norm = (u: string): string => normalizeUri(u);
        pairs.push({
          a: shown(o, a),
          b: shown(o, b),
          identical: a === b,
          equivalentRfc3986: norm(a) === norm(b),
          equalInBrowser: wa !== null && wb !== null && wa.href === wb.href,
          sameOrigin: wa !== null && wb !== null && wa.origin === wb.origin && wa.origin !== "null",
          sameQueryParameters: diff.length === 0,
          parameterDifferences: diff,
          components: rows,
        });
      }
      return lines.length === 2 ? pairs[0] : { pairs: pairs.length, results: pairs.slice(0, 500) };
    },
  }),
  "url-format-detector": mk({
    kh: "កម្មវិធីរកទម្រង់ URL",
    ov: [
      "Tells what kind of address each line is: web URL, scheme-relative, absolute or relative path, query-only, fragment-only, mailto, tel, file, data, javascript, URN, bare domain, IP address, email address, Windows path and more.",
      "ប្រាប់ថាបន្ទាត់នីមួយៗជាអាសយដ្ឋានប្រភេទអ្វី៖ URL គេហទំព័រ scheme-relative path ពេញ ឬធៀប query តែប៉ុណ្ណោះ fragment តែប៉ុណ្ណោះ mailto tel file data javascript URN ដែនទទេ អាសយដ្ឋាន IP អាសយដ្ឋានអ៊ីមែល path Windows និងផ្សេងទៀត។",
    ],
    use: [
      "Use it to sort a messy list (a crawl export, a spreadsheet column) before cleaning it, or to decide whether a value needs a base URL or a scheme.",
      "ប្រើដើម្បីតម្រៀបបញ្ជីរញ៉េរញ៉ៃ (ការនាំចេញ crawl ជួរឈរសៀវភៅបញ្ជី) មុនសម្អាត ឬសម្រេចថាតម្លៃត្រូវការ URL មូលដ្ឋាន ឬ scheme។",
    ],
    lim: limit(
      "Classification is by shape only (RFC 3986 section 4.2 and common conventions); a value like a.b/c is a host and path or a relative path depending on context, and the tool does not check that anything exists.",
      "ការចាត់ថ្នាក់ដោយរូបរាងតែប៉ុណ្ណោះ (RFC 3986 ផ្នែក 4.2 និងទម្លាប់ទូទៅ); តម្លៃដូច a.b/c ជាម៉ាស៊ីននិង path ឬ path ធៀបអាស្រ័យលើបរិបទ ហើយឧបករណ៍មិនពិនិត្យថាអ្វីមានពិតប្រាកដទេ។",
      { bulk: true },
    ),
    s: [
      {
        input:
          "https://example.com/a\n//cdn.example.com/x.js\n/images/a.png\n../up.html\n?page=2\n#top\nmailto:me@example.com\nexample.com/path\nC:\\Users\\me\\a.txt",
      },
      { input: "urn:isbn:0451450523\nlocalhost:3000/app\n192.168.1.1:8080\n[::1]:80/\nme@example.com" },
    ],
    rel: ["url-validator", "uri-parser", "absolute-url-validator", "relative-url-validator"],
    refs: ["rfc3986", "iana-uri-schemes", "whatwg-url"],
    run: (_o, text) => {
      const lines = readLines(text);
      const rows = lines.map((l) => ({
        input: l.length > 200 ? `${l.slice(0, 200)}…` : l,
        ...detectFormat(l),
        reference: referenceKind(parseUri(l.trim())),
      }));
      const counts: Record<string, number> = {};
      for (const r of rows) counts[r.format] = (counts[r.format] ?? 0) + 1;
      return lines.length === 1
        ? rows[0]
        : { total: rows.length, formats: counts, results: rows.slice(0, 1000), truncated: rows.length > 1000 };
    },
  }),
  "url-character-analyzer": mk({
    kh: "កម្មវិធីវិភាគតួអក្សរ URL",
    ov: [
      "Classifies every character of a URL: unreserved, general and sub delimiters, percent signs, unsafe ASCII, control characters, non-ASCII, invisible and bidirectional control characters, and reports mixed scripts in the host.",
      "ចាត់ថ្នាក់តួអក្សរនីមួយៗនៃ URL៖ unreserved ឧបករណ៍កំណត់ទូទៅ និងរង សញ្ញាភាគរយ ASCII មិនសុវត្ថិភាព តួអក្សរបញ្ជា មិនមែន ASCII តួអក្សរមើលមិនឃើញ និងតួអក្សរបញ្ជាទិសដៅ ហើយរាយការស្គ្រីបលាយក្នុងម៉ាស៊ីន។",
    ],
    use: [
      "Use it to find the invisible or look-alike character that makes a link fail, or to see which characters need encoding.",
      "ប្រើដើម្បីរកតួអក្សរមើលមិនឃើញ ឬស្រដៀងគ្នាដែលធ្វើឲ្យតំណបរាជ័យ ឬមើលថាតួអក្សរណាត្រូវការអ៊ិនកូដ។",
    ],
    lim: limit(
      "Script detection covers 12 common scripts and only flags mixing; it is a hint for homograph review, not a verdict (a legitimate IDN may mix scripts). The table lists the first 300 notable characters.",
      "ការរកឃើញស្គ្រីបគ្របដណ្តប់ ១២ ស្គ្រីបទូទៅ ហើយគ្រាន់តែដាក់ទង់ការលាយ; វាជាគន្លឹះសម្រាប់ពិនិត្យ homograph មិនមែនសេចក្តីសម្រេចទេ (IDN ស្របច្បាប់អាចលាយស្គ្រីប)។ តារាងរាយតួអក្សរគួរកត់សម្គាល់ ៣០០ ដំបូង។",
    ),
    opts: [],
    s: [{ input: "https://exаmple.com/a b?q=café\u200b#x" }, { input: "https://example.com/path/file_1.txt?a=1&b=%20" }],
    rel: ["url-inspector", "url-character-validator", "url-sanitizer"],
    refs: ["rfc3986", "unicode-uts39", "rfc3987"],
    run: (_o, text) => {
      const s = cleanText(text).split(/\r\n|\r|\n/)[0];
      const counts: Record<string, number> = {};
      const notable: { index: number; char: string; codePoint: string; class: string }[] = [];
      let i = 0;
      for (const ch of s) {
        const cl = charClass(ch);
        counts[cl] = (counts[cl] ?? 0) + 1;
        if (
          (cl === "unsafe" || cl === "control" || cl === "nonAscii" || cl === "bidiControl" || cl === "invisible") &&
          notable.length < 300
        )
          notable.push({
            index: i + 1,
            char: cl === "control" || cl === "invisible" || cl === "bidiControl" ? "" : ch,
            codePoint: cpHex(ch.codePointAt(0) as number),
            class: cl,
          });
        i += 1;
      }
      const host = parseUri(s).host ?? "";
      const scripts = SCRIPTS.filter((sc) => new RegExp(`\\p{Script=${sc}}`, "u").test(host));
      return {
        characters: i,
        classes: counts,
        asciiOnly: !/[^\x00-\x7f]/.test(s),
        hostScripts: scripts,
        mixedScriptHost: scripts.length > 1,
        hasInvisibleOrBidi: (counts.invisible ?? 0) + (counts.bidiControl ?? 0) > 0,
        notableCharacters: notable,
      };
    },
  }),
  "url-path-segment-extractor": mk({
    kh: "កម្មវិធីទាញយកផ្នែក path នៃ URL",
    ov: [
      "Splits the path of each URL into its segments, one per line, optionally decoded, with empty segments kept or dropped, or returns just the segment at a position (negative counts from the end).",
      "បំបែក path នៃ URL នីមួយៗជាផ្នែក មួយក្នុងមួយបន្ទាត់ ជាជម្រើសឌីកូដ រក្សា ឬលុបផ្នែកទទេ ឬត្រឡប់តែផ្នែកនៅទីតាំងមួយ (អវិជ្ជមានរាប់ពីចុង)។",
    ],
    use: [
      "Use it to build route statistics, to read the id in /users/42/orders or to feed path levels to another tool.",
      "ប្រើដើម្បីបង្កើតស្ថិតិផ្លូវ អានលេខសម្គាល់ក្នុង /users/42/orders ឬផ្តល់កម្រិត path ទៅឧបករណ៍ផ្សេង។",
    ],
    lim: limit(
      "Segments are split at / only; matrix parameters (;a=b) stay inside the segment and an encoded slash (%2F) is not a separator. WHATWG resolves dot segments first, the rfc3986 engine keeps them.",
      "ផ្នែកត្រូវបានបំបែកត្រង់ / តែប៉ុណ្ណោះ; ប៉ារ៉ាម៉ែត្រម៉ាទ្រីស (;a=b) នៅក្នុងផ្នែក ហើយ slash ដែលអ៊ិនកូដ (%2F) មិនមែនជាសញ្ញាបំបែកទេ។ WHATWG ដោះស្រាយផ្នែក dot មុន ម៉ាស៊ីន rfc3986 រក្សាវា។",
      { whatwg: true },
    ),
    opts: [
      ...parseOpts,
      bo("decode", false, "Percent-decode every segment.", "ឌីកូដ percent គ្រប់ផ្នែក។"),
      bo("keepEmpty", false, "Keep empty segments (from //).", "រក្សាផ្នែកទទេ (ពី //)។"),
      nu(
        "index",
        0,
        -50,
        50,
        "Return only this segment (1 is the first, -1 the last); 0 returns all.",
        "ត្រឡប់តែផ្នែកនេះ (១ ជាដំបូង -១ ជាចុង); ០ ត្រឡប់ទាំងអស់។",
      ),
    ],
    s: [
      { input: "https://example.com/users/42/orders/caf%C3%A9?x=1" },
      { input: "https://a.test/v1/items/7\nhttps://b.test/v1/items/9", index: -1 },
    ],
    rel: ["url-path-extractor", "url-structure-analyzer", "url-path-builder"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const lines = readLines(text);
      const idx = o.int("index", 0, -50, 50);
      const rows: string[] = [];
      let invalid = 0;
      for (const line of lines) {
        const c = comps(o, line);
        if (!c) {
          invalid += 1;
          rows.push(INVALID);
          continue;
        }
        let segs = c.path.split("/").slice(1);
        if (!o.bool("keepEmpty", false)) segs = segs.filter((s) => s !== "");
        if (o.bool("decode", false)) segs = segs.map((s) => pctDecode(s).text);
        if (idx !== 0) rows.push(segs[idx > 0 ? idx - 1 : segs.length + idx] ?? "");
        else {
          if (lines.length > 1) rows.push(`# ${shown(o, line)}`);
          rows.push(...segs);
        }
      }
      return out(rows.join("\n"), "segments.txt", { lines: lines.length, invalid });
    },
  }),
};
