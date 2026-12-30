/* Documentation model of the API Tools: reads an OpenAPI 3.x / Swagger 2.0 document, a Postman (or any other supported) collection or a
 * plain endpoint list into one DocModel, and diffs two models. Local `$ref`s only (no network access), depth and size capped. */
import { parse as parseYaml } from "yaml";
import { ERR, fail, LIMITS } from "./spec";
import { parseCollection, requestsOf, splitUrl, type Collection } from "./postman";

export interface DParam {
  name: string;
  in: "path" | "query" | "header" | "cookie" | "body";
  required: boolean;
  type: string;
  description: string;
  example?: string;
  enumValues?: string[];
  defaultValue?: string;
}
export interface DBody {
  contentType: string;
  required: boolean;
  description: string;
  fields: DParam[];
  example?: string;
}
export interface DResponse {
  status: string;
  description: string;
  contentType?: string;
  example?: string;
  fields: DParam[];
  headers: { name: string; description: string }[];
}
export interface DEndpoint {
  method: string;
  path: string;
  summary: string;
  description: string;
  tags: string[];
  operationId?: string;
  deprecated: boolean;
  params: DParam[];
  body?: DBody;
  responses: DResponse[];
  /** Names of the security schemes; `[]` means none declared, `["none"]` an explicit public endpoint. */
  security: string[];
}
export interface DAuth {
  name: string;
  type: string;
  scheme?: string;
  bearerFormat?: string;
  in?: string;
  keyName?: string;
  description: string;
  flows: { name: string; authorizationUrl?: string; tokenUrl?: string; scopes: [string, string][] }[];
}
export interface DocModel {
  title: string;
  version: string;
  description: string;
  servers: { url: string; description: string }[];
  auth: DAuth[];
  globalSecurity: string[];
  tags: { name: string; description: string }[];
  endpoints: DEndpoint[];
  errorCodes: { code: string; message: string; status?: string }[];
  warnings: string[];
  source: "openapi" | "swagger" | "collection" | "list";
}

type J = Record<string, unknown>;
const isObj = (v: unknown): v is J => v !== null && typeof v === "object" && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const s = (v: unknown, d = ""): string => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : d);
const MAX_ENDPOINTS = 5000;

export const STATUS_TEXT: Record<string, string> = {
  "100": "Continue",
  "101": "Switching Protocols",
  "200": "OK",
  "201": "Created",
  "202": "Accepted",
  "204": "No Content",
  "206": "Partial Content",
  "301": "Moved Permanently",
  "302": "Found",
  "303": "See Other",
  "304": "Not Modified",
  "307": "Temporary Redirect",
  "308": "Permanent Redirect",
  "400": "Bad Request",
  "401": "Unauthorized",
  "402": "Payment Required",
  "403": "Forbidden",
  "404": "Not Found",
  "405": "Method Not Allowed",
  "406": "Not Acceptable",
  "408": "Request Timeout",
  "409": "Conflict",
  "410": "Gone",
  "412": "Precondition Failed",
  "413": "Payload Too Large",
  "415": "Unsupported Media Type",
  "418": "I'm a teapot",
  "422": "Unprocessable Content",
  "423": "Locked",
  "428": "Precondition Required",
  "429": "Too Many Requests",
  "431": "Request Header Fields Too Large",
  "451": "Unavailable For Legal Reasons",
  "500": "Internal Server Error",
  "501": "Not Implemented",
  "502": "Bad Gateway",
  "503": "Service Unavailable",
  "504": "Gateway Timeout",
};
export const STATUS_MEANING: Record<string, string> = {
  "400": "The request is malformed or fails validation. Fix the request; do not retry unchanged.",
  "401": "Missing, expired or invalid credentials. Authenticate again.",
  "403": "Authenticated but not allowed to do this.",
  "404": "The resource does not exist (or is hidden from you).",
  "405": "The method is not supported on this path.",
  "409": "The request conflicts with the current state of the resource.",
  "415": "The Content-Type of the request is not supported.",
  "422": "The body is well formed but semantically invalid.",
  "429": "Rate limit exceeded. Wait for Retry-After before retrying.",
  "500": "Unexpected server error. Retry later; report with the request id.",
  "502": "A gateway got an invalid answer from an upstream service.",
  "503": "The service is temporarily unavailable. Retry with backoff.",
  "504": "The upstream service did not answer in time.",
};
export const statusText = (code: string): string => STATUS_TEXT[code] ?? (/^\d{3}$/.test(code) ? "" : code);

// ------------------------------------------------------------------ OpenAPI

class Ctx {
  refs = 0;
  constructor(readonly root: J) {}
  resolve(node: unknown, stack: string[] = []): unknown {
    let cur = node;
    let hops = 0;
    while (isObj(cur) && typeof cur.$ref === "string") {
      const ref = cur.$ref;
      if (!ref.startsWith("#/")) return { description: `external reference ${ref.slice(0, 80)} (not loaded)` };
      if (stack.includes(ref) || ++hops > 20 || ++this.refs > 20_000) return { description: "circular reference" };
      stack = [...stack, ref];
      let v: unknown = this.root;
      for (const part of ref.slice(2).split("/")) {
        const k = part.replace(/~1/g, "/").replace(/~0/g, "~");
        v = isObj(v) && Object.prototype.hasOwnProperty.call(v, k) ? v[k] : undefined;
      }
      if (v === undefined) return { description: `missing reference ${ref.slice(0, 80)}` };
      cur = v;
    }
    return cur;
  }
}
function typeOf(sch: unknown, ctx: Ctx, depth = 0): string {
  const x = ctx.resolve(sch);
  if (!isObj(x) || depth > 4) return "object";
  if (Array.isArray(x.oneOf) || Array.isArray(x.anyOf))
    return (
      arr(x.oneOf ?? x.anyOf)
        .slice(0, 4)
        .map((e) => typeOf(e, ctx, depth + 1))
        .join(" | ") || "object"
    );
  if (Array.isArray(x.allOf)) return "object";
  const t = Array.isArray(x.type) ? x.type.map((e) => s(e)).join(" | ") : s(x.type);
  if (t === "array") return `array<${typeOf(x.items, ctx, depth + 1)}>`;
  if (t) return x.format ? `${t} (${s(x.format)})` : t;
  return x.properties ? "object" : "any";
}
export function exampleOf(sch: unknown, ctx: Ctx, depth = 0, stack: string[] = []): unknown {
  const node = sch;
  if (isObj(node) && typeof node.$ref === "string") {
    if (stack.includes(node.$ref)) return {};
    stack = [...stack, node.$ref];
  }
  const x = ctx.resolve(node);
  if (!isObj(x) || depth > 6) return null;
  if (x.example !== undefined) return x.example;
  if (Array.isArray(x.examples) && x.examples.length) return x.examples[0];
  if (x.default !== undefined) return x.default;
  if (Array.isArray(x.enum) && x.enum.length) return x.enum[0];
  if (Array.isArray(x.allOf)) {
    const o: J = {};
    for (const p of x.allOf) {
      const e = exampleOf(p, ctx, depth + 1, stack);
      if (isObj(e)) Object.assign(o, e);
    }
    return o;
  }
  if (Array.isArray(x.oneOf) || Array.isArray(x.anyOf)) return exampleOf(arr(x.oneOf ?? x.anyOf)[0], ctx, depth + 1, stack);
  const t = Array.isArray(x.type) ? s(x.type[0]) : s(x.type);
  if (t === "object" || x.properties) {
    const o: J = {};
    let n = 0;
    for (const [k, v] of Object.entries(isObj(x.properties) ? x.properties : {})) {
      if (n++ >= 40) break;
      Object.defineProperty(o, k, { value: exampleOf(v, ctx, depth + 1, stack), enumerable: true, writable: true, configurable: true });
    }
    return o;
  }
  if (t === "array") return [exampleOf(x.items, ctx, depth + 1, stack)];
  if (t === "integer") return 1;
  if (t === "number") return 1.5;
  if (t === "boolean") return true;
  const f = s(x.format);
  if (f === "date-time") return "2024-01-01T00:00:00Z";
  if (f === "date") return "2024-01-01";
  if (f === "uuid") return "3fa85f64-5717-4562-b3fc-2c963f66afa6";
  if (f === "email") return "user@example.com";
  if (f === "uri") return "https://example.com";
  return "string";
}
function fieldsOf(sch: unknown, ctx: Ctx): DParam[] {
  const x0 = ctx.resolve(sch);
  let x = x0;
  if (isObj(x) && x.type === "array") x = ctx.resolve(x.items);
  if (!isObj(x)) return [];
  const props: J = {};
  const req = new Set<string>();
  const collect = (n: unknown, d: number) => {
    const r = ctx.resolve(n);
    if (!isObj(r) || d > 4) return;
    for (const p of arr(r.allOf)) collect(p, d + 1);
    for (const [k, v] of Object.entries(isObj(r.properties) ? r.properties : {}))
      Object.defineProperty(props, k, { value: v, enumerable: true, writable: true, configurable: true });
    for (const k of arr(r.required)) req.add(s(k));
  };
  collect(x, 0);
  return Object.entries(props)
    .slice(0, 200)
    .map(([name, v]) => {
      const r = ctx.resolve(v);
      const o = isObj(r) ? r : {};
      return {
        name,
        in: "body" as const,
        required: req.has(name),
        type: typeOf(v, ctx),
        description: s(o.description),
        ...(o.example !== undefined ? { example: JSON.stringify(o.example) } : {}),
        ...(Array.isArray(o.enum) ? { enumValues: o.enum.map((e) => s(e)) } : {}),
        ...(o.default !== undefined ? { defaultValue: JSON.stringify(o.default) } : {}),
      };
    });
}
const json = (v: unknown): string => JSON.stringify(v, null, 2);
function mediaOf(content: unknown, ctx: Ctx): { ct: string; schema: unknown; example?: unknown } | null {
  if (!isObj(content)) return null;
  const keys = Object.keys(content);
  const ct = keys.find((k) => /json/.test(k)) ?? keys[0];
  if (!ct) return null;
  const m = ctx.resolve(content[ct]);
  if (!isObj(m)) return { ct, schema: undefined };
  let example: unknown = m.example;
  if (example === undefined && isObj(m.examples)) {
    const first = ctx.resolve(Object.values(m.examples)[0]);
    if (isObj(first)) example = first.value;
  }
  return { ct, schema: m.schema, example };
}
function paramOf(p: unknown, ctx: Ctx, v2: boolean): DParam | null {
  const r = ctx.resolve(p);
  if (!isObj(r) || !r.name) return null;
  const inn = s(r.in);
  if (!["path", "query", "header", "cookie"].includes(inn)) return null;
  const sch = v2 ? r : r.schema;
  const sr = ctx.resolve(sch);
  const so = isObj(sr) ? sr : {};
  const ex =
    r.example ?? so.example ?? (isObj(r.examples) ? (ctx.resolve(Object.values(r.examples)[0]) as J | undefined)?.value : undefined);
  return {
    name: s(r.name),
    in: inn as DParam["in"],
    required: r.required === true || inn === "path",
    type: sch ? typeOf(sch, ctx) : s(r.type, "string"),
    description: s(r.description),
    ...(ex !== undefined ? { example: typeof ex === "string" ? ex : JSON.stringify(ex) } : {}),
    ...(Array.isArray(so.enum) ? { enumValues: so.enum.map((e) => s(e)) } : {}),
    ...(so.default !== undefined ? { defaultValue: typeof so.default === "string" ? so.default : JSON.stringify(so.default) } : {}),
  };
}
const OAS_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

export function modelFromOpenApi(doc: J): DocModel {
  const v2 = typeof doc.swagger === "string";
  const ctx = new Ctx(doc);
  const info = isObj(doc.info) ? doc.info : {};
  const m: DocModel = {
    title: s(info.title, "API"),
    version: s(info.version, "1.0.0"),
    description: s(info.description),
    servers: [],
    auth: [],
    globalSecurity: [],
    tags: arr(doc.tags)
      .filter(isObj)
      .map((t) => ({ name: s(t.name), description: s(t.description) })),
    endpoints: [],
    errorCodes: [],
    warnings: [],
    source: v2 ? "swagger" : "openapi",
  };
  if (v2) {
    const scheme = arr(doc.schemes)[0] ? s(arr(doc.schemes)[0]) : "https";
    if (doc.host) m.servers.push({ url: `${scheme}://${s(doc.host)}${s(doc.basePath)}`, description: "" });
  } else
    for (const sv of arr(doc.servers).filter(isObj).slice(0, 20)) {
      let url = s(sv.url);
      const vars = isObj(sv.variables) ? sv.variables : {};
      for (const [k, v] of Object.entries(vars)) url = url.split(`{${k}}`).join(s(isObj(v) ? v.default : ""));
      m.servers.push({ url, description: s(sv.description) });
    }
  const comp = isObj(doc.components) ? doc.components : {};
  const defs = v2
    ? isObj(doc.securityDefinitions)
      ? doc.securityDefinitions
      : {}
    : isObj(comp.securitySchemes)
      ? comp.securitySchemes
      : {};
  for (const [name, raw] of Object.entries(defs)) {
    const d = ctx.resolve(raw);
    if (!isObj(d)) continue;
    const t = s(d.type);
    const a: DAuth = { name, type: v2 && t === "basic" ? "http" : t, description: s(d.description), flows: [] };
    if (v2 && t === "basic") a.scheme = "basic";
    if (t === "http") {
      a.scheme = s(d.scheme);
      if (d.bearerFormat) a.bearerFormat = s(d.bearerFormat);
    }
    if (t === "apiKey") {
      a.in = s(d.in);
      a.keyName = s(d.name);
    }
    if (t === "oauth2") {
      const flows: [string, J][] = v2
        ? [[s(d.flow), d]]
        : Object.entries(isObj(d.flows) ? d.flows : {}).filter((e): e is [string, J] => isObj(e[1]));
      for (const [fname, f] of flows)
        a.flows.push({
          name: fname,
          ...(f.authorizationUrl ? { authorizationUrl: s(f.authorizationUrl) } : {}),
          ...(f.tokenUrl ? { tokenUrl: s(f.tokenUrl) } : {}),
          scopes: Object.entries(isObj(f.scopes) ? f.scopes : {}).map(([k, v]) => [k, s(v)] as [string, string]),
        });
    }
    m.auth.push(a);
  }
  const secNames = (sec: unknown): string[] =>
    arr(sec)
      .filter(isObj)
      .flatMap((o) => (Object.keys(o).length ? Object.keys(o) : ["none"]));
  m.globalSecurity = secNames(doc.security);
  const paths = isObj(doc.paths) ? doc.paths : {};
  for (const [path, rawItem] of Object.entries(paths)) {
    const item = ctx.resolve(rawItem);
    if (!isObj(item)) continue;
    for (const meth of OAS_METHODS) {
      const op = item[meth];
      if (!isObj(op)) continue;
      if (m.endpoints.length >= MAX_ENDPOINTS) {
        m.warnings.push(`Only the first ${MAX_ENDPOINTS} operations were read.`);
        break;
      }
      const params = [...arr(item.parameters), ...arr(op.parameters)].map((p) => paramOf(p, ctx, v2)).filter((p): p is DParam => !!p);
      const seen = new Map<string, DParam>();
      for (const p of params) seen.set(`${p.in}:${p.name}`, p);
      const ep: DEndpoint = {
        method: meth.toUpperCase(),
        path,
        summary: s(op.summary),
        description: s(op.description),
        tags: arr(op.tags).map((t) => s(t)),
        ...(op.operationId ? { operationId: s(op.operationId) } : {}),
        deprecated: op.deprecated === true,
        params: [...seen.values()],
        responses: [],
        security: op.security === undefined ? [] : secNames(op.security),
      };
      if (v2) {
        const bodyP = [...arr(item.parameters), ...arr(op.parameters)].map((p) => ctx.resolve(p)).find((p) => isObj(p) && p.in === "body");
        const consumes = arr(op.consumes ?? doc.consumes).map((c) => s(c));
        if (isObj(bodyP))
          ep.body = {
            contentType: consumes[0] ?? "application/json",
            required: bodyP.required === true,
            description: s(bodyP.description),
            fields: fieldsOf(bodyP.schema, ctx),
            example: json(exampleOf(bodyP.schema, ctx)),
          };
        else {
          const form = [...arr(item.parameters), ...arr(op.parameters)]
            .map((p) => ctx.resolve(p))
            .filter((p): p is J => isObj(p) && p.in === "formData");
          if (form.length)
            ep.body = {
              contentType: consumes[0] ?? "application/x-www-form-urlencoded",
              required: form.some((f) => f.required === true),
              description: "",
              fields: form.map((f) => ({
                name: s(f.name),
                in: "body",
                required: f.required === true,
                type: s(f.type, "string"),
                description: s(f.description),
              })),
            };
        }
      } else {
        const rb = ctx.resolve(op.requestBody);
        if (isObj(rb)) {
          const media = mediaOf(rb.content, ctx);
          if (media)
            ep.body = {
              contentType: media.ct,
              required: rb.required === true,
              description: s(rb.description),
              fields: fieldsOf(media.schema, ctx),
              ...(media.schema || media.example !== undefined ? { example: json(media.example ?? exampleOf(media.schema, ctx)) } : {}),
            };
        }
      }
      const resp = isObj(op.responses) ? op.responses : {};
      for (const [status, raw] of Object.entries(resp)) {
        const r = ctx.resolve(raw);
        if (!isObj(r)) continue;
        const media = v2
          ? r.schema
            ? {
                ct: arr(op.produces ?? doc.produces)[0] ? s(arr(op.produces ?? doc.produces)[0]) : "application/json",
                schema: r.schema,
                example: isObj(r.examples) ? Object.values(r.examples)[0] : undefined,
              }
            : null
          : mediaOf(r.content, ctx);
        const dr: DResponse = {
          status,
          description: s(r.description),
          fields: media ? fieldsOf(media.schema, ctx) : [],
          headers: Object.entries(isObj(r.headers) ? r.headers : {}).map(([name, h]) => ({
            name,
            description: s((ctx.resolve(h) as J | undefined)?.description),
          })),
        };
        if (media) {
          dr.contentType = media.ct;
          if (media.schema || media.example !== undefined) dr.example = json(media.example ?? exampleOf(media.schema, ctx));
        }
        ep.responses.push(dr);
      }
      m.endpoints.push(ep);
    }
  }
  const tagNames = new Set(m.tags.map((t) => t.name));
  for (const e of m.endpoints)
    for (const t of e.tags)
      if (!tagNames.has(t)) {
        tagNames.add(t);
        m.tags.push({ name: t, description: "" });
      }
  return m;
}

// ------------------------------------------------------------------ collections and lists

export function modelFromCollection(c: Collection): DocModel {
  const m: DocModel = {
    title: c.name,
    version: "1.0.0",
    description: c.description ?? "",
    servers: [],
    auth: [],
    globalSecurity: [],
    tags: [],
    endpoints: [],
    errorCodes: [],
    warnings: [...c.warnings],
    source: "collection",
  };
  const bases = new Set<string>();
  const authNames = new Map<string, DAuth>();
  const noteAuth = (a: Collection["auth"]): string[] => {
    if (!a || a.type === "none" || a.type === "inherit") return [];
    const name =
      a.type === "bearer"
        ? "bearerAuth"
        : a.type === "basic"
          ? "basicAuth"
          : a.type === "apikey"
            ? "apiKeyAuth"
            : `${a.other ?? "custom"}Auth`;
    if (!authNames.has(name))
      authNames.set(
        name,
        a.type === "bearer"
          ? { name, type: "http", scheme: "bearer", description: "", flows: [] }
          : a.type === "basic"
            ? { name, type: "http", scheme: "basic", description: "", flows: [] }
            : a.type === "apikey"
              ? { name, type: "apiKey", in: a.in ?? "header", keyName: a.key ?? "X-API-Key", description: "", flows: [] }
              : { name, type: a.other ?? "other", description: "", flows: [] },
      );
    return [name];
  };
  m.globalSecurity = noteAuth(c.auth);
  const tags = new Set<string>();
  for (const { item, path } of requestsOf(c)) {
    const u = splitUrl(item.url);
    let p = "/" + u.path.join("/");
    if (u.host) bases.add(`${u.protocol ? u.protocol + "://" : ""}${u.host}`);
    if (!u.host && !u.protocol) p = item.url.startsWith("/") ? item.url.split("?")[0] : p;
    const ep: DEndpoint = {
      method: item.method,
      path: p.replace(/:(\w+)/g, "{$1}") || "/",
      summary: item.name,
      description: (item.description ?? "")
        .split("\n")
        .filter((l) => !/^\s*@assert\s/.test(l))
        .join("\n")
        .trim(),
      tags: path.length ? [path[0]] : [],
      deprecated: false,
      params: [],
      responses: [],
      security: noteAuth(item.auth),
    };
    for (const q of u.query)
      ep.params.push({
        name: q.key,
        in: "query",
        required: false,
        type: "string",
        description: "",
        ...(q.value ? { example: q.value } : {}),
      });
    for (const h of item.headers.filter((x) => x.enabled && !/^(content-type|authorization|accept)$/i.test(x.name)))
      ep.params.push({
        name: h.name,
        in: "header",
        required: true,
        type: "string",
        description: h.description ?? "",
        ...(h.value ? { example: h.value } : {}),
      });
    for (const seg of u.path)
      if (/^\{\{.*\}\}$|^:/.test(seg) && !seg.startsWith("{{"))
        ep.params.push({ name: seg.slice(1), in: "path", required: true, type: "string", description: "" });
    for (const pm of ep.path.matchAll(/\{(\w+)\}/g))
      if (!ep.params.some((x) => x.in === "path" && x.name === pm[1]))
        ep.params.push({ name: pm[1], in: "path", required: true, type: "string", description: "" });
    const b = item.body;
    if (b.mode === "json" || b.mode === "raw" || b.mode === "text" || b.mode === "xml") {
      let fields: DParam[] = [];
      let example = b.text ?? "";
      try {
        const j: unknown = JSON.parse(b.text ?? "");
        example = json(j);
        if (isObj(j))
          fields = Object.entries(j)
            .slice(0, 100)
            .map(([name, v]) => ({
              name,
              in: "body" as const,
              required: true,
              type: Array.isArray(v) ? "array" : v === null ? "null" : typeof v,
              description: "",
            }));
      } catch {
        /* keep text */
      }
      ep.body = {
        contentType: b.mode === "json" ? "application/json" : b.mode === "xml" ? "application/xml" : "text/plain",
        required: true,
        description: "",
        fields,
        example,
      };
    } else if (b.mode === "urlencoded" || b.mode === "formdata")
      ep.body = {
        contentType: b.mode === "urlencoded" ? "application/x-www-form-urlencoded" : "multipart/form-data",
        required: true,
        description: "",
        fields: (b.fields ?? []).map((f) => ({
          name: f.name,
          in: "body" as const,
          required: f.enabled,
          type: f.kind === "file" ? "file" : "string",
          description: f.description ?? "",
          ...(f.kind === "file" ? {} : f.value ? { example: f.value } : {}),
        })),
      };
    for (const t of ep.tags) tags.add(t);
    const st = item.asserts.map((a) => /^status\s*==\s*(\d{3})$/.exec(a)?.[1]).find(Boolean);
    if (st) ep.responses.push({ status: st, description: statusText(st), fields: [], headers: [] });
    m.endpoints.push(ep);
  }
  m.servers = [...bases].slice(0, 5).map((url) => ({ url, description: "" }));
  const base = c.variables.find((v) => /^(base_?url|host|url|server)$/i.test(v.key));
  if (base && !m.servers.length) m.servers.push({ url: base.value, description: `{{${base.key}}}` });
  m.tags = [...tags].map((name) => ({ name, description: "" }));
  m.auth = [...authNames.values()];
  m.warnings.push("A collection has no response schemas: only the statuses asserted with `status == N` are listed.");
  return m;
}
export function modelFromList(text: string): DocModel {
  const m: DocModel = {
    title: "API",
    version: "1.0.0",
    description: "",
    servers: [],
    auth: [],
    globalSecurity: [],
    tags: [],
    endpoints: [],
    errorCodes: [],
    warnings: [],
    source: "list",
  };
  const auths = new Map<string, DAuth>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const meta = /^(title|version|server|description)\s*:\s*(.+)$/i.exec(line);
    if (meta && !/^\w+\s+\//.test(line)) {
      const k = meta[1].toLowerCase();
      if (k === "title") m.title = meta[2].trim();
      else if (k === "version") m.version = meta[2].trim();
      else if (k === "description") m.description = meta[2].trim();
      else m.servers.push({ url: meta[2].trim(), description: "" });
      continue;
    }
    const segs = line.split(/\s+\|\s+/);
    const head = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE)\s+(\S+)(?:\s+-\s+(.+))?$/i.exec(segs[0]);
    if (!head) {
      m.warnings.push(`Line skipped (not "METHOD /path - summary"): ${line.slice(0, 60)}`);
      continue;
    }
    if (m.endpoints.length >= MAX_ENDPOINTS) break;
    const ep: DEndpoint = {
      method: head[1].toUpperCase(),
      path: head[2].split("?")[0].replace(/:(\w+)/g, "{$1}"),
      summary: (head[3] ?? "").trim(),
      description: "",
      tags: [],
      deprecated: false,
      params: [],
      responses: [],
      security: [],
    };
    for (const pm of ep.path.matchAll(/\{(\w+)\}/g))
      ep.params.push({ name: pm[1], in: "path", required: true, type: "string", description: "" });
    const q = head[2].split("?")[1];
    if (q)
      for (const kvp of q.split("&"))
        ep.params.push({
          name: kvp.split("=")[0],
          in: "query",
          required: false,
          type: "string",
          description: "",
          ...(kvp.includes("=") ? { example: kvp.split("=").slice(1).join("=") } : {}),
        });
    for (const seg of segs.slice(1)) {
      const mm = /^(\w+)\s*:\s*(.*)$/.exec(seg.trim());
      if (!mm) continue;
      const k = mm[1].toLowerCase();
      const v = mm[2].trim();
      if (k === "query")
        for (const n of v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean))
          ep.params.push({ name: n.replace(/\*$/, ""), in: "query", required: n.endsWith("*"), type: "string", description: "" });
      else if (k === "header")
        for (const n of v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean))
          ep.params.push({ name: n, in: "header", required: true, type: "string", description: "" });
      else if (k === "body") {
        let fields: DParam[] = [];
        let example = v;
        try {
          const j: unknown = JSON.parse(v);
          example = json(j);
          if (isObj(j))
            fields = Object.entries(j).map(([name, x]) => ({
              name,
              in: "body" as const,
              required: true,
              type: Array.isArray(x) ? "array" : x === null ? "null" : typeof x,
              description: "",
            }));
        } catch {
          /* plain text body */
        }
        ep.body = { contentType: "application/json", required: true, description: "", fields, example };
      } else if (k === "auth") {
        const name = /bearer/i.test(v) ? "bearerAuth" : /basic/i.test(v) ? "basicAuth" : /key/i.test(v) ? "apiKeyAuth" : "customAuth";
        if (!auths.has(name))
          auths.set(
            name,
            name === "bearerAuth"
              ? { name, type: "http", scheme: "bearer", bearerFormat: "JWT", description: "", flows: [] }
              : name === "basicAuth"
                ? { name, type: "http", scheme: "basic", description: "", flows: [] }
                : { name, type: "apiKey", in: "header", keyName: "X-API-Key", description: "", flows: [] },
          );
        ep.security = [name];
      } else if (k === "status")
        for (const part of v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)) {
          const sm = /^(\d{3}|default)\s*(.*)$/.exec(part);
          if (sm) ep.responses.push({ status: sm[1], description: sm[2] || statusText(sm[1]), fields: [], headers: [] });
        }
      else if (k === "tag")
        ep.tags = v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
      else if (k === "deprecated") ep.deprecated = /^(true|yes|1)$/i.test(v);
      else if (k === "description") ep.description = v;
    }
    m.endpoints.push(ep);
  }
  if (!m.endpoints.length)
    fail("NO_ENDPOINTS", [
      "No endpoint found. Use lines like `GET /users - List users` or paste an OpenAPI / Postman document.",
      "រកមិនឃើញ endpoint ទេ។ ប្រើបន្ទាត់ដូច `GET /users - List users` ឬបិទភ្ជាប់ឯកសារ OpenAPI / Postman។",
    ]);
  m.auth = [...auths.values()];
  const tagSet = new Set<string>();
  for (const e of m.endpoints) for (const t of e.tags) tagSet.add(t);
  m.tags = [...tagSet].map((name) => ({ name, description: "" }));
  return m;
}

/** Reads any documentation source (OpenAPI/Swagger JSON or YAML, a collection of any supported format, or an endpoint list). */
export function loadDocModel(text: string): DocModel {
  if (text.length > LIMITS.inputChars) fail("TOO_LARGE", ERR.tooLarge, { limit: String(LIMITS.inputChars) });
  if (!text.trim()) return fail("MISSING_INPUT", ERR.empty);
  let doc: unknown;
  const t = text.trim();
  if (t.startsWith("{")) {
    try {
      doc = JSON.parse(t);
    } catch (e) {
      return fail("INVALID_JSON", ERR.badJson, { detail: e instanceof Error ? e.message : String(e) });
    }
  } else if (/^\s*(openapi|swagger)\s*:/m.test(t)) {
    try {
      doc = parseYaml(t, { maxAliasCount: 50 });
    } catch (e) {
      return fail("INVALID_YAML", ["The YAML is not valid: {detail}.", "YAML មិនត្រឹមត្រូវ៖ {detail}។"], {
        detail: e instanceof Error ? e.message.slice(0, 120) : String(e),
      });
    }
  }
  if (isObj(doc) && (typeof doc.openapi === "string" || typeof doc.swagger === "string")) return modelFromOpenApi(doc);
  if (isObj(doc) && isObj(doc.paths)) return modelFromOpenApi(doc);
  try {
    if (isObj(doc) || /^----- file: |^(###|@\w)/m.test(t)) {
      const { collection } = parseCollection(text, "auto");
      return modelFromCollection(collection);
    }
  } catch {
    /* fall through to the list reader */
  }
  return modelFromList(text);
}

// ------------------------------------------------------------------ diff

export interface ModelChange {
  type: "added" | "removed" | "changed" | "deprecated";
  breaking: boolean;
  endpoint: string;
  text: string;
  method?: string;
  path?: string;
}
const epKey = (e: DEndpoint): string => `${e.method} ${e.path}`;
export function diffModels(a: DocModel, b: DocModel): ModelChange[] {
  const out: ModelChange[] = [];
  const A = new Map(a.endpoints.map((e) => [epKey(e), e]));
  const B = new Map(b.endpoints.map((e) => [epKey(e), e]));
  for (const [k, e] of B)
    if (!A.has(k))
      out.push({
        type: "added",
        breaking: false,
        endpoint: k,
        text: `New endpoint ${k}${e.summary ? ` - ${e.summary}` : ""}`,
        method: e.method,
        path: e.path,
      });
  for (const [k, e] of A)
    if (!B.has(k))
      out.push({ type: "removed", breaking: true, endpoint: k, text: `Endpoint ${k} was removed`, method: e.method, path: e.path });
  for (const [k, n] of B) {
    const o = A.get(k);
    if (!o) continue;
    const add = (type: ModelChange["type"], breaking: boolean, text: string) =>
      out.push({ type, breaking, endpoint: k, text, method: n.method, path: n.path });
    if (!o.deprecated && n.deprecated) add("deprecated", false, `${k} is now deprecated`);
    if (o.deprecated && !n.deprecated) add("changed", false, `${k} is no longer deprecated`);
    const pk = (p: DParam): string => `${p.in}:${p.name}`;
    const op = new Map(o.params.map((p) => [pk(p), p]));
    const np = new Map(n.params.map((p) => [pk(p), p]));
    for (const [pkey, p] of np) {
      const q = op.get(pkey);
      if (!q)
        add(
          p.required ? "changed" : "added",
          p.required,
          `${k}: new ${p.required ? "required" : "optional"} ${p.in} parameter "${p.name}" (${p.type})`,
        );
      else {
        if (!q.required && p.required) add("changed", true, `${k}: ${p.in} parameter "${p.name}" is now required`);
        if (q.required && !p.required) add("changed", false, `${k}: ${p.in} parameter "${p.name}" is now optional`);
        if (q.type !== p.type) add("changed", true, `${k}: ${p.in} parameter "${p.name}" changed type ${q.type} -> ${p.type}`);
      }
    }
    for (const [pkey, p] of op) if (!np.has(pkey)) add("removed", true, `${k}: ${p.in} parameter "${p.name}" was removed`);
    if (!o.body && n.body)
      add("changed", n.body.required, `${k}: a ${n.body.required ? "required " : ""}request body (${n.body.contentType}) was added`);
    if (o.body && !n.body) add("removed", true, `${k}: the request body was removed`);
    if (o.body && n.body) {
      if (o.body.contentType !== n.body.contentType)
        add("changed", true, `${k}: body content type ${o.body.contentType} -> ${n.body.contentType}`);
      const of = new Map(o.body.fields.map((f) => [f.name, f]));
      const nf = new Map(n.body.fields.map((f) => [f.name, f]));
      for (const [name, f] of nf) {
        const q = of.get(name);
        if (!q) add("changed", f.required, `${k}: ${f.required ? "required" : "optional"} body field "${name}" (${f.type}) was added`);
        else if (q.type !== f.type) add("changed", true, `${k}: body field "${name}" changed type ${q.type} -> ${f.type}`);
        else if (!q.required && f.required) add("changed", true, `${k}: body field "${name}" is now required`);
      }
      for (const name of of.keys()) if (!nf.has(name)) add("removed", true, `${k}: body field "${name}" was removed`);
    }
    const or = new Set(o.responses.map((r) => r.status));
    const nr = new Set(n.responses.map((r) => r.status));
    for (const st of nr) if (!or.has(st)) add("added", false, `${k}: new response ${st}`);
    for (const st of or) if (!nr.has(st)) add("removed", /^2/.test(st), `${k}: response ${st} was removed`);
    for (const r of n.responses) {
      const q = o.responses.find((x) => x.status === r.status);
      if (!q) continue;
      const qf = new Map(q.fields.map((f) => [f.name, f]));
      const rf = new Map(r.fields.map((f) => [f.name, f]));
      for (const name of qf.keys())
        if (!rf.has(name) && /^2/.test(r.status)) add("removed", true, `${k}: response ${r.status} field "${name}" was removed`);
      for (const [name, f] of rf) {
        const x = qf.get(name);
        if (x && x.type !== f.type) add("changed", true, `${k}: response ${r.status} field "${name}" changed type ${x.type} -> ${f.type}`);
        if (!x && qf.size) add("added", false, `${k}: response ${r.status} has a new field "${name}"`);
      }
    }
    if (JSON.stringify([...o.security].sort()) !== JSON.stringify([...n.security].sort()))
      add("changed", true, `${k}: security changed (${o.security.join(", ") || "inherited"} -> ${n.security.join(", ") || "inherited"})`);
    if (o.summary !== n.summary && n.summary) add("changed", false, `${k}: summary is now "${n.summary}"`);
  }
  if (a.version !== b.version)
    out.push({ type: "changed", breaking: false, endpoint: "(api)", text: `API version ${a.version} -> ${b.version}` });
  return out;
}

/** Changes pasted as lines: `added: ...`, `changed: ...`, `removed: ...`, `deprecated: ...`, `fixed: ...`, `security: ...` (a `!` after the type marks it breaking). */
export function parseChangeList(
  text: string,
): { type: "added" | "changed" | "deprecated" | "removed" | "fixed" | "security"; breaking: boolean; text: string }[] {
  const out: { type: "added" | "changed" | "deprecated" | "removed" | "fixed" | "security"; breaking: boolean; text: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:[-*]\s*)?(added|add|new|changed|change|deprecated|removed|remove|fixed|fix|security)(!?)\s*:\s*(.+)$/i.exec(raw);
    if (!m) continue;
    const k = m[1].toLowerCase();
    const type =
      k.startsWith("add") || k === "new"
        ? "added"
        : k.startsWith("change")
          ? "changed"
          : k.startsWith("deprec")
            ? "deprecated"
            : k.startsWith("remove")
              ? "removed"
              : k.startsWith("fix")
                ? "fixed"
                : "security";
    out.push({ type, breaking: m[2] === "!" || type === "removed", text: m[3].trim() });
  }
  return out;
}
