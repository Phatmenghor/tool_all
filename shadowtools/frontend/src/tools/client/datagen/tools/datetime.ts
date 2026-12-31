/* Date & Time Generators: dates, times, timestamps, ranges, sequences, business days, schedules, events and appointments. */
import * as B from "../core/banks";
import { DAY, isoDate, isoDateTime } from "../core/fields";
import { fail, sel, type DgOption, type Run } from "../core/spec";
import { list, records, type Body } from "./build";

const d = (name: string, def = ""): DgOption => ({ name, type: "text", default: def });
const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const pad = (x: number, w = 2) => String(x).padStart(w, "0");
const dateFormat = sel("dateFormat", ["iso", "us", "eu", "long"], "iso");

function parseD(raw: string | null, def: number, label: string): number {
  if (!raw) return def;
  const v = Date.parse(raw.length === 10 ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(v)) fail("invalidDate", { value: `${label}: ${raw}` });
  return v;
}
/** [from, to] in epoch ms; default one year either side of the anchor. */
function span(run: Run, yearsDefault = 1): [number, number] {
  const from = parseD(run.o.str("from", ""), run.anchor - yearsDefault * 365 * DAY, "from");
  const to = parseD(run.o.str("to", ""), run.anchor + yearsDefault * 365 * DAY, "to");
  if (from > to) fail("rangeOrder", { min: isoDate(from), max: isoDate(to) });
  return [from, to];
}
const fmtDate = (ms: number, style: string): string => {
  const dt = new Date(ms);
  const [y, m, dd] = [dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()];
  if (style === "us") return `${pad(m)}/${pad(dd)}/${y}`;
  if (style === "eu") return `${pad(dd)}/${pad(m)}/${y}`;
  if (style === "long") return `${B.MONTHS[m - 1]} ${dd}, ${y}`;
  return `${y}-${pad(m)}-${pad(dd)}`;
};
const dayOf = (ms: number) => new Date(ms).getUTCDay();
const isWeekend = (ms: number) => dayOf(ms) === 0 || dayOf(ms) === 6;
const randDay = (run: Run, lo: number, hi: number) =>
  Math.floor(lo / DAY) * DAY + run.rng.int(0, Math.max(0, Math.floor((hi - lo) / DAY))) * DAY;
const fromTo: DgOption[] = [d("from"), d("to")];
const hm = (min: number) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
const t12 = (min: number) =>
  `${pad(((Math.floor(min / 60) + 11) % 12) + 1)}:${pad(min % 60)} ${Math.floor(min / 60) % 24 < 12 ? "AM" : "PM"}`;

function pickDays(run: Run, ok: (ms: number) => boolean): number {
  const [lo, hi] = span(run);
  for (let i = 0; i < 1000; i++) {
    const ms = randDay(run, lo, hi);
    if (ok(ms)) return ms;
  }
  fail("notEnoughUnique", { what: "dates" });
}

const dateList = (
  what: [string, string],
  related: string[],
  name: string,
  ok: (ms: number) => boolean = () => true,
  extra: DgOption[] = [],
): Body =>
  list({
    extra: [...fromTo, dateFormat, ...extra],
    what,
    gen: (run) => fmtDate(pickDays(run, ok), run.o.str("dateFormat", "iso") ?? "iso"),
    related,
    samples: [
      { count: 5, seed: "demo", from: "2026-01-01", to: "2026-12-31" },
      { count: 5, seed: "us", dateFormat: "long", format: "json" },
    ],
    refs: ["iso8601"],
    name,
  });

export const datetimeTools: Record<string, Body> = {
  "random-date-generator": dateList(
    ["random dates", "កាលបរិច្ឆេទចៃដន្យ"],
    ["random-time-generator", "date-range-generator", "business-date-generator"],
    "dates",
  ),
  "random-time-generator": list({
    extra: [sel("clock", ["24h", "12h"], "24h"), n("stepMinutes", 1, 1, 720), n("fromHour", 0, 0, 23), n("toHour", 23, 0, 23)],
    what: ["random times", "ម៉ោងចៃដន្យ"],
    gen: (run) => {
      const step = run.o.int("stepMinutes", 1, 1, 720);
      const lo = run.o.int("fromHour", 0, 0, 23) * 60;
      const hi = run.o.int("toHour", 23, 0, 23) * 60 + 59;
      if (lo > hi) fail("rangeOrder", { min: lo / 60, max: Math.floor(hi / 60) });
      const slots = Math.floor((hi - lo) / step);
      const m = lo + run.rng.int(0, slots) * step;
      return run.o.str("clock", "24h") === "12h" ? t12(m) : hm(m);
    },
    related: ["random-date-and-time-generator", "time-range-generator", "time-sequence-generator"],
    samples: [
      { count: 5, seed: "demo", clock: "24h" },
      { count: 5, seed: "work", clock: "12h", stepMinutes: 15, fromHour: 8, toHour: 17, format: "json" },
    ],
    name: "times",
  }),
  "random-date-and-time-generator": list({
    extra: [...fromTo, sel("offset", ["Z", "+07:00", "+00:00", "+09:00", "-05:00"], "Z")],
    what: ["random dates with times", "កាលបរិច្ឆេទ និងម៉ោងចៃដន្យ"],
    gen: (run) => {
      const [lo, hi] = span(run);
      const ms = run.rng.int(lo, hi);
      const off = run.o.str("offset", "Z") ?? "Z";
      if (off === "Z") return isoDateTime(ms);
      const sign = off[0] === "-" ? -1 : 1;
      const [oh, om] = off.slice(1).split(":").map(Number);
      return new Date(ms + sign * (oh * 60 + om) * 60000).toISOString().replace(/(?:\.000)?Z$/, off);
    },
    related: ["random-date-generator", "random-timestamp-generator", "iso-8601-date-generator"],
    refs: ["iso8601"],
    samples: [
      { count: 4, seed: "demo", from: "2026-01-01", to: "2026-12-31", offset: "Z" },
      { count: 4, seed: "phnom-penh", offset: "+07:00", format: "json" },
    ],
    name: "datetimes",
  }),
  "random-timestamp-generator": list({
    extra: [...fromTo, sel("unit", ["seconds", "milliseconds"], "seconds")],
    what: ["random timestamps", "ត្រាពេលវេលាចៃដន្យ"],
    gen: (run) => {
      const [lo, hi] = span(run);
      if (run.o.str("unit", "seconds") === "milliseconds") return run.rng.int(lo, hi);
      const first = Math.ceil(lo / 1000);
      const last = Math.floor(hi / 1000);
      if (first > last) fail("rangeOrder", { min: first, max: last });
      return run.rng.int(first, last);
    },
    related: ["unix-timestamp-generator", "random-date-and-time-generator", "random-duration-generator"],
    samples: [
      { count: 4, seed: "demo", unit: "seconds" },
      { count: 4, seed: "ms", unit: "milliseconds", format: "json" },
    ],
    name: "timestamps",
  }),
  "unix-timestamp-generator": records({
    fields: "timestamp,datetime",
    what: ["Unix timestamps", "ត្រាពេលវេលា Unix"],
    related: ["random-timestamp-generator", "iso-8601-date-generator", "random-date-and-time-generator"],
    post: (rows) => rows.map((r) => ({ unix: r.timestamp, iso: new Date(Number(r.timestamp) * 1000).toISOString().replace(".000Z", "Z") })),
    name: "unix-timestamps",
  }),
  "iso-8601-date-generator": list({
    extra: [sel("style", ["date", "datetime", "week", "ordinal", "duration", "interval"], "datetime")],
    what: ["ISO 8601 dates", "កាលបរិច្ឆេទ ISO 8601"],
    gen: (run) => {
      const ms = pickDays(run, () => true) + run.rng.int(0, 86399) * 1000;
      const style = run.o.str("style", "datetime");
      const dt = new Date(ms);
      const y = dt.getUTCFullYear();
      const start = Date.UTC(y, 0, 1);
      const ord = Math.floor((ms - start) / DAY) + 1;
      if (style === "date") return isoDate(ms);
      if (style === "ordinal") return `${y}-${pad(ord, 3)}`;
      if (style === "week") {
        const wd = (dt.getUTCDay() + 6) % 7;
        const thu = new Date(ms - wd * DAY + 3 * DAY);
        const wk = Math.floor((thu.getTime() - Date.UTC(thu.getUTCFullYear(), 0, 1)) / DAY / 7) + 1;
        return `${thu.getUTCFullYear()}-W${pad(wk)}-${wd + 1}`;
      }
      if (style === "duration") return `P${run.rng.int(0, 5)}DT${run.rng.int(0, 23)}H${run.rng.int(0, 59)}M`;
      if (style === "interval") return `${isoDateTime(ms)}/${isoDateTime(ms + run.rng.int(1, 72) * 3600000)}`;
      return isoDateTime(ms);
    },
    related: ["unix-timestamp-generator", "random-date-generator", "random-duration-generator"],
    refs: ["iso8601"],
    samples: [
      { count: 4, seed: "demo", style: "datetime" },
      { count: 4, seed: "week", style: "week", format: "json" },
    ],
    name: "iso-8601",
  }),
  "date-range-generator": records({
    fields: "start:date,end:date",
    what: ["date ranges", "ជួរកាលបរិច្ឆេទ"],
    related: ["time-range-generator", "date-sequence-generator", "random-range-generator"],
    extra: [d("from"), d("to"), n("maxDays", 30, 1, 3650)],
    refs: ["iso8601"],
    fixed: true,
    name: "date-ranges",
    post: (rows, run) => {
      const [lo, hi] = span(run);
      const maxDays = run.o.int("maxDays", 30, 1, 3650);
      return rows.map((_, i) => {
        const r = run.rng.fork(`dr${i}`);
        const s = Math.floor(lo / DAY) * DAY + r.int(0, Math.max(0, Math.floor((hi - lo) / DAY))) * DAY;
        const days = r.int(1, maxDays);
        return { start: isoDate(s), end: isoDate(s + days * DAY), days };
      });
    },
  }),
  "time-range-generator": records({
    fields: "start:time",
    fixed: true,
    what: ["time ranges", "ជួរម៉ោង"],
    related: ["random-time-generator", "date-range-generator", "random-schedule-generator"],
    extra: [n("maxMinutes", 240, 5, 1380)],
    name: "time-ranges",
    post: (rows, run) =>
      rows.map((_, i) => {
        const r = run.rng.fork(`tr${i}`);
        const s = r.int(0, 23 * 60);
        const len = r.int(5, run.o.int("maxMinutes", 240, 5, 1380));
        return { start: hm(s), end: hm(Math.min(s + len, 24 * 60 - 1)), minutes: Math.min(len, 24 * 60 - 1 - s) };
      }),
  }),
  "date-sequence-generator": list({
    extra: [d("start", "2026-01-01"), n("step", 1, 1, 3650), sel("unit", ["day", "week", "month", "year"], "day"), dateFormat],
    what: ["date sequences", "លំដាប់កាលបរិច្ឆេទ"],
    gen: (run, i) => {
      const s = parseD(run.o.str("start", "2026-01-01"), run.anchor, "start");
      const step = run.o.int("step", 1, 1, 3650) * i;
      const u = run.o.str("unit", "day");
      const base = new Date(s);
      // Month/year steps clamp to the last day of the target month (Jan 31 + 1 month = Feb 28, never Mar 3).
      const addMonths = (months: number) => {
        const day = base.getUTCDate();
        base.setUTCDate(1);
        base.setUTCMonth(base.getUTCMonth() + months);
        base.setUTCDate(Math.min(day, new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate()));
      };
      if (u === "month") addMonths(step);
      else if (u === "year") addMonths(step * 12);
      else base.setTime(s + step * (u === "week" ? 7 : 1) * DAY);
      return fmtDate(base.getTime(), run.o.str("dateFormat", "iso") ?? "iso");
    },
    related: ["time-sequence-generator", "date-range-generator", "business-date-generator"],
    samples: [
      { count: 5, seed: "demo", start: "2026-01-31", step: 1, unit: "month" },
      { count: 4, seed: "weekly", start: "2026-03-01", step: 2, unit: "week", format: "json" },
    ],
    name: "date-sequence",
  }),
  "time-sequence-generator": list({
    extra: [d("start", "08:00"), n("stepMinutes", 30, 1, 1440), sel("clock", ["24h", "12h"], "24h")],
    what: ["time sequences", "លំដាប់ម៉ោង"],
    gen: (run, i) => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(run.o.str("start", "08:00") ?? "");
      if (!m || +m[1] > 23 || +m[2] > 59) fail("invalidDate", { value: String(run.o.str("start", "")) });
      const t = (+m[1] * 60 + +m[2] + i * run.o.int("stepMinutes", 30, 1, 1440)) % 1440;
      return run.o.str("clock", "24h") === "12h" ? t12(t) : hm(t);
    },
    related: ["date-sequence-generator", "random-time-generator", "random-schedule-generator"],
    samples: [
      { count: 5, seed: "demo", start: "08:00", stepMinutes: 30 },
      { count: 4, seed: "pm", start: "13:15", stepMinutes: 45, clock: "12h", format: "json" },
    ],
    name: "time-sequence",
  }),
  "business-date-generator": dateList(
    ["business dates (Monday to Friday)", "កាលបរិច្ឆេទធ្វើការ (ច័ន្ទ ដល់ សុក្រ)"],
    ["business-day-generator", "weekend-date-generator", "random-date-generator"],
    "business-dates",
    (ms) => !isWeekend(ms),
  ),
  "business-day-generator": records({
    fields: "start:date",
    fixed: true,
    what: ["business-day calculations", "ការគណនាថ្ងៃធ្វើការ"],
    related: ["business-date-generator", "weekend-date-generator", "date-sequence-generator"],
    extra: [n("addDays", 5, 1, 365), d("from"), d("to")],
    hideTable: true,
    samples: [
      { count: 3, seed: "demo", format: "json", addDays: 5, from: "2026-01-05", to: "2026-03-31" },
      { count: 5, seed: "second", format: "csv", addDays: 10, from: "2026-06-01", to: "2026-06-30" },
    ],
    name: "business-days",
    post: (rows, run) => {
      const add = run.o.int("addDays", 5, 1, 365);
      return rows.map((_, i) => {
        const r = run.rng.fork(`bd${i}`);
        const [lo, hi] = span(run);
        let s = Math.floor(lo / DAY) * DAY + r.int(0, Math.max(0, Math.floor((hi - lo) / DAY))) * DAY;
        while (isWeekend(s)) s += DAY;
        let cur = s;
        for (let k = 0; k < add; k++) {
          cur += DAY;
          while (isWeekend(cur)) cur += DAY;
        }
        return {
          start: isoDate(s),
          weekday: B.DAYS[(dayOf(s) + 6) % 7],
          businessDaysAdded: add,
          result: isoDate(cur),
          resultWeekday: B.DAYS[(dayOf(cur) + 6) % 7],
        };
      });
    },
  }),
  "weekend-date-generator": dateList(
    ["weekend dates (Saturday and Sunday)", "កាលបរិច្ឆេទចុងសប្តាហ៍"],
    ["business-date-generator", "random-date-generator", "random-schedule-generator"],
    "weekend-dates",
    isWeekend,
  ),
  "future-date-generator": list({
    extra: [n("maxDays", 365, 1, 36500), dateFormat],
    what: ["future dates", "កាលបរិច្ឆេទអនាគត"],
    gen: (run) => fmtDate(run.anchor + run.rng.int(1, run.o.int("maxDays", 365, 1, 36500)) * DAY, run.o.str("dateFormat", "iso") ?? "iso"),
    related: ["past-date-generator", "random-date-generator", "date-range-generator"],
    refs: ["iso8601"],
    samples: [
      { count: 4, seed: "demo", maxDays: 365 },
      { count: 4, seed: "soon", maxDays: 30, dateFormat: "long", format: "json" },
    ],
    name: "future-dates",
  }),
  "past-date-generator": list({
    extra: [n("maxDays", 365, 1, 36500), dateFormat],
    what: ["past dates", "កាលបរិច្ឆេទអតីតកាល"],
    gen: (run) => fmtDate(run.anchor - run.rng.int(1, run.o.int("maxDays", 365, 1, 36500)) * DAY, run.o.str("dateFormat", "iso") ?? "iso"),
    related: ["future-date-generator", "random-date-generator", "date-of-birth-generator"],
    refs: ["iso8601"],
    samples: [
      { count: 4, seed: "demo", maxDays: 365 },
      { count: 4, seed: "old", maxDays: 3650, dateFormat: "eu", format: "json" },
    ],
    name: "past-dates",
  }),
  "random-duration-generator": list({
    extra: [sel("style", ["iso", "seconds", "clock", "human"], "iso"), n("maxHours", 48, 1, 8760)],
    what: ["random durations", "រយៈពេលចៃដន្យ"],
    gen: (run) => {
      const sec = run.rng.int(1, run.o.int("maxHours", 48, 1, 8760) * 3600);
      const [h, m, s] = [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60];
      const style = run.o.str("style", "iso");
      return style === "seconds"
        ? sec
        : style === "clock"
          ? `${pad(h)}:${pad(m)}:${pad(s)}`
          : style === "human"
            ? `${h}h ${m}m ${s}s`
            : `PT${h}H${m}M${s}S`;
    },
    related: ["random-timestamp-generator", "movie-duration-generator", "iso-8601-date-generator"],
    refs: ["iso8601"],
    samples: [
      { count: 4, seed: "demo", style: "iso" },
      { count: 4, seed: "clock", style: "clock", maxHours: 5, format: "json" },
    ],
    name: "durations",
  }),
  "random-time-zone-generator": records({
    fields: "timezone",
    fixed: true,
    what: ["random time zones", "ល្វែងម៉ោងចៃដន្យ"],
    related: ["random-region-generator", "random-country-generator", "random-date-and-time-generator"],
    refs: ["iso8601"],
    name: "time-zones",
    post: (rows, run) =>
      rows.map((r) => {
        let offset = "UTC";
        try {
          offset =
            new Intl.DateTimeFormat("en", { timeZone: String(r.timezone), timeZoneName: "longOffset" })
              .formatToParts(new Date(run.anchor))
              .find((p) => p.type === "timeZoneName")?.value ?? "UTC";
        } catch {
          offset = "UTC";
        }
        return { timezone: r.timezone, utcOffset: offset === "GMT" ? "UTC+00:00" : offset.replace("GMT", "UTC") };
      }),
  }),
  "random-month-generator": list({
    extra: [sel("style", ["name", "number", "short"], "name")],
    locale: true,
    what: ["random months", "ខែចៃដន្យ"],
    gen: (run) => {
      const m = run.rng.int(0, 11);
      const s = run.o.str("style", "name");
      return s === "number" ? m + 1 : s === "short" ? B.MONTHS[m].slice(0, 3) : run.loc === "kh" ? B.MONTHS_KH[m] : B.MONTHS[m];
    },
    related: ["random-year-generator", "random-day-generator", "random-date-generator"],
    samples: [
      { count: 4, seed: "demo", style: "name" },
      { count: 4, seed: "khmer", locale: "kh", style: "name", format: "json" },
    ],
    name: "months",
  }),
  "random-year-generator": list({
    extra: [n("min", 1990, 1, 9999), n("max", 2030, 1, 9999)],
    what: ["random years", "ឆ្នាំចៃដន្យ"],
    gen: (run) => run.rng.int(run.o.int("min", 1990, 1, 9999), run.o.int("max", 2030, 1, 9999)),
    related: ["random-month-generator", "random-day-generator", "random-date-generator"],
    samples: [
      { count: 5, seed: "demo", min: 1990, max: 2030 },
      { count: 5, seed: "recent", min: 2020, max: 2026, format: "json" },
    ],
    name: "years",
  }),
  "random-day-generator": list({
    extra: [sel("style", ["day-of-month", "weekday", "weekday-short"], "day-of-month")],
    locale: true,
    what: ["random days", "ថ្ងៃចៃដន្យ"],
    gen: (run) => {
      const s = run.o.str("style", "day-of-month");
      if (s === "day-of-month") return run.rng.int(1, 31);
      const i = run.rng.int(0, 6);
      return run.loc === "kh" ? B.DAYS_KH[i] : s === "weekday-short" ? B.DAYS[i].slice(0, 3) : B.DAYS[i];
    },
    related: ["random-month-generator", "random-year-generator", "weekend-date-generator"],
    samples: [
      { count: 5, seed: "demo", style: "weekday" },
      { count: 5, seed: "khmer", locale: "kh", style: "weekday", format: "json" },
    ],
    name: "days",
  }),
  "random-schedule-generator": records({
    fields: "person:fullName,location:city",
    what: ["work schedules", "កាលវិភាគការងារ"],
    related: ["random-appointment-generator", "random-calendar-event-generator", "timetable-generator"],
    name: "schedule",
    post: (rows, run) =>
      rows.map((r, i) => {
        const rr = run.rng.fork(`sch${i}`);
        const start = rr.int(6, 14) * 60;
        return {
          person: r.person,
          day: run.loc === "kh" ? B.DAYS_KH[rr.int(0, 6)] : B.DAYS[rr.int(0, 6)],
          start: hm(start),
          end: hm(start + rr.pick([240, 360, 480])),
          location: r.location,
        };
      }),
  }),
  "random-calendar-event-generator": {
    ...records({
      fields: "title,location:city",
      what: ["calendar events", "ព្រឹត្តិការណ៍ប្រតិទិន"],
      related: ["random-appointment-generator", "random-schedule-generator", "academic-calendar-generator"],
      extra: [d("from"), d("to")],
      name: "events",
      post: (rows, run) =>
        rows.map((r, i) => {
          const rr = run.rng.fork(`ev${i}`);
          const [lo, hi] = span(run);
          const start = Math.floor(lo / DAY) * DAY + rr.int(0, Math.max(0, Math.floor((hi - lo) / DAY))) * DAY + rr.int(8, 17) * 3600000;
          return {
            id: `evt-${i + 1}`,
            title: r.title,
            start: isoDateTime(start),
            end: isoDateTime(start + rr.pick([1, 2, 3]) * 3600000),
            location: r.location,
            allDay: false,
          };
        }),
    }),
  },
  "random-appointment-generator": records({
    fields:
      "appointmentId:seq(1),person:fullName,staff:otherName,reason:pick(Check-up;Consultation;Follow-up;Review;Planning),status:pick(booked;confirmed;cancelled;completed)",
    what: ["appointments", "ការណាត់ជួប"],
    related: ["random-calendar-event-generator", "medical-appointment-generator", "random-schedule-generator"],
    name: "appointments",
    post: (rows, run) =>
      rows.map((r, i) => {
        const rr = run.rng.fork(`ap${i}`);
        return {
          ...r,
          date: isoDate(run.anchor + rr.int(1, 90) * DAY),
          time: hm(rr.int(8, 16) * 60 + rr.pick([0, 30])),
          durationMinutes: rr.pick([15, 30, 45, 60]),
        };
      }),
  }),
};
