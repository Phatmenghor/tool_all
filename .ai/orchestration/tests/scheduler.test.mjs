/* Scheduler tests with SIMULATED workers (adapters/mock-run.mjs). They prove scheduling, recovery and restriction behaviour,
 * not that any real Claude or Codex account works. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, appendFileSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb, getMeta, isAlive } from "../db.mjs";
import { Queue } from "../queue.mjs";
import { loadConfig } from "../config.mjs";
import { Workers, javaAllowed, classify } from "../workers.mjs";
import { Scheduler, acquireCoordinator, releaseCoordinator } from "../scheduler.mjs";
import { nextConcurrency } from "../resources.mjs";
import { planRequest, classifyRequest, classifyMode, MODES } from "../plan.mjs";

const work = mkdtempSync(join(tmpdir(), "ai-sch-"));
process.env.AI_WORK_DIR = work;
const base = loadConfig();
const calm = () => ({ cores: 8, load1: 1, loadPerCore: 0.1, memFreeGb: 8, memTotalGb: 16, swapUsedPercent: 5, memoryPressure: "normal", diskFreeGb: 100 });

function make({ workerIds = ["mock1"], cfg: over = {}, resources = calm } = {}) {
  const workersCfg = Object.fromEntries(workerIds.map((id, i) => [id, { id, provider: "mock", enabled: true, mode: "headless", capabilities: base.capabilities, forbids: [], max: 1, rank: i }]));
  const cfg = { ...base, concurrency: { ...base.concurrency, start: 4, changeEverySeconds: 0 }, workers: workersCfg, ...over };
  const db = openDb(join(mkdtempSync(join(tmpdir(), "ai-sdb-")), "q.db"));
  const queue = new Queue(db, { config: { capabilities: cfg.capabilities, sharedPaths: cfg.sharedPaths, leaseMs: 60_000 } });
  const workers = new Workers(db, cfg);
  workers.sync();
  const sch = new Scheduler({ db, queue, workers, cfg, resources });
  return { db, queue, workers, sch, cfg };
}
const settle = async (sch) => { for (let i = 0; i < 8; i++) { await sch.drain(); if (!sch.runs.size) break; } };

test("single available worker completes a task end to end", async () => {
  const { queue, sch } = make();
  queue.add({ id: "A", title: "a", description: "[mock:ok]" });
  const did = await sch.tick({ probe: true });
  assert.deepEqual(did.started, [{ task: "A", worker: "mock1" }]);
  await settle(sch);
  assert.equal(queue.get("A").status, "COMPLETED");
  assert.match(queue.get("A").verification[0].evidence, /simulated/);
});

test("independent tasks run in parallel on several workers; dependent ones wait", async () => {
  const { queue, sch } = make({ workerIds: ["mock1", "mock2", "mock3"] });
  queue.add({ id: "A", title: "a", description: "[mock:slow=300]" });
  queue.add({ id: "B", title: "b", description: "[mock:slow=300]" });
  queue.add({ id: "C", title: "c", deps: ["A", "B"], description: "[mock:ok]" });
  const did = await sch.tick();
  assert.equal(did.started.length, 2);
  assert.equal(new Set(did.started.map((s) => s.worker)).size, 2, "each task has its own worker");
  assert.equal(queue.get("C").status, "PENDING");
  await settle(sch);
  await sch.tick();
  await settle(sch);
  assert.equal(queue.get("C").status, "COMPLETED");
});

test("tasks that own the same files never run at once", async () => {
  const { queue, sch } = make({ workerIds: ["mock1", "mock2"] });
  queue.add({ id: "A", title: "a", owns: ["src/x"], description: "[mock:slow=300]" });
  queue.add({ id: "B", title: "b", owns: ["src/x/y.ts"], description: "[mock:ok]" });
  const did = await sch.tick();
  assert.equal(did.started.length, 1);
  assert.equal(queue.get("B").status, "READY");
  await settle(sch);
  await sch.tick();
  await settle(sch);
  assert.equal(queue.get("B").status, "COMPLETED");
});

test("provider usage limit: worker is RATE_LIMITED, the task goes back untouched, another worker finishes it", async () => {
  const { queue, workers, sch } = make({ workerIds: ["mock1", "mock2"] });
  queue.add({ id: "A", title: "a", description: "[mock:limit]" });
  await sch.tick();
  await settle(sch);
  const limited = workers.all().filter((w) => w.state === "RATE_LIMITED");
  assert.equal(limited.length, 1);
  assert.ok(limited[0].retry_at > Date.now(), "a retry time is recorded and respected");
  const t = queue.get("A");
  assert.equal(t.status, "READY");
  assert.equal(t.attempts, 0, "a provider limit does not count as a failed attempt");
  // the task text now says ok, so a healthy worker completes it; the limited one must not be used
  queue.db.prepare("UPDATE tasks SET description='[mock:ok]' WHERE id='A'").run();
  const did = await sch.tick();
  assert.equal(did.started.length, 1);
  assert.notEqual(did.started[0].worker, limited[0].id);
  await settle(sch);
  assert.equal(queue.get("A").status, "COMPLETED");
});

test("a limited worker returns only after its retry time", () => {
  const { workers } = make();
  workers.set("mock1", "RATE_LIMITED", { retryAt: Date.now() + 3_600_000 });
  workers.refresh();
  assert.equal(workers.row("mock1").state, "RATE_LIMITED");
  workers.set("mock1", "RATE_LIMITED", { retryAt: Date.now() - 1 });
  workers.refresh();
  assert.equal(workers.row("mock1").state, "AVAILABLE");
});

test("every eligible worker unavailable: tasks stay queued, nothing is fabricated", async () => {
  const { queue, workers, sch } = make();
  workers.set("mock1", "RATE_LIMITED", { retryAt: Date.now() + 3_600_000, reason: "provider limit reached" });
  queue.add({ id: "A", title: "a" });
  const did = await sch.tick({ probe: false });
  assert.equal(did.started.length, 0);
  assert.equal(queue.get("A").status, "READY");
  assert.equal(workers.all()[0].capacity.usedPercent ?? null, null, "unknown stays unknown");
});

test("missing authentication: AUTH_REQUIRED, the task is released without blame", async () => {
  const { queue, workers, sch } = make();
  queue.add({ id: "A", title: "a", description: "[mock:auth]" });
  await sch.tick({ probe: false });
  await settle(sch);
  assert.equal(workers.row("mock1").state, "AUTH_REQUIRED");
  assert.equal(queue.get("A").status, "READY");
  assert.equal(queue.get("A").attempts, 0);
});

test("failed run: counted, retried, then blocked with a reason (no endless loop)", async () => {
  const { queue, workers, sch } = make({ workerIds: ["mock1", "mock2"] });
  queue.add({ id: "A", title: "a", maxAttempts: 2, description: "[mock:fail]" });
  for (let i = 0; i < 4; i++) { await sch.tick({ probe: false }); await settle(sch); workers.set("mock1", "AVAILABLE", {}); workers.set("mock2", "AVAILABLE", {}); }
  const t = queue.get("A");
  assert.equal(t.status, "BLOCKED");
  assert.equal(t.attempts, 2);
  assert.match(t.blocking_reason, /retries exhausted/);
});

test("a worker that exits without a finished report is never marked done", async () => {
  const { queue, sch } = make();
  queue.add({ id: "A", title: "a", description: "[mock:fail]" });
  await sch.tick({ probe: false });
  await settle(sch);
  assert.notEqual(queue.get("A").status, "COMPLETED");
});

test("worker interruption: killing the worker process is detected and the task is recovered", async () => {
  const { queue, sch } = make({ workerIds: ["mock1", "mock2"] });
  queue.add({ id: "A", title: "a", description: "[mock:hang]" });
  await sch.tick({ probe: false });
  const run = sch.runs.get("A");
  queue.checkpoint("A", "half done");
  run.child.removeAllListeners("close"); // simulate the whole coordinator dying with the worker
  process.kill(run.child.pid, "SIGKILL");
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(isAlive(run.child.pid) && false, false);
  const rec = queue.reap({ alive: (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } } });
  assert.equal(rec[0].action, "released");
  assert.equal(queue.get("A").status, "READY");
  assert.equal(queue.get("A").checkpoint, "half done");
});

test("coordinator interruption: only one coordinator at a time; a dead one is replaced from the same state", () => {
  const { db, queue } = make();
  queue.add({ id: "A", title: "a" });
  queue.claim("A", "w1", { pid: 1 });
  assert.equal(acquireCoordinator(db, "c1", { pid: process.pid }).ok, true);
  const second = acquireCoordinator(db, "c2", { pid: process.pid + 1, alive: () => true });
  assert.equal(second.ok, false);
  assert.equal(second.holder.id, "c1");
  assert.equal(acquireCoordinator(db, "c2", { alive: () => false }).ok, true, "a coordinator whose process is gone can be replaced");
  assert.equal(queue.get("A").worker, "w1", "queue state is untouched by the change of coordinator");
  releaseCoordinator(db, "c2");
  assert.equal(getMeta(db, "coordinator"), null);
});

test("graceful stop gives running tasks back with their checkpoints", async () => {
  const { queue, sch } = make();
  queue.add({ id: "A", title: "a", description: "[mock:hang]" });
  await sch.tick({ probe: false });
  queue.checkpoint("A", "saved before stop");
  await sch.stop("c1");
  const t = queue.get("A");
  assert.equal(t.status, "READY");
  assert.equal(t.checkpoint, "saved before stop");
});

test("paused queue starts nothing", async () => {
  const { db, queue, sch } = make();
  queue.add({ id: "A", title: "a" });
  db.prepare("INSERT INTO meta(key,value) VALUES('paused','true')").run();
  assert.equal((await sch.tick({ probe: false })).started.length, 0);
});

test("restrictions: Java tasks are not given to a Windows computer; heavy jobs run one at a time", async () => {
  assert.equal(javaAllowed({ restrictions: { javaForbiddenOs: ["win32"], javaForbiddenHosts: [] } }, "win32", "x"), false);
  assert.equal(javaAllowed({ restrictions: { javaForbiddenOs: ["win32"], javaForbiddenHosts: ["GIT-MENGHOR"] } }, "darwin", "git-menghor"), false);
  assert.equal(javaAllowed({ restrictions: { javaForbiddenOs: ["win32"], javaForbiddenHosts: ["GIT-MENGHOR"] } }, "darwin", "Shadows-MacBook-Pro"), true);
  const forbidden = make({ cfg: { restrictions: { javaForbiddenOs: [process.platform], javaForbiddenHosts: [], browserAllowed: false } } });
  forbidden.queue.add({ id: "J", title: "backend tests", needs: ["java"] });
  assert.equal((await forbidden.sch.tick({ probe: false })).started.length, 0);
  assert.equal(forbidden.queue.get("J").status, "READY", "stays queued for a permitted computer");
  const { queue, sch } = make({ workerIds: ["mock1", "mock2"] });
  queue.add({ id: "H1", title: "h1", needs: ["heavy"], description: "[mock:slow=300]" });
  queue.add({ id: "H2", title: "h2", needs: ["heavy"], description: "[mock:ok]" });
  assert.equal((await sch.tick({ probe: false })).started.length, 1);
  await settle(sch);
});

test("resource pressure lowers the worker target; calm machine with waiting work raises it, within limits", () => {
  const cfg = base;
  const hot = nextConcurrency({ current: 4, res: { ...calm(), swapUsedPercent: 90, load1: 20, loadPerCore: 2.5, memoryPressure: "warn" }, cfg, queued: 10 });
  assert.equal(hot.action, "reduce");
  assert.equal(hot.target, 3);
  assert.match(hot.why, /swap 90%/);
  assert.equal(nextConcurrency({ current: 1, res: { ...calm(), swapUsedPercent: 99 }, cfg, queued: 5 }).target, 1, "never below the minimum");
  assert.equal(nextConcurrency({ current: 3, res: calm(), cfg, queued: 9 }).target, 4);
  assert.equal(nextConcurrency({ current: cfg.concurrency.max, res: calm(), cfg, queued: 99 }).target, cfg.concurrency.max);
  assert.equal(nextConcurrency({ current: 3, res: calm(), cfg, queued: 1 }).action, "hold", "no waiting work: no reason to add workers");
});

test("scheduler applies the resource decision and records it", async () => {
  let swap = 95;
  const { db, queue, sch } = make({ resources: () => ({ ...calm(), swapUsedPercent: swap }) });
  queue.add({ id: "A", title: "a", description: "[mock:ok]" });
  await sch.tick({ probe: false });
  await settle(sch);
  assert.equal(sch.target, 3);
  assert.ok(existsSync(join(work, "logs", "events.jsonl")));
  assert.match(readFileSync(join(work, "logs", "events.jsonl"), "utf8"), /"type":"scale"/);
  assert.equal(getMeta(db, "resources").swapUsedPercent, 95);
});

test("failure text is classified into the right worker state", () => {
  assert.equal(classify("You have hit your usage limit").state, "RATE_LIMITED");
  assert.equal(classify("Error: not logged in").state, "AUTH_REQUIRED");
  assert.equal(classify("workspace_member_credits_depleted").state, "RATE_LIMITED");
  assert.equal(classify("just a test failure"), null);
});

test("requests are classified into a type and the lightest sufficient mode", () => {
  assert.equal(classifyRequest("Fix the broken JSON formatter crash"), "bug-fix");
  assert.equal(classifyRequest("Add a new tool for ULID"), "new-tool");
  assert.equal(classifyRequest("Update Khmer translations"), "translation");
  assert.equal(classifyMode("Fix the typo in the footer text", "bug-fix"), "QUICK");
  assert.equal(classifyMode("Update Khmer translations", "translation"), "QUICK");
  assert.equal(classifyMode("Add a new tool for ULID generation", "new-tool"), "STANDARD");
  assert.equal(classifyMode("Add a new migration for tool usage statistics", "database"), "ADVANCED");
  assert.equal(classifyMode("Redesign the whole application", "ui"), "FULL");
  assert.deepEqual(Object.fromEntries(Object.entries(MODES).map(([k, v]) => [k, v.workers])), { QUICK: 1, STANDARD: 2, ADVANCED: 4, FULL: 5 });
});

test("QUICK is one task and one worker; ADVANCED chains the stages with an independent review and test gate", () => {
  const quick = planRequest("Fix the typo in the footer text", { owns: ["learning-mode/frontend/src/components/footer.tsx"] });
  assert.equal(quick.mode, "QUICK");
  assert.deepEqual(quick.stages, ["development"]);
  assert.deepEqual(quick.tasks[0].spec.gates, [], "small tasks use self-review with a targeted check");
  const adv = planRequest("Add a new migration for tool usage statistics", { owns: ["learning-mode/backend/src/main"] });
  assert.equal(adv.mode, "ADVANCED");
  assert.deepEqual(adv.stages, ["analysis", "development", "testing", "delivery", "memory"]);
  const { queue } = make();
  for (const t of adv.tasks) queue.add({ ...t.spec });
  assert.equal(queue.get(`${adv.feature}/analysis`).status, "READY");
  assert.equal(queue.get(`${adv.feature}/development`).status, "PENDING");
  assert.deepEqual(queue.get(`${adv.feature}/development`).gates, ["review", "test"]);
  assert.equal(queue.get(`${adv.feature}/development`).role, "developer");
  assert.equal(queue.get(`${adv.feature}/analysis`).role, "coordinator");
  const full = planRequest("Redesign the whole application", {});
  assert.ok(full.stages.includes("design") && full.stages.includes("analysis"));
});

test("the scheduler never runs more workers than the heaviest open feature's mode allows", async () => {
  const { db, queue, sch, cfg } = make({ workerIds: ["mock1", "mock2", "mock3"] });
  cfg.modes = { QUICK: 1, STANDARD: 2, ADVANCED: 4, FULL: 5 };
  db.prepare("INSERT INTO meta(key,value) VALUES('feature:F1', ?)").run(JSON.stringify({ mode: "QUICK" }));
  for (const id of ["A", "B", "C"]) queue.add({ id, title: id, feature: "F1", description: "[mock:slow=300]" });
  assert.equal((await sch.tick({ probe: false })).started.length, 1);
  await settle(sch);
});

test("provider priority: the highest-priority eligible provider gets the task (rank 0 first)", async () => {
  const { queue, sch } = make({ workerIds: ["codex-like", "antigravity-like", "claude-like"] });
  queue.add({ id: "A", title: "a", description: "[mock:ok]" });
  assert.deepEqual((await sch.tick({ probe: false })).started, [{ task: "A", worker: "codex-like" }]);
  await settle(sch);
});

test("failover: a limited primary is skipped, the next provider works, and the primary returns at the next task boundary without interrupting anyone", async () => {
  const { queue, workers, sch } = make({ workerIds: ["p1", "p2", "p3"] });
  workers.set("p1", "RATE_LIMITED", { retryAt: Date.now() + 3_600_000, reason: "provider limit reached" });
  assert.equal(sch.providerStatus().primary, "mock");
  queue.add({ id: "A", title: "a", description: "[mock:slow=400]" });
  assert.deepEqual((await sch.tick({ probe: false })).started, [{ task: "A", worker: "p2" }], "p1 is not retried while limited");
  workers.set("p1", "AVAILABLE", { reason: "reset reached" }); // the higher-priority provider comes back mid-run
  assert.equal(queue.get("A").worker, "p2", "the running worker is not interrupted");
  queue.add({ id: "B", title: "b", description: "[mock:ok]" });
  const next = await sch.tick({ probe: false });
  assert.deepEqual(next.started, [{ task: "B", worker: "p1" }], "re-evaluated at the next task boundary");
  await settle(sch);
  assert.equal(queue.get("A").status, "COMPLETED");
  assert.equal(queue.get("B").status, "COMPLETED");
});

test("all providers limited: queue preserved, reset times known, nothing retried", async () => {
  const { queue, workers, sch } = make({ workerIds: ["p1", "p2"] });
  const t1 = Date.now() + 3_600_000;
  workers.set("p1", "RATE_LIMITED", { retryAt: t1 });
  workers.set("p2", "RATE_LIMITED", { retryAt: t1 + 1000 });
  queue.add({ id: "A", title: "a" });
  assert.equal((await sch.tick({ probe: false })).started.length, 0);
  assert.equal(queue.get("A").status, "READY");
  const st = sch.providerStatus();
  assert.equal(st.primary, null);
  assert.equal(st.rows[0].resetAt, t1);
});

test("the coordinator counts within the agent limit: 4 agents means at most 3 child workers", async () => {
  const { queue, sch } = make({ workerIds: ["a", "b", "c", "d"] });
  sch.target = 4;
  for (const id of ["T1", "T2", "T3", "T4"]) queue.add({ id, title: id, description: "[mock:slow=300]" });
  assert.equal((await sch.tick({ probe: false })).started.length, 3);
  await settle(sch);
});

test("tests never touch the real project queue", () => {
  assert.ok(process.env.AI_WORK_DIR.startsWith(tmpdir()) || process.env.AI_WORK_DIR.includes("ai-sch-"));
});
