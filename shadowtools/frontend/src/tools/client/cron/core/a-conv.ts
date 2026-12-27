/* Converters beyond the dialect writer: verification of a conversion, systemd OnCalendar, Windows schtasks, RRULE (RFC 5545) and the data forms. */
import { compress, type Conversion } from "./cron-format";
import { nextRuns } from "./cron-next";
import { parseCron, type Cron } from "./cron-parse";
import type { DialectId } from "./cron-dialects";
import { getZone, UTC, type Zone } from "./cron-zone";
import type { Pair } from "./spec";

export type Verify = { status: "same" | "differs" | "na"; detail: Pair };

const zoneOf = (c: Cron): Zone => (c.tz ? (getZone(c.tz) ?? UTC) : UTC);

/** Compares the first run times of the source schedule with those of the converted expressions, parsed in the target dialect. */
export function verifyExprs(
  c: Cron,
  exprs: string[],
  target: DialectId | "systemd",
  reparse?: (e: string) => Cron | null,
  from = Date.UTC(2026, 0, 15, 12),
  n = 60,
): Verify {
  const zone = zoneOf(c);
  const parsed: Cron[] = [];
  for (const e of exprs) {
    const x =
      target === "systemd" ? (reparse?.(e) ?? null) : (parseCron(e.replace(/^CRON_TZ=\S+\s+/, ""), target as DialectId).cron ?? null);
    if (!x)
      return {
        status: "na",
        detail: ["The result could not be read back, so it was not verified.", "មិនអាចអានលទ្ធផលត្រឡប់មកវិញបានទេ ដូច្នេះមិនបានផ្ទៀងផ្ទាត់។"],
      };
    parsed.push(x);
  }
  const a = nextRuns(c, from, n, { zone }).map((r) => r.utc);
  const set = new Set<number>();
  for (const p of parsed) for (const r of nextRuns(p, from, n, { zone })) set.add(r.utc);
  const b = [...set].sort((x, y) => x - y).slice(0, a.length);
  const same = a.length === b.length && a.every((v, i) => v === b[i]);
  return same
    ? {
        status: "same",
        detail: [
          `Checked: the next ${a.length} run times are identical in the source and in the result.`,
          `បានពិនិត្យ៖ ម៉ោងដំណើរការបន្ទាប់ ${a.length} ដូចគ្នាក្នុងប្រភព និងលទ្ធផល។`,
        ],
      }
    : {
        status: "differs",
        detail: [
          `WARNING: the run times differ (first difference at ${new Date(a.find((v, i) => v !== b[i]) ?? a[0] ?? 0).toISOString()}). Do not use the result without review.`,
          `ព្រមាន៖ ម៉ោងដំណើរការខុសគ្នា។ កុំប្រើលទ្ធផលដោយមិនពិនិត្យ។`,
        ],
      };
}

export type { Conversion };

// ------------------------------------------------------------------------------------------------- systemd
const SD_DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number, w = 2) => String(n).padStart(w, "0");

function sdList(values: number[], lo: number, hi: number, w: number, star: boolean, names?: string[]): string {
  if (star || values.length === 0) return "*";
  const vs = [...values].sort((a, b) => a - b);
  const fmt = (v: number) => (names ? names[v] : pad(v, w));
  if (vs.length >= 4 && vs.length > 1) {
    const s = vs[1] - vs[0];
    if (s >= 2 && vs.every((v, i) => v === vs[0] + i * s) && vs[vs.length - 1] + s > hi) return `${fmt(vs[0])}/${s}`;
  }
  const out: string[] = [];
  for (let i = 0; i < vs.length;) {
    let j = i;
    while (j + 1 < vs.length && vs[j + 1] === vs[j] + 1) j += 1;
    if (j - i >= 2) out.push(`${fmt(vs[i])}..${fmt(vs[j])}`);
    else for (let k = i; k <= j; k += 1) out.push(fmt(vs[k]));
    i = j + 1;
  }
  void lo;
  return out.join(",");
}

export type SdResult = { ok: true; lines: string[]; notes: Pair[] } | { ok: false; reason: Pair };

export function toOnCalendar(c: Cron, zone: string | null): SdResult {
  const notes: Pair[] = [];
  const f = c.fields;
  if (
    c.domX.lastWeekday ||
    c.domX.nearest.length ||
    c.dowX.nth.length ||
    c.dowX.last.length ||
    c.domX.lastOffsets.length > 1 ||
    (c.domX.last && c.domX.lastOffsets.length)
  )
    return {
      ok: false,
      reason: [
        "systemd OnCalendar has no W (nearest weekday), # (nth weekday) or last weekday of month; only the last day (~01) and the n-th day from the end (~0n) exist.",
        "systemd OnCalendar គ្មាន W # ឬថ្ងៃធ្វើការចុងក្រោយនៃខែទេ មានតែថ្ងៃចុងក្រោយ (~01) និងថ្ងៃទី n ពីចុង (~0n)។",
      ],
    };
  const domStar = f.dom.star || f.dom.question;
  const dowStar = f.dow.star || f.dow.question;
  const special = c.domX.last || c.domX.lastOffsets.length > 0;
  const domText = special ? `~${pad(c.domX.last ? 1 : c.domX.lastOffsets[0] + 1)}` : domStar ? "*" : sdList(f.dom.values, 1, 31, 2, false);
  const month = f.month.star ? "*" : sdList(f.month.values, 1, 12, 2, false);
  const year = f.year.star || !c.hasYear ? "*" : sdList(f.year.values, 1970, 2199, 4, false);
  const time = `${sdList(f.hour.values, 0, 23, 2, f.hour.star)}:${sdList(f.minute.values, 0, 59, 2, f.minute.star)}:${sdList(f.second.values, 0, 59, 2, f.second.star)}`;
  const dowName = dowStar ? "" : `${sdList(f.dow.values, 0, 6, 1, false, SD_DOW)} `;
  const sep = special ? "" : "-";
  const date = (d: string) => `${year}-${month}${sep}${d}`;
  const lines: string[] = [];
  const domRestricted = !domStar || special;
  const orRule =
    domRestricted &&
    !dowStar &&
    c.dialect !== "quartz" &&
    c.dialect !== "spring" &&
    c.dialect !== "eventbridge" &&
    c.dialect !== "azure" &&
    !f.dom.starFlag &&
    !f.dow.starFlag;
  if (orRule) {
    lines.push(`${dowName}${date("*")} ${time}`, `${date(domText)} ${time}`);
    notes.push([
      "Both day fields are restricted: classic cron runs when EITHER matches, which in systemd needs two OnCalendar= lines (each line adds a trigger). Use both.",
      "វាលថ្ងៃទាំងពីរមានកំណត់៖ cron បុរាណដំណើរការពេលណាមួយត្រូវ ដែលក្នុង systemd ត្រូវការបន្ទាត់ OnCalendar= ពីរ (បន្ទាត់នីមួយៗបន្ថែម trigger)។ សូមប្រើទាំងពីរ។",
    ]);
  } else lines.push(`${dowName}${date(domText)} ${time}`);
  const z = zone ?? c.tz;
  if (z) {
    for (let i = 0; i < lines.length; i += 1) lines[i] = `${lines[i]} ${z}`;
    notes.push([
      "A time zone at the end of OnCalendar needs a recent systemd (v235+ for UTC, IANA names depend on the version); check with systemd-analyze calendar.",
      "តំបន់ម៉ោងនៅចុង OnCalendar ត្រូវការ systemd ថ្មី (v235+ សម្រាប់ UTC ឈ្មោះ IANA អាស្រ័យលើកំណែ) សូមពិនិត្យជាមួយ systemd-analyze calendar។",
    ]);
  }
  return { ok: true, lines, notes };
}

// ------------------------------------------------------------------------------------------------- Windows schtasks
export type WinResult = { ok: true; commands: string[]; notes: Pair[] } | { ok: false; reason: Pair };
const WD = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MN = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function toSchtasks(c: Cron, name: string, command: string): WinResult {
  const f = c.fields;
  const notes: Pair[] = [
    [
      "Windows Task Scheduler runs in the computer's local time zone and has no cron syntax: the commands only approximate the schedule shape.",
      "Windows Task Scheduler ដំណើរការតាមតំបន់ម៉ោងក្នុងម៉ាស៊ីន ហើយគ្មានវាក្យសម្ព័ន្ធ cron ទេ៖ ពាក្យបញ្ជាខាងក្រោមគ្រាន់តែប្រហែលរូបរាងកាលវិភាគ។",
    ],
  ];
  const no = (en: string, kh: string): WinResult => ({ ok: false, reason: [en, kh] });
  if (c.domX.last || c.domX.lastOffsets.length || c.domX.lastWeekday || c.domX.nearest.length || c.dowX.nth.length || c.dowX.last.length)
    return no(
      "L, W and # cannot be written with schtasks (use the GUI trigger 'Monthly, last day' or a scheduled wrapper).",
      "L W និង # មិនអាចសរសេរជាមួយ schtasks បានទេ (ប្រើ trigger GUI 'Monthly, last day' ឬ wrapper តាមកាលវិភាគ)។",
    );
  if (c.hasYear && !f.year.star)
    return no("A year restriction cannot be written with schtasks.", "ការកំណត់ឆ្នាំមិនអាចសរសេរជាមួយ schtasks បានទេ។");
  if (f.second.values.length !== 1 || f.second.values[0] !== 0)
    return no("Task Scheduler cannot run on seconds other than 0.", "Task Scheduler មិនអាចដំណើរការលើវិនាទីក្រៅពី 0 បានទេ។");
  const domStar = f.dom.star || f.dom.question;
  const dowStar = f.dow.star || f.dow.question;
  const monStar = f.month.star;
  if (!domStar && !dowStar)
    return no(
      "Both day fields are restricted; Task Scheduler cannot combine them like cron.",
      "វាលថ្ងៃទាំងពីរមានកំណត់ Task Scheduler មិនអាចបញ្ចូលវាដូច cron បានទេ។",
    );
  const tn = name.replace(/[^A-Za-z0-9_-]/g, "_") || "CronTask";
  const tr = command.replace(/"/g, '\\"');
  const mins = f.minute.values;
  const hours = f.hour.values;
  const prog = (vs: number[], size: number) =>
    vs.length >= 2 && vs[0] === 0 && vs.every((v, i) => v === i * (vs[1] - vs[0])) && vs[vs.length - 1] + (vs[1] - vs[0]) >= size;
  if (f.hour.star && domStar && dowStar && monStar && (mins.length === 60 || prog(mins, 60))) {
    const s = mins.length === 60 ? 1 : mins[1] - mins[0];
    return { ok: true, commands: [`schtasks /Create /TN "${tn}" /TR "${tr}" /SC MINUTE /MO ${s}`], notes };
  }
  if (mins.length === 1 && domStar && dowStar && monStar && (f.hour.star || prog(hours, 24))) {
    const s = f.hour.star ? 1 : hours[1] - hours[0];
    return { ok: true, commands: [`schtasks /Create /TN "${tn}" /TR "${tr}" /SC HOURLY /MO ${s} /ST 00:${pad(mins[0])}`], notes };
  }
  if (mins.length * hours.length > 48)
    return no(
      "More than 48 times of day: write it with a repeat interval in the task trigger instead.",
      "លើស 48 ម៉ោងក្នុងថ្ងៃ៖ សរសេរជាមួយចន្លោះដដែលៗក្នុង trigger របស់កិច្ចការជំនួស។",
    );
  if (!dowStar && !monStar)
    return no(
      "Weekdays together with specific months cannot be written with one schtasks command.",
      "ថ្ងៃក្នុងសប្តាហ៍រួមជាមួយខែជាក់លាក់ មិនអាចសរសេរជាមួយពាក្យបញ្ជា schtasks មួយបានទេ។",
    );
  const cmds: string[] = [];
  for (const h of hours)
    for (const m of mins) {
      const st = `${pad(h)}:${pad(m)}`;
      const suffix = hours.length * mins.length > 1 ? `_${pad(h)}${pad(m)}` : "";
      let sc = `/SC DAILY`;
      if (!dowStar) sc = `/SC WEEKLY /D ${f.dow.values.map((d) => WD[d]).join(",")}`;
      else if (!domStar)
        sc = `/SC MONTHLY /D ${f.dom.values.join(",")}${monStar ? "" : ` /M ${f.month.values.map((x) => MN[x - 1]).join(",")}`}`;
      else if (!monStar) sc = `/SC MONTHLY /D * /M ${f.month.values.map((x) => MN[x - 1]).join(",")}`;
      cmds.push(`schtasks /Create /TN "${tn}${suffix}" /TR "${tr}" ${sc} /ST ${st}`);
    }
  if (cmds.length > 1)
    notes.push([`${cmds.length} tasks are needed (one per time of day).`, `ត្រូវការកិច្ចការ ${cmds.length} (មួយសម្រាប់ម៉ោងនីមួយៗ)។`]);
  return { ok: true, commands: cmds, notes };
}

// ------------------------------------------------------------------------------------------------- RRULE
const BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
export type RuleResult = { ok: true; rules: string[]; notes: Pair[] } | { ok: false; reason: Pair };

export function toRRule(c: Cron): RuleResult {
  const f = c.fields;
  const notes: Pair[] = [];
  if (c.domX.lastWeekday || c.domX.nearest.length)
    return { ok: false, reason: ["W (nearest weekday) has no RRULE equivalent.", "W (ថ្ងៃធ្វើការជិតបំផុត) គ្មាន RRULE ស្មើគ្នាទេ។"] };
  if (c.hasYear && !f.year.star)
    notes.push([
      "The year restriction cannot be part of the rule; add UNTIL or COUNT yourself.",
      "ការកំណត់ឆ្នាំមិនអាចជាផ្នែកនៃច្បាប់ទេ សូមបន្ថែម UNTIL ឬ COUNT ដោយខ្លួនឯង។",
    ]);
  const domStar = f.dom.star || f.dom.question;
  const dowStar = f.dow.star || f.dow.question;
  const time = `BYHOUR=${f.hour.values.join(",")};BYMINUTE=${f.minute.values.join(",")};BYSECOND=${f.second.values.join(",")}`;
  const mon = f.month.star ? "" : `;BYMONTH=${f.month.values.join(",")}`;
  const domPart: string[] = [];
  if (c.domX.last) domPart.push("-1");
  for (const n of c.domX.lastOffsets) domPart.push(String(-(n + 1)));
  if (!domStar) domPart.push(...f.dom.values.map(String));
  const dowPart: string[] = [];
  if (!dowStar) dowPart.push(...f.dow.values.map((d) => BYDAY[d]));
  for (const t of c.dowX.nth) dowPart.push(`${t.n}${BYDAY[t.dow]}`);
  for (const w of c.dowX.last) dowPart.push(`-1${BYDAY[w]}`);
  const rule = (extra: string) => `FREQ=DAILY${mon}${extra};${time}`;
  const rules: string[] = [];
  const orRule =
    domPart.length &&
    dowPart.length &&
    c.dialect !== "quartz" &&
    c.dialect !== "spring" &&
    c.dialect !== "eventbridge" &&
    c.dialect !== "azure" &&
    !f.dom.starFlag &&
    !f.dow.starFlag;
  if (orRule) {
    rules.push(rule(`;BYMONTHDAY=${domPart.join(",")}`), rule(`;BYDAY=${dowPart.join(",")}`));
    notes.push([
      "Both day fields are restricted: cron runs when EITHER matches, so two RRULE lines are needed (iCalendar allows several RRULEs, but many calendar apps read only the first).",
      "វាលថ្ងៃទាំងពីរមានកំណត់៖ cron ដំណើរការពេលណាមួយត្រូវ ដូច្នេះត្រូវការ RRULE ពីរបន្ទាត់ (iCalendar អនុញ្ញាត RRULE ច្រើន ប៉ុន្តែកម្មវិធីប្រតិទិនជាច្រើនអានតែមួយ)។",
    ]);
  } else {
    let extra = "";
    if (domPart.length && !dowPart.length) extra = `;BYMONTHDAY=${domPart.join(",")}`;
    else if (dowPart.length && !domPart.length)
      extra = dowPart.some((p) => /\d[A-Z]/.test(p)) ? `;BYDAY=${dowPart.join(",")}` : `;BYDAY=${dowPart.join(",")}`;
    else if (dowPart.length && domPart.length) extra = `;BYMONTHDAY=${domPart.join(",")};BYDAY=${dowPart.join(",")}`;
    if (c.dowX.nth.length || c.dowX.last.length) {
      rules.push(`FREQ=MONTHLY${mon}${extra};${time}`);
      notes.push([
        "An nth weekday uses FREQ=MONTHLY so that 3FR means the third Friday of the month.",
        "ថ្ងៃទី n ក្នុងសប្តាហ៍ប្រើ FREQ=MONTHLY ដើម្បីឱ្យ 3FR មានន័យថាថ្ងៃសុក្រទី 3 នៃខែ។",
      ]);
    } else rules.push(rule(extra));
  }
  return { ok: true, rules, notes };
}

export type CronFromRule = { ok: true; line: string; dialect: DialectId; notes: Pair[] } | { ok: false; reason: Pair };

/** Reads a RRULE (and an optional DTSTART time) into a cron line. Only rules that cron can state exactly are accepted. */
export function fromRRule(text: string): CronFromRule {
  const body = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rl = body.find((l) => /^RRULE:/i.test(l)) ?? body.find((l) => /FREQ=/i.test(l));
  if (!rl) return { ok: false, reason: ["No RRULE with FREQ= found.", "រកមិនឃើញ RRULE ដែលមាន FREQ= ទេ។"] };
  const kv: Record<string, string> = {};
  for (const part of rl.replace(/^RRULE:/i, "").split(";")) {
    const [k, ...v] = part.split("=");
    if (k) kv[k.toUpperCase()] = v.join("=").toUpperCase();
  }
  const notes: Pair[] = [];
  const no = (en: string, kh: string): CronFromRule => ({ ok: false, reason: [en, kh] });
  const freq = kv.FREQ;
  const interval = kv.INTERVAL ? Number(kv.INTERVAL) : 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 1000)
    return no("INTERVAL must be a whole number.", "INTERVAL ត្រូវតែជាចំនួនគត់។");
  for (const bad of ["BYSETPOS", "BYWEEKNO", "BYYEARDAY", "WKST", "RDATE", "EXDATE"])
    if (kv[bad] !== undefined) return no(`${bad} cannot be expressed in cron.`, `${bad} មិនអាចបង្ហាញក្នុង cron បានទេ។`);
  if (kv.COUNT || kv.UNTIL)
    notes.push([
      "COUNT/UNTIL (the end of the rule) cannot be expressed in cron: the schedule would run forever. Stop the job yourself.",
      "COUNT/UNTIL (ចុងនៃច្បាប់) មិនអាចបង្ហាញក្នុង cron បានទេ កាលវិភាគនឹងដំណើរការជារៀងរហូត។ សូមបញ្ឈប់ការងារដោយខ្លួនឯង។",
    ]);
  const dt = /DTSTART[^:]*:(\d{8})T(\d{2})(\d{2})(\d{2})/i.exec(text);
  const list = (s: string | undefined) => (s ? s.split(",").map(Number) : null);
  let hours = list(kv.BYHOUR);
  let minutes = list(kv.BYMINUTE);
  const seconds = list(kv.BYSECOND);
  if (seconds && !(seconds.length === 1 && seconds[0] === 0))
    return no("Seconds other than 0 need a seconds field (Quartz, Spring).", "វិនាទីក្រៅពី 0 ត្រូវការវាលវិនាទី (Quartz, Spring)។");
  const dtH = dt ? Number(dt[2]) : null;
  const dtM = dt ? Number(dt[3]) : null;
  const mon = kv.BYMONTH ? kv.BYMONTH : "*";
  const md = kv.BYMONTHDAY;
  let dow = "*";
  let dialect: DialectId = "unix";
  let dom = md ?? "*";
  if (kv.BYDAY) {
    const parts = kv.BYDAY.split(",");
    const nth = parts.filter((p) => /^-?\d/.test(p));
    if (nth.length) {
      if (kv.FREQ !== "MONTHLY" || nth.length !== parts.length)
        return no(
          "An nth weekday can only be converted with FREQ=MONTHLY and only nth weekdays in BYDAY.",
          "ថ្ងៃទី n ក្នុងសប្តាហ៍អាចបម្លែងបានតែជាមួយ FREQ=MONTHLY និងមានតែថ្ងៃទី n ក្នុង BYDAY។",
        );
      dialect = "quartz";
      dow = parts
        .map((p) => {
          const m = /^(-?\d)([A-Z]{2})$/.exec(p);
          return m ? (m[1] === "-1" ? `${BYDAY.indexOf(m[2]) + 1}L` : `${BYDAY.indexOf(m[2]) + 1}#${m[1]}`) : "";
        })
        .join(",");
      if (parts.length > 1)
        return no("Several nth weekdays cannot be combined in one Quartz field.", "ថ្ងៃទី n ច្រើនមិនអាចបញ្ចូលក្នុងវាល Quartz មួយបានទេ។");
      dom = "?";
    } else if (parts.every((p) => BYDAY.includes(p)))
      dow = parts
        .map((p) => BYDAY.indexOf(p))
        .sort((a, b) => a - b)
        .join(",");
    else return no("BYDAY has a value cron cannot read.", "BYDAY មានតម្លៃដែល cron មិនអាចអាន។");
  }
  if (dom.includes("-")) {
    if (dom === "-1") {
      dialect = "quartz";
      dom = "L";
    } else return no("Negative BYMONTHDAY other than -1 is not supported here.", "BYMONTHDAY អវិជ្ជមានក្រៅពី -1 មិនគាំទ្រនៅទីនេះទេ។");
  }
  if (freq === "MINUTELY") {
    if (60 % interval !== 0)
      return no(
        `INTERVAL=${interval} minutes does not divide 60: cron would restart every hour with a shorter gap.`,
        `INTERVAL=${interval} នាទីមិនចែក 60 ដាច់ cron នឹងចាប់ផ្តើមឡើងវិញរាល់ម៉ោងដោយចន្លោះខ្លី។`,
      );
    minutes = [interval];
    return build(interval === 1 ? "*" : `*/${interval}`, hours ? hours.join(",") : "*", dom, mon, dow, dialect, notes);
  }
  if (freq === "HOURLY") {
    if (24 % interval !== 0) return no(`INTERVAL=${interval} hours does not divide 24.`, `INTERVAL=${interval} ម៉ោងមិនចែក 24 ដាច់។`);
    const mi = minutes ?? [dtM ?? 0];
    return build(mi.join(","), interval === 1 ? "*" : `*/${interval}`, dom, mon, dow, dialect, notes);
  }
  if (freq === "DAILY" || freq === "WEEKLY" || freq === "MONTHLY" || freq === "YEARLY") {
    if (interval !== 1)
      return no(
        `INTERVAL=${interval} for ${freq} (every ${interval}nd period) cannot be written in cron: use a wrapper that checks the date.`,
        `INTERVAL=${interval} សម្រាប់ ${freq} មិនអាចសរសេរក្នុង cron បានទេ ប្រើ wrapper ដែលពិនិត្យកាលបរិច្ឆេទ។`,
      );
    hours = hours ?? [dtH ?? 0];
    minutes = minutes ?? [dtM ?? 0];
    if (freq === "WEEKLY" && dow === "*") return no("WEEKLY needs BYDAY (or a DTSTART weekday).", "WEEKLY ត្រូវការ BYDAY។");
    if (freq === "MONTHLY" && dom === "*" && dow === "*") dom = String(dt ? Number(dt[1].slice(6, 8)) : 1);
    let month = mon;
    if (freq === "YEARLY") {
      if (month === "*") month = dt ? String(Number(dt[1].slice(4, 6))) : "1";
      if (dom === "*" && dow === "*") dom = dt ? String(Number(dt[1].slice(6, 8))) : "1";
    }
    if (!kv.BYHOUR && !kv.BYMINUTE && !dt) notes.push(["No time was given: 00:00 was used.", "មិនបានផ្តល់ម៉ោងទេ៖ ប្រើ 00:00។"]);
    return build(minutes.join(","), hours.join(","), dom, month, dow, dialect, notes);
  }
  return no(
    "Only FREQ=MINUTELY, HOURLY, DAILY, WEEKLY, MONTHLY and YEARLY can be converted.",
    "អាចបម្លែងបានតែ FREQ=MINUTELY HOURLY DAILY WEEKLY MONTHLY និង YEARLY។",
  );
}
function build(mi: string, ho: string, dom: string, mo: string, dw: string, dialect: DialectId, notes: Pair[]): CronFromRule {
  const line =
    dialect === "quartz"
      ? `0 ${mi} ${ho} ${dom === "*" && dw !== "*" ? "?" : dom} ${mo} ${dw === "*" && dom !== "*" && dom !== "?" ? "?" : dw}`
      : `${mi} ${ho} ${dom} ${mo} ${dw}`;
  return { ok: true, line, dialect, notes };
}

// ------------------------------------------------------------------------------------------------- data forms
export function fieldData(c: Cron) {
  const d = (k: keyof Cron["fields"]) => ({
    text: c.fields[k].text,
    wildcard: c.fields[k].star,
    values: c.fields[k].star || c.fields[k].values.length > 60 ? undefined : c.fields[k].values,
    count: c.fields[k].values.length,
  });
  return {
    minute: d("minute"),
    hour: d("hour"),
    dayOfMonth: d("dom"),
    month: d("month"),
    dayOfWeek: d("dow"),
    ...(c.hasSeconds ? { second: d("second") } : {}),
    ...(c.hasYear ? { year: d("year") } : {}),
  };
}

/** A small YAML writer for plain objects, arrays and scalars. */
export function toYaml(v: unknown, indent = 0): string {
  const pad2 = "  ".repeat(indent);
  const scalar = (x: unknown): string => {
    if (x === null || x === undefined) return "null";
    if (typeof x === "number" || typeof x === "boolean") return String(x);
    const s = String(x);
    return /^[A-Za-z0-9_./@:+ -]+$/.test(s) && !/^(true|false|null|yes|no|on|off|~|[0-9.e+-]+)$/i.test(s) && !/^[-?:@ ]|:$| $/.test(s)
      ? s
      : JSON.stringify(s);
  };
  if (Array.isArray(v)) {
    if (!v.length) return `${pad2}[]`;
    return v.map((x) => (x && typeof x === "object" ? `${pad2}-\n${toYaml(x, indent + 1)}` : `${pad2}- ${scalar(x)}`)).join("\n");
  }
  if (v && typeof v === "object") {
    const e = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    if (!e.length) return `${pad2}{}`;
    return e
      .map(([k, x]) =>
        x && typeof x === "object"
          ? Array.isArray(x) && !x.length
            ? `${pad2}${k}: []`
            : `${pad2}${k}:\n${toYaml(x, indent + 1)}`
          : `${pad2}${k}: ${scalar(x)}`,
      )
      .join("\n");
  }
  return `${pad2}${scalar(v)}`;
}
export { compress };
