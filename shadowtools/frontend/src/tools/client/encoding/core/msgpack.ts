/* MessagePack (full spec incl. ext and the timestamp extension -1) <-> JSON-like values with `$` markers for the non-JSON types. */
import { decodeBase, encodeBase } from "./base-codecs";
import { toHex, fromHex, utf8, utf8Strict, LIMITS, concatAll } from "./bytes";
import { fail, type Pair } from "./errors";
import { F64, hasOnly, isObj, type JsonVal } from "./values";

const E_BAD: Pair = ["Invalid MessagePack at byte {pos}: {detail}.", "MessagePack មិនត្រឹមត្រូវនៅបៃ {pos}៖ {detail}។"];
const E_ENC: Pair = ["Cannot encode as MessagePack: {detail}.", "មិនអាចអ៊ិនកូដជា MessagePack បានទេ៖ {detail}។"];
const MAX_DEPTH = 64;
const MAX_ITEMS = 1_000_000;

export interface MpStats {
  items: number;
  maxDepth: number;
  ext: number;
  timestamps: number;
}

export function decodeMsgpack(data: Uint8Array): { value: JsonVal; stats: MpStats; used: number } {
  let p = 0;
  const stats: MpStats = { items: 0, maxDepth: 0, ext: 0, timestamps: 0 };
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const bad = (detail: string): never => fail("BAD_MSGPACK", E_BAD, { pos: p, detail });
  const need = (n: number) => {
    if (n < 0 || p + n > data.length) bad(`needs ${n} more bytes but only ${data.length - p} remain`);
  };
  const u = (n: 1 | 2 | 4): number => {
    need(n);
    const v = n === 1 ? dv.getUint8(p) : n === 2 ? dv.getUint16(p) : dv.getUint32(p);
    p += n;
    return v;
  };
  const big = (signed: boolean): JsonVal => {
    need(8);
    const v = signed ? dv.getBigInt64(p) : dv.getBigUint64(p);
    p += 8;
    return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  };
  const str = (n: number): string => {
    need(n);
    const s = data.subarray(p, p + n);
    p += n;
    try {
      return utf8Strict(s);
    } catch {
      return bad("string is not valid UTF-8");
    }
  };
  const bin = (n: number): JsonVal => {
    need(n);
    const b = data.subarray(p, p + n);
    p += n;
    return { $binary: encodeBase("base64", b) };
  };
  const ext = (n: number): JsonVal => {
    need(n + 1);
    const type = dv.getInt8(p++);
    const body = data.subarray(p, p + n);
    p += n;
    stats.ext++;
    if (type === -1) {
      stats.timestamps++;
      return timestampOut(body, bad);
    }
    return { $ext: type, $data: toHex(body) };
  };
  const arr = (n: number, d: number): JsonVal => {
    if (n > data.length - p) bad(`array of ${n} items cannot fit in the remaining ${data.length - p} bytes`);
    const out: JsonVal[] = [];
    for (let i = 0; i < n; i++) out.push(item(d + 1));
    return out;
  };
  const map = (n: number, d: number): JsonVal => {
    if (n * 2 > data.length - p) bad(`map of ${n} entries cannot fit in the remaining ${data.length - p} bytes`);
    const keys: JsonVal[] = [];
    const vals: JsonVal[] = [];
    for (let i = 0; i < n; i++) {
      keys.push(item(d + 1));
      vals.push(item(d + 1));
    }
    if (keys.every((k) => typeof k === "string") && new Set(keys).size === keys.length) {
      const o: { [k: string]: JsonVal } = Object.create(null);
      keys.forEach((k, i) => (o[k as string] = vals[i]));
      return o;
    }
    return { $map: keys.map((k, i) => [k, vals[i]]) };
  };
  const item = (d: number): JsonVal => {
    if (d > MAX_DEPTH) bad(`nesting deeper than ${MAX_DEPTH}`);
    if (++stats.items > MAX_ITEMS) bad("too many items");
    stats.maxDepth = Math.max(stats.maxDepth, d);
    need(1);
    const b = data[p++];
    if (b <= 0x7f) return b;
    if (b >= 0xe0) return b - 256;
    if (b >= 0xa0 && b <= 0xbf) return str(b & 0x1f);
    if (b >= 0x90 && b <= 0x9f) return arr(b & 15, d);
    if (b >= 0x80 && b <= 0x8f) return map(b & 15, d);
    switch (b) {
      case 0xc0:
        return null;
      case 0xc2:
        return false;
      case 0xc3:
        return true;
      case 0xc4:
        return bin(u(1));
      case 0xc5:
        return bin(u(2));
      case 0xc6:
        return bin(u(4));
      case 0xc7:
        return ext(u(1));
      case 0xc8:
        return ext(u(2));
      case 0xc9:
        return ext(u(4));
      case 0xca: {
        need(4);
        const f = dv.getFloat32(p);
        p += 4;
        return Number.isInteger(f) && Number.isFinite(f) ? new F64(f) : f;
      }
      case 0xcb: {
        need(8);
        const f = dv.getFloat64(p);
        p += 8;
        return Number.isInteger(f) && Number.isFinite(f) ? new F64(f) : f;
      }
      case 0xcc:
        return u(1);
      case 0xcd:
        return u(2);
      case 0xce:
        return u(4);
      case 0xcf:
        return big(false);
      case 0xd0:
        need(1);
        return dv.getInt8(p++);
      case 0xd1:
        need(2);
        return ((p += 2), dv.getInt16(p - 2));
      case 0xd2:
        need(4);
        return ((p += 4), dv.getInt32(p - 4));
      case 0xd3:
        return big(true);
      case 0xd4:
        return ext(1);
      case 0xd5:
        return ext(2);
      case 0xd6:
        return ext(4);
      case 0xd7:
        return ext(8);
      case 0xd8:
        return ext(16);
      case 0xd9:
        return str(u(1));
      case 0xda:
        return str(u(2));
      case 0xdb:
        return str(u(4));
      case 0xdc:
        return arr(u(2), d);
      case 0xdd:
        return arr(u(4), d);
      case 0xde:
        return map(u(2), d);
      case 0xdf:
        return map(u(4), d);
      default:
        return bad(`0xC1 is reserved and never used (byte 0x${b.toString(16)})`);
    }
  };
  const value = item(0);
  return { value, stats, used: p };
}

function timestampOut(b: Uint8Array, bad: (d: string) => never): JsonVal {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let sec: bigint;
  let nsec: number;
  if (b.length === 4) {
    sec = BigInt(dv.getUint32(0));
    nsec = 0;
  } else if (b.length === 8) {
    const v = dv.getBigUint64(0);
    nsec = Number(v >> 34n);
    sec = v & 0x3ffffffffn;
  } else if (b.length === 12) {
    nsec = dv.getUint32(0);
    sec = dv.getBigInt64(4);
  } else return bad("timestamp extension must be 4, 8 or 12 bytes");
  if (nsec > 999_999_999) bad("timestamp nanoseconds out of range");
  const ms = Number(sec) * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return { $timestamp: { seconds: Number(sec), nanoseconds: nsec } };
  const frac = nsec ? `.${String(nsec).padStart(9, "0").replace(/0+$/, "")}` : "";
  return { $date: d.toISOString().replace(/\.\d{3}Z$/, `${frac}Z`) };
}

// ---- encode ----------------------------------------------------------------------------------------------------------
class Out {
  parts: Uint8Array[] = [];
  size = 0;
  push(...b: number[]): void {
    this.add(Uint8Array.from(b));
  }
  add(b: Uint8Array): void {
    this.size += b.length;
    if (this.size > LIMITS.outputBytes) fail("OUTPUT_TOO_LARGE", E_ENC, { detail: "the result is larger than 32 MiB" });
    this.parts.push(b);
  }
}
const be = (n: number | bigint, len: number): number[] => {
  let v = BigInt.asUintN(len * 8, BigInt(n));
  const o: number[] = [];
  for (let i = 0; i < len; i++) {
    o.unshift(Number(v & 255n));
    v >>= 8n;
  }
  return o;
};

function int(o: Out, v: bigint): void {
  if (v >= 0n) {
    if (v < 128n) o.push(Number(v));
    else if (v < 256n) o.push(0xcc, Number(v));
    else if (v < 65536n) o.push(0xcd, ...be(v, 2));
    else if (v < 4294967296n) o.push(0xce, ...be(v, 4));
    else if (v < 1n << 64n) o.push(0xcf, ...be(v, 8));
    else fail("MSGPACK_RANGE", E_ENC, { detail: `integer ${v} does not fit in 64 bits` });
  } else if (v >= -32n) o.push(Number(v) + 256);
  else if (v >= -128n) o.push(0xd0, Number(v) + 256);
  else if (v >= -32768n) o.push(0xd1, ...be(v, 2));
  else if (v >= -(1n << 31n)) o.push(0xd2, ...be(v, 4));
  else if (v >= -(1n << 63n)) o.push(0xd3, ...be(v, 8));
  else fail("MSGPACK_RANGE", E_ENC, { detail: `integer ${v} does not fit in 64 bits` });
}

function lenHeader(o: Out, n: number, fix: number, fixMax: number, codes: [number, number, number]): void {
  if (n <= fixMax && fix) o.push(fix | n);
  else if (codes[0] && n < 256) o.push(codes[0], n);
  else if (n < 65536) o.push(codes[1], ...be(n, 2));
  else o.push(codes[2], ...be(n, 4));
}

function parseDate(iso: string): { sec: bigint; nsec: number } {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(iso);
  const t = m ? Date.parse(`${m[1]}${m[3]}`) : NaN;
  if (!m || Number.isNaN(t)) return fail("MSGPACK_DATE", E_ENC, { detail: `"${iso}" is not an ISO 8601 date-time with a zone` });
  return { sec: BigInt(Math.floor(t / 1000)), nsec: m[2] ? Number(m[2].padEnd(9, "0")) : 0 };
}

function timestamp(o: Out, sec: bigint, nsec: number): void {
  if (nsec === 0 && sec >= 0n && sec < 1n << 32n) o.push(0xd6, 0xff, ...be(sec, 4));
  else if (sec >= 0n && sec < 1n << 34n) o.push(0xd7, 0xff, ...be((BigInt(nsec) << 34n) | sec, 8));
  else o.push(0xc7, 12, 0xff, ...be(nsec, 4), ...be(sec, 8));
}

export function encodeMsgpack(value: JsonVal): Uint8Array {
  const o = new Out();
  const walk = (v: JsonVal, d: number): void => {
    if (d > MAX_DEPTH) fail("MSGPACK_DEPTH", E_ENC, { detail: `nesting deeper than ${MAX_DEPTH}` });
    if (v === null) return o.push(0xc0);
    if (typeof v === "boolean") return o.push(v ? 0xc3 : 0xc2);
    if (typeof v === "bigint") return int(o, v);
    if (typeof v === "number") {
      if (Number.isInteger(v)) return int(o, BigInt(v));
      return o.push(0xcb, ...be(f64bits(v), 8));
    }
    if (v instanceof F64) return o.push(0xcb, ...be(f64bits(v.v), 8));
    if (typeof v === "string") {
      const b = utf8(v);
      lenHeader(o, b.length, 0xa0, 31, [0xd9, 0xda, 0xdb]);
      return o.add(b);
    }
    if (Array.isArray(v)) {
      lenHeader(o, v.length, 0x90, 15, [0, 0xdc, 0xdd]);
      return v.forEach((x) => walk(x, d + 1));
    }
    if (!isObj(v)) return fail("MSGPACK_TYPE", E_ENC, { detail: "unsupported value" });
    special(v, d);
  };
  const special = (v: { [k: string]: JsonVal }, d: number): void => {
    if (hasOnly(v, "$binary") && typeof v.$binary === "string") {
      const b = decodeBase("base64", v.$binary, { strict: false });
      lenHeader(o, b.length, 0, 0, [0xc4, 0xc5, 0xc6]);
      return o.add(b);
    }
    if (hasOnly(v, "$ext", "$data") && typeof v.$ext === "number" && typeof v.$data === "string") {
      const b = fromHex(v.$data);
      if (!Number.isInteger(v.$ext) || v.$ext < -128 || v.$ext > 127)
        return fail("MSGPACK_EXT", E_ENC, { detail: "$ext must be an integer from -128 to 127" });
      const fix: Record<number, number> = { 1: 0xd4, 2: 0xd5, 4: 0xd6, 8: 0xd7, 16: 0xd8 };
      if (fix[b.length]) o.push(fix[b.length], v.$ext & 255);
      else if (b.length < 256) o.push(0xc7, b.length, v.$ext & 255);
      else if (b.length < 65536) o.push(0xc8, ...be(b.length, 2), v.$ext & 255);
      else o.push(0xc9, ...be(b.length, 4), v.$ext & 255);
      return o.add(b);
    }
    if (hasOnly(v, "$date") && typeof v.$date === "string") {
      const t = parseDate(v.$date);
      return timestamp(o, t.sec, t.nsec);
    }
    if (hasOnly(v, "$timestamp") && isObj(v.$timestamp)) {
      return timestamp(o, BigInt(v.$timestamp.seconds as number), Number(v.$timestamp.nanoseconds ?? 0));
    }
    if (hasOnly(v, "$map") && Array.isArray(v.$map)) {
      lenHeader(o, v.$map.length, 0x80, 15, [0, 0xde, 0xdf]);
      for (const pair of v.$map) {
        if (!Array.isArray(pair) || pair.length !== 2) return fail("MSGPACK_MAP", E_ENC, { detail: "$map needs [key, value] pairs" });
        walk(pair[0], d + 1);
        walk(pair[1], d + 1);
      }
      return;
    }
    const keys = Object.keys(v);
    lenHeader(o, keys.length, 0x80, 15, [0, 0xde, 0xdf]);
    for (const k of keys) {
      walk(k, d + 1);
      walk(v[k], d + 1);
    }
  };
  walk(value, 0);
  return concatAll(o.parts);
}

function f64bits(v: number): bigint {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, v);
  return dv.getBigUint64(0);
}
