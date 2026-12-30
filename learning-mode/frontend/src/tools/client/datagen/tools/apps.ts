import { notice } from "./notice";
/* Application & API Data Generators: requests, responses, mocks, tokens, webhooks, messages (Kafka, RabbitMQ, MQTT), events and configuration. */
import * as B from "../core/banks";
import { isoDateTime } from "../core/fields";
import { mockJwt, MOCK_SECRET } from "../core/jwt";
import { fromSchema } from "../core/jsonschema";
import { fail, makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { records, type Body, type RecCfg } from "./build";
import { uuidV4 } from "../core/ids";

const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const rr = (run: Run, i: number, label: string) => run.rng.fork(`${label}${i}`);
const rec = (c: RecCfg): Body => records(c);
const USER = "id:seq(1),name:fullName,email,city,active:boolean";
const textOpts: DgOption[] = [
  n("count", 5, 1, 5000),
  { name: "seed", type: "text", default: "" },
  sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
  { name: "fields", type: "textarea", default: USER },
];
const simple = (c: {
  what: [string, string];
  related: string[];
  name: string;
  mime?: string;
  ext?: string;
  extra?: DgOption[];
  count?: number;
  samples?: Body["samples"];
  build: (run: Run) => string | Promise<string>;
}): Body => ({
  options: [...textOpts.map((o) => (o.name === "count" ? n("count", c.count ?? 5, 1, 5000) : o)), ...(c.extra ?? [])],
  samples: c.samples ?? [
    { count: 2, seed: "demo" },
    { count: 2, seed: "khmer", locale: "kh" },
  ],
  related: c.related,
  refs: ["http"],
  what: c.what,
  run: async (o) => {
    const run = startRun(o, { count: c.count ?? 5, format: "json" });
    return text(await c.build(run), `${c.name}.${c.ext ?? "json"}`, { seed: run.seed }, c.mime ?? "application/json");
  },
});
const rowsOf = (run: Run) => makeRows(run, run.o.str("fields", USER) ?? USER);
const json = (v: unknown) => JSON.stringify(v, null, 2);

function inlineRefs(node: unknown, schemas: Record<string, unknown>, depth = 0): unknown {
  if (depth > 6) return { type: "string" };
  if (Array.isArray(node)) return node.map((x) => inlineRefs(x, schemas, depth + 1));
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (typeof o.$ref === "string") {
      const name = o.$ref.split("/").pop() ?? "";
      if (!(name in schemas)) fail("invalidSchema", { detail: `unknown $ref ${o.$ref}` });
      return inlineRefs(schemas[name], schemas, depth + 1);
    }
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, inlineRefs(v, schemas, depth + 1)]));
  }
  return node;
}

const tokenOpts: DgOption[] = [n("count", 3, 1, 1000), { name: "seed", type: "text", default: "" }, n("ttlMinutes", 60, 1, 525600)];

export const appTools: Record<string, Body> = {
  "api-request-data-generator": rec({
    fields: "method:httpMethod,path:httpPath,host:domain,userAgent,ip:docIp",
    what: ["API requests", "សំណើ API"],
    related: ["api-response-data-generator", "http-request-test-data-generator", "api-header-test-data-generator"],
    refs: ["http"],
    name: "api-requests",
    post: (rows, run) =>
      rows.map((r, i) => ({
        method: r.method,
        url: `https://${r.host}${r.path}`,
        headers: { "Content-Type": "application/json", "User-Agent": r.userAgent, "X-Request-Id": uuidV4(rr(run, i, "rq")) },
        body: r.method === "GET" || r.method === "DELETE" ? null : { name: rr(run, i, "nm").pick(B.WORDS), qty: rr(run, i, "q").int(1, 9) },
      })),
  }),
  "api-response-data-generator": rec({
    fields: "status:httpStatus",
    what: ["API responses", "ការឆ្លើយតប API"],
    related: ["api-request-data-generator", "paginated-response-generator", "api-error-response-generator"],
    refs: ["http"],
    name: "api-responses",
    post: (rows, run) =>
      rows.map((r, i) => {
        const s = Number(r.status);
        const ok = s < 400;
        const noBody = s === 204 || s === 304 || (s >= 300 && s < 400);
        const redirect = s >= 300 && s < 400 && s !== 304;
        return {
          status: s,
          headers: {
            ...(noBody ? {} : { "Content-Type": "application/json" }),
            ...(redirect ? { Location: `https://api.example.com/v2/items/${i + 1}` } : {}),
            "X-Request-Id": uuidV4(rr(run, i, "rs")),
          },
          body: noBody
            ? null
            : ok
              ? { data: { id: i + 1, name: rr(run, i, "nm").pick(B.WORDS) }, meta: { requestedAt: isoDateTime(run.anchor) } }
              : { error: { code: s, message: B.HTTP_STATUS.find((x) => x[0] === s)?.[1] } },
        };
      }),
  }),
  "rest-api-mock-data-generator": simple({
    what: ["REST API mock collections", "ការប្រមូល REST API ក្លែងធ្វើ"],
    related: ["crud-test-data-generator", "paginated-response-generator", "graphql-mock-data-generator"],
    name: "rest-mock",
    extra: [{ name: "resource", type: "text", default: "users" }],
    build: (run) =>
      json({ [run.o.str("resource", "users") ?? "users"]: rowsOf(run), links: { self: `/api/v1/${run.o.str("resource", "users")}` } }),
  }),
  "graphql-mock-data-generator": simple({
    what: ["GraphQL mock responses", "ការឆ្លើយតប GraphQL ក្លែងធ្វើ"],
    related: ["rest-api-mock-data-generator", "api-response-data-generator", "openapi-schema-data-generator"],
    name: "graphql-mock",
    extra: [{ name: "query", type: "text", default: "users" }],
    build: (run) => json({ data: { [run.o.str("query", "users") ?? "users"]: rowsOf(run).map((r) => ({ __typename: "User", ...r })) } }),
  }),
  "soap-mock-data-generator": simple({
    what: ["SOAP mock envelopes", "ស្រោមសំបុត្រ SOAP ក្លែងធ្វើ"],
    related: ["xml-data-generator", "rest-api-mock-data-generator", "api-response-data-generator"],
    name: "soap-mock",
    mime: "application/soap+xml",
    ext: "xml",
    build: (run) =>
      `<?xml version="1.0" encoding="UTF-8"?>\n<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope">\n  <soap:Body>\n    <GetUsersResponse xmlns="http://example.test/users">\n${rowsOf(
        run,
      )
        .map(
          (r) =>
            `      <User>${Object.entries(r)
              .map(([k, v]) => `<${k}>${String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</${k}>`)
              .join("")}</User>`,
        )
        .join("\n")}\n    </GetUsersResponse>\n  </soap:Body>\n</soap:Envelope>`,
  }),
  "openapi-schema-data-generator": {
    options: [
      n("count", 3, 1, 1000),
      { name: "seed", type: "text", default: "" },
      { name: "schemaName", type: "text", default: "" },
      { name: "input", type: "textarea" },
    ],
    input: true,
    samples: [
      {
        input:
          '{"components":{"schemas":{"Pet":{"type":"object","required":["id","name"],"properties":{"id":{"type":"integer","minimum":1,"maximum":999},"name":{"type":"string"},"status":{"type":"string","enum":["available","sold"]}}}}}}',
        count: 3,
        seed: "demo",
        schemaName: "Pet",
      },
      {
        input:
          '{"components":{"schemas":{"Owner":{"type":"object","properties":{"email":{"type":"string","format":"email"},"pet":{"$ref":"#/components/schemas/Pet"}}},"Pet":{"type":"object","properties":{"name":{"type":"string"}}}}}}',
        count: 2,
        seed: "ref",
        schemaName: "Owner",
      },
    ],
    related: ["json-schema-data-generator", "rest-api-mock-data-generator", "api-response-data-generator"],
    refs: ["jsonschema"],
    what: ["examples for OpenAPI components", "ឧទាហរណ៍សម្រាប់ OpenAPI components"],
    run: (o, input) => {
      if (!input.trim()) fail("inputRequired");
      let doc: Record<string, unknown>;
      try {
        doc = JSON.parse(input) as Record<string, unknown>;
      } catch {
        fail("invalidJson");
      }
      const schemas = ((doc.components as Record<string, unknown> | undefined)?.schemas ?? {}) as Record<string, unknown>;
      const name = o.str("schemaName", "") || Object.keys(schemas)[0];
      if (!name || !(name in schemas)) fail("invalidSchema", { detail: "no components.schemas entry found" });
      const run = startRun(o, { count: 3 });
      const schema = inlineRefs(schemas[name], schemas);
      return text(
        json(Array.from({ length: run.count }, (_, i) => fromSchema(schema, rr(run, i, "oa")))),
        `${name}-examples.json`,
        { seed: run.seed, schema: name },
        "application/json",
      );
    },
  },
  "crud-test-data-generator": simple({
    what: ["CRUD request and response samples", "គំរូសំណើ និងការឆ្លើយតប CRUD"],
    related: ["rest-api-mock-data-generator", "api-request-data-generator", "unit-test-data-generator"],
    name: "crud",
    count: 1,
    extra: [{ name: "resource", type: "text", default: "users" }],
    build: (run) => {
      const res = run.o.str("resource", "users") ?? "users";
      const [c, u] = makeRows({ ...run, count: 2 }, run.o.str("fields", USER) ?? USER);
      return json([
        { operation: "create", request: { method: "POST", path: `/${res}`, body: c }, response: { status: 201, body: { ...c, id: 1 } } },
        { operation: "read", request: { method: "GET", path: `/${res}/1` }, response: { status: 200, body: { ...c, id: 1 } } },
        { operation: "update", request: { method: "PUT", path: `/${res}/1`, body: u }, response: { status: 200, body: { ...u, id: 1 } } },
        { operation: "delete", request: { method: "DELETE", path: `/${res}/1` }, response: { status: 204, body: null } },
      ]);
    },
  }),
  "paginated-response-generator": simple({
    what: ["paginated API responses", "ការឆ្លើយតប API បែងចែកទំព័រ"],
    related: ["rest-api-mock-data-generator", "api-response-data-generator", "api-error-response-generator"],
    name: "paginated",
    extra: [n("page", 1, 1, 10000), n("pageSize", 5, 1, 1000), n("total", 42, 0, 1e7)],
    samples: [
      { count: 3, seed: "demo", page: 1, pageSize: 3, total: 10 },
      { count: 2, seed: "last", page: 4, pageSize: 3, total: 10, locale: "kh" },
    ],
    build: (run) => {
      const [page, size, total] = [run.o.int("page", 1, 1, 10000), run.o.int("pageSize", 5, 1, 1000), run.o.int("total", 42, 0, 1e7)];
      const items = Math.max(0, Math.min(size, total - (page - 1) * size));
      const rows = makeRows({ ...run, count: items }, run.o.str("fields", USER) ?? USER).map((r, i) => ({
        ...r,
        id: (page - 1) * size + i + 1,
      }));
      const pages = Math.max(1, Math.ceil(total / size));
      return json({
        data: rows,
        pagination: { page, pageSize: size, totalItems: total, totalPages: pages, hasNext: page < pages, hasPrevious: page > 1 },
        links: {
          next: page < pages ? `/api/items?page=${page + 1}&size=${size}` : null,
          prev: page > 1 ? `/api/items?page=${page - 1}&size=${size}` : null,
        },
      });
    },
  }),
  "api-error-response-generator": rec({
    fields: "status:httpStatus",
    what: ["API error responses (RFC 9457 style)", "ការឆ្លើយតបកំហុស API (បែប RFC 9457)"],
    related: ["http-status-code-generator", "api-response-data-generator", "invalid-data-generator"],
    refs: ["http"],
    name: "api-errors",
    post: (rows, run) =>
      rows.map((r, i) => {
        const s = Number(r.status) >= 400 ? Number(r.status) : rr(run, i, "e").pick([400, 401, 403, 404, 409, 422, 429, 500, 503]);
        const title = B.HTTP_STATUS.find((x) => x[0] === s)?.[1] ?? "Error";
        return {
          type: `https://example.test/problems/${title.toLowerCase().replaceAll(" ", "-")}`,
          title,
          status: s,
          detail: `${title}: the request could not be completed.`,
          instance: `/requests/${uuidV4(rr(run, i, "in"))}`,
          traceId: rr(run, i, "tr").chars(16, "0123456789abcdef"),
        };
      }),
  }),
  "http-status-code-generator": rec({
    fields: "status:httpStatus",
    what: ["HTTP status codes", "កូដស្ថានភាព HTTP"],
    related: ["api-error-response-generator", "http-response-test-data-generator", "http-request-test-data-generator"],
    refs: ["http"],
    name: "status-codes",
    post: (rows) =>
      rows.map((r) => {
        const s = Number(r.status);
        return { status: s, reason: B.HTTP_STATUS.find((x) => x[0] === s)?.[1], class: `${Math.floor(s / 100)}xx` };
      }),
  }),
  "api-header-test-data-generator": rec({
    fields: "userAgent,ip:docIp,host:domain",
    what: ["API request headers", "បឋមកថាសំណើ API"],
    related: ["http-header-generator", "api-authentication-test-data-generator", "api-request-data-generator"],
    refs: ["http"],
    name: "api-headers",
    post: (rows, run) =>
      rows.map((r, i) => ({
        Host: r.host,
        "User-Agent": r.userAgent,
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Request-Id": uuidV4(rr(run, i, "h")),
        "X-Forwarded-For": r.ip,
        "Accept-Language": run.loc === "kh" ? "km-KH,km;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
      })),
  }),
  "api-authentication-test-data-generator": {
    options: [...tokenOpts, sel("scheme", ["bearer", "basic", "api-key", "hmac"], "bearer")],
    samples: [
      { count: 2, seed: "demo", ttlMinutes: 60, scheme: "bearer" },
      { count: 2, seed: "key", ttlMinutes: 30, scheme: "api-key" },
    ],
    related: ["mock-access-token-generator", "api-header-test-data-generator", "mock-jwt-generator"],
    refs: ["http"],
    what: ["mock authentication headers", "បឋមកថាផ្ទៀងផ្ទាត់ក្លែងធ្វើ"],
    run: async (o) => {
      const run = startRun(o, { count: 3 });
      const scheme = o.str("scheme", "bearer");
      const rows = [];
      for (let i = 0; i < run.count; i++) {
        const x = rr(run, i, "auth");
        const user = `user${x.int(1, 999)}`;
        const header =
          scheme === "basic"
            ? `Basic ${btoa(`${user}:mock-password`)}`
            : scheme === "api-key"
              ? `X-API-Key: mock_key_${x.chars(24, "abcdefghijklmnopqrstuvwxyz0123456789")}`
              : scheme === "hmac"
                ? `HMAC-SHA256 keyId=mock-${x.int(1, 99)}, signature=${x.chars(43, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")}`
                : `Bearer ${await mockJwt({ sub: user, iat: Math.floor(run.anchor / 1000), exp: Math.floor(run.anchor / 1000) + o.int("ttlMinutes", 60, 1, 525600) * 60 })}`;
        rows.push({
          user,
          scheme,
          authorization: header,
          note: notice("Mock credential for tests, grants nothing", "ព័ត៌មានចូលប្រើសាកល្បងនេះមិនផ្តល់សិទ្ធិអ្វីទេ"),
        });
      }
      return text(json(rows), "auth.json", { seed: run.seed }, "application/json");
    },
  },
  "mock-user-session-generator": rec({
    fields: "sessionId:uuid,userId:int(1;9999),username,ip:docIp,userAgent",
    what: ["mock user sessions", "សម័យអ្នកប្រើក្លែងធ្វើ"],
    related: ["fake-user-generator", "mock-access-token-generator", "authentication-log-generator"],
    refs: ["http"],
    name: "sessions",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "ss");
        const start = run.anchor - x.int(0, 7200) * 1000;
        return {
          ...r,
          startedAt: isoDateTime(start),
          expiresAt: isoDateTime(start + 3600_000),
          lastSeen: isoDateTime(start + x.int(0, 3600) * 1000),
          mfa: x.bool(0.4),
        };
      }),
  }),
  "mock-access-token-generator": simple({
    what: ["mock access tokens", "token ចូលប្រើក្លែងធ្វើ"],
    related: ["mock-refresh-token-generator", "mock-jwt-generator", "api-authentication-test-data-generator"],
    name: "access-tokens",
    extra: [n("ttlMinutes", 60, 1, 525600)],
    build: (run) =>
      json(
        Array.from({ length: run.count }, (_, i) => ({
          access_token: `mock_at_${rr(run, i, "at").chars(40, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")}`,
          token_type: "Bearer",
          expires_in: run.o.int("ttlMinutes", 60, 1, 525600) * 60,
          scope: "read write",
          note: notice("Mock token, not valid anywhere", "ថូខិនសាកល្បងនេះប្រើមិនបាននៅទីណាទេ"),
        })),
      ),
  }),
  "mock-refresh-token-generator": simple({
    what: ["mock refresh tokens", "token ធ្វើឱ្យថ្មីក្លែងធ្វើ"],
    related: ["mock-access-token-generator", "mock-jwt-generator", "mock-user-session-generator"],
    name: "refresh-tokens",
    build: (run) =>
      json(
        Array.from({ length: run.count }, (_, i) => ({
          refresh_token: `mock_rt_${rr(run, i, "rt").chars(48, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")}`,
          expires_in: 30 * 86400,
          rotating: true,
          note: notice("Mock token, not valid anywhere", "ថូខិនសាកល្បងនេះប្រើមិនបាននៅទីណាទេ"),
        })),
      ),
  }),
  "mock-jwt-generator": {
    options: [...tokenOpts, sel("alg", ["HS256", "none"], "HS256"), { name: "issuer", type: "text", default: "https://auth.example.test" }],
    samples: [
      { count: 2, seed: "demo", ttlMinutes: 60, alg: "HS256" },
      { count: 1, seed: "none", ttlMinutes: 5, alg: "none", issuer: "https://issuer.example.test" },
    ],
    related: ["mock-access-token-generator", "api-authentication-test-data-generator", "mock-refresh-token-generator"],
    refs: ["http"],
    what: ["mock JWTs", "JWT ក្លែងធ្វើ"],
    run: async (o) => {
      const run = startRun(o, { count: 3 });
      const alg = (o.str("alg", "HS256") ?? "HS256") as "HS256" | "none";
      const out = [];
      for (let i = 0; i < run.count; i++) {
        const x = rr(run, i, "jwt");
        const iat = Math.floor(run.anchor / 1000);
        const payload = {
          iss: o.str("issuer", "https://auth.example.test"),
          sub: `user-${x.int(1, 9999)}`,
          aud: "example-api",
          iat,
          exp: iat + o.int("ttlMinutes", 60, 1, 525600) * 60,
          jti: uuidV4(x),
          roles: [x.pick(["user", "admin", "editor"])],
        };
        out.push({
          token: await mockJwt(payload, alg),
          payload,
          ...(alg === "HS256" ? { signingKey: MOCK_SECRET } : {}),
          note: notice("Mock token for tests, grants nothing", "ថូខិនសាកល្បងនេះមិនផ្តល់សិទ្ធិអ្វីទេ"),
        });
      }
      return text(json(out), "mock-jwt.json", { seed: run.seed }, "application/json");
    },
  },
  "webhook-event-generator": rec({
    fields: "id:uuid,type:pick(order.created;order.paid;user.signed_up;invoice.failed;payment.refunded),created:datetime",
    what: ["webhook events", "ព្រឹត្តិការណ៍ webhook"],
    related: ["webhook-payload-generator", "event-driven-test-data-generator", "notification-data-generator"],
    refs: ["http"],
    name: "webhook-events",
    post: (rows, run) =>
      rows.map((r, i) => ({
        id: `evt_${String(r.id).replaceAll("-", "").slice(0, 16)}`,
        type: r.type,
        created: r.created,
        apiVersion: "2026-01-01",
        data: { object: { id: i + 1, amount: rr(run, i, "wa").int(100, 90000), currency: "usd" } },
        livemode: false,
      })),
  }),
  "websocket-message-generator": rec({
    fields: "type:pick(message;typing;presence;ping;ack),user:username,room:slug",
    count: 8,
    what: ["WebSocket frames", "ស៊ុម WebSocket"],
    related: ["server-sent-event-generator", "mqtt-message-generator", "kafka-message-generator"],
    refs: ["http"],
    name: "websocket",
    post: (rows, run) =>
      rows.map((r, i) => ({
        opcode: r.type === "ping" ? "ping" : "text",
        direction: rr(run, i, "d").pick(["in", "out"]),
        data: JSON.stringify({
          type: r.type,
          user: r.user,
          room: r.room,
          text: r.type === "message" ? rr(run, i, "t").pick(B.QUOTES) : undefined,
          ts: run.anchor + i * 1000,
        }),
      })),
  }),
  "server-sent-event-generator": {
    options: [n("count", 5, 1, 5000), { name: "seed", type: "text", default: "" }, { name: "event", type: "text", default: "update" }],
    samples: [
      { count: 3, seed: "demo", event: "update" },
      { count: 2, seed: "tick", event: "tick" },
    ],
    related: ["websocket-message-generator", "webhook-event-generator", "redis-stream-data-generator"],
    refs: ["http"],
    what: ["Server-Sent Events", "ព្រឹត្តិការណ៍ Server-Sent"],
    run: (o) => {
      const run = startRun(o, { count: 5 });
      const ev = o.str("event", "update");
      return text(
        Array.from(
          { length: run.count },
          (_, i) =>
            `id: ${i + 1}\nevent: ${ev}\nretry: 3000\ndata: ${JSON.stringify({ value: rr(run, i, "sse").int(0, 100), at: isoDateTime(run.anchor + i * 1000) })}\n`,
        )
          // A blank line dispatches each event, the last one included.
          .map((e) => `${e}\n`)
          .join(""),
        "events.txt",
        { seed: run.seed },
        "text/event-stream",
      );
    },
  },
  "grpc-test-data-generator": simple({
    what: ["gRPC test calls", "ការហៅ gRPC សាកល្បង"],
    related: ["protocol-buffers-test-data-generator", "rest-api-mock-data-generator", "kafka-message-generator"],
    name: "grpc",
    extra: [{ name: "method", type: "text", default: "example.UserService/GetUser" }],
    build: (run) =>
      json(
        rowsOf(run).map((r) => ({
          method: run.o.str("method", "example.UserService/GetUser"),
          grpcurl: `grpcurl -plaintext -d '${JSON.stringify(r).replaceAll("'", "'\\''")}' localhost:50051 ${run.o.str("method", "example.UserService/GetUser")}`,
          request: r,
          expectedStatus: "OK",
        })),
      ),
  }),
  "protocol-buffers-test-data-generator": {
    options: textOpts.map((o) => o).concat([{ name: "message", type: "text", default: "User" }]),
    samples: [
      { count: 2, seed: "demo", message: "User" },
      { count: 2, seed: "kh", message: "Customer", locale: "kh", fields: "id:seq(1),name:fullName,balance:decimal(0;100;2)" },
    ],
    related: ["grpc-test-data-generator", "kafka-message-generator", "json-schema-data-generator"],
    refs: ["jsonschema"],
    what: ["Protocol Buffers definitions and text-format messages", "និយមន័យ Protocol Buffers និងសារទម្រង់អត្ថបទ"],
    run: (o) => {
      const run = startRun(o, { count: 2 });
      const rows = rowsOf(run);
      const msg = o.str("message", "User") ?? "User";
      const kind = (v: unknown) =>
        typeof v === "boolean" ? "bool" : typeof v === "number" ? (Number.isInteger(v) ? "int64" : "double") : "string";
      const proto = `syntax = "proto3";\n\nmessage ${msg} {\n${Object.entries(rows[0])
        .map(([k, v], i) => `  ${kind(v)} ${k} = ${i + 1};`)
        .join("\n")}\n}`;
      const inst = rows
        .map(
          (r, i) =>
            `# ${msg} #${i + 1}\n${Object.entries(r)
              .map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : String(v)}`)
              .join("\n")}`,
        )
        .join("\n\n");
      return text(
        `${proto}\n\n// text-format instances\n${inst
          .split("\n")
          .map((l) => `// ${l}`)
          .join("\n")}`,
        `${msg.toLowerCase()}.proto`,
        { seed: run.seed, messages: rows.length },
        "text/plain",
      );
    },
  },
  "kafka-message-generator": rec({
    fields: "key:uuid,user:username,action:pick(created;updated;deleted)",
    count: 5,
    what: ["Kafka messages", "សារ Kafka"],
    related: ["rabbitmq-message-generator", "mqtt-message-generator", "event-driven-test-data-generator"],
    refs: ["http"],
    name: "kafka",
    extra: [{ name: "topic", type: "text", default: "user-events" }],
    post: (rows, run) =>
      rows.map((r, i) => ({
        topic: run.o.str("topic", "user-events"),
        partition: i % 3,
        offset: 100 + i,
        timestamp: run.anchor + i * 1000,
        key: r.key,
        headers: { "content-type": "application/json", "trace-id": rr(run, i, "tr").chars(16, "0123456789abcdef") },
        value: { user: r.user, action: r.action, version: 1 },
      })),
  }),
  "rabbitmq-message-generator": rec({
    fields: "id:uuid,user:username,event:pick(order.created;order.paid;email.send)",
    what: ["RabbitMQ messages", "សារ RabbitMQ"],
    related: ["kafka-message-generator", "mqtt-message-generator", "event-driven-test-data-generator"],
    refs: ["http"],
    name: "rabbitmq",
    post: (rows, run) =>
      rows.map((r, i) => ({
        exchange: "events",
        routingKey: r.event,
        properties: { messageId: r.id, contentType: "application/json", deliveryMode: 2, timestamp: Math.floor(run.anchor / 1000) + i },
        body: { user: r.user, event: r.event },
      })),
  }),
  "mqtt-message-generator": rec({
    fields: "device:slug",
    count: 6,
    what: ["MQTT messages", "សារ MQTT"],
    related: ["kafka-message-generator", "rabbitmq-message-generator", "websocket-message-generator"],
    refs: ["http"],
    name: "mqtt",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "mq");
        return {
          topic: `sensors/${r.device}/${x.pick(["temperature", "humidity", "battery"])}`,
          qos: x.pick([0, 1, 2]),
          retain: x.bool(0.2),
          payload: JSON.stringify({ value: +x.float(0, 100).toFixed(1), unit: x.pick(["C", "%", "V"]), ts: run.anchor + i * 1000 }),
        };
      }),
  }),
  "event-driven-test-data-generator": rec({
    fields: "eventId:uuid,aggregate:pick(Order;Customer;Payment;Shipment),type:pick(Created;Updated;Cancelled;Completed)",
    count: 8,
    what: ["domain events", "ព្រឹត្តិការណ៍ដូមេន"],
    related: ["webhook-event-generator", "kafka-message-generator", "notification-data-generator"],
    refs: ["http"],
    name: "domain-events",
    post: (rows, run) =>
      rows.map((r, i) => ({
        eventId: r.eventId,
        aggregateType: r.aggregate,
        aggregateId: rr(run, i, "ag").int(1, 99),
        type: `${r.aggregate}${r.type}`,
        version: i + 1,
        occurredAt: isoDateTime(run.anchor + i * 60_000),
        payload: { changed: rr(run, i, "ch").pick(["status", "amount", "address"]) },
      })),
  }),
  "notification-data-generator": rec({
    fields: "id:uuid,user:username,channel:pick(email;sms;push;in-app),title,body:sentence(8)",
    what: ["notifications", "ការជូនដំណឹង"],
    related: ["webhook-event-generator", "event-driven-test-data-generator", "fake-user-generator"],
    name: "notifications",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        sentAt: isoDateTime(run.anchor - rr(run, i, "n").int(0, 86400) * 1000),
        read: rr(run, i, "rd").bool(0.5),
        priority: rr(run, i, "pr").pick(["low", "normal", "high"]),
      })),
  }),
  "application-configuration-generator": {
    options: [
      { name: "seed", type: "text", default: "" },
      sel("format", ["yaml", "json", "properties", "env", "toml"], "yaml"),
      { name: "app", type: "text", default: "demo-app" },
    ],
    samples: [
      { seed: "demo", format: "yaml", app: "demo-app" },
      { seed: "env", format: "env", app: "shop" },
    ],
    related: ["key-value-data-generator", "yaml-data-generator", "toml-data-generator"],
    refs: ["flyway"],
    what: ["application configuration files", "ឯកសារកំណត់រចនាសម្ព័ន្ធកម្មវិធី"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "yaml" });
      const app = o.str("app", "demo-app") ?? "demo-app";
      const x = run.rng;
      const cfg = {
        app: { name: app, port: x.int(3000, 9000), debug: x.bool(0.2) },
        database: {
          host: "db.example.test",
          port: x.pick([5432, 3306]),
          name: app.replace(/-/g, "_"),
          user: "app_user",
          password: "change-me-test-only",
          pool: x.int(5, 30),
        },
        cache: { host: "cache.example.test", ttlSeconds: x.pick([60, 300, 3600]) },
        logging: { level: x.pick(["INFO", "DEBUG", "WARN"]) },
      };
      const flat = Object.entries(cfg).flatMap(([s, v]) =>
        Object.entries(v).map(([k, val]) => [`${s}.${k}`, val as string | number | boolean] as [string, string | number | boolean]),
      );
      switch (run.format) {
        case "json":
          return text(json(cfg), "config.json", { seed: run.seed }, "application/json");
        case "properties":
          return text(flat.map(([k, v]) => `${k}=${v}`).join("\n"), "application.properties", { seed: run.seed });
        case "env":
          return text(flat.map(([k, v]) => `${k.toUpperCase().replace(".", "_")}=${v}`).join("\n"), ".env.test", { seed: run.seed });
        case "toml":
          return text(
            Object.entries(cfg)
              .map(
                ([s, v]) =>
                  `[${s}]\n${Object.entries(v)
                    .map(([k, val]) => `${k} = ${typeof val === "string" ? JSON.stringify(val) : val}`)
                    .join("\n")}`,
              )
              .join("\n\n"),
            "config.toml",
            { seed: run.seed },
          );
        default:
          return text(
            Object.entries(cfg)
              .map(
                ([s, v]) =>
                  `${s}:\n${Object.entries(v)
                    .map(([k, val]) => `  ${k}: ${typeof val === "string" ? val : val}`)
                    .join("\n")}`,
              )
              .join("\n"),
            "config.yaml",
            { seed: run.seed },
            "application/yaml",
          );
      }
    },
  },
};
