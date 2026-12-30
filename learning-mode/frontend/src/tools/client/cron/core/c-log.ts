/* Cron log parsing for the monitoring and troubleshooting tools: syslog (BSD and ISO), journalctl, RHEL /var/log/cron and the
 * start/done lines written by the generated wrapper scripts. Nothing is executed; all input is treated as data. */
import { fail } from "./errors";
import { invalid, isKh, lines, pick, type Pair } from "./c-kit";
import { now } from "./clock";
import { UTC, getZone, localToInstants, type Zone } from "./cron-zone";

export type LogKind =
  | "start"
  | "end"
  | "error"
  | "mail"
  | "reload"
  | "edit"
  | "info"
  | "anacron-start"
  | "anacron-end"
  | "wrapper-start"
  | "wrapper-end"
  | "wrapper-fail"
  | "other";

export interface Entry {
  /** 1-based line number in the pasted text. */
  line: number;
  raw: string;
  /** UTC milliseconds, or null when the line has no readable time. */
  t: number | null;
  host: string;
  proc: string;
  pid: number | null;
  user: string;
  kind: LogKind;
  cmd: string;
  /** Exit status found on the line, if any. */
  exit: number | null;
  /** Job name of a wrapper line. */
  job: string;
  msg: string;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const BSD = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+(.*)$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:[.,](\d+))?\s*(Z|[+-]\d{2}:?\d{2})?\s+(.*)$/;
const SYS = /^(\S+)\s+([^\s[:]+)(?:\[(\d+)\])?:\s+(.*)$/;
const KNOWN_PROC = /^(cron|crond|anacron|cronie|run-parts|systemd(-[a-z]+)?|CRON|CROND)$/i;

export function zoneFor(name: string): Zone {
  const n = name.trim();
  if (!n || /^utc$/i.test(n)) return UTC;
  const z = getZone(n);
  if (!z) return fail("cInvalid", { detail: `unknown time zone "${n.slice(0, 60)}"` });
  return z;
}

export const exitOf = (s: string): number | null => {
  const m = /(?:exit(?:ed)?(?:\s+(?:status|code))?|status|rc)\s*[=:]?\s*(0x[0-9a-fA-F]+|\d{1,3})\b/i.exec(s);
  if (!m) return null;
  const v = m[1].startsWith("0x") ? parseInt(m[1], 16) : Number(m[1]);
  return Number.isFinite(v) && v >= 0 && v < 65536 ? v : null;
};

function classify(msg: string, e: Entry): void {
  let m = /^\((\S+)\)\s+CMD\s+\((.*)\)\s*$/.exec(msg);
  if (m) {
    e.kind = "start";
    e.user = m[1];
    e.cmd = m[2];
    return;
  }
  m = /^\((\S+)\)\s+CMDEND\s+\((.*)\)\s*$/.exec(msg);
  if (m) {
    e.kind = "end";
    e.user = m[1];
    e.cmd = m[2];
    return;
  }
  m = /^\((\S+)\)\s+MAIL\s+\((.*)\)\s*$/.exec(msg);
  if (m) {
    e.kind = "mail";
    e.user = m[1];
    e.msg = m[2];
    e.exit = exitOf(m[2]);
    return;
  }
  m = /^\((\S+)\)\s+(RELOAD|BEGIN EDIT|END EDIT|REPLACE|LIST|DELETE)\s+\((.*)\)\s*$/.exec(msg);
  if (m) {
    e.kind = m[2] === "RELOAD" ? "reload" : "edit";
    e.user = m[1];
    e.msg = `${m[2]} ${m[3]}`;
    return;
  }
  m =
    /^\((\S+)\)\s+(ERROR|FAILED|WRONG FILE MODE|BAD FILE MODE|INSECURE MODE|ORPHAN|NUMBER OF HARD LINKS EXCEEDS 1|BAD MINUTE|BAD HOUR)(?:\s+\((.*)\))?\s*$/i.exec(
      msg,
    );
  if (m) {
    e.kind = "error";
    e.user = m[1];
    e.msg = `${m[2]}${m[3] ? ` (${m[3]})` : ""}`;
    e.exit = exitOf(msg);
    return;
  }
  m = /^\((CRON|\*system\*)\)\s+(info|error|warning|bad\s+\w+|\w+)\s*(?:\((.*)\))?\s*$/i.exec(msg);
  if (m) {
    e.user = m[1];
    e.msg = `${m[2]}${m[3] ? ` (${m[3]})` : ""}`;
    e.kind = /error|bad|fail/i.test(m[2]) || /fail/i.test(m[3] ?? "") ? "error" : "info";
    e.exit = exitOf(m[3] ?? "");
    return;
  }
  m = /^Job\s+[`'"]?(.+?)['"]?\s+(started|terminated|completed)\b(.*)$/i.exec(msg);
  if (m) {
    e.kind = m[2].toLowerCase() === "started" ? "anacron-start" : "anacron-end";
    e.job = m[1];
    e.cmd = m[1];
    e.msg = msg;
    return;
  }
  e.msg = msg;
  if (/\b(error|failed|failure|denied|cannot|can't|unable|not found|no such file|segfault|killed)\b/i.test(msg)) e.kind = "error";
  e.exit = exitOf(msg);
}

function wrapper(rest: string, e: Entry): void {
  const m = /^(\S+)\s+(.*)$/.exec(rest);
  if (!m) {
    e.msg = rest;
    return;
  }
  e.job = m[1];
  e.cmd = m[1];
  e.msg = m[2];
  if (/^start(ed)?\b/i.test(m[2])) e.kind = "wrapper-start";
  else if (/^FAILED\b/i.test(m[2]) || (/\bexit(?: code)? ([1-9]\d*)\b/i.test(m[2]) && /fail|error/i.test(m[2]))) {
    e.kind = "wrapper-fail";
    e.exit = exitOf(m[2]) ?? 1;
  } else if (/^(done|finished|ok|end)\b/i.test(m[2])) {
    e.kind = "wrapper-end";
    e.exit = exitOf(m[2]) ?? 0;
  }
}

export interface ParseOpts {
  /** Year for syslog lines that have none; 0 means the year of now(). */
  year: number;
  zone: Zone;
}

export function parseLog(text: string, opts: ParseOpts): { entries: Entry[]; unparsed: number; total: number } {
  lines(text, 100_000, true);
  const entries: Entry[] = [];
  let unparsed = 0;
  let year = opts.year > 0 ? opts.year : new Date(now()).getUTCFullYear();
  let lastMonth = -1;
  const localToUtc = (local: number): number => {
    const r = localToInstants(opts.zone, local);
    return r.instants[0] ?? local - opts.zone.offsetAt(local);
  };
  let n = 0;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    n += 1;
    if (!raw.trim()) continue;
    const line = raw.length > 4000 ? raw.slice(0, 4000) : raw;
    const e: Entry = {
      line: n,
      raw: line,
      t: null,
      host: "",
      proc: "",
      pid: null,
      user: "",
      kind: "other",
      cmd: "",
      exit: null,
      job: "",
      msg: "",
    };
    let rest = "";
    const b = BSD.exec(line.trim());
    const i = b ? null : ISO.exec(line.trim());
    if (b) {
      const mon = MONTHS.indexOf(b[1].toLowerCase());
      if (mon >= 0) {
        if (lastMonth >= 0 && mon < lastMonth - 6) year += 1;
        lastMonth = mon;
        const local = Date.UTC(year, mon, +b[2], +b[3], +b[4], +b[5]);
        e.t = localToUtc(local);
        rest = b[6];
      }
    } else if (i) {
      const hasZone = !!i[8];
      const frac = i[7] ? Math.round(Number(`0.${i[7]}`) * 1000) : 0;
      if (hasZone)
        e.t =
          Date.parse(
            `${i[1]}-${i[2]}-${i[3]}T${i[4]}:${i[5]}:${i[6]}${i[8] === "Z" ? "Z" : i[8].length === 5 ? `${i[8].slice(0, 3)}:${i[8].slice(3)}` : i[8]}`,
          ) + frac;
      else e.t = localToUtc(Date.UTC(+i[1], +i[2] - 1, +i[3], +i[4], +i[5], +i[6])) + frac;
      if (!Number.isFinite(e.t)) e.t = null;
      rest = i[9];
    } else {
      rest = line.trim();
    }
    const s = SYS.exec(rest);
    if (s && (KNOWN_PROC.test(s[2]) || s[3])) {
      e.host = s[1];
      e.proc = s[2];
      e.pid = s[3] ? Number(s[3]) : null;
      classify(s[4], e);
    } else if (e.t !== null) {
      wrapper(rest, e);
    } else {
      e.msg = rest;
      if (/CRON|cron/.test(rest) || /\b(CMD|CMDEND)\b/.test(rest)) {
        const c = /\((\S+)\)\s+CMD\s+\((.*)\)/.exec(rest);
        if (c) {
          e.kind = "start";
          e.user = c[1];
          e.cmd = c[2];
        }
      }
    }
    if (e.t === null && e.kind === "other") unparsed += 1;
    entries.push(e);
  }
  return { entries, unparsed, total: entries.length };
}

export interface Pair2 {
  start: Entry;
  end: Entry | null;
  seconds: number | null;
  failed: boolean;
  key: string;
}

/** Pairs starts with ends by pid (CMD/CMDEND) or job name (wrapper lines). Unmatched starts have end = null. */
export function pairRuns(entries: readonly Entry[]): Pair2[] {
  const open = new Map<string, Pair2>();
  const done: Pair2[] = [];
  for (const e of entries) {
    if (e.kind === "start" || e.kind === "wrapper-start" || e.kind === "anacron-start") {
      const key = e.kind === "start" ? `p${e.pid ?? "?"}:${e.user}:${e.cmd}` : `${e.kind === "anacron-start" ? "a" : "w"}:${e.job}`;
      const prev = open.get(key);
      if (prev) done.push(prev);
      const p: Pair2 = { start: e, end: null, seconds: null, failed: false, key: e.kind === "start" ? `${e.user}\t${e.cmd}` : e.job };
      open.set(key, p);
    } else if (e.kind === "end" || e.kind === "wrapper-end" || e.kind === "wrapper-fail" || e.kind === "anacron-end") {
      const key = e.kind === "end" ? `p${e.pid ?? "?"}:${e.user}:${e.cmd}` : `${e.kind === "anacron-end" ? "a" : "w"}:${e.job}`;
      const p = open.get(key);
      if (p) {
        p.end = e;
        p.seconds = p.start.t !== null && e.t !== null ? Math.max(0, (e.t - p.start.t) / 1000) : null;
        p.failed = e.kind === "wrapper-fail" || (e.exit !== null && e.exit !== 0);
        done.push(p);
        open.delete(key);
      } else if (e.kind === "wrapper-fail") {
        done.push({ start: e, end: e, seconds: null, failed: true, key: e.job });
      }
    }
  }
  for (const p of open.values()) done.push(p);
  return done.sort((a, b) => (a.start.t ?? 0) - (b.start.t ?? 0) || a.start.line - b.start.line);
}

// ------------------------------------------------------------------------------------------------- stats and formatting
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export interface Stats {
  n: number;
  min: number;
  max: number;
  mean: number;
  p50: number;
  p95: number;
}
export function statsOf(values: readonly number[]): Stats {
  const s = [...values].sort((a, b) => a - b);
  const sum = s.reduce((a, b) => a + b, 0);
  return {
    n: s.length,
    min: s[0] ?? NaN,
    max: s[s.length - 1] ?? NaN,
    mean: s.length ? sum / s.length : NaN,
    p50: percentile(s, 0.5),
    p95: percentile(s, 0.95),
  };
}

export function fmtSeconds(sec: number): string {
  if (!Number.isFinite(sec)) return "-";
  const kh = isKh();
  const U = { ms: kh ? "មីលីវិនាទី" : "ms", s: kh ? "វិនាទី" : "s", min: kh ? "នាទី" : "min", h: kh ? "ម៉ោង" : "h", d: kh ? "ថ្ងៃ" : "d" };
  if (sec < 1) return `${Math.round(sec * 1000)} ${U.ms}`;
  if (sec < 60) return `${Math.round(sec * 10) / 10} ${U.s}`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return `${m} ${U.min} ${s} ${U.s}`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} ${U.h} ${m % 60} ${U.min}`;
  return `${Math.round((h / 24) * 10) / 10} ${U.d}`;
}

/** "90", "90s", "1m30s", "1h2m3s", "250ms", "00:01:30", "1:30" -> seconds. */
export function parseDuration(text: string): number | null {
  const s = text.trim().toLowerCase();
  if (!s) return null;
  let m = /^(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(s);
  if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3] + (m[4] ? Number(`0.${m[4]}`) : 0);
  m = /^(\d+):(\d{2})$/.exec(s);
  if (m) return +m[1] * 60 + +m[2];
  m = /^(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?|d|days?)?$/.exec(s);
  if (m) {
    const v = Number(m[1]);
    const u = m[2] ?? "s";
    const mult = u === "ms" ? 0.001 : /^s/.test(u) ? 1 : /^m/.test(u) ? 60 : /^h/.test(u) ? 3600 : 86400;
    return v * mult;
  }
  m = /^(?:(\d+(?:\.\d+)?)d)?\s*(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+(?:\.\d+)?)m(?!s))?\s*(?:(\d+(?:\.\d+)?)s)?\s*(?:(\d+)ms)?$/.exec(s);
  if (m && (m[1] || m[2] || m[3] || m[4] || m[5]))
    return +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) + +(m[5] ?? 0) / 1000;
  return null;
}

export const isoZ = (ms: number | null): string =>
  ms === null || !Number.isFinite(ms) ? "-" : new Date(ms).toISOString().replace(".000Z", "Z");

/** Khmer table headings (English text stays for unknown headings, which are then supplied bilingual by the caller). */
const KH_HEAD: Record<string, string> = {
  "#": "#",
  date: "កាលបរិច្ឆេទ",
  "day length": "រយៈពេលថ្ងៃ",
  weekday: "ថ្ងៃក្នុងសប្តាហ៍",
  note: "កំណត់ចំណាំ",
  room: "កន្លែងនៅសល់",
  "room in the tightest gap (min)": "កន្លែងនៅសល់ក្នុងគម្លាតតឹងបំផុត (នាទី)",
  total: "សរុប",
  average: "មធ្យម",
  shortest: "ខ្លីបំផុត",
  typical: "ធម្មតា",
  title: "ចំណងជើង",
  path: "ផ្លូវ",
  reason: "មូលហេតុ",
  name: "ឈ្មោះ",
  field: "វាល",
  items: "ធាតុ",
  status: "ស្ថានភាព",
  schedule: "កាលវិភាគ",
  expression: "កន្សោម",
  hour: "ម៉ោង",
  minute: "នាទី",
  jobs: "ការងារ",
  "same minute": "នាទីដូចគ្នា",
  UTC: "UTC",
  "actual start (UTC)": "ចាប់ផ្តើមជាក់ស្តែង (UTC)",
  age: "អាយុ",
  apart: "ចន្លោះ",
  check: "ការត្រួតពិនិត្យ",
  code: "កូដ",
  command: "ពាក្យបញ្ជា",
  "command or job": "ពាក្យបញ្ជា ឬការងារ",
  "command or message": "ពាក្យបញ្ជា ឬសារ",
  count: "ចំនួន",
  delay: "ការយឺត",
  difference: "ភាពខុសគ្នា",
  "distance of the others from the previous slot": "ចម្ងាយនៃអ្នកផ្សេងពីចន្លោះមុន",
  duration: "រយៈពេល",
  entry: "ធាតុ",
  "evidence (masked)": "ភស្តុតាង (បានបិទបាំង)",
  exit: "exit",
  failed: "បរាជ័យ",
  file: "ឯកសារ",
  first: "ដំបូង",
  "first end": "បញ្ចប់ដំបូង",
  "first start": "ចាប់ផ្តើមដំបូង",
  flag: "ទង់",
  "instant (UTC)": "ពេលវេលា (UTC)",
  job: "ការងារ",
  "job or user": "ការងារ ឬអ្នកប្រើ",
  kind: "ប្រភេទ",
  last: "ចុងក្រោយ",
  "latest end": "បញ្ចប់ចុងក្រោយ",
  line: "បន្ទាត់",
  lines: "បន្ទាត់",
  longest: "វែងបំផុត",
  max: "អតិបរមា",
  "max gap": "ចន្លោះអតិបរមា",
  mean: "មធ្យម",
  "mean gap": "ចន្លោះមធ្យម",
  "mean time": "ពេលមធ្យម",
  measure: "រង្វាស់",
  median: "មធ្យទាន",
  message: "សារ",
  min: "អប្បបរមា",
  "min gap": "ចន្លោះអប្បបរមា",
  minutes: "នាទី",
  mode: "ម៉ូដ",
  "next start": "ចាប់ផ្តើមបន្ទាប់",
  "no end": "គ្មានការបញ្ចប់",
  overlap: "ការត្រួតគ្នា",
  "owner:group": "ម្ចាស់៖ក្រុម",
  p95: "p95",
  pattern: "លំនាំ",
  "possible meaning": "អត្ថន័យអាចមាន",
  "reading of the schedule": "ការអានកាលវិភាគ",
  result: "លទ្ធផល",
  runs: "ការដំណើរការ",
  "runs that fit": "ការដំណើរការដែលសមស្រប",
  "scheduled (UTC)": "កំណត់ពេល (UTC)",
  second: "ទីពីរ",
  "second start": "ចាប់ផ្តើមទីពីរ",
  severity: "កម្រិតធ្ងន់ធ្ងរ",
  start: "ចាប់ផ្តើម",
  started: "បានចាប់ផ្តើម",
  starts: "ចាប់ផ្តើម",
  "time (UTC)": "ពេលវេលា (UTC)",
  times: "ដង",
  user: "អ្នកប្រើ",
  users: "អ្នកប្រើ",
  "usual meaning": "អត្ថន័យធម្មតា",
  value: "តម្លៃ",
  "what to check": "អ្វីដែលត្រូវពិនិត្យ",
  "what to consider": "អ្វីដែលត្រូវពិចារណា",
  "what to do": "អ្វីដែលត្រូវធ្វើ",
  "what was matched": "អ្វីដែលត្រូវគ្នា",
  "why it matters": "ហេតុអ្វីសំខាន់",
  offset: "ភាពខុសគ្នាពី UTC",
  "would run": "នឹងដំណើរការ",
  "late by": "យឺតដោយ",
  intended: "ដែលចង់បាន",
  host: "ម៉ាស៊ីន",
  local: "ម៉ោងក្នុងតំបន់",
  Expression: "កន្សោម",
  Dialect: "គ្រាមភាសា",
  Field: "វាល",
  Range: "ជួរ",
  Names: "ឈ្មោះ",
};
export const khHeader = (h: string): string => {
  const hit = KH_HEAD[h];
  if (hit) return hit;
  const m = /^local (?:in |\()([^)]+)\)?$/.exec(h);
  return m ? `ម៉ោងក្នុងតំបន់ ${m[1]}` : h;
};

const cellEsc = (s: string): string => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

/** Markdown table; shows at most `max` rows and says how many were left out. */
export function table(head: readonly string[], rows: readonly (readonly (string | number)[])[], max = 500): string {
  const shown = rows.slice(0, max);
  const khHead = isKh() ? head.map(khHeader) : head;
  const out = [
    `| ${khHead.map(cellEsc).join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...shown.map((r) => `| ${r.map((c) => cellEsc(String(c))).join(" | ")} |`),
  ];
  if (rows.length > max) out.push("", isKh() ? `(បង្ហាញ ${max} ពី ${rows.length} ជួរ)` : `(showing ${max} of ${rows.length} rows)`);
  return out.join("\n");
}

/** Compiles a user supplied pattern with limits against catastrophic backtracking; plain text is the default. */
export function safeMatcher(pattern: string, asRegex: boolean, caseInsensitive: boolean): (s: string) => boolean {
  if (pattern.length > 200) invalid("the search text is longer than 200 characters");
  if (!asRegex) {
    const needle = caseInsensitive ? pattern.toLowerCase() : pattern;
    return (s) => (caseInsensitive ? s.toLowerCase() : s).includes(needle);
  }
  if (/\([^)]*[+*][^)]*\)\s*[+*{]|\\[1-9]|\(\?[=!<]/.test(pattern))
    invalid("this pattern could be slow (nested repetition, back-reference or look-around): simplify it");
  try {
    const re = new RegExp(pattern, caseInsensitive ? "i" : "");
    return (s) => re.test(s.length > 2000 ? s.slice(0, 2000) : s);
  } catch {
    return invalid("the regular expression is not valid");
  }
}

export const bilingual = (en: string, kh: string): string => pick([en, kh] as Pair);
