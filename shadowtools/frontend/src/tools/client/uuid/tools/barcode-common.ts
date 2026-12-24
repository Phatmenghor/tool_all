/* Shared helpers for the barcode family: option builders, line parsing and report rows. */
import { LIMITS, fail } from "../core/errors";
import { randomString } from "../core/bytes";
import type { Opts } from "../../shared/opts";
import { GS1_LENGTHS, compact, gs1CheckDigit, isDigits } from "../core/check";
import { sel, type IdOption, type Pair } from "../core/spec";

export type Row = Record<string, string | number | boolean | null>;

export const NOT_REGISTERED =
  "Generated numbers are syntactically valid test numbers. They are not registered or assigned by GS1, the ISBN or ISSN agencies.";

export const opt = (
  name: string,
  type: IdOption["type"],
  def: IdOption["default"],
  desc: Pair,
  extra: Partial<IdOption> = {},
): IdOption => ({
  name,
  type,
  default: def,
  desc,
  ...extra,
});

const MODE_DESC: Pair = [
  "What to do: generate new numbers, validate existing ones or complete numbers that lack the check digit.",
  "អ្វីដែលត្រូវធ្វើ៖ បង្កើតលេខថ្មី ផ្ទៀងផ្ទាត់លេខមានស្រាប់ ឬបំពេញលេខដែលខ្វះខ្ទង់ត្រួតពិនិត្យ។",
];
export const modeOpt = (values: readonly string[], def: string): IdOption => ({ ...sel("mode", values, def), desc: MODE_DESC });
export const optionalInput: IdOption = { name: "input", type: "textarea", required: false };

/** Non-empty trimmed lines, capped so a hostile paste cannot freeze the tab. */
export function lineList(text: string): string[] {
  const list = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) fail("inputRequired");
  if (list.length > LIMITS.maxItems) fail("countOutOfRange", { max: LIMITS.maxItems });
  return list;
}

/** Echo of an input line inside a report, shortened so one huge line cannot blow up the output. */
export const echo = (s: string): string => (s.length > 64 ? `${s.slice(0, 64)}...` : s);

export const randomDigits = (n: number): string => (n > 0 ? randomString("0123456789", n) : "");

/** A digit-only option value no longer than `max`; empty gives the default. */
export function digitOption(raw: string | null, def: string, max: number): string {
  const v = (raw ?? "").replace(/[-\s]/g, "") || def;
  if (!/^[0-9]*$/.test(v) || v.length > max) fail("invalidDigits");
  return v;
}

export const summary = (kind: string, mode: string, rows: Row[], extra: Record<string, unknown> = {}) => {
  const ok = rows.filter((r) => r.status === "ok").length;
  return { kind, mode, ...extra, total: rows.length, ok, failed: rows.length - ok, results: rows };
};

export type Mode = "generate" | "validate" | "complete";
export const MODES = ["generate", "validate", "complete"] as const;
export const modeOf = (o: Opts) => o.choice<Mode>("mode", MODES, "validate");

export const bad = (input: string, status: string, extra: Row = {}): Row => ({ input: echo(input), status, ...extra });
export const prefixOpt = (en: string, kh: string, def = ""): ReturnType<typeof opt> => opt("prefix", "text", def, [en, kh]);
export const TEST_NOTE: Pair = [
  "A generated number is a syntactically valid test number. It is not registered with, or assigned by, any agency and may collide with a real item.",
  "លេខដែលបង្កើតគឺជាលេខសាកល្បងដែលត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធ។ វាមិនត្រូវបានចុះបញ្ជី ឬកំណត់ដោយទីភ្នាក់ងារណាមួយទេ ហើយអាចជាន់នឹងទំនិញពិត។",
];
export const joinNote = (a: Pair, b: Pair): Pair => [`${a[0]} ${b[0]}`, `${a[1]} ${b[1]}`];

// ------------------------------------------------------------------------------------------------- GS1 numbers
const EAN13_USE = (n: string): string | null => {
  const p3 = n.slice(0, 3);
  if (n.startsWith("9790")) return "ISMN (printed music)";
  if (p3 === "978" || p3 === "979") return "ISBN (Bookland)";
  if (p3 === "977") return "ISSN (serials)";
  if (n.startsWith("02") || (p3 >= "200" && p3 <= "299")) return "restricted distribution (in-store use)";
  if ((p3 >= "981" && p3 <= "984") || n.startsWith("99")) return "coupons";
  return null;
};
const UPC_USE: Record<string, string> = {
  "0": "regular items",
  "1": "regular items",
  "2": "variable-measure items (in-store)",
  "3": "drug and health items (NDC)",
  "4": "restricted distribution (in-store use)",
  "5": "coupons",
  "6": "regular items",
  "7": "regular items",
  "8": "regular items",
  "9": "regular items",
};
const usageOf = (n: string): string | null => (n.length === 13 ? EAN13_USE(n) : n.length === 12 ? UPC_USE[n[0]] : null);

/** One GS1 number: `lengths` are the allowed full lengths (null: any length 2 to 31). */
export function gs1Row(raw: string, lengths: readonly number[] | null, complete: boolean): Row {
  const s = compact(raw);
  if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
  if (!isDigits(s)) return bad(raw, "not-digits");
  const full = complete ? s.length + 1 : s.length;
  if (lengths ? !lengths.includes(full) : full < 2 || full > 31) return bad(raw, "wrong-length", { length: s.length });
  const data = complete ? s : s.slice(0, -1);
  const expected = gs1CheckDigit(data);
  const number = data + expected;
  const wrong = !complete && number !== s;
  return {
    input: echo(raw),
    status: wrong ? "bad-check-digit" : "ok",
    number: complete ? number : s,
    type: GS1_LENGTHS[full] ?? `GS1 key of ${full} digits`,
    checkDigit: complete ? expected : Number(s.at(-1)),
    expectedCheckDigit: expected,
    expectedNumber: wrong ? number : null,
    gtin14: full <= 14 ? number.padStart(14, "0") : null,
    use: usageOf(number),
  };
}
