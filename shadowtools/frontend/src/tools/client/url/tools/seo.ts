/* URL Tools: SEO URL tools (analysis, slugs, keywords, canonical tags, duplicates, robots.txt, sitemaps, hreflang, links, migration). SEO output is guidance, never a ranking promise. */
import type { Opts } from "../../shared/opts";
import { bo, clip, fail, mk, nu, perLine, readLines, se, ta, tally, tx, parseWeb, safeDecode, type Pair } from "../core/b-kit";
import { check, parseRobots, productToken } from "../core/b-robots";
import { parseHtml, resolve } from "../core/b-html";
import { STOPWORDS, pathWords, slugify } from "../core/b-slug";
import { out, type UrlTool } from "../core/spec";
import { seoGroupTools } from "./seo-sitemap";
import { seoMapTools } from "./seo-map";

const GUIDE: Pair = [
  "SEO output is guidance based on public recommendations (Google URL structure documentation); search engines can handle many URLs that fail these checks and no URL structure guarantees a ranking.",
  "លទ្ធផល SEO ជាការណែនាំផ្អែកលើអនុសាសន៍សាធារណៈ (ឯកសារ Google អំពីរចនាសម្ព័ន្ធ URL)៖ ម៉ាស៊ីនស្វែងរកអាចដោះស្រាយ URL ច្រើនដែលមិនឆ្លងការត្រួតពិនិត្យទាំងនេះ ហើយគ្មានរចនាសម្ព័ន្ធ URL ណាធានាចំណាត់ថ្នាក់ទេ។",
];
const REFS = ["google-url-structure", "rfc3986"];

interface Check {
  id: string;
  pass: boolean;
  detail: string;
}

function checks(u: URL): Check[] {
  const path = u.pathname;
  const words = pathWords(path);
  const segs = path.split("/").filter(Boolean);
  const dec = safeDecode(path);
  const total = u.href.length;
  const c: Check[] = [];
  const add = (id: string, pass: boolean, detail: string) => c.push({ id, pass, detail });
  add("https", u.protocol === "https:", u.protocol === "https:" ? "Uses HTTPS" : "Use HTTPS");
  add("length", total <= 100, `${total} characters (aim for 100 or fewer; 75 or fewer shows fully in many results)`);
  add("depth", segs.length <= 4, `${segs.length} path level(s) (aim for 4 or fewer)`);
  add(
    "lowercase",
    path === path.toLowerCase(),
    path === path.toLowerCase() ? "Path is lowercase" : "Mixed-case path can create duplicate URLs",
  );
  add("hyphens", !path.includes("_"), path.includes("_") ? "Underscores join words: use hyphens" : "No underscores");
  add(
    "readable-chars",
    !/%[0-9a-f]{2}/i.test(path) || /[^\u0000-\u007f]/.test(dec),
    /%[0-9a-f]{2}/i.test(path)
      ? "Percent-encoded characters in the path (non-ASCII words are fine; spaces and symbols are not)"
      : "No encoded characters",
  );
  add("no-spaces", !/%20|\+|\s/.test(path), "No spaces in the path");
  add("parameters", [...u.searchParams].length <= 2, `${[...u.searchParams].length} query parameter(s) (fewer is easier to crawl)`);
  add(
    "no-session-id",
    ![...u.searchParams.keys()].some((k) => /^(sid|sessionid|phpsessid|jsessionid|session_id)$/i.test(k)),
    "No session id in the URL",
  );
  add("no-fragment", u.hash === "", u.hash ? "A #fragment is not seen by crawlers as a separate page" : "No fragment");
  add("no-double-slash", !/\/\//.test(path), "No empty path segments");
  add("no-extension", !/\.(php|asp|aspx|jsp|cgi|cfm)$/i.test(path), "No technology extension (.php, .asp, ...) in the path");
  add("words", words.length > 0 || path === "/", words.length ? `${words.length} word(s) in the path` : "Path has no descriptive words");
  add(
    "slug-length",
    segs.every((s) => s.length <= 60),
    "Each path segment is 60 characters or fewer",
  );
  const digits = words.filter((w) => /^\d+$/.test(w)).length;
  add("not-numeric", words.length === 0 || digits / words.length < 0.5, "Path is not mostly numbers or ids");
  return c;
}

function seoReport(line: string) {
  const u = parseWeb(line);
  if (!u) return { url: clip(line, 120), error: "not a valid URL" };
  const list = checks(u);
  const passed = list.filter((x) => x.pass).length;
  return {
    url: u.href,
    score: Math.round((passed / list.length) * 100),
    passed,
    total: list.length,
    failing: list.filter((x) => !x.pass).map((x) => `${x.id}: ${x.detail}`),
    checks: list,
    note: GUIDE[0],
  };
}

export const seoTools: Record<string, UrlTool> = {
  "seo-url-analyzer": mk({
    kh: "កម្មវិធីវិភាគ URL សម្រាប់ SEO",
    ov: [
      "Scores a URL on 15 SEO checks: HTTPS, length, depth, lowercase, hyphens, readable characters, parameters, session ids, fragment, empty segments, extensions, words, slug length and numeric ids.",
      "ដាក់ពិន្ទុ URL តាមការត្រួតពិនិត្យ SEO ១៥៖ HTTPS ប្រវែង ជម្រៅ អក្សរតូច សញ្ញាសហសម្ព័ន្ធ តួអក្សរអាចអាន ប៉ារ៉ាម៉ែត្រ session id fragment ចំណែកទទេ ផ្នែកបន្ថែម ពាក្យ ប្រវែង slug និងលេខសម្គាល់។",
    ],
    use: ["Use it when designing a URL scheme or reviewing page addresses before launch.", "ប្រើពេលរចនាគ្រោង URL ឬពិនិត្យអាសយដ្ឋានទំព័រមុនចេញផ្សាយ។"],
    lim: GUIDE,
    s: [
      { input: "https://example.com/Products_List/index.php?id=12&sid=abc" },
      { input: "https://example.com/blog/seo-friendly-urls\nhttp://example.com/a//b/" },
    ],
    rel: ["seo-friendly-url-checker", "url-length-seo-checker", "url-depth-analyzer", "url-structure-seo-checker"],
    refs: REFS,
    run: (_o: Opts, text: string) => perLine(text, seoReport, {}, false),
  }),
  "seo-friendly-url-checker": mk({
    kh: "កម្មវិធីពិនិត្យ URL ងាយស្រួលសម្រាប់ SEO",
    ov: [
      "Answers yes or no for each SEO-friendly rule (short, lowercase, hyphenated, readable, shallow, few parameters) and lists only what needs fixing, with a suggested slug.",
      "ឆ្លើយបាទ/ចាស ឬទេ សម្រាប់ក្បួន SEO នីមួយៗ (ខ្លី អក្សរតូច សញ្ញាសហសម្ព័ន្ធ អាចអាន រាក់ ប៉ារ៉ាម៉ែត្រតិច) ហើយរាយតែអ្វីដែលត្រូវកែ ជាមួយ slug ដែលបានស្នើ។",
    ],
    use: ["Use it as a quick pass or fail gate in content review.", "ប្រើជាច្រកឆ្លង ឬមិនឆ្លងរហ័សក្នុងការពិនិត្យមាតិកា។"],
    lim: GUIDE,
    s: [{ input: "https://example.com/Best_Running_Shoes_2025.html" }, { input: "https://example.com/running-shoes" }],
    rel: ["seo-url-analyzer", "seo-slug-generator", "url-structure-seo-checker"],
    refs: REFS,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (l) => {
          const u = parseWeb(l);
          if (!u) return { url: clip(l, 120), error: "not a valid URL" };
          const bad = checks(u).filter((x) => !x.pass);
          const last = u.pathname.split("/").filter(Boolean).pop() ?? "";
          const suggestion = slugify(last.replace(/\.[a-z0-9]{2,5}$/i, ""), {
            separator: "-",
            lowercase: true,
            maxLength: 60,
            removeStopwords: false,
            keepUnicode: false,
            transliterate: true,
          });
          return {
            url: u.href,
            seoFriendly: bad.length === 0,
            toFix: bad.map((x) => ({ rule: x.id, detail: x.detail })),
            suggestedLastSegment: suggestion || null,
          };
        },
        {},
        false,
      ),
  }),
  "seo-slug-generator": mk({
    kh: "កម្មវិធីបង្កើត slug សម្រាប់ SEO",
    ov: [
      "Turns titles into URL slugs: removes accents, transliterates common Cyrillic and Greek letters, drops punctuation, optional stop words, a word-safe length limit and your separator. One slug per input line.",
      "បំប្លែងចំណងជើងទៅជា slug URL៖ លុបសញ្ញាសម្គាល់ បកប្រែអក្សរ Cyrillic និង Greek ទូទៅ លុបវណ្ណយុត្តិ ពាក្យឈប់ជាជម្រើស កំណត់ប្រវែងមិនកាត់ពាក្យ និងសញ្ញាបំបែករបស់អ្នក។ មួយ slug ក្នុងមួយបន្ទាត់។",
    ],
    use: ["Use it for blog titles, product names and category names, in bulk.", "ប្រើសម្រាប់ចំណងជើងប្លុក ឈ្មោះផលិតផល និងឈ្មោះប្រភេទ ជាបណ្តុំ។"],
    lim: [
      "Transliteration covers Latin accents plus a small Cyrillic and Greek table; other scripts (Khmer, Chinese, Arabic) are dropped unless 'Keep Unicode' is on, in which case letters stay and browsers show them while the address is sent percent-encoded.",
      "ការបកប្រែគ្របដណ្តប់សញ្ញាសម្គាល់ឡាតាំង និងតារាង Cyrillic និង Greek តូច៖ ស្គ្រីបផ្សេង (ខ្មែរ ចិន អារ៉ាប់) ត្រូវលុប លុះត្រាតែបើ 'រក្សា Unicode' ដែលអក្សរនៅដដែល ហើយកម្មវិធីរុករកបង្ហាញវា ខណៈអាសយដ្ឋានត្រូវបានផ្ញើជា percent-encoded។",
    ],
    opts: [
      tx("separator", "-", ["Character between words.", "តួអក្សរចន្លោះពាក្យ។"]),
      bo("lowercase", true, ["Convert to lowercase.", "បំប្លែងជាអក្សរតូច។"]),
      nu("maxLength", 60, 0, 200, [
        "Maximum slug length (0 means no limit); cuts at a word boundary.",
        "ប្រវែង slug អតិបរមា (0 មានន័យថាគ្មានដែនកំណត់)៖ កាត់នៅព្រំដែនពាក្យ។",
      ]),
      bo("removeStopwords", false, ["Remove English stop words (the, and, of, ...).", "លុបពាក្យឈប់អង់គ្លេស (the and of ...)។"]),
      bo("keepUnicode", false, ["Keep letters of any script instead of dropping them.", "រក្សាអក្សរនៃស្គ្រីបណាមួយ ជំនួសឱ្យការលុប។"]),
    ],
    s: [
      { input: "10 Best Café Résumé Tips & Tricks for 2025!" },
      { input: "The Quick Brown Fox and the Lazy Dog\nПривет мир", removeStopwords: true, separator: "_", maxLength: 20 },
    ],
    rel: ["seo-friendly-url-checker", "url-keyword-extractor", "url-readability-checker"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const opt = {
        separator: o.str("separator", "-") ?? "-",
        lowercase: o.bool("lowercase", true),
        maxLength: o.int("maxLength", 60, 0, 200),
        removeStopwords: o.bool("removeStopwords"),
        keepUnicode: o.bool("keepUnicode"),
        transliterate: true,
      };
      return out(
        readLines(text)
          .map((l) => slugify(l, opt))
          .join("\n"),
        "slugs.txt",
      );
    },
  }),
  "url-keyword-extractor": mk({
    kh: "កម្មវិធីស្រង់ពាក្យគន្លឹះពី URL",
    ov: [
      "Splits URL paths into words (hyphens, underscores, camelCase, file extensions removed), drops stop words and numbers on request, and counts how often each word appears across the list.",
      "បំបែកផ្លូវ URL ទៅជាពាក្យ (សញ្ញាសហសម្ព័ន្ធ underscore camelCase ផ្នែកបន្ថែមឯកសារត្រូវលុប) លុបពាក្យឈប់ និងលេខតាមការស្នើ ហើយរាប់ចំនួនពាក្យនីមួយៗក្នុងបញ្ជី។",
    ],
    use: [
      "Use it to see which topics a site or section targets in its addresses.",
      "ប្រើដើម្បីមើលប្រធានបទដែលគេហទំព័រ ឬផ្នែកគោលដៅក្នុងអាសយដ្ឋានរបស់វា។",
    ],
    lim: [GUIDE[0], GUIDE[1]],
    opts: [
      bo("removeStopwords", true, ["Drop English stop words.", "លុបពាក្យឈប់អង់គ្លេស។"]),
      bo("removeNumbers", true, ["Drop words that are only digits.", "លុបពាក្យដែលជាលេខតែប៉ុណ្ណោះ។"]),
      nu("minLength", 2, 1, 20, ["Shortest word to keep.", "ពាក្យខ្លីបំផុតត្រូវរក្សា។"]),
      bo("includeHost", false, ["Also use the host name's labels.", "ប្រើស្លាកឈ្មោះ host ផងដែរ។"]),
    ],
    s: [
      { input: "https://example.com/blog/how-to-bake-sourdough-bread\nhttps://example.com/blog/sourdough-starter-guide" },
      { input: "https://shop.test/Men/RunningShoes/42.html", includeHost: true },
    ],
    rel: ["url-keyword-analyzer", "seo-slug-generator", "url-readability-checker"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const stop = o.bool("removeStopwords", true);
      const nums = o.bool("removeNumbers", true);
      const min = o.int("minLength", 2, 1, 20);
      const all: string[] = [];
      const per = readLines(text, false).map((l) => {
        const u = parseWeb(l);
        const words = u
          ? [
              ...(o.bool("includeHost")
                ? u.hostname
                    .split(".")
                    .slice(0, -1)
                    .flatMap((x) => x.split("-"))
                : []),
              ...pathWords(u.pathname),
            ]
          : [];
        const kept = words
          .map((w) => w.toLowerCase())
          .filter((w) => w.length >= min && !(stop && STOPWORDS.has(w)) && !(nums && /^\d+$/.test(w)));
        all.push(...kept);
        return { url: u?.href ?? clip(l, 100), keywords: kept };
      });
      return { urls: per.length, uniqueKeywords: new Set(all).size, topKeywords: tally(all).slice(0, 100), perUrl: per.slice(0, 1000) };
    },
  }),
  "url-keyword-analyzer": mk({
    kh: "កម្មវិធីវិភាគពាក្យគន្លឹះក្នុង URL",
    ov: [
      "Checks whether your target keyword appears in the host, the path and the last segment, where it sits, how often it repeats and whether the URL looks stuffed.",
      "ពិនិត្យថាពាក្យគន្លឹះគោលដៅរបស់អ្នកលេចឡើងក្នុង host ផ្លូវ និងផ្នែកចុងក្រោយឬទេ ទីតាំងរបស់វា ចំនួនដងដែលបន្ទារ និងថា URL មើលទៅដូចបានដាក់ពាក្យច្រើនពេកឬទេ។",
    ],
    use: [
      "Use it to confirm each page URL contains its primary keyword once and clearly.",
      "ប្រើដើម្បីបញ្ជាក់ថា URL ទំព័រនីមួយៗមានពាក្យគន្លឹះចម្បងម្តងច្បាស់លាស់។",
    ],
    lim: GUIDE,
    opts: [
      tx("keyword", "", [
        "Target keyword or phrase (words may be joined by spaces or hyphens).",
        "ពាក្យគន្លឹះ ឬឃ្លាគោលដៅ (ពាក្យអាចភ្ជាប់ដោយចន្លោះ ឬសញ្ញាសហសម្ព័ន្ធ)។",
      ]),
    ],
    s: [
      { input: "https://example.com/sourdough-bread-recipe", keyword: "sourdough bread" },
      { input: "https://bread.test/bread/bread-bread-recipes\nhttps://example.com/cakes", keyword: "bread" },
    ],
    rel: ["url-keyword-extractor", "seo-url-analyzer", "url-length-seo-checker"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const kw = (o.str("keyword", "") ?? "")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
      if (!kw.length) fail("bNeedKeyword");
      return perLine(
        text,
        (l) => {
          const u = parseWeb(l);
          if (!u) return { url: clip(l, 100), error: "not a valid URL" };
          const host = u.hostname.toLowerCase();
          const words = pathWords(u.pathname).map((w) => w.toLowerCase());
          const has = (ws: string[]) => kw.every((k) => ws.includes(k));
          const last = pathWords(u.pathname.split("/").filter(Boolean).pop() ?? "").map((w) => w.toLowerCase());
          const count = words.filter((w) => kw.includes(w)).length;
          const pos = words.findIndex((w) => w === kw[0]);
          return {
            url: u.href,
            inHost: kw.every((k) => host.includes(k)),
            inPath: has(words),
            inLastSegment: has(last),
            position: pos < 0 ? null : pos + 1,
            ofWords: words.length,
            keywordWordRepeats: count,
            stuffed: count > kw.length * 2,
            advice: !has(words) ? "keyword not in the path" : count > kw.length * 2 ? "keyword repeated: use it once" : "keyword present",
          };
        },
        {},
        false,
      );
    },
  }),
  "url-readability-checker": mk({
    kh: "កម្មវិធីពិនិត្យភាពអាចអានបាននៃ URL",
    ov: [
      "Rates how readable and memorable a URL is for people: word count, average word length, ids and hashes, digits, camelCase, uppercase, encoded characters and long unbroken strings.",
      "វាយតម្លៃភាពអាចអាន និងងាយចងចាំនៃ URL សម្រាប់មនុស្ស៖ ចំនួនពាក្យ ប្រវែងពាក្យមធ្យម id និង hash លេខ camelCase អក្សរធំ តួអក្សរអ៊ិនកូដ និងខ្សែវែងមិនបំបែក។",
    ],
    use: [
      "Use it to find addresses that people cannot read aloud or recognize in a result list.",
      "ប្រើដើម្បីរកអាសយដ្ឋានដែលមនុស្សមិនអាចអានឮៗ ឬស្គាល់ក្នុងបញ្ជីលទ្ធផល។",
    ],
    lim: [
      "Readability is judged on Latin-style word separators (hyphens, slashes, camelCase); it has no dictionary, so it cannot tell whether unbroken text is real words, and it does not segment Khmer or Chinese text.",
      "ភាពអាចអានវិនិច្ឆ័យតាមសញ្ញាបំបែកបែបឡាតាំង (សញ្ញាសហសម្ព័ន្ធ slash camelCase) ហើយគ្មានវចនានុក្រម ដូច្នេះមិនអាចដឹងថាអត្ថបទមិនបំបែកជាពាក្យពិតឬទេ ហើយមិនបំបែកពាក្យអត្ថបទខ្មែរ ឬចិនទេ។",
    ],
    s: [
      { input: "https://example.com/blog/how-to-bake-bread" },
      { input: "https://example.com/p/3f9a1c7e2b4d8a6f0c1e5d7b9a2c4e6f?ref=ABCD1234" },
    ],
    rel: ["seo-url-analyzer", "url-keyword-extractor", "url-length-seo-checker"],
    refs: REFS,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (l) => {
          const u = parseWeb(l);
          if (!u) return { url: clip(l, 100), error: "not a valid URL" };
          const path = safeDecode(u.pathname);
          const segs = path.split("/").filter(Boolean);
          const words = pathWords(u.pathname);
          const issues: string[] = [];
          let score = 100;
          const pen = (n: number, msg: string) => {
            score -= n;
            issues.push(msg);
          };
          if (segs.some((s) => /^[0-9a-f]{16,}$/i.test(s))) pen(30, "contains a hash-like id");
          if (words.filter((w) => /^\d+$/.test(w)).length > 1) pen(10, "several numeric parts");
          if (/[A-Z]/.test(path)) pen(10, "uppercase letters");
          if (/[a-z][A-Z]/.test(path)) pen(10, "camelCase words");
          if (/%[0-9a-f]{2}/i.test(u.pathname) && !/[^\u0000-\u007f]/.test(path)) pen(10, "encoded characters");
          if (words.some((w) => w.length > 20)) pen(15, "very long unbroken word");
          if (segs.length > 5) pen(10, "many path levels");
          if (u.search.length > 30) pen(10, "long query string");
          if (words.length === 0 && u.pathname !== "/") pen(25, "no readable words");
          const avg = words.length ? Math.round((words.reduce((s, w) => s + w.length, 0) / words.length) * 10) / 10 : 0;
          return {
            url: u.href,
            readabilityScore: Math.max(0, score),
            words: words.length,
            averageWordLength: avg,
            issues,
            level: score >= 80 ? "easy to read" : score >= 50 ? "acceptable" : "hard to read",
          };
        },
        {},
        false,
      ),
  }),
  "url-length-seo-checker": mk({
    kh: "កម្មវិធីពិនិត្យប្រវែង URL សម្រាប់ SEO",
    ov: [
      "Measures total, path, query and longest-segment length (characters and UTF-8 bytes) against 75, 100, 115 and 2,000 character thresholds and the 2,083 character Internet Explorer limit.",
      "វាស់ប្រវែងសរុប ផ្លូវ query និងផ្នែកវែងបំផុត (តួអក្សរ និង UTF-8 byte) ធៀបនឹងកម្រិត ៧៥ ១០០ ១១៥ និង ២,០០០ តួអក្សរ និងដែនកំណត់ Internet Explorer ២,០៨៣ តួអក្សរ។",
    ],
    use: [
      "Use it to find URLs that are too long to display, share or crawl comfortably.",
      "ប្រើដើម្បីរក URL ដែលវែងពេកក្នុងការបង្ហាញ ចែករំលែក ឬ crawl។",
    ],
    lim: [
      "The thresholds are common rules of thumb, not search engine limits (browsers and servers accept far longer URLs, commonly 8,000 or more). Length is counted on the percent-encoded address the browser sends.",
      "កម្រិតជាក្បួនទូទៅ មិនមែនដែនកំណត់ម៉ាស៊ីនស្វែងរកទេ (កម្មវិធីរុករក និងម៉ាស៊ីនមេទទួលយក URL វែងជាងនេះច្រើន ជាធម្មតា ៨,០០០ ឬលើសនេះ)។ ប្រវែងរាប់លើអាសយដ្ឋាន percent-encoded ដែលកម្មវិធីរុករកផ្ញើ។",
    ],
    s: [
      {
        input:
          "https://example.com/very/long/path/with/many/words/that/keeps/going/on/and/on/for/a/while?utm_source=newsletter&utm_medium=email",
      },
      { input: "https://example.com/\nhttps://ខ្មែរ.test/ទំព័រ" },
    ],
    rel: ["seo-url-analyzer", "url-depth-analyzer", "url-readability-checker"],
    refs: REFS,
    run: (_o: Opts, text: string) =>
      perLine(
        text,
        (l) => {
          const u = parseWeb(l);
          const s = u?.href ?? l;
          const bytes = new TextEncoder().encode(l).length;
          const segs = (u?.pathname ?? "").split("/").filter(Boolean);
          return {
            url: clip(s, 150),
            characters: s.length,
            utf8BytesOfInput: bytes,
            path: u?.pathname.length ?? 0,
            query: u?.search.length ?? 0,
            longestSegment: Math.max(0, ...segs.map((x) => x.length)),
            within75: s.length <= 75,
            within100: s.length <= 100,
            within115: s.length <= 115,
            within2000: s.length <= 2000,
            withinIe2083: s.length <= 2083,
            rating: s.length <= 75 ? "short" : s.length <= 115 ? "fine" : s.length <= 2000 ? "long" : "too long",
          };
        },
        {},
        false,
      ),
  }),
  "url-depth-analyzer": mk({
    kh: "កម្មវិធីវិភាគជម្រៅ URL",
    ov: [
      "Counts path levels, subdomain levels and clicks-from-root hints for each URL, then shows the depth distribution and the deepest addresses of the whole list.",
      "រាប់កម្រិតផ្លូវ កម្រិតដែនរង និងតម្រុយចុចពីមូលដ្ឋាន សម្រាប់ URL នីមួយៗ បន្ទាប់មកបង្ហាញការចែកចាយជម្រៅ និងអាសយដ្ឋានជ្រៅបំផុតនៃបញ្ជីទាំងមូល។",
    ],
    use: [
      "Use it to audit site structure: deep pages are harder for crawlers and visitors to reach.",
      "ប្រើដើម្បីត្រួតពិនិត្យរចនាសម្ព័ន្ធគេហទំព័រ៖ ទំព័រជ្រៅពិបាកឱ្យ crawler និងអ្នកទស្សនាទៅដល់។",
    ],
    lim: [
      "URL depth is not click depth: a deep path can be linked from the home page, and a shallow one can be buried. Subdomain levels are counted by dots, without the public suffix list.",
      "ជម្រៅ URL មិនដូចជម្រៅចុចទេ៖ ផ្លូវជ្រៅអាចភ្ជាប់ពីទំព័រដើម ហើយផ្លូវរាក់អាចត្រូវកប់។ កម្រិតដែនរងរាប់តាមចំនុច ដោយគ្មានបញ្ជី public suffix។",
    ],
    opts: [nu("recommendedMax", 4, 1, 20, ["Path depth above which a URL is flagged.", "ជម្រៅផ្លូវដែលលើសនេះ URL ត្រូវបានចង្អុល។"])],
    s: [
      { input: "https://example.com/a/b/c/d/e/page\nhttps://example.com/blog/post\nhttps://example.com/" },
      { input: "https://blog.eu.example.com/2025/01/post", recommendedMax: 2 },
    ],
    rel: ["seo-url-analyzer", "url-structure-seo-checker", "url-length-seo-checker"],
    refs: REFS,
    run: (o: Opts, text: string) => {
      const max = o.int("recommendedMax", 4, 1, 20);
      const rows = readLines(text, false).map((l) => {
        const u = parseWeb(l);
        if (!u) return { url: clip(l, 100), depth: -1, subdomainLevels: 0, flagged: false };
        const depth = u.pathname.split("/").filter(Boolean).length;
        return { url: u.href, depth, subdomainLevels: Math.max(0, u.hostname.split(".").length - 2), flagged: depth > max };
      });
      const valid = rows.filter((r) => r.depth >= 0);
      return {
        urls: rows.length,
        invalid: rows.length - valid.length,
        averageDepth: valid.length ? Math.round((valid.reduce((s, r) => s + r.depth, 0) / valid.length) * 100) / 100 : 0,
        maxDepth: Math.max(0, ...valid.map((r) => r.depth)),
        flagged: valid.filter((r) => r.flagged).length,
        distribution: tally(valid.map((r) => String(r.depth))).sort((a, b) => Number(a.value) - Number(b.value)),
        deepest: [...valid].sort((a, b) => b.depth - a.depth).slice(0, 20),
        results: rows.length <= 1000 ? rows : undefined,
      };
    },
  }),
  "url-structure-seo-checker": mk({
    kh: "កម្មវិធីពិនិត្យរចនាសម្ព័ន្ធ URL សម្រាប់ SEO",
    ov: [
      "Checks a whole list of URLs for structural consistency: mixed HTTP and HTTPS, www and non-www, trailing slash styles, uppercase paths, file extensions, query parameters and the share of each.",
      "ពិនិត្យបញ្ជី URL ទាំងមូលអំពីភាពស៊ីសង្វាក់នៃរចនាសម្ព័ន្ធ៖ HTTP និង HTTPS លាយ www និងគ្មាន www រចនាប័ទ្ម slash ចុង ផ្លូវអក្សរធំ ផ្នែកបន្ថែមឯកសារ ប៉ារ៉ាម៉ែត្រ query និងសមាមាត្ររបស់វា។",
    ],
    use: [
      "Use it on a crawl export or sitemap to find inconsistent URL conventions to fix with redirects.",
      "ប្រើលើការនាំចេញ crawl ឬ sitemap ដើម្បីរកអនុសញ្ញា URL មិនស៊ីសង្វាក់ដែលត្រូវកែដោយ redirect។",
    ],
    lim: GUIDE,
    s: [
      { input: "https://example.com/a/\nhttp://example.com/b\nhttps://www.example.com/C.html\nhttps://example.com/d?x=1" },
      { input: "https://example.com/a/\nhttps://example.com/b/" },
    ],
    rel: ["seo-url-analyzer", "duplicate-url-detector", "url-depth-analyzer"],
    refs: REFS,
    run: (_o: Opts, text: string) => {
      const us = readLines(text, false)
        .map((l) => parseWeb(l))
        .filter((u): u is URL => u !== null);
      const n = us.length;
      if (!n) fail("bEmptyInput");
      const share = (f: (u: URL) => boolean) => ({
        count: us.filter(f).length,
        percent: Math.round((us.filter(f).length / n) * 1000) / 10,
      });
      const findings: string[] = [];
      const mix = (name: string, a: ReturnType<typeof share>) => {
        if (a.count > 0 && a.count < n) findings.push(`${name}: ${a.count} of ${n} differ`);
      };
      const metrics = {
        https: share((u) => u.protocol === "https:"),
        www: share((u) => u.hostname.startsWith("www.")),
        trailingSlash: share((u) => u.pathname.length > 1 && u.pathname.endsWith("/")),
        uppercasePath: share((u) => u.pathname !== u.pathname.toLowerCase()),
        fileExtension: share((u) => /\.[a-z0-9]{2,5}$/i.test(u.pathname)),
        queryString: share((u) => u.search !== ""),
        underscores: share((u) => u.pathname.includes("_")),
      };
      for (const k of ["https", "www", "trailingSlash"] as const) mix(k, metrics[k]);
      if (metrics.uppercasePath.count) findings.push(`${metrics.uppercasePath.count} URL(s) have uppercase letters in the path`);
      if (new Set(us.map((u) => u.hostname)).size > 1) findings.push(`${new Set(us.map((u) => u.hostname)).size} different hosts`);
      return {
        urls: n,
        metrics,
        findings,
        advice: findings.length
          ? "Pick one convention for each item above and redirect the others to it."
          : "The list follows one consistent structure.",
      };
    },
  }),
};

// ------------------------------------------------------------------------------------------------- canonical
const canonicalOpt = (name: string, desc: Pair) => tx(name, "", desc);

Object.assign(seoTools, {
  "canonical-tag-generator": mk({
    kh: "កម្មវិធីបង្កើតស្លាក canonical",
    ov: [
      "Builds the canonical link tag, the HTTP Link header and the sitemap-friendly form for each URL, after optional cleanup: force HTTPS, remove www, drop tracking parameters, remove fragments and set a trailing slash style.",
      "បង្កើតស្លាក canonical តំណ HTTP Link header និងទម្រង់សមស្របសម្រាប់ sitemap សម្រាប់ URL នីមួយៗ បន្ទាប់ពីសម្អាតតាមជម្រើស៖ បង្ខំ HTTPS លុប www លុបប៉ារ៉ាម៉ែត្រតាមដាន លុប fragment និងកំណត់ស្ទីល slash ចុង។",
    ],
    use: [
      "Use it to produce the canonical tag for pages that have parameter or duplicate variants.",
      "ប្រើដើម្បីបង្កើតស្លាក canonical សម្រាប់ទំព័រដែលមានវ៉ារ្យ៉ង់ប៉ារ៉ាម៉ែត្រ ឬស្ទួន។",
    ],
    lim: [
      "Generates markup only: a canonical is a hint that search engines may ignore, and it must point to a page that returns 200 and is not blocked by robots.txt or noindex; this tool cannot check that.",
      "បង្កើតតែ markup៖ canonical ជាតម្រុយដែលម៉ាស៊ីនស្វែងរកអាចមិនអើពើ ហើយត្រូវចង្អុលទៅទំព័រដែលឆ្លើយ 200 និងមិនត្រូវបានរារាំងដោយ robots.txt ឬ noindex ដែលឧបករណ៍នេះមិនអាចពិនិត្យបាន។",
    ],
    opts: [
      se("format", ["html", "header", "both"], "both", [
        "Output html tag, HTTP Link header, or both.",
        "លទ្ធផលស្លាក html HTTP Link header ឬទាំងពីរ។",
      ]),
      bo("forceHttps", true, ["Use https in the canonical.", "ប្រើ https ក្នុង canonical។"]),
      se("www", ["keep", "add", "remove"], "keep", ["Host prefix handling.", "ការគ្រប់គ្រងបុព្វបទ host។"]),
      bo("removeTracking", true, ["Drop tracking parameters (utm_, gclid, fbclid, ...).", "លុបប៉ារ៉ាម៉ែត្រតាមដាន (utm_ gclid fbclid ...)។"]),
      bo("removeQuery", false, ["Drop the whole query string.", "លុប query string ទាំងមូល។"]),
      se("trailingSlash", ["keep", "add", "remove"], "keep", ["Trailing slash style.", "ស្ទីល slash ចុង។"]),
      bo("lowercasePath", false, [
        "Lowercase the path (only if your server treats paths case-insensitively).",
        "ធ្វើផ្លូវជាអក្សរតូច (តែប្រសិនបើម៉ាស៊ីនមេមិនប្រកាន់អក្សរធំតូច)។",
      ]),
    ],
    s: [
      { input: "http://www.example.com/Shoes/?utm_source=x&color=red#top", removeTracking: true },
      { input: "https://example.com/a/index.html", format: "html", trailingSlash: "remove", www: "add" },
    ],
    rel: ["canonical-tag-extractor", "duplicate-url-detector", "seo-url-analyzer"],
    refs: ["google-canonical", "rfc8288", "rfc3986"],
    run: async (o: Opts, text: string) => {
      const { isTrackingParam } = await import("../core/normalize");
      const fmt = o.choice("format", ["html", "header", "both"] as const, "both");
      const lines = readLines(text, false).map((l) => {
        const u = parseWeb(l);
        if (!u) return `<!-- invalid URL: ${clip(l, 60).replace(/-->/g, "")} -->`;
        if (o.bool("forceHttps", true) && u.protocol === "http:") u.protocol = "https:";
        const www = o.choice("www", ["keep", "add", "remove"] as const, "keep");
        if (www === "remove") u.hostname = u.hostname.replace(/^www\./, "");
        if (www === "add" && !u.hostname.startsWith("www.") && u.hostname.split(".").length === 2) u.hostname = `www.${u.hostname}`;
        if (o.bool("removeQuery")) u.search = "";
        else if (o.bool("removeTracking", true))
          for (const k of [...u.searchParams.keys()]) if (isTrackingParam(k)) u.searchParams.delete(k);
        u.hash = "";
        if (o.bool("lowercasePath")) u.pathname = u.pathname.toLowerCase();
        const ts = o.choice("trailingSlash", ["keep", "add", "remove"] as const, "keep");
        if (ts === "remove" && u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
        if (ts === "add" && !u.pathname.endsWith("/") && !/\.[a-z0-9]{2,5}$/i.test(u.pathname)) u.pathname += "/";
        const href = u.href;
        const esc = href.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
        const html = `<link rel="canonical" href="${esc}">`;
        const header = `Link: <${href}>; rel="canonical"`;
        return fmt === "html" ? html : fmt === "header" ? header : `${html}\n${header}`;
      });
      return out(lines.join("\n"), "canonical.html", {}, "text/html");
    },
  }),
  "canonical-tag-extractor": mk({
    kh: "កម្មវិធីស្រង់ស្លាក canonical",
    ov: [
      "Reads HTML (parsed in an inert document, nothing runs) and HTTP Link header lines, and lists every rel=canonical, og:url and AMP link with location, resolved URL, and problems such as several canonicals, canonical in the body, relative values or a mismatch with the page URL.",
      "អាន HTML (ញែកក្នុងឯកសារស្ងៀម គ្មានអ្វីដំណើរការ) និងបន្ទាត់ HTTP Link header ហើយរាយ rel=canonical og:url និងតំណ AMP ជាមួយទីតាំង URL ដែលបានដោះស្រាយ និងបញ្ហាដូចជា canonical ច្រើន canonical ក្នុងតួ តម្លៃធៀប ឬមិនត្រូវនឹង URL ទំព័រ។",
    ],
    use: [
      "Use it to audit page source you pasted from view-source or a crawler export.",
      "ប្រើដើម្បីត្រួតពិនិត្យប្រភពទំព័រដែលអ្នកបិទភ្ជាប់ពី view-source ឬការនាំចេញ crawler។",
    ],
    lim: [
      "Works on the pasted text only: it does not fetch the page, run JavaScript (a canonical injected by scripts is not seen) or check redirects. Header lines must be pasted as 'Link: <url>; rel=\"canonical\"'.",
      "ដំណើរការលើអត្ថបទដែលបានបិទភ្ជាប់តែប៉ុណ្ណោះ៖ មិនទាញយកទំព័រ មិនដំណើរការ JavaScript (canonical ដែលបញ្ចូលដោយស្គ្រីបមិនឃើញ) ឬពិនិត្យ redirect ទេ។ បន្ទាត់ header ត្រូវបិទភ្ជាប់ជា 'Link: <url>; rel=\"canonical\"'។",
    ],
    opts: [
      canonicalOpt("pageUrl", [
        "The page's own URL, used to resolve relative values and to detect a mismatch.",
        "URL ផ្ទាល់របស់ទំព័រ ប្រើដើម្បីដោះស្រាយតម្លៃធៀប និងរកការមិនត្រូវគ្នា។",
      ]),
    ],
    s: [
      {
        input:
          '<html><head><link rel="canonical" href="/shoes/"><meta property="og:url" content="https://example.com/shoes/"></head><body></body></html>',
        pageUrl: "https://example.com/shoes/?color=red",
      },
      {
        input:
          'Link: <https://example.com/a>; rel="canonical"\n<link rel="canonical" href="https://example.com/b">\n<link rel="canonical" href="https://example.com/c">',
      },
    ],
    rel: ["canonical-tag-generator", "duplicate-url-detector", "hreflang-url-validator"],
    refs: ["google-canonical", "rfc8288", "whatwg-url"],
    run: (o: Opts, text: string) => {
      const page = o.str("pageUrl", "") || null;
      const found: Record<string, unknown>[] = [];
      const add = (source: string, value: string, where: string) =>
        found.push({
          source,
          declared: value,
          resolved: resolve(value, page),
          location: where,
          relative: !/^[a-z][a-z0-9+.-]*:/i.test(value),
        });
      for (const line of text.split(/\r?\n/)) {
        const m = /^\s*link\s*:\s*(.+)$/i.exec(line);
        if (!m) continue;
        for (const part of m[1].split(/,(?=\s*<)/)) {
          const lm = /<([^>]+)>(.*)/.exec(part.trim());
          if (lm && /rel\s*=\s*"?[^";]*\bcanonical\b/i.test(lm[2])) add("http-header", lm[1], "header");
        }
      }
      const doc = parseHtml(text);
      for (const el of doc.querySelectorAll("link[rel]")) {
        const rel = (el.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
        const href = el.getAttribute("href") ?? "";
        if (rel.includes("canonical")) add("link-canonical", href, el.closest("head") ? "head" : "body");
        else if (rel.includes("amphtml")) add("amphtml", href, "head");
      }
      const og = doc.querySelector('meta[property="og:url"]')?.getAttribute("content");
      if (og) add("og:url", og, "head");
      const canon = found.filter((f) => f.source === "link-canonical" || f.source === "http-header");
      const problems: string[] = [];
      const distinct = new Set(canon.map((c) => c.resolved ?? c.declared));
      if (canon.length === 0) problems.push("no canonical found");
      if (distinct.size > 1) problems.push("several different canonical URLs: search engines may ignore all of them");
      else if (canon.length > 1) problems.push("the same canonical is declared more than once");
      if (canon.some((c) => c.location === "body")) problems.push("canonical link in the body: only the head is valid");
      if (canon.some((c) => c.relative)) problems.push("relative canonical URL: an absolute URL is recommended");
      if (canon.some((c) => c.declared === "")) problems.push("empty canonical href");
      if (page && canon[0]?.resolved && new URL(page).href.split("#")[0] !== canon[0].resolved)
        problems.push("canonical differs from the page URL (fine for duplicates, check it is intended)");
      return { canonicalCount: canon.length, found, problems };
    },
  }),
});

// ------------------------------------------------------------------------------------------------- duplicates
const DUP_OPTS = [
  bo("ignoreScheme", true, ["Treat http and https as the same.", "ចាត់ http និង https ជាដូចគ្នា។"]),
  bo("ignoreWww", true, ["Treat www and non-www as the same.", "ចាត់ www និងគ្មាន www ជាដូចគ្នា។"]),
  bo("ignoreCase", true, ["Compare paths without case (only if your server does).", "ប្រៀបធៀបផ្លូវមិនប្រកាន់អក្សរធំតូច (តែប្រសិនបើម៉ាស៊ីនមេធ្វើដូច្នេះ)។"]),
  bo("ignoreTrailingSlash", true, ["Treat /a and /a/ as the same.", "ចាត់ /a និង /a/ ជាដូចគ្នា។"]),
  bo("ignoreTracking", true, ["Ignore tracking parameters.", "មិនអើពើប៉ារ៉ាម៉ែត្រតាមដាន។"]),
  bo("sortParams", true, ["Ignore parameter order.", "មិនអើពើលំដាប់ប៉ារ៉ាម៉ែត្រ។"]),
  bo("ignoreIndex", true, ["Treat /index.html and /index.php as /.", "ចាត់ /index.html និង /index.php ជា /។"]),
  bo("ignoreFragment", true, ["Ignore #fragments.", "មិនអើពើ #fragment។"]),
];

async function dupKeys(lines: string[], o: Opts): Promise<{ key: string; reasons: string[] }[]> {
  const { isTrackingParam } = await import("../core/normalize");
  return lines.map((l) => {
    const u = parseWeb(l);
    if (!u) return { key: `invalid:${l}`, reasons: ["not parseable"] };
    const reasons: string[] = [];
    const host = o.bool("ignoreWww", true) ? u.hostname.replace(/^www\./, "") : u.hostname;
    if (host !== u.hostname) reasons.push("www");
    let path = u.pathname;
    if (o.bool("ignoreIndex", true)) path = path.replace(/\/index\.(html?|php|aspx?|jsp)$/i, "/");
    if (path !== u.pathname) reasons.push("index file");
    if (o.bool("ignoreCase", true) && path !== path.toLowerCase()) reasons.push("case");
    if (o.bool("ignoreCase", true)) path = path.toLowerCase();
    if (o.bool("ignoreTrailingSlash", true) && path.length > 1 && path.endsWith("/")) {
      path = path.replace(/\/+$/, "");
      reasons.push("trailing slash");
    }
    const params = [...u.searchParams.entries()].filter(([k]) => !(o.bool("ignoreTracking", true) && isTrackingParam(k)));
    if (params.length !== [...u.searchParams].length) reasons.push("tracking parameters");
    if (o.bool("sortParams", true)) params.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
    const scheme = o.bool("ignoreScheme", true) ? "" : u.protocol;
    if (o.bool("ignoreScheme", true) && u.protocol === "http:") reasons.push("http");
    const key = `${scheme}//${host}${u.port && !["80", "443"].includes(u.port) ? `:${u.port}` : ""}${path}${params.length ? `?${params.map(([k, v]) => `${k}=${v}`).join("&")}` : ""}${o.bool("ignoreFragment", true) ? "" : u.hash}`;
    return { key, reasons };
  });
}

Object.assign(seoTools, {
  "duplicate-url-detector": mk({
    kh: "កម្មវិធីរកឃើញ URL ស្ទួន",
    ov: [
      "Groups URLs that are the same address written differently (scheme, www, case, trailing slash, index file, tracking parameters, parameter order, fragment) and shows which variant to keep and why the others match.",
      "ដាក់ក្រុម URL ដែលជាអាសយដ្ឋានដូចគ្នាតែសរសេរខុសគ្នា (scheme www អក្សរធំតូច slash ចុង ឯកសារ index ប៉ារ៉ាម៉ែត្រតាមដាន លំដាប់ប៉ារ៉ាម៉ែត្រ fragment) ហើយបង្ហាញវ៉ារ្យ៉ង់ណាត្រូវរក្សា និងហេតុអ្វីបានជាផ្សេងទៀតត្រូវគ្នា។",
    ],
    use: [
      "Use it on crawl exports and sitemaps to find duplicates to consolidate with redirects or canonicals.",
      "ប្រើលើការនាំចេញ crawl និង sitemap ដើម្បីរកស្ទួនត្រូវបូកបញ្ចូលដោយ redirect ឬ canonical។",
    ],
    lim: [
      "Compares address text only; two different URLs can still serve identical content and one URL can serve different content. Ignoring case or trailing slashes is only right if your server treats them as the same.",
      "ប្រៀបធៀបតែអត្ថបទអាសយដ្ឋាន៖ URL ខុសគ្នាពីរនៅតែអាចបម្រើមាតិកាដូចគ្នា ហើយ URL មួយអាចបម្រើមាតិកាផ្សេងគ្នា។ ការមិនអើពើអក្សរធំតូច ឬ slash ចុងត្រឹមត្រូវតែពេលម៉ាស៊ីនមេចាត់ទុកវាដូចគ្នា។",
    ],
    opts: DUP_OPTS,
    s: [
      { input: "https://example.com/a/\nhttp://www.example.com/A?utm_source=x\nhttps://example.com/b" },
      { input: "https://x.test/p?b=2&a=1\nhttps://x.test/p?a=1&b=2\nhttps://x.test/index.html\nhttps://x.test/", ignoreIndex: false },
    ],
    rel: ["duplicate-content-url-analyzer", "url-duplicate-finder", "canonical-tag-generator"],
    refs: ["google-canonical", "rfc3986"],
    run: async (o: Opts, text: string) => {
      const lines = readLines(text, false);
      const keys = await dupKeys(lines, o);
      const groups = new Map<string, { url: string; reasons: string[] }[]>();
      lines.forEach((l, i) => {
        const g = groups.get(keys[i].key) ?? [];
        g.push({ url: l, reasons: keys[i].reasons });
        groups.set(keys[i].key, g);
      });
      const dup = [...groups.entries()].filter(([, v]) => v.length > 1);
      return {
        urls: lines.length,
        uniqueAddresses: groups.size,
        duplicateGroups: dup.length,
        redundantUrls: lines.length - groups.size,
        groups: dup
          .slice(0, 2000)
          .map(([key, v]) => ({ normalized: key, keep: [...v].sort((a, b) => a.reasons.length - b.reasons.length)[0].url, variants: v })),
      };
    },
  }),
  "duplicate-content-url-analyzer": mk({
    kh: "កម្មវិធីវិភាគ URL មាតិកាស្ទួន",
    ov: [
      "Finds URLs that probably show the same page: tracking and session parameters, sort and filter parameters, print and AMP variants, pagination page 1, mobile subdomains, index files and case or slash variants, and labels each cause.",
      "រក URL ដែលប្រហែលបង្ហាញទំព័រដូចគ្នា៖ ប៉ារ៉ាម៉ែត្រតាមដាន និង session ប៉ារ៉ាម៉ែត្រតម្រៀប និងតម្រង វ៉ារ្យ៉ង់ print និង AMP ទំព័រទី ១ ដែនរងទូរស័ព្ទ ឯកសារ index និងវ៉ារ្យ៉ង់អក្សរធំតូច ឬ slash ហើយដាក់ស្លាកមូលហេតុនីមួយៗ។",
    ],
    use: [
      "Use it to prioritise which URL families need a canonical tag, a noindex or a parameter rule.",
      "ប្រើដើម្បីផ្តល់អាទិភាពថាក្រុម URL ណាត្រូវការស្លាក canonical noindex ឬច្បាប់ប៉ារ៉ាម៉ែត្រ។",
    ],
    lim: [
      "Heuristic grouping by URL pattern only: the page content is never fetched, so groups are candidates to verify, not proof of duplicate content. Parameters named like filters may really change the content.",
      "ការដាក់ក្រុមតាមលំនាំ URL តែប៉ុណ្ណោះ៖ មិនដែលទាញយកមាតិកាទំព័រ ដូច្នេះក្រុមជាបេក្ខភាពដើម្បីផ្ទៀងផ្ទាត់ មិនមែនភស្តុតាងនៃមាតិកាស្ទួនទេ។ ប៉ារ៉ាម៉ែត្រដែលមានឈ្មោះដូចតម្រងអាចផ្លាស់ប្តូរមាតិកាពិតប្រាកដ។",
    ],
    opts: [
      tx("ignoreParams", "sort,order,orderby,dir,view,limit,per_page,print,amp,sessionid,sid,phpsessid,ref", [
        "Parameter names that normally do not change the content, comma separated.",
        "ឈ្មោះប៉ារ៉ាម៉ែត្រដែលជាធម្មតាមិនផ្លាស់ប្តូរមាតិកា បំបែកដោយក្បៀស។",
      ]),
    ],
    s: [
      {
        input:
          "https://shop.test/shoes\nhttps://shop.test/shoes?sort=price\nhttps://shop.test/shoes?utm_source=a\nhttps://shop.test/shoes/amp\nhttps://m.shop.test/shoes\nhttps://shop.test/shoes?page=1",
      },
      { input: "https://x.test/a?print=1\nhttps://x.test/a" },
    ],
    rel: ["duplicate-url-detector", "canonical-tag-generator", "url-structure-seo-checker"],
    refs: ["google-canonical", "rfc3986"],
    run: async (o: Opts, text: string) => {
      const { isTrackingParam } = await import("../core/normalize");
      const ignore = new Set(
        (o.str("ignoreParams", "") ?? "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      );
      const lines = readLines(text, false);
      const groups = new Map<string, { url: string; causes: string[] }[]>();
      for (const l of lines) {
        const u = parseWeb(l);
        if (!u) continue;
        const causes: string[] = [];
        let host = u.hostname.toLowerCase();
        if (/^(www|m|mobile|amp)\./.test(host)) {
          causes.push(`${host.split(".")[0]} subdomain`);
          host = host.replace(/^(www|m|mobile|amp)\./, "");
        }
        let path = u.pathname
          .toLowerCase()
          .replace(/\/(amp|print)\/?$/, () => (causes.push("amp or print path"), "/"))
          .replace(/\/index\.[a-z]+$/, () => (causes.push("index file"), "/"));
        if (path.length > 1 && path.endsWith("/")) path = path.replace(/\/+$/, "");
        if (u.pathname !== u.pathname.toLowerCase()) causes.push("uppercase path");
        if (u.protocol === "http:") causes.push("http");
        const keep: string[] = [];
        for (const [k, v] of u.searchParams) {
          if (isTrackingParam(k)) causes.push(`tracking parameter ${k}`);
          else if (ignore.has(k.toLowerCase())) causes.push(`content-neutral parameter ${k}`);
          else if ((k === "page" || k === "p") && (v === "1" || v === "")) causes.push("page 1");
          else keep.push(`${k}=${v}`);
        }
        keep.sort();
        const key = `${host}${path}${keep.length ? `?${keep.join("&")}` : ""}`;
        const g = groups.get(key) ?? [];
        g.push({ url: l, causes: [...new Set(causes)] });
        groups.set(key, g);
      }
      const dup = [...groups.entries()].filter(([, v]) => v.length > 1);
      return {
        urls: lines.length,
        candidateGroups: dup.length,
        affectedUrls: dup.reduce((s, [, v]) => s + v.length, 0),
        groups: dup.slice(0, 1000).map(([key, v]) => ({ likelyPage: key, urls: v })),
        note: GUIDE[0],
      };
    },
  }),
});

// ------------------------------------------------------------------------------------------------- robots.txt
Object.assign(seoTools, {
  "robots-txt-url-rule-tester": mk({
    kh: "កម្មវិធីសាកល្បងក្បួន robots.txt លើ URL",
    ov: [
      "Tests URLs against a robots.txt following RFC 9309: picks the group by product token (falling back to *), applies Allow and Disallow with * and $, the longest matching rule wins and Allow wins a tie. Shows the winning rule and its line.",
      "សាកល្បង URL ទល់នឹង robots.txt តាម RFC 9309៖ ជ្រើសក្រុមតាម product token (ត្រឡប់ទៅ * ប្រសិនបើគ្មាន) អនុវត្ត Allow និង Disallow ជាមួយ * និង $ ក្បួនដែលត្រូវវែងបំផុតឈ្នះ ហើយ Allow ឈ្នះពេលស្មើ។ បង្ហាញក្បួនឈ្នះ និងបន្ទាត់របស់វា។",
    ],
    use: [
      "Use it before deploying robots.txt to confirm key pages stay crawlable and private paths are blocked.",
      "ប្រើមុនដាក់ robots.txt ដើម្បីបញ្ជាក់ថាទំព័រសំខាន់នៅ crawl បាន ហើយផ្លូវឯកជនត្រូវបានរារាំង។",
    ],
    lim: [
      "Implements RFC 9309 matching only; individual crawlers add behaviour (for example Google ignores Crawl-delay and Bing honours it) and robots.txt is a request to crawlers, not access control: blocked URLs can still be indexed from links and anyone can fetch them. Files over 500 KiB are cut as the RFC allows.",
      "អនុវត្តតែការផ្គូផ្គង RFC 9309៖ crawler នីមួយៗបន្ថែមឥរិយាបថ (ឧទាហរណ៍ Google មិនអើពើ Crawl-delay ហើយ Bing គោរព) ហើយ robots.txt ជាការស្នើសុំទៅ crawler មិនមែនការគ្រប់គ្រងការចូលប្រើទេ៖ URL ដែលត្រូវរារាំងនៅតែអាចត្រូវបានធ្វើលិបិក្រមពីតំណ ហើយអ្នកណាក៏អាចទាញយកបាន។ ឯកសារលើស ៥០០ KiB ត្រូវកាត់ដូច RFC អនុញ្ញាត។",
    ],
    opts: [
      ta("urls", [
        "URLs or paths to test, one per line (the query string counts in matching).",
        "URL ឬផ្លូវត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់ (query string រាប់ក្នុងការផ្គូផ្គង)។",
      ]),
      tx("userAgent", "Googlebot", [
        "Crawler name to test as; its product token picks the group.",
        "ឈ្មោះ crawler ត្រូវសាកល្បង product token របស់វាជ្រើសក្រុម។",
      ]),
    ],
    s: [
      {
        input: "User-agent: *\nDisallow: /private/\nAllow: /private/public.html\n\nUser-agent: Googlebot\nDisallow: /nogoogle/",
        urls: "/private/a.html\n/private/public.html\n/nogoogle/x\n/index.html",
        userAgent: "*",
      },
      {
        input: "User-agent: *\nDisallow: /*.php$\nDisallow: /fish\nAllow: /fish/ok\nSitemap: https://example.com/sitemap.xml",
        urls: "https://example.com/a.php\nhttps://example.com/a.php?x=1\n/fishing\n/fish/ok",
        userAgent: "Bingbot",
      },
    ],
    rel: ["sitemap-url-extractor", "seo-url-analyzer", "sitemap-url-filter"],
    refs: ["rfc9309", "google-sitemaps"],
    run: (o: Opts, text: string) => {
      const robots = parseRobots(text);
      const urls = (o.str("urls", "") ?? "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!urls.length) fail("bNeedUrls");
      const ua = o.str("userAgent", "*") ?? "*";
      const rows = urls.slice(0, 20000).map((l) => {
        let target = l;
        try {
          if (/^[a-z][a-z0-9+.-]*:\/\//i.test(l)) {
            const u = new URL(l);
            target = u.pathname + u.search;
          }
        } catch {
          return { url: clip(l, 100), error: "invalid URL" };
        }
        if (!target.startsWith("/")) target = `/${target}`;
        const v = check(robots, ua === "*" ? "*" : ua, target);
        return {
          url: clip(l, 100),
          allowed: v.allowed,
          decision: v.allowed ? "allowed" : "blocked",
          matchedRule: v.rule
            ? `${v.rule.type === "allow" ? "Allow" : "Disallow"}: ${v.rule.pattern}`
            : "no matching rule: allowed by default",
          line: v.rule?.line ?? null,
          group: v.group,
        };
      });
      return {
        userAgent: ua,
        productToken: productToken(ua) || "*",
        groups: robots.groups.length,
        sitemaps: robots.sitemaps,
        crawlDelay: check(robots, ua, "/").crawlDelay,
        truncated: robots.truncated,
        ignoredLines: robots.ignoredLines,
        allowed: rows.filter((r) => "allowed" in r && r.allowed).length,
        blocked: rows.filter((r) => "allowed" in r && !r.allowed).length,
        results: rows,
      };
    },
  }),
});

Object.assign(seoTools, seoGroupTools, seoMapTools);
