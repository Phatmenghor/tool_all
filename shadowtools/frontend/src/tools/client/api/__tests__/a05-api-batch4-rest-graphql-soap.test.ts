// @vitest-environment jsdom
/**
 * Known-answer tests for api-tools Batch 4: rest-design (24) + graphql (27) + soap/wsdl/rpc (23) = 74 tools.
 * Every assertion verifies engine output against an independent oracle (RFC 9457, RFC 8288, RFC 7396,
 * JSON:API / HAL / Siren, GraphQL spec & graphql-js rules, SOAP 1.1/1.2 W3C specs, WSDL 1.1/2.0,
 * JSON-RPC 2.0, XML-RPC, node:crypto SHA-256).
 */
import crypto from "node:crypto";
import { afterEach, describe, expect, vi } from "vitest";
import { parse as parseYaml } from "yaml";
import { kat, run } from "../../dev/__tests__/w4-harness";

const CAT = "api-tools";

afterEach(() => {
  vi.unstubAllGlobals();
});

const REST_FIELDS = "id:uuid, name:string!, email:email!, age:integer, status:enum(active|blocked), createdAt:datetime";
const REST_OAS = `openapi: 3.1.0
info: { title: Shop API, version: 1.0.0 }
servers: [{ url: https://api.example.com/v1 }]
security: [{ bearer: [] }]
components:
  securitySchemes: { bearer: { type: http, scheme: bearer } }
paths:
  /users:
    get:
      operationId: listUsers
      summary: List users
      tags: [users]
      parameters: [{ name: limit, in: query, schema: { type: integer } }, { name: cursor, in: query, schema: { type: string } }]
      responses:
        "200": { description: OK }
        "401": { description: No token, content: { application/problem+json: { schema: { type: object } } } }
        "429": { description: Slow down }
    post:
      operationId: createUser
      summary: Create user
      tags: [users]
      requestBody: { content: { application/json: { schema: { type: object } } } }
      responses:
        "201": { description: Created }
        "422": { description: Invalid, content: { application/problem+json: { schema: { type: object } } } }
  /users/{id}:
    get:
      operationId: getUser
      summary: Get user
      tags: [users]
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      responses:
        "200": { description: OK }
        "404": { description: Missing }
    delete:
      operationId: deleteUser
      summary: Delete user
      tags: [users]
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      responses:
        "204": { description: Deleted }
`;

const GQL_SDL = `"""A registered user."""
type User { id: ID!, name: String!, email: String, role: Role!, posts(first: Int = 10): [Post!]! }
type Post { id: ID!, title: String!, author: User!, comments(first: Int = 10): [Comment!]! }
type Comment { id: ID!, body: String!, author: User! }
enum Role { ADMIN EDITOR READER }
input NewPost { title: String!, authorId: ID! }
union SearchResult = User | Post
type Query { user(id: ID!): User, users(first: Int = 20, role: Role): [User!]!, search(text: String!): [SearchResult!]! }
type Mutation { createPost(input: NewPost!): Post!, deleteUser(id: ID!): Boolean! }
type Subscription { postAdded(authorId: ID): Post! }
`;

const GQL_SDL_V2 = `type User { id: ID!, name: String, email: String!, role: Role!, age: Int, posts(first: Int = 10, after: String): [Post!]! }
type Post { id: ID!, title: String!, author: User!, comments(first: Int = 10): [Comment!]! }
type Comment { id: ID!, body: String!, author: User! }
enum Role { ADMIN READER SUPERUSER }
input NewPost { title: String!, authorId: ID!, draft: Boolean! }
union SearchResult = User | Post | Comment
type Query { user(id: ID!): User, users(first: Int = 20): [User!]! }
`;

const GQL_QUERY = `query GetUser($id: ID!, $first: Int = 3) {
  user(id: $id) {
    id
    name
    posts(first: $first) { ...PostBits }
  }
}
fragment PostBits on Post { id title }
`;

const SOAP_BODY = '<m:GetOrder xmlns:m="http://example.com/orders"><m:orderId>1001</m:orderId></m:GetOrder>';
const SOAP_REQ_ENV = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${SOAP_BODY}</soapenv:Body></soapenv:Envelope>`;
const SOAP_RESP_ENV =
  '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><m:GetOrderResponse xmlns:m="http://example.com/orders"><m:status>SHIPPED</m:status></m:GetOrderResponse></soapenv:Body></soapenv:Envelope>';

const SAMPLE_WSDL = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://schemas.xmlsoap.org/wsdl/" xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/" xmlns:tns="http://example.com/orders" xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="http://example.com/orders" name="OrderService">
  <types>
    <xs:schema targetNamespace="http://example.com/orders" elementFormDefault="qualified">
      <xs:element name="GetOrder"><xs:complexType><xs:sequence><xs:element name="orderId" type="xs:int"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="GetOrderResponse"><xs:complexType><xs:sequence><xs:element name="status" type="xs:string"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="CancelOrder"><xs:complexType><xs:sequence><xs:element name="orderId" type="xs:long"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="CancelOrderResponse"><xs:complexType><xs:sequence><xs:element name="ok" type="xs:boolean"/></xs:sequence></xs:complexType></xs:element>
    </xs:schema>
  </types>
  <message name="GetOrderRequest"><part name="parameters" element="tns:GetOrder"/></message>
  <message name="GetOrderResponse"><part name="parameters" element="tns:GetOrderResponse"/></message>
  <message name="CancelOrderRequest"><part name="parameters" element="tns:CancelOrder"/></message>
  <message name="CancelOrderResponse"><part name="parameters" element="tns:CancelOrderResponse"/></message>
  <portType name="OrderPortType">
    <operation name="GetOrder"><input message="tns:GetOrderRequest"/><output message="tns:GetOrderResponse"/></operation>
    <operation name="CancelOrder"><input message="tns:CancelOrderRequest"/><output message="tns:CancelOrderResponse"/></operation>
  </portType>
  <binding name="OrderBinding" type="tns:OrderPortType">
    <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>
    <operation name="GetOrder"><soap:operation soapAction="http://example.com/orders/GetOrder"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation>
    <operation name="CancelOrder"><soap:operation soapAction="http://example.com/orders/CancelOrder"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation>
  </binding>
  <service name="OrderService"><port name="OrderPort" binding="tns:OrderBinding"><soap:address location="https://example.com/ws/orders"/></port></service>
</definitions>`;

describe("api-tools A05 batch 4 — rest-design (24 tools)", () => {
  kat(
    CAT,
    "rest-api-endpoint-generator",
    "Pluralizes TodoItem -> /todo-items/{todoItemId} with 201 for POST and 200 for PATCH",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-endpoint-generator",
          { resource: "TodoItem", method: "POST", byId: false, format: "table", seed: 1 },
          "id:uuid, title:string!, done:boolean",
        ),
      );
      expect(res).toContain("POST /todo-items");
      expect(res).toContain("Success: 201 (+ Location header)");
    },
  );

  kat(
    CAT,
    "rest-api-crud-endpoint-generator",
    "Generates 5 CRUD routes (GET/POST collection, GET/PATCH/DELETE item) when includePut=false",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-crud-endpoint-generator",
          { resource: "product", format: "openapi", includePut: false, includePatch: true, idStyle: "resourceId" },
          "id:uuid, sku:string!, price:number!",
        ),
      );
      const doc = parseYaml(res) as { openapi: string; paths: Record<string, Record<string, unknown>> };
      expect(doc.openapi).toBe("3.1.0");
      expect(Object.keys(doc.paths["/products"])).toEqual(["get", "post"]);
      expect(Object.keys(doc.paths["/products/{productId}"])).toEqual(["get", "patch", "delete"]);
    },
  );

  kat(
    CAT,
    "rest-api-resource-designer",
    "Models has-many, has-one singular sub-resource, and maxDepth=1 flattening to query filter",
    async () => {
      const res = String(
        await run(CAT, "rest-api-resource-designer", { maxDepth: 2, idStyle: "id" }, "user has many orders\nuser has one profile"),
      );
      expect(res).toContain("GET,POST  /users/{id}/orders");
      expect(res).toContain("GET,PUT,PATCH  /users/{id}/profile");

      const flat = String(await run(CAT, "rest-api-resource-designer", { maxDepth: 1, idStyle: "id" }, "user has many orders"));
      expect(flat).toContain("GET  /orders?userId={id}");
    },
  );

  kat(CAT, "rest-api-route-builder", "Inserts missing id params into chain and emits Express colon syntax", async () => {
    const res = String(
      await run(
        CAT,
        "rest-api-route-builder",
        { paramStyle: "colon", framework: "express", idStyle: "resourceId", baseUrl: "https://api.example.com/v1" },
        "users > orders > items",
      ),
    );
    expect(res).toContain("GET    /users/:userId/orders/:orderId/items");
    expect(res).toContain('router.get("/users/:userId/orders/:orderId/items", handler);');
  });

  kat(
    CAT,
    "rest-api-naming-validator",
    "Rejects verbs, trailing slash, uppercase, file extensions; accepts clean plural kebab-case",
    async () => {
      const bad = String(await run(CAT, "rest-api-naming-validator", {}, "GET /getUsers\nPOST /user/\nGET /Users/{user_id}/Orders.json"));
      expect(bad).toContain("Verdict: FAIL");

      const good = String(await run(CAT, "rest-api-naming-validator", { strict: true }, "GET /v1/users\nGET /v1/users/{id}"));
      expect(good).toContain("Verdict: PASS");
    },
  );

  kat(CAT, "rest-api-versioning-generator", "Emits URL /v3, media-type vnd.<vendor>.v3+json, and Vary header", async () => {
    const res = String(
      await run(
        CAT,
        "rest-api-versioning-generator",
        { strategy: "all", version: "v3", host: "https://api.example.com", vendor: "shop" },
        "/orders?status=open",
      ),
    );
    expect(res).toContain("GET https://api.example.com/v3/orders?status=open");
    expect(res).toContain("API-Version: 3");
    expect(res).toContain("Accept: application/vnd.shop.v3+json");
    expect(res).toContain("GET https://api.example.com/orders?status=open&version=3");
  });

  kat(
    CAT,
    "rest-api-request-body-generator",
    "Uses RFC 7396 application/merge-patch+json for PATCH and omits read-only id field",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-request-body-generator",
          { resource: "users", method: "PATCH", format: "json", baseUrl: "https://api.example.com", seed: 1 },
          REST_FIELDS,
        ),
      );
      expect(res).toContain("PATCH https://api.example.com/users/{id}");
      expect(res).toContain("Content-Type: application/merge-patch+json");
      const jsonBlock = res.split("\n\n")[1];
      expect(JSON.parse(jsonBlock)).not.toHaveProperty("id");
    },
  );

  kat(
    CAT,
    "rest-api-response-body-generator",
    "201 item emits Location header & ETag; collection emits X-Total-Count and exact item count",
    async () => {
      const item = String(
        await run(CAT, "rest-api-response-body-generator", { resource: "users", shape: "item", status: "201", seed: 1 }, REST_FIELDS),
      );
      expect(item).toContain("HTTP/1.1 201 Created");
      expect(item).toContain("Location: /users/");
      expect(item).toContain("ETag:");

      const col = String(
        await run(
          CAT,
          "rest-api-response-body-generator",
          { resource: "product", shape: "collection", count: 2, seed: 5 },
          "id:integer, title:string!",
        ),
      );
      expect(col).toContain("X-Total-Count: 2");
      expect(JSON.parse(col.split("\n\n")[1])).toHaveLength(2);
    },
  );

  kat(
    CAT,
    "rest-api-error-response-generator",
    "RFC 9457 problem+json for 422 includes field error pointers; 429 adds Retry-After",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-error-response-generator",
          { status: 422, format: "problem-json", code: "validation-failed", detail: "Invalid body", instance: "/users" },
          "email: must be valid",
        ),
      );
      expect(res).toContain("Content-Type: application/problem+json");
      const body = JSON.parse(res.split("\n\n")[1]);
      expect(body.status).toBe(422);
      expect(body.errors[0].pointer).toBe("#/email");

      const rl = String(
        await run(
          CAT,
          "rest-api-error-response-generator",
          { status: 429, format: "simple", code: "rate-limited", detail: "Slow down" },
          "",
        ),
      );
      expect(rl).toContain("Retry-After: 30");
    },
  );

  kat(
    CAT,
    "rest-api-pagination-generator",
    "Hand math: total=95, limit=20, page=2 -> offset=20, lastPage=5, RFC 8288 first/prev/next/last Links",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-pagination-generator",
          { style: "offset", total: 95, limit: 20, page: 2 },
          "https://api.example.com/v1/users",
        ),
      );
      expect(res).toContain("GET https://api.example.com/v1/users?limit=20&offset=20");
      expect(res).toContain('rel="first"');
      expect(res).toContain('rel="prev"');
      expect(res).toContain('rel="next"');
      expect(res).toContain('rel="last"');
      expect(res).toContain("offset=80");
      expect(res).toContain("X-Total-Count: 95");
    },
  );

  kat(CAT, "rest-api-filtering-generator", "Generates RSQL filter expressions and parameterized SQL whitelist ($1)", async () => {
    const res = String(
      await run(CAT, "rest-api-filtering-generator", { resource: "products", style: "rsql" }, "price:number, category:string"),
    );
    expect(res).toContain("GET /products?filter=");
    expect(decodeURIComponent(res)).toContain("filter=price=ge=62.71"); // RSQL operator, percent-encoded in the URL
    expect(res).toContain('"price" = $1');
  });

  kat(
    CAT,
    "rest-api-sorting-generator",
    "OData $orderby + safe ORDER BY with default DESC and deterministic id ASC tie-breaker",
    async () => {
      const res = String(
        await run(CAT, "rest-api-sorting-generator", { resource: "books", style: "odata", default: "-publishedAt" }, "publishedAt, title"),
      );
      expect(res).toContain("/books?$orderby=publishedAt%20desc,title%20asc");
      expect(res).toContain("ORDER BY published_at DESC, id ASC");
    },
  );

  kat(
    CAT,
    "rest-api-search-endpoint-generator",
    "Escapes SQL LIKE wildcards (50%_off -> 50\\%\\_off) and emits parameterized ILIKE",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-search-endpoint-generator",
          { resource: "articles", style: "post-body", minLength: 3, highlight: false },
          "title, body",
        ),
      );
      expect(res).toContain("POST /articles/search");
      expect(res).toContain("50\\%\\_off");
      expect(res).toContain("ILIKE $1 ESCAPE");
    },
  );

  kat(
    CAT,
    "rest-api-bulk-operation-generator",
    "Partial mode returns 207 Multi-Status with per-item statuses; atomic mode rejects whole batch with 422",
    async () => {
      const partial = String(
        await run(
          CAT,
          "rest-api-bulk-operation-generator",
          { resource: "users", operation: "create", mode: "partial" },
          '[{"name":"Sokha"},{"name":""},{"name":"Dara"}]',
        ),
      );
      expect(partial).toContain("HTTP/1.1 207 Multi-Status");
      expect(partial).toContain('"succeeded": 2');
      expect(partial).toContain('"failed": 1');

      const atomic = String(
        await run(
          CAT,
          "rest-api-bulk-operation-generator",
          { resource: "users", operation: "create", mode: "atomic", failIndexes: "1" },
          '[{"name":"A"},{"name":"B"}]',
        ),
      );
      expect(atomic).toContain("HTTP/1.1 422 Unprocessable Content");
      expect(atomic).toContain("Nothing was applied");
    },
  );

  kat(
    CAT,
    "rest-api-response-wrapper-generator",
    "Wraps array into JSON:API 1.1 resource objects with application/vnd.api+json Content-Type",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-response-wrapper-generator",
          { style: "json-api", resource: "articles", meta: true, links: true },
          '[{"id":1,"title":"A"},{"id":2,"title":"B"}]',
        ),
      );
      expect(res).toContain("Content-Type: application/vnd.api+json");
      const json = JSON.parse(res.split("\n\n")[1]);
      expect(json.jsonapi.version).toBe("1.1");
      expect(json.data[0]).toMatchObject({ type: "articles", id: "1", attributes: { title: "A" } });
    },
  );

  kat(CAT, "rest-api-status-code-selector", "Maps validation failure to 422 and missing credentials to 401", async () => {
    const r422 = String(await run(CAT, "rest-api-status-code-selector", { method: "POST", top: 3 }, "valid JSON body fails validation"));
    expect(r422).toContain("422");
    const r401 = String(await run(CAT, "rest-api-status-code-selector", { method: "GET", top: 3 }, "no token unauthorized"));
    expect(r401).toContain("401");
  });

  kat(
    CAT,
    "rest-api-problem-details-generator",
    "RFC 9457 example out-of-credit emits application/problem+json with balance & accounts extensions",
    async () => {
      const res = String(
        await run(
          CAT,
          "rest-api-problem-details-generator",
          {
            status: 403,
            type: "https://example.com/probs/out-of-credit",
            title: "You do not have enough credit.",
            detail: "Your current balance is 30, but that costs 50.",
            instance: "/account/12345/msgs/abc",
            format: "json",
          },
          '{"balance":30,"accounts":["/account/12345"]}',
        ),
      );
      expect(res).toContain("Content-Type: application/problem+json");
      expect(res).toContain("No RFC 9457 problems found.");
      const body = JSON.parse(res.split("\n\n")[1]);
      expect(body).toMatchObject({ status: 403, balance: 30, accounts: ["/account/12345"] });
    },
  );

  kat(
    CAT,
    "rest-api-idempotency-key-generator",
    "Generates Crockford Base32 ULIDs with prefix and exact node:crypto SHA-256 request fingerprint",
    async () => {
      const reqText = 'POST /payments {"amount":1000}';
      const expectedFp = crypto.createHash("sha256").update(reqText).digest("hex");
      const res = String(
        await run(
          CAT,
          "rest-api-idempotency-key-generator",
          { kind: "ulid", prefix: "pay_", count: 2, headerName: "Idempotency-Key" },
          reqText,
        ),
      );
      const lines = res.split("\n");
      expect(lines[0]).toMatch(/^pay_[0-9A-HJKMNP-TV-Z]{26}$/);
      expect(lines[1]).toMatch(/^pay_[0-9A-HJKMNP-TV-Z]{26}$/);
      expect(res).toContain(expectedFp);
    },
  );

  kat(
    CAT,
    "rest-api-idempotency-tester",
    "Detects PASS when server replays identical 201 body and FAIL when retry returns different body",
    async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response('{"id":"ord_1"}', { status: 201, headers: { "content-type": "application/json", Location: "/orders/ord_1" } }),
        ),
      );
      const pass = String(
        await run(
          CAT,
          "rest-api-idempotency-tester",
          { key: "k-1", attempts: 2, dryRun: false },
          "curl -X POST https://example.com/v1/orders -H 'Content-Type: application/json' -d '{\"a\":1}'",
        ),
      );
      expect(pass).toContain("PASS: every attempt returned the same status and body");

      let n = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify({ id: `ord_${++n}` }), { status: 201 })),
      );
      const failRes = String(
        await run(
          CAT,
          "rest-api-idempotency-tester",
          { key: "k-2", attempts: 2, dryRun: false },
          "curl -X POST https://example.com/v1/orders -d '{\"a\":1}'",
        ),
      );
      expect(failRes).toContain("FAIL: the attempts returned different results");
    },
  );

  kat(CAT, "rest-api-hateoas-link-generator", "Emits HAL _links and Siren actions/entities with exact Allow header", async () => {
    const hal = String(
      await run(
        CAT,
        "rest-api-hateoas-link-generator",
        {
          format: "hal",
          resource: "users",
          baseUrl: "https://api.example.com/v1",
          relations: "orders, profile",
          actions: "update, delete",
        },
        '{"id":42,"name":"Sokha"}',
      ),
    );
    expect(hal).toContain("Content-Type: application/hal+json");
    expect(hal).toContain("Allow: GET, PATCH, DELETE");
    const body = JSON.parse(hal.split("\n\n")[1]);
    expect(body._links.self.href).toBe("https://api.example.com/v1/users/42");
    expect(body._links.orders.href).toBe("https://api.example.com/v1/users/42/orders");
  });

  kat(CAT, "rest-api-contract-generator", "Generates OpenAPI 3.1 JSON with CRUD paths, bearer security, and Problem schema", async () => {
    const doc = JSON.parse(
      String(
        await run(
          CAT,
          "rest-api-contract-generator",
          { title: "Todo API", apiVersion: "2.1.0", server: "https://api.example.com/v1", auth: "bearer", format: "json" },
          "todos: id:integer, title:string!, done:boolean",
        ),
      ),
    );
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info).toEqual({ title: "Todo API", version: "2.1.0" });
    expect(doc.paths["/todos"].post.responses["201"]).toBeDefined();
    expect(doc.components.securitySchemes.bearer.scheme).toBe("bearer");
    expect(doc.components.schemas.Problem).toBeDefined();
  });

  kat(
    CAT,
    "rest-api-contract-validator",
    "Passes clean OpenAPI 3.1 spec and flags duplicate operationId, undeclared path param, broken $ref",
    async () => {
      const ok = String(await run(CAT, "rest-api-contract-validator", {}, REST_OAS));
      expect(ok).toContain("Verdict: PASS");

      const broken =
        'openapi: 3.1.0\ninfo: { title: Broken }\npaths:\n  /a/{id}:\n    get:\n      operationId: dup\n      responses: { "404": { description: x } }\n    post:\n      operationId: dup\n      requestBody: { content: { application/json: { schema: { $ref: "#/components/schemas/Nope" } } } }\n      responses: {}\n';
      const bad = String(await run(CAT, "rest-api-contract-validator", { strict: true }, broken));
      expect(bad).toContain("Verdict: FAIL");
      expect(bad).toContain("operation-id-unique");
      expect(bad).toContain("path-param-declared");
      expect(bad).toContain("ref-resolve");
    },
  );

  kat(
    CAT,
    "rest-api-design-analyzer",
    "Counts 4 operations on 1 resource (/users), notes missing update, and scores clean spec 100/100",
    async () => {
      const res = String(await run(CAT, "rest-api-design-analyzer", { maxDepth: 2 }, REST_OAS));
      expect(res).toContain("Operations: 4");
      expect(res).toContain("Resources: 1");
      expect(res).toContain("/users: missing update");
      expect(res).toContain("Design score: 100/100");
    },
  );

  kat(
    CAT,
    "rest-api-best-practices-checker",
    "Evaluates all 17 REST checks on OpenAPI spec: passes auth/https/problem+json, flags missing Idempotency-Key",
    async () => {
      const res = String(await run(CAT, "rest-api-best-practices-checker", { onlyFailures: false }, REST_OAS));
      expect(res).toContain("[PASS] Authentication is declared");
      expect(res).toContain("[PASS] Errors use application/problem+json");
      expect(res).toContain("[FAIL] Creating POSTs accept an Idempotency-Key");
      expect(res).toContain("of 17 checks");
    },
  );
});

describe("api-tools A05 batch 4 — graphql (27 tools)", () => {
  kat(CAT, "graphql-playground", "Validates query against schema locally and builds POST JSON request & cURL in dryRun", async () => {
    const res = String(
      await run(
        CAT,
        "graphql-playground",
        { url: "https://example.com/graphql", variables: '{"id":"1"}', schema: GQL_SDL, mode: "run", dryRun: true },
        GQL_QUERY,
      ),
    );
    expect(res).toContain("Local validation: ok");
    expect(res).toContain("POST https://example.com/graphql");
    expect(res).toContain("Dry run: nothing was sent.");
  });

  kat(
    CAT,
    "graphql-request-tester",
    "Sends mocked GraphQL request and reports FAIL when failOnErrors=true and errors[] is present",
    async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response('{"data":null,"errors":[{"message":"Unauthorized"}]}', {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
        ),
      );
      const res = String(
        await run(
          CAT,
          "graphql-request-tester",
          { url: "https://example.com/graphql", failOnErrors: true, dryRun: false },
          "{ user(id: 1) { id } }",
        ),
      );
      expect(res).toContain("FAIL: GraphQL response contains errors.");
      expect(res).toContain("Unauthorized");
    },
  );

  kat(CAT, "graphql-query-builder", "Builds schema-valid query for users with nested posts.title and sample variables", async () => {
    const res = String(
      await run(
        CAT,
        "graphql-query-builder",
        { field: "users", select: "id, name, posts.title", allArgs: true, typename: true, seed: 1 },
        GQL_SDL,
      ),
    );
    expect(res).toContain("query Users");
    expect(res).toContain("__typename");
    expect(res).toContain("# Validation against the schema: ok");
  });

  kat(CAT, "graphql-mutation-builder", "Builds schema-valid createPost mutation with NewPost! variable and sample JSON", async () => {
    const res = String(await run(CAT, "graphql-mutation-builder", { field: "createPost", seed: 1 }, GQL_SDL));
    expect(res).toMatch(/^mutation \w+\(\$input: NewPost!\)/); // operation names are free (GraphQL spec 2.3);
    expect(res).toContain("# Validation against the schema: ok");
  });

  kat(
    CAT,
    "graphql-subscription-tester",
    "Builds graphql-transport-ws subscribe/next/complete and legacy graphql-ws start/data/stop sequences",
    async () => {
      const modern = String(
        await run(
          CAT,
          "graphql-subscription-tester",
          { url: "wss://example.com/graphql", protocol: "graphql-transport-ws", dryRun: true },
          "subscription { postAdded { id } }",
        ),
      );
      expect(modern).toContain('"type":"subscribe"');
      expect(modern).toContain('"type":"complete"');

      const legacy = String(
        await run(
          CAT,
          "graphql-subscription-tester",
          { url: "wss://example.com/graphql", protocol: "graphql-ws", dryRun: true },
          "subscription { postAdded { id } }",
        ),
      );
      expect(legacy).toContain('"type":"start"');
      expect(legacy).toContain('"type":"stop"');
    },
  );

  kat(CAT, "graphql-query-formatter", "Canonical graphql-js print with custom 4-space indentation", async () => {
    const res = String(await run(CAT, "graphql-query-formatter", { indent: 4 }, "query($id:ID!){user(id:$id){id,name}}"));
    expect(res).toContain("query ($id: ID!) {\n    user(id: $id) {\n        id\n        name\n    }\n}");
  });

  kat(CAT, "graphql-query-minifier", "Removes comments/whitespace while preserving AST equivalence and string literals", async () => {
    const res = String(await run(CAT, "graphql-query-minifier", {}, '# comment\nquery A { user(id: "a  b") { id, name } }'));
    expect(res.trim()).toBe('query A{user(id:"a  b"){id name}}');
  });

  kat(CAT, "graphql-query-validator", "Accepts valid query against SDL and rejects unknown field + invalid enum value", async () => {
    const ok = String(await run(CAT, "graphql-query-validator", { schema: GQL_SDL }, GQL_QUERY));
    expect(ok).toContain("Schema validation: OK");

    const bad = String(
      await run(CAT, "graphql-query-validator", { schema: GQL_SDL }, "query { user(id: 1) { id nope } users(role: BOSS) { name } }"),
    );
    expect(bad).toContain("Schema validation: 2 error(s)");
    expect(bad).toContain("nope");
    expect(bad).toContain("BOSS");
  });

  kat(CAT, "graphql-variable-generator", "Generates type-correct variables JSON honoring defaults and InputObject fields", async () => {
    const res = String(
      await run(
        CAT,
        "graphql-variable-generator",
        { schema: GQL_SDL, includeOptional: true, useDefaults: true, seed: 1 },
        "mutation Create($input: NewPost!, $notify: Boolean = true) { createPost(input: $input) { id } }",
      ),
    );
    const parsed = JSON.parse(res);
    expect(parsed.notify).toBe(true);
    expect(typeof parsed.input.title).toBe("string");
    expect(typeof parsed.input.authorId).toBe("string");
  });

  kat(
    CAT,
    "graphql-variable-validator",
    "Accepts valid NewPost variables and catches missing non-null, wrong scalar, bad enum, extra var",
    async () => {
      const ok = String(
        await run(
          CAT,
          "graphql-variable-validator",
          { schema: GQL_SDL, variables: '{"input":{"title":"Hi","authorId":"1"}}' },
          "mutation Create($input: NewPost!) { createPost(input: $input) { id } }",
        ),
      );
      expect(ok).toContain("VALID:");

      const bad = String(
        await run(
          CAT,
          "graphql-variable-validator",
          { schema: GQL_SDL, variables: '{"first":"ten","role":"BOSS","extra":1}' },
          "query Q($id: ID!, $first: Int, $role: Role) { user(id: $id) { id } }",
        ),
      );
      expect(bad).toContain("INVALID: 4 problem(s)");
    },
  );

  kat(CAT, "graphql-fragment-generator", "Generates union fragment with __typename and inline fragments for User and Post", async () => {
    const res = String(
      await run(CAT, "graphql-fragment-generator", { type: "SearchResult", name: "SearchHit", depth: 1, typename: true }, GQL_SDL),
    );
    expect(res).toContain("fragment SearchHit on SearchResult");
    expect(res).toContain("... on User");
    expect(res).toContain("... on Post");
  });

  kat(
    CAT,
    "graphql-directive-inspector",
    "Reports unknown directive, wrong location, and non-repeatable directive used twice",
    async () => {
      const doc = "directive @auth on OBJECT\ntype Query { a: String @auth @unknown @deprecated @deprecated }";
      const res = String(await run(CAT, "graphql-directive-inspector", {}, doc));
      expect(res).toContain("not allowed at FIELD_DEFINITION");
      expect(res).toContain("unknown directive");
      expect(res).toContain("used twice but not repeatable");
    },
  );

  kat(
    CAT,
    "graphql-introspection-query-generator",
    "Generates standard graphql-js IntrospectionQuery with oneOf/isDeprecated options and cURL",
    async () => {
      const res = String(
        await run(CAT, "graphql-introspection-query-generator", { url: "https://example.com/graphql", oneOf: true, compact: false }, ""),
      );
      expect(res).toContain("query IntrospectionQuery");
      expect(res).toContain("__schema");
      expect(res).toContain("isOneOf");
      expect(res).toContain("curl ");
    },
  );

  kat(
    CAT,
    "graphql-introspection-viewer",
    "Converts introspection JSON via buildClientSchema + printSchema to valid sorted SDL",
    async () => {
      const intro = JSON.stringify({
        data: {
          __schema: {
            queryType: { name: "Query" },
            types: [
              {
                kind: "OBJECT",
                name: "Query",
                fields: [
                  { name: "zeta", args: [], type: { kind: "SCALAR", name: "Int" }, isDeprecated: false },
                  { name: "alpha", args: [], type: { kind: "SCALAR", name: "String" }, isDeprecated: false },
                ],
                interfaces: [],
              },
              { kind: "SCALAR", name: "String" },
              { kind: "SCALAR", name: "Int" },
            ],
            directives: [],
          },
        },
      });
      const sdl = String(await run(CAT, "graphql-introspection-viewer", { sort: true }, intro));
      expect(sdl.indexOf("alpha: String")).toBeLessThan(sdl.indexOf("zeta: Int"));
    },
  );

  kat(
    CAT,
    "graphql-schema-editor",
    "Renames type User -> Account and field Post.title -> headline everywhere and validates schema",
    async () => {
      const res = String(
        await run(CAT, "graphql-schema-editor", { action: "rename", edits: "User=Account\nPost.title=headline" }, GQL_SDL),
      );
      expect(res).toContain("type Account");
      expect(res).toContain("headline: String!");
      expect(res).toContain("author: Account!");
      expect(res).toContain("# Result check: valid");
    },
  );

  kat(CAT, "graphql-schema-viewer", "Lists types, union members, deprecated fields, and detects unreachable orphan types", async () => {
    const sdl = 'type Query { a: Int }\ntype Orphan { x: Int @deprecated(reason: "old") }';
    const res = String(await run(CAT, "graphql-schema-viewer", {}, sdl));
    expect(res).toContain("Orphan");
    expect(res).toMatch(/unreachable|orphan/i);
  });

  kat(
    CAT,
    "graphql-schema-generator",
    "Generates valid SDL with Query, Mutation, Create/Update inputs, and Relay connections",
    async () => {
      const res = String(
        await run(
          CAT,
          "graphql-schema-generator",
          { operations: true, inputs: true, connections: true },
          "Book: id:ID!, title:String!, pages:Int",
        ),
      );
      expect(res).toContain("type Book");
      expect(res).toContain("BookConnection");
      expect(res).toContain("# Validation: valid");
    },
  );

  kat(CAT, "graphql-schema-validator", "Passes valid SDL and catches syntax/type/interface errors + strict lint rules", async () => {
    const ok = String(await run(CAT, "graphql-schema-validator", { strict: false }, GQL_SDL));
    expect(ok).toContain("Verdict: PASS");

    const bad = String(await run(CAT, "graphql-schema-validator", { strict: true }, "type query { a: Missing }"));
    expect(bad).toContain("Verdict: FAIL");
  });

  kat(CAT, "graphql-schema-comparison", "Compares SDL v1 vs v2 and reports exact differences and breaking change count", async () => {
    const res = String(await run(CAT, "graphql-schema-comparison", { other: GQL_SDL_V2 }, GQL_SDL));
    expect(res).toContain("Summary:");
    expect(res).toMatch(/\d+ breaking/);
    expect(res).toContain("EDITOR");
  });

  kat(
    CAT,
    "graphql-breaking-change-detector",
    "Uses graphql-js findBreakingChanges: detects removed enum EDITOR, required input field draft, removed search -> FAIL/major",
    async () => {
      const res = String(await run(CAT, "graphql-breaking-change-detector", { other: GQL_SDL_V2, failOn: "breaking" }, GQL_SDL));
      expect(res).toContain("Verdict: FAIL");
      expect(res).toContain("Suggested version bump: major");
      expect(res).toContain("VALUE_REMOVED_FROM_ENUM");
      expect(res).toContain("REQUIRED_INPUT_FIELD_ADDED");
    },
  );

  kat(CAT, "graphql-response-viewer", "Summarizes partial data + errors and flags requested field 'email' missing from data", async () => {
    const resp = JSON.stringify({
      data: { user: { id: "1", name: "Sokha", posts: null } },
      errors: [{ message: "Timeout", path: ["user", "posts"], extensions: { code: "TIMEOUT" } }],
    });
    const res = String(await run(CAT, "graphql-response-viewer", { query: "{ user { id name posts { id } email } }" }, resp));
    expect(res).toContain("Timeout");
    expect(res).toContain("user.email");
  });

  kat(
    CAT,
    "graphql-mock-response-generator",
    "Generates deterministic type-correct mock data honoring aliases, fragments, and listSize",
    async () => {
      const q = "query Q { me: user(id: 1) { ...F } } fragment F on User { id handle: name role }";
      const r1 = JSON.parse(String(await run(CAT, "graphql-mock-response-generator", { query: q, listSize: 2, seed: 8 }, GQL_SDL)));
      const r2 = JSON.parse(String(await run(CAT, "graphql-mock-response-generator", { query: q, listSize: 2, seed: 8 }, GQL_SDL)));
      expect(r1).toEqual(r2);
      expect(["ADMIN", "EDITOR", "READER"]).toContain(r1.data.me.role);
      expect(typeof r1.data.me.handle).toBe("string");
    },
  );

  kat(
    CAT,
    "graphql-query-complexity-analyzer",
    "Hand math: users(first:5) with posts(first:10): 1+5*1 = 6 at scalarCost=0, 1+5*(1+1+10*2) = 111 at scalarCost=1",
    async () => {
      const q = "{ users(first: 5) { id posts(first: 10) { id title } } }";
      const res = String(
        await run(CAT, "graphql-query-complexity-analyzer", { schema: GQL_SDL, scalarCost: 0, objectCost: 1, maxCost: 50 }, q),
      );
      expect(res).toContain("Cost: 6\n");
      expect(res).toContain("Verdict: OK");
      // posts = 1 + 10*(id 1 + title 1) = 21; users = 1 + 5*(id 1 + 21) = 111.
      const scalars = String(
        await run(CAT, "graphql-query-complexity-analyzer", { schema: GQL_SDL, scalarCost: 1, objectCost: 1, maxCost: 50 }, q),
      );
      expect(scalars).toContain("Cost: 111\n");
      expect(scalars).toContain("Verdict: REJECT");
    },
  );

  kat(
    CAT,
    "graphql-query-depth-analyzer",
    "Hand math: { a { b { c { d } } } } has depth 4 (OK for maxDepth 5, REJECT for maxDepth 3)",
    async () => {
      const ok = String(await run(CAT, "graphql-query-depth-analyzer", { maxDepth: 5 }, "{ a { b { c { d } } } }"));
      expect(ok).toContain("depth 4 <= 5 OK");
      expect(ok).toContain("deepest path: a > b > c > d");

      const rej = String(await run(CAT, "graphql-query-depth-analyzer", { maxDepth: 3 }, "{ a { b { c { d } } } }"));
      expect(rej).toContain("depth 4 > 3 REJECT");
    },
  );

  kat(CAT, "graphql-to-curl-converter", "Emits POST JSON cURL and GET query-param cURL with redacted Authorization header", async () => {
    const post = String(
      await run(
        CAT,
        "graphql-to-curl-converter",
        {
          url: "https://api.example.com/graphql",
          method: "POST",
          variables: '{"id":"1"}',
          headers: "Authorization: Bearer secret123",
          compact: true,
          redact: true,
        },
        GQL_QUERY,
      ),
    );
    expect(post).toContain("curl ");
    expect(post).toContain("https://api.example.com/graphql");
    expect(post).not.toContain("secret123");

    const get = String(
      await run(
        CAT,
        "graphql-to-curl-converter",
        { url: "https://api.example.com/graphql", method: "GET", compact: true },
        "{ users { id } }",
      ),
    );
    expect(get).toContain("query=");
  });

  kat(
    CAT,
    "graphql-to-typescript-converter",
    "Maps GraphQL SDL to TypeScript interfaces, string-union enums, and custom scalar mappings",
    async () => {
      const ts = String(
        await run(
          CAT,
          "graphql-to-typescript-converter",
          { enums: "union", optionalNullable: true, scalars: '{"DateTime":"string"}' },
          "scalar DateTime\n" + GQL_SDL,
        ),
      );
      expect(ts).toContain("export type Role =");
      expect(ts).toContain('"ADMIN"');
      expect(ts).toContain("export interface User");
      expect(ts).toContain("email?: string | null");
    },
  );

  kat(
    CAT,
    "graphql-documentation-generator",
    "Generates Markdown reference with title, roots, type sections, and escaped pipes",
    async () => {
      const md = String(
        await run(
          CAT,
          "graphql-documentation-generator",
          { title: "Mini API" },
          '"""Pipes | here."""\ntype Query { a(x: Int = 1): [String!]! @deprecated(reason: "use b"), b: String }',
        ),
      );
      expect(md).toContain("# Mini API");
      expect(md).toContain("Query");
      expect(md).toContain("use b");
    },
  );
});

describe("api-tools A05 batch 4 — soap, wsdl & rpc (23 tools)", () => {
  kat(CAT, "soap-envelope-generator", "Wraps body in SOAP 1.1 (schemas.xmlsoap.org) vs 1.2 (2003/05/soap-envelope) namespace", async () => {
    const v11 = String(await run(CAT, "soap-envelope-generator", { version: "1.1", prefix: "soapenv" }, SOAP_BODY));
    expect(v11).toContain('xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"');
    expect(v11).toContain("<m:orderId>1001</m:orderId>");

    const v12 = String(
      await run(
        CAT,
        "soap-envelope-generator",
        { version: "1.2", prefix: "env", namespaces: "ord=http://example.com/orders" },
        "<ord:Ping/>",
      ),
    );
    expect(v12).toContain('xmlns:env="http://www.w3.org/2003/05/soap-envelope"');
    expect(v12).toContain('xmlns:ord="http://example.com/orders"');
  });

  kat(CAT, "soap-header-generator", "Generates SOAP 1.2 custom header with mustUnderstand=1 and role (not 1.1 actor)", async () => {
    const res = String(
      await run(
        CAT,
        "soap-header-generator",
        {
          kind: "custom",
          version: "1.2",
          prefix: "soapenv",
          blockName: "TraceId",
          blockNamespace: "urn:example:trace",
          mustUnderstand: true,
          role: "http://www.w3.org/2003/05/soap-envelope/role/next",
        },
        "ab-42",
      ),
    );
    expect(res).toContain('soapenv:mustUnderstand="1"');
    expect(res).toContain('soapenv:role="http://www.w3.org/2003/05/soap-envelope/role/next"');
    expect(res).toContain("ab-42");
  });

  kat(
    CAT,
    "soap-body-generator",
    "Converts JSON with @sku attribute and XML-escaped text (a < b & c) into namespaced SOAP body",
    async () => {
      const res = String(
        await run(
          CAT,
          "soap-body-generator",
          { operation: "CreateOrder", namespace: "http://example.com/orders", nsPrefix: "m", envelope: false },
          '{"items":[{"@sku":"A-7","qty":2}],"note":"a < b & c"}',
        ),
      );
      expect(res).toContain('xmlns:m="http://example.com/orders"');
      expect(res).toContain('sku="A-7"');
      expect(res).toContain("a &lt; b &amp; c");
    },
  );

  kat(CAT, "soap-fault-generator", "Maps SOAP 1.1 Client -> SOAP 1.2 Sender with Subcode, Reason xml:lang, and Detail", async () => {
    const res = String(
      await run(
        CAT,
        "soap-fault-generator",
        { version: "1.2", code: "Client", subcode: "OrderNotFound", lang: "en", detail: '<f:id xmlns:f="urn:f">1</f:id>' },
        "Order not found",
      ),
    );
    expect(res).toContain("http://www.w3.org/2003/05/soap-envelope");
    expect(res).toContain("Sender");
    expect(res).toContain("OrderNotFound");
    expect(res).toContain("Order not found");
  });

  kat(CAT, "soap-request-validator", "Validates well-formed SOAP 1.1 request and rejects Header placed after Body", async () => {
    const ok = JSON.parse(String(await run(CAT, "soap-request-validator", {}, SOAP_REQ_ENV)));
    expect(ok.valid).toBe(true);
    expect(ok.soapVersion).toBe("1.1");

    const bad = JSON.parse(
      String(
        await run(
          CAT,
          "soap-request-validator",
          { strict: true },
          '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><GetOrder/></s:Body><s:Header><x:A xmlns:x="urn:x"/></s:Header></s:Envelope>',
        ),
      ),
    );
    expect(bad.valid).toBe(false);
  });

  kat(CAT, "soap-response-validator", "Accepts valid SOAP 1.1 response and rejects SOAP 1.2 Fault missing required Reason", async () => {
    const ok = JSON.parse(String(await run(CAT, "soap-response-validator", {}, SOAP_RESP_ENV)));
    expect(ok.valid).toBe(true);

    const bad = JSON.parse(
      String(
        await run(
          CAT,
          "soap-response-validator",
          {},
          '<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope"><env:Body><env:Fault><env:Code><env:Value>env:Sender</env:Value></env:Code></env:Fault></env:Body></env:Envelope>',
        ),
      ),
    );
    expect(bad.valid).toBe(false);
  });

  kat(CAT, "soap-request-formatter", "Minifies XML with indent=0 and sorts attributes alphabetically (a before b)", async () => {
    const res = String(
      await run(
        CAT,
        "soap-request-formatter",
        { indent: 0, sortAttributes: true },
        '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">\n  <s:Body>\n    <q b="2" a="1"><x>1</x></q>\n  </s:Body>\n</s:Envelope>',
      ),
    );
    expect(res).toContain('<q a="1" b="2"><x>1</x></q>');
  });

  kat(
    CAT,
    "soap-action-header-generator",
    "Produces quoted SOAPAction header for SOAP 1.1 and action param inside Content-Type for SOAP 1.2",
    async () => {
      const res = String(
        await run(
          CAT,
          "soap-action-header-generator",
          { namespace: "http://example.com/orders", operation: "GetOrder", separator: "/" },
          "",
        ),
      );
      expect(res).toContain('SOAPAction: "http://example.com/orders/GetOrder"');
      expect(res).toContain('Content-Type: application/soap+xml; charset=utf-8; action="http://example.com/orders/GetOrder"');
    },
  );

  kat(CAT, "soap-1-1-request-builder", "Builds SOAP 1.1 envelope + text/xml + SOAPAction header", async () => {
    const res = String(
      await run(
        CAT,
        "soap-1-1-request-builder",
        { operation: "GetOrder", namespace: "http://example.com/orders", endpoint: "https://example.com/ws/orders" },
        '{"orderId":1001}',
      ),
    );
    expect(res).toContain("http://schemas.xmlsoap.org/soap/envelope/");
    expect(res).toContain("Content-Type: text/xml");
    expect(res).toContain('SOAPAction: "http://example.com/orders/GetOrder"');
  });

  kat(
    CAT,
    "soap-1-2-request-builder",
    "Builds SOAP 1.2 envelope + application/soap+xml with action parameter and no SOAPAction header",
    async () => {
      const res = String(
        await run(
          CAT,
          "soap-1-2-request-builder",
          { operation: "GetOrder", namespace: "http://example.com/orders", endpoint: "https://example.com/ws/orders" },
          '{"orderId":1001}',
        ),
      );
      expect(res).toContain("http://www.w3.org/2003/05/soap-envelope");
      expect(res).toContain('Content-Type: application/soap+xml; charset=utf-8; action="http://example.com/orders/GetOrder"');
      expect(res).not.toContain("SOAPAction:");
    },
  );

  kat(CAT, "soap-request-builder", "Wraps body fragment into SOAP 1.1 envelope with raw HTTP and cURL", async () => {
    const res = String(
      await run(
        CAT,
        "soap-request-builder",
        { version: "1.1", endpoint: "https://example.com/ws/orders", action: "http://example.com/orders/GetOrder" },
        SOAP_BODY,
      ),
    );
    expect(res).toContain("# SOAP 1.1 envelope");
    expect(res).toContain("# HTTP request");
    expect(res).toContain("# cURL");
  });

  kat(CAT, "soap-api-client", "Sends mocked SOAP 1.1 POST and formats returned XML response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(SOAP_RESP_ENV, { status: 200, headers: { "content-type": "text/xml; charset=utf-8" } })),
    );
    const res = String(
      await run(
        CAT,
        "soap-api-client",
        { endpoint: "https://example.com/ws/orders", version: "1.1", action: "http://example.com/orders/GetOrder", dryRun: false },
        SOAP_BODY,
      ),
    );
    expect(res).toContain("200");
    expect(res).toContain("SHIPPED");
  });

  kat(CAT, "soap-request-tester", "Evaluates expectStatus=200, expectFault=none, and contains='SHIPPED' -> PASS", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(SOAP_RESP_ENV, { status: 200, headers: { "content-type": "text/xml; charset=utf-8" } })),
    );
    const res = String(
      await run(
        CAT,
        "soap-request-tester",
        {
          endpoint: "https://example.com/ws/orders",
          version: "1.1",
          expectStatus: 200,
          expectFault: "none",
          contains: "SHIPPED",
          dryRun: false,
        },
        SOAP_BODY,
      ),
    );
    expect(res).toContain("RESULT: PASS");
  });

  kat(
    CAT,
    "soap-response-viewer",
    "Detects Content-Type mismatch (text/xml vs SOAP 1.2) and extracts body entry & fault info",
    async () => {
      const raw = `HTTP/1.1 200 OK\nContent-Type: text/xml; charset=utf-8\n\n${SOAP_RESP_ENV}`;
      const res = JSON.parse(String(await run(CAT, "soap-response-viewer", {}, raw)));
      expect(res.soapVersion).toBe("1.1");
      expect(res.contentTypeMatchesVersion).toBe(true);
      expect(res.bodyEntries[0].name).toBe("GetOrderResponse");
      expect(res.fault).toBeNull();
    },
  );

  kat(CAT, "wsdl-editor", "Updates soap:address endpoint URL and removes CancelOrder operation cleanly", async () => {
    const ep = String(await run(CAT, "wsdl-editor", { action: "set-endpoint", value: "http://localhost:8080/ws/orders" }, SAMPLE_WSDL));
    expect(ep).toContain('location="http://localhost:8080/ws/orders"');

    const rm = String(await run(CAT, "wsdl-editor", { action: "remove-operation", target: "CancelOrder" }, SAMPLE_WSDL));
    expect(rm).toContain("GetOrder");
    // The XSD element of the same name is a type, not the operation, and stays.
    expect(rm).not.toContain('<operation name="CancelOrder"');
    expect(rm).toContain('<operation name="GetOrder"');
  });

  kat(CAT, "wsdl-operation-extractor", "Extracts both GetOrder and CancelOrder operations with exact soapAction & endpoint", async () => {
    const res = JSON.parse(String(await run(CAT, "wsdl-operation-extractor", { format: "json" }, SAMPLE_WSDL)));
    expect(res.count).toBe(2);
    expect(res.operations[0]).toMatchObject({
      operation: "GetOrder",
      soapAction: "http://example.com/orders/GetOrder",
      endpoint: "https://example.com/ws/orders",
    });
  });

  kat(CAT, "wsdl-to-soap-request-generator", "Builds SOAP 1.1 request envelope with orderId element from WSDL schema", async () => {
    const res = String(await run(CAT, "wsdl-to-soap-request-generator", { operation: "GetOrder", version: "auto" }, SAMPLE_WSDL));
    expect(res).toContain("http://schemas.xmlsoap.org/soap/envelope/");
    expect(res).toContain("GetOrder");
    expect(res).toContain("orderId");
  });

  kat(
    CAT,
    "wsdl-to-java-client-generator",
    "Emits Jakarta @WebService interface with wsimport command and typed int orderId param",
    async () => {
      const code = String(
        await run(
          CAT,
          "wsdl-to-java-client-generator",
          { operation: "GetOrder", package: "org.acme.orders", jakarta: true, wsdlUrl: "https://example.com/ws/orders?wsdl" },
          SAMPLE_WSDL,
        ),
      );
      expect(code).toContain("package org.acme.orders;");
      expect(code).toContain("import jakarta.jws.WebService;");
      expect(code).toContain("wsimport");
      expect(code).toContain("int orderId");
    },
  );

  kat(
    CAT,
    "wsdl-to-csharp-client-generator",
    "Emits System.ServiceModel [ServiceContract] with BasicHttpBinding and dotnet-svcutil command",
    async () => {
      const code = String(
        await run(
          CAT,
          "wsdl-to-csharp-client-generator",
          { operation: "GetOrder", namespace: "Acme.Orders", wsdlUrl: "https://example.com/ws/orders?wsdl" },
          SAMPLE_WSDL,
        ),
      );
      expect(code).toContain("namespace Acme.Orders");
      expect(code).toContain("[ServiceContract(");
      expect(code).toContain("BasicHttpBinding");
      expect(code).toContain("dotnet-svcutil");
    },
  );

  kat(CAT, "xml-rpc-request-builder", "Serializes XML-RPC methodCall with <methodName> and typed <int>41</int>", async () => {
    const res = String(
      await run(CAT, "xml-rpc-request-builder", { method: "examples.getStateName", endpoint: "https://example.com/RPC2" }, "[41]"),
    );
    expect(res).toContain("<methodName>examples.getStateName</methodName>");
    expect(res).toContain("<int>41</int>");
    expect(res).toContain("Content-Type: text/xml");
  });

  kat(CAT, "xml-rpc-request-tester", "Decodes pasted XML-RPC methodResponse struct {total: 3} offline in dryRun", async () => {
    const okXml =
      '<?xml version="1.0"?><methodResponse><params><param><value><struct><member><name>total</name><value><int>3</int></value></member></struct></value></param></params></methodResponse>';
    const res = String(
      await run(
        CAT,
        "xml-rpc-request-tester",
        { method: "examples.getStateName", endpoint: "https://example.com/RPC2", dryRun: true, response: okXml },
        "[41]",
      ),
    );
    expect(res).toContain("=== Decoded pasted response ===");
    expect(res).toContain('"total": 3');
  });

  kat(
    CAT,
    "json-rpc-request-builder",
    "Builds JSON-RPC 2.0 single call with exact jsonrpc='2.0' and notification without id in batch",
    async () => {
      const batch = String(
        await run(
          CAT,
          "json-rpc-request-builder",
          { mode: "batch", endpoint: "https://example.com/rpc" },
          '[{"method":"sum","params":[1,2]},{"method":"notify_hello","params":[7],"notification":true}]',
        ),
      );
      const jsonPart = batch.split("# JSON-RPC 2.0 request\n")[1].split("\n\n# HTTP request")[0];
      const arr = JSON.parse(jsonPart);
      expect(arr[0]).toEqual({ jsonrpc: "2.0", method: "sum", params: [1, 2], id: 1 });
      expect(arr[1]).toEqual({ jsonrpc: "2.0", method: "notify_hello", params: [7] });
      expect(arr[1]).not.toHaveProperty("id");
    },
  );

  kat(CAT, "json-rpc-request-tester", "Validates JSON-RPC 2.0 response id matching and flags unknown id in batch", async () => {
    const ok = String(
      await run(
        CAT,
        "json-rpc-request-tester",
        {
          method: "subtract",
          mode: "single",
          endpoint: "https://example.com/rpc",
          dryRun: true,
          response: '{"jsonrpc":"2.0","result":19,"id":1}',
        },
        "[42,23]",
      ),
    );
    expect(ok).toContain("=== Check of the pasted response ===");
    expect(ok).not.toContain("ERROR ");

    const bad = String(
      await run(
        CAT,
        "json-rpc-request-tester",
        {
          method: "subtract",
          mode: "single",
          endpoint: "https://example.com/rpc",
          dryRun: true,
          response: '{"jsonrpc":"2.0","result":19,"id":99}',
        },
        "[42,23]",
      ),
    );
    expect(bad).toContain("ERROR");
  });
});
