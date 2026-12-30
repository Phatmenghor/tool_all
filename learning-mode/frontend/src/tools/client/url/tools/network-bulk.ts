/* Network tools that check several URLs, one request after another (at most 25 per run), and the response time tool that repeats one request. */
import type { Opts } from "../../shared/opts";
import { inputD, invalid, lines, opt, selD, tool } from "../core/c-kit";
import { MAX_BULK, NOT_SEEN, bulk, ctxOf, failScan, failText, fetchHttp, probeOpt, targetUrl, browserProbe } from "../core/c-net";
import { chainOf, meaning, statusClass, timing } from "../core/c-net-analyze";
import { joinLimit } from "../core/c-net-tool";
import type { Pair, Sample, UrlTool } from "../core/spec";

const LIST_HELP: Pair = [
  "One URL per line, at most 25. They are checked one after another.",
  "URL មួយក្នុងមួយបន្ទាត់ យ៉ាងច្រើន ២៥។ ពួកវាត្រូវបានពិនិត្យតាមគ្នា។",
];
const SAMPLE = "https://example.com/\nhttps://example.org/\nhttps://example.com/missing";
const STOP_NOTE = `At most ${MAX_BULK} URLs per run, one request at a time. Stop the run to keep the rows finished so far.`;

interface Row {
  url: string;
  status: number | null;
  result: string;
  finalUrl: string | null;
  redirects: number | null;
  ms: number | null;
  error?: string;
  browserProbe?: unknown;
}

async function checkOne(raw: string, o: Opts, method: "GET" | "HEAD", follow: boolean): Promise<Row> {
  let u: URL;
  try {
    u = targetUrl(raw);
  } catch {
    return {
      url: raw.slice(0, 200),
      status: null,
      result: "invalid URL",
      finalUrl: null,
      redirects: null,
      ms: null,
      error: "not a valid http(s) URL without credentials",
    };
  }
  let f = await fetchHttp(u.href, { method, follow });
  if (f.ok && method === "HEAD" && (f.res.status === 405 || f.res.status === 501)) f = await fetchHttp(u.href, { method: "GET", follow });
  if (!f.ok) {
    const row: Row = {
      url: u.href,
      status: null,
      result: f.blocked ? "refused: not a public address" : "not checked",
      finalUrl: null,
      redirects: null,
      ms: null,
      error: failText(f),
    };
    if (f.blocked && o.bool("browserProbe", false)) row.browserProbe = await browserProbe(u.href, ctxOf(o).signal);
    return row;
  }
  const r = f.res;
  return {
    url: u.href,
    status: r.status,
    result: r.status === null ? `no response (${r.outcome})` : `${r.status} ${meaning(r.status)}`,
    finalUrl: r.finalUrl,
    redirects: r.redirectCount,
    ms: Math.round(r.totalMs),
  };
}

const summarize = (rows: Row[], stopped: boolean, extra: Record<string, unknown> = {}) => ({
  checked: rows.length,
  stopped,
  ...extra,
  rows,
  notSeen: NOT_SEEN,
  limits: STOP_NOTE,
});

const base = (
  kh: string,
  ov: Pair,
  use: Pair,
  limit: Pair,
  related: string[],
  refs: string[],
  samples: [Sample, Sample],
  run: (o: Opts, urls: string[]) => Promise<Record<string, unknown>>,
  options: ReturnType<typeof opt>[] = [],
): UrlTool =>
  tool({
    kh,
    ov,
    use,
    limit: joinLimit(limit),
    input: true,
    volatile: true,
    options: [inputD(LIST_HELP), ...options, probeOpt],
    samples,
    related,
    refs,
    run: async (o, text) => run(o, lines(text, MAX_BULK)),
  });

const hostKey = (h: string) => h.toLowerCase().replace(/^www\./, "");
const resolveWith = (raw: string, site: URL): string | null => {
  try {
    return new URL(raw, site).href;
  } catch {
    return null;
  }
};

const siteOpt = opt(
  "site",
  "text",
  [
    "The site address, for example https://example.com. Used to decide what is internal and to resolve paths such as /about.",
    "អាសយដ្ឋានគេហទំព័រ ឧទាហរណ៍ https://example.com។ ប្រើដើម្បីសម្រេចថាអ្វីជាខាងក្នុង និងដើម្បី resolve path ដូចជា /about។",
  ],
  { default: "https://example.com" },
);

const brokenCore = async (o: Opts, urls: string[], mode: "all" | "internal" | "external") => {
  const site = mode === "all" ? null : targetUrl(o.str("site", "https://example.com") ?? "");
  const skipped: string[] = [];
  const todo: string[] = [];
  for (const raw of urls) {
    const abs = site ? resolveWith(raw, site) : raw;
    if (!abs) {
      skipped.push(`${raw} (not a URL)`);
      continue;
    }
    if (site) {
      let host = "";
      try {
        host = new URL(abs).hostname;
      } catch {
        skipped.push(`${raw} (not a URL)`);
        continue;
      }
      const internal = hostKey(host) === hostKey(site.hostname);
      if ((mode === "internal") !== internal) {
        skipped.push(`${abs} (${internal ? "internal" : "external"}, not part of this check)`);
        continue;
      }
    }
    todo.push(abs);
  }
  const { rows, stopped } = await bulk(todo, o, (u) => checkOne(u, o, "HEAD", true));
  const broken = rows.filter((r) => r.status === null || r.status >= 400);
  return summarize(rows, stopped, {
    broken: broken.length,
    ok: rows.length - broken.length,
    brokenList: broken.map((r) => `${r.url}: ${r.result}`),
    skipped,
    note: "A link is listed as broken when it has no response or a 4xx/5xx status. 403 and 429 can come from a site that blocks automated requests, so check those by hand.",
  });
};

export const bulkNetworkTools: Record<string, UrlTool> = {
  "url-response-time-checker": tool({
    kh: "កម្មវិធីពិនិត្យពេលវេលាឆ្លើយតបនៃ URL",
    ov: [
      "Measures DNS, connection, TLS, first byte and total time of a URL, and gives the fastest, middle and slowest of up to 5 runs made one after another.",
      "វាស់ពេល DNS ការតភ្ជាប់ TLS byte ដំបូង និងពេលសរុបនៃ URL ហើយផ្តល់លឿនបំផុត កណ្តាល និងយឺតបំផុតនៃការដំណើរការរហូតដល់ ៥ តាមគ្នា។",
    ],
    use: ["Use it to see whether a slow page is slow at the DNS, the TLS or the application.", "ប្រើដើម្បីមើលថាទំព័រយឺតនៅ DNS TLS ឬកម្មវិធី។"],
    limit: joinLimit([
      "Times include the network path between the Learning Mode server and the site: they are not what a visitor in Cambodia sees. The first run also pays for DNS and TLS set-up.",
      "ពេលវេលារួមបញ្ចូលផ្លូវបណ្តាញរវាងម៉ាស៊ីនបម្រើ Learning Mode និងគេហទំព័រ៖ វាមិនមែនជាអ្វីដែលអ្នកទស្សនានៅកម្ពុជាឃើញទេ។ ការដំណើរការដំបូងក៏ចំណាយលើការរៀបចំ DNS និង TLS។",
    ]),
    input: true,
    volatile: true,
    options: [
      inputD(["The public URL to time (https:// is added when missing).", "URL សាធារណៈដែលត្រូវវាស់ពេល (https:// ត្រូវបានបន្ថែមពេលមិនមាន)។"]),
      opt("runs", "number", ["How many requests to make, one after another (1 to 5).", "ចំនួនសំណើដែលត្រូវធ្វើ តាមគ្នា (១ ដល់ ៥)។"], {
        default: 1,
        min: 1,
        max: 5,
      }),
      selD("method", ["GET", "HEAD"], "GET", ["HTTP method of the request.", "HTTP method នៃសំណើ។"]),
    ],
    samples: [{ input: "https://example.com/" }, { input: "https://example.org/", runs: 3 }],
    related: ["url-response-size-checker", "url-reachability-checker", "http-response-header-checker"],
    refs: ["rfc9110"],
    run: async (o, text) => {
      const u = targetUrl(text);
      const runs = o.int("runs", 1, 1, 5);
      const totals: number[] = [];
      let last = null as Awaited<ReturnType<typeof fetchHttp>> | null;
      for (let i = 0; i < runs; i++) {
        if (ctxOf(o).signal?.aborted) break;
        last = await fetchHttp(u.href, { method: o.str("method", "GET") as "GET" | "HEAD", follow: true });
        if (!last.ok) return failScan(last);
        totals.push(Math.round(last.res.totalMs));
        ctxOf(o).progress?.(i + 1, runs, u.href);
      }
      if (!last || !last.ok) return invalid("no request finished");
      const sorted = [...totals].sort((a, b) => a - b);
      const r = last.res;
      return {
        target: u.href,
        status: r.status,
        statusClass: statusClass(r.status),
        runs: totals.length,
        totalMsEachRun: totals,
        fastestMs: sorted[0],
        medianMs: sorted[Math.floor(sorted.length / 2)],
        slowestMs: sorted[sorted.length - 1],
        lastRun: timing(r),
        address: r.remoteAddress,
        protocol: r.protocol,
        http2: r.http2Supported,
        redirects: r.redirectCount,
        notSeen: NOT_SEEN,
      };
    },
  }),
  "broken-link-checker": base(
    "កម្មវិធីពិនិត្យ Broken Link",
    [
      "Checks a list of links and reports the ones that do not work: no response, a 404 or another 4xx, or a 5xx error.",
      "ពិនិត្យបញ្ជីតំណ ហើយរាយការណ៍តំណដែលមិនដំណើរការ៖ គ្មានការឆ្លើយ 404 ឬ 4xx ផ្សេង ឬកំហុស 5xx។",
    ],
    ["Use it on the links you collected from a page or a sitemap before publishing.", "ប្រើលើតំណដែលអ្នកប្រមូលពីទំព័រ ឬ sitemap មុនផ្សព្វផ្សាយ។"],
    [
      "The server cannot read your whole page (only 4 KB of a body), so it cannot find the links by itself: list them here. Some sites answer 403 or 429 to automated requests and may show as broken.",
      "ម៉ាស៊ីនបម្រើមិនអាចអានទំព័រទាំងមូលរបស់អ្នកបានទេ (តែ ៤ KB នៃ body) ដូច្នេះវាមិនអាចរកតំណដោយខ្លួនឯង៖ រាយវាទីនេះ។ គេហទំព័រខ្លះឆ្លើយ 403 ឬ 429 ចំពោះសំណើស្វ័យប្រវត្តិ ហើយអាចបង្ហាញថាខូច។",
    ],
    ["broken-internal-link-checker", "broken-external-link-checker", "bulk-url-status-code-checker"],
    ["rfc9110", "mdn-http-status"],
    [{ input: SAMPLE }, { input: "example.com\nhttps://example.org/a" }],
    (o, urls) => brokenCore(o, urls, "all"),
  ),
  "broken-internal-link-checker": base(
    "កម្មវិធីពិនិត្យ Broken Internal Link",
    [
      "Checks the links of your own site (same host as the site address, www ignored) and resolves paths such as /about against it; links to other hosts are skipped.",
      "ពិនិត្យតំណនៃគេហទំព័ររបស់អ្នក (host ដូចអាសយដ្ឋានគេហទំព័រ មិនខ្វល់ www) ហើយ resolve path ដូចជា /about ធៀបនឹងវា៖ តំណទៅ host ផ្សេងត្រូវបានរំលង។",
    ],
    [
      "Use it after you move or rename pages to find internal links that now break.",
      "ប្រើបន្ទាប់ពីផ្លាស់ប្តូរ ឬប្តូរឈ្មោះទំព័រ ដើម្បីរកតំណខាងក្នុងដែលឥឡូវខូច។",
    ],
    [
      "Public sites only: pages behind a login or on a private network are refused or answer 401/403. You must list the links; the page itself is not crawled.",
      "គេហទំព័រសាធារណៈតែប៉ុណ្ណោះ៖ ទំព័រក្រោយ login ឬលើបណ្តាញឯកជនត្រូវបានបដិសេធ ឬឆ្លើយ 401/403។ អ្នកត្រូវរាយតំណ៖ ទំព័រខ្លួនឯងមិនត្រូវបាន crawl ទេ។",
    ],
    ["broken-link-checker", "broken-external-link-checker", "url-reachability-checker"],
    ["rfc9110", "mdn-http-status", "google-sitemaps"],
    [
      { input: "/\n/about\n/missing-page\nhttps://example.org/", site: "https://example.com" },
      { input: "https://www.example.com/a\n/b", site: "https://example.com" },
    ],
    (o, urls) => brokenCore(o, urls, "internal"),
    [siteOpt],
  ),
  "broken-external-link-checker": base(
    "កម្មវិធីពិនិត្យ Broken External Link",
    [
      "Checks only the links that point to other hosts than your site and lists the ones that no longer work.",
      "ពិនិត្យតែតំណដែលចង្អុលទៅ host ផ្សេងពីគេហទំព័ររបស់អ្នក ហើយរាយតំណដែលលែងដំណើរការ។",
    ],
    [
      "Use it to keep outgoing references, documentation links and partner links alive.",
      "ប្រើដើម្បីរក្សាឯកសារយោងចេញ តំណឯកសារ និងតំណដៃគូឲ្យនៅដំណើរការ។",
    ],
    [
      "External sites may block or rate-limit automated requests (403, 429, or no response), so a listed link is a candidate to check by hand, not a proof that it is gone.",
      "គេហទំព័រខាងក្រៅអាចរារាំង ឬកំណត់អត្រាសំណើស្វ័យប្រវត្តិ (403 429 ឬគ្មានការឆ្លើយ) ដូច្នេះតំណដែលបានរាយជាបេក្ខជនត្រូវពិនិត្យដោយដៃ មិនមែនភស្តុតាងថាវាបាត់ទេ។",
    ],
    ["broken-link-checker", "broken-internal-link-checker", "url-redirect-checker"],
    ["rfc9110", "mdn-http-status"],
    [
      { input: "https://example.org/\nhttps://example.com/\nhttps://example.net/missing", site: "https://example.com" },
      { input: "https://www.example.com/a\nhttps://example.org/b", site: "https://example.com" },
    ],
    (o, urls) => brokenCore(o, urls, "external"),
    [siteOpt],
  ),
  "bulk-url-availability-checker": base(
    "កម្មវិធីពិនិត្យភាពអាចប្រើបាននៃ URL ច្រើន",
    [
      "Checks up to 25 URLs, one after another, and marks each as available (success or a redirect that ends in success) or not available.",
      "ពិនិត្យ URL រហូតដល់ ២៥ តាមគ្នា ហើយសម្គាល់ម្នាក់ៗថាអាចប្រើបាន (ជោគជ័យ ឬ redirect ដែលបញ្ចប់ដោយជោគជ័យ) ឬមិនអាច។",
    ],
    ["Use it for a quick status board of your own pages or APIs.", "ប្រើសម្រាប់ផ្ទាំងស្ថានភាពរហ័សនៃទំព័រ ឬ API របស់អ្នក។"],
    [
      "One request per URL from one server at one moment: this is a spot check, not monitoring.",
      "សំណើមួយក្នុង URL មួយ ពីម៉ាស៊ីនបម្រើមួយ ក្នុងពេលមួយ៖ នេះជាការពិនិត្យរហ័ស មិនមែនការត្រួតពិនិត្យទេ។",
    ],
    ["url-availability-checker", "bulk-url-status-code-checker", "bulk-url-redirect-checker"],
    ["rfc9110", "mdn-http-status"],
    [{ input: SAMPLE }, { input: "example.com\nexample.org" }],
    async (o, urls) => {
      const { rows, stopped } = await bulk(urls, o, (u) => checkOne(u, o, "HEAD", true));
      const avail = rows.filter((r) => r.status !== null && r.status < 400);
      return summarize(
        rows.map((r) => ({ ...r, available: r.status !== null && r.status < 400 })),
        stopped,
        { available: avail.length, notAvailable: rows.length - avail.length },
      );
    },
  ),
  "bulk-url-redirect-checker": base(
    "កម្មវិធីពិនិត្យ Redirect នៃ URL ច្រើន",
    [
      "Follows the redirects of up to 25 URLs and shows for each the number of redirects, the final URL and the problems found (https to http, loops).",
      "ដើរតាម redirect នៃ URL រហូតដល់ ២៥ ហើយបង្ហាញសម្រាប់ម្នាក់ៗនូវចំនួន redirect URL ចុងក្រោយ និងបញ្ហាដែលរកឃើញ (https ទៅ http loop)។",
    ],
    ["Use it to test a redirect map after a migration.", "ប្រើដើម្បីសាកល្បងផែនទី redirect បន្ទាប់ពីផ្លាស់ប្តូរ។"],
    [
      "Each URL follows at most 5 redirects. The expected target is not compared: check the final URL column against your map.",
      "URL នីមួយៗដើរតាម redirect យ៉ាងច្រើន ៥។ គោលដៅរំពឹងទុកមិនត្រូវបានប្រៀបធៀបទេ៖ ពិនិត្យជួរ URL ចុងក្រោយធៀបនឹងផែនទីរបស់អ្នក។",
    ],
    ["url-redirect-checker", "bulk-url-status-code-checker", "url-redirect-chain-analyzer"],
    ["rfc9110", "mdn-redirections", "owasp-redirects"],
    [{ input: "http://example.com\nhttps://example.org/" }, { input: "example.com\nwww.example.org" }],
    async (o, urls) => {
      const rows: (Row & { issues: string[]; firstStatus: number | null })[] = [];
      const { stopped } = await bulk(urls, o, async (raw) => {
        let u: URL;
        try {
          u = targetUrl(raw);
        } catch {
          rows.push({
            url: raw.slice(0, 200),
            status: null,
            result: "invalid URL",
            finalUrl: null,
            redirects: null,
            ms: null,
            issues: [],
            firstStatus: null,
          });
          return null;
        }
        const f = await fetchHttp(u.href, { method: "GET", follow: true });
        if (!f.ok) {
          rows.push({
            url: u.href,
            status: null,
            result: f.blocked ? "refused: not a public address" : "not checked",
            finalUrl: null,
            redirects: null,
            ms: null,
            error: failText(f),
            issues: [],
            firstStatus: null,
          });
          return null;
        }
        const c = chainOf(f.res, u.href);
        rows.push({
          url: u.href,
          status: f.res.status,
          firstStatus: f.res.hops[0]?.status ?? null,
          result: c.redirects === 0 ? "no redirect" : `${c.redirects} redirect(s)`,
          finalUrl: c.finalUrl,
          redirects: c.redirects,
          ms: Math.round(f.res.totalMs),
          issues: c.issues,
        });
        return null;
      });
      return summarize(rows, stopped);
    },
  ),
  "bulk-url-status-code-checker": base(
    "កម្មវិធីពិនិត្យកូដស្ថានភាពនៃ URL ច្រើន",
    [
      "Shows the final status code, the meaning and the response time of up to 25 URLs, with a count per status class.",
      "បង្ហាញកូដស្ថានភាពចុងក្រោយ អត្ថន័យ និងពេលវេលាឆ្លើយតបនៃ URL រហូតដល់ ២៥ ជាមួយចំនួនតាមថ្នាក់ស្ថានភាព។",
    ],
    [
      "Use it to check a list of URLs from a sitemap or an old site for 200, 301, 404 and 410.",
      "ប្រើដើម្បីពិនិត្យបញ្ជី URL ពី sitemap ឬគេហទំព័រចាស់សម្រាប់ 200 301 404 និង 410។",
    ],
    [
      "HEAD requests are used first and repeated as GET when the server answers 405 or 501. Soft 404 pages cannot be told from the status alone.",
      "សំណើ HEAD ត្រូវបានប្រើមុន ហើយធ្វើម្តងទៀតជា GET ពេលម៉ាស៊ីនបម្រើឆ្លើយ 405 ឬ 501។ ទំព័រ soft 404 មិនអាចដឹងពីស្ថានភាពតែឯង។",
    ],
    ["http-status-code-checker", "bulk-url-availability-checker", "http-status-codes-reference"],
    ["rfc9110", "iana-http-status", "mdn-http-status"],
    [{ input: SAMPLE }, { input: "example.com\nexample.org/x" }],
    async (o, urls) => {
      const { rows, stopped } = await bulk(urls, o, (u) => checkOne(u, o, "HEAD", true));
      const byClass: Record<string, number> = {};
      for (const r of rows) byClass[statusClass(r.status)] = (byClass[statusClass(r.status)] ?? 0) + 1;
      return summarize(rows, stopped, { byClass });
    },
  ),
};
