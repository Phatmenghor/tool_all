/* Date & Time Tools - date math, working days and schedules (7), ported from time_schedules.py. */
import { ClientToolError, choice, optBool, optStr, type Options, type ReportData } from "../shared/report";
import { addDays, dayOfYear, diffDays, isLeap, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { pyRound, totalSeconds } from "../shared/py";
import { UTC, addSeconds, localize, naiveOf, nowUtc, offStr, stamp, stampNaive, toZone, tzIn, wall, ymdOf, type Aware } from "../shared/tz";
import {
  MAX_DATES,
  MONTHS,
  WEEKDAYS,
  addMonths,
  dateLines,
  fromIsoCalendar,
  intOpt,
  isoCalendar,
  isoWeekLabel,
  isoYmd,
  parseDate,
  parseDt,
  yearIn,
} from "./common";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const MAX_SPAN_DAYS = 36600;
const WEEKENDS: Record<string, number[]> = { "sat-sun": [5, 6], "fri-sat": [4, 5], "sun-only": [6], none: [] };
const wd = (d: Ymd) => WEEKDAYS[weekday(d)];
const pad = (n: number) => String(n).padStart(2, "0");

export function addSubtractTimeCalculator(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC");
  const start = parseDt(optStr(o, "start", "") ?? "", "the start date", [0, 0, 0]);
  const sign = (optStr(o, "operation", "add") || "add") === "subtract" ? -1 : 1;
  const keys = ["years", "months", "weeks", "days", "hours", "minutes", "seconds"] as const;
  const v = Object.fromEntries(keys.map((k) => [k, intOpt(o, k, k, 0, 0, 1_000_000) || 0])) as Record<(typeof keys)[number], number>;
  if (!keys.some((k) => v[k])) {
    throw E("MISSING_OPTION", "Please enter an amount to add or subtract (years, months, weeks, days, hours, minutes or seconds).");
  }
  const d = addMonths(ymdOf(start), sign * (v.years * 12 + v.months));
  let r: Aware;
  try {
    const w = addSeconds({ ...start, ord: toOrdinal(d) }, sign * (v.weeks * 7 + v.days) * 86400);
    const a = localize(w, ztz)[0];
    r = toZone({ ...toZone(a, UTC), epoch: a.epoch + sign * (v.hours * 3600 + v.minutes * 60 + v.seconds) }, ztz);
  } catch (e) {
    if (e instanceof ClientToolError && e.code === "INVALID_DATE")
      throw E("INVALID_DATE", "The result is outside the supported years (1 to 9999).");
    throw e;
  }
  const rw = wall(r);
  const parts = keys.filter((k) => v[k]).map((k) => `${v[k]} ${k}`);
  return {
    answer: stamp(r, !!(start.sec % 60 || v.seconds)),
    start: stampNaive(start),
    operation: sign < 0 ? "subtract" : "add",
    amount: parts.join(", "),
    zone: zname,
    weekday: wd(ymdOf(rw)),
    dayOfYear: dayOfYear(ymdOf(rw)),
    isoWeek: isoWeekLabel(ymdOf(rw)),
    offset: "UTC" + offStr(r.off),
  };
}

const keyOf = (d: Ymd) => toOrdinal(d);

export function workingDaysCalculator(o: Options): ReportData {
  const wk = WEEKENDS[choice(o, "weekend", Object.keys(WEEKENDS), "sat-sun")];
  const hol = new Set(dateLines(optStr(o, "holidays", "") ?? "").map(keyOf));
  const isOff = (d: Ymd) => wk.includes(weekday(d)) || hol.has(keyOf(d));
  const start = parseDate(optStr(o, "startDate", "") ?? "", "the start date");
  const add = intOpt(o, "addWorkingDays", "working days to add", 0, -50_000, 50_000) || 0;
  if (add) {
    const step = add > 0 ? 1 : -1;
    let cur = start;
    let left = Math.abs(add);
    let walked = 0;
    while (left) {
      walked += 1;
      const next = keyOf(cur) + step;
      if (walked > MAX_SPAN_DAYS * 2 || next < 1 || next > 3652059)
        throw E("INVALID_RANGE", "That many working days goes too far; please use a smaller number.");
      cur = addDays(cur, step);
      if (!isOff(cur)) left -= 1;
    }
    return {
      answer: `${isoYmd(cur)} (${wd(cur)})`,
      startDate: isoYmd(start),
      workingDaysAdded: add,
      resultDate: isoYmd(cur),
      resultWeekday: wd(cur),
      calendarDaysBetween: Math.abs(diffDays(cur, start)),
      holidaysUsed: hol.size,
    };
  }
  const end = parseDate(optStr(o, "endDate", "") ?? "", "the end date");
  if (diffDays(end, start) < 0) throw E("INVALID_RANGE", "The end date must be on or after the start date.");
  const span = diffDays(end, start) + 1;
  if (span > MAX_SPAN_DAYS) throw E("INVALID_RANGE", "Please use a range of 100 years or less.");
  const inclusive = optBool(o, "includeEnd", true);
  const days = Array.from({ length: inclusive ? span : span - 1 }, (_, i) => addDays(start, i));
  const weekendN = days.filter((d) => wk.includes(weekday(d))).length;
  const holN = days.filter((d) => hol.has(keyOf(d)) && !wk.includes(weekday(d))).length;
  const work = days.filter((d) => !isOff(d)).length;
  return {
    answer: `${work} working days`,
    startDate: isoYmd(start),
    endDate: isoYmd(end),
    workingDays: work,
    calendarDays: days.length,
    weekendDays: weekendN,
    holidaysOnWorkdays: holN,
    holidaysEntered: hol.size,
    weeks: wk.length < 7 ? pyRound(work / (7 - wk.length), 1) : 0,
  };
}

export function countdownTargetCalculator(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC");
  const [target] = localize(parseDt(optStr(o, "target", "") ?? "", "the target date and time", [0, 0, 0]), ztz);
  const nowraw = (optStr(o, "now", "") ?? "").trim();
  const now = nowraw ? localize(parseDt(nowraw, "the current date and time"), ztz)[0] : toZone(nowUtc(), ztz);
  const secs = Math.trunc(totalSeconds(target.epoch - now.epoch, target.us - now.us));
  const past = secs < 0;
  const s = Math.abs(secs);
  const days = Math.floor(s / 86400);
  let rem = s % 86400;
  const hours = Math.floor(rem / 3600);
  rem %= 3600;
  const [minutes, seconds] = [Math.floor(rem / 60), rem % 60];
  return {
    answer: `${days} days, ${hours} hours, ${minutes} minutes ` + (past ? "since the target" : "to go"),
    target: stamp(target),
    zone: zname,
    now: stamp(now),
    alreadyPassed: past,
    days,
    hours,
    minutes,
    seconds,
    totalHours: Math.floor(s / 3600),
    totalMinutes: Math.floor(s / 60),
    totalSeconds: s,
    weeks: pyRound(s / 604800, 2),
    targetWeekday: wd(ymdOf(wall(target))),
  };
}

function anchorSeries(start: Ymd, freq: string, n: number): Ymd[] {
  const out: Ymd[] = [];
  for (let i = 0; i < n; i++) {
    if (freq === "daily") out.push(addDays(start, i));
    else if (freq === "weekly") out.push(addDays(start, 7 * i));
    else if (freq === "biweekly") out.push(addDays(start, 14 * i));
    else if (freq === "monthly") out.push(addMonths(start, i));
    else if (freq === "quarterly") out.push(addMonths(start, 3 * i));
    else out.push(addMonths(start, 12 * i));
  }
  return out;
}

function shift(d: Ymd, rule: string): Ymd {
  const w = weekday(d);
  if (w < 5 || rule === "keep") return d;
  if (rule === "previous") return addDays(d, -(w - 4));
  return addDays(d, 7 - w);
}

const tryDates = <T>(fn: () => T, msg: string): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ClientToolError && e.code === "INVALID_DATE") throw E("INVALID_DATE", msg);
    throw e;
  }
};

export function recurringDatesGenerator(o: Options): ReportData {
  const start = parseDate(optStr(o, "startDate", "") ?? "", "the start date");
  const freq = choice(o, "frequency", ["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"], "weekly");
  const count = intOpt(o, "count", "how many dates", 12, 1, MAX_DATES) as number;
  const endraw = (optStr(o, "endDate", "") ?? "").trim();
  const end = endraw ? parseDate(endraw, "the end date") : null;
  if (end && diffDays(end, start) < 0) throw E("INVALID_RANGE", "The end date must be on or after the start date.");
  const rule = choice(o, "weekendRule", ["keep", "previous", "next"], "keep");
  const series = tryDates(() => anchorSeries(start, freq, count), "The dates run past year 9999.");
  const rows: ReportData[] = [];
  for (const [i, d] of series.entries()) {
    if (end && diffDays(d, end) > 0) break;
    const e = shift(d, rule);
    rows.push({
      no: i + 1,
      date: isoYmd(e),
      weekday: wd(e),
      week: isoWeekLabel(e),
      ...(keyOf(e) !== keyOf(d) ? { movedFrom: isoYmd(d) } : {}),
    });
  }
  if (!rows.length) throw E("INVALID_RANGE", "No dates fall before the end date.");
  return {
    answer: `${rows.length} dates, from ${rows[0].date} to ${rows[rows.length - 1].date}`,
    frequency: freq,
    total: rows.length,
    firstDate: rows[0].date,
    lastDate: rows[rows.length - 1].date,
    dates: rows,
  };
}

function semi(first: Ymd, n: number): Ymd[] {
  const out: Ymd[] = [];
  let [y, m] = [first.y, first.m];
  for (let i = 0; i < n + 4; i++) {
    out.push({ y, m, d: 15 }, { y, m, d: [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] });
    m += 1;
    if (m === 13) [y, m] = [y + 1, 1];
    if (y > 9999) break;
  }
  return out;
}

export function payPeriodScheduleGenerator(o: Options): ReportData {
  const first = parseDate(optStr(o, "firstPayDate", "") ?? "", "the first pay date");
  const freq = choice(o, "frequency", ["weekly", "biweekly", "semi-monthly", "monthly"], "biweekly");
  const n = intOpt(o, "periods", "how many pay dates", 26, 1, MAX_DATES) as number;
  const rule = choice(o, "weekendRule", ["keep", "previous", "next"], "previous");
  const lag = intOpt(o, "payLagDays", "days between period end and pay day", 0, 0, 60) || 0;
  const base = tryDates(() => {
    if (freq === "semi-monthly") {
      const allp = semi(addDays(first, -45), n + 8);
      const idx = allp.findIndex((d) => diffDays(d, first) >= 0);
      if (idx < 0) throw E("INVALID_DATE", "");
      return allp.slice(idx - 1, idx + n);
    }
    if (freq === "monthly") return Array.from({ length: n + 1 }, (_, i) => addMonths(first, i - 1));
    const step = freq === "weekly" ? 1 : 2;
    return Array.from({ length: n + 1 }, (_, i) => addDays(first, 7 * step * (i - 1)));
  }, "The schedule runs outside the supported years (1 to 9999).");
  const rows: ReportData[] = [];
  for (let i = 1; i < base.length; i++) {
    const pay = shift(base[i], rule);
    const end = addDays(base[i], -lag);
    const begin = addDays(base[i - 1], -lag + 1);
    rows.push({
      period: i,
      periodStart: isoYmd(begin),
      periodEnd: isoYmd(end),
      payDate: isoYmd(pay),
      weekday: wd(pay),
      ...(keyOf(pay) !== keyOf(base[i]) ? { movedFrom: isoYmd(base[i]) } : {}),
    });
  }
  const perYear = { weekly: 52, biweekly: 26, "semi-monthly": 24, monthly: 12 }[freq];
  return {
    answer: `${rows.length} pay dates, ${rows[0].payDate} to ${rows[rows.length - 1].payDate}`,
    frequency: freq,
    payDatesPerYear: perYear,
    total: rows.length,
    firstPayDate: rows[0].payDate,
    lastPayDate: rows[rows.length - 1].payDate,
    schedule: rows,
  };
}

export function weekNumberCalculator(o: Options): ReportData {
  const raw = (optStr(o, "date", "") ?? "").trim();
  const wnraw = o.weekNumber;
  if (!raw && wnraw !== undefined && wnraw !== null && wnraw !== "") {
    const year = yearIn(o, "year", "the year");
    const wn = intOpt(o, "weekNumber", "the week number", null, 1, 53, true) as number;
    const mon = fromIsoCalendar(year, wn, 1);
    if (!mon) throw E("INVALID_RANGE", `Year ${year} does not have an ISO week ${wn}.`);
    const sun = addDays(mon, 6);
    return {
      answer: `Week ${wn} of ${year} runs ${isoYmd(mon)} to ${isoYmd(sun)}`,
      isoYear: year,
      isoWeek: wn,
      weekStarts: isoYmd(mon),
      weekEnds: isoYmd(sun),
      startsOn: "Monday",
    };
  }
  const d = parseDate(raw, "the date");
  const [iy, iw, idow] = isoCalendar(d);
  const mon = addDays(d, -weekday(d));
  const jan1 = { y: d.y, m: 1, d: 1 };
  const us = Math.floor((dayOfYear(d) + ((weekday(jan1) + 1) % 7) - 1) / 7) + 1;
  const total = isLeap(d.y) ? 366 : 365;
  return {
    answer: `Week ${iw} of ${iy} (ISO)`,
    date: isoYmd(d),
    weekday: wd(d),
    isoWeek: iw,
    isoYear: iy,
    isoLabel: `${iy}-W${pad(iw)}-${idow}`,
    usWeek: us,
    weeksInIsoYear: isoCalendar({ y: iy, m: 12, d: 28 })[1],
    dayOfYear: dayOfYear(d),
    daysLeftInYear: total - dayOfYear(d),
    weekStarts: isoYmd(mon),
    weekEnds: isoYmd(addDays(mon, 6)),
    quarter: Math.floor((d.m - 1) / 3) + 1,
  };
}

export function quarterFiscalYearCalculator(o: Options): ReportData {
  const d = parseDate(optStr(o, "date", "") ?? "", "the date");
  const fm = intOpt(o, "fiscalStartMonth", "the fiscal year start month", 1, 1, 12) || 1;
  const naming = choice(o, "naming", ["end", "start"], "end");
  const shifted = (((d.m - fm) % 12) + 12) % 12;
  const fq = Math.floor(shifted / 3) + 1;
  const startYear = d.m >= fm ? d.y : d.y - 1;
  let fy = naming === "start" || fm === 1 ? startYear : startYear + 1;
  if (fm === 1) fy = d.y;
  const rows: ReportData[] = [];
  let cur: [Ymd, Ymd] | null = null;
  for (let q = 0; q < 4; q++) {
    const sm = addMonths({ y: startYear, m: fm, d: 1 }, 3 * q);
    let em: Ymd;
    try {
      em = addDays(addMonths(sm, 3), -1);
    } catch {
      em = { y: 9999, m: 12, d: 31 };
    }
    rows.push({
      fiscalQuarter: `Q${q + 1}`,
      starts: isoYmd(sm),
      ends: isoYmd(em),
      months: `${MONTHS[sm.m - 1].slice(0, 3)}-${MONTHS[em.m - 1].slice(0, 3)}`,
    });
    if (diffDays(d, sm) >= 0 && diffDays(em, d) >= 0) cur = [sm, em];
  }
  const [csm, cem] = cur ?? [d, d];
  return {
    answer: `FY${fy} Q${fq}`,
    date: isoYmd(d),
    fiscalYear: fy,
    fiscalQuarter: fq,
    fiscalYearStarts: rows[0].starts,
    fiscalYearEnds: rows[3].ends,
    calendarQuarter: Math.floor((d.m - 1) / 3) + 1,
    calendarYear: d.y,
    quarterStarts: isoYmd(csm),
    quarterEnds: isoYmd(cem),
    daysIntoQuarter: diffDays(d, csm) + 1,
    daysLeftInQuarter: diffDays(cem, d),
    quarters: rows,
  };
}

export { naiveOf };
