/* Proleptic-Gregorian calendar maths on plain {y, m, d} values (years 1-9999), matching Python's `datetime.date`.
 * No JS Date objects, so there are no time-zone or DST surprises. */
import { ClientToolError, optStr, type Options } from "./report";
import { runtimeT } from "@/i18n/runtime";
import { fieldText } from "./field-text";

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y: number, m: number) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** Days since 0001-01-01 (that day is ordinal 1, like `date.toordinal()`). */
export function toOrdinal({ y, m, d }: Ymd): number {
  const py = y - 1;
  let n = py * 365 + Math.floor(py / 4) - Math.floor(py / 100) + Math.floor(py / 400);
  for (let k = 1; k < m; k++) n += daysInMonth(y, k);
  return n + d;
}

export function fromOrdinal(n: number): Ymd {
  if (n < 1 || n > 3652059) throw new ClientToolError("INVALID_DATE", runtimeT("engineErrors.shared.thatDateIsOutsideThe"));
  // 400-year cycles have exactly 146097 days
  let rest = n - 1;
  const n400 = Math.floor(rest / 146097);
  rest -= n400 * 146097;
  let y = n400 * 400 + 1;
  while (rest >= (isLeap(y) ? 366 : 365)) {
    rest -= isLeap(y) ? 366 : 365;
    y += 1;
  }
  let m = 1;
  while (rest >= daysInMonth(y, m)) {
    rest -= daysInMonth(y, m);
    m += 1;
  }
  return { y, m, d: rest + 1 };
}

const pad = (n: number, w: number) => String(n).padStart(w, "0");
export const iso = (x: Ymd) => `${pad(x.y, 4)}-${pad(x.m, 2)}-${pad(x.d, 2)}`;
/** Monday = 0 … Sunday = 6, like `date.weekday()`. */
export const weekday = (x: Ymd) => (toOrdinal(x) + 6) % 7;
export const dayOfYear = (x: Ymd) => toOrdinal(x) - toOrdinal({ y: x.y, m: 1, d: 1 }) + 1;
export const diffDays = (a: Ymd, b: Ymd) => toOrdinal(a) - toOrdinal(b);
export const addDays = (x: Ymd, n: number) => fromOrdinal(toOrdinal(x) + n);
export const cmp = (a: Ymd, b: Ymd) => toOrdinal(a) - toOrdinal(b);

export function isValidYmd(y: number, m: number, d: number): boolean {
  return y >= 1 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

/** `date.fromisoformat` for YYYY-MM-DD (and the compact YYYYMMDD form). */
export function parseIsoDate(raw: string): Ymd | null {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return isValidYmd(y, mo, d) ? { y, m: mo, d } : null;
}

/** Today's date on this device. */
export function today(): Ymd {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

/** `cc.date_in`. */
export function dateIn(o: Options, name: string, label: string, required = true): Ymd | null {
  const raw = (optStr(o, name, "") ?? "").trim();
  if (!raw) {
    if (required) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.shared.pleaseEnter", { label: fieldText(label) }));
    return null;
  }
  const d = parseIsoDate(raw);
  if (!d) throw new ClientToolError("INVALID_DATE", runtimeT("engineErrors.shared.pleaseEnterAsYyyyMm", { label: fieldText(label) }));
  return d;
}
