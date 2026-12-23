/* Small Python-compatibility helpers shared by every port, so numbers and text come out exactly like the worker's. */
import DecimalBase from "decimal.js";

const Exact = DecimalBase.clone({ precision: 120, toExpNeg: -9e15, toExpPos: 9e15 });

/** Python `round(x, n)`: half-even on the double's exact binary value (round(2.675, 2) == 2.67). Without `n` it returns a whole number. */
export function pyRound(x: number, n = 0): number {
  if (!Number.isFinite(x)) return x;
  const exact = new Exact(x.toPrecision(100));
  if (n >= 0) return exact.toDecimalPlaces(n, DecimalBase.ROUND_HALF_EVEN).toNumber();
  return exact.toNearest(new Exact(10).pow(-n), DecimalBase.ROUND_HALF_EVEN).toNumber();
}

/** Python `int(x)` for a float (truncates toward zero). */
export const pyInt = (x: number) => Math.trunc(x);

/** Python float `%`: the result has the sign of the divisor. */
export function pyMod(a: number, b: number): number {
  const r = a % b;
  return r !== 0 && r < 0 !== b < 0 ? r + b : r;
}

/** Python integer floor division. */
export const pyDiv = (a: number, b: number) => Math.floor(a / b);

/** Python `f"{v:.{sig}g}"`. */
export function formatG(v: number, sig = 6): string {
  if (v === 0) return Object.is(v, -0) ? "-0" : "0";
  const [mant, expS] = v.toExponential(sig - 1).split("e");
  const exp = Number(expS);
  if (exp < -4 || exp >= sig) {
    const m = mant.includes(".") ? mant.replace(/0+$/, "").replace(/\.$/, "") : mant;
    return `${m}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  }
  const fixed = v.toFixed(Math.max(0, sig - 1 - exp));
  return fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, "") : fixed;
}

/** Python `f"{v:,}"` / `f"{v:,.Nf}"`. */
export function commaNum(v: number, decimals?: number): string {
  const s = decimals === undefined ? String(v) : pyFixed(v, decimals);
  const [i, f] = s.split(".");
  const neg = i.startsWith("-");
  const body = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + body + (f !== undefined ? `.${f}` : "");
}

/** Python `f"{v:.Nf}"`: half-even on the exact binary value (JS toFixed is not always correctly rounded). */
export function pyFixed(v: number, n: number): string {
  if (!Number.isFinite(v)) return v > 0 ? "inf" : v < 0 ? "-inf" : "nan";
  return new Exact(v.toPrecision(100)).toDecimalPlaces(n, DecimalBase.ROUND_HALF_EVEN).toFixed(n);
}

/** Python `str.title()`. */
export const pyTitle = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[^\p{L}\p{N}'])(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase())
    .replace(/'(\p{L})/gu, (_m, c: string) => `'${c.toLowerCase()}`);

/** Python `str.capitalize()`. */
export const pyCapitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

/** Every line break Python's `str.splitlines()` knows (U+2028 / U+2029 added by code point so no literal separator sits in the source). */
export const LINE_BREAKS = new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85" + String.fromCharCode(0x2028, 0x2029) + "]");

/** Python `str.splitlines()` (without keepends). */
export function splitLines(s: string): string[] {
  const parts = s.split(LINE_BREAKS);
  if (parts.length && parts[parts.length - 1] === "") parts.pop();
  return parts;
}

/** Python `str.strip()` with no argument (Unicode whitespace). */
export const pyStrip = (s: string) => s.replace(/^[\s\x1c-\x1f\x85]+|[\s\x1c-\x1f\x85]+$/g, "");

/** CPython `timedelta(<unit>=x)` for a float x, where `factor` is microseconds per unit (1e6 seconds, 6e7 minutes, 8.64e10 days):
 * the whole part is exact and the fraction is multiplied as a double and rounded half-even. Returns [seconds, microseconds]. */
export function timedeltaOf(x: number, factor = 1e6): [number, number] {
  const ip = Math.trunc(x);
  const fp = x - ip;
  const fr = fp * factor;
  const ip2 = Math.trunc(fr);
  const left = fr - ip2;
  let r = Math.round(left);
  if (Math.abs(r - left) === 0.5) r = 2 * Math.round(left / 2);
  const total = BigInt(ip) * BigInt(factor) + BigInt(ip2) + BigInt(r);
  const sec = total >= 0n ? total / 1000000n : -((-total + 999999n) / 1000000n);
  return [Number(sec), Number(total - sec * 1000000n)];
}

/** Python `timedelta(seconds=x)`. */
export const secondsToSecUs = (x: number) => timedeltaOf(x, 1e6);

/** Python `timedelta.total_seconds()` of (seconds, microseconds): a float. */
export const totalSeconds = (sec: number, us: number) => (sec * 1e6 + us) / 1e6;

/** Python `repr(float)`: shortest round-trip digits, ".0" for whole numbers, exponent form below 1e-4 and from 1e16. */
export function pyFloatRepr(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  const [mant, expS] = x.toExponential().split("e");
  const exp = Number(expS);
  if (exp < -4 || exp >= 16) {
    const m = mant.includes(".") ? mant : mant;
    return `${m}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  }
  const digits = mant.replace("-", "").replace(".", "");
  const neg = x < 0 ? "-" : "";
  let s: string;
  if (exp >= 0) {
    const intPart = digits.slice(0, exp + 1).padEnd(exp + 1, "0");
    const frac = digits.slice(exp + 1);
    s = intPart + "." + (frac || "0");
  } else s = "0." + "0".repeat(-exp - 1) + digits;
  return neg + s;
}

/** Marks a value that is a Python float, so JSON text writes it the way Python does (50.0, 1e-05). */
export class PyFloat {
  constructor(readonly v: number) {}
  toJSON() {
    return this.v;
  }
}
export const pf = (v: number) => new PyFloat(v);

/** Python `json.dumps(value, indent=..., ensure_ascii=False, sort_keys=...)`; numbers wrapped in PyFloat are written as floats. */
export function pyDumps(value: unknown, indent: number | string | null = 2, sortKeys = false, compact = false): string {
  const ind = typeof indent === "number" ? " ".repeat(indent) : indent;
  const str = (s: string) => JSON.stringify(s);
  const walk = (v: unknown, depth: number): string => {
    if (v instanceof PyFloat) {
      if (!Number.isFinite(v.v)) throw new RangeError("Out of range float values are not JSON compliant");
      return pyFloatRepr(v.v);
    }
    if (v === null || v === undefined) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new RangeError("Out of range float values are not JSON compliant");
      return Number.isInteger(v) ? String(v) : pyFloatRepr(v);
    }
    if (typeof v === "bigint") return v.toString();
    if (typeof v === "string") return str(v);
    const pad = ind === null ? "" : "\n" + ind.repeat(depth + 1);
    const end = ind === null ? "" : "\n" + ind.repeat(depth);
    const itemSep = ind === null ? (compact ? "," : ", ") : ",";
    const keySep = compact ? ":" : ": ";
    if (Array.isArray(v)) {
      if (!v.length) return "[]";
      return "[" + v.map((x) => pad + walk(x, depth + 1)).join(itemSep) + end + "]";
    }
    // an insertion-ordered Map is a Python dict; plain objects are written in their own key order
    let entries: [string, unknown][] = v instanceof Map ? [...(v as Map<string, unknown>)] : Object.entries(v as object);
    if (sortKeys) entries = entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (!entries.length) return "{}";
    return "{" + entries.map(([k, x]) => pad + str(k) + keySep + walk(x, depth + 1)).join(itemSep) + end + "}";
  };
  return walk(value, 0);
}
