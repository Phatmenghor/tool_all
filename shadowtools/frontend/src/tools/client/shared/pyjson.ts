/* Python `json` semantics in the browser.
 * Values: null | boolean | string | number (int) | bigint (big int) | PyFloat (float) | PyVal[] | PyDict (insertion-ordered, like a Python dict).
 * `loads` reproduces json.loads (numbers, escapes, duplicate keys, error messages with line/column); `dumps` is in py.ts (pyDumps). */
import { ClientToolError } from "./report";
import { PyFloat } from "./py";
import { runtimeT } from "@/i18n/runtime";

export class PyDict extends Map<string, PyVal> {}
export type PyVal = null | boolean | string | number | bigint | PyFloat | PyVal[] | PyDict;

export class JsonError extends Error {
  constructor(
    readonly msg: string,
    readonly doc: string,
    readonly pos: number,
  ) {
    super(msg);
  }
  /** "Expecting value (line 1, column 1)" style text, with Python's code-point columns. */
  where(): string {
    const before = this.doc.slice(0, this.pos);
    const lineno = before.split("\n").length;
    const lastNl = before.lastIndexOf("\n");
    const colno = [...before.slice(lastNl + 1)].length + 1;
    return runtimeT("engineErrors.shared.whereLineColumn", { msg: this.msg, lineno, colno });
  }
}

const WS = /[ \t\n\r]*/y;
const NUMBER = /(-?(?:0|[1-9]\d*))(\.\d+)?([eE][-+]?\d+)?/y;
const STR_CHUNK = /[^"\\\x00-\x1f]*/y;

/** Python json.loads (raises JsonError with Python's message, or a constant error for NaN / Infinity). */
export function loads(doc: string): PyVal {
  let i = 0;
  const ws = () => {
    WS.lastIndex = i;
    WS.exec(doc);
    i = WS.lastIndex;
  };
  const cpPos = (p: number) => p;
  const fail = (msg: string, p: number): never => {
    throw new JsonError(msg, doc, cpPos(p));
  };
  const parseString = (): string => {
    const start = i - 1;
    let out = "";
    for (;;) {
      STR_CHUNK.lastIndex = i;
      const m = STR_CHUNK.exec(doc)!;
      out += m[0];
      i = STR_CHUNK.lastIndex;
      if (i >= doc.length) fail(runtimeT("engineErrors.shared.unterminatedStringStartingAt"), start);
      const c = doc[i];
      if (c === '"') {
        i++;
        return out;
      }
      if (c !== "\\") fail(runtimeT("engineErrors.shared.invalidControlCharacterAt"), i);
      i++;
      if (i >= doc.length) fail(runtimeT("engineErrors.shared.unterminatedStringStartingAt"), start);
      const e = doc[i];
      const simple: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
      if (e in simple) {
        out += simple[e];
        i++;
        continue;
      }
      if (e !== "u") fail(runtimeT("engineErrors.shared.invalidEscape"), i - 1);
      const hex = doc.slice(i + 1, i + 5);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail(runtimeT("engineErrors.shared.invalidUxxxxEscape"), i);
      let code = parseInt(hex, 16);
      i += 5;
      if (code >= 0xd800 && code <= 0xdbff && doc[i] === "\\" && doc[i + 1] === "u") {
        const hex2 = doc.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex2)) fail(runtimeT("engineErrors.shared.invalidUxxxxEscape"), i);
        const lo = parseInt(hex2, 16);
        if (lo >= 0xdc00 && lo <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (lo - 0xdc00);
          i += 6;
        }
      }
      out += String.fromCodePoint(code);
    }
  };
  const value = (depth: number): PyVal => {
    if (depth > 900) throw new RangeError("recursion");
    ws();
    const c = doc[i];
    if (c === '"') {
      i++;
      return parseString();
    }
    if (c === "{") {
      i++;
      const obj = new PyDict();
      ws();
      if (doc[i] === "}") {
        i++;
        return obj;
      }
      for (;;) {
        if (doc[i] !== '"') fail(runtimeT("engineErrors.shared.expectingPropertyNameEnclosedIn"), i);
        i++;
        const key = parseString();
        ws();
        if (doc[i] !== ":") fail(runtimeT("engineErrors.shared.expectingDelimiter"), i);
        i++;
        obj.set(key, value(depth + 1));
        ws();
        if (doc[i] === "}") {
          i++;
          return obj;
        }
        if (doc[i] !== ",") fail(runtimeT("engineErrors.shared.expectingDelimiter2"), i);
        const comma = i;
        i++;
        ws();
        if (doc[i] === "}") fail(runtimeT("engineErrors.shared.illegalTrailingCommaBeforeEnd"), comma);
      }
    }
    if (c === "[") {
      i++;
      const arr: PyVal[] = [];
      ws();
      if (doc[i] === "]") {
        i++;
        return arr;
      }
      for (;;) {
        arr.push(value(depth + 1));
        ws();
        if (doc[i] === "]") {
          i++;
          return arr;
        }
        if (doc[i] !== ",") fail(runtimeT("engineErrors.shared.expectingDelimiter2"), i);
        const comma = i;
        i++;
        ws();
        if (doc[i] === "]") fail(runtimeT("engineErrors.shared.illegalTrailingCommaBeforeEnd2"), comma);
      }
    }
    if (doc.startsWith("null", i)) return ((i += 4), null);
    if (doc.startsWith("true", i)) return ((i += 4), true);
    if (doc.startsWith("false", i)) return ((i += 5), false);
    for (const k of ["NaN", "Infinity", "-Infinity"]) {
      if (doc.startsWith(k, i)) throw new ClientToolError("INVALID_JSON_CONST", runtimeT("engineErrors.shared.isNotValidJson", { k }));
    }
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(doc);
    if (m && m.index === i) {
      i = NUMBER.lastIndex;
      if (m[2] || m[3]) return new PyFloat(Number(m[0]));
      const n = BigInt(m[0]);
      return n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= -BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n;
    }
    return fail(runtimeT("engineErrors.shared.expectingValue"), i);
  };
  const v = value(0);
  ws();
  if (i !== doc.length) fail(runtimeT("engineErrors.shared.extraData"), i);
  return v;
}

const MAX_NODES = 200_000;
const MAX_DEPTH = 200;

/** `dev_common.load_json`. */
export function loadJson(text: string, what = "JSON"): PyVal {
  let v: PyVal;
  try {
    v = loads(text);
  } catch (e) {
    if (e instanceof JsonError)
      throw new ClientToolError("INVALID_JSON", runtimeT("engineErrors.shared.invalid", { what, where: e.where() }));
    if (e instanceof RangeError) throw new ClientToolError("INVALID_JSON", runtimeT("engineErrors.shared.theIsNestedTooDeeply", { what }));
    if (e instanceof ClientToolError && e.code === "INVALID_JSON_CONST")
      throw new ClientToolError("INVALID_JSON", runtimeT("engineErrors.shared.invalid2", { what, message: e.message }));
    throw e;
  }
  checkSize(v);
  return v;
}

/** `dev_common.check_size`. */
export function checkSize(value: PyVal, limit = MAX_NODES): number {
  let count = 0;
  const stack: [PyVal, number][] = [[value, 0]];
  while (stack.length) {
    const [v, d] = stack.pop()!;
    count += 1;
    if (count > limit) throw new ClientToolError("INPUT_TOO_LARGE", runtimeT("engineErrors.shared.thisDocumentExpandsToToo"));
    if (d > MAX_DEPTH) throw new ClientToolError("INPUT_TOO_LARGE", runtimeT("engineErrors.shared.theDataIsNestedToo"));
    if (v instanceof PyDict) for (const x of v.values()) stack.push([x, d + 1]);
    else if (Array.isArray(v)) for (const x of v) stack.push([x, d + 1]);
  }
  return count;
}

export const isDict = (v: unknown): v is PyDict => v instanceof PyDict;
export const isInt = (v: unknown): v is number | bigint => typeof v === "bigint" || (typeof v === "number" && Number.isInteger(v));
export const isFloat = (v: unknown): v is PyFloat => v instanceof PyFloat;

/** Python `str(v)` for a JSON value (used when a value is written into CSV / XML text). */
export function pyStr(v: PyVal): string {
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (v instanceof PyFloat) return floatStr(v.v);
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "string") return v;
  return pyReprValue(v);
}

function floatStr(x: number): string {
  // Python str(float) == repr(float)
  return reprFloat(x);
}

import { pyFloatRepr as reprFloat } from "./py";

/** Python `repr()` of a JSON value (dicts / lists use Python literal syntax). */
export function pyReprValue(v: PyVal): string {
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (v instanceof PyFloat) return reprFloat(v.v);
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "string") return pyReprStr(v);
  if (Array.isArray(v)) return "[" + v.map(pyReprValue).join(", ") + "]";
  return "{" + [...v].map(([k, x]) => `${pyReprStr(k)}: ${pyReprValue(x)}`).join(", ") + "}";
}

export function pyReprStr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = "";
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (ch === "\\") out += "\\\\";
    else if (ch === q) out += "\\" + q;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (cp < 0x20 || cp === 0x7f) out += "\\x" + cp.toString(16).padStart(2, "0");
    else out += ch;
  }
  return q + out + q;
}
