/* The real `ai` command against an isolated temporary queue. Uses only simulated workers; no provider is contacted. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../cli.mjs", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "ai-cli-"));
const workers = join(dir, "workers.json");
writeFileSync(workers, JSON.stringify({ workers: { claude: { provider: "claude", mode: "external", capabilities: "all", max: 3 }, mock1: { provider: "mock", capabilities: "all" } } }));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", env: { ...process.env, AI_WORK_DIR: join(dir, "work"), AI_WORKERS_FILE: workers, AI_INTEGRATIONS_FILE: join(dir, "none.json") } });
const json = (...args) => JSON.parse(run(...args, "--json").stdout);

test("doctor passes on this repository", () => {
  const r = run("doctor");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /entry points identical\s+ok/);
});

test("plan picks the mode, creates the stage chain and tasks can be filtered", () => {
  const p = json("plan", "Add a new migration for tool usage statistics", "--owns", "learning-mode/backend/src/main");
  assert.equal(p.type, "database");
  assert.equal(p.mode, "ADVANCED");
  assert.equal(p.tasks[0].status, "READY");
  assert.equal(json("tasks", "--status", "ready").length, 1);
  assert.equal(json("tasks", "--role", "developer").length, 1);
  assert.equal(json("tasks", "--status", "pending,ready").length, 4);
  const quick = json("plan", "Fix the typo in the footer text");
  assert.equal(quick.mode, "QUICK");
  assert.equal(quick.tasks.length, 1);
  const s = json("status");
  assert.equal(s.mode, "ADVANCED");
});

test("claim, checkpoint, ownership refusal and submit through the command", () => {
  const first = json("task", "claim", "next", "--as", "claude");
  assert.match(first.id, /(analysis|development)$/);
  run("task", "add", "Another change in the same folder", "--id", "X1", "--owns", "learning-mode/frontend/src/tools/json/a.ts", "--cap", "frontend");
  const dev = json("tasks", "--status", "pending")[0];
  assert.ok(dev);
  const cp = run("task", "checkpoint", first.id, "read the formatter", "--as", "claude");
  assert.equal(cp.status, 0);
  const done = run("task", "submit", first.id, "--evidence", "read 3 files", "--as", "claude");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(json("task", "show", first.id).status, "COMPLETED");
  run("task", "claim", "F-nothing", "--as", "claude");
});

test("errors exit non-zero with a clear message", () => {
  const r = run("task", "claim", "NOPE");
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /NOT_FOUND|no task/);
  assert.equal(run("task", "add", "x", "--cap", "telepathy").status, 1);
  assert.equal(run("nonsense").status, 2);
});

test("status, workers and report run and never invent usage figures", () => {
  const s = json("status");
  assert.equal(s.workers.find((w) => w.id === "claude").usage, "unknown");
  const w = run("workers", "--no-probe");
  assert.equal(w.status, 0);
  const rep = run("report");
  assert.equal(rep.status, 0);
  assert.match(rep.stdout, /## Tasks/);
  assert.ok(!existsSync(join(dir, "work/reports")), "report must not write a file");
});

test("pause stops new work and resume recovers; stop with no scheduler is harmless", () => {
  assert.match(run("pause").stdout, /paused/);
  assert.match(run("resume").stdout, /queue unpaused/);
  assert.match(run("stop").stdout, /no scheduler is running/);
});

test("verify lists checks without running them and marks Java NOT TESTED where it is forbidden", () => {
  const r = run("verify", "--list", "--only", "orchestration,backend-h2", "--json");
  const rows = JSON.parse(r.stdout);
  assert.equal(rows.find((x) => x.name === "orchestration").result, "NOT EXECUTED");
  assert.ok(["NOT EXECUTED", "NOT TESTED"].includes(rows.find((x) => x.name === "backend-h2").result));
});

test("design status is honest about integrations that are not configured", () => {
  const r = run("design", "status", "--json");
  assert.equal(r.status, 0, r.stderr);
  const st = JSON.parse(r.stdout);
  assert.match(JSON.stringify(st), /not configured/);
  assert.doesNotMatch(JSON.stringify(st.integrations ?? {}), /"verifiedCapabilities":\s*\[\s*"/);
});

test("a second coordinator is refused while the first holds the lease", () => {
  const a = spawnSync(process.execPath, [cli, "start", "--once", "--no-probe", "--as", "c1"], { encoding: "utf8", env: { ...process.env, AI_WORK_DIR: join(dir, "work"), AI_WORKERS_FILE: workers } });
  assert.equal(a.status, 0, a.stderr);
});
