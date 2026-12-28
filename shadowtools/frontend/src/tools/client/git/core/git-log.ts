/* Parsers for pasted Git output: log (default, oneline and tab separated, with --stat/--numstat), shortlog, status, diff --stat, branch -vv,
 * stash list, blame, count-objects. Pure text in, plain objects out; nothing reads a repository. */

export interface GitDate {
  /** Milliseconds since the epoch (UTC). */
  ms: number;
  /** Offset from UTC in minutes as written in the text. */
  offset: number;
  /** Local wall-clock parts as written (author time zone). */
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  /** 0 = Sunday. */
  wday: number;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function build(y: number, mo: number, d: number, h: number, mi: number, s: number, offset: number): GitDate | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 60) return null;
  const local = Date.UTC(y, mo - 1, d, h, mi, s);
  const chk = new Date(local);
  if (chk.getUTCMonth() !== mo - 1) return null;
  return { ms: local - offset * 60000, offset, y, mo, d, h, mi, wday: chk.getUTCDay() };
}

const off = (sign: string, hh: string, mm: string) => (sign === "-" ? -1 : 1) * (Number(hh) * 60 + Number(mm));

/** ISO 8601 (%aI, %ci, --date=iso), the default `Thu Jan 15 10:00:00 2026 +0200` form, and unix seconds (%at, optionally with a zone). */
export function parseGitDate(raw: string): GitDate | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|([+-])(\d{2}):?(\d{2}))?$/.exec(s);
  if (m) return build(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), m[8] ? off(m[8], m[9], m[10]) : 0);
  m = /^(?:[A-Za-z]{3},? )?(?:[A-Za-z]{3} )?(\d{1,2}) ([A-Za-z]{3}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s);
  if (m) {
    const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1;
    return mo ? build(+m[3], mo, +m[1], +m[4], +m[5], +m[6], off(m[7], m[8], m[9])) : null;
  }
  m = /^[A-Za-z]{3} ([A-Za-z]{3}) (\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\d{4}) ([+-])(\d{2})(\d{2})$/.exec(s);
  if (m) {
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    return mo ? build(+m[6], mo, +m[2], +m[3], +m[4], +m[5], off(m[7], m[8], m[9])) : null;
  }
  m = /^(\d{9,11})(?: ([+-])(\d{2})(\d{2}))?$/.exec(s);
  if (m) {
    const o = m[2] ? off(m[2], m[3], m[4]) : 0;
    const t = new Date(Number(m[1]) * 1000 + o * 60000);
    return build(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds(), o);
  }
  return null;
}

export const isoDay = (d: GitDate): string =>
  `${String(d.y).padStart(4, "0")}-${String(d.mo).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
export const isoUtc = (ms: number): string => new Date(ms).toISOString().replace(".000Z", "Z");

export interface FileStat {
  path: string;
  added: number;
  deleted: number;
  binary: boolean;
}

export interface LogCommit {
  hash: string;
  parents: string[];
  author: string;
  email: string;
  date: GitDate | null;
  dateRaw: string;
  subject: string;
  body: string;
  refs: string[];
  files: FileStat[];
  /** Totals from numstat lines, or from a `--shortstat`/`--stat` summary when no per-file lines exist. */
  added: number;
  deleted: number;
  merge: boolean;
  fileCount: number;
}

export interface LogParse {
  commits: LogCommit[];
  format: "default" | "tsv" | "oneline" | "none";
  skipped: number;
}

const HASH = "[0-9a-f]{7,64}";
const empty = (): LogCommit => ({
  hash: "",
  parents: [],
  author: "",
  email: "",
  date: null,
  dateRaw: "",
  subject: "",
  body: "",
  refs: [],
  files: [],
  added: 0,
  deleted: 0,
  merge: false,
  fileCount: 0,
});

const NUMSTAT = /^(\d+|-)\t(\d+|-)\t(.+)$/;
const SUMMARY = /^\s*(\d+) files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?\s*$/;

function renamePath(p: string): string {
  const m = /^(.*)\{(.*) => (.*)\}(.*)$/.exec(p);
  if (m) return `${m[1]}${m[3]}${m[4]}`.replace(/\/\//g, "/");
  const a = p.split(" => ");
  return a.length === 2 ? a[1] : p;
}

function addNumstat(c: LogCommit, l: string): boolean {
  const m = NUMSTAT.exec(l);
  if (!m) return false;
  const binary = m[1] === "-";
  c.files.push({ path: renamePath(m[3]), added: binary ? 0 : Number(m[1]), deleted: binary ? 0 : Number(m[2]), binary });
  return true;
}

function finish(c: LogCommit): LogCommit {
  if (c.files.length) {
    c.added = c.files.reduce((a, f) => a + f.added, 0);
    c.deleted = c.files.reduce((a, f) => a + f.deleted, 0);
    c.fileCount = c.files.length;
  }
  c.merge = c.parents.length > 1;
  c.body = c.body.replace(/\s+$/, "");
  return c;
}

const parseRefs = (s: string): string[] =>
  s
    .replace(/^\(|\)$/g, "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function parseDefault(lines: string[]): LogParse {
  const commits: LogCommit[] = [];
  let c: LogCommit | null = null;
  let inMsg = false;
  let skipped = 0;
  let msg: string[] = [];
  const push = () => {
    if (!c) return;
    const t = msg.slice();
    while (t.length && t[t.length - 1] === "") t.pop();
    c.subject = t[0] ?? "";
    c.body = t.slice(1).join("\n").replace(/^\n+/, "");
    commits.push(finish(c));
    msg = [];
  };
  for (const raw of lines) {
    const l = raw.replace(/^[*|\\/ ]+(?=commit )/, "");
    const cm = new RegExp(`^commit (${HASH})(?: \\((.*)\\))?(?: \\(from (${HASH})\\))?\\s*$`).exec(l);
    if (cm) {
      push();
      c = empty();
      c.hash = cm[1];
      c.refs = cm[2] ? parseRefs(cm[2]) : [];
      inMsg = false;
      continue;
    }
    if (!c) {
      if (l.trim()) skipped += 1;
      continue;
    }
    if (!inMsg) {
      let m: RegExpExecArray | null;
      if ((m = /^Merge:\s+(.*)$/.exec(l))) c.parents = m[1].split(/\s+/);
      else if ((m = /^(Author|Commit):\s+(.*?)\s*(?:<([^>]*)>)?\s*$/.exec(l))) {
        if (m[1] === "Author") {
          c.author = m[2];
          c.email = m[3] ?? "";
        }
      } else if ((m = /^(AuthorDate|Date):\s+(.*)$/.exec(l))) {
        c.dateRaw = m[2];
        c.date = parseGitDate(m[2]);
      } else if (/^\s{4}/.test(l) || l === "") {
        if (l === "" && !c.dateRaw) continue;
        if (l === "") {
          inMsg = true;
        }
      }
      continue;
    }
    if (/^ {4}/.test(l)) {
      msg.push(l.slice(4));
      continue;
    }
    if (l === "") {
      if (msg.length) msg.push("");
      continue;
    }
    if (addNumstat(c, l)) continue;
    const sm = SUMMARY.exec(l);
    if (sm) {
      c.fileCount = Number(sm[1]);
      if (!c.files.length) {
        c.added = Number(sm[2] ?? 0);
        c.deleted = Number(sm[3] ?? 0);
      }
    }
  }
  push();
  return { commits, format: "default", skipped };
}

function parseTsv(lines: string[]): LogParse {
  const commits: LogCommit[] = [];
  let c: LogCommit | null = null;
  let skipped = 0;
  for (const l of lines) {
    const cols = l.split("\t");
    if (cols.length >= 5 && new RegExp(`^${HASH}$`).test(cols[0].replace(/^[*|\\/ ]+/, ""))) {
      if (c) commits.push(finish(c));
      c = empty();
      c.hash = cols[0].replace(/^[*|\\/ ]+/, "");
      c.author = cols[1];
      c.email = cols[2];
      c.dateRaw = cols[3];
      c.date = parseGitDate(cols[3]);
      c.subject = cols.slice(4).join("\t");
      continue;
    }
    if (!c) {
      if (l.trim()) skipped += 1;
      continue;
    }
    if (addNumstat(c, l)) continue;
    const sm = SUMMARY.exec(l);
    if (sm) {
      c.fileCount = Number(sm[1]);
      if (!c.files.length) {
        c.added = Number(sm[2] ?? 0);
        c.deleted = Number(sm[3] ?? 0);
      }
    } else if (l.trim()) skipped += 1;
  }
  if (c) commits.push(finish(c));
  return { commits, format: "tsv", skipped };
}

function parseOneline(lines: string[]): LogParse {
  const commits: LogCommit[] = [];
  let skipped = 0;
  for (const l of lines) {
    const m = new RegExp(`^[*|\\\\/ ]*(${HASH})(?: \\(([^)]*)\\))? (.*)$`).exec(l);
    if (m) {
      const c = empty();
      c.hash = m[1];
      c.refs = m[2] ? parseRefs(m[2]) : [];
      c.subject = m[3];
      commits.push(finish(c));
    } else if (new RegExp(`^[*|\\\\/ ]*(${HASH})$`).test(l)) {
      const c = empty();
      c.hash = l.replace(/^[*|\\/ ]+/, "");
      commits.push(finish(c));
    } else if (l.trim() && !/^[*|\\/ _]+$/.test(l)) skipped += 1;
  }
  return { commits, format: "oneline", skipped };
}

/** Detects and parses `git log` output. Unknown lines are counted in `skipped`. */
export function parseLog(lines: readonly string[]): LogParse {
  const ls = lines.map((l) => l.replace(/\r$/, ""));
  const first = ls.find((l) => l.trim() !== "") ?? "";
  if (/^[*|\\/ ]*commit [0-9a-f]{7,64}/.test(first)) return parseDefault(ls);
  if (ls.some((l) => new RegExp(`^[*|\\\\/ ]*${HASH}\\t[^\\t]*\\t[^\\t]*\\t[^\\t]*\\t`).test(l))) return parseTsv(ls);
  if (ls.some((l) => new RegExp(`^[*|\\\\/ ]*${HASH}( |$)`).test(l))) return parseOneline(ls);
  return { commits: [], format: "none", skipped: ls.filter((l) => l.trim()).length };
}

/** The command that produces the tab separated format every analyzer understands best. */
export const LOG_COMMAND = `git log --numstat --date=iso-strict --format="%H%x09%an%x09%ae%x09%aI%x09%s"`;

// ------------------------------------------------------------------------------------------------- shortlog
export interface ShortlogEntry {
  author: string;
  email: string;
  count: number;
  subjects: string[];
}

/** `git shortlog -sn[e]` (`  42\tName <email>`) and the plain form (`Name (3):` with indented subjects). */
export function parseShortlog(lines: readonly string[]): ShortlogEntry[] {
  const out: ShortlogEntry[] = [];
  let cur: ShortlogEntry | null = null;
  for (const l of lines) {
    let m = /^\s*(\d+)\t(.*?)\s*(?:<([^>]*)>)?\s*$/.exec(l);
    if (m) {
      out.push({ author: m[2], email: m[3] ?? "", count: Number(m[1]), subjects: [] });
      cur = null;
      continue;
    }
    m = /^(\S.*?)\s*(?:<([^>]*)>)?\s+\((\d+)\):$/.exec(l);
    if (m) {
      cur = { author: m[1], email: m[2] ?? "", count: Number(m[3]), subjects: [] };
      out.push(cur);
      continue;
    }
    if (cur && /^\s+\S/.test(l)) cur.subjects.push(l.trim());
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- status
export interface StatusEntry {
  x: string;
  y: string;
  path: string;
  from?: string;
}

export interface StatusParse {
  branch: string;
  upstream: string;
  ahead: number;
  behind: number;
  gone: boolean;
  detached: boolean;
  entries: StatusEntry[];
  clean: boolean;
  staged: number;
  unstaged: number;
  untracked: number;
  conflicted: number;
}

const CONFLICT = new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);

/** `git status -sb`, `git status --porcelain[=v1] [-b]` and the long human readable form. */
export function parseStatus(lines: readonly string[]): StatusParse {
  const r: StatusParse = {
    branch: "",
    upstream: "",
    ahead: 0,
    behind: 0,
    gone: false,
    detached: false,
    entries: [],
    clean: true,
    staged: 0,
    unstaged: 0,
    untracked: 0,
    conflicted: 0,
  };
  let section: "" | "staged" | "unstaged" | "untracked" | "conflict" = "";
  for (const raw of lines) {
    const l = raw.replace(/\r$/, "");
    let m: RegExpExecArray | null;
    if ((m = /^## (?:No commits yet on |Initial commit on )(.+)$/.exec(l))) {
      r.branch = m[1];
      continue;
    }
    if ((m = /^## (HEAD) \(no branch\)$/.exec(l))) {
      r.branch = "HEAD";
      r.detached = true;
      continue;
    }
    if ((m = /^## ([^.\s][^\s]*?)(?:\.\.\.(\S+))?(?: \[(.*)\])?$/.exec(l))) {
      r.branch = m[1];
      r.upstream = m[2] ?? "";
      const t = m[3] ?? "";
      r.gone = /gone/.test(t);
      r.ahead = Number(/ahead (\d+)/.exec(t)?.[1] ?? 0);
      r.behind = Number(/behind (\d+)/.exec(t)?.[1] ?? 0);
      continue;
    }
    if ((m = /^On branch (.+)$/.exec(l))) {
      r.branch = m[1];
      continue;
    }
    if ((m = /^HEAD detached (?:at|from) (\S+)/.exec(l))) {
      r.branch = m[1];
      r.detached = true;
      continue;
    }
    if ((m = /^Your branch is (?:up to date with|ahead of|behind) '([^']+)'(?: by (\d+) commits?)?/.exec(l))) {
      r.upstream = m[1];
      if (/ahead of/.test(l)) r.ahead = Number(m[2] ?? 0);
      if (/behind/.test(l)) r.behind = Number(m[2] ?? 0);
      continue;
    }
    if ((m = /^Your branch and '([^']+)' have diverged,/.exec(l))) {
      r.upstream = m[1];
      continue;
    }
    if ((m = /^and have (\d+) and (\d+) different commits each/.exec(l))) {
      r.ahead = Number(m[1]);
      r.behind = Number(m[2]);
      continue;
    }
    if (/^Changes to be committed:/.test(l)) section = "staged";
    else if (/^Changes not staged for commit:/.test(l)) section = "unstaged";
    else if (/^Untracked files:/.test(l)) section = "untracked";
    else if (/^Unmerged paths:/.test(l)) section = "conflict";
    else if (/^\t/.test(l) && section) {
      const t = l.slice(1).trim();
      if (
        (m =
          /^(new file|modified|deleted|renamed|typechange|both modified|both added|deleted by us|deleted by them|added by us|added by them|both deleted):\s+(.*)$/.exec(
            t,
          ))
      ) {
        const code: Record<string, string> = {
          "new file": "A",
          modified: "M",
          deleted: "D",
          renamed: "R",
          typechange: "T",
          "both modified": "UU",
          "both added": "AA",
          "both deleted": "DD",
          "deleted by us": "DU",
          "deleted by them": "UD",
          "added by us": "AU",
          "added by them": "UA",
        };
        const c = code[m[1]];
        r.entries.push(
          section === "staged"
            ? { x: c, y: " ", path: m[2] }
            : section === "conflict"
              ? { x: c[0], y: c[1] ?? c[0], path: m[2] }
              : { x: " ", y: c, path: m[2] },
        );
      } else if (section === "untracked") r.entries.push({ x: "?", y: "?", path: t });
    } else if (/^[ MTADRCU?!]{2} \S/.test(l)) {
      const xy = l.slice(0, 2);
      let path = l.slice(3);
      let from: string | undefined;
      if ((xy[0] === "R" || xy[0] === "C" || xy[1] === "R" || xy[1] === "C") && path.includes(" -> ")) {
        [from, path] = path.split(" -> ");
      }
      r.entries.push({ x: xy[0], y: xy[1], path: path.replace(/^"(.*)"$/, "$1"), from });
    }
  }
  for (const e of r.entries) {
    if (e.x === "?" && e.y === "?") r.untracked += 1;
    else if (CONFLICT.has(e.x + e.y)) r.conflicted += 1;
    else {
      if (e.x !== " " && e.x !== "!") r.staged += 1;
      if (e.y !== " " && e.y !== "!") r.unstaged += 1;
    }
  }
  r.clean = r.entries.length === 0;
  return r;
}

// ------------------------------------------------------------------------------------------------- diff --stat, branch -vv, stash list, blame, count-objects
export interface StatLine {
  path: string;
  changes: number;
  plus: number;
  minus: number;
  binary: boolean;
}

/** `git diff --stat` / `--numstat` lines. */
export function parseDiffStat(lines: readonly string[]): {
  files: StatLine[];
  summary: { files: number; added: number; deleted: number } | null;
} {
  const files: StatLine[] = [];
  let summary: { files: number; added: number; deleted: number } | null = null;
  for (const l of lines) {
    let m = /^\s*(.+?)\s+\|\s+(\d+)\s*([+-]*)\s*$/.exec(l);
    if (m) {
      files.push({
        path: renamePath(m[1]),
        changes: Number(m[2]),
        plus: (m[3].match(/\+/g) ?? []).length,
        minus: (m[3].match(/-/g) ?? []).length,
        binary: false,
      });
      continue;
    }
    m = /^\s*(.+?)\s+\|\s+Bin(?: (\d+) -> (\d+) bytes)?\s*$/.exec(l);
    if (m) {
      files.push({ path: m[1], changes: 0, plus: 0, minus: 0, binary: true });
      continue;
    }
    m = NUMSTAT.exec(l);
    if (m) {
      const bin = m[1] === "-";
      const a = bin ? 0 : Number(m[1]);
      const d = bin ? 0 : Number(m[2]);
      files.push({ path: renamePath(m[3]), changes: a + d, plus: a, minus: d, binary: bin });
      continue;
    }
    const sm = SUMMARY.exec(l);
    if (sm) summary = { files: Number(sm[1]), added: Number(sm[2] ?? 0), deleted: Number(sm[3] ?? 0) };
  }
  return { files, summary };
}

export interface BranchLine {
  name: string;
  current: boolean;
  hash: string;
  upstream: string;
  ahead: number;
  behind: number;
  gone: boolean;
  subject: string;
  worktree: string;
  remote: boolean;
}

/** `git branch -vv` (and `-avv`). */
// the leading marker column is optional: callers trim their lines, which removes the two-space indent
export function parseBranchVv(lines: readonly string[]): BranchLine[] {
  const out: BranchLine[] = [];
  for (const l of lines) {
    const m = new RegExp(
      `^\\s*([*+])?\\s*(\\(HEAD detached [^)]*\\)|\\S+)\\s+(${HASH})\\s*(?:\\(([^)]*)\\)\\s+)?(?:\\[([^\\]]*)\\]\\s*)?(.*)$`,
    ).exec(l);
    if (!m) continue;
    const info = m[5] ?? "";
    const up = info.split(":")[0].trim();
    const name = m[2];
    out.push({
      name: name.replace(/^remotes\//, ""),
      current: m[1] === "*",
      hash: m[3],
      upstream: up,
      ahead: Number(/ahead (\d+)/.exec(info)?.[1] ?? 0),
      behind: Number(/behind (\d+)/.exec(info)?.[1] ?? 0),
      gone: /gone/.test(info),
      subject: m[6].trim(),
      worktree: m[4] ?? "",
      remote: name.startsWith("remotes/"),
    });
  }
  return out;
}

export interface StashLine {
  index: number;
  branch: string;
  message: string;
  kind: "WIP" | "On" | "other";
  hash: string;
}

/** `git stash list` (stash@{0}: WIP on main: abc1234 subject / On main: message). */
export function parseStashList(lines: readonly string[]): StashLine[] {
  const out: StashLine[] = [];
  for (const l of lines) {
    const m = /^stash@\{(\d+)\}: (?:(WIP on|On) ([^:]+): ?(.*)|(.*))$/.exec(l.trim());
    if (!m) continue;
    const msg = m[4] ?? m[5] ?? "";
    const hm = /^([0-9a-f]{7,40}) (.*)$/.exec(msg);
    out.push({
      index: Number(m[1]),
      branch: m[3] ?? "",
      message: hm && m[2] === "WIP on" ? hm[2] : msg,
      kind: m[2] === "WIP on" ? "WIP" : m[2] === "On" ? "On" : "other",
      hash: hm && m[2] === "WIP on" ? hm[1] : "",
    });
  }
  return out;
}

export interface BlameLine {
  hash: string;
  author: string;
  time: number | null;
  line: number;
  content: string;
  file: string;
}

/** `git blame --porcelain` and the default `^abc1234 (Author 2026-01-15 10:00:00 +0000 1) content` form. */
export function parseBlame(lines: readonly string[]): BlameLine[] {
  const out: BlameLine[] = [];
  const meta = new Map<string, { author: string; time: number | null; file: string }>();
  let cur: { hash: string; line: number } | null = null;
  for (const l of lines) {
    let m: RegExpExecArray | null;
    if (cur === null && (m = /^([0-9a-f]{40,64}) \d+ (\d+)(?: \d+)?$/.exec(l))) {
      cur = { hash: m[1], line: Number(m[2]) };
      if (!meta.has(m[1])) meta.set(m[1], { author: "", time: null, file: "" });
      continue;
    }
    if (cur) {
      if (l.startsWith("\t")) {
        const x = meta.get(cur.hash)!;
        out.push({ hash: cur.hash, author: x.author, time: x.time, line: cur.line, content: l.slice(1), file: x.file });
        cur = null;
      } else {
        const x = meta.get(cur.hash)!;
        if ((m = /^author (.*)$/.exec(l))) x.author = m[1];
        else if ((m = /^author-time (\d+)$/.exec(l))) x.time = Number(m[1]) * 1000;
        else if ((m = /^filename (.*)$/.exec(l))) x.file = m[1];
      }
      continue;
    }
    m = /^\^?([0-9a-f]{6,64})\s+(?:(\S+)\s+)?\((.*?)\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} [+-]\d{4})\s+(\d+)\)\s?(.*)$/.exec(l);
    if (m) {
      const d = parseGitDate(m[4]);
      out.push({ hash: m[1], author: m[3].trim(), time: d?.ms ?? null, line: Number(m[5]), content: m[6], file: m[2] ?? "" });
    }
  }
  return out;
}

export interface CountObjects {
  [key: string]: number;
}

const UNIT: Record<string, number> = {
  bytes: 1,
  byte: 1,
  b: 1,
  kib: 1024,
  mib: 1048576,
  gib: 1073741824,
  kb: 1024,
  mb: 1048576,
  gb: 1073741824,
};

/** `git count-objects -v` / `-vH` to numbers (sizes in bytes). */
export function parseCountObjects(lines: readonly string[]): CountObjects {
  const out: CountObjects = {};
  for (const l of lines) {
    const m = /^([a-z-]+):\s*([\d.]+)\s*([A-Za-z]*)\s*$/.exec(l.trim());
    if (!m) continue;
    const mult = m[3] ? (UNIT[m[3].toLowerCase()] ?? 1) : 1;
    // Without -H the size keys are in KiB.
    const kib = !m[3] && /^(size|size-pack|size-garbage)$/.test(m[1]) ? 1024 : 1;
    out[m[1]] = Math.round(Number(m[2]) * mult * kib);
  }
  return out;
}

export function humanBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ["KiB", "MiB", "GiB", "TiB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v < 10 ? 2 : 1)} ${u[i]}`;
}
