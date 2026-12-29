/* Keeps the task queue staffed: node scripts/agent-supervisor.mjs   (stop: touch docs/parallel/STOP)
 * Normal mix codex 4, antigravity 2, claude 1. Slots a provider cannot fill (limit, sign-in, repeated failure) go to
 * Claude, up to 7. Nothing running is interrupted; the mix returns to normal when the provider does. A failed worker
 * has already put its task back in the queue (scripts/agent-worker.sh). State for the dashboard: docs/parallel/. */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { cpus, loadavg } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const file = (f) => root + f;
// Claude about 75%, Codex 25% (user, 2026-12-28): 3+1, or 6+1 while the machine has room (user, 2026-12-29). Antigravity is disabled.
const BASE = { codex: 1, claude: 3 };
const ROOMY = { codex: 1, claude: 6 }; // user 2026-12-29: 6 Claude + 1 Codex, Antigravity off
const MAX_CLAUDE = 6;
const MINUTE = 60_000;
// Matched against the last lines of a failed run only.
const CAUSES = [
  ["usage limit", /usage limit|hit your (usage )?limit|quota|out of credits|resource_exhausted|limit reached/i, 60],
  ["sign-in", /not logged in|please (log|sign) ?in|authentication|unauthorized|\b401\b/i, 30],
  ["permission", /permission|auto-denied|not allowed/i, 30],
  ["rate limit", /rate.?limit|too many requests|\b429\b|overloaded/i, 5],
  ["context full", /context (length|window)|prompt is too long|maximum context/i, 0],
];
const providers = Object.fromEntries(["codex", "claude"].map((ai) => [ai, { until: 0, reason: "", crashes: 0, capacity: null, probe: false }]));
const children = new Map(); // pid -> {ai, log}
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
const pending = () => readFileSync(file("docs/TASKS.tsv"), "utf8").split("\n").filter((l) => /^[WFV]\d+\tpending\t/.test(l)).length;
// Includes workers started by hand or by an earlier supervisor, so a restart never doubles them.
const running = (ai) => sh("pgrep", ["-f", `agent-worker.sh ${ai}$`]).split("\n").filter(Boolean).length;

/** Lowest remaining percentage per provider from scripts/ai-usage.sh; null when it cannot be read. */
function readCapacity() {
  const text = sh("bash", ["scripts/ai-usage.sh"]).replace(/\x1b\[[0-9;]*m/g, "");
  const block = (start, end) => text.slice(text.indexOf(start), end ? text.indexOf(end) : undefined);
  const lowest = (part, label) => {
    const found = [...part.matchAll(new RegExp(`${label}.*?([\\d.]+)%`, "g"))].map((m) => Number(m[1]));
    return found.length ? Math.min(...found) : null;
  };
  providers.codex.capacity = lowest(block("Codex (OpenAI)", "Gemini (Antigravity)"), "(?:5-hour|Weekly) limit");
}

function unavailable(ai) {
  const p = providers[ai];
  if (p.capacity !== null && p.capacity < 2) return `usage limit (${p.capacity}% left)`;
  if (Date.now() < p.until) return p.reason;
  if (ai === "claude" && !/"loggedIn":\s*true/.test(sh("claude", ["auth", "status"]))) return "sign-in (run: claude auth login)";
  return "";
}

function start(ai) {
  const log = `/private/tmp/claude-501/run-${ai}-${Date.now()}-${++runs}.log`;
  const out = openSync(log, "a");
  const child = spawn("bash", ["scripts/agent-worker.sh", ai], { cwd: root, env: { ...process.env, ONESHOT: "1" }, stdio: ["ignore", out, out] });
  closeSync(out);
  children.set(child.pid, { ai, log });
  child.on("exit", (code) => {
    children.delete(child.pid);
    const p = providers[ai];
    if (code === 0) Object.assign(p, { crashes: 0, probe: false });
    if (code !== 10) return;
    const tail = readFileSync(log, "utf8").split("\n").slice(-20).join("\n");
    const [reason, , minutes] = CAUSES.find(([, pattern]) => pattern.test(tail)) ?? ["crash"];
    p.reason = reason;
    p.probe = reason === "usage limit"; // after the pause try a single worker until one succeeds
    p.until = Date.now() + (minutes ?? Math.min(30, 2 ** p.crashes++)) * MINUTE;
    note(`${ai} stopped: ${reason}; log ${log}`);
  });
}

let previous = "";
function tick() {
  if (existsSync(file("docs/parallel/STOP"))) process.exit(0);
  sh("bash", ["scripts/task.sh", "reap"]);
  if (Date.now() - handoffAt > 5 * MINUTE) {
    handoffAt = Date.now();
    sh("node", ["scripts/handoff.mjs"]);
  }
  if (Date.now() - capacityAt > 5 * MINUTE) {
    capacityAt = Date.now();
    readCapacity();
  }
  const reasons = Object.fromEntries(Object.keys(BASE).map((ai) => [ai, unavailable(ai)]));
  const free = Number(/free percentage:\s*(\d+)/.exec(sh("memory_pressure", ["-Q"]))?.[1] ?? 100);
  const load = loadavg()[0];
  const mix = load < cpus().length && free > 40 ? ROOMY : BASE;
  const lost = reasons.codex ? mix.codex : 0;
  const target = { codex: reasons.codex ? 0 : mix.codex, claude: reasons.claude ? 0 : Math.min(MAX_CLAUDE, mix.claude + lost) };
  const swap = Number(/used = (\d+)/.exec(sh("sysctl", ["-n", "vm.swapusage"]))?.[1] ?? 0);
  const busy = free < 15 || load > cpus().length * 2 || (swap > 8192 && free < 30); // macOS keeps swap long after the pressure is gone; no new processes until it calms down
  const active = Object.fromEntries(Object.keys(BASE).map((ai) => [ai, running(ai)]));
  for (const [ai, p] of Object.entries(providers)) if (p.probe) target[ai] = Math.min(target[ai], 1);
  const queue = pending();
  // one new worker per tick, so the load is measured before the next one
  const next = busy || !queue ? undefined : Object.keys(BASE).find((ai) => active[ai] < target[ai]);
  if (next) start(next);
  const summary = JSON.stringify([target, reasons]);
  if (summary !== previous) note(`mix ${Object.entries(target).map(([a, n]) => `${a}=${n}`).join(" ")}${Object.entries(reasons).filter(([, r]) => r).map(([a, r]) => `; ${a}: ${r}`).join("")}`);
  previous = summary;
  const state = { at: new Date().toISOString(), target, active, reasons, capacity: Object.fromEntries(Object.entries(providers).map(([a, p]) => [a, p.capacity])), pending: queue, memoryFree: free, load, holding: busy };
  writeFileSync(file("docs/parallel/supervisor.json.tmp"), JSON.stringify(state));
  renameSync(file("docs/parallel/supervisor.json.tmp"), file("docs/parallel/supervisor.json"));
}

tick();
setInterval(tick, 20_000);
