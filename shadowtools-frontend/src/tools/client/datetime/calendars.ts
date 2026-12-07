/* Date & Time Tools - calendars, leap years and astronomy (8), ported from time_calendars.py. */
import { ClientToolError, choice, optStr, type Options, type ReportData } from "../shared/report";
import { D, dec, plain } from "../shared/decimal";
import { addDays, dayOfYear, daysInMonth, diffDays, isLeap, today, weekday, type Ymd } from "../shared/dates";
import { pyMod, pyRound, timedeltaOf, totalSeconds } from "../shared/py";
import { UTC, atZone, epochOfNaive, hm, isoDate, naiveOf, nowUtc, stampNaive, toZone, tzIn, wall, ymdOf, type Aware } from "../shared/tz";
import { MAX_DATES, MONTHS, WEEKDAYS, intOpt, isoCalendar, isoWeekLabel, isoYmd, parseDate, parseDt, yearIn } from "./common";

const E = (code: string, msg: string) => new ClientToolError(code, msg);

export function leapYearChecker(o: Options): ReportData {
  const y = yearIn(o, "year", "the year");
  const endraw = o.toYear;
  const leap = isLeap(y);
  const why = y % 400 === 0 ? "divisible by 400" : y % 4 === 0 && y % 100 ? "divisible by 4 but not by 100" : y % 100 === 0 ? "divisible by 100 but not by 400, so it is NOT a leap year" : "not divisible by 4";
  let prev: number | null = null;
  for (let k = y - 1; k > 0; k--) if (isLeap(k)) { prev = k; break; }
  let nxt: number | null = null;
  for (let k = y + 1; k < 10000; k++) if (isLeap(k)) { nxt = k; break; }
  const out: ReportData = {
    answer: `${y} is ${leap ? "a leap year" : "not a leap year"}`, year: y, isLeapYear: leap, reason: why, daysInYear: leap ? 366 : 365, februaryDays: leap ? 29 : 28,
    previousLeapYear: prev, nextLeapYear: nxt,
  };
  if (endraw !== undefined && endraw !== null && endraw !== "") {
    const e = intOpt(o, "toYear", "the last year", null, 1, 9999, true) as number;
    if (e < y) throw E("INVALID_RANGE", "The last year must be the same as or after the first year.");
    if (e - y + 1 > 2000) throw E("INVALID_RANGE", "Please check at most 2000 years at a time.");
    const ls: number[] = [];
    for (let k = y; k <= e; k++) if (isLeap(k)) ls.push(k);
    out.leapYearsInRange = ls.length;
    out.leapYears = ls.slice(0, MAX_DATES).map((k) => ({ year: k, feb29Weekday: WEEKDAYS[weekday({ y: k, m: 2, d: 29 })] }));
  }
  return out;
}

/** `calendar.Calendar(firstweekday).monthdayscalendar(y, m)`: weeks of 7 day numbers (0 outside the month). */
function monthDays(y: number, m: number, firstWeekday: number): number[][] {
  const n = daysInMonth(y, m);
  const lead = (weekday({ y, m, d: 1 }) - firstWeekday + 7) % 7;
  const cells = [...Array(lead).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

const countWeekdays = (y: number, m: number) => Array.from({ length: daysInMonth(y, m) }, (_, i) => weekday({ y, m, d: i + 1 })).filter((w) => w < 5).length;

export function monthlyCalendarGenerator(o: Options): ReportData {
  const y = yearIn(o, "year", "the year");
  const m = intOpt(o, "month", "the month", null, 1, 12, true) as number;
  const sun = choice(o, "weekStart", ["monday", "sunday"], "monday") === "sunday";
  const heads = sun ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const rows = monthDays(y, m, sun ? 6 : 0).map((w) => {
    const first = w.find((d) => d);
    const r: ReportData = { week: first ? isoWeekLabel({ y, m, d: first }) : "" };
    heads.forEach((h, i) => (r[h] = w[i] ? w[i] : ""));
    return r;
  });
  const n = daysInMonth(y, m);
  const wd = countWeekdays(y, m);
  return {
    answer: `${MONTHS[m - 1]} ${y}`, year: y, month: MONTHS[m - 1], daysInMonth: n, firstDayIs: WEEKDAYS[weekday({ y, m, d: 1 })], lastDayIs: WEEKDAYS[weekday({ y, m, d: n })],
    weekdays: wd, weekendDays: n - wd, weeksShown: rows.length, calendar: rows,
  };
}

export function yearlyCalendarGenerator(o: Options): ReportData {
  const y = yearIn(o, "year", "the year");
  let total = 0;
  const rows = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const n = daysInMonth(y, m);
    const wd = countWeekdays(y, m);
    total += wd;
    const [a, b] = [{ y, m, d: 1 }, { y, m, d: n }];
    return {
      month: MONTHS[m - 1], days: n, firstDay: WEEKDAYS[weekday(a)], lastDay: WEEKDAYS[weekday(b)], weekdays: wd, weekendDays: n - wd,
      isoWeeks: `${isoWeekLabel(a)} to ${isoWeekLabel(b)}`, quarter: `Q${Math.floor((m - 1) / 3) + 1}`,
    };
  });
  const leap = isLeap(y);
  return {
    answer: `${y}: ${leap ? 366 : 365} days, ${total} weekdays`, year: y, isLeapYear: leap, daysInYear: leap ? 366 : 365, firstDayOfYear: WEEKDAYS[weekday({ y, m: 1, d: 1 })],
    lastDayOfYear: WEEKDAYS[weekday({ y, m: 12, d: 31 })], weekdays: total, weekendDays: (leap ? 366 : 365) - total, isoWeeksInYear: isoCalendar({ y, m: 12, d: 28 })[1], months: rows,
  };
}

export function dayOfWeekFinder(o: Options): ReportData {
  const raw = (optStr(o, "date", "") ?? "").trim();
  let d: Ymd;
  if (raw) d = parseDate(raw, "the date");
  else {
    const y = yearIn(o, "year", "the year");
    const m = intOpt(o, "month", "the month", null, 1, 12, true) as number;
    const wk = choice(o, "weekday", WEEKDAYS.map((w) => w.toLowerCase()), "friday");
    const nth = choice(o, "nth", ["1", "2", "3", "4", "5", "last"], "1");
    const idx = WEEKDAYS.map((w) => w.toLowerCase()).indexOf(wk);
    const days = Array.from({ length: daysInMonth(y, m) }, (_, i) => ({ y, m, d: i + 1 })).filter((x) => weekday(x) === idx);
    if (nth === "last") d = days[days.length - 1];
    else if (Number(nth) > days.length) throw E("INVALID_RANGE", `${MONTHS[m - 1]} ${y} has only ${days.length} ${WEEKDAYS[idx]}s.`);
    else d = days[Number(nth) - 1];
  }
  const delta = diffDays(d, today());
  return {
    answer: `${WEEKDAYS[weekday(d)]}, ${d.d} ${MONTHS[d.m - 1]} ${d.y}`, date: isoYmd(d), weekday: WEEKDAYS[weekday(d)], isWeekend: weekday(d) >= 5,
    dayOfYear: dayOfYear(d), isoWeek: isoWeekLabel(d), quarter: Math.floor((d.m - 1) / 3) + 1, isLeapYear: isLeap(d.y),
    daysFromToday: delta, relativeToToday: delta === 0 ? "today" : delta > 0 ? `${delta} days from now` : `${-delta} days ago`,
  };
}

// ------------------------------------------------------------------------------------------------- moon phase
const SYNODIC = 29.530588853;
const NEW_MOON_2000 = epochOfNaive(naiveOf({ y: 2000, m: 1, d: 6 }, 18, 14));
const PHASES: [number, string][] = [[1.845, "New Moon"], [7.38, "Waxing Crescent"], [9.23, "First Quarter"], [12.91, "Waxing Gibbous"], [16.61, "Full Moon"], [20.30, "Waning Gibbous"], [22.15, "Last Quarter"], [27.68, "Waning Crescent"], [29.54, "New Moon"]];

/** a + timedelta(<unit>=x) for a float x (factor = microseconds per unit). */
function plusUnits(a: Aware, x: number, factor: number): Aware {
  const [s, us] = timedeltaOf(x, factor);
  let u = a.us + us;
  let e = a.epoch + s;
  if (u >= 1e6) [e, u] = [e + 1, u - 1e6];
  return atZone(e, u, a.zone);
}
const plusDays = (a: Aware, days: number) => plusUnits(a, days, 86400e6);
const plusMinutes = (a: Aware, minutes: number) => plusUnits(a, minutes, 60e6);
const diffSec = (a: Aware, b: Aware) => totalSeconds(a.epoch - b.epoch, a.us - b.us);

export function moonPhaseCalculator(o: Options): ReportData {
  const raw = (optStr(o, "date", "") ?? "").trim();
  const a = raw ? atZone(epochOfNaive(parseDt(raw, "the date", [12, 0, 0])), 0, UTC) : nowUtc();
  const age = pyMod(totalSeconds(a.epoch - NEW_MOON_2000, a.us) / 86400, SYNODIC);
  const illum = (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2;
  const name = PHASES.find(([lim]) => age < lim)![1];
  let nf: Aware;
  let nn: Aware;
  try {
    nf = plusDays(a, pyMod(SYNODIC / 2 - age, SYNODIC));
    nn = plusDays(a, pyMod(SYNODIC - age, SYNODIC));
  } catch {
    throw E("INVALID_DATE", "That date is too close to the supported limit (year 9999).");
  }
  return {
    answer: `${name}, about ${pyRound(illum * 100)}% lit`, date: stampNaive(wall(a)) + " UTC", phase: name, illuminationPercent: pyRound(illum * 100, 1), moonAgeDays: pyRound(age, 1),
    waxing: age < SYNODIC / 2, nextFullMoon: isoDate(wall(nf)), nextNewMoon: isoDate(wall(nn)), daysToFullMoon: pyRound(diffSec(nf, a) / 86400, 1),
    daysToNewMoon: pyRound(diffSec(nn, a) / 86400, 1), accuracy: "Average-orbit estimate, usually within a day of the real phase.",
  };
}

// ------------------------------------------------------------------------------------------------- sunrise / sunset (NOAA)
const rad = (x: number) => (x * Math.PI) / 180;
const deg = (x: number) => (x * 180) / Math.PI;

function sunEvents(day: Ymd, lat: number, lon: number): [Aware | null, Aware, Aware | null, string] {
  const jd = epochOfNaive(naiveOf(day)) / 86400 + 2440587.5;
  const t = (jd + 0.5 - 2451545.0) / 36525.0;
  const l0 = pyMod(280.46646 + t * (36000.76983 + t * 0.0003032), 360);
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const mr = rad(m);
  const c = Math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * mr) * (0.019993 - 0.000101 * t) + Math.sin(3 * mr) * 0.000289;
  const trueLong = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const lam = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqt = 4 * deg(y * Math.sin(2 * rad(l0)) - 2 * e * Math.sin(mr) + 4 * e * y * Math.sin(mr) * Math.cos(2 * rad(l0)) - 0.5 * y * y * Math.sin(4 * rad(l0)) - 1.25 * e * e * Math.sin(2 * mr));
  const noonMin = 720 - 4 * lon - eqt;
  const base = atZone(epochOfNaive(naiveOf(day)), 0, UTC);
  const noon = plusMinutes(base, noonMin);
  const cosha = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(rad(decl))) - Math.tan(rad(lat)) * Math.tan(rad(decl));
  if (cosha > 1) return [null, noon, null, "polar-night"];
  if (cosha < -1) return [null, noon, null, "midnight-sun"];
  const ha = deg(Math.acos(cosha));
  return [plusMinutes(base, noonMin - 4 * ha), noon, plusMinutes(base, noonMin + 4 * ha), "normal"];
}

export function sunriseSunsetCalculator(o: Options): ReportData {
  const day = parseDate(optStr(o, "date", "") ?? "", "the date");
  const lat = dec(o, "latitude", { label: "the latitude", required: true })!;
  const lon = dec(o, "longitude", { label: "the longitude", required: true })!;
  if (lat.lt(-90) || lat.gt(90) || lon.lt(-180) || lon.gt(180)) {
    throw E("INVALID_COORDINATES", "Latitude must be between -90 and 90, and longitude between -180 and 180 (east is positive).");
  }
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC");
  const [flat, flon] = [lat.toNumber(), lon.toNumber()];
  let best: ReturnType<typeof sunEvents> | null = null;
  for (const s of [-1, 0, 1]) {
    let ev: ReturnType<typeof sunEvents>;
    try {
      ev = sunEvents(addDays(day, s), flat, flon);
    } catch {
      continue;
    }
    if (diffDays(ymdOf(wall(toZone(ev[1], ztz))), day) === 0) {
      best = ev;
      break;
    }
  }
  if (!best) best = sunEvents(day, flat, flon);
  const [r, n, s, state] = best;
  const out: ReportData = { date: isoYmd(day), zone: zname, latitude: flat, longitude: flon, solarNoon: hm(wall(toZone(n, ztz))) };
  if (state === "normal") {
    const [rl, sl] = [wall(toZone(r!, ztz)), wall(toZone(s!, ztz))];
    const length = Math.trunc(diffSec(s!, r!));
    Object.assign(out, {
      answer: `Sunrise ${hm(rl)}, sunset ${hm(sl)} (${zname})`, sunrise: hm(rl), sunset: hm(sl), dayLength: `${Math.floor(length / 3600)}h ${Math.floor((length % 3600) / 60)}m`,
      dayLengthMinutes: Math.floor(length / 60), sunState: "The sun rises and sets",
    });
  } else {
    const ms = state === "midnight-sun";
    Object.assign(out, {
      answer: ms ? "The sun stays up all day (midnight sun)" : "The sun does not rise today (polar night)", sunrise: "none", sunset: "none",
      dayLength: ms ? "24h 0m" : "0h 0m", dayLengthMinutes: ms ? 1440 : 0, sunState: ms ? "Midnight sun" : "Polar night",
    });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- roman numerals
const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
const ROMAN_RE = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

export function toRoman(n: number): string {
  let out = "";
  for (const [v, s] of ROMAN) while (n >= v) [out, n] = [out + s, n - v];
  return out;
}

export function fromRoman(s: string): number {
  if (!s || !ROMAN_RE.test(s)) throw E("INVALID_ROMAN", `'${s.slice(0, 30)}' is not a valid Roman numeral (use I V X L C D M, for example MMXXVI).`);
  let n = 0;
  for (const [v, sym] of ROMAN) while (s.startsWith(sym)) [n, s] = [n + v, s.slice(sym.length)];
  return n;
}

export function romanNumeralDateConverter(o: Options): ReportData {
  const raw = (optStr(o, "value", "") ?? "").trim();
  if (!raw) throw E("MISSING_OPTION", "Please enter a date (2026-12-04), a number (2026) or a Roman numeral (MMXXVI).");
  if (raw.length > 30) throw E("INVALID_ROMAN", "That value is too long.");
  const up = raw.toUpperCase().replace(/ /g, "");
  if (/^\d{1,4}-\d{1,2}-\d{1,2}$/.test(raw)) {
    const d = parseDate(raw, "the date");
    if (d.y > 3999) throw E("INVALID_RANGE", "Roman numerals only go up to 3999 (MMMCMXCIX).");
    const [mo, dd, yy] = [toRoman(d.m), toRoman(d.d), toRoman(d.y)];
    return { answer: `${dd}.${mo}.${yy}`, date: isoYmd(d), romanDate: `${dd}.${mo}.${yy}`, romanDateDashed: `${dd}-${mo}-${yy}`, romanDay: dd, romanMonth: mo, romanYear: yy, weekday: WEEKDAYS[weekday(d)] };
  }
  if (/^\d{1,5}$/.test(raw)) {
    const n = Number(raw);
    if (n < 1 || n > 3999) throw E("INVALID_RANGE", "Roman numerals cover 1 to 3999.");
    return { answer: toRoman(n), number: n, roman: toRoman(n), lowercase: toRoman(n).toLowerCase() };
  }
  if (/^[IVXLCDM]+$/.test(up)) {
    const n = fromRoman(up);
    return { answer: String(n), roman: up, number: n };
  }
  if (/^[IVXLCDM]+[.\-/][IVXLCDM]+[.\-/][IVXLCDM]+$/.test(up)) {
    const [a, b, c] = up.split(/[.\-/]/);
    const [dd, mo, yy] = [fromRoman(a), fromRoman(b), fromRoman(c)];
    const d = parseDate(`${String(yy).padStart(4, "0")}-${mo}-${dd}`, "the date");
    return { answer: isoYmd(d), romanDate: up, date: isoYmd(d), weekday: WEEKDAYS[weekday(d)] };
  }
  throw E("INVALID_ROMAN", `'${raw.slice(0, 30)}' is not a date, a number or a Roman numeral.`);
}

// ------------------------------------------------------------------------------------------------- time units
const UNITS: [string, string][] = [
  ["millisecond", "0.001"], ["second", "1"], ["minute", "60"], ["hour", "3600"], ["day", "86400"], ["week", "604800"], ["fortnight", "1209600"], ["month", "2629746"],
  ["year", "31556952"], ["decade", "315569520"], ["century", "3155695200"],
];
const UNIT = Object.fromEntries(UNITS.map(([k, v]) => [k, new D(v)]));

export function timeUnitConverter(o: Options): ReportData {
  const v = dec(o, "value", { label: "the amount of time", required: true, nonneg: true, cap: "1e15" })!;
  const src = choice(o, "from", UNITS.map(([k]) => k), "hour");
  const dst = choice(o, "to", UNITS.map(([k]) => k), "minute");
  const secs = v.mul(UNIT[src]);
  const conv = secs.div(UNIT[dst]);
  return {
    answer: `${plain(v, 8)} ${src}${v.eq(1) ? "" : "s"} = ${plain(conv, 8)} ${dst}${conv.eq(1) ? "" : "s"}`, from: src, to: dst, converted: plain(conv, 8),
    note: "A month is 30.44 days and a year is 365.2425 days (the Gregorian average).", allUnits: UNITS.map(([u]) => ({ unit: u + "s", value: plain(secs.div(UNIT[u]), 8) })),
  };
}
