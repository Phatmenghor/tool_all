/* Next / previous run calculation for a parsed Cron on an IANA zone. Walks calendar days (skipping months and years that cannot match),
 * builds the day's run instants from the second/minute/hour sets and resolves spring-forward gaps and fall-back repeats by dialect policy.
 * Nothing here executes anything: it only computes instants. */
import { DIALECTS, type DstPolicy } from "./cron-dialects";
import type { Cron, ParseResult } from "./cron-parse";
import { UTC, getZone, localToInstants, offsetLabel, wallClock, type Zone } from "./cron-zone";

export const MAX_RUNS = 1000;
export const MAX_YEARS = 100;
const DAY = 86_400_000;

export type RunFlag = "gap-shifted" | "gap-after" | "fold-first" | "fold-second";
export interface Run {
  utc: number;
  /** Wall clock reading in the zone, YYYY-MM-DD HH:mm:ss. */
  local: string;
  offset: string;
  flags: RunFlag[];
}

export interface RunOptions {
  zone?: Zone | string | null;
  /** Override the dialect's daylight saving behaviour. */
  dst?: Partial<Pick<DstPolicy, "gap" | "fold">>;
  maxYears?: number;
}

const slotCache = new WeakMap<Cron, number[]>();
/** Seconds of the day (0..86399) at which the schedule fires, ascending. */
export function daySlots(c: Cron): number[] {
  let s = slotCache.get(c);
  if (s) return s;
  s = [];
  const { second, minute, hour } = c.fields;
  for (const h of hour.values) for (const m of minute.values) for (const sec of second.values) s.push(h * 3600 + m * 60 + sec);
  slotCache.set(c, s);
  return s;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
const dowOf = (y: number, m: number, d: number): number => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

/** Day of the month the `nW` rule resolves to, or 0 when it does not exist this month. */
export function nearestWeekday(y: number, m: number, n: number): number {
  const dim = daysInMonth(y, m);
  if (n > dim) return 0;
  const w = dowOf(y, m, n);
  if (w >= 1 && w <= 5) return n;
  if (w === 6) return n > 1 ? n - 1 : n + 2;
  return n < dim ? n + 1 : n - 2;
}

/** Last weekday (Mon-Fri) of the month. */
export function lastWeekdayOfMonth(y: number, m: number): number {
  const dim = daysInMonth(y, m);
  const w = dowOf(y, m, dim);
  return w === 6 ? dim - 1 : w === 0 ? dim - 2 : dim;
}

/** Does the calendar day match month, year, day-of-month and day-of-week (not the time of day). */
export function dayMatches(c: Cron, y: number, m: number, d: number): boolean {
  const f = c.fields;
  if (!f.month.mask[m]) return false;
  if (c.hasYear && !f.year.star && !f.year.mask[y]) return false;
  const dim = daysInMonth(y, m);
  const w = dowOf(y, m, d);
  let domOk: boolean;
  if (f.dom.star || f.dom.question) domOk = true;
  else {
    const x = c.domX;
    domOk =
      f.dom.mask[d] === 1 ||
      (x.last && d === dim) ||
      x.lastOffsets.some((n) => d === dim - n) ||
      (x.lastWeekday && d === lastWeekdayOfMonth(y, m)) ||
      x.nearest.some((n) => d === nearestWeekday(y, m, n));
  }
  let dowOk: boolean;
  if (f.dow.star || f.dow.question) dowOk = true;
  else {
    const x = c.dowX;
    dowOk = f.dow.mask[w] === 1 || x.nth.some((t) => t.dow === w && Math.ceil(d / 7) === t.n) || x.last.some((t) => t === w && d + 7 > dim);
  }
  if (DIALECTS[c.dialect].rule === "and") return domOk && dowOk;
  if (f.dom.starFlag || f.dow.starFlag) return domOk && dowOk;
  return domOk || dowOk;
}

function policyOf(c: Cron, o: RunOptions): DstPolicy {
  const base = DIALECTS[c.dialect].dst;
  let p: DstPolicy = { ...base, ...(o.dst ?? {}) };
  if (p.wildcardRunsAll && !o.dst && (c.fields.minute.starFlag || c.fields.hour.starFlag)) p = { ...p, gap: "skip", fold: "both" };
  return p;
}

export function resolveZone(c: Cron, o: RunOptions): Zone {
  const z = o.zone ?? c.tz;
  if (z && typeof z !== "string") return z;
  if (typeof z === "string" && z) return getZone(z) ?? UTC;
  return UTC;
}

interface DayRun {
  utc: number;
  flags: RunFlag[];
}

/** All run instants of one calendar day (local), ascending and unique. */
function dayRuns(c: Cron, zone: Zone, p: DstPolicy, y: number, m: number, d: number): DayRun[] {
  const slots = daySlots(c);
  const base = Date.UTC(y, m - 1, d);
  const out: DayRun[] = [];
  if (zone.transitionsIn(base - 15 * 3_600_000, base + 40 * 3_600_000).length === 0) {
    const off = zone.offsetAt(base);
    for (const s of slots) out.push({ utc: base + s * 1000 - off, flags: [] });
    return out;
  }
  for (const s of slots) {
    const local = base + s * 1000;
    const r = localToInstants(zone, local);
    if (r.instants.length === 0 && r.gap) {
      if (p.gap === "skip") continue;
      if (p.gap === "shift") {
        out.push({ utc: local - r.gap.before, flags: ["gap-shifted"] });
        continue;
      }
      const tr = zone.transitionsIn(local - 2 * DAY, local + 2 * DAY).find((t) => t.before === r.gap!.before && t.after === r.gap!.after);
      out.push({ utc: tr ? tr.at : local - r.gap.before, flags: ["gap-after"] });
    } else if (r.instants.length === 2) {
      out.push({ utc: r.instants[0], flags: ["fold-first"] });
      if (p.fold === "both") out.push({ utc: r.instants[1], flags: ["fold-second"] });
    } else if (r.instants.length === 1) out.push({ utc: r.instants[0], flags: [] });
  }
  out.sort((a, b) => a.utc - b.utc);
  const uniq: DayRun[] = [];
  for (const r of out) {
    const last = uniq[uniq.length - 1];
    if (last && last.utc === r.utc) last.flags = [...new Set([...last.flags, ...r.flags])];
    else uniq.push(r);
  }
  return uniq;
}

function toRun(r: DayRun, zone: Zone): Run {
  return { utc: r.utc, local: wallClock(r.utc, zone), offset: offsetLabel(zone.offsetAt(r.utc)), flags: r.flags };
}

const clampCount = (n: number) => Math.max(1, Math.min(MAX_RUNS, Math.floor(n)));

interface Walk {
  y: number;
  m: number;
  d: number;
}

function nextYearIn(c: Cron, y: number): number | null {
  const mask = c.fields.year.mask;
  for (let v = y; v <= 2199; v += 1) if (mask[v]) return v;
  return null;
}
function prevYearIn(c: Cron, y: number): number | null {
  const mask = c.fields.year.mask;
  for (let v = Math.min(y, 2199); v >= 1970; v -= 1) if (mask[v]) return v;
  return null;
}

/** Walks matching calendar days forward or backward from a local date; `visit` returns true to stop. */
function walk(c: Cron, start: Walk, dir: 1 | -1, limitYear: number, visit: (y: number, m: number, d: number) => boolean): void {
  let { y, m, d } = start;
  const yearFiltered = c.hasYear && !c.fields.year.star;
  for (let guard = 0; guard < 2_000_000; guard += 1) {
    if (dir === 1 ? y > limitYear : y < limitYear) return;
    if (yearFiltered && !c.fields.year.mask[y]) {
      const ny = dir === 1 ? nextYearIn(c, y) : prevYearIn(c, y);
      if (ny === null || (dir === 1 ? ny > limitYear : ny < limitYear)) return;
      y = ny;
      m = dir === 1 ? 1 : 12;
      d = dir === 1 ? 1 : daysInMonth(y, 12);
      continue;
    }
    if (!c.fields.month.mask[m]) {
      if (dir === 1) {
        m += 1;
        d = 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      } else {
        m -= 1;
        if (m < 1) {
          m = 12;
          y -= 1;
        }
        d = daysInMonth(y, m);
      }
      continue;
    }
    const dim = daysInMonth(y, m);
    if (d > dim) d = dim;
    if (dayMatches(c, y, m, d) && visit(y, m, d)) return;
    if (dir === 1) {
      d += 1;
      if (d > dim) {
        d = 1;
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
    } else {
      d -= 1;
      if (d < 1) {
        m -= 1;
        if (m < 1) {
          m = 12;
          y -= 1;
        }
        d = daysInMonth(y, m);
      }
    }
  }
}

function localDate(ms: number, zone: Zone): Walk {
  const dt = new Date(ms + zone.offsetAt(ms));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

/** The next `count` runs strictly after `from` (UTC milliseconds). */
export function nextRuns(c: Cron, from: number, count: number, o: RunOptions = {}): Run[] {
  const zone = resolveZone(c, o);
  const p = policyOf(c, o);
  const want = clampCount(count);
  const out: Run[] = [];
  if (!Number.isFinite(from) || daySlots(c).length === 0) return out;
  const start = localDate(from - DAY, zone);
  const limit = localDate(from, zone).y + Math.min(o.maxYears ?? MAX_YEARS, MAX_YEARS);
  walk(c, start, 1, limit, (y, m, d) => {
    for (const r of dayRuns(c, zone, p, y, m, d)) {
      if (r.utc > from) {
        out.push(toRun(r, zone));
        if (out.length >= want) return true;
      }
    }
    return false;
  });
  return out;
}

/** The previous `count` runs strictly before `from`, most recent first. */
export function prevRuns(c: Cron, from: number, count: number, o: RunOptions = {}): Run[] {
  const zone = resolveZone(c, o);
  const p = policyOf(c, o);
  const want = clampCount(count);
  const out: Run[] = [];
  if (!Number.isFinite(from) || daySlots(c).length === 0) return out;
  const start = localDate(from + DAY, zone);
  const limit = localDate(from, zone).y - Math.min(o.maxYears ?? MAX_YEARS, MAX_YEARS);
  walk(c, start, -1, limit, (y, m, d) => {
    const runs = dayRuns(c, zone, p, y, m, d);
    for (let i = runs.length - 1; i >= 0; i -= 1) {
      if (runs[i].utc < from) {
        out.push(toRun(runs[i], zone));
        if (out.length >= want) return true;
      }
    }
    return false;
  });
  return out;
}

/** Runs inside [from, to) (UTC ms), at most `cap` of them. */
export function runsBetween(c: Cron, from: number, to: number, cap = MAX_RUNS, o: RunOptions = {}): { runs: Run[]; truncated: boolean } {
  const runs: Run[] = [];
  let cursor = from - 1;
  let truncated = false;
  while (runs.length < cap) {
    const batch = nextRuns(c, cursor, Math.min(MAX_RUNS, cap - runs.length), {
      ...o,
      maxYears: Math.max(1, Math.ceil((to - from) / (365 * DAY)) + 1),
    });
    if (batch.length === 0) break;
    for (const r of batch) {
      if (r.utc >= to) return { runs, truncated };
      runs.push(r);
    }
    cursor = batch[batch.length - 1].utc;
    if (runs.length >= cap) truncated = true;
  }
  return { runs, truncated };
}

/** Next runs for any parse result kind (cron, rate, at). `anchor` is the rate() start instant. */
export function nextForParse(pr: ParseResult, from: number, count: number, o: RunOptions & { anchor?: number } = {}): Run[] {
  const zone = typeof o.zone === "string" ? (getZone(o.zone) ?? UTC) : (o.zone ?? UTC);
  if (pr.kind === "rate" && pr.rateMs) {
    const anchor = o.anchor ?? from;
    const out: Run[] = [];
    const first = from < anchor ? anchor : anchor + (Math.floor((from - anchor) / pr.rateMs) + 1) * pr.rateMs;
    for (let i = 0; i < clampCount(count); i += 1) {
      const t = first + i * pr.rateMs;
      out.push({ utc: t, local: wallClock(t, zone), offset: offsetLabel(zone.offsetAt(t)), flags: [] });
    }
    return out;
  }
  if (pr.kind === "at" && pr.at) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(pr.at)!;
    const local = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    const inst = localToInstants(zone, local).instants[0] ?? local - zone.offsetAt(local);
    return inst > from ? [{ utc: inst, local: wallClock(inst, zone), offset: offsetLabel(zone.offsetAt(inst)), flags: [] }] : [];
  }
  return pr.cron ? nextRuns(pr.cron, from, count, o) : [];
}

/** Number of runs in [from, to) (UTC ms). Counts whole days arithmetically, so even every-second schedules over a year are instant. */
export function countRuns(c: Cron, from: number, to: number, o: RunOptions = {}): number {
  if (!(to > from) || !Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const zone = resolveZone(c, o);
  const p = policyOf(c, o);
  const first = localDate(from - DAY, zone);
  const last = localDate(to + DAY, zone);
  const limit = Math.min(last.y, first.y + MAX_YEARS);
  const slots = daySlots(c).length;
  let total = 0;
  walk(c, first, 1, limit, (y, m, d) => {
    if (y > last.y || (y === last.y && (m > last.m || (m === last.m && d > last.d)))) return true;
    const base = Date.UTC(y, m - 1, d);
    const plain = zone.transitionsIn(base - 15 * 3_600_000, base + 40 * 3_600_000).length === 0;
    const off = zone.offsetAt(base);
    // whole day strictly inside the window: no need to build the list
    if (plain && base - off >= from && base - off + DAY <= to) total += slots;
    else for (const r of dayRuns(c, zone, p, y, m, d)) if (r.utc >= from && r.utc < to) total += 1;
    return false;
  });
  return total;
}
