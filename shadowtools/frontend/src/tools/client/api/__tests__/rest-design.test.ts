import { afterEach, describe, expect, it, vi } from "vitest";
import { expectToolsComplete, runSample } from "./helpers";
import { REST_TOOLS } from "../tools/rest-design";
import { ulid } from "../tools/rest-design-2";
import { collectionName, singular, plural, parseFields, checkPath } from "../core/restdesign";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8"));

const slugs = (manifest as { tools: { groupSlug: string; slug: string }[] }).tools
  .filter((t: { groupSlug: string }) => t.groupSlug === "rest-api-design-tools")
  .map((t: { slug: string }) => t.slug);
const run = async (slug: string, text: string, options: Record<string, unknown> = {}) => {
  const t = REST_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = await t.run({ text, options: { ...defaults, ...options } });
  return (r as { text: string }).text;
};

afterEach(() => vi.unstubAllGlobals());

describe("rest design", () => {
  it("is complete", async () => {
    expect(slugs).toHaveLength(24);
    await expectToolsComplete(REST_TOOLS, slugs);
  });
  it("word forms", () => {
    expect(plural("category")).toBe("categories");
    expect(plural("person")).toBe("people");
    expect(singular("addresses")).toBe("address");
    expect(collectionName("UserProfile")).toBe("user-profiles");
    expect(() => collectionName("!!!")).toThrow();
  });
  it("fields reject __proto__ and bad types", () => {
    expect(() => parseFields("__proto__:string")).toThrow();
    expect(() => parseFields("a:wat")).toThrow();
    expect(parseFields("a:int!, b:string[]")[1].array).toBe(true);
  });
  it("naming validator flags every rule with a fix", async () => {
    const t = await run("rest-api-naming-validator", "GET /getUsers\nPOST /user/\nGET /Users/{user_id}/Orders.json");
    expect(t).toContain("verb-in-path");
    expect(t).toContain("trailing-slash");
    expect(t).toContain("file-extension");
    expect(t).toContain("Verdict: FAIL");
    expect(t.match(/fix:/g)!.length).toBeGreaterThan(4);
    expect(checkPath("/v1/users/{id}")).toHaveLength(0);
  });
  it("crud endpoints use correct statuses", async () => {
    const t = await run("rest-api-crud-endpoint-generator", "id:uuid, name:string!", { resource: "category" });
    expect(t).toContain("/categories/{id}");
    expect(t).toMatch(/POST\s+\/categories\s+201/);
    expect(t).toMatch(/DELETE\s+\/categories\/\{id\}\s+204/);
  });
  it("resource designer caps nesting", async () => {
    const t = await run("rest-api-resource-designer", "author has many posts\npost has many comments\ncomment has many reactions", {
      maxDepth: 3,
    });
    expect(t).toContain("/authors/{id}/posts");
    expect(t).toContain("/posts/{id}/comments");
    expect(t).toContain("/authors/{id}/posts/{id}/comments");
    expect(t).toContain("limit 3");
    const flat = await run("rest-api-resource-designer", "author has many posts", { maxDepth: 1 });
    expect(flat).toContain("flattened");
  });
  it("route builder inserts params", async () => {
    const t = await run("rest-api-route-builder", "users > orders > items", { paramStyle: "colon" });
    expect(t).toContain("/users/:id/orders/:id/items");
    const r = await run("rest-api-route-builder", "users > orders", { idStyle: "resourceId" });
    expect(r).toContain("/users/{userId}/orders");
  });
  it("versioning shows four strategies", async () => {
    const t = await run("rest-api-versioning-generator", "/users/42", { version: "v3" });
    expect(t).toContain("GET https://api.example.com/v3/users/42");
    expect(t).toContain("application/vnd.example.v3+json");
    await expect(run("rest-api-versioning-generator", "/users", { version: "x" })).rejects.toThrow();
  });
  it("bodies exclude read-only and are deterministic", async () => {
    const a = await run("rest-api-request-body-generator", "id:uuid, name:string!, createdAt:datetime", { seed: 3 });
    expect(a).not.toContain('"id"');
    expect(a).toBe(await run("rest-api-request-body-generator", "id:uuid, name:string!, createdAt:datetime", { seed: 3 }));
    const r = await run("rest-api-response-body-generator", "id:integer, t:string", { shape: "collection", count: 4 });
    expect(r).toContain("X-Total-Count: 4");
  });
  it("error formats", async () => {
    const t = await run("rest-api-error-response-generator", "email: bad", { status: 401, format: "problem-json" });
    expect(t).toContain("WWW-Authenticate");
    expect(t).toContain("application/problem+json");
    expect(await run("rest-api-error-response-generator", "", { format: "google", status: 404 })).toContain("NOT_FOUND");
  });
  it("pagination math and Link header", async () => {
    const t = await run("rest-api-pagination-generator", "https://x.test/users", { style: "offset", total: 95, limit: 20, page: 5 });
    expect(t).toContain('rel="prev"');
    expect(t).not.toContain('rel="next"');
    expect(t).toContain("offset=80");
    expect(t).toContain("X-Total-Count: 95");
    await expect(run("rest-api-pagination-generator", "ftp://x", {})).rejects.toThrow();
  });
  it("filter/sort use whitelist and reject injection", async () => {
    expect(await run("rest-api-filtering-generator", "age:integer", { style: "brackets" })).toContain("filter[age][gte]");
    await expect(run("rest-api-sorting-generator", "name; DROP TABLE x", {})).rejects.toThrow();
    expect(await run("rest-api-sorting-generator", "name, price", { default: "-price" })).toContain("price DESC");
  });
  it("search escapes LIKE", async () => {
    const t = await run("rest-api-search-endpoint-generator", "name, email");
    expect(t).toContain("50\\%\\_off");
  });
  it("bulk atomic vs partial", async () => {
    const items = '[{"name":"a"},{"name":""},{"name":"c"}]';
    const p = await run("rest-api-bulk-operation-generator", items, { mode: "partial" });
    expect(p).toContain("207 Multi-Status");
    expect(p).toContain('"failed": 1');
    const a = await run("rest-api-bulk-operation-generator", items, { mode: "atomic" });
    expect(a).toContain("422 Unprocessable Content");
    expect(a).toContain("Nothing was applied");
  });
  it("wrapper styles", async () => {
    expect(await run("rest-api-response-wrapper-generator", '{"id":1}', { style: "json-api", resource: "article" })).toContain(
      '"type": "articles"',
    );
    expect(await run("rest-api-response-wrapper-generator", "[1]", { style: "status-envelope" })).toContain('"status": "success"');
  });
  it("status selector", async () => {
    expect(await run("rest-api-status-code-selector", "validation failed for the email field")).toContain("1. 422");
    expect(await run("rest-api-status-code-selector", "user is not logged in, missing token")).toContain("1. 401");
    expect(await run("rest-api-status-code-selector", "zzz")).toContain("No keyword matched");
  });
  it("problem details validates the RFC", async () => {
    const t = await run("rest-api-problem-details-generator", '{"ab":1,"title":"x"}', { type: "about:blank", title: "Nope", status: 404 });
    expect(t).toContain("reason phrase");
    expect(t).toContain("collides");
    await expect(run("rest-api-problem-details-generator", '{"__proto__":1}', {})).rejects.toThrow();
    expect(await run("rest-api-problem-details-generator", '{"a<b":"<x>"}', { format: "xml" })).toContain("&lt;x&gt;");
  });
  it("ulid vectors and keys", async () => {
    const u = ulid(1469918176385, new Uint8Array(10));
    expect(u).toHaveLength(26);
    expect(u.startsWith("01ARYZ6S41")).toBe(true);
    const t = await run("rest-api-idempotency-key-generator", "POST /x {}", { kind: "uuid-v4", count: 3 });
    expect(
      t
        .split("\n")
        .slice(0, 3)
        .every((l) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(l)),
    ).toBe(true);
    expect(t).toMatch(/[0-9a-f]{64}/);
    await expect(run("rest-api-idempotency-key-generator", "", { prefix: "a b" })).rejects.toThrow();
  });
  it("idempotency tester sends the same key and compares", async () => {
    const keys: string[] = [];
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      keys.push(new Headers(init.headers).get("idempotency-key")!);
      return new Response('{"id":1}', { status: 201, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", f);
    const t = await run("rest-api-idempotency-tester", "curl -X POST https://api.example.com/p -d '{}'", {
      dryRun: false,
      attempts: 3,
      key: "k1",
    });
    expect(f).toHaveBeenCalledTimes(3);
    expect(new Set(keys)).toEqual(new Set(["k1"]));
    expect(t).toContain("PASS");
    let n = 0;
    vi.stubGlobal("fetch", async () => new Response(`{"id":${n++}}`, { status: 201 }));
    expect(await run("rest-api-idempotency-tester", "curl -X POST https://api.example.com/p -d '{}'", { dryRun: false })).toContain("FAIL");
    const dry = await run("rest-api-idempotency-tester", "curl -X POST https://api.example.com/p", { dryRun: true });
    expect(dry).toContain("Dry run");
  });
  it("hateoas formats", async () => {
    const hal = await run("rest-api-hateoas-link-generator", '{"id":7}', { relations: "orders" });
    expect(hal).toContain('"_links"');
    expect(hal).toContain("/users/7/orders");
    expect(await run("rest-api-hateoas-link-generator", '{"id":7}', { format: "siren", actions: "delete" })).toContain(
      '"method": "DELETE"',
    );
  });
  it("contract generator output validates", async () => {
    const spec = await run("rest-api-contract-generator", "users: id:uuid, name:string!");
    expect(spec).toContain("/users/{id}");
    const v = await run("rest-api-contract-validator", spec);
    expect(v).toContain("Verdict: PASS");
    const bad = await run(
      "rest-api-contract-validator",
      "openapi: 3.1.0\ninfo: {title: t}\npaths:\n  /a/{id}:\n    get:\n      operationId: x\n      responses: {}\n    post:\n      operationId: x\n      responses: {'200': {content: {a: {schema: {$ref: '#/components/schemas/N'}}}}}\n",
    );
    expect(bad).toContain("path-param-declared");
    expect(bad).toContain("operation-id-unique");
    expect(bad).toContain("ref-resolve");
    expect(bad).toContain("FAIL");
    await expect(run("rest-api-contract-validator", "GET /x", {})).rejects.toThrow();
  });
  it("analyzer and best practices", async () => {
    const a = await run("rest-api-design-analyzer", "GET /users\nPOST /users\nGET /users/{id}");
    expect(a).toContain("Resources: 1");
    expect(a).toContain("missing update, delete");
    const b = await run("rest-api-best-practices-checker", "GET /getUsers\nPUT /users");
    expect(b).toContain("[FAIL] URL naming");
    expect(b).toContain("N/A");
    expect(b).toContain("targets a collection");
  });
  it("hostile input", async () => {
    await expect(run("rest-api-naming-validator", "a\u0000b")).rejects.toThrow();
    const big = Array.from({ length: 2500 }, (_, i) => `GET /r${i}`).join("\n");
    await expect(run("rest-api-naming-validator", big)).rejects.toThrow();
    await runSample(REST_TOOLS["rest-api-resource-designer"], { input: "a has many a" });
  });
});
