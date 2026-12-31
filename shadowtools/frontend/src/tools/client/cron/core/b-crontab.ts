import { cronKh } from "./b-kit";
/* Crontab FILE parsing for pasted crontabs (variables, MAILTO/SHELL/PATH, @macros, % rules, system-crontab user column).
 * This reads the file structure only. Whether a five-field schedule means what you expect is judged by the shared engine of agent A (see b-sched.ts). */
import { checkFieldsVixie, MACROS } from "./b-sched";

export type EntryKind = "blank" | "comment" | "var" | "job" | "disabled" | "invalid";

export interface Entry {
  line: number;
  kind: EntryKind;
  raw: string;
  /** var */
  name?: string;
  value?: string;
  /** job / disabled */
  schedule?: string;
  fields?: string[];
  macro?: string;
  user?: string;
  command?: string;
  /** invalid or problems found while parsing a job */
  problems?: string[];
}

export interface CrontabFile {
  entries: Entry[];
  endsWithNewline: boolean;
  hasCrlf: boolean;
  hasBom: boolean;
  system: boolean;
}

const VAR = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/;

/** Splits "a b c rest" into the first n whitespace-separated tokens and the remainder (rest keeps its inner spacing). */
export function splitTokens(s: string, n: number): { tokens: string[]; rest: string } {
  const tokens: string[] = [];
  let i = 0;
  while (tokens.length < n) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;
    const st = i;
    while (i < s.length && !/\s/.test(s[i])) i++;
    tokens.push(s.slice(st, i));
  }
  while (i < s.length && /\s/.test(s[i])) i++;
  return { tokens, rest: s.slice(i) };
}

/** Parses one job line (the text without a leading `#`). Returns null when it is not shaped like a job. */
export function parseJobLine(body: string, system: boolean): Omit<Entry, "line" | "kind" | "raw"> | null {
  let s = body.trimStart();
  if (s.startsWith("-")) s = s.slice(1).trimStart();
  if (s.startsWith("@")) {
    const { tokens, rest } = splitTokens(s, system ? 2 : 1);
    const macro = tokens[0].toLowerCase();
    const problems: string[] = [];
    if (!(MACROS as readonly string[]).includes(macro)) problems.push(`Unknown macro ${tokens[0]}. Known: ${MACROS.join(", ")}.`);
    const user = system ? tokens[1] : undefined;
    if (system && user === undefined) problems.push("A system crontab needs a user name after the schedule.");
    if (rest === "") problems.push("The job has no command.");
    return { schedule: macro, macro, ...(user !== undefined ? { user } : {}), command: rest, fields: [macro], problems };
  }
  const { tokens, rest } = splitTokens(s, system ? 6 : 5);
  if (tokens.length < 5) return null;
  const fields = tokens.slice(0, 5);
  const problems = checkFieldsVixie(fields);
  const user = system ? tokens[5] : undefined;
  if (system && user === undefined) problems.push("A system crontab needs a user name after the five schedule fields.");
  if (rest === "") problems.push("The job has no command.");
  return { schedule: fields.join(" "), fields, ...(user !== undefined ? { user } : {}), command: rest, problems };
}

/** Heuristic: a commented line is a disabled job only when its first token looks like a schedule field. */
const LOOKS_SCHEDULE = /^(@\w+|[0-9*?][0-9a-zA-Z*,/\-?]*)$/;

export function parseCrontab(text: string, system = false): CrontabFile {
  const hasBom = text.charCodeAt(0) === 0xfeff;
  const t = hasBom ? text.slice(1) : text;
  const hasCrlf = /\r\n?/.test(t);
  const norm = t.replace(/\r\n?/g, "\n");
  const endsWithNewline = norm === "" || norm.endsWith("\n");
  const rawLines = norm.split("\n");
  if (norm.endsWith("\n")) rawLines.pop();
  const entries: Entry[] = rawLines.map((raw, i): Entry => {
    const line = i + 1;
    const trimmed = raw.trim();
    if (trimmed === "") return { line, kind: "blank", raw };
    if (trimmed.startsWith("#")) {
      const body = trimmed.replace(/^#+\s?/, "");
      const first = splitTokens(body, 1).tokens[0] ?? "";
      if (LOOKS_SCHEDULE.test(first) && !VAR.test(body)) {
        const j = parseJobLine(body, system);
        if (j && j.problems?.length === 0 && j.command) return { line, kind: "disabled", raw, ...j };
      }
      return { line, kind: "comment", raw };
    }
    const v = VAR.exec(trimmed);
    if (v && !/^\s*[0-9*@]/.test(trimmed)) {
      let val = v[2].trim();
      if (/^(".*"|'.*')$/.test(val) && val.length >= 2) val = val.slice(1, -1);
      return { line, kind: "var", raw, name: v[1], value: val };
    }
    const j = parseJobLine(trimmed, system);
    if (j) return { line, kind: j.problems && j.problems.length > 0 ? "invalid" : "job", raw, ...j };
    return {
      line,
      kind: "invalid",
      raw,
      problems: ["Not a variable assignment and not a job (a job needs five schedule fields or an @macro, then the command)."],
    };
  });
  return { entries, endsWithNewline, hasCrlf, hasBom, system };
}

export const jobs = (f: CrontabFile): Entry[] =>
  f.entries.filter((e) => e.kind === "job" || (e.kind === "invalid" && e.command !== undefined));
export const vars = (f: CrontabFile): Entry[] => f.entries.filter((e) => e.kind === "var");

/** Canonical text of a job entry: single spaces inside the schedule, command untouched. */
export function jobText(e: Entry): string {
  const head = e.macro ? e.macro : (e.fields ?? []).join(" ");
  return [head, ...(e.user !== undefined ? [e.user] : []), e.command ?? ""].join(" ").trimEnd();
}

/** Key used to find duplicates: same schedule, user and command. */
export const jobKey = (e: Entry): string => `${e.schedule}|${e.user ?? ""}|${(e.command ?? "").trim()}`;

/** The first unescaped % of a command starts stdin text; every later unescaped % is a newline in that text. */
export function unescapedPercents(cmd: string): number {
  let n = 0;
  for (let i = 0; i < cmd.length; i++) {
    if (cmd[i] === "\\") i++;
    else if (cmd[i] === "%") n++;
  }
  return n;
}

// ------------------------------------------------------------------------------------------------- formatter
export interface FormatOpts {
  align: boolean;
  sortJobs: boolean;
  /** Put variables first, then jobs. */
  varsFirst: boolean;
  collapseBlank: boolean;
}

/** Re-prints a crontab: single spaces between schedule fields, aligned columns, a final newline. Comments, the command text and its % escapes are kept byte for byte. */
export function formatCrontab(f: CrontabFile, o: FormatOpts): string {
  let es = f.entries.slice();
  if (o.varsFirst) {
    // keep comment blocks attached to the item that follows them
    const groups: Entry[][] = [];
    let cur: Entry[] = [];
    for (const e of es) {
      cur.push(e);
      if (e.kind !== "comment" && e.kind !== "blank") {
        groups.push(cur);
        cur = [];
      }
    }
    const tail = cur;
    const isVar = (g: Entry[]) => g[g.length - 1].kind === "var";
    es = [...groups.filter(isVar), ...groups.filter((g) => !isVar(g)), [tail]].flat(2) as Entry[];
  }
  if (o.sortJobs) {
    const js = es.filter((e) => e.kind === "job").sort((a, b) => jobText(a).localeCompare(jobText(b)));
    let k = 0;
    es = es.map((e) => (e.kind === "job" ? js[k++] : e));
  }
  const widths = [0, 0, 0, 0, 0];
  if (o.align)
    for (const e of es)
      if (e.kind === "job" && e.fields && e.fields.length === 5) e.fields.forEach((x, i) => (widths[i] = Math.max(widths[i], x.length)));
  const out: string[] = [];
  let lastBlank = false;
  for (const e of es) {
    if (e.kind === "blank") {
      if (o.collapseBlank && lastBlank) continue;
      lastBlank = true;
      out.push("");
      continue;
    }
    lastBlank = false;
    if (e.kind === "var") out.push(`${e.name}=${e.raw.slice(e.raw.indexOf("=") + 1).trim()}`);
    else if (e.kind === "job") {
      const head = e.macro ? e.macro : (e.fields ?? []).map((x, i) => (o.align ? x.padEnd(widths[i]) : x)).join(" ");
      out.push([head, ...(e.user !== undefined ? [e.user] : []), e.command ?? ""].join(" ").trimEnd());
    } else out.push(e.raw.trimEnd());
  }
  return `${out.join("\n").replace(/\n+$/, "")}\n`;
}

// ------------------------------------------------------------------------------------------------- linter
export type Severity = "error" | "warning" | "info";
export interface Finding {
  line: number;
  severity: Severity;
  rule: string;
  message: string;
}

const DST_HOUR = /(^|[,-])(1|2|3)($|[,-/])/;

export function lintCrontab(f: CrontabFile, system: boolean): Finding[] {
  const out: Finding[] = [];
  const add = (line: number, severity: Severity, rule: string, message: string) => out.push({ line, severity, rule, message });
  if (f.hasBom)
    add(
      1,
      "error",
      "bom",
      "The file starts with a byte order mark. cron may read it as part of the first line; save as UTF-8 without BOM.",
    );
  if (f.hasCrlf)
    add(
      1,
      "error",
      "crlf",
      "The file has Windows (CRLF) line endings. Linux cron treats the carriage return as part of the command; convert to LF.",
    );
  if (!f.endsWithNewline && f.entries.length > 0)
    add(
      f.entries.length,
      "error",
      "no-final-newline",
      cronKh()
        ? "បន្ទាត់ចុងក្រោយខ្វះតួចុះបន្ទាត់។ កំណែ cron ខ្លះអាចរំលង ឬបដិសេធបន្ទាត់នោះ។ សូមបន្ថែមតួចុះបន្ទាត់។"
        : "The last line has no newline at the end. Some cron versions ignore or reject a last line without a newline; add one.",
    );
  const keys = new Map<string, number>();
  const seenVars = new Map<string, number>();
  let hasPath = false;
  let hasMailto = false;
  for (const e of f.entries) {
    if (e.kind === "invalid") add(e.line, "error", "syntax", (e.problems ?? ["Invalid line."]).join(" "));
    if (e.kind === "var") {
      const n = e.name ?? "";
      if (n === "PATH") {
        hasPath = true;
        const parts = (e.value ?? "").split(":");
        if (parts.some((p) => p === "" || p === "."))
          add(
            e.line,
            "warning",
            "path-dot",
            "PATH contains an empty entry or '.', which lets a job run a program from the current directory.",
          );
      }
      if (n === "MAILTO") hasMailto = true;
      if (n === "SHELL") {
        if (!/^\//.test(e.value ?? "")) add(e.line, "warning", "shell-path", "SHELL should be an absolute path such as /bin/bash.");
      }
      if (/\$\{?[A-Za-z_]/.test(e.value ?? "") && !/^["'].*["']$/.test(e.raw.split("=").slice(1).join("=").trim()))
        add(
          e.line,
          "info",
          "var-expansion",
          "cron does not expand $VARIABLES in assignments the way a shell does; the value is used as written.",
        );
      if (seenVars.has(n) && n !== "")
        add(
          e.line,
          "info",
          "var-redefined",
          `${n} is set again (first on line ${seenVars.get(n)}); the later value applies to the jobs that follow.`,
        );
      seenVars.set(n, e.line);
    }
    if (e.kind === "job") {
      const cmd = e.command ?? "";
      const k = jobKey(e);
      if (keys.has(k)) add(e.line, "warning", "duplicate", `Same schedule, user and command as line ${keys.get(k)}.`);
      else keys.set(k, e.line);
      if (system && e.user === undefined)
        add(e.line, "error", "no-user", "A system crontab (/etc/crontab, /etc/cron.d) needs a user name field.");
      const f5 = e.fields ?? [];
      if (!e.macro && f5.length === 5) {
        if (f5.join(" ") === "* * * * *")
          add(
            e.line,
            "info",
            "every-minute",
            "Runs every minute; check that this is really intended and that runs cannot overlap (use flock).",
          );
        const dom = f5[2] !== "*";
        const dow = f5[4] !== "*";
        if (dom && dow)
          add(
            e.line,
            "warning",
            "dom-dow-or",
            "Day-of-month and day-of-week are both restricted: Vixie cron runs the job when EITHER matches (not both).",
          );
        if (DST_HOUR.test(f5[1]) && /^[0-9]/.test(f5[0]))
          add(
            e.line,
            "info",
            "dst",
            cronKh()
              ? "ម៉ោងក្នុងតំបន់ចន្លោះ 01:00 និង 03:00 អាចត្រូវរំលង ឬដំណើរការពីរដងពេលប្ដូរម៉ោងរដូវក្ដៅ។"
              : "A local time between 01:00 and 03:00 can be skipped or run twice when daylight saving time changes in your zone.",
          );
      }
      if (e.macro === "@reboot")
        add(
          e.line,
          "info",
          "reboot",
          "@reboot runs when the cron daemon starts, not only at boot, and some minimal systems do not support it.",
        );
      const pc = unescapedPercents(cmd);
      if (pc > 0)
        add(
          e.line,
          "error",
          "percent",
          `The command has ${pc} unescaped % character(s). cron turns % into a newline and sends what follows to stdin; write \\% (for example in date +\\%F).`,
        );
      if (!/^\s*(\/|~|\$|cd\s|\.\/|[A-Za-z]+=)/.test(cmd) && !hasPath)
        add(
          e.line,
          "info",
          "relative-command",
          "The command is not an absolute path and no PATH is set; cron's default PATH is only /usr/bin:/bin.",
        );
      if (/\brm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)+(\/|\/\*|~|\$\w+|\$\{\w+\})(\s|$|\/\s)/.test(cmd))
        add(
          e.line,
          "error",
          "rm-danger",
          "rm -r/-f on /, ~ or a variable. If the variable is empty this deletes the wrong tree; guard it and test with ls first.",
        );
      if (/>\s*[^&\s]/.test(cmd) && !/2>&1|&>|2>\s*\S/.test(cmd) && !/\|/.test(cmd))
        add(e.line, "info", "stderr", "Output is redirected but stderr is not (add 2>&1 to keep error messages in the log).");
      if (!/>|\|\s*(logger|mail)|MAILTO/.test(cmd) && !hasMailto)
        add(
          e.line,
          "info",
          "no-output-handling",
          "The output is not redirected and MAILTO is not set; cron mails the output to the owner or drops it if no mail system exists.",
        );
      if (/(^|\s)sudo\s/.test(cmd) && !system)
        add(
          e.line,
          "info",
          "sudo",
          "sudo in a user crontab needs a passwordless sudoers rule because cron has no terminal; a root crontab avoids it.",
        );
    }
    if (e.kind === "disabled") add(e.line, "info", "disabled", "Commented-out job (disabled).");
  }
  return out.sort((a, b) => a.line - b.line);
}
