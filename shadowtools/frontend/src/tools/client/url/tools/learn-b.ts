/* Reference pages, part 2: characters, normalization, patterns, redirects and domain names. */
import { sec, type RefDef } from "../core/c-learn";

export const REFS_B: Record<string, RefDef> = {
  "url-reserved-characters-reference": {
    en: "URL Reserved Characters Reference",
    kh: "ឯកសារយោងតួអក្សរ Reserved នៃ URL",
    ov: [
      "Reserved characters have a special meaning as delimiters in a URI: gen-delims : / ? # [ ] @ and sub-delims ! $ & ' ( ) * + , ; =.",
      "តួអក្សរ reserved មានអត្ថន័យពិសេសជាតួកំណត់ក្នុង URI៖ gen-delims : / ? # [ ] @ និង sub-delims ! $ & ' ( ) * + , ; =។",
    ],
    use: [
      "Use it to know which characters you must encode when they are data and which you may leave when they are delimiters.",
      "ប្រើដើម្បីដឹងថាតួអក្សរណាត្រូវ encode ពេលជាទិន្នន័យ និងណាអាចទុកពេលជាតួកំណត់។",
    ],
    limit: [
      "Whether a reserved character is allowed unencoded depends on the component (for example / is allowed in a query but separates path segments).",
      "ថាតើតួ reserved អាចមិន encode បានឬអត់ អាស្រ័យលើ component (ឧទាហរណ៍ / អនុញ្ញាតក្នុង query ប៉ុន្តែបំបែក segment ក្នុង path)។",
    ],
    secs: [
      sec(
        "The two sets",
        "សំណុំទាំងពីរ",
        "gen-delims separate the main components: : / ? # [ ] @. sub-delims are used inside components: ! $ & ' ( ) * + , ; =.",
        "gen-delims បំបែក component ចម្បង៖ : / ? # [ ] @។ sub-delims ប្រើក្នុង component៖ ! $ & ' ( ) * + , ; =។",
      ),
      sec(
        "Data versus delimiter",
        "ទិន្នន័យ ធៀបនឹងតួកំណត់",
        "If the character is data (for example an & inside a value), percent-encode it. If it is a delimiter in its role, leave it. Encoding a delimiter changes the meaning: a%2Fb is one segment, a/b is two.",
        "បើតួអក្សរជាទិន្នន័យ (ឧទាហរណ៍ & ក្នុងតម្លៃ) ត្រូវ percent-encode។ បើវាជាតួកំណត់តាមតួនាទី ទុកវា។ ការ encode តួកំណត់ផ្លាស់ប្តូរអត្ថន័យ៖ a%2Fb ជា segment មួយ ហើយ a/b ជាពីរ។",
      ),
      sec(
        "Where each is allowed",
        "កន្លែងដែលអនុញ្ញាត",
        "Path: sub-delims : @ and /. Query and fragment: also / and ?. Userinfo: sub-delims and :. Brackets only wrap an IPv6 host.",
        "Path៖ sub-delims : @ និង /។ Query និង fragment៖ ក៏មាន / និង ? ដែរ។ Userinfo៖ sub-delims និង :។ តង្កៀបគ្របតែ host IPv6។",
      ),
    ],
    ex: {
      code: "?q=a&b=c        two parameters: q=a and b=c\n?q=a%26b=c      one parameter: q = 'a&b=c'",
      note: ["Encoding the & turns a delimiter into data.", "ការ encode & ប្តូរតួកំណត់ទៅជាទិន្នន័យ។"],
    },
    table: {
      title: ["Reserved characters", "តួអក្សរ reserved"],
      head: [
        ["Char", "តួ"],
        ["Role", "តួនាទី"],
        ["Encoded", "Encode"],
      ],
      rows: [
        [":", ["scheme, port, userinfo", "scheme port userinfo"], "%3A"],
        ["/", ["path separator", "តួបំបែក path"], "%2F"],
        ["?", ["starts query", "ចាប់ផ្តើម query"], "%3F"],
        ["#", ["starts fragment", "ចាប់ផ្តើម fragment"], "%23"],
        ["[ ]", ["IPv6 host", "host IPv6"], "%5B %5D"],
        ["@", ["userinfo end", "ចុង userinfo"], "%40"],
        ["&", ["query pair separator", "តួបំបែកគូ query"], "%26"],
        ["=", ["name/value", "ឈ្មោះ/តម្លៃ"], "%3D"],
        ["+", ["space in forms", "ចន្លោះក្នុងទម្រង់"], "%2B"],
        [";", ["legacy parameter", "ប៉ារ៉ាម៉ែត្រចាស់"], "%3B"],
      ],
    },
    refs: ["rfc3986", "mdn-encodeuricomponent"],
    related: ["percent-encoding-reference", "url-unreserved-characters-reference", "url-path-reference"],
    kw: "delimiter",
    check: () => new URLSearchParams("q=a%26b=c").get("q") === "a&b=c" && new URLSearchParams("q=a&b=c").get("b") === "c",
  },
  "url-unreserved-characters-reference": {
    en: "URL Unreserved Characters Reference",
    kh: "ឯកសារយោងតួអក្សរ Unreserved នៃ URL",
    ov: [
      "Unreserved characters are always safe in a URI: letters A-Z a-z, digits 0-9 and - . _ ~.",
      "តួអក្សរ unreserved សុវត្ថិភាពជានិច្ចក្នុង URI៖ អក្សរ A-Z a-z ខ្ទង់ 0-9 និង - . _ ~។",
    ],
    use: ["Use it to build an encoder that leaves exactly these characters alone.", "ប្រើដើម្បីបង្កើត encoder ដែលទុកតួទាំងនេះតែប៉ុណ្ណោះ។"],
    limit: [
      "Letters here means ASCII letters. é or an Khmer letter is not unreserved and must be percent-encoded as UTF-8.",
      "អក្សរទីនេះមានន័យថាអក្សរ ASCII។ é ឬអក្សរខ្មែរមិនមែន unreserved ទេ ហើយត្រូវ percent-encode ជា UTF-8។",
    ],
    secs: [
      sec(
        "The set",
        "សំណុំ",
        'unreserved = ALPHA / DIGIT / "-" / "." / "_" / "~": 66 characters. Percent-encoded unreserved characters may be decoded without changing the meaning (%7E is ~).',
        'unreserved = ALPHA / DIGIT / "-" / "." / "_" / "~"៖ ៦៦ តួ។ តួ unreserved ដែល percent-encode អាចត្រូវបានបកដោយមិនផ្លាស់ប្តូរអត្ថន័យ (%7E គឺ ~)។',
      ),
      sec(
        "Language differences",
        "ភាពខុសគ្នាតាមភាសា",
        "JavaScript encodeURIComponent also leaves ! ' ( ) *; Java URLEncoder leaves * and encodes ~; Python quote leaves ~ since 3.7. A strict encoder re-encodes the differences.",
        "encodeURIComponent របស់ JavaScript ក៏ទុក ! ' ( ) * ដែរ។ URLEncoder របស់ Java ទុក * ហើយ encode ~។ quote របស់ Python ទុក ~ តាំងពី 3.7។ encoder តឹងរ៉ឹង encode ភាពខុសគ្នាឡើងវិញ។",
      ),
      sec(
        "Normalization",
        "Normalization",
        "Decode percent-encoded unreserved characters and upper-case the hex digits of the rest when comparing URLs (RFC 3986 section 6.2.2.2).",
        "បក percent-encoding នៃតួ unreserved និងធ្វើ hex ដែលនៅសល់ជាអក្សរធំ ពេលប្រៀបធៀប URL (RFC 3986 ផ្នែក 6.2.2.2)។",
      ),
    ],
    ex: {
      code: "encodeURIComponent('-._~')    -> '-._~'\nencodeURIComponent(\"!'()*\") -> \"!'()*\"   (not RFC 3986 safe for all uses)",
      note: [
        "JavaScript leaves five characters that RFC 3986 reserves as sub-delims.",
        "JavaScript ទុកតួប្រាំដែល RFC 3986 រក្សាទុកជា sub-delims។",
      ],
    },
    refs: ["rfc3986", "mdn-encodeuricomponent"],
    related: ["url-reserved-characters-reference", "percent-encoding-reference", "url-normalization-reference"],
    kw: "language",
    check: () => encodeURIComponent("-._~") === "-._~" && encodeURIComponent("!'()*") === "!'()*" && encodeURIComponent("é") === "%C3%A9",
  },
  "absolute-and-relative-url-reference": {
    en: "Absolute and Relative URL Reference",
    kh: "ឯកសារយោងអំពីURL ដាច់ខាត និង URL ធៀប",
    ov: [
      "An absolute URL has a scheme. A relative reference leaves parts out and is resolved against a base URL (the page URL or the base element).",
      "URL absolute មាន scheme។ relative reference ទុកផ្នែកខ្លះចោល ហើយដោះស្រាយធៀបនឹង URL មូលដ្ឋាន (URL ទំព័រ ឬ ធាតុ base)។",
    ],
    use: [
      "Use it to predict how a link such as ../a, /a, a or //host/a resolves.",
      "ប្រើដើម្បីទស្សន៍ទាយថាតំណដូចជា ../a /a a ឬ //host/a ដោះស្រាយយ៉ាងដូចម្តេច។",
    ],
    limit: [
      "The base is usually the document URL, but a <base href> element or an HTTP Content-Location can change it.",
      "មូលដ្ឋានជាធម្មតាគឺ URL ឯកសារ ប៉ុន្តែធាតុ <base href> ឬ Content-Location របស់ HTTP អាចផ្លាស់ប្តូរវា។",
    ],
    secs: [
      sec(
        "Forms of reference",
        "ទម្រង់នៃ reference",
        "Absolute: https://a.test/x. Network-path: //a.test/x. Absolute-path: /x. Relative-path: x or ../x. Query-only: ?q=1. Fragment-only: #top.",
        "Absolute៖ https://a.test/x។ Network-path៖ //a.test/x។ Absolute-path៖ /x។ Relative-path៖ x ឬ ../x។ Query-only៖ ?q=1។ Fragment-only៖ #top។",
      ),
      sec(
        "Resolution",
        "ការដោះស្រាយ",
        "A relative path replaces everything after the last slash of the base path, then dot segments are removed. The base https://a.test/d/e/f with g gives https://a.test/d/e/g.",
        "relative path ជំនួសអ្វីៗបន្ទាប់ពី slash ចុងក្រោយនៃ path មូលដ្ឋាន បន្ទាប់មកលុប dot segment។ មូលដ្ឋាន https://a.test/d/e/f ជាមួយ g ផ្តល់ https://a.test/d/e/g។",
      ),
      sec(
        "Trailing slash matters",
        "Slash ចុងមានសារៈសំខាន់",
        "Against /docs/ the link guide goes to /docs/guide, against /docs it goes to /guide. Many broken relative links come from this.",
        "ធៀបនឹង /docs/ តំណ guide ទៅ /docs/guide ហើយធៀបនឹង /docs វាទៅ /guide។ តំណ relative ខូចជាច្រើនមកពីហេតុនេះ។",
      ),
    ],
    ex: {
      code: "base https://a.test/d/e/f?x=1\ng        -> https://a.test/d/e/g\n../g     -> https://a.test/d/g\n/g       -> https://a.test/g\n//b.test -> https://b.test/\n?y=2     -> https://a.test/d/e/f?y=2\n#s       -> https://a.test/d/e/f?x=1#s",
      note: ["These are the examples of RFC 3986 section 5.4 on a smaller base.", "ទាំងនេះជាឧទាហរណ៍នៃ RFC 3986 ផ្នែក 5.4 លើមូលដ្ឋានតូចជាង។"],
    },
    refs: ["rfc3986", "whatwg-url", "mdn-url"],
    related: ["uri-reference", "url-path-reference", "url-normalization-reference"],
    kw: "resolution",
    check: () => {
      const b = "https://a.test/d/e/f?x=1";
      return (
        new URL("g", b).href === "https://a.test/d/e/g" &&
        new URL("../g", b).href === "https://a.test/d/g" &&
        new URL("/g", b).href === "https://a.test/g" &&
        new URL("//b.test", b).href === "https://b.test/" &&
        new URL("?y=2", b).href === "https://a.test/d/e/f?y=2" &&
        new URL("#s", b).href === "https://a.test/d/e/f?x=1#s"
      );
    },
  },
  "url-normalization-reference": {
    en: "URL Normalization Reference",
    kh: "ឯកសារយោងអំពីការធ្វើឱ្យ URL មានទម្រង់ស្តង់ដារ",
    ov: [
      "Normalization rewrites a URL into a standard form so that equivalent URLs compare equal, using only changes that do not change what it identifies.",
      "Normalization សរសេរ URL ឡើងវិញជាទម្រង់ស្តង់ដារ ដើម្បីឲ្យ URL ស្មើគ្នាប្រៀបធៀបស្មើ ដោយប្រើតែការផ្លាស់ប្តូរដែលមិនប្តូរអ្វីដែលវាកំណត់។",
    ],
    use: ["Use it to deduplicate links, build cache keys and compare URLs.", "ប្រើដើម្បីលុបតំណស្ទួន បង្កើត cache key និងប្រៀបធៀប URL។"],
    limit: [
      "Only the safe steps are described as equivalent. Steps like dropping www or sorting the query are heuristics that may merge different resources (see canonicalization).",
      "មានតែជំហានសុវត្ថិភាពប៉ុណ្ណោះដែលពិពណ៌នាថាស្មើគ្នា។ ជំហានដូចជាលុប www ឬតម្រៀប query ជា heuristic ដែលអាចបញ្ចូលធនធានផ្សេងគ្នា (មើល canonicalization)។",
    ],
    secs: [
      sec(
        "Syntax-based (always safe)",
        "ផ្អែកលើវាក្យសម្ព័ន្ធ (សុវត្ថិភាពជានិច្ច)",
        "Lower-case the scheme and host; upper-case percent-encoding hex; decode unreserved characters; remove dot segments (RFC 3986 section 6.2.2).",
        "ធ្វើ scheme និង host ជាអក្សរតូច ធ្វើ hex ក្នុង percent-encoding ជាអក្សរធំ បក unreserved លុប dot segment (RFC 3986 ផ្នែក 6.2.2)។",
      ),
      sec(
        "Scheme-based",
        "ផ្អែកលើ scheme",
        "Drop the default port (:80 for http, :443 for https) and use / for an empty path on http(s) (section 6.2.3).",
        "លុប port លំនាំដើម (:80 សម្រាប់ http, :443 សម្រាប់ https) ហើយប្រើ / សម្រាប់ path ទទេលើ http(s) (ផ្នែក 6.2.3)។",
      ),
      sec(
        "Protocol-based (risky)",
        "ផ្អែកលើ protocol (ប្រថុយ)",
        "Removing a trailing slash, the fragment, default index files, www, or tracking parameters, and sorting the query can merge different resources. Do it only when you know the site.",
        "ការលុប slash ចុង fragment ឯកសារ index លំនាំដើម www ឬប៉ារ៉ាម៉ែត្រតាមដាន និងការតម្រៀប query អាចបញ្ចូលធនធានផ្សេងគ្នា។ ធ្វើតែពេលអ្នកស្គាល់គេហទំព័រ។",
      ),
    ],
    ex: {
      code: "HTTP://Example.COM:80/a/./b/../c/%7euser?x=1#top\n -> http://example.com/a/c/~user?x=1",
      note: [
        "The WHATWG parser applies the syntax and scheme steps, and %7e is decoded only by an explicit step.",
        "parser WHATWG អនុវត្តជំហាន syntax និង scheme ហើយ %7e ត្រូវបានបកដោយជំហានច្បាស់លាស់ប៉ុណ្ណោះ។",
      ],
    },
    refs: ["rfc3986", "whatwg-url"],
    related: ["url-canonicalization-reference", "url-unreserved-characters-reference", "url-normalization-code-generator"],
    kw: "risky",
    check: () => new URL("HTTP://Example.COM:80/a/./b/../c?x=1#top").href === "http://example.com/a/c?x=1#top",
  },
  "url-canonicalization-reference": {
    en: "URL Canonicalization Reference",
    kh: "ឯកសារយោង URL Canonicalization",
    ov: [
      "Canonicalization picks one preferred URL among several that show the same content. Search engines use rel=canonical, redirects and sitemaps to learn it.",
      "Canonicalization ជ្រើស URL ដែលចូលចិត្តមួយក្នុងចំណោមច្រើនដែលបង្ហាញមាតិកាដូចគ្នា។ ម៉ាស៊ីនស្វែងរកប្រើ rel=canonical redirect និង sitemap ដើម្បីដឹង។",
    ],
    use: [
      "Use it to remove duplicate-content problems from www, trailing slash, protocol and tracking parameters.",
      "ប្រើដើម្បីដកបញ្ហាមាតិកាស្ទួនពី www slash ចុង protocol និងប៉ារ៉ាម៉ែត្រតាមដាន។",
    ],
    limit: [
      "rel=canonical is a hint, not a command; a search engine may choose another URL. Normalization is syntax; canonicalization is a decision about content.",
      "rel=canonical ជាសញ្ញាណែនាំ មិនមែនបញ្ជាទេ៖ ម៉ាស៊ីនស្វែងរកអាចជ្រើស URL ផ្សេង។ Normalization ជាវាក្យសម្ព័ន្ធ ហើយ canonicalization ជាការសម្រេចចិត្តអំពីមាតិកា។",
    ],
    secs: [
      sec(
        "Ways to signal",
        "វិធីផ្តល់សញ្ញា",
        'In order of strength: a 301 redirect, a <link rel="canonical" href="..."> in the head or a Link header, and listing only the canonical URLs in the sitemap.',
        'តាមលំដាប់កម្លាំង៖ redirect 301, <link rel="canonical" href="..."> ក្នុង head ឬ header Link និងរាយតែ URL canonical ក្នុង sitemap។',
      ),
      sec(
        "Rules for the canonical tag",
        "ច្បាប់សម្រាប់ tag canonical",
        "Use an absolute URL, one canonical per page, on a page that returns 200, pointing to a page that is also 200 and indexable, and never chained.",
        "ប្រើ URL absolute canonical មួយក្នុងមួយទំព័រ លើទំព័រដែលត្រឡប់ 200 ចង្អុលទៅទំព័រដែលក៏ 200 និង index បាន ហើយមិនតភ្ជាប់ជាខ្សែសង្វាក់ទេ។",
      ),
      sec(
        "Common duplicates",
        "ស្ទួនទូទៅ",
        "http and https, www and non-www, trailing slash, index.html, upper-case paths, session ids, utm_ parameters, and sort or filter parameters.",
        "http និង https, www និង non-www, slash ចុង, index.html, path អក្សរធំ, session id, ប៉ារ៉ាម៉ែត្រ utm_ និងប៉ារ៉ាម៉ែត្រតម្រៀប ឬតម្រង។",
      ),
    ],
    ex: {
      code: 'https://example.com/shoes?utm_source=news&sort=price\n<link rel="canonical" href="https://example.com/shoes">',
      note: [
        "Tracking parameters are removed; sort=price may or may not be, depending on whether the sorted page has its own value.",
        "ប៉ារ៉ាម៉ែត្រតាមដាន ត្រូវបានដកចេញ៖ sort=price អាចដក ឬមិនដកអាស្រ័យលើថាតើទំព័រតម្រៀបមានតម្លៃផ្ទាល់ខ្លួនឬអត់។",
      ],
    },
    refs: ["google-canonical", "rfc8288", "rfc3986"],
    related: ["url-normalization-reference", "url-seo-best-practices", "url-redirect-reference"],
    kw: "sitemap",
  },
  "url-template-reference": {
    en: "URL Template Reference",
    kh: "ឯកសារយោងអំពីគំរូ URL",
    ov: [
      "A URI Template (RFC 6570) is a string with {variable} expressions that expand into a URI, for example /users/{id}{?page,sort}.",
      "URI Template (RFC 6570) គឺជាខ្សែអក្សរដែលមាន expression {variable} ដែលពង្រីកទៅជា URI ឧទាហរណ៍ /users/{id}{?page,sort}។",
    ],
    use: [
      "Use it for API links (HAL, OpenAPI, GitHub API), and to read the operators + # . / ; ? &.",
      "ប្រើសម្រាប់តំណ API (HAL OpenAPI GitHub API) និងអាន operator + # . / ; ? &។",
    ],
    limit: [
      "Not the same as Spring or Express {id} route patterns, and not URLPattern. Levels 1 to 4 are defined; undefined variables are left out.",
      "មិនដូច route pattern {id} របស់ Spring ឬ Express ទេ ហើយមិនមែន URLPattern។ កំណត់ level 1 ដល់ 4៖ អថេរដែលមិនបានកំណត់ត្រូវបានលុបចេញ។",
    ],
    secs: [
      sec(
        "Operators",
        "Operator",
        "{var} simple (encodes reserved), {+var} reserved, {#var} fragment, {.var} label, {/var} path segment, {;var} path parameter, {?var} query, {&var} query continuation.",
        "{var} សាមញ្ញ (encode reserved), {+var} reserved, {#var} fragment, {.var} label, {/var} path segment, {;var} path parameter, {?var} query, {&var} query ត្រូវបន្ត។",
      ),
      sec(
        "Modifiers",
        "Modifier",
        "{var:3} keeps the first 3 characters. {list*} explodes a list or a map into separate pairs: {?tags*} with [a,b] gives ?tags=a&tags=b.",
        "{var:3} ទុក ៣ តួដំបូង។ {list*} បំបែក list ឬ map ទៅជាគូដាច់ដោយឡែក៖ {?tags*} ជាមួយ [a,b] ផ្តល់ ?tags=a&tags=b។",
      ),
      sec(
        "Levels",
        "Level",
        "Level 1 simple expansion, level 2 adds + and #, level 3 adds multiple variables and . / ; ? &, level 4 adds : and *.",
        "Level 1 ពង្រីកសាមញ្ញ level 2 បន្ថែម + និង # level 3 បន្ថែមអថេរច្រើន និង . / ; ? & level 4 បន្ថែម : និង *។",
      ),
    ],
    ex: {
      code: "template   /users/{id}{?page,sort}\nid=42 page=2 -> /users/42?page=2\nid=a/b       -> /users/a%2Fb\n{+path}/here with path='/foo/bar' -> /foo/bar/here",
      note: ["Simple expansion encodes a slash, reserved expansion keeps it.", "ការពង្រីកសាមញ្ញ encode slash ហើយការពង្រីក reserved ទុកវា។"],
    },
    refs: ["rfc6570"],
    related: ["url-template-variable-extractor", "url-template-comparison", "url-pattern-reference"],
    kw: "operators",
  },
  "url-pattern-reference": {
    en: "URL Pattern Reference",
    kh: "ឯកសារយោងអំពីលំនាំ URL",
    ov: [
      "URLPattern is a web standard for matching URLs with patterns such as /users/:id and /files/*. Many routers use similar but not identical syntax.",
      "URLPattern គឺជាស្តង់ដារវ៉ិបសម្រាប់ផ្គូផ្គង URL ជាមួយ pattern ដូចជា /users/:id និង /files/*។ router ជាច្រើនប្រើវាក្យសម្ព័ន្ធស្រដៀងគ្នា ប៉ុន្តែមិនដូចគ្នាទេ។",
    ],
    use: [
      "Use it to compare route syntax of URLPattern, Express, Next.js, Spring and OpenAPI.",
      "ប្រើដើម្បីប្រៀបធៀបវាក្យសម្ព័ន្ធ route នៃ URLPattern Express Next.js Spring និង OpenAPI។",
    ],
    limit: [
      "URLPattern is not available in every browser yet, and Node.js has only recent versions of it. The table lists common forms, not every feature.",
      "URLPattern មិនទាន់មានក្នុង browser ទាំងអស់ទេ ហើយ Node.js មានតែកំណែថ្មីៗ។ តារាងរាយទម្រង់ទូទៅ មិនមែនមុខងារទាំងអស់ទេ។",
    ],
    secs: [
      sec(
        "Components",
        "Component",
        "A URLPattern matches the protocol, username, password, hostname, port, pathname, search and hash separately; each can have its own pattern.",
        "URLPattern ផ្គូផ្គង protocol, username, password, hostname, port, pathname, search និង hash ដាច់ដោយឡែក៖ ម្នាក់ៗអាចមាន pattern ផ្ទាល់ខ្លួន។",
      ),
      sec(
        "Syntax",
        "វាក្យសម្ព័ន្ធ",
        ":name named group matching one segment, * wildcard, (regex) custom group, ? optional, + one or more, {...} grouping. The regular expression runs with the u (or v) flag.",
        ":name ក្រុមមានឈ្មោះផ្គូផ្គង segment មួយ * wildcard (regex) ក្រុមផ្ទាល់ខ្លួន ? ស្រេចចិត្ត + មួយ ឬច្រើន {...} ការដាក់ក្រុម។ regular expression ដំណើរការជាមួយ flag u (ឬ v)។",
      ),
      sec(
        "Safety",
        "សុវត្ថិភាព",
        "A user-supplied regular expression can backtrack for a very long time. Do not compile patterns from untrusted input without limits.",
        "regular expression ដែលអ្នកប្រើផ្តល់អាច backtrack យូរខ្លាំង។ កុំ compile pattern ពី input មិនទុកចិត្តដោយគ្មានដែនកំណត់។",
      ),
    ],
    ex: {
      code: "new URLPattern({ pathname: '/users/:id' }).exec('https://a.test/users/42').pathname.groups.id -> '42'",
      note: ["Named groups are returned in groups.", "ក្រុមមានឈ្មោះត្រូវបានត្រឡប់ក្នុង groups។"],
    },
    table: {
      title: ["Route syntax by framework", "វាក្យសម្ព័ន្ធ route តាម framework"],
      head: [
        ["Framework", "Framework"],
        ["One segment", "Segment មួយ"],
        ["Rest of path", "ផ្នែកដែលនៅសល់"],
      ],
      rows: [
        ["URLPattern / Express 4", ":id", "*"],
        ["Express 5", ":id", "*splat"],
        ["Next.js", "[id]", "[...slug]"],
        ["Spring", "{id}", "{*rest}"],
        ["OpenAPI", "{id}", ["no wildcard", "គ្មាន wildcard"]],
        ["Laravel", "{id}", "{path}"],
      ],
    },
    refs: ["mdn-url", "whatwg-url", "rfc6570"],
    related: ["url-pattern-builder", "url-route-matcher", "url-template-reference"],
    kw: "safety",
  },
  "url-redirect-reference": {
    en: "URL Redirect Reference",
    kh: "ឯកសារយោងអំពីការបញ្ជូនបន្តទៅ URL ផ្សេង",
    ov: [
      "A redirect is an HTTP response (3xx) with a Location header that sends the client to another URL.",
      "redirect គឺជាការឆ្លើយ HTTP (3xx) ដែលមាន header Location ដែលបញ្ជូន client ទៅ URL ផ្សេង។",
    ],
    use: [
      "Use it to pick between 301, 302, 303, 307 and 308 and to keep redirect chains short.",
      "ប្រើដើម្បីជ្រើសរវាង 301 302 303 307 និង 308 និងរក្សាខ្សែសង្វាក់ redirect ឲ្យខ្លី។",
    ],
    limit: [
      "Clients differ: older ones change POST to GET after 301 and 302. Browsers follow at most about 20 redirects.",
      "client ខុសគ្នា៖ client ចាស់ប្តូរ POST ទៅ GET បន្ទាប់ពី 301 និង 302។ Browser ដើរតាមយ៉ាងច្រើនប្រហែល ២០ redirect។",
    ],
    secs: [
      sec(
        "Choosing the code",
        "ការជ្រើសកូដ",
        "301 permanent (method may become GET), 308 permanent (method kept), 302 temporary (method may become GET), 307 temporary (method kept), 303 see other (always GET after a POST).",
        "301 អចិន្ត្រៃយ៍ (method អាចក្លាយជា GET), 308 អចិន្ត្រៃយ៍ (រក្សា method), 302 បណ្តោះអាសន្ន (method អាចក្លាយជា GET), 307 បណ្តោះអាសន្ន (រក្សា method), 303 see other (GET ជានិច្ចបន្ទាប់ពី POST)។",
      ),
      sec(
        "Caching",
        "Caching",
        "301 and 308 are cacheable by default and browsers remember them for a long time; test with 302 or 307 first and switch when sure.",
        "301 និង 308 អាច cache តាមលំនាំដើម ហើយ browser ចងចាំយូរ៖ សាកល្បងជាមួយ 302 ឬ 307 មុន ហើយប្តូរពេលប្រាកដ។",
      ),
      sec(
        "Chains and loops",
        "ខ្សែសង្វាក់ និង loop",
        "Every hop costs a round trip; point old URLs straight at the final one. A loop (A to B to A) makes the browser stop with ERR_TOO_MANY_REDIRECTS.",
        "គ្រប់ hop ចំណាយ round trip មួយ៖ ចង្អុល URL ចាស់ត្រង់ទៅចុងក្រោយ។ loop (A ទៅ B ទៅ A) ធ្វើឲ្យ browser ឈប់ជាមួយ ERR_TOO_MANY_REDIRECTS។",
      ),
      sec(
        "Security",
        "សុវត្ថិភាព",
        "Never redirect to a URL taken from a request parameter without an allow-list (open redirect). Redirecting from https to http leaks traffic.",
        "កុំ redirect ទៅ URL ដែលយកពីប៉ារ៉ាម៉ែត្រសំណើដោយគ្មានបញ្ជីអនុញ្ញាត (open redirect)។ ការ redirect ពី https ទៅ http បង្ហាញចរាចរណ៍។",
      ),
    ],
    ex: {
      code: "HTTP/1.1 301 Moved Permanently\nLocation: https://example.com/new\n\nHTTP/1.1 307 Temporary Redirect\nLocation: /maintenance",
      note: ["A relative Location is resolved against the request URL.", "Location ដែល relative ត្រូវបានដោះស្រាយធៀបនឹង URL សំណើ។"],
    },
    table: {
      title: ["Status codes", "កូដស្ថានភាព"],
      head: [
        ["Code", "កូដ"],
        ["Meaning", "អត្ថន័យ"],
        ["Keeps method", "រក្សា method"],
        ["Cacheable", "Cache បាន"],
      ],
      rows: [
        ["301", ["Moved Permanently", "ផ្លាស់ទីអចិន្ត្រៃយ៍"], ["No (historic)", "ទេ (ប្រវត្តិ)"], ["Yes", "បាន"]],
        ["302", ["Found", "រកឃើញ"], ["No (historic)", "ទេ (ប្រវត្តិ)"], ["Only with headers", "ជាមួយ header ប៉ុណ្ណោះ"]],
        ["303", ["See Other", "មើលផ្សេង"], ["No, GET", "ទេ GET"], ["No", "ទេ"]],
        ["307", ["Temporary Redirect", "Redirect បណ្តោះអាសន្ន"], ["Yes", "បាន"], ["Only with headers", "ជាមួយ header ប៉ុណ្ណោះ"]],
        ["308", ["Permanent Redirect", "Redirect អចិន្ត្រៃយ៍"], ["Yes", "បាន"], ["Yes", "បាន"]],
      ],
    },
    refs: ["rfc9110", "mdn-redirections", "mdn-http-status", "owasp-redirects"],
    related: ["url-redirect-checker", "url-redirect-configuration-generator", "http-status-codes-reference"],
    kw: "caching",
  },
  "domain-name-reference": {
    en: "Domain Name Reference",
    kh: "ឯកសារយោងឈ្មោះដែន",
    ov: [
      "A domain name is a hierarchy of labels read right to left: www.example.com is the host www in the domain example under the top-level domain com.",
      "ឈ្មោះដែនគឺជាឋានានុក្រមនៃ label អានពីស្តាំទៅឆ្វេង៖ www.example.com គឺជា host www ក្នុងដែន example ក្រោមដែនកម្រិតកំពូល com។",
    ],
    use: [
      "Use it to understand TLD, registrable domain, subdomain, label limits and the root dot.",
      "ប្រើដើម្បីយល់ពី TLD ដែនដែលអាចចុះបញ្ជី subdomain ដែនកំណត់ label និងចុចជា root។",
    ],
    limit: [
      "Syntax only; whether a name is registered or resolves needs DNS or RDAP. The registrable domain needs the public suffix list.",
      "វាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ៖ ថាតើឈ្មោះបានចុះបញ្ជី ឬ resolve ត្រូវការ DNS ឬ RDAP។ ដែនដែលអាចចុះបញ្ជីត្រូវការបញ្ជី public suffix។",
    ],
    secs: [
      sec(
        "Limits",
        "ដែនកំណត់",
        "A label is 1 to 63 octets, a full name is up to 253 characters in text form (255 octets on the wire), and names are case-insensitive.",
        "label មាន ១ ដល់ ៦៣ octet ឈ្មោះពេញលេញយ៉ាងច្រើន ២៥៣ តួក្នុងទម្រង់អត្ថបទ (២៥៥ octet លើខ្សែ) ហើយឈ្មោះមិនប្រកាន់អក្សរធំតូច។",
      ),
      sec(
        "Terms",
        "ពាក្យ",
        "TLD is the last label (com, kh, org). A second-level domain such as example.com is what you register; for names like example.com.kh the registrable part depends on the public suffix list.",
        "TLD គឺ label ចុងក្រោយ (com kh org)។ ដែនកម្រិតទីពីរដូចជា example.com គឺអ្វីដែលអ្នកចុះបញ្ជី៖ សម្រាប់ឈ្មោះដូចជា example.com.kh ផ្នែកដែលអាចចុះបញ្ជីអាស្រ័យលើបញ្ជី public suffix។",
      ),
      sec(
        "Reserved names",
        "ឈ្មោះរក្សាទុក",
        "example.com, example.net and example.org, and the TLDs .example, .test, .invalid and .localhost are reserved for documentation and tests (RFC 2606, RFC 6761).",
        "example.com example.net និង example.org ព្រមទាំង TLD .example .test .invalid និង .localhost ត្រូវបានរក្សាទុកសម្រាប់ឯកសារ និងតេស្ត (RFC 2606, RFC 6761)។",
      ),
    ],
    ex: {
      code: "www.example.com.\n  label count 3 (+ root), TLD com, registrable domain example.com, subdomain www",
      note: ["The trailing dot is the DNS root and is usually omitted in URLs.", "ចុចចុងជា root របស់ DNS ហើយជាធម្មតាត្រូវបានលុបក្នុង URL។"],
    },
    refs: ["rfc1123", "public-suffix", "iana-tld"],
    related: ["url-hostname-reference", "public-suffix-reference", "internationalized-domain-name-reference"],
    kw: "reserved",
  },
  "public-suffix-reference": {
    en: "Public Suffix Reference",
    kh: "ឯកសារយោង Public Suffix",
    ov: [
      "The Public Suffix List records the suffixes under which anyone can register names (com, co.uk, github.io), so browsers can tell where one site ends and another begins.",
      "បញ្ជី Public Suffix កត់ត្រា suffix ដែលអ្នកណាក៏អាចចុះបញ្ជីឈ្មោះក្រោមវា (com co.uk github.io) ដើម្បីឲ្យ browser ដឹងថាគេហទំព័រមួយបញ្ចប់ត្រង់ណា ហើយមួយទៀតចាប់ផ្តើមត្រង់ណា។",
    ],
    use: [
      "Use it to find the registrable domain (eTLD+1) for cookies, same-site checks and grouping by site.",
      "ប្រើដើម្បីរកដែនដែលអាចចុះបញ្ជី (eTLD+1) សម្រាប់ cookie ការពិនិត្យ same-site និងការដាក់ក្រុមតាមគេហទំព័រ។",
    ],
    limit: [
      "The list changes weekly; a copy in an app becomes out of date. Splitting at the last dot is wrong for example.co.uk.",
      "បញ្ជីផ្លាស់ប្តូរជារៀងរាល់សប្តាហ៍៖ ច្បាប់ចម្លងក្នុងកម្មវិធីហួសសម័យ។ ការបំបែកត្រង់ចុចចុងក្រោយខុសសម្រាប់ example.co.uk។",
    ],
    secs: [
      sec(
        "Rules",
        "ច្បាប់",
        "The list has normal rules (co.uk), wildcard rules (*.ck) and exception rules (!www.ck). The longest matching rule wins; the registrable domain is the suffix plus one more label.",
        "បញ្ជីមានច្បាប់ធម្មតា (co.uk) ច្បាប់ wildcard (*.ck) និងច្បាប់លើកលែង (!www.ck)។ ច្បាប់ដែលត្រូវគ្នាវែងបំផុតឈ្នះ៖ ដែនដែលអាចចុះបញ្ជីគឺ suffix បូក label មួយទៀត។",
      ),
      sec(
        "Why it matters",
        "ហេតុអ្វីសំខាន់",
        "A cookie for Domain=co.uk would be sent to every site under co.uk, so browsers refuse cookies for public suffixes. The same list is used for site isolation and URL display.",
        "cookie សម្រាប់ Domain=co.uk នឹងត្រូវផ្ញើទៅគ្រប់គេហទំព័រក្រោម co.uk ដូច្នេះ browser បដិសេធ cookie សម្រាប់ public suffix។ បញ្ជីដូចគ្នាត្រូវបានប្រើសម្រាប់ site isolation និងការបង្ហាញ URL។",
      ),
      sec(
        "Private section",
        "ផ្នែកឯកជន",
        "Hosting providers add their suffixes (github.io, blogspot.com) so that customers do not share cookies.",
        "អ្នកផ្តល់ hosting បន្ថែម suffix របស់ពួកគេ (github.io blogspot.com) ដើម្បីកុំឲ្យអតិថិជនចែករំលែក cookie។",
      ),
    ],
    ex: {
      code: "a.b.example.co.uk -> suffix co.uk, registrable domain example.co.uk\nme.github.io      -> suffix github.io, registrable domain me.github.io",
      note: [
        "Splitting at the last dot would give co.uk and github.io, which are not owned by one party.",
        "ការបំបែកត្រង់ចុចចុងក្រោយនឹងផ្តល់ co.uk និង github.io ដែលមិនមែនជាកម្មសិទ្ធិរបស់ភាគីតែមួយ។",
      ],
    },
    refs: ["public-suffix", "iana-tld"],
    related: ["domain-name-reference", "url-hostname-reference", "url-security-reference"],
    kw: "cookie",
  },
  "punycode-reference": {
    en: "Punycode Reference",
    kh: "ឯកសារយោង Punycode",
    ov: [
      "Punycode (RFC 3492) writes a Unicode label with only letters, digits and hyphens, and the prefix xn-- marks it: bücher becomes xn--bcher-kva.",
      "Punycode (RFC 3492) សរសេរ label Unicode ដោយប្រើតែអក្សរ ខ្ទង់ និង hyphen ហើយបុព្វបទ xn-- សម្គាល់វា៖ bücher ក្លាយជា xn--bcher-kva។",
    ],
    use: ["Use it to read and write xn-- names in DNS, certificates and logs.", "ប្រើដើម្បីអាន និងសរសេរឈ្មោះ xn-- ក្នុង DNS certificate និង log។"],
    limit: [
      "Punycode is only the encoding step of IDNA; mapping and validity rules come from IDNA 2008 and UTS 46.",
      "Punycode គឺជាជំហាន encode នៃ IDNA ប៉ុណ្ណោះ៖ ច្បាប់ mapping និងសុពលភាពមកពី IDNA 2008 និង UTS 46។",
    ],
    secs: [
      sec(
        "How it works",
        "របៀបដំណើរការ",
        "The ASCII characters of the label are copied, a hyphen follows, then the other characters are written as a compact base-36 sequence of position and value changes.",
        "តួ ASCII នៃ label ត្រូវបានចម្លង បន្ទាប់មក hyphen ហើយតួផ្សេងត្រូវបានសរសេរជាលំដាប់ base-36 បង្រួមនៃការផ្លាស់ប្តូរទីតាំង និងតម្លៃ។",
      ),
      sec(
        "Per label",
        "តាម label",
        "Each label is converted on its own: münchen.example becomes xn--mnchen-3ya.example. A name with only ASCII labels is unchanged.",
        "label នីមួយៗត្រូវបានបម្លែងដាច់ដោយឡែក៖ münchen.example ក្លាយជា xn--mnchen-3ya.example។ ឈ្មោះដែលមានតែ label ASCII មិនផ្លាស់ប្តូរ។",
      ),
      sec(
        "Display and safety",
        "ការបង្ហាញ និងសុវត្ថិភាព",
        "Browsers show Unicode only when the label looks safe for the user's language; mixed scripts are shown as xn-- to resist look-alike (homograph) attacks.",
        "Browser បង្ហាញ Unicode តែពេល label មើលទៅសុវត្ថិភាពសម្រាប់ភាសារបស់អ្នកប្រើ៖ script លាយត្រូវបានបង្ហាញជា xn-- ដើម្បីទប់ទល់ការវាយប្រហារ look-alike (homograph)។",
      ),
    ],
    ex: {
      code: "bücher.example -> xn--bcher-kva.example\nmünchen.de     -> xn--mnchen-3ya.de",
      note: ["The URL API converts the host to Punycode automatically.", "URL API បម្លែង host ទៅ Punycode ដោយស្វ័យប្រវត្តិ។"],
    },
    refs: ["rfc3492", "rfc5890", "unicode-uts46", "unicode-uts39"],
    related: ["internationalized-domain-name-reference", "domain-name-reference", "url-security-reference"],
    kw: "homograph",
    check: () =>
      new URL("https://bücher.example/").hostname === "xn--bcher-kva.example" &&
      new URL("https://münchen.de/").hostname === "xn--mnchen-3ya.de",
  },
  "internationalized-domain-name-reference": {
    en: "Internationalized Domain Name Reference",
    kh: "ឯកសារយោងឈ្មោះដែនអន្តរជាតិ",
    ov: [
      "An IDN is a domain name with non-ASCII labels such as bücher.example. DNS stores it as Punycode, and IDNA defines the rules.",
      "IDN គឺជាឈ្មោះដែនដែលមាន label មិនមែន ASCII ដូចជា bücher.example។ DNS រក្សាទុកវាជា Punycode ហើយ IDNA កំណត់ច្បាប់។",
    ],
    use: [
      "Use it to understand IDNA 2003, IDNA 2008 and UTS 46, and why the same name can resolve differently.",
      "ប្រើដើម្បីយល់ពី IDNA 2003 IDNA 2008 និង UTS 46 និងមូលហេតុដែលឈ្មោះតែមួយ resolve ខុសគ្នា។",
    ],
    limit: [
      "Registries decide which characters they allow; a valid IDNA label may still be refused by a TLD.",
      "ក្រុមចុះបញ្ជីសម្រេចថាតួអក្សរណាដែលពួកគេអនុញ្ញាត៖ label IDNA ត្រឹមត្រូវអាចនៅតែត្រូវបានបដិសេធដោយ TLD។",
    ],
    secs: [
      sec(
        "Standards",
        "ស្តង់ដារ",
        "IDNA 2008 (RFC 5890 to 5894) is the protocol. UTS 46 is the compatibility mapping that browsers apply first (lower-casing, normalization, ß handling) and the WHATWG URL standard uses it.",
        "IDNA 2008 (RFC 5890 ដល់ 5894) ជាពិធីការ។ UTS 46 ជា mapping ភាពឆបគ្នាដែល browser អនុវត្តមុន (ធ្វើជាអក្សរតូច normalization ការដោះស្រាយ ß) ហើយស្តង់ដារ URL របស់ WHATWG ប្រើវា។",
      ),
      sec(
        "Khmer and other scripts",
        "ខ្មែរ និងអក្សរផ្សេង",
        "Khmer domain names exist (.kh supports it) and are stored as xn--. Normalize to NFC and avoid mixing scripts in one label.",
        "ឈ្មោះដែនខ្មែរមាន (.kh គាំទ្រ) ហើយត្រូវបានរក្សាទុកជា xn--។ ធ្វើ normalize ទៅ NFC ហើយចៀសវាងលាយអក្សរក្នុង label តែមួយ។",
      ),
      sec(
        "In email and URLs",
        "ក្នុងអ៊ីមែល និង URL",
        "In a URL the host can be written in Unicode and the path in percent-encoded UTF-8 (an IRI, RFC 3987). Systems that need ASCII must convert both parts.",
        "ក្នុង URL host អាចសរសេរជា Unicode ហើយ path ជា UTF-8 ដែល percent-encode (IRI, RFC 3987)។ ប្រព័ន្ធដែលត្រូវការ ASCII ត្រូវបម្លែងទាំងពីរផ្នែក។",
      ),
    ],
    ex: {
      code: "https://bücher.example/straße?q=ü\n -> https://xn--bcher-kva.example/stra%C3%9Fe?q=%C3%BC",
      note: [
        "The host becomes Punycode, the path and query become UTF-8 percent-encoding.",
        "host ក្លាយជា Punycode ហើយ path និង query ក្លាយជា UTF-8 percent-encoding។",
      ],
    },
    refs: ["rfc5890", "rfc3987", "unicode-uts46", "unicode-uts39"],
    related: ["punycode-reference", "domain-name-reference", "url-security-reference"],
    kw: "khmer",
    check: () => new URL("https://bücher.example/straße?q=ü").href === "https://xn--bcher-kva.example/stra%C3%9Fe?q=%C3%BC",
  },
};
