/* Worker registry: states, provider probes, eligibility. States: AVAILABLE BUSY WAITING RATE_LIMITED UNAVAILABLE AUTH_REQUIRED BLOCKED FAILED COMPLETED.
 * Usage and reset times come only from the provider's own interface; when it reports nothing the value stays null (shown as unknown). */
import { tx } from "./db.mjs";
import { hostname, platform } from "node:os";

export const WORKER_STATES = ["AVAILABLE", "BUSY", "WAITING", "RATE_LIMITED", "UNAVAILABLE", "AUTH_REQUIRED", "BLOCKED", "FAILED", "COMPLETED"];
/** Failure text -> state. Matched against the last lines of a failed run only. */
export const CAUSES = [
  { state: "RATE_LIMITED", re: /usage limit|hit your (usage )?limit|quota|out of credits|credits_depleted|resource_exhausted|limit reached|rate.?limit|too many requests|\b429\b|overloaded/i, waitMin: 60 },
  { state: "AUTH_REQUIRED", re: /not logged in|please (log|sign) ?in|authentication|unauthorized|\b401\b|not signed in/i, waitMin: 0 },
  { state: "BLOCKED", re: /permission|auto-denied|not allowed/i, waitMin: 30 },
  { state: "WAITING", re: /context (length|window)|prompt is too long|maximum context/i, waitMin: 0 },
];
export const classify = (text) => CAUSES.find((c) => c.re.test(String(text).split("\n").slice(-40).join("\n"))) ?? null;

export class Workers {
  constructor(db, cfg, now = Date.now) {
    this.db = db;
    this.cfg = cfg;
    this.now = now;
  }
  sync() {
    tx(this.db, () => {
      for (const w of Object.values(this.cfg.workers))
        this.db.prepare("INSERT INTO workers(id,state,updated_at) VALUES(?, ?, ?) ON CONFLICT(id) DO NOTHING").run(w.id, w.enabled ? "AVAILABLE" : "UNAVAILABLE", this.now());
    });
  }
  row(id) {
    const r = this.db.prepare("SELECT * FROM workers WHERE id=?").get(id);
    return r ? { ...r, capacity: JSON.parse(r.capacity || "{}") } : null;
  }
  all() {
    return Object.values(this.cfg.workers).map((w) => ({ ...w, ...this.row(w.id) }));
  }
  set(id, state, { reason = "", retryAt = null, capacity, ok = false, fail = false } = {}) {
    const cur = this.row(id);
    this.db
      .prepare("UPDATE workers SET state=?, reason=?, retry_at=?, capacity=?, failures=?, last_ok_at=?, last_fail_at=?, updated_at=? WHERE id=?")
      .run(
        state, reason, retryAt, JSON.stringify(capacity ?? cur?.capacity ?? {}), fail ? (cur?.failures ?? 0) + 1 : ok ? 0 : (cur?.failures ?? 0),
        ok ? this.now() : (cur?.last_ok_at ?? null), fail ? this.now() : (cur?.last_fail_at ?? null), this.now(), id,
      );
  }
  /** Return a limited or waiting worker to AVAILABLE once its retry time has passed. Never earlier. */
  refresh() {
    for (const w of this.all()) {
      if (!w.enabled) continue;
      if (["RATE_LIMITED", "WAITING", "BLOCKED"].includes(w.state) && w.retry_at && w.retry_at <= this.now()) this.set(w.id, "AVAILABLE", { reason: "retry time reached" });
    }
  }
  active(id) {
    return this.db.prepare("SELECT COUNT(*) n FROM tasks WHERE worker=? AND status='RUNNING'").get(id).n;
  }
  /** Can this worker take this task right now? Returns {ok, why}. */
  eligible(w, task, { heavyRunning = 0 } = {}) {
    if (!w.enabled) return { ok: false, why: "disabled" };
    if (!["AVAILABLE", "BUSY"].includes(w.state)) return { ok: false, why: w.state.toLowerCase().replace("_", " ") };
    if (this.active(w.id) >= w.max) return { ok: false, why: "at its own limit" };
    if (task.excluded_workers.includes(w.id)) return { ok: false, why: "excluded for this task" };
    const lacks = task.capabilities.filter((c) => !w.capabilities.includes(c));
    if (lacks.length) return { ok: false, why: `lacks ${lacks.join(", ")}` };
    for (const n of task.needs) {
      if (w.forbids.includes(n)) return { ok: false, why: `worker forbids ${n}` };
      if (n === "java" && !javaAllowed(this.cfg)) return { ok: false, why: "Java is not permitted on this computer" };
      if (n === "browser" && !this.cfg.restrictions?.browserAllowed) return { ok: false, why: "browser runs not permitted (deferred to owner)" };
      if (n === "heavy" && heavyRunning >= (this.cfg.limits?.heavyAtOnce ?? 1)) return { ok: false, why: "another heavy job is running" };
    }
    return { ok: true, why: "" };
  }
}

export function javaAllowed(cfg, os = platform(), host = hostname()) {
  const r = cfg.restrictions ?? {};
  return !(r.javaForbiddenOs ?? []).includes(os) && !(r.javaForbiddenHosts ?? []).some((h) => h.toLowerCase() === host.toLowerCase());
}
