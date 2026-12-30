/* The shared task queue: states, dependencies, atomic claims, file ownership, leases, gates (independent review and test).
 * All reads and writes go through this class; every mutation is one immediate transaction. */
import { isAlive, logEvent, tx } from "./db.mjs";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const STATES = ["PENDING", "READY", "RUNNING", "REVIEW", "TESTING", "NEEDS_FIX", "BLOCKED", "VERIFIED", "COMPLETED"];
const NEXT = {
  PENDING: ["READY", "BLOCKED"],
  READY: ["RUNNING", "BLOCKED", "PENDING"],
  RUNNING: ["REVIEW", "TESTING", "NEEDS_FIX", "BLOCKED", "READY", "VERIFIED"],
  REVIEW: ["TESTING", "NEEDS_FIX", "VERIFIED", "BLOCKED", "READY"],
  TESTING: ["VERIFIED", "NEEDS_FIX", "BLOCKED", "REVIEW"],
  NEEDS_FIX: ["READY", "BLOCKED"],
  BLOCKED: ["PENDING", "READY"],
  VERIFIED: ["COMPLETED", "NEEDS_FIX"],
  COMPLETED: [],
};
/** A task in one of these states holds its files: nobody else may edit them. */
export const HOLDING = ["RUNNING", "REVIEW", "TESTING"];
const SATISFIED = ["VERIFIED", "COMPLETED"];
const JSON_COLS = ["acceptance", "capabilities", "needs", "deps", "owns", "gates", "excluded_workers", "fail_log", "verification"];

export class QueueError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    Object.assign(this, extra);
  }
}

const norm = (p) => {
  if (p.startsWith("@")) return p.toLowerCase();
  let q = p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  const star = q.search(/[*?[]/);
  if (star >= 0) q = q.slice(0, star).replace(/\/[^/]*$/, ""); // a glob owns its fixed directory prefix
  return q;
};
/** Two ownership entries conflict when equal or when one is inside the other. */
export const overlaps = (a, b) => a === b || (!a.startsWith("@") && !b.startsWith("@") && (a === "" || b === "" || a.startsWith(b + "/") || b.startsWith(a + "/")));

const parse = (row) => {
  if (!row) return null;
  const t = { ...row };
  for (const c of JSON_COLS) t[c] = JSON.parse(t[c] ?? "[]");
  return t;
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export class Queue {
  constructor(db, { config = {}, now = Date.now } = {}) {
    this.db = db;
    this.now = now;
    this.cfg = {
      leaseMs: 15 * 60_000,
      maxAttempts: 3,
      capabilities: [],
      sharedPaths: {},
      browserAllowed: false,
      ...config,
    };
  }

  /* ---------- reads ---------- */
  get(id) {
    return parse(this.db.prepare("SELECT * FROM tasks WHERE id=?").get(id));
  }
  list({ status, worker, role, feature, module, priority, parent } = {}) {
    const where = [];
    const args = [];
    const add = (sql, v) => (where.push(sql), args.push(v));
    if (status && [].concat(status).length) {
      const list = [].concat(status).map((x) => x.toUpperCase());
      where.push(`status IN (${list.map(() => "?").join(",")})`);
      args.push(...list);
    }
    if (worker) add("worker=?", worker);
    if (role) add("role=?", role);
    if (feature) add("feature_id=?", feature);
    if (module) add("module LIKE ?", `${module}%`);
    if (priority !== undefined) add("priority>=?", Number(priority));
    if (parent) add("parent=?", parent);
    const sql = `SELECT * FROM tasks ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY priority DESC, created_at ASC, id ASC`;
    return this.db.prepare(sql).all(...args).map(parse);
  }
  counts() {
    const out = Object.fromEntries(STATES.map((s) => [s, 0]));
    for (const r of this.db.prepare("SELECT status, COUNT(*) n FROM tasks GROUP BY status").all()) out[r.status] = r.n;
    return out;
  }
  /** Who holds a file or resource that overlaps these entries (other than `exceptId`). */
  conflicts(owns, exceptId = "") {
    const mine = owns.map(norm);
    const out = [];
    const rows = this.db.prepare(`SELECT id, owns, worker, status FROM tasks WHERE status IN (${HOLDING.map(() => "?").join(",")}) AND id<>?`).all(...HOLDING, exceptId);
    for (const r of rows) {
      const theirs = JSON.parse(r.owns).map(norm);
      const hit = mine.find((m) => theirs.some((t) => overlaps(m, t)));
      if (hit !== undefined) out.push({ id: r.id, worker: r.worker, status: r.status, path: hit });
    }
    return out;
  }

  /* ---------- writes ---------- */
  _patch(id, patch) {
    const cols = Object.keys(patch);
    const vals = cols.map((c) => (JSON_COLS.includes(c) ? JSON.stringify(patch[c]) : patch[c]));
    this.db.prepare(`UPDATE tasks SET ${cols.map((c) => `${c}=?`).join(",")}, updated_at=? WHERE id=?`).run(...vals, this.now(), id);
  }
  _move(task, to, patch = {}) {
    if (!NEXT[task.status].includes(to)) throw new QueueError("BAD_TRANSITION", `${task.id}: ${task.status} -> ${to} is not allowed`);
    this._patch(task.id, { status: to, ...patch });
    logEvent("task", { id: task.id, from: task.status, to, worker: patch.worker ?? task.worker }, this.now());
  }
  _need(id) {
    const t = this.get(id);
    if (!t) throw new QueueError("NOT_FOUND", `no task ${id}`);
    return t;
  }

  add(spec) {
    return tx(this.db, () => {
      const title = String(spec.title ?? "").trim();
      if (!title) throw new QueueError("INVALID", "a task needs a title");
      const known = this.cfg.capabilities;
      const caps = [].concat(spec.capabilities ?? []);
      for (const c of caps) if (known.length && !known.includes(c)) throw new QueueError("INVALID", `unknown capability "${c}" (known: ${known.join(", ")})`);
      const owns = [...new Set([].concat(spec.owns ?? []).map(norm))];
      for (const [resource, paths] of Object.entries(this.cfg.sharedPaths))
        if (owns.some((o) => paths.some((p) => overlaps(o, norm(p)))) && !owns.includes(resource)) owns.push(resource);
      const feature = spec.feature ?? "";
      const dedupe = `${feature}|${slug(title)}`;
      const dup = this.db.prepare("SELECT id FROM tasks WHERE dedupe_key=? AND status<>'COMPLETED'").get(dedupe);
      if (dup && !spec.id) return { id: dup.id, duplicate: true };
      const id = spec.id ?? `T${String(this._counter()).padStart(3, "0")}`;
      if (this.get(id)) throw new QueueError("DUPLICATE", `task ${id} already exists`);
      const deps = [].concat(spec.deps ?? []);
      this._assertNoCycle(id, deps);
      const needs = [].concat(spec.needs ?? []);
      const t = this.now();
      let status = deps.every((d) => this.get(d) && SATISFIED.includes(this.get(d).status)) ? "READY" : "PENDING";
      let reason = "";
      if (needs.includes("browser") && !this.cfg.browserAllowed) {
        status = "BLOCKED";
        reason = "deferred to owner: browser runs are not permitted unless the owner asks (see .ai/standards/rules.md)";
      }
      const module = owns.find((o) => !o.startsWith("@"))?.split("/").slice(0, 2).join("/") ?? "";
      this.db
        .prepare(
          `INSERT INTO tasks(id,feature_id,title,description,acceptance,role,capabilities,needs,priority,deps,owns,module,gates,parent,gate,status,
           max_attempts,excluded_workers,blocking_reason,dedupe_key,implementer,stage,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          id, feature, title, spec.description ?? "", JSON.stringify([].concat(spec.acceptance ?? [])), spec.role ?? "", JSON.stringify(caps),
          JSON.stringify(needs), Number(spec.priority ?? 50), JSON.stringify(deps), JSON.stringify(owns), module,
          JSON.stringify([].concat(spec.gates ?? [])), spec.parent ?? null, spec.gate ?? null, status,
          Number(spec.maxAttempts ?? this.cfg.maxAttempts), JSON.stringify([].concat(spec.excluded ?? [])), reason, dedupe, spec.implementer ?? null, spec.stage ?? (spec.gate === "review" ? "review" : spec.gate ? "testing" : ""), t, t,
        );
      logEvent("task-add", { id, status, title }, t);
      return { id, status, duplicate: false };
    });
  }
  _counter() {
    const row = this.db.prepare("SELECT value FROM meta WHERE key='task_counter'").get();
    const n = (row ? JSON.parse(row.value) : 0) + 1;
    this.db.prepare("INSERT INTO meta(key,value) VALUES('task_counter',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(n));
    return n;
  }
  _assertNoCycle(id, deps) {
    const seen = new Set();
    const visit = (d) => {
      if (d === id) throw new QueueError("CYCLE", `dependency cycle through ${id}`);
      if (seen.has(d)) return;
      seen.add(d);
      for (const e of this.get(d)?.deps ?? []) visit(e);
    };
    deps.forEach(visit);
  }

  /** PENDING tasks whose dependencies are all done become READY. */
  promote() {
    return tx(this.db, () => {
      let n = 0;
      for (const t of this.list({ status: "PENDING" })) {
        if (t.deps.every((d) => SATISFIED.includes(this.get(d)?.status))) {
          this._move(t, "READY");
          n++;
        }
      }
      return n;
    });
  }

  /** Atomically take a READY task for a worker. Refuses a task another running task's files overlap. */
  claim(id, worker, { pid = null, leaseMs } = {}) {
    return tx(this.db, () => {
      const t = this._need(id);
      if (t.status !== "READY") throw new QueueError("NOT_READY", `${id} is ${t.status}, not READY`);
      if (t.excluded_workers.includes(worker)) throw new QueueError("EXCLUDED", `${worker} may not take ${id} (independent review or repeated failure)`);
      const clash = this.conflicts(t.owns, id);
      if (clash.length) throw new QueueError("OWNERSHIP", `${id} needs ${clash[0].path}, held by ${clash[0].id} (${clash[0].worker ?? "unassigned"})`, { holders: clash });
      const now = this.now();
      this._move(t, "RUNNING", {
        worker, pid, attempts: t.attempts + 1, heartbeat_at: now, lease_until: now + (leaseMs ?? this.cfg.leaseMs), blocking_reason: "", started_at: now,
        implementer: t.gate ? t.implementer : worker,
      });
      return this.get(id);
    });
  }
  /** First READY task this worker may take (capabilities are checked by the caller's predicate). */
  claimNext(worker, ok = () => true, opts) {
    for (const t of this.list({ status: "READY" })) {
      if (!ok(t)) continue;
      try {
        return this.claim(t.id, worker, opts);
      } catch (e) {
        if (!(e instanceof QueueError)) throw e;
      }
    }
    return null;
  }

  heartbeat(id, { pid, leaseMs } = {}) {
    return tx(this.db, () => {
      const t = this._need(id);
      if (t.status !== "RUNNING") return t;
      const now = this.now();
      const patch = { heartbeat_at: now, lease_until: now + (leaseMs ?? this.cfg.leaseMs) };
      if (pid) patch.pid = pid;
      this._patch(id, patch);
      return this.get(id);
    });
  }
  checkpoint(id, text) {
    return tx(this.db, () => {
      const t = this._need(id);
      this._patch(id, { checkpoint: String(text).slice(0, 4000) });
      if (t.status === "RUNNING") this.heartbeat(id);
      return this.get(id);
    });
  }

  /** Implementation finished: go to the next gate (review, test) or straight to VERIFIED and COMPLETED. For a gate task, `result` is pass or fail. */
  submit(id, { evidence, result = "pass", note = "", forceReview = false } = {}) {
    return tx(this.db, () => {
      const t = this._need(id);
      if (t.status !== "RUNNING") throw new QueueError("NOT_RUNNING", `${id} is ${t.status}; only a running task can be submitted`);
      const now = this.now();
      const ver = [...t.verification];
      if (evidence) ver.push({ at: now, by: t.worker, kind: t.gate ?? "implementation", result, evidence: String(evidence).slice(0, 1000) });
      if (t.gate) return this._finishGate(t, result, note, ver);
      if (result === "fail") return this._reopen(t, `submitted as failed: ${note}`, ver);
      const gates = forceReview && !t.gates.includes("review") ? ["review", ...t.gates] : t.gates;
      return this._advance(t, gates, ver, t.worker);
    });
  }
  _advance(task, gates, ver, implementer) {
    const next = gates.find((g) => !task.verification.some((v) => v.kind === g && v.result === "pass") && !ver.some((v) => v.kind === g && v.result === "pass"));
    if (next) {
      const status = next === "review" ? "REVIEW" : "TESTING";
      this._move(task, status, { verification: ver, worker: null, pid: null, lease_until: null, implementer, gates });
      this._spawnGate(task, next, implementer);
      return this.get(task.id);
    }
    this._move(task, "VERIFIED", { verification: ver, completed_at: null, worker: task.worker, pid: null, lease_until: null });
    this._patch(task.id, { status: "COMPLETED", completed_at: this.now() });
    return this.get(task.id);
  }
  _spawnGate(parent, gate, implementer) {
    const role = gate === "review" ? "reviewer" : "qa";
    this.add({
      id: `${parent.id}:${gate}:${parent.attempts}`, feature: parent.feature_id, title: `${gate === "review" ? "Independent review" : "Test"}: ${parent.title}`,
      description: `${gate === "review" ? "Review" : "Test"} the work of task ${parent.id} (files: ${parent.owns.join(", ") || "see checkpoint"}). Checkpoint of the implementer: ${parent.checkpoint}`,
      role, capabilities: [gate === "review" ? "review" : "testing"], priority: parent.priority + 5, parent: parent.id, gate,
      excluded: gate === "review" ? [implementer].filter(Boolean) : [], implementer, needs: gate === "test" ? parent.needs.filter((n) => n !== "browser") : [],
    });
  }
  _finishGate(gateTask, result, note, ver) {
    const parent = this._need(gateTask.parent);
    this._move(gateTask, "VERIFIED", { verification: ver });
    this._patch(gateTask.id, { status: "COMPLETED", completed_at: this.now(), pid: null, lease_until: null });
    const vlog = [...parent.verification, { at: this.now(), by: gateTask.worker, kind: gateTask.gate, result, evidence: note.slice(0, 1000) }];
    if (result === "fail") return this._reopen(parent, `${gateTask.gate} failed: ${note}`, vlog, true);
    return this._advance({ ...parent, verification: vlog }, parent.gates, vlog, parent.implementer);
  }
  /** Work came back with a defect: NEEDS_FIX, then READY for any eligible worker. */
  _reopen(task, reason, ver, fromGate = false) {
    if (task.status === "RUNNING") this._move(task, "NEEDS_FIX", { verification: ver, checkpoint: reason, worker: null, pid: null, lease_until: null });
    else this._move(task, "NEEDS_FIX", { verification: ver, checkpoint: reason, worker: null, pid: null, lease_until: null });
    const t = this._need(task.id);
    if (t.attempts >= t.max_attempts + (fromGate ? 1 : 0)) {
      this._move(t, "BLOCKED", { blocking_reason: `needs a decision: ${reason} (attempts used: ${t.attempts})` });
    } else this._move(t, "READY", {});
    return this.get(task.id);
  }

  /** A worker could not finish. attempts were counted at claim; too many failures block the task instead of looping. */
  fail(id, reason, { worker, countFailure = true } = {}) {
    return tx(this.db, () => {
      const t = this._need(id);
      if (t.status !== "RUNNING") throw new QueueError("NOT_RUNNING", `${id} is ${t.status}`);
      const log = [...t.fail_log, { at: this.now(), worker: worker ?? t.worker, reason: String(reason).slice(0, 300) }];
      const by = log.filter((f) => f.worker === (worker ?? t.worker)).length;
      const excluded = by >= 2 ? [...new Set([...t.excluded_workers, worker ?? t.worker])] : t.excluded_workers;
      const patch = { fail_log: log, excluded_workers: excluded, worker: null, pid: null, lease_until: null, checkpoint: t.checkpoint };
      if (!countFailure) patch.attempts = Math.max(0, t.attempts - 1);
      const attempts = patch.attempts ?? t.attempts;
      if (attempts >= t.max_attempts) this._move(t, "BLOCKED", { ...patch, blocking_reason: `retries exhausted: ${reason}` });
      else this._move(t, "READY", patch);
      return this.get(id);
    });
  }
  /** Give a task back without blame (provider limit, graceful stop). */
  release(id, note = "released") {
    return this.fail(id, note, { countFailure: false });
  }
  block(id, reason) {
    return tx(this.db, () => {
      const t = this._need(id);
      this._move(t, "BLOCKED", { blocking_reason: String(reason), worker: null, pid: null, lease_until: null });
      return this.get(id);
    });
  }
  unblock(id) {
    return tx(this.db, () => {
      const t = this._need(id);
      this._move(t, t.deps.every((d) => SATISFIED.includes(this.get(d)?.status)) ? "READY" : "PENDING", { blocking_reason: "", attempts: 0 });
      return this.get(id);
    });
  }
  /** Recover tasks whose worker disappeared. Never takes a task from a live process; for pid-less (in-app) workers it checks
   *  that the owned files stopped changing before reassigning. */
  reap({ alive = isAlive, filesActive = (t, since) => ownedFilesChangedSince(t.owns, since) } = {}) {
    const out = [];
    for (const t of this.list({ status: ["RUNNING"] })) {
      const now = this.now();
      const pidDead = t.pid && !alive(t.pid);
      const expired = t.lease_until !== null && t.lease_until < now;
      if (!pidDead && !expired) continue;
      if (!pidDead && t.pid && alive(t.pid)) {
        out.push({ id: t.id, action: "kept", why: `lease expired but process ${t.pid} is alive` });
        continue;
      }
      if (!t.pid && filesActive(t, t.heartbeat_at ?? t.started_at ?? 0)) {
        this.heartbeat(t.id);
        out.push({ id: t.id, action: "extended", why: "owned files changed after the last heartbeat; the worker is still editing" });
        continue;
      }
      this.release(t.id, `lost: ${pidDead ? `process ${t.pid} is gone` : "lease expired with no activity"} (checkpoint kept)`);
      out.push({ id: t.id, action: "released", why: pidDead ? "process gone" : "lease expired" });
    }
    return out;
  }
}

/** True when any file under the owned paths changed after `since` (bounded walk). */
export function ownedFilesChangedSince(owns, since, base = process.cwd(), limit = 4000) {
  let seen = 0;
  const walk = (p) => {
    if (seen++ > limit) return false;
    let st;
    try {
      st = statSync(p);
    } catch {
      return false;
    }
    if (st.mtimeMs > since) return true;
    if (!st.isDirectory()) return false;
    for (const name of readdirSync(p)) {
      if (name === "node_modules" || name === ".git" || name === ".next" || name.startsWith("target")) continue;
      if (walk(join(p, name))) return true;
    }
    return false;
  };
  return owns.filter((o) => !o.startsWith("@")).some((o) => walk(join(base, o)));
}
