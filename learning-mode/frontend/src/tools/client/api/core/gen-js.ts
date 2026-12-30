/* API Tools: JavaScript / TypeScript templates (fetch, axios, TypeScript, Node.js, Next.js client + route, Express, NestJS). */
import {
  hasBody,
  headerParams,
  jsonLit,
  kebab,
  lit,
  queryParams,
  type ApiEndpoint,
  type FieldType,
  type GenCtx,
  type GenFile,
} from "./endpoints";
import { AUTH_ENV, ind, opDoc, planDtos, strictRoutes, type DtoDef } from "./gen-util";

const L = (s: string): string => lit(s, "js");
const KEY = (s: string): string => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(s) ? s : L(s));
const TST: Record<FieldType, string> = {
  string: "string",
  integer: "number",
  number: "number",
  boolean: "boolean",
  array: "unknown[]",
  object: "Record<string, unknown>",
  any: "unknown",
};
const tsOf = (f: { type: FieldType; itemType?: FieldType }): string =>
  f.type === "array" && f.itemType && f.itemType !== "array" ? `${TST[f.itemType]}[]` : TST[f.type];
const ptype = (t: FieldType): string => (t === "integer" || t === "number" ? "number" : t === "boolean" ? "boolean" : "string");

export function tsInterfaces(defs: DtoDef[]): string {
  return defs
    .map(
      (d) => `export interface ${d.name} {\n${d.fields.map((f) => `  ${KEY(f.name)}${f.required ? "" : "?"}: ${tsOf(f)};`).join("\n")}\n}`,
    )
    .join("\n\n");
}

const pathExpr = (e: ApiEndpoint): string =>
  e.parts.map((p) => ("lit" in p ? L(p.lit) : `encodeURIComponent(String(${p.param.ident}))`)).join(" + ") || '""';
const pairs = (ps: { name: string; ident: string }[]): string => `[${ps.map((p) => `[${L(p.name)}, ${p.ident}]`).join(", ")}]`;

/** Order of the arguments in every JS/TS client method: path params, body, query params, header params. */
function jsArgs(e: ApiEndpoint, ts: boolean, bodyType: (e: ApiEndpoint) => string): { sig: string; names: string[] } {
  const items: { n: string; t: string; opt: boolean }[] = [];
  for (const p of e.params.filter((x) => x.in === "path")) items.push({ n: p.ident, t: ptype(p.type), opt: false });
  if (hasBody(e)) items.push({ n: "body", t: bodyType(e), opt: false });
  for (const p of e.params.filter((x) => x.in !== "path")) items.push({ n: p.ident, t: ptype(p.type), opt: true });
  return { sig: items.map((i) => (ts ? `${i.n}${i.opt ? "?" : ""}: ${i.t}` : i.n)).join(", "), names: items.map((i) => i.n) };
}

const authOptsTs = (ctx: GenCtx): string =>
  ctx.auth === "bearer"
    ? "token?: string; "
    : ctx.auth === "api-key"
      ? "apiKey?: string; "
      : ctx.auth === "basic"
        ? "username?: string; password?: string; "
        : "";

function authInit(ctx: GenCtx, ts: boolean): string[] {
  const cast = ts ? "" : "";
  switch (ctx.auth) {
    case "bearer":
      return [`this.token = options.token ?? env(${L(AUTH_ENV.token)})${cast};`];
    case "api-key":
      return [`this.apiKey = options.apiKey ?? env(${L(AUTH_ENV.key)})${cast};`];
    case "basic":
      return [
        `this.username = options.username ?? env(${L(AUTH_ENV.user)});`,
        `this.password = options.password ?? env(${L(AUTH_ENV.pass)});`,
      ];
    default:
      return [];
  }
}
const authFields = (ctx: GenCtx, ts: boolean): string[] => {
  const t = ts ? ": string | undefined" : "";
  const kw = ts ? "private readonly " : "";
  if (!ts) return [];
  return ctx.auth === "bearer"
    ? [`${kw}token${t};`]
    : ctx.auth === "api-key"
      ? [`${kw}apiKey${t};`]
      : ctx.auth === "basic"
        ? [`${kw}username${t};`, `${kw}password${t};`]
        : [];
};
/** Statements that add the auth header to `headers` (a Headers instance or a plain object setter). */
function authHeader(ctx: GenCtx, set: (n: string, v: string) => string): string[] {
  switch (ctx.auth) {
    case "bearer":
      return [`if (this.token) ${set('"Authorization"', "`Bearer ${this.token}`")}`];
    case "api-key":
      return [`if (this.apiKey) ${set(L(ctx.apiKeyHeader), "this.apiKey")}`];
    case "basic":
      return [
        `if (this.username !== undefined && this.password !== undefined) ${set('"Authorization"', "`Basic ${toBase64(`${this.username}:${this.password}`)}`")}`,
      ];
    default:
      return [];
  }
}

const ENV_HELPER = (ts: boolean): string =>
  ts
    ? `const env = (name: string): string | undefined => (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name];`
    : `const env = (name) => globalThis.process?.env?.[name];`;
const B64_HELPER = (ts: boolean): string =>
  `const toBase64 = (s${ts ? ": string" : ""})${ts ? ": string" : ""} => btoa(String.fromCharCode(...new TextEncoder().encode(s)));`;

export type JsFlavor = "fetch" | "ts" | "axios" | "node" | "next";

export function jsClient(ctx: GenCtx, flavor: JsFlavor): GenFile[] {
  const ts = flavor === "ts" || flavor === "next";
  const plan = planDtos(ctx.model);
  const bodyType = (e: ApiEndpoint): string =>
    e.body?.contentType === "form" ? "Record<string, string>" : (plan.req.get(e)?.name ?? "unknown");
  const retType = (e: ApiEndpoint): string => {
    const r = plan.res.get(e);
    return r ? (r.array ? `${r.dto.name}[]` : r.dto.name) : "unknown";
  };
  const ext = ts ? "ts" : "js";
  const ctorOpts = ts ? `options: { baseUrl?: string; ${authOptsTs(ctx)}timeoutMs?: number; fetch?: typeof fetch } = {}` : "options = {}";

  if (flavor === "next") return nextClient(ctx, plan, bodyType, retType);

  const ops = ctx.model.endpoints.map((e) => {
    const { sig } = jsArgs(e, ts, bodyType);
    const init = [
      `query: ${pairs(queryParams(e))}`,
      `headers: ${pairs(headerParams(e))}`,
      ...(hasBody(e) ? [e.body?.contentType === "form" ? "form: body" : "body"] : []),
    ];
    const ret = ts ? `: Promise<${retType(e)}>` : "";
    const gen = ts ? `<${retType(e)}>` : "";
    return `  /** ${opDoc(e)} */\n  async ${e.name}(${sig})${ret} {\n    return this.request${gen}(${L(e.method)}, ${pathExpr(e)}, { ${init.join(", ")} });\n  }`;
  });

  const header = `/* Generated API client for ${L(ctx.model.title).slice(1, -1)}. Credentials are read from the ${ctx.auth === "none" ? "constructor options" : "constructor options or environment variables"}; never hard-code secrets. */`;
  const pairType = ts ? `type Pair = [string, string | number | boolean | undefined | null];\n` : "";
  const ifaces = ts && plan.defs.length ? `${tsInterfaces(plan.defs)}\n\n` : "";
  const errCls = ts
    ? `export class ApiError extends Error {\n  constructor(\n    readonly status: number,\n    readonly body: string,\n  ) {\n    super(\`HTTP \${status}\`);\n    this.name = "ApiError";\n  }\n}`
    : `export class ApiError extends Error {\n  constructor(status, body) {\n    super(\`HTTP \${status}\`);\n    this.name = "ApiError";\n    this.status = status;\n    this.body = body;\n  }\n}`;
  const T = (a: string): string => (ts ? a : "");

  let body: string;
  const axiosAuth = authHeader(ctx, (n, v) => `config.headers.set(${n}, ${v});`);
  const axiosInterceptor = axiosAuth.length
    ? `    this.http.interceptors.request.use((config) => {\n${ind(axiosAuth.join("\n"), 6)}\n      return config;\n    });`
    : "";
  if (flavor === "axios") {
    body = `import axios from "axios";

${ENV_HELPER(false)}
${ctx.auth === "basic" ? B64_HELPER(false) + "\n" : ""}const compact = (list) => Object.fromEntries(list.filter(([, v]) => v !== undefined && v !== null));

export class ${ctx.className} {
  constructor(options = {}) {
    this.http = axios.create({
      baseURL: (options.baseUrl ?? ${L(ctx.baseUrl)}).replace(/\\/+$/, ""),
      timeout: options.timeoutMs ?? 30000,
      maxContentLength: 5_000_000,
      headers: { Accept: "application/json" },
    });
${authInit(ctx, false)
  .map((l) => "    " + l)
  .join("\n")}
${axiosInterceptor}
  }

  async request(method, path, { query = [], headers = [], body, form } = {}) {
    const res = await this.http.request({
      method,
      url: path,
      params: compact(query),
      headers: compact(headers),
      data: form ? new URLSearchParams(form) : body,
    });
    return res.data;
  }

${ops.join("\n\n")}
}
`;
  } else if (flavor === "node") {
    body = `import http from "node:http";
import https from "node:https";

${ENV_HELPER(false)}
${ctx.auth === "basic" ? `const toBase64 = (s) => Buffer.from(s, "utf8").toString("base64");\n` : ""}const MAX_RESPONSE_BYTES = 5_000_000;

${errCls}

/** Zero-dependency client built on node:http / node:https. */
export class ${ctx.className} {
  constructor(options = {}) {
    this.baseUrl = (options.baseUrl ?? ${L(ctx.baseUrl)}).replace(/\\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 30000;
${authInit(ctx, false)
  .map((l) => "    " + l)
  .join("\n")}
  }

  request(method, path, { query = [], headers = [], body, form } = {}) {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of query) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    const h = new Map([["Accept", "application/json"]]);
${authHeader(ctx, (n, v) => `h.set(${n}, ${v});`)
  .map((l) => "    " + l)
  .join("\n")}
    for (const [k, v] of headers) if (v !== undefined && v !== null) h.set(k, String(v));
    let payload;
    if (form) {
      payload = new URLSearchParams(form).toString();
      h.set("Content-Type", "application/x-www-form-urlencoded");
    } else if (body !== undefined) {
      payload = JSON.stringify(body);
      h.set("Content-Type", "application/json");
    }
    if (payload !== undefined) h.set("Content-Length", String(Buffer.byteLength(payload)));
    const lib = url.protocol === "https:" ? https : http;
    return new Promise((resolve, reject) => {
      const req = lib.request(url, { method, headers: Object.fromEntries(h), timeout: this.timeoutMs }, (res) => {
        const chunks = [];
        let size = 0;
        res.on("data", (c) => {
          size += c.length;
          if (size > MAX_RESPONSE_BYTES) return req.destroy(new Error("response too large"));
          chunks.push(c);
        });
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if (res.statusCode >= 400) return reject(new ApiError(res.statusCode, text.slice(0, 2000)));
          if (!text) return resolve(null);
          try {
            resolve(JSON.parse(text));
          } catch {
            resolve(text);
          }
        });
      });
      req.on("timeout", () => req.destroy(new Error("request timed out")));
      req.on("error", reject);
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  }

${ops.join("\n\n")}
}
`;
  } else {
    body = `${ENV_HELPER(ts)}
${ctx.auth === "basic" ? B64_HELPER(ts) + "\n" : ""}${pairType}
${errCls}

${ifaces}export class ${ctx.className} {
${
  ts
    ? `  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
${authFields(ctx, ts)
  .map((l) => "  " + l)
  .join("\n")}

`
    : ""
}  constructor(${ctorOpts}) {
    this.baseUrl = (options.baseUrl ?? ${L(ctx.baseUrl)}).replace(/\\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 30000;
    this.fetchImpl = options.fetch ?? ((...args) => fetch(...args));
${authInit(ctx, ts)
  .map((l) => "    " + l)
  .join("\n")}
  }

  ${T("private ")}async request${T("<T>")}(method${T(": string")}, path${T(": string")}, init${T(`: { query?: Pair[]; headers?: Pair[]; body?: unknown; form?: Record<string, string> }`)} = {})${T(": Promise<T>")} {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of init.query ?? []) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    const headers = new Headers({ Accept: "application/json" });
${authHeader(ctx, (n, v) => `headers.set(${n}, ${v});`)
  .map((l) => "    " + l)
  .join("\n")}
    for (const [k, v] of init.headers ?? []) if (v !== undefined && v !== null) headers.set(k, String(v));
    let body${T(": BodyInit | undefined")};
    if (init.form) {
      body = new URLSearchParams(init.form);
    } else if (init.body !== undefined) {
      body = JSON.stringify(init.body);
      headers.set("Content-Type", "application/json");
    }
    const res = await this.fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(this.timeoutMs) });
    const text = await res.text();
    if (!res.ok) throw new ApiError(res.status, text.slice(0, 2000));
    if (!text) return null${T(" as T")};
    try {
      return JSON.parse(text)${T(" as T")};
    } catch {
      return text${T(" as T")};
    }
  }

${ops.join("\n\n")}
}
`;
  }
  return [{ path: `src/${kebab(ctx.className)}.${ext}`, content: `${header}\n${body}` }];
}

function nextClient(
  ctx: GenCtx,
  plan: ReturnType<typeof planDtos>,
  bodyType: (e: ApiEndpoint) => string,
  retType: (e: ApiEndpoint) => string,
): GenFile[] {
  const fns = ctx.model.endpoints.map((e) => {
    const { sig } = jsArgs(e, true, bodyType);
    const init = [
      `query: ${pairs(queryParams(e))}`,
      `headers: ${pairs(headerParams(e))}`,
      ...(hasBody(e) ? [e.body?.contentType === "form" ? "form: body" : "body"] : []),
    ];
    return `/** ${opDoc(e)} */\nexport async function ${e.name}(${sig}${sig ? ", " : ""}next?: NextFetchOptions): Promise<${retType(e)}> {\n  return apiFetch<${retType(e)}>(${L(e.method)}, ${pathExpr(e)}, { ${init.join(", ")} }, next);\n}`;
  });
  const authSet = authHeader(ctx, (n, v) => `headers.set(${n}, ${v});`).map(
    (l) =>
      "  " +
      l
        .replace("this.token", "token")
        .replace("this.apiKey", "apiKey")
        .replace(/this\.username/g, "username")
        .replace(/this\.password/g, "password"),
  );
  const authVars =
    ctx.auth === "bearer"
      ? [`const token = process.env.${AUTH_ENV.token};`]
      : ctx.auth === "api-key"
        ? [`const apiKey = process.env.${AUTH_ENV.key};`]
        : ctx.auth === "basic"
          ? [`const username = process.env.${AUTH_ENV.user};`, `const password = process.env.${AUTH_ENV.pass};`]
          : [];
  const src = `/* Generated Next.js API client. Use it from Server Components, Route Handlers and Server Actions only: the credentials come from server-side
 * environment variables (${ctx.auth === "none" ? "none needed" : ctx.auth === "basic" ? `${AUTH_ENV.user}, ${AUTH_ENV.pass}` : ctx.auth === "api-key" ? AUTH_ENV.key : AUTH_ENV.token}) and must never use the NEXT_PUBLIC_ prefix. */
import "server-only";

const BASE_URL = (process.env.API_BASE_URL ?? ${L(ctx.baseUrl)}).replace(/\\/+$/, "");
${ctx.auth === "basic" ? B64_HELPER(true) : ""}
export type NextFetchOptions = { revalidate?: number | false; tags?: string[]; cache?: RequestCache };
type Pair = [string, string | number | boolean | undefined | null];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(\`HTTP \${status}\`);
    this.name = "ApiError";
  }
}

${plan.defs.length ? tsInterfaces(plan.defs) + "\n\n" : ""}async function apiFetch<T>(
  method: string,
  path: string,
  init: { query?: Pair[]; headers?: Pair[]; body?: unknown; form?: Record<string, string> },
  next?: NextFetchOptions,
): Promise<T> {
  const url = new URL(BASE_URL + path);
  for (const [k, v] of init.query ?? []) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const headers = new Headers({ Accept: "application/json" });
${ind(authVars.join("\n"), 2)}
${authSet.join("\n")}
  for (const [k, v] of init.headers ?? []) if (v !== undefined && v !== null) headers.set(k, String(v));
  let body: BodyInit | undefined;
  if (init.form) body = new URLSearchParams(init.form);
  else if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, {
    method,
    headers,
    body,
    cache: next?.cache ?? (method === "GET" ? undefined : "no-store"),
    next: next && (next.revalidate !== undefined || next.tags) ? { revalidate: next.revalidate, tags: next.tags } : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  if (!res.ok) throw new ApiError(res.status, text.slice(0, 2000));
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as T;
  }
}

${fns.join("\n\n")}
`;
  return [{ path: "lib/api/client.ts", content: src }];
}

/* ------------------------------------------------------------------------------------------- servers */

const expressPath = (e: ApiEndpoint): string => e.parts.map((p) => ("lit" in p ? p.lit : `:${p.param.ident}`)).join("");
const nestPath = (e: ApiEndpoint): string => expressPath(e).replace(/^\//, "");

function requiredNames(e: ApiEndpoint): string[] {
  return (e.body?.fields ?? []).filter((f) => f.required).map((f) => f.name);
}

export function expressServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const guard =
    ctx.auth === "none"
      ? ""
      : `import { timingSafeEqual } from "node:crypto";

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Rejects requests without the expected credential. The secret comes from the environment, never from source code. */
function requireAuth(req, res, next) {
${
  ctx.auth === "bearer"
    ? `  const expected = process.env.${AUTH_ENV.token};
  const got = (req.get("authorization") ?? "").replace(/^Bearer\\s+/i, "");
  if (!expected || !got || !safeEqual(got, expected)) return res.status(401).json({ error: "unauthorized" });`
    : ctx.auth === "api-key"
      ? `  const expected = process.env.${AUTH_ENV.key};
  const got = req.get(${L(ctx.apiKeyHeader)});
  if (!expected || !got || !safeEqual(got, expected)) return res.status(401).json({ error: "unauthorized" });`
      : `  const expected = \`Basic \${Buffer.from(\`\${process.env.${AUTH_ENV.user} ?? ""}:\${process.env.${AUTH_ENV.pass} ?? ""}\`).toString("base64")}\`;
  const got = req.get("authorization");
  if (!process.env.${AUTH_ENV.user} || !got || !safeEqual(got, expected)) return res.status(401).json({ error: "unauthorized" });`
}
  next();
}
`;
  const routes = ctx.model.endpoints.map((e) => {
    const req = requiredNames(e);
    const status = e.status;
    const sample =
      e.response && status !== 204
        ? `res.status(${status}).json(JSON.parse(${jsonLit(e.response.example, "js")}));`
        : `res.status(${status}).end();`;
    const check =
      hasBody(e) && req.length
        ? `    const missing = JSON.parse(${jsonLit(req, "js")}).filter((k) => !Object.hasOwn(req.body ?? {}, k));\n    if (missing.length) return res.status(400).json({ error: "missing fields", fields: missing });\n`
        : "";
    return `/** ${opDoc(e)} */\nrouter.${e.method.toLowerCase()}(${L(expressPath(e))}, (req, res) => {\n${check}    // TODO: replace the fixed sample response with real logic.\n    ${sample}\n});`;
  });
  const src = `import express from "express";
${guard}
const router = express.Router();
${ctx.auth === "none" ? "" : "router.use(requireAuth);\n"}
${routes.join("\n\n")}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use(router);
app.use((err, _req, res, _next) => {
  const status = err.status && err.status < 500 ? err.status : 500;
  res.status(status).json({ error: status === 500 ? "internal error" : "bad request" });
});

const port = Number(process.env.PORT ?? 3000);
if (process.env.NODE_ENV !== "test") app.listen(port, () => console.log(\`listening on :\${port}\`));
export default app;
`;
  const pkg = `{\n  "name": ${JSON.stringify(kebab(ctx.resource) + "-api")},\n  "version": "1.0.0",\n  "type": "module",\n  "scripts": { "start": "node src/server.js" },\n  "dependencies": { "express": "^4.21.2" }\n}\n`;
  return [
    { path: "package.json", content: pkg },
    { path: "src/server.js", content: src },
  ];
}

const NEST_VALIDATOR: Record<FieldType, string> = {
  string: "IsString",
  integer: "IsInt",
  number: "IsNumber",
  boolean: "IsBoolean",
  array: "IsArray",
  object: "IsObject",
  any: "IsOptional",
};
function nestDto(d: DtoDef, used: Set<string>): string {
  const props = d.fields.map((f) => {
    const decos: string[] = [];
    if (!f.required) {
      decos.push("IsOptional");
      used.add("IsOptional");
    }
    if (f.type !== "any") {
      decos.push(NEST_VALIDATOR[f.type]);
      used.add(NEST_VALIDATOR[f.type]);
    }
    return `${decos.map((x) => `  @${x}()\n`).join("")}  ${KEY(f.name)}${f.required ? "!" : "?"}: ${tsOf(f)};`;
  });
  return `export class ${d.name} {\n${props.join("\n\n")}\n}\n`;
}

export function nestServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const plan = planDtos(ctx.model);
  const names = new Set<string>();
  const imports = new Set<string>(["Controller"]);
  const methods = ctx.model.endpoints.map((e) => {
    const dec = e.method[0] + e.method.slice(1).toLowerCase();
    imports.add(dec);
    const ps: string[] = [];
    for (const p of e.params) {
      const kind = p.in === "path" ? "Param" : p.in === "query" ? "Query" : "Headers";
      imports.add(kind);
      ps.push(`@${kind}(${L(p.name)}) ${p.ident}${p.in === "path" ? "" : "?"}: string`);
    }
    const rq = plan.req.get(e);
    if (hasBody(e)) {
      imports.add("Body");
      ps.push(`@Body() body: ${rq ? rq.name : "Record<string, unknown>"}`);
      if (rq) names.add(rq.name);
    }
    const rs = plan.res.get(e);
    if (rs) names.add(rs.dto.name);
    imports.add("HttpCode");
    const ret = rs ? (rs.array ? `${rs.dto.name}[]` : rs.dto.name) : "void";
    const body =
      e.response && e.status !== 204 && e.method !== "HEAD"
        ? `    return ${rs ? `JSON.parse(${jsonLit(e.response.example, "js")}) as ${ret}` : `JSON.parse(${jsonLit(e.response.example, "js")})`};`
        : "    return;";
    return `  /** ${opDoc(e)} */\n  @${dec}(${L(nestPath(e))})\n  @HttpCode(${e.status})\n  ${e.name}(${ps.join(", ")}): ${rs || !e.response ? ret : "unknown"} {\n    // TODO: replace the fixed sample response with real logic.\n${body}\n  }`;
  });
  const cls = `${ctx.resource}Controller`;
  const dtoImport = plan.defs.length ? `import { ${plan.defs.map((d) => d.name).join(", ")} } from "./dto";\n` : "";
  if (ctx.auth !== "none") imports.add("UseGuards");
  const guardImport = ctx.auth !== "none" ? `import { ApiCredentialGuard } from "./api-credential.guard";\n` : "";
  const controller = `import { ${[...imports].sort().join(", ")} } from "@nestjs/common";\n${guardImport}${dtoImport}\n${ctx.auth !== "none" ? "@UseGuards(ApiCredentialGuard)\n" : ""}@Controller()\nexport class ${cls} {\n${methods.join("\n\n")}\n}\n`;
  const mod = `import { Module } from "@nestjs/common";\nimport { ${cls} } from "./${kebab(ctx.resource)}.controller";\n\n@Module({ controllers: [${cls}] })\nexport class AppModule {}\n`;
  const main = `import { ValidationPipe } from "@nestjs/common";\nimport { NestFactory } from "@nestjs/core";\nimport { AppModule } from "./app.module";\n\nasync function bootstrap() {\n  const app = await NestFactory.create(AppModule);\n  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));\n  await app.listen(Number(process.env.PORT ?? 3000));\n}\nbootstrap();\n`;
  const files: GenFile[] = [
    { path: "src/main.ts", content: main },
    { path: "src/app.module.ts", content: mod },
    { path: `src/${kebab(ctx.resource)}.controller.ts`, content: controller },
  ];
  if (ctx.auth !== "none") {
    const check =
      ctx.auth === "bearer"
        ? `const expected = process.env.${AUTH_ENV.token} ?? "";\n    const given = String(req.headers["authorization"] ?? "").replace(/^Bearer\\s+/i, "");`
        : ctx.auth === "api-key"
          ? `const expected = process.env.${AUTH_ENV.key} ?? "";\n    const given = String(req.headers[${L(ctx.apiKeyHeader.toLowerCase())}] ?? "");`
          : `const expected = "Basic " + Buffer.from(\`\${process.env.${AUTH_ENV.user} ?? ""}:\${process.env.${AUTH_ENV.pass} ?? ""}\`).toString("base64");\n    const given = String(req.headers["authorization"] ?? "");`;
    files.push({
      path: "src/api-credential.guard.ts",
      content: `import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";

/** Constant-time check of the credential against an environment variable. */
@Injectable()
export class ApiCredentialGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    ${check}
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    if (expected === "" || a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
    return true;
  }
}
`,
    });
  }
  if (plan.defs.length) {
    const used = new Set<string>();
    const classes = plan.defs.map((d) => nestDto(d, used)).join("\n");
    files.push({
      path: "src/dto.ts",
      content: `${used.size ? `import { ${[...used].sort().join(", ")} } from "class-validator";\n\n` : ""}${classes}`,
    });
  }
  return files;
}

export function nextRoute(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const byPath = new Map<string, ApiEndpoint[]>();
  for (const e of ctx.model.endpoints) byPath.set(e.path, [...(byPath.get(e.path) ?? []), e]);
  const files: GenFile[] = [];
  if (ctx.auth !== "none") {
    const check =
      ctx.auth === "bearer"
        ? `const expected = process.env.${AUTH_ENV.token} ?? "";\n  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\\s+/i, "");`
        : ctx.auth === "api-key"
          ? `const expected = process.env.${AUTH_ENV.key} ?? "";\n  const given = request.headers.get(${L(ctx.apiKeyHeader)}) ?? "";`
          : `const expected = "Basic " + Buffer.from(\`\${process.env.${AUTH_ENV.user} ?? ""}:\${process.env.${AUTH_ENV.pass} ?? ""}\`).toString("base64");\n  const given = request.headers.get("authorization") ?? "";`;
    files.push({
      path: "lib/api/auth.ts",
      content: `import { timingSafeEqual } from "node:crypto";

/** Returns a 401 Response when the credential is missing or wrong (constant-time comparison against an environment variable), else null. */
export function requireAuth(request: Request): Response | null {
  ${check}
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (expected === "" || a.length !== b.length || !timingSafeEqual(a, b)) return Response.json({ error: "unauthorized" }, { status: 401 });
  return null;
}
`,
    });
  }
  for (const [, eps] of byPath) {
    const first = eps[0];
    const seg = first.parts.map((p) => ("lit" in p ? p.lit : `[${p.param.ident}]`)).join("");
    const dyn = first.params.filter((p) => p.in === "path");
    const seen = new Set<string>();
    const handlers = eps
      .filter((e) => (seen.has(e.method) ? false : (seen.add(e.method), true)))
      .map((e) => {
        const ctxArg = dyn.length ? `, { params }: { params: Promise<{ ${dyn.map((p) => `${p.ident}: string`).join("; ")} }> }` : "";
        const lines: string[] = [`/** ${opDoc(e)} */`, `export async function ${e.method}(request: Request${ctxArg}) {`];
        if (ctx.auth !== "none") lines.push(`  const denied = requireAuth(request);`, `  if (denied) return denied;`);
        if (dyn.length)
          lines.push(
            `  const { ${dyn.map((p) => p.ident).join(", ")} } = await params;`,
            `  void [${dyn.map((p) => p.ident).join(", ")}]; // TODO: use the path parameters`,
          );
        if (queryParams(e).length)
          lines.push(
            `  const query = new URL(request.url).searchParams;`,
            `  void query; // TODO: read ${queryParams(e)
              .map((p) => L(p.name))
              .join(", ")}`,
          );
        if (hasBody(e)) {
          lines.push(
            `  let body: Record<string, unknown>;`,
            `  try {`,
            `    body = await request.json();`,
            `  } catch {`,
            `    return Response.json({ error: "invalid JSON" }, { status: 400 });`,
            `  }`,
          );
          const req = requiredNames(e);
          if (req.length)
            lines.push(
              `  const missing = ${JSON.stringify(req)}.filter((k) => !Object.hasOwn(body ?? {}, k));`,
              `  if (missing.length) return Response.json({ error: "missing fields", fields: missing }, { status: 400 });`,
            );
        }
        lines.push(`  // TODO: replace the fixed sample response with real logic.`);
        lines.push(
          e.response && e.status !== 204 && e.method !== "HEAD"
            ? `  return Response.json(JSON.parse(${jsonLit(e.response.example, "js")}), { status: ${e.status} });`
            : `  return new Response(null, { status: ${e.status} });`,
        );
        lines.push("}");
        return lines.join("\n");
      });
    files.push({
      path: `app/api${seg === "/" ? "" : seg}/route.ts`,
      content: (ctx.auth !== "none" ? `import { requireAuth } from "@/lib/api/auth";\n\n` : "") + handlers.join("\n\n") + "\n",
    });
  }
  return files;
}
