/* Documentation of the Performance group (14 tools): caches, compression, buffers, timeouts, keep-alive, worker calculators, uploads, HTTP/2, HTTP/3, analyzer. */
import type { ToolDoc } from "../types";
import { buildDoc, ex, type DocSpec } from "./shared/build";
import "./shared/directives-docs-b2";

const NGINX_ORG = "https://nginx.org/en/docs/";

const specs: DocSpec[] = [
  // ------------------------------------------------------------------------------------------------------------ proxy cache
  {
    slug: "nginx-proxy-cache-generator",
    overview: [
      "Builds a complete reverse-proxy cache configuration: the `proxy_cache_path` zone on disk, a location that caches the backend responses, validity rules per status code, stale serving, cache lock, background refresh and a bypass for logged-in users. The result is a `conf.d` file that you can test with `nginx -t`.",
      "បង្កើតការកំណត់ reverse-proxy cache ពេញលេញ៖ zone `proxy_cache_path` លើថាស, location ដែល cache ចម្លើយ backend, ច្បាប់រយៈពេលតាម status code, ការផ្តល់ចម្លើយចាស់, cache lock, ការធ្វើឲ្យស្រស់ផ្ទៃខាងក្រោយ និងការរំលង cache សម្រាប់អ្នកប្រើដែលបានចូលគណនី។ លទ្ធផលជាឯកសារ `conf.d` ដែលអាចសាកល្បងដោយ `nginx -t`។",
    ],
    purpose: [
      "A cache in front of a slow or busy application turns repeated requests into disk reads. A page that needs 300 ms in the backend is answered in 1 ms from the cache, and the backend survives traffic peaks. Getting the key, the validity and the bypass rules right by hand is error-prone: a missing bypass leaks one user's page to another.",
      "Cache នៅមុខកម្មវិធីយឺត ឬមមាញឹក ប្តូរសំណើដដែលៗទៅជាការអានថាស។ ទំព័រដែលត្រូវការ 300 ms ក្នុង backend ត្រូវបានឆ្លើយក្នុង 1 ms ពី cache ហើយ backend ទប់ទល់នឹងចំណុចកំពូលចរាចរណ៍។ ការកំណត់ key, រយៈពេល និងច្បាប់រំលងដោយដៃងាយខុស៖ បើខ្វះការរំលង ទំព័ររបស់អ្នកប្រើម្នាក់អាចលេចទៅអ្នកផ្សេង។",
    ],
    whenToUse: [
      "Use it for public, mostly read-only content: marketing pages, blogs, product lists, API GET endpoints that tolerate a few minutes of delay. Do not cache pages that differ per user unless the key contains the user-specific part.",
      "ប្រើសម្រាប់មាតិកាសាធារណៈ ភាគច្រើនអានតែប៉ុណ្ណោះ៖ ទំព័រផ្សព្វផ្សាយ, blog, បញ្ជីផលិតផល, API GET ដែលអាចយឺតបានពីរបីនាទី។ កុំ cache ទំព័រដែលខុសតាមអ្នកប្រើ លុះត្រាតែ key មានផ្នែកជាក់លាក់របស់អ្នកប្រើ។",
    ],
    steps: [
      [
        "Enter the domain and the backend URL, for example `http://127.0.0.1:3000`. Leave the backend empty to cache static files instead.",
        "បញ្ចូលដែននិង URL របស់ backend ឧទាហរណ៍ `http://127.0.0.1:3000`។ ទុកទទេដើម្បី cache ឯកសារ static ជំនួស។",
      ],
      [
        "Choose the cache directory, the zone name, the keys zone size and `maxSize` so the disk cannot fill up.",
        "ជ្រើសថត cache, ឈ្មោះ zone, ទំហំ keys zone និង `maxSize` ដើម្បីកុំឲ្យថាសពេញ។",
      ],
      [
        "Write one validity rule per line, for example `200 301 302 10m` and `404 1m`; use `any 1h` to cache every status.",
        "សរសេរច្បាប់រយៈពេលមួយបន្ទាត់មួយ ឧទាហរណ៍ `200 301 302 10m` និង `404 1m`; ប្រើ `any 1h` ដើម្បី cache គ្រប់ status។",
      ],
      [
        "Tick stale serving, lock, background update and revalidation as needed, and list the cookies that must bypass the cache.",
        "ធីកការផ្តល់ចម្លើយចាស់, lock, background update និង revalidation តាមត្រូវការ ហើយបញ្ជាក់ cookie ដែលត្រូវរំលង cache។",
      ],
      [
        "Copy the output to `/etc/nginx/conf.d/proxy-cache.conf`, make the cache directory writable by the worker user, run `nginx -t` and reload.",
        "ចម្លងលទ្ធផលទៅ `/etc/nginx/conf.d/proxy-cache.conf` ធ្វើឲ្យថត cache អាចសរសេរបានដោយ worker user ដំណើរការ `nginx -t` រួច reload។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name of the generated server.", "server_name នៃម៉ាស៊ីនមេដែលបានបង្កើត។"], "example.com"],
      [
        "backend",
        [
          "URL of the application, `http://` or `https://`. Empty means static files from `/var/www/html`.",
          "URL នៃកម្មវិធី `http://` ឬ `https://`។ ទទេ មានន័យថាឯកសារ static ពី `/var/www/html`។",
        ],
        "http://127.0.0.1:3000",
      ],
      [
        "cachePath",
        [
          "Directory of the cache (`proxy_cache_path`). The worker user needs write access.",
          "ថតរបស់ cache (`proxy_cache_path`)។ worker user ត្រូវការសិទ្ធិសរសេរ។",
        ],
        "/var/cache/nginx/app",
      ],
      [
        "zoneName",
        ["Name of the shared memory zone; letters, digits and `_` only.", "ឈ្មោះ shared memory zone; តែអក្សរ លេខ និង `_`។"],
        "app_cache",
      ],
      [
        "zoneSize",
        [
          "Size of the keys zone. 1 MB holds about 8000 keys; 10m is about 80000 cached URLs.",
          "ទំហំ keys zone។ 1 MB ផ្ទុកបានប្រហែល 8000 key; 10m ប្រហែល 80000 URL។",
        ],
        "10m",
      ],
      [
        "maxSize",
        [
          "Maximum size of the cache on disk; the cache manager removes the least recently used files above it.",
          "ទំហំអតិបរមារបស់ cache លើថាស; cache manager លុបឯកសារដែលប្រើតិចជាងគេពេលលើស។",
        ],
        "1g",
      ],
      [
        "inactive",
        [
          "Remove entries that were not requested for this long, even if still valid.",
          "លុប entry ដែលមិនត្រូវបានស្នើក្នុងរយៈពេលនេះ ទោះនៅមានសុពលភាពក៏ដោយ។",
        ],
        "60m",
      ],
      [
        "levels",
        [
          "Directory hierarchy below the cache path (`1:2` makes two levels). Avoids millions of files in one folder.",
          "ឋានានុក្រមថតក្រោម cache path (`1:2` បង្កើតពីរកម្រិត)។ ជៀសវាងឯកសារលានក្នុងថតតែមួយ។",
        ],
        "1:2",
      ],
      [
        "validity",
        [
          "One rule per line: statuses then time, or `any time`. Becomes `proxy_cache_valid` lines.",
          "មួយច្បាប់ក្នុងមួយបន្ទាត់៖ status បន្ទាប់មកពេល ឬ `any ពេល`។ ក្លាយជាបន្ទាត់ `proxy_cache_valid`។",
        ],
        "200 301 302 10m\n404 1m",
      ],
      [
        "useStale",
        [
          "Adds `proxy_cache_use_stale` for errors, timeouts and `updating`.",
          "បន្ថែម `proxy_cache_use_stale` សម្រាប់កំហុស timeout និង `updating`។",
        ],
        "true",
      ],
      [
        "lock",
        ["Adds `proxy_cache_lock on` with a 5s timeout against stampedes.", "បន្ថែម `proxy_cache_lock on` ជាមួយ timeout 5s ទប់ stampede។"],
        "true",
      ],
      ["backgroundUpdate", ["Adds `proxy_cache_background_update on`.", "បន្ថែម `proxy_cache_background_update on`។"], "true"],
      [
        "revalidate",
        ["Adds `proxy_cache_revalidate on` (conditional requests).", "បន្ថែម `proxy_cache_revalidate on` (សំណើតាមលក្ខខណ្ឌ)។"],
        "true",
      ],
      [
        "minUses",
        ["`proxy_cache_min_uses`: requests before a response is stored.", "`proxy_cache_min_uses`៖ ចំនួនសំណើមុនចម្លើយត្រូវបានរក្សាទុក។"],
        "1",
        ["1-100"],
      ],
      [
        "bypassCookies",
        [
          "Cookie names (space separated). A request that carries one skips the cache (`proxy_cache_bypass` + `proxy_no_cache`).",
          "ឈ្មោះ cookie (ដកឃ្លា)។ សំណើដែលមាន cookie មួយរំលង cache (`proxy_cache_bypass` + `proxy_no_cache`)។",
        ],
        "session sessionid PHPSESSID",
      ],
      [
        "bypassAuth",
        ["Skip the cache when the request has `Authorization: Bearer ...`.", "រំលង cache ពេលសំណើមាន `Authorization: Bearer ...`។"],
        "true",
      ],
      [
        "ignoreHeaders",
        [
          "Adds `proxy_ignore_headers Cache-Control Expires Set-Cookie`: forces caching of backends that forbid it. Risky.",
          "បន្ថែម `proxy_ignore_headers Cache-Control Expires Set-Cookie`៖ បង្ខំ cache backend ដែលហាម។ ប្រថុយ។",
        ],
        "false",
      ],
      [
        "statusHeader",
        [
          "Adds `X-Cache-Status` (HIT, MISS, BYPASS, EXPIRED, STALE, UPDATING, REVALIDATED).",
          "បន្ថែម `X-Cache-Status` (HIT, MISS, BYPASS, EXPIRED, STALE, UPDATING, REVALIDATED)។",
        ],
        "true",
      ],
      ["key", ["The cache key (`proxy_cache_key`).", "cache key (`proxy_cache_key`)។"], "$scheme$request_method$host$request_uri"],
      [
        "tls",
        [
          "Also generate an HTTPS server (`listen 443 ssl`) with the TLS profile; the cache directives are unchanged.",
          "បង្កើតម៉ាស៊ីនមេ HTTPS (`listen 443 ssl`) ជាមួយ TLS profile ផងដែរ; directive cache មិនផ្លាស់ប្តូរ។",
        ],
        "false",
      ],
    ],
    directives: [
      "proxy_cache_path",
      "proxy_cache",
      "proxy_cache_key",
      "proxy_cache_valid",
      "proxy_cache_use_stale",
      "proxy_cache_lock",
      "proxy_cache_background_update",
      "proxy_cache_revalidate",
      "proxy_cache_min_uses",
      "proxy_cache_bypass",
      "proxy_no_cache",
      "proxy_ignore_headers",
    ],
    basic: [
      ex(
        ["Cache 200 for 10 minutes", "Cache 200 រយៈពេល 10 នាទី"],
        `proxy_cache_path /var/cache/nginx/app levels=1:2 keys_zone=app_cache:10m max_size=1g inactive=60m use_temp_path=off;

server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache app_cache;
        proxy_cache_valid 200 301 302 10m;
        proxy_cache_valid 404 1m;
        add_header X-Cache-Status $upstream_cache_status always;
    }
}`,
        {
          description: [
            "Smallest working cache. Test with two requests: the first is a MISS, the second a HIT.",
            "cache តូចបំផុតដែលដំណើរការ។ សាកល្បងដោយសំណើពីរ៖ ទីមួយ MISS ទីពីរ HIT។",
          ],
          output:
            "$ curl -sI http://example.com/ | grep -i x-cache\nX-Cache-Status: MISS\n$ curl -sI http://example.com/ | grep -i x-cache\nX-Cache-Status: HIT",
        },
      ),
    ],
    advanced: [
      ex(
        ["Stale-while-revalidate with lock and bypass for sessions", "ផ្តល់ចម្លើយចាស់ពេលធ្វើឲ្យស្រស់ ជាមួយ lock និងរំលងសម្រាប់ session"],
        `proxy_cache_path /var/cache/nginx/app levels=1:2 keys_zone=app_cache:10m max_size=1g inactive=60m use_temp_path=off;

map $http_cookie$http_authorization $skip_cache {
    default 0;
    "~*(session=|sessionid=|PHPSESSID=|Bearer )" 1;
}

server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache app_cache;
        proxy_cache_key $scheme$request_method$host$request_uri;
        proxy_cache_valid 200 301 302 10m;
        proxy_cache_valid 404 1m;
        proxy_cache_min_uses 1;
        proxy_cache_bypass $skip_cache;
        proxy_no_cache $skip_cache;
        proxy_cache_use_stale error timeout invalid_header updating http_500 http_502 http_503 http_504;
        proxy_cache_lock on;
        proxy_cache_lock_timeout 5s;
        proxy_cache_background_update on;
        proxy_cache_revalidate on;
        add_header X-Cache-Status $upstream_cache_status always;
    }
}`,
        {
          description: [
            "This is the default output of the tool. A visitor with a session cookie always reaches the backend and is never stored.",
            "នេះជាលទ្ធផលលំនាំដើមរបស់ឧបករណ៍។ អ្នកទស្សនាដែលមាន session cookie ទៅដល់ backend ជានិច្ច ហើយមិនត្រូវបានរក្សាទុកទេ។",
          ],
          output: "$ curl -sI -H 'Cookie: session=abc' http://example.com/ | grep -i x-cache\nX-Cache-Status: BYPASS",
        },
      ),
    ],
    useCases: [
      [
        "Absorb a traffic spike on a news or marketing page: a 1 minute cache turns 5000 requests per second into one backend request per minute.",
        "ស្រូបចំណុចកំពូលចរាចរណ៍លើទំព័រព័ត៌មាន ឬផ្សព្វផ្សាយ៖ cache 1 នាទី ប្តូរ 5000 សំណើ/វិនាទីទៅជា 1 សំណើ backend/នាទី។",
      ],
      [
        "Keep a site readable while the backend is down: `proxy_cache_use_stale error timeout http_502 http_503` serves the last good copy.",
        "រក្សាគេហទំព័រឲ្យអានបានពេល backend ដាច់៖ `proxy_cache_use_stale error timeout http_502 http_503` ផ្តល់ច្បាប់ចម្លងល្អចុងក្រោយ។",
      ],
      [
        "Cache GET endpoints of a public JSON API for 30 seconds to save database load.",
        "cache endpoint GET របស់ JSON API សាធារណៈរយៈពេល 30 វិនាទី ដើម្បីសន្សំបន្ទុក database។",
      ],
    ],
    practices: [
      [
        "Always expose `X-Cache-Status`; without it you cannot tell a HIT from a MISS while testing.",
        "បង្ហាញ `X-Cache-Status` ជានិច្ច; បើគ្មាន អ្នកមិនអាចដឹងថា HIT ឬ MISS ពេលសាកល្បងទេ។",
      ],
      [
        "Keep `proxy_cache_lock on` for popular URLs: without it the first 1000 visitors after an expiry all go to the backend.",
        "ទុក `proxy_cache_lock on` សម្រាប់ URL ពេញនិយម៖ បើគ្មាន អ្នកទស្សនា 1000 នាក់ដំបូងក្រោយផុតកំណត់ទៅ backend ទាំងអស់។",
      ],
      [
        "Set `max_size` below the free disk space; leave at least 10% of the volume free.",
        "កំណត់ `max_size` ក្រោមទំហំថាសទំនេរ; ទុកយ៉ាងតិច 10% នៃ volume ឲ្យទំនេរ។",
      ],
      [
        "Purge by deleting files or by lowering `proxy_cache_valid`; the open source version has no purge API (`proxy_cache_purge` is Plus).",
        "សម្អាតដោយលុបឯកសារ ឬបន្ថយ `proxy_cache_valid`; កំណែ open source គ្មាន purge API (`proxy_cache_purge` ជារបស់ Plus)។",
      ],
    ],
    errors: [
      [
        ['`[emerg] ... "proxy_cache" zone "app_cache" is unknown`', '`[emerg] ... "proxy_cache" zone "app_cache" is unknown`'],
        [
          "`proxy_cache_path` is missing or lives in a file that is not included in `http {}`.",
          "`proxy_cache_path` បាត់ ឬនៅក្នុងឯកសារដែលមិនត្រូវបាន include ក្នុង `http {}`។",
        ],
        [
          "Put `proxy_cache_path` in `http {}` (a `conf.d` file is fine) and use the same zone name in `proxy_cache`.",
          "ដាក់ `proxy_cache_path` ក្នុង `http {}` (ឯកសារ `conf.d` បាន) ហើយប្រើឈ្មោះ zone ដូចគ្នាក្នុង `proxy_cache`។",
        ],
      ],
      [
        ["Header always `X-Cache-Status: MISS`", "header តែងតែ `X-Cache-Status: MISS`"],
        [
          "The backend sends `Set-Cookie`, `Cache-Control: no-store` or `Vary: *`, which nginx honours, or `proxy_cache_valid` is missing.",
          "backend ផ្ញើ `Set-Cookie`, `Cache-Control: no-store` ឬ `Vary: *` ដែល nginx គោរព ឬ `proxy_cache_valid` បាត់។",
        ],
        [
          "Fix the backend headers, or on public content only add `proxy_ignore_headers Cache-Control Expires Set-Cookie`.",
          "កែ header របស់ backend ឬលើមាតិកាសាធារណៈប៉ុណ្ណោះ បន្ថែម `proxy_ignore_headers Cache-Control Expires Set-Cookie`។",
        ],
      ],
      [
        [
          '`open() "/var/cache/nginx/app/..." failed (13: Permission denied)`',
          '`open() "/var/cache/nginx/app/..." failed (13: Permission denied)`',
        ],
        ["The worker user cannot write the cache directory.", "worker user មិនអាចសរសេរក្នុងថត cache។"],
        [
          "`sudo mkdir -p /var/cache/nginx/app && sudo chown -R nginx:nginx /var/cache/nginx/app` (use `www-data` on Debian).",
          "`sudo mkdir -p /var/cache/nginx/app && sudo chown -R nginx:nginx /var/cache/nginx/app` (ប្រើ `www-data` លើ Debian)។",
        ],
      ],
      [
        ["One user sees another user's page", "អ្នកប្រើម្នាក់ឃើញទំព័ររបស់អ្នកប្រើម្នាក់ទៀត"],
        ["Personalised responses were cached under a shared key.", "ចម្លើយផ្ទាល់ខ្លួនត្រូវបាន cache ក្រោម key រួម។"],
        [
          "Add the session cookie names to `bypassCookies`, or add `$cookie_session` to the key. Clear the cache directory afterwards.",
          "បន្ថែមឈ្មោះ session cookie ទៅ `bypassCookies` ឬបន្ថែម `$cookie_session` ទៅ key។ សម្អាតថត cache បន្ទាប់មក។",
        ],
      ],
    ],
    security: [
      [
        "Never cache responses of authenticated users under a shared key; always bypass on `Authorization` and session cookies.",
        "កុំ cache ចម្លើយរបស់អ្នកប្រើដែលបានចូលគណនីក្រោម key រួម; រំលងជានិច្ចលើ `Authorization` និង session cookie។",
      ],
      [
        "`proxy_ignore_headers Set-Cookie` can store and replay another visitor's cookie; use it only on content that is identical for everybody.",
        "`proxy_ignore_headers Set-Cookie` អាចរក្សាទុកនិងផ្ញើ cookie របស់អ្នកទស្សនាផ្សេងម្តងទៀត; ប្រើតែលើមាតិកាដែលដូចគ្នាសម្រាប់មនុស្សគ្រប់គ្នា។",
      ],
      [
        "Cache files can contain private data; keep the directory mode 700 owned by the worker user.",
        "ឯកសារ cache អាចមានទិន្នន័យឯកជន; ទុកថតជា mode 700 ដែលជាកម្មសិទ្ធិរបស់ worker user។",
      ],
    ],
    verify: [
      [
        ["Check the first and second request", "ពិនិត្យសំណើទីមួយនិងទីពីរ"],
        "curl -sI http://example.com/ | grep -i x-cache-status; curl -sI http://example.com/ | grep -i x-cache-status",
      ],
      [
        ["See what is stored on disk", "មើលអ្វីដែលរក្សាទុកលើថាស"],
        "sudo du -sh /var/cache/nginx/app && sudo find /var/cache/nginx/app -type f | head",
      ],
    ],
    checkConfig: true,
    links: [
      [
        ["Module ngx_http_proxy_module: proxy_cache", "Module ngx_http_proxy_module: proxy_cache"],
        `${NGINX_ORG}http/ngx_http_proxy_module.html#proxy_cache`,
      ],
      [["RFC 9111: HTTP Caching", "RFC 9111: HTTP Caching"], "https://www.rfc-editor.org/rfc/rfc9111"],
      [["Nginx blog: a guide to caching", "Nginx blog: a guide to caching"], "https://blog.nginx.org/blog/nginx-caching-guide"],
    ],
    related: [
      "nginx-browser-cache-generator",
      "nginx-static-file-cache-generator",
      "nginx-cache-header-checker",
      "nginx-proxy-buffer-generator",
      "nginx-timeout-config-generator",
    ],
    limitations: [
      [
        "The generator cannot know which of your URLs are personalised: review the bypass cookies for your application.",
        "ឧបករណ៍មិនអាចដឹងថា URL ណាផ្ទាល់ខ្លួនទេ៖ ពិនិត្យ cookie រំលងសម្រាប់កម្មវិធីរបស់អ្នក។",
      ],
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ browser cache
  {
    slug: "nginx-browser-cache-generator",
    overview: [
      "Generates the `expires` and `Cache-Control` rules that tell browsers and CDNs how long to keep HTML, CSS/JavaScript, images, fonts and media. It can produce one compact `map` by content type or one `location` per file group.",
      "បង្កើតច្បាប់ `expires` និង `Cache-Control` ដែលប្រាប់កម្មវិធីរុករកនិង CDN ថារក្សា HTML, CSS/JavaScript, រូបភាព, font និងមេឌៀរយៈពេលប៉ុន្មាន។ អាចបង្កើត `map` តូចមួយតាមប្រភេទមាតិកា ឬ `location` មួយក្នុងមួយក្រុមឯកសារ។",
    ],
    purpose: [
      "Browser caching removes whole requests: a returning visitor loads the site from memory with zero network time. Long lifetimes for fingerprinted assets and `no-cache` for HTML give both speed and instant releases.",
      "ការ cache ក្នុងកម្មវិធីរុករកលុបសំណើទាំងមូល៖ អ្នកទស្សនាត្រឡប់មកវិញផ្ទុកគេហទំព័រពីអង្គចងចាំដោយគ្មានពេល network។ អាយុវែងសម្រាប់ asset ដែលមាន hash និង `no-cache` សម្រាប់ HTML ផ្តល់ទាំងល្បឿននិងការចេញផ្សាយភ្លាមៗ។",
    ],
    whenToUse: [
      "Use it for any site that serves static files. Pick `1y` for CSS and JavaScript only when file names contain a hash (`app.3f9a1c2b.js`); otherwise users keep old code after a release.",
      "ប្រើសម្រាប់គេហទំព័រណាដែលផ្តល់ឯកសារ static។ ជ្រើស `1y` សម្រាប់ CSS និង JavaScript តែពេលឈ្មោះឯកសារមាន hash (`app.3f9a1c2b.js`); បើមិនដូច្នេះអ្នកប្រើនៅតែប្រើកូដចាស់ក្រោយចេញផ្សាយ។",
    ],
    steps: [
      [
        "Select the implementation: `map` is shortest, `locations` gives one block per group where you can add more directives.",
        "ជ្រើសរបៀបអនុវត្ត៖ `map` ខ្លីបំផុត `locations` ផ្តល់ block មួយក្នុងមួយក្រុមដែលអ្នកអាចបន្ថែម directive។",
      ],
      ["Choose a lifetime for HTML, CSS/JS, images, fonts and media.", "ជ្រើសអាយុសម្រាប់ HTML, CSS/JS, រូបភាព, font និងមេឌៀ។"],
      [
        "Decide on `immutable`, ETag and whether static files are written to the access log.",
        "សម្រេចចិត្តលើ `immutable`, ETag និងថាតើឯកសារ static ត្រូវសរសេរក្នុង access log ឬអត់។",
      ],
      [
        "Copy the result into a server block, run `nginx -t`, reload and check the headers with `curl -I`.",
        "ចម្លងលទ្ធផលទៅក្នុង server block ដំណើរការ `nginx -t` reload រួចពិនិត្យ header ដោយ `curl -I`។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name of the generated server.", "server_name នៃម៉ាស៊ីនមេដែលបានបង្កើត។"], "example.com"],
      [
        "style",
        [
          "`map` builds `map $sent_http_content_type $expires` and one `expires $expires;`; `locations` writes a regex location per group.",
          "`map` បង្កើត `map $sent_http_content_type $expires` និង `expires $expires;` មួយ; `locations` សរសេរ regex location មួយក្នុងមួយក្រុម។",
        ],
        "map",
        ["map", "locations"],
      ],
      [
        "html",
        [
          "Lifetime of HTML pages. `no-cache` makes browsers revalidate every time (they still get `304`).",
          "អាយុនៃទំព័រ HTML។ `no-cache` ធ្វើឲ្យកម្មវិធីរុករកផ្ទៀងផ្ទាត់ជានិច្ច (នៅតែទទួល `304`)។",
        ],
        "no-cache",
        ["no-cache", "5m", "1h"],
      ],
      ["assets", ["Lifetime of CSS and JavaScript.", "អាយុនៃ CSS និង JavaScript។"], "1y", ["1y", "30d", "7d", "1h"]],
      ["images", ["Lifetime of images.", "អាយុនៃរូបភាព។"], "30d", ["1y", "30d", "7d"]],
      ["fonts", ["Lifetime of fonts (they almost never change).", "អាយុនៃ font (ស្ទើរតែមិនប្តូរ)។"], "1y", ["1y", "30d"]],
      ["media", ["Lifetime of audio and video.", "អាយុនៃសំឡេងនិងវីដេអូ។"], "30d", ["30d", "7d"]],
      [
        "immutable",
        [
          "Adds `Cache-Control: public, immutable` so browsers do not even revalidate on reload.",
          "បន្ថែម `Cache-Control: public, immutable` ដូច្នេះកម្មវិធីរុករកមិនផ្ទៀងផ្ទាត់ទេពេល reload។",
        ],
        "true",
      ],
      ["etag", ["`etag on|off`.", "`etag on|off`។"], "true"],
      [
        "accessLogOff",
        ["Adds `access_log off` to the static groups (locations style).", "បន្ថែម `access_log off` ទៅក្រុម static (របៀប locations)។"],
        "true",
      ],
      ["root", ["Document root.", "root នៃឯកសារ។"], "/var/www/html"],
    ],
    directives: ["expires", "add_header", "etag", "access_log", "try_files"],
    basic: [
      ex(
        ["One year for hashed assets, HTML revalidated", "មួយឆ្នាំសម្រាប់ asset ដែលមាន hash, HTML ផ្ទៀងផ្ទាត់ជានិច្ច"],
        `map $sent_http_content_type $expires {
    default                 off;
    text/html               epoch;
    text/css                1y;
    application/javascript  1y;
    ~image/                 30d;
}

server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    expires $expires;

    location / {
        try_files $uri $uri/ =404;
    }
}`,
        {
          output:
            "$ curl -sI http://example.com/app.css | grep -iE 'cache-control|expires'\nExpires: Thu, 31 Dec 2037 23:55:55 GMT\nCache-Control: max-age=315360000",
        },
      ),
    ],
    advanced: [
      ex(
        ["Per-group locations with immutable", "location តាមក្រុមជាមួយ immutable"],
        `server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    etag on;

    location ~* \\.(?:css|js|mjs)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location ~* \\.(?:png|jpe?g|gif|webp|avif|svg|ico)$ {
        expires 30d;
        add_header Cache-Control "public";
        access_log off;
    }

    location ~* \\.(?:woff2?|ttf|otf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ =404;
    }
}`,
        {
          description: [
            "Note: `add_header` in a location replaces the `add_header` lines of the server level, so repeat shared headers there.",
            "ចំណាំ៖ `add_header` ក្នុង location ជំនួសបន្ទាត់ `add_header` នៅកម្រិត server ដូច្នេះត្រូវសរសេរ header រួមនោះម្តងទៀត។",
          ],
        },
      ),
    ],
    useCases: [
      [
        'Pass Lighthouse\'s "Serve static assets with an efficient cache policy" audit.',
        'ឆ្លងកាត់ការត្រួតពិនិត្យ "Serve static assets with an efficient cache policy" របស់ Lighthouse។',
      ],
      [
        "Release a single-page application daily without stale `index.html`: HTML `no-cache`, bundles one year.",
        "ចេញផ្សាយ single-page application រាល់ថ្ងៃដោយគ្មាន `index.html` ចាស់៖ HTML `no-cache` bundle មួយឆ្នាំ។",
      ],
      ["Reduce CDN origin fetches by giving fonts and images a long lifetime.", "កាត់បន្ថយការទាញពី origin របស់ CDN ដោយផ្តល់ font និងរូបភាពអាយុវែង។"],
    ],
    practices: [
      [
        "Use content hashes in file names and a one year lifetime; never a long lifetime on a stable name such as `style.css`.",
        "ប្រើ hash មាតិកាក្នុងឈ្មោះឯកសារ និងអាយុមួយឆ្នាំ; កុំអាយុវែងលើឈ្មោះថេរដូច `style.css`។",
      ],
      [
        "Keep HTML at `no-cache` (not `no-store`): browsers revalidate cheaply with ETag and still work offline-first.",
        "ទុក HTML ជា `no-cache` (មិនមែន `no-store`)៖ កម្មវិធីរុករកផ្ទៀងផ្ទាត់ថោកដោយ ETag។",
      ],
      ["Check the result after a release with the Cache Header Checker.", "ពិនិត្យលទ្ធផលក្រោយចេញផ្សាយដោយ Cache Header Checker។"],
    ],
    errors: [
      [
        ["Users see old CSS after a deploy", "អ្នកប្រើឃើញ CSS ចាស់ក្រោយ deploy"],
        ["A long lifetime on a file name that does not change.", "អាយុវែងលើឈ្មោះឯកសារដែលមិនប្តូរ។"],
        [
          "Rename files with a hash (build tool) or lower the lifetime to `1h`. Browsers keep the old copy until it expires; there is no server-side purge.",
          "ប្តូរឈ្មោះឯកសារដោយមាន hash (build tool) ឬបន្ថយអាយុទៅ `1h`។ កម្មវិធីរុករកទុកច្បាប់ចម្លងចាស់រហូតដល់ផុតកំណត់; គ្មាន purge ផ្នែកម៉ាស៊ីនមេទេ។",
        ],
      ],
      [
        ["Security headers disappear on static files", "security header បាត់លើឯកសារ static"],
        [
          "`add_header` in a location cancels the `add_header` of the parent block.",
          "`add_header` ក្នុង location លុបចោល `add_header` របស់ block មេ។",
        ],
        [
          "Repeat the security headers in the location or put them in an `include` file used by both.",
          "សរសេរ security header ម្តងទៀតក្នុង location ឬដាក់ក្នុងឯកសារ `include` ដែលប្រើទាំងពីរ។",
        ],
      ],
      [
        ["`expires` shows `Cache-Control: max-age` but no `immutable`", "`expires` បង្ហាញ `Cache-Control: max-age` តែគ្មាន `immutable`"],
        ["`expires` writes only `max-age`.", "`expires` សរសេរតែ `max-age`។"],
        [
          'Add `add_header Cache-Control "public, immutable";` as the tool does for long-lived groups.',
          'បន្ថែម `add_header Cache-Control "public, immutable";` ដូចឧបករណ៍ធ្វើសម្រាប់ក្រុមអាយុវែង។',
        ],
      ],
    ],
    security: [
      [
        "Do not give long lifetimes to responses that contain personal data; use `Cache-Control: private` or `no-store` there.",
        "កុំផ្តល់អាយុវែងដល់ចម្លើយដែលមានទិន្នន័យផ្ទាល់ខ្លួន; ប្រើ `Cache-Control: private` ឬ `no-store` ជំនួស។",
      ],
      [
        "`public` allows shared caches (CDN, corporate proxy) to store the file: do not use it for authenticated downloads.",
        "`public` អនុញ្ញាតឲ្យ cache រួម (CDN, proxy ក្រុមហ៊ុន) រក្សាទុកឯកសារ៖ កុំប្រើសម្រាប់ឯកសារទាញយកដែលត្រូវការចូលគណនី។",
      ],
    ],
    verify: [
      [
        ["Look at the cache headers", "មើល header cache"],
        "curl -sI https://example.com/assets/app.3f9a1c2b.js | grep -iE 'cache-control|expires|etag'",
      ],
      [
        ["Revalidation returns 304", "ការផ្ទៀងផ្ទាត់ត្រឡប់ 304"],
        "ETAG=$(curl -sI https://example.com/ | awk -F': ' 'tolower($1)==\"etag\"{print $2}' | tr -d '\\r'); curl -sI -H \"If-None-Match: $ETAG\" https://example.com/ | head -1",
      ],
    ],
    checkConfig: true,
    links: [
      [["Module ngx_http_headers_module", "Module ngx_http_headers_module"], `${NGINX_ORG}http/ngx_http_headers_module.html`],
      [["RFC 9111: Cache-Control", "RFC 9111: Cache-Control"], "https://www.rfc-editor.org/rfc/rfc9111#name-cache-control"],
      [["RFC 8246: Immutable", "RFC 8246: Immutable"], "https://www.rfc-editor.org/rfc/rfc8246"],
    ],
    related: [
      "nginx-static-file-cache-generator",
      "nginx-cache-header-checker",
      "nginx-proxy-cache-generator",
      "nginx-gzip-compression-generator",
      "nginx-compression-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ static file cache
  {
    slug: "nginx-static-file-cache-generator",
    overview: [
      "Tunes how nginx reads static files: `open_file_cache` (descriptor and metadata cache), `sendfile`, `tcp_nopush`, `tcp_nodelay`, optional `aio threads`, pre-compressed `gzip_static` and long browser lifetimes for hashed file names.",
      "កែតម្រូវរបៀបដែល nginx អានឯកសារ static៖ `open_file_cache` (cache descriptor និង metadata), `sendfile`, `tcp_nopush`, `tcp_nodelay`, `aio threads` ជាជម្រើស, `gzip_static` ដែលបានបង្ហាប់ទុក និងអាយុវែងក្នុងកម្មវិធីរុករកសម្រាប់ឈ្មោះឯកសារដែលមាន hash។",
    ],
    purpose: [
      "Every static request normally costs several system calls (`open`, `fstat`, `close`). With `open_file_cache` nginx remembers the open file, so a server with thousands of small files spends its time sending bytes instead of asking the kernel.",
      "សំណើ static នីមួយៗជាធម្មតាចំណាយ system call ច្រើន (`open`, `fstat`, `close`)។ ជាមួយ `open_file_cache` nginx ចងចាំឯកសារដែលបានបើក ដូច្នេះម៉ាស៊ីនមេដែលមានឯកសារតូចៗរាប់ពាន់ចំណាយពេលផ្ញើ byte ជំនួសការសួរ kernel។",
    ],
    whenToUse: [
      "Use it on a dedicated static or asset server, a CDN origin or a site with many small files. For one big file per request the gain is small.",
      "ប្រើលើម៉ាស៊ីនមេ static ឬ asset ដាច់ដោយឡែក, origin របស់ CDN ឬគេហទំព័រដែលមានឯកសារតូចៗច្រើន។ សម្រាប់ឯកសារធំមួយក្នុងមួយសំណើ ផលចំណេញតិច។",
    ],
    steps: [
      ["Enter the domain and the document root of the static files.", "បញ្ចូលដែននិង root នៃឯកសារ static។"],
      [
        "Set `openFiles` to roughly the number of files that are requested often (0 turns the cache off).",
        "កំណត់ `openFiles` ប្រហែលចំនួនឯកសារដែលត្រូវបានស្នើញឹកញាប់ (0 បិទ cache)។",
      ],
      [
        "Choose how long unused entries live (`openInactive`) and how often they are revalidated (`openValid`).",
        "ជ្រើសរយៈពេលដែល entry ដែលមិនប្រើរស់នៅ (`openInactive`) និងញឹកញាប់ប៉ុណ្ណាត្រូវផ្ទៀងផ្ទាត់ (`openValid`)។",
      ],
      [
        "Tick `gzipStatic` only if your build step writes `.gz` files next to the originals.",
        "ធីក `gzipStatic` តែពេល build ដំណាក់កាលសរសេរឯកសារ `.gz` នៅជាប់ឯកសារដើម។",
      ],
      ["Copy, run `nginx -t`, reload and look at the cache headers.", "ចម្លង ដំណើរការ `nginx -t` reload រួចមើល header cache។"],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name of the generated server.", "server_name នៃម៉ាស៊ីនមេដែលបានបង្កើត។"], "static.example.com"],
      ["root", ["Document root of the files.", "root នៃឯកសារ។"], "/var/www/static"],
      [
        "openFiles",
        ["`max=` of `open_file_cache`. 0 disables the cache.", "`max=` នៃ `open_file_cache`។ 0 បិទ cache។"],
        "10000",
        ["0-1000000"],
      ],
      [
        "openInactive",
        [
          "`inactive=` of `open_file_cache`: forget entries not used for this long.",
          "`inactive=` នៃ `open_file_cache`៖ ភ្លេច entry ដែលមិនប្រើក្នុងរយៈពេលនេះ។",
        ],
        "30s",
      ],
      [
        "openValid",
        [
          "`open_file_cache_valid`: recheck interval. After a deploy a changed file is seen after at most this time.",
          "`open_file_cache_valid`៖ ចន្លោះពេលពិនិត្យឡើងវិញ។ ក្រោយ deploy ឯកសារដែលបានប្តូរនឹងឃើញយ៉ាងយូរក្នុងពេលនេះ។",
        ],
        "60s",
      ],
      ["openMinUses", ["`open_file_cache_min_uses`.", "`open_file_cache_min_uses`។"], "2", ["1-100"]],
      ["openErrors", ["`open_file_cache_errors on`: remember missing files.", "`open_file_cache_errors on`៖ ចងចាំឯកសារដែលបាត់។"], "true"],
      [
        "sendfile",
        ["Adds `sendfile on`, `tcp_nopush on`, `tcp_nodelay on`.", "បន្ថែម `sendfile on`, `tcp_nopush on`, `tcp_nodelay on`។"],
        "true",
      ],
      [
        "aio",
        ["Adds `aio threads` (nginx 1.7.11+) for large files on slow disks.", "បន្ថែម `aio threads` (nginx 1.7.11+) សម្រាប់ឯកសារធំលើថាសយឺត។"],
        "false",
      ],
      [
        "gzipStatic",
        [
          "Adds `gzip_static on`: serves `file.gz` when the client accepts gzip. Needs `--with-http_gzip_static_module`.",
          "បន្ថែម `gzip_static on`៖ ផ្តល់ `file.gz` ពេល client ទទួល gzip។ ត្រូវការ `--with-http_gzip_static_module`។",
        ],
        "true",
      ],
      [
        "fingerprinted",
        [
          "Adds a regex location for names with an 8+ character hex hash: `expires 1y` and `immutable`.",
          "បន្ថែម regex location សម្រាប់ឈ្មោះដែលមាន hash hex 8+ តួ៖ `expires 1y` និង `immutable`។",
        ],
        "true",
      ],
      ["assetAge", ["`expires` of other static files.", "`expires` នៃឯកសារ static ផ្សេងទៀត។"], "30d"],
      ["etag", ["`etag on|off`.", "`etag on|off`។"], "true"],
    ],
    directives: [
      "open_file_cache",
      "open_file_cache_valid",
      "open_file_cache_min_uses",
      "open_file_cache_errors",
      "sendfile",
      "tcp_nopush",
      "tcp_nodelay",
      "aio",
      "etag",
      "expires",
    ],
    basic: [
      ex(
        ["Descriptor cache for a static server", "descriptor cache សម្រាប់ម៉ាស៊ីនមេ static"],
        `server {
    listen 80;
    server_name static.example.com;
    root /var/www/static;

    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;

    open_file_cache max=10000 inactive=30s;
    open_file_cache_valid 60s;
    open_file_cache_min_uses 2;
    open_file_cache_errors on;

    location / {
        try_files $uri =404;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Hashed assets forever, threads for big files", "asset មាន hash ជារៀងរហូត thread សម្រាប់ឯកសារធំ"],
        `events {}

http {
    sendfile on;
    tcp_nopush on;
    aio threads;

    server {
        listen 80;
        server_name static.example.com;
        root /var/www/static;
        open_file_cache max=50000 inactive=60s;
        open_file_cache_valid 30s;
        open_file_cache_min_uses 2;
        open_file_cache_errors on;
        etag on;

        location ~* "^.+\\.[0-9a-f]{8,}\\.(?:js|css|png|jpe?g|webp|svg|woff2?)$" {
            expires 1y;
            add_header Cache-Control "public, immutable";
            access_log off;
        }

        location ~* \\.(?:css|js|mjs|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$ {
            expires 30d;
            add_header Cache-Control "public";
            access_log off;
        }

        location / {
            try_files $uri $uri/ =404;
        }
    }
}`,
        {
          description: [
            "`aio threads` needs nginx built with `--with-threads` (official packages have it).",
            "`aio threads` ត្រូវការ nginx ដែល build ជាមួយ `--with-threads` (កញ្ចប់ផ្លូវការមាន)។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Serve a gallery of 200000 thumbnails: the descriptor cache removes most `open()` calls.",
        "ផ្តល់វិចិត្រសាលរូបតូច 200000: descriptor cache លុប `open()` ភាគច្រើន។",
      ],
      ["Make a CDN origin handle cache misses of a burst quickly.", "ធ្វើឲ្យ origin របស់ CDN គ្រប់គ្រង cache miss នៃការផ្ទុះសំណើបានលឿន។"],
    ],
    practices: [
      [
        "Keep `open_file_cache_valid` short (30-60s) on sites that deploy by overwriting files.",
        "ទុក `open_file_cache_valid` ខ្លី (30-60s) លើគេហទំព័រដែល deploy ដោយសរសេរជាន់ឯកសារ។",
      ],
      [
        "Prefer atomic deploys (new directory plus a symlink switch). Combine this with `disable_symlinks` only if you do not use symlink switches.",
        "ពេញចិត្ត deploy ដោយអាតូមិក (ថតថ្មី និងប្តូរ symlink)។ ប្រើ `disable_symlinks` តែពេលមិនប្រើការប្តូរ symlink។",
      ],
      [
        "Keep `max` just above your hot file count: a huge value only wastes descriptors.",
        "ទុក `max` ខ្ពស់ជាងចំនួនឯកសារដែលប្រើញឹកញាប់បន្តិច៖ តម្លៃធំពេកខ្ជះខ្ជាយ descriptor។",
      ],
    ],
    errors: [
      [
        ["New file version is not served for a minute", "ឯកសារកំណែថ្មីមិនត្រូវបានផ្តល់ក្នុងមួយនាទី"],
        ["`open_file_cache_valid` keeps the old metadata.", "`open_file_cache_valid` រក្សា metadata ចាស់។"],
        ["Lower `openValid` or deploy with new file names.", "បន្ថយ `openValid` ឬ deploy ដោយឈ្មោះឯកសារថ្មី។"],
      ],
      [
        ['`unknown directive "gzip_static"`', '`unknown directive "gzip_static"`'],
        ["nginx was built without `--with-http_gzip_static_module`.", "nginx ត្រូវបាន build ដោយគ្មាន `--with-http_gzip_static_module`។"],
        [
          "Check `nginx -V 2>&1 | grep gzip_static`, install the official package or untick `gzipStatic`.",
          "ពិនិត្យ `nginx -V 2>&1 | grep gzip_static` ដំឡើងកញ្ចប់ផ្លូវការ ឬដកធីក `gzipStatic`។",
        ],
      ],
      [
        ["`Too many open files`", "`Too many open files`"],
        ["`open_file_cache max` plus connections exceed the descriptor limit.", "`open_file_cache max` បូកការតភ្ជាប់ លើសដែនកំណត់ descriptor។"],
        [
          "Raise `worker_rlimit_nofile` (see the Worker Connection Calculator).",
          "បង្កើន `worker_rlimit_nofile` (មើល Worker Connection Calculator)។",
        ],
      ],
    ],
    security: [
      [
        "Never point `root` at a directory that contains source code, `.git` or backups; deny dot-files with `location ~ /\\. { deny all; }`.",
        "កុំចង្អុល `root` ទៅថតដែលមាន source code, `.git` ឬ backup; ហាមឯកសារ dot ដោយ `location ~ /\\. { deny all; }`។",
      ],
      ["Keep `autoindex` off; a cached directory listing exposes file names.", "ទុក `autoindex` បិទ; បញ្ជីថតដែលបាន cache បង្ហាញឈ្មោះឯកសារ។"],
    ],
    verify: [
      [
        ["Check headers of a hashed asset", "ពិនិត្យ header នៃ asset មាន hash"],
        "curl -sI https://static.example.com/app.3f9a1c2b.js | grep -iE 'cache-control|expires|etag|content-encoding'",
      ],
      [
        ["Count open descriptors of the workers", "រាប់ descriptor ដែលបើកនៃ worker"],
        "for p in $(pgrep -f 'nginx: worker'); do sudo ls /proc/$p/fd | wc -l; done",
      ],
    ],
    checkConfig: true,
    links: [
      [["open_file_cache", "open_file_cache"], `${NGINX_ORG}http/ngx_http_core_module.html#open_file_cache`],
      [["thread_pool directive", "directive thread_pool"], "https://nginx.org/en/docs/ngx_core_module.html#thread_pool"],
    ],
    related: [
      "nginx-browser-cache-generator",
      "nginx-gzip-compression-generator",
      "nginx-static-website-config-generator",
      "nginx-worker-connection-calculator",
      "nginx-cache-header-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ gzip
  {
    slug: "nginx-gzip-compression-generator",
    overview: [
      "Builds the `gzip` block: level, minimum length, MIME types, `Vary`, proxied responses, optional `gzip_static` and `gunzip`, and old-browser exclusions, either for the whole `http {}` or for one server.",
      "បង្កើត block `gzip`៖ កម្រិត, ប្រវែងអប្បបរមា, ប្រភេទ MIME, `Vary`, ចម្លើយ proxied, `gzip_static` និង `gunzip` ជាជម្រើស និងការមិនរាប់បញ្ចូលកម្មវិធីរុករកចាស់ ទាំងសម្រាប់ `http {}` ទាំងមូល ឬម៉ាស៊ីនមេមួយ។",
    ],
    purpose: [
      "Gzip makes HTML, CSS, JavaScript, JSON and SVG 60-80% smaller, which shortens load time on slow mobile networks and cuts bandwidth cost. The defaults of nginx compress only `text/html`, so most sites leave the biggest wins unused.",
      "Gzip ធ្វើឲ្យ HTML, CSS, JavaScript, JSON និង SVG តូចទៅ 60-80% ដែលកាត់បន្ថយពេលផ្ទុកលើបណ្តាញទូរស័ព្ទយឺត និងថ្លៃ bandwidth។ លំនាំដើមរបស់ nginx បង្ហាប់តែ `text/html` ដូច្នេះគេហទំព័រភាគច្រើនទុកផលចំណេញធំបំផុតមិនបានប្រើ។",
    ],
    whenToUse: [
      "Enable it on every public site. Use the Brotli generator on top if the module is available; keep gzip as the fallback.",
      "បើកវាលើគេហទំព័រសាធារណៈទាំងអស់។ ប្រើ Brotli generator បន្ថែមបើមាន module; ទុក gzip ជាជម្រើសបម្រុង។",
    ],
    steps: [
      [
        "Choose the level: 5 is a good default, 6 for static text, never 9 for dynamic content.",
        "ជ្រើសកម្រិត៖ 5 ជាលំនាំដើមល្អ 6 សម្រាប់អក្សរ static មិនត្រូវ 9 សម្រាប់មាតិកាថាមវន្ត។",
      ],
      [
        "Pick the file types: `web` (recommended list), `text` only, or your own list of MIME types.",
        "ជ្រើសប្រភេទឯកសារ៖ `web` (បញ្ជីណែនាំ) `text` តែប៉ុណ្ណោះ ឬបញ្ជី MIME របស់អ្នក។",
      ],
      [
        "Keep `proxied` on if nginx sits behind a CDN or another proxy, and `vary` on always.",
        "ទុក `proxied` បើក ប្រសិនបើ nginx នៅក្រោយ CDN ឬ proxy ផ្សេង និង `vary` បើកជានិច្ច។",
      ],
      [
        "Place the result in `http {}` (scope `http`) or in a server, reload and test with `curl -H 'Accept-Encoding: gzip'`.",
        "ដាក់លទ្ធផលក្នុង `http {}` (scope `http`) ឬក្នុង server reload រួចសាកល្បងដោយ `curl -H 'Accept-Encoding: gzip'`។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["level", ["`gzip_comp_level`, 1 (fast) to 9 (small).", "`gzip_comp_level` 1 (លឿន) ដល់ 9 (តូច)។"], "5", ["1-9"]],
      ["minLength", ["`gzip_min_length` in bytes.", "`gzip_min_length` គិតជា byte។"], "256", ["0-1000000"]],
      ["types", ["Which MIME types go into `gzip_types`.", "ប្រភេទ MIME ណាដែលដាក់ក្នុង `gzip_types`។"], "web", ["web", "text", "custom"]],
      [
        "customTypes",
        ["One MIME type per line when `types` is `custom`.", "ប្រភេទ MIME មួយក្នុងមួយបន្ទាត់ ពេល `types` ជា `custom`។"],
        "text/plain\napplication/json",
      ],
      ["proxied", ["Adds `gzip_proxied any`.", "បន្ថែម `gzip_proxied any`។"], "true"],
      ["vary", ["Adds `gzip_vary on`.", "បន្ថែម `gzip_vary on`។"], "true"],
      ["gzipStatic", ["Adds `gzip_static on` (serve existing `.gz` files).", "បន្ថែម `gzip_static on` (ផ្តល់ឯកសារ `.gz` ដែលមាន)។"], "false"],
      [
        "gunzip",
        [
          "Adds `gunzip on` for clients without gzip support (needs `--with-http_gunzip_module`).",
          "បន្ថែម `gunzip on` សម្រាប់ client ដែលមិនគាំទ្រ gzip (ត្រូវការ `--with-http_gunzip_module`)។",
        ],
        "false",
      ],
      [
        "buffers",
        ["`gzip_buffers` count with 16k size; 0 keeps the default.", "ចំនួន `gzip_buffers` ជាមួយទំហំ 16k; 0 រក្សាលំនាំដើម។"],
        "0",
        ["0-128"],
      ],
      ["httpVersion", ["Minimum HTTP version (`gzip_http_version`).", "កំណែ HTTP អប្បបរមា (`gzip_http_version`)។"], "1.1", ["1.1", "1.0"]],
      [
        "disable",
        [
          "Regex of user agents to exclude (`gzip_disable`). Empty means none.",
          "regex នៃ user agent ដែលត្រូវដកចេញ (`gzip_disable`)។ ទទេ មានន័យថាគ្មាន។",
        ],
        "",
      ],
      [
        "scope",
        [
          "`http` writes the block into `http {}`; `server` writes it into one server.",
          "`http` សរសេរ block ក្នុង `http {}`; `server` សរសេរក្នុងម៉ាស៊ីនមេមួយ។",
        ],
        "http",
        ["http", "server"],
      ],
    ],
    directives: [
      "gzip",
      "gzip_comp_level",
      "gzip_min_length",
      "gzip_types",
      "gzip_vary",
      "gzip_proxied",
      "gzip_disable",
      "gzip_buffers",
      "gzip_http_version",
      "gunzip",
    ],
    basic: [
      ex(
        ["Recommended web gzip block", "block gzip សម្រាប់វែបដែលណែនាំ"],
        `gzip on;
gzip_comp_level 5;
gzip_min_length 256;
gzip_vary on;
gzip_proxied any;
gzip_types text/plain text/css text/xml text/javascript application/javascript application/json application/xml image/svg+xml font/ttf font/otf;`,
        {
          output:
            "$ curl -sI -H 'Accept-Encoding: gzip' https://example.com/app.js | grep -iE 'content-encoding|vary'\ncontent-encoding: gzip\nvary: Accept-Encoding",
        },
      ),
    ],
    advanced: [
      ex(
        ["Pre-compressed files and decompression for old clients", "ឯកសារបង្ហាប់ទុក និងការពន្លាសម្រាប់ client ចាស់"],
        `gzip on;
gzip_comp_level 6;
gzip_min_length 256;
gzip_vary on;
gzip_proxied any;
gzip_http_version 1.1;
gzip_disable "msie6";
gzip_types text/css application/javascript application/json image/svg+xml;

server {
    listen 80;
    server_name example.com;
    root /var/www/html;
    gzip_static on;
    gunzip on;

    location / {
        try_files $uri $uri/ =404;
    }
}`,
        {
          description: [
            "`gzip_static` and `gunzip` need their modules; the official packages include both.",
            "`gzip_static` និង `gunzip` ត្រូវការ module របស់វា; កញ្ចប់ផ្លូវការមានទាំងពីរ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Cut a 400 KB JavaScript bundle to about 120 KB on every request.", "កាត់ JavaScript bundle 400 KB ទៅប្រហែល 120 KB រាល់សំណើ។"],
      [
        "Compress a JSON API behind a proxy: `gzip_proxied any` with `application/json`.",
        "បង្ហាប់ JSON API ក្រោយ proxy៖ `gzip_proxied any` ជាមួយ `application/json`។",
      ],
    ],
    practices: [
      [
        "Do not list JPEG, PNG, WebP, MP4, ZIP or WOFF2: they are already compressed and gzip only wastes CPU.",
        "កុំដាក់ JPEG, PNG, WebP, MP4, ZIP ឬ WOFF2៖ ពួកវាបានបង្ហាប់រួច gzip ខ្ជះខ្ជាយ CPU។",
      ],
      [
        "Always keep `gzip_vary on` or a CDN may serve a gzip body to a client that cannot read it.",
        "ទុក `gzip_vary on` ជានិច្ច បើមិនដូច្នេះ CDN អាចផ្តល់ body gzip ទៅ client ដែលមិនអាចអាន។",
      ],
      [
        "Pre-compress build output with `gzip -9` and use `gzip_static on` to spend zero CPU at request time.",
        "បង្ហាប់លទ្ធផល build ទុកដោយ `gzip -9` ហើយប្រើ `gzip_static on` ដើម្បីមិនចំណាយ CPU ពេលស្នើ។",
      ],
    ],
    errors: [
      [
        ["Response is not compressed", "ចម្លើយមិនត្រូវបានបង្ហាប់"],
        [
          "The MIME type is not in `gzip_types`, the body is smaller than `gzip_min_length`, or the request came through a proxy without `gzip_proxied`.",
          "ប្រភេទ MIME មិនមានក្នុង `gzip_types` body តូចជាង `gzip_min_length` ឬសំណើមកតាម proxy ដោយគ្មាន `gzip_proxied`។",
        ],
        [
          "Check `Content-Type` with `curl -I` and add it to the list; set `gzip_proxied any`.",
          "ពិនិត្យ `Content-Type` ដោយ `curl -I` ហើយបន្ថែមក្នុងបញ្ជី; កំណត់ `gzip_proxied any`។",
        ],
      ],
      [
        ['`duplicate MIME type "text/html"` warning', 'ការព្រមាន `duplicate MIME type "text/html"`'],
        ["`text/html` is always compressed; listing it again is redundant.", "`text/html` ត្រូវបានបង្ហាប់ជានិច្ច; ការសរសេរម្តងទៀតគ្មានប្រយោជន៍។"],
        ["Remove `text/html` from `gzip_types`.", "ដក `text/html` ចេញពី `gzip_types`។"],
      ],
      [
        ["BREACH concerns for HTTPS pages", "កង្វល់ BREACH សម្រាប់ទំព័រ HTTPS"],
        [
          "Compressing pages that reflect a secret and user input can leak the secret.",
          "ការបង្ហាប់ទំព័រដែលឆ្លុះបញ្ចាំងសម្ងាត់និងទិន្នន័យអ្នកប្រើអាចបែកធ្លាយសម្ងាត់។",
        ],
        [
          "Use per-request CSRF tokens, do not reflect secrets, or disable gzip for those endpoints.",
          "ប្រើ CSRF token ក្នុងមួយសំណើ កុំឆ្លុះបញ្ចាំងសម្ងាត់ ឬបិទ gzip សម្រាប់ endpoint ទាំងនោះ។",
        ],
      ],
    ],
    security: [
      [
        "BREACH: a page that contains a secret (CSRF token) and reflects attacker-controlled input should not be compressed or must randomise the secret per response.",
        "BREACH៖ ទំព័រដែលមានសម្ងាត់ (CSRF token) និងឆ្លុះបញ្ចាំងទិន្នន័យរបស់អ្នកវាយប្រហារ មិនគួរបង្ហាប់ ឬត្រូវដាក់សម្ងាត់ចៃដន្យក្នុងមួយចម្លើយ។",
      ],
      [
        "A high `gzip_comp_level` under load is a CPU denial-of-service risk; keep it at 5 or 6.",
        "`gzip_comp_level` ខ្ពស់ពេលបន្ទុកជាហានិភ័យ CPU denial-of-service; ទុកត្រឹម 5 ឬ 6។",
      ],
    ],
    verify: [
      [
        ["Ask for gzip and look at the answer", "សុំ gzip ហើយមើលចម្លើយ"],
        "curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' https://example.com/ | grep -iE 'content-encoding|vary'",
      ],
      [
        ["Compare the sizes", "ប្រៀបធៀបទំហំ"],
        "curl -s https://example.com/app.js | wc -c; curl -s -H 'Accept-Encoding: gzip' https://example.com/app.js | wc -c",
      ],
    ],
    checkConfig: true,
    links: [
      [["Module ngx_http_gzip_module", "Module ngx_http_gzip_module"], `${NGINX_ORG}http/ngx_http_gzip_module.html`],
      [["RFC 9110: Content-Encoding", "RFC 9110: Content-Encoding"], "https://www.rfc-editor.org/rfc/rfc9110#name-content-encoding"],
    ],
    related: [
      "nginx-brotli-compression-generator",
      "nginx-compression-checker",
      "nginx-static-file-cache-generator",
      "nginx-mime-type-checker",
      "nginx-browser-cache-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ brotli
  {
    slug: "nginx-brotli-compression-generator",
    overview: [
      "Generates Brotli compression (`brotli`, `brotli_comp_level`, `brotli_types`, `brotli_static`) together with a gzip fallback. Brotli is not part of the official nginx build, so the tool checks the `Module: Brotli` option: without it you get a gzip-only configuration and a note that explains why.",
      "បង្កើតការបង្ហាប់ Brotli (`brotli`, `brotli_comp_level`, `brotli_types`, `brotli_static`) ជាមួយ gzip បម្រុង។ Brotli មិនមែនជាផ្នែកនៃ nginx ផ្លូវការទេ ដូច្នេះឧបករណ៍ពិនិត្យជម្រើស `Module: Brotli`៖ បើគ្មាន អ្នកទទួលការកំណត់ gzip តែប៉ុណ្ណោះ ជាមួយចំណាំពន្យល់មូលហេតុ។",
    ],
    purpose: [
      'Brotli compresses text 15-25% better than gzip at a similar speed on levels 4-6, and all modern browsers send `Accept-Encoding: br` over HTTPS. Generating the right module lines (`load_module` for dynamic builds) avoids the usual `unknown directive "brotli"` failure.',
      'Brotli បង្ហាប់អក្សរបានល្អជាង gzip 15-25% ក្នុងល្បឿនប្រហាក់ប្រហែលលើកម្រិត 4-6 ហើយកម្មវិធីរុករកទំនើបទាំងអស់ផ្ញើ `Accept-Encoding: br` លើ HTTPS។ ការបង្កើតបន្ទាត់ module ត្រឹមត្រូវ (`load_module` សម្រាប់ build ថាមវន្ត) ជៀសវាងកំហុស `unknown directive "brotli"`។',
    ],
    whenToUse: [
      "Use it when you can install `ngx_brotli` (own build, a distribution package such as `libnginx-mod-http-brotli`, or an image that includes it). Without the module use the Gzip generator.",
      "ប្រើពេលអ្នកអាចដំឡើង `ngx_brotli` (build ខ្លួនឯង កញ្ចប់ distribution ដូច `libnginx-mod-http-brotli` ឬ image ដែលមាន)។ បើគ្មាន module ប្រើ Gzip generator។",
    ],
    steps: [
      [
        "Tick `Module: Brotli` only if `nginx -V` or `ls /usr/lib/nginx/modules | grep brotli` shows it.",
        "ធីក `Module: Brotli` តែពេល `nginx -V` ឬ `ls /usr/lib/nginx/modules | grep brotli` បង្ហាញវា។",
      ],
      [
        "Tick `dynamicLoad` if the module is a `.so` file: the tool adds the two `load_module` lines for the main context.",
        "ធីក `dynamicLoad` បើ module ជាឯកសារ `.so`៖ ឧបករណ៍បន្ថែមបន្ទាត់ `load_module` ពីរសម្រាប់ main context។",
      ],
      [
        "Choose level (4-6), minimum length, `brotli_static` and the gzip fallback.",
        "ជ្រើសកម្រិត (4-6) ប្រវែងអប្បបរមា `brotli_static` និង gzip បម្រុង។",
      ],
      [
        "Put `load_module` lines at the very top of `nginx.conf`, the rest in `http {}`, then `nginx -t`.",
        "ដាក់បន្ទាត់ `load_module` នៅលើបំផុតនៃ `nginx.conf` ផ្នែកដែលនៅសល់ក្នុង `http {}` រួច `nginx -t`។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      [
        "mod_brotli",
        ["Tick when ngx_brotli is installed. Unticked: gzip only plus a note.", "ធីកពេល ngx_brotli ត្រូវបានដំឡើង។ មិនធីក៖ gzip តែប៉ុណ្ណោះ ជាមួយចំណាំ។"],
        "true",
      ],
      ["level", ["`brotli_comp_level` 0-11.", "`brotli_comp_level` 0-11។"], "5", ["0-11"]],
      ["minLength", ["`brotli_min_length` in bytes.", "`brotli_min_length` គិតជា byte។"], "256", ["0-1000000"]],
      ["static", ["Adds `brotli_static on` to serve `.br` files.", "បន្ថែម `brotli_static on` ដើម្បីផ្តល់ឯកសារ `.br`។"], "true"],
      ["fallbackGzip", ["Also writes a gzip block for clients without Brotli.", "ក៏សរសេរ block gzip សម្រាប់ client ដែលគ្មាន Brotli។"], "true"],
      [
        "dynamicLoad",
        [
          "Adds `load_module modules/ngx_http_brotli_filter_module.so;` and `..._static_module.so;`.",
          "បន្ថែម `load_module modules/ngx_http_brotli_filter_module.so;` និង `..._static_module.so;`។",
        ],
        "false",
      ],
    ],
    directives: ["brotli", "brotli_comp_level", "brotli_min_length", "brotli_types", "brotli_static", "gzip", "load_module"],
    basic: [
      ex(
        ["Brotli with gzip fallback", "Brotli ជាមួយ gzip បម្រុង"],
        `load_module modules/ngx_http_brotli_filter_module.so;
load_module modules/ngx_http_brotli_static_module.so;

events {}

http {
    brotli on;
    brotli_comp_level 5;
    brotli_min_length 256;
    brotli_static on;
    brotli_types text/css application/javascript application/json image/svg+xml;

    gzip on;
    gzip_comp_level 5;
    gzip_vary on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}`,
        {
          verify: false,
          description: [
            "Not checked by the automated `nginx -t` run because the official image has no Brotli module; syntax follows the ngx_brotli README.",
            "មិនត្រូវបានពិនិត្យដោយ `nginx -t` ស្វ័យប្រវត្តិទេ ព្រោះ image ផ្លូវការគ្មាន module Brotli; syntax តាម README របស់ ngx_brotli។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Verify Brotli end to end", "ផ្ទៀងផ្ទាត់ Brotli ពីដើមដល់ចប់"],
        `curl -sI -H 'Accept-Encoding: br' https://example.com/app.js | grep -iE 'content-encoding|vary'
curl -sI -H 'Accept-Encoding: gzip' https://example.com/app.js | grep -iE 'content-encoding|vary'`,
        { lang: "bash", output: "content-encoding: br\nvary: Accept-Encoding\ncontent-encoding: gzip\nvary: Accept-Encoding" },
      ),
      ex(
        ["Pre-compress at build time (level 11)", "បង្ហាប់ទុកពេល build (កម្រិត 11)"],
        `find dist -type f \\( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.json' \\) -exec brotli -q 11 -k {} \\;
find dist -type f \\( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.json' \\) -exec gzip -9 -k {} \\;`,
        {
          lang: "bash",
          description: [
            "Then `brotli_static on;` and `gzip_static on;` serve the `.br` and `.gz` files with no CPU cost.",
            "បន្ទាប់មក `brotli_static on;` និង `gzip_static on;` ផ្តល់ឯកសារ `.br` និង `.gz` ដោយមិនចំណាយ CPU។",
          ],
        },
      ),
    ],
    useCases: [
      ["Shave another 20% from a JavaScript bundle compared to gzip.", "កាត់បន្ថយ JavaScript bundle ថែម 20% ធៀបនឹង gzip។"],
      [
        "Docker image based on nginx with ngx_brotli built as dynamic modules.",
        "Docker image ផ្អែកលើ nginx ដែល ngx_brotli build ជា module ថាមវន្ត។",
      ],
    ],
    practices: [
      ["Dynamic level 4-6, static files pre-compressed at 11 during the build.", "ថាមវន្តកម្រិត 4-6 ឯកសារ static បង្ហាប់ទុកនៅ 11 ពេល build។"],
      [
        "Keep gzip enabled: HTTP (without TLS) clients and some bots never ask for Brotli.",
        "ទុក gzip បើក៖ client HTTP (គ្មាន TLS) និង bot ខ្លះមិនសុំ Brotli ទេ។",
      ],
      [
        "Build the module from the same nginx version as the binary; a version mismatch refuses to load.",
        "build module ពី nginx កំណែដូចគ្នានឹង binary; កំណែមិនត្រូវគ្នានឹងបដិសេធមិន load។",
      ],
    ],
    errors: [
      [
        ['`unknown directive "brotli"`', '`unknown directive "brotli"`'],
        ["The module is not loaded: no `load_module` line or not installed.", "module មិនត្រូវបាន load៖ គ្មានបន្ទាត់ `load_module` ឬមិនបានដំឡើង។"],
        [
          "Install the module, put the `load_module` lines at the top of `nginx.conf`.",
          "ដំឡើង module ដាក់បន្ទាត់ `load_module` នៅលើបំផុតនៃ `nginx.conf`។",
        ],
      ],
      [
        ["`module ... is not binary compatible`", "`module ... is not binary compatible`"],
        [
          "The `.so` was built for another nginx version or other configure flags.",
          "`.so` ត្រូវបាន build សម្រាប់កំណែ nginx ផ្សេង ឬ configure flag ផ្សេង។",
        ],
        [
          "Rebuild it with `./configure --with-compat --add-dynamic-module=...` against the exact nginx source.",
          "build ឡើងវិញដោយ `./configure --with-compat --add-dynamic-module=...` លើ source nginx ដែលត្រូវគ្នា។",
        ],
      ],
      [
        ["Brotli never appears in responses", "Brotli មិនលេចក្នុងចម្លើយទេ"],
        ["Plain HTTP request: browsers send `br` only over HTTPS.", "សំណើ HTTP ធម្មតា៖ កម្មវិធីរុករកផ្ញើ `br` តែលើ HTTPS។"],
        ["Test with `curl -H 'Accept-Encoding: br' https://...`.", "សាកល្បងដោយ `curl -H 'Accept-Encoding: br' https://...`។"],
      ],
    ],
    security: [
      [
        "Third-party modules run inside the worker with full privileges: take ngx_brotli only from the official repository or your distribution and rebuild when nginx is updated.",
        "module ខាងក្រៅដំណើរការក្នុង worker ដោយសិទ្ធិពេញ៖ យក ngx_brotli ពី repository ផ្លូវការ ឬ distribution របស់អ្នក ហើយ build ឡើងវិញពេល nginx ធ្វើបច្ចុប្បន្នភាព។",
      ],
      ["The BREACH note of gzip applies to Brotli as well.", "កំណត់ចំណាំ BREACH របស់ gzip ក៏ប្រើចំពោះ Brotli ដែរ។"],
    ],
    compat: [
      [
        "ngx_brotli",
        [
          "Third-party module (github.com/google/ngx_brotli). Not in the official nginx.org binaries, not in NGINX Plus (it has its own packaged dynamic module `nginx-plus-module-brotli`).",
          "module ខាងក្រៅ (github.com/google/ngx_brotli)។ មិនមានក្នុង binary nginx.org ផ្លូវការ។ NGINX Plus មាន module ថាមវន្តផ្ទាល់ខ្លួន `nginx-plus-module-brotli`។",
        ],
      ],
    ],
    verify: [
      [
        ["Is the module present?", "តើមាន module ឬទេ?"],
        "nginx -V 2>&1 | tr ' ' '\\n' | grep -i brotli; ls /usr/lib/nginx/modules 2>/dev/null | grep -i brotli",
      ],
      [["Ask for Brotli", "សុំ Brotli"], "curl -sI -H 'Accept-Encoding: br' https://example.com/ | grep -i content-encoding"],
    ],
    checkConfig: true,
    links: [
      [["ngx_brotli on GitHub", "ngx_brotli នៅ GitHub"], "https://github.com/google/ngx_brotli"],
      [["RFC 7932: Brotli", "RFC 7932: Brotli"], "https://www.rfc-editor.org/rfc/rfc7932"],
      [["Dynamic modules in nginx", "module ថាមវន្តក្នុង nginx"], "https://nginx.org/en/docs/ngx_core_module.html#load_module"],
    ],
    related: [
      "nginx-gzip-compression-generator",
      "nginx-compression-checker",
      "nginx-docker-nginx-generator",
      "nginx-version-checker",
      "nginx-static-file-cache-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ proxy buffers
  {
    slug: "nginx-proxy-buffer-generator",
    overview: [
      "Calculates the proxy buffer directives `proxy_buffer_size`, `proxy_buffers`, `proxy_busy_buffers_size`, `proxy_max_temp_file_size`, `proxy_request_buffering` and `client_body_buffer_size` for four profiles: balanced, large headers, streaming and downloads.",
      "គណនា directive buffer របស់ proxy គឺ `proxy_buffer_size`, `proxy_buffers`, `proxy_busy_buffers_size`, `proxy_max_temp_file_size`, `proxy_request_buffering` និង `client_body_buffer_size` សម្រាប់ profile បួន៖ ធម្មតា, header ធំ, streaming និងទាញយក។",
    ],
    purpose: [
      "nginx reads the backend answer into memory buffers so the backend is freed quickly even when the client is slow. Too small buffers spill to temporary files on disk (slow), and too big buffers waste memory per connection. Streaming (SSE) needs buffering off.",
      "nginx អានចម្លើយ backend ចូល buffer អង្គចងចាំ ដូច្នេះ backend ត្រូវបានដោះលែងលឿនទោះ client យឺត។ buffer តូចពេកហៀរទៅឯកសារបណ្ដោះអាសន្នលើថាស (យឺត) ហើយ buffer ធំពេកខ្ជះខ្ជាយអង្គចងចាំក្នុងមួយការតភ្ជាប់។ Streaming (SSE) ត្រូវការបិទ buffering។",
    ],
    whenToUse: [
      "Use it when the error log says `upstream sent too big header` or `an upstream response is buffered to a temporary file`, when big cookies or JWTs break requests (`502`), or when server-sent events arrive in bursts.",
      "ប្រើពេល error log និយាយថា `upstream sent too big header` ឬ `an upstream response is buffered to a temporary file` ពេល cookie ធំ ឬ JWT ធ្វើឲ្យសំណើខូច (`502`) ឬពេល server-sent event មកជាកញ្ចប់។",
    ],
    steps: [
      [
        "Pick a profile: `default`, `large-headers`, `streaming` or `downloads`.",
        "ជ្រើស profile៖ `default`, `large-headers`, `streaming` ឬ `downloads`។",
      ],
      [
        "Adjust `bufferSize` (must hold the whole response header), `buffers` and `busy`.",
        "កែ `bufferSize` (ត្រូវផ្ទុក header ចម្លើយទាំងមូល) `buffers` និង `busy`។",
      ],
      [
        "Choose whether temporary files are allowed (`maxTemp`, 0 = never) and whether request bodies are buffered.",
        "ជ្រើសថាតើអនុញ្ញាតឯកសារបណ្ដោះអាសន្នឬអត់ (`maxTemp` 0 = មិនដែល) និងថាតើ body សំណើត្រូវ buffer ឬអត់។",
      ],
      ["Copy into the location that proxies, test and reload.", "ចម្លងទៅក្នុង location ដែល proxy សាកល្បង រួច reload។"],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name of the generated server.", "server_name នៃម៉ាស៊ីនមេដែលបានបង្កើត។"], "example.com"],
      ["backend", ["Backend URL for `proxy_pass`.", "URL backend សម្រាប់ `proxy_pass`។"], "http://127.0.0.1:3000"],
      [
        "profile",
        [
          "Starting values: `large-headers` raises `proxy_buffer_size`; `streaming` turns `proxy_buffering` off; `downloads` uses big buffers and temp files.",
          "តម្លៃចាប់ផ្តើម៖ `large-headers` បង្កើន `proxy_buffer_size`; `streaming` បិទ `proxy_buffering`; `downloads` ប្រើ buffer ធំនិងឯកសារបណ្ដោះអាសន្ន។",
        ],
        "default",
        ["default", "large-headers", "streaming", "downloads"],
      ],
      [
        "bufferSize",
        [
          "`proxy_buffer_size`: holds the first part of the answer (status line and headers).",
          "`proxy_buffer_size`៖ ផ្ទុកផ្នែកដំបូងនៃចម្លើយ (status line និង header)។",
        ],
        "8k",
      ],
      ["buffers", ["`proxy_buffers`: `count size`, per connection.", "`proxy_buffers`៖ `ចំនួន ទំហំ` ក្នុងមួយការតភ្ជាប់។"], "8 16k"],
      [
        "busy",
        [
          "`proxy_busy_buffers_size`: how much can be busy sending to the client while the rest is read. Must be below `size x count - one buffer`.",
          "`proxy_busy_buffers_size`៖ ចំនួនដែលអាចកំពុងផ្ញើទៅ client ពេលនៅសល់កំពុងអាន។ ត្រូវតូចជាង `ទំហំ x ចំនួន - buffer មួយ`។",
        ],
        "32k",
      ],
      ["maxTemp", ["`proxy_max_temp_file_size`; `0` disables temp files.", "`proxy_max_temp_file_size`; `0` បិទឯកសារបណ្ដោះអាសន្ន។"], "1024m"],
      ["tempWrite", ["`proxy_temp_file_write_size`.", "`proxy_temp_file_write_size`។"], "32k"],
      [
        "requestBuffering",
        [
          "`proxy_request_buffering on|off`: read the whole request body before contacting the backend.",
          "`proxy_request_buffering on|off`៖ អាន body សំណើទាំងមូលមុនទាក់ទង backend។",
        ],
        "true",
      ],
      ["clientBuffer", ["Adds `client_body_buffer_size 128k`.", "បន្ថែម `client_body_buffer_size 128k`។"], "true"],
    ],
    directives: [
      "proxy_buffering",
      "proxy_buffer_size",
      "proxy_buffers",
      "proxy_busy_buffers_size",
      "proxy_max_temp_file_size",
      "proxy_temp_file_write_size",
      "proxy_request_buffering",
      "client_body_buffer_size",
    ],
    basic: [
      ex(
        ["Larger header buffer for big cookies", "buffer header ធំជាងសម្រាប់ cookie ធំ"],
        `server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_buffer_size 16k;
        proxy_buffers 8 16k;
        proxy_busy_buffers_size 32k;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Server-sent events without buffering", "server-sent events ដោយគ្មាន buffering"],
        `server {
    listen 80;
    server_name example.com;

    location /events {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
        add_header X-Accel-Buffering no;
    }
}`,
        {
          description: [
            "The backend can also send `X-Accel-Buffering: no` to switch buffering off for one response.",
            "backend ក៏អាចផ្ញើ `X-Accel-Buffering: no` ដើម្បីបិទ buffering សម្រាប់ចម្លើយមួយ។",
          ],
        },
      ),
      ex(
        ["Large downloads through the proxy", "ការទាញយកធំតាម proxy"],
        `server {
    listen 80;
    server_name example.com;

    location /downloads/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_buffers 16 64k;
        proxy_busy_buffers_size 128k;
        proxy_max_temp_file_size 2048m;
        proxy_temp_file_write_size 128k;
    }
}`,
      ),
    ],
    useCases: [
      [
        "Fix `502` after login caused by a 6 KB `Set-Cookie` or JWT in the response headers.",
        "ជួសជុល `502` ក្រោយចូលគណនី ដែលបណ្ដាលមកពី `Set-Cookie` ឬ JWT 6 KB ក្នុង header ចម្លើយ។",
      ],
      ["Make a live dashboard (SSE, long polling) deliver events instantly.", "ធ្វើឲ្យ dashboard ផ្ទាល់ (SSE, long polling) ផ្តល់ event ភ្លាមៗ។"],
      [
        "Avoid temp files on a small SSD by setting `proxy_max_temp_file_size 0`.",
        "ជៀសវាងឯកសារបណ្ដោះអាសន្នលើ SSD តូចដោយកំណត់ `proxy_max_temp_file_size 0`។",
      ],
    ],
    practices: [
      [
        "Raise `proxy_buffer_size` first when header errors appear; raise `proxy_buffers` only for big bodies.",
        "បង្កើន `proxy_buffer_size` មុន ពេលមានកំហុស header; បង្កើន `proxy_buffers` តែសម្រាប់ body ធំ។",
      ],
      [
        "Memory per connection is `proxy_buffer_size + proxy_buffers`: 8 x 16k is 128 KB, multiplied by 10000 connections is 1.2 GB.",
        "អង្គចងចាំក្នុងមួយការតភ្ជាប់ = `proxy_buffer_size + proxy_buffers`៖ 8 x 16k = 128 KB គុណ 10000 ការតភ្ជាប់ = 1.2 GB។",
      ],
      [
        "Turn buffering off only per location (SSE, WebSocket upgrades), not globally.",
        "បិទ buffering តែក្នុង location (SSE, WebSocket) មិនមែនសកល។",
      ],
    ],
    errors: [
      [
        [
          "`upstream sent too big header while reading response header from upstream`",
          "`upstream sent too big header while reading response header from upstream`",
        ],
        ["The response header is larger than `proxy_buffer_size`.", "header ចម្លើយធំជាង `proxy_buffer_size`។"],
        [
          "Set `proxy_buffer_size 16k;` (or 32k) and `proxy_busy_buffers_size 32k;`.",
          "កំណត់ `proxy_buffer_size 16k;` (ឬ 32k) និង `proxy_busy_buffers_size 32k;`។",
        ],
      ],
      [
        [
          '`"proxy_busy_buffers_size" must be less than the size of all "proxy_buffers" minus one buffer`',
          '`"proxy_busy_buffers_size" must be less than the size of all "proxy_buffers" minus one buffer`',
        ],
        ["`busy` is too large for the buffers.", "`busy` ធំពេកសម្រាប់ buffer។"],
        [
          "Make `busy` smaller than `count x size - size` (for `8 16k` use up to 112k).",
          "ធ្វើឲ្យ `busy` តូចជាង `ចំនួន x ទំហំ - ទំហំ` (សម្រាប់ `8 16k` ប្រើបានដល់ 112k)។",
        ],
      ],
      [
        ["Events arrive in bursts", "event មកជាកញ្ចប់"],
        ["`proxy_buffering on` holds the data until a buffer is full.", "`proxy_buffering on` ទុកទិន្នន័យរហូតដល់ buffer ពេញ។"],
        [
          "Use `proxy_buffering off;` for that location or send `X-Accel-Buffering: no` from the application.",
          "ប្រើ `proxy_buffering off;` សម្រាប់ location នោះ ឬផ្ញើ `X-Accel-Buffering: no` ពីកម្មវិធី។",
        ],
      ],
    ],
    security: [
      [
        "Do not make buffers huge to hide a misbehaving backend: every connection can allocate them, so it becomes a memory exhaustion vector.",
        "កុំធ្វើ buffer ឲ្យធំដើម្បីបិទបាំង backend មិនប្រក្រតី៖ ការតភ្ជាប់ទាំងអស់អាចបម្រុងទុកវា ដូច្នេះវាក្លាយជាវ៉ិចទ័រអស់អង្គចងចាំ។",
      ],
      [
        "Large `client_body_buffer_size` combined with many slow clients increases memory use; keep `client_body_timeout` short.",
        "`client_body_buffer_size` ធំ រួមជាមួយ client យឺតច្រើន បង្កើនការប្រើអង្គចងចាំ; ទុក `client_body_timeout` ខ្លី។",
      ],
    ],
    verify: [
      [
        ["Look for buffering warnings", "រកការព្រមានអំពី buffering"],
        "sudo grep -E 'buffered to a temporary file|too big header' /var/log/nginx/error.log | tail",
      ],
      [["Measure header size of the backend", "វាស់ទំហំ header របស់ backend"], "curl -s -o /dev/null -D - http://127.0.0.1:3000/ | wc -c"],
    ],
    checkConfig: true,
    links: [
      [
        ["proxy_buffering and related directives", "proxy_buffering និង directive ពាក់ព័ន្ធ"],
        `${NGINX_ORG}http/ngx_http_proxy_module.html#proxy_buffering`,
      ],
      [["proxy_buffers directive", "directive proxy_buffers"], "https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffers"],
    ],
    related: [
      "nginx-timeout-config-generator",
      "nginx-file-upload-config-generator",
      "nginx-reverse-proxy-generator",
      "nginx-proxy-cache-generator",
      "nginx-error-troubleshooter",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ timeouts
  {
    slug: "nginx-timeout-config-generator",
    overview: [
      "Produces a consistent set of timeouts for the client side (`client_header_timeout`, `client_body_timeout`, `send_timeout`, `keepalive_timeout`) and the backend side (`proxy_connect_timeout`, `proxy_send_timeout`, `proxy_read_timeout`, `proxy_next_upstream_timeout`, `resolver_timeout`) from five profiles.",
      "បង្កើតសំណុំ timeout ដែលស្របគ្នាសម្រាប់ផ្នែក client (`client_header_timeout`, `client_body_timeout`, `send_timeout`, `keepalive_timeout`) និងផ្នែក backend (`proxy_connect_timeout`, `proxy_send_timeout`, `proxy_read_timeout`, `proxy_next_upstream_timeout`, `resolver_timeout`) ពី profile ប្រាំ។",
    ],
    purpose: [
      "Timeouts decide who waits for whom. Too long and slow clients (or a hanging backend) hold workers and connections; too short and legitimate slow requests fail with `504 Gateway Time-out` or `408`. A profile gives a coherent starting point per kind of application.",
      "Timeout កំណត់ថានរណារង់ចាំនរណា។ វែងពេក client យឺត (ឬ backend ជាប់គាំង) កាន់ worker និងការតភ្ជាប់; ខ្លីពេក សំណើយឺតស្របច្បាប់បរាជ័យដោយ `504 Gateway Time-out` ឬ `408`។ profile ផ្តល់ចំណុចចាប់ផ្តើមស្របគ្នាសម្រាប់ប្រភេទកម្មវិធីនីមួយៗ។",
    ],
    whenToUse: [
      "Use it when you see `504` or `upstream timed out (110: Connection timed out)`, when a report or export runs longer than 60 seconds, or when you harden a public server against slowloris.",
      "ប្រើពេលឃើញ `504` ឬ `upstream timed out (110: Connection timed out)` ពេលរបាយការណ៍ ឬការនាំចេញដំណើរការលើស 60 វិនាទី ឬពេលពង្រឹងម៉ាស៊ីនមេសាធារណៈប្រឆាំង slowloris។",
    ],
    steps: [
      [
        "Pick the profile: `web`, `api` (fail fast), `slow` (reports), `realtime` (WebSocket) or `custom`.",
        "ជ្រើស profile៖ `web`, `api` (បរាជ័យលឿន) `slow` (របាយការណ៍) `realtime` (WebSocket) ឬ `custom`។",
      ],
      [
        "With `custom`, enter your own values; every value must be a time such as `500ms`, `30s`, `5m`.",
        "ជាមួយ `custom` បញ្ចូលតម្លៃផ្ទាល់ខ្លួន; តម្លៃទាំងអស់ត្រូវជាពេលដូច `500ms`, `30s`, `5m`។",
      ],
      [
        "Set `nextTimeout` if you have several backends so a failing one is skipped quickly.",
        "កំណត់ `nextTimeout` បើអ្នកមាន backend ច្រើន ដើម្បីរំលង backend ដែលបរាជ័យលឿន។",
      ],
      ["Apply, reload and watch the error log for `timed out`.", "អនុវត្ត reload រួចមើល error log រក `timed out`។"],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name of the generated server.", "server_name នៃម៉ាស៊ីនមេដែលបានបង្កើត។"], "example.com"],
      ["backend", ["Backend URL.", "URL backend។"], "http://127.0.0.1:3000"],
      ["profile", ["Starting values for the whole set.", "តម្លៃចាប់ផ្តើមសម្រាប់សំណុំទាំងមូល។"], "web", ["web", "api", "slow", "realtime", "custom"]],
      [
        "connectTimeout",
        [
          "`proxy_connect_timeout`: time to open the TCP connection to the backend. Keep it short (3-5s); more than 75s has no effect.",
          "`proxy_connect_timeout`៖ ពេលបើកការតភ្ជាប់ TCP ទៅ backend។ ទុកខ្លី (3-5s); លើស 75s គ្មានអានុភាព។",
        ],
        "5s",
      ],
      [
        "readTimeout",
        [
          "`proxy_read_timeout`: maximum silence between two reads of the answer, not the total time.",
          "`proxy_read_timeout`៖ ភាពស្ងប់ស្ងាត់អតិបរមារវាងការអានចម្លើយពីរដង មិនមែនពេលសរុបទេ។",
        ],
        "60s",
      ],
      [
        "sendTimeout",
        [
          "`proxy_send_timeout`: silence between two writes of the request to the backend.",
          "`proxy_send_timeout`៖ ភាពស្ងប់ស្ងាត់រវាងការសរសេរសំណើទៅ backend ពីរដង។",
        ],
        "60s",
      ],
      [
        "clientHeader",
        ["`client_header_timeout`: time to receive the request headers.", "`client_header_timeout`៖ ពេលទទួល header សំណើ។"],
        "15s",
      ],
      [
        "clientBody",
        [
          "`client_body_timeout`: silence between two reads of the request body.",
          "`client_body_timeout`៖ ភាពស្ងប់ស្ងាត់រវាងការអាន body សំណើពីរដង។",
        ],
        "30s",
      ],
      [
        "clientSend",
        ["`send_timeout`: silence between two writes to the client.", "`send_timeout`៖ ភាពស្ងប់ស្ងាត់រវាងការសរសេរទៅ client ពីរដង។"],
        "30s",
      ],
      [
        "keepalive",
        ["`keepalive_timeout`: how long an idle client connection stays open.", "`keepalive_timeout`៖ រយៈពេលដែលការតភ្ជាប់ client ទំនេរនៅបើក។"],
        "65s",
      ],
      ["resolver", ["`resolver_timeout` for DNS lookups.", "`resolver_timeout` សម្រាប់ការស្វែងរក DNS។"], "5s"],
      [
        "nextTimeout",
        [
          "`proxy_next_upstream_timeout`: total time allowed to try another backend (0 = no limit).",
          "`proxy_next_upstream_timeout`៖ ពេលសរុបដែលអនុញ្ញាតឲ្យសាកល្បង backend ផ្សេង (0 = គ្មានដែនកំណត់)។",
        ],
        "10s",
      ],
      ["lingering", ["Adds a shorter `lingering_timeout`.", "បន្ថែម `lingering_timeout` ខ្លីជាង។"], "false"],
    ],
    directives: [
      "proxy_connect_timeout",
      "proxy_read_timeout",
      "proxy_send_timeout",
      "client_header_timeout",
      "client_body_timeout",
      "send_timeout",
      "keepalive_timeout",
      "resolver_timeout",
      "proxy_next_upstream_timeout",
      "lingering_timeout",
    ],
    basic: [
      ex(
        ["Web application defaults", "លំនាំដើមសម្រាប់កម្មវិធីវែប"],
        `events {}

http {
    client_header_timeout 15s;
    client_body_timeout 30s;
    send_timeout 30s;
    keepalive_timeout 65s;

    server {
        listen 80;
        server_name example.com;

        location / {
            proxy_pass http://127.0.0.1:3000;
            proxy_connect_timeout 5s;
            proxy_send_timeout 60s;
            proxy_read_timeout 60s;
        }
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Long reports plus a fast API on the same host", "របាយការណ៍វែង និង API លឿននៅម៉ាស៊ីនតែមួយ"],
        `upstream api {
    server 127.0.0.1:3000;
    server 127.0.0.1:3001;
}

server {
    listen 80;
    server_name example.com;

    location /api/ {
        proxy_pass http://api;
        proxy_connect_timeout 2s;
        proxy_send_timeout 10s;
        proxy_read_timeout 10s;
        proxy_next_upstream error timeout http_502 http_503;
        proxy_next_upstream_timeout 8s;
    }

    location /reports/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_connect_timeout 5s;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}`,
      ),
    ],
    useCases: [
      [
        "Stop `504` on a CSV export that takes 3 minutes: `proxy_read_timeout 600s` on that location only.",
        "បញ្ឈប់ `504` លើការនាំចេញ CSV ដែលចំណាយ 3 នាទី៖ `proxy_read_timeout 600s` លើ location នោះតែប៉ុណ្ណោះ។",
      ],
      ["Fail over within 2 seconds to the second backend of an API.", "ប្តូរទៅ backend ទីពីរនៃ API ក្នុង 2 វិនាទី។"],
      [
        "Reduce the damage of slow-header attacks with `client_header_timeout 10s`.",
        "កាត់បន្ថយការខូចខាតនៃការវាយប្រហារ header យឺតដោយ `client_header_timeout 10s`។",
      ],
    ],
    practices: [
      ["Raise the timeout only for the location that needs it, never globally.", "បង្កើន timeout តែសម្រាប់ location ដែលត្រូវការ មិនមែនសកល។"],
      [
        "Make the backend timeout slightly longer than the application's own timeout so you see the application's error, not nginx's.",
        "ធ្វើឲ្យ timeout របស់ backend វែងជាង timeout របស់កម្មវិធីបន្តិច ដើម្បីឃើញកំហុសរបស់កម្មវិធី មិនមែនរបស់ nginx។",
      ],
      [
        "For jobs longer than a minute prefer a queue and polling instead of a longer timeout.",
        "សម្រាប់ការងារវែងជាងមួយនាទី ពេញចិត្តជួរងារ និង polling ជំនួស timeout វែងជាង។",
      ],
    ],
    errors: [
      [
        [
          "`504 Gateway Time-out` / `upstream timed out (110: Connection timed out) while reading response header`",
          "`504 Gateway Time-out` / `upstream timed out (110: Connection timed out) while reading response header`",
        ],
        ["The backend needs longer than `proxy_read_timeout`.", "backend ត្រូវការពេលវែងជាង `proxy_read_timeout`។"],
        [
          "Raise `proxy_read_timeout` for that location, or speed up the backend.",
          "បង្កើន `proxy_read_timeout` សម្រាប់ location នោះ ឬធ្វើឲ្យ backend លឿនឡើង។",
        ],
      ],
      [
        ["`408 Request Time-out` in the access log", "`408 Request Time-out` ក្នុង access log"],
        ["The client was too slow to send headers or body.", "client យឺតពេកក្នុងការផ្ញើ header ឬ body។"],
        [
          "Check slow mobile clients, upload size and raise `client_body_timeout` for upload locations only.",
          "ពិនិត្យ client ទូរស័ព្ទយឺត ទំហំ upload ហើយបង្កើន `client_body_timeout` តែសម្រាប់ location upload។",
        ],
      ],
      [
        ["`upstream timed out (110) while connecting to upstream`", "`upstream timed out (110) while connecting to upstream`"],
        ["The backend is down, firewalled or overloaded.", "backend ធ្លាក់ ត្រូវ firewall ទប់ ឬផ្ទុកលើស។"],
        [
          "`curl -v http://backend:port/` from the nginx host; fix the backend; keep `proxy_connect_timeout` short.",
          "`curl -v http://backend:port/` ពីម៉ាស៊ីន nginx; ជួសជុល backend; ទុក `proxy_connect_timeout` ខ្លី។",
        ],
      ],
    ],
    security: [
      [
        "Short `client_header_timeout` and `client_body_timeout` are the main defence against slowloris style attacks.",
        "`client_header_timeout` និង `client_body_timeout` ខ្លី ជាការការពារចម្បងប្រឆាំងការវាយប្រហារបែប slowloris។",
      ],
      [
        "Very long `proxy_read_timeout` values let a few requests hold backend workers for minutes: combine them with `limit_req` and `limit_conn`.",
        "តម្លៃ `proxy_read_timeout` វែងខ្លាំងអនុញ្ញាតឲ្យសំណើមួយចំនួនកាន់ worker backend ជាច្រើននាទី៖ ប្រើជាមួយ `limit_req` និង `limit_conn`។",
      ],
    ],
    verify: [
      [
        ["Time a slow endpoint", "វាស់ពេល endpoint យឺត"],
        "curl -s -o /dev/null -w 'connect=%{time_connect} ttfb=%{time_starttransfer} total=%{time_total}\\n' https://example.com/reports/big",
      ],
      [["Search the error log for timeouts", "ស្វែងរក timeout ក្នុង error log"], "sudo grep -E 'timed out' /var/log/nginx/error.log | tail"],
    ],
    checkConfig: true,
    links: [
      [["proxy_read_timeout", "proxy_read_timeout"], `${NGINX_ORG}http/ngx_http_proxy_module.html#proxy_read_timeout`],
      [
        ["RFC 9110: 504 Gateway Timeout", "RFC 9110: 504 Gateway Timeout"],
        "https://www.rfc-editor.org/rfc/rfc9110#name-504-gateway-timeout",
      ],
    ],
    related: [
      "nginx-keepalive-config-generator",
      "nginx-proxy-buffer-generator",
      "nginx-upstream-response-analyzer",
      "nginx-error-troubleshooter",
      "nginx-websocket-proxy-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ keepalive
  {
    slug: "nginx-keepalive-config-generator",
    overview: [
      "Generates the client keep-alive settings (`keepalive_timeout`, `keepalive_requests`, `keepalive_time`), the upstream keep-alive pool (`keepalive`, `keepalive_timeout`, `keepalive_requests` inside `upstream`) and the TCP options (`sendfile`, `tcp_nodelay`, `tcp_nopush`, `reset_timedout_connection`).",
      "បង្កើតការកំណត់ keep-alive របស់ client (`keepalive_timeout`, `keepalive_requests`, `keepalive_time`) ក្រុមការតភ្ជាប់ keep-alive ទៅ upstream (`keepalive`, `keepalive_timeout`, `keepalive_requests` ក្នុង `upstream`) និងជម្រើស TCP (`sendfile`, `tcp_nodelay`, `tcp_nopush`, `reset_timedout_connection`)។",
    ],
    purpose: [
      "Opening a TCP connection (and TLS) costs round trips. Keeping connections open to clients and to backends removes that cost for every following request, which lowers latency and CPU. The upstream pool needs `proxy_http_version 1.1` and an empty `Connection` header, which the tool adds.",
      "ការបើកការតភ្ជាប់ TCP (និង TLS) ចំណាយ round trip។ ការរក្សាការតភ្ជាប់បើកទៅ client និង backend លុបចំណាយនោះសម្រាប់គ្រប់សំណើបន្ទាប់ ដែលកាត់បន្ថយ latency និង CPU។ ក្រុមការតភ្ជាប់ upstream ត្រូវការ `proxy_http_version 1.1` និង header `Connection` ទទេ ដែលឧបករណ៍បន្ថែមឲ្យ។",
    ],
    whenToUse: [
      "Use it for every reverse proxy in front of an HTTP backend. If you see thousands of `TIME_WAIT` sockets on the nginx host (`ss -s`), upstream keep-alive is missing.",
      "ប្រើសម្រាប់ reverse proxy ទាំងអស់នៅមុខ backend HTTP។ បើឃើញ socket `TIME_WAIT` រាប់ពាន់លើម៉ាស៊ីន nginx (`ss -s`) មានន័យថាខ្វះ upstream keep-alive។",
    ],
    steps: [
      ["List the backend servers (`host:port` separated by spaces).", "ដាក់បញ្ជី backend (`host:port` ដកឃ្លា)។"],
      [
        "Choose the client idle timeout and the maximum number of requests per client connection.",
        "ជ្រើស idle timeout របស់ client និងចំនួនសំណើអតិបរមាក្នុងមួយការតភ្ជាប់ client។",
      ],
      [
        "Set `upstreamConnections` (idle connections per worker; 0 turns the pool off). 32 is typical.",
        "កំណត់ `upstreamConnections` (ការតភ្ជាប់ទំនេរក្នុងមួយ worker; 0 បិទ pool)។ 32 ជាទូទៅ។",
      ],
      [
        "Apply and check with `ss -tan state established '( dport = :3000 )'`.",
        "អនុវត្តហើយពិនិត្យដោយ `ss -tan state established '( dport = :3000 )'`។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name of the generated server.", "server_name នៃម៉ាស៊ីនមេដែលបានបង្កើត។"], "example.com"],
      [
        "servers",
        ["Backend servers for the `upstream app` block.", "backend សម្រាប់ block `upstream app`។"],
        "10.0.0.11:8080 10.0.0.12:8080",
      ],
      ["clientTimeout", ["Client `keepalive_timeout`.", "`keepalive_timeout` របស់ client។"], "65s"],
      ["clientRequests", ["Client `keepalive_requests`.", "`keepalive_requests` របស់ client។"], "1000", ["1-1000000"]],
      [
        "clientTime",
        [
          "`keepalive_time` (1.19.10+): maximum lifetime of a client connection.",
          "`keepalive_time` (1.19.10+)៖ អាយុអតិបរមានៃការតភ្ជាប់ client។",
        ],
        "1h",
      ],
      [
        "upstreamConnections",
        [
          "`keepalive N` in `upstream`: idle connections cached per worker.",
          "`keepalive N` ក្នុង `upstream`៖ ការតភ្ជាប់ទំនេរដែលរក្សាក្នុងមួយ worker។",
        ],
        "32",
        ["0-4096"],
      ],
      ["upstreamTimeout", ["Upstream `keepalive_timeout` (1.15.3+).", "`keepalive_timeout` របស់ upstream (1.15.3+)។"], "60s"],
      [
        "upstreamRequests",
        ["Upstream `keepalive_requests` (1.15.3+).", "`keepalive_requests` របស់ upstream (1.15.3+)។"],
        "1000",
        ["1-1000000"],
      ],
      [
        "tcp",
        ["Adds `sendfile on`, `tcp_nodelay on`, `tcp_nopush on`.", "បន្ថែម `sendfile on`, `tcp_nodelay on`, `tcp_nopush on`។"],
        "true",
      ],
      ["resetTimedOut", ["Adds `reset_timedout_connection on`.", "បន្ថែម `reset_timedout_connection on`។"], "true"],
    ],
    directives: [
      "keepalive_timeout",
      "keepalive_requests",
      "keepalive_time",
      "keepalive",
      "reset_timedout_connection",
      "tcp_nodelay",
      "tcp_nopush",
      "sendfile",
      "proxy_http_version",
    ],
    basic: [
      ex(
        ["Client keep-alive only", "keep-alive របស់ client តែប៉ុណ្ណោះ"],
        `keepalive_timeout 65s;
keepalive_requests 1000;
keepalive_time 1h;
sendfile on;
tcp_nodelay on;
tcp_nopush on;
reset_timedout_connection on;`,
      ),
    ],
    advanced: [
      ex(
        ["Upstream pool with HTTP/1.1", "ក្រុមការតភ្ជាប់ upstream ជាមួយ HTTP/1.1"],
        `upstream app {
    server 10.0.0.11:8080;
    server 10.0.0.12:8080;
    keepalive 32;
    keepalive_timeout 60s;
    keepalive_requests 1000;
}

server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "Without `proxy_http_version 1.1` and the empty `Connection` header nginx closes the backend connection after each request (HTTP/1.0).",
            "បើគ្មាន `proxy_http_version 1.1` និង header `Connection` ទទេ nginx បិទការតភ្ជាប់ backend បន្ទាប់ពីសំណើនីមួយៗ (HTTP/1.0)។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Cut backend latency by 1-3 ms per request and remove `TIME_WAIT` build-up on a busy proxy.",
        "កាត់បន្ថយ latency backend 1-3 ms ក្នុងមួយសំណើ និងលុបការកកកុញ `TIME_WAIT` លើ proxy មមាញឹក។",
      ],
      [
        "Keep HTTPS backends warm: the pool skips the TLS handshake to the backend.",
        "ធ្វើឲ្យ backend HTTPS នៅក្តៅ៖ pool រំលង TLS handshake ទៅ backend។",
      ],
    ],
    practices: [
      [
        "`keepalive` is per worker: with 8 workers and `keepalive 32` up to 256 idle connections are held to the backend. Check the backend's limit.",
        "`keepalive` ជារបស់មួយ worker៖ ជាមួយ 8 worker និង `keepalive 32` រក្សាបានដល់ 256 ការតភ្ជាប់ទំនេរទៅ backend។ ពិនិត្យដែនកំណត់របស់ backend។",
      ],
      [
        "Keep the nginx upstream `keepalive_timeout` below the idle timeout of the backend, otherwise nginx reuses connections the backend has already closed (`502`).",
        "ទុក `keepalive_timeout` របស់ upstream ក្នុង nginx តិចជាង idle timeout របស់ backend បើមិនដូច្នេះ nginx ប្រើការតភ្ជាប់ដែល backend បានបិទរួច (`502`)។",
      ],
      [
        "Do not set `keepalive_timeout 0` on a public server: every request then pays the TCP and TLS handshake.",
        "កុំកំណត់ `keepalive_timeout 0` លើម៉ាស៊ីនមេសាធារណៈ៖ គ្រប់សំណើនឹងចំណាយ handshake TCP និង TLS។",
      ],
    ],
    errors: [
      [
        ["Sporadic `502` with `upstream prematurely closed connection`", "`502` ម្តងម្កាលជាមួយ `upstream prematurely closed connection`"],
        [
          "The backend closed an idle pooled connection just as nginx reused it.",
          "backend បិទការតភ្ជាប់ pool ដែលទំនេរ ពេលដែល nginx ប្រើវាម្តងទៀត។",
        ],
        [
          "Lower the nginx upstream `keepalive_timeout` (e.g. 30s) below the backend timeout, or raise the backend's.",
          "បន្ថយ `keepalive_timeout` របស់ upstream ក្នុង nginx (ឧ. 30s) ឲ្យតិចជាង timeout របស់ backend ឬបង្កើនរបស់ backend។",
        ],
      ],
      [
        ['`unknown directive "keepalive_time"`', '`unknown directive "keepalive_time"`'],
        ["nginx older than 1.19.10.", "nginx ចាស់ជាង 1.19.10។"],
        ["Select your real version; the tool then leaves the directive out and says so.", "ជ្រើសកំណែពិតរបស់អ្នក; ឧបករណ៍នឹងដកវាចេញ ហើយប្រាប់។"],
      ],
      [
        ["`TIME_WAIT` still grows", "`TIME_WAIT` នៅតែកើនឡើង"],
        [
          "`proxy_http_version 1.1` or the empty `Connection` header is missing in the location.",
          "ខ្វះ `proxy_http_version 1.1` ឬ header `Connection` ទទេក្នុង location។",
        ],
        [
          "Add both lines to the location that has `proxy_pass http://app;`.",
          "បន្ថែមទាំងពីរបន្ទាត់ទៅ location ដែលមាន `proxy_pass http://app;`។",
        ],
      ],
    ],
    security: [
      [
        "Long client keep-alive with huge `keepalive_requests` lets idle clients hold file descriptors: keep `keepalive_timeout` at 30-75s on public servers.",
        "keep-alive របស់ client វែងជាមួយ `keepalive_requests` ធំ អនុញ្ញាតឲ្យ client ទំនេរកាន់ file descriptor៖ ទុក `keepalive_timeout` នៅ 30-75s លើម៉ាស៊ីនមេសាធារណៈ។",
      ],
      [
        "`keepalive_time` limits how long one connection lives, which also bounds the lifetime of TLS sessions negotiated on it.",
        "`keepalive_time` កំណត់រយៈពេលដែលការតភ្ជាប់មួយរស់ ដែលក៏កំណត់អាយុ TLS session ផងដែរ។",
      ],
    ],
    verify: [
      [["Count connections to the backend", "រាប់ការតភ្ជាប់ទៅ backend"], "ss -tan state established '( dport = :8080 )' | wc -l"],
      [["Summary of sockets including TIME_WAIT", "សង្ខេប socket រួមទាំង TIME_WAIT"], "ss -s"],
    ],
    checkConfig: true,
    links: [
      [
        ["Module ngx_http_upstream_module: keepalive", "Module ngx_http_upstream_module: keepalive"],
        `${NGINX_ORG}http/ngx_http_upstream_module.html#keepalive`,
      ],
      [
        ["Keepalive connections to upstream servers", "Keepalive connections to upstream servers"],
        "https://nginx.org/en/docs/http/ngx_http_upstream_module.html#keepalive",
      ],
    ],
    related: [
      "nginx-timeout-config-generator",
      "nginx-load-balancer-generator",
      "nginx-worker-connection-calculator",
      "nginx-upstream-response-analyzer",
      "nginx-http-protocol-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ worker process calculator
  {
    slug: "nginx-worker-process-calculator",
    overview: [
      "Calculates `worker_processes`, `worker_connections`, `worker_rlimit_nofile`, optional `worker_cpu_affinity` and `multi_accept` from your CPU cores, RAM, workload type (static files, reverse proxy, TLS termination, PHP/app server), expected clients and the current `ulimit -n`.",
      "គណនា `worker_processes`, `worker_connections`, `worker_rlimit_nofile`, `worker_cpu_affinity` និង `multi_accept` ជាជម្រើស ពី CPU core, RAM, ប្រភេទបន្ទុក (ឯកសារ static, reverse proxy, TLS termination, PHP/app server) client ដែលរំពឹង និង `ulimit -n` បច្ចុប្បន្ន។",
    ],
    purpose: [
      "These three numbers decide how many clients a node serves before it refuses connections. The tool shows the reasoning (descriptors per client, memory estimate, your current limit) so you can defend the numbers in a review.",
      "លេខទាំងបីនេះកំណត់ចំនួន client ដែល node បម្រើមុនបដិសេធការតភ្ជាប់។ ឧបករណ៍បង្ហាញហេតុផល (descriptor ក្នុងមួយ client ការប៉ាន់ស្មានអង្គចងចាំ ដែនកំណត់បច្ចុប្បន្ន) ដូច្នេះអ្នកអាចការពារលេខក្នុងការត្រួតពិនិត្យ។",
    ],
    whenToUse: [
      "Use it when you size a new server, move to a bigger machine, or see `worker_connections are not enough` or `Too many open files` in the error log.",
      "ប្រើពេលកំណត់ទំហំម៉ាស៊ីនមេថ្មី ប្តូរទៅម៉ាស៊ីនធំជាង ឬឃើញ `worker_connections are not enough` ឬ `Too many open files` ក្នុង error log។",
    ],
    steps: [
      ["Enter the CPU cores (`nproc`) and the RAM nginx may use.", "បញ្ចូល CPU core (`nproc`) និង RAM ដែល nginx អាចប្រើ។"],
      [
        "Choose the workload; it sets descriptors per client and memory per connection.",
        "ជ្រើសបន្ទុក; វាកំណត់ descriptor ក្នុងមួយ client និងអង្គចងចាំក្នុងមួយការតភ្ជាប់។",
      ],
      [
        "Enter the peak clients you expect and your `ulimit -n` (`cat /proc/$(pgrep -o nginx)/limits | grep 'open files'`).",
        "បញ្ចូល client កំពូលដែលរំពឹង និង `ulimit -n` (`cat /proc/$(pgrep -o nginx)/limits | grep 'open files'`)។",
      ],
      [
        "Copy the `main` and `events` lines to `nginx.conf` and raise the OS limit as the notes say (`LimitNOFILE` in systemd).",
        "ចម្លងបន្ទាត់ `main` និង `events` ទៅ `nginx.conf` ហើយបង្កើនដែនកំណត់ OS តាមកំណត់ចំណាំ (`LimitNOFILE` ក្នុង systemd)។",
      ],
    ],
    common: ["nginxVersion", "edition"],
    options: [
      [
        "cores",
        ["Number of CPU cores. nginx starts one worker per core.", "ចំនួន CPU core។ nginx ចាប់ផ្តើម worker មួយក្នុងមួយ core។"],
        "4",
        ["1-512"],
      ],
      [
        "ramGb",
        ["RAM available to nginx in GB, used for the memory estimate.", "RAM ដែល nginx ប្រើបានជា GB សម្រាប់ការប៉ាន់ស្មានអង្គចងចាំ។"],
        "4",
        ["1-4096"],
      ],
      [
        "workload",
        [
          "Static files (small memory per connection), reverse proxy, TLS termination or PHP/app server; changes memory per connection and descriptors per client.",
          "ឯកសារ static, reverse proxy, TLS termination ឬ PHP/app server; ប្តូរអង្គចងចាំក្នុងមួយការតភ្ជាប់ និង descriptor ក្នុងមួយ client។",
        ],
        "proxy",
        ["static", "proxy", "tls", "php"],
      ],
      ["clients", ["Peak concurrent clients.", "client ស្របគ្នាកំពូល។"], "10000", ["1-10000000"]],
      ["ulimit", ["Your current open-files limit (`ulimit -n`).", "ដែនកំណត់ឯកសារបើកបច្ចុប្បន្ន (`ulimit -n`)។"], "1024", ["256-10000000"]],
      ["pinCpu", ["Adds `worker_cpu_affinity auto`.", "បន្ថែម `worker_cpu_affinity auto`។"], "false"],
      ["multiAccept", ["Adds `multi_accept on` in `events`.", "បន្ថែម `multi_accept on` ក្នុង `events`។"], "false"],
    ],
    directives: ["worker_processes", "worker_connections", "worker_rlimit_nofile", "worker_cpu_affinity", "multi_accept", "use"],
    basic: [
      ex(
        ["4 cores, 10000 clients behind a proxy", "4 core, 10000 client ក្រោយ proxy"],
        `worker_processes auto;
worker_rlimit_nofile 10240;

events {
    worker_connections 8192;
    use epoll;
}`,
        {
          description: [
            "Result of the default inputs: 10000 clients x 2 descriptors per client / 4 workers = 5000 per worker, rounded up to the next power of two (8192). The limit is twice that.",
            "លទ្ធផលនៃ input លំនាំដើម៖ 10000 client x 2 descriptor / 4 worker = 5000 ក្នុងមួយ worker ប៉ាន់ឡើងទៅអំណាចពីរបន្ទាប់ (8192)។ ដែនកំណត់ពីរដងនៃនោះ។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Raise the OS limit for the systemd service", "បង្កើនដែនកំណត់ OS សម្រាប់សេវា systemd"],
        `sudo systemctl edit nginx
# add in the editor:
[Service]
LimitNOFILE=65535

sudo systemctl daemon-reload && sudo systemctl restart nginx
cat /proc/$(pgrep -o nginx)/limits | grep 'open files'`,
        { lang: "bash", output: "Max open files            65535                65535                files" },
      ),
      ex(
        ["16 cores, 100000 clients", "16 core, 100000 client"],
        `worker_processes auto;
worker_cpu_affinity auto;
worker_rlimit_nofile 32768;

events {
    worker_connections 16384;
    multi_accept on;
    use epoll;
}`,
      ),
    ],
    useCases: [
      [
        "Size a TLS terminator for 50000 concurrent clients on a 16 core machine.",
        "កំណត់ទំហំ TLS terminator សម្រាប់ 50000 client ស្របគ្នាលើម៉ាស៊ីន 16 core។",
      ],
      [
        "Prove that a container with 2 CPUs and 1 GB RAM cannot serve more than a computed number of clients.",
        "បង្ហាញថា container ដែលមាន 2 CPU និង 1 GB RAM មិនអាចបម្រើ client លើសចំនួនដែលបានគណនា។",
      ],
    ],
    practices: [
      [
        "Keep `worker_processes auto`; fix the number only when nginx shares the machine and must leave CPUs free.",
        "ទុក `worker_processes auto`; កំណត់ចំនួនថេរតែពេល nginx ចែករំលែកម៉ាស៊ីន ហើយត្រូវទុក CPU ទំនេរ។",
      ],
      [
        "In containers `auto` reads the host's cores, not the cgroup limit: set the number explicitly when you limit CPUs.",
        "ក្នុង container `auto` អានចំនួន core របស់ host មិនមែនដែនកំណត់ cgroup៖ កំណត់ចំនួនច្បាស់លាស់ពេលអ្នកកំណត់ CPU។",
      ],
      [
        "Validate under load (`wrk`, `hey`) and watch `ss -s` and `worker_connections are not enough` warnings.",
        "ផ្ទៀងផ្ទាត់ក្រោមបន្ទុក (`wrk`, `hey`) ហើយមើល `ss -s` និងការព្រមាន `worker_connections are not enough`។",
      ],
    ],
    errors: [
      [
        ["`worker_connections are not enough`", "`worker_connections are not enough`"],
        ["All connection slots of a worker are in use.", "ប្រហោងការតភ្ជាប់ទាំងអស់របស់ worker កំពុងប្រើ។"],
        [
          "Raise `worker_connections` and `worker_rlimit_nofile`; remember a proxy uses two connections per request.",
          "បង្កើន `worker_connections` និង `worker_rlimit_nofile`; ចងចាំថា proxy ប្រើការតភ្ជាប់ពីរក្នុងមួយសំណើ។",
        ],
      ],
      [
        ["`socket() failed (24: Too many open files)`", "`socket() failed (24: Too many open files)`"],
        ["`worker_rlimit_nofile` or the OS limit is lower than the connections.", "`worker_rlimit_nofile` ឬដែនកំណត់ OS ទាបជាងការតភ្ជាប់។"],
        ["Raise both, add `LimitNOFILE` to the unit file and restart.", "បង្កើនទាំងពីរ បន្ថែម `LimitNOFILE` ទៅឯកសារ unit ហើយ restart។"],
      ],
      [
        ['`"worker_connections" exceeds open file resource limit`', '`"worker_connections" exceeds open file resource limit`'],
        ["`worker_connections` is above `ulimit -n`.", "`worker_connections` ខ្ពស់ជាង `ulimit -n`។"],
        [
          "Set `worker_rlimit_nofile` (nginx raises the limit itself) or raise `ulimit`.",
          "កំណត់ `worker_rlimit_nofile` (nginx បង្កើនដែនកំណត់ដោយខ្លួនឯង) ឬបង្កើន `ulimit`។",
        ],
      ],
    ],
    security: [
      [
        "High limits make resource exhaustion by connection floods easier to reach: combine with `limit_conn` and a firewall rate limit.",
        "ដែនកំណត់ខ្ពស់ធ្វើឲ្យការអស់ធនធានដោយ connection flood ងាយឈានដល់៖ ប្រើជាមួយ `limit_conn` និងដែនកំណត់អត្រា firewall។",
      ],
      [
        "Workers run as an unprivileged `user`; never raise limits by running them as root.",
        "worker ដំណើរការជា `user` គ្មានសិទ្ធិ; កុំបង្កើនដែនកំណត់ដោយដំណើរការជា root។",
      ],
    ],
    compat: [
      ["worker_cpu_affinity auto", ["Needs nginx 1.9.10 or newer and Linux/FreeBSD.", "ត្រូវការ nginx 1.9.10 ឬថ្មីជាង និង Linux/FreeBSD។"]],
    ],
    verify: [
      [
        ["Effective limits of the running master", "ដែនកំណត់ពិតនៃ master ដែលកំពុងដំណើរការ"],
        "cat /proc/$(pgrep -o nginx)/limits | grep -E 'open files'",
      ],
      [
        ["Number of workers and connections now", "ចំនួន worker និងការតភ្ជាប់ឥឡូវនេះ"],
        "ps -C nginx -o pid,cmd | grep worker | wc -l; ss -tan state established '( sport = :443 or sport = :80 )' | wc -l",
      ],
    ],
    checkConfig: true,
    links: [
      [["worker_processes", "worker_processes"], `${NGINX_ORG}ngx_core_module.html#worker_processes`],
      [["worker_connections", "worker_connections"], `${NGINX_ORG}ngx_core_module.html#worker_connections`],
      [
        ["worker_rlimit_nofile directive", "directive worker_rlimit_nofile"],
        "https://nginx.org/en/docs/ngx_core_module.html#worker_rlimit_nofile",
      ],
    ],
    related: [
      "nginx-worker-connection-calculator",
      "nginx-performance-config-analyzer",
      "nginx-keepalive-config-generator",
      "nginx-docker-nginx-generator",
      "nginx-status-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ worker connection calculator
  {
    slug: "nginx-worker-connection-calculator",
    overview: [
      "Computes `worker_connections` and `worker_rlimit_nofile` from the number of clients, the nginx role (static, proxy, proxy with upstream keep-alive), the worker count and a safety headroom, and can add the matching kernel settings for `sysctl`.",
      "គណនា `worker_connections` និង `worker_rlimit_nofile` ពីចំនួន client តួនាទី nginx (static, proxy, proxy ជាមួយ upstream keep-alive) ចំនួន worker និងកម្រិតសុវត្ថិភាពបំរុង ហើយអាចបន្ថែមការកំណត់ kernel សម្រាប់ `sysctl`។",
    ],
    purpose: [
      "Answers one question precisely: with N clients, how many connections must each worker hold? A static server needs 1 connection per client, a proxy 2 (client side and backend side), plus the idle upstream pool. The formula is shown line by line.",
      "ឆ្លើយសំណួរមួយឲ្យច្បាស់៖ ជាមួយ N client តើ worker នីមួយៗត្រូវកាន់ការតភ្ជាប់ប៉ុន្មាន? ម៉ាស៊ីនមេ static ត្រូវការ 1 ការតភ្ជាប់ក្នុងមួយ client proxy 2 (ខាង client និងខាង backend) បូក pool upstream ទំនេរ។ រូបមន្តបង្ហាញជាបន្ទាត់ម្តងមួយៗ។",
    ],
    whenToUse: [
      "Use it to plan capacity before a launch, to check an existing value, or to prepare the sysctl changes (`somaxconn`, `ip_local_port_range`) a busy proxy needs.",
      "ប្រើដើម្បីរៀបចំសមត្ថភាពមុនបើកដំណើរការ ពិនិត្យតម្លៃដែលមាន ឬរៀបចំការផ្លាស់ប្តូរ sysctl (`somaxconn`, `ip_local_port_range`) ដែល proxy មមាញឹកត្រូវការ។",
    ],
    steps: [
      ["Enter the peak concurrent clients and the number of workers.", "បញ្ចូល client ស្របគ្នាកំពូល និងចំនួន worker។"],
      [
        "Select the role: `static`, `proxy` or `proxy-keepalive`; for the last, set the upstream keep-alive count.",
        "ជ្រើសតួនាទី៖ `static`, `proxy` ឬ `proxy-keepalive`; សម្រាប់ចុងក្រោយ កំណត់ចំនួន upstream keep-alive។",
      ],
      ["Choose the headroom (25% default) and your `ulimit -n`.", "ជ្រើសកម្រិតបំរុង (25% លំនាំដើម) និង `ulimit -n` របស់អ្នក។"],
      [
        "Apply the main/events lines and, if ticked, the `sysctl` file with `sudo sysctl --system`.",
        "អនុវត្តបន្ទាត់ main/events ហើយបើបានធីក ឯកសារ `sysctl` ដោយ `sudo sysctl --system`។",
      ],
    ],
    common: ["nginxVersion", "edition"],
    options: [
      ["clients", ["Peak concurrent clients.", "client ស្របគ្នាកំពូល។"], "20000", ["1-100000000"]],
      ["workers", ["`worker_processes` that will run.", "`worker_processes` ដែលនឹងដំណើរការ។"], "4", ["1-512"]],
      [
        "mode",
        [
          "1 connection per client (static) or 2 (proxy); `proxy-keepalive` adds the idle upstream pool.",
          "1 ការតភ្ជាប់ក្នុងមួយ client (static) ឬ 2 (proxy); `proxy-keepalive` បន្ថែម pool upstream ទំនេរ។",
        ],
        "proxy",
        ["static", "proxy", "proxy-keepalive"],
      ],
      [
        "upstreamKeepalive",
        ["Idle upstream connections per worker (`keepalive N`).", "ការតភ្ជាប់ upstream ទំនេរក្នុងមួយ worker (`keepalive N`)។"],
        "32",
        ["0-4096"],
      ],
      [
        "ulimit",
        [
          "Current `ulimit -n`; a warning appears when it is below the needed limit.",
          "`ulimit -n` បច្ចុប្បន្ន; ការព្រមានលេចឡើងពេលវាទាបជាងដែនកំណត់ត្រូវការ។",
        ],
        "65535",
        ["256-10000000"],
      ],
      ["headroom", ["Extra capacity in percent for bursts.", "សមត្ថភាពបន្ថែមជាភាគរយសម្រាប់ burst។"], "25", ["0-200"]],
      [
        "sysctl",
        [
          "Also writes `/etc/sysctl.d/99-nginx.conf` with `fs.file-max`, `net.core.somaxconn`, `net.ipv4.ip_local_port_range`, `tcp_tw_reuse`, `tcp_fin_timeout`.",
          "ក៏សរសេរ `/etc/sysctl.d/99-nginx.conf` ជាមួយ `fs.file-max`, `net.core.somaxconn`, `net.ipv4.ip_local_port_range`, `tcp_tw_reuse`, `tcp_fin_timeout`។",
        ],
        "true",
      ],
    ],
    directives: ["worker_processes", "worker_connections", "worker_rlimit_nofile", "multi_accept"],
    basic: [
      ex(
        ["20000 clients behind a proxy, 4 workers", "20000 client ក្រោយ proxy, 4 worker"],
        `worker_processes 4;
worker_rlimit_nofile 25000;

events {
    worker_connections 12500;
    multi_accept off;
}`,
        {
          description: [
            "20000 clients x 2 connections x 1.25 headroom = 50000 connections; 50000 / 4 workers = 12500 for `worker_connections`; `worker_rlimit_nofile` is twice that, 25000.",
            "20000 client x 2 ការតភ្ជាប់ x 1.25 កម្រិតបំរុង = 50000 ការតភ្ជាប់; 50000 / 4 worker = 12500 សម្រាប់ `worker_connections`; `worker_rlimit_nofile` ពីរដងនៃនោះ គឺ 25000។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Kernel settings for a busy proxy", "ការកំណត់ kernel សម្រាប់ proxy មមាញឹក"],
        `# /etc/sysctl.d/99-nginx.conf  (apply with: sysctl --system)
fs.file-max = 262144
net.core.somaxconn = 4096
net.core.netdev_max_backlog = 4096
net.ipv4.tcp_max_syn_backlog = 4096
net.ipv4.ip_local_port_range = 10240 65535
net.ipv4.tcp_tw_reuse = 1
net.ipv4.tcp_fin_timeout = 15`,
        {
          lang: "text",
          description: [
            "`somaxconn` also needs `listen ... backlog=4096` in nginx to take effect.",
            "`somaxconn` ក៏ត្រូវការ `listen ... backlog=4096` ក្នុង nginx ដើម្បីមានប្រសិទ្ធភាព។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Check that a proxy with 20 backends and keep-alive pools stays below the descriptor limit.",
        "ពិនិត្យថា proxy ដែលមាន backend 20 និង pool keep-alive នៅក្រោមដែនកំណត់ descriptor។",
      ],
      ["Prepare a load test: how many clients can the current config survive?", "រៀបចំការសាកល្បងបន្ទុក៖ តើការកំណត់បច្ចុប្បន្នអាចទ្រទ្រង់ client ប៉ុន្មាន?"],
    ],
    practices: [
      [
        "Remember that a client opens 6-8 connections per host in HTTP/1.1; count connections, not users, for the estimate.",
        "ចងចាំថា client បើក 6-8 ការតភ្ជាប់ក្នុងមួយ host ក្នុង HTTP/1.1; រាប់ការតភ្ជាប់ មិនមែនអ្នកប្រើសម្រាប់ការប៉ាន់ស្មាន។",
      ],
      [
        "With HTTP/2 and HTTP/3 one connection serves many requests, so fewer connections are needed.",
        "ជាមួយ HTTP/2 និង HTTP/3 ការតភ្ជាប់មួយបម្រើសំណើច្រើន ដូច្នេះត្រូវការការតភ្ជាប់តិចជាង។",
      ],
      [
        "More than about 64000 connections to one backend address need more source ports: add backend IPs.",
        "លើសពី 64000 ការតភ្ជាប់ទៅអាសយដ្ឋាន backend មួយ ត្រូវការ source port ច្រើនជាង៖ បន្ថែម IP backend។",
      ],
    ],
    errors: [
      [
        ["`99: Cannot assign requested address` to the backend", "`99: Cannot assign requested address` ទៅ backend"],
        ["Ephemeral ports are exhausted (about 28000 by default).", "ចំណុច ephemeral អស់ (ប្រហែល 28000 តាមលំនាំដើម)។"],
        [
          "Apply `net.ipv4.ip_local_port_range = 10240 65535`, enable upstream keep-alive, add backend IPs.",
          "អនុវត្ត `net.ipv4.ip_local_port_range = 10240 65535` បើក upstream keep-alive បន្ថែម IP backend។",
        ],
      ],
      [
        ["Connections are refused at the SYN stage under bursts", "ការតភ្ជាប់ត្រូវបានបដិសេធនៅដំណាក់កាល SYN ពេល burst"],
        ["The listen backlog is full.", "backlog នៃ listen ពេញ។"],
        ["Raise `net.core.somaxconn` and `listen 443 ssl backlog=4096;`.", "បង្កើន `net.core.somaxconn` និង `listen 443 ssl backlog=4096;`។"],
      ],
    ],
    security: [
      [
        "`tcp_tw_reuse` is safe for outgoing connections to backends; do not enable `tcp_tw_recycle` (removed from the kernel, breaks NAT clients).",
        "`tcp_tw_reuse` សុវត្ថិភាពសម្រាប់ការតភ្ជាប់ចេញទៅ backend; កុំបើក `tcp_tw_recycle` (ត្រូវបានដកចេញពី kernel បំបែក client ក្រោយ NAT)។",
      ],
      [
        "Run sysctl changes first on a test host: a wrong `fs.file-max` or `somaxconn` affects every service.",
        "សាកល្បងការផ្លាស់ប្តូរ sysctl លើម៉ាស៊ីនសាកល្បងមុន៖ `fs.file-max` ឬ `somaxconn` ខុសប៉ះពាល់សេវាទាំងអស់។",
      ],
    ],
    verify: [
      [
        ["Check the applied kernel values", "ពិនិត្យតម្លៃ kernel ដែលបានអនុវត្ត"],
        "sysctl net.core.somaxconn net.ipv4.ip_local_port_range fs.file-max",
      ],
      [["Watch connections while testing", "មើលការតភ្ជាប់ពេលសាកល្បង"], "watch -n1 'ss -s'"],
    ],
    checkConfig: true,
    links: [
      [["events and worker_connections", "events និង worker_connections"], `${NGINX_ORG}ngx_core_module.html#worker_connections`],
      [["listen backlog", "listen backlog"], `${NGINX_ORG}http/ngx_http_core_module.html#listen`],
    ],
    related: [
      "nginx-worker-process-calculator",
      "nginx-keepalive-config-generator",
      "nginx-performance-config-analyzer",
      "nginx-status-analyzer",
      "nginx-load-balancer-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ file upload
  {
    slug: "nginx-file-upload-config-generator",
    overview: [
      "Creates the upload endpoint configuration: `client_max_body_size`, `client_body_buffer_size`, `client_body_timeout`, `client_body_temp_path`, optional streaming to the backend (`proxy_request_buffering off`), method restriction, per-IP rate limit, a JSON answer for `413` and optional CORS.",
      "បង្កើតការកំណត់ endpoint upload៖ `client_max_body_size`, `client_body_buffer_size`, `client_body_timeout`, `client_body_temp_path`, streaming ទៅ backend ជាជម្រើស (`proxy_request_buffering off`) ការកំណត់ method ដែនកំណត់អត្រាតាម IP ចម្លើយ JSON សម្រាប់ `413` និង CORS ជាជម្រើស។",
    ],
    purpose: [
      "The default body limit is 1 MB, so every real upload fails with `413 Request Entity Too Large`. Raising it globally is dangerous, so the tool raises it for one endpoint only and surrounds it with timeouts and rate limits.",
      "ដែនកំណត់ body លំនាំដើមគឺ 1 MB ដូច្នេះ upload ពិតទាំងអស់បរាជ័យដោយ `413 Request Entity Too Large`។ ការបង្កើនសកលគ្រោះថ្នាក់ ដូច្នេះឧបករណ៍បង្កើនសម្រាប់ endpoint មួយតែប៉ុណ្ណោះ ហើយព័ទ្ធជុំវិញដោយ timeout និងដែនកំណត់អត្រា។",
    ],
    whenToUse: [
      "Use it for avatar, document, video or backup uploads. For files over 1 GB prefer resumable uploads (tus) or direct-to-storage presigned URLs.",
      "ប្រើសម្រាប់ upload avatar, ឯកសារ, វីដេអូ ឬ backup។ សម្រាប់ឯកសារលើស 1 GB ពេញចិត្ត upload ដែលបន្តបាន (tus) ឬ presigned URL ទៅកន្លែងផ្ទុកផ្ទាល់។",
    ],
    steps: [
      ["Enter the endpoint path (`/upload`) and the backend URL.", "បញ្ចូលផ្លូវ endpoint (`/upload`) និង URL backend។"],
      [
        "Set `maxSize` to the largest allowed file plus a few percent for multipart overhead.",
        "កំណត់ `maxSize` ជាឯកសារធំបំផុតដែលអនុញ្ញាត បូកភាគរយបន្តិចសម្រាប់ multipart overhead។",
      ],
      [
        "Choose streaming (`proxy_request_buffering off`) when the backend can process the body as it arrives, otherwise nginx buffers the entire file first.",
        "ជ្រើស streaming (`proxy_request_buffering off`) ពេល backend អាចដំណើរការ body ពេលវាមកដល់ បើមិនដូច្នេះ nginx buffer ឯកសារទាំងមូលមុន។",
      ],
      [
        "Keep the method restriction and the rate limit, add CORS only for browser uploads from another origin.",
        "ទុកការកំណត់ method និងដែនកំណត់អត្រា បន្ថែម CORS តែសម្រាប់ upload ពីកម្មវិធីរុករកពី origin ផ្សេង។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["server_name.", "server_name។"], "example.com"],
      ["path", ["Upload endpoint prefix, becomes `location /upload`.", "prefix endpoint upload ក្លាយជា `location /upload`។"], "/upload"],
      ["backend", ["Backend URL.", "URL backend។"], "http://127.0.0.1:3000"],
      [
        "maxSize",
        [
          "`client_max_body_size` for the endpoint (`0` would mean unlimited and is never generated).",
          "`client_max_body_size` សម្រាប់ endpoint (`0` មានន័យគ្មានដែនកំណត់ ហើយមិនដែលត្រូវបានបង្កើត)។",
        ],
        "200m",
      ],
      [
        "bodyBuffer",
        [
          "`client_body_buffer_size`: bodies larger than this go to a temp file.",
          "`client_body_buffer_size`៖ body ធំជាងនេះទៅឯកសារបណ្ដោះអាសន្ន។",
        ],
        "256k",
      ],
      [
        "bodyTimeout",
        ["`client_body_timeout`: silence allowed between two reads.", "`client_body_timeout`៖ ភាពស្ងប់ស្ងាត់ដែលអនុញ្ញាតរវាងការអានពីរដង។"],
        "120s",
      ],
      [
        "proxyTimeout",
        [
          "`proxy_read_timeout` and `proxy_send_timeout` while the backend processes the file.",
          "`proxy_read_timeout` និង `proxy_send_timeout` ពេល backend ដំណើរការឯកសារ។",
        ],
        "300s",
      ],
      [
        "tempPath",
        [
          "`client_body_temp_path`: needs free space for `maxSize` x concurrent uploads.",
          "`client_body_temp_path`៖ ត្រូវការទំហំទំនេរ `maxSize` x upload ស្របគ្នា។",
        ],
        "/var/cache/nginx/client_temp",
      ],
      [
        "stream",
        [
          "`proxy_request_buffering off`: the file reaches the backend while it is uploaded.",
          "`proxy_request_buffering off`៖ ឯកសារទៅដល់ backend ពេលកំពុង upload។",
        ],
        "true",
      ],
      ["methods", ["`limit_except POST PUT { deny all; }`.", "`limit_except POST PUT { deny all; }`។"], "true"],
      [
        "rateLimit",
        ["Adds a `limit_req_zone` of 2 requests per second per client IP.", "បន្ថែម `limit_req_zone` 2 សំណើ/វិនាទី ក្នុងមួយ IP របស់ client។"],
        "true",
      ],
      [
        "errorJson",
        [
          'Returns `{"error":"file too large"}` for `413` instead of the HTML page.',
          'ត្រឡប់ `{"error":"file too large"}` សម្រាប់ `413` ជំនួសទំព័រ HTML។',
        ],
        "true",
      ],
      ["cors", ["Adds CORS headers for the endpoint.", "បន្ថែម header CORS សម្រាប់ endpoint។"], "false"],
    ],
    directives: [
      "client_max_body_size",
      "client_body_buffer_size",
      "client_body_timeout",
      "client_body_temp_path",
      "proxy_request_buffering",
      "limit_except",
      "limit_req_zone",
      "limit_req",
      "error_page",
    ],
    basic: [
      ex(
        ["200 MB upload to /upload", "upload 200 MB ទៅ /upload"],
        `server {
    listen 80;
    server_name example.com;

    location /upload {
        client_max_body_size 200m;
        client_body_buffer_size 256k;
        client_body_timeout 120s;
        proxy_pass http://127.0.0.1:3000;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}`,
        {
          output:
            "$ curl -s -o /dev/null -w '%{http_code}\\n' -F file=@big.bin http://example.com/upload\n413   # when big.bin is larger than 200m",
        },
      ),
    ],
    advanced: [
      ex(
        ["Streaming upload with rate limit and JSON 413", "upload streaming ជាមួយដែនកំណត់អត្រា និង 413 JSON"],
        `limit_req_zone $binary_remote_addr zone=uploads:10m rate=2r/s;

server {
    listen 80;
    server_name example.com;

    error_page 413 = @too_large;
    location @too_large {
        default_type application/json;
        return 413 '{"error":"file too large"}';
    }

    location /upload {
        limit_except POST PUT { deny all; }
        limit_req zone=uploads burst=5 nodelay;
        client_max_body_size 200m;
        client_body_buffer_size 256k;
        client_body_timeout 120s;
        client_body_temp_path /tmp/client_temp;
        proxy_request_buffering off;
        proxy_http_version 1.1;
        proxy_pass http://127.0.0.1:3000;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}`,
        {
          description: [
            "`proxy_request_buffering off` forbids nginx from retrying the request on another backend because the body is already consumed.",
            "`proxy_request_buffering off` ហាមឃាត់ nginx ពីការសាកល្បងសំណើម្តងទៀតលើ backend ផ្សេង ព្រោះ body ត្រូវបានប្រើរួច។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Profile pictures up to 5 MB, document scans up to 50 MB: one location per limit.",
        "រូបភាពប្រវត្តិរូបដល់ 5 MB ឯកសារស្កេនដល់ 50 MB៖ location មួយក្នុងមួយដែនកំណត់។",
      ],
      ["Large video upload streamed straight to an ingest service.", "upload វីដេអូធំ stream ដោយផ្ទាល់ទៅសេវា ingest។"],
    ],
    practices: [
      [
        "Give each upload location its own `client_max_body_size`; keep the global default small (1m).",
        "ផ្តល់ `client_max_body_size` ផ្ទាល់ខ្លួនដល់ location upload នីមួយៗ; ទុកលំនាំដើមសកលតូច (1m)។",
      ],
      [
        "Validate type and size again in the application; nginx limits are a first line only.",
        "ផ្ទៀងផ្ទាត់ប្រភេទនិងទំហំម្តងទៀតក្នុងកម្មវិធី; ដែនកំណត់ nginx គ្រាន់តែជាខ្សែការពារដំបូង។",
      ],
      ["Monitor the free space of `client_body_temp_path`.", "ត្រួតពិនិត្យទំហំទំនេរនៃ `client_body_temp_path`។"],
    ],
    errors: [
      [
        ["`413 Request Entity Too Large`", "`413 Request Entity Too Large`"],
        ["The body is larger than `client_max_body_size` (default 1m).", "body ធំជាង `client_max_body_size` (លំនាំដើម 1m)។"],
        [
          "Raise it in the upload location; also check the limit of the application (PHP `upload_max_filesize` and `post_max_size`, Node `limit`).",
          "បង្កើនក្នុង location upload; ពិនិត្យដែនកំណត់របស់កម្មវិធីផងដែរ (PHP `upload_max_filesize` និង `post_max_size`, Node `limit`)។",
        ],
      ],
      [
        ["`408 Request Time-out` on slow connections", "`408 Request Time-out` លើការតភ្ជាប់យឺត"],
        ["`client_body_timeout` elapsed between two reads.", "`client_body_timeout` ផុតរវាងការអានពីរដង។"],
        ["Raise it for this location (60-300s).", "បង្កើនសម្រាប់ location នេះ (60-300s)។"],
      ],
      [
        ["`pwrite() ... failed (28: No space left on device)`", "`pwrite() ... failed (28: No space left on device)`"],
        ["Temp directory is full.", "ថតបណ្ដោះអាសន្នពេញ។"],
        [
          "Move `client_body_temp_path` to a larger volume or lower `maxSize` and the concurrent uploads.",
          "ផ្លាស់ទី `client_body_temp_path` ទៅ volume ធំជាង ឬបន្ថយ `maxSize` និង upload ស្របគ្នា។",
        ],
      ],
    ],
    security: [
      [
        "Never set `client_max_body_size 0` on a public location: a single client can fill the disk.",
        "កុំកំណត់ `client_max_body_size 0` លើ location សាធារណៈ៖ client មួយអាចបំពេញថាស។",
      ],
      [
        "Store uploads outside the web root and serve them with a content type that you control; never execute uploaded files (disable PHP in the upload directory).",
        "រក្សាទុក upload ក្រៅ web root ហើយផ្តល់ដោយ content type ដែលអ្នកគ្រប់គ្រង; កុំប្រតិបត្តិឯកសារដែល upload (បិទ PHP ក្នុងថត upload)។",
      ],
      [
        "Scan files for malware and verify the real type (magic bytes), not the extension.",
        "ស្កេនឯកសាររក malware និងផ្ទៀងផ្ទាត់ប្រភេទពិត (magic bytes) មិនមែនកន្ទុយឯកសារទេ។",
      ],
    ],
    verify: [
      [
        ["Send a file below and above the limit", "ផ្ញើឯកសារក្រោមនិងលើសដែនកំណត់"],
        'head -c 1M /dev/urandom > small.bin; head -c 300M /dev/urandom > big.bin; for f in small.bin big.bin; do curl -s -o /dev/null -w "$f %{http_code}\\n" -F file=@$f https://example.com/upload; done',
      ],
    ],
    checkConfig: true,
    links: [
      [["client_max_body_size", "client_max_body_size"], `${NGINX_ORG}http/ngx_http_core_module.html#client_max_body_size`],
      [
        ["RFC 9110: 413 Content Too Large", "RFC 9110: 413 Content Too Large"],
        "https://www.rfc-editor.org/rfc/rfc9110#name-413-content-too-large",
      ],
    ],
    related: [
      "nginx-timeout-config-generator",
      "nginx-proxy-buffer-generator",
      "nginx-rate-limit-generator",
      "nginx-cors-config-generator",
      "nginx-error-troubleshooter",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ HTTP/2
  {
    slug: "nginx-http-2-config-generator",
    overview: [
      "Generates an HTTPS server with HTTP/2 enabled and tuned (`http2 on` from nginx 1.25.1, `listen 443 ssl http2` before), including concurrent streams, receive buffer, chunk size, keep-alive and an HTTP to HTTPS redirect. The tool picks the right syntax for the nginx version you choose.",
      "បង្កើតម៉ាស៊ីនមេ HTTPS ដែលបើក HTTP/2 និងកែតម្រូវ (`http2 on` ចាប់ពី nginx 1.25.1 `listen 443 ssl http2` មុននេះ) រួមទាំង stream ស្របគ្នា receive buffer chunk size keep-alive និងការបញ្ជូនបន្ត HTTP ទៅ HTTPS។ ឧបករណ៍ជ្រើស syntax ត្រឹមត្រូវតាមកំណែ nginx ដែលអ្នកជ្រើស។",
    ],
    purpose: [
      "HTTP/2 (RFC 9113) multiplexes many requests on one TLS connection and compresses headers (HPACK). Pages with many small files load faster and the server needs fewer connections. Browsers use HTTP/2 only over TLS.",
      "HTTP/2 (RFC 9113) multiplex សំណើច្រើនលើការតភ្ជាប់ TLS តែមួយ ហើយបង្ហាប់ header (HPACK)។ ទំព័រដែលមានឯកសារតូចៗច្រើនផ្ទុកលឿនជាង ហើយម៉ាស៊ីនមេត្រូវការការតភ្ជាប់តិចជាង។ កម្មវិធីរុករកប្រើ HTTP/2 តែលើ TLS។",
    ],
    whenToUse: [
      "Use it on every HTTPS site. Your certificate paths are needed; get a certificate first (see the TLS and Let's Encrypt generators).",
      "ប្រើលើគេហទំព័រ HTTPS ទាំងអស់។ ត្រូវការផ្លូវ certificate របស់អ្នក; ទទួលបាន certificate មុន (មើល generator TLS និង Let's Encrypt)។",
    ],
    steps: [
      ["Enter the domain and the paths of the certificate chain and the private key.", "បញ្ចូលដែននិងផ្លូវនៃ certificate chain និង private key។"],
      [
        "Select the nginx version: from 1.25.1 the tool writes `http2 on;`, before that it writes `listen 443 ssl http2;`.",
        "ជ្រើសកំណែ nginx៖ ចាប់ពី 1.25.1 ឧបករណ៍សរសេរ `http2 on;` មុននេះសរសេរ `listen 443 ssl http2;`។",
      ],
      [
        "Keep `streams` at 128 unless you have a reason; tune the buffers only for large uploads.",
        "ទុក `streams` នៅ 128 លុះត្រាតែមានហេតុផល; កែ buffer តែសម្រាប់ upload ធំ។",
      ],
      [
        "Reload and confirm with `curl --http2 -I` that the protocol is `HTTP/2`.",
        "reload រួចបញ្ជាក់ដោយ `curl --http2 -I` ថា protocol គឺ `HTTP/2`។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["Domain name(s) for `server_name`.", "ឈ្មោះដែនសម្រាប់ `server_name`។"], "example.com"],
      [
        "certPath",
        ["`ssl_certificate` (full chain).", "`ssl_certificate` (chain ពេញ)។"],
        "/etc/letsencrypt/live/example.com/fullchain.pem",
      ],
      ["keyPath", ["`ssl_certificate_key`.", "`ssl_certificate_key`។"], "/etc/letsencrypt/live/example.com/privkey.pem"],
      [
        "backend",
        [
          "Backend URL: `location /` proxies to it. Empty means static files.",
          "URL backend; `location /` proxy ទៅវា។ ទទេ មានន័យថាផ្តល់ឯកសារ static។",
        ],
        "http://127.0.0.1:3000",
      ],
      ["streams", ["`http2_max_concurrent_streams`.", "`http2_max_concurrent_streams`។"], "128", ["1-1024"]],
      ["recvBuffer", ["`http2_recv_buffer_size`, per worker.", "`http2_recv_buffer_size` ក្នុងមួយ worker។"], "256k"],
      ["chunk", ["`http2_chunk_size`.", "`http2_chunk_size`។"], "8k"],
      ["bodyPreread", ["`http2_body_preread_size`.", "`http2_body_preread_size`។"], "64k"],
      [
        "keepaliveTimeout",
        [
          "`keepalive_timeout`; it also replaces the removed `http2_idle_timeout`.",
          "`keepalive_timeout`; វាក៏ជំនួស `http2_idle_timeout` ដែលត្រូវបានដកចេញ។",
        ],
        "65s",
      ],
      [
        "keepaliveRequests",
        ["`keepalive_requests`; replaces `http2_max_requests`.", "`keepalive_requests`; ជំនួស `http2_max_requests`។"],
        "1000",
        ["1-1000000"],
      ],
      ["redirectHttp", ["Adds a port 80 server that answers `301` to HTTPS.", "បន្ថែមម៉ាស៊ីនមេ port 80 ដែលឆ្លើយ `301` ទៅ HTTPS។"], "true"],
      [
        "gzip",
        [
          "Adds `gzip on` and common types (HTTP/2 compresses headers only, not bodies).",
          "បន្ថែម `gzip on` និងប្រភេទទូទៅ (HTTP/2 បង្ហាប់តែ header មិនមែន body)។",
        ],
        "true",
      ],
    ],
    directives: [
      "http2",
      "http2_max_concurrent_streams",
      "http2_recv_buffer_size",
      "http2_chunk_size",
      "http2_body_preread_size",
      "listen",
      "ssl_certificate",
      "ssl_certificate_key",
      "keepalive_timeout",
      "keepalive_requests",
    ],
    basic: [
      ex(
        ["HTTP/2 for nginx 1.25.1 and newer", "HTTP/2 សម្រាប់ nginx 1.25.1 និងថ្មីជាង"],
        `server {
    listen 443 ssl;
    http2 on;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}

server {
    listen 80;
    server_name example.com;
    return 301 https://$host$request_uri;
}`,
        { output: "$ curl -sI --http2 https://example.com/ | head -1\nHTTP/2 200" },
      ),
    ],
    advanced: [
      ex(
        ["Tuned HTTP/2 for nginx 1.24 and older", "HTTP/2 កែតម្រូវសម្រាប់ nginx 1.24 និងចាស់ជាង"],
        `server {
    listen 443 ssl http2;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    http2_max_concurrent_streams 128;
    http2_recv_buffer_size 256k;
    http2_chunk_size 8k;
    http2_body_preread_size 64k;
    keepalive_timeout 65s;
    keepalive_requests 1000;

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}`,
        {
          verify: false,
          description: [
            "Targets nginx up to 1.24 (`listen ... http2`); newer versions warn that the parameter is deprecated. Not run by the automated check for that reason.",
            "សម្រាប់ nginx ដល់ 1.24 (`listen ... http2`); កំណែថ្មីព្រមានថា parameter នេះលែងណែនាំ។ មិនត្រូវបានដំណើរការដោយការពិនិត្យស្វ័យប្រវត្តិដោយសារហេតុផលនេះ។",
          ],
        },
      ),
    ],
    useCases: [
      [
        'Fix "Enable HTTP/2" audit failures in Lighthouse and WebPageTest.',
        'ជួសជុលការបរាជ័យនៃការត្រួតពិនិត្យ "Enable HTTP/2" ក្នុង Lighthouse និង WebPageTest។',
      ],
      [
        "Reduce connection count to the proxy from mobile apps that open many parallel requests.",
        "កាត់បន្ថយចំនួនការតភ្ជាប់ទៅ proxy ពីកម្មវិធីទូរស័ព្ទដែលបើកសំណើស្របគ្នាច្រើន។",
      ],
    ],
    practices: [
      [
        "Remove old HTTP/1 bundling hacks (domain sharding, sprites): they hurt HTTP/2.",
        "លុប hack HTTP/1 ចាស់ៗ (domain sharding, sprite)៖ ពួកវាធ្វើឱ្យ HTTP/2 អន់ជាង។",
      ],
      [
        "Do not use `http2_push`: it was removed in nginx 1.25.1 and browsers dropped server push.",
        "កុំប្រើ `http2_push`៖ វាត្រូវបានដកចេញនៅ nginx 1.25.1 ហើយកម្មវិធីរុករកបោះបង់ server push។",
      ],
      [
        "Keep TLS 1.2 or newer: HTTP/2 forbids a list of old cipher suites (RFC 9113 appendix A).",
        "ទុក TLS 1.2 ឬថ្មីជាង៖ HTTP/2 ហាមឃាត់បញ្ជី cipher suite ចាស់ (RFC 9113 appendix A)។",
      ],
    ],
    errors: [
      [
        [
          '`the "listen ... http2" directive is deprecated, use the "http2" directive instead`',
          '`the "listen ... http2" directive is deprecated, use the "http2" directive instead`',
        ],
        ["nginx 1.25.1 or newer with the old syntax.", "nginx 1.25.1 ឬថ្មីជាងដែលប្រើ syntax ចាស់។"],
        [
          "Replace `listen 443 ssl http2;` with `listen 443 ssl;` plus `http2 on;`.",
          "ជំនួស `listen 443 ssl http2;` ដោយ `listen 443 ssl;` បូក `http2 on;`។",
        ],
      ],
      [
        ['`unknown directive "http2"`', '`unknown directive "http2"`'],
        ["nginx older than 1.25.1.", "nginx ចាស់ជាង 1.25.1។"],
        ["Use `listen 443 ssl http2;` or update nginx.", "ប្រើ `listen 443 ssl http2;` ឬធ្វើបច្ចុប្បន្នភាព nginx។"],
      ],
      [
        ["Browser stays on HTTP/1.1", "កម្មវិធីរុករកនៅ HTTP/1.1"],
        [
          "No TLS on that listener, a CDN or proxy in front speaks HTTP/1.1, or the ALPN is blocked.",
          "គ្មាន TLS លើ listener នោះ CDN ឬ proxy នៅមុខប្រើ HTTP/1.1 ឬ ALPN ត្រូវបានទប់។",
        ],
        [
          "Check with the HTTP Protocol Checker or `curl -sI --http2 https://...`.",
          "ពិនិត្យដោយ HTTP Protocol Checker ឬ `curl -sI --http2 https://...`។",
        ],
      ],
    ],
    security: [
      [
        "HTTP/2 specific attacks (Rapid Reset CVE-2023-44487, CONTINUATION flood CVE-2024-27316) are fixed in current releases: keep nginx updated and keep `http2_max_concurrent_streams` at 128 or lower.",
        "ការវាយប្រហារជាក់លាក់ HTTP/2 (Rapid Reset CVE-2023-44487, CONTINUATION flood CVE-2024-27316) ត្រូវបានជួសជុលក្នុងកំណែបច្ចុប្បន្ន៖ ធ្វើបច្ចុប្បន្នភាព nginx និងទុក `http2_max_concurrent_streams` នៅ 128 ឬទាបជាង។",
      ],
      [
        "Use `ssl_protocols TLSv1.2 TLSv1.3` with the Mozilla intermediate profile; never serve HTTP/2 with TLS 1.0/1.1.",
        "ប្រើ `ssl_protocols TLSv1.2 TLSv1.3` ជាមួយ profile intermediate របស់ Mozilla; កុំផ្តល់ HTTP/2 ជាមួយ TLS 1.0/1.1។",
      ],
    ],
    compat: [
      [
        "http2 on;",
        [
          "nginx 1.25.1+. Older versions use the `http2` parameter of `listen` (since 1.9.5; `--with-http_v2_module`).",
          "nginx 1.25.1+។ កំណែចាស់ប្រើ parameter `http2` នៃ `listen` (ចាប់ពី 1.9.5; `--with-http_v2_module`)។",
        ],
      ],
    ],
    verify: [
      [["Negotiated protocol", "protocol ដែលបានចរចា"], "curl -sI --http2 https://example.com/ | head -1"],
      [
        ["ALPN offered by the server", "ALPN ដែលម៉ាស៊ីនមេផ្តល់"],
        "openssl s_client -connect example.com:443 -servername example.com -alpn h2,http/1.1 </dev/null 2>/dev/null | grep -i 'ALPN protocol'",
      ],
    ],
    checkConfig: true,
    links: [
      [["Module ngx_http_v2_module", "Module ngx_http_v2_module"], `${NGINX_ORG}http/ngx_http_v2_module.html`],
      [["RFC 9113: HTTP/2", "RFC 9113: HTTP/2"], "https://www.rfc-editor.org/rfc/rfc9113"],
      [["RFC 7541: HPACK", "RFC 7541: HPACK"], "https://www.rfc-editor.org/rfc/rfc7541"],
    ],
    related: [
      "nginx-http-3-config-generator",
      "nginx-http-protocol-checker",
      "nginx-tls-protocol-checker",
      "nginx-ssl-tls-config-generator",
      "nginx-security-headers-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ HTTP/3
  {
    slug: "nginx-http-3-config-generator",
    overview: [
      "Generates an HTTP/3 (QUIC) server next to HTTP/2 and HTTP/1.1: `listen 443 quic reuseport`, `listen 443 ssl`, `http3 on`, the `Alt-Svc` header that advertises it, `quic_retry`, optional `quic_gso`, 0-RTT early data and stream limits. Output is only produced for nginx 1.25.0 or newer.",
      "បង្កើតម៉ាស៊ីនមេ HTTP/3 (QUIC) ក្បែរ HTTP/2 និង HTTP/1.1៖ `listen 443 quic reuseport`, `listen 443 ssl`, `http3 on`, header `Alt-Svc` ដែលប្រកាសវា `quic_retry`, `quic_gso` ជាជម្រើស 0-RTT early data និងដែនកំណត់ stream។ លទ្ធផលបង្កើតតែសម្រាប់ nginx 1.25.0 ឬថ្មីជាង។",
    ],
    purpose: [
      "HTTP/3 (RFC 9114) runs over QUIC (UDP, RFC 9000): no head-of-line blocking between streams, faster connection setup and connection migration when a phone changes from Wi-Fi to mobile data. Browsers learn about it from `Alt-Svc` and switch on the next visit.",
      "HTTP/3 (RFC 9114) ដំណើរការលើ QUIC (UDP, RFC 9000)៖ គ្មាន head-of-line blocking រវាង stream ការតភ្ជាប់លឿនជាង និងការផ្លាស់ប្តូរការតភ្ជាប់ពេលទូរស័ព្ទប្តូរពី Wi-Fi ទៅទិន្នន័យទូរស័ព្ទ។ កម្មវិធីរុករកដឹងអំពីវាពី `Alt-Svc` ហើយប្តូរក្នុងការចូលលើកក្រោយ។",
    ],
    whenToUse: [
      "Use it after HTTP/2 works, when many visitors are on mobile or lossy networks. You must open UDP 443 in every firewall and security group, otherwise browsers silently fall back to HTTP/2.",
      "ប្រើក្រោយ HTTP/2 ដំណើរការ ពេលអ្នកទស្សនាច្រើនប្រើទូរស័ព្ទ ឬបណ្តាញបាត់ packet។ ត្រូវបើក UDP 443 ក្នុង firewall និង security group ទាំងអស់ បើមិនដូច្នេះកម្មវិធីរុករកត្រឡប់ទៅ HTTP/2 ដោយស្ងាត់។",
    ],
    steps: [
      [
        "Select nginx 1.25.0 or newer and make sure `nginx -V` shows `--with-http_v3_module`.",
        "ជ្រើស nginx 1.25.0 ឬថ្មីជាង ហើយប្រាកដថា `nginx -V` បង្ហាញ `--with-http_v3_module`។",
      ],
      ["Enter the domain, certificate and key paths.", "បញ្ចូលដែន ផ្លូវ certificate និង key។"],
      [
        "Keep `keepHttp2` on so clients without HTTP/3 still work; set the `Alt-Svc` max-age (86400 s is a good start).",
        "ទុក `keepHttp2` បើក ដើម្បីឲ្យ client គ្មាន HTTP/3 នៅតែដំណើរការ; កំណត់ max-age របស់ `Alt-Svc` (86400 s ជាការចាប់ផ្តើមល្អ)។",
      ],
      [
        "Open UDP 443 (`sudo ufw allow 443/udp`), reload, and test with `curl --http3` or a browser.",
        "បើក UDP 443 (`sudo ufw allow 443/udp`) reload រួចសាកល្បងដោយ `curl --http3` ឬកម្មវិធីរុករក។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["domain", ["Domain name(s) for `server_name`.", "ឈ្មោះដែនសម្រាប់ `server_name`។"], "example.com"],
      ["certPath", ["`ssl_certificate`.", "`ssl_certificate`។"], "/etc/letsencrypt/live/example.com/fullchain.pem"],
      ["keyPath", ["`ssl_certificate_key`.", "`ssl_certificate_key`។"], "/etc/letsencrypt/live/example.com/privkey.pem"],
      [
        "backend",
        [
          "Backend URL: `location /` proxies to it. Empty means static files.",
          "URL backend; `location /` proxy ទៅវា។ ទទេ មានន័យថាផ្តល់ឯកសារ static។",
        ],
        "http://127.0.0.1:3000",
      ],
      ["altSvcAge", ['`ma=` of `Alt-Svc: h3=":443"; ma=...` in seconds.', '`ma=` នៃ `Alt-Svc: h3=":443"; ma=...` ជាវិនាទី។'], "86400"],
      [
        "retry",
        ["`quic_retry on`: address validation, protects from amplification.", "`quic_retry on`៖ ផ្ទៀងផ្ទាត់អាសយដ្ឋាន ការពារពី amplification។"],
        "true",
      ],
      ["gso", ["`quic_gso on`: UDP segmentation offload.", "`quic_gso on`៖ UDP segmentation offload។"], "false"],
      [
        "earlyData",
        [
          "`ssl_early_data on` (0-RTT): faster, but the request can be replayed.",
          "`ssl_early_data on` (0-RTT)៖ លឿនជាង ប៉ុន្តែសំណើអាចត្រូវបានបញ្ជូនម្តងទៀត។",
        ],
        "false",
      ],
      ["streams", ["`http3_max_concurrent_streams`.", "`http3_max_concurrent_streams`។"], "128", ["1-1024"]],
      ["keepHttp2", ["Also enable HTTP/2 and HTTP/1.1 on TCP 443.", "ក៏បើក HTTP/2 និង HTTP/1.1 លើ TCP 443។"], "true"],
      ["redirectHttp", ["Add the port 80 redirect to HTTPS.", "បន្ថែមការបញ្ជូនបន្ត port 80 ទៅ HTTPS។"], "true"],
    ],
    directives: [
      "http3",
      "http3_max_concurrent_streams",
      "quic_retry",
      "quic_gso",
      "ssl_early_data",
      "listen",
      "add_header",
      "ssl_protocols",
    ],
    basic: [
      ex(
        ["HTTP/3 with HTTP/2 fallback", "HTTP/3 ជាមួយ HTTP/2 បម្រុង"],
        `server {
    listen 443 quic reuseport;
    listen 443 ssl;
    http2 on;
    http3 on;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols TLSv1.3;

    add_header Alt-Svc 'h3=":443"; ma=86400' always;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}`,
        {
          output:
            '$ curl -sI https://example.com/ | grep -i alt-svc\nalt-svc: h3=":443"; ma=86400\n$ curl -sI --http3 https://example.com/ | head -1\nHTTP/3 200',
        },
      ),
    ],
    advanced: [
      ex(
        ["Retry, GSO and stream limit", "Retry, GSO និងដែនកំណត់ stream"],
        `server {
    listen 443 quic reuseport;
    listen 443 ssl;
    http2 on;
    http3 on;
    http3_max_concurrent_streams 128;
    quic_retry on;
    quic_gso on;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols TLSv1.3;

    add_header Alt-Svc 'h3=":443"; ma=86400' always;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}

server {
    listen 80;
    server_name example.com;
    return 301 https://$host$request_uri;
}`,
        {
          description: [
            "`reuseport` may appear once per address:port pair across all server blocks.",
            "`reuseport` អាចលេចម្តងក្នុងមួយគូអាសយដ្ឋាន:port ក្នុង server block ទាំងអស់។",
          ],
        },
      ),
    ],
    useCases: [
      ["Improve load time for visitors on unstable mobile connections.", "កែលម្អពេលផ្ទុកសម្រាប់អ្នកទស្សនាលើការតភ្ជាប់ទូរស័ព្ទមិនស្ថិរភាព។"],
      [
        "Prepare for browsers that prefer HTTP/3 when `Alt-Svc` or an HTTPS DNS record announces it.",
        "រៀបចំសម្រាប់កម្មវិធីរុករកដែលចូលចិត្ត HTTP/3 ពេល `Alt-Svc` ឬ DNS record HTTPS ប្រកាស។",
      ],
    ],
    practices: [
      [
        "Open UDP 443 everywhere: host firewall, cloud security group, load balancer.",
        "បើក UDP 443 គ្រប់កន្លែង៖ firewall ម៉ាស៊ីន cloud security group load balancer។",
      ],
      [
        "Keep `quic_retry on` on public servers; the extra round trip is cheap compared with amplification abuse.",
        "ទុក `quic_retry on` លើម៉ាស៊ីនមេសាធារណៈ; round trip បន្ថែមថោកធៀបនឹងការបំពាន amplification។",
      ],
      [
        "Use a shared `quic_host_key` file when several nodes serve the same name, so tokens survive a move between nodes.",
        "ប្រើឯកសារ `quic_host_key` រួមពេលម៉ាស៊ីនមេច្រើនបម្រើឈ្មោះដូចគ្នា ដើម្បីឲ្យ token នៅរស់ពេលប្តូរ node។",
      ],
    ],
    errors: [
      [
        [
          '`unknown directive "http3"` or `the "quic" parameter requires ngx_http_v3_module`',
          '`unknown directive "http3"` ឬ `the "quic" parameter requires ngx_http_v3_module`',
        ],
        [
          "nginx older than 1.25.0 or built without `--with-http_v3_module`.",
          "nginx ចាស់ជាង 1.25.0 ឬ build ដោយគ្មាន `--with-http_v3_module`។",
        ],
        [
          "Use the official nginx.org package or `nginx:1.28` image, which includes the module.",
          "ប្រើកញ្ចប់ nginx.org ផ្លូវការ ឬ image `nginx:1.28` ដែលមាន module។",
        ],
      ],
      [
        ["Browser never uses HTTP/3", "កម្មវិធីរុករកមិនដែលប្រើ HTTP/3"],
        [
          "UDP 443 is blocked, `Alt-Svc` is missing, or the first visit has not happened yet.",
          "UDP 443 ត្រូវបានទប់ `Alt-Svc` បាត់ ឬមិនទាន់មានការចូលលើកដំបូង។",
        ],
        [
          "Open UDP 443, add `Alt-Svc`, reload the page twice and check the Network panel protocol column.",
          "បើក UDP 443 បន្ថែម `Alt-Svc` reload ទំព័រពីរដង ហើយពិនិត្យជួរ protocol ក្នុង Network panel។",
        ],
      ],
      [
        [
          "`bind() to 0.0.0.0:443 failed (98: Address already in use)` for quic",
          "`bind() to 0.0.0.0:443 failed (98: Address already in use)` សម្រាប់ quic",
        ],
        [
          "`reuseport` is used twice for the same address, or another service holds UDP 443.",
          "`reuseport` ត្រូវបានប្រើពីរដងសម្រាប់អាសយដ្ឋានតែមួយ ឬសេវាផ្សេងកាន់ UDP 443។",
        ],
        [
          "Keep `reuseport` on one listen only; `sudo ss -ulpn | grep :443`.",
          "ទុក `reuseport` លើ listen តែមួយ; `sudo ss -ulpn | grep :443`។",
        ],
      ],
    ],
    security: [
      [
        "0-RTT early data (`ssl_early_data on`) can be replayed: only use it for idempotent GET requests and pass `$ssl_early_data` to the backend (`Early-Data: 1`) so it can reject unsafe ones with `425`.",
        "0-RTT early data (`ssl_early_data on`) អាចត្រូវបានបញ្ជូនម្តងទៀត៖ ប្រើសម្រាប់ GET idempotent ប៉ុណ្ណោះ ហើយផ្ញើ `$ssl_early_data` ទៅ backend (`Early-Data: 1`) ដើម្បីឲ្យវាបដិសេធសំណើមិនសុវត្ថិភាពដោយ `425`។",
      ],
      ["QUIC needs TLS 1.3; do not offer older protocols on the QUIC listener.", "QUIC ត្រូវការ TLS 1.3; កុំផ្តល់ protocol ចាស់លើ listener QUIC។"],
      [
        "UDP can be used for amplification: keep `quic_retry on` and a firewall rate limit on UDP 443.",
        "UDP អាចត្រូវបានប្រើសម្រាប់ amplification៖ ទុក `quic_retry on` និងដែនកំណត់អត្រា firewall លើ UDP 443។",
      ],
    ],
    compat: [
      [
        "nginx 1.25.0+",
        [
          "HTTP/3 support is built with `--with-http_v3_module` and is not enabled for NGINX builds linked to OpenSSL older than 3.5.1 unless the QUIC compatibility layer is used.",
          "ការគាំទ្រ HTTP/3 ត្រូវបាន build ដោយ `--with-http_v3_module` ហើយលើ build ដែលភ្ជាប់ជាមួយ OpenSSL ចាស់ជាង 3.5.1 ត្រូវប្រើស្រទាប់ QUIC compatibility។",
        ],
      ],
    ],
    verify: [
      [["Is the module built in?", "តើ module ត្រូវបាន build ឬទេ?"], "nginx -V 2>&1 | grep -o with-http_v3_module"],
      [["Request over HTTP/3", "សំណើលើ HTTP/3"], "curl -sI --http3 https://example.com/ | head -1"],
      [["UDP listener present", "មាន UDP listener"], "sudo ss -ulpn | grep ':443'"],
    ],
    checkConfig: true,
    links: [
      [["Module ngx_http_v3_module", "Module ngx_http_v3_module"], `${NGINX_ORG}http/ngx_http_v3_module.html`],
      [["RFC 9114: HTTP/3", "RFC 9114: HTTP/3"], "https://www.rfc-editor.org/rfc/rfc9114"],
      [["RFC 9000: QUIC", "RFC 9000: QUIC"], "https://www.rfc-editor.org/rfc/rfc9000"],
      [["QUIC and HTTP/3 support in nginx", "QUIC and HTTP/3 support in nginx"], "https://nginx.org/en/docs/quic.html"],
    ],
    related: [
      "nginx-http-2-config-generator",
      "nginx-http-protocol-checker",
      "nginx-tls-protocol-checker",
      "nginx-docker-nginx-generator",
      "nginx-security-headers-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ performance analyzer
  {
    slug: "nginx-performance-config-analyzer",
    overview: [
      "Reads a pasted `nginx.conf` in your browser and reports performance findings: missing gzip, no `keepalive` to upstreams, small worker limits, no `sendfile`, no caching headers, no HTTP/2, missing proxy buffering decisions. Every finding has a severity, a line number, an explanation and a concrete fix.",
      "អាន `nginx.conf` ដែលបានបិទភ្ជាប់ក្នុងកម្មវិធីរុករករបស់អ្នក ហើយរាយការណ៍ការរកឃើញអំពីដំណើរការ៖ ខ្វះ gzip គ្មាន `keepalive` ទៅ upstream ដែនកំណត់ worker តូច គ្មាន `sendfile` គ្មាន header cache គ្មាន HTTP/2 ខ្វះការសម្រេចចិត្តអំពី proxy buffering។ ការរកឃើញនីមួយៗមានភាពធ្ងន់ធ្ងរ លេខបន្ទាត់ ការពន្យល់ និងវិធីជួសជុលជាក់លាក់។",
    ],
    purpose: [
      "Shows where a working configuration leaves speed on the table, ranked by effect, and gives a score and grade. The analysis runs entirely client side: the configuration never leaves the browser, so you can paste real files with internal host names.",
      "បង្ហាញកន្លែងដែលការកំណត់ដែលដំណើរការទុកល្បឿនចោល តម្រៀបតាមផលប៉ះពាល់ ហើយផ្តល់ពិន្ទុនិងកម្រិត។ ការវិភាគដំណើរការទាំងស្រុងនៅខាង client៖ ការកំណត់មិនចាកចេញពីកម្មវិធីរុករកទេ ដូច្នេះអ្នកអាចបិទភ្ជាប់ឯកសារពិតដែលមានឈ្មោះ host ផ្ទៃក្នុង។",
    ],
    whenToUse: [
      "Use it before a launch, after copying a configuration from a tutorial, or in a review. It does not replace load testing: it finds known configuration weaknesses, not application bottlenecks.",
      "ប្រើមុនបើកដំណើរការ ក្រោយចម្លងការកំណត់ពីមេរៀន ឬក្នុងការត្រួតពិនិត្យ។ វាមិនជំនួសការសាកល្បងបន្ទុកទេ៖ វារកចំណុចខ្សោយនៃការកំណត់ដែលស្គាល់ មិនមែនបញ្ហាស្ទះរបស់កម្មវិធីទេ។",
    ],
    steps: [
      [
        "Run `sudo nginx -T > full.conf` to get the configuration with all includes expanded, and paste it. A single file works too.",
        "ដំណើរការ `sudo nginx -T > full.conf` ដើម្បីទទួលការកំណត់ដែលពន្លា include ទាំងអស់ ហើយបិទភ្ជាប់។ ឯកសារតែមួយក៏បាន។",
      ],
      [
        "Select the nginx version and edition of the server so version-specific advice is correct.",
        "ជ្រើសកំណែនិង edition របស់ nginx នៃម៉ាស៊ីនមេ ដើម្បីឲ្យយោបល់តាមកំណែត្រឹមត្រូវ។",
      ],
      ["Pick the report format: `text`, `markdown`, `json` or `csv`.", "ជ្រើសទ្រង់ទ្រាយរបាយការណ៍៖ `text`, `markdown`, `json` ឬ `csv`។"],
      [
        "Work through the high severity findings first, apply the fixes and analyze again.",
        "ដោះស្រាយការរកឃើញធ្ងន់ធ្ងរខ្ពស់មុន អនុវត្តវិធីជួសជុល ហើយវិភាគម្តងទៀត។",
      ],
    ],
    common: ["nginxVersion", "edition", "reportFormat"],
    options: [
      ["config", ["The nginx configuration to analyze (up to 1,000,000 characters).", "ការកំណត់ nginx ដែលត្រូវវិភាគ (រហូតដល់ 1,000,000 តួអក្សរ)។"]],
    ],
    basic: [
      ex(
        ["Paste a config and read the report", "បិទភ្ជាប់ការកំណត់ហើយអានរបាយការណ៍"],
        `events { worker_connections 512; }
http {
  server {
    listen 443 ssl;
    server_name example.com;
    ssl_certificate /etc/ssl/a.pem;
    ssl_certificate_key /etc/ssl/a.key;
    location / { proxy_pass http://127.0.0.1:3000; }
  }
}`,
        {
          verify: false,
          description: [
            "Typical findings for this input: no gzip, no HTTP/2, `worker_connections` low, no upstream `keepalive`, no sendfile.",
            "ការរកឃើញធម្មតាសម្រាប់ input នេះ៖ គ្មាន gzip គ្មាន HTTP/2 `worker_connections` ទាប គ្មាន `keepalive` របស់ upstream គ្មាន sendfile។",
          ],
          output:
            "Score 75/100 (grade C)\n[MEDIUM] Compression is off. Fix: Enable gzip on; with gzip_types and gzip_comp_level 5.\n[LOW] HTTP/2 is not enabled. Fix: Add http2 on;.\n...",
        },
      ),
    ],
    advanced: [
      ex(
        ["Analyze the live configuration and keep a JSON report", "វិភាគការកំណត់ផ្ទាល់ ហើយរក្សារបាយការណ៍ JSON"],
        `sudo nginx -T 2>/dev/null > /tmp/nginx-full.conf
wc -c /tmp/nginx-full.conf
# paste /tmp/nginx-full.conf in the tool, choose reportFormat=json, download the report`,
        {
          lang: "bash",
          description: [
            "The `json` report is stable for CI: fail a pipeline when `score` drops below a number.",
            "របាយការណ៍ `json` ស្ថិរភាពសម្រាប់ CI៖ ធ្វើឲ្យ pipeline បរាជ័យពេល `score` ធ្លាក់ក្រោមលេខមួយ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Review a configuration inherited from a previous admin.", "ពិនិត្យការកំណត់ដែលទទួលពីអ្នកគ្រប់គ្រងមុន។"],
      [
        "Attach the Markdown report to a pull request that changes nginx files.",
        "ភ្ជាប់របាយការណ៍ Markdown ទៅ pull request ដែលផ្លាស់ប្តូរឯកសារ nginx។",
      ],
    ],
    practices: [
      [
        "Treat the findings as advice: confirm each one against your traffic (a cache can be wrong for personalised pages).",
        "ចាត់ទុកការរកឃើញជាយោបល់៖ បញ្ជាក់នីមួយៗជាមួយចរាចរណ៍របស់អ្នក (cache អាចខុសសម្រាប់ទំព័រផ្ទាល់ខ្លួន)។",
      ],
      [
        "Analyze the expanded `nginx -T` output, not only `nginx.conf`, or settings in `conf.d` are missed.",
        "វិភាគលទ្ធផល `nginx -T` ដែលពន្លា មិនមែនតែ `nginx.conf` ទេ បើមិនដូច្នេះការកំណត់ក្នុង `conf.d` នឹងខកខាន។",
      ],
      [
        "Re-run after every nginx upgrade: new versions add directives (`keepalive_time`, `http2 on`).",
        "ដំណើរការម្តងទៀតបន្ទាប់ពីការធ្វើបច្ចុប្បន្នភាព nginx នីមួយៗ៖ កំណែថ្មីបន្ថែម directive (`keepalive_time`, `http2 on`)។",
      ],
    ],
    errors: [
      [
        ['Report says "Paste an nginx configuration"', 'របាយការណ៍និយាយថា "Paste an nginx configuration"'],
        ["The input is empty or only comments.", "input ទទេ ឬមានតែ comment។"],
        ["Paste the real configuration or use the sample.", "បិទភ្ជាប់ការកំណត់ពិត ឬប្រើគំរូ។"],
      ],
      [
        ["Syntax error findings before the performance ones", "ការរកឃើញកំហុស syntax មុនការរកឃើញដំណើរការ"],
        ["The parser found an unbalanced brace or a missing `;`.", "parser រកឃើញ brace មិនតុល្យភាព ឬខ្វះ `;`។"],
        ["Fix the syntax first; `nginx -t` shows the same line.", "ជួសជុល syntax មុន; `nginx -t` បង្ហាញបន្ទាត់ដូចគ្នា។"],
      ],
      [
        ["A finding is wrong for my setup", "ការរកឃើញមួយមិនត្រឹមត្រូវសម្រាប់ការតំឡើងរបស់ខ្ញុំ"],
        [
          "The rule is generic (for example upstream keep-alive when the backend is a unix socket).",
          "ច្បាប់ទូទៅ (ឧទាហរណ៍ upstream keep-alive ពេល backend ជា unix socket)។",
        ],
        [
          "Ignore it and note why in the review; the fix text explains when it does not apply.",
          "មិនអើពើ ហើយកត់ត្រាមូលហេតុក្នុងការត្រួតពិនិត្យ; អត្ថបទជួសជុលពន្យល់ថាពេលណាមិនអនុវត្ត។",
        ],
      ],
    ],
    security: [
      [
        "Your configuration is analyzed in the browser and is not uploaded. Remove secrets anyway (`auth_basic_user_file` paths are harmless, but tokens in `set` or `proxy_set_header` lines are not) before sharing a report.",
        "ការកំណត់របស់អ្នកត្រូវបានវិភាគក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបាន upload ទេ។ យ៉ាងណាក៏ដោយ លុបសម្ងាត់ (token ក្នុង `set` ឬ `proxy_set_header`) មុនចែករំលែករបាយការណ៍។",
      ],
      [
        "Performance changes can weaken security (caching private pages, long timeouts): the report flags those cases, read the notes.",
        "ការផ្លាស់ប្តូរដំណើរការអាចធ្វើឲ្យសុវត្ថិភាពចុះខ្សោយ (cache ទំព័រឯកជន timeout វែង)៖ របាយការណ៍សម្គាល់ករណីទាំងនោះ សូមអានកំណត់ចំណាំ។",
      ],
    ],
    verify: [
      [["Expand the full configuration", "ពន្លាការកំណត់ពេញលេញ"], "sudo nginx -T 2>/dev/null | head -50"],
      [
        ["Measure the real effect after a change", "វាស់ផលពិតក្រោយការផ្លាស់ប្តូរ"],
        "curl -s -o /dev/null -w 'ttfb=%{time_starttransfer} total=%{time_total}\\n' https://example.com/",
      ],
    ],
    compat: [
      [
        "nginx 1.18 - 1.29",
        [
          "Findings follow the selected version and edition (for example `http2 on;` advice needs 1.25.1).",
          "ការរកឃើញតាមកំណែនិង edition ដែលបានជ្រើស (ឧទាហរណ៍ យោបល់ `http2 on;` ត្រូវការ 1.25.1)។",
        ],
      ],
    ],
    links: [
      [
        ["worker_rlimit_nofile directive", "directive worker_rlimit_nofile"],
        "https://nginx.org/en/docs/ngx_core_module.html#worker_rlimit_nofile",
      ],
      [["nginx -T and -t", "nginx -T និង -t"], "https://nginx.org/en/docs/switches.html"],
    ],
    related: [
      "nginx-security-config-analyzer",
      "nginx-config-validator",
      "nginx-worker-process-calculator",
      "nginx-gzip-compression-generator",
      "nginx-keepalive-config-generator",
    ],
    limitations: [
      [
        "It analyzes configuration text only; it cannot see traffic, hardware or the application. Use access log analyzers and load tests for that.",
        "វាវិភាគតែអត្ថបទការកំណត់ប៉ុណ្ណោះ; មិនអាចឃើញចរាចរណ៍ ផ្នែករឹង ឬកម្មវិធីទេ។ ប្រើ access log analyzer និងការសាកល្បងបន្ទុកសម្រាប់ទាំងនោះ។",
      ],
    ],
  },
];

export const PERFORMANCE_DOCS: ToolDoc[] = specs.map(buildDoc);
