import { afterEach, describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { REQUEST_TOOLS } from "../tools/request-testing";
import { netHooks } from "../core/net-tool";
import { evaluateAssertions, parseResponseAny } from "../core/http-assert";
import { getPath, maskValue, parseVars, resolveAll, substitute } from "../core/vars";
import { expectToolsComplete } from "./helpers";

const SLUGS = [
  "rest-api-client",
  "http-request-builder",
  "api-request-tester",
  "get-request-tester",
  "post-request-tester",
  "put-request-tester",
  "patch-request-tester",
  "delete-request-tester",
  "head-request-tester",
  "options-request-tester",
  "api-request-editor",
  "api-request-validator",
  "api-request-formatter",
  "api-request-comparison",
  "api-response-viewer",
  "api-response-formatter",
  "api-response-validator",
  "api-response-comparison",
  "api-response-time-tester",
  "api-request-history",
  "api-request-collection-manager",
  "api-environment-manager",
  "api-variable-manager",
  "batch-api-request-tester",
  "api-request-chain-builder",
  "api-request-replay-tool",
  "api-file-upload-tester",
  "api-file-download-tester",
  "multipart-form-data-tester",
  "form-url-encoded-request-tester",
];

async function run(slug: string, input = "", options: Record<string, unknown> = {}): Promise<string> {
  const t = REQUEST_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = await t.run({ text: input, options: { ...defaults, ...options } });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}
async function meta(slug: string, input = "", options: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const t = REQUEST_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = (await t.run({ text: input, options: { ...defaults, ...options } })) as TextOut;
  return r.meta;
}

interface Call {
  url: string;
  init: RequestInit;
}
function fake(handler: (c: Call, n: number) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  netHooks.fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return handler({ url: String(url), init }, calls.length);
  }) as unknown as typeof fetch;
  return calls;
}
const json = (o: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", ...headers } });

afterEach(() => {
  netHooks.fetchImpl = undefined;
});

describe("completeness", () => {
  it("all 30 slugs are complete, bilingual and run both samples", async () => {
    await expectToolsComplete(REQUEST_TOOLS, SLUGS);
  }, 60_000);
});

describe("vars core", () => {
  it("substitutes once, reports undefined, masks", () => {
    const v = parseVars("a=1\nb={{a}}\ntoken=secret-value");
    const r = substitute("x {{a}} {{b}} {{nope}}", v);
    expect(r.text).toBe("x 1 {{a}} {{nope}}");
    expect(r.undefinedNames).toEqual(["nope"]);
    expect(maskValue("secret-value")).toBe("<secret:12 chars>");
  });
  it("resolves nested and detects cycles, ignores __proto__", () => {
    const r = resolveAll(parseVars("a={{b}}\nb=x\nc={{d}}\nd={{c}}"));
    expect(r.resolved.get("a")).toBe("x");
    expect(r.cycles.length).toBeGreaterThan(0);
    expect(parseVars('{"__proto__":"x","ok":"1"}').has("__proto__")).toBe(false);
    expect(() => parseVars("1bad=x")).toThrow();
  });
  it("reads paths", () => {
    const o = { a: { b: [{ c: 1 }, { c: 2 }] }, "x-y": 3 };
    expect(getPath(o, "$.a.b[1].c")).toEqual({ found: true, value: 2 });
    expect(getPath(o, "$.a.b[-1].c").value).toBe(2);
    expect(getPath(o, "$.a.b[*].c").value).toEqual([1, 2]);
    expect(getPath(o, "$['x-y']").value).toBe(3);
    expect(getPath(o, "$.a.nope").found).toBe(false);
    expect(getPath(o, "$.__proto__").found).toBe(false);
    expect(() => getPath(o, "$..[")).toThrow();
  });
});

describe("assertions", () => {
  const res = parseResponseAny('HTTP/1.1 200 OK\nContent-Type: application/json\n\n{"id":7,"tags":["a","b"],"name":"Ada"}');
  it("evaluates operators", () => {
    const r = evaluateAssertions(
      "status == 200\nstatus in 200..299\nheader content-type contains json\njson $.id == 7\njson $.tags length == 2\njson $.name startsWith A\njson $.missing missing\njson $.id type number\nbody not contains zzz\njson $.id > 10\n# c\nbogus line",
      res,
    );
    expect(r.map((x) => x.ok)).toEqual([true, true, true, true, true, true, true, true, true, false, false]);
  });
  it("rejects dangerous regex", () => {
    const r = evaluateAssertions("body matches /(a+)+$/", res);
    expect(r[0].ok).toBe(false);
  });
});

describe("pure request tools", () => {
  it("builder writes all formats with redaction", async () => {
    const t = await run("http-request-builder", "", {
      method: "POST",
      url: "https://api.example.com/x",
      query: "a=b c",
      body: '{"k":1}',
      token: "TOPSECRET",
      format: "all",
    });
    expect(t).toContain("a=b+c");
    expect(t).toContain("POST /x?a=b+c HTTP/1.1");
    expect(t).not.toContain("TOPSECRET");
    expect(t).toContain("<redacted>");
    const open = await run("http-request-builder", "", {
      url: "https://api.example.com",
      token: "TOPSECRET",
      redact: false,
      format: "curl",
    });
    expect(open).toContain("TOPSECRET");
  });
  it("builder requires a URL and rejects bad header lines", async () => {
    await expect(run("http-request-builder", "", {})).rejects.toThrow();
    await expect(run("http-request-builder", "", { url: "https://x.test", headers: "no colon" })).rejects.toThrow();
  });
  it("editor converts and lists changes", async () => {
    const t = await run("api-request-editor", "curl https://a.test/x -H 'X-Debug: 1' -H 'Accept: */*'", {
      removeHeaders: "x-debug",
      method: "PUT",
      format: "http",
    });
    expect(t).toContain("header removed: x-debug");
    expect(t).toContain("method: GET -> PUT");
    expect(t).toContain("PUT /x HTTP/1.1");
    expect(t).toContain("Loaded as cURL");
  });
  it("validator finds the problems", async () => {
    const t = await run(
      "api-request-validator",
      "GET http://api.example.com/u?api_key=abc HTTP/1.1\nHost: api.example.com\nCookie: s=1\nContent-Type: application/json\n\n{bad}",
    );
    expect(t).toContain("INVALID");
    expect(t).toContain("api_key");
    expect(t).toContain('"Cookie" is controlled by the browser');
    expect(t).toContain("GET with a body");
    const ok = await meta("api-request-validator", "curl https://api.example.com/x -H 'Accept: application/json'");
    expect(ok.valid).toBe(true);
    const bad = await run("api-request-validator", "curl -X POST https://x.test -H 'Content-Type: application/json' -d 'nope'");
    expect(bad).toContain("not valid JSON");
    const inj = await meta("api-request-validator", '{"method":"GET","url":"https://x.test","headers":{"X-A":"a\\r\\nX-B: 1"}}');
    expect(inj.valid).toBe(false);
  });
  it("formatter normalises", async () => {
    const t = await run(
      "api-request-formatter",
      "curl -X POST https://x.test/a -H 'content-type: application/json' -H 'accept: */*' -d '{\"a\":1}'",
    );
    expect(t.indexOf("Accept")).toBeLessThan(t.indexOf("Content-Type"));
    const m = await run("api-request-formatter", '{"method":"POST","url":"https://x.test","body":{"a":[1,2]}}', {
      format: "json",
      body: "minify",
    });
    expect(JSON.parse(m).body).toEqual({ a: [1, 2] });
  });
  it("comparison diffs structurally across formats", async () => {
    const t = await run("api-request-comparison", "curl https://a.test/x?p=1 -H 'Accept: text/html'", {
      other: "GET /x?p=2 HTTP/1.1\nHost: b.test\nAccept: application/json",
    });
    expect(t).toContain("~ host: a.test");
    expect(t).toContain("~ query p: 1  ->  2");
    expect(t).toContain("header accept");
    const same = await meta("api-request-comparison", "curl https://a.test/x", { other: "GET https://a.test/x" });
    expect(same.identical).toBe(true);
  });
});

describe("pure response tools", () => {
  const raw = "HTTP/1.1 302 Found\nLocation: /next\nSet-Cookie: sid=abc; Path=/\n\n";
  it("viewer reports cookie flags, redirect and redacts", async () => {
    const t = await run("api-response-viewer", raw);
    expect(t).toContain("redirection");
    expect(t).toContain("Redirect target: /next");
    expect(t).toContain("missing: secure, httponly, samesite");
    expect(t).not.toContain("sid=abc");
    await expect(run("api-response-viewer", "GET / HTTP/1.1\nHost: x")).rejects.toThrow();
  });
  it("formatter variants", async () => {
    const r = await run("api-response-formatter", JSON.stringify({ status: 200, headers: { "x-b": "2", "X-A": "1" }, body: { a: 1 } }), {
      format: "http",
      body: "pretty",
    });
    expect(r.indexOf("X-A")).toBeLessThan(r.indexOf("X-B"));
    expect(await run("api-response-formatter", 'HTTP/1.1 200 OK\n\n{"a": 1}', { format: "body", body: "minify" })).toBe('{"a":1}\n');
  });
  it("validator and comparison", async () => {
    const m = await meta("api-response-validator", "HTTP/1.1 200 OK\nContent-Type: text/plain\n\nhi", {
      assertions: "status == 200\nheader content-type contains json",
    });
    expect(m).toMatchObject({ passed: 1, failed: 1, valid: false });
    const d = await run("api-response-comparison", JSON.stringify({ status: 200, body: { a: 1, b: [1, 2] } }), {
      other: JSON.stringify({ status: 201, body: { a: 2, b: [1] } }),
    });
    expect(d).toContain("~ status: 200  ->  201");
    expect(d).toContain("~ body $.a: 1  ->  2");
    expect(d).toContain("- body $.b[1]: 2");
  });
});

describe("local tools", () => {
  it("history filters, sorts, redacts, stores nothing", async () => {
    const input = JSON.stringify([
      { method: "GET", url: "https://a.test/x?api_key=SECRET", status: 500, timeMs: 900 },
      { method: "GET", url: "https://a.test/y", status: 200, timeMs: 10 },
      { method: "POST", url: "https://a.test/y", status: 201, timeMs: 30 },
    ]);
    const t = await run("api-request-history", input, { statusClass: "errors", asCurl: true });
    expect(t).toContain("Entries: 1 of 3");
    expect(t).not.toContain("SECRET");
    expect(t).toContain("keeps no history");
    const s = await run("api-request-history", input, { sortBy: "slowest" });
    expect(s.indexOf("900")).toBeLessThan(s.indexOf(" 30 ms"));
    await expect(run("api-request-history", "[]")).rejects.toThrow();
  });
  it("collection add / remove / validate / curl", async () => {
    const c = JSON.stringify({
      name: "C",
      variables: { host: "h.test" },
      items: [{ name: "F", items: [{ name: "A", request: { method: "GET", url: "https://{{host}}/a" } }] }],
    });
    const added = await run("api-request-collection-manager", c, {
      action: "add",
      path: "F",
      name: "B",
      request: '{"method":"POST","url":"https://{{other}}/b"}',
    });
    expect(JSON.parse(added.slice(added.indexOf("{\n"))).items[0].items).toHaveLength(2);
    const v = await run("api-request-collection-manager", added.slice(added.indexOf("{\n")), { action: "validate" });
    expect(v).toContain("{{other}}");
    const rm = await run("api-request-collection-manager", c, { action: "remove", path: "F/A" });
    expect(JSON.parse(rm.slice(rm.indexOf("{\n"))).items[0].items).toHaveLength(0);
    const cu = await run("api-request-collection-manager", c, { action: "export-curl" });
    expect(cu).toContain("https://h.test/a");
    await expect(run("api-request-collection-manager", c, { action: "remove", path: "Nope" })).rejects.toThrow();
  });
  it("environment audit / diff / check / export", async () => {
    const e = JSON.stringify({ name: "dev", values: { baseUrl: "http://x.example.com", apiToken: "tok_1234", empty: "" } });
    const a = await run("api-environment-manager", e, { action: "audit" });
    expect(a).toContain("plain http URL");
    expect(a).toContain("secret stored in plain text");
    const insp = await run("api-environment-manager", e);
    expect(insp).not.toContain("tok_1234");
    const d = await run("api-environment-manager", e, {
      action: "diff",
      other: JSON.stringify({ values: { baseUrl: "https://p", extra: "1" } }),
    });
    expect(d).toContain("+ extra = 1");
    expect(d).toContain("- empty");
    const c = await run("api-environment-manager", e, { action: "check", template: "{{baseUrl}}/{{nope}}" });
    expect(c).toContain("UNDEFINED: nope");
    expect(await run("api-environment-manager", e, { action: "export-dotenv", redact: false })).toContain('apiToken="tok_1234"');
  });
  it("variable manager masks secrets and finds cycles", async () => {
    const t = await run("api-variable-manager", "Bearer {{apiToken}} {{u}} {{x}}", {
      variables: "apiToken=tok_abcdef\nu={{h}}/a\nh=host\nloop={{loop2}}\nloop2={{loop}}",
    });
    expect(t).not.toContain("tok_abcdef");
    expect(t).toContain("host/a");
    expect(t).toContain("UNDEFINED: x");
    expect(t).toContain("Reference cycles");
  });
});

describe("network tools (fake fetch)", () => {
  it("GET reports status, pretty JSON, redacted cURL, never sends a body", async () => {
    const calls = fake(() => json({ id: 1, name: "Ada" }, 200, { etag: '"v1"' }));
    const t = await run("get-request-tester", "", { url: "https://api.example.com/u", body: "x=1", token: "TOPSECRET" });
    expect(calls).toHaveLength(1);
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.credentials).toBe("omit");
    expect(t).toContain("Status: 200");
    expect(t).toContain('"name": "Ada"');
    expect(t).toContain("body is dropped");
    expect(t).not.toContain("TOPSECRET");
    expect(t).toContain("(measured in the browser");
  });
  it("dryRun sends nothing", async () => {
    const calls = fake(() => json({}));
    const t = await run("rest-api-client", "", { url: "https://api.example.com/u", method: "DELETE", dryRun: true });
    expect(calls).toHaveLength(0);
    expect(t).toContain("DRY RUN");
    expect(t).toContain("curl");
  });
  it("forbidden headers are reported, not sent", async () => {
    const calls = fake(() => json({}));
    const t = await run("post-request-tester", "", {
      url: "https://x.test/a",
      body: "{}",
      headers: "Cookie: a=1\nX-Ok: 1\nOrigin: https://evil.test",
    });
    const h = calls[0].init.headers as Headers;
    expect(h.get("cookie")).toBeNull();
    expect(h.get("origin")).toBeNull();
    expect(h.get("x-ok")).toBe("1");
    expect(t).toContain('"Cookie" is controlled by the browser');
  });
  it("redirect flag and final URL", async () => {
    fake(() => {
      const r = json({ ok: 1 });
      Object.defineProperty(r, "redirected", { value: true });
      Object.defineProperty(r, "url", { value: "https://api.example.com/final" });
      return r;
    });
    const t = await run("api-request-tester", "GET https://api.example.com/start");
    expect(t).toContain("Redirected: yes, final URL https://api.example.com/final");
  });
  it("CORS / network failure shows the explanation and the cURL", async () => {
    fake(() => {
      throw new TypeError("Failed to fetch");
    });
    const t = await run("rest-api-client", "", { url: "https://nocors.example.com/x" });
    expect(t).toContain("FAILED (network-or-cors)");
    expect(t).toContain("CORS");
    expect(t).toContain("curl");
  });
  it("timeout", async () => {
    fake((c) => new Promise<Response>((_, rej) => c.init.signal?.addEventListener("abort", () => rej(new Error("aborted")))));
    const t = await run("rest-api-client", "", { url: "https://slow.example.com/x", timeoutMs: 100 });
    expect(t).toContain("FAILED (timeout)");
    expect(t).not.toContain("CORS");
  });
  it("truncates huge bodies", async () => {
    fake(() => new Response("x".repeat(3 * 1024 * 1024), { status: 200, headers: { "content-type": "text/plain" } }));
    const t = await run("rest-api-client", "", { url: "https://big.example.com/x", maxBodyKb: 1 });
    expect(t).toContain("display truncated");
    expect(t).toContain("3145728");
  });
  it("non-public targets get a notice; non http schemes are rejected", async () => {
    const t = await run("rest-api-client", "", { url: "http://169.254.169.254/latest/meta-data", dryRun: true });
    expect(t).toContain("metadata");
    await expect(run("rest-api-client", "", { url: "file:///etc/passwd" })).rejects.toThrow();
    fake(() => json({}));
    await expect(run("rest-api-client", "", { url: "ftp://x.test" })).rejects.toThrow();
  });
  it("undefined variables block sending", async () => {
    fake(() => json({}));
    await expect(run("rest-api-client", "", { url: "https://{{host}}/x" })).rejects.toThrow();
    const d = await run("rest-api-client", "", { url: "https://{{host}}/x", dryRun: true });
    expect(d).toContain("UNDEFINED variables: host");
  });
  it("method testers force their method", async () => {
    const calls = fake(() => new Response(null, { status: 204 }));
    await run("delete-request-tester", "curl -X POST https://x.test/a", {});
    await run("head-request-tester", "", { url: "https://x.test/a" });
    expect(calls.map((c) => c.init.method)).toEqual(["DELETE", "HEAD"]);
    const o = fake(() => new Response(null, { status: 204, headers: { allow: "GET, POST" } }));
    const t = await run("options-request-tester", "", { url: "https://x.test/a" });
    expect(o).toHaveLength(1);
    expect(t).toContain("allow: GET, POST");
  });
  it("response time tester computes stats and stops after 3 failures", async () => {
    const calls = fake(() => json({}));
    const t = await run("api-response-time-tester", "", { url: "https://x.test/a", samples: 4 });
    expect(calls).toHaveLength(4);
    expect(t).toMatch(/min \d+ ms\s+avg/);
    expect(t).toContain("NOT server processing time");
    const f = fake(() => {
      throw new TypeError("x");
    });
    const t2 = await run("api-response-time-tester", "", { url: "https://x.test/a", samples: 10 });
    expect(f).toHaveLength(3);
    expect(t2).toContain("stopped after 3 consecutive failures");
    await expect(run("api-response-time-tester", "", { url: "https://x.test/a", samples: 26 })).rejects.toThrow();
  });
  it("batch limits to 25 and reports each", async () => {
    const calls = fake((c) => json({ u: c.url }, c.url.endsWith("/b") ? 404 : 200));
    const t = await run("batch-api-request-tester", "GET https://x.test/a\nGET https://x.test/b\ncurl -X POST https://x.test/c -d '{}'", {
      concurrency: 2,
    });
    expect(calls).toHaveLength(3);
    expect(t).toContain("2 of 3 answered 2xx");
    const many = Array.from({ length: 26 }, (_, i) => `GET https://x.test/${i}`).join("\n");
    await expect(run("batch-api-request-tester", many)).rejects.toThrow();
    expect(calls).toHaveLength(3);
  });
  it("chain extracts values into the next request", async () => {
    const calls = fake((c) =>
      c.url.endsWith("/login") ? json({ data: { token: "T0KEN-xyz" } }, 200, { "x-id": "42" }) : json({ me: true }),
    );
    const chain = JSON.stringify({
      steps: [
        {
          name: "login",
          request: { method: "POST", url: "https://x.test/login", body: { u: 1 } },
          extract: { token: "$.data.token", rid: "header.x-id" },
          assert: ["status == 200", "json $.data.token exists"],
        },
        {
          name: "me",
          request: { url: "https://x.test/me/{{rid}}", headers: { Authorization: "Bearer {{token}}" } },
          assert: ["json $.me == true"],
        },
      ],
    });
    const t = await run("api-request-chain-builder", chain);
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe("https://x.test/me/42");
    expect((calls[1].init.headers as Headers).get("authorization")).toBe("Bearer T0KEN-xyz");
    expect(t).toContain("0 failed step(s)");
    expect(t).not.toContain("T0KEN-xyz");
  });
  it("chain stops on failed assertion and flags undefined variables", async () => {
    const calls = fake(() => json({}, 500));
    const t = await run(
      "api-request-chain-builder",
      JSON.stringify({
        steps: [{ request: { url: "https://x.test/a" }, assert: ["status == 200"] }, { request: { url: "https://x.test/b" } }],
      }),
    );
    expect(calls).toHaveLength(1);
    expect(t).toContain("Chain stopped");
    const d = await run("api-request-chain-builder", JSON.stringify({ steps: [{ request: { url: "https://x.test/{{nowhere}}" } }] }), {
      dryRun: true,
    });
    expect(d).toContain("no earlier step extracts them");
    await expect(run("api-request-chain-builder", '{"steps":[]}')).rejects.toThrow();
  });
  it("replay compares with the recorded status", async () => {
    const calls = fake(() => json({ same: true }, 200));
    const t = await run("api-request-replay-tool", JSON.stringify({ request: "curl https://x.test/a", response: { status: 201 } }), {
      times: 3,
    });
    expect(calls).toHaveLength(3);
    expect(t).toContain("DIFFERS from expected 201");
    expect(t).toContain("0 of 3 replays matched status 201");
    expect(t).toContain("identical on every replay");
  });
  it("upload sends the real bytes as multipart and hashes them", async () => {
    let body: unknown;
    fake((c) => {
      body = c.init.body;
      return json({ ok: true });
    });
    const t = await run("api-file-upload-tester", "", {
      url: "https://x.test/up",
      fileBase64: btoa("hello"),
      fileName: "../../etc/h.txt",
      extraFields: "k=v",
    });
    expect(body).toBeInstanceOf(FormData);
    const f = (body as FormData).get("file") as File;
    expect(f.name).not.toContain("/");
    expect(await f.text()).toBe("hello");
    expect((body as FormData).get("k")).toBe("v");
    expect(t).toContain("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
    await expect(run("api-file-upload-tester", "", { url: "https://x.test/up", method: "GET" })).rejects.toThrow();
    await expect(run("api-file-upload-tester", "", { url: "https://x.test/up", fileBase64: "***" })).rejects.toThrow();
  });
  it("multipart tester builds text and file parts", async () => {
    let body: FormData | undefined;
    fake((c) => {
      body = c.init.body as FormData;
      return json({});
    });
    const t = await run("multipart-form-data-tester", "", { url: "https://x.test/m", parts: "a=1\nf=@r.csv|text/csv|x,y" });
    expect(body!.get("a")).toBe("1");
    expect(await (body!.get("f") as File).text()).toBe("x,y");
    expect(t).toContain('file "r.csv" text/csv 3 bytes');
  });
  it("form url encoded encodes and sets the header", async () => {
    const calls = fake(() => json({}));
    const t = await run("form-url-encoded-request-tester", "", { url: "https://x.test/f", fields: "a=b c\nt=1\nt=2\nn=Zoë&" });
    expect(calls[0].init.body).toBe("a=b+c&t=1&t=2&n=Zo%C3%AB%26");
    expect((calls[0].init.headers as Headers).get("content-type")).toBe("application/x-www-form-urlencoded");
    expect(t).toContain("t = 2");
  });
  it("download hashes, names the file and detects the type", async () => {
    fake(
      () =>
        new Response(new TextEncoder().encode("%PDF-1.4 hello"), {
          status: 200,
          headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="r.pdf"', "content-length": "14" },
        }),
    );
    const t = await run("api-file-download-tester", "", { url: "https://x.test/d" });
    expect(t).toContain("File name from header: r.pdf");
    expect(t).toContain("PDF document");
    expect(t).toMatch(/SHA-256: [0-9a-f]{64}/);
    const bad = await run("api-file-download-tester", "", { url: "https://x.test/d", expectedSha256: "0".repeat(64) });
    expect(bad).toContain("MISMATCH");
    await expect(run("api-file-download-tester", "", { url: "https://x.test/d", expectedSha256: "zz" })).rejects.toThrow();
  });
  it("download over the cap skips the hash", async () => {
    fake(() => new Response(new Uint8Array(6 * 1024 * 1024), { status: 200 }));
    const t = await run("api-file-download-tester", "", { url: "https://x.test/big", maxMb: 1 });
    expect(t).toContain("SHA-256: not computed");
  });
});
