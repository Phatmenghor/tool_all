/* API collection model of the API Tools: one normalised model with real readers and writers for Postman Collection v2.0/v2.1 and
 * Postman environments, Insomnia v4 (JSON) and v5 (YAML), Bruno (.bru files, bruno.json, bundled), Thunder Client, `.http` / `.rest`
 * files and HAR 1.2. Pure text in, text out: nothing is executed or sent. Scripts are carried as text and NEVER run. */
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { ERR, fail, LIMITS, type Pair } from "./spec";
import { isSecretName } from "./vars";

export type CollectionFormat = "postman" | "insomnia" | "insomnia5" | "bruno" | "thunder" | "http" | "har";
export const COLLECTION_FORMATS: readonly CollectionFormat[] = ["postman", "insomnia", "insomnia5", "bruno", "thunder", "http", "har"];
export const FORMAT_LABEL: Record<CollectionFormat, string> = {
  postman: "Postman Collection v2.1",
  insomnia: "Insomnia v4 export (JSON)",
  insomnia5: "Insomnia v5 (YAML)",
  bruno: "Bruno (.bru files bundle)",
  thunder: "Thunder Client",
  http: ".http / .rest file",
  har: "HAR 1.2",
};

export const MAX_DEPTH = 32;
export const MAX_NODES = 20_000;

export interface CKV {
  name: string;
  value: string;
  enabled: boolean;
  description?: string;
}
export interface CField extends CKV {
  kind: "text" | "file";
  contentType?: string;
}
export interface CBody {
  mode: "none" | "raw" | "json" | "xml" | "text" | "urlencoded" | "formdata" | "graphql" | "file";
  text?: string;
  fields?: CField[];
}
export interface CAuth {
  type: "none" | "inherit" | "bearer" | "basic" | "apikey" | "other";
  token?: string;
  username?: string;
  password?: string;
  key?: string;
  value?: string;
  in?: "header" | "query";
  /** Original type name for `other` (digest, oauth2, awsv4 ...): kept as text, not converted. */
  other?: string;
}
export interface CEvent {
  listen: "prerequest" | "test";
  script: string;
}
export interface CItem {
  id: string;
  name: string;
  kind: "folder" | "request";
  description?: string;
  children: CItem[];
  method: string;
  url: string;
  headers: CKV[];
  body: CBody;
  auth?: CAuth;
  events: CEvent[];
  /** Assertion lines (`status == 200`, `body contains ok` ...) used by the collection test runner. */
  asserts: string[];
}
export interface CVar {
  key: string;
  value: string;
  secret: boolean;
  enabled: boolean;
  description?: string;
}
export interface CEnvironment {
  name: string;
  variables: CVar[];
}
export interface Collection {
  name: string;
  description?: string;
  items: CItem[];
  variables: CVar[];
  auth?: CAuth;
  events: CEvent[];
  environments: CEnvironment[];
  warnings: string[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : d);
const own = (o: Json, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
/** Sets a key on a plain object even when it is `__proto__` (no prototype pollution). */
export function put(o: Record<string, unknown>, k: string, v: unknown): void {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
}

export const bad = (detail: string): never =>
  fail("BAD_COLLECTION", ["The collection cannot be read: {detail}.", "មិនអាចអានបណ្តុំបានទេ៖ {detail}។"], { detail });

export function fnv(s: string): string {
  let h = 0x811c9dc5;
  let g = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
    g = Math.imul(g ^ s.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return h.toString(16).padStart(8, "0") + g.toString(16).padStart(8, "0");
}
const uuidFrom = (s: string): string => {
  const a = fnv(s) + fnv(s + "#") + fnv("#" + s);
  return `${a.slice(0, 8)}-${a.slice(8, 12)}-4${a.slice(13, 16)}-8${a.slice(17, 20)}-${a.slice(20, 32)}`;
};

export const emptyBody = (): CBody => ({ mode: "none" });
export function newItem(kind: "folder" | "request", name: string): CItem {
  return { id: "", name, kind, children: [], method: "GET", url: "", headers: [], body: emptyBody(), events: [], asserts: [] };
}
export const newCollection = (name: string): Collection => ({ name, items: [], variables: [], events: [], environments: [], warnings: [] });

/** Visits every node (depth first). Throws a bilingual error beyond the depth / node limits (hostile or circular input). */
export function walk(
  items: CItem[],
  cb: (item: CItem, path: string[], depth: number) => void,
  path: string[] = [],
  depth = 0,
  counter = { n: 0 },
): void {
  if (depth > MAX_DEPTH)
    fail("TOO_DEEP", ["Folders are nested deeper than {max} levels.", "ថតត្រូវបានដាក់ជ្រៅជាង {max} កម្រិត។"], { max: MAX_DEPTH });
  for (const it of items) {
    if (++counter.n > MAX_NODES) fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
    cb(it, path, depth);
    if (it.kind === "folder") walk(it.children, cb, [...path, it.name], depth + 1, counter);
  }
}
export function requestsOf(c: Collection): { item: CItem; path: string[] }[] {
  const out: { item: CItem; path: string[] }[] = [];
  walk(c.items, (item, path) => {
    if (item.kind === "request") out.push({ item, path });
  });
  return out;
}
export function countOf(c: Collection): { folders: number; requests: number; maxDepth: number } {
  let folders = 0;
  let requests = 0;
  let maxDepth = 0;
  walk(c.items, (it, _p, d) => {
    if (it.kind === "folder") folders++;
    else requests++;
    maxDepth = Math.max(maxDepth, d + 1);
  });
  return { folders, requests, maxDepth };
}
export function cloneCollection(c: Collection): Collection {
  return JSON.parse(JSON.stringify(c)) as Collection;
}

/** Ensures every item has a unique id (duplicates are renamed and reported). Deterministic. */
export function ensureIds(c: Collection): string[] {
  const seen = new Set<string>();
  const dup: string[] = [];
  walk(c.items, (it, path) => {
    let id = it.id;
    if (!id || seen.has(id)) {
      if (id) dup.push(id);
      id = "~" + fnv([...path, it.name, it.method, it.url].join("\u0001") + "#" + seen.size);
      while (seen.has(id)) id = "~" + fnv(id + "+");
    }
    it.id = id;
    seen.add(id);
  });
  return dup;
}

// ------------------------------------------------------------------ small helpers

const TRUE_BODY_JSON = /^\s*[[{]/;
export function splitUrl(url: string): {
  protocol: string;
  host: string;
  path: string[];
  query: { key: string; value: string }[];
  hash: string;
} {
  const m = /^(?:([a-zA-Z][\w+.-]*):\/\/)?([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(url) ?? [];
  const query = (m[4] ?? "")
    .split("&")
    .filter(Boolean)
    .map((p) => {
      const i = p.indexOf("=");
      return i < 0 ? { key: p, value: "" } : { key: p.slice(0, i), value: p.slice(i + 1) };
    });
  return { protocol: m[1] ?? "", host: m[2] ?? "", path: (m[3] ?? "").split("/").filter(Boolean), query, hash: m[5] ?? "" };
}
const addQuery = (url: string, params: CKV[]): string => {
  const on = params.filter((p) => p.enabled && p.name);
  if (!on.length) return url;
  const hash = url.indexOf("#");
  const base = hash >= 0 ? url.slice(0, hash) : url;
  const tail = hash >= 0 ? url.slice(hash) : "";
  const q = on.map((p) => (p.value === "" ? p.name : `${p.name}=${p.value}`)).join("&");
  return base + (base.includes("?") ? (/[?&]$/.test(base) ? "" : "&") : "?") + q + tail;
};
const kv = (name: unknown, value: unknown, enabled = true, description?: unknown): CKV => ({
  name: str(name),
  value: str(value),
  enabled,
  ...(description ? { description: str(description) } : {}),
});
const secretish = (name: string): boolean => isSecretName(name);
export const guessBodyMode = (text: string, contentType = ""): CBody["mode"] => {
  if (/json/i.test(contentType)) return "json";
  if (/xml/i.test(contentType)) return "xml";
  if (/^text\//i.test(contentType)) return "text";
  return !contentType && TRUE_BODY_JSON.test(text) ? "json" : "raw";
};
const ctOf = (headers: CKV[]): string => headers.find((h) => h.enabled && h.name.toLowerCase() === "content-type")?.value ?? "";
const b64 = (s: string): string => btoa(unescape(encodeURIComponent(s)));

// ------------------------------------------------------------------ Postman

const PM_SCHEMA_21 = "https://schema.getpostman.com/json/collection/v2.1.0/collection.json";
const PM_SCHEMA_20 = "https://schema.getpostman.com/json/collection/v2.0.0/collection.json";

function pmDesc(d: unknown): string | undefined {
  if (typeof d === "string") return d || undefined;
  if (isObj(d) && typeof d.content === "string") return d.content || undefined;
  return undefined;
}
function pmAuthParams(a: Json, type: string): Map<string, string> {
  const m = new Map<string, string>();
  const p = own(a, type);
  if (Array.isArray(p)) for (const e of p) if (isObj(e) && typeof e.key === "string") m.set(e.key, str(e.value));
  if (isObj(p)) for (const [k, v] of Object.entries(p)) m.set(k, str(v));
  return m;
}
function pmAuth(a: unknown): CAuth | undefined {
  if (!isObj(a)) return undefined;
  const type = str(a.type);
  if (type === "noauth") return { type: "none" };
  const p = pmAuthParams(a, type);
  if (type === "bearer") return { type: "bearer", token: p.get("token") ?? "" };
  if (type === "basic") return { type: "basic", username: p.get("username") ?? "", password: p.get("password") ?? "" };
  if (type === "apikey")
    return { type: "apikey", key: p.get("key") ?? "", value: p.get("value") ?? "", in: p.get("in") === "query" ? "query" : "header" };
  return type ? { type: "other", other: type } : undefined;
}
function pmEvents(e: unknown): CEvent[] {
  const out: CEvent[] = [];
  for (const x of arr(e)) {
    if (!isObj(x) || !isObj(x.script)) continue;
    const listen = x.listen === "prerequest" ? "prerequest" : x.listen === "test" ? "test" : null;
    if (!listen) continue;
    const exec = x.script.exec;
    const script = Array.isArray(exec) ? exec.map((l) => str(l)).join("\n") : str(exec);
    if (script.trim()) out.push({ listen, script });
  }
  return out;
}
function pmUrl(u: unknown): string {
  if (typeof u === "string") return u;
  if (!isObj(u)) return "";
  if (typeof u.raw === "string") return u.raw;
  const host = Array.isArray(u.host) ? u.host.map((h) => str(h)).join(".") : str(u.host);
  const path = Array.isArray(u.path) ? u.path.map((h) => str(h)).join("/") : str(u.path);
  const base = (u.protocol ? `${str(u.protocol)}://` : "") + host + (u.port ? `:${str(u.port)}` : "") + (path ? `/${path}` : "");
  return addQuery(
    base,
    arr(u.query).map((q) => (isObj(q) ? kv(q.key, q.value, q.disabled !== true) : kv("", ""))),
  );
}
function pmBody(b: unknown): CBody {
  if (!isObj(b)) return emptyBody();
  const mode = str(b.mode);
  if (mode === "raw") {
    const lang = isObj(b.options) && isObj(b.options.raw) ? str(b.options.raw.language) : "";
    const text = str(b.raw);
    return { mode: lang === "json" ? "json" : lang === "xml" ? "xml" : lang === "text" ? "text" : "raw", text };
  }
  if (mode === "urlencoded")
    return {
      mode: "urlencoded",
      fields: arr(b.urlencoded).map((f) =>
        isObj(f)
          ? { ...kv(f.key, f.value, f.disabled !== true, pmDesc(f.description)), kind: "text" as const }
          : { ...kv("", ""), kind: "text" as const },
      ),
    };
  if (mode === "formdata")
    return {
      mode: "formdata",
      fields: arr(b.formdata).map((f) => {
        const o = isObj(f) ? f : {};
        const file = o.type === "file";
        return {
          ...kv(o.key, file ? str(Array.isArray(o.src) ? o.src[0] : o.src) : o.value, o.disabled !== true, pmDesc(o.description)),
          kind: file ? ("file" as const) : ("text" as const),
          ...(o.contentType ? { contentType: str(o.contentType) } : {}),
        };
      }),
    };
  if (mode === "graphql" && isObj(b.graphql)) {
    const vars = str(b.graphql.variables);
    let v: unknown = undefined;
    try {
      v = vars ? JSON.parse(vars) : undefined;
    } catch {
      v = vars;
    }
    return { mode: "graphql", text: JSON.stringify({ query: str(b.graphql.query), ...(v !== undefined ? { variables: v } : {}) }) };
  }
  if (mode === "file") return { mode: "file", text: str(isObj(b.file) ? b.file.src : "") };
  return emptyBody();
}
function pmItem(x: unknown, depth: number, counter: { n: number }, warn: string[]): CItem | null {
  if (!isObj(x)) return null;
  if (depth > MAX_DEPTH)
    fail("TOO_DEEP", ["Folders are nested deeper than {max} levels.", "ថតត្រូវបានដាក់ជ្រៅជាង {max} កម្រិត។"], { max: MAX_DEPTH });
  if (++counter.n > MAX_NODES) fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
  const isFolder = Array.isArray(x.item);
  const it = newItem(isFolder ? "folder" : "request", str(x.name, isFolder ? "Folder" : "Request"));
  it.id = str(x.id);
  it.description = pmDesc(x.description);
  it.events = pmEvents(x.event);
  const a = pmAuth(x.auth);
  if (a) it.auth = a;
  if (isFolder) {
    for (const c of arr(x.item)) {
      const ch = pmItem(c, depth + 1, counter, warn);
      if (ch) it.children.push(ch);
    }
    return it;
  }
  const r = x.request;
  if (typeof r === "string") {
    it.url = r;
    return it;
  }
  if (!isObj(r)) {
    warn.push(`Request "${it.name}" has no request object.`);
    return it;
  }
  it.method = str(r.method, "GET").toUpperCase();
  it.url = pmUrl(r.url);
  const hs = Array.isArray(r.header) ? r.header : [];
  it.headers = hs.map((h) => (isObj(h) ? kv(h.key, h.value, h.disabled !== true, pmDesc(h.description)) : kv("", "")));
  it.body = pmBody(r.body);
  const ra = pmAuth(r.auth);
  if (ra) it.auth = ra;
  if (!it.description) it.description = pmDesc(r.description);
  for (const line of (it.description ?? "").split("\n")) {
    const m = /^\s*@assert\s+(.+)$/.exec(line);
    if (m) it.asserts.push(m[1].trim());
  }
  return it;
}
function pmVars(v: unknown): CVar[] {
  return arr(v)
    .filter(isObj)
    .map((x) => ({
      key: str(x.key ?? x.id),
      value: str(x.value),
      secret: x.type === "secret",
      enabled: x.disabled !== true,
      ...(x.description ? { description: str(pmDesc(x.description)) } : {}),
    }));
}
export function parsePostman(j: unknown): Collection {
  if (!isObj(j) || !isObj(j.info) || !Array.isArray(j.item)) {
    if (isObj(j) && (Array.isArray(j.requests) || Array.isArray(j.order)))
      return bad("this looks like Postman Collection v1 (requests/order); export it again as v2.1");
    return bad("not a Postman collection (needs an info object and an item array)");
  }
  const c = newCollection(str(j.info.name, "Collection"));
  c.description = pmDesc(j.info.description);
  const schema = str(j.info.schema);
  if (schema && !/collection\/v2\.[01]/.test(schema)) c.warnings.push(`Unknown collection schema "${schema.slice(0, 80)}"; read as v2.1.`);
  const counter = { n: 0 };
  for (const x of j.item) {
    const it = pmItem(x, 0, counter, c.warnings);
    if (it) c.items.push(it);
  }
  c.variables = pmVars(j.variable);
  c.auth = pmAuth(j.auth);
  c.events = pmEvents(j.event);
  return c;
}

function pmEventsOut(events: CEvent[]): unknown[] | undefined {
  if (!events.length) return undefined;
  return events.map((e) => ({ listen: e.listen, script: { type: "text/javascript", exec: e.script.split("\n") } }));
}
function pmAuthOut(a: CAuth | undefined, v21: boolean): unknown {
  if (!a) return undefined;
  const make = (type: string, pairs: [string, string][]): unknown => ({
    type,
    [type]: v21 ? pairs.map(([key, value]) => ({ key, value, type: "string" })) : Object.fromEntries(pairs),
  });
  if (a.type === "none") return { type: "noauth" };
  if (a.type === "bearer") return make("bearer", [["token", a.token ?? ""]]);
  if (a.type === "basic")
    return make("basic", [
      ["username", a.username ?? ""],
      ["password", a.password ?? ""],
    ]);
  if (a.type === "apikey")
    return make("apikey", [
      ["key", a.key ?? ""],
      ["value", a.value ?? ""],
      ["in", a.in ?? "header"],
    ]);
  return undefined;
}
function pmUrlOut(raw: string): unknown {
  if (!raw) return { raw: "" };
  const s = splitUrl(raw);
  const o: Json = { raw };
  if (s.protocol) o.protocol = s.protocol;
  const hp = /^(.*?)(?::(\d+))?$/.exec(s.host) ?? [];
  o.host =
    (hp[1] ?? s.host).split(".").filter(Boolean).length && !(hp[1] ?? s.host).includes("{{")
      ? (hp[1] ?? s.host).split(".")
      : [hp[1] ?? s.host];
  if (hp[2] && !s.host.includes("{{")) o.port = hp[2];
  if (s.path.length) o.path = s.path;
  if (s.query.length) o.query = s.query;
  if (s.hash) o.hash = s.hash;
  return o;
}
function pmItemOut(it: CItem, v21: boolean): Json {
  const o: Json = { name: it.name };
  if (it.id && !it.id.startsWith("~")) o.id = it.id;
  if (it.kind === "folder") {
    o.item = it.children.map((c) => pmItemOut(c, v21));
    const d = it.description;
    if (d) o.description = d;
    const a = pmAuthOut(it.auth, v21);
    if (a) o.auth = a;
    const e = pmEventsOut(it.events);
    if (e) o.event = e;
    return o;
  }
  const e = pmEventsOut(it.events);
  if (e) o.event = e;
  const desc = [
    it.description ?? "",
    ...it.asserts.filter((a) => !(it.description ?? "").includes(`@assert ${a}`)).map((a) => `@assert ${a}`),
  ]
    .filter(Boolean)
    .join("\n");
  const r: Json = {
    method: it.method,
    header: it.headers.map((h) => ({
      key: h.name,
      value: h.value,
      ...(h.enabled ? {} : { disabled: true }),
      ...(h.description ? { description: h.description } : {}),
    })),
  };
  const b = bodyOut(it.body);
  if (b) r.body = b;
  r.url = pmUrlOut(it.url);
  const a = pmAuthOut(it.auth, v21);
  if (a) r.auth = a;
  if (desc) r.description = desc;
  o.request = r;
  o.response = [];
  return o;
}
function bodyOut(b: CBody): Json | undefined {
  if (b.mode === "none") return undefined;
  if (b.mode === "raw" || b.mode === "json" || b.mode === "xml" || b.mode === "text")
    return { mode: "raw", raw: b.text ?? "", options: { raw: { language: b.mode === "raw" ? "text" : b.mode } } };
  if (b.mode === "urlencoded")
    return {
      mode: "urlencoded",
      urlencoded: (b.fields ?? []).map((f) => ({ key: f.name, value: f.value, ...(f.enabled ? {} : { disabled: true }) })),
    };
  if (b.mode === "formdata")
    return {
      mode: "formdata",
      formdata: (b.fields ?? []).map((f) => ({
        key: f.name,
        ...(f.kind === "file" ? { type: "file", src: f.value } : { value: f.value, type: "text" }),
        ...(f.contentType ? { contentType: f.contentType } : {}),
        ...(f.enabled ? {} : { disabled: true }),
      })),
    };
  if (b.mode === "graphql") {
    let q = b.text ?? "";
    let v = "";
    try {
      const j = JSON.parse(q) as Json;
      if (isObj(j) && typeof j.query === "string") {
        q = j.query;
        v = j.variables === undefined ? "" : JSON.stringify(j.variables);
      }
    } catch {
      /* the text is the query itself */
    }
    return { mode: "graphql", graphql: { query: q, variables: v } };
  }
  return { mode: "file", file: { src: b.text ?? "" } };
}
export function writePostman(c: Collection, version: "2.1" | "2.0" = "2.1"): string {
  const v21 = version === "2.1";
  const info: Json = { name: c.name, _postman_id: uuidFrom(c.name), schema: v21 ? PM_SCHEMA_21 : PM_SCHEMA_20 };
  if (c.description) info.description = c.description;
  const o: Json = { info, item: c.items.map((i) => pmItemOut(i, v21)) };
  const ev = pmEventsOut(c.events);
  if (ev) o.event = ev;
  const a = pmAuthOut(c.auth, v21);
  if (a) o.auth = a;
  if (c.variables.length)
    o.variable = c.variables.map((v) => ({
      key: v.key,
      value: v.value,
      ...(v.secret ? { type: "secret" } : {}),
      ...(v.enabled ? {} : { disabled: true }),
    }));
  return JSON.stringify(o, null, 2) + "\n";
}

// ------------------------------------------------------------------ environments

export function parsePostmanEnv(j: unknown): CEnvironment {
  if (!isObj(j) || !Array.isArray(j.values)) return bad("not a Postman environment (needs a values array)");
  return {
    name: str(j.name, "Environment"),
    variables: j.values
      .filter(isObj)
      .map((v) => ({ key: str(v.key), value: str(v.value), secret: v.type === "secret", enabled: v.enabled !== false })),
  };
}
export function writePostmanEnv(e: CEnvironment, globals = false): string {
  return (
    JSON.stringify(
      {
        id: uuidFrom("env:" + e.name),
        name: e.name,
        values: e.variables.map((v) => ({ key: v.key, value: v.value, type: v.secret ? "secret" : "default", enabled: v.enabled })),
        _postman_variable_scope: globals ? "globals" : "environment",
        _postman_exported_using: "Learning Mode",
      },
      null,
      2,
    ) + "\n"
  );
}

function parseDotenv(text: string): CVar[] {
  const out: CVar[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2];
    if (/^"(.*)"$/.test(v)) v = v.slice(1, -1).replace(/\\n/g, "\n").replace(/\\"/g, '"');
    else if (/^'(.*)'$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    out.push({ key: m[1], value: v, secret: secretish(m[1]), enabled: true });
  }
  return out;
}
const dotenvQuote = (v: string): string =>
  /^[\w./:@%+,=-]*$/.test(v) ? v : `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;

// ------------------------------------------------------------------ bundles (several files in one text)

export interface BundleFile {
  path: string;
  content: string;
}
const BUNDLE_RE = /^----- file: (.+?) -----\r?$/;
export function safePath(p: string): string {
  const parts = p
    .replace(/\\/g, "/")
    .split("/")
    .map((s) => s.replace(/[\u0000-\u001f<>:"|?*]/g, "_").trim())
    .filter((s) => s && s !== "." && s !== "..");
  return parts.join("/").slice(0, 200) || "unnamed";
}
export function parseBundle(text: string): BundleFile[] {
  const files: BundleFile[] = [];
  let cur: BundleFile | null = null;
  const lines: string[] = [];
  const flush = () => {
    if (cur) {
      cur.content = lines.join("\n").replace(/\n+$/, "") + "\n";
      files.push(cur);
    }
    lines.length = 0;
  };
  for (const line of text.split("\n")) {
    const m = BUNDLE_RE.exec(line);
    if (m) {
      flush();
      if (files.length >= 5000) fail("TOO_MANY", ["More than {max} files in the bundle.", "មានឯកសារលើស {max} ក្នុងកញ្ចប់។"], { max: 5000 });
      cur = { path: safePath(m[1]), content: "" };
    } else if (cur) lines.push(line);
  }
  flush();
  return files;
}
export const writeBundle = (files: BundleFile[]): string =>
  files.map((f) => `----- file: ${f.path} -----\n${f.content.replace(/\n*$/, "\n")}`).join("\n");

// ------------------------------------------------------------------ Insomnia

function insoAuth(a: unknown): CAuth | undefined {
  if (!isObj(a) || a.disabled === true) return undefined;
  const t = str(a.type);
  if (t === "bearer") return { type: "bearer", token: str(a.token) };
  if (t === "basic") return { type: "basic", username: str(a.username), password: str(a.password) };
  if (t === "apikey") return { type: "apikey", key: str(a.key), value: str(a.value), in: a.addTo === "queryParams" ? "query" : "header" };
  return t && t !== "none" ? { type: "other", other: t } : undefined;
}
function insoBody(b: unknown): CBody {
  if (!isObj(b)) return emptyBody();
  const mime = str(b.mimeType);
  if (mime === "application/x-www-form-urlencoded" || mime === "multipart/form-data") {
    const fields: CField[] = arr(b.params)
      .filter(isObj)
      .map((p) => ({
        ...kv(p.name, p.type === "file" ? p.fileName : p.value, p.disabled !== true, p.description),
        kind: p.type === "file" ? ("file" as const) : ("text" as const),
      }));
    return { mode: mime.startsWith("multipart") ? "formdata" : "urlencoded", fields };
  }
  if (mime === "application/graphql") return { mode: "graphql", text: str(b.text) };
  if (mime === "application/octet-stream") return { mode: "file", text: str(b.fileName) };
  if (b.text === undefined && !mime) return emptyBody();
  const text = str(b.text);
  return { mode: /json/.test(mime) ? "json" : /xml/.test(mime) ? "xml" : mime === "text/plain" ? "text" : "raw", text };
}
interface Res {
  id: string;
  type: string;
  parentId: string;
  o: Json;
}
function insoResources(list: unknown[], c: Collection): void {
  const res: Res[] = [];
  const ids = new Set<string>();
  for (const x of list) {
    if (!isObj(x)) continue;
    const id = str(x._id);
    if (!id) continue;
    if (ids.has(id)) {
      c.warnings.push(`Duplicate resource id "${id.slice(0, 40)}": the first one was kept.`);
      continue;
    }
    ids.add(id);
    res.push({ id, type: str(x._type), parentId: str(x.parentId), o: x });
  }
  if (res.length > MAX_NODES) fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
  const ws = res.find((r) => r.type === "workspace");
  if (ws) {
    c.name = str(ws.o.name, c.name);
    c.description = str(ws.o.description) || undefined;
  }
  const kids = new Map<string, Res[]>();
  for (const r of res) {
    const k = kids.get(r.parentId) ?? [];
    k.push(r);
    kids.set(r.parentId, k);
  }
  const visited = new Set<string>();
  const build = (parentId: string, depth: number): CItem[] => {
    if (depth > MAX_DEPTH)
      fail("TOO_DEEP", ["Folders are nested deeper than {max} levels.", "ថតត្រូវបានដាក់ជ្រៅជាង {max} កម្រិត។"], { max: MAX_DEPTH });
    const out: CItem[] = [];
    const list2 = (kids.get(parentId) ?? [])
      .filter((r) => r.type === "request" || r.type === "request_group")
      .sort((a, b) => Number(a.o.metaSortKey ?? 0) - Number(b.o.metaSortKey ?? 0));
    for (const r of list2) {
      if (visited.has(r.id)) continue;
      visited.add(r.id);
      if (r.type === "request_group") {
        const f = newItem("folder", str(r.o.name, "Folder"));
        f.id = r.id;
        f.description = str(r.o.description) || undefined;
        f.children = build(r.id, depth + 1);
        out.push(f);
      } else {
        const q = newItem("request", str(r.o.name, "Request"));
        q.id = r.id;
        q.method = str(r.o.method, "GET").toUpperCase();
        q.url = addQuery(
          str(r.o.url),
          arr(r.o.parameters)
            .filter(isObj)
            .map((p) => kv(p.name, p.value, p.disabled !== true)),
        );
        q.headers = arr(r.o.headers)
          .filter(isObj)
          .map((h) => kv(h.name, h.value, h.disabled !== true));
        q.body = insoBody(r.o.body);
        q.auth = insoAuth(r.o.authentication);
        q.description = str(r.o.description) || undefined;
        out.push(q);
      }
    }
    return out;
  };
  c.items = build(ws?.id ?? "", 0);
  if (!ws) {
    // no workspace: take resources whose parent is not present
    const roots = res.filter((r) => (r.type === "request" || r.type === "request_group") && !ids.has(r.parentId) && !visited.has(r.id));
    for (const r of roots) c.items.push(...build(r.parentId === "" ? "" : r.parentId, 0).filter((i) => i.id === r.id || true));
    c.items = dedupeById(c.items);
  }
  const lost = res.filter((r) => (r.type === "request" || r.type === "request_group") && !visited.has(r.id)).length;
  if (lost) c.warnings.push(`${lost} resource(s) are part of a parentId cycle or have a missing parent and were left out.`);
  for (const r of res.filter((x) => x.type === "environment")) {
    const data = isObj(r.o.data) ? r.o.data : {};
    const env: CEnvironment = {
      name: str(r.o.name, "Environment"),
      variables: Object.entries(data).map(([k, v]) => ({
        key: k,
        value: typeof v === "string" ? v : JSON.stringify(v),
        secret: secretish(k),
        enabled: true,
      })),
    };
    if (r.parentId === ws?.id && str(r.o.name) === "Base Environment") c.variables.push(...env.variables);
    else c.environments.push(env);
  }
}
function dedupeById(items: CItem[]): CItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}
export function parseInsomnia(j: unknown): Collection {
  if (!isObj(j) || !Array.isArray(j.resources)) return bad("not an Insomnia v4 export (needs a resources array)");
  const c = newCollection("Insomnia export");
  insoResources(j.resources, c);
  return c;
}
interface V5Node {
  [k: string]: unknown;
}
function insoV5Items(nodes: unknown[], depth: number, counter: { n: number }): CItem[] {
  if (depth > MAX_DEPTH)
    fail("TOO_DEEP", ["Folders are nested deeper than {max} levels.", "ថតត្រូវបានដាក់ជ្រៅជាង {max} កម្រិត។"], { max: MAX_DEPTH });
  const out: CItem[] = [];
  for (const n of nodes) {
    if (!isObj(n)) continue;
    if (++counter.n > MAX_NODES) fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
    const meta = isObj(n.meta) ? n.meta : {};
    if (Array.isArray(n.children)) {
      const f = newItem("folder", str(n.name, "Folder"));
      f.id = str(meta.id);
      f.description = str(meta.description) || undefined;
      f.children = insoV5Items(n.children, depth + 1, counter);
      out.push(f);
    } else {
      const q = newItem("request", str(n.name, "Request"));
      q.id = str(meta.id);
      q.method = str(n.method, "GET").toUpperCase();
      q.url = addQuery(
        str(n.url),
        arr(n.parameters)
          .filter(isObj)
          .map((p) => kv(p.name, p.value, p.disabled !== true)),
      );
      q.headers = arr(n.headers)
        .filter(isObj)
        .map((h) => kv(h.name, h.value, h.disabled !== true));
      q.body = insoBody(n.body);
      q.auth = insoAuth(n.authentication);
      q.description = str(n.description) || undefined;
      out.push(q);
    }
  }
  return out;
}
export function parseInsomnia5(text: string): Collection {
  let y: unknown;
  try {
    y = parseYaml(text, { maxAliasCount: 20 });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e));
  }
  if (!isObj(y) || !/^collection\.insomnia\.rest\/5/.test(str(y.type)))
    return bad("not an Insomnia v5 collection (type: collection.insomnia.rest/5.x)");
  const c = newCollection(str(y.name, "Insomnia collection"));
  c.items = insoV5Items(arr(y.collection), 0, { n: 0 });
  if (isObj(y.environments)) {
    const d = isObj(y.environments.data) ? y.environments.data : {};
    c.variables = Object.entries(d).map(([k, v]) => ({
      key: k,
      value: typeof v === "string" ? v : JSON.stringify(v),
      secret: secretish(k),
      enabled: true,
    }));
    for (const sub of arr(y.environments.subEnvironments).filter(isObj)) {
      const sd = isObj(sub.data) ? sub.data : {};
      c.environments.push({
        name: str(sub.name, "Environment"),
        variables: Object.entries(sd).map(([k, v]) => ({
          key: k,
          value: typeof v === "string" ? v : JSON.stringify(v),
          secret: secretish(k),
          enabled: true,
        })),
      });
    }
  }
  return c;
}

function insoAuthOut(a: CAuth | undefined): Json {
  if (!a || a.type === "none" || a.type === "inherit") return {};
  if (a.type === "bearer") return { type: "bearer", token: a.token ?? "", prefix: "" };
  if (a.type === "basic") return { type: "basic", username: a.username ?? "", password: a.password ?? "" };
  if (a.type === "apikey")
    return { type: "apikey", key: a.key ?? "", value: a.value ?? "", addTo: a.in === "query" ? "queryParams" : "header" };
  return {};
}
function insoReqCommon(it: CItem, inheritedAuth?: CAuth): Json {
  const s = splitUrl(it.url);
  const base = it.url.split("#")[0].split("?")[0];
  const o: Json = {
    name: it.name,
    url: base,
    method: it.method,
    parameters: s.query.map((q) => ({ name: q.key, value: q.value })),
    headers: it.headers.map((h) => ({ name: h.name, value: h.value, ...(h.enabled ? {} : { disabled: true }) })),
  };
  const b = it.body;
  if (b.mode === "urlencoded" || b.mode === "formdata")
    o.body = {
      mimeType: b.mode === "urlencoded" ? "application/x-www-form-urlencoded" : "multipart/form-data",
      params: (b.fields ?? []).map((f) => ({
        name: f.name,
        ...(f.kind === "file" ? { type: "file", fileName: f.value } : { value: f.value }),
        ...(f.enabled ? {} : { disabled: true }),
      })),
    };
  else if (b.mode === "graphql") o.body = { mimeType: "application/graphql", text: b.text ?? "" };
  else if (b.mode === "file") o.body = { mimeType: "application/octet-stream", fileName: b.text ?? "" };
  else if (b.mode !== "none")
    o.body = {
      mimeType:
        b.mode === "json"
          ? "application/json"
          : b.mode === "xml"
            ? "application/xml"
            : b.mode === "text"
              ? "text/plain"
              : ctOf(it.headers) || "text/plain",
      text: b.text ?? "",
    };
  const effAuth = !it.auth || it.auth.type === "inherit" ? inheritedAuth : it.auth;
  const au = insoAuthOut(effAuth);
  if (Object.keys(au).length) o.authentication = au;
  const dd = [
    it.description ?? "",
    ...it.asserts.filter((a) => !(it.description ?? "").includes(`@assert ${a}`)).map((a) => `@assert ${a}`),
  ]
    .filter(Boolean)
    .join("\n");
  if (dd) o.description = dd;
  return o;
}
const envData = (vars: CVar[]): Json => {
  const d: Json = {};
  for (const v of vars) if (v.enabled && v.key) put(d, v.key, v.value);
  return d;
};
export function writeInsomnia(c: Collection): string {
  const ws = `wrk_${fnv("ws:" + c.name)}`;
  const resources: Json[] = [
    { _id: ws, _type: "workspace", parentId: null, name: c.name, description: c.description ?? "", scope: "collection" },
  ];
  const seen = new Set<string>([ws]);
  const uid = (prefix: string, it: CItem, path: string[]): string => {
    let id = `${prefix}_${it.id && /^[\w-]+$/.test(it.id) ? it.id : fnv([...path, it.name, it.url].join("\u0001"))}`;
    while (seen.has(id)) id = `${prefix}_${fnv(id + "+")}`;
    seen.add(id);
    return id;
  };
  let sort = 0;
  const emit = (items: CItem[], parent: string, path: string[]) => {
    for (const it of items) {
      sort += 100;
      if (it.kind === "folder") {
        const id = uid("fld", it, path);
        resources.push({
          _id: id,
          _type: "request_group",
          parentId: parent,
          name: it.name,
          description: it.description ?? "",
          metaSortKey: sort,
        });
        emit(it.children, id, [...path, it.name]);
      } else
        resources.push({ _id: uid("req", it, path), _type: "request", parentId: parent, metaSortKey: sort, ...insoReqCommon(it, c.auth) });
    }
  };
  emit(c.items, ws, []);
  if (c.variables.length)
    resources.push({
      _id: `env_${fnv("base:" + c.name)}`,
      _type: "environment",
      parentId: ws,
      name: "Base Environment",
      data: envData(c.variables),
    });
  for (const e of c.environments)
    resources.push({ _id: `env_${fnv("env:" + e.name)}`, _type: "environment", parentId: ws, name: e.name, data: envData(e.variables) });
  return (
    JSON.stringify(
      { _type: "export", __export_format: 4, __export_date: "1970-01-01T00:00:00.000Z", __export_source: "shadowtools", resources },
      null,
      2,
    ) + "\n"
  );
}
export function writeInsomnia5(c: Collection): string {
  let n = 0;
  const emit = (items: CItem[], path: string[]): V5Node[] =>
    items.map((it) => {
      n += 1000;
      const meta = {
        id: `${it.kind === "folder" ? "fld" : "req"}_${fnv([...path, it.name, it.url].join("\u0001") + n)}`,
        created: 0,
        modified: 0,
        isPrivate: false,
        sortKey: -n,
      };
      if (it.kind === "folder") return { name: it.name, meta, children: emit(it.children, [...path, it.name]) };
      const { name, ...rest } = insoReqCommon(it);
      return {
        url: rest.url,
        name,
        meta,
        method: it.method,
        ...Object.fromEntries(Object.entries(rest).filter(([k]) => !["url", "method"].includes(k))),
      };
    });
  const doc: Json = {
    type: "collection.insomnia.rest/5.0",
    name: c.name,
    meta: { id: `wrk_${fnv("ws:" + c.name)}`, created: 0, modified: 0 },
    collection: emit(c.items, []),
  };
  if (c.variables.length || c.environments.length)
    doc.environments = {
      name: "Base Environment",
      meta: { id: `env_${fnv("base:" + c.name)}`, created: 0, modified: 0, isPrivate: false },
      data: envData(c.variables),
      ...(c.environments.length
        ? {
            subEnvironments: c.environments.map((e) => ({
              name: e.name,
              meta: { id: `env_${fnv("env:" + e.name)}`, created: 0, modified: 0, isPrivate: false },
              data: envData(e.variables),
            })),
          }
        : {}),
    };
  return stringifyYaml(doc, { lineWidth: 0 });
}

// ------------------------------------------------------------------ Bruno

interface BruBlock {
  name: string;
  lines: string[];
}
function bruBlocks(text: string): BruBlock[] {
  const blocks: BruBlock[] = [];
  let cur: BruBlock | null = null;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (!cur) {
      const m = /^([A-Za-z][\w:-]*)\s*([{[])\s*$/.exec(raw);
      if (m) cur = { name: m[1], lines: [] };
      continue;
    }
    if (raw === "}" || raw === "]") {
      blocks.push(cur);
      cur = null;
    } else cur.lines.push(raw);
  }
  if (cur) blocks.push(cur);
  return blocks;
}
const unindent = (lines: string[]): string =>
  lines
    .map((l) => (l.startsWith("  ") ? l.slice(2) : l))
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
function bruDict(lines: string[]): CKV[] {
  const out: CKV[] = [];
  for (const l of lines) {
    const t = l.trim();
    if (!t || t.startsWith("//")) continue;
    const dis = t.startsWith("~");
    const body = dis ? t.slice(1) : t;
    const i = body.indexOf(":");
    if (i < 0) continue;
    out.push({ name: body.slice(0, i).trim(), value: body.slice(i + 1).trim(), enabled: !dis });
  }
  return out;
}
function bruAssert(k: CKV): string {
  const m = /^(\w+)(?:\s+(.*))?$/.exec(k.value.trim());
  const op = m?.[1] ?? "eq";
  const val = (m?.[2] ?? "").trim();
  const OPS: Record<string, string> = { eq: "==", neq: "!=", gt: ">", gte: ">=", lt: "<", lte: "<=" };
  const lhs =
    k.name === "res.status"
      ? "status"
      : k.name === "res.responseTime"
        ? "time"
        : k.name.startsWith("res.body.")
          ? `json $.${k.name.slice(9)}`
          : k.name.startsWith("res.body")
            ? "body"
            : k.name.startsWith("res.headers.")
              ? `header ${k.name.slice(12)}`
              : null;
  if (!lhs) return "";
  if (OPS[op]) return `${lhs} ${OPS[op]} ${val}`;
  if (op === "contains") return `${lhs} contains ${val}`;
  if (op === "isDefined") return `${lhs} exists`;
  return "";
}
export function parseBruFile(text: string, warn: string[] = []): CItem & { seq: number; isCollectionFile: boolean } {
  const it = newItem("request", "Request") as CItem & { seq: number; isCollectionFile: boolean };
  it.seq = 0;
  it.isCollectionFile = false;
  let bodyMode = "";
  let authMode = "";
  const params: CKV[] = [];
  for (const b of bruBlocks(text)) {
    const n = b.name;
    if (n === "meta") {
      const d = bruDict(b.lines);
      it.name = d.find((x) => x.name === "name")?.value ?? it.name;
      it.seq = Number(d.find((x) => x.name === "seq")?.value ?? 0) || 0;
    } else if (/^(get|post|put|patch|delete|head|options|trace|connect)$/.test(n)) {
      it.method = n.toUpperCase();
      const d = bruDict(b.lines);
      it.url = d.find((x) => x.name === "url")?.value ?? "";
      bodyMode = d.find((x) => x.name === "body")?.value ?? "";
      authMode = d.find((x) => x.name === "auth")?.value ?? "";
    } else if (n === "headers") it.headers.push(...bruDict(b.lines));
    else if (n === "params:query") params.push(...bruDict(b.lines));
    else if (n === "auth:bearer") it.auth = { type: "bearer", token: bruDict(b.lines).find((x) => x.name === "token")?.value ?? "" };
    else if (n === "auth:basic") {
      const d = bruDict(b.lines);
      it.auth = {
        type: "basic",
        username: d.find((x) => x.name === "username")?.value ?? "",
        password: d.find((x) => x.name === "password")?.value ?? "",
      };
    } else if (n === "auth:apikey") {
      const d = bruDict(b.lines);
      it.auth = {
        type: "apikey",
        key: d.find((x) => x.name === "key")?.value ?? "",
        value: d.find((x) => x.name === "value")?.value ?? "",
        in: d.find((x) => x.name === "placement")?.value === "queryparams" ? "query" : "header",
      };
    } else if (/^auth:/.test(n)) it.auth = { type: "other", other: n.slice(5) };
    else if (n === "body:json") it.body = { mode: "json", text: unindent(b.lines) };
    else if (n === "body:text") it.body = { mode: "text", text: unindent(b.lines) };
    else if (n === "body:xml") it.body = { mode: "xml", text: unindent(b.lines) };
    else if (n === "body:graphql") it.body = { mode: "graphql", text: unindent(b.lines) };
    else if (n === "body:form-urlencoded")
      it.body = { mode: "urlencoded", fields: bruDict(b.lines).map((k) => ({ ...k, kind: "text" as const })) };
    else if (n === "body:multipart-form")
      it.body = {
        mode: "formdata",
        fields: bruDict(b.lines).map((k) => {
          const f = /^@file\((.*)\)$/.exec(k.value);
          return f ? { ...k, value: f[1], kind: "file" as const } : { ...k, kind: "text" as const };
        }),
      };
    else if (n === "script:pre-request") it.events.push({ listen: "prerequest", script: unindent(b.lines) });
    else if (n === "script:post-response" || n === "tests") it.events.push({ listen: "test", script: unindent(b.lines) });
    else if (n === "assert")
      for (const k of bruDict(b.lines).filter((x) => x.enabled)) {
        const a = bruAssert(k);
        if (a) it.asserts.push(a);
        else warn.push(`Bruno assertion "${k.name}: ${k.value}" has no equivalent and was kept out of the asserts.`);
      }
    else if (n === "docs") it.description = unindent(b.lines);
    else if (n === "vars:pre-request" || n === "vars:post-response" || n === "vars") {
      /* request-level variables are dictionaries; not part of the model */
    }
  }
  if (bodyMode === "none") it.body = emptyBody();
  void authMode;
  if (authMode === "none") it.auth = { type: "none" };
  else if (authMode === "inherit") it.auth = undefined;
  it.url = addQuery(
    it.url,
    params.filter((p) => !it.url.includes(`${p.name}=`)),
  );
  return it;
}
function bruSlug(name: string): string {
  return (
    name
      .replace(/[\u0000-\u001f/\\:*?"<>|]/g, "_")
      .replace(/\.{2,}/g, "_")
      .replace(/^\.+/, "_")
      .trim()
      .slice(0, 80) || "request"
  );
}
const bruVal = (v: string): string => v.replace(/\r?\n/g, " ");
const bruDictOut = (name: string, kvs: CKV[]): string =>
  kvs.length ? `${name} {\n${kvs.map((k) => `  ${k.enabled ? "" : "~"}${bruVal(k.name)}: ${bruVal(k.value)}`).join("\n")}\n}\n\n` : "";
const bruTextOut = (name: string, text: string): string =>
  `${name} {\n${text
    .split("\n")
    .map((l) => (l === "" ? "" : "  " + l))
    .join("\n")}\n}\n\n`;
function assertToBru(a: string): string {
  const m = /^(status|time)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(a.trim());
  if (!m) return "";
  const OPS: Record<string, string> = { "==": "eq", "!=": "neq", ">": "gt", ">=": "gte", "<": "lt", "<=": "lte" };
  return `  ${m[1] === "status" ? "res.status" : "res.responseTime"}: ${OPS[m[2]]} ${m[3].trim()}`;
}
export function writeBruFile(it: CItem, seq: number): string {
  let s = `meta {\n  name: ${bruVal(it.name)}\n  type: http\n  seq: ${seq}\n}\n\n`;
  const bodyKey = {
    json: "json",
    xml: "xml",
    text: "text",
    raw: "text",
    graphql: "graphql",
    urlencoded: "form-urlencoded",
    formdata: "multipart-form",
    none: "none",
    file: "none",
  }[it.body.mode];
  const authKey =
    !it.auth || it.auth.type === "inherit"
      ? "inherit"
      : it.auth.type === "bearer" || it.auth.type === "basic" || it.auth.type === "apikey"
        ? it.auth.type
        : "none";
  s += `${it.method.toLowerCase()} {\n  url: ${bruVal(it.url)}\n  body: ${bodyKey}\n  auth: ${authKey}\n}\n\n`;
  s += bruDictOut("headers", it.headers);
  if (it.auth?.type === "bearer") s += bruDictOut("auth:bearer", [{ name: "token", value: it.auth.token ?? "", enabled: true }]);
  if (it.auth?.type === "basic")
    s += bruDictOut("auth:basic", [
      { name: "username", value: it.auth.username ?? "", enabled: true },
      { name: "password", value: it.auth.password ?? "", enabled: true },
    ]);
  if (it.auth?.type === "apikey")
    s += bruDictOut("auth:apikey", [
      { name: "key", value: it.auth.key ?? "", enabled: true },
      { name: "value", value: it.auth.value ?? "", enabled: true },
      { name: "placement", value: it.auth.in === "query" ? "queryparams" : "header", enabled: true },
    ]);
  if (bodyKey === "json" || bodyKey === "xml" || bodyKey === "text" || bodyKey === "graphql")
    s += bruTextOut(`body:${bodyKey}`, it.body.text ?? "");
  if (bodyKey === "form-urlencoded")
    s += bruDictOut(
      "body:form-urlencoded",
      (it.body.fields ?? []).map((f) => ({ name: f.name, value: f.value, enabled: f.enabled })),
    );
  if (bodyKey === "multipart-form")
    s += bruDictOut(
      "multipart-form".replace(/^/, "body:"),
      (it.body.fields ?? []).map((f) => ({ name: f.name, value: f.kind === "file" ? `@file(${f.value})` : f.value, enabled: f.enabled })),
    );
  const pre = it.events
    .filter((e) => e.listen === "prerequest")
    .map((e) => e.script)
    .join("\n");
  const post = it.events
    .filter((e) => e.listen === "test")
    .map((e) => e.script)
    .join("\n");
  if (pre) s += bruTextOut("script:pre-request", pre);
  if (post) s += bruTextOut("script:post-response", post);
  const as = it.asserts.map(assertToBru).filter(Boolean);
  if (as.length) s += `assert {\n${as.join("\n")}\n}\n\n`;
  const docs = (it.description ?? "")
    .split("\n")
    .filter((l) => !/^\s*@assert\s/.test(l))
    .join("\n")
    .trim();
  if (docs) s += bruTextOut("docs", docs);
  return s.replace(/\n+$/, "\n");
}
export function parseBruno(text: string): Collection {
  const files = /^----- file: /m.test(text) ? parseBundle(text) : [{ path: "request.bru", content: text }];
  const c = newCollection("Bruno collection");
  const root: CItem[] = c.items;
  const folders = new Map<string, CItem>();
  const folderAt = (dirs: string[]): CItem[] => {
    let list = root;
    let key = "";
    for (const d of dirs) {
      key += "/" + d;
      let f = folders.get(key);
      if (!f) {
        f = newItem("folder", d);
        folders.set(key, f);
        list.push(f);
      }
      list = f.children;
    }
    return list;
  };
  const seqOf = new Map<CItem, number>();
  for (const f of files.slice(0, MAX_NODES)) {
    const parts = f.path.split("/");
    const file = parts.pop() ?? "";
    if (parts.length > MAX_DEPTH)
      fail("TOO_DEEP", ["Folders are nested deeper than {max} levels.", "ថតត្រូវបានដាក់ជ្រៅជាង {max} កម្រិត។"], { max: MAX_DEPTH });
    if (file === "bruno.json") {
      try {
        const j = JSON.parse(f.content) as Json;
        if (isObj(j) && typeof j.name === "string") c.name = j.name;
      } catch {
        c.warnings.push("bruno.json is not valid JSON and was ignored.");
      }
    } else if (file === "collection.bru" && parts.length === 0) {
      const it = parseBruFile(f.content, c.warnings);
      c.auth = it.auth;
      c.events = it.events;
      const vars = bruBlocks(f.content).find((b) => b.name === "vars:pre-request");
      if (vars) c.variables.push(...bruDict(vars.lines).map((k) => ({ key: k.name, value: k.value, secret: false, enabled: k.enabled })));
    } else if (file === "folder.bru") {
      const list = folderAt(parts);
      void list;
      const fo = folders.get("/" + parts.join("/"));
      if (fo) {
        const m = bruDict(bruBlocks(f.content).find((b) => b.name === "meta")?.lines ?? []);
        const nm = m.find((x) => x.name === "name")?.value;
        if (nm) fo.name = nm;
      }
    } else if (parts[0] === "environments" && parts.length === 1 && file.endsWith(".bru")) {
      c.environments.push(parseBruEnv(f.content, file.replace(/\.bru$/, "")));
    } else if (file.endsWith(".bru")) {
      const it = parseBruFile(f.content, c.warnings);
      if (it.name === "Request") it.name = file.replace(/\.bru$/, "");
      seqOf.set(it, it.seq);
      folderAt(parts).push(it);
    }
  }
  const sortRec = (items: CItem[]) => {
    items.sort((a, b) => (seqOf.get(a) ?? Infinity) - (seqOf.get(b) ?? Infinity));
    for (const i of items) if (i.kind === "folder") sortRec(i.children);
  };
  sortRec(c.items);
  if (!files.some((f) => f.content.includes("{"))) bad("no Bruno blocks found");
  return c;
}
export function parseBruEnv(text: string, name = "Environment"): CEnvironment {
  const blocks = bruBlocks(text);
  const vars = blocks.find((b) => b.name === "vars");
  const secret = new Set<string>();
  for (const b of blocks.filter((x) => x.name === "vars:secret"))
    for (const l of b.lines) {
      const t = l.trim().replace(/,$/, "");
      if (t) secret.add(t);
    }
  const list = vars ? bruDict(vars.lines) : [];
  const out: CVar[] = list.map((k) => ({ key: k.name, value: k.value, secret: secret.has(k.name), enabled: k.enabled }));
  for (const s of secret) if (!list.some((k) => k.name === s)) out.push({ key: s, value: "", secret: true, enabled: true });
  return { name, variables: out };
}
export function writeBruEnv(e: CEnvironment): string {
  const normal = e.variables.filter((v) => !v.secret);
  const secret = e.variables.filter((v) => v.secret);
  let s = bruDictOut(
    "vars",
    normal.map((v) => ({ name: v.key, value: v.value, enabled: v.enabled })),
  );
  if (secret.length) s += `vars:secret [\n${secret.map((v) => `  ${v.key}`).join(",\n")}\n]\n\n`;
  return s.replace(/\n+$/, "\n") || "vars {\n}\n";
}
export function writeBruno(c: Collection): string {
  const files: BundleFile[] = [];
  files.push({
    path: "bruno.json",
    content: JSON.stringify({ version: "1", name: c.name, type: "collection", ignore: ["node_modules", ".git"] }, null, 2) + "\n",
  });
  if (c.auth || c.events.length || c.variables.length) {
    let s = "";
    if (c.auth?.type === "bearer") s += bruDictOut("auth:bearer", [{ name: "token", value: c.auth.token ?? "", enabled: true }]);
    if (c.auth?.type === "basic")
      s += bruDictOut("auth:basic", [
        { name: "username", value: c.auth.username ?? "", enabled: true },
        { name: "password", value: c.auth.password ?? "", enabled: true },
      ]);
    s += bruDictOut(
      "vars:pre-request",
      c.variables.map((v) => ({ name: v.key, value: v.value, enabled: v.enabled })),
    );
    const pre = c.events
      .filter((e) => e.listen === "prerequest")
      .map((e) => e.script)
      .join("\n");
    if (pre) s += bruTextOut("script:pre-request", pre);
    files.push({ path: "collection.bru", content: s.replace(/\n+$/, "\n") || "meta {\n  name: collection\n}\n" });
  }
  const emit = (items: CItem[], dir: string) => {
    const used = new Set<string>();
    items.forEach((it, i) => {
      let slug = bruSlug(it.name);
      while (used.has(slug.toLowerCase())) slug += "_";
      used.add(slug.toLowerCase());
      if (it.kind === "folder") {
        const d = dir + slug + "/";
        files.push({ path: d + "folder.bru", content: `meta {\n  name: ${bruVal(it.name)}\n}\n` });
        emit(it.children, d);
      } else files.push({ path: `${dir}${slug}.bru`, content: writeBruFile(it, i + 1) });
    });
  };
  emit(c.items, "");
  for (const e of c.environments) files.push({ path: `environments/${bruSlug(e.name)}.bru`, content: writeBruEnv(e) });
  return writeBundle(files);
}

// ------------------------------------------------------------------ Thunder Client

function thunderAuth(a: unknown): CAuth | undefined {
  if (!isObj(a)) return undefined;
  const t = str(a.type);
  if (t === "bearer") return { type: "bearer", token: str(a.bearer) };
  if (t === "basic" && isObj(a.basic)) return { type: "basic", username: str(a.basic.username), password: str(a.basic.password) };
  return t && t !== "none" ? { type: "other", other: t } : undefined;
}
export function parseThunder(j: unknown): Collection {
  if (!isObj(j) || !Array.isArray(j.requests)) return bad("not a Thunder Client collection (needs a requests array)");
  const c = newCollection(str(j.collectionName ?? j.name, "Thunder Client collection"));
  const folders = arr(j.folders).filter(isObj);
  const byId = new Map<string, CItem>();
  const parentOf = new Map<string, string>();
  for (const f of folders) {
    const id = str(f._id);
    if (!id || byId.has(id)) {
      c.warnings.push(`Duplicate or missing folder id "${id.slice(0, 40)}".`);
      continue;
    }
    const it = newItem("folder", str(f.name, "Folder"));
    it.id = id;
    byId.set(id, it);
    parentOf.set(id, str(f.containerId));
  }
  const attached = new Set<string>();
  const sorted = [...folders].filter((f) => byId.has(str(f._id))).sort((a, b) => Number(a.sortNum ?? 0) - Number(b.sortNum ?? 0));
  for (const f of sorted) {
    const id = str(f._id);
    // walk up to detect cycles
    let cur = parentOf.get(id) ?? "";
    let hops = 0;
    let cyc = false;
    while (cur && hops++ <= MAX_DEPTH + 1) {
      if (cur === id) {
        cyc = true;
        break;
      }
      cur = parentOf.get(cur) ?? "";
    }
    if (cyc || hops > MAX_DEPTH + 1) {
      c.warnings.push(`Folder "${str(f.name)}" is part of a containerId cycle and was moved to the top level.`);
      c.items.push(byId.get(id)!);
    } else {
      const p = byId.get(parentOf.get(id) ?? "");
      (p ? p.children : c.items).push(byId.get(id)!);
    }
    attached.add(id);
  }
  const reqs = arr(j.requests)
    .filter(isObj)
    .sort((a, b) => Number(a.sortNum ?? 0) - Number(b.sortNum ?? 0));
  if (reqs.length > MAX_NODES) fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
  for (const r of reqs) {
    const q = newItem("request", str(r.name, "Request"));
    q.id = str(r._id);
    q.method = str(r.method, "GET").toUpperCase();
    q.url = addQuery(
      str(r.url),
      arr(r.params)
        .filter(isObj)
        .filter((p) => p.isPath !== true)
        .map((p) => kv(p.name, p.value, p.isDisabled !== true))
        .filter(() => !str(r.url).includes("?")),
    );
    q.headers = arr(r.headers)
      .filter(isObj)
      .map((h) => kv(h.name, h.value, h.isDisabled !== true));
    q.auth = thunderAuth(r.auth);
    const b = isObj(r.body) ? r.body : {};
    const bt = str(b.type);
    if (bt === "json") q.body = { mode: "json", text: str(b.raw) };
    else if (bt === "xml") q.body = { mode: "xml", text: str(b.raw) };
    else if (bt === "text") q.body = { mode: "text", text: str(b.raw) };
    else if (bt === "graphql") q.body = { mode: "graphql", text: str(isObj(b.graphql) ? b.graphql.query : b.raw) };
    else if (bt === "form-encode" || bt === "formdata")
      q.body = {
        mode: bt === "formdata" ? "formdata" : "urlencoded",
        fields: arr(b.form)
          .filter(isObj)
          .map((f) => ({ ...kv(f.name, f.value, true), kind: "text" as const })),
      };
    for (const t of arr(r.tests).filter(isObj)) {
      const type = str(t.type);
      const act = str(t.action);
      const OP: Record<string, string> = { equal: "==", notequal: "!=", greater: ">", less: "<" };
      if (type === "res-code" && OP[act]) q.asserts.push(`status ${OP[act]} ${str(t.value)}`);
      else if (type === "res-time" && OP[act]) q.asserts.push(`time ${OP[act]} ${str(t.value)}`);
      else if (type === "res-body" && act === "contains") q.asserts.push(`body contains ${str(t.value)}`);
      else if (type === "json-query" && OP[act])
        q.asserts.push(`json $.${str(t.custom).replace(/^json\./, "")} ${OP[act]} ${str(t.value)}`);
      else if (type === "set-env-var") c.warnings.push(`Thunder test "set-env-var" on "${q.name}" is not converted.`);
    }
    const parent = byId.get(str(r.containerId));
    (parent ? parent.children : c.items).push(q);
  }
  return c;
}
export function writeThunder(c: Collection): string {
  const folders: Json[] = [];
  const requests: Json[] = [];
  const colId = fnv("col:" + c.name);
  let sort = 0;
  const emit = (items: CItem[], parent: string, path: string[]) => {
    for (const it of items) {
      sort += 10000;
      const id = fnv([...path, it.name, it.url, String(sort)].join("\u0001")).slice(0, 8) + "-" + fnv(it.name + sort).slice(0, 4);
      if (it.kind === "folder") {
        folders.push({ _id: id, name: it.name, containerId: parent, created: "1970-01-01T00:00:00.000Z", sortNum: sort });
        emit(it.children, id, [...path, it.name]);
      } else {
        const body: Json = { type: "none", raw: "", form: [] };
        if (it.body.mode === "json" || it.body.mode === "xml" || it.body.mode === "text") {
          body.type = it.body.mode;
          body.raw = it.body.text ?? "";
        } else if (it.body.mode === "raw") {
          body.type = "text";
          body.raw = it.body.text ?? "";
        } else if (it.body.mode === "urlencoded" || it.body.mode === "formdata") {
          body.type = it.body.mode === "formdata" ? "formdata" : "form-encode";
          body.form = (it.body.fields ?? []).map((f) => ({ name: f.name, value: f.value }));
        } else if (it.body.mode === "graphql") {
          body.type = "graphql";
          body.graphql = { query: it.body.text ?? "", variables: "" };
        }
        const s = splitUrl(it.url);
        const r: Json = {
          _id: id,
          colId,
          containerId: parent,
          name: it.name,
          url: it.url,
          method: it.method,
          sortNum: sort,
          created: "1970-01-01T00:00:00.000Z",
          modified: "1970-01-01T00:00:00.000Z",
          headers: it.headers.map((h) => ({ name: h.name, value: h.value, ...(h.enabled ? {} : { isDisabled: true }) })),
          params: s.query.map((q) => ({ name: q.key, value: q.value, isPath: false })),
          body,
          tests: it.asserts.flatMap((a) => {
            const m = /^(status|time)\s*(==|!=|>|<)\s*(\S+)$/.exec(a.trim());
            if (!m) return [];
            const act = { "==": "equal", "!=": "notequal", ">": "greater", "<": "less" }[m[2]];
            return [{ type: m[1] === "status" ? "res-code" : "res-time", custom: "", action: act, value: m[3] }];
          }),
        };
        if (it.auth?.type === "bearer") r.auth = { type: "bearer", bearer: it.auth.token ?? "" };
        if (it.auth?.type === "basic")
          r.auth = { type: "basic", basic: { username: it.auth.username ?? "", password: it.auth.password ?? "" } };
        requests.push(r);
      }
    }
  };
  emit(c.items, "", []);
  return (
    JSON.stringify(
      {
        clientName: "Thunder Client",
        collectionName: c.name,
        collectionId: colId,
        dateExported: "1970-01-01T00:00:00.000Z",
        version: "1.2",
        folders,
        requests,
      },
      null,
      2,
    ) + "\n"
  );
}
export function parseThunderEnv(j: unknown): CEnvironment {
  if (!isObj(j) || !Array.isArray(j.data)) return bad("not a Thunder Client environment (needs a data array)");
  return {
    name: str(j.name, "Environment"),
    variables: j.data.filter(isObj).map((d) => ({ key: str(d.name), value: str(d.value), secret: secretish(str(d.name)), enabled: true })),
  };
}
export const writeThunderEnv = (e: CEnvironment): string =>
  JSON.stringify(
    {
      _id: fnv("env:" + e.name).slice(0, 8),
      name: e.name,
      default: false,
      global: false,
      sortNum: 1,
      created: "1970-01-01T00:00:00.000Z",
      data: e.variables.filter((v) => v.enabled).map((v) => ({ name: v.key, value: v.value })),
    },
    null,
    2,
  ) + "\n";

// ------------------------------------------------------------------ .http / .rest

const HTTP_METHODS = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE|CONNECT)\s+(\S.*?)(?:\s+HTTP\/[\d.]+)?\s*$/i;
export function parseHttpFile(text: string): Collection {
  const c = newCollection("HTTP file");
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  type Blk = { title: string; name: string; lines: string[] };
  const blocks: Blk[] = [];
  let cur: Blk = { title: "", name: "", lines: [] };
  for (const l of lines) {
    if (/^###/.test(l)) {
      blocks.push(cur);
      cur = { title: l.replace(/^#+\s*/, "").trim(), name: "", lines: [] };
    } else cur.lines.push(l);
  }
  blocks.push(cur);
  let count = 0;
  const folderMap = new Map<string, CItem>();
  const place = (it: CItem, path: string[]) => {
    let list = c.items;
    let key = "";
    for (const d of path) {
      key += "/" + d;
      let f = folderMap.get(key);
      if (!f) {
        f = newItem("folder", d);
        folderMap.set(key, f);
        list.push(f);
      }
      list = f.children;
    }
    list.push(it);
  };
  for (const b of blocks) {
    const ls = b.lines;
    let i = 0;
    let name = "";
    const asserts: string[] = [];
    const descr: string[] = [];
    const vars = (l: string): boolean => {
      const m = /^@([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(l.trim());
      if (!m) return false;
      c.variables.push({ key: m[1], value: m[2].trim(), secret: secretish(m[1]), enabled: true });
      return true;
    };
    for (; i < ls.length; i++) {
      const l = ls[i];
      const t = l.trim();
      if (!t) continue;
      if (vars(l)) continue;
      const nm = /^(?:#|\/\/)\s*@name\s+(\S.*)$/.exec(t);
      if (nm) {
        name = nm[1].trim();
        continue;
      }
      const as = /^(?:#|\/\/)\s*@assert\s+(.+)$/.exec(t);
      if (as) {
        asserts.push(as[1].trim());
        continue;
      }
      if (/^(#|\/\/)/.test(t)) {
        const d = /^(?:#|\/\/)\s?(.*)$/.exec(t)?.[1] ?? "";
        if (!/^@/.test(d)) descr.push(d);
        continue;
      }
      break;
    }
    if (i >= ls.length) continue;
    const first = ls[i].trim();
    const mm = HTTP_METHODS.exec(first);
    let method = "GET";
    let url = first;
    if (mm) {
      method = mm[1].toUpperCase();
      url = mm[2];
    } else if (/^(https?:\/\/|\{\{|\/)/i.test(first)) {
      url = first.replace(/\s+HTTP\/[\d.]+$/i, "");
    } else {
      c.warnings.push(`Line "${first.slice(0, 60)}" is not a request line and was skipped.`);
      continue;
    }
    i++;
    while (i < ls.length && /^\s+[?&]/.test(ls[i])) url += ls[i++].trim();
    url = url.replace(/\s+HTTP\/[\d.]+$/i, "");
    const it = newItem("request", "");
    it.method = method;
    it.url = url;
    it.asserts = asserts;
    if (descr.length) it.description = descr.join("\n");
    const headers: CKV[] = [];
    for (; i < ls.length && ls[i].trim() !== ""; i++) {
      const hm = /^([^\s:][^:]*):\s*(.*)$/.exec(ls[i].trim());
      if (/^(#|\/\/)/.test(ls[i].trim())) continue;
      if (hm) headers.push({ name: hm[1].trim(), value: hm[2].trim(), enabled: true });
    }
    it.headers = headers;
    let body = ls.slice(i + 1);
    const hasHandler = body.findIndex((l) => /^>\s*(\{%|\S)/.test(l) || /^<>\s/.test(l));
    if (hasHandler >= 0) {
      if (body.slice(hasHandler).some((l) => /^>\s*\{%/.test(l)))
        c.warnings.push(`Response handler script of "${name || first}" is shown as a comment and is NOT executed.`);
      it.events.push({ listen: "test", script: body.slice(hasHandler).join("\n").replace(/^>\s*/, "").trim() });
      body = body.slice(0, hasHandler);
    }
    while (body.length && body[body.length - 1].trim() === "") body.pop();
    const ct = ctOf(headers);
    const raw = body.join("\n");
    const fileRef = /^<@?\s+(\S.*)$/.exec(body.length === 1 ? body[0].trim() : "");
    if (fileRef) it.body = { mode: "file", text: fileRef[1].trim() };
    else if (/multipart\/form-data/i.test(ct) && /boundary=/i.test(ct))
      it.body = parseMultipart(raw, /boundary=("?)([^";]+)\1/i.exec(ct)?.[2] ?? "") ?? { mode: "raw", text: raw };
    else if (/x-www-form-urlencoded/i.test(ct) && raw) {
      it.body = {
        mode: "urlencoded",
        fields: raw
          .replace(/\n\s*&/g, "&")
          .split("&")
          .filter(Boolean)
          .map((p) => {
            const k = p.indexOf("=");
            return {
              name: (k < 0 ? p : p.slice(0, k)).trim(),
              value: k < 0 ? "" : p.slice(k + 1).trim(),
              enabled: true,
              kind: "text" as const,
            };
          }),
      };
    } else if (raw) it.body = { mode: guessBodyMode(raw, ct), text: raw };
    const title = b.title && !/^[=#\-\s]*$/.test(b.title) ? b.title : "";
    const full = name || title || `${it.method} ${url.replace(/^https?:\/\/[^/]+/, "").slice(0, 60) || "/"}`;
    // Folders come from the `### Folder / Request` title; `# @name`, when present, names the request (used for chaining).
    const split = (s: string) =>
      s
        .split(/\s\/\s/)
        .map((x) => x.trim())
        .filter(Boolean);
    const named = split(name);
    const titled = split(title || name || full);
    it.name = named[named.length - 1] ?? titled[titled.length - 1] ?? full;
    it.id = name ? name : "";
    count++;
    if (count > MAX_NODES) fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
    place(it, titled.slice(0, -1));
  }
  if (count === 0) bad("no request found in the .http file");
  return c;
}
function parseMultipart(raw: string, boundary: string): CBody | null {
  if (!boundary) return null;
  const parts = raw.split(new RegExp(`^--${boundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:--)?\\s*$`, "m"));
  const fields: CField[] = [];
  for (const p of parts.slice(1)) {
    const t = p.replace(/^\n/, "");
    if (!t.trim()) continue;
    const idx = t.indexOf("\n\n");
    const head = idx < 0 ? t : t.slice(0, idx);
    const val = idx < 0 ? "" : t.slice(idx + 2).replace(/\n$/, "");
    const name = /name="([^"]*)"/.exec(head)?.[1] ?? "";
    const file = /filename="([^"]*)"/.exec(head)?.[1];
    const ref = /^<@?\s+(\S.*)$/.exec(val.trim());
    const ctt = /^Content-Type:\s*(\S+)/im.exec(head)?.[1];
    if (file !== undefined || ref)
      fields.push({ name, value: ref ? ref[1].trim() : (file ?? ""), enabled: true, kind: "file", ...(ctt ? { contentType: ctt } : {}) });
    else fields.push({ name, value: val, enabled: true, kind: "text" });
  }
  return fields.length ? { mode: "formdata", fields } : null;
}
const HTTP_BOUNDARY = "LearningModeBoundary";
function httpAuthLine(a: CAuth | undefined): string | null {
  if (!a) return null;
  if (a.type === "bearer") return `Authorization: Bearer ${a.token ?? ""}`;
  if (a.type === "basic") {
    const u = a.username ?? "";
    const p = a.password ?? "";
    return u.includes("{{") || p.includes("{{") ? `Authorization: Basic ${u}:${p}` : `Authorization: Basic ${b64(`${u}:${p}`)}`;
  }
  return null;
}
export function writeHttpFile(c: Collection): string {
  const out: string[] = [];
  out.push(`# ${c.name.replace(/\n/g, " ")}`);
  for (const v of c.variables.filter((x) => x.enabled)) out.push(`@${v.key} = ${v.value.replace(/\n/g, " ")}`);
  const emit = (items: CItem[], path: string[], inherited: CAuth | undefined) => {
    for (const it of items) {
      if (it.kind === "folder") {
        emit(it.children, [...path, it.name], it.auth ?? inherited);
        continue;
      }
      out.push("", `### ${[...path, it.name].join(" / ").replace(/\n/g, " ")}`);
      if (it.description) for (const d of it.description.split("\n")) if (!/^\s*@assert\s/.test(d)) out.push(`# ${d}`);
      for (const a of it.asserts) out.push(`# @assert ${a}`);
      out.push(`${it.method} ${it.url}`);
      const hs = it.headers.filter((h) => h.enabled).map((h) => `${h.name}: ${h.value}`);
      const al = httpAuthLine(it.auth ?? inherited);
      if (al && !hs.some((h) => /^authorization:/i.test(h))) hs.push(al);
      const b = it.body;
      const ctHeader = hs.find((h) => /^content-type:/i.test(h));
      const boundary = /boundary=("?)([^";\s]+)\1/i.exec(ctHeader ?? "")?.[2] ?? HTTP_BOUNDARY;
      if (b.mode === "formdata" && !ctHeader) hs.push(`Content-Type: multipart/form-data; boundary=${boundary}`);
      if (b.mode === "urlencoded" && !hs.some((h) => /^content-type:/i.test(h))) hs.push("Content-Type: application/x-www-form-urlencoded");
      if (b.mode === "json" && !hs.some((h) => /^content-type:/i.test(h))) hs.push("Content-Type: application/json");
      if (b.mode === "xml" && !hs.some((h) => /^content-type:/i.test(h))) hs.push("Content-Type: application/xml");
      out.push(...hs.map((h) => h.replace(/\n/g, " ")));
      if (b.mode !== "none") {
        out.push("");
        if (b.mode === "file") out.push(`< ${b.text ?? ""}`);
        else if (b.mode === "urlencoded")
          out.push(
            (b.fields ?? [])
              .filter((f) => f.enabled)
              .map((f) => `${f.name}=${f.value}`)
              .join("&"),
          );
        else if (b.mode === "formdata") {
          for (const f of (b.fields ?? []).filter((x) => x.enabled)) {
            out.push(`--${boundary}`);
            if (f.kind === "file")
              out.push(
                `Content-Disposition: form-data; name="${f.name}"; filename="${f.value.split("/").pop()}"`,
                `Content-Type: ${f.contentType ?? "application/octet-stream"}`,
                "",
                `< ${f.value}`,
              );
            else out.push(`Content-Disposition: form-data; name="${f.name}"`, "", f.value);
          }
          out.push(`--${boundary}--`);
        } else out.push(b.text ?? "");
      }
      if (it.events.length) c.warnings.push(`Scripts of "${it.name}" cannot be written to a .http file and were left out.`);
    }
  };
  emit(c.items, [], c.auth);
  return out.join("\n") + "\n";
}

// ------------------------------------------------------------------ HAR

export function parseHar(j: unknown): Collection {
  if (!isObj(j) || !isObj(j.log) || !Array.isArray(j.log.entries)) return bad("not a HAR file (needs log.entries)");
  const c = newCollection("HAR import");
  const entries = j.log.entries;
  if (entries.length > MAX_NODES)
    fail("TOO_MANY", ["The collection has more than {max} items.", "បណ្តុំមានធាតុលើស {max}។"], { max: MAX_NODES });
  let secrets = 0;
  for (const e of entries) {
    if (!isObj(e) || !isObj(e.request)) continue;
    const r = e.request;
    const q = newItem("request", "");
    q.method = str(r.method, "GET").toUpperCase();
    q.url = str(r.url);
    q.headers = arr(r.headers)
      .filter(isObj)
      .filter((h) => !str(h.name).startsWith(":"))
      .map((h) => kv(h.name, h.value));
    secrets += q.headers.filter((h) => secretish(h.name)).length;
    const pd = isObj(r.postData) ? r.postData : null;
    if (pd) {
      const mime = str(pd.mimeType);
      if (Array.isArray(pd.params) && pd.params.length && !pd.text)
        q.body = {
          mode: /multipart/.test(mime) ? "formdata" : "urlencoded",
          fields: pd.params
            .filter(isObj)
            .map((p) => ({ ...kv(p.name, p.fileName ?? p.value), kind: p.fileName ? ("file" as const) : ("text" as const) })),
        };
      else if (pd.text !== undefined) q.body = { mode: guessBodyMode(str(pd.text), mime), text: str(pd.text) };
    }
    const u = splitUrl(q.url);
    q.name = `${q.method} ${("/" + u.path.join("/")).slice(0, 80)}`;
    if (isObj(e.response) && e.response.status)
      q.description = `Recorded response: ${str(e.response.status)} ${str(e.response.statusText)}`.trim();
    c.items.push(q);
  }
  if (!c.items.length) bad("the HAR file has no requests");
  if (secrets)
    c.warnings.push(
      `${secrets} header(s) of the HAR file look like credentials (Authorization, Cookie ...). HAR files from real sessions are sensitive.`,
    );
  return c;
}
export function writeHar(c: Collection): string {
  const entries = requestsOf(inheritAuth(c)).map(({ item: it }) => {
    const u = splitUrl(it.url);
    const ct = ctOf(it.headers);
    const headers = it.headers.filter((h) => h.enabled).map((h) => ({ name: h.name, value: h.value }));
    if (!headers.some((h) => h.name.toLowerCase() === "authorization")) {
      if (it.auth?.type === "bearer") headers.push({ name: "Authorization", value: `Bearer ${it.auth.token ?? ""}` });
      else if (it.auth?.type === "basic")
        headers.push({ name: "Authorization", value: `Basic ${b64(`${it.auth.username ?? ""}:${it.auth.password ?? ""}`)}` });
      else if (it.auth?.type === "apikey" && it.auth.in !== "query" && it.auth.key)
        headers.push({ name: it.auth.key, value: it.auth.value ?? "" });
    }
    const req: Json = {
      method: it.method,
      url: it.url,
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers,
      queryString: u.query.map((q) => ({ name: q.key, value: q.value })),
      headersSize: -1,
      bodySize: -1,
    };
    if (it.body.mode === "urlencoded" || it.body.mode === "formdata")
      req.postData = {
        mimeType: it.body.mode === "urlencoded" ? "application/x-www-form-urlencoded" : ct || "multipart/form-data",
        params: (it.body.fields ?? []).map((f) => ({ name: f.name, ...(f.kind === "file" ? { fileName: f.value } : { value: f.value }) })),
      };
    else if (it.body.mode !== "none")
      req.postData = {
        mimeType: ct || (it.body.mode === "json" ? "application/json" : it.body.mode === "xml" ? "application/xml" : "text/plain"),
        text: it.body.text ?? "",
      };
    return {
      startedDateTime: "1970-01-01T00:00:00.000Z",
      time: 0,
      request: req,
      response: {
        status: 0,
        statusText: "",
        httpVersion: "HTTP/1.1",
        cookies: [],
        headers: [],
        content: { size: 0, mimeType: "x-unknown" },
        redirectURL: "",
        headersSize: -1,
        bodySize: -1,
      },
      cache: {},
      timings: { send: 0, wait: 0, receive: 0 },
    };
  });
  return JSON.stringify({ log: { version: "1.2", creator: { name: "Learning Mode", version: "1.0" }, entries } }, null, 2) + "\n";
}

// ------------------------------------------------------------------ detection and top level

function tryJson(text: string): unknown {
  const t = text.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}
export function detectFormat(text: string): CollectionFormat | null {
  const j = tryJson(text);
  if (isObj(j)) {
    if (j._type === "export" || Array.isArray(j.resources)) return "insomnia";
    if (isObj(j.log) && Array.isArray(j.log.entries)) return "har";
    if (isObj(j.info) && Array.isArray(j.item)) return "postman";
    if (Array.isArray(j.requests) && (j.clientName === "Thunder Client" || "collectionName" in j || "folders" in j)) return "thunder";
    return null;
  }
  if (/^\s*type:\s*collection\.insomnia\.rest\/5/m.test(text)) return "insomnia5";
  if (/^----- file: .+ -----\s*$/m.test(text) || /^meta\s*\{\s*$/m.test(text)) return "bruno";
  if (/^\s*(?:###|@\w[\w.-]*\s*=|(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\S)/im.test(text)) return "http";
  return null;
}
export function checkSize(text: string): void {
  if (text.length > LIMITS.inputChars) fail("TOO_LARGE", ERR.tooLarge, { limit: String(LIMITS.inputChars) });
}
export function parseJsonLoose(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    return bad(`${what} is not valid JSON (${e instanceof Error ? e.message : String(e)})`);
  }
}
export function parseCollection(
  text: string,
  format: CollectionFormat | "auto" = "auto",
): { collection: Collection; format: CollectionFormat } {
  checkSize(text);
  const f = format === "auto" ? detectFormat(text) : format;
  if (!f) return bad("the format could not be detected; choose it explicitly (Postman, Insomnia, Bruno, Thunder Client, .http, HAR)");
  let c: Collection;
  switch (f) {
    case "postman":
      c = parsePostman(parseJsonLoose(text, "The Postman collection"));
      break;
    case "insomnia":
      c = parseInsomnia(parseJsonLoose(text, "The Insomnia export"));
      break;
    case "insomnia5":
      c = parseInsomnia5(text);
      break;
    case "bruno":
      c = parseBruno(text);
      break;
    case "thunder":
      c = parseThunder(parseJsonLoose(text, "The Thunder Client collection"));
      break;
    case "har":
      c = parseHar(parseJsonLoose(text, "The HAR file"));
      break;
    default:
      c = parseHttpFile(text);
  }
  walk(c.items, (it) => {
    if (it.kind === "request" && !it.asserts.length)
      for (const line of (it.description ?? "").split("\n")) {
        const m = /^\s*@assert\s+(.+)$/.exec(line);
        if (m) it.asserts.push(m[1].trim());
      }
  });
  const dup = ensureIds(c);
  if (dup.length) c.warnings.push(`${dup.length} duplicate item id(s) were replaced by new unique ids.`);
  return { collection: c, format: f };
}
/** Copies the inherited auth (folder, then collection) onto requests of formats that have no inheritance. */
export function inheritAuth(c: Collection): Collection {
  const r = cloneCollection(c);
  const down = (items: CItem[], a: CAuth | undefined) => {
    for (const it of items) {
      const mine = it.auth && it.auth.type !== "inherit" ? it.auth : a;
      if (it.kind === "folder") down(it.children, mine);
      else if (!it.auth || it.auth.type === "inherit") it.auth = mine && mine.type !== "none" ? { ...mine } : undefined;
    }
  };
  down(r.items, c.auth && c.auth.type !== "none" ? c.auth : undefined);
  return r;
}
export function writeCollection(c0: Collection, format: CollectionFormat, o: { postmanVersion?: "2.0" | "2.1" } = {}): string {
  const c = format === "insomnia" || format === "insomnia5" || format === "thunder" ? inheritAuth(c0) : c0;
  switch (format) {
    case "postman":
      return writePostman(c, o.postmanVersion ?? "2.1");
    case "insomnia":
      return writeInsomnia(c);
    case "insomnia5":
      return writeInsomnia5(c);
    case "bruno":
      return writeBruno(c);
    case "thunder":
      return writeThunder(c);
    case "har":
      return writeHar(c);
    default:
      return writeHttpFile(c);
  }
}
export const FORMAT_EXT: Record<CollectionFormat, { name: (n: string) => string; mime: string }> = {
  postman: { name: (n) => `${n}.postman_collection.json`, mime: "application/json" },
  insomnia: { name: (n) => `${n}.insomnia.json`, mime: "application/json" },
  insomnia5: { name: (n) => `${n}.insomnia.yaml`, mime: "application/yaml" },
  bruno: { name: (n) => `${n}.bruno-bundle.txt`, mime: "text/plain" },
  thunder: { name: (n) => `thunder-collection_${n}.json`, mime: "application/json" },
  http: { name: (n) => `${n}.http`, mime: "text/plain" },
  har: { name: (n) => `${n}.har`, mime: "application/json" },
};
export const fileBase = (name: string): string =>
  name
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "collection";

/** Environments of any supported format (one or several). */
export function parseEnvironments(text: string): { environments: CEnvironment[]; format: string } {
  checkSize(text);
  const t = text.trim();
  if (!t) return fail("MISSING_INPUT", ERR.empty);
  if (/^----- file: /m.test(t)) {
    const envs: CEnvironment[] = [];
    for (const f of parseBundle(t)) {
      const nm = (f.path.split("/").pop() ?? f.path).replace(/\.(bru|json|env)$|\.postman_environment\.json$/g, "");
      const r = parseEnvironments(f.content);
      envs.push(...r.environments.map((e) => (e.name === "Environment" || e.name === "dotenv" ? { ...e, name: nm } : e)));
    }
    return { environments: envs, format: "bundle" };
  }
  const j = tryJson(t);
  if (isObj(j)) {
    if (Array.isArray(j.values)) return { environments: [parsePostmanEnv(j)], format: "postman" };
    if (Array.isArray(j.data) && !Array.isArray(j.requests)) return { environments: [parseThunderEnv(j)], format: "thunder" };
    if (Array.isArray(j.resources)) {
      const c = parseInsomnia(j);
      return {
        environments: [...(c.variables.length ? [{ name: "Base Environment", variables: c.variables }] : []), ...c.environments],
        format: "insomnia",
      };
    }
    const entries = Object.entries(j);
    if (entries.length && entries.every(([, v]) => isObj(v)))
      return {
        environments: entries.map(([name, v]) => ({
          name,
          variables: Object.entries(v as Json).map(([k, x]) => ({
            key: k,
            value: typeof x === "string" ? x : JSON.stringify(x),
            secret: secretish(k),
            enabled: true,
          })),
        })),
        format: "http-client.env.json",
      };
    return {
      environments: [
        {
          name: "Environment",
          variables: entries.map(([k, v]) => ({
            key: k,
            value: typeof v === "string" ? v : JSON.stringify(v),
            secret: secretish(k),
            enabled: true,
          })),
        },
      ],
      format: "json",
    };
  }
  if (/^\s*type:\s*collection\.insomnia\.rest\/5/m.test(t)) {
    const c = parseInsomnia5(t);
    return {
      environments: [...(c.variables.length ? [{ name: "Base Environment", variables: c.variables }] : []), ...c.environments],
      format: "insomnia5",
    };
  }
  if (/^\s*vars(:secret)?\s*[{[]/m.test(t)) return { environments: [parseBruEnv(t)], format: "bruno" };
  const vars = parseDotenv(t);
  if (!vars.length) return bad("no environment variables found");
  return { environments: [{ name: "dotenv", variables: vars }], format: "dotenv" };
}
export type EnvFormat = "postman" | "insomnia" | "bruno" | "thunder" | "dotenv" | "json";
export const ENV_FORMATS: readonly EnvFormat[] = ["postman", "insomnia", "bruno", "thunder", "dotenv", "json"];
export function writeEnvironments(envs: CEnvironment[], format: EnvFormat): string {
  if (!envs.length) return fail("MISSING_INPUT", ERR.empty);
  if (format === "insomnia") {
    const c = newCollection("Environments");
    c.environments = envs;
    return writeInsomnia(c);
  }
  const one = (e: CEnvironment): string => {
    switch (format) {
      case "postman":
        return writePostmanEnv(e);
      case "bruno":
        return writeBruEnv(e);
      case "thunder":
        return writeThunderEnv(e);
      case "dotenv":
        return (
          e.variables
            .filter((v) => v.enabled)
            .map((v) => `${v.key}=${dotenvQuote(v.value)}`)
            .join("\n") + "\n"
        );
      default: {
        const o: Json = {};
        for (const v of e.variables.filter((x) => x.enabled)) put(o, v.key, v.value);
        return JSON.stringify(o, null, 2) + "\n";
      }
    }
  };
  if (envs.length === 1) return one(envs[0]);
  const ext = { postman: ".postman_environment.json", bruno: ".bru", thunder: ".json", dotenv: ".env", json: ".json", insomnia: ".json" }[
    format
  ];
  return writeBundle(envs.map((e) => ({ path: safePath(e.name) + ext, content: one(e) })));
}

/** Replaces secret values by a placeholder (auth values, secret headers, secret variables). Returns a modified copy. */
export function redactCollection(c: Collection, mask = "<redacted>"): Collection {
  const r = cloneCollection(c);
  const auth = (a: CAuth | undefined) => {
    if (!a) return;
    if (a.token) a.token = /^\{\{.*\}\}$/.test(a.token) ? a.token : mask;
    if (a.password) a.password = /^\{\{.*\}\}$/.test(a.password) ? a.password : mask;
    if (a.type === "apikey" && a.value && !/^\{\{.*\}\}$/.test(a.value)) a.value = mask;
  };
  auth(r.auth);
  walk(r.items, (it) => {
    auth(it.auth);
    for (const h of it.headers) if (secretish(h.name) && !/^\{\{.*\}\}$/.test(h.value)) h.value = mask;
  });
  for (const v of [...r.variables, ...r.environments.flatMap((e) => e.variables)])
    if ((v.secret || secretish(v.key)) && !/^\{\{.*\}\}$/.test(v.value) && v.value) v.value = mask;
  return r;
}

export type PairMsg = Pair;
