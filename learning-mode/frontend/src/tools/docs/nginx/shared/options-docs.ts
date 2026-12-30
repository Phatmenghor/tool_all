/* Options that many Nginx tools share (target version, edition, TLS block, report format). Described once so every doc says the same thing. */
import type { T } from "./build";

interface OptionText {
  text: T;
  default?: string;
  allowed?: string[];
}

export const OPTION_TEXT = {
  nginxVersion: {
    text: [
      "The nginx version you run (`nginx -v`). The generator only emits directives that exist in that version; a newer directive is left out and the notes list what was omitted and why (for example `http3` needs 1.25.0 and the standalone `http2 on;` needs 1.25.1).",
      "កំណែ nginx ដែលអ្នកប្រើ (`nginx -v`)។ ឧបករណ៍បង្កើតតែ directive ដែលមានក្នុងកំណែនោះ; directive ថ្មីជាងនេះត្រូវបានលុបចេញ ហើយកំណត់ចំណាំប្រាប់ថាអ្វីត្រូវបានលុបនិងមូលហេតុ (ឧទាហរណ៍ `http3` ត្រូវការ 1.25.0 ហើយ `http2 on;` ត្រូវការ 1.25.1)។",
    ],
    default: "1.28",
    allowed: ["1.18", "1.20", "1.22", "1.24", "1.26", "1.28 (stable)", "1.29 (mainline)"],
  },
  edition: {
    text: [
      "Open Source or NGINX Plus. Plus-only directives (`sticky`, `health_check`, `least_time`, `auth_jwt`...) are emitted only for Plus and are flagged when the edition is Open Source.",
      "Open Source ឬ NGINX Plus។ directive ដែលមានតែ Plus (`sticky`, `health_check`, `least_time`, `auth_jwt`...) ត្រូវបានបង្កើតតែសម្រាប់ Plus ហើយត្រូវបានសម្គាល់ពេលជ្រើស Open Source។",
    ],
    default: "oss",
    allowed: ["oss", "plus"],
  },
  output: {
    text: [
      "`conf` produces a file for `conf.d/` or `sites-available/` (it is included inside `http {}`); `full` wraps it in a complete `nginx.conf` with `events {}` and `http {}` so it can be tested alone.",
      "`conf` បង្កើតឯកសារសម្រាប់ `conf.d/` ឬ `sites-available/` (ត្រូវបាន include ក្នុង `http {}`); `full` ដាក់វាក្នុង `nginx.conf` ពេញលេញដែលមាន `events {}` និង `http {}` ដើម្បីសាកល្បងដោយឡែក។",
    ],
    default: "conf",
    allowed: ["conf", "full"],
  },
  tls: {
    text: [
      "Adds an HTTPS server (`listen 443 ssl`) with the certificate, protocol, cipher and session settings of the chosen TLS profile.",
      "បន្ថែមម៉ាស៊ីនមេ HTTPS (`listen 443 ssl`) ជាមួយ certificate, protocol, cipher និងការកំណត់ session តាម TLS profile ដែលបានជ្រើស។",
    ],
    default: "false",
  },
  certPath: {
    text: [
      "Path of the PEM certificate chain (leaf first, then intermediates) used by `ssl_certificate`. With Let's Encrypt this is `fullchain.pem`, not `cert.pem`.",
      "ផ្លូវទៅ certificate chain ជា PEM (leaf មុន បន្ទាប់មក intermediate) ដែល `ssl_certificate` ប្រើ។ ជាមួយ Let's Encrypt គឺ `fullchain.pem` មិនមែន `cert.pem` ទេ។",
    ],
    default: "/etc/letsencrypt/live/example.com/fullchain.pem",
  },
  keyPath: {
    text: [
      "Path of the PEM private key used by `ssl_certificate_key`. The file must be readable by the nginx master process (root) and by nobody else.",
      "ផ្លូវទៅ private key ជា PEM ដែល `ssl_certificate_key` ប្រើ។ ឯកសារត្រូវតែអានបានដោយ master process របស់ nginx (root) ហើយមិនឲ្យអ្នកផ្សេងអានបាន។",
    ],
    default: "/etc/letsencrypt/live/example.com/privkey.pem",
  },
  tlsProfile: {
    text: [
      "Mozilla-style TLS profile. `modern`: TLS 1.3 only. `intermediate`: TLS 1.2 and 1.3 with forward-secret AEAD ciphers (recommended). `old`: also TLS 1.0/1.1 and legacy ciphers for very old clients; use only when you must.",
      "TLS profile តាមស្តង់ដា Mozilla។ `modern`៖ TLS 1.3 ប៉ុណ្ណោះ។ `intermediate`៖ TLS 1.2 និង 1.3 ជាមួយ cipher AEAD ដែលមាន forward secrecy (ណែនាំ)។ `old`៖ បន្ថែម TLS 1.0/1.1 និង cipher ចាស់សម្រាប់ client ចាស់ខ្លាំង; ប្រើតែពេលចាំបាច់។",
    ],
    default: "intermediate",
    allowed: ["modern", "intermediate", "old"],
  },
  http2: {
    text: [
      "Enables HTTP/2 on the HTTPS server. For nginx 1.25.1+ the generator writes `http2 on;`; for older versions it adds `http2` to the `listen` line.",
      "បើក HTTP/2 លើម៉ាស៊ីនមេ HTTPS។ សម្រាប់ nginx 1.25.1+ ឧបករណ៍សរសេរ `http2 on;`; សម្រាប់កំណែចាស់ជាងនេះវាបន្ថែម `http2` ក្នុងបន្ទាត់ `listen`។",
    ],
    default: "true",
  },
  http3: {
    text: [
      "Adds HTTP/3 over QUIC: a `listen 443 quic` line, `http3 on;` and an `Alt-Svc` header so browsers upgrade. Needs nginx 1.25.0+ built with `--with-http_v3_module` and UDP port 443 open in the firewall.",
      "បន្ថែម HTTP/3 លើ QUIC៖ បន្ទាត់ `listen 443 quic`, `http3 on;` និង header `Alt-Svc` ដើម្បីឲ្យ browser ឡើងកម្រិត។ ត្រូវការ nginx 1.25.0+ ដែល build ជាមួយ `--with-http_v3_module` និងបើក UDP port 443 ក្នុង firewall។",
    ],
    default: "false",
  },
  hsts: {
    text: [
      "Adds `Strict-Transport-Security: max-age=63072000` (two years) with `always`, so browsers refuse plain HTTP for this host. Turn it on only when every subdomain you list can serve HTTPS.",
      "បន្ថែម `Strict-Transport-Security: max-age=63072000` (ពីរឆ្នាំ) ជាមួយ `always` ដើម្បីឲ្យ browser បដិសេធ HTTP ធម្មតាសម្រាប់ host នេះ។ បើកតែពេល subdomain ទាំងអស់ដែលអ្នកបញ្ជីអាចបម្រើ HTTPS បាន។",
    ],
    default: "true",
  },
  redirectHttp: {
    text: [
      "Adds a port-80 server that answers `301` to the same URL on HTTPS (`return 301 https://$host$request_uri;`).",
      "បន្ថែមម៉ាស៊ីនមេ port 80 ដែលឆ្លើយ `301` ទៅ URL ដដែលលើ HTTPS (`return 301 https://$host$request_uri;`)។",
    ],
    default: "true",
  },
  reportFormat: {
    text: [
      "Format of the findings report: `text` for the screen, `markdown` for tickets and pull requests, `json` for scripts and CI, `csv` for spreadsheets.",
      "ទ្រង់ទ្រាយរបាយការណ៍លទ្ធផល៖ `text` សម្រាប់អេក្រង់, `markdown` សម្រាប់ ticket និង pull request, `json` សម្រាប់ script និង CI, `csv` សម្រាប់ spreadsheet។",
    ],
    default: "text",
    allowed: ["text", "markdown", "json", "csv"],
  },
  mod_brotli: {
    text: [
      "Tick when `ngx_brotli` is compiled in or loaded with `load_module`. Without it the generator never emits `brotli*` directives (nginx -t would fail with `unknown directive`).",
      "ធីកពេល `ngx_brotli` ត្រូវបាន compile ឬផ្ទុកដោយ `load_module`។ បើគ្មានវា ឧបករណ៍មិនបង្កើត directive `brotli*` ទេ (nginx -t នឹងបរាជ័យដោយ `unknown directive`)។",
    ],
    default: "false",
  },
  mod_headers_more: {
    text: [
      "Tick when the third-party headers-more module is installed. It allows removing the `Server` header completely with `more_clear_headers`; without it only the version number can be hidden.",
      "ធីកពេល module ខាងក្រៅ headers-more ត្រូវបានដំឡើង។ វាអនុញ្ញាតឲ្យលុប header `Server` ទាំងស្រុងដោយ `more_clear_headers`; បើគ្មានវា គ្រាន់តែលាក់លេខកំណែបាន។",
    ],
    default: "false",
  },
  mod_njs: {
    text: [
      "Tick when the njs (nginx JavaScript) module is installed, so `js_import`, `js_set` and `js_content` count as available.",
      "ធីកពេល module njs (nginx JavaScript) ត្រូវបានដំឡើង ដើម្បីឲ្យ `js_import`, `js_set` និង `js_content` ត្រូវបានចាត់ទុកថាមាន។",
    ],
    default: "false",
  },
  mod_http_geoip: {
    text: [
      "Tick when the legacy GeoIP module (`ngx_http_geoip_module`, usually a dynamic module) is installed.",
      "ធីកពេល module GeoIP ចាស់ (`ngx_http_geoip_module` ជាទូទៅជា dynamic module) ត្រូវបានដំឡើង។",
    ],
    default: "false",
  },
} satisfies Record<string, OptionText>;
