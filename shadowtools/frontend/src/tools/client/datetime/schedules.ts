/* Date & Time Tools - date math, working days and schedules (7), ported from time_schedules.py. */
import { ClientToolError, choice, optBool, optStr, type Options, type ReportData } from "../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { addDays, dayOfYear, diffDays, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { pyRound, totalSeconds } from "../shared/py";
import { UTC, addSeconds, localize, naiveOf, nowUtc, offStr, stamp, stampNaive, toZone, tzIn, wall, ymdOf, type Aware } from "../shared/tz";
import { addMonths, dateLines, intOpt, isoWeekLabel, isoYmd, kh, parseDate, parseDt, unitName, weekdayName } from "./common";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const MAX_SPAN_DAYS = 36600;
const WEEKENDS: Record<string, number[]> = { "sat-sun": [5, 6], "fri-sat": [4, 5], "sun-only": [6], none: [] };
const wd = (d: Ymd) => weekdayName(weekday(d));

export function addSubtractTimeCalculator(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC");
  const start = parseDt(optStr(o, "start", "") ?? "", "the start date", [0, 0, 0]);
  const sign = (optStr(o, "operation", "add") || "add") === "subtract" ? -1 : 1;
  const keys = ["years", "months", "weeks", "days", "hours", "minutes", "seconds"] as const;
  const v = Object.fromEntries(keys.map((k) => [k, intOpt(o, k, k, 0, 0, 1_000_000) || 0])) as Record<(typeof keys)[number], number>;
  if (!keys.some((k) => v[k])) {
    throw E("MISSING_OPTION", runtimeT("engineErrors.datetime.enterAnAmountToAdd"));
  }
  const d = addMonths(ymdOf(start), sign * (v.years * 12 + v.months));
  let r: Aware;
  try {
    const w = addSeconds({ ...start, ord: toOrdinal(d) }, sign * (v.weeks * 7 + v.days) * 86400);
    const a = localize(w, ztz)[0];
    r = toZone({ ...toZone(a, UTC), epoch: a.epoch + sign * (v.hours * 3600 + v.minutes * 60 + v.seconds) }, ztz);
  } catch (e) {
    if (e instanceof ClientToolError && e.code === "INVALID_DATE")
      throw E("INVALID_DATE", runtimeT("engineErrors.datetime.resultOutsideSupportedYears"));
    throw e;
  }
  const rw = wall(r);
  const parts = keys.filter((k) => v[k]).map((k) => `${v[k]} ${unitName(k)}`);
  return {
    answer: stamp(r, !!(start.sec % 60 || v.seconds)),
    start: stampNaive(start),
    operation: sign < 0 ? kh("subtract", "ដក") : kh("add", "បូក"),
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
        throw E("INVALID_RANGE", runtimeT("engineErrors.datetime.tooManyWorkingDays"));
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
  if (diffDays(end, start) < 0) throw E("INVALID_RANGE", runtimeT("engineErrors.datetime.endBeforeStart"));
  const span = diffDays(end, start) + 1;
  if (span > MAX_SPAN_DAYS) throw E("INVALID_RANGE", runtimeT("engineErrors.datetime.rangeAtMost100Years"));
  const inclusive = optBool(o, "includeEnd", true);
  const days = Array.from({ length: inclusive ? span : span - 1 }, (_, i) => addDays(start, i));
  const weekendN = days.filter((d) => wk.includes(weekday(d))).length;
  const holN = days.filter((d) => hol.has(keyOf(d)) && !wk.includes(weekday(d))).length;
  const work = days.filter((d) => !isOff(d)).length;
  return {
    answer: kh(`${work} working days`, `${work} ថ្ងៃធ្វើការ`),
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
    answer: kh(
      `${days} days, ${hours} hours, ${minutes} minutes ` + (past ? "since the target" : "to go"),
      `${days} ថ្ងៃ ${hours} ម៉ោង ${minutes} នាទី ` + (past ? "ក្រោយកាលបរិច្ឆេទគោលដៅ" : "ទៀត"),
    ),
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

export { naiveOf };
