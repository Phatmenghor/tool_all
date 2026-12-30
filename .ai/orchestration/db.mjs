/* Local task store: one SQLite file (node:sqlite, built into Node 22.5+; no dependency) under .ai/work/, which is git-ignored.
 * Every state change runs in a BEGIN IMMEDIATE transaction, so two processes (coordinator, workers calling the CLI) never
 * claim the same task. Times are epoch milliseconds. */
import { DatabaseSync } from "node:sqlite";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const AI_DIR = join(ROOT, ".ai");
export const workDir = () => process.env.AI_WORK_DIR || join(AI_DIR, "work");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, feature_id TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  acceptance TEXT NOT NULL DEFAULT '[]', role TEXT NOT NULL DEFAULT '', capabilities TEXT NOT NULL DEFAULT '[]',
  needs TEXT NOT NULL DEFAULT '[]', priority INTEGER NOT NULL DEFAULT 50, deps TEXT NOT NULL DEFAULT '[]',
  owns TEXT NOT NULL DEFAULT '[]', module TEXT NOT NULL DEFAULT '', stage TEXT NOT NULL DEFAULT '', gates TEXT NOT NULL DEFAULT '[]',
  parent TEXT, gate TEXT, status TEXT NOT NULL, worker TEXT, implementer TEXT,
  attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3,
  excluded_workers TEXT NOT NULL DEFAULT '[]', fail_log TEXT NOT NULL DEFAULT '[]',
  checkpoint TEXT NOT NULL DEFAULT '', heartbeat_at INTEGER, lease_until INTEGER, pid INTEGER,
  verification TEXT NOT NULL DEFAULT '[]', blocking_reason TEXT NOT NULL DEFAULT '', paused_from TEXT,
  dedupe_key TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  started_at INTEGER, completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS tasks_status ON tasks(status);
CREATE TABLE IF NOT EXISTS workers (
  id TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT 'AVAILABLE', reason TEXT NOT NULL DEFAULT '', retry_at INTEGER,
  failures INTEGER NOT NULL DEFAULT 0, last_ok_at INTEGER, last_fail_at INTEGER, capacity TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openDb(path) {
  const file = path || join(workDir(), "queue.db");
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=8000; PRAGMA foreign_keys=OFF;");
  db.exec(SCHEMA);
  const cols = db.prepare("PRAGMA table_info(tasks)").all().map((c) => c.name);
  if (!cols.includes("stage")) db.exec("ALTER TABLE tasks ADD COLUMN stage TEXT NOT NULL DEFAULT ''");
  return db;
}

/** Run fn inside one immediate transaction (rolls back on any throw). */
const depth = new WeakMap();
export function tx(db, fn) {
  if ((depth.get(db) ?? 0) > 0) return fn(); // already inside this connection's transaction: join it
  depth.set(db, 1);
  try {
    return txOuter(db, fn);
  } finally {
    depth.set(db, 0);
  }
}
function txOuter(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* already closed by the failure */
    }
    throw error;
  }
}

export const getMeta = (db, key, fallback = null) => {
  const row = db.prepare("SELECT value FROM meta WHERE key=?").get(key);
  return row ? JSON.parse(row.value) : fallback;
};
export const setMeta = (db, key, value) =>
  void db.prepare("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, JSON.stringify(value));
export const delMeta = (db, key) => void db.prepare("DELETE FROM meta WHERE key=?").run(key);

/** Append one audit line (best effort; never breaks a state change). */
export function logEvent(type, data = {}, now = Date.now()) {
  try {
    const dir = join(workDir(), "logs");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "events.jsonl"), JSON.stringify({ at: new Date(now).toISOString(), type, ...data }) + "\n");
  } catch {
    /* logging must not fail the operation */
  }
}

export function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function isAlive(pid) {
  if (!pid || !Number.isInteger(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM"; // another user's process still counts as alive: never steal its task
  }
}

/** Report file of a task: ids such as "F-x/development:review:1" become one safe file name. */
export const reportFile = (id) => join(workDir(), "reports", `${id.replace(/[^\w.-]/g, "_")}.md`);
