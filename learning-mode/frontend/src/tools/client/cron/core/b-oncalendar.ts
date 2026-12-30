/* systemd OnCalendar= parser and next-elapse calculator (systemd.time(7) calendar events). This is NOT a cron parser: it reads the systemd syntax.
 * Time zones: UTC or an IANA zone through Intl; a local time inside a DST gap is moved forward by the zone's offset change, which can differ from systemd. */

export interface CalSpec {
  /** null = any */
  years: number[] | null;
  months: number[] | null;
  /** positive = day of month; negative = counted from the end (~N), -1 = last day */
  days: number[] | null;
  weekdays: number[] | null;
  hours: number[] | null;
  minutes: number[] | null;
  seconds: number[] | null;
  /** zone given inside the expression (UTC or IANA), if any */
  zone?: string;
}

const SHORTCUTS: Record<string, string> = {
  minutely: "*-*-* *:*:00",
  hourly: "*-*-* *:00:00",
  daily: "*-*-* 00:00:00",
  weekly: "Mon *-*-* 00:00:00",
  monthly: "*-*-01 00:00:00",
  quarterly: "*-01,04,07,10-01 00:00:00",
  semiannually: "*-01,07-01 00:00:00",
  semi_annually: "*-01,07-01 00:00:00",
  yearly: "*-01-01 00:00:00",
  annually: "*-01-01 00:00:00",
};
export const ONCALENDAR_SHORTCUTS = Object.keys(SHORTCUTS);

const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WD_FULL = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WD_NAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CAP_ITEMS = 5000;

const wdIndex = (s: string): number => {
  const l = s.toLowerCase();
  const i = WD.indexOf(l);
  return i >= 0 ? i : WD_FULL.indexOf(l);
};

function expand(text: string, lo: number, hi: number, what: string, allowTilde = false): number[] | null {
  if (text === "*") return null;
  const set = new Set<number>();
  for (const part of text.split(",")) {
    if (part === "") throw new Error(`${what}: empty list item`);
    const m = /^(~?)(\*|\d+)(?:\.\.(\d+))?(?:\/(\d+))?$/.exec(part);
    if (!m) throw new Error(`${what}: cannot read "${part.slice(0, 30)}"`);
    const [, tilde, a, b, st] = m;
    if (tilde && !allowTilde) throw new Error(`${what}: ~ is only valid for the day of the month`);
    const step = st === undefined ? 1 : Number(st);
    if (step < 1) throw new Error(`${what}: step must be at least 1`);
    const start = a === "*" ? lo : Number(a);
    const end = b !== undefined ? Number(b) : st !== undefined ? hi : start;
    if (start < lo || end > hi || start > end)
      throw new Error(`${what}: ${start}${b !== undefined ? `..${end}` : ""} is outside ${lo}..${hi}`);
    for (let v = start; v <= end; v += step) {
      set.add(tilde ? -v : v);
      if (set.size > CAP_ITEMS) throw new Error(`${what}: too many values`);
    }
    if (tilde && start < 1) throw new Error(`${what}: ~ counts from 1`);
  }
  return [...set].sort((x, y) => x - y);
}

/** Parses an OnCalendar expression; throws Error(message) with a short reason. */
export function parseOnCalendar(input: string): CalSpec {
  let s = input.trim().replace(/\s+/g, " ");
  if (s === "") throw new Error("empty expression");
  if (s.length > 500) throw new Error("expression too long");
  let zone: string | undefined;
  const zm = /\s(UTC|[A-Za-z]+\/[A-Za-z0-9_+\-/]+)$/.exec(s);
  if (zm) {
    zone = zm[1];
    s = s.slice(0, zm.index).trim();
  }
  const sh = SHORTCUTS[s.toLowerCase()];
  if (sh) s = sh;
  let tokens = s.split(" ");
  let weekdays: number[] | null = null;
  // optional leading weekday token
  if (/^[A-Za-z]/.test(tokens[0]) && !SHORTCUTS[tokens[0].toLowerCase()]) {
    const set = new Set<number>();
    for (const part of tokens[0].split(",")) {
      const [a, b, extra] = part.split("..");
      if (extra !== undefined) throw new Error(`weekday: bad range "${part}"`);
      const x = wdIndex(a);
      if (x < 0) throw new Error(`weekday: unknown day "${a.slice(0, 20)}"`);
      if (b === undefined) set.add(x);
      else {
        const y = wdIndex(b);
        if (y < 0) throw new Error(`weekday: unknown day "${b.slice(0, 20)}"`);
        for (let i = x; ; i = (i + 1) % 7) {
          set.add(i);
          if (i === y) break;
        }
      }
    }
    weekdays = [...set].sort((p, q) => p - q);
    tokens = tokens.slice(1);
  }
  if (tokens.length > 2) throw new Error("too many parts: expected [weekday] [date] [time]");
  let date = "*-*-*";
  let time = "00:00:00";
  let hasDate = false;
  let hasTime = false;
  for (const t of tokens) {
    if (/^[^:]*:[^:]*(:[^:]*)?$/.test(t) && t.includes(":")) {
      if (hasTime) throw new Error("two time parts");
      time = t;
      hasTime = true;
    } else if (t.includes("-") || /^[*\d,.]+$/.test(t)) {
      if (hasDate) throw new Error("two date parts");
      date = t;
      hasDate = true;
    } else throw new Error(`cannot read "${t.slice(0, 30)}"`);
  }
  if (!hasTime && !hasDate && weekdays === null) throw new Error("no date or time");
  const dp = date.replace(/([^-~])~/, "$1-~").split("-");
  let ys = "*";
  let ms: string;
  let ds: string;
  if (dp.length === 3) [ys, ms, ds] = dp;
  else if (dp.length === 2) [ms, ds] = dp;
  else throw new Error(`date must be YEAR-MONTH-DAY, MONTH-DAY or *-*-*, found "${date.slice(0, 30)}"`);
  const tp = time.split(":");
  if (tp.length < 2 || tp.length > 3) throw new Error(`time must be HH:MM or HH:MM:SS, found "${time.slice(0, 30)}"`);
  const [hs, mis, ss = "0"] = tp;
  const yearsRaw = ys === "*" ? null : expand(ys.length === 2 && /^\d\d$/.test(ys) ? `20${ys}` : ys, 1970, 2199, "year");
  return {
    years: yearsRaw,
    months: expand(ms, 1, 12, "month"),
    days: expand(ds, 1, 31, "day", true),
    weekdays,
    hours: expand(hs, 0, 23, "hour"),
    minutes: expand(mis, 0, 59, "minute"),
    seconds: expand(ss.replace(/^(\d+)\.\d+$/, "$1"), 0, 59, "second"),
    ...(zone ? { zone } : {}),
  };
}

/** The ValidationResult for tools: normalized form or an error message. */
export function checkOnCalendar(input: string): { ok: true; spec: CalSpec; normalized: string } | { ok: false; error: string } {
  try {
    const spec = parseOnCalendar(input);
    return { ok: true, spec, normalized: normalizeCal(spec) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const p2 = (n: number) => String(n).padStart(2, "0");
const fmtList = (v: number[] | null, pad = 2, tilde = false): string => {
  if (v === null) return "*";
  const parts: string[] = [];
  let i = 0;
  while (i < v.length) {
    let j = i;
    while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++;
    const f = (n: number) => (n < 0 && tilde ? `~${p2(-n)}` : String(n).padStart(pad, "0"));
    parts.push(
      j - i >= 2
        ? `${f(v[i])}..${f(v[j])}`
        : v
            .slice(i, j + 1)
            .map(f)
            .join(","),
    );
    i = j + 1;
  }
  return parts.join(",");
};

/** systemd-analyze calendar style normalized form. */
export function normalizeCal(c: CalSpec): string {
  const wd = c.weekdays ? `${fmtWeekdays(c.weekdays)} ` : "";
  const day = c.days === null ? "*" : c.days.some((d) => d < 0) ? `~${fmtList(c.days.map((d) => -d))}` : fmtList(c.days);
  const date = `${c.years === null ? "*" : fmtList(c.years, 4)}-${fmtList(c.months)}-${day}`;
  const time = `${fmtList(c.hours)}:${fmtList(c.minutes)}:${fmtList(c.seconds)}`;
  return `${wd}${date} ${time}${c.zone ? ` ${c.zone}` : ""}`;
}
function fmtWeekdays(w: number[]): string {
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => w.includes(d));
  const parts: string[] = [];
  let i = 0;
  while (i < order.length) {
    let j = i;
    const pos = (d: number) => (d + 6) % 7;
    while (j + 1 < order.length && pos(order[j + 1]) === pos(order[j]) + 1) j++;
    parts.push(
      j - i >= 2
        ? `${WD_NAME[order[i]]}..${WD_NAME[order[j]]}`
        : order
            .slice(i, j + 1)
            .map((d) => WD_NAME[d])
            .join(","),
    );
    i = j + 1;
  }
  return parts.join(",");
}

// ------------------------------------------------------------------------------------------------- time zones
const dtf = new Map<string, Intl.DateTimeFormat>();
function fmt(zone: string): Intl.DateTimeFormat {
  let f = dtf.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    dtf.set(zone, f);
  }
  return f;
}
export function validZone(zone: string): boolean {
  try {
    fmt(zone);
    return true;
  } catch {
    return false;
  }
}
function localParts(ms: number, zone: string) {
  const o: Record<string, number> = {};
  for (const p of fmt(zone).formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o;
}
/** Offset of `zone` at the instant `ms`, in milliseconds (local minus UTC). */
export function offsetAt(ms: number, zone: string): number {
  if (zone === "UTC") return 0;
  const p = localParts(ms, zone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}
/** Instant of a wall-clock time in a zone (gap: moved forward by the offset change; fold: the first occurrence). */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, zone: string): number {
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  if (zone === "UTC") return asUtc;
  let guess = asUtc - offsetAt(asUtc, zone);
  guess = asUtc - offsetAt(guess, zone);
  const earlier = asUtc - offsetAt(guess - 3_600_000 * 2, zone);
  const cand = [guess, earlier].filter((g) => {
    const p = localParts(g, zone);
    return p.hour === h && p.minute === mi && p.day === d;
  });
  return cand.length ? Math.min(...cand) : guess;
}

const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Next `count` elapse instants strictly after `after` (ms). Searches at most `maxYears` ahead. */
export function nextElapses(c: CalSpec, after: number, count: number, zone: string, maxYears = 100): number[] {
  const z = c.zone ?? zone;
  const res: number[] = [];
  const start = localParts(after, z);
  const limitYear = start.year + maxYears;
  const hours = c.hours ?? Array.from({ length: 24 }, (_, i) => i);
  const minutes = c.minutes ?? Array.from({ length: 60 }, (_, i) => i);
  const seconds = c.seconds ?? Array.from({ length: 60 }, (_, i) => i);
  let y = start.year;
  let mo = start.month;
  let d = start.day;
  let guard = 0;
  while (res.length < count && y <= limitYear && guard++ < 40_000) {
    const last = dim(y, mo);
    const okYear = c.years === null || c.years.includes(y);
    const okMonth = c.months === null || c.months.includes(mo);
    if (!okYear || !okMonth) {
      // jump to the 1st of the next month
      mo += 1;
      d = 1;
      if (mo > 12) {
        mo = 1;
        y += 1;
      }
      continue;
    }
    const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    const okDay = c.days === null || c.days.some((x) => (x > 0 ? x === d : d === last + x + 1));
    if (d <= last && okDay && (c.weekdays === null || c.weekdays.includes(wd))) {
      let n = 0;
      outer: for (const h of hours)
        for (const mi of minutes)
          for (const s of seconds) {
            const t = zonedToUtc(y, mo, d, h, mi, s, z);
            if (t > after && !res.includes(t)) {
              res.push(t);
              if (++n + res.length > count + 2000) break outer;
            }
          }
      res.sort((p, q) => p - q);
      if (res.length >= count) break;
    }
    d += 1;
    if (d > last) {
      d = 1;
      mo += 1;
      if (mo > 12) {
        mo = 1;
        y += 1;
      }
    }
  }
  return res.sort((p, q) => p - q).slice(0, count);
}

/** Default systemd time spans: "5min 30s", "1h", "2d", "500ms" or plain seconds. Returns milliseconds or null. */
export function parseTimespan(text: string): number | null {
  const t = text.trim();
  if (t === "" || t.length > 200) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 1000);
  const unit: Record<string, number> = {
    usec: 0.001,
    us: 0.001,
    µs: 0.001,
    msec: 1,
    ms: 1,
    seconds: 1000,
    second: 1000,
    sec: 1000,
    s: 1000,
    minutes: 60_000,
    minute: 60_000,
    min: 60_000,
    m: 60_000,
    hours: 3_600_000,
    hour: 3_600_000,
    hr: 3_600_000,
    h: 3_600_000,
    days: 86_400_000,
    day: 86_400_000,
    d: 86_400_000,
    weeks: 604_800_000,
    week: 604_800_000,
    w: 604_800_000,
    months: 2_629_800_000,
    month: 2_629_800_000,
    years: 31_557_600_000,
    year: 31_557_600_000,
    y: 31_557_600_000,
  };
  let total = 0;
  const re = /(\d+(?:\.\d+)?)\s*([A-Za-zµ]*)\s*/gy;
  let m: RegExpExecArray | null;
  let end = 0;
  while ((m = re.exec(t)) !== null && m[0] !== "") {
    const u = m[2] === "" ? "s" : m[2];
    if (!(u in unit)) return null;
    total += Number(m[1]) * unit[u];
    end = re.lastIndex;
  }
  return end === t.length ? Math.round(total) : null;
}

/** Plain-language description in English and Khmer. */
export function explainCal(c: CalSpec): { en: string; kh: string } {
  const KHD = ["អាទិត្យ", "ចន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];
  const KHM = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
  const ENM = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const ENDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const list = (v: number[], f: (n: number) => string) => v.map(f).join(", ");
  const en: string[] = [];
  const kh: string[] = [];
  const timeEn = (): string => {
    if (c.hours === null && c.minutes === null && c.seconds === null) return "every second";
    if (c.hours === null && c.minutes === null && c.seconds?.length === 1 && c.seconds[0] === 0) return "every minute";
    if (c.hours === null && c.minutes?.length === 1 && c.seconds?.length === 1) return `at minute ${p2(c.minutes[0])} of every hour`;
    const hh = c.hours === null ? "every hour" : "";
    const times: string[] = [];
    if (c.hours && c.minutes && c.seconds && c.hours.length * c.minutes.length * c.seconds.length <= 12)
      for (const h of c.hours) for (const m of c.minutes) for (const s of c.seconds) times.push(`${p2(h)}:${p2(m)}:${p2(s)}`);
    return times.length
      ? `at ${times.join(", ")}`
      : `hour ${c.hours ? fmtList(c.hours) : "any"}, minute ${fmtList(c.minutes)}, second ${fmtList(c.seconds)} ${hh}`.trim();
  };
  const timeKh = (): string => {
    if (c.hours === null && c.minutes === null && c.seconds === null) return "រាល់វិនាទី";
    if (c.hours === null && c.minutes === null && c.seconds?.length === 1 && c.seconds[0] === 0) return "រាល់នាទី";
    if (c.hours === null && c.minutes?.length === 1 && c.seconds?.length === 1) return `នាទីទី ${p2(c.minutes[0])} នៃរាល់ម៉ោង`;
    const times: string[] = [];
    if (c.hours && c.minutes && c.seconds && c.hours.length * c.minutes.length * c.seconds.length <= 12)
      for (const h of c.hours) for (const m of c.minutes) for (const s of c.seconds) times.push(`${p2(h)}:${p2(m)}:${p2(s)}`);
    return times.length
      ? `នៅម៉ោង ${times.join(", ")}`
      : `ម៉ោង ${c.hours ? fmtList(c.hours) : "ណាមួយ"} នាទី ${fmtList(c.minutes)} វិនាទី ${fmtList(c.seconds)}`;
  };
  en.push(timeEn());
  kh.push(timeKh());
  if (c.weekdays) {
    en.push(`on ${list(c.weekdays, (n) => ENDAY[n])}`);
    kh.push(`នៅថ្ងៃ${list(c.weekdays, (n) => KHD[n])}`);
  }
  if (c.days) {
    en.push(`on day ${list(c.days, (n) => (n < 0 ? (n === -1 ? "the last" : `${-n - 1} before the last`) : String(n)))} of the month`);
    kh.push(`នៅថ្ងៃទី ${list(c.days, (n) => (n < 0 ? (n === -1 ? "ចុងក្រោយ" : `មុនចុងក្រោយ ${-n - 1}`) : String(n)))} នៃខែ`);
  }
  if (c.months) {
    en.push(`in ${list(c.months, (n) => ENM[n - 1])}`);
    kh.push(`ក្នុងខែ ${list(c.months, (n) => KHM[n - 1])}`);
  }
  if (c.years) {
    en.push(`in year ${fmtList(c.years, 4)}`);
    kh.push(`ក្នុងឆ្នាំ ${fmtList(c.years, 4)}`);
  }
  if (!c.weekdays && !c.days && !c.months && !c.years) {
    en.push("every day");
    kh.push("រាល់ថ្ងៃ");
  }
  if (c.zone) {
    en.push(`(${c.zone})`);
    kh.push(`(${c.zone})`);
  }
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return { en: cap(en.join(", ")), kh: kh.join(" ") };
}

export const fmtIso = (ms: number, zone: string): string => {
  const p = localParts(ms, zone);
  const off = offsetAt(ms, zone) / 60000;
  const sign = off < 0 ? "-" : "+";
  const a = Math.abs(off);
  return `${p.year}-${p2(p.month)}-${p2(p.day)}T${p2(p.hour)}:${p2(p.minute)}:${p2(p.second)}${zone === "UTC" ? "Z" : `${sign}${p2(Math.floor(a / 60))}:${p2(a % 60)}`}`;
};
