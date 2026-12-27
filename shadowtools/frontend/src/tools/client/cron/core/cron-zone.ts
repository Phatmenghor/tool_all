/* Time zone model built on Intl.DateTimeFormat (IANA names). Offsets are in milliseconds east of UTC. Transitions are discovered once per
 * zone and year by sampling and bisection, so day-by-day scans stay fast. No external date library. */

export interface Transition {
  /** UTC instant of the change. */
  at: number;
  before: number;
  after: number;
}

const FIXED = /^(?:UTC|GMT)?\s*([+-])(\d{1,2})(?::?(\d{2}))?$/i;
const UTC_NAMES = new Set(["utc", "z", "gmt", "etc/utc", "etc/gmt", "universal", "etc/universal", "zulu", "etc/zulu"]);
const DAY = 86_400_000;

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function dtf(id: string): Intl.DateTimeFormat {
  let f = dtfCache.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: id,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    dtfCache.set(id, f);
  }
  return f;
}

function rawOffset(id: string, ms: number): number {
  const parts = dtf(id).formatToParts(new Date(ms));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second"));
  return asUtc - Math.floor(ms / 1000) * 1000;
}

export class Zone {
  private readonly chunks = new Map<number, { start: number; transitions: Transition[] }>();

  constructor(
    readonly id: string,
    private readonly fixed: number | null,
  ) {}

  get isFixed(): boolean {
    return this.fixed !== null;
  }

  private chunk(year: number) {
    let c = this.chunks.get(year);
    if (c) return c;
    const start = Date.UTC(year, 0, 1);
    const end = Date.UTC(year + 1, 0, 1);
    const startOffset = rawOffset(this.id, start);
    const transitions: Transition[] = [];
    let cur = startOffset;
    let t = start;
    while (t < end) {
      const next = Math.min(t + 2 * DAY, end);
      if (rawOffset(this.id, next) !== cur) {
        let lo = t;
        let hi = next;
        while (hi - lo > 1000) {
          const mid = Math.floor((lo + hi) / 2000) * 1000;
          if (rawOffset(this.id, mid) === cur) lo = mid;
          else hi = mid;
        }
        // a change exactly at the year boundary belongs to the next chunk's start offset
        if (hi >= end) break;
        const after = rawOffset(this.id, hi);
        transitions.push({ at: hi, before: cur, after });
        cur = after;
        t = hi;
        continue;
      }
      t = next;
    }
    c = { start: startOffset, transitions };
    this.chunks.set(year, c);
    return c;
  }

  /** Offset (ms east of UTC) in effect at a UTC instant. */
  offsetAt(ms: number): number {
    if (this.fixed !== null) return this.fixed;
    if (!Number.isFinite(ms)) return 0;
    const year = new Date(ms).getUTCFullYear();
    const c = this.chunk(year);
    let o = c.start;
    for (const tr of c.transitions) {
      if (tr.at <= ms) o = tr.after;
      else break;
    }
    return o;
  }

  /** All transitions between two UTC instants (inclusive). */
  transitionsIn(lo: number, hi: number): Transition[] {
    if (this.fixed !== null) return [];
    const out: Transition[] = [];
    const y0 = new Date(lo).getUTCFullYear();
    const y1 = new Date(hi).getUTCFullYear();
    for (let y = y0; y <= y1; y += 1) for (const tr of this.chunk(y).transitions) if (tr.at >= lo && tr.at <= hi) out.push(tr);
    return out;
  }
}

const zones = new Map<string, Zone | null>();

/** Returns a Zone for an IANA name, "UTC", or a fixed offset such as +05:30 / UTC+7; null when invalid. */
export function getZone(name: string): Zone | null {
  const key = name.trim();
  if (zones.has(key)) return zones.get(key) ?? null;
  let z: Zone | null = null;
  if (key.length > 0 && key.length <= 64 && !/[\u0000-\u001f]/.test(key)) {
    if (UTC_NAMES.has(key.toLowerCase())) z = new Zone("UTC", 0);
    else {
      const m = FIXED.exec(key);
      if (m) {
        const h = Number(m[2]);
        const mi = m[3] ? Number(m[3]) : 0;
        if (h <= 14 && mi < 60) {
          const total = (h * 60 + mi) * 60_000 * (m[1] === "-" ? -1 : 1);
          z = new Zone(`${m[1]}${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`, total);
        }
      } else {
        try {
          new Intl.DateTimeFormat("en-US", { timeZone: key });
          z = new Zone(key, null);
        } catch {
          z = null;
        }
      }
    }
  }
  if (zones.size > 500) zones.clear();
  zones.set(key, z);
  return z;
}

export const UTC = new Zone("UTC", 0);

export function offsetLabel(offsetMs: number): string {
  const sign = offsetMs < 0 ? "-" : "+";
  const abs = Math.abs(offsetMs) / 60_000;
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** "YYYY-MM-DD HH:mm:ss" of an instant on a zone's wall clock. */
export function wallClock(ms: number, zone: Zone): string {
  const d = new Date(ms + zone.offsetAt(ms));
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function isoUtc(ms: number): string {
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

/** ISO 8601 with the zone offset, e.g. 2026-03-08T03:00:00-04:00. */
export function isoWithOffset(ms: number, zone: Zone): string {
  const w = wallClock(ms, zone).replace(" ", "T");
  return `${w}${zone.isFixed && zone.id === "UTC" ? "Z" : offsetLabel(zone.offsetAt(ms))}`;
}

export interface LocalResolution {
  /** Instants (ascending) at which the wall clock reads the requested local time: 0 for a gap, 1 normally, 2 for a repeated time. */
  instants: number[];
  gap?: { before: number; after: number };
}

/** Converts a wall-clock reading (given as milliseconds as if UTC) to UTC instants on a zone. */
export function localToInstants(zone: Zone, localMs: number): LocalResolution {
  const oA = zone.offsetAt(localMs - DAY);
  const oB = zone.offsetAt(localMs + DAY);
  const out: number[] = [];
  for (const o of oA === oB ? [oA] : [oA, oB]) {
    const inst = localMs - o;
    if (zone.offsetAt(inst) === o) out.push(inst);
  }
  out.sort((a, b) => a - b);
  if (out.length === 0) return { instants: [], gap: { before: oA, after: oB } };
  return { instants: out };
}
