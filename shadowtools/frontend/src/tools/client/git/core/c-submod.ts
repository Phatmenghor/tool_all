/* .gitmodules, `git submodule status` and `git worktree list --porcelain` parsing, and repository URL guards for the submodule tools. */
import { clean, invalid, pathArg } from "./c-kit";
import { parseGitUrl } from "./git-url";

/** A repository URL for a command or .gitmodules: https, ssh, scp-like, git:// or a relative ./ ../ path; no credentials, no ext:: transport. */
export function repoUrl(value: string, name = "url", relative = true): string {
  const v = clean(value.trim(), name);
  if (!v || v.startsWith("-") || /\s/.test(v) || /^ext::/i.test(v) || /["'`$;|&<>\\]/.test(v))
    invalid(`${name} must be a plain repository URL`);
  if (/^\.\.?\//.test(v)) {
    if (!relative) invalid(`${name} must not be relative here`);
    return v;
  }
  const u = parseGitUrl(v);
  if (u.error) invalid(`${name}: ${u.error}`);
  if (u.hasCredentials) invalid(`${name} contains credentials; use SSH or a credential helper`);
  if (!["https", "ssh", "scp", "git", "http"].includes(u.form))
    invalid(`${name} must use https, ssh or git (file and other transports are not generated)`);
  return v;
}
export const modName = (v: string): string => {
  const s = clean(v.trim(), "name");
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,100}$/.test(s) || s.includes("..")) invalid("submodule name may use letters, digits and . _ - /");
  return s;
};
export const subPath = (v: string): string => {
  const p = pathArg(v, "path");
  if (!/^[A-Za-z0-9._/-]+$/.test(p) || p.includes("..") || p.startsWith("/") || p.endsWith("/"))
    invalid("path must be a relative directory of letters, digits and . _ - /");
  return p;
};

export interface Submodule {
  name: string;
  path: string;
  url: string;
  branch: string;
  update: string;
  other: Record<string, string>;
  line: number;
}
export function parseGitmodules(text: string): { subs: Submodule[]; errors: string[] } {
  const subs: Submodule[] = [];
  const errors: string[] = [];
  let cur: Submodule | null = null;
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith("#") || l.startsWith(";")) return;
    const sec = /^\[\s*submodule\s+"((?:[^"\\]|\\.)*)"\s*\]$/.exec(l);
    if (sec) {
      cur = { name: sec[1].replace(/\\(.)/g, "$1"), path: "", url: "", branch: "", update: "", other: {}, line: i + 1 };
      subs.push(cur);
      return;
    }
    if (l.startsWith("[")) {
      errors.push(`line ${i + 1}: unknown or malformed section "${l.slice(0, 50)}"`);
      cur = null;
      return;
    }
    const kv = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:=\s*(.*))?$/.exec(l);
    if (!kv) {
      errors.push(`line ${i + 1}: cannot read "${l.slice(0, 50)}"`);
      return;
    }
    if (!cur) {
      errors.push(`line ${i + 1}: setting outside a [submodule "..."] section`);
      return;
    }
    const key = kv[1].toLowerCase();
    const val = (kv[2] ?? "true").replace(/^"(.*)"$/, "$1").trim();
    if (key === "path") cur.path = val;
    else if (key === "url") cur.url = val;
    else if (key === "branch") cur.branch = val;
    else if (key === "update") cur.update = val;
    else cur.other[key] = val;
  });
  return { subs, errors };
}

export interface StatusLine {
  state: "ok" | "uninitialized" | "modified" | "conflict";
  sha: string;
  path: string;
  describe: string;
}
export function parseSubStatus(lines: readonly string[]): StatusLine[] {
  const res: StatusLine[] = [];
  for (const l of lines) {
    const m = /^([ +\-U]?)([0-9a-f]{7,64}) (.+?)(?: \((.*)\))?$/.exec(l.replace(/\r$/, ""));
    if (!m) continue;
    res.push({
      state: m[1] === "-" ? "uninitialized" : m[1] === "+" ? "modified" : m[1] === "U" ? "conflict" : "ok",
      sha: m[2],
      path: m[3],
      describe: m[4] ?? "",
    });
  }
  return res;
}

export interface Worktree {
  path: string;
  head: string;
  branch: string;
  bare: boolean;
  detached: boolean;
  locked: string | null;
  prunable: string | null;
}
export function parseWorktrees(text: string): Worktree[] {
  const res: Worktree[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    const w: Worktree = { path: "", head: "", branch: "", bare: false, detached: false, locked: null, prunable: null };
    for (const l of block.split(/\r?\n/)) {
      if (l.startsWith("worktree ")) w.path = l.slice(9);
      else if (l.startsWith("HEAD ")) w.head = l.slice(5);
      else if (l.startsWith("branch ")) w.branch = l.slice(7).replace(/^refs\/heads\//, "");
      else if (l === "bare") w.bare = true;
      else if (l === "detached") w.detached = true;
      else if (l.startsWith("locked")) w.locked = l.slice(6).trim();
      else if (l.startsWith("prunable")) w.prunable = l.slice(8).trim();
    }
    if (w.path) res.push(w);
  }
  return res;
}
