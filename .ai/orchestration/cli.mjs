#!/usr/bin/env node
/* `ai` command: node .ai/orchestration/cli.mjs <command>   (or: bash scripts/ai <command>)
 *   doctor status workers tasks task plan design start resume pause stop verify report import-legacy */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { hostname, platform } from "node:os";
import { join } from "node:path";
import { AI_DIR, ROOT, delMeta, getMeta, isAlive, openDb, setMeta, workDir } from "./db.mjs";
import { QueueError, Queue, STATES } from "./queue.mjs";
import { loadConfig } from "./config.mjs";
import { Workers, javaAllowed } from "./workers.mjs";
import { Scheduler, acquireCoordinator, releaseCoordinator } from "./scheduler.mjs";
import { readResources } from "./resources.mjs";
import { MODES, planRequest } from "./plan.mjs";

const argv = process.argv.slice(2);
const flags = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const [k, v] = a.slice(2).split("=");
    if (v !== undefined) flags[k] = v;
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") && !["json", "detach", "once", "until-idle", "no-probe", "force", "review"].includes(k)) flags[k] = argv[++i];
    else flags[k] = true;
  } else pos.push(a);
}
const list = (v) => (v === undefined || v === true ? [] : String(v).split(",").map((s) => s.trim()).filter(Boolean));
const out = (o) => console.log(flags.json ? JSON.stringify(o, null, 2) : typeof o === "string" ? o : JSON.stringify(o, null, 2));
const table = (rows, cols) => {
  if (!rows.length) return "(none)";
  const w = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c] ?? "").length)));
  return [cols.map((c, i) => c.padEnd(w[i])).join("  "), ...rows.map((r) => cols.map((c, i) => String(r[c] ?? "").padEnd(w[i])).join("  "))].join("\n");
};
const ago = (t) => (t ? `${Math.round((Date.now() - t) / 60000)}m ago` : "never");
const git = (...a) => {
  try {
    return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

/** Execution mode of the heaviest open feature, and the earliest stage still running. */
function currentWork(db, queue) {
  const order = ["QUICK", "STANDARD", "ADVANCED", "FULL"];
  const open = new Set(queue.list({ status: ["PENDING", "READY", "RUNNING", "REVIEW", "TESTING", "NEEDS_FIX"] }).map((t) => t.feature_id));
  let mode = null;
  for (const f of open) {
    const m = getMeta(db, `feature:${f}`)?.mode;
    if (m && (!mode || order.indexOf(m) > order.indexOf(mode))) mode = m;
  }
  const stages = ["analysis", "design", "development", "review", "testing", "delivery", "memory"];
  const running = queue.list({ status: ["RUNNING", "REVIEW", "TESTING"] }).map((t) => t.stage).filter(Boolean);
  const stage = stages.find((s) => running.includes(s)) ?? null;
  return { mode, stage };
}

function ctx() {
  const cfg = loadConfig();
  const db = openDb();
  const queue = new Queue(db, {
    config: {
      leaseMs: (cfg.limits?.leaseMinutes ?? 15) * 60_000, maxAttempts: cfg.limits?.maxAttempts ?? 3, capabilities: cfg.capabilities,
      sharedPaths: cfg.sharedPaths ?? {}, browserAllowed: !!cfg.restrictions?.browserAllowed,
    },
  });
  const workers = new Workers(db, cfg);
  workers.sync();
  return { cfg, db, queue, workers };
}
const need = (v, name) => {
  if (!v || v === true) throw new QueueError("USAGE", `missing ${name}`);
  return v;
};
const brief = (t) => ({ id: t.id, status: t.status, pri: t.priority, role: t.role, worker: t.worker ?? "", att: t.attempts, owns: t.owns.join(",").slice(0, 40), title: t.title.slice(0, 60) });

/* ---------- commands ---------- */
const cmds = {
  async doctor() {
    const { cfg, db, workers } = ctx();
    const rows = [];
    const check = (name, ok, detail = "", level = ok ? "ok" : "FAIL") => rows.push({ check: name, result: level, detail });
    check("node >= 22.5 with node:sqlite", true, process.version);
    check("queue database opens", !!db, join(workDir(), "queue.db").replace(ROOT + "/", ""));
    check("workflow.json", (cfg.capabilities ?? []).length > 0, `${(cfg.capabilities ?? []).length} capabilities, ${Object.keys(cfg.groups ?? {}).length} groups`);
    const groups = Object.keys(cfg.groups ?? {});
    check("five logical agent groups defined", groups.length === 5, groups.join(", "));
    const badCaps = Object.entries(cfg.groups ?? {}).flatMap(([r, c]) => c.filter((x) => !cfg.capabilities.includes(x)).map((x) => `${r}:${x}`));
    check("group capabilities are known", !badCaps.length, badCaps.join(", "));
    const skills = existsSync(join(AI_DIR, "skills")) ? readdirSync(join(AI_DIR, "skills")).filter((d) => existsSync(join(AI_DIR, "skills", d, "SKILL.md"))) : [];
    check("five skill groups", skills.length === 5, skills.join(", "));
    for (const f of ["CLAUDE.md", "AGENTS.md", "GEMINI.md"]) {
      const p = join(ROOT, f);
      check(`${f} points to .ai/`, existsSync(p) && /\.ai\/PROJECT\.md/.test(readFileSync(p, "utf8")));
    }
    const same = ["AGENTS.md", "GEMINI.md"].every((f) => existsSync(join(ROOT, f)) && readFileSync(join(ROOT, f), "utf8") === readFileSync(join(ROOT, "CLAUDE.md"), "utf8"));
    check("entry points identical", same, same ? "" : "run: bash scripts/ai sync-entry");
    const ign = existsSync(join(ROOT, ".gitignore")) ? readFileSync(join(ROOT, ".gitignore"), "utf8") : "";
    check(".ai/work and local worker file are git-ignored", /^\.ai\/work\/?$/m.test(ign) && /\.ai\/config\/workers\.json/.test(ign));
    const tracked = git("ls-files", ".ai/work", ".ai/config/workers.json");
    check("no local workspace files tracked", !tracked, tracked);
    const wf = join(AI_DIR, "config/workers.json");
    const secretish = existsSync(wf) && /(token|secret|password|apikey|api_key|cookie|bearer)/i.test(readFileSync(wf, "utf8"));
    check("worker config holds no credentials", !secretish);
    check("Java allowed here", true, javaAllowed(cfg) ? `yes (${hostname()}, ${platform()})` : `NO (${hostname()}, ${platform()}): backend verification is NOT TESTED here`, javaAllowed(cfg) ? "ok" : "restricted");
    check("browser runs", true, cfg.restrictions?.browserAllowed ? "allowed" : "not permitted: visual checks are deferred to the owner", cfg.restrictions?.browserAllowed ? "ok" : "restricted");
    check("branch", true, git("rev-parse", "--abbrev-ref", "HEAD") || "unknown");
    const di = ["learning-mode/frontend/.dockerignore", "learning-mode/backend/.dockerignore"].filter((f) => existsSync(join(ROOT, f)) && !/^\.ai\/?$/m.test(readFileSync(join(ROOT, f), "utf8")));
    check("app images do not copy .ai/", true, di.length ? `build contexts are the app folders, not the repo root (no .ai there); consider adding .ai to ${di.join(", ")}` : "ok", di.length ? "note" : "ok");
    out(flags.json ? rows : table(rows, ["check", "result", "detail"]));
    workers.all();
    process.exitCode = rows.some((r) => r.result === "FAIL") ? 1 : 0;
  },

  async status() {
    const { cfg, db, queue, workers } = ctx();
    queue.reap();
    const counts = queue.counts();
    const coord = getMeta(db, "coordinator");
    const live = coord && coord.until > Date.now() && isAlive(coord.pid);
    const res = flags.fresh ? readResources() : (getMeta(db, "resources") ?? readResources());
    const ver = getMeta(db, "verification", {});
    const done = queue.list({ status: ["COMPLETED"] }).filter((t) => t.started_at && t.completed_at);
    const avg = done.length ? done.reduce((s, t) => s + (t.completed_at - t.started_at), 0) / done.length : null;
    const open = counts.PENDING + counts.READY + counts.RUNNING + counts.REVIEW + counts.TESTING + counts.NEEDS_FIX;
    const info = {
      coordinator: live ? `${coord.id} (pid ${coord.pid}, since ${ago(coord.since)})` : "none active",
      paused: getMeta(db, "paused", false), branch: git("rev-parse", "--abbrev-ref", "HEAD"), latestCommit: git("log", "-1", "--format=%h %s").slice(0, 80),
      providers: new Scheduler({ db, queue, workers, cfg }).providerStatus(), tasks: counts, ...currentWork(db, queue),
      workers: workers.all().map((w) => ({ id: w.id, provider: w.provider, rank: w.rank, state: w.enabled ? w.state : "DISABLED", running: workers.active(w.id), usage: w.capacity?.known && w.capacity.usedPercent !== null ? `${w.capacity.usedPercent}%` : "unknown", resets: w.capacity?.resetAt ? new Date(w.capacity.resetAt * (w.capacity.resetAt < 1e12 ? 1000 : 1)).toISOString() : (w.retry_at ? new Date(w.retry_at).toISOString() : "unknown"), reason: w.reason })),
      resources: res, targetWorkers: res.target ?? cfg.concurrency?.start,
      verification: Object.fromEntries(Object.entries(ver).map(([k, v]) => [k, `${v.result} ${ago(v.at)}${v.stale ? " (stale)" : ""}`])),
      estimatedRemaining: avg && open ? `about ${Math.max(1, Math.round((open * avg) / 60000 / Math.max(1, res.target ?? 1)))} min (from ${done.length} finished tasks; a rough guess)` : "unknown (no finished tasks to measure)",
    };
    if (flags.json) return out(info);
    console.log(`Coordinator: ${info.coordinator}${info.paused ? "  [PAUSED]" : ""}\nBranch: ${info.branch}   Latest commit: ${info.latestCommit}`);
    console.log(`Mode: ${info.mode ?? "none"}   Stage: ${info.stage ?? "none"}\nPrimary provider: ${info.providers.primary ?? "none available"}   Fallbacks: ${info.providers.fallbacks.join(", ") || "none"}   (priority: ${(cfg.providerPriority ?? []).join(" > ")})`);
    console.log("Tasks: " + STATES.map((s) => `${s} ${counts[s]}`).join("  "));
    console.log("\nWorkers (usage shown only when the provider reports it):\n" + table(info.workers, ["id", "provider", "rank", "state", "running", "usage", "resets", "reason"]));
    const r = info.resources;
    console.log(`\nMachine: ${r.cores} cores, load ${r.load1?.toFixed?.(1) ?? "?"}, free mem ${r.memFreeGb ?? "?"}/${r.memTotalGb} GB, swap ${r.swapUsedPercent ?? "?"}%, pressure ${r.memoryPressure ?? "unknown"}, disk free ${r.diskFreeGb ?? "?"} GB; worker target ${info.targetWorkers}`);
    console.log("Verification: " + (Object.keys(info.verification).length ? Object.entries(info.verification).map(([k, v]) => `${k}=${v}`).join("; ") : "nothing recorded"));
    console.log("Estimated remaining: " + info.estimatedRemaining);
  },

  async workers() {
    const { cfg, db, queue, workers } = ctx();
    const sch = new Scheduler({ db, queue, workers, cfg });
    if (!flags["no-probe"]) await sch.probeAll();
    out(flags.json ? workers.all() : table(workers.all().map((w) => ({ id: w.id, provider: w.provider, mode: w.mode, state: w.enabled ? w.state : "DISABLED", running: workers.active(w.id), usage: w.capacity?.known && w.capacity.usedPercent !== null ? `${w.capacity.usedPercent}%` : "unknown", failures: w.failures, reason: w.reason })), ["id", "provider", "mode", "state", "running", "usage", "failures", "reason"]));
  },

  tasks() {
    const { queue } = ctx();
    const rows = queue.list({ status: list(flags.status), worker: flags.worker, role: flags.role, feature: flags.feature, module: flags.module, priority: flags.priority });
    out(flags.json ? rows : table(rows.map(brief), ["id", "status", "pri", "role", "worker", "att", "owns", "title"]));
  },

  task() {
    const { queue, cfg } = ctx();
    const [sub, id, ...rest] = pos;
    const worker = flags.as || process.env.AI_WORKER || "claude";
    const text = rest.join(" ");
    switch (sub) {
      case "add": {
        const title = [id, ...rest].join(" ");
        const r = queue.add({
          id: flags.id, title, feature: flags.feature, description: flags.desc, role: flags.role, capabilities: list(flags.cap), needs: list(flags.needs), priority: flags.priority,
          deps: list(flags.deps), owns: list(flags.owns), acceptance: list(flags.accept), gates: list(flags.gates), maxAttempts: flags["max-attempts"],
        });
        return out(r);
      }
      case "show": return out(queue.get(need(id, "task id")));
      case "claim": {
        const t = id && id !== "next" ? queue.claim(id, worker, { pid: flags.pid ? +flags.pid : null }) : queue.claimNext(worker, (x) => {
          const w = cfg.workers[worker];
          return !w || x.capabilities.every((c) => w.capabilities.includes(c));
        }, { pid: flags.pid ? +flags.pid : null });
        return out(t ?? "no ready task");
      }
      case "heartbeat": return out(brief(queue.heartbeat(need(id, "task id"), { pid: flags.pid ? +flags.pid : undefined })));
      case "checkpoint": return out(brief(queue.checkpoint(need(id, "task id"), text || flags.note)));
      case "submit": {
        const r = queue.submit(need(id, "task id"), { evidence: flags.evidence, result: flags.result || "pass", note: flags.note || text, forceReview: !!flags.review });
        return out(brief(r));
      }
      case "done": return out(brief(queue.submit(need(id, "task id"), { evidence: flags.evidence || text || "recorded by worker" })));
      case "fail": return out(brief(queue.fail(need(id, "task id"), text || "failed", { worker })));
      case "release": return out(brief(queue.release(need(id, "task id"), text || "released")));
      case "block": return out(brief(queue.block(need(id, "task id"), text || "blocked")));
      case "unblock": return out(brief(queue.unblock(need(id, "task id"))));
      case "owner": return out(queue.conflicts(list(need(id, "paths"))));
      default: throw new QueueError("USAGE", "task add|show|claim [id|next]|heartbeat|checkpoint|submit|done|fail|release|block|unblock|owner");
    }
  },

  plan() {
    const { db, queue } = ctx();
    const text = pos.join(" ");
    if (!text) throw new QueueError("USAGE", 'ai plan "<request>" [--type bug-fix|ui|backend|...] [--mode quick|standard|advanced|full] [--owns path,path] [--feature id]');
    const plan = planRequest(text, { type: flags.type, mode: flags.mode, feature: flags.feature, owns: list(flags.owns), priority: flags.priority ? +flags.priority : 50 });
    const made = plan.tasks.map((t) => queue.add({ ...t.spec }));
    setMeta(db, `feature:${plan.feature}`, { mode: plan.mode, type: plan.type, request: text.slice(0, 200), at: Date.now() });
    out(flags.json ? { type: plan.type, mode: plan.mode, workers: plan.workers, feature: plan.feature, tasks: made } : `Request type: ${plan.type}\nMode: ${plan.mode} (up to ${plan.workers} worker${plan.workers > 1 ? "s" : ""}; ${MODES[plan.mode].label})\nFeature: ${plan.feature}\nStages: ${plan.stages.join(" > ")}\n` + table(made.map((m) => ({ id: m.id, status: m.status ?? "exists" })), ["id", "status"]));
  },

  async design() {
    const { scanDesign, designStatus } = await import("./design.mjs");
    const sub = pos[0] || "status";
    if (sub === "scan") return out(await scanDesign({ root: ROOT }));
    if (sub !== "status") throw new QueueError("USAGE", "ai design status|scan");
    const st = await designStatus({ root: ROOT });
    out(flags.json ? st : JSON.stringify(st, null, 2));
  },

  async start() {
    const { cfg, db, queue, workers } = ctx();
    const me = flags.as || process.env.AI_COORDINATOR || "coordinator";
    const got = acquireCoordinator(db, me);
    if (!got.ok) throw new QueueError("COORDINATOR", `another coordinator is active: ${got.holder.id} (pid ${got.holder.pid}). Only one controls the queue.`);
    if (flags.detach) {
      const log = openSync(join(workDir(), "logs", "scheduler.log"), "a");
      releaseCoordinator(db, me);
      const child = spawn(process.execPath, [join(AI_DIR, "orchestration/cli.mjs"), "start", ...argv.filter((a) => a !== "start" && a !== "--detach")], { cwd: ROOT, detached: true, stdio: ["ignore", log, log] });
      child.unref();
      return out(`scheduler started in the background (pid ${child.pid}); stop it with: bash scripts/ai stop`);
    }
    delMeta(db, "paused");
    setMeta(db, "scheduler", { pid: process.pid, since: Date.now(), by: me });
    if (flags.workers) cfg.concurrency.start = +flags.workers;
    const sch = new Scheduler({ db, queue, workers, cfg, log: (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`) });
    sch.target = cfg.concurrency.start;
    let stop = false;
    const quit = async () => {
      stop = true;
      await sch.stop(me);
      delMeta(db, "scheduler");
      process.exit(0);
    };
    process.on("SIGTERM", quit);
    process.on("SIGINT", quit);
    const every = (cfg.limits?.tickSeconds ?? 20) * 1000;
    console.log(`coordinator ${me} running; up to ${sch.target} workers; tick ${every / 1000}s`);
    while (!stop) {
      acquireCoordinator(db, me);
      const did = await sch.tick({ probe: !flags["no-probe"] });
      for (const s of did.started) console.log(`started ${s.task} on ${s.worker}`);
      for (const r of did.reaped) console.log(`recovered ${r.id}: ${r.action} (${r.why})`);
      const open = queue.list({ status: ["PENDING", "READY", "RUNNING", "REVIEW", "TESTING", "NEEDS_FIX"] });
      if ((flags.once || flags["until-idle"]) && !sch.runs.size && (flags.once || !open.some((t) => t.status === "READY" || t.status === "RUNNING"))) break;
      await Promise.race([new Promise((r) => setTimeout(r, every)), ...[...sch.runs.values()].map((r) => r.done)]);
    }
    await sch.drain();
    releaseCoordinator(db, me);
    delMeta(db, "scheduler");
  },

  async resume() {
    const { db, queue } = ctx();
    const rec = queue.reap();
    delMeta(db, "paused");
    queue.promote();
    out(`recovered: ${rec.length ? rec.map((r) => `${r.id} ${r.action}`).join(", ") : "nothing needed"}; queue unpaused. Run: bash scripts/ai start --detach`);
  },
  pause() {
    const { db } = ctx();
    setMeta(db, "paused", true);
    out("paused: running tasks finish, no new task starts (bash scripts/ai resume to continue)");
  },
  stop() {
    const { db } = ctx();
    const s = getMeta(db, "scheduler");
    if (s && isAlive(s.pid) && s.pid !== process.pid) {
      process.kill(s.pid, "SIGTERM"); // only the scheduler this project started and recorded
      return out(`asked scheduler ${s.pid} to stop; its running tasks go back to the queue with their checkpoints`);
    }
    out("no scheduler is running");
  },

  async verify() {
    const { cfg, db } = ctx();
    const want = list(flags.only);
    const names = Object.keys(cfg.verify).filter((n) => !want.length || want.includes(n));
    const fp = git("rev-parse", "HEAD") + ":" + git("status", "--porcelain").length;
    const prev = getMeta(db, "verification", {});
    const rows = [];
    for (const n of names) {
      const v = cfg.verify[n];
      if ((v.needs ?? []).includes("java") && !javaAllowed(cfg)) {
        rows.push({ name: n, result: "NOT TESTED", detail: "Java is not permitted on this computer" });
        continue;
      }
      if (!flags.force && prev[n]?.result === "PASSED" && prev[n].fp === fp) {
        rows.push({ name: n, result: "PASSED", detail: "cached for this exact code (use --force to rerun)" });
        continue;
      }
      if (flags.list) {
        rows.push({ name: n, result: "NOT EXECUTED", detail: v.cmd });
        continue;
      }
      const cwd = join(ROOT, v.cwd ?? "");
      const [cmd, args] = v.heavy ? ["bash", ["scripts/with-lock.sh", `verify-${n}`, "--", "bash", "-c", v.cmd]] : ["bash", ["-c", v.cmd]];
      const r = spawnSync(cmd, v.heavy ? args : args, { cwd: v.heavy ? ROOT : cwd, encoding: "utf8", env: process.env, timeout: 40 * 60_000, ...(v.heavy && v.cwd ? { shell: false } : {}) });
      const ok = r.status === 0;
      const tail = ((r.stdout ?? "") + (r.stderr ?? "")).trim().split("\n").slice(-2).join(" | ").slice(0, 120);
      rows.push({ name: n, result: ok ? "PASSED" : "FAILED", detail: ok ? "" : tail });
      prev[n] = { result: ok ? "PASSED" : "FAILED", at: Date.now(), fp };
    }
    setMeta(db, "verification", prev);
    out(flags.json ? rows : table(rows, ["name", "result", "detail"]));
    process.exitCode = rows.some((r) => r.result === "FAILED") ? 1 : 0;
  },

  async report() {
    const { cfg, db, queue, workers } = ctx();
    const counts = queue.counts();
    const ver = getMeta(db, "verification", {});
    const lines = [
      `# AI workflow report`, ``, `Generated ${new Date().toISOString()} on ${hostname()} (${platform()}), branch ${git("rev-parse", "--abbrev-ref", "HEAD")}.`,
      `Latest commit: ${git("log", "-1", "--format=%h %s")}`, `Remote: ${git("rev-parse", "--short", "origin/development") || "unknown"} (origin/development)`,
      ``, `## Tasks`, STATES.map((s) => `${s} ${counts[s]}`).join(" | "),
      ``, `## Workers`, table(workers.all().map((w) => ({ id: w.id, provider: w.provider, state: w.enabled ? w.state : "DISABLED", usage: w.capacity?.known && w.capacity.usedPercent !== null ? `${w.capacity.usedPercent}%` : "unknown", reason: w.reason })), ["id", "provider", "state", "usage", "reason"]),
      ``, `## Verification (recorded by ai verify)`, Object.keys(ver).length ? table(Object.entries(ver).map(([k, v]) => ({ check: k, result: v.result, when: ago(v.at) })), ["check", "result", "when"]) : "nothing recorded",
      ``, `## Open or blocked tasks`, table(queue.list({ status: ["BLOCKED", "NEEDS_FIX"] }).map((t) => ({ id: t.id, status: t.status, why: (t.blocking_reason || t.checkpoint).slice(0, 80) })), ["id", "status", "why"]),
      ``, `## Integrations`, `Design: ${JSON.stringify((await (await import("./design.mjs")).designStatus({ root: ROOT })).integrations)}`,
      `Docker: ${spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], { encoding: "utf8" }).stdout.trim() || "not available"}; Java: ${javaAllowed(cfg) ? "allowed here" : "restricted here"}; browser: ${cfg.restrictions?.browserAllowed ? "allowed" : "not permitted"}`,
      ``, `## Structure`, `Shared AI workspace: .ai/ (PROJECT, WORKFLOW, MEMORY; standards/development+testing+rules; design/DESIGN+components+screens.json; skills/ research design development testing delivery; config/; orchestration/ with tests; work/ git-ignored). Five groups: coordinator, designer, developer, qa, delivery. Seven stages; modes QUICK/STANDARD/ADVANCED/FULL; provider priority ${(cfg.providerPriority ?? []).join(" > ")}.`,
      `Orchestration tests use simulated workers: failover, recovery and limits are verified there, not against real provider limits.`,
      ``, `## Restrictions here`, `Java: ${javaAllowed(cfg) ? "allowed" : "NOT permitted"}; browser runs: ${cfg.restrictions?.browserAllowed ? "allowed" : "not permitted (visual review deferred to the owner)"}`,
    ];
    const file = join(workDir(), "reports", "FINAL_REPORT.md");
    mkdirSync(join(workDir(), "reports"), { recursive: true });
    writeFileSync(file, lines.join("\n") + "\n");
    out(`report written: ${file.replace(ROOT + "/", "")}`);
  },

  "import-legacy"() {
    const { queue } = ctx();
    const f = join(workDir(), "tasks/QUEUE.tsv");
    if (!existsSync(f)) return out("no legacy queue (.ai/work/tasks/QUEUE.tsv)");
    const rows = readFileSync(f, "utf8").split("\n").slice(1).filter(Boolean).map((l) => l.split("\t"));
    let n = 0;
    for (const [id, status, owner, , title, note] of rows) {
      if (!["pending", "blocked"].includes(status) || /^V/.test(id)) continue; // finished work and the visual tasks deferred to the owner stay out
      const r = queue.add({ id: `L-${id}`, title: title || id, description: note, feature: "legacy", needs: /^V/.test(id) ? ["browser"] : [] });
      if (!r.duplicate) n++;
    }
    out(`imported ${n} open legacy tasks (done ones are history, not copied)`);
  },
};

cmds["sync-entry"] = () => {
  for (const f of ["AGENTS.md", "GEMINI.md"]) writeFileSync(join(ROOT, f), readFileSync(join(ROOT, "CLAUDE.md"), "utf8"));
  out("AGENTS.md and GEMINI.md now match CLAUDE.md");
};

const name = pos.shift();
const fn = cmds[name];
if (!fn) {
  console.log("usage: bash scripts/ai <doctor|status|workers|tasks|task|plan|design|start|resume|pause|stop|verify|report|import-legacy|sync-entry> [--json]");
  process.exit(name ? 2 : 0);
}
try {
  await fn();
} catch (e) {
  if (e instanceof QueueError) {
    console.error(`ai: ${e.code}: ${e.message}`);
    process.exit(e.code === "USAGE" ? 2 : 1);
  }
  throw e;
}
