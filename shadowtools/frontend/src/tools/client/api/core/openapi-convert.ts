/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI converters: Swagger 2.0 <-> OpenAPI 3.0 <-> 3.1 (real structural transformations, every lossy step is reported),
 * schema mappers, JSON Schema <-> OpenAPI schema and the "normalize to 3.x" entry point used by the analysis tools. */
import { HTTP_METHODS, clone, getAt, isExt, isObj, ptrParts, resolveLocal, rewriteRefs, type Obj, type OasVersion } from "./openapi";

export interface Converted {
  doc: Obj;
  warnings: string[];
}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const put = (o: Obj, k: string, v: unknown): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};
const extras = (from: Obj, to: Obj): void => {
  for (const k of Object.keys(from)) if (isExt(k)) put(to, k, clone(from[k]));
};

// ---------------------------------------------------------------- schema walking

const SCHEMA_MAPS = ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"];
const SCHEMA_SINGLE = [
  "items",
  "additionalProperties",
  "not",
  "contains",
  "propertyNames",
  "if",
  "then",
  "else",
  "unevaluatedItems",
  "unevaluatedProperties",
];
const SCHEMA_LISTS = ["allOf", "anyOf", "oneOf", "prefixItems"];

/** Maps a schema bottom-up: children first, then `f(node)`. `f` may return a new node. */
export function deepMapSchema(s: unknown, f: (n: Obj) => Obj, depth = 0): unknown {
  if (!isObj(s) || depth > 80) return s;
  const out: Obj = { ...s };
  for (const k of SCHEMA_MAPS)
    if (isObj(out[k])) {
      const m: Obj = {};
      for (const [pk, pv] of Object.entries(out[k])) put(m, pk, deepMapSchema(pv, f, depth + 1));
      out[k] = m;
    }
  for (const k of SCHEMA_SINGLE) if (isObj(out[k])) out[k] = deepMapSchema(out[k], f, depth + 1);
  if (Array.isArray(out.items)) out.items = out.items.map((x: unknown) => deepMapSchema(x, f, depth + 1));
  for (const k of SCHEMA_LISTS) if (Array.isArray(out[k])) out[k] = out[k].map((x: unknown) => deepMapSchema(x, f, depth + 1));
  return f(out);
}

/** Applies `f` to every schema location of a 3.x or 2.0 document (in place). */
export function mapDocSchemas(doc: Obj, f: (n: Obj) => Obj): void {
  const m = (s: unknown) => deepMapSchema(s, f);
  const mediaMap = (c: unknown): void => {
    if (isObj(c)) for (const v of Object.values(c)) if (isObj(v) && isObj(v.schema)) v.schema = m(v.schema);
  };
  const param = (p: unknown): void => {
    if (isObj(p) && isObj(p.schema)) p.schema = m(p.schema);
    if (isObj(p)) mediaMap(p.content);
  };
  const response = (r: unknown): void => {
    if (!isObj(r)) return;
    if (isObj(r.schema)) r.schema = m(r.schema);
    mediaMap(r.content);
    if (isObj(r.headers)) for (const h of Object.values(r.headers)) param(h);
  };
  const body = (b: unknown): void => {
    if (isObj(b)) mediaMap(b.content);
  };
  const item = (it: unknown, depth = 0): void => {
    if (!isObj(it) || depth > 4) return;
    if (Array.isArray(it.parameters)) it.parameters.forEach(param);
    for (const method of HTTP_METHODS) {
      const op = it[method];
      if (!isObj(op)) continue;
      if (Array.isArray(op.parameters)) op.parameters.forEach(param);
      body(op.requestBody);
      if (isObj(op.responses)) Object.values(op.responses).forEach(response);
      if (isObj(op.callbacks))
        for (const cb of Object.values(op.callbacks)) if (isObj(cb)) for (const pi of Object.values(cb)) item(pi, depth + 1);
    }
  };
  if (isObj(doc.paths)) Object.values(doc.paths).forEach((it) => item(it));
  if (isObj(doc.webhooks)) Object.values(doc.webhooks).forEach((it) => item(it));
  if (isObj(doc.definitions)) for (const k of Object.keys(doc.definitions)) doc.definitions[k] = m(doc.definitions[k]);
  if (isObj(doc.parameters)) Object.values(doc.parameters).forEach(param);
  if (isObj(doc.responses)) Object.values(doc.responses).forEach(response);
  const c = doc.components;
  if (isObj(c)) {
    if (isObj(c.schemas)) for (const k of Object.keys(c.schemas)) c.schemas[k] = m(c.schemas[k]);
    if (isObj(c.parameters)) Object.values(c.parameters).forEach(param);
    if (isObj(c.headers)) Object.values(c.headers).forEach(param);
    if (isObj(c.responses)) Object.values(c.responses).forEach(response);
    if (isObj(c.requestBodies)) Object.values(c.requestBodies).forEach(body);
    if (isObj(c.pathItems)) Object.values(c.pathItems).forEach((it) => item(it));
  }
}

// ---------------------------------------------------------------- Swagger 2.0 -> OpenAPI 3.0

const SIMPLE_KEYS = [
  "type",
  "format",
  "enum",
  "default",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "pattern",
  "minItems",
  "maxItems",
  "uniqueItems",
  "description",
];

function simpleToSchema(p: Obj): Obj {
  const s: Obj = {};
  for (const k of SIMPLE_KEYS) if (own(p, k) && k !== "description") put(s, k, clone(p[k]));
  if (s.type === "file") {
    s.type = "string";
    s.format = "binary";
  }
  if (isObj(p.items)) put(s, "items", simpleToSchema(p.items));
  if (own(p, "x-example")) put(s, "example", clone(p["x-example"]));
  if (own(p, "x-nullable") && p["x-nullable"] === true) s.nullable = true;
  return s;
}

function schema2To3(s: Obj): Obj {
  const o = { ...s };
  if (o["x-nullable"] === true) o.nullable = true;
  if (own(o, "x-nullable")) delete o["x-nullable"];
  if (typeof o.discriminator === "string") o.discriminator = { propertyName: o.discriminator };
  if (o.type === "file") {
    o.type = "string";
    o.format = "binary";
  }
  return o;
}

function refMap2To3(ref: string): string | undefined {
  if (ref.startsWith("#/definitions/")) return ref.replace("#/definitions/", "#/components/schemas/");
  if (ref.startsWith("#/responses/")) return ref.replace("#/responses/", "#/components/responses/");
  return undefined;
}

const FORM_MIMES = ["multipart/form-data", "application/x-www-form-urlencoded"];

export function swagger2ToOas3(src: Obj, target: "3.0.3" | "3.1.0" = "3.0.3"): Converted {
  const warnings: string[] = [];
  const doc = clone(src);
  const out: Obj = { openapi: "3.0.3" };
  out.info = isObj(doc.info) ? doc.info : { title: "API", version: "1.0.0" };
  const rootConsumes: string[] = Array.isArray(doc.consumes) ? doc.consumes : [];
  const rootProduces: string[] = Array.isArray(doc.produces) ? doc.produces : [];

  const schemes: string[] = Array.isArray(doc.schemes) && doc.schemes.length ? doc.schemes : ["https"];
  const basePath = typeof doc.basePath === "string" && doc.basePath !== "/" ? doc.basePath.replace(/\/$/, "") : "";
  if (typeof doc.host === "string" && doc.host) out.servers = schemes.map((sc) => ({ url: `${sc}://${doc.host}${basePath}` }));
  else if (basePath) out.servers = [{ url: basePath }];
  if (!Array.isArray(doc.schemes) && doc.host) warnings.push("No `schemes` declared: servers use https.");
  if (Array.isArray(doc.tags)) out.tags = doc.tags;
  if (isObj(doc.externalDocs)) out.externalDocs = doc.externalDocs;
  if (Array.isArray(doc.security)) out.security = doc.security;

  const refTarget = (ref: string): Obj | null => {
    const t = resolveLocal(doc, ref);
    return isObj(t) ? t : null;
  };

  /** Converts a list of 2.0 parameters into 3.x parameters plus request body. */
  const convertParams = (list: unknown, consumes: string[], where: string): { parameters: Obj[]; requestBody?: Obj } => {
    const parameters: Obj[] = [];
    const formFields: Obj[] = [];
    let requestBody: Obj | undefined;
    const mimesOf = (): string[] => (consumes.length ? consumes : rootConsumes.length ? rootConsumes : ["application/json"]);
    const makeBody = (p: Obj): Obj => {
      const content: Obj = {};
      const mimes = mimesOf().filter((m) => !FORM_MIMES.includes(m));
      for (const m of mimes.length ? mimes : ["application/json"]) put(content, m, { schema: p.schema ?? {} });
      const b: Obj = { content };
      if (p.description) b.description = p.description;
      if (p.required) b.required = true;
      if (p.name && p.name !== "body") b["x-codegen-request-body-name"] = p.name;
      return b;
    };
    for (const raw of Array.isArray(list) ? list : []) {
      if (!isObj(raw)) continue;
      let p: Obj = raw;
      if (typeof raw.$ref === "string") {
        const t = refTarget(raw.$ref);
        if (!t) {
          warnings.push(`${where}: unresolved parameter ref ${raw.$ref}`);
          continue;
        }
        if (t.in === "body" && raw.$ref.startsWith("#/parameters/")) {
          requestBody = { $ref: raw.$ref.replace("#/parameters/", "#/components/requestBodies/") };
          continue;
        }
        if (t.in !== "formData" && raw.$ref.startsWith("#/parameters/")) {
          parameters.push({ $ref: raw.$ref.replace("#/parameters/", "#/components/parameters/") });
          continue;
        }
        p = t;
      }
      if (p.in === "body") requestBody = makeBody(p);
      else if (p.in === "formData") formFields.push(p);
      else {
        const np: Obj = { name: p.name, in: p.in };
        if (p.description) np.description = p.description;
        if (p.in === "path") np.required = true;
        else if (p.required) np.required = true;
        if (p.deprecated) np.deprecated = true;
        if (p.allowEmptyValue) np.allowEmptyValue = true;
        np.schema = simpleToSchema(p);
        const cf = p.collectionFormat;
        if (np.schema.type === "array" && cf) {
          if (cf === "multi") {
            np.style = "form";
            np.explode = true;
          } else if (cf === "csv") {
            if (p.in === "query" || p.in === "cookie") {
              np.style = "form";
              np.explode = false;
            } else np.style = "simple";
          } else if (cf === "ssv") np.style = "spaceDelimited";
          else if (cf === "pipes") np.style = "pipeDelimited";
          else warnings.push(`${where}: collectionFormat "${cf}" of "${p.name}" has no OpenAPI 3 equivalent.`);
        }
        extras(p, np);
        parameters.push(np);
      }
    }
    if (formFields.length) {
      const props: Obj = {};
      const required: string[] = [];
      let hasFile = false;
      for (const f of formFields) {
        const sch = simpleToSchema(f);
        if (f.type === "file") hasFile = true;
        if (f.description) sch.description = f.description;
        put(props, f.name, sch);
        if (f.required) required.push(f.name);
      }
      const schema: Obj = { type: "object", properties: props };
      if (required.length) schema.required = required;
      const declared = mimesOf().filter((m) => FORM_MIMES.includes(m));
      const mimes = declared.length ? declared : [hasFile ? "multipart/form-data" : "application/x-www-form-urlencoded"];
      const content: Obj = {};
      for (const m of mimes) put(content, m, { schema });
      requestBody = { content };
      if (required.length) requestBody.required = true;
    }
    return { parameters, ...(requestBody ? { requestBody } : {}) };
  };

  const convertResponse = (r: Obj, produces: string[]): Obj => {
    if (typeof r.$ref === "string") return { $ref: refMap2To3(r.$ref) ?? r.$ref };
    const out2: Obj = { description: typeof r.description === "string" ? r.description : "" };
    const mimes = produces.length ? produces : rootProduces.length ? rootProduces : ["application/json"];
    const content: Obj = {};
    if (isObj(r.schema)) for (const m of mimes) put(content, m, { schema: r.schema });
    if (isObj(r.examples)) for (const [m, v] of Object.entries(r.examples)) put(content, m, { ...(content[m] ?? {}), example: v });
    if (Object.keys(content).length) out2.content = content;
    if (isObj(r.headers)) {
      const h: Obj = {};
      for (const [name, hv] of Object.entries(r.headers))
        if (isObj(hv)) put(h, name, { ...(hv.description ? { description: hv.description } : {}), schema: simpleToSchema(hv) });
      out2.headers = h;
    }
    extras(r, out2);
    return out2;
  };

  const paths: Obj = {};
  for (const [path, item] of Object.entries<any>(isObj(doc.paths) ? doc.paths : {})) {
    if (!isObj(item)) continue;
    if (typeof item.$ref === "string") {
      put(paths, path, { $ref: item.$ref });
      continue;
    }
    const ni: Obj = {};
    if (item.summary) ni.summary = item.summary;
    if (item.description) ni.description = item.description;
    const pl = convertParams(item.parameters, [], `paths ${path}`);
    if (pl.parameters.length) ni.parameters = pl.parameters;
    for (const method of HTTP_METHODS) {
      const op = item[method];
      if (!isObj(op)) continue;
      const no: Obj = {};
      for (const k of ["tags", "summary", "description", "externalDocs", "operationId"]) if (own(op, k)) no[k] = op[k];
      const own2 = convertParams(op.parameters, Array.isArray(op.consumes) ? op.consumes : [], `${method.toUpperCase()} ${path}`);
      if (own2.parameters.length) no.parameters = own2.parameters;
      const body = own2.requestBody ?? (pl.requestBody && !own2.requestBody ? pl.requestBody : undefined);
      if (body) no.requestBody = body;
      const produces: string[] = Array.isArray(op.produces) ? op.produces : [];
      const rs: Obj = {};
      for (const [code, r] of Object.entries<any>(isObj(op.responses) ? op.responses : {}))
        put(rs, code, isObj(r) ? convertResponse(r, produces) : r);
      no.responses = rs;
      if (op.deprecated) no.deprecated = true;
      if (Array.isArray(op.security)) no.security = op.security;
      if (Array.isArray(op.schemes) && op.schemes.length && JSON.stringify(op.schemes) !== JSON.stringify(schemes))
        warnings.push(
          `${method.toUpperCase()} ${path}: per-operation schemes ${op.schemes.join(",")} cannot be expressed; use per-operation servers if needed.`,
        );
      extras(op, no);
      put(ni, method, no);
    }
    extras(item, ni);
    put(paths, path, ni);
  }
  out.paths = paths;

  const components: Obj = {};
  if (isObj(doc.definitions)) components.schemas = doc.definitions;
  if (isObj(doc.parameters)) {
    const params: Obj = {};
    const bodies: Obj = {};
    for (const [name, p] of Object.entries<any>(doc.parameters)) {
      if (!isObj(p)) continue;
      if (p.in === "body") {
        const conv = convertParams([p], [], `parameters ${name}`);
        if (conv.requestBody) put(bodies, name, conv.requestBody);
      } else if (p.in === "formData") warnings.push(`parameters.${name}: formData parameters are inlined where used.`);
      else put(params, name, convertParams([p], [], `parameters ${name}`).parameters[0]);
    }
    if (Object.keys(params).length) components.parameters = params;
    if (Object.keys(bodies).length) components.requestBodies = bodies;
  }
  if (isObj(doc.responses)) {
    const rs: Obj = {};
    for (const [name, r] of Object.entries<any>(doc.responses)) if (isObj(r)) put(rs, name, convertResponse(r, []));
    components.responses = rs;
  }
  if (isObj(doc.securityDefinitions)) {
    const sec: Obj = {};
    for (const [name, d] of Object.entries<any>(doc.securityDefinitions)) {
      if (!isObj(d)) continue;
      if (d.type === "basic") put(sec, name, { type: "http", scheme: "basic", ...(d.description ? { description: d.description } : {}) });
      else if (d.type === "apiKey")
        put(sec, name, { type: "apiKey", name: d.name, in: d.in, ...(d.description ? { description: d.description } : {}) });
      else if (d.type === "oauth2") {
        const scopes = isObj(d.scopes) ? d.scopes : {};
        const flows: Obj = {};
        if (d.flow === "implicit") flows.implicit = { authorizationUrl: d.authorizationUrl, scopes };
        else if (d.flow === "password") flows.password = { tokenUrl: d.tokenUrl, scopes };
        else if (d.flow === "application") flows.clientCredentials = { tokenUrl: d.tokenUrl, scopes };
        else if (d.flow === "accessCode") flows.authorizationCode = { authorizationUrl: d.authorizationUrl, tokenUrl: d.tokenUrl, scopes };
        put(sec, name, { type: "oauth2", flows, ...(d.description ? { description: d.description } : {}) });
      } else warnings.push(`securityDefinitions.${name}: unknown type "${String(d.type)}" copied as is.`);
    }
    components.securitySchemes = sec;
  }
  if (Object.keys(components).length) out.components = components;
  extras(doc, out);

  rewriteRefs(out, refMap2To3);
  mapDocSchemas(out, schema2To3);
  if (target === "3.1.0") {
    const r = oas30To31(out);
    warnings.push(...r.warnings);
    return { doc: r.doc, warnings };
  }
  return { doc: out, warnings };
}

// ---------------------------------------------------------------- 3.0 <-> 3.1

export function oas30To31(src: Obj): Converted {
  const doc = clone(src);
  const warnings: string[] = [];
  doc.openapi = "3.1.0";
  mapDocSchemas(doc, (s) => {
    const o = { ...s };
    if (o.nullable === true) {
      delete o.nullable;
      if (typeof o.type === "string") o.type = [o.type, "null"];
      else if (Array.isArray(o.type)) {
        if (!o.type.includes("null")) o.type = [...o.type, "null"];
      } else if (typeof o.$ref === "string" || Array.isArray(o.allOf) || Array.isArray(o.oneOf) || Array.isArray(o.anyOf)) {
        const { description, ...rest } = o;
        return { ...(description !== undefined ? { description } : {}), anyOf: [rest, { type: "null" }] };
      }
      if (Array.isArray(o.enum) && !o.enum.includes(null)) o.enum = [...o.enum, null];
    } else if (own(o, "nullable")) delete o.nullable;
    for (const [flag, limit] of [
      ["exclusiveMinimum", "minimum"],
      ["exclusiveMaximum", "maximum"],
    ] as const) {
      if (o[flag] === true && typeof o[limit] === "number") {
        o[flag] = o[limit];
        delete o[limit];
      } else if (typeof o[flag] === "boolean") delete o[flag];
    }
    if (own(o, "example") && !own(o, "examples")) {
      o.examples = [o.example];
      delete o.example;
    }
    if (o.type === "string" || (Array.isArray(o.type) && o.type.includes("string"))) {
      if (o.format === "byte") {
        delete o.format;
        o.contentEncoding = "base64";
      } else if (o.format === "binary") {
        delete o.format;
        o.contentMediaType = "application/octet-stream";
      }
    }
    return o;
  });
  if (isObj(doc.info) && own(doc.info, "x-summary")) delete doc.info["x-summary"];
  return { doc, warnings };
}

const UNSUPPORTED_IN_30 = [
  "prefixItems",
  "patternProperties",
  "$defs",
  "if",
  "then",
  "else",
  "unevaluatedProperties",
  "unevaluatedItems",
  "dependentSchemas",
  "propertyNames",
  "contains",
  "$schema",
  "$id",
  "$anchor",
  "$comment",
  "$dynamicRef",
  "$dynamicAnchor",
];

export function oas31To30(src: Obj): Converted {
  const doc = clone(src);
  const warnings: string[] = [];
  const dropped = new Set<string>();
  doc.openapi = "3.0.3";
  if (isObj(doc.webhooks)) {
    doc["x-webhooks"] = doc.webhooks;
    delete doc.webhooks;
    warnings.push("webhooks moved to the extension `x-webhooks` (not part of OpenAPI 3.0).");
  }
  if (own(doc, "jsonSchemaDialect")) {
    delete doc.jsonSchemaDialect;
    warnings.push("jsonSchemaDialect removed.");
  }
  if (isObj(doc.info) && own(doc.info, "summary")) {
    if (!doc.info.description) doc.info.description = doc.info.summary;
    delete doc.info.summary;
    warnings.push("info.summary folded into info.description.");
  }
  if (isObj(doc.info?.license) && own(doc.info.license, "identifier")) {
    delete doc.info.license.identifier;
    warnings.push("license.identifier removed (3.0 only has name and url).");
  }
  if (!isObj(doc.paths)) doc.paths = {};
  if (isObj(doc.components?.pathItems)) {
    doc.components["x-pathItems"] = doc.components.pathItems;
    delete doc.components.pathItems;
    warnings.push("components.pathItems moved to x-pathItems.");
  }
  if (isObj(doc.components?.securitySchemes))
    for (const [k, v] of Object.entries<any>(doc.components.securitySchemes))
      if (isObj(v) && v.type === "mutualTLS") {
        delete doc.components.securitySchemes[k];
        warnings.push(`securityScheme "${k}" (mutualTLS) removed: not available in 3.0.`);
      }
  mapDocSchemas(doc, (s) => {
    let o: Obj = { ...s };
    if (Array.isArray(o.type)) {
      const nonNull = o.type.filter((t: string) => t !== "null");
      const hasNull = o.type.includes("null");
      if (hasNull) o.nullable = true;
      if (nonNull.length === 1) o.type = nonNull[0];
      else if (nonNull.length === 0) {
        delete o.type;
        o.enum = [null];
      } else {
        delete o.type;
        o.oneOf = [...(Array.isArray(o.oneOf) ? o.oneOf : []), ...nonNull.map((t: string) => ({ type: t }))];
        warnings.push(`multi-type ${JSON.stringify(nonNull)} converted to oneOf.`);
      }
    }
    for (const key of ["anyOf", "oneOf"] as const) {
      const alts = o[key];
      if (Array.isArray(alts) && alts.some((a: any) => isObj(a) && a.type === "null" && Object.keys(a).length === 1)) {
        const rest = alts.filter((a: any) => !(isObj(a) && a.type === "null" && Object.keys(a).length === 1));
        o.nullable = true;
        if (rest.length === 1 && isObj(rest[0])) {
          const only: Obj = rest[0];
          delete o[key];
          if (typeof only.$ref === "string") o.allOf = [only];
          else o = { ...only, ...o };
        } else o[key] = rest;
      }
    }
    if (own(o, "const")) {
      o.enum = [o.const];
      delete o.const;
    }
    for (const [flag, limit] of [
      ["exclusiveMinimum", "minimum"],
      ["exclusiveMaximum", "maximum"],
    ] as const) {
      if (typeof o[flag] === "number") {
        o[limit] = o[flag];
        o[flag] = true;
      }
    }
    if (Array.isArray(o.examples)) {
      if (!own(o, "example") && o.examples.length) o.example = o.examples[0];
      delete o.examples;
    }
    if (o.contentEncoding === "base64") {
      delete o.contentEncoding;
      o.format = "byte";
    }
    if (o.contentMediaType === "application/octet-stream") {
      delete o.contentMediaType;
      o.format = "binary";
    }
    for (const k of UNSUPPORTED_IN_30)
      if (own(o, k)) {
        delete o[k];
        dropped.add(k);
      }
    return o;
  });
  for (const k of dropped) warnings.push(`schema keyword "${k}" is not available in 3.0 and was removed.`);
  return { doc, warnings };
}

// ---------------------------------------------------------------- OpenAPI 3.x -> Swagger 2.0

function schema3To2(s: Obj, warn: (m: string) => void): Obj {
  const o = { ...s };
  if (o.nullable === true) o["x-nullable"] = true;
  delete o.nullable;
  if (Array.isArray(o.type)) {
    const nn = o.type.filter((t: string) => t !== "null");
    if (o.type.includes("null")) o["x-nullable"] = true;
    o.type = nn[0];
  }
  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(o[key])) {
      const first = o[key].find((a: any) => !(isObj(a) && a.type === "null"));
      warn(`${key} is not available in Swagger 2.0: only the first alternative is kept.`);
      o["x-" + key] = o[key];
      delete o[key];
      if (isObj(first)) {
        if (typeof first.$ref === "string") o.allOf = [...(Array.isArray(o.allOf) ? o.allOf : []), first];
        else Object.assign(o, { ...first, ...o });
      }
    }
  }
  if (isObj(o.discriminator)) o.discriminator = o.discriminator.propertyName;
  for (const [flag, limit] of [
    ["exclusiveMinimum", "minimum"],
    ["exclusiveMaximum", "maximum"],
  ] as const) {
    if (typeof o[flag] === "number") {
      o[limit] = o[flag];
      o[flag] = true;
    }
  }
  if (own(o, "const")) {
    o.enum = [o.const];
    delete o.const;
  }
  if (Array.isArray(o.examples)) {
    if (!own(o, "example") && o.examples.length) o.example = o.examples[0];
    delete o.examples;
  }
  if (o.contentEncoding === "base64") {
    delete o.contentEncoding;
    o.format = "byte";
  }
  if (o.contentMediaType) {
    delete o.contentMediaType;
    o.format = "binary";
  }
  for (const k of ["readOnly", "writeOnly", "deprecated"]) if (k === "writeOnly" || k === "deprecated") delete o[k];
  return o;
}

function refMap3To2(ref: string): string | undefined {
  if (ref.startsWith("#/components/schemas/")) return ref.replace("#/components/schemas/", "#/definitions/");
  if (ref.startsWith("#/components/parameters/")) return ref.replace("#/components/parameters/", "#/parameters/");
  if (ref.startsWith("#/components/responses/")) return ref.replace("#/components/responses/", "#/responses/");
  if (ref.startsWith("#/components/requestBodies/")) return ref.replace("#/components/requestBodies/", "#/parameters/");
  return undefined;
}

export function oas3ToSwagger2(src: Obj): Converted {
  const warnings: string[] = [];
  const warn = (m: string) => {
    if (!warnings.includes(m)) warnings.push(m);
  };
  let work: Obj = src;
  if (typeof src.openapi === "string" && src.openapi.startsWith("3.1")) {
    const r = oas31To30(src);
    work = r.doc;
    warnings.push(...r.warnings);
  }
  const doc = clone(work);
  const out: Obj = { swagger: "2.0", info: doc.info };
  if (Array.isArray(doc.servers) && doc.servers.length) {
    const first = doc.servers[0];
    let url: string = String(first.url ?? "");
    if (isObj(first.variables))
      for (const [k, v] of Object.entries<any>(first.variables)) url = url.split(`{${k}}`).join(String(v?.default ?? ""));
    const schemes = new Set<string>();
    const m = /^(https?|wss?):\/\/([^/]+)(\/.*)?$/i.exec(url);
    if (m) {
      out.host = m[2];
      const bp = (m[3] ?? "").replace(/\/$/, "");
      if (bp) out.basePath = bp;
      schemes.add(m[1].toLowerCase());
    } else if (url.startsWith("/")) out.basePath = url.replace(/\/$/, "") || "/";
    for (const s of doc.servers.slice(1)) {
      const mm = /^(https?|wss?):\/\//i.exec(String(s?.url ?? ""));
      if (mm) schemes.add(mm[1].toLowerCase());
    }
    if (schemes.size) out.schemes = [...schemes];
    if (doc.servers.length > 1)
      warn(`Swagger 2.0 supports one host: only ${String(first.url)} is kept (other servers contribute schemes only).`);
  }
  if (Array.isArray(doc.tags)) out.tags = doc.tags;
  if (isObj(doc.externalDocs)) out.externalDocs = doc.externalDocs;
  if (Array.isArray(doc.security)) out.security = doc.security;

  const simpleFromSchema = (sc: unknown, ctx: string): Obj => {
    let s = isObj(sc) ? sc : {};
    if (typeof s.$ref === "string") {
      const t = resolveLocal(doc, s.$ref);
      if (isObj(t)) s = t;
      else warn(`${ctx}: schema ref could not be inlined.`);
    }
    const r: Obj = {};
    for (const k of SIMPLE_KEYS) if (own(s, k) && k !== "description") put(r, k, s[k]);
    if (Array.isArray(r.type)) r.type = r.type.find((t: string) => t !== "null");
    if (s.type === "object" || (!r.type && !s.items)) {
      if (s.type === "object") warn(`${ctx}: object-typed parameter flattened to type string.`);
      r.type = r.type === "object" || !r.type ? "string" : r.type;
    }
    if (r.type === "string" && s.format === "binary") r.type = "file";
    if (isObj(s.items)) r.items = simpleFromSchema(s.items, ctx);
    if (own(s, "example")) r["x-example"] = s.example;
    if (s.nullable === true) r["x-nullable"] = true;
    return r;
  };

  const convertParam = (p: Obj, ctx: string): Obj | null => {
    if (typeof p.$ref === "string") {
      const m = refMap3To2(p.$ref);
      return m ? { $ref: m } : null;
    }
    if (p.in === "cookie") {
      warn(`${ctx}: cookie parameter "${String(p.name)}" has no Swagger 2.0 equivalent and was removed.`);
      return null;
    }
    if (isObj(p.content)) {
      warn(`${ctx}: parameter "${String(p.name)}" uses content instead of schema; removed.`);
      return null;
    }
    const np: Obj = { name: p.name, in: p.in };
    if (p.description) np.description = p.description;
    if (p.required || p.in === "path") np.required = true;
    if (p.deprecated) np["x-deprecated"] = true;
    Object.assign(np, simpleFromSchema(p.schema, `${ctx} parameter ${String(p.name)}`));
    if (np.type === "array") {
      if (p.explode === true && (p.style ?? "form") === "form") np.collectionFormat = "multi";
      else if (p.style === "spaceDelimited") np.collectionFormat = "ssv";
      else if (p.style === "pipeDelimited") np.collectionFormat = "pipes";
      else np.collectionFormat = "csv";
    }
    extras(p, np);
    return np;
  };

  const convertBody = (b: Obj, ctx: string): { params: Obj[]; consumes: string[] } => {
    if (typeof b.$ref === "string") {
      const m = refMap3To2(b.$ref);
      return { params: m ? [{ $ref: m }] : [], consumes: [] };
    }
    const entries = Object.entries<any>(isObj(b.content) ? b.content : {});
    const consumes = entries.map(([m]) => m);
    const form = entries.find(([m]) => FORM_MIMES.includes(m));
    const nonForm = entries.find(([m]) => !FORM_MIMES.includes(m));
    if (nonForm || !form) {
      const schema = isObj(nonForm?.[1]?.schema) ? nonForm![1].schema : {};
      const distinct = new Set(entries.filter(([m]) => !FORM_MIMES.includes(m)).map(([, v]) => JSON.stringify(v?.schema ?? {})));
      if (distinct.size > 1) warn(`${ctx}: several different request schemas; only the first is kept.`);
      return {
        params: [
          {
            name: String(b["x-codegen-request-body-name"] ?? "body"),
            in: "body",
            ...(b.description ? { description: b.description } : {}),
            ...(b.required ? { required: true } : {}),
            schema,
          },
        ],
        consumes,
      };
    }
    let sch = isObj(form[1].schema) ? form[1].schema : {};
    if (typeof sch.$ref === "string") sch = (resolveLocal(doc, sch.$ref) as Obj) ?? {};
    const req: string[] = Array.isArray(sch.required) ? sch.required : [];
    const params: Obj[] = [];
    for (const [name, ps] of Object.entries<any>(isObj(sch.properties) ? sch.properties : {})) {
      const f: Obj = {
        name,
        in: "formData",
        ...(isObj(ps) && ps.description ? { description: ps.description } : {}),
        ...(req.includes(name) ? { required: true } : {}),
      };
      Object.assign(f, simpleFromSchema(ps, `${ctx} form field ${name}`));
      params.push(f);
    }
    return { params, consumes };
  };

  const convertResponse = (r: Obj, ctx: string): { r: Obj; produces: string[] } => {
    if (typeof r.$ref === "string") return { r: { $ref: refMap3To2(r.$ref) ?? r.$ref }, produces: [] };
    const o: Obj = { description: typeof r.description === "string" ? r.description : "" };
    const entries = Object.entries<any>(isObj(r.content) ? r.content : {});
    const withSchema = entries.find(([, v]) => isObj(v?.schema));
    if (withSchema) o.schema = withSchema[1].schema;
    const ex: Obj = {};
    for (const [m, v] of entries) if (isObj(v) && v.example !== undefined) put(ex, m, v.example);
    if (Object.keys(ex).length) o.examples = ex;
    if (isObj(r.headers)) {
      const h: Obj = {};
      for (const [name, hv] of Object.entries<any>(r.headers))
        if (isObj(hv) && !hv.$ref)
          put(h, name, {
            ...(hv.description ? { description: hv.description } : {}),
            ...simpleFromSchema(hv.schema, `${ctx} header ${name}`),
          });
      o.headers = h;
    }
    if (isObj(r.links)) warn(`${ctx}: response links are not available in Swagger 2.0 and were removed.`);
    extras(r, o);
    return { r: o, produces: entries.map(([m]) => m) };
  };

  const paths: Obj = {};
  for (const [path, item] of Object.entries<any>(isObj(doc.paths) ? doc.paths : {})) {
    if (!isObj(item)) continue;
    const ni: Obj = {};
    if (typeof item.$ref === "string") {
      put(paths, path, { $ref: item.$ref });
      continue;
    }
    if (item.summary) ni.summary = item.summary;
    if (item.description) ni.description = item.description;
    if (Array.isArray(item.parameters)) {
      const ps = item.parameters.map((p: any) => (isObj(p) ? convertParam(p, `path ${path}`) : null)).filter(Boolean);
      if (ps.length) ni.parameters = ps;
    }
    for (const method of HTTP_METHODS) {
      const op = item[method];
      if (!isObj(op)) continue;
      const ctx = `${method.toUpperCase()} ${path}`;
      const no: Obj = {};
      for (const k of ["tags", "summary", "description", "externalDocs", "operationId"]) if (own(op, k)) no[k] = op[k];
      const params: Obj[] = (Array.isArray(op.parameters) ? op.parameters : [])
        .map((p: any) => (isObj(p) ? convertParam(p, ctx) : null))
        .filter(Boolean) as Obj[];
      if (isObj(op.requestBody)) {
        const b = convertBody(op.requestBody, ctx);
        params.push(...b.params);
        if (b.consumes.length && JSON.stringify(b.consumes) !== JSON.stringify(["application/json"])) no.consumes = b.consumes;
      }
      if (params.length) no.parameters = params;
      const rs: Obj = {};
      const produces = new Set<string>();
      for (const [code, r] of Object.entries<any>(isObj(op.responses) ? op.responses : {})) {
        if (!isObj(r)) continue;
        const c = convertResponse(r, `${ctx} response ${code}`);
        put(rs, code, c.r);
        c.produces.forEach((m) => produces.add(m));
      }
      if (produces.size && JSON.stringify([...produces]) !== JSON.stringify(["application/json"])) no.produces = [...produces];
      no.responses = rs;
      if (op.deprecated) no.deprecated = true;
      if (Array.isArray(op.security)) no.security = op.security;
      if (isObj(op.callbacks)) warn(`${ctx}: callbacks are not available in Swagger 2.0 and were removed.`);
      if (Array.isArray(op.servers)) warn(`${ctx}: operation-level servers were removed.`);
      extras(op, no);
      put(ni, method, no);
    }
    extras(item, ni);
    put(paths, path, ni);
  }
  out.paths = paths;

  const c = isObj(doc.components) ? doc.components : {};
  if (isObj(c.schemas)) out.definitions = c.schemas;
  const globalParams: Obj = {};
  if (isObj(c.parameters))
    for (const [k, p] of Object.entries<any>(c.parameters))
      if (isObj(p)) {
        const cp = convertParam(p, `components.parameters.${k}`);
        if (cp) put(globalParams, k, cp);
      }
  if (isObj(c.requestBodies))
    for (const [k, b] of Object.entries<any>(c.requestBodies))
      if (isObj(b)) {
        const cb = convertBody(b, `components.requestBodies.${k}`);
        if (cb.params[0]) put(globalParams, k, cb.params[0]);
      }
  if (Object.keys(globalParams).length) out.parameters = globalParams;
  if (isObj(c.responses)) {
    const rs: Obj = {};
    for (const [k, r] of Object.entries<any>(c.responses)) if (isObj(r)) put(rs, k, convertResponse(r, `components.responses.${k}`).r);
    out.responses = rs;
  }
  if (isObj(c.securitySchemes)) {
    const sd: Obj = {};
    for (const [k, d] of Object.entries<any>(c.securitySchemes)) {
      if (!isObj(d)) continue;
      if (d.type === "http" && String(d.scheme).toLowerCase() === "basic")
        put(sd, k, { type: "basic", ...(d.description ? { description: d.description } : {}) });
      else if (d.type === "http" && String(d.scheme).toLowerCase() === "bearer") {
        put(sd, k, {
          type: "apiKey",
          name: "Authorization",
          in: "header",
          description: d.description ?? "Bearer token: send `Bearer <token>`.",
        });
        warn(`securityScheme "${k}": http bearer is expressed as an apiKey header "Authorization" in Swagger 2.0.`);
      } else if (d.type === "apiKey" && d.in !== "cookie")
        put(sd, k, { type: "apiKey", name: d.name, in: d.in, ...(d.description ? { description: d.description } : {}) });
      else if (d.type === "oauth2" && isObj(d.flows)) {
        const [flowName, flow] = Object.entries<any>(d.flows)[0] ?? [];
        const map: Record<string, string> = {
          implicit: "implicit",
          password: "password",
          clientCredentials: "application",
          authorizationCode: "accessCode",
        };
        if (flow)
          put(sd, k, {
            type: "oauth2",
            flow: map[flowName],
            ...(flow.authorizationUrl ? { authorizationUrl: flow.authorizationUrl } : {}),
            ...(flow.tokenUrl ? { tokenUrl: flow.tokenUrl } : {}),
            scopes: flow.scopes ?? {},
          });
        if (Object.keys(d.flows).length > 1) warn(`securityScheme "${k}": several OAuth flows, only "${flowName}" is kept.`);
      } else warn(`securityScheme "${k}" (${String(d.type)}) has no Swagger 2.0 equivalent and was removed.`);
    }
    out.securityDefinitions = sd;
  }
  if (isObj(doc.webhooks) || isObj(doc["x-webhooks"])) warn("webhooks are not available in Swagger 2.0.");
  extras(doc, out);

  rewriteRefs(out, refMap3To2);
  mapDocSchemas(out, (s) => schema3To2(s, warn));
  return { doc: out, warnings };
}

// ---------------------------------------------------------------- generic entry points

export type TargetVersion = "2.0" | "3.0" | "3.1";

/** Converts any supported document to the target version (lossy steps are listed in `warnings`). */
export function convertVersion(doc: Obj, from: OasVersion, to: TargetVersion): Converted {
  if (from === to) return { doc: clone(doc), warnings: [] };
  if (from === "2.0") return swagger2ToOas3(doc, to === "3.1" ? "3.1.0" : "3.0.3");
  if (to === "2.0") return oas3ToSwagger2(doc);
  return to === "3.1" ? oas30To31(doc) : oas31To30(doc);
}

/** Normalizes Swagger 2.0 to OpenAPI 3.0 for analysis; 3.x documents are returned as they are. */
export function toOas3(doc: Obj, version: OasVersion): { doc: Obj; version: "3.0" | "3.1"; warnings: string[] } {
  if (version === "2.0") {
    const r = swagger2ToOas3(doc);
    return { doc: r.doc, version: "3.0", warnings: r.warnings };
  }
  return { doc, version, warnings: [] };
}

// ---------------------------------------------------------------- JSON Schema <-> OpenAPI schema

/** OpenAPI schema (3.0 or 3.1 flavour) to a standalone JSON Schema keyword set (2020-12 or draft-07). */
export function openApiSchemaToJsonSchema(schema: unknown, from: "3.0" | "3.1", draft: "2020-12" | "draft-07"): Obj {
  const mapped = deepMapSchema(clone(schema), (s) => {
    const o: Obj = { ...s };
    if (o.nullable === true) {
      delete o.nullable;
      if (typeof o.type === "string") o.type = [o.type, "null"];
      else if (Array.isArray(o.enum) && !o.enum.includes(null)) o.enum = [...o.enum, null];
      else if (!o.type && (typeof o.$ref === "string" || Array.isArray(o.allOf))) return { anyOf: [o, { type: "null" }] };
    } else if (own(o, "nullable")) delete o.nullable;
    if (from === "3.0") {
      for (const [flag, limit] of [
        ["exclusiveMinimum", "minimum"],
        ["exclusiveMaximum", "maximum"],
      ] as const) {
        if (o[flag] === true && typeof o[limit] === "number") {
          o[flag] = o[limit];
          delete o[limit];
        } else if (typeof o[flag] === "boolean") delete o[flag];
      }
    }
    if (own(o, "example")) {
      if (draft === "2020-12" || true) o.examples = [o.example];
      delete o.example;
    }
    delete o.discriminator;
    delete o.xml;
    delete o.externalDocs;
    if (o.type === "string" && o.format === "binary") {
      delete o.format;
      o.contentMediaType = "application/octet-stream";
    }
    if (o.type === "string" && o.format === "byte") {
      delete o.format;
      o.contentEncoding = "base64";
    }
    if (draft === "draft-07" && own(o, "prefixItems")) {
      o.items = o.prefixItems;
      delete o.prefixItems;
    }
    return o;
  }) as Obj;
  rewriteRefs(mapped, (r) =>
    r.startsWith("#/components/schemas/")
      ? r.replace("#/components/schemas/", "#/$defs/")
      : r.startsWith("#/definitions/")
        ? r.replace("#/definitions/", "#/$defs/")
        : undefined,
  );
  return mapped;
}

export interface JsonSchemaToOasResult {
  schema: Obj;
  defs: Obj;
  warnings: string[];
}

const JS_UNSUPPORTED_30 = [
  "if",
  "then",
  "else",
  "patternProperties",
  "propertyNames",
  "contains",
  "$anchor",
  "$comment",
  "$dynamicRef",
  "$dynamicAnchor",
  "dependentSchemas",
  "dependentRequired",
  "dependencies",
  "unevaluatedProperties",
  "unevaluatedItems",
  "prefixItems",
  "minContains",
  "maxContains",
];

/** JSON Schema (draft-04..2020-12) to an OpenAPI schema; `$defs` / `definitions` are returned separately for components.schemas. */
export function jsonSchemaToOpenApiSchema(js: Obj, target: "3.0" | "3.1"): JsonSchemaToOasResult {
  const warnings: string[] = [];
  const dropped = new Set<string>();
  const root: Obj = clone(js);
  const defs: Obj = {};
  for (const k of ["$defs", "definitions"]) {
    if (isObj(root[k])) {
      for (const [name, v] of Object.entries(root[k])) put(defs, name, v);
      delete root[k];
    }
  }
  const fix = (s: Obj): Obj => {
    const o: Obj = { ...s };
    delete o.$schema;
    delete o.$id;
    delete o.id;
    if (own(o, "const")) {
      if (target === "3.0") {
        o.enum = [o.const];
        delete o.const;
      }
    }
    if (target === "3.0") {
      if (Array.isArray(o.type)) {
        const nn = o.type.filter((t: string) => t !== "null");
        if (o.type.includes("null")) o.nullable = true;
        if (nn.length === 1) o.type = nn[0];
        else if (nn.length === 0) {
          delete o.type;
          o.enum = [null];
        } else {
          delete o.type;
          o.oneOf = nn.map((t: string) => ({ type: t }));
        }
      }
      for (const [flag, limit] of [
        ["exclusiveMinimum", "minimum"],
        ["exclusiveMaximum", "maximum"],
      ] as const) {
        if (typeof o[flag] === "number") {
          o[limit] = o[flag];
          o[flag] = true;
        }
      }
      if (Array.isArray(o.examples)) {
        if (o.examples.length) o.example = o.examples[0];
        delete o.examples;
      }
      if (o.contentEncoding === "base64") {
        delete o.contentEncoding;
        o.format = "byte";
      }
      if (o.contentMediaType) {
        delete o.contentMediaType;
        o.format = "binary";
      }
      if (typeof o.$ref === "string" && Object.keys(o).length > 1) {
        const { $ref, ...rest } = o;
        return { allOf: [{ $ref }], ...rest };
      }
    } else {
      if (own(o, "nullable")) {
        if (o.nullable === true && typeof o.type === "string") o.type = [o.type, "null"];
        delete o.nullable;
      }
    }
    for (const k of target === "3.0" ? JS_UNSUPPORTED_30 : ["$anchor", "$comment", "dependencies"])
      if (own(o, k)) {
        delete o[k];
        dropped.add(k);
      }
    return o;
  };
  const schema = deepMapSchema(root, fix) as Obj;
  const outDefs: Obj = {};
  for (const [k, v] of Object.entries(defs)) put(outDefs, k, deepMapSchema(v, fix));
  const mapRef = (r: string): string | undefined =>
    r.startsWith("#/$defs/")
      ? r.replace("#/$defs/", "#/components/schemas/")
      : r.startsWith("#/definitions/")
        ? r.replace("#/definitions/", "#/components/schemas/")
        : r === "#"
          ? undefined
          : undefined;
  rewriteRefs(schema, mapRef);
  rewriteRefs(outDefs, mapRef);
  for (const k of dropped) warnings.push(`JSON Schema keyword "${k}" is not part of OpenAPI ${target} schemas and was removed.`);
  return { schema, defs: outDefs, warnings };
}

/** Looks up a value by a dotted or pointer path (used by the editor). */
export function pathParts(p: string): string[] {
  const t = p.trim();
  if (t.startsWith("/") || t.startsWith("#/")) return ptrParts(t) ?? [];
  return t.split(".").filter(Boolean);
}
export { getAt };
