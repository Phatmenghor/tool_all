/* URL Tools: URL pattern and routing tools (matching, extraction, conflict analysis). The framework code generators live in routing-gen.ts. */
import {
  assertSafeRegex,
  buildPath,
  candidates,
  compilePath,
  matchPath,
  paramsOf,
  pathOf,
  shapeOf,
  specificity,
  type Compiled,
} from "../core/c-pattern";
import { compileUrlPattern, matchUrlPattern } from "../core/c-urlpattern";
import { invalid, inputD, lines, opt, selD, tool } from "../core/c-kit";
import { ROUTE_STYLES, toStyle } from "../core/c-route-style";
import { LIMITS } from "../core/errors";
import type { UrlTool } from "../core/spec";
import { expandParts, parseTemplate, templateLevel, variablesOf, type TemplateValue } from "../core/uri-template";
import { routingGenTools } from "./routing-gen";

const ROUTE_EX = "/users/:id/posts/:postId";
const routeOpt = (def = "/users/:id") =>
  opt(
    "route",
    "text",
    [
      "Route pattern, for example /users/:id/posts/:postId. Express, Next.js, Spring, OpenAPI, Laravel and Flask syntax is understood.",
      "គំរូផ្លូវ ឧទាហរណ៍ /users/:id/posts/:postId។ យល់វាក្យសម្ព័ន្ធ Express, Next.js, Spring, OpenAPI, Laravel និង Flask។",
    ],
    { default: def, required: true },
  );
const caseOpt = opt("caseInsensitive", "boolean", ["Match paths without regard to letter case.", "ផ្គូផ្គងផ្លូវដោយមិនគិតអក្សរតូចធំ។"], {
  default: false,
});
const strictOpt = opt("strict", "boolean", ["Strict: a trailing slash must match the pattern exactly.", "តឹងរ៉ឹង៖ សញ្ញា / ចុងត្រូវដូចគំរូបេះបិទ។"], {
  default: false,
});
const TABLE: [string, string] = [
  "Routing table, one route per line: [METHOD] pattern [-> handler].",
  "តារាង routing មួយផ្លូវក្នុងមួយបន្ទាត់៖ [METHOD] pattern [-> handler]។",
];

export interface RouteRule {
  method: string;
  pattern: string;
  handler: string;
  line: number;
  compiled: Compiled;
}

/** Reads `[METHOD] pattern [-> handler]` lines. */
export function parseRules(text: string, caseInsensitive = false, strict = false): RouteRule[] {
  return lines(text, 2000).map((l, i) => {
    const m = /^(?:(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|ANY|\*)\s+)?(\S+)(?:\s*(?:->|=>)\s*(.+))?$/i.exec(l);
    if (!m) return invalid(`line ${i + 1}`);
    return {
      method: (m[1] ?? "ANY").toUpperCase().replace("*", "ANY"),
      pattern: m[2],
      handler: m[3]?.trim() ?? "",
      line: i + 1,
      compiled: compilePath(m[2], { caseInsensitive, strict }),
    };
  });
}

const regexGen = tool({
  kh: "កម្មវិធីបង្កើត Regex សម្រាប់ URL",
  ov: [
    "Builds a regular expression that matches web URLs from a few choices (schemes, host kind, port, query, fragment) and tests it on the URLs you paste.",
    "បង្កើត regular expression ដែលផ្គូផ្គង URL គេហទំព័រ ពីជម្រើសមួយចំនួន (scheme, ប្រភេទ host, port, query, fragment) ហើយសាកល្បងលើ URL ដែលអ្នកបិទភ្ជាប់។",
  ],
  use: [
    "Use it when a form, log filter or crawler needs a URL pattern and you want a bounded expression that cannot backtrack catastrophically.",
    "ប្រើនៅពេលទម្រង់បែបបទ តម្រង log ឬ crawler ត្រូវការគំរូ URL ហើយអ្នកចង់បាន expression មានដែនកំណត់ដែលមិនធ្វើឲ្យ backtrack រហូតដល់គាំង។",
  ],
  limit: [
    "A regular expression only checks the shape of the text. It does not follow RFC 3986 completely (no IPv6 literals, no user information) and does not prove that the host exists. Use the WHATWG URL parser to validate.",
    "Regular expression ពិនិត្យតែរូបរាងអត្ថបទ។ វាមិនអនុវត្ត RFC 3986 ទាំងស្រុងទេ (គ្មាន IPv6 literal គ្មាន user information) ហើយមិនបញ្ជាក់ថា host មានពិតទេ។ ប្រើ WHATWG URL parser ដើម្បីផ្ទៀងផ្ទាត់។",
  ],
  input: true,
  options: [
    inputD(
      [
        "URLs to test the generated expression on, one per line (optional).",
        "URL សម្រាប់សាកល្បង expression ដែលបានបង្កើត មួយបន្ទាត់ក្នុងមួយ URL (ជាជម្រើស)។",
      ],
      false,
    ),
    opt("schemes", "text", ["Allowed schemes, comma separated.", "scheme ដែលអនុញ្ញាត ញែកដោយក្បៀស។"], { default: "http,https" }),
    selD("host", ["domain", "domain-or-ip", "any"], "domain", [
      "Kind of host allowed: DNS name, DNS name or IPv4, or any text without a slash.",
      "ប្រភេទ host ដែលអនុញ្ញាត៖ ឈ្មោះ DNS, ឈ្មោះ DNS ឬ IPv4 ឬអក្សរណាក៏បានដែលគ្មាន /។",
    ]),
    opt("port", "boolean", ["Allow an explicit port.", "អនុញ្ញាត port ច្បាស់លាស់។"], { default: true }),
    opt("path", "boolean", ["Allow a path.", "អនុញ្ញាត path។"], { default: true }),
    opt("query", "boolean", ["Allow a query string.", "អនុញ្ញាត query string។"], { default: true }),
    opt("fragment", "boolean", ["Allow a fragment.", "អនុញ្ញាត fragment។"], { default: true }),
    opt("anchored", "boolean", ["Anchor with ^ and $ so the whole text must be a URL.", "ភ្ជាប់ដោយ ^ និង $ ដើម្បីឲ្យអត្ថបទទាំងមូលជា URL។"], {
      default: true,
    }),
    selD("flavor", ["javascript", "python", "java", "go", "pcre"], "javascript", [
      "Language used to write the expression literal.",
      "ភាសាដែលប្រើសរសេរ literal នៃ expression។",
    ]),
  ],
  samples: [
    { input: "https://example.com/a?b=1\nftp://example.com\nnot a url" },
    {
      input: "http://localhost:8080/x\nhttps://192.168.1.1/admin#top\nhttps://example.org",
      schemes: "http,https",
      host: "domain-or-ip",
      flavor: "python",
    },
  ],
  related: ["url-regex-tester", "url-validation-code-generator", "url-pattern-builder"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const schemes = (o.str("schemes", "http,https") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!schemes.length || schemes.some((s) => !/^[a-z][a-z0-9+.-]{0,30}$/.test(s))) invalid("schemes");
    const host = o.choice("host", ["domain", "domain-or-ip", "any"], "domain");
    const domain = "(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}";
    const hostRe = host === "domain" ? domain : host === "any" ? "[^\\s/?#:]+" : `(?:${domain}|localhost|(?:[0-9]{1,3}\\.){3}[0-9]{1,3})`;
    const anchored = o.bool("anchored", true);
    const src =
      (anchored ? "^" : "") +
      `(?:${schemes.map((s) => s.replace(/[.+]/g, "\\$&")).join("|")}):\\/\\/${hostRe}` +
      (o.bool("port", true) ? "(?::[0-9]{1,5})?" : "") +
      (o.bool("path", true) ? "(?:\\/[^\\s?#]*)?" : "") +
      (o.bool("query", true) ? "(?:\\?[^\\s#]*)?" : "") +
      (o.bool("fragment", true) ? "(?:#[^\\s]*)?" : "") +
      (anchored ? "$" : "");
    const flavor = o.choice("flavor", ["javascript", "python", "java", "go", "pcre"], "javascript");
    const literal =
      flavor === "javascript"
        ? `/${src}/`
        : flavor === "python"
          ? `r"${src}"`
          : flavor === "java"
            ? `"${src.replace(/\\/g, "\\\\")}"`
            : flavor === "go"
              ? `\`${src}\``
              : `~${src.replace(/~/g, "\\~")}~`;
    const re = new RegExp(src);
    const tests = text.trim() ? lines(text, 500).map((u) => ({ text: u, matches: re.test(u) })) : [];
    return { pattern: src, literal, flavor, bounded: "every repetition is bounded or applies to a single character class", tests };
  },
});

const regexTester = tool({
  kh: "កម្មវិធីសាកល្បង Regex សម្រាប់ URL",
  ov: [
    "Runs your regular expression against each URL line and shows whether it matches, the match and every capture group.",
    "ដំណើរការ regular expression របស់អ្នកលើបន្ទាត់ URL នីមួយៗ ហើយបង្ហាញថាត្រូវគ្នាឬអត់ ការផ្គូផ្គង និង capture group នីមួយៗ។",
  ],
  use: [
    "Use it to debug a rewrite rule, a log filter or a validation pattern before you ship it.",
    "ប្រើដើម្បីបំបាត់កំហុសច្បាប់ rewrite តម្រង log ឬគំរូផ្ទៀងផ្ទាត់ មុនដាក់ឲ្យប្រើ។",
  ],
  limit: [
    "Uses the JavaScript regular expression engine of your browser (not PCRE, Java or Go). Patterns with nested open-ended quantifiers, back references or look-around are refused, and the run stops after 2 seconds, because a browser cannot interrupt a single catastrophic match.",
    "ប្រើម៉ាស៊ីន regular expression របស់ JavaScript ក្នុង browser (មិនមែន PCRE, Java ឬ Go ទេ)។ គំរូដែលមាន quantifier ជ្រៅមិនកំណត់ back reference ឬ look-around ត្រូវបានបដិសេធ ហើយការដំណើរការឈប់ក្រោយ ២ វិនាទី ព្រោះ browser មិនអាចបញ្ឈប់ការផ្គូផ្គងមួយដែល backtrack ខ្លាំងបានទេ។",
  ],
  input: true,
  options: [
    inputD(["URLs to test, one per line.", "URL សម្រាប់សាកល្បង មួយបន្ទាត់ក្នុងមួយ URL។"]),
    opt("pattern", "text", ["Regular expression source without the surrounding slashes.", "ប្រភព regular expression ដោយគ្មាន / ព័ទ្ធជុំវិញ។"], {
      default: "^https?://([^/]+)/(.*)$",
      required: true,
    }),
    opt(
      "flags",
      "text",
      ["JavaScript flags: i, m, s, u (g and y are ignored).", "flag របស់ JavaScript៖ i, m, s, u (g និង y ត្រូវបានមិនអើពើ)។"],
      { default: "i" },
    ),
  ],
  samples: [
    { input: "https://example.com/a/b\nftp://example.com/x\nhttp://shop.example.org/", pattern: "^https?://([^/]+)/(.*)$", flags: "i" },
    { input: "https://example.com/users/42\nhttps://example.com/users/abc", pattern: "/users/(?<id>\\d+)$", flags: "" },
  ],
  related: ["url-regex-generator", "url-wildcard-pattern-tester", "url-pattern-matcher"],
  refs: ["mdn-url", "rfc3986"],
  run: (o, text) => {
    const pattern = o.str("pattern", null, true) as string;
    assertSafeRegex(pattern);
    const flags = (o.str("flags", "") ?? "").replace(/[gy]/g, "");
    if (!/^[imsu]*$/.test(flags)) invalid("flags");
    let re: RegExp;
    try {
      re = new RegExp(pattern, flags);
    } catch {
      return invalid("regular expression syntax");
    }
    const t0 = Date.now();
    const results = lines(text, 2000).map((u) => {
      if (Date.now() - t0 > 2000) return { url: u, matched: null, error: "skipped: time limit reached" };
      const m = re.exec(u);
      return m ? { url: u, matched: true, match: m[0], groups: m.slice(1), named: m.groups ?? {} } : { url: u, matched: false };
    });
    return { pattern, flags, matched: results.filter((r) => r.matched === true).length, total: results.length, results };
  },
});

const urlPatternBuilder = tool({
  kh: "កម្មវិធីបង្កើតគំរូ URL",
  ov: [
    "Builds a URL Pattern from its parts (protocol, host, port, path, query, hash) and prints the pattern string and the JavaScript that creates it.",
    "បង្កើតគំរូ URL ពីផ្នែកនីមួយៗ (protocol, host, port, path, query, hash) ហើយបង្ហាញខ្សែអក្សរគំរូ និង JavaScript ដែលបង្កើតវា។",
  ],
  use: [
    "Use it to write routing rules for service workers, edge functions and client routers without hand-escaping.",
    "ប្រើដើម្បីសរសេរច្បាប់ routing សម្រាប់ service worker, edge function និង client router ដោយមិនបាច់ escape ដោយដៃ។",
  ],
  limit: [
    "The text follows the WHATWG URL Pattern syntax, but the validation here uses a smaller subset (names, *, (regex), trailing ?). Braced groups are not checked, so test in a browser that supports URLPattern before relying on them.",
    "អត្ថបទតាមវាក្យសម្ព័ន្ធ WHATWG URL Pattern ប៉ុន្តែការផ្ទៀងផ្ទាត់នៅទីនេះប្រើសំណុំតូចជាង (ឈ្មោះ, *, (regex), ? ចុង)។ group ក្នុងដង្កៀបកណ្តាលមិនត្រូវបានពិនិត្យទេ ដូច្នេះសាកល្បងក្នុង browser ដែលគាំទ្រ URLPattern។",
  ],
  options: [
    opt("protocol", "text", ["Protocol, for example https.", "Protocol ឧទាហរណ៍ https។"], { default: "https" }),
    opt(
      "hostname",
      "text",
      ["Host name pattern, for example :tenant.example.com or *.example.com.", "គំរូ host ឧទាហរណ៍ :tenant.example.com ឬ *.example.com។"],
      { default: "example.com" },
    ),
    opt("port", "text", ["Port, empty for the default port.", "Port ទទេសម្រាប់ port លំនាំដើម។"], { default: "" }),
    opt("pathname", "text", ["Path pattern, for example /users/:id.", "គំរូ path ឧទាហរណ៍ /users/:id។"], { default: "/users/:id" }),
    opt("search", "text", ["Query pattern, empty or * for any query.", "គំរូ query ទទេ ឬ * សម្រាប់ query ណាក៏បាន។"], { default: "*" }),
    opt("hash", "text", ["Fragment pattern.", "គំរូ fragment។"], { default: "" }),
  ],
  samples: [{}, { protocol: "https", hostname: ":tenant.example.com", pathname: "/api/:version/*", search: "*", hash: "" }],
  related: ["url-pattern-matcher", "url-pattern-reference", "url-route-matcher"],
  refs: ["whatwg-url", "mdn-url"],
  run: (o) => {
    const p = {
      protocol: o.str("protocol", "https") ?? "https",
      hostname: o.str("hostname", "example.com") ?? "example.com",
      port: o.str("port", "") ?? "",
      pathname: o.str("pathname", "/") ?? "/",
      search: o.str("search", "*") ?? "*",
      hash: o.str("hash", "") ?? "",
    };
    const pattern = `${p.protocol}://${p.hostname}${p.port ? `:${p.port}` : ""}${p.pathname}${p.search ? `?${p.search}` : ""}${p.hash ? `#${p.hash}` : ""}`;
    compileUrlPattern(pattern);
    const init = Object.entries(p)
      .filter(([, v]) => v !== "")
      .map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`)
      .join("\n");
    return {
      pattern,
      javascript: `const pattern = new URLPattern({\n${init}\n});\npattern.test("https://example.com/users/42");`,
      shortForm: `new URLPattern(${JSON.stringify(pattern)})`,
    };
  },
});

const urlPatternMatcher = tool({
  kh: "កម្មវិធីផ្គូផ្គងគំរូ URL",
  ov: [
    "Tests each URL against a URL pattern and reports the captured variables of every component (host, path, query).",
    "សាកល្បង URL នីមួយៗជាមួយគំរូ URL ហើយរាយការណ៍អថេរដែលចាប់បានក្នុងគ្រប់ផ្នែក (host, path, query)។",
  ],
  use: [
    "Use it to check that a service worker or edge route catches the right URLs and extracts the right values.",
    "ប្រើដើម្បីពិនិត្យថា service worker ឬ edge route ចាប់ URL ត្រឹមត្រូវ និងដកតម្លៃត្រឹមត្រូវ។",
  ],
  limit: [
    "This is a subset of the browser URLPattern: names, *, (regex), a trailing ? and the full path syntax. A pattern without a scheme only constrains the path. Components not written in a full pattern must be empty in the URL. Braced groups are refused.",
    "នេះជាសំណុំរងនៃ URLPattern របស់ browser៖ ឈ្មោះ, *, (regex), ? ចុង និងវាក្យសម្ព័ន្ធ path ពេញលេញ។ គំរូគ្មាន scheme កំណត់តែ path។ ផ្នែកដែលមិនបានសរសេរក្នុងគំរូពេញត្រូវទទេក្នុង URL។ group ក្នុងដង្កៀបកណ្តាលត្រូវបានបដិសេធ។",
  ],
  input: true,
  options: [
    inputD(["Absolute URLs to test, one per line.", "URL ពេញលេញសម្រាប់សាកល្បង មួយបន្ទាត់ក្នុងមួយ URL។"]),
    opt(
      "pattern",
      "text",
      ["URL pattern, for example https://:tenant.example.com/users/:id.", "គំរូ URL ឧទាហរណ៍ https://:tenant.example.com/users/:id។"],
      { default: "https://example.com/users/:id", required: true },
    ),
  ],
  samples: [
    {
      input: "https://example.com/users/42\nhttps://example.com/users/42/edit\nhttp://example.com/users/7",
      pattern: "https://example.com/users/:id",
    },
    {
      input: "https://acme.example.com/api/v2/items?x=1\nhttps://acme.example.com/other",
      pattern: "https://:tenant.example.com/api/:version/*?*",
    },
  ],
  related: ["url-pattern-builder", "url-route-matcher", "url-path-variable-extractor"],
  refs: ["whatwg-url", "mdn-url"],
  run: (o, text) => {
    const p = compileUrlPattern(o.str("pattern", null, true) as string);
    const results = lines(text, 2000).map((u) => ({ url: u, ...matchUrlPattern(p, u) }));
    return { pattern: p.parts, matched: results.filter((r) => r.matched).length, total: results.length, results };
  },
});

const routeMatcher = tool({
  kh: "កម្មវិធីផ្គូផ្គង Route",
  ov: [
    "Finds which route of a routing table handles each request path, using declaration order or specificity, and shows the extracted variables and every other route that also matches.",
    "រកមើលថាផ្លូវណាក្នុងតារាង routing ដោះស្រាយផ្លូវសំណើនីមួយៗ ដោយប្រើលំដាប់ប្រកាស ឬភាពជាក់លាក់ ហើយបង្ហាញអថេរដែលដកបាន និងផ្លូវផ្សេងទៀតដែលត្រូវគ្នាដែរ។",
  ],
  use: [
    "Use it to explain why a request reached the wrong handler or to review a routing table before deployment.",
    "ប្រើដើម្បីពន្យល់ថាហេតុអ្វីសំណើទៅដល់ handler ខុស ឬពិនិត្យតារាង routing មុនដាក់ឲ្យប្រើ។",
  ],
  limit: [
    "Real frameworks have their own tie-break rules (Express and Flask use declaration order, Spring and Next.js prefer the most specific). The tool offers both orders but is a model, not the framework itself.",
    "Framework ពិតមានច្បាប់ជ្រើសរើសផ្ទាល់ខ្លួន (Express និង Flask ប្រើលំដាប់ប្រកាស Spring និង Next.js ចូលចិត្តជាក់លាក់បំផុត)។ ឧបករណ៍ផ្តល់ទាំងពីរលំដាប់ ប៉ុន្តែជាគំរូ មិនមែន framework ពិតទេ។",
  ],
  input: true,
  options: [
    inputD([
      "Request paths (or URLs) to route, one per line. Put a method such as GET in front to test it too.",
      "ផ្លូវសំណើ (ឬ URL) ដែលត្រូវ route មួយបន្ទាត់ក្នុងមួយ។ ដាក់ method ដូចជា GET ខាងមុខ ដើម្បីសាកល្បងវាផងដែរ។",
    ]),
    opt("routes", "textarea", [...TABLE], {
      default: "GET /users/me -> me\nGET /users/:id -> show\nGET /files/:path+ -> files",
      required: true,
    }),
    selD("precedence", ["declaration", "specific"], "declaration", [
      "How ties are broken: first declared wins, or the most specific route wins.",
      "វិធីដោះស្រាយពេលត្រូវច្រើន៖ ប្រកាសមុនឈ្នះ ឬផ្លូវជាក់លាក់បំផុតឈ្នះ។",
    ]),
    caseOpt,
    strictOpt,
  ],
  samples: [
    {
      input: "GET /users/me\nGET /users/42\nGET /files/a/b/c.txt\nGET /nothing",
      routes: "GET /users/me -> me\nGET /users/:id -> show\nGET /files/:path+ -> files",
      precedence: "declaration",
    },
    { input: "/users/me\n/users/7", routes: "/users/:id -> show\n/users/me -> me", precedence: "specific" },
  ],
  related: ["url-route-conflict-detector", "url-routing-rule-analyzer", "url-path-variable-extractor"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const rules = parseRules(o.str("routes", null, true) as string, o.bool("caseInsensitive"), o.bool("strict"));
    const bySpec = o.choice("precedence", ["declaration", "specific"], "declaration") === "specific";
    const results = lines(text, 2000).map((l) => {
      const m = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)$/i.exec(l);
      const method = m ? m[1].toUpperCase() : null;
      const path = m ? m[2] : l;
      const hits = rules
        .filter((r) => (method === null || r.method === "ANY" || r.method === method) && matchPath(r.compiled, path))
        .map((r) => ({
          line: r.line,
          route: `${r.method} ${r.pattern}`,
          handler: r.handler,
          params: matchPath(r.compiled, path)!,
          specificity: specificity(r.compiled),
        }));
      if (bySpec) hits.sort((a, b) => b.specificity - a.specificity || a.line - b.line);
      return { request: l, handled: hits.length > 0, winner: hits[0] ?? null, alsoMatches: hits.slice(1) };
    });
    return { routes: rules.length, unhandled: results.filter((r) => !r.handled).length, results };
  },
});

const routeGenerator = tool({
  kh: "កម្មវិធីបង្កើត Route",
  ov: [
    "Turns resource names into the standard REST route table (list, create, read, update, delete) in the syntax of your framework.",
    "បំប្លែងឈ្មោះ resource ទៅជាតារាង REST route ស្តង់ដារ (បញ្ជី បង្កើត អាន កែ លុប) តាមវាក្យសម្ព័ន្ធ framework របស់អ្នក។",
  ],
  use: [
    "Use it to start an API quickly with consistent plural names and nested resources such as users/orders.",
    "ប្រើដើម្បីចាប់ផ្តើម API យ៉ាងលឿនជាមួយឈ្មោះពហុវចនៈស្របគ្នា និង resource ដែលដាក់ក្នុងគ្នា ដូចជា users/orders។",
  ],
  limit: [
    "Only the naming and path shape are generated, not handlers. The id name is the resource name without a trailing s, so irregular plurals such as people need a manual edit.",
    "បង្កើតតែឈ្មោះ និងរូបរាង path ប៉ុណ្ណោះ មិនមែន handler ទេ។ ឈ្មោះ id គឺឈ្មោះ resource ដកអក្សរ s ចុង ដូច្នេះពហុវចនៈមិនទៀងទាត់ដូចជា people ត្រូវកែដោយដៃ។",
  ],
  input: true,
  options: [
    inputD(["Resources, one per line. Use a slash to nest: users/orders.", "Resource មួយបន្ទាត់ក្នុងមួយ។ ប្រើ / ដើម្បីដាក់ក្នុងគ្នា៖ users/orders។"]),
    selD("style", ROUTE_STYLES, "express", ["Route syntax of the target framework.", "វាក្យសម្ព័ន្ធ route របស់ framework គោលដៅ។"]),
    opt("prefix", "text", ["Path prefix such as /api/v1.", "បុព្វបទ path ដូចជា /api/v1។"], { default: "/api" }),
  ],
  samples: [
    { input: "users\nusers/orders", style: "express", prefix: "/api" },
    { input: "articles\narticles/comments", style: "spring", prefix: "/api/v1" },
  ],
  related: ["dynamic-route-generator", "express-route-generator", "spring-boot-route-generator"],
  refs: ["rfc3986", "mdn-url"],
  run: (o, text) => {
    const style = o.choice("style", ROUTE_STYLES, "express");
    const prefix = (o.str("prefix", "") ?? "").replace(/\/+$/, "");
    const rows: { method: string; route: string; action: string }[] = [];
    for (const res of lines(text, 200)) {
      const names = res.split("/").filter(Boolean);
      if (names.some((n) => !/^[A-Za-z][A-Za-z0-9_-]*$/.test(n))) invalid(`resource "${res.slice(0, 40)}"`);
      const idOf = (n: string) => `${n.replace(/s$/, "").replace(/-/g, "_")}Id`;
      const base = names.map((n, i) => (i < names.length - 1 ? `${n}/:${idOf(n)}` : n)).join("/");
      const item = `${base}/:${idOf(names[names.length - 1])}`;
      const add = (method: string, p: string, action: string) =>
        rows.push({ method, route: toStyle(compilePath(`${prefix}/${p}`), style).route, action });
      add("GET", base, "list");
      add("POST", base, "create");
      add("GET", item, "read");
      add("PUT", item, "replace");
      add("PATCH", item, "update");
      add("DELETE", item, "delete");
    }
    return { style, count: rows.length, table: rows.map((r) => `${r.method.padEnd(6)} ${r.route}  # ${r.action}`).join("\n"), rows };
  },
});

const pathVariableExtractor = tool({
  kh: "កម្មវិធីដកអថេរពី Path",
  ov: [
    "Extracts the named variables of a route pattern from each URL or path, decoding percent-encoding.",
    "ដកអថេរមានឈ្មោះនៃគំរូ route ពី URL ឬ path នីមួយៗ ដោយបកកូដ percent-encoding។",
  ],
  use: [
    "Use it to see what an API will receive as path parameters for real request URLs.",
    "ប្រើដើម្បីមើលថា API នឹងទទួលអ្វីជា path parameter សម្រាប់ URL សំណើពិត។",
  ],
  limit: [
    "Only the path is examined; the query string and fragment are ignored. A value with an invalid percent sequence is kept undecoded and reported as such.",
    "ពិនិត្យតែ path ប៉ុណ្ណោះ query string និង fragment ត្រូវបានមិនអើពើ។ តម្លៃដែលមាន percent sequence មិនត្រឹមត្រូវ ត្រូវរក្សាទុកមិនបកកូដ ហើយរាយការណ៍។",
  ],
  input: true,
  options: [inputD(["URLs or paths, one per line.", "URL ឬ path មួយបន្ទាត់ក្នុងមួយ។"]), routeOpt(ROUTE_EX), caseOpt, strictOpt],
  samples: [
    { input: "/users/42/posts/7\n/users/a%20b/posts/9\n/users/1", route: ROUTE_EX },
    { input: "https://api.example.com/files/docs/a/b.txt?download=1", route: "/files/:path+" },
  ],
  related: ["url-path-parameter-builder", "url-route-matcher", "url-route-parameter-validator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const c = compilePath(o.str("route", null, true) as string, { caseInsensitive: o.bool("caseInsensitive"), strict: o.bool("strict") });
    const results = lines(text, LIMITS.maxItems).map((l) => {
      const v = matchPath(c, l);
      const bad = /%(?![0-9a-fA-F]{2})/.test(pathOf(l));
      return v
        ? { input: l, matched: true, variables: v, ...(bad ? { warning: "invalid percent sequence kept as is" } : {}) }
        : { input: l, matched: false };
    });
    return { route: c.pattern, variables: paramsOf(c).map((p) => p.name), matched: results.filter((r) => r.matched).length, results };
  },
});

const pathParameterBuilder = tool({
  kh: "កម្មវិធីបង្កើត Path Parameter",
  ov: [
    "Fills a route pattern with values, percent-encoding every segment, and optionally appends a query string.",
    "បំពេញគំរូ route ដោយតម្លៃ ដោយ percent-encode គ្រប់ segment ហើយអាចបន្ថែម query string។",
  ],
  use: [
    "Use it to build correct URLs for documentation, tests and redirects without hand-encoding.",
    "ប្រើដើម្បីបង្កើត URL ត្រឹមត្រូវសម្រាប់ឯកសារ តេស្ត និង redirect ដោយមិនបាច់ encode ដោយដៃ។",
  ],
  limit: [
    "Values are encoded with the strict RFC 3986 rule for path segments: a slash inside a value for a single-segment variable becomes %2F, which some servers and proxies decode or reject.",
    "តម្លៃត្រូវបាន encode តាមច្បាប់តឹងរ៉ឹង RFC 3986 សម្រាប់ path segment៖ / ក្នុងតម្លៃនៃអថេរ segment តែមួយ ក្លាយជា %2F ដែលម៉ាស៊ីនបម្រើ និង proxy ខ្លះបកកូដ ឬបដិសេធ។",
  ],
  options: [
    routeOpt(ROUTE_EX),
    opt(
      "values",
      "textarea",
      [
        "Variable values, one name=value per line. Use a/b/c for catch-all variables.",
        "តម្លៃអថេរ មួយ name=value ក្នុងមួយបន្ទាត់។ ប្រើ a/b/c សម្រាប់អថេរ catch-all។",
      ],
      { default: "id=42\npostId=hello world", required: true },
    ),
    opt("query", "textarea", ["Optional query parameters, one name=value per line.", "query parameter ជាជម្រើស មួយ name=value ក្នុងមួយបន្ទាត់។"], {
      default: "",
    }),
    opt(
      "base",
      "text",
      [
        "Optional origin placed before the path, for example https://api.example.com.",
        "origin ជាជម្រើសដាក់មុន path ឧទាហរណ៍ https://api.example.com។",
      ],
      { default: "" },
    ),
  ],
  samples: [
    {},
    { route: "/files/:path+", values: "path=docs/my file.txt", query: "download=1\nname=a&b", base: "https://cdn.example.com" },
  ],
  related: ["url-path-variable-extractor", "url-route-generator", "url-template-variable-extractor"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o) => {
    const c = compilePath(o.str("route", null, true) as string);
    const values: Record<string, string> = {};
    for (const l of lines(o.str("values", "") ?? "", 500, false)) {
      const i = l.indexOf("=");
      if (i > 0) values[l.slice(0, i).trim()] = l.slice(i + 1);
    }
    const path = buildPath(c, values);
    const q = lines(o.str("query", "") ?? "", 500, false)
      .map((l) => {
        const i = l.indexOf("=");
        return i < 0 ? encodeURIComponent(l) : `${encodeURIComponent(l.slice(0, i))}=${encodeURIComponent(l.slice(i + 1))}`;
      })
      .join("&");
    const base = (o.str("base", "") ?? "").replace(/\/+$/, "");
    if (base && !/^https?:\/\/[^/]+$/i.test(base)) invalid("base must be an http(s) origin");
    return {
      url: `${base}${path}${q ? `?${q}` : ""}`,
      path,
      variables: paramsOf(c).map((p) => ({ name: p.name, value: values[p.name] ?? null })),
    };
  },
});

type Rule = (v: string, arg: string) => string | null;
const RULES: Record<string, Rule> = {
  int: (v) => (/^-?\d{1,18}$/.test(v) ? null : "not an integer"),
  uint: (v) => (/^\d{1,18}$/.test(v) ? null : "not an unsigned integer"),
  number: (v) => (/^-?\d+(?:\.\d+)?$/.test(v) ? null : "not a number"),
  uuid: (v) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? null : "not a UUID"),
  slug: (v) => (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ? null : "not a lowercase slug"),
  alpha: (v) => (/^[A-Za-z]+$/.test(v) ? null : "not letters only"),
  alnum: (v) => (/^[A-Za-z0-9]+$/.test(v) ? null : "not letters and digits only"),
  hex: (v) => (/^[0-9a-fA-F]+$/.test(v) ? null : "not hexadecimal"),
  bool: (v) => (/^(true|false|0|1)$/i.test(v) ? null : "not a boolean"),
  date: (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return "not YYYY-MM-DD";
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? null : "not a real calendar date";
  },
  enum: (v, a) => (a.split("|").includes(v) ? null : `not one of ${a}`),
  len: (v, a) => {
    const [lo, hi] = a.split("-").map(Number);
    return v.length >= lo && v.length <= (hi || Infinity) ? null : `length not in ${a}`;
  },
  range: (v, a) => {
    const [lo, hi] = a.split("..").map(Number);
    const n = Number(v);
    return Number.isFinite(n) && n >= lo && n <= hi ? null : `not in ${a}`;
  },
  regex: (v, a) => {
    assertSafeRegex(a);
    return new RegExp(`^(?:${a})$`).test(v) ? null : "does not match the pattern";
  },
};

const routeParameterValidator = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Route Parameter",
  ov: [
    "Checks route parameter values against typed rules (int, uuid, slug, date, enum, range, regex) and flags path traversal, encoded slashes and control characters.",
    "ពិនិត្យតម្លៃ route parameter តាមច្បាប់មានប្រភេទ (int, uuid, slug, date, enum, range, regex) ហើយចង្អុលបង្ហាញ path traversal, slash ដែល encode និងតួអក្សរត្រួតពិនិត្យ។",
  ],
  use: [
    "Use it to design the validation of path variables before the controller code and to test hostile values.",
    "ប្រើដើម្បីរចនាការផ្ទៀងផ្ទាត់អថេរ path មុនកូដ controller និងសាកល្បងតម្លៃអាក្រក់។",
  ],
  limit: [
    "The rules run in your browser to show the idea. Real validation must run on the server for every request; a passing result here is not a security guarantee.",
    "ច្បាប់ដំណើរការក្នុង browser ដើម្បីបង្ហាញគំនិត។ ការផ្ទៀងផ្ទាត់ពិតត្រូវដំណើរការលើម៉ាស៊ីនបម្រើសម្រាប់គ្រប់សំណើ លទ្ធផលជាប់ទីនេះមិនមែនជាការធានាសុវត្ថិភាពទេ។",
  ],
  input: true,
  options: [
    inputD(["Values to check, one name=value per line.", "តម្លៃត្រូវពិនិត្យ មួយ name=value ក្នុងមួយបន្ទាត់។"]),
    opt(
      "rules",
      "textarea",
      [
        "Rules, one per line: name:type[:argument]. Types: int, uint, number, uuid, slug, alpha, alnum, hex, bool, date, enum:a|b, len:1-20, range:1..100, regex:[0-9]{3}.",
        "ច្បាប់ មួយក្នុងមួយបន្ទាត់៖ name:type[:argument]។ ប្រភេទ៖ int, uint, number, uuid, slug, alpha, alnum, hex, bool, date, enum:a|b, len:1-20, range:1..100, regex:[0-9]{3}។",
      ],
      { default: "id:uint\nslug:slug\nday:date", required: true },
    ),
  ],
  samples: [
    { input: "id=42\nslug=my-post\nday=2024-02-30", rules: "id:uint\nslug:slug\nday:date" },
    { input: "id=../etc/passwd\nrole=admin\nn=500", rules: "id:uint\nrole:enum:user|admin\nn:range:1..100" },
  ],
  related: ["url-path-variable-extractor", "url-route-matcher", "url-security-reference"],
  refs: ["rfc3986", "owasp-ssrf"],
  run: (o, text) => {
    const rules = new Map<string, { type: string; arg: string }>();
    for (const l of lines(o.str("rules", null, true) as string, 200)) {
      const m = /^([^:\s]+):([a-z]+)(?::(.*))?$/.exec(l);
      if (!m || !RULES[m[2]]) invalid(`rule "${l.slice(0, 40)}"`);
      rules.set(m![1], { type: m![2], arg: m![3] ?? "" });
    }
    const results = lines(text, 2000).map((l) => {
      const i = l.indexOf("=");
      const name = i < 0 ? l : l.slice(0, i).trim();
      const value = i < 0 ? "" : l.slice(i + 1);
      const problems: string[] = [];
      const r = rules.get(name);
      if (!r) problems.push("no rule for this variable");
      else {
        const msg = RULES[r.type](value, r.arg);
        if (msg) problems.push(msg);
      }
      let decoded = value;
      try {
        decoded = decodeURIComponent(value);
      } catch {
        problems.push("invalid percent sequence");
      }
      if (/(^|[\\/])\.\.($|[\\/])/.test(decoded)) problems.push("path traversal sequence");
      if (/%2f|%5c/i.test(value) || decoded.includes("\\")) problems.push("encoded or back slash");
      if (/[\u0000-\u001f\u007f]/.test(decoded)) problems.push("control character");
      return { variable: name, value, valid: problems.length === 0, problems };
    });
    return { valid: results.filter((r) => r.valid).length, invalid: results.filter((r) => !r.valid).length, results };
  },
});

const globToRegex = (glob: string, ci: boolean) => {
  let re = "^";
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      re += glob[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += glob[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\/]/g, "\\$&");
  }
  return new RegExp(`${re}$`, ci ? "i" : "");
};

const wildcardTester = tool({
  kh: "កម្មវិធីសាកល្បងគំរូ Wildcard",
  ov: [
    "Tests glob wildcards (* within a segment, ** across segments, ? for one character) against URLs and shows the regular expression it uses.",
    "សាកល្បង wildcard បែប glob (* ក្នុង segment ** ឆ្លង segment ? សម្រាប់មួយតួ) លើ URL ហើយបង្ហាញ regular expression ដែលប្រើ។",
  ],
  use: [
    "Use it for allow lists, CORS origins, ignore rules and CDN path rules.",
    "ប្រើសម្រាប់បញ្ជីអនុញ្ញាត CORS origin ច្បាប់មិនអើពើ និងច្បាប់ path របស់ CDN។",
  ],
  limit: [
    "Glob semantics differ between products (some treat * as crossing slashes). This tool uses the common shell meaning: * never matches a slash. Query strings are matched as ordinary text.",
    "អត្ថន័យ glob ខុសគ្នាតាមផលិតផល (ខ្លះចាត់ * ថាឆ្លង slash)។ ឧបករណ៍នេះប្រើអត្ថន័យ shell ទូទៅ៖ * មិនដែលផ្គូផ្គង slash ទេ។ query string ត្រូវផ្គូផ្គងជាអត្ថបទធម្មតា។",
  ],
  input: true,
  options: [
    inputD(["URLs or paths to test, one per line.", "URL ឬ path សម្រាប់សាកល្បង មួយបន្ទាត់ក្នុងមួយ។"]),
    opt("pattern", "text", ["Wildcard pattern.", "គំរូ wildcard។"], { default: "https://*.example.com/**/*.png", required: true }),
    opt("caseInsensitive", "boolean", ["Ignore letter case.", "មិនអើពើអក្សរតូចធំ។"], { default: false }),
  ],
  samples: [
    {
      input:
        "https://cdn.example.com/img/a/b.png\nhttps://cdn.example.com/b.png\nhttps://a.b.example.com/x.png\nhttps://cdn.example.com/x.jpg",
      pattern: "https://*.example.com/**/*.png",
    },
    { input: "/blog/2024/post\n/blog/2024/05/post", pattern: "/blog/?*/*" },
  ],
  related: ["url-wildcard-pattern-generator", "url-regex-tester", "url-pattern-matcher"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const pattern = o.str("pattern", null, true) as string;
    if (pattern.length > 500) invalid("pattern too long");
    const re = globToRegex(pattern, o.bool("caseInsensitive"));
    const results = lines(text, LIMITS.maxItems).map((u) => ({ url: u, matched: re.test(u) }));
    return { pattern, regex: re.source, matched: results.filter((r) => r.matched).length, total: results.length, results };
  },
});

const wildcardGenerator = tool({
  kh: "កម្មវិធីបង្កើតគំរូ Wildcard",
  ov: [
    "Infers the narrowest glob pattern that matches every sample URL by keeping the parts they share and replacing the varying parts with * or **.",
    "សន្និដ្ឋានគំរូ glob តូចបំផុតដែលផ្គូផ្គង URL គំរូទាំងអស់ ដោយរក្សាផ្នែកដែលដូចគ្នា ហើយជំនួសផ្នែកផ្លាស់ប្តូរដោយ * ឬ **។",
  ],
  use: [
    "Use it to draft an allow list or a rule from real examples instead of writing wildcards by hand.",
    "ប្រើដើម្បីព្រាងបញ្ជីអនុញ្ញាត ឬច្បាប់ពីឧទាហរណ៍ពិត ជំនួសការសរសេរ wildcard ដោយដៃ។",
  ],
  limit: [
    "The result is the narrowest pattern for the samples you gave, not a guarantee about other URLs. Review it before using it as a security rule: a pattern that is too wide can allow unintended addresses.",
    "លទ្ធផលជាគំរូតូចបំផុតសម្រាប់គំរូដែលអ្នកផ្តល់ មិនមែនការធានាអំពី URL ផ្សេងទេ។ ពិនិត្យមុនប្រើជាច្បាប់សុវត្ថិភាព៖ គំរូទូលាយពេកអាចអនុញ្ញាតអាសយដ្ឋានមិនចង់បាន។",
  ],
  input: true,
  options: [
    inputD(["Sample URLs, one per line (at least 2).", "URL គំរូ មួយបន្ទាត់ក្នុងមួយ (យ៉ាងតិច ២)។"]),
    opt("hostWildcard", "boolean", ["Replace a differing sub-domain label with *.", "ជំនួស label sub-domain ដែលខុសគ្នាដោយ *។"], {
      default: true,
    }),
  ],
  samples: [
    { input: "https://a.example.com/img/1.png\nhttps://b.example.com/img/2.png" },
    { input: "https://example.com/blog/2024/a\nhttps://example.com/blog/2023/b/c\nhttps://example.com/blog/x", hostWildcard: false },
  ],
  related: ["url-wildcard-pattern-tester", "url-regex-generator", "url-route-generator"],
  refs: ["rfc3986"],
  run: (o, text) => {
    const urls = lines(text, 500);
    if (urls.length < 2) invalid("at least two sample URLs");
    const parsed = urls.map((u) => {
      const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(.*)$/i.exec(u);
      return m
        ? { scheme: m[1].toLowerCase(), host: m[2].toLowerCase(), path: m[3].split("/").filter(Boolean) }
        : invalid(`not an absolute URL: ${u.slice(0, 40)}`);
    });
    const first = parsed[0];
    const scheme = parsed.every((p) => p.scheme === first.scheme) ? first.scheme : "*";
    const hl = parsed.map((p) => p.host.split("."));
    let host: string;
    if (parsed.every((p) => p.host === first.host)) host = first.host;
    else if (hl.every((h) => h.length === hl[0].length) && o.bool("hostWildcard", true))
      host = hl[0].map((_, i) => (hl.every((h) => h[i] === hl[0][i]) ? hl[0][i] : "*")).join(".");
    else host = "*";
    const lens = new Set(parsed.map((p) => p.path.length));
    let path: string;
    if (lens.size === 1)
      path = first.path.map((_, i) => (parsed.every((p) => p.path[i] === first.path[i]) ? first.path[i] : "*")).join("/");
    else {
      const min = Math.min(...lens);
      let pre = 0;
      while (pre < min && parsed.every((p) => p.path[pre] === first.path[pre])) pre += 1;
      path = `${first.path.slice(0, pre).join("/")}${pre ? "/" : ""}**`;
    }
    const pattern = `${scheme}://${host}/${path}`;
    const re = globToRegex(pattern, false);
    return { pattern, regex: re.source, coversAllSamples: urls.every((u) => re.test(u.replace(/[?#].*$/, ""))), samples: urls.length };
  },
});

const parseValues = (raw: string): Record<string, TemplateValue> | null => {
  if (!raw.trim()) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (typeof v !== "object" || v === null || Array.isArray(v)) return invalid("values must be a JSON object");
    return v as Record<string, TemplateValue>;
  } catch {
    return invalid("values must be JSON");
  }
};

const templateVariableExtractor = tool({
  kh: "កម្មវិធីដកអថេរពីគំរូ URI Template",
  ov: [
    "Parses RFC 6570 URI Templates, lists every variable with its operator, prefix and explode modifier, tells the template level (1 to 4) and optionally expands it with your values.",
    "វិភាគ URI Template តាម RFC 6570 រាយអថេរទាំងអស់ជាមួយ operator prefix និង explode modifier ប្រាប់កម្រិតគំរូ (១ ដល់ ៤) ហើយអាចពង្រីកដោយតម្លៃរបស់អ្នក។",
  ],
  use: [
    "Use it for HAL, OpenAPI links, GitHub style API URLs and any hypermedia client.",
    "ប្រើសម្រាប់ HAL, OpenAPI link, URL API បែប GitHub និង hypermedia client ណាមួយ។",
  ],
  limit: [
    "Implements RFC 6570 levels 1 to 4. The RFC does not define nested JSON values: lists and key/value objects are accepted as JSON, other types are stringified.",
    "អនុវត្ត RFC 6570 កម្រិត ១ ដល់ ៤។ RFC មិនកំណត់តម្លៃ JSON ជ្រៅទេ៖ បញ្ជី និង object key/value ទទួលជា JSON ប្រភេទផ្សេងត្រូវបំប្លែងជាអក្សរ។",
  ],
  input: true,
  options: [
    inputD(["URI Templates, one per line.", "URI Template មួយបន្ទាត់ក្នុងមួយ។"]),
    opt(
      "values",
      "textarea",
      [
        'Optional values as a JSON object, for example {"user":"fred","list":["red","green"]}.',
        'តម្លៃជាជម្រើសជា JSON object ឧទាហរណ៍ {"user":"fred","list":["red","green"]}។',
      ],
      { default: "" },
    ),
  ],
  samples: [
    {
      input: "https://api.example.com/users{/id}{?page,per_page}\n{+base}/search{?q*}",
      values: '{"id":"42","page":2,"base":"https://x.example","q":{"a":"1","b":"2"}}',
    },
    {
      input: "{var:3}\n{/list*,path:4}\n{;x,y}\n{&x}",
      values: '{"var":"value","list":["red","green","blue"],"path":"/foo/bar","x":"1024","y":"768"}',
    },
  ],
  related: ["url-template-comparison", "url-template-reference", "rfc-6570-reference"],
  refs: ["rfc6570"],
  run: (o, text) => {
    const values = parseValues(o.str("values", "") ?? "");
    const results = lines(text, 500).map((t) => {
      const { parts, issues } = parseTemplate(t);
      const vars = parts.flatMap((p) =>
        p.kind === "expr"
          ? p.vars.map((v) => ({ name: v.name, operator: p.op || "(none)", prefix: v.prefix || null, explode: v.explode }))
          : [],
      );
      return {
        template: t,
        level: templateLevel(parts),
        variables: vars,
        issues,
        ...(values && issues.length === 0 ? { expanded: expandParts(parts, values) } : {}),
      };
    });
    return { count: results.length, results };
  },
});

const templateComparison = tool({
  kh: "កម្មវិធីប្រៀបធៀបគំរូ URI Template",
  ov: [
    "Compares two URI Templates: shared variables, variables only on one side, operator and modifier differences and whether they expand to the same URL for the same values.",
    "ប្រៀបធៀប URI Template ពីរ៖ អថេរដែលដូចគ្នា អថេរមានតែម្ខាង ភាពខុសគ្នានៃ operator និង modifier និងថាតើវាពង្រីកទៅជា URL ដូចគ្នាដែរឬទេសម្រាប់តម្លៃដូចគ្នា។",
  ],
  use: [
    "Use it to review an API change that renames variables or switches path to query parameters.",
    "ប្រើដើម្បីពិនិត្យការផ្លាស់ប្តូរ API ដែលប្តូរឈ្មោះអថេរ ឬប្តូរ path ទៅ query parameter។",
  ],
  limit: [
    "Equality is tested with generated sample values, so two templates reported as equal are equal for those samples; it is not a proof for all possible values.",
    "សមភាពត្រូវបានសាកល្បងដោយតម្លៃគំរូដែលបង្កើត ដូច្នេះគំរូពីរដែលរាយការណ៍ថាស្មើគ្នា គឺស្មើគ្នាសម្រាប់គំរូទាំងនោះ មិនមែនភស្តុតាងសម្រាប់តម្លៃទាំងអស់ទេ។",
  ],
  input: true,
  options: [
    inputD(["The first URI Template.", "URI Template ទី១។"]),
    opt("other", "text", ["The second URI Template.", "URI Template ទី២។"], { default: "/users/{id}{?page}", required: true }),
  ],
  samples: [
    { input: "/users{/id}{?page,size}", other: "/users/{id}{?page}" },
    { input: "{+base}/items{?q}", other: "{+base}/items{?q}" },
  ],
  related: ["url-template-variable-extractor", "url-template-reference", "rfc-6570-reference"],
  refs: ["rfc6570"],
  run: (o, text) => {
    const a = parseTemplate(text.trim());
    const b = parseTemplate((o.str("other", null, true) as string).trim());
    if (a.issues.length || b.issues.length) invalid(`template: ${[...a.issues, ...b.issues][0].detail}`);
    const flat = (parts: typeof a.parts) =>
      parts.flatMap((p) =>
        p.kind === "expr" ? p.vars.map((v) => ({ name: v.name, op: p.op, prefix: v.prefix, explode: v.explode })) : [],
      );
    const va = flat(a.parts);
    const vb = flat(b.parts);
    const na = new Set(va.map((v) => v.name));
    const nb = new Set(vb.map((v) => v.name));
    const sample: Record<string, TemplateValue> = {};
    for (const n of new Set([...na, ...nb])) sample[n] = `v-${n}`;
    const ea = expandParts(a.parts, sample);
    const eb = expandParts(b.parts, sample);
    const changed = va
      .filter((x) => vb.some((y) => y.name === x.name && (y.op !== x.op || y.explode !== x.explode || y.prefix !== x.prefix)))
      .map((x) => x.name);
    return {
      levelA: templateLevel(a.parts),
      levelB: templateLevel(b.parts),
      shared: [...na].filter((n) => nb.has(n)),
      onlyInFirst: [...na].filter((n) => !nb.has(n)),
      onlyInSecond: [...nb].filter((n) => !na.has(n)),
      operatorOrModifierChanged: [...new Set(changed)],
      sampleExpansion: { first: ea, second: eb },
      sameForSampleValues: ea === eb,
      variablesFirst: variablesOf(a.parts),
    };
  },
});

const conflictDetector = tool({
  kh: "កម្មវិធីរកការប៉ះទង្គិច Route",
  ov: [
    "Finds routes that can match the same request: identical shapes, one route hiding another because it is declared earlier, and overlaps between a static and a dynamic route.",
    "រកផ្លូវដែលអាចផ្គូផ្គងសំណើតែមួយ៖ រូបរាងដូចគ្នា ផ្លូវមួយបាំងផ្លូវមួយទៀតព្រោះប្រកាសមុន និងការត្រួតគ្នារវាងផ្លូវ static និង dynamic។",
  ],
  use: [
    "Use it before deploying a routing table, an OpenAPI file or a gateway configuration.",
    "ប្រើមុនដាក់ឲ្យប្រើតារាង routing ឯកសារ OpenAPI ឬការកំណត់ gateway។",
  ],
  limit: [
    "Overlaps are found by trying generated candidate paths, so a conflict that needs an unusual value (for example a regex that only matches one rare string) can be missed. A reported conflict is real for the path shown.",
    "ការត្រួតគ្នាត្រូវបានរកឃើញដោយសាកល្បង path បេក្ខជនដែលបង្កើត ដូច្នេះការប៉ះទង្គិចដែលត្រូវការតម្លៃមិនធម្មតាអាចខកខាន។ ការប៉ះទង្គិចដែលរាយការណ៍ជាការពិតសម្រាប់ path ដែលបង្ហាញ។",
  ],
  input: true,
  options: [inputD([...TABLE]), caseOpt],
  samples: [
    { input: "GET /users/:id -> show\nGET /users/me -> me\nGET /users/:name -> byName\nPOST /users/:id -> update" },
    { input: "/files/:path+ -> a\n/files/logo.png -> b\n/files/:a/:b -> c" },
  ],
  related: ["url-route-matcher", "url-routing-rule-analyzer", "url-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const rules = parseRules(text, o.bool("caseInsensitive"));
    const conflicts: Record<string, unknown>[] = [];
    for (let i = 0; i < rules.length; i += 1)
      for (let j = i + 1; j < rules.length; j += 1) {
        const a = rules[i];
        const b = rules[j];
        if (a.method !== b.method && a.method !== "ANY" && b.method !== "ANY") continue;
        if (shapeOf(a.compiled) === shapeOf(b.compiled)) {
          conflicts.push({
            type: "identical-shape",
            first: `${a.method} ${a.pattern}`,
            second: `${b.method} ${b.pattern}`,
            lines: [a.line, b.line],
            advice: "Renaming a variable does not help: the two routes accept the same paths, change one path.",
          });
          continue;
        }
        const shared = [
          ...new Set([
            ...candidates(a.compiled).filter((p) => matchPath(b.compiled, p)),
            ...candidates(b.compiled).filter((p) => matchPath(a.compiled, p)),
          ]),
        ];
        if (!shared.length) continue;
        const aCoversB = candidates(b.compiled).every((p) => matchPath(a.compiled, p));
        conflicts.push({
          type: aCoversB ? "shadowed-if-first-wins" : "overlap",
          first: `${a.method} ${a.pattern}`,
          second: `${b.method} ${b.pattern}`,
          lines: [a.line, b.line],
          example: shared[0],
          advice: aCoversB
            ? "The earlier route accepts everything the later one accepts: declare the more specific route first or use a framework that ranks by specificity."
            : "Both can match the example path: make the patterns disjoint or document the precedence.",
        });
      }
    return { routes: rules.length, conflicts: conflicts.length, details: conflicts };
  },
});

const rulesAnalyzer = tool({
  kh: "កម្មវិធីវិភាគច្បាប់ Routing",
  ov: [
    "Reviews a routing table for design problems: catch-all routes declared too early, duplicate variable names, trailing-slash style, case-only differences, deep nesting and static routes hidden by dynamic ones.",
    "ពិនិត្យតារាង routing រកបញ្ហារចនា៖ route catch-all ប្រកាសមុនពេក ឈ្មោះអថេរស្ទួន រចនាប័ទ្ម slash ចុង ភាពខុសគ្នាតែអក្សរតូចធំ ការដាក់ជ្រៅពេក និង route static ដែលត្រូវ dynamic បាំង។",
  ],
  use: ["Use it as a quick lint of an API or website route list during code review.", "ប្រើជា lint រហ័សនៃបញ្ជីផ្លូវ API ឬគេហទំព័រក្នុងពេលពិនិត្យកូដ។"],
  limit: [
    "A heuristic review of route text only; it does not know your framework's tie-break rules or middleware. Findings are suggestions with a severity, not errors.",
    "ការពិនិត្យបែប heuristic លើអត្ថបទ route ប៉ុណ្ណោះ វាមិនស្គាល់ច្បាប់ជ្រើសរើស ឬ middleware របស់ framework អ្នកទេ។ លទ្ធផលជាសំណូមពរមានកម្រិតធ្ងន់ មិនមែនកំហុសទេ។",
  ],
  input: true,
  options: [inputD([...TABLE])],
  samples: [
    { input: "GET /files/:path* -> files\nGET /files/logo.png -> logo\nGET /Users/:id -> a\nGET /users/:id/ -> b" },
    { input: "GET /a/:id/b/:name -> ok\nGET /x/y/z/w/v/u/t -> deep" },
  ],
  related: ["url-route-conflict-detector", "url-route-matcher", "url-seo-best-practices"],
  refs: ["rfc3986", "google-url-structure"],
  run: (o, text) => {
    void o;
    const rules = parseRules(text);
    const findings: { severity: "high" | "medium" | "low"; line: number; message: string }[] = [];
    const add = (severity: "high" | "medium" | "low", line: number, message: string) => findings.push({ severity, line, message });
    const staticPart = (p: string) => p.replace(/:[A-Za-z0-9_]+|\{[^}]*\}|\[[^\]]*\]/g, "");
    rules.forEach((r, i) => {
      const catchAll = r.compiled.segs.some((s) => s.mod === "*" || s.mod === "+");
      const later = rules.slice(i + 1);
      for (const l of later) {
        const same = r.method === l.method || r.method === "ANY";
        if (catchAll && same && candidates(l.compiled).every((p) => matchPath(r.compiled, p)))
          add("high", l.line, `"${l.pattern}" is hidden by the earlier catch-all "${r.pattern}" when declaration order decides`);
        else if (
          !catchAll &&
          same &&
          r.compiled.segs.some((s) => s.toks.some((t) => t.t === "p")) &&
          shapeOf(r.compiled) !== shapeOf(l.compiled) &&
          candidates(l.compiled).every((p) => matchPath(r.compiled, p))
        )
          add("medium", l.line, `"${l.pattern}" is also matched by the earlier dynamic route "${r.pattern}"`);
        if (
          r.method === l.method &&
          r.pattern !== l.pattern &&
          r.pattern.toLowerCase().replace(/\/$/, "") === l.pattern.toLowerCase().replace(/\/$/, "")
        )
          add("medium", l.line, `"${l.pattern}" differs from "${r.pattern}" only by letter case or trailing slash`);
      }
      const names = paramsOf(r.compiled).map((p) => p.name);
      if (new Set(names).size !== names.length) add("high", r.line, "duplicate variable name");
      if (r.compiled.segs.length > 6) add("low", r.line, `${r.compiled.segs.length} path levels deep: consider flattening`);
      if (r.pattern.length > 1 && r.pattern.endsWith("/"))
        add("low", r.line, "trailing slash in the pattern: choose one style for the whole table");
      if (/[A-Z]/.test(staticPart(r.pattern)))
        add("low", r.line, "upper-case letters in the static part: URLs are case-sensitive, prefer lower case");
      if (staticPart(r.pattern).includes("_")) add("low", r.line, "underscore in the static part: hyphens are preferred in URLs");
    });
    return {
      routes: rules.length,
      findings: findings.length,
      high: findings.filter((f) => f.severity === "high").length,
      details: findings,
    };
  },
});

export const routingTools: Record<string, UrlTool> = {
  "url-regex-generator": regexGen,
  "url-regex-tester": regexTester,
  "url-pattern-builder": urlPatternBuilder,
  "url-pattern-matcher": urlPatternMatcher,
  "url-route-matcher": routeMatcher,
  "url-route-generator": routeGenerator,
  "url-path-variable-extractor": pathVariableExtractor,
  "url-path-parameter-builder": pathParameterBuilder,
  "url-route-parameter-validator": routeParameterValidator,
  "url-wildcard-pattern-generator": wildcardGenerator,
  "url-wildcard-pattern-tester": wildcardTester,
  "url-template-variable-extractor": templateVariableExtractor,
  "url-template-comparison": templateComparison,
  "url-route-conflict-detector": conflictDetector,
  "url-routing-rule-analyzer": rulesAnalyzer,
  ...routingGenTools,
};
