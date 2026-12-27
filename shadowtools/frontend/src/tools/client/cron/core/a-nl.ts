/* A small English grammar that turns phrases such as "every weekday at 9:30am" into a cron expression. Anything it cannot read is refused with the list of forms it knows. */
import type { DialectId } from "./cron-dialects";
import type { Pair } from "./spec";

export type NlResult = { ok: true; line: string; dialect: DialectId; notes: Pair[] } | { ok: false; reason: Pair };

export const NL_FORMS = [
  "every minute | every 5 minutes | every 2 hours | hourly | every 30 seconds",
  "daily at 9am | every day at 14:30 | at noon | at midnight | twice a day",
  "every weekday at 9:30 | on weekends at 10pm | every monday at 8am | on monday, wednesday and friday at 17:00",
  "on the 1st at 06:00 | on the 1st and 15th at noon | first day of the month | last day of the month at 23:00",
  "every 15 minutes between 9am and 5pm on weekdays | every 2 hours from 8 to 18",
  "in january at 08:00 | every quarter | yearly | monthly | weekly",
];

const DAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};
const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const fail = (en: string, kh: string): NlResult => ({ ok: false, reason: [en, kh] });
const hour24 = (h: number, ap: string | undefined): number | null => {
  if (ap === "am") return h === 12 ? 0 : h > 12 ? null : h;
  if (ap === "pm") return h === 12 ? 12 : h > 12 ? null : h + 12;
  return h > 23 ? null : h;
};

export function nlToCron(input: string): NlResult {
  if (input.length > 500) return fail("The phrase is too long (500 characters at most).", "ឃ្លាវែងពេក (អតិបរមា 500 តួអក្សរ)។");
  let t = ` ${input
    .toLowerCase()
    .replace(/[.,;!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
  if (t.trim() === "") return fail("Write a phrase such as 'every weekday at 9:30am'.", "សរសេរឃ្លាដូចជា 'every weekday at 9:30am'។");
  const notes: Pair[] = [];
  let dialect: DialectId = "unix";
  t = t
    .replace(/ at noon /g, " at 12:00 ")
    .replace(/ noon /g, " at 12:00 ")
    .replace(/ at midnight /g, " at 00:00 ")
    .replace(/ midnight /g, " at 00:00 ")
    .replace(/ every half hour /g, " every 30 minutes ")
    .replace(/ every quarter hour /g, " every 15 minutes ")
    .replace(/ hourly /g, " every hour ")
    .replace(/ every other /g, " every 2 ");
  let minute = "";
  let hour = "";
  let dom = "*";
  let month = "*";
  let dow = "*";
  let interval: { n: number; unit: "second" | "minute" | "hour" } | null = null;
  const iv = / every (?:(\d+) )?(second|minute|min|hour)s? /.exec(t);
  if (iv) {
    interval = { n: iv[1] ? Number(iv[1]) : 1, unit: iv[2] === "min" ? "minute" : (iv[2] as "second" | "minute" | "hour") };
    t = t.replace(iv[0], " ");
    const lim = interval.unit === "hour" ? 23 : 59;
    if (interval.n < 1 || interval.n > lim)
      return fail(`The step ${interval.n} is out of range (1-${lim}).`, `ជំហាន ${interval.n} ក្រៅជួរ (1-${lim})។`);
  }
  let range: [number, number] | null = null;
  const rg = / (?:between|from) (\d{1,2})(?::\d{2})? ?(am|pm)? (?:and|to|until|-) (\d{1,2})(?::\d{2})? ?(am|pm)? /.exec(t);
  if (rg) {
    const a = hour24(Number(rg[1]), rg[2]);
    const b = hour24(Number(rg[3]), rg[4] ?? (rg[2] && Number(rg[3]) < 12 ? rg[2] : undefined));
    if (a === null || b === null || a > b)
      return fail("The hour range is not valid (use 9am to 5pm or 8 to 18).", "ជួរម៉ោងមិនត្រឹមត្រូវ (ប្រើ 9am ដល់ 5pm ឬ 8 ដល់ 18)។");
    range = [a, b];
    t = t.replace(rg[0], " ");
  }
  const times: { h: number; m: number }[] = [];
  const tr = / (?:at )?(\d{1,2}):(\d{2}) ?(am|pm)? | at (\d{1,2}) ?(am|pm)? | (\d{1,2}) ?(am|pm) /g;
  let m: RegExpExecArray | null;
  const rest = t;
  while ((m = tr.exec(rest))) {
    const h = hour24(Number(m[1] ?? m[4] ?? m[6]), m[3] ?? m[5] ?? m[7]);
    const mi = m[2] ? Number(m[2]) : 0;
    if (h === null || mi > 59) return fail(`"${m[0].trim()}" is not a valid time.`, `"${m[0].trim()}" មិនមែនជាម៉ោងត្រឹមត្រូវទេ។`);
    times.push({ h, m: mi });
    t = t.replace(m[0], " ");
    tr.lastIndex = Math.max(0, tr.lastIndex - m[0].length);
    break;
  }
  // further times joined by "and" or commas after the first one: "at 8am and 6pm"
  const more = [...t.matchAll(/ (\d{1,2})(?::(\d{2}))? ?(am|pm) /g)];
  for (const x of more) {
    const h = hour24(Number(x[1]), x[3]);
    if (h === null) return fail(`"${x[0].trim()}" is not a valid time.`, `"${x[0].trim()}" មិនមែនជាម៉ោងត្រឹមត្រូវទេ។`);
    times.push({ h, m: x[2] ? Number(x[2]) : 0 });
    t = t.replace(x[0], " ");
  }
  if (/ twice a day | twice daily /.test(t) && times.length === 0) {
    times.push({ h: 0, m: 0 }, { h: 12, m: 0 });
    notes.push(["'Twice a day' was read as 00:00 and 12:00.", "'Twice a day' ត្រូវបានយល់ថា 00:00 និង 12:00។"]);
  }
  // weekdays
  const dset = new Set<number>();
  if (/ (?:week ?days?|business days?|working days?) /.test(t)) for (let d = 1; d <= 5; d += 1) dset.add(d);
  if (/ (?:week ?ends?) /.test(t)) {
    dset.add(0);
    dset.add(6);
  }
  const rangeDays = /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]* (?:to|through|-|until) (mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/.exec(t);
  if (rangeDays) {
    let d = DAYS[rangeDays[1]];
    const e = DAYS[rangeDays[2]];
    for (let i = 0; i < 7; i += 1) {
      dset.add(d);
      if (d === e) break;
      d = (d + 1) % 7;
    }
  } else for (const w of t.split(" ")) if (Object.prototype.hasOwnProperty.call(DAYS, w)) dset.add(DAYS[w]);
  if (dset.size) dow = [...dset].sort((a, b) => a - b).join(",");
  // months and days of month
  const ms = t.split(" ").filter((w) => w in MONTHS && !(w === "may" && !/ (in|of|every) may /.test(t)));
  if (ms.length) month = [...new Set(ms.map((w) => MONTHS[w]))].sort((a, b) => a - b).join(",");
  const ords = [...t.matchAll(/ (?:the )?(\d{1,2})(?:st|nd|rd|th) /g)].map((x) => Number(x[1]));
  if (/ last day /.test(t)) {
    dialect = "quartz";
    dom = "L";
    notes.push([
      "'Last day of the month' needs Quartz-style L; plain cron cannot express it.",
      "'ថ្ងៃចុងក្រោយនៃខែ' ត្រូវការ L បែប Quartz ហើយ cron ធម្មតាមិនអាចបង្ហាញបានទេ។",
    ]);
  } else if (ords.length) {
    if (ords.some((n) => n < 1 || n > 31)) return fail("A day of the month must be 1-31.", "ថ្ងៃក្នុងខែត្រូវតែ 1-31។");
    dom = [...new Set(ords)].sort((a, b) => a - b).join(",");
  } else if (/ first day /.test(t)) dom = "1";
  if (/ (?:every )?quarter(?:ly)? /.test(t)) {
    month = "1,4,7,10";
    if (dom === "*") dom = "1";
  }
  if (/ (?:yearly|annually|every year) /.test(t)) {
    if (month === "*") month = "1";
    if (dom === "*") dom = "1";
  }
  if (/ monthly | every month /.test(t) && dom === "*") dom = "1";
  if (/ weekly | every week /.test(t) && dow === "*") dow = "1";
  const recognised =
    interval ||
    times.length ||
    dset.size ||
    ms.length ||
    ords.length ||
    /\b(daily|every day|first day|last day|weekly|monthly|yearly|annually|quarter|twice)\b/.test(t) ||
    range;
  if (!recognised)
    return fail(
      "I could not read that phrase. Forms I know: " + NL_FORMS.join(" ; "),
      "ខ្ញុំមិនអាចអានឃ្លានោះបានទេ។ ទម្រង់ដែលខ្ញុំស្គាល់៖ " + NL_FORMS.join(" ; "),
    );
  // compose minute / hour
  const sameMinute = times.every((x) => x.m === times[0]?.m);
  if (interval?.unit === "second") {
    dialect = dialect === "quartz" ? "quartz" : "cron6";
    const sec = interval.n === 1 ? "*" : `*/${interval.n}`;
    const h = range ? `${range[0]}-${range[1]}` : "*";
    const line =
      dialect === "quartz"
        ? `${sec} * ${h} ${dom === "*" ? "?" : dom} ${month} ${dom === "*" ? dow : "?"}`
        : `${sec} * ${h} ${dom} ${month} ${dow}`;
    notes.push([
      "Seconds need a 6-field dialect (Quartz, Spring, Azure, or a cron with seconds); classic 5-field cron cannot do this.",
      "វិនាទីត្រូវការគ្រាមភាសា 6 វាល (Quartz, Spring, Azure ឬ cron ដែលមានវិនាទី) ហើយ cron 5 វាលបុរាណមិនអាចធ្វើបានទេ។",
    ]);
    return { ok: true, line, dialect, notes };
  }
  if (interval?.unit === "minute") {
    minute = interval.n === 1 ? "*" : `*/${interval.n}`;
    hour = range ? `${range[0]}-${range[1]}` : times.length ? [...new Set(times.map((x) => x.h))].join(",") : "*";
    if (range)
      notes.push([
        `'Between' was read as hours ${range[0]} to ${range[1]} inclusive: the last hour runs up to ${range[1]}:59.`,
        `'Between' ត្រូវបានយល់ថាម៉ោង ${range[0]} ដល់ ${range[1]} រួមបញ្ចូល៖ ម៉ោងចុងក្រោយដំណើរការដល់ ${range[1]}:59។`,
      ]);
    if (interval.n > 1 && 60 % interval.n !== 0)
      notes.push([
        `${interval.n} does not divide 60, so the gap shrinks at the top of each hour.`,
        `${interval.n} មិនចែក 60 ដាច់ ដូច្នេះចន្លោះតូចជាងនៅដើមម៉ោងនីមួយៗ។`,
      ]);
  } else if (interval?.unit === "hour") {
    minute = times[0] ? String(times[0].m) : "0";
    hour =
      interval.n === 1 ? (range ? `${range[0]}-${range[1]}` : "*") : range ? `${range[0]}-${range[1]}/${interval.n}` : `*/${interval.n}`;
  } else if (times.length) {
    if (!sameMinute)
      return fail(
        "The times have different minutes. Cron needs one expression per distinct minute: describe them as separate schedules.",
        "ម៉ោងមាននាទីខុសគ្នា។ cron ត្រូវការកន្សោមមួយសម្រាប់នាទីនីមួយៗ សូមពិពណ៌នាជាកាលវិភាគដាច់ដោយឡែក។",
      );
    minute = String(times[0].m);
    hour = [...new Set(times.map((x) => x.h))].sort((a, b) => a - b).join(",");
  } else {
    minute = "0";
    hour = range ? `${range[0]}` : "0";
    notes.push(["No time was given, so 00:00 was assumed.", "មិនបានផ្តល់ម៉ោងទេ ដូច្នេះសន្មតថា 00:00។"]);
  }
  if (dialect === "quartz") return { ok: true, line: `0 ${minute} ${hour} ${dom} ${month} ${dom === "L" ? "?" : dow}`, dialect, notes };
  return { ok: true, line: `${minute} ${hour} ${dom} ${month} ${dow}`, dialect, notes };
}
