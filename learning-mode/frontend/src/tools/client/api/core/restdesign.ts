/* Shared helpers of the REST API design tools: word forms, field specs, deterministic example data, path rules, route input parsing and a small status table.
 * Pure functions only; nothing here sends a request. */
import { parse as parseYaml } from "yaml";
import { fail, type Pair } from "./spec";

/* ---------------------------------------------------------------- words */

const IRREGULAR: Record<string, string> = {
  person: "people",
  child: "children",
  man: "men",
  woman: "women",
  foot: "feet",
  tooth: "teeth",
  mouse: "mice",
  goose: "geese",
  ox: "oxen",
  life: "lives",
  leaf: "leaves",
  knife: "knives",
};
const IRREGULAR_REV = Object.fromEntries(Object.entries(IRREGULAR).map(([a, b]) => [b, a]));
const UNCOUNTABLE = new Set([
  "news",
  "data",
  "information",
  "equipment",
  "series",
  "species",
  "sheep",
  "fish",
  "media",
  "metadata",
  "money",
  "rice",
  "software",
  "feedback",
  "health",
  "search",
  "auth",
  "analytics",
  "settings",
  "billing",
]);

/** Splits camelCase, PascalCase, snake_case, kebab-case, dotted and spaced text into lower-case words. */
export function words(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}
export const kebab = (s: string): string => words(s).join("-");
export const snake = (s: string): string => words(s).join("_");
export const camel = (s: string): string =>
  words(s)
    .map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w))
    .join("");
export const pascal = (s: string): string =>
  words(s)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

export function singular(w: string): string {
  const l = w.toLowerCase();
  if (UNCOUNTABLE.has(l)) return w;
  if (IRREGULAR_REV[l]) return IRREGULAR_REV[l];
  if (/ies$/.test(l) && l.length > 4) return w.slice(0, -3) + "y";
  if (/(ses|xes|zes|ches|shes)$/.test(l)) return w.slice(0, -2);
  if (/(ss|us|is)$/.test(l) || !l.endsWith("s")) return w;
  return w.slice(0, -1);
}
export const isPlural = (w: string): boolean => singular(w) !== w;
export function plural(w: string): string {
  const l = w.toLowerCase();
  if (UNCOUNTABLE.has(l) || isPlural(w)) return w;
  if (IRREGULAR[l]) return IRREGULAR[l];
  if (/[^aeiou]y$/.test(l)) return w.slice(0, -1) + "ies";
  if (/(s|x|z|ch|sh)$/.test(l)) return w + "es";
  return w + "s";
}
/** Plural kebab-case collection name from any spelling: `UserProfile` -> `user-profiles`. */
export function collectionName(raw: string): string {
  const ws = words(raw);
  if (!ws.length)
    fail("INVALID_INPUT", ['Resource name "{n}" has no letters or digits.', 'ឈ្មោះ resource "{n}" គ្មានអក្សរ ឬលេខទេ។'], {
      n: raw.slice(0, 40),
    });
  ws[ws.length - 1] = plural(ws[ws.length - 1]);
  return ws.join("-");
}
export const idParamName = (collection: string, style: "id" | "resourceId" | string): string =>
  style === "resourceId" ? camel(singular(collection)) + "Id" : "id";

/* ---------------------------------------------------------------- PRNG and fields */

export function prng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface FieldDef {
  name: string;
  type: string; // string integer number boolean uuid email uri date datetime enum
  required: boolean;
  array: boolean;
  enumValues?: string[];
  readOnly: boolean;
}
const TYPE_ALIAS: Record<string, string> = {
  int: "integer",
  integer: "integer",
  long: "integer",
  number: "number",
  float: "number",
  double: "number",
  decimal: "number",
  bool: "boolean",
  boolean: "boolean",
  string: "string",
  text: "string",
  str: "string",
  uuid: "uuid",
  email: "email",
  url: "uri",
  uri: "uri",
  date: "date",
  datetime: "datetime",
  timestamp: "datetime",
  enum: "enum",
};
const READ_ONLY_NAMES = new Set(["id", "createdat", "updatedat", "created_at", "updated_at", "deletedat", "version"]);
const MAX_FIELDS = 200;

/** Parses `id:uuid, name:string!, tags:string[], status:enum(a|b)`; a bare name means string. */
export function parseFields(src: string): FieldDef[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of src) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === "\n" || ch === ";") && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  const out: FieldDef[] = [];
  const seen = new Set<string>();
  for (const p0 of parts) {
    const p = p0.trim();
    if (!p || p.startsWith("#")) continue;
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*([A-Za-z]+)(?:\(([^)]*)\))?(\[\])?)?\s*([!?])?$/.exec(p);
    if (!m)
      fail(
        "INVALID_FIELD",
        [
          'Cannot read the field "{f}". Use name:type, for example email:email or tags:string[].',
          'មិនអាចអានវាល "{f}" ទេ។ ប្រើ name:type ឧទាហរណ៍ email:email ឬ tags:string[]។',
        ],
        { f: p.slice(0, 60) },
      );
    const name = m[1];
    if (name === "__proto__" || name === "constructor" || name === "prototype")
      fail("INVALID_FIELD", ['The field name "{f}" is not allowed.', 'ឈ្មោះវាល "{f}" មិនត្រូវបានអនុញ្ញាតទេ។'], { f: name });
    if (seen.has(name)) continue;
    seen.add(name);
    const typeName = (m[2] ?? "string").toLowerCase();
    const type = TYPE_ALIAS[typeName];
    if (!type)
      fail(
        "INVALID_FIELD",
        [
          'Unknown field type "{t}". Use string, integer, number, boolean, uuid, email, uri, date, datetime or enum(a|b).',
          'ប្រភេទវាល "{t}" មិនស្គាល់ទេ។ ប្រើ string, integer, number, boolean, uuid, email, uri, date, datetime ឬ enum(a|b)។',
        ],
        { t: typeName },
      );
    const def: FieldDef = { name, type, required: m[5] === "!", array: !!m[4], readOnly: READ_ONLY_NAMES.has(name.toLowerCase()) };
    if (type === "enum")
      def.enumValues = (m[3] ?? "a|b")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 50);
    out.push(def);
    if (out.length > MAX_FIELDS) fail("TOO_MANY_FIELDS", ["At most {n} fields are supported.", "គាំទ្រវាលអតិបរមា {n}។"], { n: MAX_FIELDS });
  }
  if (!out.length)
    fail("MISSING_INPUT", [
      "Enter at least one field, for example id:uuid, name:string!.",
      "សូមបញ្ចូលវាលយ៉ាងហោចណាស់មួយ ឧទាហរណ៍ id:uuid, name:string!។",
    ]);
  return out;
}

export function fieldSchema(f: FieldDef): Record<string, unknown> {
  let s: Record<string, unknown>;
  switch (f.type) {
    case "integer":
      s = { type: "integer" };
      break;
    case "number":
      s = { type: "number" };
      break;
    case "boolean":
      s = { type: "boolean" };
      break;
    case "uuid":
      s = { type: "string", format: "uuid" };
      break;
    case "email":
      s = { type: "string", format: "email" };
      break;
    case "uri":
      s = { type: "string", format: "uri" };
      break;
    case "date":
      s = { type: "string", format: "date" };
      break;
    case "datetime":
      s = { type: "string", format: "date-time" };
      break;
    case "enum":
      s = { type: "string", enum: f.enumValues ?? [] };
      break;
    default:
      s = { type: "string" };
  }
  if (f.readOnly) s.readOnly = true;
  return f.array ? { type: "array", items: { ...s, readOnly: undefined } } : s;
}

const NAMES = ["Sokha", "Dara", "Vanna", "Sophea", "Rithy", "Channary", "Bopha", "Veasna"];
export function fieldExample(f: FieldDef, rnd: () => number, index = 0): unknown {
  const n = f.name.toLowerCase();
  const one = (): unknown => {
    switch (f.type) {
      case "integer":
        return /(^id$|count|total|qty|quantity)/.test(n) ? index + 1 : Math.floor(rnd() * 100) + 1;
      case "number":
        return Math.round(rnd() * 10000) / 100;
      case "boolean":
        return rnd() > 0.5;
      case "uuid": {
        const h = (len: number) => Array.from({ length: len }, () => Math.floor(rnd() * 16).toString(16)).join("");
        return `${h(8)}-${h(4)}-4${h(3)}-${"89ab"[Math.floor(rnd() * 4)]}${h(3)}-${h(12)}`;
      }
      case "email":
        return `${NAMES[index % NAMES.length].toLowerCase()}${index + 1}@example.com`;
      case "uri":
        return `https://example.com/${kebab(f.name) || "item"}/${index + 1}`;
      case "date":
        return `2026-01-${String((index % 27) + 1).padStart(2, "0")}`;
      case "datetime":
        return `2026-01-${String((index % 27) + 1).padStart(2, "0")}T09:30:00Z`;
      case "enum":
        return (f.enumValues ?? ["a"])[index % Math.max(1, (f.enumValues ?? ["a"]).length)];
      default:
        if (/name/.test(n)) return NAMES[index % NAMES.length];
        if (/title/.test(n)) return `Sample title ${index + 1}`;
        if (/phone/.test(n)) return `+855 12 345 67${index}`;
        return `${f.name} ${index + 1}`;
    }
  };
  return f.array ? [one(), one()] : one();
}
export function exampleObject(
  fields: FieldDef[],
  seed: number,
  index = 0,
  opts: { skipReadOnly?: boolean; onlyRequired?: boolean } = {},
): Record<string, unknown> {
  const rnd = prng(seed + index * 7919);
  const o: Record<string, unknown> = Object.create(null);
  for (const f of fields) {
    if (opts.skipReadOnly && f.readOnly) continue;
    if (opts.onlyRequired && !f.required) continue;
    o[f.name] = fieldExample(f, rnd, index);
  }
  return { ...o };
}
export function objectSchema(fields: FieldDef[], skipReadOnly = false): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  const req: string[] = [];
  for (const f of fields) {
    if (skipReadOnly && f.readOnly) continue;
    props[f.name] = fieldSchema(f);
    if (f.required && !(skipReadOnly && f.readOnly)) req.push(f.name);
  }
  return { type: "object", ...(req.length ? { required: req } : {}), properties: props };
}

/* ---------------------------------------------------------------- status table */

export interface StatusInfo {
  code: number;
  reason: string;
  when: string;
  keywords: string[];
  methods?: string[];
  headers?: string;
  body: string;
}
export const STATUS_TABLE: StatusInfo[] = [
  {
    code: 200,
    reason: "OK",
    when: "The request succeeded and the response carries the representation or the result.",
    keywords: ["success", "found", "returned", "read", "fetched", "updated and return", "return the"],
    methods: ["GET", "PUT", "PATCH", "POST"],
    body: "The resource or the result.",
  },
  {
    code: 201,
    reason: "Created",
    when: "A new resource was created.",
    keywords: ["created", "create", "new resource", "added", "registered", "signed up"],
    methods: ["POST", "PUT"],
    headers: "Location: URL of the new resource (and optionally ETag)",
    body: "The created resource (or empty with Location).",
  },
  {
    code: 202,
    reason: "Accepted",
    when: "The request was accepted for asynchronous processing that is not finished.",
    keywords: ["async", "asynchronous", "queued", "background", "job", "later", "accepted for processing", "long running"],
    methods: ["POST", "PUT", "PATCH", "DELETE"],
    headers: "Location or Content-Location: URL of a status resource; optionally Retry-After",
    body: "A job / status resource.",
  },
  {
    code: 204,
    reason: "No Content",
    when: "The request succeeded and there is nothing to return.",
    keywords: ["deleted", "delete", "removed", "no content", "nothing to return", "empty response", "cleared", "no body"],
    methods: ["DELETE", "PUT", "PATCH"],
    body: "Empty.",
  },
  {
    code: 206,
    reason: "Partial Content",
    when: "A byte range of the resource is returned for a Range request.",
    keywords: ["range", "partial", "resume", "chunk", "byte"],
    methods: ["GET"],
    headers: "Content-Range, Accept-Ranges",
    body: "The requested byte range.",
  },
  {
    code: 207,
    reason: "Multi-Status",
    when: "A batch request where each item has its own result.",
    keywords: ["bulk", "batch", "multiple items", "partial success", "each item", "some succeeded"],
    methods: ["POST", "PATCH", "DELETE"],
    body: "A list of per-item statuses.",
  },
  {
    code: 301,
    reason: "Moved Permanently",
    when: "The resource has a new permanent URL.",
    keywords: ["moved permanently", "permanent redirect", "renamed url", "new permanent"],
    headers: "Location",
    body: "Optional short hypertext note.",
  },
  {
    code: 302,
    reason: "Found",
    when: "Temporary redirect (method may change to GET in old clients).",
    keywords: ["temporary redirect", "redirect temporarily"],
    headers: "Location",
    body: "Optional.",
  },
  {
    code: 303,
    reason: "See Other",
    when: "Redirect to another resource with GET after a POST (for example the result of an async job).",
    keywords: ["see other", "redirect after post", "job finished", "result elsewhere"],
    headers: "Location",
    body: "Optional.",
  },
  {
    code: 304,
    reason: "Not Modified",
    when: "A conditional GET found the cached copy still valid.",
    keywords: ["not modified", "unchanged", "cache is valid", "conditional", "if-none-match", "etag matches"],
    methods: ["GET", "HEAD"],
    headers: "ETag, Cache-Control",
    body: "Empty.",
  },
  {
    code: 307,
    reason: "Temporary Redirect",
    when: "Temporary redirect that keeps the method and body.",
    keywords: ["temporary redirect same method", "keep method"],
    headers: "Location",
    body: "Optional.",
  },
  {
    code: 308,
    reason: "Permanent Redirect",
    when: "Permanent redirect that keeps the method and body.",
    keywords: ["permanent redirect same method", "moved permanently keep method"],
    headers: "Location",
    body: "Optional.",
  },
  {
    code: 400,
    reason: "Bad Request",
    when: "The request is malformed: bad JSON, wrong types, missing mandatory syntax.",
    keywords: ["malformed", "bad request", "invalid json", "cannot parse", "syntax error", "bad syntax", "invalid parameter", "wrong type"],
    body: "A problem+json describing the syntax error.",
  },
  {
    code: 401,
    reason: "Unauthorized",
    when: "Authentication is missing, expired or invalid.",
    keywords: [
      "unauthenticated",
      "not logged in",
      "no token",
      "missing token",
      "expired token",
      "invalid token",
      "not authenticated",
      "login required",
      "bad credentials",
      "wrong password",
    ],
    headers: "WWW-Authenticate: challenge (for example Bearer)",
    body: "A problem+json; never reveal which part of the credential was wrong.",
  },
  {
    code: 403,
    reason: "Forbidden",
    when: "The caller is authenticated but not allowed to do this.",
    keywords: ["forbidden", "not allowed", "permission", "no access", "insufficient", "role", "not authorized", "not owner", "denied"],
    body: "A problem+json (consider 404 to hide existence of private resources).",
  },
  {
    code: 404,
    reason: "Not Found",
    when: "The resource does not exist (or must not be revealed).",
    keywords: ["not found", "does not exist", "missing resource", "unknown id", "no such", "cannot find", "gone missing"],
    body: "A problem+json.",
  },
  {
    code: 405,
    reason: "Method Not Allowed",
    when: "The method is not supported by this URL.",
    keywords: ["method not allowed", "wrong method", "unsupported method"],
    headers: "Allow: list of supported methods (required)",
    body: "A problem+json.",
  },
  {
    code: 406,
    reason: "Not Acceptable",
    when: "No representation matches the Accept header.",
    keywords: ["not acceptable", "accept header", "unsupported accept", "cannot produce"],
    body: "List of supported media types.",
  },
  {
    code: 408,
    reason: "Request Timeout",
    when: "The server gave up waiting for the client to finish sending the request.",
    keywords: ["request timeout", "client too slow", "upload stalled"],
    headers: "Connection: close",
    body: "Optional.",
  },
  {
    code: 409,
    reason: "Conflict",
    when: "The request conflicts with the current state: duplicate, version clash, invalid state transition.",
    keywords: [
      "conflict",
      "duplicate",
      "already exists",
      "already taken",
      "version mismatch",
      "state transition",
      "concurrent",
      "not in the right state",
    ],
    body: "A problem+json naming the conflicting state.",
  },
  {
    code: 410,
    reason: "Gone",
    when: "The resource existed and was permanently removed.",
    keywords: ["gone", "permanently removed", "retired", "deprecated endpoint removed", "expired link"],
    body: "A problem+json.",
  },
  {
    code: 412,
    reason: "Precondition Failed",
    when: "An If-Match / If-Unmodified-Since condition failed (optimistic locking).",
    keywords: ["precondition", "if-match", "optimistic", "etag mismatch", "lost update", "stale"],
    headers: "ETag of the current version",
    body: "A problem+json.",
  },
  {
    code: 413,
    reason: "Content Too Large",
    when: "The body is larger than the server accepts.",
    keywords: ["too large", "payload too large", "file too big", "body too big", "exceeds size"],
    body: "A problem+json with the limit.",
  },
  {
    code: 415,
    reason: "Unsupported Media Type",
    when: "The Content-Type of the body is not supported.",
    keywords: ["unsupported media", "content-type not supported", "wrong content type", "only json", "unsupported format"],
    headers: "Accept / Accept-Post: supported types",
    body: "A problem+json.",
  },
  {
    code: 422,
    reason: "Unprocessable Content",
    when: "The body is syntactically valid but fails validation or business rules.",
    keywords: [
      "validation",
      "invalid field",
      "invalid email",
      "required field",
      "unprocessable",
      "business rule",
      "semantic",
      "fails validation",
      "invalid value",
      "field errors",
    ],
    body: "A problem+json with a per-field errors list.",
  },
  { code: 423, reason: "Locked", when: "The resource is locked.", keywords: ["locked", "lock held"], body: "A problem+json." },
  {
    code: 428,
    reason: "Precondition Required",
    when: "The server requires a conditional request (If-Match) to prevent lost updates.",
    keywords: ["precondition required", "if-match required", "must be conditional"],
    body: "A problem+json.",
  },
  {
    code: 429,
    reason: "Too Many Requests",
    when: "The caller exceeded a rate limit.",
    keywords: ["rate limit", "too many requests", "throttle", "quota exceeded", "slow down"],
    headers: "Retry-After; RateLimit-* headers",
    body: "A problem+json with the retry hint.",
  },
  {
    code: 500,
    reason: "Internal Server Error",
    when: "An unexpected server fault.",
    keywords: ["unexpected error", "crash", "exception", "bug", "internal error", "server fault", "unhandled"],
    body: "A generic problem+json; never leak stack traces.",
  },
  {
    code: 501,
    reason: "Not Implemented",
    when: "The server does not support this functionality at all.",
    keywords: ["not implemented", "unsupported feature", "not supported by server"],
    body: "A problem+json.",
  },
  {
    code: 502,
    reason: "Bad Gateway",
    when: "An upstream service returned an invalid response.",
    keywords: ["bad gateway", "upstream invalid", "upstream error"],
    body: "A problem+json.",
  },
  {
    code: 503,
    reason: "Service Unavailable",
    when: "Temporarily overloaded or in maintenance.",
    keywords: ["unavailable", "maintenance", "overloaded", "down for", "temporarily"],
    headers: "Retry-After",
    body: "A problem+json.",
  },
  {
    code: 504,
    reason: "Gateway Timeout",
    when: "An upstream service did not answer in time.",
    keywords: ["gateway timeout", "upstream timeout", "upstream did not answer"],
    body: "A problem+json.",
  },
];
export const statusInfo = (code: number): StatusInfo | undefined => STATUS_TABLE.find((s) => s.code === code);

/* ---------------------------------------------------------------- paths and route input */

export interface RouteOp {
  method: string;
  path: string;
  op?: Record<string, unknown>;
}
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "TRACE"];
export const MAX_ROUTES = 2000;

/** Reads routes from an OpenAPI document (JSON/YAML) or from `METHOD /path` lines (a bare `/path` line is GET). */
export function parseRouteInput(text: string): { routes: RouteOp[]; doc?: Record<string, unknown> } {
  const t = text.trim();
  if (/^[{]|^openapi\s*:|^swagger\s*:|^---/.test(t)) {
    let doc: unknown;
    try {
      doc = parseYaml(t, { maxAliasCount: 100 });
    } catch (e) {
      return fail("INVALID_SPEC", ["The document is neither valid JSON nor YAML: {d}.", "ឯកសារមិនមែនជា JSON ឬ YAML ត្រឹមត្រូវទេ៖ {d}។"], {
        d: e instanceof Error ? e.message.split("\n")[0] : String(e),
      });
    }
    if (
      !doc ||
      typeof doc !== "object" ||
      Array.isArray(doc) ||
      typeof (doc as Record<string, unknown>).paths !== "object" ||
      !(doc as Record<string, unknown>).paths
    )
      return fail("INVALID_SPEC", ['The document has no "paths" object.', 'ឯកសារមិនមាន object "paths" ទេ។']);
    const routes: RouteOp[] = [];
    const paths = (doc as Record<string, unknown>).paths as Record<string, unknown>;
    for (const [p, item] of Object.entries(paths)) {
      if (!item || typeof item !== "object") continue;
      for (const [m, op] of Object.entries(item as Record<string, unknown>)) {
        if (HTTP_METHODS.includes(m.toUpperCase()) && op && typeof op === "object")
          routes.push({ method: m.toUpperCase(), path: p, op: op as Record<string, unknown> });
        if (routes.length > MAX_ROUTES) return fail("TOO_LARGE", ["More than {n} operations.", "ប្រតិបត្តិការលើស {n}។"], { n: MAX_ROUTES });
      }
    }
    return { routes, doc: doc as Record<string, unknown> };
  }
  const routes: RouteOp[] = [];
  for (const line of t.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#") || l.startsWith("//")) continue;
    const m = /^(?:(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE)\s+)?(\S+)/i.exec(l);
    if (!m) continue;
    let path = m[2];
    if (/^https?:\/\//i.test(path)) {
      try {
        const u = new URL(path);
        path = u.pathname + u.search;
      } catch {
        /* keep as is */
      }
    }
    routes.push({ method: (m[1] ?? "GET").toUpperCase(), path });
    if (routes.length > MAX_ROUTES) fail("TOO_LARGE", ["More than {n} routes.", "ផ្លូវលើស {n}។"], { n: MAX_ROUTES });
  }
  if (!routes.length)
    fail("MISSING_INPUT", [
      'Enter routes such as "GET /users/{id}" (one per line) or an OpenAPI document.',
      'សូមបញ្ចូលផ្លូវដូចជា "GET /users/{id}" (មួយបន្ទាត់ក្នុងមួយ) ឬឯកសារ OpenAPI។',
    ]);
  return { routes, doc: undefined };
}

export const isParamSeg = (s: string): boolean => /^(\{[^}]*\}|:[A-Za-z_][\w]*|<[^>]*>)$/.test(s);
export const paramName = (s: string): string => s.replace(/^[{:<]|[}>]$/g, "");
export const paramStyleOf = (s: string): "curly" | "colon" | "angle" =>
  s.startsWith("{") ? "curly" : s.startsWith(":") ? "colon" : "angle";
export const splitPath = (p: string): { segs: string[]; query: string } => {
  const i = p.indexOf("?");
  const pathOnly = i >= 0 ? p.slice(0, i) : p;
  return {
    segs: pathOnly
      .split("/")
      .filter((s, idx, a) => s !== "" || idx === 0 || idx === a.length - 1)
      .filter((s) => s !== ""),
    query: i >= 0 ? p.slice(i + 1) : "",
  };
};

export interface Finding {
  rule: string;
  severity: "error" | "warning" | "info";
  path: string;
  message: string;
  fix: string;
}
const VERBS = new Set([
  "get",
  "create",
  "delete",
  "update",
  "add",
  "remove",
  "fetch",
  "list",
  "set",
  "find",
  "read",
  "write",
  "save",
  "edit",
  "new",
  "retrieve",
  "insert",
  "destroy",
  "modify",
  "put",
  "post",
  "patch",
  "make",
  "do",
  "run",
  "show",
  "load",
  "check",
]);
const NOT_RESOURCE = new Set([
  "api",
  "rest",
  "public",
  "internal",
  "admin",
  "me",
  "search",
  "health",
  "healthz",
  "ready",
  "status",
  "metrics",
  "login",
  "logout",
  "auth",
  "oauth",
  "token",
  "tokens",
  "events",
  "stream",
  "export",
  "import",
  "batch",
  "bulk",
  "count",
  "self",
  "current",
  "latest",
  "upload",
  "download",
  "verify",
  "webhooks",
]);
const VERSION_RE = /^v\d+$/i;

/** Naming findings for one path (the rules the naming validator, the analyzer and the best-practice checker share). */
export function checkPath(rawPath: string, method?: string): Finding[] {
  const f: Finding[] = [];
  const add = (rule: string, severity: Finding["severity"], message: string, fix: string) =>
    f.push({ rule, severity, path: rawPath, message, fix });
  const qi = rawPath.indexOf("?");
  const pathOnly = qi >= 0 ? rawPath.slice(0, qi) : rawPath;
  const query = qi >= 0 ? rawPath.slice(qi + 1) : "";
  if (!pathOnly.startsWith("/")) add("leading-slash", "error", 'The path does not start with "/".', "/" + pathOnly);
  if (pathOnly.length > 1 && pathOnly.endsWith("/"))
    add(
      "trailing-slash",
      "warning",
      "The path ends with a trailing slash; /x and /x/ become two URLs.",
      pathOnly.replace(/\/+$/, "") + (query ? "?" + query : ""),
    );
  if (/\/\//.test(pathOnly)) add("double-slash", "error", 'The path contains an empty segment ("//").', pathOnly.replace(/\/{2,}/g, "/"));
  if (/%[0-9a-f]{2}/i.test(pathOnly) || /\s/.test(pathOnly))
    add(
      "encoded-chars",
      "warning",
      "The path contains spaces or percent-encoded characters; resource names should be plain ASCII words.",
      kebab(pathOnly).length
        ? "/" +
            pathOnly
              .split("/")
              .filter(Boolean)
              .map((s) => (isParamSeg(s) ? s : kebab(decodeSafe(s))))
              .join("/")
        : "/",
    );
  if (/[^\x20-\x7e]/.test(pathOnly))
    add("non-ascii", "warning", "The path contains non-ASCII characters.", "Use ASCII kebab-case names and send display text in the body.");
  const { segs } = splitPath(pathOnly);
  const params = segs.filter(isParamSeg);
  let collections = 0;
  segs.forEach((seg, i) => {
    if (isParamSeg(seg)) return;
    const base = seg.replace(/\.[A-Za-z0-9]{1,5}$/, "");
    if (base !== seg)
      add(
        "file-extension",
        "warning",
        `Segment "${seg}" has a file extension; use content negotiation (Accept) instead.`,
        pathOnly.replace(seg, base),
      );
    if (VERSION_RE.test(base)) {
      if (/[A-Z]/.test(base))
        add("case", "warning", `Version segment "${seg}" should be lower case.`, pathOnly.replace(seg, base.toLowerCase()));
      return;
    }
    if (/^v?\d+\.\d+/i.test(base))
      add(
        "version-format",
        "warning",
        `Version segment "${seg}" should be a major version such as v1.`,
        pathOnly.replace(seg, "v" + base.replace(/^v/i, "").split(".")[0]),
      );
    if (/_/.test(base))
      add(
        "underscore",
        "warning",
        `Segment "${seg}" uses underscores; URLs conventionally use hyphens.`,
        pathOnly.replace(seg, kebab(base)),
      );
    else if (/[A-Z]/.test(base))
      add(
        "case",
        "warning",
        `Segment "${seg}" is not lower-case kebab-case (URL paths are case sensitive).`,
        pathOnly.replace(seg, kebab(base)),
      );
    const ws = words(base);
    if (ws.length && VERBS.has(ws[0]) && !NOT_RESOURCE.has(ws[0]) && !(ws.length === 1 && !VERBS.has(ws[0]))) {
      const noun = ws.slice(1).join("-");
      const m = method?.toUpperCase();
      const suggestion =
        ws[0] === "get" ||
        ws[0] === "fetch" ||
        ws[0] === "list" ||
        ws[0] === "read" ||
        ws[0] === "retrieve" ||
        ws[0] === "find" ||
        ws[0] === "show"
          ? "GET"
          : ws[0] === "create" || ws[0] === "add" || ws[0] === "new" || ws[0] === "insert" || ws[0] === "make"
            ? "POST"
            : ws[0] === "delete" || ws[0] === "remove" || ws[0] === "destroy"
              ? "DELETE"
              : ws[0] === "update" || ws[0] === "edit" || ws[0] === "modify" || ws[0] === "set" || ws[0] === "save"
                ? "PATCH"
                : "an action sub-resource";
      add(
        "verb-in-path",
        "error",
        `Segment "${seg}" starts with the verb "${ws[0]}"; the HTTP method already carries the action${m ? ` (you use ${m})` : ""}.`,
        `${suggestion} ${pathOnly.replace(seg, noun ? plural(noun) : "{collection}")}`,
      );
    }
    const isLastBeforeParam = isParamSeg(segs[i + 1] ?? "") || i === segs.length - 1;
    if (
      !NOT_RESOURCE.has(base.toLowerCase()) &&
      !VERBS.has(ws[0] ?? "") &&
      ws.length &&
      isLastBeforeParam &&
      !isPlural(ws[ws.length - 1]) &&
      !UNCOUNTABLE.has(ws[ws.length - 1])
    ) {
      add(
        "singular-collection",
        "warning",
        `Collection segment "${seg}" is singular; collections are plural nouns.`,
        pathOnly.replace(seg, [...ws.slice(0, -1), plural(ws[ws.length - 1])].join("-")),
      );
    }
    if (!NOT_RESOURCE.has(base.toLowerCase()) && isParamSeg(segs[i + 1] ?? "")) collections++;
  });
  if (collections > 2)
    add(
      "nesting-depth",
      "warning",
      `The path nests ${collections} resource levels deep; deep paths couple clients to the whole hierarchy.`,
      "Keep at most 2 levels (/parents/{id}/children) and address deep resources directly (/grandchildren/{id}).",
    );
  const names = params.map(paramName);
  for (const n of names) {
    if (/-/.test(n))
      add(
        "param-case",
        "warning",
        `Path parameter "${n}" contains a hyphen, which is not a valid identifier in most frameworks.`,
        camel(n),
      );
  }
  if (names.length && new Set(names.map((n) => n)).size !== names.length)
    add("duplicate-param", "error", "The same path parameter appears twice.", "Name each parameter after its resource (userId, orderId).");
  if (query) {
    const keys = query
      .split("&")
      .map((p) => p.split("=")[0])
      .filter(Boolean);
    const styles = new Set(
      keys.map((k) => (/_/.test(k) ? "snake" : /[A-Z]/.test(k) ? "camel" : /-/.test(k) ? "kebab" : "flat")).filter((s) => s !== "flat"),
    );
    if (styles.size > 1)
      add(
        "query-case",
        "warning",
        "Query parameter names mix naming styles.",
        "Pick one style for all query parameters (camelCase or snake_case).",
      );
  }
  return f;
}

/** Cross-path consistency findings (parameter style, parameter case, query style). */
export function checkConsistency(paths: string[]): Finding[] {
  const f: Finding[] = [];
  const styles = new Set<string>();
  const cases = new Set<string>();
  for (const p of paths) {
    for (const s of splitPath(p).segs) {
      if (!isParamSeg(s)) continue;
      styles.add(paramStyleOf(s));
      const n = paramName(s);
      cases.add(/_/.test(n) ? "snake_case" : /[A-Z]/.test(n) ? "camelCase" : "lowercase");
    }
  }
  if (styles.size > 1)
    f.push({
      rule: "param-style-consistency",
      severity: "warning",
      path: "*",
      message: `Path parameters use ${[...styles].join(" and ")} syntax together.`,
      fix: "Use one syntax everywhere (OpenAPI uses {id}).",
    });
  const strong = [...cases].filter((c) => c !== "lowercase");
  if (strong.length > 1)
    f.push({
      rule: "param-case-consistency",
      severity: "warning",
      path: "*",
      message: `Path parameters mix ${strong.join(" and ")}.`,
      fix: "Use one case style for every parameter name.",
    });
  return f;
}
function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Collection/resource inventory of a route list: first static segment path -> methods. */
export function resourceOf(path: string): string {
  const { segs } = splitPath(path);
  const stat = segs.filter((s) => !isParamSeg(s) && !VERSION_RE.test(s) && !/^(api|rest)$/i.test(s));
  return stat[0] ?? "/";
}

export const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 } as const;
export const findingsText = (fs: Finding[]): string =>
  fs.length
    ? fs
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
        .map((x) => `[${x.severity.toUpperCase()}] ${x.rule}  ${x.path}\n    ${x.message}\n    fix: ${x.fix}`)
        .join("\n")
    : "";

export const E_RES: Pair = ['Enter a resource name such as "users".', 'សូមបញ្ចូលឈ្មោះ resource ដូចជា "users"។'];
