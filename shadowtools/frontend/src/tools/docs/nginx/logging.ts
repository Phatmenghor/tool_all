/* Documentation of the Logging & Monitoring group (14 tools): log format generators, syslog, logrotate and the log / status analyzers. */
import type { ToolDoc } from "../types";
import { buildDoc, ex, type DocSpec } from "./shared/build";
import { LOG_OPTIONS, PRIVACY_LOG, SAMPLE_LOG_LINES, SAMPLE_LOG_LINE, TIMING_FORMAT, TOP_N } from "./shared/analyzer-docs";
import "./shared/directives-docs-b2";

const NGINX_ORG = "https://nginx.org/en/docs/";
type Opt = NonNullable<DocSpec["options"]>[number];

/** Options of the format generators (access log file, buffering, health checks, error level). */
const LOG_FILE_OPTIONS: Opt[] = [
  ["logPath", ["Path of the access log written by `access_log`.", "ផ្លូវនៃ access log ដែល `access_log` សរសេរ។"], "/var/log/nginx/access.log"],
  [
    "buffer",
    [
      "`buffer=32k flush=5s`: nginx collects lines and writes them in blocks. Fewer disk writes on busy servers; the newest seconds can be lost in a crash.",
      "`buffer=32k flush=5s`៖ nginx ប្រមូលបន្ទាត់ ហើយសរសេរជាប្លុក។ សរសេរថាសតិចជាងលើម៉ាស៊ីនមមាញឹក; វិនាទីចុងក្រោយអាចបាត់ពេលគាំង។",
    ],
    "off",
    ["off", "32k", "64k"],
  ],
  [
    "skipHealth",
    [
      "Adds a `map $request_uri $loggable` and `access_log ... if=$loggable` so `/health`, `/healthz`, `/ping`, `/ready` and `/metrics` are not logged.",
      "បន្ថែម `map $request_uri $loggable` និង `access_log ... if=$loggable` ដើម្បីកុំកត់ត្រា `/health`, `/healthz`, `/ping`, `/ready` និង `/metrics`។",
    ],
    "true",
  ],
  [
    "errorLevel",
    [
      "Level of `error_log`: `error`, `warn`, `notice` or `info`. `info` is very chatty; `debug` needs a debug build and is never generated.",
      "កម្រិតរបស់ `error_log`៖ `error`, `warn`, `notice` ឬ `info`។ `info` ពាក្យច្រើន; `debug` ត្រូវការ build debug ហើយមិនត្រូវបានបង្កើតទេ។",
    ],
    "warn",
    ["error", "warn", "notice", "info"],
  ],
];

const JSON_FIELDS: [key: string, variable: string, en: string, kh: string, def: boolean][] = [
  ["time", "$time_iso8601", "Time in ISO 8601 with offset", "ពេលវេលាជា ISO 8601 ជាមួយ offset", true],
  [
    "remote_addr",
    "$remote_addr",
    "Client address (the proxy's address behind a CDN; use `realip` first)",
    "អាសយដ្ឋាន client (អាសយដ្ឋាន proxy ក្រោយ CDN; ប្រើ `realip` មុន)",
    true,
  ],
  ["request_method", "$request_method", "HTTP method", "HTTP method", true],
  ["request_uri", "$request_uri", "URI with the query string", "URI ជាមួយ query string", true],
  ["server_protocol", "$server_protocol", "Protocol such as `HTTP/2.0`", "protocol ដូច `HTTP/2.0`", true],
  ["status", "$status", "Response status", "status ចម្លើយ", true],
  ["body_bytes_sent", "$body_bytes_sent", "Bytes of the body sent", "byte នៃ body ដែលបានផ្ញើ", true],
  ["request_time", "$request_time", "Total request time in seconds", "ពេលសំណើសរុបជាវិនាទី", true],
  ["http_referer", "$http_referer", "Referer header", "header Referer", true],
  ["http_user_agent", "$http_user_agent", "User-Agent header", "header User-Agent", true],
  ["host", "$host", "Host of the request", "Host នៃសំណើ", true],
  [
    "upstream_addr",
    "$upstream_addr",
    "Backend address that answered (several when retried)",
    "អាសយដ្ឋាន backend ដែលឆ្លើយ (ច្រើនពេលសាកល្បងម្តងទៀត)",
    true,
  ],
  ["upstream_status", "$upstream_status", "Backend status", "status របស់ backend", true],
  ["upstream_response_time", "$upstream_response_time", "Backend response time", "ពេលឆ្លើយរបស់ backend", true],
  ["upstream_connect_time", "$upstream_connect_time", "Time to connect to the backend", "ពេលតភ្ជាប់ទៅ backend", false],
  ["upstream_cache_status", "$upstream_cache_status", "Cache result (HIT, MISS, ...)", "លទ្ធផល cache (HIT, MISS, ...)", false],
  ["http_x_forwarded_for", "$http_x_forwarded_for", "X-Forwarded-For header", "header X-Forwarded-For", false],
  [
    "request_id",
    "$request_id",
    "Unique request id (1.11.0+), pass it to the backend for tracing",
    "request id តែមួយគត់ (1.11.0+) ផ្ញើទៅ backend សម្រាប់តាមដាន",
    false,
  ],
  ["ssl_protocol", "$ssl_protocol", "TLS protocol", "TLS protocol", false],
  ["ssl_cipher", "$ssl_cipher", "TLS cipher", "TLS cipher", false],
  ["request_length", "$request_length", "Request length including headers", "ប្រវែងសំណើរួមទាំង header", false],
  ["scheme", "$scheme", "`http` or `https`", "`http` ឬ `https`", false],
];

const jsonFieldOptions: Opt[] = JSON_FIELDS.map(([key, variable, en, kh, def]): Opt => [
  `f_${key}`,
  [`Include \`"${key}"\` (\`${variable}\`): ${en}.`, `រួមបញ្ចូល \`"${key}"\` (\`${variable}\`)៖ ${kh}។`],
  String(def),
]);

const specs: DocSpec[] = [
  // ------------------------------------------------------------------------------------------------------------ log format
  {
    slug: "nginx-log-format-generator",
    overview: [
      "Builds a `log_format` and the matching `access_log` / `error_log`: start from `combined` or the common format and add `$request_time`, upstream times, cache status, host, `X-Forwarded-For`, a request id, TLS details and your own `key=$variable` fields. Optional write buffering, gzip, health-check skipping and escaping.",
      "បង្កើត `log_format` និង `access_log` / `error_log` ដែលត្រូវគ្នា៖ ចាប់ផ្តើមពី `combined` ឬទ្រង់ទ្រាយទូទៅ ហើយបន្ថែម `$request_time` ពេលវេលា upstream ស្ថានភាព cache host `X-Forwarded-For` request id ព័ត៌មាន TLS និងវាល `key=$variable` របស់អ្នក។ មានជម្រើស buffering ការសរសេរ gzip ការរំលង health check និង escaping។",
    ],
    purpose: [
      'The default `combined` format has no timing, so you cannot answer "which endpoint is slow" or "which backend fails" from the log. Adding a few `key=value` fields turns the log into a monitoring source, and the Access Log Analyzers read exactly these fields.',
      'ទ្រង់ទ្រាយ `combined` លំនាំដើមគ្មានពេលវេលា ដូច្នេះអ្នកមិនអាចឆ្លើយថា "endpoint ណាយឺត" ឬ "backend ណាបរាជ័យ" ពី log បានទេ។ ការបន្ថែមវាល `key=value` ពីរបីប្តូរ log ទៅជាប្រភពត្រួតពិនិត្យ ហើយ Access Log Analyzer អានវាលទាំងនេះយ៉ាងពិតប្រាកដ។',
    ],
    whenToUse: [
      "Use it when you start to monitor nginx, before tuning timeouts or caches (you need the numbers first), or to add a request id that links nginx and application logs.",
      "ប្រើពេលអ្នកចាប់ផ្តើមត្រួតពិនិត្យ nginx មុនកែតម្រូវ timeout ឬ cache (អ្នកត្រូវការលេខមុន) ឬដើម្បីបន្ថែម request id ដែលភ្ជាប់ log របស់ nginx និងកម្មវិធី។",
    ],
    steps: [
      [
        "Choose a format name (not `combined`, which is built in) and the starting point.",
        "ជ្រើសឈ្មោះទ្រង់ទ្រាយ (មិនមែន `combined` ដែលមានស្រាប់ទេ) និងចំណុចចាប់ផ្តើម។",
      ],
      [
        "Tick the fields you need: `$request_time` and the upstream group are the most useful.",
        "ធីកវាលដែលអ្នកត្រូវការ៖ `$request_time` និងក្រុម upstream មានប្រយោជន៍បំផុត។",
      ],
      [
        "Add own fields as `key=$variable` and pick the escaping (`default`, `json`, `none`).",
        "បន្ថែមវាលផ្ទាល់ខ្លួនជា `key=$variable` ហើយជ្រើស escaping (`default`, `json`, `none`)។",
      ],
      [
        "Set the log path, buffering and whether health checks are skipped; copy the result, run `nginx -t` and reload.",
        "កំណត់ផ្លូវ log buffering និងថាតើរំលង health check ឬអត់; ចម្លងលទ្ធផល ដំណើរការ `nginx -t` រួច reload។",
      ],
      ["After some traffic paste the log into the Access Log Analyzer.", "បន្ទាប់ពីមានចរាចរណ៍ខ្លះ បិទភ្ជាប់ log ទៅ Access Log Analyzer។"],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      [
        "formatName",
        [
          "Name used by `access_log` (letters, digits, `_`). `combined` is reserved.",
          "ឈ្មោះដែល `access_log` ប្រើ (អក្សរ លេខ `_`)។ `combined` ត្រូវបានបម្រុងទុក។",
        ],
        "timing",
      ],
      [
        "preset",
        [
          "`combined` (with referer and user agent) or `main` (common log format without them).",
          "`combined` (មាន referer និង user agent) ឬ `main` (ទ្រង់ទ្រាយទូទៅគ្មានវា)។",
        ],
        "combined",
        ["combined", "main"],
      ],
      [
        "requestTime",
        [
          "Adds `request_time=$request_time`: the whole time from the first byte read until the last byte sent.",
          "បន្ថែម `request_time=$request_time`៖ ពេលទាំងមូលចាប់ពី byte ដំបូងអាន រហូតដល់ byte ចុងក្រោយផ្ញើ។",
        ],
        "true",
      ],
      [
        "upstream",
        [
          "Adds `upstream_response_time`, `upstream_connect_time`, `upstream_addr` and `upstream_status` (comma separated when nginx retried).",
          "បន្ថែម `upstream_response_time`, `upstream_connect_time`, `upstream_addr` និង `upstream_status` (ញែកដោយក្បៀសពេល nginx សាកល្បងម្តងទៀត)។",
        ],
        "true",
      ],
      [
        "cacheStatus",
        [
          "Adds `upstream_cache_status` (HIT, MISS, BYPASS, EXPIRED, STALE...).",
          "បន្ថែម `upstream_cache_status` (HIT, MISS, BYPASS, EXPIRED, STALE...)។",
        ],
        "false",
      ],
      [
        "host",
        ["Adds `host=$host` for servers with many virtual hosts.", "បន្ថែម `host=$host` សម្រាប់ម៉ាស៊ីនមេដែលមាន virtual host ច្រើន។"],
        "false",
      ],
      [
        "xff",
        [
          "Adds the `X-Forwarded-For` header (the real client behind a proxy; do not trust it for security).",
          "បន្ថែម header `X-Forwarded-For` (client ពិតក្រោយ proxy; កុំជឿវាសម្រាប់សុវត្ថិភាព)។",
        ],
        "false",
      ],
      ["requestId", ["Adds `request_id=$request_id` (nginx 1.11.0+).", "បន្ថែម `request_id=$request_id` (nginx 1.11.0+)។"], "false"],
      [
        "tls",
        [
          'Adds `tls="$ssl_protocol/$ssl_cipher"`: shows which clients still use TLS 1.2 or weak ciphers.',
          'បន្ថែម `tls="$ssl_protocol/$ssl_cipher"`៖ បង្ហាញ client ណាដែលនៅតែប្រើ TLS 1.2 ឬ cipher ខ្សោយ។',
        ],
        "false",
      ],
      [
        "extra",
        [
          'Your own fields, space separated: `country=$geoip_country_code user="$remote_user"`.',
          'វាលផ្ទាល់ខ្លួនរបស់អ្នក ដកឃ្លា៖ `country=$geoip_country_code user="$remote_user"`។',
        ],
        "",
      ],
      [
        "escape",
        [
          "`escape=default` writes `\\xNN` for quotes and control characters; `json` escapes for JSON; `none` is raw and lets a client forge log lines (nginx 1.11.8+).",
          "`escape=default` សរសេរ `\\xNN` សម្រាប់ quote និងតួបញ្ជា; `json` escape សម្រាប់ JSON; `none` ឆៅ ហើយអនុញ្ញាតឲ្យ client ក្លែង log (nginx 1.11.8+)។",
        ],
        "default",
        ["default", "json", "none"],
      ],
      [
        "gzip",
        [
          "`access_log ... gzip=N`: compress the log while writing (needs buffering; read with `zcat`).",
          "`access_log ... gzip=N`៖ បង្ហាប់ log ពេលសរសេរ (ត្រូវការ buffering; អានដោយ `zcat`)។",
        ],
        "0",
        ["0-9"],
      ],
      ...LOG_FILE_OPTIONS,
    ],
    directives: ["log_format", "access_log", "error_log", "map", "open_log_file_cache"],
    basic: [
      ex(["Combined plus timings and upstream", "Combined បូកពេលវេលា និង upstream"], TIMING_FORMAT, {
        description: [
          "The default output of the tool. One line looks like the sample below, which the Access Log Analyzer understands.",
          "លទ្ធផលលំនាំដើមរបស់ឧបករណ៍។ បន្ទាត់មួយមើលទៅដូចគំរូខាងក្រោម ដែល Access Log Analyzer យល់។",
        ],
        output: SAMPLE_LOG_LINE,
      }),
    ],
    advanced: [
      ex(
        [
          "Buffered, compressed log with cache status and request id, health checks skipped",
          "log ដែល buffer និងបង្ហាប់ ជាមួយ cache status និង request id រំលង health check",
        ],
        `log_format timing escape=default '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent "$http_referer" "$http_user_agent" request_time=$request_time upstream_cache_status="$upstream_cache_status" host=$host request_id=$request_id';

map $request_uri $loggable {
    default 1;
    ~^/(health|healthz|ping|ready|metrics)$ 0;
}

server {
    listen 80;
    server_name example.com;

    access_log /var/log/nginx/access.log timing buffer=64k flush=5s gzip=5 if=$loggable;
    error_log /var/log/nginx/error.log warn;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}`,
        {
          description: [
            "`gzip=N` needs nginx built with zlib (official packages) and buffering. Read the file with `zcat access.log | head`.",
            "`gzip=N` ត្រូវការ nginx ដែល build ជាមួយ zlib (កញ្ចប់ផ្លូវការ) និង buffering។ អានឯកសារដោយ `zcat access.log | head`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Find the slowest endpoints with `request_time` and the Response Time Analyzer.",
        "រក endpoint យឺតបំផុតដោយ `request_time` និង Response Time Analyzer។",
      ],
      [
        "See which backend retries or fails with the upstream fields and the Upstream Response Analyzer.",
        "មើលថា backend ណាសាកល្បងម្តងទៀត ឬបរាជ័យដោយវាល upstream និង Upstream Response Analyzer។",
      ],
      ["Correlate an nginx line with the application log through `$request_id`.", "ផ្សារភ្ជាប់បន្ទាត់ nginx ជាមួយ log កម្មវិធីតាម `$request_id`។"],
    ],
    practices: [
      [
        "Keep `key=value` fields after the combined part so existing parsers still read the first part.",
        "ទុកវាល `key=value` បន្ទាប់ពីផ្នែក combined ដូច្នេះ parser ដែលមានស្រាប់នៅតែអានផ្នែកដំបូង។",
      ],
      [
        'Quote values that can contain spaces (`"$upstream_addr"`) so the line stays parsable.',
        'ដាក់ quote លើតម្លៃដែលអាចមានដកឃ្លា (`"$upstream_addr"`) ដើម្បីឲ្យបន្ទាត់នៅតែអានបាន។',
      ],
      ["Rotate logs (see the Log Rotation Generator) before the disk fills.", "បង្វិល log (មើល Log Rotation Generator) មុនថាសពេញ។"],
    ],
    errors: [
      [
        ['`unknown log format "timing"`', '`unknown log format "timing"`'],
        [
          "`log_format` is missing or in a file that is not included in `http {}` before the `access_log` that uses it.",
          "`log_format` បាត់ ឬនៅក្នុងឯកសារដែលមិនត្រូវបាន include ក្នុង `http {}` មុន `access_log` ដែលប្រើវា។",
        ],
        ["Define `log_format` at `http` level in a file loaded earlier.", "កំណត់ `log_format` នៅកម្រិត `http` ក្នុងឯកសារដែលផ្ទុកមុន។"],
      ],
      [
        ['`"log_format" directive is not allowed here`', '`"log_format" directive is not allowed here`'],
        ["`log_format` was placed in `server` or `location`.", "`log_format` ត្រូវបានដាក់ក្នុង `server` ឬ `location`។"],
        [
          "Move it to `http {}`; only `access_log` can live in server and location.",
          "ផ្លាស់ទីវាទៅ `http {}`; មានតែ `access_log` ទេដែលអាចនៅក្នុង server និង location។",
        ],
      ],
      [
        ["The analyzer shows no `$request_time` finding / empty timing", "analyzer បង្ហាញថាគ្មាន `$request_time` / ពេលវេលាទទេ"],
        [
          "The server writes `combined` and the new format is not used by `access_log`.",
          "ម៉ាស៊ីនមេសរសេរ `combined` ហើយ `access_log` មិនប្រើទ្រង់ទ្រាយថ្មីទេ។",
        ],
        [
          "Add the format name at the end of `access_log path name;`, reload, wait for traffic.",
          "បន្ថែមឈ្មោះទ្រង់ទ្រាយនៅចុង `access_log path name;` reload រង់ចាំចរាចរណ៍។",
        ],
      ],
    ],
    security: PRIVACY_LOG,
    verify: [
      [["Check that the new format is written", "ពិនិត្យថាទ្រង់ទ្រាយថ្មីត្រូវបានសរសេរ"], "sudo tail -n 3 /var/log/nginx/access.log"],
      [["Reopen log files after changes without reload", "បើក log ឡើងវិញក្រោយការផ្លាស់ប្តូរដោយមិន reload"], "sudo nginx -s reopen"],
    ],
    checkConfig: true,
    links: [
      [["Module ngx_http_log_module", "Module ngx_http_log_module"], `${NGINX_ORG}http/ngx_http_log_module.html`],
      [["Alphabetical index of variables", "លិបិក្រមអថេរតាមអក្ខរក្រម"], `${NGINX_ORG}varindex.html`],
    ],
    related: [
      "nginx-access-log-analyzer",
      "nginx-json-log-format-generator",
      "nginx-log-rotation-generator",
      "nginx-response-time-analyzer",
      "nginx-upstream-response-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ JSON format
  {
    slug: "nginx-json-log-format-generator",
    overview: [
      "Builds a `log_format ... escape=json` that writes one JSON object per line, choosing from 22 fields, with status, bytes and times as real JSON numbers when you want, plus your own fields.",
      "បង្កើត `log_format ... escape=json` ដែលសរសេរ JSON object មួយក្នុងមួយបន្ទាត់ ជ្រើសពី 22 វាល ជាមួយ status, byte និងពេលវេលាជាលេខ JSON ពិតប្រាកដ ពេលអ្នកចង់ បូកវាលផ្ទាល់ខ្លួន។",
    ],
    purpose: [
      "Elasticsearch, Loki, Datadog, Vector and Filebeat ingest JSON without a grok pattern. `escape=json` makes quotes and control characters in URLs and user agents safe, so a hostile request cannot break the line or inject fields.",
      "Elasticsearch, Loki, Datadog, Vector និង Filebeat ទទួល JSON ដោយមិនត្រូវការ grok pattern។ `escape=json` ធ្វើឲ្យ quote និងតួបញ្ជាក្នុង URL និង user agent សុវត្ថិភាព ដូច្នេះសំណើអរិភាពមិនអាចបំបែកបន្ទាត់ ឬចាក់វាលបានទេ។",
    ],
    whenToUse: [
      "Use it when logs go to a log platform. For humans reading `tail -f`, the text format is easier.",
      "ប្រើពេល log ទៅ log platform។ សម្រាប់មនុស្សអាន `tail -f` ទ្រង់ទ្រាយអក្សរងាយស្រួលជាង។",
    ],
    steps: [
      [
        "Name the format (`json_access`) and decide whether numeric fields are numbers (`numbers`).",
        "ដាក់ឈ្មោះទ្រង់ទ្រាយ (`json_access`) ហើយសម្រេចថាតើវាលជាលេខគឺលេខឬអត់ (`numbers`)។",
      ],
      [
        "Tick the fields (22 options `f_...`); add extra ones as `key=$variable`, one per line.",
        "ធីកវាល (ជម្រើស `f_...` 22) បន្ថែមវាលបន្ថែមជា `key=$variable` មួយក្នុងមួយបន្ទាត់។",
      ],
      [
        "Set the log path, buffering and health-check skipping, then copy and run `nginx -t`.",
        "កំណត់ផ្លូវ log buffering និងការរំលង health check រួចចម្លង ហើយដំណើរការ `nginx -t`។",
      ],
      ["Check one line with `jq` and point your shipper to the file.", "ពិនិត្យបន្ទាត់មួយដោយ `jq` ហើយចង្អុល shipper ទៅឯកសារ។"],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["formatName", ["Format name used by `access_log`.", "ឈ្មោះទ្រង់ទ្រាយដែល `access_log` ប្រើ។"], "json_access"],
      [
        "numbers",
        [
          "Write `status`, `body_bytes_sent`, `request_time` and `request_length` unquoted (JSON numbers). With `-` values (no upstream) a numeric field would be invalid JSON, so keep upstream fields as strings.",
          "សរសេរ `status`, `body_bytes_sent`, `request_time` និង `request_length` ដោយគ្មាន quote (លេខ JSON)។ ជាមួយតម្លៃ `-` (គ្មាន upstream) វាលលេខនឹងជា JSON មិនត្រឹមត្រូវ ដូច្នេះទុកវាល upstream ជាអក្សរ។",
        ],
        "true",
      ],
      ...jsonFieldOptions,
      [
        "extra",
        [
          'Extra fields, one per line: `country=$geoip_country_code` becomes `"country":"$geoip_country_code"`.',
          'វាលបន្ថែម មួយក្នុងមួយបន្ទាត់៖ `country=$geoip_country_code` ក្លាយជា `"country":"$geoip_country_code"`។',
        ],
        "",
      ],
      ...LOG_FILE_OPTIONS.filter((o) => o[0] !== "gzip"),
    ],
    directives: ["log_format", "access_log", "map"],
    basic: [
      ex(
        ["Default JSON format", "ទ្រង់ទ្រាយ JSON លំនាំដើម"],
        `log_format json_access escape=json '{"time":"$time_iso8601","remote_addr":"$remote_addr","request_method":"$request_method","request_uri":"$request_uri","server_protocol":"$server_protocol","status":$status,"body_bytes_sent":$body_bytes_sent,"request_time":$request_time,"http_referer":"$http_referer","http_user_agent":"$http_user_agent","host":"$host","upstream_addr":"$upstream_addr","upstream_status":"$upstream_status","upstream_response_time":"$upstream_response_time"}';

server {
    listen 80;
    server_name example.com;
    access_log /var/log/nginx/access.json json_access;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}`,
        {
          output:
            '{"time":"2026-12-23T02:10:11+00:00","remote_addr":"203.0.113.9","request_method":"GET","request_uri":"/api/items","server_protocol":"HTTP/1.1","status":200,"body_bytes_sent":5120,"request_time":0.012,"http_referer":"-","http_user_agent":"Mozilla/5.0","host":"example.com","upstream_addr":"10.0.0.11:3000","upstream_status":"200","upstream_response_time":"0.010"}',
        },
      ),
    ],
    advanced: [
      ex(
        ["Read the JSON log with jq", "អាន log JSON ដោយ jq"],
        `# the 10 slowest requests
jq -s 'sort_by(-.request_time) | .[:10] | .[] | {uri: .request_uri, t: .request_time, s: .status}' /var/log/nginx/access.json

# 5xx per upstream
jq -r 'select(.status >= 500) | .upstream_addr' /var/log/nginx/access.json | sort | uniq -c | sort -rn`,
        { lang: "bash" },
      ),
      ex(
        ["Minimal format for a log shipper", "ទ្រង់ទ្រាយតូចបំផុតសម្រាប់ log shipper"],
        `log_format json_min escape=json '{"t":"$time_iso8601","ip":"$remote_addr","m":"$request_method","u":"$request_uri","s":$status,"b":$body_bytes_sent,"rt":$request_time,"id":"$request_id"}';
access_log /var/log/nginx/access.json json_min buffer=32k flush=5s;`,
      ),
    ],
    useCases: [
      ["Ship nginx logs to Loki or Elasticsearch without parsing rules.", "ផ្ញើ log nginx ទៅ Loki ឬ Elasticsearch ដោយគ្មានច្បាប់ parse។"],
      [
        "Build a Grafana dashboard of status codes and p95 latency from numeric fields.",
        "បង្កើត dashboard Grafana នៃ status code និង latency p95 ពីវាលលេខ។",
      ],
    ],
    practices: [
      [
        "Use `escape=json` always; nginx older than 1.11.8 cannot, so the tool warns and you should upgrade.",
        "ប្រើ `escape=json` ជានិច្ច; nginx ចាស់ជាង 1.11.8 មិនអាច ដូច្នេះឧបករណ៍ព្រមាន ហើយអ្នកគួរធ្វើបច្ចុប្បន្នភាព។",
      ],
      [
        "Keep numeric fields numeric only when they always have a value; `$upstream_response_time` can be `-` or `0.1, 0.2`, so it stays a string.",
        "ទុកវាលលេខជាលេខ តែពេលវាមានតម្លៃជានិច្ច; `$upstream_response_time` អាចជា `-` ឬ `0.1, 0.2` ដូច្នេះវានៅជាអក្សរ។",
      ],
      ["Do not log full bodies, cookies or `Authorization`.", "កុំ log body ពេញ cookie ឬ `Authorization`។"],
    ],
    errors: [
      [
        ['Parser error "invalid character" in the shipper', 'កំហុស parser "invalid character" ក្នុង shipper'],
        [
          "`escape=json` is missing (old nginx) or a field contains raw text that is not escaped, such as a value built with `map`.",
          "ខ្វះ `escape=json` (nginx ចាស់) ឬវាលមានអក្សរឆៅដែលមិនត្រូវបាន escape ដូចតម្លៃបង្កើតដោយ `map`។",
        ],
        [
          "Upgrade nginx, keep `escape=json`, and quote every string field.",
          "ធ្វើបច្ចុប្បន្នភាព nginx ទុក `escape=json` ហើយដាក់ quote លើគ្រប់វាលអក្សរ។",
        ],
      ],
      [
        ['`"upstream_response_time":-` breaks JSON', '`"upstream_response_time":-` បំបែក JSON'],
        ["A numeric field without quotes receives `-` when no upstream was used.", "វាលលេខដែលគ្មាន quote ទទួល `-` ពេលមិនប្រើ upstream។"],
        [
          "Keep upstream fields as quoted strings (the tool does) or convert in the shipper.",
          "ទុកវាល upstream ជាអក្សរមាន quote (ឧបករណ៍ធ្វើដូច្នេះ) ឬបម្លែងក្នុង shipper។",
        ],
      ],
      [
        ['`unknown directive` or "invalid parameter escape"', '`unknown directive` ឬ "invalid parameter escape"'],
        ["nginx older than 1.11.8.", "nginx ចាស់ជាង 1.11.8។"],
        ["Choose the real version; the tool then omits `escape=json` and warns.", "ជ្រើសកំណែពិត; ឧបករណ៍នឹងដក `escape=json` ហើយព្រមាន។"],
      ],
    ],
    security: [
      PRIVACY_LOG[0],
      [
        "Without `escape=json` an attacker can send a User-Agent with quotes that adds fake fields (log injection); always escape.",
        "បើគ្មាន `escape=json` អ្នកវាយប្រហារអាចផ្ញើ User-Agent ដែលមាន quote ដែលបន្ថែមវាលក្លែង (log injection); escape ជានិច្ច។",
      ],
    ],
    verify: [
      [
        ["Every line must be valid JSON", "បន្ទាត់ទាំងអស់ត្រូវជា JSON ត្រឹមត្រូវ"],
        "sudo tail -n 100 /var/log/nginx/access.json | jq -c . > /dev/null && echo valid",
      ],
      [["Pretty print the last line", "បង្ហាញបន្ទាត់ចុងក្រោយឲ្យស្អាត"], "sudo tail -n 1 /var/log/nginx/access.json | jq ."],
    ],
    checkConfig: true,
    links: [
      [["log_format escape parameter", "parameter escape នៃ log_format"], `${NGINX_ORG}http/ngx_http_log_module.html#log_format`],
      [["RFC 8259: JSON", "RFC 8259: JSON"], "https://www.rfc-editor.org/rfc/rfc8259"],
    ],
    related: [
      "nginx-log-format-generator",
      "nginx-access-log-analyzer",
      "nginx-leef-log-format-generator",
      "nginx-syslog-config-generator",
      "nginx-response-time-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ LEEF
  {
    slug: "nginx-leef-log-format-generator",
    overview: [
      "Writes the access log in IBM LEEF (Log Event Extended Format) 1.0 or 2.0, the format read by IBM QRadar: a `LEEF:` header with vendor, product, version and event id, followed by tab or custom-delimiter separated attributes such as `src`, `httpMethod`, `url`, `httpStatus` and `responseTime`.",
      "សរសេរ access log ជា IBM LEEF (Log Event Extended Format) 1.0 ឬ 2.0 ដែល IBM QRadar អាន៖ header `LEEF:` ជាមួយ vendor, product, version និង event id បន្ទាប់ដោយ attribute ញែកដោយ tab ឬ delimiter ផ្ទាល់ខ្លួន ដូចជា `src`, `httpMethod`, `url`, `httpStatus` និង `responseTime`។",
    ],
    purpose: [
      "SIEM products need a fixed, documented event structure. LEEF gives QRadar the source address, URL, status and bytes as named fields without custom parsing rules. The tool picks a delimiter that cannot appear in the values it writes.",
      "ផលិតផល SIEM ត្រូវការរចនាសម្ព័ន្ធ event ថេរ និងមានឯកសារ។ LEEF ផ្តល់ដល់ QRadar នូវអាសយដ្ឋានប្រភព URL status និង byte ជាវាលមានឈ្មោះ ដោយគ្មានច្បាប់ parse ផ្ទាល់ខ្លួន។ ឧបករណ៍ជ្រើស delimiter ដែលមិនអាចលេចក្នុងតម្លៃដែលវាសរសេរ។",
    ],
    whenToUse: [
      "Use it when your security team collects logs in QRadar or another LEEF-aware SIEM. For Splunk, Elastic or Loki use the JSON format instead.",
      "ប្រើពេលក្រុមសុវត្ថិភាពរបស់អ្នកប្រមូល log ក្នុង QRadar ឬ SIEM ផ្សេងដែលយល់ LEEF។ សម្រាប់ Splunk, Elastic ឬ Loki ប្រើទ្រង់ទ្រាយ JSON ជំនួស។",
    ],
    steps: [
      [
        "Choose LEEF 2.0 (QRadar 7.2+, custom delimiter) or LEEF 1.0 (tab).",
        "ជ្រើស LEEF 2.0 (QRadar 7.2+ delimiter ផ្ទាល់ខ្លួន) ឬ LEEF 1.0 (tab)។",
      ],
      [
        "Set vendor, product and event id; they identify the log source in QRadar (letters, digits, space, dot, dash, underscore).",
        "កំណត់ vendor, product និង event id; វាកំណត់អត្តសញ្ញាណប្រភព log ក្នុង QRadar (អក្សរ លេខ ដកឃ្លា ចុច ដាច់ underscore)។",
      ],
      [
        "Choose the delimiter for 2.0 (`^`, `~` or `|`) and whether to include response time and user agent.",
        "ជ្រើស delimiter សម្រាប់ 2.0 (`^`, `~` ឬ `|`) និងថាតើរួមបញ្ចូលពេលឆ្លើយ និង user agent ឬអត់។",
      ],
      [
        "Copy, test with `nginx -t`, reload, and send the file or syslog stream to QRadar (see the Syslog Config Generator).",
        "ចម្លង សាកល្បងដោយ `nginx -t` reload ហើយផ្ញើឯកសារ ឬ syslog stream ទៅ QRadar (មើល Syslog Config Generator)។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      ["formatName", ["Format name.", "ឈ្មោះទ្រង់ទ្រាយ។"], "leef"],
      [
        "version",
        [
          "`2.0` has a header field for the delimiter; `1.0` always uses a tab.",
          "`2.0` មានវាល header សម្រាប់ delimiter; `1.0` ប្រើ tab ជានិច្ច។",
        ],
        "2.0",
        ["2.0", "1.0"],
      ],
      ["vendor", ["LEEF vendor field.", "វាល vendor របស់ LEEF។"], "nginx"],
      ["product", ["LEEF product field.", "វាល product របស់ LEEF។"], "nginx"],
      ["eventId", ["LEEF event id (for example `access`).", "event id របស់ LEEF (ឧទាហរណ៍ `access`)។"], "access"],
      [
        "delimiter",
        [
          "Attribute delimiter of LEEF 2.0. Pick the character that is least likely in URLs and user agents; `^` is the usual choice.",
          "delimiter នៃ attribute របស់ LEEF 2.0។ ជ្រើសតួដែលមិនសូវមានក្នុង URL និង user agent; `^` ជាជម្រើសទូទៅ។",
        ],
        "^",
        ["^", "~", "|"],
      ],
      ["requestTime", ["Adds `responseTime=$request_time`.", "បន្ថែម `responseTime=$request_time`។"], "true"],
      ["userAgent", ["Adds `userAgent=$http_user_agent`.", "បន្ថែម `userAgent=$http_user_agent`។"], "true"],
      ...LOG_FILE_OPTIONS,
    ],
    directives: ["log_format", "access_log"],
    basic: [
      ex(
        ["LEEF 2.0 with caret delimiter", "LEEF 2.0 ជាមួយ delimiter caret"],
        `log_format leef "LEEF:2.0|nginx|nginx|$nginx_version|access|^|devTime=$time_iso8601^devTimeFormat=yyyy-MM-dd'T'HH:mm:ssXXX^src=$remote_addr^dst=$server_addr^dstPort=$server_port^proto=$server_protocol^httpMethod=$request_method^url=$request_uri^httpStatus=$status^bytesOut=$body_bytes_sent^host=$host^responseTime=$request_time^userAgent=$http_user_agent";
access_log /var/log/nginx/access.leef leef;`,
        {
          output:
            "LEEF:2.0|nginx|nginx|1.28.0|access|^|devTime=2026-12-23T02:10:11+00:00^devTimeFormat=yyyy-MM-dd'T'HH:mm:ssXXX^src=203.0.113.9^dst=10.0.0.5^dstPort=443^proto=HTTP/2.0^httpMethod=GET^url=/api/items^httpStatus=200^bytesOut=5120^host=example.com^responseTime=0.012^userAgent=Mozilla/5.0",
        },
      ),
    ],
    advanced: [
      ex(
        ["LEEF 1.0 with tabs (written as \\t)", "LEEF 1.0 ជាមួយ tab (សរសេរជា \\t)"],
        `log_format leef1 "LEEF:1.0|nginx|nginx|$nginx_version|access|devTime=$time_iso8601\\tsrc=$remote_addr\\tdst=$server_addr\\tdstPort=$server_port\\tproto=$server_protocol\\thttpMethod=$request_method\\turl=$request_uri\\thttpStatus=$status\\tbytesOut=$body_bytes_sent\\thost=$host\\tresponseTime=$request_time";
access_log /var/log/nginx/access.leef leef1;`,
        {
          description: [
            "nginx turns `\\t` inside double quotes into a real tab character.",
            "nginx ប្តូរ `\\t` ក្នុង double quote ទៅជាតួ tab ពិត។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Feed web access events to QRadar with ready-made field names for dashboards and offenses.",
        "ផ្តល់ event ចូលប្រើវែបទៅ QRadar ជាមួយឈ្មោះវាលរួចរាល់សម្រាប់ dashboard និង offense។",
      ],
      [
        "Meet an audit rule that web logs must reach the SIEM in a documented format.",
        "បំពេញច្បាប់សវនកម្មដែលតម្រូវឲ្យ log វែបទៅដល់ SIEM ក្នុងទ្រង់ទ្រាយមានឯកសារ។",
      ],
    ],
    practices: [
      [
        "Use LEEF 2.0: you choose a delimiter that does not occur in your data, which makes parsing safer.",
        "ប្រើ LEEF 2.0៖ អ្នកជ្រើស delimiter ដែលមិនលេចក្នុងទិន្នន័យ ដែលធ្វើឲ្យការ parse សុវត្ថិភាពជាង។",
      ],
      [
        "Keep vendor, product and event id stable: QRadar identifies the log source by them.",
        "ទុក vendor, product និង event id ឲ្យថេរ៖ QRadar កំណត់អត្តសញ្ញាណប្រភព log ដោយវា។",
      ],
      [
        "The Access Log Analyzer reads LEEF, so you can check the output before it reaches the SIEM.",
        "Access Log Analyzer អាន LEEF ដូច្នេះអ្នកអាចពិនិត្យលទ្ធផលមុនដល់ SIEM។",
      ],
    ],
    errors: [
      [
        ["Attributes are shifted or merged in QRadar", "attribute រើរួញ ឬលាយបញ្ចូលគ្នាក្នុង QRadar"],
        ["A URL or User-Agent contains the delimiter character.", "URL ឬ User-Agent មានតួ delimiter។"],
        [
          "Switch the delimiter (`~` or `|`) or drop `userAgent`; nginx does not escape the delimiter.",
          "ប្តូរ delimiter (`~` ឬ `|`) ឬដក `userAgent`; nginx មិន escape delimiter ទេ។",
        ],
      ],
      [
        ["`Vendor may only contain letters, digits ...` error from the tool", "កំហុស `Vendor may only contain letters, digits ...` ពីឧបករណ៍"],
        ["The header fields contain `|` or other special characters.", "វាល header មាន `|` ឬតួពិសេសផ្សេង។"],
        ["Use letters, digits, space, dot, dash and underscore only.", "ប្រើតែអក្សរ លេខ ដកឃ្លា ចុច ដាច់ និង underscore។"],
      ],
      [
        ['`unexpected end of file, expecting ";"` in nginx -t', '`unexpected end of file, expecting ";"` ក្នុង nginx -t'],
        ["The format string has an unescaped double quote.", "ខ្សែទ្រង់ទ្រាយមាន double quote ដែលមិនបាន escape។"],
        [
          "Do not add quotes inside the string; use `'...'` outside if you need `\"`.",
          "កុំបន្ថែម quote ក្នុងខ្សែ; ប្រើ `'...'` ខាងក្រៅបើត្រូវការ `\"`។",
        ],
      ],
    ],
    security: [
      PRIVACY_LOG[0],
      [
        "Values are written raw (no `escape` for LEEF text): a hostile URL that contains the delimiter can forge extra attributes. Treat SIEM fields from HTTP input as untrusted.",
        "តម្លៃត្រូវបានសរសេរឆៅ (គ្មាន `escape` សម្រាប់អត្ថបទ LEEF)៖ URL អរិភាពដែលមាន delimiter អាចក្លែងបន្ថែម attribute។ ចាត់ទុកវាល SIEM ពី HTTP input ថាមិនគួរជឿ។",
      ],
    ],
    compat: [
      [
        "IBM QRadar",
        [
          "LEEF 1.0 and 2.0 are read by IBM QRadar 7.2+ (LEEF 2.0 with the custom delimiter field). Other SIEMs may need a custom parser.",
          "LEEF 1.0 និង 2.0 ត្រូវបានអានដោយ IBM QRadar 7.2+ (LEEF 2.0 ជាមួយវាល delimiter ផ្ទាល់ខ្លួន)។ SIEM ផ្សេងអាចត្រូវការ parser ផ្ទាល់ខ្លួន។",
        ],
      ],
    ],
    verify: [
      [["Look at one event", "មើល event មួយ"], "sudo tail -n 1 /var/log/nginx/access.leef"],
      [["Show tabs (LEEF 1.0)", "បង្ហាញ tab (LEEF 1.0)"], "sudo tail -n 1 /var/log/nginx/access.leef | cat -A | head -c 300"],
    ],
    checkConfig: true,
    links: [
      [["IBM: LEEF format guide", "IBM: LEEF format guide"], "https://www.ibm.com/docs/en/dsm?topic=leef-overview"],
      [["Module ngx_http_log_module", "Module ngx_http_log_module"], `${NGINX_ORG}http/ngx_http_log_module.html`],
    ],
    related: [
      "nginx-syslog-config-generator",
      "nginx-json-log-format-generator",
      "nginx-access-log-analyzer",
      "nginx-suspicious-request-analyzer",
      "nginx-log-rotation-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ syslog
  {
    slug: "nginx-syslog-config-generator",
    overview: [
      "Sends the access and error logs of nginx to syslog (`access_log syslog:server=...`, `error_log syslog:...`) over the local socket or UDP to a remote collector, with facility, severity, tag, optional JSON format, optional local copy and a matching rsyslog receiver configuration.",
      "ផ្ញើ access log និង error log របស់ nginx ទៅ syslog (`access_log syslog:server=...`, `error_log syslog:...`) តាម socket ក្នុងម៉ាស៊ីន ឬ UDP ទៅ collector ពីចម្ងាយ ជាមួយ facility, severity, tag, ទ្រង់ទ្រាយ JSON ជាជម្រើស ច្បាប់ចម្លងក្នុងម៉ាស៊ីន និងការកំណត់ rsyslog receiver ដែលត្រូវគ្នា។",
    ],
    purpose: [
      "Central logging survives a dead server or a full disk and gives one place to search. nginx supports syslog natively since 1.7.1, but only over a unix socket or UDP: for TCP or TLS you forward from a local rsyslog, which this tool also writes.",
      "log កណ្ដាលរួចផុតពីម៉ាស៊ីនមេខូច ឬថាសពេញ ហើយផ្តល់ទីតាំងតែមួយសម្រាប់ស្វែងរក។ nginx គាំទ្រ syslog ដើមតាំងពី 1.7.1 ប៉ុន្តែតែលើ unix socket ឬ UDP ប៉ុណ្ណោះ៖ សម្រាប់ TCP ឬ TLS អ្នកបញ្ជូនបន្តពី rsyslog ក្នុងម៉ាស៊ីន ដែលឧបករណ៍នេះក៏សរសេរផងដែរ។",
    ],
    whenToUse: [
      "Use it when several nginx nodes must log centrally, in containers where files are awkward, or when a policy requires syslog. Remember that UDP can lose messages under load.",
      "ប្រើពេល nginx ច្រើន node ត្រូវ log កណ្ដាល ក្នុង container ដែលឯកសារមិនងាយស្រួល ឬពេលគោលការណ៍តម្រូវ syslog។ ចងចាំថា UDP អាចបាត់សារក្រោមបន្ទុក។",
    ],
    steps: [
      [
        "Choose the destination: `unix` (`/dev/log`) for the local rsyslog/journald, or `udp` with `host:port` of the collector.",
        "ជ្រើសគោលដៅ៖ `unix` (`/dev/log`) សម្រាប់ rsyslog/journald ក្នុងម៉ាស៊ីន ឬ `udp` ជាមួយ `host:port` របស់ collector។",
      ],
      [
        "Set facility and severity for the access log, the facility for the error log, and the tag that identifies nginx messages.",
        "កំណត់ facility និង severity សម្រាប់ access log, facility សម្រាប់ error log និង tag ដែលកំណត់អត្តសញ្ញាណសារ nginx។",
      ],
      [
        "Choose `combined` or JSON, whether to keep a local file too, and whether to produce the rsyslog snippet.",
        "ជ្រើស `combined` ឬ JSON តើរក្សាឯកសារក្នុងម៉ាស៊ីនដែរឬទេ និងតើបង្កើត snippet rsyslog ឬអត់។",
      ],
      [
        "Install the nginx part, install the rsyslog part on the collector (and open UDP 514), reload both.",
        "ដំឡើងផ្នែក nginx ដំឡើងផ្នែក rsyslog លើ collector (ហើយបើក UDP 514) reload ទាំងពីរ។",
      ],
    ],
    common: ["nginxVersion", "edition", "output"],
    options: [
      [
        "target",
        [
          "`unix` sends to a local socket, `udp` to a remote server. nginx has no TCP syslog.",
          "`unix` ផ្ញើទៅ socket ក្នុងម៉ាស៊ីន `udp` ទៅម៉ាស៊ីនមេពីចម្ងាយ។ nginx គ្មាន syslog TCP ទេ។",
        ],
        "unix",
        ["unix", "udp"],
      ],
      [
        "server",
        [
          "Remote `host:port` for UDP, for example `192.0.2.10:514` or `[2001:db8::10]:514`.",
          "`host:port` ពីចម្ងាយសម្រាប់ UDP ឧទាហរណ៍ `192.0.2.10:514` ឬ `[2001:db8::10]:514`។",
        ],
        "192.0.2.10:514",
      ],
      ["socket", ["Absolute path of the local socket (`/dev/log`).", "ផ្លូវពេញនៃ socket ក្នុងម៉ាស៊ីន (`/dev/log`)។"], "/dev/log"],
      [
        "facility",
        [
          "Syslog facility of the access log (`local0` ... `local7`, `daemon`, `user`).",
          "facility នៃ access log (`local0` ... `local7`, `daemon`, `user`)។",
        ],
        "local7",
      ],
      [
        "errorFacility",
        [
          "Facility of the error log; keep it different from the access facility so rsyslog can split them.",
          "facility នៃ error log; ទុកឲ្យខុសពី facility របស់ access ដើម្បីឲ្យ rsyslog អាចបំបែក។",
        ],
        "local6",
      ],
      [
        "tag",
        [
          "Program name in the message (`tag=nginx`), letters, digits and `_`, up to 32 characters.",
          "ឈ្មោះកម្មវិធីក្នុងសារ (`tag=nginx`) អក្សរ លេខ និង `_` រហូតដល់ 32 តួ។",
        ],
        "nginx",
      ],
      [
        "severity",
        ["Severity of access log messages (`info` is usual).", "severity នៃសារ access log (`info` ជាទូទៅ)។"],
        "info",
        ["emerg", "alert", "crit", "err", "warning", "notice", "info", "debug"],
      ],
      [
        "errorLevel",
        ["`error_log` level: `error`, `warn`, `notice`, `info`.", "កម្រិត `error_log`៖ `error`, `warn`, `notice`, `info`។"],
        "warn",
        ["error", "warn", "notice", "info"],
      ],
      [
        "format",
        ["`combined` or a JSON format (`escape=json`) for the access log.", "`combined` ឬទ្រង់ទ្រាយ JSON (`escape=json`) សម្រាប់ access log។"],
        "combined",
        ["combined", "json"],
      ],
      [
        "nohostname",
        [
          "Adds `nohostname` (nginx 1.9.7+): omit the host name from the syslog message.",
          "បន្ថែម `nohostname` (nginx 1.9.7+)៖ ដក host name ចេញពីសារ syslog។",
        ],
        "false",
      ],
      ["keepLocal", ["Also write a second `access_log` to the local file.", "ក៏សរសេរ `access_log` ទីពីរទៅឯកសារក្នុងម៉ាស៊ីន។"], "false"],
      [
        "rsyslog",
        [
          "Also produce `/etc/rsyslog.d/30-nginx.conf` (and the UDP receiver module for a remote collector).",
          "ក៏បង្កើត `/etc/rsyslog.d/30-nginx.conf` (និង module ទទួល UDP សម្រាប់ collector ពីចម្ងាយ)។",
        ],
        "true",
      ],
    ],
    directives: ["access_log", "error_log", "log_format"],
    basic: [
      ex(
        ["Local syslog socket", "syslog socket ក្នុងម៉ាស៊ីន"],
        `server {
    listen 80;
    server_name example.com;

    access_log syslog:server=unix:/dev/log,facility=local7,tag=nginx,severity=info combined;
    error_log syslog:server=unix:/dev/log,facility=local6,tag=nginx warn;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}`,
        { verify: true },
      ),
    ],
    advanced: [
      ex(
        ["Remote collector over UDP with JSON and a local copy", "collector ពីចម្ងាយតាម UDP ជាមួយ JSON និងច្បាប់ចម្លងក្នុងម៉ាស៊ីន"],
        `log_format json_syslog escape=json '{"time":"$time_iso8601","remote_addr":"$remote_addr","request":"$request","status":$status,"bytes":$body_bytes_sent,"request_time":$request_time}';

server {
    listen 80;
    server_name example.com;

    access_log syslog:server=198.51.100.5:514,facility=local7,tag=nginx,severity=info,nohostname json_syslog;
    access_log /var/log/nginx/access.log json_syslog;
    error_log syslog:server=198.51.100.5:514,facility=local6,tag=nginx,nohostname warn;

    location / {
        root /var/www/html;
        try_files $uri $uri/ =404;
    }
}`,
      ),
      ex(
        ["rsyslog on the collector", "rsyslog លើ collector"],
        `# /etc/rsyslog.d/30-nginx.conf
module(load="imudp")
input(type="imudp" port="514")

if $syslogfacility-text == 'local7' and $programname == 'nginx' then /var/log/nginx-remote/access.log
if $syslogfacility-text == 'local6' and $programname == 'nginx' then /var/log/nginx-remote/error.log
& stop

# then: mkdir -p /var/log/nginx-remote && systemctl restart rsyslog`,
        { lang: "text" },
      ),
    ],
    useCases: [
      [
        "Collect logs of ten nginx containers in one rsyslog or Graylog server.",
        "ប្រមូល log របស់ nginx container ដប់ក្នុង rsyslog ឬ Graylog server មួយ។",
      ],
      [
        "Keep logs when a compromised server's disk is wiped: the copy is already elsewhere.",
        "រក្សា log ពេលថាសរបស់ម៉ាស៊ីនមេដែលត្រូវបានលួចចូលត្រូវបានលុប៖ ច្បាប់ចម្លងនៅកន្លែងផ្សេងរួចហើយ។",
      ],
    ],
    practices: [
      [
        "Use the local socket and let rsyslog forward over TCP/TLS (`omfwd` with `StreamDriver`), because nginx's own UDP can drop lines.",
        "ប្រើ socket ក្នុងម៉ាស៊ីន ហើយឲ្យ rsyslog បញ្ជូនបន្តតាម TCP/TLS (`omfwd` ជាមួយ `StreamDriver`) ព្រោះ UDP របស់ nginx អាចធ្លាក់បន្ទាត់។",
      ],
      [
        "Use different facilities for access and error logs so they can be routed separately.",
        "ប្រើ facility ផ្សេងគ្នាសម្រាប់ access និង error log ដើម្បីឲ្យអាចបញ្ជូនដោយឡែក។",
      ],
      ["Keep `keepLocal` on while you set it up, then remove it.", "ទុក `keepLocal` បើកពេលរៀបចំ រួចដកចេញ។"],
    ],
    errors: [
      [
        ["Nothing arrives at the collector", "គ្មានអ្វីមកដល់ collector"],
        ["UDP 514 blocked, rsyslog `imudp` not loaded, or wrong address.", "UDP 514 ត្រូវបានទប់ `imudp` របស់ rsyslog មិនត្រូវបានផ្ទុក ឬអាសយដ្ឋានខុស។"],
        [
          "`sudo tcpdump -ni any udp port 514` on the collector; open the firewall; `logger -n 198.51.100.5 -P 514 test`.",
          "`sudo tcpdump -ni any udp port 514` លើ collector; បើក firewall; `logger -n 198.51.100.5 -P 514 test`។",
        ],
      ],
      [
        ['`unknown directive` / `invalid parameter "syslog:server..."`', '`unknown directive` / `invalid parameter "syslog:server..."`'],
        ["nginx older than 1.7.1 (the tool refuses to generate it).", "nginx ចាស់ជាង 1.7.1 (ឧបករណ៍បដិសេធមិនបង្កើត)។"],
        ["Upgrade nginx.", "ធ្វើបច្ចុប្បន្នភាព nginx។"],
      ],
      [
        ["`sendmsg() failed (111: Connection refused)` in the error log", "`sendmsg() failed (111: Connection refused)` ក្នុង error log"],
        [
          "The local syslog socket does not exist (nginx in a container without `/dev/log`).",
          "socket syslog ក្នុងម៉ាស៊ីនមិនមាន (nginx ក្នុង container ដែលគ្មាន `/dev/log`)។",
        ],
        ["Mount `/dev/log` into the container or use the UDP destination.", "mount `/dev/log` ចូលក្នុង container ឬប្រើគោលដៅ UDP។"],
      ],
    ],
    security: [
      [
        "Syslog over UDP is clear text and unauthenticated: send it only over a trusted network or VPN; anyone can spoof messages.",
        "Syslog តាម UDP ជាអក្សរច្បាស់ និងគ្មានការផ្ទៀងផ្ទាត់៖ ផ្ញើតែលើបណ្តាញដែលទុកចិត្ត ឬ VPN; អ្នកណាក៏អាចក្លែងសារបាន។",
      ],
      PRIVACY_LOG[0],
      [
        "Restrict UDP 514 on the collector to the nginx hosts with the firewall.",
        "ដាក់កំហិត UDP 514 លើ collector ត្រឹមម៉ាស៊ីន nginx ដោយ firewall។",
      ],
    ],
    compat: [
      [
        "nginx 1.7.1",
        [
          "`syslog:` in `access_log` and `error_log` needs 1.7.1; `nohostname` needs 1.9.7; JSON `escape` needs 1.11.8. No TCP syslog in nginx.",
          "`syslog:` ក្នុង `access_log` និង `error_log` ត្រូវការ 1.7.1; `nohostname` ត្រូវការ 1.9.7; JSON `escape` ត្រូវការ 1.11.8។ nginx គ្មាន syslog TCP ទេ។",
        ],
      ],
    ],
    verify: [
      [
        ["Send a test message to the collector", "ផ្ញើសារសាកល្បងទៅ collector"],
        "logger -n 198.51.100.5 -P 514 -p local7.info -t nginx 'syslog test'",
      ],
      [["See messages arrive", "មើលសារមកដល់"], "sudo tail -f /var/log/nginx-remote/access.log"],
    ],
    checkConfig: true,
    links: [
      [["Logging to syslog (nginx docs)", "Logging to syslog (nginx docs)"], `${NGINX_ORG}syslog.html`],
      [["RFC 5424: Syslog protocol", "RFC 5424: Syslog protocol"], "https://www.rfc-editor.org/rfc/rfc5424"],
      [["rsyslog documentation", "ឯកសារ rsyslog"], "https://www.rsyslog.com/doc/"],
    ],
    related: [
      "nginx-log-format-generator",
      "nginx-json-log-format-generator",
      "nginx-leef-log-format-generator",
      "nginx-log-rotation-generator",
      "nginx-error-log-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ log rotation
  {
    slug: "nginx-log-rotation-generator",
    overview: [
      "Creates a `logrotate` file for the nginx logs with frequency, number of kept files, size trigger, compression, date extension, owner and mode, and the right way to make nginx reopen its logs (`kill -USR1`, `nginx -s reopen` or `copytruncate`). The result is syntax-checked and comes with install and dry-run commands.",
      "បង្កើតឯកសារ `logrotate` សម្រាប់ log របស់ nginx ជាមួយប្រេកង់ ចំនួនឯកសារដែលរក្សា ចំណុចកេះតាមទំហំ ការបង្ហាប់ date extension owner និង mode និងវិធីត្រឹមត្រូវដើម្បីឲ្យ nginx បើក log ឡើងវិញ (`kill -USR1`, `nginx -s reopen` ឬ `copytruncate`)។ លទ្ធផលត្រូវបានពិនិត្យ syntax ហើយមក​ជាមួយ command ដំឡើងនិង dry-run។",
    ],
    purpose: [
      "Unrotated logs grow until the disk is full and the server stops. A rotation file without the reopen step is just as bad: nginx keeps writing into the renamed file and the new file stays empty.",
      "log ដែលមិនបង្វិលកើនរហូតថាសពេញ ហើយម៉ាស៊ីនមេឈប់។ ឯកសារបង្វិលដែលគ្មានជំហានបើកឡើងវិញក៏អាក្រក់ដូចគ្នា៖ nginx បន្តសរសេរក្នុងឯកសារដែលបានប្តូរឈ្មោះ ហើយឯកសារថ្មីនៅទទេ។",
    ],
    whenToUse: [
      "Use it on every host that writes nginx logs to files. Official packages ship a logrotate file; use this tool to tune retention, add `maxsize` for busy sites, or build one for custom log paths.",
      "ប្រើលើម៉ាស៊ីនទាំងអស់ដែលសរសេរ log nginx ទៅឯកសារ។ កញ្ចប់ផ្លូវការមានឯកសារ logrotate រួចហើយ; ប្រើឧបករណ៍នេះដើម្បីកែតម្រូវការរក្សា បន្ថែម `maxsize` សម្រាប់គេហទំព័រមមាញឹក ឬបង្កើតមួយសម្រាប់ផ្លូវ log ផ្ទាល់ខ្លួន។",
    ],
    steps: [
      [
        "Enter the log glob (`/var/log/nginx/*.log`), frequency and how many rotated files to keep.",
        "បញ្ចូល glob របស់ log (`/var/log/nginx/*.log`) ប្រេកង់ និងចំនួនឯកសារបង្វិលដែលត្រូវរក្សា។",
      ],
      [
        "Optionally set `maxsize` so a huge log rotates before the next daily run.",
        "កំណត់ `maxsize` ជាជម្រើស ដើម្បីឲ្យ log ធំបង្វិលមុនការដំណើរការប្រចាំថ្ងៃបន្ទាប់។",
      ],
      [
        "Choose compression, owner/group, mode and the PID file; keep the reopen method `usr1`.",
        "ជ្រើសការបង្ហាប់ owner/group mode និង PID file; ទុកវិធីបើកឡើងវិញ `usr1`។",
      ],
      [
        "Save as `/etc/logrotate.d/nginx`, run the dry run `logrotate -d`, then force once with `-f` to see a real rotation.",
        "រក្សាទុកជា `/etc/logrotate.d/nginx` ដំណើរការ dry run `logrotate -d` បន្ទាប់មកបង្ខំម្តងដោយ `-f` ដើម្បីមើលការបង្វិលពិត។",
      ],
    ],
    common: ["nginxVersion", "edition"],
    options: [
      [
        "logs",
        ["Absolute path or glob of the logs to rotate (no spaces).", "ផ្លូវពេញ ឬ glob នៃ log ដែលត្រូវបង្វិល (គ្មានដកឃ្លា)។"],
        "/var/log/nginx/*.log",
      ],
      ["frequency", ["`daily`, `weekly` or `monthly`.", "`daily`, `weekly` ឬ `monthly`។"], "daily", ["daily", "weekly", "monthly"]],
      ["rotate", ["How many rotated files to keep (`rotate 14`).", "ចំនួនឯកសារបង្វិលដែលត្រូវរក្សា (`rotate 14`)។"], "14", ["1-3650"]],
      [
        "maxsize",
        [
          "Also rotate when a log exceeds this size (for example `500M`), even before the schedule.",
          "ក៏បង្វិលពេល log លើសទំហំនេះ (ឧទាហរណ៍ `500M`) ទោះមុនកាលវិភាគ។",
        ],
        "",
      ],
      ["compress", ["`compress`: gzip old logs.", "`compress`៖ បង្ហាប់ log ចាស់ដោយ gzip។"], "true"],
      [
        "delaycompress",
        [
          "`delaycompress`: keep the newest rotated file uncompressed for one cycle (needed when a process may still write to it).",
          "`delaycompress`៖ ទុកឯកសារបង្វិលថ្មីបំផុតមិនបង្ហាប់មួយវដ្ត (ត្រូវការពេលដំណើរការអាចនៅសរសេរក្នុងវា)។",
        ],
        "true",
      ],
      ["dateext", ["`dateext`: file names end with the date instead of a number.", "`dateext`៖ ឈ្មោះឯកសារបញ្ចប់ដោយកាលបរិច្ឆេទជំនួសលេខ។"], "false"],
      [
        "owner",
        ["User and group of the new log file (`create 0640 nginx adm`).", "អ្នកប្រើនិងក្រុមនៃឯកសារ log ថ្មី (`create 0640 nginx adm`)។"],
        "nginx adm",
      ],
      ["mode", ["Permissions of the new file.", "សិទ្ធិនៃឯកសារថ្មី។"], "0640", ["0640", "0644", "0600"]],
      [
        "pidFile",
        ["PID file of the master process for `kill -USR1`.", "PID file របស់ master process សម្រាប់ `kill -USR1`។"],
        "/run/nginx.pid",
      ],
      [
        "method",
        [
          "`usr1`: `kill -USR1 $(cat pid)` (recommended). `reopen`: `nginx -s reopen`. `copytruncate`: copy and truncate without a signal; lines written during the copy can be lost.",
          "`usr1`៖ `kill -USR1 $(cat pid)` (ណែនាំ)។ `reopen`៖ `nginx -s reopen`។ `copytruncate`៖ ចម្លងនិងកាត់ឲ្យទទេដោយគ្មានសញ្ញា; បន្ទាត់ដែលសរសេរពេលចម្លងអាចបាត់។",
        ],
        "usr1",
        ["usr1", "reopen", "copytruncate"],
      ],
    ],
    basic: [
      ex(
        ["Daily rotation, 14 files, gzip", "បង្វិលប្រចាំថ្ងៃ 14 ឯកសារ gzip"],
        `/var/log/nginx/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 nginx adm
    sharedscripts
    postrotate
        [ -s /run/nginx.pid ] && kill -USR1 "$(cat /run/nginx.pid)"
    endscript
}`,
        {
          lang: "text",
          description: [
            "Save as `/etc/logrotate.d/nginx`. Debian and Ubuntu use `www-data adm`.",
            "រក្សាទុកជា `/etc/logrotate.d/nginx`។ Debian និង Ubuntu ប្រើ `www-data adm`។",
          ],
        },
      ),
    ],
    advanced: [
      ex(
        ["Busy server: also rotate at 500M, keep 30 days with dates", "ម៉ាស៊ីនមមាញឹក៖ ក៏បង្វិលនៅ 500M រក្សា 30 ថ្ងៃជាមួយកាលបរិច្ឆេទ"],
        `/var/log/nginx/*.log {
    daily
    missingok
    rotate 30
    maxsize 500M
    compress
    delaycompress
    notifempty
    dateext
    create 0640 nginx adm
    sharedscripts
    postrotate
        [ -s /run/nginx.pid ] && kill -USR1 "$(cat /run/nginx.pid)"
    endscript
}`,
        { lang: "text" },
      ),
      ex(
        ["Install, dry run, force", "ដំឡើង dry run បង្ខំ"],
        `sudo cp nginx.logrotate /etc/logrotate.d/nginx
sudo logrotate -d /etc/logrotate.d/nginx
sudo logrotate -f /etc/logrotate.d/nginx
ls -l /var/log/nginx/`,
        {
          lang: "bash",
          output: "reading config file /etc/logrotate.d/nginx\nrotating pattern: /var/log/nginx/*.log  after 1 days (14 rotations)\n...",
        },
      ),
    ],
    useCases: [
      ["Stop `/var/log` from filling up on a busy proxy with `maxsize`.", "បញ្ឈប់ `/var/log` មិនឲ្យពេញលើ proxy មមាញឹកដោយ `maxsize`។"],
      ["Keep 30 days of compressed logs for audits with date names.", "រក្សា log បង្ហាប់ 30 ថ្ងៃសម្រាប់សវនកម្មជាមួយឈ្មោះកាលបរិច្ឆេទ។"],
    ],
    practices: [
      ["Always test with `logrotate -d` before the first real run.", "សាកល្បងដោយ `logrotate -d` ជានិច្ចមុនការដំណើរការពិតលើកដំបូង។"],
      [
        "Use `sharedscripts` so the reopen runs once for all matching logs, not once per file.",
        "ប្រើ `sharedscripts` ដើម្បីឲ្យការបើកឡើងវិញដំណើរការម្តងសម្រាប់ log ទាំងអស់ មិនមែនម្តងក្នុងមួយឯកសារ។",
      ],
      [
        "With Docker log to stdout and let the runtime rotate (`--log-opt max-size`); this file is for hosts that write files.",
        "ជាមួយ Docker log ទៅ stdout ហើយឲ្យ runtime បង្វិល (`--log-opt max-size`); ឯកសារនេះសម្រាប់ម៉ាស៊ីនដែលសរសេរឯកសារ។",
      ],
    ],
    errors: [
      [
        ["The new log stays empty, the old file keeps growing", "log ថ្មីនៅទទេ ឯកសារចាស់បន្តកើន"],
        ["nginx was not told to reopen its files after the rename.", "nginx មិនត្រូវបានប្រាប់ឲ្យបើកឯកសារឡើងវិញក្រោយប្តូរឈ្មោះ។"],
        [
          "Keep the `postrotate` script (`kill -USR1`) and check the PID file path.",
          "ទុក script `postrotate` (`kill -USR1`) ហើយពិនិត្យផ្លូវ PID file។",
        ],
      ],
      [
        [
          '`error: skipping "..." because parent directory has insecure permissions`',
          '`error: skipping "..." because parent directory has insecure permissions`',
        ],
        [
          "`/var/log/nginx` is writable by a group that logrotate does not trust.",
          "`/var/log/nginx` អាចសរសេរបានដោយក្រុមដែល logrotate មិនទុកចិត្ត។",
        ],
        [
          "Add `su nginx adm` to the block or fix the directory mode (`chmod 750`).",
          "បន្ថែម `su nginx adm` ទៅ block ឬកែ mode ថត (`chmod 750`)។",
        ],
      ],
      [
        ["`kill: usage` or `No such process` in postrotate", "`kill: usage` ឬ `No such process` ក្នុង postrotate"],
        ["The PID file path is wrong or nginx is not running.", "ផ្លូវ PID file ខុស ឬ nginx មិនដំណើរការ។"],
        [
          "Check `nginx -V 2>&1 | grep -o 'pid-path=[^ ]*'`; the tool guards the call with `[ -s file ]`.",
          "ពិនិត្យ `nginx -V 2>&1 | grep -o 'pid-path=[^ ]*'`; ឧបករណ៍ការពារការហៅដោយ `[ -s file ]`។",
        ],
      ],
    ],
    security: [
      [
        "Keep new log files at `0640` and group `adm`: logs contain IP addresses and URLs.",
        "ទុកឯកសារ log ថ្មីនៅ `0640` និងក្រុម `adm`៖ log មានអាសយដ្ឋាន IP និង URL។",
      ],
      [
        "`copytruncate` can lose or duplicate lines; prefer the signal method on servers that audit access.",
        "`copytruncate` អាចបាត់ ឬស្ទួនបន្ទាត់; ពេញចិត្តវិធីសញ្ញាលើម៉ាស៊ីនមេដែលធ្វើសវនកម្មការចូលប្រើ។",
      ],
      [
        "Retention is also a privacy decision: delete logs after the period your policy allows.",
        "ការរក្សាក៏ជាការសម្រេចចិត្តអំពីឯកជនភាពផងដែរ៖ លុប log បន្ទាប់ពីរយៈពេលដែលគោលការណ៍របស់អ្នកអនុញ្ញាត។",
      ],
    ],
    verify: [
      [["Dry run", "dry run"], "sudo logrotate -d /etc/logrotate.d/nginx"],
      [
        ["Force one rotation and check the new file receives lines", "បង្ខំការបង្វិលមួយ ហើយពិនិត្យថាឯកសារថ្មីទទួលបន្ទាត់"],
        "sudo logrotate -f /etc/logrotate.d/nginx && curl -s -o /dev/null http://localhost/ && sudo tail -n 1 /var/log/nginx/access.log",
      ],
    ],
    compat: [
      [
        "logrotate 3.x",
        [
          "Uses standard directives (`maxsize` needs logrotate 3.8+). Works with nginx 1.18 - 1.29, Open Source and Plus.",
          "ប្រើ directive ស្តង់ដា (`maxsize` ត្រូវការ logrotate 3.8+)។ ដំណើរការជាមួយ nginx 1.18 - 1.29 Open Source និង Plus។",
        ],
      ],
    ],
    links: [
      [["logrotate(8) manual", "ឯកសារណែនាំ logrotate(8)"], "https://man7.org/linux/man-pages/man8/logrotate.8.html"],
      [["Control nginx (signals, reopen)", "ត្រួតពិនិត្យ nginx (signal, reopen)"], `${NGINX_ORG}control.html`],
    ],
    related: [
      "nginx-log-format-generator",
      "nginx-syslog-config-generator",
      "nginx-cron-schedule-generator",
      "nginx-management-command-generator",
      "nginx-access-log-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ access log analyzer
  {
    slug: "nginx-access-log-analyzer",
    overview: [
      "Reads an nginx access log (combined, JSON lines, LEEF or any custom `log_format`) in your browser and reports requests, unique IPs, error rates, top paths, client IPs, methods, user agents, status classes, traffic over time, cache hit ratio and findings with fixes. Files up to 200 MB, `.gz` supported.",
      "អាន nginx access log (combined, JSON lines, LEEF ឬ `log_format` ផ្ទាល់ខ្លួនណាមួយ) ក្នុងកម្មវិធីរុករក ហើយរាយការណ៍សំណើ IP ខុសគ្នា អត្រាកំហុស path កំពូល IP របស់ client method user agent ថ្នាក់ status ចរាចរណ៍តាមពេល អត្រា cache hit និងការរកឃើញជាមួយវិធីជួសជុល។ ឯកសាររហូតដល់ 200 MB គាំទ្រ `.gz`។",
    ],
    purpose: [
      "It answers the first questions of every incident: how much traffic, how many errors, from whom, on which paths, and is anything abnormal. It gives the overview that the specialised analyzers (status, traffic, response time, IP, upstream, suspicious) then drill into.",
      "វាឆ្លើយសំណួរដំបូងនៃគ្រប់ឧប្បត្តិហេតុ៖ ចរាចរណ៍ប៉ុន្មាន កំហុសប៉ុន្មាន ពីអ្នកណា លើ path ណា និងមានអ្វីមិនប្រក្រតីឬទេ។ វាផ្តល់ទិដ្ឋភាពទូទៅដែល analyzer ឯកទេស (status, traffic, response time, IP, upstream, suspicious) ជីកស៊ីជម្រៅបន្ត។",
    ],
    whenToUse: [
      "Use it after an incident, before a capacity decision, or as a weekly health look. Paste the last few thousand lines (`tail -n 5000`) or open the whole file.",
      "ប្រើក្រោយឧប្បត្តិហេតុ មុនការសម្រេចចិត្តអំពីសមត្ថភាព ឬជាការមើលសុខភាពប្រចាំសប្តាហ៍។ បិទភ្ជាប់ពីរបីពាន់បន្ទាត់ចុងក្រោយ (`tail -n 5000`) ឬបើកឯកសារទាំងមូល។",
    ],
    steps: [
      [
        "Copy lines from the server: `sudo tail -n 5000 /var/log/nginx/access.log`, or choose Open file for a big file or a `.gz` archive.",
        "ចម្លងបន្ទាត់ពីម៉ាស៊ីនមេ៖ `sudo tail -n 5000 /var/log/nginx/access.log` ឬជ្រើស Open file សម្រាប់ឯកសារធំ ឬ archive `.gz`។",
      ],
      [
        "Leave the format on `auto`; pick `custom` and paste your `log_format` if your lines are unusual.",
        "ទុកទ្រង់ទ្រាយលើ `auto`; ជ្រើស `custom` ហើយបិទភ្ជាប់ `log_format` របស់អ្នកបើបន្ទាត់ខុសធម្មតា។",
      ],
      [
        "Read the summary, then the findings (severity, explanation, fix), then the tables and charts.",
        "អានសង្ខេប បន្ទាប់មកការរកឃើញ (ភាពធ្ងន់ធ្ងរ ការពន្យល់ វិធីជួសជុល) បន្ទាប់មកតារាងនិងក្រាហ្វ។",
      ],
      [
        "Drill down with the status, traffic, response time, IP, upstream or suspicious request analyzer.",
        "ជីកស៊ីជម្រៅដោយ analyzer status, traffic, response time, IP, upstream ឬ suspicious request។",
      ],
    ],
    options: [...LOG_OPTIONS, TOP_N],
    directives: ["log_format", "access_log"],
    basic: [
      ex(["Sample log lines the tool understands", "បន្ទាត់ log គំរូដែលឧបករណ៍យល់"], SAMPLE_LOG_LINES, {
        lang: "text",
        description: [
          "Combined format plus `request_time=`, `upstream_response_time=`, `upstream_addr=` and `upstream_status=` key=value fields. The 502 line shows an upstream retry (`504, 200`).",
          "ទ្រង់ទ្រាយ combined បូកវាល key=value `request_time=`, `upstream_response_time=`, `upstream_addr=` និង `upstream_status=`។ បន្ទាត់ 502 បង្ហាញការសាកល្បង upstream ម្តងទៀត (`504, 200`)។",
        ],
        output:
          "requests 3 | unique IPs 2 | errors 5xx 1\n[high] Elevated 5xx server error rate (33.3%): 1 of 3 requests returned 5xx server errors.",
      }),
    ],
    advanced: [
      ex(
        ["Prepare a big log on the server", "រៀបចំ log ធំលើម៉ាស៊ីនមេ"],
        `# last hour of a rotated log set, compressed to upload in the browser file picker
sudo sh -c 'zcat -f /var/log/nginx/access.log.2.gz /var/log/nginx/access.log.1 /var/log/nginx/access.log' | awk -v d="$(date -u -d '1 hour ago' '+%d/%b/%Y:%H')" '$4 >= "[" d' | gzip > /tmp/access-last-hour.gz
ls -lh /tmp/access-last-hour.gz`,
        {
          lang: "bash",
          description: [
            "Then open `/tmp/access-last-hour.gz` with Open file; it is decompressed in the browser.",
            "បន្ទាប់មកបើក `/tmp/access-last-hour.gz` ដោយ Open file; វាត្រូវបានពន្លាក្នុងកម្មវិធីរុករក។",
          ],
        },
      ),
      ex(["The log format that gives the richest report", "ទ្រង់ទ្រាយ log ដែលផ្តល់របាយការណ៍សម្បូរបំផុត"], TIMING_FORMAT),
    ],
    useCases: [
      ["Find out which IP or bot is responsible for a traffic jump.", "រកថា IP ឬ bot ណាទទួលខុសត្រូវចំពោះការកើនឡើងចរាចរណ៍។"],
      ["Check the 5xx rate after a deployment.", "ពិនិត្យអត្រា 5xx ក្រោយ deploy។"],
      [
        "Confirm that the cache works through the cache hit ratio (needs `upstream_cache_status`).",
        "បញ្ជាក់ថា cache ដំណើរការតាមអត្រា cache hit (ត្រូវការ `upstream_cache_status`)។",
      ],
    ],
    practices: [
      [
        "Log timings (`$request_time`, upstream fields): without them the response time and upstream views stay empty.",
        "កត់ត្រាពេលវេលា (`$request_time` វាល upstream)៖ បើគ្មាន ទិដ្ឋភាពពេលឆ្លើយ និង upstream នៅទទេ។",
      ],
      [
        "Analyze a period with a known cause (the incident window), not a month of mixed data.",
        "វិភាគរយៈពេលដែលមានមូលហេតុស្គាល់ (ផ្ទៃពេលឧប្បត្តិហេតុ) មិនមែនទិន្នន័យលាយមួយខែ។",
      ],
      [
        "If your site is behind a CDN, log `$http_x_forwarded_for` or use the realip module, or every IP is the CDN's.",
        "បើគេហទំព័រអ្នកនៅក្រោយ CDN log `$http_x_forwarded_for` ឬប្រើ module realip បើមិនដូច្នេះ IP ទាំងអស់ជារបស់ CDN។",
      ],
    ],
    errors: [
      [
        ["`No line could be parsed`", "`No line could be parsed`"],
        [
          "The format is not one of the detected ones, or you pasted the error log.",
          "ទ្រង់ទ្រាយមិនមែនជាមួយក្នុងចំណោមដែលរកឃើញ ឬអ្នកបានបិទភ្ជាប់ error log។",
        ],
        [
          "Select `custom` and paste the `log_format` line (`sudo nginx -T | grep -A3 log_format`); use the Error Log Analyzer for error logs.",
          "ជ្រើស `custom` ហើយបិទភ្ជាប់បន្ទាត់ `log_format` (`sudo nginx -T | grep -A3 log_format`); ប្រើ Error Log Analyzer សម្រាប់ error log។",
        ],
      ],
      [
        ["Some lines are skipped", "បន្ទាត់ខ្លះត្រូវបានរំលង"],
        ["Truncated lines or mixed formats (two `log_format` in one file).", "បន្ទាត់ដែលកាត់ ឬទ្រង់ទ្រាយលាយ (`log_format` ពីរក្នុងឯកសារតែមួយ)។"],
        [
          "Check the skipped count in the summary and the first skipped sample; analyze each format separately.",
          "ពិនិត្យចំនួនរំលងក្នុងសង្ខេប និងគំរូរំលងដំបូង; វិភាគទ្រង់ទ្រាយនីមួយៗដោយឡែក។",
        ],
      ],
      [
        ["The browser is slow with a very large file", "កម្មវិធីរុករកយឺតជាមួយឯកសារធំខ្លាំង"],
        ["More than 200 MB or millions of distinct paths.", "លើស 200 MB ឬ path ខុសគ្នារាប់លាន។"],
        [
          "Filter first (`grep ' 5[0-9][0-9] '`, a time window) and open the smaller file.",
          "ចម្រោះមុន (`grep ' 5[0-9][0-9] '` ផ្ទៃពេល) ហើយបើកឯកសារតូចជាង។",
        ],
      ],
    ],
    security: PRIVACY_LOG,
    limitations: [
      [
        "Counts are computed from the lines you provide, not from live traffic. IP and path tables keep up to 100000 distinct values; further requests count only in totals.",
        "ចំនួនត្រូវបានគណនាពីបន្ទាត់ដែលអ្នកផ្តល់ មិនមែនពីចរាចរណ៍ផ្ទាល់ទេ។ តារាង IP និង path រក្សាតម្លៃខុសគ្នារហូតដល់ 100000; សំណើបន្ថែមរាប់តែក្នុងសរុប។",
      ],
    ],
    verify: [
      [
        ["Quick numbers on the server to compare", "លេខរហ័សលើម៉ាស៊ីនមេដើម្បីប្រៀបធៀប"],
        "sudo awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head",
      ],
      [["Top client IPs", "IP របស់ client កំពូល"], "sudo awk '{print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head"],
    ],
    compat: [
      [
        "nginx 1.18 - 1.29",
        [
          "Reads logs of any nginx version and edition; fields appear when the `log_format` writes them. NGINX Plus logs are the same format.",
          "អាន log នៃកំណែនិង edition nginx ណាក៏បាន; វាលលេចឡើងពេល `log_format` សរសេរវា។ log របស់ NGINX Plus មានទ្រង់ទ្រាយដូចគ្នា។",
        ],
      ],
    ],
    links: [
      [["Module ngx_http_log_module", "Module ngx_http_log_module"], `${NGINX_ORG}http/ngx_http_log_module.html`],
      [["Alphabetical index of variables", "លិបិក្រមអថេរតាមអក្ខរក្រម"], `${NGINX_ORG}varindex.html`],
    ],
    related: [
      "nginx-http-status-code-analyzer",
      "nginx-request-traffic-analyzer",
      "nginx-response-time-analyzer",
      "nginx-ip-traffic-analyzer",
      "nginx-suspicious-request-analyzer",
      "nginx-log-format-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ error log analyzer
  {
    slug: "nginx-error-log-analyzer",
    overview: [
      "Parses the nginx `error.log` (`2026/12/23 02:10:11 [error] 1234#1234: *5 message, client: ..., server: ..., request: ...`), groups similar messages, ranks them by level and count and explains the common ones: `connect() failed (111)`, `upstream timed out (110)`, `open() ... failed (2)`, `SSL_do_handshake() failed`, `client intended to send too large body`, `bind() ... failed (98)` and more.",
      "វិភាគ `error.log` របស់ nginx (`2026/12/23 02:10:11 [error] 1234#1234: *5 message, client: ..., server: ..., request: ...`) ដាក់ក្រុមសារស្រដៀងគ្នា តម្រៀបតាមកម្រិតនិងចំនួន ហើយពន្យល់សារទូទៅ៖ `connect() failed (111)`, `upstream timed out (110)`, `open() ... failed (2)`, `SSL_do_handshake() failed`, `client intended to send too large body`, `bind() ... failed (98)` និងច្រើនទៀត។",
    ],
    purpose: [
      "A busy error log is thousands of lines; most are the same few problems with different numbers. Grouping by the normalised message (numbers, quoted values and addresses removed) shows the five issues that matter and when they started.",
      "error log ដែលមមាញឹកមានរាប់ពាន់បន្ទាត់; ភាគច្រើនជាបញ្ហាតិចតួចដដែលដែលមានលេខខុសគ្នា។ ការដាក់ក្រុមតាមសារដែលធ្វើឲ្យធម្មតា (លុបលេខ តម្លៃក្នុង quote និងអាសយដ្ឋាន) បង្ហាញបញ្ហាប្រាំដែលសំខាន់ និងពេលវាចាប់ផ្តើម។",
    ],
    whenToUse: [
      "Use it when users report `502`, `504` or `500`, after a deployment, or when the error log grows fast. For one message you do not understand, use the Error Troubleshooter.",
      "ប្រើពេលអ្នកប្រើរាយការណ៍ `502`, `504` ឬ `500` ក្រោយ deploy ឬពេល error log កើនលឿន។ សម្រាប់សារមួយដែលអ្នកមិនយល់ ប្រើ Error Troubleshooter។",
    ],
    steps: [
      [
        "Copy the log: `sudo tail -n 3000 /var/log/nginx/error.log`, or open the file.",
        "ចម្លង log៖ `sudo tail -n 3000 /var/log/nginx/error.log` ឬបើកឯកសារ។",
      ],
      ["Choose how many rows each table shows (`topN`).", "ជ្រើសចំនួនជួរដែលតារាងនីមួយៗបង្ហាញ (`topN`)។"],
      [
        "Start with `emerg`, `alert` and `crit` findings: they mean nginx could not start or lost a worker.",
        "ចាប់ផ្តើមជាមួយការរកឃើញ `emerg`, `alert` និង `crit`៖ វាមានន័យថា nginx មិនអាចចាប់ផ្តើម ឬបាត់ worker។",
      ],
      [
        "Apply the numbered fixes, reload, and analyze a fresh log to see that the count drops.",
        "អនុវត្តវិធីជួសជុលតាមលេខ reload ហើយវិភាគ log ថ្មីដើម្បីមើលថាចំនួនធ្លាក់ចុះ។",
      ],
    ],
    options: [
      [
        "input",
        [
          "The error log: paste lines or open a file (up to 200 MB). Parsed in the browser.",
          "error log៖ បិទភ្ជាប់បន្ទាត់ ឬបើកឯកសារ (រហូតដល់ 200 MB)។ វិភាគក្នុងកម្មវិធីរុករក។",
        ],
      ],
      ["topN", ["Rows in each table.", "ចំនួនជួរក្នុងតារាងនីមួយៗ។"], "10", ["3-100"]],
    ],
    directives: ["error_log"],
    basic: [
      ex(
        ["Four typical error lines", "បន្ទាត់កំហុសធម្មតាបួន"],
        `2026/12/23 02:10:11 [error] 1234#1234: *5 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.9, server: example.com, request: "GET /api/items HTTP/1.1", upstream: "http://127.0.0.1:3000/api/items", host: "example.com"
2026/12/23 02:12:44 [warn] 1234#1234: *15 an upstream response is buffered to a temporary file /var/cache/nginx/proxy_temp/3/00/0000000003 while reading upstream, client: 203.0.113.20, server: example.com, request: "GET /report.csv HTTP/1.1"
2026/12/23 02:13:09 [error] 1234#1234: *20 upstream timed out (110: Connection timed out) while reading response header from upstream, client: 203.0.113.20, server: example.com, request: "GET /slow HTTP/1.1"
2026/12/23 02:14:00 [emerg] 1#1: bind() to 0.0.0.0:80 failed (98: Address already in use)`,
        {
          lang: "text",
          output:
            "[critical] Address already in use\n[high] Upstream connection refused\n[high] Upstream read timeout\n[info] Upstream response buffered to disk",
        },
      ),
    ],
    advanced: [
      ex(
        ["Extract only the interesting levels before analysis", "ដកស្រង់តែកម្រិតដែលគួរឲ្យចាប់អារម្មណ៍មុនវិភាគ"],
        `sudo grep -E '\\[(emerg|alert|crit|error)\\]' /var/log/nginx/error.log | tail -n 5000 > /tmp/errors.log
# errors of today only
sudo grep "$(date +%Y/%m/%d)" /var/log/nginx/error.log | grep -E '\\[(crit|error)\\]' | tail -n 5000`,
        { lang: "bash" },
      ),
    ],
    useCases: [
      [
        "Find that 90% of the errors are one dead backend (`connect() failed (111)`).",
        "រកឃើញថា 90% នៃកំហុសគឺ backend ដែលស្លាប់មួយ (`connect() failed (111)`)។",
      ],
      [
        "Spot permission problems after a deploy (`open() ... failed (13: Permission denied)`).",
        "ចាប់បញ្ហាសិទ្ធិក្រោយ deploy (`open() ... failed (13: Permission denied)`)។",
      ],
      [
        "See repeated `SSL_do_handshake()` failures that point at bad certificates or scanners.",
        "មើលការបរាជ័យ `SSL_do_handshake()` ដដែលៗដែលចង្អុលទៅ certificate មិនល្អ ឬ scanner។",
      ],
    ],
    practices: [
      [
        "Run the error log at `warn` in production; `info` and `debug` hide the real problems in noise.",
        "ដំណើរការ error log នៅ `warn` ក្នុង production; `info` និង `debug` លាក់បញ្ហាពិតក្នុងសំឡេងរំខាន។",
      ],
      [
        "Always read the `upstream:` and `request:` attributes of the first line of a group: they tell which backend and URL.",
        "អានគុណលក្ខណៈ `upstream:` និង `request:` នៃបន្ទាត់ដំបូងនៃក្រុមជានិច្ច៖ វាប្រាប់ backend និង URL។",
      ],
      ["Match the time of the first error with a deployment or a certificate renewal.", "ផ្គូផ្គងពេលនៃកំហុសដំបូងជាមួយ deploy ឬការបន្ត certificate។"],
    ],
    errors: [
      [
        ['"lines did not match the error log format"', '"lines did not match the error log format"'],
        [
          "Multi-line messages (stack traces from modules, ModSecurity) or an access log was pasted.",
          "សារច្រើនបន្ទាត់ (stack trace ពី module, ModSecurity) ឬ access log ត្រូវបានបិទភ្ជាប់។",
        ],
        [
          "Paste the single-line entries or use the Access Log Analyzer for access logs.",
          "បិទភ្ជាប់ entry មួយបន្ទាត់ ឬប្រើ Access Log Analyzer សម្រាប់ access log។",
        ],
      ],
      [
        ['Many groups of the "unknown" kind', 'ក្រុមប្រភេទ "unknown" ច្រើន'],
        [
          "Messages from third-party modules or the application behind `fastcgi_stderr`.",
          "សារពី module ខាងក្រៅ ឬកម្មវិធីក្រោយ `fastcgi_stderr`។",
        ],
        [
          "Search the message text in the module documentation; use the Error Troubleshooter for known nginx messages.",
          "ស្វែងរកអត្ថបទសារក្នុងឯកសារ module; ប្រើ Error Troubleshooter សម្រាប់សារ nginx ដែលស្គាល់។",
        ],
      ],
    ],
    security: [
      [
        "Error lines contain client IPs, URLs, upstream addresses and sometimes file paths: analyze in the browser only (this tool does) and redact before sharing.",
        "បន្ទាត់កំហុសមាន IP របស់ client URL អាសយដ្ឋាន upstream និងពេលខ្លះផ្លូវឯកសារ៖ វិភាគក្នុងកម្មវិធីរុករកតែប៉ុណ្ណោះ (ឧបករណ៍នេះធ្វើដូច្នេះ) ហើយលុបព័ត៌មានមុនចែករំលែក។",
      ],
      [
        'Many `open() "/..." failed (2)` for odd paths are scanners: do not expose the real file layout in error pages.',
        '`open() "/..." failed (2)` ច្រើនលើ path ចម្លែកគឺ scanner៖ កុំបង្ហាញរចនាសម្ព័ន្ធឯកសារពិតក្នុងទំព័រកំហុស។',
      ],
    ],
    verify: [
      [
        ["Counts per level on the server", "ចំនួនតាមកម្រិតលើម៉ាស៊ីនមេ"],
        "sudo grep -oE '\\[(emerg|alert|crit|error|warn|notice)\\]' /var/log/nginx/error.log | sort | uniq -c",
      ],
      [["Follow new errors live", "តាមដានកំហុសថ្មីផ្ទាល់"], "sudo tail -f /var/log/nginx/error.log"],
    ],
    compat: [
      [
        "nginx 1.18 - 1.29",
        [
          "The error log format is the same in all versions; levels are `debug`, `info`, `notice`, `warn`, `error`, `crit`, `alert`, `emerg`.",
          "ទ្រង់ទ្រាយ error log ដូចគ្នាក្នុងគ្រប់កំណែ; កម្រិតគឺ `debug`, `info`, `notice`, `warn`, `error`, `crit`, `alert`, `emerg`។",
        ],
      ],
    ],
    links: [
      [["error_log directive", "directive error_log"], `${NGINX_ORG}ngx_core_module.html#error_log`],
      [["A debugging log", "A debugging log"], `${NGINX_ORG}debugging_log.html`],
    ],
    related: [
      "nginx-error-troubleshooter",
      "nginx-access-log-analyzer",
      "nginx-upstream-response-analyzer",
      "nginx-syslog-config-generator",
      "nginx-timeout-config-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ status code analyzer
  {
    slug: "nginx-http-status-code-analyzer",
    overview: [
      "Counts every HTTP status in an access log, groups them by class (2xx, 3xx, 4xx, 5xx), shows the paths behind each error code and, for the important codes (`400`, `401`, `403`, `404`, `413`, `429`, `499`, `500`, `502`, `503`, `504`), explains the usual cause and the nginx fix.",
      "រាប់ HTTP status ទាំងអស់ក្នុង access log ដាក់ក្រុមតាមថ្នាក់ (2xx, 3xx, 4xx, 5xx) បង្ហាញ path ក្រោយ error code នីមួយៗ ហើយសម្រាប់ code សំខាន់ (`400`, `401`, `403`, `404`, `413`, `429`, `499`, `500`, `502`, `503`, `504`) ពន្យល់មូលហេតុទូទៅ និងវិធីជួសជុលក្នុង nginx។",
    ],
    purpose: [
      "The same number can have opposite meanings: a `499` means the client gave up (often because you were slow), a `502` means the backend refused, a `504` means it was too slow, a `503` can be rate limiting. This tool names the likely cause per code and points to the paths that produce it.",
      "លេខដូចគ្នាអាចមានអត្ថន័យផ្ទុយគ្នា៖ `499` មានន័យថា client បោះបង់ (ជាញឹកញាប់ដោយសារអ្នកយឺត) `502` មានន័យថា backend បដិសេធ `504` មានន័យថាវាយឺតពេក `503` អាចជា rate limiting។ ឧបករណ៍នេះដាក់ឈ្មោះមូលហេតុដែលអាចកើតមានក្នុងមួយ code ហើយចង្អុលទៅ path ដែលបង្កើតវា។",
    ],
    whenToUse: [
      "Use it when the error rate alarm fires, after a release, or when you see unexpected `4xx` from real users (broken links, missing assets, auth problems).",
      "ប្រើពេលសំឡេងរោទិ៍អត្រាកំហុសលាន់ឡើង ក្រោយចេញផ្សាយ ឬពេលឃើញ `4xx` ដែលមិនរំពឹងពីអ្នកប្រើពិត (តំណខូច asset បាត់ បញ្ហាផ្ទៀងផ្ទាត់)។",
    ],
    steps: [
      ["Paste or open the access log of the period you care about.", "បិទភ្ជាប់ ឬបើក access log នៃរយៈពេលដែលអ្នកចាប់អារម្មណ៍។"],
      [
        "Read the class table first, then each finding for a status code, with its top paths.",
        "អានតារាងថ្នាក់មុន បន្ទាប់មកការរកឃើញនីមួយៗសម្រាប់ status code ជាមួយ path កំពូលរបស់វា។",
      ],
      [
        "Follow the fix text, for example `proxy_next_upstream` for `502`, `limit_req_status 429` for rate limits.",
        "អនុវត្តតាមអត្ថបទជួសជុល ឧទាហរណ៍ `proxy_next_upstream` សម្រាប់ `502` `limit_req_status 429` សម្រាប់ rate limit។",
      ],
      ["Check the chart of 5xx over time to see when it began.", "ពិនិត្យក្រាហ្វ 5xx តាមពេលដើម្បីមើលពេលដែលវាចាប់ផ្តើម។"],
    ],
    options: [...LOG_OPTIONS, TOP_N],
    directives: ["proxy_next_upstream", "limit_req_status", "client_max_body_size", "error_page"],
    basic: [
      ex(
        ["Lines with different status codes", "បន្ទាត់ជាមួយ status code ផ្សេងៗ"],
        `203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api/orders HTTP/1.1" 502 157 "-" "curl/8.5.0"
203.0.113.20 - - [23/Dec/2026:02:11:31 +0000] "GET /api/orders HTTP/1.1" 504 160 "-" "curl/8.5.0"
203.0.113.21 - - [23/Dec/2026:02:12:10 +0000] "GET /missing HTTP/1.1" 404 146 "-" "Mozilla/5.0"
203.0.113.22 - - [23/Dec/2026:02:12:44 +0000] "GET /about HTTP/2.0" 200 3012 "-" "Mozilla/5.0"`,
        {
          lang: "text",
          output:
            "[high] 1 × HTTP 502 Bad Gateway (25.0%): The upstream refused, reset or sent an invalid response.\n[high] 1 × HTTP 504 Gateway Timeout (25.0%): The upstream did not answer in time (proxy_read_timeout).\n[low] 1 × HTTP 404 Not Found (25.0%): No such resource: wrong path, root/alias mistake, missing try_files.",
        },
      ),
    ],
    advanced: [
      ex(
        ["Return 429 instead of the default 503 for rate limits", "ត្រឡប់ 429 ជំនួស 503 លំនាំដើមសម្រាប់ rate limit"],
        `limit_req_zone $binary_remote_addr zone=perip:10m rate=10r/s;

server {
    listen 80;
    server_name example.com;
    limit_req zone=perip burst=20 nodelay;
    limit_req_status 429;

    location / {
        root /var/www/html;
        try_files $uri =404;
    }
}`,
        {
          description: [
            "`limit_req` answers `503` by default, which looks like an outage in the status analysis; `429` is the honest status.",
            "`limit_req` ឆ្លើយ `503` តាមលំនាំដើម ដែលមើលទៅដូចការដាច់ក្នុងការវិភាគ status; `429` ជា status ស្មោះត្រង់។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Separate harmless scanner `404`s from real broken links by looking at the top paths.",
        "បំបែក `404` របស់ scanner ដែលគ្មានគ្រោះថ្នាក់ ពីតំណខូចពិតដោយមើល path កំពូល។",
      ],
      ["Detect a login brute force from many `401` on one endpoint.", "រកឃើញ brute force ការចូលគណនីពី `401` ច្រើនលើ endpoint មួយ។"],
      ["Prove that `499` come from one slow endpoint, not from nginx.", "បង្ហាញថា `499` មកពី endpoint យឺតមួយ មិនមែនពី nginx។"],
    ],
    practices: [
      [
        "Exclude health checks from the log (the log generators do) so they do not hide the real error rate.",
        "ដក health check ចេញពី log (ឧបករណ៍បង្កើត log ធ្វើដូច្នេះ) ដើម្បីកុំឲ្យវាលាក់អត្រាកំហុសពិត។",
      ],
      ["Alert on the 5xx rate over 5 minutes, not on single errors.", "ជូនដំណឹងលើអត្រា 5xx ក្នុង 5 នាទី មិនមែនលើកំហុសតែមួយ។"],
      [
        "Return `404` quickly with `try_files $uri =404;` instead of passing unknown URLs to the application.",
        "ត្រឡប់ `404` លឿនដោយ `try_files $uri =404;` ជំនួសការបញ្ជូន URL មិនស្គាល់ទៅកម្មវិធី។",
      ],
    ],
    errors: [
      [
        [
          "The report is mostly `200` and says nothing is wrong, but users complain",
          "របាយការណ៍ភាគច្រើន `200` និងនិយាយថាគ្មានអ្វីខុស តែអ្នកប្រើត្អូញត្អែរ",
        ],
        ["The log covers the wrong period or health checks dominate.", "log គ្របដណ្តប់រយៈពេលខុស ឬ health check គ្របដណ្តប់។"],
        [
          "Take the lines of the incident window; remove health-check lines (`grep -v '/health'`).",
          "យកបន្ទាត់នៃផ្ទៃពេលឧប្បត្តិហេតុ; ដកបន្ទាត់ health check (`grep -v '/health'`)។",
        ],
      ],
      [
        ["`200` for requests that fail in the app", "`200` សម្រាប់សំណើដែលបរាជ័យក្នុងកម្មវិធី"],
        ["The application returns `200` with an error body.", "កម្មវិធីត្រឡប់ `200` ជាមួយ body កំហុស។"],
        [
          "Fix the application to use proper status codes (RFC 9110); nginx logs what it is given.",
          "ជួសជុលកម្មវិធីឲ្យប្រើ status code ត្រឹមត្រូវ (RFC 9110); nginx កត់ត្រាអ្វីដែលវាទទួល។",
        ],
      ],
    ],
    security: [
      [
        "Many `401`/`403` from one IP are brute force or enumeration: rate limit with `limit_req` and block with `deny` or fail2ban.",
        "`401`/`403` ច្រើនពី IP មួយគឺ brute force ឬ enumeration៖ កំណត់អត្រាដោយ `limit_req` ហើយទប់ដោយ `deny` ឬ fail2ban។",
      ],
      PRIVACY_LOG[0],
    ],
    verify: [
      [
        ["Status code counts on the server", "ចំនួន status code លើម៉ាស៊ីនមេ"],
        "sudo awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn",
      ],
      [
        ["Top paths returning 502/504", "path កំពូលដែលត្រឡប់ 502/504"],
        "sudo awk '$9 ~ /^50[24]$/ {print $7}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head",
      ],
    ],
    links: [
      [["RFC 9110: Status codes", "RFC 9110: Status codes"], "https://www.rfc-editor.org/rfc/rfc9110#name-status-codes"],
      [["MDN: HTTP response status codes", "MDN: HTTP response status codes"], "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status"],
      [["nginx: 499 is a nginx specific code", "nginx: 499 ជា code ជាក់លាក់របស់ nginx"], `${NGINX_ORG}http/ngx_http_log_module.html`],
    ],
    related: [
      "nginx-access-log-analyzer",
      "nginx-error-log-analyzer",
      "nginx-upstream-response-analyzer",
      "nginx-error-troubleshooter",
      "nginx-http-response-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ request traffic analyzer
  {
    slug: "nginx-request-traffic-analyzer",
    overview: [
      "Shows traffic over time from the access log: requests, bytes and errors per time bucket (UTC), the peak minute and requests per second, spikes, request methods, protocols (HTTP/1.1, HTTP/2, HTTP/3), hosts and the cache status split.",
      "បង្ហាញចរាចរណ៍តាមពេលពី access log៖ សំណើ byte និងកំហុសក្នុងមួយ time bucket (UTC) នាទីកំពូល និងសំណើក្នុងមួយវិនាទី ការកើនឡើងភ្លាមៗ method របស់សំណើ protocol (HTTP/1.1, HTTP/2, HTTP/3) host និងការបែងចែក cache status។",
    ],
    purpose: [
      "Capacity planning and incident timelines need the shape of the traffic, not totals. A spike five times above the median at 02:14 explains the `504`s at 02:15. The bucket size adapts to the log's time range.",
      "ការរៀបចំសមត្ថភាព និងបន្ទាត់ពេលឧប្បត្តិហេតុត្រូវការរូបរាងចរាចរណ៍ មិនមែនតម្លៃសរុបទេ។ ការកើនឡើងលើសមធ្យម 5 ដងនៅ 02:14 ពន្យល់ `504` នៅ 02:15។ ទំហំ bucket សម្របតាមជួរពេលវេលារបស់ log។",
    ],
    whenToUse: [
      "Use it to find the busiest minute before sizing workers, to see whether errors follow traffic peaks, or to compare protocol shares before enabling HTTP/3.",
      "ប្រើដើម្បីរកនាទីមមាញឹកបំផុតមុនកំណត់ទំហំ worker ដើម្បីមើលថាតើកំហុសតាមចំណុចកំពូលចរាចរណ៍ឬអត់ ឬប្រៀបធៀបចំណែក protocol មុនបើក HTTP/3។",
    ],
    steps: [
      [
        "Paste or open a log that spans at least several minutes with timestamps (`$time_local` or `$time_iso8601`).",
        "បិទភ្ជាប់ ឬបើក log ដែលគ្របដណ្តប់យ៉ាងតិចពីរបីនាទីជាមួយ timestamp (`$time_local` ឬ `$time_iso8601`)។",
      ],
      ["Set `bars` for the number of time buckets in the charts (10 to 120).", "កំណត់ `bars` សម្រាប់ចំនួន time bucket ក្នុងក្រាហ្វ (10 ដល់ 120)។"],
      [
        "Read the peak and spike findings, then the timeline table for exact numbers.",
        "អានការរកឃើញចំណុចកំពូលនិងការកើនឡើងភ្លាមៗ បន្ទាប់មកតារាងបន្ទាត់ពេលសម្រាប់លេខពិតប្រាកដ។",
      ],
    ],
    options: [
      ...LOG_OPTIONS,
      ["bars", ["Number of bars (time buckets) in the charts, 10 to 120.", "ចំនួនរបារ (time bucket) ក្នុងក្រាហ្វ 10 ដល់ 120។"], "40", ["10-120"]],
    ],
    basic: [
      ex(
        ["Log lines over two minutes", "បន្ទាត់ log ក្នុងរយៈពេលពីរនាទី"],
        `203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET / HTTP/2.0" 200 5120 "-" "Mozilla/5.0"
203.0.113.9 - - [23/Dec/2026:02:10:12 +0000] "GET /app.js HTTP/2.0" 200 88211 "-" "Mozilla/5.0"
203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api HTTP/1.1" 502 157 "-" "curl/8.5.0"
203.0.113.20 - - [23/Dec/2026:02:11:31 +0000] "GET /api HTTP/1.1" 502 157 "-" "curl/8.5.0"`,
        {
          lang: "text",
          output: "[pass] No sharp traffic spikes detected: 4 requests (91.5 KB) across 2 time bucket(s).\nRequests over time (UTC): 02:10 -> 2, 02:11 -> 2\nHTTP protocols: HTTP/2.0 2 (50.0%), HTTP/1.1 2 (50.0%)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Add the cache status and host to the log to see cache efficiency", "បន្ថែម cache status និង host ទៅ log ដើម្បីមើលប្រសិទ្ធភាព cache"],
        `log_format timing '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent "$http_referer" "$http_user_agent" request_time=$request_time upstream_cache_status="$upstream_cache_status" host=$host';
access_log /var/log/nginx/access.log timing;`,
        {
          description: [
            "The Cache status table and the hit ratio finding appear when `upstream_cache_status` is in the log.",
            "តារាង Cache status និងការរកឃើញអត្រា hit លេចឡើងពេល `upstream_cache_status` នៅក្នុង log។",
          ],
        },
      ),
    ],
    useCases: [
      ["Find the busiest minute of the day to size `worker_connections`.", "រកនាទីមមាញឹកបំផុតនៃថ្ងៃដើម្បីកំណត់ទំហំ `worker_connections`។"],
      [
        "Check that a marketing mail campaign caused the spike and that the cache absorbed it.",
        "ពិនិត្យថាយុទ្ធនាការអ៊ីមែលផ្សព្វផ្សាយបណ្តាលឲ្យកើនឡើង ហើយ cache ស្រូបវា។",
      ],
      ["Estimate HTTP/2 and HTTP/3 adoption by protocol share.", "ប៉ាន់ស្មានការប្រើ HTTP/2 និង HTTP/3 តាមចំណែក protocol។"],
    ],
    practices: [
      [
        "Analyze at least one hour for a useful timeline; one minute of log cannot show a trend.",
        "វិភាគយ៉ាងតិចមួយម៉ោងសម្រាប់បន្ទាត់ពេលមានប្រយោជន៍; log មួយនាទីមិនអាចបង្ហាញនិន្នាការទេ។",
      ],
      [
        "Times are shown in UTC: convert to your zone when you compare with the application log.",
        "ពេលវេលាបង្ហាញជា UTC៖ បម្លែងទៅតំបន់ពេលរបស់អ្នកពេលប្រៀបធៀបជាមួយ log កម្មវិធី។",
      ],
      [
        "Compare the peak with `worker_connections` x `worker_processes` (Worker Connection Calculator).",
        "ប្រៀបធៀបចំណុចកំពូលជាមួយ `worker_connections` x `worker_processes` (Worker Connection Calculator)។",
      ],
    ],
    errors: [
      [
        ['"The log lines have no timestamp I can read"', '"The log lines have no timestamp I can read"'],
        ["The `log_format` has no `$time_local` or `$time_iso8601`.", "`log_format` គ្មាន `$time_local` ឬ `$time_iso8601`។"],
        ["Add one of them to `log_format`; the report shows a ready line.", "បន្ថែមមួយក្នុងចំណោមវាទៅ `log_format`; របាយការណ៍បង្ហាញបន្ទាត់ដែលរួចរាល់។"],
      ],
      [
        ['"The log covers less than one bucket"', '"The log covers less than one bucket"'],
        ["Too few lines or too short a time range.", "បន្ទាត់តិចពេក ឬជួរពេលវេលាខ្លីពេក។"],
        ["Paste a longer part of the log.", "បិទភ្ជាប់ផ្នែកវែងជាងនៃ log។"],
      ],
      [
        ["Timeline is shifted by hours", "បន្ទាត់ពេលរើរួញជាច្រើនម៉ោង"],
        [
          "Server time zone is not UTC; the tool converts the offset in the line to UTC.",
          "តំបន់ពេលម៉ាស៊ីនមេមិនមែន UTC; ឧបករណ៍បម្លែង offset ក្នុងបន្ទាត់ទៅ UTC។",
        ],
        ["Compare in UTC or convert your other sources.", "ប្រៀបធៀបជា UTC ឬបម្លែងប្រភពផ្សេងរបស់អ្នក។"],
      ],
    ],
    security: PRIVACY_LOG,
    verify: [
      [
        ["Requests per minute on the server", "សំណើក្នុងមួយនាទីលើម៉ាស៊ីនមេ"],
        "sudo awk '{print substr($4,2,17)}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head",
      ],
    ],
    links: [
      [
        ["Module ngx_http_log_module: time variables", "Module ngx_http_log_module: time variables"],
        `${NGINX_ORG}http/ngx_http_log_module.html`,
      ],
      [["RFC 9114: HTTP/3", "RFC 9114: HTTP/3"], "https://www.rfc-editor.org/rfc/rfc9114"],
    ],
    related: [
      "nginx-access-log-analyzer",
      "nginx-worker-connection-calculator",
      "nginx-ip-traffic-analyzer",
      "nginx-proxy-cache-generator",
      "nginx-http-3-config-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ response time analyzer
  {
    slug: "nginx-response-time-analyzer",
    overview: [
      "Computes mean, p50, p90, p95, p99 and maximum of `$request_time`, draws the distribution, lists the slowest paths (average and maximum, three or more requests), compares total time with `$upstream_response_time` and flags requests that hit the 60 second default timeout.",
      "គណនា mean, p50, p90, p95, p99 និងអតិបរមានៃ `$request_time` គូរការចែកចាយ រាយ path យឺតបំផុត (មធ្យមនិងអតិបរមា សំណើបីឬច្រើន) ប្រៀបធៀបពេលសរុបជាមួយ `$upstream_response_time` ហើយសម្គាល់សំណើដែលដល់ timeout លំនាំដើម 60 វិនាទី។",
    ],
    purpose: [
      "Averages hide the pain: a mean of 80 ms can come with a p99 of 8 seconds. Percentiles show what the slowest users experience and the per-path table shows where to optimise. The upstream comparison tells whether the time is spent in the application or in sending to a slow client.",
      "មធ្យមលាក់ការឈឺចាប់៖ mean 80 ms អាចមកជាមួយ p99 8 វិនាទី។ percentile បង្ហាញអ្វីដែលអ្នកប្រើយឺតបំផុតជួប ហើយតារាងតាម path បង្ហាញកន្លែងត្រូវបង្កើនប្រសិទ្ធភាព។ ការប្រៀបធៀប upstream ប្រាប់ថាតើពេលវេលាចំណាយក្នុងកម្មវិធី ឬក្នុងការផ្ញើទៅ client យឺត។",
    ],
    whenToUse: [
      "Use it when users say the site is slow, before and after an optimisation, and to choose a realistic `proxy_read_timeout`. The log must contain `$request_time`.",
      "ប្រើពេលអ្នកប្រើនិយាយថាគេហទំព័រយឺត មុននិងក្រោយការបង្កើនប្រសិទ្ធភាព និងដើម្បីជ្រើស `proxy_read_timeout` ជាក់ស្តែង។ log ត្រូវមាន `$request_time`។",
    ],
    steps: [
      [
        "Make sure the log has `request_time=$request_time` (use the Log Format Generator).",
        "ប្រាកដថា log មាន `request_time=$request_time` (ប្រើ Log Format Generator)។",
      ],
      [
        "Paste or open the log and set the slow threshold in seconds (`slowSeconds`, default 1).",
        "បិទភ្ជាប់ ឬបើក log ហើយកំណត់កម្រិតយឺតជាវិនាទី (`slowSeconds` លំនាំដើម 1)។",
      ],
      ["Read p95 and p99 first, then the slowest paths table.", "អាន p95 និង p99 មុន បន្ទាប់មកតារាង path យឺតបំផុត។"],
      ["Optimise the top path, deploy, and measure again with the same tool.", "បង្កើនប្រសិទ្ធភាព path កំពូល deploy ហើយវាស់ម្តងទៀតដោយឧបករណ៍ដូចគ្នា។"],
    ],
    options: [
      ...LOG_OPTIONS,
      TOP_N,
      [
        "slowSeconds",
        [
          'Threshold for "slow" in seconds (0.05 to 600). p95 above it and paths averaging above it become findings.',
          'កម្រិតសម្រាប់ "យឺត" ជាវិនាទី (0.05 ដល់ 600)។ p95 លើសវា និង path ដែលមធ្យមលើសវាក្លាយជាការរកឃើញ។',
        ],
        "1",
        ["0.05-600"],
      ],
    ],
    basic: [
      ex(
        ["Lines with timings", "បន្ទាត់ជាមួយពេលវេលា"],
        `203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET /api/items HTTP/1.1" 200 5120 "-" "Mozilla/5.0" request_time=0.012 upstream_response_time="0.010"
203.0.113.9 - - [23/Dec/2026:02:10:12 +0000] "GET /api/items HTTP/1.1" 200 5120 "-" "Mozilla/5.0" request_time=2.410 upstream_response_time="2.400"
203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api/orders HTTP/1.1" 504 160 "-" "curl/8.5.0" request_time=60.001 upstream_response_time="60.000"`,
        {
          lang: "text",
          output:
            "p50 2.410 s | p95 60.00 s | p99 60.00 s | max 60.00 s\n[high] 1 request(s) hit the ~60 s default timeout\n[high] 2 request(s) exceeded 1 s (66.7%)\nSlowest endpoints: /api/orders max 60.00 s; /api/items avg 1.211 s, max 2.410 s",
        },
      ),
    ],
    advanced: [
      ex(
        ["Percentiles with awk on the server to cross-check", "percentile ដោយ awk លើម៉ាស៊ីនមេដើម្បីផ្ទៀងផ្ទាត់"],
        `sudo grep -o 'request_time=[0-9.]*' /var/log/nginx/access.log | cut -d= -f2 | sort -n | awk '{a[NR]=$1} END {print "p50", a[int(NR*0.5)], "p95", a[int(NR*0.95)], "p99", a[int(NR*0.99)]}'`,
        { lang: "bash" },
      ),
    ],
    useCases: [
      ["Prove a regression: p95 jumped from 0.2 s to 1.4 s after a release.", "បង្ហាញការថយក្រោយ៖ p95 លោតពី 0.2 s ទៅ 1.4 s ក្រោយចេញផ្សាយ។"],
      ["Find the three endpoints that cause 80% of the slow requests.", "រក endpoint បីដែលបង្កើត 80% នៃសំណើយឺត។"],
      ["Decide a timeout from data: p99.9 plus margin, not a guess.", "សម្រេច timeout ពីទិន្នន័យ៖ p99.9 បូកកម្រិតបំរុង មិនមែនការស្មានទេ។"],
    ],
    practices: [
      ["Judge by p95 and p99, not the mean.", "វិនិច្ឆ័យតាម p95 និង p99 មិនមែនមធ្យមទេ។"],
      [
        "`$request_time` includes sending to slow clients: use the upstream comparison to separate application time from network time.",
        "`$request_time` រួមទាំងការផ្ញើទៅ client យឺត៖ ប្រើការប្រៀបធៀប upstream ដើម្បីបំបែកពេលកម្មវិធីពីពេល network។",
      ],
      [
        "Exclude uploads and downloads (`/upload`, `/download`) when judging API latency.",
        "ដក upload និង download (`/upload`, `/download`) ចេញពេលវិនិច្ឆ័យ latency របស់ API។",
      ],
    ],
    errors: [
      [
        ['"The log has no $request_time field"', '"The log has no $request_time field"'],
        ["The default `combined` format omits it.", "ទ្រង់ទ្រាយ `combined` លំនាំដើមមិនមានវា។"],
        [
          "Add `request_time=$request_time` to `log_format` and collect new traffic.",
          "បន្ថែម `request_time=$request_time` ទៅ `log_format` ហើយប្រមូលចរាចរណ៍ថ្មី។",
        ],
      ],
      [
        ["Total time far above upstream time", "ពេលសរុបខ្ពស់ជាងពេល upstream ឆ្ងាយ"],
        ['Slow clients or large responses dominate (the finding "CLIENT_SLOW").', 'client យឺត ឬចម្លើយធំគ្របដណ្តប់ (ការរកឃើញ "CLIENT_SLOW")។'],
        ["Enable gzip/Brotli, HTTP/2, a CDN; do not blame the backend.", "បើក gzip/Brotli, HTTP/2, CDN; កុំស្តីបន្ទោស backend។"],
      ],
      [
        ["Values like `0.100, 0.200` are counted oddly", "តម្លៃដូច `0.100, 0.200` ត្រូវបានរាប់ចម្លែក"],
        ["nginx retried on another backend; retries are comma separated.", "nginx សាកល្បងលើ backend ផ្សេង; ការសាកល្បងម្តងទៀតញែកដោយក្បៀស។"],
        [
          "The tool sums retries for upstream time; use the Upstream Response Analyzer for per-server numbers.",
          "ឧបករណ៍បូកការសាកល្បងម្តងទៀតសម្រាប់ពេល upstream; ប្រើ Upstream Response Analyzer សម្រាប់លេខតាមម៉ាស៊ីន។",
        ],
      ],
    ],
    security: PRIVACY_LOG,
    verify: [
      [
        ["Slowest requests on the server", "សំណើយឺតបំផុតលើម៉ាស៊ីនមេ"],
        "sudo grep -o '\"[A-Z]* [^ ]* [^\"]*\".*request_time=[0-9.]*' /var/log/nginx/access.log | awk -F'request_time=' '{print $2, $1}' | sort -rn | head",
      ],
    ],
    links: [
      [
        ["$request_time and $upstream_response_time", "$request_time និង $upstream_response_time"],
        `${NGINX_ORG}http/ngx_http_log_module.html#access_log`,
      ],
      [["proxy_read_timeout", "proxy_read_timeout"], `${NGINX_ORG}http/ngx_http_proxy_module.html#proxy_read_timeout`],
    ],
    related: [
      "nginx-upstream-response-analyzer",
      "nginx-access-log-analyzer",
      "nginx-log-format-generator",
      "nginx-timeout-config-generator",
      "nginx-website-availability-checker",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ IP traffic analyzer
  {
    slug: "nginx-ip-traffic-analyzer",
    overview: [
      "Ranks client IP addresses by requests and by bytes, shows each IP's error rate, distinct paths and user agents, groups traffic by /24 network, and flags heavy hitters, IPs whose requests mostly fail, IPs that enumerate many paths, and logs where all clients are private addresses (a proxy is hiding the real IPs). It suggests a candidate `deny` list.",
      "តម្រៀបអាសយដ្ឋាន IP របស់ client តាមសំណើនិង byte បង្ហាញអត្រាកំហុស path ខុសគ្នា និង user agent របស់ IP នីមួយៗ ដាក់ក្រុមចរាចរណ៍តាមបណ្តាញ /24 ហើយសម្គាល់ IP ដែលផ្ញើច្រើន IP ដែលសំណើភាគច្រើនបរាជ័យ IP ដែល enumerate path ច្រើន និង log ដែល client ទាំងអស់ជាអាសយដ្ឋានឯកជន (proxy លាក់ IP ពិត)។ វាស្នើបញ្ជី `deny` បេក្ខជន។",
    ],
    purpose: [
      'Most abusive traffic comes from a few addresses. Seeing them ranked, with how they behave, turns a vague "we are being scraped" into a short list you can rate limit, block or investigate.',
      'ចរាចរណ៍បំពានភាគច្រើនមកពីអាសយដ្ឋានតិចតួច។ ការឃើញពួកវាតម្រៀប ជាមួយរបៀបដែលពួកវាប្រព្រឹត្ត ប្តូរ "យើងកំពុងត្រូវបានលួចទិន្នន័យ" ដែលមិនច្បាស់ ទៅជាបញ្ជីខ្លីដែលអ្នកអាចកំណត់អត្រា ទប់ ឬស៊ើបអង្កេត។',
    ],
    whenToUse: [
      "Use it when bandwidth or CPU jumps, when a login or API endpoint is hammered, or to check that the real client IP reaches nginx (`realip` configured).",
      "ប្រើពេល bandwidth ឬ CPU លោត ពេល endpoint ចូលគណនី ឬ API ត្រូវបានវាយប្រហារ ឬដើម្បីពិនិត្យថា IP client ពិតទៅដល់ nginx (បានកំណត់ `realip`)។",
    ],
    steps: [
      ["Paste or open the access log of the busy period.", "បិទភ្ជាប់ ឬបើក access log នៃរយៈពេលមមាញឹក។"],
      ["Raise `topN` to see more addresses (default 15).", "បង្កើន `topN` ដើម្បីមើលអាសយដ្ឋានច្រើនជាង (លំនាំដើម 15)។"],
      [
        "Read the findings, then verify each candidate before you block: shared NAT and CDN addresses carry many users.",
        "អានការរកឃើញ បន្ទាប់មកផ្ទៀងផ្ទាត់បេក្ខជននីមួយៗមុនទប់៖ អាសយដ្ឋាន NAT រួម និង CDN មានអ្នកប្រើច្រើន។",
      ],
      ["Apply `limit_req` first; use `deny` only for confirmed abuse.", "អនុវត្ត `limit_req` មុន; ប្រើ `deny` តែសម្រាប់ការបំពានដែលបានបញ្ជាក់។"],
    ],
    options: [
      ...LOG_OPTIONS,
      [
        "topN",
        ["Rows in each table (3 to 100); the default is 15 for this tool.", "ចំនួនជួរក្នុងតារាងនីមួយៗ (3 ដល់ 100); លំនាំដើមគឺ 15 សម្រាប់ឧបករណ៍នេះ។"],
        "15",
        ["3-100"],
      ],
    ],
    directives: ["deny", "allow", "limit_req", "set_real_ip_from", "real_ip_header"],
    basic: [
      ex(
        ["One IP that fails and enumerates", "IP មួយដែលបរាជ័យ និង enumerate"],
        `198.51.100.7 - - [23/Dec/2026:02:10:15 +0000] "GET /.env HTTP/1.1" 404 146 "-" "sqlmap/1.7"
198.51.100.7 - - [23/Dec/2026:02:10:16 +0000] "GET /wp-admin HTTP/1.1" 404 146 "-" "sqlmap/1.7"
198.51.100.7 - - [23/Dec/2026:02:10:17 +0000] "GET /admin HTTP/1.1" 404 146 "-" "sqlmap/1.7"
203.0.113.9 - - [23/Dec/2026:02:10:18 +0000] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0"`,
        {
          lang: "text",
          output: "[pass] Client IP distribution looks normal: 2 unique client IPs across 4 requests.\nTop client IPs:\n198.51.100.7: 3 requests (75.0%), 3 errors (4xx/5xx), top path /.env\n203.0.113.9: 1 request (25.0%), 0 errors, top path /",
        },
      ),
    ],
    advanced: [
      ex(
        ["Restore real client IPs behind a load balancer, then rate limit per IP", "ស្ដារ IP client ពិតក្រោយ load balancer រួចកំណត់អត្រាតាម IP"],
        `limit_req_zone $binary_remote_addr zone=perip:10m rate=10r/s;

set_real_ip_from 10.0.0.0/8;
real_ip_header X-Forwarded-For;
real_ip_recursive on;

server {
    listen 80;
    server_name example.com;
    limit_req zone=perip burst=20 nodelay;

    location / {
        root /var/www/html;
        try_files $uri =404;
    }
}`,
        {
          description: [
            "Without this, every line shows the load balancer's address and the IP analysis is useless.",
            "បើគ្មានវា គ្រប់បន្ទាត់បង្ហាញអាសយដ្ឋាន load balancer ហើយការវិភាគ IP គ្មានប្រយោជន៍។",
          ],
        },
      ),
    ],
    useCases: [
      ["Identify a scraper that downloads 40% of your bandwidth.", "កំណត់អត្តសញ្ញាណ scraper ដែលទាញយក 40% នៃ bandwidth របស់អ្នក។"],
      ["Find a /24 network that probes your login page.", "រកបណ្តាញ /24 ដែលស៊ើបទំព័រចូលគណនីរបស់អ្នក។"],
      [
        "Detect that all requests carry the load balancer's private IP and fix `realip`.",
        "រកឃើញថាសំណើទាំងអស់មាន IP ឯកជនរបស់ load balancer ហើយជួសជុល `realip`។",
      ],
    ],
    practices: [
      [
        "Rate limit by default, block rarely: IP blocks are easy to evade and can hit innocent NAT users.",
        "កំណត់អត្រាតាមលំនាំដើម ទប់កម្រ៖ ការទប់ IP ងាយចៀស ហើយអាចប៉ះពាល់អ្នកប្រើ NAT ដែលគ្មានកំហុស។",
      ],
      [
        "Verify search engine bots by reverse DNS before blocking an IP that says `Googlebot`.",
        "ផ្ទៀងផ្ទាត់ bot ម៉ាស៊ីនស្វែងរកដោយ reverse DNS មុនទប់ IP ដែលនិយាយថា `Googlebot`។",
      ],
      [
        "Keep the deny list in an `include` file so it can be reviewed and reverted.",
        "ទុកបញ្ជី deny ក្នុងឯកសារ `include` ដើម្បីឲ្យអាចត្រួតពិនិត្យនិងត្រឡប់វិញ។",
      ],
    ],
    errors: [
      [
        ['"Most requests come from private addresses"', '"Most requests come from private addresses"'],
        ["nginx sits behind a proxy or load balancer and logs its address.", "nginx នៅក្រោយ proxy ឬ load balancer ហើយ log អាសយដ្ឋានរបស់វា។"],
        [
          "Configure `set_real_ip_from` and `real_ip_header` or log `$http_x_forwarded_for`.",
          "កំណត់ `set_real_ip_from` និង `real_ip_header` ឬ log `$http_x_forwarded_for`។",
        ],
      ],
      [
        ["IPv6 addresses are missing from the /24 table", "អាសយដ្ឋាន IPv6 បាត់ពីតារាង /24"],
        ["The /24 grouping applies to IPv4 only.", "ការដាក់ក្រុម /24 ប្រើតែ IPv4។"],
        ["Look at IPv6 addresses in the main IP tables.", "មើលអាសយដ្ឋាន IPv6 ក្នុងតារាង IP ចម្បង។"],
      ],
      [
        ["The deny list blocked real users", "បញ្ជី deny ទប់អ្នកប្រើពិត"],
        ["The address was a shared NAT, mobile carrier or corporate proxy.", "អាសយដ្ឋានជា NAT រួម ក្រុមហ៊ុនទូរស័ព្ទ ឬ proxy ក្រុមហ៊ុន។"],
        ["Remove the line, reload, and use `limit_req` instead.", "ដកបន្ទាត់ reload ហើយប្រើ `limit_req` ជំនួស។"],
      ],
    ],
    security: [
      PRIVACY_LOG[0],
      [
        "IP addresses are personal data under GDPR-like laws: keep logs only as long as needed and do not publish the ranked table.",
        "អាសយដ្ឋាន IP ជាទិន្នន័យផ្ទាល់ខ្លួនក្រោមច្បាប់ដូច GDPR៖ រក្សា log តែរយៈពេលចាំបាច់ ហើយកុំផ្សព្វផ្សាយតារាងដែលតម្រៀប។",
      ],
      [
        "`X-Forwarded-For` is client-controlled unless a trusted proxy sets it: use `set_real_ip_from` only for your own proxies.",
        "`X-Forwarded-For` ត្រូវបានគ្រប់គ្រងដោយ client លុះត្រាតែ proxy ដែលទុកចិត្តកំណត់វា៖ ប្រើ `set_real_ip_from` សម្រាប់ proxy របស់អ្នកតែប៉ុណ្ណោះ។",
      ],
    ],
    compat: [
      [
        "ngx_http_realip_module",
        [
          "`set_real_ip_from` and `real_ip_header` need `--with-http_realip_module` (included in official packages), nginx 0.8.22+.",
          "`set_real_ip_from` និង `real_ip_header` ត្រូវការ `--with-http_realip_module` (មានក្នុងកញ្ចប់ផ្លូវការ) nginx 0.8.22+។",
        ],
      ],
    ],
    verify: [
      [
        ["Top IPs on the server", "IP កំពូលលើម៉ាស៊ីនមេ"],
        "sudo awk '{print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -15",
      ],
      [["Reverse DNS of a suspected bot", "reverse DNS នៃ bot ដែលសង្ស័យ"], "host 66.249.66.1"],
    ],
    links: [
      [["Module ngx_http_realip_module", "Module ngx_http_realip_module"], `${NGINX_ORG}http/ngx_http_realip_module.html`],
      [["Module ngx_http_access_module", "Module ngx_http_access_module"], `${NGINX_ORG}http/ngx_http_access_module.html`],
    ],
    related: [
      "nginx-suspicious-request-analyzer",
      "nginx-access-log-analyzer",
      "nginx-rate-limit-generator",
      "nginx-ip-allow-deny-generator",
      "nginx-connection-limit-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ stub_status analyzer
  {
    slug: "nginx-status-analyzer",
    overview: [
      "Interprets the `stub_status` page (`Active connections`, `server accepts handled requests`, `Reading / Writing / Waiting`) or NGINX Plus API JSON (`/api/<n>/connections`, `/http/server_zones`, `/http/upstreams`). It computes dropped connections, requests per connection and the share of connections in each state, and compares active connections with your capacity.",
      "បកស្រាយទំព័រ `stub_status` (`Active connections`, `server accepts handled requests`, `Reading / Writing / Waiting`) ឬ JSON របស់ NGINX Plus API (`/api/<n>/connections`, `/http/server_zones`, `/http/upstreams`)។ វាគណនាការតភ្ជាប់ដែលធ្លាក់ សំណើក្នុងមួយការតភ្ជាប់ និងចំណែកនៃការតភ្ជាប់ក្នុងស្ថានភាពនីមួយៗ ហើយប្រៀបធៀបការតភ្ជាប់សកម្មជាមួយសមត្ថភាពរបស់អ្នក។",
    ],
    purpose: [
      "`accepts` minus `handled` is the number of connections nginx dropped because it hit a limit (`worker_connections` or the file limit): a number that should be zero. A high `Waiting` count is normal keep-alive; a high `Reading` or `Writing` means slow clients or a slow backend.",
      "`accepts` ដក `handled` គឺជាចំនួនការតភ្ជាប់ដែល nginx ទម្លាក់ព្រោះវាប៉ះដែនកំណត់ (`worker_connections` ឬដែនកំណត់ឯកសារ)៖ លេខដែលគួរជាសូន្យ។ `Waiting` ខ្ពស់ជា keep-alive ធម្មតា; `Reading` ឬ `Writing` ខ្ពស់មានន័យថា client យឺត ឬ backend យឺត។",
    ],
    whenToUse: [
      "Use it for a quick health look at one nginx instance, to confirm that capacity is enough, or to check that the status page is not public.",
      "ប្រើសម្រាប់ការមើលសុខភាពរហ័សនៃ nginx instance មួយ ដើម្បីបញ្ជាក់ថាសមត្ថភាពគ្រប់គ្រាន់ ឬដើម្បីពិនិត្យថាទំព័រ status មិនសាធារណៈ។",
    ],
    steps: [
      [
        "Enable the page: `location = /nginx_status { stub_status; allow 127.0.0.1; deny all; }` (needs `--with-http_stub_status_module`), reload.",
        "បើកទំព័រ៖ `location = /nginx_status { stub_status; allow 127.0.0.1; deny all; }` (ត្រូវការ `--with-http_stub_status_module`) reload។",
      ],
      [
        "Run `curl -s http://127.0.0.1/nginx_status` on the server and paste the text (Local project mode, the default).",
        "ដំណើរការ `curl -s http://127.0.0.1/nginx_status` លើម៉ាស៊ីនមេ ហើយបិទភ្ជាប់អត្ថបទ (របៀប Local project លំនាំដើម)។",
      ],
      [
        "Optionally enter `capacity` = `worker_processes x worker_connections` to see the headroom.",
        "បញ្ចូល `capacity` = `worker_processes x worker_connections` ជាជម្រើស ដើម្បីមើលកម្រិតបំរុង។",
      ],
      [
        "Run the command twice, some seconds apart: the difference in `requests` divided by the seconds is requests per second.",
        "ដំណើរការ command ពីរដងដាច់ពីគ្នាប៉ុន្មានវិនាទី៖ ភាពខុសគ្នានៃ `requests` ចែកនឹងវិនាទីគឺសំណើក្នុងមួយវិនាទី។",
      ],
    ],
    options: [
      [
        "mode",
        [
          "`local` (default): paste the `stub_status` text or Plus API JSON; parsed in the browser. `public`: our scanner fetches a public status URL (real request); a status page should not be public, so a refusal or `403` is the good outcome.",
          "`local` (លំនាំដើម)៖ បិទភ្ជាប់អត្ថបទ `stub_status` ឬ JSON របស់ Plus API; វិភាគក្នុងកម្មវិធីរុករក។ `public`៖ ម៉ាស៊ីនស្កេនរបស់យើងទាញ URL status សាធារណៈ (សំណើពិត); ទំព័រ status មិនគួរសាធារណៈទេ ដូច្នេះការបដិសេធ ឬ `403` គឺលទ្ធផលល្អ។",
        ],
        "local",
        ["local", "public"],
      ],
      [
        "target",
        [
          "Public mode only: the status URL. Localhost and private addresses are refused by design.",
          "របៀប public តែប៉ុណ្ណោះ៖ URL status។ localhost និងអាសយដ្ឋានឯកជនត្រូវបានបដិសេធដោយចេតនា។",
        ],
        "https://status.example.com/nginx_status",
      ],
      ["input", ["The `stub_status` text or the Plus API JSON.", "អត្ថបទ `stub_status` ឬ JSON របស់ Plus API។"]],
      [
        "capacity",
        [
          "Optional `worker_processes x worker_connections`; 0 means unknown.",
          "`worker_processes x worker_connections` ជាជម្រើស; 0 មានន័យថាមិនស្គាល់។",
        ],
        "0",
        ["0-10000000"],
      ],
    ],
    directives: ["stub_status", "allow", "deny", "worker_connections"],
    basic: [
      ex(
        ["Enable the status page for localhost", "បើកទំព័រ status សម្រាប់ localhost"],
        `server {
    listen 127.0.0.1:8080;
    server_name localhost;

    location = /nginx_status {
        stub_status;
        access_log off;
        allow 127.0.0.1;
        deny all;
    }
}`,
        {
          output:
            "$ curl -s http://127.0.0.1:8080/nginx_status\nActive connections: 291\nserver accepts handled requests\n 16630948 16630948 31070465\nReading: 6 Writing: 179 Waiting: 106",
        },
      ),
    ],
    advanced: [
      ex(
        ["Requests per second from two samples", "សំណើក្នុងមួយវិនាទីពីគំរូពីរ"],
        `a=$(curl -s http://127.0.0.1:8080/nginx_status | awk 'NR==3{print $3}'); sleep 10; b=$(curl -s http://127.0.0.1:8080/nginx_status | awk 'NR==3{print $3}'); echo "req/s: $(( (b-a)/10 ))"`,
        { lang: "bash", output: "req/s: 142" },
      ),
      ex(
        ["NGINX Plus API (JSON) for the analyzer", "NGINX Plus API (JSON) សម្រាប់ analyzer"],
        `curl -s http://127.0.0.1:8080/api/9/connections
# {"accepted":1020,"dropped":0,"active":12,"idle":8}`,
        {
          lang: "bash",
          description: [
            "Needs NGINX Plus with `api` enabled; paste the JSON of `/connections`, `/http/server_zones` or `/http/upstreams`.",
            "ត្រូវការ NGINX Plus ដែលបើក `api`; បិទភ្ជាប់ JSON នៃ `/connections`, `/http/server_zones` ឬ `/http/upstreams`។",
          ],
        },
      ),
    ],
    useCases: [
      [
        "Confirm `accepts == handled` after a traffic test (no dropped connections).",
        "បញ្ជាក់ `accepts == handled` ក្រោយការសាកល្បងចរាចរណ៍ (គ្មានការតភ្ជាប់ដែលធ្លាក់)។",
      ],
      ["See that many `Writing` connections match a slow backend.", "មើលថាការតភ្ជាប់ `Writing` ច្រើនត្រូវនឹង backend យឺត។"],
      [
        "Feed the same numbers to a monitoring agent (nginx exporter) and compare.",
        "ផ្តល់លេខដូចគ្នាទៅ monitoring agent (nginx exporter) ហើយប្រៀបធៀប។",
      ],
    ],
    practices: [
      [
        "Restrict the status location with `allow`/`deny`; it exposes load information.",
        "ដាក់កំហិត location status ដោយ `allow`/`deny`; វាបង្ហាញព័ត៌មានបន្ទុក។",
      ],
      [
        "The numbers are totals since start: use rates between two samples, not the absolute values.",
        "លេខជាសរុបចាប់តាំងពីចាប់ផ្តើម៖ ប្រើអត្រារវាងគំរូពីរ មិនមែនតម្លៃដាច់ខាតទេ។",
      ],
      [
        "Scrape it with Prometheus `nginx-prometheus-exporter` for history and alerts.",
        "scrape វាដោយ Prometheus `nginx-prometheus-exporter` សម្រាប់ប្រវត្តិ និងការជូនដំណឹង។",
      ],
    ],
    errors: [
      [
        ['`unknown directive "stub_status"`', '`unknown directive "stub_status"`'],
        ["nginx was built without `--with-http_stub_status_module`.", "nginx ត្រូវបាន build ដោយគ្មាន `--with-http_stub_status_module`។"],
        ["Check `nginx -V 2>&1 | grep stub_status`; use the official package.", "ពិនិត្យ `nginx -V 2>&1 | grep stub_status`; ប្រើកញ្ចប់ផ្លូវការ។"],
      ],
      [
        ["`403 Forbidden` from curl", "`403 Forbidden` ពី curl"],
        ["The `allow` rule does not include the address that you use.", "ច្បាប់ `allow` មិនរួមបញ្ចូលអាសយដ្ឋានដែលអ្នកប្រើ។"],
        [
          "Run curl from the allowed address (`127.0.0.1`) or add the monitoring host.",
          "ដំណើរការ curl ពីអាសយដ្ឋានដែលអនុញ្ញាត (`127.0.0.1`) ឬបន្ថែម monitoring host។",
        ],
      ],
      [
        ['"This is neither stub_status text nor JSON"', '"This is neither stub_status text nor JSON"'],
        ["The pasted text is HTML, an error page or truncated.", "អត្ថបទដែលបិទភ្ជាប់ជា HTML ទំព័រកំហុស ឬត្រូវបានកាត់។"],
        [
          "Paste the exact output of `curl -s http://127.0.0.1/nginx_status`.",
          "បិទភ្ជាប់លទ្ធផលពិតប្រាកដនៃ `curl -s http://127.0.0.1/nginx_status`។",
        ],
      ],
    ],
    security: [
      [
        "A public `stub_status` page leaks load and helps an attacker time an attack: bind it to localhost or a management network.",
        "ទំព័រ `stub_status` សាធារណៈបង្ហាញបន្ទុក និងជួយអ្នកវាយប្រហារកំណត់ពេលវាយ៖ ភ្ជាប់វាទៅ localhost ឬបណ្តាញគ្រប់គ្រង។",
      ],
      [
        "Public mode asks our scanner to fetch the URL: only the URL leaves the browser, private and local targets are refused (SSRF protection), and nothing is stored.",
        "របៀប public ស្នើឲ្យម៉ាស៊ីនស្កេនទាញ URL៖ មានតែ URL ចេញពីកម្មវិធីរុករក គោលដៅឯកជននិង local ត្រូវបានបដិសេធ (ការពារ SSRF) ហើយគ្មានអ្វីត្រូវបានរក្សាទុកទេ។",
      ],
    ],
    verify: [
      [["Read the page locally", "អានទំព័រក្នុងម៉ាស៊ីន"], "curl -s http://127.0.0.1:8080/nginx_status"],
      [
        ["Confirm that the page is not reachable from outside", "បញ្ជាក់ថាទំព័រមិនអាចចូលដល់ពីខាងក្រៅ"],
        "curl -s -o /dev/null -w '%{http_code}\\n' https://example.com/nginx_status",
      ],
    ],
    compat: [
      [
        "ngx_http_stub_status_module",
        [
          "Needs `--with-http_stub_status_module` (in official packages and images). Plus API needs NGINX Plus R13 or newer.",
          "ត្រូវការ `--with-http_stub_status_module` (មានក្នុងកញ្ចប់និង image ផ្លូវការ)។ Plus API ត្រូវការ NGINX Plus R13 ឬថ្មីជាង។",
        ],
      ],
    ],
    links: [
      [["Module ngx_http_stub_status_module", "Module ngx_http_stub_status_module"], `${NGINX_ORG}http/ngx_http_stub_status_module.html`],
      [["NGINX Plus API", "NGINX Plus API"], "https://docs.nginx.com/nginx/admin-guide/monitoring/live-activity-monitoring/"],
    ],
    related: [
      "nginx-worker-connection-calculator",
      "nginx-access-log-analyzer",
      "nginx-worker-process-calculator",
      "nginx-website-availability-checker",
      "nginx-ip-allow-deny-generator",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ upstream response analyzer
  {
    slug: "nginx-upstream-response-analyzer",
    overview: [
      "Analyzes the upstream fields of the access log (`$upstream_addr`, `$upstream_status`, `$upstream_response_time`, `$upstream_connect_time`): requests, share, average, p95, maximum, 5xx and retries per backend server, requests that needed more than one backend, slow or failing backends and unbalanced load.",
      "វិភាគវាល upstream របស់ access log (`$upstream_addr`, `$upstream_status`, `$upstream_response_time`, `$upstream_connect_time`)៖ សំណើ ចំណែក មធ្យម p95 អតិបរមា 5xx និងការសាកល្បងម្តងទៀតក្នុងមួយ backend សំណើដែលត្រូវការ backend លើសពីមួយ backend យឺត ឬបរាជ័យ និងបន្ទុកមិនស្មើគ្នា។",
    ],
    purpose: [
      "With several backends the question is which one hurts. One node with a 20% error rate looks like a 3% problem in the overall numbers. nginx writes retries as comma separated lists (`10.0.0.12:3000, 10.0.0.11:3000` with `504, 200`): this tool reads them correctly and counts the retry cost.",
      "ជាមួយ backend ច្រើន សំណួរគឺ backend ណាដែលខូច។ node មួយដែលមានអត្រាកំហុស 20% មើលទៅដូចបញ្ហា 3% ក្នុងលេខសរុប។ nginx សរសេរការសាកល្បងម្តងទៀតជាបញ្ជីញែកដោយក្បៀស (`10.0.0.12:3000, 10.0.0.11:3000` ជាមួយ `504, 200`)៖ ឧបករណ៍នេះអានវាត្រឹមត្រូវ ហើយរាប់ថ្លៃនៃការសាកល្បងម្តងទៀត។",
    ],
    whenToUse: [
      "Use it with load balancers, after adding or removing backends, when `502`/`504` appear intermittently, and when one backend seems slower. The log must have the upstream fields.",
      "ប្រើជាមួយ load balancer ក្រោយបន្ថែមឬលុប backend ពេល `502`/`504` លេចម្តងម្កាល និងពេល backend មួយហាក់យឺតជាង។ log ត្រូវមានវាល upstream។",
    ],
    steps: [
      [
        "Add the upstream fields to `log_format` (Log Format Generator, option `upstream`).",
        "បន្ថែមវាល upstream ទៅ `log_format` (Log Format Generator ជម្រើស `upstream`)។",
      ],
      ["Paste or open the log and set the slow threshold `slowSeconds` (seconds).", "បិទភ្ជាប់ ឬបើក log ហើយកំណត់កម្រិតយឺត `slowSeconds` (វិនាទី)។"],
      ['Read the per-server table: share, p95, 5xx and "after retry".', 'អានតារាងតាមម៉ាស៊ីន៖ ចំណែក p95 5xx និង "after retry"។'],
      [
        "Fix the bad node or tune `max_fails`, `fail_timeout`, `proxy_next_upstream`, weights and keep-alive.",
        "ជួសជុល node មិនល្អ ឬកែ `max_fails`, `fail_timeout`, `proxy_next_upstream`, weight និង keep-alive។",
      ],
    ],
    options: [
      ...LOG_OPTIONS,
      [
        "slowSeconds",
        [
          "A backend whose p95 is above this many seconds is flagged (0.05 to 600).",
          "backend ដែល p95 លើសចំនួនវិនាទីនេះត្រូវបានសម្គាល់ (0.05 ដល់ 600)។",
        ],
        "1",
        ["0.05-600"],
      ],
    ],
    directives: ["proxy_next_upstream", "proxy_next_upstream_tries", "keepalive"],
    basic: [
      ex(
        ["Two backends, one retry", "backend ពីរ ការសាកល្បងម្តងទៀតមួយ"],
        `203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET /api/items HTTP/1.1" 200 5120 "-" "Mozilla/5.0" request_time=0.012 upstream_response_time="0.010" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api/orders HTTP/1.1" 200 157 "-" "curl/8.5.0" request_time=60.001 upstream_response_time="60.000, 0.001" upstream_addr="10.0.0.12:3000, 10.0.0.11:3000" upstream_status="504, 200"`,
        {
          lang: "text",
          output:
            "[high] 1 upstream attempt(s) returned 5xx\n[medium] 1 request(s) retried across multiple upstream attempts\n[medium] 1 upstream response(s) exceeded 1 s\n10.0.0.11:3000: 2 attempts, 0 5xx, p95 10 ms\n10.0.0.12:3000: 1 attempt, 1 5xx, 1 failed before retry, p95 60.00 s",
        },
      ),
    ],
    advanced: [
      ex(
        ["Fail fast and mark a bad node as down", "បរាជ័យលឿន ហើយសម្គាល់ node មិនល្អថាធ្លាក់"],
        `upstream app {
    server 10.0.0.11:3000 max_fails=3 fail_timeout=10s;
    server 10.0.0.12:3000 max_fails=3 fail_timeout=10s;
    keepalive 32;
}

server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_connect_timeout 2s;
        proxy_next_upstream error timeout http_502 http_503;
        proxy_next_upstream_tries 2;
        proxy_next_upstream_timeout 8s;
    }
}`,
        {
          description: [
            "`proxy_next_upstream` retries only idempotent methods by default; add `non_idempotent` only if the application is safe to retry POST.",
            "`proxy_next_upstream` សាកល្បងម្តងទៀតតែ method idempotent តាមលំនាំដើម; បន្ថែម `non_idempotent` តែពេលកម្មវិធីមានសុវត្ថិភាពក្នុងការសាកល្បង POST ម្តងទៀត។",
          ],
        },
      ),
    ],
    useCases: [
      ["Find the one node of five that returns most of the 5xx.", "រក node មួយក្នុងប្រាំដែលត្រឡប់ 5xx ភាគច្រើន។"],
      [
        "Measure the cost of retries: users who waited 60 s before the second backend answered.",
        "វាស់ថ្លៃនៃការសាកល្បងម្តងទៀត៖ អ្នកប្រើដែលរង់ចាំ 60 s មុន backend ទីពីរឆ្លើយ។",
      ],
      ["Check the balance after changing weights or the algorithm.", "ពិនិត្យតុល្យភាពក្រោយប្តូរ weight ឬ algorithm។"],
    ],
    practices: [
      [
        "Keep `proxy_connect_timeout` short (2-5 s): a dead node then costs seconds, not a minute.",
        "ទុក `proxy_connect_timeout` ខ្លី (2-5 s)៖ node ស្លាប់ចំណាយវិនាទី មិនមែនមួយនាទី។",
      ],
      [
        "Limit retries with `proxy_next_upstream_tries` so a failing request does not hit every node.",
        "កំណត់ការសាកល្បងម្តងទៀតដោយ `proxy_next_upstream_tries` ដើម្បីឲ្យសំណើបរាជ័យមិនប៉ះគ្រប់ node។",
      ],
      [
        "Use `least_conn` when response times vary a lot; round robin assumes similar requests.",
        "ប្រើ `least_conn` ពេលពេលឆ្លើយខុសគ្នាច្រើន; round robin សន្មតសំណើដូចគ្នា។",
      ],
    ],
    errors: [
      [
        ['"The log has no upstream fields"', '"The log has no upstream fields"'],
        [
          "`$upstream_addr`, `$upstream_response_time` and `$upstream_status` are not in `log_format`.",
          "`$upstream_addr`, `$upstream_response_time` និង `$upstream_status` មិនមានក្នុង `log_format`។",
        ],
        [
          "Generate a format with the Log Format Generator and collect new traffic.",
          "បង្កើតទ្រង់ទ្រាយដោយ Log Format Generator ហើយប្រមូលចរាចរណ៍ថ្មី។",
        ],
      ],
      [
        ["Every request shows `-` as upstream", "គ្រប់សំណើបង្ហាញ `-` ជា upstream"],
        [
          "Those requests were answered by nginx itself (static files, cache hit, `return`).",
          "សំណើទាំងនោះត្រូវបានឆ្លើយដោយ nginx ខ្លួនវាផ្ទាល់ (ឯកសារ static cache hit `return`)។",
        ],
        ["That is normal; analyze only proxied locations.", "នោះជារឿងធម្មតា; វិភាគតែ location ដែល proxy។"],
      ],
      [
        ["`upstream_status` shows `502, 502, 200`", "`upstream_status` បង្ហាញ `502, 502, 200`"],
        ["nginx tried two failing nodes before the third answered.", "nginx សាកល្បង node បរាជ័យពីរមុន node ទីបីឆ្លើយ។"],
        [
          "Find and fix the two nodes; lower `proxy_next_upstream_tries` only after that.",
          "រកនិងជួសជុល node ទាំងពីរ; បន្ថយ `proxy_next_upstream_tries` តែក្រោយនោះ។",
        ],
      ],
    ],
    security: [
      [
        "Upstream addresses reveal your internal network layout: redact them in shared reports.",
        "អាសយដ្ឋាន upstream បង្ហាញប្លង់បណ្តាញផ្ទៃក្នុងរបស់អ្នក៖ លុបពួកវាក្នុងរបាយការណ៍ដែលចែករំលែក។",
      ],
      PRIVACY_LOG[0],
    ],
    verify: [
      [
        ["Requests that needed a retry", "សំណើដែលត្រូវការការសាកល្បងម្តងទៀត"],
        "sudo grep -E 'upstream_status=\"[0-9]+, ' /var/log/nginx/access.log | wc -l",
      ],
      [
        ["5xx per upstream", "5xx តាម upstream"],
        "sudo grep -E ' 50[0-9] ' /var/log/nginx/access.log | grep -o 'upstream_addr=\"[^\"]*\"' | sort | uniq -c | sort -rn",
      ],
    ],
    links: [
      [["Module ngx_http_upstream_module", "Module ngx_http_upstream_module"], `${NGINX_ORG}http/ngx_http_upstream_module.html`],
      [["proxy_next_upstream", "proxy_next_upstream"], `${NGINX_ORG}http/ngx_http_proxy_module.html#proxy_next_upstream`],
    ],
    related: [
      "nginx-response-time-analyzer",
      "nginx-load-balancer-generator",
      "nginx-upstream-failover-generator",
      "nginx-keepalive-config-generator",
      "nginx-http-status-code-analyzer",
    ],
  },
  // ------------------------------------------------------------------------------------------------------------ suspicious request analyzer
  {
    slug: "nginx-suspicious-request-analyzer",
    overview: [
      "Scans the access log for attack patterns with 14 rules: SQL injection, cross-site scripting, path traversal, file inclusion, command injection, Log4Shell (URL and User-Agent), Shellshock, scanner user agents, probes for sensitive files and admin panels, unusual HTTP methods and binary data on the HTTP port, plus login brute force and path enumeration per IP.",
      "ស្កេន access log រកលំនាំវាយប្រហារដោយច្បាប់ 14៖ SQL injection, cross-site scripting, path traversal, file inclusion, command injection, Log4Shell (URL និង User-Agent), Shellshock, user agent របស់ scanner ការស៊ើបរកឯកសារ​រសើប និងផ្ទាំងគ្រប់គ្រង HTTP method មិនធម្មតា និងទិន្នន័យ binary លើ port HTTP បូក brute force ការចូលគណនី និង enumeration path ក្នុងមួយ IP។",
    ],
    purpose: [
      "Shows whether the noise in your log is harmless scanning or an attack that got an answer. The most important detail is the status: a probe that returned `404` failed; the same probe with `200` needs an immediate look. Every finding names the rule, why it matches, evidence lines and the nginx or application fix.",
      "បង្ហាញថាសំឡេងរំខានក្នុង log របស់អ្នកជាការស្កេនគ្មានគ្រោះថ្នាក់ ឬជាការវាយប្រហារដែលបានចម្លើយ។ ព័ត៌មានលម្អិតសំខាន់បំផុតគឺ status៖ ការស៊ើបដែលត្រឡប់ `404` បរាជ័យ; ការស៊ើបដូចគ្នាជាមួយ `200` ត្រូវការការមើលភ្លាមៗ។ ការរកឃើញនីមួយៗដាក់ឈ្មោះច្បាប់ មូលហេតុដែលត្រូវគ្នា បន្ទាត់ភស្តុតាង និងវិធីជួសជុលក្នុង nginx ឬកម្មវិធី។",
    ],
    whenToUse: [
      "Use it after a security alert, before deciding whether to add a WAF or blocks, or as a routine weekly check of public servers. It is a pattern scanner on logs, not an intrusion detection system.",
      "ប្រើក្រោយការជូនដំណឹងសុវត្ថិភាព មុនសម្រេចថាតើត្រូវបន្ថែម WAF ឬការទប់ ឬជាការត្រួតពិនិត្យប្រចាំសប្តាហ៍នៃម៉ាស៊ីនមេសាធារណៈ។ វាជា pattern scanner លើ log មិនមែនប្រព័ន្ធរកឃើញការឈ្លានពានទេ។",
    ],
    steps: [
      [
        "Paste or open the access log; include the full request line and the User-Agent (combined format).",
        "បិទភ្ជាប់ ឬបើក access log; រួមបញ្ចូលបន្ទាត់សំណើពេញ និង User-Agent (ទ្រង់ទ្រាយ combined)។",
      ],
      [
        "Set `bruteThreshold`: how many login attempts from one IP count as brute force (3 to 1000, default 10).",
        "កំណត់ `bruteThreshold`៖ ចំនួនការព្យាយាមចូលគណនីពី IP មួយដែលរាប់ជា brute force (3 ដល់ 1000 លំនាំដើម 10)។",
      ],
      [
        "Open findings that mention requests answered with 2xx first: those may have succeeded.",
        "បើកការរកឃើញដែលនិយាយអំពីសំណើដែលឆ្លើយដោយ 2xx មុន៖ ពួកវាអាចជោគជ័យ។",
      ],
      [
        "Apply the fixes, block confirmed abusers with `deny` or fail2ban, and review the application log at the same timestamps.",
        "អនុវត្តវិធីជួសជុល ទប់អ្នកបំពានដែលបានបញ្ជាក់ដោយ `deny` ឬ fail2ban ហើយពិនិត្យ log កម្មវិធីនៅ timestamp ដូចគ្នា។",
      ],
    ],
    options: [
      ...LOG_OPTIONS,
      ["topN", ["Rows in the offender table (3 to 100).", "ចំនួនជួរក្នុងតារាងអ្នកបំពាន (3 ដល់ 100)។"], "10", ["3-100"]],
      [
        "bruteThreshold",
        [
          "Failed login attempts per IP that raise a brute force finding (POST, 401 or 403 on login paths such as `wp-login.php`, `/login`, `/admin`).",
          "ការព្យាយាមចូលគណនីបរាជ័យក្នុងមួយ IP ដែលបង្កើតការរកឃើញ brute force (POST, 401 ឬ 403 លើ path ចូលគណនីដូច `wp-login.php`, `/login`, `/admin`)។",
        ],
        "10",
        ["3-1000"],
      ],
    ],
    directives: ["deny", "limit_req", "limit_except", "return", "if", "server_tokens"],
    basic: [
      ex(
        ["A SQL injection probe and a scanner", "ការស៊ើប SQL injection និង scanner"],
        `198.51.100.7 - - [23/Dec/2026:02:10:15 +0000] "GET /api/items?id=1%20UNION%20SELECT%20username,password%20FROM%20users HTTP/1.1" 500 162 "-" "sqlmap/1.7.11#stable (https://sqlmap.org)"
198.51.100.7 - - [23/Dec/2026:02:10:16 +0000] "GET /.env HTTP/1.1" 404 146 "-" "sqlmap/1.7.11#stable (https://sqlmap.org)"
203.0.113.21 - - [23/Dec/2026:02:12:10 +0000] "GET /../../etc/passwd HTTP/1.1" 400 150 "-" "-"`,
        {
          lang: "text",
          output:
            "[high] SQL injection attempt (1 hit)\n[high] Path traversal attempt (1 hit)\n[medium] Sensitive file or backup probe (1 hit)\n[medium] Security scanner User-Agent (2 hits)",
        },
      ),
    ],
    advanced: [
      ex(
        ["Block the common probes in nginx", "ទប់ការស៊ើបទូទៅក្នុង nginx"],
        `map $request_uri $bad_uri {
    default 0;
    "~*(?:\\.\\./|%2e%2e|/etc/passwd|<script|union[^a-z]+select|\\$\\{jndi:)" 1;
}

map $http_user_agent $bad_agent {
    default 0;
    "~*(?:sqlmap|nikto|nmap|masscan|zgrab|acunetix)" 1;
}

server {
    listen 80;
    server_name example.com;

    if ($bad_uri) { return 403; }
    if ($bad_agent) { return 403; }

    location ~ /\\.(?!well-known) {
        deny all;
    }

    location / {
        root /var/www/html;
        try_files $uri =404;
    }
}`,
        {
          description: [
            "`if` in `server` with only `return` is safe. This is a blunt first layer: a real WAF (ModSecurity, Coraza) matches far more patterns with fewer false positives.",
            "`if` ក្នុង `server` ដែលមានតែ `return` ប្រើបានសុវត្ថិភាព។ នេះជាស្រទាប់ដំបូងកំប្លុកកំប្លែង៖ WAF ពិត (ModSecurity, Coraza) ផ្គូផ្គងលំនាំច្រើនជាងដោយ false positive តិចជាង។",
          ],
        },
      ),
    ],
    useCases: [
      ["Confirm that a scanner got only `404`s and nothing needs patching.", "បញ្ជាក់ថា scanner ទទួលតែ `404` ហើយគ្មានអ្វីត្រូវកែ។"],
      [
        "Detect a Log4Shell probe in the User-Agent and verify that no backend is vulnerable.",
        "រកឃើញការស៊ើប Log4Shell ក្នុង User-Agent ហើយផ្ទៀងផ្ទាត់ថាគ្មាន backend ងាយរងគ្រោះ។",
      ],
      [
        "Find the login brute force against `wp-login.php` and add `limit_req` there.",
        "រក brute force ចូលគណនីប្រឆាំង `wp-login.php` ហើយបន្ថែម `limit_req` នៅទីនោះ។",
      ],
    ],
    practices: [
      [
        "Treat the output as a lead, not proof: a rule can match legitimate input (a blog post about `<script>`).",
        "ចាត់ទុកលទ្ធផលជាតម្រុយ មិនមែនភស្តុតាងទេ៖ ច្បាប់អាចត្រូវនឹង input ស្របច្បាប់ (ប្លុកអំពី `<script>`)។",
      ],
      [
        "Always check whether suspicious requests received a `2xx`: those are the ones that matter.",
        "ពិនិត្យជានិច្ចថាតើសំណើគួរសង្ស័យទទួល `2xx` ឬអត់៖ ពួកវាជាអ្វីដែលសំខាន់។",
      ],
      [
        "Fix the cause in the application (parameterised queries, output encoding); blocking is a second line.",
        "ជួសជុលមូលហេតុក្នុងកម្មវិធី (query មាន parameter output encoding); ការទប់ជាខ្សែទីពីរ។",
      ],
    ],
    errors: [
      [
        ["Many false positives on an API that accepts SQL-like text", "false positive ច្រើនលើ API ដែលទទួលអត្ថបទដូច SQL"],
        ["The rules look at the URL: legitimate parameters can resemble attacks.", "ច្បាប់មើល URL៖ parameter ស្របច្បាប់អាចស្រដៀងការវាយប្រហារ។"],
        [
          "Check the status and the evidence; exclude trusted paths before drawing conclusions.",
          "ពិនិត្យ status និងភស្តុតាង; ដកចេញ path ដែលទុកចិត្តមុនសន្និដ្ឋាន។",
        ],
      ],
      [
        ["Nothing found, but you are sure of an attack", "រកមិនឃើញអ្វី តែអ្នកប្រាកដថាមានការវាយប្រហារ"],
        [
          "The access log has no query string/body (POST attacks are invisible) or the format hides the request line.",
          "access log គ្មាន query string/body (ការវាយប្រហារ POST មើលមិនឃើញ) ឬទ្រង់ទ្រាយលាក់បន្ទាត់សំណើ។",
        ],
        [
          "Check the application log and a WAF audit log; nginx cannot log request bodies safely.",
          "ពិនិត្យ log កម្មវិធី និង audit log របស់ WAF; nginx មិនអាច log body សំណើដោយសុវត្ថិភាពទេ។",
        ],
      ],
      [
        ["`return 403` blocks real users", "`return 403` ទប់អ្នកប្រើពិត"],
        ["Regex too broad.", "regex ធំទូលាយពេក។"],
        [
          "Test with `curl -I 'https://example.com/path'`, narrow the pattern, and reload.",
          "សាកល្បងដោយ `curl -I 'https://example.com/path'` ធ្វើឲ្យ pattern តូចជាង ហើយ reload។",
        ],
      ],
    ],
    security: [
      PRIVACY_LOG[0],
      [
        "Log lines and the report contain attack strings (`<script>`, SQL). Never open evidence lines in a tool that renders HTML, and do not paste them into tickets without escaping.",
        "បន្ទាត់ log និងរបាយការណ៍មានខ្សែវាយប្រហារ (`<script>`, SQL)។ កុំបើកបន្ទាត់ភស្តុតាងក្នុងឧបករណ៍ដែលបង្ហាញ HTML ហើយកុំបិទភ្ជាប់ក្នុង ticket ដោយមិន escape។",
      ],
      [
        "Attackers forge `X-Forwarded-For` and User-Agent: do not auto-block by them without verification.",
        "អ្នកវាយប្រហារក្លែង `X-Forwarded-For` និង User-Agent៖ កុំទប់ដោយស្វ័យប្រវត្តិដោយវាដោយមិនផ្ទៀងផ្ទាត់។",
      ],
    ],
    verify: [
      [
        ["Count probes that got 200 on the server", "រាប់ការស៊ើបដែលទទួល 200 លើម៉ាស៊ីនមេ"],
        "sudo grep -Ei 'union.*select|\\.\\./|<script|jndi:' /var/log/nginx/access.log | awk '$9 == 200' | head",
      ],
      [
        ["Brute force by IP on the login path", "brute force តាម IP លើ path ចូលគណនី"],
        "sudo grep 'POST /wp-login.php' /var/log/nginx/access.log | awk '{print $1}' | sort | uniq -c | sort -rn | head",
      ],
    ],
    links: [
      [["OWASP Top 10", "OWASP Top 10"], "https://owasp.org/www-project-top-ten/"],
      [["OWASP Core Rule Set", "OWASP Core Rule Set"], "https://owasp.org/www-project-modsecurity-core-rule-set/"],
      [["Module ngx_http_rewrite_module (if)", "Module ngx_http_rewrite_module (if)"], `${NGINX_ORG}http/ngx_http_rewrite_module.html#if`],
    ],
    related: [
      "nginx-ip-traffic-analyzer",
      "nginx-access-log-analyzer",
      "nginx-rate-limit-generator",
      "nginx-security-hardening-generator",
      "nginx-path-traversal-protection-generator",
      "nginx-user-agent-blocker",
    ],
    limitations: [
      [
        "A log shows only what nginx wrote: request bodies, headers other than User-Agent and Referer, and encrypted payloads are not visible.",
        "log បង្ហាញតែអ្វីដែល nginx សរសេរ៖ body សំណើ header ក្រៅពី User-Agent និង Referer និង payload ដែលបានអ៊ិនគ្រីប មើលមិនឃើញ។",
      ],
    ],
  },
];

export const LOGGING_DOCS: ToolDoc[] = specs.map(buildDoc);
