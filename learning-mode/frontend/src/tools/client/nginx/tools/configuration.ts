import { khActive } from "../kh";
/* Configuration group (12 tools): generator, formatter, validator, minifier, comparison, analyzer, server / location / upstream /
 * virtual host / environment generators and the directive reference. */
import {
  Block,
  cacheZone,
  gzipBlock,
  limitReqZone,
  listenBlock,
  proxyBody,
  securityHeaders,
  upstreamBlock,
  websocketMap,
  brotliBlock,
  type UpstreamServer,
} from "../builders";
import { analyze } from "../analyzer";
import { changesToText, compareConfigs } from "../compare";
import { printNodesToString } from "../printer/formatter";
import { parse } from "../parser";
import { argSummary, availabilityText, contextList, directiveMarkdown, searchDirectives } from "../reference";
import { analysisReport, issuesReport, type ReportFormat } from "../report";
import { textIn } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { CTX_LABEL, type Ctx } from "../directives";
import { validate } from "../validator";
import {
  TLS_OPTIONS,
  area,
  bool,
  defineTool,
  domainOpt,
  emitConfig,
  fail,
  genTool,
  intOpt,
  lines,
  num,
  pathOpt,
  safeArg,
  scaffold,
  sel,
  targetOptions,
  tlsFromOptions,
  txt,
} from "./common";
import { DEFAULT_SEC_HEADERS, denyHidden, phpSite, staticSite } from "./sites";

const G = "Configuration";

const SAMPLE_CONF = `worker_processes auto;
events { worker_connections 1024; }
http {
include mime.types;
    upstream app { server 127.0.0.1:3000; keepalive 16; }
  server {
        listen 80;
    server_name example.com www.example.com;
    # static files
    location ~* \\.(js|css|png)$ { expires 30d; }
    location / { proxy_pass http://app; proxy_set_header Host $host; }
  }
}
`;

const CONFIG_IN = (label = "nginx.conf") =>
  area("config", label, SAMPLE_CONF, { required: true, rows: 14, placeholder: "Paste your nginx configuration here" });

function parseOrFail(src: string) {
  const r = parse(src);
  const bad = r.issues.find((i) => i.code === "NGX002" || i.code === "NGX003" || i.code === "NGX004");
  if (bad) fail(`Line ${bad.line}, column ${bad.col}: ${bad.message}`, "INVALID_INPUT");
  return r;
}

// ------------------------------------------------------------------------------------------------ 1 config generator
genTool({
  slug: "nginx-config-generator",
  name: "Nginx Config Generator",
  group: G,
  modules: ["brotli", "headers_more"],
  basic: ["domain", "mode", "backend", "tls"],
  options: [
    txt("domain", "Domain name(s)", "example.com www.example.com", { help: "Space separated server names." }),
    sel("mode", "Site type", "proxy", [
      ["static", "Static website"],
      ["spa", "Single page app"],
      ["proxy", "Reverse proxy"],
      ["php", "PHP-FPM"],
    ]),
    txt("backend", "Backend address (proxy)", "http://127.0.0.1:3000"),
    txt("root", "Document root", "/var/www/example.com/html"),
    txt("phpSocket", "PHP-FPM address", "unix:/run/php/php8.3-fpm.sock"),
    ...TLS_OPTIONS,
    bool("websocket", "WebSocket support (proxy)", false),
    bool("gzip", "Gzip compression", true),
    bool("brotli", "Brotli compression (needs module)", false),
    bool("securityHeaders", "Security headers", true),
    bool("hideVersion", "Hide nginx version", true),
    bool("staticCache", "Cache static assets", true),
    bool("rateLimit", "Rate limit (10 requests/second per IP)", false),
    sel("logFormat", "Access log format", "combined", [
      ["combined", "Combined"],
      ["json", "JSON"],
    ]),
  ],
  examples: [
    { label: "Reverse proxy with HTTPS", options: { mode: "proxy", tls: true, websocket: true } },
    { label: "Single page app", options: { mode: "spa", staticCache: true, gzip: true } },
    { label: "PHP site, full nginx.conf", options: { mode: "php", output: "full" } },
  ],
  run(c) {
    const mode = c.o.choice("mode", ["static", "spa", "proxy", "php"] as const, "proxy");
    const domain = domainOpt(c);
    const tls = tlsFromOptions(c);
    const root = pathOpt(c, "root", "/var/www/example.com/html");
    const backend = safeArg(c.o.str("backend", "http://127.0.0.1:3000") ?? "", "Backend");
    const zone = "perip";
    const sec = c.o.bool("securityHeaders", true);
    const headers = (b: Block) =>
      securityHeaders(b, { ...DEFAULT_SEC_HEADERS, ...(tls?.hsts ? { hsts: { maxAge: 63072000, subdomains: true } } : {}) });
    const nodes = scaffold(c, {
      domain,
      tls: tls && { ...tls, hsts: false },
      http(h) {
        if (c.o.bool("hideVersion", true)) h.d("server_tokens", "off");
        if (c.o.str("logFormat") === "json") {
          h.d(
            "log_format",
            "json",
            "escape=json",
            `'{"time":"$time_iso8601","remote_addr":"$remote_addr","request":"$request","status":$status,"bytes":$body_bytes_sent,"rt":$request_time,"ua":"$http_user_agent"}'`,
          );
        }
        if (c.o.bool("gzip", true)) gzipBlock(h);
        if (c.o.bool("brotli")) brotliBlock(h);
        if (c.o.bool("rateLimit")) limitReqZone(h, { name: zone, rate: "10r/s" });
        if (mode === "proxy" && c.o.bool("websocket")) websocketMap(h);
      },
      server(s) {
        if (c.o.str("logFormat") === "json") s.d("access_log", "/var/log/nginx/access.json", "json");
        else s.d("access_log", "/var/log/nginx/access.log", "combined");
        s.d("error_log", "/var/log/nginx/error.log", "warn");
        if (sec) headers(s);
        if (c.o.bool("rateLimit")) s.d("limit_req", `zone=${zone}`, "burst=20", "nodelay");
        if (mode === "proxy") {
          denyHidden(s);
          s.sub("location", ["/"], "l", (l) => {
            proxyBody(l, { pass: backend, websocket: c.o.bool("websocket"), readTimeout: "60s", connectTimeout: "5s" });
          });
        } else if (mode === "php") {
          phpSite(s, { root, socket: safeArg(c.o.str("phpSocket", "") ?? "", "PHP-FPM address"), frontController: true });
        } else {
          staticSite(s, { root, spa: mode === "spa", cache: c.o.bool("staticCache", true), repeatHeaders: sec ? headers : undefined });
        }
      },
    });
    return emitConfig(c, nodes, c.o.str("output") === "full" ? "nginx.conf" : `${domain.split(" ")[0]}.conf`);
  },
});

// ------------------------------------------------------------------------------------------------ 2 formatter
defineTool({
  slug: "nginx-config-formatter",
  name: "Nginx Config Formatter",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "nginx",
  basic: ["indent", "keepBlankLines", "keepComments", "separateBlocks"],
  options: [
    CONFIG_IN(),
    sel("indent", "Indentation", "4", [
      ["2", "2 spaces"],
      ["4", "4 spaces"],
      ["8", "8 spaces"],
      ["tab", "Tab"],
    ]),
    bool("keepBlankLines", "Keep blank lines", true),
    bool("keepComments", "Keep comments", true),
    bool("separateBlocks", "Blank line between blocks", false),
  ],
  examples: [{ label: "Messy one-line config", options: {} }],
  run(c) {
    const src = textIn(c.o, "config", true, 1_000_000, "an nginx configuration");
    const r = parseOrFail(src);
    const ind = c.o.str("indent", "4") ?? "4";
    const text = printNodesToString(r.nodes, {
      indent: ind === "tab" ? "tab" : Number(ind),
      keepBlankLines: c.o.bool("keepBlankLines", true),
      keepComments: c.o.bool("keepComments", true),
      separateBlocks: c.o.bool("separateBlocks", false),
    });
    const hasSyntax = r.issues.length;
    return new TextOut(text, "nginx.conf", "text/plain", {
      lines: text.split("\n").length - 1,
      syntaxIssues: hasSyntax,
      changed: text !== src,
    });
  },
});

// ------------------------------------------------------------------------------------------------ 3 validator
export const REPORT_FORMATS = sel("reportFormat", "Report format", "text", [
  ["text", "Plain text"],
  ["markdown", "Markdown"],
  ["json", "JSON"],
  ["csv", "CSV"],
]);

defineTool({
  slug: "nginx-config-validator",
  name: "Nginx Config Validator",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["context", "nginxVersion", "edition", "reportFormat"],
  options: [
    CONFIG_IN(),
    sel("context", "Check as", "auto", [
      ["auto", "Detect (full file or fragment)"],
      ["m", "Main context (full nginx.conf)"],
      ["h", "Inside http"],
      ["s", "Inside server"],
      ["l", "Inside location"],
      ["st", "Inside stream"],
    ]),
    REPORT_FORMATS,
    ...targetOptions(["brotli", "headers_more", "njs", "http_geoip"]),
  ],
  run(c) {
    const src = textIn(c.o, "config", true, 1_000_000, "an nginx configuration");
    const ctx = c.o.str("context", "auto");
    const r = validate(src, { target: c.t, ...(ctx && ctx !== "auto" ? { context: ctx as Ctx } : {}) });
    const fmt = c.o.choice("reportFormat", ["text", "markdown", "json", "csv"] as const, "text") as ReportFormat;
    const summary = {
      valid: r.ok,
      errors: r.errors,
      warnings: r.warnings,
      infos: r.infos,
      checkedAs: CTX_LABEL[r.context],
      nginx: c.t.nginxVersion,
      edition: c.t.edition,
    };
    const head = `${r.ok ? "VALID" : "INVALID"}: ${r.errors} error(s), ${r.warnings} warning(s) - checked as ${CTX_LABEL[r.context]} context for nginx ${c.t.nginxVersion} ${c.t.edition === "plus" ? "Plus" : "Open Source"}\n\n`;
    const body = issuesReport(r.issues, fmt, summary);
    const ext = fmt === "markdown" ? "md" : fmt === "text" ? "txt" : fmt;
    return new TextOut(fmt === "text" ? head + body : body, `nginx-validation.${ext}`, "text/plain", { ...summary, issues: r.issues });
  },
});

// ------------------------------------------------------------------------------------------------ 4 minifier
defineTool({
  slug: "nginx-config-minifier",
  name: "Nginx Config Minifier",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "nginx",
  options: [CONFIG_IN(), bool("keepComments", "Keep comments", false)],
  run(c) {
    const src = textIn(c.o, "config", true, 1_000_000, "an nginx configuration");
    const r = parseOrFail(src);
    const text = printNodesToString(r.nodes, { minify: true, keepComments: c.o.bool("keepComments", false) });
    const before = src.length;
    return new TextOut(text, "nginx.min.conf", "text/plain", {
      before,
      after: text.length,
      savedPercent: before ? Math.round((1 - text.length / before) * 1000) / 10 : 0,
    });
  },
});

// ------------------------------------------------------------------------------------------------ 5 comparison
defineTool({
  slug: "nginx-config-comparison",
  name: "Nginx Config Comparison",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["reportFormat"],
  options: [
    area("configA", "Config A (before)", SAMPLE_CONF, { required: true, rows: 12 }),
    area(
      "configB",
      "Config B (after)",
      SAMPLE_CONF.replace("proxy_pass http://app", "proxy_pass http://app:8080")
        .replace("expires 30d", "expires 7d")
        .replace("listen 80;", "listen 80;\n    listen 443 ssl;"),
      { required: true, rows: 12 },
    ),
    REPORT_FORMATS,
  ],
  run(c) {
    const a = textIn(c.o, "configA", true, 1_000_000, "config A");
    const b = textIn(c.o, "configB", true, 1_000_000, "config B");
    parseOrFail(a);
    parseOrFail(b);
    const changes = compareConfigs(a, b);
    const fmt = c.o.choice("reportFormat", ["text", "markdown", "json", "csv"] as const, "text");
    const summary = {
      added: changes.filter((x) => x.kind === "added").length,
      removed: changes.filter((x) => x.kind === "removed").length,
      changed: changes.filter((x) => x.kind === "changed").length,
    };
    let text: string;
    if (fmt === "json") text = JSON.stringify({ summary, changes }, null, 2) + "\n";
    else if (fmt === "csv")
      text =
        [
          "kind,path,before,after",
          ...changes.map((x) => [x.kind, x.path, x.before ?? "", x.after ?? ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")),
        ].join("\n") + "\n";
    else if (fmt === "markdown")
      text = [
        (khActive() ? "# ការប្រៀបធៀបការកំណត់រចនាសម្ព័ន្ធ Nginx" : "# Nginx config comparison"),
        "",
        khActive()
          ? `បានបន្ថែម ${summary.added} បានលុប ${summary.removed} បានកែប្រែ ${summary.changed}`
          : `Added ${summary.added}, removed ${summary.removed}, changed ${summary.changed}`,
        "",
        "```diff",
        changesToText(changes).trimEnd(),
        "```",
        "",
      ].join("\n");
    else text = changesToText(changes);
    return new TextOut(text, `nginx-diff.${fmt === "markdown" ? "md" : fmt === "text" ? "txt" : fmt}`, "text/plain", {
      ...summary,
      identical: changes.length === 0,
    });
  },
});

// ------------------------------------------------------------------------------------------------ 6 analyzer
defineTool({
  slug: "nginx-config-analyzer",
  name: "Nginx Config Analyzer",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["reportFormat", "nginxVersion"],
  options: [CONFIG_IN(), REPORT_FORMATS, ...targetOptions()],
  run(c) {
    const src = textIn(c.o, "config", true, 1_000_000, "an nginx configuration");
    parseOrFail(src);
    const a = analyze(src, c.t);
    const fmt = c.o.choice("reportFormat", ["text", "markdown", "json", "csv"] as const, "text");
    return new TextOut(analysisReport(a, fmt), `nginx-analysis.${fmt === "markdown" ? "md" : fmt === "text" ? "txt" : fmt}`, "text/plain", {
      score: a.score,
      grade: a.grade,
      ...a.summary,
      errors: a.validation.errors,
      findings: a.findings,
    });
  },
});

// ------------------------------------------------------------------------------------------------ 7 server block
genTool({
  slug: "nginx-server-block-generator",
  name: "Server Block Generator",
  group: G,
  basic: ["domain", "root", "mode"],
  options: [
    txt("domain", "Server name(s)", "example.com www.example.com"),
    sel("mode", "Content", "static", [
      ["static", "Static files"],
      ["spa", "Single page app"],
      ["php", "PHP-FPM"],
      ["return", "Return a fixed answer"],
    ]),
    txt("root", "Document root", "/var/www/example.com/html"),
    txt("indexFiles", "Index files", "index.html index.htm"),
    ...TLS_OPTIONS,
    bool("wwwRedirect", "Redirect www to the bare domain", false),
    bool("defaultServer", "Make this the default server", false),
    bool("gzip", "Gzip", true),
    bool("securityHeaders", "Security headers", true),
    bool("customErrorPages", "Custom 404 and 50x pages", true),
    txt("accessLog", "Access log path", "/var/log/nginx/example.com.access.log"),
    txt("errorLog", "Error log path", "/var/log/nginx/example.com.error.log"),
  ],
  examples: [{ label: "HTTPS site with www redirect", options: { tls: true, wwwRedirect: true } }],
  run(c) {
    const domain = domainOpt(c);
    const names = domain.split(/\s+/);
    const tls = tlsFromOptions(c);
    const mode = c.o.choice("mode", ["static", "spa", "php", "return"] as const, "static");
    const bare = names[0].replace(/^www\./, "");
    const nodes = scaffold(c, {
      domain,
      tls,
      defaultServer: c.o.bool("defaultServer"),
      server(s) {
        if (c.o.bool("wwwRedirect")) {
          s.sub("if", [`($host = www.${bare})`], "i", (i) => i.d("return", 301, `${tls ? "https" : "http"}://${bare}$request_uri`));
        }
        s.d("access_log", pathOpt(c, "accessLog", "/var/log/nginx/access.log"), "combined");
        s.d("error_log", pathOpt(c, "errorLog", "/var/log/nginx/error.log"), "warn");
        if (c.o.bool("securityHeaders", true)) securityHeaders(s, { ...DEFAULT_SEC_HEADERS });
        const root = pathOpt(c, "root", "/var/www/html");
        if (mode === "return") {
          s.sub("location", ["/"], "l", (l) => l.d("return", 200, '"ok\\n"').d("add_header", "Content-Type", "text/plain"));
        } else if (mode === "php") {
          phpSite(s, { root, socket: "unix:/run/php/php8.3-fpm.sock", frontController: false });
        } else {
          staticSite(s, {
            root,
            index: c.o.str("indexFiles", "index.html") ?? "index.html",
            spa: mode === "spa",
            gzip: c.o.bool("gzip", true),
            cache: true,
            errorPage404: false,
          });
        }
        if (c.o.bool("customErrorPages", true)) {
          s.d("error_page", 404, "/404.html");
          s.d("error_page", 500, 502, 503, 504, "/50x.html");
          s.sub("location", ["=", "/50x.html"], "l", (l) => l.d("root", "/usr/share/nginx/html"));
        }
      },
    });
    return emitConfig(c, nodes, `${names[0]}.conf`);
  },
});

// ------------------------------------------------------------------------------------------------ 8 location block
const LOC_KINDS: [string, string][] = [
  ["static", "Serve static files (root)"],
  ["alias", "Serve a folder with alias"],
  ["proxy", "Proxy to a backend"],
  ["php", "PHP-FPM script handler"],
  ["static-assets", "Static assets with long cache"],
  ["deny", "Deny access"],
  ["return", "Return a status or text"],
  ["redirect", "Redirect"],
  ["internal", "Internal location (error pages, X-Accel)"],
  ["named", "Named location (@name)"],
  ["healthcheck", "Health check endpoint"],
];

genTool({
  slug: "nginx-location-block-generator",
  name: "Location Block Generator",
  group: G,
  basic: ["path", "match", "purpose", "target"],
  noOutput: true,
  options: [
    txt("path", "Path or pattern", "/api/", { help: "A prefix such as /api/, an exact path, or a regex when the match type is regex." }),
    sel("match", "Match type", "prefix", [
      ["prefix", "Prefix (location /path)"],
      ["exact", "Exact (= /path)"],
      ["priority", "Prefix, skip regex (^~ /path)"],
      ["regex", "Regex, case sensitive (~)"],
      ["iregex", "Regex, case insensitive (~*)"],
    ]),
    sel("purpose", "What the location does", "proxy", LOC_KINDS),
    txt("target", "Backend, folder, URL or text", "http://127.0.0.1:3000", {
      help: "Proxy: http://host:port. Static: folder. Redirect: URL. Return: status code or text.",
    }),
    txt("cacheDays", "Cache days for static assets", "30"),
    bool("websocket", "WebSocket", false),
    bool("cors", "Allow cross-origin requests (CORS *)", false),
    bool("logOff", "Disable access log", false),
  ],
  examples: [
    { label: "API proxy", options: { path: "/api/", purpose: "proxy", target: "http://127.0.0.1:3000" } },
    { label: "Block .git folders", options: { path: "/\\.git", match: "regex", purpose: "deny" } },
    { label: "Static assets", options: { path: "\\.(?:css|js|png|jpg|svg|woff2)$", match: "iregex", purpose: "static-assets" } },
  ],
  run(c) {
    const path = safeArg(c.o.str("path", "/") ?? "/", "Path");
    const match = c.o.choice("match", ["prefix", "exact", "priority", "regex", "iregex"] as const, "prefix");
    const purpose = c.o.str("purpose", "proxy") ?? "proxy";
    const target = safeArg((c.o.str("target", "") ?? "").trim(), "Target");
    const mod = { prefix: "", exact: "=", priority: "^~", regex: "~", iregex: "~*" }[match];
    const args = purpose === "named" ? [path.startsWith("@") ? path : `@${path.replace(/^\/+/, "")}`] : [...(mod ? [mod] : []), path];
    if (match === "regex" || match === "iregex") {
      try {
        new RegExp(path);
      } catch {
        fail(`"${path}" is not a valid regular expression.`);
      }
    }
    const l = c.g.block("s");
    l.sub("location", args, "l", (b) => {
      if (c.o.bool("logOff")) b.d("access_log", "off");
      if (c.o.bool("cors")) {
        b.d("add_header", "Access-Control-Allow-Origin", "*", "always");
      }
      switch (purpose) {
        case "proxy":
          if (!/^https?:\/\//.test(target)) fail("The proxy target must start with http:// or https://.");
          proxyBody(b, { pass: target, websocket: c.o.bool("websocket"), wsMap: false });
          break;
        case "static":
          b.d("root", target || "/var/www/html");
          b.d("try_files", "$uri", "$uri/", "=404");
          break;
        case "alias": {
          const a = target || "/var/www/files/";
          b.d("alias", a);
          if (match === "prefix" && path.endsWith("/") !== a.endsWith("/"))
            c.g.note(
              "alias",
              "info",
              "Make the location path and the alias path both end with a slash (or both not), otherwise requests map to the wrong file.",
            );
          break;
        }
        case "php":
          b.d("try_files", "$uri", "=404");
          b.d("fastcgi_split_path_info", "^(.+\\.php)(/.+)$");
          b.d("fastcgi_pass", target || "unix:/run/php/php8.3-fpm.sock");
          b.d("include", "fastcgi_params");
          b.d("fastcgi_param", "SCRIPT_FILENAME", "$document_root$fastcgi_script_name");
          break;
        case "static-assets":
          b.d("expires", `${Number(c.o.str("cacheDays", "30")) || 30}d`);
          b.d("add_header", "Cache-Control", '"public, immutable"');
          b.d("access_log", "off");
          break;
        case "deny":
          b.d("deny", "all");
          break;
        case "return":
          if (/^\d{3}$/.test(target)) b.d("return", target);
          else b.d("return", 200, `"${target.replace(/"/g, '\\"') || "ok"}"`);
          break;
        case "redirect":
          b.d("return", 301, target || "https://example.com$request_uri");
          break;
        case "internal":
          b.d("internal");
          b.d("root", target || "/usr/share/nginx/html");
          break;
        case "healthcheck":
          b.d("access_log", "off");
          b.d("add_header", "Content-Type", "text/plain");
          b.d("return", 200, '"healthy\\n"');
          break;
        default:
          b.d("return", 204);
      }
    });
    return emitConfig(c, l.nodes, "location.conf", [(khActive() ? "# ដាក់វាក្នុងប្លុក server { }។" : "# Put this inside a server { } block.")]);
  },
});

// ------------------------------------------------------------------------------------------------ 9 upstream block
export function parseServers(text: string, def: Partial<UpstreamServer> = {}): UpstreamServer[] {
  return lines(text).map((l) => {
    const [address, ...rest] = l.split(/\s+/);
    safeArg(l, "Server line");
    const s: UpstreamServer = { address, ...def };
    for (const r of rest) {
      const [k, v] = r.split("=");
      if (k === "weight") s.weight = Number(v);
      else if (k === "max_fails") s.maxFails = Number(v);
      else if (k === "fail_timeout") s.failTimeout = v;
      else if (k === "max_conns") s.maxConns = Number(v);
      else if (k === "backup") s.backup = true;
      else if (k === "down") s.down = true;
      else fail(`Unknown server parameter "${r}" (use weight=, max_fails=, fail_timeout=, max_conns=, backup, down).`);
    }
    return s;
  });
}

export const SERVERS_OPT = area(
  "servers",
  "Backend servers (one per line)",
  "10.0.0.11:8080 weight=3\n10.0.0.12:8080\n10.0.0.13:8080 backup",
  {
    required: true,
    rows: 6,
    help: "host:port followed by optional weight=N, max_fails=N, fail_timeout=30s, max_conns=N, backup, down.",
  },
);

export const METHOD_OPT = sel("method", "Balancing method", "round_robin", [
  ["round_robin", "Round robin (default)"],
  ["least_conn", "Least connections"],
  ["ip_hash", "IP hash (sticky by client IP)"],
  ["hash", "Hash of a key"],
  ["random", "Random (two choices)"],
  ["least_time", "Least time (Plus)"],
]);

genTool({
  slug: "nginx-upstream-block-generator",
  name: "Upstream Block Generator",
  group: G,
  basic: ["name", "servers", "method", "keepalive"],
  options: [
    txt("name", "Upstream name", "backend"),
    SERVERS_OPT,
    METHOD_OPT,
    txt("hashKey", "Hash key", "$request_uri"),
    bool("consistent", "Consistent hashing", true),
    num("keepalive", "Keep-alive connections (0 = off)", 16, 0, 1024),
    txt("keepaliveTimeout", "Keep-alive timeout", "60s"),
    num("maxFails", "Default max_fails", 3, 0, 100),
    txt("failTimeout", "Default fail_timeout", "30s"),
    bool("zone", "Shared memory zone", false),
    bool("withServer", "Add a server that uses the upstream", true),
  ],
  run(c) {
    const name = safeArg(c.o.str("name", "backend") ?? "backend", "Name");
    if (!/^[A-Za-z0-9_.-]+$/.test(name)) fail("The upstream name may contain letters, digits, _ . - only.");
    const servers = parseServers(c.o.str("servers", "") ?? "", {
      maxFails: intOpt(c, "maxFails", 3, 0, 100),
      failTimeout: c.o.str("failTimeout", "30s") ?? "30s",
    });
    if (!servers.length) fail("Add at least one backend server.");
    const method = c.o.choice("method", ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"] as const, "round_robin");
    const nodes = scaffold(c, {
      noServer: !c.o.bool("withServer", true),
      domain: "example.com",
      http(h) {
        upstreamBlock(h, {
          name,
          method,
          hashKey: c.o.str("hashKey", "$request_uri") ?? "$request_uri",
          consistent: c.o.bool("consistent", true),
          servers,
          keepalive: intOpt(c, "keepalive", 16, 0, 1024) || undefined,
          keepaliveTimeout: c.o.str("keepaliveTimeout") ?? undefined,
          zone: c.o.bool("zone") ? name : undefined,
        });
      },
      server(s) {
        s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: `http://${name}`, keepalive: intOpt(c, "keepalive", 16, 0, 1024) > 0 }));
      },
    });
    return emitConfig(c, nodes, `${name}.conf`);
  },
});

// ------------------------------------------------------------------------------------------------ 10 virtual host
genTool({
  slug: "nginx-virtual-host-generator",
  name: "Virtual Host Generator",
  group: G,
  basic: ["sites", "docRootBase"],
  options: [
    area(
      "sites",
      "Sites (one per line: domain [type] [backend or root])",
      "example.com static\nblog.example.com php\napp.example.com proxy http://127.0.0.1:3000",
      {
        required: true,
        rows: 6,
        help: "Types: static, spa, php, proxy. Proxy needs a URL. Optional root as the third word for static, spa and php.",
      },
    ),
    txt("docRootBase", "Web root base folder", "/var/www"),
    ...TLS_OPTIONS.slice(0, 1),
    txt("certBase", "Certificate folder", "/etc/letsencrypt/live"),
    bool("hsts", "HSTS (HTTPS only)", true),
    bool("wwwRedirect", "Redirect www to bare domain", true),
    bool("defaultCatchAll", "Add a catch-all default server (drops unknown hosts)", true),
  ],
  run(c) {
    const rows = lines(c.o.str("sites", "") ?? "");
    if (!rows.length) fail("Add at least one site.");
    const base = pathOpt(c, "docRootBase", "/var/www").replace(/\/$/, "");
    const certBase = pathOpt(c, "certBase", "/etc/letsencrypt/live").replace(/\/$/, "");
    const tls = c.o.bool("tls");
    const h = c.g.block("h");
    if (c.o.bool("defaultCatchAll", true)) {
      h.sub("server", [], "s", (s) => {
        listenBlock(s, { port: 80, defaultServer: true, ipv6: true });
        s.d("server_name", "_");
        s.d("return", 444);
      });
    }
    for (const row of rows) {
      const [domain, typeRaw = "static", third] = row.split(/\s+/);
      if (!/^[A-Za-z0-9.-]+$/.test(domain)) fail(`"${domain}" is not a valid domain.`);
      const type = typeRaw as "static" | "spa" | "php" | "proxy";
      if (!["static", "spa", "php", "proxy"].includes(type)) fail(`Unknown site type "${typeRaw}" (use static, spa, php or proxy).`);
      if (type === "proxy" && !/^https?:\/\/[^\s;{}]+$/.test(third ?? ""))
        fail(`The proxy site ${domain} needs a backend URL such as http://127.0.0.1:3000.`);
      const root = type === "proxy" ? "" : third && third.startsWith("/") ? third : `${base}/${domain}/html`;
      const bare = domain.replace(/^www\./, "");
      const www = c.o.bool("wwwRedirect", true) && !domain.startsWith("www.");
      if (tls) {
        h.sub("server", [], "s", (s) => {
          listenBlock(s, { port: 80, ipv6: true });
          s.d("server_name", domain, ...(www ? [`www.${domain}`] : []));
          s.sub("location", ["/.well-known/acme-challenge/"], "l", (l) => l.d("root", "/var/www/certbot"));
          s.sub("location", ["/"], "l", (l) => l.d("return", 301, "https://$host$request_uri"));
        });
      }
      h.sub("server", [], "s", (s) => {
        listenBlock(s, { port: tls ? 443 : 80, ssl: tls, http2: true, ipv6: true });
        s.d("server_name", domain);
        if (tls) {
          s.d("ssl_certificate", `${certBase}/${bare}/fullchain.pem`);
          s.d("ssl_certificate_key", `${certBase}/${bare}/privkey.pem`);
          s.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
          s.d("ssl_session_cache", "shared:SSL:10m");
          s.d("ssl_session_timeout", "1d");
          if (c.o.bool("hsts", true)) s.d("add_header", "Strict-Transport-Security", '"max-age=63072000; includeSubDomains"', "always");
        }
        s.d("access_log", `/var/log/nginx/${domain}.access.log`, "combined");
        s.d("error_log", `/var/log/nginx/${domain}.error.log`, "warn");
        if (type === "proxy") s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: third }));
        else if (type === "php") phpSite(s, { root, socket: "unix:/run/php/php8.3-fpm.sock", frontController: true });
        else staticSite(s, { root, spa: type === "spa", cache: true });
      });
      if (www && !tls) {
        h.sub("server", [], "s", (s) => {
          listenBlock(s, { port: 80 });
          s.d("server_name", `www.${domain}`);
          s.d("return", 301, `http://${domain}$request_uri`);
        });
      }
    }
    return emitConfig(c, scaffold(c, { noServer: true, http: (b) => b.push(h.nodes) }), "virtual-hosts.conf");
  },
});

// ------------------------------------------------------------------------------------------------ 11 environment
genTool({
  slug: "nginx-environment-config-generator",
  name: "Environment Config Generator",
  group: G,
  basic: ["environment", "domain", "backend"],
  options: [
    sel("environment", "Environment", "production", [
      ["development", "Development (no cache, verbose logs)"],
      ["staging", "Staging (production-like, noindex)"],
      ["production", "Production (hardened, cached)"],
    ]),
    txt("domain", "Domain", "example.com"),
    txt("backend", "Backend", "http://127.0.0.1:3000"),
    txt("root", "Static files folder", "/var/www/app/public"),
    ...TLS_OPTIONS.slice(0, 3),
  ],
  examples: [
    { label: "Development", options: { environment: "development", domain: "app.localhost" } },
    { label: "Staging", options: { environment: "staging", domain: "staging.example.com" } },
  ],
  run(c) {
    const env = c.o.choice("environment", ["development", "staging", "production"] as const, "production");
    const domain = domainOpt(c);
    const backend = safeArg(c.o.str("backend", "http://127.0.0.1:3000") ?? "", "Backend");
    const root = pathOpt(c, "root", "/var/www/app/public");
    const tls = env === "development" ? undefined : tlsFromOptions(c);
    const prod = env === "production";
    const nodes = scaffold(c, {
      domain,
      tls,
      http(h) {
        h.d("server_tokens", env === "development" ? "on" : "off");
        if (env === "development") websocketMap(h);
        if (prod) {
          gzipBlock(h);
          limitReqZone(h, { name: "perip", rate: "20r/s" });
          cacheZone(h, { path: "/var/cache/nginx/app", name: "app_cache", maxSize: "1g", inactive: "60m" });
        }
      },
      server(s) {
        s.d("access_log", env === "development" ? "/var/log/nginx/access.log" : "/var/log/nginx/access.log", "combined");
        s.d("error_log", "/var/log/nginx/error.log", env === "development" ? "info" : prod ? "warn" : "notice");
        if (env !== "development")
          securityHeaders(s, { ...DEFAULT_SEC_HEADERS, hsts: tls ? { maxAge: prod ? 63072000 : 3600, subdomains: prod } : false });
        if (env === "staging") {
          s.d("add_header", "X-Robots-Tag", '"noindex, nofollow"', "always");
          s.sub("location", ["=", "/robots.txt"], "l", (l) =>
            l.d("return", 200, '"User-agent: *\\nDisallow: /\\n"').d("add_header", "Content-Type", "text/plain"),
          );
        }
        if (prod) s.d("limit_req", "zone=perip", "burst=40", "nodelay");
        s.sub("location", ["/static/"], "l", (l) => {
          l.d("alias", `${root}/`);
          if (env === "development") {
            l.d("expires", "off");
            l.d("add_header", "Cache-Control", '"no-store"');
          } else {
            l.d("expires", prod ? "30d" : "1h");
            l.d("add_header", "Cache-Control", prod ? '"public, immutable"' : '"public"');
            l.d("access_log", "off");
          }
        });
        s.sub("location", ["/"], "l", (l) => {
          proxyBody(l, {
            pass: backend,
            websocket: env === "development",
            readTimeout: env === "development" ? "300s" : "60s",
            connectTimeout: "5s",
          });
          if (prod) {
            l.d("proxy_cache", "app_cache");
            l.d("proxy_cache_valid", 200, "301", "302", "1m");
            l.d("proxy_cache_use_stale", "error", "timeout", "updating", "http_500", "http_502", "http_503", "http_504");
            l.d("proxy_cache_background_update", "on");
            l.d("add_header", "X-Cache-Status", "$upstream_cache_status");
          }
          if (env === "development") l.d("add_header", "Cache-Control", '"no-store"');
        });
      },
    });
    return emitConfig(c, nodes, `${env}.conf`, [(khActive() ? `# បរិស្ថាន: ${env}` : `# Environment: ${env}`)]);
  },
});

// ------------------------------------------------------------------------------------------------ 12 directive reference
defineTool({
  slug: "nginx-directive-reference",
  name: "Nginx Directive Reference",
  group: G,
  outputLanguage: "markdown",
  basic: ["query", "context", "module"],
  options: [
    txt("query", "Search", "proxy_cache", { placeholder: "Directive name or word, e.g. gzip, timeout, rate", required: false }),
    sel("context", "Context", "any", [
      ["any", "Any context"],
      ...(Object.entries(CTX_LABEL).filter(([k]) => k !== "i" && k !== "il") as [string, string][]),
    ]),
    txt("module", "Module (e.g. proxy, ssl, gzip)", "", { required: false }),
    bool("commonOnly", "Only common directives", false),
    sel("format", "Output", "markdown", [
      ["markdown", "Markdown"],
      ["json", "JSON"],
      ["csv", "CSV"],
    ]),
    ...targetOptions(["brotli", "headers_more", "njs", "http_geoip"]),
  ],
  run(c) {
    const found = searchDirectives({
      text: c.o.str("query", "") ?? "",
      context: c.o.str("context", "any") ?? "any",
      module: c.o.str("module", "") || undefined,
      commonOnly: c.o.bool("commonOnly"),
      target: c.t,
    });
    const fmt = c.o.choice("format", ["markdown", "json", "csv"] as const, "markdown");
    const shown = found.slice(0, 200);
    let text: string;
    if (fmt === "json")
      text =
        JSON.stringify(
          shown.map((d) => ({
            name: d.name,
            contexts: contextList(d),
            arguments: argSummary(d),
            default: d.default,
            since: d.since,
            module: d.module,
            plus: d.plus,
            repeatable: d.repeatable,
            availability: availabilityText(d, c.t),
            description: d.description,
            descriptionKh: d.descriptionKh,
          })),
          null,
          2,
        ) + "\n";
    else if (fmt === "csv")
      text =
        [
          "name,contexts,arguments,default,since,module,plus,description",
          ...shown.map((d) =>
            [d.name, contextList(d).join("; "), argSummary(d), d.default, d.since, d.module, d.plus, d.description]
              .map((v) => `"${String(v).replace(/"/g, '""')}"`)
              .join(","),
          ),
        ].join("\n") + "\n";
    else
      text =
        `# ${found.length} directive(s)${found.length > shown.length ? ` (first ${shown.length} shown)` : ""}\n\n` +
        shown.map((d) => directiveMarkdown(d) + `- Availability for nginx ${c.t.nginxVersion}: ${availabilityText(d, c.t)}\n`).join("\n");
    return new TextOut(text, `nginx-directives.${fmt === "markdown" ? "md" : fmt}`, "text/plain", { matches: found.length });
  },
});
