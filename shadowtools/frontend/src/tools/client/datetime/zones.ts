/* Date & Time Tools with time zones, ported from time_zones.py and time_converters.py (zone tools, epoch batch). */
import { ClientToolError, choice, noFiles, optStr, type Options, type ReportData } from "../shared/report";
import { weekday } from "../shared/dates";
import { pyRound, secondsToSecUs, totalSeconds } from "../shared/py";
import {
  UTC,
  addSeconds,
  atZone,
  compareNaive,
  dstOf,
  epochOfNaive,
  hm,
  isoDate,
  isoSeconds,
  localize,
  naiveFromEpoch,
  naiveOf,
  nowUtc,
  offStr,
  stamp,
  stampNaive,
  toZone,
  tzIn,
  tzname,
  utcZ,
  wall,
  withFixed,
  ymdOf,
  type Aware,
  type Naive,
  type Zone,
} from "../shared/tz";
import { MONTHS, WEEKDAYS, intOpt, parseDate, parseDt, parseTime, yearIn, zonesIn, type Time } from "./common";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const pad = (n: number) => String(n).padStart(2, "0");
const dayDiff = (a: Naive, b: Naive) => a.ord - b.ord;
const wdOf = (n: Naive) => WEEKDAYS[weekday(ymdOf(n))];

function nowNaiveMinute(): Naive {
  const u = wall(nowUtc());
  return { ord: u.ord, sec: u.sec - (u.sec % 60), us: 0 };
}

/** now in `zone` with seconds and microseconds cleared (Python `.replace(second=0, microsecond=0)`). */
function nowInZoneMinute(zone: Zone): Aware {
  const a = toZone(nowUtc(), zone);
  const w = wall(a);
  const s = w.sec % 60;
  return { ...a, epoch: a.epoch - s, us: 0 };
}

export function timezoneConverter(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "fromZone", "") ?? "", "time zone you are converting from");
  const targets = zonesIn(optStr(o, "toZones", "") ?? "", "time zones to convert to");
  const raw = (optStr(o, "dateTime", "") ?? "").trim();
  const naive = raw ? parseDt(raw, "the date and time", [12, 0, 0]) : nowNaiveMinute();
  const [a, twice] = localize(naive, ztz, optStr(o, "ambiguous", "earlier") || "earlier");
  const rows = targets.map(([name, tz]) => {
    const b = toZone(a, tz);
    const shift = dayDiff(wall(b), naive);
    return {
      zone: name,
      localTime: stamp(b),
      offset: "UTC" + offStr(b.off),
      abbreviation: tzname(b),
      dayShift:
        shift === 0 ? "same day" : shift === 1 ? "next day" : shift === -1 ? "previous day" : `${shift >= 0 ? "+" : ""}${shift} days`,
    };
  });
  const out: ReportData = {
    answer: `${stamp(a)} in ${zname} is ${rows[0].localTime} in ${rows[0].zone}`,
    from: zname,
    fromTime: stamp(a),
    fromOffset: "UTC" + offStr(a.off),
    utc: stamp(toZone(a, UTC)),
    happensTwice: twice,
    conversions: rows,
  };
  if (twice)
    out.note =
      "This clock time happens twice because the clocks go back; the earlier one was used (set 'Repeated hour' to later to use the second).";
  return out;
}

export function worldClockMeetingPlanner(o: Options): ReportData {
  const zs = zonesIn(optStr(o, "zones", "") ?? "", "time zones", 2);
  const day = parseDate(optStr(o, "date", "") ?? "", "the meeting date");
  const ws = parseTime(optStr(o, "workStart", "09:00") || "09:00", "the work start");
  const we = parseTime(optStr(o, "workEnd", "17:00") || "17:00", "the work end");
  const length = intOpt(o, "durationMinutes", "the meeting length", 60, 15, 480) as number;
  const hmv = (t: Time) => t[0] * 60 + t[1];
  if (hmv(ws) >= hmv(we)) throw E("INVALID_RANGE", "The work day must end after it starts (use the same-day 24-hour clock).");
  const [firstName, firstTz] = zs[0];
  const slots: ReportData[] = [];
  let best = 0;
  for (let step = 0; step < 48; step++) {
    const naive = addSeconds(naiveOf(day), 1800 * step);
    let a: Aware;
    try {
      a = localize(naive, firstTz)[0];
    } catch (e) {
      if (e instanceof ClientToolError) continue;
      throw e;
    }
    const end: Aware = { ...a, epoch: a.epoch + length * 60 };
    let ok = true;
    const parts: string[] = [];
    for (const [name, tz] of zs) {
      const s = wall(toZone(a, tz));
      const e = wall(toZone(end, tz));
      const sMin = Math.floor(s.sec / 60);
      const eMin = Math.floor(e.sec / 60);
      const fits = s.ord === e.ord && hmv(ws) <= sMin && eMin <= hmv(we);
      ok = ok && fits;
      parts.push(`${name} ${hm(s)}`);
    }
    if (ok) {
      best += 1;
      slots.push({ startInFirstZone: hm(wall(a)), atEachZone: parts.join("; ") });
    }
  }
  const out: ReportData = {
    answer: best ? `${best} meeting start time(s) work for everyone` : "No time works for everyone on that day",
    date: isoDate(naiveOf(day)),
    firstZone: firstName,
    zones: zs.length,
    meetingMinutes: length,
    workDay: `${pad(ws[0])}:${pad(ws[1])}-${pad(we[0])}:${pad(we[1])}`,
    goodStartTimes: best,
  };
  if (slots.length) out.slots = slots;
  else out.tip = "Try a shorter meeting, wider work hours, or a different date.";
  return out;
}

export const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

function offsetZone(off: string): Zone {
  const digits = off.slice(1).replace(/:/g, "");
  const hh = Number(digits.slice(0, 2));
  const mm = Number(digits.slice(2, 4) || 0);
  if (hh > 14 || mm > 59) throw E("INVALID_TIMEZONE", `The offset '${off}' is not valid.`);
  const fixed = (off[0] === "-" ? -1 : 1) * (hh * 3600 + mm * 60);
  return { name: "", fixed };
}

const readable = (u: Naive) => {
  const d = ymdOf(u);
  return `${WEEKDAYS[weekday(d)]} ${d.d} ${MONTHS[d.m - 1]} ${d.y}`;
};

export function utcIso8601Converter(o: Options): ReportData {
  const raw = (optStr(o, "value", "") ?? "").trim();
  if (!raw) throw E("MISSING_OPTION", "Please enter an ISO 8601 date-time (2026-12-04T09:30:00+07:00) or a Unix timestamp.");
  if (raw.length > 40) throw E("INVALID_DATE", "That value is too long to be a date-time.");
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC", "time zone to show");
  let a: Aware;
  let how: string;
  if (/^-?\d{1,15}(\.\d{1,6})?$/.test(raw)) {
    const num = Number(raw);
    const ms = Math.abs(num) >= 1e11;
    const [s, us] = secondsToSecUs(ms ? num / 1000 : num);
    try {
      a = atZone(s, us, UTC);
    } catch {
      throw E("INVALID_DATE", "That Unix timestamp is outside the supported years (1 to 9999).");
    }
    how = `Unix timestamp in ${ms ? "milliseconds" : "seconds"}`;
  } else {
    const m = ISO_RE.exec(raw);
    if (!m)
      throw E(
        "INVALID_DATE",
        "Please enter an ISO 8601 value such as 2026-12-04T09:30:00Z or 2026-12-04 09:30+07:00, or a Unix timestamp.",
      );
    const [, y, mo, d, h, mi, se, frac, off] = m;
    const day = parseDate(`${y}-${mo}-${d}`);
    const t = parseTime(`${h ?? 0}:${mi ?? "00"}:${se ?? "00"}`);
    const naive = naiveOf(day, ...t, Number((frac ?? "0").padEnd(6, "0")));
    if (off) {
      a = withFixed(naive, off.toUpperCase() === "Z" ? UTC : offsetZone(off));
      how = "ISO 8601 with its own offset";
    } else {
      a = localize(naive, ztz)[0];
      how = `ISO 8601 without an offset, read as ${zname} time`;
    }
  }
  const u = toZone(a, UTC);
  const loc = toZone(a, ztz);
  const unix = totalSeconds(u.epoch, u.us);
  const uw = wall(u);
  return {
    answer: utcZ(u),
    readAs: how,
    utcIso: utcZ(u),
    unixSeconds: Math.trunc(unix),
    unixMilliseconds: Math.trunc(unix * 1000),
    zone: zname,
    localIso: isoSeconds(loc),
    localOffset: "UTC" + offStr(loc.off),
    weekday: wdOf(uw),
    readable: `${readable(uw)}, ${stampNaive(uw, true).slice(11)} UTC`,
  };
}

export function dstTransitionChecker(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "zone", "") ?? "", "time zone");
  const year = yearIn(o, "year", "the year", null);
  if (year < 1900 || year > 2100) throw E("INVALID_RANGE", "Daylight-saving rules are reliable for years 1900 to 2100.");
  const off = (u: number) => atZone(u, 0, ztz).off;
  const start = epochOfNaive(naiveOf({ y: year, m: 1, d: 1 }));
  const rows: ReportData[] = [];
  let prev = off(start);
  let day = start;
  for (let i = 0; i < 366; i++) {
    const nxt = day + 86400;
    if (ymdOf(naiveFromEpoch(nxt)).y !== year) break;
    const cur = off(nxt);
    if (cur !== prev) {
      let lo = day;
      let hi = nxt;
      while (hi - lo > 60) {
        let mid = lo + (hi - lo) / 2;
        mid = Math.floor(mid / 60) * 60;
        if (mid <= lo) break;
        if (off(mid) === prev) lo = mid;
        else hi = mid;
      }
      const before = naiveFromEpoch(hi + prev);
      const after = naiveFromEpoch(hi + cur);
      const delta = Math.floor((cur - prev) / 60);
      rows.push({
        date: isoDate(after),
        clockGoes: `${hm(before)} to ${hm(after)}`,
        change: (delta > 0 ? "clocks forward " : "clocks back ") + `${Math.abs(delta)} min`,
        offsetBefore: "UTC" + offStr(prev),
        offsetAfter: "UTC" + offStr(cur),
        utcMoment: stampNaive(naiveFromEpoch(hi)),
      });
      prev = cur;
    }
    day = nxt;
  }
  const on = optStr(o, "checkDate", "") ?? "";
  const out: ReportData = {
    answer: rows.length
      ? `${zname} changes its clocks ${rows.length} time(s) in ${year}`
      : `${zname} does not change its clocks in ${year}`,
    zone: zname,
    year,
    usesDaylightSaving: rows.length > 0,
    transitionCount: rows.length,
  };
  if (on.trim()) {
    const [a] = localize(parseDt(on, "the check date", [12, 0, 0]), ztz);
    Object.assign(out, {
      checkedDate: stamp(a),
      checkedOffset: "UTC" + offStr(a.off),
      daylightSavingActive: dstOf(a) !== 0,
      checkedAbbreviation: tzname(a),
    });
  }
  if (rows.length) out.transitions = rows;
  return out;
}

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS: Record<number, string> = { 20: "twenty", 30: "thirty", 40: "forty", 50: "fifty" };
const say = (n: number) => (n < 20 ? WORDS[n] : TENS[Math.floor(n / 10) * 10] + (n % 10 === 0 ? "" : "-" + WORDS[n % 10]));

export function militaryTimeConverter(o: Options): ReportData {
  const raw = (optStr(o, "time", "") ?? "").trim();
  if (!raw) throw E("MISSING_OPTION", "Please enter a time, for example 6:30 PM, 18:30 or 1830.");
  if (raw.length > 20) throw E("INVALID_TIME", "That is too long to be a time.");
  const s = raw.toLowerCase().replace(/\./g, "").replace(/hours/g, "").replace(/hrs/g, "").replace(/hr/g, "").trim();
  const m = /^(\d{1,2})(?::?(\d{2}))?(?::(\d{2}))?\s*(am|pm|a m|p m)?$/.exec(s);
  if (!m) throw E("INVALID_TIME", `'${raw}' is not a time. Try 6:30 PM, 18:30 or 1830.`);
  let h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  const se = Number(m[3] ?? 0);
  const ap = (m[4] ?? "").replace(/ /g, "");
  if (mi > 59 || se > 59) throw E("INVALID_TIME", `'${raw}' is not a real time of day.`);
  if (ap) {
    if (h < 1 || h > 12) throw E("INVALID_TIME", "With AM or PM the hour must be from 1 to 12.");
    h = (h % 12) + (ap === "pm" ? 12 : 0);
  } else if (h > 24 || (h === 24 && (mi || se))) throw E("INVALID_TIME", `'${raw}' is not a real time of day.`);
  if (h === 24) h = 0;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 || 12;
  let spoken: string;
  if (mi === 0 && se === 0) {
    spoken =
      h === 0 ? "midnight" : h === 12 ? "twelve hundred hours" : h >= 10 ? `${say(h)} hundred hours` : `zero ${say(h)} hundred hours`;
  } else {
    const hh = h >= 10 ? say(h) : h ? `zero ${say(h)}` : "zero zero";
    const mm = mi >= 10 ? say(mi) : mi ? `oh ${say(mi)}` : "hundred";
    spoken = `${hh} ${mm}`;
  }
  const secs = se ? `:${pad(se)}` : "";
  return {
    answer: `${pad(h)}:${pad(mi)}${secs} (${h12}:${pad(mi)}${secs} ${suffix})`,
    time24: `${pad(h)}:${pad(mi)}${secs}`,
    time12: `${h12}:${pad(mi)}${secs} ${suffix}`,
    militaryFormat: `${pad(h)}${pad(mi)} hours`,
    saidAloud: spoken,
    partOfDay: h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night",
  };
}

// ------------------------------------------------------------------------------------------------- time_converters (zones)
function hoursText(minutes: number): string {
  const m = Math.abs(minutes);
  const [h, mm] = [Math.floor(m / 60), m % 60];
  const parts: string[] = [];
  if (h) parts.push(`${h} hour${h !== 1 ? "s" : ""}`);
  if (mm) parts.push(`${mm} minute${mm !== 1 ? "s" : ""}`);
  return parts.join(" and ") || "0 hours";
}

export function timeZoneDifferenceCalculator(o: Options): ReportData {
  const [an, atz] = tzIn(optStr(o, "fromZone", "") ?? "", "first time zone");
  const [bn, btz] = tzIn(optStr(o, "toZone", "") ?? "", "second time zone");
  const raw = (optStr(o, "dateTime", "") ?? "").trim();
  const a = raw ? localize(parseDt(raw, "the date and time", [12, 0, 0]), atz)[0] : nowInZoneMinute(atz);
  const b = toZone(a, btz);
  const diff = Math.floor((b.off - a.off) / 60);
  const text = diff === 0 ? `${bn} and ${an} have the same time` : `${bn} is ${hoursText(diff)} ${diff > 0 ? "ahead of" : "behind"} ${an}`;
  return {
    answer: text,
    fromZone: an,
    toZone: bn,
    date: stamp(a),
    fromOffset: "UTC" + offStr(a.off),
    toOffset: "UTC" + offStr(b.off),
    differenceMinutes: diff,
    differenceHours: pyRound(diff / 60, 2),
    differenceText: hoursText(diff),
    toIsAhead: diff > 0,
    sameTimeInSecondZone: stamp(b),
    sameTimeDayShift: dayDiff(wall(b), wall(a)),
    fromAbbreviation: tzname(a),
    toAbbreviation: tzname(b),
    fromDaylightSaving: dstOf(a) !== 0,
    toDaylightSaving: dstOf(b) !== 0,
  };
}

const DAYSETS: Record<string, number[]> = {
  "mon-fri": [0, 1, 2, 3, 4],
  "mon-sat": [0, 1, 2, 3, 4, 5],
  "sun-thu": [6, 0, 1, 2, 3],
  "every-day": [0, 1, 2, 3, 4, 5, 6],
};

function atLocal(n: Naive, tz: Zone): Aware {
  try {
    return localize(n, tz)[0];
  } catch (e) {
    if (e instanceof ClientToolError) return localize(addSeconds(n, 3600), tz)[0];
    throw e;
  }
}

export function businessHoursChecker(o: Options): ReportData {
  const [fn, ftz] = tzIn(optStr(o, "fromZone", "") ?? "", "time zone of the timestamp");
  const [bn, btz] = tzIn(optStr(o, "businessZone", "") ?? "", "business time zone");
  const openT = parseTime(optStr(o, "openTime", "09:00") || "09:00", "the opening time");
  const closeT = parseTime(optStr(o, "closeTime", "17:00") || "17:00", "the closing time");
  if (openT[0] * 60 + openT[1] >= closeT[0] * 60 + closeT[1])
    throw E("INVALID_RANGE", "The closing time must be after the opening time on the same day.");
  const days = DAYSETS[choice(o, "openDays", Object.keys(DAYSETS), "mon-fri")];
  const raw = (optStr(o, "dateTime", "") ?? "").trim();
  const a = raw ? localize(parseDt(raw, "the date and time", [12, 0, 0]), ftz)[0] : nowInZoneMinute(ftz);
  const b = toZone(a, btz);
  const bw = wall(b);
  const day = ymdOf(bw);
  const start = atLocal(naiveOf(day, ...openT), btz);
  const end = atLocal(naiveOf(day, ...closeT), btz);
  const bInst = b.epoch * 1e6 + b.us;
  const isOpen = days.includes(weekday(day)) && start.epoch * 1e6 <= bInst && bInst < end.epoch * 1e6;
  let nxt: Aware | null = null;
  if (!isOpen) {
    for (let i = 0; i < 15; i++) {
      const cand = ymdOf({ ord: bw.ord + i, sec: 0, us: 0 });
      if (!days.includes(weekday(cand))) continue;
      const s = atLocal(naiveOf(cand, ...openT), btz);
      if (s.epoch * 1e6 > bInst) {
        nxt = s;
        break;
      }
    }
  }
  const t = (x: Time) => `${pad(x[0])}:${pad(x[1])}`;
  const out: ReportData = {
    answer: (isOpen ? "Open now" : "Closed") + `: it is ${hm(bw)} ${WEEKDAYS[weekday(day)]} in ${bn}`,
    isOpen,
    timestamp: stamp(a),
    timestampZone: fn,
    businessZone: bn,
    timeInBusinessZone: stamp(b),
    weekday: WEEKDAYS[weekday(day)],
    businessHours: `${t(openT)}-${t(closeT)}`,
    openOnThisWeekday: days.includes(weekday(day)),
  };
  const minsUntil = (x: Aware) => Math.floor(totalSeconds(x.epoch - b.epoch, x.us - b.us) / 60);
  if (isOpen) Object.assign(out, { closesAt: stamp(end), closesAtInYourZone: stamp(toZone(end, ftz)), minutesUntilClose: minsUntil(end) });
  if (nxt) {
    Object.assign(out, {
      nextOpens: stamp(nxt),
      nextOpensInYourZone: stamp(toZone(nxt, ftz)),
      nextOpensWeekday: wdOf(wall(nxt)),
      minutesUntilOpen: minsUntil(nxt),
    });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- epoch batch
const NUM_RE = /^-?\d{1,20}(?:\.\d{1,9})?$/;
const MAX_LINES = 1000;

export function lines(raw: string, label: string): string[] {
  const ls = raw
    .split(/\r\n|[\n\r\v\f\x1c\x1d\x1e\x85]/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!ls.length) throw E("MISSING_OPTION", `Please enter at least one ${label}, one per line.`);
  if (ls.length > MAX_LINES) throw E("INVALID_RANGE", `Please enter at most ${MAX_LINES} lines at a time.`);
  return ls;
}

function rowFor(a: Aware, ztz: Zone): ReportData {
  const u = toZone(a, UTC);
  const uw = wall(u);
  const micro = BigInt(u.epoch) * 1_000_000n + BigInt(u.us);
  const fl = (x: bigint, d: bigint) => {
    const q = x / d;
    return Number(x % d !== 0n && x < 0n ? q - 1n : q);
  };
  return {
    utc: u.us ? `${isoDate(uw)}T${stampNaive(uw, true).slice(11)}.${String(u.us).padStart(6, "0")}Z` : utcZ(u),
    local: isoSeconds(toZone(u, ztz)),
    human: `${readable(uw)} ${stampNaive(uw, true).slice(11)} UTC`,
    seconds: fl(micro, 1_000_000n),
    milliseconds: fl(micro, 1000n),
    microseconds: Number(micro),
  };
}

export function epochBatchConverter(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "zone", "UTC") || "UTC", "time zone to show");
  const unit = choice(o, "unit", ["auto", "s", "ms", "us"] as const, "auto");
  const ls = lines(optStr(o, "values", "") ?? "", "timestamp or date");
  const rows: ReportData[] = [];
  let bad = 0;
  const empty = { kind: "", utc: "", local: "", human: "", seconds: "", milliseconds: "", microseconds: "" };
  ls.forEach((ln, idx) => {
    const i = idx + 1;
    try {
      let a: Aware;
      let kind: string;
      if (NUM_RE.test(ln)) {
        const num = Number(ln);
        let used: string = unit;
        if (unit === "auto") used = Math.abs(num) < 1e11 ? "s" : Math.abs(num) < 1e14 ? "ms" : "us";
        const div = { s: 1, ms: 1e3, us: 1e6 }[used as "s" | "ms" | "us"];
        try {
          const [s, us] = secondsToSecUs(num / div);
          a = atZone(s, us, UTC);
        } catch {
          throw E("INVALID_DATE", "outside years 1 to 9999");
        }
        kind = `Unix ${used}`;
      } else {
        const m = ISO_RE.exec(ln.slice(0, 12).includes("T") ? ln.replace("T", " ") : ln);
        if (!m) throw E("INVALID_DATE", "not a Unix timestamp or ISO 8601 date");
        const [, y, mo, d, h, mi, se, frac, off] = m;
        const naive = naiveOf(
          parseDate(`${y}-${mo}-${d}`),
          ...parseTime(`${h ?? 0}:${mi ?? "00"}:${se ?? "00"}`),
          Number((frac ?? "0").padEnd(6, "0")),
        );
        if (off && off.toUpperCase() !== "Z") {
          const dg = off.slice(1).replace(/:/g, "");
          const [hh, mm] = [Number(dg.slice(0, 2)), Number(dg.slice(2, 4) || 0)];
          if (hh > 14 || mm > 59) throw E("INVALID_TIMEZONE", "bad offset");
          a = withFixed(naive, { name: "", fixed: (off[0] === "-" ? -1 : 1) * (hh * 3600 + mm * 60) });
        } else if (off) a = withFixed(naive, UTC);
        else a = localize(naive, ztz)[0];
        kind = "ISO 8601";
      }
      rows.push({ no: i, input: ln.slice(0, 40), kind, ...rowFor(a, ztz), status: "ok" });
    } catch (e) {
      if (!(e instanceof ClientToolError)) throw e;
      bad += 1;
      rows.push({ no: i, input: ln.slice(0, 40), ...empty, status: `error: ${e.message}`.slice(0, 80) });
    }
  });
  if (bad === rows.length) throw E("INVALID_DATE", "None of the lines is a Unix timestamp or an ISO 8601 date-time.");
  return {
    answer: `${rows.length - bad} of ${rows.length} lines converted`,
    zone: zname,
    converted: rows.length - bad,
    failed: bad,
    unitUsed: unit,
    rows,
  };
}

export { compareNaive, noFiles };
