/* Shared parts of the expression generators: the field options, building the source line and emitting a platform snippet next to the schedule. */
import type { Opts } from "../../shared/opts";
import { now } from "./clock";
import { emitSchedule, targetOpt, commandOpt, parseDays, dowText, type SchedSpec } from "./a-sched";
import { DIALECTS, type DialectId } from "./cron-dialects";
import { convertCron } from "./cron-format";
import { parseCron } from "./cron-parse";
import { countOpt, fromOpt, langOf, langOpt, readZone, say, stop, strOpt, tzOpt } from "./cron-common";
import { shiftSchedule } from "./cron-common";
import { getZone, UTC, type Zone } from "./cron-zone";
import type { CronOption, Pair } from "./spec";

export const f = (name: string, def: string, en: string, kh: string): CronOption => strOpt(name, def, en, kh);

export const FIELD_OPTS = (defaults: { minute?: string; hour?: string; dom?: string; month?: string; dow?: string } = {}): CronOption[] => [
  f(
    "minute",
    defaults.minute ?? "0",
    "Minute field: 0-59, a list (0,30), a range (10-20) or a step (*/15).",
    "វាលនាទី៖ 0-59 បញ្ជី (0,30) ជួរ (10-20) ឬជំហាន (*/15)។",
  ),
  f("hour", defaults.hour ?? "9", "Hour field: 0-23, a list, a range or a step (*/2).", "វាលម៉ោង៖ 0-23 បញ្ជី ជួរ ឬជំហាន (*/2)។"),
  f("dom", defaults.dom ?? "*", "Day of month: 1-31, a list, a range or *.", "ថ្ងៃក្នុងខែ៖ 1-31 បញ្ជី ជួរ ឬ *។"),
  f("month", defaults.month ?? "*", "Month: 1-12 or names (jan, feb ...), a list or *.", "ខែ៖ 1-12 ឬឈ្មោះ (jan, feb ...) បញ្ជី ឬ *។"),
  f(
    "days",
    defaults.dow ?? "mon-fri",
    "Days of the week: * for every day, names (mon-fri, sat,sun) or numbers 0-6 (0 is Sunday).",
    "ថ្ងៃក្នុងសប្តាហ៍៖ * សម្រាប់រាល់ថ្ងៃ ឈ្មោះ (mon-fri, sat,sun) ឬលេខ 0-6 (0 គឺអាទិត្យ)។",
  ),
];

export const platformOpts = (...extra: CronOption[]): CronOption[] => [
  ...FIELD_OPTS(),
  ...extra,
  tzOpt(),
  fromOpt,
  countOpt(5, 100),
  langOpt,
];

/** The Unix-syntax source line from the field options. */
export function sourceLine(o: Opts): string {
  const g = (n: string, d: string) => (o.str(n, d) ?? d).trim() || d;
  const days = g("days", "*");
  return `${g("minute", "0")} ${g("hour", "9")} ${g("dom", "*")} ${g("month", "*")} ${days === "*" ? "*" : dowText(parseDays(days))}`;
}

/** Emits the schedule for a fixed target dialect plus a platform snippet built from the converted expression(s). */
export function platform(
  o: Opts,
  target: DialectId,
  snippet: (exprs: string[], ctx: { zone: string; lang: ReturnType<typeof langOf>; name: string }) => { title: Pair; text: string },
  src?: string,
  spec: Partial<SchedSpec> = {},
) {
  const line = src ?? sourceLine(o);
  const r = parseCron(line, "unix");
  if (!r.ok || !r.cron) stop(r.issues.find((i) => i.severity === "error")?.msg ?? ["Invalid expression.", "កន្សោមមិនត្រឹមត្រូវ។"]);
  const conv = convertCron(r.cron as NonNullable<typeof r.cron>, target);
  const zone = readZone(o, null).name;
  const extra = conv.ok
    ? [
        {
          ...snippet(
            conv.expressions.map((e) => e.replace(/^CRON_TZ=\S+\s+/, "")),
            { zone, lang: langOf(o), name: (o.str("name", "") ?? "").trim() || "my-job" },
          ),
        },
      ]
    : [];
  return emitSchedule(o, { srcs: [line], target, extra, ...spec });
}

/** Moves a unix-syntax schedule written in the given zone to UTC (for platforms that only run in UTC). */
export function toUtcLine(o: Opts, line: string, ref = now()): { lines: string[]; zone: Zone; warn: Pair | null } {
  const { zone } = readZone(o, null);
  if (zone.isFixed && zone.offsetAt(ref) === 0) return { lines: [line], zone: UTC, warn: null };
  const c = parseCron(line, "unix").cron;
  if (!c) return { lines: [line], zone: UTC, warn: null };
  const y = new Date(ref).getUTCFullYear();
  const deltas = new Set([
    -zone.offsetAt(ref) / 60_000,
    -zone.offsetAt(Date.UTC(y, 0, 15)) / 60_000,
    -zone.offsetAt(Date.UTC(y, 6, 15)) / 60_000,
  ]);
  const parts: string[] = [];
  for (const d of deltas) {
    const r = shiftSchedule(c, d);
    if (!r.ok) stop(r.reason);
    else parts.push(...r.parts.map((p) => p.expr));
  }
  const warn: Pair | null =
    deltas.size > 1
      ? [
          "The zone uses daylight saving time, so the UTC time moves by one hour twice a year. Only the expression for the offset in effect at the reference time is used; update it when the clocks change.",
          "តំបន់ប្រើម៉ោងរដូវក្តៅ ដូច្នេះម៉ោង UTC ប្តូរមួយម៉ោងពីរដងក្នុងមួយឆ្នាំ។ ប្រើតែកន្សោមសម្រាប់ offset ដែលមានសុពលភាពត្រង់ម៉ោងយោងប៉ុណ្ណោះ សូមកែវាពេលនាឡិកាប្តូរ។",
        ]
      : null;
  const first = shiftSchedule(c, [...deltas][0]);
  return { lines: first.ok ? first.parts.map((p) => p.expr) : parts, zone: UTC, warn };
}
export { targetOpt, commandOpt, getZone, DIALECTS, fromOpt, say };
