import { khActive } from "../kh";
/* Deployment & Integration group (19 tools): Docker, Compose, Kubernetes Ingress, static / SPA / framework sites, application
 * servers, PostgreSQL TCP proxy, multi-application hosting, install / management commands and cron schedules. */
import { Block, gzipBlock, limitReqZone, listenBlock, proxyBody, securityHeaders, upstreamBlock, websocketMap } from "../builders";
import { TextOut } from "../../shared/report";
import {
  TLS_OPTIONS,
  area,
  bool,
  defineTool,
  domainOpt,
  emitBundle,
  emitConfig,
  fail,
  genTool,
  intOpt,
  lines,
  mainSection,
  num,
  pathOpt,
  safeArg,
  scaffold,
  sel,
  tlsFromOptions,
  txt,
  words,
  type BundleFile,
  type ToolCtx,
} from "./common";
import { parseServers, SERVERS_OPT } from "./configuration";
import { DEFAULT_SEC_HEADERS, denyHidden, phpSite, staticSite, STATIC_EXT } from "./sites";

const G = "Deployment & Integration";

const url = (c: ToolCtx, name: string, def: string): string => {
  const v = safeArg((c.o.str(name, def) ?? def).trim(), name);
  if (!/^https?:\/\/[^\s]+$/.test(v)) fail(`${name} must be a URL such as ${def}.`);
  return v;
};

const hostOnly = (u: string) => u.replace(/^https?:\/\//, "").replace(/\/.*$/, "");

// ================================================================================================ framework sites
const SITE_BASE = [
  txt("domain", "Domain name(s)", "example.com www.example.com"),
  ...TLS_OPTIONS,
  bool("gzip", "Gzip compression", true),
  bool("securityHeaders", "Security headers", true),
];

const secHeaders = (c: ToolCtx, tls: ReturnType<typeof tlsFromOptions>) => (b: Block) =>
  securityHeaders(b, { ...DEFAULT_SEC_HEADERS, ...(tls?.hsts ? { hsts: { maxAge: 63072000, subdomains: true } } : {}) });

/** A static / SPA / proxy site wrapped with the shared options. */
function siteTool(def: {
  slug: string;
  name: string;
  options: ReturnType<typeof txt>[];
  basic: string[];
  examples?: { label: string; options: Record<string, unknown> }[];
  http?: (c: ToolCtx, h: Block) => void;
  server: (c: ToolCtx, s: Block, headers: ((b: Block) => void) | undefined) => void;
}) {
  return genTool({
    slug: def.slug,
    name: def.name,
    group: G,
    basic: def.basic,
    options: [...SITE_BASE, ...def.options],
    examples: def.examples,
    run(c) {
      const tls = tlsFromOptions(c);
      const headers = c.o.bool("securityHeaders", true) ? secHeaders(c, tls) : undefined;
      const nodes = scaffold(c, {
        domain: domainOpt(c),
        tls,
        http(h) {
          if (c.o.bool("gzip", true)) gzipBlock(h);
          def.http?.(c, h);
        },
        server(s) {
          headers?.(s);
          def.server(c, s, headers);
        },
      });
      return emitConfig(c, nodes, `${def.slug.replace("nginx-", "").replace("-generator", "")}.conf`);
    },
  });
}

siteTool({
  slug: "nginx-static-website-config-generator",
  name: "Static Website Config Generator",
  basic: ["domain", "root", "cacheDays"],
  options: [
    txt("root", "Document root", "/var/www/example.com/html"),
    txt("index", "Index files", "index.html index.htm"),
    num("cacheDays", "Cache static assets for (days)", 30, 0, 3650),
    bool("custom404", "Custom 404 page (/404.html)", true),
    bool("cleanUrls", "Clean URLs (/about serves /about.html)", false),
    bool("wwwRedirect", "Redirect www to the bare domain", false),
  ],
  examples: [{ label: "HTTPS with clean URLs", options: { tls: true, cleanUrls: true } }],
  server(c, s, headers) {
    const root = pathOpt(c, "root", "/var/www/example.com/html");
    if (c.o.bool("wwwRedirect")) {
      const bare = domainOpt(c)
        .split(/\s+/)[0]
        .replace(/^www\./, "");
      s.sub("if", [`($host = www.${bare})`], "i", (i) => i.d("return", 301, `${c.o.bool("tls") ? "https" : "http"}://${bare}$request_uri`));
    }
    staticSite(s, {
      root,
      index: c.o.str("index", "index.html") ?? "index.html",
      cache: intOpt(c, "cacheDays", 30, 0, 3650) > 0,
      cacheDays: intOpt(c, "cacheDays", 30, 0, 3650),
      repeatHeaders: headers,
      errorPage404: c.o.bool("custom404", true),
      cleanUrls: c.o.bool("cleanUrls"),
    });
  },
});

siteTool({
  slug: "nginx-spa-config-generator",
  name: "SPA Config Generator",
  basic: ["domain", "root", "api"],
  options: [
    txt("root", "Build folder", "/var/www/app/dist"),
    txt("fallback", "Fallback file for client-side routes", "/index.html"),
    num("cacheDays", "Cache hashed assets for (days)", 365, 1, 3650),
    txt("api", "Proxy /api/ to (empty = no API)", "http://127.0.0.1:4000"),
    bool("websocket", "Proxy WebSocket on /api/", false),
    bool("cspHint", "Content-Security-Policy suited to SPAs", false),
  ],
  http: (c, h) => {
    if (c.o.bool("websocket")) websocketMap(h);
  },
  server(c, s, headers) {
    const fb = pathOpt(c, "fallback", "/index.html");
    const api = (c.o.str("api", "") ?? "").trim();
    if (c.o.bool("cspHint"))
      s.d(
        "add_header",
        "Content-Security-Policy",
        `"default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'"`,
        "always",
      );
    if (api)
      s.sub("location", ["/api/"], "l", (l) =>
        proxyBody(l, { pass: url(c, "api", "http://127.0.0.1:4000"), websocket: c.o.bool("websocket") }),
      );
    staticSite(s, {
      root: pathOpt(c, "root", "/var/www/app/dist"),
      spa: true,
      cache: true,
      cacheDays: intOpt(c, "cacheDays", 365, 1, 3650),
      fallback: fb,
      repeatHeaders: headers,
    });
  },
});

siteTool({
  slug: "nginx-react-nginx-generator",
  name: "React Nginx Generator",
  basic: ["domain", "root", "api"],
  options: [
    txt("root", "Build folder (react-scripts / Vite output)", "/var/www/react-app/build"),
    txt("api", "Proxy /api/ to (empty = none)", "http://127.0.0.1:5000"),
    txt("publicPath", "Public path (homepage / base)", "/"),
    bool("immutableStatic", "Immutable cache for /static/ and /assets/ (hashed file names)", true),
  ],
  server(c, s, headers) {
    const root = pathOpt(c, "root", "/var/www/react-app/build");
    const base = pathOpt(c, "publicPath", "/");
    const api = (c.o.str("api", "") ?? "").trim();
    s.d("root", root);
    s.d("index", "index.html");
    denyHidden(s);
    if (api) s.sub("location", ["/api/"], "l", (l) => proxyBody(l, { pass: url(c, "api", "http://127.0.0.1:5000") }));
    if (c.o.bool("immutableStatic", true))
      s.sub("location", ["~", "^/(?:static|assets)/"], "l", (l) => {
        l.d("expires", "1y");
        l.d("add_header", "Cache-Control", '"public, immutable"');
        headers?.(l);
        l.d("access_log", "off");
      });
    s.sub("location", ["=", `${base.replace(/\/$/, "")}/index.html`], "l", (l) => {
      l.d("add_header", "Cache-Control", '"no-cache"');
      headers?.(l);
    });
    s.sub("location", [base], "l", (l) => l.d("try_files", "$uri", "$uri/", `${base.replace(/\/$/, "")}/index.html`));
    c.g.note(
      "try_files",
      "info",
      "Client-side routes (React Router) fall back to index.html, so unknown URLs return 200 with the app; handle the 404 inside the app.",
    );
  },
});

siteTool({
  slug: "nginx-angular-nginx-generator",
  name: "Angular Nginx Generator",
  basic: ["domain", "root", "locales"],
  options: [
    txt("root", "Build output (dist/<app>/browser)", "/var/www/angular-app/dist/app/browser"),
    txt("locales", "Locales for i18n builds (space separated, empty = single build)", ""),
    txt("api", "Proxy /api/ to (empty = none)", ""),
    bool("brotliHint", "Serve pre-compressed .gz files (gzip_static)", false),
  ],
  server(c, s, headers) {
    const root = pathOpt(c, "root", "/var/www/angular-app/dist/app/browser");
    const api = (c.o.str("api", "") ?? "").trim();
    const locales = words(c.o.str("locales", ""));
    for (const l of locales) if (!/^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(l)) fail(`"${l}" is not a locale such as en or fr-CA.`);
    if (c.o.bool("brotliHint")) s.d("gzip_static", "on");
    if (api) s.sub("location", ["/api/"], "l", (l) => proxyBody(l, { pass: url(c, "api", "http://127.0.0.1:4000") }));
    if (locales.length) {
      s.d("root", root);
      for (const l of locales) {
        s.sub("location", [`/${l}/`], "l", (b) => {
          b.d("try_files", "$uri", "$uri/", `/${l}/index.html`);
        });
      }
      s.sub("location", ["="], "l", () => {});
      s.nodes.pop();
      s.sub("location", ["/"], "l", (b) => b.d("return", 302, `/${locales[0]}/`));
      s.sub("location", ["~*", `\\.(?:${STATIC_EXT})$`], "l", (l) => {
        l.d("expires", "1y");
        l.d("add_header", "Cache-Control", '"public, immutable"');
        headers?.(l);
      });
    } else staticSite(s, { root, spa: true, cache: true, cacheDays: 365, repeatHeaders: headers });
  },
});

siteTool({
  slug: "nginx-vuejs-nginx-generator",
  name: "Vue.js Nginx Generator",
  basic: ["domain", "root", "history"],
  options: [
    txt("root", "Build folder (dist)", "/var/www/vue-app/dist"),
    sel("history", "Router mode", "history", [
      ["history", "History mode (clean URLs, needs fallback)"],
      ["hash", "Hash mode (#/route, no fallback needed)"],
    ]),
    txt("base", "Base path", "/"),
    txt("api", "Proxy /api/ to (empty = none)", "http://127.0.0.1:3000"),
    bool("devProxy", "Also proxy /ws for the Vite / Vue CLI dev server (HMR)", false),
  ],
  http(c, h) {
    if (c.o.bool("devProxy")) websocketMap(h);
  },
  server(c, s, headers) {
    const api = (c.o.str("api", "") ?? "").trim();
    if (api) s.sub("location", ["/api/"], "l", (l) => proxyBody(l, { pass: url(c, "api", "http://127.0.0.1:3000") }));
    if (c.o.bool("devProxy")) s.sub("location", ["/ws"], "l", (l) => proxyBody(l, { pass: "http://127.0.0.1:5173", websocket: true }));
    const base = pathOpt(c, "base", "/");
    staticSite(s, {
      root: pathOpt(c, "root", "/var/www/vue-app/dist"),
      spa: c.o.str("history") === "history",
      cache: true,
      cacheDays: 365,
      fallback: `${base.replace(/\/$/, "")}/index.html`,
      repeatHeaders: headers,
    });
  },
});

siteTool({
  slug: "nginx-nextjs-nginx-generator",
  name: "Next.js Nginx Generator",
  basic: ["domain", "backend", "staticMode"],
  options: [
    txt("backend", "Next.js server", "http://127.0.0.1:3000"),
    sel("staticMode", "/_next/static files", "proxy-cache", [
      ["proxy-cache", "Proxy and cache them"],
      ["alias", "Serve straight from disk (.next/static)"],
    ]),
    txt("staticPath", ".next/static folder (alias mode)", "/var/www/nextjs-app/.next/static/"),
    bool("imageCache", "Cache /_next/image optimised images", true),
    bool("websocket", "WebSocket (dev server HMR)", false),
    txt("clientMaxBody", "Max request body (API routes, uploads)", "10m"),
  ],
  http(c, h) {
    if (c.o.bool("websocket")) websocketMap(h);
    h.d(
      "proxy_cache_path",
      "/var/cache/nginx/nextjs",
      "levels=1:2",
      "keys_zone=nextjs_cache:10m",
      "max_size=1g",
      "inactive=60m",
      "use_temp_path=off",
    );
  },
  server(c, s, headers) {
    const backend = url(c, "backend", "http://127.0.0.1:3000");
    s.d("client_max_body_size", c.o.str("clientMaxBody", "10m") ?? "10m");
    if (c.o.str("staticMode") === "alias") {
      s.sub("location", ["/_next/static/"], "l", (l) => {
        l.d("alias", pathOpt(c, "staticPath", "/var/www/nextjs-app/.next/static/"));
        l.d("expires", "1y");
        l.d("add_header", "Cache-Control", '"public, immutable"');
        headers?.(l);
        l.d("access_log", "off");
      });
    } else {
      s.sub("location", ["/_next/static/"], "l", (l) => {
        proxyBody(l, { pass: backend });
        l.d("proxy_cache", "nextjs_cache");
        l.d("proxy_cache_valid", 200, 302, "365d");
        l.d("proxy_cache_valid", 404, "1m");
        l.d("add_header", "Cache-Control", '"public, max-age=31536000, immutable"');
      });
    }
    if (c.o.bool("imageCache", true))
      s.sub("location", ["/_next/image"], "l", (l) => {
        proxyBody(l, { pass: backend });
        l.d("proxy_cache", "nextjs_cache");
        l.d("proxy_cache_valid", 200, "60m");
        l.d("proxy_cache_use_stale", "error", "timeout", "updating");
        l.d("add_header", "X-Cache-Status", "$upstream_cache_status");
      });
    s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: backend, websocket: c.o.bool("websocket"), readTimeout: "60s" }));
  },
});

siteTool({
  slug: "nginx-spring-boot-nginx-generator",
  name: "Spring Boot Nginx Generator",
  basic: ["domain", "backend", "contextPath"],
  options: [
    txt("backend", "Spring Boot server", "http://127.0.0.1:8080"),
    txt("contextPath", "Context path (server.servlet.context-path)", "/"),
    bool("blockActuator", "Block /actuator from the internet (allow health only)", true),
    bool("websocket", "WebSocket / STOMP on /ws", false),
    txt("clientMaxBody", "Max upload size (match spring.servlet.multipart.max-file-size)", "20m"),
    txt("readTimeout", "Read timeout", "120s"),
    bool("keepalive", "Keep-alive connections to Spring Boot", true),
    txt("staticRoot", "Serve /static/ from nginx (empty = let Spring serve it)", ""),
  ],
  http(c, h) {
    if (c.o.bool("websocket")) websocketMap(h);
    if (c.o.bool("keepalive", true))
      upstreamBlock(h, { name: "spring", servers: [{ address: hostOnly(url(c, "backend", "http://127.0.0.1:8080")) }], keepalive: 32 });
  },
  server(c, s) {
    const ka = c.o.bool("keepalive", true);
    const backend = ka ? "http://spring" : url(c, "backend", "http://127.0.0.1:8080");
    const ctx = pathOpt(c, "contextPath", "/");
    s.d("client_max_body_size", c.o.str("clientMaxBody", "20m") ?? "20m");
    if (c.o.bool("blockActuator", true)) {
      s.sub("location", ["=", `${ctx.replace(/\/$/, "")}/actuator/health`], "l", (l) => proxyBody(l, { pass: backend, keepalive: ka }));
      s.sub("location", ["^~", `${ctx.replace(/\/$/, "")}/actuator`], "l", (l) => l.d("return", 404));
    }
    if (c.o.bool("websocket"))
      s.sub("location", ["/ws"], "l", (l) => proxyBody(l, { pass: backend, websocket: true, readTimeout: "3600s" }));
    const sr = (c.o.str("staticRoot", "") ?? "").trim();
    if (sr)
      s.sub("location", ["/static/"], "l", (l) => {
        l.d("alias", safeArg(sr, "Static root").replace(/\/?$/, "/"));
        l.d("expires", "30d");
      });
    s.sub("location", [ctx], "l", (l) => {
      proxyBody(l, {
        pass: backend,
        keepalive: ka,
        readTimeout: c.o.str("readTimeout", "120s") ?? "120s",
        connectTimeout: "5s",
        extraHeaders: [["X-Forwarded-Port", "$server_port"]],
      });
    });
    c.g.note(
      "proxy_set_header",
      "info",
      "Set server.forward-headers-strategy=native (Spring Boot 2.2+) so Spring honours X-Forwarded-Proto and X-Forwarded-For.",
    );
  },
});

siteTool({
  slug: "nginx-nodejs-nginx-generator",
  name: "Node.js Nginx Generator",
  basic: ["domain", "servers", "staticRoot"],
  options: [
    SERVERS_OPT,
    txt("staticRoot", "Serve static files from nginx (folder, empty = none)", "/var/www/node-app/public"),
    txt("staticPaths", "Static URL prefixes", "/static/ /assets/ /uploads/"),
    sel("method", "Balancing", "least_conn", [
      ["round_robin", "Round robin"],
      ["least_conn", "Least connections"],
      ["ip_hash", "IP hash (sticky, for Socket.IO without Redis)"],
    ]),
    bool("websocket", "WebSocket / Socket.IO", true),
    txt("socketPath", "Socket.IO path", "/socket.io/"),
    num("keepalive", "Keep-alive connections", 64, 0, 2048),
  ],
  examples: [{ label: "Cluster of 3 processes", options: { servers: "127.0.0.1:3000\n127.0.0.1:3001\n127.0.0.1:3002" } }],
  http(c, h) {
    const servers = parseServers(c.o.str("servers", "") ?? "");
    if (!servers.length) fail("Add at least one Node.js process.");
    if (c.o.bool("websocket", true)) websocketMap(h);
    const m = c.o.choice("method", ["round_robin", "least_conn", "ip_hash"] as const, "least_conn");
    upstreamBlock(h, {
      name: "node_app",
      method: m === "round_robin" ? undefined : m,
      servers,
      keepalive: intOpt(c, "keepalive", 64, 0, 2048) || undefined,
    });
  },
  server(c, s) {
    const ka = intOpt(c, "keepalive", 64, 0, 2048) > 0;
    const root = (c.o.str("staticRoot", "") ?? "").trim();
    if (root)
      for (const p of words(c.o.str("staticPaths", ""))) {
        if (!p.startsWith("/")) fail(`Static prefix "${p}" must start with /.`);
        s.sub("location", [safeArg(p, "Prefix")], "l", (l) => {
          l.d("root", safeArg(root, "Static root"));
          l.d("expires", "30d");
          l.d("access_log", "off");
          l.d("try_files", "$uri", "=404");
        });
      }
    if (c.o.bool("websocket", true))
      s.sub("location", [pathOpt(c, "socketPath", "/socket.io/")], "l", (l) =>
        proxyBody(l, { pass: "http://node_app", websocket: true, readTimeout: "3600s" }),
      );
    s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: "http://node_app", keepalive: ka, websocket: c.o.bool("websocket", true) }));
    c.g.note("proxy_set_header", "info", "In Express call app.set('trust proxy', 1) so req.ip and req.protocol use the forwarded headers.");
  },
});

siteTool({
  slug: "nginx-php-nginx-generator",
  name: "PHP-FPM Nginx Generator",
  basic: ["domain", "root", "socket"],
  options: [
    txt("root", "Document root", "/var/www/example.com/public"),
    sel("connection", "PHP-FPM connection", "socket", [
      ["socket", "Unix socket"],
      ["tcp", "TCP (host:port)"],
    ]),
    txt("socket", "Socket or address", "unix:/run/php/php8.3-fpm.sock"),
    bool("frontController", "Front controller (Laravel, Symfony: all routes to index.php)", true),
    txt("uploads", "Block PHP in this uploads folder (empty = off)", "uploads"),
    bool("fpmStatus", "Expose PHP-FPM status on /fpm-status (localhost only)", false),
    txt("maxBody", "client_max_body_size (upload_max_filesize)", "20m"),
    txt("readTimeout", "fastcgi_read_timeout (max_execution_time)", "60s"),
    bool("fastcgiCache", "FastCGI micro-cache (1 minute)", false),
  ],
  http(c, h) {
    if (c.o.bool("fastcgiCache"))
      h.d("fastcgi_cache_path", "/var/cache/nginx/fastcgi", "levels=1:2", "keys_zone=php_cache:10m", "max_size=256m", "inactive=10m");
  },
  server(c, s) {
    const socket = safeArg((c.o.str("socket", "unix:/run/php/php8.3-fpm.sock") ?? "").trim(), "Socket");
    s.d("client_max_body_size", c.o.str("maxBody", "20m") ?? "20m");
    phpSite(s, {
      root: pathOpt(c, "root", "/var/www/example.com/public"),
      socket,
      frontController: c.o.bool("frontController", true),
      uploads: (c.o.str("uploads", "") ?? "").trim() || undefined,
    });
    if (c.o.bool("fpmStatus"))
      s.sub("location", ["=", "/fpm-status"], "l", (l) => {
        l.d("allow", "127.0.0.1");
        l.d("deny", "all");
        l.d("include", "fastcgi_params");
        l.d("fastcgi_param", "SCRIPT_FILENAME", "$fastcgi_script_name");
        l.d("fastcgi_pass", socket);
      });
    const php = s.nodes.find(
      (n) => n.type === "directive" && n.name === "location" && n.args[0]?.value === "~" && n.args[1]?.value === "\\.php$",
    );
    if (php && php.type === "directive" && php.block) {
      const inner = s.g.block("l");
      inner.d("fastcgi_read_timeout", c.o.str("readTimeout", "60s") ?? "60s");
      if (c.o.bool("fastcgiCache")) {
        inner.d("fastcgi_cache", "php_cache");
        inner.d("fastcgi_cache_key", "$scheme$request_method$host$request_uri");
        inner.d("fastcgi_cache_valid", 200, "1m");
      }
      php.block = php.block.filter((n) => !(n.type === "directive" && n.name === "fastcgi_read_timeout")).concat(inner.nodes);
    }
  },
});

siteTool({
  slug: "nginx-python-nginx-generator",
  name: "Python Nginx Generator",
  basic: ["domain", "mode", "address"],
  options: [
    sel("mode", "Application server", "gunicorn", [
      ["gunicorn", "Gunicorn / Uvicorn (HTTP proxy)"],
      ["uwsgi", "uWSGI (uwsgi protocol)"],
    ]),
    txt("address", "Application address", "unix:/run/gunicorn.sock", {
      help: "gunicorn: unix:/path.sock or host:port. uWSGI: unix:/path.sock or host:port.",
    }),
    txt("staticUrl", "Static URL", "/static/"),
    txt("staticRoot", "Static folder (STATIC_ROOT, empty = none)", "/var/www/app/static/"),
    txt("mediaUrl", "Media URL", "/media/"),
    txt("mediaRoot", "Media folder (MEDIA_ROOT, empty = none)", "/var/www/app/media/"),
    txt("maxBody", "client_max_body_size", "20m"),
    txt("readTimeout", "Read timeout", "60s"),
    bool("websocket", "WebSocket (Channels, Uvicorn)", false),
  ],
  http(c, h) {
    if (c.o.bool("websocket")) websocketMap(h);
    const addr = safeArg((c.o.str("address", "") ?? "").trim(), "Address");
    upstreamBlock(h, { name: "python_app", servers: [{ address: addr }] });
  },
  server(c, s) {
    s.d("client_max_body_size", c.o.str("maxBody", "20m") ?? "20m");
    for (const [u, r] of [
      ["staticUrl", "staticRoot"],
      ["mediaUrl", "mediaRoot"],
    ] as const) {
      const root = (c.o.str(r, "") ?? "").trim();
      if (!root) continue;
      s.sub("location", [pathOpt(c, u, "/static/")], "l", (l) => {
        l.d("alias", safeArg(root, "Folder").replace(/\/?$/, "/"));
        l.d("expires", "30d");
        l.d("access_log", "off");
      });
    }
    s.sub("location", ["/"], "l", (l) => {
      if (c.o.str("mode") === "uwsgi") {
        l.d("include", "uwsgi_params");
        l.d("uwsgi_pass", "python_app");
        l.d("uwsgi_read_timeout", c.o.str("readTimeout", "60s") ?? "60s");
      } else {
        proxyBody(l, {
          pass: "http://python_app",
          websocket: c.o.bool("websocket"),
          readTimeout: c.o.str("readTimeout", "60s") ?? "60s",
          host: "host",
        });
      }
    });
  },
});

siteTool({
  slug: "nginx-wordpress-nginx-generator",
  name: "WordPress Nginx Generator",
  basic: ["domain", "root", "socket"],
  options: [
    txt("root", "WordPress folder", "/var/www/wordpress"),
    txt("socket", "PHP-FPM socket or address", "unix:/run/php/php8.3-fpm.sock"),
    bool("multisite", "Multisite (subdirectory)", false),
    bool("cache", "FastCGI page cache (skips logged-in users and carts)", true),
    bool("blockXmlrpc", "Block xmlrpc.php", true),
    bool("limitLogin", "Rate limit wp-login.php (1 request/second)", true),
    bool("blockUploadsPhp", "Never run PHP in wp-content/uploads", true),
    txt("maxBody", "client_max_body_size", "64m"),
  ],
  http(c, h) {
    if (c.o.bool("cache", true)) {
      h.d("fastcgi_cache_path", "/var/cache/nginx/wordpress", "levels=1:2", "keys_zone=WORDPRESS:20m", "max_size=512m", "inactive=60m");
      h.d("fastcgi_cache_key", '"$scheme$request_method$host$request_uri"');
      h.sub("map", ["$http_cookie", "$skip_cache"], "free", (m) => {
        m.entry("default", 0);
        m.entry('"~*(wordpress_logged_in|comment_author|woocommerce_items_in_cart|wp-postpass)"', 1);
      });
    }
    if (c.o.bool("limitLogin", true)) limitReqZone(h, { name: "wplogin", rate: "1r/s", size: "10m" });
  },
  server(c, s, headers) {
    const socket = safeArg((c.o.str("socket", "") ?? "").trim(), "Socket");
    const cache = c.o.bool("cache", true);
    s.d("client_max_body_size", c.o.str("maxBody", "64m") ?? "64m");
    s.d("root", pathOpt(c, "root", "/var/www/wordpress"));
    s.d("index", "index.php", "index.html");
    if (cache) {
      s.d("set", "$skip_cache", 0);
      s.sub("if", ["($request_method", "=", "POST)"], "i", (i) => i.d("set", "$skip_cache", 1));
      s.sub("if", ["($query_string", "!=", '"")'], "i", (i) => i.d("set", "$skip_cache", 1));
      s.sub("if", ["($request_uri", "~*", '"/wp-admin/|/wp-json/|/wp-login.php|/cart|/checkout|/my-account")'], "i", (i) =>
        i.d("set", "$skip_cache", 1),
      );
    }
    denyHidden(s);
    if (c.o.bool("blockXmlrpc", true)) s.sub("location", ["=", "/xmlrpc.php"], "l", (l) => l.d("deny", "all"));
    s.sub("location", ["~*", "^/(?:wp-config\\.php|readme\\.html|license\\.txt)$"], "l", (l) => l.d("deny", "all"));
    if (c.o.bool("blockUploadsPhp", true)) s.sub("location", ["~*", "^/wp-content/uploads/.*\\.php$"], "l", (l) => l.d("deny", "all"));
    if (c.o.bool("limitLogin", true))
      s.sub("location", ["=", "/wp-login.php"], "l", (l) => {
        l.d("limit_req", "zone=wplogin", "burst=5", "nodelay");
        l.d("include", "fastcgi_params");
        l.d("fastcgi_param", "SCRIPT_FILENAME", "$document_root$fastcgi_script_name");
        l.d("fastcgi_pass", socket);
      });
    s.sub("location", ["~*", `\\.(?:${STATIC_EXT}|pdf|zip)$`], "l", (l) => {
      l.d("expires", "30d");
      l.d("add_header", "Cache-Control", '"public"');
      headers?.(l);
      l.d("access_log", "off");
      l.d("log_not_found", "off");
    });
    s.sub("location", ["/"], "l", (l) => l.d("try_files", "$uri", "$uri/", "/index.php?$args"));
    s.sub("location", ["~", "\\.php$"], "l", (l) => {
      l.d("try_files", "$uri", "=404");
      l.d("fastcgi_split_path_info", "^(.+\\.php)(/.+)$");
      l.d("include", "fastcgi_params");
      l.d("fastcgi_param", "SCRIPT_FILENAME", "$document_root$fastcgi_script_name");
      l.d("fastcgi_pass", socket);
      l.d("fastcgi_read_timeout", "120s");
      if (cache) {
        l.d("fastcgi_cache", "WORDPRESS");
        l.d("fastcgi_cache_valid", 200, "60m");
        l.d("fastcgi_cache_bypass", "$skip_cache");
        l.d("fastcgi_no_cache", "$skip_cache");
        l.d("add_header", "X-FastCGI-Cache", "$upstream_cache_status");
      }
    });
    if (c.o.bool("multisite"))
      c.g.note(
        "rewrite",
        "info",
        "Multisite (subdirectory): add rewrite ^/[_0-9a-zA-Z-]+(/wp-.*) $1 last; and the same for /.*\\.php before location /.",
      );
  },
});

// ================================================================================================ PostgreSQL TCP proxy
genTool({
  slug: "nginx-postgresql-tcp-proxy-generator",
  name: "PostgreSQL TCP Proxy Generator",
  group: G,
  basic: ["port", "servers", "allow"],
  options: [
    num("port", "Listen port", 5432, 1, 65535),
    area("servers", "PostgreSQL servers (one per line)", "10.0.0.31:5432\n10.0.0.32:5432 backup", { required: true, rows: 4 }),
    sel("method", "Balancing", "least_conn", [
      ["round_robin", "Round robin"],
      ["least_conn", "Least connections"],
      ["hash", "Hash by client IP (sticky)"],
    ]),
    area("allow", "Allowed client networks (required)", "10.0.0.0/8\n192.168.0.0/16", { required: true, rows: 3 }),
    txt("connectTimeout", "Connect timeout", "5s"),
    txt("proxyTimeout", "Idle timeout", "1h"),
    bool("tcpKeepalive", "TCP keep-alive on client and server side", true),
    num("maxConnections", "Maximum connections per client IP (0 = unlimited)", 50, 0, 100000),
    bool("terminateTls", "Terminate TLS at nginx (clients use sslmode=require)", false),
    txt("certPath", "Certificate path", "/etc/nginx/ssl/db.crt"),
    txt("keyPath", "Private key path", "/etc/nginx/ssl/db.key"),
    bool("log", "Connection log", true),
  ],
  examples: [{ label: "With client TLS", options: { terminateTls: true } }],
  run(c) {
    const servers = parseServers(c.o.str("servers", "") ?? "");
    if (!servers.length) fail("Add at least one PostgreSQL server.");
    const allow = lines(c.o.str("allow", ""));
    if (!allow.length) fail("List at least one allowed client network: an open database port is dangerous.");
    for (const a of allow) if (!/^[0-9a-fA-F:.]+(\/\d{1,3})?$/.test(a)) fail(`"${a}" is not an IP address or network.`);
    const max = intOpt(c, "maxConnections", 50, 0, 100000);
    const m = c.o.choice("method", ["round_robin", "least_conn", "hash"] as const, "least_conn");
    const full = c.o.str("output", "conf") === "full";
    const st = c.g.block("st");
    if (c.o.bool("log", true))
      st.d(
        "log_format",
        "pg",
        "'$remote_addr [$time_local] $protocol $status $bytes_sent $bytes_received $session_time \"$upstream_addr\"'",
      );
    if (max > 0) st.d("limit_conn_zone", "$binary_remote_addr", "zone=pg_conn:10m");
    upstreamBlock(st, {
      name: "postgres",
      method: m === "round_robin" ? undefined : m,
      hashKey: "$remote_addr",
      consistent: true,
      servers,
    });
    st.sub("server", [], "ss", (s) => {
      const tls = c.o.bool("terminateTls");
      s.d("listen", intOpt(c, "port", 5432, 1, 65535), tls ? "ssl" : false, c.o.bool("tcpKeepalive", true) ? "so_keepalive=on" : false);
      for (const a of allow) s.d("allow", a);
      s.d("deny", "all");
      if (max > 0) s.d("limit_conn", "pg_conn", max);
      if (tls) {
        s.d("ssl_certificate", pathOpt(c, "certPath", "/etc/nginx/ssl/db.crt"));
        s.d("ssl_certificate_key", pathOpt(c, "keyPath", "/etc/nginx/ssl/db.key"));
        s.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
      }
      if (c.o.bool("log", true)) s.d("access_log", "/var/log/nginx/postgres-access.log", "pg");
      s.d("proxy_pass", "postgres");
      s.d("proxy_connect_timeout", c.o.str("connectTimeout", "5s") ?? "5s");
      s.d("proxy_timeout", c.o.str("proxyTimeout", "1h") ?? "1h");
      if (c.o.bool("tcpKeepalive", true)) s.d("proxy_socket_keepalive", "on");
    });
    const root = full ? mainSection(c.g) : c.g.root();
    root.sub("stream", [], "st", (x) => x.push(st.nodes));
    c.g.note(
      "proxy_pass",
      "info",
      "PostgreSQL negotiates TLS inside the protocol (SSLRequest), so nginx cannot terminate it with ssl on the stream. If you enable TLS here, clients must connect with sslmode=disable to nginx and the TLS is nginx-to-client only for non-Postgres-aware drivers. Prefer plain TCP passthrough and let PostgreSQL handle TLS.",
    );
    return emitConfig(c, root.nodes, "postgresql-proxy.conf", [
      khActive()
        ? "# ដាក់ប្លុក stream នៅកម្រិតកំពូលនៃ nginx.conf ក្រៅប្លុក http។"
        : "# The stream block goes at the top level of nginx.conf (not inside http).",
    ]);
  },
});

// ================================================================================================ multi-application
genTool({
  slug: "nginx-multi-application-config-generator",
  name: "Multi-Application Config Generator",
  group: G,
  basic: ["apps", "mode"],
  options: [
    sel("mode", "Route applications by", "host", [
      ["host", "Host name (app1.example.com, app2.example.com)"],
      ["path", "Path on one domain (example.com/app1/)"],
    ]),
    txt("domain", "Main domain", "example.com"),
    area(
      "apps",
      "Applications (name backend [static-root])",
      "app1 http://127.0.0.1:3001\napp2 http://127.0.0.1:3002\nadmin http://127.0.0.1:3003",
      {
        required: true,
        rows: 6,
        help: "name: sub-domain or path prefix. backend: URL. Optional third word: static folder served directly.",
      },
    ),
    ...TLS_OPTIONS,
    bool("websocket", "WebSocket on every application", false),
    bool("rateLimit", "Rate limit each application (50 requests/second)", false),
    bool("healthChecks", "Add /healthz on every host", true),
  ],
  examples: [{ label: "Path based", options: { mode: "path" } }],
  run(c) {
    const apps = lines(c.o.str("apps", "") ?? "").map((l) => {
      const [name, backend, staticRoot] = l.split(/\s+/);
      if (!/^[a-z0-9-]+$/.test(name ?? "")) fail(`Application name "${name}" may contain lowercase letters, digits and - only.`);
      if (!/^https?:\/\/[^\s;{}]+$/.test(backend ?? "")) fail(`Application ${name} needs a backend URL.`);
      return { name, backend, staticRoot: staticRoot ? safeArg(staticRoot, "Static folder") : undefined };
    });
    if (!apps.length) fail("Add at least one application.");
    const domain = domainOpt(c).split(/\s+/)[0];
    const tls = tlsFromOptions(c);
    const mode = c.o.str("mode", "host");
    const nodes = scaffold(c, {
      noServer: true,
      http(h) {
        if (c.o.bool("websocket")) websocketMap(h);
        if (c.o.bool("rateLimit")) limitReqZone(h, { name: "apps", rate: "50r/s" });
        for (const a of apps)
          upstreamBlock(h, {
            name: `app_${a.name.replace(/-/g, "_")}`,
            servers: [{ address: a.backend.replace(/^https?:\/\//, "").replace(/\/.*$/, "") }],
            keepalive: 16,
          });
        const server = (names: string[], body: (s: Block) => void) => {
          if (tls?.redirectHttp)
            h.sub("server", [], "s", (s) => {
              listenBlock(s, { port: 80, ipv6: true });
              s.d("server_name", ...names);
              s.sub("location", ["/.well-known/acme-challenge/"], "l", (l) => l.d("root", "/var/www/certbot"));
              s.sub("location", ["/"], "l", (l) => l.d("return", 301, "https://$host$request_uri"));
            });
          h.sub("server", [], "s", (s) => {
            listenBlock(s, { port: tls ? 443 : 80, ssl: Boolean(tls), http2: tls?.http2, ipv6: true });
            s.d("server_name", ...names);
            if (tls) {
              s.d("ssl_certificate", tls.cert);
              s.d("ssl_certificate_key", tls.key);
              s.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
              s.d("ssl_session_cache", "shared:SSL:10m");
              if (tls.hsts) s.d("add_header", "Strict-Transport-Security", '"max-age=63072000; includeSubDomains"', "always");
            }
            body(s);
          });
        };
        const loc = (s: Block, path: string, a: (typeof apps)[number], strip: boolean) => {
          if (a.staticRoot)
            s.sub("location", [`${path === "/" ? "" : path}/static/`.replace("//", "/")], "l", (l) => {
              l.d("alias", a.staticRoot!.replace(/\/?$/, "/"));
              l.d("expires", "30d");
            });
          s.sub("location", [path], "l", (l) => {
            if (c.o.bool("rateLimit")) l.d("limit_req", "zone=apps", "burst=100", "nodelay");
            proxyBody(l, {
              pass: `http://app_${a.name.replace(/-/g, "_")}${strip ? "/" : ""}`,
              keepalive: true,
              websocket: c.o.bool("websocket"),
            });
          });
        };
        if (mode === "host") {
          for (const a of apps)
            server([`${a.name}.${domain}`], (s) => {
              if (c.o.bool("healthChecks", true)) s.sub("location", ["=", "/healthz"], "l", (l) => l.d("return", 200, '"ok\\n"'));
              loc(s, "/", a, false);
            });
        } else {
          server([domain], (s) => {
            if (c.o.bool("healthChecks", true)) s.sub("location", ["=", "/healthz"], "l", (l) => l.d("return", 200, '"ok\\n"'));
            for (const a of apps) {
              s.sub("location", ["=", `/${a.name}`], "l", (l) => l.d("return", 301, `/${a.name}/`));
              loc(s, `/${a.name}/`, a, true);
            }
            s.sub("location", ["/"], "l", (l) => l.d("return", 404));
          });
        }
      },
    });
    return emitConfig(c, nodes, "multi-app.conf");
  },
});

// ================================================================================================ Docker
const PKG_MANAGERS: Record<string, string> = {
  none: "",
  npm: "npm ci && npm run build",
  pnpm: "corepack enable && pnpm install --frozen-lockfile && pnpm build",
  yarn: "corepack enable && yarn install --frozen-lockfile && yarn build",
  bun: "bun install --frozen-lockfile && bun run build",
};

genTool({
  slug: "nginx-docker-nginx-generator",
  name: "Docker Nginx Generator",
  group: G,
  basic: ["image", "appType", "build"],
  noOutput: true,
  options: [
    sel("image", "Base image", "nginx-alpine", [
      ["nginx", "nginx (Debian)"],
      ["nginx-alpine", "nginx:alpine (small)"],
      ["unprivileged", "nginxinc/nginx-unprivileged (runs as non-root, port 8080)"],
    ]),
    txt("tag", "Image tag", "1.28"),
    sel("appType", "What nginx serves", "spa", [
      ["static", "Static files"],
      ["spa", "Single page app"],
      ["proxy", "Reverse proxy to an app container"],
    ]),
    sel("build", "Build the site in the image", "npm", [
      ["none", "No (copy a ready dist folder)"],
      ["npm", "npm (multi-stage build)"],
      ["pnpm", "pnpm"],
      ["yarn", "yarn"],
      ["bun", "bun"],
    ]),
    txt("nodeTag", "Node image tag for the build stage", "22-alpine"),
    txt("distDir", "Build output folder", "dist"),
    txt("backend", "App container URL (proxy mode)", "http://app:3000"),
    num("port", "Port inside the container", 80, 1, 65535),
    bool("healthcheck", "HEALTHCHECK", true),
    bool("gzip", "Gzip", true),
    bool("dockerignore", "Include .dockerignore", true),
  ],
  run(c) {
    const image = c.o.str("image", "nginx-alpine") ?? "nginx-alpine";
    const tag = (c.o.str("tag", "1.28") ?? "1.28").trim();
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(tag)) fail("The image tag may contain letters, digits, _ . - only.");
    const unpriv = image === "unprivileged";
    const alpineTag = /(?:^|-)alpine(?:\d[\d.]*)?$/.test(tag) ? tag : `${tag}-alpine`;
    const base = unpriv ? `nginxinc/nginx-unprivileged:${tag}` : `nginx:${image === "nginx-alpine" ? alpineTag : tag}`;
    const port = unpriv ? 8080 : intOpt(c, "port", 80, 1, 65535);
    const kind = c.o.str("appType", "spa") ?? "spa";
    const build = c.o.str("build", "npm") ?? "npm";
    const dist = pathOpt(c, "distDir", "dist");
    const nodeTag = (c.o.str("nodeTag", "22-alpine") ?? "22-alpine").trim();
    if (!/^[A-Za-z0-9_.-]+$/.test(nodeTag)) fail("The Node tag may contain letters, digits, _ . - only.");
    const h = c.g.block("h");
    if (c.o.bool("gzip", true)) gzipBlock(h);
    h.sub("server", [], "s", (s) => {
      s.d("listen", port);
      s.d("listen", `[::]:${port}`);
      s.d("server_name", "_");
      s.d("server_tokens", "off");
      if (kind === "proxy") {
        s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: url(c, "backend", "http://app:3000") }));
      } else staticSite(s, { root: "/usr/share/nginx/html", spa: kind === "spa", cache: true, cacheDays: 30 });
      s.sub("location", ["=", "/healthz"], "l", (l) => {
        l.d("access_log", "off");
        l.d("return", 200, '"ok\\n"');
      });
    });
    const confFile: BundleFile = { path: "nginx/default.conf", content: c.g.render(h.nodes), lang: "nginx" };
    const D: string[] = [];
    if (kind !== "proxy" && build !== "none") {
      D.push(
        `FROM node:${nodeTag} AS build`,
        "WORKDIR /app",
        "COPY package*.json pnpm-lock.yaml* yarn.lock* bun.lock* ./",
        "COPY . .",
        `RUN ${PKG_MANAGERS[build]}`,
        "",
      );
    }
    D.push(`FROM ${base}`);
    D.push("RUN rm /etc/nginx/conf.d/default.conf");
    D.push("COPY nginx/default.conf /etc/nginx/conf.d/default.conf");
    if (kind !== "proxy")
      D.push(build !== "none" ? `COPY --from=build /app/${dist} /usr/share/nginx/html` : `COPY ${dist} /usr/share/nginx/html`);
    D.push(`EXPOSE ${port}`);
    if (c.o.bool("healthcheck", true))
      D.push(`HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:${port}/healthz || exit 1`);
    const files: BundleFile[] = [
      { path: "Dockerfile", content: D.join("\n") + "\n", lang: "dockerfile" },
      confFile,
      {
        path: "build and run",
        content: `docker build -t my-site .\ndocker run -d --name my-site -p 8080:${port} --restart unless-stopped my-site\ncurl -I http://localhost:8080/\n`,
        lang: "shell",
      },
    ];
    if (c.o.bool("dockerignore", true))
      files.splice(2, 0, {
        path: ".dockerignore",
        content: "node_modules\n.git\n.env*\nDockerfile\nnpm-debug.log\ncoverage\n",
        lang: "text",
      });
    if (image === "nginx-alpine" || image === "nginx")
      c.g.note(
        "HEALTHCHECK",
        "info",
        "wget exists in the alpine image; for the Debian image use curl (add it with apt) or a CMD-SHELL with bash /dev/tcp.",
      );
    return emitBundle(c, files, "docker-nginx.txt");
  },
});

genTool({
  slug: "nginx-docker-compose-nginx-generator",
  name: "Docker Compose Nginx Generator",
  group: G,
  basic: ["domain", "appName", "appImage", "appPort"],
  noOutput: true,
  options: [
    txt("domain", "Domain", "example.com"),
    txt("appName", "Application service name", "app"),
    txt("appImage", "Application image", "ghcr.io/example/app:latest"),
    num("appPort", "Application port", 3000, 1, 65535),
    txt("nginxTag", "nginx tag", "1.28-alpine"),
    bool("tls", "HTTPS with certificates mounted from ./certs", true),
    bool("certbot", "Add a certbot service (Let's Encrypt, HTTP-01)", false),
    bool("websocket", "WebSocket", false),
    bool("healthchecks", "Healthchecks and depends_on conditions", true),
    bool("logsVolume", "Mount ./logs for nginx logs", true),
    bool("resourceLimits", "Memory limit for nginx (256m)", false),
    txt("network", "Network name", "web"),
  ],
  run(c) {
    const ident = (name: string, label: string) => {
      const v = (c.o.str(name, "") ?? "").trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(v)) fail(`${label} may contain letters, digits, _ . - only.`);
      return v;
    };
    const app = ident("appName", "The service name");
    const net = ident("network", "The network name");
    const image = safeArg((c.o.str("appImage", "") ?? "").trim(), "Image");
    if (!/^[A-Za-z0-9_./:@-]+$/.test(image)) fail("The image name contains characters Docker does not allow.");
    const tag = (c.o.str("nginxTag", "1.28-alpine") ?? "").trim();
    if (!/^[A-Za-z0-9_.-]+$/.test(tag)) fail("The nginx tag may contain letters, digits, _ . - only.");
    const port = intOpt(c, "appPort", 3000, 1, 65535);
    const tls = c.o.bool("tls", true);
    const domain = domainOpt(c).split(/\s+/)[0];
    const h = c.g.block("h");
    if (c.o.bool("websocket")) websocketMap(h);
    upstreamBlock(h, { name: "app", servers: [{ address: `${app}:${port}` }], keepalive: 16 });
    if (tls)
      h.sub("server", [], "s", (s) => {
        listenBlock(s, { port: 80 });
        s.d("server_name", domain);
        s.sub("location", ["/.well-known/acme-challenge/"], "l", (l) => l.d("root", "/var/www/certbot"));
        s.sub("location", ["/"], "l", (l) => l.d("return", 301, "https://$host$request_uri"));
      });
    h.sub("server", [], "s", (s) => {
      listenBlock(s, { port: tls ? 443 : 80, ssl: tls, http2: tls });
      s.d("server_name", domain);
      if (tls) {
        s.d("ssl_certificate", `/etc/nginx/certs/${domain}/fullchain.pem`);
        s.d("ssl_certificate_key", `/etc/nginx/certs/${domain}/privkey.pem`);
        s.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
      }
      s.d("resolver", "127.0.0.11", "valid=10s");
      s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: "http://app", keepalive: true, websocket: c.o.bool("websocket") }));
    });
    const y: string[] = [
      "services:",
      "  nginx:",
      `    image: nginx:${tag}`,
      "    restart: unless-stopped",
      "    ports:",
      '      - "80:80"',
    ];
    if (tls) y.push('      - "443:443"');
    y.push("    volumes:", "      - ./nginx/conf.d:/etc/nginx/conf.d:ro");
    if (tls) y.push("      - ./certs:/etc/nginx/certs:ro");
    if (c.o.bool("certbot")) y.push("      - ./certbot/www:/var/www/certbot:ro");
    if (c.o.bool("logsVolume", true)) y.push("      - ./logs:/var/log/nginx");
    y.push("    depends_on:", c.o.bool("healthchecks", true) ? `      ${app}:\n        condition: service_healthy` : `      - ${app}`);
    if (c.o.bool("healthchecks", true))
      y.push("    healthcheck:", '      test: ["CMD", "nginx", "-t"]', "      interval: 30s", "      timeout: 5s", "      retries: 3");
    if (c.o.bool("resourceLimits")) y.push("    mem_limit: 256m");
    y.push(
      "    networks:",
      `      - ${net}`,
      "",
      `  ${app}:`,
      `    image: ${image}`,
      "    restart: unless-stopped",
      "    expose:",
      `      - "${port}"`,
    );
    if (c.o.bool("healthchecks", true))
      y.push(
        "    healthcheck:",
        `      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:${port}/ >/dev/null || exit 1"]`,
        "      interval: 30s",
        "      timeout: 5s",
        "      retries: 3",
        "      start_period: 20s",
      );
    y.push("    networks:", `      - ${net}`);
    if (c.o.bool("certbot")) {
      y.push(
        "",
        "  certbot:",
        "    image: certbot/certbot",
        "    volumes:",
        "      - ./certbot/www:/var/www/certbot",
        "      - ./certs:/etc/letsencrypt",
        `    entrypoint: /bin/sh -c "trap exit TERM; while :; do certbot renew --webroot -w /var/www/certbot --quiet; sleep 12h & wait $\${!}; done"`,
        "    networks:",
        `      - ${net}`,
      );
    }
    y.push("", "networks:", `  ${net}:`, "    driver: bridge");
    const files: BundleFile[] = [
      { path: "docker-compose.yml", content: y.join("\n") + "\n", lang: "yaml" },
      { path: "nginx/conf.d/default.conf", content: c.g.render(h.nodes), lang: "nginx" },
    ];
    const cmd = ["docker compose up -d", "docker compose exec nginx nginx -t", "docker compose exec nginx nginx -s reload"];
    if (c.o.bool("certbot"))
      cmd.push(
        `# first certificate (start nginx on port 80 first):`,
        `docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d ${domain} --email you@example.com --agree-tos`,
        `# certbot stores files in ./certs/live/${domain}/ - copy or link them to ./certs/${domain}/`,
      );
    files.push({ path: "commands", content: cmd.join("\n") + "\n", lang: "shell" });
    return emitBundle(c, files, "docker-compose.txt");
  },
});

// ================================================================================================ Kubernetes
genTool({
  slug: "nginx-kubernetes-nginx-ingress-generator",
  name: "Kubernetes Nginx Ingress Generator",
  group: G,
  basic: ["host", "service", "port", "tls"],
  noOutput: true,
  options: [
    txt("name", "Ingress name", "my-app"),
    txt("namespace", "Namespace", "default"),
    txt("host", "Host", "app.example.com"),
    txt("path", "Path", "/"),
    sel("pathType", "Path type", "Prefix", [
      ["Prefix", "Prefix"],
      ["Exact", "Exact"],
      ["ImplementationSpecific", "ImplementationSpecific (regex)"],
    ]),
    txt("service", "Service name", "my-app"),
    num("port", "Service port", 80, 1, 65535),
    txt("ingressClass", "Ingress class", "nginx"),
    bool("tls", "TLS", true),
    txt("tlsSecret", "TLS secret name", "my-app-tls"),
    txt("clusterIssuer", "cert-manager ClusterIssuer (empty = none)", "letsencrypt-prod"),
    bool("sslRedirect", "Force HTTPS redirect", true),
    txt("bodySize", "Max body size", "10m"),
    num("readTimeout", "Proxy read timeout (seconds)", 60, 1, 86400),
    num("sendTimeout", "Proxy send timeout (seconds)", 60, 1, 86400),
    num("connectTimeout", "Proxy connect timeout (seconds)", 5, 1, 600),
    bool("websocket", "WebSocket (long timeouts)", false),
    bool("rewrite", "Rewrite target (strip the path prefix, regex capture)", false),
    num("rps", "Rate limit: requests per second per IP (0 = off)", 0, 0, 100000),
    num("connections", "Limit connections per IP (0 = off)", 0, 0, 100000),
    txt("allowList", "Allowed source ranges (comma separated, empty = all)", ""),
    bool("cors", "Enable CORS", false),
    txt("corsOrigin", "CORS allow origin", "https://app.example.com"),
    bool("basicAuth", "Basic auth (secret must exist)", false),
    txt("authSecret", "Auth secret name", "basic-auth"),
    bool("stickySession", "Cookie session affinity", false),
    bool("backendHttps", "Backend speaks HTTPS", false),
    bool("configMap", "Also output the controller ConfigMap", true),
  ],
  examples: [{ label: "API with rate limit and CORS", options: { rps: 20, cors: true, bodySize: "2m" } }],
  run(c) {
    const dns = (name: string, label: string, def: string) => {
      const v = (c.o.str(name, def) ?? def).trim();
      if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(v)) fail(`${label} must be a lowercase DNS name (a-z, 0-9, - and .).`);
      return v;
    };
    const name = dns("name", "The Ingress name", "my-app");
    const ns = dns("namespace", "The namespace", "default");
    const host = dns("host", "The host", "app.example.com");
    const service = dns("service", "The service name", "my-app");
    const path = pathOpt(c, "path", "/");
    const q = (v: string) => `"${v.replace(/"/g, '\\"')}"`;
    const A: string[] = [];
    const ann = (k: string, v: string | number | boolean) => A.push(`    ${k}: ${q(String(v))}`);
    const allow = (c.o.str("allowList", "") ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    for (const a of allow) if (!/^[0-9a-fA-F:.]+(\/\d{1,3})?$/.test(a)) fail(`"${a}" is not an IP range.`);
    const ws = c.o.bool("websocket");
    const body = (c.o.str("bodySize", "10m") ?? "10m").trim();
    if (!/^\d+[kKmMgG]?$/.test(body)) fail("The body size must look like 10m.");
    ann("nginx.ingress.kubernetes.io/proxy-body-size", body);
    ann("nginx.ingress.kubernetes.io/proxy-connect-timeout", intOpt(c, "connectTimeout", 5, 1, 600));
    ann("nginx.ingress.kubernetes.io/proxy-read-timeout", ws ? 3600 : intOpt(c, "readTimeout", 60, 1, 86400));
    ann("nginx.ingress.kubernetes.io/proxy-send-timeout", ws ? 3600 : intOpt(c, "sendTimeout", 60, 1, 86400));
    ann("nginx.ingress.kubernetes.io/ssl-redirect", c.o.bool("sslRedirect", true) && c.o.bool("tls", true));
    if (c.o.bool("backendHttps")) ann("nginx.ingress.kubernetes.io/backend-protocol", "HTTPS");
    if (c.o.bool("rewrite")) {
      ann("nginx.ingress.kubernetes.io/rewrite-target", "/$2");
      ann("nginx.ingress.kubernetes.io/use-regex", "true");
    }
    if (intOpt(c, "rps", 0, 0, 100000)) ann("nginx.ingress.kubernetes.io/limit-rps", intOpt(c, "rps", 0, 0, 100000));
    if (intOpt(c, "connections", 0, 0, 100000))
      ann("nginx.ingress.kubernetes.io/limit-connections", intOpt(c, "connections", 0, 0, 100000));
    if (allow.length) ann("nginx.ingress.kubernetes.io/whitelist-source-range", allow.join(","));
    if (c.o.bool("cors")) {
      ann("nginx.ingress.kubernetes.io/enable-cors", true);
      ann("nginx.ingress.kubernetes.io/cors-allow-origin", safeArg(c.o.str("corsOrigin", "") ?? "", "CORS origin"));
      ann("nginx.ingress.kubernetes.io/cors-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
    }
    if (c.o.bool("basicAuth")) {
      ann("nginx.ingress.kubernetes.io/auth-type", "basic");
      ann("nginx.ingress.kubernetes.io/auth-secret", dns("authSecret", "The secret name", "basic-auth"));
      ann("nginx.ingress.kubernetes.io/auth-realm", "Authentication Required");
    }
    if (c.o.bool("stickySession")) {
      ann("nginx.ingress.kubernetes.io/affinity", "cookie");
      ann("nginx.ingress.kubernetes.io/session-cookie-name", "route");
      ann("nginx.ingress.kubernetes.io/session-cookie-max-age", 172800);
    }
    const issuer = (c.o.str("clusterIssuer", "") ?? "").trim();
    if (c.o.bool("tls", true) && issuer)
      A.push(`    cert-manager.io/cluster-issuer: ${q(dns("clusterIssuer", "The issuer", "letsencrypt-prod"))}`);
    const rulePath = c.o.bool("rewrite") ? `${path.replace(/\/$/, "")}(/|$)(.*)` : path;
    const y: string[] = [
      "apiVersion: networking.k8s.io/v1",
      "kind: Ingress",
      "metadata:",
      `  name: ${name}`,
      `  namespace: ${ns}`,
      "  annotations:",
      ...A,
      "spec:",
      `  ingressClassName: ${dns("ingressClass", "The class", "nginx")}`,
    ];
    if (c.o.bool("tls", true))
      y.push("  tls:", `    - hosts:`, `        - ${host}`, `      secretName: ${dns("tlsSecret", "The TLS secret", "my-app-tls")}`);
    y.push(
      "  rules:",
      `    - host: ${host}`,
      "      http:",
      "        paths:",
      `          - path: ${q(rulePath)}`,
      `            pathType: ${c.o.bool("rewrite") ? "ImplementationSpecific" : (c.o.str("pathType", "Prefix") ?? "Prefix")}`,
      "            backend:",
      "              service:",
      `                name: ${service}`,
      "                port:",
      `                  number: ${intOpt(c, "port", 80, 1, 65535)}`,
    );
    const files: BundleFile[] = [{ path: `${name}-ingress.yaml`, content: y.join("\n") + "\n", lang: "yaml" }];
    if (c.o.bool("configMap", true)) {
      const cm = [
        "apiVersion: v1",
        "kind: ConfigMap",
        "metadata:",
        "  name: ingress-nginx-controller",
        "  namespace: ingress-nginx",
        "data:",
        '  use-forwarded-headers: "true"',
        '  compute-full-forwarded-for: "true"',
        '  proxy-body-size: "10m"',
        '  ssl-protocols: "TLSv1.2 TLSv1.3"',
        '  hsts: "true"',
        '  hsts-max-age: "63072000"',
        '  hsts-include-subdomains: "true"',
        '  server-tokens: "false"',
        '  keep-alive: "75"',
        '  keep-alive-requests: "1000"',
        '  upstream-keepalive-connections: "320"',
        '  worker-processes: "auto"',
        '  max-worker-connections: "16384"',
        '  enable-brotli: "true"',
        '  use-gzip: "true"',
        '  log-format-escape-json: "true"',
      ];
      files.push({ path: "ingress-nginx-controller-configmap.yaml", content: cm.join("\n") + "\n", lang: "yaml" });
    }
    files.push({
      path: "commands",
      content: `kubectl apply -f ${name}-ingress.yaml\nkubectl -n ${ns} describe ingress ${name}\nkubectl -n ingress-nginx logs deploy/ingress-nginx-controller --tail=50\nkubectl -n ingress-nginx exec deploy/ingress-nginx-controller -- nginx -T | grep -A5 ${host}\n`,
      lang: "shell",
    });
    return emitBundle(c, files, "k8s-ingress.txt");
  },
});

// ================================================================================================ commands and schedules
const OS_LIST: [string, string][] = [
  ["ubuntu", "Ubuntu"],
  ["debian", "Debian"],
  ["rhel", "RHEL / Rocky / AlmaLinux / CentOS Stream"],
  ["fedora", "Fedora"],
  ["amazon", "Amazon Linux 2023"],
  ["alpine", "Alpine Linux"],
  ["arch", "Arch Linux"],
  ["opensuse", "openSUSE"],
  ["macos", "macOS (Homebrew)"],
  ["freebsd", "FreeBSD"],
  ["windows", "Windows (PowerShell)"],
  ["docker", "Docker"],
];

defineTool({
  slug: "nginx-installation-command-generator",
  name: "Installation Command Generator",
  group: G,
  outputLanguage: "text",
  basic: ["os", "method", "channel"],
  options: [
    sel("os", "Operating system", "ubuntu", OS_LIST),
    sel("method", "Source", "official", [
      ["official", "Official nginx.org packages (newest)"],
      ["distro", "Distribution package (simplest)"],
    ]),
    sel("channel", "Release line", "stable", [
      ["stable", "Stable (1.28.x)"],
      ["mainline", "Mainline (1.29.x)"],
    ]),
    bool("start", "Enable and start the service", true),
    bool("firewall", "Open ports 80 and 443 in the firewall", true),
    bool("verify", "Add verification commands", true),
    bool("certbot", "Install certbot (Let's Encrypt) as well", false),
    bool("modules", "Install extra modules (njs, GeoIP, image filter) when available", false),
  ],
  examples: [
    { label: "Rocky Linux", options: { os: "rhel" } },
    { label: "Docker", options: { os: "docker" } },
  ],
  run(c) {
    const os = c.o.str("os", "ubuntu") ?? "ubuntu";
    const official = c.o.str("method", "official") === "official";
    const ch = c.o.str("channel", "stable") === "mainline" ? "mainline/" : "";
    const L: string[] = [];
    const add = (...x: string[]) => L.push(...x);
    const deb = os === "ubuntu" || os === "debian";
    if (deb) {
      add("sudo apt update");
      if (official) {
        add(
          `sudo apt install -y curl gnupg2 ca-certificates lsb-release ${os === "ubuntu" ? "ubuntu-keyring" : "debian-archive-keyring"}`,
          "curl -fsSL https://nginx.org/keys/nginx_signing.key | gpg --dearmor | sudo tee /usr/share/keyrings/nginx-archive-keyring.gpg >/dev/null",
          `echo "deb [signed-by=/usr/share/keyrings/nginx-archive-keyring.gpg] http://nginx.org/packages/${ch}${os} $(lsb_release -cs) nginx" | sudo tee /etc/apt/sources.list.d/nginx.list`,
          'printf "Package: *\\nPin: origin nginx.org\\nPin: release o=nginx\\nPin-Priority: 900\\n" | sudo tee /etc/apt/preferences.d/99nginx',
          "sudo apt update",
        );
      }
      add("sudo apt install -y nginx");
      if (c.o.bool("modules") && official) add("sudo apt install -y nginx-module-njs nginx-module-geoip nginx-module-image-filter");
      else if (c.o.bool("modules")) add("sudo apt install -y libnginx-mod-http-geoip libnginx-mod-http-image-filter");
      if (c.o.bool("certbot")) add("sudo apt install -y certbot python3-certbot-nginx");
      if (c.o.bool("firewall")) add("sudo ufw allow 'Nginx Full'   # or: sudo ufw allow 80,443/tcp");
    } else if (os === "rhel" || os === "fedora" || os === "amazon") {
      if (official && os !== "amazon") {
        const dist = os === "fedora" ? "centos" : "centos";
        add(
          `sudo tee /etc/yum.repos.d/nginx.repo <<'EOF'`,
          "[nginx]",
          "name=nginx repo",
          `baseurl=http://nginx.org/packages/${ch}${dist}/$releasever/$basearch/`,
          "gpgcheck=1",
          "enabled=1",
          "gpgkey=https://nginx.org/keys/nginx_signing.key",
          "module_hotfixes=true",
          "EOF",
        );
      }
      add("sudo dnf install -y nginx");
      if (c.o.bool("modules"))
        add(
          official
            ? "sudo dnf install -y nginx-module-njs nginx-module-geoip nginx-module-image-filter"
            : "sudo dnf install -y nginx-mod-http-image-filter nginx-mod-http-xslt-filter",
        );
      if (c.o.bool("certbot")) add("sudo dnf install -y certbot python3-certbot-nginx");
      if (c.o.bool("firewall")) add("sudo firewall-cmd --permanent --add-service=http --add-service=https", "sudo firewall-cmd --reload");
    } else if (os === "alpine") {
      add("sudo apk add --no-cache nginx");
      if (c.o.bool("certbot")) add("sudo apk add --no-cache certbot certbot-nginx");
      if (c.o.bool("firewall"))
        add(
          khActive()
            ? "# តាមលំនាំដើម Alpine គ្មានជញ្ជាំងភ្លើងទេ។ បើកច្រក 80/443 ក្នុងជញ្ជាំងភ្លើងពពក ឬ iptables/nftables។"
            : "# Alpine has no firewall by default; open 80/443 in your cloud firewall or iptables/nftables.",
        );
    } else if (os === "arch") {
      add(c.o.str("channel") === "mainline" ? "sudo pacman -S --needed nginx-mainline" : "sudo pacman -S --needed nginx");
      if (c.o.bool("certbot")) add("sudo pacman -S --needed certbot certbot-nginx");
      if (c.o.bool("firewall")) add("sudo ufw allow 80,443/tcp   # if you use ufw");
    } else if (os === "opensuse") {
      add("sudo zypper refresh", "sudo zypper install -y nginx");
      if (c.o.bool("certbot")) add("sudo zypper install -y certbot python3-certbot-nginx");
      if (c.o.bool("firewall")) add("sudo firewall-cmd --permanent --add-service=http --add-service=https", "sudo firewall-cmd --reload");
    } else if (os === "macos") {
      add("brew update", "brew install nginx");
      if (c.o.bool("certbot")) add("brew install certbot");
    } else if (os === "freebsd") {
      add("sudo pkg install -y nginx");
      if (c.o.bool("certbot")) add("sudo pkg install -y py311-certbot py311-certbot-nginx");
    } else if (os === "windows") {
      add(
        "# nginx for Windows is a zip archive (there is no installer). Run in PowerShell:",
        "Invoke-WebRequest https://nginx.org/download/nginx-1.28.0.zip -OutFile nginx.zip",
        "Expand-Archive nginx.zip -DestinationPath C:\\",
        "Rename-Item C:\\nginx-1.28.0 C:\\nginx",
        "Set-Location C:\\nginx",
        "Start-Process .\\nginx.exe",
        khActive()
          ? "# កំណែ Windows សម្រាប់ការអភិវឌ្ឍ។ ប្រើ Linux សម្រាប់ផលិតកម្ម។"
          : "# Windows builds are meant for development; use Linux for production.",
      );
    } else {
      add(
        "docker pull nginx:1.28-alpine",
        "docker run -d --name nginx --restart unless-stopped -p 80:80 -p 443:443 \\",
        "  -v $(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro \\",
        "  -v $(pwd)/html:/usr/share/nginx/html:ro \\",
        "  nginx:1.28-alpine",
      );
    }
    if (c.o.bool("start", true)) {
      if (os === "alpine") add("sudo rc-update add nginx default", "sudo rc-service nginx start");
      else if (os === "macos") add("brew services start nginx");
      else if (os === "freebsd") add("sudo sysrc nginx_enable=YES", "sudo service nginx start");
      else if (os !== "windows" && os !== "docker") add("sudo systemctl enable --now nginx");
    }
    if (c.o.bool("verify", true)) {
      if (os === "windows") add('tasklist /fi "imagename eq nginx.exe"', ".\\nginx.exe -t", "curl.exe -I http://localhost");
      else if (os === "docker") add("docker exec nginx nginx -t", "curl -I http://localhost");
      else add("nginx -v", "sudo nginx -t", "curl -I http://localhost");
    }
    const paths: Record<string, string> = {
      macos: "/opt/homebrew/etc/nginx/nginx.conf (Apple silicon) or /usr/local/etc/nginx/nginx.conf (Intel)",
      freebsd: "/usr/local/etc/nginx/nginx.conf",
      windows: "C:\\nginx\\conf\\nginx.conf",
      docker: "/etc/nginx/nginx.conf inside the container",
    };
    const text = [
      `# nginx ${official ? "from nginx.org" : "from the distribution"} (${c.o.str("channel", "stable")}) on ${OS_LIST.find(([k]) => k === os)?.[1]}`,
      khActive()
        ? `# ការកំណត់មេ: ${paths[os] ?? "/etc/nginx/nginx.conf (ឯកសារគេហទំព័រនៅ /etc/nginx/conf.d/)"}`
        : `# Main configuration: ${paths[os] ?? "/etc/nginx/nginx.conf (site files in /etc/nginx/conf.d/)"}`,
      "",
      ...L,
      "",
    ].join("\n");
    return new TextOut(text, "install-nginx.sh", "text/plain", { os, source: official ? "nginx.org" : "distribution", commands: L.length });
  },
});

defineTool({
  slug: "nginx-management-command-generator",
  name: "Management Command Generator",
  group: G,
  outputLanguage: "text",
  basic: ["manager", "name", "service", "reload"],
  options: [
    sel("manager", "Run nginx with", "systemd", [
      ["systemd", "systemd (most Linux)"],
      ["openrc", "OpenRC (Alpine, Gentoo)"],
      ["sysv", "SysV init (service)"],
      ["brew", "Homebrew services (macOS)"],
      ["windows", "Windows"],
      ["docker", "Docker container"],
      ["compose", "Docker Compose"],
      ["k8s", "Kubernetes (ingress-nginx)"],
    ]),
    txt("name", "Service / container / deployment name", "nginx"),
    bool("service", "Start, stop, restart, status, enable", true),
    bool("reload", "Test and reload configuration (zero downtime)", true),
    bool("config", "Show the effective configuration and build options", true),
    bool("logs", "Logs (follow, errors, top IPs and status codes)", true),
    bool("signals", "Signals and graceful shutdown", true),
    bool("network", "Ports, connections and connectivity checks", true),
    bool("debug", "Troubleshooting (permissions, SELinux, port in use)", true),
  ],
  run(c) {
    const m = c.o.str("manager", "systemd") ?? "systemd";
    const n = (c.o.str("name", "nginx") ?? "nginx").trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(n)) fail("The name may contain letters, digits, _ . - only.");
    const t = (k: string) => c.o.bool(k, true);
    const sec = (title: string, ...cmds: string[]) => [`# ${title}`, ...cmds, ""];
    const X =
      m === "docker"
        ? `docker exec ${n} `
        : m === "compose"
          ? `docker compose exec ${n} `
          : m === "k8s"
            ? "kubectl -n ingress-nginx exec deploy/ingress-nginx-controller -- "
            : m === "windows"
              ? ""
              : "sudo ";
    const nginx = m === "windows" ? ".\\nginx.exe" : "nginx";
    const out: string[] = [];
    if (t("service")) {
      if (m === "systemd")
        out.push(
          ...sec(
            "Service",
            `sudo systemctl start ${n}`,
            `sudo systemctl stop ${n}`,
            `sudo systemctl restart ${n}   # drops connections, use reload when possible`,
            `sudo systemctl status ${n}`,
            `sudo systemctl enable ${n}    # start at boot`,
            `sudo systemctl disable ${n}`,
            `systemctl is-active ${n}`,
          ),
        );
      else if (m === "openrc")
        out.push(
          ...sec(
            "Service",
            `sudo rc-service ${n} start`,
            `sudo rc-service ${n} stop`,
            `sudo rc-service ${n} restart`,
            `sudo rc-service ${n} status`,
            `sudo rc-update add ${n} default`,
          ),
        );
      else if (m === "sysv")
        out.push(
          ...sec(
            "Service",
            `sudo service ${n} start`,
            `sudo service ${n} stop`,
            `sudo service ${n} restart`,
            `sudo service ${n} status`,
            `sudo chkconfig ${n} on   # or: sudo update-rc.d ${n} defaults`,
          ),
        );
      else if (m === "brew")
        out.push(
          ...sec("Service", `brew services start ${n}`, `brew services stop ${n}`, `brew services restart ${n}`, "brew services list"),
        );
      else if (m === "windows")
        out.push(
          ...sec(
            "Service (from the nginx folder)",
            "start nginx",
            "nginx -s stop",
            "nginx -s quit",
            'tasklist /fi "imagename eq nginx.exe"',
            "taskkill /f /im nginx.exe   # force stop",
          ),
        );
      else if (m === "docker")
        out.push(
          ...sec(
            "Container",
            `docker start ${n}`,
            `docker stop ${n}`,
            `docker restart ${n}`,
            `docker ps --filter name=${n}`,
            `docker update --restart unless-stopped ${n}`,
          ),
        );
      else if (m === "compose")
        out.push(
          ...sec("Compose", `docker compose up -d ${n}`, `docker compose stop ${n}`, `docker compose restart ${n}`, "docker compose ps"),
        );
      else
        out.push(
          ...sec(
            "Kubernetes",
            "kubectl -n ingress-nginx get pods",
            "kubectl -n ingress-nginx rollout restart deploy/ingress-nginx-controller",
            "kubectl -n ingress-nginx rollout status deploy/ingress-nginx-controller",
          ),
        );
    }
    if (t("reload"))
      out.push(
        ...sec(
          khActive() ? "សាកល្បង និងផ្ទុកឡើងវិញ (ដោយមិនផ្ដាច់ការតភ្ជាប់)" : "Test and reload (no dropped connections)",
          `${X}${nginx} -t`,
          `${X}${nginx} -t && ${m === "systemd" ? `sudo systemctl reload ${n}` : `${X}${nginx} -s reload`}`,
          `${X}${nginx} -t -c /path/to/other.conf   # test a different file`,
        ),
      );
    if (t("config"))
      out.push(
        ...sec(
          khActive() ? "ការកំណត់រចនាសម្ព័ន្ធ និងការចងក្រង" : "Configuration and build",
          `${X}${nginx} -T   # print the whole effective config (all includes)`,
          `${X}${nginx} -V   # version, modules and compile flags`,
          `${X}${nginx} -v`,
          `${X}${nginx} -T 2>/dev/null | grep -n "server_name"`,
        ),
      );
    if (t("logs")) {
      const L =
        m === "docker"
          ? [`docker logs -f ${n}`, `docker logs --tail 100 ${n}`]
          : m === "compose"
            ? [`docker compose logs -f ${n}`]
            : m === "k8s"
              ? ["kubectl -n ingress-nginx logs -f deploy/ingress-nginx-controller"]
              : m === "windows"
                ? ["Get-Content C:\\nginx\\logs\\error.log -Wait -Tail 50"]
                : m === "systemd"
                  ? [
                      `sudo journalctl -u ${n} -f`,
                      "sudo tail -f /var/log/nginx/access.log /var/log/nginx/error.log",
                      `sudo journalctl -u ${n} --since "1 hour ago" -p err`,
                    ]
                  : ["sudo tail -f /var/log/nginx/access.log /var/log/nginx/error.log"];
      out.push(...sec("Logs", ...L));
      if (m !== "windows" && m !== "k8s")
        out.push(
          ...sec(
            khActive() ? "ស្ថិតិរហ័សពីកំណត់ហេតុ (ទម្រង់ combined)" : "Quick log statistics (combined log format)",
            `${X}awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn   # status codes`,
            `${X}awk '{print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head   # top IPs`,
            `${X}grep -c " 502 " /var/log/nginx/access.log`,
          ),
        );
    }
    if (t("signals") && m !== "k8s")
      out.push(
        ...sec(
          khActive() ? "សញ្ញាបញ្ជា (អាចប្រើ nginx -s បានគ្រប់ទីកន្លែង)" : "Signals (the nginx -s forms work everywhere)",
          `${X}${nginx} -s reload   # re-read config (HUP)`,
          `${X}${nginx} -s reopen   # reopen log files (USR1), use after rotating logs`,
          `${X}${nginx} -s quit     # graceful stop: finish requests`,
          `${X}${nginx} -s stop     # fast stop`,
          ...(m === "systemd" || m === "sysv" || m === "openrc"
            ? [
                "sudo kill -USR2 $(cat /var/run/nginx.pid)   # start a new binary (live upgrade)",
                "sudo kill -WINCH $(cat /var/run/nginx.pid)  # gracefully stop old workers",
              ]
            : []),
        ),
      );
    if (t("network"))
      out.push(
        ...sec(
          khActive() ? "ច្រក និងការតភ្ជាប់" : "Ports and connectivity",
          ...(m === "windows"
            ? ["netstat -ano | findstr :80", "curl.exe -I http://localhost"]
            : [
                "sudo ss -ltnp | grep nginx",
                "sudo ss -tn state established '( sport = :80 or sport = :443 )' | wc -l",
                "curl -I http://localhost",
                "curl -sI -H 'Host: example.com' http://127.0.0.1",
                "curl -I --http2 https://example.com",
                "curl -s -o /dev/null -w '%{http_code} %{time_total}s\\n' https://example.com",
              ]),
        ),
      );
    if (t("debug") && m !== "windows" && m !== "k8s")
      out.push(
        ...sec(
          "Troubleshooting",
          "sudo ss -ltnp | grep -E ':80|:443'   # who owns the port?",
          "ps aux | grep '[n]ginx: master'",
          "sudo nginx -t 2>&1 | head",
          "sudo namei -l /var/www/html/index.html   # permission problems on the path",
          "getenforce && sudo ausearch -m avc -ts recent   # SELinux denials",
          "sudo setsebool -P httpd_can_network_connect 1   # allow proxying under SELinux",
          "sudo tail -n 50 /var/log/nginx/error.log",
        ),
      );
    return new TextOut(out.join("\n"), "nginx-commands.sh", "text/plain", { manager: m, lines: out.length });
  },
});

const cronText = (min: number, hour: number, dow: string): string => {
  const time = `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  return dow === "*"
    ? `every day at ${time}`
    : dow === "0"
      ? `every Sunday at ${time}`
      : dow === "1"
        ? `every Monday at ${time}`
        : `on weekday ${dow} at ${time}`;
};

defineTool({
  slug: "nginx-cron-schedule-generator",
  name: "Cron Schedule Generator",
  group: G,
  outputLanguage: "text",
  basic: ["logrotate", "certbot", "reload"],
  options: [
    bool("logrotate", "Log rotation (logrotate)", true),
    sel("rotateEvery", "Rotate", "daily", [
      ["daily", "Daily"],
      ["weekly", "Weekly"],
      ["monthly", "Monthly"],
    ]),
    num("keep", "Keep this many rotated logs", 14, 1, 365),
    txt("logGlob", "Log files", "/var/log/nginx/*.log"),
    bool("compress", "Compress old logs", true),
    bool("certbot", "Renew Let's Encrypt certificates", true),
    sel("certMethod", "Renewal runs from", "cron", [
      ["cron", "cron"],
      ["timer", "systemd timer"],
    ]),
    num("certHour", "Renewal hour (0-23)", 3, 0, 23),
    num("certMinute", "Renewal minute (0-59)", 17, 0, 59),
    bool("reload", "Reload nginx on a schedule (after config changes by tools)", false),
    sel("reloadEvery", "Reload", "daily", [
      ["hourly", "Hourly"],
      ["daily", "Daily at 04:00"],
    ]),
    bool("cachePurge", "Delete old files from the proxy cache directory", false),
    txt("cacheDir", "Cache directory", "/var/cache/nginx"),
    num("cacheDays", "Delete cache files older than (days)", 7, 1, 365),
    bool("backup", "Back up /etc/nginx every night", false),
    txt("backupDir", "Backup folder", "/var/backups/nginx"),
    txt("user", "Cron runs as", "root"),
    txt("mailTo", "Mail failures to (MAILTO, empty = none)", ""),
  ],
  examples: [{ label: "Everything", options: { reload: true, cachePurge: true, backup: true } }],
  run(c) {
    const user = (c.o.str("user", "root") ?? "root").trim();
    if (!/^[a-z_][a-z0-9_-]*$/.test(user)) fail("The user name is not valid.");
    const mail = (c.o.str("mailTo", "") ?? "").trim();
    if (mail && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$/.test(mail)) fail("The mail address is not valid.");
    const files: BundleFile[] = [];
    const cron: string[] = [
      "# /etc/cron.d/nginx-maintenance",
      "SHELL=/bin/sh",
      "PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin",
      ...(mail ? [`MAILTO=${mail}`] : []),
      "",
    ];
    const hour = intOpt(c, "certHour", 3, 0, 23);
    const minute = intOpt(c, "certMinute", 17, 0, 59);
    const summary: string[] = [];
    if (c.o.bool("logrotate", true)) {
      const glob = safeArg((c.o.str("logGlob", "/var/log/nginx/*.log") ?? "").trim(), "Log files");
      if (!/^\/[A-Za-z0-9_./*-]+$/.test(glob)) fail("The log path must be absolute and may contain letters, digits and _ . / * - only.");
      files.push({
        path: "/etc/logrotate.d/nginx",
        lang: "text",
        content: [
          `${glob} {`,
          `    ${c.o.str("rotateEvery", "daily")}`,
          "    missingok",
          `    rotate ${intOpt(c, "keep", 14, 1, 365)}`,
          ...(c.o.bool("compress", true) ? ["    compress", "    delaycompress"] : []),
          "    notifempty",
          "    create 0640 nginx adm",
          "    sharedscripts",
          "    postrotate",
          "        [ -f /var/run/nginx.pid ] && kill -USR1 $(cat /var/run/nginx.pid)",
          "    endscript",
          "}",
          "",
        ].join("\n"),
      });
      summary.push(`logrotate: ${c.o.str("rotateEvery")} (logrotate runs from /etc/cron.daily by default)`);
    }
    if (c.o.bool("certbot", true)) {
      if (c.o.str("certMethod", "cron") === "timer") {
        files.push(
          {
            path: "/etc/systemd/system/certbot-renew.service",
            lang: "text",
            content:
              '[Unit]\nDescription=Renew Let\'s Encrypt certificates\n\n[Service]\nType=oneshot\nExecStart=/usr/bin/certbot renew --quiet --deploy-hook "systemctl reload nginx"\n',
          },
          {
            path: "/etc/systemd/system/certbot-renew.timer",
            lang: "text",
            content: `[Unit]\nDescription=Twice daily certificate renewal check\n\n[Timer]\nOnCalendar=*-*-* ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00\nRandomizedDelaySec=1h\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`,
          },
          {
            path: "enable the timer",
            lang: "shell",
            content:
              "sudo systemctl daemon-reload\nsudo systemctl enable --now certbot-renew.timer\nsystemctl list-timers certbot-renew.timer\nsudo certbot renew --dry-run\n",
          },
        );
      } else {
        cron.push(
          khActive()
            ? `# បន្តសុពលភាពវិញ្ញាបនបត្រ (certbot បន្តតែវិញ្ញាបនបត្រដែលនឹងផុតកំណត់ក្នុងរយៈពេល 30 ថ្ងៃ)`
            : `# Renew certificates (certbot only renews those within 30 days of expiry)`,
          `${minute} ${hour} * * * ${user} certbot renew --quiet --deploy-hook "systemctl reload nginx"`,
          "",
        );
      }
      summary.push(`certbot renew: ${cronText(minute, hour, "*")}`);
    }
    if (c.o.bool("reload")) {
      cron.push(
        khActive() ? "# ផ្ទុក nginx ឡើងវិញតែពេលការកំណត់ត្រឹមត្រូវ" : "# Reload nginx only when the configuration is valid",
        c.o.str("reloadEvery") === "hourly"
          ? `0 * * * * ${user} nginx -t >/dev/null 2>&1 && systemctl reload nginx`
          : `0 4 * * * ${user} nginx -t >/dev/null 2>&1 && systemctl reload nginx`,
        "",
      );
      summary.push(`reload: ${c.o.str("reloadEvery") === "hourly" ? "every hour" : "every day at 04:00"}`);
    }
    if (c.o.bool("cachePurge")) {
      const dir = pathOpt(c, "cacheDir", "/var/cache/nginx");
      cron.push(
        khActive() ? "# លុបឯកសារឃ្លាំងសម្ងាត់ដែលមិនបានកែប្រែរយៈពេល N ថ្ងៃ" : "# Remove cache files not modified for N days",
        `30 2 * * * ${user} find ${dir} -type f -mtime +${intOpt(c, "cacheDays", 7, 1, 365)} -delete`,
        "",
      );
      summary.push(`cache purge: ${cronText(30, 2, "*")}`);
    }
    if (c.o.bool("backup")) {
      const dir = pathOpt(c, "backupDir", "/var/backups/nginx");
      cron.push(
        khActive() ? "# បម្រុងទុក /etc/nginx រាល់យប់ (រក្សាទុក 14 ថ្ងៃ)" : "# Nightly backup of /etc/nginx (keeps 14 days)",
        `45 1 * * * ${user} mkdir -p ${dir} && tar czf ${dir}/nginx-$(date +\\%F).tar.gz -C /etc nginx && find ${dir} -name 'nginx-*.tar.gz' -mtime +14 -delete`,
        "",
      );
      summary.push(`backup: ${cronText(45, 1, "*")}`);
    }
    if (cron.length > 6) files.unshift({ path: "/etc/cron.d/nginx-maintenance", lang: "text", content: cron.join("\n") });
    if (!files.length) fail("Select at least one task.");
    const text = [
      `# ${summary.join("; ")}`,
      "",
      ...files.flatMap((f) => [`# ===== ${f.path} =====`, f.content.replace(/\n*$/, "\n")]),
    ].join("\n");
    return new TextOut(text, "nginx-schedules.txt", "text/plain", { tasks: summary.length, files, schedule: summary.join("; ") });
  },
});
