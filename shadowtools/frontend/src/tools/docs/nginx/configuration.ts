/* Documentation of the Configuration group (12 tools). */
import type { ToolDoc } from "../types";
import { buildDoc, ex } from "./shared/build";

export const CONFIGURATION_DOCS: ToolDoc[] = [
  // ------------------------------------------------------------------------------------------------------------ 1
  buildDoc({
    slug: "nginx-config-generator",
    overview: [
      "Builds a complete, ready-to-use nginx site configuration from a few choices: site type (static site, single page app, reverse proxy or PHP-FPM), domain names, HTTPS, compression, security headers, rate limiting and log format. Everything runs in your browser.",
      "បង្កើតការកំណត់គេហទំព័រ nginx ពេញលេញ ដែលអាចប្រើបានភ្លាមៗ ពីជម្រើសមួយចំនួន៖ ប្រភេទគេហទំព័រ (static, single page app, reverse proxy ឬ PHP-FPM) ឈ្មោះដែន HTTPS ការបង្ហាប់ security header rate limiting និងទ្រង់ទ្រាយ log។ ទាំងអស់ដំណើរការក្នុងកម្មវិធីរុករករបស់អ្នក។",
    ],
    purpose: [
      "Writing nginx.conf by hand means remembering dozens of directives, their order, which ones inherit and which need a version or module. The generator emits only directives valid for the nginx version, edition and modules you pick, and explains what it left out.",
      "ការសរសេរ nginx.conf ដោយដៃតម្រូវឲ្យចងចាំ directive រាប់សិប លំដាប់របស់វា ថាមួយណាទទួលមរតក និងមួយណាត្រូវការកំណែ ឬ module។ ឧបករណ៍នេះបង្កើតតែ directive ដែលត្រឹមត្រូវសម្រាប់កំណែ edition និង module ដែលអ្នកជ្រើស ហើយពន្យល់អ្វីដែលវាលុបចេញ។",
    ],
    whenToUse: [
      "Use it to start a new site, to compare your hand-written config with a sane baseline, or to learn what a hardened HTTPS server block looks like. For a single server block use the Server Block Generator; for several domains use the Virtual Host Generator.",
      "ប្រើវាដើម្បីចាប់ផ្ដើមគេហទំព័រថ្មី ប្រៀបធៀប config ដែលសរសេរដោយដៃជាមួយមូលដ្ឋានល្អ ឬរៀនថា server block HTTPS ដែលរឹងមាំមើលទៅយ៉ាងណា។ សម្រាប់ server block តែមួយប្រើ Server Block Generator; សម្រាប់ដែនច្រើនប្រើ Virtual Host Generator។",
    ],
    steps: [
      [
        "Pick the site type: static, spa, proxy or php, and enter the domain names separated by spaces.",
        "ជ្រើសប្រភេទគេហទំព័រ៖ static, spa, proxy ឬ php ហើយបញ្ចូលឈ្មោះដែនដោយដកឃ្លា។",
      ],
      [
        "Fill the matching target: backend URL for proxy, document root for static/spa/php, the PHP-FPM socket for php.",
        "បំពេញគោលដៅដែលត្រូវគ្នា៖ URL backend សម្រាប់ proxy, document root សម្រាប់ static/spa/php, socket PHP-FPM សម្រាប់ php។",
      ],
      [
        "Choose your nginx version and edition so only valid directives are written, then switch on TLS, HTTP/2, HTTP/3, HSTS and the redirect as needed.",
        "ជ្រើសកំណែនិង edition របស់ nginx ដើម្បីសរសេរតែ directive ត្រឹមត្រូវ បន្ទាប់មកបើក TLS, HTTP/2, HTTP/3, HSTS និង redirect តាមត្រូវការ។",
      ],
      [
        "Read the notes under the output (omitted directives, warnings), copy or download the file, save it as /etc/nginx/conf.d/<domain>.conf and run nginx -t.",
        "អានកំណត់ចំណាំក្រោមលទ្ធផល (directive ដែលលុប ការព្រមាន) ចម្លង ឬទាញយកឯកសារ រក្សាទុកជា /etc/nginx/conf.d/<domain>.conf ហើយរត់ nginx -t។",
      ],
    ],
    options: [
      [
        "domain",
        [
          "Space separated server names (the first one names the file). They go into `server_name` and the redirect.",
          "ឈ្មោះម៉ាស៊ីនមេដោយដកឃ្លា (ឈ្មោះដំបូងដាក់ឈ្មោះឯកសារ)។ វាចូល `server_name` និង redirect។",
        ],
        "example.com www.example.com",
      ],
      [
        "mode",
        [
          "Site type: `static` files, `spa` (falls back to index.html), `proxy` (reverse proxy to a backend), `php` (PHP-FPM with a front controller).",
          "ប្រភេទគេហទំព័រ៖ `static` ឯកសារ, `spa` (ត្រឡប់ទៅ index.html), `proxy` (reverse proxy ទៅ backend), `php` (PHP-FPM ជាមួយ front controller)។",
        ],
        "proxy",
        ["static", "spa", "proxy", "php"],
      ],
      [
        "backend",
        [
          "Backend URL for `proxy_pass` in proxy mode, for example `http://127.0.0.1:3000`.",
          "URL backend សម្រាប់ `proxy_pass` ក្នុងរបៀប proxy ឧទាហរណ៍ `http://127.0.0.1:3000`។",
        ],
        "http://127.0.0.1:3000",
      ],
      [
        "root",
        ["Document root for static, spa and php modes.", "document root សម្រាប់របៀប static, spa និង php។"],
        "/var/www/example.com/html",
      ],
      [
        "phpSocket",
        [
          "PHP-FPM address: a unix socket or `127.0.0.1:9000`; goes to `fastcgi_pass`.",
          "អាសយដ្ឋាន PHP-FPM៖ unix socket ឬ `127.0.0.1:9000`; ចូល `fastcgi_pass`។",
        ],
        "unix:/run/php/php8.3-fpm.sock",
      ],
      [
        "websocket",
        [
          "Proxy mode: adds the `Upgrade`/`Connection` headers and a `map $http_upgrade $connection_upgrade` so WebSocket connections work.",
          "របៀប proxy៖ បន្ថែម header `Upgrade`/`Connection` និង `map $http_upgrade $connection_upgrade` ដើម្បីឲ្យ WebSocket ដំណើរការ។",
        ],
        "false",
      ],
      [
        "gzip",
        [
          "Compresses text responses (`gzip on` with types, level and `gzip_vary`).",
          "បង្ហាប់ការឆ្លើយតបអក្សរ (`gzip on` ជាមួយប្រភេទ កម្រិត និង `gzip_vary`)។",
        ],
        "true",
      ],
      [
        "brotli",
        [
          "Adds `brotli` directives; only allowed when the `mod_brotli` box is ticked.",
          "បន្ថែម directive `brotli`; អនុញ្ញាតតែពេលធីក `mod_brotli`។",
        ],
        "false",
      ],
      [
        "securityHeaders",
        [
          "Adds X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and (with TLS and HSTS) Strict-Transport-Security, repeated in locations that define their own `add_header`.",
          "បន្ថែម X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy និង (ជាមួយ TLS និង HSTS) Strict-Transport-Security ដោយធ្វើម្ដងទៀតក្នុង location ដែលមាន `add_header` ផ្ទាល់ខ្លួន។",
        ],
        "true",
      ],
      ["hideVersion", ["Writes `server_tokens off;` in `http`.", "សរសេរ `server_tokens off;` ក្នុង `http`។"], "true"],
      [
        "staticCache",
        [
          "Static and spa: long-lived `expires` and `Cache-Control: public, immutable` for assets such as css, js, images and fonts.",
          "Static និង spa៖ `expires` រយៈពេលវែង និង `Cache-Control: public, immutable` សម្រាប់ asset ដូចជា css, js, រូបភាព និងពុម្ពអក្សរ។",
        ],
        "true",
      ],
      [
        "rateLimit",
        [
          "Adds `limit_req_zone` (10 requests/second per client IP) and `limit_req ... burst=20 nodelay`.",
          "បន្ថែម `limit_req_zone` (10 សំណើ/វិនាទីក្នុងមួយ IP អតិថិជន) និង `limit_req ... burst=20 nodelay`។",
        ],
        "false",
      ],
      [
        "logFormat",
        [
          "`combined` writes the standard access log; `json` defines a `json` log_format with `escape=json` for log shippers.",
          "`combined` សរសេរ access log ស្តង់ដា; `json` កំណត់ log_format `json` ជាមួយ `escape=json` សម្រាប់ log shipper។",
        ],
        "combined",
        ["combined", "json"],
      ],
    ],
    common: [
      "nginxVersion",
      "edition",
      "output",
      "tls",
      "certPath",
      "keyPath",
      "tlsProfile",
      "http2",
      "http3",
      "hsts",
      "redirectHttp",
      "mod_brotli",
      "mod_headers_more",
    ],
    directives: [
      "listen",
      "server_name",
      "root",
      "try_files",
      "proxy_pass",
      "proxy_set_header",
      "fastcgi_pass",
      "fastcgi_param",
      "gzip",
      "ssl_protocols",
      "ssl_session_cache",
      "add_header",
      "server_tokens",
      "expires",
      "limit_req_zone",
      "limit_req",
      "log_format",
      "access_log",
      "error_log",
      "return",
    ],
    basic: [
      ex(
        ["Reverse proxy to a Node.js app", "Reverse proxy ទៅកម្មវិធី Node.js"],
        `server {
    listen 80;
    server_name app.example.com;
    server_tokens off;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}`,
        { output: "nginx: configuration file /etc/nginx/nginx.conf test is successful" },
      ),
    ],
    advanced: [
      ex(
        [
          "Single page app with HTTPS, HTTP to HTTPS redirect and immutable assets",
          "Single page app ជាមួយ HTTPS, redirect HTTP ទៅ HTTPS និង asset immutable",
        ],
        `server {
    listen 80;
    server_name app.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name app.example.com;

    ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    root /var/www/app/dist;
    index index.html;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    add_header X-Content-Type-Options nosniff always;

    location ~* \\.(?:css|js|png|jpg|svg|woff2)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        add_header X-Content-Type-Options nosniff always;
    }
    location / {
        try_files $uri $uri/ /index.html;
    }
}`,
        {
          description: [
            "The asset location repeats the security headers because one `add_header` in a location cancels the inherited ones.",
            "location របស់ asset ធ្វើម្ដងទៀត security header ព្រោះ `add_header` មួយក្នុង location លុបចោលអ្វីដែលទទួលមរតក។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Bootstrapping a VPS: generate the site file, drop it in conf.d, run certbot and reload.",
        "ចាប់ផ្ដើម VPS៖ បង្កើតឯកសារគេហទំព័រ ដាក់ក្នុង conf.d រត់ certbot ហើយ reload។",
      ],
      [
        "Moving from Apache: describe the site type and get an nginx equivalent to review.",
        "ផ្លាស់ពី Apache៖ ពណ៌នាប្រភេទគេហទំព័រ ហើយទទួល nginx ស្មើគ្នាសម្រាប់ពិនិត្យ។",
      ],
      [
        "Targeting an older LTS distribution (nginx 1.18/1.20): pick the version and the generator writes `listen 443 ssl http2` instead of `http2 on;`.",
        "កំណត់គោលដៅ distribution LTS ចាស់ (nginx 1.18/1.20)៖ ជ្រើសកំណែ ហើយឧបករណ៍សរសេរ `listen 443 ssl http2` ជំនួស `http2 on;`។",
      ],
    ],
    practices: [
      [
        "Always run `nginx -t` on the generated file before reloading, and keep it in version control.",
        "តែងតែរត់ `nginx -t` លើឯកសារដែលបានបង្កើតមុន reload ហើយរក្សាវាក្នុង version control។",
      ],
      [
        "Pick the real nginx version (`nginx -v`) instead of the newest; the notes then list what you could enable after an upgrade.",
        "ជ្រើសកំណែ nginx ពិត (`nginx -v`) ជំនួសកំណែថ្មីបំផុត; កំណត់ចំណាំនឹងបញ្ជីអ្វីដែលអ្នកអាចបើកបន្ទាប់ពីអាប់គ្រេដ។",
      ],
      [
        "Start with the `intermediate` TLS profile and move to `modern` only when you know your clients support TLS 1.3.",
        "ចាប់ផ្ដើមជាមួយ TLS profile `intermediate` ហើយប្ដូរទៅ `modern` តែពេលអ្នកដឹងថាអតិថិជនគាំទ្រ TLS 1.3។",
      ],
      [
        "Review CSP and rate limits: the generated defaults are a baseline, not a policy for your application.",
        "ពិនិត្យ CSP និងដែនកំណត់ rate៖ លំនាំដើមដែលបង្កើតគឺជាមូលដ្ឋាន មិនមែនគោលនយោបាយសម្រាប់កម្មវិធីរបស់អ្នកទេ។",
      ],
    ],
    errors: [
      [
        ['nginx -t: cannot load certificate "...fullchain.pem"', 'nginx -t៖ cannot load certificate "...fullchain.pem"'],
        [
          "TLS is on but the certificate file does not exist yet (certbot has not run).",
          "TLS បើក ប៉ុន្តែឯកសារ certificate មិនទាន់មាន (certbot មិនទាន់រត់)។",
        ],
        [
          "Generate the site with TLS off first, run certbot, then switch TLS on, or point certPath to an existing certificate.",
          "បង្កើតគេហទំព័រដោយបិទ TLS ជាមុន រត់ certbot បន្ទាប់មកបើក TLS ឬចង្អុលទៅ certificate ដែលមាន។",
        ],
      ],
      [
        ['unknown directive "brotli"', 'unknown directive "brotli"'],
        ["The ngx_brotli module is not installed in your nginx.", "module ngx_brotli មិនត្រូវបានដំឡើងក្នុង nginx របស់អ្នក។"],
        [
          "Install the module or untick brotli; leave `mod_brotli` unticked so the generator never writes it.",
          "ដំឡើង module ឬដកធីក brotli; ទុក `mod_brotli` មិនធីកដើម្បីកុំឲ្យឧបករណ៍សរសេរវា។",
        ],
      ],
      [
        ["502 Bad Gateway after reload", "502 Bad Gateway បន្ទាប់ពី reload"],
        ["The backend address is wrong or the app is not listening on it.", "អាសយដ្ឋាន backend ខុស ឬកម្មវិធីមិនស្ដាប់នៅទីនោះ។"],
        [
          "Check with `curl -I http://127.0.0.1:3000` on the server and read /var/log/nginx/error.log.",
          "ពិនិត្យដោយ `curl -I http://127.0.0.1:3000` លើម៉ាស៊ីនមេ ហើយអាន /var/log/nginx/error.log។",
        ],
      ],
      [
        ["PHP files download instead of running", "ឯកសារ PHP ត្រូវបានទាញយកជំនួសឲ្យដំណើរការ"],
        ["The PHP location is missing or the socket path is wrong.", "location PHP បាត់ ឬផ្លូវ socket ខុស។"],
        [
          "Use mode `php` with the real socket (`ls /run/php/`), then reload.",
          "ប្រើរបៀប `php` ជាមួយ socket ពិត (`ls /run/php/`) បន្ទាប់មក reload។",
        ],
      ],
    ],
    security: [
      [
        "Generated files contain only paths and names; your certificate and key stay on the server. Keep keys at mode 600 and never paste them into any website.",
        "ឯកសារដែលបង្កើតមានតែផ្លូវនិងឈ្មោះ; certificate និង key នៅលើម៉ាស៊ីនមេ។ រក្សា key ជា mode 600 ហើយកុំបិទភ្ជាប់វាក្នុងគេហទំព័រណាមួយ។",
      ],
      [
        "Hidden files (.git, .env) are blocked and `server_tokens off` hides the version, but nginx does not replace a firewall or application security.",
        "ឯកសារលាក់ (.git, .env) ត្រូវបានរារាំង ហើយ `server_tokens off` លាក់កំណែ ប៉ុន្តែ nginx មិនជំនួស firewall ឬសុវត្ថិភាពកម្មវិធីទេ។",
      ],
    ],
    compat: [
      [
        "HTTP/2 syntax",
        [
          "`listen 443 ssl http2;` before 1.25.1, `http2 on;` from 1.25.1 (the old form still works but warns). The generator picks the right one.",
          "`listen 443 ssl http2;` មុន 1.25.1, `http2 on;` ចាប់ពី 1.25.1 (ទម្រង់ចាស់នៅតែដំណើរការ ប៉ុន្តែព្រមាន)។ ឧបករណ៍ជ្រើសត្រឹមត្រូវ។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check the response headers", "ពិនិត្យ header ឆ្លើយតប"],
        "curl -sI https://app.example.com | grep -iE 'strict-transport|x-content-type|server'",
      ],
      [
        ["Check the TLS handshake and protocol", "ពិនិត្យ handshake និង protocol TLS"],
        "openssl s_client -connect app.example.com:443 -servername app.example.com -brief </dev/null",
      ],
    ],
    links: [[["Beginner's guide", "មគ្គុទេសក៍អ្នកចាប់ផ្ដើម"], "https://nginx.org/en/docs/beginners_guide.html"]],
    related: [
      "nginx-server-block-generator",
      "nginx-virtual-host-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-config-validator",
      "nginx-security-headers-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 2
  buildDoc({
    slug: "nginx-config-formatter",
    overview: [
      "Re-indents and tidies an nginx configuration: one directive per line, consistent indentation, blocks aligned. It parses the file with a real nginx tokenizer, so strings, regexes and `{ }` inside quotes are never broken.",
      "កែសម្រួលការចូលបន្ទាត់ និងរៀបចំការកំណត់ nginx៖ directive មួយក្នុងមួយបន្ទាត់ ការចូលបន្ទាត់ស្មើគ្នា ប្លុកតម្រឹម។ វាញែកឯកសារដោយ tokenizer nginx ពិត ដូច្នេះខ្សែអក្សរ regex និង `{ }` ក្នុងសញ្ញាសម្រង់មិនដែលខូច។",
    ],
    purpose: [
      "Readable configs are reviewable configs. Formatting makes diffs small, exposes missing braces and makes copy-pasted snippets from blog posts consistent with the rest of your files.",
      "config ដែលអានបានគឺ config ដែលពិនិត្យបាន។ ការ format ធ្វើឲ្យ diff តូច បង្ហាញ brace ដែលបាត់ និងធ្វើឲ្យ snippet ដែលចម្លងមកស្របនឹងឯកសារដទៃ។",
    ],
    whenToUse: [
      "Before committing a config, after merging snippets from several sources, or when a one-line config from a vendor must be made readable. It does not change meaning; for that see the Minifier (the reverse) and the Validator (finds errors).",
      "មុន commit config បន្ទាប់ពីបញ្ចូល snippet ពីប្រភពច្រើន ឬពេល config មួយបន្ទាត់ពីអ្នកលក់ត្រូវធ្វើឲ្យអានបាន។ វាមិនប្ដូរអត្ថន័យទេ; សម្រាប់ផ្ទុយគ្នាមើល Minifier និងសម្រាប់រកកំហុសមើល Validator។",
    ],
    steps: [
      ["Paste your configuration into the editor (or load the sample).", "បិទភ្ជាប់ការកំណត់របស់អ្នកក្នុង editor (ឬផ្ទុកគំរូ)។"],
      [
        "Choose the indentation (2, 4, 8 spaces or a tab) and whether to keep blank lines and comments.",
        "ជ្រើសការចូលបន្ទាត់ (2, 4, 8 space ឬ tab) និងថាតើរក្សាបន្ទាត់ទទេនិងមតិយោបល់ឬទេ។",
      ],
      ["Optionally add a blank line between blocks for readability.", "ជាជម្រើស បន្ថែមបន្ទាត់ទទេរវាងប្លុកដើម្បីងាយអាន។"],
      [
        "Copy or download the result; syntax problems found while parsing are listed in the statistics.",
        "ចម្លង ឬទាញយកលទ្ធផល; បញ្ហា syntax ដែលរកឃើញពេលញែកត្រូវបានបញ្ជីក្នុងស្ថិតិ។",
      ],
    ],
    options: [
      [
        "config",
        [
          "The nginx configuration text to format (up to 1,000,000 characters).",
          "អត្ថបទការកំណត់ nginx ដែលត្រូវ format (រហូតដល់ 1,000,000 តួអក្សរ)។",
        ],
      ],
      ["indent", ["Indentation per nesting level.", "ការចូលបន្ទាត់ក្នុងមួយកម្រិតទម្រង់។"], "4", ["2", "4", "8", "tab"]],
      [
        "keepBlankLines",
        [
          "Keeps single blank lines you wrote between directives (several blank lines collapse to one).",
          "រក្សាបន្ទាត់ទទេតែមួយដែលអ្នកសរសេរ (បន្ទាត់ទទេច្រើនបង្រួមទៅមួយ)។",
        ],
        "true",
      ],
      ["keepComments", ["Keeps `#` comments. Turn off to strip them.", "រក្សាមតិយោបល់ `#`។ បិទដើម្បីលុបវា។"], "true"],
      [
        "separateBlocks",
        [
          "Inserts a blank line before every nested block (`server`, `location`, `upstream`...).",
          "បញ្ចូលបន្ទាត់ទទេមុនប្លុកដែលនៅខាងក្នុងនីមួយៗ (`server`, `location`, `upstream`...)។",
        ],
        "false",
      ],
    ],
    directives: ["include", "server", "location", "upstream"],
    basic: [
      ex(
        ["One-line config made readable", "config មួយបន្ទាត់ធ្វើឲ្យអានបាន"],
        `# input
events { worker_connections 1024; }
http { server { listen 80; location / { return 200 'ok'; } } }

# output (indent 4)
events {
    worker_connections 1024;
}
http {
    server {
        listen 80;
        location / {
            return 200 'ok';
        }
    }
}`,
        { verify: false },
      ),
    ],
    advanced: [
      ex(
        ["Strings and regexes stay untouched", "ខ្សែអក្សរ និង regex នៅដដែល"],
        `location ~* \\.(js|css)$ { expires 7d; add_header Cache-Control "public; no-transform"; }
if ($http_user_agent ~* "(bot|crawl;)") { return 403; }`,
        {
          description: [
            "`;` and `{` inside quotes or regex are not treated as syntax, so the file keeps its meaning after formatting.",
            "`;` និង `{` ក្នុងសញ្ញាសម្រង់ ឬ regex មិនត្រូវបានចាត់ទុកជា syntax ទេ ដូច្នេះឯកសាររក្សាអត្ថន័យបន្ទាប់ពី format។",
          ],
          verify: false,
        },
      ),
    ],
    useCases: [
      ["Pre-commit hook: format every conf before it enters the repository.", "pre-commit hook៖ format គ្រប់ conf មុនចូល repository។"],
      ["Reading a minified config from a CDN vendor or a Helm template output.", "អាន config minified ពីអ្នកលក់ CDN ឬលទ្ធផល Helm template។"],
      ["Making diffs between two servers meaningful before using the Comparison tool.", "ធ្វើឲ្យ diff រវាងម៉ាស៊ីនមេពីរមានន័យ មុនប្រើឧបករណ៍ប្រៀបធៀប។"],
    ],
    practices: [
      [
        "Use the same indent as your team; 2 or 4 spaces are the norm in nginx projects.",
        "ប្រើការចូលបន្ទាត់ដូចក្រុមរបស់អ្នក; 2 ឬ 4 space ជាធម្មតាក្នុងគម្រោង nginx។",
      ],
      [
        "Run the Validator afterwards: formatting does not fix an invalid config.",
        "រត់ Validator បន្ទាប់៖ ការ format មិនជួសជុល config ដែលមិនត្រឹមត្រូវទេ។",
      ],
      [
        "Keep comments on; they are the documentation of why a directive exists.",
        "រក្សាមតិយោបល់ឲ្យបើក; វាជាឯកសារពន្យល់ថាហេតុអ្វីបានជាមាន directive។",
      ],
    ],
    errors: [
      [
        ['"Syntax issues" count is not zero', 'ចំនួន "Syntax issues" មិនមែនសូន្យ'],
        [
          "The input has an unclosed brace, an unterminated string or a missing semicolon. The formatter still prints what it understood.",
          "ការបញ្ចូលមាន brace មិនបិទ ខ្សែអក្សរមិនបញ្ចប់ ឬ semicolon បាត់។ formatter នៅតែបោះពុម្ពអ្វីដែលវាយល់។",
        ],
        ["Open the Config Validator for exact line numbers and fixes.", "បើក Config Validator សម្រាប់លេខបន្ទាត់ និងវិធីជួសជុលពិតប្រាកដ។"],
      ],
      [
        ["Output looks different from my file only in whitespace", "លទ្ធផលខុសពីឯកសាររបស់ខ្ញុំត្រឹមតែចន្លោះ"],
        [
          "That is the purpose: whitespace and layout are normalised, directives and values are not changed.",
          "នោះជាគោលបំណង៖ ចន្លោះនិងប្លង់ត្រូវបានធ្វើឲ្យធម្មតា directive និងតម្លៃមិនប្ដូរទេ។",
        ],
        ["Use the Comparison tool to prove two versions are semantically equal.", "ប្រើឧបករណ៍ Comparison ដើម្បីបង្ហាញថាកំណែពីរស្មើគ្នាតាមន័យ។"],
      ],
    ],
    security: [
      [
        "Your config never leaves the browser, which matters because configs contain internal addresses, paths and sometimes tokens in `proxy_set_header`.",
        "config របស់អ្នកមិនចាកចេញពីកម្មវិធីរុករកទេ ដែលសំខាន់ព្រោះ config មានអាសយដ្ឋានខាងក្នុង ផ្លូវ និងពេលខ្លះ token ក្នុង `proxy_set_header`។",
      ],
      [
        "Remove secrets (basic-auth hashes, API keys in headers) before sharing a formatted config in tickets or chats.",
        "លុបអាថ៌កំបាំង (hash basic-auth, API key ក្នុង header) មុនចែករំលែក config ក្នុង ticket ឬ chat។",
      ],
    ],
    verify: [
      [["Check the formatted file", "ពិនិត្យឯកសារដែលបាន format"], "sudo nginx -t -c /path/to/formatted.conf"],
      [["Diff against the original ignoring whitespace", "ប្រៀបធៀបជាមួយដើមដោយមិនគិតចន្លោះ"], "diff -uw original.conf formatted.conf"],
    ],
    related: ["nginx-config-validator", "nginx-config-minifier", "nginx-config-comparison", "nginx-config-analyzer"],
    limitations: [
      [
        "The formatter does not reorder directives and does not expand `include` files.",
        "formatter មិនតម្រៀបលំដាប់ directive ឡើងវិញ ហើយមិនពង្រីកឯកសារ `include` ទេ។",
      ],
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 3
  buildDoc({
    slug: "nginx-config-validator",
    overview: [
      "Checks an nginx configuration the way `nginx -t` would, but without a server: syntax (braces, semicolons, strings), directive names, allowed context, argument count and values, duplicates, deprecated and removed directives, unavailable modules, NGINX Plus-only directives, unknown upstreams and zones, and more. Each finding has a code (NGX001...), a line number, an explanation and a fix.",
      "ពិនិត្យការកំណត់ nginx ដូច `nginx -t` ប៉ុន្តែគ្មានម៉ាស៊ីនមេ៖ syntax (brace, semicolon, ខ្សែអក្សរ) ឈ្មោះ directive បរិបទដែលអនុញ្ញាត ចំនួននិងតម្លៃអាគុយម៉ង់ ការស្ទួន directive ដែលលែងណែនាំ និងត្រូវដកចេញ module ដែលមិនមាន directive ដែលមានតែ NGINX Plus upstream និង zone ដែលមិនស្គាល់ និងច្រើនទៀត។ លទ្ធផលនីមួយៗមានកូដ (NGX001...) លេខបន្ទាត់ ការពន្យល់ និងវិធីជួសជុល។",
    ],
    purpose: [
      "Catch mistakes before a reload that would otherwise fail on the server (or worse, succeed with the wrong meaning). It also checks against the nginx version you target, which `nginx -t` on a different version cannot do.",
      "ចាប់កំហុសមុន reload ដែលនឹងបរាជ័យលើម៉ាស៊ីនមេ (ឬអាក្រក់ជាងនេះ ជោគជ័យដោយអត្ថន័យខុស)។ វាក៏ពិនិត្យតាមកំណែ nginx គោលដៅ ដែល `nginx -t` លើកំណែផ្សេងធ្វើមិនបាន។",
    ],
    whenToUse: [
      "In code review, in CI before deployment, when upgrading or downgrading nginx, or when a snippet from the internet may need a newer version or a module. It cannot check that files exist on your server (certificates, includes) - `nginx -t` on the real host remains the final gate.",
      "ក្នុង code review ក្នុង CI មុន deploy ពេលអាប់គ្រេដ ឬដោនគ្រេដ nginx ឬពេល snippet ពីអ៊ីនធឺណិតអាចត្រូវការកំណែថ្មីជាង ឬ module។ វាមិនអាចពិនិត្យថាឯកសារមានលើម៉ាស៊ីនមេរបស់អ្នក (certificate, include) ទេ - `nginx -t` លើ host ពិតនៅតែជាច្រកចុងក្រោយ។",
    ],
    steps: [
      [
        "Paste the configuration: a whole nginx.conf or just a fragment such as a `server {}` block.",
        "បិទភ្ជាប់ការកំណត់៖ nginx.conf ទាំងមូល ឬតែ fragment ដូចជាប្លុក `server {}`។",
      ],
      [
        "Set `nginxVersion`, `edition` and tick the optional modules you have installed.",
        "កំណត់ `nginxVersion`, `edition` ហើយធីក module ជាជម្រើសដែលអ្នកបានដំឡើង។",
      ],
      [
        "For a fragment, set `context` to where it will be included (http, server, location, stream); `auto` detects it.",
        "សម្រាប់ fragment កំណត់ `context` ទៅកន្លែងដែលវាត្រូវ include (http, server, location, stream); `auto` រកវាដោយខ្លួនឯង។",
      ],
      [
        "Read the findings in order, fix errors first, then warnings; export the report as text, Markdown, JSON or CSV.",
        "អានលទ្ធផលតាមលំដាប់ ជួសជុលកំហុសមុន បន្ទាប់មកការព្រមាន; នាំចេញរបាយការណ៍ជា text, Markdown, JSON ឬ CSV។",
      ],
    ],
    options: [
      ["config", ["The configuration or fragment to validate.", "ការកំណត់ ឬ fragment ដែលត្រូវផ្ទៀងផ្ទាត់។"]],
      [
        "context",
        [
          "Where a fragment is included, so context rules are checked correctly. `auto` guesses from the content.",
          "កន្លែងដែល fragment ត្រូវ include ដើម្បីឲ្យច្បាប់បរិបទត្រូវបានពិនិត្យត្រឹមត្រូវ។ `auto` ទាយពីមាតិកា។",
        ],
        "auto",
        ["auto", "m", "h", "s", "l", "st"],
      ],
      ["reportFormat", ["Report format for export.", "ទ្រង់ទ្រាយរបាយការណ៍សម្រាប់នាំចេញ។"], "text", ["text", "markdown", "json", "csv"]],
      [
        "nginxVersion",
        [
          "Target version: directives newer than it get NGX106, removed ones NGX107.",
          "កំណែគោលដៅ៖ directive ថ្មីជាងវាទទួល NGX106, ដែលត្រូវដកចេញទទួល NGX107។",
        ],
        "1.28",
      ],
      [
        "edition",
        ["`oss` flags Plus-only directives with NGX109.", "`oss` សម្គាល់ directive ដែលមានតែ Plus ដោយ NGX109។"],
        "oss",
        ["oss", "plus"],
      ],
      [
        "mod_brotli",
        [
          "Tick if ngx_brotli is installed; otherwise `brotli*` directives get NGX108 (module not available).",
          "ធីកបើ ngx_brotli ត្រូវបានដំឡើង; បើមិនដូច្នេះទេ directive `brotli*` ទទួល NGX108 (module មិនមាន)។",
        ],
        "false",
      ],
      [
        "mod_headers_more",
        [
          "Tick if headers-more is installed (`more_set_headers`, `more_clear_headers`).",
          "ធីកបើ headers-more ត្រូវបានដំឡើង (`more_set_headers`, `more_clear_headers`)។",
        ],
        "false",
      ],
      [
        "mod_njs",
        ["Tick if njs is installed (`js_import`, `js_set`, `js_content`).", "ធីកបើ njs ត្រូវបានដំឡើង (`js_import`, `js_set`, `js_content`)។"],
        "false",
      ],
      ["mod_http_geoip", ["Tick if the legacy GeoIP module is installed.", "ធីកបើ module GeoIP ចាស់ត្រូវបានដំឡើង។"], "false"],
    ],
    directives: [
      "include",
      "listen",
      "server_name",
      "proxy_pass",
      "limit_req",
      "limit_req_zone",
      "upstream",
      "ssl_certificate",
      "error_log",
    ],
    basic: [
      ex(
        ["A typo and a missing semicolon", "ពាក្យវាយខុស និង semicolon បាត់"],
        `server {
    server_name example.com;
    proxy_passs http://127.0.0.1:3000;
    listen 80
}`,
        {
          description: [
            "Expected findings: NGX001 Missing semicolon (line 4), NGX101 Unknown directive `proxy_passs` (line 3).",
            "លទ្ធផលរំពឹង៖ NGX001 Missing semicolon (បន្ទាត់ 4), NGX101 Unknown directive `proxy_passs` (បន្ទាត់ 3)។",
          ],
          output: "INVALID: 1 error(s), 1 warning(s)\n3:5  WARNING NGX101  Unknown directive \"proxy_passs\".\n4:5  ERROR   NGX001  Missing \";\" after \"listen 80\".",
          verify: false,
        },
      ),
    ],
    advanced: [
      ex(
        ["Context, zone and version checks", "ការពិនិត្យបរិបទ zone និងកំណែ"],
        `http {
    server {
        listen 443 ssl;
        http2 on;
        limit_req zone=missing burst=5;
        location / {
            upstream_bad { server 127.0.0.1:9000; }
        }
    }
}`,
        {
          description: [
            "With target 1.22: NGX106 (`http2` needs 1.25.1), NGX201 (zone `missing` is not defined), NGX102 (`upstream` not allowed inside location). The tool names the exact version that introduced a directive.",
            "ជាមួយគោលដៅ 1.22៖ NGX106 (`http2` ត្រូវការ 1.25.1), NGX201 (zone `missing` មិនបានកំណត់), NGX102 (`upstream` មិនអនុញ្ញាតក្នុង location)។ ឧបករណ៍ប្រាប់កំណែពិតប្រាកដដែលបង្កើត directive។",
          ],
          verify: false,
        },
      ),
    ],
    useCases: [
      ["CI gate: export JSON and fail the pipeline on any error finding.", "ច្រក CI៖ នាំចេញ JSON ហើយធ្វើឲ្យ pipeline បរាជ័យពេលមានកំហុស។"],
      [
        "Upgrade planning: validate with the new version selected to see removed directives (for example `ssl on;` removed in 1.25.1).",
        "ផែនការអាប់គ្រេដ៖ ផ្ទៀងផ្ទាត់ដោយជ្រើសកំណែថ្មីដើម្បីឃើញ directive ដែលត្រូវដកចេញ (ឧទាហរណ៍ `ssl on;` ត្រូវដកចេញនៅ 1.25.1)។",
      ],
      ["Reviewing third-party snippets for module requirements before installing them.", "ពិនិត្យ snippet ពីភាគីទីបីសម្រាប់តម្រូវការ module មុនដំឡើង។"],
    ],
    practices: [
      [
        "Validate with the exact version of production, then once more with the next version you plan to run.",
        "ផ្ទៀងផ្ទាត់ជាមួយកំណែពិតរបស់ production បន្ទាប់មកម្ដងទៀតជាមួយកំណែបន្ទាប់ដែលអ្នកមានគម្រោងរត់។",
      ],
      [
        "Treat the tool as a pre-check; the final authority is `nginx -t` on the target host with the real files.",
        "ចាត់ទុកឧបករណ៍ជាការពិនិត្យមុន; អំណាចចុងក្រោយគឺ `nginx -t` លើ host គោលដៅជាមួយឯកសារពិត។",
      ],
      [
        "Fix errors in file order: one missing brace can cause many follow-up findings.",
        "ជួសជុលកំហុសតាមលំដាប់ឯកសារ៖ brace មួយបាត់អាចបង្កលទ្ធផលតាមក្រោយច្រើន។",
      ],
    ],
    errors: [
      [
        ["NGX101 Unknown directive for a directive I know exists", "NGX101 Unknown directive សម្រាប់ directive ដែលខ្ញុំដឹងថាមាន"],
        [
          "It belongs to a third-party module or is not in the directive database.",
          "វាជារបស់ module ខាងក្រៅ ឬមិនមានក្នុងមូលដ្ឋានទិន្នន័យ directive។",
        ],
        [
          "Make sure the module is installed (`nginx -V`) and treat the finding as informational.",
          "ប្រាកដថា module ត្រូវបានដំឡើង (`nginx -V`) ហើយចាត់ទុកលទ្ធផលជាព័ត៌មាន។",
        ],
      ],
      [
        ["NGX102 Directive not allowed here for a fragment", "NGX102 Directive not allowed here សម្រាប់ fragment"],
        ["The fragment was checked in the wrong context.", "fragment ត្រូវបានពិនិត្យក្នុងបរិបទខុស។"],
        [
          "Set `context` to where the fragment is included, for example `s` for a snippet placed inside `server {}`.",
          "កំណត់ `context` ទៅកន្លែងដែល fragment ត្រូវ include ឧទាហរណ៍ `s` សម្រាប់ snippet ក្នុង `server {}`។",
        ],
      ],
      [
        ["NGX205 Missing TLS certificate", "NGX205 Missing TLS certificate"],
        [
          "A server listens with `ssl` but has no `ssl_certificate` / `ssl_certificate_key` (nginx would refuse to start).",
          "server ស្ដាប់ជាមួយ `ssl` ប៉ុន្តែគ្មាន `ssl_certificate` / `ssl_certificate_key` (nginx នឹងបដិសេធចាប់ផ្ដើម)។",
        ],
        ["Add both directives at `http` or `server` level.", "បន្ថែមទាំងពីរ directive នៅកម្រិត `http` ឬ `server`។"],
      ],
    ],
    security: [
      [
        "The configuration is parsed locally; no file or text is uploaded.",
        "ការកំណត់ត្រូវបានញែកក្នុងម៉ាស៊ីនរបស់អ្នក; គ្មានឯកសារ ឬអត្ថបទត្រូវបាន upload ទេ។",
      ],
      [
        "A clean validation does not mean a secure config: run the Config Analyzer and the Security Config Analyzer for hardening advice.",
        "ការផ្ទៀងផ្ទាត់ស្អាតមិនមានន័យថា config សុវត្ថិភាពទេ៖ រត់ Config Analyzer និង Security Config Analyzer សម្រាប់ដំបូន្មានពង្រឹង។",
      ],
    ],
    compat: [
      [
        "Codes",
        [
          "NGX001-NGX005 syntax, NGX101-NGX113 directives and arguments, NGX201-NGX209 cross-references (zones, upstreams, certificates, server names, variables), NGX900 fragment notice.",
          "NGX001-NGX005 syntax, NGX101-NGX113 directive និងអាគុយម៉ង់, NGX201-NGX209 ការយោងឆ្លង (zone, upstream, certificate, ឈ្មោះ server, អថេរ), NGX900 សេចក្ដីជូនដំណឹង fragment។",
        ],
      ],
    ],
    verify: [
      [["Real syntax check on the host", "ការពិនិត្យ syntax ពិតលើ host"], "sudo nginx -t"],
      [
        ["Check with a throw-away container of the target version", "ពិនិត្យជាមួយ container បណ្ដោះអាសន្ននៃកំណែគោលដៅ"],
        'docker run --rm -v "$PWD/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.26 nginx -t',
      ],
      [["See which modules your build has", "មើល module ដែល build របស់អ្នកមាន"], "nginx -V 2>&1 | tr ' ' '\\n' | grep -E '^--(with|add)'"],
    ],
    related: [
      "nginx-config-analyzer",
      "nginx-config-formatter",
      "nginx-directive-reference",
      "nginx-config-comparison",
      "nginx-security-config-analyzer",
    ],
    limitations: [
      [
        "It cannot see the files on your server: missing certificates, include targets and unreadable paths are only found by `nginx -t` on the host.",
        "វាមិនអាចឃើញឯកសារលើម៉ាស៊ីនមេរបស់អ្នកទេ៖ certificate ដែលបាត់ include គោលដៅ និងផ្លូវមិនអាចអាន ត្រូវបានរកឃើញតែដោយ `nginx -t` លើ host។",
      ],
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 4
  buildDoc({
    slug: "nginx-config-minifier",
    overview: [
      "Removes comments, blank lines and surplus whitespace from an nginx configuration and joins each block into compact text, without changing what nginx reads. Quoted strings and regular expressions are kept exactly.",
      "លុបមតិយោបល់ បន្ទាត់ទទេ និងចន្លោះលើស ពីការកំណត់ nginx ហើយបញ្ចូលប្លុកនីមួយៗជាអត្ថបទបង្រួម ដោយមិនប្ដូរអ្វីដែល nginx អាន។ ខ្សែអក្សរក្នុងសញ្ញាសម្រង់ និង regular expression ត្រូវបានរក្សាដូចដើម។",
    ],
    purpose: [
      "A smaller config is easier to embed in a ConfigMap, a Docker label, an environment variable or a one-line `-g` argument, and it is the reverse of the formatter for comparing files.",
      "config តូចជាងងាយដាក់ក្នុង ConfigMap, Docker label, environment variable ឬអាគុយម៉ង់ `-g` មួយបន្ទាត់ ហើយវាជាផ្ទុយនៃ formatter សម្រាប់ប្រៀបធៀបឯកសារ។",
    ],
    whenToUse: [
      "When size or single-line form matters: Kubernetes annotations such as `nginx.ingress.kubernetes.io/configuration-snippet`, CI variables, or shipping a config inside a script. Do not minify files people maintain by hand.",
      "ពេលទំហំ ឬទម្រង់មួយបន្ទាត់សំខាន់៖ annotation Kubernetes ដូចជា `nginx.ingress.kubernetes.io/configuration-snippet` អថេរ CI ឬដាក់ config ក្នុង script។ កុំ minify ឯកសារដែលមនុស្សថែរក្សាដោយដៃ។",
    ],
    steps: [
      ["Paste the configuration.", "បិទភ្ជាប់ការកំណត់។"],
      ["Decide whether comments should be kept (off by default).", "សម្រេចថាតើគួររក្សាមតិយោបល់ (បិទតាមលំនាំដើម)។"],
      ["Copy the one-line result and note the size reduction in the statistics.", "ចម្លងលទ្ធផលមួយបន្ទាត់ ហើយកត់សម្គាល់ការកាត់បន្ថយទំហំក្នុងស្ថិតិ។"],
      ["Test it with `nginx -t` (or the Validator) before using it.", "សាកល្បងវាដោយ `nginx -t` (ឬ Validator) មុនប្រើ។"],
    ],
    options: [
      ["config", ["The configuration to minify.", "ការកំណត់ដែលត្រូវ minify។"]],
      [
        "keepComments",
        [
          "Keeps `#` comments (each ends with a line break so the following directive is not commented out).",
          "រក្សាមតិយោបល់ `#` (នីមួយៗបញ្ចប់ដោយការបំបែកបន្ទាត់ ដើម្បីកុំឲ្យ directive បន្ទាប់ក្លាយជាមតិយោបល់)។",
        ],
        "false",
      ],
    ],
    directives: ["include", "server", "location"],
    basic: [
      ex(
        ["Before and after", "មុននិងក្រោយ"],
        `# before
server {
    listen 80;   # http
    server_name example.com;

    location / {
        return 200 "ok";
    }
}

# after (keepComments off)
server{listen 80;server_name example.com;location /{return 200 "ok";}}`,
        { verify: false },
      ),
    ],
    advanced: [
      ex(
        ["Embedding a snippet in a Kubernetes annotation", "ដាក់ snippet ក្នុង annotation Kubernetes"],
        `metadata:
  annotations:
    nginx.ingress.kubernetes.io/server-snippet: "location /health { return 200 'ok'; access_log off; }"`,
        {
          lang: "yaml",
          description: [
            "The minified form fits on one YAML line without block scalars.",
            "ទម្រង់ minify ដាក់ក្នុងបន្ទាត់ YAML មួយដោយមិនត្រូវការ block scalar។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Docker or CI: pass a tiny config through `nginx -g '...'` or an environment variable.",
        "Docker ឬ CI៖ បញ្ជូន config តូចតាម `nginx -g '...'` ឬ environment variable។",
      ],
      ["Shrinking generated configs before storing them in a key-value store.", "បង្រួម config ដែលបានបង្កើតមុនរក្សាទុកក្នុង key-value store។"],
    ],
    practices: [
      [
        "Keep the readable original in git; treat the minified text as a build artifact.",
        "រក្សាច្បាប់ដើមដែលអានបានក្នុង git; ចាត់ទុកអត្ថបទ minify ជា build artifact។",
      ],
      ["Always re-run `nginx -t` on the minified result.", "តែងតែរត់ `nginx -t` ឡើងវិញលើលទ្ធផល minify។"],
    ],
    errors: [
      [
        ["nginx: unexpected end of file after minifying", "nginx៖ unexpected end of file បន្ទាប់ពី minify"],
        [
          "The input was already broken (unclosed brace); the minifier keeps the tokens it found.",
          "ការបញ្ចូលខូចរួចហើយ (brace មិនបិទ); minifier រក្សា token ដែលវារកឃើញ។",
        ],
        ["Fix the input with the Validator first.", "ជួសជុលការបញ្ចូលដោយ Validator មុន។"],
      ],
      [
        ["A comment swallowed the next directive", "មតិយោបល់ត្របាក់ directive បន្ទាប់"],
        ["A `#` comment was joined to the following line by hand editing.", "មតិយោបល់ `#` ត្រូវបានភ្ជាប់ទៅបន្ទាត់បន្ទាប់ដោយការកែដោយដៃ។"],
        [
          "Let the tool write comments (each ends with a newline) or drop them with `keepComments` off.",
          "ឲ្យឧបករណ៍សរសេរមតិយោបល់ (នីមួយៗបញ្ចប់ដោយ newline) ឬលុបវាដោយបិទ `keepComments`។",
        ],
      ],
    ],
    security: [
      [
        "Minifying is not obfuscation or protection: anyone can format it back. Do not hide secrets this way.",
        "ការ minify មិនមែនជាការបំបាំង ឬការការពារទេ៖ អ្នកណាក៏អាច format ត្រឡប់វិញ។ កុំលាក់អាថ៌កំបាំងតាមវិធីនេះ។",
      ],
      ["Processing is local; the text is not uploaded.", "ដំណើរការធ្វើក្នុងម៉ាស៊ីនរបស់អ្នក; អត្ថបទមិនត្រូវបាន upload ទេ។"],
    ],
    verify: [
      [["Test the minified file", "សាកល្បងឯកសារ minify"], "sudo nginx -t -c /path/to/min.conf"],
      [
        ["Pass a tiny config inline in a throw-away container", "បញ្ជូន config តូចក្នុងបន្ទាត់ក្នុង container បណ្ដោះអាសន្ន"],
        "docker run --rm nginx:1.26 nginx -t -g 'events{} http{server{listen 80;return 200 ok;}}'",
      ],
    ],
    related: ["nginx-config-formatter", "nginx-config-validator", "nginx-config-comparison"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 5
  buildDoc({
    slug: "nginx-config-comparison",
    overview: [
      "Compares two nginx configurations semantically. Blocks are matched by identity (`server_name` + listen, `location` path, `upstream` name), so changes in formatting, comments or block order never appear as differences; only real additions, removals and changed values do.",
      "ប្រៀបធៀបការកំណត់ nginx ពីរតាមអត្ថន័យ។ ប្លុកត្រូវបានផ្គូផ្គងតាមអត្តសញ្ញាណ (`server_name` + listen, ផ្លូវ `location`, ឈ្មោះ `upstream`) ដូច្នេះការផ្លាស់ប្ដូរទ្រង់ទ្រាយ មតិយោបល់ ឬលំដាប់ប្លុកមិនបង្ហាញជាភាពខុសគ្នាទេ; មានតែការបន្ថែម ការលុប និងតម្លៃដែលបានប្ដូរពិតប្រាកដប៉ុណ្ណោះ។",
    ],
    purpose: [
      "A plain `diff` of two nginx files is noisy. This shows what changes in behaviour, which is what a reviewer needs before approving a reload.",
      "`diff` ធម្មតានៃឯកសារ nginx ពីរមានសំឡេងរំខាន។ ឧបករណ៍នេះបង្ហាញអ្វីដែលប្ដូរក្នុងឥរិយាបថ ដែលជាអ្វីដែលអ្នកពិនិត្យត្រូវការមុនអនុម័ត reload។",
    ],
    whenToUse: [
      "Before deploying a change, to compare staging and production, to audit configuration drift between servers, or to confirm that a refactor (formatting, include split) kept the meaning.",
      "មុន deploy ការផ្លាស់ប្ដូរ ដើម្បីប្រៀបធៀប staging និង production ដើម្បីត្រួតពិនិត្យ configuration drift រវាងម៉ាស៊ីនមេ ឬបញ្ជាក់ថា refactor (format, បំបែក include) រក្សាអត្ថន័យ។",
    ],
    steps: [
      ["Paste the current configuration in A and the new one in B.", "បិទភ្ជាប់ការកំណត់បច្ចុប្បន្នក្នុង A និងថ្មីក្នុង B។"],
      [
        "Pick the report format (text, Markdown for a pull request, JSON, CSV).",
        "ជ្រើសទ្រង់ទ្រាយរបាយការណ៍ (text, Markdown សម្រាប់ pull request, JSON, CSV)។",
      ],
      [
        "Read the changes: each is `added`, `removed` or `changed` with its path (for example `http > server[example.com 80] > location /`), the old value and the new value.",
        "អានការផ្លាស់ប្ដូរ៖ នីមួយៗជា `added`, `removed` ឬ `changed` ជាមួយផ្លូវ (ឧទាហរណ៍ `http > server[example.com 80] > location /`) តម្លៃចាស់ និងតម្លៃថ្មី។",
      ],
      ["Copy the report into the review ticket.", "ចម្លងរបាយការណ៍ទៅក្នុង ticket ពិនិត្យ។"],
    ],
    options: [
      ["configA", ["The baseline (current) configuration.", "ការកំណត់មូលដ្ឋាន (បច្ចុប្បន្ន)។"]],
      ["configB", ["The configuration to compare against the baseline.", "ការកំណត់ដែលប្រៀបធៀបជាមួយមូលដ្ឋាន។"]],
      ["reportFormat", ["Output format of the change list.", "ទ្រង់ទ្រាយលទ្ធផលនៃបញ្ជីការផ្លាស់ប្ដូរ។"], "text", ["text", "markdown", "json", "csv"]],
    ],
    directives: ["server", "location", "upstream", "listen", "server_name", "proxy_pass"],
    basic: [
      ex(
        ["What changed between two server blocks", "អ្វីដែលប្ដូររវាង server block ពីរ"],
        `# A
server { listen 80; server_name example.com; location / { proxy_pass http://app; } }
# B
server { listen 80; listen 443 ssl; server_name example.com; location / { proxy_pass http://app:8080; } }`,
        {
          output:
            "+ main > server[example.com 80] > listen 443 ssl\n~ main > server[example.com 80] > location / > proxy_pass\n    was: http://app\n    now: http://app:8080",
          verify: false,
        },
      ),
    ],
    advanced: [
      ex(
        ["Detect drift between two nodes in CI", "រក drift រវាង node ពីរក្នុង CI"],
        `ssh web1 'sudo nginx -T' > web1.conf
ssh web2 'sudo nginx -T' > web2.conf
# paste both into Config Comparison (reportFormat json) or:
diff <(sed 's/#.*//' web1.conf | tr -s ' \\n') <(sed 's/#.*//' web2.conf | tr -s ' \\n')`,
        {
          lang: "bash",
          description: [
            "`nginx -T` prints the full configuration with every include expanded - the right input for comparing machines.",
            "`nginx -T` បោះពុម្ពការកំណត់ពេញលេញជាមួយ include ទាំងអស់ត្រូវបានពង្រីក - ការបញ្ចូលត្រឹមត្រូវសម្រាប់ប្រៀបធៀបម៉ាស៊ីន។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Pull request review: paste the old and new file and attach the Markdown report.",
        "ពិនិត្យ pull request៖ បិទភ្ជាប់ឯកសារចាស់និងថ្មី ហើយភ្ជាប់របាយការណ៍ Markdown។",
      ],
      ["Staging versus production audit after an incident.", "ការត្រួតពិនិត្យ staging ធៀប production បន្ទាប់ពីឧប្បត្តិហេតុ។"],
      ["Proving that moving blocks into `include` files changed nothing.", "បង្ហាញថាការរំកិលប្លុកទៅឯកសារ `include` មិនបានប្ដូរអ្វីទេ។"],
    ],
    practices: [
      [
        "Compare `nginx -T` output of both machines so includes are expanded.",
        "ប្រៀបធៀបលទ្ធផល `nginx -T` នៃម៉ាស៊ីនទាំងពីរ ដើម្បីឲ្យ include ត្រូវបានពង្រីក។",
      ],
      [
        "Review `changed` entries of `listen`, `server_name` and `proxy_pass` first; they decide routing.",
        "ពិនិត្យ `changed` នៃ `listen`, `server_name` និង `proxy_pass` មុន; ពួកវាសម្រេចការ route។",
      ],
    ],
    errors: [
      [
        ["Everything shows as added and removed", "ទាំងអស់បង្ហាញថាបន្ថែមនិងលុប"],
        [
          "The blocks have different identities, for example another `server_name`, so they cannot be matched.",
          "ប្លុកមានអត្តសញ្ញាណខុសគ្នា ឧទាហរណ៍ `server_name` ផ្សេង ដូច្នេះមិនអាចផ្គូផ្គង។",
        ],
        ["Compare blocks that belong together or normalise the names first.", "ប្រៀបធៀបប្លុកដែលជាគូ ឬធ្វើឲ្យឈ្មោះធម្មតាមុន។"],
      ],
      [
        ["Parse error in one side", "កំហុស parse នៅម្ខាង"],
        ["The configuration has a syntax error.", "ការកំណត់មានកំហុស syntax។"],
        ["Run the Validator on that side and fix it.", "រត់ Validator លើម្ខាងនោះ ហើយជួសជុល។"],
      ],
    ],
    security: [
      [
        "Both texts stay in your browser. Remove tokens or password hashes before pasting a report into a public issue.",
        "អត្ថបទទាំងពីរនៅក្នុងកម្មវិធីរុករក។ លុប token ឬ hash ពាក្យសម្ងាត់មុនបិទភ្ជាប់របាយការណ៍ក្នុង issue សាធារណៈ។",
      ],
      [
        "A new `allow`/`deny`, `auth_basic` or `add_header` in the report deserves a second reviewer.",
        "`allow`/`deny`, `auth_basic` ឬ `add_header` ថ្មីក្នុងរបាយការណ៍សមនឹងអ្នកពិនិត្យទីពីរ។",
      ],
    ],
    verify: [
      [["Dump the effective config of a host", "ទាញយកការកំណត់ពិតនៃ host"], "sudo nginx -T > effective.conf 2>&1"],
      [["Test the new version before reload", "សាកល្បងកំណែថ្មីមុន reload"], "sudo nginx -t -c /path/to/new.conf"],
    ],
    related: ["nginx-config-validator", "nginx-config-formatter", "nginx-config-analyzer"],
    limitations: [
      [
        "Order matters in nginx for some things (regex locations, `if`, `allow`/`deny`); the comparison reports changed values, not order changes inside a block.",
        "លំដាប់សំខាន់ក្នុង nginx សម្រាប់ខ្លះ (regex location, `if`, `allow`/`deny`); ការប្រៀបធៀបរាយការណ៍តម្លៃដែលប្ដូរ មិនមែនការប្ដូរលំដាប់ក្នុងប្លុកទេ។",
      ],
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 6
  buildDoc({
    slug: "nginx-config-analyzer",
    overview: [
      "Reviews an nginx configuration for security, performance and reliability and returns a score (0-100) with a grade A-F, findings sorted by severity (high, medium, low, info), each with the exact directive to add or change. It also runs the full validator, so syntax problems show in the same report.",
      "ពិនិត្យការកំណត់ nginx សម្រាប់សុវត្ថិភាព ដំណើរការ និងភាពជឿជាក់ ហើយត្រឡប់ពិន្ទុ (0-100) ជាមួយថ្នាក់ A-F លទ្ធផលតម្រៀបតាមភាពធ្ងន់ធ្ងរ (high, medium, low, info) នីមួយៗមាន directive ពិតប្រាកដដែលត្រូវបន្ថែម ឬប្ដូរ។ វាក៏រត់ validator ពេញលេញដែរ ដូច្នេះបញ្ហា syntax បង្ហាញក្នុងរបាយការណ៍តែមួយ។",
    ],
    purpose: [
      "A config can be syntactically perfect and still leak the nginx version, allow TLS 1.0, have no rate limit, or run one worker on a 16-core machine. The analyzer applies a set of practical rules, each with a stable ID, to find these.",
      "config អាចត្រឹមត្រូវតាម syntax ហើយនៅតែលេចកំណែ nginx អនុញ្ញាត TLS 1.0 គ្មាន rate limit ឬរត់ worker មួយលើម៉ាស៊ីន 16 core។ អ្នកវិភាគអនុវត្តច្បាប់ជាក់ស្ដែងមួយសំណុំ នីមួយៗមាន ID ស្ថិរភាព ដើម្បីរកវា។",
    ],
    whenToUse: [
      "After writing or inheriting a configuration, before a security review, or as a CI check with JSON output. For deeper security-only checks use the Security Config Analyzer.",
      "បន្ទាប់ពីសរសេរ ឬទទួលមរតក config មុនការពិនិត្យសុវត្ថិភាព ឬជាការពិនិត្យ CI ជាមួយលទ្ធផល JSON។ សម្រាប់ការពិនិត្យសុវត្ថិភាពស៊ីជម្រៅ ប្រើ Security Config Analyzer។",
    ],
    steps: [
      [
        "Paste the whole nginx.conf (or `nginx -T` output) so the analyzer sees `http`, every `server` and their inheritance.",
        "បិទភ្ជាប់ nginx.conf ទាំងមូល (ឬលទ្ធផល `nginx -T`) ដើម្បីឲ្យអ្នកវិភាគឃើញ `http` គ្រប់ `server` និងមរតករបស់វា។",
      ],
      ["Choose the report format.", "ជ្រើសទ្រង់ទ្រាយរបាយការណ៍។"],
      [
        "Start with `high` severity findings, then `medium`; `info` items are suggestions.",
        "ចាប់ផ្ដើមជាមួយលទ្ធផលភាពធ្ងន់ធ្ងរ `high` បន្ទាប់មក `medium`; ធាតុ `info` ជាយោបល់។",
      ],
      [
        "Apply the suggested fix, re-run until the score is where you want it, then `nginx -t` and reload.",
        "អនុវត្តវិធីជួសជុលដែលបានស្នើ រត់ម្ដងទៀតរហូតដល់ពិន្ទុដូចចង់បាន បន្ទាប់មក `nginx -t` និង reload។",
      ],
    ],
    options: [
      [
        "config",
        [
          "The configuration to analyse. Fragments work but give fewer findings because inheritance is unknown.",
          "ការកំណត់ដែលត្រូវវិភាគ។ fragment ដំណើរការ ប៉ុន្តែផ្ដល់លទ្ធផលតិចជាង ព្រោះមរតកមិនស្គាល់។",
        ],
      ],
      ["reportFormat", ["Report format.", "ទ្រង់ទ្រាយរបាយការណ៍។"], "text", ["text", "markdown", "json", "csv"]],
    ],
    directives: [
      "server_tokens",
      "ssl_protocols",
      "ssl_ciphers",
      "ssl_session_cache",
      "ssl_stapling",
      "add_header",
      "autoindex",
      "client_max_body_size",
      "limit_req",
      "worker_processes",
      "worker_rlimit_nofile",
      "sendfile",
      "gzip",
      "keepalive",
      "alias",
    ],
    basic: [
      ex(
        ["A small server block and typical findings", "server block តូច និងលទ្ធផលធម្មតា"],
        `server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate     /etc/ssl/example.crt;
    ssl_certificate_key /etc/ssl/example.key;
    ssl_protocols TLSv1 TLSv1.2;
    location /files { alias /srv/files/; autoindex on; }
}`,
        {
          description: [
            "Findings: S002 Obsolete TLS versions (high), S005 Directory listing is on, S013 alias path traversal (high: `/files` without trailing slash but alias with one), S003 HSTS missing, S004-* security headers missing, P010 No TLS session cache, S001 nginx version visible.",
            "លទ្ធផល៖ S002 Obsolete TLS versions (high), S005 Directory listing is on, S013 alias path traversal (high៖ `/files` គ្មាន slash ចុង ប៉ុន្តែ alias មាន), S003 HSTS missing, S004-* security header បាត់, P010 No TLS session cache, S001 nginx version visible។",
          ],
          verify: false,
        },
      ),
    ],
    advanced: [
      ex(
        ["Fail a CI job when the score is too low", "ធ្វើឲ្យ job CI បរាជ័យពេលពិន្ទុទាបពេក"],
        `# export the report as JSON from the tool into report.json, then:
jq -e '.score >= 80 and ([.findings[] | select(.severity=="high")] | length == 0)' report.json`,
        {
          lang: "bash",
          description: [
            "Exit code 0 means pass. Keep the gate on `high` findings first, then raise the score threshold step by step.",
            "exit code 0 មានន័យថាជាប់។ រក្សាច្រកលើលទ្ធផល `high` មុន បន្ទាប់មកបង្កើនកម្រិតពិន្ទុជាបណ្ដើរ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Audit an inherited server before taking it over.", "ត្រួតពិនិត្យម៉ាស៊ីនមេដែលទទួលមរតកមុនទទួលយក។"],
      ["Hardening checklist for a new site, with the score as progress.", "បញ្ជីពិនិត្យការពង្រឹងសម្រាប់គេហទំព័រថ្មី ដោយពិន្ទុជាវឌ្ឍនភាព។"],
      ["Quarterly review: keep the Markdown reports in the repo.", "ការពិនិត្យប្រចាំត្រីមាស៖ រក្សារបាយការណ៍ Markdown ក្នុង repo។"],
    ],
    practices: [
      [
        "Analyse the full config with `include`s expanded (`nginx -T`), otherwise missing directives may live in a file you did not paste.",
        "វិភាគ config ពេញលេញជាមួយ `include` ពង្រីក (`nginx -T`) បើមិនដូច្នេះទេ directive ដែលបាត់អាចនៅក្នុងឯកសារដែលអ្នកមិនបានបិទភ្ជាប់។",
      ],
      [
        "A finding is a recommendation, not a verdict: an internal-only service may legitimately skip HSTS or rate limits.",
        "លទ្ធផលជាអនុសាសន៍ មិនមែនសាលក្រមទេ៖ សេវាខាងក្នុងអាចរំលង HSTS ឬ rate limit ដោយសមហេតុផល។",
      ],
      [
        "Fix `high` first; one `add_header` per location can silently drop inherited security headers (S011).",
        "ជួសជុល `high` មុន; `add_header` មួយក្នុង location អាចបោះបង់ security header ដែលទទួលមរតកដោយស្ងាត់ (S011)។",
      ],
    ],
    errors: [
      [
        ["Score is low on a fragment", "ពិន្ទុទាបលើ fragment"],
        [
          "Without `http` and `events`, rules such as worker_processes or global TLS settings cannot be judged.",
          "បើគ្មាន `http` និង `events` ច្បាប់ដូចជា worker_processes ឬការកំណត់ TLS សកល មិនអាចវិនិច្ឆ័យ។",
        ],
        ["Paste the complete file or accept that global rules do not apply.", "បិទភ្ជាប់ឯកសារពេញលេញ ឬទទួលយកថាច្បាប់សកលមិនអនុវត្ត។"],
      ],
      [
        ["S004 headers reported although I set them", "S004 header ត្រូវបានរាយការណ៍ ទោះខ្ញុំបានកំណត់"],
        [
          "The `add_header` is in a different `server`/`location` than the one reported, or a location overrides the list.",
          "`add_header` នៅក្នុង `server`/`location` ផ្សេងពីអ្វីដែលរាយការណ៍ ឬ location ជំនួសបញ្ជី។",
        ],
        [
          "Set headers where the response is produced and repeat them in locations that have their own `add_header`.",
          "កំណត់ header កន្លែងដែលការឆ្លើយតបត្រូវបានផលិត ហើយធ្វើម្ដងទៀតក្នុង location ដែលមាន `add_header` ផ្ទាល់ខ្លួន។",
        ],
      ],
    ],
    security: [
      [
        "Runs locally. The analysis is static: it does not prove your server is secure, scan it, or test TLS - use the SSL and header scanners for live checks.",
        "ដំណើរការក្នុងម៉ាស៊ីនរបស់អ្នក។ ការវិភាគជា static៖ វាមិនបញ្ជាក់ថាម៉ាស៊ីនមេសុវត្ថិភាព មិនស្កេន ឬសាកល្បង TLS ទេ - ប្រើ scanner SSL និង header សម្រាប់ការពិនិត្យផ្ទាល់។",
      ],
    ],
    compat: [
      [
        "Rule IDs",
        [
          "S = security (S001 version visible, S002 TLS versions, S003 HSTS, S005 autoindex, S006 weak ciphers, S009 body size, S010 hidden files, S011 add_header inheritance, S013 alias traversal), P = performance (P001 gzip, P002 sendfile, P010-P012 TLS cache, HTTP/2, OCSP), R = reliability (R001 proxy timeouts, R007 nofile, R008 upstream keepalive, R010 worker_processes).",
          "S = សុវត្ថិភាព (S001 កំណែបង្ហាញ, S002 កំណែ TLS, S003 HSTS, S005 autoindex, S006 cipher ខ្សោយ, S009 ទំហំ body, S010 ឯកសារលាក់, S011 មរតក add_header, S013 alias traversal), P = ដំណើរការ (P001 gzip, P002 sendfile, P010-P012 TLS cache, HTTP/2, OCSP), R = ភាពជឿជាក់ (R001 proxy timeout, R007 nofile, R008 upstream keepalive, R010 worker_processes)។",
        ],
      ],
    ],
    verify: [
      [["Test the configuration after applying fixes", "សាកល្បងការកំណត់បន្ទាប់ពីអនុវត្តវិធីជួសជុល"], "sudo nginx -t"],
      [
        ["Confirm the headers live", "បញ្ជាក់ header ផ្ទាល់"],
        "curl -sI https://example.com | grep -iE 'strict-transport|x-frame|x-content|referrer|server'",
      ],
      [["Confirm TLS versions", "បញ្ជាក់កំណែ TLS"], "nmap --script ssl-enum-ciphers -p 443 example.com"],
    ],
    related: [
      "nginx-security-config-analyzer",
      "nginx-config-validator",
      "nginx-security-hardening-generator",
      "nginx-security-headers-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 7
  buildDoc({
    slug: "nginx-server-block-generator",
    overview: [
      "Generates one `server {}` block for a site: static files, single page app, PHP-FPM or a fixed `return`, with optional TLS, HTTP to HTTPS redirect, `www` redirect, default server, gzip, security headers, custom error pages and per-site logs.",
      "បង្កើតប្លុក `server {}` មួយសម្រាប់គេហទំព័រ៖ ឯកសារ static, single page app, PHP-FPM ឬ `return` ថេរ ជាមួយ TLS ជាជម្រើស redirect HTTP ទៅ HTTPS redirect `www` default server gzip security header ទំព័រកំហុសផ្ទាល់ខ្លួន និង log ក្នុងមួយគេហទំព័រ។",
    ],
    purpose: [
      "Server blocks decide which site answers a request. Getting `listen`, `server_name`, `default_server` and the redirect pairs right avoids the most common routing surprises.",
      "server block សម្រេចថាគេហទំព័រណាឆ្លើយសំណើ។ ការកំណត់ `listen`, `server_name`, `default_server` និងគូ redirect ឲ្យត្រឹមត្រូវជៀសវាងភាពភ្ញាក់ផ្អើលក្នុងការ route ដែលជួបញឹកញាប់បំផុត។",
    ],
    whenToUse: [
      "For a single domain on a server. For many domains in one go use the Virtual Host Generator; for proxying use the Reverse Proxy Generator.",
      "សម្រាប់ដែនតែមួយលើម៉ាស៊ីនមេ។ សម្រាប់ដែនច្រើនក្នុងពេលតែមួយ ប្រើ Virtual Host Generator; សម្រាប់ proxy ប្រើ Reverse Proxy Generator។",
    ],
    steps: [
      ["Enter the domain names and pick the mode (static, spa, php or return).", "បញ្ចូលឈ្មោះដែន ហើយជ្រើសរបៀប (static, spa, php ឬ return)។"],
      ["Set the document root, index files and logs.", "កំណត់ document root ឯកសារ index និង log។"],
      [
        "Enable TLS and choose redirects (HTTP to HTTPS, www to bare domain), HTTP/2 and HSTS.",
        "បើក TLS ហើយជ្រើស redirect (HTTP ទៅ HTTPS, www ទៅដែនទទេ) HTTP/2 និង HSTS។",
      ],
      [
        "Copy the output to `/etc/nginx/conf.d/<domain>.conf`, run `nginx -t`, reload.",
        "ចម្លងលទ្ធផលទៅ `/etc/nginx/conf.d/<domain>.conf` រត់ `nginx -t` reload។",
      ],
    ],
    options: [
      [
        "domain",
        ["Server names separated by spaces; the first is the canonical name.", "ឈ្មោះម៉ាស៊ីនមេដោយដកឃ្លា; ឈ្មោះដំបូងជាឈ្មោះស្តង់ដារ។"],
        "example.com www.example.com",
      ],
      [
        "mode",
        [
          "`static`, `spa` (try_files to /index.html), `php` (PHP-FPM) or `return` (answers with a fixed status).",
          "`static`, `spa` (try_files ទៅ /index.html), `php` (PHP-FPM) ឬ `return` (ឆ្លើយដោយ status ថេរ)។",
        ],
        "static",
        ["static", "spa", "php", "return"],
      ],
      ["root", ["Document root.", "document root។"], "/var/www/example.com/html"],
      ["indexFiles", ["Files for `index`, space separated.", "ឯកសារសម្រាប់ `index` ដោយដកឃ្លា។"], "index.html index.htm"],
      [
        "wwwRedirect",
        [
          "Adds a separate server that redirects the `www.` or bare name to the canonical one with `301`.",
          "បន្ថែម server ដាច់ដោយឡែកដែល redirect ឈ្មោះ `www.` ឬទទេទៅឈ្មោះស្តង់ដារដោយ `301`។",
        ],
        "false",
      ],
      [
        "defaultServer",
        [
          "Marks the block `default_server` so requests for unknown host names land here instead of on an arbitrary site.",
          "សម្គាល់ប្លុកជា `default_server` ដើម្បីឲ្យសំណើសម្រាប់ឈ្មោះ host មិនស្គាល់មកដល់ទីនេះ ជំនួសឲ្យគេហទំព័រចៃដន្យ។",
        ],
        "false",
      ],
      ["gzip", ["Compresses text responses.", "បង្ហាប់ការឆ្លើយតបអក្សរ។"], "true"],
      ["securityHeaders", ["Adds the basic security headers.", "បន្ថែម security header មូលដ្ឋាន។"], "true"],
      [
        "customErrorPages",
        [
          "Adds `error_page 404 /404.html;` and `error_page 500 502 503 504 /50x.html;` with `internal` locations.",
          "បន្ថែម `error_page 404 /404.html;` និង `error_page 500 502 503 504 /50x.html;` ជាមួយ location `internal`។",
        ],
        "true",
      ],
      ["accessLog", ["Per-site access log path.", "ផ្លូវ access log ក្នុងមួយគេហទំព័រ។"], "/var/log/nginx/example.com.access.log"],
      ["errorLog", ["Per-site error log path.", "ផ្លូវ error log ក្នុងមួយគេហទំព័រ។"], "/var/log/nginx/example.com.error.log"],
    ],
    common: ["nginxVersion", "edition", "output", "tls", "certPath", "keyPath", "tlsProfile", "http2", "http3", "hsts", "redirectHttp"],
    directives: ["listen", "server_name", "root", "index", "try_files", "error_page", "internal", "return", "access_log", "error_log"],
    basic: [
      ex(
        ["Static site with default server and custom 404", "គេហទំព័រ static ជាមួយ default server និង 404 ផ្ទាល់ខ្លួន"],
        `server {
    listen 80 default_server;
    server_name example.com www.example.com;
    root /var/www/example.com/html;
    index index.html index.htm;

    error_page 404 /404.html;
    error_page 500 502 503 504 /50x.html;
    location = /404.html { internal; }
    location = /50x.html { internal; }

    location / {
        try_files $uri $uri/ =404;
    }
    access_log /var/log/nginx/example.com.access.log;
    error_log /var/log/nginx/example.com.error.log warn;
}`,
      ),
    ],
    advanced: [
      ex(
        ["HTTPS with www to bare redirect and HTTP redirect", "HTTPS ជាមួយ redirect www ទៅដែនទទេ និង redirect HTTP"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://example.com$request_uri;
}
server {
    listen 443 ssl;
    http2 on;
    server_name www.example.com;
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    return 301 https://example.com$request_uri;
}
server {
    listen 443 ssl;
    http2 on;
    server_name example.com;
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    root /var/www/example.com/html;
    location / { try_files $uri $uri/ =404; }
}`,
        {
          description: [
            "The `www` server needs a certificate too: the TLS handshake happens before the redirect.",
            "server `www` ក៏ត្រូវការ certificate ដែរ៖ handshake TLS កើតឡើងមុន redirect។",
          ],
        },
      ),
    ],
    useCases: [
      ["A marketing site: static mode, www redirect, HTTPS.", "គេហទំព័រទីផ្សារ៖ របៀប static, redirect www, HTTPS។"],
      [
        "A catch-all `default_server` that answers 444 or a neutral page to scanners using the server IP.",
        "`default_server` ចាប់ទាំងអស់ដែលឆ្លើយ 444 ឬទំព័រអព្យាក្រឹតដល់ scanner ដែលប្រើ IP ម៉ាស៊ីនមេ។",
      ],
      ["A parked domain with `return 301` to the main brand site.", "ដែនដែលទុកដោយ `return 301` ទៅគេហទំព័រម៉ាកសំខាន់។"],
    ],
    practices: [
      [
        "Exactly one `default_server` per address and port; give it a neutral response.",
        "មាន `default_server` តែមួយក្នុងមួយអាសយដ្ឋាននិង port; ឲ្យវាការឆ្លើយអព្យាក្រឹត។",
      ],
      ["Prefer `return 301` over `rewrite` for whole-site redirects.", "ចូលចិត្ត `return 301` ជាងមែន `rewrite` សម្រាប់ redirect ទាំងគេហទំព័រ។"],
      ["Use one log file per site so you can rotate and analyse them separately.", "ប្រើឯកសារ log មួយក្នុងមួយគេហទំព័រ ដើម្បីបង្វិលនិងវិភាគដោយឡែក។"],
    ],
    errors: [
      [
        [
          'nginx: [warn] conflicting server name "example.com" on 0.0.0.0:80, ignored',
          'nginx: [warn] conflicting server name "example.com" on 0.0.0.0:80, ignored',
        ],
        [
          "Two server blocks use the same name and port (often an old file in conf.d).",
          "server block ពីរប្រើឈ្មោះនិង port ដូចគ្នា (ជារឿយៗឯកសារចាស់ក្នុង conf.d)។",
        ],
        [
          "Find them with `nginx -T | grep -n server_name` and remove the duplicate.",
          "រកវាដោយ `nginx -T | grep -n server_name` ហើយលុបអ្វីដែលស្ទួន។",
        ],
      ],
      [
        ["duplicate default server for 0.0.0.0:80", "duplicate default server for 0.0.0.0:80"],
        ["Two blocks have `default_server` on the same address and port.", "ប្លុកពីរមាន `default_server` លើអាសយដ្ឋាននិង port ដូចគ្នា។"],
        ["Keep it in one block only.", "រក្សាវាក្នុងប្លុកតែមួយ។"],
      ],
      [
        ["403 Forbidden on /", "403 Forbidden លើ /"],
        ["No index file in the root or the nginx user cannot read the directory.", "គ្មានឯកសារ index ក្នុង root ឬអ្នកប្រើ nginx មិនអាចអានថត។"],
        [
          "Check `ls -ld` of every parent directory and the `user` directive; add the index file.",
          "ពិនិត្យ `ls -ld` នៃថតមេទាំងអស់ និង directive `user`; បន្ថែមឯកសារ index។",
        ],
      ],
    ],
    security: [
      [
        "The default server should not reveal real site names: use `return 444;` or a blank page.",
        "default server មិនគួរបង្ហាញឈ្មោះគេហទំព័រពិតទេ៖ ប្រើ `return 444;` ឬទំព័រទទេ។",
      ],
      ["Do not point `root` at a directory that contains `.git`, backups or `.env`.", "កុំចង្អុល `root` ទៅថតដែលមាន `.git`, backup ឬ `.env`។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Request the site by Host header without DNS", "ស្នើគេហទំព័រតាម Host header ដោយគ្មាន DNS"],
        "curl -sI -H 'Host: example.com' http://127.0.0.1/",
      ],
    ],
    related: [
      "nginx-config-generator",
      "nginx-virtual-host-generator",
      "nginx-location-block-generator",
      "nginx-http-to-https-redirect-generator",
      "nginx-domain-redirect-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 8
  buildDoc({
    slug: "nginx-location-block-generator",
    overview: [
      "Generates one `location` block for a path, with the right match type (prefix, exact `=`, priority prefix `^~`, regex `~`, case-insensitive regex `~*`) and a purpose: static files, `alias`, reverse proxy, PHP, cached static assets, deny, return, redirect, internal, named location or a health check.",
      "បង្កើតប្លុក `location` មួយសម្រាប់ផ្លូវមួយ ជាមួយប្រភេទផ្គូផ្គងត្រឹមត្រូវ (prefix, exact `=`, priority prefix `^~`, regex `~`, regex មិនប្រកាន់អក្សរ `~*`) និងគោលបំណង៖ ឯកសារ static, `alias`, reverse proxy, PHP, static asset មាន cache, deny, return, redirect, internal, named location ឬ health check។",
    ],
    purpose: [
      "Location matching is the most misunderstood part of nginx. The tool writes the modifier you ask for and explains the order: exact (`=`), then `^~` prefixes, then regex in file order, then the longest plain prefix.",
      "ការផ្គូផ្គង location ជាផ្នែកដែលយល់ច្រឡំច្រើនបំផុតនៃ nginx។ ឧបករណ៍សរសេរ modifier ដែលអ្នកសុំ ហើយពន្យល់លំដាប់៖ exact (`=`) បន្ទាប់មក prefix `^~` បន្ទាប់មក regex តាមលំដាប់ឯកសារ បន្ទាប់មក prefix ធម្មតាវែងបំផុត។",
    ],
    whenToUse: [
      "When you need to add or fix one path inside an existing server block: an API prefix, a cache rule for assets, a blocked path, a health endpoint.",
      "ពេលអ្នកត្រូវបន្ថែម ឬជួសជុលផ្លូវមួយក្នុង server block ដែលមានស្រាប់៖ prefix API, ច្បាប់ cache សម្រាប់ asset, ផ្លូវដែលត្រូវរារាំង, endpoint health។",
    ],
    steps: [
      ["Enter the path and choose how it is matched.", "បញ្ចូលផ្លូវ ហើយជ្រើសរបៀបផ្គូផ្គង។"],
      ["Choose the purpose and fill its target (backend URL, directory, status).", "ជ្រើសគោលបំណង ហើយបំពេញគោលដៅ (URL backend ថត status)។"],
      ["Tick WebSocket, CORS or `access_log off` when needed.", "ធីក WebSocket, CORS ឬ `access_log off` ពេលត្រូវការ។"],
      ["Paste the block inside your `server {}` and test.", "បិទភ្ជាប់ប្លុកក្នុង `server {}` របស់អ្នក ហើយសាកល្បង។"],
    ],
    options: [
      [
        "path",
        [
          "URI prefix or regex (for regex match types write it without the leading `~`).",
          "URI prefix ឬ regex (សម្រាប់ប្រភេទ regex សរសេរដោយគ្មាន `~` នៅខាងមុខ)។",
        ],
        "/api/",
      ],
      [
        "match",
        [
          "`prefix` (none), `exact` (`=`), `priority` (`^~`), `regex` (`~`, case sensitive), `iregex` (`~*`).",
          "`prefix` (គ្មាន), `exact` (`=`), `priority` (`^~`), `regex` (`~` ប្រកាន់អក្សរ), `iregex` (`~*` មិនប្រកាន់អក្សរ)។",
        ],
        "prefix",
        ["prefix", "exact", "priority", "regex", "iregex"],
      ],
      [
        "purpose",
        [
          "What the location does: `static`, `alias`, `proxy`, `php`, `static-assets`, `deny`, `return`, `redirect`, `internal`, `named`, `healthcheck`.",
          "អ្វីដែល location ធ្វើ៖ `static`, `alias`, `proxy`, `php`, `static-assets`, `deny`, `return`, `redirect`, `internal`, `named`, `healthcheck`។",
        ],
        "proxy",
        ["static", "alias", "proxy", "php", "static-assets", "deny", "return", "redirect", "internal", "named", "healthcheck"],
      ],
      [
        "target",
        [
          "Backend URL, directory, redirect target or status, depending on the purpose.",
          "URL backend ថត គោលដៅ redirect ឬ status តាមគោលបំណង។",
        ],
        "http://127.0.0.1:3000",
      ],
      ["cacheDays", ["For `static-assets`: `expires` in days.", "សម្រាប់ `static-assets`៖ `expires` គិតជាថ្ងៃ។"], "30"],
      ["websocket", ["Proxy: adds the Upgrade/Connection headers.", "Proxy៖ បន្ថែម header Upgrade/Connection។"], "false"],
      [
        "cors",
        [
          "Adds `Access-Control-Allow-*` headers and answers `OPTIONS` preflight with `204`.",
          "បន្ថែម header `Access-Control-Allow-*` ហើយឆ្លើយ preflight `OPTIONS` ដោយ `204`។",
        ],
        "false",
      ],
      ["logOff", ["Writes `access_log off;` (health checks, assets).", "សរសេរ `access_log off;` (health check, asset)។"], "false"],
    ],
    directives: ["location", "proxy_pass", "alias", "try_files", "return", "internal", "expires", "access_log", "deny", "proxy_set_header"],
    basic: [
      ex(
        ["API prefix proxied to a backend", "prefix API ដែល proxy ទៅ backend"],
        `location /api/ {
    proxy_pass http://127.0.0.1:3000/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}`,
        {
          description: [
            "With the trailing slash on `proxy_pass`, `/api/users` reaches the backend as `/users`. Without it the backend receives `/api/users`.",
            "ជាមួយ slash ចុងលើ `proxy_pass` `/api/users` ដល់ backend ជា `/users`។ បើគ្មានវា backend ទទួល `/api/users`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Order of matching in practice", "លំដាប់ផ្គូផ្គងក្នុងការអនុវត្ត"],
        `server {
    listen 8080;
    location = /health { access_log off; return 200 "ok\\n"; }
    location ^~ /static/ { alias /var/www/static/; expires 30d; }
    location ~* \\.(?:jpg|png|css|js)$ { expires 7d; }
    location /api/ { return 200 "api\\n"; }
    location / { return 200 "root\\n"; }
}`,
        {
          description: [
            "`/static/a.png` hits the `^~` block and never the regex; `/health` hits the exact match; `/api/x` the longest prefix.",
            "`/static/a.png` ត្រូវប្លុក `^~` ហើយមិនដែលត្រូវ regex; `/health` ត្រូវ exact; `/api/x` ត្រូវ prefix វែងបំផុត។",
          ],
          output: "curl -s localhost:8080/health -> ok\ncurl -s localhost:8080/api/x -> api",
        },
      ),
    ],
    useCases: [
      ["Block `/.git` and `/wp-admin` from the internet.", "រារាំង `/.git` និង `/wp-admin` ពីអ៊ីនធឺណិត។"],
      ["Serve user uploads from a different directory with `alias`.", "បម្រើ upload របស់អ្នកប្រើពីថតផ្សេងដោយ `alias`។"],
      [
        "A `/healthz` endpoint for a load balancer without writing to the access log.",
        "endpoint `/healthz` សម្រាប់ load balancer ដោយមិនសរសេរក្នុង access log។",
      ],
    ],
    practices: [
      [
        "Prefer prefix locations; use regex only when the pattern really needs it, because regex locations are order-dependent.",
        "ចូលចិត្ត location prefix; ប្រើ regex តែពេលលំនាំពិតជាត្រូវការ ព្រោះ regex location អាស្រ័យលំដាប់។",
      ],
      ["Use `^~` for a static directory so a global image regex cannot hijack it.", "ប្រើ `^~` សម្រាប់ថត static ដើម្បីកុំឲ្យ regex រូបភាពសកលរំលោភ។"],
      ["Match slashes in `location` and `alias` the same way.", "ផ្គូផ្គង slash ក្នុង `location` និង `alias` ឲ្យដូចគ្នា។"],
    ],
    errors: [
      [
        ['"alias" directive is duplicate or file not found', '"alias" directive is duplicate or file not found'],
        [
          "`alias` used together with `root`, or in a regex location without a capture.",
          "`alias` ប្រើជាមួយ `root` ឬក្នុង regex location ដោយគ្មាន capture។",
        ],
        [
          "Use one of them per location; in regex locations write `alias /dir/$1;` with a capture.",
          "ប្រើមួយក្នុងមួយ location; ក្នុង regex location សរសេរ `alias /dir/$1;` ជាមួយ capture។",
        ],
      ],
      [
        ["Backend receives the wrong path", "backend ទទួលផ្លូវខុស"],
        [
          "The trailing slash of `proxy_pass` strips or keeps the location prefix.",
          "slash ចុងនៃ `proxy_pass` ដកចេញ ឬរក្សា prefix របស់ location។",
        ],
        ["Test both forms with `curl -v` and the backend's access log.", "សាកល្បងទាំងពីរទម្រង់ដោយ `curl -v` និង access log របស់ backend។"],
      ],
      [
        ["Wrong location is used", "location ខុសត្រូវបានប្រើ"],
        ["A regex location earlier in the file wins over a plain prefix.", "regex location នៅមុនក្នុងឯកសារឈ្នះ prefix ធម្មតា។"],
        [
          "Use `=` or `^~`, or debug with `curl` and `add_header X-Loc name`.",
          "ប្រើ `=` ឬ `^~` ឬ debug ដោយ `curl` និង `add_header X-Loc name`។",
        ],
      ],
    ],
    security: [
      [
        "An `alias` prefix without matching slashes allows reading files outside the directory (`/img../secret`).",
        "prefix `alias` ដែលមាន slash មិនត្រូវគ្នា អនុញ្ញាតអានឯកសារក្រៅថត (`/img../secret`)។",
      ],
      [
        "`deny all;` locations must come with a regex that cannot be bypassed by encoding: test with `%2e%2e/` too.",
        "location `deny all;` ត្រូវមាន regex ដែលមិនអាចរំលងដោយ encoding៖ សាកល្បងជាមួយ `%2e%2e/` ផងដែរ។",
      ],
    ],
    checkConfig: true,
    verify: [[["Check which location answers", "ពិនិត្យថា location ណាឆ្លើយ"], "curl -si http://127.0.0.1:8080/api/x | head -n 12"]],
    related: [
      "nginx-server-block-generator",
      "nginx-reverse-proxy-generator",
      "nginx-path-routing-generator",
      "nginx-url-rewrite-generator",
      "nginx-path-traversal-protection-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 9
  buildDoc({
    slug: "nginx-upstream-block-generator",
    overview: [
      "Generates an `upstream {}` group: servers with weights, backup and down flags, a balancing method (round robin, `least_conn`, `ip_hash`, `hash`, `random`, `least_time` on Plus), keep-alive connections, failure detection and an optional shared-memory zone.",
      "បង្កើតក្រុម `upstream {}`៖ ម៉ាស៊ីនមេជាមួយទម្ងន់ ទង់ backup និង down វិធី balancing (round robin, `least_conn`, `ip_hash`, `hash`, `random`, `least_time` លើ Plus) ការតភ្ជាប់ keep-alive ការរកឃើញបរាជ័យ និង shared-memory zone ជាជម្រើស។",
    ],
    purpose: [
      "An upstream group is how nginx load-balances and survives backend failures. The right `max_fails`, `fail_timeout` and `keepalive` values decide whether one bad server causes errors for users.",
      "ក្រុម upstream គឺជាវិធីដែល nginx ចែកបន្ទុក និងរួចផុតពីការបរាជ័យ backend។ តម្លៃ `max_fails`, `fail_timeout` និង `keepalive` ត្រឹមត្រូវសម្រាប់សម្រេចថាម៉ាស៊ីនមេអាក្រក់មួយបង្កកំហុសដល់អ្នកប្រើឬអត់។",
    ],
    whenToUse: [
      "Whenever more than one backend serves an app, or you want keep-alive to a single backend. Use the Load Balancer Generator when you also need the server block around it.",
      "ពេលណាមាន backend ច្រើនជាងមួយបម្រើកម្មវិធី ឬចង់បាន keep-alive ទៅ backend តែមួយ។ ប្រើ Load Balancer Generator ពេលអ្នកត្រូវការ server block ជុំវិញផងដែរ។",
    ],
    steps: [
      [
        "Name the group and list one server per line, with optional `weight=`, `backup`, `down`, `max_conns=`.",
        "ដាក់ឈ្មោះក្រុម ហើយបញ្ជីម៉ាស៊ីនមេមួយក្នុងមួយបន្ទាត់ ជាមួយ `weight=`, `backup`, `down`, `max_conns=` ជាជម្រើស។",
      ],
      ["Choose the balancing method; for `hash` set the key and `consistent`.", "ជ្រើសវិធី balancing; សម្រាប់ `hash` កំណត់ key និង `consistent`។"],
      ["Set keep-alive and the failure thresholds.", "កំណត់ keep-alive និងកម្រិតបរាជ័យ។"],
      [
        "Optionally include a ready `server` that proxies to the group; copy and test.",
        "ជាជម្រើស រួមបញ្ចូល `server` ដែលបានរៀបចំ ដែល proxy ទៅក្រុម; ចម្លង និងសាកល្បង។",
      ],
    ],
    options: [
      ["name", ["Name of the group, used as `proxy_pass http://<name>;`.", "ឈ្មោះក្រុម ប្រើជា `proxy_pass http://<name>;`។"], "backend"],
      [
        "servers",
        [
          "One backend per line: `host:port` followed by parameters (`weight=3`, `backup`, `down`, `max_conns=100`).",
          "backend មួយក្នុងមួយបន្ទាត់៖ `host:port` តាមដោយប៉ារ៉ាម៉ែត្រ (`weight=3`, `backup`, `down`, `max_conns=100`)។",
        ],
        "10.0.0.11:8080 weight=3 / 10.0.0.12:8080 / 10.0.0.13:8080 backup",
      ],
      [
        "method",
        [
          "Balancing method: `round_robin` (default, no directive), `least_conn`, `ip_hash`, `hash`, `random` (`random two least_conn` style), `least_time` (Plus only).",
          "វិធី balancing៖ `round_robin` (លំនាំដើម គ្មាន directive), `least_conn`, `ip_hash`, `hash`, `random`, `least_time` (Plus តែប៉ុណ្ណោះ)។",
        ],
        "round_robin",
        ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"],
      ],
      [
        "hashKey",
        ["Key for `hash`, for example `$request_uri` or `$cookie_session`.", "key សម្រាប់ `hash` ឧទាហរណ៍ `$request_uri` ឬ `$cookie_session`។"],
        "$request_uri",
      ],
      [
        "consistent",
        [
          "Adds `consistent` to `hash` (ketama): adding or removing a server remaps only a fraction of keys.",
          "បន្ថែម `consistent` ទៅ `hash` (ketama)៖ ការបន្ថែម ឬដកម៉ាស៊ីនមេ remap តែផ្នែកតូចនៃ key។",
        ],
        "true",
      ],
      [
        "keepalive",
        ["Idle keep-alive connections cached per worker (0 disables).", "ការតភ្ជាប់ keep-alive ទំនេរដែលទុកក្នុងមួយ worker (0 បិទ)។"],
        "16",
      ],
      [
        "keepaliveTimeout",
        ["Idle time before an upstream connection is closed (1.15.3+).", "ពេលទំនេរមុនបិទការតភ្ជាប់ upstream (1.15.3+)។"],
        "60s",
      ],
      [
        "maxFails",
        [
          "Failures within `fail_timeout` after which a server is considered unavailable.",
          "ចំនួនបរាជ័យក្នុង `fail_timeout` ដែលក្រោយនោះម៉ាស៊ីនមេត្រូវបានចាត់ទុកថាមិនអាចប្រើបាន។",
        ],
        "3",
      ],
      [
        "failTimeout",
        ["Both the window for counting failures and how long the server then stays out.", "ទាំងបង្អួចរាប់បរាជ័យ និងរយៈពេលដែលម៉ាស៊ីនមេនៅក្រៅបន្ទាប់មក។"],
        "30s",
      ],
      ["zone", ["Adds `zone name 64k;` so workers share state.", "បន្ថែម `zone name 64k;` ដើម្បីឲ្យ worker ចែករំលែកស្ថានភាព។"], "false"],
      [
        "withServer",
        [
          "Also writes a `server {}` block with `proxy_pass` to the group, HTTP/1.1 and an empty `Connection` header (needed for keep-alive).",
          "ក៏សរសេរប្លុក `server {}` ដែល `proxy_pass` ទៅក្រុម HTTP/1.1 និង header `Connection` ទទេ (ត្រូវការសម្រាប់ keep-alive)។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: [
      "upstream",
      ["server", "upstream"],
      "least_conn",
      "ip_hash",
      "hash",
      "random",
      "least_time",
      "keepalive",
      "zone",
      "proxy_http_version",
      "proxy_set_header",
    ],
    basic: [
      ex(
        ["Weighted round robin with a backup", "round robin មានទម្ងន់ជាមួយ backup"],
        `upstream backend {
    server 10.0.0.11:8080 weight=3;
    server 10.0.0.12:8080;
    server 10.0.0.13:8080 backup;
    keepalive 16;
}
server {
    listen 80;
    server_name app.example.com;
    location / {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Consistent hashing in front of caches, with failure detection", "consistent hashing មុខ cache ជាមួយការរកឃើញបរាជ័យ"],
        `upstream cache_nodes {
    hash $request_uri consistent;
    zone cache_nodes 64k;
    server 10.0.0.21:8080 max_fails=3 fail_timeout=30s;
    server 10.0.0.22:8080 max_fails=3 fail_timeout=30s;
    server 10.0.0.23:8080 max_fails=3 fail_timeout=30s;
    keepalive 32;
    keepalive_timeout 60s;
}
server {
    listen 80;
    location / {
        proxy_pass http://cache_nodes;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
    }
}`,
        {
          description: [
            "`consistent` keeps most URLs on the same node when one node is added or removed, so caches stay warm.",
            "`consistent` រក្សា URL ភាគច្រើននៅ node ដដែលពេលបន្ថែម ឬដក node មួយ ដូច្នេះ cache នៅក្តៅ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Blue/green or canary: give the new version `weight=1` and the old `weight=9`.",
        "blue/green ឬ canary៖ ផ្ដល់កំណែថ្មី `weight=1` និងកំណែចាស់ `weight=9`។",
      ],
      ["Maintenance: mark a server `down` instead of deleting it, then reload.", "ថែទាំ៖ សម្គាល់ម៉ាស៊ីនមេ `down` ជំនួសឲ្យលុបវា បន្ទាប់មក reload។"],
      ["Keep-alive to a single backend to cut handshake latency.", "keep-alive ទៅ backend តែមួយដើម្បីកាត់បន្ថយ latency handshake។"],
    ],
    practices: [
      [
        'Always pair `keepalive` with `proxy_http_version 1.1;` and `proxy_set_header Connection "";`.',
        'តែងតែផ្គូផ្គង `keepalive` ជាមួយ `proxy_http_version 1.1;` និង `proxy_set_header Connection "";`។',
      ],
      [
        "Open Source only detects failures passively (real requests); use Plus `health_check` for active checks.",
        "Open Source រកឃើញបរាជ័យតែបែប passive (សំណើពិត); ប្រើ `health_check` របស់ Plus សម្រាប់ការពិនិត្យសកម្ម។",
      ],
      [
        "Keep `keepalive` small (about 2x the number of backends is a good start); it is per worker.",
        "រក្សា `keepalive` តូច (ប្រហែល 2x ចំនួន backend ជាការចាប់ផ្ដើមល្អ); វាក្នុងមួយ worker។",
      ],
    ],
    errors: [
      [
        ['host not found in upstream "app.internal"', 'host not found in upstream "app.internal"'],
        [
          "nginx resolves upstream names at start; the name does not resolve (DNS, /etc/hosts, Docker network).",
          "nginx ដោះស្រាយឈ្មោះ upstream ពេលចាប់ផ្ដើម; ឈ្មោះមិនដោះស្រាយ (DNS, /etc/hosts, បណ្ដាញ Docker)។",
        ],
        [
          "Fix the name or use an IP. For dynamic names use a `resolver` with a variable in `proxy_pass`, or `resolve` in Plus/1.27.3+.",
          "ជួសជុលឈ្មោះ ឬប្រើ IP។ សម្រាប់ឈ្មោះថាមវន្ត ប្រើ `resolver` ជាមួយអថេរក្នុង `proxy_pass` ឬ `resolve` ក្នុង Plus/1.27.3+។",
        ],
      ],
      [
        ['"backup" is not supported', '"backup" is not supported'],
        [
          "`backup` cannot be combined with `hash`, `ip_hash` or `random` balancing.",
          "`backup` មិនអាចរួមជាមួយ balancing `hash`, `ip_hash` ឬ `random`។",
        ],
        ["Use `least_conn` or round robin, or drop the backup server.", "ប្រើ `least_conn` ឬ round robin ឬលុបម៉ាស៊ីនមេ backup។"],
      ],
      [
        ["All traffic hits one server", "ចរាចរណ៍ទាំងអស់ទៅម៉ាស៊ីនមេតែមួយ"],
        [
          "`ip_hash` with clients behind one NAT or proxy, or all clients come from the load balancer in front.",
          "`ip_hash` ជាមួយអតិថិជនក្រោម NAT ឬ proxy តែមួយ ឬអតិថិជនទាំងអស់មកពី load balancer ខាងមុខ។",
        ],
        [
          "Hash a cookie or header instead, or use `real_ip_header` so the real client IP is used.",
          "hash cookie ឬ header ជំនួស ឬប្រើ `real_ip_header` ដើម្បីប្រើ IP អតិថិជនពិត។",
        ],
      ],
    ],
    security: [
      [
        "Backends in an upstream are usually trusted; send them traffic only over a private network or TLS (`https://` in `proxy_pass` plus `proxy_ssl_verify on`).",
        "backend ក្នុង upstream ជាធម្មតាត្រូវបានទុកចិត្ត; ផ្ញើចរាចរណ៍ដល់ពួកវាតែលើបណ្ដាញឯកជន ឬ TLS (`https://` ក្នុង `proxy_pass` បូក `proxy_ssl_verify on`)។",
      ],
      ["Do not expose backend ports publicly; bind them to private addresses.", "កុំបង្ហាញ port backend ជាសាធារណៈ; bind ពួកវាទៅអាសយដ្ឋានឯកជន។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Send requests and see the distribution in the backends' logs", "ផ្ញើសំណើ ហើយមើលការចែកចាយក្នុង log របស់ backend"],
        "for i in $(seq 1 20); do curl -s -o /dev/null -w '%{http_code}\\n' http://app.example.com/; done | sort | uniq -c",
      ],
    ],
    related: [
      "nginx-load-balancer-generator",
      "nginx-upstream-failover-generator",
      "nginx-reverse-proxy-generator",
      "nginx-api-gateway-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 10
  buildDoc({
    slug: "nginx-virtual-host-generator",
    overview: [
      "Generates many virtual hosts at once: one line per site (`domain type [backend]`) becomes a complete `server` block of type static, php or proxy, with optional TLS, HSTS, `www` redirects and a catch-all default server for unknown host names.",
      "បង្កើត virtual host ច្រើនក្នុងពេលតែមួយ៖ បន្ទាត់មួយក្នុងមួយគេហទំព័រ (`domain type [backend]`) ក្លាយជា `server` block ពេញលេញប្រភេទ static, php ឬ proxy ជាមួយ TLS, HSTS, redirect `www` ជាជម្រើស និង default server ចាប់ទាំងអស់សម្រាប់ឈ្មោះ host មិនស្គាល់។",
    ],
    purpose: [
      "Hosting several domains on one nginx is repetitive and easy to get inconsistent. One list gives every site the same TLS, redirect and security baseline.",
      "ការ host ដែនច្រើនលើ nginx មួយគឺធ្វើម្ដងទៀតៗ ហើយងាយមិនស្របគ្នា។ បញ្ជីមួយផ្ដល់ដល់គ្រប់គេហទំព័រនូវ TLS, redirect និងមូលដ្ឋានសុវត្ថិភាពដូចគ្នា។",
    ],
    whenToUse: [
      "For shared hosting style servers, agencies hosting client sites, or a lab with a few apps behind one IP. For a single site use the Server Block Generator.",
      "សម្រាប់ម៉ាស៊ីនមេបែប shared hosting ទីភ្នាក់ងារដែល host គេហទំព័រអតិថិជន ឬ lab ដែលមានកម្មវិធីមួយចំនួនក្រោម IP តែមួយ។ សម្រាប់គេហទំព័រតែមួយ ប្រើ Server Block Generator។",
    ],
    steps: [
      [
        "Write one site per line: `example.com static`, `blog.example.com php`, `app.example.com proxy http://127.0.0.1:3000`.",
        "សរសេរគេហទំព័រមួយក្នុងមួយបន្ទាត់៖ `example.com static`, `blog.example.com php`, `app.example.com proxy http://127.0.0.1:3000`។",
      ],
      ["Set the base directories for document roots and certificates.", "កំណត់ថតមូលដ្ឋានសម្រាប់ document root និង certificate។"],
      ["Choose TLS, HSTS, the `www` redirect and the catch-all.", "ជ្រើស TLS, HSTS, redirect `www` និង catch-all។"],
      [
        "Copy the file, run `nginx -t`, reload; create the document roots listed in the notes.",
        "ចម្លងឯកសារ រត់ `nginx -t` reload; បង្កើត document root ដែលបានបញ្ជីក្នុងកំណត់ចំណាំ។",
      ],
    ],
    options: [
      [
        "sites",
        [
          "One site per line: `domain type [backend]`, type is `static`, `php` or `proxy`; proxy needs a backend URL.",
          "គេហទំព័រមួយក្នុងមួយបន្ទាត់៖ `domain type [backend]` ប្រភេទគឺ `static`, `php` ឬ `proxy`; proxy ត្រូវការ URL backend។",
        ],
        "example.com static / blog.example.com php / app.example.com proxy http://127.0.0.1:3000",
      ],
      [
        "docRootBase",
        ["Base directory: each site gets `<base>/<domain>/html`.", "ថតមូលដ្ឋាន៖ គេហទំព័រនីមួយៗទទួល `<base>/<domain>/html`។"],
        "/var/www",
      ],
      [
        "tls",
        [
          "Enables HTTPS for every site, with per-site certificates under `certBase`.",
          "បើក HTTPS សម្រាប់គ្រប់គេហទំព័រ ជាមួយ certificate ក្នុងមួយគេហទំព័រក្រោម `certBase`។",
        ],
        "false",
      ],
      [
        "certBase",
        [
          "Directory of Let's Encrypt style certificates: `<certBase>/<domain>/fullchain.pem` and `privkey.pem`.",
          "ថតនៃ certificate បែប Let's Encrypt៖ `<certBase>/<domain>/fullchain.pem` និង `privkey.pem`។",
        ],
        "/etc/letsencrypt/live",
      ],
      ["hsts", ["Adds HSTS to HTTPS sites.", "បន្ថែម HSTS ដល់គេហទំព័រ HTTPS។"], "true"],
      [
        "wwwRedirect",
        ["Redirects `www.<domain>` to `<domain>` for each site.", "redirect `www.<domain>` ទៅ `<domain>` សម្រាប់គេហទំព័រនីមួយៗ។"],
        "true",
      ],
      [
        "defaultCatchAll",
        [
          "Adds a `default_server` that closes connections (`return 444`) for unknown host names; with TLS it uses `ssl_reject_handshake on;` where supported (1.19.4+).",
          "បន្ថែម `default_server` ដែលបិទការតភ្ជាប់ (`return 444`) សម្រាប់ឈ្មោះ host មិនស្គាល់; ជាមួយ TLS វាប្រើ `ssl_reject_handshake on;` ពេលគាំទ្រ (1.19.4+)។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["server_name", "listen", "ssl_reject_handshake", "return", "root", "fastcgi_pass", "proxy_pass"],
    basic: [
      ex(
        ["Two sites and a catch-all", "គេហទំព័រពីរ និង catch-all"],
        `server {
    listen 80 default_server;
    server_name _;
    return 444;
}
server {
    listen 80;
    server_name example.com;
    root /var/www/example.com/html;
    location / { try_files $uri $uri/ =404; }
}
server {
    listen 80;
    server_name app.example.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["HTTPS catch-all that never shows a real certificate", "catch-all HTTPS ដែលមិនបង្ហាញ certificate ពិត"],
        `server {
    listen 443 ssl default_server;
    ssl_reject_handshake on;
}
server {
    listen 443 ssl;
    http2 on;
    server_name example.com;
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    root /var/www/example.com/html;
}`,
        {
          description: [
            "`ssl_reject_handshake on;` (1.19.4+) refuses the handshake for unknown names, so scanners hitting your IP cannot read which sites you host from the default certificate.",
            "`ssl_reject_handshake on;` (1.19.4+) បដិសេធ handshake សម្រាប់ឈ្មោះមិនស្គាល់ ដូច្នេះ scanner ដែលវាយ IP របស់អ្នកមិនអាចអានថាអ្នក host គេហទំព័រណាពី certificate លំនាំដើមទេ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Hosting ten small client sites on one VPS with a shared baseline.", "host គេហទំព័រអតិថិជនតូចៗដប់លើ VPS មួយដែលមានមូលដ្ឋានរួម។"],
      ["Consolidating several single-site servers into one.", "បញ្ចូលម៉ាស៊ីនមេគេហទំព័រតែមួយច្រើនទៅមួយ។"],
    ],
    practices: [
      [
        "Run one certbot certificate per site (or a SAN certificate) and keep the directory layout the generator expects.",
        "ប្រើ certificate certbot មួយក្នុងមួយគេហទំព័រ (ឬ certificate SAN) ហើយរក្សាប្លង់ថតដែលឧបករណ៍រំពឹង។",
      ],
      [
        "Split big output into one file per site in `conf.d/` for easier review.",
        "បំបែកលទ្ធផលធំជាឯកសារមួយក្នុងមួយគេហទំព័រក្នុង `conf.d/` ដើម្បីងាយពិនិត្យ។",
      ],
      [
        "Keep the catch-all: it stops host-header probing and accidental exposure of the first site.",
        "រក្សា catch-all៖ វាបញ្ឈប់ការស៊ើប host-header និងការបង្ហាញគេហទំព័រដំបូងដោយចៃដន្យ។",
      ],
    ],
    errors: [
      [
        ["Site A answers for domain B", "គេហទំព័រ A ឆ្លើយសម្រាប់ដែន B"],
        [
          "No `server_name` matches, so nginx uses the first server (or the `default_server`) for that port.",
          "គ្មាន `server_name` ត្រូវគ្នា ដូច្នេះ nginx ប្រើ server ដំបូង (ឬ `default_server`) សម្រាប់ port នោះ។",
        ],
        [
          "Check spelling and DNS; keep the catch-all so the mismatch is visible.",
          "ពិនិត្យអក្ខរាវិរុទ្ធ និង DNS; រក្សា catch-all ដើម្បីឲ្យភាពមិនត្រូវគ្នាអាចមើលឃើញ។",
        ],
      ],
      [
        ["could not build server_names_hash", "could not build server_names_hash"],
        ["Many or long names exceed the hash bucket size.", "ឈ្មោះច្រើន ឬវែងលើសទំហំ bucket របស់ hash។"],
        ["Add `server_names_hash_bucket_size 128;` in `http`.", "បន្ថែម `server_names_hash_bucket_size 128;` ក្នុង `http`។"],
      ],
    ],
    security: [
      [
        "Give each PHP site its own PHP-FPM pool and user so one compromised site cannot read the others.",
        "ផ្ដល់ PHP site នីមួយៗ PHP-FPM pool និងអ្នកប្រើផ្ទាល់ខ្លួន ដើម្បីកុំឲ្យគេហទំព័រដែលត្រូវបានវាយប្រហារអានគេហទំព័រដទៃ។",
      ],
      ["Do not share a document root between sites.", "កុំចែករំលែក document root រវាងគេហទំព័រ។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Test each site by Host header", "សាកល្បងគេហទំព័រនីមួយៗតាម Host header"],
        "curl -sI -H 'Host: blog.example.com' http://127.0.0.1/ | head -n 3",
      ],
    ],
    related: [
      "nginx-server-block-generator",
      "nginx-config-generator",
      "nginx-environment-config-generator",
      "nginx-domain-redirect-generator",
    ],
    limitations: [
      ["TLS certificates are not created; use certbot or your CA first.", "certificate TLS មិនត្រូវបានបង្កើតទេ; ប្រើ certbot ឬ CA របស់អ្នកមុន។"],
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 11
  buildDoc({
    slug: "nginx-environment-config-generator",
    overview: [
      "Generates a configuration tuned for an environment: `development` (no cache, permissive, verbose logs), `staging` (production-like but not indexed by search engines) or `production` (cache, compression, hardening, limited logging) for the same app and domain.",
      "បង្កើតការកំណត់ដែលកែសម្រួលសម្រាប់បរិស្ថាន៖ `development` (គ្មាន cache អនុញ្ញាត log លម្អិត) `staging` (ដូច production ប៉ុន្តែមិនត្រូវ index ដោយ search engine) ឬ `production` (cache បង្ហាប់ ពង្រឹង log កំណត់) សម្រាប់កម្មវិធី និងដែនដូចគ្នា។",
    ],
    purpose: [
      "The same app needs different nginx behaviour in each stage. Caching in development hides changes; verbose errors in production leak internals; staging must never be indexed. The tool encodes these differences.",
      "កម្មវិធីតែមួយត្រូវការឥរិយាបថ nginx ខុសគ្នាក្នុងដំណាក់កាលនីមួយៗ។ cache ក្នុង development លាក់ការផ្លាស់ប្ដូរ; កំហុសលម្អិតក្នុង production លេចព័ត៌មានខាងក្នុង; staging មិនត្រូវ index ទេ។ ឧបករណ៍កូដភាពខុសគ្នាទាំងនេះ។",
    ],
    whenToUse: [
      "When you maintain dev/staging/prod configs by hand and want them to differ only on purpose.",
      "ពេលអ្នកថែរក្សា config dev/staging/prod ដោយដៃ ហើយចង់ឲ្យវាខុសគ្នាតែដោយចេតនា។",
    ],
    steps: [
      ["Choose the environment.", "ជ្រើសបរិស្ថាន។"],
      ["Enter the domain, the backend URL and the document root.", "បញ្ចូលដែន URL backend និង document root។"],
      ["Enable TLS for staging and production and set certificate paths.", "បើក TLS សម្រាប់ staging និង production ហើយកំណត់ផ្លូវ certificate។"],
      ["Generate one file per environment and deploy each to its own host.", "បង្កើតឯកសារមួយក្នុងមួយបរិស្ថាន ហើយ deploy ទៅ host នីមួយៗ។"],
    ],
    options: [
      [
        "environment",
        [
          "`development`: no caching (`expires -1`, `Cache-Control: no-store`), debug-friendly error log level. `staging`: production settings plus `X-Robots-Tag: noindex, nofollow` and a basic-auth hint. `production`: compression, long asset caching, security headers, `server_tokens off`.",
          "`development`៖ គ្មាន cache (`expires -1`, `Cache-Control: no-store`) កម្រិត error log សមស្របសម្រាប់ debug។ `staging`៖ ការកំណត់ production បូក `X-Robots-Tag: noindex, nofollow` និងសូចនាករ basic-auth។ `production`៖ បង្ហាប់ cache asset យូរ security header `server_tokens off`។",
        ],
        "production",
        ["development", "staging", "production"],
      ],
      [
        "domain",
        ["Domain of this environment, for example `staging.example.com`.", "ដែនរបស់បរិស្ថាននេះ ឧទាហរណ៍ `staging.example.com`។"],
        "example.com",
      ],
      ["backend", ["App backend for `proxy_pass`.", "backend កម្មវិធីសម្រាប់ `proxy_pass`។"], "http://127.0.0.1:3000"],
      [
        "root",
        ["Static files directory served directly (assets, uploads).", "ថតឯកសារ static ដែលបម្រើដោយផ្ទាល់ (asset upload)។"],
        "/var/www/app/public",
      ],
    ],
    common: ["nginxVersion", "edition", "output", "tls", "certPath", "keyPath"],
    directives: ["expires", "add_header", "server_tokens", "error_log", "access_log", "proxy_pass", "gzip", "limit_req"],
    basic: [
      ex(
        ["Development: never cache", "Development៖ មិនដែល cache"],
        `server {
    listen 80;
    server_name dev.example.com;
    error_log /var/log/nginx/dev.error.log debug;
    add_header Cache-Control "no-store" always;
    expires -1;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "`error_log ... debug` only produces debug output if nginx is built with `--with-debug`; otherwise it behaves like `error`.",
            "`error_log ... debug` ផលិតលទ្ធផល debug តែពេល nginx ត្រូវបាន build ជាមួយ `--with-debug`; បើមិនដូច្នេះវាដូច `error`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Staging: production-like but invisible to search engines", "Staging៖ ដូច production ប៉ុន្តែមើលមិនឃើញដោយ search engine"],
        `server {
    listen 80;
    server_name staging.example.com;
    server_tokens off;
    add_header X-Robots-Tag "noindex, nofollow" always;
    gzip on;
    gzip_types text/css application/javascript application/json;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}`,
        {
          description: [
            "Add `auth_basic` (see Basic Authentication Generator) or an IP allow-list as well: `noindex` hides the site from search but does not protect it.",
            "បន្ថែម `auth_basic` (មើល Basic Authentication Generator) ឬ allow-list IP ផងដែរ៖ `noindex` លាក់គេហទំព័រពី search ប៉ុន្តែមិនការពារវាទេ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Generating the three files in a deployment pipeline from one description.", "បង្កើតឯកសារទាំងបីក្នុង deployment pipeline ពីការពណ៌នាមួយ។"],
      ["Onboarding: show developers what differs between environments and why.", "ការណែនាំ៖ បង្ហាញអ្នកអភិវឌ្ឍន៍ថាអ្វីខុសគ្នារវាងបរិស្ថាន និងហេតុអ្វី។"],
    ],
    practices: [
      [
        "Keep staging as close to production as possible (same nginx version, TLS, headers) so staging bugs mean something.",
        "រក្សា staging ឲ្យជិត production តាមដែលអាច (កំណែ nginx TLS header ដូចគ្នា) ដើម្បីឲ្យកំហុស staging មានន័យ។",
      ],
      ["Never expose development configs to the internet.", "កុំបង្ហាញ config development ទៅអ៊ីនធឺណិតឡើយ។"],
      [
        "Protect staging with authentication or an allow-list, not only with `noindex`.",
        "ការពារ staging ដោយការផ្ទៀងផ្ទាត់ ឬ allow-list មិនមែនត្រឹម `noindex` ទេ។",
      ],
    ],
    errors: [
      [
        ["Changes are not visible in the browser (development)", "ការផ្លាស់ប្ដូរមិនបង្ហាញក្នុង browser (development)"],
        ["An older cached response with a long `expires`.", "ការឆ្លើយតបដែលបាន cache ចាស់ដែលមាន `expires` វែង។"],
        [
          "Hard refresh once; the development profile sends `no-store` from then on.",
          "refresh ដោយបង្ខំម្ដង; profile development ផ្ញើ `no-store` ចាប់ពីពេលនោះ។",
        ],
      ],
      [
        ["Search engines indexed staging", "search engine បាន index staging"],
        [
          "`X-Robots-Tag` was added after the crawler had already found the site.",
          "`X-Robots-Tag` ត្រូវបានបន្ថែមក្រោយពី crawler រកឃើញគេហទំព័ររួច។",
        ],
        ["Add authentication and request removal in the search console.", "បន្ថែមការផ្ទៀងផ្ទាត់ ហើយស្នើសុំការដកចេញក្នុង search console។"],
      ],
    ],
    security: [
      [
        "Production must not run with `debug` logs or verbose error pages; the production profile keeps `warn` and hides the version.",
        "Production មិនត្រូវរត់ជាមួយ log `debug` ឬទំព័រកំហុសលម្អិតទេ; profile production រក្សា `warn` ហើយលាក់កំណែ។",
      ],
      ["Use different certificates and secrets per environment.", "ប្រើ certificate និងអាថ៌កំបាំងផ្សេងគ្នាក្នុងមួយបរិស្ថាន។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check the cache and robots headers", "ពិនិត្យ header cache និង robots"],
        "curl -sI https://staging.example.com | grep -iE 'cache-control|x-robots-tag|expires'",
      ],
    ],
    related: [
      "nginx-config-generator",
      "nginx-server-block-generator",
      "nginx-basic-authentication-generator",
      "nginx-security-hardening-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 12
  buildDoc({
    slug: "nginx-directive-reference",
    overview: [
      "A searchable reference of nginx directives from the same database the validator uses: for each directive its allowed contexts, argument count, default value, first version, module, whether it is NGINX Plus only, deprecated or removed, and a short description in English and Khmer. Export the results as Markdown, JSON or CSV.",
      "ឯកសារយោង directive nginx ដែលអាចស្វែងរកបាន ពីមូលដ្ឋានទិន្នន័យដូច validator ប្រើ៖ សម្រាប់ directive នីមួយៗមានបរិបទដែលអនុញ្ញាត ចំនួនអាគុយម៉ង់ តម្លៃលំនាំដើម កំណែដំបូង module ថាតើមានតែ NGINX Plus លែងណែនាំ ឬត្រូវដកចេញ និងការពិពណ៌នាខ្លីជាអង់គ្លេសនិងខ្មែរ។ នាំចេញលទ្ធផលជា Markdown, JSON ឬ CSV។",
    ],
    purpose: [
      "Answers the questions you ask every day: can I use this directive here, since which version, in which module, and what is the default?",
      "ឆ្លើយសំណួរដែលអ្នកសួរជារៀងរាល់ថ្ងៃ៖ តើខ្ញុំអាចប្រើ directive នេះនៅទីនេះបានទេ ចាប់ពីកំណែណា ក្នុង module ណា និងតម្លៃលំនាំដើមជាអ្វី?",
    ],
    whenToUse: [
      "While writing a config, when `nginx -t` says `directive is not allowed here`, or to check whether a feature exists in your version. For the full official text always follow the nginx.org link.",
      "ពេលសរសេរ config ពេល `nginx -t` និយាយ `directive is not allowed here` ឬដើម្បីពិនិត្យថាមុខងារមានក្នុងកំណែរបស់អ្នក។ សម្រាប់អត្ថបទផ្លូវការពេញលេញ តែងតែតាមតំណ nginx.org។",
    ],
    steps: [
      [
        "Type a directive name or a word from its description (`proxy_cache`, `gzip`, `timeout`).",
        "វាយឈ្មោះ directive ឬពាក្យពីការពិពណ៌នារបស់វា (`proxy_cache`, `gzip`, `timeout`)។",
      ],
      [
        "Filter by context (for example `l` for location) and by module, or show only the common directives.",
        "ត្រងតាមបរិបទ (ឧទាហរណ៍ `l` សម្រាប់ location) និងតាម module ឬបង្ហាញតែ directive ទូទៅ។",
      ],
      [
        "Set the target version, edition and modules to see `available` or the reason it is not (needs newer version, removed, module missing, Plus only).",
        "កំណត់កំណែគោលដៅ edition និង module ដើម្បីមើល `available` ឬមូលហេតុដែលវាមិនមាន (ត្រូវការកំណែថ្មីជាង ត្រូវបានដកចេញ ខ្វះ module មានតែ Plus)។",
      ],
      ["Export the list or open the nginx.org page for details.", "នាំចេញបញ្ជី ឬបើកទំព័រ nginx.org សម្រាប់ព័ត៌មានលម្អិត។"],
    ],
    options: [
      [
        "query",
        [
          "Search text matched against the name (prefix first, then contains) and the description.",
          "អត្ថបទស្វែងរកផ្គូផ្គងនឹងឈ្មោះ (prefix មុន បន្ទាប់មក contains) និងការពិពណ៌នា។",
        ],
        "proxy_cache",
      ],
      [
        "context",
        [
          "Only directives allowed in this context: `m` main, `ev` events, `h` http, `s` server, `l` location, `u` upstream, `x` limit_except, `st` stream, `ss` stream server, `su` stream upstream.",
          "តែ directive ដែលអនុញ្ញាតក្នុងបរិបទនេះ៖ `m` main, `ev` events, `h` http, `s` server, `l` location, `u` upstream, `x` limit_except, `st` stream, `ss` stream server, `su` stream upstream។",
        ],
        "any",
        ["any", "m", "ev", "h", "s", "l", "u", "x", "st", "ss", "su"],
      ],
      [
        "module",
        [
          "Only directives of this module (`proxy`, `ssl`, `gzip`, `limit_req`, `stream_proxy`...).",
          "តែ directive របស់ module នេះ (`proxy`, `ssl`, `gzip`, `limit_req`, `stream_proxy`...)។",
        ],
        "",
      ],
      ["commonOnly", ["Hides rarely used directives.", "លាក់ directive ដែលប្រើកម្រ។"], "false"],
      ["format", ["Export format of the result list.", "ទ្រង់ទ្រាយនាំចេញនៃបញ្ជីលទ្ធផល។"], "markdown", ["markdown", "json", "csv"]],
      ["nginxVersion", ["Target version used for the availability column.", "កំណែគោលដៅដែលប្រើសម្រាប់ជួរ availability។"], "1.28"],
      [
        "edition",
        ["`oss` marks Plus-only directives as unavailable.", "`oss` សម្គាល់ directive ដែលមានតែ Plus ថាមិនមាន។"],
        "oss",
        ["oss", "plus"],
      ],
      ["mod_brotli", ["Count `brotli*` as available.", "រាប់ `brotli*` ថាមាន។"], "false"],
      ["mod_headers_more", ["Count `more_*` directives as available.", "រាប់ directive `more_*` ថាមាន។"], "false"],
      ["mod_njs", ["Count njs directives as available.", "រាប់ directive njs ថាមាន។"], "false"],
      ["mod_http_geoip", ["Count GeoIP directives as available.", "រាប់ directive GeoIP ថាមាន។"], "false"],
    ],
    directives: ["include", "server", "location", "limit_except"],
    basic: [
      ex(
        ["Typical lookup result (Markdown export)", "លទ្ធផលស្វែងរកធម្មតា (នាំចេញ Markdown)"],
        `### proxy_cache_path
- Context: http
- Arguments: 2 or more
- Default: -
- Since: 1.0, module: proxy
- Cache directory, zone and limits`,
        { lang: "markdown", verify: false },
      ),
    ],
    advanced: [
      ex(
        ["Find every directive usable inside location that needs a module", "ស្វែងរកគ្រប់ directive ដែលប្រើក្នុង location ដែលត្រូវការ module"],
        `query:  (empty)
context: l
module: headers_more
-> more_set_headers, more_clear_headers, more_set_input_headers, more_clear_input_headers`,
        {
          lang: "text",
          verify: false,
          description: [
            "Combine context and module filters with an empty query to list a whole module for one place.",
            "បញ្ចូលគ្នាតម្រង context និង module ជាមួយ query ទទេ ដើម្បីបញ្ជី module ទាំងមូលសម្រាប់កន្លែងមួយ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Fixing `directive is not allowed here`: search the name and read its contexts.",
        "ជួសជុល `directive is not allowed here`៖ ស្វែងរកឈ្មោះ ហើយអានបរិបទរបស់វា។",
      ],
      [
        "Planning an upgrade: filter by module and check `since` against your nginx version.",
        "ផែនការអាប់គ្រេដ៖ ត្រងតាម module ហើយពិនិត្យ `since` ធៀបកំណែ nginx របស់អ្នក។",
      ],
      ["Building team cheat sheets: export Markdown of the common directives.", "បង្កើត cheat sheet ក្រុម៖ នាំចេញ Markdown នៃ directive ទូទៅ។"],
    ],
    practices: [
      [
        "Use the version filter instead of guessing: `http2 on;` needs 1.25.1, `http3` needs 1.25.0.",
        "ប្រើតម្រងកំណែជំនួសការស្មាន៖ `http2 on;` ត្រូវការ 1.25.1, `http3` ត្រូវការ 1.25.0។",
      ],
      [
        "Check the `Default` column before adding a directive that only repeats it.",
        "ពិនិត្យជួរ `Default` មុនបន្ថែម directive ដែលគ្រាន់តែធ្វើម្ដងទៀត។",
      ],
      [
        "Read the official page for subtle behaviour such as inheritance of `add_header` and `proxy_set_header`.",
        "អានទំព័រផ្លូវការសម្រាប់ឥរិយាបថស្រាលៗដូចជាមរតកនៃ `add_header` និង `proxy_set_header`។",
      ],
    ],
    errors: [
      [
        ["The directive is not found", "រកមិនឃើញ directive"],
        ["It is from a third-party module, a very new release, or has a typo.", "វាមកពី module ខាងក្រៅ កំណែថ្មីខ្លាំង ឬមានកំហុសវាយ។"],
        [
          "Search by a word in its purpose, and check the module's own documentation.",
          "ស្វែងរកដោយពាក្យក្នុងគោលបំណងរបស់វា ហើយពិនិត្យឯកសាររបស់ module ខ្លួនឯង។",
        ],
      ],
      [
        ["The same name appears twice", "ឈ្មោះដូចគ្នាលេចពីរដង"],
        [
          "Some directives exist in both `http` and `stream` with different arguments (`proxy_pass`, `listen`, `resolver`).",
          "directive ខ្លះមានក្នុងទាំង `http` និង `stream` ជាមួយអាគុយម៉ង់ផ្សេងគ្នា (`proxy_pass`, `listen`, `resolver`)។",
        ],
        ["Pick the row whose context matches yours.", "ជ្រើសជួរដែលបរិបទត្រូវនឹងរបស់អ្នក។"],
      ],
    ],
    security: [
      ["Only reads a local database; nothing you type is sent anywhere.", "អានតែមូលដ្ឋានទិន្នន័យក្នុងម៉ាស៊ីន; អ្វីដែលអ្នកវាយមិនត្រូវបានផ្ញើទៅណាទេ។"],
    ],
    verify: [
      [["See what your own nginx supports", "មើលអ្វីដែល nginx របស់អ្នកគាំទ្រ"], "nginx -V"],
      [
        ["Test one directive in a throw-away container", "សាកល្បង directive មួយក្នុង container បណ្ដោះអាសន្ន"],
        "docker run --rm nginx:1.26 nginx -t -g 'daemon off; events {} http { server { listen 80; http2 on; } }'",
      ],
    ],
    links: [
      [["Alphabetical index of directives", "លិបិក្រមអក្ខរក្រមនៃ directive"], "https://nginx.org/en/docs/dirindex.html"],
      [["Alphabetical index of variables", "លិបិក្រមអក្ខរក្រមនៃអថេរ"], "https://nginx.org/en/docs/varindex.html"],
    ],
    related: ["nginx-config-validator", "nginx-config-analyzer", "nginx-config-generator"],
    limitations: [
      [
        "The database covers the directives of the nginx core, the standard HTTP and stream modules and a few popular third-party modules; it is not a copy of every module.",
        "មូលដ្ឋានទិន្នន័យគ្របដណ្ដប់ directive នៃ nginx core module HTTP និង stream ស្តង់ដារ និង module ខាងក្រៅពេញនិយមមួយចំនួន; វាមិនមែនជាច្បាប់ចម្លងនៃគ្រប់ module ទេ។",
      ],
    ],
  }),
];
