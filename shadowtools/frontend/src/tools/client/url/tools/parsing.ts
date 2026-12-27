/* URL Tools: parsing module, part 1 (parsers, inspector, analyzer and the twelve extractors). Part 2 lives in parsing-more.ts. */
import { components, extensionOf, hostKind, psl, toAsciiHost, toUnicodeHost, type Comps } from "../core/info";
import { O, bo, limit, listReport, mk, se, ta, type Opts, type Pair, type UrlOption, type UrlTool } from "../core/kit";
import { DEFAULT_PORTS, normalizeUri, pctDecode, referenceKind, validateUri } from "../core/rfc3986";
import { out } from "../core/spec";
import { maskUrl, parseQuery, readLines, isSensitiveParam, MASK } from "../core/url-common";
import { INVALID, comps, parseOpts, shown } from "./parsing-common";
import { parsingMoreTools } from "./parsing-more";

// ------------------------------------------------------------------------------------------------- extractors
interface Ext {
  kh: string;
  noun: string;
  nounKh: string;
  use: Pair;
  lim: Pair;
  opts?: UrlOption[];
  get: (c: Comps, o: Opts) => string | Promise<string>;
  s: [Record<string, string | number | boolean>, Record<string, string | number | boolean>];
  rel: string[];
  refs?: string[];
  sensitive?: boolean;
}

const extractor = (e: Ext): UrlTool =>
  mk({
    kh: e.kh,
    ov: [
      `Extracts the ${e.noun} from every URL in the list, one result per line. Lines the parser rejects print ${INVALID}.`,
      `ទាញយក${e.nounKh}ពី URL នីមួយៗក្នុងបញ្ជី មួយលទ្ធផលក្នុងមួយបន្ទាត់។ បន្ទាត់ដែលឧបករណ៍ញែកបដិសេធ បង្ហាញ ${INVALID}។`,
    ],
    use: e.use,
    lim: e.lim,
    opts: [...parseOpts, ...(e.opts ?? [])],
    s: e.s,
    rel: e.rel,
    refs: e.refs ?? ["rfc3986", "whatwg-url"],
    ...(e.sensitive ? { sensitive: true } : {}),
    run: async (o, text) => {
      const lines = readLines(text);
      const values: string[] = [];
      let found = 0;
      let invalid = 0;
      for (const line of lines) {
        const c = comps(o, line);
        if (!c) {
          invalid += 1;
          values.push(INVALID);
          continue;
        }
        const v = await e.get(c, o);
        if (v !== "") found += 1;
        values.push(v);
      }
      return out(values.join("\n"), "extracted.txt", { lines: lines.length, found, invalid });
    },
  });

const decodeOpt = bo("decode", false, "Percent-decode the result (UTF-8).", "ឌីកូដ percent លទ្ធផល (UTF-8)។");
const dec = (o: Opts, s: string): string => (o.bool("decode", false) ? pctDecode(s).text : s);
const privOpt = bo(
  "privateSuffixes",
  false,
  "Also use the PRIVATE section of the public suffix list (github.io, blogspot.com count as suffixes).",
  "ប្រើផងដែរផ្នែក PRIVATE នៃបញ្ជី public suffix (github.io, blogspot.com រាប់ជា suffix)។",
);
const PSL_LIM: Pair = [
  "The public suffix list is a snapshot bundled with the app (tldts); newly delegated suffixes may be missing and IP addresses or single-label hosts have no registrable domain.",
  "បញ្ជី public suffix ជារូបភាពថតដែលភ្ជាប់មកជាមួយកម្មវិធី (tldts) suffix ថ្មីអាចបាត់ ហើយអាសយដ្ឋាន IP ឬម៉ាស៊ីនស្លាកតែមួយមិនមានដែនចុះបញ្ជីទេ។",
];

const COMPONENTS = [
  "scheme",
  "username",
  "password",
  "userinfo",
  "host",
  "hostname",
  "port",
  "effectivePort",
  "origin",
  "authority",
  "path",
  "directory",
  "filename",
  "extension",
  "query",
  "fragment",
  "href",
] as const;

const EXTRACTORS: Record<string, UrlTool> = {
  "url-component-extractor": mk({
    kh: "កម្មវិធីទាញយកផ្នែកនៃ URL",
    ov: [
      "Extracts one chosen component (scheme, host, port, path, query, fragment and more) from every URL in the list, or all components as name=value lines.",
      "ទាញយកផ្នែកមួយដែលបានជ្រើស (scheme, host, port, path, query, fragment និងផ្សេងទៀត) ពី URL នីមួយៗក្នុងបញ្ជី ឬគ្រប់ផ្នែកជាបន្ទាត់ name=value។",
    ],
    use: [
      "Use it when one tool must cover several extraction jobs, for example pulling the path of thousands of log URLs. Passwords are masked unless you reveal them.",
      "ប្រើពេលត្រូវការឧបករណ៍តែមួយសម្រាប់ការទាញយកច្រើនប្រភេទ ឧទាហរណ៍ទាញ path នៃ URL ក្នុងកំណត់ហេតុរាប់ពាន់។ ពាក្យសម្ងាត់ត្រូវបានបិទបាំងលុះត្រាតែអ្នកបង្ហាញ។",
    ],
    lim: limit(
      "The component names follow the WHATWG URL API with RFC 3986 equivalents (host includes the port, authority keeps userinfo). The port is the one written in the text; effectivePort fills in the scheme default. File names and extensions come from the last path segment only.",
      "ឈ្មោះផ្នែកធ្វើតាម WHATWG URL API ជាមួយស្មើ RFC 3986 (host រួមទាំង port, authority រក្សា userinfo)។ port គឺជាអ្វីដែលសរសេរក្នុងអត្ថបទ; effectivePort បំពេញលំនាំដើមរបស់ scheme។ ឈ្មោះឯកសារ និងកន្ទុយមកពីផ្នែក path ចុងក្រោយប៉ុណ្ណោះ។",
      { whatwg: true, bulk: true },
    ),
    opts: [
      ...parseOpts,
      se(
        "component",
        ["all", ...COMPONENTS],
        "all",
        "Component to extract, or all for name=value lines.",
        "ផ្នែកដែលត្រូវទាញយក ឬ all សម្រាប់បន្ទាត់ name=value។",
      ),
      decodeOpt,
      O.reveal,
    ],
    s: [
      { input: "https://user:pw@example.com:8443/a/b.html?x=1#top", component: "all" },
      { input: "https://example.com/docs/guide.pdf\nhttp://example.org:8080/", component: "effectivePort" },
    ],
    rel: ["url-parser", "url-path-extractor", "url-hostname-extractor"],
    refs: ["rfc3986", "whatwg-url", "mdn-url"],
    sensitive: true,
    run: (o, text) => {
      const lines = readLines(text);
      const which = o.choice("component", ["all", ...COMPONENTS], "all");
      const rows: string[] = [];
      let invalid = 0;
      for (const line of lines) {
        const c = comps(o, line);
        if (!c) {
          invalid += 1;
          rows.push(INVALID);
          continue;
        }
        if (which === "all") {
          if (lines.length > 1) rows.push(`# ${shown(o, line)}`);
          for (const k of COMPONENTS) rows.push(`${k}=${dec(o, String(c[k]))}`);
        } else rows.push(dec(o, String(c[which])));
      }
      return out(rows.join("\n"), "components.txt", { lines: lines.length, invalid });
    },
  }),
  "url-protocol-extractor": extractor({
    kh: "កម្មវិធីទាញយកពិធីការ URL",
    noun: "protocol (scheme)",
    nounKh: "ពិធីការ (scheme)",
    use: [
      "Use it to count or filter links by scheme (http, https, ftp, mailto, javascript) before an audit or a mixed-content check.",
      "ប្រើដើម្បីរាប់ ឬត្រងតំណតាម scheme (http, https, ftp, mailto, javascript) មុនការត្រួតពិនិត្យ ឬការពិនិត្យមាតិកាចម្រុះ។",
    ],
    lim: limit(
      "The scheme is lower-cased; a line without a scheme only gets https when assume-scheme is on, which is a guess, not evidence of the real protocol.",
      "scheme ត្រូវបានប្តូរជាអក្សរតូច; បន្ទាត់គ្មាន scheme ទទួល https ក្នុងករណីបើក assume-scheme ប៉ុណ្ណោះ ដែលជាការទាយ មិនមែនភស្តុតាងនៃពិធីការពិតទេ។",
      { whatwg: true },
    ),
    opts: [
      se(
        "format",
        ["name", "colon", "slashes"],
        "name",
        "name gives https, colon gives https:, slashes gives https://.",
        "name ផ្តល់ https, colon ផ្តល់ https:, slashes ផ្តល់ https://។",
      ),
    ],
    get: (c, o) =>
      ({ name: c.scheme, colon: `${c.scheme}:`, slashes: `${c.scheme}://` })[o.choice("format", ["name", "colon", "slashes"], "name")],
    s: [
      { input: "https://example.com\nftp://files.example.org/a\nmailto:me@example.com" },
      { input: "HTTP://Example.com", format: "slashes" },
    ],
    rel: ["url-component-extractor", "url-scheme-validator", "url-origin-extractor"],
    refs: ["rfc3986", "iana-uri-schemes"],
  }),
  "url-domain-extractor": extractor({
    kh: "កម្មវិធីទាញយកដែន URL",
    noun: "registrable domain (for example example.co.uk)",
    nounKh: "ដែនចុះបញ្ជី (ឧទាហរណ៍ example.co.uk)",
    use: [
      "Use it to group links by the site that owns them, ignoring subdomains, for example before counting backlinks.",
      "ប្រើដើម្បីដាក់ជាក្រុមតំណតាមគេហទំព័រម្ចាស់ ដោយមិនគិតដែនរង ឧទាហរណ៍មុនរាប់ backlink។",
    ],
    lim: PSL_LIM,
    opts: [privOpt],
    get: async (c, o) => (hostKind(c.hostname) === "domain" ? (await psl(c.hostname, o.bool("privateSuffixes", false))).domain : ""),
    s: [
      { input: "https://blog.shop.example.co.uk/a\nhttps://www.example.com\nhttp://192.168.0.1/" },
      { input: "https://me.github.io/repo", privateSuffixes: true },
    ],
    rel: ["url-subdomain-extractor", "url-hostname-extractor", "url-component-extractor"],
    refs: ["public-suffix", "rfc3986"],
  }),
  "url-subdomain-extractor": extractor({
    kh: "កម្មវិធីទាញយកដែនរង URL",
    noun: "subdomain part (everything left of the registrable domain)",
    nounKh: "ផ្នែកដែនរង (អ្វីៗនៅខាងឆ្វេងនៃដែនចុះបញ្ជី)",
    use: [
      "Use it to inventory hostnames such as api, www or staging for a site, or to find forgotten subdomains in a link list.",
      "ប្រើដើម្បីរៀបបញ្ជីឈ្មោះម៉ាស៊ីនដូចជា api, www ឬ staging នៃគេហទំព័រ ឬរកដែនរងដែលភ្លេចក្នុងបញ្ជីតំណ។",
    ],
    lim: PSL_LIM,
    opts: [privOpt],
    get: async (c, o) => (hostKind(c.hostname) === "domain" ? (await psl(c.hostname, o.bool("privateSuffixes", false))).subdomain : ""),
    s: [{ input: "https://a.b.example.com/x\nhttps://example.com\nhttps://www.example.org" }, { input: "https://x.y.example.co.uk" }],
    rel: ["url-domain-extractor", "url-hostname-extractor", "url-component-extractor"],
    refs: ["public-suffix"],
  }),
  "url-hostname-extractor": extractor({
    kh: "កម្មវិធីទាញយកឈ្មោះម៉ាស៊ីន URL",
    noun: "hostname (without port or credentials)",
    nounKh: "ឈ្មោះម៉ាស៊ីន (គ្មាន port ឬព័ត៌មានផ្ទៀងផ្ទាត់)",
    use: [
      "Use it to build allow-lists, DNS work lists or firewall rules from a list of links. IDN names can be shown as Unicode or ASCII.",
      "ប្រើដើម្បីបង្កើតបញ្ជីអនុញ្ញាត បញ្ជីការងារ DNS ឬច្បាប់ firewall ពីបញ្ជីតំណ។ ឈ្មោះ IDN អាចបង្ហាញជា Unicode ឬ ASCII។",
    ],
    lim: limit(
      "WHATWG normalizes the host (lower case, Punycode, IPv4 forms like 0x7f.1 become dotted); the rfc3986 engine returns the host exactly as written. IPv6 hosts keep their brackets.",
      "WHATWG ធ្វើឲ្យម៉ាស៊ីនទៅជាស្តង់ដារ (អក្សរតូច Punycode ទម្រង់ IPv4 ដូច 0x7f.1 ក្លាយជាចុច); ម៉ាស៊ីន rfc3986 ត្រឡប់ម៉ាស៊ីនដូចដែលសរសេរ។ ម៉ាស៊ីន IPv6 រក្សាតង្កៀប។",
    ),
    opts: [
      se(
        "idn",
        ["keep", "ascii", "unicode"],
        "keep",
        "Show IDN hosts as written, as ASCII (xn--) or as Unicode.",
        "បង្ហាញម៉ាស៊ីន IDN ដូចសរសេរ ជា ASCII (xn--) ឬជា Unicode។",
      ),
    ],
    get: (c, o) => {
      const m = o.choice("idn", ["keep", "ascii", "unicode"], "keep");
      try {
        return m === "ascii" ? toAsciiHost(c.hostname) : m === "unicode" ? toUnicodeHost(c.hostname) : c.hostname;
      } catch {
        return c.hostname;
      }
    },
    s: [
      { input: "https://User:pw@WWW.Example.com:8080/a\nhttps://[2001:db8::1]:443/" },
      { input: "https://bücher.example/x\nhttps://xn--p1ai.example/", idn: "ascii" },
    ],
    rel: ["url-domain-extractor", "url-port-extractor", "internationalized-domain-name-converter"],
  }),
  "url-port-extractor": extractor({
    kh: "កម្មវិធីទាញយកច្រក URL",
    noun: "port",
    nounKh: "ច្រក (port)",
    use: [
      "Use it to spot non-standard ports in link lists, or to fill in the default port of each scheme for a firewall review.",
      "ប្រើដើម្បីរកច្រកមិនស្តង់ដារក្នុងបញ្ជីតំណ ឬបំពេញច្រកលំនាំដើមនៃ scheme នីមួយៗសម្រាប់ការត្រួតពិនិត្យ firewall។",
    ],
    lim: limit(
      `Without the effective option only a port written in the text is returned (WHATWG hides the default port in its own output, this tool reads the text). Defaults are known for ${Object.keys(DEFAULT_PORTS).slice(0, 6).join(", ")} and other common schemes only.`,
      `បើគ្មានជម្រើស effective នឹងត្រឡប់តែ port ដែលសរសេរក្នុងអត្ថបទ (WHATWG លាក់ port លំនាំដើមក្នុងលទ្ធផលរបស់វា ឧបករណ៍នេះអានអត្ថបទ)។ លំនាំដើមស្គាល់សម្រាប់ scheme ទូទៅតែប៉ុណ្ណោះ។`,
    ),
    opts: [
      bo("effective", false, "Return the default port of the scheme when the URL has none.", "ត្រឡប់ច្រកលំនាំដើមនៃ scheme ពេល URL គ្មានច្រក។"),
    ],
    get: (c, o) => (o.bool("effective", false) ? c.effectivePort : c.port),
    s: [
      { input: "https://example.com:8443/a\nhttp://example.com/\nftp://example.org:21/" },
      { input: "https://example.com\nhttp://example.com:8080\nssh://host", effective: true },
    ],
    rel: ["url-port-validator", "url-hostname-extractor", "url-default-port-remover"],
    refs: ["rfc3986", "iana-uri-schemes"],
  }),
  "url-origin-extractor": extractor({
    kh: "កម្មវិធីទាញយកប្រភព (origin) URL",
    noun: "origin (scheme, host and non-default port)",
    nounKh: "ប្រភព (origin) គឺ scheme, host និង port មិនមែនលំនាំដើម",
    use: [
      "Use it to build CORS allow-lists, postMessage target origins and Content-Security-Policy sources from real URLs.",
      "ប្រើដើម្បីបង្កើតបញ្ជីអនុញ្ញាត CORS ប្រភពគោលដៅ postMessage និងប្រភព Content-Security-Policy ពី URL ពិត។",
    ],
    lim: limit(
      "Only hierarchical schemes have a tuple origin; file:, data:, blob: and similar print null, as browsers define it. The origin never contains credentials, path, query or fragment.",
      "មានតែ scheme តាមឋានានុក្រមទេដែលមាន origin ជា tuple; file:, data:, blob: និងស្រដៀងគ្នាបង្ហាញ null ដូចកម្មវិធីរុករកកំណត់។ origin មិនមានព័ត៌មានផ្ទៀងផ្ទាត់ path query ឬ fragment ទេ។",
      { whatwg: true },
    ),
    get: (c) => c.origin,
    s: [
      { input: "https://user:pw@Example.com:443/a?b=1#c\nhttp://example.com:8080/x" },
      { input: "file:///tmp/a.txt\nhttps://example.com:8443/", assumeScheme: false },
    ],
    rel: ["url-hostname-extractor", "url-protocol-extractor", "url-component-extractor"],
    refs: ["rfc6454", "whatwg-url", "mdn-cors"],
  }),
  "url-path-extractor": extractor({
    kh: "កម្មវិធីទាញយកផ្លូវ (path) URL",
    noun: "path",
    nounKh: "ផ្លូវ (path)",
    use: [
      "Use it to analyse which pages are requested, to group URLs by route, or to strip hosts from a list of absolute URLs.",
      "ប្រើដើម្បីវិភាគថាទំព័រណាត្រូវបានស្នើ ដាក់ URL ជាក្រុមតាមផ្លូវ ឬដកម៉ាស៊ីនចេញពីបញ្ជី URL ពេញលេញ។",
    ],
    lim: limit(
      "WHATWG resolves . and .. segments and may encode characters in the path; the rfc3986 engine returns the path untouched. A URL without a path gives / (WHATWG) or an empty line (rfc3986).",
      "WHATWG ដោះស្រាយផ្នែក . និង .. ហើយអាច encode តួអក្សរក្នុង path; ម៉ាស៊ីន rfc3986 ត្រឡប់ path ដោយមិនប៉ះពាល់។ URL គ្មាន path ផ្តល់ / (WHATWG) ឬបន្ទាត់ទទេ (rfc3986)។",
      { whatwg: true },
    ),
    opts: [decodeOpt],
    get: (c, o) => dec(o, c.path),
    s: [
      { input: "https://example.com/a/b%20c/../d.html?x=1\nhttps://example.com" },
      { input: "https://example.com/caf%C3%A9/menu", decode: true },
    ],
    rel: ["url-path-segment-extractor", "url-file-name-extractor", "url-path-validator"],
  }),
  "url-query-parameter-extractor": mk({
    kh: "កម្មវិធីទាញយកប៉ារ៉ាម៉ែត្រ query នៃ URL",
    ov: [
      "Lists the query parameters of every URL as decoded name=value lines, optionally only the names you ask for. Values of secret-looking parameters are masked.",
      "រាយប៉ារ៉ាម៉ែត្រ query នៃ URL នីមួយៗជាបន្ទាត់ name=value ដែលបានឌីកូដ ជាជម្រើសតែឈ្មោះដែលអ្នកស្នើ។ តម្លៃនៃប៉ារ៉ាម៉ែត្រដែលមើលទៅសម្ងាត់ត្រូវបានបិទបាំង។",
    ],
    use: [
      "Use it to pull one parameter (like id or utm_source) from many URLs, or to flatten every URL of a log into a parameter list.",
      "ប្រើដើម្បីទាញប៉ារ៉ាម៉ែត្រមួយ (ដូច id ឬ utm_source) ពី URL ច្រើន ឬបំប្លែង URL ទាំងអស់ក្នុងកំណត់ហេតុទៅជាបញ្ជីប៉ារ៉ាម៉ែត្រ។",
    ],
    lim: limit(
      "Order, duplicates and empty values are kept exactly; a segment without = gives an empty value. Names are compared case-sensitively. Parameter names such as token, key, sig, password or session are treated as secret by name only, so other secrets can slip through; turn on reveal only when you must.",
      "លំដាប់ ការស្ទួន និងតម្លៃទទេត្រូវបានរក្សាយ៉ាងត្រឹមត្រូវ; ផ្នែកគ្មាន = ផ្តល់តម្លៃទទេ។ ឈ្មោះប្រៀបធៀបដោយប្រកាន់អក្សរធំតូច។ ឈ្មោះប៉ារ៉ាម៉ែត្រដូច token, key, sig, password ឬ session ត្រូវបានចាត់ទុកជាសម្ងាត់តាមឈ្មោះប៉ុណ្ណោះ ដូច្នេះអាថ៌កំបាំងផ្សេងអាចរួចខ្លួន; បើក reveal តែពេលចាំបាច់។",
      { whatwg: true },
    ),
    opts: [
      ...parseOpts,
      ta("names", "Only these parameter names (one per line); empty means all.", "តែឈ្មោះប៉ារ៉ាម៉ែត្រទាំងនេះ (មួយក្នុងមួយបន្ទាត់); ទទេមានន័យថាទាំងអស់។"),
      se(
        "format",
        ["lines", "values"],
        "lines",
        "lines prints name=value, values prints only the values.",
        "lines បោះពុម្ព name=value, values បោះពុម្ពតែតម្លៃ។",
      ),
      O.reveal,
    ],
    s: [
      { input: "https://example.com/?a=1&b=two%20words&a=3&token=abc" },
      { input: "https://x.test/?id=7&utm_source=n\nhttps://y.test/?id=9", names: "id", format: "values" },
    ],
    rel: ["query-parameter-parser", "query-parameter-extractor", "url-tracking-parameter-remover"],
    refs: ["whatwg-url", "mdn-urlsearchparams"],
    sensitive: true,
    run: (o, text) => {
      const lines = readLines(text);
      const names = new Set(
        o
          .str("names", "", false, null, 100_000)
          ?.split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      );
      const valuesOnly = o.choice("format", ["lines", "values"], "lines") === "values";
      const reveal = o.bool("reveal", false);
      const rows: string[] = [];
      let params = 0;
      let invalid = 0;
      for (const line of lines) {
        const c = comps(o, line, true);
        if (!c) {
          invalid += 1;
          rows.push(INVALID);
          continue;
        }
        if (lines.length > 1 && !valuesOnly) rows.push(`# ${shown(o, line)}`);
        for (const p of parseQuery(c.query)) {
          if (names.size && !names.has(p.key)) continue;
          params += 1;
          const v = !reveal && isSensitiveParam(p.key) ? MASK : p.value;
          rows.push(valuesOnly ? v : `${p.key}=${v}`);
        }
      }
      return out(rows.join("\n"), "parameters.txt", { lines: lines.length, parameters: params, invalid });
    },
  }),
  "url-fragment-extractor": extractor({
    kh: "កម្មវិធីទាញយក fragment នៃ URL",
    noun: "fragment (the part after #)",
    nounKh: "fragment (ផ្នែកក្រោយ #)",
    use: [
      "Use it to inspect in-page anchors, single-page-app routes and OAuth responses that arrive in the fragment. Secret-looking values are not masked in this plain extraction, so do not paste live tokens.",
      "ប្រើដើម្បីពិនិត្យយុថ្កាក្នុងទំព័រ ផ្លូវកម្មវិធីទំព័រតែមួយ និងចម្លើយ OAuth ដែលមកក្នុង fragment។ តម្លៃដែលមើលទៅសម្ងាត់មិនត្រូវបានបិទបាំងក្នុងការទាញយកធម្មតានេះទេ ដូច្នេះកុំបិទភ្ជាប់ token ពិត។",
    ],
    lim: limit(
      "Fragments are never sent to servers, so they do not appear in server logs. An empty fragment (a trailing #) and no fragment both give an empty line.",
      "Fragment មិនដែលត្រូវបានផ្ញើទៅម៉ាស៊ីនបម្រើទេ ដូច្នេះវាមិនលេចក្នុងកំណត់ហេតុម៉ាស៊ីនបម្រើ។ fragment ទទេ (# នៅចុង) និងគ្មាន fragment ផ្តល់បន្ទាត់ទទេ។",
    ),
    opts: [decodeOpt, bo("withHash", false, "Keep the leading # in the output.", "រក្សា # នៅខាងមុខក្នុងលទ្ធផល។")],
    get: (c, o) => (c.fragment === "" ? "" : `${o.bool("withHash", false) ? "#" : ""}${dec(o, c.fragment)}`),
    s: [
      { input: "https://example.com/page#section-2\nhttps://example.com/app#/users/42" },
      { input: "https://example.com/#caf%C3%A9", decode: true, withHash: true },
    ],
    rel: ["url-fragment-validator", "url-fragment-remover", "url-fragment-builder"],
    refs: ["rfc3986", "whatwg-url"],
  }),
  "url-file-name-extractor": extractor({
    kh: "កម្មវិធីទាញយកឈ្មោះឯកសារ URL",
    noun: "file name (last path segment)",
    nounKh: "ឈ្មោះឯកសារ (ផ្នែក path ចុងក្រោយ)",
    use: [
      "Use it to list downloadable files from link lists or to name saved files after the URL they came from.",
      "ប្រើដើម្បីរាយឯកសារដែលអាចទាញយកពីបញ្ជីតំណ ឬដាក់ឈ្មោះឯកសារដែលរក្សាទុកតាម URL ដែលវាមកពី។",
    ],
    lim: limit(
      "A path that ends with / has no file name (the line is empty). The name is only the text of the last segment: the server may serve a different file name through Content-Disposition, and a name does not prove a file type.",
      "path ដែលបញ្ចប់ដោយ / គ្មានឈ្មោះឯកសារ (បន្ទាត់ទទេ)។ ឈ្មោះគឺជាអត្ថបទនៃផ្នែកចុងក្រោយប៉ុណ្ណោះ៖ ម៉ាស៊ីនបម្រើអាចបម្រើឈ្មោះឯកសារផ្សេងតាម Content-Disposition ហើយឈ្មោះមិនបញ្ជាក់ប្រភេទឯកសារទេ។",
    ),
    opts: [decodeOpt, bo("stripExtension", false, "Return the name without its extension.", "ត្រឡប់ឈ្មោះដោយគ្មានកន្ទុយ។")],
    get: (c, o) => {
      let f = dec(o, c.filename);
      if (o.bool("stripExtension", false)) {
        const e = extensionOf(f);
        if (e) f = f.slice(0, -(e.length + 1));
      }
      return f;
    },
    s: [
      { input: "https://example.com/files/report%20final.pdf?v=2\nhttps://example.com/dir/" },
      { input: "https://cdn.example.com/a/archive.tar.gz", stripExtension: true },
    ],
    rel: ["url-file-extension-extractor", "url-path-segment-extractor", "url-path-extractor"],
  }),
  "url-file-extension-extractor": extractor({
    kh: "កម្មវិធីទាញយកកន្ទុយឯកសារ URL",
    noun: "file extension",
    nounKh: "កន្ទុយឯកសារ",
    use: [
      "Use it to count resource types (html, pdf, jpg) in a crawl list or to filter links by extension before downloading.",
      "ប្រើដើម្បីរាប់ប្រភេទធនធាន (html, pdf, jpg) ក្នុងបញ្ជី crawl ឬត្រងតំណតាមកន្ទុយមុនទាញយក។",
    ],
    lim: limit(
      "Only the part after the last dot of the last path segment counts (archive.tar.gz gives gz). Hidden files such as .htaccess and names ending in a dot have none. An extension is a naming habit, not proof of the real content type.",
      "មានតែផ្នែកក្រោយចុចចុងក្រោយនៃផ្នែក path ចុងក្រោយទេដែលរាប់ (archive.tar.gz ផ្តល់ gz)។ ឯកសារលាក់ដូច .htaccess និងឈ្មោះបញ្ចប់ដោយចុចគ្មានកន្ទុយ។ កន្ទុយគ្រាន់តែជាទម្លាប់ដាក់ឈ្មោះ មិនមែនភស្តុតាងនៃប្រភេទមាតិកាពិតទេ។",
    ),
    opts: [
      bo("lowercase", true, "Return the extension in lower case.", "ត្រឡប់កន្ទុយជាអក្សរតូច។"),
      bo("withDot", false, "Keep the leading dot (.pdf).", "រក្សាចុចនៅខាងមុខ (.pdf)។"),
    ],
    get: (c, o) => {
      let e = extensionOf(pctDecode(c.filename).text);
      if (e && o.bool("lowercase", true)) e = e.toLowerCase();
      return e && o.bool("withDot", false) ? `.${e}` : e;
    },
    s: [
      { input: "https://example.com/a/photo.JPG?x=1\nhttps://example.com/archive.tar.gz\nhttps://example.com/page" },
      { input: "https://example.com/doc.PDF", withDot: true, lowercase: false },
    ],
    rel: ["url-file-name-extractor", "url-path-extractor", "url-character-validator"],
  }),
};

// ------------------------------------------------------------------------------------------------- parsers
const firstLine = (o: Opts, text: string): string[] => readLines(text);

function parseOne(o: Opts, line: string): Record<string, unknown> {
  const reveal = o.bool("reveal", false);
  const assume = o.bool("assumeScheme", true);
  const w = components(line, "whatwg", assume, reveal);
  const parsedText = w ? w.parsed : line.trim();
  const r = components(line, "rfc3986", false, reveal);
  const v = validateUri(parsedText);
  const base: Record<string, unknown> = { input: shown(o, line), valid: w !== null };
  if (!w) {
    return {
      ...base,
      error: "The WHATWG URL parser rejected this text.",
      rfc3986Valid: v.issues.length === 0,
      rfc3986Issues: v.issues.map((i) => `${i.code}: ${i.detail}`),
      rfc3986Parts: r ? { scheme: r.scheme, host: r.hostname, port: r.port, path: r.path, query: r.query, fragment: r.fragment } : null,
    };
  }
  const params = parseQuery(w.query).map((p) => ({ name: p.key, value: !reveal && isSensitiveParam(p.key) ? MASK : p.value }));
  const segs = w.path.split("/").slice(1);
  return {
    ...base,
    href: reveal ? w.href : maskUrl(w.href),
    scheme: w.scheme,
    username: w.username,
    password: w.password,
    host: w.host,
    hostname: w.hostname,
    hostKind: hostKind(w.hostname),
    port: w.port,
    effectivePort: w.effectivePort,
    origin: w.origin,
    path: w.path,
    pathSegments: segs.length === 1 && segs[0] === "" ? [] : segs,
    query: reveal ? w.query : maskUrl(`?${w.query}`).slice(1),
    parameters: params,
    fragment: w.fragment,
    filename: w.filename,
    extension: w.extension,
    differsFromInput: w.href !== parsedText,
    rfc3986Valid: v.issues.length === 0,
    rfc3986Issues: v.issues.map((i) => `${i.code}: ${i.detail}`),
  };
}

const PARSERS: Record<string, UrlTool> = {
  "url-parser": mk({
    kh: "កម្មវិធីញែក URL",
    ov: [
      "Splits a URL into scheme, credentials, host, port, origin, path segments, query parameters and fragment with the browser URL engine, and checks the same text against the RFC 3986 grammar. A list gives one summary row per URL.",
      "បំបែក URL ជា scheme ព័ត៌មានផ្ទៀងផ្ទាត់ ម៉ាស៊ីន port origin ផ្នែក path ប៉ារ៉ាម៉ែត្រ query និង fragment ដោយម៉ាស៊ីន URL របស់កម្មវិធីរុករក ហើយពិនិត្យអត្ថបទដដែលតាមវេយ្យាករណ៍ RFC 3986។ បញ្ជីផ្តល់មួយជួរសង្ខេបក្នុងមួយ URL។",
    ],
    use: [
      "Use it to understand an unfamiliar link, debug a redirect target or see exactly how a browser reads the address you typed. Passwords and secret-looking parameters are masked.",
      "ប្រើដើម្បីយល់តំណដែលមិនស្គាល់ ជួសជុលគោលដៅបញ្ជូនបន្ត ឬមើលថាកម្មវិធីរុករកអានអាសយដ្ឋានដែលអ្នកវាយយ៉ាងដូចម្តេច។ ពាក្យសម្ងាត់ និងប៉ារ៉ាម៉ែត្រដែលមើលទៅសម្ងាត់ត្រូវបានបិទបាំង។",
    ],
    lim: limit(
      "Reports both views: the WHATWG result is what browsers do, the RFC 3986 issues list shows where the text is not a strictly valid URI (spaces, backslashes, non-ASCII characters). differsFromInput is true when the browser rewrites the text.",
      "រាយការណ៍ទាំងពីរទិដ្ឋភាព៖ លទ្ធផល WHATWG ជាអ្វីដែលកម្មវិធីរុករកធ្វើ បញ្ជីបញ្ហា RFC 3986 បង្ហាញកន្លែងដែលអត្ថបទមិនមែនជា URI ត្រឹមត្រូវតឹងរ៉ឹង (ចន្លោះ backslash តួអក្សរមិនមែន ASCII)។ differsFromInput ជាពិតពេលកម្មវិធីរុករកសរសេរអត្ថបទឡើងវិញ។",
      { whatwg: true, bulk: true },
    ),
    opts: [O.assume, O.reveal],
    s: [
      { input: "https://user:secret@Example.com:8443/a/b%20c/index.html?id=7&token=abc#top" },
      { input: "http://example.com/ok\nnot a url\nhttps://example.org:99999/" },
    ],
    rel: ["uri-parser", "url-inspector", "url-component-extractor", "url-structure-analyzer"],
    refs: ["rfc3986", "whatwg-url", "mdn-url"],
    sensitive: true,
    run: (o, text) =>
      listReport(
        firstLine(o, text),
        (l) => parseOne(o, l),
        (r) => ({
          url: r.input,
          valid: r.valid,
          scheme: r.scheme ?? "",
          host: r.host ?? "",
          port: r.port ?? "",
          path: r.path ?? "",
          query: r.query ?? "",
          fragment: r.fragment ?? "",
        }),
        (r) => r.valid === true,
      ),
  }),
  "uri-parser": mk({
    kh: "កម្មវិធីញែក URI",
    ov: [
      "Parses any URI or URI reference with the RFC 3986 grammar: absolute URIs, relative references, mailto:, urn:, tel: and more. It never rewrites the text and lists every grammar violation.",
      "ញែក URI ឬឯកសារយោង URI ណាមួយតាមវេយ្យាករណ៍ RFC 3986៖ URI ពេញ តំណធៀប mailto:, urn:, tel: និងផ្សេងទៀត។ វាមិនសរសេរអត្ថបទឡើងវិញទេ ហើយរាយការរំលោភវេយ្យាករណ៍ទាំងអស់។",
    ],
    use: [
      "Use it for things the browser URL class cannot model: URNs, relative references, scheme-less strings or when you need the untouched components for a spec check.",
      "ប្រើសម្រាប់អ្វីដែលថ្នាក់ URL របស់កម្មវិធីរុករកមិនអាចបង្ហាញបាន៖ URN តំណធៀប អត្ថបទគ្មាន scheme ឬពេលត្រូវការផ្នែកដែលមិនបានប៉ះពាល់សម្រាប់ការត្រួតពិនិត្យតាមសេចក្តីបញ្ជាក់។",
    ],
    lim: limit(
      "RFC 3986 only: no scheme-specific rules (default ports, special schemes) apply except in the normalized form, and host names are not checked against DNS. Non-ASCII characters are reported because RFC 3986 allows only ASCII (RFC 3987 IRIs allow more).",
      "ស្តង់ដារ RFC 3986 តែមួយ៖ គ្មានច្បាប់ជាក់លាក់ scheme (ច្រកលំនាំដើម scheme ពិសេស) លើកលែងតែក្នុងទម្រង់ធ្វើឲ្យជាស្តង់ដារ ហើយឈ្មោះម៉ាស៊ីនមិនត្រូវបានពិនិត្យនឹង DNS ទេ។ តួអក្សរមិនមែន ASCII ត្រូវបានរាយការណ៍ ព្រោះ RFC 3986 អនុញ្ញាតតែ ASCII (IRI RFC 3987 អនុញ្ញាតច្រើនជាង)។",
      { bulk: true },
    ),
    opts: [O.reveal],
    s: [
      { input: "https://user@example.com:8080/a/b?x=1#frag" },
      { input: "urn:isbn:0451450523\n../images/logo.png\n//cdn.example.com/lib.js\nmailto:me@example.com?subject=Hi" },
    ],
    rel: ["url-parser", "uri-validator", "uri-builder", "relative-url-validator"],
    refs: ["rfc3986", "rfc3987", "rfc8141"],
    sensitive: true,
    run: (o, text) => {
      const lines = readLines(text);
      const one = (line: string): Record<string, unknown> => {
        const { issues, parts } = validateUri(line);
        const reveal = o.bool("reveal", false);
        const pass = parts.userinfo?.includes(":") ? parts.userinfo.slice(parts.userinfo.indexOf(":") + 1) : undefined;
        return {
          input: shown(o, line),
          kind: referenceKind(parts),
          scheme: parts.scheme ?? null,
          authority: parts.authority === undefined ? null : reveal ? parts.authority : parts.authority.replace(/:[^:@]*@/, `:${MASK}@`),
          userinfo:
            parts.userinfo === undefined ? null : reveal || pass === undefined ? parts.userinfo : `${parts.userinfo.split(":")[0]}:${MASK}`,
          host: parts.host ?? null,
          hostKind: parts.host === undefined ? null : hostKind(parts.host.toLowerCase()),
          port: parts.port ?? null,
          path: parts.path,
          query: parts.query ?? null,
          fragment: parts.fragment ?? null,
          hierarchical: parts.authority !== undefined || parts.path.startsWith("/"),
          valid: issues.length === 0,
          issues: issues.map((i) => `${i.code}${i.detail ? `: ${i.detail}` : ""}`),
          normalized: parts.scheme !== undefined ? maskUrl(normalizeUri(line), { credentials: !reveal, params: !reveal }) : null,
        };
      };
      return listReport(
        lines,
        one,
        (r) => ({ uri: r.input, kind: r.kind, scheme: r.scheme, host: r.host, path: r.path, valid: r.valid }),
        (r) => r.valid === true,
      );
    },
  }),
};

export const parsingTools: Record<string, UrlTool> = { ...PARSERS, ...EXTRACTORS, ...parsingMoreTools };
