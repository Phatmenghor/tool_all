import { expect } from "vitest";
import { TOOLS } from "..";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "nginx-tools";
async function nginx(slug: string, options: Record<string, unknown>): Promise<string> {
  const defaults = TOOLS.find((tool) => tool.slug === slug)!
    .options.filter((option) => option.default !== undefined)
    .map((option) => [option.name, option.default]);
  return run(category, slug, { ...Object.fromEntries(defaults), ...options });
}

const fixtures = [
  [
    "nginx-proxy-cache-generator",
    { zoneName: "fixture", cachePath: "/srv/cache", validity: "200 7m\n404 1m", minUses: 3 },
    ["proxy_cache fixture;", "proxy_cache_valid 200 7m;", "proxy_cache_valid 404 1m;", "proxy_cache_min_uses 3;"],
  ],
  [
    "nginx-browser-cache-generator",
    { style: "map", html: "5m", assets: "7d", images: "30d", immutable: false },
    ["map $sent_http_content_type $expires {", "text/html 5m;", "text/css 7d;", "~image/ 30d;", "expires $expires;"],
  ],
  [
    "nginx-static-file-cache-generator",
    { root: "/srv/fixture", openFiles: 321, openInactive: "41s", openValid: "57s", assetAge: "7d" },
    ["root /srv/fixture;", "open_file_cache max=321 inactive=41s;", "open_file_cache_valid 57s;", "expires 7d;"],
  ],
  [
    "nginx-proxy-buffer-generator",
    { profile: "default", bufferSize: "12k", buffers: "8 24k", busy: "48k", maxTemp: "0" },
    [
      "proxy_buffering on;",
      "proxy_buffer_size 12k;",
      "proxy_buffers 8 24k;",
      "proxy_busy_buffers_size 48k;",
      "proxy_max_temp_file_size 0;",
    ],
  ],
  [
    "nginx-react-nginx-generator",
    { root: "/srv/react-fixture", publicPath: "/shop/", api: "" },
    ["root /srv/react-fixture;", "location /shop/ {", "try_files $uri $uri/ /shop/index.html;"],
  ],
  [
    "nginx-angular-nginx-generator",
    { root: "/srv/angular-fixture", locales: "en km", api: "" },
    ["root /srv/angular-fixture;", "try_files $uri $uri/ /en/index.html;", "try_files $uri $uri/ /km/index.html;", "return 302 /en/;"],
  ],
  [
    "nginx-vuejs-nginx-generator",
    { root: "/srv/vue-fixture", base: "/portal/", history: "history", api: "" },
    ["root /srv/vue-fixture;", "try_files $uri $uri/ /portal/index.html;"],
  ],
  [
    "nginx-spring-boot-nginx-generator",
    { backend: "http://127.0.0.1:7111", contextPath: "/shop", keepalive: false, staticRoot: "/srv/assets" },
    ["location ^~ /shop/actuator {", "alias /srv/assets/;", "proxy_pass http://127.0.0.1:7111;"],
  ],
  [
    "nginx-python-nginx-generator",
    { mode: "uwsgi", address: "unix:/run/fixture.sock", staticRoot: "/srv/assets", readTimeout: "23s" },
    ["server unix:/run/fixture.sock;", "alias /srv/assets/;", "include uwsgi_params;", "uwsgi_pass python_app;", "uwsgi_read_timeout 23s;"],
  ],
  [
    "nginx-wordpress-nginx-generator",
    { root: "/srv/wordpress-fixture", socket: "unix:/run/fixture.sock", maxBody: "31m", cache: false },
    [
      "root /srv/wordpress-fixture;",
      "client_max_body_size 31m;",
      "fastcgi_pass unix:/run/fixture.sock;",
      "location = /xmlrpc.php {",
      "try_files $uri $uri/ /index.php?$args;",
    ],
  ],
] as const;

for (const [slug, options, expected] of fixtures) {
  kat(category, slug, "Hand-written Nginx configuration directives and fixture operands", async () => {
    const output = await nginx(slug, options);
    expect(output.split("\n").map((line: string) => line.trim())).toEqual(expect.arrayContaining([...expected]));
  });
}

kat(category, "nginx-worker-process-calculator", "Hand-computed socket counts and power-of-two capacity per worker", async () => {
  const result = await nginx("nginx-worker-process-calculator", { cores: 4, ramGb: 4, clients: 3000, workload: "proxy" });
  // 6000 connections divided among 4 workers gives 1500 per worker, rounded to 2048.
  expect(result.split("\n").map((line) => line.trim())).toEqual(
    expect.arrayContaining(["worker_processes auto;", "worker_connections 2048;", "worker_rlimit_nofile 4096;"]),
  );
  expect(result).toContain("4096 simultaneous clients");
});

kat(category, "nginx-location-matching-tester", "Nginx exact, high-priority prefix and regex location precedence", async () => {
  const output = await nginx("nginx-location-matching-tester", {
    config: "location / {}\nlocation ^~ /assets/ {}\nlocation ~ \\.png$ {}\nlocation = /assets/logo.png {}",
    uris: "/assets/logo.png\n/assets/other.png\n/logo.png\n/other",
    explain: false,
  });
  expect(output).toContain("/assets/logo.png\n  -> location = /assets/logo.png");
  expect(output).toContain("/assets/other.png\n  -> location ^~ /assets/");
  expect(output).toContain("/logo.png\n  -> location ~ \\.png$");
  expect(output).toContain("/other\n  -> location / ");
});

kat(category, "nginx-rewrite-rule-tester", "Hand-substituted captures and original query string on rewrite", async () => {
  const output = await nginx("nginx-rewrite-rule-tester", {
    config: "rewrite ^/old/(.*)$ /new/$1 permanent;\nrewrite ^/item/(.*)$ /new/$1?mode=short break;",
    uris: "/old/demo?lang=km\n/item/film?id=7\n/other",
  });
  expect(output).toContain("/old/demo?lang=km\n  -> /new/demo?lang=km  (HTTP 301 redirect)");
  expect(output).toContain("/item/film?id=7\n  -> /new/film?mode=short&id=7  (internal)");
  expect(output).toContain("/other\n  -> /other");
});

kat(category, "nginx-regex-tester", "Hand-derived numbered and named matches for a case-insensitive pattern", async () => {
  const output = await nginx("nginx-regex-tester", {
    pattern: "^/user/(?<id>[0-9]+)/([a-z]+)$",
    samples: "/USER/42/X\n/user/none/edit",
    caseInsensitive: true,
    showUsage: false,
  });
  expect(output.trim().split("\n")).toEqual([
    "Pattern: ~* ^/user/(?<id>[0-9]+)/([a-z]+)$",
    "",
    "MATCH     /USER/42/X",
    '  $1 = "42"',
    '  $2 = "X"',
    '  $id = "42"',
    "NO MATCH  /user/none/edit",
  ]);
});
