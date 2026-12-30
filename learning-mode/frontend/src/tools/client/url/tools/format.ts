/* URL Tools: formatting and normalization module, part 1 (formatter, normalizer, canonicalizer, cleaner, sanitizer, whitespace, slashes, dot segments,
 * default port, fragment). The remaining formatters are in format-more.ts. */
import { canonicalize, type CanonicalOpts } from "../core/build";
import { bo, limit, listOpt, mk, se, ta, tx, type UrlTool } from "../core/kit";
import { NORM_OFF, NORM_RFC, transform } from "../core/normalize";
import { parseUri, recomposeUri, removeDotSegments } from "../core/rfc3986";
import { out } from "../core/spec";
import { prettifyEscapes, readLines } from "../core/url-common";
import { opt, runNorm } from "./format-common";
import { formatMoreTools } from "./format-more";

const html = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const NOTE_EN =
  "The input may be absolute URLs, scheme-relative or relative references: unusual parts are left as written instead of being rewritten like a browser would.";
const NOTE_KH = "ទិន្នន័យអាចជា URL ពេញលេញ ឯកសារយោង scheme-relative ឬធៀប៖ ផ្នែកមិនធម្មតាត្រូវបានទុកដូចដែលសរសេរ ជំនួសឲ្យការសរសេរឡើងវិញដូចកម្មវិធីរុករក។";
const lim = (en: string, kh: string) => limit(`${en} ${NOTE_EN}`, `${kh} ${NOTE_KH}`, { bulk: true });
const dangerous = (s: string): boolean =>
  /^(?:javascript|data|vbscript):/i.test(s.replace(/[\s\u0000-\u001f\u007f\u200b-\u200f\ufeff]/g, ""));

// ------------------------------------------------------------------------------------------------- cleaner / sanitizer
function unwrap(raw: string): string {
  // Sentence punctuation after a wrapped URL ("<url>." or "\"url\",") would otherwise stop the unwrapping below.
  let s = raw.trim().replace(/(?<=[>")\]'`])[.,;:!?]+$/, "");
  const md = /^\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/.exec(s);
  if (md) s = md[1];
  s = s.replace(/^(?:url|link|href)\s*[:=]\s*/i, "");
  for (let i = 0; i < 3; i += 1) {
    const m = /^(?:<(.*)>|"(.*)"|'(.*)'|`(.*)`)$/.exec(s);
    if (!m) break;
    s = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
  }
  s = s.replace(/^href=["']?|["']?$/gi, (m) => (m.toLowerCase().startsWith("href") ? "" : m.replace(/["']/g, "")));
  for (;;) {
    const last = s.slice(-1);
    if (/[.,;:!?'"]/.test(last)) s = s.slice(0, -1);
    else if ((last === ")" && !s.includes("(")) || (last === "]" && !s.includes("[")) || (last === ">" && !s.includes("<")))
      s = s.slice(0, -1);
    else break;
  }
  return s;
}

const SPACES = /[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g;
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

export const formatTools: Record<string, UrlTool> = {
  ...formatMoreTools,
  "url-formatter": mk({
    kh: "កម្មវិធីរៀបចំទម្រង់ URL",
    ov: [
      "Formats URLs for a purpose: compact (tidy and lower-case scheme and host), readable (percent-encoded Unicode shown as text, Punycode shown as Unicode), multiline (one component per line) or ready-to-paste Markdown and HTML links.",
      "រៀបចំទម្រង់ URL តាមគោលបំណង៖ compact (សម្អាត និងប្តូរ scheme និងម៉ាស៊ីនជាអក្សរតូច) readable (Unicode ដែល percent-encode បង្ហាញជាអត្ថបទ Punycode បង្ហាញជា Unicode) multiline (មួយផ្នែកក្នុងមួយបន្ទាត់) ឬតំណ Markdown និង HTML ដែលរួចរាល់ដើម្បីបិទភ្ជាប់។",
    ],
    use: [
      "Use readable for documentation and reports, multiline to review a long link in a code review, and compact for storing links.",
      "ប្រើ readable សម្រាប់ឯកសារ និងរបាយការណ៍ multiline ដើម្បីពិនិត្យតំណវែងក្នុងការត្រួតពិនិត្យកូដ និង compact សម្រាប់រក្សាទុកតំណ។",
    ],
    lim: lim(
      "Readable output is for people only: it can contain spaces or characters that are not valid in a real URL, so do not use it as a link target. Characters that change the meaning (spaces, control and bidirectional characters) stay percent-encoded, and invalid UTF-8 escapes are left alone.",
      "លទ្ធផល readable សម្រាប់មនុស្សប៉ុណ្ណោះ៖ វាអាចមានចន្លោះ ឬតួអក្សរដែលមិនត្រឹមត្រូវក្នុង URL ពិត ដូច្នេះកុំប្រើជាគោលដៅតំណ។ តួអក្សរដែលផ្លាស់ប្តូរអត្ថន័យ (ចន្លោះ តួអក្សរបញ្ជា និងទិសដៅទ្វេ) នៅតែ percent-encode ហើយ escape UTF-8 មិនត្រឹមត្រូវត្រូវបានទុក។",
    ),
    opts: [
      se("layout", ["compact", "readable", "multiline", "markdown", "html"], "compact", "Output layout.", "ទម្រង់លទ្ធផល។"),
      ...opt("sortQuery"),
    ],
    s: [
      { input: "HTTP://Example.COM/caf%C3%A9/a%20b?z=1&a=2#top", layout: "readable" },
      { input: "https://example.com/search?q=url&lang=en&page=2#results", layout: "multiline" },
    ],
    rel: ["url-normalizer", "url-cleaner", "url-batch-formatter"],
    refs: ["rfc3986", "rfc3987", "whatwg-url"],
    run: (o, text) => {
      const layout = o.choice("layout", ["compact", "readable", "multiline", "markdown", "html"], "compact");
      const n = {
        ...NORM_OFF,
        lowerScheme: true,
        lowerHost: true,
        upperEscapes: true,
        sortQuery: o.bool("sortQuery", false),
        idn: layout === "readable" ? ("unicode" as const) : ("keep" as const),
      };
      const rows = readLines(text, true).map((l) => {
        const u = transform(l.replace(SPACES, ""), n).url;
        const pretty = prettifyEscapes(u);
        if (layout === "compact") return u;
        if (layout === "readable") return pretty;
        if (layout === "markdown")
          return `[${pretty
            .replace(/^[a-z]+:\/\//i, "")
            .replace(/\/$/, "")
            .replace(/[[\]]/g, "\\$&")}](${u.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
        if (layout === "html") return `<a href="${html(u)}">${html(pretty.replace(/^[a-z]+:\/\//i, "").replace(/\/$/, ""))}</a>`;
        const p = parseUri(u);
        const lines = [recomposeUri({ scheme: p.scheme, authority: p.authority, path: p.path })];
        if (p.query !== undefined) p.query.split("&").forEach((q, i) => lines.push(`  ${i === 0 ? "?" : "&"}${q}`));
        if (p.fragment !== undefined) lines.push(`  #${p.fragment}`);
        return lines.join("\n");
      });
      return out(rows.join("\n"), "urls.txt", { lines: rows.length });
    },
  }),
  "url-normalizer": mk({
    kh: "កម្មវិធីធ្វើឲ្យ URL ជាស្តង់ដារ",
    ov: [
      "Normalizes URLs following RFC 3986 section 6.2.2 and 6.2.3: lower-cases scheme and host, upper-cases escape hex, decodes escapes of unreserved characters, resolves dot segments, removes the default port and adds the root slash. More steps are optional.",
      "ធ្វើឲ្យ URL ជាស្តង់ដារតាម RFC 3986 ផ្នែក 6.2.2 និង 6.2.3៖ ប្តូរ scheme និងម៉ាស៊ីនជាអក្សរតូច ប្តូរ hex ក្នុង escape ជាអក្សរធំ ឌីកូដ escape នៃតួអក្សរ unreserved ដោះស្រាយផ្នែក dot លុបច្រកលំនាំដើម និងបន្ថែម slash ឫស។ ជំហានបន្ថែមជាជម្រើស។",
    ],
    use: [
      "Use it to deduplicate links, to compare URLs from different sources and to prepare keys for caches and indexes.",
      "ប្រើដើម្បីលុបតំណស្ទួន ប្រៀបធៀប URL ពីប្រភពផ្សេងគ្នា និងរៀបចំគន្លឹះសម្រាប់ឃ្លាំងសម្ងាត់ និងសន្ទស្សន៍។",
    ],
    lim: lim(
      "Normalization finds URLs that are equivalent by syntax; it cannot prove that two different URLs return the same content. Steps such as trailing-slash policy, www and query sorting are not part of RFC 3986 and can change meaning on a server that treats them differently, so they are off unless you choose them.",
      "ការធ្វើឲ្យជាស្តង់ដាររក URL ដែលសមមូលតាមវាក្យសម្ព័ន្ធ; វាមិនអាចបញ្ជាក់ថា URL ខុសគ្នាពីរត្រឡប់មាតិកាដូចគ្នាទេ។ ជំហានដូចគោលការណ៍ slash ចុង www និងការតម្រៀប query មិនមែនជាផ្នែកនៃ RFC 3986 ទេ ហើយអាចផ្លាស់ប្តូរអត្ថន័យលើម៉ាស៊ីនបម្រើដែលចាត់ទុកវាខុសគ្នា ដូច្នេះវាបិទ លុះត្រាតែអ្នកជ្រើស។",
    ),
    opts: opt(
      "lowerScheme",
      "lowerHost",
      "upperEscapes",
      "decodeUnreserved",
      "dotSegments",
      "removeDefaultPort",
      "emptyPath",
      "dupSlashes",
      "trailingSlash",
      "sortQuery",
      "removeFragment",
      "idn",
    ),
    s: [
      { input: "HTTP://User@Example.COM:80/a/./b/../c/%7euser/%e2%82%ac?x=1#Frag" },
      { input: "https://example.com//a///b/?b=2&a=1\nhttps://EXAMPLE.com", dupSlashes: true, sortQuery: true, trailingSlash: "remove" },
    ],
    rel: ["url-canonicalizer", "url-comparison-tool", "url-path-normalizer"],
    refs: ["rfc3986", "whatwg-url", "google-canonical"],
    run: (o, text) => runNorm(o, text, NORM_RFC),
  }),
  "url-canonicalizer": mk({
    kh: "កម្មវិធីបង្កើត URL canonical",
    ov: [
      "Reduces URLs to one canonical spelling with SEO-oriented rules: https, www policy, trailing slash policy, removal of tracking parameters, an optional allow-list of parameters, sorted query, no fragment and index files turned into /. Shows what changed for every line.",
      "កាត់បន្ថយ URL ទៅជាអក្ខរាវិរុទ្ធ canonical តែមួយតាមច្បាប់ផ្តោតលើ SEO៖ https គោលការណ៍ www គោលការណ៍ slash ចុង ការលុបប៉ារ៉ាម៉ែត្រតាមដាន បញ្ជីអនុញ្ញាតប៉ារ៉ាម៉ែត្រជាជម្រើស query តម្រៀប គ្មាន fragment និងឯកសារ index ប្តូរជា /។ បង្ហាញអ្វីដែលបានផ្លាស់ប្តូរសម្រាប់បន្ទាត់នីមួយៗ។",
    ],
    use: [
      "Use it to deduplicate a crawl, group analytics rows by page, or to decide which URL a rel=canonical tag should name.",
      "ប្រើដើម្បីលុបស្ទួនក្នុង crawl ដាក់ជួរវិភាគជាក្រុមតាមទំព័រ ឬសម្រេចថា URL ណាដែលស្លាក rel=canonical គួរដាក់ឈ្មោះ។",
    ],
    lim: lim(
      "It decides by rules only and never fetches the page: it cannot know which version your server really serves or whether two URLs have the same content, and search engines treat rel=canonical as a hint. The www add rule is a heuristic and lower-casing the path is only safe on case-insensitive servers.",
      "វាសម្រេចតាមច្បាប់តែប៉ុណ្ណោះ ហើយមិនដែលទាញយកទំព័រទេ៖ វាមិនអាចដឹងថាកំណែណាដែលម៉ាស៊ីនបម្រើរបស់អ្នកបម្រើពិត ឬ URL ពីរមានមាតិកាដូចគ្នាទេ ហើយម៉ាស៊ីនស្វែងរកចាត់ទុក rel=canonical ជាគន្លឹះ។ ច្បាប់បន្ថែម www ជាការទស្សន៍ទាយ ហើយការប្តូរ path ជាអក្សរតូចសុវត្ថិភាពតែលើម៉ាស៊ីនបម្រើដែលមិនប្រកាន់អក្សរធំតូច។",
    ),
    opts: [
      bo("https", true, "Upgrade http to https.", "ធ្វើឲ្យ http ទៅជា https។"),
      se("www", ["keep", "add", "remove"], "remove", "www policy.", "គោលការណ៍ www។"),
      se("trailingSlash", ["keep", "add", "remove"], "keep", "Trailing slash policy.", "គោលការណ៍ slash ចុង។"),
      bo("stripTracking", true, "Remove known tracking parameters.", "លុបប៉ារ៉ាម៉ែត្រតាមដានដែលស្គាល់។"),
      bo("sortQuery", true, "Sort the remaining parameters.", "តម្រៀបប៉ារ៉ាម៉ែត្រដែលនៅសល់។"),
      bo("stripFragment", true, "Remove the fragment.", "លុប fragment។"),
      bo("removeIndex", true, "Turn index.html and similar files into /.", "ប្តូរ index.html និងឯកសារស្រដៀងគ្នាទៅជា /។"),
      bo("lowercasePath", false, "Lower-case the path.", "ប្តូរ path ជាអក្សរតូច។"),
      ta(
        "allowParams",
        "Keep only these parameters (one per line); empty keeps all.",
        "រក្សាតែប៉ារ៉ាម៉ែត្រទាំងនេះ (មួយក្នុងមួយបន្ទាត់); ទទេរក្សាទាំងអស់។",
      ),
      se(
        "output",
        ["urls", "table"],
        "urls",
        "urls prints one canonical URL per line; table shows input, result and the steps.",
        "urls បោះពុម្ព URL canonical មួយក្នុងមួយបន្ទាត់; table បង្ហាញទិន្នន័យ លទ្ធផល និងជំហាន។",
      ),
    ],
    s: [
      { input: "http://www.Example.com/shop/index.html?utm_source=a&b=2&a=1#x\nhttps://example.com/shop/?a=1&b=2" },
      { input: "https://example.com/p/?id=3&ref=x", allowParams: "id", output: "table", trailingSlash: "remove" },
    ],
    rel: ["canonical-url-generator", "url-normalizer", "url-tracking-parameter-remover"],
    refs: ["google-canonical", "rfc3986", "rfc9110"],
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
      const rows = readLines(text, true).map((l) => ({ input: l, ...canonicalize(l, c) }));
      if (o.choice("output", ["urls", "table"], "urls") === "table")
        return {
          total: rows.length,
          changed: rows.filter((r) => r.url !== r.input).length,
          results: rows.slice(0, 1000).map((r) => ({ input: r.input, canonical: r.url, steps: r.changes.join(", ") })),
        };
      return out(rows.map((r) => r.url).join("\n"), "canonical.txt", {
        lines: rows.length,
        changed: rows.filter((r) => r.url !== r.input).length,
      });
    },
  }),
  "url-cleaner": mk({
    kh: "កម្មវិធីសម្អាត URL",
    ov: [
      "Cleans URLs copied from emails, chats and documents: removes surrounding quotes, angle brackets and Markdown link syntax, trailing punctuation, invisible and zero-width characters and line-wrap whitespace, and can drop tracking parameters and fragments.",
      "សម្អាត URL ដែលចម្លងពីអ៊ីមែល ជជែក និងឯកសារ៖ លុបសម្រង់ជុំវិញ តង្កៀបមុំ និងវាក្យសម្ព័ន្ធតំណ Markdown វណ្ណយុត្តិចុង តួអក្សរមើលមិនឃើញ និងទទឹងសូន្យ និងចន្លោះបំបែកបន្ទាត់ ហើយអាចលុបប៉ារ៉ាម៉ែត្រតាមដាន និង fragment។",
    ],
    use: [
      "Use it before importing a list of links or when a pasted link will not open because of a hidden character.",
      "ប្រើមុននាំចូលបញ្ជីតំណ ឬពេលតំណដែលបិទភ្ជាប់មិនបើកដោយសារតួអក្សរលាក់។",
    ],
    lim: lim(
      "Cleaning is heuristic: a trailing parenthesis is dropped only when the URL has no opening one, and removing whitespace inside a URL joins words that a human wrote as two (turn on encode-spaces to keep them as %20). It does not check that the link works.",
      "ការសម្អាតជាការទស្សន៍ទាយ៖ វណ្ណយុត្តិបិទចុងត្រូវបានលុបតែពេល URL គ្មានវណ្ណយុត្តិបើក ហើយការលុបចន្លោះក្នុង URL ភ្ជាប់ពាក្យដែលមនុស្សសរសេរជាពីរ (បើក encode-spaces ដើម្បីរក្សាវាជា %20)។ វាមិនពិនិត្យថាតំណដំណើរការទេ។",
    ),
    opts: [
      bo("encodeSpaces", false, "Turn spaces inside the URL into %20 instead of deleting them.", "ប្តូរចន្លោះក្នុង URL ទៅជា %20 ជំនួសឲ្យលុប។"),
      ...opt("removeTracking", "removeFragment", "lowerHost"),
    ],
    s: [
      { input: '<https://example.com/a?utm_source=x&b=1>.\n[docs](https://example.com/docs/).\n"https://exam\u200bple.com/path",' },
      { input: "https://example.com/my file.pdf)", encodeSpaces: true },
    ],
    rel: ["url-sanitizer", "url-whitespace-remover", "url-tracking-parameter-remover"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const enc = o.bool("encodeSpaces", false);
      const rows = readLines(text, true).map((l) => {
        let s = unwrap(l).replace(INVISIBLE, "");
        s = enc ? s.replace(SPACES, "%20") : s.replace(SPACES, "");
        const n = {
          ...NORM_OFF,
          lowerHost: o.bool("lowerHost", false),
          removeTracking: o.bool("removeTracking", true),
          fragment: o.bool("removeFragment", false) ? ("remove" as const) : ("keep" as const),
        };
        return transform(s, n).url;
      });
      return out(rows.join("\n"), "urls.txt", { lines: rows.length });
    },
  }),
  "url-sanitizer": mk({
    kh: "កម្មវិធីសម្អាតសុវត្ថិភាព URL",
    ov: [
      "Prepares untrusted URLs for use as link targets: removes control and invisible characters, blocks schemes outside an allow-list (javascript:, data:, vbscript: and obfuscated forms), strips credentials and percent-encodes quotes and angle brackets.",
      "រៀបចំ URL ដែលមិនគួរទុកចិត្តសម្រាប់ប្រើជាគោលដៅតំណ៖ លុបតួអក្សរបញ្ជា និងមើលមិនឃើញ ទប់ស្កាត់ scheme ក្រៅបញ្ជីអនុញ្ញាត (javascript: data: vbscript: និងទម្រង់បិទបាំង) ដកព័ត៌មានផ្ទៀងផ្ទាត់ និង percent-encode សម្រង់ និងតង្កៀបមុំ។",
    ],
    use: [
      "Use it to check or clean user-supplied links before putting them in href or src attributes, or when reviewing a link list from an untrusted source.",
      "ប្រើដើម្បីពិនិត្យ ឬសម្អាតតំណដែលអ្នកប្រើផ្តល់មុនដាក់ក្នុងគុណលក្ខណៈ href ឬ src ឬពេលពិនិត្យបញ្ជីតំណពីប្រភពមិនគួរទុកចិត្ត។",
    ],
    lim: lim(
      "This is a defensive filter, not a guarantee: always validate on the server, escape the value for the HTML context it lands in and add a Content-Security-Policy. It checks the scheme the way browsers read it (tabs, newlines and controls ignored), but an allowed scheme such as https can still point to a harmful site, and nothing here judges the destination.",
      "នេះជាតម្រងការពារ មិនមែនការធានាទេ៖ តែងតែផ្ទៀងផ្ទាត់នៅលើម៉ាស៊ីនបម្រើ escape តម្លៃសម្រាប់បរិបទ HTML ដែលវាចូល ហើយបន្ថែម Content-Security-Policy។ វាពិនិត្យ scheme តាមរបៀបដែលកម្មវិធីរុករកអាន (tab បន្ទាត់ថ្មី និងតួអក្សរបញ្ជាត្រូវបានមិនអើពើ) ប៉ុន្តែ scheme ដែលអនុញ្ញាតដូច https អាចនៅតែចង្អុលទៅគេហទំព័រគ្រោះថ្នាក់ ហើយគ្មានអ្វីនៅទីនេះវិនិច្ឆ័យគោលដៅទេ។",
    ),
    opts: [
      tx("allowedSchemes", "http,https,mailto,tel", "Allowed schemes, comma-separated.", "scheme ដែលអនុញ្ញាត បំបែកដោយក្បៀស។"),
      bo("allowRelative", true, "Allow relative references (no scheme).", "អនុញ្ញាតឯកសារយោងធៀប (គ្មាន scheme)។"),
      bo("removeCredentials", true, "Remove user:password@.", "លុប user:password@។"),
      tx("replacement", "#", "Text printed instead of a blocked URL.", "អត្ថបទដែលបោះពុម្ពជំនួស URL ដែលត្រូវបានទប់ស្កាត់។"),
    ],
    sensitive: true,
    s: [
      { input: "https://example.com/a?x=<script>\njava\tscript:alert(1)\n&#106;avascript:alert(1)\nhttps://me:pw@example.com/" },
      {
        input: "data:text/html;base64,PHNjcmlwdD4=\n/relative/path\nftp://files.example.com/a",
        allowedSchemes: "https,ftp",
        allowRelative: false,
        replacement: "",
      },
    ],
    rel: ["url-cleaner", "url-credential-remover", "url-scheme-validator"],
    refs: ["owasp-redirects", "owasp-ssrf", "rfc3986"],
    run: (o, text) => {
      const allowed = new Set(
        (o.str("allowedSchemes", "http,https,mailto,tel") ?? "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      );
      const rep = o.str("replacement", "#", false, null, 200) ?? "#";
      const reasons: Record<string, number> = {};
      const block = (why: string): string => {
        reasons[why] = (reasons[why] ?? 0) + 1;
        return rep;
      };
      const rows = readLines(text, true).map((l) => {
        const s = l
          .replace(INVISIBLE, "")
          .replace(/[\t\n\r]/g, "")
          .trim();
        const head = /^([^/?#]*?):/.exec(s);
        if (/&(?:#\d+|#x[0-9a-f]+|colon|[a-z]+);/i.test(head ? head[0] : s.slice(0, 20)) && !head?.[1]) return block("entityInScheme");
        if (head && /&#|&colon;|%3a|%6a|\\/i.test(head[1])) return block("obfuscatedScheme");
        const scheme = head ? head[1].toLowerCase() : "";
        if (dangerous(s)) return block("dangerousScheme");
        if (scheme && !/^[a-z][a-z0-9+.-]*$/.test(scheme)) return block("badScheme");
        if (scheme && !allowed.has(scheme)) return block("schemeNotAllowed");
        if (!scheme && !o.bool("allowRelative", true)) return block("relativeNotAllowed");
        const t = transform(s, { ...NORM_OFF, credentials: o.bool("removeCredentials", true) ? "remove" : "keep" }).url;
        return t.replace(/["'<>`]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      });
      return out(rows.join("\n"), "urls.txt", {
        lines: rows.length,
        blocked: Object.values(reasons).reduce((a, b) => a + b, 0),
        reasons: Object.entries(reasons)
          .map(([k, v]) => `${k}:${v}`)
          .join(", "),
      });
    },
  }),
  "url-whitespace-remover": mk({
    kh: "កម្មវិធីលុបចន្លោះក្នុង URL",
    ov: [
      "Removes whitespace from URLs: trim the ends, delete all spaces and tabs (including Unicode spaces and zero-width characters), collapse runs to one space, or percent-encode spaces as %20.",
      "លុបចន្លោះចេញពី URL៖ កាត់ចុង លុបចន្លោះ និង tab ទាំងអស់ (រួមទាំងចន្លោះ Unicode និងតួអក្សរទទឹងសូន្យ) បង្រួមស៊េរីទៅជាចន្លោះមួយ ឬ percent-encode ចន្លោះជា %20។",
    ],
    use: [
      "Use it for links broken by email line wraps, spreadsheet cells with stray spaces or copy-paste from PDFs.",
      "ប្រើសម្រាប់តំណដែលខូចដោយការបំបែកបន្ទាត់អ៊ីមែល ក្រឡាសៀវភៅបញ្ជីមានចន្លោះដែលវង្វេង ឬការចម្លងពី PDF។",
    ],
    lim: limit(
      "Deleting spaces inside a path or query joins words the author wrote separately: use the encode mode when the spaces are real. Each line is one URL, so a link that was wrapped over several lines must first be joined.",
      "ការលុបចន្លោះក្នុង path ឬ query ភ្ជាប់ពាក្យដែលអ្នកនិពន្ធសរសេរដោយឡែក៖ ប្រើរបៀប encode ពេលចន្លោះជាចន្លោះពិត។ បន្ទាត់នីមួយៗជា URL មួយ ដូច្នេះតំណដែលបំបែកលើច្រើនបន្ទាត់ត្រូវភ្ជាប់មុន។",
      { bulk: true },
    ),
    opts: [
      se(
        "mode",
        ["removeAll", "trim", "collapse", "encode"],
        "removeAll",
        "removeAll deletes every space, trim only the ends, collapse runs to one space, encode writes %20.",
        "removeAll លុបចន្លោះទាំងអស់ trim តែចុង collapse បង្រួមទៅមួយ encode សរសេរ %20។",
      ),
      bo("zeroWidth", true, "Also remove zero-width and other invisible characters.", "លុបតួអក្សរទទឹងសូន្យ និងមើលមិនឃើញផ្សេងទៀតផងដែរ។"),
    ],
    s: [
      { input: "  https://example.com/a b/c  \nhttps://exa mple.com/\u200b?q=1 2" },
      { input: "https://example.com/my   file name.pdf", mode: "encode" },
    ],
    rel: ["url-cleaner", "url-sanitizer", "url-character-validator"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const mode = o.choice("mode", ["removeAll", "trim", "collapse", "encode"], "removeAll");
      const rows = readLines(text, false, true)
        .map((l) => {
          let s = o.bool("zeroWidth", true) ? l.replace(INVISIBLE, "") : l;
          if (mode === "removeAll") s = s.replace(SPACES, "");
          else if (mode === "trim") s = s.replace(/^[\s\u00a0\u3000]+|[\s\u00a0\u3000]+$/g, "");
          else if (mode === "collapse") s = s.trim().replace(SPACES, " ").replace(/ {2,}/g, " ");
          else s = s.trim().replace(SPACES, "%20");
          return s;
        })
        .filter((s) => s !== "");
      return out(rows.join("\n"), "urls.txt", { lines: rows.length });
    },
  }),
  "url-trailing-slash-remover": mk({
    kh: "កម្មវិធីលុប slash ចុងនៃ URL",
    ov: [
      "Removes the trailing slash from the path of each URL (https://example.com/docs/ becomes https://example.com/docs) and keeps the root slash. Query and fragment stay as they are.",
      "លុប slash ចុងពី path នៃ URL នីមួយៗ (https://example.com/docs/ ក្លាយជា https://example.com/docs) ហើយរក្សា slash ឫស។ Query និង fragment នៅដដែល។",
    ],
    use: [
      "Use it to unify link lists before deduplication or when your router treats /a and /a/ as different pages.",
      "ប្រើដើម្បីធ្វើឲ្យបញ្ជីតំណស្មើគ្នាមុនលុបស្ទួន ឬពេល router របស់អ្នកចាត់ទុក /a និង /a/ ជាទំព័រខុសគ្នា។",
    ],
    lim: lim(
      "/a and /a/ are different URLs by RFC 3986 and many servers redirect one to the other or serve different content (a directory index), so only apply this to a site whose behaviour you know.",
      "/a និង /a/ ជា URL ខុសគ្នាតាម RFC 3986 ហើយម៉ាស៊ីនបម្រើជាច្រើនបញ្ជូនបន្តមួយទៅមួយទៀត ឬបម្រើមាតិកាខុសគ្នា (សន្ទស្សន៍ថត) ដូច្នេះអនុវត្តតែលើគេហទំព័រដែលអ្នកស្គាល់ឥរិយាបថ។",
    ),
    opts: [],
    s: [{ input: "https://example.com/docs/\nhttps://example.com/\nhttps://example.com/a///?x=1#top" }, { input: "/blog/post/\n/blog/" }],
    rel: ["url-trailing-slash-adder", "url-normalizer", "url-duplicate-slash-remover"],
    refs: ["rfc3986", "google-canonical"],
    run: (o, text) => runNorm(o, text, { ...NORM_OFF, trailingSlash: "remove" }),
  }),
  "url-trailing-slash-adder": mk({
    kh: "កម្មវិធីបន្ថែម slash ចុងនៃ URL",
    ov: [
      "Adds a trailing slash to the path of each URL (https://example.com/docs becomes https://example.com/docs/) and, for a bare host, the root slash. Names that look like files (page.html) are skipped by default.",
      "បន្ថែម slash ចុងទៅ path នៃ URL នីមួយៗ (https://example.com/docs ក្លាយជា https://example.com/docs/) ហើយសម្រាប់ម៉ាស៊ីនទទេ slash ឫស។ ឈ្មោះដែលមើលទៅដូចឯកសារ (page.html) ត្រូវបានរំលងតាមលំនាំដើម។",
    ],
    use: [
      "Use it to match servers and static site generators that serve directories with a trailing slash and redirect the version without one.",
      "ប្រើដើម្បីផ្គូផ្គងម៉ាស៊ីនបម្រើ និងកម្មវិធីបង្កើតគេហទំព័រស្ថិតិដែលបម្រើថតជាមួយ slash ចុង ហើយបញ្ជូនបន្តកំណែគ្មាន slash។",
    ],
    lim: lim(
      "File detection is a pattern (a dot followed by up to 8 letters or digits at the end), so a route like /v1.2 is treated as a file; untick skip-files to add slashes anyway. A slash before ? or # is added to the path only.",
      "ការរកឃើញឯកសារជាគំរូ (ចុចតាមដោយអក្សរ ឬខ្ទង់រហូតដល់ ៨ នៅចុង) ដូច្នេះផ្លូវដូច /v1.2 ត្រូវបានចាត់ទុកជាឯកសារ; ដកធីក skip-files ដើម្បីបន្ថែម slash ដូចគ្នា។ slash មុន ? ឬ # ត្រូវបានបន្ថែមទៅ path តែប៉ុណ្ណោះ។",
    ),
    opts: opt("skipFiles"),
    s: [
      { input: "https://example.com/docs\nhttps://example.com\nhttps://example.com/page.html\nhttps://example.com/a?x=1#t" },
      { input: "/api/v1.2\n/blog", skipFiles: false },
    ],
    rel: ["url-trailing-slash-remover", "url-normalizer", "url-path-normalizer"],
    refs: ["rfc3986", "google-canonical"],
    run: (o, text) => runNorm(o, text, { ...NORM_OFF, trailingSlash: "add" }),
  }),
  "url-duplicate-slash-remover": mk({
    kh: "កម្មវិធីលុប slash ស្ទួននៃ URL",
    ov: [
      "Collapses repeated slashes in the path (https://example.com//a///b becomes https://example.com/a/b). The // after the scheme and in the query or fragment is never touched.",
      "បង្រួម slash ស្ទួនក្នុង path (https://example.com//a///b ក្លាយជា https://example.com/a/b)។ // ក្រោយ scheme និងក្នុង query ឬ fragment មិនដែលត្រូវបានប៉ះពាល់ទេ។",
    ],
    use: [
      "Use it to repair links created by joining a base ending in / with a path starting with /.",
      "ប្រើដើម្បីជួសជុលតំណដែលបង្កើតដោយភ្ជាប់មូលដ្ឋានបញ្ចប់ដោយ / ជាមួយ path ចាប់ផ្តើមដោយ /។",
    ],
    lim: lim(
      "A double slash is a real empty segment in RFC 3986 and some servers (object stores such as S3 keys) treat a//b and a/b as different resources, so apply it only where empty segments are accidental.",
      "slash ទ្វេគឺជាផ្នែកទទេពិតក្នុង RFC 3986 ហើយម៉ាស៊ីនបម្រើខ្លះ (ឃ្លាំងវត្ថុដូចគន្លឹះ S3) ចាត់ទុក a//b និង a/b ជាធនធានខុសគ្នា ដូច្នេះអនុវត្តតែកន្លែងដែលផ្នែកទទេកើតដោយចៃដន្យ។",
    ),
    opts: [],
    s: [{ input: "https://example.com//a///b//c/?x=//1\nhttps://example.com/" }, { input: "//cdn.example.com//lib//x.js" }],
    rel: ["url-path-normalizer", "url-trailing-slash-remover", "url-normalizer"],
    refs: ["rfc3986"],
    run: (o, text) => runNorm(o, text, { ...NORM_OFF, dupSlashes: true }),
  }),
  "url-path-normalizer": mk({
    kh: "កម្មវិធីធ្វើឲ្យ path URL ជាស្តង់ដារ",
    ov: [
      "Normalizes only the path: resolves . and .. segments, collapses repeated slashes, decodes escapes of unreserved characters, upper-cases escape hex and optionally lower-cases the path and applies a trailing slash policy.",
      "ធ្វើឲ្យជាស្តង់ដារតែ path៖ ដោះស្រាយផ្នែក . និង .. បង្រួម slash ស្ទួន ឌីកូដ escape នៃតួអក្សរ unreserved ប្តូរ hex ក្នុង escape ជាអក្សរធំ និងជាជម្រើសប្តូរ path ជាអក្សរតូច និងអនុវត្តគោលការណ៍ slash ចុង។",
    ],
    use: [
      "Use it to compare paths in logs and access rules, and to block path traversal tricks (/a/../b) before routing.",
      "ប្រើដើម្បីប្រៀបធៀប path ក្នុងកំណត់ហេតុ និងច្បាប់ចូលប្រើ និងទប់ស្កាត់ល្បិច path traversal (/a/../b) មុន routing។",
    ],
    lim: lim(
      "The path is only normalized as text: %2F and %5C stay encoded (decoding them would change the structure), double-encoded sequences are not unwrapped, and a server may still interpret the result differently. Lower-casing is unsafe on case-sensitive servers.",
      "path ត្រូវបានធ្វើឲ្យជាស្តង់ដារជាអត្ថបទតែប៉ុណ្ណោះ៖ %2F និង %5C នៅ encode (ការឌីកូដវាផ្លាស់ប្តូររចនាសម្ព័ន្ធ) លំដាប់ដែលអ៊ិនកូដទ្វេដងមិនត្រូវបានស្រាយទេ ហើយម៉ាស៊ីនបម្រើអាចនៅតែបកស្រាយលទ្ធផលខុសគ្នា។ ការប្តូរជាអក្សរតូចមិនសុវត្ថិភាពលើម៉ាស៊ីនបម្រើប្រកាន់អក្សរធំតូច។",
    ),
    opts: [
      ...opt("dotSegments", "dupSlashes", "decodeUnreserved", "upperEscapes", "trailingSlash"),
      bo(
        "lowercasePath",
        false,
        "Lower-case the path (only for case-insensitive servers).",
        "ប្តូរ path ជាអក្សរតូច (សម្រាប់ម៉ាស៊ីនបម្រើមិនប្រកាន់អក្សរធំតូចតែប៉ុណ្ណោះ)។",
      ),
    ],
    s: [
      { input: "https://example.com/a/./b/../c//d/%7Euser/%2f/x" },
      { input: "/Docs/../Guide//Intro/", lowercasePath: true, trailingSlash: "remove" },
    ],
    rel: ["url-dot-segment-resolver", "url-duplicate-slash-remover", "url-normalizer"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const lc = o.bool("lowercasePath", false);
      return runNorm(o, text, { ...NORM_OFF, dotSegments: true, dupSlashes: true, decodeUnreserved: true, upperEscapes: true }, (u) => {
        if (!lc) return u;
        const p = parseUri(u);
        p.path = p.path.replace(/%[0-9A-F]{2}|[^%]+/g, (m) => (m.startsWith("%") ? m : m.toLowerCase()));
        return recomposeUri(p);
      });
    },
  }),
  "url-dot-segment-resolver": mk({
    kh: "កម្មវិធីដោះស្រាយផ្នែក dot នៃ URL",
    ov: [
      "Resolves . and .. segments with the exact RFC 3986 section 5.2.4 remove_dot_segments algorithm, for URLs, relative references or bare paths. A trace option lists every step of the algorithm for the first line.",
      "ដោះស្រាយផ្នែក . និង .. ដោយក្បួនដោះស្រាយ remove_dot_segments ពិតប្រាកដនៃ RFC 3986 ផ្នែក 5.2.4 សម្រាប់ URL ឯកសារយោងធៀប ឬ path ទទេ។ ជម្រើស trace រាយរាល់ជំហាននៃក្បួនដោះស្រាយសម្រាប់បន្ទាត់ដំបូង។",
    ],
    use: [
      "Use it to learn the algorithm, to check a path-traversal filter or to see where a link with ../ really lands.",
      "ប្រើដើម្បីរៀនក្បួនដោះស្រាយ ពិនិត្យតម្រង path-traversal ឬមើលថាតំណដែលមាន ../ ចុះចតត្រង់ណាពិតប្រាកដ។",
    ],
    lim: limit(
      "Pure RFC 3986 behaviour: a .. above the root is dropped (/../a gives /a), which matches browsers for http(s). It works on the text only and does not decode %2E (an encoded dot) because RFC 3986 normalizes that in a separate step.",
      "ឥរិយាបថ RFC 3986 សុទ្ធ៖ .. ខាងលើឫសត្រូវបានលុប (/../a ផ្តល់ /a) ដែលត្រូវនឹងកម្មវិធីរុករកសម្រាប់ http(s)។ វាធ្វើការលើអត្ថបទតែប៉ុណ្ណោះ ហើយមិនឌីកូដ %2E (ចុចដែលអ៊ិនកូដ) ទេ ព្រោះ RFC 3986 ធ្វើឲ្យវាជាស្តង់ដារក្នុងជំហានដាច់ដោយឡែក។",
      { bulk: true },
    ),
    opts: [bo("trace", false, "Show every step for the first line.", "បង្ហាញរាល់ជំហានសម្រាប់បន្ទាត់ដំបូង។")],
    s: [
      { input: "/a/b/c/./../../g\nhttps://example.com/a/b/../c/./d?x=/../y\nmid/content=5/../6" },
      { input: "/a/b/c/./../../g", trace: true },
    ],
    rel: ["url-path-normalizer", "absolute-url-generator", "url-normalizer"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const lines = readLines(text, true);
      const resolve = (l: string, trace?: string[]): string => {
        const p = parseUri(l);
        p.path = removeDotSegments(p.path, trace);
        return recomposeUri(p);
      };
      if (o.bool("trace", false)) {
        const trace: string[] = [];
        const result = resolve(lines[0], trace);
        return { input: lines[0], result, steps: trace };
      }
      return out(lines.map((l) => resolve(l)).join("\n"), "urls.txt", { lines: lines.length });
    },
  }),
  "url-default-port-remover": mk({
    kh: "កម្មវិធីលុបច្រកលំនាំដើមនៃ URL",
    ov: [
      "Removes the port when it is the default of the scheme (http :80, https :443, ftp :21, ws :80, wss :443, ssh :22 and others) and optionally an empty port (host:), so https://example.com:443/ becomes https://example.com/.",
      "លុបច្រកពេលវាជាលំនាំដើមនៃ scheme (http :80 https :443 ftp :21 ws :80 wss :443 ssh :22 និងផ្សេងទៀត) ហើយជាជម្រើសច្រកទទេ (host:) ដូច្នេះ https://example.com:443/ ក្លាយជា https://example.com/។",
    ],
    use: [
      "Use it to make equivalent URLs identical before comparison or caching.",
      "ប្រើដើម្បីធ្វើឲ្យ URL សមមូលដូចគ្នាមុនប្រៀបធៀប ឬរក្សាទុកក្នុងឃ្លាំងសម្ងាត់។",
    ],
    lim: lim(
      "Only ports that equal the default of the scheme on that line are removed (8080 on http stays), and the default table covers common schemes (http, https, ftp, ws, wss, ssh, ldap, imap, pop3, smtp, redis, postgresql, mysql, mongodb, amqp, mqtt and a few more). A scheme not in the table keeps its port. Leading zeros such as :080 are recognised.",
      "មានតែច្រកដែលស្មើលំនាំដើមនៃ scheme លើបន្ទាត់នោះទេដែលត្រូវបានលុប (8080 លើ http នៅដដែល) ហើយតារាងលំនាំដើមគ្របដណ្តប់ scheme ទូទៅ (http https ftp ws wss ssh ldap imap pop3 smtp redis postgresql mysql mongodb amqp mqtt និងបន្តិចទៀត)។ scheme ដែលមិនមានក្នុងតារាងរក្សាច្រករបស់វា។ សូន្យខាងមុខដូច :080 ត្រូវបានស្គាល់។",
    ),
    opts: [],
    s: [
      { input: "https://example.com:443/a\nhttp://example.com:80\nhttp://example.com:8080/x\nhttp://example.com:/y" },
      { input: "wss://chat.example.com:443/socket\nredis://cache:6379/0\nssh://git@host:22/repo" },
    ],
    rel: ["url-port-extractor", "url-normalizer", "url-port-validator"],
    refs: ["rfc3986", "iana-uri-schemes"],
    run: (o, text) => runNorm(o, text, { ...NORM_OFF, removeDefaultPort: true }),
  }),
  "url-fragment-remover": mk({
    kh: "កម្មវិធីលុប fragment នៃ URL",
    ov: [
      "Removes the #fragment from every URL, including an empty trailing #, and leaves scheme, host, path and query exactly as written.",
      "លុប #fragment ចេញពី URL នីមួយៗ រួមទាំង # ចុងទទេ ហើយទុក scheme ម៉ាស៊ីន path និង query ដូចដែលសរសេរ។",
    ],
    use: [
      "Use it to deduplicate links that differ only by anchor, or to remove client-side state, such as OAuth tokens in the fragment, before sharing or logging.",
      "ប្រើដើម្បីលុបតំណស្ទួនដែលខុសគ្នាតែយុថ្កា ឬដកស្ថានភាពខាងអតិថិជនដូច token OAuth ក្នុង fragment មុនចែករំលែក ឬកត់ត្រា។",
    ],
    lim: lim(
      "Single-page apps may use the fragment as their route (#/users/4), so removing it changes which page opens. A # inside a query value is only a fragment start when it is not percent-encoded as %23.",
      "កម្មវិធីទំព័រតែមួយអាចប្រើ fragment ជាផ្លូវរបស់វា (#/users/4) ដូច្នេះការលុបវាផ្លាស់ប្តូរទំព័រដែលបើក។ # ក្នុងតម្លៃ query គឺជាការចាប់ផ្តើម fragment តែពេលវាមិនត្រូវបាន percent-encode ជា %23។",
    ),
    opts: [],
    s: [
      { input: "https://example.com/page#section\nhttps://example.com/a?x=1#\nhttps://example.com/b" },
      { input: "https://app.example.com/#access_token=abc&state=1" },
    ],
    rel: ["url-fragment-extractor", "url-query-string-remover", "url-normalizer"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => runNorm(o, text, { ...NORM_OFF, fragment: "remove" }),
  }),
};
