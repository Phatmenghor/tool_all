/* Documentation of the Reverse Proxy & Routing group (14 tools). */
import type { ToolDoc } from "../types";
import { buildDoc, ex } from "./shared/build";

const TLS_COMMON = ["tls", "certPath", "keyPath", "tlsProfile", "http2", "http3", "hsts", "redirectHttp"] as const;

export const REVERSE_PROXY_DOCS: ToolDoc[] = [
  // ------------------------------------------------------------------------------------------------------------ 1
  buildDoc({
    slug: "nginx-reverse-proxy-generator",
    overview: [
      "Generates a production-style reverse proxy: a server block that forwards a path (usually `/`) to a backend app with the right Host and forwarding headers, timeouts, buffering, optional WebSocket upgrade, keep-alive, response caching, HTTPS to the client and optional HTTPS verification towards the backend.",
      "បង្កើត reverse proxy បែប production៖ server block ដែលបញ្ជូនផ្លូវមួយ (ជាទូទៅ `/`) ទៅកម្មវិធី backend ជាមួយ Host និង forwarding header ត្រឹមត្រូវ timeout buffering WebSocket upgrade keep-alive ការ cache ការឆ្លើយតប HTTPS ទៅអតិថិជន និងការផ្ទៀងផ្ទាត់ HTTPS ទៅ backend ជាជម្រើស។",
    ],
    purpose: [
      "The two-line `proxy_pass` from tutorials breaks real apps: wrong Host header, lost client IP, redirects to the internal address, hanging uploads. This tool writes the complete set and explains each directive.",
      "`proxy_pass` ពីរបន្ទាត់ពីមេរៀនធ្វើឲ្យកម្មវិធីពិតខូច៖ Host header ខុស បាត់ IP អតិថិជន redirect ទៅអាសយដ្ឋានខាងក្នុង upload ជាប់គាំង។ ឧបករណ៍នេះសរសេរសំណុំពេញលេញ ហើយពន្យល់ directive នីមួយៗ។",
    ],
    whenToUse: [
      "Whenever nginx sits in front of Node.js, Django, Rails, Spring, Laravel or any HTTP service. For several backends use the Load Balancer Generator; for many paths to many services use the Path Routing or API Gateway Generator.",
      "ពេលណា nginx ឈរមុខ Node.js, Django, Rails, Spring, Laravel ឬសេវា HTTP ណាមួយ។ សម្រាប់ backend ច្រើនប្រើ Load Balancer Generator; សម្រាប់ផ្លូវច្រើនទៅសេវាច្រើនប្រើ Path Routing ឬ API Gateway Generator។",
    ],
    steps: [
      [
        "Enter the public domain, the path to proxy and the backend URL (`http://127.0.0.1:3000`, `https://api.internal:8443` or an upstream name).",
        "បញ្ចូលដែនសាធារណៈ ផ្លូវដែល proxy និង URL backend (`http://127.0.0.1:3000`, `https://api.internal:8443` ឬឈ្មោះ upstream)។",
      ],
      [
        "Decide if the path prefix is stripped, and whether the app needs WebSocket, caching or an unbuffered stream.",
        "សម្រេចថាតើ prefix របស់ផ្លូវត្រូវដកចេញឬអត់ និងថាតើកម្មវិធីត្រូវការ WebSocket, cache ឬ stream គ្មាន buffer។",
      ],
      ["Tune timeouts and the maximum upload size (`clientMaxBody`).", "កែតម្រូវ timeout និងទំហំ upload អតិបរមា (`clientMaxBody`)។"],
      [
        "Turn on TLS and the redirect, copy the output, run `nginx -t`, reload, and check `curl -I`.",
        "បើក TLS និង redirect ចម្លងលទ្ធផល រត់ `nginx -t` reload ហើយពិនិត្យ `curl -I`។",
      ],
    ],
    options: [
      ["domain", ["Public server name(s).", "ឈ្មោះម៉ាស៊ីនមេសាធារណៈ។"], "app.example.com"],
      [
        "backend",
        [
          "Backend URL for `proxy_pass`; `https://` enables TLS to the backend.",
          "URL backend សម្រាប់ `proxy_pass`; `https://` បើក TLS ទៅ backend។",
        ],
        "http://127.0.0.1:3000",
      ],
      ["path", ["Location path that is proxied.", "ផ្លូវ location ដែលត្រូវ proxy។"], "/"],
      [
        "stripPath",
        [
          "Removes the location prefix before the backend sees it (adds a trailing `/` to `proxy_pass`).",
          "ដក prefix របស់ location មុន backend ឃើញ (បន្ថែម `/` ចុងទៅ `proxy_pass`)។",
        ],
        "false",
      ],
      [
        "websocket",
        [
          "Adds `Upgrade` and `Connection` headers with a `map`, HTTP/1.1 and the keep-alive settings WebSocket needs.",
          "បន្ថែម header `Upgrade` និង `Connection` ជាមួយ `map` HTTP/1.1 និងការកំណត់ keep-alive ដែល WebSocket ត្រូវការ។",
        ],
        "false",
      ],
      [
        "forwardHeaders",
        [
          "Sends `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` so the app knows the real client and scheme.",
          "ផ្ញើ `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` និង `X-Forwarded-Host` ដើម្បីឲ្យកម្មវិធីដឹង client និង scheme ពិត។",
        ],
        "true",
      ],
      [
        "hostHeader",
        [
          "`host` forwards the client's Host (`$host`); `proxy_host` sends the backend's own name (`$proxy_host`), needed by some SaaS backends.",
          "`host` បញ្ជូន Host របស់អតិថិជន (`$host`); `proxy_host` ផ្ញើឈ្មោះ backend ផ្ទាល់ខ្លួន (`$proxy_host`) ដែល backend SaaS ខ្លះត្រូវការ។",
        ],
        "host",
        ["host", "proxy_host"],
      ],
      ["connectTimeout", ["Time to open the connection to the backend.", "រយៈពេលបើកការតភ្ជាប់ទៅ backend។"], "5s"],
      ["readTimeout", ["Time between two reads from the backend.", "រយៈពេលរវាងការអានពី backend ពីរដង។"], "60s"],
      ["sendTimeout", ["Time between two writes to the backend.", "រយៈពេលរវាងការសរសេរទៅ backend ពីរដង។"], "60s"],
      ["buffering", ["`proxy_buffering on/off`.", "`proxy_buffering on/off`។"], "true"],
      [
        "clientMaxBody",
        ["Largest request body accepted (`client_max_body_size`).", "ទំហំ body សំណើធំបំផុតដែលទទួល (`client_max_body_size`)។"],
        "10m",
      ],
      [
        "keepalive",
        [
          "Creates an upstream with `keepalive` so connections to the backend are reused.",
          "បង្កើត upstream ជាមួយ `keepalive` ដើម្បីប្រើការតភ្ជាប់ទៅ backend ឡើងវិញ។",
        ],
        "false",
      ],
      [
        "cache",
        [
          "Adds a `proxy_cache_path` zone and caches successful GET responses for a short time with stale serving on backend errors.",
          "បន្ថែម zone `proxy_cache_path` ហើយ cache ការឆ្លើយតប GET ជោគជ័យមួយរយៈខ្លី ជាមួយបម្រើ stale ពេល backend មានកំហុស។",
        ],
        "false",
      ],
      [
        "intercept",
        [
          "`proxy_intercept_errors on;` so your own `error_page` replaces backend error pages.",
          "`proxy_intercept_errors on;` ដើម្បីឲ្យ `error_page` របស់អ្នកជំនួសទំព័រកំហុសរបស់ backend។",
        ],
        "false",
      ],
      [
        "verifyBackendTls",
        [
          "For `https://` backends: `proxy_ssl_server_name on`, `proxy_ssl_verify on` and a trusted CA bundle.",
          "សម្រាប់ backend `https://`៖ `proxy_ssl_server_name on`, `proxy_ssl_verify on` និង CA bundle ដែលទុកចិត្ត។",
        ],
        "false",
      ],
    ],
    common: ["nginxVersion", "edition", "output", ...TLS_COMMON],
    directives: [
      "proxy_pass",
      "proxy_http_version",
      "proxy_set_header",
      "proxy_connect_timeout",
      "proxy_read_timeout",
      "proxy_send_timeout",
      "proxy_buffering",
      "client_max_body_size",
      "keepalive",
      "proxy_cache_path",
      "proxy_cache",
      "proxy_cache_valid",
      "proxy_cache_use_stale",
      "proxy_intercept_errors",
      "proxy_ssl_server_name",
      "proxy_ssl_verify",
      "proxy_ssl_trusted_certificate",
      "proxy_redirect",
    ],
    basic: [
      ex(
        ["Plain reverse proxy with forwarding headers", "reverse proxy ធម្មតាជាមួយ forwarding header"],
        `server {
    listen 80;
    server_name app.example.com;
    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_connect_timeout 5s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}`,
        { output: "curl -sI http://app.example.com/ -> backend headers, plus the response comes through nginx" },
      ),
    ],
    advanced: [
      ex(
        [
          "HTTPS in front, verified HTTPS to the backend, with a response cache",
          "HTTPS នៅមុខ ការផ្ទៀងផ្ទាត់ HTTPS ទៅ backend ជាមួយ cache ការឆ្លើយតប",
        ],
        `proxy_cache_path /var/cache/nginx/app levels=1:2 keys_zone=app:10m max_size=500m inactive=60m use_temp_path=off;

server {
    listen 443 ssl;
    http2 on;
    server_name app.example.com;
    ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;

    location / {
        proxy_pass https://api.internal:8443;
        proxy_http_version 1.1;
        proxy_set_header Host api.internal;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_ssl_server_name on;
        proxy_ssl_verify on;
        proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;

        proxy_cache app;
        proxy_cache_valid 200 301 10m;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
        add_header X-Cache-Status $upstream_cache_status always;
    }
}`,
        {
          description: [
            "Check the cache with `curl -sI` twice: the second response shows `X-Cache-Status: HIT`.",
            "ពិនិត្យ cache ដោយ `curl -sI` ពីរដង៖ ការឆ្លើយតបទីពីរបង្ហាញ `X-Cache-Status: HIT`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Putting HTTPS and compression in front of an app that only speaks HTTP on localhost.",
        "ដាក់ HTTPS និងការបង្ហាប់មុខកម្មវិធីដែលនិយាយ HTTP តែលើ localhost។",
      ],
      [
        "Upload-heavy apps: raise `clientMaxBody` and `proxy_request_buffering` settings.",
        "កម្មវិធី upload ច្រើន៖ បង្កើន `clientMaxBody` និងការកំណត់ `proxy_request_buffering`។",
      ],
      [
        "Short caching of a read-heavy API to protect the backend during traffic spikes.",
        "cache រយៈពេលខ្លីនៃ API ដែលអានច្រើន ដើម្បីការពារ backend ពេលចរាចរណ៍កើនឡើង។",
      ],
    ],
    practices: [
      [
        "Always set `Host`, `X-Forwarded-Proto` and `X-Forwarded-For`, and make the app trust them only from nginx.",
        "តែងតែកំណត់ `Host`, `X-Forwarded-Proto` និង `X-Forwarded-For` ហើយឲ្យកម្មវិធីទុកចិត្តពួកវាតែពី nginx។",
      ],
      [
        "Use `proxy_http_version 1.1` with `keepalive` through an upstream block; the default 1.0 opens a new connection per request.",
        "ប្រើ `proxy_http_version 1.1` ជាមួយ `keepalive` តាមរយៈប្លុក upstream; 1.0 លំនាំដើមបើកការតភ្ជាប់ថ្មីក្នុងមួយសំណើ។",
      ],
      [
        "Prefer `127.0.0.1` over `localhost` in `proxy_pass`: `localhost` may resolve to `::1` where the app does not listen.",
        "ចូលចិត្ត `127.0.0.1` ជាង `localhost` ក្នុង `proxy_pass`៖ `localhost` អាចដោះស្រាយទៅ `::1` ដែលកម្មវិធីមិនស្ដាប់។",
      ],
      [
        "Cache only public, idempotent responses; never cache pages with `Set-Cookie` or per-user content.",
        "cache តែការឆ្លើយតបសាធារណៈ idempotent; កុំ cache ទំព័រដែលមាន `Set-Cookie` ឬមាតិកាក្នុងមួយអ្នកប្រើ។",
      ],
    ],
    errors: [
      [
        ["502 Bad Gateway", "502 Bad Gateway"],
        [
          "The backend refused the connection, listens elsewhere, or SELinux blocks nginx from connecting.",
          "backend បដិសេធការតភ្ជាប់ ស្ដាប់កន្លែងផ្សេង ឬ SELinux រារាំង nginx មិនឲ្យតភ្ជាប់។",
        ],
        [
          "`curl -I http://127.0.0.1:3000` on the host; read error.log; on SELinux run `setsebool -P httpd_can_network_connect 1`.",
          "`curl -I http://127.0.0.1:3000` លើ host; អាន error.log; លើ SELinux រត់ `setsebool -P httpd_can_network_connect 1`។",
        ],
      ],
      [
        ["504 Gateway Timeout", "504 Gateway Timeout"],
        ["The backend is slower than `proxy_read_timeout`.", "backend យឺតជាង `proxy_read_timeout`។"],
        [
          "Raise `readTimeout` for that location only, or fix the slow endpoint.",
          "បង្កើន `readTimeout` សម្រាប់ location នោះតែប៉ុណ្ណោះ ឬជួសជុល endpoint ដែលយឺត។",
        ],
      ],
      [
        ["413 Request Entity Too Large", "413 Request Entity Too Large"],
        ["Upload bigger than `client_max_body_size` (default 1m).", "upload ធំជាង `client_max_body_size` (លំនាំដើម 1m)។"],
        ["Raise `clientMaxBody` (also check the app's own limit).", "បង្កើន `clientMaxBody` (ពិនិត្យដែនកំណត់របស់កម្មវិធីផងដែរ)។"],
      ],
      [
        ["Redirects go to http://127.0.0.1:3000/...", "redirect ទៅ http://127.0.0.1:3000/..."],
        [
          "The app builds absolute URLs from the wrong Host/scheme, or `proxy_redirect` is off.",
          "កម្មវិធីបង្កើត URL ពេញពី Host/scheme ខុស ឬ `proxy_redirect` បិទ។",
        ],
        [
          "Forward `Host` and `X-Forwarded-Proto`, tell the framework to trust the proxy, or use `proxy_redirect http://127.0.0.1:3000/ /;`.",
          "បញ្ជូន `Host` និង `X-Forwarded-Proto` ប្រាប់ framework ឲ្យទុកចិត្ត proxy ឬប្រើ `proxy_redirect http://127.0.0.1:3000/ /;`។",
        ],
      ],
      [
        ["upstream sent too big header", "upstream sent too big header"],
        ["Large cookies or headers exceed `proxy_buffer_size`.", "cookie ឬ header ធំលើស `proxy_buffer_size`។"],
        ["Set `proxy_buffer_size 16k; proxy_buffers 8 16k;`.", "កំណត់ `proxy_buffer_size 16k; proxy_buffers 8 16k;`។"],
      ],
    ],
    security: [
      [
        "The backend should listen on `127.0.0.1` or a private network only; otherwise clients can bypass nginx and forge `X-Forwarded-For`.",
        "backend គួរស្ដាប់តែលើ `127.0.0.1` ឬបណ្ដាញឯកជន; បើមិនដូច្នេះទេ អតិថិជនអាចរំលង nginx ហើយក្លែង `X-Forwarded-For`។",
      ],
      [
        "Overwrite, do not append to, `X-Forwarded-For` at the first proxy of your chain when clients are untrusted.",
        "សរសេរជាន់ មិនមែនបន្ថែមលើ `X-Forwarded-For` នៅ proxy ដំបូងនៃខ្សែចងក្រងរបស់អ្នក ពេលអតិថិជនមិនអាចទុកចិត្ត។",
      ],
      [
        "Enable `proxy_ssl_verify` for HTTPS backends: nginx does not check backend certificates by default.",
        "បើក `proxy_ssl_verify` សម្រាប់ backend HTTPS៖ nginx មិនពិនិត្យ certificate របស់ backend តាមលំនាំដើមទេ។",
      ],
    ],
    checkConfig: true,
    verify: [
      [["Check the response and headers through nginx", "ពិនិត្យការឆ្លើយតប និង header តាម nginx"], "curl -sI https://app.example.com/"],
      [["Compare with the backend directly", "ប្រៀបធៀបជាមួយ backend ដោយផ្ទាល់"], "curl -sI http://127.0.0.1:3000/"],
      [["Watch upstream errors", "មើលកំហុស upstream"], "sudo tail -f /var/log/nginx/error.log"],
    ],
    links: [
      [["Module ngx_http_proxy_module", "module ngx_http_proxy_module"], "https://nginx.org/en/docs/http/ngx_http_proxy_module.html"],
    ],
    related: [
      "nginx-load-balancer-generator",
      "nginx-websocket-proxy-generator",
      "nginx-path-routing-generator",
      "nginx-api-gateway-generator",
      "nginx-upstream-block-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 2
  buildDoc({
    slug: "nginx-load-balancer-generator",
    overview: [
      "Generates a complete HTTP load balancer: an `upstream` group (round robin, least connections, IP hash, hash, random, least time on Plus), retry rules, failure detection, keep-alive, a health endpoint for your own monitoring and the server block that proxies to the group.",
      "បង្កើត load balancer HTTP ពេញលេញ៖ ក្រុម `upstream` (round robin, least connections, IP hash, hash, random, least time លើ Plus) ច្បាប់ retry ការរកឃើញបរាជ័យ keep-alive endpoint health សម្រាប់ការត្រួតពិនិត្យរបស់អ្នក និង server block ដែល proxy ទៅក្រុម។",
    ],
    purpose: [
      "Distribute traffic over several servers and survive the loss of one without users noticing. The tool chooses safe retry behaviour (`proxy_next_upstream` limited tries, no automatic retry of non-idempotent requests).",
      "ចែកចាយចរាចរណ៍លើម៉ាស៊ីនមេច្រើន ហើយរួចផុតពីការបាត់បង់ម៉ាស៊ីនមួយដោយអ្នកប្រើមិនដឹង។ ឧបករណ៍ជ្រើសឥរិយាបថ retry ដែលសុវត្ថិភាព (`proxy_next_upstream` សាកល្បងមានកំណត់ មិន retry សំណើ non-idempotent ដោយស្វ័យប្រវត្តិ)។",
    ],
    whenToUse: [
      "When you run two or more instances of an application and nginx is the entry point. For the upstream block alone use the Upstream Block Generator; for automatic last-resort pages use the Upstream Failover Generator.",
      "ពេលអ្នករត់ instance ពីរឬច្រើននៃកម្មវិធី ហើយ nginx ជាចំណុចចូល។ សម្រាប់ប្លុក upstream តែមួយ ប្រើ Upstream Block Generator; សម្រាប់ទំព័រជម្រើសចុងក្រោយស្វ័យប្រវត្តិ ប្រើ Upstream Failover Generator។",
    ],
    steps: [
      [
        "List the backends one per line (`host:port weight=3`, `backup`, `down`).",
        "បញ្ជី backend មួយក្នុងមួយបន្ទាត់ (`host:port weight=3`, `backup`, `down`)។",
      ],
      [
        "Choose the method: `round_robin` for equal requests, `least_conn` for uneven durations, `ip_hash`/`hash` for stickiness.",
        "ជ្រើសវិធី៖ `round_robin` សម្រាប់សំណើស្មើគ្នា `least_conn` សម្រាប់រយៈពេលមិនស្មើ `ip_hash`/`hash` សម្រាប់ stickiness។",
      ],
      [
        "Set `maxFails`, `failTimeout`, retry conditions (`nextUpstream`) and the retry limit (`nextTries`).",
        "កំណត់ `maxFails`, `failTimeout` លក្ខខណ្ឌ retry (`nextUpstream`) និងដែនកំណត់ retry (`nextTries`)។",
      ],
      [
        "Add TLS, copy, test and reload; use the `/lb-health` endpoint from your monitoring.",
        "បន្ថែម TLS ចម្លង សាកល្បង និង reload; ប្រើ endpoint `/lb-health` ពីការត្រួតពិនិត្យរបស់អ្នក។",
      ],
    ],
    options: [
      ["domain", ["Public server name(s).", "ឈ្មោះម៉ាស៊ីនមេសាធារណៈ។"], "app.example.com"],
      [
        "servers",
        [
          "Backends: `host:port` plus `weight=N`, `max_fails=N`, `fail_timeout=T`, `backup`, `down`.",
          "backend៖ `host:port` បូក `weight=N`, `max_fails=N`, `fail_timeout=T`, `backup`, `down`។",
        ],
        "10.0.0.11:8080 weight=3 / 10.0.0.12:8080 / 10.0.0.13:8080 backup",
      ],
      [
        "method",
        ["Balancing method.", "វិធី balancing។"],
        "round_robin",
        ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"],
      ],
      ["hashKey", ["Key of `hash` (written with `consistent`).", "key នៃ `hash` (សរសេរជាមួយ `consistent`)។"], "$request_uri"],
      ["keepalive", ["Idle keep-alive connections per worker (0 = off).", "ការតភ្ជាប់ keep-alive ទំនេរក្នុងមួយ worker (0 = បិទ)។"], "32"],
      ["maxFails", ["Failures before a server is skipped.", "ចំនួនបរាជ័យមុនម៉ាស៊ីនមេត្រូវបានរំលង។"], "3"],
      ["failTimeout", ["Window and penalty time of `max_fails`.", "បង្អួច និងពេលពិន័យនៃ `max_fails`។"], "30s"],
      [
        "nextUpstream",
        ["Conditions for `proxy_next_upstream`.", "លក្ខខណ្ឌសម្រាប់ `proxy_next_upstream`។"],
        "error timeout http_502 http_503 http_504",
      ],
      [
        "nextTries",
        [
          "`proxy_next_upstream_tries`: maximum servers tried per request.",
          "`proxy_next_upstream_tries`៖ ចំនួនម៉ាស៊ីនមេអតិបរមាដែលសាកល្បងក្នុងមួយសំណើ។",
        ],
        "3",
      ],
      [
        "stickyCookie",
        [
          "Cookie-based persistence is NGINX Plus only; on Open Source the tool uses `ip_hash` and says so in the notes.",
          "persistence តាម cookie មានតែ NGINX Plus; លើ Open Source ឧបករណ៍ប្រើ `ip_hash` ហើយប្រាប់ក្នុងកំណត់ចំណាំ។",
        ],
        "false",
      ],
      [
        "zone",
        [
          "Adds `zone` so worker processes share failure counters and connection counts.",
          "បន្ថែម `zone` ដើម្បីឲ្យ worker ចែករំលែកចំនួនបរាជ័យនិងចំនួនការតភ្ជាប់។",
        ],
        "true",
      ],
      ["httpsBackend", ["Uses `https://` towards the backends.", "ប្រើ `https://` ទៅ backend។"], "false"],
      [
        "healthEndpoint",
        [
          "Adds `location = /lb-health` that returns `200 ok` without logging (this checks nginx itself, not the backends).",
          "បន្ថែម `location = /lb-health` ដែលត្រឡប់ `200 ok` ដោយគ្មាន log (នេះពិនិត្យ nginx ខ្លួនឯង មិនមែន backend ទេ)។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output", ...TLS_COMMON],
    directives: [
      "upstream",
      ["server", "upstream"],
      "least_conn",
      "ip_hash",
      "hash",
      "random",
      "zone",
      "keepalive",
      "proxy_next_upstream",
      "proxy_next_upstream_tries",
      "proxy_next_upstream_timeout",
      "sticky",
      "least_time",
    ],
    basic: [
      ex(
        ["Least connections over three servers with a backup", "least connections លើម៉ាស៊ីនមេបីជាមួយ backup"],
        `upstream backend {
    least_conn;
    zone backend 64k;
    server 10.0.0.11:8080 weight=3 max_fails=3 fail_timeout=30s;
    server 10.0.0.12:8080 max_fails=3 fail_timeout=30s;
    server 10.0.0.13:8080 backup;
    keepalive 32;
}
server {
    listen 80;
    server_name app.example.com;
    location = /lb-health { access_log off; return 200 "ok\\n"; }
    location / {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_next_upstream error timeout http_502 http_503 http_504;
        proxy_next_upstream_tries 3;
        proxy_connect_timeout 5s;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Persistence on Open Source with a hashed cookie", "persistence លើ Open Source ដោយ cookie ដែល hash"],
        `upstream backend {
    hash $cookie_sessionid consistent;
    server 10.0.0.11:8080;
    server 10.0.0.12:8080;
}
server {
    listen 80;
    server_name app.example.com;
    location / {
        proxy_pass http://backend;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "Requests without the cookie all hash to the same value, so combine this with `$remote_addr` or set the cookie in the application (for example at login).",
            "សំណើគ្មាន cookie hash ទៅតម្លៃដូចគ្នាទាំងអស់ ដូច្នេះបញ្ចូលជាមួយ `$remote_addr` ឬកំណត់ cookie ក្នុងកម្មវិធី (ឧទាហរណ៍ពេល login)។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Rolling deploys: mark a server `down`, reload, deploy, remove `down`, reload.",
        "deploy រំកិល៖ សម្គាល់ម៉ាស៊ីនមេ `down` reload deploy ដក `down` reload។",
      ],
      [
        "Mixed hardware: `weight=3` for the big machine, `weight=1` for the small one.",
        "ផ្នែករឹងលាយ៖ `weight=3` សម្រាប់ម៉ាស៊ីនធំ `weight=1` សម្រាប់ម៉ាស៊ីនតូច។",
      ],
      ["Per-user stickiness for apps that keep sessions in memory.", "stickiness ក្នុងមួយអ្នកប្រើសម្រាប់កម្មវិធីដែលរក្សា session ក្នុងអង្គចងចាំ។"],
    ],
    practices: [
      [
        "Keep sessions out of server memory (Redis, database) so stickiness is optional.",
        "រក្សា session ឲ្យនៅក្រៅអង្គចងចាំម៉ាស៊ីនមេ (Redis មូលដ្ឋានទិន្នន័យ) ដើម្បីឲ្យ stickiness ជាជម្រើស។",
      ],
      [
        "Retry only idempotent requests; a retried POST can charge a card twice. nginx skips them by default.",
        "retry តែសំណើ idempotent; POST ដែល retry អាចកាត់កាតពីរដង។ nginx រំលងពួកវាតាមលំនាំដើម។",
      ],
      [
        "Open Source marks servers down only after real failed requests; add an external health check for earlier detection.",
        "Open Source សម្គាល់ម៉ាស៊ីនមេខូចតែបន្ទាប់ពីសំណើបរាជ័យពិត; បន្ថែម health check ខាងក្រៅដើម្បីរកឃើញលឿន។",
      ],
      [
        "Make the load balancer itself redundant (keepalived/VRRP or a cloud LB), otherwise nginx is the new single point of failure.",
        "ធ្វើឲ្យ load balancer ខ្លួនឯងមាន redundancy (keepalived/VRRP ឬ cloud LB) បើមិនដូច្នេះទេ nginx ក្លាយជាចំណុចបរាជ័យតែមួយថ្មី។",
      ],
    ],
    errors: [
      [
        ["One server gets all the traffic", "ម៉ាស៊ីនមេមួយទទួលចរាចរណ៍ទាំងអស់"],
        [
          "`ip_hash` or `hash` with a constant key, or the other servers are marked failed.",
          "`ip_hash` ឬ `hash` ជាមួយ key ថេរ ឬម៉ាស៊ីនមេដទៃត្រូវបានសម្គាល់ថាបរាជ័យ។",
        ],
        [
          "Check `error.log` for `upstream timed out` and the key you hash.",
          "ពិនិត្យ `error.log` សម្រាប់ `upstream timed out` និង key ដែលអ្នក hash។",
        ],
      ],
      [
        ["no live upstreams while connecting to upstream", "no live upstreams while connecting to upstream"],
        ["All servers exceeded `max_fails` within `fail_timeout`.", "ម៉ាស៊ីនមេទាំងអស់លើស `max_fails` ក្នុង `fail_timeout`។"],
        [
          "Fix the backends; for a short outage raise `fail_timeout` less, or use `backup` servers or a fallback page.",
          "ជួសជុល backend; សម្រាប់ការដាច់ខ្លី កុំបង្កើន `fail_timeout` ច្រើន ឬប្រើម៉ាស៊ីនមេ `backup` ឬទំព័រ fallback។",
        ],
      ],
      [
        ["Users lose their session", "អ្នកប្រើបាត់ session"],
        ["No stickiness and sessions stored in each server's memory.", "គ្មាន stickiness ហើយ session ត្រូវបានរក្សាក្នុងអង្គចងចាំម៉ាស៊ីនមេនីមួយៗ។"],
        ["Use `ip_hash`, a cookie hash, or a shared session store.", "ប្រើ `ip_hash` hash cookie ឬកន្លែងផ្ទុក session រួម។"],
      ],
    ],
    security: [
      [
        "Backends must not be reachable directly from the internet; restrict them with a firewall to the load balancer's address.",
        "backend មិនត្រូវអាចចូលដោយផ្ទាល់ពីអ៊ីនធឺណិតទេ; ដាក់កម្រិតវាដោយ firewall ទៅអាសយដ្ឋានរបស់ load balancer។",
      ],
      [
        "`/lb-health` returns a fixed answer and exposes nothing; restrict it with `allow`/`deny` if it is not needed publicly.",
        "`/lb-health` ត្រឡប់ចម្លើយថេរ ហើយមិនបង្ហាញអ្វីទេ; ដាក់កម្រិតដោយ `allow`/`deny` បើមិនត្រូវការជាសាធារណៈ។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Count how requests are distributed (backends tag their responses)", "រាប់របៀបចែកសំណើ (backend ដាក់ស្លាកការឆ្លើយតប)"],
        "for i in $(seq 1 30); do curl -s https://app.example.com/whoami; done | sort | uniq -c",
      ],
    ],
    related: [
      "nginx-upstream-block-generator",
      "nginx-upstream-failover-generator",
      "nginx-reverse-proxy-generator",
      "nginx-connection-limit-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 3
  buildDoc({
    slug: "nginx-api-gateway-generator",
    overview: [
      "Generates an API gateway server: path-based routes to several services, a request id on every request, per-client rate limiting, optional authentication with `auth_request`, CORS with preflight handling, JSON error bodies and a structured JSON access log.",
      "បង្កើតម៉ាស៊ីនមេ API gateway៖ route តាមផ្លូវទៅសេវាច្រើន request id លើគ្រប់សំណើ rate limiting ក្នុងមួយអតិថិជន ការផ្ទៀងផ្ទាត់ជាជម្រើសដោយ `auth_request` CORS ជាមួយការគ្រប់គ្រង preflight តួកំហុស JSON និង access log JSON មានរចនាសម្ព័ន្ធ។",
    ],
    purpose: [
      "One public hostname in front of many internal services needs consistent cross-cutting behaviour. nginx can do routing, limits, auth delegation and logging cheaply, without a heavyweight gateway.",
      "hostname សាធារណៈមួយមុខសេវាខាងក្នុងច្រើន ត្រូវការឥរិយាបថឆ្លងកាត់ដែលស្របគ្នា។ nginx អាចធ្វើ routing ដែនកំណត់ ការប្រគល់ auth និង log បានថោក ដោយមិនត្រូវការ gateway ធ្ងន់។",
    ],
    whenToUse: [
      "For microservices behind one domain, mobile backends, or when you need request ids and 429 JSON errors. For simple prefix routing only, see Path Routing.",
      "សម្រាប់ microservice ក្រោមដែនតែមួយ backend ទូរស័ព្ទ ឬពេលត្រូវការ request id និងកំហុស 429 JSON។ សម្រាប់ routing prefix សាមញ្ញប៉ុណ្ណោះ មើល Path Routing។",
    ],
    steps: [
      [
        "Write one route per line: `/users/ http://users-svc:8080 strip`.",
        "សរសេរ route មួយក្នុងមួយបន្ទាត់៖ `/users/ http://users-svc:8080 strip`។",
      ],
      ["Set the rate limit (`rate`, `burst`), body size and CORS origin.", "កំណត់ rate limit (`rate`, `burst`) ទំហំ body និង origin CORS។"],
      [
        "Optionally enable `auth_request` and give the URL of your auth service.",
        "ជាជម្រើស បើក `auth_request` ហើយផ្ដល់ URL នៃសេវា auth របស់អ្នក។",
      ],
      ["Enable TLS, test with `curl`, check the JSON log and the 401/429 bodies.", "បើក TLS សាកល្បងដោយ `curl` ពិនិត្យ log JSON និងតួ 401/429។"],
    ],
    options: [
      ["domain", ["Gateway host name.", "ឈ្មោះ host របស់ gateway។"], "api.example.com"],
      [
        "routes",
        [
          "`path backend [strip]` per line; `strip` removes the prefix via a trailing slash in `proxy_pass`.",
          "`path backend [strip]` មួយក្នុងមួយបន្ទាត់; `strip` ដក prefix តាម slash ចុងក្នុង `proxy_pass`។",
        ],
        "/users/ http://users-svc:8080 strip ...",
      ],
      [
        "requestId",
        [
          "Adds `X-Request-ID: $request_id` to responses and to the backend request.",
          "បន្ថែម `X-Request-ID: $request_id` ទៅការឆ្លើយតប និងសំណើទៅ backend។",
        ],
        "true",
      ],
      [
        "rateLimit",
        [
          "Adds `limit_req_zone` per client address and `limit_req` on every route.",
          "បន្ថែម `limit_req_zone` ក្នុងមួយអាសយដ្ឋានអតិថិជន និង `limit_req` លើគ្រប់ route។",
        ],
        "true",
      ],
      ["rate", ["Rate of the zone (`50r/s`, `600r/m`).", "rate នៃ zone (`50r/s`, `600r/m`)។"], "50r/s"],
      ["burst", ["Queue of excess requests served immediately (`nodelay`).", "ជួរសំណើលើសដែលបម្រើភ្លាមៗ (`nodelay`)។"], "100"],
      [
        "authRequest",
        [
          "Calls an internal `/_auth` subrequest before each route; a 2xx allows, 401/403 denies.",
          "ហៅ subrequest `/_auth` ខាងក្នុងមុន route នីមួយៗ; 2xx អនុញ្ញាត 401/403 បដិសេធ។",
        ],
        "false",
      ],
      [
        "authUrl",
        ["URL of the auth service called by the subrequest.", "URL នៃសេវា auth ដែល subrequest ហៅ។"],
        "http://auth-svc:9000/verify",
      ],
      [
        "cors",
        ["Adds CORS headers and answers `OPTIONS` preflight with `204`.", "បន្ថែម header CORS ហើយឆ្លើយ preflight `OPTIONS` ដោយ `204`។"],
        "true",
      ],
      [
        "corsOrigin",
        ["The single allowed origin (never `*` with credentials).", "origin តែមួយដែលអនុញ្ញាត (មិនដែល `*` ជាមួយ credential)។"],
        "https://app.example.com",
      ],
      [
        "jsonErrors",
        [
          "`error_page` for 401, 404, 429 and 502-504 returning JSON with the request id.",
          "`error_page` សម្រាប់ 401, 404, 429 និង 502-504 ត្រឡប់ JSON ជាមួយ request id។",
        ],
        "true",
      ],
      ["accessLogJson", ["Defines the `gateway` JSON log_format and uses it.", "កំណត់ log_format JSON `gateway` ហើយប្រើវា។"], "true"],
      ["clientMaxBody", ["Largest request body.", "ទំហំ body សំណើធំបំផុត។"], "5m"],
    ],
    common: ["nginxVersion", "edition", "output", ...TLS_COMMON],
    directives: [
      "limit_req_zone",
      "limit_req",
      "auth_request",
      "proxy_pass",
      "proxy_pass_request_body",
      "add_header",
      "error_page",
      "log_format",
      "access_log",
      "client_max_body_size",
      "proxy_next_upstream",
    ],
    basic: [
      ex(
        ["Two services, rate limit and request id", "សេវាពីរ rate limit និង request id"],
        `limit_req_zone $binary_remote_addr zone=api:10m rate=50r/s;

server {
    listen 80;
    server_name api.example.com;
    client_max_body_size 5m;
    add_header X-Request-ID $request_id always;

    location /users/ {
        limit_req zone=api burst=100 nodelay;
        proxy_pass http://users-svc:8080/;
        proxy_set_header Host $host;
        proxy_set_header X-Request-ID $request_id;
    }
    location /orders/ {
        limit_req zone=api burst=100 nodelay;
        proxy_pass http://orders-svc:8080/;
        proxy_set_header Host $host;
        proxy_set_header X-Request-ID $request_id;
    }
    location / { return 404; }
}`,
      ),
    ],
    advanced: [
      ex(
        ["auth_request, JSON errors and a CORS preflight", "auth_request កំហុស JSON និង CORS preflight"],
        `limit_req_zone $binary_remote_addr zone=api:10m rate=50r/s;

server {
    listen 80;
    server_name api.example.com;
    limit_req_status 429;
    error_page 401 @err401;
    error_page 429 @err429;
    location @err401 { default_type application/json; return 401 '{"error":"unauthorized","request_id":"$request_id"}'; }
    location @err429 { default_type application/json; return 429 '{"error":"too_many_requests","request_id":"$request_id"}'; }

    location = /_auth {
        internal;
        proxy_pass http://auth-svc:9000/verify;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header X-Original-URI $request_uri;
    }
    location /orders/ {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin "https://app.example.com" always;
            add_header Access-Control-Allow-Methods "GET, POST, PUT, PATCH, DELETE, OPTIONS" always;
            add_header Access-Control-Allow-Headers "Authorization, Content-Type, X-Request-ID" always;
            add_header Access-Control-Max-Age 86400 always;
            return 204;
        }
        add_header Access-Control-Allow-Origin "https://app.example.com" always;
        limit_req zone=api burst=100 nodelay;
        auth_request /_auth;
        proxy_pass http://orders-svc:8080/;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "`auth_request` needs `--with-http_auth_request_module` (included in official packages). The preflight is answered before authentication because browsers do not send credentials with `OPTIONS`.",
            "`auth_request` ត្រូវការ `--with-http_auth_request_module` (មានក្នុងកញ្ចប់ផ្លូវការ)។ preflight ត្រូវបានឆ្លើយមុនការផ្ទៀងផ្ទាត់ ព្រោះ browser មិនផ្ញើ credential ជាមួយ `OPTIONS`។",
          ],
        },
      ),
    ],
    useCases: [
      ["Single entry point for a mobile app talking to ten services.", "ចំណុចចូលតែមួយសម្រាប់កម្មវិធីទូរស័ព្ទដែលនិយាយជាមួយសេវាដប់។"],
      [
        "Central JWT/session validation by an auth service without changing each service.",
        "ការផ្ទៀងផ្ទាត់ JWT/session កណ្ដាលដោយសេវា auth ដោយមិនប្ដូរសេវានីមួយៗ។",
      ],
      [
        "Debugging with request ids that appear in the nginx log, the response and the backend log.",
        "debug ជាមួយ request id ដែលលេចក្នុង log nginx ការឆ្លើយតប និង log backend។",
      ],
    ],
    practices: [
      [
        "Return 429 (not 503) for rate limits and document `Retry-After` for clients.",
        "ត្រឡប់ 429 (មិនមែន 503) សម្រាប់ rate limit ហើយចងក្រងឯកសារ `Retry-After` សម្រាប់អតិថិជន។",
      ],
      [
        "Allow exactly the origins you serve; do not reflect `Origin` blindly.",
        "អនុញ្ញាត origin ដែលអ្នកបម្រើប៉ុណ្ណោះ; កុំ reflect `Origin` ដោយងងឹតងងុល។",
      ],
      ["Authenticate in the gateway AND authorise in each service.", "ផ្ទៀងផ្ទាត់ក្នុង gateway និងផ្ដល់សិទ្ធិក្នុងសេវានីមួយៗ។"],
      ["Put `limit_req` per route class (login stricter than read).", "ដាក់ `limit_req` តាមថ្នាក់ route (login តឹងជាងអាន)។"],
    ],
    errors: [
      [
        ['host not found in upstream "users-svc"', 'host not found in upstream "users-svc"'],
        ["The service name does not resolve on the nginx host when it starts.", "ឈ្មោះសេវាមិនដោះស្រាយលើ host nginx ពេលចាប់ផ្ដើម។"],
        [
          "Fix DNS or use IPs; for dynamic discovery use a `resolver` with variables.",
          "ជួសជុល DNS ឬប្រើ IP; សម្រាប់ការរកឃើញថាមវន្តប្រើ `resolver` ជាមួយអថេរ។",
        ],
      ],
      [
        ["Browser shows a CORS error although headers are set", "browser បង្ហាញកំហុស CORS ទោះបានកំណត់ header"],
        [
          "A 4xx/5xx response without `always`, or `add_header` in a nested location dropping inherited headers.",
          "ការឆ្លើយតប 4xx/5xx គ្មាន `always` ឬ `add_header` ក្នុង location ខាងក្នុងបោះបង់ header ដែលទទួលមរតក។",
        ],
        ["Use `always` and repeat headers where `add_header` is used.", "ប្រើ `always` ហើយធ្វើ header ម្ដងទៀតកន្លែងដែលប្រើ `add_header`។"],
      ],
      [
        ["auth_request: unknown directive", "auth_request: unknown directive"],
        ["nginx was built without `ngx_http_auth_request_module`.", "nginx ត្រូវបាន build ដោយគ្មាន `ngx_http_auth_request_module`។"],
        [
          "Use the official nginx.org package or rebuild with `--with-http_auth_request_module`.",
          "ប្រើកញ្ចប់ផ្លូវការ nginx.org ឬ build ឡើងវិញជាមួយ `--with-http_auth_request_module`។",
        ],
      ],
    ],
    security: [
      [
        "The `/_auth` location is `internal` so clients cannot call it directly.",
        "location `/_auth` ជា `internal` ដូច្នេះអតិថិជនមិនអាចហៅវាដោយផ្ទាល់។",
      ],
      [
        "Rate limits protect against brute force and scraping, not against distributed attacks; combine with a WAF or CDN.",
        "rate limit ការពារពី brute force និង scraping មិនមែនការវាយប្រហារចែកចាយទេ; ប្រើជាមួយ WAF ឬ CDN។",
      ],
      [
        "Never use `Access-Control-Allow-Origin: *` together with cookies or `Authorization` headers.",
        "កុំប្រើ `Access-Control-Allow-Origin: *` ជាមួយ cookie ឬ header `Authorization`។",
      ],
    ],
    compat: [
      [
        "ngx_http_auth_request_module",
        [
          "Needs the module (`--with-http_auth_request_module`); included in the official nginx.org packages and Docker images. Check with `nginx -V`.",
          "ត្រូវការ module (`--with-http_auth_request_module`); មានក្នុងកញ្ចប់ និង Docker image ផ្លូវការ nginx.org។ ពិនិត្យដោយ `nginx -V`។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Rate limit: 200 fast requests should show some 429", "Rate limit៖ សំណើលឿន 200 គួរបង្ហាញ 429 ខ្លះ"],
        "for i in $(seq 1 200); do curl -s -o /dev/null -w '%{http_code}\\n' https://api.example.com/users/; done | sort | uniq -c",
      ],
      [
        ["Preflight", "Preflight"],
        "curl -si -X OPTIONS https://api.example.com/orders/ -H 'Origin: https://app.example.com' -H 'Access-Control-Request-Method: POST'",
      ],
    ],
    related: [
      "nginx-path-routing-generator",
      "nginx-rate-limit-generator",
      "nginx-cors-config-generator",
      "nginx-reverse-proxy-generator",
      "nginx-security-headers-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 4
  buildDoc({
    slug: "nginx-websocket-proxy-generator",
    overview: [
      "Generates the nginx side of WebSocket (and Server-Sent Events) proxying: HTTP/1.1 to the backend, the `Upgrade` and `Connection` headers through a `map`, long read and send timeouts, no buffering and an optional same-origin check.",
      "បង្កើតផ្នែក nginx នៃ WebSocket (និង Server-Sent Events) proxy៖ HTTP/1.1 ទៅ backend header `Upgrade` និង `Connection` តាម `map` timeout អាននិងផ្ញើវែង គ្មាន buffering និងការពិនិត្យ same-origin ជាជម្រើស។",
    ],
    purpose: [
      "WebSocket is an HTTP/1.1 `Upgrade`. By default nginx talks HTTP/1.0 to backends and drops hop-by-hop headers, so the handshake fails with 400/426 and connections close after 60 seconds of silence. This config fixes all of it.",
      "WebSocket គឺជា `Upgrade` របស់ HTTP/1.1។ តាមលំនាំដើម nginx និយាយ HTTP/1.0 ទៅ backend ហើយទម្លាក់ header hop-by-hop ដូច្នេះ handshake បរាជ័យដោយ 400/426 ហើយការតភ្ជាប់បិទក្រោយ 60 វិនាទីនៃភាពស្ងាត់។ config នេះជួសជុលទាំងអស់។",
    ],
    whenToUse: [
      "Socket.IO, chat, live dashboards, GraphQL subscriptions, collaborative editors, Server-Sent Events.",
      "Socket.IO, chat, dashboard ផ្ទាល់ GraphQL subscription, editor សហការ, Server-Sent Events។",
    ],
    steps: [
      [
        "Enter the domain, the WebSocket path (`/ws/` or `/socket.io/`) and the backend URL.",
        "បញ្ចូលដែន ផ្លូវ WebSocket (`/ws/` ឬ `/socket.io/`) និង URL backend។",
      ],
      [
        "Set the idle timeouts to the longest silence you expect (or send app-level pings and keep 60s+).",
        "កំណត់ timeout ទំនេរទៅភាពស្ងាត់វែងបំផុតដែលរំពឹង (ឬផ្ញើ ping កម្រិតកម្មវិធី ហើយរក្សា 60s+)។",
      ],
      [
        "Decide whether to also proxy normal HTTP on `/` and whether to enforce the origin.",
        "សម្រេចថាតើ proxy HTTP ធម្មតានៅ `/` ផងឬអត់ និងបង្ខំ origin ឬអត់។",
      ],
      ["Enable TLS (`wss://`), test with `websocat` or the browser console.", "បើក TLS (`wss://`) សាកល្បងដោយ `websocat` ឬ console browser។"],
    ],
    options: [
      ["domain", ["Server name(s).", "ឈ្មោះម៉ាស៊ីនមេ។"], "ws.example.com"],
      ["path", ["Location of the WebSocket endpoint.", "location នៃ endpoint WebSocket។"], "/ws/"],
      ["backend", ["Backend URL.", "URL backend។"], "http://127.0.0.1:8080"],
      [
        "readTimeout",
        [
          "`proxy_read_timeout`: connection is closed after this much silence from the backend.",
          "`proxy_read_timeout`៖ ការតភ្ជាប់ត្រូវបានបិទបន្ទាប់ពីភាពស្ងាត់ពី backend ប៉ុណ្ណេះ។",
        ],
        "3600s",
      ],
      ["sendTimeout", ["`proxy_send_timeout` towards the backend.", "`proxy_send_timeout` ទៅ backend។"], "3600s"],
      [
        "passAll",
        ["Also proxies `/` as ordinary HTTP with the same upgrade headers.", "ក៏ proxy `/` ជា HTTP ធម្មតាជាមួយ header upgrade ដូចគ្នា។"],
        "true",
      ],
      [
        "originCheck",
        [
          "Returns `403` unless `Origin` equals the site host (blocks cross-site WebSocket hijacking from browsers).",
          "ត្រឡប់ `403` លុះត្រាតែ `Origin` ស្មើ host គេហទំព័រ (រារាំង cross-site WebSocket hijacking ពី browser)។",
        ],
        "false",
      ],
      ["disableBuffering", ["`proxy_buffering off` so messages are forwarded at once.", "`proxy_buffering off` ដើម្បីបញ្ជូនសារភ្លាមៗ។"], "true"],
    ],
    common: ["nginxVersion", "edition", "output", ...TLS_COMMON],
    directives: [
      "map",
      "proxy_pass",
      "proxy_http_version",
      "proxy_set_header",
      "proxy_read_timeout",
      "proxy_send_timeout",
      "proxy_buffering",
      "if",
    ],
    basic: [
      ex(
        ["WebSocket endpoint with the standard upgrade map", "endpoint WebSocket ជាមួយ upgrade map ស្តង់ដារ"],
        `map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
server {
    listen 80;
    server_name ws.example.com;
    location /ws/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }
}`,
        {
          description: [
            "Without the `map`, a plain request would be sent `Connection: upgrade` too. The map sends `close` when no upgrade is requested.",
            "បើគ្មាន `map` សំណើធម្មតានឹងត្រូវផ្ញើ `Connection: upgrade` ដែរ។ map ផ្ញើ `close` ពេលមិនមានការស្នើ upgrade។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Same-origin check for browser clients", "ការពិនិត្យ same-origin សម្រាប់ client browser"],
        `map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
server {
    listen 80;
    server_name ws.example.com;
    location /ws/ {
        if ($http_origin !~* "^https?://ws\\.example\\.com(:[0-9]+)?$") { return 403; }
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
    }
}`,
        {
          description: [
            "Non-browser clients send no `Origin`; decide whether to allow an empty value. The `if` only contains `return`, which is safe.",
            "client ដែលមិនមែន browser មិនផ្ញើ `Origin`; សម្រេចថាតើអនុញ្ញាតតម្លៃទទេ។ `if` មានតែ `return` ដែលសុវត្ថិភាព។",
          ],
        },
      ),
    ],
    useCases: [
      ["Chat or notification servers behind HTTPS (`wss://`).", "ម៉ាស៊ីនមេ chat ឬការជូនដំណឹងក្រោម HTTPS (`wss://`)។"],
      [
        "Server-Sent Events: same config; keep `proxy_buffering off` and add `proxy_cache off`.",
        "Server-Sent Events៖ config ដូចគ្នា; រក្សា `proxy_buffering off` ហើយបន្ថែម `proxy_cache off`។",
      ],
      ["Reverse-proxying dev servers with hot reload (Vite, webpack).", "reverse-proxy ម៉ាស៊ីនមេ dev ជាមួយ hot reload (Vite, webpack)។"],
    ],
    practices: [
      [
        "Use application-level heartbeats (ping every 25-30s) so idle timeouts of proxies and mobile networks do not drop connections.",
        "ប្រើ heartbeat កម្រិតកម្មវិធី (ping រៀងរាល់ 25-30s) ដើម្បីកុំឲ្យ timeout ទំនេររបស់ proxy និងបណ្ដាញទូរស័ព្ទផ្ដាច់ការតភ្ជាប់។",
      ],
      [
        "Raise `worker_connections`: every WebSocket holds two connections (client and backend) for its whole life.",
        "បង្កើន `worker_connections`៖ WebSocket នីមួយៗកាន់ពីរការតភ្ជាប់ (client និង backend) ពេញមួយជីវិត។",
      ],
      [
        "Use `wss://` only; plain `ws://` is blocked on HTTPS pages (mixed content).",
        "ប្រើ `wss://` តែប៉ុណ្ណោះ; `ws://` ធម្មតាត្រូវបានរារាំងលើទំព័រ HTTPS (mixed content)។",
      ],
    ],
    errors: [
      [
        ["WebSocket connection failed: 400 / 426 Upgrade Required", "WebSocket connection failed: 400 / 426 Upgrade Required"],
        [
          "`proxy_http_version 1.1` or the `Upgrade`/`Connection` headers are missing.",
          "`proxy_http_version 1.1` ឬ header `Upgrade`/`Connection` បាត់។",
        ],
        [
          "Use the generated block unchanged; check that no other `proxy_set_header Connection` overrides it.",
          "ប្រើប្លុកដែលបានបង្កើតដោយមិនប្ដូរ; ពិនិត្យថាគ្មាន `proxy_set_header Connection` ផ្សេងជំនួសវា។",
        ],
      ],
      [
        ["Connection closes after 60 seconds", "ការតភ្ជាប់បិទក្រោយ 60 វិនាទី"],
        ["Default `proxy_read_timeout 60s` with no traffic.", "`proxy_read_timeout 60s` លំនាំដើមដោយគ្មានចរាចរណ៍។"],
        ["Raise `readTimeout` and add heartbeats.", "បង្កើន `readTimeout` និងបន្ថែម heartbeat។"],
      ],
      [
        ["worker_connections are not enough", "worker_connections are not enough"],
        ["Each WebSocket uses two connections.", "WebSocket នីមួយៗប្រើពីរការតភ្ជាប់។"],
        ["Raise `worker_connections` and `worker_rlimit_nofile`.", "បង្កើន `worker_connections` និង `worker_rlimit_nofile`។"],
      ],
    ],
    security: [
      [
        "Browsers do not apply the same-origin policy to WebSocket handshakes: check `Origin` (here or in the app) and authenticate with a token, or cross-site hijacking is possible.",
        "browser មិនអនុវត្តគោលការណ៍ same-origin លើ handshake WebSocket ទេ៖ ពិនិត្យ `Origin` (នៅទីនេះ ឬក្នុងកម្មវិធី) ហើយផ្ទៀងផ្ទាត់ដោយ token បើមិនដូច្នេះទេ cross-site hijacking អាចកើតឡើង។",
      ],
      [
        "Limit connections per client with `limit_conn` to prevent socket exhaustion.",
        "កំណត់ការតភ្ជាប់ក្នុងមួយអតិថិជនដោយ `limit_conn` ដើម្បីការពារការអស់ socket។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Test the handshake", "សាកល្បង handshake"],
        "curl -i -N -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: SGVsbG8sIHdvcmxkIQ==' https://ws.example.com/ws/",
      ],
      [["Interactive client", "client អន្តរកម្ម"], "websocat wss://ws.example.com/ws/"],
    ],
    related: [
      "nginx-reverse-proxy-generator",
      "nginx-connection-limit-generator",
      "nginx-load-balancer-generator",
      "nginx-http-to-https-redirect-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 5
  buildDoc({
    slug: "nginx-tcp-proxy-generator",
    overview: [
      "Generates a `stream {}` TCP proxy/load balancer for non-HTTP protocols (MySQL, PostgreSQL, Redis, SSH, SMTP, MQTT, custom): an `upstream`, a `server` with the listen port, timeouts, an IP allow-list, an access log, optional TLS termination and the PROXY protocol.",
      "បង្កើត TCP proxy/load balancer `stream {}` សម្រាប់ protocol ដែលមិនមែន HTTP (MySQL, PostgreSQL, Redis, SSH, SMTP, MQTT, ផ្ទាល់ខ្លួន)៖ `upstream` `server` ជាមួយ port ស្ដាប់ timeout allow-list IP access log ការបញ្ចប់ TLS ជាជម្រើស និង PROXY protocol។",
    ],
    purpose: [
      "nginx can forward raw TCP at layer 4: load balance database replicas, put TLS in front of a plaintext service, or expose an internal service on one public port, with the same upstream health logic as HTTP.",
      "nginx អាចបញ្ជូន TCP ឆៅនៅស្រទាប់ 4៖ ចែកបន្ទុក replica មូលដ្ឋានទិន្នន័យ ដាក់ TLS មុខសេវាអក្សរធម្មតា ឬបង្ហាញសេវាខាងក្នុងលើ port សាធារណៈមួយ ជាមួយ health logic ដូច HTTP។",
    ],
    whenToUse: [
      "For any TCP service that cannot use HTTP. The `stream` block goes at the top level of nginx.conf, beside `http`; it needs `--with-stream` (and `--with-stream_ssl_module` for TLS).",
      "សម្រាប់សេវា TCP ណាដែលមិនអាចប្រើ HTTP។ ប្លុក `stream` ដាក់នៅកម្រិតកំពូលនៃ nginx.conf ក្បែរ `http`; វាត្រូវការ `--with-stream` (និង `--with-stream_ssl_module` សម្រាប់ TLS)។",
    ],
    steps: [
      [
        "Enter the listen port and the backend servers (one per line, with `weight`, `backup`...).",
        "បញ្ចូល port ស្ដាប់ និងម៉ាស៊ីនមេ backend (មួយក្នុងមួយបន្ទាត់ ជាមួយ `weight`, `backup`...)។",
      ],
      [
        "Choose the method (`least_conn` suits long-lived sessions) and the timeouts.",
        "ជ្រើសវិធី (`least_conn` សមស្របសម្រាប់ session យូរ) និង timeout។",
      ],
      ["Add an allow-list of client networks; everything else is denied.", "បន្ថែម allow-list នៃបណ្ដាញអតិថិជន; ផ្សេងទៀតត្រូវបានបដិសេធ។"],
      [
        "Optionally terminate TLS or send the PROXY protocol, then include the file at main level and reload.",
        "ជាជម្រើស បញ្ចប់ TLS ឬផ្ញើ PROXY protocol បន្ទាប់មក include ឯកសារនៅកម្រិត main ហើយ reload។",
      ],
    ],
    options: [
      ["port", ["Port nginx listens on.", "port ដែល nginx ស្ដាប់។"], "3306"],
      [
        "servers",
        [
          "Backends: `host:port` with `weight=`, `max_fails=`, `fail_timeout=`, `backup`, `down`.",
          "backend៖ `host:port` ជាមួយ `weight=`, `max_fails=`, `fail_timeout=`, `backup`, `down`។",
        ],
        "10.0.0.21:3306 / 10.0.0.22:3306 backup",
      ],
      [
        "method",
        ["Balancing method.", "វិធី balancing។"],
        "round_robin",
        ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"],
      ],
      ["connectTimeout", ["`proxy_connect_timeout` to a backend.", "`proxy_connect_timeout` ទៅ backend។"], "5s"],
      ["proxyTimeout", ["`proxy_timeout`: idle time before the connection is closed.", "`proxy_timeout`៖ ពេលទំនេរមុនបិទការតភ្ជាប់។"], "10m"],
      [
        "terminateTls",
        [
          "`listen ... ssl` with certificate paths; the backend side stays plain TCP.",
          "`listen ... ssl` ជាមួយផ្លូវ certificate; ផ្នែក backend នៅជា TCP ធម្មតា។",
        ],
        "false",
      ],
      ["certPath", ["Certificate when TLS is terminated.", "certificate ពេលបញ្ចប់ TLS។"], "/etc/nginx/ssl/tcp.crt"],
      ["keyPath", ["Private key when TLS is terminated.", "private key ពេលបញ្ចប់ TLS។"], "/etc/nginx/ssl/tcp.key"],
      [
        "proxyProtocol",
        [
          "Sends the PROXY protocol header so the backend sees the client address (the backend must expect it).",
          "ផ្ញើ PROXY protocol header ដើម្បីឲ្យ backend ឃើញអាសយដ្ឋានអតិថិជន (backend ត្រូវតែរំពឹងវា)។",
        ],
        "false",
      ],
      [
        "allow",
        [
          "Allowed networks, one per line; adds `deny all` last. Empty means everyone.",
          "បណ្ដាញដែលអនុញ្ញាត មួយក្នុងមួយបន្ទាត់; បន្ថែម `deny all` ចុងក្រោយ។ ទទេមានន័យថាអ្នកទាំងអស់។",
        ],
        "10.0.0.0/8 / 192.168.0.0/16",
      ],
      [
        "accessLog",
        [
          "Defines a stream `log_format tcp` and writes `/var/log/nginx/tcp-access.log`.",
          "កំណត់ stream `log_format tcp` ហើយសរសេរ `/var/log/nginx/tcp-access.log`។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: [
      "stream",
      ["listen", "stream"],
      ["proxy_pass", "stream"],
      ["proxy_connect_timeout", "stream"],
      "proxy_timeout",
      "proxy_protocol",
      ["allow", "stream"],
      ["deny", "stream"],
      ["access_log", "stream"],
      "ssl_certificate",
      "ssl_protocols",
    ],
    basic: [
      ex(
        ["MySQL replicas with an allow-list", "replica MySQL ជាមួយ allow-list"],
        `events {}
stream {
    log_format tcp '$remote_addr [$time_local] $protocol $status $bytes_sent $bytes_received $session_time "$upstream_addr"';
    upstream tcp_backend {
        server 10.0.0.21:3306;
        server 10.0.0.22:3306 backup;
    }
    server {
        listen 3306;
        access_log /var/log/nginx/tcp-access.log tcp;
        allow 10.0.0.0/8;
        allow 192.168.0.0/16;
        deny all;
        proxy_pass tcp_backend;
        proxy_connect_timeout 5s;
        proxy_timeout 10m;
    }
}`,
        {
          description: [
            "This is a full file with `events {}` so it can be tested alone; in your real nginx.conf place only the `stream {}` block next to `http {}`.",
            "នេះជាឯកសារពេញលេញដែលមាន `events {}` ដើម្បីសាកល្បងដោយឡែក; ក្នុង nginx.conf ពិតដាក់តែប្លុក `stream {}` ក្បែរ `http {}`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["TLS termination in front of a plaintext Redis", "ការបញ្ចប់ TLS មុខ Redis អក្សរធម្មតា"],
        `events {}
stream {
    upstream redis_backend {
        server 10.0.0.31:6379;
    }
    server {
        listen 6380 ssl;
        ssl_certificate     /etc/nginx/ssl/tcp.crt;
        ssl_certificate_key /etc/nginx/ssl/tcp.key;
        ssl_protocols TLSv1.2 TLSv1.3;
        proxy_pass redis_backend;
        proxy_timeout 1h;
    }
}`,
        {
          description: [
            "Clients connect with `redis-cli --tls -p 6380`; traffic between nginx and Redis stays on the private network.",
            "អតិថិជនតភ្ជាប់ដោយ `redis-cli --tls -p 6380`; ចរាចរណ៍រវាង nginx និង Redis នៅលើបណ្ដាញឯកជន។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Read replicas of PostgreSQL/MySQL behind one address with `least_conn`.",
        "replica អានរបស់ PostgreSQL/MySQL ក្រោមអាសយដ្ឋានមួយជាមួយ `least_conn`។",
      ],
      ["SSH jump port forwarding to a private subnet (with an allow-list).", "បញ្ជូន port SSH jump ទៅ subnet ឯកជន (ជាមួយ allow-list)។"],
      [
        "MQTT or SMTP load balancing with the PROXY protocol to keep the client IP.",
        "load balancing MQTT ឬ SMTP ជាមួយ PROXY protocol ដើម្បីរក្សា IP អតិថិជន។",
      ],
    ],
    practices: [
      [
        "Never expose a database port to the internet without an allow-list and TLS.",
        "កុំបង្ហាញ port មូលដ្ឋានទិន្នន័យទៅអ៊ីនធឺណិតដោយគ្មាន allow-list និង TLS។",
      ],
      [
        "Use long `proxy_timeout` for idle database pools, shorter for request/response protocols.",
        "ប្រើ `proxy_timeout` វែងសម្រាប់ pool មូលដ្ឋានទិន្នន័យទំនេរ ខ្លីជាងសម្រាប់ protocol សំណើ/ការឆ្លើយតប។",
      ],
      [
        "With `proxy_protocol on`, make sure the backend is configured to parse it, otherwise every connection fails.",
        "ជាមួយ `proxy_protocol on` ប្រាកដថា backend ត្រូវបានកំណត់ឲ្យញែកវា បើមិនដូច្នេះទេការតភ្ជាប់ទាំងអស់បរាជ័យ។",
      ],
    ],
    errors: [
      [
        ['unknown directive "stream"', 'unknown directive "stream"'],
        [
          "nginx is built without the stream module (some distribution packages ship it as a separate package).",
          "nginx ត្រូវបាន build ដោយគ្មាន module stream (កញ្ចប់ distribution ខ្លះដាក់វាជាកញ្ចប់ដាច់ដោយឡែក)។",
        ],
        [
          "Install `nginx-mod-stream` / `libnginx-mod-stream` or use the nginx.org package; check `nginx -V` for `--with-stream`.",
          "ដំឡើង `nginx-mod-stream` / `libnginx-mod-stream` ឬប្រើកញ្ចប់ nginx.org; ពិនិត្យ `nginx -V` រក `--with-stream`។",
        ],
      ],
      [
        ['"stream" directive is not allowed here', '"stream" directive is not allowed here'],
        ["The stream block was included inside `http {}`.", "ប្លុក stream ត្រូវបាន include ក្នុង `http {}`។"],
        ["Include it at the top level of nginx.conf.", "include វានៅកម្រិតកំពូលនៃ nginx.conf។"],
      ],
      [
        ["Backend sees nginx's IP only", "backend ឃើញតែ IP របស់ nginx"],
        ["Layer 4 proxying hides the client address.", "proxy ស្រទាប់ 4 លាក់អាសយដ្ឋានអតិថិជន។"],
        [
          "Use `proxy_protocol on` and enable PROXY protocol on the backend, or accept the limitation.",
          "ប្រើ `proxy_protocol on` ហើយបើក PROXY protocol លើ backend ឬទទួលយកដែនកំណត់។",
        ],
      ],
    ],
    security: [
      [
        "A TCP proxy is an open door to the backend: use `allow`/`deny` (checked before any data is read) and a firewall.",
        "TCP proxy គឺជាទ្វារបើកទៅ backend៖ ប្រើ `allow`/`deny` (ពិនិត្យមុនអានទិន្នន័យណាមួយ) និង firewall។",
      ],
      [
        "When terminating TLS, protect the private key and use `TLSv1.2 TLSv1.3` only.",
        "ពេលបញ្ចប់ TLS ការពារ private key ហើយប្រើតែ `TLSv1.2 TLSv1.3`។",
      ],
    ],
    compat: [
      [
        "stream",
        [
          "Stream module: nginx 1.9.0+ with `--with-stream`; `--with-stream_ssl_module` for TLS; `proxy_protocol` since 1.9.2. In NGINX Plus the stream module is included.",
          "module stream៖ nginx 1.9.0+ ជាមួយ `--with-stream`; `--with-stream_ssl_module` សម្រាប់ TLS; `proxy_protocol` ចាប់ពី 1.9.2។ ក្នុង NGINX Plus module stream មានរួច។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [["Check that the port is listening", "ពិនិត្យថា port កំពុងស្ដាប់"], "sudo ss -ltnp | grep ':3306'"],
      [["Connect through the proxy", "តភ្ជាប់តាម proxy"], "mysql -h proxy.example.com -P 3306 -u app -p -e 'select @@hostname'"],
      [
        ["Raw TCP and TLS check", "ពិនិត្យ TCP ឆៅ និង TLS"],
        "nc -vz proxy.example.com 3306   # TLS: openssl s_client -connect proxy.example.com:6380 -brief",
      ],
    ],
    related: [
      "nginx-udp-proxy-generator",
      "nginx-load-balancer-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-ssl-tls-config-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 6
  buildDoc({
    slug: "nginx-udp-proxy-generator",
    overview: [
      "Generates a `stream {}` UDP proxy/load balancer for DNS, syslog, WireGuard, game or custom datagram services: `listen ... udp`, expected responses per request, a short session timeout, `reuseport` and optionally the same port on TCP (DNS over TCP).",
      "បង្កើត UDP proxy/load balancer `stream {}` សម្រាប់ DNS, syslog, WireGuard, game ឬសេវា datagram ផ្ទាល់ខ្លួន៖ `listen ... udp` ចំនួនការឆ្លើយតបរំពឹងក្នុងមួយសំណើ session timeout ខ្លី `reuseport` និង port ដូចគ្នាលើ TCP (DNS over TCP) ជាជម្រើស។",
    ],
    purpose: [
      "UDP has no connection, so nginx tracks sessions by client address and needs hints: how many reply datagrams to expect (`proxy_responses`) and how long to wait (`proxy_timeout`). Wrong values leak sessions or cut replies.",
      "UDP គ្មានការតភ្ជាប់ ដូច្នេះ nginx តាមដាន session តាមអាសយដ្ឋានអតិថិជន ហើយត្រូវការគន្លឹះ៖ ចំនួន datagram ឆ្លើយតបដែលរំពឹង (`proxy_responses`) និងពេលរង់ចាំ (`proxy_timeout`)។ តម្លៃខុសធ្វើឲ្យ session លេច ឬកាត់ការឆ្លើយតប។",
    ],
    whenToUse: [
      "Load balancing DNS resolvers, a syslog collector pool, or exposing WireGuard on a shared IP. Needs `--with-stream`.",
      "load balancing DNS resolver, pool ម៉ាស៊ីនប្រមូល syslog ឬបង្ហាញ WireGuard លើ IP រួម។ ត្រូវការ `--with-stream`។",
    ],
    steps: [
      [
        "Pick a preset (DNS, syslog, WireGuard) to prefill port and response count, or choose custom.",
        "ជ្រើស preset (DNS, syslog, WireGuard) ដើម្បីបំពេញ port និងចំនួនការឆ្លើយតបជាមុន ឬជ្រើសផ្ទាល់ខ្លួន។",
      ],
      ["List the backend servers.", "បញ្ជីម៉ាស៊ីនមេ backend។"],
      [
        "Set `responses` (0 for fire-and-forget like syslog, 1 for request/response like DNS) and the session timeout.",
        "កំណត់ `responses` (0 សម្រាប់ fire-and-forget ដូច syslog 1 សម្រាប់ request/response ដូច DNS) និង session timeout។",
      ],
      [
        "Add the file at main level, reload, test with `dig @proxy` or `logger`.",
        "បន្ថែមឯកសារនៅកម្រិត main reload សាកល្បងដោយ `dig @proxy` ឬ `logger`។",
      ],
    ],
    options: [
      [
        "preset",
        [
          "Fills sensible defaults for `dns` (53, 1 response), `syslog` (514, no response), `wireguard` (51820) or `custom`.",
          "បំពេញតម្លៃលំនាំដើមសមហេតុផលសម្រាប់ `dns` (53, 1 ការឆ្លើយតប) `syslog` (514 គ្មានការឆ្លើយតប) `wireguard` (51820) ឬ `custom`។",
        ],
        "dns",
        ["dns", "syslog", "wireguard", "custom"],
      ],
      ["port", ["UDP port to listen on.", "port UDP ដែលស្ដាប់។"], "53"],
      ["servers", ["Backends `host:port`.", "backend `host:port`។"], "10.0.0.2:53 / 10.0.0.3:53"],
      [
        "method",
        ["Balancing method.", "វិធី balancing។"],
        "round_robin",
        ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"],
      ],
      [
        "responses",
        [
          "`proxy_responses`: datagrams expected back per request; 0 means none.",
          "`proxy_responses`៖ datagram រំពឹងត្រឡប់ក្នុងមួយសំណើ; 0 មានន័យថាគ្មាន។",
        ],
        "1",
      ],
      [
        "proxyTimeout",
        ["`proxy_timeout`: how long a UDP session waits for a reply.", "`proxy_timeout`៖ រយៈពេលដែល session UDP រង់ចាំចម្លើយ។"],
        "1s",
      ],
      [
        "reuseport",
        [
          "Adds `reuseport` so each worker has its own socket (better distribution and performance).",
          "បន្ថែម `reuseport` ដើម្បីឲ្យ worker នីមួយៗមាន socket ផ្ទាល់ខ្លួន (ការចែកចាយនិងដំណើរការល្អជាង)។",
        ],
        "true",
      ],
      [
        "alsoTcp",
        [
          "For DNS: also `listen 53;` for TCP (large answers, zone transfers, DNSSEC).",
          "សម្រាប់ DNS៖ ក៏ `listen 53;` សម្រាប់ TCP (ចម្លើយធំ zone transfer DNSSEC)។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["stream", ["listen", "stream"], ["proxy_pass", "stream"], "proxy_responses", "proxy_timeout", "proxy_requests"],
    basic: [
      ex(
        ["DNS forwarder over UDP and TCP", "DNS forwarder លើ UDP និង TCP"],
        `events {}
stream {
    upstream udp_backend {
        server 10.0.0.2:53;
        server 10.0.0.3:53;
    }
    server {
        listen 53 udp reuseport;
        listen 53;
        proxy_pass udp_backend;
        proxy_responses 1;
        proxy_timeout 1s;
    }
}`,
        { output: "dig @127.0.0.1 example.com A +short -> answer from one of the backends" },
      ),
    ],
    advanced: [
      ex(
        ["Syslog collector pool (no replies expected)", "pool ម៉ាស៊ីនប្រមូល syslog (មិនរំពឹងចម្លើយ)"],
        `events {}
stream {
    upstream syslog_backend {
        hash $remote_addr consistent;
        server 10.0.0.50:514;
        server 10.0.0.51:514;
    }
    server {
        listen 514 udp reuseport;
        proxy_pass syslog_backend;
        proxy_responses 0;
        proxy_timeout 5s;
    }
}`,
        {
          description: [
            "`hash $remote_addr consistent` sends all messages of one host to the same collector, which keeps multi-line events together.",
            "`hash $remote_addr consistent` ផ្ញើសារទាំងអស់របស់ host មួយទៅម៉ាស៊ីនប្រមូលដូចគ្នា ដែលរក្សាព្រឹត្តិការណ៍ច្រើនបន្ទាត់ជាមួយគ្នា។",
          ],
        },
      ),
    ],
    useCases: [
      ["Highly available DNS entry for an office network.", "ចំណុចចូល DNS ដែលមាន availability ខ្ពស់សម្រាប់បណ្ដាញការិយាល័យ។"],
      [
        "One public UDP port for several WireGuard servers chosen by client IP hash.",
        "port UDP សាធារណៈមួយសម្រាប់ម៉ាស៊ីនមេ WireGuard ច្រើនដែលជ្រើសដោយ hash IP អតិថិជន។",
      ],
      ["Spreading log traffic over several syslog or Graylog nodes.", "ចែកចរាចរណ៍ log ទៅ node syslog ឬ Graylog ច្រើន។"],
    ],
    practices: [
      [
        "Use `proxy_responses` exactly: too low leaves sessions open, too high cuts later replies.",
        "ប្រើ `proxy_responses` ឲ្យត្រឹមត្រូវ៖ ទាបពេកទុក session បើក ខ្ពស់ពេកកាត់ចម្លើយក្រោយ។",
      ],
      [
        "Keep UDP timeouts short for request/response protocols to save memory.",
        "រក្សា timeout UDP ឲ្យខ្លីសម្រាប់ protocol សំណើ/ការឆ្លើយតប ដើម្បីសន្សំអង្គចងចាំ។",
      ],
      [
        "Open the UDP port in the firewall explicitly; TCP rules do not cover it.",
        "បើក port UDP ក្នុង firewall ឲ្យច្បាស់; ច្បាប់ TCP មិនគ្របដណ្ដប់វាទេ។",
      ],
    ],
    errors: [
      [
        ["Clients time out although the backend answers", "អតិថិជន timeout ទោះ backend ឆ្លើយ"],
        [
          "Firewall drops the backend's reply because nginx's source address differs, or `proxy_timeout` is too short.",
          "firewall ទម្លាក់ចម្លើយរបស់ backend ព្រោះអាសយដ្ឋានប្រភពរបស់ nginx ខុស ឬ `proxy_timeout` ខ្លីពេក។",
        ],
        [
          "Test with `tcpdump -ni any udp port 53` on both sides and raise the timeout.",
          "សាកល្បងដោយ `tcpdump -ni any udp port 53` លើទាំងពីរភាគី ហើយបង្កើន timeout។",
        ],
      ],
      [
        ["Sessions pile up (memory grows)", "session កើនឡើង (អង្គចងចាំកើន)"],
        [
          "`proxy_responses` is missing or too high for a protocol without replies.",
          "`proxy_responses` បាត់ ឬខ្ពស់ពេកសម្រាប់ protocol ដែលគ្មានចម្លើយ។",
        ],
        ["Set `proxy_responses 0;` for fire-and-forget traffic.", "កំណត់ `proxy_responses 0;` សម្រាប់ចរាចរណ៍ fire-and-forget។"],
      ],
      [
        ["bind() to 0.0.0.0:53 failed (98: Address already in use)", "bind() to 0.0.0.0:53 failed (98: Address already in use)"],
        ["`systemd-resolved` or another resolver already uses port 53.", "`systemd-resolved` ឬ resolver ផ្សេងប្រើ port 53 រួចហើយ។"],
        [
          "Bind to a specific address (`listen 192.0.2.10:53 udp;`) or stop the other service.",
          "bind ទៅអាសយដ្ឋានជាក់លាក់ (`listen 192.0.2.10:53 udp;`) ឬបញ្ឈប់សេវាផ្សេង។",
        ],
      ],
    ],
    security: [
      [
        "An open UDP DNS forwarder can be abused for amplification attacks: restrict it with `allow`/`deny` or a firewall to your own networks.",
        "DNS forwarder UDP ដែលបើកអាចត្រូវបានរំលោភសម្រាប់ amplification attack៖ ដាក់កម្រិតវាដោយ `allow`/`deny` ឬ firewall ទៅបណ្ដាញរបស់អ្នក។",
      ],
      [
        "UDP source addresses can be spoofed; do not use them for access control without further validation.",
        "អាសយដ្ឋានប្រភព UDP អាចត្រូវបានក្លែង; កុំប្រើវាសម្រាប់ control ចូលដោយគ្មានការផ្ទៀងផ្ទាត់បន្ថែម។",
      ],
    ],
    checkConfig: true,
    verify: [
      [["DNS test", "សាកល្បង DNS"], "dig @127.0.0.1 example.com A +short"],
      [["Send a syslog test line", "ផ្ញើបន្ទាត់សាកល្បង syslog"], "logger -n 127.0.0.1 -P 514 -d 'nginx udp test'"],
      [["Confirm UDP listeners", "បញ្ជាក់ UDP listener"], "sudo ss -lunp | grep nginx"],
    ],
    related: ["nginx-tcp-proxy-generator", "nginx-load-balancer-generator", "nginx-ip-allow-deny-generator"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 7
  buildDoc({
    slug: "nginx-grpc-proxy-generator",
    overview: [
      "Generates a gRPC proxy: HTTP/2 on the client side (TLS by default), `grpc_pass` to the backend (plain `grpc://` or TLS `grpcs://`), per-service locations, long streaming timeouts, larger message size and a mapping of backend failures to the gRPC status `UNAVAILABLE`.",
      "បង្កើត gRPC proxy៖ HTTP/2 ខាងអតិថិជន (TLS តាមលំនាំដើម) `grpc_pass` ទៅ backend (`grpc://` ធម្មតា ឬ TLS `grpcs://`) location ក្នុងមួយសេវា timeout streaming វែង ទំហំសារធំជាង និងការផ្គូផ្គងបរាជ័យ backend ទៅ gRPC status `UNAVAILABLE`។",
    ],
    purpose: [
      "gRPC is HTTP/2 with trailers; `proxy_pass` cannot carry it. `grpc_pass` (nginx 1.13.10+) can, and gRPC clients expect gRPC-formatted errors instead of an HTML 502 page.",
      "gRPC គឺជា HTTP/2 ជាមួយ trailer; `proxy_pass` មិនអាចដឹកវាទេ។ `grpc_pass` (nginx 1.13.10+) អាច ហើយ client gRPC រំពឹងកំហុសទ្រង់ទ្រាយ gRPC ជំនួសទំព័រ HTML 502។",
    ],
    whenToUse: [
      "Exposing gRPC services (Go, Java, .NET, Python) behind a single TLS endpoint, load balancing gRPC backends, or routing different services (`/pkg.Service/`) to different upstreams.",
      "បង្ហាញសេវា gRPC (Go, Java, .NET, Python) ក្រោម endpoint TLS តែមួយ load balancing backend gRPC ឬ route សេវាផ្សេងៗ (`/pkg.Service/`) ទៅ upstream ផ្សេងគ្នា។",
    ],
    steps: [
      [
        "Enter the domain and the backend `host:port`; tick `backendTls` if the backend itself speaks TLS.",
        "បញ្ចូលដែន និង `host:port` របស់ backend; ធីក `backendTls` បើ backend ខ្លួនឯងនិយាយ TLS។",
      ],
      [
        "List service paths (`/helloworld.Greeter/`) or leave empty to proxy everything.",
        "បញ្ជីផ្លូវសេវា (`/helloworld.Greeter/`) ឬទុកទទេដើម្បី proxy ទាំងអស់។",
      ],
      ["Set streaming timeouts and the maximum message size.", "កំណត់ timeout streaming និងទំហំសារអតិបរមា។"],
      [
        "Keep TLS on (gRPC clients normally require it); copy, test, reload.",
        "រក្សា TLS បើក (client gRPC ជាធម្មតាតម្រូវវា); ចម្លង សាកល្បង reload។",
      ],
    ],
    options: [
      ["domain", ["Server name(s).", "ឈ្មោះម៉ាស៊ីនមេ។"], "grpc.example.com"],
      ["backend", ["gRPC backend `host:port` (goes into an upstream).", "backend gRPC `host:port` (ចូល upstream)។"], "127.0.0.1:50051"],
      ["backendTls", ["Uses `grpcs://` and `grpc_ssl_server_name on`.", "ប្រើ `grpcs://` និង `grpc_ssl_server_name on`។"], "false"],
      [
        "services",
        [
          "One path per line; each gets a location with `grpc_pass`. Empty = one location `/`.",
          "មួយផ្លូវក្នុងមួយបន្ទាត់; នីមួយៗទទួល location ជាមួយ `grpc_pass`។ ទទេ = location តែមួយ `/`។",
        ],
        "/helloworld.Greeter/ / /health.Health/",
      ],
      [
        "readTimeout",
        [
          "`grpc_read_timeout`: must exceed the longest silent period of streaming RPCs.",
          "`grpc_read_timeout`៖ ត្រូវលើសរយៈពេលស្ងាត់វែងបំផុតនៃ RPC streaming។",
        ],
        "300s",
      ],
      ["sendTimeout", ["`grpc_send_timeout`.", "`grpc_send_timeout`។"], "300s"],
      [
        "clientMaxBody",
        [
          "Largest gRPC message (`client_max_body_size`; default 1m is too small for many APIs).",
          "សារ gRPC ធំបំផុត (`client_max_body_size`; លំនាំដើម 1m តូចពេកសម្រាប់ API ច្រើន)។",
        ],
        "16m",
      ],
      [
        "errorMapping",
        [
          "Adds `error_page 502 503 504 = @grpc_unavailable` with `grpc-status: 14` so clients see `UNAVAILABLE` and can retry.",
          "បន្ថែម `error_page 502 503 504 = @grpc_unavailable` ជាមួយ `grpc-status: 14` ដើម្បីឲ្យអតិថិជនឃើញ `UNAVAILABLE` ហើយអាច retry។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output", ...TLS_COMMON],
    directives: [
      "grpc_pass",
      "grpc_set_header",
      "grpc_read_timeout",
      "grpc_send_timeout",
      "grpc_connect_timeout",
      "grpc_ssl_server_name",
      "grpc_ssl_verify",
      "grpc_intercept_errors",
      "client_max_body_size",
      "error_page",
      "http2",
    ],
    basic: [
      ex(
        ["gRPC over TLS with HTTP/2", "gRPC លើ TLS ជាមួយ HTTP/2"],
        `upstream grpc_backend {
    server 127.0.0.1:50051;
    keepalive 16;
}
server {
    listen 443 ssl;
    http2 on;
    server_name grpc.example.com;
    ssl_certificate     /etc/letsencrypt/live/grpc.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/grpc.example.com/privkey.pem;
    client_max_body_size 16m;

    location / {
        grpc_pass grpc://grpc_backend;
        grpc_set_header X-Real-IP $remote_addr;
        grpc_read_timeout 300s;
        grpc_send_timeout 300s;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Per-service routes with a gRPC-style error", "route ក្នុងមួយសេវា ជាមួយកំហុសបែប gRPC"],
        `upstream greeter { server 127.0.0.1:50051; }
upstream health  { server 127.0.0.1:50052; }
server {
    listen 443 ssl;
    http2 on;
    server_name grpc.example.com;
    ssl_certificate     /etc/letsencrypt/live/grpc.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/grpc.example.com/privkey.pem;

    location /helloworld.Greeter/ {
        grpc_pass grpc://greeter;
        error_page 502 503 504 = @grpc_unavailable;
    }
    location /health.Health/ {
        grpc_pass grpc://health;
        error_page 502 503 504 = @grpc_unavailable;
    }
    location @grpc_unavailable {
        internal;
        default_type application/grpc;
        add_header grpc-status 14;
        add_header grpc-message "unavailable";
        return 204;
    }
}`,
        {
          description: [
            "The service path is the gRPC method prefix `/<package>.<Service>/`, so one hostname can route many services.",
            "ផ្លូវសេវាគឺ prefix method gRPC `/<package>.<Service>/` ដូច្នេះ hostname មួយអាច route សេវាច្រើន។",
          ],
        },
      ),
    ],
    useCases: [
      ["Public TLS endpoint for internal gRPC microservices.", "endpoint TLS សាធារណៈសម្រាប់ microservice gRPC ខាងក្នុង។"],
      [
        "Routing `/pkg.UserService/` and `/pkg.OrderService/` to different pools.",
        "route `/pkg.UserService/` និង `/pkg.OrderService/` ទៅ pool ផ្សេងគ្នា។",
      ],
      [
        "Load balancing gRPC across replicas with `least_conn` (long-lived HTTP/2 connections make round robin uneven).",
        "load balancing gRPC លើ replica ដោយ `least_conn` (ការតភ្ជាប់ HTTP/2 យូរធ្វើឲ្យ round robin មិនស្មើ)។",
      ],
    ],
    practices: [
      [
        "Use TLS with HTTP/2 ALPN; browsers and most gRPC clients cannot use cleartext h2c.",
        "ប្រើ TLS ជាមួយ HTTP/2 ALPN; browser និង client gRPC ភាគច្រើនមិនអាចប្រើ h2c អក្សរធម្មតា។",
      ],
      [
        "Raise `grpc_read_timeout` for streaming RPCs and use gRPC keepalive pings so idle streams survive.",
        "បង្កើន `grpc_read_timeout` សម្រាប់ RPC streaming ហើយប្រើ gRPC keepalive ping ដើម្បីឲ្យ stream ទំនេររួចផុត។",
      ],
      [
        "Set `client_max_body_size` to your largest message; gRPC messages above it fail with `RESOURCE_EXHAUSTED`/413.",
        "កំណត់ `client_max_body_size` ទៅសារធំបំផុតរបស់អ្នក; សារ gRPC លើសវាបរាជ័យដោយ `RESOURCE_EXHAUSTED`/413។",
      ],
    ],
    errors: [
      [
        ['unknown directive "grpc_pass"', 'unknown directive "grpc_pass"'],
        ["nginx older than 1.13.10.", "nginx ចាស់ជាង 1.13.10។"],
        ["Upgrade nginx.", "អាប់គ្រេដ nginx។"],
      ],
      [
        [
          "upstream rejected request with error 'PROTOCOL_ERROR' / client sees UNAVAILABLE",
          "upstream rejected request with error 'PROTOCOL_ERROR' / client sees UNAVAILABLE",
        ],
        ["The backend expects TLS but `grpc://` was used, or the reverse.", "backend រំពឹង TLS ប៉ុន្តែប្រើ `grpc://` ឬផ្ទុយ។"],
        ["Match the scheme: `grpcs://` for a TLS backend.", "ផ្គូផ្គង scheme៖ `grpcs://` សម្រាប់ backend TLS។"],
      ],
      [
        ["Streaming RPC dies after 60 seconds", "RPC streaming ស្លាប់ក្រោយ 60 វិនាទី"],
        ["Default `grpc_read_timeout` is 60s.", "`grpc_read_timeout` លំនាំដើមគឺ 60s។"],
        ["Raise it, or send keepalive pings from the client.", "បង្កើនវា ឬផ្ញើ keepalive ping ពី client។"],
      ],
    ],
    security: [
      [
        "Use `grpcs://` plus `grpc_ssl_verify on` when the backend is on a shared network.",
        "ប្រើ `grpcs://` បូក `grpc_ssl_verify on` ពេល backend នៅលើបណ្ដាញរួម។",
      ],
      [
        "Disable gRPC server reflection in production; it lists your whole API.",
        "បិទ gRPC server reflection ក្នុង production; វាបញ្ជី API ទាំងមូលរបស់អ្នក។",
      ],
      [
        "Use mutual TLS (see the Mutual TLS generator) for service-to-service calls.",
        "ប្រើ mutual TLS (មើលឧបករណ៍ Mutual TLS) សម្រាប់ការហៅសេវាទៅសេវា។",
      ],
    ],
    compat: [
      [
        "gRPC",
        [
          "`grpc_pass` needs nginx 1.13.10+ and HTTP/2 on the listening side (`http2 on;` from 1.25.1, otherwise `listen 443 ssl http2;`). The HTTP/2 module is included in official packages.",
          "`grpc_pass` ត្រូវការ nginx 1.13.10+ និង HTTP/2 ខាងស្ដាប់ (`http2 on;` ចាប់ពី 1.25.1 បើមិនដូច្នេះ `listen 443 ssl http2;`)។ module HTTP/2 មានក្នុងកញ្ចប់ផ្លូវការ។",
        ],
      ],
    ],
    checkConfig: true,
    verify: [
      [["List services (only if reflection is on)", "បញ្ជីសេវា (តែពេល reflection បើក)"], "grpcurl grpc.example.com:443 list"],
      [
        ["Call a method through the proxy", "ហៅ method តាម proxy"],
        'grpcurl -d \'{"name":"nginx"}\' grpc.example.com:443 helloworld.Greeter/SayHello',
      ],
      [["Confirm HTTP/2 via ALPN", "បញ្ជាក់ HTTP/2 តាម ALPN"], "openssl s_client -alpn h2 -connect grpc.example.com:443 -brief </dev/null"],
    ],
    related: [
      "nginx-reverse-proxy-generator",
      "nginx-mutual-tls-config-generator",
      "nginx-ssl-tls-config-generator",
      "nginx-load-balancer-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 8
  buildDoc({
    slug: "nginx-url-rewrite-generator",
    overview: [
      "Generates `rewrite` rules from a simple list (`regex replacement [flag]`), with the flags `last`, `break`, `redirect` (302) and `permanent` (301), placed in the server block or inside a location, plus example requests as comments and an optional `.html` removal.",
      "បង្កើតច្បាប់ `rewrite` ពីបញ្ជីសាមញ្ញ (`regex replacement [flag]`) ជាមួយ flag `last`, `break`, `redirect` (302) និង `permanent` (301) ដាក់ក្នុង server block ឬក្នុង location បូកសំណើគំរូជាមតិយោបល់ និងការដក `.html` ជាជម្រើស។",
    ],
    purpose: [
      "`rewrite` is powerful and easy to get wrong: flags change what happens next, captures need parentheses, and regexes with spaces or braces need quotes. The tool validates each regex, quotes where needed and tells you which flag does what.",
      "`rewrite` មានអានុភាព ហើយងាយខុស៖ flag ប្ដូរអ្វីដែលកើតឡើងបន្ទាប់ capture ត្រូវការវង់ក្រចក regex ដែលមានចន្លោះ ឬ brace ត្រូវការសញ្ញាសម្រង់។ ឧបករណ៍ផ្ទៀងផ្ទាត់ regex នីមួយៗ ដាក់សញ្ញាសម្រង់ពេលចាំបាច់ និងប្រាប់ថា flag ណាធ្វើអ្វី។",
    ],
    whenToUse: [
      "Internal rewrites (`last`), clean URLs, legacy path migrations that need captures. For plain redirects use the URL Redirect Generator; for a whole domain use the Domain Redirect Generator.",
      "rewrite ខាងក្នុង (`last`) URL ស្អាត ការផ្លាស់ប្ដូរផ្លូវចាស់ដែលត្រូវការ capture។ សម្រាប់ redirect ធម្មតា ប្រើ URL Redirect Generator; សម្រាប់ដែនទាំងមូល ប្រើ Domain Redirect Generator។",
    ],
    steps: [
      ["Write one rule per line: `^/old/(.*)$ /new/$1 permanent`.", "សរសេរច្បាប់មួយក្នុងមួយបន្ទាត់៖ `^/old/(.*)$ /new/$1 permanent`។"],
      [
        "Choose where the rules go: in `server` (applied before location matching) or inside `location /`.",
        "ជ្រើសកន្លែងដាក់ច្បាប់៖ ក្នុង `server` (អនុវត្តមុនការផ្គូផ្គង location) ឬក្នុង `location /`។",
      ],
      ["Keep the example comments, copy the block into your server and reload.", "រក្សាមតិយោបល់គំរូ ចម្លងប្លុកទៅ server របស់អ្នក ហើយ reload។"],
      [
        "Test every rule with `curl -I` (301/302 for `permanent`/`redirect`, 200 for `last`).",
        "សាកល្បងគ្រប់ច្បាប់ដោយ `curl -I` (301/302 សម្រាប់ `permanent`/`redirect` 200 សម្រាប់ `last`)។",
      ],
    ],
    options: [
      [
        "rules",
        [
          "`regex replacement [flag]` per line; flag defaults to `last`. Use `$1`..`$9` for captures. Quotes are not allowed inside the regex.",
          "`regex replacement [flag]` មួយក្នុងមួយបន្ទាត់; flag លំនាំដើម `last`។ ប្រើ `$1`..`$9` សម្រាប់ capture។ មិនអនុញ្ញាតសញ្ញាសម្រង់ក្នុង regex។",
        ],
        "^/old-blog/(.*)$ /blog/$1 permanent",
      ],
      ["domain", ["Server name used in the generated block.", "ឈ្មោះម៉ាស៊ីនមេដែលប្រើក្នុងប្លុកដែលបានបង្កើត។"], "example.com"],
      [
        "scope",
        [
          "`server`: rules apply to the whole site. `location`: rules inside `location /`.",
          "`server`៖ ច្បាប់អនុវត្តលើគេហទំព័រទាំងមូល។ `location`៖ ច្បាប់ក្នុង `location /`។",
        ],
        "server",
        ["server", "location"],
      ],
      ["testHint", ["Adds `# rule: regex -> target (flag)` comments.", "បន្ថែមមតិយោបល់ `# rule: regex -> target (flag)`។"], "true"],
      [
        "stripHtml",
        [
          "Adds `rewrite ^(.+)\\.html$ $1 permanent;` to drop `.html` from URLs.",
          "បន្ថែម `rewrite ^(.+)\\.html$ $1 permanent;` ដើម្បីដក `.html` ពី URL។",
        ],
        "false",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["rewrite", "return", "try_files", "break", "rewrite_log"],
    basic: [
      ex(
        ["Blog move and tidy trailing slash", "ផ្លាស់ blog និងលុប slash ចុង"],
        `server {
    listen 80;
    server_name example.com;

    rewrite ^/old-blog/(.*)$ /blog/$1 permanent;
    rewrite ^/product/([0-9]+)$ /shop?id=$1 last;
    rewrite ^(/.*)/$ $1 permanent;

    location / {
        try_files $uri $uri/ =404;
    }
}`,
        { output: "curl -sI http://example.com/old-blog/hello -> 301 Location: /blog/hello" },
      ),
    ],
    advanced: [
      ex(
        ["Debugging rewrites with rewrite_log", "debug rewrite ដោយ rewrite_log"],
        `server {
    listen 80;
    server_name example.com;
    error_log /var/log/nginx/rewrite.log notice;
    rewrite_log on;

    rewrite ^/v1/(.*)$ /api/v1/$1 break;
    location /api/ {
        return 200 "api ok\\n";
    }
    location / {
        return 200 "root\\n";
    }
}`,
        {
          description: [
            "`rewrite_log` writes every rewrite step at `notice` level; turn it off again after debugging. `break` stops rewrite processing and keeps the request in the current location.",
            "`rewrite_log` សរសេរគ្រប់ជំហាន rewrite នៅកម្រិត `notice`; បិទវាម្ដងទៀតបន្ទាប់ពី debug។ `break` បញ្ឈប់ដំណើរការ rewrite ហើយរក្សាសំណើក្នុង location បច្ចុប្បន្ន។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Moving `/old-blog/` to `/blog/` with a permanent redirect after a CMS migration.",
        "ផ្លាស់ `/old-blog/` ទៅ `/blog/` ដោយ redirect អចិន្ត្រៃយ៍បន្ទាប់ពីការផ្លាស់ប្ដូរ CMS។",
      ],
      ["Clean URLs: `/product/42` served by `/shop?id=42`.", "URL ស្អាត៖ `/product/42` ត្រូវបានបម្រើដោយ `/shop?id=42`។"],
      ["Removing trailing slashes or `.html` for SEO consistency.", "ដក slash ចុង ឬ `.html` សម្រាប់ភាពស្របគ្នា SEO។"],
    ],
    practices: [
      [
        "Prefer `return 301 ...` when the target does not depend on captures; it is faster and clearer.",
        "ចូលចិត្ត `return 301 ...` ពេលគោលដៅមិនពឹងលើ capture; វាលឿននិងច្បាស់ជាង។",
      ],
      ["Anchor regexes with `^` and `$` so they do not match more than intended.", "ភ្ជាប់ regex ដោយ `^` និង `$` ដើម្បីកុំឲ្យវាត្រូវជាងអ្វីដែលចង់បាន។"],
      [
        "Use `permanent` only when you are sure; browsers cache 301 for a long time. Start with `redirect`.",
        "ប្រើ `permanent` តែពេលប្រាកដ; browser cache 301 យូរ។ ចាប់ផ្ដើមជាមួយ `redirect`។",
      ],
      ["Avoid `if` for URL logic; use `map` or separate locations.", "ចៀសវាង `if` សម្រាប់តក្កវិជ្ជា URL; ប្រើ `map` ឬ location ដាច់ដោយឡែក។"],
    ],
    errors: [
      [
        ["rewrite or internal redirection cycle while processing", "rewrite or internal redirection cycle while processing"],
        ["A `last` rule rewrites to a URI that matches the same rule again.", "ច្បាប់ `last` សរសេរទៅ URI ដែលត្រូវច្បាប់ដដែលម្ដងទៀត។"],
        [
          "Make the regex stricter or use `break`; nginx stops after 10 internal redirects.",
          "ធ្វើឲ្យ regex តឹងជាង ឬប្រើ `break`; nginx ឈប់បន្ទាប់ពី internal redirect 10 ដង។",
        ],
      ],
      [
        ["Captured group is empty (`$1`)", "ក្រុម capture ទទេ (`$1`)"],
        [
          "The regex has no parentheses, or a `location` regex was executed in between and replaced the captures.",
          "regex គ្មានវង់ក្រចក ឬ regex `location` ត្រូវបានដំណើរការនៅចន្លោះ ហើយជំនួស capture។",
        ],
        ["Add `( )` and copy `$1` into a variable with `set` if needed.", "បន្ថែម `( )` ហើយចម្លង `$1` ទៅអថេរដោយ `set` បើចាំបាច់។"],
      ],
      [
        ["pcre_compile() failed", "pcre_compile() failed"],
        ["The regex is invalid in PCRE (for example an unescaped `{`).", "regex មិនត្រឹមត្រូវក្នុង PCRE (ឧទាហរណ៍ `{` មិនបាន escape)។"],
        [
          "Quote the pattern and escape special characters; the tool quotes patterns containing braces or spaces.",
          "ដាក់លំនាំក្នុងសញ្ញាសម្រង់ ហើយ escape តួអក្សរពិសេស; ឧបករណ៍ដាក់សញ្ញាសម្រង់លំនាំដែលមាន brace ឬចន្លោះ។",
        ],
      ],
    ],
    security: [
      [
        "Never build a redirect target from user input without validating it (open redirect). A rewrite like `rewrite ^/go/(.*)$ $1 redirect;` can send users to any site.",
        "កុំបង្កើតគោលដៅ redirect ពី input របស់អ្នកប្រើដោយមិនផ្ទៀងផ្ទាត់ (open redirect)។ rewrite ដូច `rewrite ^/go/(.*)$ $1 redirect;` អាចបញ្ជូនអ្នកប្រើទៅគេហទំព័រណាក៏បាន។",
      ],
      [
        "Regexes with nested quantifiers on user input can be slow (ReDoS); keep patterns simple.",
        "regex ដែលមាន quantifier ជាន់គ្នាលើ input អ្នកប្រើអាចយឺត (ReDoS); រក្សាលំនាំឲ្យសាមញ្ញ។",
      ],
    ],
    checkConfig: true,
    verify: [
      [["Follow the redirect chain", "តាមខ្សែ redirect"], "curl -sIL http://example.com/old-blog/hello | grep -iE '^(HTTP|location)'"],
    ],
    related: [
      "nginx-url-redirect-generator",
      "nginx-domain-redirect-generator",
      "nginx-http-to-https-redirect-generator",
      "nginx-location-block-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 9
  buildDoc({
    slug: "nginx-url-redirect-generator",
    overview: [
      "Generates redirects from a table (`from to [code]`): one `location =` per redirect, or a single `map` for hundreds of redirects. Supports `301`, `302`, `303`, `307`, `308`, wildcards (`/blog/*` to `/articles/$1`) and keeps or drops the query string.",
      "បង្កើត redirect ពីតារាង (`from to [code]`)៖ `location =` មួយក្នុងមួយ redirect ឬ `map` តែមួយសម្រាប់ redirect រាប់រយ។ គាំទ្រ `301`, `302`, `303`, `307`, `308` wildcard (`/blog/*` ទៅ `/articles/$1`) និងរក្សា ឬទម្លាក់ query string។",
    ],
    purpose: [
      "Redirect lists grow with every site redesign. The `map` style looks them up in a hash table, so ten thousand redirects cost the same as ten; the `location` style is readable for a handful.",
      "បញ្ជី redirect កើនឡើងរាល់ពេលរចនាគេហទំព័រឡើងវិញ។ រចនាប័ទ្ម `map` រកមើលក្នុងតារាង hash ដូច្នេះ redirect ដប់ពាន់ថ្លៃស្មើនឹងដប់; រចនាប័ទ្ម `location` អានបានសម្រាប់ចំនួនតិច។",
    ],
    whenToUse: [
      "Site migrations, changed slugs, retired pages, campaign short links. Use 301/308 for permanent moves (search engines transfer ranking), 302/307 for temporary ones.",
      "ការផ្លាស់ប្ដូរគេហទំព័រ slug ប្ដូរ ទំព័រដែលបិទ តំណខ្លីយុទ្ធនាការ។ ប្រើ 301/308 សម្រាប់ការផ្លាស់ទីអចិន្ត្រៃយ៍ (search engine ផ្ទេរចំណាត់ថ្នាក់) 302/307 សម្រាប់បណ្ដោះអាសន្ន។",
    ],
    steps: [
      [
        "Write the table: `/old-page /new-page 301`; end the source with `*` to capture the rest as `$1`.",
        "សរសេរតារាង៖ `/old-page /new-page 301`; បញ្ចប់ប្រភពដោយ `*` ដើម្បី capture ដែលនៅសល់ជា `$1`។",
      ],
      ["Pick `location` (readable) or `map` (fast for large tables).", "ជ្រើស `location` (អានបាន) ឬ `map` (លឿនសម្រាប់តារាងធំ)។"],
      ["Decide on keeping the query string.", "សម្រេចថាតើរក្សា query string ឬអត់។"],
      ["Copy, test and reload; verify with `curl -sI` for each row.", "ចម្លង សាកល្បង និង reload; ផ្ទៀងផ្ទាត់ដោយ `curl -sI` សម្រាប់ជួរនីមួយៗ។"],
    ],
    options: [
      [
        "redirects",
        [
          "One redirect per line: `from to [code]`. `to` may be a path or a full URL; default code 301.",
          "redirect មួយក្នុងមួយបន្ទាត់៖ `from to [code]`។ `to` អាចជាផ្លូវ ឬ URL ពេញ; កូដលំនាំដើម 301។",
        ],
        "/old-page /new-page 301",
      ],
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com"],
      [
        "style",
        [
          "`location`: one `location = /from { return 301 /to; }` per row. `map`: one `map $uri $redirect_target` table and one `if` (single code for all rows).",
          "`location`៖ `location = /from { return 301 /to; }` មួយក្នុងមួយជួរ។ `map`៖ តារាង `map $uri $redirect_target` មួយ និង `if` មួយ (កូដតែមួយសម្រាប់ជួរទាំងអស់)។",
        ],
        "location",
        ["location", "map"],
      ],
      [
        "keepQuery",
        [
          "For the map style, appends `$is_args$args` so `?utm=...` survives the redirect.",
          "សម្រាប់រចនាប័ទ្ម map បន្ថែម `$is_args$args` ដើម្បីឲ្យ `?utm=...` នៅរួចពី redirect។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["return", "map", "location", "if"],
    basic: [
      ex(
        ["Three redirects with different codes", "redirect បីជាមួយកូដផ្សេងគ្នា"],
        `server {
    listen 80;
    server_name example.com;

    location = /old-page { return 301 /new-page; }
    location ~ ^/blog/(.*)$ { return 301 /articles/$1; }
    location = /promo { return 302 https://shop.example.com/sale; }
    location / { return 404; }
}`,
        { output: "curl -sI http://example.com/blog/hello -> 301 Location: /articles/hello" },
      ),
    ],
    advanced: [
      ex(
        ["A map table for many redirects, query string kept", "តារាង map សម្រាប់ redirect ច្រើន រក្សា query string"],
        `map $uri $redirect_target {
    default "";
    /old-page "/new-page";
    /contact-us.html "/contact";
    ~^/blog/(.*)$ "/articles/$1";
}
server {
    listen 80;
    server_name example.com;
    if ($redirect_target != "") {
        return 301 $redirect_target$is_args$args;
    }
    location / { return 404; }
}`,
        {
          description: [
            "Only one status code is used with the map style; use the `location` style for mixed codes. The `if` contains only `return`, the safe use of `if`.",
            "កូដ status តែមួយត្រូវបានប្រើជាមួយរចនាប័ទ្ម map; ប្រើរចនាប័ទ្ម `location` សម្រាប់កូដចម្រុះ។ `if` មានតែ `return` ដែលជាការប្រើ `if` សុវត្ថិភាព។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Website relaunch with thousands of old URLs mapped to new ones (CSV to `map`).",
        "បើកគេហទំព័រឡើងវិញជាមួយ URL ចាស់រាប់ពាន់ផ្គូផ្គងទៅថ្មី (CSV ទៅ `map`)។",
      ],
      ["Short links for print campaigns with a temporary 302.", "តំណខ្លីសម្រាប់យុទ្ធនាការបោះពុម្ពជាមួយ 302 បណ្ដោះអាសន្ន។"],
      ["Retiring a product page to its category with 301.", "បិទទំព័រផលិតផលទៅប្រភេទរបស់វាដោយ 301។"],
    ],
    practices: [
      [
        "Redirect to the final URL in one hop; chains cost time and dilute SEO.",
        "redirect ទៅ URL ចុងក្រោយក្នុងជំហានតែមួយ; ខ្សែចងក្រងចំណាយពេល និងបន្ថយ SEO។",
      ],
      ["Use 308/307 instead of 301/302 when POST requests must keep their method.", "ប្រើ 308/307 ជំនួស 301/302 ពេលសំណើ POST ត្រូវរក្សា method។"],
      [
        "Keep the redirect table in version control and generate it from a spreadsheet.",
        "រក្សាតារាង redirect ក្នុង version control ហើយបង្កើតវាពី spreadsheet។",
      ],
    ],
    errors: [
      [
        ["Redirect loop (ERR_TOO_MANY_REDIRECTS)", "redirect loop (ERR_TOO_MANY_REDIRECTS)"],
        ["The target matches another redirect that points back.", "គោលដៅត្រូវ redirect ផ្សេងដែលចង្អុលត្រឡប់មកវិញ។"],
        ["Run `curl -sIL` and fix the cycle in the table.", "រត់ `curl -sIL` ហើយជួសជុលវដ្តក្នុងតារាង។"],
      ],
      [
        ["Query string is lost", "query string បាត់"],
        [
          "`return 301 /new` drops arguments; `$request_uri` or `$is_args$args` keeps them.",
          "`return 301 /new` ទម្លាក់អាគុយម៉ង់; `$request_uri` ឬ `$is_args$args` រក្សាវា។",
        ],
        ["Enable `keepQuery` or append `$is_args$args`.", "បើក `keepQuery` ឬបន្ថែម `$is_args$args`។"],
      ],
      [
        ["Old URL still shows the old page", "URL ចាស់នៅតែបង្ហាញទំព័រចាស់"],
        ["The browser cached an earlier 301.", "browser បាន cache 301 មុន។"],
        ["Test in a private window or with `curl`; clear the cache.", "សាកល្បងក្នុងវិនដូឯកជន ឬដោយ `curl`; សម្អាត cache។"],
      ],
    ],
    security: [
      [
        "Targets come from your table only; never redirect to a URL built from a request parameter (open redirect).",
        "គោលដៅមកពីតារាងរបស់អ្នកតែប៉ុណ្ណោះ; កុំ redirect ទៅ URL ដែលបង្កើតពីប៉ារ៉ាម៉ែត្រសំណើ (open redirect)។",
      ],
      [
        "Escape regex characters in sources; the generator does this for wildcard rows.",
        "escape តួអក្សរ regex ក្នុងប្រភព; ឧបករណ៍ធ្វើដូច្នេះសម្រាប់ជួរ wildcard។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check status and target", "ពិនិត្យ status និងគោលដៅ"],
        "curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}\\n' http://example.com/old-page",
      ],
    ],
    related: ["nginx-url-rewrite-generator", "nginx-domain-redirect-generator", "nginx-http-to-https-redirect-generator"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 10
  buildDoc({
    slug: "nginx-http-to-https-redirect-generator",
    overview: [
      "Generates the port-80 server that sends all visitors to HTTPS, with choices for the status code (301, 308, 302), www handling (keep, bare, www), a catch-all for unknown hosts, a custom HTTPS port, and an exception that keeps Let's Encrypt HTTP-01 challenges working. Optionally adds a skeleton HTTPS server.",
      "បង្កើត server port 80 ដែលបញ្ជូនអ្នកទស្សនាទាំងអស់ទៅ HTTPS ជាមួយជម្រើសកូដ status (301, 308, 302) ការគ្រប់គ្រង www (រក្សា ទទេ www) catch-all សម្រាប់ host មិនស្គាល់ port HTTPS ផ្ទាល់ខ្លួន និងការលើកលែងដែលរក្សា challenge Let's Encrypt HTTP-01 ឲ្យដំណើរការ។ បន្ថែម server HTTPS គ្រោងជាជម្រើស។",
    ],
    purpose: [
      "Redirecting HTTP to HTTPS is the first hardening step, and the most common source of loops and broken certificate renewals. The tool keeps `/.well-known/acme-challenge/` on HTTP so certbot works.",
      "ការ redirect HTTP ទៅ HTTPS គឺជាជំហានពង្រឹងដំបូង និងប្រភពទូទៅបំផុតនៃ loop និងការបន្តប័ណ្ណ certificate ដែលខូច។ ឧបករណ៍រក្សា `/.well-known/acme-challenge/` លើ HTTP ដើម្បីឲ្យ certbot ដំណើរការ។",
    ],
    whenToUse: [
      "On every public site that has a certificate. Add `hsts` after you are sure all subdomains work over HTTPS.",
      "លើគេហទំព័រសាធារណៈទាំងអស់ដែលមាន certificate។ បន្ថែម `hsts` បន្ទាប់ពីអ្នកប្រាកដថា subdomain ទាំងអស់ដំណើរការលើ HTTPS។",
    ],
    steps: [
      [
        "Enter the domain names and choose how `www` is handled (keep the host, redirect to bare, or to www).",
        "បញ្ចូលឈ្មោះដែន ហើយជ្រើសរបៀបគ្រប់គ្រង `www` (រក្សា host redirect ទៅទទេ ឬទៅ www)។",
      ],
      [
        "Choose 301 (default), 308 (keeps the method for POST), or 302 while testing.",
        "ជ្រើស 301 (លំនាំដើម) 308 (រក្សា method សម្រាប់ POST) ឬ 302 ពេលសាកល្បង។",
      ],
      [
        "Keep the ACME exception on if you use Let's Encrypt with the webroot method.",
        "រក្សាការលើកលែង ACME បើកបើអ្នកប្រើ Let's Encrypt ជាមួយវិធី webroot។",
      ],
      [
        "Optionally include the HTTPS skeleton server with your certificate paths.",
        "ជាជម្រើស រួមបញ្ចូល server គ្រោង HTTPS ជាមួយផ្លូវ certificate របស់អ្នក។",
      ],
    ],
    options: [
      [
        "domain",
        ["Server names for port 80 (and the HTTPS skeleton).", "ឈ្មោះម៉ាស៊ីនមេសម្រាប់ port 80 (និងគ្រោង HTTPS)។"],
        "example.com www.example.com",
      ],
      [
        "wwwMode",
        [
          "`keep` redirects to the same host (`$host`); `bare` always to `example.com`; `www` always to `www.example.com`.",
          "`keep` redirect ទៅ host ដដែល (`$host`); `bare` ទៅ `example.com` ជានិច្ច; `www` ទៅ `www.example.com` ជានិច្ច។",
        ],
        "keep",
        ["keep", "bare", "www"],
      ],
      [
        "acme",
        [
          "Adds `location /.well-known/acme-challenge/ { root /var/www/certbot; }` before the redirect.",
          "បន្ថែម `location /.well-known/acme-challenge/ { root /var/www/certbot; }` មុន redirect។",
        ],
        "true",
      ],
      ["code", ["Status of the redirect.", "status នៃ redirect។"], "301", ["301", "308", "302"]],
      ["httpsPort", ["Port in the target URL; omitted for 443.", "port ក្នុង URL គោលដៅ; ដកចេញសម្រាប់ 443។"], "443"],
      [
        "catchAll",
        [
          "Makes the port-80 server the `default_server` with `server_name _`, so every unknown host is redirected too.",
          "ធ្វើឲ្យ server port 80 ជា `default_server` ជាមួយ `server_name _` ដូច្នេះ host មិនស្គាល់ទាំងអស់ត្រូវ redirect ដែរ។",
        ],
        "false",
      ],
      [
        "includeHttps",
        [
          "Adds an HTTPS server skeleton with certificate paths and a placeholder location.",
          "បន្ថែម server គ្រោង HTTPS ជាមួយផ្លូវ certificate និង location ជំនួស។",
        ],
        "true",
      ],
      ["certPath", ["Certificate for the skeleton.", "certificate សម្រាប់គ្រោង។"], "/etc/letsencrypt/live/example.com/fullchain.pem"],
      ["keyPath", ["Private key for the skeleton.", "private key សម្រាប់គ្រោង។"], "/etc/letsencrypt/live/example.com/privkey.pem"],
      ["hsts", ["HSTS header on the HTTPS skeleton.", "header HSTS លើគ្រោង HTTPS។"], "true"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["listen", "server_name", "return", "root", "ssl_certificate", "add_header"],
    basic: [
      ex(
        ["Redirect everything except ACME challenges", "redirect គ្រប់យ៉ាងលើកលែង challenge ACME"],
        `server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    location / {
        return 301 https://$host$request_uri;
    }
}`,
        { output: "curl -sI http://example.com/a?b=1 -> 301 Location: https://example.com/a?b=1" },
      ),
    ],
    advanced: [
      ex(
        ["Canonical bare domain and a catch-all", "ដែនទទេស្តង់ដារ និង catch-all"],
        `server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 308 https://example.com$request_uri; }
}`,
        {
          description: [
            "Every host (including `www` and typos) lands on one canonical HTTPS URL in a single hop. The HTTPS `www` server still needs its own redirect.",
            "គ្រប់ host (រួមទាំង `www` និងកំហុសវាយ) ទៅដល់ URL HTTPS ស្តង់ដារតែមួយក្នុងជំហានតែមួយ។ server HTTPS `www` នៅតែត្រូវការ redirect ផ្ទាល់ខ្លួន។",
          ],
        },
      ),
    ],
    useCases: [
      ["First step after installing a Let's Encrypt certificate.", "ជំហានដំបូងបន្ទាប់ពីដំឡើង certificate Let's Encrypt។"],
      ["Consolidating `www`/bare/old domains on one canonical HTTPS host.", "បញ្ចូល `www`/ទទេ/ដែនចាស់លើ host HTTPS ស្តង់ដារតែមួយ។"],
    ],
    practices: [
      [
        "Use `$host`, not a hard-coded name, in `keep` mode so one block serves many domains.",
        "ប្រើ `$host` មិនមែនឈ្មោះដែលកំណត់ថេរ ក្នុងរបៀប `keep` ដើម្បីឲ្យប្លុកមួយបម្រើដែនច្រើន។",
      ],
      ["Start with 302 while testing, then switch to 301 or 308.", "ចាប់ផ្ដើមជាមួយ 302 ពេលសាកល្បង បន្ទាប់មកប្ដូរទៅ 301 ឬ 308។"],
      [
        "Add HSTS only after the redirect works for every subdomain; a wrong HSTS cannot be undone quickly.",
        "បន្ថែម HSTS តែបន្ទាប់ពី redirect ដំណើរការសម្រាប់ subdomain ទាំងអស់; HSTS ខុសមិនអាចមិនធ្វើវិញបានលឿនទេ។",
      ],
    ],
    errors: [
      [
        ["ERR_TOO_MANY_REDIRECTS", "ERR_TOO_MANY_REDIRECTS"],
        [
          "A CDN or load balancer terminates TLS and talks plain HTTP to nginx, so nginx redirects again and again.",
          "CDN ឬ load balancer បញ្ចប់ TLS ហើយនិយាយ HTTP ធម្មតាទៅ nginx ដូច្នេះ nginx redirect ម្ដងហើយម្ដងទៀត។",
        ],
        [
          "Redirect based on `$http_x_forwarded_proto` (via `map`) or let the CDN do the redirect.",
          "redirect ផ្អែកលើ `$http_x_forwarded_proto` (តាម `map`) ឬឲ្យ CDN ធ្វើ redirect។",
        ],
      ],
      [
        ["Certbot renewal fails with 404/301", "ការបន្តប័ណ្ណ certbot បរាជ័យដោយ 404/301"],
        [
          "The challenge URL is redirected to HTTPS or served from the wrong root.",
          "URL challenge ត្រូវបាន redirect ទៅ HTTPS ឬបម្រើពី root ខុស។",
        ],
        [
          "Keep `acme` on, make `root` match certbot's `--webroot-path`, test with `curl http://example.com/.well-known/acme-challenge/test`.",
          "រក្សា `acme` បើក ធ្វើឲ្យ `root` ត្រូវនឹង `--webroot-path` របស់ certbot សាកល្បងដោយ `curl http://example.com/.well-known/acme-challenge/test`។",
        ],
      ],
      [
        ["POST requests lose their body after redirect", "សំណើ POST បាត់ body បន្ទាប់ពី redirect"],
        ["301/302 may change POST into GET in clients.", "301/302 អាចប្ដូរ POST ទៅ GET នៅ client។"],
        ["Use 308 for API traffic.", "ប្រើ 308 សម្រាប់ចរាចរណ៍ API។"],
      ],
    ],
    security: [
      [
        "Redirecting on `$host` trusts the Host header; combine it with a catch-all `default_server` so unknown hosts cannot be used for cache poisoning.",
        "ការ redirect លើ `$host` ទុកចិត្ត Host header; ប្រើជាមួយ `default_server` catch-all ដើម្បីឲ្យ host មិនស្គាល់មិនអាចប្រើសម្រាប់ cache poisoning។",
      ],
      [
        "HSTS (`max-age=63072000; includeSubDomains`) stops downgrade attacks after the first visit.",
        "HSTS (`max-age=63072000; includeSubDomains`) បញ្ឈប់ការវាយប្រហារ downgrade បន្ទាប់ពីការទស្សនាដំបូង។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check the redirect and the ACME exception", "ពិនិត្យ redirect និងការលើកលែង ACME"],
        "curl -sI http://example.com/ | head -n 3; curl -sI http://example.com/.well-known/acme-challenge/x | head -n 1",
      ],
      [["Dry run of renewal", "ការបន្តប័ណ្ណសាកល្បង"], "sudo certbot renew --dry-run"],
    ],
    related: ["nginx-hsts-generator", "nginx-ssl-tls-config-generator", "nginx-domain-redirect-generator", "nginx-server-block-generator"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 11
  buildDoc({
    slug: "nginx-domain-redirect-generator",
    overview: [
      "Generates a server that redirects one or more old domains to a new domain, keeping the path and query string, with a chosen status code and scheme, and optionally also on HTTPS for the old names (needs a certificate for them).",
      "បង្កើត server ដែល redirect ដែនចាស់មួយឬច្រើនទៅដែនថ្មី ដោយរក្សាផ្លូវនិង query string ជាមួយកូដ status និង scheme ដែលបានជ្រើស ហើយជាជម្រើសក៏លើ HTTPS សម្រាប់ឈ្មោះចាស់ (ត្រូវការ certificate សម្រាប់ពួកវា)។",
    ],
    purpose: [
      "Rebrands and domain consolidation need every old URL to reach the same page on the new domain. One `return 301 https://new$request_uri` does that in a single hop.",
      "ការប្តូរម៉ាក និងការបញ្ចូលដែនត្រូវការឲ្យ URL ចាស់ទាំងអស់ទៅដល់ទំព័រដូចគ្នាលើដែនថ្មី។ `return 301 https://new$request_uri` មួយធ្វើដូច្នេះក្នុងជំហានតែមួយ។",
    ],
    whenToUse: [
      "Rebranding, moving from `.net` to `.com`, merging brands, or typo domains. For path-level redirects use the URL Redirect Generator.",
      "ការប្តូរម៉ាក ផ្លាស់ពី `.net` ទៅ `.com` បញ្ចូលម៉ាក ឬដែនកំហុសវាយ។ សម្រាប់ redirect កម្រិតផ្លូវ ប្រើ URL Redirect Generator។",
    ],
    steps: [
      ["List the old domains (include `www.` variants).", "បញ្ជីដែនចាស់ (រួមទាំងទម្រង់ `www.`)។"],
      ["Enter the new domain and the scheme (https recommended).", "បញ្ចូលដែនថ្មី និង scheme (ណែនាំ https)។"],
      [
        "Keep path and query (`keepPath`) unless everything should land on the home page.",
        "រក្សាផ្លូវនិង query (`keepPath`) លើកលែងតែគ្រប់យ៉ាងគួរទៅទំព័រដើម។",
      ],
      [
        "If old HTTPS links exist, enable `alsoHttps` and provide a valid certificate for the old names.",
        "បើមានតំណ HTTPS ចាស់ បើក `alsoHttps` ហើយផ្ដល់ certificate ត្រឹមត្រូវសម្រាប់ឈ្មោះចាស់។",
      ],
    ],
    options: [
      ["fromDomains", ["Old server names, space separated.", "ឈ្មោះម៉ាស៊ីនមេចាស់ ដោយដកឃ្លា។"], "old-site.com www.old-site.com"],
      ["toDomain", ["The single new domain.", "ដែនថ្មីតែមួយ។"], "new-site.com"],
      ["scheme", ["`https` or `http` in the target URL.", "`https` ឬ `http` ក្នុង URL គោលដៅ។"], "https", ["https", "http"]],
      [
        "code",
        [
          "Status of the redirect: 301 permanent, 302 temporary, 308 permanent keeping the method.",
          "status នៃ redirect៖ 301 អចិន្ត្រៃយ៍ 302 បណ្ដោះអាសន្ន 308 អចិន្ត្រៃយ៍រក្សា method។",
        ],
        "301",
        ["301", "302", "308"],
      ],
      [
        "keepPath",
        [
          "Appends `$request_uri` (path and query) to the new domain; off sends all to the home page.",
          "បន្ថែម `$request_uri` (ផ្លូវនិង query) ទៅដែនថ្មី; បិទផ្ញើទាំងអស់ទៅទំព័រដើម។",
        ],
        "true",
      ],
      [
        "alsoHttps",
        ["Adds a `listen 443 ssl` server for the old names with the redirect.", "បន្ថែម server `listen 443 ssl` សម្រាប់ឈ្មោះចាស់ជាមួយ redirect។"],
        "false",
      ],
      [
        "certPath",
        ["Certificate that covers the old names.", "certificate ដែលគ្របដណ្ដប់ឈ្មោះចាស់។"],
        "/etc/letsencrypt/live/old-site.com/fullchain.pem",
      ],
      ["keyPath", ["Key of that certificate.", "key នៃ certificate នោះ។"], "/etc/letsencrypt/live/old-site.com/privkey.pem"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["server_name", "return", "listen", "ssl_certificate"],
    basic: [
      ex(
        ["Old domain to new domain, path kept", "ដែនចាស់ទៅដែនថ្មី រក្សាផ្លូវ"],
        `server {
    listen 80;
    listen [::]:80;
    server_name old-site.com www.old-site.com;
    return 301 https://new-site.com$request_uri;
}`,
        { output: "curl -sI http://old-site.com/a/b?c=1 -> 301 Location: https://new-site.com/a/b?c=1" },
      ),
    ],
    advanced: [
      ex(
        ["Old HTTPS links also redirect", "តំណ HTTPS ចាស់ក៏ redirect ដែរ"],
        `server {
    listen 80;
    server_name old-site.com www.old-site.com;
    return 301 https://new-site.com$request_uri;
}
server {
    listen 443 ssl;
    http2 on;
    server_name old-site.com www.old-site.com;
    ssl_certificate     /etc/letsencrypt/live/old-site.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/old-site.com/privkey.pem;
    return 301 https://new-site.com$request_uri;
}`,
        {
          description: [
            "Keep the old certificate renewed for as long as old HTTPS links exist; an expired certificate shows a browser warning instead of the redirect.",
            "បន្តប័ណ្ណ certificate ចាស់ដរាបណាតំណ HTTPS ចាស់នៅមាន; certificate ផុតកំណត់បង្ហាញការព្រមាន browser ជំនួស redirect។",
          ],
        },
      ),
    ],
    useCases: [
      ["Company rebrand: all old domains and the `www` variants to the new brand.", "ប្តូរម៉ាកក្រុមហ៊ុន៖ ដែនចាស់ទាំងអស់ និងទម្រង់ `www` ទៅម៉ាកថ្មី។"],
      ["Protecting a brand by redirecting typo or alternative TLDs.", "ការពារម៉ាកដោយ redirect ដែនកំហុសវាយ ឬ TLD ជំនួស។"],
    ],
    practices: [
      [
        "Use 301/308 and keep the redirects for at least a year (search engines need time to transfer).",
        "ប្រើ 301/308 ហើយរក្សា redirect យ៉ាងតិចមួយឆ្នាំ (search engine ត្រូវការពេលផ្ទេរ)។",
      ],
      ["Tell the search console about the change of address.", "ប្រាប់ search console អំពីការផ្លាស់ប្ដូរអាសយដ្ឋាន។"],
      ["Make sure the new site serves the same paths, otherwise users hit 404s.", "ប្រាកដថាគេហទំព័រថ្មីបម្រើផ្លូវដូចគ្នា បើមិនដូច្នេះទេអ្នកប្រើជួប 404។"],
    ],
    errors: [
      [
        ["Certificate warning on the old domain", "ការព្រមាន certificate លើដែនចាស់"],
        ["No valid certificate for the old name on port 443.", "គ្មាន certificate ត្រឹមត្រូវសម្រាប់ឈ្មោះចាស់លើ port 443។"],
        ["Enable `alsoHttps` and issue a certificate for the old domains.", "បើក `alsoHttps` ហើយចេញ certificate សម្រាប់ដែនចាស់។"],
      ],
      [
        ["Redirect loops between old and new", "redirect loop រវាងចាស់និងថ្មី"],
        ["The new domain is also listed in `fromDomains`.", "ដែនថ្មីក៏មាននៅក្នុង `fromDomains`។"],
        ["Remove it from the old list.", "ដកវាចេញពីបញ្ជីចាស់។"],
      ],
    ],
    security: [
      [
        "Do not let an abandoned old domain expire: attackers can register it and serve content under your old URLs.",
        "កុំឲ្យដែនចាស់ដែលបោះបង់ផុតកំណត់៖ អ្នកវាយប្រហារអាចចុះឈ្មោះវា ហើយបម្រើមាតិកាក្រោម URL ចាស់របស់អ្នក។",
      ],
    ],
    checkConfig: true,
    verify: [[["Check the redirect", "ពិនិត្យ redirect"], "curl -sI http://old-site.com/some/path?x=1 | grep -iE '^(HTTP|location)'"]],
    related: ["nginx-http-to-https-redirect-generator", "nginx-url-redirect-generator", "nginx-virtual-host-generator"],
  }),

  // ------------------------------------------------------------------------------------------------------------ 12
  buildDoc({
    slug: "nginx-path-routing-generator",
    overview: [
      "Generates path-based routing: each line (`prefix|exact|priority|regex|iregex path backend [strip]`) becomes a `location` that proxies to its own backend, plus a fallback for everything else. Exact matches are written first and the correct modifier (`=`, `^~`, `~`, `~*`) is used.",
      "បង្កើត routing តាមផ្លូវ៖ បន្ទាត់នីមួយៗ (`prefix|exact|priority|regex|iregex path backend [strip]`) ក្លាយជា `location` ដែល proxy ទៅ backend ផ្ទាល់ខ្លួន បូក fallback សម្រាប់ផ្សេងទៀត។ exact ត្រូវបានសរសេរមុន ហើយ modifier ត្រឹមត្រូវ (`=`, `^~`, `~`, `~*`) ត្រូវបានប្រើ។",
    ],
    purpose: [
      "Serve a frontend, an API, an admin app and a legacy system under one domain without CORS and without exposing ports. The tool applies the nginx matching order so a regex cannot accidentally steal a prefix.",
      "បម្រើ frontend API កម្មវិធី admin និងប្រព័ន្ធចាស់ក្រោមដែនតែមួយ ដោយគ្មាន CORS និងមិនបង្ហាញ port។ ឧបករណ៍អនុវត្តលំដាប់ផ្គូផ្គងរបស់ nginx ដូច្នេះ regex មិនអាចលួច prefix ដោយចៃដន្យ។",
    ],
    whenToUse: [
      "Micro-frontends, monorepos, blue/green by path, or gradual migration (`/new/` to the new app, everything else to the old). For gateway features (rate limit, auth) use the API Gateway Generator.",
      "micro-frontend monorepo blue/green តាមផ្លូវ ឬការផ្លាស់ប្ដូរបន្តិចម្ដងៗ (`/new/` ទៅកម្មវិធីថ្មី ផ្សេងទៀតទៅចាស់)។ សម្រាប់មុខងារ gateway (rate limit, auth) ប្រើ API Gateway Generator។",
    ],
    steps: [
      ["Write the routes: `prefix /api/ http://127.0.0.1:4000 strip`.", "សរសេរ route៖ `prefix /api/ http://127.0.0.1:4000 strip`។"],
      ["Set the fallback backend for `/` (empty returns 404).", "កំណត់ backend fallback សម្រាប់ `/` (ទទេត្រឡប់ 404)។"],
      ["Choose WebSocket headers for all routes and forwarding headers.", "ជ្រើស header WebSocket សម្រាប់ route ទាំងអស់ និង forwarding header។"],
      ["Copy, test each path with `curl`, reload.", "ចម្លង សាកល្បងផ្លូវនីមួយៗដោយ `curl` reload។"],
    ],
    options: [
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com"],
      [
        "routes",
        [
          "`match path backend [strip]` per line. `match`: `prefix` (no modifier), `exact` (`=`), `priority` (`^~`), `regex` (`~`), `iregex` (`~*`). `strip` removes the prefix (only for prefix and priority).",
          "`match path backend [strip]` មួយក្នុងមួយបន្ទាត់។ `match`៖ `prefix` (គ្មាន modifier), `exact` (`=`), `priority` (`^~`), `regex` (`~`), `iregex` (`~*`)។ `strip` ដក prefix (សម្រាប់តែ prefix និង priority)។",
        ],
        "prefix /api/ http://127.0.0.1:4000 strip ...",
      ],
      ["fallback", ["Backend for `location /`; empty answers 404.", "backend សម្រាប់ `location /`; ទទេឆ្លើយ 404។"], "http://127.0.0.1:3000"],
      ["websocketAll", ["Adds the WebSocket upgrade headers to every route.", "បន្ថែម header WebSocket upgrade ដល់គ្រប់ route។"], "false"],
      ["forwardHeaders", ["Forwards client IP and protocol headers.", "បញ្ជូន header IP អតិថិជន និង protocol។"], "true"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["location", "proxy_pass", "proxy_set_header", "map"],
    basic: [
      ex(
        ["Frontend, API and admin under one domain", "frontend API និង admin ក្រោមដែនតែមួយ"],
        `server {
    listen 80;
    server_name example.com;

    location = /health {
        proxy_pass http://127.0.0.1:4000;
    }
    location /api/ {
        proxy_pass http://127.0.0.1:4000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
    location /admin/ {
        proxy_pass http://127.0.0.1:6000;
        proxy_set_header Host $host;
    }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "`/api/users` reaches port 4000 as `/users` (strip); `/admin/x` keeps its prefix.",
            "`/api/users` ដល់ port 4000 ជា `/users` (strip); `/admin/x` រក្សា prefix របស់វា។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Regex route for versioned APIs, priority prefix for assets", "regex route សម្រាប់ API មាន version priority prefix សម្រាប់ asset"],
        `server {
    listen 80;
    server_name example.com;
    location ^~ /static/ {
        proxy_pass http://127.0.0.1:3000;
    }
    location ~ ^/v[0-9]+/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
    }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "`^~` makes `/static/...` skip the regex locations entirely. Regex locations are checked in file order after prefixes.",
            "`^~` ធ្វើឲ្យ `/static/...` រំលង regex location ទាំងស្រុង។ regex location ត្រូវបានពិនិត្យតាមលំដាប់ឯកសារបន្ទាប់ពី prefix។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Strangler pattern: send `/billing/` to the new service while the monolith handles the rest.",
        "strangler pattern៖ ផ្ញើ `/billing/` ទៅសេវាថ្មី ខណៈ monolith គ្រប់គ្រងដែលនៅសល់។",
      ],
      [
        "One domain for marketing site (`/`), app (`/app/`) and docs (`/docs/`).",
        "ដែនតែមួយសម្រាប់គេហទំព័រទីផ្សារ (`/`) កម្មវិធី (`/app/`) និងឯកសារ (`/docs/`)។",
      ],
    ],
    practices: [
      [
        "Mind the trailing slash: `strip` writes `proxy_pass http://backend/;`, which replaces the matched prefix.",
        "ប្រុងប្រយ័ត្នស្លាស៊ចុង៖ `strip` សរសេរ `proxy_pass http://backend/;` ដែលជំនួស prefix ដែលត្រូវ។",
      ],
      [
        "Apps behind a prefix must generate links with that prefix (base path); stripping alone does not fix absolute URLs in HTML.",
        "កម្មវិធីក្រោម prefix ត្រូវបង្កើតតំណជាមួយ prefix នោះ (base path); ការ strip តែមួយមិនជួសជុល URL ពេញក្នុង HTML ទេ។",
      ],
      ["Keep an exact `location = /health` for monitoring.", "រក្សា `location = /health` exact សម្រាប់ការត្រួតពិនិត្យ។"],
    ],
    errors: [
      [
        ["Assets of the sub-app return 404", "asset របស់ sub-app ត្រឡប់ 404"],
        [
          "The app emits absolute paths like `/static/app.js` that fall into another route.",
          "កម្មវិធីបញ្ចេញផ្លូវពេញដូច `/static/app.js` ដែលធ្លាក់ក្នុង route ផ្សេង។",
        ],
        ["Configure the app's base path or add a route for its asset path.", "កំណត់ base path របស់កម្មវិធី ឬបន្ថែម route សម្រាប់ផ្លូវ asset របស់វា។"],
      ],
      [
        ["Wrong backend answers", "backend ខុសឆ្លើយ"],
        ["A regex location earlier in the file matched before your prefix.", "regex location មុនក្នុងឯកសារត្រូវមុន prefix របស់អ្នក។"],
        ["Use `priority` (`^~`) for prefixes that must win.", "ប្រើ `priority` (`^~`) សម្រាប់ prefix ដែលត្រូវឈ្នះ។"],
      ],
    ],
    security: [
      [
        "Do not route a public path to an internal admin backend without authentication or an IP allow-list.",
        "កុំ route ផ្លូវសាធារណៈទៅ backend admin ខាងក្នុងដោយគ្មានការផ្ទៀងផ្ទាត់ ឬ allow-list IP។",
      ],
      ["Backends should trust `X-Forwarded-*` only from nginx.", "backend គួរទុកចិត្ត `X-Forwarded-*` តែពី nginx។"],
    ],
    checkConfig: true,
    verify: [
      [
        ["Check each route reaches the right backend", "ពិនិត្យថា route នីមួយៗទៅ backend ត្រឹមត្រូវ"],
        "for p in / /api/ping /admin/ /v2/x /health; do printf '%s ' $p; curl -s -o /dev/null -w '%{http_code}\\n' http://example.com$p; done",
      ],
    ],
    related: [
      "nginx-api-gateway-generator",
      "nginx-location-block-generator",
      "nginx-reverse-proxy-generator",
      "nginx-url-rewrite-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 13
  buildDoc({
    slug: "nginx-upstream-failover-generator",
    overview: [
      "Generates a failover setup: primary servers, backup servers used only when all primaries fail, quick failure detection and retry rules, and a last resort when everything is down - a static fallback page, stale cached responses (`proxy_cache_use_stale`) or the plain error.",
      "បង្កើតការរៀបចំ failover៖ ម៉ាស៊ីនមេចម្បង ម៉ាស៊ីនមេ backup ដែលប្រើតែពេលចម្បងទាំងអស់បរាជ័យ ការរកឃើញបរាជ័យលឿន ច្បាប់ retry និងជម្រើសចុងក្រោយពេលអ្វីៗដាច់ - ទំព័រ fallback static ការឆ្លើយតបដែលបាន cache ចាស់ (`proxy_cache_use_stale`) ឬកំហុសធម្មតា។",
    ],
    purpose: [
      "High availability is mostly about what happens in the first seconds of a failure. Short connect timeouts, limited retries and a pre-built fallback keep users away from raw 502 pages.",
      "ភាពអាចរកបានខ្ពស់ភាគច្រើនអំពីអ្វីដែលកើតឡើងក្នុងវិនាទីដំបូងនៃបរាជ័យ។ connect timeout ខ្លី retry មានកំណត់ និង fallback ដែលបានរៀបចំជាមុន រក្សាអ្នកប្រើឲ្យឆ្ងាយពីទំព័រ 502 ឆៅ។",
    ],
    whenToUse: [
      "Sites with a standby server or second region, or when a degraded page is better than an error. For plain load balancing use the Load Balancer Generator.",
      "គេហទំព័រដែលមានម៉ាស៊ីនមេរង់ចាំ ឬតំបន់ទីពីរ ឬពេលទំព័រថយក្រោយប្រសើរជាងកំហុស។ សម្រាប់ load balancing ធម្មតា ប្រើ Load Balancer Generator។",
    ],
    steps: [
      ["List primaries and the standby servers.", "បញ្ជីម៉ាស៊ីនមេចម្បង និងម៉ាស៊ីនមេរង់ចាំ។"],
      [
        "Set `maxFails`, `failTimeout` and `connectTimeout` low enough to fail over in seconds.",
        "កំណត់ `maxFails`, `failTimeout` និង `connectTimeout` ឲ្យទាបគ្រប់គ្រាន់ដើម្បី failover ក្នុងប៉ុន្មានវិនាទី។",
      ],
      ["Pick the last resort: static `page`, stale `cache`, or `none`.", "ជ្រើសជម្រើសចុងក្រោយ៖ `page` static, `cache` ចាស់ ឬ `none`។"],
      ["Create the fallback folder or cache path, test by stopping the primaries.", "បង្កើតថត fallback ឬផ្លូវ cache សាកល្បងដោយបញ្ឈប់ម៉ាស៊ីនមេចម្បង។"],
    ],
    options: [
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "app.example.com"],
      ["primary", ["Primary servers, one per line.", "ម៉ាស៊ីនមេចម្បង មួយក្នុងមួយបន្ទាត់។"], "10.0.0.11:8080 / 10.0.0.12:8080"],
      [
        "backup",
        [
          "Backup servers, marked `backup`: used only when every primary is unavailable.",
          "ម៉ាស៊ីនមេ backup សម្គាល់ `backup`៖ ប្រើតែពេលម៉ាស៊ីនមេចម្បងទាំងអស់មិនអាចប្រើបាន។",
        ],
        "10.0.1.11:8080",
      ],
      ["maxFails", ["Failures before a server is marked unavailable.", "ចំនួនបរាជ័យមុនម៉ាស៊ីនមេត្រូវបានសម្គាល់ថាមិនអាចប្រើ។"], "2"],
      ["failTimeout", ["Failure window and time out of rotation.", "បង្អួចបរាជ័យ និងពេលក្រៅការបង្វិល។"], "20s"],
      [
        "connectTimeout",
        ["`proxy_connect_timeout`; short values make dead servers fail fast.", "`proxy_connect_timeout`; តម្លៃខ្លីធ្វើឲ្យម៉ាស៊ីនមេស្លាប់បរាជ័យលឿន។"],
        "2s",
      ],
      [
        "nextUpstream",
        ["Conditions that trigger a retry on the next server.", "លក្ខខណ្ឌដែលបង្ក retry លើម៉ាស៊ីនមេបន្ទាប់។"],
        "error timeout invalid_header http_500 http_502 http_503 http_504",
      ],
      ["nextTries", ["Maximum servers tried per request.", "ចំនួនម៉ាស៊ីនមេអតិបរមាដែលសាកល្បងក្នុងមួយសំណើ។"], "3"],
      [
        "lastResort",
        [
          "`page`: `error_page` to a static page; `cache`: `proxy_cache_use_stale` with a cache zone; `none`.",
          "`page`៖ `error_page` ទៅទំព័រ static; `cache`៖ `proxy_cache_use_stale` ជាមួយ cache zone; `none`។",
        ],
        "page",
        ["page", "cache", "none"],
      ],
      ["fallbackRoot", ["Folder of the static fallback page.", "ថតនៃទំព័រ fallback static។"], "/var/www/fallback"],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: [
      "upstream",
      ["server", "upstream"],
      "zone",
      "proxy_next_upstream",
      "proxy_next_upstream_tries",
      "proxy_next_upstream_timeout",
      "proxy_connect_timeout",
      "proxy_cache_use_stale",
      "proxy_cache_path",
      "error_page",
      "internal",
    ],
    basic: [
      ex(
        ["Primaries, a backup and a static last resort", "ចម្បង backup និងទំព័រ static ជាជម្រើសចុងក្រោយ"],
        `upstream app {
    zone app 64k;
    server 10.0.0.11:8080 max_fails=2 fail_timeout=20s;
    server 10.0.0.12:8080 max_fails=2 fail_timeout=20s;
    server 10.0.1.11:8080 max_fails=2 fail_timeout=20s backup;
    keepalive 16;
}
server {
    listen 80;
    server_name app.example.com;
    location / {
        proxy_pass http://app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_connect_timeout 2s;
        proxy_next_upstream error timeout invalid_header http_500 http_502 http_503 http_504;
        proxy_next_upstream_tries 3;
        proxy_next_upstream_timeout 10s;
        proxy_intercept_errors on;
        error_page 502 503 504 /fallback.html;
    }
    location = /fallback.html {
        root /var/www/fallback;
        internal;
    }
}`,
      ),
    ],
    advanced: [
      ex(
        ["Stale cache as the last resort", "cache ចាស់ជាជម្រើសចុងក្រោយ"],
        `proxy_cache_path /var/cache/nginx/failover levels=1:2 keys_zone=failover:10m max_size=500m inactive=24h;

upstream app {
    server 10.0.0.11:8080 max_fails=2 fail_timeout=20s;
    server 10.0.1.11:8080 backup;
}
server {
    listen 80;
    server_name app.example.com;
    location / {
        proxy_pass http://app;
        proxy_cache failover;
        proxy_cache_valid 200 1m;
        proxy_cache_use_stale error timeout invalid_header updating http_500 http_502 http_503 http_504;
        proxy_connect_timeout 2s;
    }
}`,
        {
          description: [
            "Users keep seeing the last good version of cacheable pages for up to the `inactive` time while the backends are down. Dynamic or personal pages must not be cached.",
            "អ្នកប្រើនៅតែឃើញកំណែល្អចុងក្រោយនៃទំព័រដែលអាច cache រហូតដល់ពេល `inactive` ខណៈ backend ដាច់។ ទំព័រថាមវន្ត ឬផ្ទាល់ខ្លួនមិនត្រូវ cache ទេ។",
          ],
        },
      ),
    ],
    useCases: [
      ["Active/standby pair in two data centers.", "គូ active/standby ក្នុងមជ្ឈមណ្ឌលទិន្នន័យពីរ។"],
      ["Read-mostly content sites that can serve stale pages during an outage.", "គេហទំព័រមាតិកាអានច្រើនដែលអាចបម្រើទំព័រចាស់ពេលដាច់។"],
      ["Planned maintenance of all primaries with a friendly page.", "ការថែទាំដែលបានគ្រោងនៃម៉ាស៊ីនមេចម្បងទាំងអស់ជាមួយទំព័រមិត្តភាព។"],
    ],
    practices: [
      [
        "Keep `proxy_connect_timeout` short (1-3s) but `proxy_read_timeout` realistic; failing over a slow request can double load.",
        "រក្សា `proxy_connect_timeout` ខ្លី (1-3s) ប៉ុន្តែ `proxy_read_timeout` សមហេតុផល; failover សំណើយឺតអាចបង្កើនបន្ទុកទ្វេដង។",
      ],
      [
        "Test failover regularly (game days): stop primaries and watch the logs.",
        "សាកល្បង failover ជាទៀងទាត់ (game day)៖ បញ្ឈប់ម៉ាស៊ីនមេចម្បង ហើយមើល log។",
      ],
      [
        "Backup servers must be sized and kept in sync; an idle backup that has never served traffic is a risk.",
        "ម៉ាស៊ីនមេ backup ត្រូវមានទំហំត្រឹមត្រូវ ហើយធ្វើសមកាលកម្ម; backup ទំនេរដែលមិនដែលបម្រើចរាចរណ៍ជាហានិភ័យ។",
      ],
      ["Never cache responses that set cookies or depend on the user.", "កុំ cache ការឆ្លើយតបដែលកំណត់ cookie ឬពឹងលើអ្នកប្រើ។"],
    ],
    errors: [
      [
        ["Fallback page not shown, raw 502 instead", "ទំព័រ fallback មិនបង្ហាញ បង្ហាញ 502 ឆៅជំនួស"],
        [
          "`proxy_intercept_errors on;` is missing, or the fallback file does not exist.",
          "`proxy_intercept_errors on;` បាត់ ឬឯកសារ fallback មិនមាន។",
        ],
        [
          "Keep both directives and create `/var/www/fallback/fallback.html`.",
          "រក្សាទាំងពីរ directive ហើយបង្កើត `/var/www/fallback/fallback.html`។",
        ],
      ],
      [
        ["Backup never receives traffic", "backup មិនដែលទទួលចរាចរណ៍"],
        ["Primaries still count as available (failures below `max_fails`).", "ម៉ាស៊ីនមេចម្បងនៅតែរាប់ថាមាន (បរាជ័យក្រោម `max_fails`)។"],
        ["Lower `maxFails` or stop the primaries completely for the test.", "បន្ថយ `maxFails` ឬបញ្ឈប់ម៉ាស៊ីនមេចម្បងទាំងស្រុងសម្រាប់ការសាកល្បង។"],
      ],
      [
        ["Duplicate POST after failover", "POST ស្ទួនបន្ទាប់ពី failover"],
        ["Non-idempotent retry enabled with `non_idempotent`.", "retry non-idempotent ត្រូវបានបើកដោយ `non_idempotent`។"],
        [
          "Remove `non_idempotent` from `nextUpstream` unless the API is idempotent.",
          "ដក `non_idempotent` ពី `nextUpstream` លើកលែងតែ API idempotent។",
        ],
      ],
    ],
    security: [
      [
        "The fallback location is `internal`, so clients cannot request it directly; keep it free of secrets and internal hostnames.",
        "location fallback ជា `internal` ដូច្នេះអតិថិជនមិនអាចស្នើវាដោយផ្ទាល់; រក្សាវាឲ្យគ្មានអាថ៌កំបាំង និងឈ្មោះ host ខាងក្នុង។",
      ],
      [
        "A stale cache may keep serving content that was removed for legal or security reasons; purge it explicitly.",
        "cache ចាស់អាចបន្តបម្រើមាតិកាដែលត្រូវបានដកចេញដោយហេតុផលច្បាប់ ឬសុវត្ថិភាព; សម្អាតវាឲ្យច្បាស់។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Stop the primaries (example for systemd) and watch the response", "បញ្ឈប់ម៉ាស៊ីនមេចម្បង (ឧទាហរណ៍ systemd) ហើយមើលការឆ្លើយតប"],
        "curl -s -o /dev/null -w '%{http_code} %{time_total}s\\n' http://app.example.com/",
      ],
      [
        ["Look for failover events", "រកព្រឹត្តិការណ៍ failover"],
        "sudo grep -E 'upstream timed out|no live upstreams|connect\\(\\) failed' /var/log/nginx/error.log | tail",
      ],
    ],
    related: [
      "nginx-load-balancer-generator",
      "nginx-upstream-block-generator",
      "nginx-maintenance-mode-generator",
      "nginx-reverse-proxy-generator",
    ],
  }),

  // ------------------------------------------------------------------------------------------------------------ 14
  buildDoc({
    slug: "nginx-maintenance-mode-generator",
    overview: [
      "Generates a maintenance mode: while a flag file exists (or always, if you choose), every visitor gets `503 Service Unavailable` with a friendly HTML and/or JSON page and a `Retry-After` header, while allowed IPs and a health path keep working and the page is never cached.",
      "បង្កើតរបៀបថែទាំ៖ ខណៈមានឯកសារទង់ (ឬជានិច្ចបើអ្នកជ្រើស) អ្នកទស្សនាគ្រប់គ្នាទទួល `503 Service Unavailable` ជាមួយទំព័រ HTML និង/ឬ JSON មិត្តភាព និង header `Retry-After` ខណៈ IP ដែលអនុញ្ញាត និងផ្លូវ health នៅតែដំណើរការ ហើយទំព័រមិនត្រូវបាន cache ទេ។",
    ],
    purpose: [
      "A correct maintenance page must return 503 (not 200 or 404) so search engines and monitoring understand it is temporary. The flag-file design lets you switch it on and off with `touch`/`rm`, with no reload.",
      "ទំព័រថែទាំត្រឹមត្រូវត្រូវតែត្រឡប់ 503 (មិនមែន 200 ឬ 404) ដើម្បីឲ្យ search engine និងការត្រួតពិនិត្យយល់ថាវាបណ្ដោះអាសន្ន។ ការរចនាឯកសារទង់អនុញ្ញាតឲ្យបើក/បិទដោយ `touch`/`rm` ដោយមិនត្រូវ reload។",
    ],
    whenToUse: [
      "Deployments with downtime, database migrations, incidents where you want to stop traffic but keep the team working. For automatic fallbacks when backends die use the Upstream Failover Generator.",
      "deploy ដែលមាន downtime ការផ្លាស់ប្ដូរមូលដ្ឋានទិន្នន័យ ឧប្បត្តិហេតុដែលអ្នកចង់បញ្ឈប់ចរាចរណ៍ ប៉ុន្តែរក្សាក្រុមធ្វើការ។ សម្រាប់ fallback ស្វ័យប្រវត្តិពេល backend ស្លាប់ ប្រើ Upstream Failover Generator។",
    ],
    steps: [
      [
        "Choose `flag` mode (toggle with a file) or `always` (permanent until you change the config).",
        "ជ្រើសរបៀប `flag` (បើក/បិទដោយឯកសារ) ឬ `always` (អចិន្ត្រៃយ៍រហូតដល់អ្នកប្ដូរ config)។",
      ],
      [
        "List the IPs that may still reach the site (your office, CI) and the health path for monitors.",
        "បញ្ជី IP ដែលនៅតែចូលគេហទំព័របាន (ការិយាល័យ CI) និងផ្លូវ health សម្រាប់ monitor។",
      ],
      [
        "Pick the page kind (html, json for APIs, or both by `Accept`) and `Retry-After` seconds.",
        "ជ្រើសប្រភេទទំព័រ (html, json សម្រាប់ API ឬទាំងពីរតាម `Accept`) និងវិនាទី `Retry-After`។",
      ],
      [
        "Create the page files in `pageRoot`, reload once, then toggle with `touch /var/www/maintenance.on` and `rm`.",
        "បង្កើតឯកសារទំព័រក្នុង `pageRoot` reload ម្ដង បន្ទាប់មកបើក/បិទដោយ `touch /var/www/maintenance.on` និង `rm`។",
      ],
    ],
    options: [
      ["domain", ["Server name.", "ឈ្មោះម៉ាស៊ីនមេ។"], "example.com"],
      [
        "mode",
        [
          "`flag`: maintenance is active while the flag file exists (checked per request with `if (-f ...)`). `always`: always on.",
          "`flag`៖ ការថែទាំសកម្មខណៈឯកសារទង់មាន (ពិនិត្យក្នុងមួយសំណើដោយ `if (-f ...)`)។ `always`៖ បើកជានិច្ច។",
        ],
        "flag",
        ["flag", "always"],
      ],
      ["flagFile", ["Path of the flag file.", "ផ្លូវនៃឯកសារទង់។"], "/var/www/maintenance.on"],
      [
        "allowIps",
        ["Addresses and networks that bypass maintenance, one per line.", "អាសយដ្ឋាន និងបណ្ដាញដែលរំលងការថែទាំ មួយក្នុងមួយបន្ទាត់។"],
        "203.0.113.10 / 10.0.0.0/8",
      ],
      [
        "kind",
        [
          "Response body: `html`, `json` or `both` (chosen by the `Accept` header).",
          "តួការឆ្លើយតប៖ `html`, `json` ឬ `both` (ជ្រើសតាម header `Accept`)។",
        ],
        "html",
        ["html", "json", "both"],
      ],
      ["retryAfter", ["Seconds for the `Retry-After` header.", "វិនាទីសម្រាប់ header `Retry-After`។"], "3600"],
      [
        "pageRoot",
        ["Directory with `maintenance.html` (and `maintenance.json`).", "ថតដែលមាន `maintenance.html` (និង `maintenance.json`)។"],
        "/var/www/maintenance",
      ],
      [
        "healthPath",
        [
          "Path that keeps answering `200 ok` during maintenance, for load balancers and monitors.",
          "ផ្លូវដែលនៅតែឆ្លើយ `200 ok` ក្នុងអំឡុងថែទាំ សម្រាប់ load balancer និង monitor។",
        ],
        "/healthz",
      ],
      [
        "backend",
        ["Backend used when maintenance is off or the client is allowed.", "backend ដែលប្រើពេលការថែទាំបិទ ឬអតិថិជនត្រូវបានអនុញ្ញាត។"],
        "http://127.0.0.1:3000",
      ],
      [
        "noCache",
        [
          "Adds `Cache-Control: no-store` so browsers and CDNs do not keep the maintenance page.",
          "បន្ថែម `Cache-Control: no-store` ដើម្បីឲ្យ browser និង CDN មិនរក្សាទំព័រថែទាំ។",
        ],
        "true",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    directives: ["if", "return", "error_page", "internal", "geo", "add_header", "root", "proxy_pass"],
    basic: [
      ex(
        ["Flag-file maintenance with an allowed office IP", "ថែទាំដោយឯកសារទង់ជាមួយ IP ការិយាល័យដែលអនុញ្ញាត"],
        `geo $maintenance_bypass {
    default 0;
    203.0.113.10 1;
    10.0.0.0/8 1;
}
map "$maintenance_bypass:$maintenance_flag" $maintenance {
    default 0;
    "0:1" 1;
}
server {
    listen 80;
    server_name example.com;
    set $maintenance_flag 0;
    if (-f /var/www/maintenance.on) { set $maintenance_flag 1; }

    location = /healthz { access_log off; return 200 "ok\\n"; }
    location = /maintenance.html { root /var/www/maintenance; internal; }
    error_page 503 @maintenance;
    location @maintenance {
        root /var/www/maintenance;
        add_header Retry-After 3600 always;
        add_header Cache-Control "no-store" always;
        rewrite ^ /maintenance.html break;
    }
    location / {
        if ($maintenance) { return 503; }
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}`,
        {
          description: [
            "`if` with `set` inside `server` is one of the few safe `if` uses; here `if ($maintenance) { return 503; }` contains only `return`. Create the page with `mkdir -p /var/www/maintenance && echo '<h1>Back soon</h1>' > /var/www/maintenance/maintenance.html`.",
            "`if` ជាមួយ `set` ក្នុង `server` ជាការប្រើ `if` សុវត្ថិភាពមួយក្នុងចំនួនតិច; ទីនេះ `if ($maintenance) { return 503; }` មានតែ `return`។ បង្កើតទំព័រដោយ `mkdir -p /var/www/maintenance && echo '<h1>Back soon</h1>' > /var/www/maintenance/maintenance.html`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Always-on maintenance with JSON for API clients", "ថែទាំបើកជានិច្ចជាមួយ JSON សម្រាប់ client API"],
        `map $http_accept $maintenance_type {
    default html;
    ~*application/json json;
}
server {
    listen 80;
    server_name api.example.com;
    error_page 503 @maintenance;
    location = /healthz { return 200 "ok\\n"; }
    location / { return 503; }
    location @maintenance {
        default_type application/json;
        add_header Retry-After 600 always;
        add_header Cache-Control "no-store" always;
        if ($maintenance_type = html) { return 503 "<h1>Maintenance</h1><p>Back soon.</p>"; }
        return 503 '{"error":"maintenance","retry_after":600}';
    }
}`,
        {
          description: [
            "`always` mode needs no flag file; remove the block (or switch mode) when the work is done. `default_type application/json` does not apply to the html branch, so set `Content-Type` in the page if needed.",
            "របៀប `always` មិនត្រូវការឯកសារទង់; ដកប្លុក (ឬប្ដូររបៀប) ពេលការងារចប់។ `default_type application/json` មិនអនុវត្តលើសាខា html ដូច្នេះកំណត់ `Content-Type` ក្នុងទំព័របើចាំបាច់។",
          ],
          verify: true,
        },
      ),
    ],
    useCases: [
      ["Database migration: `touch` the flag, migrate, `rm` the flag.", "ការផ្លាស់ប្ដូរមូលដ្ឋានទិន្នន័យ៖ `touch` ឯកសារទង់ ផ្លាស់ប្ដូរ `rm` ឯកសារទង់។"],
      [
        "Incident: stop traffic while engineers still reach the site through allowed IPs.",
        "ឧប្បត្តិហេតុ៖ បញ្ឈប់ចរាចរណ៍ ខណៈវិស្វករនៅតែចូលគេហទំព័រតាម IP ដែលអនុញ្ញាត។",
      ],
      ["API versions retired with a clear JSON message and `Retry-After`.", "កំណែ API ដែលបិទដោយសារ JSON ច្បាស់ និង `Retry-After`។"],
    ],
    practices: [
      [
        "Return 503, never 200: a 200 maintenance page can get indexed and replace your real pages in search results.",
        "ត្រឡប់ 503 មិនដែល 200៖ ទំព័រថែទាំ 200 អាចត្រូវបាន index ហើយជំនួសទំព័រពិតរបស់អ្នកក្នុងលទ្ធផលស្វែងរក។",
      ],
      [
        "Keep the health path alive so load balancers do not mark the node dead and cascade the outage.",
        "រក្សាផ្លូវ health ឲ្យនៅរស់ ដើម្បីឲ្យ load balancer មិនសម្គាល់ node ថាស្លាប់ ហើយបង្កការដាច់ជាខ្សែសង្វាក់។",
      ],
      [
        "Make the page self-contained (inline CSS, no external assets), because assets would also return 503.",
        "ធ្វើឲ្យទំព័រមានអ្វីៗគ្រប់គ្រាន់ក្នុងខ្លួន (CSS ក្នុងបន្ទាត់ គ្មាន asset ខាងក្រៅ) ព្រោះ asset ក៏នឹងត្រឡប់ 503 ដែរ។",
      ],
      ["Test the switch before you need it.", "សាកល្បងការបើក/បិទមុនពេលអ្នកត្រូវការ។"],
    ],
    errors: [
      [
        ["Maintenance page returns 200 or 404", "ទំព័រថែទាំត្រឡប់ 200 ឬ 404"],
        [
          "The page is served directly instead of through `error_page 503`, or the file is missing.",
          "ទំព័រត្រូវបានបម្រើដោយផ្ទាល់ ជំនួសតាម `error_page 503` ឬឯកសារបាត់។",
        ],
        [
          "Keep `error_page 503 @maintenance` and create `maintenance.html` in `pageRoot`.",
          "រក្សា `error_page 503 @maintenance` ហើយបង្កើត `maintenance.html` ក្នុង `pageRoot`។",
        ],
      ],
      [
        ["Allowed IPs still see the maintenance page", "IP ដែលអនុញ្ញាតនៅតែឃើញទំព័រថែទាំ"],
        [
          "nginx sees a proxy or CDN address instead of the client (`$remote_addr`).",
          "nginx ឃើញអាសយដ្ឋាន proxy ឬ CDN ជំនួសអតិថិជន (`$remote_addr`)។",
        ],
        [
          "Use `set_real_ip_from` and `real_ip_header` for trusted proxies.",
          "ប្រើ `set_real_ip_from` និង `real_ip_header` សម្រាប់ proxy ដែលទុកចិត្ត។",
        ],
      ],
      [
        ["Toggling the flag file has no effect", "ការបើក/បិទឯកសារទង់គ្មានឥទ្ធិពល"],
        ["`open_file_cache` caches the file test, or the path is wrong.", "`open_file_cache` cache ការសាកល្បងឯកសារ ឬផ្លូវខុស។"],
        [
          "Check the path with `ls -l`; disable `open_file_cache` for that server.",
          "ពិនិត្យផ្លូវដោយ `ls -l`; បិទ `open_file_cache` សម្រាប់ server នោះ។",
        ],
      ],
    ],
    security: [
      [
        "The flag file path must be writable only by administrators; whoever can create it can take the site offline.",
        "ផ្លូវឯកសារទង់ត្រូវតែសរសេរបានតែអ្នកគ្រប់គ្រង; អ្នកណាអាចបង្កើតវា អាចដកគេហទំព័រចេញពីអ៊ីនធឺណិត។",
      ],
      [
        "Allowed IPs bypass protection entirely; keep the list short and remove entries afterwards.",
        "IP ដែលអនុញ្ញាតរំលងការការពារទាំងស្រុង; រក្សាបញ្ជីខ្លី ហើយលុបធាតុក្រោយពេល។",
      ],
    ],
    checkConfig: true,
    verify: [
      [
        ["Switch maintenance on and check", "បើកការថែទាំ ហើយពិនិត្យ"],
        "sudo touch /var/www/maintenance.on && curl -sI https://example.com/ | grep -iE '^(HTTP|retry-after|cache-control)'",
      ],
      [["Switch it off", "បិទវា"], "sudo rm -f /var/www/maintenance.on && curl -sI https://example.com/ | head -n 1"],
      [["Health path stays up", "ផ្លូវ health នៅរស់"], "curl -s https://example.com/healthz"],
    ],
    related: [
      "nginx-upstream-failover-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-reverse-proxy-generator",
      "nginx-server-block-generator",
    ],
  }),
];
