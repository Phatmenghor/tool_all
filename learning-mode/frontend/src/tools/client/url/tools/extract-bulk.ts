/* URL Tools: bulk URL list processing (parse, normalize, clean, domains, parameters, duplicates, sorting, filtering, merging, splitting, comparing,
 * grouping, statistics and exports). Everything is local, capped at 100,000 lines and runs in chunks so the tab stays responsive. */
import type { Opts } from "../../shared/opts";
import { LIMITS } from "../core/errors";
import { bo, clip, fail, mk, nu, parseWeb, readLines, safeRegex, se, ta, tally, tick, tx, type Pair, type UrlOption } from "../core/b-kit";
import { hostInfo } from "../core/b-psl";
import { removeWhere, splitUrl, joinUrl } from "../core/b-utm";
import { isTracking } from "../core/b-tracking";
import { NORM_RFC, transform, type Norm } from "../core/normalize";
import { out, type UrlTool } from "../core/spec";
import { bulkExportTools } from "./extract-export";

const LIST_LIMIT: Pair = [
  "Works on one URL per line, up to 100,000 lines of at most 4,096 characters, entirely in this browser. Lines that are not parseable URLs are reported or kept as written, never silently dropped; the WHATWG parser is used, so some inputs a strict RFC 3986 parser would accept are repaired.",
  "ដំណើរការលើ URL មួយក្នុងមួយបន្ទាត់ រហូតដល់ ១០០,០០០ បន្ទាត់ ក្នុងមួយបន្ទាត់មិនលើស ៤,០៩៦ តួអក្សរ ទាំងស្រុងក្នុងកម្មវិធីរុករកនេះ។ បន្ទាត់ដែលមិនអាចញែកជា URL ត្រូវបានរាយការណ៍ ឬរក្សាដូចសរសេរ មិនដែលត្រូវបានទម្លាក់ដោយស្ងៀមស្ងាត់ទេ៖ ប្រើកម្មវិធីញែក WHATWG ដូច្នេះធាតុចូលខ្លះដែលកម្មវិធីញែក RFC 3986 តឹងរ៉ឹងទទួលយកត្រូវបានកែតម្រូវ។",
];
const REF = ["rfc3986", "whatwg-url"];

export function lines(text: string): string[] {
  const l = readLines(text, false);
  for (const x of l) if (x.length > LIMITS.maxLine) fail("lineTooLong", { line: l.indexOf(x) + 1, max: LIMITS.maxLine });
  return l;
}

const listOut = (arr: string[], meta: Record<string, unknown> = {}, name = "urls.txt") =>
  out(arr.join("\n"), name, { lines: arr.length, ...meta });

type CompareMode = "exact" | "normalized" | "loose";
const compareOpt = se("compare", ["exact", "normalized", "loose"], "normalized", [
  "How URLs are compared: exact text; normalized (RFC 3986 case, dot segments, default ports, escapes, fragment ignored); loose (also www, http/https, trailing slash, tracking parameters and parameter order ignored).",
  "របៀបប្រៀបធៀប URL៖ exact អត្ថបទពិតប្រាកដ។ normalized (អក្សរធំតូច RFC 3986 dot segment ច្រកលំនាំដើម escape មិនអើពើ fragment)។ loose (មិនអើពើ www http/https slash ចុង ប៉ារ៉ាម៉ែត្រតាមដាន និងលំដាប់ប៉ារ៉ាម៉ែត្រ)។",
]);

export function keyOf(raw: string, mode: CompareMode): string {
  if (mode === "exact") return raw;
  const n: Norm = { ...NORM_RFC, fragment: "remove" };
  let k = raw;
  try {
    k = transform(
      raw,
      mode === "loose"
        ? { ...n, www: "remove", protocol: "https", trailingSlash: "remove", removeTracking: true, sortQuery: true, removeEmpty: false }
        : n,
    ).url;
  } catch {
    k = raw;
  }
  return mode === "loose" ? k.toLowerCase() : k;
}

const cmp = (o: Opts): CompareMode => o.choice("compare", ["exact", "normalized", "loose"] as const, "normalized");

function parseRow(l: string) {
  const u = parseWeb(l, false);
  if (!u) return { url: clip(l, 200), valid: false, reason: /^[\w-]+(\.[\w-]+)+/.test(l) ? "no scheme (add https://)" : "not a valid URL" };
  const tld = u.hostname.split(".").pop() ?? "";
  return {
    url: u.href,
    valid: true,
    scheme: u.protocol.replace(":", ""),
    username: u.username ? "***" : "",
    password: u.password ? "***" : "",
    host: u.hostname,
    port: u.port,
    tld,
    path: u.pathname,
    query: u.search.replace(/^\?/, ""),
    fragment: u.hash.replace(/^#/, ""),
    pathDepth: u.pathname.split("/").filter(Boolean).length,
    parameters: [...u.searchParams.keys()].length,
  };
}

const NORM_OPTS: UrlOption[] = [
  se("www", ["keep", "add", "remove"], "keep", ["www prefix.", "បុព្វបទ www។"]),
  se("protocol", ["keep", "https", "http"], "keep", ["Force a scheme.", "បង្ខំ scheme។"]),
  se("trailingSlash", ["keep", "add", "remove"], "keep", ["Trailing slash style.", "ស្ទីល slash ចុង។"]),
  se("fragment", ["keep", "remove"], "keep", ["Keep or remove #fragments.", "រក្សា ឬលុប #fragment។"]),
  bo("removeTracking", false, ["Remove tracking parameters.", "លុបប៉ារ៉ាម៉ែត្រតាមដាន។"]),
  bo("sortQuery", false, ["Sort query parameters by name.", "តម្រៀបប៉ារ៉ាម៉ែត្រ query តាមឈ្មោះ។"]),
  bo("removeEmpty", false, ["Remove parameters with empty values.", "លុបប៉ារ៉ាម៉ែត្រដែលតម្លៃទទេ។"]),
  se("credentials", ["keep", "remove"], "keep", ["Keep or remove user:password@.", "រក្សា ឬលុប user:password@។"]),
  se("idn", ["keep", "ascii", "unicode"], "keep", [
    "Host spelling: keep, Punycode (ascii) or Unicode.",
    "ការសរសេរ host៖ រក្សា Punycode (ascii) ឬ Unicode។",
  ]),
  bo("dupSlashes", false, ["Collapse repeated slashes in the path.", "បង្រួមសញ្ញា slash ដដែលក្នុងផ្លូវ។"]),
];
const normOf = (o: Opts): Norm => ({
  ...NORM_RFC,
  www: o.choice("www", ["keep", "add", "remove"] as const, "keep"),
  protocol: o.choice("protocol", ["keep", "https", "http"] as const, "keep"),
  trailingSlash: o.choice("trailingSlash", ["keep", "add", "remove"] as const, "keep"),
  fragment: o.choice("fragment", ["keep", "remove"] as const, "keep"),
  removeTracking: o.bool("removeTracking"),
  sortQuery: o.bool("sortQuery"),
  removeEmpty: o.bool("removeEmpty"),
  credentials: o.choice("credentials", ["keep", "remove"] as const, "keep"),
  idn: o.choice("idn", ["keep", "ascii", "unicode"] as const, "keep"),
  dupSlashes: o.bool("dupSlashes"),
});

const cap = (s: string[], n = 1000): string[] => s.slice(0, n);

export const bulkTools: Record<string, UrlTool> = {
  "bulk-url-parser": mk({
    kh: "កម្មវិធីញែក URL ជាបណ្តុំ",
    ov: [
      "Parses a list of URLs into a table: scheme, host, port, path, query, fragment, path depth and parameter count, with passwords masked, and says why a line is not a valid URL.",
      "ញែកបញ្ជី URL ទៅជាតារាង៖ scheme host port ផ្លូវ query fragment ជម្រៅផ្លូវ និងចំនួនប៉ារ៉ាម៉ែត្រ ជាមួយពាក្យសម្ងាត់ត្រូវបិទបាំង ហើយប្រាប់មូលហេតុដែលបន្ទាត់មិនមែនជា URL ត្រឹមត្រូវ។",
    ],
    use: [
      "Use it to turn a raw URL list into columns for a spreadsheet or an audit.",
      "ប្រើដើម្បីបម្លែងបញ្ជី URL ដើមទៅជាជួរឈរសម្រាប់សៀវភៅបញ្ជី ឬសវនកម្ម។",
    ],
    lim: LIST_LIMIT,
    opts: [se("format", ["json", "csv"], "json", ["Output format.", "ទម្រង់លទ្ធផល។"])],
    s: [
      { input: "https://user:pw@example.com:8443/a/b?x=1&y=2#top\nexample.com/no-scheme\nnot a url" },
      { input: "https://example.com/\nhttp://[::1]:3000/x", format: "csv" },
    ],
    rel: ["bulk-url-normalizer", "bulk-url-domain-extractor", "url-list-statistics-analyzer"],
    refs: REF,
    run: async (o: Opts, text: string) => {
      const rows: ReturnType<typeof parseRow>[] = [];
      const ls = lines(text);
      for (let i = 0; i < ls.length; i += 1) {
        rows.push(parseRow(ls[i]));
        if (i % 5000 === 4999) await tick();
      }
      const valid = rows.filter((r) => r.valid).length;
      const meta = { total: rows.length, valid, invalid: rows.length - valid };
      if (o.choice("format", ["json", "csv"] as const, "json") === "csv") {
        const cols = ["url", "valid", "scheme", "host", "port", "path", "query", "fragment", "pathDepth", "parameters", "reason"];
        const q = (v: unknown) => {
          const s = String(v ?? "");
          return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s;
        };
        return out(
          [cols.join(","), ...rows.map((r) => cols.map((c) => q((r as Record<string, unknown>)[c])).join(","))].join("\n"),
          "parsed-urls.csv",
          meta,
          "text/csv",
        );
      }
      return out(JSON.stringify(rows, null, 2), "parsed-urls.json", meta, "application/json");
    },
  }),
  "bulk-url-normalizer": mk({
    kh: "កម្មវិធីធ្វើ URL ឱ្យទៅជាស្តង់ដារជាបណ្តុំ",
    ov: [
      "Normalizes every URL with RFC 3986 section 6.2 rules (case, dot segments, default ports, percent-escapes) plus optional www, scheme, trailing slash, fragment, tracking, parameter order, credentials and IDN choices.",
      "ធ្វើ URL នីមួយៗឱ្យទៅជាស្តង់ដារតាមច្បាប់ RFC 3986 ផ្នែក 6.2 (អក្សរធំតូច dot segment ច្រកលំនាំដើម percent-escape) បូកនឹងជម្រើស www scheme slash ចុង fragment ការតាមដាន លំដាប់ប៉ារ៉ាម៉ែត្រ ព័ត៌មានសម្គាល់ និង IDN។",
    ],
    use: ["Use it before deduplicating, comparing or importing a URL list.", "ប្រើមុនលុបស្ទួន ប្រៀបធៀប ឬនាំចូលបញ្ជី URL។"],
    lim: [
      `Syntax-based normalization only: two normalized URLs can still point to the same resource, and trailing-slash or case changes are only safe if your server treats them as equal. ${LIST_LIMIT[0]}`,
      `ការធ្វើស្តង់ដារតាមវាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ៖ URL ដែលបានធ្វើស្តង់ដារពីរនៅតែអាចចង្អុលទៅធនធានដូចគ្នា ហើយការផ្លាស់ប្តូរ slash ចុង ឬអក្សរធំតូចសុវត្ថិភាពតែពេលម៉ាស៊ីនមេចាត់ទុកវាស្មើគ្នា។ ${LIST_LIMIT[1]}`,
    ],
    opts: NORM_OPTS,
    s: [
      { input: "HTTP://Example.COM:80/a/./b/../c?b=2&a=1&utm_source=x#frag" },
      {
        input: "http://www.example.com/path/\nhttps://example.com/path",
        www: "remove",
        protocol: "https",
        trailingSlash: "remove",
        removeTracking: true,
        sortQuery: true,
        fragment: "remove",
      },
    ],
    rel: ["bulk-url-cleaner", "url-duplicate-remover", "bulk-url-parser"],
    refs: ["rfc3986", "whatwg-url", "rfc3987"],
    run: (o: Opts, text: string) => {
      const n = normOf(o);
      let changed = 0;
      const res = lines(text).map((l) => {
        try {
          const r = transform(l, n);
          if (r.url !== l) changed += 1;
          return r.url;
        } catch {
          return l;
        }
      });
      return listOut(res, { changed }, "normalized-urls.txt");
    },
  }),
  "bulk-url-cleaner": mk({
    kh: "កម្មវិធីសម្អាត URL ជាបណ្តុំ",
    ov: [
      "Cleans a pasted list: trims spaces, quotes, angle brackets and trailing punctuation, adds a missing scheme, optionally removes tracking parameters and fragments, drops invalid lines and duplicates, and reports what it changed.",
      "សម្អាតបញ្ជីដែលបានបិទភ្ជាប់៖ កាត់ចន្លោះ សញ្ញាសម្រង់ ដង្កៀប និងវណ្ណយុត្តិចុង បន្ថែម scheme ដែលបាត់ ជម្រើសលុបប៉ារ៉ាម៉ែត្រតាមដាន និង fragment លុបបន្ទាត់មិនត្រឹមត្រូវ និងស្ទួន ហើយរាយការណ៍អ្វីដែលបានផ្លាស់ប្តូរ។",
    ],
    use: [
      "Use it on lists copied from emails, spreadsheets or chats before processing them.",
      "ប្រើលើបញ្ជីដែលចម្លងពីអ៊ីមែល សៀវភៅបញ្ជី ឬការជជែក មុនដំណើរការវា។",
    ],
    lim: LIST_LIMIT,
    opts: [
      bo("addScheme", true, ["Add https:// to lines that look like host/path.", "បន្ថែម https:// ទៅបន្ទាត់ដែលមើលទៅដូច host/path។"]),
      bo("removeTracking", false, ["Remove tracking parameters.", "លុបប៉ារ៉ាម៉ែត្រតាមដាន។"]),
      bo("removeFragment", false, ["Remove #fragments.", "លុប #fragment។"]),
      bo("dropInvalid", true, ["Drop lines that are still not valid URLs.", "ទម្លាក់បន្ទាត់ដែលនៅតែមិនមែនជា URL ត្រឹមត្រូវ។"]),
      bo("unique", true, ["Remove duplicate URLs.", "លុប URL ស្ទួន។"]),
    ],
    s: [
      { input: ' "https://example.com/a",\n<https://example.com/b>\nexample.org/c.\nnot a url\nhttps://example.com/a' },
      { input: "example.com/p?utm_source=x&id=1#top", removeTracking: true, removeFragment: true },
    ],
    rel: ["bulk-url-normalizer", "url-duplicate-remover", "bulk-url-parameter-remover"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const dropped: string[] = [];
      const res: string[] = [];
      for (const raw of lines(text)) {
        let l = raw.replace(/^[\s"'<([]+|[\s"'>)\],;]+$/g, "").replace(/[.]+$/, "");
        if (o.bool("addScheme", true) && !/^[a-z][a-z0-9+.-]*:/i.test(l) && /^[\w-]+(\.[\w-]+)+([/:?#]|$)/.test(l)) l = `https://${l}`;
        if (o.bool("removeTracking") || o.bool("removeFragment")) {
          const p = splitUrl(l);
          if (o.bool("removeTracking")) removeWhere(p, (n) => isTracking(n));
          if (o.bool("removeFragment")) p.hash = "";
          l = joinUrl(p);
        }
        if (o.bool("dropInvalid", true) && !parseWeb(l, false)) {
          dropped.push(raw);
          continue;
        }
        res.push(l);
      }
      const final = o.bool("unique", true) ? [...new Set(res)] : res;
      return listOut(
        final,
        {
          droppedInvalid: dropped.length,
          duplicatesRemoved: res.length - final.length,
          firstDropped: dropped.slice(0, 5).join(" | ") || "none",
        },
        "clean-urls.txt",
      );
    },
  }),
  "bulk-url-domain-extractor": mk({
    kh: "កម្មវិធីស្រង់ដូមេនពី URL ជាបណ្តុំ",
    ov: [
      "Extracts the host, registrable domain (public suffix list) or full host with port from every URL, lists each once with counts, and can sort by frequency.",
      "ស្រង់ host ដូមេនចុះឈ្មោះ (បញ្ជី public suffix) ឬ host ពេញជាមួយ port ពី URL នីមួយៗ រាយនីមួយៗម្តងជាមួយចំនួន ហើយអាចតម្រៀបតាមប្រេកង់។",
    ],
    use: [
      "Use it to see which sites a link list points to, for allow-lists and audits.",
      "ប្រើដើម្បីមើលថាបញ្ជីតំណចង្អុលទៅគេហទំព័រណា សម្រាប់បញ្ជីអនុញ្ញាត និងសវនកម្ម។",
    ],
    lim: [
      `Registrable domains use the public suffix list snapshot bundled with the tldts library, which can lag behind publicsuffix.org and says nothing about registration. ${LIST_LIMIT[0]}`,
      `ដូមេនចុះឈ្មោះប្រើ snapshot បញ្ជី public suffix ដែលភ្ជាប់ជាមួយបណ្ណាល័យ tldts ដែលអាចយឺតជាង publicsuffix.org ហើយមិនប្រាប់អ្វីអំពីការចុះឈ្មោះទេ។ ${LIST_LIMIT[1]}`,
    ],
    opts: [
      se("level", ["host", "registrable", "host-port"], "registrable", ["What to extract.", "អ្វីដែលត្រូវស្រង់។"]),
      bo("unique", true, ["List each value once.", "រាយតម្លៃនីមួយៗម្តង។"]),
      bo("withCounts", false, ["Show counts as 'value<TAB>count', most frequent first.", "បង្ហាញចំនួនជា 'value<TAB>count' ញឹកញាប់បំផុតមុន។"]),
      bo("privateDomains", false, [
        "Treat private suffixes (github.io, blogspot.com) as public suffixes.",
        "ចាត់ suffix ឯកជន (github.io blogspot.com) ជា public suffix។",
      ]),
    ],
    s: [
      { input: "https://www.example.co.uk/a\nhttps://blog.example.co.uk/b\nhttps://user.github.io/x\nhttp://192.168.0.1:8080/" },
      { input: "https://a.example.com/1\nhttps://a.example.com/2\nhttps://b.test/", level: "host", withCounts: true },
    ],
    rel: ["domain-name-extractor", "registrable-domain-extractor", "url-list-group-by-domain"],
    refs: ["public-suffix", "rfc3986"],
    run: async (o: Opts, text: string) => {
      const level = o.choice("level", ["host", "registrable", "host-port"] as const, "registrable");
      const vals: string[] = [];
      let invalid = 0;
      for (const l of lines(text)) {
        const u = parseWeb(l, true);
        if (!u) {
          invalid += 1;
          continue;
        }
        if (level === "host") vals.push(u.hostname);
        else if (level === "host-port") vals.push(u.host);
        else {
          const h = await hostInfo(u.hostname, o.bool("privateDomains"));
          vals.push(h.isIp ? h.hostname : (h.domain ?? h.hostname));
        }
      }
      let res = o.bool("unique", true) || o.bool("withCounts") ? tally(vals) : vals.map((value) => ({ value, count: 1 }));
      if (!o.bool("withCounts") && o.bool("unique", true)) res = [...new Set(vals)].map((value) => ({ value, count: 1 }));
      return listOut(o.bool("withCounts") ? res.map((r) => `${r.value}\t${r.count}`) : res.map((r) => r.value), { invalid }, "domains.txt");
    },
  }),
  "bulk-url-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រ URL ជាបណ្តុំ",
    ov: [
      "Removes query parameters from every URL: the names you list (a trailing * matches a prefix), every parameter, or everything except the names you keep; other parameters keep their exact text.",
      "លុបប៉ារ៉ាម៉ែត្រ query ពី URL នីមួយៗ៖ ឈ្មោះដែលអ្នករាយ (* ចុងត្រូវនឹងបុព្វបទ) គ្រប់ប៉ារ៉ាម៉ែត្រ ឬអ្វីៗលើកលែងឈ្មោះដែលអ្នករក្សា ហើយប៉ារ៉ាម៉ែត្រផ្សេងរក្សាអត្ថបទពិតប្រាកដ។",
    ],
    use: [
      "Use it to strip session ids, sort or tracking parameters from a whole list.",
      "ប្រើដើម្បីលុប session id ប៉ារ៉ាម៉ែត្រតម្រៀប ឬតាមដានពីបញ្ជីទាំងមូល។",
    ],
    lim: LIST_LIMIT,
    opts: [
      se("mode", ["remove-listed", "remove-all", "keep-listed"], "remove-listed", [
        "remove-listed deletes the names below; remove-all deletes the whole query; keep-listed deletes everything except them.",
        "remove-listed លុបឈ្មោះខាងក្រោម។ remove-all លុប query ទាំងមូល។ keep-listed លុបអ្វីៗលើកលែងវា។",
      ]),
      tx("names", "", [
        "Parameter names, comma or line separated (* at the end matches a prefix).",
        "ឈ្មោះប៉ារ៉ាម៉ែត្រ បំបែកដោយក្បៀស ឬបន្ទាត់ (* ចុងត្រូវនឹងបុព្វបទ)។",
      ]),
      bo("removeFragment", false, ["Also remove #fragments.", "លុប #fragment ផងដែរ។"]),
    ],
    s: [
      { input: "https://example.com/p?id=1&sid=abc&utm_source=x\nhttps://example.com/q?sid=2", names: "sid,utm_*" },
      { input: "https://example.com/p?id=1&page=2&sort=asc#top", mode: "keep-listed", names: "id", removeFragment: true },
    ],
    rel: ["tracking-parameter-cleaner", "utm-parameter-remover", "bulk-url-cleaner"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const names = (o.str("names", "") ?? "")
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const hit = (n: string) =>
        names.some((p) =>
          p.endsWith("*") ? n.toLowerCase().startsWith(p.slice(0, -1).toLowerCase()) : n.toLowerCase() === p.toLowerCase(),
        );
      const mode = o.choice("mode", ["remove-listed", "remove-all", "keep-listed"] as const, "remove-listed");
      if (mode !== "remove-all" && !names.length) fail("bNeedNames");
      let removed = 0;
      const res = lines(text).map((l) => {
        const p = splitUrl(l);
        removed += removeWhere(p, (n) => (mode === "remove-all" ? true : mode === "remove-listed" ? hit(n) : !hit(n))).length;
        if (o.bool("removeFragment")) p.hash = "";
        return joinUrl(p);
      });
      return listOut(res, { removedParameters: removed }, "urls.txt");
    },
  }),
  "url-duplicate-finder": mk({
    kh: "កម្មវិធីរក URL ស្ទួន",
    ov: [
      "Lists the URLs that appear more than once in a list, how many times and on which lines, comparing exact text, normalized URLs or a loose match (www, scheme, slash, tracking, parameter order ignored).",
      "រាយ URL ដែលលេចច្រើនដងក្នុងបញ្ជី ចំនួនដង និងលើបន្ទាត់ណា ដោយប្រៀបធៀបអត្ថបទពិតប្រាកដ URL ធ្វើស្តង់ដារ ឬការផ្គូផ្គងរលុង (មិនអើពើ www scheme slash ការតាមដាន លំដាប់ប៉ារ៉ាម៉ែត្រ)។",
    ],
    use: ["Use it to audit a crawl list or sitemap export for repeats.", "ប្រើដើម្បីត្រួតពិនិត្យបញ្ជី crawl ឬការនាំចេញ sitemap រកការដដែល។"],
    lim: LIST_LIMIT,
    opts: [compareOpt],
    s: [
      { input: "https://example.com/a\nhttps://example.com/b\nhttps://example.com/a\nHTTPS://EXAMPLE.com/a" },
      { input: "http://www.example.com/p/\nhttps://example.com/p?utm_source=x", compare: "loose" },
    ],
    rel: ["url-duplicate-remover", "duplicate-url-detector", "url-list-statistics-analyzer"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const mode = cmp(o);
      const map = new Map<string, number[]>();
      lines(text).forEach((l, i) => map.set(keyOf(l, mode), [...(map.get(keyOf(l, mode)) ?? []), i + 1]));
      const dups = [...map.entries()].filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length);
      return {
        compare: mode,
        uniqueUrls: map.size,
        duplicatedUrls: dups.length,
        redundantLines: dups.reduce((s, [, v]) => s + v.length - 1, 0),
        duplicates: dups.slice(0, 2000).map(([url, ls]) => ({ url, times: ls.length, lines: ls.slice(0, 50) })),
      };
    },
  }),
  "url-duplicate-remover": mk({
    kh: "កម្មវិធីលុប URL ស្ទួន",
    ov: [
      "Removes repeated URLs from a list, keeping the first or last occurrence, with exact, normalized or loose comparison, and keeps the original order.",
      "លុប URL ដដែលពីបញ្ជី ដោយរក្សាការលេចឡើងដំបូង ឬចុងក្រោយ ជាមួយការប្រៀបធៀបពិតប្រាកដ ធ្វើស្តង់ដារ ឬរលុង ហើយរក្សាលំដាប់ដើម។",
    ],
    use: ["Use it to prepare a clean list before crawling, importing or sharing.", "ប្រើដើម្បីរៀបចំបញ្ជីស្អាតមុន crawl នាំចូល ឬចែករំលែក។"],
    lim: LIST_LIMIT,
    opts: [compareOpt, se("keep", ["first", "last"], "first", ["Which occurrence survives.", "ការលេចឡើងណារស់រានមានជីវិត។"])],
    s: [
      { input: "https://example.com/a\nhttps://example.com/b\nhttps://example.com/a" },
      { input: "http://example.com/a/\nhttps://www.example.com/a?utm_source=x\nhttps://other.test/", compare: "loose", keep: "last" },
    ],
    rel: ["url-duplicate-finder", "bulk-url-normalizer", "duplicate-url-detector"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const mode = cmp(o);
      const ls = lines(text);
      const last = o.choice("keep", ["first", "last"] as const, "first") === "last";
      const seen = new Map<string, number>();
      ls.forEach((l, i) => {
        const k = keyOf(l, mode);
        if (last || !seen.has(k)) seen.set(k, i);
      });
      const keep = new Set(seen.values());
      const res = ls.filter((_, i) => keep.has(i));
      return listOut(res, { removed: ls.length - res.length }, "unique-urls.txt");
    },
  }),
  "url-list-sorter": mk({
    kh: "កម្មវិធីតម្រៀបបញ្ជី URL",
    ov: [
      "Sorts a URL list alphabetically (case-insensitive, or natural so item2 comes before item10), by host, by length, by path depth or by number of parameters, ascending or descending.",
      "តម្រៀបបញ្ជី URL តាមអក្ខរក្រម (មិនប្រកាន់អក្សរធំតូច ឬធម្មជាតិ ដូច្នេះ item2 មុន item10) តាម host តាមប្រវែង តាមជម្រៅផ្លូវ ឬតាមចំនួនប៉ារ៉ាម៉ែត្រ ឡើង ឬចុះ។",
    ],
    use: [
      "Use it to group related URLs together or to put the longest and deepest ones first.",
      "ប្រើដើម្បីដាក់ URL ទាក់ទងគ្នាជាក្រុម ឬដាក់ URL វែង និងជ្រៅបំផុតមុន។",
    ],
    lim: LIST_LIMIT,
    opts: [
      se("by", ["alphabetical", "natural", "host", "length", "depth", "parameters"], "alphabetical", ["Sort key.", "សោតម្រៀប។"]),
      se("order", ["ascending", "descending"], "ascending", ["Sort direction.", "ទិសដៅតម្រៀប។"]),
      bo("unique", false, ["Also remove exact duplicates.", "លុបស្ទួនពិតប្រាកដផងដែរ។"]),
    ],
    s: [
      { input: "https://b.test/item10\nhttps://a.test/item2\nhttps://b.test/item1" },
      { input: "https://a.test/x/y/z\nhttps://a.test/x\nhttps://a.test/", by: "depth", order: "descending" },
    ],
    rel: ["url-list-filter", "url-duplicate-remover", "url-list-group-by-domain"],
    refs: REF,
    run: (o: Opts, text: string) => {
      let ls = lines(text);
      if (o.bool("unique")) ls = [...new Set(ls)];
      const by = o.choice("by", ["alphabetical", "natural", "host", "length", "depth", "parameters"] as const, "alphabetical");
      const info = (l: string) => {
        const u = parseWeb(l, false);
        return {
          host: u?.hostname ?? "",
          depth: u ? u.pathname.split("/").filter(Boolean).length : 0,
          params: u ? [...u.searchParams].length : 0,
        };
      };
      const coll = new Intl.Collator("en", { numeric: by === "natural", sensitivity: "base" });
      const keyed = ls.map((l) => ({ l, ...info(l) }));
      keyed.sort((a, b) => {
        const c =
          by === "host"
            ? coll.compare(a.host, b.host) || coll.compare(a.l, b.l)
            : by === "length"
              ? a.l.length - b.l.length
              : by === "depth"
                ? a.depth - b.depth
                : by === "parameters"
                  ? a.params - b.params
                  : coll.compare(a.l, b.l);
        return c || (a.l < b.l ? -1 : a.l > b.l ? 1 : 0);
      });
      if (o.choice("order", ["ascending", "descending"] as const, "ascending") === "descending") keyed.reverse();
      return listOut(
        keyed.map((k) => k.l),
        { sortedBy: by },
        "sorted-urls.txt",
      );
    },
  }),
  "url-list-filter": mk({
    kh: "កម្មវិធីត្រងបញ្ជី URL",
    ov: [
      "Keeps or removes URLs by text, prefix, suffix, wildcard pattern (* and ?), host, scheme, file extension, presence of a query, minimum path depth or a bounded regular expression, with an invert switch.",
      "រក្សា ឬលុប URL តាមអត្ថបទ បុព្វបទ បច្ច័យ លំនាំ wildcard (* និង ?) host scheme ផ្នែកបន្ថែមឯកសារ វត្តមាន query ជម្រៅផ្លូវអប្បបរមា ឬ regular expression មានដែនកំណត់ ជាមួយប៊ូតុងបញ្ច្រាស។",
    ],
    use: ["Use it to carve a list down to one section, file type or host.", "ប្រើដើម្បីកាត់បញ្ជីទៅជាផ្នែក ប្រភេទឯកសារ ឬ host មួយ។"],
    lim: [
      "Regular expressions are checked first: patterns with nested quantifiers, backreferences or lookarounds, or longer than 200 characters, are refused to prevent catastrophic backtracking, and every line is limited to 4,096 characters. Matching is on the text as written.",
      "regular expression ត្រូវបានពិនិត្យមុន៖ លំនាំដែលមាន quantifier ដាក់ក្នុងគ្នា backreference ឬ lookaround ឬវែងជាង ២០០ តួអក្សរ ត្រូវបានបដិសេធ ដើម្បីការពារ catastrophic backtracking ហើយបន្ទាត់នីមួយៗកំណត់ត្រឹម ៤,០៩៦ តួអក្សរ។ ការផ្គូផ្គងលើអត្ថបទដូចសរសេរ។",
    ],
    opts: [
      se(
        "mode",
        ["contains", "starts-with", "ends-with", "wildcard", "regex", "host", "scheme", "extension", "has-query", "min-depth"],
        "contains",
        ["What the pattern is matched against.", "អ្វីដែលលំនាំត្រូវផ្គូផ្គង។"],
      ),
      tx("pattern", "", [
        "Text, pattern, host, scheme, extension or number depending on the mode.",
        "អត្ថបទ លំនាំ host scheme ផ្នែកបន្ថែម ឬលេខ អាស្រ័យលើរបៀប។",
      ]),
      bo("invert", false, ["Keep the lines that do NOT match.", "រក្សាបន្ទាត់ដែល មិន ត្រូវ។"]),
      bo("caseSensitive", false, ["Match upper and lower case differently.", "ផ្គូផ្គងអក្សរធំ និងតូចខុសគ្នា។"]),
    ],
    s: [
      { input: "https://a.test/blog/1\nhttps://a.test/shop/2\nhttps://b.test/blog/3", mode: "contains", pattern: "/blog/" },
      { input: "https://a.test/x.pdf\nhttps://a.test/y.html\nhttps://b.test/z.pdf", mode: "extension", pattern: "pdf", invert: true },
    ],
    rel: ["url-list-sorter", "url-list-splitter", "sitemap-url-filter"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const mode = o.choice(
        "mode",
        ["contains", "starts-with", "ends-with", "wildcard", "regex", "host", "scheme", "extension", "has-query", "min-depth"] as const,
        "contains",
      );
      const cs = o.bool("caseSensitive");
      const raw = o.str("pattern", "") ?? "";
      if (!raw && mode !== "has-query") fail("bNeedPattern");
      const pat = cs ? raw : raw.toLowerCase();
      const re =
        mode === "regex"
          ? safeRegex(raw, cs ? "" : "i")
          : mode === "wildcard"
            ? new RegExp(
                `^${raw
                  .split("*")
                  .map((p) =>
                    p
                      .split("?")
                      .map((q) => q.replace(/[.+^${}()|[\]\\]/g, "\\$&"))
                      .join("."),
                  )
                  .join(".*")}$`,
                cs ? "" : "i",
              )
            : null;
      const test = (l: string): boolean => {
        const t = cs ? l : l.toLowerCase();
        const u = parseWeb(l, false);
        switch (mode) {
          case "contains":
            return t.includes(pat);
          case "starts-with":
            return t.startsWith(pat);
          case "ends-with":
            return t.endsWith(pat);
          case "wildcard":
          case "regex":
            return re!.test(l.length > LIMITS.maxLine ? l.slice(0, LIMITS.maxLine) : l);
          case "host":
            return !!u && (u.hostname === pat || u.hostname.endsWith(`.${pat}`));
          case "scheme":
            return !!u && u.protocol === `${pat.replace(/:$/, "")}:`;
          case "extension":
            return !!u && u.pathname.toLowerCase().endsWith(`.${pat.replace(/^\./, "").toLowerCase()}`);
          case "has-query":
            return !!u && u.search.length > 1;
          default:
            return !!u && u.pathname.split("/").filter(Boolean).length >= Number(pat);
        }
      };
      const inv = o.bool("invert");
      const ls = lines(text);
      const res = ls.filter((l) => test(l) !== inv);
      return listOut(res, { kept: res.length, removed: ls.length - res.length }, "filtered-urls.txt");
    },
  }),
  "url-list-merger": mk({
    kh: "កម្មវិធីបញ្ចូលបញ្ជី URL",
    ov: [
      "Merges several URL lists (separate them with a line containing only ---, or paste the second list in the other box) into one, optionally removing duplicates and sorting.",
      "បញ្ចូលបញ្ជី URL ច្រើនជាមួយគ្នា (បំបែកដោយបន្ទាត់ដែលមានតែ --- ឬបិទភ្ជាប់បញ្ជីទីពីរក្នុងប្រអប់ផ្សេង) ទៅជាបញ្ជីតែមួយ ដោយជ្រើសលុបស្ទួន និងតម្រៀប។",
    ],
    use: ["Use it to combine crawl exports, sitemaps and analytics lists.", "ប្រើដើម្បីបូកបញ្ចូលការនាំចេញ crawl sitemap និងបញ្ជី analytics។"],
    lim: LIST_LIMIT,
    opts: [
      ta("other", ["More URLs to merge (also one per line).", "URL បន្ថែមត្រូវបញ្ចូល (មួយក្នុងមួយបន្ទាត់ដែរ)។"]),
      compareOpt,
      bo("unique", true, ["Remove duplicates (using the comparison mode).", "លុបស្ទួន (ប្រើរបៀបប្រៀបធៀប)។"]),
      bo("sort", false, ["Sort the merged list.", "តម្រៀបបញ្ជីដែលបានបញ្ចូល។"]),
    ],
    s: [
      { input: "https://a.test/1\nhttps://a.test/2\n---\nhttps://a.test/2\nhttps://b.test/", other: "https://c.test/" },
      { input: "https://x.test/b", other: "https://x.test/a\nhttps://X.test/b", sort: true },
    ],
    rel: ["url-list-splitter", "url-duplicate-remover", "url-list-comparison"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const all = [
        ...lines(text.replace(/^\s*---+\s*$/gm, "\n")),
        ...(o.str("other", "") ?? "")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => s && !/^-{3,}$/.test(s)),
      ];
      let res = all;
      if (o.bool("unique", true)) {
        const seen = new Set<string>();
        res = all.filter((l) => (seen.has(keyOf(l, cmp(o))) ? false : (seen.add(keyOf(l, cmp(o))), true)));
      }
      if (o.bool("sort")) res = [...res].sort();
      return listOut(res, { inputLines: all.length, duplicatesRemoved: all.length - res.length }, "merged-urls.txt");
    },
  }),
  "url-list-splitter": mk({
    kh: "កម្មវិធីបំបែកបញ្ជី URL",
    ov: [
      "Splits a list into parts of N lines each, or by domain, scheme or first path folder, and writes each part under a '# part' header with its size, so it can be pasted into separate files.",
      "បំបែកបញ្ជីទៅជាផ្នែកមាន N បន្ទាត់ម្នាក់ៗ ឬតាមដូមេន scheme ឬថតផ្លូវទីមួយ ហើយសរសេរផ្នែកនីមួយៗក្រោមក្បាល '# part' ជាមួយទំហំរបស់វា ដើម្បីបិទភ្ជាប់ក្នុងឯកសារដោយឡែក។",
    ],
    use: [
      "Use it to batch URLs for tools or APIs that accept a limited number at a time.",
      "ប្រើដើម្បីចែក URL ជាបំណែកសម្រាប់ឧបករណ៍ ឬ API ដែលទទួលចំនួនកំណត់ម្តងៗ។",
    ],
    lim: LIST_LIMIT,
    opts: [
      se("by", ["size", "domain", "scheme", "folder"], "size", ["Split rule.", "ច្បាប់បំបែក។"]),
      nu("size", 100, 1, 100000, ["Lines per part when splitting by size.", "បន្ទាត់ក្នុងមួយផ្នែកពេលបំបែកតាមទំហំ។"]),
    ],
    s: [
      { input: "https://a.test/1\nhttps://a.test/2\nhttps://a.test/3\nhttps://a.test/4\nhttps://a.test/5", size: 2 },
      { input: "https://a.test/x\nhttps://b.test/y\nhttp://a.test/z", by: "domain" },
    ],
    rel: ["url-list-merger", "url-list-group-by-domain", "url-list-filter"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const ls = lines(text);
      const by = o.choice("by", ["size", "domain", "scheme", "folder"] as const, "size");
      const parts = new Map<string, string[]>();
      const n = o.int("size", 100, 1, 100000);
      ls.forEach((l, i) => {
        const u = parseWeb(l, false);
        const k =
          by === "size"
            ? `part ${Math.floor(i / n) + 1}`
            : by === "domain"
              ? (u?.hostname ?? "(invalid)")
              : by === "scheme"
                ? (u?.protocol.replace(":", "") ?? "(invalid)")
                : u
                  ? `/${u.pathname.split("/").filter(Boolean)[0] ?? ""}`
                  : "(invalid)";
        parts.set(k, [...(parts.get(k) ?? []), l]);
      });
      return out([...parts.entries()].map(([k, v]) => `# ${k} (${v.length})\n${v.join("\n")}`).join("\n\n"), "split-urls.txt", {
        parts: parts.size,
        lines: ls.length,
      });
    },
  }),
  "url-list-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបបញ្ជី URL",
    ov: [
      "Compares two URL lists (the box and the second list) and shows the URLs only in the first, only in the second and in both, with exact, normalized or loose comparison and the overlap percentage.",
      "ប្រៀបធៀបបញ្ជី URL ពីរ (ប្រអប់ និងបញ្ជីទីពីរ) ហើយបង្ហាញ URL តែក្នុងទីមួយ តែក្នុងទីពីរ និងក្នុងទាំងពីរ ជាមួយការប្រៀបធៀបពិតប្រាកដ ធ្វើស្តង់ដារ ឬរលុង និងភាគរយត្រួតគ្នា។",
    ],
    use: [
      "Use it to diff a crawl against a sitemap, or old and new URL inventories.",
      "ប្រើដើម្បីប្រៀបធៀប crawl ជាមួយ sitemap ឬបញ្ជីសារពើភ័ណ្ឌ URL ចាស់ និងថ្មី។",
    ],
    lim: LIST_LIMIT,
    opts: [ta("other", ["The second list, one URL per line.", "បញ្ជីទីពីរ URL មួយក្នុងមួយបន្ទាត់។"]), compareOpt],
    s: [
      { input: "https://a.test/1\nhttps://a.test/2\nhttps://a.test/3", other: "https://a.test/2\nhttps://a.test/4" },
      { input: "http://www.a.test/x/", other: "https://a.test/x", compare: "loose" },
    ],
    rel: ["sitemap-url-comparison", "url-list-merger", "url-duplicate-finder"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const m = cmp(o);
      const a = lines(text);
      const b = (o.str("other", "") ?? "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!b.length) fail("bEmptyInput");
      const ka = new Map(a.map((l) => [keyOf(l, m), l]));
      const kb = new Map(b.map((l) => [keyOf(l, m), l]));
      const onlyA = [...ka].filter(([k]) => !kb.has(k)).map(([, v]) => v);
      const onlyB = [...kb].filter(([k]) => !ka.has(k)).map(([, v]) => v);
      const both = [...ka].filter(([k]) => kb.has(k)).map(([, v]) => v);
      const union = ka.size + kb.size - both.length;
      return {
        compare: m,
        first: ka.size,
        second: kb.size,
        inBoth: both.length,
        overlapPercent: union ? Math.round((both.length / union) * 1000) / 10 : 100,
        onlyInFirst: cap(onlyA, 20000),
        onlyInSecond: cap(onlyB, 20000),
        common: cap(both, 20000),
      };
    },
  }),
  "url-list-randomizer": mk({
    kh: "កម្មវិធីលាយបញ្ជី URL",
    ov: [
      "Shuffles a URL list with a Fisher-Yates shuffle and can take a random sample of N lines. A seed makes the order repeatable; without it the browser's secure random generator is used.",
      "លាយបញ្ជី URL ដោយ Fisher-Yates shuffle ហើយអាចយកគំរូចៃដន្យ N បន្ទាត់។ គ្រាប់ពូជធ្វើឱ្យលំដាប់អាចធ្វើឡើងវិញ បើគ្មានវា ប្រើម៉ាស៊ីនបង្កើតចៃដន្យសុវត្ថិភាពរបស់កម្មវិធីរុករក។",
    ],
    use: ["Use it to sample URLs for spot checks, load tests or A/B lists.", "ប្រើដើម្បីយកគំរូ URL សម្រាប់ការត្រួតពិនិត្យ ការធ្វើតេស្តបន្ទុក ឬបញ្ជី A/B។"],
    lim: [
      "Not for security: a seeded shuffle uses a small deterministic generator (mulberry32), which is repeatable by design and predictable. Leave the seed empty for an unseeded shuffle with crypto.getRandomValues.",
      "មិនមែនសម្រាប់សុវត្ថិភាពទេ៖ ការលាយមានគ្រាប់ពូជប្រើម៉ាស៊ីនបង្កើតកំណត់តូច (mulberry32) ដែលអាចធ្វើឡើងវិញដោយរចនា និងទស្សន៍ទាយបាន។ ទុកគ្រាប់ពូជទទេសម្រាប់ការលាយគ្មានគ្រាប់ពូជជាមួយ crypto.getRandomValues។",
    ],
    opts: [
      tx("seed", "", ["Optional seed (any text) for a repeatable order.", "គ្រាប់ពូជជាជម្រើស (អត្ថបទណាមួយ) សម្រាប់លំដាប់ដដែល។"]),
      nu("sample", 0, 0, 100000, ["Return only this many lines (0 returns all).", "ត្រឡប់តែចំនួនបន្ទាត់នេះ (0 ត្រឡប់ទាំងអស់)។"]),
    ],
    s: [
      { input: "https://a.test/1\nhttps://a.test/2\nhttps://a.test/3\nhttps://a.test/4", seed: "demo" },
      { input: "https://a.test/1\nhttps://a.test/2\nhttps://a.test/3\nhttps://a.test/4", seed: "x", sample: 2 },
    ],
    rel: ["url-list-sorter", "url-list-splitter", "url-list-filter"],
    refs: REF,
    run: (o: Opts, text: string) => {
      const ls = lines(text);
      const seed = o.str("seed", "") ?? "";
      let rnd: () => number;
      if (seed) {
        let h = 1779033703 ^ seed.length;
        for (let i = 0; i < seed.length; i += 1) {
          h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
          h = (h << 13) | (h >>> 19);
        }
        let a = h >>> 0;
        rnd = () => {
          a = (a + 0x6d2b79f5) >>> 0;
          let t = a;
          t = Math.imul(t ^ (t >>> 15), t | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      } else {
        const buf = new Uint32Array(1);
        rnd = () => (globalThis.crypto.getRandomValues(buf), buf[0] / 4294967296);
      }
      const arr = [...ls];
      for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rnd() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      const k = o.int("sample", 0, 0, 100000);
      return listOut(k > 0 ? arr.slice(0, k) : arr, { seeded: seed !== "", of: ls.length }, "shuffled-urls.txt");
    },
  }),
};

Object.assign(bulkTools, bulkExportTools);
