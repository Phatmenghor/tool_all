// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const CAT = "api-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

const SHOP_OAS = JSON.stringify({
  openapi: "3.0.3",
  info: { title: "Shop API", version: "1.0.0" },
  servers: [{ url: "https://api.shop.test/v2" }],
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
    schemas: {
      Order: {
        type: "object",
        required: ["id", "status"],
        properties: {
          id: { type: "integer", minimum: 1 },
          status: { type: "string", enum: ["open", "paid"] },
          total: { type: "number" },
        },
      },
      NewOrder: {
        type: "object",
        required: ["customer", "qty"],
        properties: {
          customer: { type: "string", minLength: 2, maxLength: 40 },
          qty: { type: "integer", minimum: 1, maximum: 99 },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/orders": {
      get: {
        operationId: "listOrders",
        parameters: [{ name: "limit", in: "query", schema: { type: "integer" } }],
        responses: {
          "200": {
            description: "ok",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Order" } } } },
          },
        },
      },
      post: {
        operationId: "createOrder",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/NewOrder" } } } },
        responses: {
          "201": {
            description: "created",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Order" } } },
          },
        },
      },
    },
    "/orders/{orderId}": {
      get: {
        operationId: "getOrder",
        parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "integer" } }],
        responses: {
          "200": {
            description: "ok",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Order" } } },
          },
        },
      },
      delete: {
        operationId: "deleteOrder",
        parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "integer" } }],
        responses: { "204": { description: "deleted" } },
      },
    },
  },
});

const SAMPLE_HTTP_RESP = `HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
X-Request-Id: req-7f3a

{"id": 7, "name": "Dara", "status": "active", "tags": ["a", "b"]}`;

describe("A05 api-tools known-answer tests (batch 7: gateway, codegen & testgen)", () => {
  // ---------------------------------------------------------------------------
  // API Gateway & Integration (22)
  // ---------------------------------------------------------------------------
  kat(
    CAT,
    "api-gateway-route-generator",
    "Generates Kong 3.0 declarative route with host, path, methods, strip_path & https-only",
    async () => {
      const out = await runText("api-gateway-route-generator", {
        gateway: "kong",
        name: "payments",
        host: "pay.example.test",
        path: "/v2/payments",
        upstream: "http://payments:9000",
        methods: "GET,POST",
        stripPrefix: true,
        tls: true,
      });
      expect(out).toContain('_format_version: "3.0"');
      expect(out).toContain("name: payments");
      expect(out).toContain("url: http://payments:9000");
      expect(out).toContain("strip_path: true");
      expect(out).toContain("- https");
      expect(out).not.toContain("- http\n");
    },
  );

  kat(
    CAT,
    "api-gateway-configuration-generator",
    "Generates Spring Cloud Gateway multi-route config with StripPrefix depth & timeouts",
    async () => {
      const out = await runText("api-gateway-configuration-generator", {
        gateway: "spring-cloud-gateway",
        host: "edge.shop.test",
        routes: "users /v1/users http://users:8080 GET,POST\norders /api/v2/orders http://orders:8081 GET",
        rateLimitPerMinute: 120,
        timeoutMs: 8000,
        tls: true,
      });
      expect(out).toContain("responseTimeout: 8000ms");
      expect(out).toContain("StripPrefix=2");
      expect(out).toContain("StripPrefix=3");
      expect(out).toContain("Host=edge.shop.test");
    },
  );

  kat(
    CAT,
    "nginx-api-gateway-configuration-generator",
    "Generates Nginx gateway with limit_req 429, client_max_body_size & JSON error locations",
    async () => {
      const out = await runText("nginx-api-gateway-configuration-generator", {
        host: "gw.example.test",
        routes: "orders /v1/orders http://orders:8080 GET,POST",
        rateLimitRps: 25,
        maxBodyMb: 5,
        tls: true,
        jsonErrors: true,
      });
      expect(out).toContain("rate=25r/s");
      expect(out).toContain("client_max_body_size 5m;");
      expect(out).toContain("limit_req_status 429;");
      expect(out).toContain("too_many_requests");
    },
  );

  kat(
    CAT,
    "kong-api-gateway-configuration-generator",
    "Generates Kong 3.0 DB-less YAML with weighted upstream targets, healthcheck & rate-limiting",
    async () => {
      const out = await runText("kong-api-gateway-configuration-generator", {
        name: "catalog",
        host: "shop.example.test",
        path: "/v2/catalog",
        targets: "cat-1:8080 weight=80\ncat-2:8080 weight=20",
        methods: "GET,POST",
        stripPath: false,
        rateLimitPerMinute: 250,
        correlationId: true,
      });
      expect(out).toContain("target: cat-1:8080");
      expect(out).toContain("weight: 80");
      expect(out).toContain("minute: 250");
      expect(out).toContain("name: correlation-id");
      expect(out).toContain("strip_path: false");
    },
  );

  kat(
    CAT,
    "spring-cloud-gateway-configuration-generator",
    "Generates Resilience4j CircuitBreaker & safe GET-only Retry filters",
    async () => {
      const out = await runText("spring-cloud-gateway-configuration-generator", {
        host: "gw.acme.test",
        routes: "orders /v1/orders http://orders:8080 GET,POST",
        connectTimeoutMs: 2000,
        responseTimeoutMs: 7000,
        circuitBreaker: true,
        retryGet: true,
      });
      expect(out).toContain("connectTimeout: 2000");
      expect(out).toContain("responseTimeout: 7000ms");
      expect(out).toContain("name: CircuitBreaker");
      expect(out).toContain("forward:/fallback/orders");
      expect(out).toContain("name: Retry");
    },
  );

  kat(
    CAT,
    "apache-apisix-configuration-generator",
    "Generates APISIX standalone config with least_conn nodes, limit-count 429 & prometheus",
    async () => {
      const out = await runText("apache-apisix-configuration-generator", {
        name: "search",
        host: "search.example.test",
        path: "/v1/search",
        targets: "s1:8080 weight=2\ns2:8080 weight=1",
        lb: "least_conn",
        rateLimitPerMinute: 600,
        prometheus: true,
      });
      expect(out).toContain("type: least_conn");
      expect(out).toContain("s1:8080: 2");
      expect(out).toContain("count: 600");
      expect(out).toContain("rejected_code: 429");
      expect(out).toContain("prometheus:");
    },
  );

  kat(
    CAT,
    "traefik-api-route-generator",
    "Generates Traefik v3 Host && PathPrefix router with StripPrefix & rateLimit middlewares",
    async () => {
      const out = await runText("traefik-api-route-generator", {
        name: "billing",
        host: "billing.example.test",
        path: "/api/billing",
        targets: "http://bill-1:8080\nhttp://bill-2:8080",
        stripPrefix: true,
        tls: true,
        rateLimitPerSecond: 50,
      });
      expect(out).toContain("Host(`billing.example.test`) && PathPrefix(`/api/billing`)");
      expect(out).toContain("average: 50");
      expect(out).toContain("burst: 100");
      expect(out).toContain("billing-strip");
    },
  );

  kat(
    CAT,
    "envoy-api-route-generator",
    "Generates Envoy v3 listener, HttpConnectionManager, half-timeout per_try_timeout & STRICT_DNS cluster",
    async () => {
      const out = await runText("envoy-api-route-generator", {
        name: "inventory",
        host: "inv.example.test",
        path: "/api/inv",
        rewrite: "/",
        targets: "inv-1:8080\ninv-2:8080",
        listenPort: 10000,
        timeoutSec: 10,
      });
      expect(out).toContain("port_value: 10000");
      expect(out).toContain("timeout: 10s");
      expect(out).toContain("per_try_timeout: 5s");
      expect(out).toContain("type: STRICT_DNS");
    },
  );

  kat(CAT, "api-reverse-proxy-configuration-generator", "Generates Nginx WebSocket upgrade map & SSE proxy_buffering off", async () => {
    const out = await runText("api-reverse-proxy-configuration-generator", {
      proxy: "nginx",
      host: "events.example.test",
      upstream: "http://events:3000",
      websocket: true,
      streaming: true,
      timeoutSec: 120,
    });
    expect(out).toContain("map $http_upgrade $connection_upgrade");
    expect(out).toContain("proxy_buffering off;");
    expect(out).toContain("proxy_read_timeout 120s;");
  });

  kat(
    CAT,
    "api-request-header-transformation-generator",
    "Generates Envoy request_headers_to_add & request_headers_to_remove",
    async () => {
      const out = await runText("api-request-header-transformation-generator", {
        gateway: "envoy",
        setHeaders: "X-Tenant: acme",
        removeHeaders: "X-Internal-Debug",
      });
      expect(out).toContain("request_headers_to_add:");
      expect(out).toContain("key: X-Tenant");
      expect(out).toContain("value: acme");
      expect(out).toContain("request_headers_to_remove:");
      expect(out).toContain("- X-Internal-Debug");
    },
  );

  kat(
    CAT,
    "api-response-header-transformation-generator",
    "Generates Nginx add_header nosniff & proxy_hide_header Server/X-Powered-By",
    async () => {
      const out = await runText("api-response-header-transformation-generator", {
        gateway: "nginx",
        setHeaders: "X-Content-Type-Options: nosniff",
        removeHeaders: "Server, X-Powered-By",
      });
      expect(out).toContain('add_header X-Content-Type-Options "nosniff" always;');
      expect(out).toContain("proxy_hide_header Server;");
      expect(out).toContain("proxy_hide_header X-Powered-By;");
    },
  );

  kat(CAT, "api-path-rewrite-generator", "Generates APISIX regex_uri mapping /api/v1/orders/* -> /orders/$1", async () => {
    const out = await runText("api-path-rewrite-generator", {
      gateway: "apisix",
      fromPath: "/api/v1/orders",
      toPath: "/orders",
      preserveSuffix: true,
    });
    expect(out).toContain("proxy-rewrite:");
    expect(out).toContain("/orders/$1");
  });

  kat(CAT, "api-routing-rule-generator", "Generates Envoy canary header match & complementary weights 15/85 summing to 100", async () => {
    const out = await runText("api-routing-rule-generator", {
      gateway: "envoy",
      host: "api.example.test",
      path: "/v1/orders",
      headerName: "X-Api-Channel",
      headerValue: "canary",
      canaryPercent: 15,
    });
    expect(out).toContain("exact: canary");
    expect(out).toContain("weight: 85");
    expect(out).toContain("weight: 15");
  });

  kat(
    CAT,
    "api-load-balancing-configuration-generator",
    "Generates Envoy LEAST_REQUEST weighted cluster with outlier_detection ejection",
    async () => {
      const out = await runText("api-load-balancing-configuration-generator", {
        gateway: "envoy",
        name: "api_pool",
        algorithm: "least-conn",
        targets: "api-1:8080 weight=3\napi-2:8080 weight=1",
        maxFails: 4,
        failTimeoutSec: 25,
      });
      expect(out).toContain("lb_policy: LEAST_REQUEST");
      expect(out).toContain("consecutive_5xx: 4");
      expect(out).toContain("base_ejection_time: 25s");
      expect(out).toContain("load_balancing_weight: 3");
    },
  );

  kat(
    CAT,
    "api-cache-configuration-generator",
    "Generates Nginx proxy_cache with Authorization/Cookie bypass & stale-on-error",
    async () => {
      const out = await runText("api-cache-configuration-generator", {
        gateway: "nginx",
        ttlSec: 120,
        statuses: "200,404",
        varyHeaders: "Accept,Accept-Encoding",
        bypassAuth: true,
        staleOnError: true,
      });
      expect(out).toContain("proxy_cache_valid 200 404 120s;");
      expect(out).toContain("proxy_cache_bypass $http_authorization $http_cookie;");
      expect(out).toContain("proxy_cache_use_stale");
    },
  );

  kat(
    CAT,
    "api-gateway-rate-limit-generator",
    "Generates Nginx header-keyed limit_req_zone with exact per-minute rate & 429 status",
    async () => {
      const out = await runText("api-gateway-rate-limit-generator", {
        gateway: "nginx",
        limit: 300,
        windowSec: 60,
        burst: 50,
        keyBy: "header",
        headerName: "X-API-Key",
      });
      expect(out).toContain("limit_req_zone $http_x_api_key zone=api_rl:10m rate=300r/m;");
      expect(out).toContain("burst=50 nodelay;");
      expect(out).toContain("limit_req_status 429;");
    },
  );

  kat(CAT, "api-gateway-authentication-generator", "Generates Envoy jwt_authn with HTTPS JWKS & rejects non-HTTPS issuer URL", async () => {
    const out = await runText("api-gateway-authentication-generator", {
      gateway: "envoy",
      scheme: "jwt",
      issuer: "https://auth.example.test",
      jwksUri: "https://auth.example.test/.well-known/jwks.json",
    });
    expect(out).toContain("envoy.filters.http.jwt_authn");
    expect(out).toContain("issuer: https://auth.example.test");
    expect(out).toContain("uri: https://auth.example.test/.well-known/jwks.json");

    await expect(
      runText("api-gateway-authentication-generator", {
        gateway: "envoy",
        scheme: "jwt",
        issuer: "http://insecure.test",
        jwksUri: "https://auth.example.test/jwks",
      }),
    ).rejects.toThrow();
  });

  kat(CAT, "api-gateway-timeout-generator", "Generates coordinated Kong connect/read/write timeout values in milliseconds", async () => {
    const out = await runText("api-gateway-timeout-generator", {
      gateway: "kong",
      connectMs: 2500,
      readMs: 9000,
      writeMs: 7500,
      idleMs: 30000,
    });
    expect(out).toContain("connect_timeout: 2500");
    expect(out).toContain("read_timeout: 9000");
    expect(out).toContain("write_timeout: 7500");
  });

  kat(
    CAT,
    "api-gateway-retry-generator",
    "Generates Spring Cloud Gateway Retry filter with exact statuses & idempotent methods",
    async () => {
      const out = await runText("api-gateway-retry-generator", {
        gateway: "spring-cloud-gateway",
        retries: 2,
        perTryTimeoutMs: 1500,
        statuses: "502,503,504",
        methods: "GET,HEAD",
      });
      expect(out).toContain("retries: 2");
      expect(out).toContain("- BAD_GATEWAY");
      expect(out).toContain("- SERVICE_UNAVAILABLE");
      expect(out).toContain("- GATEWAY_TIMEOUT");
      expect(out).toContain("- GET");
    },
  );

  kat(CAT, "api-gateway-cors-generator", "Generates explicit-origin Kong CORS config & rejects wildcard * origin", async () => {
    const out = await runText("api-gateway-cors-generator", {
      gateway: "kong",
      origins: "https://app.example.test",
      methods: "GET,POST",
      headers: "Authorization,Content-Type",
      exposedHeaders: "X-Request-ID",
      credentials: true,
      maxAgeSec: 3600,
    });
    expect(out).toContain("https://app.example.test");
    expect(out).toContain("credentials: true");
    expect(out).toContain("max_age: 3600");

    await expect(runText("api-gateway-cors-generator", { gateway: "kong", origins: "*", credentials: true })).rejects.toThrow();
  });

  kat(
    CAT,
    "api-gateway-logging-configuration-generator",
    "Generates Traefik JSON accessLog keeping correlation header & dropping sensitive headers",
    async () => {
      const out = await runText("api-gateway-logging-configuration-generator", {
        gateway: "traefik",
        correlationHeader: "X-Correlation-ID",
        redactHeaders: "Authorization,Cookie,X-API-Key",
        includeLatency: true,
      });
      expect(out).toContain("format: json");
      expect(out).toContain("X-Correlation-ID: keep");
      expect(out).toContain("Authorization: drop");
      expect(out).toContain("Cookie: drop");
    },
  );

  kat(
    CAT,
    "api-gateway-health-check-generator",
    "Generates Envoy active health_checks with expected_statuses ranges & outlier_detection",
    async () => {
      const out = await runText("api-gateway-health-check-generator", {
        gateway: "envoy",
        path: "/health/ready",
        intervalSec: 12,
        timeoutSec: 4,
        healthyThreshold: 2,
        unhealthyThreshold: 3,
        expectedStatuses: "200,204",
      });
      expect(out).toContain("path: /health/ready");
      expect(out).toContain("interval: 12s");
      expect(out).toContain("timeout: 4s");
      expect(out).toContain("start: 200");
      expect(out).toContain("end: 201");
      expect(out).toContain("base_ejection_time: 36s");
    },
  );

  // ---------------------------------------------------------------------------
  // Client & Server Code Generators (36)
  // ---------------------------------------------------------------------------
  const codegenCases: { slug: string; mustContain: string[]; opts?: Record<string, unknown> }[] = [
    {
      slug: "java-api-client-generator",
      mustContain: ["package com.acme.shop;", "HttpClient", "listOrders", "API_TOKEN"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    {
      slug: "spring-boot-rest-api-generator",
      mustContain: ["pom.xml", "@RestController", "package com.acme.shop;"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    {
      slug: "spring-boot-crud-api-generator",
      mustContain: ["package com.acme.shop;", "@RestController", "ConcurrentHashMap"],
      opts: { package: "com.acme.shop" },
    },
    {
      slug: "spring-boot-controller-generator",
      mustContain: ["package com.acme.shop;", "@RestController", "@GetMapping", "@PostMapping"],
      opts: { package: "com.acme.shop" },
    },
    {
      slug: "spring-boot-dto-generator",
      mustContain: ["package com.acme.shop;", "public record ", "@JsonProperty"],
      opts: { package: "com.acme.shop" },
    },
    {
      slug: "spring-restclient-generator",
      mustContain: ["package com.acme.shop;", "RestClient", "listOrders"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    {
      slug: "spring-webclient-generator",
      mustContain: ["package com.acme.shop;", "WebClient", "Mono<"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    {
      slug: "spring-resttemplate-generator",
      mustContain: ["package com.acme.shop;", "RestTemplate", "UriComponentsBuilder"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    {
      slug: "spring-openfeign-client-generator",
      mustContain: ["package com.acme.shop;", "@FeignClient", "@PathVariable"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    {
      slug: "javascript-fetch-api-generator",
      mustContain: ["AbortSignal", "((...args) => fetch(...args))", "listOrders", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    {
      slug: "axios-api-client-generator",
      mustContain: ["axios.create", "interceptors", "listOrders", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    {
      slug: "typescript-api-client-generator",
      mustContain: ["export interface ", "Promise<", "listOrders", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    { slug: "nodejs-api-client-generator", mustContain: ["node:https", "node:http", "listOrders", "API_TOKEN"], opts: { auth: "bearer" } },
    { slug: "express-api-generator", mustContain: ["express", "timingSafeEqual", "/orders", "API_TOKEN"], opts: { auth: "bearer" } },
    { slug: "nestjs-api-generator", mustContain: ["@Controller", "@Get(", "@Post(", "@Param("] },
    { slug: "nextjs-api-route-generator", mustContain: ["route.ts", "export async function GET", "export async function POST"] },
    {
      slug: "nextjs-api-client-generator",
      mustContain: ["server-only", "revalidate", "listOrders", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    { slug: "python-requests-api-generator", mustContain: ["requests.Session", "def list_orders", "API_TOKEN"], opts: { auth: "bearer" } },
    {
      slug: "python-httpx-api-generator",
      mustContain: ["httpx.Client", "httpx.AsyncClient", "async def list_orders", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    { slug: "fastapi-endpoint-generator", mustContain: ["FastAPI", "BaseModel", "Depends", "API_TOKEN"], opts: { auth: "bearer" } },
    { slug: "flask-api-generator", mustContain: ["Flask", "before_request", "/orders", "API_TOKEN"], opts: { auth: "bearer" } },
    { slug: "django-rest-api-generator", mustContain: ["APIView", "Serializer", "urlpatterns", "API_TOKEN"], opts: { auth: "bearer" } },
    {
      slug: "csharp-api-client-generator",
      mustContain: ["namespace Acme.Shop", "HttpClient", "CancellationToken", "API_TOKEN"],
      opts: { package: "Acme.Shop", auth: "bearer" },
    },
    {
      slug: "asp-net-core-api-generator",
      mustContain: ["namespace Acme.Shop", "[ApiController]", "Program.cs", "API_TOKEN"],
      opts: { package: "Acme.Shop", auth: "bearer" },
    },
    {
      slug: "php-api-client-generator",
      mustContain: ["declare(strict_types=1);", "curl_init", "API_TOKEN"],
      opts: { package: "Acme.Shop", auth: "bearer" },
    },
    { slug: "laravel-api-generator", mustContain: ["routes/api.php", "hash_equals", "API_TOKEN"], opts: { auth: "bearer" } },
    {
      slug: "go-api-client-generator",
      mustContain: ["package shopclient", "net/http", "context.Context", "API_TOKEN"],
      opts: { package: "shopclient", auth: "bearer" },
    },
    {
      slug: "go-rest-api-generator",
      mustContain: ["package main", "http.NewServeMux", "subtle.ConstantTimeCompare", "API_TOKEN"],
      opts: { package: "shopapi", auth: "bearer" },
    },
    {
      slug: "kotlin-api-client-generator",
      mustContain: ["package com.acme.shop", "HttpClient", "listOrders", "API_TOKEN"],
      opts: { package: "com.acme.shop", auth: "bearer" },
    },
    { slug: "rust-api-client-generator", mustContain: ["Cargo.toml", "reqwest::blocking", "API_TOKEN"], opts: { auth: "bearer" } },
    { slug: "ruby-api-client-generator", mustContain: ["Net::HTTP", "def list_orders", "API_TOKEN"], opts: { auth: "bearer" } },
    {
      slug: "swift-api-client-generator",
      mustContain: ["URLSession", "URLComponents", "async throws", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    { slug: "dart-api-client-generator", mustContain: ["package:http/http.dart", "listOrders", "API_TOKEN"], opts: { auth: "bearer" } },
    {
      slug: "flutter-api-service-generator",
      mustContain: ["fromJson", "toJson", "String.fromEnvironment", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    {
      slug: "powershell-api-request-generator",
      mustContain: ["Invoke-RestMethod", "MaximumRedirection = 0", "API_TOKEN"],
      opts: { auth: "bearer" },
    },
    { slug: "shell-api-request-generator", mustContain: ["#!/usr/bin/env bash", "curl", "API_TOKEN"], opts: { auth: "bearer" } },
  ];

  for (const tc of codegenCases) {
    kat(CAT, tc.slug, `Generates idiomatic ${tc.slug} code from OpenAPI with env-var auth & sanitized paths`, async () => {
      const out = await runText(tc.slug, { baseUrl: "https://api.shop.test/v2", ...(tc.opts ?? {}) }, SHOP_OAS);
      // DTOs carry no routes; every other generator emits the request path.
      if (tc.slug !== "spring-boot-dto-generator") expect(out).toContain("/orders");
      for (const token of tc.mustContain) {
        expect(out).toContain(token);
      }
    });
  }

  it("generated fetch client calls window.fetch without rebinding this (browsers reject that)", async () => {
    const code = await runText("javascript-fetch-api-generator", { baseUrl: "https://api.shop.test/v2", auth: "bearer" }, SHOP_OAS);
    const source = code.replace(/^\/\/ File:.*$/gm, "").replace(/^export /gm, "");
    const calls: string[] = [];
    const browserFetch = async function (this: unknown, url: URL) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      calls.push(String(url));
      return new Response("[]", { headers: { "content-type": "application/json" } });
    };
    const Client = new Function("fetch", `${source}\nreturn OrderClient;`)(browserFetch) as new (o: object) => {
      listOrders(): Promise<unknown>;
    };
    await new Client({ token: "test-token" }).listOrders();
    expect(calls).toEqual(["https://api.shop.test/v2/orders"]);
  });

  // ---------------------------------------------------------------------------
  // API Testing & Automation (33)
  // ---------------------------------------------------------------------------
  kat(CAT, "api-test-case-generator", "Derives positive, negative & auth test cases in valid suite JSON from OpenAPI", async () => {
    const raw = await runText(
      "api-test-case-generator",
      { types: "positive,negative,auth", format: "json", name: "Shop Suite", seed: "tc1" },
      SHOP_OAS,
    );
    const suite = JSON.parse(raw) as { name: string; baseUrl: string; tests: { tag: string }[] };
    expect(suite.name).toBe("Shop Suite");
    expect(suite.baseUrl).toBe("https://api.shop.test/v2");
    expect(suite.tests.some((t) => t.tag === "positive")).toBe(true);
    expect(suite.tests.some((t) => t.tag === "negative")).toBe(true);
    expect(suite.tests.some((t) => t.tag === "auth")).toBe(true);
  });

  kat(CAT, "api-test-scenario-generator", "Generates valid Gherkin Feature/Background/Scenario steps for CRUD lifecycle", async () => {
    const out = await runText(
      "api-test-scenario-generator",
      { scenario: "crud", format: "gherkin", name: "Orders Flow", seed: "sc1" },
      SHOP_OAS,
    );
    expect(out).toContain("Feature: Orders Flow");
    expect(out).toContain('Given the API base URL is "https://api.shop.test/v2"');
    expect(out).toContain("When I send a POST request");
    expect(out).toContain("Then the response status should be");
  });

  kat(CAT, "api-test-assertion-builder", "Emits portable assertion lines AND matching Pytest assertions from form rules", async () => {
    const out = await runText("api-test-assertion-builder", {
      status: "2xx",
      headers: "Content-Type: contains application/json",
      json: '$.id exists\n$.status == "active"',
      maxMs: 500,
      target: "pytest",
      method: "GET",
      path: "/orders/1",
    });
    expect(out).toContain("status in 200..299");
    expect(out).toContain("header content-type contains application/json");
    expect(out).toContain('json $.status == "active"');
    expect(out).toContain("time < 500");
    expect(out).toContain("def test_");
  });

  kat(
    CAT,
    "api-response-assertion-tester",
    "Evaluates passing & failing status/header/json/regex assertions with exact counts (4/5)",
    async () => {
      const out = await runText(
        "api-response-assertion-tester",
        {
          assertions: [
            "status == 200",
            "header content-type contains json",
            'json $.status == "active"',
            "json $.tags length == 2",
            "json $.id > 100",
          ].join("\n"),
        },
        SAMPLE_HTTP_RESP,
      );
      expect(out).toContain("Response assertions: 4/5 passed (1 FAILED)");
      expect(out).toContain("FAIL");
    },
  );

  kat(
    CAT,
    "api-status-code-assertion-tester",
    "Matches 200 against 2xx (PASS) and flags 429 against 200,201 (FAIL) with rate-limit cause",
    async () => {
      const pass = await runText("api-status-code-assertion-tester", { expected: "2xx" }, SAMPLE_HTTP_RESP);
      expect(pass).toContain("PASS  status 200 OK matches expected 2xx");

      const failOut = await runText(
        "api-status-code-assertion-tester",
        { expected: "200,201" },
        "HTTP/1.1 429 Too Many Requests\nRetry-After: 30\n\n{}",
      );
      expect(failOut).toContain("FAIL  status 429 Too Many Requests does not match expected 200,201");
      expect(failOut).toContain("Rate limited");
    },
  );

  kat(CAT, "api-header-assertion-tester", "Verifies exists, absent (!Server), equals & contains case-insensitively (3/4)", async () => {
    const out = await runText(
      "api-header-assertion-tester",
      {
        rules: ["Content-Type: contains application/json", "Cache-Control: equals no-store", "!Server", "X-Missing-Header"].join("\n"),
      },
      SAMPLE_HTTP_RESP,
    );
    expect(out).toContain("Header assertions: 3/4 passed (1 FAILED)");
  });

  kat(
    CAT,
    "api-schema-assertion-tester",
    "Validates JSON body against Draft 2020-12 JSON Schema (PASS vs FAIL violation pointer)",
    async () => {
      const goodSchema = JSON.stringify({
        type: "object",
        required: ["id", "name", "status"],
        properties: { id: { type: "integer" }, name: { type: "string" }, status: { enum: ["active", "closed"] } },
      });
      const ok = await runText("api-schema-assertion-tester", { schema: goodSchema, draft: "2020-12" }, SAMPLE_HTTP_RESP);
      expect(ok).toContain("PASS  the body is valid against 2020-12");

      const badSchema = JSON.stringify({
        type: "object",
        required: ["id", "missingField"],
        properties: { id: { type: "string" } },
      });
      const bad = await runText("api-schema-assertion-tester", { schema: badSchema, draft: "2020-12" }, SAMPLE_HTTP_RESP);
      expect(bad).toContain("FAIL");
      expect(bad).toContain("missingField");
    },
  );

  kat(CAT, "api-authentication-test-generator", "Generates missing/invalid/malformed auth rejection tests expecting 401/403", async () => {
    const raw = await runText(
      "api-authentication-test-generator",
      { allEndpoints: false, unauthorized: "401,403", format: "json", seed: "au1" },
      SHOP_OAS,
    );
    const suite = JSON.parse(raw) as { tests: { expect: { status: string }; auth?: string }[] };
    expect(suite.tests.length).toBeGreaterThanOrEqual(4);
    expect(suite.tests.some((t) => t.expect.status === "401,403")).toBe(true);
  });

  kat(CAT, "api-crud-test-generator", "Chains POST capture $.id -> GET -> DELETE -> GET 404 lifecycle", async () => {
    const raw = await runText("api-crud-test-generator", { idPath: "$.id", format: "json", seed: "cr1" }, SHOP_OAS);
    const suite = JSON.parse(raw) as { tests: { method: string; expect: { status: string }; capture?: { path: string }[] }[] };
    expect(suite.tests.some((t) => t.method === "POST" && t.capture?.some((c) => c.path === "$.id"))).toBe(true);
    expect(suite.tests.some((t) => t.method === "DELETE")).toBe(true);
    expect(suite.tests.some((t) => t.method === "GET" && t.expect.status === "404,410")).toBe(true); // RFC 9110: deleted may be 404 or 410
  });

  kat(CAT, "api-pagination-test-generator", "Generates offset pagination boundary & invalid parameter tests for GET /orders", async () => {
    const raw = await runText("api-pagination-test-generator", { style: "offset", format: "json", seed: "pg1" }, SHOP_OAS);
    const suite = JSON.parse(raw) as { tests: { path: string; query?: Record<string, unknown> }[] };
    expect(suite.tests.length).toBeGreaterThanOrEqual(4);
    expect(suite.tests.some((t) => t.query && "offset" in t.query)).toBe(true);
  });

  kat(CAT, "api-negative-test-generator", "Generates malformed JSON, missing required field & wrong type tests expecting 4xx", async () => {
    const raw = await runText("api-negative-test-generator", { format: "json", seed: "ng1" }, SHOP_OAS);
    const suite = JSON.parse(raw) as { tests: { expect: { status: string }; rawBody?: string }[] };
    expect(suite.tests.some((t) => t.rawBody !== undefined)).toBe(true);
    expect(suite.tests.every((t) => /4/.test(t.expect.status))).toBe(true);
  });

  kat(
    CAT,
    "api-boundary-test-generator",
    "Derives exact minLength/maxLength & minimum/maximum boundary cases from OpenAPI schema",
    async () => {
      const raw = await runText("api-boundary-test-generator", { format: "json", seed: "bd1" }, SHOP_OAS);
      const suite = JSON.parse(raw) as { tests: { name: string; body?: Record<string, unknown> }[] };
      expect(suite.tests.some((t) => t.body && t.body.qty === 0)).toBe(true); // below minimum 1
      expect(suite.tests.some((t) => t.body && t.body.qty === 100)).toBe(true); // above maximum 99
    },
  );

  kat(CAT, "api-integration-test-generator", "Builds ordered end-to-end workflow chaining captured IDs across steps", async () => {
    const raw = await runText("api-integration-test-generator", { format: "json", seed: "in1" }, SHOP_OAS);
    const suite = JSON.parse(raw) as { tests: { method: string; path: string }[] };
    expect(suite.tests.length).toBeGreaterThanOrEqual(3);
    expect(suite.tests[0].method).toBe("POST");
  });

  kat(CAT, "api-regression-test-generator", "Pins recorded status, exact scalar values & inferred schema in values mode", async () => {
    const raw = await runText(
      "api-regression-test-generator",
      { strictness: "values", method: "GET", path: "/users/7", format: "json" },
      SAMPLE_HTTP_RESP,
    );
    const suite = JSON.parse(raw) as { tests: { expect: { status: string; json?: { path: string; op: string; value?: unknown }[] } }[] };
    expect(suite.tests).toHaveLength(1);
    expect(suite.tests[0].expect.status).toBe("200");
    expect(suite.tests[0].expect.json).toContainEqual({ path: "$.name", op: "equals", value: "Dara" });
  });

  kat(CAT, "api-contract-test-generator", "Generates contract tests with inlined response JSON Schema per OpenAPI operation", async () => {
    const raw = await runText("api-contract-test-generator", { format: "json", seed: "ct1" }, SHOP_OAS);
    const suite = JSON.parse(raw) as { tests: { expect: { schema?: unknown } }[] };
    expect(suite.tests.length).toBeGreaterThanOrEqual(3);
    expect(suite.tests.some((t) => t.expect.schema !== undefined)).toBe(true);
  });

  kat(CAT, "api-smoke-test-generator", "Includes only read-only GET/HEAD checks with maxMs budget and excludes POST/DELETE", async () => {
    const raw = await runText("api-smoke-test-generator", { maxMs: 500, format: "json", seed: "sm1" }, SHOP_OAS);
    const suite = JSON.parse(raw) as { tests: { method: string; expect: { maxMs?: number } }[] };
    expect(suite.tests.length).toBeGreaterThanOrEqual(1);
    expect(suite.tests.every((t) => t.method === "GET" || t.method === "HEAD")).toBe(true);
    expect(suite.tests.every((t) => t.expect.maxMs === 500)).toBe(true);
  });

  kat(
    CAT,
    "api-test-collection-generator",
    "Builds Postman v2.1 test collection with pm.test scripts & empty API_TOKEN variable",
    async () => {
      const raw = await runText(
        "api-test-collection-generator",
        { types: "positive,smoke", auth: "bearer", name: "Shop Tests", seed: "col1" },
        SHOP_OAS,
      );
      const col = JSON.parse(raw);
      expect(col.info.schema).toContain("v2.1.0/collection.json");
      expect(col.variable.some((v: { key: string; value: string }) => v.key === "API_TOKEN" && v.value === "")).toBe(true);
      expect(col.item.map((f: { name: string }) => f.name)).toEqual(["positive", "smoke"]);
      expect(col.item[0].item[0].event[0].script.exec.join("\n")).toContain("pm.test");
    },
  );

  kat(
    CAT,
    "api-test-data-generator",
    "Generates valid object + null/wrong-type/missing-required invalid mutations from schemaRef",
    async () => {
      const raw = await runText("api-test-data-generator", { schemaRef: "#/components/schemas/NewOrder", seed: "td1" }, SHOP_OAS);
      const data = JSON.parse(raw) as {
        valid: Record<string, unknown>;
        invalid: { field: string; case: string; body: Record<string, unknown> }[];
      };
      expect(typeof data.valid.customer).toBe("string");
      expect(typeof data.valid.qty).toBe("number");
      expect(data.invalid.some((x) => x.field === "customer" && x.case === "missing required field" && !("customer" in x.body))).toBe(true);
      expect(data.invalid.some((x) => x.field === "qty" && x.case === "null" && x.body.qty === null)).toBe(true);
    },
  );

  kat(CAT, "api-test-report-generator", "Parses JUnit XML into exact totals/passRate & escapes XSS in HTML report title", async () => {
    const junitXml = `<?xml version="1.0"?><testsuites><testsuite name="OrderApiTest" tests="4" failures="1"><testcase classname="T" name="a" time="0.2"/><testcase classname="T" name="b" time="1.5"/><testcase classname="T" name="c" time="0.1"/><testcase classname="T" name="d" time="0.3"><failure message="expected 400 got 500">Err</failure></testcase></testsuite></testsuites>`;
    const html = await runText("api-test-report-generator", { format: "html", title: "Run <script>x</script>", top: 2 }, junitXml);
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(html).toContain("75%");
    expect(html).toContain("expected 400 got 500");
  });

  kat(CAT, "junit-api-test-generator", "Generates JUnit 5 HttpClient test class with custom className & env-var auth", async () => {
    const out = await runText(
      "junit-api-test-generator",
      { types: "positive", auth: "bearer", className: "ShopApiTest", seed: "1" },
      SHOP_OAS,
    );
    expect(out).toContain("class ShopApiTest");
    expect(out).toContain("@Test");
    expect(out).toContain("HttpClient");
    expect(out).toContain("API_TOKEN");
  });

  kat(CAT, "rest-assured-test-generator", "Generates REST Assured given/when/then tests with custom className", async () => {
    const out = await runText(
      "rest-assured-test-generator",
      { types: "positive", auth: "bearer", className: "ShopRaTest", seed: "1" },
      SHOP_OAS,
    );
    expect(out).toContain("class ShopRaTest");
    expect(out).toContain("given()");
    expect(out).toContain("API_TOKEN");
  });

  kat(CAT, "spring-mockmvc-test-generator", "Generates @SpringBootTest + @AutoConfigureMockMvc controller test class", async () => {
    const out = await runText(
      "spring-mockmvc-test-generator",
      { types: "positive", auth: "bearer", className: "ShopMvcTest", seed: "1" },
      SHOP_OAS,
    );
    expect(out).toContain("@SpringBootTest");
    expect(out).toContain("@AutoConfigureMockMvc");
    expect(out).toContain("mockMvc.perform");
  });

  kat(CAT, "spring-webtestclient-test-generator", "Generates @SpringBootTest(RANDOM_PORT) WebTestClient test class", async () => {
    const out = await runText(
      "spring-webtestclient-test-generator",
      { types: "positive", auth: "bearer", className: "ShopWtcTest", seed: "1" },
      SHOP_OAS,
    );
    expect(out).toContain("WebTestClient");
    expect(out).toContain("RANDOM_PORT");
  });

  kat(CAT, "postman-test-script-generator", "Generates pm.test & pm.expect assertions for Postman Tests tab", async () => {
    const out = await runText("postman-test-script-generator", { types: "positive", auth: "bearer", seed: "1" }, SHOP_OAS);
    expect(out).toContain("pm.test(");
    expect(out).toContain("pm.expect(");
  });

  kat(CAT, "newman-test-command-generator", "Generates shell-quoted newman run CLI, env-var indirection & GitHub Actions job", async () => {
    const out = await runText("newman-test-command-generator", {
      collection: "tests/orders.json",
      environment: "ci.json",
      folder: "smoke",
      envVars: "API_TOKEN, API_KEY",
      reporters: "cli,junit",
      exportDir: "reports",
      iterations: 2,
      delayMs: 100,
      timeoutRequestMs: 15000,
      bail: true,
      insecure: false,
    });
    expect(out).toContain("newman run 'tests/orders.json'");
    expect(out).toContain('--env-var "API_TOKEN=$API_TOKEN"');
    expect(out).toContain("API_TOKEN: ${{ secrets.API_TOKEN }}");
    expect(out).toContain("--reporter-junit-export 'reports/newman.xml'");
    expect(out).toContain("--bail");
  });

  kat(CAT, "playwright-api-test-generator", "Generates @playwright/test serial API spec with request fixture & env-var auth", async () => {
    const out = await runText("playwright-api-test-generator", { types: "positive", auth: "bearer", seed: "1" }, SHOP_OAS);
    expect(out).toContain("@playwright/test");
    expect(out).toContain("API_TOKEN");
    expect(out).toContain("/orders");
  });

  kat(CAT, "cypress-api-test-generator", "Generates Cypress cy.request spec with failOnStatusCode: false & Cypress.env", async () => {
    const out = await runText("cypress-api-test-generator", { types: "positive", auth: "bearer", seed: "1" }, SHOP_OAS);
    expect(out).toContain("cy.request");
    expect(out).toContain("failOnStatusCode: false");
    expect(out).toContain("Cypress.env");
  });

  kat(CAT, "jest-api-test-generator", "Generates Jest Node 18 fetch test suite with process.env.API_TOKEN", async () => {
    const out = await runText("jest-api-test-generator", { types: "positive", auth: "bearer", seed: "1" }, SHOP_OAS);
    expect(out).toContain("describe(");
    expect(out).toContain("fetch(");
    expect(out).toContain("API_TOKEN");
  });

  kat(CAT, "pytest-api-test-generator", "Generates Pytest requests test functions with os.environ auth", async () => {
    const out = await runText("pytest-api-test-generator", { types: "positive", auth: "bearer", seed: "1" }, SHOP_OAS);
    expect(out).toContain("import requests");
    expect(out).toContain("def test_");
    expect(out).toContain("API_TOKEN");
  });

  kat(CAT, "supertest-api-test-generator", "Generates Supertest request(BASE_URL) test suite", async () => {
    const out = await runText("supertest-api-test-generator", { types: "positive", auth: "bearer", seed: "1" }, SHOP_OAS);
    expect(out).toContain("supertest");
    expect(out).toContain("/orders");
  });

  kat(
    CAT,
    "pact-contract-test-generator",
    "Generates valid Pact v3 JSON with consumer/provider names & interactions per operation",
    async () => {
      const raw = await runText(
        "pact-contract-test-generator",
        { consumer: "WebApp", provider: "ShopService", part: "pact-json", seed: "p1" },
        SHOP_OAS,
      );
      const pact = JSON.parse(raw);
      expect(pact.consumer.name).toBe("WebApp");
      expect(pact.provider.name).toBe("ShopService");
      expect(pact.interactions).toHaveLength(4);
    },
  );

  kat(
    CAT,
    "wiremock-configuration-generator",
    "Generates valid WireMock mappings JSON with fixedDelayMilliseconds & urlPathPattern",
    async () => {
      const raw = await runText("wiremock-configuration-generator", { delayMs: 250, seed: "wm1" }, SHOP_OAS);
      const wm = JSON.parse(raw);
      expect(wm.mappings).toHaveLength(4);
      expect(wm.mappings[0].response.fixedDelayMilliseconds).toBe(250);
      expect(wm.mappings.some((m: { request: { urlPathPattern?: string } }) => Boolean(m.request.urlPathPattern))).toBe(true);
    },
  );

  kat(CAT, "mockserver-configuration-generator", "Generates valid MockServer expectations JSON array with path regex & delay", async () => {
    const raw = await runText("mockserver-configuration-generator", { delayMs: 100, seed: "ms1" }, SHOP_OAS);
    const exps = JSON.parse(raw) as {
      httpRequest: { method: string; path: string };
      httpResponse: { statusCode: number; delay?: { value: number } };
    }[];
    expect(exps).toHaveLength(4);
    expect(exps[0].httpResponse.delay?.value).toBe(100);
    expect(exps.some((e) => e.httpRequest.path.includes("[^/]+"))).toBe(true);
  });
});
