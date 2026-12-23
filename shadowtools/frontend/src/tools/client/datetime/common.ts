/* Port of shadowtools-worker/app/tools/time_common.py (dates, times, zones, ISO weeks). */
import { ClientToolError, type Options } from "../shared/report";
import { dec } from "../shared/decimal";
import { WEEKDAYS as WD, addDays, daysInMonth, isValidYmd, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { naiveOf, tzIn, type Naive, type Zone } from "../shared/tz";
import { splitLines } from "../shared/py";

export const MAX_DATES = 500;
export const MAX_HOLIDAYS = 200;
export const MAX_ZONES = 24;
export const WEEKDAYS = [...WD];
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export const isoYmd = (d: Ymd) => `${pad(d.y, 4)}-${pad(d.m)}-${pad(d.d)}`;

export function zonesIn(raw: string, label: string, lo = 1, hi = MAX_ZONES): [string, Zone][] {
  const parts = (raw ?? "")
    .split(/[\n;,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < lo) throw new ClientToolError("MISSING_OPTION", `Please enter at least ${lo} ${label}.`);
  if (parts.length > hi) throw new ClientToolError("INVALID_RANGE", `Please enter at most ${hi} ${label}.`);
  return parts.map((p) => tzIn(p));
}

export function parseDate(s: string, label = "the date"): Ymd {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec((s ?? "").trim());
  if (!m)
    throw new ClientToolError("INVALID_DATE", `Please enter ${label} as YYYY-MM-DD, for example 2026-12-31 (it must be a real date).`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1 || y > 9999) throw new ClientToolError("INVALID_DATE", `The year in ${label} must be between 1 and 9999.`);
  if (!isValidYmd(y, mo, d)) throw new ClientToolError("INVALID_DATE", `${cap(label)} '${s.trim()}' is not a real calendar date.`);
  return { y, m: mo, d };
}

/** (hour, minute, second). */
export type Time = [number, number, number];

export function parseTime(s: string, label = "the time"): Time {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec((s ?? "").trim());
  if (!m) throw new ClientToolError("INVALID_TIME", `Please enter ${label} as HH:MM or HH:MM:SS on a 24-hour clock, for example 17:45.`);
  const [h, mi, se] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || mi > 59 || se > 59) throw new ClientToolError("INVALID_TIME", `${cap(label)} '${s.trim()}' is not a real time of day.`);
  return [h, mi, se];
}

/** 'YYYY-MM-DD', 'YYYY-MM-DD HH:MM[:SS]' or with a T. A date alone uses `defaultTime`. */
export function parseDt(s: string, label = "the date and time", defaultTime: Time | null = [0, 0, 0]): Naive {
  const t = (s ?? "").trim().replace(/T/g, " ").replace(/\s+/g, " ");
  if (!t) throw new ClientToolError("MISSING_OPTION", `Please enter ${label}, for example 2026-12-31 09:30.`);
  if (t.length > 40) throw new ClientToolError("INVALID_DATE", `${cap(label)} is too long.`);
  const parts = t.split(" ");
  if (parts.length > 2) throw new ClientToolError("INVALID_DATE", `Please enter ${label} as YYYY-MM-DD HH:MM.`);
  const d = parseDate(parts[0], label);
  if (parts.length === 1) {
    if (!defaultTime) throw new ClientToolError("INVALID_TIME", `Please add a time to ${label}, for example 2026-12-31 09:30.`);
    return naiveOf(d, ...defaultTime);
  }
  return naiveOf(d, ...parseTime(parts[1], label));
}

export function intOpt(
  o: Options,
  name: string,
  label: string,
  def: number | null,
  lo: number,
  hi: number,
  required = false,
): number | null {
  const d = dec(o, name, { label, def, required, integer: true, lo, hi });
  return d === null ? null : d.toNumber();
}

export const yearIn = (o: Options, name = "year", label = "the year", def: number | null = null) =>
  intOpt(o, name, label, def, 1, 9999, true) as number;

export function addMonths(d: Ymd, n: number): Ymd {
  const t = d.y * 12 + d.m - 1 + n;
  const y = Math.floor(t / 12);
  if (y < 1 || y > 9999) throw new ClientToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999).");
  const m = t - y * 12 + 1;
  return { y, m, d: Math.min(d.d, daysInMonth(y, m)) };
}

export function dateLines(raw: string, label = "holiday", hi = MAX_HOLIDAYS): Ymd[] {
  const lines = splitLines(raw ?? "")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > hi) throw new ClientToolError("INVALID_RANGE", `Please enter at most ${hi} ${label} dates.`);
  const out = new Map<number, Ymd>();
  lines.forEach((ln, i) => {
    const tok = ln.split(/[\s,;]+/)[0];
    try {
      const d = parseDate(tok, `${label} on line ${i + 1}`);
      out.set(toOrdinal(d), d);
    } catch (e) {
      if (e instanceof ClientToolError) throw new ClientToolError(e.code, `Line ${i + 1}: ${e.message}`);
      throw e;
    }
  });
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([, d]) => d);
}

/** ISO calendar (year, week, weekday 1-7). */
export function isoCalendar(d: Ymd): [number, number, number] {
  const dow = weekday(d) + 1;
  const thursday = addDays(d, 4 - dow);
  const jan1 = { y: thursday.y, m: 1, d: 1 };
  const week = Math.floor((toOrdinal(thursday) - toOrdinal(jan1)) / 7) + 1;
  return [thursday.y, week, dow];
}

/** `date.fromisocalendar(year, week, day)` (null when the week does not exist). */
export function fromIsoCalendar(year: number, week: number, day: number): Ymd | null {
  if (week < 1 || week > 53) return null;
  const jan4 = { y: year, m: 1, d: 4 };
  const week1Monday = addDays(jan4, -weekday(jan4));
  const d = addDays(week1Monday, (week - 1) * 7 + day - 1);
  return isoCalendar(d)[0] === year ? d : null;
}

export const isoWeekLabel = (d: Ymd) => {
  const [y, w] = isoCalendar(d);
  return `${y}-W${pad(w)}`;
};
