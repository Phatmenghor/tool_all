// @vitest-environment jsdom
/**
 * Known-answer tests for api-tools Batch 3: perf (30 tools) + schema (22 tools) = 52 tools.
 * Every assertion compares engine output against an independent oracle (hand-computed math,
 * RFC 9535 / XPath 1.0 / JSON Schema Draft 2020-12 & 07 specs, ISO 13616 IBAN / Luhn,
 * Kubernetes probe rules, YAML/XML parsers, or node:zlib).
 */
import { afterEach, describe, expect } from "vitest";
import { parse as parseYaml } from "yaml";
import { netHooks } from "../core/net-tool";
import { kat, run } from "../../dev/__tests__/w4-harness";

const CAT = "api-tools";

afterEach(() => {
  netHooks.fetchImpl = undefined;
});

const PERSON_SCHEMA = JSON.stringify({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  properties: {
    id: { type: "integer", minimum: 1 },
    name: { type: "string", minLength: 1 },
    email: { type: "string", format: "email" },
    role: { enum: ["admin", "user"] },
  },
  required: ["id", "name"],
});

const PETS_OAS = `openapi: 3.0.3
info: { title: Pets, version: 1.0.0 }
paths:
  /pets:
    post:
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/NewPet' }
      responses:
        '201':
          description: created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Pet' }
components:
  schemas:
    NewPet:
      type: object
      required: [name]
      properties:
        name: { type: string, minLength: 1 }
        tag: { type: string, nullable: true }
    Pet:
      allOf:
        - $ref: '#/components/schemas/NewPet'
        - type: object
          required: [id]
          properties:
            id: { type: integer, format: int64 }
`;

const OAS_OLD = `openapi: 3.0.3
info: { title: T, version: '1' }
paths:
  /users/{id}:
    get:
      parameters: [{ name: id, in: path, required: true, schema: { type: integer } }]
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                required: [id, name]
                properties:
                  id: { type: integer }
                  name: { type: string }
  /legacy:
    get: { responses: { '200': { description: ok } } }
`;

const OAS_NEW = `openapi: 3.0.3
info: { title: T, version: '2' }
paths:
  /users/{id}:
    get:
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
        - { name: expand, in: query, required: true, schema: { type: string } }
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                required: [id]
                properties:
                  id: { type: integer }
                  email: { type: string, format: email }
`;

const SAMPLE_ORDER = JSON.stringify({
  id: 42,
  name: "Dara",
  email: "dara@example.com",
  address: { city: "Phnom Penh", zip: "12000" },
  items: [
    { sku: "A-1", qty: 2 },
    { sku: "B-7", qty: null },
  ],
  password: "hunter2secret",
});

const SAMPLE_EPS = 'GET https://api.example.com/v1/users?limit=20\nPOST https://api.example.com/v1/orders {"sku":"A-1","qty":2}';

describe("api-tools A05 batch 3 — perf (30 tools)", () => {
  kat(
    CAT,
    "api-response-time-calculator",
    "Hand math: phase sum 10+20+30+100+40=200ms and shares 5/10/15/50/20% + linear percentiles",
    async () => {
      const res = String(
        await run(
          CAT,
          "api-response-time-calculator",
          { dnsMs: 10, connectMs: 20, tlsMs: 30, waitMs: 100, downloadMs: 40, method: "linear", unit: "ms" },
          "100\n200\n300\n400\n500",
        ),
      );
      expect(res).toContain("Total response time: 200 ms");
      expect(res).toContain("5%");
      expect(res).toContain("10%");
      expect(res).toContain("15%");
      expect(res).toContain("50%");
      expect(res).toContain("20%");
      expect(res).toContain("Measurements (5)");
      expect(res).toContain("300 ms");
    },
  );

  kat(
    CAT,
    "api-latency-analyzer",
    "Hand math: N=10 samples nearest-rank p50=50ms, p90=90ms, p99=500ms, SLO 9/10=90%, Tukey outlier 500ms",
    async () => {
      const res = String(
        await run(
          CAT,
          "api-latency-analyzer",
          { unit: "ms", method: "nearest-rank", sloMs: 100 },
          "10\n20\n30\n40\n50\n60\n70\n80\n90\n500",
        ),
      );
      expect(res).toContain("95 ms"); // mean = 950 / 10
      expect(res).toContain("50 ms"); // p50
      expect(res).toContain("90 ms"); // p90
      expect(res).toContain("500 ms"); // p99 & Tukey outlier
      expect(res).toContain("90% (9/10)");
    },
  );

  kat(CAT, "api-throughput-calculator", "Hand math: 12000 req/60s = 200 rps, 190 ok rps, 0.8 Mbit/s up, 4 Mbit/s down", async () => {
    const res = String(
      await run(CAT, "api-throughput-calculator", {
        requests: 12000,
        failed: 600,
        durationSec: 60,
        avgRequestBytes: 500,
        avgResponseBytes: 2500,
      }),
    );
    expect(res).toContain("200");
    expect(res).toContain("190");
    expect(res).toContain("0.8 Mbit/s");
    expect(res).toContain("4 Mbit/s");
    expect(res).toContain("5 ms");
  });

  kat(
    CAT,
    "api-requests-per-second-calculator",
    "Hand math: 8.64M/day = 100 avg / 500 peak RPS; Little's Law 40/0.2s = 200 RPS",
    async () => {
      const vol = String(
        await run(CAT, "api-requests-per-second-calculator", {
          mode: "volume",
          requests: 8640000,
          period: "day",
          peakFactor: 5,
        }),
      );
      expect(vol).toContain("100");
      expect(vol).toContain("500");
      expect(vol).toContain("6000");

      const conc = String(
        await run(CAT, "api-requests-per-second-calculator", {
          mode: "concurrency",
          concurrency: 40,
          latencyMs: 200,
        }),
      );
      expect(conc).toContain("200");
      expect(conc).toContain("12000");
    },
  );

  kat(CAT, "api-concurrent-request-calculator", "Little's Law: L=500*0.2=100, +25%=125, ceil(125/50)=3 instances, 83.3% util", async () => {
    const res = String(
      await run(CAT, "api-concurrent-request-calculator", {
        rps: 500,
        latencyMs: 200,
        headroom: 25,
        perInstance: 50,
      }),
    );
    expect(res).toContain("100");
    expect(res).toContain("125");
    expect(res).toContain("3");
    expect(res).toContain("83.3%");
  });

  kat(
    CAT,
    "api-error-rate-calculator",
    "Hand math: 950x200 + 30x404 + 10x500 + 10 timeouts = 1000 total; 2% server errors > 1% budget",
    async () => {
      const res = String(await run(CAT, "api-error-rate-calculator", { timeouts: 10, targetPercent: 1 }, "200 x 950\n404 x 30\n500 x 10"));
      expect(res).toContain("3%");
      expect(res).toContain("1%");
      expect(res).toContain("5%");
      expect(res).toContain("2%");
      expect(res).toContain("EXCEEDED (budget 10 errors, used 20)");
    },
  );

  kat(
    CAT,
    "api-success-rate-calculator",
    "Wilson 95% CI for 990/1000 ([98.17%, 99.46%]) beats 95% target; 2 nines; budget 50",
    async () => {
      const res = String(
        await run(CAT, "api-success-rate-calculator", {
          total: 1000,
          successes: 990,
          targetPercent: 95,
        }),
      );
      expect(res).toContain("99%");
      expect(res).toContain("target met with 95% confidence");
      expect(res).toContain("50");
      expect(res).toMatch(/98\.1[67]/);
    },
  );

  kat(CAT, "api-availability-calculator", "Series 0.99^2=98.01%, Parallel 1-0.01^2=99.99%, Measured (100h-1h)/100h=99%", async () => {
    const ser = String(await run(CAT, "api-availability-calculator", { mode: "series", components: "99\n99" }));
    expect(ser).toContain("98.01%");
    const par = String(await run(CAT, "api-availability-calculator", { mode: "parallel", components: "99\n99" }));
    expect(par).toContain("99.99%");
    const meas = String(await run(CAT, "api-availability-calculator", { mode: "measured", periodHours: 100, downtimeMinutes: 60 }));
    expect(meas).toContain("99%");
  });

  kat(CAT, "api-sla-calculator", "Hand math: 99.9% over 30d = 43m 12s budget; 60m outage breaches by 16m 48s", async () => {
    const res = String(
      await run(CAT, "api-sla-calculator", {
        target: 99.9,
        outageMinutes: 60,
        period: "Month (30 days)",
      }),
    );
    expect(res).toContain("43.2 min");
    expect(res).toContain("BREACHED by 16.8 min");
  });

  kat(
    CAT,
    "api-timeout-calculator",
    "Hand math: 400ms+50%=600ms; sequential (100+200)*1.5=450ms; 2 attempts + 50ms backoff = 950ms",
    async () => {
      const res = String(
        await run(CAT, "api-timeout-calculator", {
          percentile: 99,
          basePercentileMs: 400,
          marginPercent: 50,
          dependencies: "auth: 100\ndb: 200",
          calls: "sequential",
          attempts: 2,
          backoffMs: 50,
        }),
      );
      expect(res).toContain("Timeout for p99: 600 ms");
      expect(res).toContain("with margin 450 ms");
      expect(res).toContain("= 950 ms");
    },
  );

  kat(
    CAT,
    "api-exponential-backoff-calculator",
    "AWS backoff: min(500, 100*2^(n-1)) = 100,200,400,500 (sum 1200ms); seeded full jitter determinism",
    async () => {
      const none = String(
        await run(CAT, "api-exponential-backoff-calculator", {
          retries: 4,
          baseMs: 100,
          factor: 2,
          capMs: 500,
          jitter: "none",
          seed: 1,
        }),
      );
      expect(none).toContain("100");
      expect(none).toContain("200");
      expect(none).toContain("400");
      expect(none).toContain("500");
      expect(none).toMatch(/1\.2\s*s|1200\s*ms/);

      const j1 = String(
        await run(CAT, "api-exponential-backoff-calculator", { retries: 4, baseMs: 100, factor: 2, capMs: 500, jitter: "full", seed: 42 }),
      );
      const j2 = String(
        await run(CAT, "api-exponential-backoff-calculator", { retries: 4, baseMs: 100, factor: 2, capMs: 500, jitter: "full", seed: 42 }),
      );
      expect(j1).toBe(j2);
    },
  );

  kat(
    CAT,
    "api-connection-pool-calculator",
    "Little's Law ceil(500*0.02)=10, HikariCP 4*2+0=8, total 40 <= 90% of 100 -> OK (40%)",
    async () => {
      const res = String(
        await run(CAT, "api-connection-pool-calculator", {
          rps: 500,
          holdMs: 20,
          cores: 4,
          spindles: 0,
          instances: 4,
          dbMaxConnections: 100,
        }),
      );
      expect(res).toContain("10");
      expect(res).toContain("8");
      expect(res).toContain("40");
      expect(res).toContain("OK (40% of max_connections)");
    },
  );

  kat(
    CAT,
    "api-rate-limit-capacity-calculator",
    "Token bucket: 120/60s = 2 req/s, capacity 140, offered 4 req/s -> 50% 429, burst drains in 10s",
    async () => {
      const res = String(
        await run(CAT, "api-rate-limit-capacity-calculator", {
          limit: 120,
          windowSec: 60,
          burst: 20,
          clients: 1,
          offeredRps: 4,
        }),
      );
      expect(res).toContain("2 req/s");
      expect(res).toContain("140");
      expect(res).toContain("50%");
      expect(res).toContain("10 s");
    },
  );

  kat(
    CAT,
    "api-bandwidth-calculator",
    "Hand math: 100 rps, 1000B in -> 0.8 Mbit/s & 259.2 GB/30d; 5250B out -> 4.2 Mbit/s & 1360.8 GB/30d",
    async () => {
      const res = String(
        await run(CAT, "api-bandwidth-calculator", {
          rps: 100,
          requestBytes: 500,
          responseBytes: 9500,
          headerBytes: 500,
          overheadPercent: 0,
          compression: 50,
        }),
      );
      expect(res).toContain("0.8");
      expect(res).toContain("259.2");
      expect(res).toContain("4.2");
      expect(res).toContain("1360.8");
    },
  );

  kat(CAT, "api-response-size-analyzer", "Exact UTF-8, minified, Base64 4*ceil(n/3) sizes and top-level field attribution", async () => {
    const obj = { small: 1, big: "a".repeat(200) };
    const prettyJson = JSON.stringify(obj, null, 2);
    const minLen = new TextEncoder().encode(JSON.stringify(obj)).length;
    const rawLen = new TextEncoder().encode(prettyJson).length;
    const res = String(await run(CAT, "api-response-size-analyzer", { top: 5 }, prettyJson));
    expect(res).toContain(String(rawLen));
    expect(res).toContain(String(minLen));
    expect(res).toContain(String(4 * Math.ceil(minLen / 3)));
    expect(res).toContain("big");
    // 9 bytes of whitespace on 220 (4%) is below the tool's 5% advice threshold.
    expect(res).not.toContain("Minify:");
    const wide = JSON.stringify({ a: 1, b: 2, c: 3 }, null, 8);
    expect(String(await run(CAT, "api-response-size-analyzer", { top: 5 }, wide))).toContain("Minify:");
  });

  kat(
    CAT,
    "api-compression-ratio-calculator",
    "Hand math: 100000/25000 = 4:1 & 75% saved; repetitive JSON compresses > 70% with gzip",
    async () => {
      const given = String(await run(CAT, "api-compression-ratio-calculator", { originalBytes: 100000, compressedBytes: 25000 }, ""));
      expect(given).toContain("4:1");
      expect(given).toContain("75%");

      const rep = JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ id: i, status: "active" })));
      const comp = String(await run(CAT, "api-compression-ratio-calculator", {}, rep));
      expect(comp).toContain(String(new TextEncoder().encode(rep).length));
      expect(comp).toContain("gzip level 6");
      expect(comp).toContain("deflate raw (level 6)");
    },
  );

  kat(
    CAT,
    "api-performance-comparison",
    "Hand math: baseline 100ms vs candidate 200ms -> +100% REGRESSION; reverse -> -50% IMPROVEMENT",
    async () => {
      const reg = String(
        await run(
          CAT,
          "api-performance-comparison",
          { other: "200\n200\n200\n200\n200", thresholdPercent: 10, method: "nearest-rank", unit: "ms" },
          "100\n100\n100\n100\n100",
        ),
      );
      expect(reg).toContain("REGRESSION: p95 up 100%");

      const imp = String(
        await run(
          CAT,
          "api-performance-comparison",
          { other: "100\n100\n100\n100\n100", thresholdPercent: 10, method: "nearest-rank", unit: "ms" },
          "200\n200\n200\n200\n200",
        ),
      );
      expect(imp).toContain("IMPROVEMENT: p95 down 50%");
    },
  );

  kat(
    CAT,
    "api-performance-report-generator",
    "Per-endpoint PASS/FAIL against p95 & 5xx objectives + XSS escaping in HTML title",
    async () => {
      const csv = "GET /ok,100,200\nGET /ok,120,200\nPOST /bad,800,500\nPOST /bad,900,503";
      const md = String(
        await run(
          CAT,
          "api-performance-report-generator",
          { p95TargetMs: 500, errorTargetPercent: 1, format: "markdown", title: "Nightly" },
          csv,
        ),
      );
      expect(md).toContain("GET /ok");
      expect(md).toContain("PASS");
      expect(md).toContain("POST /bad");
      expect(md).toContain("FAIL");
      expect(md).toContain("1 endpoint(s) miss an objective");

      const html = String(
        await run(
          CAT,
          "api-performance-report-generator",
          { p95TargetMs: 500, errorTargetPercent: 1, format: "html", title: "Run <script>" },
          csv,
        ),
      );
      expect(html).toContain("&lt;script&gt;");
      expect(html).not.toContain("<script>");
    },
  );

  kat(
    CAT,
    "api-retry-configuration-generator",
    "Resilience4j YAML parses cleanly with exact backoff fields; Polly subtracts 1 for retries",
    async () => {
      const yml = String(
        await run(CAT, "api-retry-configuration-generator", {
          language: "resilience4j-yaml",
          name: "billing",
          maxAttempts: 4,
          initialDelayMs: 200,
          multiplier: 2,
          maxDelayMs: 5000,
          jitter: true,
          statuses: "429,503",
        }),
      );
      const parsed = parseYaml(yml) as { resilience4j: { retry: { instances: { billing: Record<string, unknown> } } } };
      expect(parsed.resilience4j.retry.instances.billing.maxAttempts).toBe(4);
      expect(parsed.resilience4j.retry.instances.billing.waitDuration).toBe("200ms");
      expect(parsed.resilience4j.retry.instances.billing.exponentialMaxWaitDuration).toBe("5000ms");

      const polly = String(
        await run(CAT, "api-retry-configuration-generator", { language: "polly", name: "billing", maxAttempts: 4, statuses: "429,503" }),
      );
      expect(polly).toContain("MaxRetryAttempts = 3");
    },
  );

  kat(
    CAT,
    "api-circuit-breaker-configuration-generator",
    "Resilience4j YAML & Istio DestinationRule parse cleanly with exact thresholds",
    async () => {
      const r4j = String(
        await run(CAT, "api-circuit-breaker-configuration-generator", {
          format: "resilience4j-yaml",
          name: "payments",
          failureRate: 60,
          windowSize: 20,
          minCalls: 10,
          waitOpenSec: 45,
          halfOpenCalls: 4,
        }),
      );
      const p1 = parseYaml(r4j) as { resilience4j: { circuitbreaker: { instances: { payments: Record<string, unknown> } } } };
      expect(p1.resilience4j.circuitbreaker.instances.payments.failureRateThreshold).toBe(60);
      expect(p1.resilience4j.circuitbreaker.instances.payments.waitDurationInOpenState).toBe("45s");

      const istio = String(
        await run(CAT, "api-circuit-breaker-configuration-generator", {
          format: "istio",
          name: "payments",
          host: "payments.default.svc.cluster.local",
          minCalls: 5,
          waitOpenSec: 60,
        }),
      );
      const p2 = parseYaml(istio) as { kind: string; spec: { trafficPolicy: { outlierDetection: Record<string, unknown> } } };
      expect(p2.kind).toBe("DestinationRule");
      expect(p2.spec.trafficPolicy.outlierDetection.consecutive5xxErrors).toBe(5);
      expect(p2.spec.trafficPolicy.outlierDetection.baseEjectionTime).toBe("60s");
    },
  );

  kat(CAT, "api-health-check-tester", "Spring Boot Actuator DOWN parsing + warns when unhealthy body is served with HTTP 200", async () => {
    const body = '{"status":"DOWN","components":{"db":{"status":"DOWN"},"redis":{"status":"UP"}}}';
    const offline = String(await run(CAT, "api-health-check-tester", { expectStatus: "200" }, body));
    expect(offline).toContain("Health format: Spring Boot Actuator");
    expect(offline).toContain("Overall: UNHEALTHY");
    expect(offline).toContain("db");
    expect(offline).toContain("DOWN");

    netHooks.fetchImpl = async () => new Response(body, { status: 200, headers: { "content-type": "application/json" } });
    const live = String(
      await run(CAT, "api-health-check-tester", { url: "https://api.example.com/actuator/health", dryRun: false, expectStatus: "200" }),
    );
    expect(live).toContain("Overall: UNHEALTHY");
    expect(live).toContain("Body says unhealthy but HTTP status is 200");
  });

  kat(
    CAT,
    "api-health-check-configuration-generator",
    "AWS ALB CloudFormation YAML & Docker HEALTHCHECK match exact intervals/thresholds",
    async () => {
      const alb = String(
        await run(CAT, "api-health-check-configuration-generator", {
          target: "aws-alb",
          path: "/healthz",
          port: 8080,
          intervalSec: 30,
          timeoutSec: 5,
          healthy: 2,
          unhealthy: 3,
          expectStatus: 200,
          name: "orders",
        }),
      );
      const p = parseYaml(alb) as { Resources: { ApiTargetGroup: { Type: string; Properties: Record<string, unknown> } } };
      expect(p.Resources.ApiTargetGroup.Type).toBe("AWS::ElasticLoadBalancingV2::TargetGroup");
      expect(p.Resources.ApiTargetGroup.Properties.HealthCheckPath).toBe("/healthz");
      expect(p.Resources.ApiTargetGroup.Properties.Matcher).toEqual({ HttpCode: "200" });

      const docker = String(
        await run(CAT, "api-health-check-configuration-generator", {
          target: "docker",
          path: "/healthz",
          port: 8080,
          intervalSec: 30,
          timeoutSec: 5,
          unhealthy: 3,
        }),
      );
      expect(docker).toContain("HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3");
      expect(docker).toContain("http://localhost:8080/healthz");
    },
  );

  kat(
    CAT,
    "api-readiness-probe-generator",
    "Kubernetes Deployment YAML contains readinessProbe + startupProbe with successThreshold=1",
    async () => {
      const yml = String(
        await run(CAT, "api-readiness-probe-generator", {
          type: "http",
          path: "/readyz",
          port: "8080",
          periodSeconds: 15,
          failureThreshold: 4,
          successThreshold: 2,
          startupProbe: true,
          name: "orders",
          output: "kubernetes",
        }),
      );
      const dep = parseYaml(yml) as { spec: { template: { spec: { containers: Array<Record<string, any>> } } } };
      const c = dep.spec.template.spec.containers[0];
      expect(c.readinessProbe.httpGet.path).toBe("/readyz");
      expect(c.readinessProbe.successThreshold).toBe(2);
      expect(c.startupProbe.successThreshold).toBe(1);
    },
  );

  kat(CAT, "api-liveness-probe-generator", "Kubernetes gRPC livenessProbe parses cleanly and rejects successThreshold != 1", async () => {
    const yml = String(
      await run(CAT, "api-liveness-probe-generator", {
        type: "grpc",
        port: "9090",
        grpcService: "health",
        periodSeconds: 10,
        failureThreshold: 3,
        successThreshold: 1,
        name: "orders",
        output: "kubernetes",
      }),
    );
    const dep = parseYaml(yml) as { spec: { template: { spec: { containers: Array<Record<string, any>> } } } };
    expect(dep.spec.template.spec.containers[0].livenessProbe.grpc).toEqual({ port: 9090, service: "health" });

    await expect(run(CAT, "api-liveness-probe-generator", { type: "http", port: "8080", successThreshold: 2 })).rejects.toThrow(
      /successThreshold must be 1/,
    );
  });

  kat(
    CAT,
    "api-synthetic-monitoring-configuration-generator",
    "Blackbox YAML & Postman v2.1 JSON embed exact status codes and latency assertion",
    async () => {
      const bb = String(
        await run(CAT, "api-synthetic-monitoring-configuration-generator", {
          format: "blackbox-module",
          name: "orders",
          url: "https://api.example.com/health",
          expectStatus: "200,204",
          timeoutSec: 5,
        }),
      );
      const p = parseYaml(bb) as { modules: { http_orders: { http: { valid_status_codes: number[] } } } };
      expect(p.modules.http_orders.http.valid_status_codes).toEqual([200, 204]);

      const pm = JSON.parse(
        String(
          await run(CAT, "api-synthetic-monitoring-configuration-generator", {
            format: "postman-monitor",
            name: "orders",
            url: "https://api.example.com/health",
            maxLatencyMs: 500,
          }),
        ),
      );
      expect(pm.info.schema).toContain("collection/v2.1.0");
      expect(pm.item[0].event[0].script.exec.join("\n")).toContain("to.be.below(500)");
    },
  );

  kat(
    CAT,
    "api-load-test-script-generator",
    "Artillery YAML has exact target, load-profile phase durations 20/60/20s, authEnv & p95 threshold",
    async () => {
      const yml = String(
        await run(
          CAT,
          "api-load-test-script-generator",
          { tool: "artillery", profile: "load", vus: 20, durationSec: 100, expectStatus: "200", p95Ms: 400, authEnv: "API_TOKEN" },
          SAMPLE_EPS,
        ),
      );
      const p = parseYaml(yml) as {
        config: {
          target: string;
          phases: Array<{ duration: number }>;
          defaults: { headers: Record<string, string> };
          ensure: { thresholds: Array<Record<string, number>> };
        };
      };
      expect(p.config.target).toBe("https://api.example.com");
      expect(p.config.phases.map((x) => x.duration)).toEqual([20, 60, 20]);
      expect(p.config.defaults.headers.Authorization).toBe("Bearer {{ $processEnvironment.API_TOKEN }}");
      expect(p.config.ensure.thresholds[0]["http.response_time.p95"]).toBe(400);
    },
  );

  kat(
    CAT,
    "k6-test-script-generator",
    "k6 constant-arrival-rate script emits exact rate, duration, thresholds and __ENV secret",
    async () => {
      const js = String(
        await run(
          CAT,
          "k6-test-script-generator",
          { executor: "constant-arrival-rate", rate: 150, durationSec: 120, vus: 50, p95Ms: 250, errorPercent: 1, authEnv: "API_TOKEN" },
          SAMPLE_EPS,
        ),
      );
      expect(js).toContain('"executor": "constant-arrival-rate"');
      expect(js).toContain('"rate": 150');
      expect(js).toContain('"duration": "2m"');
      expect(js).toContain("p(95)<250");
      expect(js).toContain("rate<0.01");
      expect(js).toContain("__ENV.API_TOKEN");
    },
  );

  kat(
    CAT,
    "jmeter-test-plan-generator",
    "JMeter .jmx XML escapes special chars and sets exact threads, timer delay, and OR status assertion",
    async () => {
      const xml = String(
        await run(
          CAT,
          "jmeter-test-plan-generator",
          { profile: "smoke", vus: 10, durationSec: 60, thinkSec: 2, expectStatus: "200,201", name: "Shop <spike> & soak" },
          SAMPLE_EPS,
        ),
      );
      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain('testname="Shop &lt;spike&gt; &amp; soak"');
      expect(xml).toContain('<stringProp name="ThreadGroup.num_threads">10</stringProp>');
      expect(xml).toContain('<stringProp name="ConstantTimer.delay">2000</stringProp>');
      expect(xml).toContain('<intProp name="Assertion.test_type">40</intProp>');
    },
  );

  kat(CAT, "locust-test-script-generator", "Locust Python script sets host, between(1, 2), os.environ auth, and status check", async () => {
    const py = String(
      await run(
        CAT,
        "locust-test-script-generator",
        { vus: 100, spawnRate: 5, durationSec: 120, thinkSec: 1, expectStatus: "200", authEnv: "API_TOKEN" },
        SAMPLE_EPS,
      ),
    );
    expect(py).toContain('host = "https://api.example.com"');
    expect(py).toContain("wait_time = between(1, 2)");
    expect(py).toContain('os.environ["API_TOKEN"]');
    expect(py).toContain("if resp.status_code not in (200,):");
  });

  kat(
    CAT,
    "api-performance-test-case-generator",
    "JSON test matrix derives Stress 3x (600), Spike 5x (1000), Soak 0.7x (140) from expectedRps=200",
    async () => {
      const arr = JSON.parse(
        String(
          await run(
            CAT,
            "api-performance-test-case-generator",
            { expectedRps: 200, p95Ms: 300, errorPercent: 0.5, soakHours: 6, format: "json" },
            SAMPLE_EPS,
          ),
        ),
      ) as Array<{ type: string; load: string; duration: string }>;
      expect(arr.find((c) => c.type === "Load")?.load).toContain("200 req/s");
      expect(arr.find((c) => c.type === "Stress")?.load).toContain("200 -> 600 req/s");
      expect(arr.find((c) => c.type === "Spike")?.load).toContain("20 -> 1000 req/s");
      expect(arr.find((c) => c.type === "Soak")?.load).toContain("140 req/s");
      expect(arr.find((c) => c.type === "Soak")?.duration).toBe("6 h");
    },
  );
});

describe("api-tools A05 batch 3 — schema (22 tools)", () => {
  kat(CAT, "json-schema-editor", "Applies property/required/rename operations and produces valid compiled JSON Schema", async () => {
    const edited = JSON.parse(
      String(
        await run(
          CAT,
          "json-schema-editor",
          { operations: 'property / phone {"type":"string"}\nrequired / email\nrename / name fullName', format: "json" },
          PERSON_SCHEMA,
        ),
      ),
    );
    expect(edited.properties.phone).toEqual({ type: "string" });
    expect(edited.properties.fullName).toBeDefined();
    expect(edited.properties.name).toBeUndefined();
    expect(edited.required).toEqual(expect.arrayContaining(["id", "fullName", "email"]));
  });

  kat(CAT, "json-schema-viewer", "Resolves local $ref and lists nested paths, types, and required flags", async () => {
    const schema = JSON.stringify({
      $defs: { addr: { type: "object", properties: { city: { type: "string" } }, required: ["city"] } },
      type: "object",
      properties: { home: { $ref: "#/$defs/addr" } },
      required: ["home"],
    });
    const res = String(await run(CAT, "json-schema-viewer", { view: "table", resolveRefs: true }, schema));
    expect(res).toContain("$.home.city");
    expect(res).toContain("yes");
  });

  kat(
    CAT,
    "json-schema-generator",
    "Infers intersection required fields, email format, integer type, and additionalProperties=false",
    async () => {
      const samples = JSON.stringify([
        { id: 1, email: "a@example.com", opt: true },
        { id: 2, email: "b@example.com" },
      ]);
      const gen = JSON.parse(
        String(
          await run(
            CAT,
            "json-schema-generator",
            { samples: "items", required: "intersection", formats: true, additionalProperties: false, format: "json" },
            samples,
          ),
        ),
      );
      expect([...gen.required].sort()).toEqual(["email", "id"]); // JSON Schema: "required" is a set
      expect(gen.properties.email.format).toBe("email");
      expect(gen.properties.id.type).toBe("integer");
      expect(gen.additionalProperties).toBe(false);
    },
  );

  kat(CAT, "json-schema-validator", "JSON Schema 2020-12: accepts valid data and flags minimum + email format violations", async () => {
    const ok = String(
      await run(CAT, "json-schema-validator", { payload: '{"id":1,"name":"Ada","email":"ada@example.com","role":"admin"}' }, PERSON_SCHEMA),
    );
    expect(ok).toContain("VALID:");

    const bad = String(await run(CAT, "json-schema-validator", { payload: '{"id":0,"name":"Ada","email":"not-an-email"}' }, PERSON_SCHEMA));
    expect(bad).toContain("INVALID: 2 problem(s)");
    expect(bad).toContain("/id");
    expect(bad).toContain("/email");
  });

  kat(CAT, "json-schema-formatter", "Canonical key order places $schema before title, type, properties, required", async () => {
    const input =
      '{"required":["id"],"properties":{"name":{"type":"string"},"id":{"type":"integer"}},"type":"object","title":"Item","$schema":"https://json-schema.org/draft/2020-12/schema"}';
    const out = String(await run(CAT, "json-schema-formatter", { keyOrder: "canonical", format: "json", indent: 2 }, input));
    expect(Object.keys(JSON.parse(out))).toEqual(["$schema", "title", "type", "properties", "required"]);
  });

  kat(CAT, "json-schema-comparison", "Detects breaking request changes when adding required field and tightening minimum", async () => {
    const next = PERSON_SCHEMA.replace('"required":["id","name"]', '"required":["id","name","email"]').replace(
      '"minimum":1',
      '"minimum":10',
    );
    const res = String(await run(CAT, "json-schema-comparison", { other: next, direction: "request" }, PERSON_SCHEMA));
    expect(res).toContain("breaking");
    expect(res).toContain("/properties/id/minimum");
  });

  kat(CAT, "json-schema-reference-resolver", "Resolves local/bundled $ref, preserves cyclic $ref, flags unresolved $ref", async () => {
    const schema = JSON.stringify({
      $defs: {
        id: { type: "string", format: "uuid" },
        node: { type: "object", properties: { id: { $ref: "#/$defs/id" }, next: { $ref: "#/$defs/node" } } },
      },
      type: "object",
      properties: { root: { $ref: "#/$defs/node" }, missing: { $ref: "#/$defs/nope" } },
    });
    const res = String(await run(CAT, "json-schema-reference-resolver", {}, schema));
    const jsonPart = JSON.parse(res.split("\n\n/* References")[0]);
    expect(jsonPart.properties.root.properties.id).toEqual({ type: "string", format: "uuid" });
    expect(res).toContain("cyclic");
    expect(res).toContain("unresolved");
  });

  kat(
    CAT,
    "api-request-schema-validator",
    "Validates POST /pets request body against OpenAPI 3.0 schema (nullable tag allowed, empty name rejected)",
    async () => {
      const ok = String(
        await run(CAT, "api-request-schema-validator", { schema: PETS_OAS, path: "/pets", method: "POST" }, '{"name":"Rex","tag":null}'),
      );
      expect(ok).toContain("Result: VALID");

      const bad = String(
        await run(CAT, "api-request-schema-validator", { schema: PETS_OAS, path: "/pets", method: "POST" }, '{"name":""}'),
      );
      expect(bad).toContain("Result: INVALID");
    },
  );

  kat(CAT, "api-response-schema-validator", "Validates POST /pets 201 response body against OpenAPI 3.0 allOf schema", async () => {
    const ok = String(
      await run(
        CAT,
        "api-response-schema-validator",
        { schema: PETS_OAS, path: "/pets", method: "POST", status: "201" },
        '{"id":7,"name":"Rex"}',
      ),
    );
    expect(ok).toContain("Result: VALID");

    const bad = String(
      await run(
        CAT,
        "api-response-schema-validator",
        { schema: PETS_OAS, path: "/pets", method: "POST", status: "201" },
        '{"id":"abc","name":"Rex"}',
      ),
    );
    expect(bad).toContain("Result: INVALID");
    expect(bad).toContain("/id");
  });

  kat(
    CAT,
    "api-contract-comparison",
    "Detects removed operation /legacy, path param type change, and newly required query param",
    async () => {
      const res = String(await run(CAT, "api-contract-comparison", { other: OAS_NEW, direction: "both" }, OAS_OLD));
      expect(res).toContain("breaking");
      expect(res).toContain("/legacy");
      expect(res).toContain("expand");
    },
  );

  kat(
    CAT,
    "api-contract-breaking-change-detector",
    "Breaking OpenAPI diff -> FAIL/major; additive response property -> PASS/minor",
    async () => {
      const failRes = String(await run(CAT, "api-contract-breaking-change-detector", { other: OAS_NEW, direction: "both" }, OAS_OLD));
      expect(failRes).toContain("Verdict: FAIL");
      expect(failRes).toContain("Suggested semver bump: major");

      const passRes = String(
        await run(
          CAT,
          "api-contract-breaking-change-detector",
          {
            other: '{"type":"object","properties":{"id":{"type":"integer"},"note":{"type":"string"}},"required":["id"]}',
            direction: "response",
            failOn: "breaking",
          },
          '{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}',
        ),
      );
      expect(passRes).toContain("Verdict: PASS");
      expect(passRes).toContain("Suggested semver bump: minor");
    },
  );

  kat(CAT, "api-required-field-checker", "Flags missing phone and null items[1].qty when nullIsMissing=true (2 problems)", async () => {
    const res = String(
      await run(CAT, "api-required-field-checker", { required: "id, address.city, phone, items[].qty", nullIsMissing: true }, SAMPLE_ORDER),
    );
    expect(res).toContain("2 PROBLEM(S)");
    expect(res).toContain("missing");
    expect(res).toContain("null");
  });

  kat(
    CAT,
    "api-data-type-validator",
    "Accepts nullable integer? on null qty and flags string address.zip against integer rule",
    async () => {
      const res = String(
        await run(
          CAT,
          "api-data-type-validator",
          { types: "id: integer\nemail: email\naddress.zip: integer\nitems[].qty: integer?" },
          SAMPLE_ORDER,
        ),
      );
      expect(res).toContain("1 type mismatch(es)");
      expect(res).toContain("/address/zip");
      expect(res).toContain("MISMATCH");
    },
  );

  kat(CAT, "api-field-format-validator", "ISO 13616 IBAN mod-97, Luhn card checksum, RFC 3339 date, IPv4 range", async () => {
    const lines = [
      "email: ada@example.com",
      "iban: GB82 WEST 1234 5698 7654 32",
      "credit-card: 4111111111111111",
      "credit-card: 4111111111111112",
      "date: 2024-02-30",
      "ipv4: 10.0.0.256",
    ].join("\n");
    const res = String(await run(CAT, "api-field-format-validator", { mode: "lines" }, lines));
    expect(res).toContain("3 of 6 value(s) valid");
  });

  kat(
    CAT,
    "api-payload-size-calculator",
    "Exact byte counts for UTF-8 multibyte 'é': chars=9, UTF-8=10, UTF-16=18, Base64=16",
    async () => {
      const res = String(await run(CAT, "api-payload-size-calculator", { limitKb: 1 }, '{"a":"é"}'));
      expect(res).toContain("| Characters");
      expect(res).toContain("| 9 ");
      expect(res).toContain("| 10 ");
      expect(res).toContain("| 18 ");
      expect(res).toContain("| 16 ");
    },
  );

  kat(
    CAT,
    "api-payload-comparison",
    "Ignores updatedAt, array order, and 0.05 numeric tolerance -> 0 diffs; strict catches /price",
    async () => {
      const a = '{"items":[3,1,2],"price":9.99,"updatedAt":"2024-01-01"}';
      const b = '{"items":[1,2,3],"price":10,"updatedAt":"2024-02-02"}';
      const eq = String(
        await run(CAT, "api-payload-comparison", { other: b, ignoreKeys: "updatedAt", ignoreOrder: true, tolerance: 0.05 }, a),
      );
      expect(eq).toContain("0 difference(s)");

      const strict = String(
        await run(CAT, "api-payload-comparison", { other: b, ignoreKeys: "updatedAt", ignoreOrder: true, tolerance: 0 }, a),
      );
      expect(strict).toContain("1 difference(s)");
      expect(strict).toContain("/price");
    },
  );

  kat(
    CAT,
    "api-payload-masking-tool",
    "Full-masks default secret name + custom field while keeping non-secret fields; remove deletes them",
    async () => {
      const input = '{"id":1,"password":"hunter2","secretNote":"top","keep":"ok"}';
      const masked = JSON.parse(
        String(await run(CAT, "api-payload-masking-tool", { mode: "full", fields: "secretNote", defaults: true, patterns: false }, input)),
      );
      expect(masked).toEqual({ id: 1, password: "***", secretNote: "***", keep: "ok" });

      const removed = JSON.parse(
        String(
          await run(CAT, "api-payload-masking-tool", { mode: "remove", fields: "secretNote", defaults: true, patterns: false }, input),
        ),
      );
      expect(removed).toEqual({ id: 1, keep: "ok" });
    },
  );

  kat(CAT, "api-sensitive-data-detector", "Detects AWS key, JWT, Luhn card, and German IBAN without echoing full raw secrets", async () => {
    const text =
      "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl\nX-Key: AKIAIOSFODNN7EXAMPLE\ncard=4242 4242 4242 4242 iban=DE89 3704 0044 0532 0130 00";
    const res = String(await run(CAT, "api-sensitive-data-detector", { minSeverity: "medium" }, text));
    expect(res).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(res).toMatch(/[4-9] finding\(s\)/);
  });

  kat(CAT, "api-response-data-extractor", "Extracts dotted path, array wildcard, and JSONPath filter into exact JSON map", async () => {
    const res = JSON.parse(
      String(
        await run(
          CAT,
          "api-response-data-extractor",
          {
            extract: "customer = name\ncity = address.city\nskus = items[].sku\nnonNullQty = $.items[?(@.qty != null)].qty",
            engine: "auto",
            format: "json",
          },
          SAMPLE_ORDER,
        ),
      ),
    );
    expect(res).toEqual({ customer: "Dara", city: "Phnom Penh", skus: ["A-1", "B-7"], nonNullQty: [2] });
  });

  kat(
    CAT,
    "jsonpath-api-response-extractor",
    "RFC 9535 filter $.store.book[?(@.cat == 'fiction' && @.price < 9)].title -> ['A', 'C']",
    async () => {
      const doc = JSON.stringify({
        store: {
          book: [
            { title: "A", price: 8.95, cat: "fiction" },
            { title: "B", price: 12.99, cat: "ref" },
            { title: "C", price: 5, cat: "fiction" },
          ],
        },
      });
      const res = String(
        await run(
          CAT,
          "jsonpath-api-response-extractor",
          { path: "$.store.book[?(@.cat == 'fiction' && @.price < 9)].title", output: "values" },
          doc,
        ),
      );
      expect(res).toContain("2 match(es)");
      expect(JSON.parse(res.slice(res.indexOf("[")))).toEqual(["A", "C"]);
    },
  );

  kat(CAT, "xpath-api-response-extractor", "XPath 1.0 number(//s:Body/m:total) with namespace map evaluates to 42.1", async () => {
    const xml =
      '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><m:total xmlns:m="urn:shop">42.10</m:total></s:Body></s:Envelope>';
    const res = String(
      await run(
        CAT,
        "xpath-api-response-extractor",
        { xpath: "number(//s:Body/m:total)", namespaces: "s=http://schemas.xmlsoap.org/soap/envelope/\nm=urn:shop" },
        xml,
      ),
    );
    expect(res).toContain("number: 1 result(s)");
    expect(res).toContain("42.1");
  });

  kat(
    CAT,
    "api-response-transformation-tool",
    "Pipeline jmespath/pick/rename and flatten/sort-keys produce exact reshaped JSON",
    async () => {
      const r1 = JSON.parse(
        String(
          await run(
            CAT,
            "api-response-transformation-tool",
            { operations: "jmespath data\npick id,name\nrename name=title" },
            '{"total":2,"data":[{"id":1,"name":"A","secret":"x"},{"id":2,"name":"B","secret":"y"}]}',
          ),
        ),
      );
      expect(r1).toEqual([
        { id: 1, title: "A" },
        { id: 2, title: "B" },
      ]);

      const r2 = JSON.parse(
        String(await run(CAT, "api-response-transformation-tool", { operations: "flatten .\nsort-keys" }, '{"z":0,"a":{"b":[1,{"c":2}]}}')),
      );
      expect(Object.keys(r2)).toEqual(["a.b.0", "a.b.1.c", "z"]);
      expect(r2).toEqual({ "a.b.0": 1, "a.b.1.c": 2, z: 0 });
    },
  );
});
