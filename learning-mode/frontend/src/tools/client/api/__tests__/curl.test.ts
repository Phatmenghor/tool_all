import { afterAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import ts from "typescript";
import { CURL_TOOLS } from "../tools/curl";
import { CODE_LANGS, STRING_LITERALS, generateCode, openApiDocument, postmanCollection } from "../core/codegen";
import { parseAxiosCall, parseFetchCall, parsePostmanRequest } from "../core/curl-import";
import { parseCurl, toCurl, type RequestSpec } from "../core/request";
import { netHooks } from "../core/net-tool";
import { expectToolsComplete, runSample } from "./helpers";

const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8")) as {
  tools: { slug: string; groupSlug: string }[];
};
const SLUGS = manifest.tools.filter((t) => t.groupSlug === "curl-tools").map((t) => t.slug);

const have = (cmd: string): boolean =>
  spawnSync(cmd, ["--version"], { encoding: "utf8" }).status !== null && !spawnSync(cmd, ["--version"], { encoding: "utf8" }).error;
/* Run the candidate: on Windows `python3` can be the Microsoft Store stub, which starts but is not an interpreter. */
const PYTHON = ["python3", "python"].find((cmd) => {
  const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() === "3";
});
const HAS = {
  node: have("node"),
  python: PYTHON !== undefined,
  ruby: have("ruby"),
  javac: have("javac"),
  java: have("java"),
  swiftc: spawnSync("swiftc", ["--version"]).status === 0,
};

const dir = mkdtempSync(join(tmpdir(), "curl-codegen-"));
const sh = (cmd: string, args: string[], cwd = dir): { ok: boolean; out: string } => {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 120_000 });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};
const write = (name: string, text: string): string => {
  const p = join(dir, name);
  writeFileSync(p, text);
  return p;
};

const run = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> =>
  (await runSample(CURL_TOOLS[slug], { input, options })).text;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = any;
const HOSTILE = `q'"\\ \${HOME} $(id) \`id\` #{1+1} %s {0} \n\t\r \u0001 é ខ្មែរ 😀 </script> '; rm -rf / #`;

const CASES: Record<string, string> = {
  get: "curl https://api.example.com/v1/users?page=2 -H 'Accept: application/json'",
  json: `curl -X POST 'https://api.example.com/v1/users?x=1' -H 'Content-Type: application/json' -H 'Authorization: Bearer sk_live_123' -d '{"name":"Zoe \\"Q\\"","tags":["a"],"n":1.5}' -L --max-time 10`,
  form: "curl -u user:pass -d 'a=1&b=x y' https://example.com/f",
  multipart: "curl -F 'a=hello' -F 'f=@/tmp/my file.txt;type=text/plain' https://example.com/up",
  put: "curl -X PUT https://e.com/r -H 'X-API-Key: k1' -d @body.json",
  del: "curl -X DELETE https://e.com/r/1",
  head: "curl -I https://e.com/",
};

function hostileSpec(): RequestSpec {
  return {
    method: "POST",
    url: `https://e.com/a?x=${encodeURIComponent("1")}&h=${"%24%7BHOME%7D"}`,
    headers: [
      { name: "X-Evil", value: HOSTILE },
      { name: "Content-Type", value: "text/plain" },
    ],
    body: { kind: "raw", text: HOSTILE },
    opts: {},
    warnings: [],
  };
}

describe("curl tools: completeness", () => {
  it("every manifest slug is implemented, bilingual and both samples run", async () => {
    expect(SLUGS).toHaveLength(32);
    await expectToolsComplete(CURL_TOOLS, SLUGS);
  }, 120_000);
});

describe("codegen: every language", () => {
  it("lists all required targets", () => {
    expect(CODE_LANGS.map((l) => l.id).sort()).toEqual(
      [
        "java",
        "spring-restclient",
        "spring-webclient",
        "spring-resttemplate",
        "javascript-fetch",
        "axios",
        "typescript",
        "nodejs",
        "python-requests",
        "python-httpx",
        "php",
        "csharp",
        "go",
        "kotlin",
        "ruby",
        "rust",
        "swift",
        "dart",
        "powershell",
        "httpie",
        "wget",
        "postman",
        "openapi",
      ].sort(),
    );
  });
  it("generates non-empty output for each case and language, without throwing", () => {
    for (const [name, cmd] of Object.entries(CASES)) {
      const spec = parseCurl(cmd);
      for (const l of CODE_LANGS) expect(generateCode(spec, l.id).length, `${name}/${l.id}`).toBeGreaterThan(20);
    }
  });
  it("rejects unknown languages and missing URLs with a clear error", () => {
    expect(() => generateCode(parseCurl(CASES.get), "cobol")).toThrow(/Unknown target language/);
    expect(() => generateCode({ ...parseCurl(CASES.get), url: "" }, "go")).toThrow();
  });
  it("replaces secrets by placeholders by default and keeps them with redact false", () => {
    const spec = parseCurl(
      "curl -u bob:hunter2 -H 'Authorization: Bearer sk_live_SECRET' -H 'X-API-Key: key-SECRET' -H 'Cookie: s=SECRET' 'https://e.com/a?api_key=SECRET&q=1' -d '{\"password\":\"SECRET\",\"user\":\"bob\"}'",
    );
    for (const l of CODE_LANGS) {
      const safe = generateCode(spec, l.id);
      expect(safe, l.id).not.toContain("SECRET");
      expect(safe, l.id).not.toContain("hunter2");
      expect(safe, l.id).toContain("<REDACTED>");
    }
    const raw = generateCode(spec, "python-requests", { redact: false });
    expect(raw).toContain("sk_live_SECRET");
    expect(raw).toContain("key-SECRET");
    expect(generateCode(parseCurl("curl -u bob:hunter2 https://e.com"), "go", { redact: false })).toContain(
      Buffer.from("bob:hunter2").toString("base64"),
    );
    expect(generateCode(spec, "go", { placeholdersForSecrets: false })).toContain("sk_live_SECRET");
  });
  it("notes that -k is not applied and keeps variableName safe", () => {
    const spec = parseCurl("curl -k https://e.com/x");
    expect(generateCode(spec, "go")).toContain("-k/--insecure was NOT applied");
    expect(generateCode(spec, "python-requests", { variableName: "res" })).toContain("res = requests.get");
    expect(generateCode(spec, "python-requests", { variableName: "x; import os" })).toContain("response = requests.get");
  });
  it("honours indent", () => {
    expect(generateCode(parseCurl(CASES.json), "javascript-fetch", { indent: 4 })).toContain('\n    method: "POST"');
  });
});

describe("codegen: escaping of hostile values", () => {
  const spec = hostileSpec();
  it("string literals never leave a quote, interpolation or newline raw", () => {
    const lit = STRING_LITERALS;
    expect(lit.php(HOSTILE)).toContain("\\$");
    expect(lit.php(HOSTILE)).not.toMatch(/[^\\]\$\(/);
    expect(lit.ruby(HOSTILE)).toContain("\\#{1+1}");
    expect(lit.kotlin(HOSTILE)).toContain("\\${HOME}");
    expect(lit.dart(HOSTILE)).toContain("\\${HOME}");
    expect(lit.swift("\\(x)")).toBe('"\\\\(x)"');
    expect(lit.java("a\u0001\u00e9\u0000")).toBe('"a\\001\\u00e9\\000"');
    for (const k of ["js", "java", "kotlin", "csharp", "go", "python", "rust", "swift", "dart", "php", "ruby"] as const)
      expect(lit[k](HOSTILE), k).not.toMatch(/\n|\r/);
    expect(lit.shell("it's")).toBe(`'it'\\''s'`);
    expect(lit.shell("a\u0000b")).toBe("ab");
    expect(lit.powershell("it's \u2018x\u2019")).toBe("'it''s \u2018\u2018x\u2019\u2019'");
    expect(lit.powershell("a$b\u0001")).toContain("`$b");
    expect(lit.js("\ud800x")).toBe('"\ufffdx"');
  });
  it("the hostile value never appears unescaped in any generated program", () => {
    for (const l of CODE_LANGS.filter((x) => x.family !== "document")) {
      const code = generateCode(spec, l.id, { redact: false });
      if (!["httpie", "wget"].includes(l.id)) expect(code, l.id).not.toContain("\n\t\r");
    }
  });
  it("javascript literals round trip through JSON.parse", () => {
    for (const s of [HOSTILE, "", "\u0000\u001f\u007f", "\u2028\u2029", "a\\u0041", "\ud83d\ude00"])
      expect(JSON.parse(STRING_LITERALS.js(s))).toBe(s);
  });
  it.skipIf(!HAS.python)("python literals evaluate back to the original", () => {
    for (const s of [HOSTILE, "\u0000\u001f\u007f \\x41 \\N{DASH}", "q'\"\\"]) {
      const r = sh(PYTHON!, ["-c", `import sys,json; v=${STRING_LITERALS.python(s)}; sys.stdout.write(json.dumps(v))`]);
      expect(r.ok, r.out).toBe(true);
      expect(JSON.parse(r.out)).toBe(s);
    }
  });
  it.skipIf(!HAS.ruby)("ruby literals evaluate back to the original", () => {
    for (const s of [HOSTILE, "#{1+1} #$x #@y \\x41 \u0000", "q'\"\\"]) {
      const f = write(
        `lit-${Math.random().toString(36).slice(2)}.rb`,
        `# encoding: utf-8\nrequire "json"\nprint JSON.generate([${STRING_LITERALS.ruby(s)}])\n`,
      );
      const r = sh("ruby", [f]);
      expect(r.ok, r.out).toBe(true);
      expect((JSON.parse(r.out) as string[])[0]).toBe(s);
    }
  });
  it.skipIf(!HAS.javac || !HAS.java)(
    "java literals compile and evaluate back to the original",
    () => {
      const samples = [HOSTILE, "\u0000\u001f\u007f\u0080\u00ff", '\\u0041 \\\\u0041 "', "\u2028 \ud83d\ude00"];
      const body = samples
        .map(
          (s, i) =>
            `    System.out.println(java.util.Base64.getEncoder().encodeToString(${STRING_LITERALS.java(s)}.getBytes(java.nio.charset.StandardCharsets.UTF_8))); // ${i}`,
        )
        .join("\n");
      const d = mkdtempSync(join(dir, "j-"));
      writeFileSync(join(d, "Lit.java"), `public class Lit {\n  public static void main(String[] a) {\n${body}\n  }\n}\n`);
      expect(sh("javac", ["-encoding", "UTF-8", "Lit.java"], d).ok).toBe(true);
      const r = sh("java", ["-Dfile.encoding=UTF-8", "Lit"], d);
      const got = r.out
        .trim()
        .split("\n")
        .map((b) => Buffer.from(b, "base64").toString("utf8"));
      expect(got).toEqual(samples);
    },
    120_000,
  );
});

describe("codegen: syntax checks with the toolchains of this machine", () => {
  const cases = { ...CASES, hostile: "" };
  const specs: Record<string, RequestSpec> = {
    ...Object.fromEntries(Object.entries(CASES).map(([k, v]) => [k, parseCurl(v)])),
    hostile: hostileSpec(),
  };
  void cases;
  it.skipIf(!HAS.node)("javascript, axios and nodejs targets pass node --check", () => {
    for (const [name, spec] of Object.entries(specs))
      for (const lang of ["javascript-fetch", "axios", "nodejs"]) {
        const f = write(`${name}-${lang}.mjs`, generateCode(spec, lang, { redact: false }));
        const r = sh("node", ["--check", f]);
        expect(r.ok, `${name}/${lang}: ${r.out}`).toBe(true);
      }
  });
  it("typescript output has no syntax errors", () => {
    for (const [name, spec] of Object.entries(specs)) {
      const code = generateCode(spec, "typescript", { redact: false });
      const res = ts.transpileModule(code, {
        reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      });
      expect(res.diagnostics?.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n")) ?? [], name).toEqual([]);
    }
  });
  it.skipIf(!HAS.python)("python targets compile", () => {
    for (const [name, spec] of Object.entries(specs))
      for (const lang of ["python-requests", "python-httpx"]) {
        const f = write(`${name}-${lang}.py`, generateCode(spec, lang, { redact: false }));
        const r = sh(PYTHON!, ["-I", "-m", "py_compile", f]);
        expect(r.ok, `${name}/${lang}: ${r.out}`).toBe(true);
      }
  });
  it.skipIf(!HAS.ruby)("ruby target passes ruby -c", () => {
    for (const [name, spec] of Object.entries(specs)) {
      const f = write(`${name}.rb`, generateCode(spec, "ruby", { redact: false }));
      const r = sh("ruby", ["-c", f]);
      expect(r.ok, `${name}: ${r.out}`).toBe(true);
    }
  });
  it.skipIf(!HAS.javac)(
    "java (java.net.http) compiles",
    () => {
      for (const [name, spec] of Object.entries(specs)) {
        const d = mkdtempSync(join(dir, `java-${name}-`));
        writeFileSync(join(d, "Main.java"), generateCode(spec, "java", { redact: false }));
        const r = sh("javac", ["-encoding", "UTF-8", "Main.java"], d);
        expect(r.ok, `${name}: ${r.out}`).toBe(true);
      }
    },
    180_000,
  );
  it.skipIf(!HAS.swiftc)(
    "swift target parses",
    () => {
      for (const name of ["json", "multipart", "hostile"]) {
        const f = write(`${name}.swift`, generateCode(specs[name], "swift", { redact: false }));
        const r = sh("swiftc", ["-parse", f]);
        expect(r.ok, `${name}: ${r.out}`).toBe(true);
      }
    },
    180_000,
  );
  it("php, go, kotlin, rust, csharp, dart output keeps its structure (no local toolchain)", () => {
    const spec = specs.json;
    const go = generateCode(spec, "go");
    expect(go).toContain("package main");
    expect(go).toContain('import (\n\t"fmt"\n\t"io"\n\t"net/http"\n\t"strings"\n\t"time"\n)');
    expect(generateCode(specs.get, "go")).not.toContain('"strings"');
    expect(generateCode(specs.multipart, "go")).toContain("multipart.NewWriter");
    expect(generateCode(spec, "php").startsWith("<?php")).toBe(true);
    expect(generateCode(spec, "csharp")).toContain("HttpMethod.Post");
    expect(generateCode(spec, "kotlin")).toContain("toRequestBody");
    expect(generateCode(spec, "rust")).toContain("reqwest::Method::POST");
    expect(generateCode(spec, "dart")).toContain("http.Request('POST'".replace(/'/g, '"'));
    expect(generateCode(specs.multipart, "kotlin")).toContain("MultipartBody.Builder()");
  });
  it("spring targets use URI.create so { } in URLs is never a template", () => {
    const spec = parseCurl("curl 'https://e.com/a/{id}?x={y}'");
    for (const l of ["spring-restclient", "spring-webclient", "spring-resttemplate"])
      expect(generateCode(spec, l), l).toContain('URI.create("https://e.com/a/{id}?x={y}")');
  });
});

describe("codegen: documents", () => {
  it("postman collection is valid v2.1 JSON with split URL, auth placeholders and bodies", () => {
    const c = postmanCollection(parseCurl(CASES.json)) as { info: { schema: string }; item: { request: Record<string, unknown> }[] };
    expect(c.info.schema).toContain("v2.1.0");
    const r = c.item[0].request as {
      method: string;
      header: { key: string; value: string }[];
      body: { mode: string; raw: string };
      url: { host: string[]; path: string[]; query: { key: string }[]; protocol: string };
    };
    expect(r.method).toBe("POST");
    expect(r.url).toMatchObject({ protocol: "https", host: ["api", "example", "com"], path: ["v1", "users"] });
    expect(r.url.query[0].key).toBe("x");
    expect(r.body.mode).toBe("raw");
    expect(r.header.find((h) => h.key === "Authorization")?.value).toBe("Bearer <TOKEN>");
    const mp = postmanCollection(parseCurl(CASES.multipart)) as {
      item: { request: { body: { mode: string; formdata: { type: string; src?: string }[] } } }[];
    };
    expect(mp.item[0].request.body.formdata.map((f) => f.type)).toEqual(["text", "file"]);
    expect(JSON.parse(generateCode(parseCurl(CASES.form), "postman"))).toHaveProperty("item");
  });
  it("openapi infers parameters, body schema and security", () => {
    const d = openApiDocument(
      parseCurl(
        'curl -X POST \'https://api.example.com/v1/orders?dry=1\' -H \'Authorization: Bearer abc\' -H \'X-Trace: t1\' -H \'Content-Type: application/json\' -d \'{"sku":"A","qty":2,"price":1.5,"ok":true,"items":[{"id":"2020-01-01T00:00:00Z"}],"n":null}\'',
      ),
    ) as Rec;
    expect(d.openapi).toBe("3.0.3");
    expect(d.servers).toEqual([{ url: "https://api.example.com" }]);
    const op = d.paths["/v1/orders"].post;
    expect(op.parameters.map((p: { name: string; in: string }) => `${p.in}:${p.name}`)).toEqual(["query:dry", "header:X-Trace"]);
    const schema = op.requestBody.content["application/json"].schema;
    expect(schema.properties.qty.type).toBe("integer");
    expect(schema.properties.price.type).toBe("number");
    expect(schema.properties.items.items.properties.id.format).toBe("date-time");
    expect(schema.properties.n.nullable).toBe(true);
    expect(op.security).toEqual([{ bearerAuth: [] }]);
    expect(d.components.securitySchemes.bearerAuth).toEqual({ type: "http", scheme: "bearer" });
  });
  it("openapi refuses methods OpenAPI 3.0 cannot describe", () => {
    expect(() => generateCode(parseCurl("curl -X CONNECT https://e.com"), "openapi")).toThrow(/does not support/);
  });
});

describe("round trips curl -> spec -> curl", () => {
  it("keeps method, url, headers and body for every case, in both flag styles", () => {
    for (const cmd of Object.values(CASES)) {
      const a = parseCurl(cmd);
      for (const flags of ["long", "short"] as const) {
        const b = parseCurl(toCurl(a, { flags, multiline: flags === "long" }));
        expect({ m: b.method, u: b.url, h: b.headers, body: b.body, auth: b.auth }).toEqual({
          m: a.method,
          u: a.url,
          h: a.headers,
          body: a.body,
          auth: a.auth,
        });
      }
    }
  });
  it("keeps hostile values byte for byte", () => {
    const rt = HOSTILE.replace(/\r/g, "");
    const a = { ...hostileSpec(), headers: [{ name: "X-Evil", value: rt }], body: { kind: "raw" as const, text: rt } };
    const b = parseCurl(toCurl(a));
    expect(b.headers[0].value).toBe(rt);
    expect(b.body.text).toBe(rt);
  });
  it("http, fetch, axios and postman importers round trip to the same request", async () => {
    const http = await run(
      "http-request-to-curl",
      'POST /v1/orders HTTP/1.1\r\nHost: api.example.com\r\nContent-Type: application/json\r\nContent-Length: 9\r\n\r\n{"a":"b"}',
      { redact: false, multiline: false },
    );
    expect(parseCurl(http.trim()).url).toBe("https://api.example.com/v1/orders");
    const f = parseFetchCall(
      `fetch("https://e.com/x", { method: "PATCH", headers: { "Content-Type": "application/json", "X-A": "1" }, body: JSON.stringify({ a: [1, 2], b: "c" }) })`,
    );
    expect(f).toMatchObject({ method: "PATCH", url: "https://e.com/x" });
    expect(f.body).toEqual({ kind: "json", text: '{"a":[1,2],"b":"c"}' });
    const again = parseCurl(toCurl(f, { multiline: false }));
    expect(again.body.text).toBe(f.body.text);
  });
});

describe("importers (safe literal parser)", () => {
  it("fetch: templates become {{vars}}, concatenation, URLSearchParams and Headers", () => {
    const s = parseFetchCall(
      "await fetch(`https://${host}/a/${id}`, { method: 'POST', headers: new Headers({ Authorization: 'Bearer ' + token, 'X-N': 5 }), body: new URLSearchParams({ a: '1', b: 'x y' }) })",
    );
    expect(s.url).toBe("https://{{host}}/a/{{id}}");
    expect(s.headers).toEqual([
      { name: "Authorization", value: "Bearer {{token}}" },
      { name: "X-N", value: "5" },
      { name: "Content-Type", value: "application/x-www-form-urlencoded;charset=UTF-8" },
    ]);
    expect(s.body).toEqual({ kind: "form", text: "a=1&b=x+y" });
    expect(s.method).toBe("POST");
  });
  it("fetch: defaults to GET, POST when a body is present, comments are skipped", () => {
    expect(parseFetchCall("// hi\nfetch('https://e.com/' /* c */)").method).toBe("GET");
    expect(parseFetchCall("fetch('https://e.com/', { body: '{\"a\":1}' })").method).toBe("POST");
  });
  it("axios: shorthand methods, config form, baseURL, params, auth and timeout", () => {
    const g = parseAxiosCall("axios.get('https://e.com/x', { params: { q: 'a b', n: 2 } })");
    expect(g.url).toBe("https://e.com/x?q=a+b&n=2");
    const p = parseAxiosCall(
      "axios.post('https://e.com/x', { a: 1 }, { headers: { 'X-A': 'b' }, auth: { username: 'u', password: 'p' }, timeout: 2500 })",
    );
    expect(p).toMatchObject({ method: "POST", auth: { type: "basic", user: "u", pass: "p" } });
    expect(p.body).toEqual({ kind: "json", text: '{"a":1}' });
    expect(p.opts.timeoutSec).toBe(3);
    const c = parseAxiosCall(
      "axios({ method: 'put', baseURL: 'https://e.com/', url: '/v2/y', data: 'raw=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })",
    );
    expect(c).toMatchObject({ method: "PUT", url: "https://e.com/v2/y" });
    expect(c.body.kind).toBe("form");
  });
  it("rejects code that is not a plain literal instead of running it", () => {
    for (const bad of [
      "fetch(process.exit(1))",
      "fetch('https://e.com', { headers: { a: require('fs').readFileSync('/etc/passwd') } })",
      "fetch(eval('1'), {})",
      "fetch('https://e.com', { ...evil })",
      "fetch('https://e.com', { body: `${a + b}` })",
      "fetch('https://e.com', { body: (() => 1)() })",
      "fetch(x => x)",
    ])
      expect(() => parseFetchCall(bad), bad).toThrow();
    expect(() => parseAxiosCall("axios.get(constructor.constructor('return 1')())")).toThrow();
  });
  it("survives hostile and huge input", () => {
    expect(() => parseFetchCall("fetch(" + "[".repeat(5000) + "1" + "]".repeat(5000) + ")")).toThrow();
    expect(() => parseFetchCall("fetch('https://e.com/" + "a".repeat(600_000) + "')")).toThrow();
    expect(() => parseFetchCall("fetch('https://e.com/\u0000')")).toThrow();
    const proto = parseFetchCall(
      `fetch('https://e.com', { method: 'POST', body: JSON.stringify({ "__proto__": { "x": 1 }, "constructor": 2 }) })`,
    );
    expect(proto.body.text).toBe('{"__proto__":{"x":1},"constructor":2}');
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
  it("postman: request, item, nested collection, index, auth, urlencoded and formdata", () => {
    const col = {
      item: [
        { name: "F", item: [{ name: "a", request: { method: "GET", url: "https://e.com/a" } }] },
        {
          name: "b",
          request: {
            method: "POST",
            url: { protocol: "https", host: ["e", "com"], path: ["b"], query: [{ key: "q", value: "1" }] },
            header: [
              { key: "X", value: "1" },
              { key: "Off", value: "2", disabled: true },
            ],
            auth: {
              type: "apikey",
              apikey: [
                { key: "key", value: "X-Key" },
                { key: "value", value: "v1" },
                { key: "in", value: "header" },
              ],
            },
            body: {
              mode: "urlencoded",
              urlencoded: [
                { key: "a", value: "x y" },
                { key: "d", value: "1", disabled: true },
              ],
            },
          },
        },
      ],
    };
    const r = parsePostmanRequest(JSON.stringify(col), 1);
    expect(r.total).toBe(2);
    expect(r.spec.url).toBe("https://e.com/b?q=1");
    expect(r.spec.headers).toEqual([
      { name: "X", value: "1" },
      { name: "X-Key", value: "v1" },
    ]);
    expect(r.spec.body).toEqual({ kind: "form", text: "a=x+y" });
    expect(parsePostmanRequest(JSON.stringify(col), 0).spec.url).toBe("https://e.com/a");
    expect(parsePostmanRequest('{"method":"GET","url":"https://e.com"}').spec.method).toBe("GET");
    const fd = parsePostmanRequest(
      JSON.stringify({
        request: {
          method: "POST",
          url: "https://e.com",
          body: {
            mode: "formdata",
            formdata: [
              { key: "f", type: "file", src: "a.png" },
              { key: "t", value: "v", type: "text" },
            ],
          },
        },
      }),
    );
    expect(fd.spec.body.fields).toEqual([
      { name: "f", value: "", file: "a.png" },
      { name: "t", value: "v" },
    ]);
    expect(() => parsePostmanRequest("[1]")).toThrow();
    expect(() => parsePostmanRequest("{}")).toThrow();
    expect(() => parsePostmanRequest("not json")).toThrow();
  });
});

describe("tools", () => {
  it("cURL generator builds, quotes and warns", async () => {
    const t = await run("curl-command-generator", "", {
      method: "POST",
      url: "https://e.com/a b",
      query: "q=it's",
      body: '{"a":"it\'s"}',
      token: "sekret",
      followRedirects: true,
      insecure: true,
      flags: "short",
      multiline: false,
      redact: false,
    });
    expect(t).toContain("curl -L -k -H 'Content-Type: application/json' -H 'Authorization: Bearer sekret' --data-raw");
    expect(t).toContain("-k disables TLS");
    const red = await run("curl-command-generator", "", { url: "https://e.com", token: "sekret" });
    expect(red).not.toContain("sekret");
    expect(red).toContain("<redacted>");
    await expect(run("curl-command-generator", "", {})).rejects.toThrow();
  });
  it("cURL parser reports structure and redacts", async () => {
    const r = JSON.parse(
      await run(
        "curl-command-parser",
        "curl -sSL -X POST 'https://u:p@api.example.com:8443/v1/x?a=1&api_key=SECRET#frag' -H 'Authorization: Bearer SECRET' -u bob:SECRET -d 'k=v' --retry 3 -F x=1",
      ),
    ) as Rec;
    expect(r.method).toBe("POST");
    expect(r.url).toMatchObject({ scheme: "https", host: "api.example.com", port: "8443", path: "/v1/x", fragment: "frag", username: "u" });
    expect(r.queryParams).toEqual([
      { name: "a", value: "1" },
      { name: "api_key", value: "<redacted>" },
    ]);
    expect(JSON.stringify(r)).not.toContain("SECRET");
    expect(JSON.stringify(r)).not.toContain(":p@");
    expect(r.flagsUsed).toEqual(expect.arrayContaining(["-s", "-S", "-L", "-X", "--retry"]));
    expect(r.warnings.join(" ")).toContain("--retry");
    expect(r.body.kind).toBe("multipart");
    const raw = JSON.parse(await run("curl-command-parser", "curl -u bob:SECRET https://e.com", { redact: false })) as Rec;
    expect(raw.auth).toEqual({ type: "basic", user: "bob", password: "SECRET" });
    await expect(run("curl-command-parser", "wget https://e.com")).rejects.toThrow();
  });
  it("cURL formatter is canonical and idempotent", async () => {
    const a = await run("curl-command-formatter", "curl -sSL -X PUT https://e.com/x -H 'B: 2' -H 'A: 1' -d 'k=v'", { sortHeaders: true });
    expect(a.indexOf("A: 1")).toBeLessThan(a.indexOf("B: 2"));
    expect(a).toContain("--request PUT");
    expect(a).toContain(" \\\n");
    const first = a.split("\n\n")[0].trim();
    const b = (await run("curl-command-formatter", first, { sortHeaders: true })).split("\n\n")[0].trim();
    expect(b).toBe(first);
    expect(await run("curl-command-formatter", "curl --retry 3 https://e.com")).toContain("# warning: Option --retry");
  });
  it("cURL validator finds the classic mistakes", async () => {
    const v = async (
      cmd: string,
      o: Record<string, unknown> = {},
    ): Promise<{ valid: boolean; issues: { code: string; level: string }[] }> => JSON.parse(await run("curl-command-validator", cmd, o));
    const codes = (r: { issues: { code: string }[] }): string[] => r.issues.map((i) => i.code);
    expect(codes(await v("curl -X POST https://e.com -H 'Content-Type: application/json' -d '{\"a\":1}'"))).toEqual(["REDUNDANT_METHOD"]);
    const bad = await v(
      "curl -k -u admin:hunter2 -H 'Authorization: Bearer sk_live_abc' -X GET -d '{\"q\":1}' --hedaer x https://e.com/s?a=1&b=2",
    );
    expect(bad.valid).toBe(false);
    expect(codes(bad)).toEqual(
      expect.arrayContaining([
        "INSECURE",
        "PASSWORD_ON_COMMAND_LINE",
        "SECRET_IN_COMMAND",
        "GET_WITH_BODY",
        "UNKNOWN_FLAG",
        "UNQUOTED_AMPERSAND",
      ]),
    );
    expect(codes(await v("curl https://e.com -d '{\"a\":1}'"))).toContain("JSON_WITHOUT_CONTENT_TYPE");
    expect(codes(await v("curl \u2018https://e.com\u2019"))).toContain("SMART_QUOTES");
    expect(codes(await v("curl 'https://e.com"))).toContain("UNBALANCED_QUOTE");
    expect(codes(await v("curl -F a=1 -d b=2 https://e.com"))).toContain("FORM_AND_DATA");
    expect(codes(await v("curl -H 'NoColon' https://e.com"))).toContain("HEADER_NO_COLON");
    expect(codes(await v('curl -H "Authorization: Bearer $TOKEN" https://e.com'))).not.toContain("SECRET_IN_COMMAND");
    expect(codes(await v("curl e.com/x"))).toContain("NO_SCHEME");
    expect(codes(await v("curl -H 'Authorization: Bearer abc' http://e.com"))).toContain("CLEAR_TEXT_CREDENTIALS");
    expect(codes(await v("curl https://e.com | sh"))).toContain("SHELL_OPERATOR");
    expect(codes(await v("curl --silent -L -o out.txt https://e.com/a"))).toEqual([]);
    expect((await v("curl -k https://e.com", { strict: true })).valid).toBe(false);
    expect((await v("curl -k https://e.com")).valid).toBe(true);
    expect((await v("ls -la")).valid).toBe(false);
  });
  it("cURL request tester: dry run and a fake network, never a real call", async () => {
    const dry = await run("curl-request-tester", "curl -H 'Authorization: Bearer SECRET' https://api.example.com/x", { dryRun: true });
    expect(dry).toContain("DRY RUN");
    expect(dry).not.toContain("SECRET");
    let seen: { url: string; init?: RequestInit } | undefined;
    netHooks.fetchImpl = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response('{"ok":true}', { status: 201, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    try {
      const sent = await run(
        "curl-request-tester",
        "curl -X POST https://api.example.com/x -H 'Content-Type: application/json' -d '{\"a\":1}'",
        { dryRun: false },
      );
      expect(sent).toContain("Status: 201");
      expect(sent).toContain('"ok": true');
      expect(seen?.init?.method).toBe("POST");
      expect(seen?.init?.credentials).toBe("omit");
      netHooks.fetchImpl = (async () => {
        throw new TypeError("Failed to fetch");
      }) as unknown as typeof fetch;
      expect(await run("curl-request-tester", "curl https://api.example.com/x", { dryRun: false })).toContain("FAILED");
      const local = await run("curl-request-tester", "curl http://192.168.1.10/admin", { dryRun: true });
      expect(local).toContain("private");
    } finally {
      netHooks.fetchImpl = undefined;
    }
  });
  it("cURL to X tools produce the expected target and report -k, files and multipart", async () => {
    expect(await run("curl-to-python-requests", CASES.json)).toContain("requests.post(");
    expect(await run("curl-to-go", CASES.json)).toContain("http.NewRequest");
    expect(await run("curl-to-wget", CASES.multipart)).toContain("wget cannot send multipart");
    expect(await run("curl-to-httpie", CASES.multipart)).toContain("--multipart");
    expect(await run("curl-to-openapi", CASES.json, { format: "yaml" })).toContain("openapi: 3.0.3");
    expect(JSON.parse(await run("curl-to-postman", CASES.json)).item).toHaveLength(1);
    await expect(run("curl-to-java", "echo hi")).rejects.toThrow();
  });
  it("X to cURL tools redact by default and convert the documented formats", async () => {
    const f = await run(
      "fetch-request-to-curl",
      "fetch('https://e.com/a', { method: 'DELETE', headers: { Authorization: 'Bearer SECRET' } })",
    );
    expect(f).not.toContain("SECRET");
    expect(f).toContain("--request DELETE");
    const a = await run("axios-request-to-curl", "axios.post('https://e.com/a', { x: 1 })", {
      redact: false,
      multiline: false,
      flags: "short",
    });
    expect(a.trim()).toBe(`curl -L -H 'Content-Type: application/json' --data-raw '{"x":1}' https://e.com/a`);
    const p = await run("postman-request-to-curl", JSON.stringify({ method: "GET", url: "https://e.com/p" }), { multiline: false });
    expect(p.trim()).toBe("curl https://e.com/p");
    await expect(run("http-request-to-curl", "HTTP/1.1 200 OK\n\nbody")).rejects.toThrow();
    await expect(run("fetch-request-to-curl", "no call here")).rejects.toThrow();
  });
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));
