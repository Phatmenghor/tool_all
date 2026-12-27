/* Adapter between agent B tools and the schedule logic. Field-level checks for the five Vixie fields live here (the structure of a crontab file is B's job);
 * next-run times, dialect conversion and explanations belong to the shared engine of agent A. */

import { fail } from "./errors";

export const MACROS = ["@reboot", "@yearly", "@annually", "@monthly", "@weekly", "@daily", "@midnight", "@hourly"] as const;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

interface FieldDef {
  name: string;
  lo: number;
  hi: number;
  names?: readonly string[];
  nameBase?: number;
}
export const VIXIE_FIELDS: readonly FieldDef[] = [
  { name: "minute", lo: 0, hi: 59 },
  { name: "hour", lo: 0, hi: 23 },
  { name: "day of month", lo: 1, hi: 31 },
  { name: "month", lo: 1, hi: 12, names: MONTHS, nameBase: 1 },
  { name: "day of week", lo: 0, hi: 7, names: DAYS, nameBase: 0 },
];

function atom(s: string, f: FieldDef): number | null {
  if (/^\d{1,4}$/.test(s)) return Number(s);
  if (f.names) {
    const i = f.names.indexOf(s.toLowerCase());
    if (i >= 0) return i + (f.nameBase ?? 0);
  }
  return null;
}

/** Expands one Vixie field to its sorted values, or returns a message string when it is invalid. */
export function expandVixieField(text: string, idx: number): number[] | string {
  const f = VIXIE_FIELDS[idx];
  if (text.length > 400) return `${f.name}: field is too long`;
  const set = new Set<number>();
  for (const part of text.split(",")) {
    if (part === "") return `${f.name}: empty list item`;
    const [rangeText, stepText, extra] = part.split("/");
    if (extra !== undefined) return `${f.name}: more than one / in "${part}"`;
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) < 1) return `${f.name}: step must be a positive number in "${part}"`;
      step = Number(stepText);
    }
    let lo: number;
    let hi: number;
    if (rangeText === "*") {
      lo = f.lo;
      hi = idx === 4 ? 6 : f.hi;
    } else {
      const [a, b, more] = rangeText.split("-");
      if (more !== undefined) return `${f.name}: bad range "${part}"`;
      const x = atom(a, f);
      if (x === null) return `${f.name}: "${a}" is not a number${f.names ? " or name" : ""}`;
      const y = b === undefined ? (stepText !== undefined ? f.hi : x) : atom(b, f);
      if (y === null) return `${f.name}: "${b}" is not a number${f.names ? " or name" : ""}`;
      if (x < f.lo || x > f.hi || y < f.lo || y > f.hi) return `${f.name}: ${x}-${y} is outside ${f.lo}-${f.hi}`;
      if (x > y) return `${f.name}: range ${x}-${y} is out of order`;
      lo = x;
      hi = y;
    }
    for (let v = lo; v <= hi; v += step) set.add(idx === 4 && v === 7 ? 0 : v);
  }
  return [...set].sort((p, q) => p - q);
}

/** Problems in five Vixie fields (empty list when valid). */
export function checkFieldsVixie(fields: readonly string[]): string[] {
  const out: string[] = [];
  fields.slice(0, 5).forEach((t, i) => {
    const r = expandVixieField(t, i);
    if (typeof r === "string") out.push(r);
  });
  return out;
}

/** Runs per day for a five-field schedule; day-of-month/day-of-week are not combined, so it is the count on a day that matches. */
export function runsPerMatchingDay(fields: readonly string[]): number | null {
  const m = expandVixieField(fields[0], 0);
  const h = expandVixieField(fields[1], 1);
  if (typeof m === "string" || typeof h === "string") return null;
  return m.length * h.length;
}

/** Hour and minute sets for a load histogram, or null when invalid. */
export function hoursOf(fields: readonly string[]): { minutes: number[]; hours: number[] } | null {
  const m = expandVixieField(fields[0], 0);
  const h = expandVixieField(fields[1], 1);
  if (typeof m === "string" || typeof h === "string") return null;
  return { minutes: m, hours: h };
}

/** Five-field equivalent of an @macro (those that have one). */
export const MACRO_FIELDS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

/** Validates a Vixie schedule (five fields or an @macro) and returns it normalised; throws a translated error otherwise. */
export function vixieSchedule(text: string, allowReboot = true): { text: string; fields: string[]; macro?: string } {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.startsWith("@")) {
    const m = t.toLowerCase();
    if (!(MACROS as readonly string[]).includes(m) || (!allowReboot && m === "@reboot"))
      fail("bBadSchedule", { detail: `unknown macro ${t.slice(0, 40)}` });
    return { text: m, fields: [m], macro: m };
  }
  const fields = t.split(" ");
  if (fields.length !== 5) fail("bBadSchedule", { detail: `expected 5 fields, found ${t === "" ? 0 : fields.length}` });
  const problems = checkFieldsVixie(fields);
  if (problems.length > 0) fail("bBadSchedule", { detail: problems[0] });
  return { text: t, fields };
}
