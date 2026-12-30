import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expectToolsComplete } from "./helpers";
import { GRAPHQL_TOOLS } from "../tools/graphql";

const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8"));
const slugs: string[] = manifest.tools
  .filter((t: { groupSlug: string }) => t.groupSlug === "graphql-tools")
  .map((t: { slug: string }) => t.slug);
const run = async (slug: string, text: string, options: Record<string, unknown> = {}) => {
  const t = GRAPHQL_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = await t.run({ text, options: { ...defaults, ...options } });
  return (r as { text: string }).text;
};
const SDL = `enum Role { ADMIN READER }
input NewPost { title: String!, authorId: ID! }
type User { id: ID!, name: String!, role: Role!, posts(first: Int = 10): [Post!]! }
type Post { id: ID!, title: String!, author: User!, comments(first: Int): [Comment!]! }
type Comment { id: ID!, body: String! }
union SearchResult = User | Post
type Query { user(id: ID!): User, users(first: Int = 20): [User!]!, search(text: String!): [SearchResult!]! }
type Mutation { createPost(input: NewPost!): Post! }
type Subscription { postAdded: Post! }`;

afterEach(() => vi.unstubAllGlobals());

describe("graphql tools", () => {
  it("is complete", async () => {
    expect(slugs).toHaveLength(27);
    await expectToolsComplete(GRAPHQL_TOOLS, slugs);
  });
  it("formatter and minifier round trip", async () => {
    const f = await run("graphql-query-formatter", "query($id:ID!){user(id:$id){id,name}}");
    expect(f).toContain("query ($id: ID!) {\n  user(id: $id) {\n    id\n    name");
    expect(await run("graphql-query-formatter", "{a{b}}", { indent: 4 })).toContain("    a {");
    const m = await run(
      "graphql-query-minifier",
      '# c\nquery A { a(x: "hello  world", y: [1, 2.5]) @include(if: true) { ... on B { c } ...F } }\nfragment F on B { d }',
    );
    expect(m.trim()).toBe('query A{a(x:"hello  world"y:[1 2.5])@include(if:true){...on B{c}...F}}fragment F on B{d}');
    await expect(run("graphql-query-formatter", "{ a ")).rejects.toThrow();
  });
  it("hostile: deep nesting, huge input, NUL", async () => {
    const deep = "{a".repeat(5000) + "}".repeat(5000);
    await expect(run("graphql-query-formatter", deep)).rejects.toThrow(/deeper|nested|ជ្រៅ/);
    await expect(run("graphql-query-depth-analyzer", deep)).rejects.toThrow();
    await expect(run("graphql-query-formatter", "{a\u0000}")).rejects.toThrow();
    await expect(run("graphql-query-minifier", "  ")).rejects.toThrow();
  });
  it("validator finds schema errors with positions", async () => {
    const r = await run("graphql-query-validator", 'query { user(id: 1) { id nope } users(first: "x") { name } }', { schema: SDL });
    expect(r).toContain('Cannot query field "nope"');
    expect(r).toContain("line 1");
    expect(await run("graphql-query-validator", "{ users { id } }", { schema: SDL })).toContain("Schema validation: OK");
    expect(await run("graphql-query-validator", "{ a }")).toContain("No schema supplied");
  });
  it("query and mutation builders produce valid operations", async () => {
    const q = await run("graphql-query-builder", SDL, { field: "user", select: "id, posts.title" });
    expect(q).toContain("query UserQuery($id: ID!)");
    expect(q).toContain("user(id: $id) { id posts { title } }");
    expect(q).toContain("Validation against the schema: ok");
    const m = await run("graphql-mutation-builder", SDL, { field: "createPost" });
    expect(m).toContain("mutation CreatePostMutation($input: NewPost!)");
    expect(m).toContain('"title"');
    await expect(run("graphql-query-builder", SDL, { field: "nope" })).rejects.toThrow(/Available/);
    expect(await run("graphql-query-builder", SDL, { field: "search", typename: true })).toContain("... on User");
  });
  it("variables generate and validate", async () => {
    const op = "mutation C($input: NewPost!, $n: Int = 3, $r: Role!, $tags: [String!]) { createPost(input: $input) { id } }";
    const v = JSON.parse((await run("graphql-variable-generator", op, { schema: SDL })).split("\n# ")[0]);
    expect(v.input.title).toBeTypeOf("string");
    expect(v.r).toBe("ADMIN");
    expect(await run("graphql-variable-validator", op, { schema: SDL, variables: JSON.stringify(v) })).toContain("VALID");
    const bad = await run("graphql-variable-validator", op, { schema: SDL, variables: '{"input":{"title":1},"r":"BOSS","zzz":1}' });
    expect(bad).toContain("INVALID");
    expect(bad).toContain("$input.title");
    expect(bad).toContain("$r");
    expect(bad).toContain('"zzz"');
    await expect(run("graphql-variable-validator", op, { schema: SDL, variables: '{"__proto__":{}}' })).rejects.toThrow();
  });
  it("fragments and directives", async () => {
    const f = await run("graphql-fragment-generator", SDL, { type: "User", depth: 2 });
    expect(f).toContain("fragment UserFields on User");
    expect(f).not.toContain("posts(");
    expect(await run("graphql-fragment-generator", SDL, { type: "SearchResult" })).toContain("... on User");
    const d = await run(
      "graphql-directive-inspector",
      "directive @a on FIELD_DEFINITION\ntype Q { x: Int @a @a @b @deprecated }\nquery { f @a }",
    );
    expect(d).toContain("unknown directive");
    expect(d).toContain("used twice but not repeatable");
    expect(d).toContain("not allowed at FIELD");
  });
  it("introspection round trip", async () => {
    const q = await run("graphql-introspection-query-generator", "", { oneOf: true });
    expect(q).toContain("query IntrospectionQuery");
    expect(q).toContain("curl");
    const { buildSchema, introspectionFromSchema } = await import("graphql");
    const json = JSON.stringify({ data: introspectionFromSchema(buildSchema(SDL)) });
    const sdl = await run("graphql-introspection-viewer", json);
    expect(sdl).toContain("type User {");
    expect(sdl).toContain("union SearchResult = User | Post");
    await expect(run("graphql-introspection-viewer", '{"a":1}')).rejects.toThrow();
  });
  it("network tools: dry run and injected fetch", async () => {
    const dry = await run("graphql-request-tester", "{ a }", {
      dryRun: true,
      headers: "Authorization: Bearer topsecret",
      variables: '{"x":1}',
    });
    expect(dry).toContain("Dry run");
    expect(dry).not.toContain("topsecret");
    expect(dry).toContain("curl");
    await expect(run("graphql-request-tester", "{ a }", { dryRun: true, url: "ftp://x" })).rejects.toThrow();
    await expect(run("graphql-request-tester", "{ a ", { dryRun: true })).rejects.toThrow();
    let body = "";
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      body = String(init.body);
      return new Response('{"data":{"a":1},"errors":[{"message":"boom","path":["a"]}]}', {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const r = await run("graphql-request-tester", "query Q { a }", { dryRun: false, operationName: "Q" });
    expect(JSON.parse(body)).toEqual({ query: "query Q { a }", operationName: "Q" });
    expect(r).toContain("Partial success");
    expect(r).toContain("boom");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await run("graphql-playground", "{ a }", { dryRun: false })).toContain("CORS");
    expect(await run("graphql-playground", "{ a }", { dryRun: true, mode: "introspect" })).toContain("introspection query");
  });
  it("subscription tester with a fake WebSocket", async () => {
    const sent: string[] = [];
    class FakeWS {
      static last: FakeWS;
      readyState = 1;
      protocol = "graphql-transport-ws";
      onopen?: () => void;
      onmessage?: (e: { data: string }) => void;
      onclose?: (e: { code: number; reason: string }) => void;
      onerror?: () => void;
      constructor(
        public url: string,
        public proto: string,
      ) {
        FakeWS.last = this;
        setTimeout(() => this.onopen?.(), 0);
      }
      send(m: string) {
        sent.push(m);
        const j = JSON.parse(m);
        if (j.type === "connection_init") setTimeout(() => this.onmessage?.({ data: '{"type":"connection_ack"}' }), 0);
        if (j.type === "subscribe")
          for (let i = 0; i < 3; i++)
            setTimeout(
              () => this.onmessage?.({ data: JSON.stringify({ id: "1", type: "next", payload: { data: { postAdded: { id: i } } } }) }),
              i,
            );
      }
      close() {
        this.readyState = 3;
      }
    }
    vi.stubGlobal("WebSocket", FakeWS);
    const r = await run("graphql-subscription-tester", "subscription { postAdded { id } }", {
      dryRun: false,
      maxMessages: 2,
      connectionParams: '{"token":"t"}',
    });
    expect(r).toContain("Events received: 2");
    expect(JSON.parse(sent[0])).toEqual({ type: "connection_init", payload: { token: "t" } });
    expect(JSON.parse(sent[1]).type).toBe("subscribe");
    expect(sent.some((s) => JSON.parse(s).type === "complete")).toBe(true);
    await expect(run("graphql-subscription-tester", "query { a }", { dryRun: true })).rejects.toThrow(/not a subscription|មិនមែន/);
    await expect(run("graphql-subscription-tester", "subscription { a }", { dryRun: true, url: "https://x" })).rejects.toThrow();
    expect(await run("graphql-subscription-tester", "subscription { a }", { dryRun: true, protocol: "graphql-ws" })).toContain(
      '"type":"start"',
    );
  });
  it("schema tools", async () => {
    const renamed = await run("graphql-schema-editor", SDL, { action: "rename", edits: "User=Account\nPost.title=headline" });
    expect(renamed).toContain("type Account {");
    expect(renamed).toContain("author: Account!");
    expect(renamed).toContain("headline: String!");
    expect(renamed).toContain("Result check: valid");
    const removed = await run("graphql-schema-editor", SDL, { action: "remove", edits: "Comment" });
    expect(removed).toContain("INVALID");
    expect(await run("graphql-schema-editor", SDL, { action: "extend", edits: "extend type User { age: Int }" })).toContain("age: Int");
    expect(await run("graphql-schema-editor", "type B { x: Int }\ntype A { y: Int }\ntype Query { a: A }", { action: "sort" })).toMatch(
      /type A[\s\S]*type B/,
    );
    const gen = await run("graphql-schema-generator", "User: id:ID!, name:String!, role:Role!\nenum Role: ADMIN|USER", {
      connections: true,
    });
    expect(gen).toContain("type UserConnection");
    expect(gen).toContain("createUser(input: CreateUserInput!)");
    expect(gen).toContain("Validation: valid");
    await expect(run("graphql-schema-generator", "User id", {})).rejects.toThrow();
    const view = await run("graphql-schema-viewer", SDL);
    expect(view).toContain("union SearchResult");
    expect(await run("graphql-schema-viewer", "type Query { a: Int }\ntype Orphan { b: Int }")).toContain("unreachable");
    const val = await run("graphql-schema-validator", "type query { Get_user: user }\ntype user { id: ID }\nenum color { red }");
    expect(val).toContain("type-name");
    expect(val).toContain("enum-value");
    expect(await run("graphql-schema-validator", "type Query { a: Nope }")).toContain("SDL ERRORS");
    expect(await run("graphql-schema-validator", "type Query {")).toContain("SYNTAX ERROR");
  });
  it("comparison and breaking changes", async () => {
    const b = "type Query { a: Int }";
    const a = "type Query { a: Int, b: String }\nenum E { X Y }";
    const cmp = await run("graphql-schema-comparison", a, { other: b + "\nenum E { X }" });
    expect(cmp).toContain("- Query.b");
    expect(cmp).toContain("- E.Y");
    const br = await run("graphql-breaking-change-detector", a, { other: b });
    expect(br).toContain("FIELD_REMOVED");
    expect(br).toContain("Verdict: FAIL");
    expect(br).toContain("major");
    const safe = await run("graphql-breaking-change-detector", b, { other: a });
    expect(safe).toContain("Verdict: PASS");
    expect(
      await run("graphql-breaking-change-detector", "type Query { a(x: Int): Int }", {
        other: "type Query { a(x: Int, y: Int): Int }",
        failOn: "dangerous",
      }),
    ).toContain("OPTIONAL_ARG_ADDED");
  });
  it("response viewer", async () => {
    const r = await run(
      "graphql-response-viewer",
      '{"data":{"u":{"id":1,"p":null}},"errors":[{"message":"x","path":["u","p"],"extensions":{"code":"E1"}}]}',
      { query: "{ u { id p { z } email } }" },
    );
    expect(r).toContain("Partial success");
    expect(r).toContain("code: E1");
    expect(r).toContain("u.email");
    expect(await run("graphql-response-viewer", '{"foo":1}')).toContain("needs");
    await expect(run("graphql-response-viewer", "[")).rejects.toThrow();
  });
  it("mock responses are deterministic and type-correct", async () => {
    const q =
      'query { users(first: 2) { id name role posts { title } } search(text: "a") { __typename ... on User { name } ... on Post { title } } }';
    const a = JSON.parse(await run("graphql-mock-response-generator", SDL, { query: q }));
    expect(a.data.users).toHaveLength(2);
    expect(["ADMIN", "READER"]).toContain(a.data.users[0].role);
    expect(a.data.search[0].__typename).toBe("User");
    expect(a.data.search[1].__typename).toBe("Post");
    expect(a).toEqual(JSON.parse(await run("graphql-mock-response-generator", SDL, { query: q })));
    await expect(run("graphql-mock-response-generator", SDL, { query: "{ nope }" })).rejects.toThrow();
    const wide = "{ " + Array.from({ length: 3 }, (_, i) => `a${i}: users(first: 20) { posts { comments { id body } } }`).join(" ") + " }";
    await expect(run("graphql-mock-response-generator", SDL, { query: wide, listSize: 20 })).rejects.toThrow(/exceed/);
  });
  it("complexity: model, variables, alias bomb, fragment bomb, cycles", async () => {
    const c = await run("graphql-query-complexity-analyzer", "query($n: Int) { users(first: $n) { posts(first: 10) { id title } } }", {
      schema: SDL,
      variables: '{"n": 5}',
    });
    expect(c).toMatch(/Cost: 6\n/);
    const noVar = await run("graphql-query-complexity-analyzer", "{ users(first: 5) { id } }", { scalarCost: 1 });
    expect(noVar).toMatch(/Cost: 6\n/);
    const bomb = "{ " + Array.from({ length: 3000 }, (_, i) => `a${i}: users(first: 100) { posts(first: 100) { id } }`).join(" ") + " }";
    const r = await run("graphql-query-complexity-analyzer", bomb, { schema: SDL, maxCost: 10000 });
    expect(r).toContain("REJECT");
    expect(r).toContain("alias bomb");
    let frags = "query { ...F0 }\n";
    for (let i = 0; i < 40; i++) frags += `fragment F${i} on User { id ...F${i + 1} ...F${i + 1} }\n`;
    frags += "fragment F40 on User { id }";
    const t0 = Date.now();
    const fb = await run("graphql-query-complexity-analyzer", frags, { schema: SDL });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(fb).toContain("Verdict");
    const cyc = await run(
      "graphql-query-complexity-analyzer",
      "query { ...A }\nfragment A on User { id ...B }\nfragment B on User { ...A }",
      { schema: SDL },
    );
    expect(cyc).toContain("cycles");
    const huge = "{ " + Array.from({ length: 250_000 }, (_, i) => `a${i}:x`).join(" ") + " }";
    await expect(run("graphql-query-complexity-analyzer", huge, {})).rejects.toThrow();
  });
  it("depth analyzer expands fragments and guards cycles", async () => {
    const d = await run("graphql-query-depth-analyzer", "query { a { ...F } }\nfragment F on T { b { c } }", { maxDepth: 3 });
    expect(d).toContain("depth 3");
    expect(d).toContain("a > b > c");
    const over = await run("graphql-query-depth-analyzer", "{ a { b { c } } }", { maxDepth: 2 });
    expect(over).toContain("REJECT");
    expect(await run("graphql-query-depth-analyzer", "query { ...X }\nfragment X on T { a ...Y }\nfragment Y on T { ...X }")).toContain(
      "cycles cut",
    );
    expect(await run("graphql-query-depth-analyzer", "{ a { __typename } }", { countTypename: false })).toContain("depth 1");
  });
  it("to cURL is injection safe", async () => {
    const c = await run("graphql-to-curl-converter", '{ a(x: "it\'s $(id)") }', {
      url: "https://x.test/graphql",
      headers: "X-A: it's `x`",
      redact: false,
      variables: "",
    });
    expect(c).toContain("--data-raw");
    expect(c).toContain("'\\''");
    expect(c).not.toContain('"$(id)"');
    const g = await run("graphql-to-curl-converter", "{ users { id } }", { method: "GET", compact: true, variables: "", headers: "" });
    expect(g).toContain("query=%7Busers%7Bid%7D%7D");
    const red = await run("graphql-to-curl-converter", "{ a }", { headers: "Authorization: Bearer abc", variables: "" });
    expect(red).not.toContain("abc");
    await expect(run("graphql-to-curl-converter", "{ a }", { url: "javascript:alert(1)", variables: "" })).rejects.toThrow();
  });
  it("TypeScript output", async () => {
    const ts = await run(
      "graphql-to-typescript-converter",
      "scalar DateTime\ntype T { when: DateTime!, tags: [String!], n: Int }\n" + SDL.replace(/type Query[^\n]*\n/, "type Query { t: T }\n"),
      { scalars: '{"DateTime":"string"}' },
    );
    expect(ts).toContain("when: string;");
    expect(ts).toContain("tags: Array<string> | null;");
    expect(ts).toContain('export type Role = "ADMIN" | "READER";');
    expect(ts).toContain("export interface NewPost {");
    expect(ts).toContain("export type SearchResult = User | Post;");
    expect(ts).toContain("UserPostsArgs");
    expect(await run("graphql-to-typescript-converter", "enum E { A }\ntype Query { a: E }", { enums: "enum" })).toContain('A = "A",');
    await expect(run("graphql-to-typescript-converter", SDL, { scalars: '{"X":"string; evil()"}' })).rejects.toThrow();
  });
  it("documentation escapes tables", async () => {
    const md = await run(
      "graphql-documentation-generator",
      '"""A | pipe <b>"""\ntype Query { a(x: Int = 1): String @deprecated(reason: "no") }',
    );
    expect(md).toContain("# GraphQL API Reference");
    expect(md).toContain("A \\| pipe &lt;b&gt;");
    expect(md).toContain("**Deprecated:** no");
    expect(md).toContain("| `a` | `x: Int = 1` | `String` |");
  });
});
