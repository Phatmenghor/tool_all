/* Provider adapters. probe(worker) reads availability through the provider's own supported interface and never touches credentials.
 * spawnSpec(worker, task, prompt) says how to run one task headless, or null when the worker works from its own session (it then
 * claims tasks through `ai task claim`). */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ROOT } from "../db.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const unknown = (extra = {}) => ({ state: "AVAILABLE", reason: "", retryAt: null, capacity: { usedPercent: null, resetAt: null, credits: null, known: false }, ...extra });

const claude = {
  async probe(w) {
    if (w.mode === "external") return unknown({ reason: "works from its own session; capacity unknown" });
    try {
      const out = JSON.parse(execFileSync("claude", ["auth", "status"], { encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "ignore"] }));
      if (!out.loggedIn) return { state: "AUTH_REQUIRED", reason: "claude CLI not signed in (run: claude auth login)", retryAt: null, capacity: { known: false } };
      return unknown({ reason: "signed in; usage not reported by the CLI" });
    } catch (e) {
      return { state: "UNAVAILABLE", reason: `claude CLI not usable: ${String(e.message).split("\n")[0].slice(0, 80)}`, retryAt: null, capacity: { known: false } };
    }
  },
  spawnSpec(w, task, prompt) {
    if (w.mode === "external") return null;
    return { cmd: "claude", args: ["-p", prompt, "--permission-mode", "acceptEdits"], env: {} };
  },
};

const codex = {
  async probe(w) {
    if (!w.home || !existsSync(join(w.home, "auth.json"))) return { state: "AUTH_REQUIRED", reason: "no Codex sign-in in this profile", retryAt: null, capacity: { known: false } };
    const { readProfile } = await import(join(ROOT, "scripts/codex-accounts.mjs"));
    const r = await readProfile({ id: w.id, home: w.home });
    const capacity = { known: r.auth === true, usedPercent: Math.max(r.usedPrimary ?? -1, r.usedSecondary ?? -1) >= 0 ? Math.max(r.usedPrimary ?? 0, r.usedSecondary ?? 0) : null, resetAt: r.retryAt ?? r.resetsPrimary ?? null, credits: r.credits ?? null, plan: r.plan ?? null };
    if (r.auth === false) return { state: "AUTH_REQUIRED", reason: r.error ?? "not signed in", retryAt: null, capacity };
    if (r.auth === null) return { state: "UNAVAILABLE", reason: r.error ?? "could not read the profile", retryAt: null, capacity };
    if (r.allowed === false || r.reachedType) return { state: "RATE_LIMITED", reason: r.reachedType ?? "usage not allowed", retryAt: r.retryAt ? r.retryAt * 1000 : null, capacity };
    return { state: "AVAILABLE", reason: "", retryAt: null, capacity };
  },
  spawnSpec(w, task, prompt) {
    return { cmd: "codex", args: ["exec", "-s", "workspace-write", "-C", ROOT, prompt], env: { CODEX_HOME: w.home } };
  },
};

const antigravity = {
  async probe() {
    // Only the presence of the CLI is checked; sign-in and usage are not reported by it. A run that says "not signed in" sets AUTH_REQUIRED.
    try {
      const version = execFileSync("agy", ["--version"], { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim();
      return unknown({ reason: `agy ${version}; sign-in and usage not reported by the CLI` });
    } catch {
      return { state: "UNAVAILABLE", reason: "agy CLI not found", retryAt: null, capacity: { known: false } };
    }
  },
  spawnSpec(w, task, prompt) {
    // terminal commands cannot be approved in print mode: the worker uses file read, search and edit tools only
    return { cmd: "agy", args: ["--mode", "accept-edits", "--print-timeout", "30m", "-p", `${prompt}\nDo NOT run terminal commands; use only your file read, search and edit tools.`], env: {} };
  },
};

const mock = {
  async probe() {
    return unknown({ reason: "simulated worker (tests only)", capacity: { known: false, simulated: true } });
  },
  spawnSpec(w, task) {
    return { cmd: process.execPath, args: [join(here, "mock-run.mjs"), task.id], env: { AI_MOCK_WORKER: w.id } };
  },
};

export const ADAPTERS = { claude, codex, antigravity, mock };
