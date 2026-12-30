/* URL Tools: network tools. Every check is a real request made by the Learning Mode server through the public scanner API (http, tls, dns, rdap). */
import { opt } from "../core/c-kit";
import {
  canonicalOf,
  chainOf,
  hdr,
  hdrAll,
  hopsOf,
  isRedirect,
  meaning,
  mixedContent,
  sameUrl,
  SECURITY_HEADERS,
  timing,
} from "../core/c-net-analyze";
import { netTool } from "../core/c-net-tool";
import type { UrlTool } from "../core/spec";
import { bulkNetworkTools } from "./network-bulk";
import { dnsRdapTools } from "./network-dns";

const EX = "https://example.com/";
const cut = (s: string | null, n = 300) => (s && s.length > n ? `${s.slice(0, n)}...` : s);

const wwwSwap = (u: URL, toWww: boolean): string => {
  const x = new URL(u.href);
  const h = x.hostname;
  if (toWww && !h.startsWith("www.")) x.hostname = `www.${h}`;
  if (!toWww && h.startsWith("www.")) x.hostname = h.slice(4);
  return x.href;
};

const REDIR_REL = ["url-redirect-reference", "url-redirect-chain-analyzer", "http-status-code-checker"];

const httpTools: Record<string, UrlTool> = {
  "url-reachability-checker": netTool({
    kh: "កម្មវិធីពិនិត្យការចូលដល់ URL",
    ov: [
      "Checks whether the server answers at all: the DNS name resolves, a connection opens and an HTTP response comes back, and shows where it failed if not.",
      "ពិនិត្យថាតើម៉ាស៊ីនបម្រើឆ្លើយដែរឬទេ៖ ឈ្មោះ DNS resolve ការតភ្ជាប់បើក និងមានការឆ្លើយ HTTP ត្រឡប់មក ហើយបង្ហាញកន្លែងដែលបរាជ័យបើមិនបាន។",
    ],
    use: [
      "Use it when a site seems down to tell DNS, connection, TLS and timeout problems apart.",
      "ប្រើពេលគេហទំព័រមើលទៅដូចជាធ្លាក់ ដើម្បីញែកបញ្ហា DNS ការតភ្ជាប់ TLS និង timeout។",
    ],
    limit: [
      "Reachable means a response arrived, whatever the status code (a 404 is reachable). From one server and one moment only.",
      "ចូលដល់បានមានន័យថាមានការឆ្លើយមកដល់ ទោះកូដស្ថានភាពអ្វីក៏ដោយ (404 ចូលដល់បាន)។ ពីម៉ាស៊ីនបម្រើមួយ និងពេលមួយប៉ុណ្ណោះ។",
    ],
    method: "HEAD",
    samples: [{ input: EX }, { input: "https://example.org/", browserProbe: true }],
    related: ["url-availability-checker", "http-status-code-checker", "url-response-time-checker"],
    refs: ["rfc9110", "mdn-http-status"],
    analyze: (r) => ({
      reachable:
        r.outcome !== "DNS_FAILED" &&
        r.outcome !== "CONNECT_FAILED" &&
        r.outcome !== "TLS_FAILED" &&
        r.outcome !== "TIMEOUT" &&
        r.status !== null,
      failedAt: r.status !== null ? null : r.outcome,
      address: r.remoteAddress,
      tlsProtocol: r.tlsProtocol,
      ...timing(r),
    }),
  }),
  "url-availability-checker": netTool({
    kh: "កម្មវិធីពិនិត្យភាពអាចប្រើបាននៃ URL",
    ov: [
      "Says whether a page is available: a success (2xx) or a redirect (3xx) that ends in a success counts as available, an error status or no response does not.",
      "ប្រាប់ថាតើទំព័រអាចប្រើបានឬទេ៖ ភាពជោគជ័យ (2xx) ឬ redirect (3xx) ដែលបញ្ចប់ដោយជោគជ័យរាប់ជាអាចប្រើបាន ស្ថានភាពកំហុស ឬគ្មានការឆ្លើយមិនរាប់ទេ។",
    ],
    use: ["Use it for uptime spot checks and after a deployment.", "ប្រើសម្រាប់ការពិនិត្យ uptime រហ័ស និងបន្ទាប់ពី deploy។"],
    limit: [
      "One check is not monitoring. A 200 page can still show an error message inside, which the status code cannot reveal.",
      "ការពិនិត្យម្តងមិនមែនជាការត្រួតពិនិត្យទេ។ ទំព័រ 200 អាចនៅតែបង្ហាញសារកំហុសខាងក្នុង ដែលកូដស្ថានភាពមិនអាចបង្ហាញ។",
    ],
    samples: [{ input: EX }, { input: "example.org", method: "HEAD" }],
    methodChoice: true,
    related: ["url-reachability-checker", "http-status-code-checker", "bulk-url-availability-checker"],
    refs: ["rfc9110", "mdn-http-status"],
    analyze: (r) => {
      const available = r.outcome === "OK" && r.status !== null && r.status >= 200 && r.status < 300;
      return {
        available,
        verdict: r.status === null ? `no response (${r.outcome})` : available ? "available" : `not available: ${meaning(r.status)}`,
        finalUrl: r.finalUrl,
        redirects: r.redirectCount,
        totalMs: r.totalMs,
      };
    },
  }),
  "http-status-code-checker": netTool({
    kh: "កម្មវិធីពិនិត្យកូដស្ថានភាព HTTP",
    ov: [
      "Requests the URL and shows the status code of the first response and of the final one, with the meaning and the class.",
      "ស្នើ URL ហើយបង្ហាញកូដស្ថានភាពនៃការឆ្លើយដំបូង និងចុងក្រោយ ជាមួយអត្ថន័យ និងថ្នាក់។",
    ],
    use: [
      "Use it to see what a crawler or API client sees: 200, 301, 404, 410, 500 and so on.",
      "ប្រើដើម្បីមើលអ្វីដែល crawler ឬ API client ឃើញ៖ 200 301 404 410 500 ជាដើម។",
    ],
    limit: [
      "The code depends on the method, the user agent and the location of the requester. Soft 404 pages (status 200 with a not found text) cannot be told from the status alone.",
      "កូដអាស្រ័យលើ method user agent និងទីតាំងរបស់អ្នកស្នើ។ ទំព័រ soft 404 (ស្ថានភាព 200 ជាមួយអត្ថបទរកមិនឃើញ) មិនអាចដឹងពីស្ថានភាពតែឯង។",
    ],
    samples: [{ input: EX }, { input: "https://example.com/missing-page", method: "HEAD" }],
    methodChoice: true,
    follow: true,
    related: ["http-status-codes-reference", "url-redirect-checker", "bulk-url-status-code-checker"],
    refs: ["rfc9110", "iana-http-status", "mdn-http-status"],
    analyze: (r) => ({
      firstStatus: r.hops[0]?.status ?? r.status,
      finalStatus: r.status,
      meaning: meaning(r.status),
      statusText: r.statusText,
      finalUrl: r.finalUrl,
      redirects: r.redirectCount,
      hops: hopsOf(r).map((h) => `${h.status ?? "-"} ${h.url}`),
    }),
  }),
  "http-response-header-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ HTTP Response Header",
    ov: [
      "Lists every response header of the final response, can filter by name, and marks which of the six common security headers are present.",
      "រាយ response header ទាំងអស់នៃការឆ្លើយចុងក្រោយ អាចចម្រោះតាមឈ្មោះ ហើយសម្គាល់ថា header សុវត្ថិភាពទូទៅទាំងប្រាំមួយមួយណាមាន។",
    ],
    use: [
      "Use it to read Cache-Control, Server, Set-Cookie, security headers and CDN headers of a live URL.",
      "ប្រើដើម្បីអាន Cache-Control Server Set-Cookie header សុវត្ថិភាព និង header របស់ CDN នៃ URL ផ្ទាល់។",
    ],
    limit: [
      "Only the headers of the final response are shown; headers of the redirect steps are not returned by the scanner. Set-Cookie values are hidden.",
      "បង្ហាញតែ header នៃការឆ្លើយចុងក្រោយ៖ header នៃជំហាន redirect មិនត្រូវបានត្រឡប់ដោយ scanner ទេ។ តម្លៃ Set-Cookie ត្រូវបានលាក់។",
    ],
    samples: [{ input: EX }, { input: "example.org", filter: "cache" }],
    methodChoice: true,
    options: [
      opt("filter", "text", ["Show only headers whose name contains this text.", "បង្ហាញតែ header ដែលឈ្មោះមានអត្ថបទនេះ។"], { default: "" }),
    ],
    related: ["nginx-cache-header-checker", "url-cors-header-checker", "url-content-type-checker"],
    refs: ["rfc9110", "rfc9111", "mdn-cors"],
    analyze: (r, _u, o) => {
      const f = (o.str("filter", "") ?? "").toLowerCase();
      const all = r.headers
        .filter((h) => !f || h.name.toLowerCase().includes(f))
        .map((h) => `${h.name}: ${h.name.toLowerCase() === "set-cookie" ? "(value hidden)" : cut(h.value, 400)}`);
      return {
        headerCount: r.headers.length,
        shown: all.length,
        headers: all,
        securityHeaders: Object.fromEntries(SECURITY_HEADERS.map((n) => [n, hdr(r, n) !== null])),
      };
    },
  }),
  "url-redirect-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ URL Redirect",
    ov: [
      "Follows the redirects of a URL and lists every step with its status code and Location, ending at the final URL.",
      "ដើរតាម redirect នៃ URL ហើយរាយគ្រប់ជំហានជាមួយកូដស្ថានភាព និង Location រហូតដល់ URL ចុងក្រោយ។",
    ],
    use: ["Use it to check a migration, a short link or an http to https rule.", "ប្រើដើម្បីពិនិត្យការផ្លាស់ប្តូរ តំណខ្លី ឬច្បាប់ http ទៅ https។"],
    limit: [
      "Stops after 5 redirects. Redirects done by JavaScript or a meta refresh tag are not followed.",
      "ឈប់បន្ទាប់ពី redirect ៥។ redirect ដែលធ្វើដោយ JavaScript ឬ tag meta refresh មិនត្រូវបានដើរតាមទេ។",
    ],
    samples: [{ input: "http://example.com" }, { input: "https://www.example.com/", method: "HEAD" }],
    methodChoice: true,
    related: REDIR_REL,
    refs: ["rfc9110", "mdn-redirections", "owasp-redirects"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return { redirects: c.redirects, finalUrl: c.finalUrl, finalStatus: c.finalStatus, chain: c.hops, issues: c.issues };
    },
  }),
  "url-redirect-chain-analyzer": netTool({
    kh: "កម្មវិធីវិភាគខ្សែសង្វាក់ URL Redirect",
    ov: [
      "Analyzes the whole redirect chain: length, https to http downgrades, hops to another host, permanent versus temporary codes and the time of each hop.",
      "វិភាគខ្សែសង្វាក់ redirect ទាំងមូល៖ ប្រវែង ការ downgrade ពី https ទៅ http hop ទៅ host ផ្សេង កូដអចិន្ត្រៃយ៍ ធៀបនឹងបណ្តោះអាសន្ន និងពេលវេលានៃ hop នីមួយៗ។",
    ],
    use: ["Use it to shorten chains and find the hop that is slow or insecure.", "ប្រើដើម្បីកាត់ខ្សែសង្វាក់ឲ្យខ្លី និងរក hop ដែលយឺត ឬមិនសុវត្ថិភាព។"],
    limit: [
      "The rules are guidelines (one redirect is fine, three or more is a smell), not a verdict. Maximum 5 hops are followed.",
      "ច្បាប់ជាគោលការណ៍ណែនាំ (redirect មួយមិនអីទេ បីឬច្រើនគួរឲ្យសង្ស័យ) មិនមែនការកាត់ទោសទេ។ ដើរតាមយ៉ាងច្រើន ៥ hop។",
    ],
    samples: [{ input: "http://example.com" }, { input: "http://www.example.org/a" }],
    related: ["url-redirect-checker", "url-redirect-loop-detector", "url-redirect-reference"],
    refs: ["rfc9110", "mdn-redirections", "owasp-redirects"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        redirects: c.redirects,
        finalUrl: c.finalUrl,
        finalStatus: c.finalStatus,
        permanentOnly: c.permanentOnly,
        temporaryOnly: c.temporaryOnly,
        httpsDowngrades: c.downgrades,
        hostChanges: c.crossHost,
        totalMs: r.totalMs,
        chain: c.hops,
        issues: c.issues,
      };
    },
  }),
  "url-redirect-loop-detector": netTool({
    kh: "កម្មវិធីរក URL Redirect Loop",
    ov: [
      "Detects a redirect loop: a URL that comes back to a URL already visited, or a chain longer than 5.",
      "រក redirect loop៖ URL ដែលត្រឡប់ទៅ URL ដែលបានទស្សនារួច ឬខ្សែសង្វាក់វែងជាង ៥។",
    ],
    use: [
      "Use it for ERR_TOO_MANY_REDIRECTS errors, often caused by www or https rules that fight each other.",
      "ប្រើសម្រាប់កំហុស ERR_TOO_MANY_REDIRECTS ដែលភាគច្រើនបណ្តាលមកពីច្បាប់ www ឬ https ដែលប្រជែងគ្នា។",
    ],
    limit: [
      "A loop that depends on cookies or on a login is not seen, because the request carries no cookies.",
      "loop ដែលអាស្រ័យលើ cookie ឬ login មិនត្រូវបានមើលឃើញទេ ព្រោះសំណើមិនមាន cookie។",
    ],
    samples: [{ input: "http://example.com" }, { input: "https://example.org/" }],
    related: ["url-redirect-chain-analyzer", "url-redirect-checker", "url-redirect-reference"],
    refs: ["rfc9110", "mdn-redirections"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        loopDetected: c.loop,
        verdict: c.loop ? "redirect loop or too many redirects" : "no loop in the first 5 redirects",
        chain: c.hops,
        issues: c.issues,
      };
    },
  }),
  "url-final-destination-checker": netTool({
    kh: "កម្មវិធីពិនិត្យគោលដៅចុងក្រោយនៃ URL",
    ov: [
      "Shows where a URL finally ends up after all redirects, with its status code, content type and server address.",
      "បង្ហាញកន្លែងដែល URL ទៅដល់ចុងក្រោយបន្ទាប់ពី redirect ទាំងអស់ ជាមួយកូដស្ថានភាព content type និងអាសយដ្ឋានម៉ាស៊ីនបម្រើ។",
    ],
    use: ["Use it before you open a link from a message or paste it into a document.", "ប្រើមុនបើកតំណពីសារ ឬបិទភ្ជាប់ក្នុងឯកសារ។"],
    limit: [
      "This does not say that the destination is safe. Only the first 5 redirects are followed.",
      "នេះមិនប្រាប់ថាគោលដៅសុវត្ថិភាពទេ។ ដើរតាមតែ redirect ៥ ដំបូងប៉ុណ្ណោះ។",
    ],
    samples: [{ input: "http://example.com" }, { input: "https://example.org/a?b=1" }],
    related: ["short-url-expander", "url-redirect-checker", "short-url-destination-inspector"],
    refs: ["rfc9110", "owasp-redirects"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        start: u,
        finalUrl: c.finalUrl,
        finalStatus: r.status,
        finalHost: c.finalUrl ? new URL(c.finalUrl).hostname : null,
        contentType: r.contentType,
        serverAddress: r.remoteAddress,
        redirects: c.redirects,
        hostChanged: c.finalUrl ? new URL(c.finalUrl).hostname !== new URL(u).hostname : false,
        issues: c.issues,
      };
    },
  }),
  "http-to-https-redirect-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Redirect ពី HTTP ទៅ HTTPS",
    ov: [
      "Requests the http:// version of a site and checks that it redirects at once to the same address over https with a permanent status.",
      "ស្នើកំណែ http:// នៃគេហទំព័រ ហើយពិនិត្យថាវា redirect ភ្លាមទៅអាសយដ្ឋានដូចគ្នាតាម https ជាមួយស្ថានភាពអចិន្ត្រៃយ៍។",
    ],
    use: [
      "Use it after you install a certificate or change a CDN or load balancer.",
      "ប្រើបន្ទាប់ពីដំឡើង certificate ឬផ្លាស់ប្តូរ CDN ឬ load balancer។",
    ],
    limit: [
      "Passing needs a 301 or 308 to the https version of the same host first. HSTS is only read from the final response.",
      "ជាប់ត្រូវការ 301 ឬ 308 ទៅកំណែ https នៃ host ដដែលមុនគេ។ HSTS ត្រូវបានអានតែពីការឆ្លើយចុងក្រោយ។",
    ],
    samples: [{ input: "example.com" }, { input: "http://www.example.org/page" }],
    request: (u) => {
      const x = new URL(u.href);
      x.protocol = "http:";
      return x.href;
    },
    related: ["url-redirect-checker", "url-tls-configuration-checker", "www-redirect-checker"],
    refs: ["rfc9110", "mdn-redirections"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      const first = r.hops[0];
      const toHttps = !!first && isRedirect(first.status) && /^https:\/\//i.test(first.location ?? "");
      const sameHost = toHttps && new URL(first.location as string, u).hostname === new URL(u).hostname;
      return {
        redirectsToHttps: toHttps,
        firstStatus: first?.status ?? null,
        permanent: first?.status === 301 || first?.status === 308,
        sameHost,
        finalUrl: c.finalUrl,
        hsts: hdr(r, "strict-transport-security"),
        pass: toHttps && (first?.status === 301 || first?.status === 308) && sameHost,
        chain: c.hops,
        issues: [...c.issues, ...(toHttps ? [] : ["the http URL does not redirect to https"])],
      };
    },
  }),
  "www-redirect-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Redirect ទៅ WWW",
    ov: [
      "Requests the host without www and checks that it redirects to the www host.",
      "ស្នើ host ដែលគ្មាន www ហើយពិនិត្យថាវា redirect ទៅ host www។",
    ],
    use: [
      "Use it when your canonical host is www and you need one version only.",
      "ប្រើពេល host canonical របស់អ្នកគឺ www ហើយអ្នកត្រូវការតែកំណែមួយ។",
    ],
    limit: [
      "Checks the redirect for the path you give; other paths may behave differently.",
      "ពិនិត្យ redirect សម្រាប់ path ដែលអ្នកផ្តល់៖ path ផ្សេងអាចដំណើរការខុស។",
    ],
    samples: [{ input: "https://example.com/" }, { input: "https://example.org/blog" }],
    request: (u) => wwwSwap(u, false),
    related: ["non-www-redirect-checker", "url-canonicalization-reference", "http-to-https-redirect-checker"],
    refs: ["rfc9110", "google-canonical", "mdn-redirections"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      const fin = c.finalUrl ? new URL(c.finalUrl).hostname : "";
      return {
        requestedHost: new URL(u).hostname,
        finalHost: fin,
        pass: fin === new URL(wwwSwap(new URL(u), true)).hostname && c.redirects > 0,
        firstStatus: r.hops[0]?.status ?? null,
        chain: c.hops,
        issues: c.issues,
      };
    },
  }),
  "non-www-redirect-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Redirect ទៅគ្មាន WWW",
    ov: [
      "Requests the www host and checks that it redirects to the host without www.",
      "ស្នើ host www ហើយពិនិត្យថាវា redirect ទៅ host ដែលគ្មាន www។",
    ],
    use: ["Use it when your canonical host is the bare domain.", "ប្រើពេល host canonical របស់អ្នកគឺដែនសុទ្ធ។"],
    limit: [
      "Checks the redirect for the path you give; other paths may behave differently.",
      "ពិនិត្យ redirect សម្រាប់ path ដែលអ្នកផ្តល់៖ path ផ្សេងអាចដំណើរការខុស។",
    ],
    samples: [{ input: "https://example.com/" }, { input: "https://www.example.org/blog" }],
    request: (u) => wwwSwap(u, true),
    related: ["www-redirect-checker", "url-canonicalization-reference", "http-to-https-redirect-checker"],
    refs: ["rfc9110", "google-canonical", "mdn-redirections"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      const fin = c.finalUrl ? new URL(c.finalUrl).hostname : "";
      return {
        requestedHost: new URL(u).hostname,
        finalHost: fin,
        pass: fin === new URL(wwwSwap(new URL(u), false)).hostname && c.redirects > 0,
        firstStatus: r.hops[0]?.status ?? null,
        chain: c.hops,
        issues: c.issues,
      };
    },
  }),
  "permanent-redirect-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Redirect អចិន្ត្រៃយ៍",
    ov: [
      "Checks that a URL redirects with a permanent status (301 or 308) in every step.",
      "ពិនិត្យថា URL redirect ជាមួយស្ថានភាពអចិន្ត្រៃយ៍ (301 ឬ 308) ក្នុងគ្រប់ជំហាន។",
    ],
    use: [
      "Use it after a site move, where search engines should transfer the old URL to the new one.",
      "ប្រើបន្ទាប់ពីផ្លាស់ប្តូរគេហទំព័រ ដែលម៉ាស៊ីនស្វែងរកគួរផ្ទេរ URL ចាស់ទៅថ្មី។",
    ],
    limit: [
      "301 may change POST to GET in old clients, 308 keeps the method. Whether a search engine accepts the move is its decision.",
      "301 អាចប្តូរ POST ទៅ GET ក្នុង client ចាស់ ហើយ 308 រក្សា method។ ថាតើម៉ាស៊ីនស្វែងរកទទួលយកការផ្លាស់ប្តូរ ជាការសម្រេចរបស់វា។",
    ],
    samples: [{ input: "http://example.com" }, { input: "https://example.org/old" }],
    related: ["temporary-redirect-checker", "url-redirect-reference", "url-redirect-checker"],
    refs: ["rfc9110", "mdn-redirections", "mdn-http-status"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        redirects: c.redirects,
        codes: c.hops.filter((h) => isRedirect(h.status)).map((h) => h.status),
        pass: c.redirects > 0 && c.permanentOnly,
        verdict:
          c.redirects === 0 ? "no redirect" : c.permanentOnly ? "all redirects are permanent" : "at least one redirect is not permanent",
        chain: c.hops,
        issues: c.issues,
      };
    },
  }),
  "temporary-redirect-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Redirect បណ្តោះអាសន្ន",
    ov: [
      "Checks that a URL redirects with a temporary status (302, 303 or 307) in every step.",
      "ពិនិត្យថា URL redirect ជាមួយស្ថានភាពបណ្តោះអាសន្ន (302 303 ឬ 307) ក្នុងគ្រប់ជំហាន។",
    ],
    use: [
      "Use it for maintenance pages, A/B tests and login redirects that must not be remembered.",
      "ប្រើសម្រាប់ទំព័រថែទាំ ការតេស្ត A/B និង redirect login ដែលមិនត្រូវចងចាំ។",
    ],
    limit: [
      "A 302 that stays for years is treated as permanent by search engines. Method handling differs: 307 keeps it, 302 and 303 may not.",
      "302 ដែលនៅរាប់ឆ្នាំ ត្រូវបានចាត់ទុកជាអចិន្ត្រៃយ៍ដោយម៉ាស៊ីនស្វែងរក។ ការគ្រប់គ្រង method ខុសគ្នា៖ 307 រក្សា ហើយ 302 និង 303 អាចមិនរក្សា។",
    ],
    samples: [{ input: "https://example.com/" }, { input: "http://example.org/maintenance" }],
    related: ["permanent-redirect-checker", "url-redirect-reference", "url-redirect-checker"],
    refs: ["rfc9110", "mdn-redirections", "mdn-http-status"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        redirects: c.redirects,
        codes: c.hops.filter((h) => isRedirect(h.status)).map((h) => h.status),
        pass: c.redirects > 0 && c.temporaryOnly,
        verdict:
          c.redirects === 0 ? "no redirect" : c.temporaryOnly ? "all redirects are temporary" : "at least one redirect is not temporary",
        chain: c.hops,
        issues: c.issues,
      };
    },
  }),
  "url-response-size-checker": netTool({
    kh: "កម្មវិធីពិនិត្យទំហំការឆ្លើយតបនៃ URL",
    ov: [
      "Shows the size the server announces (Content-Length), the compression used and how much of the body the scanner could read.",
      "បង្ហាញទំហំដែលម៉ាស៊ីនបម្រើប្រកាស (Content-Length) ការបង្ហាប់ដែលប្រើ និងចំនួន body ដែល scanner អានបាន។",
    ],
    use: [
      "Use it to check that text is compressed (gzip, br) and whether a download is large.",
      "ប្រើដើម្បីពិនិត្យថាអត្ថបទត្រូវបានបង្ហាប់ (gzip br) ហើយថាតើការទាញយកធំឬទេ។",
    ],
    limit: [
      "The body is not downloaded in full, so a missing Content-Length (chunked response) means the size is unknown, not zero. The size is the compressed size on the wire.",
      "body មិនត្រូវបានទាញយកទាំងស្រុងទេ ដូច្នេះ Content-Length ដែលបាត់ (ការឆ្លើយ chunked) មានន័យថាមិនដឹងទំហំ មិនមែនសូន្យទេ។ ទំហំគឺទំហំដែលបានបង្ហាប់លើខ្សែ។",
    ],
    samples: [{ input: EX }, { input: "https://example.org/" }],
    related: ["url-response-time-checker", "http-response-header-checker", "url-content-type-checker"],
    refs: ["rfc9110", "rfc9111"],
    analyze: (r) => ({
      contentLength: r.contentLength,
      sizeKnown: r.contentLength !== null,
      contentEncoding: r.contentEncoding,
      compressed: !!r.contentEncoding && r.contentEncoding.trim().toLowerCase() !== "identity",
      bytesRead: r.bodyBytes,
      bodyTruncated: r.bodyTruncated,
      transferEncoding: hdr(r, "transfer-encoding"),
    }),
  }),
  "url-content-type-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Content Type នៃ URL",
    ov: [
      "Reads the Content-Type header, its charset, the nosniff setting and compares the declared type with the start of the body.",
      "អាន header Content-Type, charset របស់វា ការកំណត់ nosniff ហើយប្រៀបធៀបប្រភេទដែលប្រកាសជាមួយដើមនៃ body។",
    ],
    use: [
      "Use it when a browser downloads a page instead of showing it, or shows JSON as text.",
      "ប្រើពេល browser ទាញយកទំព័រជំនួសការបង្ហាញ ឬបង្ហាញ JSON ជាអត្ថបទ។",
    ],
    limit: [
      "The body comparison uses only the first 4 KB and a few simple signatures (HTML, JSON, XML); it is a hint.",
      "ការប្រៀបធៀប body ប្រើតែ ៤ KB ដំបូង និងហត្ថលេខាសាមញ្ញមួយចំនួន (HTML JSON XML)៖ វាជាសញ្ញាណែនាំ។",
    ],
    samples: [{ input: EX }, { input: "https://example.org/" }],
    body: true,
    related: ["http-response-header-checker", "url-response-size-checker", "url-cors-header-checker"],
    refs: ["rfc9110", "mdn-cors"],
    analyze: (r) => {
      const ct = r.contentType ?? hdr(r, "content-type");
      const mime = ct?.split(";")[0].trim().toLowerCase() ?? null;
      const charset = /charset\s*=\s*"?([^;"\s]+)/i.exec(ct ?? "")?.[1] ?? null;
      const s = (r.bodySample ?? "").trimStart();
      const looks =
        s.startsWith("<!") || /^<html/i.test(s)
          ? "html"
          : /^[{[]/.test(s)
            ? "json"
            : s.startsWith("<?xml")
              ? "xml"
              : s
                ? "text or other"
                : "no sample";
      const mismatch =
        (mime === "application/json" && looks === "html") ||
        (mime === "text/html" && looks === "json") ||
        (mime === "text/plain" && (looks === "html" || looks === "json"));
      return {
        contentType: ct,
        mimeType: mime,
        charset,
        nosniff: (hdr(r, "x-content-type-options") ?? "").toLowerCase() === "nosniff",
        bodyLooksLike: looks,
        mismatch,
        issues: [
          ...(ct ? [] : ["no Content-Type header: browsers will guess"]),
          ...(mime?.startsWith("text/") && !charset ? ["no charset: the browser guesses the encoding (add ;charset=utf-8)"] : []),
          ...(mismatch ? ["the declared type does not match the start of the body"] : []),
        ],
      };
    },
  }),
  "url-cors-header-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ CORS Header នៃ URL",
    ov: [
      "Reads the CORS headers (Access-Control-Allow-Origin, -Credentials, -Expose-Headers, Vary) of a normal response and flags unsafe combinations.",
      "អាន header CORS (Access-Control-Allow-Origin, -Credentials, -Expose-Headers, Vary) នៃការឆ្លើយធម្មតា ហើយសម្គាល់ការបញ្ចូលគ្នាដែលមិនសុវត្ថិភាព។",
    ],
    use: [
      "Use it to find a missing header or a wildcard with credentials before you debug a blocked browser request.",
      "ប្រើដើម្បីរក header ដែលបាត់ ឬ wildcard ជាមួយ credentials មុនដោះស្រាយសំណើ browser ដែលត្រូវបានរារាំង។",
    ],
    limit: [
      "The scanner cannot send an Origin header or an OPTIONS preflight, so servers that only answer to an Origin show no CORS headers here and preflight headers (Allow-Methods, Allow-Headers, Max-Age) are not seen. Test those in the browser.",
      "scanner មិនអាចផ្ញើ header Origin ឬ preflight OPTIONS ទេ ដូច្នេះម៉ាស៊ីនបម្រើដែលឆ្លើយតែទៅ Origin មិនបង្ហាញ header CORS ទីនេះ ហើយ header preflight (Allow-Methods, Allow-Headers, Max-Age) មិនត្រូវបានមើលឃើញ។ សាកល្បងវាក្នុង browser។",
    ],
    samples: [{ input: "https://example.com/" }, { input: "https://example.org/api" }],
    related: ["http-response-header-checker", "url-content-type-checker", "api-security-header-checker"],
    refs: ["mdn-cors", "rfc6454", "rfc9110"],
    analyze: (r) => {
      const acao = hdr(r, "access-control-allow-origin");
      const acac = hdr(r, "access-control-allow-credentials");
      const issues: string[] = [];
      if (acao === "*" && acac?.toLowerCase() === "true")
        issues.push("Allow-Origin * with Allow-Credentials true is invalid: browsers reject it");
      if (
        acao &&
        acao !== "*" &&
        acao !== "null" &&
        !(hdr(r, "vary") ?? "").split(",").some((name) => ["origin", "*"].includes(name.trim().toLowerCase()))
      )
        issues.push("a specific origin is allowed but Vary: Origin is missing: caches may serve it to other origins");
      if (acao === "null") issues.push("Allow-Origin null is dangerous: sandboxed pages and local files send Origin null");
      return {
        allowOrigin: acao,
        allowCredentials: acac,
        exposeHeaders: hdr(r, "access-control-expose-headers"),
        vary: hdr(r, "vary"),
        corsHeadersPresent: acao !== null,
        issues,
        note:
          acao === null ? "No CORS headers in a request without Origin: the server may add them only when an Origin header is sent." : null,
      };
    },
  }),
  "url-mixed-content-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Mixed Content នៃ URL",
    ov: [
      "Looks in the start of an https page for resources loaded over http: scripts, frames and styles (active) and images, audio and video (passive).",
      "រកក្នុងដើមនៃទំព័រ https សម្រាប់ធនធានដែលផ្ទុកតាម http៖ script frame និង style (សកម្ម) និងរូបភាព សំឡេង និងវីដេអូ (អកម្ម)។",
    ],
    use: [
      "Use it after moving a site to https to find the links that still say http://.",
      "ប្រើបន្ទាប់ពីផ្លាស់ប្តូរគេហទំព័រទៅ https ដើម្បីរកតំណដែលនៅតែនិយាយ http://។",
    ],
    limit: [
      "Only the first 4 KB of the HTML is read, so most pages are checked in part only, and resources added by JavaScript or CSS are never seen. A clean result does not prove the page has no mixed content.",
      "អានតែ ៤ KB ដំបូងនៃ HTML ដូច្នេះទំព័រភាគច្រើនត្រូវបានពិនិត្យតែផ្នែក ហើយធនធានដែលបន្ថែមដោយ JavaScript ឬ CSS មិនត្រូវបានមើលឃើញទេ។ លទ្ធផលស្អាតមិនបញ្ជាក់ថាទំព័រគ្មាន mixed content ទេ។",
    ],
    samples: [{ input: EX }, { input: "https://example.org/" }],
    body: true,
    related: ["http-to-https-redirect-checker", "url-tls-configuration-checker", "url-protocol-reference"],
    refs: ["rfc9110", "owasp-redirects"],
    analyze: (r, u) => {
      const m = mixedContent(r.bodySample ?? "");
      const https = new URL(u).protocol === "https:";
      return {
        pageIsHttps: https,
        bytesChecked: Math.min(r.bodyBytes, 4096),
        bodyTruncated: r.bodyTruncated,
        activeMixedContent: m.active,
        passiveMixedContent: m.passive,
        upgradeInsecureRequests: /upgrade-insecure-requests/i.test(hdr(r, "content-security-policy") ?? ""),
        verdict: !https
          ? "the page itself is http: mixed content does not apply"
          : m.active.length
            ? "active mixed content found (blocked by browsers)"
            : m.passive.length
              ? "passive mixed content found"
              : r.bodyTruncated
                ? "none found in the first 4 KB (the rest was not read)"
                : "none found in the page start",
      };
    },
  }),
  "canonical-url-checker": netTool({
    kh: "កម្មវិធីពិនិត្យ Canonical URL",
    ov: [
      "Finds the canonical URL of a page in the HTML head and in the Link header and compares it with the page address.",
      "រក canonical URL នៃទំព័រក្នុង head របស់ HTML និងក្នុង header Link ហើយប្រៀបធៀបជាមួយអាសយដ្ឋានទំព័រ។",
    ],
    use: [
      "Use it to check self-referencing canonicals, a canonical on another host, relative canonicals and several canonical tags.",
      "ប្រើដើម្បីពិនិត្យ canonical ដែលចង្អុលខ្លួនឯង canonical លើ host ផ្សេង canonical relative និង tag canonical ច្រើន។",
    ],
    limit: [
      "Only the first 4 KB of the HTML is read: a canonical tag placed after a large head is reported as not found in the sample, not as missing. Canonicals added by JavaScript are not seen.",
      "អានតែ ៤ KB ដំបូងនៃ HTML៖ tag canonical ដែលដាក់បន្ទាប់ពី head ធំត្រូវបានរាយការណ៍ថារកមិនឃើញក្នុងគំរូ មិនមែនបាត់ទេ។ canonical ដែលបន្ថែមដោយ JavaScript មិនត្រូវបានមើលឃើញទេ។",
    ],
    samples: [{ input: EX }, { input: "https://example.org/page?utm_source=x" }],
    body: true,
    related: ["url-canonicalization-reference", "url-seo-best-practices", "url-redirect-checker"],
    refs: ["google-canonical", "rfc8288", "rfc3986"],
    analyze: (r, u) => {
      const c = canonicalOf(r.bodySample ?? "", hdrAll(r, "link").join(", ") || null, r.finalUrl ?? u);
      const all = [...c.fromHtml, ...(c.fromHeader ? [c.fromHeader] : [])];
      const page = r.finalUrl ?? u;
      const issues: string[] = [];
      if (c.fromHtml.length > 1) issues.push("more than one canonical tag: search engines may ignore all of them");
      if (new Set(all).size > 1) issues.push("the HTML and the Link header disagree");
      if (all.length && !all.every((x) => /^https?:\/\//i.test(x))) issues.push("canonical is not an absolute http(s) URL");
      if (all[0] && new URL(all[0]).hostname !== new URL(page).hostname) issues.push("canonical points to another host");
      if (all[0] && /utm_|sessionid|[?&]sid=/i.test(all[0])) issues.push("canonical contains tracking or session parameters");
      return {
        pageUrl: page,
        canonicalInHtml: c.fromHtml,
        canonicalInLinkHeader: c.fromHeader,
        selfReferencing: all[0] ? sameUrl(all[0], page) : null,
        found: all.length > 0,
        bodyTruncated: r.bodyTruncated,
        issues,
        note: all.length ? null : "No canonical in the part of the HTML that was read (first 4 KB) or in the Link header.",
      };
    },
  }),
  "short-url-expander": netTool({
    kh: "កម្មវិធីពង្រីក URL ខ្លី",
    ov: [
      "Follows a short link and shows the full address it leads to, without opening it in your browser.",
      "ដើរតាមតំណខ្លី ហើយបង្ហាញអាសយដ្ឋានពេញលេញដែលវានាំទៅ ដោយមិនបើកក្នុង browser របស់អ្នក។",
    ],
    use: ["Use it before you click a link you do not know.", "ប្រើមុនចុចតំណដែលអ្នកមិនស្គាល់។"],
    limit: [
      "Does not say the destination is safe. Only 5 redirects are followed and nothing is run: a page that redirects by JavaScript stops the chain.",
      "មិនប្រាប់ថាគោលដៅសុវត្ថិភាពទេ។ ដើរតាមតែ redirect ៥ ហើយគ្មានអ្វីដំណើរការទេ៖ ទំព័រដែល redirect ដោយ JavaScript បញ្ឈប់ខ្សែសង្វាក់។",
    ],
    method: "HEAD",
    samples: [{ input: "https://example.org/" }, { input: "https://example.net/" }],
    related: ["short-url-destination-inspector", "short-url-redirect-analyzer", "url-final-destination-checker"],
    refs: ["rfc9110", "owasp-redirects"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        shortUrl: u,
        destination: c.finalUrl,
        destinationStatus: r.status,
        redirects: c.redirects,
        hostChanges: c.crossHost,
        issues: c.issues,
      };
    },
  }),
  "short-url-destination-inspector": netTool({
    kh: "កម្មវិធីត្រួតពិនិត្យគោលដៅ URL ខ្លី",
    ov: [
      "Expands a short link and takes the destination apart: host, path, parameters, tracking parameters and signs worth a closer look.",
      "ពង្រីកតំណខ្លី ហើយបំបែកគោលដៅ៖ host path ប៉ារ៉ាម៉ែត្រ ប៉ារ៉ាម៉ែត្រតាមដាន និងសញ្ញាដែលគួរពិនិត្យឲ្យកាន់តែជិត។",
    ],
    use: [
      "Use it to see what a campaign link really points to and which tracking it carries.",
      "ប្រើដើម្បីមើលថាតំណយុទ្ធនាការចង្អុលទៅអ្វីពិត និងមានការតាមដានអ្វីខ្លះ។",
    ],
    limit: [
      "The signs are heuristic hints (IP host, punycode, credentials, very long query). They are not a verdict that the link is safe or harmful.",
      "សញ្ញាជាសញ្ញាណែនាំ heuristic (host IP punycode ព័ត៌មានចូលប្រើ query វែងខ្លាំង)។ វាមិនមែនជាសេចក្តីសម្រេចថាតំណសុវត្ថិភាព ឬគ្រោះថ្នាក់ទេ។",
    ],
    method: "HEAD",
    samples: [{ input: "https://example.org/" }, { input: "https://example.com/go?utm_source=a" }],
    related: ["short-url-expander", "short-url-redirect-analyzer", "utm-parameter-reference"],
    refs: ["rfc3986", "ga-utm", "owasp-redirects"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      let d: URL | null = null;
      try {
        d = new URL(c.finalUrl ?? u);
      } catch {
        d = null;
      }
      const params = d ? [...d.searchParams.keys()] : [];
      const tracking = params.filter((k) => /^(utm_|fbclid|gclid|msclkid|mc_|igshid|ref$|ref_)/i.test(k));
      const signs: string[] = [];
      if (d && /^\d{1,3}(\.\d{1,3}){3}$/.test(d.hostname)) signs.push("the host is an IP address");
      if (d && d.hostname.includes("xn--")) signs.push("the host uses punycode (check for look-alike letters)");
      if (d && d.search.length > 800) signs.push("a very long query string");
      if (d && d.protocol === "http:") signs.push("the destination is not https");
      return {
        shortUrl: u,
        destination: c.finalUrl,
        host: d?.hostname ?? null,
        path: d?.pathname ?? null,
        parameters: params,
        trackingParameters: tracking,
        signsToLookAt: signs,
        redirects: c.redirects,
        note: "Heuristic signs only; this does not say whether the link is safe.",
      };
    },
  }),
  "short-url-redirect-analyzer": netTool({
    kh: "កម្មវិធីវិភាគ Redirect នៃ URL ខ្លី",
    ov: [
      "Shows every step of a short link: status code, permanent or temporary, the address of each server and the time spent in each step.",
      "បង្ហាញគ្រប់ជំហាននៃតំណខ្លី៖ កូដស្ថានភាព អចិន្ត្រៃយ៍ ឬបណ្តោះអាសន្ន អាសយដ្ឋានម៉ាស៊ីនបម្រើនីមួយៗ និងពេលវេលាដែលចំណាយក្នុងជំហាននីមួយៗ។",
    ],
    use: [
      "Use it to see whether the shortener adds an extra tracking hop or uses 301 instead of 302.",
      "ប្រើដើម្បីមើលថា shortener បន្ថែម hop តាមដានដែរឬទេ ឬប្រើ 301 ជំនួស 302។",
    ],
    limit: [
      "Click counting shortener use 302 or 307 so every click reaches them; 301 and 308 can be cached and skip the count.",
      "shortener ដែលរាប់ការចុចប្រើ 302 ឬ 307 ដើម្បីឲ្យគ្រប់ការចុចទៅដល់ពួកវា៖ 301 និង 308 អាចត្រូវបាន cache ហើយរំលងការរាប់។",
    ],
    samples: [{ input: "https://example.org/" }, { input: "http://example.com" }],
    related: ["short-url-expander", "url-redirect-chain-analyzer", "url-shortening-reference"],
    refs: ["rfc9110", "mdn-redirections"],
    analyze: (r, u) => {
      const c = chainOf(r, u);
      return {
        steps: c.hops,
        redirects: c.redirects,
        finalUrl: c.finalUrl,
        permanentOnly: c.permanentOnly,
        temporaryOnly: c.temporaryOnly,
        totalMs: r.totalMs,
        issues: c.issues,
      };
    },
  }),
};

export const networkTools: Record<string, UrlTool> = { ...httpTools, ...bulkNetworkTools, ...dnsRdapTools };
