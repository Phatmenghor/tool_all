/* Documentation of the Deployment & Integration group (19 tools): framework site generators, Docker, Compose, Kubernetes, PostgreSQL proxy, install, management and cron. */
import type { ToolDoc } from "../types";
import { buildDoc, ex, type DocSpec, type T } from "./shared/build";
import "./shared/directives-docs-b2";

const NGINX_ORG = "https://nginx.org/en/docs/";
type Opt = NonNullable<DocSpec["options"]>[number];

/** Options of every site generator that are written once (TLS ones come from `common`). */
const SITE_COMMON: DocSpec["common"] = [
  "tls",
  "certPath",
  "keyPath",
  "tlsProfile",
  "http2",
  "http3",
  "hsts",
  "redirectHttp",
  "output",
  "nginxVersion",
  "edition",
];
const SITE_OPTS: Opt[] = [
  [
    "domain",
    [
      "Host names of the site, separated by spaces. They become `server_name` (and the certificate names for HTTPS). Wildcards (`*.example.com`) and regex names are not generated.",
      "ឈ្មោះ host របស់គេហទំព័រ ញែកដោយដកឃ្លា។ ពួកវាក្លាយជា `server_name` (និងឈ្មោះ certificate សម្រាប់ HTTPS)។ wildcard (`*.example.com`) និងឈ្មោះ regex មិនត្រូវបានបង្កើតទេ។",
    ],
    "example.com www.example.com",
  ],
  [
    "gzip",
    [
      "Adds the `gzip` block (`gzip_comp_level 5`, `gzip_min_length 256`, `gzip_vary on`, `gzip_proxied any` and a list of text types). Images and fonts such as woff2 are not compressed again.",
      "បន្ថែម block `gzip` (`gzip_comp_level 5`, `gzip_min_length 256`, `gzip_vary on`, `gzip_proxied any` និងបញ្ជីប្រភេទអក្សរ)។ រូបភាព និង font ដូច woff2 មិនត្រូវបានបង្ហាប់ម្តងទៀតទេ។",
    ],
    "true",
  ],
  [
    "securityHeaders",
    [
      "Adds `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`. They are repeated inside every `location` that sets its own `add_header`, because `add_header` is not inherited once a block defines one.",
      "បន្ថែម `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` និង `Permissions-Policy`។ ពួកវាត្រូវបានធ្វើម្តងទៀតក្នុងគ្រប់ `location` ដែលកំណត់ `add_header` ផ្ទាល់ខ្លួន ព្រោះ `add_header` មិនត្រូវបានទទួលមរតកពេល block កំណត់មួយ។",
    ],
    "true",
  ],
];
const SITE_DIRECTIVES = ["server_name", "listen", "gzip"];
const TLS_LIMITS: T = [
  "With HTTPS on, certificates are expected at the given paths (Let's Encrypt: `/etc/letsencrypt/live/<name>/`). The tool writes only the nginx side; it never creates certificates or touches the server.",
  "ពេលបើក HTTPS certificate ត្រូវបានរំពឹងនៅ path ដែលបានផ្តល់ (Let's Encrypt៖ `/etc/letsencrypt/live/<name>/`)។ ឧបករណ៍សរសេរតែផ្នែក nginx; វាមិនដែលបង្កើត certificate ឬប៉ះម៉ាស៊ីនមេទេ។",
];
const SITE_SECURITY: T[] = [
  [
    "Generated files are text: nothing is uploaded and no server is contacted. Review them before use; paths such as `root` must exist and be readable by the nginx user only for the folders that serve the site.",
    "ឯកសារដែលបង្កើតជាអក្សរ៖ គ្មានអ្វីត្រូវបាន upload ហើយគ្មានម៉ាស៊ីនមេត្រូវបានទាក់ទងទេ។ ពិនិត្យវាមុនប្រើ; path ដូច `root` ត្រូវមាន ហើយអ្នកប្រើ nginx អានបានតែលើថតដែលបម្រើគេហទំព័រ។",
  ],
  [
    "Dot files (`.git`, `.env`) are denied with `location ~ /\\.(?!well-known) { deny all; }`; keep secrets out of the web root anyway.",
    "ឯកសារ dot (`.git`, `.env`) ត្រូវបានទប់ដោយ `location ~ /\\.(?!well-known) { deny all; }`; ទុកអាថ៌កំបាំងឲ្យនៅក្រៅ web root ជានិច្ច។",
  ],
];
const SITE_VERIFY = (host = "example.com"): DocSpec["verify"] => [
  [
    ["Is the site served by the right block?", "តើគេហទំព័រត្រូវបានបម្រើដោយ block ត្រឹមត្រូវឬទេ?"],
    `curl -sSI -H 'Host: ${host}' http://127.0.0.1/ | head -n 5`,
  ],
  [
    ["Check gzip and cache headers", "ពិនិត្យ header gzip និង cache"],
    `curl -sSI -H 'Accept-Encoding: gzip' -H 'Host: ${host}' http://127.0.0.1/ | grep -iE 'content-encoding|cache-control|vary'`,
  ],
];
const SITE_LINKS: DocSpec["links"] = [
  [["How nginx processes a request", "របៀបដែល nginx ដំណើរការសំណើ"], `${NGINX_ORG}http/request_processing.html`],
  [["Serving static content", "ការបម្រើមាតិកា static"], `${NGINX_ORG}beginners_guide.html#static`],
];

const DOCKER_COMPAT: DocSpec["compat"] = [
  [
    "nginx official image",
    [
      "Uses the official `nginx` image from Docker Hub; the `1.28-alpine` tag follows the stable line. Open Source only: NGINX Plus images need a licence and a private registry.",
      "ប្រើ image `nginx` ផ្លូវការពី Docker Hub; tag `1.28-alpine` តាមបន្ទាត់ stable។ Open Source តែប៉ុណ្ណោះ៖ image NGINX Plus ត្រូវការអាជ្ញាបណ្ណ និង private registry។",
    ],
  ],
];

const specs: DocSpec[] = [
  // ------------------------------------------------------------------------------------------------ static website
  {
    slug: "nginx-static-website-config-generator",
    overview: [
      "Writes the nginx configuration of a plain static website (HTML, CSS, images): document root, index files, long-lived cache for assets, a custom `404` page, optional clean URLs and `www` redirect, gzip, security headers and optional HTTPS with HTTP redirect.",
      "សរសេរការកំណត់ nginx នៃគេហទំព័រ static ធម្មតា (HTML, CSS, រូបភាព)៖ document root ឯកសារ index cache រយៈពេលវែងសម្រាប់ asset ទំព័រ `404` ផ្ទាល់ខ្លួន clean URL និង redirect `www` ជាជម្រើស gzip security header និង HTTPS ជាមួយ redirect HTTP ជាជម្រើស។",
    ],
    purpose: [
      "A static site needs very little, but the details matter: dotfiles must be denied, assets cached for a month while HTML stays fresh, errors should show your page and not the default one. The generator produces these details consistently.",
      "គេហទំព័រ static ត្រូវការតិចតួច ប៉ុន្តែព័ត៌មានលម្អិតសំខាន់៖ ឯកសារ dot ត្រូវតែត្រូវបានទប់ asset ត្រូវ cache មួយខែ ខណៈ HTML នៅស្រស់ ហើយកំហុសគួរបង្ហាញទំព័ររបស់អ្នក មិនមែនទំព័រលំនាំដើមទេ។ ឧបករណ៍បង្កើតផ្តល់ព័ត៌មានលម្អិតទាំងនេះឲ្យស៊ីសង្វាក់គ្នា។",
    ],
    whenToUse: [
      "Use it for a portfolio, documentation or marketing site built by Hugo, Jekyll, Astro (static) or hand-written HTML, hosted on your own VPS.",
      "ប្រើសម្រាប់ portfolio ឯកសារ ឬគេហទំព័រទីផ្សារដែលបង្កើតដោយ Hugo, Jekyll, Astro (static) ឬ HTML សរសេរដោយដៃ ដែលរក្សាទុកលើ VPS របស់អ្នក។",
    ],
    steps: [
      ["Enter the domain names and the folder that holds `index.html` (`root`).", "បញ្ចូលឈ្មោះដែន និងថតដែលមាន `index.html` (`root`)។"],
      [
        "Choose cache days for assets, a custom 404, clean URLs and the `www` redirect as needed; enable HTTPS if the certificate exists.",
        "ជ្រើសចំនួនថ្ងៃ cache សម្រាប់ asset 404 ផ្ទាល់ខ្លួន clean URL និង redirect `www` តាមត្រូវការ; បើក HTTPS បើ certificate មានរួច។",
      ],
      [
        "Save the result as `/etc/nginx/conf.d/example.com.conf` (output `conf`), run `sudo nginx -t` and reload.",
        "រក្សាទុកលទ្ធផលជា `/etc/nginx/conf.d/example.com.conf` (output `conf`) ដំណើរការ `sudo nginx -t` ហើយ reload។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      [
        "root",
        [
          "Folder with the site files (`root`). The nginx user needs read access and `x` on every parent folder.",
          "ថតដែលមានឯកសារគេហទំព័រ (`root`)។ អ្នកប្រើ nginx ត្រូវការសិទ្ធិអាន និង `x` លើថតមេទាំងអស់។",
        ],
        "/var/www/example.com/html",
      ],
      ["index", ["Index files in order (`index`).", "ឯកសារ index តាមលំដាប់ (`index`)។"], "index.html index.htm"],
      [
        "cacheDays",
        [
          "`expires` for CSS, JS, images and fonts; 0 disables the long cache. Use content hashes in file names if you cache for more than a few days.",
          "`expires` សម្រាប់ CSS, JS, រូបភាព និង font; 0 បិទ cache វែង។ ប្រើ hash មាតិកាក្នុងឈ្មោះឯកសារបើអ្នក cache លើសពីពីរបីថ្ងៃ។",
        ],
        "30",
        ["0-3650"],
      ],
      [
        "custom404",
        [
          "Adds `error_page 404 /404.html;` so a missing file shows your page.",
          "បន្ថែម `error_page 404 /404.html;` ដើម្បីឲ្យឯកសារដែលបាត់បង្ហាញទំព័ររបស់អ្នក។",
        ],
        "true",
      ],
      [
        "cleanUrls",
        [
          "`try_files $uri $uri.html $uri/ =404;` so `/about` serves `/about.html`.",
          "`try_files $uri $uri.html $uri/ =404;` ដើម្បីឲ្យ `/about` បម្រើ `/about.html`។",
        ],
        "false",
      ],
      [
        "wwwRedirect",
        [
          "Redirects `www.example.com` to the bare domain with `301` (needs both names in `domain`).",
          "redirect `www.example.com` ទៅដែនគ្មាន www ដោយ `301` (ត្រូវការឈ្មោះទាំងពីរក្នុង `domain`)។",
        ],
        "false",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "root", "index", "try_files", "expires", "error_page"],
    basic: [
      ex(
        ["Default output: HTTP site with gzip, cache and security headers", "លទ្ធផលលំនាំដើម៖ គេហទំព័រ HTTP ជាមួយ gzip cache និង security header"],
        `gzip on;
gzip_comp_level 5;
gzip_min_length 256;
gzip_vary on;
gzip_proxied any;
gzip_types text/plain text/css text/xml text/javascript application/javascript application/json application/xml image/svg+xml;

server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header X-Content-Type-Options nosniff always;
    root /var/www/example.com/html;
    index index.html index.htm;

    location ~ /\\.(?!well-known) {
        deny all;
        access_log off;
        log_not_found off;
    }

    location ~* \\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        add_header X-Frame-Options SAMEORIGIN always;
        add_header X-Content-Type-Options nosniff always;
        access_log off;
    }

    location / {
        try_files $uri $uri/ =404;
    }

    error_page 404 /404.html;
}`,
        {
          description: [
            "The second pair of `add_header` lines is intentional: a `location` that defines `add_header` does not inherit the ones of the `server`.",
            "គូ `add_header` ទីពីរដោយចេតនា៖ `location` ដែលកំណត់ `add_header` មិនទទួលមរតកពី `server` ទេ។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["HTTPS with HTTP redirect, www to bare domain, clean URLs", "HTTPS ជាមួយ redirect HTTP, www ទៅដែនគ្មាន www, clean URL"],
        `server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;
    return 301 https://example.com$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name www.example.com;
    ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    return 301 https://example.com$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name example.com;
    ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    root /var/www/example.com/html;
    index index.html;

    location / {
        try_files $uri $uri.html $uri/ =404;
    }

    error_page 404 /404.html;
}`,
        {
          description: [
            "`http2 on;` is a separate directive from nginx 1.25.1; for older versions the tool writes `listen 443 ssl http2;`.",
            "`http2 on;` ជា directive ដាច់ដោយឡែកចាប់ពី nginx 1.25.1; សម្រាប់កំណែចាស់ ឧបករណ៍សរសេរ `listen 443 ssl http2;`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Host a Hugo/Jekyll site on a small VPS with HTTPS and a `www` redirect.",
        "រក្សាទុកគេហទំព័រ Hugo/Jekyll លើ VPS តូចជាមួយ HTTPS និង redirect `www`។",
      ],
      [
        "Serve a documentation site with clean URLs (`/guide` instead of `/guide.html`).",
        "បម្រើគេហទំព័រឯកសារជាមួយ clean URL (`/guide` ជំនួស `/guide.html`)។",
      ],
    ],
    practices: [
      [
        "Put a hash in asset names (`app.3f2a1.css`) and keep a long `cacheDays`; do not cache `index.html` for long.",
        "ដាក់ hash ក្នុងឈ្មោះ asset (`app.3f2a1.css`) ហើយទុក `cacheDays` វែង; កុំ cache `index.html` យូរ។",
      ],
      ["Enable HSTS only after HTTPS works on every name of the site.", "បើក HSTS តែក្រោយ HTTPS ដំណើរការលើគ្រប់ឈ្មោះរបស់គេហទំព័រ។"],
      [
        "Choose the nginx version you run so the generator uses the right HTTP/2 syntax.",
        "ជ្រើសកំណែ nginx ដែលអ្នកដំណើរការ ដើម្បីឲ្យឧបករណ៍បង្កើតប្រើ syntax HTTP/2 ត្រឹមត្រូវ។",
      ],
    ],
    errors: [
      [
        ["`403 Forbidden` for every page", "`403 Forbidden` សម្រាប់ទំព័រទាំងអស់"],
        [
          "The nginx user cannot read `root` or a parent folder, or `index.html` does not exist.",
          "អ្នកប្រើ nginx មិនអាចអាន `root` ឬថតមេ ឬ `index.html` មិនមាន។",
        ],
        [
          "`sudo namei -l /var/www/example.com/html/index.html`; `chmod 755` folders and `644` files.",
          "`sudo namei -l /var/www/example.com/html/index.html`; `chmod 755` ថត និង `644` ឯកសារ។",
        ],
      ],
      [
        ["`404` for `/about` although `about.html` exists", "`404` សម្រាប់ `/about` ទោះ `about.html` មាន"],
        ["`cleanUrls` is off, so nginx looks for a file or folder named `about`.", "`cleanUrls` បិទ ដូច្នេះ nginx រកឯកសារ ឬថតឈ្មោះ `about`។"],
        ["Enable `cleanUrls` (`try_files $uri $uri.html $uri/ =404;`).", "បើក `cleanUrls` (`try_files $uri $uri.html $uri/ =404;`)។"],
      ],
      [
        ["`cannot load certificate` in `nginx -t`", "`cannot load certificate` ក្នុង `nginx -t`"],
        ["HTTPS is on but the certificate paths do not exist yet.", "HTTPS បើក ប៉ុន្តែ path របស់ certificate មិនទាន់មាន។"],
        [
          "Run certbot first (HTTP only), then enable HTTPS here; check the paths with `sudo ls /etc/letsencrypt/live/`.",
          "ដំណើរការ certbot មុន (HTTP តែប៉ុណ្ណោះ) បន្ទាប់មកបើក HTTPS នៅទីនេះ; ពិនិត្យ path ដោយ `sudo ls /etc/letsencrypt/live/`។",
        ],
      ],
      [
        ["Security headers disappear on assets", "security header បាត់លើ asset"],
        [
          "A `location` with its own `add_header` hides the `server` ones.",
          "`location` ដែលមាន `add_header` ផ្ទាល់ខ្លួនលាក់ header របស់ `server`។",
        ],
        [
          "Use the generated output, which repeats them; or move them into one `include` file.",
          "ប្រើលទ្ធផលដែលបង្កើត ដែលធ្វើម្តងទៀតវា; ឬផ្លាស់ទីវាទៅឯកសារ `include` មួយ។",
        ],
      ],
    ],
    security: SITE_SECURITY,
    limitations: [TLS_LIMITS],
    verify: SITE_VERIFY(),
    checkConfig: true,
    links: SITE_LINKS,
    related: [
      "nginx-spa-config-generator",
      "nginx-http-to-https-redirect-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-browser-cache-generator",
      "nginx-installation-command-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ SPA
  {
    slug: "nginx-spa-config-generator",
    overview: [
      "Generates the nginx server for a single-page application built to a `dist` folder: `try_files` fallback to `index.html` for client-side routes, one-year cache for hashed assets, no-cache for `index.html`, an optional reverse proxy for `/api/` (with WebSocket) and an optional Content-Security-Policy suited to SPAs.",
      "បង្កើតម៉ាស៊ីនមេ nginx សម្រាប់ single-page application ដែល build ទៅថត `dist`៖ fallback `try_files` ទៅ `index.html` សម្រាប់ route ខាង client cache មួយឆ្នាំសម្រាប់ asset hash no-cache សម្រាប់ `index.html` reverse proxy សម្រាប់ `/api/` ជាជម្រើស (ជាមួយ WebSocket) និង Content-Security-Policy ដែលស័ក្តិសមសម្រាប់ SPA ជាជម្រើស។",
    ],
    purpose: [
      "A browser refresh on `/orders/42` must return `index.html`, otherwise nginx answers `404`. The same config must not return `index.html` for a missing `app.js`: that produces a blank page with a MIME error. The generator handles both.",
      "ការ refresh កម្មវិធីរុករកលើ `/orders/42` ត្រូវតែត្រឡប់ `index.html` បើមិនដូច្នេះ nginx ឆ្លើយ `404`។ config ដូចគ្នាមិនត្រូវត្រឡប់ `index.html` សម្រាប់ `app.js` ដែលបាត់ទេ៖ វាបង្កើតទំព័រទទេជាមួយកំហុស MIME។ ឧបករណ៍បង្កើតដោះស្រាយទាំងពីរ។",
    ],
    whenToUse: [
      "Use it for any SPA with client-side routing (React Router, Vue Router history mode, Angular router, Svelte, Solid) served by your own nginx. For a framework-specific variant use the React, Angular or Vue.js generators.",
      "ប្រើសម្រាប់ SPA ណាមួយដែលមាន routing ខាង client (React Router, Vue Router របៀប history, Angular router, Svelte, Solid) ដែលបម្រើដោយ nginx របស់អ្នក។ សម្រាប់បំរែបំរួលជាក់លាក់ framework ប្រើ React, Angular ឬ Vue.js generator។",
    ],
    steps: [
      ["Set the domain and the build folder (`root`, for example the Vite `dist`).", "កំណត់ដែន និងថត build (`root` ឧទាហរណ៍ `dist` របស់ Vite)។"],
      [
        "Enter the API backend address (empty if the SPA talks to another origin) and tick WebSocket if the API uses it.",
        "បញ្ចូលអាសយដ្ឋាន backend ឲ្យ API (ទទេបើ SPA និយាយជាមួយ origin ផ្សេង) ហើយធីក WebSocket បើ API ប្រើវា។",
      ],
      [
        "Copy, run `sudo nginx -t`, reload, then test a deep link: `curl -I https://example.com/orders/42` must give `200`.",
        "ចម្លង ដំណើរការ `sudo nginx -t` reload បន្ទាប់មកសាកល្បង deep link៖ `curl -I https://example.com/orders/42` ត្រូវតែផ្តល់ `200`។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      ["root", ["Build output folder served by nginx.", "ថត output នៃ build ដែល nginx បម្រើ។"], "/var/www/app/dist"],
      [
        "fallback",
        [
          "File returned for URLs that match no file (`try_files $uri $uri/ <fallback>`).",
          "ឯកសារដែលត្រឡប់សម្រាប់ URL ដែលមិនត្រូវនឹងឯកសារ (`try_files $uri $uri/ <fallback>`)។",
        ],
        "/index.html",
      ],
      [
        "cacheDays",
        [
          "Lifetime of hashed assets (`expires`, with `immutable`), 1 to 3650 days.",
          "អាយុកាលនៃ asset hash (`expires` ជាមួយ `immutable`) 1 ដល់ 3650 ថ្ងៃ។",
        ],
        "365",
        ["1-3650"],
      ],
      [
        "api",
        [
          "Backend URL for `location /api/ { proxy_pass ... }`; empty adds no proxy. A trailing slash changes how the path is passed on (see Errors).",
          "URL backend សម្រាប់ `location /api/ { proxy_pass ... }`; ទទេមិនបន្ថែម proxy។ slash ចុងផ្លាស់ប្តូរវិធីដែល path ត្រូវបានបញ្ជូនបន្ត (មើលកំហុស)។",
        ],
        "http://127.0.0.1:4000",
      ],
      [
        "websocket",
        [
          "Adds `Upgrade` and `Connection` headers (with a `map`) and a long `proxy_read_timeout` on `/api/`.",
          "បន្ថែម header `Upgrade` និង `Connection` (ជាមួយ `map`) និង `proxy_read_timeout` វែងលើ `/api/`។",
        ],
        "false",
      ],
      [
        "cspHint",
        [
          "Adds a Content-Security-Policy suited to SPAs (`default-src 'self'`, `connect-src 'self'`, `img-src 'self' data:`). Review it: inline scripts or third-party widgets will be blocked.",
          "បន្ថែម Content-Security-Policy ដែលស័ក្តិសមសម្រាប់ SPA (`default-src 'self'`, `connect-src 'self'`, `img-src 'self' data:`)។ ពិនិត្យវា៖ script ក្នុងបន្ទាត់ ឬ widget ខាងក្រៅនឹងត្រូវបានទប់។",
        ],
        "false",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "root", "try_files", "expires", "proxy_pass", "proxy_http_version", "map"],
    basic: [
      ex(
        ["SPA with history fallback and an /api proxy", "SPA ជាមួយ fallback history និង proxy /api"],
        `server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;

    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    root /var/www/app/dist;
    index index.html;

    location ~* \\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)$ {
        expires 365d;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}`,
        {
          output:
            "$ curl -sSI https://example.com/orders/42 | head -n 1\nHTTP/2 200\n$ curl -sSI https://example.com/assets/missing.js | head -n 1\nHTTP/2 200   <- wrong: see the advanced example",
          description: [
            "The asset block uses a regex without `try_files =404`, so a missing hashed file still falls to `/`. The advanced example fixes that.",
            "block asset ប្រើ regex ដោយគ្មាន `try_files =404` ដូច្នេះឯកសារ hash ដែលបាត់នៅតែធ្លាក់ទៅ `/`។ ឧទាហរណ៍កម្រិតខ្ពស់ជួសជុលវា។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Missing assets return 404, never index.html", "asset ដែលបាត់ត្រឡប់ 404 មិនដែល index.html"],
        `map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}

server {
    listen 80;
    server_name example.com;
    root /var/www/app/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
    }

    location ~* \\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)$ {
        try_files $uri =404;
        expires 365d;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
        add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; connect-src 'self'" always;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}`,
        {
          description: [
            "Add `always` and the same CSP to the `/` block if pages other than `index.html` must carry it; `add_header` is not inherited into a `location` that sets its own.",
            "បន្ថែម `always` និង CSP ដូចគ្នាទៅ block `/` បើទំព័រក្រៅពី `index.html` ត្រូវមានវា; `add_header` មិនត្រូវបានទទួលមរតកក្នុង `location` ដែលកំណត់ផ្ទាល់ខ្លួន។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Deploy a Vite/React/Vue build next to a Node API on the same domain (no CORS needed).",
        "deploy build Vite/React/Vue ជាប់ API Node លើដែនតែមួយ (មិនត្រូវការ CORS)។",
      ],
      ["Fix `404` on refresh of nested routes.", "ជួសជុល `404` ពេល refresh route ដែលដាក់ក្នុងគ្នា។"],
    ],
    practices: [
      [
        "Never cache `index.html`: it references the new hashed files after each deployment.",
        "កុំ cache `index.html` ដាច់ខាត៖ វាយោងឯកសារ hash ថ្មីបន្ទាប់ពី deploy នីមួយៗ។",
      ],
      [
        "Deploy by switching a `current` symlink so old and new files exist briefly together; users with an open tab still find their old hashed files.",
        "deploy ដោយប្តូរ symlink `current` ដើម្បីឲ្យឯកសារចាស់ និងថ្មីមានរួមគ្នាមួយភ្លែត; អ្នកប្រើដែលមាន tab បើកនៅរកឃើញឯកសារ hash ចាស់របស់ពួកគេ។",
      ],
      ["Check the result with the MIME Type Checker on a script URL.", "ពិនិត្យលទ្ធផលដោយ MIME Type Checker លើ URL script។"],
    ],
    errors: [
      [
        [
          "Blank page, console: \"Refused to execute script ... MIME type 'text/html'\"",
          "ទំព័រទទេ console៖ \"Refused to execute script ... MIME type 'text/html'\"",
        ],
        [
          "A missing hashed asset fell back to `index.html` (deleted after a new deployment).",
          "asset hash ដែលបាត់ធ្លាក់ទៅ `index.html` (ត្រូវបានលុបក្រោយ deploy ថ្មី)។",
        ],
        [
          "Return `404` for assets (`try_files $uri =404;`) and keep old builds for a while.",
          "ត្រឡប់ `404` សម្រាប់ asset (`try_files $uri =404;`) ហើយរក្សា build ចាស់មួយរយៈ។",
        ],
      ],
      [
        ["`404` when refreshing `/orders/42`", "`404` ពេល refresh `/orders/42`"],
        ["The `location /` block lacks the `index.html` fallback.", "block `location /` ខ្វះ fallback `index.html`។"],
        ["`try_files $uri $uri/ /index.html;`", "ប្រើ `try_files $uri $uri/ /index.html;`"],
      ],
      [
        [
          "`/api/users` reaches the backend as `//users` or `/api/users` unexpectedly",
          "`/api/users` ទៅដល់ backend ជា `//users` ឬ `/api/users` ដោយមិនរំពឹង",
        ],
        [
          "`proxy_pass` with a path (trailing `/`) replaces the matched prefix; without it the prefix is kept.",
          "`proxy_pass` ជាមួយ path (`/` ចុង) ជំនួស prefix ដែលត្រូវ; បើគ្មានវា prefix ត្រូវបានរក្សា។",
        ],
        [
          "Decide what the backend expects: `proxy_pass http://127.0.0.1:4000;` keeps `/api/users`; `proxy_pass http://127.0.0.1:4000/;` sends `/users`.",
          "សម្រេចថា backend រំពឹងអ្វី៖ `proxy_pass http://127.0.0.1:4000;` រក្សា `/api/users`; `proxy_pass http://127.0.0.1:4000/;` ផ្ញើ `/users`។",
        ],
      ],
      [
        ["`502 Bad Gateway` on `/api/`", "`502 Bad Gateway` លើ `/api/`"],
        ["The API is not running on the given address.", "API មិនដំណើរការលើអាសយដ្ឋានដែលបានផ្តល់។"],
        [
          "`ss -ltnp | grep 4000`; start the backend; see the Error Troubleshooter.",
          "`ss -ltnp | grep 4000`; ចាប់ផ្តើម backend; មើល Error Troubleshooter។",
        ],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "A CSP is the best defence against XSS in an SPA but breaks inline code: try it with `Content-Security-Policy-Report-Only` first.",
        "CSP ជាការការពារល្អបំផុតប្រឆាំង XSS ក្នុង SPA ប៉ុន្តែបំបែកកូដក្នុងបន្ទាត់៖ សាកល្បងវាជាមួយ `Content-Security-Policy-Report-Only` មុន។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [
        ["Deep link must return the app shell", "deep link ត្រូវតែត្រឡប់ app shell"],
        "curl -sS -o /dev/null -w '%{http_code} %{content_type}\\n' -H 'Host: example.com' http://127.0.0.1/orders/42",
      ],
      [
        ["Missing asset must be 404", "asset ដែលបាត់ត្រូវតែ 404"],
        "curl -sS -o /dev/null -w '%{http_code}\\n' -H 'Host: example.com' http://127.0.0.1/assets/nope.js",
      ],
    ],
    checkConfig: true,
    links: [
      [["Vite: deploying a static site", "Vite: deploying a static site"], "https://vite.dev/guide/static-deploy.html"],
      [["try_files directive", "directive try_files"], `${NGINX_ORG}http/ngx_http_core_module.html#try_files`],
      [["Module ngx_http_proxy_module", "Module ngx_http_proxy_module"], `${NGINX_ORG}http/ngx_http_proxy_module.html`],
    ],
    related: [
      "nginx-react-nginx-generator",
      "nginx-vuejs-nginx-generator",
      "nginx-angular-nginx-generator",
      "nginx-mime-type-checker",
      "nginx-content-security-policy-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ React
  {
    slug: "nginx-react-nginx-generator",
    overview: [
      "The SPA configuration tuned for React builds: Create React App/react-scripts output under `/static/`, Vite output under `/assets/`, an optional public path (`homepage` or Vite `base`), an `/api/` proxy and immutable caching of the hashed folders.",
      "ការកំណត់ SPA ដែលកែសម្រួលសម្រាប់ build React៖ output របស់ Create React App/react-scripts ក្រោម `/static/` output របស់ Vite ក្រោម `/assets/` public path ជាជម្រើស (`homepage` ឬ `base` របស់ Vite) proxy `/api/` និង cache ថេរនៃថតដែលមាន hash។",
    ],
    purpose: [
      'React apps differ from other SPAs in where the hashed files live and in the public path: an app built with `homepage: "/shop"` lives under `/shop/` and needs a matching `location` and fallback, otherwise assets return `404`.',
      'កម្មវិធី React ខុសពី SPA ផ្សេងត្រង់កន្លែងដែលឯកសារ hash ស្ថិតនៅ និង public path៖ កម្មវិធីដែល build ជាមួយ `homepage: "/shop"` ស្ថិតនៅក្រោម `/shop/` ហើយត្រូវការ `location` និង fallback ត្រូវគ្នា បើមិនដូច្នេះ asset ត្រឡប់ `404`។',
    ],
    whenToUse: [
      "Use it for React (CRA, Vite, Next.js static export) served from your nginx. For server-rendered Next.js use the Next.js generator.",
      "ប្រើសម្រាប់ React (CRA, Vite, Next.js static export) ដែលបម្រើពី nginx របស់អ្នក។ សម្រាប់ Next.js ដែល render ពីម៉ាស៊ីនមេ ប្រើ Next.js generator។",
    ],
    steps: [
      [
        "Run `npm run build` and note the output folder: `build` (CRA) or `dist` (Vite); enter it as `root`.",
        "ដំណើរការ `npm run build` ហើយកត់ចំណាំថត output៖ `build` (CRA) ឬ `dist` (Vite); បញ្ចូលវាជា `root`។",
      ],
      [
        "Set `publicPath` to `/` or to the sub-folder you built for (`/shop/`).",
        "កំណត់ `publicPath` ជា `/` ឬទៅថតរងដែលអ្នក build សម្រាប់ (`/shop/`)។",
      ],
      ["Set the API address or leave it empty; copy, test and reload.", "កំណត់អាសយដ្ឋាន API ឬទុកទទេ; ចម្លង សាកល្បង និង reload។"],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      [
        "root",
        ["Build folder: `build` for react-scripts, `dist` for Vite.", "ថត build៖ `build` សម្រាប់ react-scripts, `dist` សម្រាប់ Vite។"],
        "/var/www/react-app/build",
      ],
      ["api", ["Backend URL for `/api/`; empty adds no proxy.", "URL backend សម្រាប់ `/api/`; ទទេមិនបន្ថែម proxy។"], "http://127.0.0.1:5000"],
      [
        "publicPath",
        [
          "Public base path of the app (`/` or `/shop/`). With a sub-path the fallback becomes `/shop/index.html`.",
          "public base path នៃកម្មវិធី (`/` ឬ `/shop/`)។ ជាមួយ sub-path fallback ក្លាយជា `/shop/index.html`។",
        ],
        "/",
      ],
      [
        "immutableStatic",
        [
          "`Cache-Control: public, max-age=31536000, immutable` for `/static/` and `/assets/`, whose file names contain a content hash.",
          "`Cache-Control: public, max-age=31536000, immutable` សម្រាប់ `/static/` និង `/assets/` ដែលឈ្មោះឯកសារមាន hash មាតិកា។",
        ],
        "true",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "root", "try_files", "expires", "proxy_pass"],
    basic: [
      ex(
        ["React at the domain root", "React នៅ root របស់ដែន"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/react-app/build;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ~ ^/(?:static|assets)/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
        access_log off;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["React built for /shop/ (homepage or Vite base)", "React ដែល build សម្រាប់ /shop/ (homepage ឬ base របស់ Vite)"],
        `server {
    listen 80;
    server_name example.com;

    location /shop/ {
        alias /var/www/react-app/build/;
        try_files $uri $uri/ /shop/index.html;
    }

    location ~ ^/shop/(?:static|assets)/ {
        alias /var/www/react-app/build/;
        rewrite ^/shop/(.*)$ /$1 break;
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}`,
        {
          description: [
            "`alias` plus `try_files` is a known trouble spot; when the app lives under a prefix it is simpler to deploy the build into `/var/www/example.com/shop/` and use `root` with `location /shop/`.",
            "`alias` បូក `try_files` ជាចំណុចបញ្ហាដែលស្គាល់; ពេលកម្មវិធីស្ថិតក្រោម prefix វាសាមញ្ញជាងក្នុងការ deploy build ទៅ `/var/www/example.com/shop/` ហើយប្រើ `root` ជាមួយ `location /shop/`។",
          ],
          verify: false,
        },
      ),
    ],
    useCases: [
      ["Serve a CRA/Vite build with an API on the same domain.", "បម្រើ build CRA/Vite ជាមួយ API លើដែនតែមួយ។"],
      [
        "Mount several React apps under `/app1/` and `/app2/` (use the Multi-Application Config Generator).",
        "mount កម្មវិធី React ច្រើនក្រោម `/app1/` និង `/app2/` (ប្រើ Multi-Application Config Generator)។",
      ],
    ],
    practices: [
      [
        "Build with the right base (`homepage`/`base`) before you choose `publicPath`: it is compiled into the asset URLs.",
        "build ជាមួយ base ត្រឹមត្រូវ (`homepage`/`base`) មុនជ្រើស `publicPath`៖ វាត្រូវបាន compile ទៅក្នុង URL asset។",
      ],
      [
        "Keep `REACT_APP_*` / `VITE_*` variables free of secrets: they are visible in the browser.",
        "ទុកអថេរ `REACT_APP_*` / `VITE_*` ឲ្យគ្មានអាថ៌កំបាំង៖ ពួកវាអាចមើលឃើញក្នុងកម្មវិធីរុករក។",
      ],
    ],
    errors: [
      [
        ["Assets `404` after setting a sub-path", "asset `404` ក្រោយកំណត់ sub-path"],
        [
          "The build was made for `/` but nginx serves it under `/shop/` (or the reverse).",
          "build ត្រូវបានបង្កើតសម្រាប់ `/` ប៉ុន្តែ nginx បម្រើវាក្រោម `/shop/` (ឬផ្ទុយ)។",
        ],
        [
          "Rebuild with the matching `homepage`/`base` and set the same `publicPath`.",
          "build ឡើងវិញជាមួយ `homepage`/`base` ត្រូវគ្នា ហើយកំណត់ `publicPath` ដូចគ្នា។",
        ],
      ],
      [
        ["Old UI after a deployment", "UI ចាស់ក្រោយ deploy"],
        ["`index.html` was cached by the browser or a CDN.", "`index.html` ត្រូវបាន cache ដោយកម្មវិធីរុករក ឬ CDN។"],
        [
          "Keep `Cache-Control: no-cache` on `index.html` (the generated config does) and purge the CDN.",
          "ទុក `Cache-Control: no-cache` លើ `index.html` (config ដែលបង្កើតធ្វើដូច្នេះ) ហើយសម្អាត CDN។",
        ],
      ],
      [
        ["Blank page, MIME error", "ទំព័រទទេ កំហុស MIME"],
        ["A missing `/static/js/main.abc.js` returned the fallback.", "`/static/js/main.abc.js` ដែលបាត់ត្រឡប់ fallback។"],
        [
          "The static block uses `try_files $uri =404`; check with the MIME Type Checker.",
          "block static ប្រើ `try_files $uri =404`; ពិនិត្យដោយ MIME Type Checker។",
        ],
      ],
    ],
    security: SITE_SECURITY,
    limitations: [TLS_LIMITS],
    verify: SITE_VERIFY(),
    checkConfig: true,
    links: [
      [["Create React App: deployment (nginx)", "Create React App: deployment"], "https://create-react-app.dev/docs/deployment/"],
      [["Vite: static deploy", "Vite: static deploy"], "https://vite.dev/guide/static-deploy.html"],
      ...(SITE_LINKS ?? []),
    ],
    related: [
      "nginx-spa-config-generator",
      "nginx-nextjs-nginx-generator",
      "nginx-nodejs-nginx-generator",
      "nginx-docker-nginx-generator",
      "nginx-mime-type-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Angular
  {
    slug: "nginx-angular-nginx-generator",
    overview: [
      "The nginx server for an Angular build (`dist/<app>/browser`): router fallback, hashed bundles cached for a year, `index.html` never cached, optional per-locale folders for i18n builds (`/en/`, `/fr/`), an `/api/` proxy and pre-compressed `.gz` files with `gzip_static`.",
      "ម៉ាស៊ីនមេ nginx សម្រាប់ build Angular (`dist/<app>/browser`)៖ fallback router bundle hash ដែល cache មួយឆ្នាំ `index.html` មិនដែល cache ថតតាមភាសាសម្រាប់ build i18n (`/en/`, `/fr/`) proxy `/api/` និងឯកសារ `.gz` ដែលបង្ហាប់ជាមុនជាមួយ `gzip_static`។",
    ],
    purpose: [
      "Angular's `ng build` creates the browser output in a sub-folder and, with localisation, one folder per locale, each with its own `index.html` and base href. A single `try_files ... /index.html` is wrong for those; each locale needs its own fallback.",
      "`ng build` របស់ Angular បង្កើត output browser ក្នុងថតរង ហើយជាមួយ localisation ថតមួយក្នុងមួយភាសា ដែលមាន `index.html` និង base href ផ្ទាល់ខ្លួន។ `try_files ... /index.html` តែមួយខុសសម្រាប់ទាំងនោះ; ភាសានីមួយៗត្រូវការ fallback ផ្ទាល់ខ្លួន។",
    ],
    whenToUse: [
      "Use it after `ng build --configuration production` when you host the application yourself. For SSR (Angular Universal) proxy to the Node server with the Node.js generator.",
      "ប្រើក្រោយ `ng build --configuration production` ពេលអ្នករក្សាទុកកម្មវិធីដោយខ្លួនឯង។ សម្រាប់ SSR (Angular Universal) proxy ទៅម៉ាស៊ីនមេ Node ជាមួយ Node.js generator។",
    ],
    steps: [
      ["Build the app and find the `browser` folder; use it as `root`.", "build កម្មវិធី ហើយរកថត `browser`; ប្រើវាជា `root`។"],
      ["For an i18n build, list the locale ids in `locales` (`en fr km`).", "សម្រាប់ build i18n រាយ id ភាសាក្នុង `locales` (`en fr km`)។"],
      [
        "Optionally tick `brotliHint` (pre-compressed `.gz` files via `gzip_static`) after you create them in the build pipeline.",
        "ធីក `brotliHint` ជាជម្រើស (ឯកសារ `.gz` បង្ហាប់ជាមុនតាម `gzip_static`) ក្រោយអ្នកបង្កើតវាក្នុង build pipeline។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      [
        "root",
        [
          "Folder `dist/<app>/browser` (Angular 17+ application builder).",
          "ថត `dist/<app>/browser` (application builder របស់ Angular 17+)។",
        ],
        "/var/www/angular-app/dist/app/browser",
      ],
      [
        "locales",
        [
          "Locale ids of an i18n build, separated by spaces; each gets `location /<id>/` with its own `index.html` fallback. Empty for a single-language build.",
          "id ភាសានៃ build i18n ញែកដោយដកឃ្លា; ភាសានីមួយៗទទួល `location /<id>/` ជាមួយ fallback `index.html` ផ្ទាល់ខ្លួន។ ទទេសម្រាប់ build ភាសាតែមួយ។",
        ],
        "",
      ],
      ["api", ["Backend URL for `/api/`; empty adds no proxy.", "URL backend សម្រាប់ `/api/`; ទទេមិនបន្ថែម proxy។"], ""],
      [
        "brotliHint",
        [
          "Adds `gzip_static on;` so `main.js.gz` is served if present (create it with `gzip -k -9`). The name of the option is historical: it serves gzip files; Brotli needs a separate module.",
          "បន្ថែម `gzip_static on;` ដើម្បីបម្រើ `main.js.gz` បើមាន (បង្កើតដោយ `gzip -k -9`)។ ឈ្មោះជម្រើសជាប្រវត្តិសាស្ត្រ៖ វាបម្រើឯកសារ gzip; Brotli ត្រូវការ module ដាច់ដោយឡែក។",
        ],
        "false",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "root", "try_files", "expires"],
    basic: [
      ex(
        ["Single-language Angular build", "build Angular ភាសាតែមួយ"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/angular-app/dist/app/browser;
    index index.html;

    location ~* \\.(?:js|css|png|jpe?g|svg|ico|woff2?)$ {
        try_files $uri =404;
        expires 365d;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["i18n build with one folder per locale", "build i18n ជាមួយថតមួយក្នុងមួយភាសា"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/angular-app/dist/app/browser;

    location = / {
        return 302 /en/;
    }

    location /en/ {
        try_files $uri $uri/ /en/index.html;
    }

    location /fr/ {
        try_files $uri $uri/ /fr/index.html;
    }

    location /km/ {
        try_files $uri $uri/ /km/index.html;
    }

    location ~* \\.(?:js|css|woff2?)$ {
        gzip_static on;
        try_files $uri =404;
        expires 365d;
    }
}`,
        {
          description: [
            "Each locale was built with its own `baseHref` (`/en/`). Redirecting `/` by `Accept-Language` is possible with a `map`, but a fixed default is easier to cache.",
            "ភាសានីមួយៗត្រូវបាន build ជាមួយ `baseHref` ផ្ទាល់ខ្លួន (`/en/`)។ ការ redirect `/` តាម `Accept-Language` អាចធ្វើបានដោយ `map` ប៉ុន្តែលំនាំដើមថេរ cache ងាយជាង។",
          ],
        },
      ),
    ],
    useCases: [
      ["Host a multi-language Angular app (en/fr/km) behind one domain.", "រក្សាទុកកម្មវិធី Angular ច្រើនភាសា (en/fr/km) ក្រោយដែនតែមួយ។"],
      ["Serve pre-compressed bundles to save CPU on a small server.", "បម្រើ bundle ដែលបង្ហាប់ជាមុនដើម្បីសន្សំ CPU លើម៉ាស៊ីនមេតូច។"],
    ],
    practices: [
      [
        "Use `gzip_static` only when the `.gz` files are produced by the build, and keep them in sync.",
        "ប្រើ `gzip_static` តែពេលឯកសារ `.gz` ត្រូវបានបង្កើតដោយ build ហើយរក្សាវាឲ្យស្របគ្នា។",
      ],
      [
        "Deploy new bundles before replacing `index.html` so open tabs keep working.",
        "deploy bundle ថ្មីមុនជំនួស `index.html` ដើម្បីឲ្យ tab ដែលបើកនៅដំណើរការ។",
      ],
    ],
    errors: [
      [
        ["`404` on `/fr/page` refresh", "`404` ពេល refresh `/fr/page`"],
        ["The locale has no `location` with its own fallback.", "ភាសាគ្មាន `location` ជាមួយ fallback ផ្ទាល់ខ្លួន។"],
        ["List every locale id in `locales`.", "រាយ id ភាសាទាំងអស់ក្នុង `locales`។"],
      ],
      [
        ["`gzip_static` seems ignored", "`gzip_static` ហាក់ត្រូវបានមិនអើពើ"],
        [
          "The module is missing (`nginx -V | grep gzip_static`) or the `.gz` file is older than the original.",
          "module បាត់ (`nginx -V | grep gzip_static`) ឬឯកសារ `.gz` ចាស់ជាងដើម។",
        ],
        ["Use official packages; recreate the `.gz` files in the build.", "ប្រើកញ្ចប់ផ្លូវការ; បង្កើតឯកសារ `.gz` ឡើងវិញក្នុង build។"],
      ],
      [
        ["Wrong language shows", "ភាសាខុសបង្ហាញ"],
        ["The root `/` redirect is cached by the browser (`301`).", "redirect `/` របស់ root ត្រូវបាន cache ដោយកម្មវិធីរុករក (`301`)។"],
        ["Use `302` for the language redirect.", "ប្រើ `302` សម្រាប់ redirect ភាសា។"],
      ],
    ],
    security: SITE_SECURITY,
    limitations: [TLS_LIMITS],
    verify: SITE_VERIFY(),
    checkConfig: true,
    links: [
      [["Angular: deployment", "Angular: deployment"], "https://angular.dev/tools/cli/deployment"],
      [["Module ngx_http_gzip_static_module", "Module ngx_http_gzip_static_module"], `${NGINX_ORG}http/ngx_http_gzip_static_module.html`],
      ...(SITE_LINKS ?? []),
    ],
    related: [
      "nginx-spa-config-generator",
      "nginx-gzip-compression-generator",
      "nginx-compression-checker",
      "nginx-docker-nginx-generator",
      "nginx-nodejs-nginx-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Vue
  {
    slug: "nginx-vuejs-nginx-generator",
    overview: [
      "The nginx server for a Vue 3 or Vue 2 build (Vite or Vue CLI `dist`): history mode with fallback, hash mode without fallback, an app base path, an `/api/` proxy and, for testing only, a proxy of the dev server's HMR websocket.",
      "ម៉ាស៊ីនមេ nginx សម្រាប់ build Vue 3 ឬ Vue 2 (`dist` របស់ Vite ឬ Vue CLI)៖ របៀប history ជាមួយ fallback របៀប hash ដោយគ្មាន fallback base path របស់កម្មវិធី proxy `/api/` និងសម្រាប់តែការសាកល្បង proxy នៃ websocket HMR របស់ dev server។",
    ],
    purpose: [
      "Vue Router's history mode needs the server to return `index.html` for unknown paths; hash mode (`#/page`) does not. Using the wrong server config either breaks refresh or hides real `404`s.",
      "របៀប history របស់ Vue Router ត្រូវការម៉ាស៊ីនមេត្រឡប់ `index.html` សម្រាប់ path មិនស្គាល់; របៀប hash (`#/page`) មិនត្រូវការទេ។ ការប្រើ config ម៉ាស៊ីនមេខុសបំបែក refresh ឬលាក់ `404` ពិត។",
    ],
    whenToUse: [
      "Use it after `npm run build` of a Vue project. Use `devProxy` only for a temporary staging check of a dev server behind nginx.",
      "ប្រើក្រោយ `npm run build` នៃគម្រោង Vue។ ប្រើ `devProxy` តែសម្រាប់ការពិនិត្យ staging បណ្តោះអាសន្ននៃ dev server ក្រោយ nginx។",
    ],
    steps: [
      [
        "Set `root` to the `dist` folder and choose `history` or `hash` to match `createWebHistory` / `createWebHashHistory`.",
        "កំណត់ `root` ទៅថត `dist` ហើយជ្រើស `history` ឬ `hash` ឲ្យត្រូវនឹង `createWebHistory` / `createWebHashHistory`។",
      ],
      [
        "If the app is served from a sub-path, set `base` (Vite `base`, Vue CLI `publicPath`).",
        "បើកម្មវិធីត្រូវបានបម្រើពី sub-path កំណត់ `base` (`base` របស់ Vite, `publicPath` របស់ Vue CLI)។",
      ],
      ["Add the API address, copy, test and reload.", "បន្ថែមអាសយដ្ឋាន API ចម្លង សាកល្បង និង reload។"],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      ["root", ["The `dist` folder.", "ថត `dist`។"], "/var/www/vue-app/dist"],
      [
        "history",
        [
          "`history` adds the `index.html` fallback; `hash` serves files only (no fallback is needed).",
          "`history` បន្ថែម fallback `index.html`; `hash` បម្រើតែឯកសារ (មិនត្រូវការ fallback)។",
        ],
        "history",
        ["history", "hash"],
      ],
      ["base", ["Base path of the app (`/` or `/admin/`).", "base path នៃកម្មវិធី (`/` ឬ `/admin/`)។"], "/"],
      ["api", ["Backend URL for `/api/`; empty adds no proxy.", "URL backend សម្រាប់ `/api/`; ទទេមិនបន្ថែម proxy។"], "http://127.0.0.1:3000"],
      [
        "devProxy",
        [
          "Also proxies `/ws` (and `/@vite/` style HMR) to the dev server with `Upgrade` headers: for staging tests only, never for production.",
          "ក៏ proxy `/ws` (និង HMR បែប `/@vite/`) ទៅ dev server ជាមួយ header `Upgrade`៖ សម្រាប់ការសាកល្បង staging តែប៉ុណ្ណោះ មិនមែនសម្រាប់ production ទេ។",
        ],
        "false",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "root", "try_files", "proxy_pass"],
    basic: [
      ex(
        ["Vue Router history mode", "Vue Router របៀប history"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/vue-app/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ~* \\.(?:js|css|png|jpe?g|svg|ico|woff2?)$ {
        try_files $uri =404;
        expires 365d;
        add_header Cache-Control "public, immutable";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["App under /admin/ (Vite base: '/admin/')", "កម្មវិធីក្រោម /admin/ (base របស់ Vite: '/admin/')"],
        `server {
    listen 80;
    server_name example.com;

    location /admin/ {
        root /var/www/vue-app;
        index index.html;
        try_files $uri $uri/ /admin/index.html;
    }
}`,
        {
          description: [
            "Deploy the build to `/var/www/vue-app/admin/` (`root` + the location path form the file path).",
            "deploy build ទៅ `/var/www/vue-app/admin/` (`root` + path របស់ location បង្កើតជា path ឯកសារ)។",
          ],
        },
      ),
    ],
    useCases: [
      ["Serve a Vue admin panel next to a REST API at the same origin.", "បម្រើផ្ទាំងគ្រប់គ្រង Vue ជាប់ REST API លើ origin តែមួយ។"],
      ["Mount the app under `/admin/` while the marketing site lives at `/`.", "mount កម្មវិធីក្រោម `/admin/` ខណៈគេហទំព័រទីផ្សារស្ថិតនៅ `/`។"],
    ],
    practices: [
      [
        "Match `base` in Vite/Vue CLI with the nginx `location` prefix exactly (trailing slash included).",
        "ផ្គូផ្គង `base` ក្នុង Vite/Vue CLI ជាមួយ prefix `location` របស់ nginx ឲ្យពិតប្រាកដ (រួមទាំង slash ចុង)។",
      ],
      [
        "Prefer history mode for SEO and share links; use hash mode only if you cannot change the server.",
        "ពេញចិត្តរបៀប history សម្រាប់ SEO និងតំណចែករំលែក; ប្រើរបៀប hash តែបើអ្នកមិនអាចផ្លាស់ប្តូរម៉ាស៊ីនមេ។",
      ],
    ],
    errors: [
      [
        ["Refresh gives `404` in history mode", "refresh ផ្តល់ `404` ក្នុងរបៀប history"],
        [
          "No fallback to `index.html`, or `history` is set to `hash` here.",
          "គ្មាន fallback ទៅ `index.html` ឬ `history` ត្រូវបានកំណត់ជា `hash` នៅទីនេះ។",
        ],
        ["Choose `history`.", "ជ្រើស `history`។"],
      ],
      [
        ["Assets load from `/` but the app is under `/admin/`", "asset ផ្ទុកពី `/` ប៉ុន្តែកម្មវិធីស្ថិតក្រោម `/admin/`"],
        ["The build used the default `base: '/'`.", "build ប្រើ `base: '/'` លំនាំដើម។"],
        ["Rebuild with `base: '/admin/'`.", "build ឡើងវិញជាមួយ `base: '/admin/'`។"],
      ],
      [
        ["WebSocket HMR does not connect in production", "WebSocket HMR មិនតភ្ជាប់ក្នុង production"],
        ["`devProxy` is for dev servers; a production build has no HMR.", "`devProxy` សម្រាប់ dev server; build production គ្មាន HMR។"],
        ["Leave `devProxy` off.", "ទុក `devProxy` បិទ។"],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "Do not expose a Vite/Vue dev server on the internet: it serves source files and has had path-traversal vulnerabilities.",
        "កុំបង្ហាញ dev server របស់ Vite/Vue លើអ៊ីនធឺណិត៖ វាបម្រើឯកសារប្រភព ហើយធ្លាប់មានភាពងាយរងគ្រោះ path-traversal។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: SITE_VERIFY(),
    checkConfig: true,
    links: [
      [
        ["Vue Router: HTML5 history mode (server config)", "Vue Router: HTML5 history mode (server config)"],
        "https://router.vuejs.org/guide/essentials/history-mode.html",
      ],
      ...(SITE_LINKS ?? []),
    ],
    related: [
      "nginx-spa-config-generator",
      "nginx-react-nginx-generator",
      "nginx-nodejs-nginx-generator",
      "nginx-websocket-proxy-generator",
      "nginx-docker-nginx-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Next.js
  {
    slug: "nginx-nextjs-nginx-generator",
    overview: [
      "Reverse proxy for a Next.js server (`next start`, standalone output or Docker): caching of `/_next/static/` (proxy cache or `alias` from disk), optimised image cache for `/_next/image`, upload size limit for API routes, WebSocket for the dev server and the forwarded headers Next.js needs.",
      "reverse proxy សម្រាប់ម៉ាស៊ីនមេ Next.js (`next start` standalone output ឬ Docker)៖ caching នៃ `/_next/static/` (proxy cache ឬ `alias` ពីថាស) cache រូបភាពដែលបានបង្កើនប្រសិទ្ធភាពសម្រាប់ `/_next/image` ដែនកំណត់ទំហំ upload សម្រាប់ API route WebSocket សម្រាប់ dev server និង header បញ្ជូនបន្តដែល Next.js ត្រូវការ។",
    ],
    purpose: [
      "Next.js is a Node server, not a folder of files. nginx adds TLS, compression, long-lived caching of the immutable hashed files and a shield for the image optimiser, while the app keeps rendering HTML.",
      "Next.js គឺជាម៉ាស៊ីនមេ Node មិនមែនថតឯកសារទេ។ nginx បន្ថែម TLS ការបង្ហាប់ caching រយៈពេលវែងនៃឯកសារ hash ដែលមិនផ្លាស់ប្តូរ និងខែលសម្រាប់ image optimiser ខណៈកម្មវិធីបន្ត render HTML។",
    ],
    whenToUse: [
      "Use it when you self-host Next.js on a VPS or in Docker behind nginx. It does not replace `next build`; the server must run (`pm2`, systemd or a container).",
      "ប្រើពេលអ្នក self-host Next.js លើ VPS ឬ Docker ក្រោយ nginx។ វាមិនជំនួស `next build` ទេ; ម៉ាស៊ីនមេត្រូវតែដំណើរការ (`pm2` systemd ឬ container)។",
    ],
    steps: [
      [
        "Run the app on a local port (`next start -p 3000` or `node .next/standalone/server.js`) and enter it as `backend`.",
        "ដំណើរការកម្មវិធីលើ port ក្នុងម៉ាស៊ីន (`next start -p 3000` ឬ `node .next/standalone/server.js`) ហើយបញ្ចូលវាជា `backend`។",
      ],
      [
        "Choose how `/_next/static/` is served: `proxy-cache` (nginx caches the response) or `alias` (nginx reads `.next/static` from disk).",
        "ជ្រើសរបៀបបម្រើ `/_next/static/`៖ `proxy-cache` (nginx cache ចម្លើយ) ឬ `alias` (nginx អាន `.next/static` ពីថាស)។",
      ],
      ["Set the upload limit for API routes, copy, test and reload.", "កំណត់ដែនកំណត់ upload សម្រាប់ API route ចម្លង សាកល្បង និង reload។"],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      ["backend", ["URL of the Next.js server.", "URL នៃម៉ាស៊ីនមេ Next.js។"], "http://127.0.0.1:3000"],
      [
        "staticMode",
        [
          "`proxy-cache`: `proxy_cache` with `proxy_cache_path` for `/_next/static/`. `alias`: serve files from `staticPath` directly (fastest; the build must be on the nginx host).",
          "`proxy-cache`៖ `proxy_cache` ជាមួយ `proxy_cache_path` សម្រាប់ `/_next/static/`។ `alias`៖ បម្រើឯកសារពី `staticPath` ដោយផ្ទាល់ (លឿនបំផុត; build ត្រូវនៅលើម៉ាស៊ីន nginx)។",
        ],
        "proxy-cache",
        ["proxy-cache", "alias"],
      ],
      [
        "staticPath",
        ["Folder `.next/static/` for `alias` mode (with trailing slash).", "ថត `.next/static/` សម្រាប់របៀប `alias` (ជាមួយ slash ចុង)។"],
        "/var/www/nextjs-app/.next/static/",
      ],
      [
        "imageCache",
        [
          "Caches `/_next/image` responses for 60 minutes (`proxy_cache_valid 200 60m`, `proxy_cache_use_stale`), with an `X-Cache-Status` header.",
          "cache ចម្លើយ `/_next/image` ក្នុង 60 នាទី (`proxy_cache_valid 200 60m`, `proxy_cache_use_stale`) ជាមួយ header `X-Cache-Status`។",
        ],
        "true",
      ],
      [
        "websocket",
        [
          "Adds `Upgrade`/`Connection` headers for the dev server HMR (`/_next/webpack-hmr`); not needed in production.",
          "បន្ថែម header `Upgrade`/`Connection` សម្រាប់ HMR របស់ dev server (`/_next/webpack-hmr`); មិនត្រូវការក្នុង production។",
        ],
        "false",
      ],
      [
        "clientMaxBody",
        [
          "`client_max_body_size` for API routes and Server Actions (nginx default is 1m).",
          "`client_max_body_size` សម្រាប់ API route និង Server Actions (លំនាំដើមរបស់ nginx គឺ 1m)។",
        ],
        "10m",
      ],
    ],
    directives: [
      ...SITE_DIRECTIVES,
      "proxy_pass",
      "proxy_cache_path",
      "proxy_cache",
      "proxy_cache_valid",
      "proxy_cache_use_stale",
      "client_max_body_size",
    ],
    basic: [
      ex(
        ["Proxy to Next.js with cached static files and images", "proxy ទៅ Next.js ជាមួយឯកសារ static និងរូបភាពដែល cache"],
        `proxy_cache_path /var/cache/nginx/nextjs levels=1:2 keys_zone=nextjs_cache:10m max_size=1g inactive=60m use_temp_path=off;

server {
    listen 80;
    server_name example.com www.example.com;
    client_max_body_size 10m;

    location /_next/static/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_cache nextjs_cache;
        proxy_cache_valid 200 302 365d;
        proxy_cache_valid 404 1m;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location /_next/image {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_cache nextjs_cache;
        proxy_cache_valid 200 60m;
        proxy_cache_use_stale error timeout updating;
        add_header X-Cache-Status $upstream_cache_status;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}`,
        {
          output:
            "$ curl -sSI https://example.com/_next/image?url=%2Fa.png\\&w=640\\&q=75 | grep -i x-cache-status\nx-cache-status: MISS\n$ (second request)\nx-cache-status: HIT",
        },
      ),
    ],
    advanced: [
      ex(
        ["Serve /_next/static/ straight from disk", "បម្រើ /_next/static/ ដោយផ្ទាល់ពីថាស"],
        `server {
    listen 80;
    server_name example.com;

    location /_next/static/ {
        alias /var/www/nextjs-app/.next/static/;
        expires 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
        access_log off;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}`,
        {
          description: [
            "Keep the previous build's `static` folder for a few minutes after a deployment so pages already open do not get `404` for old chunks.",
            "រក្សាថត `static` នៃ build មុនមួយរយៈបន្ទាប់ពី deploy ដើម្បីឲ្យទំព័រដែលបើករួចមិនទទួល `404` សម្រាប់ chunk ចាស់។",
          ],
        },
      ),
    ],
    useCases: [
      ["Self-host a Next.js site at a lower cost than managed hosting.", "self-host គេហទំព័រ Next.js ក្នុងតម្លៃទាបជាងការរក្សាទុកដែលគ្រប់គ្រង។"],
      [
        "Offload `/_next/static/` and images from the Node process so it only renders pages.",
        "ដកការងារ `/_next/static/` និងរូបភាពចេញពីដំណើរការ Node ដើម្បីឲ្យវា render តែទំព័រ។",
      ],
    ],
    practices: [
      [
        "Run Next.js with `output: 'standalone'` and a process manager; bind it to `127.0.0.1`.",
        "ដំណើរការ Next.js ជាមួយ `output: 'standalone'` និងអ្នកគ្រប់គ្រងដំណើរការ; ភ្ជាប់វាទៅ `127.0.0.1`។",
      ],
      [
        "Do not cache HTML of personalised pages in nginx; the generator caches only static files and images.",
        "កុំ cache HTML នៃទំព័រផ្ទាល់ខ្លួនក្នុង nginx; ឧបករណ៍បង្កើត cache តែឯកសារ static និងរូបភាព។",
      ],
      [
        "Set `images.remotePatterns` in Next.js: an open image optimiser can be abused.",
        "កំណត់ `images.remotePatterns` ក្នុង Next.js៖ image optimiser ដែលបើកចំហអាចត្រូវបានបំពាន។",
      ],
    ],
    errors: [
      [
        ["`413 Request Entity Too Large` on API routes", "`413 Request Entity Too Large` លើ API route"],
        ["`client_max_body_size` is 1m by default.", "`client_max_body_size` គឺ 1m តាមលំនាំដើម។"],
        ["Raise `clientMaxBody`.", "បង្កើន `clientMaxBody`។"],
      ],
      [
        ["`502 Bad Gateway`", "`502 Bad Gateway`"],
        ["Next.js is not running or listens on another port or only on IPv6.", "Next.js មិនដំណើរការ ឬស្តាប់លើ port ផ្សេង ឬលើ IPv6 តែប៉ុណ្ណោះ។"],
        [
          "`ss -ltnp | grep 3000`; use `127.0.0.1` instead of `localhost` in `backend` if Node binds IPv4 only.",
          "`ss -ltnp | grep 3000`; ប្រើ `127.0.0.1` ជំនួស `localhost` ក្នុង `backend` បើ Node ភ្ជាប់តែ IPv4។",
        ],
      ],
      [
        ["`404` for old `/_next/static/chunks/...` after a deployment", "`404` សម្រាប់ `/_next/static/chunks/...` ចាស់ក្រោយ deploy"],
        ["The previous build's files are gone while clients still reference them.", "ឯកសារនៃ build មុនបាត់ ខណៈ client នៅយោងពួកវា។"],
        [
          "Use `proxy-cache` mode (old files stay cached) or keep old builds for some minutes.",
          "ប្រើរបៀប `proxy-cache` (ឯកសារចាស់នៅ cache) ឬរក្សា build ចាស់ប៉ុន្មាននាទី។",
        ],
      ],
      [
        ['`proxy_cache_path` is "not allowed here"', '`proxy_cache_path` "not allowed here"'],
        ["The `conf` output is placed inside `server {}` instead of `http {}`.", "លទ្ធផល `conf` ត្រូវបានដាក់ក្នុង `server {}` ជំនួស `http {}`។"],
        [
          "Save it to `conf.d/` (included in `http`) or choose output `full`.",
          "រក្សាទុកទៅ `conf.d/` (ត្រូវបាន include ក្នុង `http`) ឬជ្រើស output `full`។",
        ],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "Keep the Node server bound to `127.0.0.1` and block direct access with the firewall: otherwise users can bypass nginx limits.",
        "ទុកម៉ាស៊ីនមេ Node ភ្ជាប់ទៅ `127.0.0.1` ហើយទប់ការចូលដោយផ្ទាល់ដោយ firewall៖ បើមិនដូច្នេះអ្នកប្រើអាចចៀស limit របស់ nginx។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [
        ["Cache status of an optimised image", "cache status នៃរូបភាពដែលបង្កើនប្រសិទ្ធភាព"],
        "curl -sSI 'http://127.0.0.1/_next/image?url=%2Flogo.png&w=640&q=75' -H 'Host: example.com' | grep -i x-cache-status",
      ],
      [["Port of the Next.js process", "port នៃដំណើរការ Next.js"], "ss -ltnp | grep 3000"],
    ],
    checkConfig: true,
    links: [
      [["Next.js: self-hosting", "Next.js: self-hosting"], "https://nextjs.org/docs/app/guides/self-hosting"],
      [["Module ngx_http_proxy_module", "Module ngx_http_proxy_module"], `${NGINX_ORG}http/ngx_http_proxy_module.html`],
    ],
    related: [
      "nginx-reverse-proxy-generator",
      "nginx-proxy-cache-generator",
      "nginx-nodejs-nginx-generator",
      "nginx-docker-nginx-generator",
      "nginx-websocket-proxy-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Spring Boot
  {
    slug: "nginx-spring-boot-nginx-generator",
    overview: [
      "Reverse proxy for a Spring Boot application: context path, keep-alive upstream, forwarded headers, upload limit that matches `spring.servlet.multipart.max-file-size`, read timeout, optional WebSocket/STOMP and blocking of `/actuator` from the internet while allowing the health endpoint.",
      "reverse proxy សម្រាប់កម្មវិធី Spring Boot៖ context path upstream keep-alive header បញ្ជូនបន្ត ដែនកំណត់ upload ដែលត្រូវនឹង `spring.servlet.multipart.max-file-size` read timeout WebSocket/STOMP ជាជម្រើស និងការទប់ `/actuator` ពីអ៊ីនធឺណិតខណៈអនុញ្ញាត endpoint សុខភាព។",
    ],
    purpose: [
      "Spring Boot behind a proxy needs the right forwarded headers (`server.forward-headers-strategy=framework`), a body limit equal to its own, and its management endpoints hidden: `/actuator/env` and `/actuator/heapdump` have caused real data leaks.",
      "Spring Boot ក្រោយ proxy ត្រូវការ header បញ្ជូនបន្តត្រឹមត្រូវ (`server.forward-headers-strategy=framework`) ដែនកំណត់ body ស្មើនឹងរបស់វា និង endpoint គ្រប់គ្រងរបស់វាត្រូវលាក់៖ `/actuator/env` និង `/actuator/heapdump` ធ្លាប់បណ្តាលឲ្យលេចធ្លាយទិន្នន័យពិត។",
    ],
    whenToUse: [
      "Use it for a Spring Boot jar/war that listens on `8080` and must be reachable on `https://example.com/` or under a context path.",
      "ប្រើសម្រាប់ jar/war របស់ Spring Boot ដែលស្តាប់លើ `8080` ហើយត្រូវអាចចូលដល់នៅ `https://example.com/` ឬក្រោម context path។",
    ],
    steps: [
      [
        "Enter the backend URL and the context path (`server.servlet.context-path`, `/` if none).",
        "បញ្ចូល URL backend និង context path (`server.servlet.context-path` `/` បើគ្មាន)។",
      ],
      [
        "Set the body limit and read timeout to match the application (uploads, long reports).",
        "កំណត់ដែនកំណត់ body និង read timeout ឲ្យត្រូវនឹងកម្មវិធី (upload របាយការណ៍វែង)។",
      ],
      [
        "Keep `blockActuator` on; set `management.endpoints.web.exposure.include=health` in the application too.",
        "ទុក `blockActuator` បើក; កំណត់ `management.endpoints.web.exposure.include=health` ក្នុងកម្មវិធីផងដែរ។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      ["backend", ["URL of the Spring Boot server.", "URL នៃម៉ាស៊ីនមេ Spring Boot។"], "http://127.0.0.1:8080"],
      [
        "contextPath",
        ["Context path of the application; the location is created for it.", "context path នៃកម្មវិធី; location ត្រូវបានបង្កើតសម្រាប់វា។"],
        "/",
      ],
      [
        "blockActuator",
        [
          "`location /actuator/ { return 404; }` with an exception for `/actuator/health` (and `/actuator/health/` probes).",
          "`location /actuator/ { return 404; }` ជាមួយការលើកលែងសម្រាប់ `/actuator/health` (និង probe `/actuator/health/`)។",
        ],
        "true",
      ],
      [
        "websocket",
        [
          "Proxies `/ws` with `Upgrade` headers for WebSocket or STOMP over SockJS.",
          "proxy `/ws` ជាមួយ header `Upgrade` សម្រាប់ WebSocket ឬ STOMP លើ SockJS។",
        ],
        "false",
      ],
      [
        "clientMaxBody",
        [
          "`client_max_body_size`; keep it equal to the Spring multipart limits.",
          "`client_max_body_size`; ទុកវាស្មើនឹងដែនកំណត់ multipart របស់ Spring។",
        ],
        "20m",
      ],
      [
        "readTimeout",
        [
          "`proxy_read_timeout` (nginx default 60s). Raise for slow reports.",
          "`proxy_read_timeout` (លំនាំដើម nginx 60s)។ បង្កើនសម្រាប់របាយការណ៍យឺត។",
        ],
        "120s",
      ],
      [
        "keepalive",
        [
          'Adds `upstream { keepalive 16; }` and `proxy_set_header Connection "";` to reuse connections to Tomcat.',
          'បន្ថែម `upstream { keepalive 16; }` និង `proxy_set_header Connection "";` ដើម្បីប្រើការតភ្ជាប់ទៅ Tomcat ឡើងវិញ។',
        ],
        "true",
      ],
      [
        "staticRoot",
        ["Folder to serve `/static/` from nginx; empty lets Spring serve it.", "ថតសម្រាប់បម្រើ `/static/` ពី nginx; ទទេឲ្យ Spring បម្រើ។"],
        "",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "proxy_pass", "upstream", "keepalive", "client_max_body_size", "proxy_read_timeout", "return"],
    basic: [
      ex(
        ["Spring Boot with actuator blocked", "Spring Boot ជាមួយ actuator ត្រូវបានទប់"],
        `upstream spring_app {
    server 127.0.0.1:8080;
    keepalive 16;
}

server {
    listen 80;
    server_name example.com www.example.com;
    client_max_body_size 20m;

    location = /actuator/health {
        proxy_pass http://spring_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Connection "";
    }

    location /actuator/ {
        return 404;
    }

    location / {
        proxy_pass http://spring_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Connection "";
        proxy_read_timeout 120s;
    }
}`,
        {
          output:
            '$ curl -s -o /dev/null -w \'%{http_code}\\n\' https://example.com/actuator/env\n404\n$ curl -s https://example.com/actuator/health\n{"status":"UP"}',
        },
      ),
      ex(
        ["application.properties for the proxy", "application.properties សម្រាប់ proxy"],
        `server.forward-headers-strategy=framework
server.tomcat.remoteip.internal-proxies=127\\.0\\.0\\.1
management.endpoints.web.exposure.include=health
spring.servlet.multipart.max-file-size=20MB
spring.servlet.multipart.max-request-size=20MB`,
        {
          lang: "code",
          description: [
            "Without `forward-headers-strategy`, redirects and generated links use `http://127.0.0.1:8080`.",
            "បើគ្មាន `forward-headers-strategy` redirect និងតំណដែលបង្កើតប្រើ `http://127.0.0.1:8080`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Context path /app and a WebSocket endpoint", "context path /app និង endpoint WebSocket"],
        `map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}

upstream spring_app {
    server 127.0.0.1:8080;
    keepalive 16;
}

server {
    listen 80;
    server_name example.com;

    location /app/ws {
        proxy_pass http://spring_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
    }

    location /app/ {
        proxy_pass http://spring_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
    }
}`,
      ),
    ],
    useCases: [
      [
        "Put a Spring Boot REST API on HTTPS with the correct client IP in logs.",
        "ដាក់ REST API របស់ Spring Boot លើ HTTPS ជាមួយ IP របស់ client ត្រឹមត្រូវក្នុង log។",
      ],
      ["Expose only `/actuator/health` to the load balancer.", "បង្ហាញតែ `/actuator/health` ទៅ load balancer។"],
    ],
    practices: [
      [
        "Bind Spring Boot to localhost (`server.address=127.0.0.1`) when nginx is on the same host.",
        "ភ្ជាប់ Spring Boot ទៅ localhost (`server.address=127.0.0.1`) ពេល nginx នៅលើម៉ាស៊ីនតែមួយ។",
      ],
      [
        "Set the same limit in both layers: nginx `client_max_body_size` and Spring multipart.",
        "កំណត់ដែនកំណត់ដូចគ្នាក្នុងស្រទាប់ទាំងពីរ៖ `client_max_body_size` របស់ nginx និង multipart របស់ Spring។",
      ],
    ],
    errors: [
      [
        ["Redirects go to `http://127.0.0.1:8080/...`", "redirect ទៅ `http://127.0.0.1:8080/...`"],
        ["Spring does not trust the forwarded headers.", "Spring មិនទុកចិត្ត header បញ្ជូនបន្ត។"],
        [
          "`server.forward-headers-strategy=framework` and the `X-Forwarded-*` headers from the generated config.",
          "`server.forward-headers-strategy=framework` និង header `X-Forwarded-*` ពី config ដែលបង្កើត។",
        ],
      ],
      [
        ["`413 Request Entity Too Large`", "`413 Request Entity Too Large`"],
        ["nginx limit is lower than the file.", "ដែនកំណត់របស់ nginx ទាបជាងឯកសារ។"],
        ["Raise `clientMaxBody` to match `max-file-size`.", "បង្កើន `clientMaxBody` ឲ្យត្រូវនឹង `max-file-size`។"],
      ],
      [
        ["`504 Gateway Timeout` on reports", "`504 Gateway Timeout` លើរបាយការណ៍"],
        ["The request exceeds `proxy_read_timeout`.", "សំណើលើស `proxy_read_timeout`។"],
        [
          "Raise `readTimeout` for that endpoint only, or make the job asynchronous.",
          "បង្កើន `readTimeout` សម្រាប់ endpoint នោះតែប៉ុណ្ណោះ ឬធ្វើឲ្យការងារ asynchronous។",
        ],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "Never expose `/actuator/*` without authentication: `env`, `heapdump`, `threaddump` and `mappings` reveal secrets and internals.",
        "កុំបង្ហាញ `/actuator/*` ដោយគ្មានការផ្ទៀងផ្ទាត់ដាច់ខាត៖ `env`, `heapdump`, `threaddump` និង `mappings` បង្ហាញអាថ៌កំបាំង និងផ្ទៃក្នុង។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [["Actuator must be hidden", "actuator ត្រូវតែលាក់"], "curl -sS -o /dev/null -w '%{http_code}\\n' https://example.com/actuator/env"],
    ],
    checkConfig: true,
    links: [
      [
        ["Spring Boot: actuator endpoints", "Spring Boot: actuator endpoints"],
        "https://docs.spring.io/spring-boot/reference/actuator/endpoints.html",
      ],
      [
        ["Spring Boot: running behind a proxy", "Spring Boot: running behind a proxy"],
        "https://docs.spring.io/spring-boot/how-to/webserver.html",
      ],
      [["Module ngx_http_upstream_module", "Module ngx_http_upstream_module"], `${NGINX_ORG}http/ngx_http_upstream_module.html`],
    ],
    related: [
      "nginx-reverse-proxy-generator",
      "nginx-load-balancer-generator",
      "nginx-request-size-limit-generator",
      "nginx-timeout-config-generator",
      "nginx-api-endpoint-blocker",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Node.js
  {
    slug: "nginx-nodejs-nginx-generator",
    overview: [
      "Load balancer and reverse proxy for one or several Node.js processes (Express, Fastify, NestJS): `upstream` with weights and backup servers, balancing method, keep-alive, optional static folders served by nginx, Socket.IO/WebSocket and the forwarded headers.",
      "load balancer និង reverse proxy សម្រាប់ដំណើរការ Node.js មួយ ឬច្រើន (Express, Fastify, NestJS)៖ `upstream` ជាមួយ weight និងម៉ាស៊ីន backup វិធីសាស្ត្របែងចែក keep-alive ថត static ដែល nginx បម្រើជាជម្រើស Socket.IO/WebSocket និង header បញ្ជូនបន្ត។",
    ],
    purpose: [
      "Node is single-threaded per process: run several (cluster, PM2, containers) and let nginx spread requests, keep connections alive, serve static files without touching Node and retry another process when one dies.",
      "Node ជា single-thread ក្នុងមួយដំណើរការ៖ ដំណើរការច្រើន (cluster, PM2, container) ហើយឲ្យ nginx ចែកចាយសំណើ រក្សាការតភ្ជាប់ បម្រើឯកសារ static ដោយមិនប៉ះ Node និងសាកល្បងដំណើរការផ្សេងពេលមួយស្លាប់។",
    ],
    whenToUse: [
      "Use it for any Node API or website listening on local ports; use `ip_hash` only for old Socket.IO setups without a shared adapter.",
      "ប្រើសម្រាប់ API ឬគេហទំព័រ Node ណាមួយដែលស្តាប់លើ port ក្នុងម៉ាស៊ីន; ប្រើ `ip_hash` តែសម្រាប់ការរៀបចំ Socket.IO ចាស់ដែលគ្មាន adapter រួម។",
    ],
    steps: [
      [
        "List the Node processes, one per line (`127.0.0.1:3001`, optional `weight=` or `backup`).",
        "រាយដំណើរការ Node មួយក្នុងមួយបន្ទាត់ (`127.0.0.1:3001` `weight=` ឬ `backup` ជាជម្រើស)។",
      ],
      [
        "Choose the balancing: `least_conn` (default), `round_robin` or `ip_hash`.",
        "ជ្រើសការបែងចែក៖ `least_conn` (លំនាំដើម) `round_robin` ឬ `ip_hash`។",
      ],
      [
        "Optionally give a static folder and URL prefixes; enable WebSocket for Socket.IO.",
        "ផ្តល់ថត static និង prefix URL ជាជម្រើស; បើក WebSocket សម្រាប់ Socket.IO។",
      ],
      [
        "Add `app.set('trust proxy', 1)` in Express so `req.ip` and `req.protocol` use the forwarded headers.",
        "បន្ថែម `app.set('trust proxy', 1)` ក្នុង Express ដើម្បីឲ្យ `req.ip` និង `req.protocol` ប្រើ header បញ្ជូនបន្ត។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      [
        "servers",
        [
          "Backend processes, one per line: `host:port [weight=N] [backup] [down]`.",
          "ដំណើរការ backend មួយក្នុងមួយបន្ទាត់៖ `host:port [weight=N] [backup] [down]`។",
        ],
        "10.0.0.11:8080 weight=3\n10.0.0.12:8080\n10.0.0.13:8080 backup",
      ],
      [
        "staticRoot",
        ["Folder nginx serves static files from; empty serves nothing from disk.", "ថតដែល nginx បម្រើឯកសារ static; ទទេមិនបម្រើអ្វីពីថាស។"],
        "/var/www/node-app/public",
      ],
      [
        "staticPaths",
        ["URL prefixes served from `staticRoot`, space separated.", "prefix URL ដែលបម្រើពី `staticRoot` ញែកដោយដកឃ្លា។"],
        "/static/ /assets/ /uploads/",
      ],
      [
        "method",
        [
          "`round_robin` (default of nginx), `least_conn` (fewest active connections) or `ip_hash` (same client to the same process).",
          "`round_robin` (លំនាំដើមរបស់ nginx) `least_conn` (ការតភ្ជាប់សកម្មតិចបំផុត) ឬ `ip_hash` (client ដូចគ្នាទៅដំណើរការដូចគ្នា)។",
        ],
        "least_conn",
        ["round_robin", "least_conn", "ip_hash"],
      ],
      [
        "websocket",
        [
          "Adds a `location` for Socket.IO / WebSocket with `Upgrade`, `Connection` (through a `map`) and `proxy_read_timeout 3600s`.",
          "បន្ថែម `location` សម្រាប់ Socket.IO / WebSocket ជាមួយ `Upgrade`, `Connection` (តាម `map`) និង `proxy_read_timeout 3600s`។",
        ],
        "true",
      ],
      ["socketPath", ["URL path of Socket.IO (`/socket.io/`).", "path URL នៃ Socket.IO (`/socket.io/`)។"], "/socket.io/"],
      [
        "keepalive",
        ["`keepalive N` idle connections to the processes (0 disables).", "`keepalive N` ការតភ្ជាប់ idle ទៅដំណើរការ (0 បិទ)។"],
        "64",
        ["0-2048"],
      ],
    ],
    directives: [...SITE_DIRECTIVES, "upstream", "least_conn", "ip_hash", "keepalive", "proxy_pass", "map"],
    basic: [
      ex(
        ["Three Node processes, one backup, Socket.IO", "ដំណើរការ Node បី មួយ backup Socket.IO"],
        `map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}

upstream node_app {
    least_conn;
    server 10.0.0.11:8080 weight=3;
    server 10.0.0.12:8080;
    server 10.0.0.13:8080 backup;
    keepalive 64;
}

server {
    listen 80;
    server_name example.com www.example.com;

    location /static/ {
        root /var/www/node-app/public;
        expires 30d;
        access_log off;
        try_files $uri =404;
    }

    location /socket.io/ {
        proxy_pass http://node_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
    }

    location / {
        proxy_pass http://node_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
    }
}`,
        {
          description: [
            "`10.0.0.11` gets three times the requests of `.12`; `.13` receives traffic only when both others are unavailable.",
            "`10.0.0.11` ទទួលសំណើច្រើនជាង `.12` បីដង; `.13` ទទួលចរាចរណ៍តែពេលទាំងពីរផ្សេងមិនអាចប្រើបាន។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Fail fast and retry another process", "បរាជ័យលឿន ហើយសាកល្បងដំណើរការផ្សេង"],
        `upstream node_app {
    server 127.0.0.1:3001 max_fails=2 fail_timeout=10s;
    server 127.0.0.1:3002 max_fails=2 fail_timeout=10s;
    keepalive 32;
}

server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://node_app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_connect_timeout 2s;
        proxy_next_upstream error timeout http_502 http_503;
        proxy_next_upstream_tries 2;
    }
}`,
        {
          description: [
            "Only idempotent requests are retried by default; POST is not repeated unless you add `non_idempotent`.",
            "មានតែសំណើ idempotent ទេដែលត្រូវបានសាកល្បងម្តងទៀតតាមលំនាំដើម; POST មិនត្រូវបានធ្វើម្តងទៀតទេ លុះត្រាតែអ្នកបន្ថែម `non_idempotent`។",
          ],
        },
      ),
    ],
    useCases: [
      ["Run four PM2 workers on ports 3001-3004 behind one nginx.", "ដំណើរការ PM2 worker បួនលើ port 3001-3004 ក្រោយ nginx មួយ។"],
      [
        "Serve uploaded files and bundles from disk so Node handles only dynamic requests.",
        "បម្រើឯកសារ upload និង bundle ពីថាស ដើម្បីឲ្យ Node ដោះស្រាយតែសំណើថាមវន្ត។",
      ],
    ],
    practices: [
      [
        "Always use `proxy_http_version 1.1` with `keepalive` and clear the `Connection` header.",
        "ប្រើ `proxy_http_version 1.1` ជាមួយ `keepalive` ជានិច្ច ហើយសម្អាត header `Connection`។",
      ],
      [
        "Prefer a shared session store and the Socket.IO Redis adapter over `ip_hash`.",
        "ពេញចិត្ត session store រួម និង Redis adapter របស់ Socket.IO ជាង `ip_hash`។",
      ],
      [
        "Handle `SIGTERM` in Node to finish requests before restart; nginx then sees no errors.",
        "ដោះស្រាយ `SIGTERM` ក្នុង Node ដើម្បីបញ្ចប់សំណើមុនចាប់ផ្តើមឡើងវិញ; nginx នឹងមិនឃើញកំហុស។",
      ],
    ],
    errors: [
      [
        ["`502 Bad Gateway` after a restart", "`502 Bad Gateway` ក្រោយចាប់ផ្តើមឡើងវិញ"],
        [
          "All processes were down for a moment, or `localhost` resolved to `::1` while Node listens on IPv4.",
          "ដំណើរការទាំងអស់ដាច់មួយភ្លែត ឬ `localhost` resolve ទៅ `::1` ខណៈ Node ស្តាប់លើ IPv4។",
        ],
        [
          "Use `127.0.0.1` in `servers`; add `proxy_next_upstream` and a second process.",
          "ប្រើ `127.0.0.1` ក្នុង `servers`; បន្ថែម `proxy_next_upstream` និងដំណើរការទីពីរ។",
        ],
      ],
      [
        ["Socket.IO falls back to polling or disconnects", "Socket.IO ថយទៅ polling ឬដាច់"],
        [
          "`Upgrade`/`Connection` headers missing or `proxy_read_timeout` too low; several processes without a shared adapter.",
          "ខ្វះ header `Upgrade`/`Connection` ឬ `proxy_read_timeout` ទាបពេក; ដំណើរការច្រើនដោយគ្មាន adapter រួម។",
        ],
        ["Enable `websocket`; use the Redis adapter or `ip_hash`.", "បើក `websocket`; ប្រើ Redis adapter ឬ `ip_hash`។"],
      ],
      [
        ["`req.ip` is always `127.0.0.1`", "`req.ip` ជា `127.0.0.1` ជានិច្ច"],
        ["Express does not trust the proxy.", "Express មិនទុកចិត្ត proxy។"],
        ["`app.set('trust proxy', 1)`.", "`app.set('trust proxy', 1)`។"],
      ],
      [
        ["`host not found in upstream`", "`host not found in upstream`"],
        ["A host name in `servers` does not resolve at start.", "ឈ្មោះ host ក្នុង `servers` មិន resolve ពេលចាប់ផ្តើម។"],
        [
          "Use IP addresses or fix DNS / `/etc/hosts`; in Docker use the service name on the same network.",
          "ប្រើអាសយដ្ឋាន IP ឬជួសជុល DNS / `/etc/hosts`; ក្នុង Docker ប្រើឈ្មោះ service លើបណ្តាញដូចគ្នា។",
        ],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "Bind Node to `127.0.0.1` or a private network; never expose the process port directly.",
        "ភ្ជាប់ Node ទៅ `127.0.0.1` ឬបណ្តាញឯកជន; កុំបង្ហាញ port ដំណើរការដោយផ្ទាល់ដាច់ខាត។",
      ],
      [
        "Trust `X-Forwarded-For` only from nginx (`trust proxy` with a number or subnet, not `true`).",
        "ទុកចិត្ត `X-Forwarded-For` តែពី nginx (`trust proxy` ជាមួយលេខ ឬ subnet មិនមែន `true`)។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [
        ["Which process answers? (add `$upstream_addr` to the log)", "ដំណើរការណាឆ្លើយ? (បន្ថែម `$upstream_addr` ទៅ log)"],
        "for i in 1 2 3 4 5 6; do curl -s -o /dev/null -w '%{http_code} ' -H 'Host: example.com' http://127.0.0.1/; done; echo",
      ],
      [["Processes listening", "ដំណើរការដែលកំពុងស្តាប់"], "ss -ltnp | grep node"],
    ],
    checkConfig: true,
    links: [
      [["Express behind proxies", "Express behind proxies"], "https://expressjs.com/en/guide/behind-proxies.html"],
      [["Using nginx as HTTP load balancer", "ប្រើ nginx ជា HTTP load balancer"], `${NGINX_ORG}http/load_balancing.html`],
      [["WebSocket proxying", "WebSocket proxying"], `${NGINX_ORG}http/websocket.html`],
    ],
    related: [
      "nginx-load-balancer-generator",
      "nginx-websocket-proxy-generator",
      "nginx-upstream-failover-generator",
      "nginx-keepalive-config-generator",
      "nginx-upstream-response-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------ PHP
  {
    slug: "nginx-php-nginx-generator",
    overview: [
      "PHP-FPM site: `fastcgi_pass` to a unix socket or TCP address, front controller (Laravel, Symfony, Slim) or direct `.php` files, PHP blocked in the uploads folder, upload size, `fastcgi_read_timeout`, optional PHP-FPM status page and a one-minute FastCGI micro-cache.",
      "គេហទំព័រ PHP-FPM៖ `fastcgi_pass` ទៅ unix socket ឬអាសយដ្ឋាន TCP front controller (Laravel, Symfony, Slim) ឬឯកសារ `.php` ផ្ទាល់ PHP ត្រូវបានទប់ក្នុងថត uploads ទំហំ upload `fastcgi_read_timeout` ទំព័រ status របស់ PHP-FPM ជាជម្រើស និង FastCGI micro-cache មួយនាទី។",
    ],
    purpose: [
      "The classic PHP vulnerability is executing an uploaded file or a path like `/uploads/x.jpg/y.php`. The generated `location ~ \\.php$` uses `try_files $uri =404` and the uploads block denies PHP completely.",
      "ភាពងាយរងគ្រោះ PHP បុរាណគឺការប្រតិបត្តិឯកសារ upload ឬ path ដូច `/uploads/x.jpg/y.php`។ `location ~ \\.php$` ដែលបង្កើតប្រើ `try_files $uri =404` ហើយ block uploads ទប់ PHP ទាំងស្រុង។",
    ],
    whenToUse: [
      "Use it for Laravel, Symfony, CodeIgniter, a custom PHP app or plain `.php` files with PHP-FPM. For WordPress use the dedicated generator.",
      "ប្រើសម្រាប់ Laravel, Symfony, CodeIgniter កម្មវិធី PHP ផ្ទាល់ខ្លួន ឬឯកសារ `.php` ធម្មតាជាមួយ PHP-FPM។ សម្រាប់ WordPress ប្រើ generator ឯកទេស។",
    ],
    steps: [
      [
        "Enter `root` (Laravel: `.../public`) and the FPM address from `listen =` in `/etc/php/8.3/fpm/pool.d/www.conf`.",
        "បញ្ចូល `root` (Laravel៖ `.../public`) និងអាសយដ្ឋាន FPM ពី `listen =` ក្នុង `/etc/php/8.3/fpm/pool.d/www.conf`។",
      ],
      [
        "Choose the front controller for frameworks; give the uploads folder to block.",
        "ជ្រើស front controller សម្រាប់ framework; ផ្តល់ថត uploads ដែលត្រូវទប់។",
      ],
      [
        "Set `maxBody` to the same value as `upload_max_filesize` and `post_max_size`.",
        "កំណត់ `maxBody` ឲ្យមានតម្លៃដូច `upload_max_filesize` និង `post_max_size`។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      [
        "root",
        ["Document root (Laravel/Symfony: the `public` folder).", "document root (Laravel/Symfony៖ ថត `public`)។"],
        "/var/www/example.com/public",
      ],
      [
        "connection",
        [
          "`socket` (unix socket, faster, same host) or `tcp` (`127.0.0.1:9000`, other container or host).",
          "`socket` (unix socket លឿនជាង ម៉ាស៊ីនតែមួយ) ឬ `tcp` (`127.0.0.1:9000` container ឬម៉ាស៊ីនផ្សេង)។",
        ],
        "socket",
        ["socket", "tcp"],
      ],
      [
        "socket",
        [
          "The `fastcgi_pass` target: `unix:/run/php/php8.3-fpm.sock` or `127.0.0.1:9000`.",
          "គោលដៅ `fastcgi_pass`៖ `unix:/run/php/php8.3-fpm.sock` ឬ `127.0.0.1:9000`។",
        ],
        "unix:/run/php/php8.3-fpm.sock",
      ],
      [
        "frontController",
        [
          "`try_files $uri $uri/ /index.php?$query_string;` so every route reaches `index.php`; off serves existing files only.",
          "`try_files $uri $uri/ /index.php?$query_string;` ដើម្បីឲ្យគ្រប់ route ទៅដល់ `index.php`; បិទបម្រើតែឯកសារដែលមាន។",
        ],
        "true",
      ],
      [
        "uploads",
        [
          "Folder where PHP must never run (`location ~ ^/uploads/.*\\.php$ { deny all; }`); empty disables.",
          "ថតដែល PHP មិនត្រូវដំណើរការដាច់ខាត (`location ~ ^/uploads/.*\\.php$ { deny all; }`); ទទេបិទ។",
        ],
        "uploads",
      ],
      [
        "fpmStatus",
        [
          "Exposes `/fpm-status` to `127.0.0.1` only (`pm.status_path` must be set in the pool).",
          "បង្ហាញ `/fpm-status` ទៅ `127.0.0.1` តែប៉ុណ្ណោះ (`pm.status_path` ត្រូវកំណត់ក្នុង pool)។",
        ],
        "false",
      ],
      ["maxBody", ["`client_max_body_size`.", "`client_max_body_size`។"], "20m"],
      [
        "readTimeout",
        ["`fastcgi_read_timeout`; keep equal to `max_execution_time`.", "`fastcgi_read_timeout`; ទុកឲ្យស្មើ `max_execution_time`។"],
        "60s",
      ],
      [
        "fastcgiCache",
        [
          "One-minute micro-cache for anonymous GET requests (`fastcgi_cache_path`, `fastcgi_cache_valid 200 1m`). Do not enable it for pages with sessions.",
          "micro-cache មួយនាទីសម្រាប់សំណើ GET អនាមិក (`fastcgi_cache_path`, `fastcgi_cache_valid 200 1m`)។ កុំបើកសម្រាប់ទំព័រដែលមាន session។",
        ],
        "false",
      ],
    ],
    directives: [
      ...SITE_DIRECTIVES,
      "root",
      "try_files",
      "fastcgi_pass",
      "fastcgi_param",
      "fastcgi_split_path_info",
      "fastcgi_index",
      "fastcgi_read_timeout",
      "client_max_body_size",
    ],
    basic: [
      ex(
        ["Laravel / Symfony style front controller", "front controller បែប Laravel / Symfony"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    client_max_body_size 20m;
    root /var/www/example.com/public;
    index index.php index.html;

    location ~ /\\.(?!well-known) {
        deny all;
        access_log off;
        log_not_found off;
    }

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \\.php$ {
        try_files $uri =404;
        fastcgi_split_path_info ^(.+\\.php)(/.+)$;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_index index.php;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_param PATH_INFO $fastcgi_path_info;
        fastcgi_read_timeout 60s;
    }

    location ~ ^/uploads/.*\\.php$ {
        deny all;
    }
}`,
        {
          description: [
            "The `/uploads/` block is a regex location declared after the PHP one; regex locations match in order, so put the deny first if you need it to win (see the Location Matching Tester).",
            "block `/uploads/` ជា location regex ដែលប្រកាសក្រោយ block PHP; location regex ផ្គូផ្គងតាមលំដាប់ ដូច្នេះដាក់ deny មុនបើអ្នកចង់ឲ្យវាឈ្នះ (មើល Location Matching Tester)។",
          ],
          verify: false,
        },
      ),
    ],
    advanced: [
      ex(
        ["Deny PHP in uploads first, TCP FPM, micro-cache", "ទប់ PHP ក្នុង uploads មុន FPM តាម TCP micro-cache"],
        `fastcgi_cache_path /var/cache/nginx/php levels=1:2 keys_zone=PHP:10m max_size=256m inactive=10m;

server {
    listen 80;
    server_name example.com;
    root /var/www/example.com/public;
    index index.php;

    location ~ ^/uploads/.*\\.php$ {
        deny all;
    }

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \\.php$ {
        try_files $uri =404;
        fastcgi_pass 127.0.0.1:9000;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_cache PHP;
        fastcgi_cache_key "$scheme$request_method$host$request_uri";
        fastcgi_cache_valid 200 1m;
        fastcgi_cache_bypass $http_cookie;
        fastcgi_no_cache $http_cookie;
    }
}`,
        {
          description: [
            "`fastcgi_cache_bypass`/`fastcgi_no_cache` on cookies keeps logged-in users out of the cache.",
            "`fastcgi_cache_bypass`/`fastcgi_no_cache` លើ cookie ទុកអ្នកប្រើដែលបានចូលឲ្យនៅក្រៅ cache។",
          ],
        },
      ),
    ],
    useCases: [
      ["Deploy a Laravel app with `root` pointing at `public/`.", "deploy កម្មវិធី Laravel ដែល `root` ចង្អុលទៅ `public/`។"],
      [
        "Absorb traffic bursts of an anonymous landing page with a 1-minute micro-cache.",
        "ស្រូបការផ្ទុះចរាចរណ៍នៃទំព័រ landing អនាមិកដោយ micro-cache 1 នាទី។",
      ],
    ],
    practices: [
      [
        "Set `cgi.fix_pathinfo=0` in `php.ini` and keep `try_files $uri =404` in the PHP location.",
        "កំណត់ `cgi.fix_pathinfo=0` ក្នុង `php.ini` ហើយទុក `try_files $uri =404` ក្នុង location PHP។",
      ],
      ["Run each site in its own FPM pool and user.", "ដំណើរការគេហទំព័រនីមួយៗក្នុង pool FPM និងអ្នកប្រើផ្ទាល់ខ្លួន។"],
      [
        "Keep `fastcgi_read_timeout` at or above PHP's `max_execution_time` only for endpoints that need it.",
        "ទុក `fastcgi_read_timeout` ស្មើ ឬលើស `max_execution_time` របស់ PHP សម្រាប់តែ endpoint ដែលត្រូវការ។",
      ],
    ],
    errors: [
      [
        ["`File not found.` (plain text page)", "`File not found.` (ទំព័រអក្សរធម្មតា)"],
        [
          "`SCRIPT_FILENAME` points to a file that does not exist: wrong `root`, or `try_files` missing.",
          "`SCRIPT_FILENAME` ចង្អុលទៅឯកសារដែលមិនមាន៖ `root` ខុស ឬខ្វះ `try_files`។",
        ],
        [
          "Check `root`, keep `$document_root$fastcgi_script_name`, run `ls` on the file as the FPM user.",
          "ពិនិត្យ `root` ទុក `$document_root$fastcgi_script_name` ដំណើរការ `ls` លើឯកសារជាអ្នកប្រើ FPM។",
        ],
      ],
      [
        [
          "`502 Bad Gateway`: `connect() to unix:/run/php/php8.3-fpm.sock failed (2: No such file or directory)`",
          "`502 Bad Gateway`: `connect() to unix:/run/php/php8.3-fpm.sock failed (2: No such file or directory)`",
        ],
        ["Wrong PHP version in the socket name or FPM is stopped.", "កំណែ PHP ខុសក្នុងឈ្មោះ socket ឬ FPM ឈប់។"],
        ["`ls /run/php/`; `sudo systemctl status php8.3-fpm`.", "`ls /run/php/`; `sudo systemctl status php8.3-fpm`។"],
      ],
      [
        ["`connect() ... failed (13: Permission denied)`", "`connect() ... failed (13: Permission denied)`"],
        ["The nginx user cannot access the socket.", "អ្នកប្រើ nginx មិនអាចចូល socket។"],
        [
          "Set `listen.owner`/`listen.group`/`listen.mode` in the pool to the nginx user.",
          "កំណត់ `listen.owner`/`listen.group`/`listen.mode` ក្នុង pool ទៅអ្នកប្រើ nginx។",
        ],
      ],
      [
        ["The browser downloads the `.php` file", "កម្មវិធីរុករកទាញយកឯកសារ `.php`"],
        [
          "The PHP location is not matched (typo, wrong order) so the file is served as static.",
          "location PHP មិនត្រូវនឹង (ចាប់ខុស លំដាប់ខុស) ដូច្នេះឯកសារត្រូវបានបម្រើជា static។",
        ],
        ["Test with the Location Matching Tester; fix the regex.", "សាកល្បងដោយ Location Matching Tester; ជួសជុល regex។"],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "Never run PHP from user-writable folders; keep `uploads` outside `root` where possible.",
        "កុំដំណើរការ PHP ពីថតដែលអ្នកប្រើសរសេរបានដាច់ខាត; ទុក `uploads` ក្រៅ `root` ពេលអាច។",
      ],
      ["`/fpm-status` and `/ping` reveal internals: restrict to localhost.", "`/fpm-status` និង `/ping` បង្ហាញផ្ទៃក្នុង៖ កំណត់ត្រឹម localhost។"],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [["PHP-FPM socket exists", "socket PHP-FPM មាន"], "ls -l /run/php/"],
      [
        ["PHP in uploads must be denied", "PHP ក្នុង uploads ត្រូវតែត្រូវបានទប់"],
        "curl -sS -o /dev/null -w '%{http_code}\\n' -H 'Host: example.com' http://127.0.0.1/uploads/test.php",
      ],
    ],
    checkConfig: true,
    links: [
      [["PHP-FPM manual", "ឯកសារ PHP-FPM"], "https://www.php.net/manual/en/install.fpm.php"],
      [["Module ngx_http_fastcgi_module", "Module ngx_http_fastcgi_module"], `${NGINX_ORG}http/ngx_http_fastcgi_module.html`],
      [
        ["nginx pitfalls: PHP", "nginx pitfalls: PHP"],
        "https://github.com/nginxinc/nginx-wiki/blob/master/source/start/topics/tutorials/config_pitfalls.rst",
      ],
    ],
    related: [
      "nginx-wordpress-nginx-generator",
      "nginx-file-upload-config-generator",
      "nginx-path-traversal-protection-generator",
      "nginx-location-matching-tester",
      "nginx-timeout-config-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Python
  {
    slug: "nginx-python-nginx-generator",
    overview: [
      "Reverse proxy for Django, Flask or FastAPI served by Gunicorn, uWSGI or Uvicorn: unix socket or TCP address, `/static/` and `/media/` from disk, upload size, read timeout and optional WebSocket for Django Channels or FastAPI.",
      "reverse proxy សម្រាប់ Django, Flask ឬ FastAPI ដែលបម្រើដោយ Gunicorn, uWSGI ឬ Uvicorn៖ unix socket ឬអាសយដ្ឋាន TCP `/static/` និង `/media/` ពីថាស ទំហំ upload read timeout និង WebSocket សម្រាប់ Django Channels ឬ FastAPI ជាជម្រើស។",
    ],
    purpose: [
      "Python app servers are not meant to face the internet or serve static files. nginx buffers slow clients (protecting workers), serves static and media files directly and passes the right headers, so Gunicorn needs fewer workers.",
      "ម៉ាស៊ីនមេកម្មវិធី Python មិនមានគោលបំណងប្រឈមមុខនឹងអ៊ីនធឺណិត ឬបម្រើឯកសារ static ទេ។ nginx buffer client យឺត (ការពារ worker) បម្រើឯកសារ static និង media ដោយផ្ទាល់ ហើយបញ្ជូន header ត្រឹមត្រូវ ដូច្នេះ Gunicorn ត្រូវការ worker តិចជាង។",
    ],
    whenToUse: [
      "Use it after `collectstatic` (Django) or when a Flask/FastAPI app runs under Gunicorn/Uvicorn, systemd and a unix socket.",
      "ប្រើក្រោយ `collectstatic` (Django) ឬពេលកម្មវិធី Flask/FastAPI ដំណើរការក្រោម Gunicorn/Uvicorn systemd និង unix socket។",
    ],
    steps: [
      [
        "Pick `gunicorn` (HTTP over proxy) or `uwsgi` (the `uwsgi` protocol with `uwsgi_pass`).",
        "ជ្រើស `gunicorn` (HTTP តាម proxy) ឬ `uwsgi` (protocol `uwsgi` ជាមួយ `uwsgi_pass`)។",
      ],
      ["Enter the address: `unix:/run/gunicorn.sock` or `127.0.0.1:8000`.", "បញ្ចូលអាសយដ្ឋាន៖ `unix:/run/gunicorn.sock` ឬ `127.0.0.1:8000`។"],
      [
        "Set the folders and URLs of `STATIC_ROOT` / `MEDIA_ROOT`, upload size and timeout, then copy, test, reload.",
        "កំណត់ថត និង URL នៃ `STATIC_ROOT` / `MEDIA_ROOT` ទំហំ upload និង timeout បន្ទាប់មកចម្លង សាកល្បង reload។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      [
        "mode",
        [
          "`gunicorn`: `proxy_pass` to an HTTP server. `uwsgi`: `uwsgi_pass` with `include uwsgi_params`.",
          "`gunicorn`៖ `proxy_pass` ទៅម៉ាស៊ីនមេ HTTP។ `uwsgi`៖ `uwsgi_pass` ជាមួយ `include uwsgi_params`។",
        ],
        "gunicorn",
        ["gunicorn", "uwsgi"],
      ],
      [
        "address",
        [
          "Application address (unix socket path with `unix:` or `host:port`).",
          "អាសយដ្ឋានកម្មវិធី (path unix socket ជាមួយ `unix:` ឬ `host:port`)។",
        ],
        "unix:/run/gunicorn.sock",
      ],
      ["staticUrl", ["URL prefix of static files (`STATIC_URL`).", "prefix URL នៃឯកសារ static (`STATIC_URL`)។"], "/static/"],
      [
        "staticRoot",
        ["Folder `STATIC_ROOT` served with `alias`; empty = none.", "ថត `STATIC_ROOT` ដែលបម្រើដោយ `alias`; ទទេ = គ្មាន។"],
        "/var/www/app/static/",
      ],
      ["mediaUrl", ["URL prefix of user uploads (`MEDIA_URL`).", "prefix URL នៃ upload របស់អ្នកប្រើ (`MEDIA_URL`)។"], "/media/"],
      [
        "mediaRoot",
        ["Folder `MEDIA_ROOT` served with `alias`; empty = none.", "ថត `MEDIA_ROOT` ដែលបម្រើដោយ `alias`; ទទេ = គ្មាន។"],
        "/var/www/app/media/",
      ],
      ["maxBody", ["`client_max_body_size`.", "`client_max_body_size`។"], "20m"],
      [
        "readTimeout",
        [
          "`proxy_read_timeout` / `uwsgi_read_timeout`; keep equal to Gunicorn's `--timeout`.",
          "`proxy_read_timeout` / `uwsgi_read_timeout`; ទុកឲ្យស្មើ `--timeout` របស់ Gunicorn។",
        ],
        "60s",
      ],
      [
        "websocket",
        ["Adds `Upgrade`/`Connection` headers (Channels, Uvicorn).", "បន្ថែម header `Upgrade`/`Connection` (Channels, Uvicorn)។"],
        "false",
      ],
    ],
    directives: [...SITE_DIRECTIVES, "upstream", "proxy_pass", "uwsgi_pass", "alias", "client_max_body_size", "expires"],
    basic: [
      ex(
        ["Django + Gunicorn on a unix socket", "Django + Gunicorn លើ unix socket"],
        `upstream python_app {
    server unix:/run/gunicorn.sock;
}

server {
    listen 80;
    server_name example.com www.example.com;
    client_max_body_size 20m;

    location /static/ {
        alias /var/www/app/static/;
        expires 30d;
        access_log off;
    }

    location /media/ {
        alias /var/www/app/media/;
        expires 30d;
        access_log off;
    }

    location / {
        proxy_pass http://python_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}`,
        {
          description: [
            'For Django set `SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")` so `request.is_secure()` is true behind nginx.',
            'សម្រាប់ Django កំណត់ `SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")` ដើម្បីឲ្យ `request.is_secure()` ពិតក្រោយ nginx។',
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["uWSGI protocol", "protocol uWSGI"],
        `server {
    listen 80;
    server_name example.com;

    location /static/ {
        alias /var/www/app/static/;
    }

    location / {
        include uwsgi_params;
        uwsgi_pass unix:/run/uwsgi/app.sock;
        uwsgi_read_timeout 60s;
    }
}`,
        {
          description: [
            "The `uwsgi_params` file ships with nginx packages in `/etc/nginx/`.",
            "ឯកសារ `uwsgi_params` មកជាមួយកញ្ចប់ nginx ក្នុង `/etc/nginx/`។",
          ],
        },
      ),
      ex(
        ["systemd unit for Gunicorn with the socket", "unit systemd សម្រាប់ Gunicorn ជាមួយ socket"],
        `[Unit]
Description=gunicorn daemon
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/var/www/app
RuntimeDirectory=gunicorn
ExecStart=/var/www/app/venv/bin/gunicorn --workers 3 --bind unix:/run/gunicorn/gunicorn.sock config.wsgi:application

[Install]
WantedBy=multi-user.target`,
        {
          lang: "code",
          description: [
            "`RuntimeDirectory=gunicorn` creates `/run/gunicorn` owned by the service user; adapt the `address` option to `unix:/run/gunicorn/gunicorn.sock`.",
            "`RuntimeDirectory=gunicorn` បង្កើត `/run/gunicorn` ដែលជាកម្មសិទ្ធិរបស់អ្នកប្រើ service; ផ្គូផ្គងជម្រើស `address` ទៅ `unix:/run/gunicorn/gunicorn.sock`។",
          ],
        },
      ),
    ],
    useCases: [
      ["Deploy Django with `collectstatic` and a protected media folder.", "deploy Django ជាមួយ `collectstatic` និងថត media ដែលការពារ។"],
      ["Serve FastAPI under Uvicorn workers with WebSocket.", "បម្រើ FastAPI ក្រោម Uvicorn worker ជាមួយ WebSocket។"],
    ],
    practices: [
      [
        "Use a unix socket on the same host: no port to expose, slightly faster.",
        "ប្រើ unix socket លើម៉ាស៊ីនតែមួយ៖ គ្មាន port ត្រូវបង្ហាញ លឿនជាងបន្តិច។",
      ],
      [
        "Gunicorn workers: `2 x CPU + 1`; behind nginx, `--timeout` of 30-60 s is enough.",
        "worker របស់ Gunicorn៖ `2 x CPU + 1`; ក្រោយ nginx `--timeout` 30-60 s គ្រប់គ្រាន់។",
      ],
      [
        "Never serve `MEDIA_ROOT` files that are private through `alias`: use `internal` + `X-Accel-Redirect`.",
        "កុំបម្រើឯកសារ `MEDIA_ROOT` ឯកជនតាម `alias`៖ ប្រើ `internal` + `X-Accel-Redirect`។",
      ],
    ],
    errors: [
      [
        [
          "`502 Bad Gateway`: `connect() to unix:/run/gunicorn.sock failed (13: Permission denied)`",
          "`502 Bad Gateway`: `connect() to unix:/run/gunicorn.sock failed (13: Permission denied)`",
        ],
        ["The socket is owned by another user/group.", "socket ជាកម្មសិទ្ធិរបស់អ្នកប្រើ/ក្រុមផ្សេង។"],
        [
          "Run Gunicorn as `www-data` (or the nginx user) or set `--umask 007` and a shared group.",
          "ដំណើរការ Gunicorn ជា `www-data` (ឬអ្នកប្រើ nginx) ឬកំណត់ `--umask 007` និងក្រុមរួម។",
        ],
      ],
      [
        ["Static files `404` or the Django admin has no CSS", "ឯកសារ static `404` ឬ Django admin គ្មាន CSS"],
        [
          "`collectstatic` was not run, or `alias` path does not match `STATIC_ROOT`.",
          "`collectstatic` មិនបានដំណើរការ ឬ path `alias` មិនត្រូវនឹង `STATIC_ROOT`។",
        ],
        [
          "Run `python manage.py collectstatic`; `alias` must end with `/` like the location.",
          "ដំណើរការ `python manage.py collectstatic`; `alias` ត្រូវបញ្ចប់ដោយ `/` ដូច location។",
        ],
      ],
      [
        ["`400 Bad Request` (Invalid HTTP_HOST header)", "`400 Bad Request` (Invalid HTTP_HOST header)"],
        [
          "Django `ALLOWED_HOSTS` lacks the domain, or `Host` is not forwarded.",
          "`ALLOWED_HOSTS` របស់ Django ខ្វះដែន ឬ `Host` មិនត្រូវបានបញ្ជូនបន្ត។",
        ],
        ["Add the domain; keep `proxy_set_header Host $host;`.", "បន្ថែមដែន; ទុក `proxy_set_header Host $host;`។"],
      ],
      [
        ["Login loops behind HTTPS", "ការចូលគណនីវិលជុំក្រោយ HTTPS"],
        ["The app does not know the original scheme.", "កម្មវិធីមិនដឹង scheme ដើម។"],
        [
          "Forward `X-Forwarded-Proto` and configure `SECURE_PROXY_SSL_HEADER` (Django) or `ProxyFix` (Flask).",
          "បញ្ជូនបន្ត `X-Forwarded-Proto` ហើយកំណត់ `SECURE_PROXY_SSL_HEADER` (Django) ឬ `ProxyFix` (Flask)។",
        ],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      ["Run with `DEBUG=False`; the debug page shows settings and code.", "ដំណើរការជាមួយ `DEBUG=False`; ទំព័រ debug បង្ហាញការកំណត់ និងកូដ។"],
      [
        "The socket file permissions are the access control to the app: keep them to the nginx user only.",
        "សិទ្ធិឯកសារ socket ជាការគ្រប់គ្រងការចូលទៅកម្មវិធី៖ ទុកឲ្យអ្នកប្រើ nginx តែប៉ុណ្ណោះ។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [["Socket exists and who owns it", "socket មាន និងអ្នកណាជាម្ចាស់"], "ls -l /run/gunicorn.sock"],
      [["Gunicorn status", "ស្ថានភាព Gunicorn"], "sudo systemctl status gunicorn"],
    ],
    checkConfig: true,
    links: [
      [
        ["Django: deployment checklist", "Django: deployment checklist"],
        "https://docs.djangoproject.com/en/stable/howto/deployment/checklist/",
      ],
      [["Module ngx_http_uwsgi_module", "Module ngx_http_uwsgi_module"], `${NGINX_ORG}http/ngx_http_uwsgi_module.html`],
    ],
    related: [
      "nginx-reverse-proxy-generator",
      "nginx-websocket-proxy-generator",
      "nginx-request-size-limit-generator",
      "nginx-timeout-config-generator",
      "nginx-nodejs-nginx-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ WordPress
  {
    slug: "nginx-wordpress-nginx-generator",
    overview: [
      "A hardened WordPress server block: front controller (`/index.php?$args`), PHP-FPM, optional subdirectory multisite, FastCGI page cache that skips logged-in users, carts, POST and admin, rate limit on `wp-login.php`, blocked `xmlrpc.php`, PHP denied in `wp-content/uploads` and sensitive files denied.",
      "server block WordPress ដែលពង្រឹង៖ front controller (`/index.php?$args`) PHP-FPM multisite subdirectory ជាជម្រើស FastCGI page cache ដែលរំលងអ្នកប្រើដែលបានចូល រទេះ POST និងផ្ទាំងគ្រប់គ្រង កំណត់អត្រាលើ `wp-login.php` `xmlrpc.php` ត្រូវបានទប់ PHP ត្រូវបានទប់ក្នុង `wp-content/uploads` និងឯកសារដែលរសើបត្រូវបានទប់។",
    ],
    purpose: [
      "WordPress sites are the most attacked on the web: login brute force, `xmlrpc.php` amplification, PHP shells in uploads. nginx stops most of that before PHP starts, and the page cache lets a small VPS survive traffic peaks.",
      "គេហទំព័រ WordPress ត្រូវបានវាយប្រហារច្រើនបំផុតលើវែប៖ brute force ការចូលគណនី ការពង្រីក `xmlrpc.php` PHP shell ក្នុង uploads។ nginx បញ្ឈប់ភាគច្រើនមុន PHP ចាប់ផ្តើម ហើយ page cache ឲ្យ VPS តូចរួចផុតពីចំណុចកំពូលចរាចរណ៍។",
    ],
    whenToUse: [
      "Use it for a WordPress or WooCommerce site on nginx + PHP-FPM; combine with a caching plugin that sends purge requests only if you adapt the cache to it.",
      "ប្រើសម្រាប់គេហទំព័រ WordPress ឬ WooCommerce លើ nginx + PHP-FPM; ផ្សំជាមួយ plugin cache ដែលផ្ញើសំណើ purge តែបើអ្នកសម្របសម្រួល cache ទៅវា។",
    ],
    steps: [
      ["Set `root` to the WordPress folder and the PHP-FPM socket.", "កំណត់ `root` ទៅថត WordPress និង socket PHP-FPM។"],
      [
        "Keep cache, `xmlrpc.php` block, login rate limit and uploads protection on; enable multisite only for subdirectory networks.",
        "ទុក cache ការទប់ `xmlrpc.php` ការកំណត់អត្រាចូលគណនី និងការការពារ uploads បើក; បើក multisite តែសម្រាប់បណ្តាញ subdirectory។",
      ],
      [
        "Set `maxBody` to your `upload_max_filesize`, copy, test, reload, then check a logged-in session is not cached.",
        "កំណត់ `maxBody` ទៅ `upload_max_filesize` របស់អ្នក ចម្លង សាកល្បង reload បន្ទាប់មកពិនិត្យថា session ដែលបានចូលមិនត្រូវបាន cache។",
      ],
    ],
    common: SITE_COMMON,
    options: [
      ...SITE_OPTS,
      ["root", ["WordPress folder (contains `wp-config.php`).", "ថត WordPress (មាន `wp-config.php`)។"], "/var/www/wordpress"],
      [
        "socket",
        ["PHP-FPM socket or address for `fastcgi_pass`.", "socket ឬអាសយដ្ឋាន PHP-FPM សម្រាប់ `fastcgi_pass`។"],
        "unix:/run/php/php8.3-fpm.sock",
      ],
      [
        "multisite",
        [
          "Adds the subdirectory multisite rewrites (`/wp-admin` redirect, `wp-includes`, `wp-content` paths).",
          "បន្ថែម rewrite multisite subdirectory (redirect `/wp-admin` path `wp-includes`, `wp-content`)។",
        ],
        "false",
      ],
      [
        "cache",
        [
          "FastCGI cache (`fastcgi_cache_path`, `$skip_cache` rules): skips POST, query strings, `wp-admin`, `wp-login.php`, `wp-json`, carts and cookies of logged-in users.",
          "FastCGI cache (`fastcgi_cache_path` ច្បាប់ `$skip_cache`)៖ រំលង POST query string `wp-admin`, `wp-login.php`, `wp-json` រទេះ និង cookie របស់អ្នកប្រើដែលបានចូល។",
        ],
        "true",
      ],
      [
        "blockXmlrpc",
        [
          "`location = /xmlrpc.php { deny all; }` (disable only if you use Jetpack or the mobile app that needs it).",
          "`location = /xmlrpc.php { deny all; }` (បិទតែបើអ្នកប្រើ Jetpack ឬកម្មវិធីទូរស័ព្ទដែលត្រូវការវា)។",
        ],
        "true",
      ],
      [
        "limitLogin",
        [
          "`limit_req_zone ... rate=1r/s` and `limit_req zone=wplogin burst=5 nodelay` on `/wp-login.php`.",
          "`limit_req_zone ... rate=1r/s` និង `limit_req zone=wplogin burst=5 nodelay` លើ `/wp-login.php`។",
        ],
        "true",
      ],
      [
        "blockUploadsPhp",
        ["`location ~* ^/wp-content/uploads/.*\\.php$ { deny all; }`.", "`location ~* ^/wp-content/uploads/.*\\.php$ { deny all; }`។"],
        "true",
      ],
      ["maxBody", ["`client_max_body_size` (media uploads).", "`client_max_body_size` (upload media)។"], "64m"],
    ],
    directives: [
      ...SITE_DIRECTIVES,
      "fastcgi_pass",
      "fastcgi_cache",
      "limit_req_zone",
      "limit_req",
      "map",
      "set",
      "if",
      "deny",
      "client_max_body_size",
    ],
    basic: [
      ex(
        ["WordPress with cache, login limit and PHP block in uploads", "WordPress ជាមួយ cache ដែនកំណត់ការចូលគណនី និងការទប់ PHP ក្នុង uploads"],
        `fastcgi_cache_path /var/cache/nginx/wordpress levels=1:2 keys_zone=WORDPRESS:20m max_size=512m inactive=60m;
fastcgi_cache_key "$scheme$request_method$host$request_uri";

map $http_cookie $skip_cache {
    default 0;
    "~*(wordpress_logged_in|comment_author|woocommerce_items_in_cart|wp-postpass)" 1;
}

limit_req_zone $binary_remote_addr zone=wplogin:10m rate=1r/s;

server {
    listen 80;
    server_name example.com www.example.com;
    client_max_body_size 64m;
    root /var/www/wordpress;
    index index.php index.html;

    location = /xmlrpc.php {
        deny all;
    }

    location ~* ^/wp-content/uploads/.*\\.php$ {
        deny all;
    }

    location = /wp-login.php {
        limit_req zone=wplogin burst=5 nodelay;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }

    location / {
        try_files $uri $uri/ /index.php?$args;
    }

    location ~ \\.php$ {
        try_files $uri =404;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_cache WORDPRESS;
        fastcgi_cache_valid 200 301 302 60m;
        fastcgi_cache_bypass $skip_cache $http_cookie;
        fastcgi_no_cache $skip_cache;
        add_header X-FastCGI-Cache $upstream_cache_status;
    }
}`,
        {
          description: [
            "The complete generated file also skips the cache for POST, query strings and admin URLs with `set $skip_cache` rules.",
            "ឯកសារដែលបង្កើតពេញលេញក៏រំលង cache សម្រាប់ POST query string និង URL ផ្ទាំងគ្រប់គ្រង ដោយច្បាប់ `set $skip_cache`។",
          ],
          output:
            "$ curl -sSI https://example.com/ | grep -i x-fastcgi-cache\nx-fastcgi-cache: MISS\n(second request)\nx-fastcgi-cache: HIT",
        },
      ),
    ],
    advanced: [
      ex(
        ["Multisite (subdirectory) rules", "ច្បាប់ multisite (subdirectory)"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/wordpress;
    index index.php;

    if (!-e $request_filename) {
        rewrite /wp-admin$ $scheme://$host$request_uri/ permanent;
        rewrite ^(/[^/]+)?(/wp-.*) $2 last;
        rewrite ^(/[^/]+)?(/.*\\.php) $2 last;
    }

    location / {
        try_files $uri $uri/ /index.php?$args;
    }

    location ~ \\.php$ {
        try_files $uri =404;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }
}`,
        {
          description: [
            "This follows the WordPress.org subdirectory multisite recipe. Subdomain multisite needs `server_name .example.com` and a wildcard certificate.",
            "នេះតាមរូបមន្ត multisite subdirectory របស់ WordPress.org។ multisite subdomain ត្រូវការ `server_name .example.com` និង certificate wildcard។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Keep a WooCommerce shop fast: cached catalogue pages, cart and checkout never cached.",
        "ធ្វើឲ្យហាង WooCommerce លឿន៖ ទំព័រកាតាឡុក cache រទេះ និង checkout មិនដែល cache។",
      ],
      ["Stop `wp-login.php` brute-force bots with one rule.", "បញ្ឈប់ bot brute-force `wp-login.php` ដោយច្បាប់មួយ។"],
    ],
    practices: [
      [
        "Purge the cache after publishing (`rm -rf /var/cache/nginx/wordpress/*` or a purge plugin).",
        "សម្អាត cache ក្រោយផ្សព្វផ្សាយ (`rm -rf /var/cache/nginx/wordpress/*` ឬ plugin purge)។",
      ],
      ["Protect `wp-admin` with a second factor or an IP allow-list as well.", "ការពារ `wp-admin` ដោយកត្តាទីពីរ ឬបញ្ជីអនុញ្ញាត IP ផងដែរ។"],
      [
        "Keep WordPress, themes and plugins updated: nginx cannot fix a vulnerable plugin.",
        "ធ្វើបច្ចុប្បន្នភាព WordPress theme និង plugin៖ nginx មិនអាចជួសជុល plugin ដែលងាយរងគ្រោះទេ។",
      ],
    ],
    errors: [
      [
        ["Logged-in users see cached pages of others", "អ្នកប្រើដែលបានចូលឃើញទំព័រ cache របស់អ្នកដទៃ"],
        ["The `$skip_cache` rules do not cover your plugin's cookie.", "ច្បាប់ `$skip_cache` មិនគ្របដណ្តប់ cookie របស់ plugin របស់អ្នក។"],
        [
          "Add the cookie name to the `map`; test with a logged-in browser and `X-FastCGI-Cache`.",
          "បន្ថែមឈ្មោះ cookie ទៅ `map`; សាកល្បងជាមួយកម្មវិធីរុករកដែលបានចូល និង `X-FastCGI-Cache`។",
        ],
      ],
      [
        ["`Error establishing a database connection` after enabling", "`Error establishing a database connection` ក្រោយបើក"],
        [
          "Not nginx: MySQL is down or `wp-config.php` credentials changed.",
          "មិនមែន nginx៖ MySQL ដាច់ ឬ credential `wp-config.php` ផ្លាស់ប្តូរ។",
        ],
        ["Check MySQL and `wp-config.php`.", "ពិនិត្យ MySQL និង `wp-config.php`។"],
      ],
      [
        ["Permalinks give `404`", "permalink ផ្តល់ `404`"],
        ["`try_files` fallback to `/index.php?$args` is missing.", "ខ្វះ fallback `try_files` ទៅ `/index.php?$args`។"],
        ["Use the generated `location /` block.", "ប្រើ block `location /` ដែលបង្កើត។"],
      ],
      [
        ["`413` when uploading a theme or media", "`413` ពេល upload theme ឬ media"],
        ["`client_max_body_size` is smaller than the file.", "`client_max_body_size` តូចជាងឯកសារ។"],
        [
          "Raise `maxBody` and PHP's `upload_max_filesize` and `post_max_size`.",
          "បង្កើន `maxBody` និង `upload_max_filesize` និង `post_max_size` របស់ PHP។",
        ],
      ],
    ],
    security: [
      ...SITE_SECURITY,
      [
        "Block `wp-config.php`, `readme.html` and `license.txt` (the generator does), disable file editing with `define('DISALLOW_FILE_EDIT', true);`.",
        "ទប់ `wp-config.php`, `readme.html` និង `license.txt` (ឧបករណ៍បង្កើតធ្វើ) បិទការកែឯកសារដោយ `define('DISALLOW_FILE_EDIT', true);`។",
      ],
      ["Blocking `xmlrpc.php` removes a DDoS amplification and brute-force path.", "ការទប់ `xmlrpc.php` លុបផ្លូវពង្រីក DDoS និង brute-force។"],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      ...(SITE_VERIFY() ?? []),
      [
        ["xmlrpc must be refused", "xmlrpc ត្រូវតែត្រូវបានបដិសេធ"],
        "curl -sS -o /dev/null -w '%{http_code}\\n' -H 'Host: example.com' http://127.0.0.1/xmlrpc.php",
      ],
      [
        ["Cache header on the home page", "header cache លើទំព័រដើម"],
        "curl -sSI -H 'Host: example.com' http://127.0.0.1/ | grep -i x-fastcgi-cache",
      ],
    ],
    checkConfig: true,
    links: [
      [["WordPress: nginx", "WordPress: nginx"], "https://developer.wordpress.org/advanced-administration/server/web-server/nginx/"],
      [
        ["Module ngx_http_fastcgi_module (cache)", "Module ngx_http_fastcgi_module (cache)"],
        `${NGINX_ORG}http/ngx_http_fastcgi_module.html#fastcgi_cache`,
      ],
    ],
    related: [
      "nginx-php-nginx-generator",
      "nginx-rate-limit-generator",
      "nginx-security-hardening-generator",
      "nginx-proxy-cache-generator",
      "nginx-basic-authentication-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ PostgreSQL TCP proxy
  {
    slug: "nginx-postgresql-tcp-proxy-generator",
    overview: [
      "Generates a `stream {}` TCP proxy for PostgreSQL: upstream with balancing (`round_robin`, `least_conn`, `hash`), backup server, mandatory client allow-list, connection and idle timeouts, TCP keep-alive, per-IP connection limit, access log and an optional TLS block.",
      "បង្កើត proxy TCP `stream {}` សម្រាប់ PostgreSQL៖ upstream ជាមួយការបែងចែក (`round_robin`, `least_conn`, `hash`) ម៉ាស៊ីន backup បញ្ជីអនុញ្ញាត client ដែលចាំបាច់ timeout ការតភ្ជាប់ និង idle TCP keep-alive ដែនកំណត់ការតភ្ជាប់ក្នុងមួយ IP access log និង block TLS ជាជម្រើស។",
    ],
    purpose: [
      "A single entry point for databases lets clients keep one address while you move or fail over servers, and the allow-list decides who may even open a TCP connection. nginx knows nothing about SQL: it distributes connections, not queries, so it is not a replacement for PgBouncer or Patroni.",
      "ចំណុចចូលតែមួយសម្រាប់ database ឲ្យ client រក្សាអាសយដ្ឋានតែមួយ ខណៈអ្នកផ្លាស់ទី ឬ failover ម៉ាស៊ីនមេ ហើយបញ្ជីអនុញ្ញាតសម្រេចថាអ្នកណាអាចបើកការតភ្ជាប់ TCP។ nginx មិនដឹងអ្វីអំពី SQL៖ វាបែងចែកការតភ្ជាប់ មិនមែន query ទេ ដូច្នេះវាមិនជំនួស PgBouncer ឬ Patroni ទេ។",
    ],
    whenToUse: [
      "Use it for a private network entry to read replicas or a primary with a standby (`backup`), or to hide database hosts from application config. For pooling use PgBouncer.",
      "ប្រើសម្រាប់ចំណុចចូលបណ្តាញឯកជនទៅ read replica ឬ primary ជាមួយ standby (`backup`) ឬដើម្បីលាក់ម៉ាស៊ីន database ពីការកំណត់កម្មវិធី។ សម្រាប់ pooling ប្រើ PgBouncer។",
    ],
    steps: [
      [
        "Enter the listen port and the PostgreSQL servers, one per line (`10.0.0.31:5432`, `... backup`).",
        "បញ្ចូល port ស្តាប់ និងម៉ាស៊ីន PostgreSQL មួយក្នុងមួយបន្ទាត់ (`10.0.0.31:5432` `... backup`)។",
      ],
      [
        "Fill the allow-list with the application networks: it is required, the config ends with `deny all;`.",
        "បំពេញបញ្ជីអនុញ្ញាតជាមួយបណ្តាញកម្មវិធី៖ វាចាំបាច់ config បញ្ចប់ដោយ `deny all;`។",
      ],
      [
        "Place the block at the top level of `nginx.conf` (not in `http {}`), check that the `stream` module is present, test and reload.",
        "ដាក់ block នៅកម្រិតកំពូលនៃ `nginx.conf` (មិនមែនក្នុង `http {}`) ពិនិត្យថា module `stream` មាន សាកល្បង និង reload។",
      ],
      ["Connect with `psql -h <nginx> -p 5432` and check the log.", "តភ្ជាប់ជាមួយ `psql -h <nginx> -p 5432` ហើយពិនិត្យ log។"],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      [
        "port",
        ["Listen port of nginx (`5432` keeps client settings unchanged).", "port ស្តាប់របស់ nginx (`5432` រក្សាការកំណត់ client មិនផ្លាស់ប្តូរ)។"],
        "5432",
        ["1-65535"],
      ],
      [
        "servers",
        [
          "PostgreSQL servers, one per line: `host:port [weight=N] [backup]`.",
          "ម៉ាស៊ីន PostgreSQL មួយក្នុងមួយបន្ទាត់៖ `host:port [weight=N] [backup]`។",
        ],
        "10.0.0.31:5432\n10.0.0.32:5432 backup",
      ],
      [
        "method",
        [
          "`round_robin`, `least_conn` or `hash $remote_addr consistent` (same client to the same server).",
          "`round_robin`, `least_conn` ឬ `hash $remote_addr consistent` (client ដូចគ្នាទៅម៉ាស៊ីនដូចគ្នា)។",
        ],
        "least_conn",
        ["round_robin", "least_conn", "hash"],
      ],
      [
        "allow",
        [
          "Allowed client networks, one per line (`allow` rules); everything else is refused with `deny all;`. Required.",
          "បណ្តាញ client ដែលអនុញ្ញាត មួយក្នុងមួយបន្ទាត់ (ច្បាប់ `allow`); អ្វីផ្សេងត្រូវបានបដិសេធដោយ `deny all;`។ ចាំបាច់។",
        ],
        "10.0.0.0/8\n192.168.0.0/16",
      ],
      ["connectTimeout", ["`proxy_connect_timeout` to the database.", "`proxy_connect_timeout` ទៅ database។"], "5s"],
      [
        "proxyTimeout",
        [
          "`proxy_timeout`: how long an idle connection stays open (default 10 minutes in nginx; 1 hour here for long sessions).",
          "`proxy_timeout`៖ រយៈពេលដែលការតភ្ជាប់ idle នៅបើក (លំនាំដើម 10 នាទីក្នុង nginx; 1 ម៉ោងនៅទីនេះសម្រាប់ session វែង)។",
        ],
        "1h",
      ],
      [
        "tcpKeepalive",
        [
          "`so_keepalive=on` on the listener and `proxy_socket_keepalive on;` towards the database to detect dead peers.",
          "`so_keepalive=on` លើ listener និង `proxy_socket_keepalive on;` ទៅ database ដើម្បីរកឃើញ peer ដែលស្លាប់។",
        ],
        "true",
      ],
      [
        "maxConnections",
        [
          "`limit_conn` per client IP (0 = unlimited; keep below `max_connections` of PostgreSQL).",
          "`limit_conn` ក្នុងមួយ IP របស់ client (0 = គ្មានដែនកំណត់; ទុកក្រោម `max_connections` របស់ PostgreSQL)។",
        ],
        "50",
        ["0-100000"],
      ],
      [
        "terminateTls",
        [
          "Adds `listen ... ssl` with `ssl_certificate` on the stream listener. PostgreSQL negotiates TLS inside its protocol (SSLRequest), so ordinary clients cannot use it; leave off unless clients connect with direct TLS (`sslnegotiation=direct`).",
          "បន្ថែម `listen ... ssl` ជាមួយ `ssl_certificate` លើ listener stream។ PostgreSQL ចរចា TLS ក្នុង protocol របស់វា (SSLRequest) ដូច្នេះ client ធម្មតាមិនអាចប្រើបានទេ; ទុកបិទ លុះត្រាតែ client តភ្ជាប់ដោយ TLS ផ្ទាល់ (`sslnegotiation=direct`)។",
        ],
        "false",
      ],
      ["certPath", ["Certificate used when `terminateTls` is on.", "certificate ដែលប្រើពេល `terminateTls` បើក។"], "/etc/nginx/ssl/db.crt"],
      [
        "keyPath",
        [
          "Private key used when `terminateTls` is on; keep it readable by root only.",
          "private key ដែលប្រើពេល `terminateTls` បើក; ទុកឲ្យ root អានបានតែប៉ុណ្ណោះ។",
        ],
        "/etc/nginx/ssl/db.key",
      ],
      [
        "log",
        [
          "Writes `/var/log/nginx/postgres-access.log` with address, time, status, bytes and session time.",
          "សរសេរ `/var/log/nginx/postgres-access.log` ជាមួយអាសយដ្ឋាន ពេលវេលា status byte និងពេល session។",
        ],
        "true",
      ],
    ],
    directives: [
      "stream",
      "upstream",
      "least_conn",
      "hash",
      "allow",
      "deny",
      "limit_conn_zone",
      "limit_conn",
      "proxy_pass",
      "proxy_connect_timeout",
      "proxy_timeout",
    ],
    basic: [
      ex(
        ["Primary with standby, private networks only", "primary ជាមួយ standby បណ្តាញឯកជនតែប៉ុណ្ណោះ"],
        `events {}

stream {
    log_format pg '$remote_addr [$time_local] $protocol $status $bytes_sent $bytes_received $session_time "$upstream_addr"';
    limit_conn_zone $binary_remote_addr zone=pg_conn:10m;

    upstream postgres {
        least_conn;
        server 10.0.0.31:5432;
        server 10.0.0.32:5432 backup;
    }

    server {
        listen 5432 so_keepalive=on;
        allow 10.0.0.0/8;
        allow 192.168.0.0/16;
        deny all;
        limit_conn pg_conn 50;
        access_log /var/log/nginx/postgres-access.log pg;
        proxy_pass postgres;
        proxy_connect_timeout 5s;
        proxy_timeout 1h;
        proxy_socket_keepalive on;
    }
}`,
        {
          description: [
            "The generated file contains only the `stream {}` block; the `events {}` line is added here because a full test needs it (the `full` output includes it).",
            "ឯកសារដែលបង្កើតមានតែ block `stream {}`; បន្ទាត់ `events {}` ត្រូវបានបន្ថែមនៅទីនេះព្រោះការសាកល្បងពេញត្រូវការវា (output `full` រួមបញ្ចូលវា)។",
          ],
          output:
            "$ psql -h 10.0.0.5 -p 5432 -U app -d appdb -c 'select inet_server_addr()'\n inet_server_addr\n------------------\n 10.0.0.31",
        },
      ),
    ],
    advanced: [
      ex(
        ["Sticky by client address and a read-replica pool on another port", "ជាប់តាមអាសយដ្ឋាន client និង read-replica pool លើ port ផ្សេង"],
        `events {}

stream {
    upstream pg_primary {
        server 10.0.0.31:5432;
        server 10.0.0.32:5432 backup;
    }

    upstream pg_replicas {
        hash $remote_addr consistent;
        server 10.0.0.41:5432;
        server 10.0.0.42:5432;
    }

    server {
        listen 5432;
        allow 10.0.0.0/8;
        deny all;
        proxy_pass pg_primary;
    }

    server {
        listen 5433;
        allow 10.0.0.0/8;
        deny all;
        proxy_pass pg_replicas;
    }
}`,
        {
          description: [
            "nginx cannot tell writers from readers: send write traffic only to the primary port.",
            "nginx មិនអាចប្រាប់អ្នកសរសេរពីអ្នកអានបានទេ៖ ផ្ញើចរាចរណ៍សរសេរទៅ port primary តែប៉ុណ្ណោះ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Give applications one stable database address while the primary is moved.",
        "ផ្តល់កម្មវិធីអាសយដ្ឋាន database ថេរតែមួយ ខណៈ primary ត្រូវបានផ្លាស់ទី។",
      ],
      ["Spread read connections over replicas.", "ចែកការតភ្ជាប់អានលើ replica។"],
    ],
    practices: [
      [
        "Never expose the proxy port to the internet; allow only application subnets and firewall it too.",
        "កុំបង្ហាញ port proxy ទៅអ៊ីនធឺណិតដាច់ខាត; អនុញ្ញាតតែ subnet កម្មវិធី ហើយ firewall វាផងដែរ។",
      ],
      [
        "Make failover decisions with a tool that understands replication (Patroni, repmgr); `backup` is only a hint.",
        "សម្រេចចិត្ត failover ដោយឧបករណ៍ដែលយល់ replication (Patroni, repmgr); `backup` គ្រាន់តែជាតម្រុយ។",
      ],
      [
        "Align `proxy_timeout` with PostgreSQL's `tcp_keepalives_*` so idle pools are not cut.",
        "ផ្គូផ្គង `proxy_timeout` ជាមួយ `tcp_keepalives_*` របស់ PostgreSQL ដើម្បីកុំឲ្យ pool idle ត្រូវបានកាត់។",
      ],
    ],
    errors: [
      [
        ['`unknown directive "stream"`', '`unknown directive "stream"`'],
        [
          "nginx was built without `--with-stream` (some distribution packages ship it as a dynamic module).",
          "nginx ត្រូវបាន build ដោយគ្មាន `--with-stream` (កញ្ចប់ distribution ខ្លះដាក់វាជា module ថាមវន្ត)។",
        ],
        [
          "Install `libnginx-mod-stream` or add `load_module modules/ngx_stream_module.so;` at the top of `nginx.conf`.",
          "ដំឡើង `libnginx-mod-stream` ឬបន្ថែម `load_module modules/ngx_stream_module.so;` នៅខាងលើ `nginx.conf`។",
        ],
      ],
      [
        ['`"stream" directive is not allowed here`', '`"stream" directive is not allowed here`'],
        [
          "The block was put inside `http {}` or a `conf.d` file included in `http`.",
          "block ត្រូវបានដាក់ក្នុង `http {}` ឬឯកសារ `conf.d` ដែលបាន include ក្នុង `http`។",
        ],
        [
          "Place it at the top level of `nginx.conf`, or include a file from outside `http`.",
          "ដាក់វានៅកម្រិតកំពូលនៃ `nginx.conf` ឬ include ឯកសារពីក្រៅ `http`។",
        ],
      ],
      [
        [
          '`FATAL: no pg_hba.conf entry for host "10.0.0.5"` on the database',
          '`FATAL: no pg_hba.conf entry for host "10.0.0.5"` លើ database',
        ],
        ["The database sees nginx's address, not the client's.", "database ឃើញអាសយដ្ឋានរបស់ nginx មិនមែន client ទេ។"],
        [
          "Allow the nginx address in `pg_hba.conf` (with strong auth), or use `proxy_protocol` only with software that understands it (PostgreSQL does not).",
          "អនុញ្ញាតអាសយដ្ឋាន nginx ក្នុង `pg_hba.conf` (ជាមួយការផ្ទៀងផ្ទាត់ខ្លាំង) ឬប្រើ `proxy_protocol` តែជាមួយកម្មវិធីដែលយល់វា (PostgreSQL មិនយល់)។",
        ],
      ],
      [
        ["Clients fail with `sslmode=require` after enabling `terminateTls`", "client បរាជ័យជាមួយ `sslmode=require` ក្រោយបើក `terminateTls`"],
        [
          "PostgreSQL negotiates TLS inside the protocol (SSLRequest), not at connect time; nginx `ssl` on the listener cannot do that.",
          "PostgreSQL ចរចា TLS ក្នុង protocol (SSLRequest) មិនមែនពេលតភ្ជាប់ទេ; `ssl` របស់ nginx លើ listener មិនអាចធ្វើដូច្នេះបានទេ។",
        ],
        [
          "Let PostgreSQL terminate TLS and keep nginx a plain TCP pass-through (also `sslmode=verify-full` end to end), or use `sslnegotiation=direct` (PostgreSQL 17 client and ALPN `postgresql`).",
          "ឲ្យ PostgreSQL បញ្ចប់ TLS ហើយទុក nginx ជា TCP pass-through ធម្មតា (ហើយ `sslmode=verify-full` ពីចុងដល់ចុង) ឬប្រើ `sslnegotiation=direct` (client PostgreSQL 17 និង ALPN `postgresql`)។",
        ],
      ],
    ],
    security: [
      [
        "A database must never be reachable from the internet. The allow-list is mandatory in this tool; also use firewall rules and `pg_hba.conf`.",
        "database មិនត្រូវអាចចូលដល់ពីអ៊ីនធឺណិតដាច់ខាត។ បញ្ជីអនុញ្ញាតចាំបាច់ក្នុងឧបករណ៍នេះ; ប្រើក្បួន firewall និង `pg_hba.conf` ផងដែរ។",
      ],
      [
        "Passwords travel inside the proxied stream: use TLS between client and database (`sslmode=verify-full`).",
        "ពាក្យសម្ងាត់ធ្វើដំណើរក្នុង stream ដែល proxy៖ ប្រើ TLS រវាង client និង database (`sslmode=verify-full`)។",
      ],
      [
        "Per-IP `limit_conn` protects PostgreSQL from connection floods but not from a stolen password.",
        "`limit_conn` ក្នុងមួយ IP ការពារ PostgreSQL ពីការជន់លិចការតភ្ជាប់ ប៉ុន្តែមិនពីពាក្យសម្ងាត់ដែលត្រូវបានលួចទេ។",
      ],
    ],
    compat: [
      [
        "ngx_stream_core_module",
        [
          "Needs `--with-stream` (static in official nginx.org packages). `proxy_socket_keepalive` needs nginx 1.15.6; `so_keepalive` on `listen` is older. Generated `ssl` blocks need `--with-stream_ssl_module`.",
          "ត្រូវការ `--with-stream` (static ក្នុងកញ្ចប់ nginx.org ផ្លូវការ)។ `proxy_socket_keepalive` ត្រូវការ nginx 1.15.6; `so_keepalive` លើ `listen` ចាស់ជាង។ block `ssl` ដែលបង្កើតត្រូវការ `--with-stream_ssl_module`។",
        ],
      ],
    ],
    verify: [
      [["Which server answers?", "ម៉ាស៊ីនមេណាឆ្លើយ?"], "psql -h 10.0.0.5 -p 5432 -U app -d appdb -c 'select inet_server_addr()'"],
      [["Is the module built in?", "តើ module ត្រូវបាន build ឬទេ?"], "nginx -V 2>&1 | grep -o 'with-stream[a-z_]*'"],
      [["Connections in the log", "ការតភ្ជាប់ក្នុង log"], "sudo tail -n 20 /var/log/nginx/postgres-access.log"],
      [["A blocked client must fail", "client ដែលត្រូវបានទប់ត្រូវតែបរាជ័យ"], "nc -vz 10.0.0.5 5432"],
    ],
    checkConfig: true,
    links: [
      [["Module ngx_stream_core_module", "Module ngx_stream_core_module"], `${NGINX_ORG}stream/ngx_stream_core_module.html`],
      [["Module ngx_stream_proxy_module", "Module ngx_stream_proxy_module"], `${NGINX_ORG}stream/ngx_stream_proxy_module.html`],
      [["PostgreSQL: SSL support (libpq)", "PostgreSQL: SSL support (libpq)"], "https://www.postgresql.org/docs/current/libpq-ssl.html"],
    ],
    related: [
      "nginx-tcp-proxy-generator",
      "nginx-connection-limit-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-load-balancer-generator",
      "nginx-upstream-failover-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ multi-application
  {
    slug: "nginx-multi-application-config-generator",
    overview: [
      "Routes several applications through one nginx: either by host name (`app1.example.com`, `admin.example.com`) or by path prefix (`/app1/`, `/admin/`). Each line `name backend [static-root]` becomes an upstream, a server or a location, with optional HTTPS, WebSocket, per-application rate limit and a `/healthz` endpoint.",
      "បញ្ជូនកម្មវិធីច្រើនតាម nginx មួយ៖ តាមឈ្មោះ host (`app1.example.com`, `admin.example.com`) ឬតាម prefix path (`/app1/`, `/admin/`)។ បន្ទាត់នីមួយៗ `name backend [static-root]` ក្លាយជា upstream, server ឬ location ជាមួយ HTTPS WebSocket ការកំណត់អត្រាតាមកម្មវិធី និង endpoint `/healthz` ជាជម្រើស។",
    ],
    purpose: [
      "One VPS, one IP, many apps: host routing keeps each app at the root of its own name (best for cookies and absolute links), path routing needs only one domain and one certificate but requires every app to understand its prefix.",
      "VPS មួយ IP មួយ កម្មវិធីច្រើន៖ ការបញ្ជូនតាម host រក្សាកម្មវិធីនីមួយៗនៅ root នៃឈ្មោះរបស់វា (ល្អបំផុតសម្រាប់ cookie និងតំណដាច់ខាត) ការបញ្ជូនតាម path ត្រូវការតែដែនមួយ និង certificate មួយ ប៉ុន្តែតម្រូវឲ្យកម្មវិធីនីមួយៗយល់ prefix របស់វា។",
    ],
    whenToUse: [
      "Use it for a small platform (site + API + admin), staging environments, or microservices behind one domain. Generate separate files if apps have very different needs.",
      "ប្រើសម្រាប់វេទិកាតូច (គេហទំព័រ + API + admin) បរិស្ថាន staging ឬ microservice ក្រោយដែនមួយ។ បង្កើតឯកសារដាច់ដោយឡែកបើកម្មវិធីមានតម្រូវការខុសគ្នាខ្លាំង។",
    ],
    steps: [
      ["Choose `host` or `path` routing and the main domain.", "ជ្រើសការបញ្ជូន `host` ឬ `path` និងដែនមេ។"],
      [
        "List applications, one per line: `name http://127.0.0.1:3001` (an optional third value is a static folder).",
        "រាយកម្មវិធី មួយក្នុងមួយបន្ទាត់៖ `name http://127.0.0.1:3001` (តម្លៃទីបីជាជម្រើសគឺថត static)។",
      ],
      [
        "Decide HTTPS, WebSocket, rate limit and health checks; copy, test and reload.",
        "សម្រេច HTTPS WebSocket ដែនកំណត់អត្រា និង health check; ចម្លង សាកល្បង និង reload។",
      ],
    ],
    common: ["tls", "certPath", "keyPath", "tlsProfile", "http2", "http3", "hsts", "redirectHttp", "output", "nginxVersion", "edition"],
    options: [
      [
        "mode",
        [
          "`host`: one `server` per application at `<name>.<domain>`. `path`: one `server` with `location /<name>/`.",
          "`host`៖ `server` មួយក្នុងមួយកម្មវិធីនៅ `<name>.<domain>`។ `path`៖ `server` មួយជាមួយ `location /<name>/`។",
        ],
        "host",
        ["host", "path"],
      ],
      ["domain", ["Main domain (without the application name).", "ដែនមេ (គ្មានឈ្មោះកម្មវិធី)។"], "example.com"],
      [
        "apps",
        [
          "Applications, one per line: `name backend [static-root]`. Names use letters, digits, `-`, `_`.",
          "កម្មវិធី មួយក្នុងមួយបន្ទាត់៖ `name backend [static-root]`។ ឈ្មោះប្រើអក្សរ លេខ `-`, `_`។",
        ],
        "app1 http://127.0.0.1:3001\napp2 http://127.0.0.1:3002\nadmin http://127.0.0.1:3003",
      ],
      ["websocket", ["Adds WebSocket headers to every application.", "បន្ថែម header WebSocket ទៅគ្រប់កម្មវិធី។"], "false"],
      [
        "rateLimit",
        [
          "One `limit_req_zone` per application, 50 requests/second per IP with a small burst.",
          "`limit_req_zone` មួយក្នុងមួយកម្មវិធី 50 សំណើ/វិនាទីក្នុងមួយ IP ជាមួយ burst តូច។",
        ],
        "false",
      ],
      [
        "healthChecks",
        [
          '`location = /healthz { return 200 "ok\\n"; }` on every host, for load balancers and monitoring.',
          '`location = /healthz { return 200 "ok\\n"; }` លើគ្រប់ host សម្រាប់ load balancer និងការត្រួតពិនិត្យ។',
        ],
        "true",
      ],
    ],
    directives: ["server_name", "upstream", "keepalive", "location", "proxy_pass", "limit_req_zone", "limit_req", "return"],
    basic: [
      ex(
        ["Host routing for two applications", "ការបញ្ជូនតាម host សម្រាប់កម្មវិធីពីរ"],
        `upstream app_app1 {
    server 127.0.0.1:3001;
    keepalive 16;
}

upstream app_admin {
    server 127.0.0.1:3003;
    keepalive 16;
}

server {
    listen 80;
    listen [::]:80;
    server_name app1.example.com;

    location = /healthz {
        return 200 "ok\\n";
    }

    location / {
        proxy_pass http://app_app1;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
    }
}

server {
    listen 80;
    listen [::]:80;
    server_name admin.example.com;

    location / {
        proxy_pass http://app_admin;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
    }
}`,
        {
          description: [
            "Create DNS records for each host (`app1`, `admin`) or one wildcard `*.example.com`; check with the DNS Lookup.",
            "បង្កើត record DNS សម្រាប់ host នីមួយៗ (`app1`, `admin`) ឬ wildcard `*.example.com` មួយ; ពិនិត្យដោយ DNS Lookup។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Path routing: strip the prefix for the backend", "ការបញ្ជូនតាម path៖ ដក prefix សម្រាប់ backend"],
        `upstream app_app1 {
    server 127.0.0.1:3001;
}

upstream app_admin {
    server 127.0.0.1:3003;
}

server {
    listen 80;
    server_name example.com;

    location /app1/ {
        proxy_pass http://app_app1/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Prefix /app1;
    }

    location /admin/ {
        proxy_pass http://app_admin/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Prefix /admin;
    }

    location = /app1 {
        return 301 /app1/;
    }
}`,
        {
          description: [
            "With the trailing `/` in `proxy_pass` the prefix is removed (`/app1/x` becomes `/x`). The application must still generate links that include `/app1/`.",
            "ជាមួយ `/` ចុងក្នុង `proxy_pass` prefix ត្រូវបានដកចេញ (`/app1/x` ក្លាយជា `/x`)។ កម្មវិធីនៅតែត្រូវបង្កើតតំណដែលរួមបញ្ចូល `/app1/`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Run a marketing site, an API and an admin panel on one server with separate hosts.",
        "ដំណើរការគេហទំព័រទីផ្សារ API និងផ្ទាំង admin លើម៉ាស៊ីនមេមួយជាមួយ host ដាច់ដោយឡែក។",
      ],
      ["Expose staging apps under `/pr-123/` for review.", "បង្ហាញកម្មវិធី staging ក្រោម `/pr-123/` សម្រាប់ពិនិត្យ។"],
    ],
    practices: [
      [
        "Prefer host routing: cookies, absolute URLs and service workers stay simple.",
        "ពេញចិត្តការបញ្ជូនតាម host៖ cookie URL ដាច់ខាត និង service worker នៅសាមញ្ញ។",
      ],
      ["Use a wildcard certificate (DNS-01) for many subdomains.", "ប្រើ certificate wildcard (DNS-01) សម្រាប់ subdomain ច្រើន។"],
      [
        "Add a default server that returns `444` for unknown hosts so scanners do not reach an app by IP.",
        "បន្ថែម server លំនាំដើមដែលត្រឡប់ `444` សម្រាប់ host មិនស្គាល់ ដើម្បីកុំឲ្យ scanner ទៅដល់កម្មវិធីតាម IP។",
      ],
    ],
    errors: [
      [
        ["The wrong app answers", "កម្មវិធីខុសឆ្លើយ"],
        [
          "No `server_name` matched, so nginx used the first `server` (default).",
          "គ្មាន `server_name` ត្រូវ ដូច្នេះ nginx ប្រើ `server` ដំបូង (លំនាំដើម)។",
        ],
        [
          "Check the `Host` header: `curl -H 'Host: admin.example.com' http://127.0.0.1/`; add `listen 80 default_server;` to a catch-all.",
          "ពិនិត្យ header `Host`៖ `curl -H 'Host: admin.example.com' http://127.0.0.1/`; បន្ថែម `listen 80 default_server;` ទៅ catch-all។",
        ],
      ],
      [
        ["Path mode: CSS and JS `404`", "របៀប path៖ CSS និង JS `404`"],
        [
          "The application emits absolute URLs (`/static/app.css`) that ignore the prefix.",
          "កម្មវិធីបង្កើត URL ដាច់ខាត (`/static/app.css`) ដែលមិនអើពើ prefix។",
        ],
        [
          "Configure the base path/URL prefix in the application, or use host routing.",
          "កំណត់ base path/URL prefix ក្នុងកម្មវិធី ឬប្រើការបញ្ជូនតាម host។",
        ],
      ],
      [
        ["`duplicate upstream` or `conflicting server name` warnings", "ការព្រមាន `duplicate upstream` ឬ `conflicting server name`"],
        ["Two files define the same upstream or host.", "ឯកសារពីរកំណត់ upstream ឬ host ដូចគ្នា។"],
        ["`sudo nginx -T | grep -n 'server_name'`; keep one definition.", "`sudo nginx -T | grep -n 'server_name'`; ទុកនិយមន័យមួយ។"],
      ],
    ],
    security: [
      [
        "Each backend should listen on `127.0.0.1` or a private network. Do not let admin and public apps share cookies: host routing with different names isolates them better than paths.",
        "backend នីមួយៗគួរស្តាប់លើ `127.0.0.1` ឬបណ្តាញឯកជន។ កុំឲ្យកម្មវិធី admin និងសាធារណៈចែករំលែក cookie៖ ការបញ្ជូនតាម host ជាមួយឈ្មោះខុសគ្នាញែកវាបានល្អជាង path។",
      ],
      [
        "Put the admin application behind an IP allow-list or client certificates.",
        "ដាក់កម្មវិធី admin ក្រោយបញ្ជីអនុញ្ញាត IP ឬ client certificate។",
      ],
    ],
    limitations: [TLS_LIMITS],
    verify: [
      [
        ["Test each host without DNS", "សាកល្បង host នីមួយៗដោយគ្មាន DNS"],
        "curl -sSI -H 'Host: app1.example.com' http://127.0.0.1/ | head -n 3",
      ],
      [["Health check", "health check"], "curl -s -H 'Host: app1.example.com' http://127.0.0.1/healthz"],
      [["Which names does nginx know?", "តើ nginx ស្គាល់ឈ្មោះអ្វីខ្លះ?"], "sudo nginx -T 2>/dev/null | grep -E 'server_name|listen'"],
    ],
    checkConfig: true,
    links: [
      [["Server names", "Server names"], `${NGINX_ORG}http/server_names.html`],
      [["How nginx processes a request", "របៀបដែល nginx ដំណើរការសំណើ"], `${NGINX_ORG}http/request_processing.html`],
    ],
    related: [
      "nginx-virtual-host-generator",
      "nginx-path-routing-generator",
      "nginx-api-gateway-generator",
      "nginx-server-block-generator",
      "nginx-rate-limit-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Docker
  {
    slug: "nginx-docker-nginx-generator",
    overview: [
      "Creates a `Dockerfile`, `nginx/default.conf` and `.dockerignore` for a containerised front end: optional multi-stage build with Node (`npm`, `pnpm`, `yarn`, `bun`) and an nginx runtime stage, a static, SPA or reverse-proxy configuration, a `HEALTHCHECK` and `/healthz`. Base image: `nginx`, `nginx:alpine` or `nginxinc/nginx-unprivileged`.",
      "បង្កើត `Dockerfile` `nginx/default.conf` និង `.dockerignore` សម្រាប់ front end ក្នុង container៖ multi-stage build ជាមួយ Node (`npm`, `pnpm`, `yarn`, `bun`) និង stage runtime nginx ជាជម្រើស ការកំណត់ static, SPA ឬ reverse-proxy `HEALTHCHECK` និង `/healthz`។ base image៖ `nginx`, `nginx:alpine` ឬ `nginxinc/nginx-unprivileged`។",
    ],
    purpose: [
      "A multi-stage image builds with Node and ships only the static files on top of nginx: a 30-50 MB image without compilers or source. The unprivileged image runs as a non-root user and listens on a port above 1024 (8080), which restricted platforms (OpenShift, hardened Kubernetes) require.",
      "image multi-stage build ជាមួយ Node ហើយបញ្ជូនតែឯកសារ static លើ nginx៖ image 30-50 MB ដោយគ្មាន compiler ឬប្រភព។ image unprivileged ដំណើរការជាអ្នកប្រើមិនមែន root ហើយស្តាប់លើ port លើសពី 1024 (8080) ដែលវេទិកាដែលមានដែនកំណត់ (OpenShift, Kubernetes ដែលពង្រឹង) តម្រូវ។",
    ],
    whenToUse: [
      "Use it to containerise a built SPA/static site or to put nginx in front of an app container. For several containers use the Docker Compose generator.",
      "ប្រើដើម្បីដាក់ SPA/គេហទំព័រ static ដែលបាន build ក្នុង container ឬដាក់ nginx នៅមុខ container កម្មវិធី។ សម្រាប់ container ច្រើនប្រើ Docker Compose generator។",
    ],
    steps: [
      [
        "Choose what nginx serves: `static`, `spa` (history fallback) or `proxy` (to `backend`).",
        "ជ្រើសអ្វីដែល nginx បម្រើ៖ `static`, `spa` (fallback history) ឬ `proxy` (ទៅ `backend`)។",
      ],
      [
        "Choose the build (`none` if you copy a ready `dist`, otherwise the package manager) and the Node tag and output folder.",
        "ជ្រើស build (`none` បើអ្នកចម្លង `dist` ដែលរួចរាល់ បើមិនដូច្នេះអ្នកគ្រប់គ្រងកញ្ចប់) និង tag Node និងថត output។",
      ],
      [
        "Save the three files, then `docker build -t myapp .` and `docker run --rm -p 8080:80 myapp`.",
        "រក្សាទុកឯកសារទាំងបី បន្ទាប់មក `docker build -t myapp .` និង `docker run --rm -p 8080:80 myapp`។",
      ],
    ],
    common: ["nginxVersion", "edition"],
    options: [
      [
        "image",
        [
          "`nginx` (Debian), `nginx-alpine` (smaller, uses `wget` in the healthcheck) or `unprivileged` (`nginxinc/nginx-unprivileged`, non-root, port 8080).",
          "`nginx` (Debian) `nginx-alpine` (តូចជាង ប្រើ `wget` ក្នុង healthcheck) ឬ `unprivileged` (`nginxinc/nginx-unprivileged` មិនមែន root port 8080)។",
        ],
        "nginx-alpine",
        ["nginx", "nginx-alpine", "unprivileged"],
      ],
      [
        "tag",
        [
          "Image tag, for example `1.28` or `1.28-alpine`; pin a minor version, never `latest`.",
          "tag image ឧទាហរណ៍ `1.28` ឬ `1.28-alpine`; ជួសជាប់កំណែតូច មិនមែន `latest` ទេ។",
        ],
        "1.28",
      ],
      [
        "appType",
        [
          "`static` files, `spa` with fallback, or `proxy` to another container.",
          "ឯកសារ `static` `spa` ជាមួយ fallback ឬ `proxy` ទៅ container ផ្សេង។",
        ],
        "spa",
        ["static", "spa", "proxy"],
      ],
      [
        "build",
        [
          "Build stage: `none` (copy `distDir` from the context), `npm`, `pnpm`, `yarn` or `bun`.",
          "stage build៖ `none` (ចម្លង `distDir` ពី context) `npm`, `pnpm`, `yarn` ឬ `bun`។",
        ],
        "npm",
        ["none", "npm", "pnpm", "yarn", "bun"],
      ],
      ["nodeTag", ["Tag of the `node` image of the build stage.", "tag នៃ image `node` របស់ stage build។"], "22-alpine"],
      ["distDir", ["Folder that holds the built site (`dist`, `build`).", "ថតដែលមានគេហទំព័រដែលបាន build (`dist`, `build`)។"], "dist"],
      [
        "backend",
        [
          "Container URL for `proxy` mode (`http://app:3000`); the name resolves on the Docker network.",
          "URL container សម្រាប់របៀប `proxy` (`http://app:3000`); ឈ្មោះ resolve លើបណ្តាញ Docker។",
        ],
        "http://app:3000",
      ],
      [
        "port",
        [
          "Port nginx listens on inside the container; with `unprivileged` use 8080.",
          "port ដែល nginx ស្តាប់ក្នុង container; ជាមួយ `unprivileged` ប្រើ 8080។",
        ],
        "80",
        ["1-65535"],
      ],
      [
        "healthcheck",
        [
          "Adds `HEALTHCHECK` using `wget` (alpine) or `curl` against `/healthz`.",
          "បន្ថែម `HEALTHCHECK` ដោយប្រើ `wget` (alpine) ឬ `curl` ទៅ `/healthz`។",
        ],
        "true",
      ],
      ["gzip", ["Adds the gzip block to `default.conf`.", "បន្ថែម block gzip ទៅ `default.conf`។"], "true"],
      [
        "dockerignore",
        [
          "Also outputs `.dockerignore` (`node_modules`, `.git`, `.env*`) so secrets and a huge context stay out of the image.",
          "ក៏បង្កើត `.dockerignore` (`node_modules`, `.git`, `.env*`) ដើម្បីឲ្យអាថ៌កំបាំង និង context ធំនៅក្រៅ image។",
        ],
        "true",
      ],
    ],
    directives: ["server_tokens", "try_files", "gzip", "expires", "proxy_pass", "listen"],
    basic: [
      ex(
        ["Multi-stage build of an SPA (Dockerfile)", "build multi-stage នៃ SPA (Dockerfile)"],
        `FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.28-alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:80/healthz || exit 1`,
        {
          lang: "code",
          description: [
            "The generator copies the manifests before the sources only when the lock file exists; copying `package*.json` first keeps the dependency layer cached.",
            "ឧបករណ៍បង្កើតចម្លង manifest មុនប្រភពតែពេលឯកសារ lock មាន; ការចម្លង `package*.json` មុនរក្សា layer dependency ក្នុង cache។",
          ],
          output:
            "$ docker build -t myapp . && docker run --rm -p 8080:80 myapp\n$ curl -sI http://localhost:8080/ | head -n 1\nHTTP/1.1 200 OK",
        },
      ),
      ex(
        ["nginx/default.conf", "nginx/default.conf"],
        `server {
    listen 80;
    listen [::]:80;
    server_name _;
    server_tokens off;
    root /usr/share/nginx/html;
    index index.html;

    location ~ /\\.(?!well-known) {
        deny all;
        access_log off;
        log_not_found off;
    }

    location ~* \\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location = /healthz {
        access_log off;
        return 200 "ok\\n";
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Unprivileged image behind a proxy container", "image unprivileged ក្រោយ container proxy"],
        `FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1`,
        {
          lang: "code",
          description: [
            "Set `port` to 8080 so `default.conf` listens on `8080`. The image runs as user `nginx` (uid 101) and writes its pid to `/tmp`.",
            "កំណត់ `port` ជា 8080 ដើម្បីឲ្យ `default.conf` ស្តាប់លើ `8080`។ image ដំណើរការជាអ្នកប្រើ `nginx` (uid 101) ហើយសរសេរ pid ទៅ `/tmp`។",
          ],
        },
      ),
      ex(
        ["Test the config inside the image before you run it", "សាកល្បង config ក្នុង image មុនដំណើរការវា"],
        `docker run --rm --add-host app:127.0.0.1 -v "$PWD/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.28-alpine nginx -t`,
        {
          lang: "bash",
          output:
            "nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful",
          description: [
            "`--add-host app:127.0.0.1` lets `nginx -t` resolve the upstream container name outside the Docker network.",
            "`--add-host app:127.0.0.1` ឲ្យ `nginx -t` resolve ឈ្មោះ container upstream ក្រៅបណ្តាញ Docker។",
          ],
        },
      ),
    ],
    useCases: [
      ["Ship a React/Vue SPA as a 30 MB image to Kubernetes or a registry.", "បញ្ជូន SPA React/Vue ជា image 30 MB ទៅ Kubernetes ឬ registry។"],
      ["Run nginx as non-root in a hardened cluster.", "ដំណើរការ nginx ជាអ្នកប្រើមិនមែន root ក្នុង cluster ដែលពង្រឹង។"],
    ],
    practices: [
      [
        "Pin the tag (`1.28-alpine`) and rebuild regularly for security fixes of the base image.",
        "ជួសជាប់ tag (`1.28-alpine`) ហើយ build ឡើងវិញជាទៀងទាត់សម្រាប់ការជួសជុលសុវត្ថិភាពនៃ base image។",
      ],
      [
        "Log to stdout/stderr (the official image links the log files to them) and let the platform collect logs.",
        "log ទៅ stdout/stderr (image ផ្លូវការភ្ជាប់ឯកសារ log ទៅវា) ហើយឲ្យវេទិកាប្រមូល log។",
      ],
      [
        "One process per container; for TLS terminate at an ingress or a proxy container.",
        "ដំណើរការមួយក្នុងមួយ container; សម្រាប់ TLS បញ្ចប់នៅ ingress ឬ container proxy។",
      ],
    ],
    errors: [
      [
        ['`host not found in upstream "app"` at container start', '`host not found in upstream "app"` ពេល container ចាប់ផ្តើម'],
        [
          "The `app` container is not on the same network or not started yet; nginx resolves upstream names at start.",
          "container `app` មិនស្ថិតក្នុងបណ្តាញដូចគ្នា ឬមិនទាន់ចាប់ផ្តើម; nginx resolve ឈ្មោះ upstream ពេលចាប់ផ្តើម។",
        ],
        [
          "Use Compose with `depends_on` or a `resolver 127.0.0.11` with a variable in `proxy_pass`.",
          "ប្រើ Compose ជាមួយ `depends_on` ឬ `resolver 127.0.0.11` ជាមួយអថេរក្នុង `proxy_pass`។",
        ],
      ],
      [
        [
          "`bind() to 0.0.0.0:80 failed (13: Permission denied)` with the unprivileged image",
          "`bind() to 0.0.0.0:80 failed (13: Permission denied)` ជាមួយ image unprivileged",
        ],
        ["A non-root user cannot bind port 80.", "អ្នកប្រើមិនមែន root មិនអាច bind port 80។"],
        ["Listen on 8080 and map `-p 80:8080`.", "ស្តាប់លើ 8080 ហើយ map `-p 80:8080`។"],
      ],
      [
        ["Health check always unhealthy", "health check មិនមានសុខភាពជានិច្ច"],
        ["`wget`/`curl` is missing in the image or the port differs.", "`wget`/`curl` បាត់ក្នុង image ឬ port ខុស។"],
        [
          "Alpine has `wget`; Debian images need `curl` installed; match the `port` option.",
          "Alpine មាន `wget`; image Debian ត្រូវដំឡើង `curl`; ផ្គូផ្គងជម្រើស `port`។",
        ],
      ],
      [
        ["Build fails at `npm ci`", "build បរាជ័យនៅ `npm ci`"],
        [
          "No `package-lock.json` in the context (excluded by `.dockerignore`?).",
          "គ្មាន `package-lock.json` ក្នុង context (ត្រូវបានដកដោយ `.dockerignore`?)។",
        ],
        [
          "Commit the lock file; use `npm install` only if you accept unlocked versions.",
          "commit ឯកសារ lock; ប្រើ `npm install` តែបើអ្នកទទួលយកកំណែដែលមិនបាន lock។",
        ],
      ],
    ],
    security: [
      [
        "Never `COPY .env` or keys into the image: images are readable by anyone with pull access. `.dockerignore` blocks `.env*` by default.",
        "កុំ `COPY .env` ឬ key ចូល image ដាច់ខាត៖ image អាចអានបានដោយអ្នកដែលមានសិទ្ធិ pull។ `.dockerignore` ទប់ `.env*` តាមលំនាំដើម។",
      ],
      [
        "Prefer the unprivileged image and `server_tokens off`; scan images (`docker scout`, `trivy`).",
        "ពេញចិត្ត image unprivileged និង `server_tokens off`; ស្កេន image (`docker scout`, `trivy`)។",
      ],
      [
        "Generated text only: no Docker daemon or registry is contacted.",
        "អក្សរដែលបង្កើតតែប៉ុណ្ណោះ៖ គ្មាន Docker daemon ឬ registry ត្រូវបានទាក់ទង។",
      ],
    ],
    compat: DOCKER_COMPAT,
    limitations: [
      [
        "The tool outputs files only; it does not run Docker. Verify with `docker build` and `nginx -t` in the image.",
        "ឧបករណ៍បង្កើតតែឯកសារ; វាមិនដំណើរការ Docker ទេ។ ផ្ទៀងផ្ទាត់ដោយ `docker build` និង `nginx -t` ក្នុង image។",
      ],
    ],
    verify: [
      [["Build and run", "build និងដំណើរការ"], "docker build -t myapp . && docker run --rm -p 8080:80 myapp"],
      [
        ["Health and logs", "សុខភាព និង log"],
        "docker ps --format '{{.Names}} {{.Status}}'; docker logs --tail 20 $(docker ps -q --filter ancestor=myapp)",
      ],
      [
        ["Test the config only", "សាកល្បងតែ config"],
        'docker run --rm -v "$PWD/nginx/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.28-alpine nginx -t',
      ],
    ],
    links: [
      [["Docker Hub: nginx official image", "Docker Hub: nginx official image"], "https://hub.docker.com/_/nginx"],
      [["Dockerfile reference", "ឯកសារយោង Dockerfile"], "https://docs.docker.com/reference/dockerfile/"],
      [["Docker: multi-stage builds", "Docker: multi-stage builds"], "https://docs.docker.com/build/building/multi-stage/"],
    ],
    related: [
      "nginx-docker-compose-nginx-generator",
      "nginx-kubernetes-nginx-ingress-generator",
      "nginx-spa-config-generator",
      "nginx-react-nginx-generator",
      "nginx-management-command-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Docker Compose
  {
    slug: "nginx-docker-compose-nginx-generator",
    overview: [
      "Creates a `docker-compose.yml` with an nginx service and your application service, the `nginx/conf.d/default.conf` that proxies to it, and the commands to start and reload. Options: HTTPS with certificates from `./certs`, a certbot service (HTTP-01), WebSocket, healthchecks with `depends_on: condition: service_healthy`, a log volume, a memory limit and a named network.",
      "បង្កើត `docker-compose.yml` ជាមួយ service nginx និង service កម្មវិធីរបស់អ្នក `nginx/conf.d/default.conf` ដែល proxy ទៅវា និងពាក្យបញ្ជាសម្រាប់ចាប់ផ្តើម និង reload។ ជម្រើស៖ HTTPS ជាមួយ certificate ពី `./certs` service certbot (HTTP-01) WebSocket healthcheck ជាមួយ `depends_on: condition: service_healthy` volume log ដែនកំណត់ memory និងបណ្តាញមានឈ្មោះ។",
    ],
    purpose: [
      "Compose gives the app and nginx a private network where `app:3000` resolves by service name. The generator wires that correctly (`expose` instead of `ports` for the app), starts nginx only when the app is healthy and keeps certificates and logs outside the container.",
      "Compose ផ្តល់ app និង nginx នូវបណ្តាញឯកជនដែល `app:3000` resolve តាមឈ្មោះ service។ ឧបករណ៍បង្កើតភ្ជាប់វាត្រឹមត្រូវ (`expose` ជំនួស `ports` សម្រាប់ app) ចាប់ផ្តើម nginx តែពេល app មានសុខភាព ហើយរក្សា certificate និង log នៅក្រៅ container។",
    ],
    whenToUse: [
      "Use it for a single-host deployment of one or two services with HTTPS. For many services or scale-out use Kubernetes.",
      "ប្រើសម្រាប់ការ deploy លើម៉ាស៊ីនតែមួយនៃ service មួយឬពីរជាមួយ HTTPS។ សម្រាប់ service ច្រើន ឬ scale-out ប្រើ Kubernetes។",
    ],
    steps: [
      ["Enter the domain, the application service name, its image and port.", "បញ្ចូលដែន ឈ្មោះ service កម្មវិធី image និង port របស់វា។"],
      [
        "Pick `tls` (certificates in `./certs/<domain>/`) and optionally `certbot`.",
        "ជ្រើស `tls` (certificate ក្នុង `./certs/<domain>/`) និង `certbot` ជាជម្រើស។",
      ],
      [
        "Create the two files, run `docker compose config` to validate, then `docker compose up -d`.",
        "បង្កើតឯកសារទាំងពីរ ដំណើរការ `docker compose config` ដើម្បីផ្ទៀងផ្ទាត់ បន្ទាប់មក `docker compose up -d`។",
      ],
      [
        "Reload after config changes with `docker compose exec nginx nginx -s reload`.",
        "reload ក្រោយការផ្លាស់ប្តូរ config ដោយ `docker compose exec nginx nginx -s reload`។",
      ],
    ],
    common: ["nginxVersion", "edition"],
    options: [
      [
        "domain",
        ["Domain used for `server_name` and the certificate folder.", "ដែនដែលប្រើសម្រាប់ `server_name` និងថត certificate។"],
        "example.com",
      ],
      [
        "appName",
        [
          "Service name of the application; it becomes the host name inside the network (`upstream app`).",
          "ឈ្មោះ service នៃកម្មវិធី; វាក្លាយជាឈ្មោះ host ក្នុងបណ្តាញ (`upstream app`)។",
        ],
        "app",
      ],
      ["appImage", ["Image of the application.", "image នៃកម្មវិធី។"], "ghcr.io/example/app:latest"],
      [
        "appPort",
        [
          "Port the application listens on in its container (`expose`, not published).",
          "port ដែលកម្មវិធីស្តាប់ក្នុង container របស់វា (`expose` មិនត្រូវបានបោះពុម្ព)។",
        ],
        "3000",
        ["1-65535"],
      ],
      ["nginxTag", ["Tag of the nginx image.", "tag នៃ image nginx។"], "1.28-alpine"],
      [
        "tls",
        [
          "HTTPS server with certificates mounted read-only from `./certs`, plus the port 80 redirect (and the ACME location).",
          "ម៉ាស៊ីនមេ HTTPS ជាមួយ certificate ដែល mount បានតែអានពី `./certs` បូក redirect port 80 (និង location ACME)។",
        ],
        "true",
      ],
      [
        "certbot",
        ["Adds a `certbot` service and shared volumes for HTTP-01 renewals.", "បន្ថែម service `certbot` និង volume រួមសម្រាប់ការបន្ត HTTP-01។"],
        "false",
      ],
      [
        "websocket",
        ["Adds the `Upgrade`/`Connection` headers and a long read timeout.", "បន្ថែម header `Upgrade`/`Connection` និង read timeout វែង។"],
        "false",
      ],
      [
        "healthchecks",
        [
          "`healthcheck` blocks and `depends_on` with `condition: service_healthy`.",
          "block `healthcheck` និង `depends_on` ជាមួយ `condition: service_healthy`។",
        ],
        "true",
      ],
      [
        "logsVolume",
        [
          "Mounts `./logs` to `/var/log/nginx` (otherwise logs go to the container's stdout).",
          "mount `./logs` ទៅ `/var/log/nginx` (បើមិនដូច្នេះ log ទៅ stdout របស់ container)។",
        ],
        "true",
      ],
      ["resourceLimits", ["Adds a `mem_limit` of 256m for nginx.", "បន្ថែម `mem_limit` 256m សម្រាប់ nginx។"], "false"],
      ["network", ["Name of the user-defined network that connects the services.", "ឈ្មោះនៃបណ្តាញដែលអ្នកប្រើកំណត់ ដែលភ្ជាប់ service។"], "web"],
    ],
    directives: ["upstream", "resolver", "proxy_pass", "keepalive", "listen"],
    basic: [
      ex(
        ["docker-compose.yml: nginx in front of one app", "docker-compose.yml: nginx នៅមុខ app មួយ"],
        `services:
  nginx:
    image: nginx:1.28-alpine
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./certs:/etc/nginx/certs:ro
      - ./logs:/var/log/nginx
    depends_on:
      app:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "nginx", "-t"]
      interval: 30s
      timeout: 5s
      retries: 3
    networks:
      - web

  app:
    image: ghcr.io/example/app:latest
    restart: unless-stopped
    expose:
      - "3000"
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 20s
    networks:
      - web

networks:
  web:
    driver: bridge`,
        { lang: "yaml", output: "$ docker compose config --quiet && echo valid\nvalid\n$ docker compose up -d\n$ docker compose ps" },
      ),
      ex(
        ["nginx/conf.d/default.conf (HTTPS)", "nginx/conf.d/default.conf (HTTPS)"],
        `upstream app {
    server app:3000;
    keepalive 16;
}

server {
    listen 80;
    server_name example.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    http2 on;
    server_name example.com;
    ssl_certificate /etc/nginx/certs/example.com/fullchain.pem;
    ssl_certificate_key /etc/nginx/certs/example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    resolver 127.0.0.11 valid=10s;

    location / {
        proxy_pass http://app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Add certbot (HTTP-01) renewal", "បន្ថែមការបន្ត certbot (HTTP-01)"],
        `services:
  certbot:
    image: certbot/certbot
    volumes:
      - ./certs:/etc/letsencrypt
      - ./certbot-www:/var/www/certbot
    entrypoint: /bin/sh -c "trap exit TERM; while :; do certbot renew --webroot -w /var/www/certbot; sleep 12h & wait $\${!}; done"

  nginx:
    image: nginx:1.28-alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./certs:/etc/nginx/certs:ro
      - ./certbot-www:/var/www/certbot:ro`,
        {
          lang: "yaml",
          description: [
            "Issue the first certificate once with `docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d example.com`, then reload nginx after each renewal (`docker compose exec nginx nginx -s reload`).",
            "ចេញ certificate ដំបូងម្តងដោយ `docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d example.com` បន្ទាប់មក reload nginx ក្រោយការបន្តនីមួយៗ (`docker compose exec nginx nginx -s reload`)។",
          ],
        },
      ),
      ex(
        ["Validate and operate", "ផ្ទៀងផ្ទាត់ និងប្រតិបត្តិការ"],
        `docker compose config --quiet && echo valid
docker compose up -d
docker compose exec nginx nginx -t
docker compose exec nginx nginx -s reload
docker compose logs -f --tail 50 nginx`,
        { lang: "bash" },
      ),
    ],
    useCases: [
      ["Deploy a Node/Python app with HTTPS on a single VPS.", "deploy កម្មវិធី Node/Python ជាមួយ HTTPS លើ VPS តែមួយ។"],
      ["Reproduce production routing on a developer laptop.", "ផលិតឡើងវិញនូវការបញ្ជូន production លើកុំព្យូទ័រយួរដៃអ្នកអភិវឌ្ឍន៍។"],
    ],
    practices: [
      [
        "Publish only nginx ports (`80`, `443`); the app uses `expose` and stays private.",
        "បោះពុម្ពតែ port របស់ nginx (`80`, `443`); app ប្រើ `expose` ហើយនៅឯកជន។",
      ],
      [
        "Mount the config read-only (`:ro`) and test with `nginx -t` before `reload`.",
        "mount config បានតែអាន (`:ro`) ហើយសាកល្បងដោយ `nginx -t` មុន `reload`។",
      ],
      [
        "Keep certificates out of git; add `certs/` and `logs/` to `.gitignore`.",
        "ទុក certificate ឲ្យនៅក្រៅ git; បន្ថែម `certs/` និង `logs/` ទៅ `.gitignore`។",
      ],
    ],
    errors: [
      [
        [
          '`host not found in upstream "app"` and nginx restarts in a loop',
          '`host not found in upstream "app"` ហើយ nginx ចាប់ផ្តើមឡើងវិញជាវិល',
        ],
        ["The app service is not ready or has another name.", "service app មិនទាន់រួចរាល់ ឬមានឈ្មោះផ្សេង។"],
        [
          "Keep `depends_on` with a healthcheck; the name in `upstream` must equal the service name.",
          "ទុក `depends_on` ជាមួយ healthcheck; ឈ្មោះក្នុង `upstream` ត្រូវស្មើឈ្មោះ service។",
        ],
      ],
      [
        [
          '`cannot load certificate "/etc/nginx/certs/example.com/fullchain.pem"`',
          '`cannot load certificate "/etc/nginx/certs/example.com/fullchain.pem"`',
        ],
        ["The certificate folder is missing or the mount path differs.", "ថត certificate បាត់ ឬ path mount ខុស។"],
        [
          "`ls certs/example.com/`; first start with `tls` off, issue the certificate, then enable it.",
          "`ls certs/example.com/`; ចាប់ផ្តើមមុនដោយ `tls` បិទ ចេញ certificate បន្ទាប់មកបើកវា។",
        ],
      ],
      [
        ['Compose: `service "nginx" depends on undefined service "app"`', 'Compose: `service "nginx" depends on undefined service "app"`'],
        ["The `appName` differs from the name in your own file when you merge.", "`appName` ខុសពីឈ្មោះក្នុងឯកសាររបស់អ្នកពេលអ្នកបញ្ចូលគ្នា។"],
        ["Use one name everywhere and run `docker compose config`.", "ប្រើឈ្មោះតែមួយគ្រប់ទីកន្លែង ហើយដំណើរការ `docker compose config`។"],
      ],
      [
        ["`502` after the app restarts", "`502` ក្រោយ app ចាប់ផ្តើមឡើងវិញ"],
        ["nginx cached the old IP of the container.", "nginx cache IP ចាស់នៃ container។"],
        [
          "Use `resolver 127.0.0.11 valid=10s` with `set $upstream app:3000; proxy_pass http://$upstream;`, or `docker compose restart nginx`.",
          "ប្រើ `resolver 127.0.0.11 valid=10s` ជាមួយ `set $upstream app:3000; proxy_pass http://$upstream;` ឬ `docker compose restart nginx`។",
        ],
      ],
    ],
    security: [
      [
        "Do not publish the application port; do not put secrets in `docker-compose.yml` (use `.env` or Docker secrets and keep them out of git).",
        "កុំបោះពុម្ព port កម្មវិធី; កុំដាក់អាថ៌កំបាំងក្នុង `docker-compose.yml` (ប្រើ `.env` ឬ Docker secrets ហើយទុកឲ្យនៅក្រៅ git)។",
      ],
      [
        "Mounting `/var/run/docker.sock` into containers gives root on the host: the generator never does it.",
        "ការ mount `/var/run/docker.sock` ចូល container ផ្តល់ root លើម៉ាស៊ីន៖ ឧបករណ៍បង្កើតមិនដែលធ្វើដូច្នេះទេ។",
      ],
    ],
    compat: DOCKER_COMPAT,
    limitations: [
      [
        "Text output only: `docker compose config` and `nginx -t` are yours to run. Compose v2 (`docker compose`) syntax; the top-level `version:` key is obsolete and omitted.",
        "លទ្ធផលអក្សរតែប៉ុណ្ណោះ៖ `docker compose config` និង `nginx -t` ជាការដំណើរការរបស់អ្នក។ syntax Compose v2 (`docker compose`); key `version:` កម្រិតកំពូលលែងប្រើ ហើយត្រូវបានលុប។",
      ],
    ],
    verify: [
      [["Validate the file", "ផ្ទៀងផ្ទាត់ឯកសារ"], "docker compose config --quiet && echo valid"],
      [["Service state and health", "ស្ថានភាព និងសុខភាព service"], "docker compose ps"],
      [["Test nginx inside the container", "សាកល្បង nginx ក្នុង container"], "docker compose exec nginx nginx -t"],
      [["Request through nginx", "សំណើតាម nginx"], "curl -sSI -H 'Host: example.com' http://127.0.0.1/"],
    ],
    links: [
      [["Compose file reference", "ឯកសារយោង Compose file"], "https://docs.docker.com/reference/compose-file/"],
      [["Compose: control startup order", "Compose: control startup order"], "https://docs.docker.com/compose/how-tos/startup-order/"],
      [["Certbot", "Certbot"], "https://certbot.eff.org/"],
      [["Docker Hub: nginx", "Docker Hub: nginx"], "https://hub.docker.com/_/nginx"],
    ],
    related: [
      "nginx-docker-nginx-generator",
      "nginx-reverse-proxy-generator",
      "nginx-kubernetes-nginx-ingress-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-management-command-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ Kubernetes
  {
    slug: "nginx-kubernetes-nginx-ingress-generator",
    overview: [
      "Writes a Kubernetes `Ingress` for the ingress-nginx controller with the annotations that matter (`proxy-body-size`, timeouts, `ssl-redirect`, rewrite, rate limit, allow list, CORS, basic auth, sticky sessions, backend HTTPS), the cert-manager annotation and TLS secret, and optionally the controller `ConfigMap` (HSTS, TLS protocols, keep-alive, JSON log).",
      "សរសេរ `Ingress` របស់ Kubernetes សម្រាប់ ingress-nginx controller ជាមួយ annotation ដែលសំខាន់ (`proxy-body-size` timeout `ssl-redirect` rewrite ដែនកំណត់អត្រា បញ្ជីអនុញ្ញាត CORS basic auth sticky session backend HTTPS) annotation របស់ cert-manager និង TLS secret និង `ConfigMap` របស់ controller ជាជម្រើស (HSTS, TLS protocol keep-alive log JSON)។",
    ],
    purpose: [
      'Annotations are plain strings with silent mistakes: a number written as `"60s"` instead of `"60"` is ignored or breaks the controller reload. The generator writes valid values, the right `pathType` and `ingressClassName`, and warns about combinations such as `rewrite-target` with `Prefix`.',
      'annotation ជាអក្សរធម្មតាដែលមានកំហុសស្ងាត់៖ លេខដែលសរសេរជា `"60s"` ជំនួស `"60"` ត្រូវបានមិនអើពើ ឬបំបែក reload របស់ controller។ ឧបករណ៍បង្កើតសរសេរតម្លៃត្រឹមត្រូវ `pathType` និង `ingressClassName` ត្រឹមត្រូវ ហើយព្រមានអំពីការផ្សំដូច `rewrite-target` ជាមួយ `Prefix`។',
    ],
    whenToUse: [
      "Use it when the community ingress-nginx controller (`kubernetes.github.io/ingress-nginx`) runs in your cluster. It is not for the F5 NGINX Ingress Controller (different annotations, `nginx.org/...`) nor for Gateway API.",
      "ប្រើពេល ingress-nginx controller សហគមន៍ (`kubernetes.github.io/ingress-nginx`) ដំណើរការក្នុង cluster របស់អ្នក។ វាមិនសម្រាប់ F5 NGINX Ingress Controller (annotation ផ្សេង `nginx.org/...`) ឬ Gateway API ទេ។",
    ],
    steps: [
      [
        "Enter name, namespace, host, path, the Service name and port (the Service must be in the same namespace).",
        "បញ្ចូលឈ្មោះ namespace host path ឈ្មោះ Service និង port (Service ត្រូវនៅក្នុង namespace ដូចគ្នា)។",
      ],
      [
        "Enable TLS with the secret name; set a ClusterIssuer if cert-manager is installed.",
        "បើក TLS ជាមួយឈ្មោះ secret; កំណត់ ClusterIssuer បើ cert-manager ត្រូវបានដំឡើង។",
      ],
      ["Tick limits, auth, CORS, WebSocket (long timeouts) as needed.", "ធីកដែនកំណត់ auth CORS WebSocket (timeout វែង) តាមត្រូវការ។"],
      [
        "Apply with `kubectl apply -f`, then describe the Ingress and look at the controller log.",
        "អនុវត្តដោយ `kubectl apply -f` បន្ទាប់មក describe Ingress ហើយមើល log របស់ controller។",
      ],
    ],
    common: ["nginxVersion", "edition"],
    options: [
      ["name", ["Ingress name (`metadata.name`).", "ឈ្មោះ Ingress (`metadata.name`)។"], "my-app"],
      ["namespace", ["Namespace of the Ingress and of its Service.", "namespace នៃ Ingress និង Service របស់វា។"], "default"],
      ["host", ["Host name of the rule.", "ឈ្មោះ host នៃច្បាប់។"], "app.example.com"],
      ["path", ["Path of the rule.", "path នៃច្បាប់។"], "/"],
      [
        "pathType",
        [
          "`Prefix` (path segments), `Exact` or `ImplementationSpecific` (the controller decides; needed for regex rewrites).",
          "`Prefix` (ផ្នែក path) `Exact` ឬ `ImplementationSpecific` (controller សម្រេច; ត្រូវការសម្រាប់ rewrite regex)។",
        ],
        "Prefix",
        ["Prefix", "Exact", "ImplementationSpecific"],
      ],
      ["service", ["Backend Service name.", "ឈ្មោះ Service backend។"], "my-app"],
      ["port", ["Service port (number).", "port របស់ Service (លេខ)។"], "80", ["1-65535"]],
      [
        "ingressClass",
        [
          "`spec.ingressClassName` of your controller (`kubectl get ingressclass`).",
          "`spec.ingressClassName` នៃ controller របស់អ្នក (`kubectl get ingressclass`)។",
        ],
        "nginx",
      ],
      ["tls", ["Adds the `tls` section for the host.", "បន្ថែមផ្នែក `tls` សម្រាប់ host។"], "true"],
      [
        "tlsSecret",
        ["Name of the TLS Secret (created by cert-manager or by you).", "ឈ្មោះ TLS Secret (បង្កើតដោយ cert-manager ឬដោយអ្នក)។"],
        "my-app-tls",
      ],
      [
        "clusterIssuer",
        [
          "cert-manager `ClusterIssuer` name for the `cert-manager.io/cluster-issuer` annotation; empty = none.",
          "ឈ្មោះ `ClusterIssuer` របស់ cert-manager សម្រាប់ annotation `cert-manager.io/cluster-issuer`; ទទេ = គ្មាន។",
        ],
        "letsencrypt-prod",
      ],
      ["sslRedirect", ["`nginx.ingress.kubernetes.io/ssl-redirect`.", "`nginx.ingress.kubernetes.io/ssl-redirect`។"], "true"],
      ["bodySize", ["`proxy-body-size` (the 1m default blocks uploads).", "`proxy-body-size` (លំនាំដើម 1m ទប់ upload)។"], "10m"],
      ["readTimeout", ["`proxy-read-timeout` in seconds (plain number).", "`proxy-read-timeout` ជាវិនាទី (លេខធម្មតា)។"], "60", ["1-86400"]],
      ["sendTimeout", ["`proxy-send-timeout` in seconds.", "`proxy-send-timeout` ជាវិនាទី។"], "60", ["1-86400"]],
      ["connectTimeout", ["`proxy-connect-timeout` in seconds.", "`proxy-connect-timeout` ជាវិនាទី។"], "5", ["1-600"]],
      [
        "websocket",
        [
          "Long `proxy-read-timeout`/`proxy-send-timeout` (3600) so WebSocket connections are not cut; ingress-nginx passes `Upgrade` automatically.",
          "`proxy-read-timeout`/`proxy-send-timeout` វែង (3600) ដើម្បីកុំឲ្យការតភ្ជាប់ WebSocket ត្រូវបានកាត់; ingress-nginx បញ្ជូន `Upgrade` ដោយស្វ័យប្រវត្តិ។",
        ],
        "false",
      ],
      [
        "rewrite",
        [
          "`rewrite-target: /$2` with a regex path `/prefix(/|$)(.*)` (strips the prefix; pathType becomes `ImplementationSpecific`).",
          "`rewrite-target: /$2` ជាមួយ path regex `/prefix(/|$)(.*)` (ដក prefix; pathType ក្លាយជា `ImplementationSpecific`)។",
        ],
        "false",
      ],
      ["rps", ["`limit-rps` per client IP; 0 = off.", "`limit-rps` ក្នុងមួយ IP របស់ client; 0 = បិទ។"], "0", ["0-100000"]],
      [
        "connections",
        ["`limit-connections` per client IP; 0 = off.", "`limit-connections` ក្នុងមួយ IP របស់ client; 0 = បិទ។"],
        "0",
        ["0-100000"],
      ],
      [
        "allowList",
        ["`whitelist-source-range`: comma separated CIDRs; empty = everyone.", "`whitelist-source-range`៖ CIDR ញែកដោយក្បៀស; ទទេ = គ្រប់គ្នា។"],
        "",
      ],
      ["cors", ["`enable-cors` with the origin below.", "`enable-cors` ជាមួយ origin ខាងក្រោម។"], "false"],
      [
        "corsOrigin",
        [
          "`cors-allow-origin`; use an exact origin, not `*` with credentials.",
          "`cors-allow-origin`; ប្រើ origin ពិតប្រាកដ មិនមែន `*` ជាមួយ credential។",
        ],
        "https://app.example.com",
      ],
      [
        "basicAuth",
        [
          "`auth-type: basic` with `auth-secret` (the Secret holds an `auth` key with an htpasswd line).",
          "`auth-type: basic` ជាមួយ `auth-secret` (Secret មាន key `auth` ជាមួយបន្ទាត់ htpasswd)។",
        ],
        "false",
      ],
      ["authSecret", ["Name of the basic-auth Secret.", "ឈ្មោះ Secret basic-auth។"], "basic-auth"],
      [
        "stickySession",
        ["Cookie affinity (`affinity: cookie`, `session-cookie-*`).", "cookie affinity (`affinity: cookie`, `session-cookie-*`)។"],
        "false",
      ],
      ["backendHttps", ["`backend-protocol: HTTPS` when the pods speak TLS.", "`backend-protocol: HTTPS` ពេល pod និយាយ TLS។"], "false"],
      [
        "configMap",
        [
          "Also outputs the controller `ConfigMap` (`use-forwarded-headers`, HSTS, `ssl-protocols`, keep-alive, JSON logs); apply it only if you own the controller.",
          "ក៏បង្កើត `ConfigMap` របស់ controller (`use-forwarded-headers` HSTS `ssl-protocols` keep-alive log JSON); អនុវត្តវាតែបើអ្នកជាម្ចាស់ controller។",
        ],
        "true",
      ],
    ],
    directives: ["proxy_read_timeout", "client_max_body_size", "limit_req", "limit_conn"],
    basic: [
      ex(
        ["Ingress with TLS from cert-manager", "Ingress ជាមួយ TLS ពី cert-manager"],
        `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: my-app
  namespace: default
  annotations:
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
    nginx.ingress.kubernetes.io/proxy-connect-timeout: "5"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "60"
    nginx.ingress.kubernetes.io/proxy-send-timeout: "60"
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
spec:
  ingressClassName: nginx
  tls:
    - hosts:
        - app.example.com
      secretName: my-app-tls
  rules:
    - host: app.example.com
      http:
        paths:
          - path: "/"
            pathType: Prefix
            backend:
              service:
                name: my-app
                port:
                  number: 80`,
        {
          lang: "yaml",
          output:
            "$ kubectl apply -f my-app-ingress.yaml\ningress.networking.k8s.io/my-app created\n$ kubectl -n default describe ingress my-app | grep -A3 Rules",
        },
      ),
    ],
    advanced: [
      ex(
        ["Strip a prefix, rate limit and restrict sources", "ដក prefix កំណត់អត្រា និងដាក់កំហិតប្រភព"],
        `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: api
  namespace: default
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /$2
    nginx.ingress.kubernetes.io/limit-rps: "20"
    nginx.ingress.kubernetes.io/limit-connections: "10"
    nginx.ingress.kubernetes.io/whitelist-source-range: "10.0.0.0/8,203.0.113.0/24"
spec:
  ingressClassName: nginx
  rules:
    - host: app.example.com
      http:
        paths:
          - path: /api(/|$)(.*)
            pathType: ImplementationSpecific
            backend:
              service:
                name: api
                port:
                  number: 8080`,
        {
          lang: "yaml",
          description: [
            "`/api/users` reaches the Service as `/users`. In controller 1.12+ regex paths are validated: keep the regex simple.",
            "`/api/users` ទៅដល់ Service ជា `/users`។ ក្នុង controller 1.12+ path regex ត្រូវបានផ្ទៀងផ្ទាត់៖ ទុក regex ឲ្យសាមញ្ញ។",
          ],
        },
      ),
      ex(
        ["Inspect what the controller really generated", "ពិនិត្យអ្វីដែល controller បានបង្កើតពិតប្រាកដ"],
        `kubectl apply -f my-app-ingress.yaml
kubectl -n default describe ingress my-app
kubectl -n ingress-nginx logs deploy/ingress-nginx-controller --tail=50
kubectl -n ingress-nginx exec deploy/ingress-nginx-controller -- nginx -T | grep -A5 app.example.com`,
        { lang: "bash" },
      ),
    ],
    useCases: [
      [
        "Expose an API with a body limit, rate limit and an allow-list of office networks.",
        "បង្ហាញ API ជាមួយដែនកំណត់ body ដែនកំណត់អត្រា និងបញ្ជីអនុញ្ញាតនៃបណ្តាញការិយាល័យ។",
      ],
      ["Get Let's Encrypt certificates automatically with cert-manager.", "ទទួល certificate Let's Encrypt ដោយស្វ័យប្រវត្តិជាមួយ cert-manager។"],
    ],
    practices: [
      [
        "Prefer `ingressClassName` to the old `kubernetes.io/ingress.class` annotation.",
        "ពេញចិត្ត `ingressClassName` ជាងការ annotation `kubernetes.io/ingress.class` ចាស់។",
      ],
      [
        "Keep per-Ingress annotations minimal; global defaults belong in the controller ConfigMap.",
        "ទុក annotation ក្នុងមួយ Ingress តិចបំផុត; លំនាំដើមសកលជារបស់ ConfigMap របស់ controller។",
      ],
      [
        "Run `kubectl apply --dry-run=server -f file.yaml` to let the admission webhook validate it.",
        "ដំណើរការ `kubectl apply --dry-run=server -f file.yaml` ដើម្បីឲ្យ admission webhook ផ្ទៀងផ្ទាត់វា។",
      ],
    ],
    errors: [
      [
        ["`503 Service Temporarily Unavailable` from the ingress", "`503 Service Temporarily Unavailable` ពី ingress"],
        [
          "The Service has no ready endpoints (selector mismatch, failing readiness probe).",
          "Service គ្មាន endpoint ដែលរួចរាល់ (selector មិនត្រូវ readiness probe បរាជ័យ)។",
        ],
        ["`kubectl get endpoints my-app`; fix labels or the probe.", "`kubectl get endpoints my-app`; ជួសជុល label ឬ probe។"],
      ],
      [
        ["`413 Request Entity Too Large`", "`413 Request Entity Too Large`"],
        ["`proxy-body-size` defaults to 1m.", "`proxy-body-size` លំនាំដើម 1m។"],
        ["Set `bodySize`.", "កំណត់ `bodySize`។"],
      ],
      [
        [
          'Certificate stays `False` / "Kubernetes Ingress Controller Fake Certificate"',
          'Certificate នៅ `False` / "Kubernetes Ingress Controller Fake Certificate"',
        ],
        [
          "The Secret does not exist yet: cert-manager has not issued (DNS not pointing, HTTP-01 blocked).",
          "Secret មិនទាន់មាន៖ cert-manager មិនទាន់ចេញ (DNS មិនចង្អុល HTTP-01 ត្រូវបានទប់)។",
        ],
        [
          "`kubectl describe certificate my-app-tls`; `kubectl get challenges`; check the DNS and the `ssl-redirect` for `/.well-known`.",
          "`kubectl describe certificate my-app-tls`; `kubectl get challenges`; ពិនិត្យ DNS និង `ssl-redirect` សម្រាប់ `/.well-known`។",
        ],
      ],
      [
        [
          '`admission webhook "validate.nginx.ingress.kubernetes.io" denied the request`',
          '`admission webhook "validate.nginx.ingress.kubernetes.io" denied the request`',
        ],
        [
          "An annotation value or the generated nginx snippet is invalid or snippet annotations are disabled.",
          "តម្លៃ annotation ឬ snippet nginx ដែលបង្កើតមិនត្រឹមត្រូវ ឬ snippet annotation ត្រូវបានបិទ។",
        ],
        [
          "Read the message; avoid `configuration-snippet` (disabled by default in recent versions) and use standard annotations or the ConfigMap.",
          "អានសារ; ចៀសវាង `configuration-snippet` (បិទតាមលំនាំដើមក្នុងកំណែថ្មី) ហើយប្រើ annotation ស្តង់ដា ឬ ConfigMap។",
        ],
      ],
    ],
    security: [
      [
        "Never commit Secrets (TLS keys, htpasswd) to git; create them with `kubectl create secret` or an external secret manager. The tool never writes Secret data.",
        "កុំ commit Secret (key TLS htpasswd) ទៅ git ដាច់ខាត; បង្កើតវាដោយ `kubectl create secret` ឬអ្នកគ្រប់គ្រង secret ខាងក្រៅ។ ឧបករណ៍មិនដែលសរសេរទិន្នន័យ Secret ទេ។",
      ],
      [
        "Snippet annotations (`configuration-snippet`, `server-snippet`) let anyone who can edit Ingresses inject nginx config: they are off by default for good reason.",
        "snippet annotation (`configuration-snippet`, `server-snippet`) អនុញ្ញាតឲ្យអ្នកដែលកែ Ingress ចាក់ config nginx៖ ពួកវាបិទតាមលំនាំដើមដោយមូលហេតុល្អ។",
      ],
      ["Use NetworkPolicies so only the controller reaches your pods.", "ប្រើ NetworkPolicy ដើម្បីឲ្យមានតែ controller ទៅដល់ pod របស់អ្នក។"],
    ],
    compat: [
      [
        "ingress-nginx",
        [
          "Annotations are for the community controller `registry.k8s.io/ingress-nginx` (prefix `nginx.ingress.kubernetes.io/`). The F5 NGINX Ingress Controller uses `nginx.org/` and `VirtualServer` resources. Ingress API `networking.k8s.io/v1` needs Kubernetes 1.19+. ingress-nginx is being retired in March 2026 per the Kubernetes project: plan a migration to another controller or Gateway API.",
          "annotation សម្រាប់ controller សហគមន៍ `registry.k8s.io/ingress-nginx` (prefix `nginx.ingress.kubernetes.io/`)។ F5 NGINX Ingress Controller ប្រើ `nginx.org/` និងធនធាន `VirtualServer`។ Ingress API `networking.k8s.io/v1` ត្រូវការ Kubernetes 1.19+។ ingress-nginx កំពុងត្រូវបានលុបចោលក្នុងខែមីនា 2026 តាមគម្រោង Kubernetes៖ រៀបចំផែនការធ្វើចំណាកស្រុកទៅ controller ផ្សេង ឬ Gateway API។",
        ],
      ],
    ],
    limitations: [
      [
        "Output is YAML text; nothing is applied to a cluster. Validate with `kubectl apply --dry-run=server`.",
        "លទ្ធផលជាអក្សរ YAML; គ្មានអ្វីត្រូវបានអនុវត្តទៅ cluster ទេ។ ផ្ទៀងផ្ទាត់ដោយ `kubectl apply --dry-run=server`។",
      ],
    ],
    verify: [
      [["Validate against the API server", "ផ្ទៀងផ្ទាត់ជាមួយ API server"], "kubectl apply --dry-run=server -f my-app-ingress.yaml"],
      [["Endpoints behind the Service", "endpoint ក្រោយ Service"], "kubectl -n default get endpoints my-app"],
      [["Controller log", "log របស់ controller"], "kubectl -n ingress-nginx logs deploy/ingress-nginx-controller --tail=50"],
      [
        ["Test the host without DNS", "សាកល្បង host ដោយគ្មាន DNS"],
        "curl -sSI --resolve app.example.com:443:<INGRESS_IP> https://app.example.com/",
      ],
    ],
    links: [
      [
        ["ingress-nginx: annotations", "ingress-nginx: annotations"],
        "https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/annotations/",
      ],
      [
        ["ingress-nginx: ConfigMap", "ingress-nginx: ConfigMap"],
        "https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/configmap/",
      ],
      [["Kubernetes: Ingress", "Kubernetes: Ingress"], "https://kubernetes.io/docs/concepts/services-networking/ingress/"],
      [["cert-manager", "cert-manager"], "https://cert-manager.io/docs/"],
    ],
    related: [
      "nginx-docker-nginx-generator",
      "nginx-docker-compose-nginx-generator",
      "nginx-rate-limit-generator",
      "nginx-cors-config-generator",
      "nginx-basic-authentication-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ installation commands
  {
    slug: "nginx-installation-command-generator",
    overview: [
      "Creates a copyable command list to install nginx on Ubuntu, Debian, RHEL/Rocky/Alma, Fedora, Amazon Linux, Alpine, Arch, openSUSE, macOS (Homebrew), FreeBSD, Windows or Docker, from the official nginx.org repository (stable or mainline) or from the distribution, with service start, firewall, certbot, optional modules and verification.",
      "បង្កើតបញ្ជីពាក្យបញ្ជាដែលចម្លងបាន ដើម្បីដំឡើង nginx លើ Ubuntu, Debian, RHEL/Rocky/Alma, Fedora, Amazon Linux, Alpine, Arch, openSUSE, macOS (Homebrew) FreeBSD, Windows ឬ Docker ពី repository nginx.org ផ្លូវការ (stable ឬ mainline) ឬពី distribution ជាមួយការចាប់ផ្តើម service firewall certbot module ជាជម្រើស និងការផ្ទៀងផ្ទាត់។",
    ],
    purpose: [
      "Distribution packages are often one or two release lines behind. The official repository gives current security fixes, but needs the signing key, pinning and the right codename. The generator writes these steps correctly for your OS so that you do not copy outdated blog commands.",
      "កញ្ចប់ distribution ជាញឹកញាប់នៅពីក្រោយមួយឬពីរបន្ទាត់ចេញផ្សាយ។ repository ផ្លូវការផ្តល់ការជួសជុលសុវត្ថិភាពបច្ចុប្បន្ន ប៉ុន្តែត្រូវការ signing key pinning និង codename ត្រឹមត្រូវ។ ឧបករណ៍បង្កើតសរសេរជំហានទាំងនេះត្រឹមត្រូវសម្រាប់ OS របស់អ្នក ដើម្បីកុំឲ្យអ្នកចម្លងពាក្យបញ្ជាប្លុកដែលហួសសម័យ។",
    ],
    whenToUse: [
      "Use it for a new server, a CI image or when you must upgrade from a distribution package to the official one. Read the commands before you run them: they use `sudo`.",
      "ប្រើសម្រាប់ម៉ាស៊ីនមេថ្មី image CI ឬពេលអ្នកត្រូវធ្វើបច្ចុប្បន្នភាពពីកញ្ចប់ distribution ទៅកញ្ចប់ផ្លូវការ។ អានពាក្យបញ្ជាមុនដំណើរការ៖ ពួកវាប្រើ `sudo`។",
    ],
    steps: [
      [
        "Choose the operating system and the source: `official` (nginx.org) or `distro`.",
        "ជ្រើសប្រព័ន្ធប្រតិបត្តិការ និងប្រភព៖ `official` (nginx.org) ឬ `distro`។",
      ],
      [
        "Choose `stable` (even minor, bug and security fixes only) or `mainline` (newest features).",
        "ជ្រើស `stable` (minor គូ តែការជួសជុល bug និងសុវត្ថិភាព) ឬ `mainline` (មុខងារថ្មីបំផុត)។",
      ],
      [
        "Switch on firewall, certbot, modules and verification as needed and copy the block.",
        "បើក firewall certbot module និងការផ្ទៀងផ្ទាត់តាមត្រូវការ ហើយចម្លង block។",
      ],
      [
        "Run on the server; at the end `nginx -v`, `sudo nginx -t` and `curl -I http://localhost` confirm the installation.",
        "ដំណើរការលើម៉ាស៊ីនមេ; នៅចុងក្រោយ `nginx -v` `sudo nginx -t` និង `curl -I http://localhost` បញ្ជាក់ការដំឡើង។",
      ],
    ],
    common: [],
    options: [
      [
        "os",
        [
          "Target system: ubuntu, debian, rhel (also Rocky/Alma/CentOS Stream), fedora, amazon, alpine, arch, opensuse, macos, freebsd, windows, docker.",
          "ប្រព័ន្ធគោលដៅ៖ ubuntu, debian, rhel (ក៏ Rocky/Alma/CentOS Stream) fedora, amazon, alpine, arch, opensuse, macos, freebsd, windows, docker។",
        ],
        "ubuntu",
        ["ubuntu", "debian", "rhel", "fedora", "amazon", "alpine", "arch", "opensuse", "macos", "freebsd", "windows", "docker"],
      ],
      [
        "method",
        [
          "`official` adds the nginx.org repository (key, source line, pinning); `distro` uses the system repository.",
          "`official` បន្ថែម repository nginx.org (key បន្ទាត់ប្រភព pinning); `distro` ប្រើ repository ប្រព័ន្ធ។",
        ],
        "official",
        ["official", "distro"],
      ],
      [
        "channel",
        [
          "`stable` (even version numbers such as 1.28) or `mainline` (odd, such as 1.29). Official method only.",
          "`stable` (លេខកំណែគូ ដូច 1.28) ឬ `mainline` (សេស ដូច 1.29)។ វិធី official តែប៉ុណ្ណោះ។",
        ],
        "stable",
        ["stable", "mainline"],
      ],
      [
        "start",
        [
          "Enable and start the service (`systemctl enable --now nginx`, `rc-update`, `brew services`).",
          "បើក និងចាប់ផ្តើម service (`systemctl enable --now nginx`, `rc-update`, `brew services`)។",
        ],
        "true",
      ],
      [
        "firewall",
        [
          "Open ports 80 and 443 (`ufw allow 'Nginx Full'`, `firewall-cmd --permanent --add-service=http --add-service=https`).",
          "បើក port 80 និង 443 (`ufw allow 'Nginx Full'`, `firewall-cmd --permanent --add-service=http --add-service=https`)។",
        ],
        "true",
      ],
      [
        "verify",
        ["Append `nginx -v`, `nginx -t` and `curl -I http://localhost`.", "បន្ថែម `nginx -v` `nginx -t` និង `curl -I http://localhost`។"],
        "true",
      ],
      [
        "certbot",
        [
          "Also install certbot and its nginx plugin (snap or distribution package).",
          "ក៏ដំឡើង certbot និង plugin nginx របស់វា (snap ឬកញ្ចប់ distribution)។",
        ],
        "false",
      ],
      [
        "modules",
        [
          "Install extra modules (njs, GeoIP, image filter) where the OS has packages.",
          "ដំឡើង module បន្ថែម (njs, GeoIP, image filter) ពេល OS មានកញ្ចប់។",
        ],
        "false",
      ],
    ],
    basic: [
      ex(
        ["Ubuntu, official stable repository", "Ubuntu repository stable ផ្លូវការ"],
        `sudo apt update
sudo apt install -y curl gnupg2 ca-certificates lsb-release ubuntu-keyring
curl -fsSL https://nginx.org/keys/nginx_signing.key | gpg --dearmor | sudo tee /usr/share/keyrings/nginx-archive-keyring.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/nginx-archive-keyring.gpg] http://nginx.org/packages/ubuntu $(lsb_release -cs) nginx" | sudo tee /etc/apt/sources.list.d/nginx.list
printf "Package: *\\nPin: origin nginx.org\\nPin: release o=nginx\\nPin-Priority: 900\\n" | sudo tee /etc/apt/preferences.d/99nginx
sudo apt update
sudo apt install -y nginx
sudo ufw allow 'Nginx Full'   # or: sudo ufw allow 80,443/tcp
sudo systemctl enable --now nginx
nginx -v
sudo nginx -t
curl -I http://localhost`,
        {
          lang: "bash",
          output:
            "nginx version: nginx/1.28.0\nnginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\nHTTP/1.1 200 OK\nServer: nginx/1.28.0",
          description: [
            "The pin makes `apt` prefer nginx.org over the Ubuntu package of the same name.",
            "pin ធ្វើឲ្យ `apt` ពេញចិត្ត nginx.org ជាងកញ្ចប់ Ubuntu ដែលមានឈ្មោះដូចគ្នា។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["RHEL / Rocky / Alma with the official repository", "RHEL / Rocky / Alma ជាមួយ repository ផ្លូវការ"],
        `sudo dnf install -y yum-utils
sudo tee /etc/yum.repos.d/nginx.repo >/dev/null <<'EOF'
[nginx-stable]
name=nginx stable repo
baseurl=http://nginx.org/packages/rhel/$releasever/$basearch/
gpgcheck=1
enabled=1
gpgkey=https://nginx.org/keys/nginx_signing.key
module_hotfixes=true
EOF
sudo dnf install -y nginx
sudo firewall-cmd --permanent --add-service=http --add-service=https && sudo firewall-cmd --reload
sudo systemctl enable --now nginx
sudo setsebool -P httpd_can_network_connect 1   # only if nginx proxies to backends`,
        {
          lang: "bash",
          description: [
            "The last line is needed under SELinux when nginx proxies to an application server.",
            "បន្ទាត់ចុងក្រោយត្រូវការក្រោម SELinux ពេល nginx proxy ទៅម៉ាស៊ីនមេកម្មវិធី។",
          ],
        },
      ),
      ex(
        ["Docker: run the official image", "Docker: ដំណើរការ image ផ្លូវការ"],
        `docker run -d --name web -p 80:80 -v "$PWD/html:/usr/share/nginx/html:ro" nginx:1.28-alpine
curl -I http://localhost`,
        { lang: "bash" },
      ),
    ],
    useCases: [
      ["Provision a fresh VPS in two minutes with a pinned official repository.", "រៀបចំ VPS ថ្មីក្នុងពីរនាទីជាមួយ repository ផ្លូវការដែលបាន pin។"],
      [
        "Switch an Ubuntu host from the old distribution package to the stable line without losing `/etc/nginx`.",
        "ប្តូរម៉ាស៊ីន Ubuntu ពីកញ្ចប់ distribution ចាស់ទៅបន្ទាត់ stable ដោយមិនបាត់ `/etc/nginx`។",
      ],
    ],
    practices: [
      [
        "Prefer `stable` for production; `mainline` gets features first but is not meant to be older-compatible.",
        "ពេញចិត្ត `stable` សម្រាប់ production; `mainline` ទទួលមុខងារមុន ប៉ុន្តែមិនមានគោលបំណងឲ្យឆបគ្នាជាមួយចាស់ទេ។",
      ],
      [
        "Back up `/etc/nginx` before switching sources (`sudo cp -a /etc/nginx /etc/nginx.bak`).",
        "បម្រុងទុក `/etc/nginx` មុនប្តូរប្រភព (`sudo cp -a /etc/nginx /etc/nginx.bak`)។",
      ],
      [
        "Check the signing key fingerprint on nginx.org before you trust the repository.",
        "ពិនិត្យ fingerprint នៃ signing key នៅ nginx.org មុនអ្នកទុកចិត្ត repository។",
      ],
    ],
    errors: [
      [
        ["`E: Unable to locate package nginx` or the old version installs", "`E: Unable to locate package nginx` ឬកំណែចាស់ត្រូវបានដំឡើង"],
        [
          "Missing `apt update`, wrong codename, or the pin is absent so the distribution wins.",
          "ខ្វះ `apt update` codename ខុស ឬខ្វះ pin ដូច្នេះ distribution ឈ្នះ។",
        ],
        ["Run the commands in order; check `apt-cache policy nginx`.", "ដំណើរការពាក្យបញ្ជាតាមលំដាប់; ពិនិត្យ `apt-cache policy nginx`។"],
      ],
      [
        [
          "`nginx: [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)` at start",
          "`nginx: [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)` ពេលចាប់ផ្តើម",
        ],
        ["Apache or another service owns port 80.", "Apache ឬ service ផ្សេងកាន់ port 80។"],
        [
          "`sudo ss -ltnp | grep ':80'`; stop the other service or change `listen`.",
          "`sudo ss -ltnp | grep ':80'`; បញ្ឈប់ service ផ្សេង ឬផ្លាស់ប្តូរ `listen`។",
        ],
      ],
      [
        ["`NO_PUBKEY` / signature errors", "`NO_PUBKEY` / កំហុសហត្ថលេខា"],
        ["The keyring file path or `signed-by` does not match.", "path ឯកសារ keyring ឬ `signed-by` មិនត្រូវគ្នា។"],
        ["Re-download the key to the path used in `signed-by`.", "ទាញយក key ឡើងវិញទៅ path ដែលប្រើក្នុង `signed-by`។"],
      ],
      [
        ["Site unreachable from outside after install", "គេហទំព័រមិនអាចចូលដល់ពីខាងក្រៅក្រោយដំឡើង"],
        ["Cloud security group or firewall blocks 80/443.", "cloud security group ឬ firewall ទប់ 80/443។"],
        ["Open the ports in both the OS firewall and the provider panel.", "បើក port ទាំងក្នុង firewall របស់ OS និងផ្ទាំងអ្នកផ្តល់សេវា។"],
      ],
    ],
    security: [
      [
        "The commands run as root and add a package source: read them, and fetch keys only from `nginx.org`. Never pipe a downloaded script into `sudo sh`.",
        "ពាក្យបញ្ជាដំណើរការជា root ហើយបន្ថែមប្រភពកញ្ចប់៖ អានវា ហើយទាញយក key ពី `nginx.org` តែប៉ុណ្ណោះ។ កុំបញ្ជូន script ដែលបានទាញយកទៅ `sudo sh` ដាច់ខាត។",
      ],
      [
        "After installation harden: `server_tokens off`, TLS 1.2+, security headers, automatic security updates.",
        "ក្រោយការដំឡើងពង្រឹង៖ `server_tokens off` TLS 1.2+ security header ការធ្វើបច្ចុប្បន្នភាពសុវត្ថិភាពដោយស្វ័យប្រវត្តិ។",
      ],
      ["Text only: the tool does not log in to or change any server.", "អក្សរតែប៉ុណ្ណោះ៖ ឧបករណ៍មិនចូល ឬផ្លាស់ប្តូរម៉ាស៊ីនមេណាមួយទេ។"],
    ],
    compat: [
      [
        "nginx.org packages",
        [
          "The official repositories cover current Ubuntu LTS, Debian, RHEL-family, Amazon Linux and Alpine. Windows builds from nginx.org are for testing only (no production support). NGINX Plus uses a separate licensed repository.",
          "repository ផ្លូវការគ្របដណ្តប់ Ubuntu LTS Debian ក្រុម RHEL Amazon Linux និង Alpine បច្ចុប្បន្ន។ build Windows ពី nginx.org សម្រាប់តែការសាកល្បង (គ្មានការគាំទ្រ production)។ NGINX Plus ប្រើ repository ដែលមានអាជ្ញាប័ណ្ណដាច់ដោយឡែក។",
        ],
      ],
    ],
    verify: [
      [["Installed version and build", "កំណែ និង build ដែលបានដំឡើង"], "nginx -V 2>&1 | head -n 3"],
      [["Service state", "ស្ថានភាព service"], "systemctl is-active nginx"],
      [["Listening ports", "port ដែលកំពុងស្តាប់"], "sudo ss -ltnp | grep nginx"],
      [["Package source in use (Debian/Ubuntu)", "ប្រភពកញ្ចប់ដែលកំពុងប្រើ (Debian/Ubuntu)"], "apt-cache policy nginx"],
    ],
    links: [
      [["nginx: Linux packages", "nginx: Linux packages"], "https://nginx.org/en/linux_packages.html"],
      [["nginx: Installing nginx", "nginx: Installing nginx"], "https://nginx.org/en/docs/install.html"],
      [["Certbot", "Certbot"], "https://certbot.eff.org/"],
    ],
    related: [
      "nginx-management-command-generator",
      "nginx-version-checker",
      "nginx-docker-nginx-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-cron-schedule-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ management commands
  {
    slug: "nginx-management-command-generator",
    overview: [
      "Creates a cheat sheet of operating commands for nginx under systemd, OpenRC, SysV, Homebrew, Windows, Docker, Docker Compose or Kubernetes: service control, test and reload, effective configuration (`nginx -T`, `nginx -V`), logs and quick statistics, signals, ports and connectivity, and troubleshooting (permissions, SELinux, ports in use).",
      "បង្កើតសន្លឹកជំនួយនៃពាក្យបញ្ជាប្រតិបត្តិការសម្រាប់ nginx ក្រោម systemd, OpenRC, SysV, Homebrew, Windows, Docker, Docker Compose ឬ Kubernetes៖ ការគ្រប់គ្រង service សាកល្បង និង reload ការកំណត់ពិតប្រាកដ (`nginx -T`, `nginx -V`) log និងស្ថិតិរហ័ស signal port និងការតភ្ជាប់ និងការដោះស្រាយបញ្ហា (សិទ្ធិ SELinux port ដែលកំពុងប្រើ)។",
    ],
    purpose: [
      "The commands differ by platform and a wrong one hurts: `restart` drops connections where `reload` does not; `nginx -s reload` fails inside a container without the right `exec`. The sheet gives the safe sequence (`nginx -t && reload`) in the dialect of your platform.",
      "ពាក្យបញ្ជាខុសគ្នាតាមវេទិកា ហើយមួយខុសធ្វើឲ្យខូច៖ `restart` កាត់ការតភ្ជាប់ ចំណែក `reload` មិនកាត់; `nginx -s reload` បរាជ័យក្នុង container ដោយគ្មាន `exec` ត្រឹមត្រូវ។ សន្លឹកផ្តល់លំដាប់សុវត្ថិភាព (`nginx -t && reload`) ជាសំនួនរបស់វេទិការបស់អ្នក។",
    ],
    whenToUse: [
      "Use it when you onboard to a new server, write a runbook, or need the Kubernetes/Docker equivalent of a systemd command.",
      "ប្រើពេលអ្នកចូលម៉ាស៊ីនមេថ្មី សរសេរ runbook ឬត្រូវការសមមូល Kubernetes/Docker នៃពាក្យបញ្ជា systemd។",
    ],
    steps: [
      [
        "Choose the platform in `manager` and the name of the service, container or deployment (`name`).",
        "ជ្រើសវេទិកាក្នុង `manager` និងឈ្មោះ service container ឬ deployment (`name`)។",
      ],
      [
        "Tick the sections you need: service, reload, config, logs, signals, network, debug.",
        "ធីកផ្នែកដែលអ្នកត្រូវការ៖ service reload config log signal network debug។",
      ],
      [
        "Copy the commands into your runbook; replace `example.com` and paths.",
        "ចម្លងពាក្យបញ្ជាទៅ runbook របស់អ្នក; ជំនួស `example.com` និង path។",
      ],
    ],
    options: [
      [
        "manager",
        [
          "How nginx runs: `systemd`, `openrc`, `sysv`, `brew`, `windows`, `docker`, `compose` (Docker Compose) or `k8s` (kubectl).",
          "របៀបដែល nginx ដំណើរការ៖ `systemd`, `openrc`, `sysv`, `brew`, `windows`, `docker`, `compose` (Docker Compose) ឬ `k8s` (kubectl)។",
        ],
        "systemd",
        ["systemd", "openrc", "sysv", "brew", "windows", "docker", "compose", "k8s"],
      ],
      [
        "name",
        ["Service, container or deployment name used in the commands.", "ឈ្មោះ service container ឬ deployment ដែលប្រើក្នុងពាក្យបញ្ជា។"],
        "nginx",
      ],
      ["service", ["Start, stop, restart, status, enable at boot.", "ចាប់ផ្តើម បញ្ឈប់ ចាប់ផ្តើមឡើងវិញ ស្ថានភាព បើកពេលចាប់ផ្តើមប្រព័ន្ធ។"], "true"],
      ["reload", ["`nginx -t` then reload without dropping connections.", "`nginx -t` បន្ទាប់មក reload ដោយមិនកាត់ការតភ្ជាប់។"], "true"],
      [
        "config",
        [
          "`nginx -T`, `nginx -V` and grep helpers for the effective configuration.",
          "`nginx -T`, `nginx -V` និងជំនួយ grep សម្រាប់ការកំណត់ពិតប្រាកដ។",
        ],
        "true",
      ],
      [
        "logs",
        ["Follow logs, filter errors and quick status/IP statistics with `awk`.", "តាមដាន log ចម្រោះកំហុស និងស្ថិតិ status/IP រហ័សដោយ `awk`។"],
        "true",
      ],
      [
        "signals",
        [
          "`nginx -s reload|reopen|quit|stop` and `kill -USR2/-WINCH` for a live binary upgrade.",
          "`nginx -s reload|reopen|quit|stop` និង `kill -USR2/-WINCH` សម្រាប់ការធ្វើបច្ចុប្បន្នភាព binary ផ្ទាល់។",
        ],
        "true",
      ],
      [
        "network",
        ["`ss`, `curl` and HTTP/2 checks of ports and connectivity.", "`ss`, `curl` និងការពិនិត្យ HTTP/2 នៃ port និងការតភ្ជាប់។"],
        "true",
      ],
      [
        "debug",
        [
          "Permission (`namei -l`), SELinux, port-in-use and master-process checks.",
          "ការពិនិត្យសិទ្ធិ (`namei -l`) SELinux port ដែលកំពុងប្រើ និងដំណើរការ master។",
        ],
        "true",
      ],
    ],
    basic: [
      ex(
        ["systemd: the safe change sequence", "systemd: លំដាប់ផ្លាស់ប្តូរសុវត្ថិភាព"],
        `sudo nginx -t
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl status nginx
sudo tail -n 50 /var/log/nginx/error.log`,
        {
          lang: "bash",
          output:
            "nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n● nginx.service - nginx\n     Active: active (running)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Kubernetes and Docker equivalents", "សមមូល Kubernetes និង Docker"],
        `# Docker
docker exec web nginx -t && docker exec web nginx -s reload
docker logs -f --tail 100 web

# Docker Compose
docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload

# Kubernetes (ingress-nginx)
kubectl -n ingress-nginx exec deploy/ingress-nginx-controller -- nginx -T | head -n 60
kubectl -n ingress-nginx rollout restart deploy/ingress-nginx-controller`,
        { lang: "bash" },
      ),
      ex(
        ["Live binary upgrade without downtime", "ធ្វើបច្ចុប្បន្នភាព binary ផ្ទាល់ដោយគ្មានការដាច់"],
        `sudo cp /usr/sbin/nginx /usr/sbin/nginx.old   # keep the old binary
# install the new binary, then:
sudo kill -USR2 $(cat /var/run/nginx.pid)       # start a new master with the new binary
sudo kill -WINCH $(cat /var/run/nginx.pid.oldbin)  # gracefully stop the old workers
# if all is fine:
sudo kill -QUIT $(cat /var/run/nginx.pid.oldbin)
# if not, roll back:
sudo kill -HUP $(cat /var/run/nginx.pid.oldbin)`,
        {
          lang: "bash",
          description: [
            "Most installations use `systemctl reload`/`restart`; this sequence is for the rare case that you must not drop a single connection.",
            "ការដំឡើងភាគច្រើនប្រើ `systemctl reload`/`restart`; លំដាប់នេះសម្រាប់ករណីកម្រដែលអ្នកមិនត្រូវកាត់ការតភ្ជាប់ណាមួយ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Write the on-call runbook for a team that uses systemd on VMs and kubectl in clusters.",
        "សរសេរ runbook on-call សម្រាប់ក្រុមដែលប្រើ systemd លើ VM និង kubectl ក្នុង cluster។",
      ],
      ["Find out who owns port 80 when nginx will not start.", "រកថាអ្នកណាកាន់ port 80 ពេល nginx មិនចាប់ផ្តើម។"],
    ],
    practices: [
      ["Always `nginx -t` before `reload`; chain them with `&&`.", "`nginx -t` ជានិច្ចមុន `reload`; ភ្ជាប់វាដោយ `&&`។"],
      [
        "Prefer `reload` to `restart`: workers finish their requests and the new configuration starts.",
        "ពេញចិត្ត `reload` ជាង `restart`៖ worker បញ្ចប់សំណើរបស់វា ហើយការកំណត់ថ្មីចាប់ផ្តើម។",
      ],
      [
        "Use `nginx -T` when a setting seems ignored: it shows every included file in order.",
        "ប្រើ `nginx -T` ពេលការកំណត់ហាក់មិនអើពើ៖ វាបង្ហាញឯកសារដែលបាន include ទាំងអស់តាមលំដាប់។",
      ],
    ],
    errors: [
      [
        ["`nginx: [emerg] ...` on reload and the old config keeps running", "`nginx: [emerg] ...` ពេល reload ហើយ config ចាស់បន្តដំណើរការ"],
        [
          "The new configuration is invalid; nginx refuses to apply it (safe behaviour).",
          "ការកំណត់ថ្មីមិនត្រឹមត្រូវ; nginx បដិសេធមិនអនុវត្ត (អាកប្បកិរិយាសុវត្ថិភាព)។",
        ],
        ["Read the file and line in the message; fix; `nginx -t` again.", "អានឯកសារ និងបន្ទាត់ក្នុងសារ; ជួសជុល; `nginx -t` ម្តងទៀត។"],
      ],
      [
        [
          '`open() "/run/nginx.pid" failed (2: No such file or directory)` on `nginx -s`',
          '`open() "/run/nginx.pid" failed (2: No such file or directory)` លើ `nginx -s`',
        ],
        ["nginx is not running, or the pid path differs.", "nginx មិនដំណើរការ ឬ path pid ខុស។"],
        ["`nginx -V 2>&1 | grep -o 'pid-path=[^ ]*'`; start the service.", "`nginx -V 2>&1 | grep -o 'pid-path=[^ ]*'`; ចាប់ផ្តើម service។"],
      ],
      [
        [
          "`Job for nginx.service failed because the control process exited with error code`",
          "`Job for nginx.service failed because the control process exited with error code`",
        ],
        ["Configuration error or port conflict at start.", "កំហុសការកំណត់ ឬការប៉ះទង្គិច port ពេលចាប់ផ្តើម។"],
        ["`sudo nginx -t`; `sudo journalctl -xeu nginx`.", "`sudo nginx -t`; `sudo journalctl -xeu nginx`។"],
      ],
      [
        ["`kubectl exec` says `nginx: command not found`", "`kubectl exec` និយាយ `nginx: command not found`"],
        ["The pod is not an nginx container (for example an application).", "pod មិនមែន container nginx (ឧទាហរណ៍កម្មវិធី)។"],
        [
          "Use the controller deployment name and namespace (`-n ingress-nginx`).",
          "ប្រើឈ្មោះ deployment របស់ controller និង namespace (`-n ingress-nginx`)។",
        ],
      ],
    ],
    security: [
      [
        "Commands run with `sudo`: do not paste them blindly into production; `nginx -T` prints the whole configuration including secrets such as basic-auth paths and keys' file names.",
        "ពាក្យបញ្ជាដំណើរការជាមួយ `sudo`៖ កុំបិទភ្ជាប់ពួកវាងងឹតងងល់ទៅ production; `nginx -T` បោះពុម្ពការកំណត់ទាំងមូល រួមទាំងអាថ៌កំបាំងដូចជា path basic-auth និងឈ្មោះឯកសារនៃ key។",
      ],
      ["Redact `nginx -T` output before you share it in a ticket.", "លុបលទ្ធផល `nginx -T` មុនចែករំលែកក្នុង ticket។"],
      ["Text only: the tool does not connect to your server.", "អក្សរតែប៉ុណ្ណោះ៖ ឧបករណ៍មិនតភ្ជាប់ទៅម៉ាស៊ីនមេរបស់អ្នកទេ។"],
    ],
    verify: [
      [["Is the master process running?", "តើដំណើរការ master កំពុងដំណើរការឬទេ?"], "ps aux | grep '[n]ginx: master'"],
      [["Which files are loaded?", "ឯកសារណាត្រូវបានផ្ទុក?"], "sudo nginx -T 2>/dev/null | grep -E '^# configuration file'"],
      [["Windows (PowerShell): service and test", "Windows (PowerShell)៖ service និងសាកល្បង"], "Get-Process nginx; .\\nginx.exe -t"],
    ],
    links: [
      [["nginx: Controlling nginx", "nginx: Controlling nginx"], `${NGINX_ORG}control.html`],
      [["nginx: Command-line parameters", "nginx: Command-line parameters"], `${NGINX_ORG}switches.html`],
      [["systemctl manual", "ឯកសារណែនាំ systemctl"], "https://man7.org/linux/man-pages/man1/systemctl.1.html"],
    ],
    related: [
      "nginx-installation-command-generator",
      "nginx-cron-schedule-generator",
      "nginx-error-troubleshooter",
      "nginx-config-validator",
      "nginx-log-rotation-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------ cron schedule
  {
    slug: "nginx-cron-schedule-generator",
    overview: [
      "Writes the scheduled maintenance of an nginx host: `/etc/cron.d/nginx-maintenance` (certbot renewal, scheduled reload, proxy cache clean-up, nightly `/etc/nginx` backup) or a systemd timer for certbot, and `/etc/logrotate.d/nginx`. Every cron line shows the schedule in plain words.",
      "សរសេរការថែទាំតាមកាលវិភាគនៃម៉ាស៊ីន nginx៖ `/etc/cron.d/nginx-maintenance` (ការបន្ត certbot reload តាមកាលវិភាគ ការសម្អាត proxy cache ការបម្រុងទុក `/etc/nginx` រាល់យប់) ឬ systemd timer សម្រាប់ certbot និង `/etc/logrotate.d/nginx`។ បន្ទាត់ cron នីមួយៗបង្ហាញកាលវិភាគជាពាក្យធម្មតា។",
    ],
    purpose: [
      "Certificates expire after 90 days, logs fill disks and caches grow: all of it fails silently unless someone schedules it. A cron file in `/etc/cron.d` needs a user field and a `PATH`, which crontab entries do not: the generator gets those details right.",
      "certificate ផុតកំណត់បន្ទាប់ពី 90 ថ្ងៃ log ពេញថាស ហើយ cache កើនឡើង៖ ទាំងអស់បរាជ័យដោយស្ងាត់ លុះត្រាតែមាននរណាម្នាក់កំណត់កាលវិភាគ។ ឯកសារ cron ក្នុង `/etc/cron.d` ត្រូវការវាល user និង `PATH` ដែល entry crontab មិនត្រូវការ៖ ឧបករណ៍បង្កើតធ្វើព័ត៌មានលម្អិតទាំងនោះឲ្យត្រឹមត្រូវ។",
    ],
    whenToUse: [
      "Use it on a server without a managed platform. Modern certbot packages already install a timer (`systemctl list-timers | grep certbot`): do not add a second one.",
      "ប្រើលើម៉ាស៊ីនមេដែលគ្មានវេទិកាដែលគ្រប់គ្រង។ កញ្ចប់ certbot ទំនើបដំឡើង timer រួចហើយ (`systemctl list-timers | grep certbot`)៖ កុំបន្ថែមទីពីរ។",
    ],
    steps: [
      [
        "Check what exists: `systemctl list-timers`, `ls /etc/cron.d /etc/logrotate.d`.",
        "ពិនិត្យអ្វីដែលមាន៖ `systemctl list-timers`, `ls /etc/cron.d /etc/logrotate.d`។",
      ],
      [
        "Choose the tasks and their schedule; pick an odd minute (`17`) for certbot to avoid the load peak at `:00`.",
        "ជ្រើសកិច្ចការ និងកាលវិភាគរបស់វា; ជ្រើសនាទីចម្លែក (`17`) សម្រាប់ certbot ដើម្បីចៀសវាងចំណុចកំពូលបន្ទុកនៅ `:00`។",
      ],
      [
        "Create each file shown, `chmod 644` it, and test the commands once by hand.",
        "បង្កើតឯកសារនីមួយៗដែលបង្ហាញ `chmod 644` វា ហើយសាកល្បងពាក្យបញ្ជាម្តងដោយដៃ។",
      ],
    ],
    options: [
      ["logrotate", ["Write `/etc/logrotate.d/nginx`.", "សរសេរ `/etc/logrotate.d/nginx`។"], "true"],
      ["rotateEvery", ["`daily`, `weekly` or `monthly`.", "`daily`, `weekly` ឬ `monthly`។"], "daily", ["daily", "weekly", "monthly"]],
      ["keep", ["Number of rotated logs to keep (1 to 365).", "ចំនួន log បង្វិលដែលត្រូវរក្សា (1 ដល់ 365)។"], "14", ["1-365"]],
      ["logGlob", ["Log files to rotate.", "ឯកសារ log ដែលត្រូវបង្វិល។"], "/var/log/nginx/*.log"],
      ["compress", ["`compress` with `delaycompress`.", "`compress` ជាមួយ `delaycompress`។"], "true"],
      [
        "certbot",
        [
          'Schedule `certbot renew --quiet --deploy-hook "systemctl reload nginx"`.',
          'កំណត់កាលវិភាគ `certbot renew --quiet --deploy-hook "systemctl reload nginx"`។',
        ],
        "true",
      ],
      [
        "certMethod",
        [
          "`cron` (`/etc/cron.d`) or `timer` (systemd `.service` + `.timer`).",
          "`cron` (`/etc/cron.d`) ឬ `timer` (systemd `.service` + `.timer`)។",
        ],
        "cron",
        ["cron", "timer"],
      ],
      ["certHour", ["Hour of the certificate renewal (0-23).", "ម៉ោងនៃការបន្ត certificate (0-23)។"], "3", ["0-23"]],
      ["certMinute", ["Minute of the renewal (0-59).", "នាទីនៃការបន្ត (0-59)។"], "17", ["0-59"]],
      [
        "reload",
        [
          "Reload nginx on a schedule: `nginx -t && systemctl reload nginx`.",
          "reload nginx តាមកាលវិភាគ៖ `nginx -t && systemctl reload nginx`។",
        ],
        "false",
      ],
      ["reloadEvery", ["`hourly` or `daily`.", "`hourly` ឬ `daily`។"], "daily", ["hourly", "daily"]],
      [
        "cachePurge",
        [
          "Delete old files of the proxy cache with `find ... -mtime +N -delete`.",
          "លុបឯកសារចាស់នៃ proxy cache ដោយ `find ... -mtime +N -delete`។",
        ],
        "false",
      ],
      ["cacheDir", ["Cache directory (`proxy_cache_path`).", "ថត cache (`proxy_cache_path`)។"], "/var/cache/nginx"],
      ["cacheDays", ["Delete cache files older than this (1 to 365 days).", "លុបឯកសារ cache ចាស់ជាងនេះ (1 ដល់ 365 ថ្ងៃ)។"], "7", ["1-365"]],
      ["backup", ["Nightly `tar` of `/etc/nginx` (keeps 14 copies).", "`tar` រាល់យប់នៃ `/etc/nginx` (រក្សា 14 ច្បាប់ចម្លង)។"], "false"],
      ["backupDir", ["Where the backups are written.", "កន្លែងដែលការបម្រុងទុកត្រូវបានសរសេរ។"], "/var/backups/nginx"],
      [
        "user",
        ["User field of the cron lines in `/etc/cron.d` (usually `root`).", "វាល user នៃបន្ទាត់ cron ក្នុង `/etc/cron.d` (ជាទូទៅ `root`)។"],
        "root",
      ],
      [
        "mailTo",
        ["`MAILTO` for failure mail; empty = none (needs a working MTA).", "`MAILTO` សម្រាប់សំបុត្របរាជ័យ; ទទេ = គ្មាន (ត្រូវការ MTA ដែលដំណើរការ)។"],
        "",
      ],
    ],
    basic: [
      ex(
        ["certbot renewal at 03:17 every day", "ការបន្ត certbot នៅ 03:17 រាល់ថ្ងៃ"],
        `# /etc/cron.d/nginx-maintenance
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin

# Renew certificates (certbot only renews those within 30 days of expiry)
17 3 * * * root certbot renew --quiet --deploy-hook "systemctl reload nginx"`,
        { lang: "text", output: "$ sudo certbot renew --dry-run\nCongratulations, all simulated renewals succeeded" },
      ),
    ],
    advanced: [
      ex(
        ["Cache clean-up and nightly configuration backup", "សម្អាត cache និងការបម្រុងទុកការកំណត់រាល់យប់"],
        `# /etc/cron.d/nginx-maintenance (additional lines)
30 2 * * * root find /var/cache/nginx -type f -mtime +7 -delete
15 1 * * * root tar -czf /var/backups/nginx/etc-nginx-$(date +\\%F).tar.gz -C /etc nginx && find /var/backups/nginx -name 'etc-nginx-*.tar.gz' -mtime +14 -delete`,
        {
          lang: "text",
          description: [
            "In cron files `%` must be escaped as `\\%`, otherwise it ends the command.",
            "ក្នុងឯកសារ cron `%` ត្រូវតែ escape ជា `\\%` បើមិនដូច្នេះវាបញ្ចប់ពាក្យបញ្ជា។",
          ],
        },
      ),
      ex(
        ["systemd timer instead of cron", "systemd timer ជំនួស cron"],
        `# /etc/systemd/system/certbot-renew.service
[Unit]
Description=Renew Let's Encrypt certificates

[Service]
Type=oneshot
ExecStart=/usr/bin/certbot renew --quiet --deploy-hook "systemctl reload nginx"

# /etc/systemd/system/certbot-renew.timer
[Unit]
Description=Daily certificate renewal

[Timer]
OnCalendar=*-*-* 03:17:00
RandomizedDelaySec=1800
Persistent=true

[Install]
WantedBy=timers.target`,
        {
          lang: "text",
          description: [
            "Enable with `sudo systemctl enable --now certbot-renew.timer`. `Persistent=true` runs a missed job after a reboot.",
            "បើកដោយ `sudo systemctl enable --now certbot-renew.timer`។ `Persistent=true` ដំណើរការការងារដែលខកខានក្រោយ reboot។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Never have an expired certificate: scheduled renewal plus a reload hook.",
        "កុំមាន certificate ផុតកំណត់ដាច់ខាត៖ ការបន្តតាមកាលវិភាគបូក hook reload។",
      ],
      ["Keep the disk from filling up with cache files and old logs.", "ការពារថាសមិនឲ្យពេញដោយឯកសារ cache និង log ចាស់។"],
    ],
    practices: [
      ["Run `certbot renew --dry-run` once after you schedule it.", "ដំណើរការ `certbot renew --dry-run` ម្តងក្រោយអ្នកកំណត់កាលវិភាគវា។"],
      [
        "Monitor expiry from outside as well (SSL Certificate Expiry Checker): a cron job can fail silently.",
        "ត្រួតពិនិត្យការផុតកំណត់ពីខាងក្រៅផងដែរ (SSL Certificate Expiry Checker)៖ ការងារ cron អាចបរាជ័យដោយស្ងាត់។",
      ],
      ["Prefer `reload` to `restart` in hooks.", "ពេញចិត្ត `reload` ជាង `restart` ក្នុង hook។"],
    ],
    errors: [
      [
        ["The cron job never runs", "ការងារ cron មិនដំណើរការ"],
        [
          "File in `/etc/cron.d` has a wrong name (dots are ignored), wrong owner/mode or no newline at the end.",
          "ឯកសារក្នុង `/etc/cron.d` មានឈ្មោះខុស (ចុចត្រូវបានមិនអើពើ) owner/mode ខុស ឬគ្មានបន្ទាត់ថ្មីនៅចុង។",
        ],
        [
          "Use a name like `nginx-maintenance`, `chmod 644`, owner root, end with a newline; check `grep CRON /var/log/syslog`.",
          "ប្រើឈ្មោះដូច `nginx-maintenance`, `chmod 644`, ម្ចាស់ root បញ្ចប់ដោយបន្ទាត់ថ្មី; ពិនិត្យ `grep CRON /var/log/syslog`។",
        ],
      ],
      [
        ["`certbot: command not found` in cron", "`certbot: command not found` ក្នុង cron"],
        ["Cron has a minimal `PATH`.", "cron មាន `PATH` តូចបំផុត។"],
        [
          "Keep the `PATH=` line of the generated file or write the full path (`/usr/bin/certbot`, `/snap/bin/certbot`).",
          "ទុកបន្ទាត់ `PATH=` នៃឯកសារដែលបង្កើត ឬសរសេរ path ពេញ (`/usr/bin/certbot`, `/snap/bin/certbot`)។",
        ],
      ],
      [
        ["Two renewals fight each other", "ការបន្តពីរប្រយុទ្ធគ្នា"],
        ["The distribution already installed a certbot timer.", "distribution បានដំឡើង timer certbot រួចហើយ។"],
        ["`systemctl list-timers | grep certbot`; use one mechanism.", "`systemctl list-timers | grep certbot`; ប្រើយន្តការតែមួយ។"],
      ],
      [
        ["`unexpected EOF while looking for matching` in the backup line", "`unexpected EOF while looking for matching` ក្នុងបន្ទាត់បម្រុងទុក"],
        ["An unescaped `%` in `date +%F`.", "`%` ដែលមិនបាន escape ក្នុង `date +%F`។"],
        ["Write `\\%F` in cron files.", "សរសេរ `\\%F` ក្នុងឯកសារ cron។"],
      ],
    ],
    security: [
      [
        "Cron jobs run as `root`: keep the scripts and the backup folder writable by root only. Backups of `/etc/nginx` contain private-key paths, `.htpasswd` files and upstream addresses: restrict them (`chmod 700 /var/backups/nginx`).",
        "ការងារ cron ដំណើរការជា `root`៖ ទុក script និងថតបម្រុងទុកឲ្យ root សរសេរបានតែប៉ុណ្ណោះ។ ការបម្រុងទុក `/etc/nginx` មាន path private-key ឯកសារ `.htpasswd` និងអាសយដ្ឋាន upstream៖ កំណត់កម្រិតវា (`chmod 700 /var/backups/nginx`)។",
      ],
      [
        "`find ... -delete` is destructive: check the directory in the command before you save it.",
        "`find ... -delete` បំផ្លាញ៖ ពិនិត្យថតក្នុងពាក្យបញ្ជាមុនរក្សាទុក។",
      ],
    ],
    verify: [
      [
        ["Does cron see the file?", "តើ cron ឃើញឯកសារឬទេ?"],
        "grep CRON /var/log/syslog | tail -n 5   # Debian/Ubuntu; RHEL: sudo journalctl -u crond --since today",
      ],
      [["Certbot dry run", "certbot dry run"], "sudo certbot renew --dry-run"],
      [["Timers and next run", "timer និងការដំណើរការបន្ទាប់"], "systemctl list-timers --all | grep -E 'certbot|logrotate'"],
      [["Logrotate dry run", "logrotate dry run"], "sudo logrotate -d /etc/logrotate.d/nginx"],
    ],
    links: [
      [["crontab(5) manual", "ឯកសារណែនាំ crontab(5)"], "https://man7.org/linux/man-pages/man5/crontab.5.html"],
      [["systemd.timer", "systemd.timer"], "https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html"],
      [
        ["Certbot: renewing certificates", "Certbot: renewing certificates"],
        "https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates",
      ],
    ],
    related: [
      "nginx-log-rotation-generator",
      "nginx-ssl-certificate-expiry-checker",
      "nginx-installation-command-generator",
      "nginx-management-command-generator",
      "nginx-proxy-cache-generator",
    ],
  },
];

export const DEPLOYMENT_DOCS: ToolDoc[] = specs.map(buildDoc);
