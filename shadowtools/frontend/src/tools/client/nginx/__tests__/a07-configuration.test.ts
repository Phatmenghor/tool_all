import { expect } from "vitest";
import { NGINX_ENGINES, TOOLS } from "..";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { TextOut } from "../../shared/report";

const category = "nginx-tools";
async function generate(slug: string, options: Record<string, unknown>) {
  const defaults = TOOLS.find((entry) => entry.slug === slug)!
    .options.filter((field) => field.default !== undefined)
    .map((field) => [field.name, field.default]);
  return await run(category, slug, { ...Object.fromEntries(defaults), ...options });
}

const directives = [
  [
    "nginx-server-block-generator",
    { domain: "files.example.test", mode: "static", root: "/srv/files" },
    ["server_name files.example.test;", "root /srv/files;"],
  ],
  [
    "nginx-location-block-generator",
    { path: "/ready", match: "exact", purpose: "proxy", target: "http://127.0.0.1:5222" },
    ["location = /ready {", "proxy_pass http://127.0.0.1:5222;"],
  ],
  [
    "nginx-upstream-block-generator",
    { name: "fixture_backend", method: "least_conn", servers: "127.0.0.1:5222 max_fails=2 fail_timeout=15s" },
    ["upstream fixture_backend {", "least_conn;", "server 127.0.0.1:5222 max_fails=2 fail_timeout=15s;"],
  ],
  [
    "nginx-websocket-proxy-generator",
    { domain: "ws.example.test", readTimeout: "67s" },
    ["server_name ws.example.test;", "proxy_read_timeout 67s;", "proxy_set_header Upgrade $http_upgrade;"],
  ],
  [
    "nginx-domain-redirect-generator",
    { fromDomains: "old.example.test", toDomain: "site.example.test", code: "307" },
    ["server_name old.example.test;", "return 307 https://site.example.test$request_uri;"],
  ],
  [
    "nginx-path-routing-generator",
    { routes: "prefix /catalog/ http://127.0.0.1:5222 strip", fallback: "" },
    ["location /catalog/ {", "proxy_pass http://127.0.0.1:5222/;"],
  ],
  ["nginx-request-size-limit-generator", { maxBody: "8m", bodyTimeout: "31s" }, ["client_max_body_size 8m;", "client_body_timeout 31s;"]],
  ["nginx-server-version-hiding-generator", { serverTokens: "off" }, ["server_tokens off;"]],
  ["nginx-gzip-compression-generator", { level: 7, minLength: 900 }, ["gzip on;", "gzip_comp_level 7;", "gzip_min_length 900;"]],
  ["nginx-spa-config-generator", { root: "/srv/demo", fallback: "/shell.html" }, ["root /srv/demo;", "try_files $uri $uri/ /shell.html;"]],
  ["nginx-static-website-config-generator", { root: "/srv/demo", custom404: true }, ["root /srv/demo;", "error_page 404 /404.html;"]],
  ["nginx-nextjs-nginx-generator", { backend: "http://127.0.0.1:4111" }, ["proxy_pass http://127.0.0.1:4111;"]],
  ["nginx-php-nginx-generator", { socket: "unix:/run/demo.sock" }, ["fastcgi_pass unix:/run/demo.sock;"]],
  ["nginx-ip-allow-deny-generator", { allow: "192.0.2.0/24", deny: "198.51.100.42" }, ["allow 192.0.2.0/24;", "deny 198.51.100.42;"]],
] as const;

for (const [slug, options, expected] of directives) {
  kat(category, slug, "Hand-written Nginx directives and operands", async () => {
    const result: string = await generate(slug, options);
    const lines = result.split("\n").map((line) => line.trim());
    for (const line of expected) expect(lines).toContain(line);
  });
}

kat(category, "nginx-config-formatter", "Hand-formatted nested config with quoted values", async () => {
  const input = 'server{listen 8081;location /ready{return 200 "a;b";}}';
  expect(await generate("nginx-config-formatter", { config: input, indent: "2", keepComments: false })).toBe(
    'server {\n  listen 8081;\n  location /ready {\n    return 200 "a;b";\n  }\n}\n',
  );
});

kat(category, "nginx-config-minifier", "Hand-minified config preserving quoted whitespace", async () => {
  const input = 'server {\n # removable\n listen 8081;\n return 200 "a;  b";\n}';
  const result = (await generate("nginx-config-minifier", { config: input })).trim();
  // A single separator space between directives has no effect on Nginx syntax.
  expect(result).toMatch(/^server\{listen 8081; ?return 200 "a;  b";\}$/);
});

kat(category, "nginx-worker-connection-calculator", "Hand-calculated connection and file-descriptor capacity", async () => {
  const slug = "nginx-worker-connection-calculator";
  const output = await NGINX_ENGINES[slug]({
    text: "",
    options: { workers: 3, clients: 1200, mode: "proxy-keepalive", upstreamKeepalive: 4, headroom: 25, sysctl: false },
  });
  expect(output).toBeInstanceOf(TextOut);
  // 1200 proxy clients use 2400 sockets, plus 25% headroom and 12 idle upstream sockets.
  expect((output as TextOut).meta).toMatchObject({ workerConnections: 1004, workerRlimitNofile: 2008 });
});
