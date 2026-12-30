/* Coordinator + scheduler. One coordinator lease controls the queue; any eligible worker identity may hold it.
 * tick(): refresh worker states, reap lost tasks, promote ready tasks, pick the worker count from machine readings,
 * start headless runs for READY tasks, and turn each run's outcome into a queue transition. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT, delMeta, getMeta, isAlive, logEvent, reportFile, setMeta, tx, workDir } from "./db.mjs";
import { ADAPTERS } from "./adapters/index.mjs";
import { nextConcurrency, readResources } from "./resources.mjs";
import { classify } from "./workers.mjs";

export function acquireCoordinator(db, id, { ttlMs = 120_000, now = Date.now, pid = process.pid, alive = isAlive } = {}) {
  return tx(db, () => {
    const cur = getMeta(db, "coordinator");
    if (cur && cur.id !== id && cur.until > now() && alive(cur.pid)) return { ok: false, holder: cur };
    setMeta(db, "coordinator", { id, pid, until: now() + ttlMs, since: cur?.id === id ? cur.since : now() });
    return { ok: true, holder: { id, pid } };
  });
}
export function releaseCoordinator(db, id) {
  tx(db, () => {
    const cur = getMeta(db, "coordinator");
    if (cur?.id === id) delMeta(db, "coordinator");
  });
}

export function buildPrompt(task, cfg) {
  const group = task.role ? `You act as the ${task.role} group (see WORKFLOW.md).` : "";
  return [
    `Read CLAUDE.md, .ai/PROJECT.md, .ai/MEMORY.md and .ai/standards/rules.md; load only the skill and standards your task needs. ${group}`,
    `You are doing task ${task.id}: ${task.title}.`,
    task.description && `Description: ${task.description}`,
    task.acceptance.length && `Acceptance criteria: ${task.acceptance.join("; ")}`,
    task.owns.length && `You own ONLY these files or areas (edit nothing else): ${task.owns.join(", ")}.`,
    task.checkpoint && `Checkpoint from an earlier attempt (continue from it, do not redo it): ${task.checkpoint}`,
    `Do not commit or push; the coordinator integrates. Run heavy jobs through bash scripts/with-lock.sh. Never weaken a test; report what was not verified as not verified.`,
    `Finish by writing ${reportFile(task.id).replace(ROOT + "/", "")} with what changed, the evidence (commands and results) and a last line RESULT: done or RESULT: blocked <reason>.`,
  ].filter(Boolean).join("\n");
}

export class Scheduler {
  constructor({ db, queue, workers, cfg, now = Date.now, resources = readResources, log = () => {} }) {
    Object.assign(this, { db, queue, workers, cfg, now, resources, log });
    this.runs = new Map(); // task id -> {child, worker, startedAt, out}
    this.target = cfg.concurrency?.start ?? 3;
    this.lastScale = 0;
    this.stopping = false;
  }

  async probeAll() {
    for (const w of this.workers.all()) {
      if (!w.enabled) continue;
      if (this.workers.active(w.id) > 0 && w.state === "BUSY") continue;
      const adapter = ADAPTERS[w.provider];
      if (!adapter) {
        this.workers.set(w.id, "UNAVAILABLE", { reason: `no adapter for provider ${w.provider}` });
        continue;
      }
      const p = await adapter.probe(w);
      // a worker that is limited keeps its state until the retry time the provider reported
      if (w.state === "RATE_LIMITED" && w.retry_at && w.retry_at > this.now() && p.state === "AVAILABLE") continue;
      this.workers.set(w.id, p.state, { reason: p.reason, retryAt: p.retryAt, capacity: p.capacity });
    }
  }

  /** Workers allowed by the heaviest open feature (QUICK 1, STANDARD 2, ADVANCED 4, FULL 5); no feature recorded: the configured target. */
  modeCap() {
    const open = new Set(this.queue.list({ status: ["PENDING", "READY", "RUNNING", "REVIEW", "TESTING", "NEEDS_FIX"] }).map((t) => t.feature_id));
    const caps = [...open].map((f) => this.cfg.modes?.[getMeta(this.db, `feature:${f}`)?.mode]).filter(Boolean);
    return caps.length ? Math.max(...caps) : this.cfg.concurrency?.max ?? 5;
  }

  /** Highest-priority provider first (codex, antigravity, claude by default), then by id. Chosen again for every task, so a
   *  provider that returns is used at the next task boundary; a running worker is never interrupted for it. */
  byPriority() {
    return [...this.workers.all()].sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
  }

  /** Which provider is primary now, which are fallbacks, and why others are out. */
  providerStatus() {
    const rows = this.byPriority().map((w) => ({ id: w.id, provider: w.provider, rank: w.rank, state: w.enabled ? w.state : "DISABLED", reason: w.reason, resetAt: w.retry_at ?? null, canSpawn: !!ADAPTERS[w.provider]?.spawnSpec(w, { id: "x" }, "") }));
    const usable = rows.filter((r) => r.state === "AVAILABLE" || r.state === "BUSY");
    const primary = usable.find((r) => r.canSpawn) ?? usable[0] ?? null;
    return { primary: primary?.provider ?? null, fallbacks: [...new Set(usable.filter((r) => r.provider !== primary?.provider).map((r) => r.provider))], rows };
  }

  heavyRunning() {
    return this.queue.list({ status: ["RUNNING"] }).filter((t) => t.needs.includes("heavy")).length;
  }

  scale() {
    if (this.now() - this.lastScale < (this.cfg.concurrency.changeEverySeconds ?? 60) * 1000) return null;
    const res = this.resources();
    const queued = this.queue.list({ status: "READY" }).length + this.runs.size;
    const d = nextConcurrency({ current: this.target, res, cfg: this.cfg, queued });
    this.lastScale = this.now();
    if (d.target !== this.target) {
      const entry = { at: new Date(this.now()).toISOString(), from: this.target, to: d.target, action: d.action, why: d.why };
      this.target = d.target;
      logEvent("scale", entry, this.now());
      this.log(`workers ${entry.from} -> ${entry.to}: ${d.why || d.action}`);
    }
    setMeta(this.db, "resources", { ...res, at: this.now(), target: this.target });
    return d;
  }

  /** One scheduling pass. Returns what it did (for tests and `ai status`). */
  async tick({ probe = true } = {}) {
    const did = { reaped: [], promoted: 0, started: [], skipped: [] };
    this.workers.sync();
    if (probe) await this.probeAll();
    this.workers.refresh();
    did.reaped = this.queue.reap({ alive: (pid) => isAlive(pid) });
    did.promoted = this.queue.promote();
    this.scale();
    if (this.stopping || getMeta(this.db, "paused", false)) return did;
    const cap = Math.min(this.modeCap(), Math.max(1, this.target - 1)); // the coordinator counts within the active-agent limit
    for (const task of this.queue.list({ status: "READY" })) {
      if (this.runs.size >= Math.min(this.target, cap)) break;
      let started = false;
      for (const w of this.byPriority()) {
        const adapter = ADAPTERS[w.provider];
        const spec = adapter?.spawnSpec(w, task, "");
        if (!spec) continue; // works from its own session: it claims through `ai task claim`
        const e = this.workers.eligible(w, task, { heavyRunning: this.heavyRunning() });
        if (!e.ok) {
          did.skipped.push({ task: task.id, worker: w.id, why: e.why });
          continue;
        }
        try {
          this.queue.claim(task.id, w.id, { pid: null });
        } catch (err) {
          did.skipped.push({ task: task.id, worker: w.id, why: err.message });
          break; // another task holds its files, or it is no longer READY
        }
        this.start(task.id, w, adapter);
        did.started.push({ task: task.id, worker: w.id });
        started = true;
        break;
      }
      if (!started) continue;
    }
    return did;
  }

  start(taskId, w, adapter) {
    const task = this.queue.get(taskId);
    const spec = adapter.spawnSpec(w, task, buildPrompt(task, this.cfg));
    const logDir = join(workDir(), "logs");
    mkdirSync(logDir, { recursive: true });
    const out = join(logDir, `${taskId.replace(/[^\w.-]/g, "_")}.${w.id}.log`);
    const offset = existsSync(out) ? statSync(out).size : 0; // only this run's output counts when classifying a failure
    const fd = openSync(out, "a");
    const child = spawn(spec.cmd, spec.args, { cwd: ROOT, env: { ...process.env, ...spec.env, AI_MOCK_SPEC: this.mockSpec(task) }, stdio: ["ignore", fd, fd] });
    this.queue.heartbeat(taskId, { pid: child.pid });
    this.workers.set(w.id, "BUSY", { reason: `running ${taskId}` });
    const run = { child, worker: w.id, out, offset, startedAt: this.now(), timers: [] };
    this.runs.set(taskId, run);
    const hb = setInterval(() => this.queue.heartbeat(taskId, { pid: child.pid }), 10_000);
    hb.unref();
    const limit = setTimeout(() => child.kill("SIGTERM"), (this.cfg.limits?.workerRunMinutes ?? 45) * 60_000);
    limit.unref();
    run.timers.push(hb, limit);
    run.done = new Promise((resolve) =>
      child.on("close", (code, signal) => {
        clearInterval(hb);
        clearTimeout(limit);
        this.runs.delete(taskId);
        resolve(this.finish(taskId, w, code, signal, out, "", offset, run.startedAt));
      }),
    );
    child.on("error", (e) => {
      clearInterval(hb);
      clearTimeout(limit);
      this.runs.delete(taskId);
      run.done = Promise.resolve(this.finish(taskId, w, 127, null, out, String(e.message), offset, run.startedAt));
    });
    logEvent("run-start", { task: taskId, worker: w.id, pid: child.pid }, this.now());
  }
  mockSpec(task) {
    return /\[mock:([^\]]*)\]/.exec(task.description)?.[1] ?? "ok";
  }

  /** Turn the end of a run into a queue transition. A worker that stopped is never marked done without its report. */
  finish(taskId, w, code, signal, outFile, extra = "", offset = 0, since = 0) {
    const t = this.queue.get(taskId);
    if (!t || !t.status === "RUNNING" || t.worker !== w.id) return { id: taskId, outcome: "ignored" };
    const report = reportFile(taskId);
    // a report counts only if this run wrote it: an old RESULT: done from an earlier attempt must not finish the task
    const text = existsSync(report) && statSync(report).mtimeMs >= since - 1000 ? readFileSync(report, "utf8") : "";
    const tail = (existsSync(outFile) ? readFileSync(outFile, "utf8").slice(offset) : "") + extra;
    if (code === 0 && /^RESULT: done/m.test(text)) {
      const evidence = (text.match(/^EVIDENCE: (.*)$/m)?.[1] ?? `report ${report.replace(ROOT + "/", "")}`).slice(0, 500);
      this.workers.set(w.id, "AVAILABLE", { ok: true, reason: "" });
      const r = this.queue.submit(taskId, { evidence });
      return { id: taskId, outcome: "submitted", status: r.status };
    }
    if (code === 0 && /^RESULT: blocked/m.test(text)) {
      this.workers.set(w.id, "AVAILABLE", { ok: true });
      this.queue.block(taskId, text.match(/^RESULT: blocked\s*(.*)$/m)?.[1] || "worker reported blocked");
      return { id: taskId, outcome: "blocked" };
    }
    const cause = classify(tail);
    if (cause && cause.state !== "WAITING") {
      // a provider limit or sign-in problem is not the task's fault: give the task back without counting an attempt
      this.workers.set(w.id, cause.state, { reason: cause.state === "RATE_LIMITED" ? "provider limit reached" : "sign-in needed", retryAt: cause.waitMin ? this.now() + cause.waitMin * 60_000 : null, fail: true });
      this.queue.release(taskId, `${cause.state.toLowerCase()}: run stopped (exit ${code})`);
      return { id: taskId, outcome: "released", cause: cause.state };
    }
    this.workers.set(w.id, "AVAILABLE", { fail: true, reason: `last run failed (exit ${code ?? signal})` });
    this.queue.fail(taskId, `exit ${code ?? signal} without a finished report: ${tail.trim().split("\n").slice(-2).join(" | ").slice(0, 200)}`, { worker: w.id });
    return { id: taskId, outcome: "failed" };
  }

  /** Wait for every running child (used by tests and graceful stop). */
  async drain() {
    await Promise.all([...this.runs.values()].map((r) => r.done));
  }

  /** Graceful stop: end our runs, give their tasks back with their checkpoints, release the coordinator lease. */
  async stop(id = "coordinator") {
    this.stopping = true;
    for (const [taskId, run] of this.runs) {
      run.timers.forEach(clearTimeout);
      run.child.removeAllListeners("close");
      run.child.kill("SIGTERM");
      try {
        this.queue.release(taskId, "graceful stop");
      } catch { /* already moved */ }
      this.workers.set(run.worker, "AVAILABLE", {});
    }
    this.runs.clear();
    releaseCoordinator(this.db, id);
  }
}
