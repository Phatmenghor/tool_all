/* Protocol Buffers: schema-less wire decoding (with honest interpretation hints) and a schema-based encoder for a small .proto subset. */
import { decodeBase } from "./base-codecs";
import { toHex, utf8, LIMITS, fromHex } from "./bytes";
import { fail, type Pair } from "./errors";
import { F64, isObj, type JsonVal } from "./values";

const E_BAD: Pair = ["Invalid Protocol Buffers data at byte {pos}: {detail}.", "ទិន្នន័យ Protocol Buffers មិនត្រឹមត្រូវនៅបៃ {pos}៖ {detail}។"];
const E_SCHEMA: Pair = ["Schema problem: {detail}.", "បញ្ហាស្កីម៖ {detail}។"];
const E_VALUE: Pair = ["Cannot encode field {field}: {detail}.", "មិនអាចអ៊ិនកូដវាល {field}៖ {detail}។"];
const MAX_DEPTH = 24;

export interface WireField {
  field: number;
  wire: number;
  wireName: string;
  offset: number;
  value: string | bigint;
  note?: string;
  interpretations?: string[];
  nested?: WireField[];
}

const WIRE = ["varint", "fixed64", "length-delimited", "start-group", "end-group", "fixed32"];

function readVarint(data: Uint8Array, p: number, bad: (pos: number, d: string) => never): [bigint, number] {
  let v = 0n;
  let shift = 0n;
  for (let i = 0; i < 10; i++) {
    if (p >= data.length) bad(p, "truncated varint");
    const b = data[p++];
    v |= BigInt(b & 0x7f) << shift;
    if (!(b & 0x80)) return [BigInt.asUintN(64, v), p];
    shift += 7n;
  }
  return bad(p, "varint longer than 10 bytes");
}

const zig = (v: bigint): bigint => (v >> 1n) ^ -(v & 1n);
const printableText = (b: Uint8Array): string | null => {
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(b);
    return s.length && /^[\P{C}\n\r\t]*$/u.test(s) ? s : null;
  } catch {
    return null;
  }
};

export function decodeWire(data: Uint8Array, depth = 0, base = 0): WireField[] {
  const bad = (pos: number, detail: string): never => fail("BAD_PROTOBUF", E_BAD, { pos: base + pos, detail });
  const out: WireField[] = [];
  let p = 0;
  while (p < data.length) {
    const start = p;
    const [key, np] = readVarint(data, p, bad);
    p = np;
    const field = Number(key >> 3n);
    const wire = Number(key & 7n);
    if (field < 1 || key >> 3n > 536870911n) bad(start, `field number ${key >> 3n} is out of range 1 to 536870911`);
    if (wire > 5 || wire === 4) bad(start, `unsupported wire type ${wire}`);
    const f: WireField = { field, wire, wireName: WIRE[wire], offset: base + start, value: "" };
    if (wire === 0) {
      const [v, q] = readVarint(data, p, bad);
      p = q;
      f.value = v;
      f.interpretations = [
        `uint64 ${v}`,
        `int64 ${BigInt.asIntN(64, v)}`,
        `sint64 (zigzag) ${zig(v)}`,
        ...(v <= 1n ? [`bool ${v === 1n}`] : []),
      ];
    } else if (wire === 1 || wire === 5) {
      const n = wire === 1 ? 8 : 4;
      if (p + n > data.length) bad(p, `truncated fixed${n * 8} value`);
      const dv = new DataView(data.buffer, data.byteOffset + p, n);
      f.value = wire === 1 ? dv.getBigUint64(0, true) : BigInt(dv.getUint32(0, true));
      f.interpretations =
        wire === 1
          ? [`fixed64 ${dv.getBigUint64(0, true)}`, `sfixed64 ${dv.getBigInt64(0, true)}`, `double ${dv.getFloat64(0, true)}`]
          : [`fixed32 ${dv.getUint32(0, true)}`, `sfixed32 ${dv.getInt32(0, true)}`, `float ${dv.getFloat32(0, true)}`];
      p += n;
    } else if (wire === 2) {
      const [len, q] = readVarint(data, p, bad);
      p = q;
      if (len > BigInt(data.length - p)) bad(p, `length ${len} exceeds the remaining ${data.length - p} bytes`);
      const body = data.subarray(p, p + Number(len));
      const bodyAt = p;
      p += Number(len);
      describeLen(f, body, depth, base + bodyAt);
    } else {
      bad(start, "groups (wire types 3 and 4) are deprecated and not decoded");
    }
    out.push(f);
    if (out.length > 200_000) bad(p, "too many fields");
  }
  return out;
}

/** A length-delimited value is a string, a nested message, packed numbers or raw bytes: list what fits and say it is a guess. */
function describeLen(f: WireField, body: Uint8Array, depth: number, base: number): void {
  const hints: string[] = [];
  const text = printableText(body);
  let nested: WireField[] | null = null;
  if (body.length && depth < MAX_DEPTH) {
    try {
      nested = decodeWire(body, depth + 1, base);
    } catch {
      nested = null;
    }
  }
  if (text !== null) hints.push(`string "${text.length > 80 ? `${text.slice(0, 80)}…` : text}"`);
  if (nested) hints.push(`embedded message (${nested.length} fields)`);
  const packed = packedVarints(body);
  if (packed) hints.push(`packed varints [${packed.slice(0, 20).join(", ")}${packed.length > 20 ? ", …" : ""}]`);
  if (body.length && body.length % 4 === 0) hints.push(`maybe packed fixed32/float (${body.length / 4} values)`);
  if (body.length && body.length % 8 === 0) hints.push(`maybe packed fixed64/double (${body.length / 8} values)`);
  hints.push(`bytes ${toHex(body.subarray(0, 32), " ")}${body.length > 32 ? " …" : ""}`);
  f.interpretations = hints;
  f.note = hints.length > 2 ? "ambiguous: the wire format does not say which interpretation is real, a schema is needed" : undefined;
  if (text !== null && !(nested && !/^[ -~]+$/.test(text))) {
    f.value = text;
    if (nested) f.nested = undefined;
  } else if (nested) {
    f.value = `message(${nested.length} fields)`;
    f.nested = nested;
  } else if (packed && body.length > 1) f.value = `[${packed.join(", ")}]`;
  else f.value = `0x${toHex(body)}`;
  if (!body.length) f.value = "(empty: empty string, empty bytes or empty message)";
}

function packedVarints(body: Uint8Array): bigint[] | null {
  if (!body.length || body.length > 4096 || !(body[body.length - 1] < 0x80)) return null;
  const out: bigint[] = [];
  let p = 0;
  try {
    while (p < body.length) {
      const [v, q] = readVarint(body, p, (pos, d) => fail("X", E_BAD, { pos, detail: d }));
      out.push(v);
      p = q;
    }
  } catch {
    return null;
  }
  return out;
}

export const wireJson = (fields: WireField[]): JsonVal =>
  fields.map((f) => {
    const o: { [k: string]: JsonVal } = { field: f.field, wireType: f.wire, wireName: f.wireName, offset: f.offset };
    o.value = typeof f.value === "bigint" ? (f.value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(f.value) : f.value) : f.value;
    if (f.interpretations) o.interpretations = f.interpretations;
    if (f.note) o.note = f.note;
    if (f.nested) o.message = wireJson(f.nested);
    return o;
  });

export function wireText(fields: WireField[], indent = 0): string {
  return fields
    .map((f) => {
      const pad = "  ".repeat(indent);
      const head = `${pad}${f.field}: (${f.wireName}) ${typeof f.value === "bigint" ? f.value : f.nested ? "{" : f.value}`;
      return f.nested ? `${head}\n${wireText(f.nested, indent + 1)}\n${pad}}` : head;
    })
    .join("\n");
}

// ---- schema -----------------------------------------------------------------------------------------------------------
const SCALARS = [
  "int32",
  "int64",
  "uint32",
  "uint64",
  "sint32",
  "sint64",
  "bool",
  "string",
  "bytes",
  "fixed32",
  "fixed64",
  "sfixed32",
  "sfixed64",
  "float",
  "double",
] as const;
type Scalar = (typeof SCALARS)[number];

interface FieldDef {
  name: string;
  num: number;
  type: string;
  repeated: boolean;
}
interface MsgDef {
  name: string;
  fields: FieldDef[];
  messages: Map<string, MsgDef>;
  enums: Map<string, Map<string, number>>;
}

function tokens(src: string): string[] {
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  return clean.match(/"(?:[^"\\]|\\.)*"|[A-Za-z_][\w.]*|-?\d+|[{}=;<>,[\]]/g) ?? [];
}

interface Container {
  messages: Map<string, MsgDef>;
  enums: Map<string, Map<string, number>>;
}

export function parseSchema(src: string): Container {
  const t = tokens(src);
  let i = 0;
  const err = (detail: string): never => fail("BAD_SCHEMA", E_SCHEMA, { detail });
  const expect = (x: string) => {
    if (t[i++] !== x) err(`expected "${x}" near "${t[i - 1] ?? "end"}"`);
  };
  const ident = (): string => {
    const x = t[i++];
    if (!x || !/^[A-Za-z_][\w.]*$/.test(x)) err(`expected a name near "${x ?? "end"}"`);
    return x;
  };
  const enumBody = (): Map<string, number> => {
    const m = new Map<string, number>();
    expect("{");
    while (t[i] !== "}") {
      if (i >= t.length) err("unterminated enum");
      if (t[i] === "option") {
        while (t[i++] !== ";") if (i >= t.length) err("unterminated option");
        continue;
      }
      const name = ident();
      expect("=");
      const n = Number(t[i++]);
      if (!Number.isInteger(n)) err(`enum value of ${name} must be an integer`);
      while (t[i] !== ";") if (i++ >= t.length) err("unterminated enum value");
      i++;
      m.set(name, n);
    }
    i++;
    return m;
  };
  const message = (depth: number): MsgDef => {
    if (depth > 10) err("messages nested too deeply");
    const name = ident();
    const def: MsgDef = { name, fields: [], messages: new Map(), enums: new Map() };
    expect("{");
    while (t[i] !== "}") {
      if (i >= t.length) err(`unterminated message ${name}`);
      const w = t[i];
      if (w === ";") {
        i++;
      } else if (w === "message") {
        i++;
        const m = message(depth + 1);
        def.messages.set(m.name, m);
      } else if (w === "enum") {
        i++;
        const en = ident();
        def.enums.set(en, enumBody());
      } else if (w === "option" || w === "reserved" || w === "extensions") {
        while (t[i++] !== ";") if (i >= t.length) err("unterminated statement");
      } else if (w === "oneof" || w === "map" || w === "group" || w === "extend") {
        err(`"${w}" is not supported by this small schema subset`);
      } else {
        let repeated = false;
        if (w === "repeated" || w === "optional" || w === "required") {
          repeated = w === "repeated";
          i++;
        }
        const type = ident();
        const fname = ident();
        expect("=");
        const num = Number(t[i++]);
        if (!Number.isInteger(num) || num < 1 || num > 536870911 || (num >= 19000 && num <= 19999))
          err(`field number of ${fname} must be 1 to 536870911 (19000-19999 reserved)`);
        if (t[i] === "[") while (t[i++] !== "]") if (i >= t.length) err("unterminated field options");
        expect(";");
        if (def.fields.some((f) => f.num === num || f.name === fname)) err(`duplicate field ${fname} = ${num}`);
        def.fields.push({ name: fname, num, type, repeated });
      }
    }
    i++;
    return def;
  };
  const top = new Map<string, MsgDef>();
  const topEnums = new Map<string, Map<string, number>>();
  while (i < t.length) {
    const w = t[i++];
    if (w === "message") {
      const m = message(0);
      top.set(m.name, m);
    } else if (w === "enum") topEnums.set(ident(), enumBody());
    else if (w === "syntax" || w === "package" || w === "import" || w === "option") {
      while (t[i++] !== ";") if (i >= t.length) err(`unterminated "${w}" statement`);
    } else if (w !== ";") err(`unexpected "${w}"`);
  }
  if (!top.size) err("no message definition found");
  return { messages: top, enums: topEnums };
}

// ---- encoding ---------------------------------------------------------------------------------------------------------
function varint(v: bigint): number[] {
  let x = BigInt.asUintN(64, v);
  const o: number[] = [];
  while (x >= 0x80n) {
    o.push(Number(x & 0x7fn) | 0x80);
    x >>= 7n;
  }
  o.push(Number(x));
  return o;
}
const le = (n: bigint, w: number): number[] => Array.from({ length: w }, (_, i) => Number((n >> BigInt(8 * i)) & 255n));

const RANGES: Partial<Record<Scalar, [bigint, bigint]>> = {
  int32: [-(1n << 31n), (1n << 31n) - 1n],
  sint32: [-(1n << 31n), (1n << 31n) - 1n],
  sfixed32: [-(1n << 31n), (1n << 31n) - 1n],
  uint32: [0n, (1n << 32n) - 1n],
  fixed32: [0n, (1n << 32n) - 1n],
  int64: [-(1n << 63n), (1n << 63n) - 1n],
  sint64: [-(1n << 63n), (1n << 63n) - 1n],
  sfixed64: [-(1n << 63n), (1n << 63n) - 1n],
  uint64: [0n, (1n << 64n) - 1n],
  fixed64: [0n, (1n << 64n) - 1n],
};

function toBig(v: JsonVal, field: string, type: string): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" && Number.isInteger(v)) return BigInt(v);
  if (v instanceof F64 && Number.isInteger(v.v)) return BigInt(v.v);
  if (typeof v === "string" && /^-?\d+$/.test(v.trim())) return BigInt(v.trim());
  return fail("PB_VALUE", E_VALUE, { field, detail: `${type} needs an integer` });
}

export function encodeWithSchema(
  schema: string,
  rootName: string,
  value: JsonVal,
  opts: { packed: boolean; omitDefaults: boolean },
): { bytes: Uint8Array; root: string } {
  const book = parseSchema(schema);
  const msgs = book.messages;
  const root = rootName ? msgs.get(rootName) : msgs.values().next().value;
  if (!root) return fail("BAD_SCHEMA", E_SCHEMA, { detail: `message "${rootName}" not found` });
  let budget = LIMITS.outputBytes;

  const find = (c: Container, parts: string[]): { msg?: MsgDef; en?: Map<string, number> } | undefined => {
    let cur: Container = c;
    for (let k = 0; k < parts.length - 1; k++) {
      const next = cur.messages.get(parts[k]);
      if (!next) return undefined;
      cur = next;
    }
    const name = parts[parts.length - 1];
    const msg = cur.messages.get(name);
    const en = cur.enums.get(name);
    return msg || en ? { msg, en } : undefined;
  };
  const resolve = (scope: MsgDef[], type: string): { msg?: MsgDef; en?: Map<string, number> } => {
    const parts = type.replace(/^\./, "").split(".");
    for (const c of [...scope].reverse()) {
      const r = find(c, parts);
      if (r) return r;
    }
    return find(book, parts) ?? {};
  };

  const encScalar = (type: Scalar, v: JsonVal, field: string): { wire: number; bytes: number[] } => {
    const r = RANGES[type];
    switch (type) {
      case "int32":
      case "int64":
      case "uint32":
      case "uint64": {
        const n = toBig(v, field, type);
        if (n < r![0] || n > r![1]) fail("PB_VALUE", E_VALUE, { field, detail: `${n} is out of range for ${type}` });
        return { wire: 0, bytes: varint(n) };
      }
      case "sint32":
      case "sint64": {
        const n = toBig(v, field, type);
        if (n < r![0] || n > r![1]) fail("PB_VALUE", E_VALUE, { field, detail: `${n} is out of range for ${type}` });
        return { wire: 0, bytes: varint((n << 1n) ^ (n >> 63n)) };
      }
      case "bool":
        if (typeof v !== "boolean") fail("PB_VALUE", E_VALUE, { field, detail: "bool needs true or false" });
        return { wire: 0, bytes: [v ? 1 : 0] };
      case "fixed32":
      case "sfixed32":
      case "fixed64":
      case "sfixed64": {
        const n = toBig(v, field, type);
        if (n < r![0] || n > r![1]) fail("PB_VALUE", E_VALUE, { field, detail: `${n} is out of range for ${type}` });
        const w = type.endsWith("32") ? 4 : 8;
        return { wire: w === 4 ? 5 : 1, bytes: le(BigInt.asUintN(w * 8, n), w) };
      }
      case "float":
      case "double": {
        const n =
          typeof v === "number"
            ? v
            : v instanceof F64
              ? v.v
              : typeof v === "bigint"
                ? Number(v)
                : typeof v === "string" && { NaN, Infinity, "-Infinity": -Infinity }[v] !== undefined
                  ? ({ NaN, Infinity, "-Infinity": -Infinity } as Record<string, number>)[v]
                  : NaN;
        if (Number.isNaN(n) && !(typeof v === "string" && v === "NaN"))
          fail("PB_VALUE", E_VALUE, { field, detail: `${type} needs a number` });
        const dv = new DataView(new ArrayBuffer(8));
        if (type === "float") dv.setFloat32(0, n, true);
        else dv.setFloat64(0, n, true);
        return { wire: type === "float" ? 5 : 1, bytes: Array.from(new Uint8Array(dv.buffer, 0, type === "float" ? 4 : 8)) };
      }
      case "string": {
        if (typeof v !== "string") fail("PB_VALUE", E_VALUE, { field, detail: "string needs text" });
        if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(v as string))
          fail("PB_VALUE", E_VALUE, { field, detail: "text contains a lone surrogate (not valid UTF-8)" });
        const b = utf8(v as string);
        return { wire: 2, bytes: [...varint(BigInt(b.length)), ...b] };
      }
      case "bytes": {
        let b: Uint8Array;
        if (typeof v === "string") b = decodeBase("base64", v, { strict: false });
        else if (isObj(v) && typeof v.$hex === "string") b = fromHex(v.$hex);
        else if (isObj(v) && typeof v.$binary === "string") b = decodeBase("base64", v.$binary, { strict: false });
        else return fail("PB_VALUE", E_VALUE, { field, detail: 'bytes needs a Base64 string or {"$hex": "..."}' });
        return { wire: 2, bytes: [...varint(BigInt(b.length)), ...b] };
      }
    }
  };

  const encMsg = (def: MsgDef, v: JsonVal, scope: MsgDef[], depth: number): number[] => {
    if (depth > MAX_DEPTH) fail("PB_DEPTH", E_VALUE, { field: def.name, detail: "messages nested too deeply" });
    if (!isObj(v)) return fail("PB_VALUE", E_VALUE, { field: def.name, detail: "a message needs a JSON object" });
    for (const k of Object.keys(v))
      if (!def.fields.some((f) => f.name === k)) fail("PB_UNKNOWN", E_VALUE, { field: k, detail: `not a field of ${def.name}` });
    const out: number[] = [];
    const inner = [...scope, def];
    for (const f of [...def.fields].sort((a, b) => a.num - b.num)) {
      const raw = v[f.name];
      if (raw === undefined || raw === null) continue;
      const kind = (SCALARS as readonly string[]).includes(f.type) ? ({ s: f.type as Scalar } as const) : resolve(inner, f.type);
      const one = (x: JsonVal): { wire: number; bytes: number[] } => {
        if ("s" in kind) return encScalar(kind.s, x, f.name);
        if (kind.en) {
          const n = typeof x === "string" ? kind.en.get(x) : typeof x === "number" && [...kind.en.values()].includes(x) ? x : undefined;
          if (n === undefined)
            return fail("PB_VALUE", E_VALUE, { field: f.name, detail: `${JSON.stringify(x)} is not a value of enum ${f.type}` });
          return { wire: 0, bytes: varint(BigInt(n)) };
        }
        if (kind.msg) {
          const b = encMsg(kind.msg, x, inner, depth + 1);
          return { wire: 2, bytes: [...varint(BigInt(b.length)), ...b] };
        }
        return fail("BAD_SCHEMA", E_SCHEMA, { detail: `unknown type "${f.type}" for field ${f.name}` });
      };
      const emit = (wire: number, bytes: number[]) => {
        out.push(...varint(BigInt((f.num << 3) | wire)), ...bytes);
        budget -= bytes.length + 5;
        if (budget < 0) fail("OUTPUT_TOO_LARGE", E_VALUE, { field: f.name, detail: "the result is larger than 32 MiB" });
      };
      if (f.repeated) {
        if (!Array.isArray(raw)) fail("PB_VALUE", E_VALUE, { field: f.name, detail: "repeated fields need a JSON array" });
        const items = (raw as JsonVal[]).map(one);
        const numeric = items.length > 0 && items.every((x) => x.wire !== 2) && !("msg" in kind && kind.msg);
        if (opts.packed && numeric) {
          const body = items.flatMap((x) => x.bytes);
          emit(2, [...varint(BigInt(body.length)), ...body]);
        } else for (const it of items) emit(it.wire, it.bytes);
      } else {
        const it = one(raw);
        const isDefault =
          "s" in kind ? isDefaultScalar(raw) : kind.en ? raw === 0 || raw === [...kind.en.entries()].find(([, n]) => n === 0)?.[0] : false;
        if (opts.omitDefaults && isDefault) continue;
        emit(it.wire, it.bytes);
      }
    }
    return out;
  };
  return { bytes: Uint8Array.from(encMsg(root, value, [], 0)), root: root.name };
}

const isDefaultScalar = (v: JsonVal): boolean => v === 0 || v === false || v === "" || v === 0n || (v instanceof F64 && v.v === 0);
