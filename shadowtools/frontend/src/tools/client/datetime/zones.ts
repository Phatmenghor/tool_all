/* Date & Time Tools with time zones, ported from time_zones.py and time_converters.py (zone tools, epoch batch). */
import { ClientToolError, noFiles, optStr, type Options, type ReportData } from "../shared/report";
import {
  UTC,
  addSeconds,
  compareNaive,
  hm,
  isoDate,
  localize,
  naiveOf,
  nowUtc,
  offStr,
  stamp,
  toZone,
  tzIn,
  tzname,
  wall,
  type Aware,
  type Naive,
} from "../shared/tz";
import { runtimeT } from "@/i18n/runtime";
import { intOpt, kh, parseDate, parseDt, parseTime, uiLabel, zonesIn, type Time } from "./common";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const pad = (n: number) => String(n).padStart(2, "0");
const dayDiff = (a: Naive, b: Naive) => a.ord - b.ord;

function nowNaiveMinute(): Naive {
  const u = wall(nowUtc());
  return { ord: u.ord, sec: u.sec - (u.sec % 60), us: 0 };
}

export function timezoneConverter(o: Options): ReportData {
  const [zname, ztz] = tzIn(optStr(o, "fromZone", "") ?? "", uiLabel("time zone you are converting from"));
  const targets = zonesIn(optStr(o, "toZones", "") ?? "", "time zones to convert to");
  const raw = (optStr(o, "dateTime", "") ?? "").trim();
  const naive = raw ? parseDt(raw, "the date and time", [12, 0, 0]) : nowNaiveMinute();
  const occurrence = optStr(o, "ambiguous", "earlier") || "earlier";
  const [a, twice] = localize(naive, ztz, occurrence);
  const rows = targets.map(([name, tz]) => {
    const b = toZone(a, tz);
    const shift = dayDiff(wall(b), naive);
    return {
      zone: name,
      localTime: stamp(b),
      offset: "UTC" + offStr(b.off),
      abbreviation: tzname(b),
      dayShift:
        shift === 0
          ? kh("same day", "ថ្ងៃដដែល")
          : shift === 1
            ? kh("next day", "ថ្ងៃបន្ទាប់")
            : shift === -1
              ? kh("previous day", "ថ្ងៃមុន")
              : `${shift >= 0 ? "+" : ""}${shift} ${kh("days", "ថ្ងៃ")}`,
    };
  });
  const out: ReportData = {
    answer: kh(
      `${stamp(a)} in ${zname} is ${rows[0].localTime} in ${rows[0].zone}`,
      `${stamp(a)} ក្នុង ${zname} ត្រូវនឹង ${rows[0].localTime} ក្នុង ${rows[0].zone}`,
    ),
    from: zname,
    fromTime: stamp(a),
    fromOffset: "UTC" + offStr(a.off),
    utc: stamp(toZone(a, UTC)),
    happensTwice: twice,
    conversions: rows,
  };
  if (twice)
    out.note =
      occurrence !== "earlier"
        ? kh(
            "This clock time happens twice because the clocks go back. The result uses the second occurrence.",
            "ម៉ោងនេះកើតឡើងពីរដងដោយសារការបង្វិលនាឡិកាថយក្រោយ។ លទ្ធផលប្រើម៉ោងលើកទីពីរ។",
          )
        : kh(
            "This clock time happens twice because the clocks go back; the earlier one was used (set 'Repeated hour' to later to use the second).",
            "ម៉ោងនេះកើតឡើងពីរដងដោយសារការបង្វិលនាឡិកាថយក្រោយ ហើយបានប្រើលើកទីមួយ (កំណត់ «ម៉ោងដែលកើតឡើងម្តងទៀត» ទៅ «ក្រោយ» ដើម្បីប្រើលើកទីពីរ)។",
          );
  return out;
}

export function worldClockMeetingPlanner(o: Options): ReportData {
  const zs = zonesIn(optStr(o, "zones", "") ?? "", "time zones", 2);
  const day = parseDate(optStr(o, "date", "") ?? "", "the meeting date");
  const ws = parseTime(optStr(o, "workStart", "09:00") || "09:00", "the work start");
  const we = parseTime(optStr(o, "workEnd", "17:00") || "17:00", "the work end");
  const length = intOpt(o, "durationMinutes", "the meeting length", 60, 15, 480) as number;
  const hmv = (t: Time) => t[0] * 60 + t[1];
  if (hmv(ws) >= hmv(we)) throw E("INVALID_RANGE", runtimeT("engineErrors.datetime.workDayMustEndAfterStart"));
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
    answer: best
      ? kh(`${best} meeting start time(s) work for everyone`, `មានម៉ោងចាប់ផ្តើមប្រជុំ ${best} ដែលសមស្របសម្រាប់មនុស្សគ្រប់គ្នា`)
      : kh("No time works for everyone on that day", "គ្មានម៉ោងណាសមស្របសម្រាប់មនុស្សគ្រប់គ្នាក្នុងថ្ងៃនោះទេ"),
    date: isoDate(naiveOf(day)),
    firstZone: firstName,
    zones: zs.length,
    meetingMinutes: length,
    workDay: `${pad(ws[0])}:${pad(ws[1])}-${pad(we[0])}:${pad(we[1])}`,
    goodStartTimes: best,
  };
  if (slots.length) out.slots = slots;
  else
    out.tip = kh(
      "Try a shorter meeting, wider work hours, or a different date.",
      "សាកល្បងកិច្ចប្រជុំខ្លីជាងនេះ ម៉ោងធ្វើការវែងជាងនេះ ឬកាលបរិច្ឆេទផ្សេង។",
    );
  return out;
}

export { compareNaive, noFiles };
