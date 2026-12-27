/* Reflog text parser and classifier shared by the history and recovery tools (agent B). */
import { fail } from "./errors";

export interface ReflogLine {
  id: string;
  ref: string;
  index: number;
  action: string;
  detail: string;
  /** Normalised kind: commit, amend, checkout, reset, rebase, merge, pull, cherry-pick, revert, branch, stash, clone, other. */
  kind: string;
  /** True when the entry moved the branch away from earlier work (reset, rebase finish, amend, hard moves). */
  rewrites: boolean;
  raw: string;
}

const LINE = /^([0-9a-f]{4,64})\s+(?:\(([^)]*)\)\s+)?(\S+?)@\{([^}]+)\}:\s*(.*)$/i;
const SHORT = /^([0-9a-f]{4,64})\s+(\S+?)@\{([^}]+)\}:\s*(.*)$/i;

export function classify(msg: string): { kind: string; rewrites: boolean } {
  const m = msg.toLowerCase();
  if (m.startsWith("commit (amend)")) return { kind: "amend", rewrites: true };
  if (m.startsWith("commit (merge)") || m.startsWith("merge")) return { kind: "merge", rewrites: false };
  if (m.startsWith("commit (initial)") || m.startsWith("commit")) return { kind: "commit", rewrites: false };
  if (m.startsWith("checkout") || m.startsWith("switch")) return { kind: "checkout", rewrites: false };
  if (m.startsWith("reset")) return { kind: "reset", rewrites: true };
  if (m.startsWith("rebase")) return { kind: "rebase", rewrites: /rebase.*\(finish\)|rebase -i \(finish\)/.test(m) };
  if (m.startsWith("pull")) return { kind: "pull", rewrites: m.includes("rebase") };
  if (m.startsWith("cherry-pick")) return { kind: "cherry-pick", rewrites: false };
  if (m.startsWith("revert")) return { kind: "revert", rewrites: false };
  if (m.startsWith("branch")) return { kind: "branch", rewrites: false };
  if (m.startsWith("clone")) return { kind: "clone", rewrites: false };
  if (m.startsWith("fetch") || m.startsWith("update by push")) return { kind: "fetch", rewrites: false };
  return { kind: "other", rewrites: false };
}

/** Parses `git reflog` / `git reflog --date=iso` / `git log -g --oneline` text. Unparseable lines are skipped and counted. */
export function parseReflog(text: string, max = 5000): { entries: ReflogLine[]; skipped: number } {
  const entries: ReflogLine[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\u001b\[[0-9;]*m/g, "").trim();
    if (!line) continue;
    const m =
      LINE.exec(line) ??
      (() => {
        const s = SHORT.exec(line);
        return s ? [s[0], s[1], undefined, s[2], s[3], s[4]] : null;
      })();
    if (!m) {
      skipped += 1;
      continue;
    }
    if (entries.length >= max) fail("bTooBig", { max, what: "reflog lines" });
    const msg = m[5] as string;
    const colon = msg.indexOf(": ");
    const action = colon > 0 ? msg.slice(0, colon) : msg;
    const k = classify(msg);
    const idx = Number(m[4]);
    entries.push({
      id: m[1],
      ref: m[3] as string,
      index: Number.isFinite(idx) ? idx : entries.length,
      action,
      detail: colon > 0 ? msg.slice(colon + 2) : "",
      kind: k.kind,
      rewrites: k.rewrites,
      raw: line,
    });
  }
  return { entries, skipped };
}
