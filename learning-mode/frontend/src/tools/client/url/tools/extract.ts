/* URL Tools: URL extraction from text, HTML, JSON, XML, YAML, CSV, Markdown, CSS, JavaScript, log files, sitemaps and uploaded files.
 * Input is always treated as data: it is parsed as text (HTML and XML through an inert DOMParser document), never executed, rendered or fetched. */
import type { Opts } from "../../shared/opts";
import { bo, fail, mk, se, tx, tally, type Pair, type Sample, type UrlOption } from "../core/b-kit";
import {
  fromCss,
  fromCsv,
  fromHtml,
  fromJavascript,
  fromJson,
  fromLog,
  fromMarkdown,
  fromSitemap,
  fromXml,
  fromYaml,
  newCtx,
  scanText,
  sniff,
  type Found,
} from "../core/b-extract";
import { resolve } from "../core/b-html";
import { out, type UrlTool } from "../core/spec";
import { bulkTools } from "./extract-bulk";

const LIMIT_COMMON_EN =
  "Input is read as text only and is never executed, rendered or fetched. Matching is pattern based: a URL split across lines, built from variables or hidden in an encoded blob is not found, and a text that only looks like a URL can be reported. Work stops at 100,000 results and 5,000,000 input characters.";
const LIMIT_COMMON_KH =
  "ទិន្នន័យចូលត្រូវបានអានជាអត្ថបទតែប៉ុណ្ណោះ ហើយមិនដែលត្រូវបានដំណើរការ បង្ហាញ ឬទាញយកទេ។ ការផ្គូផ្គងផ្អែកលើលំនាំ៖ URL ដែលបំបែកជាច្រើនបន្ទាត់ បង្កើតពីអថេរ ឬលាក់ក្នុងទិន្នន័យអ៊ិនកូដមិនត្រូវបានរកឃើញ ហើយអត្ថបទដែលគ្រាន់តែមើលទៅដូច URL អាចត្រូវបានរាយការណ៍។ ការងារឈប់នៅ ១០០,០០០ លទ្ធផល និង ៥,០០០,០០០ តួអក្សរ។";
const lim = (en: string, kh: string): Pair => [`${en} ${LIMIT_COMMON_EN}`, `${kh} ${LIMIT_COMMON_KH}`];

const commonOpts: UrlOption[] = [
  tx("baseUrl", "", ["Optional base URL: relative links are resolved against it.", "URL មូលដ្ឋានជាជម្រើស៖ តំណធៀបត្រូវដោះស្រាយតាមវា។"]),
  bo("includeRelative", false, [
    "Also report relative links and paths (needs a base URL to become absolute).",
    "រាយការណ៍តំណធៀប និងផ្លូវផងដែរ (ត្រូវការ URL មូលដ្ឋានដើម្បីក្លាយជាពេញ)។",
  ]),
  bo("includeBare", false, [
    "Also find bare www. addresses and //protocol-relative URLs in text.",
    "រកអាសយដ្ឋាន www. ទទេ និង URL //protocol-relative ក្នុងអត្ថបទផងដែរ។",
  ]),
  tx("schemes", "http,https", ["Schemes to keep, comma separated, or * for all.", "scheme ត្រូវរក្សា បំបែកដោយក្បៀស ឬ * សម្រាប់ទាំងអស់។"]),
  bo("unique", true, ["List each URL once.", "រាយ URL នីមួយៗម្តង។"]),
  se("sort", ["none", "alphabetical"], "none", ["Sort order of the result.", "លំដាប់តម្រៀបនៃលទ្ធផល។"]),
  se("format", ["list", "csv", "json"], "list", [
    "Output format; csv and json include where each URL was found.",
    "ទម្រង់លទ្ធផល៖ csv និង json រួមទាំងកន្លែងដែលរកឃើញ URL នីមួយៗ។",
  ]),
];

function finish(found: Found[], o: Opts, ctxDropped: number, extra: Record<string, unknown> = {}) {
  const base = (o.str("baseUrl", "") ?? "").trim() || null;
  const schemes = (o.str("schemes", "http,https") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const allSchemes = schemes.includes("*");
  let rows = found.map((f) => {
    const abs = resolve(f.url, base);
    return { ...f, url: abs ?? f.url, relative: !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(f.url) };
  });
  const relativeUnresolved = rows.filter((r) => r.relative && !base).length;
  rows = rows.filter((r) => {
    if (r.relative && !base) return o.bool("includeRelative");
    const m = /^([a-z][a-z0-9+.-]*):/i.exec(r.url);
    return allSchemes || (m ? schemes.includes(m[1].toLowerCase()) : true);
  });
  const total = rows.length;
  if (o.bool("unique", true)) {
    const seen = new Set<string>();
    rows = rows.filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)));
  }
  if (o.choice("sort", ["none", "alphabetical"] as const, "none") === "alphabetical")
    rows = [...rows].sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
  const fmt = o.choice("format", ["list", "csv", "json"] as const, "list");
  const meta = {
    found: total,
    listed: rows.length,
    duplicatesRemoved: total - rows.length,
    droppedByCap: ctxDropped,
    relativeWithoutBase: relativeUnresolved,
    ...extra,
  };
  if (fmt === "json")
    return out(
      JSON.stringify(
        rows.map((r) => ({ url: r.url, where: r.where, line: r.line ?? null })),
        null,
        2,
      ),
      "extracted-urls.json",
      meta,
      "application/json",
    );
  if (fmt === "csv") {
    const q = (s: string) => (/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""');
    return out(
      ["url,where,line", ...rows.map((r) => `"${q(r.url)}","${q(r.where)}",${r.line ?? ""}`)].join("\n"),
      "extracted-urls.csv",
      meta,
      "text/csv",
    );
  }
  return out(rows.map((r) => r.url).join("\n"), "extracted-urls.txt", meta);
}

const ctxOf = (o: Opts) =>
  newCtx({
    includeRelative: o.bool("includeRelative"),
    includeBare: o.bool("includeBare"),
    includeComments: o.bool("includeComments", true),
    includeData: o.bool("includeData"),
  });
const commentsOpt = bo("includeComments", true, ["Also read comments.", "អានមតិយោបល់ផងដែរ។"]);

interface Def {
  kh: string;
  ov: Pair;
  use: Pair;
  lim: Pair;
  opts?: UrlOption[];
  s: [Sample, Sample];
  rel: string[];
  refs: string[];
  run: (o: Opts, text: string) => ReturnType<typeof finish>;
}

const def = (d: Def): UrlTool =>
  mk({
    kh: d.kh,
    ov: d.ov,
    use: d.use,
    lim: d.lim,
    opts: [...commonOpts, ...(d.opts ?? [])],
    s: d.s,
    rel: d.rel,
    refs: d.refs,
    run: d.run,
  });

const RELATED = ["url-extractor-from-text", "bulk-url-parser", "url-duplicate-remover"];
const rel = (slug: string, ...more: string[]): string[] => [...RELATED.filter((r) => r !== slug).slice(0, 2), ...more];

export const extractTools: Record<string, UrlTool> = {
  "url-extractor-from-text": def({
    kh: "កម្មវិធីស្រង់ URL ពីអត្ថបទ",
    ov: [
      "Finds http, https, ftp and ws URLs in any text (emails, logs, documents), trims trailing punctuation and closing brackets that belong to the sentence, and lists each once with its line number.",
      "រក URL http https ftp និង ws ក្នុងអត្ថបទណាមួយ (អ៊ីមែល កំណត់ហេតុ ឯកសារ) កាត់វណ្ណយុត្តិចុង និងដង្កៀបបិទដែលជាកម្មសិទ្ធិរបស់ប្រយោគ ហើយរាយនីមួយៗម្តងជាមួយលេខបន្ទាត់។",
    ],
    use: [
      "Use it to pull every link out of a pasted document, chat export or log excerpt.",
      "ប្រើដើម្បីទាញតំណទាំងអស់ពីឯកសារដែលបានបិទភ្ជាប់ ការនាំចេញការជជែក ឬសង្ខេបកំណត់ហេតុ។",
    ],
    lim: lim(
      "Trailing punctuation is trimmed by rule, so a URL that really ends with a period or bracket loses it.",
      "វណ្ណយុត្តិចុងត្រូវបានកាត់តាមក្បួន ដូច្នេះ URL ដែលពិតជាបញ្ចប់ដោយចំណុច ឬដង្កៀបនឹងបាត់វា។",
    ),
    s: [
      { input: "See https://example.com/docs, or (https://example.org/a_(b)).\nAlso www.example.net/x." },
      { input: "Visit www.example.net/x and //cdn.test/a.js plus ftp://files.test/pub.", includeBare: true, format: "csv", schemes: "*" },
    ],
    rel: rel("url-extractor-from-text", "url-extractor-from-html"),
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(scanText(text, ctx, "text", 0), o, ctx.dropped);
    },
  }),
  "url-extractor-from-html": def({
    kh: "កម្មវិធីស្រង់ URL ពី HTML",
    ov: [
      "Parses pasted HTML in an inert document (scripts do not run, nothing loads) and collects URLs from a, link, img, script, iframe, source, video, form, object, area and meta refresh, plus srcset candidates, visible text and comments.",
      "ញែក HTML ដែលបានបិទភ្ជាប់ក្នុងឯកសារស្ងៀម (ស្គ្រីបមិនដំណើរការ គ្មានអ្វីផ្ទុក) ហើយប្រមូល URL ពី a link img script iframe source video form object area និង meta refresh បូកនឹងបេក្ខភាព srcset អត្ថបទមើលឃើញ និងមតិយោបល់។",
    ],
    use: [
      "Use it to list every resource a page references, for audits and migrations.",
      "ប្រើដើម្បីរាយធនធានទាំងអស់ដែលទំព័រយោង សម្រាប់សវនកម្ម និងការផ្លាស់ប្តូរ។",
    ],
    lim: lim(
      "It reads the markup you paste: links created by JavaScript after the page loads are not in the source, and CSS background images in external stylesheets are not followed.",
      "វាអាន markup ដែលអ្នកបិទភ្ជាប់៖ តំណដែលបង្កើតដោយ JavaScript បន្ទាប់ពីទំព័រផ្ទុកមិនមានក្នុងប្រភពទេ ហើយរូបភាពផ្ទៃខាងក្រោយ CSS ក្នុង stylesheet ខាងក្រៅមិនត្រូវបានតាមទេ។",
    ),
    opts: [commentsOpt],
    s: [
      {
        input: '<a href="https://example.com/a">A</a><img src="/logo.png"><script src="https://cdn.test/app.js"></script>',
        baseUrl: "https://example.com/",
        includeRelative: true,
      },
      {
        input:
          '<!-- old: https://old.test/x --><img srcset="a.jpg 1x, https://cdn.test/b.jpg 2x"><meta http-equiv="refresh" content="0; url=https://example.org/new">',
        schemes: "*",
      },
    ],
    rel: rel("url-extractor-from-html", "internal-link-extractor", "external-link-extractor"),
    refs: ["whatwg-url", "mdn-url", "rfc3986"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromHtml(text, ctx, (o.str("baseUrl", "") ?? "").trim() || null), o, ctx.dropped);
    },
  }),
  "url-extractor-from-json": def({
    kh: "កម្មវិធីស្រង់ URL ពី JSON",
    ov: [
      "Walks any JSON document (objects, arrays, nested to 100 levels) and lists URLs found in string values with the JSON path where each sits. Invalid JSON falls back to plain text scanning and says so.",
      "ដើរតាមឯកសារ JSON ណាមួយ (object array ដាក់ក្នុងគ្នារហូត ១០០ កម្រិត) ហើយរាយ URL ដែលរកឃើញក្នុងតម្លៃ string ជាមួយផ្លូវ JSON របស់វា។ JSON មិនត្រឹមត្រូវត្រឡប់ទៅស្កេនអត្ថបទធម្មតា ហើយប្រាប់។",
    ],
    use: [
      "Use it on API responses, config files, package manifests and exported data.",
      "ប្រើលើចម្លើយ API ឯកសារ config manifest កញ្ចប់ និងទិន្នន័យដែលបាននាំចេញ។",
    ],
    lim: lim(
      "Object keys are not scanned, only values. Numbers or arrays that join into a URL elsewhere are not combined.",
      "ឈ្មោះគន្លឹះ object មិនត្រូវបានស្កេនទេ មានតែតម្លៃ។ លេខ ឬ array ដែលភ្ជាប់ទៅជា URL កន្លែងផ្សេងមិនត្រូវបានបូកបញ្ចូលទេ។",
    ),
    s: [
      {
        input:
          '{"homepage":"https://example.com","links":[{"href":"https://a.test/x"},{"href":"https://b.test/y"}],"note":"see https://c.test/z for more"}',
      },
      { input: '{"icons":["/a.png","https://cdn.test/b.png"]}', baseUrl: "https://example.com/", includeRelative: true, format: "json" },
    ],
    rel: rel("url-extractor-from-json", "url-extractor-from-yaml"),
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      const r = fromJson(text, ctx);
      return finish(r.found, o, ctx.dropped, { parsedAs: r.parsed ? "json" : "text (invalid JSON)" });
    },
  }),
  "url-extractor-from-xml": def({
    kh: "កម្មវិធីស្រង់ URL ពី XML",
    ov: [
      "Parses XML with the browser's inert parser (no entity or DTD loading) and extracts URLs from attributes and text, skipping xmlns namespace declarations unless asked. Not well-formed XML falls back to text scanning.",
      "ញែក XML ដោយកម្មវិធីញែកស្ងៀមរបស់កម្មវិធីរុករក (មិនផ្ទុក entity ឬ DTD) ហើយស្រង់ URL ពី attribute និងអត្ថបទ រំលងការប្រកាស xmlns លុះត្រាតែស្នើ។ XML មិនត្រឹមត្រូវត្រឡប់ទៅស្កេនអត្ថបទ។",
    ],
    use: [
      "Use it on RSS and Atom feeds, SVG, XML configs and SOAP or API responses.",
      "ប្រើលើ RSS និង Atom feed, SVG, config XML និងចម្លើយ SOAP ឬ API។",
    ],
    lim: lim(
      "The DOMParser never fetches external entities or DTDs, so URLs that only exist inside external entities are not seen. Namespace URIs are not links and are skipped by default.",
      "DOMParser មិនដែលទាញយក entity ឬ DTD ខាងក្រៅ ដូច្នេះ URL ដែលមានតែក្នុង entity ខាងក្រៅមិនត្រូវបានឃើញទេ។ URI namespace មិនមែនតំណទេ ហើយត្រូវបានរំលងតាមលំនាំដើម។",
    ),
    opts: [bo("includeNamespaces", false, ["Also report xmlns namespace URIs.", "រាយការណ៍ URI namespace xmlns ផងដែរ។"]), commentsOpt],
    s: [
      {
        input:
          '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><link href="https://example.com/p1"/><id>https://example.com/p1</id></entry></feed>',
      },
      {
        input:
          '<rss version="2.0"><channel><link>https://example.com/</link><item><guid>https://example.com/a</guid></item></channel></rss>',
        includeNamespaces: true,
      },
    ],
    rel: rel("url-extractor-from-xml", "url-extractor-from-sitemap"),
    refs: ["whatwg-url", "rfc3986", "mdn-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromXml(text, ctx, o.bool("includeNamespaces")), o, ctx.dropped);
    },
  }),
  "url-extractor-from-yaml": def({
    kh: "កម្មវិធីស្រង់ URL ពី YAML",
    ov: [
      "Scans YAML (and similar config files) line by line as text, finds URLs in quoted and plain values, and can skip comment lines and trailing comments.",
      "ស្កេន YAML (និងឯកសារ config ស្រដៀងគ្នា) ម្តងមួយបន្ទាត់ជាអត្ថបទ រក URL ក្នុងតម្លៃមានសញ្ញាសម្រង់ និងធម្មតា ហើយអាចរំលងបន្ទាត់មតិយោបល់ និងមតិយោបល់ចុង។",
    ],
    use: [
      "Use it on Kubernetes manifests, CI pipelines, docker-compose, OpenAPI and app configs.",
      "ប្រើលើ manifest Kubernetes pipeline CI docker-compose OpenAPI និង config កម្មវិធី។",
    ],
    lim: lim(
      "YAML is not parsed into a structure (so anchors, aliases and multi-line folded values are read as plain text lines): a URL folded over several lines is missed.",
      "YAML មិនត្រូវបានញែកជារចនាសម្ព័ន្ធទេ (anchor alias និងតម្លៃបត់ច្រើនបន្ទាត់អានជាបន្ទាត់អត្ថបទ)៖ URL ដែលបត់លើច្រើនបន្ទាត់ត្រូវខកខាន។",
    ),
    opts: [commentsOpt],
    s: [
      {
        input:
          "image: nginx\nhomepage: https://example.com/app  # main site\n# docs: https://old.test/docs\nurl: 'https://api.example.com/v1'",
        includeComments: false,
      },
      { input: "servers:\n  - url: https://a.test\n  - url: https://b.test # staging", format: "json" },
    ],
    rel: rel("url-extractor-from-yaml", "url-extractor-from-json"),
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromYaml(text, ctx), o, ctx.dropped);
    },
  }),
  "url-extractor-from-csv": def({
    kh: "កម្មវិធីស្រង់ URL ពី CSV",
    ov: [
      "Reads CSV or TSV with quoted fields (RFC 4180), scans every cell or one chosen column and reports the row, column and header of each URL found.",
      "អាន CSV ឬ TSV ជាមួយវាលដែលមានសញ្ញាសម្រង់ (RFC 4180) ស្កេនគ្រប់ក្រឡា ឬជួរឈរដែលបានជ្រើសមួយ ហើយរាយការណ៍ជួរដេក ជួរឈរ និងក្បាលនៃ URL នីមួយៗដែលរកឃើញ។",
    ],
    use: ["Use it on exports from spreadsheets, CRMs, crawlers and analytics.", "ប្រើលើការនាំចេញពីសៀវភៅបញ្ជី CRM crawler និង analytics។"],
    lim: lim(
      "The delimiter is detected from the first lines unless you set it; a cell is scanned as text, so several URLs in one cell are all listed. Cells starting with = + - @ are prefixed with ' in CSV output.",
      "សញ្ញាបំបែកត្រូវបានរកឃើញពីបន្ទាត់ដំបូង លុះត្រាតែអ្នកកំណត់ ក្រឡាត្រូវបានស្កេនជាអត្ថបទ ដូច្នេះ URL ច្រើនក្នុងក្រឡាមួយត្រូវបានរាយទាំងអស់។ ក្រឡាចាប់ផ្តើមដោយ = + - @ ត្រូវបានដាក់ ' នៅមុខក្នុងលទ្ធផល CSV។",
    ),
    opts: [
      se("delimiter", ["auto", ",", ";", "tab", "|"], "auto", ["Field delimiter.", "សញ្ញាបំបែកវាល។"]),
      tx("column", "", [
        "Only scan this column: a header name or a 1-based number (empty scans all).",
        "ស្កេនតែជួរឈរនេះ៖ ឈ្មោះក្បាល ឬលេខចាប់ពី ១ (ទទេស្កេនទាំងអស់)។",
      ]),
    ],
    s: [
      { input: 'name,site,notes\nAcme,https://acme.test,"see https://acme.test/about, thanks"\nBeta,https://beta.test,' },
      { input: "id;link\n1;https://a.test/x\n2;https://b.test/y", column: "link", format: "csv" },
    ],
    rel: rel("url-extractor-from-csv", "url-list-to-csv"),
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromCsv(text, ctx, o.str("delimiter", "auto") ?? "auto", o.str("column", "") ?? ""), o, ctx.dropped);
    },
  }),
  "url-extractor-from-markdown": def({
    kh: "កម្មវិធីស្រង់ URL ពី Markdown",
    ov: [
      "Extracts inline links and images, reference definitions, <autolinks> and bare URLs from Markdown, optionally skipping fenced code blocks, and labels each by type.",
      "ស្រង់តំណក្នុងបន្ទាត់ និងរូបភាព និយមន័យយោង <autolink> និង URL ទទេពី Markdown ដោយជ្រើសរំលងប្លុកកូដ ហើយដាក់ស្លាកប្រភេទនីមួយៗ។",
    ],
    use: ["Use it to audit README files, docs and blog posts for links.", "ប្រើដើម្បីត្រួតពិនិត្យឯកសារ README docs និងប្រកាសប្លុកអំពីតំណ។"],
    lim: lim(
      "It follows CommonMark link forms with patterns, not a full Markdown parser: links inside HTML blocks are found only as bare URLs, and nested brackets in link text can confuse it.",
      "វាអនុវត្តតាមទម្រង់តំណ CommonMark ដោយលំនាំ មិនមែនកម្មវិធីញែក Markdown ពេញលេញទេ៖ តំណក្នុងប្លុក HTML ត្រូវបានរកឃើញជា URL ទទេតែប៉ុណ្ណោះ ហើយដង្កៀបដាក់ក្នុងគ្នាក្នុងអត្ថបទតំណអាចធ្វើឱ្យវាច្រឡំ។",
    ),
    opts: [bo("skipCode", true, ["Ignore fenced code blocks.", "មិនអើពើប្លុកកូដ fenced។"])],
    s: [
      {
        input:
          '# Title\nSee [docs](https://example.com/docs "Docs") and ![logo](https://example.com/logo.png).\n\n[ref]: https://example.com/ref\n<https://auto.test>',
      },
      { input: "```\nhttps://ignored.test\n```\nhttps://kept.test", skipCode: true },
    ],
    rel: rel("url-extractor-from-markdown", "url-extractor-from-html"),
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromMarkdown(text, ctx, o.bool("skipCode", true)), o, ctx.dropped);
    },
  }),
  "url-extractor-from-css": def({
    kh: "កម្មវិធីស្រង់ URL ពី CSS",
    ov: [
      "Finds url(...) references (images, fonts, cursors) and @import rules in CSS, with or without quotes, optionally ignoring comments and data: URIs.",
      "រកការយោង url(...) (រូបភាព ពុម្ពអក្សរ cursor) និងច្បាប់ @import ក្នុង CSS មានឬគ្មានសញ្ញាសម្រង់ ដោយជ្រើសមិនអើពើមតិយោបល់ និង data: URI។",
    ],
    use: [
      "Use it to list the assets a stylesheet loads, before moving a CDN or auditing third parties.",
      "ប្រើដើម្បីរាយទ្រព្យសម្បត្តិដែល stylesheet ផ្ទុក មុនផ្លាស់ប្តូរ CDN ឬត្រួតពិនិត្យភាគីទីបី។",
    ],
    lim: lim(
      "Relative paths resolve against the stylesheet's own location, not the page: set the base URL to the CSS file's URL. Custom properties that build url() with var() are not resolved.",
      "ផ្លូវធៀបដោះស្រាយតាមទីតាំង stylesheet ខ្លួនឯង មិនមែនទំព័រទេ៖ សូមកំណត់ URL មូលដ្ឋានជា URL ឯកសារ CSS។ លក្ខណៈផ្ទាល់ខ្លួនដែលបង្កើត url() ដោយ var() មិនត្រូវបានដោះស្រាយទេ។",
    ),
    opts: [commentsOpt, bo("includeData", false, ["Also report data: URIs.", "រាយការណ៍ data: URI ផងដែរ។"])],
    s: [
      {
        input:
          '@import url("https://fonts.test/css?family=Inter");\nbody{background:url(/img/bg.png)}\n@font-face{src:url(https://cdn.test/f.woff2)}',
        includeRelative: true,
        baseUrl: "https://example.com/css/site.css",
      },
      {
        input:
          "/* url(https://old.test/a.png) */ a{background:url('data:image/png;base64,AAAA')} b{background:url('https://x.test/b.png')}",
        includeComments: false,
      },
    ],
    rel: rel("url-extractor-from-css", "url-extractor-from-html"),
    refs: ["whatwg-url", "rfc3986"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromCss(text, ctx), o, ctx.dropped);
    },
  }),
  "url-extractor-from-javascript": def({
    kh: "កម្មវិធីស្រង់ URL ពី JavaScript",
    ov: [
      "Reads JavaScript or TypeScript source as text, walks its string and template literals with a small tokenizer (comments handled) and lists the URLs inside them, plus optional relative path literals such as '/api/users'.",
      "អានប្រភព JavaScript ឬ TypeScript ជាអត្ថបទ ដើរតាម string និង template literal ដោយ tokenizer តូច (គ្រប់គ្រងមតិយោបល់) ហើយរាយ URL ក្នុងនោះ បូកនឹង literal ផ្លូវធៀបជាជម្រើសដូចជា '/api/users'។",
    ],
    use: [
      "Use it to inventory API endpoints and third-party hosts in a bundle or script before a review.",
      "ប្រើដើម្បីរៀបបញ្ជី endpoint API និងម៉ាស៊ីនភាគីទីបីក្នុង bundle ឬស្គ្រីបមុនការពិនិត្យ។",
    ],
    lim: lim(
      "The code is never run or evaluated. Only literal strings are read: URLs built by concatenation, variables or minified encodings are not reconstructed, and regular expression literals can be mistaken for strings.",
      "កូដមិនដែលត្រូវបានដំណើរការ ឬវាយតម្លៃទេ។ មានតែ string literal ត្រូវបានអាន៖ URL ដែលបង្កើតដោយការភ្ជាប់ អថេរ ឬការអ៊ិនកូដ minified មិនត្រូវបានបង្កើតឡើងវិញទេ ហើយ regular expression literal អាចត្រូវច្រឡំថាជា string។",
    ),
    opts: [commentsOpt],
    s: [
      {
        input:
          "// docs: https://example.com/docs\nconst api = \"https://api.example.com/v1\";\nfetch('/api/users').then(r => r.json());\nimport x from 'https://cdn.test/mod.js';",
        includeRelative: true,
        baseUrl: "https://example.com/",
      },
      { input: "const a = `https://t.test/${id}/x`; /* https://c.test/hidden */", includeComments: false, format: "csv" },
    ],
    rel: rel("url-extractor-from-javascript", "url-extractor-from-html"),
    refs: ["whatwg-url", "rfc3986"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      return finish(fromJavascript(text, ctx), o, ctx.dropped);
    },
  }),
  "url-extractor-from-log-files": def({
    kh: "កម្មវិធីស្រង់ URL ពីឯកសារកំណត់ហេតុ",
    ov: [
      "Reads Apache and nginx access logs (common and combined format) and lists request paths (made absolute with your host), referers, and any other URLs in the lines, with the line number and HTTP status.",
      "អានកំណត់ហេតុចូលប្រើ Apache និង nginx (ទម្រង់ common និង combined) ហើយរាយផ្លូវសំណើ (ធ្វើឱ្យពេញដោយ host របស់អ្នក) referer និង URL ផ្សេងក្នុងបន្ទាត់ ជាមួយលេខបន្ទាត់ និងស្ថានភាព HTTP។",
    ],
    use: [
      "Use it to see which pages and referrers appear in an access log excerpt.",
      "ប្រើដើម្បីមើលថាទំព័រ និង referrer ណាលេចក្នុងសង្ខេបកំណត់ហេតុចូលប្រើ។",
    ],
    lim: lim(
      "Understands the standard combined log format; custom log formats are scanned as plain text for absolute URLs only. Log lines are untrusted data and may contain injected text: nothing here is executed or fetched.",
      "យល់ទម្រង់កំណត់ហេតុ combined ស្តង់ដារ៖ ទម្រង់កំណត់ហេតុផ្ទាល់ខ្លួនត្រូវបានស្កេនជាអត្ថបទធម្មតាសម្រាប់តែ URL ពេញ។ បន្ទាត់កំណត់ហេតុជាទិន្នន័យមិនទុកចិត្ត ហើយអាចមានអត្ថបទបញ្ចូល៖ គ្មានអ្វីត្រូវបានដំណើរការ ឬទាញយកទេ។",
    ),
    opts: [
      tx("host", "", [
        "Origin to put in front of request paths (for example https://example.com); empty keeps paths relative.",
        "ប្រភពត្រូវដាក់មុនផ្លូវសំណើ (ឧ. https://example.com) ទទេរក្សាផ្លូវជាធៀប។",
      ]),
      bo("requests", true, ["Include the requested paths.", "រួមផ្លូវដែលបានស្នើ។"]),
    ],
    s: [
      {
        input:
          '203.0.113.5 - - [10/Oct/2025:13:55:36 +0000] "GET /blog/post?id=1 HTTP/1.1" 200 2326 "https://www.google.com/" "Mozilla/5.0"',
        host: "https://example.com",
        includeRelative: true,
      },
      {
        input:
          '198.51.100.9 - - [10/Oct/2025:14:00:00 +0000] "GET /a HTTP/1.1" 404 10 "https://t.co/x" "curl"\nerror: upstream https://backend.test/health failed',
        requests: false,
      },
    ],
    rel: rel("url-extractor-from-log-files", "url-list-group-by-status-code"),
    refs: ["rfc3986", "rfc9110"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      const host = (o.str("host", "") ?? "").replace(/\/+$/, "");
      const found = fromLog(text, ctx, host, o.bool("requests", true));
      const status = tally(found.map((f) => (f as Found & { status?: string }).status ?? "").filter(Boolean)).slice(0, 10);
      return finish(found, o, ctx.dropped, { statusCodes: status.map((s) => `${s.value}x${s.count}`).join(", ") || "none" });
    },
  }),
  "url-extractor-from-sitemap": def({
    kh: "កម្មវិធីស្រង់ URL ពី sitemap",
    ov: [
      "Reads a sitemap (urlset, sitemap index or plain text) and returns its URLs, optionally with hreflang alternates.",
      "អាន sitemap (urlset sitemap index ឬអត្ថបទធម្មតា) ហើយត្រឡប់ URL របស់វា ដោយជ្រើសរួម hreflang ជំនួស។",
    ],
    use: [
      "Use it for a quick list from a sitemap; the SEO sitemap extractor adds lastmod, priority and CSV columns.",
      "ប្រើសម្រាប់បញ្ជីរហ័សពី sitemap៖ កម្មវិធីស្រង់ sitemap SEO បន្ថែម lastmod priority និងជួរឈរ CSV។",
    ],
    lim: lim(
      "Reads one pasted sitemap; child sitemaps in an index are listed but not downloaded.",
      "អាន sitemap មួយដែលបានបិទភ្ជាប់៖ sitemap កូនក្នុង index ត្រូវបានរាយ តែមិនត្រូវបានទាញយកទេ។",
    ),
    opts: [bo("alternates", false, ["Include xhtml:link hreflang alternates.", "រួម xhtml:link hreflang ជំនួស។"])],
    s: [
      {
        input:
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc></url><url><loc>https://example.com/a</loc></url></urlset>',
      },
      {
        input:
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml"><url><loc>https://e.test/en</loc><xhtml:link rel="alternate" hreflang="fr" href="https://e.test/fr"/></url></urlset>',
        alternates: true,
      },
    ],
    rel: rel("url-extractor-from-sitemap", "sitemap-url-extractor"),
    refs: ["sitemaps", "google-sitemaps"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      const f = fromSitemap(text, ctx, o.bool("alternates"));
      if (!f) fail("bBadSitemap");
      return finish(f, o, ctx.dropped);
    },
  }),
  "url-extractor-from-uploaded-files": def({
    kh: "កម្មវិធីស្រង់ URL ពីឯកសារដែលបានផ្ទុកឡើង",
    ov: [
      "Extracts URLs from the text of a file you load into the box: the format (HTML, JSON, XML, YAML, CSV, Markdown, CSS, JavaScript, log, sitemap or plain text) is detected from the file name or the content, or you choose it.",
      "ស្រង់ URL ពីអត្ថបទនៃឯកសារដែលអ្នកផ្ទុកក្នុងប្រអប់៖ ទម្រង់ (HTML JSON XML YAML CSV Markdown CSS JavaScript កំណត់ហេតុ sitemap ឬអត្ថបទធម្មតា) ត្រូវបានរកឃើញពីឈ្មោះឯកសារ ឬមាតិកា ឬអ្នកជ្រើសវា។",
    ],
    use: [
      "Use it for any text-based file when you do not want to pick the format yourself.",
      "ប្រើសម្រាប់ឯកសារអត្ថបទណាមួយ ពេលអ្នកមិនចង់ជ្រើសទម្រង់ដោយខ្លួនឯង។",
    ],
    lim: lim(
      "Only text-based files are read (the file content must be in the box); PDF, Word, Excel, images and archives are not opened. The file stays in your browser and is never uploaded. Format detection is a guess when there is no file name: pick the format when in doubt.",
      "មានតែឯកសារអត្ថបទត្រូវបានអាន (មាតិកាឯកសារត្រូវនៅក្នុងប្រអប់)៖ PDF Word Excel រូបភាព និងប័ណ្ណសារមិនត្រូវបានបើកទេ។ ឯកសារនៅក្នុងកម្មវិធីរុករករបស់អ្នក ហើយមិនដែលត្រូវបានផ្ទុកឡើងទេ។ ការរកឃើញទម្រង់ជាការស្មានពេលគ្មានឈ្មោះឯកសារ៖ សូមជ្រើសទម្រង់ពេលមិនប្រាកដ។",
    ),
    opts: [
      tx("filename", "", ["File name, used to detect the format (for example report.html).", "ឈ្មោះឯកសារ ប្រើដើម្បីរកទម្រង់ (ឧ. report.html)។"]),
      se("detect", ["auto", "text", "html", "json", "xml", "yaml", "csv", "markdown", "css", "javascript", "log", "sitemap"], "auto", [
        "Format of the content; auto detects it.",
        "ទម្រង់នៃមាតិកា៖ auto រកវាដោយស្វ័យប្រវត្តិ។",
      ]),
      commentsOpt,
    ],
    s: [
      { input: '{"a":"https://example.com/json"}', filename: "data.json" },
      { input: "# Notes\nSee [x](https://example.com/md).", detect: "markdown", format: "json" },
    ],
    rel: rel("url-extractor-from-uploaded-files", "url-extractor-from-html", "url-extractor-from-json"),
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const ctx = ctxOf(o);
      const pick = o.str("detect", "auto") ?? "auto";
      const kind = pick === "auto" ? sniff(text, o.str("filename", "") ?? "") : pick;
      const base = (o.str("baseUrl", "") ?? "").trim() || null;
      let found: Found[];
      switch (kind) {
        case "html":
          found = fromHtml(text, ctx, base);
          break;
        case "json":
          found = fromJson(text, ctx).found;
          break;
        case "xml":
          found = fromXml(text, ctx);
          break;
        case "yaml":
          found = fromYaml(text, ctx);
          break;
        case "csv":
          found = fromCsv(text, ctx, "auto", "");
          break;
        case "markdown":
          found = fromMarkdown(text, ctx, true);
          break;
        case "css":
          found = fromCss(text, ctx);
          break;
        case "javascript":
          found = fromJavascript(text, ctx);
          break;
        case "log":
          found = fromLog(text, ctx, "", true);
          break;
        case "sitemap":
          found = fromSitemap(text, ctx, false) ?? scanText(text, ctx);
          break;
        default:
          found = scanText(text, ctx, "text", 0);
      }
      return finish(found, o, ctx.dropped, { detectedFormat: kind, inputChars: text.length });
    },
  }),
};

Object.assign(extractTools, bulkTools);
