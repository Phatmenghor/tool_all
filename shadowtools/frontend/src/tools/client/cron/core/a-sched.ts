/* Shared output for the schedule generators: expression in the chosen dialect, meaning, next runs, other dialects, notes. */
import type { Opts } from "../../shared/opts";
import { now } from "./clock";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, DOW_NAMES, type DialectId } from "./cron-dialects";
import { compress, convertCron, type Note } from "./cron-format";
import { nextRuns, type Run } from "./cron-next";
import { parseCron, type Cron } from "./cron-parse";
import { explainCron } from "./cron-explain";
import { UTC, type Zone } from "./cron-zone";
import {
  countOpt,
  explainText,
  fromOpt,
  langOf,
  langOpt,
  readWhen,
  readZone,
  runList,
  say,
  stop,
  tzOpt,
  strOpt,
  type Lang,
} from "./cron-common";
import { out, type CronOption, type Pair } from "./spec";

export const H = {
  expression: ["Cron expression", "កន្សោម cron"] as Pair,
  meaning: ["Meaning", "អត្ថន័យ"] as Pair,
  nextRuns: ["Next runs", "ការដំណើរការបន្ទាប់"] as Pair,
  others: ["Same schedule in other dialects", "កាលវិភាគដូចគ្នាក្នុងគ្រាមភាសាផ្សេង"] as Pair,
  notes: ["Notes", "កំណត់ចំណាំ"] as Pair,
  cannot: ["cannot convert", "មិនអាចបម្លែងបាន"] as Pair,
  union: ["Use all of these lines: together they run as one combined schedule.", "សូមប្រើបន្ទាត់ទាំងអស់៖ ពួកវាដំណើរការជាកាលវិភាគរួមតែមួយ។"] as Pair,
  crontab: ["Crontab line", "បន្ទាត់ crontab"] as Pair,
  noRuns: ["No run times were found in the next 100 years.", "រកមិនឃើញម៉ោងដំណើរការក្នុងរយៈពេល ១០០ ឆ្នាំខាងមុខទេ។"] as Pair,
};

export const targetOpt = (def: DialectId = "unix", ids: readonly DialectId[] = DIALECT_IDS): CronOption => ({
  name: "dialect",
  type: "select",
  default: def,
  options: ids.map((value) => ({ value })),
  desc: [
    "The dialect to write the expression in. The other dialects are listed below it.",
    "គ្រាមភាសាដែលត្រូវសរសេរកន្សោម។ គ្រាមភាសាផ្សេងត្រូវបានរាយខាងក្រោម។",
  ],
});
export const commandOpt: CronOption = strOpt(
  "command",
  "",
  "Optional command to put after the fields in a ready crontab line (it is only text, nothing runs).",
  "ពាក្យបញ្ជាស្រេចចិត្តដែលដាក់ក្រោយវាលក្នុងបន្ទាត់ crontab (គ្រាន់តែជាអត្ថបទ គ្មានអ្វីដំណើរការទេ)។",
);
/** Options shared by every schedule generator. */
export const STD_OPTS: CronOption[] = [targetOpt(), tzOpt(), fromOpt, countOpt(5, 100), commandOpt, langOpt];

/** Escapes the `%` that crontab turns into newlines. */
export const escapePercent = (s: string): string => s.replace(/(?<!\\)%/g, "\\%");

// ------------------------------------------------------------------------------------------------- parsing helpers for options
export interface TimeOfDay {
  h: number;
  m: number;
  s: number;
}
export function parseTimes(text: string, name = "time"): TimeOfDay[] {
  const out: TimeOfDay[] = [];
  for (const raw of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(am|pm)?$/i.exec(raw);
    if (!m)
      return stop([
        `"${raw}" is not a valid ${name}. Use 24-hour HH:MM such as 09:30 or 18:05.`,
        `"${raw}" មិនមែនជា${name === "time" ? "ម៉ោង" : name}ត្រឹមត្រូវទេ។ សូមប្រើទម្រង់ ២៤ ម៉ោង HH:MM ដូចជា 09:30 ឬ 18:05។`,
      ]);
    let h = Number(m[1]);
    const mi = m[2] ? Number(m[2]) : 0;
    const s = m[3] ? Number(m[3]) : 0;
    if (m[4]) {
      if (h < 1 || h > 12) stop([`"${raw}" is not a valid 12-hour time.`, `"${raw}" មិនមែនជាម៉ោង ១២ ម៉ោងត្រឹមត្រូវទេ។`]);
      h = (h % 12) + (m[4].toLowerCase() === "pm" ? 12 : 0);
    }
    if (h > 23 || mi > 59 || s > 59) stop([`"${raw}" is outside 00:00 to 23:59.`, `"${raw}" នៅក្រៅ 00:00 ដល់ 23:59។`]);
    out.push({ h, m: mi, s });
  }
  if (out.length === 0) stop([`Enter at least one ${name}.`, "សូមបញ្ចូលម៉ោងយ៉ាងហោចណាស់មួយ។"]);
  if (out.length > 500) stop(["Too many times (at most 500).", "ម៉ោងច្រើនពេក (អតិបរមា ៥០០)។"]);
  return out;
}

const DOW_ALIASES: Record<string, number[]> = {
  weekdays: [1, 2, 3, 4, 5],
  weekday: [1, 2, 3, 4, 5],
  weekend: [0, 6],
  weekends: [0, 6],
  daily: [0, 1, 2, 3, 4, 5, 6],
  everyday: [0, 1, 2, 3, 4, 5, 6],
  "*": [0, 1, 2, 3, 4, 5, 6],
};
const dowIdx = (t: string): number | null => {
  if (/^[0-7]$/.test(t)) return Number(t) % 7;
  const i = (DOW_NAMES as readonly string[]).indexOf(t.slice(0, 3).toUpperCase());
  return i >= 0 && /^[a-z]{3,9}$/i.test(t) ? i : null;
};
/** Parses "mon-fri", "mon,wed,fri", "1,3", "weekdays" into canonical weekday numbers (0 = Sunday). */
export function parseDays(text: string): number[] {
  const set = new Set<number>();
  for (const part of text
    .toLowerCase()
    .split(/[,;\s]+/)
    .filter(Boolean)) {
    if (DOW_ALIASES[part]) {
      DOW_ALIASES[part].forEach((v) => set.add(v));
      continue;
    }
    const [a, b] = part.split("-");
    const x = dowIdx(a);
    const y = b === undefined ? x : dowIdx(b);
    if (x === null || y === null)
      return stop([
        `"${part}" is not a weekday. Use names such as mon, tue or numbers 0-6 (0 is Sunday), ranges such as mon-fri, or weekdays / weekend.`,
        `"${part}" មិនមែនជាថ្ងៃក្នុងសប្តាហ៍ទេ។ សូមប្រើឈ្មោះដូចជា mon tue ឬលេខ 0-6 (0 គឺអាទិត្យ) ជួរដូចជា mon-fri ឬ weekdays / weekend។`,
      ]);
    for (let v = x; ; v = (v + 1) % 7) {
      set.add(v);
      if (v === y) break;
    }
  }
  if (set.size === 0) stop(["Enter at least one weekday.", "សូមបញ្ចូលថ្ងៃក្នុងសប្តាហ៍យ៉ាងហោចណាស់មួយ។"]);
  return [...set].sort((p, q) => p - q);
}
export const dowText = (days: number[]): string => (days.length === 7 ? "*" : compress(days, 0, 6, false, true)); // no weekday steps: see cron-format.ts

export function parseIntList(text: string, lo: number, hi: number, name: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) return stop([`"${part}" is not a valid ${name}.`, `"${part}" មិនមែនជា ${name} ត្រឹមត្រូវទេ។`]);
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : Number(m[2]);
    if (a < lo || b > hi || a > b)
      return stop([`${name} must be between ${lo} and ${hi} ("${part}").`, `${name} ត្រូវនៅចន្លោះ ${lo} និង ${hi} ("${part}")។`]);
    for (let v = a; v <= b; v += 1) out.add(v);
  }
  if (out.size === 0) stop([`Enter at least one ${name}.`, `សូមបញ្ចូល ${name} យ៉ាងហោចណាស់មួយ។`]);
  return [...out].sort((p, q) => p - q);
}

/** Groups times of day into the fewest minute/hour pairs: each group is one expression. */
export function timeGroups(times: { h: number; m: number }[]): { minutes: number[]; hours: number[] }[] {
  const byMinute = new Map<number, Set<number>>();
  for (const t of times) byMinute.set(t.m, (byMinute.get(t.m) ?? new Set<number>()).add(t.h));
  const byHours = new Map<string, { minutes: number[]; hours: number[] }>();
  for (const [m, hs] of [...byMinute.entries()].sort((a, b) => a[0] - b[0])) {
    const hours = [...hs].sort((a, b) => a - b);
    const key = hours.join(",");
    const g = byHours.get(key) ?? { minutes: [], hours };
    g.minutes.push(m);
    byHours.set(key, g);
  }
  return [...byHours.values()];
}
export const unixLine = (min: string, hour: string, dom = "*", mon = "*", dow = "*"): string => `${min} ${hour} ${dom} ${mon} ${dow}`;

// ------------------------------------------------------------------------------------------------- the emitter
export interface SchedSpec {
  srcs: string[];
  src?: DialectId;
  notes?: Pair[];
  /** Shown when the schedule cannot be written in the chosen dialect. */
  workaround?: { title: Pair; text: string };
  extra?: { title: Pair; text: string }[];
  /** Replaces the run listing (for schedules cron cannot express alone). */
  runs?: (from: number, count: number, zone: Zone) => Run[];
  file?: string;
  /** Force the output dialect instead of reading the dialect option. */
  target?: DialectId;
  /** Force the time zone used for the run listing (instead of the timezone option). */
  zone?: Zone;
}

function mergedRuns(cs: Cron[], from: number, count: number, zone: Zone): Run[] {
  const all = new Map<number, Run>();
  for (const c of cs) for (const r of nextRuns(c, from, count, { zone })) all.set(r.utc, r);
  return [...all.values()].sort((a, b) => a.utc - b.utc).slice(0, count);
}

const noteLine = (n: Note, lang: Lang) =>
  `- ${n.kind === "lost" ? "[lost] " : n.kind === "changed" ? "[changed] " : ""}${say(n.msg, lang)}`;

export function emitSchedule(o: Opts, spec: SchedSpec) {
  const lang = langOf(o);
  const srcDialect = spec.src ?? "unix";
  const parsed = spec.srcs.map((s) => {
    const r = parseCron(s, srcDialect);
    if (!r.ok || !r.cron) return stop(r.issues.find((i) => i.severity === "error")?.msg ?? ["Invalid expression.", "កន្សោមមិនត្រឹមត្រូវ។"]);
    return r.cron;
  });
  const target = spec.target ?? o.choice("dialect", DIALECT_IDS, "unix");
  const { zone, name: zoneName } = spec.zone ? { zone: spec.zone, name: spec.zone.id } : readZone(o, null);
  const from = readWhen(o, "from", zone, now());
  const count = o.int("count", 5, 1, 100);
  const command = (o.str("command", "") ?? "").trim();
  const lines: string[] = [];
  const notes: string[] = [];
  const tName = DIALECT_NAMES[target];
  // primary expressions
  const primary: string[] = [];
  let failed: Pair | null = null;
  for (const c of parsed) {
    const conv =
      c.dialect === target && !c.tz ? { ok: true, expressions: [c.source], notes: [] as Note[], error: undefined } : convertCron(c, target);
    if (!conv.ok) {
      failed = conv.error ?? H.cannot;
      break;
    }
    primary.push(...conv.expressions);
    for (const n of conv.notes) if (n.kind !== "info") notes.push(noteLine(n, lang));
  }
  const uniq = [...new Set(primary)];
  lines.push(`${say(H.expression, lang)} (${say(tName, lang)}):`);
  if (failed) {
    lines.push(`  ${say(H.cannot, lang)}: ${say(failed, lang)}`);
    if (spec.workaround) lines.push("", `${say(spec.workaround.title, lang)}:`, spec.workaround.text);
  } else {
    for (const e of uniq) lines.push(`  ${e}`);
    if (uniq.length > 1) lines.push(`  ${say(H.union, lang)}`);
    if (command && (target === "unix" || target === "gitlab" || target === "gcp" || target === "jenkins" || target === "k8s")) {
      lines.push("", `${say(H.crontab, lang)}:`);
      for (const e of uniq) lines.push(`  ${e} ${escapePercent(command)}`);
    }
  }
  lines.push("", `${say(H.meaning, lang)}:`);
  for (const c of parsed) lines.push(`  ${explainText(c, lang)}`);
  const runs = spec.runs ? spec.runs(from, count, zone) : mergedRuns(parsed, from, count, zone);
  lines.push("", `${say(H.nextRuns, lang)} (${zoneName}):`, runs.length ? runList(runs, lang) : `  ${say(H.noRuns, lang)}`);
  if (parsed.length > 0) {
    lines.push("", `${say(H.others, lang)}:`);
    for (const id of DIALECT_IDS) {
      if (id === target || (id === "cron6" && target === "quartz") || id === "gitlab" || id === "gcp") continue;
      const parts: string[] = [];
      let bad: Pair | null = null;
      for (const c of parsed) {
        const conv = convertCron(c, id);
        if (!conv.ok) {
          bad = conv.error ?? H.cannot;
          break;
        }
        parts.push(...conv.expressions);
      }
      lines.push(
        `  ${say(DIALECT_NAMES[id], lang)}: ${bad ? `(${say(H.cannot, lang)}) ${say(bad, lang)}` : [...new Set(parts)].join("   |   ")}`,
      );
    }
  }
  for (const n of spec.notes ?? []) notes.push(`- ${say(n, lang)}`);
  if (zoneName !== "UTC" && !zone.isFixed) notes.push(`- ${say(DIALECTS[parsed[0]?.dialect ?? "unix"].dst.note, lang)}`);
  if (notes.length) lines.push("", `${say(H.notes, lang)}:`, ...[...new Set(notes)]);
  for (const x of spec.extra ?? []) lines.push("", `${say(x.title, lang)}:`, x.text);
  void UTC;
  void explainCron;
  return out(lines.join("\n"), spec.file ?? "schedule.txt", { expressions: uniq.length, runsListed: runs.length, dialect: target });
}
