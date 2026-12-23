/* What each nginx directive does, in English and Khmer, with the values it accepts. Context, default, since-version and module are
 * added from the directive database by build.ts, so they are not repeated here. Keys with a "stream:" prefix are the stream variants. */

export type DirectiveText = readonly [en: string, kh: string, allowed?: string[]];

export const DIRECTIVE_TEXT: Record<string, DirectiveText> = {
  // ----------------------------------------------------------------------------------------------- main and events
  worker_processes: [
    "Number of worker processes that serve requests. `auto` starts one per CPU core, which is right for almost every server; a fixed number is only needed to limit CPU use.",
    "ចំនួន worker process ដែលបម្រើសំណើ។ `auto` ចាប់ផ្ដើមមួយក្នុងមួយ CPU core ដែលត្រឹមត្រូវសម្រាប់ម៉ាស៊ីនមេស្ទើរតែទាំងអស់; លេខថេរត្រូវការតែពេលចង់កំណត់ការប្រើ CPU។",
    ["auto", "a number such as 4"],
  ],
  worker_connections: [
    "Maximum simultaneous connections per worker, including connections to backends. Total capacity is `worker_processes x worker_connections`; a reverse proxy uses two connections per client request.",
    "ចំនួនការតភ្ជាប់ព្រមគ្នាអតិបរមាក្នុងមួយ worker រួមទាំងការតភ្ជាប់ទៅ backend។ សមត្ថភាពសរុប = `worker_processes x worker_connections`; reverse proxy ប្រើពីរការតភ្ជាប់ក្នុងមួយសំណើអតិថិជន។",
  ],
  worker_rlimit_nofile: [
    "Raises the open-file limit of the workers. Set it to at least twice `worker_connections`, or you will see `Too many open files` under load.",
    "បង្កើនកម្រិតឯកសារបើកនៃ worker។ កំណត់យ៉ាងតិចពីរដងនៃ `worker_connections` បើមិនដូច្នេះទេនឹងឃើញ `Too many open files` ពេលមានបន្ទុក។",
  ],
  user: [
    "User (and optionally group) the worker processes run as. Use an unprivileged account such as `nginx` or `www-data`; the master process stays root only to bind ports 80 and 443.",
    "អ្នកប្រើ (និងក្រុមជាជម្រើស) ដែល worker process ដំណើរការ។ ប្រើគណនីគ្មានសិទ្ធិដូចជា `nginx` ឬ `www-data`; master process នៅជា root តែដើម្បី bind port 80 និង 443។",
  ],
  pid: [
    "File that stores the master process id; `nginx -s reload` and init scripts read it.",
    "ឯកសារផ្ទុក process id របស់ master; `nginx -s reload` និង init script អានវា។",
  ],
  include: [
    "Includes another file or a glob such as `/etc/nginx/conf.d/*.conf`. Relative paths are relative to the main configuration file's directory. A glob that matches nothing is allowed; a missing single file is an error.",
    "បញ្ចូលឯកសារផ្សេង ឬ glob ដូចជា `/etc/nginx/conf.d/*.conf`។ ផ្លូវទាក់ទងគឺទាក់ទងនឹងថតនៃឯកសារកំណត់សំខាន់។ glob ដែលមិនត្រូវនឹងអ្វីសោះត្រូវបានអនុញ្ញាត; ឯកសារតែមួយដែលបាត់គឺជាកំហុស។",
  ],
  error_log: [
    "Error log file and minimum level. Levels from most to least verbose: `debug`, `info`, `notice`, `warn`, `error`, `crit`, `alert`, `emerg`. Use `warn` in production; `debug` needs a debug build and is very slow.",
    "ឯកសារកំណត់ត្រាកំហុស និងកម្រិតអប្បបរមា។ កម្រិតពីលម្អិតបំផុតទៅតិចបំផុត៖ `debug`, `info`, `notice`, `warn`, `error`, `crit`, `alert`, `emerg`។ ប្រើ `warn` ក្នុង production; `debug` ត្រូវការ debug build ហើយយឺតខ្លាំង។",
    ["debug", "info", "notice", "warn", "error", "crit", "alert", "emerg"],
  ],
  // ----------------------------------------------------------------------------------------------- server and location
  server: [
    "Block that defines a virtual server (one site). nginx picks the server by the `listen` address and port first, then by `server_name` matched against the Host header; unmatched requests go to the `default_server` or to the first server of that port.",
    "ប្លុកដែលកំណត់ម៉ាស៊ីនមេនិម្មិត (គេហទំព័រមួយ)។ nginx ជ្រើស server តាមអាសយដ្ឋាននិង port នៃ `listen` មុន បន្ទាប់មកតាម `server_name` ផ្គូផ្គងនឹង Host header; សំណើដែលមិនត្រូវគ្នាទៅ `default_server` ឬ server ដំបូងនៃ port នោះ។",
  ],
  location: [
    "Block for a URI. Match types: none (prefix), `=` exact, `^~` prefix that stops regex search, `~` case-sensitive regex, `~*` case-insensitive regex. Order: exact, then `^~`, then regex in file order, then the longest plain prefix.",
    "ប្លុកសម្រាប់ URI មួយ។ ប្រភេទផ្គូផ្គង៖ គ្មាន (prefix), `=` exact, `^~` prefix ដែលបញ្ឈប់ការស្វែងរក regex, `~` regex ប្រកាន់អក្សរ, `~*` regex មិនប្រកាន់អក្សរ។ លំដាប់៖ exact បន្ទាប់មក `^~` បន្ទាប់មក regex តាមលំដាប់ឯកសារ បន្ទាប់មក prefix ធម្មតាវែងបំផុត។",
    ["/path", "= /path", "^~ /path", "~ regex", "~* regex", "@name"],
  ],
  listen: [
    "Address and port a server accepts connections on. Parameters: `ssl` (TLS), `http2` (before 1.25.1), `quic` (HTTP/3 over UDP), `default_server` (answers when no `server_name` matches), `reuseport` (one socket per worker), `proxy_protocol` (accept the PROXY header), `backlog=N`. Only one `default_server` per address:port.",
    "អាសយដ្ឋាននិង port ដែលម៉ាស៊ីនមេទទួលការតភ្ជាប់។ ប៉ារ៉ាម៉ែត្រ៖ `ssl` (TLS), `http2` (មុន 1.25.1), `quic` (HTTP/3 លើ UDP), `default_server` (ឆ្លើយពេលគ្មាន `server_name` ត្រូវគ្នា), `reuseport` (socket មួយក្នុងមួយ worker), `proxy_protocol` (ទទួល PROXY header), `backlog=N`។ មាន `default_server` តែមួយក្នុងមួយ address:port។",
    ["80", "443 ssl", "443 quic reuseport", "[::]:80", "unix:/run/nginx.sock", "default_server"],
  ],
  server_name: [
    "Host names this virtual server answers to: exact (`example.com`), wildcard at the edge (`*.example.com`, `example.*`), regex (`~^www\\d+\\.example\\.com$`) or `_` for a catch-all. Exact names win over wildcards, then regex in file order.",
    "ឈ្មោះ host ដែលម៉ាស៊ីនមេនិម្មិតនេះឆ្លើយតប៖ ពិតប្រាកដ (`example.com`), wildcard នៅគែម (`*.example.com`, `example.*`), regex (`~^www\\d+\\.example\\.com$`) ឬ `_` សម្រាប់ចាប់ទាំងអស់។ ឈ្មោះពិតប្រាកដឈ្នះ wildcard បន្ទាប់មក regex តាមលំដាប់ឯកសារ។",
  ],
  "stream:listen": [
    "Address and port of a stream (TCP/UDP) server. Add `udp` for datagrams, `ssl` to terminate TLS, `proxy_protocol` to accept the PROXY header, `reuseport` for UDP load.",
    "អាសយដ្ឋាននិង port នៃម៉ាស៊ីនមេ stream (TCP/UDP)។ បន្ថែម `udp` សម្រាប់ datagram, `ssl` ដើម្បីបញ្ចប់ TLS, `proxy_protocol` ដើម្បីទទួល PROXY header, `reuseport` សម្រាប់បន្ទុក UDP។",
    ["3306", "53 udp", "443 ssl", "12345 reuseport"],
  ],
  root: [
    "Document root: the request URI is appended to this path to find the file (`root /var/www/site;` and `/css/a.css` give `/var/www/site/css/a.css`).",
    "ថតឫសឯកសារ៖ URI នៃសំណើត្រូវបានបន្ថែមទៅផ្លូវនេះដើម្បីរកឯកសារ (`root /var/www/site;` និង `/css/a.css` ផ្ដល់ `/var/www/site/css/a.css`)។",
  ],
  alias: [
    "Replaces the matched location prefix with a path. Unlike `root`, the prefix is NOT appended. Keep trailing slashes identical in `location` and `alias`, or `/img../` style path traversal becomes possible.",
    "ជំនួស prefix របស់ location ដោយផ្លូវមួយ។ មិនដូច `root` ទេ prefix មិនត្រូវបានបន្ថែម។ រក្សា slash ចុងឲ្យដូចគ្នាក្នុង `location` និង `alias` បើមិនដូច្នេះទេ path traversal ដូច `/img../` អាចកើតឡើង។",
  ],
  index: [
    "Files tried when the URI ends with `/`, in order. The first existing file is served through an internal redirect.",
    "ឯកសារដែលសាកល្បងតាមលំដាប់ពេល URI បញ្ចប់ដោយ `/`។ ឯកសារដំបូងដែលមានត្រូវបានបម្រើតាមរយៈ internal redirect។",
  ],
  try_files: [
    "Checks files in order and serves the first that exists; the last argument is a fallback: a URI (internal redirect), a named location (`@app`) or a status (`=404`). `$uri/` tests directories. The classic single page app rule is `try_files $uri $uri/ /index.html;`.",
    "ពិនិត្យឯកសារតាមលំដាប់ ហើយបម្រើឯកសារដំបូងដែលមាន; អាគុយម៉ង់ចុងក្រោយជា fallback៖ URI (internal redirect), named location (`@app`) ឬ status (`=404`)។ `$uri/` សាកល្បងថត។ ច្បាប់ single page app ធម្មតាគឺ `try_files $uri $uri/ /index.html;`។",
  ],
  autoindex: [
    "Generates a directory listing when no index file exists. Keep it `off` unless you are building a download mirror: it leaks file names.",
    "បង្កើតបញ្ជីថតពេលគ្មានឯកសារ index។ ទុក `off` លើកលែងតែអ្នកសាងសង់ mirror សម្រាប់ទាញយក៖ វាលេចឈ្មោះឯកសារ។",
    ["on", "off"],
  ],
  error_page: [
    "Maps one or more HTTP status codes to a page or URL, optionally changing the status (`error_page 404 =200 /empty.gif;`). Use `error_page 502 503 504 /maintenance.html;` with `location = /maintenance.html { internal; }`. `= @name` hands over to a named location.",
    "ផ្គូផ្គងកូដ HTTP status មួយឬច្រើនទៅទំព័រ ឬ URL ហើយអាចប្ដូរ status (`error_page 404 =200 /empty.gif;`)។ ប្រើ `error_page 502 503 504 /maintenance.html;` ជាមួយ `location = /maintenance.html { internal; }`។ `= @name` ប្រគល់ទៅ named location។",
  ],
  internal: [
    "Marks a location as reachable only through internal redirects (`error_page`, `try_files`, `rewrite`, `X-Accel-Redirect`). A direct client request gets 404.",
    "កំណត់ location ថាអាចចូលបានតែតាម internal redirect (`error_page`, `try_files`, `rewrite`, `X-Accel-Redirect`)។ សំណើផ្ទាល់ពីអតិថិជនទទួល 404។",
  ],
  return: [
    "Stops processing and answers at once: `return 301 https://example.com$request_uri;`, `return 200 'ok';` or `return 444;` (nginx-specific: close the connection without a reply). Codes 301, 302, 303, 307, 308 take a URL.",
    "បញ្ឈប់ដំណើរការ ហើយឆ្លើយភ្លាមៗ៖ `return 301 https://example.com$request_uri;`, `return 200 'ok';` ឬ `return 444;` (ពិសេសរបស់ nginx៖ បិទការតភ្ជាប់ដោយមិនឆ្លើយ)។ កូដ 301, 302, 303, 307, 308 ទទួល URL។",
    ["301", "302", "303", "307", "308", "403", "404", "410", "444", "503"],
  ],
  rewrite: [
    "Rewrites the URI with a regular expression: `rewrite ^/old/(.*)$ /new/$1 permanent;`. Flags: `last` (restart location search), `break` (stop, stay in this location), `redirect` (302), `permanent` (301). Prefer `return 301` when no regex capture is needed.",
    "សរសេរ URI ឡើងវិញដោយ regular expression៖ `rewrite ^/old/(.*)$ /new/$1 permanent;`។ flag៖ `last` (ចាប់ផ្ដើមស្វែងរក location ឡើងវិញ), `break` (ឈប់ ហើយនៅក្នុង location នេះ), `redirect` (302), `permanent` (301)។ ចូលចិត្ត `return 301` ពេលមិនត្រូវការ regex capture។",
    ["last", "break", "redirect", "permanent"],
  ],
  set: [
    "Sets a variable (`set $backend http://127.0.0.1:3000;`). Variables set this way live for the request only.",
    "កំណត់អថេរ (`set $backend http://127.0.0.1:3000;`)។ អថេរដែលកំណត់ដូច្នេះមានតែក្នុងអំឡុងសំណើ។",
  ],
  if: [
    'Conditional configuration inside `server` or `location`. Only `return` and `rewrite ... last` are safe inside it ("if is evil"). Prefer `map` or `try_files`.',
    'ការកំណត់តាមលក្ខខណ្ឌក្នុង `server` ឬ `location`។ មានតែ `return` និង `rewrite ... last` ប៉ុណ្ណោះដែលសុវត្ថិភាពក្នុងវា ("if is evil")។ ចូលចិត្ត `map` ឬ `try_files`។',
  ],
  limit_except: [
    "Applies access rules to every HTTP method NOT listed. `limit_except GET { deny all; }` blocks all methods except GET (HEAD is included with GET).",
    "អនុវត្តច្បាប់ចូលប្រើលើគ្រប់ HTTP method ដែល មិន មានក្នុងបញ្ជី។ `limit_except GET { deny all; }` រារាំងគ្រប់ method លើកលែង GET (និង HEAD ដែលរួមបញ្ចូលដោយស្វ័យប្រវត្តិ)។",
  ],
  default_type: [
    "MIME type used when the file extension is not in `mime.types`. `application/octet-stream` makes browsers download unknown files instead of rendering them.",
    "ប្រភេទ MIME ដែលប្រើពេលកន្ទុយឯកសារមិនមានក្នុង `mime.types`។ `application/octet-stream` ធ្វើឲ្យ browser ទាញយកឯកសារមិនស្គាល់ជំនួសឲ្យបង្ហាញ។",
  ],
  // ----------------------------------------------------------------------------------------------- performance and limits
  sendfile: [
    "Copies files to the socket inside the kernel (`sendfile(2)`), skipping user space. Recommended `on` for static files.",
    "ចម្លងឯកសារទៅ socket ក្នុង kernel (`sendfile(2)`) ដោយរំលង user space។ ណែនាំ `on` សម្រាប់ឯកសារ static។",
    ["on", "off"],
  ],
  tcp_nopush: [
    "With `sendfile on`, sends the HTTP header and the start of the file in one packet (TCP_CORK/TCP_NOPUSH).",
    "ពេល `sendfile on` ផ្ញើ HTTP header និងដើមឯកសារក្នុង packet តែមួយ (TCP_CORK/TCP_NOPUSH)។",
    ["on", "off"],
  ],
  tcp_nodelay: [
    "Disables Nagle's algorithm on keep-alive connections so small responses are not delayed.",
    "បិទ Nagle's algorithm លើការតភ្ជាប់ keep-alive ដើម្បីកុំឲ្យការឆ្លើយតបតូចៗយឺត។",
    ["on", "off"],
  ],
  keepalive_timeout: [
    "How long an idle client connection stays open. The optional second value is sent in the `Keep-Alive: timeout=` header.",
    "រយៈពេលដែលការតភ្ជាប់អតិថិជនទំនេរនៅបើក។ តម្លៃទីពីរជាជម្រើសត្រូវបានផ្ញើក្នុង header `Keep-Alive: timeout=`។",
  ],
  keepalive_requests: [
    "Maximum requests served over one client connection before it is closed (1000 since 1.19.10, 100 before).",
    "ចំនួនសំណើអតិបរមាដែលបម្រើលើការតភ្ជាប់អតិថិជនមួយមុនពេលបិទ (1000 ចាប់ពី 1.19.10, 100 មុននេះ)។",
  ],
  client_max_body_size: [
    "Largest accepted request body (checked against `Content-Length`). Larger requests get `413 Request Entity Too Large`. `0` turns the check off, which is unsafe on public endpoints.",
    "ទំហំ body សំណើធំបំផុតដែលទទួល (ពិនិត្យនឹង `Content-Length`)។ សំណើធំជាងនេះទទួល `413 Request Entity Too Large`។ `0` បិទការពិនិត្យ ដែលមិនសុវត្ថិភាពលើ endpoint សាធារណៈ។",
    ["1m", "10m", "100k", "0 (unlimited)"],
  ],
  client_body_timeout: [
    "Maximum time between two reads of the request body. On expiry nginx answers `408`. Lower values help against slow-body (slowloris-style) clients.",
    "រយៈពេលអតិបរមារវាងការអាន body សំណើពីរដង។ ពេលផុតកំណត់ nginx ឆ្លើយ `408`។ តម្លៃទាបជួយប្រឆាំង client body យឺត (បែប slowloris)។",
  ],
  client_header_timeout: [
    "Maximum time to receive the full request header. On expiry nginx answers `408`.",
    "រយៈពេលអតិបរមាដើម្បីទទួល header សំណើពេញលេញ។ ពេលផុតកំណត់ nginx ឆ្លើយ `408`។",
  ],
  client_body_buffer_size: [
    "Buffer for the request body in memory; bigger bodies are written to a temporary file.",
    "buffer សម្រាប់ body សំណើក្នុងអង្គចងចាំ; body ធំជាងនេះត្រូវបានសរសេរទៅឯកសារបណ្ដោះអាសន្ន។",
  ],
  client_header_buffer_size: [
    "Buffer for the request header. Raise it when long cookies cause `400 Request Header Or Cookie Too Large`.",
    "buffer សម្រាប់ header សំណើ។ បង្កើនវាពេល cookie វែងបង្កឲ្យមាន `400 Request Header Or Cookie Too Large`។",
  ],
  large_client_header_buffers: [
    "Number and size of buffers for large headers: `large_client_header_buffers 4 8k;`. A request line or header longer than one buffer gets `414` or `400`.",
    "ចំនួននិងទំហំ buffer សម្រាប់ header ធំ៖ `large_client_header_buffers 4 8k;`។ បន្ទាត់សំណើ ឬ header វែងជាង buffer មួយទទួល `414` ឬ `400`។",
  ],
  send_timeout: [
    "Maximum time between two writes to a client. A slow reader that stalls longer is disconnected.",
    "រយៈពេលអតិបរមារវាងការសរសេរទៅអតិថិជនពីរដង។ អ្នកអានយឺតដែលស្ទះយូរជាងនេះត្រូវបានផ្ដាច់។",
  ],
  server_tokens: [
    "Controls the nginx version in the `Server` header and on error pages. `off` shows only `nginx`; `build` shows the build name; NGINX Plus also accepts a string.",
    "គ្រប់គ្រងកំណែ nginx ក្នុង header `Server` និងទំព័រកំហុស។ `off` បង្ហាញតែ `nginx`; `build` បង្ហាញឈ្មោះ build; NGINX Plus ទទួលខ្សែអក្សរផងដែរ។",
    ["on", "off", "build"],
  ],
  server_names_hash_bucket_size: [
    "Bucket size of the server-name hash table. nginx asks to raise it (to 64 or 128) when you list long or many names.",
    "ទំហំ bucket នៃតារាង hash ឈ្មោះម៉ាស៊ីនមេ។ nginx សុំឲ្យបង្កើន (ទៅ 64 ឬ 128) ពេលអ្នកដាក់ឈ្មោះវែងឬច្រើន។",
  ],
  resolver: [
    "DNS servers nginx uses to resolve names at run time (variables in `proxy_pass`, OCSP stapling). Without it, a hostname in `proxy_pass` is resolved once at start. `valid=30s` overrides the TTL.",
    "ម៉ាស៊ីនមេ DNS ដែល nginx ប្រើដើម្បីដោះស្រាយឈ្មោះពេលដំណើរការ (អថេរក្នុង `proxy_pass`, OCSP stapling)។ បើគ្មានវា hostname ក្នុង `proxy_pass` ត្រូវបានដោះស្រាយតែម្ដងពេលចាប់ផ្ដើម។ `valid=30s` ជំនួស TTL។",
  ],
  log_not_found: [
    "Whether a missing file is written to `error_log` as an error. Set `off` for `favicon.ico` and `robots.txt` to keep logs clean.",
    "ថាតើឯកសារដែលបាត់ត្រូវសរសេរទៅ `error_log` ជាកំហុសឬទេ។ កំណត់ `off` សម្រាប់ `favicon.ico` និង `robots.txt` ដើម្បីរក្សា log ស្អាត។",
    ["on", "off"],
  ],
  merge_slashes: [
    "Collapses repeated slashes in the URI (`//a///b` becomes `/a/b`) before matching locations. Turn off only when a URL part is a base64 value or similar.",
    "បង្រួម slash ដដែលៗក្នុង URI (`//a///b` ក្លាយជា `/a/b`) មុនផ្គូផ្គង location។ បិទតែពេលផ្នែកមួយនៃ URL ជាតម្លៃ base64 ឬស្រដៀងគ្នា។",
    ["on", "off"],
  ],
  underscores_in_headers: [
    "Whether request header names with underscores are accepted. Off by default because many backends confuse `X_Forwarded_For` with `X-Forwarded-For` (header spoofing).",
    "ថាតើឈ្មោះ header សំណើដែលមាន underscore ត្រូវបានទទួលឬទេ។ បិទតាមលំនាំដើម ព្រោះ backend ច្រើនច្រឡំ `X_Forwarded_For` នឹង `X-Forwarded-For` (header spoofing)។",
    ["on", "off"],
  ],
  ignore_invalid_headers: [
    "Drops request headers whose names are invalid. Keep it `on`.",
    "បោះបង់ header សំណើដែលឈ្មោះមិនត្រឹមត្រូវ។ រក្សា `on`។",
    ["on", "off"],
  ],
  disable_symlinks: [
    "Refuses to serve files reached through symbolic links: `on` (any link in the path), `if_not_owner` (only if link owner differs from target owner).",
    "បដិសេធបម្រើឯកសារដែលចូលតាម symbolic link៖ `on` (link ណាមួយក្នុងផ្លូវ), `if_not_owner` (តែពេលម្ចាស់ link ខុសពីម្ចាស់គោលដៅ)។",
    ["off", "on", "if_not_owner"],
  ],
  limit_rate: [
    "Caps the response speed per connection (bytes per second, `k`/`m` suffix). `0` is unlimited. Use it for download throttling, not for protecting against abuse.",
    "កំណត់ល្បឿនឆ្លើយតបក្នុងមួយការតភ្ជាប់ (byte ក្នុងមួយវិនាទី, បច្ច័យ `k`/`m`)។ `0` គឺគ្មានកំណត់។ ប្រើសម្រាប់បន្ថយល្បឿនទាញយក មិនមែនសម្រាប់ការពារការរំលោភ។",
  ],
  expires: [
    "Sets `Expires` and `Cache-Control: max-age`. `30d`, `max` (10 years), `epoch`, `off`, or `@22h30m` for a daily time. Negative values give `no-cache`.",
    "កំណត់ `Expires` និង `Cache-Control: max-age`។ `30d`, `max` (១០ឆ្នាំ), `epoch`, `off` ឬ `@22h30m` សម្រាប់ម៉ោងប្រចាំថ្ងៃ។ តម្លៃអវិជ្ជមានផ្ដល់ `no-cache`។",
  ],
  add_header: [
    "Adds a response header. Without `always` it is only added for 200, 201, 204, 206, 301, 302, 303, 304, 307, 308. IMPORTANT: add_header directives are inherited only if the current level defines none; one `add_header` in a `location` drops all the ones from `server`.",
    "បន្ថែម header ឆ្លើយតប។ បើគ្មាន `always` វាត្រូវបានបន្ថែមតែសម្រាប់ 200, 201, 204, 206, 301, 302, 303, 304, 307, 308។ សំខាន់៖ add_header ត្រូវបានទទួលមរតកតែពេលកម្រិតបច្ចុប្បន្នមិនកំណត់អ្វីសោះ; `add_header` មួយក្នុង `location` បោះបង់ទាំងអស់ពី `server`។",
  ],
  log_format: [
    "Defines a named access-log format from variables: `log_format main '$remote_addr - $request $status';`. Use `escape=json` for JSON logs.",
    "កំណត់ទ្រង់ទ្រាយ access log ដែលមានឈ្មោះពីអថេរ៖ `log_format main '$remote_addr - $request $status';`។ ប្រើ `escape=json` សម្រាប់ log JSON។",
  ],
  access_log: [
    "Access log path, format name and optional buffering (`buffer=32k flush=5s`), or `off`. A log in a `location` replaces the one from `server`.",
    "ផ្លូវ access log, ឈ្មោះទ្រង់ទ្រាយ និង buffering ជាជម្រើស (`buffer=32k flush=5s`) ឬ `off`។ log ក្នុង `location` ជំនួស log ពី `server`។",
  ],
  "stream:access_log": [
    "Access log of a stream server; it needs a stream-level `log_format` because the HTTP formats do not exist there.",
    "access log របស់ម៉ាស៊ីនមេ stream; វាត្រូវការ `log_format` កម្រិត stream ព្រោះទ្រង់ទ្រាយ HTTP មិនមានទីនោះ។",
  ],
  gzip: [
    "Compresses responses on the fly with gzip for clients that send `Accept-Encoding: gzip`. Pair it with `gzip_types` (text/html is always compressed), `gzip_comp_level 5` and `gzip_vary on`. Do not compress images or archives: they are already compressed.",
    "បង្ហាប់ការឆ្លើយតបភ្លាមៗដោយ gzip សម្រាប់អតិថិជនដែលផ្ញើ `Accept-Encoding: gzip`។ ប្រើជាមួយ `gzip_types` (text/html តែងតែបង្ហាប់) `gzip_comp_level 5` និង `gzip_vary on`។ កុំបង្ហាប់រូបភាព ឬ archive ព្រោះវាបានបង្ហាប់រួច។",
    ["on", "off"],
  ],
  // ----------------------------------------------------------------------------------------------- access control
  allow: [
    "Allows an IPv4/IPv6 address, CIDR network or `all`. Rules are checked in order; the first match wins, so put `allow` entries before the final `deny all;`.",
    "អនុញ្ញាតអាសយដ្ឋាន IPv4/IPv6, បណ្ដាញ CIDR ឬ `all`។ ច្បាប់ត្រូវបានពិនិត្យតាមលំដាប់; ការផ្គូផ្គងដំបូងឈ្នះ ដូច្នេះដាក់ `allow` មុន `deny all;` ចុងក្រោយ។",
    ["192.0.2.10", "10.0.0.0/8", "2001:db8::/32", "all", "unix:"],
  ],
  deny: [
    "Denies an address, CIDR network or `all` with `403 Forbidden`. `deny all;` as the last rule makes the list an allow-list.",
    "បដិសេធអាសយដ្ឋាន បណ្ដាញ CIDR ឬ `all` ដោយ `403 Forbidden`។ `deny all;` ជាច្បាប់ចុងក្រោយធ្វើឲ្យបញ្ជីជា allow-list។",
    ["192.0.2.10", "10.0.0.0/8", "2001:db8::/32", "all", "unix:"],
  ],
  "stream:allow": [
    "Stream (TCP/UDP) variant of `allow`: checked when the connection is accepted, before any data is read.",
    "កំណែ stream (TCP/UDP) នៃ `allow`៖ ពិនិត្យពេលទទួលការតភ្ជាប់ មុនអានទិន្នន័យណាមួយ។",
  ],
  "stream:deny": [
    "Stream (TCP/UDP) variant of `deny`: the connection is closed without a reply.",
    "កំណែ stream (TCP/UDP) នៃ `deny`៖ ការតភ្ជាប់ត្រូវបានបិទដោយមិនឆ្លើយ។",
  ],
  satisfy: [
    "How access rules combine: `all` (IP rules AND authentication must pass, default) or `any` (either is enough, e.g. office IPs skip the password).",
    "របៀបបញ្ចូលគ្នានៃច្បាប់ចូលប្រើ៖ `all` (ច្បាប់ IP និងការផ្ទៀងផ្ទាត់ត្រូវតែជាប់ទាំងពីរ, លំនាំដើម) ឬ `any` (មួយណាក៏បាន ឧ. IP ការិយាល័យរំលងពាក្យសម្ងាត់)។",
    ["all", "any"],
  ],
  auth_basic: [
    "Enables HTTP Basic authentication; the string is the realm shown in the browser prompt. `auth_basic off;` disables it for a sub-location.",
    "បើកការផ្ទៀងផ្ទាត់ HTTP Basic; ខ្សែអក្សរគឺ realm ដែលបង្ហាញក្នុងប្រអប់ browser។ `auth_basic off;` បិទវាសម្រាប់ location រង។",
  ],
  auth_basic_user_file: [
    "File with `user:hash` lines (bcrypt `$2y$`, `$apr1$` MD5, SHA-1 `{SHA}`, or crypt). Create it with `htpasswd -B -c file user`. Keep it outside the web root and readable by the nginx workers.",
    "ឯកសារដែលមានបន្ទាត់ `user:hash` (bcrypt `$2y$`, `$apr1$` MD5, SHA-1 `{SHA}` ឬ crypt)។ បង្កើតដោយ `htpasswd -B -c file user`។ រក្សាវានៅក្រៅ web root ហើយ worker nginx អានបាន។",
  ],
  limit_req_zone: [
    "Defines the shared memory zone that counts requests per key: `limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;`. `$binary_remote_addr` uses 4 bytes per IPv4 client, so `10m` holds about 160,000 states. Rate units: `r/s` or `r/m`.",
    "កំណត់ shared memory zone ដែលរាប់សំណើតាម key៖ `limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;`។ `$binary_remote_addr` ប្រើ 4 byte ក្នុងមួយ client IPv4 ដូច្នេះ `10m` ផ្ទុកបានប្រហែល 160,000 ស្ថានភាព។ ឯកតា rate៖ `r/s` ឬ `r/m`។",
  ],
  limit_req: [
    "Applies a zone: `limit_req zone=api burst=20 nodelay;`. `burst` is the queue of excess requests; with `nodelay` the burst is served at once and the slots refill at the rate; `delay=N` serves the first N at once and delays the rest. Excess requests get the `limit_req_status` code.",
    "អនុវត្ត zone មួយ៖ `limit_req zone=api burst=20 nodelay;`។ `burst` គឺជាជួររង់ចាំនៃសំណើលើស; ជាមួយ `nodelay` burst ត្រូវបានបម្រើភ្លាមៗ ហើយ slot បំពេញតាម rate; `delay=N` បម្រើ N ដំបូងភ្លាមៗ ហើយពន្យារដែលនៅសល់។ សំណើលើសទទួលកូដ `limit_req_status`។",
  ],
  limit_req_status: [
    "Status returned to rejected requests. Use `429 Too Many Requests` for APIs; the default `503` looks like an outage.",
    "status ដែលត្រឡប់ទៅសំណើដែលត្រូវបានបដិសេធ។ ប្រើ `429 Too Many Requests` សម្រាប់ API; `503` លំនាំដើមមើលទៅដូចជាម៉ាស៊ីនមេដួល។",
    ["429", "503", "any 400-599"],
  ],
  limit_req_log_level: [
    "Log level for rejected requests; delayed requests are logged one level lower.",
    "កម្រិត log សម្រាប់សំណើដែលត្រូវបានបដិសេធ; សំណើដែលពន្យារត្រូវបាន log ទាបជាងមួយកម្រិត។",
    ["info", "notice", "warn", "error"],
  ],
  limit_req_dry_run: [
    "Counts and logs what would be rejected without rejecting anything. Use it to tune a new limit on live traffic.",
    "រាប់និង log អ្វីដែលនឹងត្រូវបានបដិសេធ ដោយមិនបដិសេធអ្វីសោះ។ ប្រើដើម្បីកែតម្រូវដែនកំណត់ថ្មីលើចរាចរណ៍ពិត។",
    ["on", "off"],
  ],
  limit_conn_zone: [
    "Shared memory zone that counts open connections per key: `limit_conn_zone $binary_remote_addr zone=perip:10m;`.",
    "shared memory zone ដែលរាប់ការតភ្ជាប់បើកតាម key៖ `limit_conn_zone $binary_remote_addr zone=perip:10m;`។",
  ],
  limit_conn: [
    "Maximum simultaneous connections per key for a zone: `limit_conn perip 20;`. Only connections whose request header has been read are counted. With HTTP/2 each stream counts.",
    "ចំនួនការតភ្ជាប់ព្រមគ្នាអតិបរមាក្នុងមួយ key សម្រាប់ zone៖ `limit_conn perip 20;`។ រាប់តែការតភ្ជាប់ដែល header សំណើត្រូវបានអានរួច។ ជាមួយ HTTP/2 ត្រូវរាប់ stream នីមួយៗ។",
  ],
  limit_conn_status: [
    "Status for rejected connections (`429` recommended, default `503`).",
    "status សម្រាប់ការតភ្ជាប់ដែលត្រូវបានបដិសេធ (ណែនាំ `429`, លំនាំដើម `503`)។",
    ["429", "503"],
  ],
  limit_conn_log_level: [
    "Log level for rejected connections.",
    "កម្រិត log សម្រាប់ការតភ្ជាប់ដែលត្រូវបានបដិសេធ។",
    ["info", "notice", "warn", "error"],
  ],
  limit_conn_dry_run: [
    "Dry-run mode for connection limits: log but do not reject.",
    "របៀប dry-run សម្រាប់ដែនកំណត់ការតភ្ជាប់៖ log ប៉ុន្តែមិនបដិសេធ។",
    ["on", "off"],
  ],
  set_real_ip_from: [
    "Trusted proxy address or CIDR whose forwarded client address nginx may believe. Repeat for every CDN/load balancer range. Never trust `0.0.0.0/0`: clients could spoof their IP.",
    "អាសយដ្ឋាន proxy ដែលទុកចិត្ត ឬ CIDR ដែល nginx អាចជឿអាសយដ្ឋានអតិថិជនដែលបញ្ជូនបន្ត។ ធ្វើម្ដងទៀតសម្រាប់ជួរ CDN/load balancer នីមួយៗ។ កុំទុកចិត្ត `0.0.0.0/0`៖ អតិថិជនអាចក្លែង IP។",
  ],
  real_ip_header: [
    "Header that carries the real client address: `X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`, or `proxy_protocol`.",
    "header ដែលផ្ទុកអាសយដ្ឋានអតិថិជនពិត៖ `X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP` ឬ `proxy_protocol`។",
    ["X-Real-IP", "X-Forwarded-For", "proxy_protocol", "CF-Connecting-IP"],
  ],
  real_ip_recursive: [
    "With `on`, trusted addresses in `X-Forwarded-For` are skipped from the right, so the last untrusted address becomes the client IP.",
    "ជាមួយ `on` អាសយដ្ឋានដែលទុកចិត្តក្នុង `X-Forwarded-For` ត្រូវបានរំលងពីខាងស្ដាំ ដូច្នេះអាសយដ្ឋានមិនទុកចិត្តចុងក្រោយក្លាយជា IP អតិថិជន។",
    ["on", "off"],
  ],
  valid_referers: [
    "Defines allowed `Referer` values and sets `$invalid_referer` to `1` for the rest. Values: `none` (no header), `blocked` (header present but stripped by a firewall, no `http://`), `server_names`, host names with `*` wildcards, and regex starting with `~`.",
    "កំណត់តម្លៃ `Referer` ដែលអនុញ្ញាត ហើយកំណត់ `$invalid_referer` ជា `1` សម្រាប់ដែលនៅសល់។ តម្លៃ៖ `none` (គ្មាន header), `blocked` (មាន header ប៉ុន្តែត្រូវបាន firewall លុប គ្មាន `http://`), `server_names`, ឈ្មោះ host ជាមួយ `*` wildcard និង regex ចាប់ផ្ដើមដោយ `~`។",
    ["none", "blocked", "server_names", "example.com", "*.example.com", "~\\.google\\."],
  ],
  map: [
    "Creates a variable from another one with a table: `map $http_user_agent $bad_bot { default 0; ~*curl 1; }`. Lookups are evaluated lazily, only when the new variable is used. Allowed only in `http`.",
    "បង្កើតអថេរពីអថេរមួយទៀតដោយតារាង៖ `map $http_user_agent $bad_bot { default 0; ~*curl 1; }`។ ការរកមើលត្រូវបានគណនាពេលត្រូវការ គឺតែពេលអថេរថ្មីត្រូវបានប្រើ។ អនុញ្ញាតតែក្នុង `http`។",
  ],
  geo: [
    "Creates a variable from the client address: `geo $internal { default 0; 10.0.0.0/8 1; }`. Good for allow-lists that several locations share.",
    "បង្កើតអថេរពីអាសយដ្ឋានអតិថិជន៖ `geo $internal { default 0; 10.0.0.0/8 1; }`។ ល្អសម្រាប់ allow-list ដែល location ច្រើនចែករំលែក។",
  ],
  // ----------------------------------------------------------------------------------------------- proxy
  proxy_pass: [
    "Sends the request to a backend: `http://127.0.0.1:3000`, `https://api.internal`, a unix socket (`http://unix:/run/app.sock:`) or an upstream name. Trailing slash matters: `proxy_pass http://app;` forwards the original URI, `proxy_pass http://app/;` replaces the matched location prefix by `/`.",
    "ផ្ញើសំណើទៅ backend៖ `http://127.0.0.1:3000`, `https://api.internal`, unix socket (`http://unix:/run/app.sock:`) ឬឈ្មោះ upstream។ slash ចុងមានសារៈសំខាន់៖ `proxy_pass http://app;` បញ្ជូន URI ដើម, `proxy_pass http://app/;` ជំនួស prefix របស់ location ដោយ `/`។",
  ],
  "stream:proxy_pass": [
    "Forwards the TCP/UDP connection to an address (`10.0.0.5:3306`), an upstream name or a variable. No URI part exists in stream.",
    "បញ្ជូនការតភ្ជាប់ TCP/UDP ទៅអាសយដ្ឋាន (`10.0.0.5:3306`) ឈ្មោះ upstream ឬអថេរ។ stream គ្មានផ្នែក URI ទេ។",
  ],
  proxy_set_header: [
    'Sets a header sent to the backend. Defaults: `Host $proxy_host`, `Connection close`. Typical set: `Host $host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $proxy_add_x_forwarded_for`, `X-Forwarded-Proto $scheme`. An empty value (`""`) removes the header. Inherited only if the level defines no `proxy_set_header`.',
    'កំណត់ header ដែលផ្ញើទៅ backend។ លំនាំដើម៖ `Host $proxy_host`, `Connection close`។ សំណុំធម្មតា៖ `Host $host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $proxy_add_x_forwarded_for`, `X-Forwarded-Proto $scheme`។ តម្លៃទទេ (`""`) លុប header។ ទទួលមរតកតែពេលកម្រិតមិនកំណត់ `proxy_set_header` ណាមួយ។',
  ],
  proxy_http_version: [
    "HTTP version towards the backend. Use `1.1` for keep-alive connections and WebSocket; the default `1.0` closes the connection after each request.",
    "កំណែ HTTP ទៅ backend។ ប្រើ `1.1` សម្រាប់ការតភ្ជាប់ keep-alive និង WebSocket; `1.0` លំនាំដើមបិទការតភ្ជាប់ក្រោយសំណើនីមួយៗ។",
    ["1.0", "1.1"],
  ],
  proxy_connect_timeout: [
    "Time allowed to establish the TCP connection to the backend (cannot exceed 75 seconds in practice). Keep it short (2-5s) so failover is quick.",
    "រយៈពេលអនុញ្ញាតដើម្បីបង្កើតការតភ្ជាប់ TCP ទៅ backend (មិនអាចលើស 75 វិនាទីជាក់ស្ដែង)។ រក្សាខ្លី (2-5s) ដើម្បីឲ្យ failover លឿន។",
  ],
  "stream:proxy_connect_timeout": ["Time allowed to connect to a stream backend.", "រយៈពេលអនុញ្ញាតដើម្បីតភ្ជាប់ទៅ backend stream។"],
  proxy_read_timeout: [
    "Maximum time between two successive reads from the backend (not the total response time). Raise it for slow reports and for WebSocket/SSE connections that stay idle.",
    "រយៈពេលអតិបរមារវាងការអានពី backend ពីរដងបន្តបន្ទាប់ (មិនមែនពេលវេលាឆ្លើយតបសរុបទេ)។ បង្កើនសម្រាប់របាយការណ៍យឺត និងការតភ្ជាប់ WebSocket/SSE ដែលទំនេរ។",
  ],
  proxy_send_timeout: [
    "Maximum time between two successive writes of the request to the backend.",
    "រយៈពេលអតិបរមារវាងការសរសេរសំណើទៅ backend ពីរដងបន្តបន្ទាប់។",
  ],
  proxy_timeout: [
    "Stream: idle time between two reads or writes before the connection is closed. Long values (hours) suit database or SSH proxying; short ones (seconds) suit UDP/DNS.",
    "Stream៖ ពេលទំនេររវាងការអាន ឬសរសេរពីរដងមុនបិទការតភ្ជាប់។ តម្លៃវែង (ម៉ោង) សមស្របសម្រាប់ proxy មូលដ្ឋានទិន្នន័យ ឬ SSH; តម្លៃខ្លី (វិនាទី) សមស្របសម្រាប់ UDP/DNS។",
  ],
  proxy_buffering: [
    "Buffers the backend response so slow clients do not hold backend connections. Turn it `off` for streaming (SSE, long polling) or when you need instant delivery.",
    "buffer ការឆ្លើយតបពី backend ដើម្បីកុំឲ្យអតិថិជនយឺតកាន់ការតភ្ជាប់ backend។ បិទ `off` សម្រាប់ streaming (SSE, long polling) ឬពេលត្រូវការបញ្ជូនភ្លាមៗ។",
    ["on", "off"],
  ],
  proxy_buffer_size: [
    "Buffer for the first part of the response (headers). Raise it (16k) when the backend sends big cookies or headers and you see `upstream sent too big header`.",
    "buffer សម្រាប់ផ្នែកដំបូងនៃការឆ្លើយតប (header)។ បង្កើន (16k) ពេល backend ផ្ញើ cookie ឬ header ធំ ហើយឃើញ `upstream sent too big header`។",
  ],
  proxy_buffers: [
    "Number and size of buffers for the rest of the response: `proxy_buffers 8 16k;`.",
    "ចំនួននិងទំហំ buffer សម្រាប់ការឆ្លើយតបដែលនៅសល់៖ `proxy_buffers 8 16k;`។",
  ],
  proxy_busy_buffers_size: [
    "Limit of buffers that may be busy sending to the client while the response is still being read. Must be smaller than the total of buffers minus one.",
    "ដែនកំណត់ buffer ដែលអាចរវល់ផ្ញើទៅអតិថិជន ខណៈការឆ្លើយតបនៅតែកំពុងអាន។ ត្រូវតូចជាងផលបូក buffer ដកមួយ។",
  ],
  proxy_request_buffering: [
    "Reads the whole request body before contacting the backend. `off` streams uploads to the backend at once (needs HTTP/1.1 towards the backend and disables retries of the request).",
    "អានពេញ body សំណើមុនទាក់ទង backend។ `off` បញ្ជូន upload ទៅ backend ភ្លាមៗ (ត្រូវការ HTTP/1.1 ទៅ backend ហើយបិទការសាកល្បងសំណើឡើងវិញ)។",
    ["on", "off"],
  ],
  proxy_redirect: [
    "Rewrites `Location` and `Refresh` headers from the backend. Default rewrites `http://backend/...` to the proxy's own URL; `off` leaves them untouched.",
    "សរសេរឡើងវិញ header `Location` និង `Refresh` ពី backend។ លំនាំដើមសរសេរ `http://backend/...` ទៅជា URL របស់ proxy; `off` ទុកវាដដែល។",
  ],
  proxy_hide_header: [
    "Stops a backend header (for example `X-Powered-By`) from reaching the client.",
    "រារាំង header របស់ backend (ឧទាហរណ៍ `X-Powered-By`) មិនឲ្យដល់អតិថិជន។",
  ],
  proxy_next_upstream: [
    "Conditions that make nginx try the next backend: `error`, `timeout`, `invalid_header`, `http_500`, `http_502`, `http_503`, `http_504`, `http_403`, `http_404`, `http_429`, `non_idempotent`, `off`. POST/LOCK/PATCH are not retried unless `non_idempotent` is listed.",
    "លក្ខខណ្ឌដែលធ្វើឲ្យ nginx សាកល្បង backend បន្ទាប់៖ `error`, `timeout`, `invalid_header`, `http_500`, `http_502`, `http_503`, `http_504`, `http_403`, `http_404`, `http_429`, `non_idempotent`, `off`។ POST/LOCK/PATCH មិនត្រូវបានសាកល្បងឡើងវិញទេ លើកលែងតែមាន `non_idempotent`។",
    [
      "error",
      "timeout",
      "invalid_header",
      "http_500",
      "http_502",
      "http_503",
      "http_504",
      "http_403",
      "http_404",
      "http_429",
      "non_idempotent",
      "off",
    ],
  ],
  "stream:proxy_next_upstream": [
    "Stream: try the next backend when connecting fails or times out.",
    "Stream៖ សាកល្បង backend បន្ទាប់ពេលការតភ្ជាប់បរាជ័យ ឬផុតកំណត់។",
    ["on", "off"],
  ],
  proxy_next_upstream_tries: [
    "Maximum number of backends tried for one request, the first included. `0` means no limit.",
    "ចំនួន backend អតិបរមាដែលសាកល្បងសម្រាប់សំណើមួយ រួមទាំងដំបូង។ `0` មានន័យថាគ្មានដែនកំណត់។",
  ],
  proxy_next_upstream_timeout: [
    "Total time allowed for trying next backends. `0` means no limit.",
    "ពេលវេលាសរុបដែលអនុញ្ញាតសម្រាប់សាកល្បង backend បន្ទាប់។ `0` មានន័យថាគ្មានដែនកំណត់។",
  ],
  proxy_intercept_errors: [
    "Lets `error_page` handle backend responses with status 300 and above, so you can show your own error pages.",
    "ឲ្យ `error_page` គ្រប់គ្រងការឆ្លើយតបរបស់ backend ដែលមាន status ពី 300 ឡើងទៅ ដើម្បីបង្ហាញទំព័រកំហុសផ្ទាល់ខ្លួន។",
    ["on", "off"],
  ],
  proxy_ssl_server_name: [
    "Sends SNI (the host name) to an HTTPS backend. Required by backends behind a shared IP or a CDN, otherwise the handshake fails or returns the wrong certificate.",
    "ផ្ញើ SNI (ឈ្មោះ host) ទៅ backend HTTPS។ ត្រូវការសម្រាប់ backend ក្រោម IP រួម ឬ CDN បើមិនដូច្នេះទេ handshake បរាជ័យ ឬត្រឡប់ certificate ខុស។",
    ["on", "off"],
  ],
  proxy_ssl_verify: [
    "Verifies the backend's certificate against `proxy_ssl_trusted_certificate`. nginx does NOT verify HTTPS backends by default, which allows man-in-the-middle on the internal network.",
    "ផ្ទៀងផ្ទាត់ certificate របស់ backend នឹង `proxy_ssl_trusted_certificate`។ nginx មិនផ្ទៀងផ្ទាត់ backend HTTPS តាមលំនាំដើមទេ ដែលអនុញ្ញាតឲ្យមាន man-in-the-middle លើបណ្ដាញខាងក្នុង។",
    ["on", "off"],
  ],
  proxy_ssl_trusted_certificate: [
    "PEM bundle of CA certificates used to verify the backend certificate.",
    "ឯកសារ PEM នៃ CA certificate ដែលប្រើផ្ទៀងផ្ទាត់ certificate របស់ backend។",
  ],
  proxy_protocol: [
    "Stream: sends the PROXY protocol header (client address) to the backend so it can see the real client IP. The backend must be configured to expect it.",
    "Stream៖ ផ្ញើ PROXY protocol header (អាសយដ្ឋានអតិថិជន) ទៅ backend ដើម្បីឲ្យវាឃើញ IP អតិថិជនពិត។ backend ត្រូវតែកំណត់ឲ្យរំពឹងវា។",
    ["on", "off"],
  ],
  proxy_responses: [
    "UDP: number of datagrams expected back for each request datagram. `1` for DNS lets nginx close the session right after the answer; `0` means no reply is expected (syslog).",
    "UDP៖ ចំនួន datagram ដែលរំពឹងត្រឡប់មកវិញសម្រាប់ datagram សំណើនីមួយៗ។ `1` សម្រាប់ DNS ឲ្យ nginx បិទ session ភ្លាមក្រោយចម្លើយ; `0` មានន័យថាមិនរំពឹងចម្លើយ (syslog)។",
  ],
  proxy_requests: [
    "UDP: number of client datagrams after which the session ends and a new one starts, so load balancing can pick another server.",
    "UDP៖ ចំនួន datagram របស់អតិថិជនដែលក្រោយនោះ session បញ្ចប់ ហើយ session ថ្មីចាប់ផ្ដើម ដើម្បីឲ្យ load balancing ជ្រើសម៉ាស៊ីនមេផ្សេង។",
  ],
  proxy_cache_path: [
    "Defines a response cache on disk: directory, `levels=1:2` (subdirectory layout), `keys_zone=name:10m` (shared memory for keys, about 8,000 keys per MB), `max_size`, `inactive` (remove entries not used for this long) and `use_temp_path=off`. Allowed only in `http`.",
    "កំណត់ cache ការឆ្លើយតបលើថាស៖ ថត `levels=1:2` (ប្លង់ថតរង) `keys_zone=name:10m` (shared memory សម្រាប់ key ប្រហែល 8,000 key ក្នុង 1MB) `max_size` `inactive` (លុបធាតុដែលមិនបានប្រើយូរប៉ុណ្ណេះ) និង `use_temp_path=off`។ អនុញ្ញាតតែក្នុង `http`។",
  ],
  proxy_cache: [
    "Turns caching on for a location by naming the `keys_zone` of a `proxy_cache_path`; `off` disables it. Responses with `Set-Cookie`, `Cache-Control: private/no-store` or `Vary: *` are not cached unless ignored.",
    "បើក cache សម្រាប់ location ដោយដាក់ឈ្មោះ `keys_zone` នៃ `proxy_cache_path`; `off` បិទវា។ ការឆ្លើយតបដែលមាន `Set-Cookie`, `Cache-Control: private/no-store` ឬ `Vary: *` មិនត្រូវបាន cache ទេ លុះត្រាតែត្រូវបានមិនអើពើ។",
  ],
  proxy_cache_valid: [
    "How long responses of given status codes stay fresh: `proxy_cache_valid 200 301 10m;` and `proxy_cache_valid any 1m;`. Without a code only 200, 301 and 302 are cached. Needed when the backend sends no `Cache-Control`/`Expires`.",
    "រយៈពេលដែលការឆ្លើយតបនៃកូដ status ដែលបានផ្ដល់នៅថ្មី៖ `proxy_cache_valid 200 301 10m;` និង `proxy_cache_valid any 1m;`។ បើគ្មានកូដ មានតែ 200, 301 និង 302 ត្រូវបាន cache។ ត្រូវការពេល backend មិនផ្ញើ `Cache-Control`/`Expires`។",
  ],
  proxy_cache_use_stale: [
    "Serves an expired cached response when the backend fails or is being refreshed: `error`, `timeout`, `invalid_header`, `updating`, `http_500`, `http_502`, `http_503`, `http_504`... Keeps a site up during an outage.",
    "បម្រើការឆ្លើយតបដែលបាន cache ហួសកំណត់ ពេល backend បរាជ័យ ឬកំពុងធ្វើឲ្យថ្មី៖ `error`, `timeout`, `invalid_header`, `updating`, `http_500`, `http_502`, `http_503`, `http_504`...។ រក្សាគេហទំព័រឲ្យនៅរស់ពេលដាច់។",
    ["error", "timeout", "invalid_header", "updating", "http_500", "http_502", "http_503", "http_504", "off"],
  ],
  auth_request: [
    "Authorises each request with a subrequest to a URI: a 2xx answer lets it through, 401 or 403 is returned to the client, anything else is a 500. Needs `--with-http_auth_request_module`.",
    "ផ្ដល់សិទ្ធិសំណើនីមួយៗដោយ subrequest ទៅ URI មួយ៖ ចម្លើយ 2xx អនុញ្ញាតឲ្យឆ្លងកាត់ 401 ឬ 403 ត្រូវបានត្រឡប់ទៅអតិថិជន ផ្សេងទៀតគឺ 500។ ត្រូវការ `--with-http_auth_request_module`។",
    ["off", "/auth-uri"],
  ],
  proxy_pass_request_body: [
    'Whether the request body is sent to the backend. `off` is used for `auth_request` subrequests together with `proxy_set_header Content-Length ""`.',
    'ថាតើ body សំណើត្រូវផ្ញើទៅ backend ឬអត់។ `off` ត្រូវបានប្រើសម្រាប់ subrequest `auth_request` ជាមួយ `proxy_set_header Content-Length ""`។',
    ["on", "off"],
  ],
  stream: [
    "Top-level block for TCP/UDP proxying, beside `http`. It has its own `server`, `upstream`, `map`, `log_format` and variables; HTTP directives do not work inside it.",
    "ប្លុកកម្រិតកំពូលសម្រាប់ TCP/UDP proxy ក្បែរ `http`។ វាមាន `server`, `upstream`, `map`, `log_format` និងអថេរផ្ទាល់ខ្លួន; directive HTTP មិនដំណើរការក្នុងវាទេ។",
  ],
  break: [
    "Stops processing the current set of rewrite directives; the request continues in the current location (unlike `last`, which searches for a new location).",
    "បញ្ឈប់ដំណើរការសំណុំ directive rewrite បច្ចុប្បន្ន; សំណើបន្តក្នុង location បច្ចុប្បន្ន (មិនដូច `last` ដែលស្វែងរក location ថ្មី)។",
  ],
  rewrite_log: [
    "Writes every rewrite step to `error_log` at `notice` level. Use it only while debugging.",
    "សរសេរគ្រប់ជំហាន rewrite ទៅ `error_log` នៅកម្រិត `notice`។ ប្រើតែពេល debug។",
    ["on", "off"],
  ],
  more_set_headers: [
    'headers-more module: sets, replaces or removes response headers regardless of status, for example `more_set_headers "Server: web";`. Unlike `add_header` it replaces existing headers and is not lost by location-level inheritance rules.',
    'module headers-more៖ កំណត់ ជំនួស ឬលុប header ឆ្លើយតប ដោយមិនគិត status ឧទាហរណ៍ `more_set_headers "Server: web";`។ មិនដូច `add_header` វាជំនួស header ដែលមានស្រាប់ ហើយមិនបាត់ដោយច្បាប់មរតកកម្រិត location។',
  ],
  reset_timedout_connection: [
    "Sends a TCP reset when a client connection times out, freeing the socket immediately instead of leaving it in FIN_WAIT. Good against slow clients.",
    "ផ្ញើ TCP reset ពេលការតភ្ជាប់អតិថិជនផុតកំណត់ ដោយដោះលែង socket ភ្លាមៗ ជំនួសឲ្យទុកក្នុង FIN_WAIT។ ល្អប្រឆាំងអតិថិជនយឺត។",
    ["on", "off"],
  ],
  limit_rate_after: [
    "Starts `limit_rate` only after this many bytes were sent, so small pages stay fast and large downloads are throttled.",
    "ចាប់ផ្ដើម `limit_rate` តែបន្ទាប់ពីផ្ញើ byte ប៉ុណ្ណេះ ដូច្នេះទំព័រតូចនៅលឿន ហើយការទាញយកធំត្រូវបានបន្ថយល្បឿន។",
  ],
  ssl_ocsp: [
    "Verifies client certificates against OCSP (`on` all, `leaf` only the client certificate). Needs `resolver` and an OCSP URL in the certificates.",
    "ផ្ទៀងផ្ទាត់ certificate អតិថិជននឹង OCSP (`on` ទាំងអស់ `leaf` តែ certificate អតិថិជន)។ ត្រូវការ `resolver` និង URL OCSP ក្នុង certificate។",
    ["off", "on", "leaf"],
  ],
  resolver_timeout: ["Timeout of a DNS lookup made through `resolver`.", "timeout នៃការរក DNS តាមរយៈ `resolver`។"],
  proxy_cookie_flags: [
    "Adds or removes flags on `Set-Cookie` headers from the backend: `proxy_cookie_flags ~ secure httponly samesite=lax;` (regex `~` matches every cookie) or a cookie name; `nosecure`, `nohttponly`, `nosamesite` remove a flag.",
    "បន្ថែម ឬដក flag លើ header `Set-Cookie` ពី backend៖ `proxy_cookie_flags ~ secure httponly samesite=lax;` (regex `~` ត្រូវ cookie ទាំងអស់) ឬឈ្មោះ cookie; `nosecure`, `nohttponly`, `nosamesite` ដក flag។",
    ["off", "secure", "nosecure", "httponly", "nohttponly", "samesite=strict", "samesite=lax", "samesite=none", "nosamesite"],
  ],
  proxy_cookie_domain: [
    "Rewrites the `Domain` attribute of cookies set by the backend, for example from an internal host name to the public one.",
    "សរសេរគុណលក្ខណៈ `Domain` នៃ cookie ដែល backend កំណត់ឡើងវិញ ឧទាហរណ៍ពីឈ្មោះ host ខាងក្នុងទៅឈ្មោះសាធារណៈ។",
  ],
  proxy_cookie_path: [
    "Rewrites the `Path` attribute of cookies set by the backend, useful when the app is mounted under a different URL prefix.",
    "សរសេរគុណលក្ខណៈ `Path` នៃ cookie ដែល backend កំណត់ឡើងវិញ មានប្រយោជន៍ពេលកម្មវិធីត្រូវបាន mount ក្រោម prefix URL ផ្សេង។",
  ],
  fastcgi_hide_header: [
    "Stops a header from the FastCGI backend (for example `X-Powered-By` from PHP) from reaching the client.",
    "បញ្ឈប់ header ពី backend FastCGI (ឧទាហរណ៍ `X-Powered-By` ពី PHP) មិនឲ្យដល់អតិថិជន។",
  ],
  // ----------------------------------------------------------------------------------------------- upstream
  upstream: [
    "Defines a named group of backend servers used by `proxy_pass http://name;`. Needs `server` entries; balancing method, `keepalive` and `zone` go inside.",
    "កំណត់ក្រុមមានឈ្មោះនៃម៉ាស៊ីនមេ backend ដែល `proxy_pass http://name;` ប្រើ។ ត្រូវការ `server` entry; វិធី balancing, `keepalive` និង `zone` នៅខាងក្នុង។",
  ],
  "upstream:server": [
    "A backend in an upstream: address plus parameters `weight=N`, `max_fails=N`, `fail_timeout=T`, `max_conns=N`, `backup` (only used when the others are down), `down` (taken out manually), `resolve` (Plus/1.27.3+), `slow_start=T` (Plus).",
    "backend មួយក្នុង upstream៖ អាសយដ្ឋានបូកប៉ារ៉ាម៉ែត្រ `weight=N`, `max_fails=N`, `fail_timeout=T`, `max_conns=N`, `backup` (ប្រើតែពេលអ្នកផ្សេងខូច), `down` (ដកចេញដោយដៃ), `resolve` (Plus/1.27.3+), `slow_start=T` (Plus)។",
    ["host:port weight=3", "max_fails=3 fail_timeout=30s", "backup", "down", "max_conns=100"],
  ],
  zone: [
    "Puts the upstream group in shared memory so all workers share server state (failure counters, connection counts); also required for dynamic changes in Plus.",
    "ដាក់ក្រុម upstream ក្នុង shared memory ដើម្បីឲ្យ worker ទាំងអស់ចែករំលែកស្ថានភាពម៉ាស៊ីនមេ (ចំនួនបរាជ័យ ចំនួនការតភ្ជាប់); ក៏ត្រូវការសម្រាប់ការផ្លាស់ប្ដូរថាមវន្តក្នុង Plus។",
  ],
  least_conn: [
    "Sends each request to the server with the fewest active connections (weighted). Best when request durations vary widely.",
    "ផ្ញើសំណើនីមួយៗទៅម៉ាស៊ីនមេដែលមានការតភ្ជាប់សកម្មតិចបំផុត (មានទម្ងន់)។ ល្អបំផុតពេលរយៈពេលសំណើខុសគ្នាច្រើន។",
  ],
  ip_hash: [
    "Pins a client to one server by hashing the first three octets of its IPv4 address (whole IPv6 address). Simple stickiness; clients behind one NAT share a server.",
    "ភ្ជាប់អតិថិជនទៅម៉ាស៊ីនមេមួយដោយ hash octet បីដំបូងនៃ IPv4 (ពេញ IPv6)។ stickiness សាមញ្ញ; អតិថិជនក្រោម NAT មួយចែករំលែកម៉ាស៊ីនមេតែមួយ។",
  ],
  hash: [
    "Chooses the server by a hash of a key: `hash $request_uri consistent;`. `consistent` (ketama) moves only a few keys when servers change; use it in front of caches.",
    "ជ្រើសម៉ាស៊ីនមេដោយ hash នៃ key៖ `hash $request_uri consistent;`។ `consistent` (ketama) រំកិលតែ key ខ្លះពេលម៉ាស៊ីនមេប្ដូរ; ប្រើវាមុខ cache។",
  ],
  random: [
    "Picks a server at random (weighted). `random two least_conn;` picks two and keeps the one with fewer connections, which scales well with many load balancers.",
    "ជ្រើសម៉ាស៊ីនមេដោយចៃដន្យ (មានទម្ងន់)។ `random two least_conn;` ជ្រើសពីរ ហើយរក្សាមួយដែលមានការតភ្ជាប់តិចជាង ដែលពង្រីកបានល្អជាមួយ load balancer ច្រើន។",
  ],
  keepalive: [
    'Upstream: number of idle keep-alive connections to backends cached per worker. Needs `proxy_http_version 1.1;` and `proxy_set_header Connection "";` in the location. Saves a TCP (and TLS) handshake per request.',
    'Upstream៖ ចំនួនការតភ្ជាប់ keep-alive ទំនេរទៅ backend ដែលទុកក្នុងមួយ worker។ ត្រូវការ `proxy_http_version 1.1;` និង `proxy_set_header Connection "";` ក្នុង location។ សន្សំ handshake TCP (និង TLS) មួយក្នុងមួយសំណើ។',
  ],
  least_time: [
    "NGINX Plus: sends to the server with the lowest average response time and fewest connections (`header` or `last_byte`).",
    "NGINX Plus៖ ផ្ញើទៅម៉ាស៊ីនមេដែលមានពេលឆ្លើយតបមធ្យមទាបបំផុត និងការតភ្ជាប់តិចបំផុត (`header` ឬ `last_byte`)។",
    ["header", "last_byte"],
  ],
  sticky: [
    "NGINX Plus: cookie, route or learn based session persistence. Open Source has only `ip_hash` and `hash $cookie_name consistent`.",
    "NGINX Plus៖ session persistence តាម cookie, route ឬ learn។ Open Source មានតែ `ip_hash` និង `hash $cookie_name consistent`។",
  ],
  // ----------------------------------------------------------------------------------------------- fastcgi and grpc
  fastcgi_pass: [
    "Sends the request to a FastCGI server such as PHP-FPM: `unix:/run/php/php8.3-fpm.sock` or `127.0.0.1:9000`.",
    "ផ្ញើសំណើទៅម៉ាស៊ីនមេ FastCGI ដូចជា PHP-FPM៖ `unix:/run/php/php8.3-fpm.sock` ឬ `127.0.0.1:9000`។",
  ],
  fastcgi_param: [
    "Sets a FastCGI parameter. PHP needs at least `SCRIPT_FILENAME $document_root$fastcgi_script_name;`; `include fastcgi_params;` or `snippets/fastcgi-php.conf` supplies the rest.",
    "កំណត់ប៉ារ៉ាម៉ែត្រ FastCGI។ PHP ត្រូវការយ៉ាងតិច `SCRIPT_FILENAME $document_root$fastcgi_script_name;`; `include fastcgi_params;` ឬ `snippets/fastcgi-php.conf` ផ្ដល់ដែលនៅសល់។",
  ],
  fastcgi_split_path_info: [
    "Splits `$fastcgi_script_name` and `$fastcgi_path_info` with a regex: `^(.+\\.php)(/.*)$`. Pair it with `try_files $fastcgi_script_name =404;` to stop PHP being executed from uploaded files.",
    "បំបែក `$fastcgi_script_name` និង `$fastcgi_path_info` ដោយ regex៖ `^(.+\\.php)(/.*)$`។ ប្រើជាមួយ `try_files $fastcgi_script_name =404;` ដើម្បីបញ្ឈប់ការ execute PHP ពីឯកសារដែលបាន upload។",
  ],
  grpc_pass: [
    "Sends the request to a gRPC backend: `grpc://host:port` (plain HTTP/2) or `grpcs://host:port` (TLS), or an upstream name with the same scheme. The client side needs `listen ... http2` (or `http2 on;`).",
    "ផ្ញើសំណើទៅ backend gRPC៖ `grpc://host:port` (HTTP/2 ធម្មតា) ឬ `grpcs://host:port` (TLS) ឬឈ្មោះ upstream ជាមួយ scheme ដូចគ្នា។ ផ្នែកអតិថិជនត្រូវការ `listen ... http2` (ឬ `http2 on;`)។",
  ],
  grpc_set_header: [
    "Header sent to the gRPC backend (same idea as `proxy_set_header`): `grpc_set_header X-Real-IP $remote_addr;`.",
    "header ដែលផ្ញើទៅ backend gRPC (គំនិតដូច `proxy_set_header`)៖ `grpc_set_header X-Real-IP $remote_addr;`។",
  ],
  grpc_read_timeout: [
    "Time between two reads from the gRPC backend. Streaming RPCs that stay silent need a larger value (hours).",
    "ពេលរវាងការអានពី backend gRPC ពីរដង។ RPC បែប streaming ដែលស្ងាត់ត្រូវការតម្លៃធំជាង (ម៉ោង)។",
  ],
  grpc_send_timeout: ["Time between two writes to the gRPC backend.", "ពេលរវាងការសរសេរទៅ backend gRPC ពីរដង។"],
  grpc_connect_timeout: ["Time allowed to connect to the gRPC backend.", "រយៈពេលអនុញ្ញាតដើម្បីតភ្ជាប់ទៅ backend gRPC។"],
  grpc_ssl_verify: [
    "Verifies the certificate of a `grpcs://` backend (needs `grpc_ssl_trusted_certificate`).",
    "ផ្ទៀងផ្ទាត់ certificate របស់ backend `grpcs://` (ត្រូវការ `grpc_ssl_trusted_certificate`)។",
    ["on", "off"],
  ],
  grpc_ssl_server_name: ["Sends SNI to a `grpcs://` backend.", "ផ្ញើ SNI ទៅ backend `grpcs://`។", ["on", "off"]],
  grpc_intercept_errors: [
    "Lets `error_page` handle gRPC backend responses with status 300+.",
    "ឲ្យ `error_page` គ្រប់គ្រងការឆ្លើយតបរបស់ backend gRPC ដែលមាន status 300+។",
    ["on", "off"],
  ],
  // ----------------------------------------------------------------------------------------------- TLS
  ssl_certificate: [
    "PEM file with the certificate and its intermediates (leaf first). Can be repeated to serve RSA and ECDSA certificates side by side.",
    "ឯកសារ PEM ដែលមាន certificate និង intermediate របស់វា (leaf មុន)។ អាចធ្វើម្ដងទៀតដើម្បីបម្រើ certificate RSA និង ECDSA ជាមួយគ្នា។",
  ],
  ssl_certificate_key: [
    "PEM private key matching `ssl_certificate`. Protect it with `chmod 600` and never put it in a repository.",
    "private key ជា PEM ដែលត្រូវនឹង `ssl_certificate`។ ការពារវាដោយ `chmod 600` ហើយកុំដាក់វាក្នុង repository។",
  ],
  ssl_protocols: [
    "Accepted TLS versions: `TLSv1.2 TLSv1.3` is the modern choice. `SSLv3`, `TLSv1` and `TLSv1.1` are broken or deprecated (RFC 8996). The default is `TLSv1.2 TLSv1.3` since 1.23.4.",
    "កំណែ TLS ដែលទទួល៖ `TLSv1.2 TLSv1.3` គឺជាជម្រើសទំនើប។ `SSLv3`, `TLSv1` និង `TLSv1.1` ខូច ឬលែងណែនាំ (RFC 8996)។ លំនាំដើមគឺ `TLSv1.2 TLSv1.3` ចាប់ពី 1.23.4។",
    ["TLSv1.2", "TLSv1.3", "TLSv1.1", "TLSv1", "SSLv3"],
  ],
  ssl_ciphers: [
    "OpenSSL cipher list for TLS 1.2 and below (TLS 1.3 suites are fixed). Use the Mozilla intermediate list: ECDHE with AES-GCM and ChaCha20-Poly1305.",
    "បញ្ជី cipher របស់ OpenSSL សម្រាប់ TLS 1.2 និងទាបជាងនេះ (suite TLS 1.3 ថេរ)។ ប្រើបញ្ជី Mozilla intermediate៖ ECDHE ជាមួយ AES-GCM និង ChaCha20-Poly1305។",
  ],
  ssl_prefer_server_ciphers: [
    "Prefers the server's cipher order over the client's. Mozilla recommends `off` for modern cipher lists, because clients know their hardware best.",
    "ចូលចិត្តលំដាប់ cipher របស់ម៉ាស៊ីនមេជាងអតិថិជន។ Mozilla ណែនាំ `off` សម្រាប់បញ្ជី cipher ទំនើប ព្រោះអតិថិជនស្គាល់ hardware របស់ខ្លួនល្អបំផុត។",
    ["on", "off"],
  ],
  ssl_session_cache: [
    "TLS session cache: `shared:SSL:10m` shares about 40,000 sessions among workers and lets returning clients skip the full handshake. `off`, `none`, `builtin` are weaker choices.",
    "ឃ្លាំងសម្ងាត់ session TLS៖ `shared:SSL:10m` ចែករំលែកប្រហែល 40,000 session រវាង worker ហើយឲ្យអតិថិជនត្រឡប់មកវិញរំលង handshake ពេញលេញ។ `off`, `none`, `builtin` ជាជម្រើសខ្សោយជាង។",
  ],
  ssl_session_timeout: [
    "Lifetime of a cached TLS session (`1d` is common with a 10m cache).",
    "អាយុកាលនៃ session TLS ក្នុងឃ្លាំងសម្ងាត់ (`1d` ជាទូទៅជាមួយ cache 10m)។",
  ],
  ssl_session_tickets: [
    "Stateless session resumption with tickets. Tickets weaken forward secrecy unless keys are rotated, so Mozilla's profile sets `off`.",
    "ការបន្ត session ដោយ ticket ដោយមិនរក្សាស្ថានភាព។ ticket ធ្វើឲ្យ forward secrecy ខ្សោយ លុះត្រាតែបង្វិល key ដូច្នេះ profile របស់ Mozilla កំណត់ `off`។",
    ["on", "off"],
  ],
  ssl_dhparam: [
    "File with Diffie-Hellman parameters for DHE ciphers (`openssl dhparam -out dhparam.pem 2048`). Not needed for ECDHE-only configs.",
    "ឯកសារដែលមានប៉ារ៉ាម៉ែត្រ Diffie-Hellman សម្រាប់ cipher DHE (`openssl dhparam -out dhparam.pem 2048`)។ មិនត្រូវការសម្រាប់ config ECDHE ប៉ុណ្ណោះ។",
  ],
  ssl_stapling: [
    "OCSP stapling: nginx fetches the certificate status and sends it with the handshake, so browsers need not contact the CA. Needs `resolver` and a chain that includes the issuer. Let's Encrypt ended OCSP in 2025, so check your CA before enabling.",
    "OCSP stapling៖ nginx ទាញស្ថានភាព certificate ហើយផ្ញើជាមួយ handshake ដូច្នេះ browser មិនចាំបាច់ទាក់ទង CA។ ត្រូវការ `resolver` និង chain ដែលមានអ្នកចេញ។ Let's Encrypt បានបញ្ចប់ OCSP ក្នុងឆ្នាំ 2025 ដូច្នេះពិនិត្យ CA របស់អ្នកមុនបើក។",
    ["on", "off"],
  ],
  ssl_stapling_verify: [
    "Verifies the OCSP response; requires `ssl_trusted_certificate` with the issuer chain.",
    "ផ្ទៀងផ្ទាត់ចម្លើយ OCSP; ត្រូវការ `ssl_trusted_certificate` ដែលមាន issuer chain។",
    ["on", "off"],
  ],
  ssl_trusted_certificate: [
    "CA bundle used to verify OCSP responses and, with `ssl_client_certificate`, client certificate chains. Its names are not sent to clients.",
    "ឯកសារ CA ដែលប្រើផ្ទៀងផ្ទាត់ចម្លើយ OCSP និងជាមួយ `ssl_client_certificate` ផ្ទៀងផ្ទាត់ chain certificate របស់អតិថិជន។ ឈ្មោះរបស់វាមិនត្រូវបានផ្ញើទៅអតិថិជនទេ។",
  ],
  ssl_client_certificate: [
    "CA certificates that must have signed client certificates; their names are sent to the client in the CertificateRequest.",
    "CA certificate ដែលត្រូវតែបានចុះហត្ថលេខា certificate របស់អតិថិជន; ឈ្មោះរបស់វាត្រូវបានផ្ញើទៅអតិថិជនក្នុង CertificateRequest។",
  ],
  ssl_verify_client: [
    "Client certificate (mutual TLS) policy: `on` (required and valid), `optional` (verify if sent), `optional_no_ca` (accept any, you check `$ssl_client_verify` yourself), `off`.",
    "គោលនយោបាយ client certificate (mutual TLS)៖ `on` (ត្រូវការនិងត្រឹមត្រូវ), `optional` (ផ្ទៀងផ្ទាត់ពេលផ្ញើ), `optional_no_ca` (ទទួលណាក៏បាន អ្នកពិនិត្យ `$ssl_client_verify` ដោយខ្លួនឯង), `off`។",
    ["off", "on", "optional", "optional_no_ca"],
  ],
  ssl_verify_depth: [
    "Maximum depth of the client certificate chain (1 = only directly signed certificates).",
    "ជម្រៅអតិបរមានៃ chain certificate របស់អតិថិជន (1 = តែ certificate ដែលចុះហត្ថលេខាដោយផ្ទាល់)។",
  ],
  ssl_crl: [
    "PEM file with the certificate revocation list used to reject revoked client certificates.",
    "ឯកសារ PEM ដែលមាន certificate revocation list ដើម្បីបដិសេធ certificate អតិថិជនដែលត្រូវបានដក។",
  ],
  ssl_early_data: [
    "TLS 1.3 early data (0-RTT). Faster, but the data can be replayed; pass `$ssl_early_data` to the backend and avoid it for non-idempotent routes.",
    "TLS 1.3 early data (0-RTT)។ លឿនជាង ប៉ុន្តែទិន្នន័យអាចត្រូវបាន replay; បញ្ជូន `$ssl_early_data` ទៅ backend ហើយចៀសវាងសម្រាប់ route មិន idempotent។",
    ["on", "off"],
  ],
  ssl_reject_handshake: [
    "Rejects TLS handshakes in a server block. Used in a catch-all `server` so requests for unknown host names never receive a real certificate.",
    "បដិសេធ handshake TLS ក្នុង server block។ ប្រើក្នុង `server` ចាប់ទាំងអស់ ដើម្បីឲ្យសំណើសម្រាប់ឈ្មោះ host មិនស្គាល់មិនទទួល certificate ពិតទេ។",
    ["on", "off"],
  ],
  ssl_preread: [
    "Stream: reads the SNI and ALPN from the TLS ClientHello without decrypting, exposing `$ssl_preread_server_name` for routing TLS traffic by host name.",
    "Stream៖ អាន SNI និង ALPN ពី TLS ClientHello ដោយមិនឌិគ្រីប ដោយបង្ហាញ `$ssl_preread_server_name` សម្រាប់ route ចរាចរណ៍ TLS តាមឈ្មោះ host។",
    ["on", "off"],
  ],
  http2: [
    "Enables HTTP/2 for the server (1.25.1+). Before that, `http2` was a parameter of `listen`. HTTP/2 over TLS is negotiated with ALPN.",
    "បើក HTTP/2 សម្រាប់ម៉ាស៊ីនមេ (1.25.1+)។ មុននេះ `http2` ជាប៉ារ៉ាម៉ែត្រនៃ `listen`។ HTTP/2 លើ TLS ត្រូវបានចរចាដោយ ALPN។",
    ["on", "off"],
  ],
  http3: [
    'Enables HTTP/3 (QUIC). Needs a `listen 443 quic` line (UDP) and, for discovery, an `Alt-Svc: h3=":443"; ma=86400` header on the TCP site.',
    'បើក HTTP/3 (QUIC)។ ត្រូវការបន្ទាត់ `listen 443 quic` (UDP) ហើយសម្រាប់ការរកឃើញ header `Alt-Svc: h3=":443"; ma=86400` លើគេហទំព័រ TCP។',
    ["on", "off"],
  ],
  // ----------------------------------------------------------------------------------------------- third party
  more_clear_headers: [
    "headers-more module: removes response headers, for example `more_clear_headers Server;` removes the Server header completely (`server_tokens off` cannot).",
    "module headers-more៖ លុប header ឆ្លើយតប ឧទាហរណ៍ `more_clear_headers Server;` លុប header Server ទាំងស្រុង (`server_tokens off` មិនអាច)។",
  ],
};
