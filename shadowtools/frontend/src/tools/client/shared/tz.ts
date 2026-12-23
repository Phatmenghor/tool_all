/* Time zones in the browser with Python `zoneinfo` semantics (port of time_common.tz_in / localize / to_zone).
 * Offsets come from the browser's own IANA database (Intl.DateTimeFormat); the list of valid names and the abbreviation / DST
 * table come from the worker's zoneinfo (tz-data.json), so names, "+07"/"BST"/"JST" abbreviations and DST flags match the server. */
import { ClientToolError } from "./report";
import { fromOrdinal, isValidYmd, toOrdinal, type Ymd } from "./dates";
import TZ from "./tz-data.json";

const TZDATA = TZ as unknown as { zones: string[]; abbr: Record<string, Record<string, [string, number]>> };
const BY_LOWER = new Map(TZDATA.zones.map((z) => [z.toLowerCase(), z]));
const EPOCH_ORD = toOrdinal({ y: 1970, m: 1, d: 1 });

/** A zone: an IANA name, or a fixed offset in seconds (`utc` marks Python's `timezone.utc`). */
export interface Zone {
  name: string;
  fixed?: number;
  utc?: boolean;
}
export const UTC: Zone = { name: "UTC", fixed: 0, utc: true };

/** A wall-clock date and time without a zone (Python naive datetime). */
export interface Naive {
  ord: number;
  sec: number;
  us: number;
}
/** A moment in time seen from a zone (Python aware datetime). */
export interface Aware {
  epoch: number;
  us: number;
  off: number;
  zone: Zone;
}

const err = (code: string, message: string) => new ClientToolError(code, message);
const OUT_OF_RANGE = "That date is outside the supported years (1 to 9999) once the time zone is applied.";

// ------------------------------------------------------------------------------------------------- naive helpers
export const naiveOf = (d: Ymd, h = 0, mi = 0, s = 0, us = 0): Naive => ({ ord: toOrdinal(d), sec: h * 3600 + mi * 60 + s, us });
export const ymdOf = (n: Naive): Ymd => fromOrdinal(n.ord);
export const hmsOf = (n: Naive): [number, number, number] => [Math.floor(n.sec / 3600), Math.floor((n.sec % 3600) / 60), n.sec % 60];
export const epochOfNaive = (n: Naive) => (n.ord - EPOCH_ORD) * 86400 + n.sec;
export function naiveFromEpoch(epoch: number, us = 0): Naive {
  const ord = Math.floor(epoch / 86400) + EPOCH_ORD;
  if (ord < 1 || ord > 3652059) throw err("INVALID_DATE", OUT_OF_RANGE);
  return { ord, sec: epoch - (ord - EPOCH_ORD) * 86400, us };
}
/** Add seconds (and microseconds) to a naive datetime. */
export function addSeconds(n: Naive, s: number, us = 0): Naive {
  let totalUs = n.us + us;
  const carry = Math.floor(totalUs / 1e6);
  totalUs -= carry * 1e6;
  return naiveFromEpoch(epochOfNaive(n) + s + carry, totalUs);
}
export const compareNaive = (a: Naive, b: Naive) => a.ord - b.ord || a.sec - b.sec || a.us - b.us;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export const isoDate = (n: Naive) => {
  const d = ymdOf(n);
  return `${pad(d.y, 4)}-${pad(d.m)}-${pad(d.d)}`;
};
export const hm = (n: Naive) => {
  const [h, m] = hmsOf(n);
  return `${pad(h)}:${pad(m)}`;
};
export const hms = (n: Naive) => {
  const [h, m, s] = hmsOf(n);
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};
/** `tc.stamp`: "YYYY-MM-DD HH:MM" (or with seconds). */
export const stampNaive = (n: Naive, seconds = false) => `${isoDate(n)} ${seconds ? hms(n) : hm(n)}`;

// ------------------------------------------------------------------------------------------------- offsets
const FORMATTERS = new Map<string, Intl.DateTimeFormat>();
const OFFSETS = new Map<string, number>();

function formatter(name: string): Intl.DateTimeFormat {
  let f = FORMATTERS.get(name);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: name,
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    FORMATTERS.set(name, f);
  }
  return f;
}

/** UTC offset in seconds of `zone` at `epoch` (seconds since 1970). */
export function offsetAt(zone: Zone, epoch: number): number {
  if (zone.fixed !== undefined) return zone.fixed;
  const key = `${zone.name}|${epoch}`;
  const hit = OFFSETS.get(key);
  if (hit !== undefined) return hit;
  const parts = Object.fromEntries(
    formatter(zone.name)
      .formatToParts(new Date(epoch * 1000))
      .map((p) => [p.type, p.value]),
  );
  let year = Number(parts.year);
  if (parts.era === "BC" || parts.era === "B") year = 1 - year;
  const wall = new Date(0);
  wall.setUTCFullYear(year, Number(parts.month) - 1, Number(parts.day));
  wall.setUTCHours(Number(parts.hour), Number(parts.minute), Number(parts.second), 0);
  const off = Math.round(wall.getTime() / 1000) - epoch;
  if (OFFSETS.size > 50_000) OFFSETS.clear();
  OFFSETS.set(key, off);
  return off;
}

export function offStr(off: number): string {
  const mins = Math.floor(off / 60);
  const sign = mins >= 0 ? "+" : "-";
  const a = Math.abs(mins);
  return `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

/** Python `utcoffset()` text in `isoformat()` (seconds only when not zero). */
function isoOffset(off: number): string {
  const sign = off >= 0 ? "+" : "-";
  const a = Math.abs(off);
  const base = `${sign}${pad(Math.floor(a / 3600))}:${pad(Math.floor((a % 3600) / 60))}`;
  return a % 60 ? `${base}:${pad(a % 60)}` : base;
}

/** `tzname()`. */
export function tzname(a: Aware): string {
  if (a.zone.fixed !== undefined) {
    if (a.zone.utc || a.zone.fixed === 0) return "UTC";
    return `UTC${isoOffset(a.zone.fixed)}`;
  }
  const row = TZDATA.abbr[a.zone.name]?.[String(a.off)];
  if (row) return row[0];
  const sign = a.off >= 0 ? "+" : "-";
  const m = Math.floor(Math.abs(a.off) / 60);
  return `${sign}${pad(Math.floor(m / 60))}${m % 60 ? pad(m % 60) : ""}`;
}

/** `dst()` in seconds (0 for fixed offsets). */
export function dstOf(a: Aware): number {
  if (a.zone.fixed !== undefined) return 0;
  return TZDATA.abbr[a.zone.name]?.[String(a.off)]?.[1] ?? 0;
}

// ------------------------------------------------------------------------------------------------- zones
const ALIASES: Record<string, string> = {
  utc: "UTC",
  z: "UTC",
  zulu: "UTC",
  gmt: "GMT",
  cambodia: "Asia/Phnom_Penh",
  "phnom penh": "Asia/Phnom_Penh",
  phnompenh: "Asia/Phnom_Penh",
  ict: "Asia/Phnom_Penh",
  bangkok: "Asia/Bangkok",
  hanoi: "Asia/Ho_Chi_Minh",
  "ho chi minh": "Asia/Ho_Chi_Minh",
  singapore: "Asia/Singapore",
  sgt: "Asia/Singapore",
  "hong kong": "Asia/Hong_Kong",
  tokyo: "Asia/Tokyo",
  jst: "Asia/Tokyo",
  seoul: "Asia/Seoul",
  beijing: "Asia/Shanghai",
  shanghai: "Asia/Shanghai",
  delhi: "Asia/Kolkata",
  mumbai: "Asia/Kolkata",
  kolkata: "Asia/Kolkata",
  ist: "Asia/Kolkata",
  dubai: "Asia/Dubai",
  london: "Europe/London",
  bst: "Europe/London",
  paris: "Europe/Paris",
  berlin: "Europe/Berlin",
  cet: "Europe/Paris",
  cest: "Europe/Paris",
  moscow: "Europe/Moscow",
  "new york": "America/New_York",
  est: "America/New_York",
  edt: "America/New_York",
  chicago: "America/Chicago",
  denver: "America/Denver",
  "los angeles": "America/Los_Angeles",
  pst: "America/Los_Angeles",
  pdt: "America/Los_Angeles",
  sydney: "Australia/Sydney",
  melbourne: "Australia/Melbourne",
  auckland: "Pacific/Auckland",
  "sao paulo": "America/Sao_Paulo",
  cairo: "Africa/Cairo",
};
const OFFSET_RE = /^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/i;
const NAME_OK = /^[A-Za-z0-9_+\-/: ]{1,64}$/;

/** `tc.tz_in`: (name, zone) for an IANA name, a friendly alias or a fixed offset like UTC+7 / +05:30. */
export function tzIn(raw: string | null | undefined, label = "time zone"): [string, Zone] {
  const s = (raw ?? "").trim();
  if (!s) throw err("INVALID_TIMEZONE", `Please enter the ${label}, for example Asia/Phnom_Penh or UTC+7.`);
  if (!NAME_OK.test(s))
    throw err(
      "INVALID_TIMEZONE",
      `'${s.slice(0, 40)}' is not a time zone. Use a name such as Asia/Phnom_Penh, America/New_York or Europe/London.`,
    );
  const m = OFFSET_RE.exec(s);
  if (m) {
    const h = Number(m[2]);
    const mi = Number(m[3] ?? 0);
    if (h > 14 || mi > 59 || (h === 14 && mi > 0)) throw err("INVALID_TIMEZONE", `The offset '${s}' is outside UTC-14:00 to UTC+14:00.`);
    const sign = m[1] === "-" ? -1 : 1;
    const name = `UTC${m[1]}${pad(h)}:${pad(mi)}`;
    return [name, { name, fixed: sign * (h * 3600 + mi * 60) }];
  }
  const key = ALIASES[s.toLowerCase()] ?? BY_LOWER.get(s.toLowerCase().replace(/ /g, "_"));
  if (!key || !BY_LOWER.has(key.toLowerCase())) {
    throw err(
      "INVALID_TIMEZONE",
      `'${s.slice(0, 40)}' is not a known time zone. Use a name such as Asia/Phnom_Penh, America/New_York or Europe/London.`,
    );
  }
  try {
    formatter(key);
  } catch {
    throw err("INVALID_TIMEZONE", `The time zone data for '${s.slice(0, 40)}' is not available on this server.`);
  }
  return [key, { name: key }];
}

// ------------------------------------------------------------------------------------------------- aware datetimes
function checkRange(epoch: number, off: number) {
  const ord = Math.floor((epoch + off) / 86400) + EPOCH_ORD;
  const uOrd = Math.floor(epoch / 86400) + EPOCH_ORD;
  if (ord < 1 || ord > 3652059 || uOrd < 1 || uOrd > 3652059) throw err("INVALID_DATE", OUT_OF_RANGE);
}

/** The aware datetime for a moment, seen in `zone`. */
export function atZone(epoch: number, us: number, zone: Zone): Aware {
  const off = offsetAt(zone, epoch);
  checkRange(epoch, off);
  return { epoch, us, off, zone };
}
export const toZone = (a: Aware, zone: Zone) => atZone(a.epoch, a.us, zone);
/** Attach a fixed offset (Python `naive.replace(tzinfo=timezone(td))`). */
export function withFixed(n: Naive, zone: Zone): Aware {
  const off = zone.fixed ?? 0;
  const epoch = epochOfNaive(n) - off;
  checkRange(epoch, off);
  return { epoch, us: n.us, off, zone };
}
export const wall = (a: Aware): Naive => naiveFromEpoch(a.epoch + a.off, a.us);

/** `tc.localize`: attach a zone; refuses a time that does not exist, reports a time that happens twice. */
export function localize(n: Naive, zone: Zone, ambiguous = "earlier"): [Aware, boolean] {
  const t = epochOfNaive(n);
  if (zone.fixed !== undefined) return [withFixed(n, zone), false];
  const oA = offsetAt(zone, t - 86400);
  const oB = offsetAt(zone, t + 86400);
  const cA = t - oA;
  const cB = t - oB;
  const validA = offsetAt(zone, cA) === oA;
  const validB = offsetAt(zone, cB) === oB;
  const twice = validA && validB && cA !== cB;
  let epoch: number;
  if (twice) epoch = ambiguous === "earlier" ? Math.min(cA, cB) : Math.max(cA, cB);
  else if (validA) epoch = cA;
  else if (validB) epoch = cB;
  else {
    const d = isoDate(n);
    throw err("INVALID_TIME", `${hm(n)} on ${d} does not exist in this time zone because the clocks jump forward at that moment.`);
  }
  return [atZone(epoch, n.us, zone), twice];
}

/** `stamp()` of an aware datetime (its wall clock). */
export const stamp = (a: Aware, seconds = false) => stampNaive(wall(a), seconds);
/** `isoformat(timespec="seconds")`. */
export const isoSeconds = (a: Aware) => `${isoDate(wall(a))}T${hms(wall(a))}${isoOffset(a.off)}`;
/** `strftime("%Y-%m-%dT%H:%M:%SZ")` of a UTC datetime. */
export const utcZ = (a: Aware) => `${isoDate(wall(a))}T${hms(wall(a))}Z`;
/** Now, as an aware UTC datetime. */
export const nowUtc = (): Aware => {
  const ms = Date.now();
  return atZone(Math.floor(ms / 1000), (ms % 1000) * 1000, UTC);
};

export { isValidYmd };
