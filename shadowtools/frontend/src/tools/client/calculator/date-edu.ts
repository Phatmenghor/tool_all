/* Calculator Tools - dates, time and school (4), ported from shadowtools-worker/app/tools/calc_date_edu.py. */
import { ClientToolError, choice, noFiles, optStr, type ReportData, type ReportEngine } from "../shared/report";
import { D, dec, num, type Dec } from "../shared/decimal";
import { WEEKDAYS, addDays, cmp, dateIn, dayOfYear, daysInMonth, diffDays, iso, isLeap, today, weekday, type Ymd } from "../shared/dates";
import { runtimeT } from "@/i18n/runtime";

/** Whole years, months and days from a to b (a <= b). */
export function ymdBetween(a: Ymd, b: Ymd): [number, number, number] {
  let y = b.y - a.y;
  let m = b.m - a.m;
  let d = b.d - a.d;
  if (d < 0) {
    m -= 1;
    const pm = b.m - 1 || 12;
    const py = b.m > 1 ? b.y : b.y - 1;
    d += daysInMonth(py, pm);
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  return [y, m, d];
}

function nextBirthday(born: Ymd, on: Ymd): Ymd {
  const at = (year: number): Ymd =>
    born.m === 2 && born.d === 29 && !isLeap(year) ? { y: year, m: 3, d: 1 } : { y: year, m: born.m, d: born.d };
  const nb = at(on.y);
  return cmp(nb, on) >= 0 ? nb : at(on.y + 1);
}

export const ageCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const born = dateIn(o, "birthDate", "the birth date") as Ymd;
  const on = dateIn(o, "onDate", "the date to calculate on", false) ?? today();
  if (cmp(born, on) > 0) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.theBirthDateMustBe"));
  const [y, m, d] = ymdBetween(born, on);
  const days = diffDays(on, born);
  const nb = nextBirthday(born, on);
  return {
    birthDate: iso(born),
    onDate: iso(on),
    age: `${y} years, ${m} months, ${d} days`,
    years: y,
    months: y * 12 + m,
    weeks: Math.floor(days / 7),
    days,
    hours: days * 24,
    minutes: days * 1440,
    bornOnA: WEEKDAYS[weekday(born)],
    nextBirthday: iso(nb),
    daysUntilNextBirthday: diffDays(nb, on),
    nextBirthdayWeekday: WEEKDAYS[weekday(nb)],
  };
};

function addMonths(d: Ymd, n: number): Ymd {
  const t = d.y * 12 + d.m - 1 + n;
  const y = Math.floor(t / 12);
  const m = t - y * 12 + 1;
  if (y < 1 || y > 9999) throw new ClientToolError("INVALID_DATE", runtimeT("engineErrors.calc.thatDateIsOutsideThe"));
  return { y, m, d: Math.min(d.d, daysInMonth(y, m)) };
}

/** Monday-Friday days from a (inclusive) up to b (exclusive). */
function businessDays(a: Ymd, b: Ymd): number {
  if (cmp(b, a) <= 0) return 0;
  const total = diffDays(b, a);
  const full = Math.floor(total / 7);
  const rest = total % 7;
  let n = full * 5;
  const wd = weekday(a);
  for (let k = 0; k < rest; k++) if ((wd + k) % 7 < 5) n += 1;
  return n;
}

export const dateDifferenceCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(o, "mode", ["difference", "add", "subtract"] as const, "difference");
  const start = dateIn(o, "startDate", "the start date") as Ymd;
  if (mode === "difference") {
    const end = dateIn(o, "endDate", "the end date") as Ymd;
    const [a, b] = cmp(start, end) <= 0 ? [start, end] : [end, start];
    const [y, m, d] = ymdBetween(a, b);
    const days = diffDays(b, a);
    const bd = businessDays(a, b);
    return {
      from: iso(start),
      to: iso(end),
      direction: cmp(end, start) >= 0 ? "end is after start" : "end is before start (shown as a positive gap)",
      difference: `${y} years, ${m} months, ${d} days`,
      totalDays: days,
      totalWeeks: Math.floor(days / 7),
      weeksAndDays: `${Math.floor(days / 7)} weeks, ${days % 7} days`,
      totalMonths: y * 12 + m,
      businessDays: bd,
      weekendDays: days - bd,
    };
  }
  const int = (name: string, label: string, hi: number) =>
    (dec(o, name, { label, def: 0, integer: true, lo: 0, hi }) ?? new D(0)).toNumber();
  const yrs = int("years", "years", 9999);
  const mos = int("months", "months", 99999);
  const wks = int("weeks", "weeks", 999999);
  const dys = int("days", "days", 9999999);
  if (!(yrs || mos || wks || dys)) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterSomeYearsMonths"));
  const sign = mode === "add" ? 1 : -1;
  const res = addDays(addMonths(start, sign * (yrs * 12 + mos)), sign * (wks * 7 + dys));
  return {
    startDate: iso(start),
    operation: `${mode} ${yrs}y ${mos}m ${wks}w ${dys}d`,
    resultDate: iso(res),
    weekday: WEEKDAYS[weekday(res)],
    daysFromStart: diffDays(res, start),
    dayOfYear: dayOfYear(res),
  };
};

// ------------------------------------------------------------------------------------------------- durations
function parseClock(s: string, label: string): number {
  const m = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm|AM|PM)?\s*$/.exec(s ?? "");
  if (!m) throw new ClientToolError("INVALID_DATE", runtimeT("engineErrors.calc.mustBeATimeSuch", { label }));
  let h = Number(m[1]);
  const mi = Number(m[2]);
  const se = Number(m[3] ?? 0);
  const ap = (m[4] ?? "").toLowerCase();
  if (ap) {
    if (h < 1 || h > 12) throw new ClientToolError("INVALID_DATE", runtimeT("engineErrors.calc.hasAnHourThatIs", { label }));
    h = (h % 12) + (ap === "pm" ? 12 : 0);
  }
  if (h > 23 || mi > 59 || se > 59) throw new ClientToolError("INVALID_DATE", runtimeT("engineErrors.calc.isNotARealTime", { label }));
  return h * 3600 + mi * 60 + se;
}

/** '1:30', '2:15:30', '1h 30m', '90m', '45s' as seconds. */
function parseSpan(raw: string): number {
  const s = raw.trim();
  const m = /^(\d{1,6}):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
  if (m) {
    const [hh, mm, ss] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
    if (mm > 59 || ss > 59) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.hasMinutesOrSecondsAbove", { s }));
    return hh * 3600 + mm * 60 + ss;
  }
  const lower = s.toLowerCase();
  const parts = [...lower.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/g)];
  if (parts.length && lower.replace(/(\d+(?:\.\d+)?)\s*([dhms])|\s/g, "") === "") {
    const mult: Record<string, number> = { d: 86400, h: 3600, m: 60, s: 1 };
    return parts
      .reduce((acc, p) => acc.add(new D(p[1]).mul(mult[p[2]])), new D(0))
      .trunc()
      .toNumber();
  }
  throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.calc.isNotATimeSpan", { s: s.slice(0, 30) }));
}

function hms(sec: number): string {
  const a = Math.abs(sec);
  const h = Math.floor(a / 3600);
  const r = a % 3600;
  return `${h}:${String(Math.floor(r / 60)).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}`;
}

export const timeDurationCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(o, "mode", ["between", "sum"] as const, "between");
  if (mode === "between") {
    const a = parseClock(optStr(o, "startTime", "", 20) ?? "", "The start time");
    const b = parseClock(optStr(o, "endTime", "", 20) ?? "", "The end time");
    const brk = (dec(o, "breakMinutes", { label: "the break minutes", def: 0, integer: true, lo: 0, hi: 1440 }) ?? new D(0)).toNumber();
    const overnight = b < a;
    const sec = b - a + (overnight ? 86400 : 0) - brk * 60;
    if (sec < 0) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.theBreakIsLongerThan"));
    return {
      duration: hms(sec),
      hours: num(new D(sec).div(3600), 4),
      minutes: Math.floor(sec / 60),
      seconds: sec,
      crossesMidnight: overnight,
      breakMinutes: brk,
    };
  }
  const lines = (optStr(o, "durations", "", 20_000) ?? "").split(/[\n;,]+/).filter((ln) => ln.trim());
  if (lines.length < 1) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterDurationsOnePer"));
  if (lines.length > 500) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.pleaseEnterAtMost500"));
  const secs = lines.map(parseSpan);
  const total = secs.reduce((a, b) => a + b, 0);
  return {
    entries: secs.length,
    total: hms(total),
    totalHours: num(new D(total).div(3600), 4),
    totalMinutes: Math.floor(total / 60),
    totalSeconds: total,
    totalDays: num(new D(total).div(86400), 4),
    average: hms(Math.floor(total / secs.length)),
    items: lines.slice(0, 50).map((t, i) => ({ line: i + 1, text: t.trim(), duration: hms(secs[i]) })),
  };
};

// ------------------------------------------------------------------------------------------------- GPA
const SCALE_4: Record<string, string> = {
  "A+": "4.0",
  A: "4.0",
  "A-": "3.7",
  "B+": "3.3",
  B: "3.0",
  "B-": "2.7",
  "C+": "2.3",
  C: "2.0",
  "C-": "1.7",
  "D+": "1.3",
  D: "1.0",
  "D-": "0.7",
  F: "0.0",
};
const SCALE_4_PLAIN: Record<string, string> = {
  "A+": "4.0",
  A: "4.0",
  "A-": "4.0",
  "B+": "3.0",
  B: "3.0",
  "B-": "3.0",
  "C+": "2.0",
  C: "2.0",
  "C-": "2.0",
  "D+": "1.0",
  D: "1.0",
  "D-": "1.0",
  F: "0.0",
};
const SCALE_5: Record<string, string> = { A: "5.0", B: "4.0", C: "3.0", D: "2.0", E: "1.0", F: "0.0" };
const LETTER_CUTS: [number, string][] = [
  [97, "A+"],
  [93, "A"],
  [90, "A-"],
  [87, "B+"],
  [83, "B"],
  [80, "B-"],
  [77, "C+"],
  [73, "C"],
  [70, "C-"],
  [67, "D+"],
  [63, "D"],
  [60, "D-"],
];

const percentToLetter = (p: Dec) => LETTER_CUTS.find(([cut]) => p.gte(cut))?.[1] ?? "F";

export const gpaGradeCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const scale = choice(o, "scale", ["4.0plusminus", "4.0plain", "5.0", "percent"] as const, "4.0plusminus");
  const lines = (optStr(o, "courses", "", 40_000) ?? "")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterYourCoursesOne"));
  if (lines.length > 200) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.pleaseEnterAtMost200"));
  const table = scale === "4.0plusminus" ? SCALE_4 : scale === "4.0plain" ? SCALE_4_PLAIN : SCALE_5;
  const rows: ReportData[] = [];
  let pts = new D(0);
  let creds = new D(0);
  lines.forEach((ln, idx) => {
    const i = idx + 1;
    const parts = ln.split(/[,\t;|]/).map((p) => p.trim());
    if (parts.length < 3 || !parts[1])
      throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.calc.lineShouldLookLikeCourse", { i, ln: ln.slice(0, 40) }));
    const [name, grade] = [parts[0].slice(0, 60), parts[1]];
    const c = dec({ x: parts[2] }, "x", { label: `the credits on line ${i}`, required: true, lo: 0, hi: 100 }) as Dec;
    let gp: Dec;
    if (scale === "percent") {
      const t = grade.replace(/%+$/, "");
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t))
        throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.calc.lineIsNotAPercentage", { i, grade }));
      const pc = new D(t);
      if (pc.lt(0) || pc.gt(100)) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.lineAPercentageMustBe", { i }));
      gp = new D(SCALE_4[percentToLetter(pc)]);
    } else {
      const letter = grade.toUpperCase();
      if (!(letter in table)) {
        throw new ClientToolError(
          "INVALID_OPTION",
          runtimeT("engineErrors.calc.lineGradeIsNotOn", { i, grade, table: Object.keys(table).join(", ") }),
        );
      }
      gp = new D(table[letter]);
    }
    pts = pts.add(gp.mul(c));
    creds = creds.add(c);
    rows.push({ course: name, grade, credits: num(c, 4), gradePoints: num(gp, 2), qualityPoints: num(gp.mul(c), 4) });
  });
  if (creds.isZero()) throw new ClientToolError("DIVISION_BY_ZERO", runtimeT("engineErrors.calc.theCreditsAddUpTo"));
  const out: ReportData = { scale, semesterGpa: num(pts.div(creds), 3), totalCredits: num(creds, 4), totalQualityPoints: num(pts, 4) };
  const pg = dec(o, "previousGpa", { label: "the previous GPA", lo: 0, hi: 5 });
  const pc = dec(o, "previousCredits", { label: "the previous credits", nonneg: true, hi: 10000 });
  if (pg !== null && pc !== null && pc.gt(0)) {
    const cumC = creds.add(pc);
    out.cumulativeGpa = num(pts.add(pg.mul(pc)).div(cumC), 3);
    out.cumulativeCredits = num(cumC, 4);
  }
  out.courses = rows;
  return out;
};
