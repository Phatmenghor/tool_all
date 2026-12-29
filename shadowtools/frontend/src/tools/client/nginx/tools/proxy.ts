import { khActive } from "../kh";
/* Reverse Proxy & Routing group (14 tools): reverse proxy, load balancer, API gateway, WebSocket, TCP/UDP/gRPC proxies, rewrites,
 * redirects, path routing, failover and maintenance mode. */
import { Block, cacheZone, limitReqZone, listenBlock, proxyBody, upstreamBlock, websocketMap, type UpstreamServer } from "../builders";
import {} from "../parser";
import {
  TLS_OPTIONS,
  area,
  bool,
  domainOpt,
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
  type ToolCtx,
} from "./common";
import { METHOD_OPT, SERVERS_OPT, parseServers } from "./configuration";
import {} from "./sites";

const G = "Reverse Proxy & Routing";

const backendUrl = (c: ToolCtx, name = "backend", def = "http://127.0.0.1:3000"): string => {
  const v = safeArg((c.o.str(name, def) ?? def).trim(), "Backend");
  if (!/^https?:\/\/[^\s]+$/.test(v)) fail("The backend must be a URL such as http://127.0.0.1:3000 or https://api.internal:8443.");
  return v;
};

// ------------------------------------------------------------------------------------------------ reverse proxy
genTool({
  slug: "nginx-reverse-proxy-generator",
  name: "Reverse Proxy Generator",
  group: G,
  basic: ["domain", "backend", "path", "websocket"],
  options: [
    txt("domain", "Domain name(s)", "app.example.com"),
    txt("backend", "Backend URL", "http://127.0.0.1:3000"),
    txt("path", "Location path", "/"),
    bool("stripPath", "Strip the location prefix before proxying", false),
    bool("websocket", "WebSocket support", false),
    bool("forwardHeaders", "Forward client IP and protocol headers", true),
    sel("hostHeader", "Host header sent to the backend", "host", [
      ["host", "Original host ($host)"],
      ["proxy_host", "Backend host ($proxy_host)"],
    ]),
    txt("connectTimeout", "Connect timeout", "5s"),
    txt("readTimeout", "Read timeout", "60s"),
    txt("sendTimeout", "Send timeout", "60s"),
    bool("buffering", "Response buffering", true),
    txt("clientMaxBody", "Max request body", "10m"),
    bool("keepalive", "Keep-alive connections to the backend (uses an upstream)", false),
    bool("cache", "Cache GET responses", false),
    bool("intercept", "Use custom error pages for backend errors", false),
    ...TLS_OPTIONS,
    bool("verifyBackendTls", "Verify the backend certificate (https backends)", false),
  ],
  examples: [
    { label: "Node app with WebSocket", options: { websocket: true } },
    { label: "HTTPS site with cache", options: { tls: true, cache: true, keepalive: true } },
  ],
  run(c) {
    const domain = domainOpt(c, "domain", "app.example.com");
    const backend = backendUrl(c);
    const path = pathOpt(c, "path", "/");
    const ka = c.o.bool("keepalive");
    const hostPart = backend.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    const scheme = backend.startsWith("https") ? "https" : "http";
    const pass = ka
      ? `${scheme}://app_backend${c.o.bool("stripPath") && path !== "/" ? "/" : ""}`
      : c.o.bool("stripPath") && path !== "/" && !/\/$/.test(backend)
        ? backend + "/"
        : backend;
    const tls = tlsFromOptions(c);
    const nodes = scaffold(c, {
      domain,
      tls,
      http(h) {
        if (ka) upstreamBlock(h, { name: "app_backend", servers: [{ address: hostPart }], keepalive: 32 });
        if (c.o.bool("websocket")) websocketMap(h);
        if (c.o.bool("cache")) cacheZone(h, { path: "/var/cache/nginx/proxy", name: "proxy_cache", maxSize: "1g" });
      },
      server(s) {
        s.d("client_max_body_size", c.o.str("clientMaxBody", "10m") ?? "10m");
        s.sub("location", [path], "l", (l) => {
          proxyBody(l, {
            pass,
            websocket: c.o.bool("websocket"),
            keepalive: ka,
            forwarded: c.o.bool("forwardHeaders", true),
            host: c.o.choice("hostHeader", ["host", "proxy_host"] as const, "host"),
            connectTimeout: c.o.str("connectTimeout", "5s") ?? undefined,
            readTimeout: c.o.str("readTimeout", "60s") ?? undefined,
            sendTimeout: c.o.str("sendTimeout", "60s") ?? undefined,
            buffering: c.o.bool("buffering", true),
            sslVerify: c.o.bool("verifyBackendTls"),
            caCert: "/etc/ssl/certs/ca-certificates.crt",
          });
          if (c.o.bool("cache")) {
            l.d("proxy_cache", "proxy_cache");
            l.d("proxy_cache_valid", 200, 301, "10m");
            l.d("proxy_cache_use_stale", "error", "timeout", "updating", "http_502", "http_503", "http_504");
            l.d("proxy_cache_bypass", "$http_upgrade");
            l.d("add_header", "X-Cache-Status", "$upstream_cache_status");
          }
          if (c.o.bool("intercept")) l.d("proxy_intercept_errors", "on");
        });
        if (c.o.bool("intercept")) {
          s.d("error_page", 502, 503, 504, "/50x.html");
          s.sub("location", ["=", "/50x.html"], "l", (l) => {
            l.d("root", "/usr/share/nginx/html");
            l.d("internal");
          });
        }
      },
    });
    return emitConfig(c, nodes, `${domain.split(" ")[0]}.conf`);
  },
});

// ------------------------------------------------------------------------------------------------ load balancer
genTool({
  slug: "nginx-load-balancer-generator",
  name: "Load Balancer Generator",
  group: G,
  basic: ["domain", "servers", "method"],
  options: [
    txt("domain", "Domain name(s)", "app.example.com"),
    SERVERS_OPT,
    METHOD_OPT,
    txt("hashKey", "Hash key", "$request_uri"),
    num("keepalive", "Keep-alive connections", 32, 0, 1024),
    num("maxFails", "max_fails", 3, 0, 100),
    txt("failTimeout", "fail_timeout", "30s"),
    txt("nextUpstream", "Retry on", "error timeout http_502 http_503 http_504"),
    num("nextTries", "Maximum retries", 3, 0, 20),
    bool("stickyCookie", "Session persistence by cookie (Plus; ip_hash otherwise)", false),
    bool("zone", "Shared memory zone (state shared between workers)", true),
    bool("httpsBackend", "Backends speak HTTPS", false),
    bool("healthEndpoint", "Add /lb-health endpoint", true),
    ...TLS_OPTIONS,
  ],
  examples: [{ label: "Least connections, 3 servers", options: { method: "least_conn" } }],
  run(c) {
    const domain = domainOpt(c, "domain", "app.example.com");
    const servers = parseServers(c.o.str("servers", "") ?? "", {
      maxFails: intOpt(c, "maxFails", 3, 0, 100),
      failTimeout: c.o.str("failTimeout", "30s") ?? "30s",
    });
    if (!servers.length) fail("Add at least one backend server.");
    let method = c.o.choice("method", ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"] as const, "round_robin");
    if (c.o.bool("stickyCookie") && !c.g.plus) {
      c.g.note("sticky", "plus", "Cookie persistence (sticky) is NGINX Plus only; ip_hash was used instead.");
      method = "ip_hash";
    }
    const ka = intOpt(c, "keepalive", 32, 0, 1024);
    const nodes = scaffold(c, {
      domain,
      tls: tlsFromOptions(c),
      http(h) {
        upstreamBlock(h, {
          name: "backend",
          method,
          hashKey: c.o.str("hashKey", "$request_uri") ?? undefined,
          consistent: true,
          servers,
          keepalive: ka || undefined,
          zone: c.o.bool("zone", true) ? "backend" : undefined,
        });
        if (c.o.bool("stickyCookie") && c.g.plus)
          c.g.note("sticky", "info", "Add 'sticky cookie srv_id expires=1h path=/;' inside the upstream block (Plus).");
      },
      server(s) {
        if (c.o.bool("healthEndpoint", true))
          s.sub("location", ["=", "/lb-health"], "l", (l) => {
            l.d("access_log", "off");
            l.d("return", 200, '"ok\\n"');
          });
        s.sub("location", ["/"], "l", (l) =>
          proxyBody(l, {
            pass: `${c.o.bool("httpsBackend") ? "https" : "http"}://backend`,
            keepalive: ka > 0,
            nextUpstream: c.o.str("nextUpstream") ?? undefined,
            nextTries: intOpt(c, "nextTries", 3, 0, 20) || undefined,
            connectTimeout: "5s",
          }),
        );
      },
    });
    return emitConfig(c, nodes, "load-balancer.conf");
  },
});

// ------------------------------------------------------------------------------------------------ API gateway
genTool({
  slug: "nginx-api-gateway-generator",
  name: "API Gateway Generator",
  group: G,
  basic: ["domain", "routes"],
  options: [
    txt("domain", "Gateway domain", "api.example.com"),
    area(
      "routes",
      "Routes (path backend [strip])",
      "/users/ http://users-svc:8080 strip\n/orders/ http://orders-svc:8080 strip\n/payments/ http://payments-svc:8443",
      {
        required: true,
        rows: 6,
        help: "One route per line: path prefix, backend URL, optional 'strip' to remove the prefix.",
      },
    ),
    bool("requestId", "Add a request id (X-Request-ID)", true),
    bool("rateLimit", "Rate limit per client IP", true),
    txt("rate", "Rate", "50r/s"),
    num("burst", "Burst", 100, 0, 10000),
    bool("authRequest", "Authenticate with a subrequest (auth_request)", false),
    txt("authUrl", "Auth service URL", "http://auth-svc:9000/verify"),
    bool("cors", "CORS for browsers", true),
    txt("corsOrigin", "Allowed origin", "https://app.example.com"),
    bool("jsonErrors", "JSON error responses", true),
    bool("accessLogJson", "JSON access log with request id", true),
    txt("clientMaxBody", "Max body size", "5m"),
    ...TLS_OPTIONS,
  ],
  examples: [{ label: "With auth and CORS", options: { authRequest: true, cors: true, tls: true } }],
  run(c) {
    const domain = domainOpt(c, "domain", "api.example.com");
    const routes = lines(c.o.str("routes", "") ?? "").map((l) => {
      const [path, backend, flag] = l.split(/\s+/);
      if (!path?.startsWith("/")) fail(`Route path "${path}" must start with /.`);
      safeArg(l, "Route");
      if (!/^https?:\/\/[^\s]+$/.test(backend ?? "")) fail(`Route ${path} needs a backend URL.`);
      return { path, backend, strip: flag === "strip" };
    });
    if (!routes.length) fail("Add at least one route.");
    const origin = safeArg(c.o.str("corsOrigin", "https://app.example.com") ?? "", "Origin");
    const auth = c.o.bool("authRequest");
    const nodes = scaffold(c, {
      domain,
      tls: tlsFromOptions(c),
      http(h) {
        if (c.o.bool("rateLimit", true)) limitReqZone(h, { name: "api", rate: c.o.str("rate", "50r/s") ?? "50r/s" });
        if (c.o.bool("accessLogJson", true))
          h.d(
            "log_format",
            "gateway",
            "escape=json",
            `'{"time":"$time_iso8601","request_id":"$request_id","remote_addr":"$remote_addr","method":"$request_method","uri":"$request_uri","status":$status,"upstream":"$upstream_addr","upstream_time":"$upstream_response_time","rt":$request_time}'`,
          );
      },
      server(s) {
        s.d("client_max_body_size", c.o.str("clientMaxBody", "5m") ?? "5m");
        if (c.o.bool("accessLogJson", true)) s.d("access_log", "/var/log/nginx/gateway.access.log", "gateway");
        if (c.o.bool("requestId", true)) s.d("add_header", "X-Request-ID", "$request_id", "always");
        if (c.o.bool("jsonErrors", true)) {
          s.d("error_page", 401, "@err401");
          s.d("error_page", 404, "@err404");
          s.d("error_page", 429, "@err429");
          s.d("error_page", 502, 503, 504, "@err5xx");
          for (const [name, code, msg] of [
            ["err401", 401, "unauthorized"],
            ["err404", 404, "not_found"],
            ["err429", 429, "too_many_requests"],
            ["err5xx", 502, "bad_gateway"],
          ] as const)
            s.sub("location", [`@${name}`], "l", (l) => {
              l.d("default_type", "application/json");
              l.d("return", code, `'{"error":"${msg}","request_id":"$request_id"}'`);
            });
        }
        if (auth)
          s.sub("location", ["=", "/_auth"], "l", (l) => {
            l.d("internal");
            l.d("proxy_pass", safeArg(c.o.str("authUrl", "http://auth-svc:9000/verify") ?? "", "Auth URL"));
            l.d("proxy_pass_request_body", "off");
            l.d("proxy_set_header", "Content-Length", '""');
            l.d("proxy_set_header", "X-Original-URI", "$request_uri");
          });
        for (const r of routes) {
          s.sub("location", [r.path], "l", (l) => {
            if (c.o.bool("cors", true)) {
              l.sub("if", ["($request_method", "=", "OPTIONS)"], "i", (i) => {
                i.d("add_header", "Access-Control-Allow-Origin", `"${origin}"`, "always");
                i.d("add_header", "Access-Control-Allow-Methods", '"GET, POST, PUT, PATCH, DELETE, OPTIONS"', "always");
                i.d("add_header", "Access-Control-Allow-Headers", '"Authorization, Content-Type, X-Request-ID"', "always");
                i.d("add_header", "Access-Control-Max-Age", 86400, "always");
                i.d("return", 204);
              });
              l.d("add_header", "Access-Control-Allow-Origin", `"${origin}"`, "always");
            }
            if (c.o.bool("rateLimit", true)) l.d("limit_req", "zone=api", `burst=${intOpt(c, "burst", 100, 0, 10000)}`, "nodelay");
            if (auth) l.d("auth_request", "/_auth");
            proxyBody(l, {
              pass: r.strip ? r.backend.replace(/\/+$/, "") + "/" : r.backend,
              extraHeaders: c.o.bool("requestId", true) ? [["X-Request-ID", "$request_id"]] : [],
              connectTimeout: "5s",
              readTimeout: "30s",
              nextUpstream: "error timeout http_502 http_503",
              nextTries: 2,
            });
          });
        }
        s.sub("location", ["/"], "l", (l) => l.d("return", 404));
      },
    });
    return emitConfig(c, nodes, "api-gateway.conf");
  },
});

// ------------------------------------------------------------------------------------------------ WebSocket
genTool({
  slug: "nginx-websocket-proxy-generator",
  name: "WebSocket Proxy Generator",
  group: G,
  basic: ["domain", "path", "backend"],
  options: [
    txt("domain", "Domain name(s)", "ws.example.com"),
    txt("path", "WebSocket path", "/ws/"),
    txt("backend", "Backend URL", "http://127.0.0.1:8080"),
    txt("readTimeout", "Read timeout (idle limit)", "3600s"),
    txt("sendTimeout", "Send timeout", "3600s"),
    bool("passAll", "Also proxy normal HTTP on /", true),
    bool("originCheck", "Only accept the same origin", false),
    bool("disableBuffering", "Disable buffering", true),
    ...TLS_OPTIONS,
  ],
  examples: [{ label: "Secure WebSocket (wss)", options: { tls: true } }],
  run(c) {
    const path = pathOpt(c, "path", "/ws/");
    const backend = backendUrl(c, "backend", "http://127.0.0.1:8080");
    const domain = domainOpt(c, "domain", "ws.example.com");
    const nodes = scaffold(c, {
      domain,
      tls: tlsFromOptions(c),
      http: (h) => websocketMap(h),
      server(s) {
        s.sub("location", [path], "l", (l) => {
          if (c.o.bool("originCheck"))
            l.sub("if", ["($http_origin", "!~*", `"^https?://${domain.split(" ")[0].replace(/\./g, "\\\\.")}(:[0-9]+)?$")`], "i", (i) =>
              i.d("return", 403),
            );
          proxyBody(l, {
            pass: backend,
            websocket: true,
            readTimeout: c.o.str("readTimeout", "3600s") ?? undefined,
            sendTimeout: c.o.str("sendTimeout", "3600s") ?? undefined,
            buffering: c.o.bool("disableBuffering", true) ? false : undefined,
          });
        });
        if (c.o.bool("passAll", true)) s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: backend, websocket: true }));
      },
    });
    return emitConfig(c, nodes, "websocket.conf");
  },
});

// ------------------------------------------------------------------------------------------------ stream scaffold
function streamScaffold(c: ToolCtx, build: (st: Block) => void, name: string) {
  const full = c.o.str("output", "conf") === "full";
  const body = c.g.block("st");
  build(body);
  const root: Block = full ? mainSection(c.g) : c.g.root();
  root.sub("stream", [], "st", (st) => st.push(body.nodes));
  return emitConfig(c, root.nodes, name, [(khActive() ? "# ដាក់ប្លុក stream នៅកម្រិតកំពូលនៃ nginx.conf ក្រៅប្លុក http។" : "# Place the stream block at the top level of nginx.conf (not inside http).")]);
}

const BACKENDS = (def: string) =>
  area("servers", "Backend servers (one per line)", def, {
    required: true,
    rows: 4,
    help: "host:port plus optional weight=N, max_fails=N, fail_timeout=30s, backup, down.",
  });

genTool({
  slug: "nginx-tcp-proxy-generator",
  name: "TCP Proxy Generator",
  group: G,
  noOutput: false,
  basic: ["port", "servers", "method"],
  options: [
    num("port", "Listen port", 3306, 1, 65535),
    BACKENDS("10.0.0.21:3306\n10.0.0.22:3306 backup"),
    METHOD_OPT,
    txt("connectTimeout", "Connect timeout", "5s"),
    txt("proxyTimeout", "Idle timeout", "10m"),
    bool("terminateTls", "Terminate TLS at nginx", false),
    txt("certPath", "Certificate path", "/etc/nginx/ssl/tcp.crt"),
    txt("keyPath", "Private key path", "/etc/nginx/ssl/tcp.key"),
    bool("proxyProtocol", "Send PROXY protocol header to the backend", false),
    area("allow", "Allowed networks (empty = all)", "10.0.0.0/8\n192.168.0.0/16", { required: false, rows: 3 }),
    bool("accessLog", "Access log", true),
  ],
  examples: [{ label: "MySQL with TLS in front", options: { terminateTls: true } }],
  run(c) {
    const servers = parseServers(c.o.str("servers", "") ?? "");
    if (!servers.length) fail("Add at least one backend server.");
    const allow = lines(c.o.str("allow", ""));
    return streamScaffold(
      c,
      (st) => {
        if (c.o.bool("accessLog", true)) {
          st.d(
            "log_format",
            "tcp",
            "'$remote_addr [$time_local] $protocol $status $bytes_sent $bytes_received $session_time \"$upstream_addr\"'",
          );
        }
        upstreamBlock(st, {
          name: "tcp_backend",
          method: c.o.choice("method", ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"] as const, "round_robin"),
          servers,
        });
        st.sub("server", [], "ss", (s) => {
          const tls = c.o.bool("terminateTls");
          s.d("listen", intOpt(c, "port", 3306, 1, 65535), tls ? "ssl" : false);
          if (tls) {
            s.d("ssl_certificate", pathOpt(c, "certPath", "/etc/nginx/ssl/tcp.crt"));
            s.d("ssl_certificate_key", pathOpt(c, "keyPath", "/etc/nginx/ssl/tcp.key"));
            s.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
          }
          if (c.o.bool("accessLog", true)) s.d("access_log", "/var/log/nginx/tcp-access.log", "tcp");
          for (const a of allow) s.d("allow", safeArg(a, "Network"));
          if (allow.length) s.d("deny", "all");
          s.d("proxy_pass", "tcp_backend");
          s.d("proxy_connect_timeout", c.o.str("connectTimeout", "5s") ?? "5s");
          s.d("proxy_timeout", c.o.str("proxyTimeout", "10m") ?? "10m");
          if (c.o.bool("proxyProtocol")) s.d("proxy_protocol", "on");
        });
      },
      "tcp-proxy.conf",
    );
  },
});

genTool({
  slug: "nginx-udp-proxy-generator",
  name: "UDP Proxy Generator",
  group: G,
  basic: ["preset", "port", "servers"],
  options: [
    sel("preset", "Protocol preset", "dns", [
      ["dns", "DNS (port 53, 1 response)"],
      ["syslog", "Syslog (port 514, no response)"],
      ["wireguard", "WireGuard (port 51820)"],
      ["custom", "Custom"],
    ]),
    num("port", "Listen port", 53, 1, 65535),
    BACKENDS("10.0.0.2:53\n10.0.0.3:53"),
    METHOD_OPT,
    num("responses", "Expected responses per request (0 = none, 99 = unlimited)", 1, 0, 99),
    txt("proxyTimeout", "Session timeout", "1s"),
    bool("reuseport", "reuseport (one socket per worker)", true),
    bool("alsoTcp", "Also listen on TCP (DNS over TCP)", true),
  ],
  examples: [
    { label: "DNS forwarder", options: { preset: "dns" } },
    {
      label: "Syslog collector",
      options: { preset: "syslog", port: 514, servers: "10.0.0.50:514", responses: 0, proxyTimeout: "5s", alsoTcp: false },
    },
  ],
  run(c) {
    const preset = c.o.str("preset", "dns") ?? "dns";
    const servers = parseServers(c.o.str("servers", "") ?? "");
    if (!servers.length) fail("Add at least one backend server.");
    const port = intOpt(c, "port", 53, 1, 65535);
    const responses = intOpt(c, "responses", preset === "syslog" ? 0 : 1, 0, 99);
    return streamScaffold(
      c,
      (st) => {
        upstreamBlock(st, {
          name: "udp_backend",
          method: c.o.choice("method", ["round_robin", "least_conn", "ip_hash", "hash", "random", "least_time"] as const, "round_robin"),
          servers,
        });
        st.sub("server", [], "ss", (s) => {
          s.d("listen", port, "udp", c.o.bool("reuseport", true) ? "reuseport" : false);
          if (c.o.bool("alsoTcp") && preset === "dns") s.d("listen", port);
          s.d("proxy_pass", "udp_backend");
          if (responses > 0 && responses < 99) s.d("proxy_responses", responses);
          if (responses === 0) s.d("proxy_responses", 0);
          s.d("proxy_timeout", c.o.str("proxyTimeout", "1s") ?? "1s");
        });
      },
      "udp-proxy.conf",
    );
  },
});

// ------------------------------------------------------------------------------------------------ gRPC
genTool({
  slug: "nginx-grpc-proxy-generator",
  name: "gRPC Proxy Generator",
  group: G,
  basic: ["domain", "backend", "services"],
  options: [
    txt("domain", "Domain name(s)", "grpc.example.com"),
    txt("backend", "Backend address (host:port)", "127.0.0.1:50051"),
    bool("backendTls", "Backend uses TLS (grpcs)", false),
    area("services", "Service paths (one per line, empty = all)", "/helloworld.Greeter/\n/health.Health/", { required: false, rows: 3 }),
    txt("readTimeout", "Read timeout (streaming)", "300s"),
    txt("sendTimeout", "Send timeout", "300s"),
    txt("clientMaxBody", "Max message size", "16m"),
    bool("errorMapping", "Map backend failures to gRPC UNAVAILABLE", true),
    ...TLS_OPTIONS.map((o) => (o.name === "tls" ? { ...o, default: true } : o)),
  ],
  run(c) {
    const backend = safeArg(c.o.str("backend", "127.0.0.1:50051") ?? "", "Backend");
    const scheme = c.o.bool("backendTls") ? "grpcs" : "grpc";
    const paths = lines(c.o.str("services", ""));
    const tls = tlsFromOptions(c);
    const nodes = scaffold(c, {
      domain: domainOpt(c, "domain", "grpc.example.com"),
      tls: tls && { ...tls, http2: true, hsts: false, redirectHttp: false },
      port: tls ? undefined : 50051,
      http(h) {
        upstreamBlock(h, { name: "grpc_backend", servers: [{ address: backend }], keepalive: 16 });
      },
      server(s) {
        if (!tls) {
          c.g.note(
            "http2",
            "info",
            "gRPC needs HTTP/2. Without TLS the server listens on 50051 with cleartext HTTP/2 (h2c), which browsers and most clients do not use.",
          );
          s.d("http2", "on");
        }
        s.d("client_max_body_size", c.o.str("clientMaxBody", "16m") ?? "16m");
        for (const p of paths.length ? paths : ["/"]) {
          s.sub("location", [safeArg(p, "Service path")], "l", (l) => {
            l.d("grpc_pass", `${scheme}://grpc_backend`);
            l.d("grpc_set_header", "X-Real-IP", "$remote_addr");
            l.d("grpc_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
            l.d("grpc_read_timeout", c.o.str("readTimeout", "300s") ?? "300s");
            l.d("grpc_send_timeout", c.o.str("sendTimeout", "300s") ?? "300s");
            l.d("grpc_connect_timeout", "5s");
            if (c.o.bool("backendTls")) l.d("grpc_ssl_server_name", "on");
            if (c.o.bool("errorMapping", true)) l.d("error_page", 502, 503, 504, "=", "@grpc_unavailable");
          });
        }
        if (c.o.bool("errorMapping", true))
          s.sub("location", ["@grpc_unavailable"], "l", (l) => {
            l.d("internal");
            l.d("default_type", "application/grpc");
            l.d("add_header", "grpc-status", 14);
            l.d("add_header", "grpc-message", '"unavailable"');
            l.d("return", 204);
          });
      },
    });
    return emitConfig(c, nodes, "grpc-proxy.conf");
  },
});

// ------------------------------------------------------------------------------------------------ rewrites and redirects
const REWRITE_FLAGS = ["last", "break", "redirect", "permanent"];

genTool({
  slug: "nginx-url-rewrite-generator",
  name: "URL Rewrite Generator",
  group: G,
  basic: ["rules", "scope"],
  options: [
    area(
      "rules",
      "Rules (regex  replacement  [flag])",
      "^/old-blog/(.*)$ /blog/$1 permanent\n^/product/([0-9]+)$ /shop?id=$1 last\n^(/.*)/$ $1 permanent",
      {
        required: true,
        rows: 7,
        help: "Flags: last (default), break, redirect (302), permanent (301). Use $1..$9 for captured groups.",
      },
    ),
    txt("domain", "Domain", "example.com"),
    sel("scope", "Where the rules go", "server", [
      ["server", "In the server block"],
      ["location", "Inside location /"],
    ]),
    bool("testHint", "Add example requests as comments", true),
    bool("stripHtml", "Also drop .html extensions", false),
  ],
  examples: [
    { label: "Clean URLs", options: { rules: "^/(.*)\\.html$ /$1 permanent\n^/blog/([0-9]{4})/(.*)$ /posts/$2 last", stripHtml: false } },
  ],
  run(c) {
    const rules = lines(c.o.str("rules", "") ?? "").map((l) => {
      const m = /^(\S+)\s+(\S+)(?:\s+(last|break|redirect|permanent))?$/.exec(l);
      if (!m) fail(`Rule "${l}" must be: regex replacement [flag]`);
      const [, re, to, flag] = m!;
      safeArg(to, "Replacement");
      if (/["']/.test(re)) fail("Quotes are not allowed in the regular expression.");
      try {
        new RegExp(re);
      } catch {
        fail(`"${re}" is not a valid regular expression.`);
      }
      return { re, to, flag: flag ?? "last" };
    });
    if (!rules.length) fail("Add at least one rule.");
    const apply = (b: Block) => {
      for (const r of rules) {
        const needsQuote = /[{};\s]/.test(r.re);
        b.d("rewrite", needsQuote ? `"${r.re}"` : r.re, r.to, REWRITE_FLAGS.includes(r.flag) ? r.flag : "last");
      }
      if (c.o.bool("stripHtml")) b.d("rewrite", "^(.+)\\.html$", "$1", "permanent");
    };
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      server(s) {
        if (c.o.str("scope") === "location")
          s.sub("location", ["/"], "l", (l) => {
            apply(l);
            l.d("try_files", "$uri", "$uri/", "=404");
          });
        else {
          apply(s);
          s.sub("location", ["/"], "l", (l) => l.d("try_files", "$uri", "$uri/", "=404"));
        }
      },
    });
    return emitConfig(
      c,
      nodes,
      "rewrite.conf",
      c.o.bool("testHint", true) ? rules.map((r) => `# rule: ${r.re} -> ${r.to} (${r.flag})`) : [],
    );
  },
});

genTool({
  slug: "nginx-url-redirect-generator",
  name: "URL Redirect Generator",
  group: G,
  basic: ["redirects", "style"],
  options: [
    area(
      "redirects",
      "Redirects (from  to  [code])",
      "/old-page /new-page 301\n/blog/* /articles/$1 301\n/promo https://shop.example.com/sale 302",
      {
        required: true,
        rows: 7,
        help: "Use * at the end of the source to match any path suffix as $1. The target may be a path or a full URL. Code: 301, 302, 307, 308.",
      },
    ),
    txt("domain", "Domain", "example.com"),
    sel("style", "Implementation", "location", [
      ["location", "One location per redirect"],
      ["map", "A map table (fast for many redirects)"],
    ]),
    bool("keepQuery", "Keep the query string", true),
  ],
  examples: [{ label: "Map style", options: { style: "map" } }],
  run(c) {
    const rows = lines(c.o.str("redirects", "") ?? "").map((l) => {
      const [from, to, code = "301"] = l.split(/\s+/);
      safeArg(l, "Redirect");
      if (!from?.startsWith("/")) fail(`Source "${from}" must start with /.`);
      if (!to) fail(`Redirect "${l}" needs a target.`);
      if (!["301", "302", "303", "307", "308"].includes(code)) fail(`"${code}" is not a redirect code (use 301, 302, 303, 307 or 308).`);
      return { from, to, code };
    });
    if (!rows.length) fail("Add at least one redirect.");
    const q = c.o.bool("keepQuery", true);
    const target = (to: string) => {
      if (!q) return to;
      const fragmentAt = to.indexOf("#");
      const address = fragmentAt < 0 ? to : to.slice(0, fragmentAt);
      const fragment = fragmentAt < 0 ? "" : to.slice(fragmentAt);
      const separator = !address.includes("?")
        ? "$is_args$args"
        : /[?&]$/.test(address)
          ? "$args"
          : "$redirect_extra_args";
      return address + separator + fragment;
    };
    const style = c.o.str("style", "location");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (rows.some((row) => target(row.to).includes("$redirect_extra_args"))) {
          h.sub("map", ["$args", "$redirect_extra_args"], "free", (m) => {
            m.entry('""', '""');
            m.entry("default", '"&$args"');
          });
        }
        if (style !== "map") return;
        h.sub("map", ["$uri", "$redirect_target"], "free", (m) => {
          m.entry("default", '""');
          for (const r of rows) {
            if (r.from.endsWith("*")) m.entry(`~^${r.from.slice(0, -1).replace(/[.+?^${}()|[\]\\]/g, "\\$&")}(.*)$`, `"${target(r.to)}"`);
            else m.entry(r.from, `"${target(r.to)}"`);
          }
        });
      },
      server(s) {
        if (style === "map") {
          const codes = new Set(rows.map((r) => r.code));
          if (codes.size > 1)
            c.g.note(
              "map",
              "info",
              `The map style uses one status code for every redirect; ${rows[0].code} is used. Pick the location style for mixed codes.`,
            );
          s.sub("if", ["($redirect_target", "!=", '"")'], "i", (i) =>
            i.d("return", rows[0].code, "$redirect_target"),
          );
        } else {
          for (const r of rows) {
            if (r.from.endsWith("*")) {
              const prefix = r.from.slice(0, -1);
              s.sub("location", ["~", `^${prefix.replace(/[.+?^${}()|[\]\\]/g, "\\$&")}(.*)$`], "l", (l) =>
                l.d("return", r.code, target(r.to)),
              );
            } else s.sub("location", ["=", r.from], "l", (l) => l.d("return", r.code, target(r.to)));
          }
        }
        s.sub("location", ["/"], "l", (l) => l.d("return", 404));
      },
    });
    return emitConfig(c, nodes, "redirects.conf");
  },
});

genTool({
  slug: "nginx-http-to-https-redirect-generator",
  name: "HTTP to HTTPS Redirect Generator",
  group: G,
  basic: ["domain", "wwwMode", "acme"],
  options: [
    txt("domain", "Domain name(s)", "example.com www.example.com"),
    sel("wwwMode", "www handling", "keep", [
      ["keep", "Keep the host as requested"],
      ["bare", "Redirect to the bare domain"],
      ["www", "Redirect to www"],
    ]),
    bool("acme", "Keep /.well-known/acme-challenge/ on HTTP (Let's Encrypt)", true),
    sel("code", "Status code", "301", [
      ["301", "301 permanent"],
      ["308", "308 permanent (keeps the method)"],
      ["302", "302 temporary"],
    ]),
    num("httpsPort", "HTTPS port", 443, 1, 65535),
    bool("catchAll", "Redirect every unknown host too (default server)", false),
    bool("includeHttps", "Include a skeleton HTTPS server", true),
    txt("certPath", "Certificate path", "/etc/letsencrypt/live/example.com/fullchain.pem"),
    txt("keyPath", "Private key path", "/etc/letsencrypt/live/example.com/privkey.pem"),
    bool("hsts", "HSTS header on the HTTPS server", true),
  ],
  run(c) {
    const domain = domainOpt(c);
    const names = domain.split(/\s+/);
    const port = intOpt(c, "httpsPort", 443, 1, 65535);
    const mode = c.o.str("wwwMode", "keep");
    const bare = names[0].replace(/^www\./, "");
    const host = mode === "bare" ? bare : mode === "www" ? `www.${bare}` : "$host";
    const nodes = scaffold(c, {
      noServer: true,
      http(h) {
        h.sub("server", [], "s", (s) => {
          listenBlock(s, { port: 80, ipv6: true, defaultServer: c.o.bool("catchAll") });
          s.d("server_name", ...(c.o.bool("catchAll") ? ["_"] : names));
          if (c.o.bool("acme", true)) s.sub("location", ["/.well-known/acme-challenge/"], "l", (l) => l.d("root", "/var/www/certbot"));
          s.sub("location", ["/"], "l", (l) =>
            l.d("return", c.o.str("code", "301") ?? "301", `https://${host}${port === 443 ? "" : `:${port}`}$request_uri`),
          );
        });
        if (c.o.bool("includeHttps", true))
          h.sub("server", [], "s", (s) => {
            listenBlock(s, { port, ssl: true, http2: true, ipv6: true });
            s.d("server_name", ...names);
            s.d("ssl_certificate", pathOpt(c, "certPath", "/etc/letsencrypt/live/example.com/fullchain.pem"));
            s.d("ssl_certificate_key", pathOpt(c, "keyPath", "/etc/letsencrypt/live/example.com/privkey.pem"));
            s.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
            if (c.o.bool("hsts", true)) s.d("add_header", "Strict-Transport-Security", '"max-age=63072000; includeSubDomains"', "always");
            s.sub("location", ["/"], "l", (l) => {
              l.d("root", "/var/www/html");
              l.d("try_files", "$uri", "$uri/", "=404");
            });
          });
      },
    });
    return emitConfig(c, nodes, "http-to-https.conf");
  },
});

genTool({
  slug: "nginx-domain-redirect-generator",
  name: "Domain Redirect Generator",
  group: G,
  basic: ["fromDomains", "toDomain"],
  options: [
    txt("fromDomains", "Old domain(s)", "old-site.com www.old-site.com"),
    txt("toDomain", "New domain", "new-site.com"),
    sel("scheme", "New scheme", "https", [
      ["https", "https"],
      ["http", "http"],
    ]),
    sel("code", "Status code", "301", [
      ["301", "301 permanent"],
      ["302", "302 temporary"],
      ["308", "308 permanent (keeps method)"],
    ]),
    bool("keepPath", "Keep the path and query string", true),
    bool("alsoHttps", "Also answer on HTTPS for the old domain (needs a certificate)", false),
    txt("certPath", "Old domain certificate", "/etc/letsencrypt/live/old-site.com/fullchain.pem"),
    txt("keyPath", "Old domain key", "/etc/letsencrypt/live/old-site.com/privkey.pem"),
  ],
  run(c) {
    const from = domainOpt(c, "fromDomains", "old-site.com");
    const to = domainOpt(c, "toDomain", "new-site.com");
    if (to.includes(" ")) fail("Enter one new domain.");
    const dest = `${c.o.str("scheme", "https")}://${to}${c.o.bool("keepPath", true) ? "$request_uri" : ""}`;
    const code = c.o.str("code", "301") ?? "301";
    const nodes = scaffold(c, {
      noServer: true,
      http(h) {
        h.sub("server", [], "s", (s) => {
          listenBlock(s, { port: 80, ipv6: true });
          s.d("server_name", ...from.split(/\s+/));
          s.d("return", code, dest);
        });
        if (c.o.bool("alsoHttps"))
          h.sub("server", [], "s", (s) => {
            listenBlock(s, { port: 443, ssl: true, http2: true, ipv6: true });
            s.d("server_name", ...from.split(/\s+/));
            s.d("ssl_certificate", pathOpt(c, "certPath", ""));
            s.d("ssl_certificate_key", pathOpt(c, "keyPath", ""));
            s.d("return", code, dest);
          });
      },
    });
    return emitConfig(c, nodes, "domain-redirect.conf");
  },
});

// ------------------------------------------------------------------------------------------------ path routing
genTool({
  slug: "nginx-path-routing-generator",
  name: "Path Routing Generator",
  group: G,
  basic: ["domain", "routes", "fallback"],
  options: [
    txt("domain", "Domain", "example.com"),
    area(
      "routes",
      "Routes (match path backend [strip])",
      "prefix /api/ http://127.0.0.1:4000 strip\nexact /health http://127.0.0.1:4000\nregex ^/v[0-9]+/ http://127.0.0.1:5000\nprefix /admin/ http://127.0.0.1:6000",
      {
        required: true,
        rows: 7,
        help: "match = prefix | exact | priority (^~) | regex | iregex. 'strip' removes the prefix (prefix and priority only).",
      },
    ),
    txt("fallback", "Everything else goes to (URL or empty for 404)", "http://127.0.0.1:3000"),
    bool("websocketAll", "WebSocket headers on every route", false),
    bool("forwardHeaders", "Forward client IP and protocol", true),
  ],
  examples: [
    {
      label: "Micro-frontends",
      options: {
        routes: "prefix /shop/ http://127.0.0.1:4001 strip\nprefix /blog/ http://127.0.0.1:4002 strip",
        fallback: "http://127.0.0.1:4000",
      },
    },
  ],
  run(c) {
    const MOD = { prefix: "", exact: "=", priority: "^~", regex: "~", iregex: "~*" } as const;
    const routes = lines(c.o.str("routes", "") ?? "").map((l) => {
      const [m, path, backend, flag] = l.split(/\s+/);
      safeArg(l, "Route");
      if (!(m in MOD)) fail(`Unknown match type "${m}" (prefix, exact, priority, regex, iregex).`);
      if (!/^https?:\/\//.test(backend ?? "")) fail(`Route ${path} needs a backend URL.`);
      return { m: m as keyof typeof MOD, path, backend, strip: flag === "strip" };
    });
    if (!routes.length) fail("Add at least one route.");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (c.o.bool("websocketAll")) websocketMap(h);
      },
      server(s) {
        const order = [...routes].sort((a, b) => Number(a.m === "exact" ? 0 : 1) - Number(b.m === "exact" ? 0 : 1));
        for (const r of order) {
          const mod = MOD[r.m];
          s.sub("location", [...(mod ? [mod] : []), r.path], "l", (l) =>
            proxyBody(l, {
              pass: r.strip && (r.m === "prefix" || r.m === "priority") ? r.backend.replace(/\/+$/, "") + "/" : r.backend,
              websocket: c.o.bool("websocketAll"),
              forwarded: c.o.bool("forwardHeaders", true),
            }),
          );
        }
        const fb = (c.o.str("fallback", "") ?? "").trim();
        s.sub("location", ["/"], "l", (l) => {
          if (fb)
            proxyBody(l, {
              pass: safeArg(fb, "Fallback"),
              websocket: c.o.bool("websocketAll"),
              forwarded: c.o.bool("forwardHeaders", true),
            });
          else l.d("return", 404);
        });
      },
    });
    return emitConfig(c, nodes, "routing.conf");
  },
});

// ------------------------------------------------------------------------------------------------ failover
genTool({
  slug: "nginx-upstream-failover-generator",
  name: "Upstream Failover Generator",
  group: G,
  basic: ["domain", "primary", "backup", "lastResort"],
  options: [
    txt("domain", "Domain", "app.example.com"),
    area("primary", "Primary servers", "10.0.0.11:8080\n10.0.0.12:8080", { required: true, rows: 3 }),
    area("backup", "Backup servers (used only when all primaries fail)", "10.0.1.11:8080", { required: false, rows: 3 }),
    num("maxFails", "Failures before a server is marked down", 2, 1, 50),
    txt("failTimeout", "Time a server stays down (fail_timeout)", "20s"),
    txt("connectTimeout", "Connect timeout", "2s"),
    txt("nextUpstream", "Retry on", "error timeout invalid_header http_500 http_502 http_503 http_504"),
    num("nextTries", "Servers to try per request", 3, 1, 20),
    sel("lastResort", "When everything is down", "page", [
      ["page", "Show a static maintenance page"],
      ["cache", "Serve stale cached responses (proxy_cache_use_stale)"],
      ["none", "Return the error"],
    ]),
    txt("fallbackRoot", "Static fallback folder", "/var/www/fallback"),
  ],
  examples: [{ label: "Stale cache as last resort", options: { lastResort: "cache" } }],
  run(c) {
    const fail1 = intOpt(c, "maxFails", 2, 1, 50);
    const ft = c.o.str("failTimeout", "20s") ?? "20s";
    const primary = parseServers(c.o.str("primary", "") ?? "", { maxFails: fail1, failTimeout: ft });
    const backup = parseServers(c.o.str("backup", "") ?? "", { maxFails: fail1, failTimeout: ft, backup: true });
    if (!primary.length) fail("Add at least one primary server.");
    const last = c.o.str("lastResort", "page");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        upstreamBlock(h, { name: "app", servers: [...primary, ...backup] as UpstreamServer[], keepalive: 16, zone: "app" });
        if (last === "cache") cacheZone(h, { path: "/var/cache/nginx/failover", name: "failover", maxSize: "500m", inactive: "24h" });
      },
      server(s) {
        s.sub("location", ["/"], "l", (l) => {
          proxyBody(l, {
            pass: "http://app",
            keepalive: true,
            connectTimeout: c.o.str("connectTimeout", "2s") ?? "2s",
            nextUpstream: c.o.str("nextUpstream") ?? undefined,
            nextTries: intOpt(c, "nextTries", 3, 1, 20),
          });
          l.d("proxy_next_upstream_timeout", "10s");
          if (last === "cache") {
            l.d("proxy_cache", "failover");
            l.d("proxy_cache_valid", 200, "1m");
            l.d("proxy_cache_use_stale", "error", "timeout", "updating", "http_500", "http_502", "http_503", "http_504");
          }
          if (last === "page") l.d("proxy_intercept_errors", "on");
        });
        if (last === "page") {
          s.d("error_page", 502, 503, 504, "@fallback");
          s.sub("location", ["@fallback"], "l", (l) => {
            l.d("root", pathOpt(c, "fallbackRoot", "/var/www/fallback"));
            l.d("rewrite", "^", "/index.html", "break");
            l.d("add_header", "Retry-After", 30, "always");
          });
        }
      },
    });
    return emitConfig(c, nodes, "failover.conf");
  },
});

// ------------------------------------------------------------------------------------------------ maintenance mode
genTool({
  slug: "nginx-maintenance-mode-generator",
  name: "Maintenance Mode Generator",
  group: G,
  basic: ["domain", "mode", "allowIps"],
  options: [
    txt("domain", "Domain", "example.com"),
    sel("mode", "Trigger", "flag", [
      ["flag", "On when a flag file exists (touch /var/www/maintenance.on)"],
      ["always", "Always on"],
    ]),
    txt("flagFile", "Flag file", "/var/www/maintenance.on"),
    area("allowIps", "IPs that still see the real site", "203.0.113.10\n10.0.0.0/8", { required: false, rows: 3 }),
    sel("kind", "Response", "html", [
      ["html", "HTML page"],
      ["json", "JSON (for APIs)"],
      ["both", "HTML for browsers, JSON for API clients"],
    ]),
    num("retryAfter", "Retry-After (seconds)", 3600, 0, 604800),
    txt("pageRoot", "Maintenance page folder", "/var/www/maintenance"),
    txt("healthPath", "Health check path that stays up", "/healthz"),
    txt("backend", "Backend URL", "http://127.0.0.1:3000"),
    bool("noCache", "Tell browsers and CDNs not to cache the page", true),
  ],
  examples: [{ label: "Always on, JSON API", options: { mode: "always", kind: "json" } }],
  run(c) {
    const allow = lines(c.o.str("allowIps", ""));
    const flag = pathOpt(c, "flagFile", "/var/www/maintenance.on");
    const kind = c.o.str("kind", "html");
    const health = pathOpt(c, "healthPath", "/healthz");
    const retry = intOpt(c, "retryAfter", 3600, 0, 604800);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        h.sub("geo", ["$maint_bypass"], "free", (g) => {
          g.entry("default", 0);
          for (const ip of allow) g.entry(safeArg(ip, "IP"), 1);
        });
        if (kind === "both")
          h.sub("map", ["$http_accept", "$maint_json"], "free", (m) => {
            m.entry("default", 0);
            m.entry("~*application/json", 1);
          });
      },
      server(s) {
        s.d("set", "$maintenance", c.o.str("mode") === "always" ? 1 : 0);
        if (c.o.str("mode") !== "always") s.sub("if", [`(-f ${flag})`], "i", (i) => i.d("set", "$maintenance", 1));
        s.sub("if", ["($maint_bypass", "=", "1)"], "i", (i) => i.d("set", "$maintenance", 0));
        s.sub("location", ["=", health], "l", (l) => {
          l.d("access_log", "off");
          l.d("return", 200, '"ok\\n"');
        });
        s.sub("if", ["($maintenance", "=", "1)"], "i", (i) => i.d("return", 503));
        s.d("error_page", 503, "@maintenance");
        s.sub("location", ["@maintenance"], "l", (l) => {
          if (retry) l.d("add_header", "Retry-After", retry, "always");
          if (c.o.bool("noCache", true)) l.d("add_header", "Cache-Control", '"no-store"', "always");
          if (kind === "json") {
            l.d("default_type", "application/json");
            l.d("return", 503, '\'{"status":"maintenance","message":"We are performing scheduled maintenance. Please try again later."}\'');
          } else if (kind === "both") {
            l.sub("if", ["($maint_json", "=", "1)"], "i", (i) => {
              i.d("add_header", "Content-Type", "application/json", "always");
              i.d("return", 503, '\'{"status":"maintenance"}\'');
            });
            l.d("root", pathOpt(c, "pageRoot", "/var/www/maintenance"));
            l.d("rewrite", "^", "/index.html", "break");
          } else {
            l.d("root", pathOpt(c, "pageRoot", "/var/www/maintenance"));
            l.d("rewrite", "^", "/index.html", "break");
          }
        });
        s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: backendUrl(c) }));
      },
    });
    return emitConfig(c, nodes, "maintenance.conf");
  },
});
