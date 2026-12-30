/* Keeps the task queue staffed: node scripts/agent-supervisor.mjs   (stop: touch docs/parallel/STOP)
 * Normal mix codex 4, antigravity 2, claude 1. Slots a provider cannot fill (limit, sign-in, repeated failure) go to
 * Claude, up to 7. Nothing running is interrupted; the mix returns to normal when the provider does. A failed worker
 * has already put its task back in the queue (scripts/agent-worker.sh); dead owners are re-queued by `task.sh reap`.
 * Claude work the supervisor cannot start itself (headless claude signed out) is listed in docs/parallel/dispatch.json for
 * the lead session. State for the dashboard: docs/parallel/. */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { cpus, loadavg } from "node:os";
import { PROFILES, readAll } from "./codex-accounts.mjs";
import { fileURLToPath } from "node:url";
import { plan } from "./agent-dispatch.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const file = (f) => root + f;
// Claude 7 + one worker per Codex profile = 10 (user, 2026-12-29). Antigravity is disabled.
const CODEX = PROFILES.map((p) => p.id); // codex1..codex3 = CODEX_HOME ~/.codex-account-N, each its own account
const MAX_CLAUDE = 7;
const MINUTE = 60_000;
// Matched against the last lines of a failed run only.
const CAUSES = [
  ["usage limit", /usage limit|hit your (usage )?limit|quota|out of credits|resource_exhausted|limit reached/i, 60],
  ["sign-in", /not logged in|please (log|sign) ?in|authentication|unauthorized|\b401\b/i, 30],
  ["permission", /permission|auto-denied|not allowed/i, 30],
  ["rate limit", /rate.?limit|too many requests|\b429\b|overloaded/i, 5],
  ["context full", /context (length|window)|prompt is too long|maximum context/i, 0],
];
const providers = Object.fromEntries(["claude", ...CODEX].map((ai) => [ai, { until: 0, reason: "", crashes: 0, capacity: null, probe: false }]));
const children = new Map(); // pid -> {ai, log}
const profiles = {}; // codexN -> last reading from scripts/codex-accounts.mjs (no tokens, e-mails or account ids)
const lastOk = {}; // ai -> ISO time of the last worker that exited 0
let runs = 0;
let capacityAt = 0;
let handoffAt = 0;

const sh = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
  } catch (error) {
    return `${error.stdout ?? ""}`;
  }
};
const note = (text) => appendFileSync(file("docs/parallel/supervisor-history.log"), `${new Date().toISOString().slice(0, 19)} ${text}\n`);
/* The queue is local and may not exist yet on a fresh clone. */
const queueText = () => (existsSync(file(".ai/work/tasks/QUEUE.tsv")) ? readFileSync(file(".ai/work/tasks/QUEUE.tsv"), "utf8") : "");
const rows = () => queueText().split("\n").slice(1).filter(Boolean).map((l) => {
  const [id, status, owner, at, title] = l.split("\t");
  return { id, status, owner, at, title };
});
const eligibility = (ai) => sh("bash", ["scripts/task.sh", "eligible", ai]).split("\n").filter(Boolean).map((l) => l.split("\t"));
const writeJson = (name, value) => {
  writeFileSync(file(`${name}.tmp`), JSON.stringify(value, null, 1));
  renameSync(file(`${name}.tmp`), file(name));
};
function leaseOf(id) {
  try {
    const [pid, at] = readFileSync(file(`docs/parallel/heartbeats/${id}`), "utf8").trim().split(" ");
    return { pid: pid === "-" ? null : Number(pid), ageSeconds: Math.round(Date.now() / 1000 - Number(at)) };
  } catch { return null; }
}
// Includes workers started by hand or by an earlier supervisor, so a restart never doubles them.
const running = (ai) => sh("pgrep", ["-f", `agent-worker.sh ${ai}$`]).split("\n").filter(Boolean).length;

/** Reads every Codex profile through its own app-server (account/read, account/rateLimits/read). A profile that is signed out,
 * blocked or at its limit gets no new worker until its reported reset time; nothing is retried against an exhausted account. */
async function readCapacity() {
  for (const r of await readAll()) {
    profiles[r.id] = { ...r, readAt: Date.now() };
    const p = providers[r.id];
    const left = r.usedPrimary == null ? null : 100 - Math.max(r.usedPrimary, r.usedSecondary ?? 0);
    p.capacity = left;
    if (r.auth === false) { p.until = Date.now() + 30 * MINUTE; p.reason = "sign-in (codex login with this CODEX_HOME)"; }
    else if (r.auth && (r.allowed === false || r.reachedType)) {
      p.until = Math.max(Date.now() + 5 * MINUTE, (r.retryAt ?? 0) * 1000 + 60_000);
      p.reason = `usage limit (${r.reachedType ?? "blocked"}); back at ${new Date(p.until).toISOString().slice(11, 16)}Z`;
    } else if (r.auth && left !== null && left < 2) { p.until = Date.now() + 30 * MINUTE; p.reason = `usage limit (${left}% left)`; }
    else if (r.auth && p.reason && /^(usage limit|sign-in)/.test(p.reason) && p.until <= Date.now()) { p.reason = ""; p.until = 0; }
  }
}

function unavailable(ai) {
  const p = providers[ai];
  if (ai !== "claude" && profiles[ai]?.auth === false) return p.reason || "sign-in";
  if (Date.now() < p.until) return p.reason;
  if (ai === "claude" && !/"loggedIn":\s*true/.test(sh("claude", ["auth", "status"]))) return "sign-in (run: claude auth login)";
  return "";
}

function start(ai) {
  const log = `/private/tmp/claude-501/run-${ai}-${Date.now()}-${++runs}.log`;
  const out = openSync(log, "a");
  const home = PROFILES.find((x) => x.id === ai)?.home; // explicit CODEX_HOME: shell functions do not exist in this background process
  const child = spawn("bash", ["scripts/agent-worker.sh", ai], { cwd: root, env: { ...process.env, ONESHOT: "1", ...(home ? { CODEX_HOME: home } : {}) }, stdio: ["ignore", out, out] });
  closeSync(out);
  children.set(child.pid, { ai, log });
  child.on("exit", (code) => {
    children.delete(child.pid);
    setTimeout(safeTick, 2000); // replace a finished worker at once while eligible tasks exist
    const p = providers[ai];
    if (code === 0) { Object.assign(p, { crashes: 0, probe: false }); lastOk[ai] = new Date().toISOString(); }
    if (code !== 10) return;
    const tail = readFileSync(log, "utf8").split("\n").slice(-20).join("\n");
    const [reason, , minutes] = CAUSES.find(([, pattern]) => pattern.test(tail)) ?? ["crash"];
    p.reason = reason;
    p.probe = reason === "usage limit"; // after the pause try a single worker until one succeeds
    if (ai !== "claude") readCapacity().catch(() => {}); // refresh this profile now: its reset time decides the pause
    p.until = Date.now() + (minutes ?? Math.min(30, 2 ** p.crashes++)) * MINUTE;
    note(`${ai} stopped: ${reason}; log ${log}`);
  });
}


// ---- machine and scaling -------------------------------------------------------------------------------------------
const START_TOTAL = 6, MAX_TOTAL = 10;
let allowedTotal = START_TOTAL;   // total agents (in-app Claude + Codex profiles) this machine should carry; moves 6 -> 8 -> 10 and back
let lastScaleAt = 0;
let lastSwap = null;
let throughputThen = null;        // done tasks/hour when we last scaled up
const numberOf = (text, pattern) => Number(pattern.exec(text)?.[1] ?? NaN);
function machine() {
  const swapUsed = numberOf(sh("sysctl", ["-n", "vm.swapusage"]), /used = ([\d.]+)/);
  const swapDelta = lastSwap === null || Number.isNaN(swapUsed) ? 0 : swapUsed - lastSwap; // MB since the last sample
  lastSwap = swapUsed;
  const cpuSum = sh("ps", ["-A", "-o", "%cpu="]).split("\n").reduce((a, l) => a + (Number(l) || 0), 0);
  const therm = sh("pmset", ["-g", "therm"]);
  const limit = numberOf(therm, /CPU_Speed_Limit\s*=\s*(\d+)/);
  const disk = sh("df", ["-k", "/"]).split("\n")[1]?.split(/\s+/) ?? [];
  return {
    cpuPercent: Math.round(cpuSum / cpus().length), load: Number(loadavg()[0].toFixed(2)), cores: cpus().length,
    memoryFreePercent: numberOf(sh("memory_pressure", ["-Q"]), /free percentage:\s*(\d+)/),
    swapUsedMB: Math.round(swapUsed), swapDeltaMB: Math.round(swapDelta),
    diskFreeGB: Math.round(Number(disk[3]) / 1048576), thermalLimit: Number.isNaN(limit) ? null : limit, // 100 = no throttling
    gpu: "not used: Claude and Codex inference is remote; the local workloads here are CPU-bound",
  };
}
function tasksDone(hours) {
  const cutoff = Date.now() - hours * 3_600_000;
  return queueText().split("\n").filter((l) => {
    const c = l.split("\t");
    return c[1] === "done" && Date.parse(c[3]?.replace(" ", "T") + ":00") >= cutoff;
  }).length;
}
function rescale(m, activeTotal) {
  if (Date.now() - lastScaleAt < 5 * MINUTE) return;
  const pressure = m.memoryFreePercent < 25 || m.load > m.cores * 1.5 || m.swapDeltaMB > 300 || (m.thermalLimit !== null && m.thermalLimit < 100);
  const roomy = m.memoryFreePercent > 45 && m.load < m.cores * 0.9 && m.swapDeltaMB <= 50 && (m.thermalLimit === null || m.thermalLimit >= 100);
  const rate = tasksDone(1);
  let next = allowedTotal;
  let why = "";
  if (pressure && allowedTotal > START_TOTAL - 2) { next = Math.max(4, allowedTotal - 2); why = `pressure (free ${m.memoryFreePercent}%, load ${m.load}, swap ${m.swapDeltaMB >= 0 ? "+" : ""}${m.swapDeltaMB} MB)`; }
  else if (roomy && activeTotal >= allowedTotal && allowedTotal < MAX_TOTAL) {
    // only grow while the last growth paid off: done/hour did not fall since we scaled up
    if (throughputThen === null || rate >= throughputThen * 0.8) { next = allowedTotal + 2; throughputThen = rate; why = `room (free ${m.memoryFreePercent}%, load ${m.load}); done/h ${rate}`; }
  } else if (roomy && allowedTotal < START_TOTAL) { next = START_TOTAL; why = "pressure gone"; }
  if (next !== allowedTotal) {
    appendFileSync(file("docs/parallel/scale-history.log"), `${new Date().toISOString().slice(0, 19)} ${allowedTotal} -> ${next}: ${why}\n`);
    note(`scale ${allowedTotal} -> ${next}: ${why}`);
    allowedTotal = next;
    lastScaleAt = Date.now();
  }
}

let previous = "";
async function tick() {
  if (existsSync(file("docs/parallel/STOP"))) process.exit(0);
  sh("bash", ["scripts/task.sh", "reap"]);
  if (Date.now() - handoffAt > 5 * MINUTE) {
    handoffAt = Date.now();
    sh("node", ["scripts/handoff.mjs"]);
  }
  if (Date.now() - capacityAt > 5 * MINUTE) {
    capacityAt = Date.now();
    await readCapacity().catch(() => {});
  }
  const reasons = Object.fromEntries(["claude", ...CODEX].map((ai) => [ai, unavailable(ai)]));
  const m = machine();
  const free = Number.isNaN(m.memoryFreePercent) ? 100 : m.memoryFreePercent;
  const load = m.load;
  const tasks = rows();
  const claudeActive = tasks.filter((t) => t.status === "active" && t.owner === "claude").length; // in-app and headless
  // headless Claude needs `claude auth login`; without it the lead session dispatches from docs/parallel/dispatch.json
  const target = { claude: reasons.claude ? 0 : MAX_CLAUDE, ...Object.fromEntries(CODEX.map((id) => [id, reasons[id] ? 0 : 1])) };
  const swap = m.swapUsedMB;
  const busy = free < 15 || load > cpus().length * 2 || (swap > 8192 && free < 30) || m.swapDeltaMB > 500; // macOS keeps swap long after the pressure is gone; no new processes until it calms down
  const active = Object.fromEntries(["claude", ...CODEX].map((ai) => [ai, running(ai)]));
  for (const [ai, p] of Object.entries(providers)) if (p.probe) target[ai] = Math.min(target[ai], 1);
  const title = Object.fromEntries(tasks.map((t) => [t.id, t.title]));
  const claudeList = eligibility("claude");
  const codexList = eligibility("codex");
  const eligibleFor = (list) => list.filter(([, why]) => why === "ok").map(([id]) => ({ id, title: title[id] }));
  const claudeEligible = eligibleFor(claudeList), codexEligible = eligibleFor(codexList);
  const held = claudeList.filter(([id, why]) => why !== "ok" && !codexEligible.some((t) => t.id === id)).map(([id, why]) => ({ id, why }));
  const activeCodex = CODEX.reduce((a, id) => a + active[id], 0);
  rescale(m, claudeActive + activeCodex);
  const total = claudeActive + activeCodex;
  // Codex profiles are not starved by allowedTotal (it sizes the Claude side), only held back by `busy` and the maximum.
  // One new worker per tick, so the load is measured before the next one.
  let next;
  if (!busy && total < MAX_TOTAL) {
    next = codexEligible.length ? CODEX.find((ai) => active[ai] < target[ai]) : undefined;
    if (!next && claudeEligible.length && claudeActive < target.claude && total < allowedTotal) next = "claude";
  }
  const dispatch = plan({ allowedTotal, max: MAX_TOTAL, maxClaude: MAX_CLAUDE, codex: CODEX.map((id) => ({ id, active: active[id], target: target[id], reason: reasons[id] })), claudeActive, claudeEligible, codexEligible, busy, headlessClaude: !reasons.claude });
  writeJson("docs/parallel/dispatch.json", { at: new Date().toISOString(), heartbeat: "each dispatched agent: bash scripts/task.sh claim claude <id>, then bash scripts/task.sh heartbeat <id> at least every 3 hours", ...dispatch, held });
  if (next) start(next);
  const summary = JSON.stringify([target, reasons]);
  if (summary !== previous) note(`mix ${Object.entries(target).map(([a, n]) => `${a}=${n}`).join(" ")}${Object.entries(reasons).filter(([, r]) => r).map(([a, r]) => `; ${a}: ${r}`).join("")}`);
  previous = summary;
  const state = { at: new Date().toISOString(), profiles: Object.fromEntries(Object.entries(profiles).map(([id, r]) => [id, { auth: r.auth, plan: r.plan, workspace: r.workspace, allowed: r.allowed, reachedType: r.reachedType, usedPrimary: r.usedPrimary, usedSecondary: r.usedSecondary, resetsPrimary: r.resetsPrimary, resetsSecondary: r.resetsSecondary, retryAt: r.retryAt, readAt: new Date(r.readAt).toISOString(), lastOk: lastOk[id] ?? null, error: r.error ?? null }])), target, active, reasons, capacity: Object.fromEntries(Object.entries(providers).map(([a, p]) => [a, p.capacity])), pending: tasks.filter((t) => t.status === "pending").length, eligible: { claude: claudeEligible.length, codex: codexEligible.length }, assignments: tasks.filter((t) => t.status === "active").map((t) => ({ id: t.id, owner: t.owner, title: t.title, since: t.at, lease: leaseOf(t.id) })), idle: dispatch.idle, dispatch: dispatch.dispatch, memoryFree: free, load, holding: busy, machine: m, scale: { allowedTotal, max: MAX_TOTAL, claudeActive, totalActive: total }, done: { lastHour: tasksDone(1), last24h: tasksDone(24) } };
  writeJson("docs/parallel/supervisor.json", state);
}

let ticking = false;
const safeTick = async () => { if (ticking) return; ticking = true; try { await tick(); } catch (error) { note(`tick failed: ${error.message}`); } finally { ticking = false; } };
await safeTick();
setInterval(safeTick, 30_000);
