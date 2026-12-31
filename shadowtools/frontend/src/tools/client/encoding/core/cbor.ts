/* CBOR (RFC 8949): decoder with indefinite lengths, tags, half floats and diagnostic notation, plus a preferred-serialization encoder. */
import { decodeBase, encodeBase } from "./base-codecs";
import { toHex, utf8, utf8Strict, LIMITS, concat, fromHex } from "./bytes";
import { fail, type Pair } from "./errors";
import { F64, hasOnly, isObj, type JsonVal } from "./values";

const E_BAD: Pair = ["Invalid CBOR at byte {pos}: {detail}.", "CBOR មិនត្រឹមត្រូវនៅបៃ {pos}៖ {detail}។"];
const E_ENC: Pair = ["Cannot encode as CBOR: {detail}.", "មិនអាចអ៊ិនកូដជា CBOR បានទេ៖ {detail}។"];
const MAX_DEPTH = 64;
const MAX_ITEMS = 1_000_000;

/** Decoded item that remembers how it was written, so diagnostic notation can show indefinite lengths and tags. */
export type CNode =
  | { k: "int"; v: bigint }
  | { k: "bytes"; v: Uint8Array; chunks?: Uint8Array[] }
  | { k: "text"; v: string; chunks?: string[] }
  | { k: "array"; v: CNode[]; indef: boolean }
  | { k: "map"; v: [CNode, CNode][]; indef: boolean }
  | { k: "tag"; tag: bigint; v: CNode }
  | { k: "float"; v: number }
  | { k: "simple"; v: number };

export const TAG_NAMES: Record<string, string> = {
  "0": "date/time string",
  "1": "epoch date/time",
  "2": "positive bignum",
  "3": "negative bignum",
  "4": "decimal fraction",
  "5": "bigfloat",
  "21": "expected base64url",
  "22": "expected base64",
  "23": "expected base16",
  "24": "embedded CBOR",
  "32": "URI",
  "33": "base64url text",
  "34": "base64 text",
  "35": "regular expression",
  "36": "MIME message",
  "55799": "self-described CBOR",
};

function half(h: number): number {
  const e = (h >> 10) & 31;
  const f = h & 1023;
  const s = h & 0x8000 ? -1 : 1;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

export function decodeCbor(data: Uint8Array): { node: CNode; used: number; items: number; tags: string[] } {
  let p = 0;
  let items = 0;
  const tags = new Set<string>();
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const bad = (detail: string): never => fail("BAD_CBOR", E_BAD, { pos: p, detail });
  const need = (n: number) => {
    if (n > data.length - p) bad(`needs ${n} more bytes but only ${data.length - p} remain`);
  };
  const arg = (ai: number): bigint => {
    if (ai < 24) return BigInt(ai);
    const w = ai === 24 ? 1 : ai === 25 ? 2 : ai === 26 ? 4 : ai === 27 ? 8 : 0;
    if (!w) return bad(`reserved additional information ${ai}`);
    need(w);
    let v = 0n;
    for (let i = 0; i < w; i++) v = (v << 8n) | BigInt(data[p++]);
    return v;
  };
  const len = (a: bigint): number => {
    if (a > BigInt(data.length - p)) bad(`declared length ${a} exceeds the remaining ${data.length - p} bytes`);
    return Number(a);
  };
  const item = (d: number): CNode => {
    if (d > MAX_DEPTH) bad(`nesting deeper than ${MAX_DEPTH}`);
    if (++items > MAX_ITEMS) bad("too many items");
    need(1);
    const ib = data[p++];
    const mt = ib >> 5;
    const ai = ib & 31;
    if (mt === 7) {
      if (ai < 24) return { k: "simple", v: ai };
      if (ai === 24) {
        need(1);
        const s = data[p++];
        if (s < 32) bad(`simple value ${s} must not use the two-byte form`);
        return { k: "simple", v: s };
      }
      if (ai === 25) {
        need(2);
        p += 2;
        return { k: "float", v: half(dv.getUint16(p - 2)) };
      }
      if (ai === 26) {
        need(4);
        p += 4;
        return { k: "float", v: dv.getFloat32(p - 4) };
      }
      if (ai === 27) {
        need(8);
        p += 8;
        return { k: "float", v: dv.getFloat64(p - 8) };
      }
      return bad(ai === 31 ? "unexpected break code" : `reserved simple value encoding ${ai}`);
    }
    if (ai === 31) {
      if (mt === 2 || mt === 3) {
        const chunks: (Uint8Array | string)[] = [];
        for (;;) {
          need(1);
          if (data[p] === 0xff) {
            p++;
            break;
          }
          const c = item(d + 1);
          if (c.k !== (mt === 2 ? "bytes" : "text") || (c as { chunks?: unknown }).chunks)
            bad("indefinite string chunks must be definite strings of the same type");
          chunks.push((c as { v: Uint8Array | string }).v);
        }
        if (mt === 2) return { k: "bytes", v: concat(...(chunks as Uint8Array[])), chunks: chunks as Uint8Array[] };
        return { k: "text", v: (chunks as string[]).join(""), chunks: chunks as string[] };
      }
      if (mt === 4) {
        const v: CNode[] = [];
        for (;;) {
          need(1);
          if (data[p] === 0xff) {
            p++;
            break;
          }
          v.push(item(d + 1));
        }
        return { k: "array", v, indef: true };
      }
      if (mt === 5) {
        const v: [CNode, CNode][] = [];
        for (;;) {
          need(1);
          if (data[p] === 0xff) {
            p++;
            break;
          }
          const key = item(d + 1);
          need(1);
          if (data[p] === 0xff) bad("map has a key without a value");
          v.push([key, item(d + 1)]);
        }
        return { k: "map", v, indef: true };
      }
      return bad("indefinite length is not allowed for this type");
    }
    const a = arg(ai);
    switch (mt) {
      case 0:
        return { k: "int", v: a };
      case 1:
        return { k: "int", v: -1n - a };
      case 2: {
        const n = len(a);
        p += n;
        return { k: "bytes", v: data.subarray(p - n, p) };
      }
      case 3: {
        const n = len(a);
        p += n;
        try {
          return { k: "text", v: utf8Strict(data.subarray(p - n, p)) };
        } catch {
          return bad("text string is not valid UTF-8");
        }
      }
      case 4: {
        const n = len(a);
        const v: CNode[] = [];
        for (let i = 0; i < n; i++) v.push(item(d + 1));
        return { k: "array", v, indef: false };
      }
      case 5: {
        const n = len(a);
        const v: [CNode, CNode][] = [];
        for (let i = 0; i < n; i++) v.push([item(d + 1), item(d + 1)]);
        return { k: "map", v, indef: false };
      }
      default: {
        tags.add(a.toString());
        return { k: "tag", tag: a, v: item(d + 1) };
      }
    }
  };
  const node = item(0);
  return { node, used: p, items, tags: [...tags].map((t) => (TAG_NAMES[t] ? `${t} (${TAG_NAMES[t]})` : t)) };
}

const small = (n: bigint) => (n >= BigInt(Number.MIN_SAFE_INTEGER) && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n);

/** Converts a decoded item to JSON-like data (`$binary`, `$tag`, `$simple`, `$undefined`, `$map`, `$float` markers). */
export function cborToJson(n: CNode): JsonVal {
  switch (n.k) {
    case "int":
      return small(n.v);
    case "bytes":
      return { $binary: encodeBase("base64", n.v) };
    case "text":
      return n.v;
    case "array":
      return n.v.map(cborToJson);
    case "map": {
      if (n.v.every(([k]) => k.k === "text") && new Set(n.v.map(([k]) => (k as { v: string }).v)).size === n.v.length) {
        const o: { [k: string]: JsonVal } = Object.create(null);
        for (const [k, v] of n.v) o[(k as { v: string }).v] = cborToJson(v);
        return o;
      }
      return { $map: n.v.map(([k, v]) => [cborToJson(k), cborToJson(v)]) };
    }
    case "tag": {
      if ((n.tag === 2n || n.tag === 3n) && n.v.k === "bytes") {
        const v = BigInt(`0x${toHex(n.v.v) || "0"}`);
        return small(n.tag === 2n ? v : -1n - v);
      }
      if (n.tag === 55799n) return cborToJson(n.v);
      return { $tag: small(n.tag), $value: cborToJson(n.v) };
    }
    case "float":
      if (!Number.isFinite(n.v)) return { $float: String(n.v) };
      return Number.isInteger(n.v) ? new F64(n.v) : n.v;
    case "simple":
      if (n.v === 20) return false;
      if (n.v === 21) return true;
      if (n.v === 22) return null;
      if (n.v === 23) return { $undefined: true };
      return { $simple: n.v };
  }
}

const fmtFloat = (v: number): string => {
  if (Number.isNaN(v)) return "NaN";
  if (!Number.isFinite(v)) return v > 0 ? "Infinity" : "-Infinity";
  if (Object.is(v, -0)) return "-0.0";
  let s = String(v);
  if (/e/.test(s)) {
    s = s.replace(/^(-?\d+)e/, "$1.0e");
    return s;
  }
  return /\./.test(s) ? s : `${s}.0`;
};

const diagStr = (s: string): string =>
  JSON.stringify(s).replace(/[\u007f-\u009f\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** Diagnostic notation (RFC 8949 section 8). */
export function cborDiag(n: CNode): string {
  switch (n.k) {
    case "int":
      return n.v.toString();
    case "bytes":
      return n.chunks ? `(_ ${n.chunks.map((c) => `h'${toHex(c)}'`).join(", ")})` : `h'${toHex(n.v)}'`;
    case "text":
      return n.chunks ? `(_ ${n.chunks.map(diagStr).join(", ")})` : diagStr(n.v);
    case "array":
      return `[${n.indef ? "_ " : ""}${n.v.map(cborDiag).join(", ")}]`;
    case "map":
      return `{${n.indef ? "_ " : ""}${n.v.map(([k, v]) => `${cborDiag(k)}: ${cborDiag(v)}`).join(", ")}}`;
    case "tag":
      return `${n.tag}(${cborDiag(n.v)})`;
    case "float":
      return fmtFloat(n.v);
    case "simple":
      return ({ 20: "false", 21: "true", 22: "null", 23: "undefined" } as Record<number, string>)[n.v] ?? `simple(${n.v})`;
  }
}

// ---- encode ----------------------------------------------------------------------------------------------------------
function head(out: number[], mt: number, v: bigint): void {
  const m = mt << 5;
  const put = (w: number, ai: number) => {
    out.push(m | ai);
    for (let i = w - 1; i >= 0; i--) out.push(Number((v >> BigInt(8 * i)) & 255n));
  };
  if (v < 24n) out.push(m | Number(v));
  else if (v < 256n) put(1, 24);
  else if (v < 65536n) put(2, 25);
  else if (v < 4294967296n) put(4, 26);
  else if (v < 1n << 64n) put(8, 27);
  else fail("CBOR_RANGE", E_ENC, { detail: "value does not fit in 64 bits" });
}

function floatBytes(v: number): number[] {
  if (Number.isNaN(v)) return [0xf9, 0x7e, 0x00];
  const h = toHalf(v);
  if (h !== null) return [0xf9, h >> 8, h & 255];
  const f32 = new DataView(new ArrayBuffer(4));
  f32.setFloat32(0, v);
  if (f32.getFloat32(0) === v) return [0xfa, ...Array.from({ length: 4 }, (_, i) => f32.getUint8(i))];
  const f64 = new DataView(new ArrayBuffer(8));
  f64.setFloat64(0, v);
  return [0xfb, ...Array.from({ length: 8 }, (_, i) => f64.getUint8(i))];
}

/** Half-precision bits when the value is exactly representable, else null. */
function toHalf(v: number): number | null {
  const sign = v < 0 || Object.is(v, -0) ? 0x8000 : 0;
  const a = Math.abs(v);
  if (a === Infinity) return sign | 0x7c00;
  if (a === 0) return sign;
  if (a > 65504) return null;
  let h: number;
  if (a >= 2 ** -14) {
    let e = Math.floor(Math.log2(a));
    if (2 ** e > a) e--;
    if (2 ** (e + 1) <= a) e++;
    const frac = (a / 2 ** e - 1) * 1024;
    if (!Number.isInteger(frac)) return null;
    h = ((e + 15) << 10) | frac;
  } else {
    const f = a / 2 ** -24;
    if (!Number.isInteger(f)) return null;
    h = f;
  }
  return half(sign | h) === v ? sign | h : null;
}

export function encodeCbor(value: JsonVal): Uint8Array {
  const out: number[] = [];
  const bytes = (mt: number, b: Uint8Array) => {
    head(out, mt, BigInt(b.length));
    for (const x of b) out.push(x);
    if (out.length > LIMITS.outputBytes) fail("OUTPUT_TOO_LARGE", E_ENC, { detail: "the result is larger than 32 MiB" });
  };
  const intv = (v: bigint) => {
    if (v >= 0n && v < 1n << 64n) return head(out, 0, v);
    if (v < 0n && -1n - v < 1n << 64n) return head(out, 1, -1n - v);
    const mag = v >= 0n ? v : -1n - v;
    let hx = mag.toString(16);
    if (hx.length % 2) hx = `0${hx}`;
    head(out, 6, v >= 0n ? 2n : 3n);
    bytes(2, fromHex(hx));
  };
  const walk = (v: JsonVal, d: number) => {
    if (d > MAX_DEPTH) fail("CBOR_DEPTH", E_ENC, { detail: `nesting deeper than ${MAX_DEPTH}` });
    if (v === null) return out.push(0xf6);
    if (typeof v === "boolean") return out.push(v ? 0xf5 : 0xf4);
    if (typeof v === "bigint") return intv(v);
    if (typeof v === "number") return Number.isInteger(v) ? intv(BigInt(v)) : void out.push(...floatBytes(v));
    if (v instanceof F64) return void out.push(...floatBytes(v.v));
    if (typeof v === "string") return bytes(3, utf8(v));
    if (Array.isArray(v)) {
      head(out, 4, BigInt(v.length));
      return v.forEach((x) => walk(x, d + 1));
    }
    if (!isObj(v)) return fail("CBOR_TYPE", E_ENC, { detail: "unsupported value" });
    if (hasOnly(v, "$binary") && typeof v.$binary === "string") return bytes(2, decodeBase("base64", v.$binary, { strict: false }));
    if (hasOnly(v, "$undefined")) return out.push(0xf7);
    if (hasOnly(v, "$simple") && typeof v.$simple === "number") {
      const s = v.$simple;
      if (!Number.isInteger(s) || s < 0 || s > 255 || (s >= 20 && s <= 31))
        return fail("CBOR_SIMPLE", E_ENC, { detail: "simple value must be 0-19 or 32-255" });
      return void (s < 24 ? out.push(0xe0 | s) : out.push(0xf8, s));
    }
    if (hasOnly(v, "$float") && typeof v.$float === "string") {
      const n = { NaN: NaN, Infinity: Infinity, "-Infinity": -Infinity }[v.$float];
      if (n === undefined) return fail("CBOR_FLOAT", E_ENC, { detail: '$float must be "NaN", "Infinity" or "-Infinity"' });
      return void out.push(...floatBytes(n));
    }
    if (hasOnly(v, "$tag", "$value") && (typeof v.$tag === "number" || typeof v.$tag === "bigint")) {
      head(out, 6, BigInt(v.$tag));
      return walk(v.$value, d + 1);
    }
    const pairs: [JsonVal, JsonVal][] = hasOnly(v, "$map") && Array.isArray(v.$map) ? (v.$map as [JsonVal, JsonVal][]) : Object.entries(v);
    head(out, 5, BigInt(pairs.length));
    for (const [k, x] of pairs) {
      walk(k, d + 1);
      walk(x, d + 1);
    }
  };
  walk(value, 0);
  return Uint8Array.from(out);
}
