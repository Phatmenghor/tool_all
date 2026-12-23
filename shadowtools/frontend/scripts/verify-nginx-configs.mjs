#!/usr/bin/env node
// Generates a default and an advanced config for every Nginx generator tool and every requested nginx version, and runs
// `nginx -t` on each inside a throw-away official nginx:<version> container (one container at a time).
// Usage: node scripts/verify-nginx-configs.mjs [--versions 1.18,1.24,1.26,1.28] [--tools slug,slug] [--report path] [--keep]
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const VERSIONS = arg("versions", "1.18,1.24,1.26,1.28").split(",");
const ONLY = arg("tools", "") ? arg("tools", "").split(",") : null;
const REPORT = arg("report", join(root, "..", "..", "docs", "NGINX_CONFIG_VERIFY.md"));
const KEEP = args.includes("--keep");

const work = mkdtempSync(join(tmpdir(), "nginx-verify-"));
const run = (cmd, a, input) => spawnSync(cmd, a, { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// 1. bundle the engines (the TypeScript sources are used as they are, no test runner needed)
const bundle = join(work, "engines.mjs");
await build({
  entryPoints: [join(root, "src/tools/client/nginx/index.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: bundle,
  alias: { "@": join(root, "src") },
  logLevel: "error",
  loader: { ".json": "json" },
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
});
const { TOOLS, NGINX_ENGINES, validate } = await import(bundle);

// 2. stub files (certificate, key, dhparam) created once on the host
const stubs = join(work, "stubs");
mkdirSync(stubs);
run("openssl", [
  "req",
  "-x509",
  "-newkey",
  "rsa:2048",
  "-nodes",
  "-keyout",
  join(stubs, "key.pem"),
  "-out",
  join(stubs, "cert.pem"),
  "-days",
  "2",
  "-subj",
  "/CN=example.com",
]);
run("openssl", ["dhparam", "-dsaparam", "-out", join(stubs, "dh.pem"), "2048"]);
writeFileSync(join(stubs, "htpasswd"), "admin:$apr1$stub$abcdefghijklmnopqrstuv\n");

const STUB_DIRECTIVES =
  /\b(ssl_certificate_key|proxy_ssl_certificate_key|ssl_certificate|proxy_ssl_certificate|ssl_trusted_certificate|ssl_client_certificate|proxy_ssl_trusted_certificate|grpc_ssl_trusted_certificate|ssl_dhparam|auth_basic_user_file|ssl_password_file|ssl_session_ticket_key)\s+(\/[^\s;]+)/g;
const kindOf = (d) =>
  d.endsWith("_key")
    ? "key.pem"
    : d === "ssl_dhparam"
      ? "dh.pem"
      : d === "auth_basic_user_file"
        ? "htpasswd"
        : d === "ssl_password_file"
          ? "htpasswd"
          : d === "ssl_session_ticket_key"
            ? "ticket"
            : "cert.pem";

function wrap(conf, ctx) {
  const hasEvents = /^\s*events\s*\{/m.test(conf);
  const ev = "events { worker_connections 64; }\n";
  if (ctx === "m") return hasEvents ? conf : ev + conf;
  if (ctx === "h") return `${ev}http {\ninclude /etc/nginx/mime.types;\n${conf}\n}\n`;
  if (ctx === "s") return `${ev}http {\nserver {\nlisten 8081;\n${conf}\n}\n}\n`;
  if (ctx === "l") return `${ev}http {\nserver {\nlisten 8081;\nlocation /x {\n${conf}\n}\n}\n}\n`;
  if (ctx === "st") return `${ev}stream {\n${conf}\n}\n`;
  if (ctx === "ss") return `${ev}stream {\nserver {\n${conf}\n}\n}\n`;
  return conf;
}

function variantsOf(def) {
  const base = Object.fromEntries(def.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const all = { ...base };
  for (const o of def.options) if (o.type === "boolean" && !o.name.startsWith("mod_")) all[o.name] = true;
  const out = [
    ["default", base],
    ["advanced", all],
  ];
  (def.examples ?? []).forEach((e, i) => out.push([`example${i + 1}`, { ...base, ...e.options }]));
  if (def.options.some((o) => o.name === "output"))
    out.push(["default-full", { ...base, output: "full" }], ["advanced-full", { ...all, output: "full" }]);
  return out;
}

const results = [];
let count = 0;
for (const version of VERSIONS) {
  const name = `nginx-verify-${version.replace(/\./g, "")}-${process.pid}`;
  const started = run("docker", ["run", "-d", "--rm", "--name", name, "-v", `${stubs}:/stubs:ro`, `nginx:${version}`, "sleep", "3600"]);
  if (started.status !== 0) {
    console.error(`Cannot start nginx:${version}: ${started.stderr}`);
    process.exit(2);
  }
  try {
    for (const def of TOOLS) {
      if (ONLY && !ONLY.includes(def.slug)) continue;
      for (const [variant, options] of variantsOf(def)) {
        let r;
        try {
          // Third-party modules (brotli, headers-more...) are not in the official images: always test without them.
          const noMods = Object.fromEntries(
            Object.keys(options)
              .filter((k) => k.startsWith("mod_"))
              .map((k) => [k, false]),
          );
          r = await NGINX_ENGINES[def.slug]({ text: "", options: { ...options, ...noMods, nginxVersion: version, edition: "oss" } });
        } catch (e) {
          results.push({ slug: def.slug, version, variant, ok: false, error: `engine error: ${e.message}` });
          continue;
        }
        const files = r?.meta?.files?.filter((f) => f.lang === "nginx");
        if (!files?.length) continue;
        for (const f of files) {
          const ctx = validate(f.content).context;
          const conf = wrap(f.content, ctx);
          const setup = [];
          const hosts = new Set();
          for (const m of conf.matchAll(STUB_DIRECTIVES)) {
            const [, d, p] = m;
            const kind = kindOf(d);
            setup.push(
              `mkdir -p '${p.replace(/[^/]*$/, "")}' && ` +
                (kind === "ticket" ? `head -c 80 /dev/urandom > '${p}'` : `cp /stubs/${kind} '${p}'`),
            );
          }
          for (const m of conf.matchAll(/(?:https?|grpcs?):\/\/([A-Za-z0-9_.-]+)/g)) hosts.add(m[1]);
          for (const m of conf.matchAll(/^\s*(?:server|fastcgi_pass|uwsgi_pass|scgi_pass)\s+([A-Za-z][A-Za-z0-9_.-]*):\d+/gm))
            hosts.add(m[1]);
          for (const m of conf.matchAll(/^\s*proxy_pass\s+([A-Za-z][A-Za-z0-9_.-]*):\d+/gm)) hosts.add(m[1]);
          const hostLine = [...hosts]
            .filter((h) => !/^\d+\.\d+\.\d+\.\d+$/.test(h))
            .map((h) => `${h}`)
            .join(" ");
          if (hostLine) setup.push(`echo '127.0.0.1 ${hostLine}' >> /etc/hosts`);
          const script = `${setup.join("; ")}${setup.length ? "; " : ""}cat > /etc/nginx/verify.conf; nginx -t -c /etc/nginx/verify.conf 2>&1`;
          const t = run("docker", ["exec", "-i", name, "sh", "-c", script], conf);
          const out = (t.stdout || "") + (t.stderr || "");
          const ok = t.status === 0 && /test is successful/.test(out);
          count++;
          const rec = { slug: def.slug, version, variant, file: f.path, ok, output: ok ? "" : out.trim() };
          if (!ok) {
            const dir = join(work, "failures");
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, `${def.slug}.${version}.${variant}.conf`), conf);
            rec.config = conf;
          }
          results.push(rec);
        }
      }
    }
  } finally {
    run("docker", ["rm", "-f", name]);
  }
  const done = results.filter((x) => x.version === version);
  console.log(`nginx ${version}: ${done.filter((x) => x.ok).length}/${done.length} passed`);
}

const failed = results.filter((r) => !r.ok);
const md = [
  "# Nginx generator verification (`nginx -t`)",
  "",
  `Run: ${new Date().toISOString()} - versions ${VERSIONS.join(", ")} - ${count} configs checked, ${failed.length} failed.`,
  "",
  "Each generator is run with its default options, an advanced variant (every switch on, except third-party modules), each example preset and (where offered) the full nginx.conf output; the result is tested with `nginx -t` in a throw-away `nginx:<version>` container with stub certificates, htpasswd file and host names.",
  "",
  ...(failed.length
    ? [
        "## Failures",
        "",
        ...failed.slice(0, 60).flatMap((f) => [`### ${f.slug} (nginx ${f.version}, ${f.variant})`, "```", f.error ?? f.output, "```", ""]),
      ]
    : ["All configurations passed."]),
].join("\n");
writeFileSync(REPORT, md + "\n");
console.log(`${count} configs checked, ${failed.length} failed. Report: ${REPORT}`);
for (const f of failed.slice(0, 15))
  console.log(`FAIL ${f.slug} ${f.version} ${f.variant}\n${(f.error ?? f.output).split("\n").slice(0, 4).join("\n")}`);
if (!KEEP) rmSync(work, { recursive: true, force: true });
else console.log(`Kept ${work}`);
process.exit(failed.length ? 1 : 0);
