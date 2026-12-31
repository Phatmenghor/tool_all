/* Human readable descriptions of a parsed Cron in English and Khmer. Every phrase is built as a Pair [en, kh]. */
import { DIALECTS, type FieldKey } from "./cron-dialects";
import type { Cron, Fld, Item } from "./cron-parse";
import type { Pair } from "./spec";

export const DOW_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const DOW_KH = ["អាទិត្យ", "ច័ន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"] as const;
export const MONTH_EN = [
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
] as const;
export const MONTH_KH = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"] as const;

const list = (xs: readonly string[], lang: 0 | 1): string => {
  const and = lang === 0 ? "and" : "និង";
  if (xs.length <= 1) return xs.join("");
  if (lang === 1) return `${xs.slice(0, -1).join(" ")} ${and} ${xs[xs.length - 1]}`;
  return `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}`;
};
const pairList = (xs: readonly Pair[]): Pair => [
  list(
    xs.map((x) => x[0]),
    0,
  ),
  list(
    xs.map((x) => x[1]),
    1,
  ),
];
const two = (n: number) => String(n).padStart(2, "0");
const ord = (n: number): string => {
  const s = n % 100;
  if (s >= 11 && s <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
};

/** Contiguous groups of ascending values: [[1,5],[7,7]]. */
export function groups(values: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const v of values) {
    const last = out[out.length - 1];
    if (last && last[1] + 1 === v) last[1] = v;
    else out.push([v, v]);
  }
  return out;
}

function stepOf(f: Fld): { step: number; from: number; to: number } | null {
  if (f.items.length !== 1) return null;
  const it = f.items[0];
  if (it.step && (it.kind === "step" || it.kind === "startStep" || it.kind === "rangeStep" || it.kind === "hash"))
    return { step: it.step, from: it.from ?? 0, to: it.to ?? 0 };
  return null;
}

const isZeroSecond = (c: Cron) => c.fields.second.values.length === 1 && c.fields.second.values[0] === 0;

/** Phrase for the seconds field (empty pair when seconds are fixed at 0). */
function secondsPhrase(c: Cron): Pair | null {
  if (isZeroSecond(c)) return null;
  const f = c.fields.second;
  if (f.star) return ["every second", "រាល់វិនាទី"];
  const st = stepOf(f);
  if (st) return [`every ${st.step} seconds`, `រាល់ ${st.step} វិនាទី`];
  const v = f.values.map(String);
  return [`at second ${list(v, 0)}`, `នៅវិនាទីទី ${list(v, 1)}`];
}

function timesList(hours: readonly number[], minutes: readonly number[]): string[] {
  const out: string[] = [];
  for (const h of hours) for (const m of minutes) out.push(`${two(h)}:${two(m)}`);
  return out;
}

/** Phrase for the time of day. */
function timePhrase(c: Cron): Pair {
  const { minute: m, hour: h } = c.fields;
  const sec = secondsPhrase(c);
  const mStep = stepOf(m);
  const hStep = stepOf(h);
  let base: Pair;
  const fixedMin = m.values.length;
  if (m.star && h.star) base = ["every minute", "រាល់នាទី"];
  else if (mStep && h.star && mStep.from <= (m.values[0] ?? 0)) {
    base = [`every ${mStep.step} minutes`, `រាល់ ${mStep.step} នាទី`];
    if (m.values[0] !== 0 && m.values[0] !== undefined)
      base = [`${base[0]}, starting at minute ${m.values[0]}`, `${base[1]} ចាប់ពីនាទីទី ${m.values[0]}`];
  } else if (m.star && !h.star) {
    const gs = groups(h.values);
    if (gs.length === 1 && !hStep)
      base = [`every minute from ${two(gs[0][0])}:00 to ${two(gs[0][1])}:59`, `រាល់នាទីចាប់ពី ${two(gs[0][0])}:00 ដល់ ${two(gs[0][1])}:59`];
    else base = [`every minute during hour ${list(h.values.map(String), 0)}`, `រាល់នាទីក្នុងម៉ោង ${list(h.values.map(String), 1)}`];
  } else if (mStep && !h.star) {
    const gs = groups(h.values);
    const every: Pair = [`every ${mStep.step} minutes`, `រាល់ ${mStep.step} នាទី`];
    if (gs.length === 1 && !hStep)
      base = [
        `${every[0]}, between ${two(gs[0][0])}:00 and ${two(gs[0][1])}:59`,
        `${every[1]} ចន្លោះ ${two(gs[0][0])}:00 ដល់ ${two(gs[0][1])}:59`,
      ];
    else base = [`${every[0]}, during hour ${list(h.values.map(String), 0)}`, `${every[1]} ក្នុងម៉ោង ${list(h.values.map(String), 1)}`];
  } else if (!m.star && h.star) {
    base =
      fixedMin === 1
        ? [`at minute ${m.values[0]} of every hour`, `នៅនាទីទី ${m.values[0]} នៃរាល់ម៉ោង`]
        : [`at minutes ${list(m.values.map(String), 0)} of every hour`, `នៅនាទីទី ${list(m.values.map(String), 1)} នៃរាល់ម៉ោង`];
  } else if (hStep && fixedMin === 1) {
    base = [`at minute ${m.values[0]}, every ${hStep.step} hours`, `នៅនាទីទី ${m.values[0]} រាល់ ${hStep.step} ម៉ោង`];
    if (h.values[0] !== 0) base = [`${base[0]} starting at ${two(h.values[0])}:00`, `${base[1]} ចាប់ពី ${two(h.values[0])}:00`];
  } else if (h.values.length * m.values.length <= 8) {
    const t = timesList(h.values, m.values);
    base = [`at ${list(t, 0)}`, `នៅម៉ោង ${list(t, 1)}`];
  } else {
    base = [
      `at minute ${list(m.values.map(String), 0)} past hour ${list(h.values.map(String), 0)}`,
      `នៅនាទីទី ${list(m.values.map(String), 1)} ក្នុងម៉ោង ${list(h.values.map(String), 1)}`,
    ];
  }
  if (!sec) return base;
  return [`${sec[0]}, ${base[0]}`, `${sec[1]} ${base[1]}`];
}

function domItemsPhrase(c: Cron): Pair[] {
  const out: Pair[] = [];
  const f = c.fields.dom;
  if (f.values.length) {
    const st = stepOf(f);
    if (st)
      out.push([`every ${st.step} days of the month starting on day ${f.values[0]}`, `រាល់ ${st.step} ថ្ងៃក្នុងខែ ចាប់ពីថ្ងៃទី ${f.values[0]}`]);
    else {
      const gs = groups(f.values);
      const parts = gs.map(([a, b]) => (a === b ? String(a) : `${a}-${b}`));
      out.push([`day ${list(parts, 0)} of the month`, `ថ្ងៃទី ${list(parts, 1)} នៃខែ`]);
    }
  }
  if (c.domX.last) out.push(["the last day of the month", "ថ្ងៃចុងក្រោយនៃខែ"]);
  if (c.domX.lastWeekday) out.push(["the last weekday of the month", "ថ្ងៃធ្វើការចុងក្រោយនៃខែ"]);
  for (const n of c.domX.lastOffsets)
    out.push([`${n} day${n === 1 ? "" : "s"} before the last day of the month`, `${n} ថ្ងៃមុនថ្ងៃចុងក្រោយនៃខែ`]);
  for (const n of c.domX.nearest) out.push([`the weekday nearest to day ${n} of the month`, `ថ្ងៃធ្វើការជិតបំផុតនឹងថ្ងៃទី ${n} នៃខែ`]);
  return out;
}

function dowItemsPhrase(c: Cron): Pair[] {
  const out: Pair[] = [];
  const f = c.fields.dow;
  const vals = f.values;
  if (vals.length) {
    const gs = groups(vals);
    const names: Pair[] = [];
    for (const [a, b] of gs) {
      if (a === b) names.push([DOW_EN[a], `ថ្ងៃ${DOW_KH[a]}`]);
      else if (b - a === 1) names.push([`${DOW_EN[a]} and ${DOW_EN[b]}`, `ថ្ងៃ${DOW_KH[a]} និងថ្ងៃ${DOW_KH[b]}`]);
      else names.push([`${DOW_EN[a]} through ${DOW_EN[b]}`, `ថ្ងៃ${DOW_KH[a]} ដល់ថ្ងៃ${DOW_KH[b]}`]);
    }
    out.push(pairList(names));
  }
  for (const t of c.dowX.nth) out.push([`the ${ord(t.n)} ${DOW_EN[t.dow]} of the month`, `ថ្ងៃ${DOW_KH[t.dow]}ទី ${t.n} នៃខែ`]);
  for (const w of c.dowX.last) out.push([`the last ${DOW_EN[w]} of the month`, `ថ្ងៃ${DOW_KH[w]}ចុងក្រោយនៃខែ`]);
  return out;
}

function monthPhrase(c: Cron): Pair | null {
  const f = c.fields.month;
  if (f.star || f.values.length === 12) return null;
  const st = stepOf(f);
  if (st)
    return [`every ${st.step} months starting in ${MONTH_EN[f.values[0] - 1]}`, `រាល់ ${st.step} ខែ ចាប់ពីខែ${MONTH_KH[f.values[0] - 1]}`];
  const names: Pair[] = [];
  for (const [a, b] of groups(f.values)) {
    if (a === b) names.push([MONTH_EN[a - 1], `ខែ${MONTH_KH[a - 1]}`]);
    else if (b - a === 1) names.push([`${MONTH_EN[a - 1]} and ${MONTH_EN[b - 1]}`, `ខែ${MONTH_KH[a - 1]} និងខែ${MONTH_KH[b - 1]}`]);
    else names.push([`${MONTH_EN[a - 1]} through ${MONTH_EN[b - 1]}`, `ខែ${MONTH_KH[a - 1]} ដល់ខែ${MONTH_KH[b - 1]}`]);
  }
  const p = pairList(names);
  return [`in ${p[0]}`, `ក្នុង${p[1]}`];
}

function yearPhrase(c: Cron): Pair | null {
  if (!c.hasYear || c.fields.year.star) return null;
  const parts = groups(c.fields.year.values).map(([a, b]) => (a === b ? String(a) : `${a}-${b}`));
  return [`in ${list(parts, 0)}`, `ក្នុងឆ្នាំ ${list(parts, 1)}`];
}

/** Phrase for the day fields (null when every day matches). */
function dayPhrase(c: Cron): Pair | null {
  const dom = c.fields.dom;
  const dow = c.fields.dow;
  const domStar = dom.star || dom.question;
  const dowStar = dow.star || dow.question;
  if (domStar && dowStar) return null;
  const d1 = domStar ? [] : domItemsPhrase(c);
  const d2 = dowStar ? [] : dowItemsPhrase(c);
  const a = pairList(d1);
  const b = pairList(d2);
  if (domStar) return [`on ${b[0]}`, `នៅ${b[1]}`];
  if (dowStar) return [`on ${a[0]}`, `នៅ${a[1]}`];
  const rule = DIALECTS[c.dialect].rule === "and" || dom.starFlag || dow.starFlag ? "and" : "or";
  if (rule === "or") return [`on ${a[0]} and on ${b[0]} (either one matches)`, `នៅ${a[1]} និងនៅ${b[1]} (ត្រូវតែមួយក៏បាន)`];
  return [`on ${a[0]}, only when it is ${b[0]}`, `នៅ${a[1]} តែពេលវាជា${b[1]}`];
}

/** Full sentence as a Pair; `@reboot` and similar are handled by the caller. */
export function explainCron(c: Cron): Pair {
  const parts: Pair[] = [timePhrase(c)];
  const dp = dayPhrase(c);
  if (dp) parts.push(dp);
  const mp = monthPhrase(c);
  if (mp) parts.push(mp);
  const yp = yearPhrase(c);
  if (yp) parts.push(yp);
  const en = parts.map((p) => p[0]).join(", ");
  const kh = parts.map((p) => p[1]).join(" ");
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const tzEn = c.tz ? ` (${c.tz})` : "";
  return [`${cap(en)}${tzEn}`, `${kh}${tzEn}`];
}

/** Short description of one field. */
export function explainField(c: Cron, key: FieldKey): Pair {
  const f = c.fields[key];
  const label = (n: number): Pair =>
    key === "dow" ? [DOW_EN[n], `ថ្ងៃ${DOW_KH[n]}`] : key === "month" ? [MONTH_EN[n - 1], `ខែ${MONTH_KH[n - 1]}`] : [String(n), String(n)];
  if (key === "dom") {
    if (f.star || f.question)
      return f.question ? ["no specific day of month (?)", "គ្មានថ្ងៃក្នុងខែជាក់លាក់ (?)"] : ["every day of the month", "រាល់ថ្ងៃក្នុងខែ"];
    return pairList(domItemsPhrase(c));
  }
  if (key === "dow") {
    if (f.star || f.question)
      return f.question ? ["no specific day of week (?)", "គ្មានថ្ងៃក្នុងសប្តាហ៍ជាក់លាក់ (?)"] : ["every day of the week", "រាល់ថ្ងៃក្នុងសប្តាហ៍"];
    return pairList(dowItemsPhrase(c));
  }
  if (f.star)
    return [
      `every ${key}`,
      `រាល់${key === "second" ? "វិនាទី" : key === "minute" ? "នាទី" : key === "hour" ? "ម៉ោង" : key === "month" ? "ខែ" : "ឆ្នាំ"}`,
    ];
  const st = stepOf(f);
  const unit: Record<string, Pair> = {
    second: ["seconds", "វិនាទី"],
    minute: ["minutes", "នាទី"],
    hour: ["hours", "ម៉ោង"],
    month: ["months", "ខែ"],
    year: ["years", "ឆ្នាំ"],
  };
  if (st)
    return [
      `every ${st.step} ${unit[key]?.[0] ?? ""} from ${f.values[0]} to ${f.values[f.values.length - 1]}`,
      `រាល់ ${st.step} ${unit[key]?.[1] ?? ""} ពី ${f.values[0]} ដល់ ${f.values[f.values.length - 1]}`,
    ];
  const names = f.values.map((v) => label(v));
  return pairList(names);
}

/** Describes one item (used by the inspectors). */
export function explainItem(key: FieldKey, it: Item): Pair {
  const u: Record<string, Pair> = {
    second: ["second", "វិនាទី"],
    minute: ["minute", "នាទី"],
    hour: ["hour", "ម៉ោង"],
    dom: ["day", "ថ្ងៃ"],
    month: ["month", "ខែ"],
    dow: ["weekday", "ថ្ងៃ"],
    year: ["year", "ឆ្នាំ"],
  };
  const unit = u[key];
  switch (it.kind) {
    case "star":
      return ["every value", "គ្រប់តម្លៃ"];
    case "question":
      return ["no specific value (Quartz ?)", "គ្មានតម្លៃជាក់លាក់ (Quartz ?)"];
    case "value":
      return [`the single ${unit[0]} ${it.values[0]}`, `${unit[1]}តែមួយ ${it.values[0]}`];
    case "range":
      return [`each ${unit[0]} from ${it.from} to ${it.to}`, `រាល់${unit[1]}ពី ${it.from} ដល់ ${it.to}`];
    case "step":
      return [`every ${it.step}th ${unit[0]} across the whole range`, `រាល់${unit[1]}ទី ${it.step} ក្នុងជួរទាំងមូល`];
    case "rangeStep":
      return [`every ${it.step}th ${unit[0]} from ${it.from} to ${it.to}`, `រាល់${unit[1]}ទី ${it.step} ពី ${it.from} ដល់ ${it.to}`];
    case "startStep":
      return [`every ${it.step}th ${unit[0]} starting at ${it.from}`, `រាល់${unit[1]}ទី ${it.step} ចាប់ពី ${it.from}`];
    case "hash":
      return [
        `a stable per-job hashed value${it.step ? ` every ${it.step}` : ""}`,
        `តម្លៃ hash ថេរសម្រាប់ការងារនីមួយៗ${it.step ? ` រាល់ ${it.step}` : ""}`,
      ];
    case "last":
      return ["the last day of the month", "ថ្ងៃចុងក្រោយនៃខែ"];
    case "lastOffset":
      return [`${it.n} days before the last day of the month`, `${it.n} ថ្ងៃមុនថ្ងៃចុងក្រោយនៃខែ`];
    case "lastWeekday":
      return ["the last weekday (Mon-Fri) of the month", "ថ្ងៃធ្វើការ (ច័ន្ទ-សុក្រ) ចុងក្រោយនៃខែ"];
    case "nearest":
      return [`the weekday nearest to day ${it.n}, never leaving the month`, `ថ្ងៃធ្វើការជិតបំផុតនឹងថ្ងៃទី ${it.n} ដោយមិនចេញក្រៅខែ`];
    case "nth":
      return [`the ${ord(it.n ?? 1)} ${DOW_EN[it.from ?? 0]} of the month`, `ថ្ងៃ${DOW_KH[it.from ?? 0]}ទី ${it.n} នៃខែ`];
    case "lastDow":
      return [`the last ${DOW_EN[it.n ?? 0]} of the month`, `ថ្ងៃ${DOW_KH[it.n ?? 0]}ចុងក្រោយនៃខែ`];
  }
}
