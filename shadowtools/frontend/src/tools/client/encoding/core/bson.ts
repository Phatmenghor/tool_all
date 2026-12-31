/* BSON 1.1 <-> Extended JSON (relaxed style). Decimal128 stays raw bytes (shown as hex). */
import { decodeBase, encodeBase } from "./base-codecs";
import { toHex, fromHex, utf8, utf8Strict, LIMITS, concat } from "./bytes";
import { fail, type Pair } from "./errors";
import { F64, hasOnly, isObj, type JsonVal } from "./values";

const E_BAD: Pair = ["Invalid BSON at byte {pos}: {detail}.", "BSON មិនត្រឹមត្រូវនៅបៃ {pos}៖ {detail}។"];
const E_ENC: Pair = ["Cannot encode as BSON: {detail}.", "មិនអាចអ៊ិនកូដជា BSON បានទេ៖ {detail}។"];
const MAX_DEPTH = 100;

export const BSON_TYPES: Record<number, string> = {
  1: "double",
  2: "string",
  3: "document",
  4: "array",
  5: "binary",
  6: "undefined",
  7: "objectId",
  8: "bool",
  9: "date",
  10: "null",
  11: "regex",
  12: "dbPointer",
  13: "javascript",
  14: "symbol",
  15: "javascriptWithScope",
  16: "int32",
  17: "timestamp",
  18: "int64",
  19: "decimal128",
  127: "maxKey",
  255: "minKey",
};

const small = (v: bigint): JsonVal => (v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v);

export function decodeBsonDocs(data: Uint8Array): { docs: JsonVal[]; typeCounts: Record<string, number> } {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const typeCounts: Record<string, number> = {};
  let nodes = 0;
  const bad = (pos: number, detail: string): never => fail("BAD_BSON", E_BAD, { pos, detail });
  const cstr = (p: number, end: number): [string, number] => {
    let q = p;
    while (q < end && data[q] !== 0) q++;
    if (q >= end) bad(p, "unterminated name");
    try {
      return [utf8Strict(data.subarray(p, q)), q + 1];
    } catch {
      return bad(p, "name is not valid UTF-8");
    }
  };
  const doc = (start: number, depth: number, asArray: boolean): [JsonVal, number] => {
    if (depth > MAX_DEPTH) bad(start, `nesting deeper than ${MAX_DEPTH}`);
    if (start + 5 > data.length) bad(start, "document is shorter than 5 bytes");
    const size = dv.getInt32(start, true);
    const end = start + size;
    if (size < 5 || end > data.length) bad(start, `document size ${size} does not fit the data (${data.length - start} bytes left)`);
    if (data[end - 1] !== 0) bad(end - 1, "document does not end with a 0x00 byte");
    const obj: { [k: string]: JsonVal } = Object.create(null);
    const arr: JsonVal[] = [];
    let p = start + 4;
    while (p < end - 1) {
      if (++nodes > 1_000_000) bad(p, "too many elements");
      const t = data[p++];
      const [name, q] = cstr(p, end - 1);
      p = q;
      typeCounts[BSON_TYPES[t] ?? `0x${t.toString(16)}`] = (typeCounts[BSON_TYPES[t] ?? `0x${t.toString(16)}`] ?? 0) + 1;
      const [v, np] = value(t, p, end - 1, depth);
      p = np;
      if (asArray) arr.push(v);
      else obj[name] = v;
    }
    if (p !== end - 1) bad(p, "element runs past the end of its document");
    return [asArray ? arr : obj, end];
  };
  const take = (p: number, n: number, end: number): number => {
    if (n < 0 || p + n > end) bad(p, `needs ${n} bytes but only ${end - p} remain in the document`);
    return p + n;
  };
  const strAt = (p: number, end: number): [string, number] => {
    take(p, 4, end);
    const n = dv.getInt32(p, true);
    const e = take(p + 4, n, end);
    if (n < 1 || data[e - 1] !== 0) bad(p, "string length or terminator is wrong");
    try {
      return [utf8Strict(data.subarray(p + 4, e - 1)), e];
    } catch {
      return bad(p, "string is not valid UTF-8");
    }
  };
  const value = (t: number, p: number, end: number, depth: number): [JsonVal, number] => {
    switch (t) {
      case 1: {
        const e = take(p, 8, end);
        const f = dv.getFloat64(p, true);
        return [!Number.isFinite(f) ? { $numberDouble: String(f) } : Number.isInteger(f) ? new F64(f) : f, e];
      }
      case 2:
        return strAt(p, end);
      case 3:
      case 4:
        return doc(p, depth + 1, t === 4);
      case 5: {
        take(p, 5, end);
        const n = dv.getInt32(p, true);
        const e = take(p + 5, n, end);
        return [
          { $binary: { base64: encodeBase("base64", data.subarray(p + 5, e)), subType: data[p + 4].toString(16).padStart(2, "0") } },
          e,
        ];
      }
      case 6:
        return [{ $undefined: true }, p];
      case 7: {
        const e = take(p, 12, end);
        return [{ $oid: toHex(data.subarray(p, e)) }, e];
      }
      case 8: {
        const e = take(p, 1, end);
        if (data[p] > 1) bad(p, "boolean must be 0 or 1");
        return [data[p] === 1, e];
      }
      case 9: {
        const e = take(p, 8, end);
        const ms = dv.getBigInt64(p, true);
        const d = new Date(Number(ms));
        return [
          Number.isNaN(d.getTime()) || Math.abs(Number(ms)) > 8.64e15
            ? { $date: { $numberLong: ms.toString() } }
            : { $date: d.toISOString() },
          e,
        ];
      }
      case 10:
        return [null, p];
      case 11: {
        const [pat, q] = cstr(p, end);
        const [opt, r] = cstr(q, end);
        return [{ $regularExpression: { pattern: pat, options: opt } }, r];
      }
      case 12: {
        const [ns, q] = strAt(p, end);
        const e = take(q, 12, end);
        return [{ $dbPointer: { $ref: ns, $id: { $oid: toHex(data.subarray(q, e)) } } }, e];
      }
      case 13: {
        const [s, e] = strAt(p, end);
        return [{ $code: s }, e];
      }
      case 14: {
        const [s, e] = strAt(p, end);
        return [{ $symbol: s }, e];
      }
      case 15: {
        take(p, 4, end);
        const total = dv.getInt32(p, true);
        const e = take(p, total, end);
        const [code, q] = strAt(p + 4, e);
        const [scope, r] = doc(q, depth + 1, false);
        if (r !== e) bad(p, "code with scope has the wrong size");
        return [{ $code: code, $scope: scope }, e];
      }
      case 16: {
        const e = take(p, 4, end);
        return [dv.getInt32(p, true), e];
      }
      case 17: {
        const e = take(p, 8, end);
        return [{ $timestamp: { t: dv.getUint32(p + 4, true), i: dv.getUint32(p, true) } }, e];
      }
      case 18: {
        const e = take(p, 8, end);
        return [small(dv.getBigInt64(p, true)), e];
      }
      case 19: {
        const e = take(p, 16, end);
        return [{ $decimal128: toHex(data.subarray(p, e)) }, e];
      }
      case 127:
        return [{ $maxKey: 1 }, p];
      case 255:
        return [{ $minKey: 1 }, p];
      default:
        return bad(p - 1, `unknown element type 0x${t.toString(16)}`);
    }
  };
  const docs: JsonVal[] = [];
  let pos = 0;
  while (pos < data.length) {
    const [d, e] = doc(pos, 0, false);
    docs.push(d);
    pos = e;
    if (docs.length > 100_000) bad(pos, "too many documents");
  }
  return { docs, typeCounts };
}

// ---- encode ----------------------------------------------------------------------------------------------------------
const le = (n: number | bigint, len: number): number[] => {
  let v = BigInt.asUintN(len * 8, BigInt(n));
  const o: number[] = [];
  for (let i = 0; i < len; i++) {
    o.push(Number(v & 255n));
    v >>= 8n;
  }
  return o;
};
const cstring = (s: string): Uint8Array => {
  if (s.includes("\0")) fail("BSON_NUL", E_ENC, { detail: "names and regex parts must not contain NUL" });
  return concat(utf8(s), Uint8Array.of(0));
};
const bstring = (s: string): Uint8Array => {
  const b = utf8(s);
  return concat(Uint8Array.from(le(b.length + 1, 4)), b, Uint8Array.of(0));
};

export function encodeBsonDoc(value: JsonVal): Uint8Array {
  if (!isObj(value)) return fail("BSON_TOP", E_ENC, { detail: "the top level of a BSON document must be a JSON object" });
  let budget = LIMITS.outputBytes;
  const elem = (t: number, name: string, body: Uint8Array): Uint8Array => {
    budget -= body.length + name.length + 2;
    if (budget < 0) fail("OUTPUT_TOO_LARGE", E_ENC, { detail: "the result is larger than 32 MiB" });
    return concat(Uint8Array.of(t), cstring(name), body);
  };
  const toDoc = (parts: Uint8Array[]): Uint8Array => {
    const body = concat(...parts, Uint8Array.of(0));
    return concat(Uint8Array.from(le(body.length + 4, 4)), body);
  };
  const docOf = (o: { [k: string]: JsonVal }, d: number): Uint8Array => toDoc(Object.keys(o).map((k) => enc(k, o[k], d + 1)));
  const int64 = (v: bigint | number | string, what: string): Uint8Array => {
    let b: bigint;
    try {
      b = BigInt(v);
    } catch {
      return fail("BSON_NUMBER", E_ENC, { detail: `${what} is not an integer` });
    }
    if (b < -(1n << 63n) || b >= 1n << 63n) fail("BSON_RANGE", E_ENC, { detail: `${what} does not fit in 64 bits` });
    return Uint8Array.from(le(b, 8));
  };
  const f64 = (n: number): Uint8Array => new Uint8Array(new Float64Array([n]).buffer.slice(0));
  const enc = (name: string, v: JsonVal, d: number): Uint8Array => {
    if (d > MAX_DEPTH) fail("BSON_DEPTH", E_ENC, { detail: `nesting deeper than ${MAX_DEPTH}` });
    if (v === null) return elem(10, name, new Uint8Array());
    if (typeof v === "boolean") return elem(8, name, Uint8Array.of(v ? 1 : 0));
    if (typeof v === "string") return elem(2, name, bstring(v));
    if (typeof v === "bigint" || typeof v === "number") {
      if (typeof v === "number" && !Number.isInteger(v)) return elem(1, name, f64(v));
      const b = BigInt(v);
      return b >= -(1n << 31n) && b < 1n << 31n ? elem(16, name, Uint8Array.from(le(b, 4))) : elem(18, name, int64(b, "integer"));
    }
    if (v instanceof F64) return elem(1, name, f64(v.v));
    if (Array.isArray(v)) return elem(4, name, toDoc(v.map((x, i) => enc(String(i), x, d + 1))));
    return special(name, v, d);
  };
  const special = (name: string, v: { [k: string]: JsonVal }, d: number): Uint8Array => {
    const k = Object.keys(v);
    if (hasOnly(v, "$oid") && typeof v.$oid === "string") {
      if (!/^[0-9a-fA-F]{24}$/.test(v.$oid)) return fail("BSON_OID", E_ENC, { detail: "$oid must be 24 hex digits" });
      return elem(7, name, fromHex(v.$oid));
    }
    if (hasOnly(v, "$date")) {
      const x = v.$date;
      if (typeof x === "string") {
        const t = Date.parse(x);
        if (Number.isNaN(t) || !/[zZ]|[+-]\d{2}:?\d{2}$/.test(x))
          return fail("BSON_DATE", E_ENC, { detail: `"${x}" is not an ISO 8601 date-time with a zone` });
        return elem(9, name, Uint8Array.from(le(t, 8)));
      }
      if (isObj(x) && typeof x.$numberLong === "string") return elem(9, name, int64(x.$numberLong, "$numberLong"));
      if (typeof x === "number" || typeof x === "bigint") return elem(9, name, int64(x, "$date"));
    }
    if (hasOnly(v, "$binary") && typeof v.$binary === "string")
      return elem(
        5,
        name,
        concat(
          Uint8Array.from(le(decodeBase("base64", v.$binary, { strict: false }).length, 4)),
          Uint8Array.of(0),
          decodeBase("base64", v.$binary, { strict: false }),
        ),
      );
    if (hasOnly(v, "$binary") && isObj(v.$binary) && typeof v.$binary.base64 === "string") {
      const b = decodeBase("base64", v.$binary.base64, { strict: false });
      const st = parseInt(String(v.$binary.subType ?? "00"), 16);
      if (!(st >= 0 && st <= 255)) return fail("BSON_SUBTYPE", E_ENC, { detail: "subType must be two hex digits" });
      return elem(5, name, concat(Uint8Array.from(le(b.length, 4)), Uint8Array.of(st), b));
    }
    if (hasOnly(v, "$regularExpression") && isObj(v.$regularExpression)) {
      const r = v.$regularExpression;
      return elem(
        11,
        name,
        concat(
          cstring(String(r.pattern ?? "")),
          cstring(
            String(r.options ?? "")
              .split("")
              .sort()
              .join(""),
          ),
        ),
      );
    }
    if (hasOnly(v, "$timestamp") && isObj(v.$timestamp)) {
      const t = Number(v.$timestamp.t);
      const i = Number(v.$timestamp.i);
      if (!(Number.isInteger(t) && Number.isInteger(i) && t >= 0 && i >= 0 && t < 2 ** 32 && i < 2 ** 32))
        return fail("BSON_TS", E_ENC, { detail: "$timestamp t and i must be uint32" });
      return elem(17, name, Uint8Array.from([...le(i, 4), ...le(t, 4)]));
    }
    if (hasOnly(v, "$numberLong") && typeof v.$numberLong === "string") return elem(18, name, int64(v.$numberLong, "$numberLong"));
    if (hasOnly(v, "$numberInt") && typeof v.$numberInt === "string") {
      const n = Number(v.$numberInt);
      if (!Number.isInteger(n) || n < -(2 ** 31) || n >= 2 ** 31)
        return fail("BSON_RANGE", E_ENC, { detail: "$numberInt does not fit in 32 bits" });
      return elem(16, name, Uint8Array.from(le(n, 4)));
    }
    if (hasOnly(v, "$numberDouble") && typeof v.$numberDouble === "string") {
      const n = { NaN: NaN, Infinity: Infinity, "-Infinity": -Infinity }[v.$numberDouble] ?? Number(v.$numberDouble);
      if (Number.isNaN(n) && v.$numberDouble !== "NaN") return fail("BSON_NUMBER", E_ENC, { detail: "$numberDouble is not a number" });
      return elem(1, name, f64(n));
    }
    if (hasOnly(v, "$decimal128") && typeof v.$decimal128 === "string") {
      const b = fromHex(v.$decimal128);
      if (b.length !== 16) return fail("BSON_DEC", E_ENC, { detail: "$decimal128 must be 32 hex digits (raw bytes, no decimal parsing)" });
      return elem(19, name, b);
    }
    if (hasOnly(v, "$minKey")) return elem(255, name, new Uint8Array());
    if (hasOnly(v, "$maxKey")) return elem(127, name, new Uint8Array());
    if (hasOnly(v, "$undefined")) return elem(6, name, new Uint8Array());
    if (hasOnly(v, "$symbol") && typeof v.$symbol === "string") return elem(14, name, bstring(v.$symbol));
    if (hasOnly(v, "$code") && typeof v.$code === "string") return elem(13, name, bstring(v.$code));
    if (k.length === 2 && hasOnly(v, "$code", "$scope") && typeof v.$code === "string" && isObj(v.$scope)) {
      const body = concat(bstring(v.$code), docOf(v.$scope, d + 1));
      return elem(15, name, concat(Uint8Array.from(le(body.length + 4, 4)), body));
    }
    return elem(3, name, docOf(v, d));
  };
  return docOf(value as { [k: string]: JsonVal }, 0);
}
