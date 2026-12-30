#!/usr/bin/env node
/* Writes docs/report/control/ai.json: the real account and limits of each AI on this computer, for Admin > Verification.
 *   node scripts/report/ai-status.mjs          once (the supervisor runs it every minute)
 *   node scripts/report/ai-status.mjs --watch  every 30 s, when no supervisor is running
 * A value a provider does not expose stays null. No token, password or key is read into the output.
 * A provider at its limit has its claimed tasks released, so another AI can claim them. */
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const control = join(root, "docs/report/control");
const home = homedir();
const EXHAUSTED = 99;

const json = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
/** Windows that have already reset count as empty. */
const current = (windows) =>
  windows.map((w) => (w.resetsAt && Date.parse(w.resetsAt) < Date.now() ? { ...w, usedPercent: 0, resetsAt: null } : w));
const running = (image) => {
  try {
    const out =
      process.platform === "win32"
        ? execFileSync("tasklist", ["/FI", `IMAGENAME eq ${image}.exe`, "/NH"], { encoding: "utf8" })
        : execFileSync("pgrep", ["-il", image], { encoding: "utf8" });
    return out.toLowerCase().includes(image.toLowerCase());
  } catch {
    return false;
  }
};

function claude() {
  const account = json(join(home, ".claude.json"))?.oauthAccount;
  // Only the Claude app can read the percentages; it (or a status-line hook) saves them here.
  const snapshot = json(join(home, ".cache/ai-usage/claude.json"));
  return {
    id: "claude",
    name: "Claude Code",
    account: account?.emailAddress ?? null,
    connection: account?.emailAddress ? "connected" : "notConnected",
    windows: current((snapshot?.windows ?? []).map((w) => ({ label: w.label, usedPercent: w.percentUsed, resetsAt: w.resetsAt }))),
    readAt: snapshot?.at ?? null,
  };
}

/** The newest rate limits Codex recorded in its own session logs (only the end of each file is read). */
function codexLimits() {
  const sessions = join(home, ".codex/sessions");
  if (!existsSync(sessions)) return null;
  const files = readdirSync(sessions, { recursive: true })
    .filter((f) => String(f).endsWith(".jsonl"))
    .map((f) => join(sessions, String(f)))
    .map((f) => ({ f, at: statSync(f).mtimeMs, size: statSync(f).size }))
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);
  for (const { f, size } of files) {
    const buffer = Buffer.alloc(Math.min(size, 512 * 1024));
    const fd = openSync(f, "r");
    readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    closeSync(fd);
    for (const line of buffer.toString("utf8").split("\n").reverse()) {
      if (!line.includes('"rate_limits"')) continue;
      try {
        const row = JSON.parse(line);
        const limits = row.payload?.rate_limits;
        if (limits?.primary || limits?.secondary) return { limits, at: row.timestamp };
      } catch {
        /* cut line */
      }
    }
  }
  return null;
}

/**
 * A team workspace can run out of credits while the percentages still show room: only the refusal says so.
 * It stands until the 5-hour window it happened in has reset, or a later worker run gets through.
 */
function refused(windows) {
  const log = ["worker-codex.log", "codex-ping.log"]
    .map((f) => join(root, "backups/db", f))
    .filter((f) => existsSync(f))
    .sort((x, y) => statSync(y).mtimeMs - statSync(x).mtimeMs)[0];
  if (!log || !readFileSync(log, "utf8").slice(-2000).includes("out of credits")) return false;
  const reset = windows.find((w) => w.label === "5-hour limit")?.resetsAt;
  return reset ? Date.parse(reset) > Date.now() : Date.now() - statSync(log).mtimeMs < 5 * 3600_000;
}

function codex() {
  const auth = json(join(home, ".codex/auth.json"));
  let account = null;
  try {
    account = JSON.parse(Buffer.from(auth.tokens.id_token.split(".")[1], "base64url").toString()).email ?? null;
  } catch {
    /* signed out, or signed in with a key */
  }
  // Codex logs do not name the account: a reading from before this account signed in belongs to another one.
  const previous = json(join(control, "ai.json"))?.providers?.find((x) => x.id === "codex");
  const since =
    previous?.account === account && previous.since
      ? previous.since
      : existsSync(join(home, ".codex/auth.json"))
        ? statSync(join(home, ".codex/auth.json")).mtime.toISOString()
        : null;
  const latest = codexLimits();
  const found = auth && latest && (!since || latest.at >= since) ? latest : null;
  const windows = found
    ? [found.limits.primary, found.limits.secondary].filter(Boolean).map((w) => ({
        label: w.window_minutes > 1440 ? "Weekly" : "5-hour limit",
        usedPercent: w.used_percent,
        resetsAt: w.resets_at ? new Date(w.resets_at * 1000).toISOString() : null,
      }))
    : [];
  const connection = auth ? "connected" : "notConnected";
  return { id: "codex", name: "Codex CLI", account, since, connection, refused: refused(windows), windows: current(windows), readAt: found?.at ?? null };
}

/** The Antigravity CLI. A program started before the install does not have it on PATH yet. */
export function agyPath() {
  const packages = join(process.env.LOCALAPPDATA ?? "", "Microsoft/WinGet/Packages");
  const folder = existsSync(packages) ? readdirSync(packages).find((d) => d.startsWith("Google.AntigravityCLI")) : null;
  return folder ? join(packages, folder, "agy.exe") : "agy";
}

function antigravity() {
  const log = join(home, ".gemini/antigravity-cli/cli.log");
  const account = existsSync(log) ? (readFileSync(log, "utf8").match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/g)?.at(-1) ?? null) : null;
  let windows = [];
  let connection = "connected";
  try {
    // Tab separated: model pool, window, "NN%" left, reset time.
    const out = execFileSync(agyPath(), ["usage"], { encoding: "utf8", timeout: 30_000, stdio: ["ignore", "pipe", "ignore"] });
    windows = out
      .split("\n")
      .map((l) => l.trim().split("\t"))
      .filter((c) => c[2]?.endsWith("%"))
      .map((c) => ({
        label: `${c[0].replace(/ models$/i, "")} ${c[1].startsWith("Five") ? "5-hour" : "weekly"}`,
        usedPercent: 100 - parseFloat(c[2]),
        resetsAt: c[3] || null,
        // Antigravity also sells Claude and GPT from a separate pool: running out of it does not stop Gemini work.
        separate: !c[0].startsWith("Gemini"),
      }));
    if (!windows.length) connection = "notConnected";
  } catch (error) {
    connection = error.code === "ENOENT" ? "cliUnavailable" : "notConnected";
  }
  return {
    id: "antigravity",
    name: "Gemini / Antigravity",
    account,
    connection,
    windows: current(windows),
    readAt: windows.length ? new Date().toISOString() : null,
  };
}

function tasks() {
  const file = join(root, ".ai/work/tasks/QUEUE.tsv");
  return existsSync(file) ? readFileSync(file, "utf8").split("\n").slice(1).map((l) => l.split("\t")) : [];
}

/** Tools each AI has passed, and those it has on record that are not passed yet (from the report files). */
function toolCounts(id) {
  const folder = join(root, "docs/parallel/reports");
  const mine = id === "codex" ? /^(codex|K\d)/ : id === "antigravity" ? /^antigravity/ : /^(claude|W\d)/;
  const verdicts = new Map();
  for (const file of readdirSync(folder).filter((f) => f.endsWith("-tools.csv") && mine.test(f)).sort()) {
    for (const line of readFileSync(join(folder, file), "utf8").split("\n").slice(1)) {
      const [slug, , verdict] = line.split(",");
      if (verdict) verdicts.set(slug, verdict);
    }
  }
  const completed = [...verdicts.values()].filter((v) => v === "PASS").length;
  return { completed, remaining: verdicts.size - completed };
}

export function collect() {
  mkdirSync(control, { recursive: true });
  const previous = json(join(control, "ai.json"));
  const transfers = previous?.transfers ?? [];
  const providers = [claude(), codex(), antigravity()].map((p) => {
    const own = p.windows.filter((w) => !w.separate);
    const usedPercent = own.length ? Math.max(...own.map((w) => w.usedPercent)) : null;
    // Quota only. Whether the program can be reached is `connection`, never reported as a limit.
    const full = p.refused || own.some((w) => w.usedPercent >= EXHAUSTED);
    const quota = full ? "limitReached" : usedPercent === null ? "unknown" : "available";
    return { ...p, usedPercent, quota };
  });
  const open = providers.filter((p) => p.connection === "connected" && p.quota === "available");
  for (const p of providers) {
    // Never take a task from a program that is still running: it may be writing the same files.
    if (p.quota !== "limitReached" || !open.length || (p.id !== "claude" && running(p.id === "antigravity" ? "agy" : p.id))) continue;
    for (const [id, status, owner] of tasks()) {
      if (status !== "active" || owner !== p.id) continue;
      try {
        execFileSync("bash", ["scripts/task.sh", "release", id, `released automatically: ${p.name} reached its limit`], { cwd: root });
        transfers.unshift({ at: new Date().toISOString(), task: id, from: p.name, to: open.map((o) => o.name).join(", ") });
      } catch {
        /* the queue is locked: next minute */
      }
    }
  }
  const claimed = tasks();
  const data = {
    at: new Date().toISOString(),
    providers: providers.map((p) => ({
      ...p,
      ...toolCounts(p.id),
      tasks: claimed.filter((c) => c[1] === "active" && c[2] === p.id).map((c) => c[0]),
    })),
    transfers: transfers.slice(0, 20),
  };
  writeFileSync(join(control, "ai.tmp"), JSON.stringify(data));
  renameSync(join(control, "ai.tmp"), join(control, "ai.json"));
  return data;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  collect();
  if (process.argv.includes("--watch")) setInterval(collect, 30_000);
}
