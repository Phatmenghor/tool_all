import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { TOOLS } from "..";

const category = "nginx-tools";
const cases: [string, Record<string, unknown>, RegExp[]][] = [
  [
    "security-headers-generator",
    { xFrame: "DENY", referrer: "no-referrer" },
    [/add_header X-Frame-Options "?DENY"? always;/, /add_header Referrer-Policy "?no-referrer"? always;/],
  ],
  [
    "ssl-tls-config-generator",
    { profile: "modern", certPath: "/etc/test/site.pem" },
    [/ssl_protocols TLSv1\.3;/, /ssl_certificate \/etc\/test\/site\.pem;/],
  ],
  [
    "cors-config-generator",
    { origins: "*", credentials: false, maxAge: 719 },
    [/Access-Control-Allow-Origin "?\*"? always;/, /Access-Control-Max-Age 719 always;/],
  ],
  [
    "content-security-policy-generator",
    { reportOnly: true, reportUri: "/audit" },
    [/add_header Content-Security-Policy-Report-Only /, /report-uri \/audit/],
  ],
  ["hsts-generator", { maxAge: "31536000", preload: true }, [/max-age=31536000; includeSubDomains; preload/]],
  [
    "rate-limit-generator",
    { limits: "/catalog 7r/s 13", allowIps: "" },
    [/rate=7r\/s;/, /location \/catalog\s*\{[^}]*limit_req [^;]*burst=13/s],
  ],
  ["connection-limit-generator", { perIp: 9, perServer: 47 }, [/limit_conn perip 9;/, /limit_conn perserver 47;/]],
  [
    "api-endpoint-blocker",
    { paths: "/private/", allowIps: "192.0.2.8", backend: "http://127.0.0.1:8017" },
    [
      /location \^~ \/private\/\s*\{(?=[^}]*allow 192\.0\.2\.8;)(?=[^}]*deny all;)(?![^}]*return )[^}]*proxy_pass http:\/\/127\.0\.0\.1:8017;/,
    ],
  ],
  ["http-method-blocker", { allowed: "GET HEAD", perPath: "" }, [/default\s+1;/, /GET\s+0;/, /HEAD\s+0;/, /return 405;/]],
  [
    "user-agent-blocker",
    { scanners: false, custom: "Crawler", allow: "TrustedCrawler" },
    [/~\*\(TrustedCrawler\)"?\s+0;[\s\S]*~\*\(Crawler\)"?\s+1;/],
  ],
  [
    "basic-authentication-generator",
    { username: "fixture", password: "abc", algorithm: "sha1" },
    [/^fixture:\{SHA\}qZk\+NkcGgWq6PiVxeFDCbJzQ2J0=$/m],
  ],
  [
    "path-traversal-protection-generator",
    { uploads: true, uploadsPath: "/incoming/" },
    [/location ~\* \^\/incoming\/[^\n]*php[^\n]*\{\s*deny all;/, /autoindex off;/],
  ],
  [
    "hotlink-protection-generator",
    { allowed: "media.example.test", action: "403" },
    [/valid_referers [^;]*media\.example\.test;/, /if \(\$invalid_referer\)\s*\{\s*return 403;/],
  ],
  ["security-hardening-generator", { level: "strict" }, [/server_tokens off;/, /limit_conn connip 30;/]],
  [
    "mutual-tls-config-generator",
    { caPath: "/etc/test/clients.pem", depth: 4 },
    [/ssl_client_certificate \/etc\/test\/clients\.pem;/, /ssl_verify_depth 4;/, /ssl_verify_client on;/],
  ],
];

for (const [name, overrides, directives] of cases) {
  const slug = "nginx-" + name;
  kat(category, slug, "Hand-specified directives and fixture option values", async () => {
    const spec = TOOLS.find((tool) => tool.slug === slug)!;
    const defaults = Object.fromEntries(spec.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
    const output = await run(category, slug, { ...defaults, ...overrides });
    for (const directive of directives) expect(output).toMatch(directive);
  });
}

for (const slug of ["nginx-config-analyzer", "nginx-security-config-analyzer"]) {
  kat(category, slug, "Directory listing finding toggles with autoindex", async () => {
    for (const state of ["on", "off"]) {
      const config = `events {} http { server { location / { autoindex ${state}; } } }`;
      const report = JSON.parse(await run(category, slug, { config, reportFormat: "json" }));
      expect(report.findings.some((f: { id: string }) => f.id === "S005")).toBe(state === "on");
    }
  });
}

const local = (slug: string, input: string) => run(category, slug, { mode: "local", input });
kat(category, "nginx-security-headers-scanner", "Hand-parsed response headers", async () => {
  const r = await local("nginx-security-headers-scanner", "HTTP/1.1 204 No Content\r\nX-Frame-Options: DENY\r\n");
  expect(r.tables[0].rows).toContainEqual(["X-Frame-Options", "DENY"]);
  expect(r.tables[0].rows).toContainEqual(["Content-Security-Policy", "(missing)"]);
});
kat(category, "nginx-cookie-security-checker", "Cookie flags and two-day lifetime", async () => {
  const r = await local(
    "nginx-cookie-security-checker",
    "Set-Cookie: colour=red; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=172800",
  );
  expect(r.tables[0].rows).toEqual([["colour", "yes", "yes", "strict", "", "/", 2]]);
});
kat(category, "nginx-content-security-policy-validator", "Two manually split CSP directives", async () => {
  const r = await local("nginx-content-security-policy-validator", "default-src 'none'; img-src https://images.example.test");
  expect(r.tables[0].rows).toEqual([
    ["default-src", "'none'"],
    ["img-src", "https://images.example.test"],
  ]);
});
for (const slug of ["nginx-ssl-certificate-checker", "nginx-ssl-certificate-expiry-checker"]) {
  kat(category, slug, "Historical notAfter date is expired", async () => {
    const r = await local(slug, "notAfter=Jan 15 00:00:00 2000 GMT");
    expect(r.findings).toContainEqual(expect.objectContaining({ id: "CERT_EXPIRED" }));
  });
}
