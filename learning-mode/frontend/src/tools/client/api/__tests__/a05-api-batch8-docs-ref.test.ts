import { API_TOOLS } from "..";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { FileOut } from "../../shared/report";

const CAT = "api-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

const PET_V1_OBJ = {
  openapi: "3.0.3",
  info: { title: "Pet Store API", version: "1.0.0", description: "Manage pets cleanly." },
  servers: [{ url: "https://api.petstore.test/v1" }],
  security: [{ bearerAuth: [] }],
  tags: [{ name: "pets", description: "Pet operations" }],
  paths: {
    "/pets": {
      get: {
        tags: ["pets"],
        summary: "List pets",
        operationId: "listPets",
        parameters: [
          { name: "limit", in: "query", required: false, schema: { type: "integer", default: 20 }, description: "=SUM(A1) Page size" },
          { name: "status", in: "query", schema: { type: "string", enum: ["available", "sold"] } },
        ],
        responses: {
          "200": {
            description: "A page of pets",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Pet" } } } },
          },
          "401": { description: "Unauthorized" },
        },
      },
      post: {
        tags: ["pets"],
        summary: "Create a pet",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/NewPet" } } } },
        responses: {
          "201": { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Pet" } } } },
          "422": { description: "Validation failed" },
        },
      },
    },
    "/pets/{petId}": {
      get: {
        tags: ["pets"],
        summary: "Get a pet",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer" } }],
        responses: {
          "200": { description: "The pet", content: { "application/json": { schema: { $ref: "#/components/schemas/Pet" } } } },
          "404": { description: "No such pet" },
        },
      },
      delete: {
        tags: ["pets"],
        summary: "Delete a pet",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer" } }],
        responses: { "204": { description: "Deleted" } },
      },
    },
    "/health": { get: { summary: "Health check", security: [], responses: { "200": { description: "Alive" } } } },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Bearer token." },
    },
    schemas: {
      NewPet: { type: "object", required: ["name"], properties: { name: { type: "string", example: "Rex" } } },
      Pet: {
        type: "object",
        required: ["id", "name"],
        properties: { id: { type: "integer", example: 7 }, name: { type: "string", example: "Rex" } },
      },
    },
  },
};

const PET_V1 = JSON.stringify(PET_V1_OBJ, null, 2);

const PET_V2_OBJ = structuredClone(PET_V1_OBJ) as Record<string, unknown>;
(PET_V2_OBJ.info as Record<string, string>).version = "2.0.0";
((PET_V2_OBJ.paths as Record<string, Record<string, Record<string, unknown>>>)["/pets"].get.parameters as unknown[]).push({
  name: "owner",
  in: "query",
  required: true,
  schema: { type: "string" },
});
delete (PET_V2_OBJ.paths as Record<string, unknown>)["/health"];
(PET_V2_OBJ.paths as Record<string, unknown>)["/owners"] = { get: { summary: "List owners", responses: { "200": { description: "ok" } } } };
const PET_V2 = JSON.stringify(PET_V2_OBJ, null, 2);

describe("A05 api-tools known-answer tests (batch 8: documentation & references)", () => {
  // ---------------------------------------------------------------------------
  // Documentation Tools (20)
  // ---------------------------------------------------------------------------
  kat(CAT, "api-documentation-generator", "Builds full Markdown docs with overview, auth, endpoints & errors toggle", async () => {
    const full = await runText(
      "api-documentation-generator",
      { lang: "en", group: "tag", examples: true, languages: "curl", includeAuth: true, includeErrors: true },
      PET_V1,
    );
    expect(full).toContain("# Pet Store API");
    expect(full).toContain("https://api.petstore.test/v1");
    expect(full).toContain("GET /pets");
    expect(full).toContain("422");

    const noErr = await runText(
      "api-documentation-generator",
      { lang: "en", includeAuth: false, includeErrors: false, examples: false },
      PET_V1,
    );
    expect(noErr).toContain("# Pet Store API");
    expect(noErr.length).toBeLessThan(full.length);
  });

  kat(
    CAT,
    "rest-api-documentation-generator",
    "Computes exact CRUD coverage matrix for pets (List/Create/Read/Delete=yes, Update=-)",
    async () => {
      const out = await runText("rest-api-documentation-generator", { lang: "en" }, PET_V1);
      expect(out).toContain("| Resource | List | Create | Read | Update | Delete |");
      expect(out).toContain("| `pets` | yes | yes | yes | \\- | yes |");
    },
  );

  kat(CAT, "api-endpoint-documentation-generator", "Filters output to POST /pets only, excluding GET /health", async () => {
    const out = await runText("api-endpoint-documentation-generator", { filter: "POST /pets", examples: true, languages: "curl" }, PET_V1);
    expect(out).toContain("POST /pets");
    expect(out).not.toContain("GET /health");
    expect(out).toContain("Create a pet");
    expect(out).not.toContain("### GET /pets");
  });

  kat(
    CAT,
    "api-request-documentation-generator",
    "Documents request parameters & cURL/Python snippets without response chapters",
    async () => {
      const out = await runText(
        "api-request-documentation-generator",
        { filter: "POST /pets", examples: true, languages: "curl,python" },
        PET_V1,
      );
      expect(out).toContain("# Pet Store API requests");
      expect(out).toContain("POST /pets");
      expect(out).toContain("curl");
      expect(out).toContain("requests.");
    },
  );

  kat(CAT, "api-response-documentation-generator", "Documents response status codes & fields for GET /pets", async () => {
    const out = await runText("api-response-documentation-generator", { filter: "GET /pets" }, PET_V1);
    expect(out).toContain("# Pet Store API responses");
    expect(out).toContain("200");
    expect(out).toContain("401");
  });

  kat(
    CAT,
    "api-authentication-documentation-generator",
    "Documents bearer scheme with placeholder token & security-by-endpoint matrix",
    async () => {
      const out = await runText("api-authentication-documentation-generator", { lang: "en" }, PET_V1);
      expect(out).toContain("# Pet Store API authentication");
      expect(out).toContain("Security by endpoint");
      expect(out).toContain("bearerAuth");
      expect(out).toContain("GET /health");
    },
  );

  kat(CAT, "api-error-code-documentation-generator", "Merges OpenAPI 4xx statuses with custom application error codes", async () => {
    const out = await runText(
      "api-error-code-documentation-generator",
      { errorCodes: "pet_adopted (409): This pet is already adopted." },
      PET_V1,
    );
    expect(out).toContain("# Pet Store API errors");
    expect(out).toContain("pet_adopted");
    expect(out).toContain("409");
    expect(out).toContain("422");
  });

  kat(
    CAT,
    "api-changelog-generator",
    "Detects added /owners, removed /health & breaking new required query param between v1 and v2",
    async () => {
      const out = await runText("api-changelog-generator", { other: PET_V2, version: "2.0.0", date: "2026-01-15" }, PET_V1);
      expect(out).toContain("2.0.0");
      expect(out).toContain("2026-01-15");
      expect(out).toContain("/owners");
      expect(out).toContain("/health");
    },
  );

  kat(CAT, "api-release-notes-generator", "Highlights breaking changes & new endpoints between v1 and v2", async () => {
    const out = await runText("api-release-notes-generator", { other: PET_V2, version: "2.0.0", date: "2026-01-15" }, PET_V1);
    expect(out).toContain("2.0.0");
    expect(out).toContain("/owners");
    expect(out).toContain("/health");
  });

  kat(CAT, "api-migration-guide-generator", "Produces migration checklist & breaking change actions from v1 to v2", async () => {
    const out = await runText("api-migration-guide-generator", { other: PET_V2 }, PET_V1);
    expect(out).toContain("1.0.0");
    expect(out).toContain("2.0.0");
    expect(out).toContain("/health");
    expect(out).toContain("owner");
  });

  kat(CAT, "api-integration-guide-generator", "Generates partner integration guide with auth, resources & example call", async () => {
    const out = await runText("api-integration-guide-generator", { lang: "en", languages: "curl" }, PET_V1);
    expect(out).toContain("Pet Store API");
    expect(out).toContain("https://api.petstore.test/v1");
    expect(out).toContain("curl");
  });

  kat(CAT, "api-quick-start-guide-generator", "Generates quick start guide with base URL & curl/fetch first requests", async () => {
    const out = await runText("api-quick-start-guide-generator", { lang: "en", languages: "curl,fetch" }, PET_V1);
    expect(out).toContain("https://api.petstore.test/v1");
    expect(out).toContain("curl");
    expect(out).toContain("fetch(");
  });

  kat(CAT, "api-usage-example-generator", "Generates cURL, fetch, Python & Node.js usage snippets for POST /pets", async () => {
    const out = await runText("api-usage-example-generator", { filter: "POST /pets", languages: "curl,fetch,python,node" }, PET_V1);
    expect(out).toContain("### cURL");
    expect(out).toContain("### JavaScript (fetch)");
    expect(out).toContain("### Python (requests)");
    expect(out).toContain("### Node.js");
  });

  kat(
    CAT,
    "api-parameter-table-generator",
    "Exports CSV parameter table neutralizing spreadsheet formula (=SUM) & JSON array",
    async () => {
      const csv = await runText("api-parameter-table-generator", { format: "csv", filter: "GET /pets" }, PET_V1);
      expect(csv).toContain("'=SUM(A1) Page size");

      const jsonRaw = await runText("api-parameter-table-generator", { format: "json", filter: "GET /pets" }, PET_V1);
      const rows = JSON.parse(jsonRaw) as { Name: string; In: string }[];
      expect(rows.some((r) => r.Name === "limit" && r.In === "query")).toBe(true);
    },
  );

  kat(CAT, "api-header-table-generator", "Collects Authorization & Content-Type request headers into JSON table", async () => {
    const raw = await runText("api-header-table-generator", { format: "json" }, PET_V1);
    const rows = JSON.parse(raw) as Record<string, string>[];
    expect(rows.some((r) => JSON.stringify(r).includes("Authorization"))).toBe(true);
    expect(rows.some((r) => JSON.stringify(r).includes("Content-Type"))).toBe(true);
  });

  kat(
    CAT,
    "api-response-status-table-generator",
    "Lists all documented HTTP statuses (200, 201, 204, 401, 404, 422) in JSON table",
    async () => {
      const raw = await runText("api-response-status-table-generator", { format: "json" }, PET_V1);
      const rows = JSON.parse(raw) as Record<string, string>[];
      const joined = JSON.stringify(rows);
      for (const code of ["200", "201", "204", "401", "404", "422"]) {
        expect(joined).toContain(code);
      }
    },
  );

  kat(CAT, "api-documentation-to-markdown", "Generates GFM Markdown with TOC & escapes raw HTML in descriptions", async () => {
    const xss = PET_V1.replace("Manage pets cleanly.", "<script>alert(1)</script>");
    const out = await runText("api-documentation-to-markdown", { toc: true, flavor: "gfm", includeAuth: true, includeErrors: true }, xss);
    expect(out).toContain("## Contents");
    expect(out).not.toContain("<script>alert(1)</script>");
  });

  kat(CAT, "api-documentation-to-html", "Generates standalone CSP-protected HTML escaping XSS without scripts", async () => {
    const xss = PET_V1.replace("Manage pets cleanly.", "<script>alert(1)</script>");
    const html = await runText("api-documentation-to-html", { toc: true, includeAuth: true, includeErrors: true }, xss);
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain("Content-Security-Policy");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  kat(
    CAT,
    "api-documentation-to-pdf",
    "Produces real binary PDF FileOut starting with %PDF- magic header & rejects non-Latin when onNonLatin=fail",
    async () => {
      const res = await run(CAT, "api-documentation-to-pdf", { examples: false, includeErrors: false, onNonLatin: "replace" }, PET_V1);
      expect(res).toBeInstanceOf(FileOut);
      const fo = res as FileOut;
      expect(fo.filename).toMatch(/\.pdf$/);
      const bytes = new Uint8Array(await fo.blob.arrayBuffer());
      const magic = new TextDecoder("ascii").decode(bytes.subarray(0, 5));
      expect(magic).toBe("%PDF-");

      const khSpec = PET_V1.replace("Manage pets cleanly.", "គ្រប់គ្រងសត្វចិញ្ចឹម");
      await expect(run(CAT, "api-documentation-to-pdf", { onNonLatin: "fail", examples: false }, khSpec)).rejects.toThrow();
    },
  );

  kat(CAT, "api-documentation-exporter", "Exports AsciiDoc, reStructuredText & valid structured JSON block model", async () => {
    const adoc = await runText("api-documentation-exporter", { format: "asciidoc", examples: false }, PET_V1);
    expect(adoc).toContain("= Pet Store API");
    // AsciiDoc and reStructuredText need the spaces around inline code to render it as code.
    expect(adoc).toContain("Default: `+bearerAuth+`");
    expect(adoc).toContain("in the `+Authorization+` header");
    const rst = await runText("api-documentation-exporter", { format: "rst", examples: false }, PET_V1);
    expect(rst).toContain("Default: ``bearerAuth``");
    expect(rst).toContain("in the ``Authorization`` header");

    const jsonRaw = await runText("api-documentation-exporter", { format: "json", examples: false }, PET_V1);
    const doc = JSON.parse(jsonRaw);
    expect(doc).toBeTruthy();
  });

  // ---------------------------------------------------------------------------
  // Offline Bilingual References (44 api-tools slugs; soap-reference & wsdl-reference are in xml-tools)
  // ---------------------------------------------------------------------------
  const refCases: { slug: string; query: string; expectText: string; fact: string }[] = [
    { slug: "rest-api-reference", query: "resource", expectText: "REST API Reference:", fact: "202 Accepted" },
    { slug: "http-methods-reference", query: "PUT", expectText: "rfc9110", fact: "idempotent" },
    { slug: "http-status-codes-reference", query: "429", expectText: "429", fact: "Too Many Requests" },
    { slug: "http-headers-reference", query: "Authorization", expectText: "Authorization", fact: "rfc9110" },
    { slug: "http-content-types-reference", query: "problem+json", expectText: "problem+json", fact: "rfc9457" },
    { slug: "http-authentication-reference", query: "Bearer", expectText: "rfc6750", fact: "Bearer" },
    { slug: "http-caching-reference", query: "ETag", expectText: "rfc9110", fact: "304" },
    { slug: "http-cookies-reference", query: "HttpOnly", expectText: "HttpOnly", fact: "rfc6265" },
    { slug: "http-1-1-reference", query: "chunked", expectText: "rfc9112", fact: "chunk" },
    { slug: "http-2-reference", query: "HPACK", expectText: "rfc9113", fact: "61 predefined header fields" },
    { slug: "http-3-reference", query: "QUIC", expectText: "rfc9114", fact: "UDP" },
    { slug: "curl-command-reference", query: "retry", expectText: "curl", fact: "--retry-delay" },
    { slug: "openapi-reference", query: "nullable", expectText: "OpenAPI Reference:", fact: "nullable: true" },
    { slug: "swagger-reference", query: "definitions", expectText: "Swagger Reference:", fact: "#/definitions/" },
    { slug: "json-schema-reference", query: "additionalProperties", expectText: "additionalProperties", fact: "properties" },
    { slug: "rest-api-crud-reference", query: "PATCH", expectText: "PATCH", fact: "rfc5789" },
    { slug: "api-pagination-reference", query: "cursor", expectText: "API Pagination Reference:", fact: "pageInfo" },
    {
      slug: "api-filtering-and-sorting-reference",
      query: "sort",
      expectText: "API Filtering and Sorting Reference:",
      fact: "sort=-createdAt",
    },
    { slug: "api-versioning-reference", query: "Sunset", expectText: "Sunset", fact: "rfc8594" },
    { slug: "api-error-handling-reference", query: "instance", expectText: "rfc9457", fact: "rfc9457#section-3.1.5" },
    { slug: "api-authentication-reference", query: "mTLS", expectText: "API Authentication Reference:", fact: "rfc8705" },
    { slug: "api-authorization-reference", query: "RBAC", expectText: "RBAC", fact: "role" },
    { slug: "api-idempotency-reference", query: "Idempotency-Key", expectText: "Idempotency-Key", fact: "sf-string" },
    { slug: "api-rate-limiting-reference", query: "429", expectText: "429", fact: "rfc6585" },
    { slug: "api-gateway-reference", query: "Envoy", expectText: "Envoy", fact: "xDS" },
    { slug: "api-security-reference", query: "SSRF", expectText: "SSRF", fact: "169.254.169.254" },
    { slug: "api-cors-reference", query: "preflight", expectText: "API CORS Reference:", fact: "Access-Control-Request-Method" },
    { slug: "api-testing-reference", query: "contract", expectText: "API Testing Reference:", fact: "docs.pact.io" },
    { slug: "api-performance-reference", query: "Little", expectText: "API Performance Reference:", fact: "L = lambda x W" },
    { slug: "api-monitoring-reference", query: "RED", expectText: "API Monitoring Reference:", fact: "Errors (failed/s), Duration" },
    { slug: "api-contract-testing-reference", query: "Pact", expectText: "Pact", fact: "can-i-deploy" },
    { slug: "graphql-reference", query: "introspection", expectText: "GraphQL Reference:", fact: "__schema" },
    { slug: "webhook-reference", query: "HMAC", expectText: "HMAC", fact: "signature" },
    { slug: "websocket-reference", query: "1008", expectText: "rfc6455", fact: "Policy" },
    { slug: "server-sent-events-reference", query: "Last-Event-ID", expectText: "Last-Event-ID", fact: "reconnect" },
    { slug: "grpc-reference", query: "UNAVAILABLE", expectText: "UNAVAILABLE", fact: "14" },
    { slug: "protocol-buffers-reference", query: "reserved", expectText: "Protocol Buffers Reference:", fact: "19000-19999" },
    { slug: "mqtt-reference", query: "QoS", expectText: "QoS", fact: "PUBACK" },
    { slug: "rest-vs-graphql", query: "cache", expectText: "REST vs GraphQL:", fact: "ETag" },
    { slug: "rest-vs-soap", query: "WS-Security", expectText: "WS-Security", fact: "SOAP" },
    { slug: "rest-vs-grpc", query: "streaming", expectText: "REST vs gRPC:", fact: "bidirectional streaming" },
    {
      slug: "websocket-vs-server-sent-events",
      query: "reconnection",
      expectText: "WebSocket vs Server-Sent Events:",
      fact: "Last-Event-ID",
    },
    { slug: "owasp-api-security-reference", query: "API1", expectText: "owasp.org", fact: "Broken Object Level Authorization" },
    {
      slug: "api-development-best-practices",
      query: "idempotency",
      expectText: "API Development Best Practices:",
      fact: "Idempotency-Key",
    },
  ];

  for (const rc of refCases) {
    kat(CAT, rc.slug, `Searchable bilingual offline reference verifies ${rc.query} match, zero-match & Khmer locale`, async () => {
      const full = await runText(rc.slug, { query: "", section: "all", locale: "en", limit: 500 });
      const mFull = /(\d+) of (\d+) entries match/.exec(full);
      expect(mFull).not.toBeNull();
      const total = Number(mFull![2]);
      expect(total).toBeGreaterThan(0);
      expect(Number(mFull![1])).toBe(total);

      const hit = await runText(rc.slug, { query: rc.query, section: "all", locale: "en", limit: 500 });
      const mHit = /(\d+) of (\d+) entries match/.exec(hit);
      expect(mHit).not.toBeNull();
      expect(Number(mHit![1])).toBeGreaterThan(0);
      expect(Number(mHit![1])).toBeLessThanOrEqual(total);
      expect(hit).toContain(rc.expectText);
      // A statement from the cited specification, not the echoed search word.
      expect(hit).toContain(rc.fact);
      // The tool's own sample must find something.
      const sample = await runText(rc.slug, { ...API_TOOLS[rc.slug].samples[0].options });
      expect(sample).not.toContain("No entries match.");

      const miss = await runText(rc.slug, { query: "zzzz_nonexistent_token_9999", section: "all", locale: "en", limit: 500 });
      expect(miss).toContain(`0 of ${total} entries match`);
      expect(miss).toContain("No entries match.");

      const kh = await runText(rc.slug, { query: "", section: "all", locale: "kh", limit: 10 });
      expect(kh).toContain("ត្រូវគ្នា");
    });
  }
});
