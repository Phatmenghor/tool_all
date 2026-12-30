/* Replays every documented API Tools example through the real browser engines, plus optional --native and --docker checks. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadApiTsBundle } from "../learning-mode/frontend/scripts/load-api-ts.mjs";

const { values } = parseArgs({
  options: {
    docker: { type: "boolean" },
    native: { type: "boolean" },
    tool: { type: "string" },
    help: { type: "boolean" },
  },
});

if (values.help) {
  console.log("node scripts/verify-api-tools.mjs [--tool slug] [--native] [--docker]");
  process.exit(0);
}

const frontendPkg = new URL("../learning-mode/frontend/package.json", import.meta.url);
const localRequire = createRequire(frontendPkg);
const { JSDOM } = localRequire("jsdom");
const ts = localRequire("typescript");

const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "XPathResult", "Node"]) globalThis[k] = dom.window[k];

const { apiMod, outMod, manifestMod } = await loadApiTsBundle({
  apiMod: "@/tools/client/api/index.ts",
  outMod: "@/tools/docs/api/example-output.ts",
  manifestMod: "@/tools/client/api/manifest.ts",
});

const expected = JSON.parse(readFileSync(new URL("../learning-mode/frontend/src/tools/docs/api/expected-outputs.json", import.meta.url), "utf8"));
const owned = manifestMod.API_MANIFEST.filter((r) => !r[4]).map((r) => r[0]);
if (values.tool) assert.ok(owned.includes(values.tool), `Unknown API tool slug: ${values.tool}`);

const outputs = new Map();
let passed = 0;
let failed = 0;
for (const slug of owned) {
  if (values.tool && slug !== values.tool) continue;
  const tool = apiMod.API_TOOLS[slug];
  const pair = [];
  for (let i = 0; i < 2; i++) {
    try {
      const actual = await outMod.apiExampleOutput(tool, tool.samples[i]);
      assert.ok(typeof actual === "string" && actual.length > 0, "Example output is empty");
      assert.equal(actual, expected[slug][i], "Example output differs from expected-outputs.json");
      pair[i] = actual;
      passed++;
    } catch (err) {
      console.error(`FAIL ${slug} example ${i + 1}: ${String(err.message).split("\n")[0]}`);
      failed++;
    }
  }
  outputs.set(slug, pair);
}
dom.window.close();
console.log(`API engine examples: ${passed} passed, ${failed} failed`);

const hasCmd = (cmd, args = ["--version"]) => {
  const r = spawnSync(cmd, args, { stdio: "ignore", timeout: 15_000 });
  return !r.error && (r.status === 0 || (cmd === "gofmt" && r.status === 2));
};

/* Run the candidate: on Windows `python3` can be the Microsoft Store stub, which starts but is not an interpreter. */
const PYTHON = ["python3", "python"].find((cmd) => {
  const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() === "3";
});

function splitMultiFile(text, fallbackFile) {
  const parts = text.split(/^\/\/ File: (.+)\n/m);
  if (parts.length < 3) return [[fallbackFile, text]];
  const files = [];
  for (let i = 1; i < parts.length; i += 2) files.push([parts[i], parts[i + 1]]);
  return files;
}

function runNativeChecks() {
  const backupsDir = fileURLToPath(new URL("../backups", import.meta.url));
  mkdirSync(backupsDir, { recursive: true });
  const root = mkdtempSync(join(backupsDir, "api-native-"));
  let np = 0;
  let nf = 0;
  let ns = 0;
  const javaBin = process.env.JAVA_HOME && existsSync(join(process.env.JAVA_HOME, "bin/javac")) ? join(process.env.JAVA_HOME, "bin/javac") : "javac";
  const checks = [
    { label: "JS Fetch (node --check)", slug: "curl-to-javascript-fetch", file: "fetch.mjs", cmd: "node", args: (f) => ["--check", f] },
    { label: "Node.js (node --check)", slug: "curl-to-nodejs", file: "node.mjs", cmd: "node", args: (f) => ["--check", f] },
    { label: "Python Requests (py_compile)", slug: "curl-to-python-requests", file: "req.py", cmd: PYTHON ?? "python3", args: (f) => ["-I", "-m", "py_compile", f] },
    { label: "Python HTTPX (py_compile)", slug: "curl-to-python-httpx", file: "httpx_req.py", cmd: PYTHON ?? "python3", args: (f) => ["-I", "-m", "py_compile", f] },
    { label: "Ruby (ruby -c)", slug: "curl-to-ruby", file: "req.rb", cmd: "ruby", args: (f) => ["-c", f] },
    { label: "Swift (swiftc -parse)", slug: "curl-to-swift", file: "req.swift", cmd: "swiftc", args: (f) => ["-parse", f] },
    { label: "Java client (javac)", slug: "java-api-client-generator", file: "Client.java", cmd: javaBin, args: (f, d) => ["-d", join(d, "out"), f] },
    { label: "Shell client (bash -n)", slug: "shell-api-client-generator", file: "client.sh", cmd: "bash", args: (f) => ["-n", f] },
    { label: "TypeScript SDK (ts.transpile)", slug: "typescript-api-client-generator", file: "client.ts", tsOnly: true },
    { label: "cURL to TypeScript (ts.transpile)", slug: "curl-to-typescript", file: "curl.ts", tsOnly: true },
  ];
  try {
    for (const c of checks) {
      const pair = outputs.get(c.slug);
      if (!pair?.[0]) continue;
      const dir = join(root, c.slug);
      mkdirSync(join(dir, "out"), { recursive: true });
      const files = splitMultiFile(pair[0], c.file);
      if (c.tsOnly) {
        let bad = "";
        for (const [rel, body] of files) {
          if (!rel.endsWith(".ts")) continue;
          const res = ts.transpileModule(body, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022 } });
          if (res.diagnostics?.length) bad = ts.flattenDiagnosticMessageText(res.diagnostics[0].messageText, "\n");
        }
        if (bad) {
          console.error(`FAIL native ${c.label}: ${bad}`);
          nf++;
        } else {
          console.log(`PASS native ${c.label}`);
          np++;
        }
        continue;
      }
      if (!hasCmd(c.cmd, c.cmd === javaBin ? ["-version"] : ["--version"])) {
        console.log(`SKIP native ${c.label} (${c.cmd} unavailable)`);
        ns++;
        continue;
      }
      let errMsg = "";
      for (const [rel, body] of files) {
        const target = join(dir, rel);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, body, "utf8");
        const r = spawnSync(c.cmd, c.args(target, dir), { encoding: "utf8", timeout: 60_000 });
        if (r.status !== 0) {
          errMsg = (r.stderr || r.stdout || String(r.error)).trim().slice(0, 300);
          break;
        }
      }
      if (errMsg) {
        console.error(`FAIL native ${c.label}: ${errMsg}`);
        nf++;
      } else {
        console.log(`PASS native ${c.label}`);
        np++;
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  console.log(`API native toolchain checks: ${np} passed, ${nf} failed, ${ns} skipped`);
  return nf;
}

function runDockerChecks() {
  if (!hasCmd("docker", ["info"])) {
    console.log("SKIP docker checks (docker daemon unavailable)");
    return 0;
  }
  const hasImage = (img) => spawnSync("docker", ["image", "inspect", img], { stdio: "ignore" }).status === 0;
  const backupsDir = fileURLToPath(new URL("../backups", import.meta.url));
  mkdirSync(backupsDir, { recursive: true });
  const root = mkdtempSync(join(backupsDir, "api-docker-"));
  let dp = 0;
  let df = 0;
  let ds = 0;
  const checks = [
    { label: "PHP syntax (php:8.3-cli)", image: "php:8.3-cli", slug: "curl-to-php", file: "req.php", cmd: ["php", "-l", "/work/req.php"] },
    { label: "Go format/syntax (golang:1.22)", image: "golang:1.22", slug: "curl-to-go", file: "main.go", cmd: ["gofmt", "-e", "/work/main.go"] },
    { label: "Nginx API Gateway (nginx:1.28-alpine)", image: "nginx:1.28-alpine", slug: "nginx-api-gateway-configuration-generator", file: "gw.conf", wrapNginx: true, cmd: ["nginx", "-t", "-c", "/work/nginx.conf"] },
  ];
  try {
    for (const c of checks) {
      if (!hasImage(c.image)) {
        console.log(`SKIP docker ${c.label} (image ${c.image} not present locally)`);
        ds++;
        continue;
      }
      const pair = outputs.get(c.slug);
      if (!pair?.[0]) continue;
      const dir = join(root, c.slug);
      mkdirSync(dir, { recursive: true });
      if (c.wrapNginx) {
        writeFileSync(join(dir, c.file), pair[0], "utf8");
        writeFileSync(join(dir, "nginx.conf"), `events {}\nhttp {\n  include /work/${c.file};\n}\n`, "utf8");
      } else {
        writeFileSync(join(dir, c.file), pair[0], "utf8");
      }
      const r = spawnSync("docker", ["run", "--rm", "--network=none", "-v", `${dir}:/work:ro`, c.image, ...c.cmd], { encoding: "utf8", timeout: 90_000 });
      if (r.status !== 0) {
        console.error(`FAIL docker ${c.label}: ${(r.stderr || r.stdout).trim().slice(0, 300)}`);
        df++;
      } else {
        console.log(`PASS docker ${c.label}`);
        dp++;
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  console.log(`API docker checks: ${dp} passed, ${df} failed, ${ds} skipped`);
  return df;
}

if (values.native) failed += runNativeChecks();
if (values.docker) failed += runDockerChecks();
process.exitCode = failed ? 1 : 0;
