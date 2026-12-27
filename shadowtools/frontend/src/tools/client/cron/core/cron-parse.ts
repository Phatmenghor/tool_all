/* Cron expression parser for every supported dialect. Pure and synchronous; never throws on user input, it reports Issues instead.
 * Day-of-week is stored canonically as 0 (Sunday) to 6 (Saturday) whatever the dialect numbering was. */
import { DIALECTS, DOW_NAMES, MACRO_EXPANSION, MONTH_NAMES, boundsOf, type Dialect, type DialectId, type FieldKey } from "./cron-dialects";
import type { Pair } from "./spec";

export type Severity = "error" | "warning" | "info";
export interface Issue {
  severity: Severity;
  code: string;
  field?: FieldKey;
  msg: Pair;
}

export type ItemKind =
  | "star"
  | "question"
  | "value"
  | "range"
  | "step"
  | "rangeStep"
  | "startStep"
  | "hash"
  | "last"
  | "lastOffset"
  | "lastWeekday"
  | "nearest"
  | "nth"
  | "lastDow";

export interface Item {
  text: string;
  kind: ItemKind;
  from?: number;
  to?: number;
  step?: number;
  n?: number;
  values: number[];
}

export interface Fld {
  key: FieldKey;
  text: string;
  /** Every item is `*` or `?`. */
  star: boolean;
  question: boolean;
  /** The field starts with `*` (or `?`): the Vixie day rule treats it as a wildcard. */
  starFlag: boolean;
  /** Canonical values (day-of-week 0..6) that are set by plain items, ascending. */
  values: number[];
  mask: Uint8Array;
  items: Item[];
}

export interface Cron {
  dialect: DialectId;
  source: string;
  tz: string | null;
  macro: string | null;
  fields: Record<FieldKey, Fld>;
  hasSeconds: boolean;
  hasYear: boolean;
  domX: { last: boolean; lastOffsets: number[]; lastWeekday: boolean; nearest: number[] };
  dowX: { nth: { dow: number; n: number }[]; last: number[] };
  hashUsed: boolean;
}

export type ParseKind = "cron" | "reboot" | "rate" | "at";
export interface ParseResult {
  ok: boolean;
  kind: ParseKind;
  dialect: DialectId;
  cron?: Cron;
  issues: Issue[];
  /** rate(): period in milliseconds. */
  rateMs?: number;
  /** at(): the local date-time text. */
  at?: string;
}

export const MAX_EXPR = 2000;
export const MAX_ITEMS = 400;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const mk = (severity: Severity, code: string, en: string, kh: string, field?: FieldKey): Issue => ({
  severity,
  code,
  field,
  msg: [en, kh],
});

export const FIELD_LABEL: Record<FieldKey, Pair> = {
  second: ["seconds", "វិនាទី"],
  minute: ["minutes", "នាទី"],
  hour: ["hours", "ម៉ោង"],
  dom: ["day of month", "ថ្ងៃក្នុងខែ"],
  month: ["month", "ខែ"],
  dow: ["day of week", "ថ្ងៃក្នុងសប្តាហ៍"],
  year: ["year", "ឆ្នាំ"],
};

const hashOf = (seed: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};

export interface ParseOptions {
  /** Seed for Jenkins `H` (a stand-in for the job name hash). */
  seed?: string;
  /** Accept a CRON_TZ=/TZ= prefix for any dialect (default: only dialects that document it). */
  allowTzPrefix?: boolean;
}

/** Returns an error message pair for text that is unsafe to parse, otherwise null. */
export function unsafeText(text: string): Issue | null {
  if (text.length > MAX_EXPR)
    return mk("error", "tooLong", `The expression is longer than ${MAX_EXPR} characters.`, `កន្សោមវែងជាង ${MAX_EXPR} តួអក្សរ។`);
  if (text.includes("\u0000")) return mk("error", "nulByte", "The expression contains a NUL byte.", "កន្សោមមានបៃ NUL។");
  if (CONTROL.test(text)) return mk("error", "controlChar", "The expression contains a control character.", "កន្សោមមានតួអក្សរបញ្ជា។");
  if (LONE_SURROGATE.test(text))
    return mk(
      "error",
      "loneSurrogate",
      "The expression contains an unpaired surrogate (broken Unicode).",
      "កន្សោមមាន surrogate ដែលគ្មានគូ (Unicode ខូច)។",
    );
  return null;
}

const emptyFld = (key: FieldKey, text: string, size: number): Fld => ({
  key,
  text,
  star: false,
  question: false,
  starFlag: false,
  values: [],
  mask: new Uint8Array(size),
  items: [],
});

interface Ctx {
  d: Dialect;
  issues: Issue[];
  opts: ParseOptions;
  domX: Cron["domX"];
  dowX: Cron["dowX"];
  hashUsed: boolean;
}

const nameValue = (tok: string, key: FieldKey): number | null => {
  const u = tok.toUpperCase();
  if (key === "month") {
    const i = (MONTH_NAMES as readonly string[]).indexOf(u);
    return i < 0 ? null : i + 1;
  }
  if (key === "dow") {
    const i = (DOW_NAMES as readonly string[]).indexOf(u);
    return i < 0 ? null : i;
  }
  return null;
};

/** Parses one number or name in the dialect numbering; returns the raw number (dow names map to the dialect numbering) or null. */
function rawValue(tok: string, key: FieldKey, c: Ctx, asEnd = false): number | null {
  const { d, issues } = c;
  if (/^\d{1,4}$/.test(tok)) return Number(tok);
  const nv = nameValue(tok, key);
  if (nv !== null) {
    if (!d.names) {
      issues.push(
        mk(
          "error",
          "namesNotAllowed",
          `Names such as ${tok} are not allowed in ${d.label}; use numbers.`,
          `ឈ្មោះដូចជា ${tok} មិនអនុញ្ញាតក្នុង ${d.label} ទេ សូមប្រើលេខ។`,
          key,
        ),
      );
      return null;
    }
    if (key === "dow") {
      if (d.dowBase === 1) return nv + 1;
      return nv === 0 && asEnd && d.dowMax === 7 ? 7 : nv;
    }
    return nv;
  }
  issues.push(
    mk(
      "error",
      "badToken",
      `"${tok}" is not a valid ${FIELD_LABEL[key][0]} value.`,
      `"${tok}" មិនមែនជាតម្លៃ${FIELD_LABEL[key][1]}ត្រឹមត្រូវទេ។`,
      key,
    ),
  );
  return null;
}

const canonDow = (v: number, d: Dialect): number => (d.dowBase === 1 ? v - 1 : v % 7);

function addValue(f: Fld, key: FieldKey, raw: number, d: Dialect): void {
  const v = key === "dow" ? canonDow(raw, d) : raw;
  if (!f.mask[v]) {
    f.mask[v] = 1;
  }
}

function checkRange(raw: number, key: FieldKey, c: Ctx): boolean {
  const b = boundsOf(c.d, key);
  if (raw < b.min || raw > b.max) {
    c.issues.push(
      mk(
        "error",
        "outOfRange",
        `${raw} is outside the allowed ${FIELD_LABEL[key][0]} range ${b.min}-${b.max} for ${c.d.label}.`,
        `${raw} នៅក្រៅជួរ${FIELD_LABEL[key][1]}ដែលអនុញ្ញាត ${b.min}-${b.max} សម្រាប់ ${c.d.label}។`,
        key,
      ),
    );
    return false;
  }
  return true;
}

/** Parses one comma separated item of a field, adding values to `f`. Returns the Item or null (issues recorded). */
function parseItem(text: string, key: FieldKey, f: Fld, c: Ctx, only: boolean): Item | null {
  const { d, issues } = c;
  const b = boundsOf(d, key);
  if (text === "") {
    issues.push(mk("error", "emptyItem", "Empty item in a list (double or trailing comma).", "ធាតុទទេក្នុងបញ្ជី (សញ្ញាក្បៀសពីរ ឬនៅចុង)។", key));
    return null;
  }
  const parts = text.split("/");
  if (parts.length > 2) {
    issues.push(mk("error", "multiStep", `"${text}" has more than one "/".`, `"${text}" មាន "/" លើសពីមួយ។`, key));
    return null;
  }
  const left = parts[0];
  let step: number | undefined;
  if (parts.length === 2) {
    if (!/^\d{1,5}$/.test(parts[1])) {
      issues.push(
        mk("error", "badStep", `The step "${parts[1]}" is not a positive whole number.`, `ជំហាន "${parts[1]}" មិនមែនជាចំនួនគត់វិជ្ជមានទេ។`, key),
      );
      return null;
    }
    step = Number(parts[1]);
    if (step === 0) {
      issues.push(
        mk(
          "error",
          "stepZero",
          `The step in "${text}" is 0; a step must be at least 1.`,
          `ជំហានក្នុង "${text}" គឺ ០ ហើយជំហានត្រូវយ៉ាងហោចណាស់ ១។`,
          key,
        ),
      );
      return null;
    }
    if (step > b.max - b.min + 1) {
      issues.push(
        mk(
          "error",
          "stepTooLarge",
          `The step ${step} in "${text}" is larger than the ${FIELD_LABEL[key][0]} range (${b.max - b.min + 1} values).`,
          `ជំហាន ${step} ក្នុង "${text}" ធំជាងជួរ${FIELD_LABEL[key][1]} (${b.max - b.min + 1} តម្លៃ)។`,
          key,
        ),
      );
      return null;
    }
    if (step === b.max - b.min + 1)
      issues.push(
        mk(
          "warning",
          "stepSingle",
          `The step ${step} in "${text}" selects only the first value.`,
          `ជំហាន ${step} ក្នុង "${text}" ជ្រើសតែតម្លៃដំបូងប៉ុណ្ណោះ។`,
          key,
        ),
      );
  }
  const apply = (from: number, to: number, st: number, wrap: boolean): number[] | null => {
    const vals: number[] = [];
    const push = (v: number) => {
      vals.push(key === "dow" ? canonDow(v, d) : v);
      addValue(f, key, v, d);
    };
    if (from <= to) for (let v = from; v <= to; v += st) push(v);
    else if (wrap && key !== "year") {
      const span = b.max - b.min + 1;
      for (let v = from; v <= to + span; v += st) push(v > b.max ? v - span : v);
    } else {
      issues.push(
        mk(
          "error",
          "rangeReversed",
          `The range "${text}" runs backwards (${from} is greater than ${to}).${d.wrapRanges ? "" : " Write it as two ranges, for example 22-23,0-2."}`,
          `ជួរ "${text}" ដើរថយក្រោយ (${from} ធំជាង ${to})។${d.wrapRanges ? "" : " សូមសរសេរជាពីរជួរ ដូចជា 22-23,0-2។"}`,
          key,
        ),
      );
      return null;
    }
    return vals;
  };
  // star / question
  if (left === "*" || left === "?") {
    if (left === "?") {
      if (!d.question || (key !== "dom" && key !== "dow")) {
        issues.push(
          mk("error", "questionNotAllowed", `"?" is not allowed here in ${d.label}.`, `"?" មិនអនុញ្ញាតនៅទីនេះក្នុង ${d.label} ទេ។`, key),
        );
        return null;
      }
      if (step !== undefined) {
        issues.push(mk("error", "questionStep", `"?" cannot have a step.`, `"?" មិនអាចមានជំហានបានទេ។`, key));
        return null;
      }
      return { text, kind: "question", values: [] };
    }
    const vals = apply(b.min, b.max, step ?? 1, false);
    if (!vals) return null;
    return { text, kind: step === undefined ? "star" : "step", from: b.min, to: b.max, step, values: vals };
  }
  // Jenkins H
  if (/^H(\(\d+-\d+\))?$/.test(left)) {
    if (!d.hash) {
      issues.push(
        mk(
          "error",
          "hashNotAllowed",
          `"H" is only available in Jenkins schedules, not in ${d.label}.`,
          `"H" មានតែក្នុងកាលវិភាគ Jenkins ប៉ុណ្ណោះ មិនមែនក្នុង ${d.label} ទេ។`,
          key,
        ),
      );
      return null;
    }
    let lo = b.min;
    let hi = b.max;
    const m = /^H\((\d+)-(\d+)\)$/.exec(left);
    if (m) {
      lo = Number(m[1]);
      hi = Number(m[2]);
      if (!checkRange(lo, key, c) || !checkRange(hi, key, c)) return null;
      if (lo > hi) {
        issues.push(mk("error", "rangeReversed", `The range in "${text}" runs backwards.`, `ជួរក្នុង "${text}" ដើរថយក្រោយ។`, key));
        return null;
      }
    }
    c.hashUsed = true;
    const h = hashOf(`${c.opts.seed ?? "job"}:${key}`);
    const vals: number[] = [];
    if (step === undefined) {
      const v = lo + (h % (hi - lo + 1));
      vals.push(v);
      addValue(f, key, v, d);
    } else {
      for (let v = lo + (h % step); v <= hi; v += step) {
        vals.push(v);
        addValue(f, key, v, d);
      }
    }
    return { text, kind: "hash", from: lo, to: hi, step, values: vals };
  }
  // specials (Quartz style)
  if (/^(L|LW|L-\d+|\d+W|\d*L|\d+#\d+)$/i.test(left) && !/^\d+$/.test(left) && /[LW#]/i.test(left)) {
    const up = left.toUpperCase();
    if (!d.special || (key !== "dom" && key !== "dow")) {
      issues.push(
        mk(
          "error",
          "specialNotAllowed",
          `"${text}" uses L, W or # which ${d.label} does not support${key === "dom" || key === "dow" ? "" : " in this field"}.`,
          `"${text}" ប្រើ L, W ឬ # ដែល ${d.label} មិនគាំទ្រ${key === "dom" || key === "dow" ? "" : "ក្នុងវាលនេះ"}។`,
          key,
        ),
      );
      return null;
    }
    if (step !== undefined) {
      issues.push(mk("error", "specialStep", `"${text}" cannot have a step.`, `"${text}" មិនអាចមានជំហានបានទេ។`, key));
      return null;
    }
    if (!only) {
      issues.push(
        mk(
          "error",
          "specialInList",
          `"${text}" must be the only value of the field; ${d.label} does not allow L, W or # in a list.`,
          `"${text}" ត្រូវតែជាតម្លៃតែមួយគត់នៃវាល ហើយ ${d.label} មិនអនុញ្ញាត L, W ឬ # ក្នុងបញ្ជីទេ។`,
          key,
        ),
      );
      return null;
    }
    if (key === "dom") {
      if (up === "L") {
        c.domX.last = true;
        return { text, kind: "last", values: [] };
      }
      if (up === "LW") {
        c.domX.lastWeekday = true;
        return { text, kind: "lastWeekday", values: [] };
      }
      const lo = /^L-(\d+)$/.exec(up);
      if (lo) {
        if (!d.lastOffset) {
          issues.push(mk("error", "lastOffsetNotAllowed", `"L-n" is not supported in ${d.label}.`, `"L-n" មិនគាំទ្រក្នុង ${d.label} ទេ។`, key));
          return null;
        }
        const n = Number(lo[1]);
        if (n < 1 || n > 30) {
          issues.push(mk("error", "outOfRange", `The offset in "${text}" must be 1 to 30.`, `ចំនួនក្នុង "${text}" ត្រូវនៅចន្លោះ ១ ដល់ ៣០។`, key));
          return null;
        }
        c.domX.lastOffsets.push(n);
        return { text, kind: "lastOffset", n, values: [] };
      }
      const w = /^(\d+)W$/.exec(up);
      if (w) {
        const n = Number(w[1]);
        if (!checkRange(n, "dom", c)) return null;
        c.domX.nearest.push(n);
        return { text, kind: "nearest", n, values: [] };
      }
      issues.push(mk("error", "badToken", `"${text}" is not valid in the day-of-month field.`, `"${text}" មិនត្រឹមត្រូវក្នុងវាលថ្ងៃក្នុងខែទេ។`, key));
      return null;
    }
    // dow
    if (up === "L") {
      const sat = d.dowBase === 1 ? 7 : 6;
      addValue(f, key, sat, d);
      return { text, kind: "value", from: sat, to: sat, values: [6] };
    }
    const nl = /^(\d+)L$/.exec(up);
    if (nl) {
      const n = Number(nl[1]);
      if (!checkRange(n, "dow", c)) return null;
      const cd = canonDow(n, d);
      c.dowX.last.push(cd);
      return { text, kind: "lastDow", n: cd, values: [cd] };
    }
    const nth = /^(\d+)#(\d+)$/.exec(up);
    if (nth) {
      const n = Number(nth[1]);
      const k = Number(nth[2]);
      if (!checkRange(n, "dow", c)) return null;
      if (k < 1 || k > 5) {
        issues.push(
          mk("error", "outOfRange", `The week number in "${text}" must be 1 to 5.`, `លេខសប្តាហ៍ក្នុង "${text}" ត្រូវនៅចន្លោះ ១ ដល់ ៥។`, key),
        );
        return null;
      }
      c.dowX.nth.push({ dow: canonDow(n, d), n: k });
      return { text, kind: "nth", n: k, from: canonDow(n, d), values: [canonDow(n, d)] };
    }
    issues.push(mk("error", "badToken", `"${text}" is not valid in the day-of-week field.`, `"${text}" មិនត្រឹមត្រូវក្នុងវាលថ្ងៃក្នុងសប្តាហ៍ទេ។`, key));
    return null;
  }
  // number / name / range
  const rm = /^([^-]+)-([^-]+)$/.exec(left);
  if (rm) {
    const a = rawValue(rm[1], key, c);
    const z = rawValue(rm[2], key, c, true);
    if (a === null || z === null) return null;
    if (!checkRange(a, key, c) || !checkRange(z, key, c)) return null;
    const vals = apply(a, z, step ?? 1, d.wrapRanges);
    if (!vals) return null;
    return { text, kind: step === undefined ? "range" : "rangeStep", from: a, to: z, step, values: vals };
  }
  if (left.includes("-")) {
    issues.push(mk("error", "badRange", `"${text}" is not a valid range.`, `"${text}" មិនមែនជាជួរត្រឹមត្រូវទេ។`, key));
    return null;
  }
  const v = rawValue(left, key, c);
  if (v === null || !checkRange(v, key, c)) return null;
  if (step === undefined) {
    addValue(f, key, v, d);
    return { text, kind: "value", from: v, to: v, values: [key === "dow" ? canonDow(v, d) : v] };
  }
  if (!d.startStep) {
    issues.push(
      mk(
        "error",
        "startStepNotAllowed",
        `"${text}" (a single value with a step) is not valid in ${d.label}; write ${left}-${b.max}/${step} instead.`,
        `"${text}" (តម្លៃតែមួយមានជំហាន) មិនត្រឹមត្រូវក្នុង ${d.label} ទេ សូមសរសេរ ${left}-${b.max}/${step} ជំនួស។`,
        key,
      ),
    );
    return null;
  }
  const vals = apply(v, b.max, step, false);
  return vals ? { text, kind: "startStep", from: v, to: b.max, step, values: vals } : null;
}

/** Parses one field (a comma separated list of items). */
function parseField(text: string, key: FieldKey, c: Ctx): Fld {
  const f = emptyFld(key, text, 70);
  if (key === "year") f.mask = new Uint8Array(2200);
  if (text.length === 0) {
    c.issues.push(mk("error", "emptyField", `The ${FIELD_LABEL[key][0]} field is empty.`, `វាល${FIELD_LABEL[key][1]}ទទេ។`, key));
    return f;
  }
  const raw = text.split(",");
  if (raw.length > MAX_ITEMS) {
    c.issues.push(
      mk(
        "error",
        "tooManyItems",
        `The ${FIELD_LABEL[key][0]} field lists more than ${MAX_ITEMS} items.`,
        `វាល${FIELD_LABEL[key][1]}មានធាតុលើសពី ${MAX_ITEMS}។`,
        key,
      ),
    );
    return f;
  }
  const seen = new Set<string>();
  for (const part of raw) {
    if (seen.has(part))
      c.issues.push(
        mk(
          "warning",
          "duplicateItem",
          `"${part}" appears twice in the ${FIELD_LABEL[key][0]} field.`,
          `"${part}" លេចឡើងពីរដងក្នុងវាល${FIELD_LABEL[key][1]}។`,
          key,
        ),
      );
    seen.add(part);
    const it = parseItem(part, key, f, c, raw.length === 1);
    if (it) f.items.push(it);
  }
  f.question = f.items.length > 0 && f.items.every((i) => i.kind === "question");
  f.star = f.items.length > 0 && f.items.every((i) => i.kind === "star" || i.kind === "question");
  const first = f.items[0];
  f.starFlag =
    !!first &&
    (first.kind === "question" ||
      first.kind === "star" ||
      (first.kind === "step" && first.text.startsWith("*") && (c.d.starStepIsStar || (first.step ?? 1) <= 1)));
  const set: number[] = [];
  const max = key === "year" ? 2199 : 69;
  for (let v = 0; v <= max; v += 1) if (f.mask[v]) set.push(v);
  f.values = set;
  return f;
}

const KEYS: FieldKey[] = ["second", "minute", "hour", "dom", "month", "dow", "year"];

function blank(key: FieldKey, d: Dialect): Fld {
  const f = emptyFld(key, key === "second" ? "0" : "*", key === "year" ? 2200 : 70);
  if (key === "second") {
    f.mask[0] = 1;
    f.values = [0];
    f.items = [{ text: "0", kind: "value", from: 0, to: 0, values: [0] }];
  } else {
    const b = boundsOf(d, key);
    const lo = key === "year" ? b.min : key === "dow" ? 0 : b.min;
    const hi = key === "year" ? b.max : key === "dow" ? 6 : b.max;
    for (let v = lo; v <= hi; v += 1) {
      f.mask[v] = 1;
      f.values.push(v);
    }
    f.star = true;
    f.starFlag = true;
    f.items = [{ text: "*", kind: "star", from: lo, to: hi, values: [...f.values] }];
  }
  return f;
}

const TZ_PREFIX = /^(?:CRON_TZ|TZ)=(\S+)\s+/;

/** Parses a cron expression in a given dialect ("auto" detects it). */
export function parseCron(input: string, dialect: DialectId | "auto" = "auto", opts: ParseOptions = {}): ParseResult {
  const bad = unsafeText(input);
  const fallback: DialectId = dialect === "auto" ? "unix" : dialect;
  if (bad) return { ok: false, kind: "cron", dialect: fallback, issues: [bad] };
  let text = input.trim();
  if (text === "")
    return { ok: false, kind: "cron", dialect: fallback, issues: [mk("error", "empty", "The expression is empty.", "កន្សោមទទេ។")] };
  let id: DialectId = fallback;
  let wrapped: "cron" | "rate" | "at" | null = null;
  const wm = /^(cron|rate|at)\s*\((.*)\)$/is.exec(text);
  if (wm) {
    wrapped = wm[1].toLowerCase() as "cron" | "rate" | "at";
    text = wm[2].trim();
    if (dialect === "auto") id = "eventbridge";
    if (id !== "eventbridge")
      return {
        ok: false,
        kind: "cron",
        dialect: id,
        issues: [
          mk(
            "error",
            "wrapper",
            `${wrapped}(...) is the AWS EventBridge form, not ${DIALECTS[id].label}.`,
            `${wrapped}(...) គឺជាទម្រង់ AWS EventBridge មិនមែន ${DIALECTS[id].label} ទេ។`,
          ),
        ],
      };
  } else if (dialect === "auto") id = detectDialect(text).best;
  if (wrapped === "rate") return parseRate(text);
  if (wrapped === "at") return parseAt(text);
  const issues: Issue[] = [];
  const d = DIALECTS[id];
  let tz: string | null = null;
  const tzm = TZ_PREFIX.exec(text);
  if (tzm) {
    if (d.tz !== "prefix" && !opts.allowTzPrefix)
      issues.push(
        mk(
          d.id === "k8s" ? "warning" : "error",
          "tzPrefix",
          d.id === "k8s"
            ? "CRON_TZ=/TZ= in a Kubernetes schedule is not an officially supported way to set the zone; use spec.timeZone."
            : `${tzm[0].trim()} is not a documented way to set the time zone in ${d.label}.`,
          d.id === "k8s"
            ? "CRON_TZ=/TZ= ក្នុងកាលវិភាគ Kubernetes មិនមែនជាវិធីផ្លូវការទេ សូមប្រើ spec.timeZone។"
            : `${tzm[0].trim()} មិនមែនជាវិធីដែលមានក្នុងឯកសារដើម្បីកំណត់តំបន់ម៉ោងក្នុង ${d.label} ទេ។`,
        ),
      );
    tz = tzm[1];
    text = text.slice(tzm[0].length);
  }
  let macro: string | null = null;
  if (text.startsWith("@")) {
    const m = text.toLowerCase();
    if (/\s/.test(m))
      return fail(
        id,
        issues,
        mk("error", "macroExtra", "A macro such as @daily takes no further fields.", "macro ដូចជា @daily មិនមានវាលបន្ថែមទេ។"),
      );
    if (m === "@reboot") {
      if (!d.macros.includes("@reboot"))
        return fail(
          id,
          issues,
          mk("error", "macroNotAllowed", `@reboot is not available in ${d.label}.`, `@reboot មិនមានក្នុង ${d.label} ទេ។`),
        );
      return {
        ok: true,
        kind: "reboot",
        dialect: id,
        issues: [
          ...issues,
          mk(
            "info",
            "reboot",
            "@reboot runs once at daemon start, it has no calendar schedule.",
            "@reboot ដំណើរការម្តងពេលចាប់ផ្តើម daemon ហើយគ្មានកាលវិភាគប្រតិទិនទេ។",
          ),
        ],
      };
    }
    if (!d.macros.includes(m))
      return fail(
        id,
        issues,
        mk(
          "error",
          "macroNotAllowed",
          `${text} is not a supported macro in ${d.label}${d.macros.length ? ` (use ${d.macros.join(", ")})` : " (macros are not available)"}.`,
          `${text} មិនមែនជា macro ដែលគាំទ្រក្នុង ${d.label} ទេ។`,
        ),
      );
    macro = m;
    text = MACRO_EXPANSION[m];
  }
  const toks = text.split(/\s+/);
  if (toks.length > 12)
    return fail(
      id,
      issues,
      mk(
        "error",
        "tooManyFields",
        `The expression has ${toks.length} fields; ${d.label} has ${d.counts.join(" or ")}.`,
        `កន្សោមមាន ${toks.length} វាល ហើយ ${d.label} មាន ${d.counts.join(" ឬ ")}។`,
      ),
    );
  let n = toks.length;
  let order = d.order[n];
  if (!order && macro) {
    // macro expansion is five Unix fields: adapt to the dialect layout
    n = d.counts[0];
    order = d.order[n];
  }
  if (!order) {
    const hint =
      n === 5 && d.counts.includes(6)
        ? d.id === "eventbridge"
          ? " Add the year field at the end (for example *)."
          : " Add a seconds field first."
        : n === 6 && d.counts.includes(5)
          ? " This looks like a 6-field expression with seconds; this dialect has five fields."
          : "";
    return fail(
      id,
      issues,
      mk(
        "error",
        "fieldCount",
        `${d.label} needs ${d.counts.join(" or ")} fields but found ${n}.${hint}`,
        `${d.label} ត្រូវការ ${d.counts.join(" ឬ ")} វាល ប៉ុន្តែរកឃើញ ${n}។`,
      ),
    );
  }
  let values = toks;
  if (macro) {
    // map five Unix tokens onto the dialect's order
    const unixTokens = toks;
    const byKey: Partial<Record<FieldKey, string>> = {
      minute: unixTokens[0],
      hour: unixTokens[1],
      dom: unixTokens[2],
      month: unixTokens[3],
      dow: unixTokens[4],
    };
    values = order.map((k) => byKey[k] ?? (k === "second" ? "0" : "*"));
    if (d.mustQuestion) values = order.map((k, i) => (k === "dow" ? "?" : values[i]));
  }
  const c: Ctx = {
    d,
    issues,
    opts,
    domX: { last: false, lastOffsets: [], lastWeekday: false, nearest: [] },
    dowX: { nth: [], last: [] },
    hashUsed: false,
  };
  const fields = {} as Record<FieldKey, Fld>;
  for (const k of KEYS) fields[k] = blank(k, d);
  order.forEach((k, i) => {
    fields[k] = parseField(values[i], k, c);
  });
  if (d.mustQuestion && !macro) {
    const dq = fields.dom.question;
    const wq = fields.dow.question;
    if (dq === wq)
      issues.push(
        mk(
          "error",
          "needQuestion",
          dq
            ? "Day-of-month and day-of-week are both `?`; exactly one must be `?` and the other must hold the days."
            : `${d.label} requires "?" in either day-of-month or day-of-week (not both restricted, not both *).`,
          dq
            ? "ថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍ទាំងពីរជា `?` ហើយត្រូវមានតែមួយដែលជា `?`។"
            : `${d.label} តម្រូវឱ្យមាន "?" ក្នុងថ្ងៃក្នុងខែ ឬថ្ងៃក្នុងសប្តាហ៍ (មិនមែនទាំងពីរកំណត់ ឬទាំងពីរជា * ទេ)។`,
          "dom",
        ),
      );
  }
  if (d.id === "spring" && d.rule === "and" && !fields.dom.star && !fields.dow.star && !fields.dom.question && !fields.dow.question)
    issues.push(
      mk(
        "info",
        "andRule",
        "In Spring both day-of-month and day-of-week must match (AND); Unix cron uses OR here.",
        "ក្នុង Spring ថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍ត្រូវតែត្រូវគ្នាទាំងពីរ (AND) ខណៈ Unix cron ប្រើ OR។",
      ),
    );
  if (d.rule === "or" && !fields.dom.starFlag && !fields.dow.starFlag && fields.dom.items.length && fields.dow.items.length)
    issues.push(
      mk(
        "info",
        "orRule",
        "Both day-of-month and day-of-week are restricted: a day matches when EITHER field matches (Vixie rule).",
        "ទាំងថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍មានកំណត់៖ ថ្ងៃត្រូវគ្នាពេលវាលណាមួយត្រូវ (ច្បាប់ Vixie)។",
        "dow",
      ),
    );
  if (c.hashUsed)
    issues.push(
      mk(
        "info",
        "hashStandIn",
        `H values were resolved with the stand-in seed "${opts.seed ?? "job"}"; Jenkins derives its own value from the job name.`,
        `តម្លៃ H ត្រូវបានគណនាដោយ seed ជំនួស "${opts.seed ?? "job"}" ហើយ Jenkins ទាញយកតម្លៃពីឈ្មោះការងារ។`,
      ),
    );
  if (d.id === "eventbridge")
    issues.push(mk("info", "utcRule", "EventBridge rules evaluate cron in UTC.", "ច្បាប់ EventBridge វាយតម្លៃ cron ជា UTC។"));
  const hasErr = issues.some((i) => i.severity === "error");
  const cron: Cron = {
    dialect: id,
    source: input.trim(),
    tz,
    macro,
    fields,
    hasSeconds: order.includes("second"),
    hasYear: order.includes("year"),
    domX: c.domX,
    dowX: c.dowX,
    hashUsed: c.hashUsed,
  };
  return { ok: !hasErr, kind: "cron", dialect: id, cron: hasErr ? undefined : cron, issues };
}

function fail(dialect: DialectId, issues: Issue[], issue: Issue): ParseResult {
  return { ok: false, kind: "cron", dialect, issues: [...issues, issue] };
}

const RATE = /^(\d+)\s+(minute|minutes|hour|hours|day|days)$/i;
function parseRate(body: string): ParseResult {
  const m = RATE.exec(body.trim());
  const issues: Issue[] = [];
  if (!m)
    return {
      ok: false,
      kind: "rate",
      dialect: "eventbridge",
      issues: [
        mk(
          "error",
          "rateSyntax",
          "rate() needs a positive whole number and a unit: rate(5 minutes), rate(1 hour), rate(7 days).",
          "rate() ត្រូវការចំនួនគត់វិជ្ជមាន និងឯកតា៖ rate(5 minutes), rate(1 hour), rate(7 days)។",
        ),
      ],
    };
  const v = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (v < 1) issues.push(mk("error", "rateZero", "The rate value must be at least 1.", "តម្លៃ rate ត្រូវតែយ៉ាងហោចណាស់ ១។"));
  else if (v === 1 && unit.endsWith("s"))
    issues.push(
      mk(
        "error",
        "rateUnit",
        `With a value of 1 the unit must be singular: rate(1 ${unit.slice(0, -1)}).`,
        `ពេលតម្លៃ ១ ឯកតាត្រូវតែជាឯកវចនៈ៖ rate(1 ${unit.slice(0, -1)})។`,
      ),
    );
  else if (v > 1 && !unit.endsWith("s"))
    issues.push(
      mk(
        "error",
        "rateUnit",
        `With a value above 1 the unit must be plural: rate(${v} ${unit}s).`,
        `ពេលតម្លៃលើសពី ១ ឯកតាត្រូវតែជាពហុវចនៈ៖ rate(${v} ${unit}s)។`,
      ),
    );
  const ms = v * (unit.startsWith("minute") ? 60_000 : unit.startsWith("hour") ? 3_600_000 : 86_400_000);
  const ok = !issues.some((i) => i.severity === "error");
  if (ok && v > 1_000_000) issues.push(mk("warning", "rateHuge", "The period is very large.", "រយៈពេលធំខ្លាំង។"));
  issues.push(
    mk(
      "info",
      "rateNote",
      "rate() counts from when the rule is created, not from a calendar boundary.",
      "rate() រាប់ពេលបង្កើតច្បាប់ មិនមែនពីព្រំដែនប្រតិទិនទេ។",
    ),
  );
  return { ok, kind: "rate", dialect: "eventbridge", issues, rateMs: ok ? ms : undefined };
}

function parseAt(body: string): ParseResult {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(body.trim());
  if (!m)
    return {
      ok: false,
      kind: "at",
      dialect: "eventbridge",
      issues: [
        mk(
          "error",
          "atSyntax",
          "at() needs yyyy-mm-ddThh:mm:ss, for example at(2026-03-01T09:30:00).",
          "at() ត្រូវការ yyyy-mm-ddThh:mm:ss ឧទាហរណ៍ at(2026-03-01T09:30:00)។",
        ),
      ],
    };
  const [y, mo, da, h, mi, s] = m.slice(1).map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, da, h, mi, s));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== da || h > 23 || mi > 59 || s > 59)
    return {
      ok: false,
      kind: "at",
      dialect: "eventbridge",
      issues: [mk("error", "atDate", "That calendar date or time does not exist.", "កាលបរិច្ឆេទ ឬម៉ោងនោះមិនមានទេ។")],
    };
  return {
    ok: true,
    kind: "at",
    dialect: "eventbridge",
    at: body.trim(),
    issues: [mk("info", "atOnce", "at() fires once (EventBridge Scheduler).", "at() ដំណើរការម្តង (EventBridge Scheduler)។")],
  };
}

// ------------------------------------------------------------------------------------------------- detection
export interface Detection {
  best: DialectId;
  candidates: DialectId[];
  reason: Pair;
}

/** Guesses the dialect from the shape of an expression (field count, H, ?, L/W/#, names). */
export function detectDialect(input: string): Detection {
  let text = input.trim();
  if (/^(cron|rate|at)\s*\(/i.test(text))
    return {
      best: "eventbridge",
      candidates: ["eventbridge"],
      reason: ["It is written as cron(...), rate(...) or at(...).", "សរសេរជា cron(...) rate(...) ឬ at(...)។"],
    };
  text = text.replace(TZ_PREFIX, "");
  if (text.startsWith("@"))
    return {
      best: "unix",
      candidates: ["unix", "k8s", "jenkins", "spring", "gcp"],
      reason: ["A macro such as @daily works in several dialects.", "macro ដូចជា @daily ដំណើរការក្នុងគ្រាមភាសាច្រើន។"],
    };
  const toks = text.split(/\s+/).filter(Boolean);
  const joined = toks.join(" ");
  const special = /[LW#]|\?/.test(
    joined.replace(/[A-Za-z]{3}/g, (s) =>
      /^(SUN|MON|TUE|WED|THU|FRI|SAT|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)$/i.test(s) ? "" : s,
    ),
  );
  if (toks.length === 7)
    return { best: "quartz", candidates: ["quartz"], reason: ["Seven fields: Quartz with a year.", "វាលប្រាំពីរ៖ Quartz មានឆ្នាំ។"] };
  if (toks.length === 6) {
    if (/\bH\b|H\(/.test(joined))
      return {
        best: "cron6",
        candidates: ["cron6"],
        reason: ["H needs a Jenkins five-field expression.", "H ត្រូវការកន្សោម Jenkins ប្រាំវាល។"],
      };
    if (special)
      return {
        best: "quartz",
        candidates: ["quartz", "spring", "eventbridge"],
        reason: [
          "Six fields with ? L W or #: Quartz style (Spring also accepts them).",
          "វាលប្រាំមួយមាន ? L W ឬ #៖ ស្ទីល Quartz (Spring ក៏ទទួលដែរ)។",
        ],
      };
    return {
      best: "cron6",
      candidates: ["cron6", "spring", "azure", "quartz", "eventbridge"],
      reason: [
        "Six fields without special characters are ambiguous: Spring, Azure NCRONTAB, Quartz and generic seconds cron all look the same.",
        "វាលប្រាំមួយដែលគ្មានតួអក្សរពិសេសមិនច្បាស់លាស់៖ Spring, Azure NCRONTAB, Quartz និង cron វិនាទីទូទៅមើលទៅដូចគ្នា។",
      ],
    };
  }
  if (toks.length === 5) {
    if (/\bH\b|H\(|H\//.test(joined))
      return { best: "jenkins", candidates: ["jenkins"], reason: ["H is the Jenkins hash symbol.", "H គឺជានិមិត្តសញ្ញា hash របស់ Jenkins។"] };
    if (special)
      return {
        best: "k8s",
        candidates: ["k8s"],
        reason: ["? in five fields is accepted by Kubernetes.", "? ក្នុងវាលប្រាំត្រូវបានទទួលដោយ Kubernetes។"],
      };
    return {
      best: "unix",
      candidates: ["unix", "k8s", "github", "gitlab", "jenkins", "gcp"],
      reason: ["Five plain fields are the standard Unix form shared by many tools.", "វាលធម្មតាប្រាំគឺជាទម្រង់ Unix ស្តង់ដារដែលឧបករណ៍ច្រើនចែករំលែក។"],
    };
  }
  return {
    best: "unix",
    candidates: [],
    reason: ["The field count does not match any known dialect.", "ចំនួនវាលមិនត្រូវនឹងគ្រាមភាសាដែលស្គាល់ណាមួយទេ។"],
  };
}

// ------------------------------------------------------------------------------------------------- systemd OnCalendar
const SD_SHORT: Record<string, string> = {
  minutely: "*-*-* *:*:00",
  hourly: "*-*-* *:00:00",
  daily: "*-*-* 00:00:00",
  weekly: "Mon *-*-* 00:00:00",
  monthly: "*-*-01 00:00:00",
  quarterly: "*-01,04,07,10-01 00:00:00",
  semiannually: "*-01,07-01 00:00:00",
  yearly: "*-01-01 00:00:00",
  annually: "*-01-01 00:00:00",
};
const SD_DOW: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function sdSet(text: string, lo: number, hi: number, key: FieldKey, issues: Issue[], pad = false): number[] | null {
  const out = new Set<number>();
  if (text.split(",").length > MAX_ITEMS) {
    issues.push(mk("error", "tooManyItems", "Too many list items.", "ធាតុក្នុងបញ្ជីច្រើនពេក។", key));
    return null;
  }
  for (const part of text.split(",")) {
    const [rng, st] = part.split("/");
    const step = st === undefined ? 1 : /^\d+$/.test(st) ? Number(st) : NaN;
    if (!Number.isFinite(step) || step < 1) {
      issues.push(mk("error", "badStep", `Invalid repetition "${part}".`, `ការធ្វើម្តងទៀត "${part}" មិនត្រឹមត្រូវ។`, key));
      return null;
    }
    let a: number;
    let b: number;
    if (rng === "*") {
      a = lo;
      b = hi;
    } else if (rng.includes("..")) {
      const [x, y] = rng.split("..");
      if (!/^\d+$/.test(x) || !/^\d+$/.test(y)) {
        issues.push(mk("error", "badRange", `Invalid range "${rng}".`, `ជួរ "${rng}" មិនត្រឹមត្រូវ។`, key));
        return null;
      }
      a = Number(x);
      b = Number(y);
    } else if (/^\d+$/.test(rng)) {
      a = Number(rng);
      b = st === undefined ? a : hi;
    } else {
      issues.push(
        mk(
          "error",
          "badToken",
          `"${rng}" is not a valid ${FIELD_LABEL[key][0]} value.`,
          `"${rng}" មិនមែនជាតម្លៃ${FIELD_LABEL[key][1]}ត្រឹមត្រូវទេ។`,
          key,
        ),
      );
      return null;
    }
    if (a < lo || b > hi || a > b) {
      issues.push(
        mk("error", "outOfRange", `"${rng}" is outside ${lo}-${hi} or runs backwards.`, `"${rng}" នៅក្រៅ ${lo}-${hi} ឬដើរថយក្រោយ។`, key),
      );
      return null;
    }
    for (let v = a; v <= b; v += step) out.add(v);
  }
  void pad;
  return [...out].sort((p, q) => p - q);
}

/** Parses a systemd OnCalendar expression into the shared Cron model (UTC unless a zone suffix is present). */
export function parseOnCalendar(input: string): ParseResult {
  const bad = unsafeText(input);
  if (bad) return { ok: false, kind: "cron", dialect: "unix", issues: [bad] };
  const issues: Issue[] = [];
  let text = input.trim();
  if (!text) return { ok: false, kind: "cron", dialect: "unix", issues: [mk("error", "empty", "The expression is empty.", "កន្សោមទទេ។")] };
  let tz: string | null = null;
  const toks0 = text.split(/\s+/);
  const last = toks0[toks0.length - 1];
  if (toks0.length > 1 && /^(UTC|[A-Za-z]+\/[A-Za-z_+\-0-9/]+)$/.test(last)) {
    tz = last;
    toks0.pop();
    text = toks0.join(" ");
  }
  const sc = SD_SHORT[text.toLowerCase()];
  if (sc) text = sc;
  const toks = text.split(/\s+/);
  let dows: number[] | null = null;
  let date = "*-*-*";
  let time: string | null = null;
  for (const t of toks) {
    if (/^[A-Za-z]/.test(t)) {
      const ds = new Set<number>();
      for (const part of t.split(",")) {
        const [x, y] = part.toLowerCase().split("..");
        const a = SD_DOW[x.slice(0, 3)];
        const z = y === undefined ? a : SD_DOW[y.slice(0, 3)];
        if (a === undefined || z === undefined) {
          issues.push(mk("error", "badToken", `"${part}" is not a weekday.`, `"${part}" មិនមែនជាថ្ងៃក្នុងសប្តាហ៍ទេ។`, "dow"));
          return { ok: false, kind: "cron", dialect: "unix", issues };
        }
        for (let v = a; ; v = (v + 1) % 7) {
          ds.add(v);
          if (v === z) break;
        }
      }
      dows = [...ds].sort((p, q) => p - q);
    } else if (t.includes("-") && !t.includes(":")) date = t;
    else if (t.includes(":")) time = t;
    else if (t.includes("-")) date = t;
    else {
      issues.push(mk("error", "badToken", `"${t}" is not understood in an OnCalendar expression.`, `"${t}" មិនយល់ក្នុងកន្សោម OnCalendar ទេ។`));
      return { ok: false, kind: "cron", dialect: "unix", issues };
    }
  }
  const dateParts = date.replace("~", "-~").split("-");
  let ys = "*";
  let ms = "*";
  let ds = "*";
  if (dateParts.length === 3) [ys, ms, ds] = dateParts;
  else if (dateParts.length === 2) [ms, ds] = dateParts;
  else {
    issues.push(mk("error", "badToken", `"${date}" is not a valid date part.`, `"${date}" មិនមែនជាផ្នែកកាលបរិច្ឆេទត្រឹមត្រូវទេ។`));
    return { ok: false, kind: "cron", dialect: "unix", issues };
  }
  let lastDay = false;
  if (ds.includes("~")) {
    if (ds !== "~01" && ds !== "~1") {
      issues.push(
        mk(
          "error",
          "unsupported",
          "Only `~01` (last day of the month) is supported for the `~` form.",
          "ទម្រង់ `~` គាំទ្រតែ `~01` (ថ្ងៃចុងខែ) ប៉ុណ្ណោះ។",
          "dom",
        ),
      );
      return { ok: false, kind: "cron", dialect: "unix", issues };
    }
    lastDay = true;
    ds = "*";
  }
  const [h, mi, se] = (time ?? (dateParts.length ? "00:00:00" : "00:00:00")).split(":");
  const hs = sdSet(h ?? "*", 0, 23, "hour", issues);
  const mis = sdSet(mi ?? "00", 0, 59, "minute", issues);
  const ses = sdSet(se ?? "00", 0, 59, "second", issues);
  const mos = sdSet(ms, 1, 12, "month", issues);
  const dss = sdSet(ds, 1, 31, "dom", issues);
  const yrs = ys === "*" ? null : sdSet(ys, 1970, 2199, "year", issues);
  if (!hs || !mis || !ses || !mos || !dss || (ys !== "*" && !yrs)) return { ok: false, kind: "cron", dialect: "unix", issues };
  const d = DIALECTS.quartz;
  const fields = {} as Record<FieldKey, Fld>;
  for (const k of KEYS) fields[k] = blank(k, d);
  const setF = (k: FieldKey, vals: number[], text2: string, star: boolean) => {
    const f = emptyFld(k, text2, k === "year" ? 2200 : 70);
    for (const v of vals) f.mask[v] = 1;
    f.values = vals;
    f.star = star;
    f.starFlag = star;
    f.items = [{ text: text2, kind: star ? "star" : "value", values: vals }];
    fields[k] = f;
  };
  setF("second", ses, se ?? "00", false);
  setF("minute", mis, mi ?? "00", mi === "*");
  setF("hour", hs, h ?? "*", h === "*");
  if (lastDay) setF("dom", [], "L", false);
  else setF("dom", dss, ds, ds === "*");
  setF("month", mos, ms, ms === "*");
  if (dows) setF("dow", dows, dows.join(","), false);
  if (yrs) setF("year", yrs, ys, false);
  issues.push(
    mk("info", "systemdAnd", "systemd requires the weekday AND the date to match.", "systemd តម្រូវឱ្យថ្ងៃក្នុងសប្តាហ៍ និងកាលបរិច្ឆេទត្រូវគ្នាទាំងពីរ។"),
  );
  const cron: Cron = {
    dialect: "quartz",
    source: input.trim(),
    tz,
    macro: null,
    fields,
    hasSeconds: true,
    hasYear: !!yrs,
    domX: { last: lastDay, lastOffsets: [], lastWeekday: false, nearest: [] },
    dowX: { nth: [], last: [] },
    hashUsed: false,
  };
  return { ok: true, kind: "cron", dialect: "quartz", cron, issues };
}
