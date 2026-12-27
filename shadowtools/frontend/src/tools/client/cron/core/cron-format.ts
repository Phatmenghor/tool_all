/* Writing a parsed Cron back out as text for a target dialect, and converting between dialects. A conversion lists everything it lost or
 * changed, and returns "cannot convert" (ok: false) instead of a schedule that would mean something different. */
import { DIALECTS, type Dialect, type DialectId, type FieldKey } from "./cron-dialects";
import { MAX_YEARS, nextRuns } from "./cron-next";
import type { Cron, Fld } from "./cron-parse";
import type { Pair } from "./spec";

export interface Note {
  kind: "lost" | "changed" | "info";
  msg: Pair;
}
export interface Conversion {
  ok: boolean;
  target: DialectId;
  /** One expression, or several when a schedule needs a union of triggers (listed in notes). */
  expressions: string[];
  notes: Note[];
  error?: Pair;
}

const note = (kind: Note["kind"], en: string, kh: string): Note => ({ kind, msg: [en, kh] });

/** Compresses ascending values of a field into the shortest cron text: star, star with step, ranges or lists. */
export function compress(values: readonly number[], min: number, max: number, avoidStar = false, noStep = false): string {
  const vs = [...new Set(values)].sort((a, b) => a - b);
  if (vs.length === 0) return "*";
  const total = max - min + 1;
  if (vs.length === total && !avoidStar) return "*";
  const cands: string[] = [];
  // arithmetic progression
  if (vs.length >= 2 && !noStep) {
    const s = vs[1] - vs[0];
    if (s >= 2 && vs.every((v, i) => v === vs[0] + i * s)) {
      const last = vs[vs.length - 1];
      if (vs[0] === min && last + s > max && !avoidStar) cands.push(`*/${s}`);
      else if (vs.length >= 3) cands.push(`${vs[0]}-${last}/${s}`);
      else cands.push(vs.join(","));
    }
  }
  // runs and lists
  const parts: string[] = [];
  let i = 0;
  while (i < vs.length) {
    let j = i;
    while (j + 1 < vs.length && vs[j + 1] === vs[j] + 1) j += 1;
    if (j - i >= 2) parts.push(`${vs[i]}-${vs[j]}`);
    else for (let k = i; k <= j; k += 1) parts.push(String(vs[k]));
    i = j + 1;
  }
  cands.push(parts.join(","));
  cands.sort((a, b) => a.length - b.length);
  return cands[0];
}

const targetDow = (d: Dialect, canon: number): number => (d.dowBase === 1 ? canon + 1 : canon);

export function plainText(c: Cron, key: FieldKey, d: Dialect, avoidStar: boolean): string {
  const f = c.fields[key];
  if (key === "dow") {
    const lo = d.dowBase === 1 ? 1 : 0;
    return compress(
      f.values.map((v) => targetDow(d, v)),
      lo,
      lo + 6,
      avoidStar,
      true, // day-of-week steps start at a different day in each dialect ("*/6" is Mon and Sun in Spring)
    );
  }
  if (key === "year") return f.star ? "*" : compress(f.values, d.years[0], d.years[1]);
  const b = key === "dom" ? [1, 31] : key === "month" ? [1, 12] : key === "hour" ? [0, 23] : [0, 59];
  return compress(f.values, b[0], b[1], avoidStar);
}

function domSpecials(c: Cron): string | null {
  const x = c.domX;
  const parts: string[] = [];
  if (x.last) parts.push("L");
  if (x.lastWeekday) parts.push("LW");
  for (const n of x.lastOffsets) parts.push(`L-${n}`);
  for (const n of x.nearest) parts.push(`${n}W`);
  return parts.length ? parts.join(",") : null;
}
function dowSpecials(c: Cron, d: Dialect): string | null {
  const parts: string[] = [];
  for (const n of c.dowX.nth) parts.push(`${targetDow(d, n.dow)}#${n.n}`);
  for (const w of c.dowX.last) parts.push(`${targetDow(d, w)}L`);
  return parts.length ? parts.join(",") : null;
}

const isStar = (f: Fld) => f.star || f.question;
const hasDomSpecial = (c: Cron) => !!domSpecials(c);
const hasDowSpecial = (c: Cron) => !!dowSpecials(c, DIALECTS.quartz);

/** Day fields: is the field restricted (not a plain wildcard)? */
const domRestricted = (c: Cron) => !isStar(c.fields.dom);
const dowRestricted = (c: Cron) => !isStar(c.fields.dow);

/** Semantic of the source when both day fields are restricted. */
function sourceRule(c: Cron): "or" | "and" {
  const d = DIALECTS[c.dialect];
  if (d.rule === "and") return "and";
  return c.fields.dom.starFlag || c.fields.dow.starFlag ? "and" : "or";
}

interface DayText {
  dom: string;
  dow: string;
}

function dayTexts(c: Cron, t: Dialect, mode: "dom" | "dow" | "both"): DayText {
  const dr = domRestricted(c) && mode !== "dow";
  const wr = dowRestricted(c) && mode !== "dom";
  const both = dr && wr && t.rule === "or" && !t.mustQuestion;
  const dom = dr ? (domSpecials(c) ?? plainText(c, "dom", t, both)) : null;
  const dow = wr ? (dowSpecials(c, t) ?? plainText(c, "dow", t, both)) : null;
  if (t.mustQuestion) return dom === null && dow === null ? { dom: "*", dow: "?" } : { dom: dom ?? "?", dow: dow ?? "?" };
  return { dom: dom ?? "*", dow: dow ?? "*" };
}

const hasSecondsField = (t: Dialect) => t.id === "quartz" || t.id === "spring" || t.id === "azure" || t.id === "cron6";

function secondsText(c: Cron): string {
  return plainText(c, "second", DIALECTS.quartz, false);
}

function join(c: Cron, t: Dialect, day: DayText, withYear: boolean): string {
  const min = plainText(c, "minute", t, false);
  const hour = plainText(c, "hour", t, false);
  const mon = plainText(c, "month", t, false);
  const base = [min, hour, day.dom, mon, day.dow];
  const year = c.fields.year.star || !c.hasYear ? "*" : plainText(c, "year", t, false);
  if (t.id === "eventbridge") return `cron(${[...base, year].join(" ")})`;
  const parts = hasSecondsField(t) ? [secondsText(c), ...base] : base;
  if (t.id === "quartz" && withYear) parts.push(year);
  return parts.join(" ");
}

/** Converts a parsed Cron to another dialect. */
export function convertCron(c: Cron, target: DialectId, opts: { seedNote?: boolean } = {}): Conversion {
  void opts;
  const t = DIALECTS[target];
  const notes: Note[] = [];
  const cannot = (en: string, kh: string): Conversion => ({ ok: false, target, expressions: [], notes, error: [en, kh] });
  const src = DIALECTS[c.dialect];
  if (c.dialect === target && !c.tz) notes.push(note("info", "Source and target dialect are the same.", "គ្រាមភាសាប្រភព និងគោលដៅដូចគ្នា។"));
  // seconds
  const secs = c.fields.second.values;
  const targetHasSeconds = hasSecondsField(t);
  const secIsZero = secs.length === 1 && secs[0] === 0;
  if (t.id === "eventbridge" || !targetHasSeconds) {
    if (!secIsZero)
      return cannot(
        `${t.label} has no seconds field, so a schedule that runs on seconds other than 0 cannot be converted without changing it.`,
        `${t.label} គ្មានវាលវិនាទី ដូច្នេះកាលវិភាគដែលដំណើរការលើវិនាទីក្រៅពី ០ មិនអាចបម្លែងដោយមិនប្តូរន័យបានទេ។`,
      );
    if (c.hasSeconds) notes.push(note("lost", "The seconds field (0) was dropped.", "វាលវិនាទី (០) ត្រូវបានលុបចោល។"));
  } else if (!c.hasSeconds) notes.push(note("info", "A seconds field of 0 was added.", "បានបន្ថែមវាលវិនាទី ០។"));
  // year
  const yearRestricted = c.hasYear && !c.fields.year.star;
  if (yearRestricted && !(t.id === "quartz" || t.id === "eventbridge"))
    return cannot(
      `${t.label} has no year field; the restriction to specific years cannot be kept.`,
      `${t.label} គ្មានវាលឆ្នាំ ដូច្នេះការកំណត់ឆ្នាំជាក់លាក់មិនអាចរក្សាបានទេ។`,
    );
  if (yearRestricted && t.id === "eventbridge")
    notes.push(note("info", "EventBridge supports the year field 1970-2199.", "EventBridge គាំទ្រវាលឆ្នាំ ១៩៧០-២១៩៩។"));
  // specials
  const domSp = hasDomSpecial(c);
  const dowSp = hasDowSpecial(c);
  if ((domSp || dowSp) && !t.special)
    return cannot(
      `${t.label} does not support L, W or # (last day, nearest weekday, nth weekday); they cannot be written without changing the schedule.`,
      `${t.label} មិនគាំទ្រ L, W ឬ # (ថ្ងៃចុងក្រោយ ថ្ងៃធ្វើការជិតបំផុត ថ្ងៃទីប៉ុន្មាន) ទេ ហើយមិនអាចសរសេរដោយមិនប្តូរកាលវិភាគបានទេ។`,
    );
  if (c.domX.lastOffsets.length && !t.lastOffset)
    return cannot(`${t.label} does not support L-n (n days before month end).`, `${t.label} មិនគាំទ្រ L-n (n ថ្ងៃមុនចុងខែ) ទេ។`);
  if (c.hashUsed)
    notes.push(
      note(
        "changed",
        "Jenkins H values were replaced by fixed numbers (stand-in seed); each Jenkins job would get its own value.",
        "តម្លៃ H របស់ Jenkins ត្រូវបានជំនួសដោយលេខថេរ (seed ជំនួស) ហើយការងារ Jenkins នីមួយៗនឹងទទួលតម្លៃរបស់ខ្លួន។",
      ),
    );
  // time zone
  if (c.tz) {
    if (t.utcOnly && !/^(utc|etc\/utc|z|gmt)$/i.test(c.tz))
      return cannot(
        `${t.label} always evaluates in UTC, but the schedule uses ${c.tz}; shifting the hours would be wrong twice a year when daylight saving time changes.`,
        `${t.label} វាយតម្លៃជា UTC ជានិច្ច ប៉ុន្តែកាលវិភាគប្រើ ${c.tz} ហើយការប្តូរម៉ោងនឹងខុសពីរដងក្នុងមួយឆ្នាំពេលប្តូរម៉ោងរដូវក្តៅ។`,
      );
    if (t.tz === "none")
      notes.push(
        note("lost", `The time zone ${c.tz} cannot be expressed in ${t.label}.`, `តំបន់ម៉ោង ${c.tz} មិនអាចបញ្ជាក់ក្នុង ${t.label} បានទេ។`),
      );
    else if (t.tz === "option")
      notes.push(
        note(
          "changed",
          `Set the time zone ${c.tz} in the platform setting (not inside the expression).`,
          `កំណត់តំបន់ម៉ោង ${c.tz} ក្នុងការកំណត់វេទិកា (មិនមែនក្នុងកន្សោមទេ)។`,
        ),
      );
  } else if (t.utcOnly && c.dialect !== target)
    notes.push(note("info", `${t.label} runs in UTC; the hours are read as UTC.`, `${t.label} ដំណើរការជា UTC ហើយម៉ោងត្រូវអានជា UTC។`));
  // day rule
  const bothDays = domRestricted(c) && dowRestricted(c);
  const srcRule = sourceRule(c);
  const exprs: string[] = [];
  const withYear = yearRestricted;
  const prefix = c.tz && t.tz === "prefix" ? `CRON_TZ=${c.tz} ` : "";
  if (t.mustQuestion) {
    if (!bothDays) exprs.push(join(c, t, dayTexts(c, t, "both"), withYear));
    else if (srcRule === "or") {
      exprs.push(join(c, t, dayTexts(c, t, "dom"), withYear), join(c, t, dayTexts(c, t, "dow"), withYear));
      notes.push(
        note(
          "changed",
          `${src.label} runs when EITHER day field matches; ${t.label} cannot combine them, so two expressions (two triggers) are needed. Use both.`,
          `${src.label} ដំណើរការពេលវាលថ្ងៃណាមួយត្រូវ ប៉ុន្តែ ${t.label} មិនអាចបញ្ចូលវាលទាំងពីរបានទេ ដូច្នេះត្រូវការកន្សោមពីរ (trigger ពីរ)។ សូមប្រើទាំងពីរ។`,
        ),
      );
    } else
      return cannot(
        `Both day-of-month and day-of-week are restricted and must both match (AND); ${t.label} allows only one of them to be restricted.`,
        `ថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍មានកំណត់ទាំងពីរ ហើយត្រូវត្រូវគ្នាទាំងពីរ (AND) ប៉ុន្តែ ${t.label} អនុញ្ញាតឱ្យកំណត់តែមួយ។`,
      );
  } else if (t.rule === "or") {
    if (bothDays && srcRule === "and")
      return cannot(
        `Both day-of-month and day-of-week must match (AND) in the source, but ${t.label} runs when either matches (OR). Use one restricted day field and test the other inside the command.`,
        `ថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍ត្រូវត្រូវគ្នាទាំងពីរ (AND) ក្នុងប្រភព ប៉ុន្តែ ${t.label} ដំណើរការពេលណាមួយត្រូវ (OR)។ សូមប្រើវាលថ្ងៃតែមួយ ហើយពិនិត្យវាលម្ខាងទៀតក្នុងពាក្យបញ្ជា។`,
      );
    if (bothDays)
      notes.push(
        note(
          "info",
          "Both day fields are restricted: the target also runs when either matches.",
          "វាលថ្ងៃទាំងពីរមានកំណត់៖ គោលដៅក៏ដំណើរការពេលណាមួយត្រូវដែរ។",
        ),
      );
    exprs.push(prefix + join(c, t, dayTexts(c, t, "both"), withYear));
  } else {
    // 'and' targets without ? (Azure) and Spring
    if (bothDays && srcRule === "or")
      return cannot(
        `The source runs when EITHER day field matches (OR); ${t.label} requires both to match (AND), which is a different schedule.`,
        `ប្រភពដំណើរការពេលវាលថ្ងៃណាមួយត្រូវ (OR) ប៉ុន្តែ ${t.label} តម្រូវឱ្យត្រូវទាំងពីរ (AND) ដែលជាកាលវិភាគផ្សេង។`,
      );
    const dt = dayTexts(c, t, "both");
    exprs.push(join(c, t, dt, withYear));
  }
  if (t.id === "azure" && !c.hasSeconds)
    notes.push(note("info", "NCRONTAB requires six fields; the seconds were set to 0.", "NCRONTAB តម្រូវវាលប្រាំមួយ ហើយវិនាទីត្រូវបានកំណត់ ០។"));
  if (c.macro && t.macros.includes(c.macro) && t.counts.length === 1 && t.counts[0] === 5 && !exprs[0].startsWith("cron(")) {
    exprs[0] = prefix + c.macro;
  }
  // minimum interval
  if (t.minIntervalMinutes > 0 && c.tz === null) {
    const probe = nextRuns(c, Date.UTC(2026, 0, 1), 200, { maxYears: Math.min(MAX_YEARS, 3) });
    let min = Infinity;
    for (let i = 1; i < probe.length; i += 1) min = Math.min(min, (probe[i].utc - probe[i - 1].utc) / 60_000);
    if (min < t.minIntervalMinutes)
      notes.push(
        note(
          "changed",
          `Runs are closer than ${t.minIntervalMinutes} minutes (shortest gap ${min} min). ${t.label} documents a shortest interval of ${t.minIntervalMinutes} minutes, so it may run less often than written.`,
          `ការដំណើរការជិតគ្នាជាង ${t.minIntervalMinutes} នាទី (ចន្លោះខ្លីបំផុត ${min} នាទី)។ ${t.label} បញ្ជាក់ចន្លោះខ្លីបំផុត ${t.minIntervalMinutes} នាទី ដូច្នេះអាចដំណើរការតិចជាងដែលសរសេរ។`,
        ),
      );
  }
  if (t.id === "github")
    notes.push(
      note(
        "info",
        "GitHub may delay or drop scheduled runs during high load and disables schedules in inactive public repositories after 60 days.",
        "GitHub អាចពន្យារ ឬលុបការដំណើរការតាមកាលវិភាគពេលផ្ទុកខ្ពស់ ហើយបិទកាលវិភាគក្នុង repository សាធារណៈដែលអសកម្ម ៦០ ថ្ងៃ។",
      ),
    );
  if (c.tz && t.dst)
    notes.push(
      note(
        "info",
        "Daylight saving handling differs between platforms; check a run list around the transitions.",
        "ការគ្រប់គ្រងម៉ោងរដូវក្តៅខុសគ្នារវាងវេទិកា សូមពិនិត្យបញ្ជីការដំណើរការជុំវិញពេលផ្លាស់ប្តូរ។",
      ),
    );
  return { ok: true, target, expressions: exprs, notes };
}

/** Unix five-field text of a Cron (best effort; null when it cannot be expressed). */
export function toUnix(c: Cron): string | null {
  const r = convertCron(c, "unix");
  return r.ok && r.expressions.length === 1 ? r.expressions[0] : null;
}

/** Canonical single-line text of a Cron in its own dialect. */
export function canonical(c: Cron): string {
  const r = convertCron(c, c.dialect);
  return r.ok ? r.expressions.join(" | ") : c.source;
}
