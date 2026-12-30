#!/usr/bin/env node
/* Verifies the nginx examples of the Nginx Tools documentation (examples with `verify: true` in src/tools/docs/nginx/**) with a real
 * `nginx -t` in the official nginx Docker image, one throw-away container at a time.
 *
 * Usage: node scripts/verify-nginx-doc-examples.mjs [--image nginx:1.26] [--slug nginx-hsts-generator[,slug]] [--list] [--keep]
 *
 * How an example is turned into a test:
 *  - code with a top-level `events`, `http`, `stream` or main-context directive is mounted as the whole /etc/nginx/nginx.conf;
 *  - code that starts with an http-level directive (`server`, `upstream`, `map`, `limit_req_zone`, `log_format`...) is mounted in conf.d/;
 *  - anything else (`location`, `add_header`, `return`...) is wrapped in `server { listen 8081; ... }` inside conf.d/.
 * Files nginx opens during -t are stubbed: certificates and keys (self-signed), htpasswd files, DH parameters; upstream host names
 * are resolved with --add-host to 127.0.0.1.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const frontend = join(root, "learning-mode", "frontend");
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? true) : def;
};
const image = opt("image", "nginx:1.26");
const only = String(opt("slug", "")).split(",").filter(Boolean);
const keep = args.includes("--keep");

function loadExamples() {
  const code = `import { NGINX_DOCS } from "./src/tools/docs/nginx/index";
const out = [];
for (const d of NGINX_DOCS) for (const kind of ["basic", "advanced"]) d.examples[kind].forEach((e, i) => { if (e.verify) out.push({ slug: d.slug, id: kind + "[" + i + "]", code: e.code }); });
process.stdout.write(JSON.stringify(out));`;
  const r = spawnSync("npx", ["tsx", "-e", code], {
    cwd: frontend,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`could not load the docs:\n${r.stderr}`);
  return JSON.parse(r.stdout);
}

const MAIN_FIRST = new Set([
  "events",
  "http",
  "stream",
  "worker_processes",
  "user",
  "pid",
  "error_log",
  "load_module",
  "worker_rlimit_nofile",
  "daemon",
  "include",
  "env",
  "thread_pool",
]);
const HTTP_FIRST = new Set([
  "server",
  "upstream",
  "map",
  "geo",
  "split_clients",
  "limit_req_zone",
  "limit_conn_zone",
  "log_format",
  "proxy_cache_path",
  "fastcgi_cache_path",
  "resolver",
  "types",
  "ssl_session_cache",
  "server_tokens",
  "gzip",
  "limit_req_status",
  "limit_conn_status",
]);

function classify(code) {
  const first = code
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("#"));
  const token = (first ?? "").split(/[\s{;]/)[0];
  if (MAIN_FIRST.has(token) && token !== "include" && token !== "error_log")
    return "full";
  if (token === "include" || token === "error_log")
    return /^\s*(events|http)\s*\{/m.test(code) ? "full" : "http";
  if (HTTP_FIRST.has(token)) return "http";
  return "server";
}

function stubs(code, dir) {
  const mounts = [];
  const cert = join(dir, "stub.crt");
  const key = join(dir, "stub.key");
  const paths = (directive) =>
    [
      ...code.matchAll(
        new RegExp(`\\b${directive}\\s+"?([^\\s";$]+)"?\\s*;`, "g"),
      ),
    ].map((m) => m[1]);
  const certFiles = [
    "ssl_certificate",
    "ssl_trusted_certificate",
    "ssl_client_certificate",
    "proxy_ssl_certificate",
    "proxy_ssl_trusted_certificate",
    "grpc_ssl_certificate",
    "grpc_ssl_trusted_certificate",
  ].flatMap(paths);
  const keyFiles = [
    "ssl_certificate_key",
    "proxy_ssl_certificate_key",
    "grpc_ssl_certificate_key",
  ].flatMap(paths);
  const needCert = certFiles.length + keyFiles.length > 0;
  if (needCert) {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        key,
        "-out",
        cert,
        "-days",
        "2",
        "-subj",
        "/CN=example.com",
      ],
      { stdio: "ignore" },
    );
  }
  for (const p of new Set(certFiles)) mounts.push(`${cert}:${p}:ro`);
  for (const p of new Set(keyFiles)) mounts.push(`${key}:${p}:ro`);
  const htpasswd = join(dir, "htpasswd");
  writeFileSync(htpasswd, "demo:$apr1$salt$7mCk8dK9n7Z2m6k0b8mNt.\n");
  for (const p of new Set(paths("auth_basic_user_file")))
    mounts.push(`${htpasswd}:${p}:ro`);
  const dh = paths("ssl_dhparam");
  if (dh.length) {
    const dhFile = join(dir, "dhparam.pem");
    execFileSync("openssl", ["dhparam", "-dsaparam", "-out", dhFile, "2048"], {
      stdio: "ignore",
    });
    for (const p of new Set(dh)) mounts.push(`${dhFile}:${p}:ro`);
  }
  const crls = [...new Set(paths("ssl_crl"))];
  if (crls.length) {
    // nginx loads the CRL at -t time: make a real (empty) one with a throw-away CA.
    const ca = join(dir, "crl-ca");
    mkdirSync(ca, { recursive: true });
    writeFileSync(join(ca, "index.txt"), "");
    writeFileSync(join(ca, "crlnumber"), "01\n");
    writeFileSync(
      join(ca, "ca.cnf"),
      `[ca]\ndefault_ca=c\n[c]\ndatabase=${ca}/index.txt\ncrlnumber=${ca}/crlnumber\ndefault_md=sha256\ndefault_crl_days=30\nprivate_key=${ca}/ca.key\ncertificate=${ca}/ca.crt\n`,
    );
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        join(ca, "ca.key"),
        "-out",
        join(ca, "ca.crt"),
        "-days",
        "2",
        "-subj",
        "/CN=crl-ca",
      ],
      { stdio: "ignore" },
    );
    execFileSync(
      "openssl",
      [
        "ca",
        "-gencrl",
        "-config",
        join(ca, "ca.cnf"),
        "-out",
        join(ca, "crl.pem"),
      ],
      { stdio: "ignore" },
    );
    for (const p of crls) mounts.push(`${join(ca, "crl.pem")}:${p}:ro`);
  }
  return mounts;
}

function hosts(code) {
  const upstreams = new Set(
    [...code.matchAll(/\bupstream\s+([A-Za-z0-9_.-]+)/g)].map((m) => m[1]),
  );
  const found = new Set();
  const add = (h, inUpstream = false) => {
    if (
      !h ||
      (!inUpstream && upstreams.has(h)) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(h) ||
      ["unix", "localhost", "http", "https", "grpc", "grpcs"].includes(h) ||
      h.startsWith("$")
    )
      return;
    found.add(h);
  };
  for (const m of code.matchAll(
    /\b(?:proxy_pass|grpc_pass|fastcgi_pass|uwsgi_pass|scgi_pass)\s+(?:(?:https?|grpcs?):\/\/)?([A-Za-z][A-Za-z0-9._-]*)/g,
  ))
    add(m[1]);
  for (const m of code.matchAll(
    /^\s*server\s+([A-Za-z][A-Za-z0-9._-]*)(?::\d+)?[\s;]/gm,
  ))
    add(m[1], true);
  return [...found];
}

function run(example, work) {
  const kind = classify(example.code);
  const confd = join(work, "conf.d");
  mkdirSync(confd, { recursive: true });
  const mounts = stubs(example.code, work);
  const dockerArgs = ["run", "--rm"];
  for (const h of hosts(example.code))
    dockerArgs.push("--add-host", `${h}:127.0.0.1`);
  for (const m of mounts) dockerArgs.push("-v", m);
  if (kind === "full") {
    const f = join(work, "nginx.conf");
    writeFileSync(f, example.code + "\n");
    dockerArgs.push("-v", `${f}:/etc/nginx/nginx.conf:ro`);
  } else {
    const body =
      kind === "server"
        ? `server {\n    listen 8081;\n    server_name _;\n${example.code}\n}\n`
        : example.code + "\n";
    writeFileSync(join(confd, "test.conf"), body);
    // A bare nginx.conf, so http-level examples do not clash with the image's own defaults (keepalive_timeout, gzip...).
    const f = join(work, "nginx.conf");
    writeFileSync(
      f,
      "events {}\nhttp {\n    include /etc/nginx/conf.d/*.conf;\n}\n",
    );
    dockerArgs.push(
      "-v",
      `${f}:/etc/nginx/nginx.conf:ro`,
      "-v",
      `${confd}:/etc/nginx/conf.d:ro`,
    );
  }
  dockerArgs.push(image, "nginx", "-t");
  const r = spawnSync("docker", dockerArgs, { encoding: "utf8" });
  const out = `${r.stdout}${r.stderr}`;
  return { ok: r.status === 0 && /test is successful/.test(out), out, kind };
}

if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
  console.error("Docker is not running");
  process.exit(2);
}
let examples = loadExamples();
if (only.length) examples = examples.filter((e) => only.includes(e.slug));
if (args.includes("--list")) {
  for (const e of examples)
    console.log(`${e.slug} ${e.id} (${classify(e.code)})`);
  process.exit(0);
}
let failed = 0;
for (const e of examples) {
  const work = mkdtempSync(join(tmpdir(), "nginx-doc-"));
  const res = run(e, work);
  if (!keep) rmSync(work, { recursive: true, force: true });
  if (res.ok) console.log(`ok    ${e.slug} ${e.id} [${res.kind}]`);
  else {
    failed += 1;
    console.log(
      `FAIL  ${e.slug} ${e.id} [${res.kind}]\n${res.out
        .split("\n")
        .filter((l) => /emerg|error|warn/i.test(l))
        .map((l) => "      " + l)
        .join("\n")}`,
    );
  }
}
console.log(
  `\n${examples.length - failed}/${examples.length} examples pass nginx -t on ${image}`,
);
process.exit(failed ? 1 : 0);
