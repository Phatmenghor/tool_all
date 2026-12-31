/* Adapter from the shared cron engine (agent A) to the platform generators of agent B: reads a schedule in the platform's own dialect, or a Unix cron
 * expression that is converted with the engine's flagged conversion. A conversion that would change the meaning is refused (never silently wrong). */
import { DIALECTS, type DialectId } from "./cron-dialects";
import { convertCron } from "./cron-format";
import { parseCron, type Cron } from "./cron-parse";
import { line, type Opts } from "./b-kit";
import { fail } from "./errors";

export interface Sched {
  /** The schedule text in the target dialect. */
  expr: string;
  /** What the conversion changed or lost, for comments in the generated file. */
  notes: string[];
  cron: Cron;
  /** True when the input was converted from another dialect. */
  converted: boolean;
}

const firstError = (pr: ReturnType<typeof parseCron>): string =>
  pr.issues.find((i) => i.severity === "error")?.msg[0] ?? "not a valid schedule";

/** Parses `text` for the `target` dialect, converting a Unix (or other) expression when needed. */
export function scheduleText(text: string, target: DialectId, seed = "job"): Sched {
  const t = text.trim().replace(/\s+/g, " ");
  const direct = parseCron(t, target, { seed });
  if (direct.ok && direct.cron) return { expr: t, notes: [], cron: direct.cron, converted: false };
  const auto = parseCron(t, "auto", { seed });
  if (auto.ok && auto.cron) {
    const c = convertCron(auto.cron, target);
    if (!c.ok) fail("bConvert", { detail: c.error?.[0] ?? "cannot convert" });
    if (c.expressions.length !== 1)
      fail("bConvert", { detail: `needs ${c.expressions.length} separate triggers: ${c.expressions.join(" | ")}` });
    return {
      expr: c.expressions[0],
      notes: c.notes.map((n) => `${n.kind}: ${n.msg[0]}`),
      cron: parseCron(c.expressions[0], target, { seed }).cron ?? auto.cron,
      converted: true,
    };
  }
  return fail("bBadSchedule", { detail: `${DIALECTS[target].label}: ${firstError(direct)}` });
}

/** Reads a schedule option and returns it for the target dialect. */
export function schedule(o: Opts, key: string, def: string, target: DialectId): Sched {
  return scheduleText(line(o, key, def, true), target, line(o, "name", "job"));
}

const DOW3 = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MON3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Compresses sorted numbers into "a-b,c" text with names optionally. */
function ranges(vs: readonly number[], name?: (n: number) => string): string {
  const out: string[] = [];
  let i = 0;
  const n = (v: number) => (name ? name(v) : String(v));
  while (i < vs.length) {
    let j = i;
    while (j + 1 < vs.length && vs[j + 1] === vs[j] + 1) j++;
    out.push(
      j - i >= 2
        ? `${n(vs[i])}-${n(vs[j])}`
        : vs
            .slice(i, j + 1)
            .map(n)
            .join(","),
    );
    i = j + 1;
  }
  return out.join(",");
}

export interface Parts {
  second: string;
  minute: string;
  hour: string;
  dom: string;
  month: string;
  /** Names (MON-FRI style, Sunday first in the week) so no numbering convention can be misread. */
  dowNames: string;
  /** Sunday=0 numbers */
  dowNum: string;
  /** True when day-of-month and day-of-week are both restricted (the OR / AND rule applies). */
  bothDays: boolean;
  hasSpecialDays: boolean;
}

const full = (vs: readonly number[], size: number): boolean => vs.length === size;

/** Plain per-field text of a parsed Unix-like cron (values expanded, `*` when every value is set). Returns null when L/W/# specials are used. */
export function partsOf(c: Cron): Parts | null {
  const f = c.fields;
  if (c.domX.last || c.domX.lastOffsets.length || c.domX.lastWeekday || c.domX.nearest.length || c.dowX.nth.length || c.dowX.last.length)
    return null;
  const t = (vs: readonly number[], size: number, lo: number, name?: (n: number) => string) => (full(vs, size) ? "*" : ranges(vs, name));
  return {
    second: ranges(f.second.values),
    minute: t(f.minute.values, 60, 0),
    hour: t(f.hour.values, 24, 0),
    dom: t(f.dom.values, 31, 1),
    month: t(f.month.values, 12, 1, (n) => MON3[n - 1]),
    dowNames: t(f.dow.values, 7, 0, (n) => DOW3[n]),
    dowNum: t(f.dow.values, 7, 0),
    bothDays: !f.dom.star && !f.dow.star,
    hasSpecialDays: false,
  };
}

/** True when the schedule is a plain repeating interval of whole minutes or hours starting at 0 (every N minutes / hours), with its length in seconds. */
export function simpleInterval(c: Cron): { seconds: number } | null {
  const f = c.fields;
  const allDays = f.dom.star && f.month.star && f.dow.star;
  if (!allDays) return null;
  const secOnly0 = f.second.values.length === 1 && f.second.values[0] === 0;
  if (!secOnly0) return null;
  const m = f.minute.values;
  const h = f.hour.values;
  const step = (vs: readonly number[]): number | null => {
    if (vs.length < 2) return null;
    const s = vs[1] - vs[0];
    return vs[0] === 0 && vs.every((v, i) => v === i * s) ? s : null;
  };
  if (full(h.slice(), 24) && step(m) && 60 % (step(m) as number) === 0) return { seconds: (step(m) as number) * 60 };
  if (full(m.slice(), 60)) return { seconds: 60 };
  if (m.length === 1 && m[0] === 0 && step(h) && 24 % (step(h) as number) === 0) return { seconds: (step(h) as number) * 3600 };
  if (m.length === 1 && m[0] === 0 && full(h.slice(), 24)) return { seconds: 3600 };
  return null;
}

/** "HH:MM" when the schedule fires exactly once a day on every day, else null. */
export function dailyTime(c: Cron): string | null {
  const f = c.fields;
  if (!(f.dom.star && f.month.star && f.dow.star)) return null;
  if (f.minute.values.length !== 1 || f.hour.values.length !== 1) return null;
  if (!(f.second.values.length === 1 && f.second.values[0] === 0)) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(f.hour.values[0])}:${p(f.minute.values[0])}`;
}
