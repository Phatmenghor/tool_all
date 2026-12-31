/* URL Tools: traversal, SSRF and IP detectors, injection patterns, encoding inspectors and allow / block list validators. Heuristic and local only. */
import type { Opts } from "../../shared/opts";
import { HEURISTIC_EN, HEURISTIC_KH, bo, clip, fail, mk, perLine, readLines, safeDecode, ta, tx, type Pair } from "../core/b-kit";
import { classifyIp, classifyName, embeddedIp, parseIp, type IpClass } from "../core/b-ip";
import { inspect } from "../core/b-secrules";
import { maskUrl } from "../core/url-common";
import type { UrlTool } from "../core/spec";

const disclaimer = { disclaimer: HEURISTIC_EN };

// ------------------------------------------------------------------------------------------------- decoding layers
export function decodeLayers(s: string, max = 8): { layers: string[]; stable: boolean } {
  const layers = [s];
  let cur = s;
  for (let n = 0; n < max; n += 1) {
    if (!/%[0-9a-fA-F]{2}/.test(cur)) return { layers, stable: true };
    const next = safeDecode(cur.length > 20000 ? cur.slice(0, 20000) : cur);
    if (next === cur) return { layers, stable: true };
    layers.push(next);
    cur = next;
  }
  return { layers, stable: !/%[0-9a-fA-F]{2}/.test(cur) };
}

const TRAVERSAL: { id: string; re: RegExp; note: string }[] = [
  { id: "dot-dot-slash", re: /(^|[/\\;=?&:])\.\.([/\\;&]|$)/, note: "../ or ..\\ climbs out of the directory" },
  { id: "dot-dot-semicolon", re: /\.\.;\//, note: "..;/ bypasses some Java servlet filters" },
  { id: "overlong-utf8", re: /%c0%(af|ae)|%c1%(1c|9c)|%e0%80%af/i, note: "overlong UTF-8 slash or dot (legacy decoder bypass)" },
  { id: "unicode-slash", re: /\\u002f|\\u2215|\\uff0f|%u2215|%u2216|%uff0f|\u2215|\uff0f/i, note: "Unicode slash look-alike" },
  { id: "nul-byte", re: /%00|\\x00|\u0000/, note: "NUL byte truncates the path in some runtimes" },
  {
    id: "absolute-unix",
    re: /(^|[=/])\/?(etc\/(passwd|shadow|hosts)|proc\/self\/|var\/log\/|root\/\.ssh)/i,
    note: "well-known sensitive Unix path",
  },
  { id: "absolute-windows", re: /([a-z]:[\\/]|\\\\[^\\/]+\\)(windows|boot\.ini|winnt|users)/i, note: "Windows drive or UNC path" },
  { id: "file-scheme", re: /file:\/\//i, note: "file:// scheme" },
  { id: "web-inf", re: /web-inf|meta-inf|\.git\/|\.env\b|\.htaccess|\.htpasswd/i, note: "framework or secret file name" },
];

function traversalRow(line: string) {
  const { layers, stable } = decodeLayers(line);
  const hits: Record<string, unknown>[] = [];
  for (const t of TRAVERSAL) {
    layers.forEach((layer, depth) => {
      const hay = depth === 0 ? line : layer;
      const h = t.re.exec(hay) ?? (depth === 0 ? t.re.exec(line.toLowerCase()) : null);
      if (h && !hits.some((x) => x.pattern === t.id))
        hits.push({ pattern: t.id, foundAfterDecodeLayers: depth, match: clip(h[0], 40), meaning: t.note });
    });
  }
  return {
    input: maskUrl(clip(line, 300)),
    decodeLayers: layers.length - 1,
    fullyDecoded: stable,
    matches: hits,
    risk: hits.length ? "pattern present" : "no traversal pattern found",
    ...disclaimer,
  };
}

// ------------------------------------------------------------------------------------------------- injection
const INJECTION: { id: string; kind: string; re: RegExp }[] = [
  { id: "sql-union", kind: "SQL injection", re: /\bunion\b[\s/*+]{1,20}(all[\s/*+]{1,20})?select\b/i },
  { id: "sql-tautology", kind: "SQL injection", re: /['"]\s{0,5}(or|and)\s{0,5}['"]?\w{1,10}['"]?\s{0,5}=\s{0,5}['"]?\w{1,10}/i },
  { id: "sql-comment", kind: "SQL injection", re: /(--|#|\/\*)\s{0,3}$|'\s{0,3}(--|#)/ },
  { id: "sql-stacked", kind: "SQL injection", re: /;\s{0,5}(drop|delete|insert|update|alter|exec|truncate)\b/i },
  { id: "sql-time", kind: "SQL injection", re: /\b(sleep|benchmark|pg_sleep|waitfor\s{1,5}delay)\b\s{0,5}\(?/i },
  {
    id: "xss-script",
    kind: "Cross-site scripting",
    re: /<\s{0,3}\/?\s{0,3}script|<\s{0,3}(img|svg|iframe|body|details)\b[^>]{0,80}\bon\w{3,20}\s{0,3}=/i,
  },
  { id: "xss-handler", kind: "Cross-site scripting", re: /\bon(error|load|click|mouseover|focus)\s{0,3}=|javascript\s{0,3}:/i },
  {
    id: "cmd-separator",
    kind: "Command injection",
    re: /[;|&`]\s{0,3}(cat|ls|id|whoami|curl|wget|nc|bash|sh|powershell|cmd)\b|\$\(\s{0,3}\w+|`[^`]{1,40}`/i,
  },
  { id: "crlf", kind: "CRLF / header injection", re: /%0d%0a|%0a|%0d|\r\n|\\r\\n/i },
  { id: "ldap", kind: "LDAP / XPath injection", re: /\)\s{0,3}\(\s{0,3}(\||&|!)|\*\)\s{0,3}\(|'\s{0,3}or\s{0,3}'1'\s{0,3}=\s{0,3}'1/i },
  { id: "template", kind: "Template injection", re: /\{\{[^}]{1,60}\}\}|\$\{[^}]{1,60}\}|<%[^%]{1,60}%>|#\{[^}]{1,60}\}/ },
  { id: "xxe", kind: "XML external entity", re: /<!(ENTITY|DOCTYPE)\b/i },
  { id: "log4shell", kind: "JNDI lookup", re: /\$\{\s{0,3}(jndi|\$\{)/i },
];

function injectionRow(line: string) {
  const { layers } = decodeLayers(line, 4);
  const found: Record<string, unknown>[] = [];
  for (const rule of INJECTION) {
    for (let depth = 0; depth < layers.length; depth += 1) {
      const m = rule.re.exec(layers[depth].slice(0, 20000));
      if (m) {
        found.push({ rule: rule.id, kind: rule.kind, foundAfterDecodeLayers: depth, match: clip(m[0], 50) });
        break;
      }
    }
  }
  return {
    input: maskUrl(clip(line, 300)),
    matches: found,
    kinds: [...new Set(found.map((f) => f.kind))],
    note: "Patterns are signs to review; escaping and parameterized queries are the defence, not URL filtering.",
    ...disclaimer,
  };
}

// ------------------------------------------------------------------------------------------------- IP detectors
export interface HostFinding {
  input: string;
  host: string;
  ip: string | null;
  form: string | null;
  obfuscated: boolean;
  category: string;
  rfc: string;
  private: boolean;
  loopback: boolean;
  linkLocal: boolean;
  reserved: boolean;
  multicast: boolean;
  metadata: boolean;
  nonPublic: boolean;
  nameNote: string | null;
  embeddedIp: string | null;
}

export function hostFinding(line: string): HostFinding {
  const i = inspect(
    /^[a-z][a-z0-9+.-]*:|^\/\//i.test(line) || /^\[?[0-9a-f:.]+\]?$/i.test(line) === false
      ? line
      : `http://${line.includes(":") && !line.startsWith("[") ? `[${line}]` : line}`,
  );
  const written = /^\[?[0-9a-fx.:]+\]?$/i.test(line.trim()) ? line.trim().replace(/^\[|\]$/g, "") : i.rawHost;
  const ip = parseIp(written || i.host);
  const emb = ip ? null : embeddedIp(i.host);
  const cls: IpClass | null = ip ? classifyIp(ip) : emb ? classifyIp(emb) : null;
  const name = ip ? null : classifyName(i.host);
  return {
    input: maskUrl(clip(line, 200)),
    host: written || i.host,
    ip: ip?.canonical ?? emb?.canonical ?? null,
    form: ip?.form ?? null,
    obfuscated: ip?.obfuscated ?? false,
    category: cls?.id ?? (name && (name.id === "localhost-name" || name.id === "loopback-dns") ? "loopback" : "domain-name"),
    rfc: cls?.rfc ?? "",
    private: cls?.private ?? false,
    loopback: (cls?.loopback ?? false) || name?.id === "localhost-name" || name?.id === "loopback-dns",
    linkLocal: cls?.linkLocal ?? false,
    reserved: cls?.reserved ?? false,
    multicast: cls?.multicast ?? false,
    metadata: (cls?.metadata ?? false) || name?.id === "metadata-name",
    nonPublic:
      (cls?.nonPublic ?? false) || (name !== null && ["localhost-name", "loopback-dns", "internal-tld", "metadata-name"].includes(name.id)),
    nameNote: cls?.label ?? name?.label ?? null,
    embeddedIp: emb?.canonical ?? null,
  };
}

const IP_LIMIT: Pair = [
  "Classification uses the IANA special-purpose tables as built in here and the form the host is written in; a public-looking domain can still resolve to a private address (DNS rebinding), which only a resolver check at request time can catch. No DNS lookup is made.",
  "ការចាត់ថ្នាក់ប្រើតារាង special-purpose របស់ IANA ដែលភ្ជាប់មក និងទម្រង់ដែល host ត្រូវបានសរសេរ៖ ដូមេនដែលមើលទៅសាធារណៈនៅតែអាចដោះស្រាយទៅអាសយដ្ឋានឯកជន (DNS rebinding) ដែលមានតែការត្រួតពិនិត្យ resolver ពេលស្នើទើបចាប់បាន។ មិនធ្វើការ DNS lookup ទេ។",
];

function ipTool(kh: string, ov: Pair, use: Pair, key: keyof HostFinding, related: string[], samples: [string, string]): UrlTool {
  return mk({
    kh,
    ov,
    use,
    lim: IP_LIMIT,
    opts: [bo("onlyMatches", false, ["List only the entries that match.", "រាយតែធាតុដែលត្រូវនឹង។"])],
    s: [{ input: samples[0] }, { input: samples[1], onlyMatches: true }],
    rel: related,
    refs: ["rfc1918", "rfc6890", "rfc4291", "owasp-ssrf"],
    sensitive: true,
    run: (o: Opts, text: string) => {
      const only = o.bool("onlyMatches");
      const rows = readLines(text, false).map(hostFinding);
      const shown = only ? rows.filter((r) => r[key] === true) : rows;
      return {
        checked: rows.length,
        matching: rows.filter((r) => r[key] === true).length,
        results: shown.map((r) => ({ ...r, match: r[key] === true })),
        note: "Decimal (2130706433), octal (0177.0.0.1), hex (0x7f.1), short (127.1) and IPv4-mapped IPv6 ([::ffff:7f00:1]) forms are resolved to the real address.",
      };
    },
  });
}

const S1 =
  "http://127.0.0.1:8080/\nhttp://0x7f.1/\nhttp://2130706433/\nhttp://[::ffff:127.0.0.1]/\nhttp://localhost/\nhttps://example.com/";
const S2 =
  "http://10.1.2.3/\nhttp://172.16.0.9/\nhttp://192.168.1.1/\nhttp://0300.0250.0.1/\nhttp://[fd00::1]/\nhttp://169.254.169.254/latest/meta-data/\nhttps://93.184.216.34/";
const S3 =
  "http://0.0.0.0/\nhttp://169.254.1.1/\nhttp://100.64.0.1/\nhttp://192.0.2.1/\nhttp://224.0.0.1/\nhttp://240.0.0.1/\nhttp://[2001:db8::1]/\nhttp://8.8.8.8/";

export const securityNetTools: Record<string, UrlTool> = {
  "url-path-traversal-pattern-detector": mk({
    kh: "កម្មវិធីរកឃើញលំនាំ path traversal ក្នុង URL",
    ov: [
      "Searches each URL, and every percent-decoded layer of it, for ../ sequences, encoded and overlong variants, ..;/, NUL bytes, sensitive Unix and Windows paths and framework secret files.",
      "ស្វែងរកក្នុង URL នីមួយៗ និងរាល់ស្រទាប់ដែលបានឌិកូដ percent សម្រាប់ ../ ទម្រង់អ៊ិនកូដ និង overlong ..;/ NUL byte ផ្លូវ Unix និង Windows ងាយរងគ្រោះ និងឯកសារសម្ងាត់ framework។",
    ],
    use: [
      "Use it to review request paths from logs or test inputs before configuring path filters.",
      "ប្រើដើម្បីពិនិត្យផ្លូវសំណើពីកំណត់ហេតុ ឬទិន្នន័យសាកល្បង មុនកំណត់តម្រងផ្លូវ។",
    ],
    lim: [
      `${HEURISTIC_EN} Patterns show intent, not that a server is vulnerable; defend by resolving and checking the canonical path on the server.`,
      `${HEURISTIC_KH} លំនាំបង្ហាញបំណង មិនមែនថាម៉ាស៊ីនមេមានភាពងាយរងគ្រោះទេ៖ ការពារដោយដោះស្រាយ និងពិនិត្យផ្លូវ canonical នៅម៉ាស៊ីនមេ។`,
    ],
    s: [
      { input: "https://example.com/files?name=../../etc/passwd" },
      { input: "/download/%252e%252e%252f%252e%252e%252fwindows/win.ini\n/a/..;/b\n/ok/path.txt" },
    ],
    rel: ["url-multiple-encoding-analyzer", "url-injection-pattern-detector", "url-security-analyzer"],
    refs: ["rfc3986", "whatwg-url", "owasp-ssrf"],
    sensitive: true,
    run: (_o: Opts, text: string) => perLine(text, traversalRow, {}, false),
  }),
  "url-injection-pattern-detector": mk({
    kh: "កម្មវិធីរកឃើញលំនាំ injection ក្នុង URL",
    ov: [
      "Checks decoded URLs for SQL, script (XSS), command, CRLF, LDAP, template, XXE and JNDI patterns and says which rule matched and after how many decoding layers.",
      "ពិនិត្យ URL ដែលបានឌិកូដរកលំនាំ SQL script (XSS) command CRLF LDAP template XXE និង JNDI ហើយប្រាប់ក្បួនណាត្រូវ និងបន្ទាប់ពីស្រទាប់ឌិកូដប៉ុន្មាន។",
    ],
    use: ["Use it to triage suspicious request lines from access logs.", "ប្រើដើម្បីតម្រៀបបន្ទាត់សំណើគួរឱ្យសង្ស័យពីកំណត់ហេតុចូលប្រើ។"],
    lim: [
      `${HEURISTIC_EN} Regular expressions are bounded and cannot catch every injection; the real defence is parameterized queries, output encoding and input validation on the server.`,
      `${HEURISTIC_KH} Regular expression មានដែនកំណត់ ហើយមិនអាចចាប់ injection ទាំងអស់ទេ៖ ការការពារពិតគឺ query ដែលមានប៉ារ៉ាម៉ែត្រ ការអ៊ិនកូដលទ្ធផល និងការផ្ទៀងផ្ទាត់ទិន្នន័យនៅម៉ាស៊ីនមេ។`,
    ],
    s: [
      { input: "https://example.com/item?id=1' OR '1'='1" },
      { input: "/s?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E\n/x?h=a%0d%0aSet-Cookie:x=1\n/y?q=${jndi:ldap://x/a}" },
    ],
    rel: ["url-path-traversal-pattern-detector", "url-encoded-payload-inspector", "url-security-analyzer"],
    refs: ["rfc3986", "whatwg-url", "owasp-redirects"],
    sensitive: true,
    run: (_o: Opts, text: string) => perLine(text, injectionRow, {}, false),
  }),
  "url-encoded-payload-inspector": mk({
    kh: "កម្មវិធីត្រួតពិនិត្យ payload អ៊ិនកូដក្នុង URL",
    ov: [
      "Lists every percent-encoded run, the decoded text, whether it is valid UTF-8, and decodes Base64 or hex looking parameter values to show what they contain (as text only, never executed).",
      "រាយរាល់ចំណែកអ៊ិនកូដ percent អត្ថបទដែលបានឌិកូដ ថាជា UTF-8 ត្រឹមត្រូវឬទេ និងឌិកូដតម្លៃប៉ារ៉ាម៉ែត្រដែលមើលទៅជា Base64 ឬ hex ដើម្បីបង្ហាញខ្លឹមសារ (ជាអត្ថបទ មិនដែលដំណើរការ)។",
    ],
    use: ["Use it to understand what a long encoded link carries before opening it.", "ប្រើដើម្បីយល់ថាតំណអ៊ិនកូដវែងផ្ទុកអ្វី មុនបើកវា។"],
    lim: [
      "Decoding is shown as text for inspection only and nothing is executed or fetched. Binary or compressed payloads appear as a hex preview; a decoded value that looks like text is not proof it is harmless.",
      "ការឌិកូដបង្ហាញជាអត្ថបទសម្រាប់ពិនិត្យតែប៉ុណ្ណោះ ហើយគ្មានអ្វីត្រូវបានដំណើរការ ឬទាញយកទេ។ payload ប្រព័ន្ធគោល ឬបង្ហាប់បង្ហាញជា hex preview ហើយតម្លៃឌិកូដដែលមើលទៅជាអត្ថបទមិនបញ្ជាក់ថាគ្មានគ្រោះថ្នាក់ទេ។",
    ],
    s: [
      { input: "https://x.test/?q=%3Cb%3Ehi%3C%2Fb%3E&d=SGVsbG8sIFdvcmxkIQ==" },
      { input: "/a?data=68656c6c6f20776f726c6421&n=%E0%9E%81%E0%9F%92%E0%9E%98%E0%9F%82%E0%9E%9A" },
    ],
    rel: ["url-multiple-encoding-analyzer", "url-injection-pattern-detector"],
    refs: ["rfc3986", "whatwg-url"],
    sensitive: true,
    run: (_o: Opts, text: string) => {
      const runs: Record<string, unknown>[] = [];
      for (const m of text.matchAll(/(?:%[0-9a-fA-F]{2}){1,200}/g)) {
        const bytes = Uint8Array.from(m[0].match(/%([0-9a-fA-F]{2})/g)!.map((h) => parseInt(h.slice(1), 16)));
        let decoded: string | null = null;
        try {
          decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch {
          decoded = null;
        }
        runs.push({
          encoded: clip(m[0], 80),
          bytes: bytes.length,
          validUtf8: decoded !== null,
          decoded: decoded !== null ? clip(decoded, 80) : null,
          hexPreview: [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join(" "),
        });
        if (runs.length >= 500) break;
      }
      const values: Record<string, unknown>[] = [];
      const u = inspect(text.split(/\s/)[0]);
      for (const [k, v] of u.params) {
        let kind = "";
        let decoded = "";
        if (/^[0-9a-fA-F]{8,}$/.test(v) && v.length % 2 === 0) {
          kind = "hex";
          decoded = (v.match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join("");
        } else if (/^[A-Za-z0-9+/_-]{8,}={0,2}$/.test(v) && v.length % 4 !== 1) {
          try {
            kind = "base64";
            decoded = atob(
              v
                .replace(/-/g, "+")
                .replace(/_/g, "/")
                .padEnd(Math.ceil(v.length / 4) * 4, "="),
            );
          } catch {
            kind = "";
          }
        }
        if (!kind) continue;
        const printable = /^[\x20-\x7e\t\r\n\u0080-\uffff]*$/.test(decoded);
        values.push({ parameter: k, looksLike: kind, decodedAsText: printable ? clip(decoded, 100) : null, printable });
      }
      return { percentEncodedRuns: runs.length, runs, encodedParameterValues: values };
    },
  }),
  "url-multiple-encoding-analyzer": mk({
    kh: "កម្មវិធីវិភាគការអ៊ិនកូដច្រើនស្រទាប់ក្នុង URL",
    ov: [
      "Decodes percent-encoding layer by layer (up to 8), showing each layer and whether the text becomes stable, because double and triple encoding is used to slip past filters.",
      "ឌិកូដ percent-encoding ម្តងមួយស្រទាប់ (រហូតដល់ ៨) បង្ហាញស្រទាប់នីមួយៗ និងថាអត្ថបទស្ថិរភាពឬទេ ព្រោះការអ៊ិនកូដពីរ ឬបីដងត្រូវបានប្រើដើម្បីគេចតម្រង។",
    ],
    use: [
      "Use it when a value still contains % after one decode, or to test how a filter normalizes input.",
      "ប្រើពេលតម្លៃនៅមាន % បន្ទាប់ពីឌិកូដម្តង ឬដើម្បីសាកល្បងរបៀបតម្រងធ្វើឱ្យទិន្នន័យទៅជាស្តង់ដារ។",
    ],
    lim: [
      "Uses decodeURIComponent semantics (UTF-8) and stops at 8 layers or at 20,000 characters per layer; invalid sequences are decoded byte-wise where possible. Servers may decode a different number of times than this tool does.",
      "ប្រើអត្ថន័យ decodeURIComponent (UTF-8) ហើយឈប់នៅ ៨ ស្រទាប់ ឬ ២០,០០០ តួអក្សរក្នុងមួយស្រទាប់៖ លំដាប់មិនត្រឹមត្រូវត្រូវបានឌិកូដតាម byte ពេលអាច។ ម៉ាស៊ីនមេអាចឌិកូដចំនួនដងខុសពីឧបករណ៍នេះ។",
    ],
    s: [{ input: "%252e%252e%252fetc%252fpasswd" }, { input: "%25252e%25252e/%2561dmin\nplain-text" }],
    rel: ["url-path-traversal-pattern-detector", "url-encoded-payload-inspector", "url-obfuscation-detector"],
    refs: ["rfc3986", "whatwg-url"],
    sensitive: true,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (line) => {
          const { layers, stable } = decodeLayers(line);
          return {
            input: clip(line, 200),
            encodingDepth: layers.length - 1,
            stable,
            layers: layers.map((l, n) => ({ layer: n, text: clip(l, 200) })),
            verdict:
              layers.length > 2
                ? "multiple encoding: normalize once, validate after decoding"
                : layers.length === 2
                  ? "single encoding"
                  : "not percent-encoded",
          };
        },
        {},
        false,
      ),
  }),
  "url-private-ip-detector": ipTool(
    "កម្មវិធីរកឃើញ IP ឯកជនក្នុង URL",
    [
      "Detects hosts that are private addresses (10/8, 172.16/12, 192.168/16, 100.64/10 CGNAT, fc00::/7), including decimal, octal, hex and IPv4-mapped IPv6 disguises.",
      "រក host ដែលជាអាសយដ្ឋានឯកជន (10/8 172.16/12 192.168/16 100.64/10 CGNAT fc00::/7) រួមទាំងទម្រង់បិទបាំង ទសភាគ octal hex និង IPv6 ជា IPv4-mapped។",
    ],
    [
      "Use it to review user-supplied URLs before a server fetches them (SSRF defence).",
      "ប្រើដើម្បីពិនិត្យ URL ដែលអ្នកប្រើផ្តល់មុនម៉ាស៊ីនមេទាញយក (ការពារ SSRF)។",
    ],
    "private",
    ["url-loopback-address-detector", "url-reserved-ip-detector", "url-ssrf-risk-analyzer"],
    [S2.split("\n")[0], S2],
  ),
  "url-loopback-address-detector": ipTool(
    "កម្មវិធីរកឃើញអាសយដ្ឋាន loopback ក្នុង URL",
    [
      "Detects loopback targets: 127.0.0.0/8, ::1, localhost names, public DNS names that point to 127.0.0.1 and disguised forms such as 2130706433 or 0x7f.1.",
      "រកគោលដៅ loopback៖ 127.0.0.0/8 ::1 ឈ្មោះ localhost ឈ្មោះ DNS សាធារណៈដែលចង្អុលទៅ 127.0.0.1 និងទម្រង់បិទបាំងដូចជា 2130706433 ឬ 0x7f.1។",
    ],
    [
      "Use it to make sure a webhook or fetch URL cannot reach the server itself.",
      "ប្រើដើម្បីប្រាកដថា URL webhook ឬទាញយកមិនអាចទៅដល់ម៉ាស៊ីនមេខ្លួនឯង។",
    ],
    "loopback",
    ["url-private-ip-detector", "url-reserved-ip-detector", "url-ssrf-risk-analyzer"],
    ["http://localhost:3000/", S1],
  ),
  "url-reserved-ip-detector": ipTool(
    "កម្មវិធីរកឃើញ IP រក្សាទុកក្នុង URL",
    [
      "Detects reserved and special-purpose addresses: 0.0.0.0/8, documentation ranges, benchmarking, 240/4, multicast, link-local and cloud metadata 169.254.169.254, and their IPv6 equivalents.",
      "រកអាសយដ្ឋានរក្សាទុក និងគោលបំណងពិសេស៖ 0.0.0.0/8 ជួរឯកសារ benchmarking 240/4 multicast link-local និង metadata cloud 169.254.169.254 ព្រមទាំង IPv6 ស្មើគ្នា។",
    ],
    ["Use it to extend an SSRF block-list beyond private and loopback ranges.", "ប្រើដើម្បីពង្រីកបញ្ជីហាមឃាត់ SSRF លើសពីជួរឯកជន និង loopback។"],
    "nonPublic",
    ["url-private-ip-detector", "url-loopback-address-detector", "url-ssrf-risk-analyzer"],
    ["http://169.254.169.254/latest/meta-data/", S3],
  ),
};

// ------------------------------------------------------------------------------------------------- SSRF
const RISKY_PORTS: Record<string, string> = {
  "21": "FTP",
  "22": "SSH",
  "23": "Telnet",
  "25": "SMTP",
  "110": "POP3",
  "135": "RPC",
  "139": "NetBIOS",
  "445": "SMB",
  "1433": "SQL Server",
  "2375": "Docker API",
  "3306": "MySQL",
  "3389": "RDP",
  "5432": "PostgreSQL",
  "5984": "CouchDB",
  "6379": "Redis",
  "9200": "Elasticsearch",
  "11211": "Memcached",
  "27017": "MongoDB",
};
const RISKY_SCHEMES = new Set(["file", "gopher", "dict", "ftp", "ldap", "ldaps", "tftp", "jar", "netdoc", "sftp", "smb", "php", "expect"]);

Object.assign(securityNetTools, {
  "url-ssrf-risk-analyzer": mk({
    kh: "កម្មវិធីវិភាគហានិភ័យ SSRF របស់ URL",
    ov: [
      "Checks where a URL would send a server-side request: loopback, private, link-local and cloud metadata addresses in any notation, internal names, wildcard DNS with an embedded IP, risky schemes and database or admin ports, and URLs nested in parameters.",
      "ពិនិត្យថា URL នឹងបញ្ជូនសំណើពីម៉ាស៊ីនមេទៅទីណា៖ អាសយដ្ឋាន loopback ឯកជន link-local និង metadata cloud ក្នុងទម្រង់ណាមួយ ឈ្មោះក្នុង DNS បន្ទាត់ជាមួយ IP បង្កប់ scheme ប្រថុយ ច្រកមូលដ្ឋានទិន្នន័យ ឬអ្នកគ្រប់គ្រង និង URL ដែលដាក់ក្នុងប៉ារ៉ាម៉ែត្រ។",
    ],
    use: [
      "Use it to review any feature that fetches a user-supplied URL: webhooks, importers, previews, PDF renderers.",
      "ប្រើដើម្បីពិនិត្យមុខងារណាដែលទាញយក URL ដែលអ្នកប្រើផ្តល់៖ webhook importer preview PDF renderer។",
    ],
    lim: [
      `${HEURISTIC_EN} No DNS lookup is made, so a name that resolves to a private address (DNS rebinding) or a redirect to one is not seen: validate the resolved IP at connection time.`,
      `${HEURISTIC_KH} មិនធ្វើ DNS lookup ទេ ដូច្នេះឈ្មោះដែលដោះស្រាយទៅអាសយដ្ឋានឯកជន (DNS rebinding) ឬ redirect ទៅវា មិនត្រូវបានឃើញទេ៖ សូមផ្ទៀងផ្ទាត់ IP ដែលដោះស្រាយពេលភ្ជាប់។`,
    ],
    s: [
      { input: "http://169.254.169.254/latest/meta-data/iam/" },
      { input: "gopher://0x7f.1:6379/_PING\nhttps://example.com/fetch?url=http://10.0.0.5/admin\nhttp://10.0.0.1.nip.io/" },
    ],
    rel: ["url-private-ip-detector", "url-loopback-address-detector", "url-reserved-ip-detector", "url-allowlist-validator"],
    refs: ["owasp-ssrf", "rfc1918", "rfc6890"],
    sensitive: true,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (line) => {
          const targets: { source: string; finding: HostFinding; scheme: string; port: string }[] = [];
          const i = inspect(line);
          targets.push({ source: "url", finding: hostFinding(line), scheme: i.scheme, port: i.port });
          for (const [k, v] of i.params) {
            const d = safeDecode(v);
            if (/^[a-z][a-z0-9+.-]*:\/\/|^\/\//i.test(d)) {
              const n = inspect(d);
              targets.push({ source: `parameter ${k}`, finding: hostFinding(d), scheme: n.scheme, port: n.port });
            }
          }
          const rows = targets.map((t) => {
            const reasons: string[] = [];
            const f = t.finding;
            if (f.loopback) reasons.push("loopback target");
            if (f.private) reasons.push("private network address");
            if (f.linkLocal) reasons.push("link-local address");
            if (f.metadata) reasons.push("cloud metadata service");
            if (f.reserved && !f.metadata) reasons.push("reserved address");
            if (f.obfuscated) reasons.push(`address written in ${f.form} form`);
            if (f.nameNote && !f.ip) reasons.push(f.nameNote);
            if (f.embeddedIp) reasons.push(`name embeds IP ${f.embeddedIp}`);
            if (RISKY_SCHEMES.has(t.scheme)) reasons.push(`scheme ${t.scheme}: can reach non-HTTP services`);
            if (RISKY_PORTS[t.port]) reasons.push(`port ${t.port} is ${RISKY_PORTS[t.port]}`);
            if (i.userinfo && t.source === "url") reasons.push("credentials in the URL");
            return {
              source: t.source,
              host: f.host,
              ip: f.ip,
              category: f.category,
              reasons,
              level: reasons.length >= 2 || f.metadata ? "high" : reasons.length ? "medium" : "none found",
            };
          });
          return {
            url: maskUrl(clip(line, 300)),
            targets: rows,
            worst: rows.some((r) => r.level === "high") ? "high" : rows.some((r) => r.level === "medium") ? "medium" : "none found",
            ...disclaimer,
          };
        },
        {},
        false,
      ),
  }),
});

// ------------------------------------------------------------------------------------------------- allow / block lists
function matchRule(rule: string, line: string): { matched: boolean; reason: string } {
  const r = rule.trim().toLowerCase();
  if (!r) return { matched: false, reason: "" };
  const i = inspect(line);
  const u = i.url;
  if (!u) return { matched: false, reason: "unparseable URL" };
  const host = u.hostname.replace(/\.$/, "");
  const slash = r.indexOf("/");
  const hostRule = slash >= 0 ? r.slice(0, slash) : r;
  const pathRule = slash >= 0 ? r.slice(slash) : "";
  let hostOk = false;
  if (hostRule.startsWith("*.")) hostOk = host.endsWith(hostRule.slice(1)) && host.length > hostRule.length - 1;
  else if (/^[a-z]+:\/\//.test(hostRule)) return { matched: false, reason: "rules are host or host/path patterns, not full URLs" };
  else hostOk = host === hostRule;
  if (!hostOk) return { matched: false, reason: "" };
  if (!pathRule) return { matched: true, reason: `host matches ${rule}` };
  const prefix = pathRule.replace(/\*$/, "");
  const ok = pathRule.endsWith("*") ? u.pathname.toLowerCase().startsWith(prefix) : u.pathname.toLowerCase() === pathRule;
  return { matched: ok, reason: ok ? `host and path match ${rule}` : "" };
}

function listValidator(kind: "allow" | "block") {
  return (o: Opts, text: string) => {
    const rules = (o.str("rules", "") ?? "")
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const schemes = (o.str("schemes", "http,https") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (rules.length === 0) fail("bNoRules");
    const rows = readLines(text, false).map((line) => {
      const i = inspect(line);
      const issues: string[] = [];
      if (!i.url) issues.push("not parseable as a URL");
      if (i.userinfo) issues.push("userinfo present: the host after @ is checked, not the text before it");
      if (i.url && i.scheme && !schemes.includes(i.scheme)) issues.push(`scheme ${i.scheme} not in the allowed scheme list`);
      if (i.url && parseIp(i.rawHost)?.obfuscated)
        issues.push("IP written in an alternate notation: compared as the address the browser uses");
      const hit = rules.map((r) => ({ r, m: matchRule(r, line) })).find((x) => x.m.matched);
      const schemeBad = i.url && i.scheme !== "" && !schemes.includes(i.scheme);
      const allowed = kind === "allow" ? !!hit && !schemeBad && !!i.url : !hit && !schemeBad && !!i.url;
      return {
        url: maskUrl(clip(line, 300)),
        host: i.host,
        decision: allowed ? "allowed" : "rejected",
        matchedRule: hit?.r ?? null,
        reason: hit?.m.reason || (kind === "allow" ? "no allow rule matched" : "no block rule matched"),
        issues,
      };
    });
    return {
      mode: kind,
      rules: rules.length,
      allowed: rows.filter((r) => r.decision === "allowed").length,
      rejected: rows.filter((r) => r.decision === "rejected").length,
      results: rows,
    };
  };
}

const rulesOpt = (kind: string): ReturnType<typeof ta> =>
  ta("rules", [
    `${kind} rules, one per line: example.com, *.example.com or example.com/path/*.`,
    `ច្បាប់ ${kind} មួយក្នុងមួយបន្ទាត់៖ example.com *.example.com ឬ example.com/path/*។`,
  ]);
const schemesOpt = tx("schemes", "http,https", ["Schemes that may pass, comma separated.", "scheme ដែលអាចឆ្លងកាត់ បំបែកដោយក្បៀស។"]);

const LIST_LIMIT: Pair = [
  "Compares the parsed host (WHATWG) with the rules: exact host, *.suffix wildcard (which does not match the bare domain) and path prefix. It does not resolve DNS, follow redirects or use the public suffix list, so combine it with an IP check on the resolved address.",
  "ប្រៀបធៀប host ដែលបានញែក (WHATWG) ជាមួយច្បាប់៖ host ពិតប្រាកដ wildcard *.suffix (មិនត្រូវនឹងដូមេនទទេ) និងបុព្វបទផ្លូវ។ វាមិនដោះស្រាយ DNS តាម redirect ឬប្រើបញ្ជី public suffix ទេ ដូច្នេះត្រូវផ្សំជាមួយការត្រួតពិនិត្យ IP ដែលបានដោះស្រាយ។",
];

Object.assign(securityNetTools, {
  "url-allowlist-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់បញ្ជីអនុញ្ញាតរបស់ URL",
    ov: [
      "Checks URLs against an allow-list of hosts, wildcard hosts and paths and shows which rule allowed each URL, using the host the browser really connects to (not the text before @ or look-alike prefixes).",
      "ពិនិត្យ URL ជាមួយបញ្ជីអនុញ្ញាតនៃ host wildcard និងផ្លូវ ហើយបង្ហាញក្បួនណាអនុញ្ញាត URL នីមួយៗ ដោយប្រើ host ដែលកម្មវិធីរុករកភ្ជាប់ពិតៗ (មិនមែនអត្ថបទមុន @ ឬបុព្វបទស្រដៀង)។",
    ],
    use: [
      "Use it to test an allow-list for redirects, webhooks and embeds, including bypass attempts such as good.com@evil.com.",
      "ប្រើដើម្បីសាកល្បងបញ្ជីអនុញ្ញាតសម្រាប់ redirect webhook និង embed រួមទាំងការព្យាយាមគេចដូចជា good.com@evil.com។",
    ],
    lim: LIST_LIMIT,
    opts: [rulesOpt("Allow"), schemesOpt],
    s: [
      {
        input: "https://example.com/a\nhttps://example.com.evil.test/\nhttps://example.com@evil.test/",
        rules: "example.com\n*.cdn.example.net",
      },
      {
        input: "https://img.cdn.example.net/x.png\nhttp://cdn.example.net/\nftp://example.com/",
        rules: "*.cdn.example.net,example.com/docs/*",
        schemes: "https",
      },
    ],
    rel: ["url-blocklist-validator", "url-open-redirect-risk-analyzer", "url-ssrf-risk-analyzer"],
    refs: ["owasp-ssrf", "owasp-redirects", "whatwg-url"],
    sensitive: true,
    run: listValidator("allow"),
  }),
  "url-blocklist-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់បញ្ជីហាមឃាត់របស់ URL",
    ov: [
      "Checks URLs against a block-list of hosts, wildcard hosts and paths and shows which rule rejected each URL; URLs with a scheme outside the allowed list are rejected as well.",
      "ពិនិត្យ URL ជាមួយបញ្ជីហាមឃាត់នៃ host wildcard និងផ្លូវ ហើយបង្ហាញក្បួនណាបដិសេធ URL នីមួយៗ។ URL ដែល scheme នៅក្រៅបញ្ជីអនុញ្ញាតក៏ត្រូវបដិសេធដែរ។",
    ],
    use: [
      "Use it to test a deny-list; remember a block-list is weaker than an allow-list for security.",
      "ប្រើដើម្បីសាកល្បងបញ្ជីបដិសេធ ហើយចងចាំថាបញ្ជីហាមឃាត់ខ្សោយជាងបញ្ជីអនុញ្ញាតសម្រាប់សុវត្ថិភាព។",
    ],
    lim: LIST_LIMIT,
    opts: [rulesOpt("Block"), schemesOpt],
    s: [
      { input: "https://bad.example/x\nhttps://good.example/", rules: "bad.example" },
      { input: "https://a.tracker.test/p\nhttps://tracker.test/\nhttps://ok.test/", rules: "*.tracker.test,ok.test/private/*" },
    ],
    rel: ["url-allowlist-validator", "url-reserved-ip-detector", "url-ssrf-risk-analyzer"],
    refs: ["owasp-ssrf", "whatwg-url", "rfc3986"],
    sensitive: true,
    run: listValidator("block"),
  }),
});
