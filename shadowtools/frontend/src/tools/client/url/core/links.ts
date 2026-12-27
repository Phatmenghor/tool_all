/* Official references by key (tools list the keys in `refs`). Only URLs of long-lived primary sources. Append-only: add a key here before a tool uses it. */
import type { Pair } from "./spec";

const rfc = (n: number, en: string, kh: string): { label: Pair; url: string } => ({
  label: [`RFC ${n}: ${en}`, `RFC ${n}: ${kh}`],
  url: `https://www.rfc-editor.org/rfc/rfc${n}`,
});

export const LINKS: Record<string, { label: Pair; url: string }> = {
  rfc3986: rfc(3986, "Uniform Resource Identifier (URI): Generic Syntax", "វាក្យសម្ព័ន្ធទូទៅនៃ URI"),
  rfc3987: rfc(3987, "Internationalized Resource Identifiers (IRIs)", "Internationalized Resource Identifiers (IRI)"),
  rfc1738: rfc(1738, "Uniform Resource Locators (obsolete)", "Uniform Resource Locators (ហួសសម័យ)"),
  rfc6570: rfc(6570, "URI Template", "ទម្រង់គំរូ URI"),
  rfc9309: rfc(9309, "Robots Exclusion Protocol", "ពិធីការ Robots Exclusion"),
  rfc9110: rfc(9110, "HTTP Semantics", "និយមន័យ HTTP"),
  rfc9111: rfc(9111, "HTTP Caching", "ឃ្លាំងសម្ងាត់ HTTP"),
  rfc6454: rfc(6454, "The Web Origin Concept", "គំនិត Web Origin"),
  rfc6455: rfc(6455, "The WebSocket Protocol", "ពិធីការ WebSocket"),
  rfc6068: rfc(6068, "The mailto URI Scheme", "គ្រោង URI mailto"),
  rfc3966: rfc(3966, "The tel URI for Telephone Numbers", "tel URI សម្រាប់លេខទូរស័ព្ទ"),
  rfc5724: rfc(5724, "URI Scheme for Global System for Mobile Communications (GSM) Short Message Service (SMS)", "គ្រោង URI សម្រាប់ SMS"),
  rfc8089: rfc(8089, "The file URI Scheme", "គ្រោង URI file"),
  rfc2397: rfc(2397, "The data URL scheme", "គ្រោង data URL"),
  rfc3492: rfc(3492, "Punycode", "Punycode"),
  rfc5890: rfc(5890, "Internationalized Domain Names for Applications (IDNA): Definitions", "ឈ្មោះដែនអន្តរជាតិសម្រាប់កម្មវិធី (IDNA)"),
  rfc1918: rfc(1918, "Address Allocation for Private Internets", "ការបែងចែកអាសយដ្ឋានសម្រាប់បណ្តាញឯកជន"),
  rfc6890: rfc(6890, "Special-Purpose IP Address Registries", "ចុះបញ្ជីអាសយដ្ឋាន IP គោលបំណងពិសេស"),
  rfc7480: rfc(7480, "HTTP Usage in the Registration Data Access Protocol (RDAP)", "ការប្រើ HTTP ក្នុង RDAP"),
  rfc8288: rfc(8288, "Web Linking", "ការភ្ជាប់តំណវ៉ិប"),
  "whatwg-url": { label: ["WHATWG URL Standard", "ស្តង់ដារ URL របស់ WHATWG"], url: "https://url.spec.whatwg.org/" },
  "mdn-url": { label: ["MDN: URL API", "MDN: URL API"], url: "https://developer.mozilla.org/en-US/docs/Web/API/URL" },
  "mdn-urlsearchparams": {
    label: ["MDN: URLSearchParams", "MDN: URLSearchParams"],
    url: "https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams",
  },
  "mdn-encodeuricomponent": {
    label: ["MDN: encodeURIComponent()", "MDN: encodeURIComponent()"],
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/encodeURIComponent",
  },
  "mdn-redirections": {
    label: ["MDN: Redirections in HTTP", "MDN: ការប្តូរទិសដៅក្នុង HTTP"],
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Redirections",
  },
  "mdn-http-status": {
    label: ["MDN: HTTP response status codes", "MDN: កូដស្ថានភាព HTTP"],
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status",
  },
  "mdn-cors": {
    label: ["MDN: Cross-Origin Resource Sharing", "MDN: Cross-Origin Resource Sharing"],
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS",
  },
  "google-url-structure": {
    label: ["Google Search Central: URL structure", "Google Search Central: រចនាសម្ព័ន្ធ URL"],
    url: "https://developers.google.com/search/docs/crawling-indexing/url-structure",
  },
  "google-canonical": {
    label: ["Google Search Central: Canonical URLs", "Google Search Central: URL ស្តង់ដារ"],
    url: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
  },
  "google-sitemaps": {
    label: ["Google Search Central: Sitemaps", "Google Search Central: Sitemap"],
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview",
  },
  "google-hreflang": {
    label: ["Google Search Central: Localized versions (hreflang)", "Google Search Central: កំណែក្នុងតំបន់ (hreflang)"],
    url: "https://developers.google.com/search/docs/specialty/international/localized-versions",
  },
  sitemaps: { label: ["sitemaps.org protocol", "ពិធីការ sitemaps.org"], url: "https://www.sitemaps.org/protocol.html" },
  "owasp-ssrf": {
    label: ["OWASP: SSRF Prevention Cheat Sheet", "OWASP: ការទប់ស្កាត់ SSRF"],
    url: "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html",
  },
  "owasp-redirects": {
    label: ["OWASP: Unvalidated Redirects and Forwards", "OWASP: ការប្តូរទិសដៅដែលមិនបានផ្ទៀងផ្ទាត់"],
    url: "https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html",
  },
  "unicode-uts39": {
    label: ["Unicode UTS #39: Security Mechanisms", "Unicode UTS #39: យន្តការសុវត្ថិភាព"],
    url: "https://www.unicode.org/reports/tr39/",
  },
  "unicode-uts46": {
    label: ["Unicode UTS #46: IDNA Compatibility Processing", "Unicode UTS #46: IDNA Compatibility Processing"],
    url: "https://www.unicode.org/reports/tr46/",
  },
  "aws-sigv4": {
    label: ["AWS: Signature Version 4 signing", "AWS: ការចុះហត្ថលេខា Signature Version 4"],
    url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-create-signed-request.html",
  },
  "aws-presigned": {
    label: ["AWS S3: Presigned URLs", "AWS S3: URL ដែលបានចុះហត្ថលេខាជាមុន"],
    url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html",
  },
  "public-suffix": { label: ["Public Suffix List", "បញ្ជី Public Suffix"], url: "https://publicsuffix.org/" },
  "ga-utm": {
    label: ["Google Analytics: Campaign URL parameters", "Google Analytics: ប៉ារ៉ាម៉ែត្រ URL យុទ្ធនាការ"],
    url: "https://support.google.com/analytics/answer/1033863",
  },
  "iana-uri-schemes": {
    label: ["IANA: URI Schemes registry", "IANA: ចុះបញ្ជីគ្រោង URI"],
    url: "https://www.iana.org/assignments/uri-schemes/uri-schemes.xhtml",
  },
  "iana-http-status": {
    label: ["IANA: HTTP Status Code Registry", "IANA: ចុះបញ្ជីកូដស្ថានភាព HTTP"],
    url: "https://www.iana.org/assignments/http-status-codes/http-status-codes.xhtml",
  },
  "iana-tld": { label: ["IANA: Root Zone Database", "IANA: មូលដ្ឋានទិន្នន័យ Root Zone"], url: "https://www.iana.org/domains/root/db" },
  "apple-universal-links": {
    label: ["Apple: Universal Links", "Apple: Universal Links"],
    url: "https://developer.apple.com/ios/universal-links/",
  },
  "android-app-links": {
    label: ["Android: App Links", "Android: App Links"],
    url: "https://developer.android.com/training/app-links",
  },
  rfc5545: rfc(5545, "Internet Calendaring and Scheduling Core Object Specification (iCalendar)", "ការបញ្ជាក់ iCalendar"),
  rfc7578: rfc(7578, "Returning Values from Forms: multipart/form-data", "multipart/form-data"),
  rfc8141: rfc(8141, "Uniform Resource Names (URNs)", "Uniform Resource Names (URN)"),
  rfc4291: rfc(4291, "IP Version 6 Addressing Architecture", "ស្ថាបត្យកម្មអាសយដ្ឋាន IPv6"),
  rfc1123: rfc(1123, "Requirements for Internet Hosts: Application and Support", "តម្រូវការសម្រាប់ម៉ាស៊ីនអ៊ីនធឺណិត"),
  "google-maps-urls": {
    label: ["Google Maps URLs", "Google Maps URLs"],
    url: "https://developers.google.com/maps/documentation/urls/get-started",
  },
  "whatsapp-chat-link": {
    label: ["WhatsApp: Click to Chat", "WhatsApp: Click to Chat"],
    url: "https://faq.whatsapp.com/5913398998672934",
  },
  "telegram-links": { label: ["Telegram: Deep links", "Telegram: Deep links"], url: "https://core.telegram.org/api/links" },
  "mdn-cache": { label: ["MDN: HTTP caching", "MDN: ឃ្លាំងសម្ងាត់ HTTP"], url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching" },
  "mdn-mixed-content": {
    label: ["MDN: Mixed content", "MDN: មាតិកាចម្រុះ (mixed content)"],
    url: "https://developer.mozilla.org/en-US/docs/Web/Security/Mixed_content",
  },
  "mdn-url-pattern": {
    label: ["MDN: URL Pattern API", "MDN: URL Pattern API"],
    url: "https://developer.mozilla.org/en-US/docs/Web/API/URL_Pattern_API",
  },
  urlpattern: { label: ["WHATWG URLPattern Standard", "ស្តង់ដារ URLPattern របស់ WHATWG"], url: "https://urlpattern.spec.whatwg.org/" },
  rfc2606: rfc(2606, "Reserved Top Level DNS Names", "ឈ្មោះ DNS កម្រិតកំពូលដែលបានបម្រុងទុក"),
  rfc6761: rfc(6761, "Special-Use Domain Names", "ឈ្មោះដែនប្រើពិសេស"),
  rfc9562: rfc(9562, "Universally Unique IDentifiers (UUIDs)", "Universally Unique IDentifiers (UUID)"),
  rfc4180: rfc(4180, "Common Format and MIME Type for CSV Files", "ទម្រង់ទូទៅ និង MIME type សម្រាប់ឯកសារ CSV"),
  commonmark: { label: ["CommonMark specification", "លក្ខណៈបច្ចេកទេស CommonMark"], url: "https://spec.commonmark.org/" },
  "icann-rdap": {
    label: ["ICANN: Registration Data Access Protocol (RDAP)", "ICANN: Registration Data Access Protocol (RDAP)"],
    url: "https://www.icann.org/rdap",
  },
  "express-routing": { label: ["Express: Routing", "Express: ការបញ្ជូនផ្លូវ"], url: "https://expressjs.com/en/guide/routing.html" },
  "spring-mvc-mapping": {
    label: ["Spring Framework: Request Mapping", "Spring Framework: Request Mapping"],
    url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html",
  },
  "nextjs-routing": {
    label: ["Next.js: Defining Routes", "Next.js: ការកំណត់ផ្លូវ"],
    url: "https://nextjs.org/docs/app/building-your-application/routing/defining-routes",
  },
};
