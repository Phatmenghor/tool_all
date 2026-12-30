import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { TextOut } from "../../shared/report";
import { CODEGEN_TOOLS } from "../tools/codegen-tools";
import {
  bundle,
  camel,
  checkBaseUrl,
  checkPackage,
  checkPath,
  ident,
  lit,
  parseApiDescription,
  pascal,
  snake,
  words,
  type LitLang,
} from "../core/endpoints";
import { expectToolsComplete, runSample } from "./helpers";

const manifest = JSON.parse(readFileSync(path.resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8")) as {
  tools: { slug: string; groupSlug: string }[];
};
const SLUGS = manifest.tools.filter((t) => t.groupSlug === "api-code-generators").map((t) => t.slug);

const defaults = (slug: string): Record<string, unknown> =>
  Object.fromEntries(CODEGEN_TOOLS[slug].options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
async function gen(slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> {
  const r = await CODEGEN_TOOLS[slug].run({ text: input, options: { ...defaults(slug), ...options } });
  return (r as TextOut).text;
}
function split(text: string): Map<string, string> {
  const files = new Map<string, string>();
  // a shebang, <?php or XML declaration stays above the header and belongs to the file under it
  const parts = text.split(/^(?:(#![^\n]*|<\?php|<\?xml[^\n]*\?>)\n)?(?:\/\/|#|<!--) File: (\S+?)(?: -->)?\n/m);
  for (let i = 1; i < parts.length; i += 3) files.set(parts[i + 1], (parts[i] ? `${parts[i]}\n` : "") + parts[i + 2]);
  return files;
}
const has = (cmd: string, args: string[] = ["--version"]): boolean => {
  const r = spawnSync(cmd, args, { stdio: "ignore", timeout: 20000 });
  return !r.error && (r.status === 0 || (cmd === "gofmt" && r.status === 2));
};
/* Run the candidate: on Windows `python3` can be the Microsoft Store stub, which starts but is not an interpreter. */
const PYTHON = ["python3", "python"].find((cmd) => {
  const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() === "3";
});
const TOOLCHAIN = {
  node: has("node"),
  python: PYTHON !== undefined,
  ruby: has("ruby"),
  swift: has("swiftc"),
  dart: has("dart"),
  bash: has("bash"),
  php: has("php"),
  go: has("gofmt", ["-h"]),
  javac: has("javac", ["-version"]),
};

/** Writes the files to a temp dir and syntax-checks everything a local toolchain can check. Returns a list of problems. */
function syntaxProblems(slug: string, text: string): string[] {
  const dir = mkdtempSync(path.join(tmpdir(), "cg-"));
  const problems: string[] = [];
  try {
    for (const [file, content] of split(text)) {
      expect(file.includes("..") || path.isAbsolute(file), `${slug} unsafe path ${file}`).toBe(false);
      const full = path.join(dir, file);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, content);
      const run = (cmd: string, args: string[]): void => {
        const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 90000, cwd: dir });
        if (r.status !== 0) problems.push(`${slug} ${file}: ${cmd} ${(r.stderr || r.stdout || String(r.error)).slice(0, 400)}`);
      };
      if (/\.(js)$/.test(file) && TOOLCHAIN.node) {
        const m = full.replace(/\.js$/, ".mjs");
        writeFileSync(m, content);
        run("node", ["--check", m]);
      } else if (/\.ts$/.test(file)) {
        const out = ts.transpileModule(content, {
          reportDiagnostics: true,
          compilerOptions: { target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
        });
        for (const d of out.diagnostics ?? []) problems.push(`${slug} ${file}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
      } else if (file.endsWith(".py") && TOOLCHAIN.python) run(PYTHON!, ["-I", "-m", "py_compile", full]);
      else if (file.endsWith(".rb") && TOOLCHAIN.ruby) run("ruby", ["-c", full]);
      else if (file.endsWith(".swift") && TOOLCHAIN.swift) run("swiftc", ["-parse", full]);
      else if (file.endsWith(".dart") && TOOLCHAIN.dart) run("dart", ["format", "--output=none", full]);
      else if (file.endsWith(".sh") && TOOLCHAIN.bash) run("bash", ["-n", full]);
      else if (file.endsWith(".php") && TOOLCHAIN.php) run("php", ["-l", full]);
      else if (file.endsWith(".go") && TOOLCHAIN.go) run("gofmt", ["-e", full]);
      else if (slug === "java-api-client-generator" && file.endsWith(".java") && TOOLCHAIN.javac)
        run("javac", ["-d", path.join(dir, "out"), full]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return problems;
}

const LIST = `GET /users?page:int&limit
GET /users/{id:int}
POST /users
{"name":"Ada","age":36,"tags":["a"]}
=> 201 {"id":1,"name":"Ada","age":36}
DELETE /users/{id:int}`;

describe("api-code-generators: contract", () => {
  it("all 36 slugs exist with complete bilingual metadata and runnable samples", async () => {
    expect(SLUGS).toHaveLength(36);
    await expectToolsComplete(CODEGEN_TOOLS, SLUGS);
  });
  it("every tool is sensitive, never a network tool and emits // File: separated bundles", async () => {
    for (const slug of SLUGS) {
      const t = CODEGEN_TOOLS[slug];
      expect(t.sensitive, slug).toBe(true);
      expect(t.kind, slug).toBe("generator");
      for (const s of t.samples) {
        const { text } = await runSample(t, s);
        expect(split(text).size, slug).toBeGreaterThan(0);
        expect(text, slug).toMatch(/^(?:(?:#![^\n]*|<\?php|<\?xml[^\n]*\?>)\n)?(?:\/\/|#|<!--) File: [A-Za-z0-9_./-]+/);
        expect(text, slug).not.toMatch(/Bearer [A-Za-z0-9]{12,}/);
      }
    }
  });
});

describe("file headers never break the generated file", () => {
  const file = (path: string, content: string) => bundle([{ path, content }]);
  it("uses the comment syntax of the language", () => {
    expect(file("a.py", "x = 1")).toBe("# File: a.py\nx = 1\n");
    expect(file("a.ps1", "$a = 1")).toBe("# File: a.ps1\n$a = 1\n");
    expect(file("pom.xml", "<project/>")).toBe("<!-- File: pom.xml -->\n<project/>\n");
    expect(file("a.ts", "let a;")).toBe("// File: a.ts\nlet a;\n");
  });
  it("keeps a shebang, <?php and the XML declaration first", () => {
    expect(file("run.sh", "#!/usr/bin/env bash\nset -e")).toBe("#!/usr/bin/env bash\n# File: run.sh\nset -e\n");
    expect(file("Client.php", "<?php\necho 1;")).toBe("<?php\n// File: Client.php\necho 1;\n");
    expect(file("pom.xml", '<?xml version="1.0"?>\n<project/>')).toBe('<?xml version="1.0"?>\n<!-- File: pom.xml -->\n<project/>\n');
  });
});

describe("naming and escaping helpers", () => {
  it("splits words and builds identifiers", () => {
    expect(words("getUserByID_v2")).toEqual(["get", "user", "by", "id", "v2"]);
    expect(camel("user-profile name")).toBe("userProfileName");
    expect(pascal("order_items")).toBe("OrderItems");
    expect(snake("HTTPServer")).toBe("http_server");
  });
  it("sanitizes hostile identifiers", () => {
    expect(ident("a;b", "camel")).toBe("aB");
    expect(ident("../etc/passwd", "camel")).toBe("etcPasswd");
    expect(ident("class", "camel")).toBe("class_");
    expect(ident("1st", "camel")).toBe("n1st");
    expect(ident("名前", "camel", "field")).toBe("field");
    expect(ident('x"); drop', "snake")).toBe("x_drop");
    expect(ident("body", "camel", "p", true)).toBe("body_");
    expect(ident("Object", "pascal")).toBe("ObjectModel");
  });
  const LANGS: LitLang[] = ["java", "js", "py", "cs", "go", "kt", "rust", "swift", "dart", "php", "ruby", "ps", "sh"];
  it("escapes quotes, backslashes, newlines and interpolation in every language", () => {
    const evil = "a\"b\\c\n$x${y}`z'q";
    for (const l of LANGS) {
      const s = lit(evil, l);
      expect(s, l).not.toContain("\n");
    }
    expect(lit(evil, "js")).toBe('"a\\"b\\\\c\\n$x${y}`z\'q"');
    expect(lit(evil, "kt")).toBe('"a\\"b\\\\c\\n\\$x\\${y}`z\'q"');
    expect(lit(evil, "dart")).toContain("\\$x");
    expect(lit("it's", "sh")).toBe("'it'\\''s'");
    expect(lit("it's \u2019", "ps")).toBe("'it''s \u2019\u2019'");
    expect(lit("it's", "php")).toBe("'it\\'s'");
  });
  it("strips control characters, NUL and lone surrogates", () => {
    const s = lit("a\u0000b\u0007c\ud800d\u2028e", "js");
    expect(s).toBe('"a b c\ufffdd e"');
  });
  it("validates paths, base URLs and packages", () => {
    expect(checkPath("users/{id}")).toBe("/users/{id}");
    for (const bad of ["/a/../b", "/a b", "/a'b", '/a"b', "/a\\b", "/名前", "/a<b>", "/a`b`", "/a$b"])
      expect(() => checkPath(bad), bad).toThrow();
    expect(checkBaseUrl("https://api.example.com/")).toBe("https://api.example.com");
    for (const bad of ["javascript:alert(1)", "ftp://x", "https://u:p@x.com", "https://x.com/a b", "nope", 'https://x.com/"'])
      expect(() => checkBaseUrl(bad), bad).toThrow();
    expect(checkPackage("com.shop.api", "x")).toBe("com.shop.api");
    for (const bad of ["a b", "com..x", "1abc", "a;b", "com.class.x", 'a"b']) expect(() => checkPackage(bad, "x"), bad).toThrow();
  });
});

describe("input parsing", () => {
  it("parses an endpoint list with types, bodies and responses", () => {
    const m = parseApiDescription(LIST, "https://api.example.com");
    expect(m.endpoints.map((e) => e.name)).toEqual(["listUsers", "getUser", "createUser", "deleteUser"]);
    const list = m.endpoints[0];
    expect(list.params.map((p) => [p.name, p.in, p.type])).toEqual([
      ["page", "query", "integer"],
      ["limit", "query", "string"],
    ]);
    expect(m.endpoints[1].params[0]).toMatchObject({ name: "id", in: "path", type: "integer", required: true });
    expect(m.endpoints[2].body?.fields.map((f) => f.name)).toEqual(["name", "age", "tags"]);
    expect(m.endpoints[2].status).toBe(201);
    expect(m.endpoints[3].status).toBe(204);
  });
  it("parses OpenAPI 3 (YAML), JSON and Swagger 2 with $ref resolution", async () => {
    const yaml = (await runSample(CODEGEN_TOOLS["java-api-client-generator"], CODEGEN_TOOLS["java-api-client-generator"].samples[1])).text;
    expect(yaml).toContain("https://api.shop.example/v2");
    expect(yaml.match(/public String \w+\(/g)?.length).toBe(4);
    expect(yaml).toContain("listOrders(String status, Long limit)");
    expect(yaml).toContain("getOrder(Long orderId, String xRequestId)");
    const swagger = JSON.stringify({
      swagger: "2.0",
      host: "api.old.example",
      basePath: "/v1",
      schemes: ["https"],
      paths: {
        "/pets/{id}": {
          put: {
            operationId: "putPet",
            parameters: [
              { name: "id", in: "path", type: "integer", required: true },
              { name: "body", in: "body", schema: { $ref: "#/definitions/Pet" } },
            ],
            responses: { 200: { schema: { $ref: "#/definitions/Pet" } } },
          },
        },
      },
      definitions: { Pet: { type: "object", required: ["name"], properties: { name: { type: "string" }, age: { type: "integer" } } } },
    });
    const m = parseApiDescription(swagger, "https://x.example");
    expect(m.baseUrl).toBe("https://api.old.example/v1");
    expect(m.endpoints[0].body?.fields).toMatchObject([
      { name: "name", required: true },
      { name: "age", type: "integer", required: false },
    ]);
    expect(m.endpoints[0].params[0].type).toBe("integer");
  });
  it("rejects bad input with clear errors", async () => {
    const t = "java-api-client-generator";
    await expect(gen(t, "")).rejects.toThrow();
    await expect(gen(t, "hello world")).rejects.toThrow();
    await expect(gen(t, "GET /a/../b")).rejects.toThrow();
    await expect(gen(t, "POST /a\n{bad json}")).rejects.toThrow(/valid JSON/);
    await expect(gen(t, "{}")).rejects.toThrow();
    await expect(gen(t, "GET /x", { baseUrl: "https://user:pw@x.example" })).rejects.toThrow();
    await expect(gen(t, "GET /x", { package: "a b" })).rejects.toThrow();
    await expect(gen(t, "GET /x\0")).rejects.toThrow();
    await expect(gen(t, "GET /x " + "a".repeat(2_100_000))).rejects.toThrow();
    const many = Array.from({ length: 400 }, (_, i) => `GET /r${i}`).join("\n");
    await expect(gen(t, many)).rejects.toThrow();
  });
  it("survives deep nesting and prototype-pollution keys", async () => {
    const deep = "[".repeat(5000) + "]".repeat(5000);
    await expect(gen("express-api-generator", `POST /x\n${deep}`)).rejects.toThrow();
    const out = await gen(
      "typescript-api-client-generator",
      '{"openapi":"3.0.0","paths":{"/a":{"post":{"requestBody":{"content":{"application/json":{"example":{"__proto__":{"polluted":true},"constructor":1}}}}}}}}',
    );
    expect(out).toContain("__proto__");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it("deduplicates colliding operation names", () => {
    const m = parseApiDescription("GET /users\nGET /users/\nGET /Users", "https://x.example");
    expect(new Set(m.endpoints.map((e) => e.name)).size).toBe(3);
  });
});

describe("structure per generator", () => {
  const cases: [string, string[]][] = [
    ["java-api-client-generator", ["HttpClient", "class UserClient", "public String getUser(Long id)", "URLEncoder"]],
    [
      "spring-boot-rest-api-generator",
      ["spring-boot-starter-parent", "@SpringBootApplication", "@RestController", "@GetMapping", "record CreateUserRequest", "@Valid"],
    ],
    ["spring-boot-crud-api-generator", ["ConcurrentHashMap", "@PutMapping", "ResponseStatusException", "record UserRequest", "NOT_FOUND"]],
    ["spring-boot-controller-generator", ["@RestController", "@PathVariable", "@DeleteMapping", "ResponseEntity.noContent()"]],
    ["spring-boot-dto-generator", ["public record", "@JsonProperty", "@NotBlank"]],
    ["spring-restclient-generator", ["RestClient", "uriBuilder".slice(0, 0) + "uri.path", ".retrieve()", "JsonNode"]],
    ["spring-webclient-generator", ["WebClient", "Mono<JsonNode>", "bodyToMono"]],
    ["spring-resttemplate-generator", ["RestTemplate", "UriComponentsBuilder", "HttpEntity"]],
    ["spring-openfeign-client-generator", ["@FeignClient", "@PathVariable", "interface UserClient"]],
    ["javascript-fetch-api-generator", ["await this.fetchImpl", "encodeURIComponent", "AbortSignal.timeout", "class ApiError"]],
    ["axios-api-client-generator", ['import axios from "axios"', "axios.create", "maxContentLength"]],
    ["typescript-api-client-generator", ["export interface CreateUserRequest", "Promise<", "private async request<T>"]],
    ["nodejs-api-client-generator", ["node:https", "MAX_RESPONSE_BYTES", "req.destroy"]],
    ["express-api-generator", ["express.json({ limit", 'router.get("/users/:id"', "x-powered-by", "Object.hasOwn"]],
    ["nestjs-api-generator", ["@Controller()", "@Get(", "@Param(", "@Body()", "class-validator", "IsString"]],
    ["nextjs-api-route-generator", ["app/api/users/[id]/route.ts", "export async function GET", "await params"]],
    ["nextjs-api-client-generator", ['import "server-only"', "revalidate", "export async function getUser"]],
    ["python-requests-api-generator", ["requests.Session", "def get_user(self, id: int", "quote(str(id)", "class ApiError"]],
    ["python-httpx-api-generator", ["httpx.AsyncClient", "class AsyncUserClient", "await self._request", "follow_redirects=False"]],
    ["fastapi-endpoint-generator", ["FastAPI(", "class CreateUserRequest(BaseModel)", '@app.get("/users/{id}"', "status_code=201"]],
    ["flask-api-generator", ["Flask(__name__)", "<int:id>", "request.get_json(silent=True)", "MAX_CONTENT_LENGTH"]],
    ["django-rest-api-generator", ["APIView", "serializers.CharField", "urlpatterns", "path("]],
    [
      "csharp-api-client-generator",
      ["HttpClient", "public async Task<JsonElement?> GetUserAsync(long id", "Uri.EscapeDataString", "class ApiException"],
    ],
    ["asp-net-core-api-generator", ["[ApiController]", '[HttpGet("/users/{id:long}")]', "record CreateUserRequest", "MapControllers"]],
    ["php-api-client-generator", ["declare(strict_types=1)", "CURLOPT_PROTOCOLS", "rawurlencode", "final class UserClient"]],
    ["laravel-api-generator", ["Route::get(", "$request->validate", "UserController::class"]],
    [
      "go-api-client-generator",
      ["func (c *Client) GetUser(ctx context.Context, id int64", "url.PathEscape", "ErrUseLastResponse", "LimitReader"],
    ],
    ["go-rest-api-generator", ['mux.HandleFunc("GET /users/{id}"', "r.PathValue", "http.MaxBytesReader", "type CreateUserRequest struct"]],
    ["kotlin-api-client-generator", ["class UserClient", "HttpRequest.newBuilder", "fun getUser(id: Long"]],
    ["rust-api-client-generator", ["reqwest::blocking", "pub fn get_user(&self, id: i64", "urlencoding::encode", "enum ApiError"]],
    ["ruby-api-client-generator", ["Net::HTTP", "def get_user(id", "class ApiError < StandardError", "URI.encode_www_form_component"]],
    ["swift-api-client-generator", ["URLSession", "public func getUser(id: Int", "async throws -> Data", "struct ApiError"]],
    [
      "dart-api-client-generator",
      ["package:http/http.dart", "Future<dynamic> getUser(int id", "Uri.encodeComponent", "class ApiException"],
    ],
    [
      "flutter-api-service-generator",
      ["factory CreateUserRequest.fromJson", "toJson()", "fromEnvironment", "Future<CreateUserRequest>".slice(0, 0) + "class UserClient"],
    ],
    ["powershell-api-request-generator", ["Invoke-RestMethod", "Set-StrictMode", "[Uri]::EscapeDataString", "MaximumRedirection = 0"]],
    ["shell-api-request-generator", ["#!/usr/bin/env bash", "set -euo pipefail", "urlenc()", "--max-time 30", "api_get_user()"]],
  ];
  it("covers every slug exactly once", () => expect(cases.map((c) => c[0]).sort()).toEqual([...SLUGS].sort()));
  for (const [slug, needles] of cases) {
    it(slug, async () => {
      const text = await gen(slug, LIST, slug === "flutter-api-service-generator" ? { auth: "bearer" } : {});
      for (const n of needles) expect(text, `${slug} should contain ${n}`).toContain(n);
      expect(split(text).size).toBeGreaterThan(0);
    });
  }
});

describe("authentication placeholders", () => {
  const ALL = SLUGS.filter((s) => s !== "spring-boot-dto-generator");
  it("bearer, api-key and basic use environment variables and never embed a secret", async () => {
    for (const slug of ALL) {
      const bearer = await gen(slug, LIST, { auth: "bearer" });
      const key = await gen(slug, LIST, { auth: "api-key", apiKeyHeader: "X-Shop-Key" });
      const basic = await gen(slug, LIST, { auth: "basic" });
      const none = await gen(slug, LIST, { auth: "none" });
      expect(bearer, slug).toContain("API_TOKEN");
      expect(key, slug).toContain("API_KEY");
      expect(key.toLowerCase(), slug).toContain("x-shop-key");
      expect(basic, slug).toContain("API_USER");
      expect(none, slug).not.toContain("API_TOKEN");
    }
  });
});

describe("syntax checks with the available toolchains", () => {
  it("reports which toolchains are present and the checker really detects broken code", () => {
    expect(typeof TOOLCHAIN.node).toBe("boolean");
    if (TOOLCHAIN.python) expect(syntaxProblems("x", "// File: a.py\ndef (:\n")).not.toEqual([]);
    if (TOOLCHAIN.node) expect(syntaxProblems("x", "// File: a.js\nconst = ;\n")).not.toEqual([]);
    expect(syntaxProblems("x", "// File: a.ts\nclass { ;\n")).not.toEqual([]);
    if (TOOLCHAIN.bash) expect(syntaxProblems("x", "// File: a.sh\nif then\n")).not.toEqual([]);
    if (TOOLCHAIN.swift) expect(syntaxProblems("x", "// File: a.swift\nfunc (\n")).not.toEqual([]);
    if (TOOLCHAIN.dart) expect(syntaxProblems("x", "// File: a.dart\nclass {\n")).not.toEqual([]);
    if (TOOLCHAIN.ruby) expect(syntaxProblems("x", "// File: a.rb\ndef (\n")).not.toEqual([]);
    console.log("toolchains", JSON.stringify(TOOLCHAIN));
  });
  for (const slug of SLUGS) {
    it(`${slug}: both samples and all auth styles are syntactically valid`, async () => {
      const t = CODEGEN_TOOLS[slug];
      const problems: string[] = [];
      for (const s of t.samples) problems.push(...syntaxProblems(slug, (await runSample(t, s)).text));
      for (const auth of ["bearer", "api-key", "basic"]) problems.push(...syntaxProblems(slug, await gen(slug, LIST, { auth })));
      expect(problems).toEqual([]);
    }, 240000);
  }
});

describe("hostile names never become code", () => {
  const HOSTILE = JSON.stringify({
    openapi: "3.0.0",
    info: { title: 'Evil */ "; rm -rf / #', version: "1" },
    paths: {
      "/items/{id}": {
        get: {
          operationId: 'list"; process.exit(1); //',
          summary: "*/ evil() /*\n#{system('id')} ${jndi} `id` <!-- -->",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
            { name: "a\"b'c$d\\e", in: "query", schema: { type: "string" } },
            { name: "X-Evil\r\nInjected: 1", in: "header", schema: { type: "string" } },
            { name: "__proto__", in: "query", schema: { type: "string" } },
            { name: "名前", in: "query", schema: { type: "string" } },
            { name: "class", in: "query", schema: { type: "string" } },
          ],
          responses: { 200: { content: { "application/json": { example: { 'na"me': "${x}`\\", $ref: "</script>", __proto__x: 1 } } } } },
        },
        post: {
          operationId: "a;b",
          requestBody: { content: { "application/json": { example: { 'na"me': "v", "weird-key": 1, class: true, "1x": "y", "a b": 2 } } } },
          responses: { 201: { description: "x" } },
        },
      },
    },
  });
  for (const slug of SLUGS) {
    it(`${slug} neutralizes hostile operation, parameter and property names`, async () => {
      const text = await gen(slug, HOSTILE);
      expect(text).not.toMatch(/process\.exit\(1\)\s*;?\s*\/\//);
      expect(text).not.toContain("a;b(");
      expect(text).not.toContain("X-Evil\r");
      expect(text.includes("\r")).toBe(false);
      expect(syntaxProblems(slug, text)).toEqual([]);
    }, 240000);
  }
  it("renames reserved parameter names consistently", async () => {
    const out = await gen("javascript-fetch-api-generator", HOSTILE);
    expect(out).toContain("class_");
  });
});

describe("generated server behaviour", () => {
  it("express guard rejects without a configured secret (code path present, constant time)", async () => {
    const out = await gen("express-api-generator", LIST, { auth: "bearer" });
    expect(out).toContain("timingSafeEqual");
    expect(out).toContain("if (!expected ||");
  });
  it("server generators refuse route literals that routers would interpret", async () => {
    for (const slug of [
      "express-api-generator",
      "nestjs-api-generator",
      "flask-api-generator",
      "laravel-api-generator",
      "go-rest-api-generator",
      "nextjs-api-route-generator",
      "django-rest-api-generator",
    ]) {
      await expect(gen(slug, "GET /a:b/(c)*"), slug).rejects.toThrow();
    }
  });
  it("ASP.NET DTO records put the property: target once per attribute list (a repeated target does not compile)", async () => {
    const text = await gen("asp-net-core-api-generator", LIST);
    expect(text).toContain("[property: Required, JsonPropertyName(");
    expect(text).not.toMatch(/property: [^\]]*property:/);
  });
  it("errors are bilingual-aware ClientToolErrors", async () => {
    await expect(gen("go-api-client-generator", "GET /a'b")).rejects.toMatchObject({ code: "INVALID_PATH" });
  });
});
