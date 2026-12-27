/* Helpers shared by the Cron tool modules: language, option builders, loading and formatting of a schedule, schedule shifting between
 * zones, interval statistics. Everything reads "now" from core/clock.ts. */
import { Opts } from "../../shared/opts";
import { now } from "./clock";
import { DIALECTS, DIALECT_IDS, type DialectId } from "./cron-dialects";
import { compress, convertCron, plainText } from "./cron-format";
import { explainCron } from "./cron-explain";
import { nextRuns, type Run, type RunOptions } from "./cron-next";
import { parseCron, parseOnCalendar, type Cron, type Issue, type ParseResult } from "./cron-parse";
import { UTC, getZone, localToInstants, offsetLabel, wallClock, type Zone } from "./cron-zone";
import { fail, LIMITS } from "./errors";
import type { CronOption, Pair } from "./spec";

export type Lang = "en" | "kh" | "both";
export const pageIndex = (): 0 | 1 => (typeof document !== "undefined" && document.documentElement.lang === "km" ? 1 : 0);

/** Language of the output: the `language` option, or the page language when it is `auto`. */
export function langOf(o: Opts): Lang {
  const v = o.choice("language", ["auto", "en", "kh", "both"] as const, "auto");
  return v === "auto" ? (pageIndex() === 1 ? "kh" : "en") : v;
}
export const say = (p: Pair, lang: Lang): string => (lang === "kh" ? p[1] : lang === "both" ? `${p[0]} / ${p[1]}` : p[0]);

/** Raises a translated engine error carrying a bilingual message. */
export function stop(p: Pair): never {
  return fail("engine", { message: p[pageIndex()] });
}

// ------------------------------------------------------------------------------------------------- options
const desc = (en: string, kh: string): Pair => [en, kh];
export const langOpt: CronOption = {
  name: "language",
  type: "select",
  default: "auto",
  options: [{ value: "auto" }, { value: "en" }, { value: "kh" }, { value: "both" }],
  desc: desc(
    "Language of the explanations: auto follows the page, or force English, Khmer or both.",
    "ភាសានៃការពន្យល់៖ auto តាមទំព័រ ឬបង្ខំអង់គ្លេស ខ្មែរ ឬទាំងពីរ។",
  ),
};
export const exprOpt = (
  en = "A cron expression. A pasted crontab line is accepted: the command after the fields is ignored.",
  kh = "កន្សោម cron។ អាចបិទភ្ជាប់បន្ទាត់ crontab ហើយពាក្យបញ្ជាក្រោយវាលត្រូវបានមិនអើពើ។",
): CronOption => ({
  name: "input",
  type: "textarea",
  required: true,
  desc: desc(en, kh),
});
export const linesOpt = (
  en = "One cron expression per line. Empty lines and lines starting with # are skipped.",
  kh = "កន្សោម cron មួយក្នុងមួយបន្ទាត់។ បន្ទាត់ទទេ និងបន្ទាត់ចាប់ផ្តើមដោយ # ត្រូវរំលង។",
): CronOption => exprOpt(en, kh);
export const dialectOpt = (
  def: DialectId | "auto" = "auto",
  ids: readonly (DialectId | "auto")[] = ["auto", ...DIALECT_IDS],
  name = "dialect",
): CronOption => ({
  name,
  type: "select",
  default: def,
  options: ids.map((value) => ({ value })),
  desc: desc(
    name === "dialect" ? "The cron dialect of the expression; auto detects it from the shape." : "The dialect to write the result in.",
    name === "dialect" ? "គ្រាមភាសា cron នៃកន្សោម។ auto រកឃើញពីរូបរាង។" : "គ្រាមភាសាដែលត្រូវសរសេរលទ្ធផល។",
  ),
});
export const tzOpt = (
  en = "IANA time zone such as Asia/Phnom_Penh or Europe/London, or a fixed offset such as +07:00. Empty means the zone in the expression, otherwise UTC.",
  kh = "តំបន់ម៉ោង IANA ដូចជា Asia/Phnom_Penh ឬ Europe/London ឬ offset ថេរដូចជា +07:00។ ទទេ មានន័យថាតំបន់ក្នុងកន្សោម បើមិនដូច្នេះទេ UTC។",
): CronOption => ({
  name: "timezone",
  type: "text",
  default: "",
  desc: desc(en, kh),
});
export const fromOpt: CronOption = {
  name: "from",
  type: "text",
  default: "",
  desc: desc(
    "Reference time for the calculation, for example 2026-01-15 12:00 or 2026-01-15T12:00:00Z. Empty uses the current time. A time without an offset is read in the chosen time zone.",
    "ពេលយោងសម្រាប់ការគណនា ឧទាហរណ៍ 2026-01-15 12:00 ឬ 2026-01-15T12:00:00Z។ ទទេ ប្រើពេលបច្ចុប្បន្ន។ ពេលគ្មាន offset ត្រូវអានក្នុងតំបន់ម៉ោងដែលបានជ្រើស។",
  ),
};
export const toOpt: CronOption = {
  name: "to",
  type: "text",
  default: "",
  desc: desc(
    "End of the window, same formats as the reference time. Empty means one year after the start.",
    "ចុងនៃចន្លោះ ទម្រង់ដូចពេលយោង។ ទទេ មានន័យថា ១ ឆ្នាំក្រោយពេលចាប់ផ្តើម។",
  ),
};
export const countOpt = (def = 10, max = 1000): CronOption => ({
  name: "count",
  type: "number",
  default: def,
  min: 1,
  max,
  desc: desc(`How many runs to list (1 to ${max}).`, `ចំនួនការដំណើរការដែលត្រូវបង្ហាញ (១ ដល់ ${max})។`),
});
export const seedOpt: CronOption = {
  name: "seed",
  type: "text",
  default: "my-job",
  desc: desc(
    "Stand-in job name used to resolve Jenkins H values (Jenkins uses the real job name).",
    "ឈ្មោះការងារជំនួសដែលប្រើដោះស្រាយតម្លៃ H របស់ Jenkins (Jenkins ប្រើឈ្មោះការងារពិត)។",
  ),
};
export const strOpt = (name: string, def: string, en: string, kh: string): CronOption => ({
  name,
  type: "text",
  default: def,
  desc: desc(en, kh),
});
export const numOpt = (name: string, def: number, min: number, max: number, en: string, kh: string): CronOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: desc(en, kh),
});
export const boolOpt = (name: string, def: boolean, en: string, kh: string): CronOption => ({
  name,
  type: "boolean",
  default: def,
  desc: desc(en, kh),
});
export const selOpt = (name: string, values: readonly string[], def: string, en: string, kh: string): CronOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: desc(en, kh),
});

// ------------------------------------------------------------------------------------------------- reading input
/** Non-empty, non-comment lines of the input. */
export function exprLines(text: string, max = 20_000): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.length > 100_000) fail("tooManyLines", { max: 100_000 });
  const out: string[] = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (!t || t.startsWith("#")) continue;
    out.push(t);
    if (out.length > max) fail("tooManyLines", { max });
  }
  return out;
}

export interface LineParse {
  pr: ParseResult;
  expr: string;
  command: string;
}

/** Parses a line; when a crontab line with a command is pasted, the leading fields are used and the command is returned separately. */
export function parseLine(line: string, dialect: DialectId | "auto", seed = "my-job"): LineParse {
  const opts = { seed };
  const whole = parseCron(line, dialect, opts);
  if (whole.ok || whole.kind !== "cron" || /^(cron|rate|at)\s*\(/i.test(line)) return { pr: whole, expr: line, command: "" };
  const toks = line.trim().split(/\s+/);
  let skip = 0;
  if (/^(CRON_TZ|TZ)=/.test(toks[0])) skip = 1;
  const tryN = (n: number, d: DialectId | "auto") => {
    const e = toks.slice(0, skip + n).join(" ");
    const r = parseCron(e, d, opts);
    return r.ok ? { pr: r, expr: e, command: toks.slice(skip + n).join(" ") } : null;
  };
  if (toks[skip]?.startsWith("@") && toks.length > skip + 1) {
    const r = tryN(1, dialect);
    if (r) return r;
  }
  if (toks.length > skip + 5) {
    const counts = dialect === "auto" ? [5] : DIALECTS[dialect].counts.filter((n) => n < toks.length - skip);
    for (const n of counts.sort((a, b) => b - a)) {
      const r = tryN(n, dialect === "auto" ? "unix" : dialect);
      if (r) return r;
    }
  }
  return { pr: whole, expr: line, command: "" };
}

export function issueText(i: Issue, lang: Lang): string {
  const tag = i.severity === "error" ? "ERROR" : i.severity === "warning" ? "WARNING" : "INFO";
  return `${tag}${i.field ? ` [${i.field}]` : ""}: ${say(i.msg, lang)}`;
}
export const errorsOf = (pr: ParseResult) => pr.issues.filter((i) => i.severity === "error");

export interface Loaded {
  pr: ParseResult;
  c: Cron;
  expr: string;
  command: string;
  dialect: DialectId;
  zone: Zone;
  zoneName: string;
  from: number;
  lang: Lang;
  /** True when the zone was not given anywhere and UTC was assumed. */
  assumedUtc: boolean;
}

/** Parses an ISO-like date-time; a value without an offset is read as wall-clock time in `zone`. Returns null when it is not a date. */
export function parseWhen(text: string, zone: Zone): number | null {
  const t = text.trim();
  if (!t) return null;
  if (/^\d{13}$/.test(t)) return Number(t);
  if (/^\d{10}$/.test(t)) return Number(t) * 1000;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(t);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? "0", m[5] ?? "0", m[6] ?? "0"].map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const local = Date.UTC(y, mo - 1, d, h, mi, s);
  if (new Date(local).getUTCDate() !== d) return null;
  if (m[7]) {
    const z = m[7].toUpperCase();
    if (z === "Z") return local;
    const sign = z[0] === "-" ? -1 : 1;
    const hh = Number(z.slice(1, 3));
    const mm = Number(z.slice(-2));
    return local - sign * (hh * 60 + mm) * 60_000;
  }
  const r = localToInstants(zone, local);
  return r.instants[0] ?? local - (r.gap?.before ?? 0);
}

export function readWhen(o: Opts, name: string, zone: Zone, fallback: number): number {
  const v = o.str(name, "") ?? "";
  if (!v.trim()) return fallback;
  const r = parseWhen(v, zone);
  if (r === null)
    stop([
      `"${v}" is not a date. Use 2026-01-15 12:00 or 2026-01-15T12:00:00Z.`,
      `"${v}" មិនមែនជាកាលបរិច្ឆេទទេ។ សូមប្រើ 2026-01-15 12:00 ឬ 2026-01-15T12:00:00Z។`,
    ]);
  return r;
}

export function readZone(o: Opts, fallback: string | null): { zone: Zone; name: string; assumed: boolean } {
  const given = (o.str("timezone", "") ?? "").trim();
  const name = given || fallback || "";
  if (!name) return { zone: UTC, name: "UTC", assumed: true };
  const z = getZone(name);
  if (!z)
    stop([
      `"${name}" is not a known time zone. Use an IANA name such as Asia/Phnom_Penh or a fixed offset such as +07:00.`,
      `"${name}" មិនមែនជាតំបន់ម៉ោងដែលស្គាល់ទេ។ សូមប្រើឈ្មោះ IANA ដូចជា Asia/Phnom_Penh ឬ offset ថេរដូចជា +07:00។`,
    ]);
  return { zone: z, name: z.id, assumed: false };
}

/** Standard loading of one expression plus zone, reference time and language from the options. */
export function loadCron(o: Opts, text: string, defDialect: DialectId | "auto" = "auto", allow: { rate?: boolean } = {}): Loaded {
  const lines = exprLines(text);
  if (lines.length === 0) fail("emptyInput", { name: "cron expression" });
  const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, defDialect === "auto" ? "auto" : defDialect);
  const lp = parseLine(lines[0], dialect, o.str("seed", "my-job") ?? "my-job");
  const pr = lp.pr;
  if (!pr.ok) {
    const first = errorsOf(pr)[0];
    stop(first ? first.msg : ["The expression is not valid.", "កន្សោមមិនត្រឹមត្រូវ។"]);
  }
  if (!pr.cron && !allow.rate)
    stop(
      pr.kind === "reboot"
        ? [
            "@reboot has no calendar schedule, so there are no run times to calculate.",
            "@reboot គ្មានកាលវិភាគប្រតិទិន ដូច្នេះគ្មានម៉ោងដំណើរការត្រូវគណនាទេ។",
          ]
        : [
            "rate() and at() expressions have no calendar fields; use a cron(...) expression here.",
            "កន្សោម rate() និង at() គ្មានវាលប្រតិទិនទេ សូមប្រើកន្សោម cron(...) នៅទីនេះ។",
          ],
    );
  const lang = langOf(o);
  const { zone, name, assumed } = readZone(o, pr.cron?.tz ?? null);
  const from = readWhen(o, "from", zone, now());
  return {
    pr,
    c: pr.cron as Cron,
    expr: lp.expr,
    command: lp.command,
    dialect: pr.dialect,
    zone,
    zoneName: name,
    from,
    lang,
    assumedUtc: assumed,
  };
}

// ------------------------------------------------------------------------------------------------- formatting
const FLAG: Record<string, Pair> = {
  "gap-shifted": ["time did not exist, moved forward", "ម៉ោងមិនមាន ត្រូវរុញទៅមុខ"],
  "gap-after": ["time did not exist, runs right after the jump", "ម៉ោងមិនមាន ដំណើរការភ្លាមក្រោយការលោត"],
  "fold-first": ["time occurs twice, first occurrence", "ម៉ោងកើតឡើងពីរដង លើកទីមួយ"],
  "fold-second": ["time occurs twice, second occurrence", "ម៉ោងកើតឡើងពីរដង លើកទីពីរ"],
};
export function fmtRun(r: Run, lang: Lang = "en", utc = true): string {
  const flags = r.flags.map((f) => say(FLAG[f], lang)).join("; ");
  const u = utc ? `  (${new Date(r.utc).toISOString().replace(".000Z", "Z")})` : "";
  return `${r.local} ${r.offset}${u}${flags ? `  [${flags}]` : ""}`;
}
export function runList(runs: Run[], lang: Lang = "en", utc = true): string {
  return runs.map((r, i) => `${String(i + 1).padStart(3, " ")}. ${fmtRun(r, lang, utc)}`).join("\n");
}
export const fmtInstant = (ms: number, zone: Zone): string =>
  `${wallClock(ms, zone)} ${offsetLabel(zone.offsetAt(ms))}  (${new Date(ms).toISOString().replace(".000Z", "Z")})`;

const UNITS: [number, Pair][] = [
  [86_400_000, ["d", "ថ្ងៃ"]],
  [3_600_000, ["h", "ម៉ោង"]],
  [60_000, ["min", "នាទី"]],
  [1000, ["s", "វិនាទី"]],
];
/** "2 d 3 h 5 min 1 s" (Khmer units for kh). */
export function duration(ms: number, lang: Lang = "en"): string {
  let rest = Math.abs(Math.round(ms / 1000)) * 1000;
  if (rest === 0) return lang === "kh" ? "0 វិនាទី" : "0 s";
  const out: string[] = [];
  for (const [size, unit] of UNITS) {
    const n = Math.floor(rest / size);
    if (n > 0) out.push(`${n} ${lang === "kh" ? unit[1] : unit[0]}`);
    rest -= n * size;
  }
  return out.join(" ");
}

export const json = (v: unknown): string => JSON.stringify(v, null, 2);

/** Section text: a title line followed by lines. */
export const section = (title: string, body: string | string[]): string => `${title}\n${Array.isArray(body) ? body.join("\n") : body}`;

export function explainText(c: Cron, lang: Lang): string {
  const p = explainCron(c);
  return lang === "both" ? `${p[0]}\n${p[1]}` : say(p, lang);
}

// ------------------------------------------------------------------------------------------------- statistics
export interface IntervalStats {
  runs: number;
  min: number;
  max: number;
  avg: number;
  distinct: { gap: number; times: number }[];
}
export function intervalStats(runs: Run[]): IntervalStats {
  const gaps = new Map<number, number>();
  let min = Infinity;
  let max = 0;
  let sum = 0;
  for (let i = 1; i < runs.length; i += 1) {
    const g = runs[i].utc - runs[i - 1].utc;
    gaps.set(g, (gaps.get(g) ?? 0) + 1);
    min = Math.min(min, g);
    max = Math.max(max, g);
    sum += g;
  }
  const n = Math.max(1, runs.length - 1);
  return {
    runs: runs.length,
    min: Number.isFinite(min) ? min : 0,
    max,
    avg: runs.length > 1 ? sum / n : 0,
    distinct: [...gaps.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([gap, times]) => ({ gap, times })),
  };
}

export function sampleRuns(l: Pick<Loaded, "c" | "zone" | "from">, n: number, o: RunOptions = {}): Run[] {
  return nextRuns(l.c, l.from, n, { zone: l.zone, ...o });
}

// ------------------------------------------------------------------------------------------------- schedule shifting between zones
export interface ShiftPart {
  expr: string;
  dialect: DialectId;
  dayShift: number;
}
export type ShiftResult = { ok: true; parts: ShiftPart[]; notes: Pair[] } | { ok: false; reason: Pair };

/** Shifts the time of day of a schedule by a whole number of minutes (negative: earlier). Day fields are adjusted when the day changes. */
export function shiftSchedule(c: Cron, deltaMin: number): ShiftResult {
  if (deltaMin === 0)
    return { ok: true, parts: [{ expr: toUnixText(c), dialect: c.hasSeconds ? "cron6" : "unix", dayShift: 0 }], notes: [] };
  const groups = new Map<string, { dayShift: number; minute: number; hours: Set<number> }>();
  for (const h of c.fields.hour.values)
    for (const m of c.fields.minute.values) {
      const total = h * 60 + m + deltaMin;
      const dayShift = Math.floor(total / 1440);
      const t = ((total % 1440) + 1440) % 1440;
      const key = `${dayShift}|${t % 60}`;
      const g = groups.get(key) ?? { dayShift, minute: t % 60, hours: new Set<number>() };
      g.hours.add(Math.floor(t / 60));
      groups.set(key, g);
    }
  const merged = new Map<string, { dayShift: number; minutes: number[]; hours: number[] }>();
  for (const g of groups.values()) {
    const hours = [...g.hours].sort((a, b) => a - b);
    const key = `${g.dayShift}|${hours.join(",")}`;
    const m = merged.get(key) ?? { dayShift: g.dayShift, minutes: [], hours };
    m.minutes.push(g.minute);
    merged.set(key, m);
  }
  const f = c.fields;
  const domR = !(f.dom.star || f.dom.question) || c.domX.last || c.domX.lastWeekday;
  const dowR = !(f.dow.star || f.dow.question);
  const monthR = !f.month.star && f.month.values.length < 12;
  const parts: ShiftPart[] = [];
  const notes: Pair[] = [];
  for (const m of merged.values()) {
    if (m.dayShift !== 0) {
      if (domR)
        return {
          ok: false,
          reason: [
            "The shift moves some runs to another day and the schedule has day-of-month rules (such as day 1 or the last day), which cannot be shifted reliably. Convert each month-end or fixed-day schedule separately.",
            "ការប្តូរម៉ោងរុញការដំណើរការខ្លះទៅថ្ងៃផ្សេង ហើយកាលវិភាគមានច្បាប់ថ្ងៃក្នុងខែ (ដូចជាថ្ងៃទី ១ ឬថ្ងៃចុងខែ) ដែលមិនអាចរុញបានត្រឹមត្រូវ។ សូមបម្លែងកាលវិភាគចុងខែ ឬថ្ងៃថេរនីមួយៗដោយឡែក។",
          ],
        };
      if (monthR && !f.dom.star)
        return {
          ok: false,
          reason: [
            "The shift crosses a day boundary and the schedule is limited to some months, so the first or last day of a month would land in the wrong month.",
            "ការរុញឆ្លងព្រំដែនថ្ងៃ ហើយកាលវិភាគកំណត់ខែខ្លះ ដូច្នេះថ្ងៃដំបូង ឬចុងក្រោយនៃខែនឹងធ្លាក់ខុសខែ។",
          ],
        };
      if (monthR)
        notes.push([
          "The month list is applied to the shifted days; the first or last day of a month can fall in the neighbouring month.",
          "បញ្ជីខែត្រូវអនុវត្តលើថ្ងៃដែលបានរុញ ហើយថ្ងៃដំបូង ឬចុងក្រោយនៃខែអាចធ្លាក់ក្នុងខែជិតខាង។",
        ]);
      if (c.fields.year.values.length && c.hasYear && !c.fields.year.star)
        return { ok: false, reason: ["A year restriction cannot be shifted across a day boundary.", "ការកំណត់ឆ្នាំមិនអាចរុញឆ្លងព្រំដែនថ្ងៃបានទេ។"] };
      if (c.dowX.nth.length || c.dowX.last.length)
        return {
          ok: false,
          reason: ["Nth-weekday rules (#, L) cannot be shifted across a day boundary.", "ច្បាប់ថ្ងៃទីប៉ុន្មាន (#, L) មិនអាចរុញឆ្លងព្រំដែនថ្ងៃបានទេ។"],
        };
    }
    const dowVals = dowR ? f.dow.values.map((v) => (((v + m.dayShift) % 7) + 7) % 7) : null;
    const dow = dowVals
      ? compress(
          [...new Set(dowVals)].sort((a, b) => a - b),
          0,
          6,
        )
      : "*";
    const dom = domR ? domTextUnix(c) : "*";
    const month = monthR ? compress(f.month.values, 1, 12) : "*";
    const base = `${compress(
      m.minutes.sort((a, b) => a - b),
      0,
      59,
    )} ${compress(m.hours, 0, 23)} ${dom} ${month} ${dow}`;
    const secs = c.hasSeconds ? `${compress(f.second.values, 0, 59)} ` : "";
    parts.push({ expr: secs + base, dialect: c.hasSeconds ? "cron6" : "unix", dayShift: m.dayShift });
  }
  parts.sort((a, b) => a.dayShift - b.dayShift);
  return { ok: true, parts, notes };
}

function domTextUnix(c: Cron): string {
  return plainText(c, "dom", DIALECTS.unix, false);
}
function toUnixText(c: Cron): string {
  const r = convertCron(c, c.hasSeconds ? "cron6" : "unix");
  return r.ok ? r.expressions[0].replace(/^CRON_TZ=\S+\s+/, "") : c.source;
}

/** Offsets (ms) the zone uses across the year of `ref`, ascending by first use: [standard, daylight] or a single value. */
export function yearOffsets(zone: Zone, ref: number): number[] {
  const y = new Date(ref).getUTCFullYear();
  const set = new Set<number>([zone.offsetAt(Date.UTC(y, 0, 1)), zone.offsetAt(Date.UTC(y, 6, 1))]);
  for (const t of zone.transitionsIn(Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1))) set.add(t.after);
  return [...set];
}

export const parseExpr = (e: string, d: DialectId | "auto" = "auto", seed = "my-job") => parseCron(e, d, { seed });
export { parseOnCalendar, LIMITS };
