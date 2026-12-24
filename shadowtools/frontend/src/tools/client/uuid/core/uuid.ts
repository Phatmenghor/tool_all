/* RFC 9562 UUID core: parse, format, inspect and generate versions 1 to 8, nil and max. Pure functions take explicit inputs
 * (so the RFC test vectors can be reproduced exactly); the stateful `Generator` helpers read the injectable env. */
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { bytesToBig, bigToBytes, fromHex, randomBits, toHex } from "./bytes";
import { env } from "./env";
import { fail } from "./errors";

export type Uuid = Uint8Array;

/** 100-ns intervals between 1582-10-15 (Gregorian epoch) and 1970-01-01. */
export const GREGORIAN_OFFSET = 0x01b21dd213814000n;
export const NAMESPACES: Record<string, string> = {
  dns: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  url: "6ba7b811-9dad-11d1-80b4-00c04fd430c8",
  oid: "6ba7b812-9dad-11d1-80b4-00c04fd430c8",
  x500: "6ba7b814-9dad-11d1-80b4-00c04fd430c8",
};
export const NIL = "00000000-0000-0000-0000-000000000000";
export const MAX = "ffffffff-ffff-ffff-ffff-ffffffffffff";

export interface UuidFormat {
  upper?: boolean;
  hyphens?: boolean;
  braces?: boolean;
  urn?: boolean;
}

export function formatUuid(b: Uuid, f: UuidFormat = {}): string {
  const h = toHex(b, f.upper);
  let s = f.hyphens === false ? h : `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  if (f.braces) s = `{${s}}`;
  if (f.urn) s = `urn:uuid:${s}`;
  return s;
}

export type UuidTextForm = "standard" | "compact" | "braced" | "urn";

/** Parses any common textual UUID form; throws `invalidUuid` otherwise. */
export function parseUuid(raw: string): { bytes: Uuid; form: UuidTextForm; upper: boolean; mixedCase: boolean } {
  let s = raw.trim();
  let form: UuidTextForm = "standard";
  if (/^urn:uuid:/i.test(s)) {
    s = s.slice(9);
    form = "urn";
  } else if (/^\{.*\}$/.test(s)) {
    s = s.slice(1, -1);
    form = "braced";
  }
  let compact: string;
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(s)) compact = s.replace(/-/g, "");
  else if (/^[0-9a-fA-F]{32}$/.test(s)) {
    compact = s;
    if (form === "standard") form = "compact";
  } else fail("invalidUuid", { value: raw.length > 60 ? `${raw.slice(0, 60)}...` : raw });
  const letters = compact.replace(/[0-9]/g, "");
  return {
    bytes: fromHex(compact),
    form,
    upper: letters.length > 0 && letters === letters.toUpperCase(),
    mixedCase: /[a-f]/.test(compact) && /[A-F]/.test(compact),
  };
}

export const isUuid = (raw: string): boolean => {
  try {
    parseUuid(raw);
    return true;
  } catch {
    return false;
  }
};

/** Sets the 4 version bits and the RFC 9562 variant (10xx) on 16 bytes. */
export function stamp(b: Uint8Array, version: number): Uuid {
  const out = Uint8Array.from(b);
  out[6] = (out[6] & 0x0f) | (version << 4);
  out[8] = (out[8] & 0x3f) | 0x80;
  return out;
}

export const variantOf = (b: Uuid): "ncs" | "rfc9562" | "microsoft" | "future" => {
  const v = b[8];
  if ((v & 0x80) === 0) return "ncs";
  if ((v & 0xc0) === 0x80) return "rfc9562";
  if ((v & 0xe0) === 0xc0) return "microsoft";
  return "future";
};

export const versionOf = (b: Uuid): number => b[6] >> 4;
export const isNil = (b: Uuid) => b.every((x) => x === 0);
export const isMax = (b: Uuid) => b.every((x) => x === 0xff);

// ------------------------------------------------------------------------------------------------- time based (v1, v6)
export interface TimeParts {
  /** 60-bit count of 100-ns intervals since 1582-10-15. */
  timestamp: bigint;
  /** 14-bit clock sequence. */
  clockSeq: number;
  /** 6 node bytes. */
  node: Uint8Array;
}

export function buildV1({ timestamp, clockSeq, node }: TimeParts): Uuid {
  const b = new Uint8Array(16);
  b.set(bigToBytes(timestamp & 0xffffffffn, 4), 0);
  b.set(bigToBytes((timestamp >> 32n) & 0xffffn, 2), 4);
  b.set(bigToBytes((timestamp >> 48n) & 0x0fffn, 2), 6);
  b[8] = (clockSeq >> 8) & 0x3f;
  b[9] = clockSeq & 0xff;
  b.set(node, 10);
  return stamp(b, 1);
}

export function buildV6({ timestamp, clockSeq, node }: TimeParts): Uuid {
  const b = new Uint8Array(16);
  b.set(bigToBytes((timestamp >> 28n) & 0xffffffffn, 4), 0);
  b.set(bigToBytes((timestamp >> 12n) & 0xffffn, 2), 4);
  b.set(bigToBytes(timestamp & 0x0fffn, 2), 6);
  b[8] = (clockSeq >> 8) & 0x3f;
  b[9] = clockSeq & 0xff;
  b.set(node, 10);
  return stamp(b, 6);
}

/** Extracts the 60-bit Gregorian timestamp of a v1 or v6 UUID. */
export function gregorianTimestamp(b: Uuid): bigint {
  const v = versionOf(b);
  const big = (from: number, to: number) => bytesToBig(b.subarray(from, to));
  if (v === 1) return ((big(6, 8) & 0x0fffn) << 48n) | (big(4, 6) << 32n) | big(0, 4);
  if (v === 6) return (big(0, 4) << 28n) | (big(4, 6) << 12n) | (big(6, 8) & 0x0fffn);
  return fail("noTimestamp");
}

/** Unix milliseconds plus the leftover 100-ns remainder of a Gregorian timestamp. */
export function gregorianToUnix(ts: bigint): { ms: number; ns100: number } {
  const unix100ns = ts - GREGORIAN_OFFSET;
  const floorDiv = unix100ns >= 0n ? unix100ns / 10000n : -((-unix100ns + 9999n) / 10000n);
  return { ms: Number(floorDiv), ns100: Number(unix100ns - floorDiv * 10000n) };
}

/** Random node with the multicast bit set (RFC 9562 section 6.10) so it can never clash with a real MAC address. */
export function randomNode(): Uint8Array {
  const n = env.random(6);
  n[0] |= 0x01;
  return n;
}

/** Stateful time-based generator: strictly increasing timestamps within one process, stable node and clock sequence. */
export class TimeState {
  private last = 0n;
  readonly node: Uint8Array;
  readonly clockSeq: number;

  constructor(node?: Uint8Array, clockSeq?: number) {
    this.node = node ?? randomNode();
    this.clockSeq = clockSeq ?? Number(randomBits(14));
  }

  next(nowMs = env.now()): TimeParts {
    let ts = BigInt(nowMs) * 10000n + GREGORIAN_OFFSET;
    if (ts <= this.last) ts = this.last + 1n;
    this.last = ts;
    return { timestamp: ts, clockSeq: this.clockSeq, node: this.node };
  }
}

// ------------------------------------------------------------------------------------------------- v7
export function buildV7(unixMs: number | bigint, randA: number, randB: bigint): Uuid {
  const b = new Uint8Array(16);
  b.set(bigToBytes(BigInt(unixMs) & 0xffffffffffffn, 6), 0);
  b[6] = (randA >> 8) & 0x0f;
  b[7] = randA & 0xff;
  b.set(bigToBytes(randB & 0x3fffffffffffffffn, 8), 8);
  return stamp(b, 7);
}

/** Monotonic v7 generator (RFC 9562 section 6.2 method 1: 12-bit counter in rand_a, seeded randomly each millisecond). */
export class V7State {
  private ms = -1;
  private counter = 0;

  next(nowMs = env.now()): Uuid {
    if (nowMs > this.ms) {
      this.ms = nowMs;
      this.counter = Number(randomBits(11)); // top bit kept clear so a full millisecond of increments fits
    } else {
      this.counter += 1;
      if (this.counter > 0xfff) {
        this.ms += 1;
        this.counter = Number(randomBits(11));
      }
    }
    return buildV7(this.ms, this.counter, randomBits(62));
  }
}

// ------------------------------------------------------------------------------------------------- v3 / v5 / v4 / v8
export function nameBased(version: 3 | 5, namespace: Uuid, name: Uint8Array): Uuid {
  const data = new Uint8Array(16 + name.length);
  data.set(namespace, 0);
  data.set(name, 16);
  const digest = version === 3 ? md5(data) : sha1(data);
  return stamp(digest.slice(0, 16), version);
}

export const namespaceBytes = (ns: string): Uuid => {
  const known = NAMESPACES[ns.toLowerCase()];
  return parseUuid(known ?? ns).bytes;
};

export const buildV4 = (random: Uint8Array = env.random(16)): Uuid => stamp(random.slice(0, 16), 4);

/** v8: 122 custom bits taken from `custom` (16 bytes); version and variant bits are overwritten per RFC 9562 section 5.8. */
export const buildV8 = (custom: Uint8Array): Uuid => stamp(custom, 8);

export const nilUuid = (): Uuid => new Uint8Array(16);
export const maxUuid = (): Uuid => new Uint8Array(16).fill(0xff);

// ------------------------------------------------------------------------------------------------- inspect
export interface UuidInfo {
  uuid: string;
  version: number;
  variant: string;
  nil: boolean;
  max: boolean;
  timestampIso?: string;
  timestampUnixMs?: number;
  nodeHex?: string;
  clockSeq?: number;
  namespace?: string;
}

export const VARIANT_LABEL = {
  ncs: "NCS backward compatibility (0xxx)",
  rfc9562: "RFC 9562 / DCE 1.1 (10xx)",
  microsoft: "Microsoft GUID backward compatibility (110x)",
  future: "Reserved for future definition (111x)",
} as const;

export function inspectUuid(b: Uuid): UuidInfo {
  const info: UuidInfo = {
    uuid: formatUuid(b),
    version: versionOf(b),
    variant: variantOf(b),
    nil: isNil(b),
    max: isMax(b),
  };
  const rfc = variantOf(b) === "rfc9562";
  if (rfc && (info.version === 1 || info.version === 6)) {
    const { ms } = gregorianToUnix(gregorianTimestamp(b));
    info.timestampUnixMs = ms;
    info.timestampIso = new Date(ms).toISOString();
    info.nodeHex = toHex(b.subarray(10, 16));
    info.clockSeq = ((b[8] & 0x3f) << 8) | b[9];
  } else if (rfc && info.version === 7) {
    const ms = Number(bytesToBig(b.subarray(0, 6)));
    info.timestampUnixMs = ms;
    info.timestampIso = new Date(ms).toISOString();
  }
  return info;
}
