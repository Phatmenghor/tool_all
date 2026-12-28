/* API Tools: shared endpoint model, parsers (OpenAPI 3 / Swagger 2 / simple endpoint list), naming helpers and per-language string escapers
 * used by every code generator (client and server). All user text is treated as hostile: identifiers are sanitized, literals are escaped. */
import { parse as parseYaml } from "yaml";
import { Opts } from "../../shared/opts";
import { ERR, fail, textOf } from "./spec";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
export const HTTP_METHODS: readonly HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
export type FieldType = "string" | "integer" | "number" | "boolean" | "array" | "object" | "any";
export type AuthStyle = "none" | "bearer" | "api-key" | "basic";

export interface ApiField {
  /** Wire name (escape before emitting). */
  name: string;
  /** Safe camelCase identifier. */
  ident: string;
  type: FieldType;
  itemType?: FieldType;
  required: boolean;
}
export interface ApiParam {
  name: string;
  ident: string;
  in: "path" | "query" | "header";
  type: FieldType;
  required: boolean;
}
export interface ApiBody {
  contentType: "json" | "form";
  fields: ApiField[];
  example: unknown;
}
export type PathPart = { lit: string } | { param: ApiParam };
export interface ApiEndpoint {
  method: HttpMethod;
  /** Normalized path template, `{name}` placeholders. */
  path: string;
  parts: PathPart[];
  /** Safe camelCase operation name. */
  name: string;
  summary: string;
  params: ApiParam[];
  body?: ApiBody;
  response?: { fields: ApiField[]; example: unknown };
  status: number;
}
export interface ApiModel {
  title: string;
  baseUrl: string;
  endpoints: ApiEndpoint[];
}

const MAX_ENDPOINTS = 300;
const MAX_FIELDS = 100;
const MAX_DEPTH = 8;

/* ------------------------------------------------------------------------------------------- naming */

const KEYWORDS = new Set(
  (
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record yield sealed permits true false null " +
    "function let typeof delete in of with export await async debugger arguments eval undefined " +
    "and as def del elif except from global is lambda none nonlocal not or pass print raise self cls " +
    "object string decimal namespace params ref out operator event readonly sizeof using virtual internal lock base checked foreach explicit implicit extern fixed unchecked unsafe ushort uint ulong sbyte stackalloc " +
    "array echo empty exit isset list unset use require include print die clone trait insteadof " +
    "chan defer fallthrough func go map range select struct type fn mut mod match move pub impl loop where dyn crate box macro " +
    "init deinit inout protocol subscript typealias extension fileprivate open rethrows any fun val when by constructor companion data inline lateinit override suspend " +
    "late required factory get set mixin library part on show hide covariant dynamic external typedef " +
    "begin end alias defined module nil redo rescue retry then undef unless until elsif"
  ).split(" "),
);
/** Local variable names the templates use: parameters must not shadow them. */
const LOCALS = new Set(
  "body url query req res resp response request client http json data opts options headers ctx path uri builder q conn buf payload e i v k b a h ub entity rest".split(
    " ",
  ),
);
const TYPE_NAMES = new Set(
  "Object String List Map Optional Date Error Response Request Client Entity Task Type Result Array Set Int Double Boolean Number Any Self Void Value Class Exception Thread Math System Iterable Collection Record Stream Function".split(
    " ",
  ),
);

export function words(s: string): string[] {
  const ascii = s.normalize("NFKD").replace(/[^\x00-\x7f]/g, " ");
  return (
    ascii
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .match(/[A-Za-z0-9]+/g) ?? []
  ).map((w) => w.toLowerCase());
}
const cap = (w: string): string => (w ? w[0].toUpperCase() + w.slice(1) : w);
export const camel = (s: string): string =>
  words(s)
    .map((w, i) => (i ? cap(w) : w))
    .join("");
export const pascal = (s: string): string => words(s).map(cap).join("");
export const snake = (s: string): string => words(s).join("_");
export const kebab = (s: string): string => words(s).join("-");
export const upperSnake = (s: string): string => words(s).join("_").toUpperCase();

export type IdentStyle = "camel" | "pascal" | "snake" | "kebab" | "upper";
/** A safe identifier (ASCII, not starting with a digit, never a keyword or a template local). */
export function ident(s: string, style: IdentStyle = "camel", fallback = "item", locals = false): string {
  const fn = style === "camel" ? camel : style === "pascal" ? pascal : style === "snake" ? snake : style === "kebab" ? kebab : upperSnake;
  let r = fn(s) || fn(fallback);
  if (/^\d/.test(r)) r = (style === "pascal" ? "N" : style === "upper" ? "N_" : "n") + r;
  if (style === "pascal") {
    if (TYPE_NAMES.has(r) || KEYWORDS.has(r.toLowerCase())) r += "Model";
  } else if (style !== "upper" && (KEYWORDS.has(r.toLowerCase()) || (locals && LOCALS.has(r)))) {
    r += style === "kebab" ? "-x" : "_";
  }
  return r;
}
export function singular(w: string): string {
  if (/ies$/i.test(w) && w.length > 3) return w.slice(0, -3) + "y";
  if (/(ss|us|is)$/i.test(w)) return w;
  if (/(sses|xes|ches|shes)$/i.test(w)) return w.slice(0, -2);
  if (/s$/i.test(w) && w.length > 1) return w.slice(0, -1);
  return w;
}

/** Makes names unique inside one scope by appending 2, 3 ... */
export function dedupe(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((n) => {
    let c = n;
    for (let i = 2; seen.has(c); i++) c = `${n}${i}`;
    seen.add(c);
    return c;
  });
}

/* ------------------------------------------------------------------------------------------- escaping */

/** Drops control characters and lone surrogates; line/paragraph separators become spaces. */
export function clean(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const n = s.charCodeAt(i + 1);
      if (n >= 0xdc00 && n <= 0xdfff) {
        out += s[i] + s[i + 1];
        i++;
      } else out += "\ufffd";
    } else if (c >= 0xdc00 && c <= 0xdfff) out += "\ufffd";
    else if (c === 0x2028 || c === 0x2029 || c === 0x85) out += " ";
    else if (c < 0x20 && c !== 10 && c !== 13 && c !== 9) out += " ";
    else if (c === 0x7f) out += " ";
    else out += s[i];
  }
  return out;
}
const dq = (s: string, dollar: boolean): string => {
  let r = clean(s).replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t");
  if (dollar) r = r.replace(/\$/g, "\\$");
  return `"${r}"`;
};
const sq = (s: string): string =>
  `'${clean(s)
    .replace(/[\r\n\t]/g, " ")
    .replace(/[\\']/g, "\\$&")}'`;

export type LitLang = "java" | "js" | "py" | "cs" | "go" | "kt" | "rust" | "swift" | "dart" | "php" | "ruby" | "ps" | "sh";
/** A string literal in the target language: every special character is escaped, `$`, interpolation and quotes cannot break out. */
export function lit(s: string, lang: LitLang): string {
  switch (lang) {
    case "kt":
    case "dart":
      return dq(s, true);
    case "php":
    case "ruby":
      return sq(s);
    case "ps":
      return `'${clean(s)
        .replace(/['\u2018\u2019\u201a\u201b]/g, "$&$&")
        .replace(/[\n\r\t]/g, " ")}'`;
    case "sh":
      return `'${clean(s)
        .replace(/[\r\n\t]/g, " ")
        .replace(/'/g, "'\\''")}'`;
    default:
      return dq(s, false);
  }
}
/** JSON text of an example body (compact, ASCII-safe line separators). */
export function jsonText(v: unknown): string {
  try {
    return (JSON.stringify(v) ?? "null").replace(/[\u2028\u2029\u0085]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  } catch {
    return fail("INVALID_INPUT", ERR.badInput, { detail: "example too deep" });
  }
}
export const jsonLit = (v: unknown, lang: LitLang): string => lit(jsonText(v), lang);

/** Used inside comments: never lets user text end a comment or start a new line. */
export const comment = (s: string): string =>
  clean(s)
    .replace(/\\/g, "/")
    .replace(/[\r\n]+/g, " ")
    .replace(/\*\//g, "* /")
    .replace(/-->/g, "- ->")
    .slice(0, 160);

/* ------------------------------------------------------------------------------------------- limits and options */

const SAFE_PATH = /^\/[A-Za-z0-9\-._~%:@!&*+,;=/(){}]*$/;
export function checkPath(raw: string): string {
  let p = raw.trim();
  if (!p.startsWith("/")) p = "/" + p;
  if (p.length > 300 || !SAFE_PATH.test(p) || p.split("/").some((s) => s === ".." || s === ".")) {
    return fail(
      "INVALID_PATH",
      [
        "The path {path} is not a safe URL path (only letters, digits and - . _ ~ % : @ ! & * + , ; = / ( ) { } are allowed, no .. segments).",
        "ផ្លូវ {path} មិនមែនជាផ្លូវ URL សុវត្ថិភាពទេ (អនុញ្ញាតតែអក្សរ ខ្ទង់ និង - . _ ~ % : @ ! & * + , ; = / ( ) { } គ្មានផ្នែក ..)។",
      ],
      { path: clean(raw).slice(0, 60) },
    );
  }
  return p;
}

export function checkBaseUrl(raw: string): string {
  const v = raw.trim().replace(/\/+$/, "");
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return fail("INVALID_URL", ERR.badUrl, { detail: clean(v).slice(0, 80) });
  }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || /[\s"'\\<>`]/.test(v)) {
    return fail("INVALID_URL", ERR.badUrl, { detail: "http(s) URL without credentials expected" });
  }
  return v;
}

export function checkPackage(raw: string, fallback: string): string {
  const v = raw.trim() || fallback;
  if (
    !/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(v) ||
    v.length > 120 ||
    v.split(".").some((s) => KEYWORDS.has(s.toLowerCase()))
  ) {
    return fail(
      "INVALID_PACKAGE",
      ["The package / namespace {v} is not a valid dotted identifier.", "package / namespace {v} មិនមែនជាឈ្មោះចុចត្រឹមត្រូវទេ។"],
      { v: clean(v).slice(0, 60) },
    );
  }
  return v;
}

function walkDepth(v: unknown, d: number): void {
  if (d > 48) fail("TOO_DEEP", ERR.badInput, { detail: "nesting deeper than 48 levels" });
  if (Array.isArray(v)) for (const x of v.slice(0, 2000)) walkDepth(x, d + 1);
  else if (v && typeof v === "object") for (const x of Object.values(v)) walkDepth(x, d + 1);
}

/* ------------------------------------------------------------------------------------------- field inference */

const typeOfValue = (v: unknown): FieldType =>
  typeof v === "string"
    ? "string"
    : typeof v === "boolean"
      ? "boolean"
      : typeof v === "number"
        ? Number.isInteger(v)
          ? "integer"
          : "number"
        : Array.isArray(v)
          ? "array"
          : v && typeof v === "object"
            ? "object"
            : "any";

/** Top-level fields of an example object (or of the first element of an array of objects). */
export function fieldsFromExample(example: unknown): ApiField[] {
  let obj: unknown = example;
  if (Array.isArray(obj)) obj = obj.find((x) => x && typeof x === "object" && !Array.isArray(x));
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  const entries = Object.entries(obj as Record<string, unknown>).slice(0, MAX_FIELDS);
  const idents = dedupe(entries.map(([k]) => ident(k, "camel", "field")));
  return entries.map(([k, v], i) => ({
    name: clean(k).slice(0, 120),
    ident: idents[i],
    type: typeOfValue(v),
    itemType: Array.isArray(v) && v.length ? typeOfValue(v[0]) : undefined,
    required: k !== "id" && v !== null,
  }));
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

class Resolver {
  constructor(private root: Obj) {}
  deref(v: unknown, depth = 0): unknown {
    let cur = v;
    for (let i = 0; i < 8 && isObj(cur) && typeof cur.$ref === "string"; i++) {
      const ref = cur.$ref;
      if (!ref.startsWith("#/")) return {};
      let node: unknown = this.root;
      for (const seg of ref.slice(2).split("/")) {
        const key = seg.replace(/~1/g, "/").replace(/~0/g, "~");
        node = isObj(node) && Object.prototype.hasOwnProperty.call(node, key) ? node[key] : undefined;
      }
      cur = node;
    }
    return depth > MAX_DEPTH ? {} : (cur ?? {});
  }
  /** Merged `properties` + `required` of an object schema (allOf supported). */
  props(schema: unknown, depth = 0): { props: [string, unknown][]; required: Set<string> } {
    const s = this.deref(schema, depth);
    const out = { props: [] as [string, unknown][], required: new Set<string>() };
    if (!isObj(s) || depth > MAX_DEPTH) return out;
    if (Array.isArray(s.allOf)) {
      for (const part of s.allOf.slice(0, 10)) {
        const sub = this.props(part, depth + 1);
        out.props.push(...sub.props);
        sub.required.forEach((r) => out.required.add(r));
      }
    }
    if (isObj(s.properties)) out.props.push(...Object.entries(s.properties));
    if (Array.isArray(s.required)) for (const r of s.required) if (typeof r === "string") out.required.add(r);
    return out;
  }
  fieldType(schema: unknown, depth = 0): { type: FieldType; itemType?: FieldType } {
    const s = this.deref(schema, depth);
    if (!isObj(s)) return { type: "any" };
    const t = Array.isArray(s.type) ? s.type.find((x) => x !== "null") : s.type;
    if (t === "integer") return { type: "integer" };
    if (t === "number") return { type: "number" };
    if (t === "boolean") return { type: "boolean" };
    if (t === "string") return { type: "string" };
    if (t === "array") return { type: "array", itemType: this.fieldType(s.items, depth + 1).type };
    if (t === "object" || s.properties || s.allOf) return { type: "object" };
    return { type: "any" };
  }
  fields(schema: unknown): ApiField[] {
    const s = this.deref(schema);
    let target = s;
    if (isObj(s) && s.type === "array") target = this.deref(s.items);
    const { props, required } = this.props(target);
    const list = props.slice(0, MAX_FIELDS);
    const idents = dedupe(list.map(([k]) => ident(k, "camel", "field")));
    return list.map(([k, v], i) => ({ name: clean(k).slice(0, 120), ident: idents[i], ...this.fieldType(v), required: required.has(k) }));
  }
  example(schema: unknown, depth = 0): unknown {
    const s = this.deref(schema, depth);
    if (!isObj(s) || depth > MAX_DEPTH) return null;
    if (s.example !== undefined) return s.example;
    if (s.default !== undefined) return s.default;
    if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
    const t = this.fieldType(s, depth);
    switch (t.type) {
      case "integer":
        return 0;
      case "number":
        return 0.5;
      case "boolean":
        return true;
      case "string":
        return s.format === "date-time" ? "2024-01-01T00:00:00Z" : s.format === "date" ? "2024-01-01" : "string";
      case "array":
        return [this.example(s.items, depth + 1)];
      case "object": {
        const o: Obj = Object.create(null) as Obj;
        for (const [k, v] of this.props(s, depth).props.slice(0, MAX_FIELDS)) o[k] = this.example(v, depth + 1);
        return { ...o };
      }
      default:
        return null;
    }
  }
}

/* ------------------------------------------------------------------------------------------- endpoints */

const defaultStatus = (m: HttpMethod): number => (m === "POST" ? 201 : m === "DELETE" ? 204 : 200);

function opName(method: HttpMethod, path: string): string {
  const segs = path.split("/").filter(Boolean);
  const stat = segs.filter((s) => !s.startsWith("{"));
  const lastIsParam = segs.length > 0 && segs[segs.length - 1].startsWith("{");
  const base = stat
    .map((s, i) => (i === stat.length - 1 && (lastIsParam || method !== "GET") ? singular(s) : s))
    .map((s) => pascal(s))
    .join("");
  const verb =
    method === "GET"
      ? lastIsParam
        ? "get"
        : "list"
      : method === "POST"
        ? "create"
        : method === "PUT"
          ? "update"
          : method === "PATCH"
            ? "patch"
            : method === "DELETE"
              ? "delete"
              : method.toLowerCase();
  return ident(verb + (base || "Root"), "camel", "operation");
}

function typeFromWord(w: string): FieldType {
  const t = w.toLowerCase();
  if (/^(int|integer|long)$/.test(t)) return "integer";
  if (/^(num|number|float|double|decimal)$/.test(t)) return "number";
  if (/^(bool|boolean)$/.test(t)) return "boolean";
  return "string";
}

interface RawEndpoint {
  method: HttpMethod;
  path: string;
  name?: string;
  summary?: string;
  params: { name: string; in: ApiParam["in"]; type: FieldType; required: boolean }[];
  body?: { contentType: "json" | "form"; fields?: ApiField[]; example: unknown };
  response?: { fields?: ApiField[]; example: unknown };
  status?: number;
}

function finish(raws: RawEndpoint[], title: string, baseUrl: string): ApiModel {
  if (!raws.length)
    fail("NO_ENDPOINTS", [
      "No endpoints found. Use an OpenAPI/Swagger document or lines like `GET /users/{id}`.",
      "រកមិនឃើញ endpoint ទេ។ ប្រើឯកសារ OpenAPI/Swagger ឬបន្ទាត់ដូច `GET /users/{id}`។",
    ]);
  if (raws.length > MAX_ENDPOINTS) fail("TOO_MANY", ERR.badInput, { detail: `more than ${MAX_ENDPOINTS} endpoints` });
  const names = dedupe(raws.map((r) => (r.name ? ident(r.name, "camel", "operation") : opName(r.method, r.path))));
  const endpoints = raws.map((r, ei): ApiEndpoint => {
    const path = checkPath(r.path);
    const declared = [...r.params];
    for (const m of path.matchAll(/\{([^{}]*)\}/g)) {
      if (!declared.some((p) => p.in === "path" && p.name === m[1]))
        declared.push({ name: m[1], in: "path", type: "string", required: true });
    }
    const pathNames = new Set([...path.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]));
    const usable = declared.filter((p) => p.in !== "path" || pathNames.has(p.name)).slice(0, 40);
    const idents = dedupe(usable.map((p) => ident(p.name, "camel", "param", true)));
    const params: ApiParam[] = usable.map((p, i) => ({
      name:
        p.in === "header"
          ? clean(p.name)
              .replace(/[^A-Za-z0-9._-]/g, "-")
              .slice(0, 120)
          : clean(p.name).slice(0, 120),
      ident: idents[i],
      in: p.in,
      type: p.type,
      required: p.in === "path" ? true : p.required,
    }));
    const parts: PathPart[] = [];
    let last = 0;
    for (const m of path.matchAll(/\{([^{}]*)\}/g)) {
      if (m.index > last) parts.push({ lit: path.slice(last, m.index) });
      const prm = params.find((p) => p.in === "path" && p.name === clean(m[1]).slice(0, 120));
      if (!prm) return fail("INVALID_PATH", ERR.badInput, { detail: "bad path parameter" });
      parts.push({ param: prm });
      last = m.index + m[0].length;
    }
    if (last < path.length) parts.push({ lit: path.slice(last) });
    const body = r.body
      ? { contentType: r.body.contentType, example: r.body.example, fields: r.body.fields ?? fieldsFromExample(r.body.example) }
      : undefined;
    const response = r.response
      ? { example: r.response.example, fields: r.response.fields ?? fieldsFromExample(r.response.example) }
      : undefined;
    return {
      method: r.method,
      path,
      parts,
      name: names[ei],
      summary: clean(r.summary ?? "")
        .replace(/[\r\n]+/g, " ")
        .slice(0, 160),
      params,
      body,
      response,
      status: r.status ?? defaultStatus(r.method),
    };
  });
  return {
    title:
      clean(title)
        .replace(/[^A-Za-z0-9 ._,()-]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || "API",
    baseUrl,
    endpoints,
  };
}

/* ---------- simple endpoint list */

const LINE = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)(?:\s+(.*))?$/i;

function parseJsonBlock(text: string, what: string): unknown {
  try {
    const v = JSON.parse(text);
    walkDepth(v, 0);
    return v;
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    return fail("INVALID_JSON", ["The {what} is not valid JSON: {detail}.", "{what} មិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"], {
      what,
      detail: e instanceof Error ? e.message.slice(0, 100) : "?",
    });
  }
}

export function parseEndpointList(text: string): RawEndpoint[] {
  const raws: RawEndpoint[] = [];
  let cur: { head: RegExpMatchArray; block: string[] } | null = null;
  const flush = (): void => {
    if (!cur) return;
    const [, m, rawPath, tail] = cur.head;
    const method = m.toUpperCase() as HttpMethod;
    let target = rawPath;
    const params: RawEndpoint["params"] = [];
    const q = target.indexOf("?");
    if (q >= 0) {
      for (const piece of target
        .slice(q + 1)
        .split("&")
        .filter(Boolean)
        .slice(0, 30)) {
        const eq = piece.indexOf("=");
        const co = piece.indexOf(":");
        if (eq >= 0) {
          const v = piece.slice(eq + 1);
          params.push({
            name: piece.slice(0, eq),
            in: "query",
            type: /^-?\d+$/.test(v) ? "integer" : /^-?\d*\.\d+$/.test(v) ? "number" : /^(true|false)$/.test(v) ? "boolean" : "string",
            required: false,
          });
        } else if (co >= 0)
          params.push({ name: piece.slice(0, co), in: "query", type: typeFromWord(piece.slice(co + 1)), required: false });
        else params.push({ name: piece, in: "query", type: "string", required: false });
      }
      target = target.slice(0, q);
    }
    target = target.replace(/\{([^{}:]*):([^{}]*)\}/g, (_, n: string, t: string) => {
      params.push({ name: n, in: "path", type: typeFromWord(t), required: true });
      return `{${n}}`;
    });
    const joined = cur.block.join("\n").trim();
    let bodyText = joined;
    let respText = "";
    let status: number | undefined;
    const arrow = /(^|\n)\s*=>/.exec(joined);
    if (arrow) {
      bodyText = joined.slice(0, arrow.index).trim();
      respText = joined.slice(arrow.index + arrow[0].length).trim();
      const st = /^(\d{3})\b/.exec(respText);
      if (st) {
        status = Number(st[1]);
        respText = respText.slice(3).trim();
      }
    }
    const raw: RawEndpoint = { method, path: target, summary: tail?.replace(/^#\s*/, ""), params, status };
    if (bodyText)
      raw.body = { contentType: "json", example: parseJsonBlock(bodyText, `request body of ${method} ${clean(rawPath).slice(0, 40)}`) };
    if (respText) raw.response = { example: parseJsonBlock(respText, `response of ${method} ${clean(rawPath).slice(0, 40)}`) };
    raws.push(raw);
    cur = null;
  };
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    const m = LINE.exec(t);
    if (m) {
      flush();
      cur = { head: m, block: [] };
    } else if (cur && t && !t.startsWith("#")) cur.block.push(t);
    else if (!cur && t && !t.startsWith("#"))
      fail("INVALID_INPUT", ["Unrecognized line: {line}. Start with `GET /path`.", "បន្ទាត់មិនស្គាល់៖ {line}។ ចាប់ផ្តើមដោយ `GET /path`។"], {
        line: clean(t).slice(0, 60),
      });
    if (raws.length > MAX_ENDPOINTS) break;
  }
  flush();
  return raws;
}

/* ---------- OpenAPI 3 / Swagger 2 */

function parseOpenApi(doc: Obj): { raws: RawEndpoint[]; title: string; baseUrl: string } {
  const r = new Resolver(doc);
  const info = isObj(doc.info) ? doc.info : {};
  const servers = Array.isArray(doc.servers) ? doc.servers : [];
  let baseUrl = "";
  if (isObj(servers[0]) && typeof servers[0].url === "string") baseUrl = servers[0].url;
  else if (typeof doc.host === "string")
    baseUrl = `${Array.isArray(doc.schemes) && doc.schemes.includes("https") ? "https" : Array.isArray(doc.schemes) && doc.schemes[0] ? String(doc.schemes[0]) : "https"}://${doc.host}${typeof doc.basePath === "string" ? doc.basePath : ""}`;
  const raws: RawEndpoint[] = [];
  const paths = isObj(doc.paths) ? doc.paths : {};
  for (const [p, item0] of Object.entries(paths)) {
    const item = r.deref(item0);
    if (!isObj(item)) continue;
    for (const m of HTTP_METHODS) {
      const rawOp = item[m.toLowerCase()];
      if (!isObj(rawOp)) continue;
      const op = r.deref(rawOp);
      if (!isObj(op)) continue;
      const params: RawEndpoint["params"] = [];
      let body: RawEndpoint["body"];
      const all = [...(Array.isArray(item.parameters) ? item.parameters : []), ...(Array.isArray(op.parameters) ? op.parameters : [])];
      for (const pr0 of all.slice(0, 80)) {
        const pr = r.deref(pr0);
        if (!isObj(pr) || typeof pr.name !== "string") continue;
        const where = pr.in;
        if (where === "body") {
          body = { contentType: "json", fields: r.fields(pr.schema), example: r.example(pr.schema) };
        } else if (where === "formData") {
          const ex = isObj(body?.example) ? body.example : {};
          body = { contentType: "form", example: { ...ex, [pr.name]: "string" } };
        } else if (where === "path" || where === "query" || where === "header") {
          if (where === "header" && /^(authorization|content-type|accept|content-length)$/i.test(pr.name)) continue;
          params.push({
            name: pr.name,
            in: where,
            type: r.fieldType(isObj(pr.schema) ? pr.schema : pr).type,
            required: where === "path" || pr.required === true,
          });
        }
      }
      const rb = r.deref(op.requestBody);
      if (isObj(rb) && isObj(rb.content)) {
        const keys = Object.keys(rb.content);
        const key = keys.find((k) => /json/i.test(k)) ?? keys.find((k) => /x-www-form-urlencoded|multipart/i.test(k)) ?? keys[0];
        const media = key ? r.deref(rb.content[key]) : undefined;
        if (isObj(media)) {
          const schema = media.schema;
          const ex = media.example !== undefined ? media.example : r.example(schema);
          body = {
            contentType: /form|multipart/i.test(key ?? "") ? "form" : "json",
            fields: r.fields(schema).length ? r.fields(schema) : fieldsFromExample(ex),
            example: ex,
          };
        }
      }
      let response: RawEndpoint["response"];
      let status: number | undefined;
      const responses = isObj(op.responses) ? op.responses : {};
      const okKey = Object.keys(responses)
        .filter((k) => /^2\d\d$/.test(k))
        .sort()[0];
      if (okKey) {
        status = Number(okKey);
        const resp = r.deref(responses[okKey]);
        if (isObj(resp)) {
          let schema: unknown = resp.schema;
          if (isObj(resp.content)) {
            const ck = Object.keys(resp.content).find((k) => /json/i.test(k));
            const media = ck ? r.deref(resp.content[ck]) : undefined;
            if (isObj(media)) schema = media.schema;
          }
          if (schema !== undefined) {
            const ex = r.example(schema);
            response = { fields: r.fields(schema).length ? r.fields(schema) : fieldsFromExample(ex), example: ex };
          }
        }
      }
      raws.push({
        method: m,
        path: p,
        name: typeof op.operationId === "string" ? op.operationId : undefined,
        summary: typeof op.summary === "string" ? op.summary : typeof op.description === "string" ? op.description : undefined,
        params,
        body: body && ["POST", "PUT", "PATCH", "DELETE"].includes(m) ? body : undefined,
        response,
        status,
      });
      if (raws.length > MAX_ENDPOINTS) return { raws, title: String(info.title ?? ""), baseUrl };
    }
  }
  return { raws, title: typeof info.title === "string" ? info.title : "", baseUrl };
}

/** Parses an OpenAPI 3 / Swagger 2 document (JSON or YAML) or a simple endpoint list. */
export function parseApiDescription(text: string, defaultBaseUrl: string): ApiModel {
  const t = text.trim();
  let doc: unknown;
  if (/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s/im.test(t) && !/^\s*[{[]/.test(t) && !/^\s*(openapi|swagger)\s*:/m.test(t)) {
    return finish(parseEndpointList(t), "API", defaultBaseUrl);
  }
  try {
    doc = parseYaml(t, { maxAliasCount: 50 });
  } catch (e) {
    return fail(
      "INVALID_INPUT",
      [
        "The input is neither a valid OpenAPI/Swagger document nor an endpoint list: {detail}.",
        "ទិន្នន័យមិនមែនជាឯកសារ OpenAPI/Swagger ឬបញ្ជី endpoint ត្រឹមត្រូវទេ៖ {detail}។",
      ],
      { detail: e instanceof Error ? e.message.split("\n")[0].slice(0, 100) : "?" },
    );
  }
  if (!isObj(doc) || !isObj(doc.paths)) {
    fail("INVALID_INPUT", [
      "No `paths` object found: give an OpenAPI/Swagger document or an endpoint list.",
      "រកមិនឃើញ `paths` ទេ៖ សូមផ្តល់ឯកសារ OpenAPI/Swagger ឬបញ្ជី endpoint។",
    ]);
  }
  walkDepth(doc, 0);
  const parsed = parseOpenApi(doc as Obj);
  let base = defaultBaseUrl;
  if (/^https?:\/\//i.test(parsed.baseUrl)) base = parsed.baseUrl;
  return finish(parsed.raws, parsed.title, base);
}

/* ------------------------------------------------------------------------------------------- generator context */

export interface GenFile {
  path: string;
  content: string;
}
export interface GenCtx {
  model: ApiModel;
  baseUrl: string;
  /** PascalCase resource name (User). */
  resource: string;
  /** Plural path segment (users). */
  plural: string;
  pkg: string;
  auth: AuthStyle;
  apiKeyHeader: string;
  className: string;
  opts: Opts;
}

export const AUTH_STYLES: readonly AuthStyle[] = ["none", "bearer", "api-key", "basic"];
export const DEFAULT_BASE_URL = "https://api.example.com";

/** Parses the editor text and the common options into the context every generator template receives. */
export function buildCtx(text: string, opts: Opts, defaults: { pkg: string; classSuffix?: string }): GenCtx {
  const raw = textOf(text, opts, "input", true);
  const model = parseApiDescription(raw, DEFAULT_BASE_URL);
  const optBase = (opts.str("baseUrl", "", false, null, 300) || "").trim();
  const finalBase = optBase ? checkBaseUrl(optBase) : checkBaseUrl(model.baseUrl);
  const first = model.endpoints[0].path.split("/").filter((s) => s && !s.startsWith("{"))[0] ?? "items";
  const resRaw = opts.str("resource", "", false, null, 80) || singular(first);
  const resource = ident(resRaw, "pascal", "Item");
  const plural = kebab(opts.str("resource", "", false, null, 80) ? resRaw + "s" : first) || "items";
  const auth = opts.choice("auth", AUTH_STYLES, "none");
  const apiKeyHeader = (opts.str("apiKeyHeader", "X-API-Key", false, null, 60) || "X-API-Key").trim();
  if (!/^[A-Za-z0-9-]{1,60}$/.test(apiKeyHeader)) fail("INVALID_HEADER", ERR.badInput, { detail: "header name" });
  const pkg = checkPackage(opts.str("package", "", false, null, 120) || "", defaults.pkg);
  const className = ident(
    opts.str("className", "", false, null, 80) || resource + (defaults.classSuffix ?? "Client"),
    "pascal",
    "ApiClient",
  );
  return { model: { ...model, baseUrl: finalBase }, baseUrl: finalBase, resource, plural, pkg, auth, apiKeyHeader, className, opts };
}

/** The "File: path" line written as a comment of the file's own language (JSON has none, so it keeps "//"). */
function fileHeader(path: string): string {
  if (/\.(py|rb|sh|ps1|ya?ml|toml|properties|env|txt)$/i.test(path)) return `# File: ${path}`;
  if (/\.(xml|csproj|html|md)$/i.test(path)) return `<!-- File: ${path} -->`;
  return `// File: ${path}`;
}

/** A shebang, `<?php` or XML declaration must stay the first line of its file, so the header goes under it. */
const FIRST_LINE = /^(#![^\n]*|<\?php[ \t]*|<\?xml[^\n]*\?>)(?:\n|$)/;

/** Several generated files in one text, each introduced by its "File: path" comment. */
export function bundle(files: readonly GenFile[]): string {
  return files
    .map((f) => {
      const content = f.content.replace(/\s+$/, "");
      const first = FIRST_LINE.exec(content);
      const head = first ? `${first[1]}\n` : "";
      return `${head}${fileHeader(f.path)}\n${content.slice(first?.[0].length ?? 0)}\n`;
    })
    .join("\n");
}
export const filePath = (...segments: string[]): string => segments.join("/");

/** Pretty-printed example for a doc comment or fixture (never executed). */
export const exampleJson = (v: unknown): string => {
  try {
    return JSON.stringify(v, null, 2) ?? "null";
  } catch {
    return "null";
  }
};

export const hasBody = (e: ApiEndpoint): boolean => !!e.body && ["POST", "PUT", "PATCH", "DELETE"].includes(e.method);
export const pathParams = (e: ApiEndpoint): ApiParam[] => e.params.filter((p) => p.in === "path");
export const queryParams = (e: ApiEndpoint): ApiParam[] => e.params.filter((p) => p.in === "query");
export const headerParams = (e: ApiEndpoint): ApiParam[] => e.params.filter((p) => p.in === "header");
