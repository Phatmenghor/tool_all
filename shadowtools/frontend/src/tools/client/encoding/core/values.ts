/* JSON with exact integers: a small parser that keeps big integers (BigInt) and floats apart, plus a matching writer. */
import { fail, type Pair } from "./errors";

/** A float that happens to be integral (for example `1.0`), so encoders keep it a float. */
export class F64 {
  constructor(readonly v: number) {}
}

const ERR_JSON: Pair = ["Invalid JSON at position {pos}: {detail}.", "JSON មិនត្រឹមត្រូវនៅទីតាំង {pos}៖ {detail}។"];
const MAX_DEPTH = 100;

export type JsonVal = null | boolean | number | bigint | F64 | string | JsonVal[] | { [k: string]: JsonVal };

export function parseJson(text: string): JsonVal {
  let i = 0;
  const err = (detail: string): never => fail("BAD_JSON", ERR_JSON, { pos: i, detail });
  const ws = () => {
    while (i < text.length && " \t\n\r".includes(text[i])) i++;
  };
  const str = (): string => {
    i++;
    let out = "";
    for (;;) {
      if (i >= text.length) err("unterminated string");
      const c = text[i++];
      if (c === '"') return out;
      if (c < " ") err("control character in string");
      if (c !== "\\") {
        out += c;
        continue;
      }
      const e = text[i++];
      const simple: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
      if (e in simple) out += simple[e];
      else if (e === "u") {
        const h = text.slice(i, i + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(h)) err("bad \\u escape");
        out += String.fromCharCode(parseInt(h, 16));
        i += 4;
      } else err("bad escape");
    }
  };
  const val = (depth: number): JsonVal => {
    if (depth > MAX_DEPTH) err("nesting too deep");
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      const o: { [k: string]: JsonVal } = Object.create(null);
      ws();
      if (text[i] === "}") return (i++, o);
      for (;;) {
        ws();
        if (text[i] !== '"') err("expected a string key");
        const k = str();
        ws();
        if (text[i++] !== ":") err("expected ':'");
        o[k] = val(depth + 1);
        ws();
        const d = text[i++];
        if (d === "}") return o;
        if (d !== ",") err("expected ',' or '}'");
      }
    }
    if (c === "[") {
      i++;
      const a: JsonVal[] = [];
      ws();
      if (text[i] === "]") return (i++, a);
      for (;;) {
        a.push(val(depth + 1));
        ws();
        const d = text[i++];
        if (d === "]") return a;
        if (d !== ",") err("expected ',' or ']'");
      }
    }
    if (c === '"') return str();
    for (const [w, v] of [
      ["true", true],
      ["false", false],
      ["null", null],
    ] as const) {
      if (text.startsWith(w, i)) return ((i += w.length), v);
    }
    const m = /^-?(?:0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
    if (!m) return err(i >= text.length ? "unexpected end" : `unexpected character ${JSON.stringify(c)}`);
    i += m[0].length;
    if (!m[1] && !m[2]) {
      const b = BigInt(m[0]);
      return b >= BigInt(Number.MIN_SAFE_INTEGER) && b <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(b) : b;
    }
    const n = Number(m[0]);
    if (!Number.isFinite(n)) err("number out of range");
    return Number.isInteger(n) ? new F64(n) : n;
  };
  const v = val(0);
  ws();
  if (i < text.length) err("unexpected trailing text");
  return v;
}

const float = (n: number): string => {
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return `${n}.0`;
  return String(n);
};

/** Writes values as JSON (BigInt as plain digits, F64 with `.0`); NaN and Infinity become `$numberDouble`-style strings. */
export function stringifyJson(v: unknown, indent = 2, depth = 0): string {
  const pad = indent ? "\n" + " ".repeat(indent * (depth + 1)) : "";
  const end = indent ? "\n" + " ".repeat(indent * depth) : "";
  if (v === null || v === undefined) return "null";
  if (typeof v === "bigint") return v.toString();
  if (v instanceof F64)
    return Number.isFinite(v.v) ? (Object.is(v.v, -0) ? "-0.0" : float(v.v)) : JSON.stringify({ $numberDouble: String(v.v) });
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : `{"$numberDouble": "${String(v)}"}`;
  if (typeof v === "string" || typeof v === "boolean") return JSON.stringify(v);
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return `[${pad}${v.map((x) => stringifyJson(x, indent, depth + 1)).join(`,${indent ? pad : ""}`)}${end}]`;
  }
  const entries = Object.entries(v as Record<string, unknown>);
  if (!entries.length) return "{}";
  return `{${pad}${entries.map(([k, x]) => `${JSON.stringify(k)}:${indent ? " " : ""}${stringifyJson(x, indent, depth + 1)}`).join(`,${indent ? pad : ""}`)}${end}}`;
}

export const isObj = (v: unknown): v is { [k: string]: JsonVal } =>
  typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof F64);
export const hasOnly = (o: { [k: string]: JsonVal }, ...keys: string[]): boolean => {
  const k = Object.keys(o);
  return k.length === keys.length && keys.every((x) => x in o);
};
