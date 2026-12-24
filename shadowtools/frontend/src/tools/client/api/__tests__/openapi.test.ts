/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
import { OPENAPI_TOOLS } from "../tools/openapi";
import { expectToolsComplete } from "./helpers";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8"));
const slugs = manifest.tools ?? manifest;
const SLUGS = (slugs as any[]).filter((t) => t.groupSlug === "openapi-and-swagger-tools").map((t) => t.slug as string);

describe("openapi tools", () => {
  it("are complete", async () => {
    expect(SLUGS).toHaveLength(34);
    await expectToolsComplete(OPENAPI_TOOLS, SLUGS);
  });
});

import { parse as yamlParse } from "yaml";
import { TextOut } from "../../shared/report";
import { dereference, detectVersion, exampleFromSchema, loadSpec, parseDocument, rng } from "../core/openapi";
import { diffSpecs, lintSpec, validateSpec } from "../core/openapi-check";
import { convertVersion, oas31To30, oas3ToSwagger2, swagger2ToOas3 } from "../core/openapi-convert";
import { ORDERS31_YAML, PETSTORE2_JSON, PETSTORE3_NEXT_YAML, PETSTORE3_YAML, POSTMAN_COLLECTION } from "../tools/openapi-samples";

async function run(slug: string, text: string, options: Record<string, unknown> = {}): Promise<string> {
  const t = OPENAPI_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = await t.run({ text, options: { ...defaults, ...options } });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}
const P3 = loadSpec(PETSTORE3_YAML);
const P2 = loadSpec(PETSTORE2_JSON);
const O31 = loadSpec(ORDERS31_YAML);

describe("loading hostile input", () => {
  it("detects versions and formats", () => {
    expect(P3.version).toBe("3.0");
    expect(P2.version).toBe("2.0");
    expect(P2.format).toBe("json");
    expect(O31.version).toBe("3.1");
    expect(detectVersion({ openapi: "4.0.0" })).toBeNull();
  });
  it("drops __proto__ keys without polluting", () => {
    const s = loadSpec(
      '{"openapi":"3.0.0","info":{"title":"x","version":"1"},"paths":{},"__proto__":{"polluted":true},"x-a":{"__proto__":{"p":1}}}',
    );
    expect(({} as any).polluted).toBeUndefined();
    expect(Object.keys(s.doc)).not.toContain("__proto__");
    expect(s.warnings.join(" ")).toContain("__proto__");
    const y = loadSpec("openapi: 3.0.0\ninfo: {title: x, version: '1'}\npaths: {}\n__proto__: {a: 1}\n");
    expect(Object.keys(y.doc)).not.toContain("__proto__");
  });
  it("rejects huge, deep, binary and non-spec input", () => {
    expect(() => parseDocument("a".repeat(2_100_000))).toThrow();
    expect(() => parseDocument("openapi: 3.0.0\u0000")).toThrow();
    expect(() => parseDocument("[".repeat(500) + "]".repeat(500))).toThrow();
    expect(() => loadSpec("hello: world")).toThrow(/version/i);
    expect(() => loadSpec("- 1\n- 2")).toThrow();
    expect(() => loadSpec("{not json: [")).toThrow();
  });
  it("survives a YAML alias bomb", () => {
    const lines = ["a: &a [x,x,x,x,x,x,x,x,x]"];
    for (let i = 0; i < 12; i++)
      lines.push(
        `${String.fromCharCode(98 + i)}: &${String.fromCharCode(98 + i)} [${Array(9)
          .fill("*" + String.fromCharCode(97 + i))
          .join(",")}]`,
      );
    expect(() => parseDocument(lines.join("\n"))).toThrow();
  });
  it("keeps escaping and multi-byte text intact", () => {
    const s = loadSpec('openapi: 3.0.0\ninfo: {title: "ក្រុមហ៊ុន \\"A\\"", version: "1"}\npaths: {}\n');
    expect(s.doc.info.title).toBe('ក្រុមហ៊ុន "A"');
  });
});

describe("references", () => {
  it("inlines local refs, keeps circular ones as markers, never fetches external", () => {
    const r = dereference(O31.doc);
    expect(r.circular).toContain("#/components/schemas/Order");
    expect(JSON.stringify(r.doc.paths["/orders"].post.requestBody.content["application/json"].schema)).toContain("sku");
    expect(r.doc.components.schemas.Order.properties.parent.properties.parent).toEqual({ $ref: "#/components/schemas/Order" });
    const ext = dereference({ a: { $ref: "https://evil.example/x.json#/a" }, b: { $ref: "#/nope" }, c: { $ref: "./other.yaml" } });
    expect(ext.external).toEqual(["./other.yaml", "https://evil.example/x.json#/a"]);
    expect(ext.missing).toEqual(["#/nope"]);
  });
  it("is not blown up by exponential ref expansion", () => {
    const defs: Record<string, unknown> = { L0: { type: "string" } };
    for (let i = 1; i < 40; i++)
      defs[`L${i}`] = { type: "object", properties: { a: { $ref: `#/d/L${i - 1}` }, b: { $ref: `#/d/L${i - 1}` } } };
    expect(() => dereference({ d: defs, root: { $ref: "#/d/L39" } })).toThrow();
  });
  it("resolver tool reports circular refs and drops components", async () => {
    const t = await run("openapi-reference-resolver", PETSTORE3_YAML, { dropComponents: true });
    expect(t).not.toContain("$ref");
    expect(t).not.toContain("schemas:");
    const c = await run("openapi-reference-resolver", ORDERS31_YAML, { pointer: "#/components/schemas/Order", outputFormat: "json" });
    expect(c).toContain("circular refs kept as markers".slice(0, 0) + '"$ref": "#/components/schemas/Order"');
    await expect(run("openapi-reference-resolver", PETSTORE3_YAML, { pointer: "#/nope" })).rejects.toThrow();
  });
});

describe("example generator", () => {
  it("honours example, default, enum, format, limits and composition", () => {
    const doc = P3.doc;
    expect(exampleFromSchema({ $ref: "#/components/schemas/Pet" }, doc)).toEqual({
      id: 7,
      name: "Rex",
      tag: "string",
      status: "available",
    });
    expect(exampleFromSchema({ type: "string", format: "date-time" }, doc)).toBe("2024-01-15T10:30:00Z");
    expect(exampleFromSchema({ type: "integer", minimum: 5, maximum: 9 }, doc)).toBe(5);
    expect(exampleFromSchema({ type: "string", minLength: 4 }, doc)).toBe("string");
    expect(exampleFromSchema({ type: "string", maxLength: 3 }, doc)).toBe("str");
    expect(
      exampleFromSchema(
        {
          allOf: [
            { type: "object", properties: { a: { type: "integer" } } },
            { type: "object", properties: { b: { type: "boolean" } } },
          ],
        },
        doc,
      ),
    ).toEqual({ a: 0, b: true });
    expect(exampleFromSchema({ oneOf: [{ type: "integer" }, { type: "string" }] }, doc)).toBe(0);
    expect(exampleFromSchema({ type: "integer", exclusiveMinimum: 10 }, doc)).toBe(11);
    expect(
      exampleFromSchema({ type: "object", properties: { id: { type: "integer", readOnly: true }, n: { type: "string" } } }, doc, {
        mode: "request",
      }),
    ).toEqual({ n: "string" });
  });
  it("terminates on circular schemas and is seed-deterministic", () => {
    const ex = exampleFromSchema({ $ref: "#/components/schemas/Order" }, O31.doc) as any;
    expect(ex.parent).toBeNull();
    expect(ex.items[0].sku.length).toBeGreaterThan(0);
    const a = exampleFromSchema({ $ref: "#/components/schemas/Pet" }, P3.doc, { rng: rng(5), useExamples: false });
    const b = exampleFromSchema({ $ref: "#/components/schemas/Pet" }, P3.doc, { rng: rng(5), useExamples: false });
    expect(a).toEqual(b);
  });
  it("request / response / mock tools", async () => {
    const req = JSON.parse(await run("openapi-request-example-generator", PETSTORE3_YAML, { path: "/pets", method: "post" }));
    expect(req.body).toMatchObject({ name: "string" });
    expect(req.headers.Authorization).toBe("Bearer <TOKEN>");
    expect(req.curl).toContain("-X POST");
    const lst = JSON.parse(await run("openapi-request-example-generator", PETSTORE3_YAML, { path: "/pets/{petId}", method: "get" }));
    expect(lst.url).toBe("https://api.petstore.example.com/v1/pets/0");
    const resp = JSON.parse(
      await run("openapi-response-example-generator", PETSTORE3_YAML, { path: "/pets", method: "get", status: "200" }),
    );
    expect(resp["GET /pets"]["200"].body[0].name).toBe("Rex");
    const mock = JSON.parse(await run("openapi-mock-data-generator", PETSTORE3_YAML, { target: "Pet", count: 5, seed: 3 }));
    expect(mock).toHaveLength(5);
    expect(new Set(mock.map((m: any) => m.name)).size).toBeGreaterThan(1);
    expect(mock.every((m: any) => typeof m.id === "number" && ["available", "sold"].includes(m.status))).toBe(true);
    expect(JSON.parse(await run("openapi-mock-data-generator", PETSTORE3_YAML, { target: "Pet", count: 5, seed: 3 }))).toEqual(mock);
    await expect(run("openapi-request-example-generator", PETSTORE3_YAML, { path: "/missing" })).rejects.toThrow();
  });
});

describe("validator and linter", () => {
  it("accepts the fixtures", () => {
    for (const s of [P3, P2, O31]) expect(validateSpec(s.doc, s.version).filter((i) => i.severity === "error")).toEqual([]);
  });
  it("finds structural problems with pointers", () => {
    const doc = JSON.parse(JSON.stringify(P3.doc));
    doc.paths["/pets/{petId}"].get.operationId = "listPets";
    doc.paths["/pets/{petId}"].get.parameters = [];
    doc.paths["/pets"].get.responses["20"] = { description: "bad code" };
    doc.paths["/pets"].post.responses["201"].content["application/json"].schema = { $ref: "#/components/schemas/Missing" };
    doc.paths["/pets"].post.security = [{ nope: [] }];
    doc.components.schemas.Pet.properties.id.type = "int";
    delete doc.info.version;
    const issues = validateSpec(doc, "3.0");
    const rules = issues.map((i) => i.rule);
    expect(rules).toEqual(
      expect.arrayContaining([
        "operation-id-unique",
        "path-parameter-undeclared",
        "response-code",
        "ref-target-missing",
        "security-scheme-undefined",
        "schema-type",
        "info-version",
      ]),
    );
    expect(issues.find((i) => i.rule === "ref-target-missing")!.pointer).toContain("/paths/~1pets/post");
    const dup = JSON.parse(JSON.stringify(P3.doc));
    dup.paths["/pets/{id}"] = {
      get: {
        operationId: "x",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "ok" } },
      },
    };
    expect(validateSpec(dup, "3.0").map((i) => i.rule)).toContain("path-duplicate-template");
  });
  it("applies version specific rules", () => {
    const d = JSON.parse(JSON.stringify(O31.doc));
    d.components.schemas.Order.properties.total.exclusiveMinimum = true;
    d.components.schemas.Order.properties.note.nullable = true;
    expect(validateSpec(d, "3.1").map((i) => i.rule)).toEqual(expect.arrayContaining(["schema-exclusive-31", "schema-nullable-31"]));
    const old = JSON.parse(PETSTORE2_JSON);
    old.paths["/pets"].get.parameters[0].type = undefined;
    expect(validateSpec(old, "2.0").map((i) => i.rule)).toContain("parameter-type");
  });
  it("tool output is a readable verdict", async () => {
    const ok = await run("openapi-validator", PETSTORE3_YAML);
    expect(ok.startsWith("VALID")).toBe(true);
    const bad = await run("openapi-validator", PETSTORE3_YAML.replace("operationId: getPet", "operationId: listPets"));
    expect(bad.startsWith("INVALID")).toBe(true);
    expect(bad).toContain("/paths/~1pets~1{petId}/get/operationId");
  });
  it("lints design problems", () => {
    const issues = lintSpec(P3.doc, "3.0", { strict: true });
    const rules = issues.map((i) => i.rule);
    expect(rules).toContain("info-contact");
    expect(rules).toContain("operation-error-response");
    const sparse = lintSpec(
      {
        openapi: "3.0.3",
        info: { title: "x", version: "1" },
        servers: [{ url: "http://prod.example.com" }],
        paths: { "/Get_Items/": { get: { responses: { "400": { description: "e" } } } } },
      },
      "3.0",
    );
    expect(sparse.map((i) => i.rule)).toEqual(
      expect.arrayContaining([
        "operation-operationId",
        "operation-tags",
        "operation-success-response",
        "servers-https",
        "path-trailing-slash",
        "security-defined",
        "info-description",
      ]),
    );
  });
});

describe("conversion", () => {
  it("Swagger 2 to OpenAPI 3.0 transforms the structure", () => {
    const r = swagger2ToOas3(P2.doc).doc;
    expect(r.openapi).toBe("3.0.3");
    expect(r.servers).toEqual([{ url: "https://api.petstore.example.com/v1" }]);
    expect(r.components.schemas.Pet.properties.tag.nullable).toBe(true);
    expect(r.paths["/pets"].post.requestBody.content["application/json"].schema).toEqual({ $ref: "#/components/schemas/NewPet" });
    expect(r.paths["/pets"].post.requestBody.required).toBe(true);
    expect(r.paths["/pets"].get.parameters[0].schema).toMatchObject({ type: "integer", maximum: 100 });
    const up = r.paths["/pets/{petId}/photo"].post.requestBody.content["multipart/form-data"].schema;
    expect(up.properties.file).toEqual({ type: "string", format: "binary" });
    expect(up.required).toEqual(["file"]);
    expect(r.components.securitySchemes.api_key).toEqual({ type: "apiKey", name: "X-API-Key", in: "header" });
    expect(JSON.stringify(r)).not.toContain("#/definitions");
    expect(validateSpec(r, "3.0").filter((i) => i.severity === "error")).toEqual([]);
  });
  it("3.0 to 3.1 and back", () => {
    const up = convertVersion(P3.doc, "3.0", "3.1").doc;
    expect(up.openapi).toBe("3.1.0");
    expect(up.components.schemas.Pet.properties.tag.type).toEqual(["string", "null"]);
    expect(up.components.schemas.Pet.properties.id.examples).toEqual([7]);
    expect(validateSpec(up, "3.1").filter((i) => i.severity === "error")).toEqual([]);
    const down = oas31To30(O31.doc);
    expect(down.doc.openapi).toBe("3.0.3");
    expect(down.doc.components.schemas.Order.properties.note).toMatchObject({ type: "string", nullable: true });
    expect(down.doc.components.schemas.Order.properties.currency).toEqual({ enum: ["EUR"] });
    expect(down.doc.components.schemas.Order.properties.total).toMatchObject({ minimum: 0, exclusiveMinimum: true });
    expect(down.doc["x-webhooks"]).toBeTruthy();
    expect(down.warnings.join(" ")).toContain("webhooks");
    expect(validateSpec(down.doc, "3.0").filter((i) => i.severity === "error")).toEqual([]);
  });
  it("round trip 2 -> 3 -> 2 keeps the semantics", () => {
    const three = swagger2ToOas3(P2.doc).doc;
    const back = oas3ToSwagger2(three);
    const b = back.doc;
    expect(b.swagger).toBe("2.0");
    expect(b.host).toBe("api.petstore.example.com");
    expect(b.basePath).toBe("/v1");
    expect(b.schemes).toEqual(["https"]);
    expect(Object.keys(b.paths)).toEqual(Object.keys(P2.doc.paths));
    expect(b.definitions.Pet.required).toEqual(["id", "name"]);
    expect(b.definitions.Pet.properties.tag["x-nullable"]).toBe(true);
    const post = b.paths["/pets"].post;
    expect(post.parameters[0]).toMatchObject({ name: "body", in: "body", required: true, schema: { $ref: "#/definitions/NewPet" } });
    expect(b.paths["/pets"].get.parameters[0]).toMatchObject({ name: "limit", in: "query", type: "integer", maximum: 100 });
    const photo = b.paths["/pets/{petId}/photo"].post;
    expect(photo.consumes).toEqual(["multipart/form-data"]);
    expect(photo.parameters.find((p: any) => p.name === "file")).toMatchObject({ in: "formData", type: "file", required: true });
    expect(b.securityDefinitions.api_key).toEqual({ type: "apiKey", name: "X-API-Key", in: "header" });
    expect(validateSpec(b, "2.0").filter((i) => i.severity === "error")).toEqual([]);
    expect(JSON.stringify(b)).not.toContain("#/components");
  });
  it("3.x to 2.0 reports what cannot be kept", () => {
    const r = oas3ToSwagger2(O31.doc);
    expect(r.warnings.join(" ")).toMatch(/webhooks|oneOf|bearer|server/);
    expect(r.doc.securityDefinitions.oauth).toMatchObject({ type: "oauth2", flow: "application" });
    expect(r.doc.host).toBe("eu.orders.example.com");
  });
  it("version converter tool refuses a wrong source for swagger-2-0 tool", async () => {
    await expect(run("swagger-2-0-to-openapi-3-x", PETSTORE3_YAML)).rejects.toThrow(/Swagger 2.0/);
    const y = await run("swagger-2-0-to-openapi-3-x", PETSTORE2_JSON, { outputFormat: "yaml" });
    expect(yamlParse(y).openapi).toBe("3.0.3");
    expect(y.startsWith("# ")).toBe(true);
    const j = await run("openapi-version-converter", PETSTORE3_YAML, { target: "2.0", outputFormat: "json" });
    expect(JSON.parse(j).swagger).toBe("2.0");
  });
});

describe("breaking changes", () => {
  it("classifies the petstore release", () => {
    const next = loadSpec(PETSTORE3_NEXT_YAML);
    const ch = diffSpecs(P3.doc, "3.0", next.doc, "3.0");
    const find = (rule: string) => ch.filter((c) => c.rule === rule);
    expect(find("method-removed")[0].type).toBe("breaking");
    expect(find("parameter-now-required")[0].message).toContain("limit");
    expect(find("request-enum-value-removed").length + find("response-enum-value-removed").length).toBeGreaterThan(0);
    expect(find("request-property-added").some((c) => c.type === "breaking" && c.message.includes("owner"))).toBe(true);
    const reverse = diffSpecs(next.doc, "3.0", P3.doc, "3.0");
    expect(
      reverse.some(
        (c) => c.rule === "endpoint-added" || c.rule === "method-added" || (c.type === "non-breaking" && c.message.includes("DELETE")),
      ),
    ).toBe(true);
    expect(reverse.filter((c) => c.type === "breaking").map((c) => c.rule)).not.toContain("method-removed");
  });
  it("detects type narrowing, response removal, auth and operationId changes", () => {
    const doc2 = JSON.parse(JSON.stringify(P3.doc));
    doc2.components.schemas.Pet.properties.id.type = "string";
    delete doc2.components.schemas.Pet.properties.name;
    doc2.components.schemas.NewPet.properties.name.maxLength = 10;
    delete doc2.paths["/pets/{petId}"].get.responses["404"];
    delete doc2.paths["/pets"].post.security;
    doc2.paths["/pets"].get.security = [{ bearerAuth: [] }];
    doc2.paths["/pets"].get.operationId = "getAllPets";
    doc2.paths["/pets/{petId}"].get.deprecated = true;
    const ch = diffSpecs(P3.doc, "3.0", doc2, "3.0");
    const rules = ch.map((c) => `${c.type}:${c.rule}`);
    expect(rules).toEqual(
      expect.arrayContaining([
        "breaking:response-type-changed",
        "breaking:response-property-removed",
        "breaking:request-maxLength-changed",
        "breaking:response-removed",
        "breaking:authentication-added",
        "non-breaking:authentication-removed",
        "breaking:operation-id-changed",
        "deprecated:operation-deprecated",
      ]),
    );
  });
  it("works across versions (2.0 vs 3.0 of the same API) without breaking changes", () => {
    const ch = diffSpecs(P2.doc, "2.0", swagger2ToOas3(P2.doc).doc, "3.0");
    expect(ch.filter((c) => c.type === "breaking")).toEqual([]);
  });
  it("tool verdicts", async () => {
    const t = await run("openapi-breaking-change-detector", PETSTORE3_YAML, { other: PETSTORE3_NEXT_YAML });
    expect(t).toContain("BREAKING CHANGES FOUND");
    expect(await run("openapi-breaking-change-detector", PETSTORE3_YAML, { other: PETSTORE3_YAML })).toContain("no breaking changes");
    const cmp = await run("openapi-specification-comparison", PETSTORE3_YAML, { other: PETSTORE3_NEXT_YAML });
    expect(cmp).toContain("- DELETE /pets/{petId}");
    expect(cmp).toContain("version");
  });
});

describe("merge, split, bundle", () => {
  const other =
    "openapi: 3.0.3\ninfo: {title: Owners, version: '1'}\npaths:\n  /owners:\n    get:\n      operationId: listOwners\n      responses:\n        '200': {description: ok, content: {application/json: {schema: {$ref: '#/components/schemas/Pet'}}}}\ncomponents:\n  schemas:\n    Pet: {type: object, properties: {owner: {type: string}}}\n";
  it("reports conflicts and renames the second's components consistently", async () => {
    await expect(run("openapi-specification-merger", PETSTORE3_YAML, { other })).rejects.toThrow(/conflict/i);
    const first = yamlParse(await run("openapi-specification-merger", PETSTORE3_YAML, { other, conflict: "first" }));
    expect(first.paths["/owners"]).toBeTruthy();
    expect(first.components.schemas.Pet.required).toEqual(["id", "name"]);
    const renamed = yamlParse(await run("openapi-specification-merger", PETSTORE3_YAML, { other, conflict: "rename", prefix: "Owner" }));
    expect(renamed.components.schemas.OwnerPet).toBeTruthy();
    expect(renamed.paths["/owners"].get.responses["200"].content["application/json"].schema.$ref).toBe("#/components/schemas/OwnerPet");
    expect(renamed.paths["/pets"].get.responses["200"].content["application/json"].schema.items.$ref).toBe("#/components/schemas/Pet");
    expect(validateSpec(renamed, "3.0").filter((i) => i.severity === "error")).toEqual([]);
  });
  it("split then bundle gives the original document back", async () => {
    const split = await run("openapi-specification-splitter", PETSTORE3_YAML);
    expect(split).toContain("----- file: openapi.yaml -----");
    expect(split).toContain("----- file: paths/pets.yaml -----");
    expect(split).toContain("----- file: components/schemas/Pet.yaml -----");
    expect(split).toContain("../components/schemas/Pet.yaml");
    const bundled = yamlParse(await run("openapi-reference-bundler", split));
    expect(bundled.components.schemas).toEqual(P3.doc.components.schemas);
    expect(bundled.paths).toEqual(P3.doc.paths);
    expect(bundled.components.securitySchemes).toEqual(P3.doc.components.securitySchemes);
  });
  it("bundler never fetches and reports unresolved refs", async () => {
    const t = await run(
      "openapi-reference-bundler",
      '----- file: a.json -----\n{"openapi":"3.0.0","info":{"title":"t","version":"1"},"paths":{"/x":{"$ref":"https://evil.example/x.json"},"/y":{"$ref":"./missing.json"}}}\n',
      { outputFormat: "json" },
    );
    expect(JSON.parse(t).paths["/x"].$ref).toBe("https://evil.example/x.json");
  });
  it("bundler survives circular file refs", async () => {
    const t = await run(
      "openapi-reference-bundler",
      "----- file: openapi.yaml -----\nopenapi: 3.0.0\ninfo: {title: t, version: '1'}\npaths:\n  /a:\n    $ref: ./a.yaml\n----- file: a.yaml -----\nget:\n  responses:\n    '200': {description: x, content: {application/json: {schema: {$ref: ./a.yaml#/get/responses/200/content/application~1json/schema}}}}\n",
    );
    expect(typeof t).toBe("string");
  });
});

describe("generators", () => {
  it("skeleton generator makes a valid spec in every version", async () => {
    for (const v of ["2.0", "3.0", "3.1"]) {
      const t = await run("openapi-generator", "pets, owners", { targetVersion: v });
      const d = yamlParse(t);
      expect(validateSpec(d, v === "2.0" ? "2.0" : (v as "3.0")).filter((i) => i.severity === "error")).toEqual([]);
      expect(Object.keys(d.paths)).toContain("/pets/{petId}");
    }
  });
  it("security scheme generator covers the kinds", async () => {
    const bearer = yamlParse(await run("openapi-security-scheme-generator", "", { kind: "http-bearer" }));
    expect(bearer.components.securitySchemes.main).toMatchObject({ type: "http", scheme: "bearer", bearerFormat: "JWT" });
    expect(bearer.security).toEqual([{ main: [] }]);
    const oa = JSON.parse(
      await run("openapi-security-scheme-generator", "a:b: Do A", {
        kind: "oauth2-authorization-code",
        targetVersion: "2.0",
        outputFormat: "json",
      }),
    );
    expect(oa.securityDefinitions.main).toMatchObject({ type: "oauth2", flow: "accessCode", scopes: { "a:b": "Do A" } });
    const key = JSON.parse(await run("openapi-security-scheme-generator", "", { kind: "apikey-query", outputFormat: "json", name: "k" }));
    expect(key.components.securitySchemes.main).toMatchObject({ type: "apiKey", in: "query", name: "k" });
    await expect(run("openapi-security-scheme-generator", "", { kind: "bogus" })).rejects.toThrow();
  });
  it("editor applies edits and refuses prototype paths", async () => {
    const t = await run("openapi-editor", PETSTORE3_YAML, {
      edits: 'set info.title "X"\nappend tags {"name":"z"}\ndelete /paths/~1pets/post\nset servers/0/url "https://x.test"',
    });
    const d = yamlParse(t);
    expect(d.info.title).toBe("X");
    expect(d.tags.at(-1)).toEqual({ name: "z" });
    expect(d.paths["/pets"].post).toBeUndefined();
    await expect(run("openapi-editor", PETSTORE3_YAML, { edits: "set __proto__.x 1" })).rejects.toThrow();
    await expect(run("openapi-editor", PETSTORE3_YAML, { edits: "explode now" })).rejects.toThrow(/Line 1/);
    expect(({} as any).x).toBeUndefined();
  });
  it("formatter gives a stable key order and is idempotent", async () => {
    const messy = JSON.stringify({
      paths: {
        "/b": {
          get: {
            responses: { default: { description: "d" }, "404": { description: "n" }, "200": { description: "o" } },
            operationId: "b",
            summary: "s",
          },
        },
        "/a": { post: { responses: { "200": { description: "ok" } } } },
      },
      components: { schemas: { Z: { type: "object" }, A: { type: "string" } } },
      info: { version: "1", title: "t" },
      openapi: "3.0.0",
    });
    const once = await run("openapi-formatter", messy, { outputFormat: "yaml", sortPaths: true, sortSchemas: true });
    expect(once.indexOf("openapi:")).toBeLessThan(once.indexOf("info:"));
    expect(once.indexOf("info:")).toBeLessThan(once.indexOf("paths:"));
    expect(once.indexOf("/a:")).toBeLessThan(once.indexOf("/b:"));
    expect(once.indexOf('"200"')).toBeLessThan(once.indexOf('"404"'));
    expect(once.indexOf("default:")).toBeGreaterThan(once.indexOf('"404"'));
    expect(once.indexOf("A:")).toBeLessThan(once.indexOf("Z:"));
    const bBlock = once.slice(once.indexOf("/b:"));
    expect(bBlock.indexOf("operationId")).toBeLessThan(bBlock.indexOf("responses:"));
    expect(await run("openapi-formatter", once, { sortPaths: true, sortSchemas: true })).toBe(once);
  });
  it("viewer, endpoint extractor and schema inspector", async () => {
    expect(await run("openapi-viewer", PETSTORE3_YAML)).toContain("Endpoints (4)");
    const csv = await run("openapi-endpoint-extractor", PETSTORE3_YAML, { format: "csv", tag: "pets", method: "get" });
    expect(csv.trim().split("\n")).toHaveLength(3);
    expect(csv).toContain("listPets");
    const md = await run("openapi-endpoint-extractor", PETSTORE3_YAML, { format: "markdown" });
    expect(md).toContain("| method | path |");
    const si = await run("openapi-schema-inspector", ORDERS31_YAML);
    expect(si).toContain("circular");
    const one = await run("openapi-schema-inspector", ORDERS31_YAML, { schema: "Line" });
    expect(one).toContain("sku");
    expect(one).toContain("POST /orders");
    await expect(run("openapi-schema-inspector", ORDERS31_YAML, { schema: "Nope" })).rejects.toThrow();
  });
});

describe("code generation", () => {
  it("TypeScript client is syntactically valid TypeScript", async () => {
    const ts = await import("typescript");
    const code = await run("openapi-client-sdk-generator", PETSTORE3_YAML, { language: "typescript" });
    expect(code).toContain("async");
    expect(code).toContain("listPets(");
    expect(code).toContain("encodeURIComponent(String(args.petId))");
    const r = ts.transpileModule(code, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022 } });
    expect(r.diagnostics ?? []).toEqual([]);
    expect(code).not.toMatch(/Bearer [A-Za-z0-9]{10,}/);
  });
  it("Java and Python clients", async () => {
    const java = await run("openapi-client-sdk-generator", PETSTORE3_YAML, { language: "java", className: "PetClient" });
    expect(java).toContain("public class PetClient");
    expect(java).toContain("HttpClient");
    expect(java).toContain('"/pets/" + enc(petId)');
    const py = await run("openapi-client-sdk-generator", PETSTORE2_JSON, { language: "python" });
    expect(py).toContain("def list_pets(");
    expect(py).toContain('quote(str(pet_id), safe="")');
  });
  it("generated clients escape hostile names and descriptions", async () => {
    const evil = JSON.stringify({
      openapi: "3.0.0",
      info: { title: "x */ System.exit(1); /*", version: "1" },
      servers: [{ url: 'https://a.test/"; rm -rf' }],
      paths: {
        "/a`${process.exit()}`/{id}": {
          get: {
            operationId: 'x"; evil(); //',
            summary: "*/ attack(); /*\nline",
            parameters: [
              { name: "id", in: "path", required: true, schema: { type: "string" } },
              { name: 'q"; boom()', in: "query", schema: { type: "string" } },
            ],
            responses: { "200": { description: "ok" } },
          },
        },
      },
    });
    const ts = await import("typescript");
    const code = await run("openapi-client-sdk-generator", evil, { language: "typescript" });
    expect(ts.transpileModule(code, { reportDiagnostics: true }).diagnostics ?? []).toEqual([]);
    expect(code).not.toContain("*/ attack");
    expect(code).toContain("\\`");
    const py = await run("openapi-client-sdk-generator", evil, { language: "python" });
    expect(py).not.toMatch(/^\s*evil\(\)/m);
    const java = await run("openapi-client-sdk-generator", evil, { language: "java" });
    expect(java).not.toContain("*/ attack");
  });
  it("server stubs", async () => {
    const ex = await run("openapi-server-stub-generator", PETSTORE3_YAML, { framework: "express" });
    expect(ex).toContain('router.get("/pets/:petId"');
    expect(ex).toContain("res.status(204).end()");
    const ts = await import("typescript");
    expect(ts.transpileModule(ex, { reportDiagnostics: true }).diagnostics ?? []).toEqual([]);
    const fa = await run("openapi-server-stub-generator", PETSTORE3_YAML, { framework: "fastapi" });
    expect(fa).toContain('@app.get("/pets/{pet_id}"');
    expect(fa).toContain("class Pet(BaseModel):");
    const sp = await run("openapi-server-stub-generator", PETSTORE3_YAML, { framework: "spring", package: "com.x.api" });
    expect(sp).toContain("----- file: Models.java -----");
    expect(sp).toContain('@GetMapping(value = "/pets/{petId}"');
    expect(sp).toContain("public record Pet(");
  });
  it("test case generator", async () => {
    const json = JSON.parse(await run("openapi-test-case-generator", PETSTORE3_YAML, { format: "json" }));
    const names = json.map((c: any) => c.name);
    expect(names).toContain('Request body without required field "name"');
    expect(names).toContain("No credentials");
    expect(json.find((c: any) => c.name === "No credentials").expectStatus).toBe("401");
    expect(json.find((c: any) => c.name === "Unknown resource id").expectStatus).toBe("404");
    expect(json.some((c: any) => c.type === "boundary")).toBe(true);
    const csv = await run("openapi-test-case-generator", PETSTORE3_YAML, { format: "csv", maxCases: 5 });
    expect(csv.trim().split("\n")).toHaveLength(6);
  });
});

describe("json yaml", () => {
  it("round trips and quotes numeric-looking keys", async () => {
    const y = await run("openapi-json-to-yaml", PETSTORE2_JSON);
    expect(y).toContain('"200":');
    expect(yamlParse(y)).toEqual(JSON.parse(PETSTORE2_JSON));
    const j = await run("openapi-yaml-to-json", y);
    expect(JSON.parse(j)).toEqual(JSON.parse(PETSTORE2_JSON));
  });
  it("expands anchors and rejects duplicate keys", async () => {
    const j = JSON.parse(await run("openapi-yaml-to-json", "swagger: '2.0'\ninfo: &i {title: A, version: '1'}\nx-copy: *i\npaths: {}\n"));
    expect(j["x-copy"]).toEqual({ title: "A", version: "1" });
    await expect(run("openapi-yaml-to-json", "openapi: 3.0.0\nopenapi: 3.1.0\n")).rejects.toThrow();
  });
});

describe("previews and documentation", () => {
  const hostile = JSON.stringify({
    openapi: "3.0.0",
    info: { title: "<script>alert(1)</script>", version: '"><img src=x onerror=alert(2)>', description: "<b>bold</b> & `tick`" },
    tags: [{ name: "<i>t</i>", description: "</p><script>x</script>" }],
    paths: {
      "/<svg onload=alert(3)>": {
        get: {
          tags: ["<i>t</i>"],
          summary: "javascript:alert(4)",
          description: "' onmouseover='alert(5)",
          parameters: [{ name: "<q>", in: "query", description: "<u>d</u>", schema: { type: "string", enum: ["</script>"] } }],
          responses: {
            "200": {
              description: "<iframe src=//evil>",
              content: {
                "application/json": {
                  schema: { type: "object", properties: { "<p>": { type: "string", example: "<script>pwn()</script>" } } },
                },
              },
            },
          },
        },
      },
    },
    components: { schemas: { "<S>": { type: "object", description: "<s>x</s>", properties: { a: { type: "string" } } } } },
  });
  it("every HTML output escapes hostile strings and carries no script", async () => {
    for (const [slug, opts] of [
      ["openapi-to-html-documentation", { curl: true }],
      ["swagger-ui-preview", {}],
      ["redoc-documentation-preview", {}],
      ["openapi-documentation-generator", { format: "html", curl: true }],
    ] as const) {
      const html = await run(slug, hostile, opts as any);
      expect(html, slug).not.toMatch(/<script/i);
      expect(html, slug).not.toMatch(/<img |<iframe|<svg|<b>bold<\/b>|<i>|<u>|<q>|<p>[^<]*<\/script/i);
      expect(html, slug).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
      expect(html, slug).toContain("Content-Security-Policy");
      expect(html, slug).not.toMatch(/\son[a-z]+=["']/i.source.length ? /<[a-z][^>]*\son[a-z]+=/i : /x/);
      expect(html, slug).not.toMatch(/https?:\/\/(cdn|unpkg|cdnjs)/i);
    }
    const sw = await run("swagger-ui-preview", PETSTORE3_YAML);
    expect(sw).toContain("not loaded");
    expect(sw).toContain("<details");
    const rd = await run("redoc-documentation-preview", PETSTORE3_YAML);
    expect(rd).toContain("<nav>");
  });
  it("Markdown tables survive pipes and line breaks", async () => {
    const md = await run(
      "openapi-to-markdown-documentation",
      JSON.stringify({
        openapi: "3.0.0",
        info: { title: "T|x", version: "1" },
        paths: {
          "/a": {
            get: {
              summary: "a|b\nc",
              parameters: [{ name: "p|q", in: "query", description: "x|y\nz", schema: { type: "string" } }],
              responses: { "200": { description: "ok|\nfine" } },
            },
          },
        },
      }),
    );
    expect(md).toContain("p\\|q");
    expect(md).toContain("x\\|y z");
    expect(md).not.toMatch(/\| ok\|\n/);
    const full = await run("openapi-to-markdown-documentation", PETSTORE3_YAML, { examples: true });
    expect(full).toContain("### GET `/pets`");
    expect(full).toContain("| `name` | string | yes |");
    expect(full).toContain('"name": "Rex"');
    const doc = await run("openapi-documentation-generator", PETSTORE3_YAML, { curl: true });
    expect(doc).toContain("curl -X POST 'https://api.petstore.example.com/v1/pets'");
    expect(doc).toContain("Authorization: Bearer <TOKEN>");
  });
});

describe("postman and json schema", () => {
  it("OpenAPI to Postman collection v2.1", async () => {
    const c = JSON.parse(await run("openapi-to-postman-collection", PETSTORE3_YAML));
    expect(c.info.schema).toContain("v2.1.0");
    expect(c.item[0].name).toBe("pets");
    const post = c.item[0].item.find((i: any) => i.name === "Create a pet");
    expect(post.request.method).toBe("POST");
    expect(JSON.stringify(post.request.body)).toContain("name");
    expect(JSON.stringify(c)).toContain("{{baseUrl}}");
    expect(JSON.stringify(c)).toContain(":petId");
    expect(c.variable.map((v: any) => v.key)).toContain("baseUrl");
    expect(JSON.stringify(c)).not.toMatch(/Bearer [A-Za-z0-9]{12,}/);
  });
  it("Postman to OpenAPI infers paths, parameters and schemas", async () => {
    const d = yamlParse(await run("postman-collection-to-openapi", POSTMAN_COLLECTION));
    expect(d.openapi).toBe("3.0.3");
    expect(d.servers[0].url).toBe("https://shop.example.com/api");
    expect(Object.keys(d.paths).sort()).toEqual(["/products", "/products/{productId}"]);
    expect(d.paths["/products"].get.parameters.map((p: any) => `${p.in}:${p.name}`)).toEqual(
      expect.arrayContaining(["query:limit", "query:sort", "header:X-Trace"]),
    );
    const body = d.paths["/products"].post.requestBody.content["application/json"].schema;
    expect(body.properties.price).toEqual({ type: "number" });
    expect(body.properties.createdAt.format).toBe("date-time");
    expect(body.properties.tags).toEqual({ type: "array", items: { type: "string" } });
    expect(d.components.securitySchemes.bearerAuth).toEqual({ type: "http", scheme: "bearer" });
    expect(validateSpec(d, "3.0").filter((i) => i.severity === "error")).toEqual([]);
    await expect(run("postman-collection-to-openapi", "{}")).rejects.toThrow();
  });
  it("OpenAPI to JSON Schema and back", async () => {
    const js = JSON.parse(await run("openapi-to-json-schema", ORDERS31_YAML));
    expect(js.$schema).toContain("2020-12");
    expect(js.$defs.Order.properties.note.type).toEqual(["string", "null"]);
    expect(js.$defs.Order.properties.parent.$ref).toBe("#/$defs/Order");
    const nul = JSON.parse(await run("openapi-to-json-schema", PETSTORE3_YAML, { draft: "draft-07", schema: "Pet" }));
    expect(nul.properties.tag.type).toEqual(["string", "null"]);
    expect(nul.$schema).toContain("draft-07");
    const ops = JSON.parse(await run("openapi-to-json-schema", PETSTORE3_YAML, { scope: "operations" }));
    expect(ops["POST /pets"].request.$defs).toBeUndefined();
    expect(ops["POST /pets"].request.required).toEqual(["name"]);
    expect(ops["GET /pets"].responses["200"].items.$ref).toBe("#/$defs/Pet");
    expect(ops["GET /pets"].responses["200"].$defs.Pet).toBeTruthy();
    const { default: Ajv } = await import("ajv/dist/2020");
    const ajv = new Ajv({ strict: false });
    const validate = ajv.compile(JSON.parse(await run("openapi-to-json-schema", ORDERS31_YAML, { schema: "Line" })));
    expect(validate({ sku: "AB-12", qty: 3 })).toBe(true);
    expect(validate({ sku: "x", qty: 0 })).toBe(false);
  });
  it("JSON Schema to OpenAPI 3.0 and 3.1", async () => {
    const d = yamlParse(
      await run(
        "json-schema-to-openapi-schema",
        JSON.stringify(JSON.parse(await run("openapi-to-json-schema", ORDERS31_YAML, { schema: "Order" }))),
        { name: "Order" },
      ).catch(() => ""),
    );
    expect(d).toBeTruthy();
    const j = yamlParse(await run("json-schema-to-openapi-schema", (await import("../tools/openapi-samples")).JSON_SCHEMA_SAMPLE));
    const person = j.components.schemas.Person;
    expect(person.properties.nickname).toEqual({ type: "string", nullable: true });
    expect(person.properties.age).toMatchObject({ minimum: 0, exclusiveMinimum: true });
    expect(person.properties.kind).toEqual({ enum: ["human"] });
    expect(person.properties.address.$ref).toBe("#/components/schemas/Address");
    expect(person.$schema).toBeUndefined();
    expect(j.components.schemas.Address.properties.zip.pattern).toBe("^[0-9]{5}$");
    expect(validateSpec(j, "3.0").filter((i) => i.severity === "error")).toEqual([]);
    const j31 = yamlParse(
      await run("json-schema-to-openapi-schema", (await import("../tools/openapi-samples")).JSON_SCHEMA_SAMPLE, { target: "3.1" }),
    );
    expect(j31.components.schemas.Person.properties.nickname.type).toEqual(["string", "null"]);
    expect(j31.components.schemas.Person.properties.kind).toEqual({ const: "human" });
    expect(
      await run(
        "json-schema-to-openapi-schema",
        '{"if":{"type":"string"},"then":{"minLength":1},"patternProperties":{"^a":{"type":"string"}}}',
        { wrap: "schema", outputFormat: "json" },
      ),
    ).toContain("{");
  });
});

describe("bilingual errors", () => {
  it("fail with a translated message when the page is Khmer", async () => {
    document.documentElement.lang = "km";
    try {
      await run("openapi-validator", "hello: world");
      expect.unreachable();
    } catch (e) {
      expect(String((e as Error).message)).toMatch(/[\u1780-\u17FF]/);
    } finally {
      document.documentElement.lang = "en";
    }
  });
});
