/* Building blocks shared by the docs of the analyzer, log and diagnostic tools: the common options, the privacy and SSRF statements,
 * the local-command hints and the log samples. Each tool still writes its own overview, findings, examples and errors. */
import type { T } from "./build";

type Opt = readonly [string, T] | readonly [string, T, string] | readonly [string, T, string, string[]];

/** The options of every access log analyzer. */
export const LOG_OPTIONS: Opt[] = [
  [
    "input",
    [
      "The access log: paste lines, or use Open file for large logs (`.log` or `.gz`, up to 200 MB). Lines are parsed in your browser and are never uploaded.",
      "access log៖ បិទភ្ជាប់បន្ទាត់ ឬប្រើ Open file សម្រាប់ log ធំ (`.log` ឬ `.gz` រហូតដល់ 200 MB)។ បន្ទាត់ត្រូវបានវិភាគក្នុងកម្មវិធីរុករករបស់អ្នក ហើយមិនត្រូវបាន upload ទេ។",
    ],
  ],
  [
    "format",
    [
      "`auto` detects JSON lines, LEEF and the nginx `combined` / `main` format from the first lines. Choose a format when detection picks wrong; `custom` uses the `log_format` string below.",
      "`auto` រកឃើញ JSON lines, LEEF និងទ្រង់ទ្រាយ nginx `combined` / `main` ពីបន្ទាត់ដំបូង។ ជ្រើសទ្រង់ទ្រាយពេលការរកឃើញខុស; `custom` ប្រើខ្សែ `log_format` ខាងក្រោម។",
    ],
    "auto",
    ["auto", "combined", "json", "leef", "custom"],
  ],
  [
    "logFormat",
    [
      'Only for `custom`: the `log_format` line from your `nginx.conf`, for example `$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent`. Variables are matched in order.',
      'សម្រាប់ `custom` តែប៉ុណ្ណោះ៖ បន្ទាត់ `log_format` ពី `nginx.conf` របស់អ្នក ឧទាហរណ៍ `$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent`។ អថេរត្រូវបានផ្គូផ្គងតាមលំដាប់។',
    ],
    "",
  ],
];

export const TOP_N: Opt = ["topN", ["Rows in each table (3 to 100).", "ចំនួនជួរក្នុងតារាងនីមួយៗ (3 ដល់ 100)។"], "10", ["3-100"]];

/** The options of the tools that run in Public website mode or Local project mode. */
export const NET_OPTIONS: Opt[] = [
  [
    "mode",
    [
      "`public`: our server makes a real request to a public website (only the host name or URL is sent). `local`: you paste output of `curl`, `openssl s_client` or `dig`; it is parsed in your browser and nothing is sent.",
      "`public`៖ ម៉ាស៊ីនមេរបស់យើងធ្វើសំណើពិតទៅគេហទំព័រសាធារណៈ (ផ្ញើតែឈ្មោះ host ឬ URL)។ `local`៖ អ្នកបិទភ្ជាប់លទ្ធផល `curl`, `openssl s_client` ឬ `dig`; វាត្រូវបានវិភាគក្នុងកម្មវិធីរុករក ហើយគ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ],
    "public",
    ["public", "local"],
  ],
  [
    "target",
    [
      "Public mode only: `http://` or `https://` address, or just the host name. Localhost, private, link-local, CGNAT and cloud metadata addresses are refused by design (SSRF protection); allowed ports are 80, 443, 8000, 8008, 8080, 8443 and 8888.",
      "របៀប public តែប៉ុណ្ណោះ៖ អាសយដ្ឋាន `http://` ឬ `https://` ឬគ្រាន់តែឈ្មោះ host។ localhost, private, link-local, CGNAT និងអាសយដ្ឋាន cloud metadata ត្រូវបានបដិសេធដោយចេតនា (ការការពារ SSRF); port ដែលអនុញ្ញាតគឺ 80, 443, 8000, 8008, 8080, 8443 និង 8888។",
    ],
    "https://example.com/",
  ],
  [
    "input",
    [
      "Local mode only: the pasted output (see the examples for the exact command). Parsed in your browser; never uploaded.",
      "របៀប local តែប៉ុណ្ណោះ៖ លទ្ធផលដែលបានបិទភ្ជាប់ (មើលឧទាហរណ៍សម្រាប់ command ពិតប្រាកដ)។ ត្រូវបានវិភាគក្នុងកម្មវិធីរុករក; មិនត្រូវបាន upload ទេ។",
    ],
  ],
];

/** Security statements reused by every public/local diagnostic doc. */
export const PRIVACY_LOG: [T, T] = [
  [
    "Logs contain client IP addresses, URLs with tokens and user agents: they are personal data. This tool reads them in your browser only; nothing is uploaded or stored. Still anonymise a report (replace IPs) before you share it.",
    "Log មានអាសយដ្ឋាន IP របស់ client, URL ដែលមាន token និង user agent៖ ជាទិន្នន័យផ្ទាល់ខ្លួន។ ឧបករណ៍នេះអានវាក្នុងកម្មវិធីរុករករបស់អ្នកតែប៉ុណ្ណោះ; គ្មានអ្វីត្រូវបាន upload ឬរក្សាទុកទេ។ យ៉ាងណាក៏ដោយ ធ្វើឲ្យរបាយការណ៍អនាមិក (ជំនួស IP) មុនចែករំលែក។",
  ],
  [
    "Never put `$http_authorization`, cookies or session tokens in `log_format`: a leaked log would leak the sessions.",
    "កុំដាក់ `$http_authorization` cookie ឬ session token ក្នុង `log_format`៖ log ដែលលេចធ្លាយនឹងធ្វើឲ្យ session លេចធ្លាយ។",
  ],
];

export const SSRF_NOTE: [T, T] = [
  [
    "Public mode is an SSRF-safe scanner: it resolves the name itself, refuses every loopback, private, link-local, CGNAT, multicast and cloud-metadata address (also after redirects, pinned against DNS rebinding), accepts only http/https on a short port list, sends no cookies or credentials, and keeps no URL or host. Internal servers can never be scanned this way: use Local project mode.",
    "របៀប public ជាម៉ាស៊ីនស្កេនដែលសុវត្ថិភាពពី SSRF៖ វា resolve ឈ្មោះដោយខ្លួនឯង បដិសេធអាសយដ្ឋាន loopback, private, link-local, CGNAT, multicast និង cloud-metadata ទាំងអស់ (ក៏ក្រោយ redirect ផងដែរ ភ្ជាប់ទៅអាសយដ្ឋានដែលបានផ្ទៀងផ្ទាត់ ការពារ DNS rebinding) ទទួលតែ http/https លើបញ្ជី port ខ្លី មិនផ្ញើ cookie ឬ credential ហើយមិនរក្សា URL ឬ host ទេ។ ម៉ាស៊ីនមេផ្ទៃក្នុងមិនអាចស្កេនតាមរបៀបនេះបានទេ៖ ប្រើរបៀប Local project។",
  ],
  [
    "Local project mode never contacts anything: you run the shown command on your own machine and paste the result. Automatic scanning of localhost needs a local agent or extension and is not provided; the tool never simulates such a scan.",
    "របៀប Local project មិនទាក់ទងអ្វីទេ៖ អ្នកដំណើរការ command ដែលបង្ហាញលើម៉ាស៊ីនរបស់អ្នក ហើយបិទភ្ជាប់លទ្ធផល។ ការស្កេន localhost ដោយស្វ័យប្រវត្តិត្រូវការ local agent ឬ extension ហើយមិនត្រូវបានផ្តល់ទេ; ឧបករណ៍មិនក្លែងធ្វើការស្កេនបែបនេះទេ។",
  ],
];

/** Commands to check localhost per OS, used as the verify list of the diagnostic docs. */
export const LOCAL_CURL: readonly (readonly [T, string])[] = [
  [
    ["Linux / macOS: headers of a local or internal site", "Linux / macOS៖ header នៃគេហទំព័រ local ឬផ្ទៃក្នុង"],
    "curl -sSI http://localhost:8080/",
  ],
  [["Windows (PowerShell 7 or curl.exe): headers", "Windows (PowerShell 7 ឬ curl.exe)៖ header"], "curl.exe -sSI http://localhost:8080/"],
  [
    ["Windows PowerShell 5: headers", "Windows PowerShell 5៖ header"],
    "(Invoke-WebRequest -Uri 'http://localhost:8080/' -Method Head -UseBasicParsing).Headers | Format-List",
  ],
];

export const AGENT_LIMIT: T[] = [
  [
    "Automatic scanning of localhost, private networks and internal hosts is not provided (it would need a local agent or browser extension): run the commands shown by the tool and paste the output in Local project mode.",
    "ការស្កេនដោយស្វ័យប្រវត្តិនៃ localhost បណ្តាញឯកជន និងម៉ាស៊ីនផ្ទៃក្នុង មិនត្រូវបានផ្តល់ទេ (វាត្រូវការ local agent ឬ browser extension)៖ ដំណើរការ command ដែលឧបករណ៍បង្ហាញ ហើយបិទភ្ជាប់លទ្ធផលក្នុងរបៀប Local project។",
  ],
];

export const SAMPLE_LOG_LINE =
  '203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET /api/items HTTP/1.1" 200 5120 "-" "Mozilla/5.0 Firefox/121.0" request_time=0.012 upstream_response_time="0.010" upstream_addr="10.0.0.11:3000" upstream_status="200"';

export const SAMPLE_LOG_LINES = `${SAMPLE_LOG_LINE}
203.0.113.9 - - [23/Dec/2026:02:10:12 +0000] "GET /static/app.js HTTP/1.1" 200 88211 "https://example.com/" "Mozilla/5.0 Firefox/121.0" request_time=0.003 upstream_response_time="-" upstream_addr="-" upstream_status="-"
203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api/orders HTTP/1.1" 502 157 "-" "curl/8.5.0" request_time=60.001 upstream_response_time="60.000, 0.001" upstream_addr="10.0.0.12:3000, 10.0.0.11:3000" upstream_status="504, 200"`;

/** Format that the log analyzers read best: combined plus key=value timing fields (the Log Format Generator writes it). */
export const TIMING_FORMAT = `log_format timing '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent "$http_referer" "$http_user_agent" request_time=$request_time upstream_response_time="$upstream_response_time" upstream_connect_time="$upstream_connect_time" upstream_addr="$upstream_addr" upstream_status="$upstream_status"';
access_log /var/log/nginx/access.log timing;`;
