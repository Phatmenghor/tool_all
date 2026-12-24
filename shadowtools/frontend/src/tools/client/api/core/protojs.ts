/* Schema-driven protobuf encoding/decoding with protobufjs (lazy dynamic import) plus the schema-less raw decoder
 * (`protoc --decode_raw` style), input/output byte formats and hard caps for hostile data. */
import { fail, type Pair } from "./spec";
import { fromHex, toHex } from "./rt-codecs";
import { parseProto, indexSymbols, ProtoSyntaxError } from "./protoparse";

export const MAX_BYTES = 1_000_000;
export const MAX_DEPTH_JSON = 64;

/* ------------------------------------------------------------------ bytes <-> text */

export type ByteFormat = "auto" | "hex" | "base64";
export function bytesFromText(text: string, fmt: ByteFormat = "auto"): Uint8Array {
  const t = text.trim();
  if (!t) fail("MISSING_INPUT", ["Enter the bytes first.", "សូមបញ្ចូល byte ជាមុនសិន។"]);
  const cleaned = t.replace(/0x|[\s:,_-]/gi, "");
  // auto: text made only of hex digits (and separators) with whole bytes is hex; anything else is base64 / base64url
  const useHex =
    fmt === "hex" || (fmt === "auto" && /^(0x)?[0-9a-fA-F\s:,_-]+$/.test(t) && cleaned.length % 2 === 0 && /^[0-9a-fA-F]*$/.test(cleaned));
  try {
    if (useHex) return fromHex(t);
    const b64 = t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) throw new Error("not base64");
    const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "="));
    if (bin.length > MAX_BYTES) throw new Error("too many bytes");
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch (e) {
    return fail("INVALID_BYTES", ["Cannot read the bytes as {fmt}: {d}.", "មិនអាចអាន byte ជា {fmt}៖ {d}។"], {
      fmt: useHex ? "hex" : "base64",
      d: (e as Error).message,
    });
  }
}
export function bytesToText(b: Uint8Array, fmt: "hex" | "base64"): string {
  if (fmt === "hex") return toHex(b);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* ------------------------------------------------------------------ protobufjs wrapper */

const WELL_KNOWN: Record<string, string> = {
  "google/protobuf/timestamp.proto":
    'syntax = "proto3"; package google.protobuf; message Timestamp { int64 seconds = 1; int32 nanos = 2; }',
  "google/protobuf/duration.proto": 'syntax = "proto3"; package google.protobuf; message Duration { int64 seconds = 1; int32 nanos = 2; }',
  "google/protobuf/empty.proto": 'syntax = "proto3"; package google.protobuf; message Empty {}',
  "google/protobuf/any.proto": 'syntax = "proto3"; package google.protobuf; message Any { string type_url = 1; bytes value = 2; }',
  "google/protobuf/field_mask.proto": 'syntax = "proto3"; package google.protobuf; message FieldMask { repeated string paths = 1; }',
  "google/protobuf/wrappers.proto":
    'syntax = "proto3"; package google.protobuf; message DoubleValue { double value = 1; } message FloatValue { float value = 1; } message Int64Value { int64 value = 1; } message UInt64Value { uint64 value = 1; } message Int32Value { int32 value = 1; } message UInt32Value { uint32 value = 1; } message BoolValue { bool value = 1; } message StringValue { string value = 1; } message BytesValue { bytes value = 1; }',
  "google/protobuf/struct.proto":
    'syntax = "proto3"; package google.protobuf; message Struct { map<string, Value> fields = 1; } message Value { oneof kind { NullValue null_value = 1; double number_value = 2; string string_value = 3; bool bool_value = 4; Struct struct_value = 5; ListValue list_value = 6; } } enum NullValue { NULL_VALUE = 0; } message ListValue { repeated Value values = 1; }',
};

type PB = typeof import("protobufjs");
interface PbType {
  name: string;
  fullName: string;
  fields: Record<string, PbField>;
  fieldsArray: PbField[];
  verify(o: object): string | null;
  fromObject(o: object): object;
  encode(m: object): { finish(): Uint8Array };
  decode(b: Uint8Array): object;
  toObject(m: object, o: object): Record<string, unknown>;
}
interface PbField {
  name: string;
  resolvedType: unknown;
  repeated: boolean;
  map: boolean;
  type: string;
}
export interface Loaded {
  pb: PB;
  type: PbType;
  messageName: string;
  all: string[];
}

const CACHE = new Map<string, Promise<Loaded>>();
let pbPromise: Promise<PB> | undefined;
const loadPb = (): Promise<PB> => (pbPromise ??= import("protobufjs").then((m) => ((m as unknown as { default?: PB }).default ?? m) as PB));

/** Parses a schema with protobufjs and returns the requested message type (default: the first top-level message). */
export async function loadSchema(schema: string, messageName = ""): Promise<Loaded> {
  const key = schema + "\u0000" + messageName;
  const cached = CACHE.get(key);
  if (cached) return cached;
  const p = (async (): Promise<Loaded> => {
    const pb = await loadPb();
    if (schema.length > 1_000_000) fail("TOO_LARGE", ["The schema is too large.", "schema ធំពេក។"]);
    let ast;
    try {
      ast = parseProto(schema);
    } catch (e) {
      if (e instanceof ProtoSyntaxError)
        return fail("PROTO_SYNTAX", ["Schema error at line {l}, column {c}: {m}.", "កំហុស schema នៅបន្ទាត់ {l} ជួរឈរ {c}៖ {m}។"], {
          l: e.line,
          c: e.col,
          m: e.message,
        });
      throw e;
    }
    const root = new pb.Root();
    for (const im of ast.imports) {
      const wk = WELL_KNOWN[im.path];
      if (wk) pb.parse(wk, root, { keepCase: false });
      else if (!/^google\/protobuf\//.test(im.path))
        fail(
          "IMPORT_UNAVAILABLE",
          [
            'The schema imports "{p}", which a browser tool cannot load. Paste its content into the schema (before or after) and remove the import line.',
            'schema នាំចូល "{p}" ដែលឧបករណ៍ក្នុងកម្មវិធីរុករកមិនអាចផ្ទុកបាន។ បិទភ្ជាប់ខ្លឹមសាររបស់វាចូលក្នុង schema ហើយលុបបន្ទាត់ import។',
          ],
          { p: im.path },
        );
    }
    try {
      pb.parse(schema, root, { keepCase: false });
      root.resolveAll();
    } catch (e) {
      return fail("PROTO_SYNTAX", ["The schema cannot be compiled: {m}.", "មិនអាចចងក្រង schema បាន៖ {m}។"], { m: (e as Error).message });
    }
    const idx = indexSymbols(ast);
    const all = [...idx.msgs.keys()];
    if (!all.length) fail("NO_MESSAGE", ["The schema contains no message.", "schema គ្មានសារទេ។"]);
    const want = messageName.trim() || all[0];
    const full = all.find((n) => n === want) ?? all.find((n) => n.split(".").pop() === want || n.endsWith("." + want)) ?? "";
    if (!full)
      return fail("NO_MESSAGE", ['Message "{n}" is not in the schema. Available: {a}.', 'សារ "{n}" មិនមាននៅក្នុង schema ទេ។ មាន៖ {a}។'], {
        n: want,
        a: all.slice(0, 15).join(", "),
      });
    const type = root.lookupType(full) as unknown as PbType;
    return { pb, type, messageName: full, all };
  })();
  CACHE.set(key, p);
  if (CACHE.size > 20) CACHE.delete(CACHE.keys().next().value as string);
  p.catch(() => CACHE.delete(key));
  return p;
}

const camel = (s: string): string => s.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
const snakeCase = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/** Accepts snake_case and camelCase keys (proto JSON mapping allows both) and rewrites them to protobufjs field names. */
function normalizeKeys(v: unknown, type: PbType, depth: number): unknown {
  if (depth > MAX_DEPTH_JSON)
    fail("TOO_DEEP", ["The JSON is nested deeper than {n} levels.", "JSON ជ្រៅជាង {n} កម្រិត។"], { n: MAX_DEPTH_JSON });
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const out: Record<string, unknown> = {};
  const by = new Map<string, PbField>();
  for (const f of type.fieldsArray) {
    by.set(f.name, f);
    by.set(snakeCase(f.name), f);
  }
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const f = by.get(k) ?? by.get(camel(k));
    if (!f) {
      out[k] = val;
      continue;
    }
    const rt = f.resolvedType as { fieldsArray?: unknown; values?: Record<string, number> } | null;
    const sub = rt && "fieldsArray" in rt ? (rt as unknown as PbType) : null;
    const enumMap = rt && !sub && rt.values ? rt.values : null;
    const mapEnum = (x: unknown): unknown =>
      enumMap && typeof x === "string" && Object.prototype.hasOwnProperty.call(enumMap, x) ? enumMap[x] : x;
    if (f.map) {
      const mapVal = (f as unknown as { resolvedType: unknown }).resolvedType;
      if (sub && val && typeof val === "object")
        out[f.name] = Object.fromEntries(Object.entries(val as object).map(([mk, mv]) => [mk, normalizeKeys(mv, sub, depth + 1)]));
      else if (enumMap && val && typeof val === "object")
        out[f.name] = Object.fromEntries(Object.entries(val as object).map(([mk, mv]) => [mk, mapEnum(mv)]));
      else out[f.name] = val;
      void mapVal;
    } else if (sub && Array.isArray(val)) out[f.name] = val.map((x) => normalizeKeys(x, sub, depth + 1));
    else if (sub) out[f.name] = normalizeKeys(val, sub, depth + 1);
    else if (enumMap && Array.isArray(val)) out[f.name] = val.map(mapEnum);
    else if (enumMap) out[f.name] = mapEnum(val);
    else out[f.name] = val;
  }
  return out;
}

export async function jsonToBytes(schema: string, messageName: string, json: unknown): Promise<{ bytes: Uint8Array; message: string }> {
  const { type, messageName: name } = await loadSchema(schema, messageName);
  try {
    const obj = normalizeKeys(json, type, 0) as object;
    const err = type.verify(obj);
    if (err) fail("PROTO_VERIFY", ["The JSON does not match {m}: {e}.", "JSON មិនត្រូវនឹង {m}៖ {e}។"], { m: name, e: err });
    const msg = type.fromObject(obj);
    return { bytes: type.encode(msg).finish(), message: name };
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    if (e instanceof RangeError) return fail("PROTO_DEEP", ["The data is nested too deeply to encode.", "ទិន្នន័យជ្រៅពេកមិនអាចអ៊ិនកូដបាន។"]);
    if ((e as { code?: string }).code) throw e;
    return fail("PROTO_ENCODE", ["Cannot encode: {e}.", "មិនអាចអ៊ិនកូដ៖ {e}។"], { e: (e as Error).message });
  }
}

export async function bytesToJson(
  schema: string,
  messageName: string,
  bytes: Uint8Array,
  o: { defaults?: boolean } = {},
): Promise<{ json: unknown; message: string }> {
  if (bytes.length > MAX_BYTES) fail("TOO_LARGE", ["At most {n} bytes.", "អតិបរមា {n} byte។"], { n: MAX_BYTES });
  const { type, messageName: name } = await loadSchema(schema, messageName);
  try {
    const m = type.decode(bytes);
    const json = type.toObject(m, {
      longs: String,
      enums: String,
      bytes: String,
      defaults: !!o.defaults,
      arrays: !!o.defaults,
      objects: !!o.defaults,
      oneofs: true,
    });
    return { json, message: name };
  } catch (e) {
    const msg = (e as Error).message;
    if (e instanceof RangeError || /index out of range|premature EOF|invalid wire type|illegal buffer|max depth/i.test(msg))
      return fail(
        "PROTO_DECODE",
        [
          "The bytes are not a valid {m}: {e} (truncated data, a wrong schema, or a wrong wire type).",
          "byte មិនមែនជា {m} ត្រឹមត្រូវទេ៖ {e} (ទិន្នន័យខ្វះ schema ខុស ឬប្រភេទ wire ខុស)។",
        ],
        { m: name, e: msg },
      );
    return fail("PROTO_DECODE", ["Cannot decode: {e}.", "មិនអាចឌីកូដ៖ {e}។"], { e: msg });
  }
}

/* ------------------------------------------------------------------ gRPC-Web framing helpers live in core/grpc.ts; shared error pair */
export const NEED_SCHEMA: Pair = [
  "Give a .proto schema (and the message name) so the JSON can be converted.",
  "សូមផ្តល់ schema .proto (និងឈ្មោះសារ) ដើម្បីបំលែង JSON។",
];
