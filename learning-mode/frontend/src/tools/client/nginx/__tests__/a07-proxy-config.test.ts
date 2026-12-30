import { expect } from "vitest";
import { TOOLS } from "..";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "nginx-tools";
const nginx = (slug: string, options: Record<string, unknown>) => {
  const defaults = TOOLS.find((tool) => tool.slug === slug)!
    .options.filter((option) => option.default !== undefined)
    .map((option) => [option.name, option.default]);
  return run(category, slug, { ...Object.fromEntries(defaults), ...options });
};

const backend = "http://127.0.0.1:5222";
const domain = "fixture.example.invalid";

// The expected lines are standalone directives drawn from the HTTP and stream module
// syntax, with operands calculated from the case inputs.
const configurations = [
  [
    "nginx-config-generator",
    { domain, mode: "proxy", backend, gzip: false, tls: false },
    [`server_name ${domain};`, `proxy_pass ${backend};`, "proxy_http_version 1.1;"],
  ],
  [
    "nginx-virtual-host-generator",
    { sites: `static.example.invalid static /srv/static\n${domain} proxy ${backend}`, tls: false, wwwRedirect: false },
    ["server_name static.example.invalid;", "root /srv/static;", `server_name ${domain};`, `proxy_pass ${backend};`],
  ],
  [
    "nginx-environment-config-generator",
    { domain, environment: "staging", backend, tls: false },
    [`proxy_pass ${backend};`, 'add_header X-Robots-Tag "noindex, nofollow" always;', "expires 1h;"],
  ],
  [
    "nginx-reverse-proxy-generator",
    { domain, backend, path: "/api/", stripPath: true, buffering: false, readTimeout: "39s" },
    ["location /api/ {", `proxy_pass ${backend}/;`, "proxy_buffering off;", "proxy_read_timeout 39s;"],
  ],
  [
    "nginx-load-balancer-generator",
    { domain, servers: "127.0.0.1:5222 weight=3\n127.0.0.1:5223", method: "least_conn", maxFails: 2, failTimeout: "17s", keepalive: 11 },
    [
      "upstream backend {",
      "least_conn;",
      /^server 127\.0\.0\.1:5222 (?=[^;]*weight=3)(?=[^;]*max_fails=2)(?=[^;]*fail_timeout=17s)[^;]*;$/,
      "keepalive 11;",
      "proxy_pass http://backend;",
    ],
  ],
  [
    "nginx-api-gateway-generator",
    { domain, routes: `/v2/ ${backend} strip`, rate: "4r/s", burst: 7, authRequest: true },
    [
      "location /v2/ {",
      `proxy_pass ${backend}/;`,
      "limit_req_zone $binary_remote_addr zone=api:10m rate=4r/s;",
      "limit_req zone=api burst=7 nodelay;",
      "auth_request /_auth;",
    ],
  ],
  [
    "nginx-tcp-proxy-generator",
    { port: 5444, servers: "127.0.0.1:5222", allow: "192.0.2.0/24", proxyTimeout: "17s", proxyProtocol: true },
    ["listen 5444;", "proxy_pass tcp_backend;", "proxy_timeout 17s;", "proxy_protocol on;", "allow 192.0.2.0/24;", "deny all;"],
  ],
  [
    "nginx-udp-proxy-generator",
    { preset: "dns", port: 5353, servers: "127.0.0.1:1053", responses: 1, alsoTcp: true },
    ["listen 5353 udp reuseport;", "listen 5353;", "server 127.0.0.1:1053;", "proxy_pass udp_backend;", "proxy_responses 1;"],
  ],
  [
    "nginx-grpc-proxy-generator",
    { domain, backend: "127.0.0.1:5222", services: "/my.Service/", readTimeout: "66s", backendTls: false },
    ["location /my.Service/ {", "grpc_pass grpc://grpc_backend;", "server 127.0.0.1:5222;", "grpc_read_timeout 66s;"],
  ],
  ["nginx-url-rewrite-generator", { domain, rules: "^/a/(.*)$ /b/$1 last", testHint: false }, ["rewrite ^/a/(.*)$ /b/$1 last;"]],
  [
    "nginx-url-redirect-generator",
    { domain, redirects: "/old /new 307", keepQuery: true, style: "location" },
    ["location = /old {", "return 307 /new$is_args$args;"],
  ],
  [
    "nginx-http-to-https-redirect-generator",
    { domain, httpsPort: 8443, code: "308", includeHttps: false, acme: true },
    ["return 308 https://$host:8443$request_uri;", "location /.well-known/acme-challenge/ {"],
  ],
  [
    "nginx-upstream-failover-generator",
    { domain, primary: "127.0.0.1:5222", backup: "127.0.0.1:5223", failTimeout: "13s", maxFails: 4, nextTries: 2 },
    [/^server 127\.0\.0\.1:5223 (?=[^;]*backup)(?=[^;]*max_fails=4)(?=[^;]*fail_timeout=13s)[^;]*;$/, "proxy_next_upstream_tries 2;"],
  ],
  [
    "nginx-maintenance-mode-generator",
    { domain, mode: "always", kind: "json", retryAfter: 123, healthPath: "/ready" },
    ["set $maintenance 1;", "return 503;", "location = /ready {", "add_header Retry-After 123 always;", "default_type application/json;"],
  ],
  [
    "nginx-brotli-compression-generator",
    { level: 6, minLength: 700, static: true, fallbackGzip: false, mod_brotli: true },
    ["brotli on;", "brotli_comp_level 6;", "brotli_min_length 700;", "brotli_static on;"],
  ],
  [
    "nginx-timeout-config-generator",
    { profile: "custom", connectTimeout: "7s", readTimeout: "83s", clientBody: "31s", nextTimeout: "14s" },
    ["proxy_connect_timeout 7s;", "proxy_read_timeout 83s;", "client_body_timeout 31s;", "proxy_next_upstream_timeout 14s;"],
  ],
  [
    "nginx-keepalive-config-generator",
    { servers: "127.0.0.1:5222", clientTimeout: "21s", clientRequests: 121, upstreamConnections: 7 },
    ["keepalive_timeout 21s;", "keepalive_requests 121;", "keepalive 7;", "server 127.0.0.1:5222;"],
  ],
  [
    "nginx-file-upload-config-generator",
    { path: "/media/", maxSize: "35m", stream: true, methods: true, backend },
    ["location /media/ {", "client_max_body_size 35m;", "proxy_request_buffering off;", "limit_except POST PUT {"],
  ],
  [
    "nginx-http-2-config-generator",
    { nginxVersion: "1.28", streams: 42, recvBuffer: "32k" },
    ["http2 on;", "http2_max_concurrent_streams 42;", "http2_recv_buffer_size 32k;"],
  ],
  [
    "nginx-http-3-config-generator",
    { nginxVersion: "1.28", streams: 44, altSvcAge: "3600", retry: true, earlyData: false },
    [
      "listen 443 quic reuseport;",
      "http3 on;",
      "http3_max_concurrent_streams 44;",
      "quic_retry on;",
      "add_header Alt-Svc 'h3=\":443\"; ma=3600' always;",
    ],
  ],
] as const;

for (const [slug, options, expected] of configurations) {
  kat(category, slug, "Hand-written Nginx directives for explicit fixture settings", async () => {
    const output: string = await nginx(slug, options);
    const lines = output.split("\n").map((line) => line.trim());
    for (const line of expected) {
      if (typeof line === "string") expect(lines).toContain(line);
      else expect(lines).toEqual(expect.arrayContaining([expect.stringMatching(line)]));
    }
  });
}

kat(category, "nginx-config-validator", "Nginx block grammar and missing semicolon before closing brace", async () => {
  const valid = await nginx("nginx-config-validator", { config: "server { listen 8080; }", context: "h", reportFormat: "json" });
  const invalid = await nginx("nginx-config-validator", { config: "server { listen 8080 }", context: "h", reportFormat: "json" });
  expect(JSON.parse(valid)).toMatchObject({ summary: { valid: true, errors: 0 } });
  expect(JSON.parse(invalid)).toMatchObject({ summary: { valid: false, errors: 1 } });
});

kat(category, "nginx-config-comparison", "Hand-diffed directive operands and added root", async () => {
  const output = await nginx("nginx-config-comparison", {
    configA: "server { listen 8080; keepalive_timeout 13s; }",
    configB: "server { listen 8080; keepalive_timeout 17s; root /srv/fixture; }",
    reportFormat: "json",
  });
  expect(JSON.parse(output)).toMatchObject({
    summary: { added: 1, removed: 0, changed: 1 },
    changes: expect.arrayContaining([
      expect.objectContaining({ kind: "changed", before: "13s", after: "17s" }),
      expect.objectContaining({ kind: "added", after: "/srv/fixture" }),
    ]),
  });
});

kat(category, "nginx-directive-reference", "Official proxy_pass contexts and HTTP proxy module", async () => {
  // https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass
  const output = JSON.parse(await nginx("nginx-directive-reference", { query: "proxy_pass", module: "proxy", format: "json" }));
  expect(output).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "proxy_pass",
        contexts: expect.arrayContaining(["location", "if in location", "limit_except"]),
      }),
    ]),
  );
});
