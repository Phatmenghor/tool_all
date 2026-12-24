/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI generators and structure tools: skeleton and security-scheme builders, merge / split / bundle, Postman exchange (through the shared
 * collection model of core/postman.ts), compact client SDKs, server stubs and test-case plans. Everything is pure text in, text out. */
import { inferSchema } from "./codegen";
import {
  ensureIds,
  newCollection,
  newItem,
  parseBundle,
  parsePostman,
  safePath,
  writeBundle,
  writePostman,
  type BundleFile,
  type CAuth,
  type CBody,
  type CItem,
  type Collection,
} from "./postman";
import {
  HTTP_METHODS,
  camel,
  clone,
  exampleFromSchema,
  getAt,
  isExt,
  isJsonMime,
  isObj,
  mediaEntries,
  mediaExample,
  operations,
  parseDocument,
  pascal,
  ptrParts,
  refName,
  resolveObj,
  rewriteRefs,
  serversOf,
  snake,
  type Obj,
  type OasVersion,
  type Operation,
} from "./openapi";
import { convertVersion, toOas3, type TargetVersion } from "./openapi-convert";
import { fail } from "./spec";

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const put = (o: Obj, k: string, v: unknown): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};

// ---------------------------------------------------------------- skeleton + security schemes

export interface SkeletonOpts {
  title: string;
  version: string;
  description: string;
  serverUrl: string;
  resources: string[];
  operations: string[];
  security: "none" | "bearer" | "apiKey" | "basic" | "oauth2";
  target: TargetVersion;
}

export function buildSkeleton(o: SkeletonOpts): { doc: Obj; warnings: string[] } {
  const doc: Obj = {
    openapi: "3.0.3",
    info: { title: o.title, version: o.version, ...(o.description ? { description: o.description } : {}) },
  };
  if (o.serverUrl) doc.servers = [{ url: o.serverUrl }];
  const tags: Obj[] = [];
  const paths: Obj = {};
  const schemas: Obj = {
    Error: {
      type: "object",
      required: ["code", "message"],
      properties: { code: { type: "integer", format: "int32", example: 400 }, message: { type: "string", example: "Bad request" } },
    },
  };
  const errResp = (description: string) => ({
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
  });
  const has = (x: string) => o.operations.includes(x);
  for (const res of o.resources) {
    const plural = snake(res).replace(/_/g, "-") || "items";
    const type = pascal(res.replace(/s$/i, "")) || "Item";
    const idParam = camel(res.replace(/s$/i, "")) + "Id";
    tags.push({ name: plural, description: `Operations on ${plural}` });
    schemas[type] = {
      type: "object",
      required: ["id", "name"],
      properties: {
        id: { type: "integer", format: "int64", readOnly: true, example: 1 },
        name: { type: "string", example: "Example" },
        createdAt: { type: "string", format: "date-time", readOnly: true },
      },
    };
    schemas[type + "Input"] = { type: "object", required: ["name"], properties: { name: { type: "string", example: "Example" } } };
    const coll: Obj = {};
    const item: Obj = {};
    const body = { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${type}Input` } } } };
    const idP = {
      name: idParam,
      in: "path",
      required: true,
      description: `Identifier of the ${type}`,
      schema: { type: "integer", format: "int64" },
    };
    if (has("list"))
      coll.get = {
        tags: [plural],
        summary: `List ${plural}`,
        operationId: `list${pascal(plural)}`,
        parameters: [
          {
            name: "limit",
            in: "query",
            description: "Maximum number of items",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
          { name: "offset", in: "query", description: "Items to skip", schema: { type: "integer", minimum: 0, default: 0 } },
        ],
        responses: {
          "200": {
            description: `A page of ${plural}`,
            content: { "application/json": { schema: { type: "array", items: { $ref: `#/components/schemas/${type}` } } } },
          },
          default: errResp("Unexpected error"),
        },
      };
    if (has("create"))
      coll.post = {
        tags: [plural],
        summary: `Create a ${type}`,
        operationId: `create${type}`,
        requestBody: body,
        responses: {
          "201": { description: "Created", content: { "application/json": { schema: { $ref: `#/components/schemas/${type}` } } } },
          "400": errResp("Invalid input"),
          default: errResp("Unexpected error"),
        },
      };
    if (has("read"))
      item.get = {
        tags: [plural],
        summary: `Get a ${type}`,
        operationId: `get${type}`,
        parameters: [idP],
        responses: {
          "200": { description: type, content: { "application/json": { schema: { $ref: `#/components/schemas/${type}` } } } },
          "404": errResp("Not found"),
          default: errResp("Unexpected error"),
        },
      };
    if (has("update"))
      item.put = {
        tags: [plural],
        summary: `Replace a ${type}`,
        operationId: `update${type}`,
        parameters: [idP],
        requestBody: body,
        responses: {
          "200": { description: "Updated", content: { "application/json": { schema: { $ref: `#/components/schemas/${type}` } } } },
          "404": errResp("Not found"),
          default: errResp("Unexpected error"),
        },
      };
    if (has("delete"))
      item.delete = {
        tags: [plural],
        summary: `Delete a ${type}`,
        operationId: `delete${type}`,
        parameters: [idP],
        responses: { "204": { description: "Deleted" }, "404": errResp("Not found"), default: errResp("Unexpected error") },
      };
    if (Object.keys(coll).length) put(paths, `/${plural}`, coll);
    if (Object.keys(item).length) put(paths, `/${plural}/{${idParam}}`, item);
  }
  doc.tags = tags;
  doc.paths = paths;
  doc.components = { schemas };
  if (o.security !== "none") {
    const s = securitySchemeObject(
      o.security === "bearer"
        ? "http-bearer"
        : o.security === "basic"
          ? "http-basic"
          : o.security === "apiKey"
            ? "apikey-header"
            : "oauth2-authorization-code",
      {},
    );
    (doc.components as Obj).securitySchemes = { main: s };
    doc.security = [{ main: o.security === "oauth2" ? ["read", "write"] : [] }];
  }
  return convertDoc(doc, o.target);
}

function convertDoc(doc: Obj, target: TargetVersion): { doc: Obj; warnings: string[] } {
  if (target === "3.0") return { doc, warnings: [] };
  return convertVersion(doc, "3.0", target);
}

export const SCHEME_KINDS = [
  "apikey-header",
  "apikey-query",
  "apikey-cookie",
  "http-basic",
  "http-bearer",
  "oauth2-client-credentials",
  "oauth2-authorization-code",
  "oauth2-password",
  "oauth2-implicit",
  "openid-connect",
  "mutual-tls",
] as const;

export function securitySchemeObject(
  kind: string,
  p: { name?: string; authUrl?: string; tokenUrl?: string; oidcUrl?: string; scopes?: Record<string, string>; bearerFormat?: string },
): Obj {
  const scopes = p.scopes ?? { read: "Read access", write: "Write access" };
  const auth = p.authUrl || "https://auth.example.com/authorize";
  const token = p.tokenUrl || "https://auth.example.com/token";
  switch (kind) {
    case "apikey-header":
      return { type: "apiKey", in: "header", name: p.name || "X-API-Key", description: "API key sent in a header." };
    case "apikey-query":
      return {
        type: "apiKey",
        in: "query",
        name: p.name || "api_key",
        description: "API key sent in the query string (visible in logs: prefer a header).",
      };
    case "apikey-cookie":
      return { type: "apiKey", in: "cookie", name: p.name || "session", description: "Session cookie." };
    case "http-basic":
      return { type: "http", scheme: "basic", description: "HTTP basic authentication." };
    case "http-bearer":
      return {
        type: "http",
        scheme: "bearer",
        bearerFormat: p.bearerFormat || "JWT",
        description: "Bearer token in the Authorization header.",
      };
    case "oauth2-client-credentials":
      return { type: "oauth2", flows: { clientCredentials: { tokenUrl: token, scopes } } };
    case "oauth2-authorization-code":
      return { type: "oauth2", flows: { authorizationCode: { authorizationUrl: auth, tokenUrl: token, scopes } } };
    case "oauth2-password":
      return { type: "oauth2", flows: { password: { tokenUrl: token, scopes } } };
    case "oauth2-implicit":
      return { type: "oauth2", flows: { implicit: { authorizationUrl: auth, scopes } } };
    case "openid-connect":
      return { type: "openIdConnect", openIdConnectUrl: p.oidcUrl || "https://auth.example.com/.well-known/openid-configuration" };
    case "mutual-tls":
      return { type: "mutualTLS", description: "Client certificate (mutual TLS)." };
    default:
      return fail("BAD_OPTION", ["Unknown security scheme kind.", "ប្រភេទ security scheme មិនស្គាល់។"]);
  }
}

// ---------------------------------------------------------------- merge

export interface MergeResult {
  doc: Obj;
  version: OasVersion;
  conflicts: string[];
  renamed: string[];
  warnings: string[];
}

const COMP_KINDS_3 = [
  "schemas",
  "responses",
  "parameters",
  "examples",
  "requestBodies",
  "headers",
  "securitySchemes",
  "links",
  "callbacks",
  "pathItems",
];

export function mergeSpecs(
  a: Obj,
  av: OasVersion,
  b0: Obj,
  bv: OasVersion,
  o: { conflict: "error" | "first" | "second" | "rename"; prefix: string; title?: string },
): MergeResult {
  const warnings: string[] = [];
  let b = clone(b0);
  const version = av;
  if (av !== bv) {
    const r = convertVersion(b0, bv, av);
    b = r.doc;
    warnings.push(`Second spec (${bv}) converted to ${av}.`, ...r.warnings);
  }
  const out: Obj = clone(a);
  const conflicts: string[] = [];
  const renamed: string[] = [];
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const kinds: [string, string][] =
    av === "2.0"
      ? [
          ["definitions", "#/definitions/"],
          ["parameters", "#/parameters/"],
          ["responses", "#/responses/"],
          ["securityDefinitions", "#/securityDefinitions/"],
        ]
      : COMP_KINDS_3.map((k) => [k, `#/components/${k}/`]);
  const mapOf = (d: Obj, kind: string): Obj | undefined =>
    av === "2.0" ? (isObj(d[kind]) ? d[kind] : undefined) : isObj(d.components?.[kind]) ? d.components[kind] : undefined;

  // 1. component renames (second spec) so that refs stay consistent
  if (o.conflict === "rename") {
    const map = new Map<string, string>();
    for (const [kind, prefix] of kinds) {
      const bm = mapOf(b, kind);
      const am = mapOf(out, kind);
      if (!bm || !am) continue;
      for (const name of Object.keys(bm))
        if (own(am, name) && !same(am[name], bm[name])) {
          let nn = o.prefix + name;
          while (own(am, nn) || own(bm, nn)) nn += "_";
          map.set(prefix + name, prefix + nn);
          renamed.push(`${kind}.${name} -> ${nn}`);
          const holder = av === "2.0" ? b : b.components;
          holder[kind][nn] = bm[name];
          delete holder[kind][name];
        }
    }
    if (map.size)
      rewriteRefs(b, (r) => {
        for (const [from, to] of map) if (r === from || r.startsWith(from + "/")) return to + r.slice(from.length);
        return undefined;
      });
  }
  // 2. components
  for (const [kind] of kinds) {
    const bm = mapOf(b, kind);
    if (!bm) continue;
    let am = mapOf(out, kind);
    if (!am) {
      am = {};
      if (av === "2.0") out[kind] = am;
      else {
        if (!isObj(out.components)) out.components = {};
        out.components[kind] = am;
      }
    }
    for (const [name, v] of Object.entries(bm)) {
      if (!own(am, name)) put(am, name, v);
      else if (!same(am[name], v)) {
        conflicts.push(`${av === "2.0" ? kind : "components." + kind}.${name}`);
        if (o.conflict === "second") put(am, name, v);
      }
    }
  }
  // 3. paths
  if (!isObj(out.paths)) out.paths = {};
  for (const [p, bi] of Object.entries<any>(isObj(b.paths) ? b.paths : {})) {
    const ai = out.paths[p];
    if (!isObj(ai) || !isObj(bi)) {
      if (!own(out.paths, p)) put(out.paths, p, bi);
      continue;
    }
    for (const [k, v] of Object.entries(bi)) {
      if (!own(ai, k)) ai[k] = v;
      else if ((HTTP_METHODS as readonly string[]).includes(k) && !same(ai[k], v)) {
        conflicts.push(`paths.${p}.${k}`);
        if (o.conflict === "second") ai[k] = v;
      } else if (k === "parameters" && Array.isArray(v) && Array.isArray(ai.parameters))
        for (const pv of v) if (!ai.parameters.some((x: unknown) => same(x, pv))) ai.parameters.push(pv);
    }
  }
  // 4. lists
  const union = (key: string, id: (x: any) => string) => {
    const bl = b[key];
    if (!Array.isArray(bl)) return;
    const al: any[] = Array.isArray(out[key]) ? out[key] : [];
    for (const x of bl) if (!al.some((y) => id(y) === id(x))) al.push(x);
    out[key] = al;
  };
  union("tags", (t) => String(t?.name));
  union("security", (s) => JSON.stringify(s));
  if (av !== "2.0") union("servers", (s) => String(s?.url));
  if (isObj(b.webhooks)) out.webhooks = { ...b.webhooks, ...(isObj(out.webhooks) ? out.webhooks : {}) };
  for (const k of Object.keys(b)) if (isExt(k) && !own(out, k)) out[k] = b[k];
  if (o.title && isObj(out.info)) out.info.title = o.title;
  if (conflicts.length && o.conflict === "error")
    fail(
      "MERGE_CONFLICT",
      [
        "Merge conflicts: {list}. Choose a conflict policy (first, second or rename).",
        "ភាពជាន់គ្នាពេលបញ្ចូល៖ {list}។ ជ្រើសគោលការណ៍ (first, second ឬ rename)។",
      ],
      { list: conflicts.slice(0, 8).join(", ") + (conflicts.length > 8 ? ", ..." : "") },
    );
  if (version === "2.0") out.swagger = "2.0";
  return { doc: out, version, conflicts, renamed, warnings };
}

// ---------------------------------------------------------------- split

const SPLIT_KINDS = ["schemas", "parameters", "responses", "requestBodies", "headers", "examples"];
const posixDir = (p: string): string => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
function relPath(fromDir: string, to: string): string {
  const a = fromDir.split("/").filter(Boolean);
  const b = to.split("/").filter(Boolean);
  while (a.length && b.length && a[0] === b[0] && b.length > 1) {
    a.shift();
    b.shift();
  }
  return (a.length ? a.map(() => "..").join("/") + "/" : "./") + b.join("/");
}

export function splitSpec(doc0: Obj, ext: "yaml" | "json"): { docs: { path: string; doc: Obj }[]; warnings: string[] } {
  const doc = clone(doc0);
  const warnings: string[] = [];
  const docs: { path: string; doc: Obj }[] = [];
  const splittable = (kind: string, name: string): boolean => SPLIT_KINDS.includes(kind) && safePath(name) === name && !name.includes("/");
  const compPath = (kind: string, name: string) => `components/${kind}/${name}.${ext}`;
  const rewriteFor =
    (fromDir: string) =>
    (ref: string): string | undefined => {
      const m = /^#\/components\/([^/]+)\/([^/]+)(\/.*)?$/.exec(ref);
      if (m) {
        const name = m[2].replace(/~1/g, "/").replace(/~0/g, "~");
        if (splittable(m[1], name)) return relPath(fromDir, compPath(m[1], name)) + (m[3] ? "#" + m[3] : "");
      }
      return fromDir ? relPath(fromDir, `openapi.${ext}`) + ref : undefined;
    };
  const comps = isObj(doc.components) ? doc.components : {};
  for (const kind of SPLIT_KINDS) {
    const m = comps[kind];
    if (!isObj(m)) continue;
    for (const name of Object.keys(m)) {
      if (!splittable(kind, name)) {
        warnings.push(`components.${kind}.${name} stays in the root file (name not file-safe).`);
        continue;
      }
      const content = m[name];
      rewriteRefs(content, rewriteFor(posixDir(compPath(kind, name))));
      docs.push({ path: compPath(kind, name), doc: content });
      delete m[name];
    }
    if (!Object.keys(m).length) delete comps[kind];
  }
  const used = new Set<string>();
  if (isObj(doc.paths))
    for (const p of Object.keys(doc.paths)) {
      const item = doc.paths[p];
      if (!isObj(item) || typeof item.$ref === "string") continue;
      const base =
        p
          .replace(/^\//, "")
          .replace(/[{}]/g, "")
          .replace(/[^A-Za-z0-9._-]+/g, "_")
          .replace(/^_+|_+$/g, "") || "root";
      let file = `paths/${base}.${ext}`;
      for (let i = 2; used.has(file); i++) file = `paths/${base}_${i}.${ext}`;
      used.add(file);
      rewriteRefs(item, rewriteFor("paths"));
      docs.push({ path: file, doc: item });
      doc.paths[p] = { $ref: relPath("", file) };
    }
  if (!Object.keys(comps).length) delete doc.components;
  rewriteRefs(doc, rewriteFor(""));
  docs.unshift({ path: `openapi.${ext}`, doc });
  return { docs, warnings };
}

// ---------------------------------------------------------------- bundle

export interface BundleResult {
  doc: Obj;
  hoisted: string[];
  inlined: number;
  unresolved: string[];
  files: number;
}

function normJoin(dir: string, rel: string): string {
  const parts = (dir ? dir.split("/") : []).concat(rel.split("/"));
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === ".") continue;
    if (p === "..") out.pop();
    else out.push(p);
  }
  return out.join("/");
}

export function bundleSpec(text: string, rootName?: string): BundleResult {
  let files = parseBundle(text);
  if (!files.length) files = [{ path: "openapi.yaml", content: text }];
  if (files.length > 500) fail("TOO_MANY", ["More than {max} files.", "ឯកសារលើស {max}។"], { max: 500 });
  const byPath = new Map(files.map((f) => [f.path, f]));
  const parsed = new Map<string, unknown>();
  const load = (path: string): unknown => {
    if (!parsed.has(path)) parsed.set(path, parseDocument(byPath.get(path)!.content).doc);
    return parsed.get(path);
  };
  const root =
    (rootName && byPath.has(safePath(rootName)) ? safePath(rootName) : undefined) ??
    files.find((f) => /^\s*["']?(openapi|swagger)["']?\s*:/m.test(f.content))?.path ??
    files[0].path;
  const rootDoc = load(root);
  if (!isObj(rootDoc)) fail("INVALID_SPEC", ["The root file is not an object.", "ឯកសារមូលដ្ឋានមិនមែនជា object ទេ។"]);
  const out = clone(rootDoc) as Obj;
  const hoisted: string[] = [];
  const hoistedBy = new Map<string, string>();
  const unresolved = new Set<string>();
  let inlined = 0;
  let nodes = 0;
  const holder = (): Obj => (isObj(out.components) ? out.components : (out.components = {}));
  const walk = (n: unknown, file: string, stack: string[], depth: number): unknown => {
    if (depth > 64 || ++nodes > 300_000) fail("TOO_LARGE", ["The bundle is too large or too deeply nested.", "កញ្ចប់ធំពេក ឬជ្រៅពេក។"]);
    if (Array.isArray(n)) return n.map((v) => walk(v, file, stack, depth + 1));
    if (!isObj(n)) return n;
    if (typeof n.$ref === "string") {
      const ref = n.$ref;
      const siblings: Obj = {};
      for (const k of Object.keys(n)) if (k !== "$ref") put(siblings, k, walk(n[k], file, stack, depth + 1));
      let target: { file: string; frag: string } | null;
      if (ref.startsWith("#")) target = file === root ? null : { file, frag: ref.slice(1) };
      else if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) {
        unresolved.add(ref);
        return { ...n };
      } else {
        const hash = ref.indexOf("#");
        const fp = hash < 0 ? ref : ref.slice(0, hash);
        target = { file: normJoin(posixDir(file), fp), frag: hash < 0 ? "" : ref.slice(hash + 1) };
      }
      if (!target) return { ...n };
      if (!byPath.has(target.file)) {
        unresolved.add(ref);
        return { ...n };
      }
      const m = /^components\/([^/]+)\/([^/]+)\.(?:ya?ml|json)$/.exec(target.file);
      if (m && !target.frag && SPLIT_KINDS.includes(m[1])) {
        const key = `${m[1]}/${m[2]}`;
        let name = m[2];
        const h = holder();
        if (!isObj(h[m[1]])) h[m[1]] = {};
        const existing = hoistedBy.get(key);
        if (!existing) {
          while (own(h[m[1]], name) && !hoistedBy.has(`${m[1]}/${name}!`)) name += "_";
          hoistedBy.set(key, name);
          hoisted.push(`${m[1]}/${name}`);
          put(h[m[1]], name, {});
          h[m[1]][name] = walk(load(target.file), target.file, [...stack, target.file], depth + 1);
        }
        const ref2 = { $ref: `#/components/${m[1]}/${hoistedBy.get(key)}` };
        return Object.keys(siblings).length ? { ...ref2, ...siblings } : ref2;
      }
      const id = target.file + "#" + target.frag;
      if (stack.includes(id)) {
        unresolved.add(ref + " (circular)");
        return { ...n };
      }
      const parts = ptrParts("#" + target.frag);
      const val = parts ? getAt(load(target.file), parts) : undefined;
      if (val === undefined) {
        unresolved.add(ref);
        return { ...n };
      }
      inlined++;
      const inner = walk(val, target.file, [...stack, id], depth + 1);
      return isObj(inner) && Object.keys(siblings).length ? { ...inner, ...siblings } : inner;
    }
    const o: Obj = {};
    for (const k of Object.keys(n)) put(o, k, walk(n[k], file, stack, depth + 1));
    return o;
  };
  const result = walk(out, root, [root], 0) as Obj;
  return { doc: result, hoisted, inlined, unresolved: [...unresolved].sort(), files: files.length };
}
export { writeBundle };

// ---------------------------------------------------------------- Postman

export function openApiToCollection(n: Obj): { collection: Collection; warnings: string[] } {
  const c = newCollection(String(n.info?.title ?? "API"));
  const warnings: string[] = [];
  if (n.info?.description) c.description = String(n.info.description);
  const server = serversOf(n)[0] ?? "https://api.example.com";
  c.variables.push({ key: "baseUrl", value: server, secret: false, enabled: true });
  const schemes = isObj(n.components?.securitySchemes) ? n.components.securitySchemes : {};
  const globalSec = Array.isArray(n.security) && n.security.length ? Object.keys(n.security[0])[0] : undefined;
  const authOf = (name: string | undefined): CAuth | undefined => {
    const d = name ? schemes[name] : undefined;
    if (!isObj(d)) return undefined;
    if (d.type === "http" && String(d.scheme).toLowerCase() === "bearer") return { type: "bearer", token: "{{token}}" };
    if (d.type === "http" && String(d.scheme).toLowerCase() === "basic")
      return { type: "basic", username: "{{username}}", password: "{{password}}" };
    if (d.type === "apiKey" && d.in !== "cookie") return { type: "apikey", key: String(d.name), value: "{{apiKey}}", in: d.in };
    if (d.type === "oauth2" || d.type === "openIdConnect") return { type: "bearer", token: "{{accessToken}}" };
    return undefined;
  };
  const a = authOf(globalSec);
  if (a) {
    c.auth = a;
    const secretKey = a.type === "bearer" ? a.token!.replace(/[{}]/g, "") : a.type === "basic" ? "username" : "apiKey";
    c.variables.push({ key: secretKey, value: "", secret: true, enabled: true });
    if (a.type === "basic") c.variables.push({ key: "password", value: "", secret: true, enabled: true });
  }
  const folders = new Map<string, CItem>();
  for (const o of operations(n)) {
    const tag = Array.isArray(o.op.tags) && o.op.tags.length ? String(o.op.tags[0]) : "default";
    let folder = folders.get(tag);
    if (!folder) {
      folder = newItem("folder", tag);
      folders.set(tag, folder);
      c.items.push(folder);
    }
    const it = newItem("request", String(o.op.summary || o.operationId));
    it.method = o.method.toUpperCase();
    const pathUrl = o.path.replace(/\{([^}]+)\}/g, (_, nm: string) => `:${nm}`);
    const pv = (p: Obj): string => String(exampleFromSchema(p.schema ?? {}, n, {}, String(p.name)) ?? "");
    const q = o.parameters.filter((p) => p.in === "query");
    const pathExamples = new Map(o.parameters.filter((p) => p.in === "path").map((p) => [String(p.name), pv(p)]));
    let url = "{{baseUrl}}" + pathUrl.replace(/:([A-Za-z0-9_.-]+)/g, (_, nm: string) => (pathExamples.has(nm) ? `:${nm}` : `:${nm}`));
    const qs = q.map((p) => `${encodeURIComponent(String(p.name))}=${p.required === true ? encodeURIComponent(pv(p)) : ""}`);
    if (qs.length) url += "?" + qs.join("&");
    it.url = url;
    for (const p of o.parameters.filter((x) => x.in === "header"))
      it.headers.push({
        name: String(p.name),
        value: pv(p),
        enabled: p.required === true,
        ...(p.description ? { description: String(p.description) } : {}),
      });
    const rb = resolveObj(n, o.op.requestBody);
    if (rb) {
      const [mime, media] = mediaEntries(rb.content)[0] ?? ["", {}];
      if (mime) {
        const ex = mediaExample(n, media, { mode: "request" });
        const body: CBody = { mode: "raw" };
        if (isJsonMime(mime)) {
          body.mode = "json";
          body.text = JSON.stringify(ex, null, 2);
        } else if (mime === "application/x-www-form-urlencoded" || mime === "multipart/form-data") {
          body.mode = mime === "multipart/form-data" ? "formdata" : "urlencoded";
          body.fields = Object.entries(isObj(ex) ? ex : {}).map(([k, v]) => ({
            name: k,
            value: typeof v === "string" ? v : JSON.stringify(v),
            enabled: true,
            kind: "text" as const,
          }));
          if (mime === "multipart/form-data") {
            const props = isObj(resolveObj(n, media.schema)?.properties) ? resolveObj(n, media.schema)!.properties : {};
            for (const f of body.fields) if (isObj(props[f.name]) && props[f.name].format === "binary") f.kind = "file";
          }
        } else {
          body.text = typeof ex === "string" ? ex : JSON.stringify(ex);
          it.headers.push({ name: "Content-Type", value: mime, enabled: true });
        }
        it.body = body;
      }
    }
    if (o.op.description) it.description = String(o.op.description);
    const secName = Array.isArray(o.op.security) ? (o.op.security.length ? Object.keys(o.op.security[0])[0] : undefined) : undefined;
    if (Array.isArray(o.op.security)) it.auth = secName ? (authOf(secName) ?? { type: "inherit" }) : { type: "none" };
    const success = Object.keys(isObj(o.op.responses) ? o.op.responses : {}).find((k) => /^2/.test(k));
    if (success) it.asserts.push(`status == ${success}`);
    folder.children.push(it);
  }
  if (!folders.size) warnings.push("The spec has no operations.");
  ensureIds(c);
  return { collection: c, warnings };
}

export const collectionJson = (c: Collection): string => writePostman(c, "2.1");

const SKIP_HEADERS = new Set([
  "content-type",
  "accept",
  "authorization",
  "user-agent",
  "host",
  "content-length",
  "cookie",
  "connection",
  "accept-encoding",
]);

export function collectionToOpenApi(text: string, target: "3.0" | "3.1"): { doc: Obj; warnings: string[]; requests: number } {
  const parsed = parseDocument(text).doc;
  const col = parsePostman(parsed);
  const warnings = [...col.warnings];
  const doc: Obj = {
    openapi: target === "3.1" ? "3.1.0" : "3.0.3",
    info: { title: col.name || "API", version: "1.0.0", ...(col.description ? { description: col.description } : {}) },
    paths: {},
  };
  const tags: string[] = [];
  const ids = new Set<string>();
  const schemes: Obj = {};
  let server = "";
  const vars = new Map(col.variables.map((v) => [v.key, v.value]));
  let requests = 0;
  const addAuth = (a: CAuth | undefined): Obj[] | undefined => {
    if (!a || a.type === "none" || a.type === "inherit") return undefined;
    if (a.type === "bearer") put(schemes, "bearerAuth", { type: "http", scheme: "bearer" });
    else if (a.type === "basic") put(schemes, "basicAuth", { type: "http", scheme: "basic" });
    else if (a.type === "apikey")
      put(schemes, "apiKeyAuth", { type: "apiKey", in: a.in === "query" ? "query" : "header", name: a.key || "X-API-Key" });
    else {
      warnings.push(`Auth type "${a.other ?? a.type}" is not converted.`);
      return undefined;
    }
    return [{ [a.type === "bearer" ? "bearerAuth" : a.type === "basic" ? "basicAuth" : "apiKeyAuth"]: [] }];
  };
  const globalSec = addAuth(col.auth);
  if (globalSec) doc.security = globalSec;
  const visit = (items: CItem[], folder: string[]): void => {
    for (const it of items) {
      if (it.kind === "folder") {
        visit(it.children, [...folder, it.name]);
        continue;
      }
      requests++;
      let raw = it.url.trim();
      const hash = raw.indexOf("#");
      if (hash >= 0) raw = raw.slice(0, hash);
      const qi = raw.indexOf("?");
      const queryText = qi >= 0 ? raw.slice(qi + 1) : "";
      const base = qi >= 0 ? raw.slice(0, qi) : raw;
      // host part: absolute URL or leading {{variable}}
      const abs = /^([a-z][a-z0-9+.-]*:\/\/[^/]+)(\/.*)?$/i.exec(base);
      const lead = /^\{\{([^}]+)\}\}(\/.*)?$/.exec(base);
      let pathPart = base;
      if (abs) {
        if (!server) server = abs[1];
        pathPart = abs[2] ?? "/";
      } else if (lead) {
        const v = vars.get(lead[1]);
        if (!server && v && /^https?:\/\//.test(v)) server = v.replace(/\/$/, "");
        pathPart = lead[2] ?? "/";
      } else if (!base.startsWith("/")) {
        const slash = base.indexOf("/");
        pathPart = slash >= 0 ? base.slice(slash) : "/";
        if (!server && slash !== 0) server = "https://" + (slash >= 0 ? base.slice(0, slash) : base);
      }
      const pathParams: string[] = [];
      const path =
        "/" +
        pathPart
          .split("/")
          .filter(Boolean)
          .map((seg) => {
            let s = seg.replace(/^:([A-Za-z0-9_.-]+)$/, "{$1}").replace(/\{\{([^}]+)\}\}/g, "{$1}");
            for (const m of s.matchAll(/\{([^}]+)\}/g)) pathParams.push(m[1]);
            s = s.replace(/[^A-Za-z0-9._~{}%-]/g, "_");
            return s;
          })
          .join("/");
      const method = it.method.toLowerCase();
      if (!(HTTP_METHODS as readonly string[]).includes(method)) {
        warnings.push(`Request "${it.name}": method ${it.method} is not an OpenAPI method; skipped.`);
        continue;
      }
      const params: Obj[] = [...new Set(pathParams)].map((nm) => ({ name: nm, in: "path", required: true, schema: { type: "string" } }));
      for (const part of queryText.split("&").filter(Boolean)) {
        const i = part.indexOf("=");
        let k = part;
        let v = "";
        try {
          k = decodeURIComponent(i < 0 ? part : part.slice(0, i));
          v = i < 0 ? "" : decodeURIComponent(part.slice(i + 1));
        } catch {
          /* keep raw */
        }
        if (k && !params.some((p) => p.in === "query" && p.name === k))
          params.push({
            name: k,
            in: "query",
            schema:
              v && /^-?\d+$/.test(v)
                ? { type: "integer", example: Number(v) }
                : { type: "string", ...(v && !/\{\{/.test(v) ? { example: v } : {}) },
          });
      }
      for (const h of it.headers)
        if (h.name && !SKIP_HEADERS.has(h.name.toLowerCase()) && !params.some((p) => p.in === "header" && p.name === h.name))
          params.push({ name: h.name, in: "header", schema: { type: "string" } });
      const op: Obj = { summary: it.name };
      if (folder.length) {
        op.tags = [folder[0]];
        if (!tags.includes(folder[0])) tags.push(folder[0]);
      }
      if (it.description) op.description = it.description;
      let opId = camel(it.name) || `${method}${path.replace(/[^A-Za-z0-9]+/g, "_")}`;
      if (/^\d/.test(opId)) opId = "op" + opId;
      for (let i = 2; ids.has(opId); i++) opId = `${camel(it.name) || "op"}${i}`;
      ids.add(opId);
      op.operationId = opId;
      if (params.length) op.parameters = params;
      if (it.body.mode !== "none" && !["get", "head"].includes(method)) {
        const b = it.body;
        const mimeHeader = it.headers
          .find((h) => h.name.toLowerCase() === "content-type")
          ?.value.split(";")[0]
          .trim();
        if (b.mode === "json" || (b.mode === "raw" && (mimeHeader ?? "").includes("json"))) {
          let schema: Obj = { type: "object" };
          let example: unknown;
          try {
            example = JSON.parse((b.text ?? "").replace(/\{\{[^}]+\}\}/g, (m) => JSON.stringify(m).slice(1, -1)));
            schema = inferSchema(example as never) as Obj;
          } catch {
            warnings.push(`Request "${it.name}": body is not valid JSON (variables?); schema left open.`);
          }
          op.requestBody = { content: { "application/json": { schema, ...(example !== undefined ? { example } : {}) } } };
        } else if (b.mode === "urlencoded" || b.mode === "formdata") {
          const props: Obj = {};
          for (const f of b.fields ?? []) put(props, f.name, f.kind === "file" ? { type: "string", format: "binary" } : { type: "string" });
          op.requestBody = {
            content: {
              [b.mode === "formdata" ? "multipart/form-data" : "application/x-www-form-urlencoded"]: {
                schema: { type: "object", properties: props },
              },
            },
          };
        } else
          op.requestBody = {
            content: { [mimeHeader || (b.mode === "xml" ? "application/xml" : "text/plain")]: { schema: { type: "string" } } },
          };
      }
      const sec = addAuth(it.auth);
      if (it.auth?.type === "none") op.security = [];
      else if (sec) op.security = sec;
      op.responses = { "200": { description: "Successful response" } };
      if (!isObj(doc.paths[path])) put(doc.paths, path, {});
      if (doc.paths[path][method]) {
        warnings.push(`Duplicate ${method.toUpperCase()} ${path}: "${it.name}" was skipped.`);
        continue;
      }
      doc.paths[path][method] = op;
    }
  };
  visit(col.items, []);
  if (server) doc.servers = [{ url: server }];
  if (tags.length) doc.tags = tags.map((t) => ({ name: t }));
  if (Object.keys(schemes).length) doc.components = { securitySchemes: schemes };
  return { doc, warnings, requests };
}

// ---------------------------------------------------------------- operation model for code generators

export interface OpParam {
  name: string;
  ident: string;
  in: "path" | "query" | "header";
  required: boolean;
  schema: Obj;
  description: string;
}
export interface OpModel {
  op: Operation;
  name: string;
  summary: string;
  params: OpParam[];
  body?: { mime: string; schema: Obj; required: boolean };
  success: string;
  secured: boolean;
  example: unknown;
  exampleStatus: string;
  tag: string;
}

const RESERVED = new Set([
  "abstract",
  "assert",
  "boolean",
  "break",
  "byte",
  "case",
  "catch",
  "char",
  "class",
  "const",
  "continue",
  "default",
  "do",
  "double",
  "else",
  "enum",
  "extends",
  "final",
  "finally",
  "float",
  "for",
  "goto",
  "if",
  "implements",
  "import",
  "instanceof",
  "int",
  "interface",
  "long",
  "native",
  "new",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "short",
  "static",
  "strictfp",
  "super",
  "switch",
  "synchronized",
  "this",
  "throw",
  "throws",
  "transient",
  "try",
  "void",
  "volatile",
  "while",
  "var",
  "function",
  "let",
  "typeof",
  "delete",
  "in",
  "of",
  "from",
  "is",
  "not",
  "and",
  "or",
  "lambda",
  "def",
  "pass",
  "None",
  "True",
  "False",
  "global",
  "with",
  "yield",
  "async",
  "await",
  "type",
  "any",
  "string",
  "number",
  "object",
  "null",
  "true",
  "false",
  "undefined",
  "export",
  "debugger",
  "with",
  "record",
  "self",
  "print",
  "id",
]);
export function ident(raw: string, style: "camel" | "snake" | "pascal" = "camel"): string {
  let s = style === "snake" ? snake(raw) : style === "pascal" ? pascal(raw) : camel(raw);
  if (!s) s = "value";
  if (/^\d/.test(s)) s = "_" + s;
  if (RESERVED.has(s) && s !== "id") s += "_";
  return s;
}

export function modelOps(n: Obj, style: "camel" | "snake" = "camel"): OpModel[] {
  const globalSec = Array.isArray(n.security) && n.security.length > 0;
  const names = new Set<string>();
  return operations(n).map((o) => {
    const params: OpParam[] = o.parameters
      .filter((p) => ["path", "query", "header"].includes(String(p.in)))
      .map((p) => ({
        name: String(p.name),
        ident: ident(String(p.name), style),
        required: p.required === true || p.in === "path",
        schema: resolveObj(n, p.schema) ?? {},
        description: String(p.description ?? ""),
        in: p.in as OpParam["in"],
      }));
    const used = new Set<string>();
    for (const p of params) {
      let id = p.ident;
      for (let i = 2; used.has(id); i++) id = p.ident + i;
      used.add(id);
      p.ident = id;
    }
    const rb = resolveObj(n, o.op.requestBody);
    const [mime, media] = rb ? (mediaEntries(rb.content)[0] ?? ["", {}]) : ["", {}];
    let name = ident(o.operationId, style);
    for (let i = 2; names.has(name); i++) name = ident(o.operationId, style) + i;
    names.add(name);
    const codes = Object.keys(isObj(o.op.responses) ? o.op.responses : {});
    const success = codes.find((c) => /^2/.test(c)) ?? codes[0] ?? "200";
    const resp = resolveObj(n, o.op.responses?.[success]);
    const rm = resp ? mediaEntries(resp.content)[0] : undefined;
    return {
      op: o,
      name,
      summary: String(o.op.summary ?? o.op.description ?? "")
        .replace(/\s+/g, " ")
        .trim(),
      params,
      body: rb && mime ? { mime, schema: isObj(media.schema) ? media.schema : {}, required: rb.required === true } : undefined,
      success,
      secured: Array.isArray(o.op.security) ? o.op.security.length > 0 : globalSec,
      example: rm ? mediaExample(n, rm[1], { mode: "response" }) : undefined,
      exampleStatus: /^\d+$/.test(success) ? success : "200",
      tag: Array.isArray(o.op.tags) && o.op.tags.length ? String(o.op.tags[0]) : "default",
    };
  });
}

/** Single-line, comment-safe text. */
export const cmt = (s: string): string =>
  s
    .replace(/\*\//g, "* /")
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/\u0000/g, "")
    .trim();
const tsLit = (s: string): string =>
  JSON.stringify(s)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
const tplLit = (s: string): string => s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
const javaLit = (s: string): string => {
  let o = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") o += "\\\\";
    else if (ch === '"') o += '\\"';
    else if (ch === "\n") o += "\\n";
    else if (ch === "\r") o += "\\r";
    else if (ch === "\t") o += "\\t";
    else if (c < 0x20 || c === 0x7f)
      o +=
        "\\u" +
        c
          .toString(16)
          .padStart(4, "0")
          .replace(/^000?[aAdD]$/, "0020");
    else o += ch;
  }
  return `"${o}"`;
};
const pyLit = (s: string): string => {
  let o = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") o += "\\\\";
    else if (ch === '"') o += '\\"';
    else if (ch === "\n") o += "\\n";
    else if (ch === "\r") o += "\\r";
    else if (ch === "\t") o += "\\t";
    else if (c < 0x20 || c === 0x7f) o += "\\x" + c.toString(16).padStart(2, "0");
    else o += ch;
  }
  return `"${o}"`;
};
export { tsLit, javaLit, pyLit };

// ---- type mapping

function schemaTypeName(ref: string): string {
  return ident(refName(ref), "pascal").replace(/_$/, "");
}
function tsType(s: unknown, n: Obj, depth = 0): string {
  if (!isObj(s) || depth > 6) return "unknown";
  if (typeof s.$ref === "string") return schemaTypeName(s.$ref);
  let t: string;
  if (Array.isArray(s.enum) && s.enum.length)
    t = s.enum.map((v: unknown) => (typeof v === "string" ? tsLit(v) : JSON.stringify(v))).join(" | ");
  else if (Array.isArray(s.allOf)) t = s.allOf.map((x: unknown) => tsType(x, n, depth + 1)).join(" & ");
  else if (Array.isArray(s.oneOf) || Array.isArray(s.anyOf))
    t = (s.oneOf ?? s.anyOf).map((x: unknown) => tsType(x, n, depth + 1)).join(" | ");
  else {
    const ty = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
    if (ty === "string") t = s.format === "binary" ? "Blob" : "string";
    else if (ty === "integer" || ty === "number") t = "number";
    else if (ty === "boolean") t = "boolean";
    else if (ty === "array") t = `Array<${tsType(s.items, n, depth + 1)}>`;
    else if (ty === "object" || isObj(s.properties)) {
      if (isObj(s.properties) && Object.keys(s.properties).length) {
        const req = new Set<string>(Array.isArray(s.required) ? s.required : []);
        t =
          "{ " +
          Object.entries(s.properties)
            .map(([k, v]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : tsLit(k)}${req.has(k) ? "" : "?"}: ${tsType(v, n, depth + 1)}`)
            .join("; ") +
          " }";
      } else
        t = isObj(s.additionalProperties) ? `Record<string, ${tsType(s.additionalProperties, n, depth + 1)}>` : "Record<string, unknown>";
    } else t = "unknown";
  }
  if (s.nullable === true || (Array.isArray(s.type) && s.type.includes("null"))) t += " | null";
  return t;
}
function javaType(s: unknown, boxed = true): string {
  if (!isObj(s)) return "Object";
  if (typeof s.$ref === "string") return "Models." + schemaTypeName(s.$ref);
  const ty = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
  if (ty === "string") return s.format === "date-time" ? "String" : "String";
  if (ty === "integer") return s.format === "int64" ? "Long" : boxed ? "Integer" : "int";
  if (ty === "number") return "Double";
  if (ty === "boolean") return "Boolean";
  if (ty === "array") return `List<${javaType(s.items)}>`;
  return "Object";
}
function pyType(s: unknown): string {
  if (!isObj(s)) return "Any";
  if (typeof s.$ref === "string") return `"${schemaTypeName(s.$ref)}"`;
  const ty = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
  if (ty === "string") return "str";
  if (ty === "integer") return "int";
  if (ty === "number") return "float";
  if (ty === "boolean") return "bool";
  if (ty === "array") return `List[${pyType(s.items)}]`;
  if (ty === "object" || isObj(s.properties)) return "Dict[str, Any]";
  return "Any";
}

const schemasOf3 = (n: Obj): [string, Obj][] =>
  Object.entries<any>(isObj(n.components?.schemas) ? n.components.schemas : {}).filter(([, v]) => isObj(v)) as [string, Obj][];

// ---- client SDKs

export type SdkLang = "typescript" | "java" | "python";

export function generateClient(n: Obj, lang: SdkLang, o: { className: string; baseUrl?: string }): string {
  const ops = modelOps(n, lang === "python" ? "snake" : "camel");
  const title = cmt(String(n.info?.title ?? "API"));
  const version = cmt(String(n.info?.version ?? ""));
  const base = o.baseUrl || serversOf(n)[0] || "https://api.example.com";
  const cls = ident(o.className || "ApiClient", "pascal");
  if (lang === "typescript") {
    const L: string[] = [`/* ${title} ${version}: generated client (fetch). Pass the token at runtime; never commit it. */`, ""];
    for (const [name, s] of schemasOf3(n)) L.push(`export type ${schemaTypeName("#/x/" + name)} = ${tsType(s, n)};`);
    if (schemasOf3(n).length) L.push("");
    L.push(
      "export interface ClientOptions { baseUrl?: string; token?: string; headers?: Record<string, string>; fetch?: typeof fetch }",
      "export class ApiError extends Error { constructor(public status: number, public body: string) { super(`HTTP ${status}`); } }",
      "",
      `export class ${cls} {`,
      `  private baseUrl: string;`,
      `  constructor(private options: ClientOptions = {}) { this.baseUrl = (options.baseUrl ?? ${tsLit(base)}).replace(/\\/$/, ""); }`,
      "",
      "  private async request<T>(method: string, path: string, query: Record<string, unknown>, headers: Record<string, unknown>, body?: unknown, mime?: string): Promise<T> {",
      "    const url = new URL(this.baseUrl + path);",
      "    for (const [k, v] of Object.entries(query)) { if (v === undefined || v === null) continue; for (const x of Array.isArray(v) ? v : [v]) url.searchParams.append(k, String(x)); }",
      "    const h: Record<string, string> = { ...(this.options.headers ?? {}) };",
      "    for (const [k, v] of Object.entries(headers)) if (v !== undefined && v !== null) h[k] = String(v);",
      "    if (this.options.token) h.Authorization = `Bearer ${this.options.token}`;",
      "    let payload: BodyInit | undefined;",
      "    if (body !== undefined) {",
      '      if (mime && /json/.test(mime)) { h["Content-Type"] = mime; payload = JSON.stringify(body); }',
      '      else if (mime === "application/x-www-form-urlencoded") { h["Content-Type"] = mime; payload = new URLSearchParams(body as Record<string, string>); }',
      '      else if (mime === "multipart/form-data") { const f = new FormData(); for (const [k, v] of Object.entries(body as Record<string, string | Blob>)) f.append(k, v); payload = f; }',
      '      else { if (mime) h["Content-Type"] = mime; payload = body as BodyInit; }',
      "    }",
      "    const res = await (this.options.fetch ?? fetch)(url, { method, headers: h, body: payload });",
      "    const text = await res.text();",
      "    if (!res.ok) throw new ApiError(res.status, text);",
      "    if (!text) return undefined as T;",
      '    return (res.headers.get("content-type") ?? "").includes("json") ? (JSON.parse(text) as T) : (text as unknown as T);',
      "  }",
    );
    for (const m of ops) {
      const fields = [
        ...m.params.map((p) => `${p.ident}${p.required ? "" : "?"}: ${tsType(p.schema, n)}`),
        ...(m.body ? [`body${m.body.required ? "" : "?"}: ${tsType(m.body.schema, n)}`] : []),
      ];
      const respSchema = (() => {
        const r = resolveObj(n, m.op.op.responses?.[m.success]);
        const me = r ? mediaEntries(r.content)[0] : undefined;
        return me && isObj(me[1].schema) ? tsType(me[1].schema, n) : "void";
      })();
      const pathExpr =
        "`" +
        m.op.path
          .split(/(\{[^}]+\})/)
          .map((seg) => {
            const mm = /^\{(.+)\}$/.exec(seg);
            if (!mm) return tplLit(seg);
            const p = m.params.find((x) => x.in === "path" && x.name === mm[1]);
            return "${encodeURIComponent(String(args." + (p?.ident ?? ident(mm[1])) + "))}";
          })
          .join("") +
        "`";
      const q = m.params
        .filter((p) => p.in === "query")
        .map((p) => `${tsLit(p.name)}: args.${p.ident}`)
        .join(", ");
      const hd = m.params
        .filter((p) => p.in === "header")
        .map((p) => `${tsLit(p.name)}: args.${p.ident}`)
        .join(", ");
      L.push("", `  /** ${cmt(m.op.method.toUpperCase() + " " + m.op.path)}${m.summary ? " - " + cmt(m.summary) : ""} */`);
      L.push(
        `  ${m.name}(${fields.length ? `args: { ${fields.join("; ")} }` : "args: Record<string, never> = {}"}): Promise<${respSchema}> {`,
      );
      L.push(
        `    return this.request<${respSchema}>(${tsLit(m.op.method.toUpperCase())}, ${pathExpr}, { ${q} }, { ${hd} }${m.body ? `, (args as { body?: unknown }).body, ${tsLit(m.body.mime)}` : ""});`,
      );
      L.push("  }");
    }
    L.push("}", "");
    return L.join("\n");
  }
  if (lang === "java") {
    const L: string[] = [
      "import java.io.IOException;",
      "import java.net.URI;",
      "import java.net.URLEncoder;",
      "import java.net.http.HttpClient;",
      "import java.net.http.HttpRequest;",
      "import java.net.http.HttpResponse;",
      "import java.nio.charset.StandardCharsets;",
      "import java.util.*;",
      "",
      `/** ${title} ${version}: generated client (java.net.http, Java 11+). Responses are returned as raw text. */`,
      `public class ${cls} {`,
    ];
    L.push(
      "  public static final class Models {}",
      "  private final HttpClient http = HttpClient.newHttpClient();",
      "  private final String baseUrl;",
      "  private final String token;",
      "",
      `  public ${cls}(String baseUrl, String token) { this.baseUrl = (baseUrl == null ? ${javaLit(base)} : baseUrl).replaceAll("/+$", ""); this.token = token; }`,
      "",
    );
    L.push(
      '  private static String enc(Object v) { return URLEncoder.encode(String.valueOf(v), StandardCharsets.UTF_8).replace("+", "%20"); }',
      "",
      "  private String send(String method, String path, Map<String, Object> query, Map<String, Object> headers, String body, String mime) throws IOException, InterruptedException {",
      "    StringBuilder url = new StringBuilder(baseUrl).append(path);",
      '    String sep = "?";',
      "    for (Map.Entry<String, Object> e : query.entrySet()) {",
      "      if (e.getValue() == null) continue;",
      "      for (Object x : e.getValue() instanceof List<?> l ? l : List.of(e.getValue())) { url.append(sep).append(enc(e.getKey())).append('=').append(enc(x)); sep = \"&\"; }",
      "    }",
      "    HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url.toString()));",
      "    for (Map.Entry<String, Object> e : headers.entrySet()) if (e.getValue() != null) b.header(e.getKey(), String.valueOf(e.getValue()));",
      '    if (token != null && !token.isEmpty()) b.header("Authorization", "Bearer " + token);',
      '    if (body != null && mime != null) b.header("Content-Type", mime);',
      "    b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));",
      "    HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());",
      '    if (res.statusCode() >= 400) throw new IOException("HTTP " + res.statusCode() + ": " + res.body());',
      "    return res.body();",
      "  }",
    );
    for (const m of ops) {
      const args = [...m.params.map((p) => `${javaType(p.schema)} ${p.ident}`), ...(m.body ? ["String body"] : [])];
      const pathExpr = m.op.path
        .split(/(\{[^}]+\})/)
        .filter(Boolean)
        .map((seg) => {
          const mm = /^\{(.+)\}$/.exec(seg);
          if (!mm) return javaLit(seg);
          const p = m.params.find((x) => x.in === "path" && x.name === mm[1]);
          return `enc(${p?.ident ?? ident(mm[1])})`;
        })
        .join(" + ");
      const map = (list: OpParam[]) =>
        list.length
          ? `new LinkedHashMap<String, Object>() {{ ${list.map((p) => `put(${javaLit(p.name)}, ${p.ident});`).join(" ")} }}`
          : "new LinkedHashMap<String, Object>()";
      L.push("", `  /** ${cmt(m.op.method.toUpperCase() + " " + m.op.path)}${m.summary ? " - " + cmt(m.summary) : ""} */`);
      L.push(`  public String ${m.name}(${args.join(", ")}) throws IOException, InterruptedException {`);
      L.push(
        `    return send(${javaLit(m.op.method.toUpperCase())}, ${pathExpr}, ${map(m.params.filter((p) => p.in === "query"))}, ${map(m.params.filter((p) => p.in === "header"))}, ${m.body ? "body" : "null"}, ${m.body ? javaLit(m.body.mime) : "null"});`,
      );
      L.push("  }");
    }
    L.push("}", "");
    return L.join("\n");
  }
  const L: string[] = [
    `"""${title.replace(/"""/g, "'''")} ${version.replace(/"""/g, "'''")}: generated client (requests). Pass the token at runtime; never commit it."""`,
    "from typing import Any, Dict, List, Optional",
    "from urllib.parse import quote",
    "",
    "import requests",
    "",
    "",
    "class ApiError(Exception):",
    "    def __init__(self, status: int, body: str):",
    '        super().__init__(f"HTTP {status}")',
    "        self.status = status",
    "        self.body = body",
    "",
    "",
    `class ${cls}:`,
    `    def __init__(self, base_url: str = ${pyLit(base)}, token: Optional[str] = None, session: Optional[requests.Session] = None, timeout: float = 30.0):`,
    '        self.base_url = base_url.rstrip("/")',
    "        self.token = token",
    "        self.session = session or requests.Session()",
    "        self.timeout = timeout",
    "",
    "    def _request(self, method: str, path: str, query: Dict[str, Any], headers: Dict[str, Any], body: Any = None, mime: Optional[str] = None) -> Any:",
    "        h = {k: str(v) for k, v in headers.items() if v is not None}",
    "        if self.token:",
    '            h["Authorization"] = "Bearer " + self.token',
    "        kwargs: Dict[str, Any] = {}",
    "        if body is not None:",
    '            if mime and "json" in mime:',
    '                kwargs["json"] = body',
    '            elif mime == "application/x-www-form-urlencoded":',
    '                kwargs["data"] = body',
    '            elif mime == "multipart/form-data":',
    '                kwargs["files"] = body',
    "            else:",
    '                kwargs["data"] = body',
    "                if mime:",
    '                    h["Content-Type"] = mime',
    "        res = self.session.request(method, self.base_url + path, params={k: v for k, v in query.items() if v is not None}, headers=h, timeout=self.timeout, **kwargs)",
    "        if res.status_code >= 400:",
    "            raise ApiError(res.status_code, res.text)",
    "        if not res.content:",
    "            return None",
    '        return res.json() if "json" in res.headers.get("content-type", "") else res.text',
  ];
  for (const m of ops) {
    const req = m.params.filter((p) => p.required);
    const optional = m.params.filter((p) => !p.required);
    const args = [
      "self",
      ...req.map((p) => `${p.ident}: ${pyType(p.schema).replace(/"/g, "")}`),
      ...(m.body?.required ? ["body: Any"] : []),
      ...optional.map((p) => `${p.ident}: Optional[${pyType(p.schema).replace(/"/g, "")}] = None`),
      ...(m.body && !m.body.required ? ["body: Any = None"] : []),
    ];
    const pathExpr = m.op.path
      .split(/(\{[^}]+\})/)
      .filter(Boolean)
      .map((seg) => {
        const mm = /^\{(.+)\}$/.exec(seg);
        if (!mm) return pyLit(seg);
        const p = m.params.find((x) => x.in === "path" && x.name === mm[1]);
        return `quote(str(${p?.ident ?? ident(mm[1], "snake")}), safe="")`;
      })
      .join(" + ");
    const dict = (list: OpParam[]) => "{" + list.map((p) => `${pyLit(p.name)}: ${p.ident}`).join(", ") + "}";
    L.push(
      "",
      `    def ${m.name}(${args.join(", ")}) -> Any:`,
      `        """${cmt(m.op.method.toUpperCase() + " " + m.op.path + (m.summary ? " - " + m.summary : ""))
        .replace(/"""/g, "'''")
        .replace(/\\/g, "/")}"""`,
    );
    L.push(
      `        return self._request(${pyLit(m.op.method.toUpperCase())}, ${pathExpr}, ${dict(m.params.filter((p) => p.in === "query"))}, ${dict(m.params.filter((p) => p.in === "header"))}${m.body ? `, body, ${pyLit(m.body.mime)}` : ""})`,
    );
  }
  L.push("");
  return L.join("\n");
}

// ---- server stubs

export type StubKind = "spring" | "express" | "fastapi";

const exampleJson = (v: unknown): string => JSON.stringify(v ?? null);

export function generateStub(n: Obj, kind: StubKind, o: { pkg?: string }): string {
  const title = cmt(String(n.info?.title ?? "API"));
  if (kind === "express") {
    const L = [
      `/* ${title}: Express stub generated from the OpenAPI document. Replace the example responses with real logic. */`,
      `const express = require("express");`,
      `const router = express.Router();`,
      `router.use(express.json());`,
      "",
    ];
    for (const m of modelOps(n)) {
      const path = m.op.path.replace(/\{([^}]+)\}/g, (_, p: string) => ":" + p.replace(/\W/g, "_"));
      const requiredQ = m.params.filter((p) => p.in === "query" && p.required).map((p) => tsLit(p.name));
      L.push(`/** ${cmt(m.op.method.toUpperCase() + " " + m.op.path)}${m.summary ? " - " + cmt(m.summary) : ""} */`);
      L.push(`router.${m.op.method === "trace" ? "all" : m.op.method}(${tsLit(path)}, (req, res) => {`);
      if (requiredQ.length)
        L.push(
          `  const missing = [${requiredQ.join(", ")}].filter((name) => req.query[name] === undefined);`,
          `  if (missing.length) return res.status(400).json({ error: "Missing query parameter(s): " + missing.join(", ") });`,
        );
      if (m.body?.required)
        L.push(
          `  if (req.body === undefined || (typeof req.body === "object" && Object.keys(req.body).length === 0)) return res.status(400).json({ error: "Request body is required" });`,
        );
      const status = Number(m.exampleStatus) || 200;
      if (status === 204 || m.example === undefined) L.push(`  res.status(${status}).end();`);
      else
        L.push(
          `  res.status(${status}).json(${exampleJson(m.example)
            .replace(/\u2028/g, "\\u2028")
            .replace(/\u2029/g, "\\u2029")});`,
        );
      L.push("});", "");
    }
    L.push("module.exports = router;", "");
    return L.join("\n");
  }
  if (kind === "fastapi") {
    const L = [
      `"""${title.replace(/"""/g, "'''")}: FastAPI stub generated from the OpenAPI document."""`,
      "import json",
      "from typing import Any, Dict, List, Optional",
      "",
      "from fastapi import FastAPI, Header, Query",
      "from pydantic import BaseModel, Field",
      "",
      `app = FastAPI(title=${pyLit(String(n.info?.title ?? "API"))}, version=${pyLit(String(n.info?.version ?? "1.0.0"))})`,
      "",
    ];
    for (const [name, s] of schemasOf3(n)) {
      if (isObj(s.properties)) {
        const req = new Set<string>(Array.isArray(s.required) ? s.required : []);
        L.push("", `class ${schemaTypeName("#/x/" + name)}(BaseModel):`);
        if (s.description) L.push(`    """${cmt(String(s.description)).replace(/"""/g, "'''").replace(/\\/g, "/")}"""`);
        for (const [k, v] of Object.entries<any>(s.properties)) {
          const id = ident(k, "snake");
          const t = pyType(v);
          L.push(
            `    ${id}: ${req.has(k) ? t : `Optional[${t}]`}${req.has(k) && id === k ? "" : req.has(k) ? ` = Field(..., alias=${pyLit(k)})` : id === k ? " = None" : ` = Field(None, alias=${pyLit(k)})`}`,
          );
        }
        if (!Object.keys(s.properties).length) L.push("    pass");
      } else L.push("", `${schemaTypeName("#/x/" + name)} = ${pyType(s).replace(/"/g, "")}`);
    }
    L.push("");
    for (const m of modelOps(n, "snake")) {
      const path = m.op.path.replace(/\{([^}]+)\}/g, (_, p: string) => `{${ident(p, "snake")}}`);
      const req: string[] = [];
      const opt: string[] = [];
      for (const p of m.params) {
        const t = pyType(p.schema).replace(/"/g, "");
        const alias = p.ident !== p.name ? `alias=${pyLit(p.name)}` : "";
        if (p.in === "path") req.push(`${p.ident}: ${t}`);
        else if (p.in === "query")
          (p.required ? req : opt).push(
            p.required
              ? `${p.ident}: ${t} = Query(...${alias ? ", " + alias : ""})`
              : `${p.ident}: Optional[${t}] = Query(None${alias ? ", " + alias : ""})`,
          );
        else
          (p.required ? req : opt).push(
            `${p.ident}: ${p.required ? t : `Optional[${t}]`} = Header(${p.required ? "..." : "None"}${alias ? ", " + alias : ""}, convert_underscores=False)`,
          );
      }
      const body = m.body
        ? m.body.required
          ? [
              `body: ${isObj(m.body.schema) && typeof m.body.schema.$ref === "string" ? schemaTypeName(m.body.schema.$ref) : "Dict[str, Any]"}`,
            ]
          : [`body: Optional[Dict[str, Any]] = None`]
        : [];
      const status = Number(m.exampleStatus) || 200;
      L.push(
        "",
        `@app.${m.op.method === "trace" ? "api_route" : m.op.method}(${pyLit(path)}, status_code=${status}${m.op.method === "trace" ? ', methods=["TRACE"]' : ""})`,
      );
      L.push(
        `def ${m.name}(${[...req.filter((x) => !x.includes(" = ")), ...body.filter((x) => !x.includes(" = ")), ...req.filter((x) => x.includes(" = ")), ...opt, ...body.filter((x) => x.includes(" = "))].join(", ")}) -> Any:`,
      );
      L.push(
        `    """${cmt(m.op.method.toUpperCase() + " " + m.op.path + (m.summary ? " - " + m.summary : ""))
          .replace(/"""/g, "'''")
          .replace(/\\/g, "/")}"""`,
      );
      L.push(m.example === undefined || status === 204 ? "    return None" : `    return json.loads(${pyLit(exampleJson(m.example))})`);
    }
    L.push("");
    return L.join("\n");
  }
  // spring
  const pkg = (o.pkg || "com.example.api").replace(/[^A-Za-z0-9_.]/g, "");
  const files: BundleFile[] = [];
  const models: string[] = [
    `package ${pkg};`,
    "",
    "import com.fasterxml.jackson.annotation.JsonProperty;",
    "import java.util.*;",
    "",
    `/** DTOs generated from components.schemas of ${title}. */`,
    "public final class Models {",
    "  private Models() {}",
  ];
  for (const [name, s] of schemasOf3(n)) {
    const rn = schemaTypeName("#/x/" + name);
    if (isObj(s.properties) && Object.keys(s.properties).length) {
      const used = new Set<string>();
      const comps = Object.entries<any>(s.properties).map(([k, v]) => {
        let id = ident(k, "camel");
        while (used.has(id)) id += "_";
        used.add(id);
        return `${id === k ? "" : `@JsonProperty(${javaLit(k)}) `}${javaType(v).replace(/^Models\./, "")} ${id}`;
      });
      models.push("", `  public record ${rn}(${comps.join(", ")}) {}`);
    } else models.push("", `  /** ${cmt(name)}: not an object schema, mapped to Object. */`, `  public static final class ${rn} {}`);
  }
  models.push("}", "");
  files.push({ path: "Models.java", content: models.join("\n") });
  const byTag = new Map<string, OpModel[]>();
  for (const m of modelOps(n)) {
    if (!byTag.has(m.tag)) byTag.set(m.tag, []);
    byTag.get(m.tag)!.push(m);
  }
  for (const [tag, list] of byTag) {
    const cn = ident(tag, "pascal").replace(/_$/, "") + "Controller";
    const L = [
      `package ${pkg};`,
      "",
      "import org.springframework.http.MediaType;",
      "import org.springframework.http.ResponseEntity;",
      "import org.springframework.web.bind.annotation.*;",
      "import java.util.*;",
      "",
      `/** ${cmt(tag)}: stub endpoints generated from the OpenAPI document. */`,
      "@RestController",
      `public class ${cn} {`,
    ];
    for (const m of list) {
      const anno = (
        { get: "GetMapping", post: "PostMapping", put: "PutMapping", patch: "PatchMapping", delete: "DeleteMapping" } as Record<
          string,
          string | undefined
        >
      )[m.op.method];
      const args = m.params.map(
        (p) =>
          `@${p.in === "path" ? "PathVariable" : p.in === "query" ? "RequestParam" : "RequestHeader"}(${p.in === "path" ? "" : `name = `}${javaLit(p.name)}${p.in === "path" ? "" : `, required = ${p.required}`}) ${javaType(p.schema)} ${p.ident}`,
      );
      if (m.body)
        args.push(
          `@RequestBody${m.body.required ? "" : "(required = false)"} ${isObj(m.body.schema) && typeof m.body.schema.$ref === "string" ? javaType(m.body.schema) : "Object"} body`,
        );
      const status = Number(m.exampleStatus) || 200;
      L.push("", `  /** ${cmt(m.op.method.toUpperCase() + " " + m.op.path)}${m.summary ? " - " + cmt(m.summary) : ""} */`);
      L.push(
        anno
          ? `  @${anno}(value = ${javaLit(m.op.path)}, produces = MediaType.APPLICATION_JSON_VALUE)`
          : `  @RequestMapping(value = ${javaLit(m.op.path)}, method = RequestMethod.${m.op.method.toUpperCase()})`,
      );
      L.push(`  public ResponseEntity<String> ${m.name}(${args.join(", ")}) {`);
      L.push(
        m.example === undefined || status === 204
          ? `    return ResponseEntity.status(${status}).build();`
          : `    return ResponseEntity.status(${status}).body(${javaLit(exampleJson(m.example))});`,
      );
      L.push("  }");
    }
    L.push("}", "");
    files.push({ path: `${cn}.java`, content: L.join("\n") });
  }
  return writeBundle(files.map((f) => ({ path: f.path, content: f.content })));
}

// ---------------------------------------------------------------- test cases

export interface TestCase {
  id: string;
  operation: string;
  type: "positive" | "negative" | "boundary" | "security";
  name: string;
  request: { method: string; path: string; query?: Record<string, unknown>; headers?: Record<string, string>; body?: unknown };
  expectStatus: string;
}

export function generateTestCases(n: Obj): TestCase[] {
  const out: TestCase[] = [];
  let seq = 0;
  for (const m of modelOps(n)) {
    const label = `${m.op.method.toUpperCase()} ${m.op.path}`;
    const codes = Object.keys(isObj(m.op.op.responses) ? m.op.op.responses : {});
    const errCode = (prefer: string[]): string =>
      prefer.find((c) => codes.includes(c)) ?? (codes.includes("default") ? "default" : prefer[0]);
    const pathVals: Record<string, unknown> = {};
    for (const p of m.params.filter((x) => x.in === "path")) pathVals[p.name] = exampleFromSchema(p.schema, n, {}, p.name);
    const fill = (tpl: string, over: Record<string, unknown> = {}) =>
      tpl.replace(/\{([^}]+)\}/g, (_, nm: string) => encodeURIComponent(String(own(over, nm) ? over[nm] : (pathVals[nm] ?? "1"))));
    const baseQuery: Record<string, unknown> = {};
    for (const p of m.params.filter((x) => x.in === "query" && x.required)) baseQuery[p.name] = exampleFromSchema(p.schema, n, {}, p.name);
    const baseHeaders: Record<string, string> = {};
    for (const p of m.params.filter((x) => x.in === "header" && x.required))
      baseHeaders[p.name] = String(exampleFromSchema(p.schema, n, {}, p.name));
    const body = m.body ? exampleFromSchema(m.body.schema, n, { mode: "request" }) : undefined;
    if (m.secured) baseHeaders.Authorization = "Bearer <TOKEN>";
    const mk = (type: TestCase["type"], name: string, req: Partial<TestCase["request"]>, expect: string) =>
      out.push({
        id: `TC-${String(++seq).padStart(3, "0")}`,
        operation: label,
        type,
        name,
        expectStatus: expect,
        request: {
          method: m.op.method.toUpperCase(),
          path: fill(m.op.path),
          query: baseQuery,
          headers: baseHeaders,
          ...(body !== undefined ? { body } : {}),
          ...req,
        },
      });
    mk("positive", "Valid request returns the documented success status", {}, m.success);
    for (const p of m.params.filter((x) => x.in === "query" && x.required)) {
      const q = { ...baseQuery };
      delete q[p.name];
      mk("negative", `Missing required query parameter "${p.name}"`, { query: q }, errCode(["400", "422"]));
    }
    for (const p of m.params.filter((x) => x.in === "header" && x.required)) {
      const h = { ...baseHeaders };
      delete h[p.name];
      mk("negative", `Missing required header "${p.name}"`, { headers: h }, errCode(["400"]));
    }
    for (const p of m.params.filter((x) => x.in !== "header")) {
      const t = p.schema.type;
      if (t === "integer" || t === "number") {
        if (p.in === "query")
          mk("negative", `Non-numeric value for "${p.name}"`, { query: { ...baseQuery, [p.name]: "abc" } }, errCode(["400", "422"]));
        else
          mk("negative", `Non-numeric path value for "${p.name}"`, { path: fill(m.op.path, { [p.name]: "abc" }) }, errCode(["400", "404"]));
        if (typeof p.schema.minimum === "number")
          mk(
            "boundary",
            `"${p.name}" below minimum (${p.schema.minimum})`,
            p.in === "query"
              ? { query: { ...baseQuery, [p.name]: p.schema.minimum - 1 } }
              : { path: fill(m.op.path, { [p.name]: p.schema.minimum - 1 }) },
            errCode(["400", "422"]),
          );
        if (typeof p.schema.maximum === "number" && p.in === "query")
          mk(
            "boundary",
            `"${p.name}" above maximum (${p.schema.maximum})`,
            { query: { ...baseQuery, [p.name]: p.schema.maximum + 1 } },
            errCode(["400", "422"]),
          );
        if (typeof p.schema.minimum === "number" && p.in === "query")
          mk(
            "boundary",
            `"${p.name}" at minimum (${p.schema.minimum})`,
            { query: { ...baseQuery, [p.name]: p.schema.minimum } },
            m.success,
          );
      }
      if (Array.isArray(p.schema.enum) && p.in === "query")
        mk("negative", `Value outside enum for "${p.name}"`, { query: { ...baseQuery, [p.name]: "__invalid__" } }, errCode(["400", "422"]));
    }
    if (m.op.pathItem && m.params.some((p) => p.in === "path") && codes.includes("404"))
      mk(
        "negative",
        "Unknown resource id",
        {
          path: fill(
            m.op.path,
            Object.fromEntries(
              m.params.filter((p) => p.in === "path").map((p) => [p.name, p.schema.type === "integer" ? 999999999 : "does-not-exist"]),
            ),
          ),
        },
        "404",
      );
    if (m.body) {
      if (m.body.required) mk("negative", "Missing required request body", { body: undefined }, errCode(["400", "422"]));
      const sch = resolveObj(n, m.body.schema) ?? {};
      if (isObj(body) && Array.isArray(sch.required))
        for (const f of sch.required) {
          const b = { ...body };
          delete b[f];
          mk("negative", `Request body without required field "${f}"`, { body: b }, errCode(["400", "422"]));
        }
      if (isObj(body) && isObj(sch.properties))
        for (const [f, ps] of Object.entries<any>(sch.properties).slice(0, 12)) {
          const r = resolveObj(n, ps) ?? {};
          if (r.type === "string" && typeof r.maxLength === "number")
            mk(
              "boundary",
              `"${f}" longer than maxLength (${r.maxLength})`,
              { body: { ...body, [f]: "x".repeat(Math.min(r.maxLength + 1, 10_000)) } },
              errCode(["400", "422"]),
            );
          if (r.type === "string" && typeof r.minLength === "number" && r.minLength > 0)
            mk("boundary", `"${f}" shorter than minLength (${r.minLength})`, { body: { ...body, [f]: "" } }, errCode(["400", "422"]));
          if (r.type === "integer" || r.type === "number")
            mk(
              "negative",
              `Wrong type for "${f}" (string instead of number)`,
              { body: { ...body, [f]: "not-a-number" } },
              errCode(["400", "422"]),
            );
        }
      if (isJsonMime(m.body.mime)) mk("negative", "Malformed JSON body", { body: "{not json" }, errCode(["400"]));
    }
    if (m.secured) {
      const h = { ...baseHeaders };
      delete h.Authorization;
      mk("security", "No credentials", { headers: h }, errCode(["401"]));
      mk("security", "Invalid token", { headers: { ...h, Authorization: "Bearer invalid" } }, errCode(["401", "403"]));
    }
  }
  return out;
}

export { toOas3 };
