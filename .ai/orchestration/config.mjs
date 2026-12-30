/* Loads .ai/config/workflow.json and the worker list (local .ai/config/workers.json, else workers.example.json).
 * AI_WORKERS_FILE overrides the worker file (tests). Nothing here reads credentials. */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { AI_DIR, readJson } from "./db.mjs";

const expand = (p) => (typeof p === "string" && p.startsWith("~") ? join(homedir(), p.slice(1)) : p);

export function loadConfig(overrides = {}) {
  const workflow = readJson(join(AI_DIR, "config/workflow.json"), {});
  const file = process.env.AI_WORKERS_FILE || (existsSync(join(AI_DIR, "config/workers.json")) ? join(AI_DIR, "config/workers.json") : join(AI_DIR, "config/workers.example.json"));
  const raw = readJson(file, { workers: {} });
  const all = workflow.capabilities ?? [];
  const order = workflow.providerPriority ?? ["codex", "antigravity", "claude"];
  const workers = {};
  for (const [id, w] of Object.entries(raw.workers ?? {})) {
    workers[id] = {
      id, provider: w.provider, enabled: w.enabled !== false, mode: w.mode ?? "headless", home: expand(w.home),
      capabilities: w.capabilities === "all" || !w.capabilities ? all : w.capabilities,
      forbids: w.forbids ?? [], max: w.max ?? 1, command: w.command,
      rank: w.rank ?? (order.includes(w.provider) ? order.indexOf(w.provider) : order.length), // lower = used first
    };
  }
  return { ...workflow, workers, workersFile: file.replace(AI_DIR + "/", ""), ...overrides };
}
