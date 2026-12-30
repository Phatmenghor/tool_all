/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI checks: structural validator, Spectral-style linter and the breaking-change detector (all pure, all report JSON-pointer locations). */
import {
  HTTP_METHODS,
  collectRefs,
  dereference,
  isExt,
  isObj,
  kebab,
  camel,
  operations,
  ptr,
  resolveLocal,
  type Obj,
  type OasVersion,
} from "./openapi";
import { toOas3 } from "./openapi-convert";

export type Severity = "error" | "warning" | "info";
export interface Issue {
  severity: Severity;
  rule: string;
  pointer: string;
  message: string;
}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const TYPES_30 = ["string", "number", "integer", "boolean", "array", "object"];
const TYPES_31 = [...TYPES_30, "null"];
const PARAM_IN_3 = ["query", "header", "path", "cookie"];
const PARAM_IN_2 = ["query", "header", "path", "formData", "body"];
const NAME_RE = /^[a-zA-Z0-9._-]+$/;
const CODE_RE = /^([1-5]\d\d|[1-5]XX|default)$/;

export const templateParams = (path: string): string[] => [...path.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]);

/** Visits every schema of a document with its JSON pointer. */
export function visitSchemas(doc: Obj, version: OasVersion, fn: (schema: Obj, pointer: string) => void): void {
  const seen = new Set<unknown>();
  const sub = (s: unknown, at: string[], depth: number): void => {
    if (!isObj(s) || depth > 70 || seen.has(s)) return;
    seen.add(s);
    fn(s, ptr(...at));
    for (const k of ["properties", "patternProperties", "$defs", "definitions"])
      if (isObj(s[k])) for (const [pk, pv] of Object.entries(s[k])) sub(pv, [...at, k, pk], depth + 1);
    for (const k of ["items", "additionalProperties", "not", "contains", "propertyNames", "if", "then", "else"]) {
      if (Array.isArray(s[k])) s[k].forEach((v: unknown, i: number) => sub(v, [...at, k, String(i)], depth + 1));
      else sub(s[k], [...at, k], depth + 1);
    }
    for (const k of ["allOf", "anyOf", "oneOf", "prefixItems"])
      if (Array.isArray(s[k])) s[k].forEach((v: unknown, i: number) => sub(v, [...at, k, String(i)], depth + 1));
  };
  const media = (c: unknown, at: string[]): void => {
    if (isObj(c)) for (const [m, v] of Object.entries(c)) if (isObj(v)) sub(v.schema, [...at, m, "schema"], 0);
  };
  const param = (p: unknown, at: string[]): void => {
    if (!isObj(p)) return;
    sub(p.schema, [...at, "schema"], 0);
    media(p.content, [...at, "content"]);
  };
  const response = (r: unknown, at: string[]): void => {
    if (!isObj(r)) return;
    sub(r.schema, [...at, "schema"], 0);
    media(r.content, [...at, "content"]);
    if (isObj(r.headers)) for (const [h, hv] of Object.entries(r.headers)) param(hv, [...at, "headers", h]);
  };
  const item = (it: unknown, at: string[]): void => {
    if (!isObj(it)) return;
    if (Array.isArray(it.parameters)) it.parameters.forEach((p, i) => param(p, [...at, "parameters", String(i)]));
    for (const m of HTTP_METHODS) {
      const op = it[m];
      if (!isObj(op)) continue;
      const oa = [...at, m];
      if (Array.isArray(op.parameters)) op.parameters.forEach((p: unknown, i: number) => param(p, [...oa, "parameters", String(i)]));
      if (isObj(op.requestBody)) media(op.requestBody.content, [...oa, "requestBody", "content"]);
      if (isObj(op.responses)) for (const [code, r] of Object.entries(op.responses)) response(r, [...oa, "responses", code]);
    }
  };
  if (isObj(doc.paths)) for (const [p, it] of Object.entries(doc.paths)) item(it, ["paths", p]);
  if (isObj(doc.webhooks)) for (const [p, it] of Object.entries(doc.webhooks)) item(it, ["webhooks", p]);
  if (version === "2.0") {
    if (isObj(doc.definitions)) for (const [k, v] of Object.entries(doc.definitions)) sub(v, ["definitions", k], 0);
    if (isObj(doc.parameters)) for (const [k, v] of Object.entries(doc.parameters)) param(v, ["parameters", k]);
    if (isObj(doc.responses)) for (const [k, v] of Object.entries(doc.responses)) response(v, ["responses", k]);
  } else if (isObj(doc.components)) {
    const c = doc.components;
    if (isObj(c.schemas)) for (const [k, v] of Object.entries(c.schemas)) sub(v, ["components", "schemas", k], 0);
    if (isObj(c.parameters)) for (const [k, v] of Object.entries(c.parameters)) param(v, ["components", "parameters", k]);
    if (isObj(c.headers)) for (const [k, v] of Object.entries(c.headers)) param(v, ["components", "headers", k]);
    if (isObj(c.responses)) for (const [k, v] of Object.entries(c.responses)) response(v, ["components", "responses", k]);
    if (isObj(c.requestBodies))
      for (const [k, v] of Object.entries(c.requestBodies)) if (isObj(v)) media(v.content, ["components", "requestBodies", k, "content"]);
  }
}

// ---------------------------------------------------------------- validator

export function validateSpec(doc: Obj, version: OasVersion): Issue[] {
  const issues: Issue[] = [];
  const add = (severity: Severity, rule: string, pointer: string, message: string) => issues.push({ severity, rule, pointer, message });
  const v2 = version === "2.0";

  // root
  if (!isObj(doc.info)) add("error", "info-required", "/info", "The required `info` object is missing.");
  else {
    if (typeof doc.info.title !== "string" || !doc.info.title) add("error", "info-title", "/info/title", "`info.title` is required.");
    if (typeof doc.info.version !== "string" || !doc.info.version)
      add("error", "info-version", "/info/version", "`info.version` is required and must be a string.");
  }
  if (v2) {
    if (!isObj(doc.paths)) add("error", "paths-required", "/paths", "The required `paths` object is missing.");
    if (doc.host !== undefined && (typeof doc.host !== "string" || /[/:]\/\//.test(doc.host) || doc.host.includes("/")))
      add("error", "host-format", "/host", "`host` must be a host name (optionally with port) without scheme or path.");
    if (doc.basePath !== undefined && !(typeof doc.basePath === "string" && doc.basePath.startsWith("/")))
      add("error", "basepath-format", "/basePath", "`basePath` must start with `/`.");
    if (Array.isArray(doc.schemes))
      for (const [i, s] of doc.schemes.entries())
        if (!["http", "https", "ws", "wss"].includes(s)) add("error", "scheme-value", ptr("schemes", i), `Unknown scheme "${String(s)}".`);
  } else {
    if (version === "3.0" && !isObj(doc.paths)) add("error", "paths-required", "/paths", "The required `paths` object is missing.");
    if (version === "3.1" && !isObj(doc.paths) && !isObj(doc.webhooks) && !isObj(doc.components))
      add("error", "paths-required", "/paths", "OpenAPI 3.1 needs at least one of `paths`, `components` or `webhooks`.");
    if (Array.isArray(doc.servers))
      for (const [i, s] of doc.servers.entries()) {
        if (!isObj(s) || typeof s.url !== "string" || !s.url) {
          add("error", "server-url", ptr("servers", i), "A server needs a `url`.");
          continue;
        }
        for (const name of templateParams(s.url))
          if (!isObj(s.variables) || !isObj(s.variables[name]))
            add("error", "server-variable", ptr("servers", i, "url"), `Server variable {${name}} is not declared in \`variables\`.`);
        if (isObj(s.variables))
          for (const [vn, vv] of Object.entries<any>(s.variables))
            if (!isObj(vv) || vv.default === undefined)
              add("error", "server-variable-default", ptr("servers", i, "variables", vn), "A server variable needs a `default`.");
      }
  }

  // schemes of security
  const secDefs: Obj = v2
    ? isObj(doc.securityDefinitions)
      ? doc.securityDefinitions
      : {}
    : isObj(doc.components?.securitySchemes)
      ? doc.components.securitySchemes
      : {};
  for (const [name, d] of Object.entries<any>(secDefs)) {
    const at = v2 ? ptr("securityDefinitions", name) : ptr("components", "securitySchemes", name);
    if (!isObj(d)) continue;
    if (typeof d.$ref === "string") continue;
    const types = v2
      ? ["basic", "apiKey", "oauth2"]
      : version === "3.1"
        ? ["apiKey", "http", "oauth2", "openIdConnect", "mutualTLS"]
        : ["apiKey", "http", "oauth2", "openIdConnect"];
    if (!types.includes(d.type)) add("error", "security-scheme-type", at + "/type", `Unknown security scheme type "${String(d.type)}".`);
    else if (d.type === "apiKey") {
      if (typeof d.name !== "string") add("error", "security-scheme-apikey", at, "apiKey needs `name`.");
      if (!(v2 ? ["query", "header"] : ["query", "header", "cookie"]).includes(d.in))
        add("error", "security-scheme-apikey", at, "apiKey `in` must be query, header" + (v2 ? "" : " or cookie") + ".");
    } else if (d.type === "http" && typeof d.scheme !== "string")
      add("error", "security-scheme-http", at, "http scheme needs `scheme` (basic, bearer, ...).");
    else if (d.type === "oauth2") {
      if (v2 ? !["implicit", "password", "application", "accessCode"].includes(d.flow) : !isObj(d.flows))
        add("error", "security-scheme-oauth2", at, v2 ? "oauth2 needs a valid `flow`." : "oauth2 needs `flows`.");
    } else if (d.type === "openIdConnect" && typeof d.openIdConnectUrl !== "string")
      add("error", "security-scheme-oidc", at, "openIdConnect needs `openIdConnectUrl`.");
  }
  const checkSecurity = (list: unknown, at: string) => {
    if (list === undefined) return;
    if (!Array.isArray(list)) return add("error", "security-shape", at, "`security` must be an array.");
    list.forEach((req, i) => {
      if (!isObj(req)) return add("error", "security-shape", `${at}/${i}`, "A security requirement must be an object.");
      for (const name of Object.keys(req))
        if (!own(secDefs, name))
          add("error", "security-scheme-undefined", `${at}/${i}/${name}`, `Security scheme "${name}" is not defined.`);
    });
  };
  checkSecurity(doc.security, "/security");

  // tags
  const declaredTags = new Set<string>();
  if (Array.isArray(doc.tags))
    for (const [i, t] of doc.tags.entries()) {
      if (!isObj(t) || typeof t.name !== "string") add("error", "tag-name", ptr("tags", i), "A tag needs a `name`.");
      else if (declaredTags.has(t.name)) add("warning", "tag-duplicate", ptr("tags", i), `Tag "${t.name}" is declared twice.`);
      else declaredTags.add(t.name);
    }

  // paths
  const ids = new Map<string, string>();
  const normalized = new Map<string, string>();
  if (isObj(doc.paths))
    for (const [path, rawItem] of Object.entries<any>(doc.paths)) {
      if (isExt(path)) continue;
      const at = ptr("paths", path);
      if (!path.startsWith("/")) add("error", "path-leading-slash", at, `Path "${path}" must start with "/".`);
      if ((path.match(/\{/g) ?? []).length !== (path.match(/\}/g) ?? []).length)
        add("error", "path-braces", at, "Unbalanced braces in the path template.");
      if (path.includes("?")) add("error", "path-query", at, "Paths must not contain a query string; declare query parameters instead.");
      const norm = path.replace(/\{[^}]*\}/g, "{}");
      if (normalized.has(norm) && normalized.get(norm) !== path)
        add(
          "error",
          "path-duplicate-template",
          at,
          `Path is equivalent to "${normalized.get(norm)}" (same template, different parameter names).`,
        );
      else normalized.set(norm, path);
      if (!isObj(rawItem)) {
        add("error", "path-item-shape", at, "A path item must be an object.");
        continue;
      }
      if (typeof rawItem.$ref === "string") continue;
      const item: Obj = rawItem;
      const pathParams = new Set<string>();
      const checkParamList = (list: unknown, base: string, isOp: boolean): Obj[] => {
        const resolved: Obj[] = [];
        if (list === undefined) return resolved;
        if (!Array.isArray(list)) {
          add("error", "parameters-shape", base, "`parameters` must be an array.");
          return resolved;
        }
        const seen = new Set<string>();
        list.forEach((raw, i) => {
          const pat = `${base}/${i}`;
          const p = isObj(raw) && typeof raw.$ref === "string" ? resolveLocal(doc, raw.$ref) : raw;
          if (!isObj(p)) return;
          resolved.push(p);
          if (typeof p.name !== "string" || !p.name) add("error", "parameter-name", pat, "A parameter needs a `name`.");
          const inList = v2 ? PARAM_IN_2 : PARAM_IN_3;
          if (!inList.includes(p.in)) add("error", "parameter-in", pat + "/in", `\`in\` must be one of ${inList.join(", ")}.`);
          const key = `${String(p.in)}:${String(p.name)}`;
          if (seen.has(key)) add("error", "parameter-duplicate", pat, `Parameter "${String(p.name)}" (${String(p.in)}) is declared twice.`);
          seen.add(key);
          if (p.in === "path" && p.required !== true)
            add("error", "path-parameter-required", pat, `Path parameter "${String(p.name)}" must have required: true.`);
          if (v2) {
            if (p.in === "body" && !isObj(p.schema)) add("error", "parameter-body-schema", pat, "A body parameter needs `schema`.");
            if (p.in !== "body" && typeof p.type !== "string") add("error", "parameter-type", pat, "A non-body parameter needs `type`.");
            if (p.type === "array" && !isObj(p.items)) add("error", "parameter-items", pat, "An array parameter needs `items`.");
            if (p.in !== "body" && p.type === "file" && p.in !== "formData")
              add("error", "parameter-file", pat, "type `file` is only valid for formData parameters.");
          } else {
            const hasSchema = isObj(p.schema);
            const hasContent = isObj(p.content);
            if (hasSchema === hasContent)
              add("error", "parameter-schema-or-content", pat, "A parameter needs exactly one of `schema` or `content`.");
          }
          if (p.in === "path" && typeof p.name === "string") (isOp ? pathParams : pathParams).add(p.name);
        });
        return resolved;
      };
      const itemParams = checkParamList(item.parameters, at + "/parameters", false);
      for (const method of Object.keys(item)) {
        if (method === "parameters" || method === "summary" || method === "description" || method === "servers" || isExt(method)) continue;
        if (!(HTTP_METHODS as readonly string[]).includes(method))
          add("warning", "path-item-field", `${at}/${method}`, `"${method}" is not an HTTP method.`);
      }
      for (const method of HTTP_METHODS) {
        const op = item[method];
        if (op === undefined) continue;
        const oat = `${at}/${method}`;
        if (!isObj(op)) {
          add("error", "operation-shape", oat, "An operation must be an object.");
          continue;
        }
        if (op.operationId !== undefined) {
          if (typeof op.operationId !== "string" || !op.operationId)
            add("error", "operation-id-type", oat + "/operationId", "operationId must be a non-empty string.");
          else if (ids.has(op.operationId))
            add(
              "error",
              "operation-id-unique",
              oat + "/operationId",
              `operationId "${op.operationId}" is already used at ${ids.get(op.operationId)}.`,
            );
          else ids.set(op.operationId, oat);
        }
        if (Array.isArray(op.tags))
          for (const [i, t] of op.tags.entries())
            if (declaredTags.size && !declaredTags.has(t))
              add("info", "tag-undeclared", `${oat}/tags/${i}`, `Tag "${String(t)}" is not declared in the top-level tags.`);
        const own2 = checkParamList(op.parameters, oat + "/parameters", true);
        const all = new Map<string, Obj>();
        for (const p of [...itemParams, ...own2]) all.set(`${String(p.in)}:${String(p.name)}`, p);
        const declaredPath = new Set([...all.values()].filter((p) => p.in === "path").map((p) => String(p.name)));
        for (const name of templateParams(path))
          if (!declaredPath.has(name))
            add("error", "path-parameter-undeclared", oat, `Path parameter {${name}} is used in "${path}" but not declared.`);
        for (const name of declaredPath)
          if (!templateParams(path).includes(name))
            add("error", "path-parameter-unused", oat, `Path parameter "${name}" is declared but does not appear in "${path}".`);
        if (v2) {
          const bodies = [...all.values()].filter((p) => p.in === "body").length;
          const forms = [...all.values()].some((p) => p.in === "formData");
          if (bodies > 1) add("error", "body-parameter-multiple", oat, "Only one body parameter is allowed.");
          if (bodies && forms) add("error", "body-and-form", oat, "body and formData parameters cannot be mixed.");
        } else if (op.requestBody !== undefined) {
          const rb =
            isObj(op.requestBody) && typeof op.requestBody.$ref === "string" ? resolveLocal(doc, op.requestBody.$ref) : op.requestBody;
          if (!isObj(rb) || !isObj(rb.content))
            add("error", "request-body-content", oat + "/requestBody", "A request body needs `content`.");
          if (["get", "head", "trace"].includes(method))
            add(
              "warning",
              "request-body-method",
              oat + "/requestBody",
              `A request body on ${method.toUpperCase()} has no defined semantics.`,
            );
        }
        // responses
        if (!isObj(op.responses) || !Object.keys(op.responses).length)
          add("error", "responses-required", oat + "/responses", "An operation needs at least one response.");
        else
          for (const [code, r] of Object.entries<any>(op.responses)) {
            if (isExt(code)) continue;
            const rat = `${oat}/responses/${code}`;
            if (!CODE_RE.test(code))
              add("error", "response-code", rat, `"${code}" is not a valid response code (1xx-5xx, 1XX-5XX or default).`);
            if (isObj(r) && typeof r.$ref !== "string" && typeof r.description !== "string")
              add("error", "response-description", rat, "A response needs a `description`.");
          }
        checkSecurity(op.security, oat + "/security");
      }
    }

  // refs
  for (const { ref, at } of collectRefs(doc)) {
    if (!ref.startsWith("#")) add("info", "external-ref", at + "/$ref", `External reference "${ref}" is not fetched or verified.`);
    else if (resolveLocal(doc, ref) === undefined) add("error", "ref-target-missing", at + "/$ref", `Reference "${ref}" does not resolve.`);
  }

  // component names
  if (!v2 && isObj(doc.components))
    for (const [kind, m] of Object.entries<any>(doc.components))
      if (isObj(m) && !isExt(kind))
        for (const name of Object.keys(m))
          if (!NAME_RE.test(name))
            add("error", "component-name", ptr("components", kind, name), `Component name "${name}" must match ${NAME_RE}.`);

  // schemas
  const okTypes = version === "3.1" ? TYPES_31 : TYPES_30;
  visitSchemas(doc, version, (s, at) => {
    if (typeof s.$ref === "string") return;
    if (own(s, "type")) {
      const ts = Array.isArray(s.type) ? s.type : [s.type];
      if (Array.isArray(s.type) && version !== "3.1")
        add("error", "schema-type-array", at + "/type", "Type arrays need OpenAPI 3.1; use `nullable` in 3.0.");
      for (const t of ts)
        if (!(okTypes.includes(t) || (v2 && t === "file")))
          add("error", "schema-type", at + "/type", `Invalid schema type "${String(t)}".`);
    }
    if (version === "3.0" && s.type === "array" && s.items === undefined)
      add("error", "schema-array-items", at, "An array schema needs `items`.");
    if (version === "3.1" && own(s, "nullable"))
      add("warning", "schema-nullable-31", at + "/nullable", '`nullable` was removed in 3.1: use type: [T, "null"].');
    if (version === "3.1" && typeof s.exclusiveMinimum === "boolean")
      add("error", "schema-exclusive-31", at + "/exclusiveMinimum", "In 3.1 exclusiveMinimum is a number.");
    if (version !== "3.1" && typeof s.exclusiveMinimum === "number")
      add("error", "schema-exclusive-30", at + "/exclusiveMinimum", "In 3.0 and 2.0 exclusiveMinimum is a boolean.");
    if (version !== "3.1" && typeof s.exclusiveMaximum === "number")
      add("error", "schema-exclusive-30", at + "/exclusiveMaximum", "In 3.0 and 2.0 exclusiveMaximum is a boolean.");
    if (s.enum !== undefined && (!Array.isArray(s.enum) || !s.enum.length))
      add("error", "schema-enum", at + "/enum", "`enum` must be a non-empty array.");
    if (Array.isArray(s.required) && isObj(s.properties) && !Array.isArray(s.allOf) && s.additionalProperties === undefined)
      for (const r of s.required)
        if (!own(s.properties, r))
          add("warning", "schema-required-property", at + "/required", `Required property "${String(r)}" is not defined in properties.`);
    if (typeof s.minimum === "number" && typeof s.maximum === "number" && s.minimum > s.maximum)
      add("error", "schema-range", at, "minimum is greater than maximum.");
    if (typeof s.minLength === "number" && typeof s.maxLength === "number" && s.minLength > s.maxLength)
      add("error", "schema-range", at, "minLength is greater than maxLength.");
    if (typeof s.minItems === "number" && typeof s.maxItems === "number" && s.minItems > s.maxItems)
      add("error", "schema-range", at, "minItems is greater than maxItems.");
    if (typeof s.pattern === "string") {
      try {
        new RegExp(s.pattern, "u");
      } catch {
        add("warning", "schema-pattern", at + "/pattern", "The pattern is not a valid ECMA-262 regular expression.");
      }
    }
    if (own(s, "default") && typeof s.type === "string" && s.default !== null) {
      const dt = Array.isArray(s.default)
        ? "array"
        : typeof s.default === "number"
          ? Number.isInteger(s.default)
            ? "integer"
            : "number"
          : typeof s.default;
      const ok = dt === s.type || (s.type === "number" && dt === "integer");
      if (!ok) add("warning", "schema-default-type", at + "/default", `The default (${dt}) does not match type ${s.type}.`);
    }
    if (isObj(s.discriminator) && typeof s.discriminator.propertyName !== "string")
      add("error", "schema-discriminator", at + "/discriminator", "A discriminator needs `propertyName`.");
  });

  return issues;
}

// ---------------------------------------------------------------- linter

export interface LintRule {
  id: string;
  severity: Severity;
  description: string;
  strictOnly?: boolean;
  check: (ctx: LintCtx) => Issue[];
}
export interface LintCtx {
  doc: Obj;
  version: OasVersion;
  ops: ReturnType<typeof operations>;
  secured: boolean;
}

const mk = (severity: Severity, rule: string, pointer: string, message: string): Issue => ({ severity, rule, pointer, message });
const isCamel = (s: string): boolean => /^[a-z][a-zA-Z0-9]*$/.test(s);
const isKebabSeg = (s: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) || /^\{.+\}$/.test(s) || /^v\d+(\.\d+)?$/.test(s);

export const LINT_RULES: LintRule[] = [
  {
    id: "info-description",
    severity: "warning",
    description: "info.description should explain the API.",
    check: ({ doc }) =>
      isObj(doc.info) && !doc.info.description
        ? [mk("warning", "info-description", "/info/description", "info.description is missing.")]
        : [],
  },
  {
    id: "info-contact",
    severity: "info",
    description: "info.contact helps consumers reach the owners.",
    strictOnly: true,
    check: ({ doc }) =>
      isObj(doc.info) && !isObj(doc.info.contact) ? [mk("info", "info-contact", "/info/contact", "info.contact is missing.")] : [],
  },
  {
    id: "info-license",
    severity: "info",
    description: "info.license states the terms of use.",
    strictOnly: true,
    check: ({ doc }) =>
      isObj(doc.info) && !isObj(doc.info.license) ? [mk("info", "info-license", "/info/license", "info.license is missing.")] : [],
  },
  {
    id: "servers-https",
    severity: "warning",
    description: "Servers should use https.",
    check: ({ doc, version }) => {
      const urls: [string, string][] = [];
      if (version !== "2.0" && Array.isArray(doc.servers))
        doc.servers.forEach((s: any, i: number) => isObj(s) && typeof s.url === "string" && urls.push([s.url, ptr("servers", i, "url")]));
      if (version === "2.0" && Array.isArray(doc.schemes) && doc.schemes.includes("http"))
        return [mk("warning", "servers-https", "/schemes", "http is listed in schemes: serve the API over https only.")];
      return urls
        .filter(([u]) => /^http:\/\/(?!localhost|127\.|\[::1\])/i.test(u))
        .map(([u, p]) => mk("warning", "servers-https", p, `Server "${u}" uses plain http.`));
    },
  },
  {
    id: "operation-operationId",
    severity: "warning",
    description: "Every operation needs a unique operationId (used by code generators).",
    check: ({ ops }) =>
      ops
        .filter((o) => !o.op.operationId)
        .map((o) => mk("warning", "operation-operationId", o.pointer, `${o.method.toUpperCase()} ${o.path} has no operationId.`)),
  },
  {
    id: "operation-operationId-camel",
    severity: "info",
    description: "operationId should be camelCase.",
    check: ({ ops }) =>
      ops
        .filter((o) => typeof o.op.operationId === "string" && !isCamel(o.op.operationId))
        .map((o) =>
          mk(
            "info",
            "operation-operationId-camel",
            o.pointer + "/operationId",
            `operationId "${o.op.operationId}" is not camelCase (suggest "${camel(o.op.operationId)}").`,
          ),
        ),
  },
  {
    id: "operation-tags",
    severity: "warning",
    description: "Operations should have at least one tag.",
    check: ({ ops }) =>
      ops
        .filter((o) => !Array.isArray(o.op.tags) || !o.op.tags.length)
        .map((o) => mk("warning", "operation-tags", o.pointer + "/tags", `${o.method.toUpperCase()} ${o.path} has no tags.`)),
  },
  {
    id: "operation-summary",
    severity: "warning",
    description: "Operations need a summary or a description.",
    check: ({ ops }) =>
      ops
        .filter((o) => !o.op.summary && !o.op.description)
        .map((o) =>
          mk("warning", "operation-summary", o.pointer, `${o.method.toUpperCase()} ${o.path} has neither summary nor description.`),
        ),
  },
  {
    id: "operation-success-response",
    severity: "error",
    description: "Every operation needs a 2xx (or 3xx) response.",
    check: ({ ops }) =>
      ops
        .filter((o) => isObj(o.op.responses) && !Object.keys(o.op.responses).some((c) => /^[23]/.test(c) || c === "default"))
        .map((o) =>
          mk(
            "error",
            "operation-success-response",
            o.pointer + "/responses",
            `${o.method.toUpperCase()} ${o.path} defines no success response.`,
          ),
        ),
  },
  {
    id: "operation-error-response",
    severity: "info",
    description: "Document at least one 4xx or default error response.",
    check: ({ ops }) =>
      ops
        .filter((o) => isObj(o.op.responses) && !Object.keys(o.op.responses).some((c) => /^4|^5|default/.test(c)))
        .map((o) =>
          mk(
            "info",
            "operation-error-response",
            o.pointer + "/responses",
            `${o.method.toUpperCase()} ${o.path} documents no error response.`,
          ),
        ),
  },
  {
    id: "error-response-schema",
    severity: "info",
    description: "4xx/5xx responses should describe the error body.",
    strictOnly: true,
    check: ({ ops, version }) => {
      const out: Issue[] = [];
      for (const o of ops)
        if (isObj(o.op.responses))
          for (const [c, r] of Object.entries<any>(o.op.responses))
            if (
              /^[45]/.test(c) &&
              isObj(r) &&
              !r.$ref &&
              !(version === "2.0" ? r.schema : isObj(r.content) && Object.keys(r.content).length)
            )
              out.push(
                mk(
                  "info",
                  "error-response-schema",
                  `${o.pointer}/responses/${c}`,
                  `Response ${c} of ${o.method.toUpperCase()} ${o.path} has no body schema.`,
                ),
              );
      return out;
    },
  },
  {
    id: "get-no-request-body",
    severity: "error",
    description: "GET, HEAD and DELETE operations must not define a request body.",
    check: ({ ops, version }) =>
      ops
        .filter(
          (o) =>
            ["get", "head"].includes(o.method) &&
            (version === "2.0" ? o.parameters.some((p) => p.in === "body") : o.op.requestBody !== undefined),
        )
        .map((o) => mk("error", "get-no-request-body", o.pointer, `${o.method.toUpperCase()} ${o.path} defines a request body.`)),
  },
  {
    id: "path-kebab-case",
    severity: "info",
    description: "Path segments should be lower-case kebab-case.",
    check: ({ doc }) =>
      Object.keys(isObj(doc.paths) ? doc.paths : {})
        .filter((p) => p.startsWith("/") && !p.split("/").filter(Boolean).every(isKebabSeg))
        .map((p) =>
          mk(
            "info",
            "path-kebab-case",
            ptr("paths", p),
            `Path "${p}" is not kebab-case (suggest "${p
              .split("/")
              .map((s) => (s.startsWith("{") ? s : kebab(s) || s))
              .join("/")}").`,
          ),
        ),
  },
  {
    id: "path-trailing-slash",
    severity: "warning",
    description: "Paths must not end with a slash.",
    check: ({ doc }) =>
      Object.keys(isObj(doc.paths) ? doc.paths : {})
        .filter((p) => p.length > 1 && p.endsWith("/"))
        .map((p) => mk("warning", "path-trailing-slash", ptr("paths", p), `Path "${p}" ends with "/".`)),
  },
  {
    id: "path-no-verbs",
    severity: "info",
    description: "Paths should name resources, not actions.",
    strictOnly: true,
    check: ({ doc }) =>
      Object.keys(isObj(doc.paths) ? doc.paths : {})
        .filter(
          (p) =>
            /\/(get|create|update|delete|remove|fetch|add)[A-Z-]/i.test(p) &&
            /\/(get|create|update|delete|remove|fetch|add)(?=[A-Z-])/.test(p),
        )
        .map((p) => mk("info", "path-no-verbs", ptr("paths", p), `Path "${p}" contains a verb.`)),
  },
  {
    id: "parameter-description",
    severity: "info",
    description: "Parameters should have a description.",
    check: ({ ops }) =>
      ops.flatMap((o) =>
        o.parameters
          .filter((p) => !p.description && !p.__ref)
          .map((p) =>
            mk(
              "info",
              "parameter-description",
              o.pointer + "/parameters",
              `Parameter "${String(p.name)}" of ${o.method.toUpperCase()} ${o.path} has no description.`,
            ),
          ),
      ),
  },
  {
    id: "parameter-name-case",
    severity: "info",
    description: "Query parameter names should use one naming style.",
    strictOnly: true,
    check: ({ ops }) => {
      const names = new Set(ops.flatMap((o) => o.parameters.filter((p) => p.in === "query").map((p) => String(p.name))));
      const styles = new Set(
        [...names]
          .map((n) => (n.includes("_") ? "snake" : n.includes("-") ? "kebab" : /[A-Z]/.test(n) ? "camel" : "plain"))
          .filter((s) => s !== "plain"),
      );
      return styles.size > 1
        ? [mk("info", "parameter-name-case", "/paths", `Query parameters mix naming styles: ${[...styles].join(", ")}.`)]
        : [];
    },
  },
  {
    id: "schema-description",
    severity: "info",
    description: "Component schemas should have a description or title.",
    strictOnly: true,
    check: ({ doc, version }) => {
      const m = version === "2.0" ? doc.definitions : doc.components?.schemas;
      return isObj(m)
        ? Object.entries<any>(m)
            .filter(([, s]) => isObj(s) && !s.description && !s.title && !s.$ref)
            .map(([k]) =>
              mk(
                "info",
                "schema-description",
                version === "2.0" ? ptr("definitions", k) : ptr("components", "schemas", k),
                `Schema "${k}" has no description.`,
              ),
            )
        : [];
    },
  },
  {
    id: "schema-example",
    severity: "info",
    description: "Properties should carry an example for generated docs and mocks.",
    strictOnly: true,
    check: ({ doc, version }) => {
      const out: Issue[] = [];
      const m = version === "2.0" ? doc.definitions : doc.components?.schemas;
      if (isObj(m))
        for (const [k, s] of Object.entries<any>(m))
          if (isObj(s) && isObj(s.properties)) {
            const missing = Object.entries<any>(s.properties)
              .filter(
                ([, p]) =>
                  isObj(p) &&
                  !p.$ref &&
                  p.example === undefined &&
                  p.examples === undefined &&
                  !p.enum &&
                  p.type !== "object" &&
                  p.type !== "array",
              )
              .map(([n]) => n);
            if (missing.length)
              out.push(
                mk(
                  "info",
                  "schema-example",
                  version === "2.0" ? ptr("definitions", k) : ptr("components", "schemas", k),
                  `Properties without example: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ", ..." : ""}.`,
                ),
              );
          }
      return out;
    },
  },
  {
    id: "security-defined",
    severity: "warning",
    description: "Declare a security scheme and apply it globally or per operation.",
    check: ({ secured, ops }) =>
      !secured && ops.length
        ? [
            mk(
              "warning",
              "security-defined",
              "/security",
              "No security is applied to any operation (add `security` and a security scheme, or an empty `security: []` per public operation).",
            ),
          ]
        : [],
  },
  {
    id: "security-http-basic",
    severity: "warning",
    description: "HTTP basic authentication sends credentials on every request.",
    check: ({ doc, version }) => {
      const defs = version === "2.0" ? doc.securityDefinitions : doc.components?.securitySchemes;
      return isObj(defs)
        ? Object.entries<any>(defs)
            .filter(([, d]) => isObj(d) && (d.type === "basic" || (d.type === "http" && String(d.scheme).toLowerCase() === "basic")))
            .map(([k]) =>
              mk(
                "warning",
                "security-http-basic",
                version === "2.0" ? ptr("securityDefinitions", k) : ptr("components", "securitySchemes", k),
                `Scheme "${k}" uses HTTP basic authentication.`,
              ),
            )
        : [];
    },
  },
  {
    id: "security-apikey-in-query",
    severity: "warning",
    description: "API keys in the query string end up in logs and history.",
    check: ({ doc, version }) => {
      const defs = version === "2.0" ? doc.securityDefinitions : doc.components?.securitySchemes;
      return isObj(defs)
        ? Object.entries<any>(defs)
            .filter(([, d]) => isObj(d) && d.type === "apiKey" && d.in === "query")
            .map(([k]) =>
              mk(
                "warning",
                "security-apikey-in-query",
                version === "2.0" ? ptr("securityDefinitions", k) : ptr("components", "securitySchemes", k),
                `Scheme "${k}" sends the API key in the query string.`,
              ),
            )
        : [];
    },
  },
  {
    id: "tag-description",
    severity: "info",
    description: "Tags should be declared with a description.",
    strictOnly: true,
    check: ({ doc, ops }) => {
      const declared = new Map<string, Obj>(
        (Array.isArray(doc.tags) ? doc.tags : []).filter((t: any) => isObj(t) && typeof t.name === "string").map((t: Obj) => [t.name, t]),
      );
      const used = new Set(ops.flatMap((o) => (Array.isArray(o.op.tags) ? o.op.tags : [])));
      const out: Issue[] = [];
      for (const t of used)
        if (!declared.has(t)) out.push(mk("info", "tag-declared", "/tags", `Tag "${String(t)}" is used but not declared.`));
      for (const [n, t] of declared) if (!t.description) out.push(mk("info", "tag-description", "/tags", `Tag "${n}" has no description.`));
      return out;
    },
  },
  {
    id: "unused-component",
    severity: "warning",
    description: "Components that nothing references are dead weight.",
    check: ({ doc, version }) => {
      const used = new Set(collectRefs(doc).map((r) => r.ref));
      const out: Issue[] = [];
      const kinds: [string, string, unknown][] =
        version === "2.0"
          ? [
              ["definitions", "#/definitions/", doc.definitions],
              ["parameters", "#/parameters/", doc.parameters],
              ["responses", "#/responses/", doc.responses],
            ]
          : ["schemas", "parameters", "responses", "requestBodies", "headers", "examples"].map(
              (k) => [k, `#/components/${k}/`, doc.components?.[k]] as [string, string, unknown],
            );
      for (const [kind, prefix, m] of kinds)
        if (isObj(m))
          for (const k of Object.keys(m))
            if (![...used].some((u) => u === prefix + k || u.startsWith(prefix + k + "/")))
              out.push(
                mk(
                  "warning",
                  "unused-component",
                  version === "2.0" ? ptr(kind, k) : ptr("components", kind, k),
                  `${kind} "${k}" is never referenced.`,
                ),
              );
      return out;
    },
  },
  {
    id: "response-json-content",
    severity: "info",
    description: "Successful responses with a body should offer application/json.",
    strictOnly: true,
    check: ({ ops, version }) =>
      version === "2.0"
        ? []
        : ops.flatMap((o) =>
            isObj(o.op.responses)
              ? Object.entries<any>(o.op.responses)
                  .filter(
                    ([c, r]) =>
                      /^2/.test(c) &&
                      isObj(r) &&
                      isObj(r.content) &&
                      Object.keys(r.content).length &&
                      !Object.keys(r.content).some((m) => /json/.test(m)),
                  )
                  .map(([c]) =>
                    mk(
                      "info",
                      "response-json-content",
                      `${o.pointer}/responses/${c}`,
                      `Response ${c} of ${o.method.toUpperCase()} ${o.path} has no JSON representation.`,
                    ),
                  )
              : [],
          ),
  },
  {
    id: "post-created",
    severity: "info",
    description: "POST that creates a resource should return 201.",
    strictOnly: true,
    check: ({ ops }) =>
      ops
        .filter(
          (o) =>
            o.method === "post" &&
            isObj(o.op.responses) &&
            o.op.responses["200"] &&
            !o.op.responses["201"] &&
            !o.op.responses["202"] &&
            !/\/(search|query|login|auth|token|verify|validate)/i.test(o.path),
        )
        .map((o) =>
          mk("info", "post-created", o.pointer + "/responses", `POST ${o.path} returns 200; consider 201 (created) or 202 (accepted).`),
        ),
  },
  {
    id: "deprecated-description",
    severity: "info",
    description: "Deprecated operations should say what to use instead.",
    strictOnly: true,
    check: ({ ops }) =>
      ops
        .filter((o) => o.op.deprecated === true && !/use|replac|instead|sunset/i.test(String(o.op.description ?? o.op.summary ?? "")))
        .map((o) =>
          mk("info", "deprecated-description", o.pointer, `Deprecated ${o.method.toUpperCase()} ${o.path} does not mention a replacement.`),
        ),
  },
];

export function lintSpec(doc: Obj, version: OasVersion, opts: { strict?: boolean; disable?: string[] } = {}): Issue[] {
  const ops = operations(doc);
  const globalSecured = Array.isArray(doc.security) && doc.security.length > 0;
  const secured = globalSecured || ops.some((o) => Array.isArray(o.op.security) && o.op.security.length > 0);
  const ctx: LintCtx = { doc, version, ops, secured };
  const out: Issue[] = [];
  for (const rule of LINT_RULES) {
    if (opts.disable?.includes(rule.id)) continue;
    if (rule.strictOnly && !opts.strict) continue;
    out.push(...rule.check(ctx));
  }
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || a.rule.localeCompare(b.rule));
}

// ---------------------------------------------------------------- breaking changes

export type ChangeType = "breaking" | "non-breaking" | "deprecated";
export interface Change {
  type: ChangeType;
  rule: string;
  location: string;
  message: string;
}

const typeSet = (s: Obj): Set<string> => {
  const t = new Set<string>();
  const raw = Array.isArray(s.type) ? s.type : s.type !== undefined ? [s.type] : [];
  for (const x of raw) t.add(String(x));
  if (s.nullable === true) t.add("null");
  return t;
};
const widerOrEqual = (wide: Set<string>, narrow: Set<string>): boolean =>
  [...narrow].every((t) => wide.has(t) || (t === "integer" && wide.has("number")));

export function diffSpecs(oldIn: Obj, oldVersion: OasVersion, newIn: Obj, newVersion: OasVersion): Change[] {
  const out: Change[] = [];
  const add = (type: ChangeType, rule: string, location: string, message: string) => out.push({ type, rule, location, message });
  const a = toOas3(oldIn, oldVersion).doc;
  const b = toOas3(newIn, newVersion).doc;
  const da = dereference(a).doc as Obj;
  const db = dereference(b).doc as Obj;

  const diffSchema = (o: unknown, n: unknown, dir: "request" | "response", loc: string, depth: number): void => {
    if (depth > 12 || !isObj(o) || !isObj(n)) return;
    if (typeof o.$ref === "string" || typeof n.$ref === "string") {
      if (o.$ref !== n.$ref)
        add("breaking", `${dir}-schema-ref-changed`, loc, `Circular schema reference changed from ${String(o.$ref)} to ${String(n.$ref)}.`);
      return;
    }
    const req = dir === "request";
    // type
    const ot = typeSet(o);
    const nt = typeSet(n);
    if (ot.size && nt.size && [...ot].sort().join() !== [...nt].sort().join()) {
      const ok = req ? widerOrEqual(nt, ot) : widerOrEqual(ot, nt);
      add(
        ok ? "non-breaking" : "breaking",
        `${dir}-type-changed`,
        loc,
        `Type changed from ${[...ot].join("|")} to ${[...nt].join("|")}${ok ? " (compatible widening)" : req ? " (clients may send values the server no longer accepts)" : " (clients may receive values they cannot handle)"}.`,
      );
    } else if (!ot.size && nt.size)
      add(req ? "breaking" : "non-breaking", `${dir}-type-added`, loc, `Type ${[...nt].join("|")} was added.`);
    // enum
    const oe: unknown[] | null = Array.isArray(o.enum) ? o.enum : null;
    const ne: unknown[] | null = Array.isArray(n.enum) ? n.enum : null;
    const sj = (x: unknown) => JSON.stringify(x);
    if (oe && ne) {
      const removed = oe.filter((v) => !ne.some((w) => sj(w) === sj(v)));
      const added = ne.filter((v) => !oe.some((w) => sj(w) === sj(v)));
      for (const v of removed) add(req ? "breaking" : "non-breaking", `${dir}-enum-value-removed`, loc, `Enum value ${sj(v)} was removed.`);
      for (const v of added)
        add(
          req ? "non-breaking" : "breaking",
          `${dir}-enum-value-added`,
          loc,
          `Enum value ${sj(v)} was added${req ? "" : " (clients with exhaustive handling can fail)"}.`,
        );
    } else if (!oe && ne) add(req ? "breaking" : "non-breaking", `${dir}-enum-added`, loc, "An enum restriction was added.");
    else if (oe && !ne) add(req ? "non-breaking" : "breaking", `${dir}-enum-removed`, loc, "The enum restriction was removed.");
    // bounds: [key, raisingTightens]
    for (const [k, lowerBound] of [
      ["minimum", true],
      ["maximum", false],
      ["minLength", true],
      ["maxLength", false],
      ["minItems", true],
      ["maxItems", false],
      ["minProperties", true],
      ["maxProperties", false],
    ] as const) {
      const ov = o[k];
      const nv = n[k];
      if (ov === nv) continue;
      let tighter: boolean;
      if (typeof ov !== "number" && typeof nv === "number") tighter = true;
      else if (typeof ov === "number" && typeof nv !== "number") tighter = false;
      else if (typeof ov === "number" && typeof nv === "number") tighter = lowerBound ? nv > ov : nv < ov;
      else continue;
      add(
        tighter === req ? "breaking" : "non-breaking",
        `${dir}-${k}-changed`,
        loc,
        `${k} changed from ${String(ov ?? "none")} to ${String(nv ?? "none")} (${tighter ? "stricter" : "looser"}).`,
      );
    }
    if (o.pattern !== n.pattern) {
      const ok = req ? n.pattern === undefined : o.pattern === undefined;
      add(
        ok ? "non-breaking" : "breaking",
        `${dir}-pattern-changed`,
        loc,
        `pattern changed from ${String(o.pattern ?? "none")} to ${String(n.pattern ?? "none")}.`,
      );
    }
    if (o.format !== n.format)
      add(
        req || o.format !== undefined ? "breaking" : "non-breaking",
        `${dir}-format-changed`,
        loc,
        `format changed from ${String(o.format ?? "none")} to ${String(n.format ?? "none")}.`,
      );
    if (o.deprecated !== true && n.deprecated === true) add("deprecated", `${dir}-schema-deprecated`, loc, "Marked deprecated.");
    // object
    const op = isObj(o.properties) ? o.properties : {};
    const np = isObj(n.properties) ? n.properties : {};
    const oreq: string[] = Array.isArray(o.required) ? o.required : [];
    const nreq: string[] = Array.isArray(n.required) ? n.required : [];
    for (const k of Object.keys(op)) {
      const pl = `${loc}/properties/${k}`;
      if (!own(np, k)) add("breaking", `${dir}-property-removed`, pl, `Property "${k}" was removed.`);
      else diffSchema(op[k], np[k], dir, pl, depth + 1);
    }
    for (const k of Object.keys(np)) {
      if (own(op, k)) continue;
      const pl = `${loc}/properties/${k}`;
      add(
        req && nreq.includes(k) ? "breaking" : "non-breaking",
        `${dir}-property-added`,
        pl,
        `Property "${k}" was added${req && nreq.includes(k) ? " as required" : ""}.`,
      );
    }
    for (const k of nreq)
      if (!oreq.includes(k) && own(op, k))
        add(req ? "breaking" : "non-breaking", `${dir}-property-now-required`, `${loc}/required`, `Property "${k}" became required.`);
    for (const k of oreq)
      if (!nreq.includes(k) && own(np, k))
        add(
          req ? "non-breaking" : "breaking",
          `${dir}-property-now-optional`,
          `${loc}/required`,
          `Property "${k}" is no longer required${req ? "" : " (clients can no longer rely on it)"}.`,
        );
    if (o.additionalProperties !== false && n.additionalProperties === false)
      add(req ? "breaking" : "non-breaking", `${dir}-additional-properties-closed`, loc, "additionalProperties was set to false.");
    if (o.additionalProperties === false && n.additionalProperties !== false)
      add(req ? "non-breaking" : "breaking", `${dir}-additional-properties-opened`, loc, "additionalProperties is no longer false.");
    if (isObj(o.items) && isObj(n.items)) diffSchema(o.items, n.items, dir, loc + "/items", depth + 1);
    for (const k of ["oneOf", "anyOf"] as const) {
      if (Array.isArray(o[k]) && Array.isArray(n[k])) {
        const os = new Set(o[k].map(sj));
        const ns = new Set(n[k].map(sj));
        const removed = [...os].filter((x) => !ns.has(x)).length;
        const added = [...ns].filter((x) => !os.has(x)).length;
        if (removed)
          add(req ? "breaking" : "non-breaking", `${dir}-${k}-removed`, loc + "/" + k, `${removed} alternative(s) removed from ${k}.`);
        if (added) add(req ? "non-breaking" : "breaking", `${dir}-${k}-added`, loc + "/" + k, `${added} alternative(s) added to ${k}.`);
      }
    }
    if (Array.isArray(o.allOf) && Array.isArray(n.allOf) && sj(o.allOf) !== sj(n.allOf))
      add("breaking", `${dir}-allOf-changed`, loc + "/allOf", "allOf composition changed.");
  };

  const diffMedia = (oc: unknown, nc: unknown, dir: "request" | "response", loc: string): void => {
    const o = isObj(oc) ? oc : {};
    const n = isObj(nc) ? nc : {};
    for (const m of Object.keys(o)) {
      if (!own(n, m))
        add(dir === "request" ? "breaking" : "breaking", `${dir}-media-type-removed`, `${loc}/${m}`, `Media type ${m} was removed.`);
      else if (isObj(o[m]) && isObj(n[m])) diffSchema(o[m].schema, n[m].schema, dir, `${loc}/${m}/schema`, 0);
    }
    for (const m of Object.keys(n))
      if (!own(o, m)) add("non-breaking", `${dir}-media-type-added`, `${loc}/${m}`, `Media type ${m} was added.`);
  };

  const normPath = (p: string) => p.replace(/\{[^}]*\}/g, "{}");
  const mapOps = (doc: Obj) => new Map(operations(doc).map((o) => [`${o.method} ${normPath(o.path)}`, o]));
  const oo = mapOps(da);
  const no = mapOps(db);
  const secOf = (doc: Obj, op: Obj): string => {
    const s = Array.isArray(op.security) ? op.security : Array.isArray(doc.security) ? doc.security : [];
    return JSON.stringify(
      s
        .map((r: Obj) =>
          Object.keys(r)
            .sort()
            .map((k) => `${k}:${(Array.isArray(r[k]) ? [...r[k]] : []).sort().join("+")}`)
            .join("&"),
        )
        .sort(),
    );
  };

  for (const [key, o] of oo) {
    const n = no.get(key);
    const label = `${o.method.toUpperCase()} ${o.path}`;
    if (!n) {
      const pathStillThere = [...no.values()].some((x) => normPath(x.path) === normPath(o.path));
      add(
        "breaking",
        pathStillThere ? "method-removed" : "endpoint-removed",
        o.pointer,
        `${pathStillThere ? "Method" : "Endpoint"} ${label} was removed.`,
      );
      continue;
    }
    const at = n.pointer;
    if (o.path !== n.path) add("non-breaking", "path-parameter-renamed", at, `Path ${o.path} renamed to ${n.path} (same template).`);
    if (o.op.operationId !== n.op.operationId && o.op.operationId !== undefined)
      add(
        "breaking",
        "operation-id-changed",
        at + "/operationId",
        `operationId changed from "${String(o.op.operationId)}" to "${String(n.op.operationId)}" (generated SDK method names change).`,
      );
    if (o.op.deprecated !== true && n.op.deprecated === true) add("deprecated", "operation-deprecated", at, `${label} is now deprecated.`);
    // parameters
    const op = new Map(o.parameters.map((p) => [`${String(p.in)}:${String(p.name)}`, p]));
    const np = new Map(n.parameters.map((p) => [`${String(p.in)}:${String(p.name)}`, p]));
    for (const [k, p] of op) {
      const q = np.get(k);
      if (!q) {
        if (p.in !== "path")
          add("breaking", "parameter-removed", at + "/parameters", `${label}: ${String(p.in)} parameter "${String(p.name)}" was removed.`);
        continue;
      }
      if (p.required !== true && q.required === true)
        add("breaking", "parameter-now-required", at + "/parameters", `${label}: parameter "${String(p.name)}" became required.`);
      if (p.required === true && q.required !== true)
        add("non-breaking", "parameter-now-optional", at + "/parameters", `${label}: parameter "${String(p.name)}" is now optional.`);
      if (p.deprecated !== true && q.deprecated === true)
        add("deprecated", "parameter-deprecated", at + "/parameters", `${label}: parameter "${String(p.name)}" is deprecated.`);
      diffSchema(p.schema, q.schema, "request", `${at}/parameters/${k}/schema`, 0);
    }
    for (const [k, q] of np)
      if (!op.has(k))
        add(
          q.required === true ? "breaking" : "non-breaking",
          q.required === true ? "required-parameter-added" : "optional-parameter-added",
          at + "/parameters",
          `${label}: ${q.required === true ? "required" : "optional"} ${String(q.in)} parameter "${String(q.name)}" was added.`,
        );
    // request body
    const orb = isObj(o.op.requestBody) ? o.op.requestBody : null;
    const nrb = isObj(n.op.requestBody) ? n.op.requestBody : null;
    if (orb && !nrb) add("non-breaking", "request-body-removed", at + "/requestBody", `${label}: the request body was removed.`);
    else if (!orb && nrb)
      add(
        nrb.required === true ? "breaking" : "non-breaking",
        "request-body-added",
        at + "/requestBody",
        `${label}: a ${nrb.required === true ? "required" : "optional"} request body was added.`,
      );
    else if (orb && nrb) {
      if (orb.required !== true && nrb.required === true)
        add("breaking", "request-body-now-required", at + "/requestBody", `${label}: the request body became required.`);
      diffMedia(orb.content, nrb.content, "request", at + "/requestBody/content");
    }
    // responses
    const or = isObj(o.op.responses) ? o.op.responses : {};
    const nr = isObj(n.op.responses) ? n.op.responses : {};
    for (const code of Object.keys(or)) {
      if (!own(nr, code)) {
        add("breaking", "response-removed", `${at}/responses/${code}`, `${label}: response ${code} was removed.`);
        continue;
      }
      const ro: Obj = isObj(or[code]) ? or[code] : {};
      const rn: Obj = isObj(nr[code]) ? nr[code] : {};
      diffMedia(ro.content, rn.content, "response", `${at}/responses/${code}/content`);
      const ho = isObj(ro.headers) ? ro.headers : {};
      const hn = isObj(rn.headers) ? rn.headers : {};
      for (const h of Object.keys(ho))
        if (!own(hn, h))
          add(
            "breaking",
            "response-header-removed",
            `${at}/responses/${code}/headers/${h}`,
            `${label}: response ${code} header "${h}" was removed.`,
          );
      for (const h of Object.keys(hn))
        if (!own(ho, h))
          add(
            "non-breaking",
            "response-header-added",
            `${at}/responses/${code}/headers/${h}`,
            `${label}: response ${code} header "${h}" was added.`,
          );
    }
    for (const code of Object.keys(nr))
      if (!own(or, code)) add("non-breaking", "response-added", `${at}/responses/${code}`, `${label}: response ${code} was added.`);
    // security
    const so = secOf(da, o.op);
    const sn = secOf(db, n.op);
    if (so !== sn) {
      const oldReqs: string[] = JSON.parse(so);
      const newReqs: string[] = JSON.parse(sn);
      if (!oldReqs.length && newReqs.length)
        add("breaking", "authentication-added", at + "/security", `${label}: authentication is now required.`);
      else if (oldReqs.length && !newReqs.length)
        add("non-breaking", "authentication-removed", at + "/security", `${label}: authentication is no longer required.`);
      else if (newReqs.every((r) => !oldReqs.includes(r)))
        add(
          "breaking",
          "authentication-changed",
          at + "/security",
          `${label}: the required authentication changed from ${oldReqs.join(" | ")} to ${newReqs.join(" | ")}.`,
        );
      else
        add(
          newReqs.some((r) => !oldReqs.includes(r)) && !oldReqs.every((r) => newReqs.includes(r)) ? "breaking" : "non-breaking",
          "authentication-alternatives-changed",
          at + "/security",
          `${label}: the accepted authentication alternatives changed.`,
        );
    }
  }
  for (const [key, n] of no)
    if (!oo.has(key)) add("non-breaking", "endpoint-added", n.pointer, `${n.method.toUpperCase()} ${n.path} was added.`);

  // security scheme definitions
  const sd = (d: Obj) => (isObj(d.components?.securitySchemes) ? d.components.securitySchemes : {});
  const sa = sd(da);
  const sb = sd(db);
  for (const k of Object.keys(sa)) {
    if (!own(sb, k))
      add("breaking", "security-scheme-removed", ptr("components", "securitySchemes", k), `Security scheme "${k}" was removed.`);
    else if (
      isObj(sa[k]) &&
      isObj(sb[k]) &&
      (sa[k].type !== sb[k].type || sa[k].scheme !== sb[k].scheme || sa[k].in !== sb[k].in || sa[k].name !== sb[k].name)
    )
      add("breaking", "security-scheme-changed", ptr("components", "securitySchemes", k), `Security scheme "${k}" changed its mechanism.`);
  }
  for (const k of Object.keys(sb))
    if (!own(sa, k))
      add("non-breaking", "security-scheme-added", ptr("components", "securitySchemes", k), `Security scheme "${k}" was added.`);
  return out;
}
