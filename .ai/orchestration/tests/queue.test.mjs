/* Queue behaviour with an isolated temporary database and a fake clock. Simulated: no real provider is called. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb, getMeta } from "../db.mjs";
import { Queue, QueueError } from "../queue.mjs";
import { loadConfig } from "../config.mjs";

process.env.AI_WORK_DIR = mkdtempSync(join(tmpdir(), "ai-q-"));
const cfg = loadConfig();
let clock = 1_000_000;
const mk = (extra = {}) => new Queue(openDb(join(mkdtempSync(join(tmpdir(), "ai-db-")), "q.db")), { config: { capabilities: cfg.capabilities, sharedPaths: cfg.sharedPaths, ...extra }, now: () => clock });
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };

test("dependencies: a task waits until its dependency is verified", () => {
  const q = mk();
  q.add({ id: "A", title: "first", capabilities: ["backend"] });
  q.add({ id: "B", title: "second", deps: ["A"] });
  assert.equal(q.get("B").status, "PENDING");
  q.claim("A", "w1");
  q.submit("A", { evidence: "ok" });
  assert.equal(q.get("A").status, "COMPLETED");
  assert.equal(q.promote(), 1);
  assert.equal(q.get("B").status, "READY");
});

test("dependency cycles are refused", () => {
  const q = mk();
  q.add({ id: "A", title: "a" });
  q.add({ id: "B", title: "b", deps: ["A"] });
  q.db.prepare("UPDATE tasks SET deps='[\"A2\"]' WHERE id='A'").run(); // A now waits for a task that does not exist yet
  assert.equal(code(() => q.add({ id: "A2", title: "a2", deps: ["B"] })), "CYCLE"); // A2 -> B -> A -> A2
});

test("duplicate tasks are not created twice", () => {
  const q = mk();
  const a = q.add({ title: "Fix the thing", feature: "f1" });
  const b = q.add({ title: "fix  THE thing", feature: "f1" });
  assert.equal(b.duplicate, true);
  assert.equal(b.id, a.id);
});

test("two workers cannot claim the same task; the second claim is refused", () => {
  const q = mk();
  q.add({ id: "A", title: "a" });
  q.claim("A", "w1");
  assert.equal(code(() => q.claim("A", "w2")), "NOT_READY");
});

test("claims from two processes never overlap (separate connections to one file)", () => {
  const file = join(mkdtempSync(join(tmpdir(), "ai-race-")), "q.db");
  const a = new Queue(openDb(file), { config: { capabilities: cfg.capabilities }, now: () => clock });
  const b = new Queue(openDb(file), { config: { capabilities: cfg.capabilities }, now: () => clock });
  for (let i = 0; i < 20; i++) a.add({ id: `T${i}`, title: `t${i}` });
  const got = new Set();
  for (let i = 0; i < 20; i++) {
    const t1 = a.claimNext("w1");
    const t2 = b.claimNext("w2");
    for (const t of [t1, t2]) if (t) { assert.ok(!got.has(t.id), `${t.id} claimed twice`); got.add(t.id); }
  }
  assert.equal(got.size, 20);
});

test("file ownership: overlapping paths block a second task, disjoint paths run in parallel", () => {
  const q = mk();
  q.add({ id: "A", title: "a", owns: ["learning-mode/frontend/src/components"] });
  q.add({ id: "B", title: "b", owns: ["learning-mode/frontend/src/components/ui/button.tsx"] });
  q.add({ id: "C", title: "c", owns: ["learning-mode/backend/src"] });
  q.claim("A", "w1");
  assert.equal(code(() => q.claim("B", "w2")), "OWNERSHIP");
  q.claim("C", "w2");
  assert.equal(q.get("C").status, "RUNNING");
});

test("shared resources (translations, migrations, packages) are owned automatically", () => {
  const q = mk();
  q.add({ id: "A", title: "a", owns: ["learning-mode/frontend/src/i18n/messages/kh.json"] });
  q.add({ id: "B", title: "b", owns: ["learning-mode/frontend/src/i18n/messages/en.json"] });
  assert.ok(q.get("A").owns.includes("@i18n"));
  q.claim("A", "w1");
  assert.equal(code(() => q.claim("B", "w2")), "OWNERSHIP");
});

test("a worker lost mid-task is released with its checkpoint; a live process keeps its task", () => {
  const q = mk({ leaseMs: 60_000 });
  q.add({ id: "A", title: "a" });
  q.claim("A", "w1", { pid: 4242 });
  q.checkpoint("A", "edited two files");
  clock += 5 * 60_000;
  assert.equal(q.reap({ alive: () => true })[0].action, "kept");
  assert.equal(q.get("A").status, "RUNNING");
  const r = q.reap({ alive: () => false });
  assert.equal(r[0].action, "released");
  const t = q.get("A");
  assert.equal(t.status, "READY");
  assert.equal(t.checkpoint, "edited two files");
  assert.equal(t.attempts, 0, "a lost worker is not counted as a failed attempt");
});

test("a pid-less worker that is still editing the owned files keeps its lease", () => {
  const q = mk({ leaseMs: 1000 });
  q.add({ id: "A", title: "a", owns: ["x"] });
  q.claim("A", "inapp");
  clock += 10_000;
  assert.equal(q.reap({ filesActive: () => true })[0].action, "extended");
  clock += 10_000;
  assert.equal(q.reap({ filesActive: () => false })[0].action, "released");
});

test("repeated failures end in BLOCKED, never an endless retry loop", () => {
  const q = mk();
  q.add({ id: "A", title: "a", maxAttempts: 2 });
  q.claim("A", "w1");
  q.fail("A", "boom 1", { worker: "w1" });
  assert.equal(q.get("A").status, "READY");
  q.claim("A", "w2");
  q.fail("A", "boom 2", { worker: "w2" });
  assert.equal(q.get("A").status, "BLOCKED");
  assert.match(q.get("A").blocking_reason, /retries exhausted/);
});

test("a worker that fails twice on a task is excluded from it", () => {
  const q = mk();
  q.add({ id: "A", title: "a", maxAttempts: 5 });
  for (let i = 0; i < 2; i++) { q.claim("A", "w1"); q.fail("A", "x", { worker: "w1" }); }
  assert.ok(q.get("A").excluded_workers.includes("w1"));
  assert.equal(code(() => q.claim("A", "w1")), "EXCLUDED");
});

test("review gate: the implementer cannot review its own work; a failed review reopens the task", () => {
  const q = mk();
  q.add({ id: "D", title: "develop", gates: ["review", "test"], owns: ["src/a"] });
  q.claim("D", "w1");
  q.submit("D", { evidence: "implemented" });
  assert.equal(q.get("D").status, "REVIEW");
  const gate = q.list({ parent: "D" })[0];
  assert.equal(gate.gate, "review");
  assert.equal(code(() => q.claim(gate.id, "w1")), "EXCLUDED");
  q.claim(gate.id, "w2");
  q.submit(gate.id, { result: "fail", note: "duplicate code", evidence: "diff read" });
  assert.equal(q.get("D").status, "READY");
  assert.match(q.get("D").checkpoint, /review failed: duplicate code/);
  q.claim("D", "w1");
  q.submit("D", { evidence: "fixed" });
  const g2 = q.list({ parent: "D", status: "READY" })[0];
  q.claim(g2.id, "w3");
  q.submit(g2.id, { result: "pass", evidence: "ok" });
  assert.equal(q.get("D").status, "TESTING");
  const t = q.list({ parent: "D", status: "READY" })[0];
  assert.equal(t.gate, "test");
  q.claim(t.id, "w2");
  q.submit(t.id, { result: "pass", evidence: "tests green" });
  assert.equal(q.get("D").status, "COMPLETED");
  assert.equal(q.get("D").verification.filter((v) => v.result === "pass").length >= 2, true);
});

test("illegal transitions are refused; a blocked task is skipped until it is unblocked", () => {
  const q = mk();
  q.add({ id: "A", title: "a" });
  assert.equal(code(() => q.submit("A", {})), "NOT_RUNNING");
  q.block("A", "waiting for the owner");
  assert.equal(q.claimNext("w1"), null);
  q.unblock("A");
  assert.equal(q.claimNext("w1").id, "A");
  assert.equal(code(() => q.block("MISSING", "x")), "NOT_FOUND");
});

test("browser tasks are deferred to the owner unless browser runs are allowed", () => {
  const q = mk();
  const r = q.add({ id: "V", title: "screenshots", needs: ["browser"] });
  assert.equal(r.status, "BLOCKED");
  assert.match(q.get("V").blocking_reason, /deferred to owner/);
  const q2 = mk({ browserAllowed: true });
  assert.equal(q2.add({ id: "V", title: "screenshots", needs: ["browser"] }).status, "READY");
});

test("unknown capabilities are rejected", () => {
  assert.equal(code(() => mk().add({ title: "x", capabilities: ["telepathy"] })), "INVALID");
});

test("priority orders READY tasks; filters work", () => {
  const q = mk();
  q.add({ id: "L", title: "low", priority: 10, role: "qa" });
  q.add({ id: "H", title: "high", priority: 90, role: "backend" });
  assert.deepEqual(q.list({ status: "ready" }).map((t) => t.id), ["H", "L"]);
  assert.deepEqual(q.list({ role: "qa" }).map((t) => t.id), ["L"]);
  assert.equal(q.claimNext("w").id, "H");
});

test("state survives a restart: a new Queue on the same file sees running tasks and checkpoints", () => {
  const file = join(mkdtempSync(join(tmpdir(), "ai-restart-")), "q.db");
  const a = new Queue(openDb(file), { config: { capabilities: cfg.capabilities }, now: () => clock });
  a.add({ id: "A", title: "a" });
  a.claim("A", "w1", { pid: 99999 });
  a.checkpoint("A", "halfway");
  const b = new Queue(openDb(file), { config: { capabilities: cfg.capabilities }, now: () => clock });
  assert.equal(b.get("A").checkpoint, "halfway");
  assert.equal(b.reap({ alive: () => false })[0].action, "released");
  assert.equal(b.get("A").status, "READY");
  assert.equal(getMeta(b.db, "none", "x"), "x");
});
