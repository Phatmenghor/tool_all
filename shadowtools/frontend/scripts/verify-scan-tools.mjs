#!/usr/bin/env node
// Verifies the public mode of the analyzer / diagnostic Nginx tools against a RUNNING backend (the rebuilt one with /api/v1/public/scan).
// Usage: node scripts/verify-scan-tools.mjs [--base http://localhost:8080] [--site https://example.com/] [--report path]
// Part 1 checks the raw scan API contract; part 2 runs the real tool engines (the same code the browser runs) in public mode and checks the reports.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (n, d) => (args.indexOf(`--${n}`) >= 0 ? args[args.indexOf(`--${n}`) + 1] : d);
const BASE = arg("base", "http://localhost:8080").replace(/\/$/, "");
const SITE = arg("site", "https://example.com/");
const HOST = new URL(SITE).hostname;
const REPORT = arg("report", join(root, "..", "..", "docs", "SCAN_TOOLS_VERIFY.md"));
process.env.SCAN_BASE = BASE;

const out = join(mkdtempSync(join(tmpdir(), "scan-verify-")), "engines.mjs");
await build({
  entryPoints: [join(root, "src/tools/client/nginx/scan-tools.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: out,
  alias: { "@/utils/axios": join(root, "scripts/scan-axios-shim.mjs"), "@": join(root, "src") },
  logLevel: "error",
  loader: { ".json": "json" },
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
});
const { SCAN_ENGINES } = await import(out);

const rows = [];
// Space the checks out so the run stays under the scanner's per-IP rate limit (40/min in-process, 20/min http on Redis).
const PACE_MS = Number(arg("pace", "4000"));
const check = async (name, fn) => {
  await new Promise((r) => setTimeout(r, PACE_MS));
  try {
    const detail = await fn();
    rows.push({ name, ok: true, detail: detail ?? "" });
  } catch (e) {
    rows.push({ name, ok: false, detail: String(e?.message ?? e) });
  }
};
const must = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const post = async (p, body) => {
  const r = await fetch(`${BASE}/api/v1/public/scan/${p}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const run = (slug, options) => SCAN_ENGINES[slug]({ text: "", options: { mode: "public", target: SITE, ...options } });
const ids = (r) => r.findings.map((f) => f.id);

// ---- 1. raw API contract
await check("http scan returns a real response", async () => {
  const r = await post("http", { url: SITE, method: "GET" });
  must(r.status === 200, `status ${r.status}`);
  const d = r.json.data;
  must(d.outcome === "OK" && d.status >= 200, `outcome ${d.outcome} status ${d.status}`);
  return `${d.status} ${d.protocol} in ${d.totalMs} ms, ${d.headers.length} headers`;
});
await check("tls scan returns the certificate chain", async () => {
  const r = await post("tls", { host: HOST, port: 443 });
  must(r.status === 200 && r.json.data.certificates.length > 0, `status ${r.status}`);
  return `${r.json.data.negotiated?.protocol}, ${r.json.data.certificates.length} certs, ${r.json.data.daysToExpiry} days left`;
});
await check("dns scan returns A records", async () => {
  const r = await post("dns", { name: HOST, types: ["A", "MX"] });
  must(r.status === 200 && r.json.data.results.some((x) => x.type === "A" && x.records.length > 0), `status ${r.status}`);
  return "A records found";
});
for (const target of [
  "http://localhost/",
  "http://127.0.0.1/",
  "http://2130706433/",
  "http://169.254.169.254/latest/meta-data/",
  "http://10.0.0.1/",
  "http://[::1]/",
  "http://metadata.google.internal/",
]) {
  await check(`blocked: ${target}`, async () => {
    const r = await post("http", { url: target });
    must(r.status === 403 || r.status === 400, `expected 403/400, got ${r.status}`);
    must(r.status !== 403 || r.json.data?.errorCode === "TARGET_NOT_ALLOWED", "missing TARGET_NOT_ALLOWED");
    return `${r.status} ${r.json.data?.errorCode} ${r.json.data?.details?.reason ?? ""}`;
  });
}
await check("tls and dns refuse internal names", async () => {
  const a = await post("tls", { host: "localhost" });
  const b = await post("dns", { name: "intranet.local" });
  must(a.status === 403 && b.status === 403, `tls ${a.status}, dns ${b.status}`);
});
await check("validation error on a bad body", async () => {
  const r = await post("http", { url: SITE, method: "BREW" });
  must(r.status === 400, `status ${r.status}`);
});

// ---- 2. tools in public mode
const PUBLIC_TOOLS = [
  ["nginx-security-headers-scanner", {}],
  ["nginx-content-security-policy-validator", {}],
  ["nginx-cookie-security-checker", {}],
  ["nginx-ssl-certificate-checker", {}],
  ["nginx-ssl-certificate-expiry-checker", {}],
  ["nginx-ssl-chain-checker", {}],
  ["nginx-tls-protocol-checker", {}],
  ["nginx-website-availability-checker", {}],
  ["nginx-http-header-checker", {}],
  ["nginx-http-response-checker", {}],
  ["nginx-http-redirect-checker", { target: SITE.replace("https:", "http:") }],
  ["nginx-http-protocol-checker", {}],
  ["nginx-dns-lookup", {}],
  ["nginx-version-checker", {}],
  ["nginx-mime-type-checker", {}],
  ["nginx-compression-checker", {}],
  ["nginx-cache-header-checker", {}],
  ["nginx-cors-header-tester", {}],
  ["nginx-localhost-header-analyzer", {}],
];
for (const [slug, o] of PUBLIC_TOOLS) {
  await check(`${slug} (public)`, async () => {
    const r = await run(slug, o);
    must(r && r.title && Array.isArray(r.findings), "not a scan report");
    must(r.findings.length + r.tables.length > 0, "empty report");
    return `${r.verdict.level}${r.score != null ? ` ${r.grade} ${r.score}/100` : ""}, ${r.findings.length} findings`;
  });
}
await check("TARGET_NOT_ALLOWED is shown as a report, not a fake result", async () => {
  const r = await run("nginx-http-header-checker", { target: "http://127.0.0.1:8080/" });
  must(ids(r).includes("TARGET_NOT_ALLOWED"), `ids ${ids(r)}`);
  must(r.verdict.level === "bad" && r.commands.length > 0, "needs a bad verdict and local commands");
});
await check("nginx-status-analyzer public mode refuses a private URL", async () => {
  const r = await SCAN_ENGINES["nginx-status-analyzer"]({ text: "", options: { mode: "public", target: "http://127.0.0.1/nginx_status" } });
  must(ids(r).includes("TARGET_NOT_ALLOWED"), `ids ${ids(r)}`);
});

const failed = rows.filter((r) => !r.ok);
const md = [
  "# Scan tools verification",
  "",
  `Run: ${new Date().toISOString()} - backend ${BASE} - site ${SITE} - ${rows.length} checks, ${failed.length} failed.`,
  "",
  "| Check | Result | Detail |",
  "|---|---|---|",
  ...rows.map((r) => `| ${r.name} | ${r.ok ? "ok" : "FAIL"} | ${r.detail.replace(/\|/g, "/").replace(/\n/g, " ")} |`),
  "",
].join("\n");
writeFileSync(REPORT, md);
for (const r of rows) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail ? ` - ${r.detail}` : ""}`);
console.log(`${rows.length} checks, ${failed.length} failed. Report: ${REPORT}`);
process.exit(failed.length ? 1 : 0);
