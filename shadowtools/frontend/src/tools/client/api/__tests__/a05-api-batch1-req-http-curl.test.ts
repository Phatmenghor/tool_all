import { afterEach, describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { netHooks } from "../core/net-tool";

const CAT = "api-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

function mockFetch(status: number, body: string, headers: Record<string, string> = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  netHooks.fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, init });
    return new Response(status === 204 ? null : body, { status, headers });
  }) as typeof fetch;
  return calls;
}

afterEach(() => {
  netHooks.fetchImpl = undefined;
});

describe("A05 api-tools known-answer tests (batch 1: request-testing gaps, http gaps & cURL)", () => {
  // ---------------------------------------------------------------------------
  // Request-testing gaps (4)
  // ---------------------------------------------------------------------------
  kat(CAT, "put-request-tester", "Sends PUT with JSON body & If-Match header and reports ETag", async () => {
    const calls = mockFetch(200, '{"id":7,"name":"Ada"}', { "content-type": "application/json", etag: '"v4"' });
    const out = await runText("put-request-tester", {
      url: "https://api.example.com/v1/users/7",
      headers: 'If-Match: "v3"',
      body: '{"name":"Ada"}',
      dryRun: false,
      redact: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].init?.method).toBe("PUT");
    expect(out).toContain("Status: 200");
    expect(out).toContain('etag: "v4"');
    expect(out).toContain("PUT is idempotent");
  });

  kat(CAT, "patch-request-tester", "Sends PATCH JSON Patch array and warns when Content-Type is not json-patch+json", async () => {
    const calls = mockFetch(200, '{"email":"x@example.com"}', { "content-type": "application/json", etag: '"v5"' });
    const out = await runText("patch-request-tester", {
      url: "https://api.example.com/v1/users/7",
      body: '[{"op":"replace","path":"/email","value":"x@example.com"}]',
      dryRun: false,
      redact: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].init?.method).toBe("PATCH");
    expect(out).toContain("application/json-patch+json");
    expect(out).toContain("Status: 200");
  });

  kat(CAT, "delete-request-tester", "Sends DELETE and identifies RFC 9110 204 No Content success", async () => {
    const calls = mockFetch(204, "");
    const out = await runText("delete-request-tester", {
      url: "https://api.example.com/v1/users/7",
      dryRun: false,
      redact: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].init?.method).toBe("DELETE");
    expect(out).toContain("Status: 204");
    expect(out).toContain("204 No Content: the usual successful delete.");
  });

  kat(CAT, "head-request-tester", "Sends HEAD without body and reports Content-Length/ETag metadata", async () => {
    const calls = mockFetch(200, "", {
      "content-length": "4096",
      "content-type": "application/pdf",
      etag: '"pdf-1"',
      "accept-ranges": "bytes",
    });
    const out = await runText("head-request-tester", {
      url: "https://cdn.example.com/files/report.pdf",
      dryRun: false,
      redact: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].init?.method).toBe("HEAD");
    expect(out).toContain("content-length: 4096");
    expect(out).toContain('etag: "pdf-1"');
    expect(out).toContain("accept-ranges: bytes");
  });

  // ---------------------------------------------------------------------------
  // HTTP gaps (3)
  // ---------------------------------------------------------------------------
  kat(
    CAT,
    "http-conditional-request-builder",
    "RFC 9110 §13.2.2 conditional evaluation (304 on GET If-None-Match & 412 on PUT If-Match)",
    async () => {
      const notMod = await runText("http-conditional-request-builder", {
        url: "https://api.example.com/items/7",
        method: "GET",
        ifNoneMatch: '"v1"',
        serverExists: true,
        serverEtag: '"v1"',
        serverLastModified: "2024-01-01T00:00:00Z",
      });
      expect(notMod).toContain('If-None-Match: "v1"');
      expect(notMod).toContain("304");

      const precondFail = await runText("http-conditional-request-builder", {
        url: "https://api.example.com/items/7",
        method: "PUT",
        ifMatch: '"v0"',
        ifNoneMatch: "",
        serverExists: true,
        serverEtag: '"v2"',
        serverLastModified: "2024-01-01T00:00:00Z",
      });
      expect(precondFail).toContain("412");
    },
  );

  kat(
    CAT,
    "http-range-request-builder",
    "RFC 9110 §14 byte ranges (206 Partial Content, 416 Range Not Satisfiable & Content-Range validation)",
    async () => {
      const partial = await runText(
        "http-range-request-builder",
        { url: "https://cdn.example.com/video.mp4", size: 1000, ifRange: '"abc"' },
        "bytes=0-99",
      );
      expect(partial).toContain("Status: 206 Partial Content");
      expect(partial).toContain("Content-Range: bytes 0-99/1000");
      expect(partial).toContain("Bytes returned: 100 of 1000");

      const oob = await runText("http-range-request-builder", { url: "https://cdn.example.com/video.mp4", size: 1000 }, "bytes=2000-2500");
      expect(oob).toContain("Status: 416 Range Not Satisfiable");
      expect(oob).toContain("Content-Range: bytes */1000");

      const cr = await runText("http-range-request-builder", {}, "bytes 0-99/1000");
      expect(cr).toContain("Bytes 0-99 (100 bytes)");
      expect(cr).toContain("Valid.");
    },
  );

  kat(CAT, "http-version-inspector", "Detects negotiated HTTP/2 status line and advertised HTTP/3 via RFC 7838 Alt-Svc", async () => {
    const out = await runText(
      "http-version-inspector",
      { dryRun: true },
      'HTTP/2 200\ncontent-type: text/html\nalt-svc: h3=":443"; ma=86400\nvia: 1.1 google',
    );
    expect(out).toContain("negotiated");
    expect(out).toContain("advertised");
    expect(out).toContain("HTTP/3 is advertised through Alt-Svc");
  });

  // ---------------------------------------------------------------------------
  // cURL core tools (5)
  // ---------------------------------------------------------------------------
  kat(
    CAT,
    "curl-command-generator",
    "Builds canonical multi-line cURL with query encoding, JSON Content-Type & secret redaction",
    async () => {
      const out = await runText("curl-command-generator", {
        method: "POST",
        url: "https://api.example.com/v1/orders",
        query: "dry=1",
        body: '{"sku":"A-100","qty":2}',
        token: "sk_live_secret123",
        flags: "short",
        followRedirects: true,
        compressed: true,
        timeoutSec: 30,
        multiline: true,
        redact: true,
      });
      // curl(1) -X: "Normally you don't need this option"; a --data-raw body already makes the request a POST.
      expect(out).toContain('--data-raw \'{"sku":"A-100","qty":2}\'');
      expect(out).not.toMatch(/(-X|--request|--get|-G)\b/);
      expect(out).toContain("https://api.example.com/v1/orders?dry=1");
      expect(out).toContain("Content-Type: application/json");
      expect(out).toContain("-L");
      expect(out).toContain("--compressed");
      expect(out).toContain("-m 30");
      expect(out).not.toContain("sk_live_secret123");
      expect(out).toContain("<redacted>");
    },
  );

  kat(CAT, "curl-command-parser", "Parses clustered flags, query params, JSON body & redacts secret query/headers", async () => {
    const raw = await runText(
      "curl-command-parser",
      { redact: true },
      `curl -sSL -X POST 'https://api.example.com/v1/login?api_key=abc123&page=2' -H 'Authorization: Bearer sk_live_demo' -H 'Content-Type: application/json' -d '{"user":"ada"}' --max-time 15`,
    );
    const r = JSON.parse(raw) as Record<string, unknown>;
    expect(r.method).toBe("POST");
    expect(r.queryParams).toEqual([
      { name: "api_key", value: "<redacted>" },
      { name: "page", value: "2" },
    ]);
    expect(r.headers).toEqual([
      { name: "Authorization", value: "<redacted>" },
      { name: "Content-Type", value: "application/json" },
    ]);
    expect(r.flagsUsed).toEqual(expect.arrayContaining(["-s", "-S", "-L", "-X", "-H", "-d", "--max-time"]));
    expect((r.body as { kind: string; preview: string }).kind).toBe("json");
  });

  kat(CAT, "curl-command-formatter", "Reformats cURL with sorted headers, short flags & optional redaction", async () => {
    const out = await runText(
      "curl-command-formatter",
      { flags: "short", multiline: true, sortHeaders: true, redact: true },
      "curl -X POST https://api.example.com/v1/items -H 'X-Trace: 1' -H 'Authorization: Bearer demo-token' -H 'Accept: application/json' -d '{\"a\":1}'",
    );
    expect(out.indexOf("Accept: application/json")).toBeLessThan(out.indexOf("Authorization:"));
    expect(out.indexOf("Authorization:")).toBeLessThan(out.indexOf("X-Trace: 1"));
    expect(out).not.toContain("demo-token");
  });

  kat(CAT, "curl-command-validator", "Detects unknown flag, unquoted &, GET with body, -k & plaintext secrets", async () => {
    const raw = await runText(
      "curl-command-validator",
      { strict: true },
      "curl -k -u admin:hunter2 -X GET -d '{\"q\":1}' --header-x 1 https://api.example.com/v1/search?a=1&b=2",
    );
    const r = JSON.parse(raw) as { valid: boolean; issues: { code: string }[] };
    expect(r.valid).toBe(false);
    const codes = r.issues.map((i) => i.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "UNKNOWN_FLAG",
        "UNQUOTED_AMPERSAND",
        "INSECURE",
        "PASSWORD_ON_COMMAND_LINE",
        "GET_WITH_BODY",
        "JSON_WITHOUT_CONTENT_TYPE",
      ]),
    );
  });

  kat(CAT, "curl-request-tester", "Parses cURL command, executes mocked fetch & prints formatted response", async () => {
    const calls = mockFetch(201, '{"created":true}', { "content-type": "application/json" });
    const out = await runText(
      "curl-request-tester",
      { dryRun: false, redact: true },
      `curl -X POST https://api.example.com/v1/echo -H 'Authorization: Bearer demo-token' -H 'Content-Type: application/json' -d '{"ping":true}'`,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.example.com/v1/echo");
    expect(calls[0].init?.method).toBe("POST");
    expect(out).toContain("Status: 201");
    expect(out).toContain('"created": true');
    expect(out).not.toContain("demo-token");
  });

  // ---------------------------------------------------------------------------
  // cURL to X converters (23)
  // ---------------------------------------------------------------------------
  const SAMPLE_CURL =
    "curl -X POST https://api.example.com/v1/orders?env=prod -H 'Authorization: Bearer tok_secret_99' -H 'Content-Type: application/json' -d '{\"sku\":\"A-100\",\"qty\":2}'";

  const CONVERTERS: [string, string, RegExp[]][] = [
    [
      "curl-to-java",
      "Java 11 HttpClient POST with URL, redacted Bearer & JSON body",
      [
        /HttpClient\.newBuilder/,
        /https:\/\/api\.example\.com\/v1\/orders\?env=prod/,
        /\.POST\(HttpRequest\.BodyPublishers\.ofString\(/,
        /"Content-Type"/,
        /A-100/,
      ],
    ],
    [
      "curl-to-spring-restclient",
      "Spring RestClient URI.create & HttpMethod.POST",
      [/RestClient/, /URI\.create\("https:\/\/api\.example\.com\/v1\/orders\?env=prod"\)/, /HttpMethod\.POST/, /A-100/],
    ],
    [
      "curl-to-spring-webclient",
      "Spring WebClient reactive chain with block()",
      [/WebClient/, /HttpMethod\.POST/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /block\(\)/],
    ],
    [
      "curl-to-spring-resttemplate",
      "Spring RestTemplate.exchange with HttpEntity",
      [/RestTemplate/, /HttpHeaders/, /HttpMethod\.POST/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/],
    ],
    [
      "curl-to-javascript-fetch",
      "JavaScript fetch() with method, headers & JSON body",
      [/fetch\("https:\/\/api\.example\.com\/v1\/orders\?env=prod"/, /method:\s*"POST"/, /"Content-Type":\s*"application\/json"/, /A-100/],
    ],
    [
      "curl-to-axios",
      "Axios axios.request config with method, url, headers & data",
      [/axios\.request/, /method:\s*"post"/i, /url:\s*"https:\/\/api\.example\.com\/v1\/orders\?env=prod"/, /A-100/],
    ],
    [
      "curl-to-typescript",
      "TypeScript typed fetch with inferred Payload interface",
      [/interface\s+Payload|type\s+Payload/, /sku:\s*string/, /qty:\s*number/, /RequestInit/],
    ],
    [
      "curl-to-nodejs",
      "Node.js node:https request with Content-Length",
      [/node:https/, /method:\s*"POST"/, /api\.example\.com/, /\/v1\/orders\?env=prod/],
    ],
    [
      "curl-to-python-requests",
      "Python requests POST with UTF-8 body & headers dict",
      [/import requests/, /requests\.post/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /A-100/],
    ],
    [
      "curl-to-python-httpx",
      "Python httpx call with content= & headers",
      [/import httpx/, /httpx\.post|httpx\.request/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /A-100/],
    ],
    [
      "curl-to-php",
      "PHP curl_setopt_array with CURLOPT_CUSTOMREQUEST & headers",
      [/<\?php/, /curl_setopt_array/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /POST/],
    ],
    [
      "curl-to-csharp",
      "C# HttpClient HttpRequestMessage with StringContent",
      [/HttpClient/, /HttpRequestMessage/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /StringContent/],
    ],
    [
      "curl-to-go",
      "Go net/http NewRequest with strings.NewReader",
      [/package main/, /"net\/http"/, /http\.NewRequest\("POST"/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/],
    ],
    [
      "curl-to-kotlin",
      "Kotlin OkHttp Request.Builder & toRequestBody",
      [/OkHttpClient/, /Request\.Builder\(\)/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /toRequestBody/],
    ],
    [
      "curl-to-ruby",
      "Ruby Net::HTTP::Post with add_field",
      [/net\/http/, /Net::HTTP::Post/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /add_field/],
    ],
    [
      "curl-to-rust",
      "Rust reqwest blocking client with POST & body",
      [/reqwest::blocking/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /Method::POST|\.post\(/],
    ],
    [
      "curl-to-swift",
      "Swift URLRequest with httpMethod = POST & URLSession",
      [/URLRequest/, /httpMethod\s*=\s*"POST"/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /URLSession/],
    ],
    [
      "curl-to-dart",
      "Dart http.Request POST with Uri.parse",
      [/package:http\/http\.dart/, /http\.Request\("POST"/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/],
    ],
    [
      "curl-to-powershell",
      "PowerShell Invoke-RestMethod with Method Post & Headers",
      [/Invoke-RestMethod/, /-Method\s+'?Post'?/i, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/],
    ],
    [
      "curl-to-httpie",
      "HTTPie http POST with --raw body & header items",
      [/^http\b/m, /POST/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/, /--raw/],
    ],
    [
      "curl-to-wget",
      "Wget --method=POST --header & --body-data",
      [/^wget\b/m, /--method=POST/, /--body-data/, /https:\/\/api\.example\.com\/v1\/orders\?env=prod/],
    ],
  ];

  for (const [slug, oracle, patterns] of CONVERTERS) {
    kat(CAT, slug, oracle, async () => {
      const code = await runText(slug, { redact: true, indent: 0, variableName: "response" }, SAMPLE_CURL);
      for (const re of patterns) expect(code).toMatch(re);
      expect(code).not.toContain("tok_secret_99");
    });
  }

  kat(CAT, "curl-to-postman", "Valid Postman Collection v2.1 JSON with split URL, raw body & redacted bearer", async () => {
    const raw = await runText("curl-to-postman", { redact: true }, SAMPLE_CURL);
    const col = JSON.parse(raw) as {
      info: { schema: string };
      item: {
        request: {
          method: string;
          url: { host: string[]; path: string[]; query: { key: string; value: string }[] };
          body: { mode: string; raw: string };
        };
      }[];
    };
    expect(col.info.schema).toContain("v2.1.0");
    expect(col.item[0].request.method).toBe("POST");
    expect(col.item[0].request.url.host).toEqual(["api", "example", "com"]);
    expect(col.item[0].request.url.path).toEqual(["v1", "orders"]);
    expect(col.item[0].request.url.query).toEqual([{ key: "env", value: "prod" }]);
    expect(col.item[0].request.body.mode).toBe("raw");
    expect(raw).not.toContain("tok_secret_99");
  });

  kat(CAT, "curl-to-openapi", "Valid OpenAPI 3.0.3 JSON with server, path, query param, inferred JSON schema & bearerAuth", async () => {
    const raw = await runText("curl-to-openapi", { redact: true, format: "json" }, SAMPLE_CURL);
    const doc = JSON.parse(raw) as {
      openapi: string;
      servers: { url: string }[];
      paths: Record<
        string,
        {
          post: {
            parameters: { name: string; in: string }[];
            requestBody: { content: Record<string, { schema: { properties: Record<string, { type: string }> } }> };
          };
        }
      >;
      components: { securitySchemes: Record<string, { type: string; scheme: string }> };
    };
    expect(doc.openapi).toBe("3.0.3");
    expect(doc.servers[0].url).toBe("https://api.example.com");
    expect(doc.paths["/v1/orders"].post.parameters).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "env", in: "query" })]),
    );
    expect(doc.paths["/v1/orders"].post.requestBody.content["application/json"].schema.properties).toMatchObject({
      sku: { type: "string" },
      qty: { type: "integer" },
    });
    expect(Object.values(doc.components.securitySchemes).some((s) => s.type === "http" && s.scheme === "bearer")).toBe(true);
    expect(raw).not.toContain("tok_secret_99");
  });

  // ---------------------------------------------------------------------------
  // X to cURL importers (4)
  // ---------------------------------------------------------------------------
  kat(CAT, "http-request-to-curl", "Converts raw HTTP/1.1 request to cURL, dropping Content-Length & redacting Authorization", async () => {
    const cmd = await runText(
      "http-request-to-curl",
      { scheme: "http", flags: "short", multiline: false, redact: true },
      'POST /v1/orders HTTP/1.1\nHost: localhost:8080\nContent-Type: application/json\nAuthorization: Bearer secret-99\nContent-Length: 23\n\n{"sku":"A-1","qty":3}',
    );
    expect(cmd).toContain("http://localhost:8080/v1/orders");
    expect(cmd).toContain("--data-raw"); // curl(1): a data body implies POST
    expect(cmd).not.toMatch(/-X |--request|--get|-G /);
    expect(cmd).toContain('{"sku":"A-1","qty":3}');
    expect(cmd).not.toContain("Content-Length");
    expect(cmd).not.toContain("secret-99");
  });

  kat(CAT, "postman-request-to-curl", "Extracts indexed request from nested Postman v2.1 collection into cURL", async () => {
    const col = JSON.stringify({
      info: { name: "Demo", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
      item: [
        {
          name: "Folder",
          item: [
            { name: "List", request: { method: "GET", url: "https://api.example.com/v1/items" } },
            {
              name: "Create",
              request: {
                method: "POST",
                header: [{ key: "Content-Type", value: "application/json" }],
                auth: { type: "bearer", bearer: [{ key: "token", value: "secret-tok", type: "string" }] },
                body: { mode: "raw", raw: '{"name":"Ada"}', options: { raw: { language: "json" } } },
                url: { raw: "https://api.example.com/v1/items" },
              },
            },
          ],
        },
      ],
    });
    const cmd = await runText("postman-request-to-curl", { index: 1, flags: "long", multiline: false, redact: true }, col);
    expect(cmd).toContain("--data-raw"); // curl(1): a data body implies POST
    expect(cmd).not.toMatch(/-X |--request|--get|-G /);
    expect(cmd).toContain("https://api.example.com/v1/items");
    expect(cmd).toContain('{"name":"Ada"}');
    expect(cmd).not.toContain("secret-tok");
  });

  kat(CAT, "fetch-request-to-curl", "Statically parses JS fetch() with template literals & JSON.stringify into cURL", async () => {
    const cmd = await runText(
      "fetch-request-to-curl",
      { flags: "short", multiline: false, redact: false },
      "const res = await fetch(`https://${host}/v1/items`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ name: 'Ada', tags: ['a', 'b'] }) });",
    );
    expect(cmd).toContain("https://{{host}}/v1/items");
    expect(cmd).toContain("--data-raw"); // curl(1): a data body implies POST
    expect(cmd).not.toMatch(/-X |--request|--get|-G /);
    expect(cmd).toContain("Authorization: Bearer {{token}}");
    expect(cmd).toContain('{"name":"Ada","tags":["a","b"]}');
  });

  kat(CAT, "axios-request-to-curl", "Statically parses axios config with baseURL, params, auth & JSON data into cURL", async () => {
    const cmd = await runText(
      "axios-request-to-curl",
      { flags: "short", multiline: false, redact: true },
      "await axios({ method: 'post', baseURL: 'https://api.example.com', url: '/v1/orders', params: { page: 2 }, auth: { username: 'demo', password: 'pw' }, data: { sku: 'A-1', qty: 2 }, timeout: 5000 })",
    );
    expect(cmd).toContain("https://api.example.com/v1/orders?page=2");
    expect(cmd).toContain("--data-raw"); // curl(1): a data body implies POST
    expect(cmd).not.toMatch(/-X |--request|--get|-G /);
    expect(cmd).toContain('{"sku":"A-1","qty":2}');
    expect(cmd).toContain("-m 5");
    expect(cmd).not.toContain("demo:pw");
  });
});
