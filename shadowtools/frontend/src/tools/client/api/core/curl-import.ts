/* Safe importers that turn other request notations into a RequestSpec: a small JavaScript literal parser for `fetch(...)` / `axios...(...)`
 * call text (never eval, never new Function) and the Postman request / collection item reader. Everything is size- and depth-capped. */
import { ERR, fail } from "./spec";
import { emptyRequest, type FormField, type RequestSpec } from "./request";

// ------------------------------------------------------------------ JS literal parser

type JsVal = string | number | boolean | null | undefined | JsVal[] | JsObj | JsCall;
interface JsObj {
  t: "obj";
  entries: [string, JsVal][];
}
interface JsCall {
  t: "call";
  callee: string;
  args: JsVal[];
}

const MAX_SRC = 500_000;
const MAX_DEPTH = 30;
const MAX_NODES = 20_000;

const unsafe = (detail: string): never =>
  fail(
    "UNSAFE_JS",
    [
      "Only plain literals are supported (strings, numbers, objects, arrays, simple variable names); this was not parsed: {detail}.",
      "គាំទ្រតែតម្លៃធម្មតា (អក្សរ លេខ object array និងឈ្មោះអថេរសាមញ្ញ)៖ មិនបានវិភាគ {detail}។",
    ],
    { detail: detail.slice(0, 60) },
  );

class JsParser {
  pos = 0;
  nodes = 0;
  constructor(readonly src: string) {}

  skip(): void {
    for (;;) {
      const c = this.src[this.pos];
      if (c === undefined) return;
      if (/\s/.test(c)) this.pos++;
      else if (c === "/" && this.src[this.pos + 1] === "/") while (this.pos < this.src.length && this.src[this.pos] !== "\n") this.pos++;
      else if (c === "/" && this.src[this.pos + 1] === "*") {
        const e = this.src.indexOf("*/", this.pos + 2);
        this.pos = e < 0 ? this.src.length : e + 2;
      } else return;
    }
  }
  peek(): string {
    this.skip();
    return this.src[this.pos] ?? "";
  }
  eat(ch: string): boolean {
    if (this.peek() === ch) {
      this.pos++;
      return true;
    }
    return false;
  }
  expect(ch: string): void {
    if (!this.eat(ch)) unsafe(`expected "${ch}" near "${this.src.slice(this.pos, this.pos + 20)}"`);
  }

  /** operand ('+' operand)*  with string concatenation of literals and variable names. */
  expr(depth: number): JsVal {
    let left = this.operand(depth);
    while (this.peek() === "+") {
      this.pos++;
      const right = this.operand(depth);
      left = concat(left, right);
    }
    return left;
  }

  operand(depth: number): JsVal {
    if (depth > MAX_DEPTH) unsafe("nesting too deep");
    if (++this.nodes > MAX_NODES) unsafe("too many values");
    const c = this.peek();
    if (c === '"' || c === "'") return this.string(c);
    if (c === "`") return this.template();
    if (c === "{") return this.object(depth + 1);
    if (c === "[") return this.array(depth + 1);
    if (c === "(") {
      this.pos++;
      const v = this.expr(depth + 1);
      this.expect(")");
      return v;
    }
    if (c === "-" || /[0-9]/.test(c)) return this.number();
    if (/[A-Za-z_$]/.test(c)) return this.identifier(depth);
    return unsafe(c ? `unexpected "${c}"` : "unexpected end");
  }

  number(): number {
    const m = /^-?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(this.src.slice(this.pos, this.pos + 40));
    if (!m) return unsafe("number");
    this.pos += m[0].length;
    return Number(m[0]);
  }

  string(q: string): string {
    this.pos++;
    let r = "";
    for (;;) {
      const c = this.src[this.pos++];
      if (c === undefined) return unsafe("unterminated string");
      if (c === q) return r;
      if (c === "\n") return unsafe("newline in string");
      if (c === "\\") r += this.escape();
      else r += c;
    }
  }

  escape(): string {
    const c = this.src[this.pos++];
    switch (c) {
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      case "b":
        return "\b";
      case "f":
        return "\f";
      case "v":
        return "\v";
      case "0":
        return "\0";
      case "\n":
        return "";
      case "x": {
        const h = this.src.slice(this.pos, this.pos + 2);
        if (!/^[0-9a-fA-F]{2}$/.test(h)) return unsafe("\\x escape");
        this.pos += 2;
        return String.fromCharCode(parseInt(h, 16));
      }
      case "u": {
        if (this.src[this.pos] === "{") {
          const e = this.src.indexOf("}", this.pos);
          const h = this.src.slice(this.pos + 1, e);
          if (e < 0 || !/^[0-9a-fA-F]{1,6}$/.test(h) || parseInt(h, 16) > 0x10ffff) return unsafe("\\u{} escape");
          this.pos = e + 1;
          return String.fromCodePoint(parseInt(h, 16));
        }
        const h = this.src.slice(this.pos, this.pos + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(h)) return unsafe("\\u escape");
        this.pos += 4;
        return String.fromCharCode(parseInt(h, 16));
      }
      default:
        return c ?? "";
    }
  }

  /** Template literal: `${name}` and `${a.b}` become `{{name}}` placeholders; anything else is rejected. */
  template(): string {
    this.pos++;
    let r = "";
    for (;;) {
      const c = this.src[this.pos++];
      if (c === undefined) return unsafe("unterminated template");
      if (c === "`") return r;
      if (c === "\\") r += this.escape();
      else if (c === "$" && this.src[this.pos] === "{") {
        const e = this.src.indexOf("}", this.pos);
        const inner = e < 0 ? "" : this.src.slice(this.pos + 1, e).trim();
        if (!/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(inner)) return unsafe("template expression");
        r += `{{${inner}}}`;
        this.pos = e + 1;
      } else r += c;
    }
  }

  object(depth: number): JsObj {
    this.expect("{");
    const entries: [string, JsVal][] = [];
    while (this.peek() !== "}") {
      if (this.peek() === "") return unsafe("unterminated object");
      if (this.src.startsWith("...", this.pos)) return unsafe("spread");
      const c = this.peek();
      let key: string;
      if (c === '"' || c === "'") key = this.string(c);
      else if (/[A-Za-z_$0-9]/.test(c)) {
        const m = /^[\w$]+/.exec(this.src.slice(this.pos, this.pos + 200));
        key = m![0];
        this.pos += key.length;
      } else return unsafe("object key");
      if (this.eat(":")) entries.push([key, this.expr(depth)]);
      else entries.push([key, `{{${key}}}`]); // shorthand `{ token }`
      if (!this.eat(",")) break;
    }
    this.expect("}");
    return { t: "obj", entries };
  }

  array(depth: number): JsVal[] {
    this.expect("[");
    const out: JsVal[] = [];
    while (this.peek() !== "]") {
      if (this.peek() === "") return unsafe("unterminated array");
      out.push(this.expr(depth));
      if (!this.eat(",")) break;
    }
    this.expect("]");
    return out;
  }

  identifier(depth: number): JsVal {
    let m = /^[A-Za-z_$][\w$]*/.exec(this.src.slice(this.pos, this.pos + 200))![0];
    this.pos += m.length;
    if (m === "true") return true;
    if (m === "false") return false;
    if (m === "null") return null;
    if (m === "undefined") return undefined;
    if (m === "await" || m === "new") {
      this.skip();
      const next = /^[A-Za-z_$][\w$.]*/.exec(this.src.slice(this.pos, this.pos + 200));
      if (m === "await" && next) return this.identifier(depth);
      if (m === "new" && next) {
        m = next[0];
        this.pos += m.length;
      } else return unsafe(m);
    }
    for (;;) {
      if (this.src[this.pos] === "." && /[A-Za-z_$]/.test(this.src[this.pos + 1] ?? "")) {
        const part = /^\.[A-Za-z_$][\w$]*/.exec(this.src.slice(this.pos, this.pos + 200))![0];
        m += part;
        this.pos += part.length;
      } else if (this.src[this.pos] === "[") {
        const mm = /^\[\s*(?:'([^'\\]*)'|"([^"\\]*)"|(\d+))\s*\]/.exec(this.src.slice(this.pos, this.pos + 200));
        if (!mm) return unsafe("computed member");
        m += `.${mm[1] ?? mm[2] ?? mm[3]}`;
        this.pos += mm[0].length;
      } else break;
    }
    if (this.peek() === "(") {
      if (!/^(?:JSON\.stringify|URLSearchParams|Headers|String|encodeURIComponent|btoa|Buffer\.from|Object\.fromEntries)$/.test(m))
        return unsafe(`call to ${m}`);
      this.pos++;
      const args: JsVal[] = [];
      while (this.peek() !== ")") {
        if (this.peek() === "") return unsafe("unterminated call");
        args.push(this.expr(depth + 1));
        if (!this.eat(",")) break;
      }
      this.expect(")");
      return { t: "call", callee: m, args };
    }
    return `{{${m}}}`;
  }
}

function concat(a: JsVal, b: JsVal): JsVal {
  if (typeof a === "object" && a !== null) return unsafe("object concatenation");
  if (typeof b === "object" && b !== null) return unsafe("object concatenation");
  if (typeof a === "number" && typeof b === "number") return a + b;
  return `${a ?? ""}${b ?? ""}`;
}

const isObj = (v: JsVal): v is JsObj => typeof v === "object" && v !== null && !Array.isArray(v) && (v as JsObj).t === "obj";
const isCall = (v: JsVal): v is JsCall => typeof v === "object" && v !== null && !Array.isArray(v) && (v as JsCall).t === "call";
const getKey = (o: JsObj | undefined, k: string): JsVal => o?.entries.find((e) => e[0].toLowerCase() === k.toLowerCase())?.[1];
const str = (v: JsVal): string | undefined =>
  v === undefined || v === null
    ? undefined
    : typeof v === "string"
      ? v
      : typeof v === "number" || typeof v === "boolean"
        ? String(v)
        : undefined;

/** JsVal to JSON text (insertion order kept, `{{name}}` placeholders stay strings, `undefined` members dropped). */
function toJson(v: JsVal, depth = 0): string {
  if (depth > MAX_DEPTH) return "null";
  if (v === undefined || v === null) return "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "null";
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `[${v.map((x) => toJson(x, depth + 1)).join(",")}]`;
  if (isObj(v))
    return `{${v.entries
      .filter((e) => e[1] !== undefined)
      .map(([k, x]) => `${JSON.stringify(k)}:${toJson(x, depth + 1)}`)
      .join(",")}}`;
  return "null";
}

function pairsOf(v: JsVal): [string, string][] {
  if (isObj(v)) return v.entries.filter((e) => e[1] !== undefined && e[1] !== null).map(([k, x]) => [k, str(x) ?? toJson(x)]);
  if (Array.isArray(v))
    return v.filter((x): x is JsVal[] => Array.isArray(x) && x.length >= 2).map((x) => [str(x[0]) ?? "", str(x[1]) ?? ""]);
  if (isCall(v) && /Headers|URLSearchParams|fromEntries/.test(v.callee)) return v.args.length ? pairsOf(v.args[0]) : [];
  if (typeof v === "string") return [...new URLSearchParams(v.replace(/^\?/, ""))].map(([k, x]) => [k, x]);
  return [];
}

function encodeQuery(pairs: [string, string][]): string {
  const p = new URLSearchParams();
  for (const [k, v] of pairs) p.append(k, v);
  return p.toString();
}

function applyBody(spec: RequestSpec, body: JsVal): void {
  if (body === undefined || body === null) return;
  if (isCall(body) && body.callee === "JSON.stringify") {
    spec.body = { kind: "json", text: toJson(body.args[0]) };
  } else if (isCall(body) && body.callee === "URLSearchParams") {
    spec.body = { kind: "form", text: encodeQuery(pairsOf(body.args[0] ?? "")) };
  } else if (typeof body === "string") {
    spec.body = { kind: /^\s*[[{]/.test(body) ? "json" : "raw", text: body };
  } else if (isObj(body) || Array.isArray(body)) {
    spec.body = { kind: "json", text: toJson(body) };
  } else if (isCall(body)) {
    unsafe(`body ${body.callee}()`);
  } else spec.body = { kind: "raw", text: String(body) };
}

function setHeaders(spec: RequestSpec, h: JsVal): void {
  for (const [k, v] of pairsOf(h)) {
    if (/^(common|get|post|put|patch|delete|head)$/i.test(k) && h !== undefined && isObj(h) && isObj(getKey(h, k))) continue;
    spec.headers.push({ name: k, value: v });
  }
}

function finishBody(spec: RequestSpec, implied?: string): void {
  if (
    implied &&
    spec.body.kind !== "none" &&
    spec.body.kind !== "multipart" &&
    !spec.headers.some((x) => x.name.toLowerCase() === "content-type")
  )
    spec.headers.push({ name: "Content-Type", value: implied });
  const ct = spec.headers.find((x) => x.name.toLowerCase() === "content-type")?.value.toLowerCase() ?? "";
  if (spec.body.kind === "raw" && ct.includes("json")) spec.body.kind = "json";
  if (spec.body.kind === "raw" && ct.includes("x-www-form-urlencoded")) spec.body.kind = "form";
  if (spec.body.kind === "json" && ct.includes("x-www-form-urlencoded")) spec.body.kind = "form";
  if (spec.body.kind === "form" && ct.includes("json")) spec.body.kind = "json";
  if (spec.method === "GET" && spec.body.kind !== "none") spec.method = "POST";
}

function parseCallArgs(src: string, openParen: number): JsVal[] {
  const p = new JsParser(src);
  p.pos = openParen + 1;
  const args: JsVal[] = [];
  while (p.peek() !== ")") {
    if (p.peek() === "") unsafe("unterminated call");
    args.push(p.expr(0));
    if (!p.eat(",")) break;
  }
  if (p.peek() !== ")") unsafe(`unexpected "${p.peek() || "end"}" after an argument`);
  return args;
}

function guard(src: string): void {
  if (!src.trim()) fail("MISSING_INPUT", ERR.empty);
  if (src.length > MAX_SRC) fail("TOO_LARGE", ERR.tooLarge, { limit: String(MAX_SRC) });
  if (src.includes("\u0000")) fail("INVALID_INPUT", ERR.badInput, { detail: "NUL byte" });
}

/** Reads the first `fetch(url, init)` call of a JavaScript snippet. */
export function parseFetchCall(src: string): RequestSpec {
  guard(src);
  const m = /\bfetch\s*\(/.exec(src);
  if (!m) return fail("NOT_FETCH", ["No fetch(...) call found.", "រកមិនឃើញការហៅ fetch(...) ទេ។"]);
  const args = parseCallArgs(src, m.index + m[0].length - 1);
  const spec = emptyRequest();
  const url = args[0];
  if (isObj(url)) return unsafe("fetch(Request)");
  spec.url = str(url) ?? "";
  if (!spec.url) return fail("NO_URL", ["The fetch call has no URL.", "ការហៅ fetch មិនមាន URL ទេ។"]);
  const init = isObj(args[1]) ? args[1] : undefined;
  spec.method = (str(getKey(init, "method")) ?? "GET").toUpperCase();
  setHeaders(spec, getKey(init, "headers"));
  applyBody(spec, getKey(init, "body"));
  const redirect = str(getKey(init, "redirect"));
  if (redirect === "follow") spec.opts.followRedirects = true;
  const creds = str(getKey(init, "credentials"));
  if (creds && creds !== "omit")
    spec.warnings.push(`credentials: "${creds}" has no cURL equivalent (cookies are not attached automatically); use -b if needed.`);
  if (spec.body.kind !== "none" && spec.method === "GET") spec.method = "POST";
  const bodyArg = getKey(init, "body");
  finishBody(
    spec,
    isCall(bodyArg) && bodyArg.callee === "URLSearchParams"
      ? "application/x-www-form-urlencoded;charset=UTF-8"
      : typeof bodyArg === "string" || (isCall(bodyArg) && bodyArg.callee === "JSON.stringify")
        ? "text/plain;charset=UTF-8"
        : undefined,
  );
  return spec;
}

/** Reads the first `axios(...)`, `axios.request(...)` or `axios.<method>(...)` call. */
export function parseAxiosCall(src: string): RequestSpec {
  guard(src);
  const m =
    /\baxios(?:\.(get|delete|head|options|post|put|patch|request|postForm|putForm|patchForm))?\s*\(/.exec(src) ??
    /\b(?:await\s+)?(?:api|client|instance|http)\.(get|delete|head|options|post|put|patch|request)\s*\(/.exec(src);
  if (!m) return fail("NOT_AXIOS", ["No axios(...) or axios.method(...) call found.", "រកមិនឃើញការហៅ axios(...) ឬ axios.method(...) ទេ។"]);
  const args = parseCallArgs(src, m.index + m[0].length - 1);
  const fn = (m[1] ?? "").toLowerCase();
  const spec = emptyRequest();
  let cfg: JsObj | undefined;
  let data: JsVal;
  if (!fn || fn === "request") {
    if (isObj(args[0])) cfg = args[0];
    else {
      spec.url = str(args[0]) ?? "";
      cfg = isObj(args[1]) ? args[1] : undefined;
    }
    spec.method = (str(getKey(cfg, "method")) ?? "GET").toUpperCase();
    spec.url = spec.url || (str(getKey(cfg, "url")) ?? "");
    data = getKey(cfg, "data");
  } else {
    spec.url = str(args[0]) ?? "";
    spec.method = fn.replace(/form$/, "").toUpperCase();
    if (["get", "delete", "head", "options"].includes(fn)) cfg = isObj(args[1]) ? args[1] : undefined;
    else {
      data = args[1];
      cfg = isObj(args[2]) ? args[2] : undefined;
    }
    if (cfg && data === undefined) data = getKey(cfg, "data");
  }
  const base = str(getKey(cfg, "baseURL"));
  if (!spec.url) return fail("NO_URL", ["The axios call has no url.", "ការហៅ axios មិនមាន url ទេ។"]);
  if (base && !/^[a-z][a-z0-9+.-]*:/i.test(spec.url)) spec.url = base.replace(/\/+$/, "") + "/" + spec.url.replace(/^\/+/, "");
  const params = getKey(cfg, "params");
  if (params !== undefined) {
    const q = encodeQuery(pairsOf(params));
    if (q) spec.url += (spec.url.includes("?") ? "&" : "?") + q;
  }
  setHeaders(spec, getKey(cfg, "headers"));
  applyBody(spec, data);
  if (/form$/i.test(m[1] ?? "") && spec.body.kind === "json") {
    const fields: FormField[] = pairsOf(data).map(([name, value]) => ({ name, value }));
    spec.body = { kind: "multipart", fields };
  }
  const auth = getKey(cfg, "auth");
  if (isObj(auth)) spec.auth = { type: "basic", user: str(getKey(auth, "username")) ?? "", pass: str(getKey(auth, "password")) ?? "" };
  const timeout = getKey(cfg, "timeout");
  if (typeof timeout === "number" && timeout > 0) spec.opts.timeoutSec = Math.max(1, Math.ceil(timeout / 1000));
  const maxRedirects = getKey(cfg, "maxRedirects");
  if (maxRedirects === undefined || (typeof maxRedirects === "number" && maxRedirects > 0)) spec.opts.followRedirects = true;
  if (isObj(getKey(cfg, "proxy"))) spec.warnings.push("The axios proxy option has no safe cURL equivalent and was ignored.");
  if (spec.body.kind !== "none" && spec.method === "GET") spec.method = "POST";
  finishBody(
    spec,
    isObj(data) || Array.isArray(data) ? "application/json" : typeof data === "string" ? "application/x-www-form-urlencoded" : undefined,
  );
  return spec;
}

// ------------------------------------------------------------------ Postman

interface PmNode {
  [k: string]: unknown;
}
const rec = (v: unknown): PmNode | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as PmNode) : undefined);
const sOf = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "");

function collectRequests(items: unknown, out: { name: string; request: PmNode }[], depth = 0): void {
  if (!Array.isArray(items) || depth > 20 || out.length > 5000) return;
  for (const it of items) {
    const n = rec(it);
    if (!n) continue;
    if (n.request !== undefined) {
      const r = rec(n.request) ?? (typeof n.request === "string" ? { url: n.request, method: "GET" } : undefined);
      if (r) out.push({ name: sOf(n.name), request: r });
    }
    if (Array.isArray(n.item)) collectRequests(n.item, out, depth + 1);
  }
}

function pmUrl(u: unknown): string {
  if (typeof u === "string") return u;
  const o = rec(u);
  if (!o) return "";
  if (typeof o.raw === "string" && o.raw) return o.raw;
  const host = Array.isArray(o.host) ? o.host.map(sOf).join(".") : sOf(o.host);
  const path = Array.isArray(o.path) ? o.path.map(sOf).join("/") : sOf(o.path);
  const q = Array.isArray(o.query)
    ? (o.query as unknown[])
        .map(rec)
        .filter((x): x is PmNode => !!x && !x.disabled)
        .map((x) => `${encodeURIComponent(sOf(x.key))}=${encodeURIComponent(sOf(x.value))}`)
    : [];
  return `${o.protocol ? `${sOf(o.protocol)}://` : ""}${host}${o.port ? `:${sOf(o.port)}` : ""}${path ? `/${path}` : ""}${q.length ? `?${q.join("&")}` : ""}`;
}

/** Reads one request out of a Postman request object, collection item or full collection (v2.0/v2.1); `index` picks the n-th request. */
export function parsePostmanRequest(text: string, index = 0): { spec: RequestSpec; name: string; total: number } {
  guard(text);
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch (e) {
    return fail("INVALID_JSON", ERR.badJson, { detail: e instanceof Error ? e.message : String(e) });
  }
  const root = rec(j);
  if (!root)
    return fail("BAD_POSTMAN", [
      "The JSON must be a Postman request, item or collection object.",
      "JSON ត្រូវតែជា object សំណើ ធាតុ ឬ collection របស់ Postman។",
    ]);
  const found: { name: string; request: PmNode }[] = [];
  if (Array.isArray(root.item)) collectRequests(root.item, found);
  else if (root.request !== undefined) collectRequests([root], found);
  else if (root.url !== undefined || root.method !== undefined) found.push({ name: sOf(root.name), request: root });
  if (!found.length) return fail("BAD_POSTMAN", ["No request was found in the Postman JSON.", "រកមិនឃើញសំណើក្នុង JSON របស់ Postman ទេ។"]);
  const pick = found[Math.min(Math.max(Math.trunc(index), 0), found.length - 1)];
  const r = pick.request;
  const spec = emptyRequest();
  spec.method = (sOf(r.method) || "GET").toUpperCase();
  spec.url = pmUrl(r.url);
  if (!spec.url) return fail("NO_URL", ["The Postman request has no url.", "សំណើ Postman មិនមាន url ទេ។"]);
  if (Array.isArray(r.header))
    for (const h of r.header) {
      const o = rec(h);
      if (o && !o.disabled && sOf(o.key)) spec.headers.push({ name: sOf(o.key), value: sOf(o.value) });
    }
  const b = rec(r.body);
  if (b && !b.disabled) {
    const mode = sOf(b.mode);
    if (mode === "raw") {
      const lang = sOf(rec(rec(b.options)?.raw)?.language);
      const raw = sOf(b.raw);
      spec.body = { kind: lang === "json" || /^\s*[[{]/.test(raw) ? "json" : "raw", text: raw };
    } else if (mode === "urlencoded") {
      const p = new URLSearchParams();
      for (const x of Array.isArray(b.urlencoded) ? b.urlencoded : []) {
        const o = rec(x);
        if (o && !o.disabled) p.append(sOf(o.key), sOf(o.value));
      }
      spec.body = { kind: "form", text: p.toString() };
    } else if (mode === "formdata") {
      const fields: FormField[] = [];
      for (const x of Array.isArray(b.formdata) ? b.formdata : []) {
        const o = rec(x);
        if (!o || o.disabled) continue;
        const f: FormField = { name: sOf(o.key), value: sOf(o.value) };
        if (sOf(o.type) === "file") {
          f.file = Array.isArray(o.src) ? sOf(o.src[0]) : sOf(o.src);
          f.value = "";
        }
        if (sOf(o.contentType)) f.contentType = sOf(o.contentType);
        fields.push(f);
      }
      spec.body = { kind: "multipart", fields };
    } else if (mode === "file") {
      spec.body = { kind: "binary", text: `@${sOf(rec(b.file)?.src) || "file"}` };
    } else if (mode === "graphql") {
      const g = rec(b.graphql);
      spec.body = {
        kind: "json",
        text: JSON.stringify({ query: sOf(g?.query), ...(sOf(g?.variables) ? { variables: safeParse(sOf(g?.variables)) } : {}) }),
      };
    }
  }
  const auth = rec(r.auth);
  const pairsOfAuth = (key: string): Record<string, string> => {
    const out: Record<string, string> = {};
    const arr = auth?.[key];
    if (Array.isArray(arr))
      for (const x of arr) {
        const o = rec(x);
        if (o && sOf(o.key)) out[sOf(o.key)] = sOf(o.value);
      }
    return out;
  };
  if (auth) {
    const t = sOf(auth.type);
    if (t === "bearer") spec.auth = { type: "bearer", token: pairsOfAuth("bearer").token ?? "" };
    else if (t === "basic") {
      const a = pairsOfAuth("basic");
      spec.auth = { type: "basic", user: a.username ?? "", pass: a.password ?? "" };
    } else if (t === "apikey") {
      const a = pairsOfAuth("apikey");
      if ((a.in ?? "header") === "query")
        spec.url += (spec.url.includes("?") ? "&" : "?") + `${encodeURIComponent(a.key ?? "api_key")}=${encodeURIComponent(a.value ?? "")}`;
      else spec.headers.push({ name: a.key ?? "X-API-Key", value: a.value ?? "" });
    } else if (t && t !== "noauth") spec.warnings.push(`Postman auth type "${t}" has no plain cURL equivalent and was ignored.`);
  }
  if (found.length > 1)
    spec.warnings.push(
      `The collection holds ${found.length} requests; request #${found.indexOf(pick) + 1} ("${pick.name}") was converted.`,
    );
  finishBody(spec);
  return { spec, name: pick.name, total: found.length };
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
