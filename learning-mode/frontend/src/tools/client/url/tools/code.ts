import { expectedLabel } from "../core/kh-lines";
/* URL Tools: code generators for building, parsing, validating, encoding and normalizing URLs in 15 languages, and redirect configuration for web servers. */
import {
  EXT,
  GENERIC_LANGS,
  builder,
  canonical,
  ident,
  lit,
  parseModel,
  plusLangs,
  strictEnc,
  type GLang,
  type Kind,
  type Lang,
} from "../core/c-codegen";
import { generic } from "../core/c-codegen-generic";
import { inputD, invalid, lines, opt, selD, tool } from "../core/c-kit";
import { out, type UrlTool } from "../core/spec";
import { redirectConfig, REDIRECT_TARGETS } from "./code-redirect";

const EX1 = "https://api.example.com/v1/users/42/posts?page=2&sort=desc";
const EX2 = "https://example.com:8443/docs/guide%20v2/%E1%9E%81?q=caf%C3%A9&tag=a%26b#part%202";
const URL_IN: [string, string] = [
  "An example URL (http, https, ws, wss or ftp, without credentials) that the generated code builds.",
  "URL ឧទាហរណ៍ (http https ws wss ឬ ftp គ្មានព័ត៌មានចូលប្រើ) ដែលកូដបង្កើតឡើង។",
];
const runnableOpt = opt(
  "runnable",
  "boolean",
  [
    "Add a main function that prints the result, so the program can be run as it is.",
    "បន្ថែមអនុគមន៍ main ដែលបោះពុម្ពលទ្ធផល ដើម្បីឲ្យកម្មវិធីអាចដំណើរការបានដោយខ្លួនឯង។",
  ],
  { default: true },
);
const classOpt = (def: string) =>
  opt("className", "text", ["Name of the generated class or type.", "ឈ្មោះ class ឬប្រភេទដែលបានបង្កើត។"], { default: def });

/** Toolchains available when the generators were checked (see docs/AGY_PROGRESS_URL.md). Updated with the verification run. */
export const COMPILED: Record<string, string> = {
  java: "compiled with javac and run",
  spring: "compiled against the real spring-web jar and run",
  javascript: "run with Node.js",
  typescript: "type checked with tsc and run with Node.js",
  python: "byte compiled and run with Python 3",
  ruby: "run with Ruby 3.4",
  swift: "compiled with swiftc and run",
  dart: "run with the Dart SDK",
  kotlin: "NOT compiled (no Kotlin compiler on the test machine)",
  csharp: "NOT compiled (no .NET SDK on the test machine)",
  php: "NOT run (no PHP on the test machine)",
  go: "NOT compiled (no Go toolchain on the test machine)",
  rust: "NOT compiled (no Rust toolchain on the test machine)",
};
const checked = (k: string, kh: string): [string, string] => [`Generated code status: ${COMPILED[k]}.`, `ស្ថានភាពកូដដែលបានបង្កើត៖ ${kh}។`];
const KH_STATUS: Record<string, string> = {
  java: "បាន compile ដោយ javac ហើយដំណើរការ",
  spring: "បាន compile ជាមួយ jar spring-web ពិត ហើយដំណើរការ",
  javascript: "បានដំណើរការដោយ Node.js",
  typescript: "បានពិនិត្យ type ដោយ tsc ហើយដំណើរការដោយ Node.js",
  python: "បាន compile ជា byte code ហើយដំណើរការដោយ Python 3",
  ruby: "បានដំណើរការដោយ Ruby 3.4",
  swift: "បាន compile ដោយ swiftc ហើយដំណើរការ",
  dart: "បានដំណើរការដោយ Dart SDK",
  kotlin: "មិនបាន compile ទេ (គ្មាន Kotlin compiler លើម៉ាស៊ីនសាកល្បង)",
  csharp: "មិនបាន compile ទេ (គ្មាន .NET SDK លើម៉ាស៊ីនសាកល្បង)",
  php: "មិនបានដំណើរការទេ (គ្មាន PHP លើម៉ាស៊ីនសាកល្បង)",
  go: "មិនបាន compile ទេ (គ្មាន Go toolchain លើម៉ាស៊ីនសាកល្បង)",
  rust: "មិនបាន compile ទេ (គ្មាន Rust toolchain លើម៉ាស៊ីនសាកល្បង)",
};
const status = (k: string): [string, string] => checked(k, KH_STATUS[k]);
const lim = (en: string, kh: string, k: string): [string, string] => [`${en} ${status(k)[0]}`, `${kh} ${status(k)[1]}`];

interface B {
  slug: string;
  kh: string;
  lang: Lang;
  kind: Kind;
  key: string;
  ov: [string, string];
  use: [string, string];
  limit: [string, string];
  cls?: string;
  related: string[];
  refs: string[];
}

const builderTool = (b: B): UrlTool =>
  tool({
    kh: b.kh,
    ov: b.ov,
    use: b.use,
    limit: lim(b.limit[0], b.limit[1], b.key),
    input: true,
    options: [inputD(URL_IN), ...(b.cls ? [classOpt(b.cls)] : []), runnableOpt],
    samples: [{ input: EX1 }, { input: EX2, ...(b.cls ? { className: b.cls } : {}) }],
    related: b.related,
    refs: b.refs,
    run: (o, text) => {
      const m = parseModel(text);
      const cls = b.cls ? ident(o.str("className", b.cls) ?? "", b.cls) : "UrlExample";
      const code = builder(b.lang, m, cls, o.bool("runnable", true), b.kind);
      const plus = plusLangs.includes(b.lang) || b.kind === "searchparams";
      return out(
        code,
        `${b.lang === "java" || b.lang === "csharp" ? cls : "url_example"}.${EXT[b.lang]}`,
        { language: b.lang, expectedOutput: canonical(m, plus) },
        "text/plain",
      );
    },
  });

const B_TOOLS: B[] = [
  {
    slug: "java-uri-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Java URI Builder",
    lang: "java",
    kind: "uri-builder",
    key: "java",
    cls: "UrlBuilderExample",
    ov: [
      "Writes a runnable Java class that builds the example URL with java.net.URI, encoding each path segment and query value with URLEncoder fixed for RFC 3986.",
      "សរសេរ class Java ដែលអាចដំណើរការ ដែលបង្កើត URL ឧទាហរណ៍ដោយ java.net.URI ហើយ encode segment នីមួយៗ និងតម្លៃ query ដោយ URLEncoder ដែលកែសម្រួលតាម RFC 3986។",
    ],
    use: [
      "Use it when you cannot add a library and the multi-argument java.net.URI constructors give wrong escaping for & and = in values.",
      "ប្រើពេលអ្នកមិនអាចបន្ថែម library ហើយ constructor ច្រើន argument របស់ java.net.URI ផ្តល់ការ escape ខុសសម្រាប់ & និង = ក្នុងតម្លៃ។",
    ],
    limit: [
      "Pure JDK code (Java 10 or newer). URLEncoder is a form encoder, so the code replaces + by %20, * by %2A and %7E by ~.",
      "កូដ JDK សុទ្ធ (Java 10 ឬថ្មីជាង)។ URLEncoder ជា form encoder ដូច្នេះកូដជំនួស + ដោយ %20, * ដោយ %2A និង %7E ដោយ ~។",
    ],
    related: ["java-url-parser-code-generator", "spring-uricomponentsbuilder-generator", "kotlin-url-builder-code-generator"],
    refs: ["rfc3986", "rfc3987"],
  },
  {
    slug: "spring-boot-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Spring Boot URL Builder",
    lang: "java",
    kind: "spring-component",
    key: "spring",
    cls: "ExampleUrlFactory",
    ov: [
      "Writes a Spring @Component that builds the example URL with UriComponentsBuilder.pathSegment and queryParam and encodes it with build().encode().",
      "សរសេរ @Component របស់ Spring ដែលបង្កើត URL ឧទាហរណ៍ដោយ UriComponentsBuilder.pathSegment និង queryParam ហើយ encode ដោយ build().encode()។",
    ],
    use: [
      "Use it for outbound links, redirect targets and API client base URLs inside a Spring Boot service.",
      "ប្រើសម្រាប់តំណចេញ គោលដៅ redirect និង URL មូលដ្ឋានរបស់ API client ក្នុងសេវា Spring Boot។",
    ],
    limit: [
      "Needs spring-web on the classpath. pathSegment encodes a slash inside a segment, queryParam encodes & and = in values.",
      "ត្រូវការ spring-web ក្នុង classpath។ pathSegment encode សញ្ញា / ក្នុង segment ហើយ queryParam encode & និង = ក្នុងតម្លៃ។",
    ],
    related: ["spring-uricomponentsbuilder-generator", "java-uri-builder-code-generator", "spring-boot-route-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "javascript-url-api-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ JavaScript URL API",
    lang: "javascript",
    kind: "url-api",
    key: "javascript",
    ov: [
      "Writes JavaScript that builds the example URL with the WHATWG URL object, setting pathname, search and hash with strict percent-encoding.",
      "សរសេរ JavaScript ដែលបង្កើត URL ឧទាហរណ៍ដោយ object URL របស់ WHATWG ដោយកំណត់ pathname search និង hash ជាមួយ percent-encoding តឹងរ៉ឹង។",
    ],
    use: [
      "Use it in browsers and Node.js where new URL() is available and you want %20 instead of + in the query.",
      "ប្រើក្នុង browser និង Node.js ដែលមាន new URL() ហើយអ្នកចង់បាន %20 ជំនួស + ក្នុង query។",
    ],
    limit: [
      "The URL object normalizes the result (lower-case host, default port removed). Setting url.search by hand avoids the + that URLSearchParams would write.",
      "object URL ធ្វើឲ្យលទ្ធផលជាស្តង់ដារ (host អក្សរតូច លុប port លំនាំដើម)។ ការកំណត់ url.search ដោយដៃចៀសវាង + ដែល URLSearchParams នឹងសរសេរ។",
    ],
    related: ["javascript-urlsearchparams-code-generator", "typescript-url-builder-code-generator", "nodejs-url-parser-code-generator"],
    refs: ["whatwg-url", "mdn-url"],
  },
  {
    slug: "javascript-urlsearchparams-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ JavaScript URLSearchParams",
    lang: "javascript",
    kind: "searchparams",
    key: "javascript",
    ov: [
      "Writes JavaScript that builds the query of the example URL with URLSearchParams.append and joins it to the path of a URL object.",
      "សរសេរ JavaScript ដែលបង្កើត query នៃ URL ឧទាហរណ៍ដោយ URLSearchParams.append ហើយភ្ជាប់វាទៅ path នៃ object URL។",
    ],
    use: [
      "Use it for form-style queries and fetch() calls, where a space becomes + as in application/x-www-form-urlencoded.",
      "ប្រើសម្រាប់ query បែបទម្រង់ និងការហៅ fetch() ដែលចន្លោះក្លាយជា + ដូច application/x-www-form-urlencoded។",
    ],
    limit: [
      "URLSearchParams writes a space as + and encodes ! ' ( ) * differently from encodeURIComponent: the expected output shown in the header uses that form, which servers decode equally for queries but not in paths.",
      "URLSearchParams សរសេរចន្លោះជា + ហើយ encode ! ' ( ) * ខុសពី encodeURIComponent៖ លទ្ធផលរំពឹងទុកក្នុងបឋមកថាប្រើទម្រង់នោះ ដែលម៉ាស៊ីនបម្រើបកដូចគ្នាសម្រាប់ query ប៉ុន្តែមិនមែនក្នុង path ទេ។",
    ],
    related: ["javascript-url-api-code-generator", "url-query-parameter-code-generator", "typescript-url-builder-code-generator"],
    refs: ["whatwg-url", "mdn-url"],
  },
  {
    slug: "typescript-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ TypeScript URL Builder",
    lang: "typescript",
    kind: "ts-builder",
    key: "typescript",
    ov: [
      "Writes a typed TypeScript function buildUrl(origin, { segments, query, hash }) that percent-encodes every part, with an interface for the parts.",
      "សរសេរអនុគមន៍ TypeScript buildUrl(origin, { segments, query, hash }) មានប្រភេទ ដែល percent-encode គ្រប់ផ្នែក ជាមួយ interface សម្រាប់ផ្នែក។",
    ],
    use: [
      "Use it for API clients and tests where the URL parts are data and you want the compiler to check the call sites.",
      "ប្រើសម្រាប់ API client និងតេស្តដែលផ្នែក URL ជាទិន្នន័យ ហើយអ្នកចង់ឲ្យ compiler ពិនិត្យកន្លែងហៅ។",
    ],
    limit: [
      "Strict-mode TypeScript with no dependency; it assumes the origin has no trailing slash and does not parse existing query strings.",
      "TypeScript របៀប strict គ្មាន dependency វាសន្មតថា origin គ្មាន / ចុង ហើយមិនវិភាគ query string ដែលមានស្រាប់ទេ។",
    ],
    related: ["javascript-url-api-code-generator", "nextjs-url-builder-code-generator", "url-query-parameter-code-generator"],
    refs: ["whatwg-url", "mdn-url"],
  },
  {
    slug: "nextjs-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Next.js URL Builder",
    lang: "typescript",
    kind: "next-builder",
    key: "typescript",
    ov: [
      "Writes a lib/urls.ts module for a Next.js app: the site origin from NEXT_PUBLIC_SITE_URL and a buildUrl helper with strict percent-encoding, plus a Link usage hint.",
      "សរសេរ module lib/urls.ts សម្រាប់កម្មវិធី Next.js៖ origin ពី NEXT_PUBLIC_SITE_URL និង helper buildUrl ជាមួយ percent-encoding តឹងរ៉ឹង ព្រមទាំងគន្លឹះប្រើ Link។",
    ],
    use: [
      "Use it for canonical links, sitemaps and share URLs that must be absolute and consistent across server and client components.",
      "ប្រើសម្រាប់តំណ canonical sitemap និង URL ចែករំលែកដែលត្រូវតែ absolute និងស្របគ្នាក្នុង server និង client component។",
    ],
    limit: [
      "Only NEXT_PUBLIC_ variables are available in client components. The module has no Next.js import, so it also works in route handlers and tests.",
      "មានតែអថេរ NEXT_PUBLIC_ ប៉ុណ្ណោះក្នុង client component។ module គ្មាន import របស់ Next.js ដូច្នេះដំណើរការក្នុង route handler និងតេស្តបានដែរ។",
    ],
    related: ["typescript-url-builder-code-generator", "nextjs-route-generator", "javascript-url-api-code-generator"],
    refs: ["whatwg-url", "mdn-url"],
  },
  {
    slug: "python-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Python URL Builder",
    lang: "python",
    kind: "builder",
    key: "python",
    ov: [
      "Writes a Python 3 function that builds the example URL with urllib.parse.quote and urlunsplit.",
      "សរសេរអនុគមន៍ Python 3 ដែលបង្កើត URL ឧទាហរណ៍ដោយ urllib.parse.quote និង urlunsplit។",
    ],
    use: [
      "Use it for scripts and services that must not depend on requests or yarl.",
      "ប្រើសម្រាប់ script និងសេវាដែលមិនត្រូវពឹងលើ requests ឬ yarl។",
    ],
    limit: [
      'Standard library only. quote(safe="") encodes / inside a segment, which is what a path segment needs.',
      'ប្រើតែ standard library។ quote(safe="") encode / ក្នុង segment ដែលជាអ្វីដែល path segment ត្រូវការ។',
    ],
    related: ["python-url-parser-code-generator", "url-query-parameter-code-generator", "url-encoding-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "csharp-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ C# URL Builder",
    lang: "csharp",
    kind: "builder",
    key: "csharp",
    cls: "UrlExample",
    ov: [
      "Writes a C# static class that builds the example URL with UriBuilder and Uri.EscapeDataString.",
      "សរសេរ static class របស់ C# ដែលបង្កើត URL ឧទាហរណ៍ដោយ UriBuilder និង Uri.EscapeDataString។",
    ],
    use: [
      "Use it in .NET services and tests that need exact RFC 3986 escaping.",
      "ប្រើក្នុងសេវា .NET និងតេស្តដែលត្រូវការការ escape RFC 3986 ត្រឹមត្រូវ។",
    ],
    limit: [
      "Targets .NET 6 or newer (Uri.EscapeDataString follows RFC 3986 from .NET 4.5). UriBuilder may drop a default port.",
      "គោលដៅ .NET 6 ឬថ្មីជាង (Uri.EscapeDataString តាម RFC 3986 ចាប់ពី .NET 4.5)។ UriBuilder អាចលុប port លំនាំដើម។",
    ],
    related: ["url-validation-code-generator", "url-encoding-code-generator", "java-uri-builder-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "php-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ PHP URL Builder",
    lang: "php",
    kind: "builder",
    key: "php",
    ov: [
      "Writes a PHP 7.4 function that builds the example URL with rawurlencode, which follows RFC 3986.",
      "សរសេរអនុគមន៍ PHP 7.4 ដែលបង្កើត URL ឧទាហរណ៍ដោយ rawurlencode ដែលតាម RFC 3986។",
    ],
    use: [
      "Use it in WordPress, Laravel or plain PHP where urlencode (which writes +) would break paths.",
      "ប្រើក្នុង WordPress Laravel ឬ PHP ធម្មតា ដែល urlencode (ដែលសរសេរ +) នឹងបំបែក path។",
    ],
    limit: [
      "Uses rawurlencode for both path and query so spaces are %20. http_build_query with PHP_QUERY_RFC3986 is an alternative for associative arrays.",
      "ប្រើ rawurlencode សម្រាប់ទាំង path និង query ដូច្នេះចន្លោះជា %20។ http_build_query ជាមួយ PHP_QUERY_RFC3986 ជាជម្រើសសម្រាប់ associative array។",
    ],
    related: ["url-encoding-code-generator", "url-validation-code-generator", "python-url-builder-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "go-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Go URL Builder",
    lang: "go",
    kind: "builder",
    key: "go",
    ov: [
      "Writes a Go program that builds the example URL with net/url and strings.Builder, encoding with url.QueryEscape fixed for spaces.",
      "សរសេរកម្មវិធី Go ដែលបង្កើត URL ឧទាហរណ៍ដោយ net/url និង strings.Builder ដោយ encode ជាមួយ url.QueryEscape ដែលកែសម្រួលសម្រាប់ចន្លោះ។",
    ],
    use: [
      "Use it for services where url.Values.Encode would reorder the parameters and write + for spaces.",
      "ប្រើសម្រាប់សេវាដែល url.Values.Encode នឹងរៀបលំដាប់ប៉ារ៉ាម៉ែត្រឡើងវិញ ហើយសរសេរ + សម្រាប់ចន្លោះ។",
    ],
    limit: [
      "Standard library only. url.Parse is called at the end so a malformed result panics instead of being returned silently.",
      "ប្រើតែ standard library។ url.Parse ត្រូវបានហៅនៅចុង ដូច្នេះលទ្ធផលខុសទម្រង់នឹង panic ជំនួសការត្រឡប់ដោយស្ងៀមស្ងាត់។",
    ],
    related: ["url-validation-code-generator", "url-encoding-code-generator", "rust-url-builder-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "kotlin-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Kotlin URL Builder",
    lang: "kotlin",
    kind: "builder",
    key: "kotlin",
    cls: "BuildUrl",
    ov: [
      "Writes a Kotlin function that builds the example URL with java.net.URI and URLEncoder, using Kotlin collections and destructuring.",
      "សរសេរអនុគមន៍ Kotlin ដែលបង្កើត URL ឧទាហរណ៍ដោយ java.net.URI និង URLEncoder ដោយប្រើ collection និង destructuring របស់ Kotlin។",
    ],
    use: [
      "Use it for Android and server code that has no Ktor or OkHttp on the classpath.",
      "ប្រើសម្រាប់កូដ Android និងម៉ាស៊ីនបម្រើដែលគ្មាន Ktor ឬ OkHttp ក្នុង classpath។",
    ],
    limit: [
      "JDK classes only. With OkHttp you would use HttpUrl.Builder, with Ktor URLBuilder; both are not generated here.",
      "ប្រើតែ class របស់ JDK។ ជាមួយ OkHttp អ្នកនឹងប្រើ HttpUrl.Builder ជាមួយ Ktor URLBuilder ទាំងពីរមិនត្រូវបានបង្កើតទីនេះទេ។",
    ],
    related: ["java-uri-builder-code-generator", "url-validation-code-generator", "url-encoding-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "rust-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Rust URL Builder",
    lang: "rust",
    kind: "builder",
    key: "rust",
    ov: [
      "Writes a Rust program that builds the example URL with the url crate: path_segments_mut().extend and query_pairs_mut().append_pair.",
      "សរសេរកម្មវិធី Rust ដែលបង្កើត URL ឧទាហរណ៍ដោយ crate url៖ path_segments_mut().extend និង query_pairs_mut().append_pair។",
    ],
    use: [
      "Use it for reqwest, hyper or axum code where the url crate is already a dependency.",
      "ប្រើសម្រាប់កូដ reqwest hyper ឬ axum ដែល crate url ជា dependency រួចហើយ។",
    ],
    limit: [
      'Needs the url crate (add url = "2" to Cargo.toml). query_pairs_mut writes a space as + (form encoding).',
      'ត្រូវការ crate url (បន្ថែម url = "2" ក្នុង Cargo.toml)។ query_pairs_mut សរសេរចន្លោះជា + (form encoding)។',
    ],
    related: ["go-url-builder-code-generator", "url-validation-code-generator", "url-encoding-code-generator"],
    refs: ["whatwg-url"],
  },
  {
    slug: "ruby-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Ruby URL Builder",
    lang: "ruby",
    kind: "builder",
    key: "ruby",
    ov: [
      "Writes a Ruby script that builds the example URL with URI.parse and ERB::Util.url_encode.",
      "សរសេរ script Ruby ដែលបង្កើត URL ឧទាហរណ៍ដោយ URI.parse និង ERB::Util.url_encode។",
    ],
    use: [
      "Use it in Rails, Sinatra and scripts that need %20 instead of + in queries.",
      "ប្រើក្នុង Rails Sinatra និង script ដែលត្រូវការ %20 ជំនួស + ក្នុង query។",
    ],
    limit: [
      "Uses ERB::Util.url_encode (RFC 3986 unreserved set) from the standard library; URI.encode_uri_component would leave * and write ~ as %7E.",
      "ប្រើ ERB::Util.url_encode (សំណុំ unreserved របស់ RFC 3986) ពី standard library៖ URI.encode_uri_component នឹងទុក * និងសរសេរ ~ ជា %7E។",
    ],
    related: ["url-encoding-code-generator", "url-query-parameter-code-generator", "python-url-builder-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "swift-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Swift URL Builder",
    lang: "swift",
    kind: "builder",
    key: "swift",
    ov: [
      "Writes a Swift program that builds the example URL with URLComponents and percentEncodedPath/percentEncodedQuery using an unreserved-only character set.",
      "សរសេរកម្មវិធី Swift ដែលបង្កើត URL ឧទាហរណ៍ដោយ URLComponents និង percentEncodedPath/percentEncodedQuery ដោយប្រើសំណុំតួអក្សរ unreserved តែប៉ុណ្ណោះ។",
    ],
    use: [
      "Use it in iOS and macOS code, because queryItems leaves + and & unescaped inside values.",
      "ប្រើក្នុងកូដ iOS និង macOS ព្រោះ queryItems ទុក + និង & ក្នុងតម្លៃដោយមិន escape។",
    ],
    limit: [
      "Foundation only (also on Linux through swift-corelibs-foundation). The generated program is a top-level script.",
      "ប្រើតែ Foundation (ក៏មានលើ Linux តាម swift-corelibs-foundation)។ កម្មវិធីដែលបង្កើតជា script កម្រិតកំពូល។",
    ],
    related: ["url-encoding-code-generator", "kotlin-url-builder-code-generator", "dart-url-builder-code-generator"],
    refs: ["rfc3986"],
  },
  {
    slug: "dart-url-builder-code-generator",
    kh: "កម្មវិធីបង្កើតកូដ Dart URL Builder",
    lang: "dart",
    kind: "builder",
    key: "dart",
    ov: [
      "Writes a Dart program that builds the example URL with the Uri constructor (pathSegments, queryParameters, fragment).",
      "សរសេរកម្មវិធី Dart ដែលបង្កើត URL ឧទាហរណ៍ដោយ constructor Uri (pathSegments, queryParameters, fragment)។",
    ],
    use: [
      "Use it in Flutter and Dart servers where Uri encodes each segment for you.",
      "ប្រើក្នុង Flutter និងម៉ាស៊ីនបម្រើ Dart ដែល Uri encode segment នីមួយៗឲ្យអ្នក។",
    ],
    limit: [
      "Uri.queryParameters writes a space as +; the expected output in the header uses that form. Duplicate parameter names would need queryParametersAll.",
      "Uri.queryParameters សរសេរចន្លោះជា +៖ លទ្ធផលរំពឹងទុកក្នុងបឋមកថាប្រើទម្រង់នោះ។ ឈ្មោះប៉ារ៉ាម៉ែត្រស្ទួនត្រូវការ queryParametersAll។",
    ],
    related: ["swift-url-builder-code-generator", "url-encoding-code-generator", "kotlin-url-builder-code-generator"],
    refs: ["rfc3986"],
  },
];

// ------------------------------------------------------------------------------------------------- parsers
const parserOut = (raw: string) => {
  const u = new URL(raw);
  return [
    `scheme=${u.protocol.slice(0, -1)}`,
    `host=${u.hostname}`,
    `port=${u.port || "-1"}`,
    `path=${u.pathname}`,
    `query=${u.search.slice(1)}`,
    `fragment=${u.hash.slice(1)}`,
  ];
};
const parserTool = (
  slug: string,
  kh: string,
  lang: "java" | "javascript" | "python",
  ov: [string, string],
  use: [string, string],
  limit: [string, string],
  related: string[],
  refs: string[],
): UrlTool =>
  tool({
    kh,
    ov,
    use,
    limit: lim(limit[0], limit[1], lang),
    input: true,
    options: [
      inputD(["An example URL (without credentials) that the generated code parses.", "URL ឧទាហរណ៍ (គ្មានព័ត៌មានចូលប្រើ) ដែលកូដដែលបានបង្កើតវិភាគ។"]),
      ...(lang === "java" ? [classOpt("UrlParserExample")] : []),
    ],
    samples: [{ input: EX1 }, { input: EX2, ...(lang === "java" ? { className: "Parse" } : {}) }],
    related,
    refs,
    run: (o, text) => {
      const m = parseModel(text);
      void m;
      const raw = text.trim();
      const exp = parserOut(raw);
      const hdr = (c: string) => `${c} ${expectedLabel()}\n${exp.map((l) => `${c}   ${l}`).join("\n")}\n`;
      const L = (s: string) => lit(lang === "python" ? "python" : lang, s);
      if (lang === "java") {
        const cls = ident(o.str("className", "UrlParserExample") ?? "", "UrlParserExample");
        return out(
          `${hdr("//")}import java.net.URI;\n\npublic class ${cls} {\n    public static void main(String[] args) throws Exception {\n        URI uri = new URI(${L(raw)});\n        System.out.println("scheme=" + uri.getScheme());\n        System.out.println("host=" + uri.getHost());\n        System.out.println("port=" + uri.getPort());\n        System.out.println("path=" + uri.getRawPath());\n        System.out.println("query=" + (uri.getRawQuery() == null ? "" : uri.getRawQuery()));\n        System.out.println("fragment=" + (uri.getRawFragment() == null ? "" : uri.getRawFragment()));\n    }\n}\n`,
          `${cls}.java`,
          { language: lang, expectedOutput: exp.join("\n") },
        );
      }
      if (lang === "javascript")
        return out(
          `${hdr("//")}const url = new URL(${L(raw)});\n\nconsole.log(\`scheme=\${url.protocol.slice(0, -1)}\`);\nconsole.log(\`host=\${url.hostname}\`);\nconsole.log(\`port=\${url.port || "-1"}\`);\nconsole.log(\`path=\${url.pathname}\`);\nconsole.log(\`query=\${url.search.slice(1)}\`);\nconsole.log(\`fragment=\${url.hash.slice(1)}\`);\nfor (const [name, value] of url.searchParams) console.log(\`param \${name}=\${value}\`);\n`,
          "parse_url.js",
          { language: lang, expectedOutput: exp.join("\n") },
        );
      return out(
        `${hdr("#")}from urllib.parse import parse_qsl, urlsplit\n\nparts = urlsplit(${L(raw)})\nprint("scheme=" + parts.scheme)\nprint("host=" + (parts.hostname or ""))\nprint("port=" + str(parts.port if parts.port is not None else -1))\nprint("path=" + parts.path)\nprint("query=" + parts.query)\nprint("fragment=" + parts.fragment)\nfor name, value in parse_qsl(parts.query, keep_blank_values=True):\n    print(f"param {name}={value}")\n`,
        "parse_url.py",
        { language: lang, expectedOutput: exp.join("\n") },
      );
    },
  });

const springTemplate = tool({
  kh: "កម្មវិធីបង្កើតកូដ Spring UriComponentsBuilder",
  ov: [
    "Writes a Spring program that expands a URI template such as https://api.example.com/users/{id}/posts?page={page} with UriComponentsBuilder.encode().buildAndExpand(variables), so the variables are strictly encoded.",
    "សរសេរកម្មវិធី Spring ដែលពង្រីក URI template ដូចជា https://api.example.com/users/{id}/posts?page={page} ដោយ UriComponentsBuilder.encode().buildAndExpand(variables) ដូច្នេះអថេរត្រូវបាន encode យ៉ាងតឹងរ៉ឹង។",
  ],
  use: [
    "Use it for RestClient and RestTemplate calls where user input fills path and query variables and must not change the URL structure.",
    "ប្រើសម្រាប់ការហៅ RestClient និង RestTemplate ដែលទិន្នន័យអ្នកប្រើបំពេញអថេរ path និង query ហើយមិនត្រូវផ្លាស់ប្តូររចនាសម្ព័ន្ធ URL។",
  ],
  limit: lim(
    "Only {name} placeholders are supported (no {name:regex}). encode() before buildAndExpand makes a slash in a value become %2F; encode() after would leave it.",
    "គាំទ្រតែ placeholder {name} (គ្មាន {name:regex})។ encode() មុន buildAndExpand ធ្វើឲ្យ / ក្នុងតម្លៃក្លាយជា %2F ហើយ encode() ក្រោយនឹងទុកវា។",
    "spring",
  ),
  input: true,
  options: [
    inputD(["URI template with {name} placeholders.", "URI template ដែលមាន placeholder {name}។"]),
    opt("values", "textarea", ["Values of the variables, one name=value per line.", "តម្លៃនៃអថេរ មួយ name=value ក្នុងមួយបន្ទាត់។"], {
      default: "id=42\npage=2",
    }),
    classOpt("UriTemplateExample"),
  ],
  samples: [
    { input: "https://api.example.com/users/{id}/posts?page={page}", values: "id=42\npage=2" },
    { input: "https://example.com/files/{name}#{section}", values: "name=a/b c.txt\nsection=x y", className: "FilesUrl" },
  ],
  related: ["spring-boot-url-builder-code-generator", "java-uri-builder-code-generator", "url-template-variable-extractor"],
  refs: ["rfc3986", "rfc6570"],
  run: (o, text) => {
    const tpl = text.trim();
    const vars = [...new Set([...tpl.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]))];
    if (!vars.length) invalid("the template has no {name} placeholder");
    if (/[\s\u0000-\u001f"\\]/.test(tpl) || !/^https?:\/\//i.test(tpl) || tpl.length > 2048)
      invalid("template must be an http(s) URL without spaces");
    const values = new Map(
      lines(o.str("values", "") ?? "", 100, false).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)] as const),
    );
    for (const v of vars) if (!values.has(v)) invalid(`no value for {${v}}`);
    const cls = ident(o.str("className", "UriTemplateExample") ?? "", "UriTemplateExample");
    const expanded = tpl.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, n: string) => strictEnc(values.get(n)!));
    const J = (s: string) => lit("java", s);
    const code = `// ${expectedLabel()} ${expanded}\nimport java.net.URI;\nimport java.util.LinkedHashMap;\nimport java.util.Map;\nimport org.springframework.web.util.UriComponentsBuilder;\n\npublic class ${cls} {\n    public static void main(String[] args) {\n        Map<String, Object> variables = new LinkedHashMap<>();\n${vars.map((v) => `        variables.put(${J(v)}, ${J(values.get(v)!)});`).join("\n")}\n\n        URI uri = UriComponentsBuilder.fromUriString(${J(tpl)})\n                .encode()\n                .buildAndExpand(variables)\n                .toUri();\n        System.out.println(uri);\n    }\n}\n`;
    return out(code, `${cls}.java`, { expectedOutput: expanded });
  },
});

// ------------------------------------------------------------------------------------------------- generic generators
const LANG_OPT = (def: GLang) =>
  selD("language", GENERIC_LANGS, def, ["Programming language of the generated program.", "ភាសាសរសេរកម្មវិធីនៃកម្មវិធីដែលបានបង្កើត។"]);
const genStatus = (l: string): string => (COMPILED[l]?.startsWith("NOT") ? `${COMPILED[l]}` : `${COMPILED[l]}`);
const JAVA_CLASS = { validate: "UrlValidator", encode: "UrlEncoding", normalize: "UrlNormalizer", query: "QueryEditor" } as const;
const fileOf = (l: GLang, base: string) => `${base}.${EXT[l as Lang]}`;
const GEN_LIM: [string, string] = [
  "Languages: JavaScript, TypeScript, Python, Java, C#, Go, PHP, Ruby, Kotlin, Swift and Dart (Rust is not offered here because it needs a regex crate). Each program starts with a comment holding the expected output of the sample lines. Check status per language is listed in docs/AGY_PROGRESS_URL.md; the languages without a toolchain on the test machine (C#, Go, PHP, Kotlin) were not compiled.",
  "ភាសា៖ JavaScript, TypeScript, Python, Java, C#, Go, PHP, Ruby, Kotlin, Swift និង Dart (Rust មិនផ្តល់ទីនេះទេ ព្រោះត្រូវការ regex crate)។ កម្មវិធីនីមួយៗចាប់ផ្តើមដោយមតិដែលមានលទ្ធផលរំពឹងទុកនៃបន្ទាត់គំរូ។ ស្ថានភាពពិនិត្យតាមភាសាមានក្នុង docs/AGY_PROGRESS_URL.md៖ ភាសាដែលគ្មាន toolchain លើម៉ាស៊ីនសាកល្បង (C# Go PHP Kotlin) មិនត្រូវបាន compile ទេ។",
];
const itemsIn = (text: string, n = 50): string[] => {
  const xs = lines(text, n);
  for (const x of xs) {
    if (x.length > 2048) invalid("a line is longer than 2048 characters");
    if (/[\u0000-\u001f]/.test(x)) invalid("control characters are not allowed");
  }
  return xs;
};
const genTool = (
  slug: string,
  feature: "validate" | "encode" | "normalize" | "query",
  kh: string,
  ov: [string, string],
  use: [string, string],
  extra: [string, string],
  samples: [Record<string, string>, Record<string, string>],
  related: string[],
  refs: string[],
  extraOpts: ReturnType<typeof opt>[] = [],
): UrlTool =>
  tool({
    kh,
    ov,
    use,
    limit: [`${extra[0]} ${GEN_LIM[0]}`, `${extra[1]} ${GEN_LIM[1]}`],
    input: true,
    options: [
      inputD([
        "The sample lines the program runs on (at most 50, no control characters).",
        "បន្ទាត់គំរូដែលកម្មវិធីដំណើរការ (យ៉ាងច្រើន ៥០ គ្មានតួអក្សរត្រួតពិនិត្យ)។",
      ]),
      LANG_OPT("python"),
      ...extraOpts,
    ],
    samples,
    related,
    refs,
    run: (o, text) => {
      const lang = o.choice("language", GENERIC_LANGS, "python");
      const items = itemsIn(text);
      const name = o.str("setName", "") ?? "";
      const g = { items, setName: name, setValue: o.str("setValue", "") ?? "", removeName: o.str("removeName", "") ?? "" };
      if (feature === "query" && !g.setName && !g.removeName) invalid("give a parameter to set or to remove");
      const code = generic(feature, lang, g);
      void genStatus;
      return out(code, lang === "java" ? `${JAVA_CLASS[feature]}.java` : fileOf(lang, `${feature}_example`), {
        language: lang,
        lines: items.length,
      });
    },
  });

const queryOpts = [
  opt(
    "setName",
    "text",
    ["Parameter to set (replaced if present, added otherwise); empty to skip.", "ប៉ារ៉ាម៉ែត្រត្រូវកំណត់ (ជំនួសបើមាន បន្ថែមបើមិនមាន) ទទេដើម្បីរំលង។"],
    { default: "page" },
  ),
  opt("setValue", "text", ["Value of the parameter to set.", "តម្លៃនៃប៉ារ៉ាម៉ែត្រត្រូវកំណត់។"], { default: "2" }),
  opt("removeName", "text", ["Parameter to remove; empty to skip.", "ប៉ារ៉ាម៉ែត្រត្រូវលុប ទទេដើម្បីរំលង។"], { default: "debug" }),
];

const GENERIC: Record<string, UrlTool> = {
  "url-validation-code-generator": genTool(
    "url-validation-code-generator",
    "validate",
    "កម្មវិធីបង្កើតកូដផ្ទៀងផ្ទាត់ URL",
    [
      "Writes a program in your language that checks http and https URLs with one bounded regular expression, a 2048 character limit, no credentials and a port range check, and prints the verdict of each sample line.",
      "សរសេរកម្មវិធីក្នុងភាសារបស់អ្នក ដែលពិនិត្យ URL http និង https ដោយ regular expression មានដែនកំណត់មួយ ដែនកំណត់ ២០៤៨ តួ គ្មានព័ត៌មានចូលប្រើ និងពិនិត្យជួរ port ហើយបោះពុម្ពលទ្ធផលនៃបន្ទាត់គំរូនីមួយៗ។",
    ],
    [
      "Use it for input validation in forms and APIs before a URL is stored or fetched.",
      "ប្រើសម្រាប់ការផ្ទៀងផ្ទាត់ input ក្នុងទម្រង់ និង API មុនរក្សាទុក ឬទាញ URL។",
    ],
    [
      "The pattern checks shape only: it does not resolve DNS and it does not prevent SSRF, so a server that fetches URLs also needs address checks after resolution.",
      "pattern ពិនិត្យតែរូបរាង៖ វាមិន resolve DNS ហើយមិនទប់ស្កាត់ SSRF ទេ ដូច្នេះម៉ាស៊ីនបម្រើដែលទាញ URL ក៏ត្រូវការការពិនិត្យអាសយដ្ឋានក្រោយ resolve ដែរ។",
    ],
    [
      {
        input:
          "https://example.com/a?b=1\nhttp://localhost:8080/x\nftp://example.com\nhttps://user:pw@example.com/\nhttps://example.com:99999/",
      },
      { input: "HTTPS://EXAMPLE.ORG\nhttps://exa mple.com\nhttps://-bad.com", language: "javascript" },
    ],
    ["url-regex-generator", "url-encoding-code-generator", "url-normalization-code-generator"],
    ["rfc3986", "whatwg-url", "owasp-ssrf"],
  ),
  "url-encoding-code-generator": genTool(
    "url-encoding-code-generator",
    "encode",
    "កម្មវិធីបង្កើតកូដ encode URL",
    [
      "Writes a program that percent-encodes components with the RFC 3986 rule (only A-Z a-z 0-9 - . _ ~ stay) and checks that decoding restores the text, in the standard library of your language.",
      "សរសេរកម្មវិធីដែល percent-encode component តាមច្បាប់ RFC 3986 (មានតែ A-Z a-z 0-9 - . _ ~ ប៉ុណ្ណោះដែលនៅដដែល) ហើយពិនិត្យថាការបកកូដស្តារអត្ថបទឡើងវិញ ក្នុង standard library នៃភាសារបស់អ្នក។",
    ],
    [
      "Use it when you need the same encoding in several services written in different languages.",
      "ប្រើពេលអ្នកត្រូវការ encoding ដូចគ្នាក្នុងសេវាច្រើនដែលសរសេរជាភាសាផ្សេងគ្នា។",
    ],
    [
      "The functions differ in what they leave unescaped (JavaScript encodeURIComponent keeps ! ' ( ) *, Java URLEncoder writes + for a space), so the generated code adds the fix-ups that make them agree with RFC 3986.",
      "អនុគមន៍ខុសគ្នាក្នុងអ្វីដែលទុកមិន escape (encodeURIComponent របស់ JavaScript ទុក ! ' ( ) * URLEncoder របស់ Java សរសេរ + សម្រាប់ចន្លោះ) ដូច្នេះកូដបន្ថែមការកែដើម្បីឲ្យស្របតាម RFC 3986។",
    ],
    [{ input: "hello world\ncafé & crème\nខ្មែរ/ភាសា\na+b=c" }, { input: "50% off!\n(x)*'y'~z\n100%", language: "java" }],
    ["url-encoder-decoder", "url-normalization-code-generator", "url-query-parameter-code-generator"],
    ["rfc3986", "mdn-encodeuricomponent"],
  ),
  "url-normalization-code-generator": genTool(
    "url-normalization-code-generator",
    "normalize",
    "កម្មវិធីបង្កើតកូដ normalize URL",
    [
      "Writes a program that normalizes URLs by lower-casing the scheme and host, dropping the default port (80 for http, 443 for https), adding the root path and keeping the query, and prints the result for each sample line.",
      "សរសេរកម្មវិធីដែល normalize URL ដោយបំប្លែង scheme និង host ជាអក្សរតូច លុប port លំនាំដើម (80 សម្រាប់ http, 443 សម្រាប់ https) បន្ថែម path root និងរក្សា query ហើយបោះពុម្ពលទ្ធផលសម្រាប់បន្ទាត់គំរូនីមួយៗ។",
    ],
    [
      "Use it for duplicate detection, cache keys and canonical link comparison.",
      "ប្រើសម្រាប់ការរកឃើញស្ទួន cache key និងការប្រៀបធៀបតំណ canonical។",
    ],
    [
      "Only these safe rules are applied (RFC 3986 section 6.2.2 and 6.2.3): dot segments, percent-encoding case and query order are not changed, and a URL with user information is reported as invalid. The fragment is kept out of the result.",
      "ប្រើតែច្បាប់សុវត្ថិភាពទាំងនេះ (RFC 3986 ផ្នែក 6.2.2 និង 6.2.3)៖ dot segment ករណីអក្សរ percent-encoding និងលំដាប់ query មិនត្រូវបានផ្លាស់ប្តូរទេ ហើយ URL ដែលមាន user information ត្រូវរាយការណ៍ថាមិនត្រឹមត្រូវ។ fragment ត្រូវបានដកចេញពីលទ្ធផល។",
    ],
    [
      { input: "HTTP://Example.COM:80\nhttps://Example.com:443/Path?Q=1#frag\nhttps://example.com:8443/a" },
      { input: "HTTPS://USER@Example.com/\nhttp://[::1]:80/x", language: "go" },
    ],
    ["url-validation-code-generator", "url-encoding-code-generator", "url-normalization-reference"],
    ["rfc3986", "whatwg-url"],
  ),
  "url-query-parameter-code-generator": genTool(
    "url-query-parameter-code-generator",
    "query",
    "កម្មវិធីបង្កើតកូដកែ query parameter",
    [
      "Writes a program that sets (replaces or adds) and removes a query parameter on each sample URL, keeping the other parameters, their order and the fragment, and prints the edited URLs.",
      "សរសេរកម្មវិធីដែលកំណត់ (ជំនួស ឬបន្ថែម) និងលុប query parameter លើ URL គំរូនីមួយៗ ដោយរក្សាប៉ារ៉ាម៉ែត្រផ្សេង លំដាប់របស់វា និង fragment ហើយបោះពុម្ព URL ដែលបានកែ។",
    ],
    [
      "Use it for tracking-parameter clean-up, pagination links and feature flags in URLs.",
      "ប្រើសម្រាប់ការសម្អាតប៉ារ៉ាម៉ែត្រតាមដាន តំណបំបែកទំព័រ និង feature flag ក្នុង URL។",
    ],
    [
      "The program edits the raw text, so values already in the URL stay as they are, and the new name and value are percent-encoded. Repeated parameters named like the set parameter are collapsed into one.",
      "កម្មវិធីកែអត្ថបទដើម ដូច្នេះតម្លៃដែលមានក្នុង URL នៅដដែល ហើយឈ្មោះ និងតម្លៃថ្មីត្រូវបាន percent-encode។ ប៉ារ៉ាម៉ែត្រស្ទួនដែលមានឈ្មោះដូចប៉ារ៉ាម៉ែត្រត្រូវកំណត់ត្រូវបានបញ្ចូលគ្នាជាមួយ។",
    ],
    [
      { input: "https://example.com/list?page=1&debug=1&sort=asc\nhttps://example.com/list#top" },
      {
        input: "https://example.com/?a=1&a=2&b=3#x\nhttps://example.com/p?debug",
        setName: "q",
        setValue: "hello world",
        removeName: "debug",
        language: "ruby",
      },
    ],
    ["javascript-urlsearchparams-code-generator", "url-encoding-code-generator", "url-normalization-code-generator"],
    ["rfc3986", "whatwg-url"],
    queryOpts,
  ),
};

const redirectGen = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Redirect",
  ov: [
    "Writes the redirect configuration of nginx, Apache, Caddy, Express, Spring, Netlify, Vercel or IIS from a list of from -> to rules, with the right status code and exact or prefix matching.",
    "សរសេរការកំណត់ redirect របស់ nginx Apache Caddy Express Spring Netlify Vercel ឬ IIS ពីបញ្ជីច្បាប់ from -> to ជាមួយកូដស្ថានភាព និងការផ្គូផ្គង exact ឬ prefix ត្រឹមត្រូវ។",
  ],
  use: [
    "Use it for site migrations, HTTP to HTTPS and www changes and retired pages, in the syntax of the server you run.",
    "ប្រើសម្រាប់ការផ្លាស់ប្តូរគេហទំព័រ HTTP ទៅ HTTPS ការប្តូរ www និងទំព័រដែលឈប់ប្រើ តាមវាក្យសម្ព័ន្ធនៃម៉ាស៊ីនបម្រើដែលអ្នកដំណើរការ។",
  ],
  limit: [
    "Targets must be a path or an absolute http(s) URL, never a value taken from the request, to avoid an open redirect. The snippets are generated text: only the Express output is syntax checked here (node --check) and the Vercel output is parsed as JSON; the nginx, Apache, Caddy, Spring, Netlify and IIS output was not loaded into those servers.",
    "គោលដៅត្រូវជា path ឬ URL http(s) ពេញលេញ មិនមែនតម្លៃពីសំណើទេ ដើម្បីចៀសវាង open redirect។ snippet ជាអត្ថបទដែលបានបង្កើត៖ មានតែលទ្ធផល Express ដែលត្រូវបានពិនិត្យ syntax ទីនេះ (node --check) ហើយលទ្ធផល Vercel ត្រូវបានវិភាគជា JSON លទ្ធផល nginx Apache Caddy Spring Netlify និង IIS មិនបានផ្ទុកចូលម៉ាស៊ីនបម្រើទាំងនោះទេ។",
  ],
  input: true,
  options: [
    inputD([
      "Rules, one per line: from -> to [status]. A from ending in /* is a prefix rule.",
      "ច្បាប់ មួយបន្ទាត់ក្នុងមួយ៖ from -> to [status]។ from ដែលបញ្ចប់ដោយ /* ជាច្បាប់ prefix។",
    ]),
    selD("target", REDIRECT_TARGETS, "nginx", ["Server or platform.", "ម៉ាស៊ីនបម្រើ ឬ platform។"]),
    selD("status", ["301", "302", "303", "307", "308"], "301", [
      "Default status code for rules without one.",
      "កូដស្ថានភាពលំនាំដើមសម្រាប់ច្បាប់គ្មានកូដ។",
    ]),
  ],
  samples: [
    { input: "/old-page -> /new-page\n/blog/* -> https://blog.example.com/ 302", target: "nginx" },
    { input: "/a -> /b\n/docs/* -> /documentation/", target: "express", status: "308" },
  ],
  related: ["nginx-location-pattern-generator", "apache-rewrite-pattern-generator", "url-redirect-checker"],
  refs: ["mdn-redirections", "owasp-redirects", "rfc9110"],
  run: (o, text) => {
    const rules = redirectConfig(
      o.choice("target", REDIRECT_TARGETS, "nginx"),
      lines(text, 500),
      Number(o.choice("status", ["301", "302", "303", "307", "308"], "301")),
    );
    return out(rules.text, rules.file, { target: rules.target, rules: rules.count });
  },
});

const parsers: Record<string, UrlTool> = {
  "java-url-parser-code-generator": parserTool(
    "java-url-parser-code-generator",
    "កម្មវិធីបង្កើតកូដ Java URL Parser",
    "java",
    [
      "Writes a runnable Java class that parses the example URL with java.net.URI and prints the scheme, host, port, raw path, raw query and raw fragment.",
      "សរសេរ class Java ដែលអាចដំណើរការ ដែលវិភាគ URL ឧទាហរណ៍ដោយ java.net.URI ហើយបោះពុម្ព scheme host port path query និង fragment ដើម។",
    ],
    [
      "Use it to see what java.net.URI returns for a URL, for example a host that is null for a URL with an underscore.",
      "ប្រើដើម្បីមើលអ្វីដែល java.net.URI ត្រឡប់សម្រាប់ URL ឧទាហរណ៍ host ដែលជា null សម្រាប់ URL ដែលមាន underscore។",
    ],
    [
      "java.net.URI follows RFC 2396/3986 and is stricter than browsers: it rejects spaces and some Unicode, and getHost can be null for registry-based names.",
      "java.net.URI តាម RFC 2396/3986 ហើយតឹងរ៉ឹងជាង browser៖ វាបដិសេធចន្លោះ និង Unicode ខ្លះ ហើយ getHost អាចជា null សម្រាប់ឈ្មោះបែប registry។",
    ],
    ["java-uri-builder-code-generator", "nodejs-url-parser-code-generator", "python-url-parser-code-generator"],
    ["rfc3986"],
  ),
  "nodejs-url-parser-code-generator": parserTool(
    "nodejs-url-parser-code-generator",
    "កម្មវិធីបង្កើតកូដ Node.js URL Parser",
    "javascript",
    [
      "Writes a Node.js script that parses the example URL with the WHATWG URL class and prints its components and every query parameter.",
      "សរសេរ script Node.js ដែលវិភាគ URL ឧទាហរណ៍ដោយ class URL របស់ WHATWG ហើយបោះពុម្ព component និងប៉ារ៉ាម៉ែត្រ query នីមួយៗ។",
    ],
    ["Use it to replace the legacy url.parse() with the supported URL API.", "ប្រើដើម្បីជំនួស url.parse() ចាស់ដោយ URL API ដែលគាំទ្រ។"],
    [
      "The URL class throws on a relative reference and normalizes the host and the path, so the printed values can differ from the text you typed.",
      "class URL បោះកំហុសសម្រាប់ relative reference ហើយធ្វើឲ្យ host និង path ជាស្តង់ដារ ដូច្នេះតម្លៃដែលបោះពុម្ពអាចខុសពីអត្ថបទដែលអ្នកវាយ។",
    ],
    ["javascript-url-api-code-generator", "java-url-parser-code-generator", "python-url-parser-code-generator"],
    ["whatwg-url", "mdn-url"],
  ),
  "python-url-parser-code-generator": parserTool(
    "python-url-parser-code-generator",
    "កម្មវិធីបង្កើតកូដ Python URL Parser",
    "python",
    [
      "Writes a Python 3 script that parses the example URL with urllib.parse.urlsplit and parse_qsl and prints the components and parameters.",
      "សរសេរ script Python 3 ដែលវិភាគ URL ឧទាហរណ៍ដោយ urllib.parse.urlsplit និង parse_qsl ហើយបោះពុម្ព component និងប៉ារ៉ាម៉ែត្រ។",
    ],
    [
      "Use it for scrapers, log analysis and API clients that need the parts of a URL without extra packages.",
      "ប្រើសម្រាប់ scraper ការវិភាគ log និង API client ដែលត្រូវការផ្នែកនៃ URL ដោយមិនមាន package បន្ថែម។",
    ],
    [
      "urlsplit is lenient: it does not validate the host and treats unknown schemes as opaque; hostname is lower-cased and port is None when absent (printed as -1).",
      "urlsplit អត់ឱន៖ វាមិនផ្ទៀងផ្ទាត់ host ទេ ហើយចាត់ទុក scheme មិនស្គាល់ជា opaque, hostname ជាអក្សរតូច ហើយ port ជា None ពេលមិនមាន (បោះពុម្ពជា -1)។",
    ],
    ["python-url-builder-code-generator", "nodejs-url-parser-code-generator", "java-url-parser-code-generator"],
    ["rfc3986"],
  ),
};

export const codeTools: Record<string, UrlTool> = {
  ...Object.fromEntries(B_TOOLS.map((b) => [b.slug, builderTool(b)])),
  ...parsers,
  "spring-uricomponentsbuilder-generator": springTemplate,
  ...GENERIC,
  "url-redirect-configuration-generator": redirectGen,
};
