/* URL Tools: validation module. Every validator reports problems as "code: detail" strings; none of them contacts the network. */
import { fail } from "../core/errors";
import { psl, toAsciiHost } from "../core/info";
import { bo, clip, limit, mk, nu, se, tx, type Opts, type UrlTool } from "../core/kit";
import { isIPv4, isIPv6, parseUri, pctDecode, validateUri, type UriParts } from "../core/rfc3986";
import { out } from "../core/spec";
import { parseTemplate, templateLevel } from "../core/uri-template";
import { maskUrl, parseQuery, parseWhatwg, readLines, readOne } from "../core/url-common";

type Check = (line: string, o: Opts, parts: UriParts) => string[] | Promise<string[]>;
interface Row extends Record<string, unknown> {
  input: string;
  valid: boolean;
  issues: string[];
}

const iss = (u: { code: string; detail: string }): string => (u.detail ? `${u.code}: ${clip(u.detail, 80)}` : u.code);
const rfc = (line: string, requireScheme: boolean): string[] => validateUri(line, requireScheme).issues.map(iss);
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const DANGEROUS = new Set(["javascript", "data", "vbscript", "file", "blob"]);
const hostOf = (line: string): string | null => {
  const p = parseUri(line);
  if (p.host !== undefined) return p.host;
  return /^[^/?#:@\s]+$/.test(line) || /^\[[^\]]*\]$/.test(line) ? line : null;
};

/** Domain-name rules of RFC 1123 / RFC 952 plus the DNS length limits (RFC 1035). */
export function hostIssues(host: string, o: { requireTld?: boolean; allowIp?: boolean; allowUnderscore?: boolean }): string[] {
  const r: string[] = [];
  if (host === "") return ["emptyHost"];
  if (host.startsWith("[")) {
    if (!host.endsWith("]") || !isIPv6(host.slice(1, -1))) r.push(`badIpv6: ${clip(host, 60)}`);
    else if (o.allowIp === false) r.push("ipNotAllowed");
    return r;
  }
  if (isIPv4(host)) return o.allowIp === false ? ["ipNotAllowed"] : [];
  if (/^[0-9.]+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) r.push("ambiguousIpv4: browsers read this as a number or an IP address");
  let ascii = host;
  if (/[^\x00-\x7f]/.test(host)) {
    try {
      ascii = toAsciiHost(host);
    } catch {
      return ["badIdn"];
    }
  }
  const bare = ascii.endsWith(".") ? ascii.slice(0, -1) : ascii;
  if (bare.length > 253) r.push(`hostTooLong: ${bare.length} > 253`);
  const labels = bare.split(".");
  if (labels.some((l) => l === "")) r.push("emptyLabel");
  for (const l of labels) {
    if (l === "") continue;
    if (l.length > 63) r.push(`labelTooLong: ${clip(l, 20)} (${l.length} > 63)`);
    if (/^-|-$/.test(l)) r.push(`hyphenEdge: ${clip(l, 30)}`);
    if (/^xn--/i.test(l) && !/^xn--[a-z0-9-]+$/i.test(l)) r.push(`badPunycode: ${clip(l, 30)}`);
    if (/[^A-Za-z0-9\-_]/.test(l) || (!o.allowUnderscore && l.includes("_"))) r.push(`badLabelCharacter: ${clip(l, 30)}`);
    if (/^[A-Za-z0-9]{2}--/.test(l) && !/^xn--/i.test(l)) r.push(`reservedLabel: ${clip(l, 30)}`);
  }
  if (o.requireTld !== false && labels.length < 2 && host !== "localhost") r.push("noTopLevelDomain");
  if (labels.length > 1 && /^[0-9]+$/.test(labels[labels.length - 1])) r.push("numericTld");
  return r;
}

function report(lines: string[], rows: Row[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  if (rows.length === 1) return { ...rows[0], input: maskUrl(rows[0].input), ...extra };
  const valid = rows.filter((r) => r.valid).length;
  return {
    total: lines.length,
    valid,
    invalid: lines.length - valid,
    truncated: rows.length > 1000,
    ...extra,
    results: rows.slice(0, 1000).map((r) => ({ ...r, input: maskUrl(r.input) })),
  };
}

interface Def {
  kh: string;
  ov: [string, string];
  use: [string, string];
  lim: [string, string];
  opts?: ReturnType<typeof tx>[];
  s: Parameters<typeof mk>[0]["s"];
  rel: string[];
  refs: string[];
  check: Check;
  sensitive?: boolean;
}
const NOTE_EN = "Validation is syntactic only: nothing is fetched, so a valid URL may still not exist or not respond.";
const NOTE_KH = "ការផ្ទៀងផ្ទាត់ជាវាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានទាញយកទេ ដូច្នេះ URL ត្រឹមត្រូវអាចនៅតែមិនមាន ឬមិនឆ្លើយតប។";

function validator(d: Def): UrlTool {
  return mk({
    kh: d.kh,
    ov: d.ov,
    use: d.use,
    lim: limit(`${d.lim[0]} ${NOTE_EN}`, `${d.lim[1]} ${NOTE_KH}`, { bulk: true }),
    opts: d.opts,
    s: d.s,
    rel: d.rel,
    refs: d.refs,
    sensitive: d.sensitive,
    run: async (o, text) => {
      const lines = readLines(text, true);
      const rows: Row[] = [];
      for (const l of lines) {
        const issues = await d.check(l, o, parseUri(l));
        rows.push({ input: l, valid: issues.length === 0, issues });
      }
      return report(lines, rows);
    },
  });
}

const STRICT = bo(
  "strict",
  false,
  "Also fail on issues that browsers tolerate (spaces, backslashes, raw Unicode).",
  "ចាត់ទុកថាបរាជ័យផងដែរលើបញ្ហាដែលកម្មវិធីរុករកអត់ឱន (ចន្លោះ backslash Unicode ដើម)។",
);
const WHATWG_NOTE: [string, string] = [
  "RFC 3986 rejects spaces, backslashes and raw non-ASCII characters that the WHATWG browser parser silently repairs, so a link that works in a browser can be reported invalid here.",
  "RFC 3986 បដិសេធចន្លោះ backslash និងតួអក្សរមិនមែន ASCII ដើមដែលអ្នកញែក WHATWG របស់កម្មវិធីរុករកជួសជុលដោយស្ងាត់ ដូច្នេះតំណដែលដំណើរការក្នុងកម្មវិធីរុករកអាចត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវនៅទីនេះ។",
];

function schemeCheck(schemes: string[], hostRequired: boolean): Check {
  return (l, _o, p) => {
    const r = rfc(l, true);
    const sc = (p.scheme ?? "").toLowerCase();
    if (sc && !schemes.includes(sc)) r.push(`schemeNotAllowed: ${sc} (expected ${schemes.join(" or ")})`);
    if (hostRequired && sc && schemes.includes(sc) && !p.host) r.push("missingHost");
    if (/[\s\\]/.test(l.split(/[?#]/)[0] ?? "")) r.push("browserRepairs: spaces or backslashes are repaired by browsers");
    return [...new Set(r)];
  };
}

const PORT_OPTS = [bo("allowZero", false, "Accept port 0 (reserved).", "ទទួលយកច្រក 0 (បម្រុង)។")];

export const validateTools: Record<string, UrlTool> = {
  "url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL",
    ov: [
      "Checks that each line is a valid absolute URL: RFC 3986 grammar (scheme, authority, path, query, fragment, escapes) and, in addition, whether the browser WHATWG parser accepts it, so you see both views.",
      "ពិនិត្យថាបន្ទាត់នីមួយៗជា URL ពេញលេញត្រឹមត្រូវ៖ វេយ្យាករណ៍ RFC 3986 (scheme authority path query fragment escape) និងបន្ថែមថាតើអ្នកញែក WHATWG របស់កម្មវិធីរុករកទទួលយកវាដែរឬទេ ដូច្នេះអ្នកឃើញទស្សនៈទាំងពីរ។",
    ],
    use: [
      "Use it before saving links, importing a list or calling an API with a URL taken from user input.",
      "ប្រើមុនរក្សាទុកតំណ នាំចូលបញ្ជី ឬហៅ API ដោយ URL ដែលយកពីការបញ្ចូលរបស់អ្នកប្រើ។",
    ],
    lim: [WHATWG_NOTE[0], WHATWG_NOTE[1]],
    opts: [
      STRICT,
      bo("requireHost", false, "Require a host name (rejects mailto:, urn: and similar).", "តម្រូវឲ្យមានឈ្មោះម៉ាស៊ីន (បដិសេធ mailto: urn: ។ល។)។"),
    ],
    s: [
      { input: "https://example.com/a?b=1#c\nhttps://exa mple.com/\nexample.com/path\nhttp://[::1]:8080/" },
      { input: "mailto:a@b.test\nhttp://a.test:99999/", requireHost: true },
    ],
    rel: ["uri-validator", "url-syntax-checker", "bulk-url-validator"],
    refs: ["rfc3986", "whatwg-url"],
    check: (l, o, p) => {
      const r = rfc(l, true);
      if (o.bool("requireHost", false) && !p.host) r.push("missingHost");
      const w = parseWhatwg(l);
      if (!w) r.push("whatwgRejects: the browser parser cannot read it");
      else if (r.length > 0 && !o.bool("strict", false)) return [...r, `whatwgAccepts: browsers read it as ${clip(w.href, 80)}`];
      return r;
    },
  }),
  "uri-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URI",
    ov: [
      "Validates URIs and URI references against RFC 3986 only: a scheme is required here, but any scheme is allowed (urn:, mailto:, tel:, custom app schemes). Reports the exact component and position of each fault.",
      "ផ្ទៀងផ្ទាត់ URI និងឯកសារយោង URI តាម RFC 3986 តែប៉ុណ្ណោះ៖ តម្រូវឲ្យមាន scheme ប៉ុន្តែ scheme ណាក៏អនុញ្ញាតដែរ (urn: mailto: tel: scheme កម្មវិធីផ្ទាល់ខ្លួន)។ រាយការណ៍សមាសភាគ និងទីតាំងពិតប្រាកដនៃកំហុសនីមួយៗ។",
    ],
    use: [
      "Use it for identifiers that are not web links (URNs, mailto, tag: IDs) and for strict checks of config values.",
      "ប្រើសម្រាប់ឧបករណ៍កំណត់អត្តសញ្ញាណដែលមិនមែនជាតំណគេហទំព័រ (URN mailto លេខសម្គាល់ tag:) និងការត្រួតពិនិត្យតឹងរ៉ឹងនៃតម្លៃកំណត់រចនាសម្ព័ន្ធ។",
    ],
    lim: [
      "It checks the generic RFC 3986 syntax only; scheme-specific rules (for example that http needs a host or that a tel: number is well-formed) are not applied, and IRIs with raw Unicode are reported as invalid.",
      "វាពិនិត្យវាក្យសម្ព័ន្ធ RFC 3986 ទូទៅតែប៉ុណ្ណោះ; ច្បាប់ជាក់លាក់ scheme (ឧទាហរណ៍ http ត្រូវការម៉ាស៊ីន ឬលេខ tel: ត្រឹមត្រូវ) មិនត្រូវបានអនុវត្តទេ ហើយ IRI ដែលមាន Unicode ដើមត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ។",
    ],
    s: [
      { input: "urn:isbn:0451450523\nmailto:user@example.com\nfoo://bar/baz?x#y\n//no-scheme.test/a" },
      { input: "http://a.test/%zz\nhttp://a b.test/\ntel:+855-23-123-456" },
    ],
    rel: ["url-validator", "url-syntax-checker", "uri-parser"],
    refs: ["rfc3986", "rfc3987"],
    check: (l) => rfc(l, true),
  }),
  "http-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL HTTP",
    ov: [
      "Accepts only http: and https: URLs that have a valid host and port, and flags credentials, spaces and backslashes that browsers repair silently.",
      "ទទួលយកតែ URL http: និង https: ដែលមានម៉ាស៊ីន និងច្រកត្រឹមត្រូវ ហើយសម្គាល់ព័ត៌មានផ្ទៀងផ្ទាត់ ចន្លោះ និង backslash ដែលកម្មវិធីរុករកជួសជុលដោយស្ងាត់។",
    ],
    use: ["Use it to filter a link list down to web links before crawling or importing.", "ប្រើដើម្បីត្រងបញ្ជីតំណទៅតំណគេហទំព័រមុន crawl ឬនាំចូល។"],
    lim: [
      "Only the text is checked: whether the host exists in DNS or serves HTTP is not tested, and a valid link may still be blocked, redirected or private (localhost, 10.x).",
      "មានតែអត្ថបទប៉ុណ្ណោះត្រូវបានពិនិត្យ៖ ម៉ាស៊ីនមានក្នុង DNS ឬបម្រើ HTTP មិនត្រូវបានសាកល្បងទេ ហើយតំណត្រឹមត្រូវអាចនៅតែត្រូវបានទប់ស្កាត់ បញ្ជូនបន្ត ឬឯកជន (localhost, 10.x)។",
    ],
    s: [
      { input: "http://example.com\nhttps://example.com:8443/a?b=1\nftp://example.com/\nhttps:///nohost" },
      { input: "https://user:pw@example.com/\nhttp://exa_mple.com/" },
    ],
    rel: ["https-url-validator", "url-validator", "url-hostname-validator"],
    refs: ["rfc9110", "rfc3986", "whatwg-url"],
    check: (l, o, p) => {
      const r = schemeCheck(["http", "https"], true)(l, o, p) as string[];
      if (p.userinfo !== undefined) r.push("credentialsInUrl: user information is deprecated and masked in reports");
      return r;
    },
  }),
  "https-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL HTTPS",
    ov: [
      "Accepts only https: URLs with a valid host, and tells you when the URL would be fine over http: but fails the HTTPS-only rule.",
      "ទទួលយកតែ URL https: ដែលមានម៉ាស៊ីនត្រឹមត្រូវ ហើយប្រាប់អ្នកពេល URL នឹងល្អលើ http: ប៉ុន្តែបរាជ័យច្បាប់ HTTPS តែប៉ុណ្ណោះ។",
    ],
    use: [
      "Use it to enforce HTTPS in redirect targets, webhooks and OAuth redirect URIs.",
      "ប្រើដើម្បីបង្ខំ HTTPS ក្នុងគោលដៅបញ្ជូនបន្ត webhook និង OAuth redirect URI។",
    ],
    lim: [
      "Only the scheme and syntax are checked, not the certificate, TLS version or HSTS. localhost over http is rejected unless you allow it.",
      "មានតែ scheme និងវាក្យសម្ព័ន្ធប៉ុណ្ណោះត្រូវបានពិនិត្យ មិនមែនវិញ្ញាបនបត្រ កំណែ TLS ឬ HSTS ទេ។ localhost លើ http ត្រូវបានបដិសេធ លុះត្រាតែអ្នកអនុញ្ញាត។",
    ],
    opts: [
      bo(
        "allowLocalhostHttp",
        false,
        "Accept http://localhost and 127.0.0.1 (development).",
        "ទទួលយក http://localhost និង 127.0.0.1 (ការអភិវឌ្ឍ)។",
      ),
    ],
    s: [
      { input: "https://example.com/a\nhttp://example.com/a\nhttps://exa mple.com" },
      { input: "http://localhost:3000/cb\nhttps://127.0.0.1/", allowLocalhostHttp: true },
    ],
    rel: ["http-url-validator", "url-validator", "http-to-https-url-converter"],
    refs: ["rfc9110", "rfc6454", "rfc3986"],
    check: (l, o, p) => {
      const local =
        o.bool("allowLocalhostHttp", false) &&
        p.scheme?.toLowerCase() === "http" &&
        /^(?:localhost|127\.0\.0\.1|\[::1\])$/i.test(p.host ?? "");
      if (local) return rfc(l, true);
      const r = schemeCheck(["https"], true)(l, o, p) as string[];
      if (p.scheme?.toLowerCase() === "http") r.push("insecureScheme: use https");
      return r;
    },
  }),
  "ftp-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL FTP",
    ov: [
      "Validates ftp:// and ftps:// (and sftp://) URLs: host, port (21 by default), optional user information and the ;type=a/i/d suffix of RFC 1738.",
      "ផ្ទៀងផ្ទាត់ URL ftp:// និង ftps:// (និង sftp://)៖ ម៉ាស៊ីន ច្រក (លំនាំដើម 21) ព័ត៌មានអ្នកប្រើជាជម្រើស និងបច្ច័យ ;type=a/i/d នៃ RFC 1738។",
    ],
    use: [
      "Use it for download lists and legacy deployment configs. FTP sends passwords in clear text, so prefer sftp or ftps.",
      "ប្រើសម្រាប់បញ្ជីទាញយក និងការកំណត់ចាស់។ FTP ផ្ញើពាក្យសម្ងាត់ជាអត្ថបទច្បាស់ ដូច្នេះចូលចិត្ត sftp ឬ ftps។",
    ],
    lim: [
      "Modern browsers no longer support ftp: links at all, so a valid ftp URL may do nothing when clicked. The ;type= parameter is checked only for the values a, i and d.",
      "កម្មវិធីរុករកទំនើបលែងគាំទ្រតំណ ftp: ទាល់តែសោះ ដូច្នេះ URL ftp ត្រឹមត្រូវអាចមិនធ្វើអ្វីពេលចុច។ ប៉ារ៉ាម៉ែត្រ ;type= ត្រូវបានពិនិត្យសម្រាប់តែតម្លៃ a i និង d។",
    ],
    s: [
      { input: "ftp://ftp.example.com/pub/file.txt\nftps://user@files.example.com:990/a;type=i\nftp://a.test/b;type=z\nsftp://a.test/b" },
      { input: "ftp://:21/a\nftp://example.com:70000/" },
    ],
    rel: ["url-validator", "url-port-validator", "url-scheme-validator"],
    refs: ["rfc3986", "iana-uri-schemes"],
    check: (l, o, p) => {
      const r = schemeCheck(["ftp", "ftps", "sftp"], true)(l, o, p) as string[];
      const t = /;type=([^;/?#]*)$/i.exec(p.path);
      if (t && !["a", "i", "d"].includes(t[1].toLowerCase())) r.push(`badFtpType: ${t[1]}`);
      if (p.scheme?.toLowerCase() === "ftp") r.push("plaintextProtocol: ftp sends passwords unencrypted");
      return r.filter((x) => o.bool("strict", false) || !x.startsWith("plaintextProtocol"));
    },
    opts: [STRICT],
  }),
  "websocket-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL WebSocket",
    ov: [
      "Validates ws:// and wss:// URLs as RFC 6455 requires: a host is needed, the fragment must be empty and the default ports are 80 and 443.",
      "ផ្ទៀងផ្ទាត់ URL ws:// និង wss:// ដូច RFC 6455 តម្រូវ៖ ត្រូវការម៉ាស៊ីន fragment ត្រូវតែទទេ ហើយច្រកលំនាំដើមគឺ 80 និង 443។",
    ],
    use: [
      "Use it before connecting a client to a WebSocket endpoint or storing the URL in a configuration file.",
      "ប្រើមុនភ្ជាប់អតិថិជនទៅ endpoint WebSocket ឬរក្សាទុក URL ក្នុងឯកសារកំណត់រចនាសម្ព័ន្ធ។",
    ],
    lim: [
      "Only the URL is checked, not the handshake or the Origin policy; browsers refuse ws: from an https page (mixed content). http(s) URLs are reported as the wrong scheme rather than converted.",
      "មានតែ URL ប៉ុណ្ណោះត្រូវបានពិនិត្យ មិនមែន handshake ឬគោលការណ៍ Origin ទេ; កម្មវិធីរុករកបដិសេធ ws: ពីទំព័រ https (មាតិកាចម្រុះ)។ URL http(s) ត្រូវបានរាយការណ៍ថា scheme ខុស ជាជាងបំប្លែង។",
    ],
    s: [
      { input: "wss://chat.example.com/socket?token=abc\nws://localhost:8080/ws\nhttps://example.com/\nws://a.test/x#frag" },
      { input: "wss://a.test:443/s\nws:///x" },
    ],
    rel: ["http-url-validator", "url-scheme-validator", "url-validator"],
    refs: ["rfc6455", "rfc3986"],
    check: (l, o, p) => {
      const r = schemeCheck(["ws", "wss"], true)(l, o, p) as string[];
      if (p.fragment !== undefined && p.fragment !== "") r.push("fragmentNotAllowed: WebSocket URLs must not have a fragment");
      return r;
    },
  }),
  "relative-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL ធៀប",
    ov: [
      "Checks that each line is a valid relative reference (no scheme): network-path (//host/a), absolute-path (/a), relative-path (a/b, ../c), query-only (?x) or fragment-only (#y), and names which kind it is.",
      "ពិនិត្យថាបន្ទាត់នីមួយៗជាឯកសារយោងធៀបត្រឹមត្រូវ (គ្មាន scheme)៖ network-path (//host/a) absolute-path (/a) relative-path (a/b, ../c) query-only (?x) ឬ fragment-only (#y) ហើយប្រាប់ថាជាប្រភេទអ្វី។",
    ],
    use: [
      "Use it to check href values in templates and Markdown before they are resolved against a base URL.",
      "ប្រើដើម្បីពិនិត្យតម្លៃ href ក្នុងគំរូ និង Markdown មុនពួកវាត្រូវបានដោះស្រាយទល់នឹង URL មូលដ្ឋាន។",
    ],
    lim: [
      "A segment such as a:b is a scheme by the grammar, so a relative path whose first segment has a colon must be written ./a:b; it is reported as an absolute URL here. The kind says nothing about whether the target exists.",
      "ផ្នែកដូច a:b ជា scheme តាមវេយ្យាករណ៍ ដូច្នេះ path ធៀបដែលផ្នែកដំបូងមានចុចពីរគូស្របត្រូវសរសេរ ./a:b; វាត្រូវបានរាយការណ៍ជា URL ពេញលេញនៅទីនេះ។ ប្រភេទមិនប្រាប់ថាគោលដៅមានឬអត់ទេ។",
    ],
    s: [{ input: "../img/a.png\n/root/x\n//cdn.test/x.js\n?page=2\n#top\nhttps://example.com/" }, { input: "./a:b\ndir/file name.txt" }],
    rel: ["absolute-url-validator", "relative-to-absolute-url-converter", "url-validator"],
    refs: ["rfc3986", "whatwg-url"],
    check: (l, _o, p) => {
      if (p.scheme !== undefined) return [`hasScheme: ${p.scheme} (this is an absolute URL)`];
      return rfc(l, false);
    },
  }),
  "absolute-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL ពេញលេញ",
    ov: [
      "Checks that each line is an absolute URL (scheme present) without a fragment requirement, and lets you demand a host, restrict the schemes and forbid credentials.",
      "ពិនិត្យថាបន្ទាត់នីមួយៗជា URL ពេញលេញ (មាន scheme) ហើយអនុញ្ញាតឲ្យអ្នកតម្រូវម៉ាស៊ីន កំណត់ scheme និងហាមឃាត់ព័ត៌មានផ្ទៀងផ្ទាត់។",
    ],
    use: [
      "Use it for settings that must be complete links (callback URLs, canonical URLs, sitemap entries).",
      "ប្រើសម្រាប់ការកំណត់ដែលត្រូវតែជាតំណពេញលេញ (callback URL canonical URL ធាតុ sitemap)។",
    ],
    lim: [
      "RFC 3986 calls a URI without a fragment 'absolute'; this tool follows the everyday meaning (scheme present, fragment allowed). Host and scheme restrictions are plain text comparisons.",
      "RFC 3986 ហៅ URI គ្មាន fragment ថា 'absolute'; ឧបករណ៍នេះធ្វើតាមន័យប្រចាំថ្ងៃ (មាន scheme អនុញ្ញាត fragment)។ ការកំណត់ម៉ាស៊ីន និង scheme គឺជាការប្រៀបធៀបអត្ថបទធម្មតា។",
    ],
    opts: [
      tx("schemes", "", "Allowed schemes, comma-separated (empty allows any).", "scheme ដែលអនុញ្ញាត បំបែកដោយក្បៀស (ទទេអនុញ្ញាតទាំងអស់)។"),
      bo("requireHost", true, "Require a host.", "តម្រូវឲ្យមានម៉ាស៊ីន។"),
      bo("noCredentials", false, "Reject user:password@.", "បដិសេធ user:password@។"),
    ],
    s: [
      { input: "https://example.com/a#x\n/relative\nexample.com\nmailto:a@b.test" },
      { input: "https://u:p@example.com/\nftp://a.test/", schemes: "https", noCredentials: true },
    ],
    rel: ["relative-url-validator", "url-validator", "url-scheme-validator"],
    refs: ["rfc3986", "whatwg-url"],
    check: (l, o, p) => {
      const r = rfc(l, true);
      const allowed = (o.str("schemes", "") ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (allowed.length && p.scheme && !allowed.includes(p.scheme.toLowerCase())) r.push(`schemeNotAllowed: ${p.scheme}`);
      if (o.bool("requireHost", true) && !p.host) r.push("missingHost");
      if (o.bool("noCredentials", false) && p.userinfo !== undefined) r.push("credentialsNotAllowed");
      return r;
    },
  }),
  "domain-url-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ដែននៃ URL",
    ov: [
      "Checks that the URL host is a real domain name: valid labels, a known public suffix from the bundled Public Suffix List, not an IP address and not localhost. IDN hosts are checked in their xn-- form.",
      "ពិនិត្យថាម៉ាស៊ីន URL ជាឈ្មោះដែនពិត៖ ស្លាកត្រឹមត្រូវ public suffix ដែលស្គាល់ពីបញ្ជី Public Suffix ដែលភ្ជាប់មកជាមួយ មិនមែនអាសយដ្ឋាន IP និងមិនមែន localhost។ ម៉ាស៊ីន IDN ត្រូវបានពិនិត្យក្នុងទម្រង់ xn-- របស់វា។",
    ],
    use: [
      "Use it to accept only public internet domains in sign-up forms, allow-lists and link audits.",
      "ប្រើដើម្បីទទួលយកតែដែនអ៊ីនធឺណិតសាធារណៈក្នុងទម្រង់ចុះឈ្មោះ បញ្ជីអនុញ្ញាត និងការត្រួតពិនិត្យតំណ។",
    ],
    lim: [
      "The list is a snapshot shipped with the app and new top-level domains appear regularly; a syntactically valid name under an unknown suffix is reported, not accepted. It says nothing about whether the domain is registered.",
      "បញ្ជីជារូបថតដែលភ្ជាប់មកជាមួយកម្មវិធី ហើយដែនកំរិតកំពូលថ្មីលេចឡើងជាប្រចាំ; ឈ្មោះត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធក្រោម suffix មិនស្គាល់ត្រូវបានរាយការណ៍ មិនមែនទទួលយកទេ។ វាមិនប្រាប់ថាដែនត្រូវបានចុះបញ្ជីឬទេ។",
    ],
    opts: [
      bo(
        "allowPrivate",
        false,
        "Count private suffixes (github.io, blogspot.com) as public suffixes.",
        "រាប់ suffix ឯកជន (github.io blogspot.com) ជា public suffix។",
      ),
    ],
    s: [
      {
        input: "https://www.example.co.uk/a\nhttps://bücher.example/\nhttps://192.168.0.1/\nhttp://localhost/\nhttps://example.invalidtld/",
      },
      { input: "https://user.github.io/\nhttps://a_b.example.com/", allowPrivate: true },
    ],
    rel: ["url-hostname-validator", "url-domain-extractor", "http-url-validator"],
    refs: ["public-suffix", "rfc1123", "rfc5890"],
    check: async (l, o, p) => {
      const host = (p.host ?? hostOf(l) ?? "").replace(/\.$/, "");
      if (host === "") return ["missingHost"];
      const r = hostIssues(host, { allowIp: false });
      if (r.length) return r;
      let ascii = host.toLowerCase();
      try {
        ascii = toAsciiHost(host);
      } catch {
        return ["badIdn"];
      }
      if (ascii === "localhost" || ascii.endsWith(".localhost")) return ["notPublicDomain: localhost"];
      const s = await psl(ascii, o.bool("allowPrivate", false));
      if (!s.domain) return [`unknownPublicSuffix: ${clip(ascii, 60)}`];
      return [];
    },
  }),
  "url-hostname-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ឈ្មោះម៉ាស៊ីនរបស់ URL",
    ov: [
      "Validates host names and the host part of URLs: DNS label rules (1 to 63 characters, letters, digits and hyphens, no leading or trailing hyphen), 253-character total, IPv4 and IPv6 literals, trailing dot and IDN (checked as xn--).",
      "ផ្ទៀងផ្ទាត់ឈ្មោះម៉ាស៊ីន និងផ្នែកម៉ាស៊ីននៃ URL៖ ច្បាប់ស្លាក DNS (១ ដល់ ៦៣ តួអក្សរ អក្សរ ខ្ទង់ និងសញ្ញា - គ្មាន - ខាងដើម ឬចុង) សរុប ២៥៣ តួអក្សរ ម៉ាស៊ីន IPv4 និង IPv6 ចុចចុង និង IDN (ត្រួតពិនិត្យជា xn--)។",
    ],
    use: [
      "Use it to check server names in configs, certificates requests and form fields.",
      "ប្រើដើម្បីពិនិត្យឈ្មោះម៉ាស៊ីនក្នុងការកំណត់ សំណើវិញ្ញាបនបត្រ និងវាលទម្រង់។",
    ],
    lim: [
      "Underscores are common in DNS records (SRV, DKIM) but not valid in host names that browsers or certificates use, so they are errors unless allowed. Browsers also read numeric hosts such as 1.2.3 or 0x7f.1 as IP addresses, which is flagged as ambiguous.",
      "សញ្ញា underscore ជាទូទៅក្នុងកំណត់ត្រា DNS (SRV, DKIM) ប៉ុន្តែមិនត្រឹមត្រូវក្នុងឈ្មោះម៉ាស៊ីនដែលកម្មវិធីរុករក ឬវិញ្ញាបនបត្រប្រើទេ ដូច្នេះវាជាកំហុស លុះត្រាតែអនុញ្ញាត។ កម្មវិធីរុករកក៏អានម៉ាស៊ីនជាលេខដូច 1.2.3 ឬ 0x7f.1 ជាអាសយដ្ឋាន IP ដែលត្រូវបានសម្គាល់ថាមិនច្បាស់។",
    ],
    opts: [
      bo("requireTld", true, "Require at least two labels (localhost is exempt).", "តម្រូវឲ្យមានស្លាកយ៉ាងហោចណាស់ពីរ (localhost លើកលែង)។"),
      bo("allowIp", true, "Accept IP address literals.", "ទទួលយកអាសយដ្ឋាន IP ដើម។"),
      bo("allowUnderscore", false, "Accept underscores in labels.", "ទទួលយក underscore ក្នុងស្លាក។"),
    ],
    s: [
      {
        input:
          "example.com\nhttps://sub.example.co.uk:8080/a\n-bad-.example.com\nexa mple.com\nhttps://[2001:db8::1]/\n" +
          "a".repeat(64) +
          ".com",
      },
      { input: "_dmarc.example.com\n1.2.3\nlocalhost", allowUnderscore: true, requireTld: false },
    ],
    rel: ["domain-url-validator", "url-port-validator", "url-hostname-extractor"],
    refs: ["rfc1123", "rfc3986", "rfc5890"],
    check: (l, o) => {
      const h = hostOf(l);
      if (h === null) return ["noHost: not a URL with a host or a bare host name"];
      return hostIssues(h, {
        requireTld: o.bool("requireTld", true),
        allowIp: o.bool("allowIp", true),
        allowUnderscore: o.bool("allowUnderscore", false),
      });
    },
  }),
  "url-port-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ច្រកនៃ URL",
    ov: [
      "Validates ports in URLs (https://host:8080/), in host:port pairs and as bare numbers: digits only, 0 to 65535, and tells whether it is the scheme default, a well-known port (below 1024) or a registered or dynamic one.",
      "ផ្ទៀងផ្ទាត់ច្រកក្នុង URL (https://host:8080/) គូ host:port និងលេខទទេ៖ ខ្ទង់តែប៉ុណ្ណោះ 0 ដល់ 65535 ហើយប្រាប់ថាជាលំនាំដើមរបស់ scheme ច្រកល្បី (ក្រោម 1024) ឬច្រកចុះបញ្ជី ឬថាមវន្ត។",
    ],
    use: [
      "Use it for configs, firewall rules and links that carry an explicit port.",
      "ប្រើសម្រាប់ការកំណត់ ច្បាប់ firewall និងតំណដែលមានច្រកច្បាស់លាស់។",
    ],
    lim: [
      "Port 0 is reserved and rejected unless allowed; a port number greater than 65535 is an error in RFC 3986 syntax but some old clients wrap it. Whether anything listens on the port is not tested.",
      "ច្រក 0 ជាបម្រុង ហើយត្រូវបានបដិសេធ លុះត្រាតែអនុញ្ញាត; លេខច្រកធំជាង 65535 ជាកំហុសក្នុងវាក្យសម្ព័ន្ធ RFC 3986 ប៉ុន្តែអតិថិជនចាស់ខ្លះរុំវា។ ថាតើមានអ្វីស្តាប់លើច្រកត្រូវបានសាកល្បងឬអត់ទេ។",
    ],
    opts: PORT_OPTS,
    s: [
      { input: "https://example.com:8443/a\nexample.com:80\n443\nhttp://a.test:99999/\nhttp://a.test:80a/" },
      { input: "http://a.test:/x\nhttp://a.test:0/", allowZero: true },
    ],
    rel: ["url-hostname-validator", "url-default-port-remover", "url-port-extractor"],
    refs: ["rfc3986", "iana-uri-schemes"],
    check: (l, o, p) => {
      let port: string | undefined;
      if (/^\d+$/.test(l)) port = l;
      else if (p.authority !== undefined) port = p.port;
      else {
        const m = /^(?:\[[^\]]*\]|[^:/?#]+):(.*)$/.exec(l);
        port = m ? m[1] : undefined;
      }
      if (port === undefined) return ["noPort: no port in this line (the scheme default applies)"];
      if (port === "") return p.scheme ? [] : ["emptyPort"];
      if (!/^\d+$/.test(port)) return [`notNumeric: ${clip(port, 20)}`];
      const n = Number(port);
      const r: string[] = [];
      if (n > 65535) r.push(`outOfRange: ${clip(port, 20)} > 65535`);
      else if (n === 0 && !o.bool("allowZero", false)) r.push("reservedPort: 0");
      if (/^0\d/.test(port)) r.push(`leadingZeros: ${port}`);
      return r;
    },
  }),
  "url-path-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ path នៃ URL",
    ov: [
      "Validates the path of a URL or a bare path: allowed characters, percent-escapes, invalid UTF-8 escapes, dot segments, encoded traversal (%2e%2e, %2f), repeated slashes, backslashes and NUL bytes.",
      "ផ្ទៀងផ្ទាត់ path នៃ URL ឬ path ទទេ៖ តួអក្សរដែលអនុញ្ញាត percent-escape escape UTF-8 មិនត្រឹមត្រូវ ផ្នែក dot traversal ដែលអ៊ិនកូដ (%2e%2e, %2f) slash ស្ទួន backslash និងបៃ NUL។",
    ],
    use: [
      "Use it to vet user-supplied paths before they reach a file system or router, and to audit logs for traversal attempts.",
      "ប្រើដើម្បីត្រួតពិនិត្យ path ដែលអ្នកប្រើផ្តល់មុនវាដល់ប្រព័ន្ធឯកសារ ឬ router និងត្រួតពិនិត្យកំណត់ហេតុរកការព្យាយាម traversal។",
    ],
    lim: [
      "This is a lint, not a security boundary: servers decode paths in different ways (double decoding, backslash as slash, overlong UTF-8), so enforce access rules after your own normalization on the server.",
      "នេះជា lint មិនមែនព្រំដែនសុវត្ថិភាពទេ៖ ម៉ាស៊ីនបម្រើឌីកូដ path តាមរបៀបខុសគ្នា (ឌីកូដទ្វេដង backslash ជា slash UTF-8 វែងពេក) ដូច្នេះអនុវត្តច្បាប់ចូលប្រើបន្ទាប់ពីការធ្វើឲ្យជាស្តង់ដាររបស់អ្នកលើម៉ាស៊ីនបម្រើ។",
    ],
    s: [
      { input: "/a/b/c.txt\n/a/../b\n/a/%2e%2e/%2E%2e/etc/passwd\n/a//b\n/a b\n/caf%C3%A9\n/bad%ZZ\n/x%FFy" },
      { input: "https://example.com/a/b?x=1#f\n/a\\b\n/a%00b" },
    ],
    rel: ["url-path-normalizer", "url-dot-segment-resolver", "url-character-validator"],
    refs: ["rfc3986", "owasp-redirects"],
    check: (l, o, p) => {
      const path = p.authority !== undefined || p.scheme !== undefined || /^[^/]/.test(l) === false ? p.path : l.split(/[?#]/)[0];
      const r: string[] = [];
      for (const u of validateUri(path, false).issues) if (u.code !== "colonInFirstSegment") r.push(iss(u));
      const dec = pctDecode(path);
      if (!dec.valid) r.push("invalidUtf8: escapes do not form valid UTF-8");
      if (/%00|\u0000/.test(path)) r.push("nulByte");
      if (/\\|%5c/i.test(path)) r.push("backslash: servers may treat it as a slash");
      if (/(^|\/)(?:\.|%2e){2}(\/|$)/i.test(path) && /%2e/i.test(path)) r.push("encodedTraversal: %2e in a dot segment");
      else if (/(^|\/)\.\.(\/|$)/.test(path)) r.push("dotDotSegment: climbs out of the directory");
      if (/%2f/i.test(path)) r.push("encodedSlash: %2f is not a separator but many servers treat it as one");
      if (o.bool("strict", false) && /\/\//.test(path)) r.push("emptySegment: repeated slash");
      return [...new Set(r)];
    },
    opts: [STRICT],
  }),
  "url-query-string-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ខ្សែ query នៃ URL",
    ov: [
      "Validates a query string (with or without a leading ?, or a full URL): allowed characters, percent-escapes, valid UTF-8, empty names, empty pairs (a=1&&b=2) and a semicolon used as a separator. Duplicate names are listed as information.",
      "ផ្ទៀងផ្ទាត់ខ្សែ query (មាន ឬគ្មាន ? ខាងមុខ ឬ URL ពេញ)៖ តួអក្សរដែលអនុញ្ញាត percent-escape UTF-8 ត្រឹមត្រូវ ឈ្មោះទទេ គូទទេ (a=1&&b=2) និងសញ្ញាចុចក្បៀសប្រើជាសញ្ញាបំបែក។ ឈ្មោះស្ទួនត្រូវបានរាយជាព័ត៌មាន។",
    ],
    use: [
      "Use it to check generated links, API request lines and logs for malformed queries.",
      "ប្រើដើម្បីពិនិត្យតំណដែលបានបង្កើត បន្ទាត់សំណើ API និងកំណត់ហេតុរក query ខូច។",
    ],
    lim: [
      "RFC 3986 gives the query no inner structure: the name=value and & rules are the HTML form convention, and a semicolon separator (old W3C advice) is accepted only as a warning. A + is a space only in form encoding, so it is not flagged.",
      "RFC 3986 មិនផ្តល់រចនាសម្ព័ន្ធខាងក្នុងដល់ query ទេ៖ ច្បាប់ name=value និង & ជាទម្លាប់ទម្រង់ HTML ហើយសញ្ញាបំបែកចុចក្បៀស (ដំបូន្មាន W3C ចាស់) ត្រូវបានទទួលយកជាការព្រមានតែប៉ុណ្ណោះ។ + គឺជាចន្លោះតែក្នុងការអ៊ិនកូដទម្រង់ ដូច្នេះវាមិនត្រូវបានសម្គាល់។",
    ],
    s: [{ input: "?q=cats&page=2\nq=a b&x\n=novalue&&k=%zz\na=1;b=2\nhttps://example.com/p?id=1&id=2" }, { input: "a=%C3%A9&b=%FF" }],
    rel: ["query-parameter-validator", "url-fragment-validator", "query-parameter-parser"],
    refs: ["rfc3986", "whatwg-url", "mdn-urlsearchparams"],
    check: (l) => {
      const p = parseUri(l);
      const q = p.scheme !== undefined || p.authority !== undefined || l.includes("?") ? p.query : l.replace(/^\?/, "");
      if (q === undefined) return ["noQuery: no query string in this line"];
      const r: string[] = [];
      const v = validateUri(`?${q}`, false).issues;
      for (const u of v) r.push(iss(u));
      if (!pctDecode(q).valid) r.push("invalidUtf8: escapes do not form valid UTF-8");
      if (/;/.test(q) && !q.includes("&")) r.push("semicolonSeparator: servers rarely split on ;");
      const pairs = q === "" ? [] : q.split("&");
      if (pairs.some((x) => x === "")) r.push("emptyPair: repeated or trailing &");
      if (pairs.some((x) => x.startsWith("="))) r.push("emptyName: a pair starts with =");
      const names = parseQuery(q).map((x) => x.key);
      const dup = names.filter((n, i) => names.indexOf(n) !== i);
      if (dup.length) r.push(`info duplicateNames: ${[...new Set(dup)].slice(0, 5).join(", ")}`);
      return r.filter((x) => !x.startsWith("info ")).length === 0 ? r.filter((x) => !x.startsWith("info ")) : r;
    },
  }),
  "url-fragment-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ fragment នៃ URL",
    ov: [
      "Validates the #fragment of a URL or a bare fragment: allowed characters, percent-escapes, unescaped # and the special :~:text= text directive of browsers, which is reported separately.",
      "ផ្ទៀងផ្ទាត់ #fragment នៃ URL ឬ fragment ទទេ៖ តួអក្សរដែលអនុញ្ញាត percent-escape # ដែលមិនបាន escape និងសេចក្តីបង្គាប់អត្ថបទពិសេស :~:text= របស់កម្មវិធីរុករក ដែលត្រូវបានរាយការណ៍ដោយឡែក។",
    ],
    use: [
      "Use it to check anchor links, single-page-app routes (#/users/4) and text-fragment links.",
      "ប្រើដើម្បីពិនិត្យតំណយុថ្កា ផ្លូវកម្មវិធីទំព័រតែមួយ (#/users/4) និងតំណ text-fragment។",
    ],
    lim: [
      "A fragment is never sent to the server, so it cannot be verified there; whether an element with that id exists in the page is not tested. A second # inside a fragment is invalid in RFC 3986 but browsers keep it.",
      "fragment មិនត្រូវបានផ្ញើទៅម៉ាស៊ីនបម្រើទេ ដូច្នេះវាមិនអាចផ្ទៀងផ្ទាត់នៅទីនោះ; ថាតើធាតុដែលមាន id នោះមានក្នុងទំព័រត្រូវបានសាកល្បងឬអត់ទេ។ # ទីពីរក្នុង fragment មិនត្រឹមត្រូវក្នុង RFC 3986 ប៉ុន្តែកម្មវិធីរុករករក្សាវា។",
    ],
    s: [
      {
        input:
          "https://example.com/doc#section-2\n#top\nhttps://a.test/#a#b\nhttps://a.test/#bad%zz\nhttps://a.test/p#:~:text=hello,world\nhttps://a.test/nofragment",
      },
      { input: "#/users/4?tab=info\n#white space" },
    ],
    rel: ["url-fragment-extractor", "url-fragment-remover", "url-query-string-validator"],
    refs: ["rfc3986", "whatwg-url"],
    check: (l) => {
      const hash = l.indexOf("#");
      if (hash < 0) return ["noFragment: no # in this line"];
      const f = l.slice(hash + 1);
      const r: string[] = [];
      for (const u of validateUri(`#${f}`, false).issues) r.push(iss(u));
      if (f.includes("#")) r.push("secondHash: an unescaped # inside the fragment");
      if (!pctDecode(f).valid) r.push("invalidUtf8: escapes do not form valid UTF-8");
      if (f.includes(":~:") && !/:~:text=[^&]+/.test(f)) r.push("badTextDirective: expected :~:text=...");
      return r;
    },
  }),
  "url-scheme-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ scheme នៃ URL",
    ov: [
      "Validates URL schemes (from URLs or bare names): a letter followed by letters, digits, + - . only, 1 to 32 characters recommended, case folded to lower case. Marks well-known schemes and those that run or embed code (javascript, data, vbscript, blob, file).",
      "ផ្ទៀងផ្ទាត់ scheme របស់ URL (ពី URL ឬឈ្មោះទទេ)៖ អក្សរមួយតាមដោយអក្សរ ខ្ទង់ + - . តែប៉ុណ្ណោះ ១ ដល់ ៣២ តួអក្សរត្រូវបានណែនាំ ប្តូរជាអក្សរតូច។ សម្គាល់ scheme ដែលស្គាល់ និងអ្វីដែលដំណើរការ ឬបង្កប់កូដ (javascript data vbscript blob file)។",
    ],
    use: [
      "Use it to build allow-lists for redirect targets and link attributes, and to check custom app schemes.",
      "ប្រើដើម្បីបង្កើតបញ្ជីអនុញ្ញាតសម្រាប់គោលដៅបញ្ជូនបន្ត និងគុណលក្ខណៈតំណ និងពិនិត្យ scheme កម្មវិធីផ្ទាល់ខ្លួន។",
    ],
    lim: [
      "Registration with IANA is not checked online; the 'known' flag comes from a short built-in list. Browsers ignore tabs and newlines inside the scheme, so the text is checked as written and an obfuscated javascript: is reported as invalid, not allowed.",
      "ការចុះបញ្ជីជាមួយ IANA មិនត្រូវបានពិនិត្យតាមអ៊ីនធឺណិតទេ; ទង់ 'ស្គាល់' មកពីបញ្ជីខ្លីដែលភ្ជាប់មកជាមួយ។ កម្មវិធីរុករកមិនអើពើ tab និងបន្ទាត់ថ្មីក្នុង scheme ដូច្នេះអត្ថបទត្រូវបានពិនិត្យដូចដែលសរសេរ ហើយ javascript: ដែលបិទបាំងត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ មិនមែនអនុញ្ញាតទេ។",
    ],
    opts: [
      tx("allowed", "", "Allowed schemes, comma-separated (empty means any).", "scheme ដែលអនុញ្ញាត បំបែកដោយក្បៀស (ទទេមានន័យថាណាមួយ)។"),
      bo(
        "allowDangerous",
        false,
        "Do not fail on javascript:, data:, vbscript:, blob: and file:.",
        "កុំបរាជ័យលើ javascript: data: vbscript: blob: និង file:។",
      ),
    ],
    s: [
      { input: "https://example.com\nmailto:a@b.test\nmy-app://open\njavascript:alert(1)\n1http://x\nht tp://x" },
      { input: "ssh://git@host\nweb+demo:thing\nftp://a.test", allowed: "ssh,ftp,https", allowDangerous: true },
    ],
    rel: ["url-protocol-extractor", "url-sanitizer", "url-validator"],
    refs: ["rfc3986", "iana-uri-schemes", "owasp-redirects"],
    check: (l, o) => {
      const raw = /^([^:/?#]*):/.exec(l);
      const s = raw ? raw[1] : /^[A-Za-z][A-Za-z0-9+.-]*$/.test(l) ? l : null;
      if (s === null) return ["noScheme: no scheme followed by ':' in this line"];
      const r: string[] = [];
      if (!/^[A-Za-z]/.test(s)) r.push("mustStartWithLetter");
      if (/[^A-Za-z0-9+.-]/.test(s)) r.push(`badCharacter: ${clip(JSON.stringify(s), 40)}`);
      if (s.length > 32) r.push("tooLong: over 32 characters");
      const lc = s.toLowerCase();
      const allowed = (o.str("allowed", "") ?? "")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      if (!r.length && allowed.length && !allowed.includes(lc)) r.push(`notAllowed: ${lc}`);
      if (!r.length && DANGEROUS.has(lc) && !o.bool("allowDangerous", false)) r.push(`dangerousScheme: ${lc} runs or embeds content`);
      return r;
    },
  }),
  "url-character-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់តួអក្សរក្នុង URL",
    ov: [
      "Finds characters that do not belong in a URL: spaces, control characters, NUL, unescaped quotes, angle brackets, braces, backslash, raw non-ASCII letters, bidirectional controls and invisible characters, with their position and code point.",
      "រកតួអក្សរដែលមិនគួរមានក្នុង URL៖ ចន្លោះ តួអក្សរបញ្ជា NUL សម្រង់ដែលមិន escape តង្កៀបមុំ តង្កៀបអង្កាញ់ backslash អក្សរមិនមែន ASCII ដើម តួអក្សរបញ្ជាទិសដៅទ្វេ និងតួអក្សរមើលមិនឃើញ ជាមួយទីតាំង និង code point របស់វា។",
    ],
    use: [
      "Use it to find why a pasted link breaks, or to scan links for spoofing tricks (bidi overrides, zero-width characters).",
      "ប្រើដើម្បីរកមូលហេតុដែលតំណដែលបិទភ្ជាប់ខូច ឬស្កេនតំណរកល្បិចក្លែងបន្លំ (bidi override តួអក្សរទទឹងសូន្យ)។",
    ],
    lim: [
      "Non-ASCII letters are valid in an IRI (RFC 3987) and in browser address bars, so they are errors only in strict mode. Look-alike (homograph) letters from different scripts are flagged only by script mixing in the host, not by meaning.",
      "អក្សរមិនមែន ASCII ត្រឹមត្រូវក្នុង IRI (RFC 3987) និងរបារអាសយដ្ឋានកម្មវិធីរុករក ដូច្នេះវាជាកំហុសតែក្នុងរបៀបតឹងរ៉ឹងប៉ុណ្ណោះ។ អក្សរមើលទៅដូចគ្នា (homograph) ពីអក្សរផ្សេងគ្នាត្រូវបានសម្គាល់តែតាមការលាយអក្សរក្នុងម៉ាស៊ីនប៉ុណ្ណោះ មិនមែនតាមអត្ថន័យទេ។",
    ],
    opts: [STRICT],
    s: [
      {
        input:
          "https://example.com/a b\nhttps://exa\u200bmple.com/\nhttps://example.com/caf\u00e9\nhttps://example.com/<x>\nhttps://pаypal.com/",
      },
      { input: "https://example.com/a\u202eb\nhttps://example.com/\u00e9\u200b", strict: true },
    ],
    rel: ["url-validator", "url-cleaner", "url-character-analyzer"],
    refs: ["rfc3986", "rfc3987", "unicode-uts39"],
    check: (l, o) => {
      const r: string[] = [];
      const strict = o.bool("strict", false);
      const cps = Array.from(l);
      let pos = 0;
      for (const ch of cps) {
        pos += 1;
        const cp = ch.codePointAt(0) as number;
        const at = `U+${cp.toString(16).toUpperCase().padStart(4, "0")} at ${pos}`;
        if (r.length >= 20) break;
        if (cp === 0) r.push(`nul: ${at}`);
        else if (CONTROL.test(ch)) r.push(`controlCharacter: ${at}`);
        else if (/\s/.test(ch)) r.push(`whitespace: ${at}`);
        else if (BIDI.test(ch)) r.push(`bidiControl: ${at}`);
        else if (/[\u200b-\u200d\u2060\ufeff\u00ad]/.test(ch)) r.push(`invisible: ${at}`);
        else if (/["<>\\^`{|}]/.test(ch)) r.push(`unsafeCharacter: "${ch}" at ${pos}`);
        else if (cp > 127 && strict) r.push(`nonAscii: ${ch} ${at}`);
        else if (cp >= 0xd800 && cp <= 0xdfff) r.push(`loneSurrogate: ${at}`);
      }
      const bad = /%(?![0-9A-Fa-f]{2})/.exec(l);
      if (bad) r.push(`badEscape: % at ${bad.index + 1}`);
      const host = parseUri(l).host ?? "";
      if (/[^\x00-\x7f]/.test(host)) {
        const scripts = new Set(
          Array.from(host.replace(/[\d.\-]/g, "")).map((c) =>
            /\p{Script=Latin}/u.test(c)
              ? "Latin"
              : /\p{Script=Cyrillic}/u.test(c)
                ? "Cyrillic"
                : /\p{Script=Greek}/u.test(c)
                  ? "Greek"
                  : /\p{Script=Khmer}/u.test(c)
                    ? "Khmer"
                    : /[\x00-\x7f]/.test(c)
                      ? "Latin"
                      : "Other",
          ),
        );
        if (scripts.size > 1) r.push(`mixedScripts: ${[...scripts].join("+")} in the host (possible homograph)`);
      }
      return r;
    },
  }),
  "url-pattern-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់គំរូ URL",
    ov: [
      "Tests whether URLs match a wildcard pattern: * (any text), ? (one character), :name or {name} (one path segment or value, without / ? #). No regular expression is used, so a pattern can never hang the page. Shows which lines match.",
      "សាកល្បងថាតើ URL ត្រូវនឹងគំរូ wildcard៖ * (អត្ថបទណាមួយ) ? (តួអក្សរមួយ) :name ឬ {name} (ផ្នែក path ឬតម្លៃមួយ ដោយគ្មាន / ? #)។ គ្មានកន្សោមធម្មតាត្រូវបានប្រើទេ ដូច្នេះគំរូមិនដែលធ្វើឲ្យទំព័រគាំងទេ។ បង្ហាញបន្ទាត់ណាដែលត្រូវគ្នា។",
    ],
    use: [
      "Use it to test allow-lists, routing rules and robots.txt-style patterns against real URLs before deploying them.",
      "ប្រើដើម្បីសាកល្បងបញ្ជីអនុញ្ញាត ច្បាប់ routing និងគំរូស្ទីល robots.txt ទល់នឹង URL ពិតមុនដាក់ឲ្យប្រើ។",
    ],
    lim: [
      "It is a deliberately small wildcard language, not the WHATWG URL Pattern API or full regular expressions; matching is on the whole text and case-sensitive unless you tick ignore-case. Query parameters are matched as part of the text.",
      "វាជាភាសា wildcard តូចដោយចេតនា មិនមែន URL Pattern API របស់ WHATWG ឬកន្សោមធម្មតាពេញលេញទេ; ការផ្គូផ្គងលើអត្ថបទទាំងមូលប្រកាន់អក្សរធំតូច លុះត្រាតែអ្នកធីក ignore-case។ ប៉ារ៉ាម៉ែត្រ query ត្រូវបានផ្គូផ្គងជាផ្នែកនៃអត្ថបទ។",
    ],
    opts: [
      tx(
        "pattern",
        "https://example.com/users/:id/*",
        "Pattern: * any text, ? one character, :name or {name} one segment.",
        "គំរូ៖ * អត្ថបទណាមួយ ? តួអក្សរមួយ :name ឬ {name} ផ្នែកមួយ។",
      ),
      bo("ignoreCase", false, "Ignore letter case.", "មិនអើពើអក្សរធំតូច។"),
    ],
    s: [
      {
        input:
          "https://example.com/users/42/profile\nhttps://example.com/users//x\nhttps://example.com/users/7\nhttp://example.com/users/1/a",
        pattern: "https://example.com/users/:id/*",
      },
      { input: "a.png\nb.jpg\nc.png.exe", pattern: "*.png" },
    ],
    rel: ["url-regex-validator", "url-pattern-generator", "url-template-validator"],
    refs: ["whatwg-url", "rfc9309"],
    run: (o, text) => {
      const pat = (o.str("pattern", "", true, null, 500) as string).trim();
      const ic = o.bool("ignoreCase", false);
      const toks = tokenizePattern(ic ? pat.toLowerCase() : pat);
      const lines = readLines(text, true);
      let work = 0;
      const rows: Row[] = lines.map((l) => {
        const s = ic ? l.toLowerCase() : l;
        work += (toks.length + 1) * (s.length + 1);
        if (work > 100_000_000) fail("workLimit");
        const ok = matchTokens(toks, s);
        return { input: l, valid: ok, issues: ok ? [] : ["noMatch"] };
      });
      return { pattern: pat, ...report(lines, rows, { matches: rows.filter((r) => r.valid).length }) };
    },
  }),
  "url-regex-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ regex សម្រាប់ URL",
    ov: [
      "Tests URLs against a regular expression you supply and shows which lines match and the captured groups. Patterns are checked first: syntax errors are explained, and shapes that can take exponential time (nested quantifiers, backreferences, repeated alternations) are refused.",
      "សាកល្បង URL ទល់នឹងកន្សោមធម្មតាដែលអ្នកផ្តល់ ហើយបង្ហាញបន្ទាត់ណាត្រូវគ្នា និងក្រុមដែលចាប់បាន។ គំរូត្រូវបានពិនិត្យមុន៖ កំហុសវាក្យសម្ព័ន្ធត្រូវបានពន្យល់ ហើយរូបរាងដែលអាចចំណាយពេលអិចស្ប៉ូណង់ស្យែល (ដែនកំណត់ជាប់គ្នា backreference ជម្រើសស្ទួន) ត្រូវបានបដិសេធ។",
    ],
    use: [
      "Use it to try a URL filter, redirect rule or log pattern on real links before it goes into a server config.",
      "ប្រើដើម្បីសាកល្បងតម្រង URL ច្បាប់បញ្ជូនបន្ត ឬគំរូកំណត់ហេតុលើតំណពិតមុនវាចូលការកំណត់ម៉ាស៊ីនបម្រើ។",
    ],
    lim: [
      "The JavaScript (ECMAScript) regex dialect runs here; nginx, Apache and Java use PCRE or Java syntax with differences (lookbehind, possessive quantifiers, named groups). The safety check is heuristic and can refuse a harmless pattern; the pattern is limited to 300 characters and 20,000 lines.",
      "ភាសា regex JavaScript (ECMAScript) ដំណើរការនៅទីនេះ; nginx Apache និង Java ប្រើវាក្យសម្ព័ន្ធ PCRE ឬ Java ដែលមានភាពខុសគ្នា (lookbehind possessive quantifier ក្រុមមានឈ្មោះ)។ ការត្រួតពិនិត្យសុវត្ថិភាពជាការទស្សន៍ទាយ ហើយអាចបដិសេធគំរូគ្មានគ្រោះថ្នាក់; គំរូត្រូវបានកំណត់ត្រឹម ៣០០ តួអក្សរ និង ២០,០០០ បន្ទាត់។",
    ],
    opts: [
      tx(
        "pattern",
        "^https://([a-z0-9-]+\\.)+example\\.com/(\\d+)/?$",
        "Regular expression (JavaScript syntax).",
        "កន្សោមធម្មតា (វាក្យសម្ព័ន្ធ JavaScript)។",
      ),
      tx("flags", "i", "Flags: any of i, m, s, u.", "ទង់៖ i m s u ណាមួយ។"),
    ],
    s: [
      {
        input: "https://shop.example.com/42/\nhttps://example.com/7\nhttp://shop.example.com/9",
        pattern: "^https://([a-z0-9-]+\\.)+example\\.com/(\\d+)/?$",
        flags: "i",
      },
      { input: "https://a.test/x.php?id=1\nhttps://a.test/x.html", pattern: "\\.php(\\?|$)" },
    ],
    rel: ["url-pattern-validator", "url-regex-generator", "url-validator"],
    refs: ["mdn-url", "owasp-ssrf"],
    run: (o, text) => {
      const src = (o.str("pattern", "", true, null, 300) as string).trim();
      const flags = (o.str("flags", "", false, null, 8) ?? "").trim();
      if (!/^[imsu]*$/.test(flags) || new Set(flags).size !== flags.length) fail("badRegexFlags", { flags });
      const bad = regexDanger(src);
      if (bad) fail("unsafeRegex", { detail: bad });
      let re: RegExp;
      try {
        re = new RegExp(src, flags);
      } catch (e) {
        return fail("badRegex", { detail: (e as Error).message.slice(0, 120) });
      }
      const lines = readLines(text, true);
      if (lines.length > 20_000) fail("tooManyLines", { max: 20_000 });
      const rows = lines.map((l) => {
        const m = re.exec(l);
        return {
          input: l,
          valid: m !== null,
          issues: m ? [] : ["noMatch"],
          groups: m ? m.slice(1).map((g) => (g === undefined ? "" : clip(g, 60))) : [],
        };
      });
      const rep = report(lines, rows, { matches: rows.filter((r) => r.valid).length });
      return { pattern: src, flags, ...rep };
    },
  }),
  "url-template-validator": validator({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់គំរូ URL",
    ov: [
      "Validates RFC 6570 URI Templates: braces, operators (+ # . / ; ? &), variable names, prefix (:3) and explode (*) modifiers. Reports the template level (1 to 4), the variables found and the position of each error.",
      "ផ្ទៀងផ្ទាត់ RFC 6570 URI Template៖ តង្កៀប ប្រតិបត្តិករ (+ # . / ; ? &) ឈ្មោះអថេរ ប្រភេទកែប្រែបុព្វបទ (:3) និង explode (*)។ រាយការណ៍កម្រិតគំរូ (១ ដល់ ៤) អថេរដែលរកឃើញ និងទីតាំងនៃកំហុសនីមួយៗ។",
    ],
    use: [
      "Use it for OpenAPI, HAL, GitHub-style API templates and any link template before shipping it.",
      "ប្រើសម្រាប់ OpenAPI HAL គំរូ API ស្ទីល GitHub និងគំរូតំណណាមួយមុនដាក់ឲ្យប្រើ។",
    ],
    lim: [
      "Only RFC 6570 syntax is understood: Express (:id), Rails (:id) and {id}-only router syntax are valid or invalid by that standard, not by their framework. Reserved operators (= , ! @ |) are reported as errors.",
      "មានតែវាក្យសម្ព័ន្ធ RFC 6570 ប៉ុណ្ណោះត្រូវបានយល់៖ វាក្យសម្ព័ន្ធ Express (:id) Rails (:id) និង router {id} តែប៉ុណ្ណោះគឺត្រឹមត្រូវ ឬមិនត្រឹមត្រូវតាមស្តង់ដារនោះ មិនមែនតាមក្របខ័ណ្ឌរបស់វាទេ។ ប្រតិបត្តិករបម្រុង (= , ! @ |) ត្រូវបានរាយការណ៍ជាកំហុស។",
    ],
    s: [
      { input: "https://api.example.com/users/{id}{?fields,page}\n/search{?q*,tags*}\n{+path}/here\n{var:30}\n{unclosed\n{/list*}" },
      { input: "{a,b}{!x}\n/x/{y:0}\n{x:10000}" },
    ],
    rel: ["url-template-builder", "url-template-expander", "url-pattern-validator"],
    refs: ["rfc6570"],
    check: (l) => {
      const { parts, issues } = parseTemplate(l);
      const r = issues.map((x) => `${x.code}: ${clip(x.detail, 60)} at ${x.pos + 1}`);
      if (!r.length) {
        const lvl = templateLevel(parts);
        return lvl > 4 ? ["levelUnknown"] : [];
      }
      return r;
    },
  }),
  "url-syntax-checker": mk({
    kh: "កម្មវិធីពិនិត្យវាក្យសម្ព័ន្ធ URL",
    ov: [
      "Checks one URL and points at the problem: prints the text with a caret under the first bad character, lists every fault with its component and position, and shows what the RFC 3986 grammar and the browser WHATWG parser each make of it.",
      "ពិនិត្យ URL មួយ ហើយចង្អុលបញ្ហា៖ បោះពុម្ពអត្ថបទជាមួយសញ្ញា caret នៅក្រោមតួអក្សរអាក្រក់ដំបូង រាយកំហុសទាំងអស់ជាមួយសមាសភាគ និងទីតាំង ហើយបង្ហាញអ្វីដែលវេយ្យាករណ៍ RFC 3986 និងអ្នកញែក WHATWG របស់កម្មវិធីរុករកនីមួយៗយល់។",
    ],
    use: [
      "Use it when a link will not open or an API rejects it and you need to see exactly where the text goes wrong.",
      "ប្រើពេលតំណមិនបើក ឬ API បដិសេធវា ហើយអ្នកត្រូវមើលឲ្យឃើញជាក់លាក់ថាអត្ថបទខុសត្រង់ណា។",
    ],
    lim: [
      "Only the first line is checked, and the caret marks the first offending character, which is where the grammar breaks, not necessarily where the author made the mistake. The two parsers can disagree: the WHATWG parser repairs many faults silently.",
      "មានតែបន្ទាត់ដំបូងប៉ុណ្ណោះត្រូវបានពិនិត្យ ហើយ caret សម្គាល់តួអក្សរមិនត្រឹមត្រូវដំបូង ដែលជាកន្លែងវេយ្យាករណ៍ខូច មិនចាំបាច់ជាកន្លែងអ្នកនិពន្ធធ្វើខុសទេ។ អ្នកញែកទាំងពីរអាចមិនយល់ស្រប៖ អ្នកញែក WHATWG ជួសជុលកំហុសជាច្រើនដោយស្ងាត់។",
    ],
    s: [{ input: "https://example.com:80a/path with space?x=%zz#frag" }, { input: "http://[::1/a" }],
    rel: ["url-validator", "uri-validator", "url-character-validator"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const l = readOne(text);
      const v = validateUri(l, true);
      const bad = /[^A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]|%(?![0-9A-Fa-f]{2})/u.exec(l);
      const col = bad ? bad.index : -1;
      const w = parseWhatwg(l);
      return {
        input: maskUrl(l),
        valid: v.issues.length === 0,
        firstErrorColumn: col >= 0 ? col + 1 : "",
        pointer: col >= 0 ? `${maskUrl(l)}\n${" ".repeat(Math.min(col, 200))}^` : "",
        issues: v.issues.map(iss),
        whatwg: w ? `accepted as ${w.href.length > 200 ? `${w.href.slice(0, 200)}…` : maskUrl(w.href)}` : "rejected",
      };
    },
  }),
  "bulk-url-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL ជាបណ្តុំ",
    ov: [
      "Validates up to 100,000 URLs in one pass with the options you pick (RFC 3986 syntax, scheme allow-list, host rules, credentials, length) and summarises counts by problem. Lists the failing lines and why; valid and invalid URLs can be exported separately.",
      "ផ្ទៀងផ្ទាត់ URL រហូតដល់ ១០០,០០០ ក្នុងដំណើរតែមួយតាមជម្រើសដែលអ្នកជ្រើស (វាក្យសម្ព័ន្ធ RFC 3986 បញ្ជីអនុញ្ញាត scheme ច្បាប់ម៉ាស៊ីន ព័ត៌មានផ្ទៀងផ្ទាត់ ប្រវែង) ហើយសង្ខេបចំនួនតាមបញ្ហា។ រាយបន្ទាត់ដែលបរាជ័យ និងមូលហេតុ; URL ត្រឹមត្រូវ និងមិនត្រឹមត្រូវអាចនាំចេញដោយឡែក។",
    ],
    use: [
      "Use it to audit a sitemap, a crawl export or a spreadsheet column before importing it.",
      "ប្រើដើម្បីត្រួតពិនិត្យ sitemap ការនាំចេញ crawl ឬជួរឈរសៀវភៅបញ្ជីមុននាំចូល។",
    ],
    lim: [
      "The result table shows at most 1,000 rows; the counts and the exported lists cover every line. Only syntax is checked and no network request is made, so duplicates, redirects and dead links are not found.",
      "តារាងលទ្ធផលបង្ហាញយ៉ាងច្រើន ១,០០០ ជួរ; ចំនួន និងបញ្ជីដែលនាំចេញគ្របដណ្តប់គ្រប់បន្ទាត់។ មានតែវាក្យសម្ព័ន្ធប៉ុណ្ណោះត្រូវបានពិនិត្យ ហើយគ្មានសំណើបណ្តាញត្រូវបានធ្វើទេ ដូច្នេះស្ទួន ការបញ្ជូនបន្ត និងតំណស្លាប់មិនត្រូវបានរកឃើញទេ។",
    ],
    opts: [
      tx("schemes", "http,https", "Allowed schemes, comma-separated (empty allows any).", "scheme ដែលអនុញ្ញាត បំបែកដោយក្បៀស (ទទេអនុញ្ញាតទាំងអស់)។"),
      bo("requireHost", true, "Require a host.", "តម្រូវឲ្យមានម៉ាស៊ីន។"),
      bo("noCredentials", true, "Reject user:password@.", "បដិសេធ user:password@។"),
      nu("maxLength", 2048, 20, 4096, "Maximum URL length.", "ប្រវែង URL អតិបរមា។"),
      se(
        "output",
        ["report", "validLines", "invalidLines"],
        "report",
        "report shows the summary; validLines / invalidLines export those lines.",
        "report បង្ហាញសេចក្តីសង្ខេប; validLines / invalidLines នាំចេញបន្ទាត់ទាំងនោះ។",
      ),
      bo("dedupe", false, "Report repeated URLs as duplicates.", "រាយការណ៍ URL ដដែលជាស្ទួន។"),
    ],
    sensitive: true,
    s: [
      {
        input:
          "https://example.com/a\nhttp://example.com/b?x=1\nftp://files.example.com/\nhttps://user:pw@example.com/\nnot a url\nhttps://example.com/a",
      },
      { input: "https://a.test/1\nhttps://a.test/1\nhttps://a b.test/", dedupe: true, output: "validLines" },
    ],
    rel: ["url-validator", "url-batch-formatter", "http-url-validator"],
    refs: ["rfc3986", "whatwg-url", "sitemaps"],
    run: (o, text) => {
      const lines = readLines(text, true);
      const schemes = (o.str("schemes", "") ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const max = o.int("maxLength", 2048, 20, 4096);
      const seen = new Set<string>();
      const counts: Record<string, number> = {};
      const rows: Row[] = lines.map((l) => {
        const p = parseUri(l);
        const r: string[] = rfc(l, true);
        if (l.length > max) r.push(`tooLong: ${l.length} > ${max}`);
        if (schemes.length && p.scheme && !schemes.includes(p.scheme.toLowerCase())) r.push(`schemeNotAllowed: ${p.scheme}`);
        if (o.bool("requireHost", true) && !p.host) r.push("missingHost");
        if (o.bool("noCredentials", true) && p.userinfo !== undefined) r.push("credentialsNotAllowed");
        if (o.bool("dedupe", false)) {
          if (seen.has(l)) r.push("duplicate");
          seen.add(l);
        }
        for (const x of new Set(r)) {
          const k = x.split(":")[0];
          counts[k] = (counts[k] ?? 0) + 1;
        }
        return { input: l, valid: r.length === 0, issues: r };
      });
      const mode = o.choice("output", ["report", "validLines", "invalidLines"], "report");
      if (mode !== "report") {
        const sel = rows
          .filter((r) => (mode === "validLines" ? r.valid : !r.valid))
          .map((r) => (mode === "validLines" ? r.input : maskUrl(r.input)));
        return out(sel.join("\n"), `${mode}.txt`, { lines: lines.length, selected: sel.length });
      }
      const valid = rows.filter((r) => r.valid).length;
      return {
        total: lines.length,
        valid,
        invalid: lines.length - valid,
        problems: Object.entries(counts).map(([k, v]) => `${k}: ${v}`),
        truncated: rows.length > 1000,
        results: rows
          .filter((r) => !r.valid)
          .slice(0, 1000)
          .map((r) => ({ ...r, input: maskUrl(r.input) })),
      };
    },
  }),
};

// ------------------------------------------------------------------------------------------------- wildcard matcher (no regex)
type Tok = { k: "lit"; c: string } | { k: "any" } | { k: "one" } | { k: "seg" };
function tokenizePattern(p: string): Tok[] {
  const t: Tok[] = [];
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === "*") {
      if (t[t.length - 1]?.k !== "any") t.push({ k: "any" });
    } else if (c === "?") t.push({ k: "one" });
    else if (c === "{") {
      const e = p.indexOf("}", i);
      if (e < 0) fail("badPattern", { detail: "{" });
      t.push({ k: "seg" });
      i = e;
    } else if (c === ":" && /[A-Za-z_]/.test(p[i + 1] ?? "") && (i === 0 || p[i - 1] === "/")) {
      t.push({ k: "seg" });
      while (/[A-Za-z0-9_]/.test(p[i + 1] ?? "")) i += 1;
    } else t.push({ k: "lit", c });
  }
  return t;
}
function matchTokens(t: readonly Tok[], s: string): boolean {
  const n = s.length;
  let cur = new Uint8Array(n + 1);
  cur[0] = 1;
  const stop = (ch: string): boolean => ch === "/" || ch === "?" || ch === "#";
  for (const tok of t) {
    const nx = new Uint8Array(n + 1);
    if (tok.k === "any") {
      let on = 0;
      for (let j = 0; j <= n; j += 1) {
        if (cur[j]) on = 1;
        nx[j] = on;
      }
    } else if (tok.k === "seg") {
      let run = 0;
      for (let j = 1; j <= n; j += 1) {
        if (stop(s[j - 1])) run = 0;
        else if (cur[j - 1] || run) run = 1;
        nx[j] = run;
        if (stop(s[j - 1])) run = 0;
      }
    } else {
      for (let j = 1; j <= n; j += 1) if (cur[j - 1] && (tok.k === "one" || s[j - 1] === tok.c)) nx[j] = 1;
    }
    cur = nx;
  }
  return cur[n] === 1;
}

/** Heuristic guard against catastrophic backtracking; returns a reason or null. */
function regexDanger(src: string): string | null {
  if (/\\[1-9]|\\k</.test(src)) return "backreference";
  if (/\(\?<[=!]/.test(src)) return "lookbehind";
  const nested = /\(([^()]*(?:[+*]|\{\d+,\d*\})[^()]*)\)\s*(?:[+*]|\{\d+,?\d*\})/g;
  for (let m = nested.exec(src); m; m = nested.exec(src)) {
    // A group that ends in a required literal separator (such as \. or -) cannot be re-entered ambiguously.
    if (!/(?:\\[./-]|[./-])$/.test(m[1])) return "nested quantifier";
  }
  if (/\([^()]*\|[^()]*\)\s*(?:[+*]|\{\d+,\d*\})/.test(src) && /(\w|\.)\|(\w|\.)/.test(src)) return "repeated alternation";
  if (/\.\*.*\.\*.*\.\*/.test(src)) return "many .* groups";
  return null;
}
