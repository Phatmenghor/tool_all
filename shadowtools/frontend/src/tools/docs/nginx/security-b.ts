/* Documentation of the Security group, part 2: access rules, blockers, auth, cookies, traversal, hotlinks, sizes, hiding, hardening, mTLS (12 tools). */
import type { ToolDoc } from "../types";
import { buildDoc, ex, type T } from "./shared/build";

type Opt = readonly [string, T] | readonly [string, T, string] | readonly [string, T, string, string[]];

const BACKEND_OPT: Opt = [
  "backend",
  [
    "Backend URL for the generated `location`; empty serves static files from `/var/www/html`.",
    "URL backend សម្រាប់ `location` ដែលបានបង្កើត; ទទេបម្រើឯកសារ static ពី `/var/www/html`។",
  ],
  "http://127.0.0.1:3000",
];
const DOMAIN_OPT = (def: string): Opt => ["domain", ["Server name written to `server_name`.", "ឈ្មោះម៉ាស៊ីនមេដែលសរសេរក្នុង `server_name`។"], def];
const MODE_OPTS: Opt[] = [
  [
    "mode",
    [
      "`public` fetches the target with a real request from our scanner service (public addresses only); `local` analyses text you paste.",
      "`public` ទាញយកគោលដៅដោយសំណើពិតពីសេវា scanner របស់យើង (អាសយដ្ឋានសាធារណៈតែប៉ុណ្ណោះ); `local` វិភាគអត្ថបទដែលអ្នកបិទភ្ជាប់។",
    ],
    "public",
    ["public", "local"],
  ],
  [
    "target",
    [
      "URL to fetch in `public` mode. Private, loopback and metadata addresses are refused.",
      "URL ដែលត្រូវទាញក្នុងរបៀប `public`។ អាសយដ្ឋានឯកជន loopback និង metadata ត្រូវបានបដិសេធ។",
    ],
    "https://example.com/",
  ],
];

export const SECURITY_B_DOCS: ToolDoc[] = [
  // ------------------------------------------------------------------------------------------------------------ 13
  buildDoc({
    slug: "nginx-ip-allow-deny-generator",
    overview: [
      "Generates `allow` / `deny` access rules for a whole server or one location, with a default policy (deny everything else, or allow everything else), a response code that can hide the area (403, 404 or 444), real client IP restoration behind a proxy (`set_real_ip_from`, `real_ip_header`) and optional `satisfy any` so that a trusted IP OR a password lets people in.",
      "បង្កើតច្បាប់ចូលប្រើ `allow` / `deny` សម្រាប់ server ទាំងមូល ឬ location មួយ ជាមួយគោលនយោបាយលំនាំដើម (បដិសេធអ្វីផ្សេង ឬអនុញ្ញាតអ្វីផ្សេង) កូដឆ្លើយតបដែលអាចលាក់តំបន់ (403, 404 ឬ 444) ការស្ដារ IP អតិថិជនពិតក្រោម proxy (`set_real_ip_from`, `real_ip_header`) និង `satisfy any` ជាជម្រើស ដើម្បីឲ្យ IP ដែលទុកចិត្ត ឬពាក្យសម្ងាត់អាចឲ្យចូល។",
    ],
    purpose: [
      "Restricting an admin panel, a status page or an internal API to office and VPN addresses is the simplest strong access control. The order of the rules matters and `allow`/`deny` is easy to get wrong.",
      "ការដាក់កម្រិត panel admin ទំព័រ status ឬ API ខាងក្នុងទៅអាសយដ្ឋានការិយាល័យ និង VPN គឺជាការគ្រប់គ្រងការចូលប្រើដ៏រឹងមាំសាមញ្ញបំផុត។ លំដាប់នៃច្បាប់សំខាន់ ហើយ `allow`/`deny` ងាយខុស។",
    ],
    whenToUse: [
      "For `/admin/`, `/server-status`, metrics endpoints, staging sites and internal APIs. For per-user access use the Basic Authentication or Mutual TLS generators; to block specific paths use the API Endpoint Blocker.",
      "សម្រាប់ `/admin/`, `/server-status`, endpoint metrics, គេហទំព័រ staging និង API ខាងក្នុង។ សម្រាប់ការចូលប្រើក្នុងមួយអ្នកប្រើ ប្រើ Basic Authentication ឬ Mutual TLS generator; ដើម្បីរារាំងផ្លូវជាក់លាក់ ប្រើ API Endpoint Blocker។",
    ],
    steps: [
      [
        "List the trusted addresses in `allow` (one IPv4/IPv6 address or CIDR per line) and, optionally, blocked ones in `deny`.",
        "បញ្ជីអាសយដ្ឋានដែលទុកចិត្តក្នុង `allow` (អាសយដ្ឋាន IPv4/IPv6 ឬ CIDR មួយក្នុងមួយបន្ទាត់) និងជាជម្រើស អាសយដ្ឋានដែលរារាំងក្នុង `deny`។",
      ],
      [
        "Choose the scope (`location` with a path, or the whole `server`) and the final policy (`deny all` or `allow all`).",
        "ជ្រើសវិសាល (`location` ជាមួយផ្លូវ ឬ `server` ទាំងមូល) និងគោលនយោបាយចុងក្រោយ (`deny all` ឬ `allow all`)។",
      ],
      [
        "Behind a load balancer or CDN, put its networks in `trustedProxy` so rules see the real client address.",
        "ក្រោម load balancer ឬ CDN ដាក់បណ្ដាញរបស់វាក្នុង `trustedProxy` ដើម្បីឲ្យច្បាប់ឃើញអាសយដ្ឋានអតិថិជនពិត។",
      ],
      ["Reload and test from an allowed and a blocked address.", "reload ហើយសាកល្បងពីអាសយដ្ឋានដែលអនុញ្ញាត និងដែលរារាំង។"],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      [
        "allow",
        [
          "IPs and networks written as `allow x;` (IPv4, IPv6, CIDR, `unix:`).",
          "IP និងបណ្ដាញដែលសរសេរជា `allow x;` (IPv4, IPv6, CIDR, `unix:`)។",
        ],
        "203.0.113.0/24 / 198.51.100.7 / 2001:db8::/32",
      ],
      [
        "deny",
        [
          "IPs and networks written as `deny x;` before the allow rules (first match wins).",
          "IP និងបណ្ដាញដែលសរសេរជា `deny x;` មុនច្បាប់ allow (ត្រូវដំបូងឈ្នះ)។",
        ],
        "192.0.2.0/24",
      ],
      [
        "policy",
        [
          "The last rule: `deny` ends with `deny all;` (allow-list), `allow` ends with `allow all;` (block-list).",
          "ច្បាប់ចុងក្រោយ៖ `deny` បញ្ចប់ដោយ `deny all;` (allow-list) `allow` បញ្ចប់ដោយ `allow all;` (block-list)។",
        ],
        "deny",
        ["deny", "allow"],
      ],
      [
        "scope",
        [
          "`location`: rules inside one location; `server`: rules for every request of the server.",
          "`location`៖ ច្បាប់ក្នុង location មួយ; `server`៖ ច្បាប់សម្រាប់សំណើទាំងអស់នៃ server។",
        ],
        "location",
        ["server", "location"],
      ],
      ["path", ["Location path when the scope is `location`.", "ផ្លូវ location ពេលវិសាលជា `location`។"], "/admin/"],
      [
        "denyCode",
        [
          "What blocked clients see: `403` Forbidden, `404` (hides that the area exists), `444` (nginx closes the connection without a response).",
          "អ្វីដែលអតិថិជនដែលត្រូវរារាំងឃើញ៖ `403` Forbidden, `404` (លាក់ថាតំបន់មាន) `444` (nginx បិទការតភ្ជាប់ដោយគ្មានការឆ្លើយតប)។",
        ],
        "403",
        ["403", "404", "444"],
      ],
      [
        "trustedProxy",
        [
          "Proxy networks for `set_real_ip_from`; enables `real_ip_header X-Forwarded-For` and `real_ip_recursive on`.",
          "បណ្ដាញ proxy សម្រាប់ `set_real_ip_from`; បើក `real_ip_header X-Forwarded-For` និង `real_ip_recursive on`។",
        ],
        "",
      ],
      [
        "satisfyAny",
        [
          "Adds `satisfy any;` with `auth_basic`: a client passes if its IP is allowed OR it knows the password.",
          "បន្ថែម `satisfy any;` ជាមួយ `auth_basic`៖ អតិថិជនឆ្លងកាត់ប្រសិនបើ IP របស់ខ្លួនត្រូវបានអនុញ្ញាត ឬដឹងពាក្យសម្ងាត់។",
        ],
        "false",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["allow", "deny", "satisfy", "set_real_ip_from", "real_ip_header", "real_ip_recursive", "error_page", "return"],
    basic: [
      ex(
        ["Admin area for the office network only", "តំបន់ admin សម្រាប់បណ្ដាញការិយាល័យតែប៉ុណ្ណោះ"],
        `server {
    listen 80;
    server_name example.com;
    location /admin/ {
        deny 192.0.2.0/24;
        allow 203.0.113.0/24;
        allow 2001:db8::/32;
        deny all;
        proxy_pass http://127.0.0.1:3000;
    }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          output:
            "curl -sI https://example.com/admin/  (from an allowed IP) -> HTTP/2 200\ncurl -sI https://example.com/admin/  (from another IP)  -> HTTP/2 403",
        },
      ),
    ],
    advanced: [
      ex(
        ["Behind a CDN, hide the area with 404, allow office OR password", "ក្រោម CDN លាក់តំបន់ដោយ 404 អនុញ្ញាតការិយាល័យ ឬពាក្យសម្ងាត់"],
        `server {
    listen 80;
    server_name example.com;
    set_real_ip_from 10.0.0.0/8;
    real_ip_header X-Forwarded-For;
    real_ip_recursive on;
    location @hidden { return 404; }
    location /admin/ {
        allow 203.0.113.0/24;
        deny all;
        satisfy any;
        auth_basic "Restricted";
        auth_basic_user_file /etc/nginx/.htpasswd;
        error_page 403 =404 @hidden;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          description: [
            "`set_real_ip_from` must list only addresses you control: any client could otherwise forge `X-Forwarded-For` and bypass the allow-list. Requires `--with-http_realip_module` (present in official packages).",
            "`set_real_ip_from` ត្រូវតែបញ្ជីតែអាសយដ្ឋានដែលអ្នកគ្រប់គ្រង៖ បើមិនដូច្នេះអតិថិជនណាក៏អាចក្លែង `X-Forwarded-For` ហើយរំលង allow-list។ ត្រូវការ `--with-http_realip_module` (មានក្នុងកញ្ចប់ផ្លូវការ)។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Admin panels, phpMyAdmin, Grafana and Prometheus restricted to VPN addresses.",
        "panel admin, phpMyAdmin, Grafana និង Prometheus ដាក់កម្រិតទៅអាសយដ្ឋាន VPN។",
      ],
      ["Staging sites reachable only from the company network.", "គេហទំព័រ staging ដែលអាចចូលបានតែពីបណ្ដាញក្រុមហ៊ុន។"],
      ["Blocking a known abusive network with `policy: allow`.", "រារាំងបណ្ដាញរំលោភដែលស្គាល់ដោយ `policy: allow`។"],
    ],
    practices: [
      [
        "Rules are checked top to bottom and the first match wins: put `deny` exceptions before broader `allow` rules, and end with `deny all;`.",
        "ច្បាប់ត្រូវបានពិនិត្យពីលើចុះក្រោម ហើយការត្រូវដំបូងឈ្នះ៖ ដាក់ការលើកលែង `deny` មុនច្បាប់ `allow` ទូលំទូលាយ ហើយបញ្ចប់ដោយ `deny all;`។",
      ],
      ["Prefer a VPN network range over individual home IPs that change.", "ចូលចិត្តជួរបណ្ដាញ VPN ជាង IP ផ្ទះដែលផ្លាស់ប្ដូរ។"],
      [
        "Combine with `auth_basic` or mTLS for admin areas: an IP list alone is a single control.",
        "ផ្សំជាមួយ `auth_basic` ឬ mTLS សម្រាប់តំបន់ admin៖ បញ្ជី IP តែម្នាក់ឯងជាការគ្រប់គ្រងតែមួយ។",
      ],
    ],
    errors: [
      [
        ["Everyone gets 403, including me", "មនុស្សគ្រប់គ្នាទទួល 403 រួមទាំងខ្ញុំ"],
        ["Behind a proxy/CDN nginx sees the proxy's address, not yours.", "ក្រោម proxy/CDN nginx ឃើញអាសយដ្ឋានរបស់ proxy មិនមែនរបស់អ្នកទេ។"],
        [
          "Add the proxy networks to `set_real_ip_from` and set `real_ip_header`; check `$remote_addr` in the access log.",
          "បន្ថែមបណ្ដាញ proxy ទៅ `set_real_ip_from` ហើយកំណត់ `real_ip_header`; ពិនិត្យ `$remote_addr` ក្នុង access log។",
        ],
      ],
      [
        ["Blocked IPs can still reach the area", "IP ដែលរារាំងនៅតែអាចចូលតំបន់"],
        [
          "`allow`/`deny` is in a different location than the one that serves the request (for example a regex location matched first).",
          "`allow`/`deny` នៅក្នុង location ផ្សេងពីអ្វីដែលបម្រើសំណើ (ឧទាហរណ៍ regex location ត្រូវមុន)។",
        ],
        [
          "Check which location matches with `nginx -T` and curl; put rules in that location or at server level.",
          "ពិនិត្យ location ណាត្រូវដោយ `nginx -T` និង curl; ដាក់ច្បាប់ក្នុង location នោះ ឬកម្រិត server។",
        ],
      ],
      [
        ["unknown directive 'set_real_ip_from'", "unknown directive 'set_real_ip_from'"],
        ["nginx was built without `ngx_http_realip_module`.", "nginx ត្រូវបាន build ដោយគ្មាន `ngx_http_realip_module`។"],
        [
          "Use an official package or rebuild with `--with-http_realip_module`; check `nginx -V`.",
          "ប្រើកញ្ចប់ផ្លូវការ ឬ build ឡើងវិញជាមួយ `--with-http_realip_module`; ពិនិត្យ `nginx -V`។",
        ],
      ],
    ],
    security: [
      [
        "Trust only your own proxies in `set_real_ip_from`; trusting `0.0.0.0/0` lets anyone spoof an allowed address with a header.",
        "ទុកចិត្តតែ proxy របស់អ្នកក្នុង `set_real_ip_from`; ការទុកចិត្ត `0.0.0.0/0` អនុញ្ញាតឲ្យអ្នកណាក៏ក្លែងអាសយដ្ឋានដែលអនុញ្ញាតដោយ header។",
      ],
      [
        "Code 444 gives scanners no information at all; 404 hides the existence of the area; 403 confirms it.",
        "កូដ 444 មិនផ្ដល់ព័ត៌មានដល់ scanner សោះ; 404 លាក់ការមានរបស់តំបន់; 403 បញ្ជាក់វា។",
      ],
      [
        "IP rules do not stop an attacker who is already inside an allowed network.",
        "ច្បាប់ IP មិនបញ្ឈប់អ្នកវាយប្រហារដែលនៅក្នុងបណ្ដាញដែលអនុញ្ញាតរួចហើយទេ។",
      ],
    ],
    checkConfig: true,
    verify: [
      [["Test from a blocked address", "សាកល្បងពីអាសយដ្ឋានដែលរារាំង"], "curl -s -o /dev/null -w '%{http_code}\\n' https://example.com/admin/"],
      [["See which address nginx used", "មើលអាសយដ្ឋានដែល nginx ប្រើ"], "sudo tail -n 5 /var/log/nginx/access.log"],
    ],
    related: [
      "nginx-basic-authentication-generator",
      "nginx-mutual-tls-config-generator",
      "nginx-api-endpoint-blocker",
      "nginx-rate-limit-generator",
      "nginx-security-hardening-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 14
  buildDoc({
    slug: "nginx-api-endpoint-blocker",
    overview: [
      "Blocks sensitive or unwanted URL paths: your own list (prefix, `=` exact or `~` regex per line) and presets for actuator/health-management endpoints, Swagger/OpenAPI docs, admin panels, debug endpoints and config/dotfile paths. Blocked paths return 403, 404, 410, 401 or 444, with an optional allow-list of IPs that may still reach them.",
      "រារាំងផ្លូវ URL រសើប ឬមិនចង់បាន៖ បញ្ជីផ្ទាល់ខ្លួនរបស់អ្នក (prefix, `=` ពិតប្រាកដ ឬ `~` regex មួយក្នុងមួយបន្ទាត់) និង preset សម្រាប់ endpoint actuator/health-management ឯកសារ Swagger/OpenAPI panel admin endpoint debug និងផ្លូវ config/dotfile។ ផ្លូវដែលរារាំងត្រឡប់ 403, 404, 410, 401 ឬ 444 ជាមួយ allow-list IP ជាជម្រើសដែលនៅតែអាចចូលដល់។",
    ],
    purpose: [
      "Frameworks expose management endpoints (`/actuator/env`, `/swagger-ui`, `/debug`, `/.git`) that leak configuration. Blocking them in nginx works for every backend language and is a fast fix when you cannot change the application.",
      "framework បង្ហាញ endpoint គ្រប់គ្រង (`/actuator/env`, `/swagger-ui`, `/debug`, `/.git`) ដែលលេចការកំណត់។ ការរារាំងវាក្នុង nginx ដំណើរការសម្រាប់ភាសា backend ទាំងអស់ ហើយជាការជួសជុលរហ័សពេលអ្នកមិនអាចផ្លាស់ប្ដូរកម្មវិធី។",
    ],
    whenToUse: [
      "On public APIs and web apps before launch, after a scan reports exposed endpoints, or to publish only a subset of a legacy API. For client-address rules use the IP Allow/Deny Generator.",
      "លើ API សាធារណៈ និងកម្មវិធីវេបមុនដាក់ឲ្យប្រើ បន្ទាប់ពីការស្កេនរាយការណ៍ endpoint ដែលបង្ហាញ ឬដើម្បីផ្សព្វផ្សាយតែសំណុំរងនៃ API ចាស់។ សម្រាប់ច្បាប់អាសយដ្ឋានអតិថិជន ប្រើ IP Allow/Deny Generator។",
    ],
    steps: [
      [
        "Tick the presets that match your stack (actuator, swagger, admin, debug, config).",
        "ធីក preset ដែលត្រូវនឹង stack របស់អ្នក (actuator, swagger, admin, debug, config)។",
      ],
      [
        "Add your own paths, one per line: a prefix `/internal/`, an exact `= /health`, or a regex `~ ^/api/.*/export$`.",
        "បន្ថែមផ្លូវផ្ទាល់ខ្លួន មួយក្នុងមួយបន្ទាត់៖ prefix `/internal/` ពិតប្រាកដ `= /health` ឬ regex `~ ^/api/.*/export$`។",
      ],
      [
        "Choose the response; `404` hides that the path exists, `410` says it is gone for good.",
        "ជ្រើសការឆ្លើយតប; `404` លាក់ថាផ្លូវមាន `410` និយាយថាវាបាត់រហូត។",
      ],
      [
        "Optionally allow trusted IPs, reload, then test every blocked path and one normal path.",
        "ជាជម្រើស អនុញ្ញាត IP ដែលទុកចិត្ត reload ហើយសាកល្បងផ្លូវដែលរារាំងទាំងអស់ និងផ្លូវធម្មតាមួយ។",
      ],
    ],
    options: [
      DOMAIN_OPT("api.example.com"),
      [
        "paths",
        [
          "Paths to block, one per line. A line starts with `/` (prefix), `=` (exact match) or `~` (case-sensitive regex). Invalid regexes are rejected.",
          "ផ្លូវដែលត្រូវរារាំង មួយក្នុងមួយបន្ទាត់។ បន្ទាត់ចាប់ផ្ដើមដោយ `/` (prefix) `=` (ត្រូវពិតប្រាកដ) ឬ `~` (regex ប្រកាន់អក្សរតូចធំ)។ regex មិនត្រឹមត្រូវត្រូវបានបដិសេធ។",
        ],
        "/internal/ / /api/v1/debug / ~ ^/api/.*/export$",
      ],
      [
        "actuator",
        ["Preset: Spring Boot Actuator and similar management paths.", "preset៖ Spring Boot Actuator និងផ្លូវគ្រប់គ្រងស្រដៀងគ្នា។"],
        "true",
      ],
      ["swagger", ["Preset: Swagger UI, OpenAPI JSON and API docs.", "preset៖ Swagger UI, OpenAPI JSON និងឯកសារ API។"], "false"],
      ["admin", ["Preset: common admin panel paths.", "preset៖ ផ្លូវ panel admin ទូទៅ។"], "false"],
      ["debug", ["Preset: debug, trace, profiler and test paths.", "preset៖ ផ្លូវ debug, trace, profiler និងសាកល្បង។"], "true"],
      [
        "config",
        [
          "Preset: configuration and VCS files such as `.git`, `.env`, `.htaccess`.",
          "preset៖ ឯកសារ config និង VCS ដូចជា `.git`, `.env`, `.htaccess`។",
        ],
        "true",
      ],
      [
        "response",
        [
          "Status for blocked paths: `403`, `404`, `410`, `401` or `444` (close connection).",
          "status សម្រាប់ផ្លូវដែលរារាំង៖ `403`, `404`, `410`, `401` ឬ `444` (បិទការតភ្ជាប់)។",
        ],
        "403",
        ["403", "404", "410", "401", "444"],
      ],
      [
        "allowIps",
        [
          "IPs that may still use the blocked paths (written as `allow` before `deny all`).",
          "IP ដែលនៅតែអាចប្រើផ្លូវដែលរារាំង (សរសេរជា `allow` មុន `deny all`)។",
        ],
        "10.0.0.0/8",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["location", "allow", "deny", "return", "error_page"],
    basic: [
      ex(
        ["Block internal paths", "រារាំងផ្លូវខាងក្នុង"],
        `server {
    listen 80;
    server_name api.example.com;
    location /internal/ { return 403; }
    location /actuator/ { return 403; }
    location ~ ^/api/.*/export$ { return 403; }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        { output: "curl -s -o /dev/null -w '%{http_code}' https://api.example.com/actuator/env  ->  403" },
      ),
    ],
    advanced: [
      ex(
        ["Hide with 404, but let the VPN through", "លាក់ដោយ 404 ប៉ុន្តែឲ្យ VPN ឆ្លងកាត់"],
        `server {
    listen 80;
    server_name api.example.com;
    location @blocked { return 404; }
    location ^~ /actuator/ {
        allow 10.0.0.0/8;
        deny all;
        error_page 403 =404 @blocked;
        proxy_pass http://127.0.0.1:3000;
    }
    location = /swagger-ui.html { return 404; }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "`^~` makes the prefix beat regex locations, so a later regex cannot accidentally serve the blocked path. Exact (`=`) locations win over everything.",
            "`^~` ធ្វើឲ្យ prefix យកឈ្នះ regex location ដូច្នេះ regex ក្រោយមិនអាចបម្រើផ្លូវដែលរារាំងដោយចៃដន្យទេ។ location ពិតប្រាកដ (`=`) យកឈ្នះអ្វីៗទាំងអស់។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Spring Boot / Node / Django apps going public with their management endpoints still enabled.",
        "កម្មវិធី Spring Boot / Node / Django ដែលដាក់ឲ្យប្រើសាធារណៈ ខណៈ endpoint គ្រប់គ្រងនៅបើក។",
      ],
      ["Blocking `/.git`, `/.env` after a scanner found them.", "រារាំង `/.git`, `/.env` បន្ទាប់ពី scanner រកឃើញ។"],
      ["Returning 410 for removed API versions.", "ត្រឡប់ 410 សម្រាប់កំណែ API ដែលបានដក។"],
    ],
    practices: [
      [
        "Block at the edge AND disable the endpoints in the application (defence in depth).",
        "រារាំងនៅ edge ហើយបិទ endpoint ក្នុងកម្មវិធី (ការការពារជាស្រទាប់)។",
      ],
      [
        "Use anchored regexes (`^...$`) and test case variants: URL matching is case-sensitive in nginx but the backend may be insensitive.",
        "ប្រើ regex ភ្ជាប់ (`^...$`) ហើយសាកល្បងអក្សរធំតូច៖ ការផ្គូផ្គង URL ប្រកាន់អក្សរក្នុង nginx ប៉ុន្តែ backend អាចមិនប្រកាន់។",
      ],
      [
        "Check percent-encoded and double-slash variants (`//actuator`, `/%61ctuator`); nginx normalizes the URI before matching `location`.",
        "ពិនិត្យទម្រង់ percent-encoded និង double-slash (`//actuator`, `/%61ctuator`); nginx ធ្វើ URI ឲ្យធម្មតាមុនផ្គូផ្គង `location`។",
      ],
    ],
    errors: [
      [
        ["Blocked path still works", "ផ្លូវដែលរារាំងនៅតែដំណើរការ"],
        ["A regex location defined earlier matches the URL first.", "regex location ដែលកំណត់មុនត្រូវ URL ជាមុន។"],
        [
          "Use `^~` for prefix blocks, or move the block above the regex location.",
          "ប្រើ `^~` សម្រាប់ប្លុក prefix ឬផ្លាស់ប្ដូរប្លុកខាងលើ regex location។",
        ],
      ],
      [
        ["nginx: [emerg] unknown directive / invalid regex", "nginx: [emerg] unknown directive / invalid regex"],
        ["A path with spaces, braces or a bad regular expression.", "ផ្លូវមានដកឃ្លា ដង្កៀប ឬកន្សោមធម្មតាមិនត្រឹមត្រូវ។"],
        ["Quote regexes that contain `{}` or `;` and run `nginx -t`.", "ដាក់សញ្ញាសម្រង់ regex ដែលមាន `{}` ឬ `;` ហើយរត់ `nginx -t`។"],
      ],
      [
        ["Health check broke after blocking `/actuator`", "health check ខូចបន្ទាប់ពីរារាំង `/actuator`"],
        ["The load balancer probes a blocked path.", "load balancer ប៉ូតផ្លូវដែលរារាំង។"],
        [
          "Allow the probe with an exact `location = /actuator/health { ... }` or add its IP to `allowIps`.",
          "អនុញ្ញាត probe ដោយ `location = /actuator/health { ... }` ពិតប្រាកដ ឬបន្ថែម IP របស់វាទៅ `allowIps`។",
        ],
      ],
    ],
    security: [
      [
        "Blocking paths is not authorization: the backend must still check permissions, because the same data may be reachable through another route.",
        "ការរារាំងផ្លូវមិនមែនជាការផ្ដល់សិទ្ធិទេ៖ backend ត្រូវតែពិនិត្យការអនុញ្ញាត ព្រោះទិន្នន័យដូចគ្នាអាចចូលដល់តាមផ្លូវផ្សេង។",
      ],
      [
        "Use 404 rather than 403 where knowing that an endpoint exists helps attackers.",
        "ប្រើ 404 ជំនួស 403 ពេលការដឹងថា endpoint មាន ជួយអ្នកវាយប្រហារ។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Test each blocked path", "សាកល្បងផ្លូវដែលរារាំងនីមួយៗ"],
        "for p in /actuator/env /internal/x /api/v1/debug /.git/config; do printf '%s ' $p; curl -s -o /dev/null -w '%{http_code}\\n' https://api.example.com$p; done",
      ],
      [["See which location matched (debug build or log)", "មើល location ណាត្រូវ"], "sudo nginx -T | grep -n 'location'"],
    ],
    related: [
      "nginx-ip-allow-deny-generator",
      "nginx-path-traversal-protection-generator",
      "nginx-http-method-blocker",
      "nginx-api-gateway-generator",
      "nginx-security-hardening-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 15
  buildDoc({
    slug: "nginx-http-method-blocker",
    overview: [
      "Restricts which HTTP methods a server accepts. Two styles: a `map $request_method` flag with `if` (global, supports a custom `Allow` header on 405), or `limit_except` per location. Also blocks TRACE/TRACK/CONNECT and applies different method lists per path.",
      "កំណត់ HTTP method ដែល server ទទួល។ ពីរ style៖ ទង់ `map $request_method` ជាមួយ `if` (សកល គាំទ្រ header `Allow` ផ្ទាល់ខ្លួនលើ 405) ឬ `limit_except` ក្នុងមួយ location។ ក៏រារាំង TRACE/TRACK/CONNECT និងអនុវត្តបញ្ជី method ខុសគ្នាក្នុងមួយផ្លូវ។",
    ],
    purpose: [
      "Most sites need only GET, HEAD and POST. Unneeded methods (TRACE, PUT, DELETE, CONNECT) enlarge the attack surface: TRACE can reflect credentials (cross-site tracing), and PUT/DELETE on a misconfigured backend can modify files.",
      "គេហទំព័រភាគច្រើនត្រូវការតែ GET, HEAD និង POST។ method ដែលមិនត្រូវការ (TRACE, PUT, DELETE, CONNECT) បង្កើនផ្ទៃវាយប្រហារ៖ TRACE អាចឆ្លុះ credential (cross-site tracing) ហើយ PUT/DELETE លើ backend ដែលកំណត់ខុសអាចកែឯកសារ។",
    ],
    whenToUse: [
      "For every public site; stricter for static sites (GET/HEAD only) and APIs (explicit method list per path). For request body size use the Request Size Limit Generator.",
      "សម្រាប់គេហទំព័រសាធារណៈទាំងអស់; តឹងជាងសម្រាប់គេហទំព័រ static (GET/HEAD តែប៉ុណ្ណោះ) និង API (បញ្ជី method ច្បាស់លាស់ក្នុងមួយផ្លូវ)។ សម្រាប់ទំហំ body សំណើ ប្រើ Request Size Limit Generator។",
    ],
    steps: [
      ["List the allowed methods separated by spaces (default `GET HEAD POST`).", "បញ្ជី method ដែលអនុញ្ញាតដោយដកឃ្លា (លំនាំដើម `GET HEAD POST`)។"],
      [
        "Choose `map` (one global check, custom `Allow` header on 405) or `limit_except` (per location, native nginx).",
        "ជ្រើស `map` (ការពិនិត្យសកលមួយ header `Allow` ផ្ទាល់ខ្លួនលើ 405) ឬ `limit_except` (ក្នុងមួយ location nginx ដើម)។",
      ],
      [
        "Add per-path rules such as `/api/ GET POST PUT DELETE PATCH OPTIONS`.",
        "បន្ថែមច្បាប់ក្នុងមួយផ្លូវដូចជា `/api/ GET POST PUT DELETE PATCH OPTIONS`។",
      ],
      ["Reload and test with `curl -X`.", "reload ហើយសាកល្បងដោយ `curl -X`។"],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      [
        "allowed",
        [
          "Methods accepted everywhere (`GET HEAD POST`). Names must be valid HTTP methods.",
          "method ដែលទទួលគ្រប់ទីកន្លែង (`GET HEAD POST`)។ ឈ្មោះត្រូវតែជា HTTP method ត្រឹមត្រូវ។",
        ],
        "GET HEAD POST",
      ],
      [
        "style",
        [
          "`map`: `map $request_method $method_blocked` plus `if`. `limit_except`: a `limit_except` block with `deny all`.",
          "`map`៖ `map $request_method $method_blocked` បូក `if`។ `limit_except`៖ ប្លុក `limit_except` ជាមួយ `deny all`។",
        ],
        "map",
        ["map", "limit_except"],
      ],
      [
        "response",
        [
          "Status for blocked methods: `405` Method Not Allowed (with `Allow` header in map style), `403`, `444` or `501`.",
          "status សម្រាប់ method ដែលរារាំង៖ `405` Method Not Allowed (ជាមួយ header `Allow` ក្នុង style map) `403`, `444` ឬ `501`។",
        ],
        "405",
        ["405", "403", "444", "501"],
      ],
      [
        "blockTrace",
        [
          "Always blocks `TRACE`, `TRACK` and `CONNECT`, even if listed as allowed.",
          "រារាំង `TRACE`, `TRACK` និង `CONNECT` ជានិច្ច ទោះបីរាយថាអនុញ្ញាត។",
        ],
        "true",
      ],
      [
        "perPath",
        [
          "Per-location method lists: `path METHOD METHOD ...` per line.",
          "បញ្ជី method ក្នុងមួយ location៖ `path METHOD METHOD ...` មួយក្នុងមួយបន្ទាត់។",
        ],
        "/api/ GET POST PUT DELETE PATCH OPTIONS",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["map", "if", "limit_except", "return", "error_page", "add_header", "deny"],
    basic: [
      ex(
        ["Global allow-list with a 405 and an Allow header", "allow-list សកលជាមួយ 405 និង header Allow"],
        `map $request_method $method_blocked {
    default 1;
    GET 0;
    HEAD 0;
    POST 0;
}
server {
    listen 80;
    server_name example.com;
    if ($method_blocked) { return 405; }
    error_page 405 @method_not_allowed;
    location @method_not_allowed {
        add_header Allow "GET, HEAD, POST" always;
        return 405;
    }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        { output: "curl -sI -X DELETE https://example.com/ -> HTTP/2 405" },
      ),
    ],
    advanced: [
      ex(
        ["Per-path methods with limit_except", "method ក្នុងមួយផ្លូវជាមួយ limit_except"],
        `server {
    listen 80;
    server_name example.com;
    location /api/ {
        limit_except GET POST PUT DELETE PATCH OPTIONS { deny all; }
        proxy_pass http://127.0.0.1:3000;
    }
    location / {
        limit_except GET HEAD { deny all; }
        root /var/www/html;
    }
}`,
        {
          description: [
            "`limit_except GET` also allows `HEAD`. Inside `limit_except` only `allow`, `deny`, `auth_basic` and similar access directives are valid; the matching methods keep normal behaviour and all others are denied.",
            "`limit_except GET` អនុញ្ញាត `HEAD` ផងដែរ។ ក្នុង `limit_except` មានតែ directive ចូលប្រើដូច `allow`, `deny`, `auth_basic` ប៉ុណ្ណោះដែលត្រឹមត្រូវ; method ដែលត្រូវរក្សាឥរិយាបថធម្មតា ហើយអ្វីផ្សេងត្រូវបដិសេធ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Static site: only GET and HEAD.", "គេហទំព័រ static៖ តែ GET និង HEAD។"],
      ["REST API: full verbs on `/api/`, only GET/POST elsewhere.", "REST API៖ verb ពេញលេញលើ `/api/` តែ GET/POST ផ្សេងទៀត។"],
      ["Closing a pen-test finding 'TRACE enabled'.", "បិទលទ្ធផល pen-test 'TRACE enabled'។"],
    ],
    practices: [
      [
        "Always allow `OPTIONS` on APIs used by browsers (CORS preflight).",
        "អនុញ្ញាត `OPTIONS` ជានិច្ចលើ API ដែល browser ប្រើ (CORS preflight)។",
      ],
      ["Keep `HEAD` when `GET` is allowed: monitors and caches use it.", "រក្សា `HEAD` ពេល `GET` ត្រូវបានអនុញ្ញាត៖ monitor និង cache ប្រើវា។"],
      [
        "Prefer `return 405` (or 444 for known scanners) over passing odd methods to the backend.",
        "ចូលចិត្ត `return 405` (ឬ 444 សម្រាប់ scanner ដែលស្គាល់) ជាងបញ្ជូន method ចម្លែកទៅ backend។",
      ],
    ],
    errors: [
      [
        ["CORS preflight fails after blocking methods", "CORS preflight បរាជ័យបន្ទាប់ពីរារាំង method"],
        ["`OPTIONS` is not in the allow-list.", "`OPTIONS` មិនមានក្នុង allow-list។"],
        ["Add `OPTIONS` to `allowed` or the per-path list.", "បន្ថែម `OPTIONS` ទៅ `allowed` ឬបញ្ជីក្នុងមួយផ្លូវ។"],
      ],
      [
        ['nginx: [emerg] "if" directive is not allowed here', 'nginx: [emerg] "if" directive is not allowed here'],
        [
          "`if` was pasted into a block where it is not valid (for example inside `upstream`).",
          "`if` ត្រូវបានបិទភ្ជាប់ក្នុងប្លុកដែលមិនត្រឹមត្រូវ (ឧទាហរណ៍ក្នុង `upstream`)។",
        ],
        ["Put it in `server` or `location`.", "ដាក់វាក្នុង `server` ឬ `location`។"],
      ],
      [
        ["WebDAV or Git-over-HTTP stops working", "WebDAV ឬ Git-over-HTTP ឈប់ដំណើរការ"],
        ["They need PUT, PROPFIND, MKCOL, etc.", "ពួកគេត្រូវការ PUT, PROPFIND, MKCOL ។ល។"],
        ["Add those methods to the per-path list for that location only.", "បន្ថែម method ទាំងនោះទៅបញ្ជីក្នុងមួយផ្លូវសម្រាប់ location នោះតែប៉ុណ្ណោះ។"],
      ],
    ],
    security: [
      [
        "`TRACE` can reflect headers (including cookies) in a response; modern nginx does not implement TRACE itself, but a backend may.",
        "`TRACE` អាចឆ្លុះ header (រួមទាំង cookie) ក្នុងការឆ្លើយតប; nginx ទំនើបមិនអនុវត្ត TRACE ដោយខ្លួនឯងទេ ប៉ុន្តែ backend អាច។",
      ],
      ["Method filtering is not a substitute for CSRF protection or authorization.", "ការត្រង method មិនជំនួសការការពារ CSRF ឬការផ្ដល់សិទ្ធិទេ។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Try forbidden methods", "សាកល្បង method ដែលហាម"],
        "for m in GET POST PUT DELETE TRACE OPTIONS; do printf '%s ' $m; curl -s -o /dev/null -w '%{http_code}\\n' -X $m https://example.com/; done",
      ],
    ],
    related: [
      "nginx-api-endpoint-blocker",
      "nginx-cors-config-generator",
      "nginx-security-hardening-generator",
      "nginx-user-agent-blocker",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 16
  buildDoc({
    slug: "nginx-user-agent-blocker",
    overview: [
      "Blocks requests by `User-Agent` with a `map` on `$http_user_agent`: ready-made lists of vulnerability scanners, content scrapers and SEO crawlers, your own patterns, empty user agents, an exception list (for example real search engines), a chosen response (403, 444 or 429) and a separate log of blocked requests.",
      "រារាំងសំណើតាម `User-Agent` ដោយ `map` លើ `$http_user_agent`៖ បញ្ជីដែលរៀបចំស្រាប់នៃ scanner ភាពងាយរងគ្រោះ scraper មាតិកា និង crawler SEO ទម្រង់ផ្ទាល់ខ្លួនរបស់អ្នក user agent ទទេ បញ្ជីលើកលែង (ឧទាហរណ៍ search engine ពិត) ការឆ្លើយតបដែលបានជ្រើស (403, 444 ឬ 429) និង log ដាច់ដោយឡែកនៃសំណើដែលរារាំង។",
    ],
    purpose: [
      "A large share of traffic is automated. Blocking the noisy, obviously hostile user agents saves resources and clears logs. It is a convenience filter: attackers can change the header, so it never replaces rate limiting or authentication.",
      "ចរាចរណ៍ភាគច្រើនគឺស្វ័យប្រវត្តិ។ ការរារាំង user agent ដែលរំខាន និងមានសត្រូវច្បាស់ សន្សំធនធាន និងសម្អាត log។ វាជាតម្រងងាយស្រួល៖ អ្នកវាយប្រហារអាចប្ដូរ header ដូច្នេះវាមិនជំនួស rate limiting ឬការផ្ទៀងផ្ទាត់ទេ។",
    ],
    whenToUse: [
      "When logs show scanners (`sqlmap`, `nikto`, `masscan`), aggressive scrapers, or SEO bots you do not want. Use the Rate Limit Generator for abusive clients that disguise themselves.",
      "ពេល log បង្ហាញ scanner (`sqlmap`, `nikto`, `masscan`) scraper ឈ្លានពាន ឬ bot SEO ដែលអ្នកមិនចង់បាន។ ប្រើ Rate Limit Generator សម្រាប់អតិថិជនរំលោភដែលក្លែងខ្លួន។",
    ],
    steps: [
      [
        "Enable the lists you need: `scanners` (default), `scrapers`, `seo`; add custom words in `custom`.",
        "បើកបញ្ជីដែលអ្នកត្រូវការ៖ `scanners` (លំនាំដើម) `scrapers` `seo`; បន្ថែមពាក្យផ្ទាល់ខ្លួនក្នុង `custom`។",
      ],
      [
        "Put good bots in `allow` (`googlebot`, `bingbot`) so they are never blocked by accident.",
        "ដាក់ bot ល្អក្នុង `allow` (`googlebot`, `bingbot`) ដើម្បីកុំឲ្យរារាំងដោយចៃដន្យ។",
      ],
      [
        "Decide on empty user agents and the response; keep `logBlocked` on to review matches.",
        "សម្រេចអំពី user agent ទទេ និងការឆ្លើយតប; រក្សា `logBlocked` បើកដើម្បីពិនិត្យការត្រូវគ្នា។",
      ],
      [
        "Reload, test with `curl -A`, and read `blocked-bots.log` for false positives.",
        "reload សាកល្បងដោយ `curl -A` ហើយអាន `blocked-bots.log` សម្រាប់ positive មិនពិត។",
      ],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      ["scanners", ["Preset list of security scanners and exploit tools.", "បញ្ជី preset នៃ scanner សុវត្ថិភាព និងឧបករណ៍ exploit។"], "true"],
      [
        "scrapers",
        ["Preset list of generic scraping libraries and download tools.", "បញ្ជី preset នៃ library scraping ទូទៅ និងឧបករណ៍ទាញយក។"],
        "false",
      ],
      ["seo", ["Preset list of commercial SEO crawlers.", "បញ្ជី preset នៃ crawler SEO ពាណិជ្ជកម្ម។"], "false"],
      [
        "custom",
        [
          "Your own words, one per line; matched case-insensitively as part of the User-Agent. Invalid regex characters are rejected.",
          "ពាក្យផ្ទាល់ខ្លួនរបស់អ្នក មួយក្នុងមួយបន្ទាត់; ផ្គូផ្គងមិនប្រកាន់អក្សរតូចធំជាផ្នែកនៃ User-Agent។ តួអក្សរ regex មិនត្រឹមត្រូវត្រូវបានបដិសេធ។",
        ],
        "badbot / evilscraper",
      ],
      ["blockEmpty", ['Blocks requests with no User-Agent (`""`).', 'រារាំងសំណើដែលគ្មាន User-Agent (`""`)។'], "true"],
      [
        "allow",
        [
          "Words that cancel a block (`~*(googlebot|bingbot)` maps to 0). Beware: a fake `Googlebot` also matches; verify real crawlers by reverse DNS.",
          "ពាក្យដែលលុបការរារាំង (`~*(googlebot|bingbot)` map ទៅ 0)។ ប្រយ័ត្ន៖ `Googlebot` ក្លែងក៏ត្រូវដែរ; ផ្ទៀងផ្ទាត់ crawler ពិតដោយ reverse DNS។",
        ],
        "googlebot / bingbot",
      ],
      [
        "response",
        ["`403`, `444` (close without answer) or `429` Too Many Requests.", "`403`, `444` (បិទដោយគ្មានចម្លើយ) ឬ `429` Too Many Requests។"],
        "403",
        ["403", "444", "429"],
      ],
      [
        "logBlocked",
        [
          "Adds `log_format blocked` and `access_log /var/log/nginx/blocked-bots.log blocked if=$bad_ua;`.",
          "បន្ថែម `log_format blocked` និង `access_log /var/log/nginx/blocked-bots.log blocked if=$bad_ua;`។",
        ],
        "true",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["map", "if", "return", "log_format", "access_log"],
    basic: [
      ex(
        ["Block scanners and empty user agents, keep search engines", "រារាំង scanner និង user agent ទទេ រក្សា search engine"],
        `map $http_user_agent $bad_ua {
    default 0;
    "" 1;
    "~*(sqlmap|nikto|masscan|nmap|acunetix|nessus)" 1;
    "~*(googlebot|bingbot)" 0;
}
log_format blocked '$time_iso8601 $remote_addr "$http_user_agent" $request';

server {
    listen 80;
    server_name example.com;
    access_log /var/log/nginx/blocked-bots.log blocked if=$bad_ua;
    if ($bad_ua) { return 403; }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        { output: "curl -s -o /dev/null -w '%{http_code}' -A 'sqlmap/1.7' https://example.com/  ->  403" },
      ),
    ],
    advanced: [
      ex(
        ["Close the connection (444) and keep a separate log", "បិទការតភ្ជាប់ (444) និងរក្សា log ដាច់ដោយឡែក"],
        `map $http_user_agent $bad_ua {
    default 0;
    "~*(badbot|evilscraper|python-requests|scrapy)" 1;
    "~*(googlebot)" 0;
}
server {
    listen 80;
    server_name example.com;
    if ($bad_ua) { return 444; }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "`444` is an nginx-specific code that closes the connection without sending a response; it will not appear in clients as an HTTP status and is logged as 444.",
            "`444` ជាកូដពិសេសរបស់ nginx ដែលបិទការតភ្ជាប់ដោយមិនផ្ញើការឆ្លើយតប; វាមិនបង្ហាញជា HTTP status ចំពោះអតិថិជន ហើយត្រូវបាន log ជា 444។",
          ],
        },
      ),
    ],
    useCases: [
      ["Removing vulnerability-scanner noise from logs and alerts.", "ដកសំឡេងរំខាន scanner ភាពងាយរងគ្រោះចេញពី log និងការជូនដំណឹង។"],
      ["Protecting a small site from aggressive scrapers.", "ការពារគេហទំព័រតូចពី scraper ឈ្លានពាន។"],
    ],
    practices: [
      [
        "Review the blocked log weekly for false positives (a library name that your own mobile app uses).",
        "ពិនិត្យ log ដែលរារាំងប្រចាំសប្ដាហ៍សម្រាប់ positive មិនពិត (ឈ្មោះ library ដែលកម្មវិធីទូរស័ព្ទរបស់អ្នកប្រើ)។",
      ],
      [
        "Do not block `curl` or `python-requests` if your own monitoring or integrations use them.",
        "កុំរារាំង `curl` ឬ `python-requests` បើការត្រួតពិនិត្យ ឬ integration របស់អ្នកប្រើវា។",
      ],
      ["Keep the map small and anchored; a huge regex list slows every request.", "រក្សា map ឲ្យតូច និងភ្ជាប់; បញ្ជី regex ធំបន្ថយល្បឿនគ្រប់សំណើ។"],
    ],
    errors: [
      [
        ["Search engines were blocked", "search engine ត្រូវបានរារាំង"],
        ["A broad word (for example `bot`) also matches `Googlebot`.", "ពាក្យទូលំទូលាយ (ឧទាហរណ៍ `bot`) ត្រូវ `Googlebot` ដែរ។"],
        [
          "Use specific names, and keep the `allow` list after the block list in the map (the later regex wins only if it is listed later).",
          "ប្រើឈ្មោះជាក់លាក់ ហើយរក្សាបញ្ជី `allow` ក្រោយបញ្ជីរារាំងក្នុង map (regex ក្រោយឈ្នះតែបើវាត្រូវបានរាយក្រោយ)។",
        ],
      ],
      [
        ["Order of regexes in a map seems ignored", "លំដាប់ regex ក្នុង map ហាក់ដូចជាត្រូវមិនអើពើ"],
        [
          "In a `map`, exact strings win first; regular expressions are tested in the order of appearance and the first match wins.",
          "ក្នុង `map` ជួរអក្សរពិតប្រាកដឈ្នះមុន; កន្សោមធម្មតាត្រូវបានសាកល្បងតាមលំដាប់នៃការបង្ហាញ ហើយត្រូវដំបូងឈ្នះ។",
        ],
        [
          "Place the exceptions (`allow`) before the broad block pattern when you want them to win.",
          "ដាក់ការលើកលែង (`allow`) មុនគំរូរារាំងទូលំទូលាយ ពេលអ្នកចង់ឲ្យវាឈ្នះ។",
        ],
      ],
      [
        ["Blocked log is empty", "log ដែលរារាំងទទេ"],
        ["The `if=` condition needs nginx 1.7.0+ and a writable log directory.", "លក្ខខណ្ឌ `if=` ត្រូវការ nginx 1.7.0+ និងថត log ដែលសរសេរបាន។"],
        ["Check permissions and `nginx -t`.", "ពិនិត្យ permission និង `nginx -t`។"],
      ],
    ],
    security: [
      [
        "User-Agent is client-controlled: a determined attacker simply sends a browser string. Use this only as noise reduction.",
        "User-Agent ត្រូវបានគ្រប់គ្រងដោយអតិថិជន៖ អ្នកវាយប្រហារដែលតាំងចិត្តគ្រាន់តែផ្ញើ string browser។ ប្រើនេះជាការកាត់បន្ថយសំឡេងរំខានតែប៉ុណ្ណោះ។",
      ],
      [
        "Verify claimed search-engine bots with reverse DNS before trusting them (`host <ip>` then forward-check).",
        "ផ្ទៀងផ្ទាត់ bot search engine ដែលអះអាងដោយ reverse DNS មុនទុកចិត្ត (`host <ip>` បន្ទាប់មកពិនិត្យទៅមុខ)។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Test as a scanner and as a browser", "សាកល្បងជា scanner និងជា browser"],
        "curl -s -o /dev/null -w '%{http_code}\\n' -A 'sqlmap/1.7' https://example.com/; curl -s -o /dev/null -w '%{http_code}\\n' -A 'Mozilla/5.0' https://example.com/",
      ],
      [
        ["Top user agents in the log", "user agent កំពូលក្នុង log"],
        "awk -F'\"' '{print $6}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -20",
      ],
    ],
    related: [
      "nginx-rate-limit-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-security-hardening-generator",
      "nginx-http-method-blocker",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 17
  buildDoc({
    slug: "nginx-basic-authentication-generator",
    overview: [
      "Creates HTTP Basic authentication: it hashes the password in your browser (bcrypt, apr1 or {SHA}) and returns the `.htpasswd` line plus the nginx configuration with `auth_basic`, `auth_basic_user_file`, a realm, protection of the whole server or one location, IPs that skip authentication (`satisfy any`) and a rate limit on login attempts (5 per minute per IP).",
      "បង្កើត HTTP Basic authentication៖ វា hash ពាក្យសម្ងាត់ក្នុង browser របស់អ្នក (bcrypt, apr1 ឬ {SHA}) ហើយត្រឡប់បន្ទាត់ `.htpasswd` បូកការកំណត់ nginx ជាមួយ `auth_basic`, `auth_basic_user_file` realm ការការពារ server ទាំងមូល ឬ location មួយ IP ដែលរំលងការផ្ទៀងផ្ទាត់ (`satisfy any`) និង rate limit លើការព្យាយាម login (5 ក្នុងមួយនាទីក្នុងមួយ IP)។",
    ],
    purpose: [
      "Basic auth is the quickest way to protect a staging site, admin tool or metrics endpoint without changing the application. Generating the hash correctly (and not typing a password into `htpasswd` on a shared shell) avoids common mistakes.",
      "Basic auth ជាវិធីលឿនបំផុតដើម្បីការពារគេហទំព័រ staging ឧបករណ៍ admin ឬ endpoint metrics ដោយមិនផ្លាស់ប្ដូរកម្មវិធី។ ការបង្កើត hash ត្រឹមត្រូវ (ហើយមិនវាយពាក្យសម្ងាត់ក្នុង `htpasswd` លើ shell រួម) ជៀសវាងកំហុសទូទៅ។",
    ],
    whenToUse: [
      "For internal tools and staging behind HTTPS. Not for public user accounts (no logout, no lockout, no MFA). For client certificates see Mutual TLS; for IP restrictions see IP Allow/Deny.",
      "សម្រាប់ឧបករណ៍ខាងក្នុង និង staging ក្រោយ HTTPS។ មិនមែនសម្រាប់គណនីអ្នកប្រើសាធារណៈ (គ្មាន logout គ្មាន lockout គ្មាន MFA)។ សម្រាប់ client certificate មើល Mutual TLS; សម្រាប់ការដាក់កម្រិត IP មើល IP Allow/Deny។",
    ],
    steps: [
      [
        "Enter a username (letters, digits and `. _ @ -`) and a strong password; choose `bcrypt` unless an old system needs `apr1`.",
        "បញ្ចូល username (អក្សរ លេខ និង `. _ @ -`) និងពាក្យសម្ងាត់ខ្លាំង; ជ្រើស `bcrypt` លើកលែងតែប្រព័ន្ធចាស់ត្រូវការ `apr1`។",
      ],
      [
        "Choose the scope (server or one location), the realm text and the password file path.",
        "ជ្រើសវិសាល (server ឬ location មួយ) អត្ថបទ realm និងផ្លូវឯកសារពាក្យសម្ងាត់។",
      ],
      [
        "Copy the generated hash line into the password file (`sudo tee -a /etc/nginx/.htpasswd`), set permissions `640`, owner `root:www-data`.",
        "ចម្លងបន្ទាត់ hash ដែលបានបង្កើតទៅឯកសារពាក្យសម្ងាត់ (`sudo tee -a /etc/nginx/.htpasswd`) កំណត់ permission `640` owner `root:www-data`។",
      ],
      ["Copy the nginx block, `nginx -t`, reload and test with `curl -u`.", "ចម្លងប្លុក nginx `nginx -t` reload ហើយសាកល្បងដោយ `curl -u`។"],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      [
        "username",
        [
          "User name for the `.htpasswd` line: letters, digits, `.`, `_`, `@`, `-`, up to 64 characters; no colon or space.",
          "ឈ្មោះអ្នកប្រើសម្រាប់បន្ទាត់ `.htpasswd`៖ អក្សរ លេខ `.`, `_`, `@`, `-` ដល់ 64 តួអក្សរ; គ្មាន colon ឬដកឃ្លា។",
        ],
        "admin",
      ],
      [
        "password",
        [
          "Password to hash. It is hashed in your browser and never sent anywhere. The example value is not a safe password.",
          "ពាក្យសម្ងាត់ដែលត្រូវ hash។ វាត្រូវបាន hash ក្នុង browser របស់អ្នក ហើយមិនដែលផ្ញើទៅកន្លែងណាទេ។ តម្លៃឧទាហរណ៍មិនមែនជាពាក្យសម្ងាត់សុវត្ថិភាពទេ។",
        ],
        "(your own strong password)",
      ],
      [
        "algorithm",
        [
          "`bcrypt` (`$2y$`, recommended, needs a crypt() with bcrypt support), `apr1` (Apache MD5, works everywhere, weaker), `sha1` ({SHA}, unsalted, legacy only).",
          "`bcrypt` (`$2y$` ណែនាំ ត្រូវការ crypt() ដែលគាំទ្រ bcrypt) `apr1` (Apache MD5 ដំណើរការគ្រប់ទីកន្លែង ខ្សោយជាង) `sha1` ({SHA} គ្មាន salt សម្រាប់តែ legacy)។",
        ],
        "bcrypt",
        ["bcrypt", "apr1", "sha1"],
      ],
      [
        "cost",
        [
          "bcrypt cost factor 4-14; each +1 doubles the work. 10-12 is typical.",
          "កត្តា cost របស់ bcrypt 4-14; +1 នីមួយៗទ្វេដងការងារ។ 10-12 ជាទូទៅ។",
        ],
        "10",
      ],
      [
        "realm",
        ['Text shown in the browser\'s login dialog (`auth_basic "..."`).', 'អត្ថបទដែលបង្ហាញក្នុងប្រអប់ login របស់ browser (`auth_basic "..."`)។'],
        "Restricted area",
      ],
      [
        "scope",
        ["Protect the whole `server` or one `location`.", "ការពារ `server` ទាំងមូល ឬ `location` មួយ។"],
        "server",
        ["server", "location"],
      ],
      ["path", ["Location path when the scope is `location`.", "ផ្លូវ location ពេលវិសាលជា `location`។"], "/admin/"],
      [
        "userFile",
        ["Path of the password file used in `auth_basic_user_file`.", "ផ្លូវឯកសារពាក្យសម្ងាត់ដែលប្រើក្នុង `auth_basic_user_file`។"],
        "/etc/nginx/.htpasswd",
      ],
      [
        "exempt",
        [
          "IPs that skip authentication: `satisfy any;` plus `allow` lines and `deny all;`.",
          "IP ដែលរំលងការផ្ទៀងផ្ទាត់៖ `satisfy any;` បូកបន្ទាត់ `allow` និង `deny all;`។",
        ],
        "",
      ],
      [
        "limitFailures",
        [
          "Adds `limit_req_zone ... zone=auth_attempts:1m rate=5r/m` and `limit_req zone=auth_attempts burst=5 nodelay;` against password guessing.",
          "បន្ថែម `limit_req_zone ... zone=auth_attempts:1m rate=5r/m` និង `limit_req zone=auth_attempts burst=5 nodelay;` ប្រឆាំងការទាយពាក្យសម្ងាត់។",
        ],
        "true",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition"],
    directives: ["auth_basic", "auth_basic_user_file", "satisfy", "allow", "deny", "limit_req_zone", "limit_req"],
    basic: [
      ex(
        ["Protect /admin/ with a bcrypt password file", "ការពារ /admin/ ដោយឯកសារពាក្យសម្ងាត់ bcrypt"],
        `limit_req_zone $binary_remote_addr zone=auth_attempts:1m rate=5r/m;

server {
    listen 80;
    server_name example.com;
    location /admin/ {
        auth_basic "Restricted area";
        auth_basic_user_file /etc/nginx/.htpasswd;
        limit_req zone=auth_attempts burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
    }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          output:
            "curl -s -o /dev/null -w '%{http_code}' https://example.com/admin/             -> 401\ncurl -s -o /dev/null -w '%{http_code}' -u admin:SECRET https://example.com/admin/ -> 200",
        },
      ),
    ],
    advanced: [
      ex(
        ["Office network skips the password (satisfy any)", "បណ្ដាញការិយាល័យរំលងពាក្យសម្ងាត់ (satisfy any)"],
        `server {
    listen 80;
    server_name staging.example.com;
    satisfy any;
    allow 203.0.113.0/24;
    deny all;
    auth_basic "Staging";
    auth_basic_user_file /etc/nginx/.htpasswd;
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "With `satisfy any` a request passes if the IP rule OR the password succeeds. The default `satisfy all` requires both. Create the file once with `openssl passwd -apr1` or `htpasswd -B -c`.",
            "ជាមួយ `satisfy any` សំណើឆ្លងកាត់ប្រសិនបើច្បាប់ IP ឬពាក្យសម្ងាត់ជោគជ័យ។ លំនាំដើម `satisfy all` ត្រូវការទាំងពីរ។ បង្កើតឯកសារម្ដងដោយ `openssl passwd -apr1` ឬ `htpasswd -B -c`។",
          ],
        },
      ),
    ],
    useCases: [
      ["Staging and preview sites for clients.", "គេហទំព័រ staging និង preview សម្រាប់អតិថិជន។"],
      [
        "Protecting Prometheus, Kibana or a legacy admin tool without built-in auth.",
        "ការពារ Prometheus, Kibana ឬឧបករណ៍ admin ចាស់ដែលគ្មាន auth ក្នុងខ្លួន។",
      ],
    ],
    practices: [
      [
        "Always serve basic auth over HTTPS: credentials are only base64-encoded, not encrypted.",
        "បម្រើ basic auth លើ HTTPS ជានិច្ច៖ credential ត្រូវបាន encode base64 តែប៉ុណ្ណោះ មិនមែនអ៊ិនគ្រីបទេ។",
      ],
      [
        "Keep the password file outside the web root, readable by the nginx group only (`chmod 640`).",
        "រក្សាឯកសារពាក្យសម្ងាត់ក្រៅ web root អានបានតែដោយក្រុម nginx (`chmod 640`)។",
      ],
      [
        "Use long random passwords: basic auth has no lockout beyond the rate limit.",
        "ប្រើពាក្យសម្ងាត់ចៃដន្យវែង៖ basic auth គ្មាន lockout ក្រៅពី rate limit។",
      ],
      [
        "Per-location `auth_basic off;` lets health checks and ACME challenges through.",
        "`auth_basic off;` ក្នុងមួយ location ឲ្យ health check និង ACME challenge ឆ្លងកាត់។",
      ],
    ],
    errors: [
      [
        ["401 even with the correct password", "401 ទោះបីពាក្យសម្ងាត់ត្រឹមត្រូវ"],
        [
          "The hash format is not supported by the system's crypt(), the user line is malformed, or the nginx user cannot read the file.",
          "ទម្រង់ hash មិនត្រូវបានគាំទ្រដោយ crypt() របស់ប្រព័ន្ធ បន្ទាត់អ្នកប្រើខុសទម្រង់ ឬអ្នកប្រើ nginx មិនអាចអានឯកសារ។",
        ],
        [
          "Use `apr1` as a fallback; check `sudo -u www-data cat /etc/nginx/.htpasswd` and the error log (`no user/password was provided` vs `user ... was not found`).",
          "ប្រើ `apr1` ជា fallback; ពិនិត្យ `sudo -u www-data cat /etc/nginx/.htpasswd` និង error log (`no user/password was provided` ធៀប `user ... was not found`)។",
        ],
      ],
      [
        [
          'open() "/etc/nginx/.htpasswd" failed (2: No such file or directory)',
          'open() "/etc/nginx/.htpasswd" failed (2: No such file or directory)',
        ],
        ["The file does not exist yet or the path is wrong.", "ឯកសារមិនទាន់មាន ឬផ្លូវខុស។"],
        ["Create it with the generated line and fix permissions.", "បង្កើតវាជាមួយបន្ទាត់ដែលបានបង្កើត ហើយជួសជុល permission។"],
      ],
      [
        ["Browser keeps asking for the password", "browser សួរពាក្យសម្ងាត់ជាបន្តបន្ទាប់"],
        [
          "Wrong password, or the app on the same host also uses `Authorization` for its own login and clashes.",
          "ពាក្យសម្ងាត់ខុស ឬកម្មវិធីលើ host ដូចគ្នាក៏ប្រើ `Authorization` សម្រាប់ login ផ្ទាល់ខ្លួន ហើយប៉ះទង្គិច។",
        ],
        [
          'Scope basic auth to a location that the app does not use for its own `Authorization` header, or send `proxy_set_header Authorization "";`.',
          'កំណត់វិសាល basic auth ទៅ location ដែលកម្មវិធីមិនប្រើសម្រាប់ header `Authorization` ផ្ទាល់ខ្លួន ឬផ្ញើ `proxy_set_header Authorization "";`។',
        ],
      ],
    ],
    security: [
      [
        "Do not reuse a basic-auth password anywhere else; it is only as safe as the HTTPS connection and the strength of the password.",
        "កុំប្រើពាក្យសម្ងាត់ basic-auth ឡើងវិញកន្លែងណាផ្សេង; វាសុវត្ថិភាពតែតាមការតភ្ជាប់ HTTPS និងភាពខ្លាំងនៃពាក្យសម្ងាត់។",
      ],
      ["`{SHA}` hashes are unsalted and quickly cracked; prefer bcrypt.", "hash `{SHA}` គ្មាន salt ហើយបំបែកបានលឿន; ចូលចិត្ត bcrypt។"],
      [
        "The password you type here is hashed locally in your browser; still, treat any pasted test password as burned if it equals a real one.",
        "ពាក្យសម្ងាត់ដែលអ្នកវាយនៅទីនេះត្រូវបាន hash ក្នុងមូលដ្ឋានក្នុង browser របស់អ្នក; ទោះយ៉ាងណា ចាត់ទុកពាក្យសម្ងាត់សាកល្បងដែលបិទភ្ជាប់ថាត្រូវបានដុត បើវាស្មើពាក្យសម្ងាត់ពិត។",
      ],
    ],
    compat: [
      [
        "bcrypt",
        [
          "`$2y$` hashes work where the system crypt() supports them (Debian/Ubuntu, Alpine, RHEL 9+); older systems use `apr1`.",
          "hash `$2y$` ដំណើរការកន្លែងដែល crypt() របស់ប្រព័ន្ធគាំទ្រ (Debian/Ubuntu, Alpine, RHEL 9+); ប្រព័ន្ធចាស់ប្រើ `apr1`។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Create or add a user (apr1, no extra packages)", "បង្កើត ឬបន្ថែមអ្នកប្រើ (apr1 គ្មានកញ្ចប់បន្ថែម)"],
        "printf 'admin:%s\\n' \"$(openssl passwd -apr1)\" | sudo tee -a /etc/nginx/.htpasswd",
      ],
      [
        ["Anonymous and authenticated requests", "សំណើអនាមិក និងដែលផ្ទៀងផ្ទាត់"],
        "curl -s -o /dev/null -w '%{http_code}\\n' https://example.com/admin/; curl -s -o /dev/null -w '%{http_code}\\n' -u admin:SECRET https://example.com/admin/",
      ],
      [["Why was a login refused?", "ហេតុអ្វីបានជា login ត្រូវបានបដិសេធ?"], "sudo tail -n 20 /var/log/nginx/error.log | grep -i auth"],
    ],
    related: [
      "nginx-ip-allow-deny-generator",
      "nginx-mutual-tls-config-generator",
      "nginx-rate-limit-generator",
      "nginx-ssl-tls-config-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 18
  buildDoc({
    slug: "nginx-cookie-security-checker",
    overview: [
      "Parses `Set-Cookie` headers (from a public URL or pasted text) and checks every cookie for the attributes that protect it: `Secure`, `HttpOnly`, `SameSite` (and `SameSite=None` without `Secure`), the `__Host-` and `__Secure-` prefix rules, broad `Domain`, very long lifetimes and deleting cookies. Each finding has an ID such as COOKIE_NO_SECURE.",
      "ញែក header `Set-Cookie` (ពី URL សាធារណៈ ឬអត្ថបទបិទភ្ជាប់) ហើយពិនិត្យ cookie នីមួយៗសម្រាប់គុណលក្ខណៈដែលការពារវា៖ `Secure`, `HttpOnly`, `SameSite` (និង `SameSite=None` ដោយគ្មាន `Secure`) ច្បាប់ prefix `__Host-` និង `__Secure-` `Domain` ទូលំទូលាយ អាយុកាលវែងខ្លាំង និង cookie ដែលលុប។ លទ្ធផលនីមួយៗមាន ID ដូចជា COOKIE_NO_SECURE។",
    ],
    purpose: [
      "Session cookies are what attackers want. Missing `HttpOnly` lets XSS steal them, missing `Secure` sends them over HTTP, a bad `SameSite` enables CSRF. The checker shows which cookie lacks what, and how to fix it in the application or with `proxy_cookie_flags`.",
      "cookie session គឺជាអ្វីដែលអ្នកវាយប្រហារចង់បាន។ ខ្វះ `HttpOnly` ឲ្យ XSS លួចវា ខ្វះ `Secure` ផ្ញើវាលើ HTTP `SameSite` មិនល្អអនុញ្ញាត CSRF។ ឧបករណ៍ពិនិត្យបង្ហាញថា cookie ណាខ្វះអ្វី និងរបៀបជួសជុលក្នុងកម្មវិធី ឬដោយ `proxy_cookie_flags`។",
    ],
    whenToUse: [
      "After login flows change, before a security review, or when a scanner reports 'cookie without Secure/HttpOnly flag'. Combine with the Security Headers Scanner.",
      "បន្ទាប់ពីលំហូរ login ផ្លាស់ប្ដូរ មុនការពិនិត្យសុវត្ថិភាព ឬពេល scanner រាយការណ៍ 'cookie ដែលគ្មាន flag Secure/HttpOnly'។ ផ្សំជាមួយ Security Headers Scanner។",
    ],
    steps: [
      [
        "`public`: enter the URL (the first response's cookies are checked); `local`: paste `Set-Cookie:` lines or `curl -I` output.",
        "`public`៖ បញ្ចូល URL (cookie នៃការឆ្លើយតបដំបូងត្រូវបានពិនិត្យ); `local`៖ បិទភ្ជាប់បន្ទាត់ `Set-Cookie:` ឬលទ្ធផល `curl -I`។",
      ],
      [
        "To see login cookies, run `curl -si -c - -d 'user=...' https://site/login` and paste the headers in `local` mode.",
        "ដើម្បីឃើញ cookie login រត់ `curl -si -c - -d 'user=...' https://site/login` ហើយបិទភ្ជាប់ header ក្នុងរបៀប `local`។",
      ],
      [
        "Fix each flagged cookie: in the app, or at nginx with `proxy_cookie_flags`.",
        "ជួសជុល cookie ដែលបានសម្គាល់នីមួយៗ៖ ក្នុងកម្មវិធី ឬនៅ nginx ដោយ `proxy_cookie_flags`។",
      ],
      ["Check again after the change.", "ពិនិត្យម្ដងទៀតបន្ទាប់ពីការផ្លាស់ប្ដូរ។"],
    ],
    options: [
      ...MODE_OPTS,
      [
        "input",
        [
          "Pasted `Set-Cookie` lines or full response headers for `local` mode.",
          "បន្ទាត់ `Set-Cookie` ឬ header ឆ្លើយតបពេញលេញដែលបិទភ្ជាប់សម្រាប់របៀប `local`។",
        ],
      ],
    ],
    directives: ["proxy_cookie_domain", "proxy_cookie_path", "add_header"],
    links: [
      [
        [
          "nginx.org: proxy_cookie_flags (not in the engine directive database)",
          "nginx.org៖ proxy_cookie_flags (មិនមានក្នុងមូលដ្ឋានទិន្នន័យ directive របស់ engine)",
        ],
        "https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cookie_flags",
      ],
    ],
    basic: [
      ex(
        ["Three cookies with different problems", "cookie បីដែលមានបញ្ហាខុសគ្នា"],
        `Set-Cookie: PHPSESSID=3f9a1c; path=/
Set-Cookie: __Host-sid=abc; Secure; HttpOnly; Path=/; SameSite=Lax
Set-Cookie: theme=dark; Max-Age=31536000; SameSite=None`,
        {
          lang: "text",
          output:
            "PHPSESSID: COOKIE_NO_SECURE, COOKIE_NO_HTTPONLY, COOKIE_NO_SAMESITE\n__Host-sid: COOKIE_OK (flags look good)\ntheme: COOKIE_NONE_NO_SECURE (SameSite=None without Secure), COOKIE_NO_SECURE, COOKIE_NO_HTTPONLY",
        },
      ),
    ],
    advanced: [
      ex(
        ["Add the flags at nginx when the app cannot be changed", "បន្ថែម flag នៅ nginx ពេលមិនអាចផ្លាស់ប្ដូរកម្មវិធី"],
        `server {
    listen 80;
    server_name example.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_cookie_flags ~ secure httponly samesite=lax;
    }
}`,
        {
          description: [
            "`proxy_cookie_flags` (nginx 1.19.3+) rewrites the flags of every cookie from the backend. `~` is a regex that matches all names; use a name to target one cookie, and `nosecure`/`nohttponly` to remove a flag. For older nginx, use `more_set_headers` (headers-more) or fix the app.",
            "`proxy_cookie_flags` (nginx 1.19.3+) សរសេរ flag របស់ cookie ទាំងអស់ពី backend ឡើងវិញ។ `~` ជា regex ដែលត្រូវឈ្មោះទាំងអស់; ប្រើឈ្មោះដើម្បីកំណត់គោលដៅ cookie មួយ និង `nosecure`/`nohttponly` ដើម្បីដក flag។ សម្រាប់ nginx ចាស់ ប្រើ `more_set_headers` (headers-more) ឬជួសជុលកម្មវិធី។",
          ],
          verify: false,
        },
      ),
    ],
    useCases: [
      ["Pre-release audit of session cookies.", "ត្រួតពិនិត្យ cookie session មុនចេញផ្សាយ។"],
      ["Proving a fix for a pen-test finding.", "បញ្ជាក់ការជួសជុលសម្រាប់លទ្ធផល pen-test។"],
      ["Reviewing cookies set by third-party plugins.", "ពិនិត្យ cookie ដែលកំណត់ដោយ plugin ភាគីទីបី។"],
    ],
    practices: [
      [
        "Session and auth cookies: `Secure; HttpOnly; SameSite=Lax` (or `Strict`), ideally with the `__Host-` prefix and no `Domain`.",
        "cookie session និង auth៖ `Secure; HttpOnly; SameSite=Lax` (ឬ `Strict`) ល្អបំផុតជាមួយ prefix `__Host-` និងគ្មាន `Domain`។",
      ],
      [
        "Keep lifetimes as short as the use case allows; long-lived login cookies are valuable to thieves.",
        "រក្សាអាយុកាលខ្លីតាមដែលករណីប្រើអនុញ្ញាត; cookie login អាយុវែងមានតម្លៃសម្រាប់ចោរ។",
      ],
      [
        "Frontend cookies read by JavaScript (theme, language) can omit `HttpOnly`, but keep `Secure` and `SameSite`.",
        "cookie frontend ដែល JavaScript អាន (theme, ភាសា) អាចលុប `HttpOnly` ប៉ុន្តែរក្សា `Secure` និង `SameSite`។",
      ],
    ],
    errors: [
      [
        ["COOKIE_NO_SECURE on an HTTPS site", "COOKIE_NO_SECURE លើគេហទំព័រ HTTPS"],
        [
          "nginx terminates TLS and the app sees plain HTTP, so it does not add `Secure`.",
          "nginx បញ្ចប់ TLS ហើយកម្មវិធីឃើញ HTTP ធម្មតា ដូច្នេះវាមិនបន្ថែម `Secure`។",
        ],
        [
          "Send `X-Forwarded-Proto $scheme` and configure the app to trust it, or add `proxy_cookie_flags ~ secure;`.",
          "ផ្ញើ `X-Forwarded-Proto $scheme` ហើយកំណត់កម្មវិធីឲ្យទុកចិត្តវា ឬបន្ថែម `proxy_cookie_flags ~ secure;`។",
        ],
      ],
      [
        ["No cookies found", "រកមិនឃើញ cookie"],
        [
          "The first page sets none; cookies are created after login or by other URLs.",
          "ទំព័រដំបូងមិនកំណត់អ្វី; cookie ត្រូវបានបង្កើតបន្ទាប់ពី login ឬដោយ URL ផ្សេង។",
        ],
        ["Use `local` mode with the headers of the login response.", "ប្រើរបៀប `local` ជាមួយ header នៃការឆ្លើយតប login។"],
      ],
      [
        ["unknown directive proxy_cookie_flags", "unknown directive proxy_cookie_flags"],
        ["nginx older than 1.19.3.", "nginx ចាស់ជាង 1.19.3។"],
        ["Upgrade nginx, or set the flags in the application.", "អាប់គ្រេដ nginx ឬកំណត់ flag ក្នុងកម្មវិធី។"],
      ],
    ],
    security: [
      [
        "Pasted cookies may be real session values: remove the value (`name=REDACTED`) before sharing a report; the checker only needs names and attributes.",
        "cookie ដែលបិទភ្ជាប់អាចជាតម្លៃ session ពិត៖ លុបតម្លៃ (`name=REDACTED`) មុនចែករំលែករបាយការណ៍; ឧបករណ៍ពិនិត្យត្រូវការតែឈ្មោះ និងគុណលក្ខណៈ។",
      ],
      [
        "`SameSite=Lax` is the browser default for cookies without the attribute, but being explicit protects older browsers and documents the intent.",
        "`SameSite=Lax` ជាលំនាំដើមរបស់ browser សម្រាប់ cookie ដែលគ្មានគុណលក្ខណៈ ប៉ុន្តែការច្បាស់លាស់ការពារ browser ចាស់ និងកត់ត្រាចេតនា។",
      ],
    ],
    compat: [
      [
        "proxy_cookie_flags",
        [
          "nginx 1.19.3+ (open source); the `~` regex form is available in the same release.",
          "nginx 1.19.3+ (open source); ទម្រង់ regex `~` មានក្នុងកំណែតែមួយ។",
        ],
      ],
    ],
    verify: [
      [["Read the cookies from the shell", "អាន cookie ពី shell"], "curl -sI https://example.com/ | grep -i '^set-cookie'"],
      [
        ["Login response cookies", "cookie នៃការឆ្លើយតប login"],
        "curl -si -d 'user=test&pass=test' https://example.com/login | grep -i '^set-cookie'",
      ],
      [["After editing nginx", "បន្ទាប់ពីកែ nginx"], "sudo nginx -t && sudo systemctl reload nginx"],
    ],
    related: [
      "nginx-security-headers-scanner",
      "nginx-security-headers-generator",
      "nginx-reverse-proxy-generator",
      "nginx-hsts-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 19
  buildDoc({
    slug: "nginx-path-traversal-protection-generator",
    overview: [
      "Generates defences against path traversal and file disclosure: blocks `../` and encoded variants (`%2e%2e`, `%00`) with a `map $request_uri`, denies hidden dotfiles and risky extensions (`.php` in upload directories), merges duplicate slashes, restricts symlinks (`disable_symlinks if_not_owner`), disables `autoindex` and permits only GET/HEAD/POST.",
      "បង្កើតការការពារប្រឆាំង path traversal និងការបង្ហាញឯកសារ៖ រារាំង `../` និងទម្រង់ encode (`%2e%2e`, `%00`) ដោយ `map $request_uri` បដិសេធ dotfile លាក់ និងផ្នែកបន្ថែមហានិភ័យ (`.php` ក្នុងថត upload) បញ្ចូល slash ស្ទួន ដាក់កម្រិត symlink (`disable_symlinks if_not_owner`) បិទ `autoindex` និងអនុញ្ញាតតែ GET/HEAD/POST។",
    ],
    purpose: [
      "When nginx serves files from disk, a bad rewrite, an `alias` without a trailing slash or a symlink can expose `/etc/passwd`, `.env` or backups. This block is a safe baseline for static roots and upload folders.",
      "ពេល nginx បម្រើឯកសារពីថាស rewrite មិនល្អ `alias` ដែលគ្មាន slash ចុង ឬ symlink អាចបង្ហាញ `/etc/passwd`, `.env` ឬ backup។ ប្លុកនេះជាមូលដ្ឋានសុវត្ថិភាពសម្រាប់ static root និងថត upload។",
    ],
    whenToUse: [
      "On every server that uses `root` or `alias`, and especially where users upload files. To block application paths see the API Endpoint Blocker.",
      "លើគ្រប់ server ដែលប្រើ `root` ឬ `alias` ជាពិសេសកន្លែងដែលអ្នកប្រើ upload ឯកសារ។ ដើម្បីរារាំងផ្លូវកម្មវិធី មើល API Endpoint Blocker។",
    ],
    steps: [
      [
        "Set the document `root` and choose the protections (dotfiles, extensions, traversal, merge slashes, symlinks, methods).",
        "កំណត់ `root` ឯកសារ ហើយជ្រើសការការពារ (dotfile, extension, traversal, merge slash, symlink, method)។",
      ],
      [
        "If users upload files, enable `uploads` and give the upload path: scripts there are never executed.",
        "បើអ្នកប្រើ upload ឯកសារ បើក `uploads` ហើយផ្ដល់ផ្លូវ upload៖ script នៅទីនោះមិនដែលត្រូវបានប្រតិបត្តិ។",
      ],
      [
        "Copy the block, `nginx -t`, reload and run the traversal tests below.",
        "ចម្លងប្លុក `nginx -t` reload ហើយរត់ការសាកល្បង traversal ខាងក្រោម។",
      ],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      ["root", ["Document root for `root` (absolute path).", "document root សម្រាប់ `root` (ផ្លូវ absolute)។"], "/var/www/html"],
      [
        "dotfiles",
        [
          "Denies hidden files and folders (`/.git`, `/.env`, `/.htpasswd`) with `access_log off` and `log_not_found off`; `/.well-known/` stays reachable for ACME.",
          "បដិសេធឯកសារ និងថតលាក់ (`/.git`, `/.env`, `/.htpasswd`) ជាមួយ `access_log off` និង `log_not_found off`; `/.well-known/` នៅតែចូលដល់សម្រាប់ ACME។",
        ],
        "true",
      ],
      [
        "extensions",
        [
          "Denies backup and config extensions (`.bak`, `.old`, `.sql`, `.log`, `.ini`, `.conf`, ...).",
          "បដិសេធផ្នែកបន្ថែម backup និង config (`.bak`, `.old`, `.sql`, `.log`, `.ini`, `.conf`, ...)។",
        ],
        "true",
      ],
      [
        "traversal",
        [
          "A `map $request_uri $bad_uri` that matches `../`, `..%2f`, `%2e%2e`, NUL and backslash forms and returns 400.",
          "`map $request_uri $bad_uri` ដែលត្រូវ `../`, `..%2f`, `%2e%2e`, NUL និងទម្រង់ backslash ហើយត្រឡប់ 400។",
        ],
        "true",
      ],
      [
        "mergeSlashes",
        [
          "`merge_slashes on;` collapses `//` so `//etc` rules match as intended.",
          "`merge_slashes on;` បញ្ចូល `//` ដើម្បីឲ្យច្បាប់ `//etc` ត្រូវតាមចេតនា។",
        ],
        "true",
      ],
      [
        "symlinks",
        [
          "`disable_symlinks if_not_owner;` refuses links whose owner differs from the target.",
          "`disable_symlinks if_not_owner;` បដិសេធតំណដែលម្ចាស់ខុសពីគោលដៅ។",
        ],
        "true",
      ],
      [
        "uploads",
        [
          "Adds a block for the upload path that denies executable extensions (php, phtml, phar, pl, py, cgi, sh).",
          "បន្ថែមប្លុកសម្រាប់ផ្លូវ upload ដែលបដិសេធផ្នែកបន្ថែមដែលអាចប្រតិបត្តិ (php, phtml, phar, pl, py, cgi, sh)។",
        ],
        "false",
      ],
      ["uploadsPath", ["URL path of the upload folder.", "ផ្លូវ URL របស់ថត upload។"], "/uploads/"],
      ["methods", ["Returns 405 for any method except GET, HEAD, POST.", "ត្រឡប់ 405 សម្រាប់ method ណាក្រៅពី GET, HEAD, POST។"], "true"],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: [
      "root",
      "merge_slashes",
      "disable_symlinks",
      "autoindex",
      "map",
      "if",
      "location",
      "deny",
      "access_log",
      "log_not_found",
      "return",
    ],
    basic: [
      ex(
        ["Static root with traversal defences", "static root ជាមួយការការពារ traversal"],
        `map $request_uri $bad_uri {
    default 0;
    "~*(\\.\\./|\\.\\.%2f|%2e%2e|%00)" 1;
}
server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    merge_slashes on;
    disable_symlinks if_not_owner;
    autoindex off;
    if ($bad_uri) { return 400; }
    if ($request_method !~ ^(GET|HEAD|POST)$) { return 405; }
    location ~ /\\.(?!well-known) {
        deny all;
        access_log off;
        log_not_found off;
    }
    location / { try_files $uri $uri/ =404; }
}`,
        {
          output:
            "curl -s -o /dev/null -w '%{http_code}' --path-as-is 'https://example.com/../etc/passwd' -> 400\ncurl -s -o /dev/null -w '%{http_code}' https://example.com/.env -> 403",
        },
      ),
    ],
    advanced: [
      ex(
        ["Uploads folder where scripts are never executed", "ថត upload ដែល script មិនដែលត្រូវបានប្រតិបត្តិ"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    location ^~ /uploads/ {
        location ~* \\.(?:php\\d?|phtml|phar|pl|py|cgi|sh)$ { deny all; }
        autoindex off;
        add_header X-Content-Type-Options nosniff always;
    }
    location ~ \\.php$ {
        try_files $uri =404;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        include fastcgi_params;
    }
}`,
        {
          description: [
            "`^~ /uploads/` stops regex locations (such as `\\.php$`) from matching uploaded files. `try_files $uri =404` in the PHP location prevents nginx from passing a non-existent path to PHP-FPM (the classic `cgi.fix_pathinfo` issue).",
            "`^~ /uploads/` បញ្ឈប់ regex location (ដូចជា `\\.php$`) មិនឲ្យត្រូវឯកសារដែល upload។ `try_files $uri =404` ក្នុង location PHP ការពារ nginx មិនឲ្យបញ្ជូនផ្លូវដែលមិនមានទៅ PHP-FPM (បញ្ហា `cgi.fix_pathinfo` បុរាណ)។",
          ],
          verify: false,
        },
      ),
    ],
    useCases: [
      ["Static sites and CMS roots.", "គេហទំព័រ static និង root CMS។"],
      ["File-upload features (avatars, attachments).", "លក្ខណៈ upload ឯកសារ (avatar, ឯកសារភ្ជាប់)។"],
      ["Servers that use `alias` for downloads.", "ម៉ាស៊ីនមេដែលប្រើ `alias` សម្រាប់ទាញយក។"],
    ],
    practices: [
      [
        "With `alias`, the location and the alias both end with `/` (or neither does); `location /files { alias /srv/files/; }` allows `/files../`.",
        "ជាមួយ `alias` location និង alias ទាំងពីរបញ្ចប់ដោយ `/` (ឬគ្មានទាំងពីរ); `location /files { alias /srv/files/; }` អនុញ្ញាត `/files../`។",
      ],
      ["Run nginx as an unprivileged user and keep secrets outside the web root.", "រត់ nginx ជាអ្នកប្រើគ្មានសិទ្ធិ ហើយរក្សាអាថ៌កំបាំងក្រៅ web root។"],
      [
        "Let the application store uploads outside the web root and serve them through a controlled path.",
        "ឲ្យកម្មវិធីរក្សាទុក upload ក្រៅ web root ហើយបម្រើវាតាមផ្លូវដែលគ្រប់គ្រង។",
      ],
      [
        "Test with `--path-as-is`: curl and browsers normalize `../` before sending.",
        "សាកល្បងដោយ `--path-as-is`៖ curl និង browser ធ្វើ `../` ឲ្យធម្មតាមុនផ្ញើ។",
      ],
    ],
    errors: [
      [
        ["ACME / certbot challenge fails after blocking dotfiles", "ACME / certbot challenge បរាជ័យបន្ទាប់ពីរារាំង dotfile"],
        ["`/.well-known/acme-challenge/` is a hidden path.", "`/.well-known/acme-challenge/` ជាផ្លូវលាក់។"],
        [
          "The generated regex excludes `.well-known`; keep that exclusion if you edit the block.",
          "regex ដែលបានបង្កើតមិនរួមបញ្ចូល `.well-known`; រក្សាការមិនរួមបញ្ចូលនោះបើអ្នកកែប្លុក។",
        ],
      ],
      [
        ["Legitimate URLs with `%2e` or `..` get 400", "URL ស្របច្បាប់ដែលមាន `%2e` ឬ `..` ទទួល 400"],
        [
          "The traversal map matches any such sequence, including in query strings.",
          "map traversal ត្រូវលំដាប់ទាំងនេះណាមួយ រួមទាំងក្នុង query string។",
        ],
        [
          "Check the log for the rejected URL; if it is valid, narrow the pattern to the path part (`$uri` instead of `$request_uri`).",
          "ពិនិត្យ log សម្រាប់ URL ដែលត្រូវបដិសេធ; បើត្រឹមត្រូវ ធ្វើឲ្យគំរូតូចទៅផ្នែកផ្លូវ (`$uri` ជំនួស `$request_uri`)។",
        ],
      ],
      [
        ["Uploaded PHP file is executed", "ឯកសារ PHP ដែល upload ត្រូវបានប្រតិបត្តិ"],
        ["A regex PHP location matches before the upload block.", "regex location PHP ត្រូវមុនប្លុក upload។"],
        ["Use `^~` on the upload prefix and `deny` the script extensions.", "ប្រើ `^~` លើ prefix upload និង `deny` ផ្នែកបន្ថែម script។"],
      ],
    ],
    security: [
      [
        "nginx already normalizes `../` in the URI, so classic traversal usually comes from `alias`, `proxy_pass` with a URI part, or the backend; this block is defence in depth.",
        "nginx ធ្វើ `../` ក្នុង URI ឲ្យធម្មតារួចហើយ ដូច្នេះ traversal បុរាណជាធម្មតាមកពី `alias`, `proxy_pass` ដែលមានផ្នែក URI ឬ backend; ប្លុកនេះជាការការពារជាស្រទាប់។",
      ],
      [
        "`disable_symlinks` has a small performance cost per file open; it requires OS support (Linux, FreeBSD).",
        "`disable_symlinks` មានតម្លៃដំណើរការតិចតួចក្នុងមួយការបើកឯកសារ; វាត្រូវការការគាំទ្រ OS (Linux, FreeBSD)។",
      ],
    ],
    compat: [
      [
        "disable_symlinks",
        [
          "nginx 1.1.15+; works on systems with `openat()` / `O_NOFOLLOW` (Linux, FreeBSD).",
          "nginx 1.1.15+; ដំណើរការលើប្រព័ន្ធដែលមាន `openat()` / `O_NOFOLLOW` (Linux, FreeBSD)។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Traversal attempts (note --path-as-is)", "ការព្យាយាម traversal (កត់សម្គាល់ --path-as-is)"],
        "curl -s -o /dev/null -w '%{http_code}\\n' --path-as-is 'https://example.com/../../etc/passwd'; curl -s -o /dev/null -w '%{http_code}\\n' 'https://example.com/%2e%2e/%2e%2e/etc/passwd'",
      ],
      [
        ["Dotfiles and backups", "dotfile និង backup"],
        "for p in /.git/config /.env /backup.sql /config.ini.bak; do printf '%s ' $p; curl -s -o /dev/null -w '%{http_code}\\n' https://example.com$p; done",
      ],
    ],
    related: [
      "nginx-api-endpoint-blocker",
      "nginx-http-method-blocker",
      "nginx-security-hardening-generator",
      "nginx-hotlink-protection-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 20
  buildDoc({
    slug: "nginx-hotlink-protection-generator",
    overview: [
      "Generates hotlink protection with `valid_referers`: images, video and documents are served only when the `Referer` is empty, blocked, your own host or an allow-listed site (for example search engines). Other sites receive 403, 404, 444 or a replacement image, and allowed files get long cache headers.",
      "បង្កើតការការពារ hotlink ដោយ `valid_referers`៖ រូបភាព វីដេអូ និងឯកសារត្រូវបានបម្រើតែពេល `Referer` ទទេ ត្រូវបានរារាំង host របស់អ្នក ឬគេហទំព័រដែលនៅក្នុង allow-list (ឧទាហរណ៍ search engine)។ គេហទំព័រផ្សេងទទួល 403, 404, 444 ឬរូបភាពជំនួស ហើយឯកសារដែលអនុញ្ញាតទទួល header cache វែង។",
    ],
    purpose: [
      "When other sites embed your images or videos, your bandwidth pays for their traffic. Referer-based checks stop casual hotlinking at almost no cost.",
      "ពេលគេហទំព័រផ្សេងនាំរូបភាព ឬវីដេអូរបស់អ្នកទៅបង្ហាញ កម្រិតបន្ទាត់របស់អ្នកបង់សម្រាប់ចរាចរណ៍របស់ពួកគេ។ ការពិនិត្យផ្អែក Referer បញ្ឈប់ hotlinking ធម្មតាដោយគ្មានតម្លៃស្ទើរតែសោះ។",
    ],
    whenToUse: [
      "On media-heavy sites and download hosts with bandwidth costs. It is not access control: the `Referer` header is easy to fake and absent for privacy-minded users, so never use it to protect private files (use signed URLs or authentication).",
      "លើគេហទំព័រដែលមានមេឌៀច្រើន និង host ទាញយកដែលមានតម្លៃបន្ទាត់។ វាមិនមែនជាការគ្រប់គ្រងការចូលប្រើទេ៖ header `Referer` ងាយក្លែង និងបាត់សម្រាប់អ្នកប្រើដែលយកចិត្តទុកដាក់ភាពឯកជន ដូច្នេះកុំប្រើវាដើម្បីការពារឯកសារឯកជន (ប្រើ signed URL ឬការផ្ទៀងផ្ទាត់)។",
    ],
    steps: [
      [
        "List the sites that may embed your files (`*.google.com`, `*.bing.com`, partners); your own domain is added automatically.",
        "បញ្ជីគេហទំព័រដែលអាច embed ឯកសារ (`*.google.com`, `*.bing.com`, ដៃគូ); ដែនរបស់អ្នកត្រូវបានបន្ថែមដោយស្វ័យប្រវត្តិ។",
      ],
      [
        "Choose the protected extensions and what happens to other sites (`403`, `404`, `444` or a replacement image).",
        "ជ្រើសផ្នែកបន្ថែមដែលការពារ និងអ្វីដែលកើតឡើងចំពោះគេហទំព័រផ្សេង (`403`, `404`, `444` ឬរូបភាពជំនួស)។",
      ],
      [
        "Decide on empty/blocked referers (direct visits, privacy tools) and long cache headers.",
        "សម្រេចអំពី referer ទទេ/ត្រូវបានរារាំង (ការទស្សនាផ្ទាល់ ឧបករណ៍ភាពឯកជន) និង header cache វែង។",
      ],
      ["Reload and test with and without a fake `Referer`.", "reload ហើយសាកល្បងមាន និងគ្មាន `Referer` ក្លែង។"],
    ],
    options: [
      DOMAIN_OPT("example.com www.example.com"),
      [
        "allowed",
        [
          "Extra referer hosts, one per line; a leading or trailing `*` is a wildcard (`*.google.com`). Letters, digits, `.`, `-` and `*` only.",
          "host referer បន្ថែម មួយក្នុងមួយបន្ទាត់; `*` នៅដើម ឬចុងជា wildcard (`*.google.com`)។ អក្សរ លេខ `.`, `-` និង `*` តែប៉ុណ្ណោះ។",
        ],
        "*.google.com / *.bing.com / *.facebook.com",
      ],
      [
        "extensions",
        [
          "File types protected, written as an alternation: `jpg|jpeg|png|gif|webp|avif|svg|mp4|webm|pdf`.",
          "ប្រភេទឯកសារដែលការពារ សរសេរជា alternation៖ `jpg|jpeg|png|gif|webp|avif|svg|mp4|webm|pdf`។",
        ],
        "jpg|jpeg|png|gif|webp|avif|svg|mp4|webm|pdf",
      ],
      [
        "allowNone",
        [
          "`none`: allows requests with no `Referer` header (direct access, some apps).",
          "`none`៖ អនុញ្ញាតសំណើដែលគ្មាន header `Referer` (ការចូលផ្ទាល់ កម្មវិធីខ្លះ)។",
        ],
        "true",
      ],
      [
        "allowBlocked",
        [
          "`blocked`: allows a `Referer` that a firewall or proxy removed or altered (not starting with `http://` or `https://`).",
          "`blocked`៖ អនុញ្ញាត `Referer` ដែល firewall ឬ proxy បានដក ឬកែ (មិនចាប់ផ្ដើមដោយ `http://` ឬ `https://`)។",
        ],
        "true",
      ],
      [
        "action",
        [
          "For invalid referers: `403`, `404`, `444` or `image` (rewrite to a replacement picture).",
          "សម្រាប់ referer មិនត្រឹមត្រូវ៖ `403`, `404`, `444` ឬ `image` (rewrite ទៅរូបភាពជំនួស)។",
        ],
        "403",
        ["403", "404", "444", "image"],
      ],
      [
        "replacement",
        [
          "Replacement image path for `image`; keep it outside the protected extension list or it loops.",
          "ផ្លូវរូបភាពជំនួសសម្រាប់ `image`; រក្សាវាក្រៅបញ្ជីផ្នែកបន្ថែមដែលការពារ បើមិនដូច្នេះវាវិល។",
        ],
        "/images/hotlink.png",
      ],
      ["root", ["Document root of the site.", "document root នៃគេហទំព័រ។"], "/var/www/html"],
      [
        "cache",
        ["`expires 30d;` and `access_log off;` for the files that pass.", "`expires 30d;` និង `access_log off;` សម្រាប់ឯកសារដែលឆ្លងកាត់។"],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["valid_referers", "if", "return", "rewrite", "expires", "access_log", "try_files", "root"],
    basic: [
      ex(
        ["Protect media, allow search engines", "ការពារមេឌៀ អនុញ្ញាត search engine"],
        `server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/html;
    location ~* \\.(?:jpg|jpeg|png|gif|webp|avif|svg|mp4|webm|pdf)$ {
        valid_referers none blocked server_names *.google.com *.bing.com;
        if ($invalid_referer) { return 403; }
        expires 30d;
        access_log off;
        try_files $uri =404;
    }
    location / { try_files $uri $uri/ =404; }
}`,
        {
          output:
            "curl -s -o /dev/null -w '%{http_code}' -e https://evil.example/ https://example.com/a.jpg -> 403\ncurl -s -o /dev/null -w '%{http_code}' -e https://www.google.com/ https://example.com/a.jpg -> 200",
        },
      ),
    ],
    advanced: [
      ex(
        ["Serve a 'stolen image' placeholder instead of an error", "បម្រើរូបភាពជំនួស 'stolen image' ជំនួសកំហុស"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    location = /images/hotlink.png { }
    location ~* \\.(?:jpg|jpeg|png|gif|webp)$ {
        valid_referers none blocked server_names *.google.com;
        if ($invalid_referer) {
            rewrite ^ /images/hotlink.png break;
        }
        try_files $uri =404;
    }
}`,
        {
          description: [
            "The exact `location = /images/hotlink.png` does not apply the referer check, so the placeholder itself can be hotlinked without looping. `break` stops the rewrite loop.",
            "location ពិតប្រាកដ `location = /images/hotlink.png` មិនអនុវត្តការពិនិត្យ referer ដូច្នេះរូបជំនួសខ្លួនឯងអាច hotlink បានដោយគ្មានការវិល។ `break` បញ្ឈប់ rewrite loop។",
          ],
        },
      ),
    ],
    useCases: [
      ["Photo and portfolio sites with bandwidth quotas.", "គេហទំព័រថតរូប និង portfolio ដែលមានកូតាបន្ទាត់។"],
      ["Video or PDF download hosts.", "host ទាញយកវីដេអូ ឬ PDF។"],
      ["Forum signature and avatar abuse.", "ការរំលោភ signature និង avatar ក្នុងវេទិកា។"],
    ],
    practices: [
      [
        "Allow `none` and `blocked`, or you will break direct visits, bookmarks, RSS readers and privacy browsers.",
        "អនុញ្ញាត `none` និង `blocked` បើមិនដូច្នេះអ្នកបំបែកការទស្សនាផ្ទាល់ bookmark កម្មវិធីអាន RSS និង browser ភាពឯកជន។",
      ],
      [
        "Allow search engines and social networks so image search and link previews keep working.",
        "អនុញ្ញាត search engine និងបណ្ដាញសង្គម ដើម្បីឲ្យការស្វែងរករូបភាព និងការមើលតំណជាមុនបន្តដំណើរការ។",
      ],
      ["Use a CDN with signed URLs for truly private media.", "ប្រើ CDN ជាមួយ signed URL សម្រាប់មេឌៀឯកជនពិតប្រាកដ។"],
    ],
    errors: [
      [
        ["Images vanish on your own pages", "រូបភាពបាត់លើទំព័ររបស់អ្នក"],
        [
          "Your host names are missing from `server_names`, or HTTPS pages send a different host (CDN domain).",
          "ឈ្មោះ host របស់អ្នកមិនមាននៅក្នុង `server_names` ឬទំព័រ HTTPS ផ្ញើ host ផ្សេង (ដែន CDN)។",
        ],
        [
          "List every host and CDN domain in `server_name`/`allowed`; check the `Referer` in your browser's network tab.",
          "បញ្ជីគ្រប់ host និងដែន CDN ក្នុង `server_name`/`allowed`; ពិនិត្យ `Referer` ក្នុងផ្ទាំង network របស់ browser។",
        ],
      ],
      [
        ["Redirect loop with the replacement image", "redirect loop ជាមួយរូបភាពជំនួស"],
        ["The replacement itself matches the protected extensions.", "រូបជំនួសខ្លួនវាត្រូវផ្នែកបន្ថែមដែលការពារ។"],
        ["Add an exact `location =` for it (see the advanced example).", "បន្ថែម `location =` ពិតប្រាកដសម្រាប់វា (មើលឧទាហរណ៍កម្រិតខ្ពស់)។"],
      ],
      [
        ["Facebook/Twitter previews show no image", "ការមើលជាមុន Facebook/Twitter មិនបង្ហាញរូបភាព"],
        ["The social crawler's referer is not allowed.", "referer របស់ crawler សង្គមមិនត្រូវបានអនុញ្ញាត។"],
        [
          "Add the social domains to `allowed`, or allow the crawler by user agent in a `map`.",
          "បន្ថែមដែនសង្គមទៅ `allowed` ឬអនុញ្ញាត crawler តាម user agent ក្នុង `map`។",
        ],
      ],
    ],
    security: [
      [
        "`Referer` can be forged by any non-browser client; hotlink protection saves bandwidth, it does not protect confidential files.",
        "`Referer` អាចត្រូវបានក្លែងដោយអតិថិជនដែលមិនមែន browser ណាក៏បាន; ការការពារ hotlink សន្សំបន្ទាត់ វាមិនការពារឯកសារសម្ងាត់ទេ។",
      ],
      [
        "`Referrer-Policy: no-referrer` on other sites removes the header and is why `none` must stay allowed.",
        "`Referrer-Policy: no-referrer` លើគេហទំព័រផ្សេងដក header ហើយជាមូលហេតុដែល `none` ត្រូវតែនៅអនុញ្ញាត។",
      ],
    ],
    compat: [
      [
        "valid_referers",
        [
          "Module `ngx_http_referer_module`, built in by default (since 0.4.9 for `server_names`; `$invalid_referer` always available).",
          "module `ngx_http_referer_module` ដែលភ្ជាប់មកតាមលំនាំដើម (ចាប់ពី 0.4.9 សម្រាប់ `server_names`; `$invalid_referer` មានជានិច្ច)។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["With and without a referer", "មាន និងគ្មាន referer"],
        "curl -s -o /dev/null -w '%{http_code}\\n' https://example.com/a.jpg; curl -s -o /dev/null -w '%{http_code}\\n' -e https://evil.example/ https://example.com/a.jpg; curl -s -o /dev/null -w '%{http_code}\\n' -e https://www.google.com/ https://example.com/a.jpg",
      ],
    ],
    related: [
      "nginx-path-traversal-protection-generator",
      "nginx-security-hardening-generator",
      "nginx-user-agent-blocker",
      "nginx-static-file-cache-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 21
  buildDoc({
    slug: "nginx-request-size-limit-generator",
    overview: [
      "Generates the directives that bound how large a request may be: `client_max_body_size`, `client_body_buffer_size`, `client_header_buffer_size`, `large_client_header_buffers`, the body and header timeouts, a JSON 413 error page, a larger limit for an upload location and optional `proxy_request_buffering off` for streaming uploads.",
      "បង្កើត directive ដែលកំណត់ទំហំសំណើអតិបរមា៖ `client_max_body_size`, `client_body_buffer_size`, `client_header_buffer_size`, `large_client_header_buffers` timeout body និង header ទំព័រកំហុស 413 ជា JSON ដែនកំណត់ធំជាងសម្រាប់ location upload និង `proxy_request_buffering off` ជាជម្រើសសម្រាប់ upload streaming។",
    ],
    purpose: [
      "The default body limit of 1 MB rejects real uploads (413) while unlimited bodies let anyone fill your disk and memory. Each endpoint needs a number that matches its purpose.",
      "ដែនកំណត់ body លំនាំដើម 1 MB បដិសេធ upload ពិត (413) ខណៈ body គ្មានកំណត់អនុញ្ញាតឲ្យអ្នកណាក៏បំពេញថាស និងអង្គចងចាំរបស់អ្នក។ endpoint នីមួយៗត្រូវការលេខដែលត្រូវនឹងគោលបំណងរបស់វា។",
    ],
    whenToUse: [
      "When users report `413 Request Entity Too Large`, when adding upload endpoints, and when hardening APIs. For slow-client protection use the Connection Limit Generator.",
      "ពេលអ្នកប្រើរាយការណ៍ `413 Request Entity Too Large` ពេលបន្ថែម endpoint upload និងពេលពង្រឹង API។ សម្រាប់ការការពារអតិថិជនយឺត ប្រើ Connection Limit Generator។",
    ],
    steps: [
      [
        "Set a small global `maxBody` (for example `1m`) and a bigger limit only for the upload path.",
        "កំណត់ `maxBody` សកលតូច (ឧទាហរណ៍ `1m`) និងដែនកំណត់ធំជាងសម្រាប់ផ្លូវ upload តែប៉ុណ្ណោះ។",
      ],
      [
        "Keep header buffers small and raise `largeHeaders` only if large cookies or tokens need it.",
        "រក្សា header buffer តូច ហើយបង្កើន `largeHeaders` តែពេល cookie ឬ token ធំត្រូវការ។",
      ],
      ["Choose timeouts and whether to return a JSON 413 body.", "ជ្រើស timeout និងថាតើត្រូវត្រឡប់ body 413 ជា JSON ឬអត់។"],
      ["Reload, then upload a file just below and just above the limit.", "reload បន្ទាប់មក upload ឯកសារទើបក្រោម និងទើបលើដែនកំណត់។"],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      [
        "maxBody",
        [
          "`client_max_body_size`: largest request body; `0` disables the check (never do that on a public server). Units `k`, `m`, `g`.",
          "`client_max_body_size`៖ body សំណើធំបំផុត; `0` បិទការពិនិត្យ (កុំធ្វើលើម៉ាស៊ីនមេសាធារណៈ)។ ខ្នាត `k`, `m`, `g`។",
        ],
        "1m",
      ],
      ["uploadPath", ["Location that gets its own larger body limit.", "location ដែលទទួលដែនកំណត់ body ធំជាងផ្ទាល់ខ្លួន។"], "/upload/"],
      ["uploadMax", ["`client_max_body_size` inside the upload location.", "`client_max_body_size` ក្នុង location upload។"], "100m"],
      [
        "bodyBuffer",
        [
          "`client_body_buffer_size`: bodies larger than this are written to a temporary file.",
          "`client_body_buffer_size`៖ body ធំជាងនេះត្រូវបានសរសេរទៅឯកសារបណ្ដោះអាសន្ន។",
        ],
        "16k",
      ],
      [
        "headerBuffer",
        [
          "`client_header_buffer_size`: buffer for the request line and headers.",
          "`client_header_buffer_size`៖ buffer សម្រាប់បន្ទាត់សំណើ និង header។",
        ],
        "1k",
      ],
      [
        "largeHeaders",
        [
          "`large_client_header_buffers number size`: used when a header does not fit; exactly two values, for example `4 8k`. A request line longer than `size` gets 414, a header longer than `size` gets 400 (or 431 in newer versions).",
          "`large_client_header_buffers number size`៖ ប្រើពេល header មិនចូល; ពីរតម្លៃពិតប្រាកដ ឧទាហរណ៍ `4 8k`។ បន្ទាត់សំណើវែងជាង `size` ទទួល 414 header វែងជាង `size` ទទួល 400 (ឬ 431 ក្នុងកំណែថ្មី)។",
        ],
        "4 8k",
      ],
      [
        "bodyTimeout",
        ["`client_body_timeout`: max gap between two body reads.", "`client_body_timeout`៖ ចន្លោះអតិបរមារវាងការអាន body ពីរដង។"],
        "30s",
      ],
      [
        "headerTimeout",
        ["`client_header_timeout`: time to receive the whole header.", "`client_header_timeout`៖ ពេលវេលាដើម្បីទទួល header ទាំងមូល។"],
        "30s",
      ],
      [
        "jsonError",
        [
          'Adds `error_page 413 @too_large` returning `{"error":"payload_too_large"}` as `application/json`.',
          'បន្ថែម `error_page 413 @too_large` ត្រឡប់ `{"error":"payload_too_large"}` ជា `application/json`។',
        ],
        "true",
      ],
      [
        "streamUploads",
        [
          "`proxy_request_buffering off;` in the upload location so large uploads stream to the backend (no disk copy, but the backend sees slow clients).",
          "`proxy_request_buffering off;` ក្នុង location upload ដើម្បីឲ្យ upload ធំ stream ទៅ backend (គ្មានច្បាប់ចម្លងលើថាស ប៉ុន្តែ backend ឃើញអតិថិជនយឺត)។",
        ],
        "false",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: [
      "client_max_body_size",
      "client_body_buffer_size",
      "client_header_buffer_size",
      "large_client_header_buffers",
      "client_body_timeout",
      "client_header_timeout",
      "error_page",
      "default_type",
      "return",
      "proxy_request_buffering",
    ],
    basic: [
      ex(
        ["Small global limit, big upload path, JSON 413", "ដែនកំណត់សកលតូច ផ្លូវ upload ធំ 413 JSON"],
        `server {
    listen 80;
    server_name example.com;
    client_max_body_size 1m;
    client_body_buffer_size 16k;
    client_header_buffer_size 1k;
    large_client_header_buffers 4 8k;
    client_body_timeout 30s;
    client_header_timeout 30s;
    error_page 413 @too_large;
    location @too_large {
        default_type application/json;
        return 413 '{"error":"payload_too_large"}';
    }
    location /upload/ {
        client_max_body_size 100m;
        proxy_pass http://127.0.0.1:3000;
    }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          output:
            "curl -s -o /dev/null -w '%{http_code}' -F f=@big-2mb.bin https://example.com/api -> 413\ncurl -s -o /dev/null -w '%{http_code}' -F f=@big-50mb.bin https://example.com/upload/ -> 200",
        },
      ),
    ],
    advanced: [
      ex(
        ["Stream big uploads straight to the backend", "stream upload ធំត្រង់ទៅ backend"],
        `server {
    listen 80;
    server_name example.com;
    client_max_body_size 1m;
    location /upload/ {
        client_max_body_size 5g;
        client_body_timeout 120s;
        proxy_request_buffering off;
        proxy_http_version 1.1;
        proxy_pass http://127.0.0.1:3000;
    }
}`,
        {
          description: [
            "With `proxy_request_buffering off` nginx forwards the body while it is received instead of storing it on disk first, which lowers latency and disk use; the backend must handle slow clients and retries are impossible once sending started.",
            "ជាមួយ `proxy_request_buffering off` nginx បញ្ជូន body ខណៈទទួលវា ជំនួសឲ្យរក្សាទុកលើថាសមុន ដែលបន្ថយ latency និងការប្រើថាស; backend ត្រូវគ្រប់គ្រងអតិថិជនយឺត ហើយការព្យាយាមម្ដងទៀតមិនអាចធ្វើបានពេលការផ្ញើបានចាប់ផ្ដើម។",
          ],
        },
      ),
    ],
    useCases: [
      ["Fixing `413 Request Entity Too Large` on an upload form.", "ជួសជុល `413 Request Entity Too Large` លើទម្រង់ upload។"],
      ["Keeping JSON APIs to a few kilobytes.", "រក្សា API JSON ឲ្យមានប៉ុន្មាន kilobyte។"],
      ["Protecting small servers from memory and disk exhaustion.", "ការពារម៉ាស៊ីនមេតូចពីការអស់អង្គចងចាំ និងថាស។"],
    ],
    practices: [
      [
        "Set limits at the smallest value that supports the real use case, per location.",
        "កំណត់ដែនកំណត់ទៅតម្លៃតូចបំផុតដែលគាំទ្រករណីប្រើពិត ក្នុងមួយ location។",
      ],
      [
        "Align with the application's own limits (PHP `upload_max_filesize` and `post_max_size`, Node body parsers) and with upstream proxies/CDNs: the smallest wins.",
        "ផ្គូផ្គងជាមួយដែនកំណត់របស់កម្មវិធី (PHP `upload_max_filesize` និង `post_max_size` ឧបករណ៍ញែក body របស់ Node) និង proxy/CDN ខាងលើ៖ តូចបំផុតឈ្នះ។",
      ],
      [
        "Make sure `/tmp` or `client_body_temp_path` has enough disk for buffered uploads.",
        "ប្រាកដថា `/tmp` ឬ `client_body_temp_path` មានថាសគ្រប់គ្រាន់សម្រាប់ upload ដែល buffer។",
      ],
    ],
    errors: [
      [
        ["413 Request Entity Too Large", "413 Request Entity Too Large"],
        [
          "The body is larger than `client_max_body_size` (default 1m) in the matching context.",
          "body ធំជាង `client_max_body_size` (លំនាំដើម 1m) ក្នុងបរិបទដែលត្រូវគ្នា។",
        ],
        [
          "Raise it in the `server` or the exact `location`; also check PHP/app limits and any CDN in front (Cloudflare free: 100 MB).",
          "បង្កើនវាក្នុង `server` ឬ `location` ពិតប្រាកដ; ពិនិត្យដែនកំណត់ PHP/កម្មវិធី និង CDN ណាមួយនៅមុខ (Cloudflare ឥតគិតថ្លៃ៖ 100 MB)។",
        ],
      ],
      [
        [
          "414 Request-URI Too Large / 400 Request Header Or Cookie Too Large",
          "414 Request-URI Too Large / 400 Request Header Or Cookie Too Large",
        ],
        [
          "A very long URL, or big cookies/tokens exceeding `large_client_header_buffers`.",
          "URL វែងខ្លាំង ឬ cookie/token ធំលើស `large_client_header_buffers`។",
        ],
        [
          "Raise `large_client_header_buffers 4 16k;` (and fix runaway cookies in the app).",
          "បង្កើន `large_client_header_buffers 4 16k;` (ហើយជួសជុល cookie ដែលលូតលាស់មិនគ្រប់គ្រងក្នុងកម្មវិធី)។",
        ],
      ],
      [
        ["408 Request Timeout during uploads", "408 Request Timeout ពេល upload"],
        [
          "`client_body_timeout` is shorter than the gap between two chunks on a slow link.",
          "`client_body_timeout` ខ្លីជាងចន្លោះរវាងពីរដុំលើតំណយឺត។",
        ],
        ["Raise it on the upload location only.", "បង្កើនវាលើ location upload តែប៉ុណ្ណោះ។"],
      ],
      [
        ["Upload passes nginx but fails later", "upload ឆ្លង nginx ប៉ុន្តែបរាជ័យនៅពេលក្រោយ"],
        ["The backend or a proxy in between has a lower limit.", "backend ឬ proxy រវាងមានដែនកំណត់ទាបជាង។"],
        ["Check the backend's own log and limits.", "ពិនិត្យ log និងដែនកំណត់របស់ backend។"],
      ],
    ],
    security: [
      [
        "`client_max_body_size 0;` allows unlimited bodies and is a denial-of-service risk on public endpoints.",
        "`client_max_body_size 0;` អនុញ្ញាត body គ្មានកំណត់ ហើយជាហានិភ័យ denial-of-service លើ endpoint សាធារណៈ។",
      ],
      [
        "Very large header buffers multiply memory use per connection; keep them modest.",
        "header buffer ធំខ្លាំងគុណការប្រើអង្គចងចាំក្នុងមួយការតភ្ជាប់; រក្សាវាឲ្យមធ្យម។",
      ],
      [
        "Size limits do not validate content: still scan uploads and check file types in the application.",
        "ដែនកំណត់ទំហំមិនផ្ទៀងផ្ទាត់មាតិកាទេ៖ នៅតែស្កេន upload និងពិនិត្យប្រភេទឯកសារក្នុងកម្មវិធី។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Upload below and above the limit", "upload ក្រោម និងលើដែនកំណត់"],
        'head -c 900k /dev/urandom > small.bin; head -c 3m /dev/urandom > big.bin; for f in small.bin big.bin; do curl -s -o /dev/null -w "$f %{http_code}\\n" -X POST --data-binary @$f https://example.com/api; done',
      ],
      [["Error log entry", "កំណត់ត្រា error log"], "sudo grep 'client intended to send too large body' /var/log/nginx/error.log | tail -n 3"],
    ],
    related: [
      "nginx-connection-limit-generator",
      "nginx-rate-limit-generator",
      "nginx-security-hardening-generator",
      "nginx-reverse-proxy-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 22
  buildDoc({
    slug: "nginx-server-version-hiding-generator",
    overview: [
      "Generates the directives that stop nginx and its backends from advertising themselves: `server_tokens off` (or `build`), optional replacement of the `Server` header (with headers-more), removal of `X-Powered-By`, `X-AspNet-Version`, `Via` and similar headers with `proxy_hide_header` / `fastcgi_hide_header`, and custom error pages without the nginx signature.",
      "បង្កើត directive ដែលបញ្ឈប់ nginx និង backend របស់វាមិនឲ្យផ្សព្វផ្សាយខ្លួនឯង៖ `server_tokens off` (ឬ `build`) ការជំនួស header `Server` ជាជម្រើស (ជាមួយ headers-more) ការលុប `X-Powered-By`, `X-AspNet-Version`, `Via` និង header ស្រដៀងគ្នាដោយ `proxy_hide_header` / `fastcgi_hide_header` និងទំព័រកំហុសផ្ទាល់ខ្លួនដែលគ្មានហត្ថលេខា nginx។",
    ],
    purpose: [
      "Showing `nginx/1.18.0` or `PHP/7.4` tells attackers exactly which CVEs to try. Hiding versions is not security by itself, but it raises the cost of automated, version-targeted attacks and removes the easy information leaks scanners report.",
      "ការបង្ហាញ `nginx/1.18.0` ឬ `PHP/7.4` ប្រាប់អ្នកវាយប្រហារយ៉ាងច្បាស់ថាត្រូវសាកល្បង CVE ណា។ ការលាក់កំណែមិនមែនជាសុវត្ថិភាពដោយខ្លួនឯងទេ ប៉ុន្តែវាបង្កើនតម្លៃនៃការវាយប្រហារស្វ័យប្រវត្តិដែលកំណត់គោលដៅតាមកំណែ ហើយដកការលេចព័ត៌មានងាយៗដែល scanner រាយការណ៍។",
    ],
    whenToUse: [
      "On every production server, and whenever a scan reports `SERVER_VERSION`, `X_POWERED_BY` or similar. The Security Headers Scanner shows the result from outside.",
      "លើម៉ាស៊ីនមេ production ទាំងអស់ និងពេល scan រាយការណ៍ `SERVER_VERSION`, `X_POWERED_BY` ឬស្រដៀងគ្នា។ Security Headers Scanner បង្ហាញលទ្ធផលពីខាងក្រៅ។",
    ],
    steps: [
      [
        "Pick `serverTokens`: `off` hides the version (still sends `Server: nginx`), `build` shows the build name instead of the version.",
        "ជ្រើស `serverTokens`៖ `off` លាក់កំណែ (នៅតែផ្ញើ `Server: nginx`) `build` បង្ហាញឈ្មោះ build ជំនួសកំណែ។",
      ],
      [
        "Enable `hideBackend` to strip `X-Powered-By`, `Server`, `X-AspNet-Version`, `X-AspNetMvc-Version` from the backend; add `hideVia` for `Via` and `X-Runtime`.",
        "បើក `hideBackend` ដើម្បីដក `X-Powered-By`, `Server`, `X-AspNet-Version`, `X-AspNetMvc-Version` ពី backend; បន្ថែម `hideVia` សម្រាប់ `Via` និង `X-Runtime`។",
      ],
      [
        "Optionally set a fake `Server` value (needs headers-more) and custom error pages.",
        "ជាជម្រើស កំណត់តម្លៃ `Server` ក្លែង (ត្រូវការ headers-more) និងទំព័រកំហុសផ្ទាល់ខ្លួន។",
      ],
      ["Reload and check headers and an error page.", "reload ហើយពិនិត្យ header និងទំព័រកំហុស។"],
    ],
    options: [
      DOMAIN_OPT("example.com"),
      [
        "serverTokens",
        [
          "`server_tokens` value: `off` (no version in `Server` or error pages), `build` (nginx 1.11.10+: build name only).",
          "តម្លៃ `server_tokens`៖ `off` (គ្មានកំណែក្នុង `Server` ឬទំព័រកំហុស) `build` (nginx 1.11.10+៖ តែឈ្មោះ build)។",
        ],
        "off",
        ["off", "build"],
      ],
      [
        "hideBackend",
        [
          "Adds `proxy_hide_header` for `X-Powered-By`, `Server`, `X-AspNet-Version`, `X-AspNetMvc-Version`, and `fastcgi_hide_header X-Powered-By` for PHP.",
          "បន្ថែម `proxy_hide_header` សម្រាប់ `X-Powered-By`, `Server`, `X-AspNet-Version`, `X-AspNetMvc-Version` និង `fastcgi_hide_header X-Powered-By` សម្រាប់ PHP។",
        ],
        "true",
      ],
      [
        "customErrors",
        [
          "Serves 400/401/403/404 and 5xx from `/error.html` (internal) so the default nginx error page does not reveal the product.",
          "បម្រើ 400/401/403/404 និង 5xx ពី `/error.html` (internal) ដើម្បីឲ្យទំព័រកំហុស nginx លំនាំដើមមិនបង្ហាញផលិតផល។",
        ],
        "true",
      ],
      [
        "fakeServer",
        [
          'Value for `more_set_headers "Server: ..."`; needs the headers-more module (tick `mod_headers_more`), otherwise it is skipped with a note. Empty keeps `Server: nginx`.',
          'តម្លៃសម្រាប់ `more_set_headers "Server: ..."`; ត្រូវការ module headers-more (ធីក `mod_headers_more`) បើមិនដូច្នេះរំលងជាមួយចំណាំ។ ទទេរក្សា `Server: nginx`។',
        ],
        "",
      ],
      ["hideVia", ["Also hides `Via` and `X-Runtime`.", "លាក់ `Via` និង `X-Runtime` ផងដែរ។"], "false"],
      BACKEND_OPT,
      [
        "mod_headers_more",
        [
          "Tick if the headers-more module is installed (`nginx -V` shows it, or `nginx-extras` on Debian).",
          "ធីកបើ module headers-more ត្រូវបានដំឡើង (`nginx -V` បង្ហាញ ឬ `nginx-extras` លើ Debian)។",
        ],
        "false",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["server_tokens", "proxy_hide_header", "fastcgi_hide_header", "more_set_headers", "error_page", "internal"],
    basic: [
      ex(
        ["Hide versions and backend headers", "លាក់កំណែ និង header backend"],
        `server_tokens off;
server {
    listen 80;
    server_name example.com;
    error_page 400 401 403 404 /error.html;
    error_page 500 502 503 504 /error.html;
    location = /error.html {
        root /var/www/errors;
        internal;
    }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_hide_header X-Powered-By;
        proxy_hide_header Server;
        proxy_hide_header X-AspNet-Version;
        proxy_hide_header X-AspNetMvc-Version;
    }
}`,
        { output: "curl -sI https://example.com/ | grep -i -E '^(server|x-powered-by)'\nserver: nginx" },
      ),
    ],
    advanced: [
      ex(
        ["PHP-FPM site that also hides PHP and replaces the Server header", "គេហទំព័រ PHP-FPM ដែលលាក់ PHP ហើយជំនួស header Server ផងដែរ"],
        `server_tokens off;
server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    location / { try_files $uri $uri/ =404; }
    location ~ \\.php$ {
        try_files $uri =404;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        include fastcgi_params;
        fastcgi_hide_header X-Powered-By;
    }
}`,
        {
          description: [
            'Also set `expose_php = Off` in `php.ini`. Replacing the `Server` value (`more_set_headers "Server: web";`) needs the headers-more module; without it `Server: nginx` remains, which is acceptable.',
            'កំណត់ `expose_php = Off` ក្នុង `php.ini` ផងដែរ។ ការជំនួសតម្លៃ `Server` (`more_set_headers "Server: web";`) ត្រូវការ module headers-more; បើគ្មានវា `Server: nginx` នៅដដែល ដែលអាចទទួលយកបាន។',
          ],
        },
      ),
    ],
    useCases: [
      [
        "Closing scanner findings 'nginx version disclosure' and 'X-Powered-By present'.",
        "បិទលទ្ធផល scanner 'nginx version disclosure' និង 'X-Powered-By present'។",
      ],
      ["Hiding the stack behind a reverse proxy.", "លាក់ stack ក្រោយ reverse proxy។"],
    ],
    practices: [
      ["Hiding is cosmetic: keep nginx and the backend patched.", "ការលាក់គឺជាគ្រឿងសម្អាង៖ រក្សា nginx និង backend ដែលបាន patch។"],
      ["`server_tokens off` also removes the version from default error pages.", "`server_tokens off` ក៏ដកកំណែពីទំព័រកំហុសលំនាំដើមដែរ។"],
      [
        "Set `expose_php = Off`, Express `app.disable('x-powered-by')`, ASP.NET `removeServerHeader` in the application too.",
        "កំណត់ `expose_php = Off`, Express `app.disable('x-powered-by')`, ASP.NET `removeServerHeader` ក្នុងកម្មវិធីផងដែរ។",
      ],
    ],
    errors: [
      [
        ["Server header still shows the version", "header Server នៅតែបង្ហាញកំណែ"],
        [
          "`server_tokens off` is in a different `http`/`server` context than the one answering, or a CDN/another proxy adds its own `Server`.",
          "`server_tokens off` ស្ថិតក្នុងបរិបទ `http`/`server` ផ្សេងពីអ្វីដែលឆ្លើយ ឬ CDN/proxy ផ្សេងបន្ថែម `Server` ផ្ទាល់ខ្លួន។",
        ],
        [
          "Put it in `http {}`; check with `curl -sI` against the origin directly and through the CDN.",
          "ដាក់វាក្នុង `http {}`; ពិនិត្យដោយ `curl -sI` ទល់នឹង origin ដោយផ្ទាល់ និងតាម CDN។",
        ],
      ],
      [
        ["unknown directive more_set_headers", "unknown directive more_set_headers"],
        ["The headers-more module is not loaded.", "module headers-more មិនត្រូវបានផ្ទុក។"],
        [
          "Install `nginx-extras` / `libnginx-mod-http-headers-more-filter` and `load_module` it, or drop the directive.",
          "ដំឡើង `nginx-extras` / `libnginx-mod-http-headers-more-filter` ហើយ `load_module` វា ឬលុប directive។",
        ],
      ],
      [
        ["Error page shows the nginx signature", "ទំព័រកំហុសបង្ហាញហត្ថលេខា nginx"],
        [
          "`error_page` is missing for that status, or the error comes from the proxied backend.",
          "`error_page` បាត់សម្រាប់ status នោះ ឬកំហុសមកពី backend ដែលជា proxy។",
        ],
        [
          "Add the status to `error_page`; use `proxy_intercept_errors on;` to replace backend error pages.",
          "បន្ថែម status ទៅ `error_page`; ប្រើ `proxy_intercept_errors on;` ដើម្បីជំនួសទំព័រកំហុស backend។",
        ],
      ],
    ],
    security: [
      [
        "Version hiding does not stop attackers who fingerprint behaviour; it removes only the easiest signal.",
        "ការលាក់កំណែមិនបញ្ឈប់អ្នកវាយប្រហារដែលសម្គាល់តាមឥរិយាបថទេ; វាដកតែសញ្ញាងាយបំផុត។",
      ],
      [
        "Do not rely on it instead of timely updates: most exploited nginx issues are fixed in point releases.",
        "កុំពឹងលើវាជំនួសការអាប់ដេតទាន់ពេល៖ បញ្ហា nginx ភាគច្រើនដែលត្រូវបានកេងប្រវ័ញ្ចត្រូវបានជួសជុលក្នុងការចេញផ្សាយតូច។",
      ],
    ],
    compat: [
      [
        "server_tokens build",
        [
          "nginx 1.11.10+ (open source). `server_tokens` also accepts a variable in nginx Plus (R?) / 1.9.13+ for custom text.",
          "nginx 1.11.10+ (open source)។ `server_tokens` ក៏ទទួលអថេរក្នុង nginx Plus / 1.9.13+ សម្រាប់អត្ថបទផ្ទាល់ខ្លួន។",
        ],
      ],
      [
        "headers-more",
        [
          "Third-party module (OpenResty `headers-more-nginx-module`); in Debian/Ubuntu `libnginx-mod-http-headers-more-filter`.",
          "module ភាគីទីបី (OpenResty `headers-more-nginx-module`); ក្នុង Debian/Ubuntu `libnginx-mod-http-headers-more-filter`។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [["Headers from outside", "header ពីខាងក្រៅ"], "curl -sI https://example.com/ | grep -iE '^(server|x-powered-by|via|x-aspnet)'"],
      [["An error page", "ទំព័រកំហុស"], "curl -s https://example.com/does-not-exist | head -n 5"],
      [
        ["Is headers-more built or loaded?", "តើ headers-more ត្រូវបាន build ឬផ្ទុក?"],
        "nginx -V 2>&1 | tr ' ' '\\n' | grep -i headers; ls /etc/nginx/modules-enabled/ 2>/dev/null",
      ],
    ],
    related: [
      "nginx-security-headers-scanner",
      "nginx-security-headers-generator",
      "nginx-security-hardening-generator",
      "nginx-reverse-proxy-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 23
  buildDoc({
    slug: "nginx-security-hardening-generator",
    overview: [
      "Produces a complete hardened nginx configuration at one of three levels (basic, strict, paranoid): TLS with the Mozilla profile, HSTS, a full set of security headers, `server_tokens off`, client timeouts and size limits, request and connection limits, a catch-all server that drops unknown hosts, a method allow-list, hidden-file and backup-file blocks, and no directory listing.",
      "ផលិតការកំណត់ nginx ដែលបានពង្រឹងពេញលេញនៅកម្រិតមួយក្នុងបី (basic, strict, paranoid)៖ TLS ជាមួយ profile Mozilla HSTS សំណុំ security header ពេញលេញ `server_tokens off` timeout និងដែនកំណត់ទំហំអតិថិជន ដែនកំណត់សំណើ និងការតភ្ជាប់ server ចាប់ទាំងអស់ដែលទម្លាក់ host មិនស្គាល់ allow-list method ការរារាំងឯកសារលាក់ និង backup និងគ្មានការរាយឈ្មោះថត។",
    ],
    purpose: [
      "A safe baseline in one step, so a new server starts from a sound configuration instead of copy-pasted snippets. It combines what the single-purpose Security generators do separately.",
      "មូលដ្ឋានសុវត្ថិភាពក្នុងជំហានតែមួយ ដើម្បីឲ្យម៉ាស៊ីនមេថ្មីចាប់ផ្ដើមពីការកំណត់ដ៏ល្អជំនួសឲ្យ snippet ចម្លងបិទភ្ជាប់។ វារួមបញ្ចូលអ្វីដែល Security generator មួយគោលបំណងធ្វើដោយឡែក។",
    ],
    whenToUse: [
      "When provisioning a new site, after a security review, or as the starting template of your own `nginx.conf`. Check the result with the Security Config Analyzer and the Security Headers Scanner.",
      "ពេលរៀបចំគេហទំព័រថ្មី បន្ទាប់ពីការពិនិត្យសុវត្ថិភាព ឬជាគំរូចាប់ផ្ដើមនៃ `nginx.conf` ផ្ទាល់ខ្លួន។ ពិនិត្យលទ្ធផលដោយ Security Config Analyzer និង Security Headers Scanner។",
    ],
    steps: [
      [
        "Choose the level: `basic` (safe for any site), `strict` (recommended), `paranoid` (very tight CSP, TLS 1.3 only, 2 MB bodies, GET/HEAD/POST only - may break old clients and embeds).",
        "ជ្រើសកម្រិត៖ `basic` (សុវត្ថិភាពសម្រាប់គេហទំព័រណាក៏បាន) `strict` (ណែនាំ) `paranoid` (CSP តឹងខ្លាំង TLS 1.3 តែប៉ុណ្ណោះ body 2 MB GET/HEAD/POST តែប៉ុណ្ណោះ - អាចបំបែកអតិថិជនចាស់ និង embed)។",
      ],
      [
        "Set the domains, certificate paths and the TLS options; enable rate limiting and the catch-all server as needed.",
        "កំណត់ដែន ផ្លូវ certificate និងជម្រើស TLS; បើក rate limiting និង server ចាប់ទាំងអស់តាមត្រូវការ។",
      ],
      [
        "Copy the output (it uses `http`, `server` blocks to merge into your files), run `nginx -t`, then scan.",
        "ចម្លងលទ្ធផល (វាប្រើប្លុក `http`, `server` ដើម្បីបញ្ចូលក្នុងឯកសាររបស់អ្នក) រត់ `nginx -t` បន្ទាប់មកស្កេន។",
      ],
      [
        "Walk through the notes; relax only the specific setting that breaks a legitimate feature.",
        "មើលចំណាំ; បន្ធូរតែការកំណត់ជាក់លាក់ដែលបំបែកលក្ខណៈស្របច្បាប់។",
      ],
    ],
    options: [
      DOMAIN_OPT("example.com www.example.com"),
      [
        "level",
        [
          "`basic`: version hidden, timeouts, headers, hidden-file blocks. `strict`: adds CSP, connection limit, buffers, symlink and slash protection, OCSP stapling. `paranoid`: modern TLS only, preload HSTS, `default-src 'none'` CSP, DENY framing, COOP/CORP, 2 MB bodies, no PUT/PATCH/DELETE/OPTIONS.",
          "`basic`៖ លាក់កំណែ timeout header ការរារាំងឯកសារលាក់។ `strict`៖ បន្ថែម CSP ដែនកំណត់ការតភ្ជាប់ buffer ការការពារ symlink និង slash OCSP stapling។ `paranoid`៖ TLS ទំនើបតែប៉ុណ្ណោះ preload HSTS CSP `default-src 'none'` DENY framing COOP/CORP body 2 MB គ្មាន PUT/PATCH/DELETE/OPTIONS។",
        ],
        "strict",
        ["basic", "strict", "paranoid"],
      ],
      [
        "rateLimit",
        [
          "`limit_req_zone ... zone=perip:10m rate=20r/s` in `http` and `limit_req zone=perip burst=40 nodelay;` in the server.",
          "`limit_req_zone ... zone=perip:10m rate=20r/s` ក្នុង `http` និង `limit_req zone=perip burst=40 nodelay;` ក្នុង server។",
        ],
        "true",
      ],
      [
        "catchAll",
        [
          "Adds default servers: `listen 80 default_server; server_name _; return 444;` and, with TLS on nginx 1.19.4+, `listen 443 ssl default_server; ssl_reject_handshake on;`. Requests with an unknown `Host` get no answer.",
          "បន្ថែម default server៖ `listen 80 default_server; server_name _; return 444;` និងជាមួយ TLS លើ nginx 1.19.4+ `listen 443 ssl default_server; ssl_reject_handshake on;`។ សំណើដែលមាន `Host` មិនស្គាល់មិនទទួលចម្លើយ។",
        ],
        "true",
      ],
      BACKEND_OPT,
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
      "mod_headers_more",
    ],
    directives: [
      "server_tokens",
      "client_max_body_size",
      "client_body_timeout",
      "client_header_timeout",
      "send_timeout",
      "keepalive_timeout",
      "reset_timedout_connection",
      "large_client_header_buffers",
      "client_body_buffer_size",
      "limit_req_zone",
      "limit_req",
      "limit_conn_zone",
      "limit_conn",
      "ssl_reject_handshake",
      "map",
      "if",
      "autoindex",
      "merge_slashes",
      "disable_symlinks",
      "deny",
      "add_header",
    ],
    basic: [
      ex(
        ["The foundations: limits, default server, method map", "មូលដ្ឋាន៖ ដែនកំណត់ default server map method"],
        `server_tokens off;
client_max_body_size 10m;
client_body_timeout 12s;
client_header_timeout 12s;
send_timeout 10s;
keepalive_timeout 15s;
reset_timedout_connection on;
large_client_header_buffers 4 8k;
client_body_buffer_size 16k;
limit_req_zone $binary_remote_addr zone=perip:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=connip:10m;

server {
    listen 80 default_server;
    server_name _;
    return 444;
}
map $request_method $bad_method {
    default 1;
    GET 0;
    HEAD 0;
    POST 0;
    PUT 0;
    PATCH 0;
    DELETE 0;
    OPTIONS 0;
}
server {
    listen 80;
    server_name example.com www.example.com;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    if ($bad_method) { return 405; }
    limit_req zone=perip burst=40 nodelay;
    limit_conn connip 30;
    autoindex off;
    merge_slashes on;
    disable_symlinks if_not_owner;
    location ~ /\\.(?!well-known) { deny all; }
    location ~* \\.(?:bak|old|orig|sql|log|ini|conf|env|yml|lock|swp)$|~$ { deny all; }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "Excerpt of the non-TLS part. The tool also writes the TLS server (port 443), HSTS, CSP and the HTTP to HTTPS redirect from your options.",
            "ដកស្រង់ផ្នែកដែលមិនមែន TLS។ ឧបករណ៍ក៏សរសេរ server TLS (port 443) HSTS CSP និង redirect HTTP ទៅ HTTPS តាមជម្រើសរបស់អ្នក។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Test that the default server drops unknown hosts", "សាកល្បងថា default server ទម្លាក់ host មិនស្គាល់"],
        `# nothing to paste: commands to run against your server
curl -sI -H 'Host: not-my-site.example' http://127.0.0.1/ ; echo "exit=$?"
curl -sI --resolve example.com:443:127.0.0.1 https://example.com/ | head -n 12`,
        {
          lang: "bash",
          output:
            "curl: (52) Empty reply from server        (unknown host dropped with 444)\nHTTP/2 200\nstrict-transport-security: max-age=63072000; includeSubDomains\nx-frame-options: SAMEORIGIN\nx-content-type-options: nosniff",
        },
      ),
    ],
    useCases: [
      ["New VPS or container: a secure starting point in minutes.", "VPS ឬ container ថ្មី៖ ចំណុចចាប់ផ្ដើមសុវត្ថិភាពក្នុងប៉ុន្មាននាទី។"],
      ["Passing a baseline hardening checklist (CIS-style).", "ជាប់បញ្ជីពិនិត្យការពង្រឹងមូលដ្ឋាន (ស្ទីល CIS)។"],
      ["Comparing your own config with a clean reference.", "ប្រៀបធៀបការកំណត់ផ្ទាល់ខ្លួនរបស់អ្នកជាមួយឯកសារយោងស្អាត។"],
    ],
    practices: [
      [
        "Start with `strict`; move to `paranoid` only for sites whose clients you control.",
        "ចាប់ផ្ដើមជាមួយ `strict`; ទៅ `paranoid` តែសម្រាប់គេហទំព័រដែលអ្នកគ្រប់គ្រងអតិថិជន។",
      ],
      [
        "Apply `limit_req` and `limit_conn` per location where you know the real traffic; global numbers are a floor, not a tuned value.",
        "អនុវត្ត `limit_req` និង `limit_conn` ក្នុងមួយ location ដែលអ្នកដឹងចរាចរណ៍ពិត; លេខសកលជាកម្រិតទាប មិនមែនតម្លៃដែលបានកែសម្រួលទេ។",
      ],
      [
        "Keep the OS, nginx and OpenSSL updated; configuration alone cannot fix vulnerable binaries.",
        "រក្សា OS, nginx និង OpenSSL ឲ្យទាន់សម័យ; ការកំណត់ម្នាក់ឯងមិនអាចជួសជុល binary ងាយរងគ្រោះទេ។",
      ],
      [
        "Run nginx workers as an unprivileged user; keep private keys `0600` owned by root.",
        "រត់ worker nginx ជាអ្នកប្រើគ្មានសិទ្ធិ; រក្សា private key `0600` ជាកម្មសិទ្ធិ root។",
      ],
    ],
    errors: [
      [
        ["Legitimate clients get 444 / empty reply", "អតិថិជនស្របច្បាប់ទទួល 444 / ចម្លើយទទេ"],
        [
          "The request's `Host` does not match any `server_name` (new domain, IP access, health checks by IP).",
          "`Host` របស់សំណើមិនត្រូវ `server_name` ណាមួយ (ដែនថ្មី ការចូលតាម IP health check តាម IP)។",
        ],
        [
          "Add the name to `server_name`, or give health checks the right `Host` header.",
          "បន្ថែមឈ្មោះទៅ `server_name` ឬឲ្យ health check មាន header `Host` ត្រឹមត្រូវ។",
        ],
      ],
      [
        ["PUT/DELETE requests get 405 in paranoid", "សំណើ PUT/DELETE ទទួល 405 ក្នុង paranoid"],
        ["The paranoid level allows only GET, HEAD and POST.", "កម្រិត paranoid អនុញ្ញាតតែ GET, HEAD និង POST។"],
        ["Use `strict`, or add the verbs to the `map $request_method`.", "ប្រើ `strict` ឬបន្ថែម verb ទៅ `map $request_method`។"],
      ],
      [
        ["unknown directive 'ssl_reject_handshake'", "unknown directive 'ssl_reject_handshake'"],
        ["nginx older than 1.19.4.", "nginx ចាស់ជាង 1.19.4។"],
        [
          "Upgrade, or the tool leaves the HTTPS catch-all out when the target version is older (see the note).",
          "អាប់គ្រេដ ឬឧបករណ៍ទុកចោល catch-all HTTPS ពេលកំណែគោលដៅចាស់ជាង (មើលចំណាំ)។",
        ],
      ],
      [
        ["ERR_SSL / users cannot load the site after paranoid", "ERR_SSL / អ្នកប្រើមិនអាចផ្ទុកគេហទំព័របន្ទាប់ពី paranoid"],
        [
          "TLS 1.3-only excludes older clients; strict CSP blocks inline scripts.",
          "TLS 1.3 តែប៉ុណ្ណោះ មិនរាប់បញ្ចូលអតិថិជនចាស់; CSP តឹងរ៉ឹងរារាំង script ក្នុងបន្ទាត់។",
        ],
        ["Go back to `strict`, or relax CSP in the specific places.", "ត្រឡប់ទៅ `strict` ឬបន្ធូរ CSP នៅកន្លែងជាក់លាក់។"],
      ],
    ],
    security: [
      [
        "Hardening reduces exposure; it is not a guarantee. Combine it with updates, least-privilege file permissions, a firewall (only 80/443 open), fail2ban or WAF rules and monitoring.",
        "ការពង្រឹងកាត់បន្ថយការបង្ហាញ; វាមិនមែនជាការធានាទេ។ ផ្សំវាជាមួយការអាប់ដេត permission ឯកសារសិទ្ធិតិចបំផុត firewall (បើកតែ 80/443) fail2ban ឬច្បាប់ WAF និងការត្រួតពិនិត្យ។",
      ],
      [
        "Review each rule before production: copy-pasting a 'hardened' file you do not understand can create outages.",
        "ពិនិត្យច្បាប់នីមួយៗមុន production៖ ការចម្លងបិទភ្ជាប់ឯកសារ 'ដែលបានពង្រឹង' ដែលអ្នកមិនយល់អាចបង្កការដាច់។",
      ],
    ],
    checkConfig: true,
    verify: [
      [["Syntax and effective configuration", "syntax និងការកំណត់ពិត"], "sudo nginx -t && sudo nginx -T | head -n 80"],
      [
        ["Headers and methods from outside", "header និង method ពីខាងក្រៅ"],
        "curl -sI https://example.com/ | grep -iE 'strict|x-frame|x-content|referrer|server'; curl -s -o /dev/null -w '%{http_code}\\n' -X TRACE https://example.com/",
      ],
      [
        ["TLS grade", "ថ្នាក់ TLS"],
        "openssl s_client -connect example.com:443 -servername example.com -tls1_2 </dev/null 2>&1 | grep -E 'Protocol|Cipher'",
      ],
    ],
    related: [
      "nginx-security-config-analyzer",
      "nginx-security-headers-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-rate-limit-generator",
      "nginx-connection-limit-generator",
      "nginx-server-version-hiding-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 24
  buildDoc({
    slug: "nginx-mutual-tls-config-generator",
    overview: [
      "Generates a mutual TLS (client certificate) server: `ssl_client_certificate` (the CA that signs client certificates), `ssl_verify_client on | optional | optional_no_ca`, `ssl_verify_depth`, optional CRL (`ssl_crl`) and OCSP (`ssl_ocsp`) revocation checks, friendly error pages for failures (495/496/497) and client certificate details passed to the backend (`X-SSL-Client-Verify`, `-DN`, `-Issuer`, `-Serial`, `-Fingerprint`).",
      "បង្កើតម៉ាស៊ីនមេ mutual TLS (client certificate)៖ `ssl_client_certificate` (CA ដែលចុះហត្ថលេខា client certificate) `ssl_verify_client on | optional | optional_no_ca` `ssl_verify_depth` ការពិនិត្យលុបចោល CRL (`ssl_crl`) និង OCSP (`ssl_ocsp`) ជាជម្រើស ទំព័រកំហុសដែលងាយយល់សម្រាប់ការបរាជ័យ (495/496/497) និងព័ត៌មាន client certificate ដែលបញ្ជូនទៅ backend (`X-SSL-Client-Verify`, `-DN`, `-Issuer`, `-Serial`, `-Fingerprint`)។",
    ],
    purpose: [
      "mTLS proves WHO the client is with a certificate instead of a password: ideal for service-to-service APIs, admin panels, IoT and zero-trust access. Only holders of a certificate signed by your CA can even complete the TLS handshake (in `on` mode).",
      "mTLS បញ្ជាក់ថាអតិថិជនជានរណា ដោយ certificate ជំនួសពាក្យសម្ងាត់៖ ល្អសម្រាប់ API service-to-service panel admin IoT និងការចូលប្រើ zero-trust។ មានតែអ្នកកាន់ certificate ដែលចុះហត្ថលេខាដោយ CA របស់អ្នកទេដែលអាចបញ្ចប់ TLS handshake (ក្នុងរបៀប `on`)។",
    ],
    whenToUse: [
      "For internal APIs, B2B integrations and admin tools. For passwords see Basic Authentication; for network ranges see IP Allow/Deny. For the server certificate itself use the SSL/TLS Config Generator.",
      "សម្រាប់ API ខាងក្នុង ការ integration B2B និងឧបករណ៍ admin។ សម្រាប់ពាក្យសម្ងាត់ មើល Basic Authentication; សម្រាប់ជួរបណ្ដាញ មើល IP Allow/Deny។ សម្រាប់ certificate ម៉ាស៊ីនមេខ្លួនឯង ប្រើ SSL/TLS Config Generator។",
    ],
    steps: [
      [
        "Create or choose a private CA, issue client certificates (e.g. with `openssl` or `step-ca`) and put the CA certificate on the server (`caPath`).",
        "បង្កើត ឬជ្រើស CA ឯកជន ចេញ client certificate (ឧទាហរណ៍ដោយ `openssl` ឬ `step-ca`) ហើយដាក់ certificate CA លើម៉ាស៊ីនមេ (`caPath`)។",
      ],
      [
        "Choose `verify`: `on` rejects clients without a valid certificate; `optional` lets you decide per location (see `protectedPath`); `optional_no_ca` accepts any certificate and expects the application to check it.",
        "ជ្រើស `verify`៖ `on` បដិសេធអតិថិជនដែលគ្មាន certificate ត្រឹមត្រូវ; `optional` ឲ្យអ្នកសម្រេចក្នុងមួយ location (មើល `protectedPath`); `optional_no_ca` ទទួល certificate ណាក៏បាន ហើយរំពឹងថាកម្មវិធីពិនិត្យវា។",
      ],
      [
        "Set the verification `depth` (2 for root + intermediate), and a CRL or OCSP if you need revocation.",
        "កំណត់ `depth` ផ្ទៀងផ្ទាត់ (2 សម្រាប់ root + intermediate) និង CRL ឬ OCSP បើអ្នកត្រូវការលុបចោល។",
      ],
      [
        "Deploy, then test with `curl --cert --key` and without a certificate.",
        "deploy បន្ទាប់មកសាកល្បងដោយ `curl --cert --key` និងដោយគ្មាន certificate។",
      ],
    ],
    options: [
      DOMAIN_OPT("mtls.example.com"),
      [
        "certPath",
        ["`ssl_certificate`: the SERVER's certificate chain.", "`ssl_certificate`៖ chain certificate របស់ម៉ាស៊ីនមេ។"],
        "/etc/nginx/ssl/server.crt",
      ],
      [
        "keyPath",
        ["`ssl_certificate_key`: the server's private key.", "`ssl_certificate_key`៖ private key របស់ម៉ាស៊ីនមេ។"],
        "/etc/nginx/ssl/server.key",
      ],
      [
        "caPath",
        [
          "`ssl_client_certificate`: PEM file with the CA(s) that sign client certificates. The CA names are also sent to clients as hints.",
          "`ssl_client_certificate`៖ ឯកសារ PEM ជាមួយ CA ដែលចុះហត្ថលេខា client certificate។ ឈ្មោះ CA ក៏ត្រូវបានផ្ញើទៅអតិថិជនជាតម្រុយ។",
        ],
        "/etc/nginx/ssl/client-ca.crt",
      ],
      [
        "verify",
        [
          "`on`: certificate required; `optional`: requested, checked if sent; `optional_no_ca`: requested but the CA chain is not verified by nginx.",
          "`on`៖ ត្រូវការ certificate; `optional`៖ ស្នើសុំ ពិនិត្យបើបានផ្ញើ; `optional_no_ca`៖ ស្នើសុំ ប៉ុន្តែ nginx មិនផ្ទៀងផ្ទាត់ chain CA។",
        ],
        "on",
        ["on", "optional", "optional_no_ca"],
      ],
      [
        "depth",
        [
          "`ssl_verify_depth` 1-10: maximum certificates in the client chain (default of nginx is 1).",
          "`ssl_verify_depth` 1-10៖ certificate អតិបរមាក្នុង chain អតិថិជន (លំនាំដើមរបស់ nginx គឺ 1)។",
        ],
        "2",
      ],
      [
        "crlPath",
        ["`ssl_crl`: PEM file with revocation lists for the CAs; empty = none.", "`ssl_crl`៖ ឯកសារ PEM ជាមួយបញ្ជីលុបចោលសម្រាប់ CA; ទទេ = គ្មាន។"],
        "",
      ],
      [
        "ocsp",
        [
          "`ssl_ocsp on;` with a `resolver`: checks client certificates against their OCSP responder (nginx 1.19.0+).",
          "`ssl_ocsp on;` ជាមួយ `resolver`៖ ពិនិត្យ client certificate នឹង OCSP responder របស់វា (nginx 1.19.0+)។",
        ],
        "false",
      ],
      [
        "passHeaders",
        [
          "Sends `X-SSL-Client-Verify`, `-DN`, `-Issuer`, `-Serial`, `-Fingerprint` to the backend via `proxy_set_header` (the backend must trust only nginx for these).",
          "ផ្ញើ `X-SSL-Client-Verify`, `-DN`, `-Issuer`, `-Serial`, `-Fingerprint` ទៅ backend តាម `proxy_set_header` (backend ត្រូវតែទុកចិត្តតែ nginx សម្រាប់ទាំងនេះ)។",
        ],
        "true",
      ],
      [
        "protectedPath",
        [
          "With `optional` modes: this path returns 496 unless `$ssl_client_verify` is `SUCCESS`.",
          "ជាមួយរបៀប `optional`៖ ផ្លូវនេះត្រឡប់ 496 លុះត្រាតែ `$ssl_client_verify` ជា `SUCCESS`។",
        ],
        "/secure/",
      ],
      BACKEND_OPT,
    ],
    common: ["nginxVersion", "edition", "output", "http2"],
    directives: [
      "ssl_client_certificate",
      "ssl_verify_client",
      "ssl_verify_depth",
      "ssl_crl",
      "ssl_ocsp",
      "resolver",
      "error_page",
      "internal",
      "proxy_set_header",
      "if",
      "return",
      "ssl_certificate",
      "ssl_certificate_key",
    ],
    basic: [
      ex(
        ["Client certificate required for the whole server", "ត្រូវការ client certificate សម្រាប់ server ទាំងមូល"],
        `server {
    listen 443 ssl;
    http2 on;
    server_name mtls.example.com;
    ssl_certificate     /etc/nginx/ssl/server.crt;
    ssl_certificate_key /etc/nginx/ssl/server.key;

    ssl_client_certificate /etc/nginx/ssl/client-ca.crt;
    ssl_verify_client on;
    ssl_verify_depth 2;

    error_page 495 496 497 /cert-error;
    location = /cert-error {
        internal;
        default_type text/plain;
        return 403 "A valid client certificate is required.\\n";
    }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header X-SSL-Client-Verify $ssl_client_verify;
        proxy_set_header X-SSL-Client-DN $ssl_client_s_dn;
        proxy_set_header X-SSL-Client-Serial $ssl_client_serial;
    }
}`,
        {
          output:
            "curl --cert client.crt --key client.key https://mtls.example.com/  -> 200\ncurl https://mtls.example.com/  -> 400 No required SSL certificate was sent (handshake ok, nginx rejects)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Optional certificates, required only on /secure/", "certificate ជាជម្រើស តម្រូវតែលើ /secure/"],
        `server {
    listen 443 ssl;
    http2 on;
    server_name mtls.example.com;
    ssl_certificate     /etc/nginx/ssl/server.crt;
    ssl_certificate_key /etc/nginx/ssl/server.key;
    ssl_client_certificate /etc/nginx/ssl/client-ca.crt;
    ssl_verify_client optional;
    ssl_verify_depth 2;
    ssl_crl /etc/nginx/ssl/client-ca.crl;

    error_page 495 496 497 /cert-error;
    location = /cert-error {
        internal;
        default_type text/plain;
        return 403 "A valid client certificate is required.\\n";
    }
    location /secure/ {
        if ($ssl_client_verify != SUCCESS) { return 496; }
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header X-SSL-Client-DN $ssl_client_s_dn;
    }
    location / { proxy_pass http://127.0.0.1:3000; }
}`,
        {
          description: [
            "`ssl_crl` must contain a current CRL for every CA in the chain or verification fails with `unable to get certificate CRL`; refresh it with a cron job and `nginx -s reload`. Status codes: 495 invalid certificate, 496 none presented, 497 plain HTTP sent to the HTTPS port.",
            "`ssl_crl` ត្រូវតែមាន CRL បច្ចុប្បន្នសម្រាប់ CA នីមួយៗក្នុង chain បើមិនដូច្នេះទេការផ្ទៀងផ្ទាត់បរាជ័យជាមួយ `unable to get certificate CRL`; ធ្វើឲ្យវាថ្មីដោយ cron job និង `nginx -s reload`។ កូដ status៖ 495 certificate មិនត្រឹមត្រូវ 496 មិនបានបង្ហាញ 497 HTTP ធម្មតាផ្ញើទៅ port HTTPS។",
          ],
        },
      ),
    ],
    useCases: [
      ["Internal microservices and service mesh edges.", "microservice ខាងក្នុង និង edge នៃ service mesh។"],
      ["Partner APIs identified by certificate.", "API ដៃគូដែលកំណត់អត្តសញ្ញាណដោយ certificate។"],
      ["Admin tools reachable only from company-managed laptops.", "ឧបករណ៍ admin ដែលចូលដល់បានតែពីកុំព្យូទ័រយួរដៃដែលក្រុមហ៊ុនគ្រប់គ្រង។"],
    ],
    practices: [
      [
        "Use a dedicated private CA for client certificates: never trust a public CA, or anyone with a certificate from it can connect.",
        "ប្រើ CA ឯកជនពិសេសសម្រាប់ client certificate៖ កុំទុកចិត្ត CA សាធារណៈ បើមិនដូច្នេះអ្នកណាមានវិញ្ញាបនបត្រពីវាអាចតភ្ជាប់។",
      ],
      ["Issue short-lived client certificates and automate renewal.", "ចេញ client certificate អាយុខ្លី ហើយធ្វើស្វ័យប្រវត្តិការបន្តប័ណ្ណ។"],
      [
        "The backend must accept the `X-SSL-Client-*` headers only from nginx (bind it to localhost or a private network).",
        "backend ត្រូវទទួល header `X-SSL-Client-*` តែពី nginx (ចងវាទៅ localhost ឬបណ្ដាញឯកជន)។",
      ],
      [
        "Decide the revocation story up front: CRL refresh job, short lifetimes or OCSP.",
        "សម្រេចរឿងលុបចោលជាមុន៖ job ធ្វើ CRL ឲ្យថ្មី អាយុកាលខ្លី ឬ OCSP។",
      ],
    ],
    errors: [
      [
        ["400 Bad Request: No required SSL certificate was sent", "400 Bad Request: No required SSL certificate was sent"],
        ["The client sent no certificate while `ssl_verify_client on`.", "អតិថិជនមិនបានផ្ញើ certificate ខណៈ `ssl_verify_client on`។"],
        [
          "Pass `--cert`/`--key` to curl, or install the certificate in the browser or client.",
          "បញ្ជូន `--cert`/`--key` ទៅ curl ឬដំឡើង certificate ក្នុង browser ឬអតិថិជន។",
        ],
      ],
      [
        [
          "400 The SSL certificate error / client SSL certificate verify error: (20:unable to get local issuer certificate)",
          "400 The SSL certificate error / client SSL certificate verify error: (20:unable to get local issuer certificate)",
        ],
        [
          "The CA file lacks the issuing (intermediate) CA, or `ssl_verify_depth` is too small.",
          "ឯកសារ CA ខ្វះ CA ចេញ (intermediate) ឬ `ssl_verify_depth` តូចពេក។",
        ],
        [
          "Put root and intermediates in `ssl_client_certificate` and raise the depth.",
          "ដាក់ root និង intermediate ក្នុង `ssl_client_certificate` ហើយបង្កើន depth។",
        ],
      ],
      [
        ["browser asks for no certificate", "browser មិនសួរ certificate"],
        [
          "The CA subject names are not sent, or the browser has no certificate matching them.",
          "ឈ្មោះ subject CA មិនត្រូវបានផ្ញើ ឬ browser គ្មាន certificate ដែលត្រូវនឹងពួកវា។",
        ],
        [
          "Import the client certificate (PKCS#12) into the browser/OS store; check `ssl_client_certificate` contains the right CA.",
          "នាំចូល client certificate (PKCS#12) ទៅកន្លែងផ្ទុក browser/OS; ពិនិត្យ `ssl_client_certificate` មាន CA ត្រឹមត្រូវ។",
        ],
      ],
      [
        ["unable to get certificate CRL", "unable to get certificate CRL"],
        ["`ssl_crl` lacks a CRL for one CA in the chain, or it expired.", "`ssl_crl` ខ្វះ CRL សម្រាប់ CA មួយក្នុង chain ឬវាផុតកំណត់។"],
        ["Add current CRLs for every CA and reload on refresh.", "បន្ថែម CRL បច្ចុប្បន្នសម្រាប់ CA ទាំងអស់ ហើយ reload ពេលធ្វើឲ្យថ្មី។"],
      ],
    ],
    security: [
      [
        "`optional_no_ca` does NOT verify the chain: the application must validate `$ssl_client_cert`/fingerprint itself, otherwise anyone can present a self-made certificate.",
        "`optional_no_ca` មិនផ្ទៀងផ្ទាត់ chain ទេ៖ កម្មវិធីត្រូវតែផ្ទៀងផ្ទាត់ `$ssl_client_cert`/fingerprint ដោយខ្លួនឯង បើមិនដូច្នេះអ្នកណាក៏អាចបង្ហាញ certificate ដែលបង្កើតខ្លួនឯង។",
      ],
      [
        "Protect the CA private key offline; whoever holds it can mint access.",
        "ការពារ private key របស់ CA ក្រៅអ៊ីនធឺណិត; អ្នកដែលកាន់វាអាចបង្កើតសិទ្ធិចូលប្រើ។",
      ],
      [
        "Never forward `X-SSL-Client-*` headers from the client request: nginx overwrites them with `proxy_set_header`, so keep that in every location that proxies.",
        "កុំបញ្ជូន header `X-SSL-Client-*` ពីសំណើអតិថិជនបន្ត៖ nginx សរសេរពីលើវាដោយ `proxy_set_header` ដូច្នេះរក្សានោះក្នុងគ្រប់ location ដែល proxy។",
      ],
    ],
    compat: [
      [
        "ssl_ocsp",
        [
          "nginx 1.19.0+, requires a `resolver` and an OCSP responder URL in the client certificates.",
          "nginx 1.19.0+ ត្រូវការ `resolver` និង URL OCSP responder ក្នុង client certificate។",
        ],
      ],
      [
        "$ssl_client_* variables",
        [
          "Available with `ngx_http_ssl_module`; `$ssl_client_escaped_cert` (1.13.5+) gives the full certificate for the backend.",
          "មានជាមួយ `ngx_http_ssl_module`; `$ssl_client_escaped_cert` (1.13.5+) ផ្ដល់ certificate ពេញសម្រាប់ backend។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Make a test CA and client certificate", "បង្កើត CA សាកល្បង និង client certificate"],
        "openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out client-ca.crt -subj '/CN=Test Client CA' -days 365 && openssl req -newkey rsa:2048 -nodes -keyout client.key -out client.csr -subj '/CN=alice' && openssl x509 -req -in client.csr -CA client-ca.crt -CAkey ca.key -CAcreateserial -out client.crt -days 30",
      ],
      [
        ["With and without a certificate", "មាន និងគ្មាន certificate"],
        "curl -s -o /dev/null -w '%{http_code}\\n' --cert client.crt --key client.key https://mtls.example.com/; curl -s -o /dev/null -w '%{http_code}\\n' https://mtls.example.com/",
      ],
      [
        ["Handshake details", "ព័ត៌មានលម្អិត handshake"],
        "openssl s_client -connect mtls.example.com:443 -servername mtls.example.com -cert client.crt -key client.key </dev/null 2>&1 | grep -E 'Verify|Verification|Acceptable client certificate CA names'",
      ],
    ],
    related: [
      "nginx-ssl-tls-config-generator",
      "nginx-ssl-certificate-checker",
      "nginx-basic-authentication-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-grpc-proxy-generator",
    ],
  }),
];
