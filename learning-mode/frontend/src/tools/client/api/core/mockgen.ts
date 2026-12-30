/* Mock definition model and its renderers: in-memory request simulator plus server code (Node http, Express, Spring Boot), WireMock mappings,
 * MockServer expectations, OpenAPI document and Pact v3 JSON. Nothing here hosts or sends anything. */
import { ident, javaStr, jsStr, oneLine } from "./codeesc";
import { isObj, renderTemplate, safeKey, type Obj } from "./mockdata";
import { concretePath, exampleRequestBody, exampleResponse, type EndpointDef } from "./mockspec";

export interface MockRoute {
  method: string;
  path: string;
  status: number;
  contentType: string;
  headers: Record<string, string>;
  /** JSON value (object / array / scalar) or text (XML, plain). */
  body?: unknown;
  delayMs?: number;
  auth?: boolean;
  summary?: string;
  samplePath?: string;
  query?: Record<string, string>;
  requestBody?: unknown;
}

export interface MockDef {
  name: string;
  basePath: string;
  routes: MockRoute[];
}

export function mockDefFromEndpoints(
  eps: EndpointDef[],
  seed: string | number,
  o: { locale?: "en" | "km"; delayMs?: number; name?: string } = {},
): MockDef {
  return {
    name: o.name ?? "mock-api",
    basePath: "",
    routes: eps.map((ep, i) => {
      const body = exampleResponse(ep, `${seed}:${i}`, o.locale ?? "en");
      return {
        method: ep.method,
        path: ep.path,
        status: ep.status,
        contentType: ep.status === 204 ? "" : (ep.contentType ?? "application/json").split(";")[0],
        headers: {},
        ...(body !== undefined && ep.status !== 204 ? { body } : {}),
        ...(o.delayMs ? { delayMs: o.delayMs } : {}),
        ...(ep.auth ? { auth: true } : {}),
        ...(ep.summary ? { summary: ep.summary } : {}),
        samplePath: concretePath(ep, `${seed}:${i}`),
        ...(exampleRequestBody(ep, `${seed}:${i}`) !== undefined ? { requestBody: exampleRequestBody(ep, `${seed}:${i}`) } : {}),
      };
    }),
  };
}

const isJson = (r: MockRoute): boolean => /json/i.test(r.contentType) || (r.contentType === "" && typeof r.body !== "string");
export const bodyText = (r: MockRoute): string =>
  r.body === undefined ? "" : typeof r.body === "string" ? r.body : JSON.stringify(r.body);

// ------------------------------------------------------------------ matching and simulation

const escRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `{id}` / `:id` templated path to a RegExp with named captures (no catastrophic backtracking: each segment excludes `/`). */
export function routeRegex(path: string): { re: RegExp; names: string[] } {
  const names: string[] = [];
  const src = path
    .split("/")
    .map((seg) => {
      const m = /^\{([A-Za-z_][\w-]*)\}$/.exec(seg) ?? /^:([A-Za-z_]\w*)$/.exec(seg);
      if (m) {
        names.push(m[1]);
        return "([^/]+)";
      }
      return escRe(seg);
    })
    .join("/");
  return { re: new RegExp(`^${src}/?$`), names };
}

export interface SimRequest {
  method: string;
  /** Path with optional query string. */
  target: string;
  headers?: Record<string, string>;
  body?: string;
}
export interface SimResponse {
  status: number;
  reason: string;
  headers: Record<string, string>;
  body: string;
  delayMs: number;
  matched?: string;
  note?: string;
}

const REASON: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  301: "Moved Permanently",
  302: "Found",
  304: "Not Modified",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  415: "Unsupported Media Type",
  422: "Unprocessable Entity",
  429: "Too Many Requests",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};
export const reasonOf = (s: number): string => REASON[s] ?? "";

function renderValue(v: unknown, ctx: Parameters<typeof renderTemplate>[1], depth = 0): unknown {
  if (typeof v === "string") return v.includes("{{") ? renderTemplate(v, ctx).text : v;
  if (depth > 12) return v;
  if (Array.isArray(v)) return v.map((x) => renderValue(x, ctx, depth + 1));
  if (isObj(v)) {
    const out: Obj = {};
    for (const [k, x] of Object.entries(v)) if (safeKey(k)) out[k] = renderValue(x, ctx, depth + 1);
    return out;
  }
  return v;
}

/** Answers a request from the definition, entirely in memory. */
export function simulate(def: MockDef, req: SimRequest, seed: string | number = 1): SimResponse {
  const method = req.method.toUpperCase();
  const qi = req.target.indexOf("?");
  const path = (qi < 0 ? req.target : req.target.slice(0, qi)) || "/";
  const query: Record<string, string> = {};
  if (qi >= 0) {
    for (const part of req.target.slice(qi + 1).split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      try {
        const k = decodeURIComponent(eq < 0 ? part : part.slice(0, eq));
        if (safeKey(k)) query[k] = eq < 0 ? "" : decodeURIComponent(part.slice(eq + 1).replace(/\+/g, " "));
      } catch {
        /* skip malformed pair */
      }
    }
  }
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers ?? {})) if (safeKey(k)) headers[k.toLowerCase()] = v;
  const rel = def.basePath && path.startsWith(def.basePath) ? path.slice(def.basePath.length) || "/" : path;
  const samePath = def.routes.filter((r) => routeRegex(r.path).re.test(rel));
  const hit = samePath.find((r) => r.method === method);
  const json = { "Content-Type": "application/json" };
  if (!hit) {
    if (samePath.length)
      return {
        status: 405,
        reason: reasonOf(405),
        headers: { ...json, Allow: [...new Set(samePath.map((r) => r.method))].join(", ") },
        body: JSON.stringify({ error: "Method Not Allowed" }),
        delayMs: 0,
        note: "path exists with another method",
      };
    return {
      status: 404,
      reason: reasonOf(404),
      headers: json,
      body: JSON.stringify({ error: "Not Found", path }),
      delayMs: 0,
      note: "no route matches",
    };
  }
  if (hit.auth && !/^(bearer|basic)\s+\S+/i.test(headers.authorization ?? "")) {
    return {
      status: 401,
      reason: reasonOf(401),
      headers: { ...json, "WWW-Authenticate": 'Bearer realm="mock"' },
      body: JSON.stringify({ error: "Unauthorized" }),
      delayMs: 0,
      matched: `${hit.method} ${hit.path}`,
      note: "route requires an Authorization header (any value is accepted by the mock)",
    };
  }
  const { re, names } = routeRegex(hit.path);
  const m = re.exec(rel);
  const params: Record<string, string> = {};
  names.forEach((n, i) => {
    if (safeKey(n)) {
      try {
        params[n] = decodeURIComponent(m?.[i + 1] ?? "");
      } catch {
        params[n] = m?.[i + 1] ?? "";
      }
    }
  });
  let parsedBody: unknown = req.body;
  if (req.body) {
    try {
      parsedBody = JSON.parse(req.body);
    } catch {
      /* keep text */
    }
  }
  const ctx = { request: { method, path, query, headers, body: parsedBody, params }, seed, now: Date.UTC(2024, 0, 1) };
  const out =
    hit.body === undefined
      ? ""
      : isJson(hit)
        ? JSON.stringify(renderValue(hit.body, ctx), null, 2)
        : renderTemplate(String(hit.body), ctx).text;
  return {
    status: hit.status,
    reason: reasonOf(hit.status),
    headers: { ...(hit.contentType ? { "Content-Type": hit.contentType } : {}), ...hit.headers },
    body: out,
    delayMs: hit.delayMs ?? 0,
    matched: `${hit.method} ${hit.path}`,
  };
}

export function formatSim(req: SimRequest, r: SimResponse): string {
  const lines = [`> ${req.method.toUpperCase()} ${req.target}`, `< HTTP/1.1 ${r.status} ${r.reason}`];
  for (const [k, v] of Object.entries(r.headers)) lines.push(`< ${k}: ${v}`);
  if (r.delayMs) lines.push(`< (simulated delay ${r.delayMs} ms, not waited)`);
  if (r.matched) lines.push(`< (matched route: ${r.matched})`);
  if (r.note) lines.push(`< (${r.note})`);
  if (r.body) lines.push("", r.body);
  return lines.join("\n");
}

// ------------------------------------------------------------------ renderers

const wmPath = (p: string): { urlPath?: string; urlPathPattern?: string } =>
  /\{[^}]+\}/.test(p)
    ? {
        urlPathPattern: p
          .split("/")
          .map((s) => (/^\{[^}]+\}$/.test(s) ? "[^/]+" : escRe(s)))
          .join("/"),
      }
    : { urlPath: p };

export function toWireMock(def: MockDef): string {
  const mappings = def.routes.map((r) => ({
    name: r.summary ?? `${r.method} ${r.path}`,
    request: {
      method: r.method,
      ...wmPath(def.basePath + r.path),
      ...(r.query ? { queryParameters: Object.fromEntries(Object.entries(r.query).map(([k, v]) => [k, { equalTo: v }])) } : {}),
      ...(r.auth ? { headers: { Authorization: { matches: "(?i)(bearer|basic) .+" } } } : {}),
    },
    response: {
      status: r.status,
      headers: { ...(r.contentType ? { "Content-Type": r.contentType } : {}), ...r.headers },
      ...(r.body === undefined ? {} : isJson(r) && typeof r.body !== "string" ? { jsonBody: r.body } : { body: bodyText(r) }),
      ...(r.delayMs ? { fixedDelayMilliseconds: r.delayMs } : {}),
    },
  }));
  return JSON.stringify({ mappings }, null, 2) + "\n";
}

export function toMockServer(def: MockDef): string {
  const exps = def.routes.map((r) => ({
    httpRequest: {
      method: r.method,
      path: (def.basePath + r.path).replace(/\{[^}]+\}/g, "[^/]+").replace(/[^\\]\.(?!\*)/g, (m) => m),
      ...(r.query ? { queryStringParameters: Object.fromEntries(Object.entries(r.query).map(([k, v]) => [k, [v]])) } : {}),
    },
    httpResponse: {
      statusCode: r.status,
      ...(r.contentType
        ? { headers: { "Content-Type": [r.contentType], ...Object.fromEntries(Object.entries(r.headers).map(([k, v]) => [k, [v]])) } }
        : {}),
      ...(r.body === undefined
        ? {}
        : isJson(r)
          ? { body: { type: "JSON", json: typeof r.body === "string" ? r.body : JSON.stringify(r.body) } }
          : { body: bodyText(r) }),
      ...(r.delayMs ? { delay: { timeUnit: "MILLISECONDS", value: r.delayMs } } : {}),
    },
    times: { unlimited: true },
  }));
  return JSON.stringify(exps, null, 2) + "\n";
}

export function toOpenApi(def: MockDef, title = "Mock API"): string {
  const paths: Obj = {};
  for (const r of def.routes) {
    const item = (paths[r.path] ?? {}) as Obj;
    paths[r.path] = item;
    const names = [...r.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
    item[r.method.toLowerCase()] = {
      ...(r.summary ? { summary: r.summary } : {}),
      ...(names.length ? { parameters: names.map((n) => ({ name: n, in: "path", required: true, schema: { type: "string" } })) } : {}),
      ...(r.requestBody !== undefined ? { requestBody: { content: { "application/json": { example: r.requestBody } } } } : {}),
      responses: {
        [String(r.status)]: {
          description: reasonOf(r.status) || "Response",
          ...(r.body !== undefined && r.contentType ? { content: { [r.contentType]: { example: r.body } } } : {}),
        },
      },
    };
  }
  return JSON.stringify({ openapi: "3.0.3", info: { title, version: "1.0.0" }, paths }, null, 2) + "\n";
}

const EXPRESS_RENDER = `// Safe mini template renderer: only {{request.query.x}}, {{request.params.x}}, {{request.headers.x}}, {{now}} and {{uuid}} (no eval).
function render(value, req) {
  if (typeof value === "string") {
    return value.replace(/\\{\\{\\s*([\\w.]+)\\s*\\}\\}/g, (_m, expr) => {
      if (expr === "now") return new Date().toISOString();
      if (expr === "uuid") return require("crypto").randomUUID();
      const [root, kind, key] = expr.split(".");
      if (root !== "request" || !key) return "";
      const src = { query: req.query, params: req.params, headers: req.headers }[kind];
      return src && Object.prototype.hasOwnProperty.call(src, key) ? String(src[key]) : "";
    });
  }
  if (Array.isArray(value)) return value.map((v) => render(v, req));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, render(v, req)]));
  return value;
}`;

function routesJson(def: MockDef): string {
  return JSON.stringify(
    def.routes.map((r) => ({
      method: r.method,
      path: def.basePath + r.path,
      status: r.status,
      contentType: r.contentType,
      headers: r.headers,
      body: r.body,
      delayMs: r.delayMs ?? 0,
      auth: Boolean(r.auth),
    })),
    null,
    2,
  );
}

export function toNodeServer(def: MockDef): string {
  return `// Zero-dependency mock server (Node 18+). Run: node mock-server.js   (listens on 127.0.0.1 only; local development use)
// Generated by Learning Mode. Fake data, no real authentication: any Authorization header is accepted on protected routes.
const http = require("http");
const ROUTES = JSON.parse(${jsStr(routesJson(def))});
const PORT = Number(process.env.PORT || 4010);

${EXPRESS_RENDER}

function matchRoute(route, pathname) {
  const names = [];
  const re = new RegExp("^" + route.path.split("/").map((seg) => {
    const m = /^\\{([A-Za-z_][\\w-]*)\\}$/.exec(seg);
    if (m) { names.push(m[1]); return "([^/]+)"; }
    return seg.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");
  }).join("/") + "/?$");
  const m = re.exec(pathname);
  if (!m) return null;
  const params = {};
  names.forEach((n, i) => { if (n !== "__proto__") params[n] = decodeURIComponent(m[i + 1]); });
  return params;
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const send = (status, headers, body) => { res.writeHead(status, headers); res.end(body); };
  const candidates = ROUTES.map((r) => ({ r, params: matchRoute(r, url.pathname) })).filter((c) => c.params);
  const hit = candidates.find((c) => c.r.method === req.method);
  if (!hit) {
    if (candidates.length) return send(405, { "Content-Type": "application/json", Allow: [...new Set(candidates.map((c) => c.r.method))].join(", ") }, '{"error":"Method Not Allowed"}');
    return send(404, { "Content-Type": "application/json" }, '{"error":"Not Found"}');
  }
  if (hit.r.auth && !/^(bearer|basic)\\s+\\S+/i.test(req.headers.authorization || "")) return send(401, { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="mock"' }, '{"error":"Unauthorized"}');
  const ctx = { query: Object.fromEntries(url.searchParams), params: hit.params, headers: req.headers };
  const respond = () => {
    const headers = { ...(hit.r.contentType ? { "Content-Type": hit.r.contentType } : {}), ...hit.r.headers };
    const body = hit.r.body === undefined ? "" : typeof hit.r.body === "string" ? render(hit.r.body, ctx) : JSON.stringify(render(hit.r.body, ctx));
    send(hit.r.status, headers, body);
  };
  hit.r.delayMs ? setTimeout(respond, hit.r.delayMs) : respond();
}).listen(PORT, "127.0.0.1", () => console.log("Mock API on http://127.0.0.1:" + PORT));
`;
}

export function toExpressServer(def: MockDef): string {
  const lines: string[] = [];
  for (const r of def.routes) {
    const ex = (def.basePath + r.path).replace(/\{([A-Za-z_]\w*)\}/g, ":$1").replace(/\{[^}]+\}/g, ":param");
    lines.push(
      `app.${r.method.toLowerCase() === "options" ? "options" : r.method.toLowerCase()}(${jsStr(ex)}, handler(${jsStr(`${r.method} ${def.basePath}${r.path}`)}));`,
    );
  }
  return `// Express mock server. Run: npm i express && node mock-server.js   (binds to 127.0.0.1; local development use only)
// Fake data and fake auth: any Authorization header is accepted on protected routes.
const express = require("express");
const app = express();
app.use(express.json({ limit: "100kb" }));
const ROUTES = JSON.parse(${jsStr(routesJson(def))});
const byKey = new Map(ROUTES.map((r) => [r.method + " " + r.path, r]));

${EXPRESS_RENDER}

const handler = (key) => (req, res) => {
  const r = byKey.get(key);
  if (r.auth && !/^(bearer|basic)\\s+\\S+/i.test(req.get("authorization") || "")) {
    return res.status(401).set("WWW-Authenticate", 'Bearer realm="mock"').json({ error: "Unauthorized" });
  }
  const send = () => {
    res.status(r.status);
    for (const [k, v] of Object.entries(r.headers)) res.set(k, v);
    if (r.body === undefined) return res.end();
    if (r.contentType) res.type(r.contentType);
    res.send(typeof r.body === "string" ? render(r.body, req) : JSON.stringify(render(r.body, req)));
  };
  r.delayMs ? setTimeout(send, r.delayMs) : send();
};

${lines.join("\n")}

app.use((req, res) => res.status(404).json({ error: "Not Found" }));
const PORT = Number(process.env.PORT || 4010);
app.listen(PORT, "127.0.0.1", () => console.log("Mock API on http://127.0.0.1:" + PORT));
`;
}

export function toSpringServer(def: MockDef, pkg = "com.example.mock"): string {
  const L: string[] = [
    `package ${pkg};`,
    "",
    "// Spring Boot mock controller (spring-boot-starter-web). Fake data and fake auth: any Authorization header is accepted on protected routes.",
    "import org.springframework.http.HttpHeaders;",
    "import org.springframework.http.HttpStatusCode;",
    "import org.springframework.http.ResponseEntity;",
    "import org.springframework.web.bind.annotation.RequestHeader;",
    "import org.springframework.web.bind.annotation.RequestMapping;",
    "import org.springframework.web.bind.annotation.RequestMethod;",
    "import org.springframework.web.bind.annotation.RestController;",
    "",
    "@RestController",
    "public class MockController {",
    "",
    "  private static void pause(long ms) {",
    "    try {",
    "      Thread.sleep(ms);",
    "    } catch (InterruptedException e) {",
    "      Thread.currentThread().interrupt();",
    "    }",
    "  }",
  ];
  def.routes.forEach((r, i) => {
    const sp = (def.basePath + r.path).replace(/\{([A-Za-z_][\w-]*)\}/g, "{$1}");
    L.push(
      "",
      `  @RequestMapping(path = ${javaStr(sp)}, method = RequestMethod.${/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(r.method) ? r.method : "GET"})`,
      `  public ResponseEntity<String> ${ident(r.method.toLowerCase() + "_" + r.path, "route")}_${i}(@RequestHeader(value = "Authorization", required = false) String authorization) {`,
    );
    if (r.auth)
      L.push(
        "    if (authorization == null || authorization.isBlank()) {",
        '      return ResponseEntity.status(401).header(HttpHeaders.WWW_AUTHENTICATE, "Bearer realm=\\"mock\\"").body("{\\"error\\":\\"Unauthorized\\"}");',
        "    }",
      );
    if (r.delayMs) L.push(`    pause(${Math.min(r.delayMs, 600000)}L);`);
    L.push(`    ResponseEntity.BodyBuilder b = ResponseEntity.status(HttpStatusCode.valueOf(${r.status}));`);
    if (r.contentType) L.push(`    b.header(HttpHeaders.CONTENT_TYPE, ${javaStr(r.contentType)});`);
    for (const [k, v] of Object.entries(r.headers)) if (/^[A-Za-z0-9-]+$/.test(k)) L.push(`    b.header(${javaStr(k)}, ${javaStr(v)});`);
    L.push(r.body === undefined ? "    return b.build();" : `    return b.body(${javaStr(bodyText(r))});`, "  }");
  });
  L.push("}", "");
  return L.join("\n");
}

export function toPrism(def: MockDef): string {
  return `# Prism (Stoplight) serves a mock from an OpenAPI document. Save the OpenAPI below as openapi.json, then run:
npx @stoplight/prism-cli mock -h 127.0.0.1 -p 4010 openapi.json
# add --dynamic to generate random data from the schemas instead of the static examples

${toOpenApi(def)}`;
}

// ------------------------------------------------------------------ Pact

const statusOf = (s: string): number => {
  const m = /^(\d{3})/.exec(s);
  return m ? Number(m[1]) : 200;
};

/** Pact specification v3 JSON for a consumer/provider pair, with `type` matchers on the top-level body properties. */
export function toPactJson(def: MockDef, consumer: string, provider: string): string {
  const interactions = def.routes.map((r) => {
    const resBody = r.body;
    const rules: Obj = {};
    if (isObj(resBody))
      for (const k of Object.keys(resBody))
        if (/^[A-Za-z_]\w*$/.test(k) && safeKey(k)) rules[`$.${k}`] = { combine: "AND", matchers: [{ match: "type" }] };
    return {
      description: `${r.summary ?? r.method + " " + r.path}`,
      providerStates: [{ name: `${r.method} ${r.path} exists` }],
      request: {
        method: r.method,
        path: r.samplePath ?? r.path,
        ...(r.query ? { query: Object.fromEntries(Object.entries(r.query).map(([k, v]) => [k, [v]])) } : {}),
        ...(r.requestBody !== undefined ? { headers: { "Content-Type": "application/json" }, body: r.requestBody } : {}),
      },
      response: {
        status: r.status,
        ...(r.contentType ? { headers: { "Content-Type": r.contentType } } : {}),
        ...(resBody !== undefined && isJson(r) ? { body: resBody } : {}),
        ...(Object.keys(rules).length ? { matchingRules: { body: rules } } : {}),
      },
    };
  });
  return (
    JSON.stringify(
      { consumer: { name: consumer }, provider: { name: provider }, interactions, metadata: { pactSpecification: { version: "3.0.0" } } },
      null,
      2,
    ) + "\n"
  );
}

export function toPactConsumerTest(def: MockDef, consumer: string, provider: string): string {
  const L: string[] = [
    "// Pact consumer test (@pact-foundation/pact v11+, PactV3). Run: npx jest   -> writes pacts/<consumer>-<provider>.json",
    'const path = require("path");',
    'const { PactV3, MatchersV3 } = require("@pact-foundation/pact");',
    "const { like } = MatchersV3;",
    "",
    `const provider = new PactV3({ consumer: ${jsStr(consumer)}, provider: ${jsStr(provider)}, dir: path.resolve(process.cwd(), "pacts") });`,
    "",
    `describe(${jsStr(`${consumer} -> ${provider}`)}, () => {`,
  ];
  for (const r of def.routes) {
    const reqPath = r.samplePath ?? r.path;
    L.push(`  it(${jsStr(oneLine(r.summary ?? `${r.method} ${r.path}`))}, async () => {`);
    const reqObj = [
      `method: ${jsStr(r.method)}`,
      `path: ${jsStr(reqPath)}`,
      ...(r.query ? [`query: ${JSON.stringify(r.query)}`] : []),
      ...(r.requestBody !== undefined ? ['headers: { "Content-Type": "application/json" }', `body: ${JSON.stringify(r.requestBody)}`] : []),
    ];
    const resObj = [
      `status: ${r.status}`,
      ...(r.contentType ? [`headers: { "Content-Type": ${jsStr(r.contentType)} }`] : []),
      ...(r.body !== undefined && isJson(r) ? [`body: like(${JSON.stringify(r.body)})`] : []),
    ];
    L.push(
      `    provider.given(${jsStr(`${r.method} ${r.path} exists`)}).uponReceiving(${jsStr(oneLine(r.summary ?? `${r.method} ${r.path}`))}).withRequest({ ${reqObj.join(", ")} }).willRespondWith({ ${resObj.join(", ")} });`,
    );
    L.push("    await provider.executeTest(async (mockServer) => {");
    L.push(
      `      const res = await fetch(mockServer.url + ${jsStr(reqPath + (r.query ? "?" + new URLSearchParams(r.query).toString() : ""))}, { method: ${jsStr(r.method)}${r.requestBody !== undefined ? `, headers: { "Content-Type": "application/json" }, body: JSON.stringify(${JSON.stringify(r.requestBody)})` : ""} });`,
    );
    L.push(`      expect(res.status).toBe(${r.status});`, "    });", "  });");
  }
  L.push("});", "");
  return L.join("\n");
}

export { statusOf };
