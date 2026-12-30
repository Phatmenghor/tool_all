import { expect } from "vitest";
import { TOOLS } from "..";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "nginx-tools";
async function generate(slug: string, changes: Record<string, unknown>) {
  const defaults = TOOLS.find((tool) => tool.slug === slug)!
    .options.filter((field) => field.default !== undefined)
    .map((field) => [field.name, field.default]);
  return String(await run(category, slug, { ...Object.fromEntries(defaults), ...changes }));
}

const examples = [
  ["nginx-docker-nginx-generator", { image: "nginx-alpine", tag: "1.27-alpine", build: "none" }, [/^FROM nginx:1\.27-alpine\s*$/m]],
  [
    "nginx-docker-compose-nginx-generator",
    { appName: "ledger", appPort: 7123, appImage: "example/ledger:3" },
    [/image: ["']?example\/ledger:3\b/, /server ledger:7123\b/],
  ],
  [
    "nginx-kubernetes-nginx-ingress-generator",
    { service: "ledger", port: 7123, host: "ledger.test" },
    [/host: ["']?ledger\.test\b/, /service:\s+name: ledger\s+port:\s+number: 7123/],
  ],
  [
    "nginx-nodejs-nginx-generator",
    { servers: "127.0.0.1:7123", staticRoot: "/srv/ledger" },
    [/server 127\.0\.0\.1:7123\b/, /root \/srv\/ledger;/, /proxy_pass http:\/\/node_app;/],
  ],
  [
    "nginx-postgresql-tcp-proxy-generator",
    { port: 7543, allow: "192.0.2.0/24", servers: "db.test:5432" },
    [/listen 7543\b/, /server db\.test:5432\b/, /allow 192\.0\.2\.0\/24;\s+deny all;/],
  ],
  [
    "nginx-multi-application-config-generator",
    { apps: "ledger http://127.0.0.1:7123", mode: "host", domain: "example.test" },
    [/server_name ledger\.example\.test;/, /server 127\.0\.0\.1:7123\b/, /proxy_pass http:\/\/app_ledger;/],
  ],
  [
    "nginx-installation-command-generator",
    { os: "alpine", method: "distro", certbot: true },
    [/apk add --no-cache nginx\b/, /apk add --no-cache certbot certbot-nginx\b/],
  ],
  [
    "nginx-management-command-generator",
    { manager: "systemd", name: "edge-proxy" },
    [/systemctl status edge-proxy\b/, /systemctl restart edge-proxy\b/],
  ],
  ["nginx-cron-schedule-generator", { certHour: 9, certMinute: 47, user: "fixture" }, [/^47 9 \* \* \* fixture certbot renew\b/m]],
] as const;

for (const [slug, options, patterns] of examples) {
  kat(category, slug, "Hand-derived deployment configuration and command operands", async () => {
    const output = await generate(slug, options);
    for (const pattern of patterns) expect(output).toMatch(pattern);
  });
}

kat(category, "nginx-performance-config-analyzer", "Explicit gzip and sendfile state in two configurations", async () => {
  for (const value of ["on", "off"]) {
    const output = await generate("nginx-performance-config-analyzer", {
      config: `events {} http { gzip ${value}; sendfile ${value}; server { listen 80; } }`,
      reportFormat: "json",
    });
    const ids = JSON.parse(output).findings.map((finding: { id: string }) => finding.id);
    expect(ids.includes("P001")).toBe(value === "off");
    expect(ids.includes("P002")).toBe(value === "off");
  }
});
