/* Browser port of shadowtools-worker/app/tools/calc_common.py.
 * Exact decimal maths (decimal.js, 40 significant digits like the worker's `@cc.hp`), the same input checks and
 * the same error messages, so a CLIENT_SIDE calculator answers exactly like the old SERVER_WORKER one. */
import DecimalBase from "decimal.js";
import { ClientToolError, type Options } from "./report";
import { runtimeT } from "@/i18n/runtime";

/** 40-digit context; arithmetic rounds half-even (Python's default), explicit quantising rounds half-up. */
export const D = DecimalBase.clone({ precision: 40, rounding: DecimalBase.ROUND_HALF_EVEN, toExpNeg: -9e15, toExpPos: 9e15 });
export type Dec = InstanceType<typeof D>;

export const HALF_UP = DecimalBase.ROUND_HALF_UP;
export const HALF_EVEN = DecimalBase.ROUND_HALF_EVEN;
export const CEIL = DecimalBase.ROUND_CEIL;
export const FLOOR = DecimalBase.ROUND_FLOOR;

export const MAX_ABS = new D("1e15");
export const MAX_SCHEDULE = 1_200;
const NUM_RE = /^[+-]?(?:\d[\d,_ ]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$/;
const MAX_TOKEN = 80;

/* Python's Decimal `quantize` refuses an answer with more digits than the context precision (28 by default, 40 inside
 * the worker's `@cc.hp` / `localcontext(prec=40)`), and `to_422` turns that into NUMBER_TOO_LARGE. We keep the same rule. */
let ctxPrec = 28;

/** Run `fn` with 40-digit context precision, like the worker's `@cc.hp` decorator. */
export function withHp<T>(fn: () => T): T {
  const prev = ctxPrec;
  ctxPrec = 40;
  try {
    return fn();
  } finally {
    ctxPrec = prev;
  }
}

/** `@cc.hp` for a report engine. */
export const hp =
  <A extends unknown[], R>(engine: (...a: A) => R) =>
  (...a: A): R =>
    withHp(() => engine(...a));

/** Quantise half-up to `places`, refusing results longer than the context precision. */
function quantize(x: InstanceType<typeof D>, places: number): InstanceType<typeof D> {
  const r = x.toDecimalPlaces(places, DecimalBase.ROUND_HALF_UP);
  if (!r.isZero() && r.e + 1 + places > ctxPrec) {
    throw new ClientToolError("NUMBER_TOO_LARGE", runtimeT("engineErrors.shared.theNumbersAreTooLarge"));
  }
  return r;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const groupInt = (n: Dec | number) => new D(n).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export interface DecOpts {
  label?: string;
  def?: number | string | null;
  lo?: number | string;
  hi?: number | string;
  required?: boolean;
  positive?: boolean;
  nonneg?: boolean;
  integer?: boolean;
  cap?: number | string;
}

/** `cc.dec`: read one number as a Decimal with range checks; returns null when empty and optional. */
export function dec(o: Options, name: string, opts: DecOpts = {}): Dec | null {
  const label = opts.label ?? name;
  const raw = o[name];
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    if (opts.required && (opts.def === undefined || opts.def === null)) {
      throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.shared.pleaseEnter", { label }));
    }
    return opts.def === undefined || opts.def === null ? null : new D(String(opts.def));
  }
  if (typeof raw === "boolean")
    throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeANumber2", { label: cap(label) }));
  const s = String(raw).trim();
  if (s.length > MAX_TOKEN) {
    throw new ClientToolError("NUMBER_TOO_LARGE", runtimeT("engineErrors.shared.isTooLongToBe", { label: cap(label) }));
  }
  if (!NUM_RE.test(s)) {
    throw new ClientToolError(
      "INVALID_OPTION",
      `${cap(label)} must be a number such as 1250.50 (letters, NaN and Infinity are not allowed).`,
    );
  }
  let d: Dec;
  try {
    d = new D(s.replace(/[,_ ]/g, ""));
  } catch {
    throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeANumber2", { label: cap(label) }));
  }
  if (!d.isFinite())
    throw new ClientToolError("INVALID_OPTION", runtimeT("engineErrors.shared.mustBeAFiniteNumber", { label: cap(label) }));
  const limit = opts.cap !== undefined ? new D(opts.cap) : MAX_ABS;
  if (d.abs().gt(limit)) {
    throw new ClientToolError(
      "NUMBER_TOO_LARGE",
      runtimeT("engineErrors.shared.isTooLargeTheLimit", { label: cap(label), limit: groupInt(limit) }),
    );
  }
  if (opts.integer && !d.isInteger())
    throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.shared.mustBeAWholeNumber", { label: cap(label) }));
  if (opts.positive && d.lte(0))
    throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.shared.mustBeGreaterThan0", { label: cap(label) }));
  if (opts.nonneg && d.lt(0))
    throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.shared.cannotBeNegative", { label: cap(label) }));
  const { lo, hi } = opts;
  if ((lo !== undefined && d.lt(lo)) || (hi !== undefined && d.gt(hi))) {
    if (lo === undefined)
      throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.shared.mustBeOrLess", { label: cap(label), hi }));
    if (hi === undefined)
      throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.shared.mustBeOrMore", { label: cap(label), lo }));
    throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.shared.mustBeBetweenAnd2", { label: cap(label), lo, hi }));
  }
  return d;
}

/** `cc.need`: a value that must be present. */
export function need(d: Dec | null, label: string): Dec {
  if (d === null) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.shared.pleaseEnter", { label }));
  return d;
}

/** `cc.amount`: a non-negative money amount. */
export function amount(
  o: Options,
  name: string,
  label: string,
  opts: { required?: boolean; def?: number | null; positive?: boolean } = {},
): Dec | null {
  return dec(o, name, { label, def: opts.def, required: opts.required ?? true, nonneg: true, positive: opts.positive });
}

/** `cc.rate`: a percentage between 0 and `hi`. */
export function rate(
  o: Options,
  name: string,
  label: string,
  opts: { required?: boolean; def?: number | null; hi?: number } = {},
): Dec | null {
  return dec(o, name, { label, def: opts.def, required: opts.required ?? true, lo: 0, hi: opts.hi ?? 1000 });
}

/** `cc.q2`: round half-up to cents. */
export const q2 = (d: Dec | number) => quantize(new D(d), 2);

/** `cc.money`: fixed two-decimal string ("1234.50"). */
export const money = (d: Dec | number) => q2(d).toFixed(2);

/** `cc.num`: a clean JSON number (whole numbers stay whole, others rounded half-up to `places`). */
export function num(d: Dec | number | null | undefined, places = 6): number | null {
  if (d === null || d === undefined) return null;
  const x = new D(d);
  if (x.isInteger() && x.abs().lt("1e15")) return x.toNumber();
  return quantize(x, places).toNumber();
}

/** `cc.pct`. */
export const pct = (d: Dec | number, places = 2) => num(d, places) as number;

/** `cc.plain`: decimal text without exponent or trailing zeros. */
export function plain(d: Dec | number, places = 10): string {
  let s = quantize(new D(d), places).toFixed(places);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" || s === "" ? "0" : s;
}

/** `cc.div`: division that names the field when it would divide by zero. */
export function div(a: Dec, b: Dec, what = "the value"): Dec {
  if (b.isZero()) throw new ClientToolError("DIVISION_BY_ZERO", runtimeT("engineErrors.shared.thisWouldDivideByZero", { what }));
  return a.div(b);
}

/** Decimal `to_integral_value()` (default context rounding is half-even). */
export const integral = (d: Dec, rounding: DecimalBase.Rounding = HALF_EVEN) => d.toDecimalPlaces(0, rounding);

/** Thousands separators like Python's `f"{n:,}"`. */
export const commas = (n: number | bigint | Dec) =>
  (typeof n === "bigint" ? n.toString() : new D(n).toFixed(0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
