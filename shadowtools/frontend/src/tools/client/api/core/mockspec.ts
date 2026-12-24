/* Endpoint model shared by the mock and test-generation tools: parses an OpenAPI/Swagger document (JSON or YAML) or a plain endpoint list
 * (`GET /users/{id} -> 200 - Get a user`) into EndpointDef[]; builds example bodies from schemas with the seeded mock data engine. */
import { parse as parseYaml } from "yaml";
import { ERR, fail } from "./spec";
import { Faker, genFromSchema, isObj, own, resolveRef, safeKey, type Obj } from "./mockdata";

export interface ParamDef {
  name: string;
  in: "path" | "query" | "header";
  required: boolean;
  schema?: unknown;
}

export interface EndpointDef {
  method: string;
  path: string;
  summary?: string;
  status: number;
  /** Request-body JSON Schema (resolved lazily with `root`). */
  requestSchema?: unknown;
  responseSchema?: unknown;
  /** Example response body when the document has one. */
  responseExample?: unknown;
  requestExample?: unknown;
  contentType?: string;
  params: ParamDef[];
  auth: boolean;
  /** The document the schemas live in (for `$ref` resolution). */
  root?: unknown;
}

const METHOD_RE = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i;
export const MAX_ENDPOINTS = 300;
const HTTP_VERBS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

export function pathParams(path: string): string[] {
  return [...path.matchAll(/\{([^{}/]+)\}|:([A-Za-z_]\w*)/g)].map((m) => m[1] ?? m[2]);
}

/** Normalises `/users/:id` to `/users/{id}`. */
export const normPath = (p: string): string => {
  const path = p.startsWith("/") ? p : "/" + p;
  return path.replace(/\/:([A-Za-z_]\w*)/g, "/{$1}");
};

function parseDoc(text: string): unknown {
  const t = text.trim();
  try {
    if (t.startsWith("{") || t.startsWith("[")) return JSON.parse(t);
    return parseYaml(t, { maxAliasCount: 50 });
  } catch (e) {
    return fail("INVALID_DOC", ERR.badInput, { detail: e instanceof Error ? e.message.slice(0, 160) : "parse error" });
  }
}

function pickContent(content: unknown): { type: string; schema?: unknown; example?: unknown } | undefined {
  if (!isObj(content)) return undefined;
  const keys = Object.keys(content);
  const type = keys.find((k) => /json/i.test(k)) ?? keys[0];
  if (!type) return undefined;
  const media = own(content, type);
  if (!isObj(media)) return { type };
  let example = media.example;
  if (example === undefined && isObj(media.examples)) {
    const first = Object.values(media.examples)[0];
    if (isObj(first)) example = first.value;
  }
  return { type, schema: media.schema, example };
}

function fromOpenApi(doc: Obj): EndpointDef[] {
  const out: EndpointDef[] = [];
  const paths = isObj(doc.paths) ? doc.paths : {};
  const globalSecurity = Array.isArray(doc.security) && doc.security.length > 0;
  for (const [path, item] of Object.entries(paths)) {
    if (!isObj(item) || !safeKey(path)) continue;
    const shared = Array.isArray(item.parameters) ? item.parameters : [];
    for (const verb of HTTP_VERBS) {
      const op = item[verb];
      if (!isObj(op)) continue;
      const params: ParamDef[] = [];
      for (const raw of [...shared, ...(Array.isArray(op.parameters) ? op.parameters : [])]) {
        let p: unknown = raw;
        if (isObj(p) && typeof p.$ref === "string") p = resolveRef(doc, p.$ref);
        if (isObj(p) && typeof p.name === "string" && (p.in === "path" || p.in === "query" || p.in === "header")) {
          params.push({ name: p.name, in: p.in, required: p.in === "path" || p.required === true, schema: p.schema });
        }
      }
      const responses = isObj(op.responses) ? op.responses : {};
      const codes = Object.keys(responses)
        .filter((c) => /^2\d\d$/.test(c))
        .sort();
      const status = codes.length ? Number(codes[0]) : Object.keys(responses).includes("default") ? 200 : verb === "post" ? 201 : 200;
      let resp: unknown = codes.length ? responses[codes[0]] : undefined;
      if (isObj(resp) && typeof resp.$ref === "string") resp = resolveRef(doc, resp.$ref);
      const respContent = isObj(resp) ? pickContent(resp.content) : undefined;
      // Swagger 2: schema on the response itself
      const swaggerSchema = isObj(resp) ? resp.schema : undefined;
      let body: unknown = op.requestBody;
      if (isObj(body) && typeof body.$ref === "string") body = resolveRef(doc, body.$ref);
      const reqContent = isObj(body) ? pickContent(body.content) : undefined;
      const swBody =
        params.length >= 0 && Array.isArray(op.parameters)
          ? (op.parameters as unknown[]).find((x) => isObj(x) && x.in === "body")
          : undefined;
      out.push({
        method: verb.toUpperCase(),
        path: normPath(path),
        summary: typeof op.summary === "string" ? op.summary : undefined,
        status,
        requestSchema: reqContent?.schema ?? (isObj(swBody) ? swBody.schema : undefined),
        requestExample: reqContent?.example,
        responseSchema: respContent?.schema ?? swaggerSchema,
        responseExample: respContent?.example,
        contentType: respContent?.type ?? (swaggerSchema ? "application/json" : undefined),
        params,
        auth: Array.isArray(op.security) ? op.security.length > 0 : globalSecurity,
        root: doc,
      });
      if (out.length > MAX_ENDPOINTS)
        return fail("TOO_MANY", ["More than {n} endpoints; split the document.", "ចំនួន endpoint លើស {n} សូមបំបែកឯកសារ។"], {
          n: MAX_ENDPOINTS,
        });
    }
  }
  return out;
}

/** `METHOD /path [-> status] [- summary] [auth]` per line; `#` starts a comment. */
function fromLines(text: string): EndpointDef[] {
  const out: EndpointDef[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const m = /^([A-Za-z]+)\s+(\S+)(?:\s*(?:->|=>)\s*(\d{3}))?(?:\s+-\s+(.*?))?\s*$/.exec(line);
    if (!m || !METHOD_RE.test(m[1]))
      return fail(
        "BAD_ENDPOINT_LINE",
        [
          'Cannot read the endpoint line "{line}". Use: METHOD /path -> 200 - summary.',
          'មិនអាចអានបន្ទាត់ endpoint "{line}" បានទេ។ ប្រើ៖ METHOD /path -> 200 - summary។',
        ],
        { line: line.slice(0, 80) },
      );
    const method = m[1].toUpperCase();
    let path = m[2];
    try {
      if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
    } catch {
      /* keep */
    }
    path = normPath(path.split("?")[0]);
    const auth = /\[auth\]|\bauth\b\s*$/i.test(m[4] ?? "");
    out.push({
      method,
      path,
      summary: m[4]?.replace(/\s*\[?auth\]?\s*$/i, "").trim() || undefined,
      status: m[3] ? Number(m[3]) : method === "POST" ? 201 : method === "DELETE" ? 204 : 200,
      params: pathParams(path).map((name) => ({ name, in: "path" as const, required: true })),
      auth,
    });
    if (out.length > MAX_ENDPOINTS)
      return fail("TOO_MANY", ["More than {n} endpoints; split the list.", "ចំនួន endpoint លើស {n} សូមបំបែកបញ្ជី។"], { n: MAX_ENDPOINTS });
  }
  return out;
}

/** Parses an OpenAPI/Swagger document or an endpoint list. */
export function parseEndpoints(text: string): EndpointDef[] {
  const t = text.trim();
  if (!t) return fail("MISSING_INPUT", ERR.empty);
  const looksDoc = /^[{[]/.test(t) || /^(openapi|swagger)\s*:/m.test(t) || /^paths\s*:/m.test(t);
  let eps: EndpointDef[];
  if (looksDoc) {
    const doc = parseDoc(t);
    if (!isObj(doc) || !isObj(doc.paths))
      return fail("NO_PATHS", [
        'The document has no "paths" object (expected OpenAPI or Swagger).',
        'ឯកសារគ្មាន object "paths" ទេ (រំពឹង OpenAPI ឬ Swagger)។',
      ]);
    eps = fromOpenApi(doc);
  } else eps = fromLines(t);
  if (!eps.length) return fail("NO_ENDPOINTS", ["No endpoints were found in the input.", "រកមិនឃើញ endpoint ក្នុងទិន្នន័យបញ្ចូលទេ។"]);
  return eps;
}

export const OPENAPI_SAMPLE = `openapi: 3.0.3
info: { title: Pet API, version: 1.0.0 }
servers: [{ url: https://api.example.test/v1 }]
security: [{ bearerAuth: [] }]
paths:
  /pets:
    get:
      summary: List pets
      parameters:
        - { name: limit, in: query, schema: { type: integer, minimum: 1, maximum: 100 } }
      responses:
        "200":
          description: ok
          content:
            application/json:
              schema: { type: array, items: { $ref: "#/components/schemas/Pet" } }
    post:
      summary: Create a pet
      requestBody:
        content:
          application/json:
            schema: { $ref: "#/components/schemas/NewPet" }
      responses:
        "201":
          description: created
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Pet" }
  /pets/{id}:
    get:
      summary: Get a pet
      parameters:
        - { name: id, in: path, required: true, schema: { type: integer } }
      responses:
        "200":
          description: ok
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Pet" }
    delete:
      summary: Delete a pet
      parameters:
        - { name: id, in: path, required: true, schema: { type: integer } }
      responses:
        "204": { description: deleted }
components:
  schemas:
    NewPet:
      type: object
      required: [name]
      properties:
        name: { type: string, minLength: 1, maxLength: 40 }
        tag: { type: string, enum: [dog, cat, bird] }
        age: { type: integer, minimum: 0, maximum: 30 }
    Pet:
      allOf:
        - $ref: "#/components/schemas/NewPet"
        - type: object
          required: [id]
          properties:
            id: { type: integer, minimum: 1 }
            createdAt: { type: string, format: date-time }
`;

export const LIST_SAMPLE = `GET /users -> 200 - List users
POST /users -> 201 - Create a user
GET /users/{id} -> 200 - Get a user
PUT /users/{id} -> 200 - Replace a user
DELETE /users/{id} -> 204 - Delete a user [auth]
`;

/** Base URL of an OpenAPI document's first server (or the fallback). */
export function serverUrlOf(text: string, fallback: string): string {
  try {
    const t = text.trim();
    if (!/^[{[]/.test(t) && !/^(openapi|swagger)\s*:/m.test(t)) return fallback;
    const doc = parseDoc(t);
    if (isObj(doc) && Array.isArray(doc.servers) && isObj(doc.servers[0]) && typeof doc.servers[0].url === "string")
      return doc.servers[0].url;
    if (isObj(doc) && typeof doc.host === "string")
      return `${Array.isArray(doc.schemes) ? doc.schemes[0] : "https"}://${doc.host}${typeof doc.basePath === "string" ? doc.basePath : ""}`;
  } catch {
    /* fallback */
  }
  return fallback;
}

/** Generic resource-ish fallback body for endpoints without a schema. */
function fallbackBody(ep: EndpointDef, f: Faker): unknown {
  const last = ep.path.split("/").filter(Boolean).pop() ?? "item";
  const isItem = /^\{.*\}$/.test(last);
  const item = () => ({ id: f.value("int", 1, 9999), name: f.value("name"), createdAt: f.value("datetime") });
  if (ep.method === "DELETE") return undefined;
  if (ep.method === "GET" && !isItem && !/(health|status|ping)$/i.test(last)) return { items: [item(), item()], total: 2 };
  if (/(health|status|ping)$/i.test(last)) return { status: "ok" };
  return item();
}

export function exampleResponse(ep: EndpointDef, seed: string | number, locale: "en" | "km" = "en"): unknown {
  const f = new Faker(seed, locale);
  if (ep.responseExample !== undefined) return ep.responseExample;
  if (ep.responseSchema !== undefined) return genFromSchema(ep.responseSchema, { faker: f, root: ep.root ?? {} });
  if (ep.status === 204) return undefined;
  return fallbackBody(ep, f);
}

export function exampleRequestBody(ep: EndpointDef, seed: string | number, locale: "en" | "km" = "en"): unknown {
  if (!["POST", "PUT", "PATCH"].includes(ep.method)) return undefined;
  const f = new Faker(seed, locale);
  if (ep.requestExample !== undefined) return ep.requestExample;
  if (ep.requestSchema !== undefined) return genFromSchema(ep.requestSchema, { faker: f, root: ep.root ?? {} });
  return { name: f.value("name"), email: f.value("email") };
}

/** Concrete path with every `{param}` replaced by a deterministic value (schema-driven for OpenAPI params). */
export function concretePath(ep: EndpointDef, seed: string | number): string {
  const f = new Faker(seed);
  return ep.path.replace(/\{([^{}]+)\}/g, (_m, name: string) => {
    const p = ep.params.find((x) => x.name === name);
    const v = p?.schema ? genFromSchema(p.schema, { faker: f, root: ep.root ?? {} }, name) : f.value("int", 1, 99);
    return encodeURIComponent(String(v));
  });
}

export const isCollection = (ep: EndpointDef): boolean => ep.method === "GET" && !/\}$/.test(ep.path);
export const resourceBase = (path: string): string => path.replace(/\/\{[^{}]+\}\/?$/, "");
