/* URL Tools: builders module, part 1 (generic builders, templates, patterns, slugs, canonical URLs). Messaging, app and map links are in builders-links.ts. */
import { absolutize, buildUri, canonicalize, relativize, slugify, type CanonicalOpts, type SlugOpts } from "../core/build";
import { fail } from "../core/errors";
import { O, bo, kvLines, limit, listOpt, mk, nu, pw, se, ta, tx, type Opts, type UrlTool } from "../core/kit";
import { expandParts, parseTemplate, templateLevel, variablesOf, type TemplateValue } from "../core/uri-template";
import { encodeComponent, validateUri } from "../core/rfc3986";
import { generateChunked } from "../core/chunk";
import { out } from "../core/spec";
import { LIMITS } from "../core/errors";
import { readLines, serializeQuery, type QueryStyle } from "../core/url-common";
import { linkTools } from "./builders-links";

const buildOpts = {
  scheme: tx(
    "scheme",
    "https",
    "URL scheme without the colon (https, http, ftp, ws, wss or any custom scheme).",
    "scheme របស់ URL ដោយគ្មានសញ្ញា : (https, http, ftp, ws, wss ឬ scheme ផ្ទាល់ខ្លួន)។",
  ),
  username: tx(
    "username",
    "",
    "User name for the userinfo part (encoded for you). Leave empty for none.",
    "ឈ្មោះអ្នកប្រើសម្រាប់ផ្នែក userinfo (អ៊ិនកូដឲ្យអ្នក)។ ទុកទទេបើគ្មាន។",
  ),
  password: pw(
    "password",
    "Password for the userinfo part. It is masked as *** in the result unless you tick show-password. Putting a password in a URL is discouraged.",
    "ពាក្យសម្ងាត់សម្រាប់ផ្នែក userinfo។ វាត្រូវបានបិទបាំងជា *** ក្នុងលទ្ធផល លុះត្រាតែអ្នកធីក show-password។ ការដាក់ពាក្យសម្ងាត់ក្នុង URL មិនត្រូវបានលើកទឹកចិត្តទេ។",
  ),
  showPassword: bo("showPassword", false, "Write the real password into the result instead of ***.", "សរសេរពាក្យសម្ងាត់ពិតក្នុងលទ្ធផលជំនួស ***។"),
  host: tx(
    "host",
    "example.com",
    "Host name, IPv4 or IPv6 address. Unicode names are converted to Punycode.",
    "ឈ្មោះម៉ាស៊ីន អាសយដ្ឋាន IPv4 ឬ IPv6។ ឈ្មោះ Unicode ត្រូវបានបំប្លែងទៅ Punycode។",
  ),
  port: tx("port", "", "Port from 0 to 65535, empty for none.", "ច្រកពី ០ ដល់ ៦៥៥៣៥ ទទេបើគ្មាន។"),
  path: tx(
    "path",
    "/",
    "Path; every segment is percent-encoded and existing %XX escapes are kept.",
    "path; ផ្នែកនីមួយៗត្រូវបាន percent-encode ហើយ %XX ដែលមានស្រាប់ត្រូវបានរក្សា។",
  ),
  params: ta(
    "params",
    "Query parameters as name=value lines (values are encoded for you).",
    "ប៉ារ៉ាម៉ែត្រ query ជាបន្ទាត់ name=value (តម្លៃត្រូវបានអ៊ិនកូដឲ្យអ្នក)។",
  ),
  fragment: tx("fragment", "", "Fragment without the # sign.", "fragment ដោយគ្មានសញ្ញា #។"),
};

const paramsOf = (o: Opts, name = "params"): { key: string; value: string; hasEquals: boolean }[] =>
  kvLines(o.str(name, "", false, null, 1_000_000) ?? "").map(([key, value]) => ({ key, value, hasEquals: true }));

const styleOf = (o: Opts): QueryStyle => o.choice("style", ["rfc3986", "form"], "rfc3986");

const lineCap = (list: readonly string[]): readonly string[] => {
  if (list.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  return list;
};

const RFC6570_EXAMPLE =
  '{"var":"value","hello":"Hello World!","path":"/foo/bar","list":["red","green","blue"],"keys":{"semi":";","dot":".","comma":","},"empty":"","x":"1024","y":"768"}';

// ------------------------------------------------------------------------------------------------- patterns
const SHAPES: [string, RegExp][] = [
  ["uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["id", /^\d+$/],
  ["hash", /^[0-9a-f]{16,}$/i],
  ["objectId", /^[0-9a-f]{24}$/i],
];
function patternOf(path: string, style: string): string {
  const names: Record<string, number> = {};
  const segs = path.split("/").map((s) => {
    const shape = SHAPES.find(([, re]) => re.test(s))?.[0];
    if (!shape) return s;
    names[shape] = (names[shape] ?? 0) + 1;
    const n = names[shape] > 1 ? `${shape}${names[shape]}` : shape;
    return style === "openapi"
      ? `{${n}}`
      : style === "regex"
        ? shape === "id"
          ? "(\\d+)"
          : shape === "uuid"
            ? "([0-9a-fA-F-]{36})"
            : shape === "date"
              ? "(\\d{4}-\\d{2}-\\d{2})"
              : "([0-9a-fA-F]+)"
        : `:${n}`;
  });
  return segs.join("/");
}

export const builderTools: Record<string, UrlTool> = {
  ...linkTools,
  "url-builder": mk({
    kh: "កម្មវិធីបង្កើត URL",
    ov: [
      "Builds a web URL from separate parts: scheme, credentials, host, port, path, query parameters and fragment. Each part is encoded for its own place, Unicode hosts become Punycode and IPv6 hosts get brackets.",
      "បង្កើត URL គេហទំព័រពីផ្នែកដាច់ដោយឡែក៖ scheme ព័ត៌មានផ្ទៀងផ្ទាត់ ម៉ាស៊ីន ច្រក path ប៉ារ៉ាម៉ែត្រ query និង fragment។ ផ្នែកនីមួយៗត្រូវបានអ៊ិនកូដតាមកន្លែងរបស់វា ម៉ាស៊ីន Unicode ក្លាយជា Punycode ហើយម៉ាស៊ីន IPv6 ទទួលតង្កៀប។",
    ],
    use: [
      "Use it to produce a correct link without hand-escaping characters, for example an API endpoint with user-supplied values.",
      "ប្រើដើម្បីបង្កើតតំណត្រឹមត្រូវដោយមិនត្រូវ escape តួអក្សរដោយដៃ ឧទាហរណ៍ចំណុចបញ្ចប់ API ជាមួយតម្លៃដែលអ្នកប្រើផ្តល់។",
    ],
    lim: limit(
      "The password is replaced by *** in the result unless show-password is ticked, and a URL that carries a password is a leak risk (history, logs, referrers). The builder does not check that the host exists or that the scheme uses the port you typed.",
      "ពាក្យសម្ងាត់ត្រូវបានជំនួសដោយ *** ក្នុងលទ្ធផល លុះត្រាតែ show-password ត្រូវបានធីក ហើយ URL ដែលមានពាក្យសម្ងាត់មានហានិភ័យលេចធ្លាយ (ប្រវត្តិ កំណត់ហេតុ referrer)។ ឧបករណ៍មិនពិនិត្យថាម៉ាស៊ីនមានពិត ឬ scheme ប្រើច្រកដែលអ្នកវាយទេ។",
      { local: true },
    ),
    input: false,
    opts: [
      buildOpts.scheme,
      buildOpts.username,
      buildOpts.password,
      buildOpts.showPassword,
      buildOpts.host,
      buildOpts.port,
      buildOpts.path,
      buildOpts.params,
      O.style,
      buildOpts.fragment,
    ],
    s: [
      { scheme: "https", host: "example.com", path: "/search results", params: "q=cats & dogs\nlang=en" },
      {
        scheme: "https",
        username: "me",
        password: "p@ss word",
        host: "bücher.example",
        port: "8443",
        path: "/a/b",
        fragment: "top",
        showPassword: false,
      },
    ],
    rel: ["uri-builder", "url-path-builder", "url-query-string-builder", "url-parser"],
    refs: ["rfc3986", "whatwg-url"],
    sensitive: true,
    run: (o) => {
      const pass = o.str("password", "", false, null, 2000) ?? "";
      const url = buildUri({
        scheme: o.str("scheme", "https") ?? "https",
        username: o.str("username", "") ?? "",
        password: pass,
        host: o.str("host", "") ?? "",
        port: o.str("port", "") ?? "",
        path: o.str("path", "") ?? "",
        params: paramsOf(o),
        queryStyle: styleOf(o),
        fragment: o.str("fragment", "") ?? "",
        maskPassword: !o.bool("showPassword", false),
      });
      return out(url, "url.txt", {
        passwordMasked: pass !== "" && !o.bool("showPassword", false),
        warning: pass !== "" ? "passwordInUrl" : "",
      });
    },
  }),
  "uri-builder": mk({
    kh: "កម្មវិធីបង្កើត URI",
    ov: [
      "Builds a generic URI (RFC 3986) from scheme, userinfo, host, port, path, query and fragment, including URIs without a host such as mailto:, tel: and urn:. It validates the result against the grammar.",
      "បង្កើត URI ទូទៅ (RFC 3986) ពី scheme userinfo ម៉ាស៊ីន ច្រក path query និង fragment រួមទាំង URI គ្មានម៉ាស៊ីនដូច mailto: tel: និង urn:។ វាផ្ទៀងផ្ទាត់លទ្ធផលតាមវេយ្យាករណ៍។",
    ],
    use: [
      "Use it for non-web identifiers (URNs, app schemes, mail and phone links) and for exact control of the pieces without the web-specific rewrites of the URL class.",
      "ប្រើសម្រាប់អត្តសញ្ញាណមិនមែនគេហទំព័រ (URN scheme កម្មវិធី តំណអ៊ីមែល និងទូរស័ព្ទ) និងការគ្រប់គ្រងផ្នែកយ៉ាងត្រឹមត្រូវដោយគ្មានការសរសេរឡើងវិញជាក់លាក់គេហទំព័រនៃថ្នាក់ URL។",
    ],
    lim: limit(
      "Components are encoded with RFC 3986 character sets and nothing is lower-cased or defaulted, so http://EXAMPLE.com:80 stays exactly as typed. Scheme-specific rules (valid hosts, ports) are not enforced. Passwords are masked unless show-password is ticked.",
      "ផ្នែកត្រូវបានអ៊ិនកូដតាមសំណុំតួអក្សរ RFC 3986 ហើយគ្មានអ្វីត្រូវបានប្តូរជាអក្សរតូច ឬកំណត់លំនាំដើមទេ ដូច្នេះ http://EXAMPLE.com:80 នៅដូចដែលបានវាយ។ ច្បាប់ជាក់លាក់ scheme (ម៉ាស៊ីន ច្រកត្រឹមត្រូវ) មិនត្រូវបានអនុវត្តទេ។ ពាក្យសម្ងាត់ត្រូវបានបិទបាំងលុះត្រាតែ show-password ត្រូវបានធីក។",
    ),
    input: false,
    opts: [
      buildOpts.scheme,
      buildOpts.username,
      buildOpts.password,
      buildOpts.showPassword,
      { ...buildOpts.host, default: "" },
      buildOpts.port,
      { ...buildOpts.path, default: "" },
      ta(
        "query",
        "Raw query text (everything after ?). Characters outside the query set are encoded, existing escapes are kept.",
        "អត្ថបទ query ដើម (អ្វីៗក្រោយ ?)។ តួអក្សរក្រៅសំណុំ query ត្រូវបានអ៊ិនកូដ ហើយ escape ដែលមានស្រាប់ត្រូវបានរក្សា។",
      ),
      buildOpts.fragment,
    ],
    s: [
      { scheme: "urn", host: "", path: "isbn:0451450523" },
      { scheme: "https", host: "example.com", port: "8080", path: "/a b/c", query: "x=1&y=a b", fragment: "sec 2" },
    ],
    rel: ["url-builder", "uri-parser", "uri-validator", "mailto-link-generator"],
    refs: ["rfc3986", "rfc8141"],
    sensitive: true,
    run: (o) => {
      const uri = buildUri({
        scheme: o.str("scheme", "https") ?? "https",
        username: o.str("username", "") ?? "",
        password: o.str("password", "") ?? "",
        host: o.str("host", "") ?? "",
        port: o.str("port", "") ?? "",
        path: o.str("path", "") ?? "",
        rawQuery: o.str("query", "") ?? "",
        fragment: o.str("fragment", "") ?? "",
        maskPassword: !o.bool("showPassword", false),
        idn: false,
      });
      const v = validateUri(uri, true);
      return out(uri, "uri.txt", { valid: v.issues.length === 0, issues: v.issues.map((i) => i.code).join(", ") });
    },
  }),
  "custom-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL ផ្ទាល់ខ្លួន",
    ov: [
      "Generates one URL per input line from a pattern with placeholders: {1}, {2} for the comma-separated columns of the line, {value} for the whole line and {index} for the line number. Values are percent-encoded for you.",
      "បង្កើត URL មួយក្នុងមួយបន្ទាត់ទិន្នន័យពីគំរូដែលមាន placeholder៖ {1} {2} សម្រាប់ជួរឈរដែលបំបែកដោយក្បៀសនៃបន្ទាត់ {value} សម្រាប់បន្ទាត់ទាំងមូល និង {index} សម្រាប់លេខបន្ទាត់។ តម្លៃត្រូវបាន percent-encode ឲ្យអ្នក។",
    ],
    use: [
      "Use it to turn a column of ids, SKUs or slugs into links: https://shop.example/p/{1}?ref={2}.",
      "ប្រើដើម្បីបំប្លែងជួរឈរនៃលេខសម្គាល់ SKU ឬ slug ទៅជាតំណ៖ https://shop.example/p/{1}?ref={2}។",
    ],
    lim: limit(
      "Only the placeholders listed here are replaced; any other brace text stays literal. The encoding choice applies to every value, so a value that already holds %XX should use the none option.",
      "មានតែ placeholder ដែលបានរាយនៅទីនេះទេដែលត្រូវបានជំនួស; អត្ថបទតង្កៀបផ្សេងនៅដដែល។ ជម្រើសអ៊ិនកូដអនុវត្តលើគ្រប់តម្លៃ ដូច្នេះតម្លៃដែលមាន %XX រួចហើយគួរប្រើជម្រើស none។",
      { bulk: true },
    ),
    opts: [
      tx(
        "pattern",
        "https://example.com/{category}/{1}",
        "URL pattern with {1}, {2}, {value} and {index} placeholders.",
        "គំរូ URL ជាមួយ placeholder {1} {2} {value} និង {index}។",
      ),
      tx("separator", ",", "Separator between the columns of a line.", "សញ្ញាបំបែករវាងជួរឈរនៃបន្ទាត់។"),
      se(
        "encode",
        ["component", "segment", "none"],
        "component",
        "How values are encoded: component (strict), segment (keeps sub-delimiters) or none.",
        "របៀបអ៊ិនកូដតម្លៃ៖ component (តឹងរ៉ឹង) segment (រក្សា sub-delimiter) ឬ none។",
      ),
    ],
    s: [
      { input: "shoes,red\nhats,blue\nbag & co,green", pattern: "https://shop.example/{1}?color={2}" },
      { input: "42\n43", pattern: "https://api.example.com/items/{value}#row-{index}" },
    ],
    rel: ["dynamic-url-generator", "url-template-expander", "url-builder"],
    refs: ["rfc3986", "rfc6570"],
    run: (o, text) => {
      const lines = readLines(text, false);
      const pattern = o.str("pattern", "", true) as string;
      const sep = o.str("separator", ",") ?? ",";
      const mode = o.choice("encode", ["component", "segment", "none"], "component");
      const enc = (v: string): string =>
        mode === "none"
          ? v
          : mode === "segment"
            ? encodeComponent(v, "segment", false)
            : encodeComponent(v, "segment", false).replace(/[!$&'()*+,;=:@]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      const rows = lines.map((line, i) => {
        const cols = line.split(sep);
        return pattern.replace(/\{(\d+|value|index)\}/g, (_m, k: string) =>
          k === "value" ? enc(line) : k === "index" ? String(i + 1) : enc(cols[Number(k) - 1] ?? ""),
        );
      });
      return out(rows.join("\n"), "urls.txt", { count: rows.length });
    },
  }),
  "dynamic-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL ថាមវន្ត",
    ov: [
      "Generates many URLs from a base URL and parameters whose values contain dynamic tokens: {index}, {date}, {datetime}, {timestamp}, {random:8} (random letters and digits) and {uuid}.",
      "បង្កើត URL ច្រើនពី URL មូលដ្ឋាន និងប៉ារ៉ាម៉ែត្រដែលតម្លៃមាន token ថាមវន្ត៖ {index} {date} {datetime} {timestamp} {random:8} (អក្សរ និងលេខចៃដន្យ) និង {uuid}។",
    ],
    use: [
      "Use it for cache-busting links, test data for load tests and one-time test URLs.",
      "ប្រើសម្រាប់តំណបំបាត់ឃ្លាំងសម្ងាត់ ទិន្នន័យសាកល្បងសម្រាប់ការធ្វើតេស្តបន្ទុក និង URL សាកល្បងមួយដង។",
    ],
    lim: limit(
      "{random} and {uuid} come from the browser CSPRNG but are not guaranteed unique across runs or users; dates use your clock (or the fixed time you enter) in UTC. Do not use generated values as secrets or access tokens.",
      "{random} និង {uuid} មកពី CSPRNG របស់កម្មវិធីរុករក ប៉ុន្តែមិនធានាថាមិនដូចគ្នាតាមការដំណើរការ ឬអ្នកប្រើទេ; កាលបរិច្ឆេទប្រើនាឡិការបស់អ្នក (ឬពេលថេរដែលអ្នកបញ្ចូល) ជា UTC។ កុំប្រើតម្លៃដែលបានបង្កើតជាអាថ៌កំបាំង ឬ token ចូលប្រើ។",
      { bulk: true },
    ),
    input: false,
    volatile: true,
    opts: [
      tx("base", "https://example.com/page", "Base URL (may already contain a query).", "URL មូលដ្ឋាន (អាចមាន query រួចហើយ)។"),
      ta(
        "params",
        "Parameters as name=value lines; values may contain tokens.",
        "ប៉ារ៉ាម៉ែត្រជាបន្ទាត់ name=value; តម្លៃអាចមាន token។",
        "id={index}\nt={timestamp}\nr={random:6}",
      ),
      nu("count", 5, 1, LIMITS.maxItems, "How many URLs to generate (at most 100,000).", "ចំនួន URL ដែលត្រូវបង្កើត (អតិបរមា ១០០,០០០)។"),
      nu("start", 1, 0, 1_000_000_000, "First value of {index}.", "តម្លៃដំបូងនៃ {index}។"),
      tx(
        "fixedTime",
        "",
        "Optional fixed time (ISO 8601) used for {date}, {datetime} and {timestamp} instead of now.",
        "ពេលវេលាថេរជាជម្រើស (ISO 8601) ប្រើសម្រាប់ {date} {datetime} និង {timestamp} ជំនួសឥឡូវ។",
      ),
    ],
    s: [
      { base: "https://example.com/page", params: "id={index}\nsource=test", count: 3, start: 1, fixedTime: "2026-01-01T00:00:00Z" },
      { base: "https://cdn.example.com/a.js?v=1", params: "t={timestamp}\nd={date}", count: 2, fixedTime: "2026-03-04T05:06:07Z" },
    ],
    rel: ["custom-url-generator", "random-url-generator", "query-parameter-builder"],
    refs: ["rfc3986"],
    run: async (o) => {
      const count = o.int("count", 5, 1, LIMITS.maxItems);
      const start = o.int("start", 1, 0, 1_000_000_000);
      const fixed = o.str("fixedTime", "") ?? "";
      const when = fixed ? new Date(fixed) : new Date();
      if (Number.isNaN(when.getTime())) fail("badDate", { value: fixed });
      const base = o.str("base", "", true) as string;
      const params = paramsOf(o);
      const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
      const rnd = (n: number): string => {
        const buf = new Uint8Array(n);
        crypto.getRandomValues(buf);
        return Array.from(buf, (b) => alphabet[b % alphabet.length]).join("");
      };
      const tok = (v: string, i: number): string =>
        v.replace(/\{(index|date|datetime|timestamp|uuid|random(?::(\d{1,3}))?)\}/g, (_m, t: string, n?: string) =>
          t === "index"
            ? String(start + i)
            : t === "date"
              ? when.toISOString().slice(0, 10)
              : t === "datetime"
                ? when.toISOString()
                : t === "timestamp"
                  ? String(Math.floor(when.getTime() / 1000))
                  : t === "uuid"
                    ? crypto.randomUUID()
                    : rnd(Math.min(Number(n ?? 8), 128)),
        );
      const rows = await generateChunked(count, (i) => {
        const q = serializeQuery(
          params.map((p) => ({ key: p.key, value: tok(p.value, i), hasEquals: true })),
          "rfc3986",
        );
        return q === "" ? base : `${base}${base.includes("?") ? (base.endsWith("?") || base.endsWith("&") ? "" : "&") : "?"}${q}`;
      });
      return out(rows.join("\n"), "urls.txt", { count: rows.length });
    },
  }),
  "relative-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL ធៀប",
    ov: [
      "Turns absolute URLs into the shortest relative reference that resolves to them from a base URL (../images/a.png, ?page=2, #top), or into absolute-path or network-path references.",
      "បំប្លែង URL ពេញលេញទៅជាឯកសារយោងធៀបខ្លីបំផុតដែលដោះស្រាយទៅវាពី URL មូលដ្ឋាន (../images/a.png, ?page=2, #top) ឬទៅជាឯកសារយោង absolute-path ឬ network-path។",
    ],
    use: [
      "Use it when moving a site to another domain or folder, or when writing HTML that must work on staging and production.",
      "ប្រើពេលផ្លាស់ប្តូរគេហទំព័រទៅដែន ឬថតផ្សេង ឬពេលសរសេរ HTML ដែលត្រូវដំណើរការលើ staging និង production។",
    ],
    lim: limit(
      "Targets on a different scheme or host stay absolute (or become //host/... in network-path style). The result is checked against RFC 3986 section 5 resolution, which a browser follows for http(s); other systems may resolve odd cases (empty segments, dot segments) differently.",
      "គោលដៅលើ scheme ឬម៉ាស៊ីនផ្សេងនៅតែជាពេញលេញ (ឬក្លាយជា //host/... ក្នុងរចនាប័ទ្ម network-path)។ លទ្ធផលត្រូវបានពិនិត្យតាមការដោះស្រាយ RFC 3986 ផ្នែក 5 ដែលកម្មវិធីរុករកធ្វើតាមសម្រាប់ http(s); ប្រព័ន្ធផ្សេងអាចដោះស្រាយករណីចម្លែក (ផ្នែកទទេ ផ្នែក dot) ខុសគ្នា។",
      { bulk: true },
    ),
    opts: [
      O.base,
      se(
        "style",
        ["relative", "absolutePath", "networkPath"],
        "relative",
        "relative (../a), absolutePath (/a/b) or networkPath (//host/a).",
        "relative (../a), absolutePath (/a/b) ឬ networkPath (//host/a)។",
      ),
    ],
    s: [
      {
        input: "https://example.com/a/b/d.html\nhttps://example.com/a/x/y.png?v=2\nhttps://example.com/a/b/c?q=1#top",
        base: "https://example.com/a/b/c",
      },
      {
        input: "https://example.com/img/logo.png\nhttps://other.test/x",
        base: "https://example.com/blog/post.html",
        style: "absolutePath",
      },
    ],
    rel: ["absolute-to-relative-url-converter", "absolute-url-generator", "relative-url-validator"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const base = (o.str("base", "", true) as string).trim();
      const style = o.choice("style", ["relative", "absolutePath", "networkPath"], "relative");
      const rows = lineCap(readLines(text)).map((t) => {
        const r = relativize(base, t, style);
        return r;
      });
      return out(rows.join("\n"), "relative.txt", { count: rows.length });
    },
  }),
  "absolute-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL ពេញលេញ",
    ov: [
      "Resolves relative references (../a, ?x=1, //cdn.example/x, #top) against a base URL with the RFC 3986 section 5.2 algorithm and prints the absolute URLs.",
      "ដោះស្រាយឯកសារយោងធៀប (../a, ?x=1, //cdn.example/x, #top) ទល់នឹង URL មូលដ្ឋានតាមក្បួនដោះស្រាយ RFC 3986 ផ្នែក 5.2 ហើយបោះពុម្ព URL ពេញលេញ។",
    ],
    use: [
      "Use it to expand links scraped from HTML, to check what a relative link really points to, or to prepare a redirect map.",
      "ប្រើដើម្បីពង្រីកតំណដែលទាញពី HTML ពិនិត្យថាតំណធៀបចង្អុលទៅអ្វីពិតប្រាកដ ឬរៀបចំផែនទីបញ្ជូនបន្ត។",
    ],
    lim: limit(
      "Pure RFC 3986 resolution on the text: it does not lower-case, add default ports or fix backslashes the way a browser would, and it does not read <base href> from a page. Turn strict off to accept http:g as a relative reference (old behaviour).",
      "ការដោះស្រាយ RFC 3986 សុទ្ធលើអត្ថបទ៖ វាមិនប្តូរជាអក្សរតូច បន្ថែមច្រកលំនាំដើម ឬកែ backslash ដូចកម្មវិធីរុករកទេ ហើយមិនអាន <base href> ពីទំព័រទេ។ បិទ strict ដើម្បីទទួល http:g ជាឯកសារយោងធៀប (ឥរិយាបថចាស់)។",
      { bulk: true },
    ),
    opts: [
      O.base,
      bo(
        "strict",
        true,
        "Strict RFC 3986 parsing (a reference with a scheme is always absolute).",
        "ការញែក RFC 3986 តឹងរ៉ឹង (ឯកសារយោងដែលមាន scheme តែងតែជាពេញលេញ)។",
      ),
    ],
    s: [
      { input: "../g\n./g/.\ng?y#s\n//g\n?y\n#s", base: "http://a/b/c/d;p?q" },
      { input: "/img/a.png\nhttps://other.test/x\n../../up", base: "https://example.com/dir/sub/page.html" },
    ],
    rel: ["relative-to-absolute-url-converter", "relative-url-generator", "url-dot-segment-resolver"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const base = (o.str("base", "", true) as string).trim();
      const strict = o.bool("strict", true);
      const rows = lineCap(readLines(text, false, true)).map((t) => absolutize(base, t.trim(), strict));
      return out(rows.join("\n"), "absolute.txt", { count: rows.length });
    },
  }),
  "url-path-builder": mk({
    kh: "កម្មវិធីបង្កើត path URL",
    ov: [
      "Joins path segments (one per line) into a correctly encoded URL path: slashes inside a segment become %2F, spaces and Unicode are percent-encoded, empty and dot segments can be dropped.",
      "ភ្ជាប់ផ្នែក path (មួយក្នុងមួយបន្ទាត់) ទៅជា path URL ដែលអ៊ិនកូដត្រឹមត្រូវ៖ slash ក្នុងផ្នែកក្លាយជា %2F ចន្លោះ និង Unicode ត្រូវបាន percent-encode ហើយផ្នែកទទេ និងផ្នែក dot អាចត្រូវលុប។",
    ],
    use: [
      "Use it to assemble REST paths from user-supplied names so that a name like a/b cannot change the route.",
      "ប្រើដើម្បីផ្គុំ path REST ពីឈ្មោះដែលអ្នកប្រើផ្តល់ ដើម្បីកុំឲ្យឈ្មោះដូច a/b ផ្លាស់ប្តូរផ្លូវ។",
    ],
    lim: limit(
      "A segment that is exactly . or .. is dropped (or encoded, if you keep dot segments) because many servers resolve them. %XX already in a segment is encoded again (the percent sign becomes %25) unless keep-escapes is ticked.",
      "ផ្នែកដែលជា . ឬ .. ពិតប្រាកដត្រូវបានលុប (ឬអ៊ិនកូដ ប្រសិនបើអ្នករក្សាផ្នែក dot) ព្រោះម៉ាស៊ីនបម្រើជាច្រើនដោះស្រាយវា។ %XX ក្នុងផ្នែករួចហើយត្រូវបានអ៊ិនកូដម្តងទៀត (សញ្ញាភាគរយក្លាយជា %25) លុះត្រាតែ keep-escapes ត្រូវបានធីក។",
      { bulk: true },
    ),
    opts: [
      bo("leadingSlash", true, "Start the path with /.", "ចាប់ផ្តើម path ជាមួយ /។"),
      bo("trailingSlash", false, "End the path with /.", "បញ្ចប់ path ជាមួយ /។"),
      bo("keepEscapes", false, "Keep existing %XX escapes instead of encoding the percent sign.", "រក្សា %XX ដែលមានស្រាប់ជំនួសឲ្យអ៊ិនកូដសញ្ញាភាគរយ។"),
      bo("keepDots", false, "Keep . and .. segments (encoded) instead of dropping them.", "រក្សាផ្នែក . និង .. (អ៊ិនកូដ) ជំនួសឲ្យលុប។"),
    ],
    s: [{ input: "users\nJohn Doe\norders\n2026/01\ncafé" }, { input: "api\nv1\n..\nitems\n", leadingSlash: false, trailingSlash: true }],
    rel: ["url-builder", "url-path-segment-extractor", "url-path-normalizer"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const keep = o.bool("keepEscapes", false);
      const segs = lineCap(readLines(text, true, false))
        .filter((s) => o.bool("keepDots", false) || (s !== "." && s !== ".."))
        .map((s) =>
          (keep ? encodeComponent(s, "segment").replace(/\//g, "%2F") : encodeComponent(s, "segment", false).replace(/\//g, "%2F")).replace(
            /^\.\.?$/,
            (m) => m.replace(/\./g, "%2E"),
          ),
        );
      const body = segs.join("/");
      const path = `${o.bool("leadingSlash", true) ? "/" : ""}${body}${o.bool("trailingSlash", false) && body !== "" ? "/" : ""}`;
      return out(path === "" ? "/" : path, "path.txt", { segments: segs.length });
    },
  }),
  "url-query-string-builder": mk({
    kh: "កម្មវិធីបង្កើតខ្សែ query នៃ URL",
    ov: [
      "Builds an encoded query string from name=value lines. Repeated names stay repeated, a line without = becomes a flag, and you can sort, skip empty values and choose %20 or + for spaces.",
      "បង្កើតខ្សែ query ដែលអ៊ិនកូដពីបន្ទាត់ name=value។ ឈ្មោះដែលស្ទួននៅតែស្ទួន បន្ទាត់គ្មាន = ក្លាយជាទង់ ហើយអ្នកអាចតម្រៀប រំលងតម្លៃទទេ និងជ្រើស %20 ឬ + សម្រាប់ចន្លោះ។",
    ],
    use: [
      "Use it to write the query part of a link or an API call from readable pairs without escaping by hand.",
      "ប្រើដើម្បីសរសេរផ្នែក query នៃតំណ ឬការហៅ API ពីគូដែលអាចអានបានដោយមិនត្រូវ escape ដោយដៃ។",
    ],
    lim: limit(
      "Each line is split at the first = only, so a value may contain further = signs. Names and values are encoded with the unreserved set, which is stricter than the browser (it encodes characters like : and /). Pasted % sequences are encoded again, not interpreted.",
      "បន្ទាត់នីមួយៗត្រូវបានបំបែកត្រង់ = ដំបូងតែប៉ុណ្ណោះ ដូច្នេះតម្លៃអាចមានសញ្ញា = បន្ថែម។ ឈ្មោះ និងតម្លៃត្រូវបានអ៊ិនកូដដោយសំណុំ unreserved ដែលតឹងជាងកម្មវិធីរុករក (វាអ៊ិនកូដតួអក្សរដូច : និង /)។ លំដាប់ % ដែលបិទភ្ជាប់ត្រូវបានអ៊ិនកូដម្តងទៀត មិនមែនបកស្រាយទេ។",
      { bulk: true },
    ),
    opts: [
      O.style,
      O.sort,
      bo("skipEmpty", false, "Drop pairs with an empty value.", "លុបគូដែលមានតម្លៃទទេ។"),
      bo("leadingQuestionMark", false, "Start the result with ?.", "ចាប់ផ្តើមលទ្ធផលជាមួយ ?។"),
    ],
    s: [
      { input: "q=cats & dogs\nlang=en\ntag=a\ntag=b" },
      { input: "b=2\na=\nflag\nc=x=y", sort: true, skipEmpty: true, leadingQuestionMark: true, style: "form" },
    ],
    rel: ["query-parameter-builder", "url-builder", "query-parameter-sorter"],
    refs: ["rfc3986", "whatwg-url", "mdn-urlsearchparams"],
    run: (o, text) => {
      let pairs = lineCap(readLines(text, true)).map((l) => {
        const i = l.indexOf("=");
        return i < 0 ? { key: l, value: "", hasEquals: false } : { key: l.slice(0, i), value: l.slice(i + 1), hasEquals: true };
      });
      if (o.bool("skipEmpty", false)) pairs = pairs.filter((p) => p.value !== "");
      if (o.bool("sort", false))
        pairs = pairs
          .map((p, i) => ({ p, i }))
          .sort((a, b) => (a.p.key < b.p.key ? -1 : a.p.key > b.p.key ? 1 : a.i - b.i))
          .map((x) => x.p);
      const q = serializeQuery(pairs, styleOf(o));
      return out(`${o.bool("leadingQuestionMark", false) ? "?" : ""}${q}`, "query.txt", { parameters: pairs.length });
    },
  }),
  "url-fragment-builder": mk({
    kh: "កម្មវិធីបង្កើត fragment នៃ URL",
    ov: [
      "Builds a URL fragment: a plain anchor, name=value parameters (single-page apps, OAuth style) or a text fragment directive (#:~:text=) that makes Chromium and Safari highlight text on the page.",
      "បង្កើត fragment នៃ URL៖ យុថ្កាធម្មតា ប៉ារ៉ាម៉ែត្រ name=value (កម្មវិធីទំព័រតែមួយ រចនាប័ទ្ម OAuth) ឬ text fragment directive (#:~:text=) ដែលធ្វើឲ្យ Chromium និង Safari បន្លិចអត្ថបទលើទំព័រ។",
    ],
    use: [
      "Use it to link to a section or to a quoted sentence of a page, optionally appended to a base URL.",
      "ប្រើដើម្បីភ្ជាប់ទៅផ្នែក ឬប្រយោគដកស្រង់នៃទំព័រ ជាជម្រើសបន្ថែមទៅ URL មូលដ្ឋាន។",
    ],
    lim: limit(
      "Text fragments are a browser feature (Chromium, Safari; Firefox supports them from version 131) and are ignored when the text is not found or the page blocks them; the exact-text match is case-sensitive in some engines. Fragments never reach the server.",
      "Text fragment ជាមុខងារកម្មវិធីរុករក (Chromium, Safari; Firefox គាំទ្រពីកំណែ 131) ហើយត្រូវបានមិនអើពើពេលរកមិនឃើញអត្ថបទ ឬទំព័រទប់ស្កាត់; ការផ្គូផ្គងអត្ថបទពិតប្រាកដប្រកាន់អក្សរធំតូចក្នុងម៉ាស៊ីនខ្លះ។ Fragment មិនដែលទៅដល់ម៉ាស៊ីនបម្រើទេ។",
    ),
    opts: [
      se(
        "mode",
        ["anchor", "parameters", "textDirective"],
        "anchor",
        "anchor (plain id), parameters (name=value lines) or textDirective (line 1 = start text, line 2 = optional end text).",
        "anchor (id ធម្មតា) parameters (បន្ទាត់ name=value) ឬ textDirective (បន្ទាត់ ១ = អត្ថបទចាប់ផ្តើម បន្ទាត់ ២ = អត្ថបទបញ្ចប់ជាជម្រើស)។",
      ),
      tx(
        "prefix",
        "",
        "Text directive only: context text that must come before the match.",
        "ដោយ textDirective ប៉ុណ្ណោះ៖ អត្ថបទបរិបទដែលត្រូវនៅមុនការផ្គូផ្គង។",
      ),
      tx(
        "suffix",
        "",
        "Text directive only: context text that must come after the match.",
        "ដោយ textDirective ប៉ុណ្ណោះ៖ អត្ថបទបរិបទដែលត្រូវនៅក្រោយការផ្គូផ្គង។",
      ),
      tx("base", "", "Optional base URL; the fragment is appended to it.", "URL មូលដ្ឋានជាជម្រើស; fragment ត្រូវបានបន្ថែមទៅវា។"),
    ],
    s: [
      { input: "installation-guide", mode: "anchor", base: "https://example.com/docs" },
      { input: "The quick brown fox\njumps over", mode: "textDirective", prefix: "Chapter 1", base: "https://example.com/story" },
    ],
    rel: ["url-fragment-extractor", "url-fragment-validator", "url-builder"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const lines = readLines(text, true);
      const mode = o.choice("mode", ["anchor", "parameters", "textDirective"], "anchor");
      const te = (s: string): string =>
        encodeURIComponent(s)
          .replace(/-/g, "%2D")
          .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      let frag: string;
      if (mode === "anchor") frag = encodeComponent(lines[0], "fragment", false);
      else if (mode === "parameters")
        frag = serializeQuery(
          lines.map((l) => {
            const i = l.indexOf("=");
            return { key: i < 0 ? l : l.slice(0, i), value: i < 0 ? "" : l.slice(i + 1) };
          }),
          "rfc3986",
        );
      else {
        const pre = o.str("prefix", "") ?? "";
        const suf = o.str("suffix", "") ?? "";
        frag = `:~:text=${pre ? `${te(pre)}-,` : ""}${te(lines[0])}${lines[1] ? `,${te(lines[1])}` : ""}${suf ? `,-${te(suf)}` : ""}`;
      }
      const base = (o.str("base", "") ?? "").trim().replace(/#.*$/, "");
      return out(`${base}#${frag}`, "fragment.txt", { mode });
    },
  }),
  "url-template-builder": mk({
    kh: "កម្មវិធីបង្កើតគំរូ URL",
    ov: [
      "Builds an RFC 6570 URI Template from a base URL, path variables and query variables, for example https://api.example.com/users{/id}{?page,limit}, and reports its template level (1 to 4).",
      "បង្កើតគំរូ URI RFC 6570 ពី URL មូលដ្ឋាន អថេរ path និងអថេរ query ឧទាហរណ៍ https://api.example.com/users{/id}{?page,limit} ហើយរាយការណ៍កម្រិតគំរូ (១ ដល់ ៤)។",
    ],
    use: [
      "Use it to document HTTP APIs (OpenAPI, HAL, GitHub-style link templates) with standard syntax instead of ad-hoc placeholders.",
      "ប្រើដើម្បីចងក្រងឯកសារ HTTP API (OpenAPI, HAL តំណគំរូរចនាប័ទ្ម GitHub) ដោយវាក្យសម្ព័ន្ធស្តង់ដារជំនួស placeholder ដោយឯកឯង។",
    ],
    lim: limit(
      "Variable names must follow RFC 6570 (letters, digits, underscore, dots between names). Only the operators / (path), ? and & (query) are generated; use the template expander to try it with values.",
      "ឈ្មោះអថេរត្រូវធ្វើតាម RFC 6570 (អក្សរ លេខ underscore ចុចរវាងឈ្មោះ)។ មានតែ operator / (path) ? និង & (query) ទេដែលត្រូវបានបង្កើត; ប្រើកម្មវិធីពង្រីកគំរូដើម្បីសាកល្បងជាមួយតម្លៃ។",
    ),
    input: false,
    opts: [
      tx("base", "https://api.example.com/users", "Base URL without variables.", "URL មូលដ្ឋានដោយគ្មានអថេរ។"),
      ta(
        "pathVariables",
        "Path variables, one per line. Add * for explode (list*) or :n for a prefix (name:3).",
        "អថេរ path មួយក្នុងមួយបន្ទាត់។ បន្ថែម * សម្រាប់ explode (list*) ឬ :n សម្រាប់បុព្វបទ (name:3)។",
        "id",
      ),
      ta(
        "queryVariables",
        "Query variables, one per line (a single {?a,b} expression).",
        "អថេរ query មួយក្នុងមួយបន្ទាត់ (កន្សោម {?a,b} តែមួយ)។",
        "page\nlimit",
      ),
      se(
        "pathStyle",
        ["segments", "label"],
        "segments",
        "segments writes /{a}/{b}; label writes one {/a,b} expression.",
        "segments សរសេរ /{a}/{b}; label សរសេរកន្សោម {/a,b} មួយ។",
      ),
    ],
    s: [
      { base: "https://api.example.com/users", pathVariables: "id", queryVariables: "page\nlimit" },
      { base: "https://example.com/search?lang=en", pathVariables: "path*", queryVariables: "q\nsort", pathStyle: "label" },
    ],
    rel: ["url-template-expander", "url-template-validator", "url-pattern-generator"],
    refs: ["rfc6570"],
    run: (o) => {
      const pv = listOpt(o, "pathVariables");
      const qv = listOpt(o, "queryVariables");
      const base = (o.str("base", "", true) as string).trim();
      const path =
        pv.length === 0
          ? ""
          : o.choice("pathStyle", ["segments", "label"], "segments") === "label"
            ? `{/${pv.join(",")}}`
            : pv.map((v) => `/{${v}}`).join("");
      const query = qv.length === 0 ? "" : `{${base.includes("?") ? "&" : "?"}${qv.join(",")}}`;
      const tpl = `${base}${path}${query}`;
      const { parts, issues } = parseTemplate(tpl);
      if (issues.length) fail("templateInvalid", { detail: `${issues[0].code}: ${issues[0].detail}` });
      return out(tpl, "template.txt", { level: templateLevel(parts), variables: variablesOf(parts).join(", ") });
    },
  }),
  "url-template-expander": mk({
    kh: "កម្មវិធីពង្រីកគំរូ URL",
    ov: [
      "Expands an RFC 6570 URI Template (levels 1 to 4: simple, reserved +, fragment #, label ., path /, matrix ;, query ? and &, prefix :n and explode *) with variable values given as JSON.",
      "ពង្រីកគំរូ URI RFC 6570 (កម្រិត ១ ដល់ ៤៖ ធម្មតា reserved + fragment # label . path / matrix ; query ? និង & បុព្វបទ :n និង explode *) ជាមួយតម្លៃអថេរជា JSON។",
    ],
    use: [
      "Use it to test API link templates and to learn how each operator encodes strings, lists and maps.",
      "ប្រើដើម្បីសាកល្បងគំរូតំណ API និងរៀនពីរបៀបដែល operator នីមួយៗអ៊ិនកូដអក្សរ បញ្ជី និងផែនទី។",
    ],
    lim: limit(
      "Variables are JSON strings, numbers, booleans, arrays and flat objects; null and empty lists are undefined and expand to nothing (RFC 6570 section 2.3). Prefix modifiers apply to strings only. Results follow the RFC 6570 examples (checked in the tests), but implementations differ on invalid templates, which are reported here instead of expanded.",
      "អថេរជា string number boolean array និង object ទំហំមួយ JSON; null និងបញ្ជីទទេមិនត្រូវបានកំណត់ ហើយពង្រីកទៅជាអ្វីទាំងអស់ (RFC 6570 ផ្នែក 2.3)។ ការកែប្រែបុព្វបទអនុវត្តលើ string ប៉ុណ្ណោះ។ លទ្ធផលធ្វើតាមឧទាហរណ៍ RFC 6570 (ពិនិត្យក្នុងតេស្ត) ប៉ុន្តែការអនុវត្តខុសគ្នាលើគំរូមិនត្រឹមត្រូវ ដែលត្រូវបានរាយការណ៍នៅទីនេះជំនួសឲ្យការពង្រីក។",
      { bulk: true },
    ),
    opts: [ta("variables", "Variable values as a JSON object.", "តម្លៃអថេរជាវត្ថុ JSON។", RFC6570_EXAMPLE)],
    s: [
      {
        input: "{var}\n{+path}/here\n{#path,x}/here\nX{.var}\n{/var,x}/here\n{;x,y}\n{?x,y}\n{&x,y}\n{?list*}\n{/list*,path:4}",
        variables: RFC6570_EXAMPLE,
      },
      { input: "https://api.example.com/users{/id}{?page,limit}", variables: '{"id":42,"page":2,"limit":50}' },
    ],
    rel: ["url-template-builder", "url-template-validator", "custom-url-generator"],
    refs: ["rfc6570"],
    run: (o, text) => {
      let vars: Record<string, TemplateValue>;
      try {
        vars = JSON.parse(o.str("variables", "{}", false, null, 1_000_000) ?? "{}") as Record<string, TemplateValue>;
      } catch {
        return fail("badJson");
      }
      if (vars === null || typeof vars !== "object" || Array.isArray(vars)) fail("notAnObject");
      const rows: string[] = [];
      const problems: string[] = [];
      for (const [i, line] of lineCap(readLines(text, false)).entries()) {
        const { parts, issues } = parseTemplate(line);
        if (issues.length) {
          problems.push(`line ${i + 1}: ${issues[0].code} ${issues[0].detail}`);
          rows.push("");
        } else rows.push(expandParts(parts, vars));
      }
      return out(rows.join("\n"), "expanded.txt", {
        lines: rows.length,
        invalidTemplates: problems.length,
        firstProblem: problems[0] ?? "",
      });
    },
  }),
  "url-pattern-generator": mk({
    kh: "កម្មវិធីបង្កើតគំរូ URL",
    ov: [
      "Infers route patterns from sample URLs by replacing numeric ids, UUIDs, dates, ObjectIds and long hashes with named parameters, in Express (:id), OpenAPI ({id}) or regular expression style, and counts how many URLs match each pattern.",
      "ទាញយកគំរូផ្លូវពី URL គំរូដោយជំនួសលេខសម្គាល់ជាលេខ UUID កាលបរិច្ឆេទ ObjectId និង hash វែងដោយប៉ារ៉ាម៉ែត្រមានឈ្មោះ ក្នុងរចនាប័ទ្ម Express (:id) OpenAPI ({id}) ឬកន្សោមធម្មតា ហើយរាប់ថា URL ប៉ុន្មានត្រូវនឹងគំរូនីមួយៗ។",
    ],
    use: [
      "Use it to group access-log URLs into routes, to draft API documentation or to write routing rules.",
      "ប្រើដើម្បីដាក់ URL ក្នុងកំណត់ហេតុចូលប្រើជាក្រុមតាមផ្លូវ សរសេរសេចក្តីព្រាងឯកសារ API ឬសរសេរច្បាប់ routing។",
    ],
    lim: limit(
      "Only the shape of a segment is used (digits, UUID, date, 24-hex id, 16+ hex hash), so a slug such as my-post-title stays literal and a numeric segment that is really a fixed word (like /2024/) becomes {id}. Review the patterns; they are suggestions.",
      "ប្រើតែរូបរាងនៃផ្នែក (ខ្ទង់ UUID កាលបរិច្ឆេទ id hex ២៤ hash hex ១៦+) ដូច្នេះ slug ដូច my-post-title នៅតែជាអក្សរ ហើយផ្នែកជាលេខដែលពិតជាពាក្យថេរ (ដូច /2024/) ក្លាយជា {id}។ ពិនិត្យគំរូ; ពួកវាជាសំណើ។",
      { bulk: true },
    ),
    opts: [
      se(
        "style",
        ["express", "openapi", "regex"],
        "express",
        "express (:id), openapi ({id}) or regex.",
        "express (:id) openapi ({id}) ឬ regex។",
      ),
      bo("keepHost", false, "Keep scheme and host in the pattern.", "រក្សា scheme និងម៉ាស៊ីនក្នុងគំរូ។"),
      bo("dropQuery", true, "Ignore the query string when grouping.", "មិនអើពើខ្សែ query ពេលដាក់ជាក្រុម។"),
    ],
    s: [
      {
        input:
          "https://example.com/users/42/orders/7\nhttps://example.com/users/43/orders/9\nhttps://example.com/posts/2026-01-05/hello-world",
      },
      { input: "/api/items/550e8400-e29b-41d4-a716-446655440000\n/api/items/6ba7b810-9dad-11d1-80b4-00c04fd430c8", style: "openapi" },
    ],
    rel: ["url-structure-analyzer", "url-template-builder", "url-pattern-validator"],
    refs: ["rfc3986", "rfc6570"],
    run: (o, text) => {
      const style = o.choice("style", ["express", "openapi", "regex"], "express");
      const groups = new Map<string, { count: number; example: string }>();
      for (const line of lineCap(readLines(text))) {
        const m = /^(?:([A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]*))?([^?#]*)/.exec(line) as RegExpExecArray;
        const pat = `${o.bool("keepHost", false) ? (m[1] ?? "") : ""}${patternOf(m[2], style)}`;
        const g = groups.get(pat);
        if (g) g.count += 1;
        else groups.set(pat, { count: 1, example: line });
      }
      const rows = [...groups].map(([pattern, g]) => ({ pattern, count: g.count, example: g.example })).sort((a, b) => b.count - a.count);
      return { patterns: rows.length, urls: rows.reduce((n, r) => n + r.count, 0), results: rows.slice(0, 1000) };
    },
  }),
  "url-slug-generator": mk({
    kh: "កម្មវិធីបង្កើត slug URL",
    ov: [
      "Turns titles into URL slugs: strips accents, lower-cases, removes punctuation, optionally removes stop words, limits the length at a word boundary and keeps repeated slugs unique with -2, -3.",
      "បំប្លែងចំណងជើងទៅជា slug URL៖ លុបសញ្ញាសំឡេង ប្តូរជាអក្សរតូច លុបវណ្ណយុត្តិ ជាជម្រើសលុបពាក្យទូទៅ កំណត់ប្រវែងត្រង់ព្រំដែនពាក្យ ហើយរក្សា slug ដែលស្ទួនឲ្យមិនដូចគ្នាដោយ -2 -3។",
    ],
    use: [
      "Use it for blog, product and category URLs, file names and anchors. Turn on Unicode letters to keep Khmer, Thai or Cyrillic words.",
      "ប្រើសម្រាប់ URL ប្លុក ផលិតផល និងប្រភេទ ឈ្មោះឯកសារ និងយុថ្កា។ បើកអក្សរ Unicode ដើម្បីរក្សាពាក្យខ្មែរ ថៃ ឬស៊ីរីលីក។",
    ],
    lim: limit(
      "ASCII transliteration only handles Latin accents and a few letters (ß, æ, ø, đ); other scripts are dropped unless Unicode letters is on, in which case the slug is valid but appears percent-encoded in many places. Stop-word removal is English only. Uniqueness is within this list, not across your site.",
      "ការបំប្លែងទៅ ASCII គ្រប់គ្រងតែសញ្ញាសំឡេងឡាតាំង និងអក្សរពីរបី (ß, æ, ø, đ); ស្គ្រីបផ្សេងត្រូវបានលុប លុះត្រាតែអក្សរ Unicode ត្រូវបានបើក ដែលក្នុងករណីនោះ slug ត្រឹមត្រូវ ប៉ុន្តែលេចជា percent-encoded ក្នុងកន្លែងជាច្រើន។ ការលុបពាក្យទូទៅសម្រាប់ភាសាអង់គ្លេសតែប៉ុណ្ណោះ។ ភាពមិនស្ទួនគឺក្នុងបញ្ជីនេះ មិនមែនក្នុងគេហទំព័ររបស់អ្នកទេ។",
      { bulk: true },
    ),
    opts: [
      tx("separator", "-", "Word separator (- or _ usually).", "សញ្ញាបំបែកពាក្យ (ជាធម្មតា - ឬ _)។"),
      bo("lowercase", true, "Lower-case the slug.", "ប្តូរ slug ជាអក្សរតូច។"),
      nu("maxLength", 0, 0, 200, "Maximum length in characters, 0 for no limit.", "ប្រវែងអតិបរមាជាតួអក្សរ ០ សម្រាប់គ្មានដែនកំណត់។"),
      bo("stopWords", false, "Remove English stop words (the, and, of...).", "លុបពាក្យទូទៅអង់គ្លេស (the, and, of...)។"),
      bo("transliterate", true, "Strip accents and map letters like ß to ASCII.", "លុបសញ្ញាសំឡេង និងបំប្លែងអក្សរដូច ß ទៅ ASCII។"),
      bo("unicode", false, "Keep letters and digits of every script (Khmer, Cyrillic, CJK).", "រក្សាអក្សរ និងលេខនៃគ្រប់ស្គ្រីប (ខ្មែរ ស៊ីរីលីក CJK)។"),
    ],
    s: [
      { input: "Hello, World! Café Déjà Vu\nThe Quick Brown Fox\nThe Quick Brown Fox" },
      { input: "ការរៀនសរសេរកូដ ដំបូង\nStraße & Æsop", unicode: true, transliterate: false, separator: "_" },
    ],
    rel: ["seo-friendly-url-generator", "canonical-url-generator", "url-path-builder"],
    refs: ["rfc3986", "rfc3987", "google-url-structure"],
    run: (o, text) => {
      const so: SlugOpts = {
        separator: o.str("separator", "-") ?? "-",
        lowercase: o.bool("lowercase", true),
        maxLength: o.int("maxLength", 0, 0, 200),
        stopWords: o.bool("stopWords", false),
        transliterate: o.bool("transliterate", true),
        unicode: o.bool("unicode", false),
      };
      const seen = new Map<string, number>();
      const rows = lineCap(readLines(text)).map((t) => {
        const base = slugify(t, so);
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        return n === 1 ? base : `${base}${so.separator}${n}`;
      });
      return out(rows.join("\n"), "slugs.txt", { count: rows.length, empty: rows.filter((r) => r === "").length });
    },
  }),
  "seo-friendly-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL សមស្រប SEO",
    ov: [
      "Builds readable, search-friendly URLs from page titles: lower-case words, hyphens, stop words removed, a limit on the number of words, an optional folder and date, and warnings for long or unclear results.",
      "បង្កើត URL ងាយអាន និងសមស្របការស្វែងរកពីចំណងជើងទំព័រ៖ ពាក្យអក្សរតូច សញ្ញាដក ពាក្យទូទៅត្រូវលុប ដែនកំណត់ចំនួនពាក្យ ថត និងកាលបរិច្ឆេទជាជម្រើស និងការព្រមានសម្រាប់លទ្ធផលវែង ឬមិនច្បាស់។",
    ],
    use: [
      "Use it when planning a content structure or a migration so URLs stay short, stable and descriptive.",
      "ប្រើពេលរៀបចំរចនាសម្ព័ន្ធមាតិកា ឬការផ្លាស់ប្តូរ ដើម្បីឲ្យ URL ខ្លី មានស្ថិរភាព និងពណ៌នា។",
    ],
    lim: limit(
      "The advice follows Google's public URL structure guidance (readable words, hyphens, avoid long parameters); it is not a ranking promise, and no search engine is queried. Slugs are ASCII, so Khmer or other scripts need the slug generator with Unicode letters.",
      "ដំបូន្មានធ្វើតាមការណែនាំរចនាសម្ព័ន្ធ URL សាធារណៈរបស់ Google (ពាក្យអាចអាន សញ្ញាដក ជៀសវាងប៉ារ៉ាម៉ែត្រវែង); វាមិនមែនការសន្យាចំណាត់ថ្នាក់ទេ ហើយគ្មានម៉ាស៊ីនស្វែងរកត្រូវបានសួរទេ។ Slug ជា ASCII ដូច្នេះខ្មែរ ឬស្គ្រីបផ្សេងត្រូវការកម្មវិធីបង្កើត slug ជាមួយអក្សរ Unicode។",
      { bulk: true },
    ),
    opts: [
      tx("baseUrl", "https://example.com", "Site address placed before the path.", "អាសយដ្ឋានគេហទំព័រដាក់មុន path។"),
      tx("folder", "blog", "Optional folder (blog, products/shoes). Empty for none.", "ថតជាជម្រើស (blog, products/shoes)។ ទទេបើគ្មាន។"),
      nu("maxWords", 6, 1, 30, "Keep at most this many words.", "រក្សាពាក្យអតិបរមាប៉ុណ្ណេះ។"),
      bo("stopWords", true, "Remove English stop words.", "លុបពាក្យទូទៅអង់គ្លេស។"),
      tx("datePath", "", "Optional date folder such as 2026/03 placed before the slug.", "ថតកាលបរិច្ឆេទជាជម្រើសដូច 2026/03 ដាក់មុន slug។"),
      bo("trailingSlash", false, "End the URL with /.", "បញ្ចប់ URL ជាមួយ /។"),
    ],
    s: [
      { input: "10 Best Ways to Learn JavaScript in 2026\nThe Complete Guide to URL Encoding and Decoding for Beginners" },
      { input: "Summer Sale: Up to 50% Off!", folder: "offers", datePath: "2026/06", trailingSlash: true },
    ],
    rel: ["url-slug-generator", "canonical-url-generator", "url-analyzer"],
    refs: ["google-url-structure", "rfc3986"],
    run: (o, text) => {
      const so: SlugOpts = {
        separator: "-",
        lowercase: true,
        maxLength: 0,
        stopWords: o.bool("stopWords", true),
        transliterate: true,
        unicode: false,
      };
      const max = o.int("maxWords", 6, 1, 30);
      const base = (o.str("baseUrl", "") ?? "").replace(/\/+$/, "");
      const folder = (o.str("folder", "") ?? "").replace(/^\/+|\/+$/g, "");
      const date = (o.str("datePath", "") ?? "").replace(/^\/+|\/+$/g, "");
      const warnings: string[] = [];
      const rows = lineCap(readLines(text)).map((t, i) => {
        const slug = slugify(t, so).split("-").slice(0, max).join("-");
        if (!slug) warnings.push(`line ${i + 1}: empty`);
        const url = [base, folder, date, slug].filter(Boolean).join("/") + (o.bool("trailingSlash", false) ? "/" : "");
        if (url.length > 100) warnings.push(`line ${i + 1}: ${url.length} characters`);
        return url;
      });
      return out(rows.join("\n"), "urls.txt", { count: rows.length, warnings: warnings.length, firstWarning: warnings[0] ?? "" });
    },
  }),
  "canonical-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL canonical",
    ov: [
      "Chooses the canonical form of each URL (https, www policy, trailing slash policy, no fragment, tracking parameters removed, optional parameter allow-list, index file removed) and prints it as a URL, a <link rel=canonical> tag, an HTTP Link header or a sitemap <loc>.",
      "ជ្រើសទម្រង់ canonical នៃ URL នីមួយៗ (https គោលការណ៍ www គោលការណ៍ slash ចុង គ្មាន fragment ប៉ារ៉ាម៉ែត្រតាមដានត្រូវលុប បញ្ជីអនុញ្ញាតប៉ារ៉ាម៉ែត្រជាជម្រើស ឯកសារ index ត្រូវលុប) ហើយបោះពុម្ពជា URL ស្លាក <link rel=canonical> ក្បាល HTTP Link ឬ <loc> ក្នុង sitemap។",
    ],
    use: [
      "Use it to prepare canonical tags for pages reachable under several addresses (http/https, www, tracking links, index.html).",
      "ប្រើដើម្បីរៀបចំស្លាក canonical សម្រាប់ទំព័រដែលអាចចូលដល់តាមអាសយដ្ឋានច្រើន (http/https, www តំណតាមដាន index.html)។",
    ],
    lim: limit(
      "It picks a canonical candidate by rules you choose; it does not fetch the page, so it cannot know which version your site really serves or whether the pages have equal content. Search engines treat rel=canonical as a hint. The www add rule is heuristic (apex host with two labels, or common second-level suffixes such as co.uk).",
      "វាជ្រើសបេក្ខភាព canonical តាមច្បាប់ដែលអ្នកជ្រើស; វាមិនទាញយកទំព័រទេ ដូច្នេះមិនអាចដឹងថាកំណែណាដែលគេហទំព័ររបស់អ្នកបម្រើពិតប្រាកដ ឬថាទំព័រមានមាតិកាស្មើគ្នាទេ។ ម៉ាស៊ីនស្វែងរកចាត់ទុក rel=canonical ជាគន្លឹះ។ ច្បាប់បន្ថែម www ជាការទស្សន៍ទាយ (ម៉ាស៊ីន apex ពីរស្លាក ឬ suffix កម្រិតទីពីរទូទៅដូច co.uk)។",
      { whatwg: true, bulk: true },
    ),
    opts: [
      bo("https", true, "Upgrade http to https.", "ធ្វើឲ្យ http ទៅជា https។"),
      se("www", ["keep", "add", "remove"], "remove", "www policy.", "គោលការណ៍ www។"),
      se(
        "trailingSlash",
        ["keep", "add", "remove"],
        "keep",
        "Trailing slash policy for the path (file-like names are left alone when adding).",
        "គោលការណ៍ slash ចុងសម្រាប់ path (ឈ្មោះដូចឯកសារនៅដដែលពេលបន្ថែម)។",
      ),
      bo(
        "stripTracking",
        true,
        "Remove utm_*, gclid, fbclid and other known tracking parameters.",
        "លុប utm_* gclid fbclid និងប៉ារ៉ាម៉ែត្រតាមដានដែលស្គាល់ផ្សេងទៀត។",
      ),
      bo("sortQuery", true, "Sort the remaining parameters.", "តម្រៀបប៉ារ៉ាម៉ែត្រដែលនៅសល់។"),
      bo("stripFragment", true, "Remove the fragment.", "លុប fragment។"),
      bo("removeIndex", true, "Turn /index.html, /default.aspx and similar into /.", "ប្តូរ /index.html /default.aspx និងស្រដៀងគ្នាទៅជា /។"),
      bo(
        "lowercasePath",
        false,
        "Lower-case the path (only when your server is case-insensitive).",
        "ប្តូរ path ជាអក្សរតូច (តែពេលម៉ាស៊ីនបម្រើមិនប្រកាន់អក្សរធំតូច)។",
      ),
      ta(
        "allowParams",
        "Keep only these query parameters (one per line); empty keeps all.",
        "រក្សាតែប៉ារ៉ាម៉ែត្រ query ទាំងនេះ (មួយក្នុងមួយបន្ទាត់); ទទេរក្សាទាំងអស់។",
      ),
      se(
        "format",
        ["url", "linkTag", "httpHeader", "sitemap"],
        "url",
        "Output as plain URL, HTML link tag, HTTP Link header or sitemap loc element.",
        "លទ្ធផលជា URL ធម្មតា ស្លាក link HTML ក្បាល HTTP Link ឬធាតុ loc ក្នុង sitemap។",
      ),
    ],
    s: [
      { input: "http://www.Example.com/Shop/index.html?utm_source=x&b=2&a=1#reviews" },
      { input: "https://example.com/p?id=7&sort=asc&ref=abc", allowParams: "id", format: "linkTag" },
    ],
    rel: ["url-canonicalizer", "url-normalizer", "url-tracking-parameter-remover"],
    refs: ["google-canonical", "rfc3986", "rfc8288"],
    run: (o, text) => {
      const c: CanonicalOpts = {
        https: o.bool("https", true),
        www: o.choice("www", ["keep", "add", "remove"], "remove"),
        trailingSlash: o.choice("trailingSlash", ["keep", "add", "remove"], "keep"),
        stripTracking: o.bool("stripTracking", true),
        sortQuery: o.bool("sortQuery", true),
        stripFragment: o.bool("stripFragment", true),
        removeIndex: o.bool("removeIndex", true),
        lowercasePath: o.bool("lowercasePath", false),
        allowParams: listOpt(o, "allowParams"),
      };
      const fmt = o.choice("format", ["url", "linkTag", "httpHeader", "sitemap"], "url");
      const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      const rows = lineCap(readLines(text)).map((l) => {
        const u = canonicalize(l, c).url;
        return fmt === "url"
          ? u
          : fmt === "linkTag"
            ? `<link rel="canonical" href="${esc(u)}">`
            : fmt === "httpHeader"
              ? `Link: <${u}>; rel="canonical"`
              : `<loc>${esc(u)}</loc>`;
      });
      return out(rows.join("\n"), "canonical.txt", { count: rows.length });
    },
  }),
};
