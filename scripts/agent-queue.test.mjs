/* node --test scripts/agent-queue.test.mjs   Fixtures only, in temp folders: the real queue is never read or written. */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { plan } from "./agent-dispatch.mjs";

const scripts = fileURLToPath(new URL(".", import.meta.url));
const COPIED = ["alive.sh", "with-lock.sh", "handoff.mjs", "task.sh", "agent-worker.sh", "agent-supervisor.mjs", "agent-dispatch.mjs", "codex-accounts.mjs"];
const now = () => Math.floor(Date.now() / 1000);

function fixture(t, rows) {
  const dir = mkdtempSync(join(tmpdir(), "queue-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const d of ["scripts", "bin", "docs/parallel/heartbeats", "docs/parallel/reports", ".ai/work/tasks"]) mkdirSync(join(dir, d), { recursive: true });
  for (const f of COPIED) copyFileSync(scripts + f, join(dir, "scripts", f));
  execFileSync("git", ["init", "-q", dir]);
  const lines = rows.map(([id, status, owner, title = "title", note = "-"]) => [id, status, owner, "2000-01-01 00:00", title, note].join("\t"));
  writeFileSync(join(dir, ".ai/work/tasks/QUEUE.tsv"), ["id\tstatus\towner\tupdated\ttitle\tnote", ...lines, ""].join("\n"));
  const env = { ...process.env, HOME: dir, TASKS_LOCK: join(dir, "lock"), PATH: `${join(dir, "bin")}:${process.env.PATH}` };
  const run = (...args) => execFileSync("bash", ["scripts/task.sh", ...args], { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const row = (id) => {
    const c = readFileSync(join(dir, ".ai/work/tasks/QUEUE.tsv"), "utf8").split("\n").find((l) => l.startsWith(`${id}\t`)).split("\t");
    return { status: c[1], owner: c[2], note: c[5] };
  };
  const lease = (id, pid, age, mark = "") => writeFileSync(join(dir, "docs/parallel/heartbeats", id), `${pid} ${now() - age} ${mark}\n`);
  const bin = (name, body) => { writeFileSync(join(dir, "bin", name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(dir, "bin", name), 0o755); };
  const eligible = (ai) => Object.fromEntries(run("eligible", ai).trim().split("\n").filter(Boolean).map((l) => l.split("\t")));
  return { dir, env, run, row, lease, bin, eligible };
}

test("eligibility follows owner marks, dependencies, deferred and final tasks", (t) => {
  const f = fixture(t, [["Z1", "pending", "-"], ["ZC", "pending", "claude"], ["ZX", "pending", "codex"], ["Z2", "pending", "codex2"], ["ZO", "pending", "owner"],
    ["V9", "pending", "-"], ["Z3", "pending", "-", "x", "after Z1"], ["Z4", "pending", "any", "Final: all"], ["W1", "pending", "-"]]);
  const codex = f.eligible("codex1");
  assert.deepEqual(Object.keys(codex).filter((k) => codex[k] === "ok"), ["W1", "Z1", "ZX", "Z2"]);
  const claude = f.eligible("claude");
  assert.deepEqual(Object.keys(claude).filter((k) => claude[k] === "ok"), ["W1", "Z1", "ZC"]);
  assert.match(claude.Z3, /waits for Z1/);
  assert.match(claude.Z4, /final task/);
});

test("release restores who may take a task", (t) => {
  const f = fixture(t, [["Z1", "pending", "-"], ["ZC", "pending", "claude"]]);
  f.run("next", "codex1");
  assert.equal(f.row("Z1").owner, "codex1");
  f.run("release", "Z1", "stopped");
  assert.deepEqual([f.row("Z1").status, f.row("Z1").owner], ["pending", "-"]);
  f.run("claim", "claude", "ZC");
  f.run("release", "ZC", "stopped");
  assert.equal(f.row("ZC").owner, "claude");
});

test("reap never takes a task from a live holder", (t) => {
  const f = fixture(t, [["ZA", "active", "codex1"], ["ZB", "active", "codex2"], ["ZC", "active", "claude"], ["ZD", "active", "claude"], ["ZE", "active", "claude"], ["ZF", "active", "codex3"], ["ZG", "active", "codex1"]]);
  f.lease("ZG", 1, 9999);                      // kill -0 answers "not permitted", as inside a Codex sandbox
  f.lease("ZA", process.pid, 9999);            // live worker pid
  f.lease("ZB", 999999, 9999, "-");            // dead worker
  f.lease("ZC", "-", 60 * 60);                 // in-app agent, within its lease
  f.lease("ZD", "-", 4 * 60 * 60, "-");        // in-app agent, lease expired
  f.lease("ZF", 999999, 9999);                 // worker gone but its AI process still runs
  const orphan = spawn("bash", ["-c", "sleep 30; true", "do task ZF: orphan"]);
  t.after(() => orphan.kill());
  const out = f.run("reap");
  assert.deepEqual(out.trim().split("\n"), ["released ZB", "released ZD"]);
  for (const id of ["ZA", "ZC", "ZE", "ZF", "ZG"]) assert.equal(f.row(id).status, "active", id);
  assert.deepEqual([f.row("ZB").owner, f.row("ZD").owner], ["-", "-"]);
  assert.ok(existsSync(join(f.dir, "docs/parallel/heartbeats/ZE")), "a task without a lease starts its clock");
});

test("an in-app heartbeat renews the lease and fails once the task was released", (t) => {
  const f = fixture(t, [["ZC", "active", "claude"]]);
  f.lease("ZC", "-", 4 * 60 * 60);
  f.run("heartbeat", "ZC");
  assert.equal(f.run("reap"), "");
  f.run("release", "ZC", "x");
  assert.throws(() => f.run("heartbeat", "ZC"));
});

test("a worker takes a task of any prefix and records the result", (t) => {
  const f = fixture(t, [["R9", "pending", "-", "robustness"]]);
  f.bin("codex", 'echo "RESULT: done" > docs/parallel/reports/R9.md');
  // codex9: a name the real supervisor never counts
  execFileSync("bash", ["scripts/agent-worker.sh", "codex9"], { cwd: f.dir, env: { ...f.env, ONESHOT: "1" } });
  assert.deepEqual([f.row("R9").status, f.row("R9").owner], ["done", "codex9"]);
});

test("plan dispatches within the scale and explains every idle slot", () => {
  const tasks = (...ids) => ids.map((id) => ({ id, title: id }));
  const codex = [{ id: "codex1", active: 0, target: 1, reason: "" }, { id: "codex2", active: 1, target: 1, reason: "" }, { id: "codex3", active: 0, target: 0, reason: "out of credits" }];
  const base = { allowedTotal: 6, max: 10, maxClaude: 7, codex, claudeActive: 2, claudeEligible: tasks("a", "b", "c", "d", "e"), codexEligible: tasks("a"), busy: false, headlessClaude: false };
  const p = plan(base);
  assert.deepEqual(p.starting, ["codex1"]);
  assert.deepEqual(p.dispatch.map((d) => d.id), ["b", "c"]); // 6 allowed - 3 active - 1 starting; "a" goes to codex1
  assert.equal(2 + 1 + p.starting.length + p.dispatch.length + p.idle.length, 10);
  assert.equal(p.idle[0].reason, "out of credits");
  assert.match(p.idle[1].reason, /scaling allows 6/);
  assert.match(plan({ ...base, allowedTotal: 10 }).idle.at(-1).reason, /no eligible/);
  const busy = plan({ ...base, busy: true });
  assert.equal(busy.dispatch.length + busy.starting.length, 0);
});

test("the supervisor writes dispatch.json and supervisor.json (signed-out fixture, starts nothing)", async (t) => {
  const f = fixture(t, [["R9", "pending", "-", "robustness"], ["ZA", "active", "claude"]]);
  f.bin("claude", "echo '{}'");
  f.bin("codex", "exit 1");
  const child = spawn(process.execPath, ["scripts/agent-supervisor.mjs"], { cwd: f.dir, env: f.env, stdio: "ignore" });
  t.after(() => child.kill());
  const state = join(f.dir, "docs/parallel/supervisor.json");
  for (let i = 0; i < 300 && !existsSync(state); i++) await new Promise((r) => setTimeout(r, 100));
  const sup = JSON.parse(readFileSync(state, "utf8"));
  const dispatch = JSON.parse(readFileSync(join(f.dir, "docs/parallel/dispatch.json"), "utf8"));
  assert.deepEqual(sup.assignments.map((a) => a.id), ["ZA"]);
  assert.equal(sup.eligible.claude, 1);
  assert.ok(sup.idle.every((i) => i.reason));
  if (!sup.holding) assert.deepEqual(dispatch.dispatch.map((d) => d.id), ["R9"]);
});

for (const [name, pid, stolen] of [["a live owner it may not signal", 1, false], ["an unverifiable owner", "?", false], ["a live owner", process.pid, false], ["a dead owner", 999999, true]]) {
  test(`with-lock: ${name} ${stolen ? "is taken over" : "keeps the lock"}`, async (t) => {
    const f = fixture(t, []);
    const lock = join(f.dir, "heavy.lock");
    mkdirSync(lock);
    writeFileSync(`${lock}.owner`, `${pid} other 00:00\n`);
    const child = spawn("bash", ["scripts/with-lock.sh", "test", "--", "touch", "ran"], { cwd: f.dir, env: { ...f.env, HEAVY_LOCK: lock }, stdio: "ignore" });
    const exited = new Promise((done) => child.on("exit", done));
    await Promise.race([exited, new Promise((r) => setTimeout(r, 1500))]);
    child.kill();
    assert.equal(existsSync(join(f.dir, "ran")), stolen);
    if (!stolen) assert.equal(readFileSync(`${lock}.owner`, "utf8"), `${pid} other 00:00\n`);
  });
}

test("the handoff counts tasks of every prefix", (t) => {
  const f = fixture(t, [["TM1", "active", "claude"], ["R01a", "active", "claude"], ["W1", "done", "-"], ["S01", "pending", "-"], ["C01", "blocked", "-"]]);
  execFileSync("git", ["-C", f.dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"]);
  execFileSync(process.execPath, ["scripts/handoff.mjs"], { cwd: f.dir, env: f.env });
  const text = readFileSync(join(f.dir, ".ai/work/reports/HANDOFF.md"), "utf8");
  assert.match(text, /Queue: 1 done, 2 active, 1 pending, 1 blocked or failed/);
  assert.match(text, /- R01a claude/);
});
