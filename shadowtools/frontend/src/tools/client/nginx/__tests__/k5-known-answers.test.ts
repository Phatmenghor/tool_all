import { expect, it } from "vitest";
import { NGINX_ENGINES, TOOLS } from "..";
import { TextOut } from "../../shared/report";

async function run(slug: string, changes: Record<string, unknown>) {
  const tool = TOOLS.find((candidate) => candidate.slug === slug);
  const options = Object.fromEntries(
    tool?.options.filter((field) => field.default !== undefined).map((field) => [field.name, field.default]) ?? [],
  );
  const result = await NGINX_ENGINES[slug]({ text: "", options: { ...options, ...changes } });
  expect(result).toBeInstanceOf(TextOut);
  return result as TextOut;
}

it.each([
  ["nginx-config-generator", { domain: "docs.test", mode: "static", root: "/srv/docs" }, ["server_name docs.test;", "root /srv/docs;"]],
  [
    "nginx-server-block-generator",
    { domain: "orders.test", mode: "static", root: "/srv/orders" },
    ["server_name orders.test;", "root /srv/orders;"],
  ],
  [
    "nginx-location-block-generator",
    { path: "/health", match: "exact", purpose: "proxy", target: "http://127.0.0.1:5007" },
    ["location = /health {", "proxy_pass http://127.0.0.1:5007;"],
  ],
  [
    "nginx-upstream-block-generator",
    { name: "payments", method: "least_conn", servers: "127.0.0.1:8001" },
    ["upstream payments {", "least_conn;", /server 127\.0\.0\.1:8001\b/],
  ],
  ["nginx-reverse-proxy-generator", { backend: "http://127.0.0.1:6060" }, ["proxy_pass http://127.0.0.1:6060;"]],
  [
    "nginx-load-balancer-generator",
    { servers: "127.0.0.1:9002\n127.0.0.1:9003", method: "ip_hash" },
    ["ip_hash;", /server 127\.0\.0\.1:9002\b/, /server 127\.0\.0\.1:9003\b/],
  ],
  [
    "nginx-websocket-proxy-generator",
    { domain: "updates.test", readTimeout: "90s" },
    ["server_name updates.test;", "proxy_read_timeout 90s;", "proxy_set_header Upgrade $http_upgrade;"],
  ],
  ["nginx-tcp-proxy-generator", { port: 6543, servers: "127.0.0.1:5432" }, ["listen 6543;", /server 127\.0\.0\.1:5432\b/]],
  [
    "nginx-udp-proxy-generator",
    { preset: "custom", port: 5353, alsoTcp: false, servers: "127.0.0.1:53" },
    [/listen 5353 udp\b/, /server 127\.0\.0\.1:53\b/],
  ],
  [
    "nginx-grpc-proxy-generator",
    { backend: "rpc.test:7000", backendTls: true, services: "/shop.Orders/" },
    ["location /shop.Orders/ {", "grpc_pass grpcs://grpc_backend;", /server rpc\.test:7000\b/],
  ],
  ["nginx-url-rewrite-generator", { rules: "^/v1/(.*)$ /v2/$1 permanent", testHint: false }, [/rewrite .*\/v1\/.* \/v2\/\$1 permanent;/]],
  ["nginx-http-to-https-redirect-generator", { code: "308", httpsPort: 8443 }, [/return 308 https:\/\/[^\s]+:8443\$request_uri;/]],
  [
    "nginx-domain-redirect-generator",
    { fromDomains: "legacy.test", toDomain: "new.test", code: "308" },
    ["server_name legacy.test;", "return 308 https://new.test$request_uri;"],
  ],
  [
    "nginx-path-routing-generator",
    { routes: "prefix /store/ http://127.0.0.1:4600 strip", fallback: "" },
    ["location /store/ {", "proxy_pass http://127.0.0.1:4600/;"],
  ],
  [
    "nginx-upstream-failover-generator",
    { primary: "127.0.0.1:8089", backup: "127.0.0.1:8090" },
    [/server 127\.0\.0\.1:8089\b/, /server 127\.0\.0\.1:8090[^;]*\bbackup\b/],
  ],
  [
    "nginx-maintenance-mode-generator",
    { healthPath: "/ready", retryAfter: 120 },
    ["location = /ready {", /add_header Retry-After ["']?120/],
  ],
  [
    "nginx-hsts-generator",
    { maxAge: 86400, subdomains: false, preload: false },
    [/add_header Strict-Transport-Security ["']max-age=86400["'] always;/],
  ],
  ["nginx-connection-limit-generator", { perIp: 7 }, [/limit_conn \w+ 7;/]],
  ["nginx-ip-allow-deny-generator", { allow: "192.0.2.0/24", deny: "198.51.100.3" }, ["allow 192.0.2.0/24;", "deny 198.51.100.3;"]],
  ["nginx-request-size-limit-generator", { maxBody: "4m", bodyTimeout: "23s" }, ["client_body_timeout 23s;"]],
  ["nginx-server-version-hiding-generator", { serverTokens: "off" }, ["server_tokens off;"]],
  ["nginx-mutual-tls-config-generator", { verify: "on", depth: 3 }, ["ssl_verify_client on;", "ssl_verify_depth 3;"]],
  ["nginx-proxy-cache-generator", { zoneName: "cache_zone", minUses: 3 }, [/keys_zone=cache_zone:/, "proxy_cache_min_uses 3;"]],
  ["nginx-browser-cache-generator", { images: "17d", style: "locations" }, ["expires 17d;"]],
  ["nginx-static-file-cache-generator", { openFiles: 777, openMinUses: 4 }, [/open_file_cache max=777\b/, "open_file_cache_min_uses 4;"]],
  ["nginx-gzip-compression-generator", { level: 8, minLength: 511 }, ["gzip_comp_level 8;", "gzip_min_length 511;"]],
  ["nginx-brotli-compression-generator", { mod_brotli: true, level: 6 }, ["brotli on;", "brotli_comp_level 6;"]],
  ["nginx-proxy-buffer-generator", { profile: "default", requestBuffering: false }, ["proxy_request_buffering off;"]],
  ["nginx-keepalive-config-generator", { clientRequests: 19, upstreamConnections: 12 }, ["keepalive_requests 19;", "keepalive 12;"]],
  ["nginx-http-2-config-generator", { streams: 41, nginxVersion: "1.28" }, ["http2 on;", "http2_max_concurrent_streams 41;"]],
  ["nginx-http-3-config-generator", { streams: 17, nginxVersion: "1.28" }, ["http3_max_concurrent_streams 17;", /listen .*443 quic\b/]],
  ["nginx-static-website-config-generator", { root: "/srv/library", custom404: true }, ["root /srv/library;", "error_page 404 /404.html;"]],
  ["nginx-spa-config-generator", { root: "/srv/game", fallback: "/app.html" }, ["root /srv/game;", "try_files $uri $uri/ /app.html;"]],
  ["nginx-react-nginx-generator", { root: "/srv/react" }, ["root /srv/react;", "try_files $uri $uri/ /index.html;"]],
  ["nginx-angular-nginx-generator", { root: "/srv/angular" }, ["root /srv/angular;", "try_files $uri $uri/ /index.html;"]],
  ["nginx-vuejs-nginx-generator", { root: "/srv/vue" }, ["root /srv/vue;", "try_files $uri $uri/ /index.html;"]],
  ["nginx-nextjs-nginx-generator", { backend: "http://127.0.0.1:3333" }, ["proxy_pass http://127.0.0.1:3333;"]],
  ["nginx-spring-boot-nginx-generator", { backend: "http://127.0.0.1:9094", keepalive: 0 }, ["proxy_pass http://127.0.0.1:9094;"]],
  ["nginx-nodejs-nginx-generator", { staticRoot: "/srv/node/public" }, [/\b(?:root|alias) \/srv\/node\/public\/?;/]],
  ["nginx-php-nginx-generator", { socket: "unix:/run/site-fpm.sock" }, ["fastcgi_pass unix:/run/site-fpm.sock;"]],
  ["nginx-python-nginx-generator", { address: "127.0.0.1:8100" }, ["proxy_pass http://python_app;", /server 127\.0\.0\.1:8100\b/]],
  ["nginx-wordpress-nginx-generator", { socket: "127.0.0.1:9100", root: "/srv/wp" }, ["fastcgi_pass 127.0.0.1:9100;", "root /srv/wp;"]],
  [
    "nginx-postgresql-tcp-proxy-generator",
    { port: 15555, servers: "127.0.0.1:5432" },
    ["listen 15555 so_keepalive=on;", /server 127\.0\.0\.1:5432\b/],
  ],
  ["nginx-docker-nginx-generator", { tag: "1.27-alpine" }, [/FROM \S+:1\.27-alpine/]],
  [
    "nginx-docker-compose-nginx-generator",
    { appImage: "registry.example.test/app:2026" },
    [/image: ["']?registry\.example\.test\/app:2026/],
  ],
] as const)("%s emits the requested directives and operand values", async (slug, options, expected) => {
  const { text } = await run(slug, options);
  for (const part of expected) {
    if (typeof part === "string") expect(text).toContain(part);
    else expect(text).toMatch(part);
  }
});

it("nginx-url-redirect-generator preserves incoming query strings in exact and wildcard locations", async () => {
  const options = { redirects: "/before /after 308\n/old/* /new/$1 307", style: "location" };
  const kept = await run("nginx-url-redirect-generator", { ...options, keepQuery: true });
  expect(kept.text).toContain("return 308 /after$is_args$args;");
  expect(kept.text).toContain("return 307 /new/$1$is_args$args;");
  const dropped = await run("nginx-url-redirect-generator", { ...options, keepQuery: false });
  expect(dropped.text).toContain("return 308 /after;");
  expect(dropped.text).toContain("return 307 /new/$1;");
});

it("nginx-config-formatter uses the requested indentation and removes comments", async () => {
  const output = await run("nginx-config-formatter", {
    config: "server{# comment\nlisten 8080;location /{return 204;}}",
    indent: "2",
    keepComments: false,
  });
  expect(output.text).toBe("server {\n  listen 8080;\n  location / {\n    return 204;\n  }\n}\n");
});

it("nginx-config-minifier retains a quoted semicolon and removes layout", async () => {
  const output = await run("nginx-config-minifier", { config: 'server {\n # comment\n return 200 "a; b";\n}' });
  expect(output.text.trim()).toBe('server{return 200 "a; b";}');
});

it("nginx-config-validator reports an unclosed block", async () => {
  const output = await run("nginx-config-validator", { config: "server { listen 8080;" });
  expect(output.meta).toMatchObject({ valid: false, errors: 1 });
});

it("nginx-worker-process-calculator accounts for proxy connection pairs", async () => {
  const output = await run("nginx-worker-process-calculator", { cores: 2, clients: 1000, workload: "proxy" });
  expect(output.meta).toMatchObject({ workerProcesses: 2, workerConnections: 1024, maxClients: 1024, workerRlimitNofile: 2048 });
});

it("nginx-worker-connection-calculator includes headroom and idle upstream connections", async () => {
  const output = await run("nginx-worker-connection-calculator", {
    workers: 4,
    clients: 1000,
    mode: "proxy-keepalive",
    upstreamKeepalive: 8,
    headroom: 20,
    sysctl: false,
  });
  // 1000 clients * 2 sockets * 1.2, plus 32 idle sockets, divided across 4 workers.
  expect(output.meta).toMatchObject({ workerConnections: 608, workerRlimitNofile: 1216 });
});
