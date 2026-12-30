import { describe, expect, it, vi } from "vitest";
import { TextOut } from "../../shared/report";
import { applyOps, diffCollections, evalAssertion, mergeCollections, splitCollection, validateCollection } from "../core/collection-ops";
import {
  detectFormat,
  parseBruno,
  parseCollection,
  parseEnvironments,
  parseHar,
  parseHttpFile,
  parseInsomnia,
  parseInsomnia5,
  parsePostman,
  parseThunder,
  requestsOf,
  writeBruno,
  writeCollection,
  writeEnvironments,
  writeHar,
  writeHttpFile,
  writeInsomnia,
  writeInsomnia5,
  writePostman,
  writeThunder,
  parseBundle,
  type Collection,
} from "../core/postman";
import { COLLECTION_SLUGS, COLLECTION_TOOLS, makeHttpRunner, makeTestRunner, PM_ADV, PM_BASIC } from "../tools/collections";
import { expectToolsComplete } from "./helpers";

const run = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<TextOut> => {
  const t = COLLECTION_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  return (await t.run({ text: input, options: { ...defaults, ...options } })) as TextOut;
};
const sig = (c: Collection): string[] =>
  requestsOf(c).map(
    (r) =>
      `${r.path.join("/")}|${r.item.name}|${r.item.method}|${r.item.url}|${r.item.headers.filter((h) => h.enabled).length}|${r.item.body.mode}`,
  );
const adv = (): Collection => parsePostman(JSON.parse(PM_ADV));

describe("tool contract", () => {
  it("every slug exists and passes both samples", async () => {
    await expectToolsComplete(COLLECTION_TOOLS, COLLECTION_SLUGS);
  });
  it("covers exactly 25 slugs and every tool that handles credentials is sensitive", () => {
    expect(COLLECTION_SLUGS).toHaveLength(25);
    for (const s of COLLECTION_SLUGS) if (!/generator$/.test(s)) expect(COLLECTION_TOOLS[s].sensitive, s).toBe(true);
    for (const s of ["http-file-request-runner", "api-collection-test-runner"]) expect(COLLECTION_TOOLS[s].kind).toBe("network");
  });
});

describe("Postman reader and writer", () => {
  it("round trips v2.1 and v2.0 with identical requests", () => {
    const c = adv();
    for (const v of ["2.1", "2.0"] as const) {
      const text = writePostman(c, v);
      expect(JSON.parse(text).info.schema).toContain(`v${v}.0`);
      const back = parsePostman(JSON.parse(text));
      expect(sig(back)).toEqual(sig(c));
      expect(back.auth).toEqual({ type: "bearer", token: "{{token}}" });
      expect(back.variables.find((x) => x.key === "token")?.secret).toBe(true);
      expect(back.events[0].script).toContain("pm.variables.set");
      expect(requestsOf(back)[0].item.asserts).toEqual(["status == 200", "header content-type contains json"]);
    }
  });
  it("reads v2.0 object style auth and string urls and rejects v1 and junk", () => {
    const c = parsePostman({
      info: { name: "x", schema: "…/v2.0.0/collection.json" },
      auth: { type: "basic", basic: { username: "u", password: "p" } },
      item: [{ name: "a", request: "https://x.test/a" }],
    });
    expect(c.auth).toEqual({ type: "basic", username: "u", password: "p" });
    expect(c.items[0].url).toBe("https://x.test/a");
    expect(() => parsePostman({ requests: [], order: [] })).toThrow(/v1/);
    expect(() => parsePostman([])).toThrow();
  });
  it("graphql, form-data files and disabled headers survive", () => {
    const c = parsePostman({
      info: { name: "g" },
      item: [
        {
          name: "q",
          request: {
            method: "POST",
            header: [{ key: "X", value: "1", disabled: true }],
            body: { mode: "graphql", graphql: { query: "{ me }", variables: '{"a":1}' } },
            url: "https://x.test/g",
          },
        },
        {
          name: "f",
          request: {
            method: "POST",
            body: {
              mode: "formdata",
              formdata: [
                { key: "file", type: "file", src: "a.png" },
                { key: "n", value: "v", type: "text" },
              ],
            },
            url: "https://x.test/u",
          },
        },
      ],
    });
    const back = parsePostman(JSON.parse(writePostman(c)));
    expect(back.items[0].headers[0].enabled).toBe(false);
    expect(JSON.parse(back.items[0].body.text!)).toEqual({ query: "{ me }", variables: { a: 1 } });
    expect(back.items[1].body.fields![0]).toMatchObject({ kind: "file", value: "a.png" });
  });
  it("does not leak a prototype pollution key into objects", () => {
    const text = '{"info":{"name":"p"},"item":[],"variable":[{"key":"__proto__","value":"x"}],"__proto__":{"polluted":true}}';
    const c = parsePostman(JSON.parse(text));
    expect(c.variables[0].key).toBe("__proto__");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const env = writeEnvironments([{ name: "e", variables: [{ key: "__proto__", value: "1", secret: false, enabled: true }] }], "json");
    expect(Object.keys(JSON.parse(env))).toContain("__proto__");
    expect(({} as Record<string, unknown>)["1"]).toBeUndefined();
  });
});

describe("Insomnia, Bruno, Thunder, HAR and .http", () => {
  it("Insomnia v4 and v5 round trip", () => {
    const c = adv();
    const v4 = parseInsomnia(JSON.parse(writeInsomnia(c)));
    expect(sig(v4)).toEqual(sig(c));
    expect(v4.variables.map((v) => v.key)).toEqual(["baseUrl", "token"]);
    // the collection level auth is written onto every request (Insomnia has no inheritance)
    expect(
      requestsOf(v4)
        .filter((r) => r.item.name !== "Login")
        .every((r) => r.item.auth?.type === "bearer"),
    ).toBe(true);
    const v5 = parseInsomnia5(writeInsomnia5(c));
    expect(sig(v5)).toEqual(sig(c));
    expect(writeInsomnia5(c)).toMatch(/^type: collection\.insomnia\.rest\/5\.0/);
  });
  it("Insomnia parentId cycles and duplicate ids are reported, not followed", () => {
    const j = {
      _type: "export",
      resources: [
        { _id: "wrk_1", _type: "workspace", name: "W" },
        { _id: "fld_a", _type: "request_group", parentId: "fld_b", name: "A" },
        { _id: "fld_b", _type: "request_group", parentId: "fld_a", name: "B" },
        { _id: "req_1", _type: "request", parentId: "wrk_1", name: "ok", url: "https://x.test", method: "GET" },
        { _id: "req_1", _type: "request", parentId: "wrk_1", name: "dup", url: "https://y.test", method: "GET" },
      ],
    };
    const c = parseInsomnia(j);
    expect(requestsOf(c)).toHaveLength(1);
    expect(c.warnings.join(" ")).toMatch(/Duplicate resource id/);
    expect(c.warnings.join(" ")).toMatch(/cycle/);
  });
  it("Bruno blocks parse with disabled headers, auth, assertions and bodies", () => {
    const c = parseBruno(
      `meta {\n  name: Create\n  type: http\n  seq: 2\n}\n\npost {\n  url: https://x.test/a?x=1\n  body: json\n  auth: basic\n}\n\nparams:query {\n  y: 2\n}\n\nheaders {\n  A: 1\n  ~B: 2\n}\n\nauth:basic {\n  username: u\n  password: p\n}\n\nbody:json {\n  {\n    "k": "v"\n  }\n}\n\nassert {\n  res.status: eq 201\n  res.body.id: isDefined\n  res.responseTime: lt 800\n}\n\nscript:pre-request {\n  bru.setVar("a", 1);\n}\n`,
    );
    const r = c.items[0];
    expect(r).toMatchObject({ name: "Create", method: "POST", url: "https://x.test/a?x=1&y=2" });
    expect(r.headers.map((h) => [h.name, h.enabled])).toEqual([
      ["A", true],
      ["B", false],
    ]);
    expect(r.auth).toEqual({ type: "basic", username: "u", password: "p" });
    expect(JSON.parse(r.body.text!)).toEqual({ k: "v" });
    expect(r.asserts).toEqual(["status == 201", "json $.id exists", "time < 800"]);
    expect(r.events[0]).toMatchObject({ listen: "prerequest" });
  });
  it("Bruno bundle round trip keeps folders, order, environments and sanitises paths", () => {
    const c = adv();
    c.environments.push({
      name: "Prod",
      variables: [
        { key: "baseUrl", value: "https://p.example.com", secret: false, enabled: true },
        { key: "apiToken", value: "x", secret: true, enabled: true },
      ],
    });
    c.items.push({ ...c.items[1], name: "../../etc/passwd", id: "", url: "https://x.test/p" });
    const text = writeBruno(c);
    expect(text).toContain("----- file: bruno.json -----");
    expect(text).not.toMatch(/-----\sfile:\s.*\.\./);
    const back = parseBruno(text);
    expect(back.name).toBe("Shop API");
    expect(back.environments[0].variables.find((v) => v.key === "apiToken")?.secret).toBe(true);
    expect(
      requestsOf(back)
        .map((r) => r.item.method + " " + r.item.url)
        .sort(),
    ).toEqual(
      requestsOf(c)
        .map((r) => r.item.method + " " + r.item.url)
        .sort(),
    );
    expect(parseBundle("----- file: ../../x/../y.bru -----\nmeta {\n}\n")[0].path).toBe("x/y.bru");
  });
  it("Thunder Client round trip, tests become assertions and containerId cycles are broken", () => {
    const c = adv();
    const back = parseThunder(JSON.parse(writeThunder(c)));
    expect(sig(back)).toEqual(sig(c));
    expect(requestsOf(back)[0].item.asserts).toContain("status == 200");
    const cyc = parseThunder({
      clientName: "Thunder Client",
      collectionName: "c",
      folders: [
        { _id: "a", name: "A", containerId: "b" },
        { _id: "b", name: "B", containerId: "a" },
      ],
      requests: [{ _id: "r", name: "r", url: "https://x.test", method: "GET", containerId: "a" }],
    });
    expect(cyc.warnings.join(" ")).toMatch(/cycle/);
    expect(requestsOf(cyc)).toHaveLength(1);
  });
  it(".http parser handles variables, names, urlencoded, multipart, file bodies and handlers", () => {
    const c = parseHttpFile(
      `@host = https://x.test\n@t = 1\n\n### Users / List\n# @name list\nGET {{host}}/u\n  ?a=1\n  &b=2 HTTP/1.1\nAccept: */*\n\n### Users / Create\nPOST {{host}}/u\nContent-Type: application/json\n\n{"a": 1}\n\n> {% client.global.set("x", 1); %}\n\n### Upload\nPOST {{host}}/f\nContent-Type: multipart/form-data; boundary=B\n\n--B\nContent-Disposition: form-data; name="n"\n\nv\n--B\nContent-Disposition: form-data; name="f"; filename="a.txt"\n\n< ./a.txt\n--B--\n\n### Raw file\nPUT {{host}}/r\n\n< ./body.json\n`,
    );
    expect(c.variables.map((v) => v.key)).toEqual(["host", "t"]);
    const reqs = requestsOf(c).map((r) => r.item);
    expect(reqs[0]).toMatchObject({ method: "GET", url: "{{host}}/u?a=1&b=2", name: "list" });
    expect(reqs[1].events[0].script).toContain("client.global.set");
    expect(c.warnings.join(" ")).toContain("NOT executed");
    expect(reqs[2].body.mode).toBe("formdata");
    expect(reqs[2].body.fields).toEqual([
      { name: "n", value: "v", enabled: true, kind: "text" },
      { name: "f", value: "./a.txt", enabled: true, kind: "file" },
    ]);
    expect(reqs[3].body).toEqual({ mode: "file", text: "./body.json" });
    const again = parseHttpFile(writeHttpFile(c));
    expect(again.variables.map((v) => v.key)).toEqual(["host", "t"]);
    expect(requestsOf(again).map((r) => r.item.method + r.item.url)).toEqual(reqs.map((r) => r.method + r.url));
  });
  it(".http writer keeps the multipart boundary of the header", () => {
    const c = parseHttpFile(
      '### a\nPOST https://x.test/f\nContent-Type: multipart/form-data; boundary=XB\n\n--XB\nContent-Disposition: form-data; name="n"\n\nv\n--XB--\n',
    );
    const out = writeHttpFile(c);
    expect(out).toContain("--XB--");
    expect(out).not.toContain("LearningModeBoundary");
  });
  it("HAR imports requests and exports a valid request-only HAR 1.2", () => {
    const har = {
      log: {
        version: "1.2",
        creator: { name: "x", version: "1" },
        entries: [
          {
            request: {
              method: "POST",
              url: "https://x.test/a?q=1",
              headers: [
                { name: ":authority", value: "x" },
                { name: "Cookie", value: "sid=abc" },
                { name: "Content-Type", value: "application/json" },
              ],
              postData: { mimeType: "application/json", text: '{"a":1}' },
            },
            response: { status: 201, statusText: "Created" },
          },
        ],
      },
    };
    const c = parseHar(har);
    expect(c.items[0]).toMatchObject({ method: "POST", url: "https://x.test/a?q=1" });
    expect(c.items[0].headers.map((h) => h.name)).toEqual(["Cookie", "Content-Type"]);
    expect(c.warnings.join(" ")).toMatch(/credentials/);
    const out = JSON.parse(writeHar(c));
    expect(out.log.version).toBe("1.2");
    expect(out.log.entries[0].request.queryString).toEqual([{ name: "q", value: "1" }]);
    expect(out.log.entries[0].request.postData.text).toBe('{"a":1}');
    expect(out.log.entries[0].response.status).toBe(0);
  });
  it("detects every format", () => {
    expect(detectFormat(PM_BASIC)).toBe("postman");
    expect(detectFormat(writeInsomnia(adv()))).toBe("insomnia");
    expect(detectFormat(writeInsomnia5(adv()))).toBe("insomnia5");
    expect(detectFormat(writeBruno(adv()))).toBe("bruno");
    expect(detectFormat(writeThunder(adv()))).toBe("thunder");
    expect(detectFormat(writeHttpFile(adv()))).toBe("http");
    expect(detectFormat(writeHar(adv()))).toBe("har");
    expect(detectFormat("nothing useful")).toBeNull();
    expect(() => parseCollection("nothing useful")).toThrow(/detected/);
  });
  it("every format converts to every other and keeps the request list", () => {
    const c = adv();
    const fmts = ["postman", "insomnia", "insomnia5", "bruno", "thunder", "http", "har"] as const;
    for (const from of fmts) {
      const text = writeCollection(c, from);
      const read = parseCollection(text).collection;
      expect(
        requestsOf(read)
          .map((r) => r.item.method + " " + r.item.url)
          .sort(),
        from,
      ).toEqual(
        requestsOf(c)
          .map((r) => r.item.method + " " + r.item.url)
          .sort(),
      );
      for (const to of fmts) expect(() => parseCollection(writeCollection(read, to)), `${from}->${to}`).not.toThrow();
    }
  });
});

describe("hostile input", () => {
  it("rejects folders nested deeper than 32 and more than 20 000 items", () => {
    let node: Record<string, unknown> = { name: "leaf", request: { method: "GET", url: "https://x.test" } };
    for (let i = 0; i < 40; i++) node = { name: `f${i}`, item: [node] };
    expect(() => parsePostman({ info: { name: "deep" }, item: [node] })).toThrow(/deeper/);
    const many = {
      info: { name: "many" },
      item: Array.from({ length: 20_001 }, (_, i) => ({ name: `r${i}`, request: { method: "GET", url: "https://x.test" } })),
    };
    expect(() => parsePostman(many)).toThrow(/more than/);
  });
  it("renames duplicate ids and handles a big collection quickly", () => {
    const j = {
      info: { name: "dup" },
      item: Array.from({ length: 5000 }, (_, i) => ({
        id: i % 2 ? "same" : `id${i}`,
        name: `r${i}`,
        request: { method: "GET", url: "https://x.test/" + i },
      })),
    };
    const t0 = Date.now();
    const { collection } = parseCollection(JSON.stringify(j));
    expect(new Set(collection.items.map((i) => i.id)).size).toBe(5000);
    expect(collection.warnings.join(" ")).toMatch(/duplicate item id/);
    expect(Date.now() - t0).toBeLessThan(4000);
  });
  it("NUL bytes, huge input and lone surrogates fail cleanly", async () => {
    await expect(run("postman-collection-viewer", "{\u0000}")).rejects.toThrow();
    await expect(run("postman-collection-viewer", "x".repeat(2_000_001))).rejects.toThrow(/limit/);
    const r = await run("postman-collection-viewer", PM_BASIC.replace("Todo API", "Todo \uD800 API"));
    expect(r.text).toContain("Todo");
  });
  it("viewers mask secrets by default and never print the token", async () => {
    const hidden = await run("postman-collection-viewer", PM_ADV);
    expect(hidden.text).not.toContain("demo-token-123456");
    expect(hidden.text).toContain("<secret:17 chars>");
    const shown = await run("postman-collection-viewer", PM_ADV, { showSecrets: true });
    expect(shown.text).toContain("demo-token-123456");
  });
  it("secret query values and Authorization headers are masked in the viewer", async () => {
    const c = JSON.stringify({
      info: { name: "s" },
      item: [
        {
          name: "a",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer abcdefgh" }],
            url: { raw: "https://x.test/a?api_key=SECRET123&q=1" },
          },
        },
      ],
    });
    const r = await run("postman-collection-viewer", c);
    expect(r.text).not.toContain("SECRET123");
    expect(r.text).not.toContain("abcdefgh");
    expect(r.text).toContain("q=1");
  });
  it("rejects the wrong format with a pointer to the importer", async () => {
    await expect(run("bruno-collection-viewer", PM_BASIC)).rejects.toThrow(/Importer/);
    await expect(run("postman-collection-viewer", "GET https://x.test\n")).rejects.toThrow();
  });
});

describe("edit, validate, diff, merge, split", () => {
  it("applies commands and reports unknown ones", () => {
    const r = applyOps(
      adv(),
      `# comment\nrename "New"\nset-variable baseUrl=https://t.test\nadd-header X-A: 1 @ Products\nreplace-url {{baseUrl}} => {{host}}\nset-auth bearer {{t2}}\nrename-item Login => Sign in\nstrip-scripts\nremove-item List products`,
    );
    expect(r.collection.name).toBe("New");
    expect(r.collection.variables.find((v) => v.key === "baseUrl")?.value).toBe("https://t.test");
    expect(requestsOf(r.collection).map((x) => x.item.name)).toEqual(["Create product", "Sign in"]);
    expect(requestsOf(r.collection)[0].item.headers.some((h) => h.name === "X-A")).toBe(true);
    expect(requestsOf(r.collection)[1].item.headers.some((h) => h.name === "X-A")).toBe(false);
    expect(requestsOf(r.collection)[0].item.url).toBe("{{host}}/products");
    expect(r.collection.events).toEqual([]);
    expect(r.collection.auth).toEqual({ type: "bearer", token: "{{t2}}" });
    expect(() => applyOps(adv(), "explode everything")).toThrow(/unknown command/);
    expect(() => applyOps(adv(), "set-variable nope")).toThrow(/key=value/);
    expect(adv().name).toBe("Shop API");
  });
  it("editor tool rewrites json and formatter keeps unknown fields", async () => {
    const e = await run("postman-collection-editor", PM_BASIC, { ops: "rename X" });
    expect(JSON.parse(e.text).info.name).toBe("X");
    const f = await run(
      "postman-collection-formatter",
      JSON.stringify({ item: [], zzz: { b: 1, a: 2 }, info: { name: "n", _postman_id: "p" } }),
      { sortKeys: true, stripIds: true, indent: 0 },
    );
    expect(f.text.trim()).toBe('{"info":{"name":"n"},"item":[],"zzz":{"a":2,"b":1}}');
  });
  it("validator finds structural problems and literal secrets", () => {
    const raw = {
      info: { name: "x" },
      item: [
        {
          id: "1",
          name: "a",
          request: {
            method: "GET",
            header: [
              { key: "X-Api-Key", value: "live_key" },
              { key: "bad header", value: "x" },
            ],
            url: "http://remote.test/{{undefinedVar}}",
          },
        },
        { id: "1", name: "a", request: { method: "GET", body: { mode: "raw", raw: "x" }, url: "ftp-ish" } },
      ],
    };
    const issues = validateCollection(parsePostman(raw), raw)
      .map((i) => `${i.level}:${i.message}`)
      .join("\n");
    expect(issues).toContain("Duplicate id");
    expect(issues).toContain("literal secret");
    expect(issues).toContain("Invalid header name");
    expect(issues).toContain("Plain http URL");
    expect(issues).toContain("{{undefinedVar}}");
    expect(issues).toContain("GET with a body");
    expect(issues).toContain("Missing info.schema");
  });
  it("diff, merge and split behave", () => {
    const a = adv();
    const b = applyOps(a, "set-variable baseUrl=https://n.test\nremove-item Login\nadd-header X-N: 1").collection;
    const d = diffCollections(a, b);
    expect(d.filter((x) => x.kind === "removed").map((x) => x.key)).toEqual(["Login"]);
    expect(d.some((x) => x.key === "variable baseUrl" && x.kind === "changed")).toBe(true);
    expect(diffCollections(a, a)).toEqual([]);
    const m = mergeCollections(a, b, { mode: "combine", vars: "second" });
    expect(requestsOf(m.collection).length).toBeGreaterThanOrEqual(3);
    expect(m.collection.variables.find((v) => v.key === "baseUrl")?.value).toBe("https://n.test");
    const two = mergeCollections(a, a, { mode: "folders", vars: "first" });
    expect(two.collection.items.map((i) => i.name)).toEqual(["Shop API", "Shop API (2)"]);
    const ids = new Set<string>();
    for (const r of requestsOf(two.collection)) ids.add(r.item.id);
    expect(ids.size).toBe(requestsOf(two.collection).length);
    const parts = splitCollection(a, "folder");
    expect(parts.map((p) => p.name)).toEqual(["Products", "root-requests"]);
    expect(parts[0].collection.variables).toHaveLength(2);
    expect(splitCollection(a, "request")).toHaveLength(3);
  });
  it("comparison, merger and splitter tools run end to end", async () => {
    const cmp = await run("postman-collection-comparison", PM_BASIC, { other: PM_ADV });
    expect(cmp.text).toContain("Comparing");
    const merged = await run("postman-collection-merger", PM_BASIC, { other: PM_ADV, mode: "folders", name: "M" });
    expect(JSON.parse(merged.text).info.name).toBe("M");
    const split = await run("postman-collection-splitter", PM_ADV, { by: "folder", target: "postman" });
    expect(split.text).toContain("----- file: Products.postman_collection.json -----");
  });
});

describe("assertions", () => {
  const r = {
    status: 201,
    timeMs: 120,
    headers: [{ name: "Content-Type", value: "application/json" }],
    bodyText: '{"id": 7, "name": "Ada", "tags": ["a"], "ok": true}',
  };
  it.each([
    ["status == 201", true],
    ["status in 200,201", true],
    ["status >= 400", false],
    ["time < 500", true],
    ["time < 50", false],
    ["body contains Ada", true],
    ["body !contains Grace", true],
    ["header content-type contains json", true],
    ["header x-missing exists", false],
    ["json $.id == 7", true],
    ["json $.tags[0] == a", true],
    ["json $.ok type boolean", true],
    ["json $.items exists", false],
    ["json $.id > 5", true],
    ["nonsense", false],
  ])("%s -> %s", (line, pass) => {
    expect(evalAssertion(line, r).pass).toBe(pass);
  });
  it("a hostile json path or non json body only fails the assertion", () => {
    expect(evalAssertion("json $..[[ exists", r).pass).toBe(false);
    expect(evalAssertion("json $.a exists", { ...r, bodyText: "<html>" }).pass).toBe(false);
    expect(evalAssertion("json $.__proto__ exists", r).pass).toBe(false);
  });
});

function fakeFetch(map: Record<string, { status?: number; body?: unknown; headers?: Record<string, string> }> = {}) {
  return vi.fn(async (url: string | URL | Request) => {
    const u = String(url);
    const hit = Object.entries(map).find(([k]) => u.includes(k))?.[1] ?? { status: 200, body: { ok: true } };
    return new Response(JSON.stringify(hit.body ?? {}), {
      status: hit.status ?? 200,
      headers: { "content-type": "application/json", ...(hit.headers ?? {}) },
    });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("runners (fake fetch, never the network)", () => {
  it("dry run sends nothing and shows redacted cURL", async () => {
    const f = fakeFetch();
    const r = (await makeHttpRunner(f)({
      text: "@t = s3cretvalue\n### a\nGET https://x.test/a\nAuthorization: Bearer {{t}}\n",
      options: { dryRun: true },
    })) as TextOut;
    expect(f).not.toHaveBeenCalled();
    expect(r.text).toContain("DRY RUN");
    expect(r.text).toContain("<redacted>");
    expect(r.text).not.toContain("s3cretvalue");
  });
  it("sends selected requests with substitution and chaining and evaluates assertions", async () => {
    const f = fakeFetch({ "/login": { body: { token: "TKN-1" } }, "/orders": { status: 200, body: { id: 5 } } });
    const text = `@base = https://x.test\n### Login\n# @name login\nPOST {{base}}/login\n\n{"u":"a"}\n\n### Orders\n# @assert status == 200\n# @assert json $.id == 5\nGET {{base}}/orders\nAuthorization: Bearer {{login.response.body.token}}\n`;
    const r = (await makeHttpRunner(f)({ text, options: { redact: false, variables: "extra=1" } })) as TextOut;
    expect(f).toHaveBeenCalledTimes(2);
    const init = (f.mock.calls[1] as unknown[])[1] as RequestInit;
    expect((init.headers as Headers).get("authorization")).toBe("Bearer TKN-1");
    expect(init.credentials).toBe("omit");
    expect(r.text).toContain("PASS  status == 200");
    expect(r.text).toContain("PASS  json $.id == 5");
    const only = (await makeHttpRunner(f)({ text, options: { requests: "Login", dryRun: true } })) as TextOut;
    expect(only.text).toContain("1 request(s) prepared");
  });
  it("enforces the request limit, skips file bodies and reports CORS failures", async () => {
    const many = Array.from({ length: 12 }, (_, i) => `### r${i}\nGET https://x.test/${i}\n`).join("\n");
    await expect(makeHttpRunner(fakeFetch())({ text: many, options: { maxRequests: 10 } })).rejects.toThrow(/limited to 10/);
    const f = fakeFetch();
    const r = (await makeHttpRunner(f)({ text: "### a\nPUT https://x.test/a\n\n< ./secret.json\n", options: {} })) as TextOut;
    expect(f).not.toHaveBeenCalled();
    expect(r.text).toContain("Skipped");
    const bad = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const c = (await makeHttpRunner(bad)({ text: "### a\nGET https://x.test/a\n", options: {} })) as TextOut;
    expect(c.text).toMatch(/CORS/);
  });
  it("test runner counts passes and failures and never executes scripts", async () => {
    const f = fakeFetch({
      "/products": { status: 200, body: { ok: 1 }, headers: { "content-type": "application/json" } },
      "/login": { status: 500 },
    });
    const r = (await makeTestRunner(f)({
      text: PM_ADV,
      options: { variables: "token=t,password=p", assertions: "status == 200\ntime < 60000" },
    })) as TextOut;
    expect(r.text).toContain("RUN: 3 request(s)");
    expect(r.text).toContain("FAIL"); // status of Create product is 200 but... login 500 fails time? at least the 500 request failed no assert
    expect(r.text).toContain("NOT executed");
    expect(f).toHaveBeenCalledTimes(3);
    await expect(makeTestRunner(f)({ text: PM_ADV, options: { assertions: "teleport == 1", dryRun: true } })).rejects.toThrow(
      /Unknown assertion/,
    );
  });
  it("tools run in dry-run mode by default samples and tell about scripts", async () => {
    const r = await run("api-collection-test-runner", PM_ADV, { dryRun: true, variables: "token=x" });
    expect(r.text).toContain("DRY RUN");
    expect(r.text).toContain("Assertions planned");
    expect(r.text).toContain("NOT executed");
  });
});

describe("environments", () => {
  it("reads every format and masks secrets", async () => {
    expect(parseEnvironments('A=1\nB="two words"\n# c\nexport C=3').environments[0].variables.map((v) => v.value)).toEqual([
      "1",
      "two words",
      "3",
    ]);
    expect(parseEnvironments('{"dev":{"a":"1"},"prod":{"a":"2"}}').environments.map((e) => e.name)).toEqual(["dev", "prod"]);
    expect(
      parseEnvironments("vars {\n  a: 1\n}\nvars:secret [\n  tok\n]\n").environments[0].variables.find((v) => v.key === "tok")?.secret,
    ).toBe(true);
    expect(parseEnvironments('{"name":"t","data":[{"name":"x","value":"1"}]}').environments[0].variables[0].key).toBe("x");
    const insomnia = writeInsomnia(adv());
    expect(parseEnvironments(insomnia).environments[0].variables.map((v) => v.key)).toContain("baseUrl");
    const r = await run(
      "api-environment-exporter",
      '{"name":"n","values":[{"key":"apiToken","value":"tok_abcdef","type":"secret","enabled":true},{"key":"url","value":"https://x.test","enabled":true}]}',
      { target: "dotenv" },
    );
    expect(r.text).toContain('apiToken="<redacted>"');
    expect(r.text).not.toContain("tok_abcdef");
    const omit = await run(
      "api-environment-exporter",
      '{"name":"n","values":[{"key":"apiToken","value":"tok_abcdef","type":"secret"},{"key":"url","value":"u"}]}',
      { target: "json", secrets: "omit" },
    );
    expect(JSON.parse(omit.text)).toEqual({ url: "u" });
    const keep = await run("api-environment-exporter", '{"name":"n","values":[{"key":"apiToken","value":"tok_abcdef","type":"secret"}]}', {
      target: "json",
      secrets: "keep",
    });
    expect(keep.text).toContain("tok_abcdef");
  });
  it("generator uses placeholders for secrets and importer converts to a Postman environment", async () => {
    const g = await run("postman-environment-generator", "baseUrl=https://x.test\napiToken=live-123", {});
    const j = JSON.parse(g.text);
    expect(j.values.find((v: { key: string }) => v.key === "apiToken")).toMatchObject({ value: "<set-me>", type: "secret" });
    const globals = await run("postman-environment-generator", "a=1", { scope: "globals" });
    expect(JSON.parse(globals.text)._postman_variable_scope).toBe("globals");
    const imp = await run("api-environment-importer", "K=v\nSECRET_TOKEN=abc");
    expect(JSON.parse(imp.text).values).toHaveLength(2);
    const multi = await run("api-environment-exporter", '{"dev":{"a":"1"},"prod":{"a":"2"}}', { target: "postman" });
    expect(multi.text).toContain("----- file: dev.postman_environment.json -----");
  });
  it("viewer and validator tell the truth", async () => {
    const v = await run(
      "postman-environment-viewer",
      JSON.stringify({ name: "E", values: [{ key: "apiKey", value: "sekret-value", type: "default" }] }),
    );
    expect(v.text).not.toContain("sekret-value");
    expect(v.text).toContain("looks secret");
    const val = await run(
      "postman-environment-validator",
      JSON.stringify({
        name: "E",
        values: [
          { key: "a", value: "1" },
          { key: "a", value: "2" },
        ],
      }),
    );
    expect(val.text).toContain("INVALID");
    expect(val.text).toContain("Duplicate variable name");
  });
});

describe("generator and converters", () => {
  it("generates a collection from an endpoint list with variables, not literal tokens", async () => {
    const r = await run("postman-collection-generator", 'GET /a - A\nPOST /a - B | body: {"x":1} | auth: bearer', {
      baseUrl: "https://api.test/v1",
    });
    const c = JSON.parse(r.text);
    expect(c.variable.find((v: { key: string }) => v.key === "baseUrl").value).toBe("https://api.test/v1");
    const post = c.item[0].item[1].request;
    expect(post.auth.bearer[0].value).toBe("{{token}}");
    expect(JSON.parse(post.body.raw)).toEqual({ x: 1 });
    expect(c.variable.find((v: { key: string }) => v.key === "token").value).toBe("");
  });
  it("importer exports and converters mask on request", async () => {
    const r = await run("api-collection-exporter", PM_ADV, { target: "http" });
    expect(r.text).toContain("@token = <redacted>");
    const keep = await run("api-collection-exporter", PM_ADV, { target: "http", maskSecrets: false });
    expect(keep.text).toContain("@token = demo-token-123456");
    const hf = await run("http-file-to-postman-converter", "### a\nGET https://x.test/a\n");
    expect(JSON.parse(hf.text).item[0].name).toBe("a");
    await expect(run("http-file-to-postman-converter", PM_BASIC)).rejects.toThrow(/no request found|Importer/);
  });
});
