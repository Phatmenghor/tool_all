/* Documentation of the Testing & Diagnostics group (18 tools): public-or-local website checkers, the config testers and the error troubleshooter. */
import type { ToolDoc } from "../types";
import { buildDoc, ex, type DocSpec, type T } from "./shared/build";
import { LOCAL_CURL, NET_OPTIONS, SSRF_NOTE } from "./shared/analyzer-docs";
import "./shared/directives-docs-b2";

const NGINX_ORG = "https://nginx.org/en/docs/";
type Opt = NonNullable<DocSpec["options"]>[number];

const MODE = NET_OPTIONS[0] as Opt;
/** The three options of every public-or-local checker: mode, target and the pasted output of the tool's own command. */
const net = (target: T, input: T, def = "https://example.com/"): Opt[] => [MODE, ["target", target, def], ["input", input]];

const PUBLIC_HTTP: T = [
  "Public mode ports: 80, 443, 8000, 8008, 8080, 8443, 8888; up to 5 redirects and 12 seconds in total; 20 scans per minute per IP. The scanner sends one GET or HEAD request with a fixed `User-Agent`, no cookies and no credentials.",
  "port របៀប public៖ 80, 443, 8000, 8008, 8080, 8443, 8888; រហូតដល់ 5 redirect និង 12 វិនាទីសរុប; 20 ការស្កេនក្នុងមួយនាទីក្នុងមួយ IP។ ម៉ាស៊ីនស្កេនផ្ញើសំណើ GET ឬ HEAD មួយ ជាមួយ `User-Agent` ថេរ គ្មាន cookie និងគ្មាន credential។",
];
const PUBLIC_TLS: T = [
  "Public TLS scans use ports 443, 8443, 465, 636, 853, 993 and 995, take at most 25 seconds and are limited to 10 per minute per IP. Only the host name leaves the browser.",
  "ការស្កេន TLS សាធារណៈប្រើ port 443, 8443, 465, 636, 853, 993 និង 995 ប្រើពេលយ៉ាងច្រើន 25 វិនាទី ហើយកំណត់ 10 ក្នុងមួយនាទីក្នុងមួយ IP។ មានតែឈ្មោះ host ទេដែលចេញពីកម្មវិធីរុករក។",
];
const PUBLIC_DNS: T = [
  "Public DNS lookups take at most 10 seconds and are limited to 30 per minute per IP. Only the host name and the record types leave the browser.",
  "ការស្វែងរក DNS សាធារណៈប្រើពេលយ៉ាងច្រើន 10 វិនាទី ហើយកំណត់ 30 ក្នុងមួយនាទីក្នុងមួយ IP។ មានតែឈ្មោះ host និងប្រភេទ record ទេដែលចេញពីកម្មវិធីរុករក។",
];
const SCAN_ERRORS: DocSpec["errors"] = [
  [
    ["`TARGET_NOT_ALLOWED` (403) in public mode", "`TARGET_NOT_ALLOWED` (403) ក្នុងរបៀប public"],
    [
      "The address is localhost, a private, link-local, CGNAT, multicast or cloud-metadata address, or resolves to one (also after a redirect). This is the SSRF protection and cannot be turned off.",
      "អាសយដ្ឋានជា localhost, private, link-local, CGNAT, multicast ឬ cloud-metadata ឬ resolve ទៅមួយក្នុងចំណោមនោះ (ក៏ក្រោយ redirect ដែរ)។ នេះជាការការពារ SSRF ហើយមិនអាចបិទបានទេ។",
    ],
    [
      "Switch to Local project mode, run the shown command on your machine, and paste the result.",
      "ប្តូរទៅរបៀប Local project ដំណើរការ command ដែលបង្ហាញលើម៉ាស៊ីនរបស់អ្នក ហើយបិទភ្ជាប់លទ្ធផល។",
    ],
  ],
  [
    ["`RATE_LIMITED` (429) or `SCAN_BUSY` (503)", "`RATE_LIMITED` (429) ឬ `SCAN_BUSY` (503)"],
    ["Too many scans from your IP in a minute, or the scanner is at capacity.", "ការស្កេនពី IP របស់អ្នកច្រើនពេកក្នុងមួយនាទី ឬម៉ាស៊ីនស្កេនពេញសមត្ថភាព។"],
    [
      "Wait a minute and retry; or use Local project mode, which has no limit.",
      "រង់ចាំមួយនាទី ហើយសាកល្បងម្តងទៀត; ឬប្រើរបៀប Local project ដែលគ្មានដែនកំណត់។",
    ],
  ],
];
/** Security notes of every public-or-local tool. */
const SEC_NET: DocSpec["security"] = [SSRF_NOTE[0], SSRF_NOTE[1]];
const LOCAL_NOTE: T = [
  "Local project mode needs no network access from this site. Redact tokens from pasted output (`Authorization`, `Set-Cookie` values) before you share a report.",
  "របៀប Local project មិនត្រូវការ network ពីគេហទំព័រនេះទេ។ លុប token ពីលទ្ធផលដែលបានបិទភ្ជាប់ (`Authorization` តម្លៃ `Set-Cookie`) មុនចែករំលែករបាយការណ៍។",
];
const localVerify = (): DocSpec["verify"] => LOCAL_CURL.map(([label, cmd]) => [label, cmd]);

const specs: DocSpec[] = [
  // ------------------------------------------------------------------------------------------------ website availability
  {
    slug: "nginx-website-availability-checker",
    overview: [
      "Requests a website once and tells you whether it is up: the final HTTP status after redirects, the number of redirects, the time (DNS, connect, TLS, first byte, total) and whether it is slower than your limit or answers something other than the status you expect.",
      "ស្នើគេហទំព័រមួយដង ហើយប្រាប់ថាតើវាដំណើរការឬអត់៖ HTTP status ចុងក្រោយក្រោយ redirect ចំនួន redirect ពេលវេលា (DNS, connect, TLS, byte ដំបូង សរុប) និងថាតើវាយឺតជាងដែនកំណត់របស់អ្នក ឬឆ្លើយអ្វីផ្សេងពី status ដែលអ្នករំពឹង។",
    ],
    purpose: [
      '"The site is down" can mean DNS, a closed port, a TLS error, a `502` from nginx or a slow backend. The checker separates these causes with a status class and timing breakdown and names the nginx directive that usually fixes each.',
      '"គេហទំព័រដាច់" អាចមានន័យថា DNS port បិទ កំហុស TLS `502` ពី nginx ឬ backend យឺត។ ឧបករណ៍ពិនិត្យបំបែកមូលហេតុទាំងនេះដោយថ្នាក់ status និងការបំបែកពេលវេលា ហើយដាក់ឈ្មោះ directive របស់ nginx ដែលជាទូទៅដោះស្រាយនីមួយៗ។',
    ],
    whenToUse: [
      "Use it right after a deployment or reload, from a monitoring runbook, or when a customer says the site is broken and you want an outside view in seconds.",
      "ប្រើភ្លាមៗក្រោយ deploy ឬ reload ពី runbook ត្រួតពិនិត្យ ឬពេលអតិថិជននិយាយថាគេហទំព័រខូច ហើយអ្នកចង់បានទស្សនៈពីខាងក្រៅក្នុងរយៈពេលពីរបីវិនាទី។",
    ],
    steps: [
      [
        "Enter the address and keep Public website mode; set the slow limit (`slowMs`) and the status you expect (`expectStatus`, 200 for a normal page, 301 if you test a redirect domain).",
        "បញ្ចូលអាសយដ្ឋាន ហើយទុករបៀប Public website; កំណត់ដែនកំណត់យឺត (`slowMs`) និង status ដែលអ្នករំពឹង (`expectStatus` 200 សម្រាប់ទំព័រធម្មតា 301 បើអ្នកសាកល្បងដែន redirect)។",
      ],
      [
        "Run it. Read the status line first, then the timing table: a large DNS time means resolver or TTL problems, large TLS time means a slow handshake, large first byte means a slow backend.",
        "ដំណើរការ។ អានបន្ទាត់ status មុន បន្ទាប់មកតារាងពេលវេលា៖ ពេល DNS ធំមានន័យថាបញ្ហា resolver ឬ TTL ពេល TLS ធំមានន័យថា handshake យឺត ពេល byte ដំបូងធំមានន័យថា backend យឺត។",
      ],
      [
        "For an internal site switch to Local project mode, run the `curl -w` command from the tool on your machine and paste the output.",
        "សម្រាប់គេហទំព័រផ្ទៃក្នុង ប្តូរទៅរបៀប Local project ដំណើរការ command `curl -w` ពីឧបករណ៍លើម៉ាស៊ីនរបស់អ្នក ហើយបិទភ្ជាប់លទ្ធផល។",
      ],
    ],
    options: [
      ...net(
        [
          "Public mode: URL or host name to test; localhost and private addresses are refused.",
          "របៀប public៖ URL ឬឈ្មោះ host ដែលត្រូវសាកល្បង; localhost និងអាសយដ្ឋានឯកជនត្រូវបានបដិសេធ។",
        ],
        [
          "Local mode: output of `curl -sSLv -o /dev/null -w 'code=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}' URL`.",
          "របៀប local៖ លទ្ធផលនៃ `curl -sSLv -o /dev/null -w 'code=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}' URL`។",
        ],
      ),
      [
        "slowMs",
        [
          "A response slower than this many milliseconds produces the SLOW finding (100 to 30000).",
          "ចម្លើយយឺតជាងចំនួនមិល្លីវិនាទីនេះបង្កើតការរកឃើញ SLOW (100 ដល់ 30000)។",
        ],
        "1500",
        ["100-30000"],
      ],
      [
        "expectStatus",
        [
          "The final status that counts as success (100 to 599); anything else raises STATUS_UNEXPECTED.",
          "status ចុងក្រោយដែលរាប់ជាជោគជ័យ (100 ដល់ 599); អ្វីផ្សេងបង្កើត STATUS_UNEXPECTED។",
        ],
        "200",
        ["100-599"],
      ],
    ],
    basic: [
      ex(
        ["Local mode: the curl command and its output", "របៀប local៖ command curl និងលទ្ធផលរបស់វា"],
        `curl -sSLv -o /dev/null -w '\\ncode=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}\\n' 'http://localhost:8080/' 2>&1 | tail -n 1`,
        {
          lang: "bash",
          output: "code=200 dns=0.001 connect=0.001 tls=0.000 ttfb=0.012 total=0.013",
          description: [
            "Paste the last line (or the whole output) into the input box.",
            "បិទភ្ជាប់បន្ទាត់ចុងក្រោយ (ឬលទ្ធផលទាំងមូល) ទៅក្នុងប្រអប់ input។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Serve a health endpoint that the checker and load balancers can use", "បម្រើ endpoint សុខភាពដែលឧបករណ៍ពិនិត្យ និង load balancer ប្រើបាន"],
        `server {
    listen 80;
    server_name example.com;

    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\\n";
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_connect_timeout 3s;
        proxy_read_timeout 30s;
    }
}`,
        {
          description: [
            "A cheap endpoint answered by nginx itself shows whether nginx is up even if the backend is down; check `/` as well for the whole chain.",
            "endpoint ថោកដែលឆ្លើយដោយ nginx ខ្លួនវាផ្ទាល់ បង្ហាញថា nginx ដំណើរការឬអត់ ទោះ backend ដាច់; ពិនិត្យ `/` ផងដែរសម្រាប់ខ្សែសង្វាក់ទាំងមូល។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Smoke test after every deploy: expect `200` and a response below 1.5 s.",
        "smoke test ក្រោយ deploy ទាំងអស់៖ រំពឹង `200` និងចម្លើយក្រោម 1.5 s។",
      ],
      [
        "Check that an old domain answers `301` to the new one (`expectStatus` 301).",
        "ពិនិត្យថាដែនចាស់ឆ្លើយ `301` ទៅដែនថ្មី (`expectStatus` 301)។",
      ],
      [
        "Tell a DNS problem (NO_STATUS, no timing) from an application problem (`502`).",
        "ញែកបញ្ហា DNS (NO_STATUS គ្មានពេលវេលា) ពីបញ្ហាកម្មវិធី (`502`)។",
      ],
    ],
    practices: [
      [
        "Test the exact public URL that users type, including `www` and `http://`.",
        "សាកល្បង URL សាធារណៈពិតប្រាកដដែលអ្នកប្រើវាយ រួមទាំង `www` និង `http://`។",
      ],
      [
        "Run it from outside your network; the scanner is outside, which is the point.",
        "ដំណើរការពីខាងក្រៅបណ្តាញរបស់អ្នក; ម៉ាស៊ីនស្កេនស្ថិតនៅខាងក្រៅ ដែលជាចំណុចសំខាន់។",
      ],
      ["Do not treat one slow sample as a trend: repeat three times.", "កុំចាត់ទុកគំរូយឺតមួយជានិន្នាការ៖ ធ្វើម្តងទៀតបីដង។"],
    ],
    errors: [
      [
        ["NO_STATUS: no HTTP status", "NO_STATUS៖ គ្មាន HTTP status"],
        [
          "DNS failure, connection refused or timeout, or a TLS error before any HTTP answer.",
          "DNS បរាជ័យ តភ្ជាប់ត្រូវបានបដិសេធ ឬ timeout ឬកំហុស TLS មុនចម្លើយ HTTP។",
        ],
        [
          "Run the DNS Lookup, TLS Protocol Checker and `ss -ltnp` on the server to find the failing layer.",
          "ដំណើរការ DNS Lookup, TLS Protocol Checker និង `ss -ltnp` លើម៉ាស៊ីនមេដើម្បីរកស្រទាប់ដែលបរាជ័យ។",
        ],
      ],
      [
        ["DOWN_5XX: `502`, `503` or `504`", "DOWN_5XX៖ `502`, `503` ឬ `504`"],
        ["nginx answers but the backend refuses, is overloaded or times out.", "nginx ឆ្លើយ ប៉ុន្តែ backend បដិសេធ លើសបន្ទុក ឬ timeout។"],
        [
          "Read `/var/log/nginx/error.log` (Error Log Analyzer); check the `upstream` address, `proxy_connect_timeout` and `proxy_read_timeout`.",
          "អាន `/var/log/nginx/error.log` (Error Log Analyzer); ពិនិត្យអាសយដ្ឋាន `upstream` `proxy_connect_timeout` និង `proxy_read_timeout`។",
        ],
      ],
      [
        ["SLOW: slower than `slowMs`", "SLOW៖ យឺតជាង `slowMs`"],
        [
          "Cold cache, slow backend, large uncompressed response or a distant server.",
          "cache ត្រជាក់ backend យឺត ចម្លើយធំមិនបង្ហាប់ ឬម៉ាស៊ីនមេនៅឆ្ងាយ។",
        ],
        [
          "Check the timing columns; enable `gzip` and caching (Proxy Cache Generator); measure `$upstream_response_time` in the log.",
          "ពិនិត្យជួរពេលវេលា; បើក `gzip` និង caching (Proxy Cache Generator); វាស់ `$upstream_response_time` ក្នុង log។",
        ],
      ],
      [
        ["MANY_REDIRECTS", "MANY_REDIRECTS"],
        [
          "More than a few redirects before the final page, often `http` to `https` to `www` in three steps.",
          "redirect ច្រើនជាងពីរបីមុនទំព័រចុងក្រោយ ជាញឹកញាប់ `http` ទៅ `https` ទៅ `www` ក្នុងបីជំហាន។",
        ],
        [
          "Redirect straight to the final URL with one `return 301 https://www.example.com$request_uri;`.",
          "redirect ត្រង់ទៅ URL ចុងក្រោយដោយ `return 301 https://www.example.com$request_uri;` មួយ។",
        ],
      ],
    ],
    security: [...SEC_NET, LOCAL_NOTE],
    limitations: [PUBLIC_HTTP],
    verify: [
      [
        ["Same check with curl", "ការពិនិត្យដូចគ្នាដោយ curl"],
        "curl -sS -o /dev/null -L -w 'code=%{http_code} redirects=%{num_redirects} total=%{time_total}\\n' https://example.com/",
      ],
      ...(localVerify() ?? []),
    ],
    links: [
      [
        ["RFC 9110: HTTP semantics (status codes)", "RFC 9110: HTTP semantics (status codes)"],
        "https://www.rfc-editor.org/rfc/rfc9110#name-status-codes",
      ],
      [["curl: -w write-out variables", "curl: -w write-out variables"], "https://curl.se/docs/manpage.html#-w"],
    ],
    related: [
      "nginx-http-header-checker",
      "nginx-http-redirect-checker",
      "nginx-tls-protocol-checker",
      "nginx-dns-lookup",
      "nginx-error-troubleshooter",
    ],
  },
  // ------------------------------------------------------------------------------------------------ header checker
  {
    slug: "nginx-http-header-checker",
    overview: [
      "Fetches the response headers of a URL (`HEAD` or `GET`) and checks them for problems: duplicated headers, deprecated or badly named headers, underscores that nginx drops, a missing `Content-Type` or `Date`, and headers that are very large. It lists every header so you can read the whole response.",
      "ទាញ response header នៃ URL (`HEAD` ឬ `GET`) ហើយពិនិត្យរកបញ្ហា៖ header ស្ទួន header ដែលលែងប្រើ ឬឈ្មោះមិនល្អ underscore ដែល nginx ទម្លាក់ `Content-Type` ឬ `Date` ដែលបាត់ និង header ធំខ្លាំង។ វារាយ header ទាំងអស់ ដូច្នេះអ្នកអានចម្លើយទាំងមូលបាន។",
    ],
    purpose: [
      "Most proxy, cache and CORS bugs are header bugs. Seeing the exact headers a client gets (after nginx `add_header` and `proxy_hide_header`) shows duplicates created by both nginx and the application and headers that never arrive.",
      "កំហុស proxy, cache និង CORS ភាគច្រើនគឺជាកំហុស header។ ការឃើញ header ពិតប្រាកដដែល client ទទួល (ក្រោយ `add_header` និង `proxy_hide_header` របស់ nginx) បង្ហាញការស្ទួនដែលបង្កើតដោយទាំង nginx និងកម្មវិធី និង header ដែលមិនដែលមកដល់។",
    ],
    whenToUse: [
      "Use it when a header you set in nginx does not show up, when a header appears twice, or before you work on caching, CORS or security headers.",
      "ប្រើពេល header ដែលអ្នកកំណត់ក្នុង nginx មិនបង្ហាញ ពេល header លេចពីរដង ឬមុនធ្វើការលើ caching, CORS ឬ security header។",
    ],
    steps: [
      [
        "Enter the URL; choose `HEAD` (fast, no body) or `GET` when the server answers `HEAD` differently (some backends return `405`).",
        "បញ្ចូល URL; ជ្រើស `HEAD` (លឿន គ្មាន body) ឬ `GET` ពេលម៉ាស៊ីនមេឆ្លើយ `HEAD` ខុស (backend ខ្លះត្រឡប់ `405`)។",
      ],
      ["Read the findings (duplicates, deprecated names) and the header table.", "អានការរកឃើញ (ស្ទួន ឈ្មោះលែងប្រើ) និងតារាង header។"],
      [
        "Compare with the nginx config: `add_header` only applies on certain status codes unless `always` is added.",
        "ប្រៀបធៀបជាមួយ config nginx៖ `add_header` ដំណើរការតែលើ status code ខ្លះ លុះត្រាតែបន្ថែម `always`។",
      ],
    ],
    options: [
      ...net(
        ["Public mode: URL to fetch.", "របៀប public៖ URL ដែលត្រូវទាញ។"],
        [
          "Local mode: the output of `curl -sSI URL` (or `curl -v`); several responses (redirect chain) are accepted.",
          "របៀប local៖ លទ្ធផលនៃ `curl -sSI URL` (ឬ `curl -v`); ចម្លើយច្រើន (ខ្សែ redirect) ត្រូវបានទទួល។",
        ],
      ),
      [
        "method",
        [
          "`HEAD` returns headers only; `GET` downloads the body too and is closer to a browser.",
          "`HEAD` ត្រឡប់តែ header; `GET` ទាញ body ផងដែរ ហើយជិតកម្មវិធីរុករកជាង។",
        ],
        "HEAD",
        ["HEAD", "GET"],
      ],
    ],
    directives: ["add_header", "proxy_hide_header", "underscores_in_headers", "ignore_invalid_headers"],
    basic: [
      ex(["Headers from a local server", "header ពីម៉ាស៊ីនមេ local"], "curl -sSI http://localhost:8080/", {
        lang: "bash",
        output:
          'HTTP/1.1 200 OK\nServer: nginx/1.26.2\nDate: Tue, 23 Dec 2026 02:10:11 GMT\nContent-Type: text/html\nContent-Length: 615\nETag: "6580a1b2-267"',
      }),
    ],
    advanced: [
      ex(
        ["Headers that always arrive, without duplicates", "header ដែលមកដល់ជានិច្ច ដោយគ្មានការស្ទួន"],
        `location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_hide_header X-Powered-By;
    proxy_hide_header X-Frame-Options;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
}`,
        {
          description: [
            "`proxy_hide_header` removes the application's copy so `add_header` does not create a duplicate. `always` adds the header to error responses too.",
            "`proxy_hide_header` ដកច្បាប់ចម្លងរបស់កម្មវិធីដើម្បីឲ្យ `add_header` មិនបង្កើតការស្ទួន។ `always` បន្ថែម header ទៅចម្លើយកំហុសផងដែរ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Find out that `X-Frame-Options` is sent twice with different values.", "រកឃើញថា `X-Frame-Options` ត្រូវបានផ្ញើពីរដងជាមួយតម្លៃខុសគ្នា។"],
      [
        "Discover that `my_header` (with an underscore) never reaches nginx because of `ignore_invalid_headers` and `underscores_in_headers off`.",
        "រកឃើញថា `my_header` (ជាមួយ underscore) មិនដែលដល់ nginx ដោយសារ `ignore_invalid_headers` និង `underscores_in_headers off`។",
      ],
    ],
    practices: [
      [
        "Prefer dashes in header names; use `underscores_in_headers on` only for old clients you control.",
        "ពេញចិត្តដាច់ក្នុងឈ្មោះ header; ប្រើ `underscores_in_headers on` សម្រាប់ client ចាស់ដែលអ្នកគ្រប់គ្រងតែប៉ុណ្ណោះ។",
      ],
      ["Set each header in exactly one place (nginx or application).", "កំណត់ header នីមួយៗក្នុងកន្លែងតែមួយ (nginx ឬកម្មវិធី)។"],
    ],
    errors: [
      [
        ["HDR_DUPLICATE: a header appears twice", "HDR_DUPLICATE៖ header លេចពីរដង"],
        [
          "Both nginx and the backend set it, or `add_header` is repeated in nested blocks (inheritance).",
          "ទាំង nginx និង backend កំណត់វា ឬ `add_header` ត្រូវបានធ្វើម្តងទៀតក្នុង block ដែលដាក់ក្នុងគ្នា (inheritance)។",
        ],
        [
          "Use `proxy_hide_header` for the backend copy and set it once in nginx.",
          "ប្រើ `proxy_hide_header` សម្រាប់ច្បាប់ចម្លងរបស់ backend ហើយកំណត់វាម្តងក្នុង nginx។",
        ],
      ],
      [
        ["HDR_UNDERSCORE: header name with `_`", "HDR_UNDERSCORE៖ ឈ្មោះ header មាន `_`"],
        ["nginx ignores request headers with underscores by default.", "nginx មិនអើពើ request header ដែលមាន underscore តាមលំនាំដើម។"],
        [
          "Rename the header to use `-`, or add `underscores_in_headers on;`.",
          "ប្តូរឈ្មោះ header ឲ្យប្រើ `-` ឬបន្ថែម `underscores_in_headers on;`។",
        ],
      ],
      [
        ["HDR_NO_CONTENT_TYPE / HDR_BIG", "HDR_NO_CONTENT_TYPE / HDR_BIG"],
        [
          "No `Content-Type` makes browsers guess the type; very large headers (cookies) can cause `400` or `502` through small buffers.",
          "គ្មាន `Content-Type` ធ្វើឲ្យកម្មវិធីរុករកទាយប្រភេទ; header ធំខ្លាំង (cookie) អាចបង្កើត `400` ឬ `502` តាម buffer តូច។",
        ],
        [
          "Set `default_type` or `types`; raise `large_client_header_buffers` / `proxy_buffer_size` only after reducing cookies.",
          "កំណត់ `default_type` ឬ `types`; បង្កើន `large_client_header_buffers` / `proxy_buffer_size` តែក្រោយកាត់បន្ថយ cookie។",
        ],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Headers like `Server`, `X-Powered-By` and `Via` reveal software: hide them (`server_tokens off`).",
        "header ដូច `Server`, `X-Powered-By` និង `Via` បង្ហាញកម្មវិធី៖ លាក់វា (`server_tokens off`)។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [PUBLIC_HTTP],
    verify: [
      ...(localVerify() ?? []),
      [
        ["All headers with the real browser-like request", "header ទាំងអស់ជាមួយសំណើដូចកម្មវិធីរុករក"],
        "curl -sS -D - -o /dev/null -H 'Accept-Encoding: gzip, br' https://example.com/",
      ],
    ],
    links: [
      [["RFC 9110: Fields (headers)", "RFC 9110: Fields (headers)"], "https://www.rfc-editor.org/rfc/rfc9110#name-fields"],
      [["Module ngx_http_headers_module", "Module ngx_http_headers_module"], `${NGINX_ORG}http/ngx_http_headers_module.html`],
    ],
    related: [
      "nginx-http-response-checker",
      "nginx-cache-header-checker",
      "nginx-security-headers-scanner",
      "nginx-cors-header-tester",
      "nginx-security-headers-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ response checker
  {
    slug: "nginx-http-response-checker",
    overview: [
      "Reads one HTTP response completely: status code with its meaning, protocol, server, content type and charset, content length, the first kilobyte of the body, and consistency checks such as a missing charset or a `Content-Length` that does not match the body.",
      "អានចម្លើយ HTTP មួយទាំងស្រុង៖ status code ជាមួយអត្ថន័យរបស់វា protocol server content type និង charset content length body មួយគីឡូបៃដំបូង និងការពិនិត្យភាពស៊ីសង្វាក់ ដូចជា charset ដែលបាត់ ឬ `Content-Length` ដែលមិនត្រូវនឹង body។",
    ],
    purpose: [
      "An error page, a login redirect and the real page can all look alike in a browser. This tool shows the raw answer, which proves whether nginx, the backend or a CDN produced it (the body of an nginx error page contains `nginx`).",
      "ទំព័រកំហុស ការ redirect ចូលគណនី និងទំព័រពិតអាចមើលទៅដូចគ្នាក្នុងកម្មវិធីរុករក។ ឧបករណ៍នេះបង្ហាញចម្លើយឆៅ ដែលបញ្ជាក់ថា nginx, backend ឬ CDN បង្កើតវា (body នៃទំព័រកំហុស nginx មានពាក្យ `nginx`)។",
    ],
    whenToUse: [
      "Use it when users see a blank or strange page, to know which layer answers, or to check the charset and length of a response.",
      "ប្រើពេលអ្នកប្រើឃើញទំព័រទទេ ឬចម្លែក ដើម្បីដឹងថាស្រទាប់ណាឆ្លើយ ឬដើម្បីពិនិត្យ charset និងប្រវែងនៃចម្លើយ។",
    ],
    steps: [
      [
        'Enter the URL and keep "Show the first 1 KB of the body" on in public mode.',
        'បញ្ចូល URL ហើយទុក "Show the first 1 KB of the body" បើកក្នុងរបៀប public។',
      ],
      [
        "Read the status line and the body excerpt: `<center>nginx</center>` means nginx generated the page.",
        "អានបន្ទាត់ status និងសម្រង់ body៖ `<center>nginx</center>` មានន័យថា nginx បង្កើតទំព័រ។",
      ],
      ["Fix the reported content-type, charset or length findings.", "ជួសជុលការរកឃើញ content-type, charset ឬប្រវែងដែលបានរាយការណ៍។"],
    ],
    options: [
      ...net(
        ["Public mode: URL to request.", "របៀប public៖ URL ដែលត្រូវស្នើ។"],
        ["Local mode: the output of `curl -sSi URL` or `curl -sSI URL`.", "របៀប local៖ លទ្ធផលនៃ `curl -sSi URL` ឬ `curl -sSI URL`។"],
      ),
      [
        "includeBody",
        [
          "Public mode: show the first 1 KB of the body (HTML is shown as text, never rendered).",
          "របៀប public៖ បង្ហាញ 1 KB ដំបូងនៃ body (HTML បង្ហាញជាអក្សរ មិនដែល render)។",
        ],
        "true",
      ],
    ],
    directives: ["default_type", "error_page", "return"],
    basic: [
      ex(["Which layer answered a 502", "ស្រទាប់ណាឆ្លើយ 502"], "curl -sSi http://localhost:8080/api | head -n 15", {
        lang: "bash",
        output:
          "HTTP/1.1 502 Bad Gateway\nServer: nginx/1.26.2\nContent-Type: text/html\nContent-Length: 157\n\n<html>\n<head><title>502 Bad Gateway</title></head>\n<body>\n<center><h1>502 Bad Gateway</h1></center>\n<hr><center>nginx/1.26.2</center>",
      }),
    ],
    advanced: [
      ex(
        ["Branded error pages without leaking the version", "ទំព័រកំហុសដែលមានម៉ាកដោយមិនបង្ហាញកំណែ"],
        `error_page 502 503 504 /50x.html;
server_tokens off;

location = /50x.html {
    root /usr/share/nginx/html;
    internal;
}`,
        {
          description: [
            "`internal` makes the page unreachable by direct URL; the body then shows no `nginx/1.x.y` signature.",
            "`internal` ធ្វើឲ្យទំព័រមិនអាចចូលដោយ URL ផ្ទាល់ ហើយ body មិនបង្ហាញហត្ថលេខា `nginx/1.x.y`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Prove that a `404` comes from the application, not from nginx (no nginx signature in the body).",
        "បង្ហាញថា `404` មកពីកម្មវិធី មិនមែនពី nginx (គ្មានហត្ថលេខា nginx ក្នុង body)។",
      ],
      [
        "Find a `Content-Length` that disagrees with the body after a `sub_filter` or gzip change.",
        "រក `Content-Length` ដែលមិនស្របនឹង body ក្រោយការផ្លាស់ប្តូរ `sub_filter` ឬ gzip។",
      ],
    ],
    practices: [
      [
        "Check the body of error pages: do not show stack traces or internal addresses.",
        "ពិនិត្យ body នៃទំព័រកំហុស៖ កុំបង្ហាញ stack trace ឬអាសយដ្ឋានផ្ទៃក្នុង។",
      ],
      ["Always send `charset` for text types (`charset utf-8;`).", "ផ្ញើ `charset` ជានិច្ចសម្រាប់ប្រភេទអក្សរ (`charset utf-8;`)។"],
    ],
    errors: [
      [
        ["NO_CONTENT_TYPE", "NO_CONTENT_TYPE"],
        ["The response has a body but no `Content-Type`.", "ចម្លើយមាន body ប៉ុន្តែគ្មាន `Content-Type`។"],
        [
          "Make sure the file extension is in `mime.types` or set `default_type`.",
          "ប្រាកដថាផ្នែកបន្ថែមឯកសារនៅក្នុង `mime.types` ឬកំណត់ `default_type`។",
        ],
      ],
      [
        ["NO_CHARSET: text without charset", "NO_CHARSET៖ អក្សរដែលគ្មាន charset"],
        [
          "Browsers guess the encoding; Khmer or accented text can show as mojibake.",
          "កម្មវិធីរុករកទាយការអ៊ិនកូដ; អក្សរខ្មែរ ឬអក្សរមានសញ្ញាអាចបង្ហាញជា mojibake។",
        ],
        [
          "Add `charset utf-8;` or `Content-Type: text/html; charset=utf-8`.",
          "បន្ថែម `charset utf-8;` ឬ `Content-Type: text/html; charset=utf-8`។",
        ],
      ],
      [
        ["LENGTH_MISMATCH", "LENGTH_MISMATCH"],
        [
          "`Content-Length` differs from the received body: an upstream proxy, `sub_filter` or compression changed the body.",
          "`Content-Length` ខុសពី body ដែលទទួល៖ proxy ខាងលើ `sub_filter` ឬការបង្ហាប់ផ្លាស់ប្តូរ body។",
        ],
        [
          "Let nginx compute the length (do not copy `Content-Length` from the backend manually); use chunked transfer.",
          "ឲ្យ nginx គណនាប្រវែង (កុំចម្លង `Content-Length` ពី backend ដោយដៃ); ប្រើ chunked transfer។",
        ],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "The body excerpt is shown as plain text and never executed. Error pages that echo input can leak data: check them.",
        "សម្រង់ body ត្រូវបានបង្ហាញជាអក្សរធម្មតា ហើយមិនដែលត្រូវបានប្រតិបត្តិ។ ទំព័រកំហុសដែលបន្តរ input អាចលេចធ្លាយទិន្នន័យ៖ ពិនិត្យវា។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [
      PUBLIC_HTTP,
      [
        "The body is read up to 1 KB for display; the length check compares the received size with `Content-Length` only for small bodies.",
        "body ត្រូវបានអានរហូតដល់ 1 KB សម្រាប់ការបង្ហាញ; ការពិនិត្យប្រវែងប្រៀបធៀបទំហំដែលទទួលជាមួយ `Content-Length` សម្រាប់ body តូចតែប៉ុណ្ណោះ។",
      ],
    ],
    verify: [
      [
        ["Status, type and size only", "status ប្រភេទ និងទំហំតែប៉ុណ្ណោះ"],
        "curl -sS -o /dev/null -w 'code=%{http_code} type=%{content_type} size=%{size_download}\\n' https://example.com/",
      ],
      ...(localVerify() ?? []),
    ],
    links: [
      [
        ["RFC 9110: Content-Type and status codes", "RFC 9110: Content-Type និង status code"],
        "https://www.rfc-editor.org/rfc/rfc9110#name-content-type",
      ],
      [["charset directive", "directive charset"], `${NGINX_ORG}http/ngx_http_charset_module.html#charset`],
    ],
    related: [
      "nginx-http-header-checker",
      "nginx-mime-type-checker",
      "nginx-http-status-code-analyzer",
      "nginx-website-availability-checker",
      "nginx-error-troubleshooter",
    ],
  },
  // ------------------------------------------------------------------------------------------------ redirect checker
  {
    slug: "nginx-http-redirect-checker",
    overview: [
      "Follows the redirect chain of a URL hop by hop (up to 5 in public mode) and shows each status, `Location` and protocol. It flags long chains, loops, temporary redirects used for HTTP to HTTPS, HTTPS downgrades, a final page that is still plain HTTP, redirects without `Location` and a chain that ends without a final answer.",
      "តាមខ្សែ redirect នៃ URL មួយជំហានម្តងៗ (រហូតដល់ 5 ក្នុងរបៀប public) ហើយបង្ហាញ status, `Location` និង protocol នីមួយៗ។ វាសម្គាល់ខ្សែវែង loop redirect បណ្តោះអាសន្នដែលប្រើសម្រាប់ HTTP ទៅ HTTPS ការថយក្រោយ HTTPS ទំព័រចុងក្រោយដែលនៅតែជា HTTP ធម្មតា redirect ដែលគ្មាន `Location` និងខ្សែដែលបញ្ចប់ដោយគ្មានចម្លើយចុងក្រោយ។",
    ],
    purpose: [
      'Redirects cost a round trip each, lose search ranking when temporary and create loops when `http` and `https` rules fight. Seeing the whole chain explains why a site is slow to start or why a browser says "too many redirects".',
      'redirect ចំណាយ round trip មួយក្នុងមួយ បាត់ចំណាត់ថ្នាក់ស្វែងរកពេលបណ្តោះអាសន្ន ហើយបង្កើត loop ពេលច្បាប់ `http` និង `https` ប្រយុទ្ធគ្នា។ ការឃើញខ្សែទាំងមូលពន្យល់ថាហេតុអ្វីគេហទំព័រចាប់ផ្តើមយឺត ឬហេតុអ្វីកម្មវិធីរុករកនិយាយថា "too many redirects"។',
    ],
    whenToUse: [
      "Use it after you create an HTTP to HTTPS, `www` or domain redirect, when moving a site, or when a browser reports `ERR_TOO_MANY_REDIRECTS`.",
      "ប្រើក្រោយអ្នកបង្កើត redirect HTTP ទៅ HTTPS, `www` ឬដែន ពេលផ្លាស់ទីគេហទំព័រ ឬពេលកម្មវិធីរុករករាយការណ៍ `ERR_TOO_MANY_REDIRECTS`។",
    ],
    steps: [
      [
        "Enter the starting URL, normally `http://example.com/` (not the final `https` page).",
        "បញ្ចូល URL ចាប់ផ្តើម ជាទូទៅ `http://example.com/` (មិនមែនទំព័រ `https` ចុងក្រោយ)។",
      ],
      [
        "Check that the chain has one hop: `http://example.com` -> `https://www.example.com` with `301`.",
        "ពិនិត្យថាខ្សែមានមួយជំហាន៖ `http://example.com` -> `https://www.example.com` ជាមួយ `301`។",
      ],
      [
        "Fix the findings with `return 301` rules in the right `server` blocks and test again.",
        "ជួសជុលការរកឃើញដោយច្បាប់ `return 301` ក្នុង block `server` ត្រឹមត្រូវ ហើយសាកល្បងម្តងទៀត។",
      ],
    ],
    options: net(
      ["Public mode: first URL of the chain. Up to 5 hops are followed.", "របៀប public៖ URL ដំបូងនៃខ្សែ។ តាមរហូតដល់ 5 ជំហាន។"],
      [
        "Local mode: the output of `curl -sSIL URL` (`-L` follows redirects and prints every response).",
        "របៀប local៖ លទ្ធផលនៃ `curl -sSIL URL` (`-L` តាម redirect ហើយបោះពុម្ពចម្លើយទាំងអស់)។",
      ],
      "http://example.com/",
    ),
    directives: ["return", "server_name", "listen"],
    basic: [
      ex(
        ["A clean one-hop redirect", "redirect មួយជំហានស្អាត"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://www.example.com$request_uri;
}

server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate /etc/ssl/example.crt;
    ssl_certificate_key /etc/ssl/example.key;
    return 301 https://www.example.com$request_uri;
}`,
        { output: "$ curl -sSIL http://example.com/\nHTTP/1.1 301 Moved Permanently\nLocation: https://www.example.com/\n\nHTTP/2 200" },
      ),
    ],
    advanced: [
      ex(
        ["Loop caused by a proxy that terminates TLS", "loop ដែលបណ្តាលដោយ proxy ដែលបញ្ចប់ TLS"],
        `server {
    listen 80;
    server_name example.com;

    # behind a load balancer that already speaks HTTPS to users
    if ($http_x_forwarded_proto = "http") {
        return 301 https://$host$request_uri;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
    }
}`,
        {
          description: [
            "Redirect on the forwarded protocol, not on `$scheme`, which is always `http` behind a TLS terminating proxy and would loop forever.",
            "redirect លើ protocol ដែលបានបញ្ជូនបន្ត មិនមែន `$scheme` ទេ ដែលជា `http` ជានិច្ចក្រោយ proxy ដែលបញ្ចប់ TLS ហើយនឹង loop មិនចេះចប់។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Verify the migration `old.com` -> `new.com` keeps paths (`$request_uri`).",
        "ផ្ទៀងផ្ទាត់ថាការធ្វើចំណាកស្រុក `old.com` -> `new.com` រក្សា path (`$request_uri`)។",
      ],
      ["Remove an unnecessary three-hop chain to cut 200 ms of start time.", "លុបខ្សែបីជំហានដែលមិនចាំបាច់ ដើម្បីកាត់ពេលចាប់ផ្តើម 200 ms។"],
    ],
    practices: [
      [
        "Use `301` (or `308` to keep the method) for permanent moves and `302`/`307` only while testing.",
        "ប្រើ `301` (ឬ `308` ដើម្បីរក្សា method) សម្រាប់ការផ្លាស់ទីអចិន្ត្រៃយ៍ ហើយ `302`/`307` តែពេលសាកល្បង។",
      ],
      [
        "Redirect to the final URL in one step and keep `$request_uri` so paths and queries survive.",
        "redirect ទៅ URL ចុងក្រោយក្នុងជំហានតែមួយ ហើយរក្សា `$request_uri` ដើម្បីឲ្យ path និង query នៅរស់។",
      ],
      ["Combine with HSTS only after the redirect works for every subdomain.", "ផ្សំជាមួយ HSTS តែក្រោយ redirect ដំណើរការសម្រាប់ subdomain ទាំងអស់។"],
    ],
    errors: [
      [
        ["REDIRECT_LOOP", "REDIRECT_LOOP"],
        [
          "A URL appears twice in the chain: two rules redirect to each other, or TLS is terminated by a proxy and nginx sees `http`.",
          "URL មួយលេចពីរដងក្នុងខ្សែ៖ ច្បាប់ពីររុញគ្នាទៅវិញទៅមក ឬ TLS ត្រូវបានបញ្ចប់ដោយ proxy ហើយ nginx ឃើញ `http`។",
        ],
        [
          "Redirect on `$http_x_forwarded_proto` behind a proxy, or remove the duplicate rule.",
          "redirect លើ `$http_x_forwarded_proto` ក្រោយ proxy ឬលុបច្បាប់ស្ទួន។",
        ],
      ],
      [
        ["TEMP_HTTPS_REDIRECT: `302` from http to https", "TEMP_HTTPS_REDIRECT៖ `302` ពី http ទៅ https"],
        ["`return 302` or `rewrite ... redirect;` was used.", "`return 302` ឬ `rewrite ... redirect;` ត្រូវបានប្រើ។"],
        ["Use `return 301`.", "ប្រើ `return 301`។"],
      ],
      [
        ["HTTPS_DOWNGRADE / NO_HTTPS", "HTTPS_DOWNGRADE / NO_HTTPS"],
        ["An HTTPS URL redirects to HTTP, or the final page is plain HTTP.", "URL HTTPS redirect ទៅ HTTP ឬទំព័រចុងក្រោយជា HTTP ធម្មតា។"],
        [
          "Check `Location` values in the application (absolute `http://` URLs) and set `proxy_redirect` or fix the app base URL.",
          "ពិនិត្យតម្លៃ `Location` ក្នុងកម្មវិធី (URL `http://` ដាច់ខាត) ហើយកំណត់ `proxy_redirect` ឬជួសជុល base URL របស់កម្មវិធី។",
        ],
      ],
      [
        ["REDIRECT_CHAIN: more than two hops", "REDIRECT_CHAIN៖ លើសពីពីរជំហាន"],
        ["Separate rules for `http`, `www` and trailing slash.", "ច្បាប់ដាច់ដោយឡែកសម្រាប់ `http`, `www` និង slash ចុង។"],
        ["Merge them: one `return 301` straight to the canonical URL.", "បញ្ចូលគ្នា៖ `return 301` មួយត្រង់ទៅ URL canonical។"],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "An open redirect (`return 301 $arg_url;`) lets attackers send users to phishing sites: never redirect to a value from the query string.",
        "open redirect (`return 301 $arg_url;`) អនុញ្ញាតឲ្យអ្នកវាយប្រហារបញ្ជូនអ្នកប្រើទៅគេហទំព័រ phishing៖ កុំ redirect ទៅតម្លៃពី query string ដាច់ខាត។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [PUBLIC_HTTP],
    verify: [
      [
        ["Follow the chain with curl", "តាមខ្សែដោយ curl"],
        "curl -sSIL -o /dev/null -w '%{url_effective} %{num_redirects} %{http_code}\\n' http://example.com/",
      ],
      [["Show every hop", "បង្ហាញគ្រប់ជំហាន"], "curl -sSIL http://example.com/ | grep -iE '^(HTTP|location)'"],
    ],
    links: [
      [["RFC 9110: Redirection 3xx", "RFC 9110: Redirection 3xx"], "https://www.rfc-editor.org/rfc/rfc9110#name-redirection-3xx"],
      [["HTTPS server configuration", "ការកំណត់ម៉ាស៊ីនមេ HTTPS"], `${NGINX_ORG}http/configuring_https_servers.html`],
    ],
    related: [
      "nginx-http-to-https-redirect-generator",
      "nginx-domain-redirect-generator",
      "nginx-url-redirect-generator",
      "nginx-hsts-generator",
      "nginx-website-availability-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ protocol checker
  {
    slug: "nginx-http-protocol-checker",
    overview: [
      "Tells which HTTP versions a site offers: HTTP/1.1, HTTP/2 (negotiated through ALPN) and HTTP/3 (advertised through the `Alt-Svc` header), together with the negotiated TLS version and the findings that follow: HTTP/2 off, HTTP/3 not advertised, an old TLS version.",
      "ប្រាប់ថាគេហទំព័រផ្តល់កំណែ HTTP ណាខ្លះ៖ HTTP/1.1, HTTP/2 (ចរចាតាម ALPN) និង HTTP/3 (ផ្សព្វផ្សាយតាម header `Alt-Svc`) រួមជាមួយកំណែ TLS ដែលបានចរចា និងការរកឃើញដែលតាមមក៖ HTTP/2 បិទ HTTP/3 មិនផ្សព្វផ្សាយ កំណែ TLS ចាស់។",
    ],
    purpose: [
      "HTTP/2 multiplexes many requests on one connection and compresses headers; HTTP/3 runs on QUIC (UDP) and avoids head-of-line blocking. Many servers still run only HTTP/1.1 because `http2` was never added to `listen`.",
      "HTTP/2 បញ្ជូនសំណើច្រើនលើការតភ្ជាប់មួយ ហើយបង្ហាប់ header; HTTP/3 ដំណើរការលើ QUIC (UDP) ហើយចៀសវាង head-of-line blocking។ ម៉ាស៊ីនមេជាច្រើននៅតែដំណើរការតែ HTTP/1.1 ព្រោះ `http2` មិនដែលត្រូវបានបន្ថែមទៅ `listen`។",
    ],
    whenToUse: [
      "Use it after you enable HTTP/2 or HTTP/3, before changing TLS settings, or to explain why a site loads many assets slowly.",
      "ប្រើក្រោយអ្នកបើក HTTP/2 ឬ HTTP/3 មុនផ្លាស់ប្តូរការកំណត់ TLS ឬដើម្បីពន្យល់ថាហេតុអ្វីគេហទំព័រផ្ទុក asset ច្រើនយឺត។",
    ],
    steps: [
      [
        "Enter an `https://` address (HTTP/2 and HTTP/3 need TLS in practice).",
        "បញ្ចូលអាសយដ្ឋាន `https://` (HTTP/2 និង HTTP/3 ត្រូវការ TLS ក្នុងការអនុវត្ត)។",
      ],
      ["Read the table: negotiated protocol, ALPN, `Alt-Svc`, TLS version.", "អានតារាង៖ protocol ដែលបានចរចា ALPN, `Alt-Svc`, កំណែ TLS។"],
      [
        "Enable what is missing with the HTTP/2 and HTTP/3 Config Generators, reload, and run it again.",
        "បើកអ្វីដែលបាត់ដោយ HTTP/2 និង HTTP/3 Config Generator reload ហើយដំណើរការម្តងទៀត។",
      ],
    ],
    options: net(
      ["Public mode: HTTPS URL to test.", "របៀប public៖ URL HTTPS ដែលត្រូវសាកល្បង។"],
      [
        "Local mode: output of `curl -sSI --http2 URL` or `curl -v --http2 URL` (shows `HTTP/2 200` and the ALPN line).",
        "របៀប local៖ លទ្ធផលនៃ `curl -sSI --http2 URL` ឬ `curl -v --http2 URL` (បង្ហាញ `HTTP/2 200` និងបន្ទាត់ ALPN)។",
      ],
    ),
    directives: ["listen", "http2", "http3", "ssl_protocols"],
    basic: [
      ex(
        ["HTTP/2 on TLS (nginx 1.25.1+)", "HTTP/2 លើ TLS (nginx 1.25.1+)"],
        `server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name example.com;
    ssl_certificate /etc/ssl/example.crt;
    ssl_certificate_key /etc/ssl/example.key;
    ssl_protocols TLSv1.2 TLSv1.3;
}`,
        { output: "$ curl -sSI --http2 https://example.com/ | head -n 1\nHTTP/2 200" },
      ),
    ],
    advanced: [
      ex(
        ["Advertise HTTP/3 (needs a QUIC-enabled build, 1.25+)", "ផ្សព្វផ្សាយ HTTP/3 (ត្រូវការ build ដែលមាន QUIC, 1.25+)"],
        `server {
    listen 443 ssl;
    listen 443 quic reuseport;
    http2 on;
    server_name example.com;
    ssl_certificate /etc/ssl/example.crt;
    ssl_certificate_key /etc/ssl/example.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    add_header Alt-Svc 'h3=":443"; ma=86400' always;
}`,
        {
          verify: false,
          description: [
            "Open UDP 443 in the firewall too. The checker only sees that `Alt-Svc` advertises h3; it does not open a QUIC connection.",
            "បើក UDP 443 ក្នុង firewall ផងដែរ។ ឧបករណ៍ពិនិត្យឃើញតែ `Alt-Svc` ផ្សព្វផ្សាយ h3; វាមិនបើកការតភ្ជាប់ QUIC ទេ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Confirm that HTTP/2 survives a migration to a new load balancer.", "បញ្ជាក់ថា HTTP/2 នៅរស់ក្រោយការធ្វើចំណាកស្រុកទៅ load balancer ថ្មី។"],
      [
        "Check that HTTP/3 is advertised before you measure its effect with the Request Traffic Analyzer.",
        "ពិនិត្យថា HTTP/3 ត្រូវបានផ្សព្វផ្សាយមុនវាស់ឥទ្ធិពលរបស់វាដោយ Request Traffic Analyzer។",
      ],
    ],
    practices: [
      [
        "Keep HTTP/1.1 working: some clients and health checks still need it.",
        "ទុក HTTP/1.1 ឲ្យដំណើរការ៖ client និង health check ខ្លះនៅត្រូវការវា។",
      ],
      [
        "Open UDP 443 before advertising `Alt-Svc`; an advertised but unreachable h3 makes browsers fall back after a delay.",
        "បើក UDP 443 មុនផ្សព្វផ្សាយ `Alt-Svc`; h3 ដែលផ្សព្វផ្សាយតែមិនអាចចូលដល់ធ្វើឲ្យកម្មវិធីរុករកថយក្រោយបន្ទាប់ពីពន្យារពេល។",
      ],
    ],
    errors: [
      [
        ["H2_OFF: the server answers HTTP/1.1 only", "H2_OFF៖ ម៉ាស៊ីនមេឆ្លើយតែ HTTP/1.1"],
        [
          "`http2` is missing from `listen` (nginx before 1.25.1) or `http2 on;` is missing (1.25.1+); or a proxy in front does not offer h2.",
          "ខ្វះ `http2` ក្នុង `listen` (nginx មុន 1.25.1) ឬខ្វះ `http2 on;` (1.25.1+); ឬ proxy ខាងមុខមិនផ្តល់ h2។",
        ],
        [
          "Add `http2 on;` in the server block (or `listen 443 ssl http2;` on old versions) and reload.",
          "បន្ថែម `http2 on;` ក្នុង block server (ឬ `listen 443 ssl http2;` លើកំណែចាស់) ហើយ reload។",
        ],
      ],
      [
        ["H3_OFF / H3_ADVERTISED", "H3_OFF / H3_ADVERTISED"],
        ["No `Alt-Svc` header with `h3`, or it is present but UDP is blocked.", "គ្មាន header `Alt-Svc` ជាមួយ `h3` ឬមានប៉ុន្តែ UDP ត្រូវបានទប់។"],
        [
          "Enable `listen 443 quic reuseport;`, send `Alt-Svc`, open UDP 443.",
          "បើក `listen 443 quic reuseport;` ផ្ញើ `Alt-Svc` បើក UDP 443។",
        ],
      ],
      [
        ["OLD_TLS", "OLD_TLS"],
        ["The connection negotiated TLS 1.0 or 1.1.", "ការតភ្ជាប់ចរចា TLS 1.0 ឬ 1.1។"],
        ["Set `ssl_protocols TLSv1.2 TLSv1.3;`.", "កំណត់ `ssl_protocols TLSv1.2 TLSv1.3;`។"],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Keep HTTP/2 limits (`http2_max_concurrent_streams`) at defaults or lower; old HTTP/2 implementations were affected by the Rapid Reset attack (CVE-2023-44487): update nginx.",
        "ទុកដែនកំណត់ HTTP/2 (`http2_max_concurrent_streams`) នៅលំនាំដើម ឬទាបជាង; ការអនុវត្ត HTTP/2 ចាស់រងផលប៉ះពាល់ដោយការវាយប្រហារ Rapid Reset (CVE-2023-44487)៖ ធ្វើបច្ចុប្បន្នភាព nginx។",
      ],
      LOCAL_NOTE,
    ],
    compat: [
      [
        "nginx 1.25.1 / 1.25.0",
        [
          "`http2 on;` replaces `listen ... http2` from 1.25.1 (the old form still works with a warning). HTTP/3 (`listen ... quic`) needs 1.25.0+ built with `--with-http_v3_module`; the official packages include it.",
          "`http2 on;` ជំនួស `listen ... http2` ចាប់ពី 1.25.1 (ទម្រង់ចាស់នៅតែដំណើរការជាមួយការព្រមាន)។ HTTP/3 (`listen ... quic`) ត្រូវការ 1.25.0+ ដែល build ជាមួយ `--with-http_v3_module`; កញ្ចប់ផ្លូវការមានវា។",
        ],
      ],
    ],
    limitations: [
      PUBLIC_HTTP,
      [
        "HTTP/3 is detected from `Alt-Svc`, not by opening a QUIC connection.",
        "HTTP/3 ត្រូវបានរកឃើញពី `Alt-Svc` មិនមែនដោយបើកការតភ្ជាប់ QUIC ទេ។",
      ],
    ],
    verify: [
      [["HTTP/2 check", "ការពិនិត្យ HTTP/2"], "curl -sSI --http2 https://example.com/ | head -n 1"],
      [
        ["HTTP/3 check (curl built with HTTP/3)", "ការពិនិត្យ HTTP/3 (curl ដែល build ជាមួយ HTTP/3)"],
        "curl -sSI --http3 https://example.com/ | head -n 1",
      ],
      [
        ["ALPN seen by openssl", "ALPN ដែល openssl ឃើញ"],
        "openssl s_client -connect example.com:443 -alpn h2 </dev/null 2>/dev/null | grep -i 'ALPN'",
      ],
    ],
    links: [
      [["Module ngx_http_v2_module", "Module ngx_http_v2_module"], `${NGINX_ORG}http/ngx_http_v2_module.html`],
      [["Module ngx_http_v3_module", "Module ngx_http_v3_module"], `${NGINX_ORG}http/ngx_http_v3_module.html`],
      [["RFC 9113: HTTP/2", "RFC 9113: HTTP/2"], "https://www.rfc-editor.org/rfc/rfc9113"],
      [["RFC 9114: HTTP/3", "RFC 9114: HTTP/3"], "https://www.rfc-editor.org/rfc/rfc9114"],
    ],
    related: [
      "nginx-http-2-config-generator",
      "nginx-http-3-config-generator",
      "nginx-tls-protocol-checker",
      "nginx-ssl-tls-config-generator",
      "nginx-performance-config-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------ DNS lookup
  {
    slug: "nginx-dns-lookup",
    overview: [
      "Looks up DNS records for a host name (A, AAAA, CNAME, MX, TXT, NS, SOA, CAA, PTR) and checks what matters for a web server: missing A or AAAA, an apex CNAME, a single name server, missing CAA, a missing or duplicated SPF record, a null MX and very low TTLs.",
      "ស្វែងរក DNS record សម្រាប់ឈ្មោះ host (A, AAAA, CNAME, MX, TXT, NS, SOA, CAA, PTR) ហើយពិនិត្យអ្វីដែលសំខាន់សម្រាប់ web server៖ A ឬ AAAA ដែលបាត់ apex CNAME name server តែមួយ CAA ដែលបាត់ SPF ដែលបាត់ ឬស្ទួន null MX និង TTL ទាបខ្លាំង។",
    ],
    purpose: [
      'Many "nginx does not work" tickets are DNS: the name points to the old server, IPv6 points somewhere else, or the certificate issuance fails because of CAA. The lookup shows the data the resolver returns, with TTLs, in one place.',
      'សំបុត្រ "nginx មិនដំណើរការ" ជាច្រើនគឺ DNS៖ ឈ្មោះចង្អុលទៅម៉ាស៊ីនមេចាស់ IPv6 ចង្អុលទៅកន្លែងផ្សេង ឬការចេញ certificate បរាជ័យដោយសារ CAA។ ការស្វែងរកបង្ហាញទិន្នន័យដែល resolver ត្រឡប់ ជាមួយ TTL នៅកន្លែងតែមួយ។',
    ],
    whenToUse: [
      "Use it before a migration (lower the TTL), after you change the A record, when a certificate is refused (check CAA), or to see the mail records of the domain.",
      "ប្រើមុនការធ្វើចំណាកស្រុក (បន្ថយ TTL) ក្រោយអ្នកផ្លាស់ប្តូរ A record ពេល certificate ត្រូវបានបដិសេធ (ពិនិត្យ CAA) ឬដើម្បីមើល mail record របស់ដែន។",
    ],
    steps: [
      [
        "Enter the host name and the record types separated by spaces (`A AAAA CNAME MX TXT NS SOA CAA`).",
        "បញ្ចូលឈ្មោះ host និងប្រភេទ record ញែកដោយដកឃ្លា (`A AAAA CNAME MX TXT NS SOA CAA`)។",
      ],
      [
        "Read the answers and the findings; compare A/AAAA with your server addresses.",
        "អានចម្លើយ និងការរកឃើញ; ប្រៀបធៀប A/AAAA ជាមួយអាសយដ្ឋានម៉ាស៊ីនមេរបស់អ្នក។",
      ],
      [
        "For a private zone use Local mode: run `dig +noall +answer` and paste the output.",
        "សម្រាប់ zone ឯកជន ប្រើរបៀប Local៖ ដំណើរការ `dig +noall +answer` ហើយបិទភ្ជាប់លទ្ធផល។",
      ],
    ],
    options: [
      MODE,
      [
        "target",
        [
          "Public mode: host name (not a URL path). Private and internal names are refused.",
          "របៀប public៖ ឈ្មោះ host (មិនមែន path របស់ URL)។ ឈ្មោះឯកជននិងផ្ទៃក្នុងត្រូវបានបដិសេធ។",
        ],
        "example.com",
      ],
      [
        "types",
        [
          "Space separated record types: A AAAA CNAME MX TXT NS SOA CAA PTR.",
          "ប្រភេទ record ញែកដោយដកឃ្លា៖ A AAAA CNAME MX TXT NS SOA CAA PTR។",
        ],
        "A AAAA CNAME MX TXT NS SOA CAA",
      ],
      [
        "input",
        [
          "Local mode: the output of `dig +noall +answer example.com ANY` style queries, one record per line (`name TTL IN TYPE data`).",
          "របៀប local៖ លទ្ធផលនៃសំណួរបែប `dig +noall +answer example.com ANY` មួយ record ក្នុងមួយបន្ទាត់ (`name TTL IN TYPE data`)។",
        ],
      ],
    ],
    directives: ["resolver", "resolver_timeout", "listen"],
    basic: [
      ex(["dig for the common records", "dig សម្រាប់ record ទូទៅ"], "dig +noall +answer example.com A AAAA MX TXT NS CAA", {
        lang: "bash",
        output:
          'example.com.  300  IN  A     93.184.216.34\nexample.com.  300  IN  AAAA  2606:2800:220:1:248:1893:25c8:1946\nexample.com.  300  IN  MX    10 mail.example.com.\nexample.com.  300  IN  TXT   "v=spf1 -all"\nexample.com.  86400 IN NS    a.iana-servers.net.\nexample.com.  3600 IN  CAA   0 issue "letsencrypt.org"',
      }),
    ],
    advanced: [
      ex(
        ["Make nginx re-resolve a changing upstream name", "ធ្វើឲ្យ nginx resolve ឈ្មោះ upstream ដែលផ្លាស់ប្តូរឡើងវិញ"],
        `resolver 1.1.1.1 9.9.9.9 valid=30s ipv6=off;
resolver_timeout 5s;

server {
    listen 80;
    server_name example.com;

    location / {
        set $backend "api.internal.example.net";
        proxy_pass http://$backend:3000;
    }
}`,
        {
          description: [
            "nginx resolves a fixed host name only at start. With a variable in `proxy_pass` it uses `resolver` and honors the TTL (or `valid=`).",
            "nginx resolve ឈ្មោះ host ថេរតែពេលចាប់ផ្តើម។ ជាមួយអថេរក្នុង `proxy_pass` វាប្រើ `resolver` ហើយគោរព TTL (ឬ `valid=`)។",
          ],
        },
      ),
    ],
    useCases: [
      ["Verify propagation after pointing the A record to the new server.", "ផ្ទៀងផ្ទាត់ការផ្សព្វផ្សាយក្រោយចង្អុល A record ទៅម៉ាស៊ីនមេថ្មី។"],
      [
        "See that `CAA` allows your certificate authority before running certbot.",
        "មើលថា `CAA` អនុញ្ញាតអាជ្ញាធរ certificate របស់អ្នកមុនដំណើរការ certbot។",
      ],
      ["Find a missing AAAA record when you added `listen [::]:443`.", "រក AAAA record ដែលបាត់ពេលអ្នកបន្ថែម `listen [::]:443`។"],
    ],
    practices: [
      ["Lower the TTL to 300 a day before a migration and raise it afterwards.", "បន្ថយ TTL ទៅ 300 មួយថ្ងៃមុនការធ្វើចំណាកស្រុក ហើយបង្កើនវាក្រោយ។"],
      ["Publish at least two name servers on different networks.", "ផ្សព្វផ្សាយ name server យ៉ាងតិចពីរលើបណ្តាញខុសគ្នា។"],
      [
        "Use CNAME on subdomains only, never on the apex (use ALIAS/ANAME where the provider has it).",
        "ប្រើ CNAME លើ subdomain តែប៉ុណ្ណោះ មិនមែន apex ទេ (ប្រើ ALIAS/ANAME ពេលអ្នកផ្តល់សេវាមាន)។",
      ],
    ],
    errors: [
      [
        ["NXDOMAIN", "NXDOMAIN"],
        [
          "The name does not exist: typo, expired domain or the record was never created.",
          "ឈ្មោះមិនមាន៖ ចាប់ខុស ដែនផុតកំណត់ ឬ record មិនដែលត្រូវបានបង្កើត។",
        ],
        [
          "Check the zone at the registrar and the name servers (`dig NS example.com`).",
          "ពិនិត្យ zone នៅ registrar និង name server (`dig NS example.com`)។",
        ],
      ],
      [
        ["APEX_CNAME", "APEX_CNAME"],
        ["A CNAME at the root conflicts with SOA, NS and MX records.", "CNAME នៅ root ប៉ះទង្គិចជាមួយ record SOA, NS និង MX។"],
        ["Use A/AAAA records or the provider's ALIAS.", "ប្រើ record A/AAAA ឬ ALIAS របស់អ្នកផ្តល់សេវា។"],
      ],
      [
        ["NO_AAAA but nginx listens on IPv6", "NO_AAAA ប៉ុន្តែ nginx ស្តាប់លើ IPv6"],
        [
          "IPv6 clients cannot find the site; or the AAAA exists and points to a server without nginx.",
          "client IPv6 រកគេហទំព័រមិនឃើញ; ឬ AAAA មានហើយចង្អុលទៅម៉ាស៊ីនមេដែលគ្មាន nginx។",
        ],
        ["Add the AAAA or remove `listen [::]:80`.", "បន្ថែម AAAA ឬលុប `listen [::]:80`។"],
      ],
      [
        ["NO_CAA / MULTI_SPF / ONE_NS / LOW_TTL", "NO_CAA / MULTI_SPF / ONE_NS / LOW_TTL"],
        [
          "Advice findings: no CAA restriction, more than one SPF TXT (mail fails), a single name server, TTL below 60.",
          "ការរកឃើញជាដំបូន្មាន៖ គ្មានការដាក់កំហិត CAA SPF TXT ច្រើនជាងមួយ (សំបុត្របរាជ័យ) name server តែមួយ TTL ក្រោម 60។",
        ],
        [
          'Add CAA (`0 issue "letsencrypt.org"`), merge SPF into one record, add a second NS, use TTL 300 or more.',
          'បន្ថែម CAA (`0 issue "letsencrypt.org"`) បញ្ចូល SPF ទៅជា record មួយ បន្ថែម NS ទីពីរ ប្រើ TTL 300 ឬច្រើនជាងនេះ។',
        ],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Set a CAA record so that only your certificate authority can issue certificates for the domain, and enable DNSSEC at the registrar where possible.",
        "កំណត់ CAA record ដើម្បីឲ្យមានតែអាជ្ញាធរ certificate របស់អ្នកអាចចេញ certificate សម្រាប់ដែន ហើយបើក DNSSEC នៅ registrar ពេលអាចធ្វើបាន។",
      ],
    ],
    limitations: [PUBLIC_DNS],
    verify: [
      [["dig on Linux / macOS", "dig លើ Linux / macOS"], "dig +noall +answer example.com A AAAA MX TXT NS CAA"],
      [["Windows PowerShell", "Windows PowerShell"], "Resolve-DnsName example.com -Type A; Resolve-DnsName example.com -Type MX"],
      [["Ask a specific resolver", "សួរ resolver ជាក់លាក់"], "dig @1.1.1.1 +short example.com A"],
    ],
    links: [
      [["RFC 1035: Domain names", "RFC 1035: Domain names"], "https://www.rfc-editor.org/rfc/rfc1035"],
      [["RFC 8659: CAA", "RFC 8659: CAA"], "https://www.rfc-editor.org/rfc/rfc8659"],
      [
        ["Module ngx_http_core_module: resolver", "Module ngx_http_core_module: resolver"],
        `${NGINX_ORG}http/ngx_http_core_module.html#resolver`,
      ],
    ],
    related: [
      "nginx-ssl-chain-checker",
      "nginx-website-availability-checker",
      "nginx-ssl-certificate-checker",
      "nginx-domain-redirect-generator",
      "nginx-tls-protocol-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ ssl chain checker
  {
    slug: "nginx-ssl-chain-checker",
    overview: [
      "Checks the certificate chain a server sends: that the leaf and intermediate certificates are present, in the right order, linked by issuer and subject, that the name matches the host, that no root or duplicate is sent, and what `openssl` reports as `Verify return code`. In local mode it reads a PEM bundle or `openssl s_client -showcerts` output.",
      "ពិនិត្យខ្សែ certificate ដែលម៉ាស៊ីនមេផ្ញើ៖ ថា leaf និង intermediate certificate មាន តាមលំដាប់ត្រឹមត្រូវ ភ្ជាប់ដោយ issuer និង subject ថាឈ្មោះត្រូវនឹង host ថាមិនមាន root ឬស្ទួនត្រូវបានផ្ញើ និងអ្វីដែល `openssl` រាយការណ៍ជា `Verify return code`។ ក្នុងរបៀប local វាអាន PEM bundle ឬលទ្ធផល `openssl s_client -showcerts`។",
    ],
    purpose: [
      "A missing intermediate works in desktop browsers (they fetch it) but fails in curl, Java, mobile apps and API clients with `unable to get local issuer certificate`. The cure is almost always `ssl_certificate` pointing at the full chain file, not just the leaf.",
      "intermediate ដែលបាត់ដំណើរការក្នុងកម្មវិធីរុករកកុំព្យូទ័រ (ពួកវាទាញយក) ប៉ុន្តែបរាជ័យក្នុង curl, Java, កម្មវិធីទូរស័ព្ទ និង client API ជាមួយ `unable to get local issuer certificate`។ វិធីព្យាបាលស្ទើរតែជានិច្ចគឺ `ssl_certificate` ចង្អុលទៅឯកសារខ្សែពេញ មិនមែនតែ leaf ទេ។",
    ],
    whenToUse: [
      "Use it after installing or renewing a certificate, when an API client or mobile app reports a trust error that the browser does not, or when you change certificate authority.",
      "ប្រើក្រោយដំឡើង ឬបន្ត certificate ពេល client API ឬកម្មវិធីទូរស័ព្ទរាយការណ៍កំហុសទំនុកចិត្តដែលកម្មវិធីរុករកមិនរាយការណ៍ ឬពេលអ្នកប្តូរអាជ្ញាធរ certificate។",
    ],
    steps: [
      [
        "Public mode: enter the host name. Local mode: run `openssl s_client -connect host:443 -servername host -showcerts </dev/null` and paste the output (or a PEM bundle).",
        "របៀប public៖ បញ្ចូលឈ្មោះ host។ របៀប local៖ ដំណើរការ `openssl s_client -connect host:443 -servername host -showcerts </dev/null` ហើយបិទភ្ជាប់លទ្ធផល (ឬ PEM bundle)។",
      ],
      [
        "Read the chain table: depth 0 is the leaf, higher depths are intermediates; each `i:` (issuer) must equal the next `s:` (subject).",
        "អានតារាងខ្សែ៖ depth 0 ជា leaf depth ខ្ពស់ជាង intermediate; `i:` (issuer) នីមួយៗត្រូវស្មើ `s:` (subject) បន្ទាប់។",
      ],
      [
        "Fix `ssl_certificate` to use the fullchain file, reload and check again.",
        "ជួសជុល `ssl_certificate` ឲ្យប្រើឯកសារ fullchain reload ហើយពិនិត្យម្តងទៀត។",
      ],
    ],
    options: net(
      [
        "Public mode: host name (port 443; 8443, 465, 636, 853, 993 and 995 also allowed).",
        "របៀប public៖ ឈ្មោះ host (port 443; 8443, 465, 636, 853, 993 និង 995 ក៏អនុញ្ញាត)។",
      ],
      [
        "Local mode: a PEM bundle (`-----BEGIN CERTIFICATE-----`) or the output of `openssl s_client -showcerts`.",
        "របៀប local៖ PEM bundle (`-----BEGIN CERTIFICATE-----`) ឬលទ្ធផលនៃ `openssl s_client -showcerts`។",
      ],
      "example.com",
    ),
    directives: ["ssl_certificate", "ssl_certificate_key", "ssl_trusted_certificate", "ssl_stapling"],
    basic: [
      ex(
        ["Serve the full chain", "បម្រើខ្សែពេញ"],
        `server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
}`,
        {
          output:
            "$ openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | grep -E '^( [0-9] s:|Verify return)'\n 0 s:CN = example.com\n 1 s:C = US, O = Let's Encrypt, CN = R3\nVerify return code: 0 (ok)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Build a chain file by hand and check it", "បង្កើតឯកសារខ្សែដោយដៃ ហើយពិនិត្យ"],
        `cat example.com.crt intermediate.crt > fullchain.pem
openssl verify -untrusted intermediate.crt example.com.crt
openssl crl2pkcs7 -nocrl -certfile fullchain.pem | openssl pkcs7 -print_certs -noout`,
        {
          lang: "bash",
          output:
            "example.com.crt: OK\nsubject=CN = example.com\nissuer=C = US, O = Let's Encrypt, CN = R3\nsubject=C = US, O = Let's Encrypt, CN = R3\nissuer=C = US, O = Internet Security Research Group, CN = ISRG Root X1",
          description: [
            "The leaf must come first, followed by the intermediates; the root is not needed.",
            "leaf ត្រូវមកមុន បន្ទាប់មក intermediate; មិនត្រូវការ root ទេ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Fix `curl: (60) SSL certificate problem: unable to get local issuer certificate` on a working-in-Chrome site.",
        "ជួសជុល `curl: (60) SSL certificate problem: unable to get local issuer certificate` លើគេហទំព័រដែលដំណើរការក្នុង Chrome។",
      ],
      ["Check the chain after switching to a new certificate authority.", "ពិនិត្យខ្សែក្រោយប្តូរទៅអាជ្ញាធរ certificate ថ្មី។"],
    ],
    practices: [
      [
        "Always configure `fullchain.pem` (leaf + intermediates) in `ssl_certificate`.",
        "កំណត់ `fullchain.pem` (leaf + intermediate) ក្នុង `ssl_certificate` ជានិច្ច។",
      ],
      [
        "Do not send the root certificate: it adds bytes and clients ignore it.",
        "កុំផ្ញើ root certificate៖ វាបន្ថែម byte ហើយ client មិនអើពើវា។",
      ],
      [
        "Test with a client that does not fetch missing intermediates (`openssl s_client`, `curl`).",
        "សាកល្បងជាមួយ client ដែលមិនទាញ intermediate ដែលបាត់ (`openssl s_client`, `curl`)។",
      ],
    ],
    errors: [
      [
        ["ONLY_LEAF: only the leaf certificate is sent", "ONLY_LEAF៖ ផ្ញើតែ leaf certificate"],
        ["`ssl_certificate` points to the leaf file, not the full chain.", "`ssl_certificate` ចង្អុលទៅឯកសារ leaf មិនមែនខ្សែពេញ។"],
        ["Use `fullchain.pem` (leaf then intermediates) and reload.", "ប្រើ `fullchain.pem` (leaf បន្ទាប់មក intermediate) ហើយ reload។"],
      ],
      [
        ["CHAIN_ORDER: certificates in the wrong order", "CHAIN_ORDER៖ certificate តាមលំដាប់ខុស"],
        ["Intermediate before the leaf in the file.", "intermediate មុន leaf ក្នុងឯកសារ។"],
        [
          "Rebuild the file with `cat leaf.crt intermediate.crt > fullchain.pem`.",
          "បង្កើតឯកសារឡើងវិញដោយ `cat leaf.crt intermediate.crt > fullchain.pem`។",
        ],
      ],
      [
        ["HOST_MISMATCH", "HOST_MISMATCH"],
        ["The certificate's names (SAN) do not include the host you asked for.", "ឈ្មោះរបស់ certificate (SAN) មិនរួមបញ្ចូល host ដែលអ្នកស្នើ។"],
        [
          "Issue a certificate that contains the name (`-d example.com -d www.example.com`), or fix `server_name`/SNI.",
          "ចេញ certificate ដែលមានឈ្មោះ (`-d example.com -d www.example.com`) ឬជួសជុល `server_name`/SNI។",
        ],
      ],
      [
        ["VERIFY: `Verify return code: 21` or `20`", "VERIFY៖ `Verify return code: 21` ឬ `20`"],
        [
          "Missing intermediate or an untrusted (self-signed, private CA) root.",
          "intermediate ដែលបាត់ ឬ root ដែលមិនគួរទុកចិត្ត (self-signed, private CA)។",
        ],
        [
          "Add the intermediate; for a private CA, install the root on the client.",
          "បន្ថែម intermediate; សម្រាប់ private CA ដំឡើង root លើ client។",
        ],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Never paste a private key into any tool: the checker only needs certificates (`BEGIN CERTIFICATE`). It refuses text that contains `PRIVATE KEY`.",
        "កុំបិទភ្ជាប់ private key ទៅក្នុងឧបករណ៍ណាមួយ៖ ឧបករណ៍ពិនិត្យត្រូវការតែ certificate (`BEGIN CERTIFICATE`)។ វាបដិសេធអក្សរដែលមាន `PRIVATE KEY`។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [PUBLIC_TLS],
    verify: [
      [
        ["Chain as the server sends it", "ខ្សែដូចដែលម៉ាស៊ីនមេផ្ញើ"],
        "openssl s_client -connect example.com:443 -servername example.com -showcerts </dev/null",
      ],
      [
        ["Verify against the system trust store", "ផ្ទៀងផ្ទាត់ជាមួយ trust store ប្រព័ន្ធ"],
        "curl -sSI https://example.com/ -o /dev/null -w '%{http_code} %{ssl_verify_result}\\n'",
      ],
      [["Windows (PowerShell)", "Windows (PowerShell)"], "Test-NetConnection example.com -Port 443"],
    ],
    links: [
      [
        ["Configuring HTTPS servers (certificate chains)", "ការកំណត់ម៉ាស៊ីនមេ HTTPS (certificate chains)"],
        `${NGINX_ORG}http/configuring_https_servers.html#chains`,
      ],
      [["RFC 5280: X.509 path validation", "RFC 5280: X.509 path validation"], "https://www.rfc-editor.org/rfc/rfc5280"],
      [["Mozilla SSL Configuration Generator", "Mozilla SSL Configuration Generator"], "https://ssl-config.mozilla.org/"],
    ],
    related: [
      "nginx-ssl-certificate-checker",
      "nginx-ssl-certificate-expiry-checker",
      "nginx-tls-protocol-checker",
      "nginx-ssl-tls-config-generator",
      "nginx-mutual-tls-config-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ TLS protocol checker
  {
    slug: "nginx-tls-protocol-checker",
    overview: [
      "Shows which TLS protocol versions and ciphers a server accepts and what HSTS says: TLS 1.3 and 1.2 support, TLS 1.0 and 1.1 still on, ciphers without forward secrecy or with weak algorithms, the negotiated cipher and the `Strict-Transport-Security` header. Local mode reads `openssl s_client` output.",
      "បង្ហាញកំណែ protocol TLS និង cipher ដែលម៉ាស៊ីនមេទទួល និងអ្វីដែល HSTS និយាយ៖ ការគាំទ្រ TLS 1.3 និង 1.2 TLS 1.0 និង 1.1 ដែលនៅបើក cipher គ្មាន forward secrecy ឬមាន algorithm ខ្សោយ cipher ដែលបានចរចា និង header `Strict-Transport-Security`។ របៀប local អានលទ្ធផល `openssl s_client`។",
    ],
    purpose: [
      "Old protocols (SSLv3, TLS 1.0/1.1) and CBC or RC4 ciphers are the usual reason a compliance scan (PCI DSS) fails. The checker lists what the server actually accepts and the exact `ssl_protocols` / `ssl_ciphers` lines to correct it.",
      "protocol ចាស់ (SSLv3, TLS 1.0/1.1) និង cipher CBC ឬ RC4 គឺជាមូលហេតុទូទៅដែលការស្កេនអនុលោមភាព (PCI DSS) បរាជ័យ។ ឧបករណ៍ពិនិត្យរាយអ្វីដែលម៉ាស៊ីនមេទទួលពិតប្រាកដ និងបន្ទាត់ `ssl_protocols` / `ssl_ciphers` ត្រឹមត្រូវដើម្បីកែ។",
    ],
    whenToUse: [
      "Use it after a TLS change, before a compliance audit, or when old clients cannot connect and you must know why.",
      "ប្រើក្រោយការផ្លាស់ប្តូរ TLS មុនសវនកម្មអនុលោមភាព ឬពេល client ចាស់មិនអាចតភ្ជាប់ ហើយអ្នកត្រូវដឹងមូលហេតុ។",
    ],
    steps: [
      [
        "Enter the host name (public) or paste `openssl s_client` output (local).",
        "បញ្ចូលឈ្មោះ host (public) ឬបិទភ្ជាប់លទ្ធផល `openssl s_client` (local)។",
      ],
      [
        "Check TLS 1.3 is on, TLS 1.0/1.1 off, and the negotiated cipher uses ECDHE and AEAD (GCM or ChaCha20).",
        "ពិនិត្យថា TLS 1.3 បើក TLS 1.0/1.1 បិទ ហើយ cipher ដែលបានចរចាប្រើ ECDHE និង AEAD (GCM ឬ ChaCha20)។",
      ],
      [
        "Apply the Mozilla intermediate profile with the SSL/TLS Config Generator.",
        "អនុវត្ត profile intermediate របស់ Mozilla ដោយ SSL/TLS Config Generator។",
      ],
    ],
    options: net(
      [
        "Public mode: host name; the scanner tries each protocol version once.",
        "របៀប public៖ ឈ្មោះ host; ម៉ាស៊ីនស្កេនសាកល្បងកំណែ protocol នីមួយៗម្តង។",
      ],
      [
        "Local mode: output of `openssl s_client -connect host:443 -servername host` (add `-tls1_2` or `-tls1_3` to test one version).",
        "របៀប local៖ លទ្ធផលនៃ `openssl s_client -connect host:443 -servername host` (បន្ថែម `-tls1_2` ឬ `-tls1_3` ដើម្បីសាកល្បងកំណែមួយ)។",
      ],
      "example.com",
    ),
    directives: ["ssl_protocols", "ssl_ciphers", "ssl_prefer_server_ciphers", "ssl_session_cache"],
    basic: [
      ex(
        ["Mozilla intermediate profile", "profile intermediate របស់ Mozilla"],
        `server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate /etc/ssl/example.crt;
    ssl_certificate_key /etc/ssl/example.key;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
}`,
        {
          output:
            "$ openssl s_client -connect example.com:443 -tls1_1 </dev/null 2>&1 | head -n 3\n... no protocols available / handshake failure",
        },
      ),
    ],
    advanced: [
      ex(
        ["Modern profile: TLS 1.3 only (check client support first)", "profile ទំនើប៖ TLS 1.3 តែប៉ុណ្ណោះ (ពិនិត្យការគាំទ្រ client មុន)"],
        `server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate /etc/ssl/example.crt;
    ssl_certificate_key /etc/ssl/example.key;
    ssl_protocols TLSv1.3;
    ssl_prefer_server_ciphers off;
    ssl_session_tickets off;
}`,
      ),
      ex(
        ["Test one protocol at a time", "សាកល្បងមួយ protocol ម្តងមួយ"],
        `for v in tls1 tls1_1 tls1_2 tls1_3; do printf '%s: ' "$v"; openssl s_client -connect example.com:443 -servername example.com -$v </dev/null 2>&1 | grep -E '^(Protocol|New, )' | head -n 1 || echo refused; done`,
        {
          lang: "bash",
          description: [
            "`-tls1` and `-tls1_1` may be missing in OpenSSL 3 builds; that only means your client cannot test them.",
            "`-tls1` និង `-tls1_1` អាចបាត់ក្នុង build OpenSSL 3; នោះគ្រាន់តែមានន័យថា client របស់អ្នកមិនអាចសាកល្បងវា។",
          ],
        },
      ),
    ],
    useCases: [
      ["Pass a PCI DSS scan: disable TLS 1.0/1.1 and RC4/3DES.", "ឆ្លងការស្កេន PCI DSS៖ បិទ TLS 1.0/1.1 និង RC4/3DES។"],
      ["Understand why an old Android or Java 7 client fails after hardening.", "យល់ថាហេតុអ្វី Android ចាស់ ឬ client Java 7 បរាជ័យក្រោយការពង្រឹង។"],
    ],
    practices: [
      [
        "Follow the Mozilla intermediate profile for public sites; modern only for controlled clients.",
        "ធ្វើតាម profile intermediate របស់ Mozilla សម្រាប់គេហទំព័រសាធារណៈ; modern សម្រាប់ client ដែលគ្រប់គ្រងតែប៉ុណ្ណោះ។",
      ],
      [
        "Leave `ssl_prefer_server_ciphers off` for TLS 1.3 and modern AEAD suites.",
        "ទុក `ssl_prefer_server_ciphers off` សម្រាប់ TLS 1.3 និង AEAD suite ទំនើប។",
      ],
      [
        "Enable `ssl_session_cache` for cheap resumption and HSTS once HTTPS works everywhere.",
        "បើក `ssl_session_cache` សម្រាប់ការបន្តថោក និង HSTS ពេល HTTPS ដំណើរការគ្រប់ទីកន្លែង។",
      ],
    ],
    errors: [
      [
        ["TLS13_OFF", "TLS13_OFF"],
        [
          "`ssl_protocols` lacks `TLSv1.3` or nginx is linked to OpenSSL older than 1.1.1.",
          "`ssl_protocols` ខ្វះ `TLSv1.3` ឬ nginx ភ្ជាប់ទៅ OpenSSL ចាស់ជាង 1.1.1។",
        ],
        [
          "Add `TLSv1.3`; upgrade nginx/OpenSSL (`nginx -V` shows the OpenSSL version).",
          "បន្ថែម `TLSv1.3`; ធ្វើបច្ចុប្បន្នភាព nginx/OpenSSL (`nginx -V` បង្ហាញកំណែ OpenSSL)។",
        ],
      ],
      [
        ["OLD_PROTOCOL / TLS12_OFF", "OLD_PROTOCOL / TLS12_OFF"],
        [
          "TLS 1.0/1.1 are accepted, or TLS 1.2 is refused (breaking many clients).",
          "TLS 1.0/1.1 ត្រូវបានទទួល ឬ TLS 1.2 ត្រូវបានបដិសេធ (បំបែក client ជាច្រើន)។",
        ],
        ["Set `ssl_protocols TLSv1.2 TLSv1.3;`.", "កំណត់ `ssl_protocols TLSv1.2 TLSv1.3;`។"],
      ],
      [
        ["WEAK_CIPHER / NO_FS", "WEAK_CIPHER / NO_FS"],
        [
          "The negotiated cipher uses RC4, 3DES, CBC or no ephemeral key exchange.",
          "cipher ដែលបានចរចាប្រើ RC4, 3DES, CBC ឬគ្មានការផ្លាស់ប្តូរ key បណ្តោះអាសន្ន។",
        ],
        ["Use the Mozilla `ssl_ciphers` list above.", "ប្រើបញ្ជី `ssl_ciphers` របស់ Mozilla ខាងលើ។"],
      ],
      [
        ["HSTS_OFF", "HSTS_OFF"],
        ["No `Strict-Transport-Security` header.", "គ្មាន header `Strict-Transport-Security`។"],
        [
          '`add_header Strict-Transport-Security "max-age=63072000" always;` after every subdomain works over HTTPS.',
          '`add_header Strict-Transport-Security "max-age=63072000" always;` ក្រោយ subdomain ទាំងអស់ដំណើរការលើ HTTPS។',
        ],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "HSTS with `includeSubDomains; preload` is hard to undo: test with a short `max-age` first.",
        "HSTS ជាមួយ `includeSubDomains; preload` ពិបាកត្រឡប់វិញ៖ សាកល្បងជាមួយ `max-age` ខ្លីមុន។",
      ],
      LOCAL_NOTE,
    ],
    compat: [
      [
        "OpenSSL 1.1.1+",
        [
          "TLS 1.3 needs nginx 1.13.0+ built with OpenSSL 1.1.1 or newer. Official packages meet this. Check with `nginx -V 2>&1 | grep -i openssl`.",
          "TLS 1.3 ត្រូវការ nginx 1.13.0+ ដែល build ជាមួយ OpenSSL 1.1.1 ឬថ្មីជាង។ កញ្ចប់ផ្លូវការបំពេញលក្ខខណ្ឌនេះ។ ពិនិត្យដោយ `nginx -V 2>&1 | grep -i openssl`។",
        ],
      ],
    ],
    limitations: [PUBLIC_TLS],
    verify: [
      [
        ["Negotiated protocol and cipher", "protocol និង cipher ដែលបានចរចា"],
        "openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | grep -E '^(Protocol|Cipher)'",
      ],
      [["HSTS header", "header HSTS"], "curl -sSI https://example.com/ | grep -i strict-transport-security"],
      [["nginx build and OpenSSL", "build nginx និង OpenSSL"], "nginx -V 2>&1 | grep -iE 'openssl|http_ssl_module'"],
    ],
    links: [
      [["Module ngx_http_ssl_module", "Module ngx_http_ssl_module"], `${NGINX_ORG}http/ngx_http_ssl_module.html`],
      [["RFC 8446: TLS 1.3", "RFC 8446: TLS 1.3"], "https://www.rfc-editor.org/rfc/rfc8446"],
      [["Mozilla SSL Configuration Generator", "Mozilla SSL Configuration Generator"], "https://ssl-config.mozilla.org/"],
    ],
    related: [
      "nginx-ssl-tls-config-generator",
      "nginx-ssl-chain-checker",
      "nginx-hsts-generator",
      "nginx-http-protocol-checker",
      "nginx-security-config-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------ version checker
  {
    slug: "nginx-version-checker",
    overview: [
      "Reads the nginx version from a `Server` header, `nginx -v` output or a version number, says whether the line is mainline, stable or end of life, whether the version is exposed to the world, and detects OpenResty and servers that are not nginx.",
      "អានកំណែ nginx ពី header `Server` លទ្ធផល `nginx -v` ឬលេខកំណែ ប្រាប់ថាបន្ទាត់ជា mainline, stable ឬអស់អាយុកាល ថាកំណែត្រូវបានបង្ហាញដល់ពិភពលោកឬអត់ និងរកឃើញ OpenResty និងម៉ាស៊ីនមេដែលមិនមែន nginx។",
    ],
    purpose: [
      "Security fixes go to the newest stable and mainline lines only. A public `Server: nginx/1.18.0` tells attackers exactly which published bugs to try. The checker pairs the version with its support status and suggests `server_tokens off`.",
      "ការជួសជុលសុវត្ថិភាពទៅតែបន្ទាត់ stable និង mainline ថ្មីបំផុត។ `Server: nginx/1.18.0` សាធារណៈប្រាប់អ្នកវាយប្រហារយ៉ាងពិតប្រាកដថាត្រូវសាកល្បង bug ណាដែលបានផ្សព្វផ្សាយ។ ឧបករណ៍ពិនិត្យផ្គូផ្គងកំណែជាមួយស្ថានភាពគាំទ្រ និងស្នើ `server_tokens off`។",
    ],
    whenToUse: [
      "Use it in a security review, after an upgrade, or to find out which nginx an unknown host runs. Distribution packages (Debian, Ubuntu, RHEL) backport fixes, so an old number there is not automatically vulnerable: check the package changelog.",
      "ប្រើក្នុងការត្រួតពិនិត្យសុវត្ថិភាព ក្រោយការធ្វើបច្ចុប្បន្នភាព ឬដើម្បីរកថា nginx ណាដែលម៉ាស៊ីនមិនស្គាល់ដំណើរការ។ កញ្ចប់ distribution (Debian, Ubuntu, RHEL) backport ការជួសជុល ដូច្នេះលេខចាស់នៅទីនោះមិនងាយរងគ្រោះដោយស្វ័យប្រវត្តិទេ៖ ពិនិត្យ changelog របស់កញ្ចប់។",
    ],
    steps: [
      [
        "Public: enter the site. Local: paste `nginx -v` output (`nginx version: nginx/1.18.0 (Ubuntu)`), a `Server` header or just `1.26.2`.",
        "Public៖ បញ្ចូលគេហទំព័រ។ Local៖ បិទភ្ជាប់លទ្ធផល `nginx -v` (`nginx version: nginx/1.18.0 (Ubuntu)`) header `Server` ឬគ្រាន់តែ `1.26.2`។",
      ],
      [
        "Read the status (supported, end of life, newer than the table) and the exposure finding.",
        "អានស្ថានភាព (គាំទ្រ អស់អាយុកាល ថ្មីជាងតារាង) និងការរកឃើញការបង្ហាញ។",
      ],
      ["Upgrade from nginx.org packages and hide the version.", "ធ្វើបច្ចុប្បន្នភាពពីកញ្ចប់ nginx.org ហើយលាក់កំណែ។"],
    ],
    options: net(
      ["Public mode: URL or host whose `Server` header is read.", "របៀប public៖ URL ឬ host ដែល header `Server` របស់វាត្រូវបានអាន។"],
      [
        "Local mode: `nginx -v` or `nginx -V` output, a `Server:` header line, or a version number.",
        "របៀប local៖ លទ្ធផល `nginx -v` ឬ `nginx -V` បន្ទាត់ header `Server:` ឬលេខកំណែ។",
      ],
      "https://example.com/",
    ),
    directives: ["server_tokens"],
    basic: [
      ex(["Hide the version", "លាក់កំណែ"], `server_tokens off;`, {
        output: "$ curl -sSI https://example.com/ | grep -i '^server'\nserver: nginx",
      }),
    ],
    advanced: [
      ex(
        ["Upgrade to the official stable packages (Debian/Ubuntu)", "ធ្វើបច្ចុប្បន្នភាពទៅកញ្ចប់ stable ផ្លូវការ (Debian/Ubuntu)"],
        `sudo apt install -y curl gnupg2 ca-certificates lsb-release
curl -fsSL https://nginx.org/keys/nginx_signing.key | sudo gpg --dearmor -o /usr/share/keyrings/nginx-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/nginx-archive-keyring.gpg] http://nginx.org/packages/debian $(lsb_release -cs) nginx" | sudo tee /etc/apt/sources.list.d/nginx.list
sudo apt update && sudo apt install -y nginx
nginx -v`,
        {
          lang: "bash",
          description: [
            "On Ubuntu use `packages/ubuntu` instead of `packages/debian`. Always run `sudo nginx -t` before restarting.",
            "លើ Ubuntu ប្រើ `packages/ubuntu` ជំនួស `packages/debian`។ ដំណើរការ `sudo nginx -t` ជានិច្ចមុនចាប់ផ្តើមឡើងវិញ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Find hosts that still run an end-of-life line during an inventory.", "រកម៉ាស៊ីនដែលនៅដំណើរការបន្ទាត់អស់អាយុកាលក្នុងពេលសារពើភ័ណ្ឌ។"],
      [
        "Confirm after an upgrade that `nginx -v` shows the new version and `server_tokens off` hides it publicly.",
        "បញ្ជាក់ក្រោយការធ្វើបច្ចុប្បន្នភាពថា `nginx -v` បង្ហាញកំណែថ្មី ហើយ `server_tokens off` លាក់វាជាសាធារណៈ។",
      ],
    ],
    practices: [
      [
        "Plan upgrades: stable line yearly, security fixes as they appear.",
        "រៀបចំផែនការធ្វើបច្ចុប្បន្នភាព៖ បន្ទាត់ stable ប្រចាំឆ្នាំ ការជួសជុលសុវត្ថិភាពពេលវាលេចចេញ។",
      ],
      [
        "Hiding the version is hygiene, not protection: patching is the protection.",
        "ការលាក់កំណែជាអនាម័យ មិនមែនការការពារទេ៖ ការជួសជុលគឺជាការការពារ។",
      ],
    ],
    errors: [
      [
        ["VERSION_EXPOSED", "VERSION_EXPOSED"],
        [
          "`server_tokens` is on (default): the `Server` header and error pages show the exact version.",
          "`server_tokens` បើក (លំនាំដើម)៖ header `Server` និងទំព័រកំហុសបង្ហាញកំណែពិតប្រាកដ។",
        ],
        [
          "Add `server_tokens off;` in `http {}` and reload (NGINX Plus or `headers-more` can also remove `Server`).",
          "បន្ថែម `server_tokens off;` ក្នុង `http {}` ហើយ reload (NGINX Plus ឬ `headers-more` ក៏អាចលុប `Server` ដែរ)។",
        ],
      ],
      [
        ["EOL: the line is end of life", "EOL៖ បន្ទាត់អស់អាយុកាល"],
        ["No upstream fixes for that release line.", "គ្មានការជួសជុលពី upstream សម្រាប់បន្ទាត់ចេញផ្សាយនោះ។"],
        [
          "Upgrade to the current stable; if you use distribution packages, check that the vendor still patches it.",
          "ធ្វើបច្ចុប្បន្នភាពទៅ stable បច្ចុប្បន្ន; បើអ្នកប្រើកញ្ចប់ distribution ពិនិត្យថាអ្នកលក់នៅជួសជុលវា។",
        ],
      ],
      [
        ["NOT_NGINX / OPENRESTY", "NOT_NGINX / OPENRESTY"],
        [
          "The `Server` header names another product, a CDN, or OpenResty (nginx plus Lua).",
          "header `Server` ដាក់ឈ្មោះផលិតផលផ្សេង CDN ឬ OpenResty (nginx បូក Lua)។",
        ],
        [
          "Check the real origin; for OpenResty read its release notes for the nginx core version.",
          "ពិនិត្យ origin ពិត; សម្រាប់ OpenResty អាន release note របស់វាសម្រាប់កំណែ nginx core។",
        ],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "The bundled version table is a guide and can be older than today: confirm CVEs on nginx.org/en/security_advisories.html.",
        "តារាងកំណែដែលភ្ជាប់មកជាមគ្គុទ្ទេសក៍ ហើយអាចចាស់ជាងថ្ងៃនេះ៖ បញ្ជាក់ CVE នៅ nginx.org/en/security_advisories.html។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [PUBLIC_HTTP],
    verify: [
      [["On the server", "លើម៉ាស៊ីនមេ"], "nginx -v"],
      [["Full build information", "ព័ត៌មាន build ពេញ"], "nginx -V 2>&1 | head -n 5"],
      [["What the world sees", "អ្វីដែលពិភពលោកឃើញ"], "curl -sSI https://example.com/ | grep -i '^server'"],
    ],
    links: [
      [["nginx security advisories", "nginx security advisories"], "https://nginx.org/en/security_advisories.html"],
      [["nginx CHANGES", "nginx CHANGES"], "https://nginx.org/en/CHANGES"],
      [["server_tokens", "server_tokens"], `${NGINX_ORG}http/ngx_http_core_module.html#server_tokens`],
    ],
    related: [
      "nginx-server-version-hiding-generator",
      "nginx-security-hardening-generator",
      "nginx-security-config-analyzer",
      "nginx-http-header-checker",
      "nginx-management-command-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ location matching tester
  {
    slug: "nginx-location-matching-tester",
    overview: [
      "Simulates how nginx chooses a `location` for each URI you type, following the real algorithm: exact `=`, longest prefix, `^~`, then regular expressions `~` and `~*` in file order, then the longest prefix. It prints the winning block and every step of the decision, with optional `merge_slashes` normalisation.",
      "ក្លែងធ្វើរបៀបដែល nginx ជ្រើស `location` សម្រាប់ URI នីមួយៗដែលអ្នកវាយ តាមក្បួនដោះស្រាយពិត៖ ត្រឹមត្រូវ `=` prefix វែងបំផុត `^~` បន្ទាប់មក regular expression `~` និង `~*` តាមលំដាប់ឯកសារ បន្ទាប់មក prefix វែងបំផុត។ វាបោះពុម្ព block ដែលឈ្នះ និងគ្រប់ជំហាននៃការសម្រេចចិត្ត ជាមួយការធ្វើឲ្យធម្មតា `merge_slashes` ជាជម្រើស។",
    ],
    purpose: [
      "`location` precedence is the most misunderstood part of nginx: a regex `location ~ \\.php$` can steal requests from a prefix `/images/`, and `^~` stops regex checks. Testing the decision on paper is faster and safer than reloading production.",
      "អាទិភាព `location` គឺជាផ្នែកដែលយល់ខុសច្រើនបំផុតនៃ nginx៖ regex `location ~ \\.php$` អាចលួចសំណើពី prefix `/images/` ហើយ `^~` បញ្ឈប់ការពិនិត្យ regex។ ការសាកល្បងការសម្រេចចិត្តលើក្រដាសលឿននិងសុវត្ថិភាពជាងការ reload production។",
    ],
    whenToUse: [
      "Use it before adding a regex location, when a request reaches the wrong block, or when you explain the order of rules to a team.",
      "ប្រើមុនបន្ថែម location regex ពេលសំណើទៅដល់ block ខុស ឬពេលអ្នកពន្យល់លំដាប់នៃច្បាប់ដល់ក្រុម។",
    ],
    steps: [
      [
        "Paste the server block (or only the `location` blocks); nested includes are not followed.",
        "បិទភ្ជាប់ block server (ឬតែ block `location`); include ដែលដាក់ក្នុងគ្នាមិនត្រូវបានតាម។",
      ],
      ["List the URIs to test, one per line, with optional query strings.", "រាយ URI ដែលត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់ ជាមួយ query string ជាជម្រើស។"],
      [
        "Read the winner for each URI and the explanation steps; `no location` means nginx answers `404` or uses `root` defaults.",
        "អានអ្នកឈ្នះសម្រាប់ URI នីមួយៗ និងជំហានពន្យល់; `no location` មានន័យថា nginx ឆ្លើយ `404` ឬប្រើលំនាំដើម `root`។",
      ],
    ],
    options: [
      [
        "config",
        [
          "The `server { ... }` block, or only `location` blocks, up to 500 KB.",
          "block `server { ... }` ឬតែ block `location` រហូតដល់ 500 KB។",
        ],
        "(sample server block)",
      ],
      [
        "uris",
        [
          "URIs to test, one per line, up to 500. Include the query only if you want it shown; matching uses the path.",
          "URI ដែលត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់ រហូតដល់ 500។ បញ្ចូល query តែពេលអ្នកចង់ឲ្យវាបង្ហាញ; ការផ្គូផ្គងប្រើ path។",
        ],
        "/\n/static/app.js\n/images/logo.png",
      ],
      [
        "mergeSlashes",
        [
          "Collapse repeated slashes before matching, like `merge_slashes on` (nginx default).",
          "បង្រួម slash ដដែលៗមុនផ្គូផ្គង ដូច `merge_slashes on` (លំនាំដើមរបស់ nginx)។",
        ],
        "true",
      ],
      ["explain", ["Print every decision step under each URI.", "បោះពុម្ពគ្រប់ជំហាននៃការសម្រេចចិត្តក្រោម URI នីមួយៗ។"], "true"],
    ],
    directives: ["location", "merge_slashes", "try_files", "alias"],
    basic: [
      ex(
        ["The classic precedence puzzle", "ល្បែងផ្គុំអាទិភាពបុរាណ"],
        `server {
    listen 80;
    server_name example.com;

    location / { return 200 "root\\n"; }
    location /images/ { return 200 "images prefix\\n"; }
    location ^~ /static/ { return 200 "static prefix, stops regex\\n"; }
    location ~* \\.(png|jpg)$ { return 200 "regex images\\n"; }
    location = /exact { return 200 "exact\\n"; }
}`,
        {
          output:
            "/images/a.png -> location ~* \\.(png|jpg)$   (regex beats the shorter prefix /images/)\n/static/a.png -> location ^~ /static/       (^~ skips the regex)\n/exact -> location = /exact\n/other -> location /",
        },
      ),
    ],
    advanced: [
      ex(
        ["Why `location ~ \\.php$` took the upload", "ហេតុអ្វី `location ~ \\.php$` យកការ upload"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/html;

    location ^~ /uploads/ {
        # ^~ keeps /uploads/shell.php away from the PHP regex below
        try_files $uri =404;
    }

    location ~ \\.php$ {
        fastcgi_pass unix:/run/php/php-fpm.sock;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
    }
}`,
        {
          description: [
            "Without the `^~` block, `/uploads/shell.php` matches the regex and executes: a classic upload vulnerability.",
            "បើគ្មាន block `^~` `/uploads/shell.php` ត្រូវនឹង regex ហើយប្រតិបត្តិ៖ ភាពងាយរងគ្រោះ upload បុរាណ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Check that `/api/v2/users` goes to the v2 block and not to the generic `/api/`.",
        "ពិនិត្យថា `/api/v2/users` ទៅ block v2 មិនមែន `/api/` ទូទៅ។",
      ],
      ["Verify that an uploads folder cannot execute scripts.", "ផ្ទៀងផ្ទាត់ថាថត uploads មិនអាចប្រតិបត្តិ script។"],
      ["Teach the matching order with live examples.", "បង្រៀនលំដាប់ផ្គូផ្គងជាមួយឧទាហរណ៍ផ្ទាល់។"],
    ],
    practices: [
      [
        "Prefer exact (`=`) and prefix (`^~`) locations; use regex only when needed and keep them few.",
        "ពេញចិត្ត location ត្រឹមត្រូវ (`=`) និង prefix (`^~`); ប្រើ regex តែពេលចាំបាច់ ហើយទុកឲ្យតិច។",
      ],
      ["Order regex locations deliberately: the first matching one wins.", "តម្រៀប location regex ដោយចេតនា៖ ដំបូងដែលត្រូវនឹងឈ្នះ។"],
      [
        "Run the real `nginx -t` and `curl` afterwards: the simulator does not evaluate `if`, `map`, `try_files` or internal redirects.",
        "ដំណើរការ `nginx -t` និង `curl` ពិតបន្ទាប់៖ ឧបករណ៍ក្លែងធ្វើមិនវាយតម្លៃ `if` `map` `try_files` ឬ redirect ផ្ទៃក្នុងទេ។",
      ],
    ],
    errors: [
      [
        ['"No location blocks found"', '"No location blocks found"'],
        ["The text has no `location` block or the braces are broken.", "អត្ថបទគ្មាន block `location` ឬ brace ខូច។"],
        ["Paste a complete `server { ... }` or the `location` blocks only.", "បិទភ្ជាប់ `server { ... }` ពេញ ឬតែ block `location`។"],
      ],
      [
        ["A regex location wins when you expected the prefix", "location regex ឈ្នះ ពេលអ្នករំពឹង prefix"],
        [
          "Regex locations are checked after the best prefix unless it is `^~` or `=`.",
          "location regex ត្រូវបានពិនិត្យបន្ទាប់ពី prefix ល្អបំផុត លុះត្រាតែវាជា `^~` ឬ `=`។",
        ],
        ["Add `^~` to the prefix or use an exact `=` match.", "បន្ថែម `^~` ទៅ prefix ឬប្រើការផ្គូផ្គង `=` ត្រឹមត្រូវ។"],
      ],
      [
        ["`//` or `/./` in the URI changes the result", "`//` ឬ `/./` ក្នុង URI ផ្លាស់ប្តូរលទ្ធផល"],
        ["`merge_slashes` and path normalisation happen before matching.", "`merge_slashes` និងការធ្វើឲ្យ path ធម្មតាកើតឡើងមុនការផ្គូផ្គង។"],
        ["Test with and without `mergeSlashes` to see both behaviours.", "សាកល្បងជាមួយនិងគ្មាន `mergeSlashes` ដើម្បីមើលអាកប្បកិរិយាទាំងពីរ។"],
      ],
    ],
    security: [
      [
        "Everything runs in your browser; the configuration is not sent anywhere. Do not paste real secrets (keys, passwords) into the config box.",
        "អ្វីៗដំណើរការក្នុងកម្មវិធីរុករក; ការកំណត់មិនត្រូវបានផ្ញើទៅណាទេ។ កុំបិទភ្ជាប់អាថ៌កំបាំងពិត (key ពាក្យសម្ងាត់) ទៅក្នុងប្រអប់ config។",
      ],
      [
        "Check upload and temp directories with this tool: a regex `location` for scripts must never apply to user-writable paths.",
        "ពិនិត្យថត upload និង temp ដោយឧបករណ៍នេះ៖ location regex សម្រាប់ script មិនត្រូវអនុវត្តលើ path ដែលអ្នកប្រើសរសេរបានដាច់ខាត។",
      ],
    ],
    verify: [
      [
        ["Check the real server (prints the matching body)", "ពិនិត្យម៉ាស៊ីនមេពិត (បោះពុម្ព body ដែលត្រូវនឹង)"],
        "curl -s http://localhost/images/a.png",
      ],
      [["Debug location choice in the real nginx", "debug ការជ្រើស location ក្នុង nginx ពិត"], "sudo nginx -T | grep -n 'location'"],
    ],
    checkConfig: true,
    links: [
      [["How nginx processes a request (location)", "របៀបដែល nginx ដំណើរការសំណើ (location)"], `${NGINX_ORG}http/request_processing.html`],
      [["location directive", "directive location"], `${NGINX_ORG}http/ngx_http_core_module.html#location`],
      [["Server names and regular expressions", "Server names និង regular expression"], `${NGINX_ORG}http/server_names.html#regex_names`],
    ],
    related: [
      "nginx-location-block-generator",
      "nginx-rewrite-rule-tester",
      "nginx-regex-tester",
      "nginx-config-validator",
      "nginx-path-routing-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ rewrite tester
  {
    slug: "nginx-rewrite-rule-tester",
    overview: [
      "Applies `rewrite` rules to the URIs you type and shows each step: which regular expression matched, the captured groups, the new URI, and the flag effect (`last`, `break`, `redirect` `302`, `permanent` `301`). It stops at a redirect, reports internal restarts and detects rewrite cycles (nginx returns `500` after 10 internal redirects).",
      "អនុវត្តច្បាប់ `rewrite` លើ URI ដែលអ្នកវាយ ហើយបង្ហាញគ្រប់ជំហាន៖ regular expression ណាត្រូវនឹង ក្រុមដែលចាប់បាន URI ថ្មី និងឥទ្ធិពលនៃ flag (`last`, `break`, `redirect` `302`, `permanent` `301`)។ វាឈប់នៅ redirect រាយការណ៍ការចាប់ផ្តើមផ្ទៃក្នុងឡើងវិញ និងរកឃើញ rewrite cycle (nginx ត្រឡប់ `500` បន្ទាប់ពី redirect ផ្ទៃក្នុង 10 ដង)។",
    ],
    purpose: [
      "`rewrite` is easy to get wrong: a missing `^`, greedy `.*`, forgotten `?` for query strings, or `last` versus `break`. Checking the result for ten representative URLs finds mistakes before they become SEO losses or loops.",
      "`rewrite` ងាយខុស៖ ខ្វះ `^` `.*` លោភលន់ ភ្លេច `?` សម្រាប់ query string ឬ `last` ធៀបនឹង `break`។ ការពិនិត្យលទ្ធផលសម្រាប់ URL តំណាងដប់រកឃើញកំហុសមុនវាក្លាយជាការបាត់បង់ SEO ឬ loop។",
    ],
    whenToUse: [
      "Use it when migrating URLs, adding pretty URLs or when a redirect loops. For simple redirects prefer `return 301` and the URL Redirect Generator.",
      "ប្រើពេលធ្វើចំណាកស្រុក URL បន្ថែម URL ស្អាត ឬពេល redirect loop។ សម្រាប់ redirect សាមញ្ញ ពេញចិត្ត `return 301` និង URL Redirect Generator។",
    ],
    steps: [
      [
        "Paste `rewrite` lines or a `location` block; the tool reads every `rewrite` directive in order.",
        "បិទភ្ជាប់បន្ទាត់ `rewrite` ឬ block `location`; ឧបករណ៍អានគ្រប់ directive `rewrite` តាមលំដាប់។",
      ],
      [
        "Add URIs to test, one per line (with `?query` if you use it); choose the `$host` value.",
        "បន្ថែម URI ដែលត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់ (ជាមួយ `?query` បើអ្នកប្រើ); ជ្រើសតម្លៃ `$host`។",
      ],
      [
        "Check the final URI, the HTTP status for redirects and the steps; fix the order or flags.",
        "ពិនិត្យ URI ចុងក្រោយ HTTP status សម្រាប់ redirect និងជំហាន; ជួសជុលលំដាប់ ឬ flag។",
      ],
    ],
    options: [
      [
        "config",
        [
          "`rewrite regex replacement [flag];` lines, or a `location`/`server` block that contains them.",
          "បន្ទាត់ `rewrite regex replacement [flag];` ឬ block `location`/`server` ដែលមានវា។",
        ],
        "(sample rewrite rules)",
      ],
      [
        "uris",
        ["URIs to test, one per line, up to 500.", "URI ដែលត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់ រហូតដល់ 500។"],
        "/old/page.html\n/blog/2024/05/hello",
      ],
      [
        "host",
        [
          "Value of `$host` used when the replacement starts with `http://$host` or `https://$host`.",
          "តម្លៃនៃ `$host` ដែលប្រើពេល replacement ចាប់ផ្តើមដោយ `http://$host` ឬ `https://$host`។",
        ],
        "example.com",
        ["example.com", "localhost"],
      ],
    ],
    directives: ["rewrite", "return", "break", "if", "rewrite_log"],
    basic: [
      ex(
        ["Three typical rules", "ច្បាប់ធម្មតាបី"],
        `rewrite ^/old/(.*)$ /new/$1 permanent;
rewrite "^/blog/([0-9]{4})/([0-9]{2})/(.*)$" /posts/$1-$2/$3 last;
rewrite ^/download/(.*)$ /files/$1 break;`,
        {
          verify: false,
          output:
            "/old/page.html -> /new/page.html  (HTTP 301 redirect)\n/blog/2024/05/hello -> /posts/2024-05/hello  (internal, last)\n/download/a.zip?x=1 -> /files/a.zip?x=1  (internal, break)\n/other -> /other  (no rule matched)",
        },
      ),
    ],
    advanced: [
      ex(
        ["A loop and its fix", "loop និងការជួសជុលរបស់វា"],
        `# loops: the replacement matches the same rule again
rewrite ^/(.*)$ /app/$1 last;

# fixed: do not match what is already rewritten
rewrite ^/(?!app/)(.*)$ /app/$1 last;`,
        {
          verify: false,
          description: [
            "The tester reports `500 rewrite cycle` for the first form; nginx logs `rewrite or internal redirection cycle`.",
            "ឧបករណ៍សាកល្បងរាយការណ៍ `500 rewrite cycle` សម្រាប់ទម្រង់ទីមួយ; nginx កត់ត្រា `rewrite or internal redirection cycle`។",
          ],
        },
      ),
      ex(
        ["Use a map for many redirects instead of many rewrites", "ប្រើ map សម្រាប់ redirect ច្រើន ជំនួស rewrite ច្រើន"],
        `map $request_uri $new_uri {
    /old-about  /about;
    /old-contact /contact;
    ~^/legacy/(.*)$ /archive/$1;
}

server {
    listen 80;
    server_name example.com;

    if ($new_uri) {
        return 301 $new_uri;
    }
}`,
        {
          description: [
            "A `map` is evaluated once and is much easier to maintain than hundreds of `rewrite` lines.",
            "`map` ត្រូវបានវាយតម្លៃម្តង ហើយងាយថែទាំជាងបន្ទាត់ `rewrite` រាប់រយ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Verify a URL migration list before going live.", "ផ្ទៀងផ្ទាត់បញ្ជីចំណាកស្រុក URL មុនចេញផ្សាយ។"],
      [
        "Debug why query strings disappear (`?` at the end of the replacement removes them).",
        "debug ហេតុអ្វី query string បាត់ (`?` នៅចុង replacement លុបវា)។",
      ],
    ],
    practices: [
      ["Anchor patterns with `^` and `$`, avoid `.*` in the middle.", "ភ្ជាប់ pattern ដោយ `^` និង `$` ចៀសវាង `.*` នៅកណ្តាល។"],
      [
        "Prefer `return 301 https://host$request_uri;` for plain redirects; use `rewrite` only when you need captures.",
        "ពេញចិត្ត `return 301 https://host$request_uri;` សម្រាប់ redirect ធម្មតា; ប្រើ `rewrite` តែពេលអ្នកត្រូវការ capture។",
      ],
      [
        "Turn on `rewrite_log on;` with `error_log ... notice;` temporarily to see real decisions.",
        "បើក `rewrite_log on;` ជាមួយ `error_log ... notice;` ជាបណ្តោះអាសន្ន ដើម្បីមើលការសម្រេចចិត្តពិត។",
      ],
    ],
    errors: [
      [
        ['"No rewrite directives found"', '"No rewrite directives found"'],
        ["The text has no `rewrite` line (maybe `return` or `if`).", "អត្ថបទគ្មានបន្ទាត់ `rewrite` (ប្រហែល `return` ឬ `if`)។"],
        ["Paste the lines that use `rewrite`.", "បិទភ្ជាប់បន្ទាត់ដែលប្រើ `rewrite`។"],
      ],
      [
        ["`500 rewrite cycle`", "`500 rewrite cycle`"],
        [
          "After a `last` the new URI is matched again and returns to the same rule 10 times.",
          "បន្ទាប់ពី `last` URI ថ្មីត្រូវបានផ្គូផ្គងម្តងទៀត ហើយត្រឡប់ទៅច្បាប់ដូចគ្នា 10 ដង។",
        ],
        ["Add a negative lookahead (`(?!app/)`) or use `break`.", "បន្ថែម negative lookahead (`(?!app/)`) ឬប្រើ `break`។"],
      ],
      [
        ["Query string lost or duplicated", "query string បាត់ ឬស្ទួន"],
        [
          "nginx appends the original query unless the replacement ends with `?`.",
          "nginx បន្ថែម query ដើម លុះត្រាតែ replacement បញ្ចប់ដោយ `?`។",
        ],
        ["End with `?` to drop it; use `$args` to move it.", "បញ្ចប់ដោយ `?` ដើម្បីលុបវា; ប្រើ `$args` ដើម្បីផ្លាស់ទីវា។"],
      ],
      [
        ["`rewrite` inside `if` behaves strangely", "`rewrite` ក្នុង `if` ដំណើរការចម្លែក"],
        [
          "`if` in `location` is evil: only `return` and `rewrite ... last` are reliable there.",
          "`if` ក្នុង `location` គឺអាក្រក់៖ មានតែ `return` និង `rewrite ... last` ទេដែលអាចទុកចិត្តបានក្នុងនោះ។",
        ],
        ["Use `map`, `try_files` or separate `location` blocks.", "ប្រើ `map` `try_files` ឬ block `location` ដាច់ដោយឡែក។"],
      ],
    ],
    security: [
      [
        "Runs in your browser only. Never build a rewrite from user input (`rewrite ^ $arg_next redirect;`): it creates an open redirect.",
        "ដំណើរការក្នុងកម្មវិធីរុករកតែប៉ុណ្ណោះ។ កុំបង្កើត rewrite ពី input របស់អ្នកប្រើ (`rewrite ^ $arg_next redirect;`)៖ វាបង្កើត open redirect។",
      ],
      [
        "Regular expressions with nested quantifiers can be slow (ReDoS): keep patterns simple.",
        "regular expression ដែលមាន quantifier ដាក់ក្នុងគ្នាអាចយឺត (ReDoS)៖ ទុក pattern ឲ្យសាមញ្ញ។",
      ],
    ],
    verify: [
      [["Follow the real redirect", "តាម redirect ពិត"], "curl -sSI http://localhost/old/page.html | grep -iE '^(HTTP|location)'"],
      [
        ["Log rewrites in the real nginx (temporary)", "កត់ត្រា rewrite ក្នុង nginx ពិត (បណ្តោះអាសន្ន)"],
        "sudo grep -i rewrite /var/log/nginx/error.log | tail",
      ],
    ],
    links: [
      [["Module ngx_http_rewrite_module", "Module ngx_http_rewrite_module"], `${NGINX_ORG}http/ngx_http_rewrite_module.html`],
      [["Converting rewrite rules", "ការបម្លែងច្បាប់ rewrite"], `${NGINX_ORG}http/converting_rewrite_rules.html`],
      [
        ["If is evil (nginx wiki)", "If is evil (nginx wiki)"],
        "https://github.com/nginxinc/nginx-wiki/blob/master/source/start/topics/depth/ifisevil.rst",
      ],
    ],
    related: [
      "nginx-url-rewrite-generator",
      "nginx-url-redirect-generator",
      "nginx-location-matching-tester",
      "nginx-regex-tester",
      "nginx-path-routing-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ regex tester
  {
    slug: "nginx-regex-tester",
    overview: [
      "Tests a PCRE regular expression the way nginx uses it in `location ~`, `rewrite`, `map` and `server_name`: for each sample string it shows match or no match, numbered captures `$1`, `$2`, named captures `$name`, and how to use them. A switch selects `~*` (case insensitive).",
      "សាកល្បង PCRE regular expression តាមរបៀបដែល nginx ប្រើក្នុង `location ~`, `rewrite`, `map` និង `server_name`៖ សម្រាប់ខ្សែគំរូនីមួយៗវាបង្ហាញត្រូវ ឬមិនត្រូវ capture ជាលេខ `$1`, `$2` capture មានឈ្មោះ `$name` និងរបៀបប្រើវា។ ប៊ូតុងជ្រើស `~*` (មិនប្រកាន់អក្សរធំតូច)។",
    ],
    purpose: [
      'nginx regular expressions have their own quirks: no `/.../` delimiters, curly braces need quoting (`"^/a/[0-9]{3}$"`), named captures use `(?<name>...)`, and the match is on the normalised URI without the query. Testing separately avoids reload cycles.',
      'regular expression របស់ nginx មានចំណុចពិសេសរបស់វា៖ គ្មាន delimiter `/.../` ដង្កៀបអង្កាញ់ត្រូវការ quote (`"^/a/[0-9]{3}$"`) capture មានឈ្មោះប្រើ `(?<name>...)` ហើយការផ្គូផ្គងលើ URI ធម្មតាដោយគ្មាន query។ ការសាកល្បងដោយឡែកចៀសវាងវដ្ត reload។',
    ],
    whenToUse: [
      "Use it before putting a regex into `location`, `rewrite` or `map`, and to explain why a pattern does not match a URL.",
      "ប្រើមុនដាក់ regex ក្នុង `location` `rewrite` ឬ `map` និងដើម្បីពន្យល់ថាហេតុអ្វី pattern មិនត្រូវនឹង URL។",
    ],
    steps: [
      [
        "Enter the pattern exactly as you would write it after `~` (no slashes around it).",
        "បញ្ចូល pattern ដូចអ្នកសរសេរវាបន្ទាប់ពី `~` (គ្មាន slash ព័ទ្ធជុំវិញ)។",
      ],
      [
        "Add sample strings, one per line: URIs that must match and URIs that must not.",
        "បន្ថែមខ្សែគំរូ មួយក្នុងមួយបន្ទាត់៖ URI ដែលត្រូវតែត្រូវ និង URI ដែលមិនត្រូវតែត្រូវ។",
      ],
      ["Check the captures, then copy the usage snippet into your config.", "ពិនិត្យ capture បន្ទាប់មកចម្លង snippet ប្រើទៅក្នុង config របស់អ្នក។"],
    ],
    options: [
      [
        "pattern",
        [
          "The regular expression as written after `~` or `~*`, with named captures as `(?<name>...)`.",
          "regular expression ដូចសរសេរបន្ទាប់ពី `~` ឬ `~*` ជាមួយ capture មានឈ្មោះជា `(?<name>...)`។",
        ],
        "^/user/(?<id>[0-9]+)/(.*)$",
      ],
      ["samples", ["Test strings, one per line.", "ខ្សែសាកល្បង មួយក្នុងមួយបន្ទាត់។"], "/user/42/profile\n/user/abc/profile\n/USER/7/x"],
      ["caseInsensitive", ["Use `~*` (case insensitive) instead of `~`.", "ប្រើ `~*` (មិនប្រកាន់អក្សរធំតូច) ជំនួស `~`។"], "false"],
      [
        "showUsage",
        ["Print how to use the captures in `location`, `rewrite` and `map`.", "បោះពុម្ពរបៀបប្រើ capture ក្នុង `location` `rewrite` និង `map`។"],
        "true",
      ],
    ],
    directives: ["location", "rewrite", "map", "server_name"],
    basic: [
      ex(
        ["Named capture in a location", "capture មានឈ្មោះក្នុង location"],
        `location ~ ^/user/(?<id>[0-9]+)/(.*)$ {
    proxy_pass http://127.0.0.1:3000/profiles/$id/$2;
}`,
        {
          output:
            "/user/42/profile -> match  $1=42 $2=profile  $id=42\n/user/abc/profile -> no match\n/USER/7/x -> no match (use ~* for case insensitive)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Curly braces need quotes; map with a regex key", "ដង្កៀបអង្កាញ់ត្រូវការ quote; map ជាមួយ key regex"],
        `map $uri $is_numeric_id {
    default 0;
    "~^/items/[0-9]{1,6}$" 1;
}

server {
    listen 80;
    server_name ~^(?<sub>[a-z0-9-]+)\\.example\\.com$;

    location ~* "\\.(?:jpe?g|png|gif|webp)$" {
        expires 30d;
    }
}`,
        {
          description: [
            'Without quotes nginx reads `{1,6}` as a block and reports `directive "map" is not terminated by ";"`.',
            'បើគ្មាន quote nginx អាន `{1,6}` ជា block ហើយរាយការណ៍ `directive "map" is not terminated by ";"`។',
          ],
        },
      ),
    ],
    useCases: [
      ["Check a `server_name` regex that extracts the subdomain into `$sub`.", "ពិនិត្យ regex `server_name` ដែលដកស្រង់ subdomain ទៅ `$sub`។"],
      ["Test a file extension pattern against uppercase variants (`.JPG`).", "សាកល្បង pattern ផ្នែកបន្ថែមឯកសារជាមួយបំរែបំរួលអក្សរធំ (`.JPG`)។"],
    ],
    practices: [
      [
        "Anchor with `^` and `$`; prefer non-capturing groups `(?:...)` when you do not need `$1`.",
        "ភ្ជាប់ដោយ `^` និង `$`; ពេញចិត្តក្រុមមិនចាប់ `(?:...)` ពេលអ្នកមិនត្រូវការ `$1`។",
      ],
      [
        "Name captures that you reuse; numbered captures are overwritten by a later regex in the same request.",
        "ដាក់ឈ្មោះ capture ដែលអ្នកប្រើឡើងវិញ; capture ជាលេខត្រូវបានសរសេរជាន់ដោយ regex ក្រោយក្នុងសំណើដូចគ្នា។",
      ],
      ["Keep the pattern linear: avoid nested quantifiers like `(a+)+`.", "ទុក pattern ជាលីនេអ៊ែរ៖ ចៀសវាង quantifier ដាក់ក្នុងគ្នាដូច `(a+)+`។"],
    ],
    errors: [
      [
        [
          "`pcre2_compile() failed` / `pcre_compile() failed` in nginx -t",
          "`pcre2_compile() failed` / `pcre_compile() failed` ក្នុង nginx -t",
        ],
        ["Invalid regex (unbalanced parenthesis, bad escape).", "regex មិនត្រឹមត្រូវ (វង់ក្រចកមិនស្មើ escape ខុស)។"],
        ["The tester shows the same compile error; fix the pattern first.", "ឧបករណ៍សាកល្បងបង្ហាញកំហុសចងក្រងដូចគ្នា; ជួសជុល pattern មុន។"],
      ],
      [
        ["Pattern matches in the tester but not in nginx", "pattern ត្រូវក្នុងឧបករណ៍សាកល្បង ប៉ុន្តែមិនត្រូវក្នុង nginx"],
        [
          "nginx matches the decoded, normalised URI without the query (`$uri`), not `$request_uri`.",
          "nginx ផ្គូផ្គង URI ដែលបានឌិកូដ និងធ្វើឲ្យធម្មតាដោយគ្មាន query (`$uri`) មិនមែន `$request_uri`។",
        ],
        [
          "Test the path only; use `$args` or `$request_uri` in a `map` when you need the query.",
          "សាកល្បងតែ path; ប្រើ `$args` ឬ `$request_uri` ក្នុង `map` ពេលអ្នកត្រូវការ query។",
        ],
      ],
      [
        ["`unknown directive` after `{n,m}`", "`unknown directive` បន្ទាប់ពី `{n,m}`"],
        ["Unquoted curly braces start a block.", "ដង្កៀបអង្កាញ់ដែលគ្មាន quote ចាប់ផ្តើម block។"],
        ["Wrap the whole pattern in double quotes.", "ព័ទ្ធ pattern ទាំងមូលដោយ double quote។"],
      ],
    ],
    security: [
      [
        "Runs in your browser only. A regex that matches too much (`~ \\.php`) can expose files: anchor it with `$`.",
        "ដំណើរការក្នុងកម្មវិធីរុករកតែប៉ុណ្ណោះ។ regex ដែលត្រូវច្រើនពេក (`~ \\.php`) អាចបង្ហាញឯកសារ៖ ភ្ជាប់វាដោយ `$`។",
      ],
      [
        "Catastrophic backtracking in a regex used per request is a denial-of-service risk.",
        "backtracking មហន្តរាយក្នុង regex ដែលប្រើក្នុងមួយសំណើ ជាហានិភ័យ denial-of-service។",
      ],
    ],
    verify: [
      [["Test with a real request", "សាកល្បងជាមួយសំណើពិត"], "curl -sS -o /dev/null -w '%{http_code}\\n' http://localhost/user/42/profile"],
      [["Check PCRE support of the build", "ពិនិត្យការគាំទ្រ PCRE នៃ build"], "nginx -V 2>&1 | grep -io 'pcre[^ ]*'"],
    ],
    checkConfig: true,
    links: [
      [
        ["nginx: regular expressions (server_names)", "nginx: regular expressions (server_names)"],
        `${NGINX_ORG}http/server_names.html#regex_names`,
      ],
      [["PCRE2 syntax", "PCRE2 syntax"], "https://www.pcre.org/current/doc/html/pcre2syntax.html"],
      [["Module ngx_http_map_module", "Module ngx_http_map_module"], `${NGINX_ORG}http/ngx_http_map_module.html`],
    ],
    related: [
      "nginx-location-matching-tester",
      "nginx-rewrite-rule-tester",
      "nginx-location-block-generator",
      "nginx-user-agent-blocker",
      "nginx-url-rewrite-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ mime type checker
  {
    slug: "nginx-mime-type-checker",
    overview: [
      "Checks the `Content-Type` that a file is served with against the type expected for its extension (`.js` -> `text/javascript`, `.css` -> `text/css`, `.wasm` -> `application/wasm`, `.svg` -> `image/svg+xml`, `.woff2` -> `font/woff2`), and flags a missing type, a missing charset on text types, an HTML fallback returned for a missing file and a missing `X-Content-Type-Options: nosniff`.",
      "ពិនិត្យ `Content-Type` ដែលឯកសារត្រូវបានបម្រើជាមួយប្រៀបធៀបនឹងប្រភេទដែលរំពឹងសម្រាប់ផ្នែកបន្ថែមរបស់វា (`.js` -> `text/javascript`, `.css` -> `text/css`, `.wasm` -> `application/wasm`, `.svg` -> `image/svg+xml`, `.woff2` -> `font/woff2`) ហើយសម្គាល់ប្រភេទដែលបាត់ charset ដែលបាត់លើប្រភេទអក្សរ ការថយក្រោយ HTML ដែលត្រឡប់សម្រាប់ឯកសារដែលបាត់ និង `X-Content-Type-Options: nosniff` ដែលបាត់។",
    ],
    purpose: [
      "Browsers refuse scripts and styles served as `text/html` or `application/octet-stream` when `nosniff` is on. The classic cause is a single-page app fallback that returns `index.html` for a missing `.js` file, or a `mime.types` file that lacks a new extension.",
      "កម្មវិធីរុករកបដិសេធ script និង style ដែលបម្រើជា `text/html` ឬ `application/octet-stream` ពេល `nosniff` បើក។ មូលហេតុបុរាណគឺ fallback របស់ single-page app ដែលត្រឡប់ `index.html` សម្រាប់ឯកសារ `.js` ដែលបាត់ ឬឯកសារ `mime.types` ដែលខ្វះផ្នែកបន្ថែមថ្មី។",
    ],
    whenToUse: [
      'Use it when a page is blank with the console error "Refused to execute script ... MIME type", when fonts or WebAssembly fail to load, or after adding a new file type.',
      'ប្រើពេលទំព័រទទេជាមួយកំហុស console "Refused to execute script ... MIME type" ពេល font ឬ WebAssembly ផ្ទុកមិនបាន ឬក្រោយបន្ថែមប្រភេទឯកសារថ្មី។',
    ],
    steps: [
      [
        "Enter the full URL of the asset, for example `https://example.com/static/app.js`.",
        "បញ្ចូល URL ពេញនៃ asset ឧទាហរណ៍ `https://example.com/static/app.js`។",
      ],
      ["Compare the served type with the expected type and read the findings.", "ប្រៀបធៀបប្រភេទដែលបម្រើជាមួយប្រភេទដែលរំពឹង ហើយអានការរកឃើញ។"],
      [
        "Add the type to `types {}` or `include mime.types`, set `charset`, reload and test again.",
        "បន្ថែមប្រភេទទៅ `types {}` ឬ `include mime.types` កំណត់ `charset` reload ហើយសាកល្បងម្តងទៀត។",
      ],
    ],
    options: net(
      ["Public mode: URL of one file; the extension of its path is used.", "របៀប public៖ URL នៃឯកសារមួយ; ផ្នែកបន្ថែមនៃ path របស់វាត្រូវបានប្រើ។"],
      ["Local mode: output of `curl -sSI URL` for the file.", "របៀប local៖ លទ្ធផលនៃ `curl -sSI URL` សម្រាប់ឯកសារ។"],
      "https://example.com/static/app.js",
    ),
    directives: ["default_type", "try_files", "add_header"],
    basic: [
      ex(
        ["mime.types plus a few extra types", "mime.types បូកប្រភេទបន្ថែមពីរបី"],
        `include /etc/nginx/mime.types;
default_type application/octet-stream;

types {
    application/wasm wasm;
    font/woff2 woff2;
    application/manifest+json webmanifest;
}`,
        { verify: false, output: "$ curl -sSI https://example.com/static/app.wasm | grep -i content-type\ncontent-type: application/wasm" },
      ),
    ],
    advanced: [
      ex(
        ["Return 404 for missing assets instead of the SPA fallback", "ត្រឡប់ 404 សម្រាប់ asset ដែលបាត់ ជំនួស SPA fallback"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/app;

    location ~* \\.(?:js|css|map|png|jpg|svg|woff2?|wasm)$ {
        try_files $uri =404;
        add_header X-Content-Type-Options "nosniff" always;
    }

    location / {
        try_files $uri /index.html;
    }
}`,
        {
          description: [
            "Without the first block a missing `/assets/app.abc123.js` returns `index.html` as `text/html` with status `200`; the browser then refuses it as a script.",
            "បើគ្មាន block ទីមួយ `/assets/app.abc123.js` ដែលបាត់ត្រឡប់ `index.html` ជា `text/html` ជាមួយ status `200`; កម្មវិធីរុករកបន្ទាប់មកបដិសេធវាជា script។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Fix a Vue or React app that shows a blank page after a new deployment removed old hashed files.",
        "ជួសជុលកម្មវិធី Vue ឬ React ដែលបង្ហាញទំព័រទទេក្រោយ deploy ថ្មីលុបឯកសារ hash ចាស់។",
      ],
      [
        "Make `.wasm` and `.mjs` work (streaming compilation requires `application/wasm`).",
        "ធ្វើឲ្យ `.wasm` និង `.mjs` ដំណើរការ (streaming compilation ត្រូវការ `application/wasm`)។",
      ],
    ],
    practices: [
      ["Always `include mime.types;` and only add the missing extensions.", "`include mime.types;` ជានិច្ច ហើយបន្ថែមតែផ្នែកបន្ថែមដែលបាត់។"],
      ["Send `charset utf-8;` and `X-Content-Type-Options: nosniff`.", "ផ្ញើ `charset utf-8;` និង `X-Content-Type-Options: nosniff`។"],
      [
        "Keep `default_type` as `application/octet-stream` so unknown files download instead of rendering.",
        "ទុក `default_type` ជា `application/octet-stream` ដើម្បីឲ្យឯកសារមិនស្គាល់ទាញយកជំនួសការ render។",
      ],
    ],
    errors: [
      [
        ["MIME_MISMATCH", "MIME_MISMATCH"],
        [
          "The type differs from the expected one for the extension (for example `.js` as `text/plain`).",
          "ប្រភេទខុសពីប្រភេទដែលរំពឹងសម្រាប់ផ្នែកបន្ថែម (ឧទាហរណ៍ `.js` ជា `text/plain`)។",
        ],
        ["Fix `mime.types` or the `types {}` block.", "ជួសជុល `mime.types` ឬ block `types {}`។"],
      ],
      [
        ["MIME_HTML_FALLBACK", "MIME_HTML_FALLBACK"],
        [
          "A request for a file extension returned HTML: `try_files ... /index.html` served the fallback for a missing file.",
          "សំណើសម្រាប់ផ្នែកបន្ថែមឯកសារត្រឡប់ HTML៖ `try_files ... /index.html` បម្រើ fallback សម្រាប់ឯកសារដែលបាត់។",
        ],
        [
          "Add the `location ~* \\.(js|css|...)$ { try_files $uri =404; }` block above.",
          "បន្ថែម block `location ~* \\.(js|css|...)$ { try_files $uri =404; }` ខាងលើ។",
        ],
      ],
      [
        ["MIME_NO_CHARSET / MIME_NO_NOSNIFF", "MIME_NO_CHARSET / MIME_NO_NOSNIFF"],
        ["Text type without charset; no `nosniff` header.", "ប្រភេទអក្សរគ្មាន charset; គ្មាន header `nosniff`។"],
        [
          '`charset utf-8;` and `add_header X-Content-Type-Options "nosniff" always;`.',
          '`charset utf-8;` និង `add_header X-Content-Type-Options "nosniff" always;`។',
        ],
      ],
      [
        ["MIME_UNKNOWN_EXT", "MIME_UNKNOWN_EXT"],
        [
          "The extension is not in the bundled table, so nothing can be compared.",
          "ផ្នែកបន្ថែមមិនមានក្នុងតារាងដែលភ្ជាប់ ដូច្នេះគ្មានអ្វីអាចប្រៀបធៀបបានទេ។",
        ],
        ["Verify manually against the IANA media types registry.", "ផ្ទៀងផ្ទាត់ដោយដៃជាមួយ IANA media types registry។"],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "`nosniff` stops browsers from guessing a dangerous type for user uploads: serve uploads from a separate domain with `Content-Disposition: attachment`.",
        "`nosniff` ឈប់កម្មវិធីរុករកមិនឲ្យទាយប្រភេទគ្រោះថ្នាក់សម្រាប់ upload របស់អ្នកប្រើ៖ បម្រើ upload ពីដែនដាច់ដោយឡែកជាមួយ `Content-Disposition: attachment`។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [PUBLIC_HTTP],
    verify: [
      [
        ["Type of one file", "ប្រភេទនៃឯកសារមួយ"],
        "curl -sSI https://example.com/static/app.js | grep -iE '^(content-type|x-content-type-options)'",
      ],
      ...(localVerify() ?? []),
    ],
    links: [
      [["Module ngx_http_core_module: types", "Module ngx_http_core_module: types"], `${NGINX_ORG}http/ngx_http_core_module.html#types`],
      [["IANA media types", "IANA media types"], "https://www.iana.org/assignments/media-types/media-types.xhtml"],
      [["RFC 9110: Content-Type", "RFC 9110: Content-Type"], "https://www.rfc-editor.org/rfc/rfc9110#name-content-type"],
    ],
    related: [
      "nginx-http-response-checker",
      "nginx-spa-config-generator",
      "nginx-static-file-cache-generator",
      "nginx-security-headers-generator",
      "nginx-compression-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ compression checker
  {
    slug: "nginx-compression-checker",
    overview: [
      "Requests a URL with `Accept-Encoding: gzip, br` and reports whether the response is compressed (`gzip`, `br`), whether Brotli is available, whether `Vary: Accept-Encoding` is set, and whether the content is compressible or too small to matter.",
      "ស្នើ URL ជាមួយ `Accept-Encoding: gzip, br` ហើយរាយការណ៍ថាតើចម្លើយត្រូវបានបង្ហាប់ (`gzip`, `br`) តើ Brotli មាន តើ `Vary: Accept-Encoding` ត្រូវបានកំណត់ និងថាតើមាតិកាអាចបង្ហាប់បាន ឬតូចពេកមិនសំខាន់។",
    ],
    purpose: [
      "Compression often cuts text transfer by 70% and is the cheapest speed gain. It silently fails when `gzip_types` omits the type, the proxy asks the backend for compressed data, or `Vary` is missing and a cache serves gzip to a client that cannot read it.",
      "ការបង្ហាប់ជារឿយៗកាត់បន្ថយការផ្ទេរអក្សរ 70% ហើយជាការកើនល្បឿនថោកបំផុត។ វាបរាជ័យដោយស្ងាត់ៗពេល `gzip_types` ខ្វះប្រភេទ proxy សុំទិន្នន័យបង្ហាប់ពី backend ឬ `Vary` បាត់ ហើយ cache បម្រើ gzip ទៅ client ដែលមិនអាចអានវា។",
    ],
    whenToUse: [
      "Use it after enabling `gzip` or Brotli, when pages feel slow on mobile, or when a CDN seems to serve uncompressed files.",
      "ប្រើក្រោយបើក `gzip` ឬ Brotli ពេលទំព័រហាក់យឺតលើទូរស័ព្ទ ឬពេល CDN ហាក់បម្រើឯកសារមិនបង្ហាប់។",
    ],
    steps: [
      [
        "Use a text URL (HTML, CSS, JS, JSON): images and videos are already compressed.",
        "ប្រើ URL អក្សរ (HTML, CSS, JS, JSON)៖ រូបភាពនិងវីដេអូត្រូវបានបង្ហាប់រួចហើយ។",
      ],
      [
        "Read the encoding line, the size, and the findings about Brotli and `Vary`.",
        "អានបន្ទាត់ encoding ទំហំ និងការរកឃើញអំពី Brotli និង `Vary`។",
      ],
      [
        "Tune `gzip_types`, `gzip_min_length` and `gzip_comp_level`; test again.",
        "កែ `gzip_types` `gzip_min_length` និង `gzip_comp_level`; សាកល្បងម្តងទៀត។",
      ],
    ],
    options: net(
      ["Public mode: URL of a text resource.", "របៀប public៖ URL នៃធនធានអក្សរ។"],
      [
        "Local mode: output of `curl -sSI -H 'Accept-Encoding: gzip, br' URL`.",
        "របៀប local៖ លទ្ធផលនៃ `curl -sSI -H 'Accept-Encoding: gzip, br' URL`។",
      ],
    ),
    directives: ["gzip", "gzip_types", "gzip_vary", "gzip_proxied", "gzip_min_length", "gzip_comp_level"],
    basic: [
      ex(
        ["A solid gzip setup", "ការតំឡើង gzip ដ៏រឹងមាំ"],
        `gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_types text/plain text/css text/javascript application/javascript application/json application/xml image/svg+xml;`,
        {
          verify: false,
          output:
            "$ curl -sSI -H 'Accept-Encoding: gzip, br' https://example.com/app.js | grep -iE 'content-encoding|vary'\ncontent-encoding: gzip\nvary: Accept-Encoding",
        },
      ),
    ],
    advanced: [
      ex(
        ["Full config with gzip_static for precompressed files", "config ពេញជាមួយ gzip_static សម្រាប់ឯកសារបង្ហាប់ជាមុន"],
        `events {}

http {
    include /etc/nginx/mime.types;
    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/javascript application/json image/svg+xml;

    server {
        listen 8081;
        root /usr/share/nginx/html;

        location /assets/ {
            gzip_static on;
            expires 30d;
        }
    }
}`,
        {
          description: [
            "`gzip_static on` serves `app.js.gz` if it exists, with no CPU cost per request (module `ngx_http_gzip_static_module`, included in official packages).",
            "`gzip_static on` បម្រើ `app.js.gz` បើមាន ដោយគ្មានថ្លៃ CPU ក្នុងមួយសំណើ (module `ngx_http_gzip_static_module` មានក្នុងកញ្ចប់ផ្លូវការ)។",
          ],
        },
      ),
    ],
    useCases: [
      ["Prove that JSON API responses are compressed after a proxy change.", "បង្ហាញថាចម្លើយ API JSON ត្រូវបានបង្ហាប់ក្រោយការផ្លាស់ប្តូរ proxy។"],
      [
        "Decide whether Brotli is worth installing (it compresses 15-20% smaller than gzip for text).",
        "សម្រេចថា Brotli ស័ក្តិសមនឹងដំឡើងឬអត់ (វាបង្ហាប់តូចជាង gzip 15-20% សម្រាប់អក្សរ)។",
      ],
    ],
    practices: [
      [
        "Do not compress images, video, zip or woff2: they are already compressed and you waste CPU.",
        "កុំបង្ហាប់រូបភាព វីដេអូ zip ឬ woff2៖ ពួកវាត្រូវបានបង្ហាប់រួចហើយ ហើយអ្នកខ្ជះខ្ជាយ CPU។",
      ],
      [
        "Level 4-6 is the sweet spot; level 9 costs far more CPU for a few percent.",
        "កម្រិត 4-6 ជាចំណុចល្អ; កម្រិត 9 ចំណាយ CPU ច្រើនជាងសម្រាប់តែប៉ុន្មានភាគរយ។",
      ],
      ["Always set `gzip_vary on` when a cache or CDN sits in front.", "កំណត់ `gzip_vary on` ជានិច្ចពេល cache ឬ CDN នៅខាងមុខ។"],
    ],
    errors: [
      [
        ["NO_COMPRESSION on a text type", "NO_COMPRESSION លើប្រភេទអក្សរ"],
        [
          "`gzip` is off, or the type is missing from `gzip_types` (only `text/html` is compressed by default).",
          "`gzip` បិទ ឬប្រភេទបាត់ពី `gzip_types` (តែ `text/html` ត្រូវបានបង្ហាប់តាមលំនាំដើម)។",
        ],
        ["Enable `gzip on;` and list the types.", "បើក `gzip on;` ហើយរាយប្រភេទ។"],
      ],
      [
        ["NO_VARY", "NO_VARY"],
        [
          "Compressed response without `Vary: Accept-Encoding`: a shared cache may send gzip to everyone.",
          "ចម្លើយបង្ហាប់ដោយគ្មាន `Vary: Accept-Encoding`៖ cache រួមអាចផ្ញើ gzip ទៅអ្នកគ្រប់គ្នា។",
        ],
        ["`gzip_vary on;`.", "`gzip_vary on;`។"],
      ],
      [
        ["Proxied responses stay uncompressed", "ចម្លើយ proxy នៅមិនបង្ហាប់"],
        [
          "Requests via a proxy contain `Via`, and `gzip_proxied` defaults to `off`.",
          "សំណើតាម proxy មាន `Via` ហើយ `gzip_proxied` លំនាំដើមជា `off`។",
        ],
        [
          "`gzip_proxied any;` (or a list such as `expired no-cache no-store private auth`).",
          "`gzip_proxied any;` (ឬបញ្ជីដូច `expired no-cache no-store private auth`)។",
        ],
      ],
      [
        ["TOO_SMALL / NOT_COMPRESSIBLE", "TOO_SMALL / NOT_COMPRESSIBLE"],
        ["The body is below `gzip_min_length` or is an image/archive type.", "body តិចជាង `gzip_min_length` ឬជាប្រភេទរូបភាព/archive។"],
        ["This is normal; do not add those types.", "នេះជារឿងធម្មតា; កុំបន្ថែមប្រភេទទាំងនោះ។"],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Compressing secret-bearing pages that reflect user input over TLS enables BREACH-style attacks: disable compression for such responses or use per-request CSRF token masking.",
        "ការបង្ហាប់ទំព័រដែលមានអាថ៌កំបាំងដែលបន្តរ input របស់អ្នកប្រើលើ TLS អនុញ្ញាតការវាយប្រហារបែប BREACH៖ បិទការបង្ហាប់សម្រាប់ចម្លើយបែបនោះ ឬប្រើ CSRF token masking ក្នុងមួយសំណើ។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [
      PUBLIC_HTTP,
      [
        "Brotli is only reported when the server sends `content-encoding: br`; the scanner asks for gzip and br.",
        "Brotli ត្រូវបានរាយការណ៍តែពេលម៉ាស៊ីនមេផ្ញើ `content-encoding: br`; ម៉ាស៊ីនស្កេនសុំ gzip និង br។",
      ],
    ],
    verify: [
      [
        ["Encoding and size with curl", "encoding និងទំហំដោយ curl"],
        "curl -sS -H 'Accept-Encoding: gzip, br' -o /dev/null -w 'size=%{size_download}\\n' https://example.com/app.js",
      ],
      [
        ["Compare with no compression", "ប្រៀបធៀបជាមួយគ្មានការបង្ហាប់"],
        "curl -sS -o /dev/null -w 'size=%{size_download}\\n' https://example.com/app.js",
      ],
      [
        ["Is the gzip_static module built in?", "តើ module gzip_static ត្រូវបាន build ឬទេ?"],
        "nginx -V 2>&1 | grep -o 'http_gzip_static_module'",
      ],
    ],
    links: [
      [["Module ngx_http_gzip_module", "Module ngx_http_gzip_module"], `${NGINX_ORG}http/ngx_http_gzip_module.html`],
      [["Module ngx_http_gzip_static_module", "Module ngx_http_gzip_static_module"], `${NGINX_ORG}http/ngx_http_gzip_static_module.html`],
      [["RFC 9110: Content-Encoding", "RFC 9110: Content-Encoding"], "https://www.rfc-editor.org/rfc/rfc9110#name-content-encoding"],
    ],
    related: [
      "nginx-gzip-compression-generator",
      "nginx-brotli-compression-generator",
      "nginx-cache-header-checker",
      "nginx-http-header-checker",
      "nginx-performance-config-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------ cache header checker
  {
    slug: "nginx-cache-header-checker",
    overview: [
      "Analyses the caching headers of a response (`Cache-Control`, `Expires`, `ETag`, `Last-Modified`, `Age`, `Pragma`, `X-Cache`, `CF-Cache-Status`) and flags a missing policy, conflicting directives, `no-cache` with `max-age`, static files with a short lifetime and no `immutable`, HTML cached for a long time, and public caching of responses with cookies.",
      "វិភាគ header caching នៃចម្លើយ (`Cache-Control`, `Expires`, `ETag`, `Last-Modified`, `Age`, `Pragma`, `X-Cache`, `CF-Cache-Status`) ហើយសម្គាល់គោលការណ៍ដែលបាត់ directive ដែលប៉ះទង្គិច `no-cache` ជាមួយ `max-age` ឯកសារ static ដែលមានអាយុខ្លីគ្មាន `immutable` HTML ដែល cache យូរ និង caching សាធារណៈនៃចម្លើយដែលមាន cookie។",
    ],
    purpose: [
      "A wrong cache header either serves stale pages for days (HTML with `max-age=31536000`) or re-downloads megabytes on every visit (static files with `no-store`). The tool reads the policy as a browser and a shared cache would and shows the practical effect.",
      "header cache ខុសបម្រើទំព័រហួសសម័យជាច្រើនថ្ងៃ (HTML ជាមួយ `max-age=31536000`) ឬទាញយកឡើងវិញរាប់មេកាបៃរាល់ការទស្សនា (ឯកសារ static ជាមួយ `no-store`)។ ឧបករណ៍អានគោលការណ៍ដូចកម្មវិធីរុករក និង cache រួមនឹងអាន ហើយបង្ហាញឥទ្ធិពលជាក់ស្តែង។",
    ],
    whenToUse: [
      'Use it when changes to your site do not appear, when a CDN refuses to cache, or when Lighthouse says "serve static assets with an efficient cache policy".',
      'ប្រើពេលការផ្លាស់ប្តូរគេហទំព័ររបស់អ្នកមិនបង្ហាញ ពេល CDN បដិសេធមិន cache ឬពេល Lighthouse និយាយ "serve static assets with an efficient cache policy"។',
    ],
    steps: [
      [
        "Check three URLs: the HTML page, a hashed asset (`app.3f2a1.js`) and an API response.",
        "ពិនិត្យ URL បី៖ ទំព័រ HTML asset hash (`app.3f2a1.js`) និងចម្លើយ API។",
      ],
      [
        "Compare with the rule of thumb: HTML short or `no-cache` with validators, hashed assets one year `immutable`, API `no-store` or short.",
        "ប្រៀបធៀបជាមួយច្បាប់ទូទៅ៖ HTML ខ្លី ឬ `no-cache` ជាមួយ validator asset hash មួយឆ្នាំ `immutable` API `no-store` ឬខ្លី។",
      ],
      [
        "Set the headers with `expires` or `add_header Cache-Control` and test again.",
        "កំណត់ header ដោយ `expires` ឬ `add_header Cache-Control` ហើយសាកល្បងម្តងទៀត។",
      ],
    ],
    options: net(
      ["Public mode: URL of the resource.", "របៀប public៖ URL នៃធនធាន។"],
      [
        "Local mode: output of `curl -sSI URL`; with `-H 'If-None-Match: ...'` you can also check `304`.",
        "របៀប local៖ លទ្ធផលនៃ `curl -sSI URL`; ជាមួយ `-H 'If-None-Match: ...'` អ្នកក៏អាចពិនិត្យ `304`។",
      ],
      "https://example.com/static/app.3f2a1.js",
    ),
    directives: ["expires", "add_header", "etag", "proxy_cache_valid"],
    basic: [
      ex(
        ["Long cache for hashed files, always revalidate HTML", "cache វែងសម្រាប់ឯកសារ hash ពិនិត្យឡើងវិញ HTML ជានិច្ច"],
        `location ~* \\.(?:js|css|woff2|png|jpg|svg)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
    access_log off;
}

location = /index.html {
    add_header Cache-Control "no-cache";
}`,
        {
          output:
            "$ curl -sSI https://example.com/static/app.3f2a1.js | grep -iE 'cache-control|expires'\ncache-control: max-age=31536000\ncache-control: public, immutable\nexpires: Wed, 23 Dec 2027 02:10:11 GMT",
        },
      ),
    ],
    advanced: [
      ex(
        ["Revalidation with ETag and `If-None-Match`", "ការផ្ទៀងផ្ទាត់ឡើងវិញជាមួយ ETag និង `If-None-Match`"],
        `etag=$(curl -sSI https://example.com/ | awk -F': ' 'tolower($1)=="etag"{print $2}' | tr -d '\\r')
curl -sSI -H "If-None-Match: $etag" https://example.com/ | head -n 1`,
        {
          lang: "bash",
          output: "HTTP/2 304",
          description: [
            "A `304 Not Modified` means the validator works and the client reuses its copy.",
            "`304 Not Modified` មានន័យថា validator ដំណើរការ ហើយ client ប្រើច្បាប់ចម្លងរបស់វាឡើងវិញ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Explain why a CSS change is not visible: `max-age=31536000` on a file without a hash.",
        "ពន្យល់ថាហេតុអ្វីការផ្លាស់ប្តូរ CSS មើលមិនឃើញ៖ `max-age=31536000` លើឯកសារគ្មាន hash។",
      ],
      [
        "Make a CDN cache pages: remove `Set-Cookie` and `Cache-Control: private`.",
        "ធ្វើឲ្យ CDN cache ទំព័រ៖ លុប `Set-Cookie` និង `Cache-Control: private`។",
      ],
    ],
    practices: [
      [
        "Use content hashes in file names, then `max-age=31536000, immutable`.",
        "ប្រើ hash មាតិកាក្នុងឈ្មោះឯកសារ បន្ទាប់មក `max-age=31536000, immutable`។",
      ],
      [
        "Prefer `Cache-Control` to `Expires`; `Cache-Control` wins when both exist.",
        "ពេញចិត្ត `Cache-Control` ជាង `Expires`; `Cache-Control` ឈ្នះពេលមានទាំងពីរ។",
      ],
      [
        "Never cache responses of logged-in users in a shared cache (`private`, `Vary: Cookie`).",
        "កុំ cache ចម្លើយរបស់អ្នកប្រើដែលបានចូលក្នុង cache រួមដាច់ខាត (`private`, `Vary: Cookie`)។",
      ],
    ],
    errors: [
      [
        ["CACHE_NONE: no caching headers", "CACHE_NONE៖ គ្មាន header caching"],
        [
          "Browsers apply heuristic freshness (10% of age since `Last-Modified`).",
          "កម្មវិធីរុករកអនុវត្តភាពស្រស់ heuristic (10% នៃអាយុចាប់តាំង `Last-Modified`)។",
        ],
        ["Set `expires` or `Cache-Control` explicitly.", "កំណត់ `expires` ឬ `Cache-Control` ឲ្យច្បាស់។"],
      ],
      [
        ["CACHE_CONFLICT / CACHE_NOCACHE_MAXAGE", "CACHE_CONFLICT / CACHE_NOCACHE_MAXAGE"],
        [
          "Both nginx `expires` and the backend send `Cache-Control`, creating contradictory values.",
          "ទាំង `expires` របស់ nginx និង backend ផ្ញើ `Cache-Control` បង្កើតតម្លៃផ្ទុយគ្នា។",
        ],
        [
          "Hide the backend header (`proxy_hide_header Cache-Control;`) and set one.",
          "លាក់ header របស់ backend (`proxy_hide_header Cache-Control;`) ហើយកំណត់មួយ។",
        ],
      ],
      [
        ["STATIC_SHORT / STATIC_NO_IMMUTABLE / HTML_LONG", "STATIC_SHORT / STATIC_NO_IMMUTABLE / HTML_LONG"],
        ["Static files expire in minutes; HTML cached for days.", "ឯកសារ static ផុតកំណត់ក្នុងប៉ុន្មាននាទី; HTML ត្រូវបាន cache ជាច្រើនថ្ងៃ។"],
        ["Hashed assets: `1y` + `immutable`; HTML: `no-cache`.", "asset hash៖ `1y` + `immutable`; HTML៖ `no-cache`។"],
      ],
      [
        ["PUBLIC_COOKIE / NO_VALIDATOR", "PUBLIC_COOKIE / NO_VALIDATOR"],
        [
          "A cacheable response sets a cookie; no `ETag` or `Last-Modified` to revalidate.",
          "ចម្លើយដែល cache បានកំណត់ cookie; គ្មាន `ETag` ឬ `Last-Modified` ដើម្បីផ្ទៀងផ្ទាត់ឡើងវិញ។",
        ],
        ["Remove the cookie from static responses; keep `etag on;`.", "លុប cookie ពីចម្លើយ static; ទុក `etag on;`។"],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Cache poisoning and leaking: never let a shared cache store pages with personal data (`Cache-Control: private, no-store`).",
        "ការពុល និងលេចធ្លាយ cache៖ កុំឲ្យ cache រួមរក្សាទុកទំព័រដែលមានទិន្នន័យផ្ទាល់ខ្លួន (`Cache-Control: private, no-store`)។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [PUBLIC_HTTP],
    verify: [
      [
        ["Cache headers with curl", "header cache ដោយ curl"],
        "curl -sSI https://example.com/static/app.js | grep -iE 'cache-control|expires|etag|last-modified|age|x-cache'",
      ],
      ...(localVerify() ?? []),
    ],
    links: [
      [["RFC 9111: HTTP caching", "RFC 9111: HTTP caching"], "https://www.rfc-editor.org/rfc/rfc9111"],
      [["expires directive", "directive expires"], `${NGINX_ORG}http/ngx_http_headers_module.html#expires`],
      [["RFC 8246: immutable", "RFC 8246: immutable"], "https://www.rfc-editor.org/rfc/rfc8246"],
    ],
    related: [
      "nginx-browser-cache-generator",
      "nginx-static-file-cache-generator",
      "nginx-proxy-cache-generator",
      "nginx-compression-checker",
      "nginx-http-header-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ CORS tester
  {
    slug: "nginx-cors-header-tester",
    overview: [
      "Tests the CORS headers of an endpoint for a given `Origin`, as a simple request or as a preflight (`OPTIONS` with `Access-Control-Request-Method`). It compares `Access-Control-Allow-Origin` with your origin and checks credentials, `Vary: Origin`, allowed methods and headers, `Access-Control-Max-Age` and the preflight status.",
      "សាកល្បង header CORS នៃ endpoint សម្រាប់ `Origin` ដែលបានផ្តល់ ជាសំណើសាមញ្ញ ឬជា preflight (`OPTIONS` ជាមួយ `Access-Control-Request-Method`)។ វាប្រៀបធៀប `Access-Control-Allow-Origin` ជាមួយ origin របស់អ្នក ហើយពិនិត្យ credential `Vary: Origin` method និង header ដែលអនុញ្ញាត `Access-Control-Max-Age` និង status preflight។",
    ],
    purpose: [
      "The browser hides the real reason of a CORS failure behind a console message. This tool shows the exact headers the server returns for the origin, so you see whether `*` is combined with credentials (forbidden), the origin is not echoed, or the preflight answers `404`/`405`.",
      "កម្មវិធីរុករកលាក់មូលហេតុពិតនៃការបរាជ័យ CORS ក្រោយសារ console។ ឧបករណ៍នេះបង្ហាញ header ពិតប្រាកដដែលម៉ាស៊ីនមេត្រឡប់សម្រាប់ origin ដូច្នេះអ្នកឃើញថាតើ `*` ផ្សំជាមួយ credential (ហាម) origin មិនត្រូវបានបន្តរ ឬ preflight ឆ្លើយ `404`/`405`។",
    ],
    whenToUse: [
      'Use it when a frontend on another origin gets "blocked by CORS policy", after adding `add_header Access-Control-Allow-Origin`, or before enabling credentials.',
      'ប្រើពេល frontend លើ origin ផ្សេងទទួល "blocked by CORS policy" ក្រោយបន្ថែម `add_header Access-Control-Allow-Origin` ឬមុនបើក credential។',
    ],
    steps: [
      [
        "Enter the API URL and the origin of the frontend (`https://app.example.org`: scheme, host and port, no path).",
        "បញ្ចូល URL របស់ API និង origin របស់ frontend (`https://app.example.org`៖ scheme host និង port គ្មាន path)។",
      ],
      [
        "Choose `simple` for the actual request or `preflight` for the `OPTIONS` check (needed for JSON bodies, `Authorization`, `PUT`/`DELETE`).",
        "ជ្រើស `simple` សម្រាប់សំណើពិត ឬ `preflight` សម្រាប់ការពិនិត្យ `OPTIONS` (ត្រូវការសម្រាប់ body JSON, `Authorization`, `PUT`/`DELETE`)។",
      ],
      ["Fix the findings in nginx, and test both kinds again.", "ជួសជុលការរកឃើញក្នុង nginx ហើយសាកល្បងទាំងពីរប្រភេទម្តងទៀត។"],
    ],
    options: [
      MODE,
      ["target", ["Public mode: URL of the API endpoint.", "របៀប public៖ URL នៃ endpoint API។"], "https://api.example.com/v1/items"],
      [
        "origin",
        [
          "The origin to test; it is compared with the `Access-Control-Allow-Origin` that the server returns.",
          "origin ដែលត្រូវសាកល្បង; វាត្រូវបានប្រៀបធៀបជាមួយ `Access-Control-Allow-Origin` ដែលម៉ាស៊ីនមេត្រឡប់។",
        ],
        "https://app.example.org",
      ],
      [
        "kind",
        [
          "`simple` checks the actual request; `preflight` sends `OPTIONS` with `Access-Control-Request-Method`.",
          "`simple` ពិនិត្យសំណើពិត; `preflight` ផ្ញើ `OPTIONS` ជាមួយ `Access-Control-Request-Method`។",
        ],
        "simple",
        ["simple", "preflight"],
      ],
      [
        "input",
        [
          "Local mode: output of `curl -v -H 'Origin: https://app.example.org' URL` (or the `-X OPTIONS` preflight command).",
          "របៀប local៖ លទ្ធផលនៃ `curl -v -H 'Origin: https://app.example.org' URL` (ឬ command preflight `-X OPTIONS`)។",
        ],
      ],
    ],
    directives: ["add_header", "map", "return", "limit_except"],
    basic: [
      ex(
        ["Allow one specific origin with credentials", "អនុញ្ញាត origin ជាក់លាក់មួយជាមួយ credential"],
        `map $http_origin $cors_origin {
    default "";
    "https://app.example.org" $http_origin;
    "https://admin.example.org" $http_origin;
}

server {
    listen 80;
    server_name api.example.com;

    location /v1/ {
        add_header Access-Control-Allow-Origin $cors_origin always;
        add_header Access-Control-Allow-Credentials "true" always;
        add_header Vary Origin always;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          output:
            "$ curl -sSI -H 'Origin: https://app.example.org' https://api.example.com/v1/items | grep -i '^access-control'\naccess-control-allow-origin: https://app.example.org\naccess-control-allow-credentials: true",
        },
      ),
    ],
    advanced: [
      ex(
        ["Handle the preflight in nginx", "ដោះស្រាយ preflight ក្នុង nginx"],
        `map $http_origin $cors_origin {
    default "";
    "https://app.example.org" $http_origin;
}

server {
    listen 80;
    server_name api.example.com;

    location /v1/ {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin $cors_origin always;
            add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;
            add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
            add_header Access-Control-Max-Age 86400 always;
            add_header Vary Origin always;
            return 204;
        }
        add_header Access-Control-Allow-Origin $cors_origin always;
        add_header Vary Origin always;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          description: [
            "An `if` that only calls `add_header` and `return` is safe. Test with: `curl -sSi -X OPTIONS -H 'Origin: https://app.example.org' -H 'Access-Control-Request-Method: PUT' https://api.example.com/v1/items`.",
            "`if` ដែលហៅតែ `add_header` និង `return` មានសុវត្ថិភាព។ សាកល្បងដោយ៖ `curl -sSi -X OPTIONS -H 'Origin: https://app.example.org' -H 'Access-Control-Request-Method: PUT' https://api.example.com/v1/items`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Find that the API answers `404` to `OPTIONS`, so every preflight fails.",
        "រកឃើញថា API ឆ្លើយ `404` ទៅ `OPTIONS` ដូច្នេះ preflight ទាំងអស់បរាជ័យ។",
      ],
      [
        "Check that an untrusted origin gets no `Access-Control-Allow-Origin`.",
        "ពិនិត្យថា origin ដែលមិនគួរទុកចិត្តមិនទទួល `Access-Control-Allow-Origin`។",
      ],
    ],
    practices: [
      [
        "Echo only origins from an allow-list (a `map`); never reflect any `Origin`.",
        "បន្តរតែ origin ពីបញ្ជីអនុញ្ញាត (`map`); កុំឆ្លុះ `Origin` ណាមួយដាច់ខាត។",
      ],
      [
        "Always add `Vary: Origin` when the value depends on the request origin.",
        "បន្ថែម `Vary: Origin` ជានិច្ចពេលតម្លៃអាស្រ័យលើ origin របស់សំណើ។",
      ],
      [
        "Use `always` so the headers also appear on `4xx`/`5xx`, otherwise errors look like CORS failures.",
        "ប្រើ `always` ដើម្បីឲ្យ header លេចលើ `4xx`/`5xx` ផងដែរ បើមិនដូច្នេះកំហុសមើលទៅដូចការបរាជ័យ CORS។",
      ],
    ],
    errors: [
      [
        ["CORS_NONE: no `Access-Control-Allow-Origin`", "CORS_NONE៖ គ្មាន `Access-Control-Allow-Origin`"],
        [
          "The origin is not in the allow-list, or `add_header` is missing / overridden in a nested `location`.",
          "origin មិនមានក្នុងបញ្ជីអនុញ្ញាត ឬ `add_header` បាត់ / ត្រូវបានជាន់ក្នុង `location` ដែលដាក់ក្នុងគ្នា។",
        ],
        [
          "Add the origin to the `map`; repeat `add_header` in the block that handles the request.",
          "បន្ថែម origin ទៅ `map`; ធ្វើ `add_header` ម្តងទៀតក្នុង block ដែលដោះស្រាយសំណើ។",
        ],
      ],
      [
        ["CORS_STAR_CREDS: `*` with credentials", "CORS_STAR_CREDS៖ `*` ជាមួយ credential"],
        [
          "Browsers reject `Access-Control-Allow-Origin: *` together with `Allow-Credentials: true`.",
          "កម្មវិធីរុករកបដិសេធ `Access-Control-Allow-Origin: *` រួមជាមួយ `Allow-Credentials: true`។",
        ],
        ["Echo the specific origin from an allow-list.", "បន្តរ origin ជាក់លាក់ពីបញ្ជីអនុញ្ញាត។"],
      ],
      [
        ["CORS_MISMATCH / CORS_NULL", "CORS_MISMATCH / CORS_NULL"],
        [
          "The returned origin differs (scheme, port or trailing slash) or is `null`.",
          "origin ដែលត្រឡប់ខុស (scheme port ឬ slash ចុង) ឬជា `null`។",
        ],
        ["Match exact origins; never allow `null`.", "ផ្គូផ្គង origin ឲ្យពិតប្រាកដ; កុំអនុញ្ញាត `null` ដាច់ខាត។"],
      ],
      [
        [
          "PREFLIGHT_STATUS / PREFLIGHT_NO_METHODS / PREFLIGHT_NO_HEADERS",
          "PREFLIGHT_STATUS / PREFLIGHT_NO_METHODS / PREFLIGHT_NO_HEADERS",
        ],
        [
          "The `OPTIONS` answer is not `2xx`, or lacks `Allow-Methods` / `Allow-Headers`.",
          "ចម្លើយ `OPTIONS` មិនមែន `2xx` ឬខ្វះ `Allow-Methods` / `Allow-Headers`។",
        ],
        ["Return `204` with the headers from nginx as in the advanced example.", "ត្រឡប់ `204` ជាមួយ header ពី nginx ដូចក្នុងឧទាហរណ៍កម្រិតខ្ពស់។"],
      ],
    ],
    security: [
      ...SEC_NET,
      [
        "Reflecting any origin with credentials lets any website read your users' data: use an allow-list. `Access-Control-Allow-Origin: *` is fine only for fully public data.",
        "ការឆ្លុះ origin ណាមួយជាមួយ credential អនុញ្ញាតឲ្យគេហទំព័រណាក៏អានទិន្នន័យអ្នកប្រើបាន៖ ប្រើបញ្ជីអនុញ្ញាត។ `Access-Control-Allow-Origin: *` ល្អតែសម្រាប់ទិន្នន័យសាធារណៈទាំងស្រុង។",
      ],
      LOCAL_NOTE,
    ],
    limitations: [
      PUBLIC_HTTP,
      [
        "CORS is enforced by browsers: the tool shows the server side; a passing result does not replace a test in the real browser.",
        "CORS ត្រូវបានអនុវត្តដោយកម្មវិធីរុករក៖ ឧបករណ៍បង្ហាញផ្នែកម៉ាស៊ីនមេ; លទ្ធផលជាប់មិនជំនួសការសាកល្បងក្នុងកម្មវិធីរុករកពិតទេ។",
      ],
    ],
    verify: [
      [
        ["Simple request", "សំណើសាមញ្ញ"],
        "curl -sSI -H 'Origin: https://app.example.org' https://api.example.com/v1/items | grep -i '^access-control'",
      ],
      [
        ["Preflight", "Preflight"],
        "curl -sSi -X OPTIONS -H 'Origin: https://app.example.org' -H 'Access-Control-Request-Method: PUT' -H 'Access-Control-Request-Headers: authorization' https://api.example.com/v1/items",
      ],
    ],
    links: [
      [["MDN: CORS", "MDN: CORS"], "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS"],
      [["Fetch standard: CORS protocol", "Fetch standard: CORS protocol"], "https://fetch.spec.whatwg.org/#http-cors-protocol"],
      [["Module ngx_http_headers_module", "Module ngx_http_headers_module"], `${NGINX_ORG}http/ngx_http_headers_module.html`],
    ],
    related: [
      "nginx-cors-config-generator",
      "nginx-http-header-checker",
      "nginx-api-gateway-generator",
      "nginx-security-headers-generator",
      "nginx-http-method-blocker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ localhost header analyzer
  {
    slug: "nginx-localhost-header-analyzer",
    overview: [
      "Reads the response headers of a development or internal server (usually `http://localhost:8080/`) and explains what they mean for production: leaked `X-Powered-By` and `Server` versions, internal addresses in `Location` or `X-Forwarded-For`, cookies without `Secure`/`HttpOnly`, missing security headers and development-only settings. The default mode is Local project.",
      "អាន response header របស់ម៉ាស៊ីនមេអភិវឌ្ឍន៍ ឬផ្ទៃក្នុង (ជាទូទៅ `http://localhost:8080/`) ហើយពន្យល់អត្ថន័យរបស់វាសម្រាប់ production៖ `X-Powered-By` និងកំណែ `Server` ដែលលេចធ្លាយ អាសយដ្ឋានផ្ទៃក្នុងក្នុង `Location` ឬ `X-Forwarded-For` cookie គ្មាន `Secure`/`HttpOnly` security header ដែលបាត់ និងការកំណត់សម្រាប់តែការអភិវឌ្ឍន៍។ របៀបលំនាំដើមគឺ Local project។",
    ],
    purpose: [
      "A browser cannot reach `localhost` of your computer from our server, and the public scanner refuses private addresses on purpose (SSRF protection). The tool therefore teaches you to capture the headers yourself and analyses the text in your browser, so a project can be reviewed before it is ever exposed.",
      "ម៉ាស៊ីនមេរបស់យើងមិនអាចចូលដល់ `localhost` នៃកុំព្យូទ័ររបស់អ្នកទេ ហើយម៉ាស៊ីនស្កេនសាធារណៈបដិសេធអាសយដ្ឋានឯកជនដោយចេតនា (ការពារ SSRF)។ ដូច្នេះឧបករណ៍បង្រៀនអ្នកឲ្យចាប់ header ដោយខ្លួនឯង ហើយវិភាគអត្ថបទក្នុងកម្មវិធីរុករក ដូច្នេះគម្រោងអាចត្រូវបានពិនិត្យមុនវាត្រូវបានបង្ហាញជាសាធារណៈ។",
    ],
    whenToUse: [
      "Use it for Docker containers, Vite/Next/Spring dev servers, a staging server behind a VPN, and any nginx on `localhost` or a private IP, before you put it behind the public nginx.",
      "ប្រើសម្រាប់ Docker container ម៉ាស៊ីនមេអភិវឌ្ឍន៍ Vite/Next/Spring ម៉ាស៊ីនមេ staging ក្រោយ VPN និង nginx ណាក៏ដោយលើ `localhost` ឬ IP ឯកជន មុនអ្នកដាក់វាក្រោយ nginx សាធារណៈ។",
    ],
    steps: [
      [
        "Run the command for your OS on the machine that runs the server (see Verification commands): `curl -sSi http://localhost:8080/` (Linux/macOS), `curl.exe -sSi ...` (Windows).",
        "ដំណើរការ command សម្រាប់ OS របស់អ្នកលើម៉ាស៊ីនដែលដំណើរការម៉ាស៊ីនមេ (មើលពាក្យបញ្ជាផ្ទៀងផ្ទាត់)៖ `curl -sSi http://localhost:8080/` (Linux/macOS), `curl.exe -sSi ...` (Windows)។",
      ],
      ["Paste the headers into the box (Local project mode, the default).", "បិទភ្ជាប់ header ទៅក្នុងប្រអប់ (របៀប Local project លំនាំដើម)។"],
      [
        "Read the findings, remove development leaks in nginx (`proxy_hide_header`, `server_tokens off`) and add security headers.",
        "អានការរកឃើញ លុបការលេចធ្លាយអភិវឌ្ឍន៍ក្នុង nginx (`proxy_hide_header`, `server_tokens off`) ហើយបន្ថែម security header។",
      ],
    ],
    options: [
      [
        "mode",
        [
          "`local` (default): paste headers from your machine. `public`: our scanner requests a public site; localhost and private addresses are refused.",
          "`local` (លំនាំដើម)៖ បិទភ្ជាប់ header ពីម៉ាស៊ីនរបស់អ្នក។ `public`៖ ម៉ាស៊ីនស្កេនរបស់យើងស្នើគេហទំព័រសាធារណៈ; localhost និងអាសយដ្ឋានឯកជនត្រូវបានបដិសេធ។",
        ],
        "local",
        ["local", "public"],
      ],
      ["target", ["Public mode only: a public URL.", "របៀប public តែប៉ុណ្ណោះ៖ URL សាធារណៈ។"], "https://example.com/"],
      [
        "input",
        [
          "Local mode: output of `curl -v http://localhost:8080/` or `curl -sSi`.",
          "របៀប local៖ លទ្ធផលនៃ `curl -v http://localhost:8080/` ឬ `curl -sSi`។",
        ],
      ],
    ],
    directives: ["proxy_hide_header", "server_tokens", "add_header", "proxy_set_header"],
    basic: [
      ex(["Capture headers from the dev server", "ចាប់ header ពីម៉ាស៊ីនមេអភិវឌ្ឍន៍"], "curl -sSi http://localhost:8080/ -o /dev/null -D -", {
        lang: "bash",
        output:
          "HTTP/1.1 200 OK\nServer: nginx/1.26.2\nContent-Type: text/html\nX-Powered-By: Express\nSet-Cookie: sid=1; Path=/\nX-Forwarded-For: 10.0.0.5",
      }),
    ],
    advanced: [
      ex(
        ["Clean the leaks in the production proxy", "សម្អាតការលេចធ្លាយក្នុង proxy production"],
        `server_tokens off;

server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_hide_header X-Powered-By;
        proxy_cookie_flags ~ secure httponly samesite=lax;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    }
}`,
        {
          description: [
            "`proxy_cookie_flags` needs nginx 1.19.3+. Add Strict-Transport-Security only on the HTTPS server.",
            "`proxy_cookie_flags` ត្រូវការ nginx 1.19.3+។ បន្ថែម Strict-Transport-Security តែលើម៉ាស៊ីនមេ HTTPS។",
          ],
        },
      ),
    ],
    useCases: [
      ["Review a Docker Compose project before the first deployment.", "ពិនិត្យគម្រោង Docker Compose មុន deploy លើកដំបូង។"],
      [
        "Check that a framework in production mode no longer sends debug headers.",
        "ពិនិត្យថា framework ក្នុងរបៀប production លែងផ្ញើ debug header។",
      ],
    ],
    practices: [
      [
        "Always review from the outside once more with the public checkers after deployment.",
        "ត្រួតពិនិត្យពីខាងក្រៅម្តងទៀតជានិច្ចជាមួយឧបករណ៍ពិនិត្យសាធារណៈក្រោយ deploy។",
      ],
      [
        "Remember that the Host header and ports differ between localhost and production; test `Host: example.com` with `curl -H`.",
        "ចងចាំថា header Host និង port ខុសគ្នារវាង localhost និង production; សាកល្បង `Host: example.com` ជាមួយ `curl -H`។",
      ],
    ],
    errors: [
      [
        ["Public mode answers `TARGET_NOT_ALLOWED` for `localhost`", "របៀប public ឆ្លើយ `TARGET_NOT_ALLOWED` សម្រាប់ `localhost`"],
        [
          "Intentional: the scanner would otherwise reach internal services of our own network (SSRF).",
          "ដោយចេតនា៖ បើមិនដូច្នេះទេ ម៉ាស៊ីនស្កេននឹងចូលដល់សេវាផ្ទៃក្នុងនៃបណ្តាញរបស់យើង (SSRF)។",
        ],
        [
          "Use Local project mode with pasted output. There is no local agent: automatic localhost scanning is not offered.",
          "ប្រើរបៀប Local project ជាមួយលទ្ធផលដែលបានបិទភ្ជាប់។ គ្មាន local agent៖ ការស្កេន localhost ដោយស្វ័យប្រវត្តិមិនត្រូវបានផ្តល់ទេ។",
        ],
      ],
      [
        ["`curl: (7) Failed to connect to localhost port 8080`", "`curl: (7) Failed to connect to localhost port 8080`"],
        ["Nothing listens on that port, or the container does not publish it.", "គ្មានអ្វីស្តាប់លើ port នោះ ឬ container មិនបោះពុម្ពវា។"],
        [
          "Check `ss -ltnp | grep 8080` (Linux), `lsof -iTCP:8080 -sTCP:LISTEN` (macOS), `netstat -ano | findstr :8080` (Windows) or `docker ps`.",
          "ពិនិត្យ `ss -ltnp | grep 8080` (Linux), `lsof -iTCP:8080 -sTCP:LISTEN` (macOS), `netstat -ano | findstr :8080` (Windows) ឬ `docker ps`។",
        ],
      ],
      [
        ["Leaked headers (`X-Powered-By`, internal `X-Forwarded-For`)", "header ដែលលេចធ្លាយ (`X-Powered-By`, `X-Forwarded-For` ផ្ទៃក្នុង)"],
        ["The framework or a previous proxy adds them.", "framework ឬ proxy មុនបន្ថែមវា។"],
        [
          "`proxy_hide_header` in nginx; set `X-Forwarded-For` with `$proxy_add_x_forwarded_for` only once.",
          "`proxy_hide_header` ក្នុង nginx; កំណត់ `X-Forwarded-For` ដោយ `$proxy_add_x_forwarded_for` ម្តងប៉ុណ្ណោះ។",
        ],
      ],
    ],
    security: [
      SSRF_NOTE[0],
      SSRF_NOTE[1],
      LOCAL_NOTE,
      [
        "Do not expose the dev server directly: put nginx in front and bind the application to `127.0.0.1` only.",
        "កុំបង្ហាញម៉ាស៊ីនមេអភិវឌ្ឍន៍ដោយផ្ទាល់៖ ដាក់ nginx នៅខាងមុខ ហើយភ្ជាប់កម្មវិធីទៅ `127.0.0.1` តែប៉ុណ្ណោះ។",
      ],
    ],
    limitations: [AGENT_NOTE(), PUBLIC_HTTP],
    verify: [
      ...(localVerify() ?? []),
      [["Windows: who listens on the port", "Windows៖ អ្នកណាស្តាប់លើ port"], "netstat -ano | findstr :8080"],
      [["macOS: who listens on the port", "macOS៖ អ្នកណាស្តាប់លើ port"], "lsof -iTCP:8080 -sTCP:LISTEN"],
      [["Linux: who listens on the port", "Linux៖ អ្នកណាស្តាប់លើ port"], "ss -ltnp | grep 8080"],
      [
        ["Test the production Host header on localhost", "សាកល្បង header Host production លើ localhost"],
        "curl -sSI -H 'Host: example.com' http://localhost:8080/",
      ],
    ],
    links: [
      [["Module ngx_http_proxy_module", "Module ngx_http_proxy_module"], `${NGINX_ORG}http/ngx_http_proxy_module.html`],
      [["MDN: HTTP headers", "MDN: HTTP headers"], "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers"],
    ],
    related: [
      "nginx-http-header-checker",
      "nginx-security-headers-scanner",
      "nginx-cookie-security-checker",
      "nginx-reverse-proxy-generator",
      "nginx-server-version-hiding-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ error troubleshooter
  {
    slug: "nginx-error-troubleshooter",
    overview: [
      "Explains nginx errors from a bundled pattern database: paste lines of `error.log` or the output of `nginx -t` and receive, per distinct error, the cause, how it looks to visitors (HTTP status), a numbered fix list and an example line. Repeated errors are grouped, with the count; unknown lines are listed separately.",
      "ពន្យល់កំហុស nginx ពីមូលដ្ឋានទិន្នន័យ pattern ដែលភ្ជាប់មក៖ បិទភ្ជាប់បន្ទាត់ `error.log` ឬលទ្ធផល `nginx -t` ហើយទទួលសម្រាប់កំហុសផ្សេងគ្នានីមួយៗ មូលហេតុ របៀបដែលអ្នកទស្សនាឃើញ (HTTP status) បញ្ជីជួសជុលតាមលេខ និងបន្ទាត់ឧទាហរណ៍។ កំហុសដដែលៗត្រូវបានដាក់ក្រុមជាមួយចំនួន; បន្ទាត់មិនស្គាល់ត្រូវបានរាយដោយឡែក។",
    ],
    purpose: [
      "Error messages are terse: `connect() failed (111: Connection refused) while connecting to upstream` hides a one-line answer (nothing listens on that port). The tool maps messages to causes: `502`/`504` upstream problems, `open() ... failed (2/13)`, SSL handshake failures, `bind() ... failed (98)`, `client intended to send too large body`, `worker_connections are not enough`, `directive is duplicate` and more.",
      "សារកំហុសខ្លីណាស់៖ `connect() failed (111: Connection refused) while connecting to upstream` លាក់ចម្លើយមួយបន្ទាត់ (គ្មានអ្វីស្តាប់លើ port នោះ)។ ឧបករណ៍ផ្គូផ្គងសារទៅមូលហេតុ៖ បញ្ហា upstream `502`/`504` `open() ... failed (2/13)` ការបរាជ័យ SSL handshake `bind() ... failed (98)` `client intended to send too large body` `worker_connections are not enough` `directive is duplicate` និងច្រើនទៀត។",
    ],
    whenToUse: [
      "Use it when `nginx -t` fails, nginx does not start or reload, visitors see `502`, `504`, `413` or `403`, or the error log is full of lines you do not recognise.",
      "ប្រើពេល `nginx -t` បរាជ័យ nginx មិនចាប់ផ្តើម ឬ reload អ្នកទស្សនាឃើញ `502`, `504`, `413` ឬ `403` ឬ error log ពេញដោយបន្ទាត់ដែលអ្នកមិនស្គាល់។",
    ],
    steps: [
      [
        "Copy the lines: `sudo tail -n 200 /var/log/nginx/error.log` or `sudo nginx -t 2>&1`.",
        "ចម្លងបន្ទាត់៖ `sudo tail -n 200 /var/log/nginx/error.log` ឬ `sudo nginx -t 2>&1`។",
      ],
      ["Paste them into the box (up to 5000 lines are read).", "បិទភ្ជាប់ទៅក្នុងប្រអប់ (អានរហូតដល់ 5000 បន្ទាត់)។"],
      [
        "Work through the numbered fixes of the most severe error first, reload, and test again.",
        "ធ្វើតាមការជួសជុលតាមលេខនៃកំហុសធ្ងន់ធ្ងរបំផុតមុន reload ហើយសាកល្បងម្តងទៀត។",
      ],
    ],
    options: [
      [
        "input",
        [
          "Error log lines or an error message, parsed in your browser (nothing is uploaded).",
          "បន្ទាត់ error log ឬសារកំហុស ដែលត្រូវបានវិភាគក្នុងកម្មវិធីរុករក (គ្មានអ្វីត្រូវបាន upload)។",
        ],
      ],
    ],
    basic: [
      ex(
        ["Typical errors and where they come from", "កំហុសធម្មតា និងកន្លែងដែលវាមកពី"],
        `2026/12/23 02:10:11 [error] 1234#1234: *5 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.9, server: example.com, request: "GET /api/items HTTP/1.1", upstream: "http://127.0.0.1:3000/api/items"
2026/12/23 02:12:44 [emerg] 1#1: unknown directive "proxy_pas" in /etc/nginx/conf.d/app.conf:12
2026/12/23 02:13:09 [error] 1234#1234: *20 client intended to send too large body: 5242880 bytes`,
        {
          lang: "text",
          output:
            "[high] connect() failed (111: Connection refused) while connecting to upstream - visitors see HTTP 502\n  1. Start the backend or fix the address in proxy_pass / upstream.\n  2. ss -ltnp | grep 3000\n[critical] unknown directive - nginx will not start or reload\n  1. Fix the typo (proxy_pass), run nginx -t\n[medium] client intended to send too large body - HTTP 413\n  1. client_max_body_size 20m; in http, server or location",
        },
      ),
    ],
    advanced: [
      ex(
        ["Fixes for the three most common errors", "ការជួសជុលសម្រាប់កំហុសទូទៅបីបំផុត"],
        `# 413 Request Entity Too Large
client_max_body_size 20m;

# 502/504 slow or dead backend
proxy_connect_timeout 5s;
proxy_read_timeout 60s;
proxy_next_upstream error timeout http_502;

# "could not build the server_names_hash"
server_names_hash_bucket_size 128;`,
        {
          description: [
            "Pick only the lines that match your error; the first two belong to a `location` or `server`, the last to `http`.",
            "ជ្រើសតែបន្ទាត់ដែលត្រូវនឹងកំហុសរបស់អ្នក; ពីរដំបូងជារបស់ `location` ឬ `server` ចុងក្រោយជារបស់ `http`។",
          ],
          verify: false,
        },
      ),
    ],
    useCases: [
      [
        "Understand `bind() to 0.0.0.0:80 failed (98: Address already in use)` and find the process (`ss -ltnp`).",
        "យល់ `bind() to 0.0.0.0:80 failed (98: Address already in use)` និងរកដំណើរការ (`ss -ltnp`)។",
      ],
      [
        "Map `open() ... failed (13: Permission denied)` to file permissions, SELinux or a parent directory without `x`.",
        "ផ្គូផ្គង `open() ... failed (13: Permission denied)` ទៅសិទ្ធិឯកសារ SELinux ឬថតមេដែលគ្មាន `x`។",
      ],
      [
        "Recognise `SSL_do_handshake() failed ... wrong version number` as a plain HTTP request sent to an HTTPS port.",
        "ស្គាល់ `SSL_do_handshake() failed ... wrong version number` ថាជាសំណើ HTTP ធម្មតាដែលផ្ញើទៅ port HTTPS។",
      ],
    ],
    practices: [
      [
        "Always run `sudo nginx -t` before `reload`; read the first error, later ones are often consequences.",
        "ដំណើរការ `sudo nginx -t` ជានិច្ចមុន `reload`; អានកំហុសដំបូង កំហុសក្រោយជារឿយៗជាផលវិបាក។",
      ],
      [
        "Keep the error log at `warn` or `error`; use `debug` only for a short, targeted test.",
        "ទុក error log នៅ `warn` ឬ `error`; ប្រើ `debug` តែសម្រាប់ការសាកល្បងខ្លីដែលមានគោលដៅ។",
      ],
      [
        "After the fix, run the Error Log Analyzer on fresh lines to confirm that the count falls to zero.",
        "ក្រោយការជួសជុល ដំណើរការ Error Log Analyzer លើបន្ទាត់ថ្មីដើម្បីបញ្ជាក់ថាចំនួនធ្លាក់ដល់សូន្យ។",
      ],
    ],
    errors: [
      [
        ['"No known pattern" for a line', '"No known pattern" សម្រាប់បន្ទាត់មួយ'],
        [
          "The message comes from a third-party module, the application behind FastCGI, or a rare nginx path.",
          "សារមកពី module ខាងក្រៅ កម្មវិធីក្រោយ FastCGI ឬ path nginx ដ៏កម្រ។",
        ],
        [
          "Search the exact text on nginx.org and the module's docs; the unknown lines are listed so you can copy them.",
          "ស្វែងរកអត្ថបទពិតប្រាកដនៅ nginx.org និងឯកសាររបស់ module; បន្ទាត់មិនស្គាល់ត្រូវបានរាយដើម្បីឲ្យអ្នកចម្លងវា។",
        ],
      ],
      [
        ["Several different errors in one paste", "កំហុសផ្សេងគ្នាច្រើនក្នុងការបិទភ្ជាប់មួយ"],
        ["Normal: the tool groups by pattern and orders by severity.", "ធម្មតា៖ ឧបករណ៍ដាក់ក្រុមតាម pattern ហើយតម្រៀបតាមភាពធ្ងន់ធ្ងរ។"],
        ["Fix `emerg` and `crit` first, then `error`.", "ជួសជុល `emerg` និង `crit` មុន បន្ទាប់មក `error`។"],
      ],
      [
        ["The fix did not help", "ការជួសជុលមិនបានជួយ"],
        [
          "The error log shows old lines, or another layer (CDN, load balancer) produces the same status.",
          "error log បង្ហាញបន្ទាត់ចាស់ ឬស្រទាប់ផ្សេង (CDN, load balancer) បង្កើត status ដូចគ្នា។",
        ],
        [
          "Truncate or follow the log (`tail -f`), repeat the request, and check the response body signature with the HTTP Response Checker.",
          "កាត់ log ឬតាមដាន (`tail -f`) ធ្វើសំណើម្តងទៀត ហើយពិនិត្យហត្ថលេខា body ចម្លើយដោយ HTTP Response Checker។",
        ],
      ],
    ],
    security: [
      [
        "Runs in your browser; the lines are not uploaded or stored. Error lines contain client IPs, URLs and server paths: redact them before you paste into a public forum or ticket.",
        "ដំណើរការក្នុងកម្មវិធីរុករក; បន្ទាត់មិនត្រូវបាន upload ឬរក្សាទុកទេ។ បន្ទាត់កំហុសមាន IP របស់ client URL និង path ម៉ាស៊ីនមេ៖ លុបវាមុនបិទភ្ជាប់ទៅវេទិកាសាធារណៈ ឬ ticket។",
      ],
      [
        "Do not 'fix' `403`/`permission denied` with `chmod 777`: give the nginx user read access only to the needed directories.",
        "កុំ 'ជួសជុល' `403`/`permission denied` ដោយ `chmod 777`៖ ផ្តល់ការចូលអានដល់អ្នកប្រើ nginx តែលើថតដែលត្រូវការ។",
      ],
    ],
    limitations: [
      [
        "The database covers common nginx core, proxy, FastCGI and SSL messages; it does not know your application's own errors.",
        "មូលដ្ឋានទិន្នន័យគ្របដណ្តប់សារ nginx core, proxy, FastCGI និង SSL ទូទៅ; វាមិនស្គាល់កំហុសរបស់កម្មវិធីអ្នកទេ។",
      ],
    ],
    verify: [
      [["Check the configuration", "ពិនិត្យការកំណត់"], "sudo nginx -t"],
      [["Last errors", "កំហុសចុងក្រោយ"], "sudo tail -n 50 /var/log/nginx/error.log"],
      [["Who listens on port 80/443", "អ្នកណាស្តាប់លើ port 80/443"], "sudo ss -ltnp | grep -E ':(80|443)\\b'"],
    ],
    links: [
      [["nginx: A debugging log", "nginx: A debugging log"], `${NGINX_ORG}debugging_log.html`],
      [["nginx: Beginner's guide", "nginx: Beginner's guide"], `${NGINX_ORG}beginners_guide.html`],
      [["error_log directive", "directive error_log"], `${NGINX_ORG}ngx_core_module.html#error_log`],
    ],
    related: [
      "nginx-error-log-analyzer",
      "nginx-config-validator",
      "nginx-http-status-code-analyzer",
      "nginx-timeout-config-generator",
      "nginx-management-command-generator",
    ],
  },
];

function AGENT_NOTE(): T {
  return [
    "Automatic scanning of localhost, private networks and internal hosts is not provided (it would need a local agent or browser extension): run the shown commands and paste the output in Local project mode.",
    "ការស្កេនដោយស្វ័យប្រវត្តិនៃ localhost បណ្តាញឯកជន និងម៉ាស៊ីនផ្ទៃក្នុង មិនត្រូវបានផ្តល់ទេ (វាត្រូវការ local agent ឬ browser extension)៖ ដំណើរការ command ដែលបង្ហាញ ហើយបិទភ្ជាប់លទ្ធផលក្នុងរបៀប Local project។",
  ];
}

const withScanErrors = (s: DocSpec): DocSpec =>
  s.options?.some((o) => o[0] === "mode") && s.slug !== "nginx-localhost-header-analyzer"
    ? { ...s, errors: [...s.errors, ...SCAN_ERRORS] }
    : s;

export const TESTING_DOCS: ToolDoc[] = specs.map((s) => buildDoc(withScanErrors(s)));
