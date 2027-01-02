/* Documentation of the Security group, part 1: scanners, analyzer, headers, TLS, CORS, CSP, HSTS and limits (12 tools). */
import type { ToolDoc } from "../types";
import { buildDoc, ex, type T } from "./shared/build";

type Opt = readonly [string, T] | readonly [string, T, string] | readonly [string, T, string, string[]];
const SCAN_OPTS: Opt[] = [
  [
    "mode",
    [
      "`public` fetches the target with a real request from our scanner service (HTTP/HTTPS ports only, public addresses only); `local` analyses text you paste (output of the commands shown), which also works for localhost and internal hosts.",
      "`public` ទាញយកគោលដៅដោយសំណើពិតពីសេវា scanner របស់យើង (តែ port HTTP/HTTPS និងអាសយដ្ឋានសាធារណៈ); `local` វិភាគអត្ថបទដែលអ្នកបិទភ្ជាប់ (លទ្ធផលនៃពាក្យបញ្ជាដែលបង្ហាញ) ដែលដំណើរការសម្រាប់ localhost និង host ខាងក្នុងផងដែរ។",
    ],
    "public",
    ["public", "local"],
  ],
  [
    "target",
    [
      "URL or host name to scan in `public` mode. Private, loopback and cloud-metadata addresses are refused.",
      "URL ឬឈ្មោះ host ដែលត្រូវស្កេនក្នុងរបៀប `public`។ អាសយដ្ឋានឯកជន loopback និង cloud-metadata ត្រូវបានបដិសេធ។",
    ],
    "https://example.com/",
  ],
];

/** Scan options with a host-specific description for `target`. */
const scanOpts = (target: T, def: string): Opt[] => [SCAN_OPTS[0], ["target", target, def]];

export const SECURITY_A_DOCS: ToolDoc[] = [
  // ------------------------------------------------------------------------------------------------------------ 1
  buildDoc({
    slug: "nginx-security-headers-scanner",
    overview: [
      "Checks the security-related response headers of a website (or of headers you paste) and grades each one: Strict-Transport-Security, Content-Security-Policy, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener/Resource-Policy, information leaks (`Server`, `X-Powered-By`), CORS wildcards and risky caching. Every finding comes with the nginx `add_header` line that fixes it.",
      "ពិនិត្យ header ឆ្លើយតបដែលទាក់ទងសុវត្ថិភាពរបស់គេហទំព័រ (ឬ header ដែលអ្នកបិទភ្ជាប់) ហើយដាក់ពិន្ទុនីមួយៗ៖ Strict-Transport-Security, Content-Security-Policy, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener/Resource-Policy ការលេចព័ត៌មាន (`Server`, `X-Powered-By`) CORS wildcard និង caching ដែលមានហានិភ័យ។ លទ្ធផលនីមួយៗមានបន្ទាត់ `add_header` របស់ nginx ដែលជួសជុលវា។",
    ],
    purpose: [
      "Headers are the cheapest defence against clickjacking, MIME sniffing, downgrade and data leaks, and they are easy to forget or to lose through `add_header` inheritance. A scan shows what browsers really receive.",
      "header ជាការការពារថោកបំផុតប្រឆាំង clickjacking, MIME sniffing, downgrade និងការលេចទិន្នន័យ ហើយងាយភ្លេច ឬបាត់តាមមរតក `add_header`។ ការស្កេនបង្ហាញអ្វីដែល browser ទទួលពិតប្រាកដ។",
    ],
    whenToUse: [
      "After every deployment or nginx change, before a security review, or to compare a site with its CDN. To write the headers use the Security Headers Generator; for the whole configuration use the Security Config Analyzer.",
      "បន្ទាប់ពី deploy ឬការផ្លាស់ប្ដូរ nginx ទាំងអស់ មុនការពិនិត្យសុវត្ថិភាព ឬដើម្បីប្រៀបធៀបគេហទំព័រជាមួយ CDN របស់វា។ ដើម្បីសរសេរ header ប្រើ Security Headers Generator; សម្រាប់ការកំណត់ទាំងមូលប្រើ Security Config Analyzer។",
    ],
    steps: [
      [
        "Choose `public` and enter the URL, or `local` and paste the output of `curl -sI https://your-site/` (the tool shows the exact command).",
        "ជ្រើស `public` ហើយបញ្ចូល URL ឬ `local` ហើយបិទភ្ជាប់លទ្ធផលនៃ `curl -sI https://your-site/` (ឧបករណ៍បង្ហាញពាក្យបញ្ជាពិតប្រាកដ)។",
      ],
      [
        "Read the grouped findings: failures and warnings first, passes last; the header table shows the actual values.",
        "អានលទ្ធផលដែលបានដាក់ជាក្រុម៖ បរាជ័យ និងការព្រមានមុន ជាប់ចុងក្រោយ; តារាង header បង្ហាញតម្លៃពិត។",
      ],
      [
        "Copy the suggested nginx lines into the server block (see the Security Headers Generator for a complete set).",
        "ចម្លងបន្ទាត់ nginx ដែលបានស្នើទៅក្នុង server block (មើល Security Headers Generator សម្រាប់សំណុំពេញលេញ)។",
      ],
      ["Reload nginx and scan again until no failure remains.", "reload nginx ហើយស្កេនម្ដងទៀតរហូតដល់គ្មានបរាជ័យ។"],
    ],
    options: [
      ...SCAN_OPTS,
      [
        "input",
        [
          "Pasted response headers or `curl -I` / `curl -v` output for `local` mode.",
          "header ឆ្លើយតប ឬលទ្ធផល `curl -I` / `curl -v` ដែលបិទភ្ជាប់សម្រាប់របៀប `local`។",
        ],
      ],
    ],
    directives: ["add_header", "server_tokens", "more_clear_headers", "proxy_hide_header"],
    basic: [
      ex(
        ["Local scan of pasted headers", "ស្កេនក្នុងម៉ាស៊ីនពី header ដែលបានបិទភ្ជាប់"],
        `HTTP/2 200
server: nginx/1.18.0
content-type: text/html
strict-transport-security: max-age=300
x-powered-by: Express`,
        {
          lang: "text",
          output:
            "CSP_MISSING, HSTS_SHORT (max-age too short), XCTO_MISSING, XFO_MISSING, HSTS_NO_SUBDOMAINS, REFERRER_MISSING, PERMISSIONS_MISSING, SERVER_VERSION (version visible), X_POWERED_BY",
          description: [
            "Typical findings for this response: short HSTS max-age, missing CSP / X-Content-Type-Options / X-Frame-Options / Referrer-Policy, version leak in `Server`, `X-Powered-By` present.",
            "លទ្ធផលធម្មតាសម្រាប់ការឆ្លើយតបនេះ៖ HSTS max-age ខ្លី CSP / X-Content-Type-Options / X-Frame-Options / Referrer-Policy បាត់ ការលេចកំណែក្នុង `Server` មាន `X-Powered-By`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Fix list applied in nginx", "បញ្ជីជួសជុលដែលអនុវត្តក្នុង nginx"],
        `server_tokens off;
server {
    listen 80;
    server_name example.com;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    add_header Content-Security-Policy "default-src 'self'; frame-ancestors 'self'" always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_hide_header X-Powered-By;
    }
}`,
        {
          description: [
            "`proxy_hide_header` removes `X-Powered-By` coming from the backend; `server_tokens off` hides the nginx version. Removing the `Server` header completely needs the headers-more module.",
            "`proxy_hide_header` លុប `X-Powered-By` ដែលមកពី backend; `server_tokens off` លាក់កំណែ nginx។ ការលុប header `Server` ទាំងស្រុងត្រូវការ module headers-more។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Release check: scan staging and production after each deploy.",
        "ការពិនិត្យការចេញផ្សាយ៖ ស្កេន staging និង production បន្ទាប់ពី deploy នីមួយៗ។",
      ],
      ["Auditing a client's site from outside before offering a fix.", "ត្រួតពិនិត្យគេហទំព័រអតិថិជនពីខាងក្រៅមុនផ្ដល់ការជួសជុល។"],
      [
        "Checking what a CDN or WAF adds or strips compared to the origin (scan both).",
        "ពិនិត្យអ្វីដែល CDN ឬ WAF បន្ថែម ឬដកធៀបនឹង origin (ស្កេនទាំងពីរ)។",
      ],
    ],
    practices: [
      [
        "Always use `add_header ... always;` so error pages (4xx/5xx) carry the headers too.",
        "ប្រើ `add_header ... always;` ជានិច្ច ដើម្បីឲ្យទំព័រកំហុស (4xx/5xx) មាន header ដែរ។",
      ],
      [
        "Repeat headers in every location that has its own `add_header`: nginx does not merge them.",
        "ធ្វើ header ម្ដងទៀតក្នុងគ្រប់ location ដែលមាន `add_header` ផ្ទាល់ខ្លួន៖ nginx មិនបញ្ចូលវាទេ។",
      ],
      ["Roll out CSP in report-only mode first.", "ចាប់ផ្ដើម CSP ក្នុងរបៀប report-only មុន។"],
    ],
    errors: [
      [
        ["Scanner says a header is missing but I set it", "scanner និយាយថា header បាត់ ប៉ុន្តែខ្ញុំបានកំណត់"],
        [
          "The header is set in a `server` but a `location` defines its own `add_header`, or the response is an error page without `always`.",
          "header ត្រូវបានកំណត់ក្នុង `server` ប៉ុន្តែ `location` មាន `add_header` ផ្ទាល់ខ្លួន ឬការឆ្លើយតបជាទំព័រកំហុសដែលគ្មាន `always`។",
        ],
        [
          "Repeat the headers in that location and add `always`; test with `curl -sI` on the exact URL.",
          "ធ្វើ header ម្ដងទៀតក្នុង location នោះ ហើយបន្ថែម `always`; សាកល្បងដោយ `curl -sI` លើ URL ពិតប្រាកដ។",
        ],
      ],
      [
        ["Target refused: private or blocked address", "គោលដៅត្រូវបានបដិសេធ៖ អាសយដ្ឋានឯកជន ឬត្រូវបានរារាំង"],
        [
          "Public mode never contacts loopback, private, link-local or metadata addresses (SSRF protection).",
          "របៀប public មិនទាក់ទង loopback អាសយដ្ឋានឯកជន link-local ឬ metadata ទេ (ការការពារ SSRF)។",
        ],
        ["Run `curl -sI` yourself on the server and use `local` mode.", "រត់ `curl -sI` ដោយខ្លួនឯងលើម៉ាស៊ីនមេ ហើយប្រើរបៀប `local`។"],
      ],
      [
        ["Different result than my browser", "លទ្ធផលខុសពី browser របស់ខ្ញុំ"],
        [
          "The scanner does not send cookies or a logged-in session, and CDNs may answer differently by user agent or country.",
          "scanner មិនផ្ញើ cookie ឬ session ដែលបាន login ហើយ CDN អាចឆ្លើយខុសគ្នាតាម user agent ឬប្រទេស។",
        ],
        ["Paste your browser's response headers in `local` mode.", "បិទភ្ជាប់ header ឆ្លើយតបពី browser របស់អ្នកក្នុងរបៀប `local`។"],
      ],
    ],
    security: [
      [
        "Public scans are real requests from our service to the target you enter: only scan sites you own or may test. The service blocks private and internal addresses, limits redirects and response size, and stores nothing.",
        "ការស្កេនសាធារណៈគឺជាសំណើពិតពីសេវារបស់យើងទៅគោលដៅដែលអ្នកបញ្ចូល៖ ស្កេនតែគេហទំព័រដែលអ្នកជាម្ចាស់ ឬអនុញ្ញាតឲ្យសាកល្បង។ សេវារារាំងអាសយដ្ឋានឯកជននិងខាងក្នុង កំណត់ redirect និងទំហំការឆ្លើយតប ហើយមិនរក្សាអ្វីទេ។",
      ],
      ["Local mode processes pasted text in your browser only.", "របៀប local ដំណើរការអត្ថបទដែលបិទភ្ជាប់ក្នុងកម្មវិធីរុករករបស់អ្នកតែប៉ុណ្ណោះ។"],
    ],
    compat: [
      [
        "Finding IDs",
        [
          "HSTS_*, CSP_*, XCTO_*, XFO_*, REFERRER_*, PERMISSIONS_*, COOP_*, CORP_*, SERVER_*, X_POWERED_BY, CORS_WILDCARD*, CACHE_PUBLIC_COOKIE; each is `fail`, `warn`, `info` or `pass`.",
          "HSTS_*, CSP_*, XCTO_*, XFO_*, REFERRER_*, PERMISSIONS_*, COOP_*, CORP_*, SERVER_*, X_POWERED_BY, CORS_WILDCARD*, CACHE_PUBLIC_COOKIE; នីមួយៗជា `fail`, `warn`, `info` ឬ `pass`។",
        ],
      ],
    ],
    verify: [
      [["Fetch the headers yourself", "ទាញ header ដោយខ្លួនឯង"], "curl -sI https://example.com/"],
      [
        ["Follow redirects and show only security headers", "តាម redirect ហើយបង្ហាញតែ security header"],
        "curl -sIL https://example.com/ | grep -iE '^(HTTP|strict-transport|content-security|x-content|x-frame|referrer|permissions|cross-origin|server|x-powered)'",
      ],
      [["After a change", "បន្ទាប់ពីការផ្លាស់ប្ដូរ"], "sudo nginx -t && sudo systemctl reload nginx"],
    ],
    related: [
      "nginx-security-headers-generator",
      "nginx-content-security-policy-generator",
      "nginx-hsts-generator",
      "nginx-cookie-security-checker",
      "nginx-server-version-hiding-generator",
    ],
    limitations: [
      [
        "The scan sees what the server returns to one anonymous request; headers that differ by path, method or login are not covered.",
        "ការស្កេនឃើញអ្វីដែលម៉ាស៊ីនមេត្រឡប់ឲ្យសំណើអនាមិកមួយ; header ដែលខុសតាមផ្លូវ method ឬ login មិនត្រូវបានគ្របដណ្ដប់ទេ។",
      ],
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 2
  buildDoc({
    slug: "nginx-security-headers-generator",
    overview: [
      "Writes the nginx configuration for a complete set of security headers: X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Content-Security-Policy (optionally report-only), HSTS (max-age, includeSubDomains, preload), Cross-Origin-Opener/Embedder/Resource-Policy and server version hiding - as a server block or a reusable snippet.",
      "សរសេរការកំណត់ nginx សម្រាប់សំណុំ security header ពេញលេញ៖ X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Content-Security-Policy (report-only ជាជម្រើស) HSTS (max-age, includeSubDomains, preload) Cross-Origin-Opener/Embedder/Resource-Policy និងការលាក់កំណែម៉ាស៊ីនមេ - ជា server block ឬ snippet ប្រើឡើងវិញ។",
    ],
    purpose: [
      "Every header has several valid values and a few traps (preload rules, `always`, inheritance). The generator picks safe values, validates combinations (for example preload needs one year and `includeSubDomains`) and explains each choice.",
      "header នីមួយៗមានតម្លៃត្រឹមត្រូវច្រើន និងអន្ទាក់មួយចំនួន (ច្បាប់ preload, `always`, មរតក)។ ឧបករណ៍ជ្រើសតម្លៃសុវត្ថិភាព ផ្ទៀងផ្ទាត់ការបញ្ចូលគ្នា (ឧទាហរណ៍ preload ត្រូវការមួយឆ្នាំ និង `includeSubDomains`) ហើយពន្យល់ជម្រើសនីមួយៗ។",
    ],
    whenToUse: [
      "When the Security Headers Scanner reports gaps, when launching a site, or to produce one `snippets/security-headers.conf` that all your sites include.",
      "ពេល Security Headers Scanner រាយការណ៍ចន្លោះ ពេលដាក់ឲ្យប្រើគេហទំព័រ ឬដើម្បីផលិត `snippets/security-headers.conf` មួយដែលគេហទំព័រទាំងអស់ include។",
    ],
    steps: [
      [
        "Choose the output: a full `server` block (with your backend) or a `snippet` file to include.",
        "ជ្រើសលទ្ធផល៖ `server` block ពេញលេញ (ជាមួយ backend របស់អ្នក) ឬឯកសារ `snippet` ដើម្បី include។",
      ],
      [
        "Pick values: frame policy, referrer policy, permissions, CSP text and HSTS options.",
        "ជ្រើសតម្លៃ៖ គោលនយោបាយ frame, referrer, permissions, អត្ថបទ CSP និងជម្រើស HSTS។",
      ],
      [
        "Add the cross-origin isolation headers only if you need them (COOP/COEP can break embeds and popups).",
        "បន្ថែម header cross-origin isolation តែពេលអ្នកត្រូវការ (COOP/COEP អាចបំបែក embed និង popup)។",
      ],
      [
        "Save the snippet, `include` it in each server/location, run `nginx -t`, reload and scan.",
        "រក្សាទុក snippet `include` វាក្នុង server/location នីមួយៗ រត់ `nginx -t` reload ហើយស្កេន។",
      ],
    ],
    options: [
      [
        "style",
        [
          "`server`: a complete server block with the headers. `snippet`: only the `add_header` lines for `/etc/nginx/snippets/security-headers.conf`.",
          "`server`៖ server block ពេញលេញជាមួយ header។ `snippet`៖ តែបន្ទាត់ `add_header` សម្រាប់ `/etc/nginx/snippets/security-headers.conf`។",
        ],
        "server",
        ["server", "snippet"],
      ],
      ["domain", ["Server name for the `server` style.", "ឈ្មោះម៉ាស៊ីនមេសម្រាប់ style `server`។"], "example.com"],
      [
        "xFrame",
        [
          "`X-Frame-Options`: `DENY` (never framed), `SAMEORIGIN` (framed only by your site), or not sent (rely on CSP `frame-ancestors`).",
          "`X-Frame-Options`៖ `DENY` (មិនដែល frame) `SAMEORIGIN` (frame តែដោយគេហទំព័ររបស់អ្នក) ឬមិនផ្ញើ (ពឹង CSP `frame-ancestors`)។",
        ],
        "SAMEORIGIN",
        ["DENY", "SAMEORIGIN", ""],
      ],
      [
        "xContentType",
        [
          "`X-Content-Type-Options: nosniff` stops browsers guessing a MIME type.",
          "`X-Content-Type-Options: nosniff` បញ្ឈប់ browser ស្មានប្រភេទ MIME។",
        ],
        "true",
      ],
      [
        "referrer",
        ["`Referrer-Policy`: how much of the URL is sent to other sites.", "`Referrer-Policy`៖ ចំនួន URL ដែលផ្ញើទៅគេហទំព័រដទៃ។"],
        "strict-origin-when-cross-origin",
        ["no-referrer", "same-origin", "strict-origin", "strict-origin-when-cross-origin", ""],
      ],
      [
        "permissions",
        [
          "`Permissions-Policy`: browser features the page may use; `camera=()` disables a feature for everyone.",
          "`Permissions-Policy`៖ លក្ខណៈពិសេស browser ដែលទំព័រអាចប្រើ; `camera=()` បិទលក្ខណៈពិសេសសម្រាប់អ្នកទាំងអស់។",
        ],
        "camera=(), microphone=(), geolocation=(), payment=()",
      ],
      [
        "csp",
        [
          "The `Content-Security-Policy` value; empty skips it. Build one in the CSP Generator.",
          "តម្លៃ `Content-Security-Policy`; ទទេរំលង។ បង្កើតមួយក្នុង CSP Generator។",
        ],
        "default-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
      ],
      [
        "cspReportOnly",
        [
          "Sends `Content-Security-Policy-Report-Only`: violations are reported, nothing is blocked.",
          "ផ្ញើ `Content-Security-Policy-Report-Only`៖ ការរំលោភត្រូវបានរាយការណ៍ គ្មានអ្វីត្រូវបានរារាំង។",
        ],
        "false",
      ],
      [
        "hsts",
        ["Adds `Strict-Transport-Security` (only meaningful over HTTPS).", "បន្ថែម `Strict-Transport-Security` (មានន័យតែលើ HTTPS)។"],
        "true",
      ],
      [
        "hstsMaxAge",
        [
          "`max-age` in seconds (63072000 = 2 years). Maximum accepted: 63072000.",
          "`max-age` គិតជាវិនាទី (63072000 = 2 ឆ្នាំ)។ អតិបរមាដែលទទួល៖ 63072000។",
        ],
        "63072000",
      ],
      ["hstsSubdomains", ["Adds `includeSubDomains`.", "បន្ថែម `includeSubDomains`។"], "true"],
      [
        "hstsPreload",
        [
          "Adds `preload`; needs max-age of at least 31536000 and `includeSubDomains` or the tool refuses.",
          "បន្ថែម `preload`; ត្រូវការ max-age យ៉ាងតិច 31536000 និង `includeSubDomains` បើមិនដូច្នេះឧបករណ៍បដិសេធ។",
        ],
        "false",
      ],
      [
        "coop",
        ["`Cross-Origin-Opener-Policy` (window isolation).", "`Cross-Origin-Opener-Policy` (ការញែក window)។"],
        "",
        ["", "same-origin", "same-origin-allow-popups", "unsafe-none"],
      ],
      [
        "coep",
        [
          "`Cross-Origin-Embedder-Policy` (needed with COOP for cross-origin isolation).",
          "`Cross-Origin-Embedder-Policy` (ត្រូវការជាមួយ COOP សម្រាប់ cross-origin isolation)។",
        ],
        "",
        ["", "require-corp", "credentialless"],
      ],
      [
        "corp",
        ["`Cross-Origin-Resource-Policy`: who may load your resources.", "`Cross-Origin-Resource-Policy`៖ អ្នកណាអាចផ្ទុក resource របស់អ្នក។"],
        "",
        ["", "same-origin", "same-site", "cross-origin"],
      ],
      [
        "hide",
        [
          "Writes `server_tokens off;` (and removes `Server` if headers-more is selected).",
          "សរសេរ `server_tokens off;` (និងលុប `Server` បើជ្រើស headers-more)។",
        ],
        "true",
      ],
      [
        "backend",
        ["Backend URL for the `server` style; empty serves static files.", "URL backend សម្រាប់ style `server`; ទទេបម្រើឯកសារ static។"],
        "http://127.0.0.1:3000",
      ],
      [
        "mod_headers_more",
        [
          "Tick if headers-more is installed so the `Server` header can be removed.",
          "ធីកបើ headers-more ត្រូវបានដំឡើង ដើម្បីឲ្យអាចលុប header `Server`។",
        ],
        "false",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["add_header", "server_tokens", "more_clear_headers", "include"],
    basic: [
      ex(
        ["Snippet included by every site", "snippet ដែលគ្រប់គេហទំព័រ include"],
        `add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
add_header X-Frame-Options SAMEORIGIN always;
add_header X-Content-Type-Options nosniff always;
add_header Referrer-Policy strict-origin-when-cross-origin always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;
add_header Content-Security-Policy "default-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'" always;`,
        {
          description: [
            "Save as `/etc/nginx/snippets/security-headers.conf` and `include snippets/security-headers.conf;` in the `server` and in every `location` that uses its own `add_header`.",
            "រក្សាទុកជា `/etc/nginx/snippets/security-headers.conf` ហើយ `include snippets/security-headers.conf;` ក្នុង `server` និងគ្រប់ `location` ដែលប្រើ `add_header` ផ្ទាល់ខ្លួន។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Strict API: nothing may frame, load or embed the responses", "API តឹងរ៉ឹង៖ គ្មានអ្វីអាច frame ផ្ទុក ឬ embed ការឆ្លើយតប"],
        `server_tokens off;
server {
    listen 80;
    server_name api.example.com;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;
    add_header Content-Security-Policy "default-src 'none'; frame-ancestors 'none'" always;
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Resource-Policy same-origin always;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "`preload` is a long-term commitment: submit only after every subdomain works over HTTPS (hstspreload.org).",
            "`preload` ជាការប្តេជ្ញាចិត្តរយៈពេលវែង៖ ដាក់ស្នើតែបន្ទាប់ពីគ្រប់ subdomain ដំណើរការលើ HTTPS (hstspreload.org)។",
          ],
        },
      ),
    ],
    useCases: [
      ["One shared snippet for ten sites.", "snippet រួមមួយសម្រាប់គេហទំព័រដប់។"],
      ["Hardening an API that returns only JSON (strict CSP and CORP).", "ពង្រឹង API ដែលត្រឡប់តែ JSON (CSP និង CORP តឹងរ៉ឹង)។"],
      ["Passing a penetration-test finding about missing headers.", "ជួសជុលលទ្ធផល penetration test អំពី header បាត់។"],
    ],
    practices: [
      [
        "Use `always` on every header; without it nginx adds headers only to 2xx/3xx responses.",
        "ប្រើ `always` លើគ្រប់ header; បើគ្មានវា nginx បន្ថែម header តែលើការឆ្លើយតប 2xx/3xx។",
      ],
      ["Start HSTS with a short max-age (5 minutes), then raise it.", "ចាប់ផ្ដើម HSTS ជាមួយ max-age ខ្លី (5 នាទី) បន្ទាប់មកបង្កើន។"],
      ["Deploy CSP as report-only for a week, fix violations, then enforce.", "deploy CSP ជា report-only មួយសប្ដាហ៍ ជួសជុលការរំលោភ បន្ទាប់មកបង្ខំ។"],
      ["`X-XSS-Protection` is obsolete; do not rely on it.", "`X-XSS-Protection` ហួសសម័យ; កុំពឹងលើវា។"],
    ],
    errors: [
      [
        ["A header disappears in one location", "header បាត់ក្នុង location មួយ"],
        [
          "The location has its own `add_header`, which cancels all inherited ones.",
          "location មាន `add_header` ផ្ទាល់ខ្លួន ដែលលុបបំបាត់ទាំងអស់ដែលទទួលមរតក។",
        ],
        ["`include` the snippet inside that location too.", "`include` snippet ក្នុង location នោះផងដែរ។"],
      ],
      [
        ["Site breaks after CSP", "គេហទំព័រខូចបន្ទាប់ពី CSP"],
        ["Inline scripts/styles or third-party hosts are blocked.", "script/style ក្នុងបន្ទាត់ ឬ host ភាគីទីបីត្រូវបានរារាំង។"],
        [
          "Switch to report-only, read the console violations, extend the policy.",
          "ប្ដូរទៅ report-only អានការរំលោភក្នុង console ពង្រីកគោលនយោបាយ។",
        ],
      ],
      [
        ["Users cannot reach HTTP after HSTS", "អ្នកប្រើមិនអាចចូល HTTP បន្ទាប់ពី HSTS"],
        [
          "HSTS tells browsers to refuse plain HTTP for the whole max-age (and subdomains).",
          "HSTS ប្រាប់ browser ឲ្យបដិសេធ HTTP ធម្មតាពេញមួយ max-age (និង subdomain)។",
        ],
        [
          "Fix HTTPS on all subdomains; to undo, serve `max-age=0` over HTTPS.",
          "ជួសជុល HTTPS លើ subdomain ទាំងអស់; ដើម្បីមិនធ្វើវិញ បម្រើ `max-age=0` លើ HTTPS។",
        ],
      ],
    ],
    security: [
      [
        "Headers reduce risk but do not replace input validation, patching or authentication.",
        "header កាត់បន្ថយហានិភ័យ ប៉ុន្តែមិនជំនួសការផ្ទៀងផ្ទាត់ input ការ patch ឬការផ្ទៀងផ្ទាត់ទេ។",
      ],
      [
        "`Permissions-Policy` should deny what you do not use; an XSS then cannot turn on the camera.",
        "`Permissions-Policy` គួរបដិសេធអ្វីដែលអ្នកមិនប្រើ; XSS មិនអាចបើកកាមេរ៉ាបាន។",
      ],
      [
        "COOP/COEP isolate your page but can break payment popups and third-party embeds: test first.",
        "COOP/COEP ញែកទំព័ររបស់អ្នក ប៉ុន្តែអាចបំបែក popup ទូទាត់ និង embed ភាគីទីបី៖ សាកល្បងមុន។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check headers on a success and an error page", "ពិនិត្យ header លើទំព័រជោគជ័យ និងទំព័រកំហុស"],
        "curl -sI https://example.com/ | grep -iE 'strict|x-frame|x-content|referrer|permissions|content-security'; curl -sI https://example.com/does-not-exist | grep -ic strict",
      ],
    ],
    related: [
      "nginx-security-headers-scanner",
      "nginx-content-security-policy-generator",
      "nginx-hsts-generator",
      "nginx-server-version-hiding-generator",
      "nginx-security-hardening-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 3
  buildDoc({
    slug: "nginx-security-config-analyzer",
    overview: [
      "Static security review of an nginx configuration: the security rules of the Config Analyzer (S001-S013) plus full syntax and context validation. It reports a score and grade for security only, each finding with severity, explanation, the line and the directive that fixes it.",
      "ការពិនិត្យសុវត្ថិភាពបែប static នៃការកំណត់ nginx៖ ច្បាប់សុវត្ថិភាពរបស់ Config Analyzer (S001-S013) បូកការផ្ទៀងផ្ទាត់ syntax និងបរិបទពេញលេញ។ វារាយការណ៍ពិន្ទុនិងថ្នាក់សម្រាប់សុវត្ថិភាពតែប៉ុណ្ណោះ ជាមួយលទ្ធផលនីមួយៗមានភាពធ្ងន់ធ្ងរ ការពន្យល់ បន្ទាត់ និង directive ដែលជួសជុល។",
    ],
    purpose: [
      "Find the configuration mistakes attackers look for: version disclosure, obsolete TLS, weak ciphers, directory listing, `alias` traversal, unlimited bodies, missing HSTS and headers, no rate limit, exposed dotfiles.",
      "រកកំហុសការកំណត់ដែលអ្នកវាយប្រហារស្វែងរក៖ ការលេចកំណែ TLS ហួសសម័យ cipher ខ្សោយ directory listing `alias` traversal body គ្មានកំណត់ HSTS និង header បាត់ គ្មាន rate limit ឯកសារ dotfile ត្រូវបានបង្ហាញ។",
    ],
    whenToUse: [
      "Before launch, after inheriting a server, in CI, or as the security part of a periodic review. It does not scan the live server; combine with the Security Headers Scanner and the SSL checkers.",
      "មុនដាក់ឲ្យប្រើ បន្ទាប់ពីទទួលម៉ាស៊ីនមេមរតក ក្នុង CI ឬជាផ្នែកសុវត្ថិភាពនៃការពិនិត្យតាមកាលកំណត់។ វាមិនស្កេនម៉ាស៊ីនមេផ្ទាល់ទេ; ប្រើជាមួយ Security Headers Scanner និង SSL checker។",
    ],
    steps: [
      [
        "Paste the full configuration (best: `sudo nginx -T` output so includes are expanded).",
        "បិទភ្ជាប់ការកំណត់ពេញលេញ (ល្អបំផុត៖ លទ្ធផល `sudo nginx -T` ដើម្បីឲ្យ include ត្រូវបានពង្រីក)។",
      ],
      [
        "Set the target nginx version and edition (the TLS defaults depend on the version).",
        "កំណត់កំណែ nginx គោលដៅ និង edition (លំនាំដើម TLS អាស្រ័យលើកំណែ)។",
      ],
      ["Choose a report format and fix `high` findings first.", "ជ្រើសទ្រង់ទ្រាយរបាយការណ៍ ហើយជួសជុល `high` មុន។"],
      ["Run `nginx -t`, reload and re-analyse until the grade is acceptable.", "រត់ `nginx -t` reload ហើយវិភាគម្ដងទៀតរហូតដល់ថ្នាក់អាចទទួលយកបាន។"],
    ],
    options: [
      ["config", ["The nginx configuration to review.", "ការកំណត់ nginx ដែលត្រូវពិនិត្យ។"]],
      ["reportFormat", ["Report format.", "ទ្រង់ទ្រាយរបាយការណ៍។"], "text", ["text", "markdown", "json", "csv"]],
      [
        "nginxVersion",
        [
          "Target version; before 1.23.4 a missing `ssl_protocols` is reported because the default included TLS 1.0/1.1.",
          "កំណែគោលដៅ; មុន 1.23.4 `ssl_protocols` ដែលបាត់ត្រូវបានរាយការណ៍ ព្រោះលំនាំដើមរួមមាន TLS 1.0/1.1។",
        ],
        "1.28",
      ],
      ["edition", ["Open Source or Plus.", "Open Source ឬ Plus។"], "oss", ["oss", "plus"]],
    ],
    directives: [
      "server_tokens",
      "ssl_protocols",
      "ssl_ciphers",
      "autoindex",
      "alias",
      "client_max_body_size",
      "limit_req",
      "add_header",
      "ssl_stapling",
      "ssl_session_cache",
    ],
    basic: [
      ex(
        ["A risky server block", "server block ដែលមានហានិភ័យ"],
        `http {
  server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate /etc/ssl/a.pem;
    ssl_certificate_key /etc/ssl/a.key;
    ssl_protocols TLSv1 TLSv1.1 TLSv1.2;
    location /files { alias /srv/files/; autoindex on; }
  }
}`,
        {
          lang: "nginx",
          verify: false,
          output:
            "Score 33/100 (grade F)\n[HIGH] Obsolete TLS versions (TLSv1, TLSv1.1)\n[HIGH] alias path traversal (/files with alias /srv/files/)\n[MEDIUM] Directory listing is on\n[MEDIUM] HSTS missing\n[MEDIUM] nginx version is visible\n...",
        },
      ),
    ],
    advanced: [
      ex(
        ["The same server, hardened", "server ដូចគ្នា ដែលបានពង្រឹង"],
        `server_tokens off;
server {
    listen 443 ssl;
    http2 on;
    server_name example.com;
    ssl_certificate     /etc/ssl/a.pem;
    ssl_certificate_key /etc/ssl/a.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SSL:10m;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    client_max_body_size 10m;
    location /files/ { alias /srv/files/; autoindex off; }
}`,
        {
          description: [
            "`location /files/` and `alias /srv/files/;` both end with a slash, so `/files../` can no longer escape the directory.",
            "`location /files/` និង `alias /srv/files/;` ទាំងពីរបញ្ចប់ដោយ slash ដូច្នេះ `/files../` មិនអាចចេញពីថតទៀតទេ។",
          ],
        },
      ),
    ],
    useCases: [
      ["CI job that fails on any `high` finding.", "job CI ដែលបរាជ័យពេលមានលទ្ធផល `high` ណាមួយ។"],
      [
        "Pre-audit preparation for ISO 27001 / PCI DSS evidence of TLS and header settings.",
        "ការរៀបចំមុនការត្រួតពិនិត្យ សម្រាប់ភស្តុតាងការកំណត់ TLS និង header ISO 27001 / PCI DSS។",
      ],
    ],
    practices: [
      ["Analyse the effective configuration (`nginx -T`), not one file of many.", "វិភាគការកំណត់ពិត (`nginx -T`) មិនមែនឯកសារមួយក្នុងចំណោមច្រើន។"],
      [
        "Mark accepted risks in a comment next to the directive and keep the report in the ticket.",
        "សម្គាល់ហានិភ័យដែលបានទទួលយកក្នុងមតិយោបល់ក្បែរ directive ហើយរក្សារបាយការណ៍ក្នុង ticket។",
      ],
      [
        "Re-run after every nginx upgrade: defaults change (TLS versions in 1.23.4, `http2` in 1.25.1).",
        "រត់ម្ដងទៀតបន្ទាប់ពីការអាប់គ្រេដ nginx ទាំងអស់៖ លំនាំដើមប្ដូរ (កំណែ TLS ក្នុង 1.23.4 `http2` ក្នុង 1.25.1)។",
      ],
    ],
    errors: [
      [
        ["No findings on a short fragment", "គ្មានលទ្ធផលលើ fragment ខ្លី"],
        ["Rules need `http`, `server` and inheritance context.", "ច្បាប់ត្រូវការ `http`, `server` និងបរិបទមរតក។"],
        ["Paste the complete file.", "បិទភ្ជាប់ឯកសារពេញលេញ។"],
      ],
      [
        ["Finding for a directive in an included file I did not paste", "លទ្ធផលសម្រាប់ directive ក្នុងឯកសារ include ដែលខ្ញុំមិនបានបិទភ្ជាប់"],
        [
          "The setting lives in another file (for example `include snippets/ssl.conf`).",
          "ការកំណត់ស្ថិតនៅក្នុងឯកសារផ្សេង (ឧទាហរណ៍ `include snippets/ssl.conf`)។",
        ],
        ["Use `nginx -T` output as the input.", "ប្រើលទ្ធផល `nginx -T` ជាការបញ្ចូល។"],
      ],
    ],
    security: [
      [
        "The configuration (which can contain paths, internal addresses and tokens) never leaves your browser.",
        "ការកំណត់ (ដែលអាចមានផ្លូវ អាសយដ្ឋានខាងក្នុង និង token) មិនចាកចេញពីកម្មវិធីរុករករបស់អ្នកទេ។",
      ],
      ["The score is a guide: a high score does not prove the server is secure.", "ពិន្ទុគ្រាន់តែជាមគ្គុទេសក៍៖ ពិន្ទុខ្ពស់មិនបញ្ជាក់ថាម៉ាស៊ីនមេសុវត្ថិភាពទេ។"],
    ],
    compat: [
      [
        "Rules",
        [
          "S001 version visible, S002 TLS versions, S003 HSTS, S004-* missing headers, S005 autoindex, S006 weak ciphers, S007 no rate limit, S009 body size, S010 hidden files, S011 add_header inheritance, S012 `if` in proxy location, S013 alias traversal.",
          "S001 កំណែបង្ហាញ S002 កំណែ TLS S003 HSTS S004-* header បាត់ S005 autoindex S006 cipher ខ្សោយ S007 គ្មាន rate limit S009 ទំហំ body S010 ឯកសារលាក់ S011 មរតក add_header S012 `if` ក្នុង location proxy S013 alias traversal។",
        ],
      ],
    ],
    verify: [
      [["Dump the effective configuration", "ទាញយកការកំណត់ពិត"], "sudo nginx -T > effective.conf 2>&1"],
      [["Validate syntax with the real nginx", "ផ្ទៀងផ្ទាត់ syntax ដោយ nginx ពិត"], "sudo nginx -t"],
      [["Scan the live site afterwards", "ស្កេនគេហទំព័រផ្ទាល់បន្ទាប់"], "curl -sI https://example.com | grep -iE 'strict|server'"],
    ],
    related: [
      "nginx-config-analyzer",
      "nginx-security-hardening-generator",
      "nginx-security-headers-scanner",
      "nginx-ssl-tls-config-generator",
      "nginx-config-validator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 4
  buildDoc({
    slug: "nginx-ssl-tls-config-generator",
    overview: [
      "Generates an HTTPS server block with the Mozilla `modern`, `intermediate` or `old` TLS profile: protocols, ciphers, session cache and timeout, session tickets, optional OCSP stapling with resolver, DH parameters, TLS 1.3 early data, HTTP/2, HTTP/3, HSTS and an HTTP to HTTPS redirect.",
      "បង្កើត server block HTTPS ជាមួយ TLS profile Mozilla `modern`, `intermediate` ឬ `old`៖ protocol, cipher, session cache និង timeout, session ticket, OCSP stapling ជាមួយ resolver ជាជម្រើស DH parameter, TLS 1.3 early data, HTTP/2, HTTP/3, HSTS និង redirect HTTP ទៅ HTTPS។",
    ],
    purpose: [
      "TLS settings age quickly. The profiles follow Mozilla's recommendations, work with the version you target, and the notes explain trade-offs (0-RTT replay, tickets and forward secrecy).",
      "ការកំណត់ TLS ហួសសម័យលឿន។ profile តាមអនុសាសន៍របស់ Mozilla ដំណើរការជាមួយកំណែដែលអ្នកគោលដៅ ហើយកំណត់ចំណាំពន្យល់ការដោះដូរ (0-RTT replay, ticket និង forward secrecy)។",
    ],
    whenToUse: [
      "For every HTTPS site. After generating, test the result with the SSL Certificate Checker and an external grader (SSL Labs).",
      "សម្រាប់គេហទំព័រ HTTPS ទាំងអស់។ បន្ទាប់ពីបង្កើត សាកល្បងលទ្ធផលដោយ SSL Certificate Checker និងអ្នកដាក់ពិន្ទុខាងក្រៅ (SSL Labs)។",
    ],
    steps: [
      [
        "Enter the domains, certificate and key paths and the chain file used for OCSP.",
        "បញ្ចូលដែន ផ្លូវ certificate និង key និងឯកសារ chain ដែលប្រើសម្រាប់ OCSP។",
      ],
      [
        "Choose the profile: `intermediate` unless you know all clients support TLS 1.3 (`modern`) or you must support Windows XP-era clients (`old`).",
        "ជ្រើស profile៖ `intermediate` លើកលែងតែអ្នកដឹងថាអតិថិជនទាំងអស់គាំទ្រ TLS 1.3 (`modern`) ឬត្រូវគាំទ្រអតិថិជនសម័យ Windows XP (`old`)។",
      ],
      [
        "Decide on OCSP, DH parameters, tickets and early data; enable HTTP/2 and optionally HTTP/3.",
        "សម្រេចអំពី OCSP, DH parameter, ticket និង early data; បើក HTTP/2 និង HTTP/3 ជាជម្រើស។",
      ],
      [
        "Create `dhparam.pem` if used, copy the config, `nginx -t`, reload, grade the site.",
        "បង្កើត `dhparam.pem` បើប្រើ ចម្លង config `nginx -t` reload ដាក់ពិន្ទុគេហទំព័រ។",
      ],
    ],
    options: [
      ["domain", ["Server names.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com www.example.com"],
      [
        "profile",
        [
          "`modern` TLS 1.3 only; `intermediate` TLS 1.2+1.3 with ECDHE AEAD ciphers; `old` TLS 1.0+ with legacy ciphers.",
          "`modern` តែ TLS 1.3; `intermediate` TLS 1.2+1.3 ជាមួយ cipher ECDHE AEAD; `old` TLS 1.0+ ជាមួយ cipher ចាស់។",
        ],
        "intermediate",
        ["modern", "intermediate", "old"],
      ],
      [
        "certPath",
        ["`ssl_certificate`: full chain PEM.", "`ssl_certificate`៖ full chain PEM។"],
        "/etc/letsencrypt/live/example.com/fullchain.pem",
      ],
      ["keyPath", ["`ssl_certificate_key`.", "`ssl_certificate_key`។"], "/etc/letsencrypt/live/example.com/privkey.pem"],
      [
        "chainPath",
        [
          "`ssl_trusted_certificate`: issuer chain used to verify OCSP responses.",
          "`ssl_trusted_certificate`៖ issuer chain ដែលប្រើផ្ទៀងផ្ទាត់ចម្លើយ OCSP។",
        ],
        "/etc/letsencrypt/live/example.com/chain.pem",
      ],
      [
        "dhparam",
        [
          "`ssl_dhparam` file; ignored for `modern`. Create with `openssl dhparam -out dhparam.pem 2048`.",
          "ឯកសារ `ssl_dhparam`; មិនអើពើសម្រាប់ `modern`។ បង្កើតដោយ `openssl dhparam -out dhparam.pem 2048`។",
        ],
        "/etc/nginx/ssl/dhparam.pem",
      ],
      [
        "ocsp",
        [
          "OCSP stapling: `ssl_stapling on`, `ssl_stapling_verify on`, `ssl_trusted_certificate`, `resolver`.",
          "OCSP stapling៖ `ssl_stapling on`, `ssl_stapling_verify on`, `ssl_trusted_certificate`, `resolver`។",
        ],
        "true",
      ],
      [
        "resolver",
        [
          "DNS servers for OCSP (`resolver ... valid=300s; resolver_timeout 5s;`).",
          "ម៉ាស៊ីនមេ DNS សម្រាប់ OCSP (`resolver ... valid=300s; resolver_timeout 5s;`)។",
        ],
        "1.1.1.1 8.8.8.8",
      ],
      [
        "sessionTickets",
        [
          "`ssl_session_tickets on`. Default off: tickets can weaken forward secrecy unless keys rotate.",
          "`ssl_session_tickets on`។ លំនាំដើមបិទ៖ ticket អាចធ្វើឲ្យ forward secrecy ខ្សោយ លុះត្រាតែ key បង្វិល។",
        ],
        "false",
      ],
      [
        "earlyData",
        [
          "`ssl_early_data on` plus an `Early-Data: $ssl_early_data` header to the backend (0-RTT is replayable).",
          "`ssl_early_data on` បូក header `Early-Data: $ssl_early_data` ទៅ backend (0-RTT អាច replay)។",
        ],
        "false",
      ],
      ["backend", ["Backend URL; empty serves static files.", "URL backend; ទទេបម្រើឯកសារ static។"], "http://127.0.0.1:3000"],
    ],
    common: ["nginxVersion", "edition", "output", "http2", "http3", "hsts", "redirectHttp"],
    directives: [
      "ssl_certificate",
      "ssl_certificate_key",
      "ssl_protocols",
      "ssl_ciphers",
      "ssl_prefer_server_ciphers",
      "ssl_session_cache",
      "ssl_session_timeout",
      "ssl_session_tickets",
      "ssl_dhparam",
      "ssl_stapling",
      "ssl_stapling_verify",
      "ssl_trusted_certificate",
      "resolver",
      "resolver_timeout",
      "ssl_early_data",
      "http2",
      "http3",
      "listen",
    ],
    basic: [
      ex(
        ["Intermediate profile with OCSP stapling", "profile intermediate ជាមួយ OCSP stapling"],
        `server {
    listen 80;
    server_name example.com;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl;
    http2 on;
    server_name example.com;

    ssl_certificate         /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key     /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_trusted_certificate /etc/letsencrypt/live/example.com/chain.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    ssl_stapling on;
    ssl_stapling_verify on;
    resolver 1.1.1.1 8.8.8.8 valid=300s;
    resolver_timeout 5s;

    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    location / { root /var/www/html; }
}`,
        {
          description: [
            "`nginx -t` prints a harmless warning when the certificate has no OCSP responder URL; that is normal for self-signed test certificates.",
            "`nginx -t` បោះពុម្ពការព្រមានដែលគ្មានគ្រោះថ្នាក់ពេល certificate គ្មាន URL OCSP responder; នោះជារឿងធម្មតាសម្រាប់ certificate សាកល្បង self-signed។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Modern profile with HTTP/3 and 0-RTT guarded for the backend", "profile modern ជាមួយ HTTP/3 និង 0-RTT ដែលការពារសម្រាប់ backend"],
        `server {
    listen 443 ssl;
    listen 443 quic reuseport;
    http2 on;
    http3 on;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols TLSv1.3;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;
    ssl_early_data on;

    add_header Alt-Svc 'h3=":443"; ma=86400' always;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Early-Data $ssl_early_data;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "Open UDP 443 in the firewall. The backend must answer `425 Too Early` to non-idempotent requests that carry `Early-Data: 1`.",
            "បើក UDP 443 ក្នុង firewall។ backend ត្រូវតែឆ្លើយ `425 Too Early` ចំពោះសំណើ non-idempotent ដែលមាន `Early-Data: 1`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Moving from an old `ssl_protocols TLSv1 TLSv1.1 TLSv1.2` copy-paste to a current profile.",
        "ផ្លាស់ពី `ssl_protocols TLSv1 TLSv1.1 TLSv1.2` ចម្លងបិទភ្ជាប់ចាស់ ទៅ profile បច្ចុប្បន្ន។",
      ],
      ["Achieving an A/A+ grade on SSL Labs.", "ទទួលបានថ្នាក់ A/A+ លើ SSL Labs។"],
      ["Enabling HTTP/3 on an existing HTTPS site.", "បើក HTTP/3 លើគេហទំព័រ HTTPS ដែលមានស្រាប់។"],
    ],
    practices: [
      [
        "Prefer `intermediate`; drop to `old` only with traffic data proving you need it.",
        "ចូលចិត្ត `intermediate`; ធ្លាក់ទៅ `old` តែជាមួយទិន្នន័យចរាចរណ៍ដែលបញ្ជាក់ថាអ្នកត្រូវការ។",
      ],
      [
        "Use `fullchain.pem` for `ssl_certificate` so clients get intermediates.",
        "ប្រើ `fullchain.pem` សម្រាប់ `ssl_certificate` ដើម្បីឲ្យអតិថិជនទទួល intermediate។",
      ],
      [
        "Renew certificates automatically and reload nginx after renewal (`certbot --deploy-hook 'systemctl reload nginx'`).",
        "បន្តប័ណ្ណ certificate ដោយស្វ័យប្រវត្តិ ហើយ reload nginx ក្រោយការបន្តប័ណ្ណ (`certbot --deploy-hook 'systemctl reload nginx'`)។",
      ],
      [
        "Check your CA still supports OCSP before keeping stapling on; some CAs ended OCSP in favour of CRLs.",
        "ពិនិត្យថា CA របស់អ្នកនៅតែគាំទ្រ OCSP មុនរក្សា stapling; CA ខ្លះបានបញ្ចប់ OCSP ជំនួសដោយ CRL។",
      ],
    ],
    errors: [
      [
        ["SSL_CTX_use_PrivateKey_file failed (key values mismatch)", "SSL_CTX_use_PrivateKey_file failed (key values mismatch)"],
        ["The key does not belong to the certificate.", "key មិនមែនជារបស់ certificate ទេ។"],
        [
          "Compare `openssl x509 -noout -modulus -in cert | md5sum` and the same for the key.",
          "ប្រៀបធៀប `openssl x509 -noout -modulus -in cert | md5sum` និងដូចគ្នាសម្រាប់ key។",
        ],
      ],
      [
        [
          "ssl_stapling ignored, no OCSP responder URL in the certificate",
          "ssl_stapling ignored, no OCSP responder URL in the certificate",
        ],
        [
          "The certificate has no OCSP URL (self-signed, or CA stopped OCSP).",
          "certificate គ្មាន URL OCSP (self-signed ឬ CA បានបញ្ឈប់ OCSP)។",
        ],
        ["Turn `ocsp` off; it is only a warning.", "បិទ `ocsp`; វាគ្រាន់តែជាការព្រមាន។"],
      ],
      [
        ["Old clients cannot connect after switching to modern", "អតិថិជនចាស់មិនអាចតភ្ជាប់ក្រោយប្ដូរទៅ modern"],
        ["They do not support TLS 1.3.", "ពួកគេមិនគាំទ្រ TLS 1.3។"],
        ["Use `intermediate`, or check client share in your logs first.", "ប្រើ `intermediate` ឬពិនិត្យចំណែកអតិថិជនក្នុង log ជាមុន។"],
      ],
      [
        ["ERR_SSL_PROTOCOL_ERROR / HTTP/3 not used", "ERR_SSL_PROTOCOL_ERROR / HTTP/3 មិនត្រូវបានប្រើ"],
        [
          "UDP 443 blocked, nginx without `--with-http_v3_module`, or no `Alt-Svc`.",
          "UDP 443 ត្រូវបានរារាំង nginx គ្មាន `--with-http_v3_module` ឬគ្មាន `Alt-Svc`។",
        ],
        [
          "Open the port, check `nginx -V`, keep the `Alt-Svc` header on the TCP site.",
          "បើក port ពិនិត្យ `nginx -V` រក្សា header `Alt-Svc` លើគេហទំព័រ TCP។",
        ],
      ],
    ],
    security: [
      [
        "Never expose private keys: `chmod 600`, owned by root, outside the web root and out of git.",
        "កុំបង្ហាញ private key៖ `chmod 600` ជាកម្មសិទ្ធិ root នៅក្រៅ web root និងក្រៅ git។",
      ],
      ["TLS 1.0/1.1 and RC4/3DES are broken; PCI DSS forbids them.", "TLS 1.0/1.1 និង RC4/3DES ខូច; PCI DSS ហាមឃាត់ពួកវា។"],
      [
        "0-RTT early data can be replayed by an attacker: use it only for safe, idempotent requests.",
        "early data 0-RTT អាចត្រូវបាន replay ដោយអ្នកវាយប្រហារ៖ ប្រើតែសម្រាប់សំណើសុវត្ថិភាព idempotent។",
      ],
    ],
    compat: [
      [
        "TLS 1.3",
        [
          "Needs nginx built with OpenSSL 1.1.1+ (any official package); `ssl_protocols TLSv1.3` is accepted from nginx 1.13.0.",
          "ត្រូវការ nginx ដែល build ជាមួយ OpenSSL 1.1.1+ (កញ្ចប់ផ្លូវការណាមួយ); `ssl_protocols TLSv1.3` ត្រូវបានទទួលចាប់ពី nginx 1.13.0។",
        ],
      ],
      [
        "HTTP/3",
        [
          "nginx 1.25.0+ with `--with-http_v3_module` and an OpenSSL/QUIC-capable library.",
          "nginx 1.25.0+ ជាមួយ `--with-http_v3_module` និង library OpenSSL/QUIC ដែលគាំទ្រ។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Handshake, protocol and cipher", "handshake protocol និង cipher"],
        "openssl s_client -connect example.com:443 -servername example.com -tls1_3 -brief </dev/null",
      ],
      [
        ["Confirm TLS 1.1 is refused", "បញ្ជាក់ថា TLS 1.1 ត្រូវបានបដិសេធ"],
        "openssl s_client -connect example.com:443 -servername example.com -tls1_1 </dev/null 2>&1 | grep -iE 'alert|handshake failure|no protocols'",
      ],
      [
        ["OCSP stapling", "OCSP stapling"],
        "openssl s_client -connect example.com:443 -servername example.com -status </dev/null 2>/dev/null | grep -A3 'OCSP Response Status'",
      ],
      [["HTTP/3 (curl built with HTTP/3)", "HTTP/3 (curl ដែលមាន HTTP/3)"], "curl -sI --http3 https://example.com/"],
    ],
    related: [
      "nginx-ssl-certificate-checker",
      "nginx-ssl-certificate-expiry-checker",
      "nginx-hsts-generator",
      "nginx-http-to-https-redirect-generator",
      "nginx-mutual-tls-config-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 5
  buildDoc({
    slug: "nginx-ssl-certificate-checker",
    overview: [
      "Inspects the TLS certificate chain of a host (or of pasted `openssl s_client` output): subject and SANs, issuer, validity dates, key size and algorithm, signature algorithm, whether the chain is complete or self-signed, whether the host name matches, and the negotiated protocol. Findings use IDs such as CERT_EXPIRED, CERT_WEAK_KEY, CERT_NO_SAN.",
      "ពិនិត្យ chain certificate TLS របស់ host (ឬលទ្ធផល `openssl s_client` ដែលបានបិទភ្ជាប់)៖ subject និង SAN អ្នកចេញ កាលបរិច្ឆេទមានសុពលភាព ទំហំនិង algorithm របស់ key signature algorithm ថាតើ chain ពេញលេញ ឬ self-signed ថាតើឈ្មោះ host ត្រូវគ្នា និង protocol ដែលបានចរចា។ លទ្ធផលប្រើ ID ដូចជា CERT_EXPIRED, CERT_WEAK_KEY, CERT_NO_SAN។",
    ],
    purpose: [
      "Most HTTPS outages are certificate problems: expired, wrong name, missing intermediate. This tool shows them with the fix before users see a browser warning.",
      "ការដាច់ HTTPS ភាគច្រើនគឺបញ្ហា certificate៖ ផុតកំណត់ ឈ្មោះខុស intermediate បាត់។ ឧបករណ៍នេះបង្ហាញវាជាមួយវិធីជួសជុលមុនអ្នកប្រើឃើញការព្រមាន browser។",
    ],
    whenToUse: [
      "After installing or renewing a certificate, when a client reports a trust error, or when auditing a domain you do not control (public mode). For a countdown and alerts use the Expiry Checker.",
      "បន្ទាប់ពីដំឡើង ឬបន្តប័ណ្ណ certificate ពេលអតិថិជនរាយការណ៍កំហុសការទុកចិត្ត ឬពេលត្រួតពិនិត្យដែនដែលអ្នកមិនគ្រប់គ្រង (របៀប public)។ សម្រាប់ការរាប់ថយក្រោយ និងការជូនដំណឹង ប្រើ Expiry Checker។",
    ],
    steps: [
      [
        "Public mode: enter the host name (port 443 by default); the service connects and reads the chain.",
        "របៀប public៖ បញ្ចូលឈ្មោះ host (port 443 តាមលំនាំដើម); សេវាតភ្ជាប់ ហើយអាន chain។",
      ],
      [
        "Local mode (internal hosts): run `openssl s_client -connect host:443 -servername host -showcerts </dev/null` and paste the output.",
        "របៀប local (host ខាងក្នុង)៖ រត់ `openssl s_client -connect host:443 -servername host -showcerts </dev/null` ហើយបិទភ្ជាប់លទ្ធផល។",
      ],
      [
        "Review the certificate table (depth 0 = server certificate) and the findings.",
        "ពិនិត្យតារាង certificate (depth 0 = certificate ម៉ាស៊ីនមេ) និងលទ្ធផល។",
      ],
      [
        "Fix the chain (`ssl_certificate` must point to fullchain.pem), reload and check again.",
        "ជួសជុល chain (`ssl_certificate` ត្រូវចង្អុលទៅ fullchain.pem) reload ហើយពិនិត្យម្ដងទៀត។",
      ],
    ],
    options: [
      ...scanOpts(
        [
          "Host name (optionally `host:port`) to connect to in `public` mode.",
          "ឈ្មោះ host (ជាជម្រើស `host:port`) ដែលត្រូវតភ្ជាប់ក្នុងរបៀប `public`។",
        ],
        "example.com",
      ),
      [
        "input",
        [
          "Pasted `openssl s_client` output (with `-showcerts` for the full chain) for `local` mode.",
          "លទ្ធផល `openssl s_client` ដែលបិទភ្ជាប់ (ជាមួយ `-showcerts` សម្រាប់ chain ពេញលេញ) សម្រាប់របៀប `local`។",
        ],
      ],
    ],
    directives: ["ssl_certificate", "ssl_certificate_key", "ssl_trusted_certificate", "ssl_protocols"],
    basic: [
      ex(
        ["Read a certificate from the command line", "អាន certificate ពីបន្ទាត់ពាក្យបញ្ជា"],
        `openssl s_client -connect example.com:443 -servername example.com -showcerts </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName`,
        {
          lang: "bash",
          output:
            "subject=CN = example.com\nissuer=C = US, O = Let's Encrypt, CN = R11\nnotBefore=Jan  1 00:00:00 2026 GMT\nnotAfter=Apr  1 00:00:00 2026 GMT\nX509v3 Subject Alternative Name: DNS:example.com, DNS:www.example.com",
        },
      ),
    ],
    advanced: [
      ex(
        [
          "Serve the complete chain (fixes 'unable to get local issuer certificate')",
          "បម្រើ chain ពេញលេញ (ជួសជុល 'unable to get local issuer certificate')",
        ],
        `server {
    listen 443 ssl;
    server_name example.com;
    # fullchain.pem = server certificate + intermediates (in this order)
    ssl_certificate         /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key     /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_trusted_certificate /etc/letsencrypt/live/example.com/chain.pem;
    location / { root /var/www/html; }
}`,
        {
          description: [
            "Browsers can sometimes fetch a missing intermediate, but curl, Java and mobile apps cannot: a missing intermediate looks fine in Chrome and fails elsewhere.",
            "browser ខ្លះអាចទាញ intermediate ដែលបាត់ ប៉ុន្តែ curl, Java និងកម្មវិធីទូរស័ព្ទមិនអាច៖ intermediate ដែលបាត់មើលទៅល្អក្នុង Chrome ហើយបរាជ័យកន្លែងផ្សេង។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Verify a renewal on all nodes behind a load balancer (check each node by IP with `-servername`).",
        "ផ្ទៀងផ្ទាត់ការបន្តប័ណ្ណលើ node ទាំងអស់ក្រោម load balancer (ពិនិត្យ node នីមួយៗតាម IP ជាមួយ `-servername`)។",
      ],
      ["Pre-launch check of SAN coverage for `www` and apex names.", "ពិនិត្យមុនដាក់ឲ្យប្រើនូវការគ្របដណ្ដប់ SAN សម្រាប់ឈ្មោះ `www` និង apex។"],
      ["Diagnosing 'works in browser, fails in curl/Java'.", "ធ្វើរោគវិនិច្ឆ័យ 'ដំណើរការក្នុង browser បរាជ័យក្នុង curl/Java'។"],
    ],
    practices: [
      [
        "Always pass `-servername` to `openssl s_client`, otherwise SNI servers return the default certificate.",
        "តែងតែបញ្ជូន `-servername` ទៅ `openssl s_client` បើមិនដូច្នេះទេម៉ាស៊ីនមេ SNI ត្រឡប់ certificate លំនាំដើម។",
      ],
      [
        "Use RSA 2048+ or ECDSA P-256; signatures must be SHA-256 or better.",
        "ប្រើ RSA 2048+ ឬ ECDSA P-256; signature ត្រូវ SHA-256 ឬប្រសើរជាង។",
      ],
      [
        "Every name users type must be in the SAN list; the CN is ignored by modern clients.",
        "ឈ្មោះគ្រប់យ៉ាងដែលអ្នកប្រើវាយត្រូវនៅក្នុងបញ្ជី SAN; CN ត្រូវបានមិនអើពើដោយ client ទំនើប។",
      ],
    ],
    errors: [
      [
        ["CERT_NO_SAN or hostname mismatch", "CERT_NO_SAN ឬ hostname មិនត្រូវគ្នា"],
        ["The certificate lists other names, or has no SAN extension.", "certificate បញ្ជីឈ្មោះផ្សេង ឬគ្មាន extension SAN។"],
        [
          "Re-issue with all names (`certbot --expand -d example.com -d www.example.com`).",
          "ចេញម្ដងទៀតជាមួយឈ្មោះទាំងអស់ (`certbot --expand -d example.com -d www.example.com`)។",
        ],
      ],
      [
        ["verify error:num=20 unable to get local issuer certificate", "verify error:num=20 unable to get local issuer certificate"],
        ["The server sends only the leaf certificate, or the client lacks the CA.", "ម៉ាស៊ីនមេផ្ញើតែ certificate leaf ឬអតិថិជនខ្វះ CA។"],
        ["Use fullchain in `ssl_certificate`.", "ប្រើ fullchain ក្នុង `ssl_certificate`។"],
      ],
      [
        ["CERT_SELF_SIGNED", "CERT_SELF_SIGNED"],
        [
          "The server presents a self-signed or default certificate (often the nginx default server on the IP).",
          "ម៉ាស៊ីនមេបង្ហាញ certificate self-signed ឬលំនាំដើម (ជារឿយៗ default server របស់ nginx លើ IP)។",
        ],
        ["Check `server_name`, SNI and which server is `default_server`.", "ពិនិត្យ `server_name`, SNI និងថា server ណាជា `default_server`។"],
      ],
      [
        ["Public check cannot connect", "ការពិនិត្យ public មិនអាចតភ្ជាប់"],
        ["Port closed, firewall, or the target is a private address (blocked).", "port បិទ firewall ឬគោលដៅជាអាសយដ្ឋានឯកជន (ត្រូវបានរារាំង)។"],
        ["Check from your side with `openssl s_client` and use local mode.", "ពិនិត្យពីខាងអ្នកដោយ `openssl s_client` ហើយប្រើរបៀប local។"],
      ],
    ],
    security: [
      [
        "Only the public certificate is read; never paste a private key into any tool.",
        "តែ certificate សាធារណៈត្រូវបានអាន; កុំបិទភ្ជាប់ private key ក្នុងឧបករណ៍ណាមួយ។",
      ],
      [
        "Public checks are real connections from our service: only check hosts you may test. Internal and private addresses are refused.",
        "ការពិនិត្យ public គឺជាការតភ្ជាប់ពិតពីសេវារបស់យើង៖ ពិនិត្យតែ host ដែលអ្នកអាចសាកល្បង។ អាសយដ្ឋានខាងក្នុងនិងឯកជនត្រូវបានបដិសេធ។",
      ],
    ],
    compat: [
      [
        "OpenSSL",
        [
          "`openssl s_client -ext` and `-brief` need OpenSSL 1.1.1+ / 3.x; older versions print the certificate without `-ext`.",
          "`openssl s_client -ext` និង `-brief` ត្រូវការ OpenSSL 1.1.1+ / 3.x; កំណែចាស់បោះពុម្ព certificate ដោយគ្មាន `-ext`។",
        ],
      ],
    ],
    verify: [
      [
        ["Chain as sent by the server", "chain ដែលម៉ាស៊ីនមេផ្ញើ"],
        "openssl s_client -connect example.com:443 -servername example.com -showcerts </dev/null",
      ],
      [
        ["Do the key and certificate match?", "តើ key និង certificate ត្រូវគ្នាទេ?"],
        "diff <(openssl x509 -noout -modulus -in cert.pem) <(openssl rsa -noout -modulus -in privkey.pem) && echo match",
      ],
      [
        ["Name check like a client", "ពិនិត្យឈ្មោះដូចអតិថិជន"],
        "curl -svI https://example.com/ 2>&1 | grep -iE 'subject|issuer|expire|SSL certificate verify'",
      ],
    ],
    related: [
      "nginx-ssl-certificate-expiry-checker",
      "nginx-ssl-tls-config-generator",
      "nginx-mutual-tls-config-generator",
      "nginx-hsts-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 6
  buildDoc({
    slug: "nginx-ssl-certificate-expiry-checker",
    overview: [
      "Reads the certificate of a host (or pasted `openssl s_client` output) and reports exactly when it expires, with a warning threshold in days (`warnDays`): findings CERT_EXPIRED, CERT_EXPIRES_7, CERT_EXPIRES_14, CERT_EXPIRES_30 or CERT_EXPIRY_OK, per certificate of the chain.",
      "អាន certificate របស់ host (ឬលទ្ធផល `openssl s_client` ដែលបានបិទភ្ជាប់) ហើយរាយការណ៍ថាពេលណាវាផុតកំណត់ជាមួយកម្រិតព្រមានគិតជាថ្ងៃ (`warnDays`)៖ CERT_EXPIRED, CERT_EXPIRES_7, CERT_EXPIRES_14, CERT_EXPIRES_30 ឬ CERT_EXPIRY_OK សម្រាប់ certificate នីមួយៗនៃ chain។",
    ],
    purpose: [
      "An expired certificate takes a site down instantly. A daily check with a 30-day warning leaves time to fix failed automatic renewals.",
      "certificate ផុតកំណត់ធ្វើឲ្យគេហទំព័រដាច់ភ្លាមៗ។ ការពិនិត្យប្រចាំថ្ងៃជាមួយការព្រមាន 30 ថ្ងៃទុកពេលជួសជុលការបន្តប័ណ្ណស្វ័យប្រវត្តិដែលបរាជ័យ។",
    ],
    whenToUse: [
      "Before holidays or freezes, for domains you manage manually, and for third-party endpoints your app calls. Certbot renews at 30 days before expiry; a certificate under that threshold means renewal is failing.",
      "មុនថ្ងៃឈប់សម្រាក ឬ freeze សម្រាប់ដែនដែលអ្នកគ្រប់គ្រងដោយដៃ និង endpoint ភាគីទីបីដែលកម្មវិធីរបស់អ្នកហៅ។ Certbot បន្តប័ណ្ណនៅ 30 ថ្ងៃមុនផុតកំណត់; certificate ក្រោមកម្រិតនោះមានន័យថាការបន្តប័ណ្ណកំពុងបរាជ័យ។",
    ],
    steps: [
      [
        "Enter the host (public) or paste `openssl s_client` output (local).",
        "បញ្ចូល host (public) ឬបិទភ្ជាប់លទ្ធផល `openssl s_client` (local)។",
      ],
      ["Set `warnDays` (default 30) to the lead time your team needs.", "កំណត់ `warnDays` (លំនាំដើម 30) ទៅពេលរៀបចំដែលក្រុមរបស់អ្នកត្រូវការ។"],
      ["Read the days left per certificate; the leaf usually expires first.", "អានចំនួនថ្ងៃដែលនៅសល់ក្នុងមួយ certificate; leaf ជាធម្មតាផុតកំណត់មុន។"],
      ["If it is soon, run the renewal and reload nginx; check again.", "បើជិតដល់ រត់ការបន្តប័ណ្ណ ហើយ reload nginx; ពិនិត្យម្ដងទៀត។"],
    ],
    options: [
      ...scanOpts(
        ["Host name (optionally `host:port`) in `public` mode.", "ឈ្មោះ host (ជាជម្រើស `host:port`) ក្នុងរបៀប `public`។"],
        "example.com",
      ),
      ["input", ["Pasted `openssl s_client` output for `local` mode.", "លទ្ធផល `openssl s_client` ដែលបិទភ្ជាប់សម្រាប់របៀប `local`។"]],
      [
        "warnDays",
        [
          "Warn when fewer days remain. 7 and 14 days are always flagged as stronger warnings.",
          "ព្រមានពេលនៅសល់តិចជាងចំនួនថ្ងៃនេះ។ 7 និង 14 ថ្ងៃតែងតែត្រូវបានសម្គាល់ជាការព្រមានខ្លាំងជាង។",
        ],
        "30",
      ],
    ],
    directives: ["ssl_certificate", "ssl_certificate_key"],
    basic: [
      ex(
        ["Days left from the command line", "ចំនួនថ្ងៃដែលនៅសល់ពីបន្ទាត់ពាក្យបញ្ជា"],
        `echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -enddate
# notAfter=Apr  1 00:00:00 2026 GMT`,
        { lang: "bash", output: "notAfter=Apr  1 00:00:00 2026 GMT" },
      ),
    ],
    advanced: [
      ex(
        ["Cron check that fails below 21 days", "ការពិនិត្យ cron ដែលបរាជ័យក្រោម 21 ថ្ងៃ"],
        `#!/bin/sh
host=example.com
end=$(echo | openssl s_client -connect $host:443 -servername $host 2>/dev/null | openssl x509 -noout -enddate | cut -d= -f2)
left=$(( ( $(date -d "$end" +%s) - $(date +%s) ) / 86400 ))
echo "$host: $left days left"
[ "$left" -ge 21 ] || { echo "RENEW NOW" >&2; exit 1; }`,
        {
          lang: "bash",
          description: [
            "Use `date -j -f` on macOS. For a single check without a server use `openssl x509 -checkend 1814400 -noout` on the file (exit 1 if it expires within 21 days).",
            "ប្រើ `date -j -f` លើ macOS។ សម្រាប់ការពិនិត្យតែមួយដោយគ្មានម៉ាស៊ីនមេ ប្រើ `openssl x509 -checkend 1814400 -noout` លើឯកសារ (exit 1 បើផុតកំណត់ក្នុង 21 ថ្ងៃ)។",
          ],
        },
      ),
    ],
    useCases: [
      ["Weekly review of all customer domains.", "ពិនិត្យប្រចាំសប្ដាហ៍សម្រាប់ដែនអតិថិជនទាំងអស់។"],
      [
        "Diagnosing renewals that run but are never loaded because nginx was not reloaded.",
        "ធ្វើរោគវិនិច្ឆ័យការបន្តប័ណ្ណដែលរត់ ប៉ុន្តែមិនដែលត្រូវបានផ្ទុកព្រោះ nginx មិនត្រូវបាន reload។",
      ],
    ],
    practices: [
      [
        "Monitor the certificate nginx actually serves, not the file on disk: a renewed file does not help until reload.",
        "ត្រួតពិនិត្យ certificate ដែល nginx បម្រើពិតប្រាកដ មិនមែនឯកសារលើថាសទេ៖ ឯកសារដែលបានបន្តប័ណ្ណមិនជួយទេរហូតដល់ reload។",
      ],
      [
        "Add a deploy hook: `certbot renew --deploy-hook 'systemctl reload nginx'`.",
        "បន្ថែម deploy hook៖ `certbot renew --deploy-hook 'systemctl reload nginx'`។",
      ],
      ["Check each node individually behind a load balancer.", "ពិនិត្យ node នីមួយៗដោយឡែកក្រោម load balancer។"],
    ],
    errors: [
      [
        ["Renewal succeeded but the site still shows the old date", "ការបន្តប័ណ្ណជោគជ័យ ប៉ុន្តែគេហទំព័រនៅតែបង្ហាញកាលបរិច្ឆេទចាស់"],
        ["nginx keeps the old certificate in memory until it is reloaded.", "nginx រក្សា certificate ចាស់ក្នុងអង្គចងចាំរហូតដល់ត្រូវបាន reload។"],
        ["`sudo nginx -t && sudo systemctl reload nginx`.", "`sudo nginx -t && sudo systemctl reload nginx`។"],
      ],
      [
        ["certbot renew fails (challenge)", "certbot renew បរាជ័យ (challenge)"],
        [
          "Port 80 redirects `/.well-known/acme-challenge/` or the webroot path is wrong.",
          "port 80 redirect `/.well-known/acme-challenge/` ឬផ្លូវ webroot ខុស។",
        ],
        [
          "Keep the ACME location on HTTP (see the HTTP to HTTPS Redirect Generator) and run `certbot renew --dry-run`.",
          "រក្សា location ACME លើ HTTP (មើល HTTP to HTTPS Redirect Generator) ហើយរត់ `certbot renew --dry-run`។",
        ],
      ],
      [
        ["Dates look wrong by a few hours", "កាលបរិច្ឆេទមើលទៅខុសប៉ុន្មានម៉ោង"],
        ["Certificates use UTC.", "certificate ប្រើ UTC។"],
        ["Compare in UTC.", "ប្រៀបធៀបក្នុង UTC។"],
      ],
    ],
    security: [
      [
        "Expired certificates train users to click through warnings, which is a security problem of its own.",
        "certificate ផុតកំណត់បង្ហាត់អ្នកប្រើឲ្យចុចរំលងការព្រមាន ដែលជាបញ្ហាសុវត្ថិភាពមួយទៀត។",
      ],
      [
        "Public checks connect from our service to your host; they never send credentials.",
        "ការពិនិត្យ public តភ្ជាប់ពីសេវារបស់យើងទៅ host របស់អ្នក; មិនដែលផ្ញើ credential ទេ។",
      ],
    ],
    verify: [
      [
        ["Exit status test (30 days)", "ការសាកល្បង exit status (30 ថ្ងៃ)"],
        "openssl x509 -checkend 2592000 -noout -in /etc/letsencrypt/live/example.com/fullchain.pem && echo 'ok for 30 days'",
      ],
      [["Dry-run the renewal", "សាកល្បងការបន្តប័ណ្ណ"], "sudo certbot renew --dry-run"],
      [["List all managed certificates", "បញ្ជី certificate ទាំងអស់ដែលគ្រប់គ្រង"], "sudo certbot certificates"],
    ],
    related: ["nginx-ssl-certificate-checker", "nginx-ssl-tls-config-generator", "nginx-http-to-https-redirect-generator"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 7
  buildDoc({
    slug: "nginx-cors-config-generator",
    overview: [
      "Generates the CORS configuration for an API location: a `map` that turns an allow-list of origins (exact or wildcard like `https://*.example.org`) into a safe `Access-Control-Allow-Origin`, the `OPTIONS` preflight answer (`204` with methods, headers and max age), credentials, exposed headers and `Vary: Origin`.",
      "បង្កើតការកំណត់ CORS សម្រាប់ location API៖ `map` ដែលបំប្លែង allow-list នៃ origin (ពិតប្រាកដ ឬ wildcard ដូច `https://*.example.org`) ទៅជា `Access-Control-Allow-Origin` សុវត្ថិភាព ចម្លើយ preflight `OPTIONS` (`204` ជាមួយ method, header និង max age) credential header ដែលបង្ហាញ និង `Vary: Origin`។",
    ],
    purpose: [
      "CORS is enforced by browsers, but it is nginx that has to send the right headers on success AND error responses, answer preflight requests and never reflect an unvalidated `Origin`. The generator does the allow-list matching safely.",
      "CORS ត្រូវបានបង្ខំដោយ browser ប៉ុន្តែ nginx ត្រូវផ្ញើ header ត្រឹមត្រូវលើការឆ្លើយតបជោគជ័យ និងកំហុស ឆ្លើយសំណើ preflight និងមិនដែល reflect `Origin` ដែលមិនបានផ្ទៀងផ្ទាត់។ ឧបករណ៍ធ្វើការផ្គូផ្គង allow-list ដោយសុវត្ថិភាព។",
    ],
    whenToUse: [
      "When a browser app on one origin calls an API on another and you see `No 'Access-Control-Allow-Origin' header` in the console. To verify a deployed API use the CORS Header Tester; for a complete gateway see the API Gateway Generator.",
      "ពេលកម្មវិធី browser លើ origin មួយហៅ API លើមួយទៀត ហើយអ្នកឃើញ `No 'Access-Control-Allow-Origin' header` ក្នុង console។ ដើម្បីផ្ទៀងផ្ទាត់ API ដែលបាន deploy ប្រើ CORS Header Tester; សម្រាប់ gateway ពេញលេញមើល API Gateway Generator។",
    ],
    steps: [
      [
        "List the allowed origins, one per line (scheme + host + optional port, no path).",
        "បញ្ជី origin ដែលអនុញ្ញាត មួយក្នុងមួយបន្ទាត់ (scheme + host + port ជាជម្រើស គ្មានផ្លូវ)។",
      ],
      [
        "Set the methods, request headers, exposed headers and max-age for preflight caching.",
        "កំណត់ method, request header, header ដែលបង្ហាញ និង max-age សម្រាប់ cache preflight។",
      ],
      [
        "Turn on `credentials` only if cookies or Authorization are needed (then wildcard origin `*` is refused).",
        "បើក `credentials` តែពេលត្រូវការ cookie ឬ Authorization (បន្ទាប់មក wildcard origin `*` ត្រូវបានបដិសេធ)។",
      ],
      [
        "Place the generated map in `http` and the location in your server; reload and test with `curl -H 'Origin: ...'`.",
        "ដាក់ map ដែលបានបង្កើតក្នុង `http` និង location ក្នុង server របស់អ្នក; reload ហើយសាកល្បងដោយ `curl -H 'Origin: ...'`។",
      ],
    ],
    options: [
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "api.example.com"],
      [
        "origins",
        [
          "Allowed origins, one per line; `*` alone allows any origin; a `*` inside a host becomes a regex (`https://*.example.org` matches any subdomain).",
          "origin ដែលអនុញ្ញាត មួយក្នុងមួយបន្ទាត់; `*` តែម្នាក់ឯងអនុញ្ញាត origin ណាក៏បាន; `*` ក្នុង host ក្លាយជា regex (`https://*.example.org` ត្រូវ subdomain ណាក៏បាន)។",
        ],
        "https://app.example.com / https://*.example.org",
      ],
      [
        "methods",
        ["`Access-Control-Allow-Methods` in the preflight answer.", "`Access-Control-Allow-Methods` ក្នុងចម្លើយ preflight។"],
        "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      ],
      [
        "headers",
        [
          "`Access-Control-Allow-Headers`: request headers the browser may send (`Authorization`, `Content-Type`...).",
          "`Access-Control-Allow-Headers`៖ header សំណើដែល browser អាចផ្ញើ (`Authorization`, `Content-Type`...)។",
        ],
        "Authorization, Content-Type, X-Requested-With",
      ],
      [
        "exposeHeaders",
        [
          "`Access-Control-Expose-Headers`: response headers JavaScript may read beyond the safe list.",
          "`Access-Control-Expose-Headers`៖ header ឆ្លើយតបដែល JavaScript អាចអានក្រៅពីបញ្ជីសុវត្ថិភាព។",
        ],
        "X-Request-ID, Content-Length",
      ],
      [
        "credentials",
        [
          "`Access-Control-Allow-Credentials: true` (cookies, HTTP auth). Cannot be combined with `*`.",
          "`Access-Control-Allow-Credentials: true` (cookie, HTTP auth)។ មិនអាចរួមជាមួយ `*`។",
        ],
        "false",
      ],
      [
        "maxAge",
        [
          "`Access-Control-Max-Age` seconds the browser may cache the preflight (browsers cap it: Chrome 2 hours, Firefox 24 hours).",
          "`Access-Control-Max-Age` វិនាទីដែល browser អាច cache preflight (browser កំណត់ក្របខណ្ឌ៖ Chrome 2 ម៉ោង Firefox 24 ម៉ោង)។",
        ],
        "86400",
      ],
      ["path", ["Location that receives the CORS headers.", "location ដែលទទួល header CORS។"], "/api/"],
      ["backend", ["Backend URL; empty serves static files.", "URL backend; ទទេបម្រើឯកសារ static។"], "http://127.0.0.1:3000"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["map", "add_header", "if", "return", "proxy_pass"],
    basic: [
      ex(
        ["Two origins with credentials", "origin ពីរជាមួយ credential"],
        `map $http_origin $cors_origin {
    default "";
    "https://app.example.com" $http_origin;
    "https://admin.example.com" $http_origin;
}
server {
    listen 80;
    server_name api.example.com;
    location /api/ {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin $cors_origin always;
            add_header Vary Origin always;
            add_header Access-Control-Allow-Credentials "true" always;
            add_header Access-Control-Allow-Methods "GET, POST, PUT, PATCH, DELETE, OPTIONS" always;
            add_header Access-Control-Allow-Headers "Authorization, Content-Type, X-Requested-With" always;
            add_header Access-Control-Max-Age 86400 always;
            add_header Content-Length 0;
            return 204;
        }
        add_header Access-Control-Allow-Origin $cors_origin always;
        add_header Vary Origin always;
        add_header Access-Control-Allow-Credentials "true" always;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          output:
            "curl -si -X OPTIONS https://api.example.com/api/ -H 'Origin: https://app.example.com' -H 'Access-Control-Request-Method: POST'\nHTTP/2 204\naccess-control-allow-origin: https://app.example.com\nvary: Origin",
        },
      ),
    ],
    advanced: [
      ex(
        ["Wildcard subdomains via a regex map", "subdomain wildcard តាម regex map"],
        `map $http_origin $cors_origin {
    default "";
    "~^https://[a-z0-9-]+\\.example\\.org$" $http_origin;
    "https://app.example.com" $http_origin;
}
server {
    listen 80;
    server_name api.example.com;
    location /api/ {
        add_header Access-Control-Allow-Origin $cors_origin always;
        add_header Vary Origin always;
        add_header Access-Control-Expose-Headers "X-Request-ID, Content-Length" always;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          description: [
            "The regex is anchored with `^` and `$` and the dots are escaped; an unanchored `example.org` would also match `evil-example.org.attacker.com`.",
            "regex ត្រូវបានភ្ជាប់ដោយ `^` និង `$` ហើយចំណុចត្រូវបាន escape; `example.org` ដែលមិនភ្ជាប់ក៏ត្រូវ `evil-example.org.attacker.com` ដែរ។",
          ],
        },
      ),
    ],
    useCases: [
      ["SPA on `app.example.com` calling `api.example.com`.", "SPA លើ `app.example.com` ដែលហៅ `api.example.com`។"],
      ["Public read-only API: `*` without credentials.", "API អានតែសាធារណៈ៖ `*` ដោយគ្មាន credential។"],
      ["Multi-tenant SaaS with customer subdomains (regex origin).", "SaaS multi-tenant ដែលមាន subdomain អតិថិជន (origin regex)។"],
    ],
    practices: [
      [
        "Never reflect `$http_origin` blindly; match it against an allow-list (the map does).",
        "កុំ reflect `$http_origin` ដោយងងឹតងងុល; ផ្គូផ្គងវានឹង allow-list (map ធ្វើដូច្នេះ)។",
      ],
      [
        "Always send `Vary: Origin` when the value depends on the request, so caches do not mix origins.",
        "ផ្ញើ `Vary: Origin` ជានិច្ចពេលតម្លៃអាស្រ័យលើសំណើ ដើម្បីកុំឲ្យ cache លាយ origin។",
      ],
      [
        "Use `always` so error responses (401, 500) also carry the headers; otherwise the browser shows a CORS error instead of the real error.",
        "ប្រើ `always` ដើម្បីឲ្យការឆ្លើយតបកំហុស (401, 500) មាន header ដែរ; បើមិនដូច្នេះ browser បង្ហាញកំហុស CORS ជំនួសកំហុសពិត។",
      ],
      [
        "Let either nginx or the application add CORS headers, not both: duplicates make browsers reject the response.",
        "ឲ្យ nginx ឬកម្មវិធីបន្ថែម header CORS មិនមែនទាំងពីរ៖ ស្ទួនធ្វើឲ្យ browser បដិសេធការឆ្លើយតប។",
      ],
    ],
    errors: [
      [
        [
          "The 'Access-Control-Allow-Origin' header contains multiple values",
          "The 'Access-Control-Allow-Origin' header contains multiple values",
        ],
        ["Both nginx and the backend add the header.", "ទាំង nginx និង backend បន្ថែម header។"],
        [
          "Keep it in one place, or `proxy_hide_header Access-Control-Allow-Origin;` in nginx.",
          "រក្សាវាក្នុងកន្លែងតែមួយ ឬ `proxy_hide_header Access-Control-Allow-Origin;` ក្នុង nginx។",
        ],
      ],
      [
        ["Preflight fails with 404/405", "preflight បរាជ័យដោយ 404/405"],
        ["The backend does not handle `OPTIONS`; nginx must answer it itself.", "backend មិនគ្រប់គ្រង `OPTIONS`; nginx ត្រូវតែឆ្លើយវាខ្លួនឯង។"],
        [
          "Use the generated `if ($request_method = OPTIONS)` block with `return 204`.",
          "ប្រើប្លុក `if ($request_method = OPTIONS)` ដែលបានបង្កើតជាមួយ `return 204`។",
        ],
      ],
      [
        ["Credential mode: wildcard not allowed", "Credential mode: wildcard not allowed"],
        [
          "`Access-Control-Allow-Origin: *` with `Allow-Credentials: true`.",
          "`Access-Control-Allow-Origin: *` ជាមួយ `Allow-Credentials: true`។",
        ],
        ["List exact origins; the tool refuses this combination.", "បញ្ជី origin ពិតប្រាកដ; ឧបករណ៍បដិសេធការបញ្ចូលគ្នានេះ។"],
      ],
      [
        ["Headers missing on 4xx/5xx", "header បាត់លើ 4xx/5xx"],
        ["`add_header` without `always`.", "`add_header` ដោយគ្មាន `always`។"],
        ["Add `always`.", "បន្ថែម `always`។"],
      ],
    ],
    security: [
      [
        "CORS does not protect your API from non-browser clients; it only relaxes the browser's same-origin policy. Still authenticate every request.",
        "CORS មិនការពារ API របស់អ្នកពីអតិថិជនដែលមិនមែន browser ទេ; វាគ្រាន់តែបន្ធូរគោលការណ៍ same-origin របស់ browser។ នៅតែផ្ទៀងផ្ទាត់គ្រប់សំណើ។",
      ],
      [
        "Origin `null` (sandboxed iframes, `file://`) must not be allowed together with credentials.",
        "origin `null` (iframe sandbox `file://`) មិនត្រូវអនុញ្ញាតជាមួយ credential ទេ។",
      ],
      ["Allow only the methods and headers you need.", "អនុញ្ញាតតែ method និង header ដែលអ្នកត្រូវការ។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Simple request", "សំណើធម្មតា"],
        "curl -si https://api.example.com/api/ -H 'Origin: https://app.example.com' | grep -iE '^(HTTP|access-control|vary)'",
      ],
      [
        ["Preflight", "preflight"],
        "curl -si -X OPTIONS https://api.example.com/api/ -H 'Origin: https://app.example.com' -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: authorization'",
      ],
      [
        ["A disallowed origin must get no allow-origin header", "origin ដែលមិនអនុញ្ញាតមិនត្រូវទទួល header allow-origin"],
        "curl -si https://api.example.com/api/ -H 'Origin: https://evil.example' | grep -ic 'access-control-allow-origin'",
      ],
    ],
    related: [
      "nginx-cors-header-tester",
      "nginx-api-gateway-generator",
      "nginx-security-headers-generator",
      "nginx-reverse-proxy-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 8
  buildDoc({
    slug: "nginx-content-security-policy-generator",
    overview: [
      "Builds a Content-Security-Policy header with one field per directive (default-src, script-src, style-src, img-src, font-src, connect-src, media-src, object-src, frame-src, worker-src, manifest-src, frame-ancestors, base-uri, form-action), presets (strict, SPA, relaxed), `upgrade-insecure-requests`, `report-uri` and report-only mode. Every source token is validated and risky ones (`'unsafe-inline'`, `*`) are flagged.",
      "បង្កើត header Content-Security-Policy ជាមួយវាលមួយក្នុងមួយ directive (default-src, script-src, style-src, img-src, font-src, connect-src, media-src, object-src, frame-src, worker-src, manifest-src, frame-ancestors, base-uri, form-action) preset (strict, SPA, relaxed) `upgrade-insecure-requests` `report-uri` និងរបៀប report-only។ token ប្រភពនីមួយៗត្រូវបានផ្ទៀងផ្ទាត់ ហើយ token ដែលមានហានិភ័យ (`'unsafe-inline'`, `*`) ត្រូវបានសម្គាល់។",
    ],
    purpose: [
      "CSP is the strongest browser-side defence against XSS and data injection, but a single typo (an unquoted `self`) silently breaks it. The generator quotes keywords, validates hosts and schemes and explains weaker choices.",
      "CSP ជាការការពារខាង browser ដ៏ខ្លាំងបំផុតប្រឆាំង XSS និង data injection ប៉ុន្តែកំហុសវាយតែមួយ (`self` ដែលគ្មានសញ្ញាសម្រង់) ធ្វើឲ្យវាខូចដោយស្ងាត់។ ឧបករណ៍ដាក់សញ្ញាសម្រង់ keyword ផ្ទៀងផ្ទាត់ host និង scheme ហើយពន្យល់ជម្រើសខ្សោយជាង។",
    ],
    whenToUse: [
      "When adding CSP to a site or tightening an existing one. Always roll out in report-only mode first and validate the final header with the CSP Validator.",
      "ពេលបន្ថែម CSP ទៅគេហទំព័រ ឬធ្វើឲ្យតឹងជាងដែលមានស្រាប់។ ចាប់ផ្ដើមក្នុងរបៀប report-only ជានិច្ចមុន ហើយផ្ទៀងផ្ទាត់ header ចុងក្រោយដោយ CSP Validator។",
    ],
    steps: [
      [
        "Choose a preset or `custom` and fill the directives; start from `default-src 'self'` and open only what the page needs.",
        "ជ្រើស preset ឬ `custom` ហើយបំពេញ directive; ចាប់ផ្ដើមពី `default-src 'self'` ហើយបើកតែអ្វីដែលទំព័រត្រូវការ។",
      ],
      [
        "Turn on `reportOnly` and set a `reportUri`; deploy and watch reports or the browser console.",
        "បើក `reportOnly` ហើយកំណត់ `reportUri`; deploy ហើយមើលរបាយការណ៍ ឬ console browser។",
      ],
      [
        "Replace `'unsafe-inline'` by nonces or hashes where possible, then turn report-only off.",
        "ជំនួស `'unsafe-inline'` ដោយ nonce ឬ hash នៅកន្លែងដែលអាច បន្ទាប់មកបិទ report-only។",
      ],
      [
        "Copy the `add_header` line into the server (and into locations with their own `add_header`).",
        "ចម្លងបន្ទាត់ `add_header` ទៅ server (និងទៅ location ដែលមាន `add_header` ផ្ទាល់ខ្លួន)។",
      ],
    ],
    options: [
      [
        "preset",
        [
          "`custom` uses the fields; `strict` (same origin, `default-src 'none'`), `spa` (API calls, inline styles) or `relaxed` (inline allowed, HTTPS everywhere).",
          "`custom` ប្រើវាល; `strict` (origin ដូចគ្នា `default-src 'none'`) `spa` (ការហៅ API style ក្នុងបន្ទាត់) ឬ `relaxed` (អនុញ្ញាតក្នុងបន្ទាត់ HTTPS គ្រប់ទីកន្លែង)។",
        ],
        "custom",
        ["custom", "strict", "spa", "relaxed"],
      ],
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com"],
      [
        "defaultSrc",
        [
          "`default-src`: fallback for every fetch directive that is not set.",
          "`default-src`៖ fallback សម្រាប់ fetch directive ទាំងអស់ដែលមិនបានកំណត់។",
        ],
        "'self'",
      ],
      [
        "scriptSrc",
        [
          "`script-src`: JavaScript sources. Avoid `'unsafe-inline'`/`'unsafe-eval'`; use `'nonce-...'` or hashes.",
          "`script-src`៖ ប្រភព JavaScript។ ចៀសវាង `'unsafe-inline'`/`'unsafe-eval'`; ប្រើ `'nonce-...'` ឬ hash។",
        ],
        "'self'",
      ],
      ["styleSrc", ["`style-src`: stylesheets and inline styles.", "`style-src`៖ stylesheet និង style ក្នុងបន្ទាត់។"], "'self'"],
      [
        "imgSrc",
        ["`img-src`: images (`data:` for inline images).", "`img-src`៖ រូបភាព (`data:` សម្រាប់រូបភាពក្នុងបន្ទាត់)។"],
        "'self' data: https:",
      ],
      ["fontSrc", ["`font-src`: web fonts.", "`font-src`៖ ពុម្ពអក្សរវេប។"], "'self' data:"],
      [
        "connectSrc",
        ["`connect-src`: fetch, XHR, WebSocket and EventSource targets.", "`connect-src`៖ គោលដៅ fetch, XHR, WebSocket និង EventSource។"],
        "'self'",
      ],
      ["mediaSrc", ["`media-src`: audio and video.", "`media-src`៖ សំឡេង និងវីដេអូ។"], "'self'"],
      ["objectSrc", ["`object-src`: plugins; keep `'none'`.", "`object-src`៖ plugin; រក្សា `'none'`។"], "'none'"],
      ["frameSrc", ["`frame-src`: what this page may embed in frames.", "`frame-src`៖ អ្វីដែលទំព័រនេះអាច embed ក្នុង frame។"], ""],
      ["workerSrc", ["`worker-src`: Web Workers and Service Workers.", "`worker-src`៖ Web Worker និង Service Worker។"], ""],
      ["manifestSrc", ["`manifest-src`: web app manifest.", "`manifest-src`៖ web app manifest។"], ""],
      [
        "frameAncestors",
        [
          "`frame-ancestors`: who may embed THIS page (replaces `X-Frame-Options`); `'none'` or `'self'`.",
          "`frame-ancestors`៖ អ្នកណាអាច embed ទំព័រនេះ (ជំនួស `X-Frame-Options`); `'none'` ឬ `'self'`។",
        ],
        "'self'",
      ],
      [
        "baseUri",
        [
          "`base-uri`: restricts `<base>`; `'self'` stops base-tag injection.",
          "`base-uri`៖ ដាក់កម្រិត `<base>`; `'self'` បញ្ឈប់ base-tag injection។",
        ],
        "'self'",
      ],
      ["formAction", ["`form-action`: where forms may submit.", "`form-action`៖ កន្លែងដែលទម្រង់អាចដាក់ស្នើ។"], "'self'"],
      [
        "upgradeInsecure",
        [
          "Adds `upgrade-insecure-requests` so `http://` subresources are fetched over HTTPS.",
          "បន្ថែម `upgrade-insecure-requests` ដើម្បីឲ្យ subresource `http://` ត្រូវបានទាញលើ HTTPS។",
        ],
        "true",
      ],
      [
        "blockMixed",
        [
          "Adds the obsolete `block-all-mixed-content`; unnecessary with `upgrade-insecure-requests`.",
          "បន្ថែម `block-all-mixed-content` ដែលហួសសម័យ; មិនចាំបាច់ជាមួយ `upgrade-insecure-requests`។",
        ],
        "false",
      ],
      [
        "reportUri",
        ["`report-uri` endpoint for violation reports (empty = none).", "endpoint `report-uri` សម្រាប់របាយការណ៍ការរំលោភ (ទទេ = គ្មាន)។"],
        "",
      ],
      [
        "reportOnly",
        [
          "Uses `Content-Security-Policy-Report-Only`: reports but does not block.",
          "ប្រើ `Content-Security-Policy-Report-Only`៖ រាយការណ៍ ប៉ុន្តែមិនរារាំង។",
        ],
        "false",
      ],
      ["backend", ["Backend URL; empty serves static files.", "URL backend; ទទេបម្រើឯកសារ static។"], "http://127.0.0.1:3000"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["add_header", "proxy_pass", "location"],
    basic: [
      ex(
        ["Strict policy for a static site", "គោលនយោបាយតឹងរ៉ឹងសម្រាប់គេហទំព័រ static"],
        `server {
    listen 80;
    server_name example.com;
    add_header Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; upgrade-insecure-requests" always;
    root /var/www/html;
    location / { try_files $uri $uri/ =404; }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Report-only rollout with a report endpoint", "ការដាក់ឲ្យប្រើ report-only ជាមួយ endpoint របាយការណ៍"],
        `server {
    listen 80;
    server_name example.com;
    add_header Content-Security-Policy-Report-Only "default-src 'self' https:; script-src 'self' 'unsafe-inline' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: https:; connect-src 'self' https: wss:; frame-ancestors 'self'; object-src 'none'; report-uri /csp-report" always;
    location = /csp-report {
        access_log /var/log/nginx/csp-reports.log;
        return 204;
    }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "The `/csp-report` location accepts the browsers' POST reports and writes them to a log; analyse them, tighten the policy, then rename the header to `Content-Security-Policy`.",
            "location `/csp-report` ទទួលរបាយការណ៍ POST របស់ browser ហើយសរសេរទៅ log; វិភាគវា ធ្វើឲ្យគោលនយោបាយតឹងជាង បន្ទាប់មកប្ដូរឈ្មោះ header ទៅ `Content-Security-Policy`។",
          ],
        },
      ),
    ],
    useCases: [
      ["Stopping injected third-party scripts (skimmers, ad malware).", "បញ្ឈប់ script ភាគីទីបីដែលត្រូវបានបញ្ចូល (skimmer, malware ផ្សាយពាណិជ្ជកម្ម)។"],
      ["Compliance (PCI DSS 4.0 requires controlling payment-page scripts).", "ការអនុលោមតាម (PCI DSS 4.0 តម្រូវការគ្រប់គ្រង script ទំព័រទូទាត់)។"],
      ["Embedding rules for a widget: tight `frame-ancestors`.", "ច្បាប់ embed សម្រាប់ widget៖ `frame-ancestors` តឹងរ៉ឹង។"],
    ],
    practices: [
      [
        "Quote keywords: `'self'`, `'none'`, `'unsafe-inline'`; hosts and schemes are unquoted.",
        "ដាក់សញ្ញាសម្រង់ keyword៖ `'self'`, `'none'`, `'unsafe-inline'`; host និង scheme គ្មានសញ្ញាសម្រង់។",
      ],
      [
        "Prefer nonces/hashes to `'unsafe-inline'`; with a nonce present browsers ignore `'unsafe-inline'`.",
        "ចូលចិត្ត nonce/hash ជាង `'unsafe-inline'`; ពេលមាន nonce browser មិនអើពើ `'unsafe-inline'`។",
      ],
      [
        "Keep `object-src 'none'`, `base-uri 'self'` and `frame-ancestors` explicit: they have no `default-src` fallback.",
        "រក្សា `object-src 'none'`, `base-uri 'self'` និង `frame-ancestors` ឲ្យច្បាស់៖ វាគ្មាន fallback `default-src` ទេ។",
      ],
      [
        "Keep the header in one place and repeat it in locations that have their own `add_header`.",
        "រក្សា header ក្នុងកន្លែងតែមួយ ហើយធ្វើវាម្ដងទៀតក្នុង location ដែលមាន `add_header` ផ្ទាល់ខ្លួន។",
      ],
    ],
    errors: [
      [
        [
          "Refused to load the script because it violates the CSP directive",
          "Refused to load the script because it violates the CSP directive",
        ],
        ["The script host or inline script is not in `script-src`.", "host script ឬ script ក្នុងបន្ទាត់មិនមានក្នុង `script-src`។"],
        ["Add the host (or a nonce/hash) after confirming you trust it.", "បន្ថែម host (ឬ nonce/hash) បន្ទាប់ពីបញ្ជាក់ថាអ្នកទុកចិត្តវា។"],
      ],
      [
        ["CSP header too large / dropped", "header CSP ធំពេក / ត្រូវបានទម្លាក់"],
        ["Very long policies or proxy header limits.", "គោលនយោបាយវែងខ្លាំង ឬដែនកំណត់ header របស់ proxy។"],
        [
          "Shorten the policy, use hashes sparingly, raise `proxy_buffer_size` if a proxy chain is involved.",
          "កាត់គោលនយោបាយឲ្យខ្លី ប្រើ hash តិចៗ បង្កើន `proxy_buffer_size` បើមានខ្សែ proxy។",
        ],
      ],
      [
        ["Policy ignored", "គោលនយោបាយត្រូវបានមិនអើពើ"],
        ["A syntax error such as a misspelt directive or a missing `;`.", "កំហុស syntax ដូចជា directive វាយខុស ឬ `;` បាត់។"],
        ["Validate with the CSP Validator.", "ផ្ទៀងផ្ទាត់ដោយ CSP Validator។"],
      ],
      [
        ["Report-only blocks nothing (expected)", "report-only មិនរារាំងអ្វីទេ (រំពឹងទុក)"],
        ["That is its purpose.", "នោះជាគោលបំណងរបស់វា។"],
        ["Switch to enforcing after the reports are clean.", "ប្ដូរទៅបង្ខំបន្ទាប់ពីរបាយការណ៍ស្អាត។"],
      ],
    ],
    security: [
      [
        "`'unsafe-inline'` in `script-src` removes most XSS protection; `*` or `https:` allow any host. The tool notes these as risky.",
        "`'unsafe-inline'` ក្នុង `script-src` ដកការការពារ XSS ភាគច្រើន; `*` ឬ `https:` អនុញ្ញាត host ណាក៏បាន។ ឧបករណ៍កត់សម្គាល់ថាមានហានិភ័យ។",
      ],
      [
        "Allow-listing a CDN that hosts user content (for example a public JSONP or Angular CDN) can bypass the whole policy.",
        "ការ allow-list CDN ដែលផ្ទុកមាតិការបស់អ្នកប្រើ (ឧទាហរណ៍ JSONP សាធារណៈ ឬ CDN Angular) អាចរំលងគោលនយោបាយទាំងមូល។",
      ],
    ],
    checkConfig: true,
    verify: [
      [["Read the header", "អាន header"], "curl -sI https://example.com/ | grep -i '^content-security-policy'"],
      [["Browser console", "console browser"], "# open DevTools > Console: violations are listed as 'Refused to ...'"],
    ],
    related: [
      "nginx-content-security-policy-validator",
      "nginx-security-headers-generator",
      "nginx-security-headers-scanner",
      "nginx-hsts-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 9
  buildDoc({
    slug: "nginx-content-security-policy-validator",
    overview: [
      "Parses a Content-Security-Policy (a bare policy, a header line, an nginx `add_header`, a `<meta>` tag, or the header fetched from a public site) and reports syntax errors, unknown or deprecated directives, unquoted keywords, duplicate directives, missing protections and weakening sources, each with an ID such as CSP_SCRIPT_UNSAFE_INLINE.",
      "ញែក Content-Security-Policy (គោលនយោបាយទទេ បន្ទាត់ header `add_header` របស់ nginx tag `<meta>` ឬ header ដែលទាញពីគេហទំព័រសាធារណៈ) ហើយរាយការណ៍កំហុស syntax directive មិនស្គាល់ ឬលែងណែនាំ keyword គ្មានសញ្ញាសម្រង់ directive ស្ទួន ការការពារបាត់ និងប្រភពដែលធ្វើឲ្យខ្សោយ នីមួយៗមាន ID ដូចជា CSP_SCRIPT_UNSAFE_INLINE។",
    ],
    purpose: [
      "Browsers silently ignore invalid CSP directives; the page then looks protected but is not. The validator finds mistakes and weaknesses before attackers do.",
      "browser មិនអើពើ directive CSP ដែលមិនត្រឹមត្រូវដោយស្ងាត់; ទំព័របន្ទាប់មកមើលទៅដូចត្រូវបានការពារ ប៉ុន្តែមិនមែនទេ។ validator រកកំហុស និងចំណុចខ្សោយមុនអ្នកវាយប្រហារ។",
    ],
    whenToUse: [
      "After building a policy (CSP Generator), when a CSP header comes from a CMS/CDN/framework, or when a penetration test says 'weak CSP'.",
      "បន្ទាប់ពីបង្កើតគោលនយោបាយ (CSP Generator) ពេល header CSP មកពី CMS/CDN/framework ឬពេល penetration test និយាយ 'CSP ខ្សោយ'។",
    ],
    steps: [
      [
        "Paste the policy in any form (the tool strips `Content-Security-Policy:`, `add_header ... always;` and `<meta ...>` wrappers) or choose `public` and a URL.",
        "បិទភ្ជាប់គោលនយោបាយក្នុងទម្រង់ណាមួយ (ឧបករណ៍ដក `Content-Security-Policy:`, `add_header ... always;` និង `<meta ...>`) ឬជ្រើស `public` និង URL។",
      ],
      [
        "Read errors and warnings in order: syntax first, then missing protections, then weak sources.",
        "អានកំហុស និងការព្រមានតាមលំដាប់៖ syntax មុន បន្ទាប់មកការការពារបាត់ បន្ទាប់មកប្រភពខ្សោយ។",
      ],
      [
        "Fix the policy in the generator or your config and validate again.",
        "ជួសជុលគោលនយោបាយក្នុង generator ឬ config របស់អ្នក ហើយផ្ទៀងផ្ទាត់ម្ដងទៀត។",
      ],
    ],
    options: [
      [
        "mode",
        [
          "`local`: validate pasted text (default). `public`: fetch the policy from a site with a real request.",
          "`local`៖ ផ្ទៀងផ្ទាត់អត្ថបទដែលបានបិទភ្ជាប់ (លំនាំដើម)។ `public`៖ ទាញគោលនយោបាយពីគេហទំព័រដោយសំណើពិត។",
        ],
        "local",
        ["local", "public"],
      ],
      ["target", ["URL for `public` mode.", "URL សម្រាប់របៀប `public`។"], "https://example.com/"],
      [
        "input",
        ["The policy, header line, `add_header` line or `<meta>` tag.", "គោលនយោបាយ បន្ទាត់ header បន្ទាត់ `add_header` ឬ tag `<meta>`។"],
      ],
    ],
    directives: ["add_header"],
    basic: [
      ex(
        ["A weak policy and its findings", "គោលនយោបាយខ្សោយ និងលទ្ធផលរបស់វា"],
        `Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com *; style-src 'self' 'unsafe-inline'; img-src * data:; frame-ancestors 'self'`,
        {
          lang: "text",
          output:
            "CSP_SCRIPT_UNSAFE_INLINE (script-src allows 'unsafe-inline')\nCSP_WILDCARD (script-src contains *)\nCSP_STYLE_UNSAFE_INLINE\nCSP_OBJECT_SRC (no object-src 'none')\nCSP_BASE_URI (no base-uri)\nCSP_FORM_ACTION (no form-action)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Nonce-based policy that passes", "គោលនយោបាយផ្អែក nonce ដែលជាប់"],
        `server {
    listen 80;
    server_name example.com;
    # the application must put the same nonce value in each <script nonce="..."> (per response)
    set $csp_nonce $request_id;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'nonce-$csp_nonce'; style-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;
    location / { proxy_pass http://127.0.0.1:3000; proxy_set_header X-CSP-Nonce $csp_nonce; }
}`,
        {
          description: [
            "`$request_id` is unique per request, so it works as a nonce when the app reads `X-CSP-Nonce` and writes it into its script tags; it must never be reused or predictable.",
            "`$request_id` ប្លែកក្នុងមួយសំណើ ដូច្នេះវាដំណើរការជា nonce ពេលកម្មវិធីអាន `X-CSP-Nonce` ហើយសរសេរវាក្នុង tag script របស់វា; វាមិនត្រូវប្រើឡើងវិញ ឬទស្សន៍ទាយបានទេ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Review a CSP a CMS plugin added.", "ពិនិត្យ CSP ដែល plugin CMS បន្ថែម។"],
      ["Gate for a CSP change in code review (paste the new value).", "ច្រកសម្រាប់ការផ្លាស់ប្ដូរ CSP ក្នុង code review (បិទភ្ជាប់តម្លៃថ្មី)។"],
    ],
    practices: [
      [
        "Validate the exact header the browser receives, including CDN additions.",
        "ផ្ទៀងផ្ទាត់ header ពិតប្រាកដដែល browser ទទួល រួមទាំងអ្វីដែល CDN បន្ថែម។",
      ],
      [
        "Treat `CSP_NO_DEFAULT_SRC`, `CSP_OBJECT_SRC`, `CSP_BASE_URI` and `CSP_FRAME_ANCESTORS` as quick wins.",
        "ចាត់ទុក `CSP_NO_DEFAULT_SRC`, `CSP_OBJECT_SRC`, `CSP_BASE_URI` និង `CSP_FRAME_ANCESTORS` ជាជ័យជំនះរហ័ស។",
      ],
    ],
    errors: [
      [
        ["CSP_UNQUOTED_KEYWORD", "CSP_UNQUOTED_KEYWORD"],
        ["`self` written without quotes is treated as a host name.", "`self` ដែលសរសេរដោយគ្មានសញ្ញាសម្រង់ត្រូវបានចាត់ទុកជាឈ្មោះ host។"],
        ["Write `'self'`.", "សរសេរ `'self'`។"],
      ],
      [
        ["CSP_UNKNOWN_DIRECTIVE / CSP_DEPRECATED", "CSP_UNKNOWN_DIRECTIVE / CSP_DEPRECATED"],
        [
          "A typo, or an obsolete directive such as `block-all-mixed-content` or `report-uri` (replaced by `report-to`).",
          "ការវាយខុស ឬ directive ហួសសម័យដូច `block-all-mixed-content` ឬ `report-uri` (ជំនួសដោយ `report-to`)។",
        ],
        [
          "Fix the spelling or use the modern directive; keep `report-uri` too for older browsers.",
          "ជួសជុលអក្ខរាវិរុទ្ធ ឬប្រើ directive ទំនើប; រក្សា `report-uri` សម្រាប់ browser ចាស់ដែរ។",
        ],
      ],
      [
        ["CSP_UNSAFE_INLINE_IGNORED", "CSP_UNSAFE_INLINE_IGNORED"],
        [
          "A nonce or hash is present, so `'unsafe-inline'` is ignored by modern browsers.",
          "មាន nonce ឬ hash ដូច្នេះ `'unsafe-inline'` ត្រូវបានមិនអើពើដោយ browser ទំនើប។",
        ],
        ["Keep it only as a fallback for very old browsers, or remove it.", "រក្សាវាជា fallback សម្រាប់ browser ចាស់ខ្លាំង ឬលុបវា។"],
      ],
    ],
    security: [
      [
        "Validation happens in your browser for pasted text; `public` mode makes one real request to the site you name (private addresses are refused).",
        "ការផ្ទៀងផ្ទាត់កើតឡើងក្នុង browser របស់អ្នកសម្រាប់អត្ថបទដែលបិទភ្ជាប់; របៀប `public` ធ្វើសំណើពិតមួយទៅគេហទំព័រដែលអ្នកដាក់ឈ្មោះ (អាសយដ្ឋានឯកជនត្រូវបានបដិសេធ)។",
      ],
      [
        "A passing validation means the policy is well-formed and not obviously weak, not that your site is XSS-free.",
        "ការផ្ទៀងផ្ទាត់ជាប់មានន័យថាគោលនយោបាយត្រឹមត្រូវទម្រង់ និងមិនខ្សោយច្បាស់ មិនមែនថាគេហទំព័ររបស់អ្នកគ្មាន XSS ទេ។",
      ],
    ],
    compat: [
      [
        "CSP levels",
        [
          "CSP 2 (nonces, hashes) is supported by all current browsers; `'strict-dynamic'` and `report-to` are CSP 3 features.",
          "CSP 2 (nonce, hash) ត្រូវបានគាំទ្រដោយ browser បច្ចុប្បន្នទាំងអស់; `'strict-dynamic'` និង `report-to` ជាលក្ខណៈពិសេស CSP 3។",
        ],
      ],
    ],
    verify: [
      [["Fetch the header yourself", "ទាញ header ដោយខ្លួនឯង"], "curl -sI https://example.com/ | grep -i content-security-policy"],
      [["Test nginx syntax after fixing", "សាកល្បង syntax nginx បន្ទាប់ពីជួសជុល"], "sudo nginx -t"],
    ],
    related: ["nginx-content-security-policy-generator", "nginx-security-headers-scanner", "nginx-security-headers-generator"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 10
  buildDoc({
    slug: "nginx-hsts-generator",
    overview: [
      "Generates the Strict-Transport-Security configuration with the right `always` flag, a chosen `max-age` (5 minutes to 2 years), `includeSubDomains`, `preload`, the HTTPS server with your certificate and the HTTP to HTTPS redirect that preload requires. It refuses unsafe combinations (preload without a year, subdomains and redirect).",
      "បង្កើតការកំណត់ Strict-Transport-Security ជាមួយ flag `always` ត្រឹមត្រូវ `max-age` ដែលបានជ្រើស (5 នាទីដល់ 2 ឆ្នាំ) `includeSubDomains` `preload` server HTTPS ជាមួយ certificate របស់អ្នក និង redirect HTTP ទៅ HTTPS ដែល preload តម្រូវ។ វាបដិសេធការបញ្ចូលគ្នាមិនសុវត្ថិភាព (preload គ្មានមួយឆ្នាំ subdomain និង redirect)។",
    ],
    purpose: [
      "HSTS makes browsers use HTTPS only, which stops SSL-stripping attacks on the second visit. It is also hard to undo, so a staged rollout matters.",
      "HSTS ធ្វើឲ្យ browser ប្រើ HTTPS តែប៉ុណ្ណោះ ដែលបញ្ឈប់ការវាយប្រហារ SSL-stripping ពេលទស្សនាលើកទីពីរ។ វាក៏ពិបាកមិនធ្វើវិញ ដូច្នេះការដាក់ឲ្យប្រើជាដំណាក់កាលមានសារៈសំខាន់។",
    ],
    whenToUse: [
      "On any production HTTPS site after you verified every (sub)domain works over HTTPS. Do not add it to staging domains that may lose their certificate.",
      "លើគេហទំព័រ HTTPS production ណាមួយ បន្ទាប់ពីអ្នកបានផ្ទៀងផ្ទាត់ថា (sub)domain ទាំងអស់ដំណើរការលើ HTTPS។ កុំបន្ថែមវាទៅដែន staging ដែលអាចបាត់ certificate។",
    ],
    steps: [
      [
        "Start with `max-age` 5 minutes and no subdomains; test all pages.",
        "ចាប់ផ្ដើមជាមួយ `max-age` 5 នាទី និងគ្មាន subdomain; សាកល្បងទំព័រទាំងអស់។",
      ],
      [
        "Raise to 1 day, 1 week, 30 days, then 1-2 years while watching for mixed content and HTTP-only subdomains.",
        "បង្កើនទៅ 1 ថ្ងៃ 1 សប្ដាហ៍ 30 ថ្ងៃ បន្ទាប់មក 1-2 ឆ្នាំ ខណៈមើល mixed content និង subdomain HTTP តែប៉ុណ្ណោះ។",
      ],
      [
        "Enable `includeSubDomains` only when every subdomain has valid HTTPS.",
        "បើក `includeSubDomains` តែពេល subdomain ទាំងអស់មាន HTTPS ត្រឹមត្រូវ។",
      ],
      [
        "Add `preload` and submit to hstspreload.org only as a deliberate, long-term decision.",
        "បន្ថែម `preload` ហើយដាក់ស្នើទៅ hstspreload.org តែជាការសម្រេចចិត្តដោយចេតនារយៈពេលវែង។",
      ],
    ],
    options: [
      ["domain", ["Server names.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com www.example.com"],
      [
        "maxAge",
        [
          "Seconds browsers remember HTTPS: 300, 86400, 604800, 2592000, 31536000 (1 year), 63072000 (2 years, recommended).",
          "វិនាទីដែល browser ចងចាំ HTTPS៖ 300, 86400, 604800, 2592000, 31536000 (1 ឆ្នាំ) 63072000 (2 ឆ្នាំ ណែនាំ)។",
        ],
        "63072000",
        ["300", "86400", "604800", "2592000", "31536000", "63072000"],
      ],
      [
        "subdomains",
        ["`includeSubDomains`: the policy covers every subdomain.", "`includeSubDomains`៖ គោលនយោបាយគ្របដណ្ដប់ subdomain ទាំងអស់។"],
        "true",
      ],
      [
        "preload",
        [
          "`preload`: eligible for browsers' built-in list; requires max-age of at least one year, includeSubDomains and the HTTP redirect.",
          "`preload`៖ មានសិទ្ធិចូលបញ្ជីដែលមានស្រាប់ក្នុង browser; ត្រូវការ max-age យ៉ាងតិចមួយឆ្នាំ includeSubDomains និង redirect HTTP។",
        ],
        "false",
      ],
      [
        "certPath",
        ["Certificate for the HTTPS server.", "certificate សម្រាប់ server HTTPS។"],
        "/etc/letsencrypt/live/example.com/fullchain.pem",
      ],
      ["keyPath", ["Private key.", "private key។"], "/etc/letsencrypt/live/example.com/privkey.pem"],
      [
        "redirectHttp",
        [
          "Adds the port-80 redirect (HSTS is ignored over plain HTTP, so a redirect is needed).",
          "បន្ថែម redirect port 80 (HSTS ត្រូវបានមិនអើពើលើ HTTP ធម្មតា ដូច្នេះត្រូវការ redirect)។",
        ],
        "true",
      ],
      ["backend", ["Backend URL; empty serves static files.", "URL backend; ទទេបម្រើឯកសារ static។"], "http://127.0.0.1:3000"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["add_header", "return", "listen", "ssl_certificate"],
    basic: [
      ex(
        ["Two-year HSTS with subdomains", "HSTS ពីរឆ្នាំជាមួយ subdomain"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl;
    http2 on;
    server_name example.com www.example.com;
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        { output: "curl -sI https://example.com/ -> strict-transport-security: max-age=63072000; includeSubDomains" },
      ),
    ],
    advanced: [
      ex(
        ["Preload-ready configuration", "ការកំណត់ដែលរួចរាល់សម្រាប់ preload"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://example.com$request_uri;
}
server {
    listen 443 ssl;
    http2 on;
    server_name example.com www.example.com;
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "The preload list requires HTTPS on the apex AND `www`, a redirect from HTTP to HTTPS on the same host first, and the header on the HTTPS response of the apex. Removal from the list takes months.",
            "បញ្ជី preload តម្រូវ HTTPS លើ apex និង `www` redirect ពី HTTP ទៅ HTTPS លើ host ដូចគ្នាមុន និង header លើការឆ្លើយតប HTTPS របស់ apex។ ការដកចេញពីបញ្ជីត្រូវការរាប់ខែ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Protecting login pages against SSL stripping on public Wi-Fi.", "ការពារទំព័រ login ប្រឆាំង SSL stripping លើ Wi-Fi សាធារណៈ។"],
      ["Passing security audits that require HSTS.", "ជាប់ការត្រួតពិនិត្យសុវត្ថិភាពដែលតម្រូវ HSTS។"],
    ],
    practices: [
      ["Always use `always`, so the header is also sent on error pages.", "ប្រើ `always` ជានិច្ច ដើម្បីឲ្យ header ត្រូវបានផ្ញើលើទំព័រកំហុសដែរ។"],
      ["Send HSTS only over HTTPS; browsers ignore it over HTTP.", "ផ្ញើ HSTS តែលើ HTTPS; browser មិនអើពើវាលើ HTTP។"],
      [
        "Keep certificates renewing automatically; an expired certificate with HSTS cannot be bypassed by users.",
        "រក្សា certificate ឲ្យបន្តប័ណ្ណដោយស្វ័យប្រវត្តិ; certificate ផុតកំណត់ជាមួយ HSTS អ្នកប្រើមិនអាចរំលងបានទេ។",
      ],
    ],
    errors: [
      [
        [
          "Site unreachable after HSTS (certificate error with no 'proceed' button)",
          "គេហទំព័រមិនអាចចូល បន្ទាប់ពី HSTS (កំហុស certificate ដែលគ្មានប៊ូតុង 'proceed')",
        ],
        ["The certificate is invalid or expired and HSTS forbids click-through.", "certificate មិនត្រឹមត្រូវ ឬផុតកំណត់ ហើយ HSTS ហាមឃាត់ការចុចរំលង។"],
        [
          "Fix the certificate immediately; to undo HSTS serve `max-age=0` over valid HTTPS.",
          "ជួសជុល certificate ភ្លាមៗ; ដើម្បីមិនធ្វើ HSTS វិញ បម្រើ `max-age=0` លើ HTTPS ត្រឹមត្រូវ។",
        ],
      ],
      [
        ["Subdomain without HTTPS broke", "subdomain ដែលគ្មាន HTTPS ខូច"],
        ["`includeSubDomains` applies to all of them.", "`includeSubDomains` អនុវត្តលើទាំងអស់។"],
        [
          "Add HTTPS for the subdomain or remove `includeSubDomains` (existing browsers keep the old value until max-age ends).",
          "បន្ថែម HTTPS សម្រាប់ subdomain ឬលុប `includeSubDomains` (browser ដែលមានស្រាប់រក្សាតម្លៃចាស់រហូតដល់ max-age ចប់)។",
        ],
      ],
      [
        ["Header missing on redirects or errors", "header បាត់លើ redirect ឬកំហុស"],
        ["Missing `always`.", "ខ្វះ `always`។"],
        ["Add `always`.", "បន្ថែម `always`។"],
      ],
    ],
    security: [
      [
        "The first visit is unprotected (trust on first use); only preload closes that gap.",
        "ការទស្សនាលើកដំបូងមិនត្រូវបានការពារ (trust on first use); មានតែ preload ទេដែលបិទចន្លោះនោះ។",
      ],
      ["HSTS does not replace correct TLS configuration or a CSP.", "HSTS មិនជំនួសការកំណត់ TLS ត្រឹមត្រូវ ឬ CSP ទេ។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check the header and the redirect", "ពិនិត្យ header និង redirect"],
        "curl -sI http://example.com/ | head -n 3; curl -sI https://example.com/ | grep -i strict-transport",
      ],
      [["Preload status", "ស្ថានភាព preload"], "curl -s 'https://hstspreload.org/api/v2/status?domain=example.com'"],
    ],
    related: [
      "nginx-http-to-https-redirect-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-security-headers-generator",
      "nginx-security-headers-scanner",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 11
  buildDoc({
    slug: "nginx-rate-limit-generator",
    overview: [
      "Generates request rate limiting with `limit_req_zone` and `limit_req`: one zone per distinct rate, per-location limits (`path rate burst`), a client key (IP, server, API key, URI or custom variable), burst handling (`nodelay`, `delay`, or queue), the reject status (429), log level, dry-run mode and an allow-list of IPs that are never limited.",
      "បង្កើត request rate limiting ដោយ `limit_req_zone` និង `limit_req`៖ zone មួយក្នុងមួយ rate ខុសគ្នា ដែនកំណត់ក្នុងមួយ location (`path rate burst`) key អតិថិជន (IP, server, API key, URI ឬអថេរផ្ទាល់ខ្លួន) ការគ្រប់គ្រង burst (`nodelay`, `delay` ឬជួររង់ចាំ) status បដិសេធ (429) កម្រិត log របៀប dry-run និង allow-list IP ដែលមិនដែលត្រូវបានកំណត់។",
    ],
    purpose: [
      "Rate limits protect login forms from brute force, APIs from abuse and backends from overload. nginx uses the leaky-bucket algorithm, which is easy to misconfigure: the burst, `nodelay` and the zone key decide who is limited and how.",
      "rate limit ការពារទម្រង់ login ពី brute force API ពីការរំលោភ និង backend ពីបន្ទុកលើស។ nginx ប្រើ algorithm leaky-bucket ដែលងាយកំណត់ខុស៖ burst, `nodelay` និង key របស់ zone សម្រេចថាអ្នកណាត្រូវកំណត់ និងរបៀបណា។",
    ],
    whenToUse: [
      "On login, password reset, search and API endpoints. For limiting concurrent connections instead of request rates use the Connection Limit Generator.",
      "លើ login, កំណត់ពាក្យសម្ងាត់ឡើងវិញ, ស្វែងរក និង endpoint API។ សម្រាប់កំណត់ការតភ្ជាប់ព្រមគ្នាជំនួស rate សំណើ ប្រើ Connection Limit Generator។",
    ],
    steps: [
      ["Write one limit per line: `/login 5r/m 5` (path, rate, burst).", "សរសេរដែនកំណត់មួយក្នុងមួយបន្ទាត់៖ `/login 5r/m 5` (ផ្លូវ rate burst)។"],
      [
        "Choose the key: `ip` (default), `apikey` (header `X-Api-Key`), `server`, `uri` or `custom`.",
        "ជ្រើស key៖ `ip` (លំនាំដើម) `apikey` (header `X-Api-Key`) `server` `uri` ឬ `custom`។",
      ],
      [
        "Choose burst handling and the status (429), then switch on `dryRun` to measure before enforcing.",
        "ជ្រើសការគ្រប់គ្រង burst និង status (429) បន្ទាប់មកបើក `dryRun` ដើម្បីវាស់មុនបង្ខំ។",
      ],
      [
        "List office/monitoring IPs in `allowIps` so they are exempt; deploy and test with a loop of `curl`.",
        "បញ្ជី IP ការិយាល័យ/ការត្រួតពិនិត្យក្នុង `allowIps` ដើម្បីឲ្យពួកគេត្រូវបានលើកលែង; deploy ហើយសាកល្បងដោយ loop `curl`។",
      ],
    ],
    options: [
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "api.example.com"],
      [
        "limits",
        [
          "`location rate burst` per line. Rate is `Nr/s` or `Nr/m`. Each distinct rate creates its own zone named `rl_<N>_<s|m>`.",
          "`location rate burst` មួយក្នុងមួយបន្ទាត់។ rate គឺ `Nr/s` ឬ `Nr/m`។ rate ខុសគ្នានីមួយៗបង្កើត zone ផ្ទាល់ខ្លួនឈ្មោះ `rl_<N>_<s|m>`។",
        ],
        "/ 20r/s 40 / /login 5r/m 5 / /api/ 100r/s 200",
      ],
      [
        "keyType",
        [
          "What is counted: `ip` (`$binary_remote_addr`), `server` (`$server_name`, a global limit), `apikey` (`$http_x_api_key`), `uri` (IP + URI), `custom` (your variable).",
          "អ្វីដែលត្រូវរាប់៖ `ip` (`$binary_remote_addr`) `server` (`$server_name` ដែនកំណត់សកល) `apikey` (`$http_x_api_key`) `uri` (IP + URI) `custom` (អថេររបស់អ្នក)។",
        ],
        "ip",
        ["ip", "server", "apikey", "uri", "custom"],
      ],
      [
        "customKey",
        [
          "Variable used when `keyType` is `custom`, for example `$http_authorization`.",
          "អថេរដែលប្រើពេល `keyType` ជា `custom` ឧទាហរណ៍ `$http_authorization`។",
        ],
        "$http_authorization",
      ],
      [
        "zoneSize",
        [
          "Shared memory per zone (`10m` holds about 160,000 IPv4 states).",
          "shared memory ក្នុងមួយ zone (`10m` ផ្ទុកប្រហែល 160,000 ស្ថានភាព IPv4)។",
        ],
        "10m",
      ],
      [
        "burstMode",
        [
          "`nodelay`: burst served at once; `delay`: first half at once, rest paced (`delay=N`); `queue`: no keyword, all excess is paced at the rate.",
          "`nodelay`៖ burst បម្រើភ្លាមៗ; `delay`៖ ពាក់កណ្ដាលដំបូងភ្លាមៗ ដែលនៅសល់ត្រូវបានគ្រប់គ្រងល្បឿន (`delay=N`); `queue`៖ គ្មាន keyword ការលើសទាំងអស់ត្រូវបានគ្រប់គ្រងល្បឿនតាម rate។",
        ],
        "nodelay",
        ["nodelay", "delay", "queue"],
      ],
      ["status", ["Status for rejected requests (400-599); use 429.", "status សម្រាប់សំណើដែលត្រូវបានបដិសេធ (400-599); ប្រើ 429។"], "429"],
      [
        "logLevel",
        [
          "`limit_req_log_level` for rejections (delayed requests are logged one level lower).",
          "`limit_req_log_level` សម្រាប់ការបដិសេធ (សំណើដែលពន្យារត្រូវបាន log ទាបជាងមួយកម្រិត)។",
        ],
        "warn",
        ["info", "notice", "warn", "error"],
      ],
      [
        "dryRun",
        ["`limit_req_dry_run on;` (1.17.1+): count and log but never reject.", "`limit_req_dry_run on;` (1.17.1+)៖ រាប់និង log ប៉ុន្តែមិនបដិសេធ។"],
        "false",
      ],
      [
        "allowIps",
        [
          "IPs and networks exempt from limits: a `geo` marks them and a `map` gives them an empty key, which nginx does not count.",
          "IP និងបណ្ដាញដែលត្រូវបានលើកលែងពីដែនកំណត់៖ `geo` សម្គាល់ពួកវា ហើយ `map` ផ្ដល់ key ទទេ ដែល nginx មិនរាប់។",
        ],
        "10.0.0.0/8 / 127.0.0.1",
      ],
      ["backend", ["Backend URL; empty serves static files.", "URL backend; ទទេបម្រើឯកសារ static។"], "http://127.0.0.1:3000"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["limit_req_zone", "limit_req", "limit_req_status", "limit_req_log_level", "limit_req_dry_run", "geo", "map"],
    basic: [
      ex(
        ["Login and API limits", "ដែនកំណត់ login និង API"],
        `limit_req_zone $binary_remote_addr zone=rl_5_m:10m rate=5r/m;
limit_req_zone $binary_remote_addr zone=rl_100_s:10m rate=100r/s;

server {
    listen 80;
    server_name api.example.com;
    limit_req_status 429;
    limit_req_log_level warn;

    location /login {
        limit_req zone=rl_5_m burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
    }
    location /api/ {
        limit_req zone=rl_100_s burst=200 nodelay;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          output:
            "for i in $(seq 1 12); do curl -s -o /dev/null -w '%{http_code} ' https://api.example.com/login; done\n200 200 200 200 200 200 429 429 429 429 429 429",
        },
      ),
    ],
    advanced: [
      ex(
        ["Exempt trusted IPs and measure first with dry run", "លើកលែង IP ដែលទុកចិត្ត ហើយវាស់មុនដោយ dry run"],
        `geo $rl_exempt {
    default 0;
    10.0.0.0/8 1;
    127.0.0.1 1;
}
map $rl_exempt $rl_key {
    0 $binary_remote_addr;
    1 "";
}
limit_req_zone $rl_key zone=rl_20_s:10m rate=20r/s;

server {
    listen 80;
    server_name api.example.com;
    limit_req_status 429;
    limit_req_dry_run on;
    location / {
        limit_req zone=rl_20_s burst=40 delay=20;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          description: [
            "An empty key is never counted, so exempt clients skip the limit. In dry-run mode requests over the limit are only logged (`limit_req_log_level`); remove `limit_req_dry_run` to enforce. With `delay=20` the first 20 excess requests pass at once and the rest are paced.",
            "key ទទេមិនត្រូវបានរាប់ ដូច្នេះអតិថិជនដែលលើកលែងរំលងដែនកំណត់។ ក្នុងរបៀប dry-run សំណើលើសដែនកំណត់ត្រូវបាន log តែប៉ុណ្ណោះ (`limit_req_log_level`); លុប `limit_req_dry_run` ដើម្បីបង្ខំ។ ជាមួយ `delay=20` សំណើលើស 20 ដំបូងឆ្លងកាត់ភ្លាមៗ ហើយដែលនៅសល់ត្រូវបានគ្រប់គ្រងល្បឿន។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Brute-force protection for `/login` and `/wp-login.php` (5 requests per minute).",
        "ការការពារ brute-force សម្រាប់ `/login` និង `/wp-login.php` (5 សំណើក្នុងមួយនាទី)។",
      ],
      ["Fair use for a public API per API key.", "ការប្រើប្រាស់ដោយយុត្តិធម៌សម្រាប់ API សាធារណៈក្នុងមួយ API key។"],
      ["Protecting an expensive search endpoint.", "ការពារ endpoint ស្វែងរកដែលថ្លៃ។"],
    ],
    practices: [
      [
        "Start with `limit_req_dry_run on;` and the logs to learn real rates before enforcing.",
        "ចាប់ផ្ដើមជាមួយ `limit_req_dry_run on;` និង log ដើម្បីរៀនរេតពិតមុនបង្ខំ។",
      ],
      [
        "Return 429 and add `Retry-After` in an `error_page` if clients should back off.",
        "ត្រឡប់ 429 ហើយបន្ថែម `Retry-After` ក្នុង `error_page` បើអតិថិជនគួរថយក្រោយ។",
      ],
      [
        "Behind a CDN or proxy, restore the real client IP (`set_real_ip_from`, `real_ip_header`) or everyone shares one bucket.",
        "ក្រោម CDN ឬ proxy ស្ដារ IP អតិថិជនពិត (`set_real_ip_from`, `real_ip_header`) បើមិនដូច្នេះទេអ្នកទាំងអស់ចែករំលែក bucket តែមួយ។",
      ],
      [
        "Use `nodelay` with a burst for bursty browsers; without it excess requests are delayed, which looks like slowness.",
        "ប្រើ `nodelay` ជាមួយ burst សម្រាប់ browser ដែលផ្ទុះ; បើគ្មានវាសំណើលើសត្រូវបានពន្យារ ដែលមើលទៅដូចយឺត។",
      ],
    ],
    errors: [
      [
        ["zero size shared memory zone / unknown limit_req zone", "zero size shared memory zone / unknown limit_req zone"],
        ["`limit_req` names a zone that is not defined in `http` (or typo).", "`limit_req` ដាក់ឈ្មោះ zone ដែលមិនបានកំណត់ក្នុង `http` (ឬវាយខុស)។"],
        ["Define `limit_req_zone` first; zone names must match exactly.", "កំណត់ `limit_req_zone` មុន; ឈ្មោះ zone ត្រូវតែត្រូវគ្នាពិតប្រាកដ។"],
      ],
      [
        ["All users get 429 together", "អ្នកប្រើទាំងអស់ទទួល 429 ជាមួយគ្នា"],
        ["The key is the proxy/CDN address, not the client's.", "key គឺជាអាសយដ្ឋាន proxy/CDN មិនមែនរបស់អតិថិជនទេ។"],
        ["Configure `real_ip_header`, or key on a header the CDN sets.", "កំណត់ `real_ip_header` ឬ key លើ header ដែល CDN កំណត់។"],
      ],
      [
        ["Limit does not trigger", "ដែនកំណត់មិនដំណើរការ"],
        [
          "`limit_req` sits in a different location than the one that handles the request, or the key is empty.",
          "`limit_req` ស្ថិតក្នុង location ផ្សេងពីអ្វីដែលគ្រប់គ្រងសំណើ ឬ key ទទេ។",
        ],
        [
          "Put `limit_req` in the matching location; test with `curl` in a loop.",
          "ដាក់ `limit_req` ក្នុង location ដែលត្រូវគ្នា; សាកល្បងដោយ `curl` ក្នុង loop។",
        ],
      ],
      [
        ["Zone full: 'ngx_slab_alloc() failed: no memory'", "Zone full: 'ngx_slab_alloc() failed: no memory'"],
        ["The zone is too small for the number of keys.", "zone តូចពេកសម្រាប់ចំនួន key។"],
        ["Raise `zoneSize` (about 64 bytes per IPv4 key).", "បង្កើន `zoneSize` (ប្រហែល 64 byte ក្នុងមួយ key IPv4)។"],
      ],
    ],
    security: [
      [
        "Rate limiting slows brute force and scraping; it does not stop distributed attacks or replace account lockouts and MFA.",
        "rate limiting បន្ថយ brute force និង scraping; វាមិនបញ្ឈប់ការវាយប្រហារចែកចាយ ឬជំនួសការចាក់សោគណនី និង MFA ទេ។",
      ],
      [
        "Never exempt a wide range such as `0.0.0.0/0`; keep `allowIps` to your own networks.",
        "កុំលើកលែងជួរធំដូច `0.0.0.0/0`; រក្សា `allowIps` ទៅបណ្ដាញរបស់អ្នក។",
      ],
      [
        "A key that includes user-controlled data (`$http_x_api_key` without validation) can be varied by an attacker to dodge the limit.",
        "key ដែលមានទិន្នន័យដែលអ្នកប្រើគ្រប់គ្រង (`$http_x_api_key` ដោយគ្មានការផ្ទៀងផ្ទាត់) អាចត្រូវបានប្ដូរដោយអ្នកវាយប្រហារដើម្បីគេចដែនកំណត់។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Fire a burst of requests and count the status codes", "ផ្ញើសំណើជាបន្តបន្ទាប់ ហើយរាប់កូដ status"],
        "for i in $(seq 1 30); do curl -s -o /dev/null -w '%{http_code}\\n' https://api.example.com/login; done | sort | uniq -c",
      ],
      [["Rejections in the log", "ការបដិសេធក្នុង log"], "sudo grep 'limiting requests' /var/log/nginx/error.log | tail"],
    ],
    related: [
      "nginx-connection-limit-generator",
      "nginx-api-gateway-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-basic-authentication-generator",
      "nginx-security-hardening-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 12
  buildDoc({
    slug: "nginx-connection-limit-generator",
    overview: [
      "Generates connection limiting and slow-client protection: `limit_conn` per client IP and per server, short client timeouts, keep-alive limits, `reset_timedout_connection`, and optional download speed limiting (`limit_rate` after N bytes) - the nginx side of slowloris and connection-flood defence.",
      "បង្កើតការកំណត់ការតភ្ជាប់ និងការការពារអតិថិជនយឺត៖ `limit_conn` ក្នុងមួយ IP អតិថិជន និងក្នុងមួយ server timeout អតិថិជនខ្លី ដែនកំណត់ keep-alive `reset_timedout_connection` និងការកំណត់ល្បឿនទាញយកជាជម្រើស (`limit_rate` បន្ទាប់ពី N byte) - ផ្នែក nginx នៃការការពារ slowloris និង connection-flood។",
    ],
    purpose: [
      "Slow or numerous connections exhaust workers, file descriptors and backends long before bandwidth runs out. Small timeouts and per-IP connection caps keep a single client from holding the server hostage.",
      "ការតភ្ជាប់យឺត ឬច្រើនធ្វើឲ្យ worker, file descriptor និង backend អស់មុនបណ្ដាញអស់។ timeout តូច និងដែនកំណត់ការតភ្ជាប់ក្នុងមួយ IP រក្សាអតិថិជនតែមួយមិនឲ្យកាន់ម៉ាស៊ីនមេជាចំណាប់ខ្មាំង។",
    ],
    whenToUse: [
      "On any public server, especially without a CDN, and on download or streaming sites. Complements the Rate Limit Generator (requests per second) and the Request Size Limit Generator (body and header sizes).",
      "លើម៉ាស៊ីនមេសាធារណៈណាមួយ ជាពិសេសគ្មាន CDN និងលើគេហទំព័រទាញយក ឬ streaming។ បន្ថែមលើ Rate Limit Generator (សំណើក្នុងមួយវិនាទី) និង Request Size Limit Generator (ទំហំ body និង header)។",
    ],
    steps: [
      [
        "Set the per-IP and per-server connection caps (HTTP/2 counts each stream).",
        "កំណត់ដែនកំណត់ការតភ្ជាប់ក្នុងមួយ IP និងក្នុងមួយ server (HTTP/2 រាប់ stream នីមួយៗ)។",
      ],
      [
        "Choose client timeouts; 10-15 s is typical for header/body, longer for upload sites.",
        "ជ្រើស timeout អតិថិជន; 10-15 វិនាទីជាទូទៅសម្រាប់ header/body វែងជាងសម្រាប់គេហទំព័រ upload។",
      ],
      [
        "Optionally throttle large downloads: `rateLimit` 1m after `rateAfter` 10m.",
        "ជាជម្រើស បន្ថយល្បឿនការទាញយកធំ៖ `rateLimit` 1m ក្រោយ `rateAfter` 10m។",
      ],
      [
        "Run in `dryRun` first, then enforce; watch `limiting connections` in the error log.",
        "រត់ក្នុង `dryRun` មុន បន្ទាប់មកបង្ខំ; មើល `limiting connections` ក្នុង error log។",
      ],
    ],
    options: [
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com"],
      [
        "perIp",
        [
          "`limit_conn perip N`: simultaneous connections allowed per client address.",
          "`limit_conn perip N`៖ ការតភ្ជាប់ព្រមគ្នាដែលអនុញ្ញាតក្នុងមួយអាសយដ្ឋានអតិថិជន។",
        ],
        "20",
      ],
      [
        "perServer",
        [
          "`limit_conn perserver N`: total simultaneous connections for the virtual server; 0 disables.",
          "`limit_conn perserver N`៖ ការតភ្ជាប់ព្រមគ្នាសរុបសម្រាប់ម៉ាស៊ីនមេនិម្មិត; 0 បិទ។",
        ],
        "2000",
      ],
      ["zoneSize", ["Shared memory of each `limit_conn_zone`.", "shared memory នៃ `limit_conn_zone` នីមួយៗ។"], "10m"],
      ["status", ["`limit_conn_status`: 429 recommended.", "`limit_conn_status`៖ ណែនាំ 429។"], "429"],
      ["rateLimit", ["`limit_rate` per connection (`1m`); `0` disables.", "`limit_rate` ក្នុងមួយការតភ្ជាប់ (`1m`); `0` បិទ។"], "0"],
      [
        "rateAfter",
        ["`limit_rate_after`: bytes sent at full speed before throttling.", "`limit_rate_after`៖ byte ដែលផ្ញើក្នុងល្បឿនពេញមុនបន្ថយ។"],
        "10m",
      ],
      ["clientBodyTimeout", ["`client_body_timeout`.", "`client_body_timeout`។"], "12s"],
      ["clientHeaderTimeout", ["`client_header_timeout`.", "`client_header_timeout`។"], "12s"],
      ["sendTimeout", ["`send_timeout`.", "`send_timeout`។"], "10s"],
      ["keepaliveTimeout", ["`keepalive_timeout` for idle client connections.", "`keepalive_timeout` សម្រាប់ការតភ្ជាប់អតិថិជនទំនេរ។"], "15s"],
      ["keepaliveRequests", ["`keepalive_requests`: requests per connection.", "`keepalive_requests`៖ សំណើក្នុងមួយការតភ្ជាប់។"], "1000"],
      [
        "resetTimedOut",
        [
          "`reset_timedout_connection on;` frees sockets of timed-out clients at once.",
          "`reset_timedout_connection on;` ដោះលែង socket របស់អតិថិជនដែលផុតកំណត់ភ្លាមៗ។",
        ],
        "true",
      ],
      ["dryRun", ["`limit_conn_dry_run on;` (1.17.6+).", "`limit_conn_dry_run on;` (1.17.6+)។"], "false"],
      ["backend", ["Backend URL; empty serves static files.", "URL backend; ទទេបម្រើឯកសារ static។"], "http://127.0.0.1:3000"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: [
      "limit_conn_zone",
      "limit_conn",
      "limit_conn_status",
      "limit_conn_log_level",
      "limit_conn_dry_run",
      "client_body_timeout",
      "client_header_timeout",
      "send_timeout",
      "keepalive_timeout",
      "keepalive_requests",
      "reset_timedout_connection",
      "limit_rate",
      "limit_rate_after",
    ],
    basic: [
      ex(
        ["Per-IP and per-server connection caps with short timeouts", "ដែនកំណត់ការតភ្ជាប់ក្នុងមួយ IP និងមួយ server ជាមួយ timeout ខ្លី"],
        `limit_conn_zone $binary_remote_addr zone=perip:10m;
limit_conn_zone $server_name zone=perserver:10m;
client_body_timeout 12s;
client_header_timeout 12s;
send_timeout 10s;
keepalive_timeout 15s;
keepalive_requests 1000;
reset_timedout_connection on;

server {
    listen 80;
    server_name example.com;
    limit_conn perip 20;
    limit_conn perserver 2000;
    limit_conn_status 429;
    limit_conn_log_level warn;
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Download site: throttle after 10 MB, strict cap on /downloads/", "គេហទំព័រទាញយក៖ បន្ថយល្បឿនក្រោយ 10 MB កំណត់ដល់ /downloads/"],
        `limit_conn_zone $binary_remote_addr zone=perip:10m;

server {
    listen 80;
    server_name files.example.com;
    root /var/www/files;
    limit_conn_status 429;
    location /downloads/ {
        limit_conn perip 2;
        limit_rate_after 10m;
        limit_rate 1m;
    }
    location / { limit_conn perip 20; }
}`,
        {
          description: [
            "Each client may run two simultaneous downloads; each runs at full speed for 10 MB and then at 1 MB/s.",
            "អតិថិជននីមួយៗអាចទាញយកព្រមគ្នាពីរ; នីមួយៗរត់ក្នុងល្បឿនពេញ 10 MB ហើយបន្ទាប់មក 1 MB/s។",
          ],
        },
      ),
    ],
    useCases: [
      ["Slowloris mitigation for servers without a CDN.", "ការកាត់បន្ថយ Slowloris សម្រាប់ម៉ាស៊ីនមេគ្មាន CDN។"],
      ["Fair bandwidth on file download sites.", "កម្រិតបន្ទាត់ប្រកបដោយយុត្តិធម៌លើគេហទំព័រទាញយកឯកសារ។"],
      ["Keeping one noisy client from consuming all `worker_connections`.", "រក្សាអតិថិជនគឺរំខានតែមួយមិនឲ្យប្រើ `worker_connections` ទាំងអស់។"],
    ],
    practices: [
      [
        "Set `perIp` above the realistic number for NAT/office networks (offices share one IP) and for HTTP/2 (many streams).",
        "កំណត់ `perIp` លើសចំនួនជាក់ស្ដែងសម្រាប់បណ្ដាញ NAT/ការិយាល័យ (ការិយាល័យចែករំលែក IP មួយ) និងសម្រាប់ HTTP/2 (stream ច្រើន)។",
      ],
      [
        "Raise `client_body_timeout` on upload endpoints; 12 s is too short for mobile uploads.",
        "បង្កើន `client_body_timeout` លើ endpoint upload; 12 វិនាទីខ្លីពេកសម្រាប់ upload ទូរស័ព្ទ។",
      ],
      [
        "Make sure `worker_connections` and `worker_rlimit_nofile` are high enough for the server cap.",
        "ប្រាកដថា `worker_connections` និង `worker_rlimit_nofile` ខ្ពស់គ្រប់គ្រាន់សម្រាប់ដែនកំណត់ server។",
      ],
    ],
    errors: [
      [
        ["Legitimate users in one office get 429", "អ្នកប្រើស្របច្បាប់ក្នុងការិយាល័យមួយទទួល 429"],
        ["`perIp` is too low for a shared NAT address.", "`perIp` ទាបពេកសម្រាប់អាសយដ្ឋាន NAT រួម។"],
        ["Raise the limit or exempt known networks with a `geo`/`map` key.", "បង្កើនដែនកំណត់ ឬលើកលែងបណ្ដាញដែលស្គាល់ដោយ key `geo`/`map`។"],
      ],
      [
        ["Uploads fail with 408", "upload បរាជ័យដោយ 408"],
        [
          "`client_body_timeout` is shorter than the slowest legitimate upload gap.",
          "`client_body_timeout` ខ្លីជាងចន្លោះ upload ស្របច្បាប់យឺតបំផុត។",
        ],
        ["Raise it for the upload location.", "បង្កើនវាសម្រាប់ location upload។"],
      ],
      [
        ["limit_conn has no effect behind a CDN", "limit_conn គ្មានឥទ្ធិពលក្រោម CDN"],
        ["All connections come from the CDN's addresses.", "ការតភ្ជាប់ទាំងអស់មកពីអាសយដ្ឋានរបស់ CDN។"],
        ["Use `real_ip_header` or limit at the CDN.", "ប្រើ `real_ip_header` ឬកំណត់នៅ CDN។"],
      ],
    ],
    security: [
      [
        "Timeouts that are too long help attackers; too short break slow mobile clients. Measure before tightening.",
        "timeout ដែលវែងពេកជួយអ្នកវាយប្រហារ; ខ្លីពេកបំបែកអតិថិជនទូរស័ព្ទយឺត។ វាស់មុនពេលតឹង។",
      ],
      [
        "Connection limits do not stop volumetric DDoS; use upstream filtering for that.",
        "ដែនកំណត់ការតភ្ជាប់មិនបញ្ឈប់ DDoS volumetric ទេ; ប្រើការត្រងខាងលើសម្រាប់នោះ។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Open many connections from one host and see the rejections", "បើកការតភ្ជាប់ច្រើនពី host មួយ ហើយមើលការបដិសេធ"],
        "seq 1 40 | xargs -P40 -I{} curl -s -o /dev/null -w '%{http_code}\\n' https://example.com/slow | sort | uniq -c",
      ],
      [["Active connections (stub_status)", "ការតភ្ជាប់សកម្ម (stub_status)"], "curl -s http://127.0.0.1/nginx_status"],
      [
        ["Sockets per client", "socket ក្នុងមួយអតិថិជន"],
        "sudo ss -tn state established '( sport = :443 )' | awk '{print $4}' | cut -d: -f1 | sort | uniq -c | sort -rn | head",
      ],
    ],
    related: [
      "nginx-rate-limit-generator",
      "nginx-request-size-limit-generator",
      "nginx-security-hardening-generator",
      "nginx-websocket-proxy-generator",
    ],
  }),
];
