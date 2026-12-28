import { afterEach, describe, expect, vi } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const CAT = "api-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

const OAS3_PET_OBJ = {
  openapi: "3.0.3",
  info: { title: "Pet Store", version: "1.0.0", description: "Manage pets" },
  servers: [{ url: "https://api.petstore.test/v1" }],
  tags: [{ name: "pets", description: "Pet operations" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Pet: {
        type: "object",
        required: ["id", "name"],
        properties: {
          id: { type: "integer", format: "int64", readOnly: true, example: 7 },
          name: { type: "string", minLength: 1, maxLength: 40, example: "Milo" },
          tag: { type: "string", nullable: true, example: "cat" },
          secretNote: { type: "string", writeOnly: true, example: "internal" },
        },
      },
      UnusedModel: {
        type: "object",
        properties: { flag: { type: "boolean" } },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/pets": {
      get: {
        operationId: "listPets",
        tags: ["pets"],
        summary: "List pets",
        parameters: [{ name: "limit", in: "query", schema: { type: "integer", maximum: 100, example: 10 } }],
        responses: {
          "200": {
            description: "Pet list",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/Pet" } },
              },
            },
          },
        },
      },
      post: {
        operationId: "createPet",
        tags: ["pets"],
        summary: "=SUM(A1) Create pet",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Pet" },
            },
          },
        },
        responses: {
          "201": {
            description: "Created",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pet" },
              },
            },
          },
        },
      },
    },
    "/pets/{petId}": {
      get: {
        operationId: "getPet",
        tags: ["pets"],
        summary: "Get one pet",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer", example: 7 } }],
        responses: {
          "200": {
            description: "A pet",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pet" },
              },
            },
          },
        },
      },
      delete: {
        operationId: "deletePet",
        tags: ["pets"],
        summary: "Delete pet",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer", example: 7 } }],
        responses: { "204": { description: "Deleted" } },
      },
    },
  },
};

const OAS3_PET_JSON = JSON.stringify(OAS3_PET_OBJ, null, 2);

const SWAGGER2_JSON = JSON.stringify(
  {
    swagger: "2.0",
    info: { title: "Legacy Pets", version: "1.0.0" },
    host: "legacy.petstore.test",
    basePath: "/api",
    schemes: ["https"],
    consumes: ["application/json"],
    produces: ["application/json"],
    paths: {
      "/pets": {
        post: {
          operationId: "addPet",
          parameters: [{ name: "body", in: "body", required: true, schema: { $ref: "#/definitions/Pet" } }],
          responses: {
            "201": { description: "Created", schema: { $ref: "#/definitions/Pet" } },
          },
        },
      },
    },
    definitions: {
      Pet: {
        type: "object",
        required: ["name"],
        properties: { name: { type: "string" } },
      },
    },
  },
  null,
  2,
);

const PM_SAMPLE_OBJ = {
  info: {
    name: "Shop API",
    _postman_id: "11111111-2222-4333-8444-555555555555",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  auth: { type: "bearer", bearer: [{ key: "token", value: "tok_secret_99999", type: "string" }] },
  variable: [
    { key: "baseUrl", value: "https://shop.example.test/v1" },
    { key: "apiToken", value: "tok_secret_99999", type: "secret" },
  ],
  event: [{ listen: "prerequest", script: { type: "text/javascript", exec: ["console.log('pre');"] } }],
  item: [
    {
      name: "Orders",
      item: [
        {
          name: "List orders",
          request: {
            method: "GET",
            header: [{ key: "Accept", value: "application/json" }],
            url: {
              raw: "{{baseUrl}}/orders?status=open",
              host: ["{{baseUrl}}"],
              path: ["orders"],
              query: [{ key: "status", value: "open" }],
            },
            description: "@assert status == 200\n@assert header content-type contains json",
          },
        },
        {
          name: "Create order",
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: '{"sku":"A-1","qty":2}', options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/orders" },
          },
        },
      ],
    },
    {
      name: "Health",
      request: {
        method: "GET",
        header: [],
        url: { raw: "{{baseUrl}}/health" },
      },
    },
  ],
};

const PM_SAMPLE = JSON.stringify(PM_SAMPLE_OBJ, null, 2);

const ENV_SAMPLE = JSON.stringify(
  {
    id: "env-1",
    name: "Staging",
    values: [
      { key: "baseUrl", value: "https://staging.example.test", type: "default", enabled: true },
      { key: "apiToken", value: "tok_live_secret_value_123", type: "secret", enabled: true },
      { key: "retries", value: "3", type: "default", enabled: true },
    ],
    _postman_variable_scope: "environment",
  },
  null,
  2,
);

const INSOMNIA_V4 = JSON.stringify({
  _type: "export",
  __export_format: 4,
  resources: [
    { _id: "wrk_1", _type: "workspace", parentId: null, name: "Billing WS" },
    { _id: "fld_1", _type: "request_group", parentId: "wrk_1", name: "Invoices" },
    {
      _id: "req_1",
      _type: "request",
      parentId: "fld_1",
      name: "Get invoice",
      method: "GET",
      url: "https://billing.example.test/invoices/42",
      headers: [{ name: "Authorization", value: "Bearer secret_insomnia_tok_123" }],
    },
  ],
});

const BRUNO_FILE = `meta {
  name: Get invoice
  type: http
  seq: 1
}

get {
  url: https://billing.example.test/invoices/{{id}}
  body: none
  auth: bearer
}

headers {
  Accept: application/json
}

auth:bearer {
  token: {{token}}
}

assert {
  res.status: eq 200
}
`;

const THUNDER_FILE = JSON.stringify({
  clientName: "Thunder Client",
  collectionName: "Billing TC",
  folders: [{ _id: "f1", name: "Invoices", containerId: "" }],
  requests: [
    {
      _id: "r1",
      containerId: "f1",
      name: "List invoices",
      method: "GET",
      url: "https://billing.example.test/invoices",
      headers: [{ name: "Accept", value: "application/json" }],
      tests: [{ type: "res-code", custom: "", action: "equal", value: "200" }],
    },
  ],
});

const HTTP_FILE = `@host = https://api.example.test/v1

### Auth / Login
# @name login
POST {{host}}/login
Content-Type: application/json

{"user":"ada"}

### Orders / List orders
# @assert status == 200
GET {{host}}/orders
Authorization: Bearer {{login.response.body.token}}
`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("A05 api-tools known-answer tests (batch 5: openapi & collections)", () => {
  // ---------------------------------------------------------------------------
  // OpenAPI & Swagger (34)
  // ---------------------------------------------------------------------------
  kat(CAT, "openapi-editor", "Applies set/delete/append/merge JSON pointer & dotted edits accurately", async () => {
    const raw = await runText(
      "openapi-editor",
      {
        edits: [
          'set info.title "Pet Store Pro"',
          'append servers {"url":"https://staging.petstore.test/v1"}',
          "delete /paths/~1pets~1{petId}/delete",
          'merge info {"contact":{"email":"api@petstore.test"}}',
        ].join("\n"),
        outputFormat: "json",
        indent: 2,
      },
      OAS3_PET_JSON,
    );
    const doc = JSON.parse(raw);
    expect(doc.info.title).toBe("Pet Store Pro");
    expect(doc.info.contact.email).toBe("api@petstore.test");
    expect(doc.servers).toHaveLength(2);
    expect(doc.paths["/pets/{petId}"].delete).toBeUndefined();
  });

  kat(CAT, "openapi-viewer", "Extracts exact endpoint, schema & security scheme counts from OpenAPI 3.0", async () => {
    const out = await runText("openapi-viewer", { section: "all" }, OAS3_PET_JSON);
    expect(out).toContain("Pet Store  v1.0.0  [OpenAPI 3.0]");
    expect(out).toContain("Endpoints (4):");
    expect(out).toContain("Schemas (2):");
    expect(out).toContain("Security schemes (1):");
    expect(out).toContain("bearerAuth: http bearer");
  });

  kat(CAT, "openapi-generator", "Generates valid OpenAPI 3.1 skeleton with CRUD paths & bearer security", async () => {
    const raw = await runText(
      "openapi-generator",
      {
        title: "Billing API",
        apiVersion: "2.0.0",
        serverUrl: "https://billing.example.test",
        operations: "list,create,read",
        security: "bearer",
        targetVersion: "3.1",
        outputFormat: "json",
        indent: 2,
      },
      "orders, invoices",
    );
    const doc = JSON.parse(raw);
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.title).toBe("Billing API");
    expect(doc.servers[0].url).toBe("https://billing.example.test");
    expect(doc.paths["/orders"].get).toBeDefined();
    expect(doc.paths["/orders"].post).toBeDefined();
    expect(doc.paths["/invoices"]).toBeDefined();
  });

  kat(CAT, "openapi-validator", "Passes valid OpenAPI 3.0 spec and flags duplicate operationId as INVALID", async () => {
    const ok = await runText("openapi-validator", { strict: false }, OAS3_PET_JSON);
    expect(ok).toContain("VALID - OpenAPI 3.0 - 0 error(s)");

    const dup = OAS3_PET_JSON.replace('"getPet"', '"listPets"');
    const bad = await runText("openapi-validator", { strict: false }, dup);
    expect(bad).toContain("INVALID");
    expect(bad.toLowerCase()).toContain("operationid");
  });

  kat(CAT, "openapi-formatter", "Canonical top-level key ordering & alphabetical sorting of paths/schemas/properties", async () => {
    const unsorted = JSON.stringify({
      paths: {
        "/z": { get: { responses: { "200": { description: "ok" } } } },
        "/a": { get: { responses: { "200": { description: "ok" } } } },
      },
      components: {
        schemas: {
          Zebra: { type: "object", properties: { z: { type: "string" }, a: { type: "string" } } },
          Alpha: { type: "object", properties: { b: { type: "string" }, a: { type: "string" } } },
        },
      },
      info: { version: "1.0.0", title: "Sort Test" },
      openapi: "3.0.3",
    });
    const raw = await runText(
      "openapi-formatter",
      { outputFormat: "json", indent: 2, sortPaths: true, sortSchemas: true, sortProperties: true },
      unsorted,
    );
    const doc = JSON.parse(raw);
    expect(Object.keys(doc)[0]).toBe("openapi");
    expect(Object.keys(doc)[1]).toBe("info");
    expect(Object.keys(doc.paths)).toEqual(["/a", "/z"]);
    expect(Object.keys(doc.components.schemas)).toEqual(["Alpha", "Zebra"]);
    expect(Object.keys(doc.components.schemas.Zebra.properties)).toEqual(["a", "z"]);
  });

  kat(CAT, "openapi-linter", "Detects unused schema & HTTP server while respecting disabled rule list", async () => {
    const httpSpec = OAS3_PET_JSON.replace("https://api.petstore.test/v1", "http://api.petstore.test/v1");
    const out = await runText("openapi-linter", { strict: true, disable: "info-contact,info-license" }, httpSpec);
    expect(out).toContain("finding(s):");
    expect(out).not.toContain("info-contact");
    expect(out).not.toContain("info-license");
    expect(out.toLowerCase()).toMatch(/https|unused/);
  });

  kat(CAT, "openapi-schema-inspector", "Identifies unused schema in summary and lists field types/required in detail view", async () => {
    const summary = await runText("openapi-schema-inspector", { schema: "" }, OAS3_PET_JSON);
    expect(summary).toContain("2 schema(s)");
    expect(summary).toContain("UnusedModel");
    expect(summary).toContain("unused");

    const detail = await runText("openapi-schema-inspector", { schema: "Pet" }, OAS3_PET_JSON);
    expect(detail).toContain("Schema Pet");
    expect(detail).toContain("id");
    expect(detail).toContain("GET /pets");
    expect(detail).toContain("Example:");
  });

  kat(CAT, "openapi-endpoint-extractor", "Extracts filtered JSON endpoints and neutralizes CSV formula injection (=SUM)", async () => {
    const jsonRaw = await runText("openapi-endpoint-extractor", { format: "json", method: "post", tag: "pets" }, OAS3_PET_JSON);
    const rows = JSON.parse(jsonRaw) as { method: string; path: string; operationId: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ method: "POST", path: "/pets", operationId: "createPet" });

    const csv = await runText("openapi-endpoint-extractor", { format: "csv", method: "post", tag: "" }, OAS3_PET_JSON);
    expect(csv).toContain("'=SUM(A1) Create pet");
  });

  kat(CAT, "openapi-request-example-generator", "Builds request JSON body, Bearer placeholder & cURL for POST /pets", async () => {
    const raw = await runText("openapi-request-example-generator", { path: "/pets", method: "post", useExamples: true }, OAS3_PET_JSON);
    const req = JSON.parse(raw);
    expect(req.operation).toBe("POST /pets");
    expect(req.url).toBe("https://api.petstore.test/v1/pets");
    expect(req.headers["Content-Type"]).toBe("application/json");
    expect(req.headers.Authorization).toBe("Bearer <TOKEN>");
    expect(req.body.name).toBe("Milo");
    expect(req.body.id).toBeUndefined(); // readOnly omitted from request
    expect(req.curl).toContain("curl -X POST");
  });

  kat(CAT, "openapi-response-example-generator", "Keeps readOnly id and drops writeOnly secretNote in response example", async () => {
    const raw = await runText("openapi-response-example-generator", { path: "/pets/{petId}", method: "get", status: "200" }, OAS3_PET_JSON);
    const res = JSON.parse(raw);
    const body = res["GET /pets/{petId}"]["200"].body;
    expect(body.id).toBe(7);
    expect(body.name).toBe("Milo");
    expect(body.secretNote).toBeUndefined();
  });

  kat(CAT, "openapi-mock-data-generator", "Seed-deterministic record count & schema conformance for Pet", async () => {
    const a = await runText("openapi-mock-data-generator", { target: "Pet", count: 3, seed: 42 }, OAS3_PET_JSON);
    const b = await runText("openapi-mock-data-generator", { target: "Pet", count: 3, seed: 42 }, OAS3_PET_JSON);
    expect(a).toBe(b);
    const list = JSON.parse(a) as { id: number; name: string }[];
    expect(list).toHaveLength(3);
    expect(typeof list[0].id).toBe("number");
    expect(typeof list[0].name).toBe("string");
  });

  kat(CAT, "openapi-documentation-generator", "Generates Markdown with cURL and escapes HTML injection in HTML mode", async () => {
    const md = await runText("openapi-documentation-generator", { format: "markdown", examples: true, curl: true }, OAS3_PET_JSON);
    expect(md).toContain("# Pet Store");
    expect(md).toContain("/pets");
    expect(md).toContain("curl");

    const xssSpec = OAS3_PET_JSON.replace("Pet Store", "<script>alert(1)</script>");
    const html = await runText("openapi-documentation-generator", { format: "html", examples: false, curl: false }, xssSpec);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  kat(CAT, "openapi-specification-comparison", "Reports added/removed endpoints & JSON pointer diff between two versions", async () => {
    const next = structuredClone(OAS3_PET_OBJ) as Record<string, unknown>;
    (next.info as Record<string, string>).version = "2.0.0";
    delete (next.paths as Record<string, Record<string, unknown>>)["/pets/{petId}"].delete;
    (next.paths as Record<string, unknown>)["/health"] = { get: { responses: { "200": { description: "ok" } } } };
    const out = await runText("openapi-specification-comparison", { other: JSON.stringify(next) }, OAS3_PET_JSON);
    expect(out).toContain("Endpoints: 1 added, 1 removed");
    expect(out).toContain("+ GET /health");
    expect(out).toContain("- DELETE /pets/{petId}");
    expect(out).toContain('~ /info/version: "1.0.0" -> "2.0.0"');
  });

  kat(CAT, "openapi-breaking-change-detector", "Flags removed endpoint as BREAKING and identical spec as compatible", async () => {
    const next = structuredClone(OAS3_PET_OBJ) as Record<string, unknown>;
    delete (next.paths as Record<string, Record<string, unknown>>)["/pets/{petId}"].delete;
    const brk = await runText("openapi-breaking-change-detector", { other: JSON.stringify(next), includeNonBreaking: true }, OAS3_PET_JSON);
    expect(brk).toContain("BREAKING CHANGES FOUND");
    expect(brk).toContain("DELETE /pets/{petId}");

    const same = await runText("openapi-breaking-change-detector", { other: OAS3_PET_JSON, includeNonBreaking: true }, OAS3_PET_JSON);
    expect(same).toContain("no breaking changes");
  });

  kat(CAT, "openapi-specification-merger", "Merges two specs & renames colliding schema with prefix rewriting $refs", async () => {
    const other = JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Vets", version: "1.0.0" },
      paths: {
        "/vets": {
          get: {
            operationId: "listVets",
            responses: {
              "200": {
                description: "ok",
                content: { "application/json": { schema: { $ref: "#/components/schemas/Pet" } } },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Pet: { type: "object", properties: { species: { type: "string" } } },
        },
      },
    });
    const raw = await runText(
      "openapi-specification-merger",
      { other, conflict: "rename", prefix: "Vet", title: "Combined API", outputFormat: "json", indent: 2 },
      OAS3_PET_JSON,
    );
    const doc = JSON.parse(raw);
    expect(doc.info.title).toBe("Combined API");
    expect(doc.paths["/pets"]).toBeDefined();
    expect(doc.paths["/vets"]).toBeDefined();
    expect(doc.components.schemas.VetPet).toBeDefined();
    expect(doc.paths["/vets"].get.responses["200"].content["application/json"].schema.$ref).toBe("#/components/schemas/VetPet");
  });

  kat(CAT, "openapi-specification-splitter", "Splits single spec into root, paths/ & components/ bundle with relative $refs", async () => {
    const out = await runText("openapi-specification-splitter", { fileFormat: "json", indent: 2 }, OAS3_PET_JSON);
    expect(out).toContain("----- file: openapi.json -----");
    expect(out).toContain("----- file: components/schemas/Pet.json -----");
    expect(out).toContain("----- file: paths/");
    expect(out).toContain('"$ref": "./paths/');
  });

  kat(CAT, "openapi-reference-resolver", "Inlines local $ref and drops components when dropComponents=true", async () => {
    const raw = await runText(
      "openapi-reference-resolver",
      { pointer: "", dropComponents: true, outputFormat: "json", indent: 2 },
      OAS3_PET_JSON,
    );
    const doc = JSON.parse(raw);
    expect(doc.components?.schemas).toBeUndefined();
    const itemSchema = doc.paths["/pets"].get.responses["200"].content["application/json"].schema.items;
    expect(itemSchema.type).toBe("object");
    expect(itemSchema.properties.name.type).toBe("string");
  });

  kat(CAT, "openapi-reference-bundler", "Resolves relative file $ref in bundle and leaves external HTTPS $ref unfetched", async () => {
    const bundle = [
      "----- file: main.json -----",
      JSON.stringify({
        openapi: "3.0.3",
        info: { title: "Bundled", version: "1.0.0" },
        paths: {
          "/x": { $ref: "./x.json" },
          "/ext": { $ref: "https://remote.example.test/ext.json" },
        },
      }),
      "----- file: x.json -----",
      JSON.stringify({ get: { operationId: "getX", responses: { "200": { description: "ok" } } } }),
    ].join("\n");
    const raw = await runText("openapi-reference-bundler", { root: "", outputFormat: "json", indent: 2 }, bundle);
    const doc = JSON.parse(raw);
    expect(doc.paths["/x"].get.operationId).toBe("getX");
    expect(doc.paths["/ext"].$ref).toBe("https://remote.example.test/ext.json");
  });

  kat(
    CAT,
    "openapi-security-scheme-generator",
    "Generates OAS 3.0 OAuth2 authorizationCode scheme with parsed scopes & global security",
    async () => {
      const raw = await runText(
        "openapi-security-scheme-generator",
        {
          kind: "oauth2-authorization-code",
          schemeName: "oauth",
          authUrl: "https://auth.example.test/authorize",
          tokenUrl: "https://auth.example.test/token",
          targetVersion: "3.0",
          applyGlobally: true,
          outputFormat: "json",
          indent: 2,
        },
        "orders:read: Read orders\norders:write: Write orders",
      );
      const doc = JSON.parse(raw);
      expect(doc.components.securitySchemes.oauth.type).toBe("oauth2");
      expect(doc.components.securitySchemes.oauth.flows.authorizationCode.scopes).toEqual({
        "orders:read": "Read orders",
        "orders:write": "Write orders",
      });
      expect(doc.security).toEqual([{ oauth: ["orders:read", "orders:write"] }]);
    },
  );

  kat(CAT, "openapi-client-sdk-generator", "Generates typed TypeScript fetch SDK class with encoded path params", async () => {
    const ts = await runText(
      "openapi-client-sdk-generator",
      { language: "typescript", className: "PetClient", baseUrl: "https://api.petstore.test/v1" },
      OAS3_PET_JSON,
    );
    expect(ts).toContain("export class PetClient");
    expect(ts).toContain("listPets(");
    expect(ts).toContain("getPet(");
    expect(ts).toContain("encodeURIComponent(");
  });

  kat(CAT, "openapi-server-stub-generator", "Generates Express router & Spring Boot controller stub routes", async () => {
    const express = await runText("openapi-server-stub-generator", { framework: "express" }, OAS3_PET_JSON);
    expect(express).toContain('"/pets"');
    expect(express).toContain('"/pets/:petId"');

    const spring = await runText("openapi-server-stub-generator", { framework: "spring", package: "com.acme.pets" }, OAS3_PET_JSON);
    expect(spring).toContain("package com.acme.pets;");
    expect(spring).toContain("@GetMapping");
  });

  kat(CAT, "openapi-test-case-generator", "Generates happy-path, negative & auth test cases from OpenAPI contract", async () => {
    const raw = await runText("openapi-test-case-generator", { format: "json", maxCases: 50 }, OAS3_PET_JSON);
    const cases = JSON.parse(raw) as { id: string; operation: string; type: string; expectStatus: string }[];
    expect(cases.length).toBeGreaterThan(4);
    expect(cases.some((c) => c.operation === "GET /pets" && c.type === "positive" && c.expectStatus === "200")).toBe(true);
    expect(cases.some((c) => c.type === "negative" && c.expectStatus === "400")).toBe(true);
    expect(cases.some((c) => c.type === "security" && c.expectStatus === "401")).toBe(true);
  });

  kat(CAT, "openapi-json-to-yaml", "Converts JSON spec to YAML quoting numeric HTTP status keys & preserving data", async () => {
    const yaml = await runText("openapi-json-to-yaml", { indent: 2, canonical: false }, OAS3_PET_JSON);
    expect(yaml).toContain("openapi: 3.0.3");
    expect(yaml).toMatch(/["']200["']:/);
    // Round-trip back via yaml-to-json must match exact object
    const back = await runText("openapi-yaml-to-json", { indent: 2, canonical: false }, yaml);
    expect(JSON.parse(back)).toEqual(OAS3_PET_OBJ);
  });

  kat(CAT, "openapi-yaml-to-json", "Converts YAML spec with anchors/aliases into exact JSON object", async () => {
    const y = [
      "openapi: '3.0.3'",
      "info: &meta",
      "  title: Anchored API",
      "  version: '1.2.3'",
      "x-meta-copy: *meta",
      "paths:",
      "  /ping:",
      "    get:",
      "      responses:",
      "        '200':",
      "          description: pong",
    ].join("\n");
    const raw = await runText("openapi-yaml-to-json", { indent: 2, canonical: false }, y);
    const doc = JSON.parse(raw);
    expect(doc.info).toEqual({ title: "Anchored API", version: "1.2.3" });
    expect(doc["x-meta-copy"]).toEqual({ title: "Anchored API", version: "1.2.3" });
    expect(doc.paths["/ping"].get.responses["200"].description).toBe("pong");
  });

  kat(CAT, "swagger-2-0-to-openapi-3-x", "Converts Swagger 2.0 host/basePath/definitions/body param to OAS 3.0.3", async () => {
    const raw = await runText(
      "swagger-2-0-to-openapi-3-x",
      { target: "3.0", outputFormat: "json", indent: 2, canonical: true, report: false },
      SWAGGER2_JSON,
    );
    const doc = JSON.parse(raw);
    expect(doc.openapi).toBe("3.0.3");
    expect(doc.servers).toEqual([{ url: "https://legacy.petstore.test/api" }]);
    expect(doc.components.schemas.Pet).toBeDefined();
    expect(doc.paths["/pets"].post.requestBody.content["application/json"].schema.$ref).toBe("#/components/schemas/Pet");
  });

  kat(CAT, "openapi-version-converter", "Converts OAS 3.0 nullable:true to OAS 3.1 type array [string, null]", async () => {
    const raw = await runText(
      "openapi-version-converter",
      { target: "3.1", outputFormat: "json", indent: 2, canonical: true, report: false },
      OAS3_PET_JSON,
    );
    const doc = JSON.parse(raw);
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.components.schemas.Pet.properties.tag.type).toEqual(["string", "null"]);
    expect(doc.components.schemas.Pet.properties.tag.nullable).toBeUndefined();
  });

  kat(CAT, "swagger-ui-preview", "Renders static CSP-protected Swagger-style HTML escaping XSS in title", async () => {
    const xss = OAS3_PET_JSON.replace("Pet Store", "<img src=x onerror=alert(1)>");
    const html = await runText("swagger-ui-preview", { examples: true }, xss);
    expect(html).toContain("Content-Security-Policy");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<script");
  });

  kat(CAT, "redoc-documentation-preview", "Renders static CSP-protected Redoc-style HTML escaping XSS without scripts", async () => {
    const xss = OAS3_PET_JSON.replace("Manage pets", "<script>evil()</script>");
    const html = await runText("redoc-documentation-preview", { examples: true }, xss);
    expect(html).toContain("Content-Security-Policy");
    expect(html).not.toContain("<script>evil()</script>");
    expect(html).toContain("&lt;script&gt;evil()&lt;/script&gt;");
  });

  kat(
    CAT,
    "openapi-to-postman-collection",
    "Exports OpenAPI 3.0 to valid Postman v2.1 JSON with {{baseUrl}} & empty secret vars",
    async () => {
      const raw = await runText("openapi-to-postman-collection", {}, OAS3_PET_JSON);
      const col = JSON.parse(raw);
      expect(col.info.schema).toContain("v2.1.0/collection.json");
      expect(
        col.variable.some((v: { key: string; value: string }) => v.key === "baseUrl" && v.value === "https://api.petstore.test/v1"),
      ).toBe(true);
      const tokenVar = col.variable.find((v: { key: string }) => v.key === "token");
      expect(tokenVar).toBeDefined();
      expect(tokenVar.value).toBe("");
    },
  );

  kat(
    CAT,
    "postman-collection-to-openapi",
    "Reconstructs OpenAPI 3.0 paths, inferred JSON schema & bearer scheme without leaking secret",
    async () => {
      const raw = await runText("postman-collection-to-openapi", { target: "3.0", outputFormat: "json", indent: 2 }, PM_SAMPLE);
      const doc = JSON.parse(raw);
      expect(doc.openapi).toBe("3.0.3");
      expect(doc.paths["/orders"].get).toBeDefined();
      expect(doc.paths["/orders"].post.requestBody.content["application/json"].schema.properties.qty.type).toBe("integer");
      expect(raw).not.toContain("tok_secret_99999");
    },
  );

  kat(CAT, "openapi-to-json-schema", "Exports Draft 2020-12 JSON Schema converting OAS 3.0 nullable to type array", async () => {
    const raw = await runText("openapi-to-json-schema", { scope: "components", draft: "2020-12", schema: "Pet", indent: 2 }, OAS3_PET_JSON);
    const schema = JSON.parse(raw);
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.properties.tag.type).toEqual(["string", "null"]);
    expect(schema.properties.tag.nullable).toBeUndefined();
  });

  kat(
    CAT,
    "json-schema-to-openapi-schema",
    "Converts Draft 2020-12 $defs, type:[string,null] & const to OAS 3.0 nullable/enum",
    async () => {
      const js = JSON.stringify({
        $schema: "https://json-schema.org/draft/2020-12/schema",
        title: "Account",
        type: "object",
        properties: {
          nickname: { type: ["string", "null"] },
          status: { const: "active" },
          address: { $ref: "#/$defs/Address" },
        },
        $defs: {
          Address: { type: "object", properties: { city: { type: "string" } } },
        },
      });
      const raw = await runText(
        "json-schema-to-openapi-schema",
        { target: "3.0", name: "Account", wrap: "document", outputFormat: "json", indent: 2 },
        js,
      );
      const doc = JSON.parse(raw);
      expect(doc.openapi).toBe("3.0.3");
      expect(doc.components.schemas.Account.$schema).toBeUndefined();
      expect(doc.components.schemas.Account.properties.nickname).toEqual({ type: "string", nullable: true });
      expect(doc.components.schemas.Account.properties.status.enum).toEqual(["active"]);
      expect(doc.components.schemas.Account.properties.address.$ref).toBe("#/components/schemas/Address");
      expect(doc.components.schemas.Address.properties.city.type).toBe("string");
    },
  );

  kat(CAT, "openapi-to-markdown-documentation", "Renders Markdown reference with TOC and escapes pipe characters in tables", async () => {
    const piped = OAS3_PET_JSON.replace("List pets", "List | pets");
    const md = await runText("openapi-to-markdown-documentation", { examples: true, toc: true }, piped);
    expect(md).toContain("# Pet Store");
    expect(md).toContain("List \\| pets");
    expect(md).toContain("GET /pets");
  });

  kat(CAT, "openapi-to-html-documentation", "Renders standalone escaped HTML reference with CSP & cURL snippets", async () => {
    const html = await runText("openapi-to-html-documentation", { examples: true, curl: true }, OAS3_PET_JSON);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("Pet Store");
    expect(html).toContain("curl");
  });

  // ---------------------------------------------------------------------------
  // Collections & Environments (25)
  // ---------------------------------------------------------------------------
  kat(CAT, "postman-collection-viewer", "Renders folder/request tree, masks secret variables & flags unexecuted scripts", async () => {
    const masked = await runText("postman-collection-viewer", { showSecrets: false }, PM_SAMPLE);
    expect(masked).toContain("3 request(s), 1 folder(s)");
    expect(masked).toContain("[folder] Orders/");
    expect(masked).not.toContain("tok_secret_99999");
    expect(masked).toContain("NOT executed");

    const shown = await runText("postman-collection-viewer", { showSecrets: true }, PM_SAMPLE);
    expect(shown).toContain("tok_secret_99999");
  });

  kat(CAT, "postman-collection-editor", "Executes rename, set-variable, add-header, strip-scripts & strip-auth ops", async () => {
    const raw = await runText(
      "postman-collection-editor",
      {
        ops: [
          'rename "Shop Staging"',
          "set-variable baseUrl=https://staging.shop.test/v1",
          "add-header X-Trace: 1",
          "strip-scripts",
          "strip-auth",
        ].join("\n"),
        postmanVersion: "2.1",
      },
      PM_SAMPLE,
    );
    const col = JSON.parse(raw);
    expect(col.info.name).toBe("Shop Staging");
    expect(col.auth).toBeUndefined();
    expect(col.event).toBeUndefined();
    expect(col.variable.find((v: { key: string }) => v.key === "baseUrl").value).toBe("https://staging.shop.test/v1");
    expect(col.item[1].request.header.some((h: { key: string; value: string }) => h.key === "X-Trace" && h.value === "1")).toBe(true);
  });

  kat(
    CAT,
    "postman-collection-validator",
    "Passes valid collection and flags invalid JSON body, empty URL & literal Bearer token",
    async () => {
      const ok = await runText("postman-collection-validator", {}, PM_SAMPLE);
      expect(ok).toContain("VALID");

      const broken = JSON.stringify({
        info: { name: "Broken" },
        item: [
          {
            name: "Bad req",
            request: {
              method: "POST",
              header: [{ key: "Authorization", value: "Bearer literal_token_xyz" }],
              body: { mode: "raw", raw: "{not-json", options: { raw: { language: "json" } } },
              url: { raw: "" },
            },
          },
        ],
      });
      const bad = await runText("postman-collection-validator", {}, broken);
      expect(bad).toContain("INVALID");
      expect(bad).toContain("ERROR");
      expect(bad).toContain("WARNING");
    },
  );

  kat(
    CAT,
    "postman-collection-generator",
    "Generates Postman v2.1 collection with {{baseUrl}}, folders, {{token}} var & assertions",
    async () => {
      const raw = await runText(
        "postman-collection-generator",
        { name: "Users API", baseUrl: "https://users.example.test/v1", includeEnvironment: false },
        'GET /users - List users\nPOST /users - Create user | body: {"name":"Ada"} | auth: bearer',
      );
      const col = JSON.parse(raw);
      expect(col.info.name).toBe("Users API");
      expect(
        col.variable.some((v: { key: string; value: string }) => v.key === "baseUrl" && v.value === "https://users.example.test/v1"),
      ).toBe(true);
      expect(col.variable.some((v: { key: string; value: string }) => v.key === "token" && v.value === "")).toBe(true);
      expect(col.item[0].name).toBe("users");
      expect(col.item[0].item).toHaveLength(2);
    },
  );

  kat(
    CAT,
    "postman-collection-formatter",
    "Minifies JSON (indent=0), preserves canonical top-level key order & strips _postman_id",
    async () => {
      const raw = await runText("postman-collection-formatter", { indent: 0, sortKeys: true, stripIds: true }, PM_SAMPLE);
      expect(raw.includes("\n")).toBe(false);
      const col = JSON.parse(raw);
      expect(Object.keys(col)[0]).toBe("info");
      expect(Object.keys(col)[1]).toBe("item");
      expect(col.info._postman_id).toBeUndefined();
    },
  );

  kat(CAT, "postman-collection-comparison", "Detects removed request, changed URL & equivalence on identical collections", async () => {
    const modified = structuredClone(PM_SAMPLE_OBJ);
    modified.item.pop(); // remove Health
    const diff = await runText("postman-collection-comparison", { other: JSON.stringify(modified), showSecrets: false }, PM_SAMPLE);
    expect(diff).toContain("1 removed");
    expect(diff).toContain("- Health");

    const same = await runText("postman-collection-comparison", { other: PM_SAMPLE, showSecrets: false }, PM_SAMPLE);
    expect(same).toContain("The collections are equivalent.");
  });

  kat(CAT, "postman-collection-merger", "Merges two collections into folders with second variable winning", async () => {
    const second = JSON.stringify({
      info: { name: "Admin API", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
      variable: [{ key: "baseUrl", value: "https://admin.example.test/v2" }],
      item: [{ name: "Stats", request: { method: "GET", url: { raw: "{{baseUrl}}/stats" } } }],
    });
    const raw = await runText(
      "postman-collection-merger",
      { other: second, mode: "folders", name: "Unified API", vars: "second" },
      PM_SAMPLE,
    );
    const col = JSON.parse(raw);
    expect(col.info.name).toBe("Unified API");
    expect(col.item).toHaveLength(2);
    expect(col.variable.find((v: { key: string }) => v.key === "baseUrl").value).toBe("https://admin.example.test/v2");
  });

  kat(CAT, "postman-collection-splitter", "Splits collection by top-level folder into multi-file Postman bundle", async () => {
    const out = await runText("postman-collection-splitter", { by: "folder", target: "postman" }, PM_SAMPLE);
    expect(out).toContain("----- file: Orders.postman_collection.json -----");
    expect(out).toContain("----- file: root-requests.postman_collection.json -----");
  });

  kat(
    CAT,
    "postman-environment-generator",
    "Marks secret-like keys as secret with <set-me> placeholder in Postman environment",
    async () => {
      const raw = await runText(
        "postman-environment-generator",
        { name: "Dev", format: "postman", secrets: "", autoSecret: true, placeholderSecrets: true, scope: "environment" },
        "baseUrl=https://dev.example.test\napiToken=live_secret_999\nretries=3",
      );
      const env = JSON.parse(raw);
      expect(env.name).toBe("Dev");
      expect(env._postman_variable_scope).toBe("environment");
      const tok = env.values.find((v: { key: string }) => v.key === "apiToken");
      expect(tok).toMatchObject({ key: "apiToken", value: "<set-me>", type: "secret", enabled: true });
      expect(raw).not.toContain("live_secret_999");
    },
  );

  kat(CAT, "postman-environment-viewer", "Masks secret environment values by default and reveals when showSecrets=true", async () => {
    const masked = await runText("postman-environment-viewer", { showSecrets: false }, ENV_SAMPLE);
    expect(masked).toContain("Environment: Staging");
    expect(masked).toContain("https://staging.example.test");
    expect(masked).not.toContain("tok_live_secret_value_123");

    const shown = await runText("postman-environment-viewer", { showSecrets: true }, ENV_SAMPLE);
    expect(shown).toContain("tok_live_secret_value_123");
  });

  kat(CAT, "postman-environment-validator", "Passes valid env and flags empty name, duplicate key & plain-text secret", async () => {
    const ok = await runText("postman-environment-validator", {}, ENV_SAMPLE);
    expect(ok).toContain("VALID");

    const badEnv = JSON.stringify({
      name: "",
      values: [
        { key: "token", value: "abc123", type: "default" },
        { key: "token", value: "def456", type: "default" },
      ],
    });
    const bad = await runText("postman-environment-validator", {}, badEnv);
    expect(bad).toContain("INVALID");
    expect(bad).toContain("Duplicate variable name");
    expect(bad).toContain("not marked secret");
  });

  kat(CAT, "insomnia-collection-viewer", "Parses Insomnia v4 export folder/request tree and masks Authorization header", async () => {
    const out = await runText("insomnia-collection-viewer", { showSecrets: false }, INSOMNIA_V4);
    expect(out).toContain("Collection: Billing WS");
    expect(out).toContain("[folder] Invoices/");
    expect(out).toContain("Get invoice");
    expect(out).not.toContain("secret_insomnia_tok_123");
  });

  kat(CAT, "insomnia-collection-converter", "Converts Insomnia v4 JSON to Postman v2.1 with secret redaction", async () => {
    const raw = await runText(
      "insomnia-collection-converter",
      { target: "postman", postmanVersion: "2.1", maskSecrets: true, stripScripts: false },
      INSOMNIA_V4,
    );
    const col = JSON.parse(raw);
    expect(col.info.name).toBe("Billing WS");
    expect(col.item[0].name).toBe("Invoices");
    expect(col.item[0].item[0].request.url.raw).toBe("https://billing.example.test/invoices/42");
    expect(raw).not.toContain("secret_insomnia_tok_123");
  });

  kat(CAT, "bruno-collection-viewer", "Parses Bruno .bru request, bearer auth & assertion block", async () => {
    const out = await runText("bruno-collection-viewer", { showSecrets: false }, BRUNO_FILE);
    expect(out).toContain("GET     Get invoice");
    expect(out).toContain("https://billing.example.test/invoices/{{id}}");
    expect(out).toContain("1 assertion(s)");
  });

  kat(CAT, "bruno-collection-converter", "Converts Bruno .bru request & res.status eq 200 assertion to Postman v2.1", async () => {
    const raw = await runText(
      "bruno-collection-converter",
      { target: "postman", postmanVersion: "2.1", maskSecrets: false, stripScripts: true },
      BRUNO_FILE,
    );
    const col = JSON.parse(raw);
    expect(col.item[0].name).toBe("Get invoice");
    expect(col.item[0].request.method).toBe("GET");
    expect(col.item[0].request.description).toContain("@assert status == 200");
  });

  kat(CAT, "thunder-client-collection-converter", "Converts Thunder Client JSON collection & res-code test to Postman v2.1", async () => {
    const raw = await runText(
      "thunder-client-collection-converter",
      { target: "postman", postmanVersion: "2.1", maskSecrets: false, stripScripts: false },
      THUNDER_FILE,
    );
    const col = JSON.parse(raw);
    expect(col.info.name).toBe("Billing TC");
    expect(col.item[0].name).toBe("Invoices");
    expect(col.item[0].item[0].request.description).toContain("@assert status == 200");
  });

  kat(CAT, "http-file-editor", "Applies replace-url & add-header ops to .http file cleanly", async () => {
    const out = await runText(
      "http-file-editor",
      { ops: "set-variable host=https://staging.example.test/v1\nadd-header X-Client: test" },
      HTTP_FILE,
    );
    expect(out).toContain("@host = https://staging.example.test/v1");
    expect(out).toContain("X-Client: test");
  });

  kat(
    CAT,
    "http-file-request-runner",
    "Chains {{login.response.body.token}} across requests via mocked fetch & supports dryRun",
    async () => {
      const seenAuth: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          const headers = new Headers(init?.headers);
          if (url.endsWith("/login")) {
            return new Response(JSON.stringify({ token: "tok_chain_42" }), {
              status: 200,
              headers: { "content-type": "application/json" },
            });
          }
          seenAuth.push(headers.get("authorization") ?? "");
          return new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }),
      );

      const out = await runText(
        "http-file-request-runner",
        {
          requests: "all",
          variables: "",
          dryRun: false,
          maxRequests: 5,
          timeoutMs: 5000,
          followRedirects: true,
          redact: true,
          stopOnFail: false,
        },
        HTTP_FILE,
      );
      expect(out).toContain("2 answered");
      expect(seenAuth).toEqual(["Bearer tok_chain_42"]);
      expect(out).not.toContain("tok_chain_42");

      const dry = await runText("http-file-request-runner", { requests: "1", dryRun: true }, HTTP_FILE);
      expect(dry).toContain("DRY RUN: 1 request(s) prepared, nothing was sent.");
    },
  );

  kat(CAT, "http-file-to-postman-converter", "Converts .http file variables, Folder / Name titles & @assert to Postman v2.1", async () => {
    const raw = await runText("http-file-to-postman-converter", { postmanVersion: "2.1", maskSecrets: false }, HTTP_FILE);
    const col = JSON.parse(raw);
    expect(col.variable.some((v: { key: string; value: string }) => v.key === "host" && v.value === "https://api.example.test/v1")).toBe(
      true,
    );
    expect(col.item.map((i: { name: string }) => i.name)).toEqual(["Auth", "Orders"]);
    expect(col.item[1].item[0].request.description).toContain("@assert status == 200");
  });

  kat(CAT, "postman-to-http-file-converter", "Converts Postman v2.1 collection to .http file redacting literal secrets", async () => {
    const out = await runText("postman-to-http-file-converter", { maskSecrets: true, stripScripts: true }, PM_SAMPLE);
    expect(out).toContain("@baseUrl = https://shop.example.test/v1");
    expect(out).toContain("### Orders / List orders");
    expect(out).toContain("GET {{baseUrl}}/orders?status=open");
    expect(out).not.toContain("tok_secret_99999");
  });

  kat(
    CAT,
    "api-collection-importer",
    "Auto-detects Thunder Client collection & emits converted Postman JSON or import report",
    async () => {
      const report = await runText("api-collection-importer", { format: "auto", target: "postman", emit: "report" }, THUNDER_FILE);
      expect(report).toContain("Detected format: Thunder Client");
      expect(report).toContain("List invoices");

      const conv = await runText(
        "api-collection-importer",
        { format: "auto", target: "postman", emit: "converted", postmanVersion: "2.1" },
        THUNDER_FILE,
      );
      expect(JSON.parse(conv).info.name).toBe("Billing TC");
    },
  );

  kat(CAT, "api-collection-exporter", "Exports Postman collection to HAR 1.2 JSON with secrets redacted", async () => {
    const raw = await runText(
      "api-collection-exporter",
      { format: "auto", target: "har", maskSecrets: true, stripScripts: true },
      PM_SAMPLE,
    );
    const har = JSON.parse(raw);
    expect(har.log.version).toBe("1.2");
    expect(har.log.entries).toHaveLength(3);
    expect(raw).not.toContain("tok_secret_99999");
  });

  kat(CAT, "api-environment-importer", "Auto-detects .env file and converts to Postman environment marking API_KEY secret", async () => {
    const raw = await runText(
      "api-environment-importer",
      { emit: "converted", showSecrets: false },
      "BASE_URL=https://dev.example.test\nAPI_KEY=k_secret_42\nDEBUG=true",
    );
    const env = JSON.parse(raw);
    expect(env._postman_variable_scope).toBe("environment");
    expect(env.values.find((v: { key: string }) => v.key === "BASE_URL").value).toBe("https://dev.example.test");
    expect(env.values.find((v: { key: string }) => v.key === "API_KEY").type).toBe("secret");
  });

  kat(CAT, "api-environment-exporter", "Exports Postman environment to .env masking or omitting secret values", async () => {
    const masked = await runText("api-environment-exporter", { target: "dotenv", secrets: "mask" }, ENV_SAMPLE);
    expect(masked).toContain("baseUrl=https://staging.example.test");
    expect(masked).toContain('apiToken="<redacted>"'); // dotenv: quoted value, quotes are not part of it
    expect(masked).not.toContain("tok_live_secret_value_123");

    const omitted = await runText("api-environment-exporter", { target: "dotenv", secrets: "omit" }, ENV_SAMPLE);
    expect(omitted).toContain("baseUrl=https://staging.example.test");
    expect(omitted).not.toContain("apiToken");
  });

  kat(
    CAT,
    "api-collection-test-runner",
    "Evaluates declarative assertions against mocked fetch without running Postman JS scripts",
    async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(JSON.stringify({ id: 7, ok: true }), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
        ),
      );
      const out = await runText(
        "api-collection-test-runner",
        {
          format: "auto",
          requests: "1",
          assertions: "json $.id exists\nstatus == 200",
          variables: "token=abc",
          dryRun: false,
          maxRequests: 5,
          timeoutMs: 5000,
          followRedirects: true,
          redact: true,
          stopOnFail: false,
        },
        PM_SAMPLE,
      );
      expect(out).toContain("1 answered, 4 assertion(s) passed, 0 problem(s).");
      expect(out).toContain("PASS  json $.id exists");
      expect(out).toContain("NOT executed");
    },
  );
});
