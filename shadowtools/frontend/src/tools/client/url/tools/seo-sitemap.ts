/* URL Tools: sitemap, hreflang and link extraction tools (inert parsing only, nothing is fetched or run). */
import type { Opts } from "../../shared/opts";
import { bo, clip, fail, mk, readLines, se, ta, tally, tx, parseWeb, type Pair } from "../core/b-kit";
import { collectLinks, parseHtml } from "../core/b-html";
import { parseSitemap } from "../core/b-sitemap";
import { out, type UrlTool } from "../core/spec";

const SM_LIMIT: Pair = [
  "Reads the pasted text only (XML urlset, sitemap index or a plain URL list) and does not download child sitemaps or gzip files; paste each sitemap separately. XML is parsed in an inert document and never executed. Up to 100,000 entries are read; the protocol allows 50,000 per file.",
  "អានតែអត្ថបទដែលបានបិទភ្ជាប់ (XML urlset sitemap index ឬបញ្ជី URL ធម្មតា) ហើយមិនទាញយក sitemap កូន ឬឯកសារ gzip ទេ៖ សូមបិទភ្ជាប់ sitemap នីមួយៗដោយឡែក។ XML ត្រូវបានញែកក្នុងឯកសារស្ងៀម មិនដំណើរការទេ។ អានរហូតដល់ ១០០,០០០ ធាតុ ខណៈពិធីការអនុញ្ញាត ៥០,០០០ ក្នុងមួយឯកសារ។",
];
const SM_REFS = ["sitemaps", "google-sitemaps"];
const SM_DOC =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://example.com/</loc><lastmod>2025-01-10</lastmod><priority>1.0</priority></url>\n<url><loc>https://example.com/blog/post-1</loc><lastmod>2024-11-02</lastmod><changefreq>monthly</changefreq></url>\n<url><loc>https://example.com/blog/post-2</loc><lastmod>2023-05-20</lastmod></url>\n</urlset>';

function loadSitemap(text: string) {
  const sm = parseSitemap(text);
  if (!sm) fail("bBadSitemap");
  return sm;
}

export const seoGroupTools: Record<string, UrlTool> = {
  "sitemap-url-extractor": mk({
    kh: "កម្មវិធីស្រង់ URL ពី sitemap",
    ov: [
      "Extracts URLs from a sitemap (urlset, sitemap index or text list) with lastmod, changefreq, priority, image and hreflang alternates, checks lastmod dates, and outputs a list, CSV or JSON.",
      "ស្រង់ URL ពី sitemap (urlset sitemap index ឬបញ្ជីអត្ថបទ) ជាមួយ lastmod changefreq priority រូបភាព និង hreflang ជំនួស ពិនិត្យកាលបរិច្ឆេទ lastmod ហើយបញ្ចេញបញ្ជី CSV ឬ JSON។",
    ],
    use: [
      "Use it to get a clean URL list from a sitemap for audits, redirects and comparisons.",
      "ប្រើដើម្បីទទួលបញ្ជី URL ស្អាតពី sitemap សម្រាប់សវនកម្ម redirect និងការប្រៀបធៀប។",
    ],
    lim: SM_LIMIT,
    opts: [
      se("format", ["list", "csv", "json"], "list", ["Output format.", "ទម្រង់លទ្ធផល។"]),
      bo("unique", true, ["Remove repeated URLs.", "លុប URL ដែលដដែល។"]),
    ],
    s: [{ input: SM_DOC }, { input: SM_DOC, format: "csv" }],
    rel: ["sitemap-url-comparison", "sitemap-url-filter", "url-extractor-from-sitemap"],
    refs: SM_REFS,
    run: (o: Opts, text: string) => {
      const sm = loadSitemap(text);
      let es = sm.entries;
      if (o.bool("unique", true)) {
        const seen = new Set<string>();
        es = es.filter((e) => (seen.has(e.loc) ? false : (seen.add(e.loc), true)));
      }
      const fmt = o.choice("format", ["list", "csv", "json"] as const, "list");
      const meta = {
        kind: sm.kind,
        urls: es.length,
        duplicatesRemoved: sm.entries.length - es.length,
        warnings: sm.warnings.join("; ") || "none",
      };
      if (fmt === "json") return out(JSON.stringify(es, null, 2), "sitemap-urls.json", meta, "application/json");
      if (fmt === "csv") {
        const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
        return out(
          [
            "loc,lastmod,changefreq,priority,alternates,images",
            ...es.map((e) =>
              [e.loc, e.lastmod, e.changefreq, e.priority, String(e.alternates.length), String(e.images.length)].map(q).join(","),
            ),
          ].join("\n"),
          "sitemap-urls.csv",
          meta,
          "text/csv",
        );
      }
      return out(es.map((e) => e.loc).join("\n"), "sitemap-urls.txt", meta);
    },
  }),
  "sitemap-url-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀប URL ក្នុង sitemap",
    ov: [
      "Compares two sitemaps (or URL lists) and shows URLs only in the first, only in the second, in both, and in both with a different lastmod, optionally ignoring a trailing slash and host case.",
      "ប្រៀបធៀប sitemap ពីរ (ឬបញ្ជី URL) ហើយបង្ហាញ URL តែក្នុងទីមួយ តែក្នុងទីពីរ ក្នុងទាំងពីរ និងក្នុងទាំងពីរតែ lastmod ខុស ដោយជ្រើសមិនអើពើ slash ចុង និងអក្សរធំតូច host។",
    ],
    use: [
      "Use it to check what a migration added or dropped, or to diff a sitemap against a crawl.",
      "ប្រើដើម្បីពិនិត្យអ្វីដែលការផ្លាស់ប្តូរបានបន្ថែម ឬបោះបង់ ឬប្រៀបធៀប sitemap ជាមួយ crawl។",
    ],
    lim: SM_LIMIT,
    opts: [
      ta("other", ["The second sitemap or URL list.", "sitemap ឬបញ្ជី URL ទីពីរ។"]),
      bo("ignoreTrailingSlash", true, ["Treat /a and /a/ as equal.", "ចាត់ /a និង /a/ ថាស្មើគ្នា។"]),
    ],
    s: [
      { input: SM_DOC, other: "https://example.com/\nhttps://example.com/blog/post-1/\nhttps://example.com/new" },
      { input: "https://a.test/1\nhttps://a.test/2", other: "https://a.test/2\nhttps://a.test/3", ignoreTrailingSlash: false },
    ],
    rel: ["sitemap-url-extractor", "url-list-comparison", "sitemap-url-filter"],
    refs: SM_REFS,
    run: (o: Opts, text: string) => {
      const a = loadSitemap(text);
      const b = loadSitemap(o.str("other", "") ?? "");
      const slash = o.bool("ignoreTrailingSlash", true);
      const key = (s: string) => {
        const u = parseWeb(s, false);
        const k = u ? `${u.protocol}//${u.host}${u.pathname}${u.search}` : s;
        return slash && k.length > 1 ? k.replace(/\/+$/, "") : k;
      };
      const ma = new Map(a.entries.map((e) => [key(e.loc), e]));
      const mb = new Map(b.entries.map((e) => [key(e.loc), e]));
      const onlyA = [...ma.keys()].filter((k) => !mb.has(k));
      const onlyB = [...mb.keys()].filter((k) => !ma.has(k));
      const both = [...ma.keys()].filter((k) => mb.has(k));
      const changed = both
        .filter((k) => ma.get(k)!.lastmod !== mb.get(k)!.lastmod)
        .map((k) => ({ url: ma.get(k)!.loc, firstLastmod: ma.get(k)!.lastmod, secondLastmod: mb.get(k)!.lastmod }));
      return {
        first: ma.size,
        second: mb.size,
        onlyInFirst: onlyA.map((k) => ma.get(k)!.loc),
        onlyInSecond: onlyB.map((k) => mb.get(k)!.loc),
        inBoth: both.length,
        lastmodDiffers: changed,
        overlapPercent: ma.size + mb.size - both.length ? Math.round((both.length / (ma.size + mb.size - both.length)) * 1000) / 10 : 100,
      };
    },
  }),
  "sitemap-url-filter": mk({
    kh: "កម្មវិធីត្រង URL ក្នុង sitemap",
    ov: [
      "Filters sitemap entries by path prefix, text, host, lastmod date range, priority and presence of hreflang or images, and outputs the matching URLs.",
      "ត្រងធាតុ sitemap តាមបុព្វបទផ្លូវ អត្ថបទ host ជួរកាលបរិច្ឆេទ lastmod អាទិភាព និងវត្តមាន hreflang ឬរូបភាព ហើយបញ្ចេញ URL ដែលត្រូវ។",
    ],
    use: [
      "Use it to carve a section out of a large sitemap, or to find stale pages by lastmod.",
      "ប្រើដើម្បីកាត់ផ្នែកមួយពី sitemap ធំ ឬរកទំព័រចាស់ដោយ lastmod។",
    ],
    lim: SM_LIMIT,
    opts: [
      tx("pathPrefix", "", ["Keep URLs whose path starts with this (for example /blog/).", "រក្សា URL ដែលផ្លូវចាប់ផ្តើមដោយនេះ (ឧ. /blog/)។"]),
      tx("contains", "", ["Keep URLs containing this text.", "រក្សា URL ដែលមានអត្ថបទនេះ។"]),
      tx("excludes", "", ["Drop URLs containing this text.", "ទម្លាក់ URL ដែលមានអត្ថបទនេះ។"]),
      tx("modifiedAfter", "", [
        "Keep entries with lastmod on or after this date (YYYY-MM-DD).",
        "រក្សាធាតុដែល lastmod នៅ ឬក្រោយកាលបរិច្ឆេទនេះ (YYYY-MM-DD)។",
      ]),
      tx("modifiedBefore", "", [
        "Keep entries with lastmod before this date (YYYY-MM-DD). Entries without lastmod are dropped when a date filter is set.",
        "រក្សាធាតុដែល lastmod មុនកាលបរិច្ឆេទនេះ។ ធាតុគ្មាន lastmod ត្រូវទម្លាក់ពេលកំណត់តម្រងកាលបរិច្ឆេទ។",
      ]),
    ],
    s: [
      { input: SM_DOC, pathPrefix: "/blog/" },
      { input: SM_DOC, modifiedAfter: "2024-01-01", excludes: "post-2" },
    ],
    rel: ["sitemap-url-extractor", "sitemap-url-comparison", "url-list-filter"],
    refs: SM_REFS,
    run: (o: Opts, text: string) => {
      const sm = loadSitemap(text);
      const p = o.str("pathPrefix", "") ?? "";
      const c = (o.str("contains", "") ?? "").toLowerCase();
      const x = (o.str("excludes", "") ?? "").toLowerCase();
      const after = o.str("modifiedAfter", "") ?? "";
      const before = o.str("modifiedBefore", "") ?? "";
      for (const d of [after, before]) if (d && Number.isNaN(Date.parse(d))) fail("bBadTime", { value: d });
      const kept = sm.entries.filter((e) => {
        const u = parseWeb(e.loc, false);
        if (p && !(u?.pathname ?? "").startsWith(p)) return false;
        if (c && !e.loc.toLowerCase().includes(c)) return false;
        if (x && e.loc.toLowerCase().includes(x)) return false;
        if (after || before) {
          const t = Date.parse(e.lastmod);
          if (Number.isNaN(t) || (after && t < Date.parse(after)) || (before && t >= Date.parse(before))) return false;
        }
        return true;
      });
      return out(kept.map((e) => e.loc).join("\n"), "filtered-urls.txt", { kept: kept.length, of: sm.entries.length });
    },
  }),
};

// ------------------------------------------------------------------------------------------------- hreflang
const LANGS = new Set(
  "aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu".split(
    " ",
  ),
);
const REGIONS = new Set(
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  ),
);
const SCRIPTS_ISO = new Set([
  "Latn",
  "Cyrl",
  "Grek",
  "Arab",
  "Hebr",
  "Hans",
  "Hant",
  "Jpan",
  "Kore",
  "Thai",
  "Khmr",
  "Deva",
  "Beng",
  "Taml",
]);

export function checkHreflang(code: string): string[] {
  if (code === "x-default") return [];
  const issues: string[] = [];
  if (code.includes("_")) issues.push("underscore: use a hyphen (en-US)");
  const parts = code.replace(/_/g, "-").split("-");
  const lang = parts[0];
  if (!/^[a-zA-Z]{2,3}$/.test(lang)) return [...issues, "language must be 2 or 3 letters"];
  if (lang.length === 2 && !LANGS.has(lang.toLowerCase())) issues.push(`"${lang}" is not an ISO 639-1 language code`);
  if (lang !== lang.toLowerCase()) issues.push("language subtag is conventionally lowercase");
  let i = 1;
  if (parts[i] && /^[a-zA-Z]{4}$/.test(parts[i])) {
    const s = parts[i][0].toUpperCase() + parts[i].slice(1).toLowerCase();
    if (!SCRIPTS_ISO.has(s)) issues.push(`"${parts[i]}" is not a common ISO 15924 script`);
    i += 1;
  }
  if (parts[i]) {
    if (!/^[a-zA-Z]{2}$/.test(parts[i]) && !/^\d{3}$/.test(parts[i])) issues.push(`"${parts[i]}" is not a region code`);
    else if (/^[a-zA-Z]{2}$/.test(parts[i])) {
      if (!REGIONS.has(parts[i].toUpperCase()))
        issues.push(
          `"${parts[i]}" is not an ISO 3166-1 region${parts[i].toUpperCase() === "UK" ? " (the code for the United Kingdom is GB)" : ""}`,
        );
      else if (parts[i] !== parts[i].toUpperCase()) issues.push("region subtag is conventionally uppercase");
    }
    i += 1;
  }
  if (parts.length > i) issues.push("extra subtags are not used by Google hreflang");
  return issues;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

Object.assign(seoGroupTools, {
  "hreflang-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL hreflang",
    ov: [
      "Builds hreflang annotations from 'code URL' lines in three forms: HTML link tags, HTTP Link header, or sitemap xhtml:link entries, with an optional x-default, and checks the codes while it writes.",
      "បង្កើតចំណារ hreflang ពីបន្ទាត់ 'code URL' ជាបីទម្រង់៖ ស្លាក link HTML HTTP Link header ឬធាតុ xhtml:link ក្នុង sitemap ជាមួយ x-default ជាជម្រើស ហើយពិនិត្យកូដពេលសរសេរ។",
    ],
    use: [
      "Use it for multilingual sites: every language version must list all versions, itself included.",
      "ប្រើសម្រាប់គេហទំព័រច្រើនភាសា៖ កំណែភាសានីមួយៗត្រូវរាយកំណែទាំងអស់ រួមទាំងខ្លួនឯង។",
    ],
    lim: [
      "Writes the annotation set for one page; you must place the same full set on every language version (return links) and this tool cannot visit the pages to check that. Codes are validated against built-in ISO 639-1 and 3166-1 lists.",
      "សរសេរសំណុំចំណារសម្រាប់ទំព័រមួយ៖ អ្នកត្រូវដាក់សំណុំពេញដូចគ្នាលើកំណែភាសានីមួយៗ (តំណត្រឡប់) ហើយឧបករណ៍នេះមិនអាចទៅទំព័រដើម្បីពិនិត្យបានទេ។ កូដត្រូវបានផ្ទៀងផ្ទាត់ជាមួយបញ្ជី ISO 639-1 និង 3166-1 ដែលភ្ជាប់មក។",
    ],
    opts: [
      se("format", ["html", "header", "sitemap"], "html", ["Output form.", "ទម្រង់លទ្ធផល។"]),
      tx("xDefault", "", ["URL for x-default (the fallback page); empty to skip.", "URL សម្រាប់ x-default (ទំព័រថ្នាក់ក្រោយ) ទទេដើម្បីរំលង។"]),
    ],
    s: [
      {
        input: "en https://example.com/en/\nfr-FR https://example.com/fr/\nes-419 https://example.com/es/",
        xDefault: "https://example.com/",
      },
      { input: "en-GB https://example.com/uk/\nde https://example.com/de/", format: "sitemap" },
    ],
    rel: ["hreflang-url-validator", "canonical-tag-generator", "sitemap-url-extractor"],
    refs: ["google-hreflang", "sitemaps", "rfc8288"],
    run: (o: Opts, text: string) => {
      const rows = readLines(text, false).map((l) => {
        const m = /^(\S+)\s+(\S+)$/.exec(l);
        if (!m) return fail("bBadHreflangLine", { line: clip(l, 60) });
        return { code: m[1], url: m[2] };
      });
      const xd = (o.str("xDefault", "") ?? "").trim();
      if (xd) rows.push({ code: "x-default", url: xd });
      const fmt = o.choice("format", ["html", "header", "sitemap"] as const, "html");
      const warn = rows.flatMap((r) => checkHreflang(r.code).map((i) => `${r.code}: ${i}`));
      const text2 =
        fmt === "html"
          ? rows.map((r) => `<link rel="alternate" hreflang="${esc(r.code)}" href="${esc(r.url)}">`).join("\n")
          : fmt === "header"
            ? `Link: ${rows.map((r) => `<${r.url}>; rel="alternate"; hreflang="${r.code}"`).join(", ")}`
            : rows.map((r) => `<xhtml:link rel="alternate" hreflang="${esc(r.code)}" href="${esc(r.url)}"/>`).join("\n");
      return out(text2, `hreflang.${fmt === "header" ? "txt" : "xml"}`, {
        entries: rows.length,
        warnings: warn.length ? warn.join("; ") : "none",
      });
    },
  }),
  "hreflang-url-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL hreflang",
    ov: [
      "Reads hreflang annotations from HTML link tags, sitemap xhtml:link or 'code URL' lines and checks code syntax, ISO language and region validity, duplicates, absolute URLs, self-reference, x-default and conflicting URLs for one code.",
      "អាន hreflang ពីស្លាក link HTML xhtml:link ក្នុង sitemap ឬបន្ទាត់ 'code URL' ហើយពិនិត្យវាក្យសម្ព័ន្ធកូដ សុពលភាពភាសា និងតំបន់ ISO ស្ទួន URL ពេញ ការយោងខ្លួនឯង x-default និង URL ដែលប្រឆាំងគ្នាសម្រាប់កូដមួយ។",
    ],
    use: [
      "Use it to find the usual hreflang mistakes (en-UK, underscores, missing self link) before search engines ignore the set.",
      "ប្រើដើម្បីរកកំហុស hreflang ទូទៅ (en-UK underscore ខ្វះតំណខ្លួនឯង) មុនម៉ាស៊ីនស្វែងរកមិនអើពើសំណុំ។",
    ],
    lim: [
      "Checks one page's annotation set. Return links (each target page pointing back) and whether the URLs return 200 need those pages, which this tool does not fetch. Language and region lists are the common ISO ones, not every valid BCP 47 tag.",
      "ពិនិត្យសំណុំចំណារនៃទំព័រមួយ។ តំណត្រឡប់ (ទំព័រគោលដៅនីមួយៗចង្អុលត្រឡប់) និងថា URL ឆ្លើយ 200 ត្រូវការទំព័រទាំងនោះ ដែលឧបករណ៍នេះមិនទាញយកទេ។ បញ្ជីភាសា និងតំបន់ជា ISO ទូទៅ មិនមែនគ្រប់ស្លាក BCP 47 ត្រឹមត្រូវទេ។",
    ],
    opts: [
      tx("pageUrl", "", [
        "The page these annotations belong to; used to check the self-reference.",
        "ទំព័រដែលចំណារទាំងនេះជាកម្មសិទ្ធិ ប្រើដើម្បីពិនិត្យការយោងខ្លួនឯង។",
      ]),
    ],
    s: [
      {
        input:
          '<link rel="alternate" hreflang="en-UK" href="https://example.com/uk/">\n<link rel="alternate" hreflang="fr_FR" href="/fr/">\n<link rel="alternate" hreflang="en" href="https://example.com/en/">',
        pageUrl: "https://example.com/en/",
      },
      {
        input: "en https://example.com/en/\nde https://example.com/de/\nx-default https://example.com/",
        pageUrl: "https://example.com/en/",
      },
    ],
    rel: ["hreflang-url-generator", "canonical-tag-extractor", "sitemap-url-extractor"],
    refs: ["google-hreflang", "sitemaps", "rfc8288"],
    run: (o: Opts, text: string) => {
      const entries: { code: string; url: string }[] = [];
      if (text.includes("<")) {
        const doc = parseHtml(text);
        for (const el of doc.querySelectorAll("link[hreflang], xhtml\\:link[hreflang]"))
          entries.push({ code: el.getAttribute("hreflang") ?? "", url: el.getAttribute("href") ?? "" });
        if (!entries.length) {
          const sm = parseSitemap(text);
          for (const e of sm?.entries ?? []) for (const a of e.alternates) entries.push({ code: a.hreflang, url: a.href });
        }
        for (const m of text.matchAll(/<([^>]+)>\s*;\s*rel="?alternate"?\s*;\s*hreflang="?([^";,\s]+)/gi))
          entries.push({ code: m[2], url: m[1] });
      } else {
        for (const l of readLines(text, false)) {
          const m = /^(\S+)\s+(\S+)$/.exec(l);
          if (m) entries.push({ code: m[1], url: m[2] });
          const h = /<([^>]+)>\s*;\s*rel="?alternate"?\s*;\s*hreflang="?([^";,\s]+)/i.exec(l);
          if (h) entries.push({ code: h[2], url: h[1] });
        }
      }
      if (!entries.length) fail("bNoHreflang");
      const page = o.str("pageUrl", "") || null;
      const problems: string[] = [];
      const rows = entries.map((e) => {
        const issues = checkHreflang(e.code);
        if (!/^https?:\/\//i.test(e.url)) issues.push("URL is not absolute (include https://host)");
        return { code: e.code, url: e.url, issues };
      });
      const byCode = new Map<string, Set<string>>();
      for (const e of entries) byCode.set(e.code.toLowerCase(), (byCode.get(e.code.toLowerCase()) ?? new Set()).add(e.url));
      for (const [c, urls] of byCode) if (urls.size > 1) problems.push(`${c} points to ${urls.size} different URLs`);
      for (const { value, count } of tally(entries.map((e) => `${e.code.toLowerCase()} ${e.url}`)))
        if (count > 1) problems.push(`duplicate entry: ${value}`);
      if (!byCode.has("x-default")) problems.push("no x-default (recommended as the fallback page)");
      if (page) {
        let self = false;
        try {
          self = entries.some((e) => new URL(e.url, page).href === new URL(page).href);
        } catch {
          self = false;
        }
        if (!self) problems.push("the page does not list itself (required)");
      } else problems.push("pageUrl not given: self-reference not checked");
      const bad = rows.filter((r) => r.issues.length);
      return {
        entries: rows.length,
        valid: bad.length === 0 && problems.filter((p) => !p.startsWith("pageUrl")).length === 0,
        setProblems: problems,
        entryProblems: bad,
        results: rows,
      };
    },
  }),
});

// ------------------------------------------------------------------------------------------------- links
function linkTool(external: boolean): UrlTool {
  return mk({
    kh: external ? "កម្មវិធីស្រង់តំណខាងក្រៅ" : "កម្មវិធីស្រង់តំណខាងក្នុង",
    ov: external
      ? [
          "Extracts links that point to other sites from pasted HTML (parsed inertly), with anchor text, rel (nofollow, sponsored, ugc, noopener), target and the target host, and flags target=_blank links without noopener.",
          "ស្រង់តំណដែលចង្អុលទៅគេហទំព័រផ្សេងពី HTML ដែលបានបិទភ្ជាប់ (ញែកដោយស្ងៀម) ជាមួយអត្ថបទ anchor rel (nofollow sponsored ugc noopener) target និង host គោលដៅ ហើយចង្អុលតំណ target=_blank ដែលគ្មាន noopener។",
        ]
      : [
          "Extracts links that stay on your site from pasted HTML (parsed inertly), resolving relative links against the base URL, with anchor text, rel and nofollow status, and counts links per target page.",
          "ស្រង់តំណដែលនៅក្នុងគេហទំព័ររបស់អ្នកពី HTML ដែលបានបិទភ្ជាប់ (ញែកដោយស្ងៀម) ដោះស្រាយតំណធៀបតាម URL មូលដ្ឋាន ជាមួយអត្ថបទ anchor rel និងស្ថានភាព nofollow ហើយរាប់តំណក្នុងមួយទំព័រគោលដៅ។",
        ],
    use: external
      ? [
          "Use it to audit outbound links, sponsored disclosures and unsafe target=_blank links.",
          "ប្រើដើម្បីត្រួតពិនិត្យតំណចេញ ការបង្ហាញឧបត្ថម្ភ និងតំណ target=_blank មិនសុវត្ថិភាព។",
        ]
      : [
          "Use it to review internal linking, orphan candidates and anchor text of a page.",
          "ប្រើដើម្បីពិនិត្យការភ្ជាប់ខាងក្នុង បេក្ខភាពទំព័រកំព្រា និងអត្ថបទ anchor នៃទំព័រ។",
        ],
    lim: [
      "Reads the HTML you paste (a rendered, JavaScript-built menu is not in view-source), does not follow links or check their status, and decides internal or external by host name comparison with the base URL (www and subdomains are configurable) rather than the public suffix list.",
      "អាន HTML ដែលអ្នកបិទភ្ជាប់ (ម៉ឺនុយបង្កើតដោយ JavaScript មិនមានក្នុង view-source) មិនតាមតំណ ឬពិនិត្យស្ថានភាពទេ ហើយសម្រេចខាងក្នុង ឬខាងក្រៅដោយប្រៀបធៀបឈ្មោះ host ជាមួយ URL មូលដ្ឋាន (www និងដែនរងអាចកំណត់) មិនមែនបញ្ជី public suffix ទេ។",
    ],
    opts: [
      tx("baseUrl", "https://example.com/", [
        "The page's URL; relative links resolve against it and its host defines 'internal'.",
        "URL របស់ទំព័រ តំណធៀបដោះស្រាយតាមវា ហើយ host របស់វាកំណត់ 'ខាងក្នុង'។",
      ]),
      bo("subdomainsInternal", true, [
        "Count subdomains of the base host (and www) as internal.",
        "រាប់ដែនរងនៃ host មូលដ្ឋាន (និង www) ជាខាងក្នុង។",
      ]),
      bo("anchorsOnly", true, [
        "Only <a> and <area> links (off adds images, scripts, stylesheets, forms).",
        "តែតំណ <a> និង <area> (បិទ បន្ថែមរូបភាព ស្គ្រីប stylesheet ទម្រង់)។",
      ]),
      bo("unique", false, ["List each target URL once.", "រាយ URL គោលដៅនីមួយៗម្តង។"]),
    ],
    s: [
      {
        input:
          '<nav><a href="/about">About</a><a href="https://other.test/x" rel="nofollow" target="_blank">Other</a><a href="mailto:a@b.co">Mail</a><a href="#top">Top</a></nav>',
        baseUrl: "https://example.com/",
      },
      {
        input:
          '<a href="https://blog.example.com/p">Blog</a><a href="//cdn.test/a.js">x</a><a href="javascript:void(0)">js</a><a href="https://sponsor.test/?a=1" rel="sponsored noopener" target="_blank">Ad</a>',
        baseUrl: "https://example.com/page",
        unique: true,
      },
    ],
    rel: external
      ? ["internal-link-extractor", "url-extractor-from-html", "url-security-analyzer"]
      : ["external-link-extractor", "url-extractor-from-html", "seo-url-analyzer"],
    refs: ["whatwg-url", "rfc3986", "google-url-structure"],
    run: (o: Opts, text: string) => {
      const base = parseWeb(o.str("baseUrl", "") ?? "", true);
      if (!base) fail("bBadBase");
      const doc = parseHtml(text);
      const links = collectLinks(doc, base.href, o.bool("anchorsOnly", true) ? ["a", "area"] : null);
      const root = base.hostname.replace(/^www\./, "");
      const isInternal = (h: string) =>
        h === base.hostname || h.replace(/^www\./, "") === root || (o.bool("subdomainsInternal", true) && h.endsWith(`.${root}`));
      const skipped = { fragmentOnly: 0, nonWeb: 0, unresolved: 0 };
      const rows: Record<string, unknown>[] = [];
      for (const l of links) {
        if (l.url.startsWith("#")) {
          skipped.fragmentOnly += 1;
          continue;
        }
        if (!l.absolute) {
          skipped.unresolved += 1;
          continue;
        }
        const u = new URL(l.absolute);
        if (!/^https?:$/.test(u.protocol)) {
          skipped.nonWeb += 1;
          continue;
        }
        const internal = isInternal(u.hostname);
        if (internal === external) continue;
        const rel = l.rel.toLowerCase().split(/\s+/).filter(Boolean);
        rows.push({
          url: l.absolute,
          host: u.hostname,
          text: l.text,
          tag: l.tag,
          attribute: l.attribute,
          rel: rel.join(" "),
          nofollow: rel.some((r) => ["nofollow", "sponsored", "ugc"].includes(r)),
          target: l.target,
          ...(external ? { unsafeBlank: l.target === "_blank" && !rel.includes("noopener") && !rel.includes("noreferrer") } : {}),
        });
      }
      let list = rows;
      if (o.bool("unique")) {
        const seen = new Set<string>();
        list = rows.filter((r) => (seen.has(String(r.url)) ? false : (seen.add(String(r.url)), true)));
      }
      return {
        base: base.href,
        found: list.length,
        skipped,
        hosts: tally(list.map((r) => String(r.host))).slice(0, 50),
        ...(external
          ? { unsafeBlankLinks: list.filter((r) => r.unsafeBlank).length }
          : { nofollowLinks: list.filter((r) => r.nofollow).length }),
        links: list,
      };
    },
  });
}

seoGroupTools["internal-link-extractor"] = linkTool(false);
seoGroupTools["external-link-extractor"] = linkTool(true);
