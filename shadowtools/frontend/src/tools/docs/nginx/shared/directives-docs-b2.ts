/* Explanations of the directives used by the Performance, Logging, Testing and Deployment docs (batch 2). They are added to the shared
 * DIRECTIVE_TEXT without replacing an entry that the shared file already has, so build.ts can describe them like any other directive. */
import { DIRECTIVE_TEXT, type DirectiveText } from "./directives-docs";

const EXTRA: Record<string, DirectiveText> = {
  load_module: [
    "Loads a dynamic module (`.so`) in the main context, before anything else in `nginx.conf`: `load_module modules/ngx_http_brotli_filter_module.so;`. The module must be built for the same nginx version and configure arguments.",
    "ផ្ទុក module ថាមវន្ត (`.so`) ក្នុង main context មុនអ្វីទាំងអស់ក្នុង `nginx.conf`៖ `load_module modules/ngx_http_brotli_filter_module.so;`។ module ត្រូវ build សម្រាប់កំណែ nginx និង configure argument ដូចគ្នា។",
  ],
  // ------------------------------------------------------------------------------------------------ proxy cache
  proxy_cache_path: [
    "Defines the on-disk cache: directory, `levels` of sub-directories, `keys_zone=name:size` (shared memory with the keys, 1 MB holds about 8000 keys), `max_size`, `inactive` and `use_temp_path`. It must be in `http {}` and the directory must be writable by the worker user.",
    "កំណត់ cache លើថាស៖ ថតឯកសារ, `levels` នៃថតរង, `keys_zone=ឈ្មោះ:ទំហំ` (អង្គចងចាំចែករំលែកដែលផ្ទុក key, 1 MB ផ្ទុកបានប្រហែល 8000 key), `max_size`, `inactive` និង `use_temp_path`។ ត្រូវសរសេរក្នុង `http {}` ហើយ worker user ត្រូវតែសរសេរក្នុងថតនោះបាន។",
    ["levels=1:2", "keys_zone=name:10m", "max_size=1g", "inactive=60m", "use_temp_path=off"],
  ],
  proxy_cache: [
    "Turns the cache of a zone on for the location (`proxy_cache app_cache;`) or off (`proxy_cache off;`). The zone name comes from `proxy_cache_path`.",
    "បើក cache របស់ zone សម្រាប់ location (`proxy_cache app_cache;`) ឬបិទ (`proxy_cache off;`)។ ឈ្មោះ zone មកពី `proxy_cache_path`។",
    ["zone name", "off"],
  ],
  proxy_cache_key: [
    "The string that identifies a cached response. The default `$scheme$proxy_host$request_uri` is right for most sites; add `$cookie_x` or `$http_accept_language` only when the response really differs by it, otherwise the hit ratio drops.",
    "ខ្សែអក្សរដែលកំណត់អត្តសញ្ញាណចម្លើយក្នុង cache។ តម្លៃលំនាំដើម `$scheme$proxy_host$request_uri` ត្រឹមត្រូវសម្រាប់គេហទំព័រភាគច្រើន; បន្ថែម `$cookie_x` ឬ `$http_accept_language` តែពេលចម្លើយខុសគ្នាតាមវាពិតប្រាកដ បើមិនដូច្នេះអត្រា hit នឹងធ្លាក់ចុះ។",
  ],
  proxy_cache_valid: [
    "How long a response with the given status codes stays fresh when the backend sent no `Cache-Control` or `Expires`. `proxy_cache_valid 200 302 10m;` and `proxy_cache_valid any 1m;`. Without any `proxy_cache_valid` and without backend headers nothing is cached.",
    "រយៈពេលដែលចម្លើយតាម status code ដែលបានកំណត់នៅតែស្រស់ ពេលម៉ាស៊ីនក្រោយមិនបានផ្ញើ `Cache-Control` ឬ `Expires`។ `proxy_cache_valid 200 302 10m;` និង `proxy_cache_valid any 1m;`។ បើគ្មាន `proxy_cache_valid` ហើយ backend ក៏មិនផ្ញើ header នោះគ្មានអ្វីត្រូវបាន cache ទេ។",
    ["[status ...] time", "any"],
  ],
  proxy_cache_use_stale: [
    "Lets nginx answer with an expired cache entry when the backend fails (`error`, `timeout`, `http_500`, `http_502`, `http_503`, `http_504`...) or while another request refreshes it (`updating`). Keeps the site up during backend outages.",
    "អនុញ្ញាតឲ្យ nginx ឆ្លើយដោយ entry ក្នុង cache ដែលផុតកំណត់ ពេល backend បរាជ័យ (`error`, `timeout`, `http_500`, `http_502`, `http_503`, `http_504`...) ឬពេលសំណើផ្សេងកំពុងធ្វើឲ្យវាស្រស់ (`updating`)។ ធ្វើឲ្យគេហទំព័រនៅដំណើរការពេល backend ដាច់។",
    ["error", "timeout", "invalid_header", "updating", "http_500", "http_502", "http_503", "http_504", "off"],
  ],
  proxy_cache_lock: [
    "When several requests miss the same key at once, only the first goes to the backend and the others wait (up to `proxy_cache_lock_timeout`). Prevents a cache stampede on a hot URL.",
    "ពេលសំណើច្រើនមិនរកឃើញ key ដូចគ្នាក្នុងពេលតែមួយ មានតែសំណើដំបូងទៅ backend ហើយសំណើផ្សេងរង់ចាំ (រហូតដល់ `proxy_cache_lock_timeout`)។ ការពារ cache stampede លើ URL ដែលមានអ្នកចូលច្រើន។",
    ["on", "off"],
  ],
  proxy_cache_lock_timeout: [
    "How long a request waits for the cache lock before it goes to the backend itself (its answer is then not cached).",
    "រយៈពេលដែលសំណើរង់ចាំ cache lock មុនទៅ backend ដោយខ្លួនឯង (ចម្លើយនោះមិនត្រូវបាន cache ទេ)។",
  ],
  proxy_cache_lock_age: [
    "If the request that holds the lock has not finished after this time, one more request may go to the backend.",
    "បើសំណើដែលកាន់ lock មិនទាន់ចប់ក្រោយរយៈពេលនេះ សំណើមួយទៀតអាចទៅ backend បាន។",
  ],
  proxy_cache_background_update: [
    "Serves the stale entry at once and refreshes it with a background subrequest. Needs `proxy_cache_use_stale updating` to take effect. Users never wait for a refresh.",
    "ផ្តល់ entry ចាស់ភ្លាមៗ ហើយធ្វើឲ្យស្រស់ដោយ subrequest ផ្ទៃខាងក្រោយ។ ត្រូវការ `proxy_cache_use_stale updating` ទើបមានប្រសិទ្ធភាព។ អ្នកប្រើមិនរង់ចាំការធ្វើឲ្យស្រស់ទេ។",
    ["on", "off"],
  ],
  proxy_cache_revalidate: [
    "Revalidates an expired entry with `If-Modified-Since` / `If-None-Match`; a `304 Not Modified` from the backend renews the entry without downloading the body again.",
    "ផ្ទៀងផ្ទាត់ entry ដែលផុតកំណត់ម្តងទៀតដោយ `If-Modified-Since` / `If-None-Match`; `304 Not Modified` ពី backend ធ្វើឲ្យ entry ថ្មីដោយមិនទាញ body ម្តងទៀត។",
    ["on", "off"],
  ],
  proxy_cache_min_uses: [
    "Number of requests for a key before its response is cached. Values above 1 keep one-off URLs (bots, scanners) out of the cache.",
    "ចំនួនសំណើសម្រាប់ key មុនចម្លើយត្រូវបាន cache។ តម្លៃលើសពី 1 ជួយកុំឲ្យ URL ដែលមកតែម្តង (bot, scanner) ចូល cache។",
  ],
  proxy_cache_methods: [
    "HTTP methods that may be cached besides `GET` and `HEAD` (which are always cached). Only add `POST` when you also include the body in the cache key.",
    "HTTP method ដែលអាច cache បាននៅក្រៅពី `GET` និង `HEAD` (ដែល cache ជានិច្ច)។ បន្ថែម `POST` តែពេលអ្នកដាក់ body ក្នុង cache key ផងដែរ។",
    ["GET", "HEAD", "POST"],
  ],
  proxy_cache_bypass: [
    "Conditions (variables that are not empty and not `0`) under which the response is fetched from the backend instead of being read from the cache. The fresh answer may still be stored; use `proxy_no_cache` to stop that.",
    "លក្ខខណ្ឌ (អថេរដែលមិនទទេនិងមិនមែន `0`) ដែលធ្វើឲ្យទាញចម្លើយពី backend ជំនួសការអានពី cache។ ចម្លើយថ្មីនៅតែអាចត្រូវរក្សាទុក; ប្រើ `proxy_no_cache` ដើម្បីបញ្ឈប់។",
  ],
  proxy_no_cache: [
    "Conditions under which the response is not stored in the cache. Use it together with `proxy_cache_bypass` for logged-in users (cookies, `Authorization`).",
    "លក្ខខណ្ឌដែលចម្លើយមិនត្រូវរក្សាទុកក្នុង cache។ ប្រើជាមួយ `proxy_cache_bypass` សម្រាប់អ្នកប្រើដែលបានចូលគណនី (cookie, `Authorization`)។",
  ],
  proxy_ignore_headers: [
    "Makes nginx ignore backend headers when it decides about caching: `Cache-Control`, `Expires`, `Set-Cookie`, `Vary`, `X-Accel-Expires`. Ignoring `Set-Cookie` can cache a personal page; use only on public content.",
    "ធ្វើឲ្យ nginx មិនគិតដល់ header របស់ backend ពេលសម្រេចចិត្ត cache៖ `Cache-Control`, `Expires`, `Set-Cookie`, `Vary`, `X-Accel-Expires`។ ការមិនគិតដល់ `Set-Cookie` អាចធ្វើឲ្យទំព័រផ្ទាល់ខ្លួនត្រូវបាន cache; ប្រើតែលើមាតិកាសាធារណៈ។",
    ["Cache-Control", "Expires", "Set-Cookie", "Vary", "X-Accel-Expires"],
  ],
  // ------------------------------------------------------------------------------------------------ static files
  etag: [
    "Generates the `ETag` response header for static files (modification time and size). Browsers send it back as `If-None-Match` and get `304 Not Modified`. Turn it off only if several servers hold the same file with different modification times.",
    "បង្កើត header `ETag` សម្រាប់ឯកសារ static (ពេលកែប្រែនិងទំហំ)។ កម្មវិធីរុករកផ្ញើវាមកវិញជា `If-None-Match` ហើយទទួល `304 Not Modified`។ បិទតែពេលម៉ាស៊ីនមេច្រើនមានឯកសារដូចគ្នាប៉ុន្តែពេលកែប្រែខុសគ្នា។",
    ["on", "off"],
  ],
  open_file_cache: [
    "Caches open file descriptors, sizes and modification times: `open_file_cache max=10000 inactive=30s;`. Saves system calls for sites with many small files; `off` disables it.",
    "ចងចាំ file descriptor ដែលបើក ទំហំ និងពេលកែប្រែ៖ `open_file_cache max=10000 inactive=30s;`។ សន្សំ system call សម្រាប់គេហទំព័រដែលមានឯកសារតូចៗច្រើន; `off` បិទ។",
    ["max=N", "inactive=time", "off"],
  ],
  open_file_cache_valid: [
    "How often nginx checks that a cached entry is still correct. Shorter means new deployments are seen sooner.",
    "ញឹកញាប់ប៉ុណ្ណាដែល nginx ពិនិត្យថា entry ក្នុង cache នៅត្រឹមត្រូវ។ ខ្លីជាង មានន័យថាឃើញការ deploy ថ្មីលឿនជាង។",
  ],
  open_file_cache_min_uses: [
    "Number of accesses within `inactive` after which a file stays in the cache.",
    "ចំនួនដងចូលប្រើក្នុងរយៈ `inactive` ដែលធ្វើឲ្យឯកសារនៅក្នុង cache។",
  ],
  open_file_cache_errors: [
    "Also caches lookup errors such as a missing file, so repeated `404` requests do not hit the disk each time.",
    "ក៏ cache កំហុសស្វែងរក ដូចជាឯកសារបាត់ ដូច្នេះសំណើ `404` ដដែលៗមិនប៉ះថាសរាល់ពេល។",
    ["on", "off"],
  ],
  aio: [
    "Asynchronous file IO. `aio threads;` reads files in a thread pool so a slow disk does not block a worker (`thread_pool` can size the pool). Useful for large files on slow storage.",
    "IO ឯកសារអសមកាល។ `aio threads;` អានឯកសារក្នុង thread pool ដូច្នេះថាសយឺតមិនរារាំង worker (`thread_pool` អាចកំណត់ទំហំ)។ មានប្រយោជន៍សម្រាប់ឯកសារធំលើឧបករណ៍ផ្ទុកយឺត។",
    ["on", "off", "threads"],
  ],
  // ------------------------------------------------------------------------------------------------ compression
  gzip: [
    "Turns gzip compression of responses on. Text formats shrink by 60-80%. HTML is always compressed once enabled; other types need `gzip_types`.",
    "បើកការបង្ហាប់ gzip នៃចម្លើយ។ ទ្រង់ទ្រាយអក្សរតូចទៅ 60-80%។ HTML ត្រូវបានបង្ហាប់ជានិច្ចពេលបើក; ប្រភេទផ្សេងត្រូវការ `gzip_types`។",
    ["on", "off"],
  ],
  gzip_comp_level: [
    "Compression level 1 (fast) to 9 (smallest). 4 to 6 is the sweet spot; above 6 costs much more CPU for a few percent.",
    "កម្រិតបង្ហាប់ 1 (លឿន) ដល់ 9 (តូចបំផុត)។ 4 ដល់ 6 ល្អបំផុត; លើស 6 ចំណាយ CPU ច្រើនឡើងសម្រាប់ទទួលបានតែប៉ុន្មានភាគរយ។",
    ["1-9"],
  ],
  gzip_min_length: [
    "Do not compress responses shorter than this many bytes (read from `Content-Length`). Tiny responses can grow when compressed. 256 is a good value.",
    "កុំបង្ហាប់ចម្លើយដែលខ្លីជាងចំនួន byte នេះ (អានពី `Content-Length`)។ ចម្លើយតូចណាស់អាចធំឡើងពេលបង្ហាប់។ 256 ជាតម្លៃល្អ។",
  ],
  gzip_types: [
    "MIME types to compress besides `text/html`: `text/css application/javascript application/json image/svg+xml`. Never list already compressed formats (JPEG, PNG, MP4, ZIP, WOFF2).",
    "ប្រភេទ MIME ដែលត្រូវបង្ហាប់ក្រៅពី `text/html`៖ `text/css application/javascript application/json image/svg+xml`។ កុំដាក់ទ្រង់ទ្រាយដែលបានបង្ហាប់រួចហើយ (JPEG, PNG, MP4, ZIP, WOFF2)។",
  ],
  gzip_vary: [
    "Adds `Vary: Accept-Encoding` so shared caches and CDNs keep a gzip and a plain copy apart.",
    "បន្ថែម `Vary: Accept-Encoding` ដើម្បីឲ្យ cache រួម និង CDN ញែកច្បាប់ចម្លង gzip និងធម្មតាចេញពីគ្នា។",
    ["on", "off"],
  ],
  gzip_proxied: [
    "Compress responses to requests that came through a proxy or CDN (they carry a `Via` header). `any` compresses always; without it, such requests get uncompressed answers.",
    "បង្ហាប់ចម្លើយចំពោះសំណើដែលមកតាម proxy ឬ CDN (មាន header `Via`)។ `any` បង្ហាប់ជានិច្ច; បើគ្មាន សំណើបែបនេះទទួលចម្លើយមិនបង្ហាប់។",
    ["off", "expired", "no-cache", "no-store", "private", "no_last_modified", "no_etag", "auth", "any"],
  ],
  gzip_disable: [
    'Regular expression on `User-Agent`; matching clients get no gzip (for example `"msie6"`). Needed only for very old browsers.',
    'regular expression លើ `User-Agent`; client ដែលត្រូវគ្នាមិនទទួល gzip (ឧទាហរណ៍ `"msie6"`)។ ត្រូវការតែសម្រាប់កម្មវិធីរុករកចាស់ណាស់។',
  ],
  gzip_buffers: [
    "Number and size of buffers for compression, for example `16 8k`. The default is fine; change it only for very large responses.",
    "ចំនួននិងទំហំ buffer សម្រាប់ការបង្ហាប់ ឧទាហរណ៍ `16 8k`។ តម្លៃលំនាំដើមល្អ; ប្តូរតែសម្រាប់ចម្លើយធំខ្លាំង។",
  ],
  gzip_http_version: [
    "Minimum HTTP version of the request that may get a compressed answer. `1.1` is the default; `1.0` only for ancient clients or proxies.",
    "កំណែ HTTP អប្បបរមានៃសំណើដែលអាចទទួលចម្លើយបង្ហាប់។ `1.1` ជាលំនាំដើម; `1.0` សម្រាប់ client ឬ proxy ចាស់ណាស់ប៉ុណ្ណោះ។",
    ["1.0", "1.1"],
  ],
  gunzip: [
    "ngx_http_gunzip_module (`--with-http_gunzip_module`): decompresses a gzip answer from the backend for clients that did not send `Accept-Encoding: gzip`.",
    "ngx_http_gunzip_module (`--with-http_gunzip_module`)៖ ពន្លាចម្លើយ gzip ពី backend សម្រាប់ client ដែលមិនបានផ្ញើ `Accept-Encoding: gzip`។",
    ["on", "off"],
  ],
  brotli: [
    "Turns Brotli compression on (third-party module ngx_brotli, not part of the official nginx build). Brotli is 15-25% smaller than gzip on text and is only used over HTTPS by browsers.",
    "បើកការបង្ហាប់ Brotli (module ខាងក្រៅ ngx_brotli មិនមែនជាផ្នែកនៃ nginx ផ្លូវការ)។ Brotli តូចជាង gzip 15-25% លើអក្សរ ហើយកម្មវិធីរុករកប្រើតែលើ HTTPS។",
    ["on", "off"],
  ],
  brotli_comp_level: [
    "Brotli level 0 to 11. Use 4 to 6 for dynamic responses; 11 is very slow and only fits files you pre-compress at build time.",
    "កម្រិត Brotli 0 ដល់ 11។ ប្រើ 4 ដល់ 6 សម្រាប់ចម្លើយថាមវន្ត; 11 យឺតណាស់ ហើយសមតែឯកសារដែលបង្ហាប់ទុកមុនពេល build។",
    ["0-11"],
  ],
  brotli_min_length: ["Smallest response (bytes) that is compressed with Brotli.", "ចម្លើយតូចបំផុត (byte) ដែលត្រូវបង្ហាប់ដោយ Brotli។"],
  brotli_types: [
    "MIME types compressed with Brotli (`text/html` is always included). Same list as `gzip_types`.",
    "ប្រភេទ MIME ដែលបង្ហាប់ដោយ Brotli (`text/html` រួមបញ្ចូលជានិច្ច)។ បញ្ជីដូច `gzip_types`។",
  ],
  brotli_static: [
    "Serves a pre-compressed `file.br` next to `file` when the client accepts Brotli (`always` ignores `Accept-Encoding`). Zero CPU per request.",
    "ផ្តល់ `file.br` ដែលបានបង្ហាប់ទុក នៅជាប់ `file` ពេល client ទទួល Brotli (`always` មិនគិតដល់ `Accept-Encoding`)។ មិនចំណាយ CPU ក្នុងមួយសំណើ។",
    ["on", "off", "always"],
  ],
  // ------------------------------------------------------------------------------------------------ buffers, timeouts, connections
  proxy_max_temp_file_size: [
    "Upper limit of the temporary file that holds a response which does not fit the buffers. `0` disables temp files, then the response is passed synchronously to the client.",
    "ដែនកំណត់ខ្ពស់បំផុតនៃឯកសារបណ្ដោះអាសន្នដែលផ្ទុកចម្លើយមិនគ្រប់ buffer។ `0` បិទឯកសារបណ្ដោះអាសន្ន ហើយចម្លើយត្រូវបានបញ្ជូនទៅ client ដោយ synchronous។",
  ],
  proxy_temp_file_write_size: [
    "How much data is written to the temp file in one go when a response is buffered to disk.",
    "ទំហំទិន្នន័យដែលសរសេរទៅឯកសារបណ្ដោះអាសន្នក្នុងមួយដង ពេលចម្លើយត្រូវបានផ្ទុកទៅថាស។",
  ],
  client_body_temp_path: [
    "Directory (and optional `levels`) for request bodies that exceed `client_body_buffer_size`. Put it on a disk with enough free space for your biggest upload.",
    "ថត (និង `levels` ជាជម្រើស) សម្រាប់ body សំណើដែលលើស `client_body_buffer_size`។ ដាក់វានៅលើថាសដែលមានទំហំទំនេរគ្រប់គ្រាន់សម្រាប់ upload ធំបំផុតរបស់អ្នក។",
  ],
  lingering_timeout: [
    "How long nginx waits for more data from a client while closing a connection (lingering close). Short values free workers faster.",
    "រយៈពេលដែល nginx រង់ចាំទិន្នន័យបន្ថែមពី client ពេលបិទការតភ្ជាប់ (lingering close)។ តម្លៃខ្លីដោះលែង worker លឿនជាង។",
  ],
  resolver_timeout: [
    "Timeout of a DNS lookup made by the `resolver` (for `proxy_pass` with variables, OCSP stapling). Default 30s is long; 5s is usual.",
    "ពេលកំណត់នៃការស្វែងរក DNS ដោយ `resolver` (សម្រាប់ `proxy_pass` ដែលមានអថេរ, OCSP stapling)។ លំនាំដើម 30s វែង; 5s ជាទូទៅ។",
  ],
  keepalive_time: [
    "Maximum lifetime of one client connection (since 1.19.10). After this time nginx closes it after the current request, however many requests it served.",
    "អាយុកាលអតិបរមានៃការតភ្ជាប់ client មួយ (ចាប់ពី 1.19.10)។ ក្រោយពេលនេះ nginx បិទវាបន្ទាប់ពីសំណើបច្ចុប្បន្ន មិនថាបម្រើបានប៉ុន្មានសំណើក៏ដោយ។",
  ],
  reset_timedout_connection: [
    "Closes timed-out connections with a TCP reset instead of the normal close, freeing the socket memory at once.",
    "បិទការតភ្ជាប់ដែលអស់ពេលដោយ TCP reset ជំនួសការបិទធម្មតា ដើម្បីដោះលែងអង្គចងចាំ socket ភ្លាមៗ។",
    ["on", "off"],
  ],
  multi_accept: [
    "A worker accepts all new connections at once instead of one at a time. Helps at very high connection rates; leave `off` otherwise.",
    "worker ទទួលការតភ្ជាប់ថ្មីទាំងអស់ក្នុងពេលតែមួយ ជំនួសម្តងមួយ។ ជួយពេលអត្រាតភ្ជាប់ខ្ពស់ខ្លាំង; បើមិនដូច្នេះទុក `off`។",
    ["on", "off"],
  ],
  use: [
    "Connection processing method. nginx picks the best one (`epoll` on Linux, `kqueue` on BSD/macOS); set it only to force a method.",
    "វិធីដំណើរការការតភ្ជាប់។ nginx ជ្រើសវិធីល្អបំផុត (`epoll` លើ Linux, `kqueue` លើ BSD/macOS); កំណត់តែពេលចង់បង្ខំ។",
    ["epoll", "kqueue", "select", "poll"],
  ],
  worker_cpu_affinity: [
    "Pins workers to CPU cores (`auto` since 1.9.10, or bit masks such as `0001 0010`). Can improve cache locality; wrong masks starve workers.",
    "ភ្ជាប់ worker ទៅ CPU core (`auto` ចាប់ពី 1.9.10 ឬ bit mask ដូច `0001 0010`)។ អាចធ្វើឲ្យ cache ល្អជាង; mask ខុសធ្វើឲ្យ worker ខ្វះ CPU។",
    ["auto", "bit masks"],
  ],
  // ------------------------------------------------------------------------------------------------ HTTP/2 and HTTP/3
  http2: [
    "Enables HTTP/2 for the server (nginx 1.25.1+, replaces `listen ... http2`). HTTP/2 needs TLS in browsers; it multiplexes requests on one connection and compresses headers.",
    "បើក HTTP/2 សម្រាប់ម៉ាស៊ីនមេ (nginx 1.25.1+ ជំនួស `listen ... http2`)។ កម្មវិធីរុករកត្រូវការ TLS សម្រាប់ HTTP/2; វា multiplex សំណើលើការតភ្ជាប់តែមួយ និងបង្ហាប់ header។",
    ["on", "off"],
  ],
  http2_max_concurrent_streams: [
    "Maximum parallel streams (requests) on one HTTP/2 connection. 128 is the default; lower it to reduce memory per client.",
    "ចំនួន stream (សំណើ) ស្របគ្នាអតិបរមាលើការតភ្ជាប់ HTTP/2 មួយ។ 128 ជាលំនាំដើម; បន្ថយដើម្បីកាត់បន្ថយអង្គចងចាំក្នុងមួយ client។",
  ],
  http2_recv_buffer_size: [
    "Input buffer per worker for HTTP/2 connections (default 256k).",
    "buffer បញ្ចូលក្នុងមួយ worker សម្រាប់ការតភ្ជាប់ HTTP/2 (លំនាំដើម 256k)។",
  ],
  http2_chunk_size: [
    "Largest slice of a response body sent in one HTTP/2 frame sequence (default 8k). Too small costs CPU, too large delays multiplexing.",
    "ចំណែកធំបំផុតនៃ body ចម្លើយដែលផ្ញើក្នុងលំដាប់ frame HTTP/2 មួយ (លំនាំដើម 8k)។ តូចពេកចំណាយ CPU ធំពេកពន្យារ multiplexing។",
  ],
  http2_body_preread_size: [
    "Buffer size for the request body that is read before the request is processed (default 64k).",
    "ទំហំ buffer សម្រាប់ body សំណើដែលអានមុនសំណើត្រូវបានដំណើរការ (លំនាំដើម 64k)។",
  ],
  http3_max_concurrent_streams: [
    "Maximum parallel streams on one HTTP/3 (QUIC) connection (default 128).",
    "ចំនួន stream ស្របគ្នាអតិបរមាលើការតភ្ជាប់ HTTP/3 (QUIC) មួយ (លំនាំដើម 128)។",
  ],
  http3_stream_buffer_size: [
    "Buffer size for reading and writing HTTP/3 streams (default 64k).",
    "ទំហំ buffer សម្រាប់អាននិងសរសេរ stream HTTP/3 (លំនាំដើម 64k)។",
  ],
  quic_retry: [
    "QUIC address validation (Retry packet). Protects against UDP amplification and spoofed sources at the cost of one extra round trip; recommended for public servers.",
    "ការផ្ទៀងផ្ទាត់អាសយដ្ឋាន QUIC (Retry packet)។ ការពារពី UDP amplification និងប្រភពក្លែង ដោយចំណាយ round trip មួយបន្ថែម; ណែនាំសម្រាប់ម៉ាស៊ីនមេសាធារណៈ។",
    ["on", "off"],
  ],
  quic_gso: [
    "UDP generic segmentation offload for QUIC. Faster sending on Linux with a capable network card; leave off when unsure.",
    "UDP generic segmentation offload សម្រាប់ QUIC។ ផ្ញើលឿនជាងលើ Linux ជាមួយកាត network ដែលគាំទ្រ; បើមិនប្រាកដទុក off។",
    ["on", "off"],
  ],
  quic_host_key: [
    "File with the secret key that signs QUIC retry and reset tokens. Share the same file across servers so tokens stay valid after a reload or on another node.",
    "ឯកសារដែលមាន key សម្ងាត់សម្រាប់ចុះហត្ថលេខា retry និង reset token របស់ QUIC។ ចែករំលែកឯកសារដូចគ្នាលើម៉ាស៊ីនមេនានា ដើម្បីឲ្យ token នៅមានសុពលភាពក្រោយ reload ឬលើ node ផ្សេង។",
  ],
  // ------------------------------------------------------------------------------------------------ logging and monitoring
  open_log_file_cache: [
    "Caches file descriptors of access logs whose names contain variables (`access_log /var/log/nginx/$host.log;`), so each request does not reopen the file.",
    "ចងចាំ file descriptor របស់ access log ដែលឈ្មោះមានអថេរ (`access_log /var/log/nginx/$host.log;`) ដើម្បីកុំបើកឯកសារម្តងទៀតរាល់សំណើ។",
    ["max=N", "inactive=time", "min_uses=N", "valid=time", "off"],
  ],
  log_subrequest: [
    "Also writes subrequests (`auth_request`, SSI, `mirror`) to the access log. Off by default so one user request is one line.",
    "ក៏សរសេរ subrequest (`auth_request`, SSI, `mirror`) ទៅ access log ដែរ។ បិទតាមលំនាំដើម ដូច្នេះសំណើអ្នកប្រើមួយ = មួយបន្ទាត់។",
    ["on", "off"],
  ],
  stub_status: [
    "Basic status page: active connections, accepted and handled connections, total requests, and Reading / Writing / Waiting. Needs `--with-http_stub_status_module`. Restrict it with `allow` / `deny`; it exposes load information.",
    "ទំព័រស្ថានភាពមូលដ្ឋាន៖ ការតភ្ជាប់សកម្ម accepted និង handled សំណើសរុប និង Reading / Writing / Waiting។ ត្រូវការ `--with-http_stub_status_module`។ ដាក់កំហិតដោយ `allow` / `deny`; វាបង្ហាញព័ត៌មានបន្ទុក។",
  ],
  // ------------------------------------------------------------------------------------------------ testing, rewrite, CORS, MIME
  sub_filter: [
    "Replaces text in the response body (needs `--with-http_sub_module`); combine with `sub_filter_once off` to replace every occurrence.",
    "ជំនួសអត្ថបទក្នុង body ចម្លើយ (ត្រូវការ `--with-http_sub_module`); ប្រើជាមួយ `sub_filter_once off` ដើម្បីជំនួសគ្រប់កន្លែង។",
  ],
  more_set_headers: [
    "headers-more module: sets or replaces response headers for any status code, which `add_header` cannot do for existing headers.",
    "module headers-more៖ កំណត់ឬជំនួស header ឆ្លើយតបសម្រាប់ status code ណាក៏បាន ដែល `add_header` មិនអាចធ្វើលើ header ដែលមានស្រាប់។",
  ],
  // ------------------------------------------------------------------------------------------------ deployment
  uwsgi_pass: [
    "Passes the request to a uWSGI server over the uwsgi protocol (`uwsgi_pass unix:/run/app.sock;`). Pair it with `include uwsgi_params;`.",
    "បញ្ជូនសំណើទៅម៉ាស៊ីនមេ uWSGI តាមពិធីការ uwsgi (`uwsgi_pass unix:/run/app.sock;`)។ ប្រើជាមួយ `include uwsgi_params;`។",
  ],
  fastcgi_index: [
    "File name appended to the script path when the URI ends with a slash (usually `index.php`).",
    "ឈ្មោះឯកសារដែលបន្ថែមទៅផ្លូវ script ពេល URI បញ្ចប់ដោយ slash (ជាធម្មតា `index.php`)។",
  ],
  fastcgi_read_timeout: [
    "How long nginx waits for PHP-FPM between two reads of the response. Raise it for slow reports and imports (default 60s, a `504` appears when it is exceeded).",
    "រយៈពេលដែល nginx រង់ចាំ PHP-FPM រវាងការអានចម្លើយពីរដង។ បង្កើនសម្រាប់របាយការណ៍និងការ import យឺត (លំនាំដើម 60s, `504` លេចឡើងពេលលើស)។",
  ],
  fastcgi_buffers: [
    "Number and size of buffers for the PHP-FPM response. Raise them (for example `16 16k`) when you see `an upstream response is buffered to a temporary file` in the error log.",
    "ចំនួននិងទំហំ buffer សម្រាប់ចម្លើយ PHP-FPM។ បង្កើន (ឧទាហរណ៍ `16 16k`) ពេលឃើញ `an upstream response is buffered to a temporary file` ក្នុង error log។",
  ],
  fastcgi_cache: [
    "Enables caching of FastCGI (PHP) responses in a zone from `fastcgi_cache_path`. For WordPress combine it with a bypass for logged-in users.",
    "បើកការ cache ចម្លើយ FastCGI (PHP) ក្នុង zone ពី `fastcgi_cache_path`។ សម្រាប់ WordPress ប្រើជាមួយការរំលង cache សម្រាប់អ្នកប្រើដែលចូលគណនី។",
  ],
};

for (const [name, text] of Object.entries(EXTRA)) {
  if (!(name in DIRECTIVE_TEXT)) DIRECTIVE_TEXT[name] = text;
}

export const EXTRA_DIRECTIVE_NAMES = Object.keys(EXTRA);
