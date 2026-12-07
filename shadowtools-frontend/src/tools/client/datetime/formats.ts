/* Date & Time Tools - date-format-converter and chronological-date-sorter, ported from time_converters.py (with a strptime port). */
import { ClientToolError, choice, optBool, optStr, type Options, type ReportData } from "../shared/report";
import { dayOfYear, fromOrdinal, isValidYmd, toOrdinal, weekday } from "../shared/dates";
import { addSeconds, compareNaive, hmsOf, naiveOf, offStr, ymdOf, type Naive } from "../shared/tz";
import { MONTHS, WEEKDAYS, parseDate, parseTime } from "./common";
import { lines } from "./zones";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const MON: Record<string, number> = Object.fromEntries(MONTHS.map((m, i) => [m.slice(0, 3).toLowerCase(), i + 1]));
const TIMEPART = String.raw`(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?`;
const OFFSET = String.raw`\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?`;
const P_ISO = new RegExp(String.raw`^(\d{4})-(\d{1,2})-(\d{1,2})` + TIMEPART + OFFSET + "$", "i");
const P_NUM = new RegExp(String.raw`^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})` + TIMEPART + OFFSET + "$", "i");
const P_YMD_SLASH = new RegExp(String.raw`^(\d{4})[/.](\d{1,2})[/.](\d{1,2})` + TIMEPART + OFFSET + "$", "i");
const P_RFC = new RegExp(String.raw`^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})` + TIMEPART + OFFSET + "$", "i");
const P_LONG = new RegExp(String.raw`^(?:[A-Za-z]{3,9},?\s+)?([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})` + TIMEPART + OFFSET + "$", "i");
const ALLOWED = new Set("YmdHMSyBbAaIpj%");

/** offset in seconds, or null. */
function offsetOf(tok: string | undefined): number | null {
  if (!tok) return null;
  if (["Z", "UTC", "GMT"].includes(tok.toUpperCase())) return 0;
  const d = tok.slice(1).replace(/:/g, "");
  const [hh, mm] = [Number(d.slice(0, 2)), Number(d.slice(2, 4))];
  if (hh > 14 || mm > 59) throw E("INVALID_TIMEZONE", `The offset '${tok}' is not valid.`);
  return (tok[0] === "-" ? -1 : 1) * (hh * 3600 + mm * 60);
}

type Parsed = [Naive, number | null, boolean];

function build(y: string | number, mo: string | number, d: string | number, h: string | undefined, mi: string | undefined, se: string | undefined, off: string | undefined, hadTime: boolean): Parsed {
  const day = parseDate(`${pad(Number(y), 4)}-${Number(mo)}-${Number(d)}`);
  const t = hadTime ? parseTime(`${h ?? 0}:${mi ?? "00"}:${se ?? "00"}`) : ([0, 0, 0] as [number, number, number]);
  return [naiveOf(day, ...t), offsetOf(off), hadTime];
}

export function checkPattern(p: string, label: string): string {
  if (!p || p.length > 40) throw E("INVALID_RANGE", `Please enter ${label} (up to 40 characters), for example %d %B %Y.`);
  for (let i = 0; i < p.length; ) {
    if (p[i] === "%") {
      if (i + 1 >= p.length || !ALLOWED.has(p[i + 1]) || p[i + 1] === "-") {
        throw E("INVALID_RANGE", `${label.charAt(0).toUpperCase() + label.slice(1)} uses a code that is not allowed. Use %Y %y %m %d %H %M %S %B %b %A %a %I %p %j.`);
      }
      i += 2;
    } else i += 1;
  }
  return p;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `datetime.strptime(t, pattern)` for the allowed codes (case-insensitive, like CPython's _strptime). */
function strptime(t: string, pattern: string): Naive | null {
  const fields: string[] = [];
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "%" && i + 1 < pattern.length) {
      const c = pattern[++i];
      const g: Record<string, string> = {
        Y: String.raw`(\d\d\d\d)`, y: String.raw`(\d\d)`, m: String.raw`(1[0-2]|0[1-9]|[1-9])`, d: String.raw`(3[01]|[12]\d|0[1-9]|[1-9]| [1-9])`,
        H: String.raw`(2[0-3]|[0-1]\d|\d)`, M: String.raw`([0-5]\d|\d)`, S: String.raw`(6[0-1]|[0-5]\d|\d)`, I: String.raw`(1[0-2]|0[1-9]|[1-9])`,
        j: String.raw`(36[0-6]|3[0-5]\d|[12]\d\d|0[1-9]\d|00[1-9]|[1-9]\d|0[1-9]|[1-9])`, p: "(am|pm)",
        B: `(${MONTHS.join("|")})`, b: `(${MONTHS.map((m) => m.slice(0, 3)).join("|")})`,
        A: `(${WEEKDAYS.join("|")})`, a: `(${WEEKDAYS.map((w) => w.slice(0, 3)).join("|")})`,
      };
      if (c === "%") re += "%";
      else {
        re += g[c];
        fields.push(c);
      }
    } else if (/\s/.test(ch)) {
      re += String.raw`\s+`;
      while (i + 1 < pattern.length && /\s/.test(pattern[i + 1])) i++;
    } else re += esc(ch);
  }
  const m = new RegExp(`^${re}$`, "i").exec(t);
  if (!m) return null;
  let [y, mo, d, h, mi, s, jday, ampm, hour12]: (number | null)[] = [1900, 1, 1, 0, 0, 0, null, null, null];
  fields.forEach((f, k) => {
    const v = m[k + 1];
    switch (f) {
      case "Y": y = Number(v); break;
      case "y": { const n = Number(v); y = n <= 68 ? 2000 + n : 1900 + n; break; }
      case "m": mo = Number(v); break;
      case "d": d = Number(v.trim()); break;
      case "H": h = Number(v); break;
      case "M": mi = Number(v); break;
      case "S": s = Number(v); break;
      case "I": hour12 = Number(v); break;
      case "p": ampm = v.toLowerCase() === "pm" ? 1 : 0; break;
      case "j": jday = Number(v); break;
      case "B": mo = MONTHS.findIndex((x) => x.toLowerCase() === v.toLowerCase()) + 1; break;
      case "b": mo = MON[v.slice(0, 3).toLowerCase()]; break;
    }
  });
  if (hour12 !== null) h = ampm === null ? (hour12 === 12 ? 12 : hour12) : ampm ? (hour12 % 12) + 12 : hour12 % 12;
  if (s! > 59) s = 59;
  if (jday !== null) {
    const ord = toOrdinal({ y: y!, m: 1, d: 1 }) + jday - 1;
    const dd = fromOrdinal(ord);
    if (dd.y !== y) return null;
    [mo, d] = [dd.m, dd.d];
  }
  if (!isValidYmd(y!, mo!, d!)) return null;
  return naiveOf({ y: y!, m: mo!, d: d! }, h!, mi!, s!);
}

export function parseAny(s: string, order = "mdy", custom: string | null = null): Parsed {
  const t = (s ?? "").trim().replace(/\s+/g, " ");
  if (!t || t.length > 60) throw E("INVALID_DATE", "Empty or too long to be a date.");
  if (custom) {
    const d = strptime(t, custom);
    if (!d) throw E("INVALID_DATE", `'${t.slice(0, 30)}' does not match the pattern ${custom}.`);
    const y = ymdOf(d).y;
    if (y < 1 || y > 9999) throw E("INVALID_DATE", "The year must be between 1 and 9999.");
    return [d, null, /[HIMS]/.test(custom)];
  }
  let m = P_ISO.exec(t) ?? P_YMD_SLASH.exec(t);
  if (m) return build(m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[4] !== undefined);
  m = P_NUM.exec(t);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    let o = order;
    if (a > 12 && b <= 12) o = "dmy";
    else if (b > 12 && a <= 12) o = "mdy";
    const [mo, d] = o === "mdy" ? [m[1], m[2]] : [m[2], m[1]];
    return build(m[3], mo, d, m[4], m[5], m[6], m[7], m[4] !== undefined);
  }
  m = P_RFC.exec(t);
  if (m) {
    const mo = MON[m[2].slice(0, 3).toLowerCase()];
    if (!mo) throw E("INVALID_DATE", `'${m[2]}' is not a month name.`);
    return build(m[3], mo, m[1], m[4], m[5], m[6], m[7], m[4] !== undefined);
  }
  m = P_LONG.exec(t);
  if (m) {
    const mo = MON[m[1].slice(0, 3).toLowerCase()];
    if (!mo) throw E("INVALID_DATE", `'${m[1]}' is not a month name.`);
    return build(m[3], mo, m[2], m[4], m[5], m[6], m[7], m[4] !== undefined);
  }
  throw E("INVALID_DATE", `'${t.slice(0, 30)}' is not a date this tool understands.`);
}

const fmtOff = (off: number | null) => offStr(off ?? 0).replace(":", "");

function customFmt(n: Naive, p: string): string {
  const d = ymdOf(n);
  const [h, mi, s] = hmsOf(n);
  let out = "";
  for (let i = 0; i < p.length; ) {
    if (p[i] === "%") {
      const c = p[i + 1];
      const map: Record<string, string> = {
        Y: pad(d.y, 4), y: pad(d.y % 100), m: pad(d.m), d: pad(d.d), H: pad(h), M: pad(mi), S: pad(s), B: MONTHS[d.m - 1], b: MONTHS[d.m - 1].slice(0, 3),
        A: WEEKDAYS[weekday(d)], a: WEEKDAYS[weekday(d)].slice(0, 3), I: pad(h % 12 || 12), p: h < 12 ? "AM" : "PM", j: pad(dayOfYear(d), 3), "%": "%",
      };
      out += map[c] ?? "";
      i += 2;
    } else out += p[i++];
  }
  return out;
}

function allFormats(n: Naive, off: number | null, hasTime: boolean, outPat: string | null): ReportData {
  const d = ymdOf(n);
  const [h, mi, s] = hmsOf(n);
  const wd = WEEKDAYS[weekday(d)];
  const hms = `${pad(h)}:${pad(mi)}:${pad(s)}`;
  const tm = hasTime ? ` ${hms}` : "";
  const ymd = `${pad(d.y, 4)}-${pad(d.m)}-${pad(d.d)}`;
  const row: ReportData = {
    iso8601: ymd + (hasTime ? `T${hms}` + (off !== null && off === 0 ? "Z" : off !== null ? offStr(off) : "") : ""),
    usMDY: `${pad(d.m)}/${pad(d.d)}/${pad(d.y, 4)}` + tm,
    euDMY: `${pad(d.d)}/${pad(d.m)}/${pad(d.y, 4)}` + tm,
    rfc2822: `${wd.slice(0, 3)}, ${pad(d.d)} ${MONTHS[d.m - 1].slice(0, 3)} ${pad(d.y, 4)} ${hms} ${fmtOff(off)}`,
    sql: hasTime ? `${ymd} ${hms}` : ymd,
    long: `${wd}, ${d.d} ${MONTHS[d.m - 1]} ${d.y}` + (hasTime ? ` ${pad(h)}:${pad(mi)}` : ""),
  };
  if (outPat) row.custom = customFmt(n, outPat);
  return row;
}

export function dateFormatConverter(o: Options): ReportData {
  const order = choice(o, "order", ["mdy", "dmy"], "mdy");
  const inPat = (optStr(o, "inputPattern", "") ?? "").trim();
  const outPat = (optStr(o, "outputPattern", "") ?? "").trim();
  const customIn = inPat ? checkPattern(inPat, "the input pattern") : null;
  const customOut = outPat ? checkPattern(outPat, "the output pattern") : null;
  const ls = lines(optStr(o, "dates", "") ?? "", "date");
  const rows: ReportData[] = [];
  let bad = 0;
  ls.forEach((ln, i) => {
    try {
      const [d, off, ht] = parseAny(ln, order, customIn);
      rows.push({ no: i + 1, input: ln.slice(0, 40), ...allFormats(d, off, ht, customOut), status: "ok" });
    } catch (e) {
      if (!(e instanceof ClientToolError)) throw e;
      bad += 1;
      rows.push({ no: i + 1, input: ln.slice(0, 40), status: `error: ${e.message}`.slice(0, 90) });
    }
  });
  if (bad === rows.length) throw E("INVALID_DATE", String(rows[0].status).replace("error: ", ""));
  const first = rows.find((r) => r.status === "ok")!;
  const out: ReportData = {
    answer: rows.length === 1 ? first.iso8601 : `${rows.length - bad} of ${rows.length} dates converted`, converted: rows.length - bad, failed: bad,
    numericOrderUsed: order === "dmy" ? "day first (DD/MM/YYYY)" : "month first (MM/DD/YYYY)",
  };
  if (rows.length === 1) Object.assign(out, Object.fromEntries(Object.entries(first).filter(([k]) => !["no", "input", "status"].includes(k))));
  else out.dates = rows;
  return out;
}

export function chronologicalDateSorter(o: Options): ReportData {
  const order = choice(o, "order", ["mdy", "dmy"], "mdy");
  const desc = choice(o, "direction", ["asc", "desc"], "asc") === "desc";
  const dedupe = optBool(o, "removeDuplicates", true);
  const ls = lines(optStr(o, "dates", "") ?? "", "date");
  const good: [Naive, boolean, string][] = [];
  const bad: ReportData[] = [];
  ls.forEach((ln, i) => {
    try {
      let [d, off, ht] = parseAny(ln, order);
      if (off) d = addSeconds(d, -off);
      good.push([d, ht, ln]);
    } catch (e) {
      if (!(e instanceof ClientToolError)) throw e;
      bad.push({ line: i + 1, input: ln.slice(0, 40), problem: e.message.slice(0, 90) });
    }
  });
  if (!good.length) throw E("INVALID_DATE", bad.length ? String(bad[0].problem) : "No dates found.");
  good.sort((a, b) => (desc ? compareNaive(b[0], a[0]) : compareNaive(a[0], b[0])));
  const anyTime = good.some((g) => g[1]);
  const seen = new Set<string>();
  const rows: ReportData[] = [];
  let dup = 0;
  for (const [d, , ln] of good) {
    const key = `${d.ord}|${d.sec}|${d.us}`;
    if (dedupe && seen.has(key)) {
      dup += 1;
      continue;
    }
    seen.add(key);
    const y = ymdOf(d);
    const [h, mi] = hmsOf(d);
    const ds = `${pad(y.y, 4)}-${pad(y.m)}-${pad(y.d)}`;
    rows.push({ position: rows.length + 1, date: anyTime ? `${ds} ${pad(h)}:${pad(mi)}` : ds, weekday: WEEKDAYS[weekday(y)], original: ln.slice(0, 40) });
  }
  const sorted = [...good].sort((a, b) => compareNaive(a[0], b[0]));
  const [lo, hi] = [sorted[0][0], sorted[sorted.length - 1][0]];
  const spanSec = (hi.ord - lo.ord) * 86400 + hi.sec - lo.sec + (hi.us - lo.us) / 1e6;
  const out: ReportData = {
    answer: `${rows.length} dates sorted ${desc ? "newest first" : "oldest first"}`, sortedCount: rows.length, duplicatesRemoved: dup, invalidLines: bad.length,
    earliest: desc ? rows[rows.length - 1].date : rows[0].date, latest: desc ? rows[0].date : rows[rows.length - 1].date, spanDays: Math.floor(spanSec / 86400), sorted: rows,
  };
  if (bad.length) out.problems = bad.slice(0, 50);
  return out;
}
