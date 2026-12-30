import { createHash, createHmac } from "node:crypto";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const CAT = "url-tools";

async function runObj(slug: string, options: Record<string, unknown>, text?: string): Promise<Record<string, unknown>> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("object");
  return res as Record<string, unknown>;
}

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string): string {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

describe("A05 url-tools known-answer tests (batch 3: routing & protocols)", () => {
  // ---------------------------------------------------------------------------
  // Routing & pattern tools (22)
  // ---------------------------------------------------------------------------
  kat(CAT, "url-regex-generator", "RFC 3986 scheme allowlist + compiled RegExp match", async () => {
    const r = await runObj(
      "url-regex-generator",
      {
        schemes: "http,https",
        host: "domain",
        port: true,
        path: true,
        query: true,
        fragment: true,
        anchored: true,
        flavor: "python",
      },
      "https://example.com:8443/a/b?k=1#top\nftp://example.com/file\nnot a url",
    );
    const re = new RegExp(String(r.pattern));
    expect(re.test("https://example.com:8443/a/b?k=1#top")).toBe(true);
    expect(re.test("ftp://example.com/file")).toBe(false);
    expect(re.test("not a url")).toBe(false);
    expect(String(r.literal)).toBe(`r"${String(r.pattern)}"`);
    const tests = r.tests as { text: string; matches: boolean }[];
    expect(tests.map((t) => t.matches)).toEqual([true, false, false]);
  });

  kat(CAT, "url-regex-tester", "ECMA-262 named capture group match", async () => {
    const r = await runObj(
      "url-regex-tester",
      { pattern: "/users/(?<id>\\d+)$", flags: "" },
      "https://example.com/users/42\nhttps://example.com/users/abc",
    );
    expect(r.matched).toBe(1);
    expect(r.total).toBe(2);
    const results = r.results as { matched: boolean; named?: Record<string, string>; groups?: string[] }[];
    expect(results[0].matched).toBe(true);
    expect(results[0].named).toEqual({ id: "42" });
    expect(results[0].groups).toEqual(["42"]);
    expect(results[1].matched).toBe(false);
  });

  kat(CAT, "url-pattern-builder", "WHATWG URLPattern serialized string and constructor", async () => {
    const r = await runObj("url-pattern-builder", {
      protocol: "https",
      hostname: ":tenant.example.com",
      port: "",
      pathname: "/api/:version/*",
      search: "*",
      hash: "",
    });
    expect(r.pattern).toBe("https://:tenant.example.com/api/:version/*?*");
    expect(String(r.javascript)).toContain('hostname: ":tenant.example.com"');
    expect(String(r.javascript)).toContain('pathname: "/api/:version/*"');
    expect(r.shortForm).toBe('new URLPattern("https://:tenant.example.com/api/:version/*?*")');
  });

  kat(CAT, "url-pattern-matcher", "WHATWG URLPattern component & parameter matching", async () => {
    const r = await runObj(
      "url-pattern-matcher",
      { pattern: "https://:tenant.example.com/users/:id" },
      "https://acme.example.com/users/42\nhttps://acme.example.com/users/42/edit\nhttp://acme.example.com/users/42",
    );
    expect(r.matched).toBe(1);
    expect(r.total).toBe(3);
    const results = r.results as {
      matched: boolean;
      failedComponent: string | null;
      groups: Record<string, Record<string, string>>;
    }[];
    expect(results[0].matched).toBe(true);
    expect(results[0].groups.hostname).toEqual({ tenant: "acme" });
    expect(results[0].groups.pathname).toEqual({ id: "42" });
    expect(results[1].matched).toBe(false);
    expect(results[1].failedComponent).toBe("pathname");
    expect(results[2].matched).toBe(false);
    expect(results[2].failedComponent).toBe("protocol");
  });

  kat(CAT, "url-route-matcher", "Declaration-order vs specificity route precedence", async () => {
    const routes = "GET /users/:id -> show\nGET /users/me -> me\nGET /files/:path+ -> files";
    const decl = await runObj(
      "url-route-matcher",
      { routes, precedence: "declaration", caseInsensitive: false, strict: false },
      "GET /users/me\nGET /files/a/b/c.txt",
    );
    const declRes = decl.results as { winner: { handler: string; params: Record<string, string> }; alsoMatches: unknown[] }[];
    expect(declRes[0].winner.handler).toBe("show");
    expect(declRes[0].winner.params).toEqual({ id: "me" });
    expect(declRes[0].alsoMatches).toHaveLength(1);
    expect(declRes[1].winner.handler).toBe("files");
    expect(declRes[1].winner.params).toEqual({ path: "a/b/c.txt" });

    const spec = await runObj(
      "url-route-matcher",
      { routes, precedence: "specific", caseInsensitive: false, strict: false },
      "GET /users/me",
    );
    const specRes = spec.results as { winner: { handler: string } }[];
    expect(specRes[0].winner.handler).toBe("me");
  });

  kat(CAT, "url-route-generator", "Standard REST CRUD routes for nested resources", async () => {
    const r = await runObj("url-route-generator", { style: "express", prefix: "/api/v1" }, "users\nusers/orders");
    expect(r.count).toBe(12);
    const rows = r.rows as { method: string; route: string; action: string }[];
    expect(rows[0]).toEqual({ method: "GET", route: "/api/v1/users", action: "list" });
    expect(rows[2]).toEqual({ method: "GET", route: "/api/v1/users/:userId", action: "read" });
    expect(rows[6]).toEqual({ method: "GET", route: "/api/v1/users/:userId/orders", action: "list" });
    expect(rows[11]).toEqual({ method: "DELETE", route: "/api/v1/users/:userId/orders/:orderId", action: "delete" });
  });

  kat(CAT, "url-path-variable-extractor", "RFC 3986 percent-decoded route path variable extraction", async () => {
    const r = await runObj(
      "url-path-variable-extractor",
      { route: "/users/:id/posts/:postId", caseInsensitive: false, strict: false },
      "/users/42/posts/hello%20world\n/users/42",
    );
    expect(r.variables).toEqual(["id", "postId"]);
    expect(r.matched).toBe(1);
    const results = r.results as { matched: boolean; variables?: Record<string, string> }[];
    expect(results[0].matched).toBe(true);
    expect(results[0].variables).toEqual({ id: "42", postId: "hello world" });
    expect(results[1].matched).toBe(false);
  });

  kat(CAT, "url-path-parameter-builder", "RFC 3986 path segment and query parameter encoding", async () => {
    const r = await runObj("url-path-parameter-builder", {
      route: "/users/:id/posts/:postId",
      values: "id=42\npostId=hello world/v1",
      query: "sort=desc\nfilter=a&b",
      base: "https://api.example.com",
    });
    expect(r.path).toBe("/users/42/posts/hello%20world%2Fv1");
    expect(r.url).toBe("https://api.example.com/users/42/posts/hello%20world%2Fv1?sort=desc&filter=a%26b");
  });

  kat(CAT, "url-route-parameter-validator", "Typed route parameter rules + Gregorian calendar + traversal checks", async () => {
    const r = await runObj(
      "url-route-parameter-validator",
      { rules: "id:uint\nslug:slug\nday:date\nrole:enum:user|admin\nn:range:1..100" },
      "id=42\nslug=my-post\nday=2024-02-30\nrole=admin\nn=500\nid=../etc/passwd",
    );
    expect(r.valid).toBe(3);
    expect(r.invalid).toBe(3);
    const results = r.results as { variable: string; valid: boolean; problems: string[] }[];
    expect(results[0].valid).toBe(true);
    expect(results[1].valid).toBe(true);
    expect(results[2].valid).toBe(false);
    expect(results[2].problems).toContain("not a real calendar date");
    expect(results[3].valid).toBe(true);
    expect(results[4].valid).toBe(false);
    expect(results[4].problems).toContain("not in 1..100");
    expect(results[5].valid).toBe(false);
    expect(results[5].problems).toContain("path traversal sequence");
  });

  kat(CAT, "url-wildcard-pattern-generator", "Minimal covering glob inference across sample URLs", async () => {
    const r = await runObj(
      "url-wildcard-pattern-generator",
      { hostWildcard: true },
      "https://a.example.com/img/1.png\nhttps://b.example.com/img/2.png",
    );
    expect(r.pattern).toBe("https://*.example.com/img/*");
    expect(r.coversAllSamples).toBe(true);
    expect(r.samples).toBe(2);
  });

  kat(CAT, "url-wildcard-pattern-tester", "Shell glob semantics (* single segment vs ** multi-segment)", async () => {
    const r = await runObj(
      "url-wildcard-pattern-tester",
      { pattern: "https://*.example.com/**/*.png", caseInsensitive: false },
      "https://cdn.example.com/img/a/b.png\nhttps://cdn.example.com/b.png\nhttps://cdn.example.com/x.jpg",
    );
    expect(r.matched).toBe(2);
    expect(r.total).toBe(3);
    const results = r.results as { matched: boolean }[];
    expect(results.map((x) => x.matched)).toEqual([true, true, false]);
  });

  kat(CAT, "url-template-variable-extractor", "RFC 6570 section 3.2 test vectors (levels 1-4)", async () => {
    const r = await runObj(
      "url-template-variable-extractor",
      { values: JSON.stringify({ var: "value", list: ["red", "green", "blue"], path: "/foo/bar", x: "1024", y: "768" }) },
      "{var:3}\n{/list*,path:4}\n{;x,y}\n{&x}",
    );
    const results = r.results as { level: number; expanded: string; issues: unknown[] }[];
    expect(results.map((x) => x.issues.length)).toEqual([0, 0, 0, 0]);
    expect(results[0].level).toBe(4);
    expect(results[0].expanded).toBe("val");
    expect(results[1].expanded).toBe("/red/green/blue/%2Ffoo");
    expect(results[2].level).toBe(3);
    expect(results[2].expanded).toBe(";x=1024;y=768");
    expect(results[3].expanded).toBe("&x=1024");
  });

  kat(CAT, "url-template-comparison", "RFC 6570 variable set and operator diff", async () => {
    const r = await runObj("url-template-comparison", { other: "/users/{id}{?page}" }, "/users{/id}{?page,size}");
    expect(r.shared).toEqual(["id", "page"]);
    expect(r.onlyInFirst).toEqual(["size"]);
    expect(r.onlyInSecond).toEqual([]);
    expect(r.operatorOrModifierChanged).toEqual(["id"]);
    expect(r.sameForSampleValues).toBe(false);
    const exp = r.sampleExpansion as { first: string; second: string };
    expect(exp.first).toBe("/users/v-id?page=v-page&size=v-size");
    expect(exp.second).toBe("/users/v-id?page=v-page");
  });

  kat(CAT, "url-route-conflict-detector", "Identical shape, shadowing and method separation", async () => {
    const r = await runObj(
      "url-route-conflict-detector",
      { caseInsensitive: false },
      "GET /users/:id -> show\nGET /users/me -> me\nGET /users/:name -> byName\nPOST /users/:id -> update",
    );
    expect(r.routes).toBe(4);
    const details = r.details as { type: string; first: string; second: string }[];
    expect(details.some((d) => d.type === "shadowed-if-first-wins" && d.second === "GET /users/me")).toBe(true);
    expect(details.some((d) => d.type === "identical-shape" && d.second === "GET /users/:name")).toBe(true);
    // POST /users/:id must NOT conflict with GET routes
    expect(details.some((d) => d.second.startsWith("POST"))).toBe(false);
  });

  kat(CAT, "url-routing-rule-analyzer", "Catch-all shadowing, case mismatch and trailing slash lint", async () => {
    const r = await runObj(
      "url-routing-rule-analyzer",
      {},
      "GET /files/:path* -> files\nGET /files/logo.png -> logo\nGET /Users/:id -> a\nGET /users/:id/ -> b",
    );
    expect(r.routes).toBe(4);
    expect(Number(r.high)).toBeGreaterThanOrEqual(1);
    const details = r.details as { severity: string; line: number; message: string }[];
    expect(details.some((d) => d.severity === "high" && d.line === 2 && d.message.includes("catch-all"))).toBe(true);
    expect(details.some((d) => d.severity === "medium" && d.message.includes("letter case or trailing slash"))).toBe(true);
  });

  kat(CAT, "dynamic-route-generator", "Cross-framework route syntax translation", async () => {
    const r = await runObj("dynamic-route-generator", { target: "all" }, "/users/:id/posts/:postId\n/docs/[...slug]");
    const results = r.results as { variables: string[]; converted: Record<string, { route: string; notes: string[] }> }[];
    expect(results[0].variables).toEqual(["id", "postId"]);
    expect(results[0].converted.nextjs.route).toBe("/users/[id]/posts/[postId]");
    expect(results[0].converted.spring.route).toBe("/users/{id}/posts/{postId}");
    expect(results[0].converted.flask.route).toBe("/users/<id>/posts/<postId>");
    expect(results[0].converted.django.route).toBe("/users/<str:id>/posts/<str:postId>");
    expect(results[1].converted.express5.route).toBe("/docs/*slug");
    expect(results[1].converted.spring.route).toBe("/docs/{*slug}");
    expect(results[1].converted.fastapi.route).toBe("/docs/{slug:path}");
  });

  kat(CAT, "nextjs-route-generator", "Next.js 15 App Router async Promise params & folder paths", async () => {
    const pageText = await runText("nextjs-route-generator", { kind: "page" }, "/users/:id\n/docs/[...slug]");
    expect(pageText).toContain("// FILE: app/users/[id]/page.tsx");
    expect(pageText).toContain("params: Promise<{ id: string }>");
    expect(pageText).toContain("const { id } = await params;");
    expect(pageText).toContain("// FILE: app/docs/[...slug]/page.tsx");
    expect(pageText).toContain("params: Promise<{ slug: string[] }>");

    const apiText = await runText("nextjs-route-generator", { kind: "route-handler" }, "GET /api/items/:id\nPOST /api/items");
    expect(apiText).toContain("// FILE: app/api/items/[id]/route.ts");
    expect(apiText).toContain("export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> })");
    expect(apiText).toContain("// FILE: app/api/items/route.ts");
    expect(apiText).toContain("export async function POST(_request: Request)");
  });

  kat(CAT, "spring-boot-route-generator", "Spring Web @RestController mapping annotations & optional route expansion", async () => {
    const code = await runText(
      "spring-boot-route-generator",
      { package: "org.acme.api", className: "ItemController" },
      "GET /users/:id\nPOST /users\nGET /items/:id?",
    );
    expect(code).toContain("package org.acme.api;");
    expect(code).toContain("public class ItemController");
    expect(code).toContain('@GetMapping("/users/{id}")');
    expect(code).toContain('@PathVariable(name = "id") String id');
    expect(code).toContain('@PostMapping("/users")');
    expect(code).toContain('@GetMapping({"/items/{id}", "/items"})');
    expect(code).toContain('@PathVariable(name = "id", required = false) String id');
  });

  kat(CAT, "express-route-generator", "Express 5 vs Express 4 path-to-regexp syntax & ESM/CJS", async () => {
    const v5 = await runText("express-route-generator", { version: "5", module: "esm" }, "GET /files/:path+\nGET /posts/:year/:slug?");
    expect(v5).toContain('import express from "express";');
    expect(v5).toContain('router.get("/files/*path"');
    expect(v5).toContain('router.get("/posts/:year{/:slug}"');
    expect(v5).toContain("export default router;");

    const v4 = await runText("express-route-generator", { version: "4", module: "commonjs" }, "GET /files/:path+\nGET /posts/:year/:slug?");
    expect(v4).toContain('const express = require("express");');
    expect(v4).toContain('router.get("/files/:path+"');
    expect(v4).toContain('router.get("/posts/:year/:slug?"');
    expect(v4).toContain("module.exports = router;");
  });

  kat(CAT, "nginx-location-pattern-generator", "nginx exact/prefix vs PCRE named-capture regex locations", async () => {
    const conf = await runText(
      "nginx-location-pattern-generator",
      { upstream: "http://127.0.0.1:8080", static: "exact", caseInsensitive: true },
      "/api/health\n/api/users/:id",
    );
    expect(conf).toContain("location = /api/health {");
    expect(conf).toContain('location ~* "^/api/users/(?<id>[^/]+)/?$" {');
    expect(conf).toContain("proxy_pass http://127.0.0.1:8080;");
    // Static locations emitted before regex locations
    expect(conf.indexOf("location = /api/health")).toBeLessThan(conf.indexOf("location ~*"));
  });

  kat(CAT, "apache-rewrite-pattern-generator", "Apache mod_rewrite .htaccess vs server context & 301 redirect", async () => {
    const ht = await runText(
      "apache-rewrite-pattern-generator",
      { target: "/index.php", context: "htaccess", redirect: false },
      "/blog/:year/:slug",
    );
    expect(ht).toContain("RewriteEngine On");
    expect(ht).toContain("RewriteRule ^blog/([^/]+)/([^/]+)/?$ /index.php?year=$1&slug=$2 [L,QSA]");

    const srv = await runText("apache-rewrite-pattern-generator", { target: "/new", context: "server", redirect: true }, "/old/:path+");
    expect(srv).toContain("RewriteRule ^/old/(.+)/?$ /new/$1 [R=301,L]");
  });

  kat(CAT, "api-gateway-route-pattern-generator", "AWS API Gateway, Kong, Traefik & Spring Cloud Gateway route syntax", async () => {
    const aws = await runText("api-gateway-route-pattern-generator", { gateway: "aws-api-gateway" }, "GET /users/:id\nANY /files/:path+");
    expect(aws).toContain("get /users/{id}");
    expect(aws).toContain("x-amazon-apigateway-any-method /files/{path+}");

    const scg = await runText("api-gateway-route-pattern-generator", { gateway: "spring-cloud-gateway" }, "POST /orders/:id");
    expect(scg).toContain("- Path=/orders/{id}");
    expect(scg).toContain("- Method=POST");

    const traefik = await runText("api-gateway-route-pattern-generator", { gateway: "traefik" }, "GET /orders/:id");
    expect(traefik).toContain("PathRegexp(`^/orders/(?P<id>[^/]+)/?$`)");
  });

  // ---------------------------------------------------------------------------
  // Special protocols, repos & S3 (13; data-uri-builder is already PASS in w4)
  // ---------------------------------------------------------------------------
  kat(CAT, "blob-url-reference", "W3C File API blob:<origin>/<uuid> parsing", async () => {
    const r = await runObj("blob-url-reference", {
      url: "blob:https://example.com/2c6f4a1e-5d2b-4f66-9e61-0d9a3c1f8b11",
    });
    expect(r.format).toBe("blob:<origin>/<uuid>");
    const parsed = r.parsed as Record<string, unknown>;
    expect(parsed.origin).toBe("https://example.com");
    expect(parsed.originIsSerializedOrigin).toBe(true);
    expect(parsed.identifier).toBe("2c6f4a1e-5d2b-4f66-9e61-0d9a3c1f8b11");
    expect(parsed.identifierIsUuid).toBe(true);
  });

  kat(CAT, "file-uri-builder", "RFC 8089 Windows drive, UNC share and POSIX file: URIs", async () => {
    const r = await runObj(
      "file-uri-builder",
      { host: "" },
      "C:\\Users\\me\\My Documents\\a b.txt\n\\\\fileserver\\share\\report 2024.pdf\n/home/me/note.txt\nrelative/file.txt",
    );
    const results = r.results as { uri: string | null; kind?: string; error?: string }[];
    expect(results[0]).toMatchObject({ uri: "file:///C:/Users/me/My%20Documents/a%20b.txt", kind: "windows" });
    expect(results[1]).toMatchObject({ uri: "file://fileserver/share/report%202024.pdf", kind: "unc" });
    expect(results[2]).toMatchObject({ uri: "file:///home/me/note.txt", kind: "posix" });
    expect(results[3].uri).toBeNull();
  });

  kat(CAT, "file-uri-parser", "RFC 8089 file: URI decoding + legacy drive bar + traversal warning", async () => {
    const r = await runObj(
      "file-uri-parser",
      {},
      "file:///C:/Users/me/My%20Documents/a.txt\nfile://fileserver/share/report.pdf\nfile:///home/me/a%20b.txt\nfile:///etc/%2e%2e/passwd\nfile:///C|/Windows/notepad.exe",
    );
    const results = r.results as {
      valid: boolean;
      host: string | null;
      posixPath: string | null;
      windowsPath: string | null;
      warnings: string[];
    }[];
    expect(results[0].windowsPath).toBe("C:\\Users\\me\\My Documents\\a.txt");
    expect(results[1].host).toBe("fileserver");
    expect(results[1].windowsPath).toBe("\\\\fileserver\\share\\report.pdf");
    expect(results[2].posixPath).toBe("/home/me/a b.txt");
    expect(results[3].warnings).toContain("contains .. path segments");
    expect(results[4].windowsPath).toBe("C:\\Windows\\notepad.exe");
  });

  kat(CAT, "ftp-url-builder", "RFC 1738 ftp/ftps URL with ;type= mode, %2F absolute path & masking", async () => {
    const masked = await runObj("ftp-url-builder", {
      host: "ftp.example.com",
      port: 2121,
      username: "bob",
      password: "p@ss:w/rd#1",
      path: "/etc/motd",
      absolute: true,
      scheme: "ftps",
      type: "i",
      reveal: false,
    });
    expect(masked.url).toBe("ftps://bob:***@ftp.example.com:2121/%2Fetc/motd;type=i");
    expect(masked.passwordShown).toBe(false);

    const revealed = await runObj("ftp-url-builder", {
      host: "ftp.example.com",
      port: 21,
      username: "bob",
      password: "p@ss:w/rd#1",
      path: "pub/data.csv",
      absolute: false,
      scheme: "ftp",
      type: "a",
      reveal: true,
    });
    expect(revealed.url).toBe("ftp://bob:p%40ss%3Aw%2Frd%231@ftp.example.com/pub/data.csv;type=a");
  });

  kat(CAT, "sftp-url-builder", "sftp:// URL with default port omission, double-slash absolute path & sftp CLI", async () => {
    const r = await runObj("sftp-url-builder", {
      host: "files.example.com",
      port: 2222,
      username: "deploy",
      password: "pw",
      path: "/var/data/report 1.csv",
      absolute: true,
      reveal: true,
    });
    expect(r.url).toBe("sftp://deploy:pw@files.example.com:2222//var/data/report%201.csv");
    expect(r.command).toBe("sftp -P 2222 deploy@files.example.com");
  });

  kat(CAT, "websocket-url-builder", "RFC 6455 wss/ws default port omission and fragment rejection", async () => {
    const r = await runObj("websocket-url-builder", {
      scheme: "wss",
      host: "chat.example.com",
      port: 443,
      path: "/socket",
      params: "room=general\ntoken=abc",
    });
    expect(r.url).toBe("wss://chat.example.com/socket?room=general&token=abc");
    expect((r.warnings as string[]).some((w) => w.includes("logged"))).toBe(true);

    const ws = await runObj("websocket-url-builder", {
      scheme: "ws",
      host: "localhost",
      port: 8080,
      path: "/ws",
      params: "",
    });
    expect(ws.url).toBe("ws://localhost:8080/ws");
    expect(ws.warnings).toEqual([]);
  });

  kat(CAT, "git-repository-url-converter", "GitHub + Azure DevOps multi-protocol remote conversion", async () => {
    const r = await runObj(
      "git-repository-url-converter",
      { dotGit: true, sshUser: "git" },
      "git@github.com:octocat/Hello-World.git\nhttps://dev.azure.com/acme/web/_git/site",
    );
    const results = r.results as Record<string, unknown>[];
    expect(results[0].https).toBe("https://github.com/octocat/Hello-World.git");
    expect(results[0].sshScp).toBe("git@github.com:octocat/Hello-World.git");
    expect(results[0].sshUrl).toBe("ssh://git@github.com/octocat/Hello-World.git");
    expect(results[0].gitProtocol).toBe("git://github.com/octocat/Hello-World.git");
    expect(results[1].sshScp).toBe("git@ssh.dev.azure.com:v3/acme/web/site");
    expect(results[1].https).toBe("https://dev.azure.com/acme/web/_git/site");
  });

  kat(CAT, "git-ssh-to-https-url-converter", "SSH scp & ssh:// remote to HTTPS clone URL", async () => {
    const r = await runObj(
      "git-ssh-to-https-url-converter",
      { dotGit: false, sshUser: "git" },
      "git@github.com:octocat/Hello-World.git\nssh://git@gitlab.example.com:2222/team/app.git",
    );
    const results = r.results as { https: string; warnings: string[] }[];
    expect(results[0].https).toBe("https://github.com/octocat/Hello-World");
    expect(results[1].https).toBe("https://gitlab.example.com/team/app");
    expect(results[1].warnings.some((w) => w.includes("2222"))).toBe(true);
  });

  kat(CAT, "git-https-to-ssh-url-converter", "HTTPS remote to SSH scp & ssh:// with credential stripping", async () => {
    const r = await runObj(
      "git-https-to-ssh-url-converter",
      { dotGit: true, sshUser: "git" },
      "https://user:secret@bitbucket.org/team/repo",
    );
    const results = r.results as { input: string; sshScp: string; sshUrl: string; warnings: string[] }[];
    expect(results[0].input).toBe("https://***@bitbucket.org/team/repo");
    expect(results[0].sshScp).toBe("git@bitbucket.org:team/repo.git");
    expect(results[0].sshUrl).toBe("ssh://git@bitbucket.org/team/repo.git");
    expect(results[0].warnings.some((w) => w.includes("password"))).toBe(true);
  });

  kat(CAT, "docker-registry-url-parser", "OCI/Docker Distribution reference normalization & manifest URL", async () => {
    const digest = `sha256:${"a".repeat(64)}`;
    const r = await runObj(
      "docker-registry-url-parser",
      {},
      `nginx\nghcr.io/owner/app:1.2.3\nlocalhost:5000/team/img@${digest}\nQuay.io/Bad`,
    );
    const results = r.results as Record<string, unknown>[];
    expect(results[0]).toMatchObject({
      valid: true,
      registry: "docker.io",
      repository: "library/nginx",
      tag: "latest",
      normalized: "docker.io/library/nginx:latest",
      manifestUrl: "https://registry-1.docker.io/v2/library/nginx/manifests/latest",
    });
    expect(results[1]).toMatchObject({
      valid: true,
      registry: "ghcr.io",
      repository: "owner/app",
      tag: "1.2.3",
      manifestUrl: "https://ghcr.io/v2/owner/app/manifests/1.2.3",
    });
    expect(results[2]).toMatchObject({
      valid: true,
      registry: "localhost:5000",
      repository: "team/img",
      tag: null,
      digest,
      manifestUrl: `https://localhost:5000/v2/team/img/manifests/${digest}`,
    });
    expect(results[3].valid).toBe(false);
  });

  kat(CAT, "maven-repository-url-builder", "Maven 2 repository layout for release and SNAPSHOT artifacts", async () => {
    const rel = await runObj("maven-repository-url-builder", {
      groupId: "org.apache.commons",
      artifactId: "commons-lang3",
      version: "3.14.0",
      classifier: "",
      packaging: "jar",
      baseUrl: "https://repo.maven.apache.org/maven2",
    });
    expect(rel.main).toBe("https://repo.maven.apache.org/maven2/org/apache/commons/commons-lang3/3.14.0/commons-lang3-3.14.0.jar");
    expect(rel.pom).toBe("https://repo.maven.apache.org/maven2/org/apache/commons/commons-lang3/3.14.0/commons-lang3-3.14.0.pom");
    expect(rel.coordinates).toBe("org.apache.commons:commons-lang3:jar:3.14.0");

    const snap = await runObj("maven-repository-url-builder", {
      groupId: "com.example",
      artifactId: "app",
      version: "1.0-SNAPSHOT",
      classifier: "tests",
      packaging: "jar",
      baseUrl: "https://repo.example.com/snapshots",
    });
    expect(snap.main).toBeNull();
    expect(snap.versionMetadata).toBe("https://repo.example.com/snapshots/com/example/app/1.0-SNAPSHOT/maven-metadata.xml");
  });

  kat(CAT, "s3-object-url-builder", "AWS S3 virtual-hosted, path-style, dualstack & aws-cn endpoints", async () => {
    const r = await runObj("s3-object-url-builder", {
      bucket: "my-bucket",
      key: "photos/2024/summer trip.jpg",
      region: "eu-west-1",
      partition: "aws",
      dualstack: false,
    });
    expect(r.virtualHosted).toBe("https://my-bucket.s3.eu-west-1.amazonaws.com/photos/2024/summer%20trip.jpg");
    expect(r.pathStyle).toBe("https://s3.eu-west-1.amazonaws.com/my-bucket/photos/2024/summer%20trip.jpg");
    expect(r.s3Uri).toBe("s3://my-bucket/photos/2024/summer trip.jpg");

    const cn = await runObj("s3-object-url-builder", {
      bucket: "data.example.com",
      key: "a+b/c.txt",
      region: "cn-north-1",
      partition: "aws-cn",
      dualstack: true,
    });
    expect(cn.pathStyle).toBe("https://s3.dualstack.cn-north-1.amazonaws.com.cn/data.example.com/a%2Bb/c.txt");
    expect((cn.warnings as string[]).some((w) => w.includes("dots"))).toBe(true);
  });

  kat(CAT, "s3-presigned-url-generator", "AWS SigV4 official S3 query-auth test vector & node:crypto oracle", async () => {
    const r = await runObj("s3-presigned-url-generator", {
      method: "GET",
      bucket: "examplebucket",
      key: "test.txt",
      region: "us-east-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      expires: 86400,
      datetime: "20130524T000000Z",
      style: "virtual-global",
      query: "",
      sessionToken: "",
    });
    // Independent AWS Signature Version 4 derivation via node:crypto
    const canonicalQuery =
      "X-Amz-Algorithm=AWS4-HMAC-SHA256" +
      "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" +
      "&X-Amz-Date=20130524T000000Z" +
      "&X-Amz-Expires=86400" +
      "&X-Amz-SignedHeaders=host";
    const canonicalRequest = `GET\n/test.txt\n${canonicalQuery}\nhost:examplebucket.s3.amazonaws.com\n\nhost\nUNSIGNED-PAYLOAD`;
    const stringToSign = `AWS4-HMAC-SHA256\n20130524T000000Z\n20130524/us-east-1/s3/aws4_request\n${sha256Hex(canonicalRequest)}`;
    const kDate = hmac("AWS4wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", "20130524");
    const kRegion = hmac(kDate, "us-east-1");
    const kService = hmac(kRegion, "s3");
    const kSigning = hmac(kService, "aws4_request");
    const expectedSig = hmac(kSigning, stringToSign).toString("hex");

    // Matches published AWS S3 SigV4 GET Object presigned URL vector
    expect(expectedSig).toBe("aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
    expect(r.signature).toBe(expectedSig);
    expect(r.url).toBe(`https://examplebucket.s3.amazonaws.com/test.txt?${canonicalQuery}&X-Amz-Signature=${expectedSig}`);
    expect(r.expiresAt).toBe("2013-05-25T00:00:00.000Z");
  });

  // ---------------------------------------------------------------------------
  // Database, Messaging, LDAP, JDBC & SSH connection builders (13)
  // ---------------------------------------------------------------------------
  kat(CAT, "postgresql-connection-url-builder", "libpq URI, pgJDBC & libpq key/value escaping", async () => {
    const uri = await runObj("postgresql-connection-url-builder", {
      host: "db.example.com",
      port: 5432,
      database: "appdb",
      username: "app_user",
      password: "p@ss:w/rd#1",
      params: "sslmode=require",
      format: "uri",
      reveal: true,
    });
    expect(uri.url).toBe("postgresql://app_user:p%40ss%3Aw%2Frd%231@db.example.com:5432/appdb?sslmode=require");

    const jdbc = await runObj("postgresql-connection-url-builder", {
      host: "db1.example.com,db2.example.com:5433",
      port: 5432,
      database: "appdb",
      username: "app",
      password: "x y",
      params: "targetServerType=primary",
      format: "jdbc",
      reveal: false,
    });
    expect(jdbc.url).toBe(
      "jdbc:postgresql://db1.example.com:5432,db2.example.com:5433/appdb?targetServerType=primary&user=app&password=***",
    );

    const libpq = await runObj("postgresql-connection-url-builder", {
      host: "db.example.com",
      port: 5432,
      database: "appdb",
      username: "app",
      password: "a'b\\c",
      params: "sslmode=require",
      format: "libpq",
      reveal: true,
    });
    expect(libpq.url).toBe("host='db.example.com' port='5432' dbname='appdb' user='app' password='a\\'b\\\\c' sslmode='require'");
  });

  kat(CAT, "mysql-connection-url-builder", "MySQL URI & Connector/J JDBC connection string", async () => {
    const uri = await runObj("mysql-connection-url-builder", {
      host: "db.example.com",
      port: 3306,
      database: "shop",
      username: "shop",
      password: "p@ss:w/rd#1",
      params: "charset=utf8mb4",
      format: "uri",
      reveal: true,
    });
    expect(uri.url).toBe("mysql://shop:p%40ss%3Aw%2Frd%231@db.example.com:3306/shop?charset=utf8mb4");

    const jdbc = await runObj("mysql-connection-url-builder", {
      host: "db1.example.com,db2.example.com",
      port: 3306,
      database: "shop",
      username: "shop",
      password: "s3cret",
      params: "useSSL=true",
      format: "jdbc",
      reveal: false,
    });
    expect(jdbc.url).toBe("jdbc:mysql://db1.example.com:3306,db2.example.com:3306/shop?useSSL=true&user=shop&password=***");
  });

  kat(CAT, "mariadb-connection-url-builder", "MariaDB URI & JDBC connection string", async () => {
    const r = await runObj("mariadb-connection-url-builder", {
      host: "db.example.com",
      port: 3306,
      database: "shop",
      username: "shop",
      password: "s3cret",
      params: "useSSL=true",
      format: "jdbc",
      reveal: true,
    });
    expect(r.url).toBe("jdbc:mariadb://db.example.com:3306/shop?useSSL=true&user=shop&password=s3cret");
  });

  kat(CAT, "oracle-jdbc-url-builder", "Oracle Thin JDBC service, SID & TCPS TNS descriptor", async () => {
    const svc = await runObj("oracle-jdbc-url-builder", {
      host: "db.example.com",
      port: 1521,
      database: "ORCLPDB1",
      style: "service",
      protocol: "tcp",
      username: "app",
      password: "secret",
      embedCredentials: false,
      reveal: false,
    });
    expect(svc.url).toBe("jdbc:oracle:thin:@//db.example.com:1521/ORCLPDB1");

    const sid = await runObj("oracle-jdbc-url-builder", {
      host: "db.example.com",
      port: 1521,
      database: "XE",
      style: "sid",
      protocol: "tcp",
      username: "scott",
      password: "tiger",
      embedCredentials: true,
      reveal: true,
    });
    expect(sid.url).toBe("jdbc:oracle:thin:scott/tiger@db.example.com:1521:XE");

    const tns = await runObj("oracle-jdbc-url-builder", {
      host: "db.example.com",
      port: 2484,
      database: "ORCL",
      style: "tns",
      protocol: "tcps",
      username: "",
      password: "",
      embedCredentials: false,
      reveal: false,
    });
    expect(tns.url).toBe(
      "jdbc:oracle:thin:@(DESCRIPTION=(ADDRESS=(PROTOCOL=TCPS)(HOST=db.example.com)(PORT=2484))(CONNECT_DATA=(SERVICE_NAME=ORCL)))",
    );
  });

  kat(CAT, "sql-server-connection-url-builder", "Microsoft SQL Server JDBC brace-escaping & ADO.NET quoting", async () => {
    const jdbc = await runObj("sql-server-connection-url-builder", {
      host: "db.example.com",
      port: 1433,
      database: "Sales",
      username: "app",
      password: "p;a}ss",
      params: "encrypt=true",
      format: "jdbc",
      reveal: true,
    });
    expect(jdbc.url).toBe("jdbc:sqlserver://db.example.com:1433;databaseName=Sales;user=app;password={p;a}}ss};encrypt=true");

    const ado = await runObj("sql-server-connection-url-builder", {
      host: "db.example.com\\SQLEXPRESS",
      database: "Sales",
      username: "app",
      password: "a;b",
      params: "encrypt=true",
      format: "ado",
      reveal: true,
    });
    expect(ado.url).toBe('Server=db.example.com\\SQLEXPRESS;Database=Sales;User Id=app;Password="a;b";Encrypt=true;');
  });

  kat(CAT, "mongodb-connection-uri-builder", "MongoDB replica set URI & mongodb+srv DNS seed list", async () => {
    const rs = await runObj("mongodb-connection-uri-builder", {
      host: "m1.example.com,m2.example.com",
      port: 27017,
      database: "app",
      username: "app",
      password: "p@ss/1",
      params: "replicaSet=rs0\nauthSource=admin",
      scheme: "mongodb",
      reveal: true,
    });
    expect(rs.url).toBe("mongodb://app:p%40ss%2F1@m1.example.com:27017,m2.example.com:27017/app?replicaSet=rs0&authSource=admin");

    const srv = await runObj("mongodb-connection-uri-builder", {
      host: "cluster0.abcde.mongodb.net",
      database: "app",
      username: "app",
      password: "pw",
      params: "retryWrites=true",
      scheme: "mongodb+srv",
      reveal: false,
    });
    expect(srv.url).toBe("mongodb+srv://app:***@cluster0.abcde.mongodb.net/app?retryWrites=true");
  });

  kat(CAT, "redis-connection-url-builder", "IANA redis/rediss scheme with password-only vs ACL user & db index", async () => {
    const pwOnly = await runObj("redis-connection-url-builder", {
      host: "cache.example.com",
      port: 6379,
      database: 0,
      username: "",
      password: "p@ss",
      params: "",
      scheme: "redis",
      reveal: true,
    });
    expect(pwOnly.url).toBe("redis://:p%40ss@cache.example.com:6379");

    const acl = await runObj("redis-connection-url-builder", {
      host: "cache.example.com",
      port: 6380,
      database: 2,
      username: "default",
      password: "x",
      params: "timeout=5s",
      scheme: "rediss",
      reveal: true,
    });
    expect(acl.url).toBe("rediss://default:x@cache.example.com:6380/2?timeout=5s");
  });

  kat(CAT, "amqp-connection-url-builder", "RabbitMQ AMQP URI spec vhost percent-encoding", async () => {
    const r = await runObj("amqp-connection-url-builder", {
      host: "mq.example.com",
      port: 5672,
      vhost: "/",
      username: "guest",
      password: "secret",
      params: "",
      scheme: "amqp",
      reveal: true,
    });
    expect(r.url).toBe("amqp://guest:secret@mq.example.com:5672/%2F");

    const tls = await runObj("amqp-connection-url-builder", {
      host: "mq.example.com",
      port: 5671,
      vhost: "orders/eu",
      username: "svc",
      password: "x",
      params: "heartbeat=30",
      scheme: "amqps",
      reveal: true,
    });
    expect(tls.url).toBe("amqps://svc:x@mq.example.com:5671/orders%2Feu?heartbeat=30");
  });

  kat(CAT, "mqtt-connection-url-builder", "MQTT/MQTTS/WSS default port omission and WebSocket path", async () => {
    const mqtts = await runObj("mqtt-connection-url-builder", {
      host: "broker.example.com",
      port: 8883,
      path: "/ignored",
      username: "dev",
      password: "pw",
      scheme: "mqtts",
      reveal: true,
    });
    expect(mqtts.url).toBe("mqtts://dev:pw@broker.example.com");
    expect(mqtts.defaultPort).toBe(8883);

    const wss = await runObj("mqtt-connection-url-builder", {
      host: "broker.example.com",
      port: 8084,
      path: "/mqtt",
      username: "",
      password: "",
      scheme: "wss",
      reveal: false,
    });
    expect(wss.url).toBe("wss://broker.example.com:8084/mqtt");
  });

  kat(CAT, "ldap-url-builder", "RFC 4516 LDAP URL structure with DN, attributes, scope & filter", async () => {
    const r = await runObj("ldap-url-builder", {
      host: "ldap.example.com",
      dn: "ou=people,dc=example,dc=com",
      attributes: "cn,mail",
      scope: "sub",
      filter: "(uid=jdoe)",
      scheme: "ldap",
    });
    expect(r.url).toBe("ldap://ldap.example.com/ou=people,dc=example,dc=com?cn,mail?sub?(uid=jdoe)");

    const ldaps = await runObj("ldap-url-builder", {
      host: "ldap.example.com",
      port: 636,
      dn: "dc=example,dc=com",
      attributes: "",
      scope: "base",
      filter: "",
      scheme: "ldaps",
    });
    expect(ldaps.url).toBe("ldaps://ldap.example.com:636/dc=example,dc=com??base");
  });

  kat(CAT, "jdbc-url-builder", "Multi-vendor JDBC URL syntax & canonical driver class names", async () => {
    const pg = await runObj("jdbc-url-builder", {
      vendor: "postgresql",
      host: "db.example.com",
      port: 5432,
      database: "appdb",
      params: "sslmode=require",
    });
    expect(pg.jdbcUrl).toBe("jdbc:postgresql://db.example.com:5432/appdb?sslmode=require");
    expect(pg.driverClass).toBe("org.postgresql.Driver");

    const h2 = await runObj("jdbc-url-builder", {
      vendor: "h2-mem",
      host: "localhost",
      database: "testdb",
      params: "DB_CLOSE_DELAY=-1",
    });
    expect(h2.jdbcUrl).toBe("jdbc:h2:mem:testdb;DB_CLOSE_DELAY=-1");
    expect(h2.driverClass).toBe("org.h2.Driver");

    const db2 = await runObj("jdbc-url-builder", {
      vendor: "db2",
      host: "db2.example.com",
      port: 50000,
      database: "SAMPLE",
      params: "sslConnection=true",
    });
    expect(db2.jdbcUrl).toBe("jdbc:db2://db2.example.com:50000/SAMPLE:sslConnection=true;");
    expect(db2.driverClass).toBe("com.ibm.db2.jcc.DB2Driver");
  });

  kat(CAT, "jdbc-url-parser", "Multi-vendor JDBC parsing & credential masking", async () => {
    const r = await runObj(
      "jdbc-url-parser",
      {},
      [
        "jdbc:postgresql://db1:5432,db2:5433/appdb?user=app&password=secret&ssl=true",
        "jdbc:oracle:thin:scott/tiger@db:1521:XE",
        "jdbc:sqlserver://db:1433;databaseName=Sales;user=sa;password={a;b}",
        "jdbc:h2:mem:test;DB_CLOSE_DELAY=-1",
      ].join("\n"),
    );
    const results = r.results as Record<string, unknown>[];
    expect(results[0]).toMatchObject({
      valid: true,
      vendor: "postgresql",
      database: "appdb",
      hosts: [
        { host: "db1", port: 5432 },
        { host: "db2", port: 5433 },
      ],
      properties: { user: "app", password: "***", ssl: "true" },
      passwordMasked: true,
    });
    expect(results[1]).toMatchObject({
      valid: true,
      vendor: "oracle",
      form: "sid",
      host: "db",
      port: 1521,
      database: "XE",
      credentialsInUrl: true,
    });
    expect(String(results[1].input)).not.toContain("tiger");
    expect(results[2]).toMatchObject({
      valid: true,
      vendor: "sqlserver",
      database: "Sales",
      passwordMasked: true,
    });
    expect(results[3]).toMatchObject({
      valid: true,
      vendor: "h2",
      mode: "mem",
      location: "test",
      properties: { DB_CLOSE_DELAY: "-1" },
    });
  });

  kat(CAT, "ssh-connection-uri-builder", "draft-ietf-secsh SSH URI, IPv6 bracketing & scp-style port rule", async () => {
    const defPort = await runObj("ssh-connection-uri-builder", {
      host: "server.example.com",
      port: 22,
      username: "deploy",
      path: "/srv/app",
    });
    expect(defPort.uri).toBe("ssh://deploy@server.example.com/srv/app");
    expect(defPort.scpStyle).toBe("deploy@server.example.com:/srv/app");
    expect(defPort.command).toBe("ssh deploy@server.example.com");

    const v6 = await runObj("ssh-connection-uri-builder", {
      host: "2001:db8::1",
      port: 2222,
      username: "git",
      path: "team/repo.git",
    });
    expect(v6.uri).toBe("ssh://git@[2001:db8::1]:2222/team/repo.git");
    expect(v6.scpStyle).toBeNull();
    expect(v6.command).toBe("ssh -p 2222 git@2001:db8::1");
  });
});
