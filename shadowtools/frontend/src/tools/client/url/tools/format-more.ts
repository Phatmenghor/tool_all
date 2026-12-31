/* URL Tools: formatting and normalization module, part 2 (query, tracking, credentials, host and scheme converters, base/path/domain replacers, batch formatter). */
import { absolutize, relativize } from "../core/build";
import { fail } from "../core/errors";
import { psl } from "../core/info";
import { O, bo, limit, listOpt, mk, nu, se, ta, tx, type UrlTool } from "../core/kit";
import { NORM_OFF, isTrackingParam, transform } from "../core/normalize";
import { nameMatcher } from "../core/qsrc";
import { buildAuthority, encodeComponent, parseUri, recomposeUri } from "../core/rfc3986";
import { out } from "../core/spec";
import { MASK, queryDecode, readLines } from "../core/url-common";
import { opt, runNorm } from "./format-common";

const NOTE_EN =
  "The input may be absolute URLs, scheme-relative or relative references: unusual parts are left as written instead of being rewritten like a browser would.";
const NOTE_KH = "ទិន្នន័យអាចជា URL ពេញលេញ ឯកសារយោង scheme-relative ឬធៀប៖ ផ្នែកមិនធម្មតាត្រូវបានទុកដូចដែលសរសេរ ជំនួសឲ្យការសរសេរឡើងវិញដូចកម្មវិធីរុករក។";
const lim = (en: string, kh: string) => limit(`${en} ${NOTE_EN}`, `${kh} ${NOTE_KH}`, { bulk: true });

const hostMatcher = (patterns: readonly string[]): ((h: string) => boolean) => {
  const pats = patterns.map((p) => p.toLowerCase());
  return (h) => {
    const x = h.toLowerCase();
    return pats.some((p) => (p.startsWith("*.") ? x.endsWith(p.slice(1)) && x.length > p.length - 1 : x === p));
  };
};

export const formatMoreTools: Record<string, UrlTool> = {
  "url-query-string-remover": mk({
    kh: "កម្មវិធីលុបខ្សែ query នៃ URL",
    ov: [
      "Removes the whole query string (everything from ? up to the fragment) from every URL, leaving the scheme, host, path and fragment unchanged.",
      "លុបខ្សែ query ទាំងមូល (អ្វីៗពី ? ដល់ fragment) ពី URL នីមួយៗ ទុក scheme ម៉ាស៊ីន path និង fragment មិនផ្លាស់ប្តូរ។",
    ],
    use: [
      "Use it to get the base address of a page for deduplication, canonical tags or sharing without parameters.",
      "ប្រើដើម្បីទទួលអាសយដ្ឋានមូលដ្ឋាននៃទំព័រសម្រាប់ការលុបស្ទួន ស្លាក canonical ឬចែករំលែកដោយគ្មានប៉ារ៉ាម៉ែត្រ។",
    ],
    lim: lim(
      "Pages whose content depends on the query (search results, ?id=7 product pages, paging) become a different or an empty page without it. To remove only some parameters use the parameter remover.",
      "ទំព័រដែលមាតិកាអាស្រ័យលើ query (លទ្ធផលស្វែងរក ទំព័រផលិតផល ?id=7 ការបំបែកទំព័រ) ក្លាយជាទំព័រខុស ឬទទេបើគ្មានវា។ ដើម្បីលុបតែប៉ារ៉ាម៉ែត្រខ្លះ ប្រើកម្មវិធីលុបប៉ារ៉ាម៉ែត្រ។",
    ),
    opts: [],
    s: [
      { input: "https://example.com/search?q=cats&page=2#results\nhttps://example.com/a\nhttps://example.com/b?#x" },
      { input: "/p?id=7&ref=mail" },
    ],
    rel: ["query-parameter-remover", "url-fragment-remover", "url-tracking-parameter-remover"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => runNorm(o, text, { ...NORM_OFF, query: "remove" }),
  }),
  "url-tracking-parameter-remover": mk({
    kh: "កម្មវិធីលុបប៉ារ៉ាម៉ែត្រតាមដាននៃ URL",
    ov: [
      "Removes well-known tracking and click-id parameters (utm_*, gclid, fbclid, msclkid, mc_eid, _ga, igshid and about 60 more) plus names you add, and can protect names you want to keep. Untouched parameters keep their exact text.",
      "លុបប៉ារ៉ាម៉ែត្រតាមដាន និងលេខសម្គាល់ចុចដែលស្គាល់ច្បាស់ (utm_* gclid fbclid msclkid mc_eid _ga igshid និងប្រហែល ៦០ ទៀត) បូកឈ្មោះដែលអ្នកបន្ថែម ហើយអាចការពារឈ្មោះដែលអ្នកចង់រក្សា។ ប៉ារ៉ាម៉ែត្រដែលមិនបានប៉ះពាល់រក្សាអត្ថបទយ៉ាងត្រឹមត្រូវ។",
    ],
    use: [
      "Use it to clean links before sharing, bookmarking or comparing them, and to check what a link reports about you.",
      "ប្រើដើម្បីសម្អាតតំណមុនចែករំលែក ចុះបញ្ជីចំណាំ ឬប្រៀបធៀបវា និងពិនិត្យអ្វីដែលតំណរាយការណ៍អំពីអ្នក។",
    ],
    lim: lim(
      "Detection is by parameter name against a built-in list, so unknown tracking schemes remain and a site that reuses a listed name for real data (for example ref or spm) loses it: protect such names. Link-shortener redirects and path-based tracking cannot be cleaned without following the link.",
      "ការរកឃើញដោយឈ្មោះប៉ារ៉ាម៉ែត្រនឹងបញ្ជីដែលភ្ជាប់មកជាមួយ ដូច្នេះគ្រោងតាមដានដែលមិនស្គាល់នៅដដែល ហើយគេហទំព័រដែលប្រើឈ្មោះក្នុងបញ្ជីសម្រាប់ទិន្នន័យពិត (ឧទាហរណ៍ ref ឬ spm) បាត់វា៖ ការពារឈ្មោះបែបនេះ។ ការបញ្ជូនបន្តតម្រួតខ្លី និងការតាមដានផ្អែកលើ path មិនអាចសម្អាតបានដោយមិនតាមតំណទេ។",
    ),
    opts: [
      O.names,
      ta("protect", "Names to keep even when they are on the tracking list.", "ឈ្មោះដែលត្រូវរក្សា ទោះបីជាវាមាននៅក្នុងបញ្ជីតាមដាន។"),
      bo("removeEmptyQuery", true, "Drop the ? when no parameter is left.", "លុប ? ពេលគ្មានប៉ារ៉ាម៉ែត្រនៅសល់។"),
    ],
    s: [
      { input: "https://example.com/p?id=7&utm_source=news&utm_medium=mail&fbclid=IwAR0&gclid=abc#top" },
      { input: "https://shop.example.com/a?ref=home&spm=a2g0o&color=red", names: "ref", protect: "spm" },
    ],
    rel: ["query-parameter-remover", "url-cleaner", "url-canonicalizer"],
    refs: ["ga-utm", "whatwg-url", "google-canonical"],
    run: (o, text) => {
      const extra = nameMatcher(listOpt(o, "names"), false);
      const protect = nameMatcher(listOpt(o, "protect"), false);
      const removed: Record<string, number> = {};
      const lines = readLines(text, true);
      let changed = 0;
      const rows = lines.map((l) => {
        const p = parseUri(l);
        if (p.query === undefined) return l;
        const keep = p.query.split("&").filter((seg) => {
          const k = queryDecode(seg.split("=")[0]);
          const drop = !protect(k) && (isTrackingParam(k) || extra(k));
          if (drop) removed[k.toLowerCase()] = (removed[k.toLowerCase()] ?? 0) + 1;
          return !drop;
        });
        const q = keep.join("&");
        if (q === p.query) return l;
        changed += 1;
        if (q === "" && o.bool("removeEmptyQuery", true)) delete p.query;
        else p.query = q;
        return recomposeUri(p);
      });
      return out(rows.join("\n"), "urls.txt", {
        lines: lines.length,
        changed,
        removedParameters: Object.entries(removed)
          .map(([k, v]) => `${k}:${v}`)
          .join(", "),
      });
    },
  }),
  "url-credential-remover": mk({
    kh: "កម្មវិធីលុបព័ត៌មានផ្ទៀងផ្ទាត់ចេញពី URL",
    ov: [
      "Removes user:password@ from URLs (https://admin:secret@example.com/ becomes https://example.com/), or replaces only the password with *** so the user name stays visible.",
      "លុប user:password@ ចេញពី URL (https://admin:secret@example.com/ ក្លាយជា https://example.com/) ឬជំនួសតែពាក្យសម្ងាត់ដោយ *** ដើម្បីឲ្យឈ្មោះអ្នកប្រើនៅមើលឃើញ។",
    ],
    use: [
      "Use it before logging, sharing or storing connection URLs. Rotate any password that has already appeared in a log or message.",
      "ប្រើមុនកត់ត្រា ចែករំលែក ឬរក្សាទុក URL ការតភ្ជាប់។ ប្តូរពាក្យសម្ងាត់ណាដែលបានលេចក្នុងកំណត់ហេតុ ឬសារ។",
    ],
    lim: lim(
      "Only the userinfo part is removed: secrets in the query (token=, key=), the fragment or the path are not touched (use the credential detector to find them). Removing credentials changes how a client authenticates, so the cleaned URL may no longer work.",
      "មានតែផ្នែក userinfo ប៉ុណ្ណោះត្រូវបានលុប៖ អាថ៌កំបាំងក្នុង query (token=, key=) fragment ឬ path មិនត្រូវបានប៉ះពាល់ទេ (ប្រើកម្មវិធីរកព័ត៌មានផ្ទៀងផ្ទាត់ដើម្បីរកវា)។ ការលុបព័ត៌មានផ្ទៀងផ្ទាត់ផ្លាស់ប្តូររបៀបដែលអតិថិជនផ្ទៀងផ្ទាត់ ដូច្នេះ URL ដែលបានសម្អាតអាចលែងដំណើរការ។",
    ),
    opts: [
      se(
        "mode",
        ["remove", "maskPassword"],
        "remove",
        "remove deletes user and password; maskPassword keeps the user and writes *** for the password.",
        "remove លុបអ្នកប្រើ និងពាក្យសម្ងាត់; maskPassword រក្សាអ្នកប្រើ ហើយសរសេរ *** សម្រាប់ពាក្យសម្ងាត់។",
      ),
    ],
    sensitive: true,
    s: [
      { input: "https://admin:s3cret@example.com/path\nftp://anonymous@files.example.org/\npostgresql://app:pw@db:5432/main" },
      { input: "https://admin:s3cret@example.com/", mode: "maskPassword" },
    ],
    rel: ["url-credentials-detector", "url-sanitizer", "url-cleaner"],
    refs: ["rfc3986", "owasp-redirects"],
    run: (o, text) => {
      const mask = o.choice("mode", ["remove", "maskPassword"], "remove") === "maskPassword";
      if (!mask) return runNorm(o, text, { ...NORM_OFF, credentials: "remove" });
      const lines = readLines(text, true);
      let changed = 0;
      const rows = lines.map((l) => {
        const p = parseUri(l);
        if (p.userinfo === undefined || !p.userinfo.includes(":")) return l;
        changed += 1;
        p.userinfo = `${p.userinfo.split(":")[0]}:${MASK}`;
        p.authority = buildAuthority(p);
        return recomposeUri(p);
      });
      return out(rows.join("\n"), "urls.txt", { lines: lines.length, changed });
    },
  }),
  "url-lowercase-hostname-converter": mk({
    kh: "កម្មវិធីបំប្លែងឈ្មោះម៉ាស៊ីន URL ទៅអក្សរតូច",
    ov: [
      "Lower-cases the host name (HTTPS://WWW.Example.COM/Path becomes https://www.example.com/Path) and the scheme, keeping the path, query and fragment exactly as written. Can also drop a trailing dot and write IDN hosts as ASCII or Unicode.",
      "ប្តូរឈ្មោះម៉ាស៊ីន (HTTPS://WWW.Example.COM/Path ក្លាយជា https://www.example.com/Path) និង scheme ជាអក្សរតូច ទុក path query និង fragment ដូចដែលសរសេរ។ អាចលុបចុចចុង និងសរសេរម៉ាស៊ីន IDN ជា ASCII ឬ Unicode។",
    ],
    use: ["Use it to merge URLs that differ only in the capitalisation of the host.", "ប្រើដើម្បីបញ្ចូល URL ដែលខុសគ្នាតែអក្សរធំតូចនៃម៉ាស៊ីន។"],
    lim: lim(
      "Only the host and scheme change; the path stays case-sensitive because most servers treat /About and /about as different. Lower-casing is Unicode-aware for IDN, but the proper IDNA mapping of special characters is not applied (use the IDN converter).",
      "មានតែម៉ាស៊ីន និង scheme ប៉ុណ្ណោះដែលផ្លាស់ប្តូរ; path នៅប្រកាន់អក្សរធំតូច ព្រោះម៉ាស៊ីនបម្រើភាគច្រើនចាត់ទុក /About និង /about ខុសគ្នា។ ការប្តូរជាអក្សរតូចគិតពី Unicode សម្រាប់ IDN ប៉ុន្តែការផ្គូផ្គង IDNA ត្រឹមត្រូវនៃតួអក្សរពិសេសមិនត្រូវបានអនុវត្តទេ (ប្រើកម្មវិធីបំប្លែង IDN)។",
    ),
    opts: [
      ...opt("idn"),
      bo(
        "removeTrailingDot",
        false,
        "Remove a trailing dot from the host (example.com. becomes example.com).",
        "លុបចុចចុងពីម៉ាស៊ីន (example.com. ក្លាយជា example.com)។",
      ),
    ],
    s: [
      { input: "HTTPS://WWW.Example.COM/Path/File.HTML?Q=A\nhttp://EXAMPLE.org./x" },
      { input: "https://BÜCHER.example/Ä", idn: "ascii", removeTrailingDot: true },
    ],
    rel: ["url-normalizer", "internationalized-domain-name-converter", "url-hostname-extractor"],
    refs: ["rfc3986", "rfc5890"],
    run: (o, text) =>
      runNorm(o, text, { ...NORM_OFF, lowerScheme: true, lowerHost: true }, (u) => {
        if (!o.bool("removeTrailingDot", false)) return u;
        const p = parseUri(u);
        if (p.host && p.host.endsWith(".") && !p.host.startsWith("[")) {
          p.host = p.host.slice(0, -1);
          p.authority = buildAuthority(p);
        }
        return recomposeUri(p);
      }),
  }),
  "http-to-https-url-converter": mk({
    kh: "កម្មវិធីបំប្លែង URL ពី HTTP ទៅ HTTPS",
    ov: [
      "Changes http:// to https:// (and ws:// to wss://) in every URL, dropping the default port :80, with an optional list of hosts to which the change is limited.",
      "ប្តូរ http:// ទៅ https:// (និង ws:// ទៅ wss://) ក្នុង URL នីមួយៗ ដោយលុបច្រកលំនាំដើម :80 ជាមួយបញ្ជីម៉ាស៊ីនជាជម្រើសដែលកំណត់ការផ្លាស់ប្តូរ។",
    ],
    use: [
      "Use it when migrating a site to HTTPS, fixing mixed-content warnings in a list of resources or updating bookmarks.",
      "ប្រើពេលផ្លាស់ប្តូរគេហទំព័រទៅ HTTPS ជួសជុលការព្រមានមាតិកាចម្រុះក្នុងបញ្ជីធនធាន ឬធ្វើបច្ចុប្បន្នភាពចំណាំ។",
    ],
    lim: lim(
      "The conversion is textual: it does not check that the host serves HTTPS, that the certificate is valid or that the same path exists there, so test the results. A custom port such as :8080 is kept and may not speak TLS.",
      "ការបំប្លែងជាអត្ថបទ៖ វាមិនពិនិត្យថាម៉ាស៊ីនបម្រើ HTTPS វិញ្ញាបនបត្រត្រឹមត្រូវ ឬ path ដូចគ្នាមាននៅទីនោះទេ ដូច្នេះសាកល្បងលទ្ធផល។ ច្រកផ្ទាល់ខ្លួនដូច :8080 ត្រូវបានរក្សា ហើយអាចមិននិយាយ TLS។",
    ),
    opts: [
      ta(
        "onlyHosts",
        "Limit to these hosts, one per line (*.example.com allowed); empty converts every host.",
        "កំណត់ត្រឹមម៉ាស៊ីនទាំងនេះ មួយក្នុងមួយបន្ទាត់ (*.example.com អនុញ្ញាត); ទទេបំប្លែងគ្រប់ម៉ាស៊ីន។",
      ),
    ],
    s: [
      { input: "http://example.com/a\nhttp://example.com:80/b\nhttp://example.com:8080/c\nws://chat.example.com/s\nhttps://example.com/d" },
      { input: "http://example.com/a\nhttp://other.test/b", onlyHosts: "example.com" },
    ],
    rel: ["https-to-http-url-converter", "url-protocol-replacer", "url-normalizer"],
    refs: ["rfc9110", "rfc6455", "rfc3986"],
    run: (o, text) => scheme(o, text, "https"),
  }),
  "https-to-http-url-converter": mk({
    kh: "កម្មវិធីបំប្លែង URL ពី HTTPS ទៅ HTTP",
    ov: [
      "Changes https:// to http:// (and wss:// to ws://) in every URL, dropping the default port :443, optionally limited to listed hosts. The result is marked as insecure.",
      "ប្តូរ https:// ទៅ http:// (និង wss:// ទៅ ws://) ក្នុង URL នីមួយៗ ដោយលុបច្រកលំនាំដើម :443 ជាជម្រើសកំណត់ត្រឹមម៉ាស៊ីនដែលបានរាយ។ លទ្ធផលត្រូវបានសម្គាល់ថាមិនមានសុវត្ថិភាព។",
    ],
    use: [
      "Use it only for local test servers, old devices or reproducing a plain-HTTP bug. Never use it for pages with logins or personal data.",
      "ប្រើសម្រាប់ម៉ាស៊ីនបម្រើសាកល្បងក្នុងស្រុក ឧបករណ៍ចាស់ ឬបង្កើតកំហុស HTTP ធម្មតាឡើងវិញតែប៉ុណ្ណោះ។ កុំប្រើសម្រាប់ទំព័រដែលមានការចូល ឬទិន្នន័យផ្ទាល់ខ្លួនឡើយ។",
    ],
    lim: lim(
      "Plain HTTP can be read and changed by anyone on the network, and sites with HSTS or HTTPS-only redirects will send the browser back to HTTPS. A custom TLS port such as :8443 is kept and will not work over plain HTTP.",
      "HTTP ធម្មតាអាចត្រូវបានអាន និងផ្លាស់ប្តូរដោយអ្នកណាម្នាក់លើបណ្តាញ ហើយគេហទំព័រដែលមាន HSTS ឬការបញ្ជូនបន្ត HTTPS តែប៉ុណ្ណោះនឹងបញ្ជូនកម្មវិធីរុករកត្រឡប់ទៅ HTTPS។ ច្រក TLS ផ្ទាល់ខ្លួនដូច :8443 ត្រូវបានរក្សា ហើយនឹងមិនដំណើរការលើ HTTP ធម្មតា។",
    ),
    opts: [
      ta(
        "onlyHosts",
        "Limit to these hosts, one per line (*.example.com allowed); empty converts every host.",
        "កំណត់ត្រឹមម៉ាស៊ីនទាំងនេះ មួយក្នុងមួយបន្ទាត់ (*.example.com អនុញ្ញាត); ទទេបំប្លែងគ្រប់ម៉ាស៊ីន។",
      ),
    ],
    s: [
      { input: "https://localhost/a\nhttps://localhost:443/b\nhttps://dev.example.com:8443/c\nwss://chat.example.com/s" },
      { input: "https://dev.test/a\nhttps://example.com/b", onlyHosts: "*.test\ndev.test" },
    ],
    rel: ["http-to-https-url-converter", "url-protocol-replacer", "url-normalizer"],
    refs: ["rfc9110", "rfc6455", "rfc3986"],
    run: (o, text) => scheme(o, text, "http"),
  }),
  "relative-to-absolute-url-converter": mk({
    kh: "កម្មវិធីបំប្លែង URL ធៀបទៅជាពេញលេញ",
    ov: [
      "Converts relative references to absolute URLs against a base URL with the RFC 3986 algorithm or with the browser URL engine (WHATWG), which differ for backslashes, tabs and some edge cases.",
      "បំប្លែងឯកសារយោងធៀបទៅជា URL ពេញលេញទល់នឹង URL មូលដ្ឋានដោយក្បួនដោះស្រាយ RFC 3986 ឬដោយម៉ាស៊ីន URL របស់កម្មវិធីរុករក (WHATWG) ដែលខុសគ្នាលើ backslash tab និងករណីគែមមួយចំនួន។",
    ],
    use: [
      "Use it to expand scraped hrefs, sitemap entries or redirect Location values before comparing or fetching them.",
      "ប្រើដើម្បីពង្រីក href ដែលទាញយក ធាតុ sitemap ឬតម្លៃ Location នៃការបញ្ជូនបន្តមុនប្រៀបធៀប ឬទាញយក។",
    ],
    lim: limit(
      "A <base href> element or a Content-Location header in the real page is not read: give the effective base yourself. The WHATWG engine cleans the result (lower-cased host, escapes added) while the RFC engine keeps the text as it resolves.",
      "ធាតុ <base href> ឬក្បាល Content-Location ក្នុងទំព័រពិតមិនត្រូវបានអានទេ៖ ផ្តល់មូលដ្ឋានមានប្រសិទ្ធភាពដោយខ្លួនឯង។ ម៉ាស៊ីន WHATWG សម្អាតលទ្ធផល (ម៉ាស៊ីនអក្សរតូច បន្ថែម escape) ខណៈដែលម៉ាស៊ីន RFC រក្សាអត្ថបទដូចដែលវាដោះស្រាយ។",
      { bulk: true },
    ),
    opts: [
      O.base,
      se(
        "engine",
        ["rfc3986", "whatwg"],
        "rfc3986",
        "rfc3986 (text based) or whatwg (browser URL engine).",
        "rfc3986 (ផ្អែកលើអត្ថបទ) ឬ whatwg (ម៉ាស៊ីន URL កម្មវិធីរុករក)។",
      ),
    ],
    s: [
      {
        input: "../img/a.png\n/root.css\n?page=2\n#top\n//cdn.example.com/x.js\nhttps://other.test/abs",
        base: "https://example.com/blog/post/index.html",
      },
      { input: "a b/c d", base: "https://example.com/dir/", engine: "whatwg" },
    ],
    rel: ["absolute-url-generator", "absolute-to-relative-url-converter", "url-dot-segment-resolver"],
    refs: ["rfc3986", "whatwg-url"],
    run: (o, text) => {
      const base = (o.str("base", "", true) as string).trim();
      const whatwg = o.choice("engine", ["rfc3986", "whatwg"], "rfc3986") === "whatwg";
      const rows = readLines(text, true).map((r) => {
        if (!whatwg) return absolutize(base, r);
        try {
          return new URL(r, base).href;
        } catch {
          return fail("badBaseOrRef", { value: r.slice(0, 60) });
        }
      });
      return out(rows.join("\n"), "absolute.txt", { count: rows.length });
    },
  }),
  "absolute-to-relative-url-converter": mk({
    kh: "កម្មវិធីបំប្លែង URL ពេញលេញទៅជាធៀប",
    ov: [
      "Shortens absolute URLs to the shortest reference that resolves back to them from a base URL: ../a.png, ?page=2, #top, /root/path or //host/path. URLs on another origin are kept absolute or written network-path.",
      "កាត់ URL ពេញលេញទៅជាឯកសារយោងខ្លីបំផុតដែលដោះស្រាយត្រឡប់ទៅវាពី URL មូលដ្ឋាន៖ ../a.png ?page=2 #top /root/path ឬ //host/path។ URL លើ origin ផ្សេងត្រូវបានរក្សាជាពេញលេញ ឬសរសេរជា network-path។",
    ],
    use: [
      "Use it to make static HTML portable between domains, or to shrink repeated links in generated pages.",
      "ប្រើដើម្បីធ្វើឲ្យ HTML ស្ថិតិអាចចល័តរវាងដែន ឬបង្រួមតំណដដែលៗក្នុងទំព័រដែលបានបង្កើត។",
    ],
    lim: limit(
      "Every result is built for the base you give: it breaks when the page is served from another path, and a <base> element changes what relative links mean. Fragment-only and query-only forms assume the same document.",
      "លទ្ធផលនីមួយៗត្រូវបានបង្កើតសម្រាប់មូលដ្ឋានដែលអ្នកផ្តល់៖ វាខូចពេលទំព័រត្រូវបានបម្រើពី path ផ្សេង ហើយធាតុ <base> ផ្លាស់ប្តូរអត្ថន័យនៃតំណធៀប។ ទម្រង់ fragment តែប៉ុណ្ណោះ និង query តែប៉ុណ្ណោះសន្មត់ថាឯកសារដូចគ្នា។",
      { bulk: true },
    ),
    opts: [
      O.base,
      se(
        "style",
        ["relative", "absolutePath", "networkPath"],
        "relative",
        "relative (../a), absolutePath (/a/b) or networkPath (//host/a).",
        "relative (../a) absolutePath (/a/b) ឬ networkPath (//host/a)។",
      ),
      se(
        "otherOrigin",
        ["keep", "networkPath"],
        "keep",
        "For another host: keep the absolute URL or write //host/path when the scheme matches.",
        "សម្រាប់ម៉ាស៊ីនផ្សេង៖ រក្សា URL ពេញលេញ ឬសរសេរ //host/path ពេល scheme ត្រូវគ្នា។",
      ),
    ],
    s: [
      {
        input: "https://example.com/blog/img/a.png\nhttps://example.com/blog/post/index.html?x=1#t\nhttps://cdn.test/lib.js",
        base: "https://example.com/blog/post/index.html",
      },
      {
        input: "https://example.com/a/b\nhttps://other.test/c",
        base: "https://example.com/x/y",
        style: "absolutePath",
        otherOrigin: "networkPath",
      },
    ],
    rel: ["relative-url-generator", "relative-to-absolute-url-converter", "url-path-normalizer"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const base = (o.str("base", "", true) as string).trim();
      const style = o.choice("style", ["relative", "absolutePath", "networkPath"], "relative");
      const cross = o.choice("otherOrigin", ["keep", "networkPath"], "keep");
      const B = parseUri(base);
      const rows = readLines(text, true).map((t) => {
        const T = parseUri(t);
        const same =
          T.scheme?.toLowerCase() === B.scheme?.toLowerCase() && (T.authority ?? "").toLowerCase() === (B.authority ?? "").toLowerCase();
        return same ? relativize(base, t, style) : cross === "networkPath" ? relativize(base, t, "networkPath") : t;
      });
      return out(rows.join("\n"), "relative.txt", { count: rows.length });
    },
  }),
  "url-base-path-replacer": mk({
    kh: "កម្មវិធីជំនួស path មូលដ្ឋាននៃ URL",
    ov: [
      "Replaces the beginning of every URL (an old base such as https://old.example.com/blog) with a new base, matching whole path segments so /blog does not match /blogger. URLs with another start are kept.",
      "ជំនួសការចាប់ផ្តើមនៃ URL នីមួយៗ (មូលដ្ឋានចាស់ដូច https://old.example.com/blog) ដោយមូលដ្ឋានថ្មី ផ្គូផ្គងផ្នែក path ទាំងមូល ដូច្នេះ /blog មិនផ្គូផ្គង /blogger។ URL ដែលមានការចាប់ផ្តើមផ្សេងត្រូវបានរក្សា។",
    ],
    use: [
      "Use it to rewrite links after moving a section to another domain or folder, or to build a redirect map.",
      "ប្រើដើម្បីសរសេរតំណឡើងវិញបន្ទាប់ពីផ្លាស់ប្តូរផ្នែកមួយទៅដែន ឬថតផ្សេង ឬបង្កើតផែនទីបញ្ជូនបន្ត។",
    ],
    lim: lim(
      "The scheme and host are compared without regard to case, the path part case-sensitively and by whole segments; query and fragment are kept. Links stored percent-encoded differently from your old base will not match, so normalize both first.",
      "scheme និងម៉ាស៊ីនត្រូវបានប្រៀបធៀបដោយមិនគិតអក្សរធំតូច ផ្នែក path ប្រកាន់អក្សរធំតូច និងតាមផ្នែកទាំងមូល; query និង fragment ត្រូវបានរក្សា។ តំណដែលរក្សាទុក percent-encode ខុសពីមូលដ្ឋានចាស់របស់អ្នកនឹងមិនផ្គូផ្គងទេ ដូច្នេះធ្វើឲ្យទាំងពីរជាស្តង់ដារជាមុន។",
    ),
    opts: [
      tx("oldBase", "https://old.example.com/blog", "The base to replace.", "មូលដ្ឋានដែលត្រូវជំនួស។"),
      tx("newBase", "https://www.example.com/news", "The new base.", "មូលដ្ឋានថ្មី។"),
    ],
    s: [
      {
        input:
          "https://old.example.com/blog/post-1?x=1\nhttps://old.example.com/blogger/a\nhttps://other.test/blog/x\nhttps://OLD.example.com/blog",
        oldBase: "https://old.example.com/blog",
        newBase: "https://www.example.com/news",
      },
      { input: "/docs/v1/intro\n/docs/v1\n/docs/v10/a", oldBase: "/docs/v1", newBase: "/docs/latest" },
    ],
    rel: ["url-domain-replacer", "url-path-replacer", "url-protocol-replacer"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const oldB = (o.str("oldBase", "", true) as string).trim().replace(/\/+$/, "");
      const newB = (o.str("newBase", "", true) as string).trim().replace(/\/+$/, "");
      const m = /^([A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]*)?(.*)$/.exec(oldB) as RegExpExecArray;
      const oldOrigin = (m[1] ?? "").toLowerCase();
      const oldPath = m[2];
      let changed = 0;
      const lines = readLines(text, true);
      const rows = lines.map((l) => {
        const p = /^([A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]*)?([^?#]*)(.*)$/.exec(l) as RegExpExecArray;
        if ((p[1] ?? "").toLowerCase() !== oldOrigin) return l;
        const path = p[2];
        if (path !== oldPath && !path.startsWith(`${oldPath}/`)) return l;
        changed += 1;
        return `${newB}${path.slice(oldPath.length)}${p[3]}`;
      });
      return out(rows.join("\n"), "urls.txt", { lines: lines.length, changed, unchanged: lines.length - changed });
    },
  }),
  "url-domain-replacer": mk({
    kh: "កម្មវិធីជំនួសដែននៃ URL",
    ov: [
      "Replaces the host of every URL: an exact host (old.example.com), the registrable domain while keeping subdomains (shop.old.com becomes shop.new.com) or every host. Scheme, port, credentials, path, query and fragment stay.",
      "ជំនួសម៉ាស៊ីននៃ URL នីមួយៗ៖ ម៉ាស៊ីនពិតប្រាកដ (old.example.com) ដែនចុះបញ្ជីខណៈរក្សាដែនរង (shop.old.com ក្លាយជា shop.new.com) ឬគ្រប់ម៉ាស៊ីន។ Scheme ច្រក ព័ត៌មានផ្ទៀងផ្ទាត់ path query និង fragment នៅដដែល។",
    ],
    use: [
      "Use it for domain migrations, switching a list of links between production, staging and local hosts, or anonymising log URLs.",
      "ប្រើសម្រាប់ការផ្លាស់ប្តូរដែន ប្តូរបញ្ជីតំណរវាងម៉ាស៊ីន production staging និងក្នុងស្រុក ឬធ្វើឲ្យ URL ក្នុងកំណត់ហេតុអនាមិក។",
    ],
    lim: lim(
      "Registrable-domain mode uses the public suffix list bundled with the app (co.uk style suffixes are handled; IP hosts and unknown suffixes are left alone). Replacing the host does not touch absolute links hidden in the path or query, and HTTPS certificates must exist for the new host.",
      "របៀបដែនចុះបញ្ជីប្រើបញ្ជី public suffix ដែលភ្ជាប់មកជាមួយកម្មវិធី (suffix ស្ទីល co.uk ត្រូវបានគ្រប់គ្រង; ម៉ាស៊ីន IP និង suffix មិនស្គាល់ត្រូវបានទុក)។ ការជំនួសម៉ាស៊ីនមិនប៉ះពាល់តំណពេញលេញដែលលាក់ក្នុង path ឬ query ទេ ហើយវិញ្ញាបនបត្រ HTTPS ត្រូវតែមានសម្រាប់ម៉ាស៊ីនថ្មី។",
    ),
    opts: [
      se(
        "mode",
        ["host", "registrable", "all"],
        "registrable",
        "host: exact match; registrable: replace the domain keep subdomains; all: replace every host.",
        "host៖ ផ្គូផ្គងពិតប្រាកដ; registrable៖ ជំនួសដែនរក្សាដែនរង; all៖ ជំនួសគ្រប់ម៉ាស៊ីន។",
      ),
      tx(
        "oldHost",
        "old.com",
        "Host or registrable domain to replace (not used in all mode).",
        "ម៉ាស៊ីន ឬដែនចុះបញ្ជីដែលត្រូវជំនួស (មិនប្រើក្នុងរបៀប all)។",
      ),
      tx("newHost", "new.com", "The replacement.", "ការជំនួស។"),
      bo("keepPort", true, "Keep the port.", "រក្សាច្រក។"),
    ],
    s: [
      {
        input: "https://old.com/a\nhttps://shop.old.com:8443/b?x=1\nhttps://www.other.org/c",
        mode: "registrable",
        oldHost: "old.com",
        newHost: "new.com",
      },
      { input: "http://a.test/x\nhttp://b.test/y", mode: "all", newHost: "localhost:3000", keepPort: false },
    ],
    rel: ["url-base-path-replacer", "url-protocol-replacer", "url-hostname-extractor"],
    refs: ["public-suffix", "rfc3986"],
    run: async (o, text) => {
      const mode = o.choice("mode", ["host", "registrable", "all"], "registrable");
      const oldH = (o.str("oldHost", "") ?? "").trim().toLowerCase();
      const newH = (o.str("newHost", "", true) as string).trim();
      if (mode !== "all" && !oldH) fail("emptyInput", { name: "oldHost" });
      if (/[/?#@\s]/.test(newH)) fail("badHost", { host: newH });
      let changed = 0;
      const lines = readLines(text, true);
      const rows: string[] = [];
      for (const l of lines) {
        const p = parseUri(l);
        if (p.host === undefined || p.host === "") {
          rows.push(l);
          continue;
        }
        const h = p.host.toLowerCase();
        let next: string | null = null;
        if (mode === "all") next = newH;
        else if (mode === "host") next = h === oldH ? newH : null;
        else if (h === oldH || h.endsWith(`.${oldH}`)) {
          const r = await psl(h);
          if (r.domain === oldH || h === oldH) next = `${h.slice(0, h.length - oldH.length)}${newH}`;
        }
        if (next === null) {
          rows.push(l);
          continue;
        }
        const np = /^(.*?)(?::(\d+))?$/.exec(next) as RegExpExecArray;
        p.host = np[1];
        if (np[2] !== undefined) p.port = np[2];
        else if (!o.bool("keepPort", true)) delete p.port;
        p.authority = buildAuthority(p);
        changed += 1;
        rows.push(recomposeUri(p));
      }
      return out(rows.join("\n"), "urls.txt", { lines: lines.length, changed, unchanged: lines.length - changed });
    },
  }),
  "url-protocol-replacer": mk({
    kh: "កម្មវិធីជំនួសពិធីការ URL",
    ov: [
      "Replaces the scheme of every URL (or only URLs with a chosen old scheme): http to https, ftp to sftp, a custom app scheme to another. Optionally converts the default port of the old scheme to that of the new one.",
      "ជំនួស scheme នៃ URL នីមួយៗ (ឬតែ URL ដែលមាន scheme ចាស់ដែលបានជ្រើស)៖ http ទៅ https ftp ទៅ sftp scheme កម្មវិធីផ្ទាល់ខ្លួនទៅមួយទៀត។ ជាជម្រើសបំប្លែងច្រកលំនាំដើមនៃ scheme ចាស់ទៅជារបស់ scheme ថ្មី។",
    ],
    use: [
      "Use it for protocol migrations, switching a list of ws/wss endpoints, or moving custom-scheme links between app versions.",
      "ប្រើសម្រាប់ការផ្លាស់ប្តូរពិធីការ ប្តូរបញ្ជី endpoint ws/wss ឬផ្លាស់ប្តូរតំណ scheme ផ្ទាល់ខ្លួនរវាងកំណែកម្មវិធី។",
    ],
    lim: lim(
      "It rewrites text only: the new scheme may not use the same port, authority or path rules and the target server may not speak it. Schemes that run code (javascript, data, vbscript) are refused as the new scheme.",
      "វាសរសេរអត្ថបទឡើងវិញតែប៉ុណ្ណោះ៖ scheme ថ្មីអាចមិនប្រើច្រក authority ឬច្បាប់ path ដូចគ្នា ហើយម៉ាស៊ីនបម្រើគោលដៅអាចមិននិយាយវា។ scheme ដែលដំណើរការកូដ (javascript data vbscript) ត្រូវបានបដិសេធជា scheme ថ្មី។",
    ),
    opts: [
      tx("from", "", "Only replace this scheme (empty replaces every scheme).", "ជំនួសតែ scheme នេះ (ទទេជំនួសគ្រប់ scheme)។"),
      tx("to", "https", "The new scheme, without ://.", "scheme ថ្មី ដោយគ្មាន ://។"),
      bo(
        "convertPort",
        true,
        "When the port is the old scheme's default, drop it (the new scheme's default applies).",
        "ពេលច្រកជាលំនាំដើមរបស់ scheme ចាស់ លុបវា (លំនាំដើមរបស់ scheme ថ្មីអនុវត្ត)។",
      ),
    ],
    s: [
      { input: "http://example.com/a\nftp://files.example.com/b\nhttp://example.com:80/c", from: "http", to: "https" },
      { input: "myapp://open/1\nmyapp://open/2", from: "myapp", to: "com-example-app", convertPort: false },
    ],
    rel: ["http-to-https-url-converter", "https-to-http-url-converter", "mobile-app-url-scheme-generator"],
    refs: ["rfc3986", "iana-uri-schemes"],
    run: (o, text) => {
      const to = (o.str("to", "", true) as string).trim().replace(/:\/*$/, "").toLowerCase();
      const from = (o.str("from", "") ?? "").trim().replace(/:\/*$/, "").toLowerCase();
      if (!/^[a-z][a-z0-9+.-]*$/.test(to)) fail("badScheme", { scheme: to });
      if (["javascript", "data", "vbscript"].includes(to)) fail("dangerousScheme", { scheme: to });
      const lines = readLines(text, true);
      let changed = 0;
      const rows = lines.map((l) => {
        const p = parseUri(l);
        if (p.scheme === undefined) return l;
        const sc = p.scheme.toLowerCase();
        if ((from && sc !== from) || sc === to) return l;
        if (o.bool("convertPort", true) && p.port !== undefined) {
          const dp: Record<string, string> = { http: "80", https: "443", ftp: "21", ws: "80", wss: "443", ssh: "22", sftp: "22" };
          if (dp[sc] !== undefined && dp[sc] === String(Number(p.port))) {
            delete p.port;
            p.authority = buildAuthority(p);
          }
        }
        p.scheme = to;
        changed += 1;
        return recomposeUri(p);
      });
      return out(rows.join("\n"), "urls.txt", { lines: lines.length, changed });
    },
  }),
  "url-path-replacer": mk({
    kh: "កម្មវិធីជំនួស path នៃ URL",
    ov: [
      "Replaces the path of every URL: set a completely new path, find and replace literal text inside the path, or replace the segment at a position. Query and fragment stay as written.",
      "ជំនួស path នៃ URL នីមួយៗ៖ កំណត់ path ថ្មីទាំងស្រុង ស្វែងរក និងជំនួសអត្ថបទក្នុង path ឬជំនួសផ្នែកនៅទីតាំងមួយ។ Query និង fragment នៅដូចដែលសរសេរ។",
    ],
    use: [
      "Use it to rename a route across a list of links (/v1/ to /v2/), swap a language segment (/en/ to /km/) or point many URLs to one landing page.",
      "ប្រើដើម្បីប្តូរឈ្មោះផ្លូវក្នុងបញ្ជីតំណ (/v1/ ទៅ /v2/) ប្តូរផ្នែកភាសា (/en/ ទៅ /km/) ឬចង្អុល URL ច្រើនទៅទំព័រចុះចតតែមួយ។",
    ],
    lim: lim(
      "Find and replace is literal (no regular expressions) and works on the encoded path text; a replacement segment is percent-encoded for you. A result with a path that does not start with / is rejected for URLs that have a host.",
      "ការស្វែងរក និងជំនួសជាអក្សរ (គ្មានកន្សោមធម្មតា) ហើយធ្វើការលើអត្ថបទ path ដែលអ៊ិនកូដ; ផ្នែកជំនួសត្រូវបាន percent-encode ឲ្យអ្នក។ លទ្ធផលដែលមាន path មិនចាប់ផ្តើមដោយ / ត្រូវបានបដិសេធសម្រាប់ URL ដែលមានម៉ាស៊ីន។",
    ),
    opts: [
      se(
        "mode",
        ["findReplace", "setPath", "replaceSegment"],
        "findReplace",
        "findReplace: literal text; setPath: new path; replaceSegment: segment at index.",
        "findReplace៖ អត្ថបទ; setPath៖ path ថ្មី; replaceSegment៖ ផ្នែកនៅលិបិក្រម។",
      ),
      tx("find", "/v1/", "Text to find in the path (findReplace).", "អត្ថបទដែលត្រូវរកក្នុង path (findReplace)។"),
      tx(
        "replace",
        "/v2/",
        "Replacement text (findReplace), new path (setPath) or new segment (replaceSegment).",
        "អត្ថបទជំនួស (findReplace) path ថ្មី (setPath) ឬផ្នែកថ្មី (replaceSegment)។",
      ),
      nu(
        "index",
        1,
        -50,
        50,
        "replaceSegment: segment position (1 is the first, -1 the last).",
        "replaceSegment៖ ទីតាំងផ្នែក (១ ជាដំបូង -១ ជាចុង)។",
      ),
      bo("caseSensitive", true, "findReplace: match letter case.", "findReplace៖ ផ្គូផ្គងអក្សរធំតូច។"),
      bo("all", true, "findReplace: replace every occurrence, not only the first.", "findReplace៖ ជំនួសគ្រប់ការកើតឡើង មិនមែនតែដំបូង។"),
    ],
    s: [
      { input: "https://example.com/api/v1/users/7?x=1\nhttps://example.com/api/v1/items", find: "/v1/", replace: "/v2/" },
      { input: "https://example.com/en/about\nhttps://example.com/en/contact", mode: "replaceSegment", index: 1, replace: "km" },
    ],
    rel: ["url-base-path-replacer", "url-path-builder", "url-domain-replacer"],
    refs: ["rfc3986"],
    run: (o, text) => {
      const mode = o.choice("mode", ["findReplace", "setPath", "replaceSegment"], "findReplace");
      const find = o.str("find", "", false, null, 10_000) ?? "";
      const rep = o.str("replace", "", false, null, 10_000) ?? "";
      const lines = readLines(text, true);
      let changed = 0;
      const rows = lines.map((l) => {
        const p = parseUri(l);
        const before = p.path;
        if (mode === "setPath")
          p.path = rep
            .split("/")
            .map((s) => encodeComponent(s, "segment"))
            .join("/");
        else if (mode === "findReplace") {
          if (find === "") fail("emptyInput", { name: "find" });
          const hay = o.bool("caseSensitive", true) ? p.path : p.path.toLowerCase();
          const needle = o.bool("caseSensitive", true) ? find : find.toLowerCase();
          let outp = "";
          let i = 0;
          const all = o.bool("all", true);
          for (;;) {
            const j = hay.indexOf(needle, i);
            if (j < 0) break;
            outp += p.path.slice(i, j) + rep;
            i = j + needle.length;
            if (!all) break;
          }
          p.path = outp + p.path.slice(i);
        } else {
          const segs = p.path.split("/");
          const real = segs.map((s, k) => ({ s, k })).filter((x) => x.k > 0 && x.s !== "");
          const idx = o.int("index", 1, -50, 50);
          const t = real[idx > 0 ? idx - 1 : real.length + idx];
          if (t) {
            segs[t.k] = encodeComponent(rep, "segment");
            p.path = segs.join("/");
          }
        }
        if (p.authority !== undefined && p.path !== "" && !p.path.startsWith("/")) fail("pathNeedsSlash", { path: p.path.slice(0, 40) });
        if (p.path !== before) changed += 1;
        return recomposeUri(p);
      });
      return out(rows.join("\n"), "urls.txt", { lines: lines.length, changed });
    },
  }),
  "url-batch-formatter": mk({
    kh: "កម្មវិធីរៀបចំទម្រង់ URL ជាបណ្តុំ",
    ov: [
      "Runs a pipeline of formatting steps over a whole list in one pass (case, ports, dot segments, slashes, tracking parameters, fragment, query sorting, credentials, protocol, www, IDN), then removes duplicates and sorts the list. Shows a before and after table if you want.",
      "ដំណើរការខ្សែសង្វាក់នៃជំហានរៀបចំទម្រង់លើបញ្ជីទាំងមូលក្នុងដំណើរតែមួយ (អក្សរធំតូច ច្រក ផ្នែក dot slash ប៉ារ៉ាម៉ែត្រតាមដាន fragment ការតម្រៀប query ព័ត៌មានផ្ទៀងផ្ទាត់ ពិធីការ www IDN) បន្ទាប់មកលុបស្ទួន និងតម្រៀបបញ្ជី។ បង្ហាញតារាងមុន និងក្រោយ បើអ្នកចង់បាន។",
    ],
    use: [
      "Use it to prepare a clean, unique link list from a crawl export, a sitemap, a log extract or a spreadsheet column.",
      "ប្រើដើម្បីរៀបចំបញ្ជីតំណស្អាត និងមិនស្ទួនពីការនាំចេញ crawl sitemap ការទាញយកកំណត់ហេតុ ឬជួរឈរសៀវភៅបញ្ជី។",
    ],
    lim: lim(
      "Every step is a text rule and none of them contacts the sites, so duplicates that only a server could identify remain; the order of steps is fixed (credentials, scheme, host, port, path, query, fragment) and the default is the RFC 3986 normalization only. Lines are kept in order unless sorting is chosen.",
      "ជំហាននីមួយៗជាច្បាប់អត្ថបទ ហើយគ្មានមួយណាទាក់ទងគេហទំព័រទេ ដូច្នេះស្ទួនដែលមានតែម៉ាស៊ីនបម្រើអាចកំណត់នៅដដែល; លំដាប់ជំហានថេរ (ព័ត៌មានផ្ទៀងផ្ទាត់ scheme ម៉ាស៊ីន ច្រក path query fragment) ហើយលំនាំដើមគឺគ្រាន់តែការធ្វើឲ្យជាស្តង់ដារ RFC 3986។ បន្ទាត់ត្រូវបានរក្សាតាមលំដាប់ លុះត្រាតែជ្រើសការតម្រៀប។",
    ),
    opts: [
      ...opt(
        "lowerScheme",
        "lowerHost",
        "upperEscapes",
        "decodeUnreserved",
        "dotSegments",
        "removeDefaultPort",
        "emptyPath",
        "dupSlashes",
        "trailingSlash",
        "removeTracking",
        "removeEmpty",
        "sortQuery",
        "removeFragment",
        "removeQuery",
        "removeCredentials",
        "protocol",
        "www",
        "idn",
        "removeNames",
      ),
      bo("dedupe", true, "Remove duplicate results (keeps the first).", "លុបលទ្ធផលស្ទួន (រក្សាដំបូង)។"),
      bo("sortLines", false, "Sort the result alphabetically.", "តម្រៀបលទ្ធផលតាមអក្ខរក្រម។"),
      se(
        "output",
        ["lines", "table"],
        "lines",
        "lines prints the formatted URLs; table shows input, result and steps.",
        "lines បោះពុម្ព URL ដែលបានរៀបចំ; table បង្ហាញទិន្នន័យ លទ្ធផល និងជំហាន។",
      ),
    ],
    s: [
      {
        input: "HTTP://Example.com:80/a/./b?utm_source=x&b=1\nhttp://example.com/a/b?b=1\nhttps://example.com/c#top",
        removeTracking: true,
        removeFragment: true,
      },
      {
        input: "https://a.test//x/?q=2&p=1\nhttps://a.test/x?p=1&q=2",
        dupSlashes: true,
        sortQuery: true,
        trailingSlash: "remove",
        output: "table",
      },
    ],
    rel: ["url-normalizer", "url-canonicalizer", "bulk-url-validator"],
    refs: ["rfc3986", "whatwg-url", "google-canonical"],
    run: (o, text) => {
      const lines = readLines(text, true);
      const preset = {
        ...NORM_OFF,
        lowerScheme: true,
        lowerHost: true,
        upperEscapes: true,
        decodeUnreserved: true,
        dotSegments: true,
        removeDefaultPort: true,
        emptyPath: true,
      };
      const probe = runNorm(o, lines.join("\n"), preset);
      const results = probe.text.split("\n").filter((_, i) => i < lines.length);
      const rows = lines.map((l, i) => ({ input: l, result: results[i] }));
      let list = rows.map((r) => r.result);
      if (o.bool("dedupe", true)) list = [...new Set(list)];
      if (o.bool("sortLines", false)) list = list.slice().sort();
      if (o.choice("output", ["lines", "table"], "lines") === "table")
        return {
          total: lines.length,
          unique: new Set(results).size,
          changed: rows.filter((r) => r.input !== r.result).length,
          results: rows.slice(0, 1000),
        };
      return out(list.join("\n"), "urls.txt", {
        lines: lines.length,
        output: list.length,
        duplicatesRemoved: o.bool("dedupe", true) ? results.length - list.length : 0,
        changed: rows.filter((r) => r.input !== r.result).length,
      });
    },
  }),
};

function scheme(o: import("../core/kit").Opts, text: string, to: "https" | "http") {
  const only = listOpt(o, "onlyHosts");
  const match = only.length ? hostMatcher(only) : () => true;
  const lines = readLines(text, true);
  let changed = 0;
  const rows = lines.map((l) => {
    const p = parseUri(l);
    if (!p.host || !match(p.host.replace(/^\[|\]$/g, ""))) return l;
    const r = transform(l, { ...NORM_OFF, protocol: to });
    if (r.url !== l) changed += 1;
    return r.url;
  });
  return out(rows.join("\n"), "urls.txt", {
    lines: lines.length,
    changed,
    secure: to === "https",
    ...(to === "http" ? { warning: "insecureHttp" } : {}),
  });
}
