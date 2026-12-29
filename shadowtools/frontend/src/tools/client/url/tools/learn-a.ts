/* Reference pages, part 1: the parts of a URL and percent-encoding. */
import { sec, type RefDef } from "../core/c-learn";

const url = (s: string) => new URL(s);

export const REFS_A: Record<string, RefDef> = {
  "url-reference": {
    en: "URL Reference",
    kh: "ឯកសារយោង URL",
    ov: [
      "A URL (Uniform Resource Locator) is a URI that tells where a resource is and how to reach it, for example https://example.com/docs?page=2.",
      "URL (Uniform Resource Locator) គឺជា URI ដែលប្រាប់ទីតាំងនៃធនធាន និងវិធីចូលដល់វា ឧទាហរណ៍ https://example.com/docs?page=2។",
    ],
    use: [
      "Read it to know what each part of a web address means and which rules apply.",
      "អានដើម្បីដឹងអត្ថន័យនៃផ្នែកនីមួយៗនៃអាសយដ្ឋានវ៉ិប និងច្បាប់ដែលអនុវត្ត។",
    ],
    limit: [
      "Summary of RFC 3986 and the WHATWG URL Standard, not a replacement for them. Browsers follow WHATWG, which differs from RFC 3986 in some edge cases.",
      "សេចក្តីសង្ខេបនៃ RFC 3986 និងស្តង់ដារ WHATWG URL មិនជំនួសវាទេ។ Browser តាម WHATWG ដែលខុសពី RFC 3986 ក្នុងករណីលើកលែងខ្លះ។",
    ],
    secs: [
      sec(
        "What a URL is",
        "URL គឺជាអ្វី",
        "A URL names a resource and a way to reach it. It is made of a scheme, an optional authority (user information, host, port), a path, an optional query and an optional fragment: scheme://host:port/path?query#fragment.",
        "URL ដាក់ឈ្មោះធនធាន និងវិធីចូលដល់វា។ វាមាន scheme, authority ស្រេចចិត្ត (user information, host, port), path, query ស្រេចចិត្ត និង fragment ស្រេចចិត្ត៖ scheme://host:port/path?query#fragment។",
      ),
      sec(
        "Which parts reach the server",
        "ផ្នែកណាដែលទៅដល់ម៉ាស៊ីនបម្រើ",
        "The browser sends the path and the query to the server. The fragment stays in the browser and is never sent in the HTTP request.",
        "Browser ផ្ញើ path និង query ទៅម៉ាស៊ីនបម្រើ។ fragment នៅក្នុង browser ហើយមិនត្រូវបានផ្ញើក្នុងសំណើ HTTP ទេ។",
      ),
      sec(
        "Case rules",
        "ច្បាប់អក្សរធំតូច",
        "Scheme and host are case-insensitive and are normally written in lower case. The path and the query are case-sensitive on most servers.",
        "Scheme និង host មិនប្រកាន់អក្សរធំតូច ហើយជាធម្មតាសរសេរជាអក្សរតូច។ path និង query ប្រកាន់អក្សរធំតូចនៅលើម៉ាស៊ីនបម្រើភាគច្រើន។",
      ),
      sec(
        "Limits",
        "ដែនកំណត់",
        "RFC 3986 sets no maximum length. Browsers and servers do: about 2000 characters is the safe limit for links shared widely, and many servers refuse request lines above 8 KB.",
        "RFC 3986 មិនកំណត់ប្រវែងអតិបរមាទេ។ Browser និងម៉ាស៊ីនបម្រើកំណត់៖ ប្រហែល ២០០០ តួជាដែនកំណត់សុវត្ថិភាពសម្រាប់តំណដែលចែករំលែកទូលំទូលាយ ហើយម៉ាស៊ីនបម្រើជាច្រើនបដិសេធបន្ទាត់សំណើលើស ៨ KB។",
      ),
    ],
    ex: {
      code: "https://user@example.com:8443/docs/a%20b?page=2&sort=asc#intro\nscheme   https\nuser     user\nhost     example.com\nport     8443\npath     /docs/a%20b\nquery    page=2&sort=asc\nfragment intro",
      note: [
        "The same URL parsed by the WHATWG URL API gives exactly these parts.",
        "URL ដូចគ្នាដែលវិភាគដោយ WHATWG URL API ផ្តល់ផ្នែកទាំងនេះយ៉ាងពិតប្រាកដ។",
      ],
    },
    refs: ["rfc3986", "whatwg-url", "mdn-url"],
    related: ["uri-reference", "url-structure-reference", "url-vs-uri-vs-urn"],
    kw: "fragment",
    check: () => {
      const u = url("https://user@example.com:8443/docs/a%20b?page=2&sort=asc#intro");
      return (
        u.protocol === "https:" &&
        u.username === "user" &&
        u.hostname === "example.com" &&
        u.port === "8443" &&
        u.pathname === "/docs/a%20b" &&
        u.search === "?page=2&sort=asc" &&
        u.hash === "#intro"
      );
    },
  },
  "uri-reference": {
    en: "URI Reference",
    kh: "ឯកសារយោង URI",
    ov: [
      "A URI (Uniform Resource Identifier) is the general syntax for naming anything with a short string; URLs and URNs are two kinds of URI.",
      "URI (Uniform Resource Identifier) គឺជាវាក្យសម្ព័ន្ធទូទៅសម្រាប់ដាក់ឈ្មោះអ្វីមួយដោយខ្សែអក្សរខ្លី។ URL និង URN ជាប្រភេទពីរនៃ URI។",
    ],
    use: [
      "Read it when a specification says URI and you need to know what is allowed.",
      "អានពេលលក្ខណៈបច្ចេកទេសនិយាយថា URI ហើយអ្នកត្រូវដឹងអ្វីដែលអនុញ្ញាត។",
    ],
    limit: [
      "Follows RFC 3986. The word URI in HTML and in the WHATWG standard is now simply URL.",
      "តាម RFC 3986។ ពាក្យ URI ក្នុង HTML និងស្តង់ដារ WHATWG ឥឡូវនេះគ្រាន់តែជា URL។",
    ],
    secs: [
      sec(
        "Generic syntax",
        "វាក្យសម្ព័ន្ធទូទៅ",
        'URI = scheme ":" hier-part [ "?" query ] [ "#" fragment ]. The hier-part is either "//" authority path-abempty or a path without authority, as in mailto:a@example.com.',
        'URI = scheme ":" hier-part [ "?" query ] [ "#" fragment ។ hier-part គឺ "//" authority path-abempty ឬ path ដែលគ្មាន authority ដូចក្នុង mailto:a@example.com។',
      ),
      sec(
        "URI reference",
        "សេចក្តីយោង URI",
        "A URI reference is either a full URI or a relative reference (no scheme), such as ../a?b=1 or //example.com/x, resolved against a base URI (RFC 3986 section 5).",
        "URI reference គឺជា URI ពេញលេញ ឬ relative reference (គ្មាន scheme) ដូចជា ../a?b=1 ឬ //example.com/x ដែលដោះស្រាយធៀបនឹង base URI (RFC 3986 ផ្នែក 5)។",
      ),
      sec(
        "Characters",
        "តួអក្សរ",
        "A URI is made of ASCII only: unreserved letters, digits and - . _ ~, reserved delimiters, and percent-encoded bytes. Any other character must be percent-encoded.",
        "URI មាន ASCII តែប៉ុណ្ណោះ៖ អក្សរ unreserved ខ្ទង់ និង - . _ ~ តួកំណត់ reserved និង byte ដែល percent-encode។ តួអក្សរផ្សេងទៀតត្រូវ percent-encode។",
      ),
      sec(
        "Not every URI locates",
        "មិនមែនគ្រប់ URI ទាំងអស់កំណត់ទីតាំង",
        "urn:isbn:0451450523 names a book but does not say where to get it, and a data: URI carries the content itself.",
        "urn:isbn:0451450523 ដាក់ឈ្មោះសៀវភៅ ប៉ុន្តែមិនប្រាប់កន្លែងយកទេ ហើយ data: URI ផ្ទុកមាតិកាខ្លួនឯង។",
      ),
    ],
    ex: {
      code: "mailto:someone@example.com?subject=Hi\nurn:isbn:0451450523\nhttps://example.com/a\n//example.com/a   (network-path reference)\n../a?b=1         (relative reference)",
      note: [
        "All five are valid URI references; only the first three are absolute URIs.",
        "ទាំងប្រាំជា URI reference ត្រឹមត្រូវ មានតែបីដំបូងប៉ុណ្ណោះជា URI absolute។",
      ],
    },
    refs: ["rfc3986", "rfc3987"],
    related: ["url-reference", "urn-reference", "absolute-and-relative-url-reference"],
    kw: "reference",
    check: () => new URL("../a?b=1", "https://example.com/x/y/z").href === "https://example.com/x/a?b=1",
  },
  "urn-reference": {
    en: "URN Reference",
    kh: "ឯកសារយោង URN",
    ov: [
      "A URN (Uniform Resource Name) is a URI that gives a resource a lasting name that does not depend on where it is, written urn:<NID>:<NSS>.",
      "URN (Uniform Resource Name) គឺជា URI ដែលផ្តល់ឈ្មោះស្ថិតស្ថេរដល់ធនធានដោយមិនពឹងលើទីតាំង សរសេរ urn:<NID>:<NSS>។",
    ],
    use: [
      "Read it to recognize and write urn:isbn, urn:uuid, urn:ietf and similar names.",
      "អានដើម្បីស្គាល់ និងសរសេរឈ្មោះ urn:isbn urn:uuid urn:ietf និងឈ្មោះស្រដៀងគ្នា។",
    ],
    limit: [
      "Covers the syntax of RFC 8141. A URN cannot be opened by a browser without a resolver; registered namespaces are listed by IANA.",
      "គ្របដណ្តប់វាក្យសម្ព័ន្ធនៃ RFC 8141។ browser មិនអាចបើក URN បានទេបើគ្មាន resolver ហើយ namespace ដែលបានចុះបញ្ជីមាននៅ IANA។",
    ],
    secs: [
      sec(
        "Syntax",
        "វាក្យសម្ព័ន្ធ",
        "urn:<NID>:<NSS>[?+r-component][?=q-component][#fragment]. NID is the namespace identifier (2 to 32 characters, letters, digits and hyphen, starting and ending with a letter or digit) and NSS is the namespace-specific string.",
        "urn:<NID>:<NSS>[?+r-component][?=q-component][#fragment]។ NID គឺអត្តសញ្ញាណ namespace (២ ដល់ ៣២ តួ អក្សរ ខ្ទង់ និង hyphen ចាប់ផ្តើម និងបញ្ចប់ដោយអក្សរ ឬខ្ទង់) ហើយ NSS គឺខ្សែអក្សរជាក់លាក់នៃ namespace។",
      ),
      sec(
        "Common namespaces",
        "namespace ទូទៅ",
        "urn:isbn (books), urn:uuid (UUID, RFC 9562), urn:ietf:rfc:3986 (IETF documents), urn:oasis, urn:issn, urn:nbn. The NID is case-insensitive; the NSS rules belong to each namespace.",
        "urn:isbn (សៀវភៅ), urn:uuid (UUID, RFC 9562), urn:ietf:rfc:3986 (ឯកសារ IETF), urn:oasis, urn:issn, urn:nbn។ NID មិនប្រកាន់អក្សរធំតូច ហើយច្បាប់ NSS ជារបស់ namespace នីមួយៗ។",
      ),
      sec(
        "Names, not places",
        "ឈ្មោះ មិនមែនទីតាំង",
        "A URN stays valid when the resource moves. To fetch it you need a resolution service for that namespace, for example a DOI or ISBN resolver.",
        "URN នៅតែត្រឹមត្រូវពេលធនធានផ្លាស់ទី។ ដើម្បីទាញយក អ្នកត្រូវការសេវា resolve សម្រាប់ namespace នោះ ឧទាហរណ៍ resolver DOI ឬ ISBN។",
      ),
    ],
    ex: {
      code: "urn:isbn:0451450523\nurn:uuid:6e8bc430-9c3a-11d9-9669-0800200c9a66\nurn:ietf:rfc:3986",
      note: [
        "Each URN names a thing: a book, a UUID value and an RFC. None of them says where to download it.",
        "URN នីមួយៗដាក់ឈ្មោះអ្វីមួយ៖ សៀវភៅ តម្លៃ UUID និង RFC។ គ្មានមួយណាប្រាប់កន្លែងទាញយកទេ។",
      ],
    },
    refs: ["rfc3986", "rfc8141", "iana-uri-schemes"],
    related: ["uri-reference", "url-vs-uri-vs-urn", "url-reference"],
    kw: "namespace",
    check: () => new URL("urn:isbn:0451450523").protocol === "urn:",
  },
  "url-vs-uri-vs-urn": {
    en: "URL vs URI vs URN",
    kh: "URL ធៀបនឹង URI និង URN",
    ov: [
      "URI is the umbrella term. A URL is a URI that says how to locate a resource and a URN is a URI that gives it a lasting name.",
      "URI ជាពាក្យរួម។ URL គឺជា URI ដែលប្រាប់វិធីកំណត់ទីតាំងធនធាន ហើយ URN គឺជា URI ដែលផ្តល់ឈ្មោះស្ថិតស្ថេរ។",
    ],
    use: [
      "Read it to pick the right term in documentation and to understand why every URL is a URI but not the other way round.",
      "អានដើម្បីជ្រើសពាក្យត្រឹមត្រូវក្នុងឯកសារ និងយល់ពីមូលហេតុដែល URL ទាំងអស់ជា URI ប៉ុន្តែមិនមែនបញ្ច្រាសទេ។",
    ],
    limit: [
      "RFC 3986 itself says the URL/URN split is historical and uses URI. In the WHATWG standard URL is the only term.",
      "RFC 3986 ខ្លួនឯងនិយាយថាការបែងចែក URL/URN ជាប្រវត្តិសាស្ត្រ ហើយប្រើ URI។ ក្នុងស្តង់ដារ WHATWG URL ជាពាក្យតែមួយ។",
    ],
    secs: [
      sec(
        "The relationship",
        "ទំនាក់ទំនង",
        "URI is the set. URL and URN are overlapping subsets: a URI can locate, name, or both (a data: URI contains the resource). RFC 3986 section 1.1.3 recommends saying URI.",
        "URI ជាសំណុំ។ URL និង URN ជាសំណុំរងត្រួតគ្នា៖ URI អាចកំណត់ទីតាំង ដាក់ឈ្មោះ ឬទាំងពីរ (data: URI មានធនធានខ្លួនឯង)។ RFC 3986 ផ្នែក 1.1.3 ណែនាំឲ្យនិយាយ URI។",
      ),
      sec(
        "In practice",
        "ក្នុងការអនុវត្ត",
        "Web developers say URL for anything that starts with http or https, and APIs such as java.net.URI and the browser URL class follow their own rules.",
        "អ្នកអភិវឌ្ឍន៍វ៉ិបនិយាយ URL សម្រាប់អ្វីដែលចាប់ផ្តើមដោយ http ឬ https ហើយ API ដូចជា java.net.URI និង class URL របស់ browser ធ្វើតាមច្បាប់ផ្ទាល់ខ្លួន។",
      ),
    ],
    ex: {
      code: "https://example.com/a    URI, URL\nurn:isbn:0451450523      URI, URN\nmailto:a@example.com     URI (locates a mailbox, usually called a URL)\ndata:text/plain,hi       URI (contains the content)",
      note: [
        "The same string can be both a URI and a URL; only the urn: scheme gives a name without a location.",
        "ខ្សែអក្សរតែមួយអាចជាទាំង URI និង URL។ មានតែ scheme urn: ប៉ុណ្ណោះដែលផ្តល់ឈ្មោះដោយគ្មានទីតាំង។",
      ],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [
        ["Term", "ពាក្យ"],
        ["Meaning", "អត្ថន័យ"],
        ["Example", "ឧទាហរណ៍"],
        ["Needs a location", "ត្រូវការទីតាំង"],
      ],
      rows: [
        [
          "URI",
          ["Any identifier in RFC 3986 syntax", "អត្តសញ្ញាណណាមួយក្នុងវាក្យសម្ព័ន្ធ RFC 3986"],
          "urn:isbn:0451450523, https://example.com",
          ["No", "ទេ"],
        ],
        ["URL", ["A URI that says how to reach the resource", "URI ដែលប្រាប់វិធីចូលដល់ធនធាន"], "https://example.com/a", ["Yes", "បាទ/ចាស"]],
        [
          "URN",
          ["A URI that names the resource persistently", "URI ដែលដាក់ឈ្មោះធនធានជាអចិន្ត្រៃយ៍"],
          "urn:uuid:6e8bc430-9c3a-11d9-9669-0800200c9a66",
          ["No", "ទេ"],
        ],
      ],
    },
    refs: ["rfc3986", "whatwg-url", "rfc8141"],
    related: ["url-reference", "uri-reference", "urn-reference"],
    kw: "relationship",
  },
  "url-structure-reference": {
    en: "URL Structure Reference",
    kh: "ឯកសារយោងរចនាសម្ព័ន្ធ URL",
    ov: [
      "The parts of a URL in order: scheme, user information, host, port, path, query and fragment, with the delimiter that starts each one.",
      "ផ្នែកនៃ URL តាមលំដាប់៖ scheme, user information, host, port, path, query និង fragment ជាមួយតួកំណត់ដែលចាប់ផ្តើមនីមួយៗ។",
    ],
    use: ["Use it to find the correct name of a part and the character that separates it.", "ប្រើដើម្បីរកឈ្មោះត្រឹមត្រូវនៃផ្នែក និងតួអក្សរដែលបំបែកវា។"],
    limit: [
      "Describes hierarchical URLs. Opaque schemes such as mailto: and data: have only a scheme and a path.",
      "ពិពណ៌នា URL តាមឋានានុក្រម។ scheme opaque ដូចជា mailto: និង data: មានតែ scheme និង path។",
    ],
    secs: [
      sec(
        "Order of the parts",
        "លំដាប់នៃផ្នែក",
        'scheme ":" "//" [userinfo "@"] host [":" port] path ["?" query] ["#" fragment]. Each delimiter belongs to the part that follows it.',
        'scheme ":" "//" [userinfo "@"] host [":" port] path ["?" query] ["#" fragment]។ តួកំណត់នីមួយៗជារបស់ផ្នែកដែលតាមក្រោយ។',
      ),
      sec(
        "Authority",
        "Authority",
        "The authority is userinfo@host:port. Credentials in the userinfo are deprecated for http(s) (RFC 3986 section 3.2.1) and are rejected by many tools.",
        "authority គឺ userinfo@host:port។ ព័ត៌មានចូលប្រើក្នុង userinfo ត្រូវបានបដិសេធសម្រាប់ http(s) (RFC 3986 ផ្នែក 3.2.1) ហើយឧបករណ៍ជាច្រើនបដិសេធវា។",
      ),
      sec(
        "Origin",
        "Origin",
        "The origin of a URL is its scheme, host and port. Two URLs with the same origin can share cookies and storage rules of the same-origin policy (RFC 6454).",
        "origin នៃ URL គឺ scheme, host និង port។ URL ពីរដែលមាន origin ដូចគ្នាអាចចែករំលែកច្បាប់ same-origin policy (RFC 6454)។",
      ),
      sec(
        "Components that are optional",
        "component ស្រេចចិត្ត",
        "Only the scheme is mandatory in a URI; for http(s) URLs the host is also needed. The path may be empty, and an empty path is treated as / for http(s).",
        "មានតែ scheme ប៉ុណ្ណោះដែលចាំបាច់ក្នុង URI៖ សម្រាប់ URL http(s) host ក៏ត្រូវការដែរ។ path អាចទទេ ហើយ path ទទេត្រូវចាត់ទុកជា / សម្រាប់ http(s)។",
      ),
    ],
    ex: {
      code: "https://example.com:8443/a/b?x=1#top\norigin = https://example.com:8443\nhost   = example.com   port = 8443\npath   = /a/b          query = x=1   fragment = top",
      note: [
        "URL.origin returns the scheme, host and port without the default port.",
        "URL.origin ត្រឡប់ scheme host និង port ដោយមិនមាន port លំនាំដើម។",
      ],
    },
    refs: ["rfc3986", "rfc6454", "whatwg-url", "mdn-url"],
    related: ["url-reference", "url-scheme-reference", "url-hostname-reference"],
    kw: "origin",
    check: () =>
      url("https://example.com:8443/a/b?x=1#top").origin === "https://example.com:8443" &&
      url("http://example.com:80/").origin === "http://example.com",
  },
  "url-scheme-reference": {
    en: "URL Scheme Reference",
    kh: "ឯកសារយោង URL Scheme",
    ov: [
      "The scheme is the first part of a URL before the colon. It says which rules and protocol apply, for example https, mailto or file.",
      "scheme គឺជាផ្នែកដំបូងនៃ URL មុនសញ្ញា : ។ វាប្រាប់ថាច្បាប់ និងពិធីការណាដែលអនុវត្ត ឧទាហរណ៍ https mailto ឬ file។",
    ],
    use: [
      "Use it to check what a scheme allows and which schemes are safe to accept from users.",
      "ប្រើដើម្បីពិនិត្យអ្វីដែល scheme អនុញ្ញាត និង scheme ណាដែលសុវត្ថិភាពក្នុងការទទួលពីអ្នកប្រើ។",
    ],
    limit: [
      "The registry of schemes is kept by IANA and changes; the table lists the common ones only.",
      "ការចុះបញ្ជី scheme ត្រូវបានរក្សាដោយ IANA ហើយផ្លាស់ប្តូរ៖ តារាងរាយតែ scheme ទូទៅប៉ុណ្ណោះ។",
    ],
    secs: [
      sec(
        "Syntax",
        "វាក្យសម្ព័ន្ធ",
        'scheme = ALPHA *( ALPHA / DIGIT / "+" / "-" / "." ). It starts with a letter and is case-insensitive; the canonical form is lower case.',
        'scheme = ALPHA *( ALPHA / DIGIT / "+" / "-" / "." )។ វាចាប់ផ្តើមដោយអក្សរ ហើយមិនប្រកាន់អក្សរធំតូច៖ ទម្រង់ canonical គឺអក្សរតូច។',
      ),
      sec(
        "Special schemes",
        "scheme ពិសេស",
        "The WHATWG standard has six special schemes with a default port: http 80, https 443, ws 80, wss 443, ftp 21 and file (no port). They get special parsing, for example backslashes become slashes.",
        "ស្តង់ដារ WHATWG មាន scheme ពិសេសប្រាំមួយដែលមាន port លំនាំដើម៖ http 80, https 443, ws 80, wss 443, ftp 21 និង file (គ្មាន port)។ ពួកវាត្រូវបានវិភាគពិសេស ឧទាហរណ៍ backslash ក្លាយជា slash។",
      ),
      sec(
        "Dangerous schemes",
        "scheme គ្រោះថ្នាក់",
        "javascript:, data: and vbscript: URLs can run code or hide content when placed in href or redirect targets. Accept an allow-list (usually http and https) instead of blocking a deny-list.",
        "URL javascript: data: និង vbscript: អាចដំណើរការកូដ ឬលាក់មាតិកា ពេលដាក់ក្នុង href ឬគោលដៅ redirect។ ទទួលតាមបញ្ជីអនុញ្ញាត (ជាធម្មតា http និង https) ជំនួសការហាមឃាត់តាមបញ្ជីហាមឃាត់។",
      ),
    ],
    ex: {
      code: "HTTPS://Example.com  ->  https://example.com/\nnew URL('javascript:alert(1)').protocol  ->  'javascript:'",
      note: [
        "The URL parser lowercases the scheme, but it does not reject javascript: URLs; your code must check protocol against an allow-list.",
        "ឧបករណ៍វិភាគ URL ធ្វើ scheme ជាអក្សរតូច ប៉ុន្តែមិនបដិសេធ URL javascript: ទេ៖ កូដរបស់អ្នកត្រូវពិនិត្យ protocol តាមបញ្ជីអនុញ្ញាត។",
      ],
    },
    table: {
      title: ["Common schemes", "scheme ទូទៅ"],
      head: [
        ["Scheme", "Scheme"],
        ["Default port", "port លំនាំដើម"],
        ["Use", "ការប្រើ"],
      ],
      rows: [
        ["http", "80", ["Web pages", "ទំព័រវ៉ិប"]],
        ["https", "443", ["Web pages over TLS", "ទំព័រវ៉ិបតាម TLS"]],
        ["ftp", "21", ["File transfer (legacy)", "ផ្ទេរ file (ចាស់)"]],
        ["ws / wss", "80 / 443", ["WebSocket", "WebSocket"]],
        ["file", "-", ["Local files", "file ក្នុងម៉ាស៊ីន"]],
        ["mailto", "-", ["Email address", "អាសយដ្ឋានអ៊ីមែល"]],
        ["tel", "-", ["Phone number", "លេខទូរស័ព្ទ"]],
        ["data", "-", ["Inline content", "មាតិកាក្នុងខ្លួន"]],
        ["ssh", "22", ["Secure shell", "Secure shell"]],
      ],
    },
    refs: ["rfc3986", "iana-uri-schemes", "whatwg-url"],
    related: ["url-protocol-reference", "url-structure-reference", "url-security-reference"],
    kw: "special",
    check: () => url("HTTPS://Example.com").protocol === "https:" && url("javascript:alert(1)").protocol === "javascript:",
  },
  "url-protocol-reference": {
    en: "URL Protocol Reference",
    kh: "ឯកសារយោងអំពីពិធីការ URL",
    ov: [
      "The scheme names the URL type, the protocol is how the client talks to the server. https means HTTP over TLS; ws means WebSocket.",
      "scheme ដាក់ឈ្មោះប្រភេទ URL ហើយ protocol គឺជាវិធីដែល client និយាយជាមួយម៉ាស៊ីនបម្រើ។ https មានន័យថា HTTP តាម TLS ហើយ ws មានន័យថា WebSocket។",
    ],
    use: [
      "Use it to choose between http, https, ws and wss and to know what upgrade or downgrade means.",
      "ប្រើដើម្បីជ្រើសរវាង http https ws និង wss និងដឹងថាការ upgrade ឬ downgrade មានន័យអ្វី។",
    ],
    limit: [
      "The scheme does not guarantee the protocol: a server can answer http on port 443. In the browser API, URL.protocol includes the trailing colon.",
      "scheme មិនធានា protocol ទេ៖ ម៉ាស៊ីនបម្រើអាចឆ្លើយ http លើ port 443។ ក្នុង API របស់ browser URL.protocol រួមទាំងសញ្ញា : ចុង។",
    ],
    secs: [
      sec(
        "Scheme versus protocol",
        "Scheme ធៀបនឹង protocol",
        "RFC 3986 only has a scheme. People say protocol for the part before ://. The browser URL.protocol property returns the scheme with a colon, such as https:.",
        "RFC 3986 មានតែ scheme។ មនុស្សនិយាយ protocol សម្រាប់ផ្នែកមុន ://។ ទ្រព្យ URL.protocol របស់ browser ត្រឡប់ scheme ជាមួយសញ្ញា : ដូចជា https:។",
      ),
      sec(
        "HTTP and HTTPS",
        "HTTP និង HTTPS",
        "https adds TLS: the connection is encrypted and the server is authenticated by its certificate. Mixed content (an http resource on an https page) is blocked or upgraded by browsers.",
        "https បន្ថែម TLS៖ ការតភ្ជាប់ត្រូវបាន encrypt ហើយម៉ាស៊ីនបម្រើត្រូវបានផ្ទៀងផ្ទាត់ដោយ certificate។ Mixed content (ធនធាន http លើទំព័រ https) ត្រូវបាន browser រារាំង ឬ upgrade។",
      ),
      sec(
        "WebSocket",
        "WebSocket",
        "ws and wss start as an HTTP request that is upgraded (RFC 6455). Use wss on https pages; browsers block ws from secure contexts.",
        "ws និង wss ចាប់ផ្តើមជាសំណើ HTTP ដែលត្រូវបាន upgrade (RFC 6455)។ ប្រើ wss លើទំព័រ https៖ browser រារាំង ws ពីបរិបទសុវត្ថិភាព។",
      ),
      sec(
        "Protocol-relative URLs",
        "URL ទាក់ទង protocol",
        "//example.com/a inherits the scheme of the page. It is no longer recommended: always write https.",
        "//example.com/a ទទួលមរតក scheme របស់ទំព័រ។ វាលែងត្រូវបានណែនាំ៖ សរសេរ https ជានិច្ច។",
      ),
    ],
    ex: {
      code: "new URL('wss://example.com/chat').protocol -> 'wss:'\nnew URL('//example.com/a', 'https://site.test/').href -> 'https://example.com/a'",
      note: ["The protocol-relative reference takes https: from the base URL.", "ឯកសារយោងទាក់ទង protocol យក https: ពី URL មូលដ្ឋាន។"],
    },
    refs: ["rfc6455", "rfc9110", "whatwg-url", "iana-uri-schemes"],
    related: ["url-scheme-reference", "url-port-reference", "url-security-reference"],
    kw: "websocket",
    check: () =>
      url("wss://example.com/chat").protocol === "wss:" &&
      new URL("//example.com/a", "https://site.test/").href === "https://example.com/a",
  },
  "url-hostname-reference": {
    en: "URL Hostname Reference",
    kh: "ឯកសារយោងអំពីឈ្មោះម៉ាស៊ីនក្នុង URL",
    ov: [
      "The host of a URL is a registered name (example.com), an IPv4 address (192.0.2.1) or an IPv6 address in brackets ([2001:db8::1]).",
      "host នៃ URL គឺជាឈ្មោះដែលបានចុះបញ្ជី (example.com) អាសយដ្ឋាន IPv4 (192.0.2.1) ឬអាសយដ្ឋាន IPv6 ក្នុងតង្កៀប ([2001:db8::1])។",
    ],
    use: [
      "Use it to check what a valid host looks like and why hostnames need care in security checks.",
      "ប្រើដើម្បីពិនិត្យថាអ្វីជា host ត្រឹមត្រូវ និងមូលហេតុដែល hostname ត្រូវការការប្រុងប្រយ័ត្នក្នុងការពិនិត្យសុវត្ថិភាព។",
    ],
    limit: [
      "No DNS lookup is made. A name can be syntactically valid and still not exist.",
      "មិនមានការ lookup DNS ទេ។ ឈ្មោះអាចត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធ ប៉ុន្តែមិនមាន។",
    ],
    secs: [
      sec(
        "Domain name rules",
        "ច្បាប់ឈ្មោះដែន",
        "Labels are separated by dots, each 1 to 63 octets, and the whole name is at most 253 characters. Letters, digits and hyphens are used; a label does not start or end with a hyphen (RFC 1123).",
        "label ត្រូវបានបំបែកដោយចុច ម្នាក់ៗ ១ ដល់ ៦៣ octet ហើយឈ្មោះទាំងមូលយ៉ាងច្រើន ២៥៣ តួ។ ប្រើអក្សរ ខ្ទង់ និង hyphen៖ label មិនចាប់ផ្តើម ឬបញ្ចប់ដោយ hyphen (RFC 1123)។",
      ),
      sec(
        "IP addresses",
        "អាសយដ្ឋាន IP",
        "IPv6 is written in square brackets because it contains colons. The WHATWG parser also accepts shortened IPv4 forms such as 127.1 and 0x7f.1, and converts them to 127.0.0.1.",
        "IPv6 ត្រូវបានសរសេរក្នុងតង្កៀបការ៉េ ព្រោះវាមានសញ្ញា : ។ ឧបករណ៍វិភាគ WHATWG ក៏ទទួលទម្រង់ IPv4 ខ្លីដូចជា 127.1 និង 0x7f.1 ហើយបម្លែងទៅ 127.0.0.1។",
      ),
      sec(
        "Security",
        "សុវត្ថិភាព",
        "Do not decide a host is safe from the text of the URL. Compare the parsed host, not a substring: https://example.com@evil.test/ has the host evil.test.",
        "កុំសម្រេចថា host សុវត្ថិភាពពីអត្ថបទ URL។ ប្រៀបធៀប host ដែលបានវិភាគ មិនមែន substring ទេ៖ https://example.com@evil.test/ មាន host ជា evil.test។",
      ),
      sec(
        "Case and trailing dot",
        "អក្សរធំតូច និងចុចចុង",
        "Hostnames are case-insensitive and are lower-cased by the parser. A trailing dot (example.com.) is a fully qualified name and a different host string for cookies and certificates.",
        "hostname មិនប្រកាន់អក្សរធំតូច ហើយត្រូវបានធ្វើជាអក្សរតូចដោយ parser។ ចុចចុង (example.com.) គឺជាឈ្មោះ fully qualified និងជាខ្សែ host ផ្សេងសម្រាប់ cookie និង certificate។",
      ),
    ],
    ex: {
      code: "new URL('https://EXAMPLE.com@Evil.test/').hostname -> 'evil.test'\nnew URL('http://127.1/').hostname -> '127.0.0.1'\nnew URL('http://[2001:db8::1]/').hostname -> '[2001:db8::1]'",
      note: ["The text before @ is credentials, not the host.", "អត្ថបទមុន @ គឺជាព័ត៌មានចូលប្រើ មិនមែន host ទេ។"],
    },
    refs: ["rfc3986", "rfc1123", "whatwg-url", "rfc6890"],
    related: ["domain-name-reference", "url-port-reference", "url-security-reference"],
    kw: "ipv6",
    check: () =>
      url("https://EXAMPLE.com@Evil.test/").hostname === "evil.test" &&
      url("http://127.1/").hostname === "127.0.0.1" &&
      url("http://[2001:db8::1]/").hostname === "[2001:db8::1]",
  },
  "url-port-reference": {
    en: "URL Port Reference",
    kh: "ឯកសារយោងអំពីច្រកក្នុង URL",
    ov: [
      "The port is a number from 0 to 65535 after the host and a colon. When it is missing, the default port of the scheme is used.",
      "port គឺជាលេខពី 0 ដល់ 65535 បន្ទាប់ពី host និងសញ្ញា : ។ ពេលមិនមាន port លំនាំដើមនៃ scheme ត្រូវបានប្រើ។",
    ],
    use: ["Use it to know the default ports and how the URL parser treats them.", "ប្រើដើម្បីដឹង port លំនាំដើម និងរបៀបដែល URL parser ចាត់ទុកវា។"],
    limit: [
      "The parser accepts ports up to 65535; browsers also block some ports (for example 25 and 6667) for fetch.",
      "parser ទទួល port រហូតដល់ 65535៖ browser ក៏រារាំង port ខ្លះ (ឧទាហរណ៍ 25 និង 6667) សម្រាប់ fetch។",
    ],
    secs: [
      sec(
        "Default ports",
        "port លំនាំដើម",
        "http 80, https 443, ws 80, wss 443, ftp 21. If the written port equals the default, the WHATWG parser drops it: new URL('https://a.test:443/').port is an empty string.",
        "http 80, https 443, ws 80, wss 443, ftp 21។ បើ port ដែលសរសេរស្មើ port លំនាំដើម parser WHATWG លុបវា៖ new URL('https://a.test:443/').port ជាខ្សែអក្សរទទេ។",
      ),
      sec(
        "Ranges",
        "ជួរ",
        "0 to 1023 are well-known ports, 1024 to 49151 are registered ports and 49152 to 65535 are dynamic. Port 0 is reserved and cannot be used in a URL you intend to connect to.",
        "0 ដល់ 1023 ជា port ល្បី 1024 ដល់ 49151 ជា port ចុះបញ្ជី ហើយ 49152 ដល់ 65535 ជា port ថាមវន្ត។ Port 0 ត្រូវបានរក្សាទុក ហើយមិនអាចប្រើក្នុង URL ដែលអ្នកចង់តភ្ជាប់។",
      ),
      sec(
        "Errors",
        "កំហុស",
        "A port above 65535, a negative number or a non-digit makes the URL invalid: new URL('http://a.test:99999') throws.",
        "port លើស 65535 លេខអវិជ្ជមាន ឬតួមិនមែនខ្ទង់ ធ្វើឲ្យ URL មិនត្រឹមត្រូវ៖ new URL('http://a.test:99999') បោះកំហុស។",
      ),
    ],
    ex: {
      code: "new URL('https://a.test:443/').port  -> ''\nnew URL('https://a.test:8443/').port -> '8443'\nnew URL('http://a.test:99999')       -> TypeError",
      note: ["Only a non-default port stays in the URL text.", "មានតែ port មិនមែនលំនាំដើមប៉ុណ្ណោះដែលនៅក្នុងអត្ថបទ URL។"],
    },
    refs: ["rfc3986", "whatwg-url", "iana-uri-schemes"],
    related: ["url-protocol-reference", "url-hostname-reference", "url-structure-reference"],
    kw: "default",
    check: () => {
      let threw = false;
      try {
        url("http://a.test:99999");
      } catch {
        threw = true;
      }
      return url("https://a.test:443/").port === "" && url("https://a.test:8443/").port === "8443" && threw;
    },
  },
  "url-path-reference": {
    en: "URL Path Reference",
    kh: "ឯកសារយោងអំពីផ្លូវក្នុង URL",
    ov: [
      "The path is the part after the authority and before ? or #. It is a list of segments separated by slashes.",
      "path គឺជាផ្នែកបន្ទាប់ពី authority និងមុន ? ឬ # ។ វាជាបញ្ជី segment ដែលបំបែកដោយ slash។",
    ],
    use: [
      "Use it to understand dot segments, empty segments, trailing slashes and encoding inside a path.",
      "ប្រើដើម្បីយល់ពី dot segment segment ទទេ slash ចុង និងការ encode ក្នុង path។",
    ],
    limit: [
      "Mapping a path to a file or route is up to the server; the standard says nothing about it.",
      "ការផ្គូផ្គង path ទៅ file ឬ route ជាកិច្ចរបស់ម៉ាស៊ីនបម្រើ៖ ស្តង់ដារមិននិយាយអ្វីអំពីវាទេ។",
    ],
    secs: [
      sec(
        "Segments",
        "Segment",
        "/a/b/c has three segments. A slash inside a segment must be written %2F. Servers differ on whether %2F is treated as a separator, so avoid it in paths.",
        "/a/b/c មាន segment បី។ slash ក្នុង segment ត្រូវសរសេរ %2F។ ម៉ាស៊ីនបម្រើខុសគ្នាថាតើ %2F ត្រូវបានចាត់ទុកជាតួបំបែកឬអត់ ដូច្នេះចៀសវាងវាក្នុង path។",
      ),
      sec(
        "Dot segments",
        "ផ្នែកផ្លូវដែលមានតែចំណុច",
        "/a/./b/../c resolves to /a/c (RFC 3986 section 5.2.4). Browsers resolve dot segments before sending the request; encoded dots (%2e) are also treated as dots by the WHATWG parser.",
        "/a/./b/../c ដោះស្រាយទៅ /a/c (RFC 3986 ផ្នែក 5.2.4)។ Browser ដោះស្រាយ dot segment មុនផ្ញើសំណើ៖ ចុចដែល encode (%2e) ក៏ត្រូវបានចាត់ទុកជាចុចដោយ parser WHATWG ដែរ។",
      ),
      sec(
        "Trailing slash",
        "Slash ចុង",
        "/docs and /docs/ are different paths. Many servers redirect one to the other; pick one form and keep it for SEO and caching.",
        "/docs និង /docs/ ជា path ខុសគ្នា។ ម៉ាស៊ីនបម្រើជាច្រើន redirect ពីមួយទៅមួយ៖ ជ្រើសទម្រង់មួយ ហើយរក្សាវាសម្រាប់ SEO និង caching។",
      ),
      sec(
        "Allowed characters",
        "តួអក្សរដែលអនុញ្ញាត",
        "A path may contain unreserved characters, sub-delims and : @, and percent-encoded bytes. Spaces and non-ASCII characters are written as UTF-8 percent-encoded bytes.",
        "path អាចមានតួ unreserved sub-delims និង : @ និង byte ដែល percent-encode។ ចន្លោះ និងតួមិនមែន ASCII ត្រូវបានសរសេរជា byte UTF-8 ដែល percent-encode។",
      ),
    ],
    ex: {
      code: "new URL('/a/./b/../c d', 'https://x.test').pathname -> '/a/c%20d'\nnew URL('https://x.test/a/%2e%2e/b').pathname      -> '/b'",
      note: ["The parser resolves dots and encodes the space.", "parser ដោះស្រាយចុច និង encode ចន្លោះ។"],
    },
    refs: ["rfc3986", "whatwg-url", "mdn-url"],
    related: ["url-query-parameter-reference", "percent-encoding-reference", "url-normalization-reference"],
    kw: "dot",
    check: () => new URL("/a/./b/../c d", "https://x.test").pathname === "/a/c%20d" && url("https://x.test/a/%2e%2e/b").pathname === "/b",
  },
  "url-query-parameter-reference": {
    en: "URL Query Parameter Reference",
    kh: "ឯកសារយោងអំពីប៉ារ៉ាម៉ែត្រសំណួរក្នុង URL",
    ov: [
      "The query follows the first ? and lasts up to the fragment. By convention it is a list of name=value pairs joined by &.",
      "query ដើរតាម ? ដំបូង ហើយរហូតដល់ fragment។ តាមទម្លាប់វាជាបញ្ជីគូ name=value ដែលភ្ជាប់ដោយ &។",
    ],
    use: [
      "Use it to see how pairs are encoded, how repeated names behave and where + and %20 differ.",
      "ប្រើដើម្បីមើលរបៀប encode គូ របៀបឈ្មោះដដែលៗដំណើរការ និងកន្លែងដែល + និង %20 ខុសគ្នា។",
    ],
    limit: [
      "The pair syntax is a convention (HTML forms and WHATWG URLSearchParams); RFC 3986 only defines the query as text. Arrays and nested objects have no standard form.",
      "វាក្យសម្ព័ន្ធគូជាទម្លាប់ (ទម្រង់ HTML និង URLSearchParams របស់ WHATWG)៖ RFC 3986 កំណត់ query ជាអត្ថបទប៉ុណ្ណោះ។ array និង object ជាន់គ្នាគ្មានទម្រង់ស្តង់ដារ។",
    ],
    secs: [
      sec(
        "Pairs",
        "គូ",
        "?a=1&b=two%20words. Names and values are percent-encoded; = and & inside a value must be written %3D and %26.",
        "?a=1&b=two%20words។ ឈ្មោះ និងតម្លៃត្រូវ percent-encode៖ = និង & ក្នុងតម្លៃត្រូវសរសេរ %3D និង %26។",
      ),
      sec(
        "Plus versus %20",
        "Plus ធៀបនឹង %20",
        "In application/x-www-form-urlencoded (HTML forms, URLSearchParams) a space is +. In a path, and in strict RFC 3986 queries, a space is %20 and + is a literal plus.",
        "ក្នុង application/x-www-form-urlencoded (ទម្រង់ HTML, URLSearchParams) ចន្លោះគឺ +។ ក្នុង path និងក្នុង query RFC 3986 តឹងរ៉ឹង ចន្លោះគឺ %20 ហើយ + គឺជាសញ្ញាបូកពិត។",
      ),
      sec(
        "Repeated names",
        "ឈ្មោះដដែលៗ",
        "?tag=a&tag=b has two values for tag. URLSearchParams.getAll('tag') returns both, get('tag') only the first. Frameworks differ: some keep the last value.",
        "?tag=a&tag=b មានតម្លៃពីរសម្រាប់ tag។ URLSearchParams.getAll('tag') ត្រឡប់ទាំងពីរ ហើយ get('tag') ត្រឡប់តែតម្លៃដំបូង។ Framework ខុសគ្នា៖ ខ្លះរក្សាតម្លៃចុងក្រោយ។",
      ),
      sec(
        "Order and secrets",
        "លំដាប់ និងអាថ៌កំបាំង",
        "The order of parameters is kept but not meaningful to caches unless sorted. Never put tokens or passwords in a query: URLs end up in logs, history and Referer headers.",
        "លំដាប់នៃប៉ារ៉ាម៉ែត្រត្រូវបានរក្សា ប៉ុន្តែគ្មានន័យសម្រាប់ cache លុះត្រាតែតម្រៀប។ កុំដាក់ token ឬពាក្យសម្ងាត់ក្នុង query៖ URL ទៅដល់ log ប្រវត្តិ និង header Referer។",
      ),
    ],
    ex: {
      code: "new URLSearchParams('a=1&a=2&q=x+y%20z').getAll('a') -> ['1','2']\nnew URLSearchParams('q=x+y%20z').get('q')             -> 'x y z'\nnew URLSearchParams({q:'a b'}).toString()             -> 'q=a+b'",
      note: ["URLSearchParams reads + as a space and writes a space as +.", "URLSearchParams អាន + ជាចន្លោះ ហើយសរសេរចន្លោះជា +។"],
    },
    refs: ["rfc3986", "whatwg-url", "mdn-urlsearchparams"],
    related: ["url-path-reference", "percent-encoding-reference", "utm-parameter-reference"],
    kw: "plus",
    check: () =>
      new URLSearchParams("a=1&a=2&q=x+y%20z").getAll("a").join() === "1,2" &&
      new URLSearchParams("q=x+y%20z").get("q") === "x y z" &&
      new URLSearchParams({ q: "a b" }).toString() === "q=a+b",
  },
  "url-fragment-reference": {
    en: "URL Fragment Reference",
    kh: "ឯកសារយោងអំពីផ្នែកបន្ទាប់ពី # ក្នុង URL",
    ov: [
      "The fragment follows the first # and points to a part of the resource, such as an element id. It is handled by the browser.",
      "fragment ដើរតាម # ដំបូង ហើយចង្អុលទៅផ្នែកមួយនៃធនធាន ដូចជា id នៃធាតុ។ វាត្រូវបានដោះស្រាយដោយ browser។",
    ],
    use: [
      "Use it for in-page links and single-page app routes, and to know what servers never see.",
      "ប្រើសម្រាប់តំណក្នុងទំព័រ និង route របស់ single-page app ហើយដឹងអ្វីដែលម៉ាស៊ីនបម្រើមិនឃើញ។",
    ],
    limit: [
      "The meaning of a fragment depends on the media type. For HTML it is an id or a name; text fragments (#:~:text=) are a browser feature.",
      "អត្ថន័យនៃ fragment អាស្រ័យលើប្រភេទ media។ សម្រាប់ HTML វាជា id ឬ name៖ text fragment (#:~:text=) ជាមុខងាររបស់ browser។",
    ],
    secs: [
      sec(
        "Not sent to the server",
        "មិនផ្ញើទៅម៉ាស៊ីនបម្រើ",
        "The browser removes the fragment before it sends the request, so the server cannot read it and it is not in the Referer header. Server-side tracking or routing cannot use it.",
        "Browser លុប fragment មុនផ្ញើសំណើ ដូច្នេះម៉ាស៊ីនបម្រើមិនអាចអានវាបាន ហើយវាមិនមាននៅក្នុង header Referer។ ការតាមដាន ឬ routing ខាងម៉ាស៊ីនបម្រើមិនអាចប្រើវាបានទេ។",
      ),
      sec(
        "Fragment and redirects",
        "Fragment និង redirect",
        "If a redirect response has no fragment in Location, the browser keeps the original fragment (RFC 9110 section 10.2.2).",
        "បើការឆ្លើយ redirect គ្មាន fragment ក្នុង Location browser រក្សា fragment ដើម (RFC 9110 ផ្នែក 10.2.2)។",
      ),
      sec(
        "Encoding",
        "ការ encode",
        "Characters not allowed in a fragment are percent-encoded; the parser leaves most others as they are. A second # inside the fragment is part of the fragment.",
        "តួអក្សរដែលមិនអនុញ្ញាតក្នុង fragment ត្រូវបាន percent-encode៖ parser ទុកតួផ្សេងភាគច្រើនដូចដើម។ # ទីពីរក្នុង fragment គឺជាផ្នែកនៃ fragment។",
      ),
      sec(
        "Single-page apps",
        "កម្មវិធីទំព័រតែមួយ",
        "Hash routing (#/users/1) works without server configuration because the server never sees the hash. The History API with real paths needs the server to return the app for every route.",
        "Hash routing (#/users/1) ដំណើរការដោយមិនត្រូវការការកំណត់ម៉ាស៊ីនបម្រើ ព្រោះម៉ាស៊ីនបម្រើមិនឃើញ hash។ History API ជាមួយ path ពិតត្រូវការឲ្យម៉ាស៊ីនបម្រើត្រឡប់កម្មវិធីសម្រាប់គ្រប់ route។",
      ),
    ],
    ex: {
      code: "new URL('https://a.test/p?x=1#sec 2').hash -> '#sec%202'\nnew URL('https://a.test/p#a#b').hash       -> '#a#b'",
      note: ["Everything after the first # belongs to the fragment.", "អ្វីគ្រប់យ៉ាងបន្ទាប់ពី # ដំបូងជារបស់ fragment។"],
    },
    refs: ["rfc3986", "rfc9110", "whatwg-url", "mdn-url"],
    related: ["url-structure-reference", "url-redirect-reference", "url-query-parameter-reference"],
    kw: "server",
    check: () => url("https://a.test/p?x=1#sec 2").hash === "#sec%202" && url("https://a.test/p#a#b").hash === "#a#b",
  },
  "percent-encoding-reference": {
    en: "Percent Encoding Reference",
    kh: "ឯកសារយោងអំពីការអ៊ិនកូដដោយប្រើសញ្ញាភាគរយ",
    ov: [
      "Percent-encoding writes a byte as % and two hexadecimal digits, so any character can be placed in a URL: a space is %20 and é (UTF-8 bytes C3 A9) is %C3%A9.",
      "Percent-encoding សរសេរ byte ជា % និងខ្ទង់ hexadecimal ពីរ ដូច្នេះតួអក្សរណាក៏អាចដាក់ក្នុង URL បាន៖ ចន្លោះគឺ %20 ហើយ é (byte UTF-8 C3 A9) គឺ %C3%A9។",
    ],
    use: [
      "Use it to decide what to encode in each part and to avoid double encoding.",
      "ប្រើដើម្បីសម្រេចថាត្រូវ encode អ្វីក្នុងផ្នែកនីមួយៗ និងចៀសវាងការ encode ពីរដង។",
    ],
    limit: [
      "The set of characters that must be encoded depends on the component; one function cannot be right for the whole URL.",
      "សំណុំតួអក្សរដែលត្រូវ encode អាស្រ័យលើ component៖ អនុគមន៍តែមួយមិនអាចត្រឹមត្រូវសម្រាប់ទាំង URL ទេ។",
    ],
    secs: [
      sec(
        "Rules",
        "ច្បាប់",
        "Encode the UTF-8 bytes of the character, each as %XX. Use upper-case hex (RFC 3986 section 2.1). Unreserved characters (A-Z a-z 0-9 - . _ ~) never need encoding and should not be encoded.",
        "Encode byte UTF-8 នៃតួអក្សរ ម្នាក់ៗជា %XX។ ប្រើ hex អក្សរធំ (RFC 3986 ផ្នែក 2.1)។ តួ unreserved (A-Z a-z 0-9 - . _ ~) មិនត្រូវការ encode ទេ ហើយមិនគួរ encode។",
      ),
      sec(
        "Per component",
        "តាម component",
        "Encode the data, not the delimiters: encode a value with encodeURIComponent, not encodeURI. encodeURI keeps / ? # & = so a value containing them would change the URL structure.",
        "Encode ទិន្នន័យ មិនមែនតួកំណត់ទេ៖ encode តម្លៃដោយ encodeURIComponent មិនមែន encodeURI ទេ។ encodeURI ទុក / ? # & = ដូច្នេះតម្លៃដែលមានវានឹងផ្លាស់ប្តូររចនាសម្ព័ន្ធ URL។",
      ),
      sec(
        "Double encoding",
        "Encode ពីរដង",
        "Encoding %20 again gives %2520. Encode once, at the point where the value is placed into the URL, and decode once when reading it.",
        "Encode %20 ម្តងទៀតផ្តល់ %2520។ Encode ម្តង នៅពេលដាក់តម្លៃក្នុង URL ហើយ decode ម្តងពេលអាន។",
      ),
      sec(
        "Invalid sequences",
        "លំដាប់មិនត្រឹមត្រូវ",
        "A % that is not followed by two hex digits is invalid; decodeURIComponent('%') throws a URIError, while the URL parser leaves such a % as it is.",
        "% ដែលមិនមានខ្ទង់ hex ពីរតាមក្រោយគឺមិនត្រឹមត្រូវ៖ decodeURIComponent('%') បោះ URIError ខណៈ URL parser ទុក % បែបនេះដូចដើម។",
      ),
    ],
    ex: {
      code: "encodeURIComponent('café & crème') -> 'caf%C3%A9%20%26%20cr%C3%A8me'\nencodeURIComponent('a/b?c')        -> 'a%2Fb%3Fc'\nencodeURI('https://a.test/a b?c=d e') -> 'https://a.test/a%20b?c=d%20e'",
      note: ["encodeURIComponent encodes & and /, encodeURI keeps them.", "encodeURIComponent encode & និង / ហើយ encodeURI ទុកវា។"],
    },
    table: {
      title: ["Characters and their encoding", "តួអក្សរ និងការ encode របស់វា"],
      head: [
        ["Character", "តួអក្សរ"],
        ["Encoded", "Encode"],
        ["Note", "កំណត់ចំណាំ"],
      ],
      rows: [
        ["space", "%20", ["+ only in form encoding", "+ តែក្នុង form encoding"]],
        ["&", "%26", ["Separates query pairs", "បំបែកគូ query"]],
        ["=", "%3D", ["Separates name and value", "បំបែកឈ្មោះ និងតម្លៃ"]],
        ["#", "%23", ["Starts the fragment", "ចាប់ផ្តើម fragment"]],
        ["?", "%3F", ["Starts the query", "ចាប់ផ្តើម query"]],
        ["/", "%2F", ["Segment separator", "តួបំបែក segment"]],
        ["%", "%25", ["Always encode a literal percent", "encode សញ្ញា % ពិតជានិច្ច"]],
        ["é", "%C3%A9", ["UTF-8 bytes", "byte UTF-8"]],
      ],
    },
    refs: ["rfc3986", "mdn-encodeuricomponent", "whatwg-url"],
    related: ["url-reserved-characters-reference", "url-unreserved-characters-reference", "url-query-parameter-reference"],
    kw: "double",
    check: () =>
      encodeURIComponent("café & crème") === "caf%C3%A9%20%26%20cr%C3%A8me" &&
      encodeURIComponent("a/b?c") === "a%2Fb%3Fc" &&
      encodeURI("https://a.test/a b?c=d e") === "https://a.test/a%20b?c=d%20e",
  },
};
