/* Agent A kit: single-form command wrappers, pasted-log helpers and small statistics functions shared by the A tool modules. */
import { Opts } from "../../shared/opts";
import { cmdOptionsFor, runCmd, type CmdDef } from "./git-gen";
import { CMDS } from "./git-cmds";
import { gitLine, type Shell } from "./git-cli";
import { allLines, fail, inp, mk, out, pad, se, type GitOption, type GitTool, type Pair, type Sample } from "./git-common";
import { SAMPLE_LOG, SAMPLE_ONELINE } from "./a-samples";
import { LOG_COMMAND, isoDay, parseGitDate, parseLog, type GitDate, type LogCommit, type LogParse } from "./git-log";

export const KH_OK = true;

/** A tool that wraps exactly one form (`mode`) of a table-driven command. */
export function viaCmd(p: {
  sub: string;
  mode?: string;
  kh: string;
  ov: Pair;
  use?: Pair;
  limPlus?: Pair;
  s: readonly [Sample, Sample];
  refs?: string[];
  extraOpts?: GitOption[];
  post?: (text: string, o: Opts) => string;
  fixed?: Record<string, string | number | boolean>;
}): GitTool {
  const def: CmdDef = CMDS[p.sub];
  const mode = p.mode ?? def.modes[0].id;
  const m = def.modes.find((x) => x.id === mode)!;
  return mk({
    kind: "gen",
    kh: p.kh,
    ov: p.ov,
    use: p.use,
    limPlus:
      p.limPlus ??
      (m.danger
        ? [
            "The destructive form is withheld until you tick the confirmation option.",
            "ទម្រង់ដែលបំផ្លាញទិន្នន័យត្រូវបានទុកមិនបង្ហាញរហូតដល់អ្នកធីកជម្រើសបញ្ជាក់។",
          ]
        : undefined),
    opts: [...cmdOptionsFor(def, mode).filter((x) => !(p.fixed && x.name in p.fixed)), ...(p.extraOpts ?? [])],
    s: p.s,
    refs: p.refs ?? [def.ref, "git-cli"],
    run: (o) => {
      const t = runCmd(def, p.fixed ? new Opts({ ...o.raw, ...p.fixed }) : o, mode);
      return out(p.post ? p.post(t, o) : t, `git-${p.sub}.txt`);
    },
  });
}

// ------------------------------------------------------------------------------------------------- pasted log
export function getLog(text: string, command = LOG_COMMAND): LogParse {
  const r = parseLog(allLines(text, "git log output"));
  if (r.commits.length === 0) fail("aNoCommits", { command });
  return r;
}

export const authorKey = (c: LogCommit): string => (c.email ? `${c.author} <${c.email}>` : c.author || "(unknown)");

export function groupCount<T>(items: readonly T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
  return m;
}

export const sortedDesc = (m: Map<string, number>): [string, number][] =>
  [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

export function needDates(commits: readonly LogCommit[]): (LogCommit & { date: GitDate })[] {
  const d = commits.filter((c): c is LogCommit & { date: GitDate } => c.date !== null);
  if (d.length === 0) fail("aNothing", { expected: "dates (use the tab separated format with %aI or the default git log)" });
  return d;
}

export const monthKey = (d: GitDate): string => `${String(d.y).padStart(4, "0")}-${String(d.mo).padStart(2, "0")}`;
export const dayKey = isoDay;

/** ISO week "YYYY-Www" of a local date. */
export function weekKey(d: GitDate): string {
  const t = new Date(Date.UTC(d.y, d.mo - 1, d.d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

// ------------------------------------------------------------------------------------------------- statistics
export const sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);
export const mean = (a: readonly number[]): number => (a.length ? sum(a) / a.length : 0);
export function percentile(a: readonly number[], p: number): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
export const median = (a: readonly number[]): number => percentile(a, 0.5);
export const fixed = (n: number, d = 1): string => (Number.isInteger(n) ? String(n) : n.toFixed(d));

export function bar(n: number, max: number, width = 30): string {
  if (max <= 0 || n <= 0) return "";
  return "#".repeat(Math.max(1, Math.round((n / max) * width)));
}

/** Human duration from milliseconds ("2d 3h", "45m"). */
export function duration(ms: number): string {
  const m = Math.round(Math.abs(ms) / 60000);
  if (m < 1) return "<1m";
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mi = m % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${mi}m`;
  return `${mi}m`;
}

export const HEAT = [" ", ".", ":", "o", "O", "#"] as const;
export const heatChar = (n: number, max: number): string =>
  n <= 0 || max <= 0 ? HEAT[0] : HEAT[Math.min(5, 1 + Math.floor((n / max) * 4.999))];

export interface FileAgg {
  path: string;
  commits: number;
  added: number;
  deleted: number;
  authors: Map<string, number>;
}

export function fileAggregate(commits: readonly LogCommit[]): FileAgg[] {
  const m = new Map<string, FileAgg>();
  for (const c of commits)
    for (const f of c.files) {
      let a = m.get(f.path);
      if (!a) m.set(f.path, (a = { path: f.path, commits: 0, added: 0, deleted: 0, authors: new Map() }));
      a.commits += 1;
      a.added += f.added;
      a.deleted += f.deleted;
      a.authors.set(authorKey(c), (a.authors.get(authorKey(c)) ?? 0) + 1);
    }
  return [...m.values()];
}

/** Splits a paste into blocks separated by a line containing only `---`. */
export function blocks(text: string, want = 2): string[] {
  const parts = text.replace(/\r\n?/g, "\n").split(/^\s*---\s*$/m);
  if (parts.length < want || parts.slice(0, want).some((p) => !p.trim())) fail("aTwoBlocks");
  return parts.map((p) => p.trim());
}

export { pad };

export const scopeOpt = se(
  "scope",
  ["local", "global", "system"],
  "local",
  "Configuration scope: local (this repository), global (your user) or system.",
  "វិសាលភាពការកំណត់៖ local (repository នេះ) global (អ្នកប្រើរបស់អ្នក) ឬ system។",
);
export const cfgLine = (scope: string, key: string, value: string, shell: Shell): string =>
  gitLine(["config", `--${scope}`, key, value], shell);

export interface TagLine {
  name: string;
  hash: string;
  date: GitDate | null;
  type: string;
  subject: string;
}

/** Tag lists in the forms people paste: plain names, `git show-ref --tags`, `name|date|type|subject` from for-each-ref, or `hash<TAB>refs/tags/name`. */
export function parseTagLines(text: string): TagLine[] {
  const out: TagLine[] = [];
  for (const l of allLines(text, "tags")
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith("#"))) {
    let m = /^([0-9a-f]{7,64})\s+refs\/tags\/(\S+?)(\^\{\})?$/.exec(l);
    if (m) {
      if (!m[3]) out.push({ name: m[2], hash: m[1], date: null, type: "", subject: "" });
      continue;
    }
    if (l.includes("|")) {
      const f = l.split("|").map((x) => x.trim());
      out.push({ name: f[0], hash: "", date: parseGitDate(f[1] ?? ""), type: f[2] ?? "", subject: f.slice(3).join("|") });
      continue;
    }
    m = /^(\S+)(?:\s+(.*))?$/.exec(l);
    if (m)
      out.push({
        name: m[1],
        hash: "",
        date: m[2] ? parseGitDate(m[2]) : null,
        type: "",
        subject: m[2] && !parseGitDate(m[2]) ? m[2] : "",
      });
  }
  if (!out.length) fail("aNothing", { expected: "tag names, git show-ref --tags or git for-each-ref output" });
  return out;
}

/** The command that prints tags with dates for the tag tools. */
export const TAG_COMMAND = `git for-each-ref --sort=creatordate --format='%(refname:short)|%(creatordate:iso-strict)|%(objecttype)|%(subject)' refs/tags`;

export const SAMPLE_TAGS = [
  "v1.0.0|2025-12-01T09:00:00+00:00|tag|Release 1.0.0",
  "v1.0.1|2025-12-10T10:00:00+00:00|tag|Hotfix",
  "v1.1.0-rc.1|2026-01-05T08:00:00+00:00|commit|",
  "v1.1.0|2026-01-12T12:00:00+00:00|tag|Release 1.1.0",
  "nightly-20260113|2026-01-13T01:00:00+00:00|commit|",
].join("\n");

// ------------------------------------------------------------------------------------------------- branch lists
export const BRANCH_REF_COMMAND = `git for-each-ref --sort=committerdate --format='%(refname:short)|%(committerdate:iso-strict)|%(authorname)|%(upstream:short)|%(upstream:track)|%(subject)' refs/heads refs/remotes`;
export interface BranchRef {
  name: string;
  date: GitDate | null;
  author: string;
  upstream: string;
  track: string;
  subject: string;
}
export function parseBranchRefs(text: string): BranchRef[] {
  const r: BranchRef[] = [];
  for (const l of allLines(text, "branch list")
    .map((x) => x.trim())
    .filter(Boolean)) {
    const f = l.split("|");
    if (f.length < 2) continue;
    r.push({
      name: f[0],
      date: parseGitDate(f[1]),
      author: f[2] ?? "",
      upstream: f[3] ?? "",
      track: f[4] ?? "",
      subject: f.slice(5).join("|"),
    });
  }
  if (!r.length) fail("aNothing", { expected: "git for-each-ref output (see the limits)" });
  return r;
}
export const SAMPLE_BRANCH_REFS = [
  "feature/old-idea|2025-06-01T10:00:00+00:00|Ada|origin/feature/old-idea|[gone]|try old idea",
  "bugfix/login-crash|2025-11-20T09:30:00+00:00|Grace|origin/bugfix/login-crash||fix: crash on login",
  "feature/search|2026-01-10T16:00:00+00:00|Linus|origin/feature/search|[ahead 2]|feat: search box",
  "main|2026-01-14T08:00:00+00:00|Ada|origin/main||docs: release notes",
  "origin/main|2026-01-14T08:00:00+00:00|Ada|||docs: release notes",
].join("\n");

/** Branch names from `git branch`, `git branch -r` or plain lists: strips the marker, `remotes/` and `HEAD ->` lines. */
export function branchNames(text: string): string[] {
  const r: string[] = [];
  for (const l of allLines(text, "branch list")) {
    const t = l.replace(/^[*+]?\s+/, "").trim();
    if (!t || /->/.test(t) || /^\(HEAD detached/.test(t)) continue;
    r.push(t.replace(/^remotes\//, "").split(/\s+/)[0]);
  }
  if (!r.length) fail("aNothing", { expected: "branch names, one per line" });
  return r;
}
export const PROTECTED = /^(main|master|develop|development|trunk|production|prod|staging|release\/.*|hotfix\/.*|HEAD)$/;

export interface GraphNode {
  hash: string;
  parents: string[];
  refs: string[];
  subject: string;
}
export const GRAPH_COMMAND = `git log --all --topo-order --format="%H|%P|%D|%s"`;
export function parseGraph(text: string): GraphNode[] {
  const r: GraphNode[] = [];
  for (const l of allLines(text, "graph log").filter((x) => x.trim())) {
    const f = l.split("|");
    if (f.length < 4 || !/^[0-9a-f]{7,64}$/.test(f[0])) continue;
    r.push({
      hash: f[0],
      parents: f[1].split(/\s+/).filter(Boolean),
      refs: f[2]
        .split(",")
        .map((x) =>
          x
            .trim()
            .replace(/^HEAD -> /, "")
            .replace(/^tag: /, "tag:"),
        )
        .filter(Boolean),
      subject: f.slice(3).join("|"),
    });
  }
  if (!r.length) fail("aNoCommits", { command: GRAPH_COMMAND });
  return r;
}

// ------------------------------------------------------------------------------------------------- CSV and rows
/** One CSV cell: quoted when needed; a leading = + - @ tab or CR gets an apostrophe so spreadsheets do not run it as a formula. */
export const csvCell = (v: string | number): string => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csvLine = (cells: readonly (string | number)[]): string => cells.map(csvCell).join(",");

export const LOG_COLUMNS = ["hash", "author", "email", "date", "subject", "files", "added", "deleted", "merge"] as const;
export const logRow = (c: LogCommit): (string | number)[] => [
  c.hash,
  c.author,
  c.email,
  c.date ? isoDay(c.date) : c.dateRaw,
  c.subject,
  c.fileCount,
  c.added,
  c.deleted,
  c.merge ? "yes" : "no",
];

// ------------------------------------------------------------------------------------------------- log tool factory
export const LOG_REFS = ["git-log", "git-shortlog", "git-cli"];
export const LIMIT_CMD: Pair = [`Input command: ${LOG_COMMAND}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${LOG_COMMAND}`];
export const logOpt = (): GitOption =>
  inp(
    "git log output: the tab separated format with --numstat is best (see the limits for the command); the default and --oneline formats also work.",
    "លទ្ធផល git log៖ ទ្រង់ទ្រាយដាច់ដោយ tab ជាមួយ --numstat ល្អបំផុត (មើលដែនកំណត់សម្រាប់ពាក្យបញ្ជា) ទ្រង់ទ្រាយលំនាំដើម និង --oneline ក៏ដំណើរការ។",
  );

/** A tool that reads a pasted git log. */
export function logTool(p: {
  kh: string;
  ov: Pair;
  use?: Pair;
  limPlus?: Pair;
  extra?: GitOption[];
  s?: readonly [Sample, Sample];
  rel?: string[];
  refs?: string[];
  run: (o: Opts, commits: LogCommit[], text: string) => ReturnType<GitTool["run"]>;
}): GitTool {
  return mk({
    kind: "parse",
    kh: p.kh,
    ov: p.ov,
    use: p.use,
    sensitive: true,
    limPlus: p.limPlus ?? LIMIT_CMD,
    opts: [logOpt(), ...(p.extra ?? [])],
    s: p.s ?? [{ input: SAMPLE_LOG }, { input: SAMPLE_ONELINE }],
    refs: p.refs ?? LOG_REFS,
    run: (o, text) => p.run(o, getLog(text).commits, text),
  });
}
