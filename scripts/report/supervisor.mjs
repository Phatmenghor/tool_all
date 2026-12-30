#!/usr/bin/env node
/* Runs several independent browser workers over everything not yet tested, without any AI.
 *   nohup caffeinate -i node scripts/report/supervisor.mjs >> /private/tmp/claude-501/jobs/supervisor.log 2>&1 &
 * Pause: docs/report/control/sweep.pause (dashboard button). Stop: kill the pid in control/supervisor.pid.
 * MIN_WORKERS / MAX_WORKERS / WORKERS tune concurrency; it then follows the CPU load. */
import { execFile, execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus, freemem, loadavg } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const control = join(root, "docs/report/control");
const VARIANTS = ["phone-kh-light", "desktop-en-light", "desktop-kh-dark", "phone-en-dark", "tablet-en-light", "tablet-kh-dark"];
const BATCH = 20;
const MIN = Number(process.env.MIN_WORKERS || 2);
const MAX = Number(process.env.MAX_WORKERS || 6);
let target = Number(process.env.WORKERS || 3);
mkdirSync(join(control, "workers"), { recursive: true });

const pidFile = join(control, "supervisor.pid");
if (existsSync(pidFile)) {
  try {
    process.kill(Number(readFileSync(pidFile, "utf8")), 0);
    console.log("a supervisor is already running");
    process.exit(1);
  } catch {
    /* the old one is gone */
  }
}
writeFileSync(pidFile, String(process.pid));
for (const f of readdirSync(join(control, "workers"))) rmSync(join(control, "workers", f));

const read = (file) => (existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : []);
const tools = read(join(root, "docs/report/inventory.jsonl")).map(JSON.parse).filter((t) => t.public);
const category = new Map(tools.map((t) => [t.slug, t.category]));
const event = (type, extra) => appendFileSync(join(control, "events.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), type, ...extra })}\n`);

// Latest row of every (variant, tool), read from the evidence files: the only record of what is done.
const latest = new Map(VARIANTS.map((v) => [v, new Map()]));
const seen = new Map();
function refresh() {
  for (const v of VARIANTS) {
    const lines = read(join(root, `docs/report/results/ui-${v}.jsonl`));
    for (let i = seen.get(v) || 0; i < lines.length; i++) {
      try {
        const row = JSON.parse(lines[i]);
        latest.get(v).set(row.slug, row);
        seen.set(v, i + 1);
      } catch {
        break; // half-written last line: next time
      }
    }
  }
}

const running = new Map(); // worker id -> { variant, slugs, child, since }
const failures = new Map(); // "variant slug" -> times a worker died without recording it
const retests = []; // [variant, slug] asked for from the dashboard or after a fix
function takeQueue() {
  const file = join(control, "queue.txt");
  if (!existsSync(file)) return;
  const claimed = `${file}.claimed`;
  renameSync(file, claimed);
  const slugs = read(claimed).filter((s) => category.has(s));
  for (const v of VARIANTS) for (const slug of slugs) retests.push([v, slug]);
  rmSync(claimed);
  if (slugs.length) event("retest-queued", { note: `${slugs.length} tools` });
}
function nextBatch() {
  const busy = new Set([...running.values()].flatMap((w) => w.slugs.map((s) => `${w.variant} ${s}`)));
  if (retests.length) {
    const variant = retests[0][0];
    const slugs = [];
    for (let i = 0; i < retests.length && slugs.length < BATCH; ) {
      if (retests[i][0] === variant && !busy.has(`${variant} ${retests[i][1]}`)) slugs.push(retests.splice(i, 1)[0][1]);
      else i++;
    }
    if (slugs.length) return { variant, slugs, retest: true };
  }
  for (const variant of VARIANTS) {
    const slugs = [];
    for (const { slug } of tools) {
      const row = latest.get(variant).get(slug);
      if (row?.shots || busy.has(`${variant} ${slug}`) || (failures.get(`${variant} ${slug}`) || 0) >= 3) continue;
      slugs.push(slug);
      if (slugs.length === BATCH) break;
    }
    if (slugs.length) return { variant, slugs };
  }
  return null;
}

let build = "";
let commit = "";
let siteUp = false;
function probe() {
  fetch("http://localhost:3000/", { signal: AbortSignal.timeout(20_000) }).then(
    (response) => (siteUp = response.ok),
    () => (siteUp = false),
  );
  execFile("docker", ["inspect", "--format", "{{.Image}}", "tool_all-frontend-1"], (error, out) => !error && (build = out.trim().slice(7, 19)));
  try {
    commit = execFileSync("git", ["-C", root, "rev-parse", "--short", "HEAD"]).toString().trim();
  } catch {
    /* keep the last one */
  }
}

function start(id, batch) {
  const args = ["learning-mode/frontend/scripts/verify-all-ui.mjs", "--variant", batch.variant, "--worker", id, "--concurrency", "1", "--shots", "--layout"];
  for (const slug of batch.slugs) args.push("--tool", slug);
  const child = spawn("node", args, {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
    env: { TOOLS_PLAYWRIGHT_CORE: "/Users/shadow/Freelance/movie/tests/node_modules/playwright-core", ...process.env, VERIFY_BUILD: build },
  });
  const worker = { ...batch, child, since: new Date().toISOString() };
  running.set(id, worker);
  const timeout = setTimeout(() => child.kill("SIGKILL"), 20 * 60_000); // a hung browser must not hold its tools forever
  child.on("exit", (code) => {
    clearTimeout(timeout);
    running.delete(id);
    refresh();
    if (code === 0) return;
    for (const slug of batch.slugs) failures.set(`${batch.variant} ${slug}`, (failures.get(`${batch.variant} ${slug}`) || 0) + 1);
    event("worker-failed", { worker: id, note: `exit ${code}; unfinished tools go back to the queue` });
  });
}

const paused = () => existsSync(join(control, "sweep.pause"));
function dispatch() {
  takeQueue();
  if (paused() || !siteUp) return;
  // One worker always runs; more only while there is memory to spare.
  if (running.size && freemem() < 1.5e9) return;
  for (let n = 1; running.size < target && n <= MAX; n++) {
    const id = `browser-${n}`;
    if (running.has(id)) continue;
    const batch = nextBatch();
    if (!batch) return;
    start(id, batch);
    event("worker-started", { worker: id, variant: batch.variant, note: `${batch.slugs.length} tools${batch.retest ? " (retest)" : ""}` });
  }
}

let aiRead = 0;
/** AI limits once a minute, or at once when the dashboard asks. Testing never waits for them. */
function readAi() {
  const asked = join(control, "ai.refresh");
  if (!existsSync(asked) && Date.now() - aiRead < 60_000) return;
  rmSync(asked, { force: true });
  aiRead = Date.now();
  // A separate process, so a change to the collector applies without restarting the workers.
  execFile("node", ["scripts/report/ai-status.mjs"], { cwd: root }, (error) => error && console.error(`ai status: ${error.message}`));
}

/* AI agents at work (scripts/report/activity.mjs). One silent for 15 minutes is not shown as working.
   An entry may name a log file instead of reporting: its last write is then the sign of life. */
function agentsAtWork() {
  const folder = join(control, "agents");
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((name) => {
    try {
      const entry = JSON.parse(readFileSync(join(folder, name), "utf8"));
      let seen = Math.max(Date.parse(entry.at) || 0, statSync(join(folder, name)).mtimeMs);
      if (entry.heartbeat) seen = Math.max(seen, statSync(join(root, entry.heartbeat)).mtimeMs);
      return Date.now() - seen < 15 * 60_000 ? [{ ...entry, at: new Date(seen).toISOString() }] : [];
    } catch {
      return [];
    }
  });
}

/* When the report was last written: the dashboard downloads it (megabytes) only when this changes. */
function statusAt() {
  try {
    return statSync(join(root, "docs/report/status/status.json")).mtime.toISOString();
  } catch {
    return "";
  }
}

function publish() {
  readAi();
  refresh();
  const totals = { checks: tools.length * VARIANTS.length, done: 0, PASS: 0, FAIL: 0, "NOT TESTED": 0, BLOCKED: 0 };
  const recent = [];
  for (const [variant, rows] of latest) {
    for (const row of rows.values()) {
      if (!category.has(row.slug)) continue;
      totals.done += 1;
      totals[row.status] = (totals[row.status] || 0) + 1;
      if (row.status === "FAIL") recent.push({ slug: row.slug, variant, note: row.note, at: row.at });
    }
  }
  const workers = [];
  for (let n = 1; n <= MAX; n++) {
    const id = `browser-${n}`;
    const own = running.get(id);
    let heart = null;
    try {
      heart = JSON.parse(readFileSync(join(control, "workers", `${id}.json`), "utf8"));
    } catch {
      /* not started yet */
    }
    if (!own && !heart) continue;
    const silent = heart ? Date.now() - Date.parse(heart.at) : 0;
    const state = !own ? (paused() ? "paused" : "idle") : silent > 120_000 ? "disconnected" : "active";
    workers.push({ ...heart, id, state, category: category.get(heart?.slug) || "", since: own?.since, variant: own?.variant || heart?.variant });
  }
  let tasks = [];
  try {
    tasks = read(join(root, ".ai/work/tasks/QUEUE.tsv")).slice(1).map((l) => l.split("\t")).filter((c) => c[1] === "active")
      .map(([id, , owner, updated, title]) => ({ id, owner, updated, title }));
  } catch {
    /* no queue */
  }
  let fixes = [];
  try {
    fixes = JSON.parse(readFileSync(join(root, "docs/report/fixes.json"), "utf8"));
  } catch {
    /* none claimed yet */
  }
  const events = read(join(control, "events.jsonl")).slice(-200).map((l) => {
    const e = JSON.parse(l);
    return { ...e, category: category.get(e.slug) || "" };
  });
  const state = paused() ? "paused" : !siteUp ? "waiting for the site" : running.size ? "running" : "finished";
  const data = {
    at: new Date().toISOString(), state, build, commit, target, max: MAX, load: Number(loadavg()[0].toFixed(1)), cpus: cpus().length,
    totals, workers, agents: agentsAtWork(), statusAt: statusAt(), retestQueued: retests.length, fixes, tasks, events: events.reverse(),
    failures: recent.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100),
  };
  writeFileSync(join(control, "live.tmp"), JSON.stringify(data));
  try {
    renameSync(join(control, "live.tmp"), join(control, "live.json"));
  } catch {
    /* Windows refuses while the dashboard is reading the file: the next write, in 2 s, gets through */
  }
}

let building = false;
function report() {
  if (building) return;
  building = true;
  execFile("bash", ["scripts/report/build.sh"], { cwd: root }, (error) => {
    building = false;
    if (error) event("report-failed", { note: String(error.message).slice(0, 160) });
  });
}

function scale() {
  const load = loadavg()[0] / cpus().length;
  const before = target;
  // Windows reports no load average, so free memory is the other limit.
  if (load > 1.75 || freemem() < 1e9) target = Math.max(MIN, target - 1);
  else if (load < 1 && freemem() > 3e9) target = Math.min(MAX, target + 1);
  if (before !== target) event("workers-scaled", { note: `${before} to ${target} (load ${loadavg()[0].toFixed(1)} on ${cpus().length} cores)` });
}

const stop = () => {
  for (const w of running.values()) w.child.kill("SIGTERM");
  rmSync(pidFile, { force: true });
  event("supervisor-stopped", {});
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

event("supervisor-started", { note: `${target} workers` });
refresh();
probe();
setInterval(probe, 30_000);
setInterval(dispatch, 3_000);
setInterval(publish, 2_000);
setInterval(scale, 120_000);
setInterval(report, 2 * 60_000);
report();
