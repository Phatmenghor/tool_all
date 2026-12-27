/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
import { compilePath, matchPath, buildPath, candidates } from "../core/c-pattern";
import { toStyle } from "../core/c-route-style";
import { routingTools } from "../tools/routing";
import { toEngine } from "../core/spec";
import type { TextOut } from "../../shared/report";

const run = async (slug: string, input: string, o: Record<string, unknown> = {}): Promise<any> => {
  const r = await toEngine(routingTools[slug])({ text: input, options: { input, ...o } });
  return (r as TextOut).text !== undefined ? (r as TextOut).text : (r as Record<string, any>);
};

describe("path pattern engine", () => {
  it("understands every syntax", () => {
    expect(matchPath(compilePath("/users/:id"), "/users/42")).toEqual({ id: "42" });
    expect(matchPath(compilePath("/users/{id}"), "/users/42/")).toEqual({ id: "42" });
    expect(matchPath(compilePath("/users/[id]"), "/users/a%20b")).toEqual({ id: "a b" });
    expect(matchPath(compilePath("/u/<int:id>"), "/u/7")).toEqual({ id: "7" });
    expect(matchPath(compilePath("/u/<int:id>"), "/u/x")).toBeNull();
    expect(matchPath(compilePath("/docs/[...slug]"), "/docs/a/b/c")).toEqual({ slug: "a/b/c" });
    expect(matchPath(compilePath("/docs/[...slug]"), "/docs")).toBeNull();
    expect(matchPath(compilePath("/docs/[[...slug]]"), "/docs")).toEqual({});
    expect(matchPath(compilePath("/a/:b?"), "/a")).toEqual({});
    expect(matchPath(compilePath("/f/{path+}"), "/f/x/y")).toEqual({ path: "x/y" });
    expect(matchPath(compilePath("/o/{id:[0-9]+}"), "/o/12")).toEqual({ id: "12" });
    expect(matchPath(compilePath("/o/{id:[0-9]+}"), "/o/ab")).toBeNull();
    expect(matchPath(compilePath("/file-:name.json"), "/file-x.json")).toEqual({ name: "x" });
    expect(matchPath(compilePath("/users/:id", { strict: true }), "/users/1/")).toBeNull();
  });
  it("refuses catastrophic regexes and duplicates", () => {
    expect(() => compilePath("/a/:id((a+)+)")).toThrow();
    expect(() => compilePath("/a/:id/:id")).toThrow();
    expect(() => compilePath("/a/{id")).toThrow();
  });
  it("builds paths with strict encoding", () => {
    const c = compilePath("/users/:id/files/:path+");
    expect(buildPath(c, { id: "a/b", path: "x y/z" })).toBe("/users/a%2Fb/files/x%20y/z");
    expect(() => buildPath(c, { id: "1" })).toThrow();
  });
  it("candidates match their own pattern", () => {
    for (const p of ["/a/:b", "/a/:b?", "/a/:b+", "/x/*"])
      for (const c of candidates(compilePath(p))) expect(matchPath(compilePath(p), c)).not.toBeNull();
  });
  it("converts between styles", () => {
    const c = compilePath("/docs/:slug+");
    expect(toStyle(c, "nextjs").route).toBe("/docs/[...slug]");
    expect(toStyle(c, "spring").route).toBe("/docs/{*slug}");
    expect(toStyle(c, "openapi").route).toBe("/docs/{slug+}");
    expect(toStyle(compilePath("/a/:b?"), "express5").route).toBe("/a{/:b}");
    expect(toStyle(compilePath("/a/[[...x]]"), "rails").route).toBe("/a/*x");
  });
});

describe("routing tools", () => {
  it("regex generator output matches and rejects", async () => {
    const r = await run("url-regex-generator", "https://example.com/a?b=1\nftp://example.com\nnot a url");
    expect(r.tests.map((t: any) => t.matches)).toEqual([true, false, false]);
    expect(() => new RegExp(r.pattern)).not.toThrow();
  });
  it("regex tester refuses nested quantifiers", async () => {
    await expect(run("url-regex-tester", "aaaa", { pattern: "(a+)+$" })).rejects.toThrow();
    const r = await run("url-regex-tester", "https://x.org/users/42", { pattern: "/users/(?<id>\\d+)$", flags: "" });
    expect(r.results[0].named).toEqual({ id: "42" });
  });
  it("url pattern matcher", async () => {
    const r = await run("url-pattern-matcher", "https://acme.example.com/api/v2/items?x=1\nhttps://acme.example.com/other", {
      pattern: "https://:tenant.example.com/api/:version/*?*",
    });
    expect(r.results[0].matched).toBe(true);
    expect(r.results[0].groups.hostname).toEqual({ tenant: "acme" });
    expect(r.results[1].matched).toBe(false);
  });
  it("route matcher honours precedence", async () => {
    const routes = "/users/:id -> show\n/users/me -> me";
    expect((await run("url-route-matcher", "/users/me", { routes, precedence: "declaration" })).results[0].winner.handler).toBe("show");
    expect((await run("url-route-matcher", "/users/me", { routes, precedence: "specific" })).results[0].winner.handler).toBe("me");
  });
  it("conflict detector finds shadowing and identical shapes", async () => {
    const r = await run("url-route-conflict-detector", "GET /users/:id\nGET /users/me\nGET /users/:name");
    const types = r.details.map((d: any) => d.type);
    expect(types).toContain("shadowed-if-first-wins");
    expect(types).toContain("identical-shape");
  });
  it("validator flags traversal and bad values", async () => {
    const r = await run("url-route-parameter-validator", "id=../etc/passwd\nid=42", { rules: "id:uint" });
    expect(r.results[0].valid).toBe(false);
    expect(r.results[0].problems.join()).toMatch(/traversal/);
    expect(r.results[1].valid).toBe(true);
  });
  it("RFC 6570 expansion examples through the template tool", async () => {
    const r = await run("url-template-variable-extractor", "{var:3}\n{/list*,path:4}\n{;x,y}\n{?x,y,empty}\n{+path}/here\n{#path}", {
      values: JSON.stringify({ var: "value", list: ["red", "green", "blue"], path: "/foo/bar", x: "1024", y: "768", empty: "" }),
    });
    expect(r.results.map((x: any) => x.expanded)).toEqual([
      "val",
      "/red/green/blue/%2Ffoo",
      ";x=1024;y=768",
      "?x=1024&y=768&empty=",
      "/foo/bar/here",
      "#/foo/bar",
    ]);
  });
  it("wildcard generator and tester agree", async () => {
    const g = await run("url-wildcard-pattern-generator", "https://a.example.com/img/1.png\nhttps://b.example.com/img/2.png");
    expect(g.pattern).toBe("https://*.example.com/img/*");
    expect(g.coversAllSamples).toBe(true);
    const t = await run("url-wildcard-pattern-tester", "https://x.example.com/img/a/b.png\nhttps://x.example.com/img/a.png", {
      pattern: "https://*.example.com/img/*",
    });
    expect(t.results.map((x: any) => x.matched)).toEqual([false, true]);
  });
  it("code generators emit the expected shapes", async () => {
    expect(await run("nextjs-route-generator", "/users/:id")).toContain("// FILE: app/users/[id]/page.tsx");
    expect(await run("spring-boot-route-generator", "GET /users/:id")).toContain('@GetMapping("/users/{id}")');
    expect(await run("express-route-generator", "GET /a/:b?", { version: "5" })).toContain('"/a{/:b}"');
    expect(await run("nginx-location-pattern-generator", "/users/:id")).toContain('location ~ "^/users/(?<id>[^/]+)/?$"');
    expect(await run("apache-rewrite-pattern-generator", "/users/:id")).toContain("RewriteRule ^users/([^/]+)/?$ /index.php?id=$1 [L,QSA]");
    expect(await run("api-gateway-route-pattern-generator", "GET /users/:id", { gateway: "aws-api-gateway" })).toContain("get /users/{id}");
  });
  it("survives hostile input", async () => {
    const big = `/a/${"%".repeat(3000)}`;
    await expect(run("url-path-variable-extractor", big, { route: "/a/:x" })).resolves.toBeTruthy();
    await expect(run("url-path-variable-extractor", `/a/${"%".repeat(100000)}`, { route: "/a/:x" })).rejects.toThrow(/4096/);
    await expect(run("url-route-matcher", "/x\0", { routes: "/x" })).rejects.toThrow();
    await expect(run("url-routing-rule-analyzer", "x".repeat(5000))).rejects.toThrow();
  });
});
