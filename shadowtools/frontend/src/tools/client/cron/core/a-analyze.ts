/* Analysis helpers for the parsing and validation tools: field tables, lint rules, equivalence and frequency numbers. */
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, type DialectId, type FieldKey } from "./cron-dialects";
import { convertCron } from "./cron-format";
import { explainField, explainItem } from "./cron-explain";
import { countRuns, nextRuns, type Run } from "./cron-next";
import { FIELD_LABEL, parseCron, type Cron, type Issue } from "./cron-parse";
import type { Zone } from "./cron-zone";
import { say, type Lang } from "./cron-common";
import type { Pair } from "./spec";

export const ALL_KEYS: FieldKey[] = ["second", "minute", "hour", "dom", "month", "dow", "year"];

/** The field keys present in an expression of this dialect and field count, in written order. */
export function keysOf(c: Cron): FieldKey[] {
  const d = DIALECTS[c.dialect];
  const n = (
    c.macro
      ? d.counts[0]
      : c.source
          .replace(/^(CRON_TZ|TZ)=\S+\s+/, "")
          .trim()
          .split(/\s+/).length
  ) as number;
  return (d.order[n] ?? d.order[d.counts[0]]).slice() as FieldKey[];
}

export function fieldTable(c: Cron, lang: Lang): Record<string, unknown>[] {
  return keysOf(c).map((key) => {
    const f = c.fields[key];
    const shown =
      key === "year"
        ? f.values.length > 40
          ? `${f.values.slice(0, 20).join(",")} ... (${f.values.length} values)`
          : f.values.join(",")
        : f.values.join(",");
    return {
      field: say(FIELD_LABEL[key], lang),
      key,
      text: f.text,
      wildcard: f.star,
      values: shown,
      count: f.values.length + c.domX.nearest.length * (key === "dom" ? 1 : 0),
      meaning: say(explainField(c, key), lang),
      items: f.items.map((i) => ({ item: i.text, kind: i.kind, meaning: say(explainItem(key, i), lang) })),
    };
  });
}

// ------------------------------------------------------------------------------------------------- special characters
export const SPECIALS: { ch: string; name: Pair; meaning: Pair; support: DialectId[] }[] = [
  { ch: "*", name: ["Asterisk", "ផ្កាយ"], meaning: ["Every value of the field.", "គ្រប់តម្លៃនៃវាល។"], support: DIALECT_IDS },
  { ch: ",", name: ["Comma", "សញ្ញាក្បៀស"], meaning: ["Separates a list of values.", "ចែកបញ្ជីតម្លៃ។"], support: DIALECT_IDS },
  { ch: "-", name: ["Hyphen", "សញ្ញាដក"], meaning: ["A range of values, inclusive.", "ជួរតម្លៃ រួមបញ្ចូលចុងទាំងពីរ។"], support: DIALECT_IDS },
  { ch: "/", name: ["Slash", "សញ្ញាចែក"], meaning: ["A step: every n-th value.", "ជំហាន៖ រាល់តម្លៃទី n។"], support: DIALECT_IDS },
  {
    ch: "?",
    name: ["Question mark", "សញ្ញាសួរ"],
    meaning: ["No specific value; used in one of the two day fields.", "គ្មានតម្លៃជាក់លាក់ ប្រើក្នុងវាលថ្ងៃមួយក្នុងពីរ។"],
    support: ["quartz", "spring", "k8s", "eventbridge"],
  },
  {
    ch: "L",
    name: ["Last", "ចុងក្រោយ"],
    meaning: ["Last day of the month, or the last given weekday (5L).", "ថ្ងៃចុងក្រោយនៃខែ ឬថ្ងៃក្នុងសប្តាហ៍ចុងក្រោយ (5L)។"],
    support: ["quartz", "spring", "eventbridge"],
  },
  {
    ch: "W",
    name: ["Weekday", "ថ្ងៃធ្វើការ"],
    meaning: ["The weekday nearest to the given day (15W).", "ថ្ងៃធ្វើការជិតបំផុតនឹងថ្ងៃដែលបានផ្តល់ (15W)។"],
    support: ["quartz", "spring", "eventbridge"],
  },
  {
    ch: "#",
    name: ["Hash (nth)", "សញ្ញា # (ទីប៉ុន្មាន)"],
    meaning: ["The n-th weekday of the month (6#3 is the third Friday in Quartz).", "ថ្ងៃទី n នៃខែ (6#3 គឺថ្ងៃសុក្រទី ៣ ក្នុង Quartz)។"],
    support: ["quartz", "spring", "eventbridge"],
  },
  {
    ch: "H",
    name: ["Hash (Jenkins)", "Hash (Jenkins)"],
    meaning: ["A stable per-job value that spreads load.", "តម្លៃថេរសម្រាប់ការងារនីមួយៗដែលបែងចែកបន្ទុក។"],
    support: ["jenkins"],
  },
  {
    ch: "@",
    name: ["Macro prefix", "បុព្វបទ macro"],
    meaning: ["Shortcut such as @daily or @hourly.", "ផ្លូវកាត់ដូចជា @daily ឬ @hourly។"],
    support: ["unix", "cron6", "spring", "k8s", "jenkins"],
  },
];

/** Characters of an expression that are special, in order of appearance with the field they sit in. */
export function specialsUsed(expr: string): { ch: string; field: number; token: string }[] {
  const out: { ch: string; field: number; token: string }[] = [];
  const toks = expr
    .trim()
    .replace(/^(CRON_TZ|TZ)=\S+\s+/, "")
    .replace(/^(cron)\s*\((.*)\)$/i, "$2")
    .split(/\s+/);
  toks.forEach((t, i) => {
    const seen = new Set<string>();
    for (const ch of t) {
      if ("*,-/?LW#H@".includes(ch) && !seen.has(ch)) {
        seen.add(ch);
        out.push({ ch, field: i + 1, token: t });
      }
    }
  });
  return out;
}

// ------------------------------------------------------------------------------------------------- lint
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const iss = (severity: Issue["severity"], code: string, en: string, kh: string, field?: FieldKey): Issue => ({
  severity,
  code,
  field,
  msg: [en, kh],
});

export function lint(c: Cron, zone: Zone, from: number): Issue[] {
  const out: Issue[] = [];
  const f = c.fields;
  const d = DIALECTS[c.dialect];
  const domPlain = !(f.dom.star || f.dom.question) && f.dom.values.length > 0;
  if (domPlain && !f.month.star) {
    const months = f.month.values;
    const never = f.dom.values.filter((v) => months.every((m) => v > MONTH_DAYS[m - 1]));
    if (never.length === f.dom.values.length && !c.domX.last && !c.domX.lastWeekday && !c.domX.nearest.length && !c.domX.lastOffsets.length)
      out.push(
        iss(
          "error",
          "invalidDate",
          `Day ${f.dom.values.join(", ")} never exists in month ${months.join(", ")}: this schedule can never run.`,
          `ថ្ងៃទី ${f.dom.values.join(", ")} មិនដែលមានក្នុងខែ ${months.join(", ")} ទេ កាលវិភាគនេះមិនអាចដំណើរការបានទេ។`,
          "dom",
        ),
      );
    else
      for (const v of f.dom.values) {
        const ms = months.filter((m) => v > MONTH_DAYS[m - 1]);
        if (ms.length)
          out.push(
            iss(
              "warning",
              "shortMonth",
              `Day ${v} does not exist in month ${ms.join(", ")}; those months are skipped.`,
              `ថ្ងៃទី ${v} មិនមានក្នុងខែ ${ms.join(", ")} ទេ ហើយខែទាំងនោះត្រូវរំលង។`,
              "dom",
            ),
          );
      }
  } else if (domPlain) {
    for (const v of f.dom.values) {
      if (v === 31)
        out.push(
          iss(
            "warning",
            "shortMonth",
            "Day 31 exists in only 7 months; cron skips the other 5 months (it does not use the last day).",
            "ថ្ងៃទី 31 មានតែក្នុង 7 ខែ ហើយ cron រំលង 5 ខែផ្សេងទៀត (វាមិនប្រើថ្ងៃចុងក្រោយទេ)។",
            "dom",
          ),
        );
      else if (v === 30)
        out.push(
          iss(
            "warning",
            "shortMonth",
            "Day 30 does not exist in February; that month is skipped.",
            "ថ្ងៃទី 30 មិនមានក្នុងខែកុម្ភៈ ហើយខែនោះត្រូវរំលង។",
            "dom",
          ),
        );
      else if (v === 29)
        out.push(iss("info", "leapDay", "Day 29 exists in February only in leap years.", "ថ្ងៃទី 29 មានក្នុងខែកុម្ភៈតែក្នុងឆ្នាំបង្គ្រប់។", "dom"));
    }
  }
  if (domPlain && f.month.values.length === 1 && f.month.values[0] === 2 && f.dom.values.includes(29) && f.dom.values.length === 1)
    out.push(
      iss(
        "info",
        "leapOnly",
        "29 February: this runs only in leap years (every 4 years, except century years not divisible by 400).",
        "29 កុម្ភៈ៖ ដំណើរការតែក្នុងឆ្នាំបង្គ្រប់ (រាល់ 4 ឆ្នាំ លើកលែងឆ្នាំសតវត្សដែលមិនចែក 400)។",
        "dom",
      ),
    );
  if (
    d.rule === "or" &&
    !f.dom.star &&
    !f.dow.star &&
    !f.dom.question &&
    !f.dow.question &&
    !f.dom.starFlag &&
    !f.dow.starFlag &&
    f.dom.items.length &&
    f.dow.items.length
  )
    out.push(
      iss(
        "warning",
        "domDowOr",
        "Both day-of-month and day-of-week are restricted: cron runs when EITHER matches, not both. Many people expect AND.",
        "ទាំងថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍មានកំណត់៖ cron ដំណើរការពេលណាមួយត្រូវ មិនមែនទាំងពីរទេ។ មនុស្សជាច្រើនរំពឹង AND។",
        "dow",
      ),
    );
  for (const key of ["second", "minute", "hour"] as const) {
    const size = key === "hour" ? 24 : 60;
    for (const it of f[key].items)
      if (it.step && (it.kind === "step" || it.kind === "rangeStep" || it.kind === "startStep") && size % it.step !== 0 && it.step > 1)
        out.push(
          iss(
            "warning",
            "stepReset",
            `The step ${it.step} in the ${FIELD_LABEL[key][0]} field does not divide ${size}: the gap shrinks when the pattern restarts.`,
            `ជំហាន ${it.step} ក្នុងវាល${FIELD_LABEL[key][1]}មិនចែក ${size} ដាច់ ដូច្នេះចន្លោះតូចជាងពេលលំនាំចាប់ផ្តើមឡើងវិញ។`,
            key,
          ),
        );
  }
  if (!zone.isFixed && f.hour.values.some((h) => h >= 1 && h <= 3) && f.hour.values.length < 12)
    out.push(
      iss(
        "info",
        "dstHours",
        "Hours 01:00-03:59 are where many zones change their clocks; this time may be skipped or repeated on those days.",
        "ម៉ោង 01:00-03:59 គឺជាពេលដែលតំបន់ម៉ោងជាច្រើនប្តូរនាឡិកា ដូច្នេះម៉ោងនេះអាចត្រូវរំលង ឬធ្វើម្តងទៀតក្នុងថ្ងៃទាំងនោះ។",
        "hour",
      ),
    );
  if (d.minIntervalMinutes) {
    const r = nextRuns(c, from, 60, { zone });
    let min = Infinity;
    for (let i = 1; i < r.length; i += 1) min = Math.min(min, (r[i].utc - r[i - 1].utc) / 60_000);
    if (min < d.minIntervalMinutes)
      out.push(
        iss(
          "warning",
          "minInterval",
          `Runs are only ${min} minute(s) apart; ${d.label} documents a shortest interval of ${d.minIntervalMinutes} minutes.`,
          `ការដំណើរការឃ្លាតគ្នាត្រឹម ${min} នាទី ហើយ ${d.label} បញ្ជាក់ចន្លោះខ្លីបំផុត ${d.minIntervalMinutes} នាទី។`,
        ),
      );
  }
  if (f.second.values.length >= 30 && c.hasSeconds)
    out.push(
      iss(
        "warning",
        "highFrequency",
        "This runs many times per minute; check that the job is fast and safe to overlap.",
        "វាដំណើរការច្រើនដងក្នុងមួយនាទី សូមពិនិត្យថាការងារលឿន និងអាចត្រួតគ្នាបានដោយសុវត្ថិភាព។",
      ),
    );
  const first = nextRuns(c, from, 1, { zone });
  if (first.length === 0)
    out.push(
      iss(
        "error",
        "neverRuns",
        "No run time exists in the next 100 years: this schedule never runs.",
        "គ្មានម៉ោងដំណើរការក្នុង 100 ឆ្នាំខាងមុខទេ កាលវិភាគនេះមិនដែលដំណើរការទេ។",
      ),
    );
  return out;
}

// ------------------------------------------------------------------------------------------------- comparisons
export function fingerprint(c: Cron, zone: Zone, from: number, n = 400): string {
  return nextRuns(c, from, n, { zone })
    .map((r) => r.utc)
    .join(",");
}
export const sameSchedule = (a: Cron, b: Cron, zone: Zone, from: number): boolean =>
  fingerprint(a, zone, from) === fingerprint(b, zone, from);

export interface Frequency {
  perDay: number;
  perWeek: number;
  perMonth: number;
  perYear: number;
  perHourMax: number;
}
/** Exact counts over the year that starts at `from`, and averages derived from it. */
export function frequency(c: Cron, zone: Zone, from: number): Frequency {
  const year = 365.2425 * 86_400_000;
  const total = countRuns(c, from, from + year, { zone });
  return {
    perYear: total,
    perDay: total / 365.2425,
    perWeek: (total / 365.2425) * 7,
    perMonth: total / 12,
    perHourMax: c.fields.minute.values.length * c.fields.second.values.length,
  };
}

export function compat(
  c: Cron,
  onlyOk = false,
): { id: DialectId; name: Pair; ok: boolean; expressions: string[]; reason?: Pair; notes: Pair[] }[] {
  return DIALECT_IDS.map((id) => {
    const r = convertCron(c, id);
    return {
      id,
      name: DIALECT_NAMES[id],
      ok: r.ok,
      expressions: r.expressions,
      reason: r.error,
      notes: r.notes.filter((n) => n.kind !== "info").map((n) => n.msg),
    };
  }).filter((x) => !onlyOk || x.ok);
}

/** Parses a line in each dialect and reports which accept it. */
export function acceptedBy(line: string): { id: DialectId; ok: boolean; first?: Issue }[] {
  return DIALECT_IDS.map((id) => {
    const r = parseCron(line, id);
    return { id, ok: r.ok, first: r.issues.find((i) => i.severity === "error") };
  });
}

export type { Run };
