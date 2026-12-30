import { khActive } from "../kh";
/* Logging generators: log_format, JSON and LEEF formats, syslog shipping and logrotate. */
import { Block } from "../builders";
import { TextOut } from "../../shared/report";
import {
  area,
  bool,
  domainOpt,
  emitBundle,
  emitConfig,
  fail,
  genTool,
  intOpt,
  num,
  pathOpt,
  safeArg,
  scaffold,
  sel,
  txt,
  type ToolCtx,
} from "./common";

const G = "Logging & Monitoring";
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

const nameOpt = (c: ToolCtx, def: string): string => {
  const n = (c.o.str("formatName", def) ?? def).trim();
  if (!NAME_RE.test(n)) fail(`"${n}" is not a valid format name (letters, digits and underscore, not starting with a digit).`);
  if (n === "combined") fail('"combined" is built into nginx and cannot be redefined. Pick another name.');
  return n;
};

const FIELD_OPTS = [
  bool("requestTime", "Request time ($request_time)", true),
  bool("upstream", "Upstream address, status and times", true),
  bool("cacheStatus", "Cache status ($upstream_cache_status)", false),
  bool("host", "Host header ($host)", false),
  bool("xff", "X-Forwarded-For", false),
  bool("requestId", "Request id ($request_id, nginx 1.11.0+)", false),
  bool("tls", "TLS protocol and cipher", false),
];

/** The $variables the Access Log Analyzer understands as key=value after the combined fields. */
function extraTokens(c: ToolCtx): string[] {
  const t: string[] = [];
  if (c.o.bool("requestTime", true)) t.push("request_time=$request_time");
  if (c.o.bool("upstream", true))
    t.push(
      'upstream_response_time="$upstream_response_time"',
      'upstream_connect_time="$upstream_connect_time"',
      'upstream_addr="$upstream_addr"',
      'upstream_status="$upstream_status"',
    );
  if (c.o.bool("cacheStatus")) t.push('upstream_cache_status="$upstream_cache_status"');
  if (c.o.bool("host")) t.push("host=$host");
  if (c.o.bool("xff")) t.push('xff="$http_x_forwarded_for"');
  if (c.o.bool("requestId")) {
    if (c.g.v("1.11.0")) t.push("request_id=$request_id");
    else c.g.note("log_format", "version", "$request_id needs nginx 1.11.0 or newer, so request_id was left out.");
  }
  if (c.o.bool("tls")) t.push('tls="$ssl_protocol/$ssl_cipher"');
  return t;
}

const COMBINED = '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent "$http_referer" "$http_user_agent"';

const sq = (s: string): string => {
  if (s.includes("'")) fail("The log format must not contain single quotes.");
  return `'${s}'`;
};

/** Emits log_format + access_log (with optional buffering, gzip, health-check skip) into http and a server. */
function logServer(c: ToolCtx, formats: (h: Block) => string, extra?: (s: Block) => void) {
  const path = pathOpt(c, "logPath", "/var/log/nginx/access.log");
  const buffer = (c.o.str("buffer", "off") ?? "off") as string;
  const skip = c.o.bool("skipHealth", true);
  const params: string[] = [];
  if (buffer !== "off") params.push(`buffer=${buffer}`, "flush=5s");
  const gz = intOpt(c, "gzip", 0, 0, 9);
  if (gz) params.push(`gzip=${gz}`);
  if (skip) params.push("if=$loggable");
  let name = "";
  return scaffold(c, {
    domain: domainOpt(c),
    http(h) {
      name = formats(h);
      if (skip) {
        h.sub("map", ["$request_uri", "$loggable"], "free", (m) => {
          m.d("default", "1");
          m.d("~^/(health|healthz|ping|ready|metrics)$", "0");
        });
      }
    },
    server(s) {
      s.d("access_log", path, name, ...params);
      s.d("error_log", "/var/log/nginx/error.log", c.o.str("errorLevel", "warn"));
      extra?.(s);
      s.sub("location", ["/"], "l", (l) => {
        l.d("root", "/var/www/html");
        l.d("try_files", "$uri", "$uri/", "=404");
      });
    },
  });
}

const COMMON = [
  txt("logPath", "Access log file", "/var/log/nginx/access.log"),
  sel(
    "buffer",
    "Write buffering",
    "off",
    [
      ["off", "Off (write every line)"],
      ["32k", "32 KB buffer, flush every 5 s"],
      ["64k", "64 KB buffer, flush every 5 s"],
    ],
    { help: "Buffering lowers disk writes on busy servers; the last seconds of log can be lost on a crash." },
  ),
  num("gzip", "Compress the log while writing (gzip level, 0 = off)", 0, 0, 9, {
    help: "Needs buffering for good ratios; read with zcat.",
  }),
  bool("skipHealth", "Do not log health checks (/health, /ping, /metrics ...)", true),
  sel("errorLevel", "error_log level", "warn", [
    ["error", "error"],
    ["warn", "warn"],
    ["notice", "notice"],
    ["info", "info"],
  ]),
];

// ------------------------------------------------------------------------------------------------ text format
genTool({
  slug: "nginx-log-format-generator",
  name: "Log Format Generator",
  group: G,
  basic: ["preset", "requestTime", "upstream"],
  options: [
    txt("formatName", "Format name", "timing"),
    sel("preset", "Starting point", "combined", [
      ["combined", "Combined (the nginx default)"],
      ["main", "Common log format (no referer / agent)"],
    ]),
    ...FIELD_OPTS,
    txt("extra", "Extra fields (space separated key=$variable)", "", {
      help: 'Example: country=$geoip_country_code  user="$remote_user". Values become part of the line.',
      placeholder: "key=$variable",
    }),
    sel("escape", "Escaping of variables", "default", [
      ["default", "default (\\xNN)"],
      ["json", "json"],
      ["none", "none (unsafe, raw values)"],
    ]),
    ...COMMON,
  ],
  examples: [{ label: "Combined plus timings and cache", options: { cacheStatus: true, host: true } }],
  run(c) {
    const name = nameOpt(c, "timing");
    const base =
      c.o.str("preset", "combined") === "main" ? '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent' : COMBINED;
    const extra = (c.o.str("extra", "") ?? "").trim();
    if (extra && !/^(?:[A-Za-z_][\w]*="?\$\{?\w+\}?"?\s*)+$/.test(extra))
      fail("Extra fields must look like key=$variable, for example country=$geoip_country_code.");
    const line = [base, ...extraTokens(c), ...(extra ? [extra] : [])].join(" ");
    const esc = c.o.str("escape", "default");
    const escArg = esc === "default" ? null : `escape=${esc}`;
    if (escArg && !c.g.v("1.11.8")) c.g.note("log_format", "version", `escape=${esc} needs nginx 1.11.8 or newer and was left out.`);
    const nodes = logServer(c, (h) => {
      h.d("log_format", name, c.g.v("1.11.8") ? escArg : null, sq(line));
      return name;
    });
    return emitConfig(c, nodes, "log-format.conf", [
      khActive()
        ? "# វិភាគកំណត់ហេតុដោយប្រើ Access Log Analyzer។ វាអានវាល key=value ដោយស្វ័យប្រវត្តិ។"
        : "# Analyze the logs with the Access Log Analyzer: the key=value fields are read automatically.",
    ]);
  },
});

// ------------------------------------------------------------------------------------------------ JSON
const JSON_FIELDS: [string, string, string, boolean][] = [
  ["time", "time_iso8601", "Time (ISO 8601)", true],
  ["remote_addr", "remote_addr", "Client address", true],
  ["request_method", "request_method", "Method", true],
  ["request_uri", "request_uri", "URI with query string", true],
  ["server_protocol", "server_protocol", "Protocol", true],
  ["status", "status", "Status", true],
  ["body_bytes_sent", "body_bytes_sent", "Body bytes sent", true],
  ["request_time", "request_time", "Request time", true],
  ["http_referer", "http_referer", "Referer", true],
  ["http_user_agent", "http_user_agent", "User agent", true],
  ["host", "host", "Host", true],
  ["upstream_addr", "upstream_addr", "Upstream address", true],
  ["upstream_status", "upstream_status", "Upstream status", true],
  ["upstream_response_time", "upstream_response_time", "Upstream response time", true],
  ["upstream_connect_time", "upstream_connect_time", "Upstream connect time", false],
  ["upstream_cache_status", "upstream_cache_status", "Cache status", false],
  ["http_x_forwarded_for", "http_x_forwarded_for", "X-Forwarded-For", false],
  ["request_id", "request_id", "Request id", false],
  ["ssl_protocol", "ssl_protocol", "TLS protocol", false],
  ["ssl_cipher", "ssl_cipher", "TLS cipher", false],
  ["request_length", "request_length", "Request length", false],
  ["scheme", "scheme", "Scheme", false],
];
const NUMERIC = new Set(["status", "body_bytes_sent", "request_time", "request_length"]);

genTool({
  slug: "nginx-json-log-format-generator",
  name: "JSON Log Format Generator",
  group: G,
  basic: ["numbers"],
  options: [
    txt("formatName", "Format name", "json_access"),
    bool(
      "numbers",
      "Write status, bytes and times as JSON numbers",
      true,
      "Numbers are easier to aggregate in Elasticsearch, Loki and Datadog.",
    ),
    ...JSON_FIELDS.map(([key, , label, def]) => bool(`f_${key}`, label, def)),
    area("extra", "Extra fields (one key=$variable per line)", "", { required: false, rows: 3, example: "country=$geoip_country_code" }),
    ...COMMON.filter((o) => o.name !== "gzip"),
  ],
  examples: [
    {
      label: "Minimal JSON",
      options: { f_http_referer: false, f_http_user_agent: false, f_upstream_addr: false, f_upstream_status: false, f_host: false },
    },
  ],
  run(c) {
    const name = nameOpt(c, "json_access");
    const useNum = c.o.bool("numbers", true);
    const parts: string[] = [];
    for (const [key, variable, , def] of JSON_FIELDS) {
      if (!c.o.bool(`f_${key}`, def)) continue;
      if (key === "request_id" && !c.g.v("1.11.0")) {
        c.g.note("log_format", "version", "$request_id needs nginx 1.11.0 or newer and was left out.");
        continue;
      }
      parts.push(useNum && NUMERIC.has(key) ? `"${key}":$${variable}` : `"${key}":"$${variable}"`);
    }
    for (const l of (c.o.str("extra", "") ?? "")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const m = /^([A-Za-z_][\w]*)=\$(\w+)$/.exec(l);
      if (!m) fail(`Extra field "${l}" must look like key=$variable.`);
      parts.push(`"${m![1]}":"$${m![2]}"`);
    }
    if (!parts.length) fail("Select at least one field.");
    const body = `{${parts.join(",")}}`;
    if (!c.g.v("1.11.8"))
      c.g.note(
        "log_format",
        "version",
        "escape=json needs nginx 1.11.8 or newer, so values are not JSON-escaped: a quote in a User-Agent can break the line.",
      );
    const nodes = logServer(c, (h) => {
      h.d("log_format", name, c.g.v("1.11.8") ? "escape=json" : null, sq(body));
      return name;
    });
    return emitConfig(c, nodes, "json-log-format.conf", [
      khActive()
        ? "# វត្ថុ JSON មួយក្នុងមួយបន្ទាត់។ អានដោយប្រើ Filebeat, Vector, Promtail ឬ Fluent Bit។"
        : "# One JSON object per line: read it with Filebeat, Vector, Promtail or Fluent Bit.",
    ]);
  },
});

// ------------------------------------------------------------------------------------------------ LEEF
genTool({
  slug: "nginx-leef-log-format-generator",
  name: "LEEF Log Format Generator",
  group: G,
  basic: ["version", "vendor"],
  options: [
    txt("formatName", "Format name", "leef"),
    sel("version", "LEEF version", "2.0", [
      ["2.0", "LEEF 2.0 (custom delimiter, IBM QRadar 7.2+)"],
      ["1.0", "LEEF 1.0 (tab delimited)"],
    ]),
    txt("vendor", "Vendor", "nginx"),
    txt("product", "Product", "nginx"),
    txt("eventId", "Event id", "access"),
    sel("delimiter", "LEEF 2.0 delimiter", "^", [
      ["^", "^ (caret)"],
      ["~", "~ (tilde)"],
      ["|", "| (pipe)"],
    ]),
    bool("requestTime", "Include response time (responseTime)", true),
    bool("userAgent", "Include user agent", true),
    ...COMMON.filter((o) => ["logPath", "buffer", "skipHealth", "errorLevel"].includes(o.name)),
  ],
  examples: [{ label: "LEEF 1.0", options: { version: "1.0" } }],
  run(c) {
    const name = nameOpt(c, "leef");
    const ver = c.o.str("version", "2.0");
    const clean = (k: string, v: string) => {
      if (!/^[A-Za-z0-9 ._-]+$/.test(v)) fail(`${k} may only contain letters, digits, space, dot, dash and underscore.`);
      return v.trim();
    };
    const vendor = clean("Vendor", c.o.str("vendor", "nginx") ?? "nginx");
    const product = clean("Product", c.o.str("product", "nginx") ?? "nginx");
    const eventId = clean("Event id", c.o.str("eventId", "access") ?? "access");
    const delim = ver === "2.0" ? (c.o.str("delimiter", "^") ?? "^") : "\\t";
    const attrs = [
      "devTime=$time_iso8601",
      ...(ver === "2.0" ? ["devTimeFormat=yyyy-MM-dd'T'HH:mm:ssXXX"] : []),
      "src=$remote_addr",
      "dst=$server_addr",
      "dstPort=$server_port",
      "proto=$server_protocol",
      "httpMethod=$request_method",
      "url=$request_uri",
      "httpStatus=$status",
      "bytesOut=$body_bytes_sent",
      "host=$host",
      ...(c.o.bool("requestTime", true) ? ["responseTime=$request_time"] : []),
      ...(c.o.bool("userAgent", true) ? ["userAgent=$http_user_agent"] : []),
    ];
    const header =
      ver === "2.0"
        ? `LEEF:2.0|${vendor}|${product}|$nginx_version|${eventId}|${delim}|`
        : `LEEF:1.0|${vendor}|${product}|$nginx_version|${eventId}|`;
    const body = header + attrs.join(delim);
    const nodes = logServer(c, (h) => {
      h.d("log_format", name, `"${body}"`);
      return name;
    });
    const out = emitConfig(c, nodes, "leef-log-format.conf", [
      ver === "2.0"
        ? khActive()
          ? `# LEEF 2.0 ប្រើសញ្ញាបំបែក "${delim}"។ តម្លៃ User-Agent ឬ URL ដែលមានសញ្ញានេះអាចបំបែកវាល។`
          : `# LEEF 2.0, delimiter "${delim}": User-Agent or URL values containing that character can split a field.`
        : khActive()
          ? "# LEEF 1.0 ប្រើតួអក្សរថេបរវាងគុណលក្ខណៈ (សរសេរជា \\t ដែល nginx បម្លែងជាថេបពិត)។"
          : "# LEEF 1.0 uses a tab between attributes (written as \\t, which nginx turns into a real tab).",
    ]);
    return out;
  },
});

// ------------------------------------------------------------------------------------------------ syslog
genTool({
  slug: "nginx-syslog-config-generator",
  name: "Syslog Config Generator",
  group: G,
  basic: ["target", "facility"],
  options: [
    sel(
      "target",
      "Syslog destination",
      "unix",
      [
        ["unix", "Local syslog socket (/dev/log)"],
        ["udp", "Remote syslog server (UDP)"],
      ],
      { help: "nginx sends syslog over UDP or a unix socket only. For TCP/TLS run a local rsyslog and forward from it." },
    ),
    txt("server", "Remote host:port (UDP)", "192.0.2.10:514"),
    txt("socket", "Local socket path", "/dev/log"),
    sel(
      "facility",
      "Access log facility",
      "local7",
      ["local0", "local1", "local2", "local3", "local4", "local5", "local6", "local7", "daemon", "user"].map((x) => [x, x]) as [
        string,
        string,
      ][],
    ),
    sel(
      "errorFacility",
      "Error log facility",
      "local6",
      ["local0", "local1", "local2", "local3", "local4", "local5", "local6", "local7", "daemon", "user"].map((x) => [x, x]) as [
        string,
        string,
      ][],
    ),
    txt("tag", "Tag (program name)", "nginx"),
    sel(
      "severity",
      "Access log severity",
      "info",
      ["emerg", "alert", "crit", "err", "warning", "notice", "info", "debug"].map((x) => [x, x]) as [string, string][],
    ),
    sel("errorLevel", "error_log level", "warn", [
      ["error", "error"],
      ["warn", "warn"],
      ["notice", "notice"],
      ["info", "info"],
    ]),
    sel("format", "Access log format", "combined", [
      ["combined", "combined"],
      ["json", "JSON (escape=json)"],
    ]),
    bool("nohostname", "Omit the host name from messages (nginx 1.9.7+)", false),
    bool("keepLocal", "Also keep the local log file", false),
    bool("rsyslog", "Include the matching rsyslog receiver config", true),
  ],
  examples: [{ label: "Remote collector", options: { target: "udp", server: "198.51.100.5:514" } }],
  run(c) {
    const remote = c.o.str("target", "unix") === "udp";
    const server = remote
      ? safeArg((c.o.str("server", "") ?? "").trim(), "Server")
      : safeArg((c.o.str("socket", "/dev/log") ?? "").trim(), "Socket");
    if (remote && !/^(?:[A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\]):\d{1,5}$/.test(server))
      fail("The remote server must look like host:port, for example 192.0.2.10:514.");
    if (!remote && !/^\/[^\s,;]+$/.test(server)) fail("The socket must be an absolute path such as /dev/log.");
    const tag = (c.o.str("tag", "nginx") ?? "nginx").trim();
    if (!/^[A-Za-z0-9_]{1,32}$/.test(tag)) fail("The tag may contain letters, digits and underscore only (max 32 characters).");
    if (!c.g.v("1.7.1")) fail("Syslog logging needs nginx 1.7.1 or newer.");
    const nh = c.o.bool("nohostname")
      ? c.g.v("1.9.7")
        ? ",nohostname"
        : (c.g.note("access_log", "version", "nohostname needs nginx 1.9.7 or newer and was left out."), "")
      : "";
    const dest = (fac: string, extra: string) =>
      `syslog:server=${remote ? server : `unix:${server}`},facility=${fac},tag=${tag}${extra}${nh}`;
    const json = c.o.str("format", "combined") === "json";
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (json)
          h.d(
            "log_format",
            "json_syslog",
            c.g.v("1.11.8") ? "escape=json" : null,
            sq(
              '{"time":"$time_iso8601","remote_addr":"$remote_addr","request":"$request","status":$status,"bytes":$body_bytes_sent,"request_time":$request_time,"referer":"$http_referer","agent":"$http_user_agent"}',
            ),
          );
      },
      server(s) {
        const fmt = json ? "json_syslog" : "combined";
        s.d("access_log", dest(c.o.str("facility", "local7") ?? "local7", `,severity=${c.o.str("severity", "info")}`), fmt);
        if (c.o.bool("keepLocal")) s.d("access_log", "/var/log/nginx/access.log", fmt);
        s.d("error_log", dest(c.o.str("errorFacility", "local6") ?? "local6", ""), c.o.str("errorLevel", "warn"));
        s.sub("location", ["/"], "l", (l) => {
          l.d("root", "/var/www/html");
          l.d("try_files", "$uri", "$uri/", "=404");
        });
      },
    });
    const conf = emitConfig(c, nodes, "syslog.conf");
    if (!c.o.bool("rsyslog", true)) return conf;
    const fa = c.o.str("facility", "local7");
    const efa = c.o.str("errorFacility", "local6");
    const rsys = [
      "# /etc/rsyslog.d/30-nginx.conf",
      ...(remote
        ? [
            khActive() ? "# នៅលើម៉ាស៊ីនប្រមូល (ម៉ាស៊ីនទទួលសារ UDP):" : "# On the collector (the machine that receives the UDP messages):",
            'module(load="imudp")',
            'input(type="imudp" port="514")',
            "",
          ]
        : []),
      `if $syslogfacility-text == '${fa}' and $programname == '${tag}' then /var/log/nginx-remote/access.log`,
      `if $syslogfacility-text == '${efa}' and $programname == '${tag}' then /var/log/nginx-remote/error.log`,
      "& stop",
      "",
      khActive()
        ? "# បន្ទាប់មក: mkdir -p /var/log/nginx-remote && systemctl restart rsyslog"
        : "# Then: mkdir -p /var/log/nginx-remote && systemctl restart rsyslog",
    ].join("\n");
    return emitBundle(
      c,
      [
        { path: "syslog.conf", content: conf.text, lang: "nginx" },
        { path: "rsyslog.conf", content: rsys, lang: "text" },
      ],
      "syslog.txt",
    );
  },
});

// ------------------------------------------------------------------------------------------------ logrotate
/** Syntax check of a logrotate file: balanced braces, known directives, valid counts. Returns the problems. */
export function checkLogrotate(text: string): string[] {
  const problems: string[] = [];
  const known = new Set([
    "compress",
    "nocompress",
    "delaycompress",
    "nodelaycompress",
    "missingok",
    "nomissingok",
    "notifempty",
    "ifempty",
    "sharedscripts",
    "nosharedscripts",
    "copytruncate",
    "nocopytruncate",
    "dateext",
    "nodateext",
    "create",
    "nocreate",
    "su",
    "rotate",
    "daily",
    "weekly",
    "monthly",
    "yearly",
    "size",
    "maxsize",
    "minsize",
    "maxage",
    "postrotate",
    "prerotate",
    "endscript",
    "compresscmd",
    "compressext",
    "dateformat",
    "olddir",
    "copy",
    "shred",
    "start",
    "extension",
    "mail",
    "nomail",
    "delaycompress",
    "lastaction",
    "firstaction",
    "createolddir",
  ]);
  let depth = 0;
  let inScript = false;
  for (const [i, raw] of text.split("\n").entries()) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    if (inScript) {
      if (l === "endscript") inScript = false;
      continue;
    }
    if (l.endsWith("{")) {
      depth += 1;
      if (depth > 1) problems.push(`Line ${i + 1}: nested block`);
      continue;
    }
    if (l === "}") {
      depth -= 1;
      continue;
    }
    const word = l.split(/\s+/)[0]!;
    if (depth === 0) continue;
    if (word === "postrotate" || word === "prerotate" || word === "firstaction" || word === "lastaction") inScript = true;
    if (!known.has(word)) problems.push(`Line ${i + 1}: unknown directive "${word}"`);
    if (word === "rotate" && !/^rotate\s+\d+$/.test(l)) problems.push(`Line ${i + 1}: rotate needs a number`);
    if ((word === "size" || word === "maxsize" || word === "minsize") && !/^\w+\s+\d+[kMG]?$/.test(l))
      problems.push(`Line ${i + 1}: ${word} needs a size such as 100M`);
    if (word === "create" && !/^create\s+[0-7]{3,4}(\s+\S+\s+\S+)?$/.test(l))
      problems.push(`Line ${i + 1}: create needs a mode and optionally user and group`);
  }
  if (depth !== 0) problems.push("Unbalanced braces");
  if (inScript) problems.push("Script without endscript");
  return problems;
}

genTool({
  slug: "nginx-log-rotation-generator",
  name: "Log Rotation Generator",
  group: G,
  noOutput: true,
  basic: ["frequency", "rotate"],
  outputLanguage: "text",
  options: [
    txt("logs", "Log files (glob)", "/var/log/nginx/*.log"),
    sel("frequency", "Rotate", "daily", [
      ["daily", "Daily"],
      ["weekly", "Weekly"],
      ["monthly", "Monthly"],
    ]),
    num("rotate", "Keep this many rotated logs", 14, 1, 3650),
    txt("maxsize", "Also rotate when larger than (optional, e.g. 500M)", ""),
    bool("compress", "Compress old logs (gzip)", true),
    bool("delaycompress", "Delay compression by one rotation", true),
    bool("dateext", "Date in file names", false),
    txt("owner", "New log file owner and group", "nginx adm"),
    sel("mode", "New log file mode", "0640", [
      ["0640", "0640"],
      ["0644", "0644"],
      ["0600", "0600"],
    ]),
    txt("pidFile", "nginx PID file", "/run/nginx.pid"),
    sel("method", "How nginx reopens logs", "usr1", [
      ["usr1", "kill -USR1 (recommended)"],
      ["reopen", "nginx -s reopen"],
      ["copytruncate", "copytruncate (no signal, may lose lines)"],
    ]),
  ],
  examples: [{ label: "Busy server, rotate at 500M", options: { frequency: "daily", maxsize: "500M", rotate: 30 } }],
  run(c) {
    const logs = safeArg((c.o.str("logs", "/var/log/nginx/*.log") ?? "").trim(), "Log files");
    if (!/^\/[^\s]+$/.test(logs)) fail("Log files must be an absolute path or glob without spaces.");
    const owner = (c.o.str("owner", "nginx adm") ?? "").trim();
    if (!/^[a-z_][a-z0-9_-]*\s+[a-z_][a-z0-9_-]*$/i.test(owner)) fail('The owner must be "user group", for example "nginx adm".');
    const pid = pathOpt(c, "pidFile", "/run/nginx.pid");
    const maxsize = (c.o.str("maxsize", "") ?? "").trim();
    if (maxsize && !/^\d+[kMG]?$/.test(maxsize)) fail("The size must look like 100M.");
    const method = c.o.str("method", "usr1");
    const compress = c.o.bool("compress", true);
    const body = [
      `${logs} {`,
      `    ${c.o.str("frequency", "daily")}`,
      "    missingok",
      `    rotate ${intOpt(c, "rotate", 14, 1, 3650)}`,
      ...(maxsize ? [`    maxsize ${maxsize}`] : []),
      ...(compress ? ["    compress", ...(c.o.bool("delaycompress", true) && method !== "copytruncate" ? ["    delaycompress"] : [])] : []),
      "    notifempty",
      ...(c.o.bool("dateext") ? ["    dateext"] : []),
      ...(method === "copytruncate"
        ? ["    copytruncate"]
        : [
            `    create ${c.o.str("mode", "0640")} ${owner}`,
            "    sharedscripts",
            "    postrotate",
            method === "usr1" ? `        [ -s ${pid} ] && kill -USR1 "$(cat ${pid})"` : "        nginx -s reopen",
            "    endscript",
          ]),
      "}",
      "",
    ].join("\n");
    const problems = checkLogrotate(body);
    if (problems.length) fail(`The generated file failed the syntax check: ${problems.join("; ")}`);
    const notes = [
      khActive() ? "# ដំឡើង:  sudo cp nginx.logrotate /etc/logrotate.d/nginx" : "# Install:  sudo cp nginx.logrotate /etc/logrotate.d/nginx",
      khActive()
        ? "# សាកល្បង: sudo logrotate -d /etc/logrotate.d/nginx   (រត់សាកល្បងដោយគ្មានការផ្លាស់ប្តូរ)"
        : "# Test:     sudo logrotate -d /etc/logrotate.d/nginx   (dry run, changes nothing)",
      khActive() ? "# បង្ខំ: sudo logrotate -f /etc/logrotate.d/nginx" : "# Force:    sudo logrotate -f /etc/logrotate.d/nginx",
      ...(method === "usr1"
        ? ["# nginx reopens its log files when it receives USR1; without this, it keeps writing to the rotated (renamed) file."]
        : []),
    ].join("\n");
    return new TextOut(`${notes}\n\n${body}`, "nginx.logrotate", "text/plain", {
      valid: true,
      errors: 0,
      warnings: 0,
      omitted: 0,
      nginxVersion: c.t.nginxVersion,
      edition: c.t.edition === "plus" ? "Plus" : "Open Source",
      lines: body.split("\n").length - 1,
      notes: c.g.notes,
      issues: [],
      files: [{ path: "nginx.logrotate", content: body, lang: "text" }],
    });
  },
});
