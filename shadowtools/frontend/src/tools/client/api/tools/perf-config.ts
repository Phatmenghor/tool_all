/* API Tools, performance group: resilience and monitoring configuration generators (retry, circuit breaker, health check tester and
 * generators, readiness / liveness probes, synthetic monitoring). Every YAML output is built from objects and serialized with `yaml`,
 * so user values can never inject keys; code outputs escape every user value for the target language. */
import { stringify } from "yaml";
import { Opts } from "../../shared/opts";
import { defineTool, fail, fromBoth, fromForm, out, type ApiToolMap } from "../core/spec";
import { ar, bo, box, longText, nu, parseDoc, pretty, se, table, tx } from "../core/an-kit";
import { parseHttpUrl } from "../core/request";
import { buildRequest, executeRequest, netOptions } from "../core/net-tool";
import { isFailure } from "../core/send";
import { unsafeRegex } from "../core/an-kit";

const yaml = (v: unknown): string => stringify(v, { lineWidth: 0 });
const NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{0,62}$/;
const ident = (o: Opts, name: string, def: string): string => {
  const v = (o.str(name, def, false, null, 100) ?? def).trim();
  if (!NAME_RE.test(v))
    fail(
      "INVALID_OPTION",
      [
        "{n} must start with a letter and contain only letters, digits, - and _ (max 63).",
        "{n} ត្រូវចាប់ផ្ដើមដោយអក្សរ ហើយមានតែអក្សរ លេខ - និង _ (អតិបរមា 63)។",
      ],
      { n: name },
    );
  return v;
};
const javaId = (s: string): string => s.replace(/[^A-Za-z0-9]/g, "_");
const PATH_RE = /^\/[A-Za-z0-9._~/%:@+=,?&-]*$/;
const pathOf = (o: Opts, def = "/health"): string => {
  const v = (o.str("path", def, false, null, 300) ?? def).trim();
  if (!PATH_RE.test(v))
    fail("INVALID_OPTION", [
      "path must start with / and use only URL-safe characters (letters, digits and ._~/%:@+=,?&-).",
      "path ត្រូវចាប់ផ្ដើមដោយ / ហើយប្រើតែតួអក្សរសុវត្ថិភាព URL (អក្សរ លេខ និង ._~/%:@+=,?&-)។",
    ]);
  return v;
};
const statusList = (s: string): number[] => {
  const l = s
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (!l.length || l.some((n) => !Number.isInteger(n) || n < 100 || n > 599))
    fail("INVALID_OPTION", [
      "Status codes must be integers between 100 and 599, separated by commas.",
      "status code ត្រូវតែជាចំនួនគត់ចន្លោះ 100 ដល់ 599 បំបែកដោយក្បៀស។",
    ]);
  return [...new Set(l)];
};
const javaStr = (s: string): string => JSON.stringify(s);

const LANGS = ["spring-retry", "resilience4j-yaml", "resilience4j-java", "polly", "axios-retry", "go"] as const;

export const PERF_CONFIG_TOOLS: ApiToolMap = {
  "api-retry-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត configuration retry API",
    desc: [
      "Generates retry configuration with exponential backoff and jitter for Spring Retry, Resilience4j (YAML or Java), Polly v8 (C#), axios-retry (JavaScript) or plain Go, retrying only the status codes and exceptions you list.",
      "បង្កើត configuration retry ជាមួយ exponential backoff និង jitter សម្រាប់ Spring Retry, Resilience4j (YAML ឬ Java), Polly v8 (C#), axios-retry (JavaScript) ឬ Go ធម្មតា ដោយ retry តែ status code និង exception ដែលអ្នករាយ។",
    ],
    use: [
      "Add safe retries to a client without hand-writing the backoff maths; pair it with the backoff calculator to preview delays.",
      "បន្ថែម retry សុវត្ថិភាពទៅ client ដោយមិនសរសេរគណិតវិទ្យា backoff ដោយដៃ ប្រើជាមួយ calculator backoff ដើម្បីមើលពេលរង់ចាំជាមុន។",
    ],
    kind: "generator",
    options: [
      se("language", LANGS, "resilience4j-yaml", "Target library or language.", "បណ្ណាល័យ ឬភាសាគោលដៅ។"),
      tx(
        "name",
        "orders-api",
        "Name of the retry instance / client (letters, digits, - and _).",
        "ឈ្មោះ instance retry / client (អក្សរ លេខ - និង _)។",
      ),
      nu("maxAttempts", 4, 1, 20, "Total attempts including the first call.", "ចំនួនការព្យាយាមសរុបរួមទាំងការហៅដំបូង។"),
      nu("initialDelayMs", 200, 1, 600000, "Delay before the first retry (ms).", "ពេលរង់ចាំមុន retry ដំបូង (ms)។"),
      nu("multiplier", 2, 1, 10, "Backoff multiplier per retry.", "កត្តាគុណ backoff ក្នុងមួយ retry។"),
      nu("maxDelayMs", 5000, 1, 3600000, "Maximum delay between attempts (ms).", "ពេលរង់ចាំអតិបរមារវាងការព្យាយាម (ms)។"),
      bo("jitter", true, "Randomize delays to avoid retry storms.", "ធ្វើឲ្យពេលរង់ចាំចៃដន្យដើម្បីជៀសវាង retry storm។"),
      tx("statuses", "429,502,503,504", "HTTP status codes to retry, comma separated.", "HTTP status code ដែលត្រូវ retry បំបែកដោយក្បៀស។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { language: "go", name: "payments", maxAttempts: 5, jitter: false, statuses: "500,503" } },
    ],
    limits: [
      "Retry only idempotent operations (GET, PUT, DELETE) or requests with an idempotency key; retrying POST can duplicate side effects. Polly and axios-retry count retries, not attempts, so the generator subtracts one.",
      "retry តែប្រតិបត្តិការ idempotent (GET PUT DELETE) ឬសំណើដែលមាន idempotency key ការ retry POST អាចបង្ករផលប៉ះពាល់ស្ទួន។ Polly និង axios-retry រាប់ retry មិនមែនការព្យាយាមទេ ដូច្នេះ generator ដក 1។",
    ],
    related: ["api-exponential-backoff-calculator", "api-gateway-retry-generator", "api-circuit-breaker-configuration-generator"],
    ui: { outputLanguage: "code" },
    run: fromForm((o) => {
      const lang = o.choice("language", LANGS, "resilience4j-yaml");
      const name = ident(o, "name", "orders-api");
      const attempts = o.int("maxAttempts", 4, 1, 20);
      const delay = o.int("initialDelayMs", 200, 1);
      const mult = o.num("multiplier", 2, 1, 10);
      const cap = o.int("maxDelayMs", 5000, 1);
      const jitter = o.bool("jitter", true);
      const st = statusList(o.str("statuses", "429,502,503,504") ?? "");
      let code: string;
      let file: string;
      if (lang === "spring-retry") {
        file = `${javaId(name)}Client.java`;
        code = `import org.springframework.retry.annotation.Backoff;
import org.springframework.retry.annotation.EnableRetry;
import org.springframework.retry.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

// Add @EnableRetry to a @Configuration class and spring-retry + spring-boot-starter-aop to the build.
@Service
public class ${javaId(name)}Client {

    // Retries I/O failures and 5xx answers. Statuses to retry (also 429): ${st.join(", ")}
    // For other statuses throw a dedicated exception from your client and list it in retryFor.
    @Retryable(
            retryFor = {ResourceAccessException.class, HttpServerErrorException.class},
            maxAttempts = ${attempts},
            backoff = @Backoff(delay = ${delay}, multiplier = ${mult}, maxDelay = ${cap}, random = ${jitter}))
    public String call() {
        // perform the HTTP call here
        return "";
    }
}
`;
      } else if (lang === "resilience4j-yaml") {
        file = "application.yml";
        code = yaml({
          resilience4j: {
            retry: {
              instances: {
                [name]: {
                  maxAttempts: attempts,
                  waitDuration: `${delay}ms`,
                  enableExponentialBackoff: true,
                  exponentialBackoffMultiplier: mult,
                  exponentialMaxWaitDuration: `${cap}ms`,
                  ...(jitter ? { enableRandomizedWait: true, randomizedWaitFactor: 0.5 } : {}),
                  retryExceptions: [
                    "java.io.IOException",
                    "java.util.concurrent.TimeoutException",
                    "org.springframework.web.client.HttpServerErrorException",
                  ],
                },
              },
            },
          },
        });
        code += `# Use with @Retry(name = "${name}") on a Spring bean method.\n# HTTP statuses to retry (${st.join(", ")}) need an exception per status or a retryOnResultPredicate class; they cannot be set in YAML alone.\n`;
      } else if (lang === "resilience4j-java") {
        file = `${javaId(name)}Retry.java`;
        code = `import io.github.resilience4j.core.IntervalFunction;
import io.github.resilience4j.retry.Retry;
import io.github.resilience4j.retry.RetryConfig;
import java.io.IOException;
import java.time.Duration;
import java.util.Set;
import java.util.concurrent.TimeoutException;

public final class ${javaId(name)}Retry {
    private static final Set<Integer> RETRY_STATUS = Set.of(${st.join(", ")});

    public static Retry create() {
        RetryConfig config = RetryConfig.<Integer>custom()
                .maxAttempts(${attempts})
                .intervalFunction(${jitter ? `IntervalFunction.ofExponentialRandomBackoff(Duration.ofMillis(${delay}), ${mult}, 0.5, Duration.ofMillis(${cap}))` : `IntervalFunction.ofExponentialBackoff(Duration.ofMillis(${delay}), ${mult}, Duration.ofMillis(${cap}))`})
                .retryExceptions(IOException.class, TimeoutException.class)
                .retryOnResult(RETRY_STATUS::contains) // the decorated call returns the HTTP status code
                .build();
        return Retry.of(${javaStr(name)}, config);
    }
}
`;
      } else if (lang === "polly") {
        file = "RetryPipeline.cs";
        code = `using System.Linq;
using System.Net;
using System.Net.Http;
using Polly;
using Polly.Retry;

// Polly v8: MaxRetryAttempts counts retries, so ${attempts} attempts = ${attempts - 1} retries.
// Polly's exponential backoff always doubles the delay${mult !== 2 ? ` (your multiplier ${mult} is not configurable here; use DelayGenerator for a custom curve)` : ""}.
var retryStatuses = new[] { ${st.join(", ")} };

ResiliencePipeline<HttpResponseMessage> pipeline = new ResiliencePipelineBuilder<HttpResponseMessage>()
    .AddRetry(new RetryStrategyOptions<HttpResponseMessage>
    {
        MaxRetryAttempts = ${attempts - 1},
        Delay = TimeSpan.FromMilliseconds(${delay}),
        MaxDelay = TimeSpan.FromMilliseconds(${cap}),
        BackoffType = DelayBackoffType.Exponential,
        UseJitter = ${jitter},
        ShouldHandle = new PredicateBuilder<HttpResponseMessage>()
            .Handle<HttpRequestException>()
            .Handle<TimeoutException>()
            .HandleResult(r => retryStatuses.Contains((int)r.StatusCode)),
    })
    .Build();
`;
      } else if (lang === "axios-retry") {
        file = "retry-client.js";
        code = `import axios from "axios";
import axiosRetry from "axios-retry";

const client = axios.create({ baseURL: process.env.API_BASE_URL });
const RETRY_STATUS = new Set([${st.join(", ")}]);
const IDEMPOTENT = new Set(["get", "head", "options", "put", "delete"]);

// axios-retry counts retries: ${attempts} attempts = ${attempts - 1} retries.
axiosRetry(client, {
  retries: ${attempts - 1},
  retryDelay: (retryCount) => {
    const ceiling = Math.min(${cap}, ${delay} * ${mult} ** (retryCount - 1));
    return ${jitter ? "Math.random() * ceiling" : "ceiling"};
  },
  retryCondition: (error) =>
    IDEMPOTENT.has((error.config?.method ?? "").toLowerCase()) &&
    (axiosRetry.isNetworkError(error) || RETRY_STATUS.has(error.response?.status ?? 0)),
});

export default client;
`;
      } else {
        file = "retry.go";
        code = `package retryclient

import (
	"fmt"
	"io"
	"math"
	"math/rand"
	"net/http"
	"time"
)

const (
	maxAttempts = ${attempts}
	baseDelay   = ${delay} * time.Millisecond
	maxDelay    = ${cap} * time.Millisecond
	factor      = ${Number.isInteger(mult) ? mult.toFixed(1) : mult}
)

var retryStatus = map[int]bool{${st.map((s) => `${s}: true`).join(", ")}}

func backoff(attempt int) time.Duration {
	ceiling := math.Min(float64(maxDelay), float64(baseDelay)*math.Pow(factor, float64(attempt)))
	${jitter ? "return time.Duration(rand.Float64() * ceiling) // full jitter" : "return time.Duration(ceiling)"}
}

// DoWithRetry calls build for every attempt so request bodies are recreated; only use it for idempotent requests.
func DoWithRetry(client *http.Client, build func() (*http.Request, error)) (*http.Response, error) {
	var lastErr error
	for attempt := 0; attempt < maxAttempts; attempt++ {
		req, err := build()
		if err != nil {
			return nil, err
		}
		resp, err := client.Do(req)
		if err == nil && !retryStatus[resp.StatusCode] {
			return resp, nil
		}
		if err != nil {
			lastErr = err
		} else {
			lastErr = fmt.Errorf("retryable status %d", resp.StatusCode)
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
		}
		if attempt < maxAttempts-1 {
			time.Sleep(backoff(attempt))
		}
	}
	return nil, fmt.Errorf("giving up after %d attempts: %w", maxAttempts, lastErr)
}
`;
      }
      return out(code, file, "text/plain", { language: lang, attempts });
    }),
  }),

  "api-circuit-breaker-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត configuration circuit breaker API",
    desc: [
      "Generates a circuit breaker configuration for Resilience4j (YAML or Java), Polly v8, Hystrix-style properties or an Istio DestinationRule with outlier detection, from failure-rate, slow-call, window and wait settings.",
      "បង្កើត configuration circuit breaker សម្រាប់ Resilience4j (YAML ឬ Java) Polly v8 properties ស្ទីល Hystrix ឬ Istio DestinationRule ជាមួយ outlier detection ពីការកំណត់អត្រាបរាជ័យ slow-call window និងពេលរង់ចាំ។",
    ],
    use: [
      "Stop hammering a failing dependency and fail fast until it recovers.",
      "ឈប់វាយប្រហារ dependency ដែលបរាជ័យ ហើយបរាជ័យលឿនរហូតដល់វាងើបឡើងវិញ។",
    ],
    kind: "generator",
    options: [
      se(
        "format",
        ["resilience4j-yaml", "resilience4j-java", "polly", "hystrix", "istio"],
        "resilience4j-yaml",
        "Target library or platform.",
        "បណ្ណាល័យ ឬ platform គោលដៅ។",
      ),
      tx(
        "name",
        "payments",
        "Name of the breaker / command / service (letters, digits, - and _).",
        "ឈ្មោះ breaker / command / សេវា (អក្សរ លេខ - និង _)។",
      ),
      nu("failureRate", 50, 1, 100, "Failure rate (percent) that opens the breaker.", "អត្រាបរាជ័យ (ភាគរយ) ដែលបើក breaker។"),
      nu("slowCallMs", 2000, 1, 3600000, "A call slower than this counts as slow (ms).", "ការហៅយឺតជាងនេះរាប់ជាយឺត (ms)។"),
      nu(
        "slowCallRate",
        100,
        1,
        100,
        "Slow-call rate (percent) that opens the breaker (100 = off in practice).",
        "អត្រាការហៅយឺត (ភាគរយ) ដែលបើក breaker (100 = ជាក់ស្តែងបិទ)។",
      ),
      se(
        "windowType",
        ["COUNT_BASED", "TIME_BASED"],
        "COUNT_BASED",
        "Sliding window by number of calls or by seconds.",
        "បង្អួចរអិលតាមចំនួនការហៅ ឬតាមវិនាទី។",
      ),
      nu("windowSize", 20, 2, 10000, "Window size (calls or seconds).", "ទំហំបង្អួច (ការហៅ ឬវិនាទី)។"),
      nu("minCalls", 10, 2, 10000, "Minimum calls before the rate is evaluated.", "ការហៅអប្បបរមាមុនវាយតម្លៃអត្រា។"),
      nu("waitOpenSec", 30, 1, 86400, "Seconds to stay open before trying again.", "វិនាទីនៅបើកមុនព្យាយាមម្តងទៀត។"),
      nu("halfOpenCalls", 5, 1, 1000, "Trial calls allowed in the half-open state.", "ការហៅសាកល្បងដែលអនុញ្ញាតក្នុងស្ថានភាព half-open។"),
      tx(
        "host",
        "payments.default.svc.cluster.local",
        "Istio only: the service host of the DestinationRule.",
        "Istio តែប៉ុណ្ណោះ៖ host សេវានៃ DestinationRule។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { format: "istio", name: "payments", minCalls: 5, waitOpenSec: 60, windowSize: 10 } },
    ],
    limits: [
      "Istio outlier detection ejects unhealthy endpoints from the load-balancing pool; it is related to, but not identical with, a client-side circuit breaker. Tune the numbers against real traffic.",
      "outlier detection របស់ Istio បណ្តេញ endpoint មិនល្អចេញពី pool load-balancing វាទាក់ទង ប៉ុន្តែមិនដូច circuit breaker ខាង client ទេ។ កែតួលេខតាមចរាចរណ៍ពិត។",
    ],
    related: ["api-retry-configuration-generator", "api-gateway-health-check-generator"],
    ui: { outputLanguage: "code" },
    run: fromForm((o) => {
      const f = o.choice("format", ["resilience4j-yaml", "resilience4j-java", "polly", "hystrix", "istio"] as const, "resilience4j-yaml");
      const name = ident(o, "name", "payments");
      const fr = o.num("failureRate", 50, 1, 100);
      const slowMs = o.int("slowCallMs", 2000, 1);
      const slowRate = o.num("slowCallRate", 100, 1, 100);
      const wt = o.choice("windowType", ["COUNT_BASED", "TIME_BASED"] as const, "COUNT_BASED");
      const ws = o.int("windowSize", 20, 2);
      const minCalls = Math.min(o.int("minCalls", 10, 2), wt === "COUNT_BASED" ? ws : 10000);
      const wait = o.int("waitOpenSec", 30, 1);
      const half = o.int("halfOpenCalls", 5, 1);
      let code: string;
      let file: string;
      if (f === "resilience4j-yaml") {
        file = "application.yml";
        code = yaml({
          resilience4j: {
            circuitbreaker: {
              instances: {
                [name]: {
                  registerHealthIndicator: true,
                  slidingWindowType: wt,
                  slidingWindowSize: ws,
                  minimumNumberOfCalls: minCalls,
                  failureRateThreshold: fr,
                  slowCallDurationThreshold: `${slowMs}ms`,
                  slowCallRateThreshold: slowRate,
                  waitDurationInOpenState: `${wait}s`,
                  permittedNumberOfCallsInHalfOpenState: half,
                  automaticTransitionFromOpenToHalfOpenEnabled: true,
                },
              },
            },
          },
        });
        code += `# Use with @CircuitBreaker(name = "${name}", fallbackMethod = "fallback") on a Spring bean method.\n`;
      } else if (f === "resilience4j-java") {
        file = `${javaId(name)}Breaker.java`;
        code = `import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import java.time.Duration;

public final class ${javaId(name)}Breaker {
    public static CircuitBreaker create() {
        CircuitBreakerConfig config = CircuitBreakerConfig.custom()
                .slidingWindowType(CircuitBreakerConfig.SlidingWindowType.${wt})
                .slidingWindowSize(${ws})
                .minimumNumberOfCalls(${minCalls})
                .failureRateThreshold(${fr}f)
                .slowCallDurationThreshold(Duration.ofMillis(${slowMs}))
                .slowCallRateThreshold(${slowRate}f)
                .waitDurationInOpenState(Duration.ofSeconds(${wait}))
                .permittedNumberOfCallsInHalfOpenState(${half})
                .automaticTransitionFromOpenToHalfOpenEnabled(true)
                .build();
        return CircuitBreaker.of(${javaStr(name)}, config);
    }
}
`;
      } else if (f === "polly") {
        file = "BreakerPipeline.cs";
        code = `using System.Net.Http;
using Polly;
using Polly.CircuitBreaker;

// Polly v8 samples failures over a time window (SamplingDuration), so the window size is read as seconds.
ResiliencePipeline<HttpResponseMessage> pipeline = new ResiliencePipelineBuilder<HttpResponseMessage>()
    .AddCircuitBreaker(new CircuitBreakerStrategyOptions<HttpResponseMessage>
    {
        FailureRatio = ${fr / 100},
        SamplingDuration = TimeSpan.FromSeconds(${wt === "TIME_BASED" ? ws : Math.max(ws, 10)}),
        MinimumThroughput = ${minCalls},
        BreakDuration = TimeSpan.FromSeconds(${wait}),
        ShouldHandle = new PredicateBuilder<HttpResponseMessage>()
            .Handle<HttpRequestException>()
            .HandleResult(r => (int)r.StatusCode >= 500),
    })
    .Build();
`;
      } else if (f === "hystrix") {
        file = "application.properties";
        const k = `hystrix.command.${name}`;
        code = `# Hystrix is in maintenance mode; these keys are for Spring Cloud Netflix Hystrix and compatible clones.\n${k}.circuitBreaker.requestVolumeThreshold=${minCalls}\n${k}.circuitBreaker.errorThresholdPercentage=${Math.round(fr)}\n${k}.circuitBreaker.sleepWindowInMilliseconds=${wait * 1000}\n${k}.execution.isolation.thread.timeoutInMilliseconds=${slowMs}\n${k}.metrics.rollingStats.timeInMilliseconds=${(wt === "TIME_BASED" ? ws : 10) * 1000}\n`;
      } else {
        file = "destination-rule.yaml";
        const host = (o.str("host", "payments.default.svc.cluster.local", false, null, 253) ?? "").trim();
        if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host))
          fail("INVALID_OPTION", ["host must be a lowercase DNS name.", "host ត្រូវតែជាឈ្មោះ DNS អក្សរតូច។"]);
        code = yaml({
          apiVersion: "networking.istio.io/v1",
          kind: "DestinationRule",
          metadata: { name },
          spec: {
            host,
            trafficPolicy: {
              connectionPool: { tcp: { maxConnections: 100 }, http: { http1MaxPendingRequests: 50, maxRequestsPerConnection: 10 } },
              outlierDetection: { consecutive5xxErrors: minCalls, interval: "10s", baseEjectionTime: `${wait}s`, maxEjectionPercent: 50 },
            },
          },
        });
      }
      return out(code, file, "text/plain", { format: f });
    }),
  }),
};

// ------------------------------------------------------------------------------------------------- health

interface HealthItem {
  name: string;
  status: string;
}
interface HealthReport {
  format: string;
  overall: "healthy" | "unhealthy" | "degraded" | "unknown";
  items: HealthItem[];
  warnings: string[];
}
const UP = new Set(["UP", "OK", "PASS", "HEALTHY", "AVAILABLE", "UNIVERSAL"]);
const DOWN = new Set(["DOWN", "FAIL", "OUT_OF_SERVICE", "UNHEALTHY", "ERROR", "CRITICAL"]);
const norm = (s: unknown): string => String(s ?? "").toUpperCase();

export function analyzeHealth(body: string, httpStatus: number | null): HealthReport {
  const warnings: string[] = [];
  const items: HealthItem[] = [];
  let format = "unknown";
  let overallText = "";
  const t = body.trim();
  let json: unknown;
  try {
    json = JSON.parse(t);
  } catch {
    json = undefined;
  }
  if (json !== undefined && typeof json === "object" && json !== null && !Array.isArray(json)) {
    const j = json as Record<string, unknown>;
    overallText = norm(j.status);
    const walk = (obj: unknown, prefix: string, depth: number): void => {
      if (depth > 6 || typeof obj !== "object" || obj === null) return;
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (typeof v === "object" && v !== null && "status" in v) {
          items.push({ name: prefix + k, status: norm((v as Record<string, unknown>).status) });
          const inner = (v as Record<string, unknown>).components;
          if (inner) walk(inner, `${prefix}${k}/`, depth + 1);
        }
      }
    };
    if (j.components && typeof j.components === "object") {
      format = "Spring Boot Actuator";
      walk(j.components, "", 0);
    } else if (j.details && typeof j.details === "object" && !Array.isArray(j.details)) {
      format = "Spring Boot Actuator (details)";
      walk(j.details, "", 0);
    } else if (Array.isArray(j.checks)) {
      format = ["pass", "fail", "warn"].includes(String(j.status).toLowerCase()) ? "health+json (IETF draft)" : "MicroProfile Health";
      for (const c of j.checks as Record<string, unknown>[])
        if (c && typeof c === "object") items.push({ name: String(c.name ?? c.componentName ?? "check"), status: norm(c.status) });
    } else if (j.checks && typeof j.checks === "object") {
      format = "health+json (IETF draft)";
      walk(j.checks, "", 0);
    } else if ("status" in j) format = "generic JSON with status";
    if (format === "unknown") warnings.push("No recognised health fields (status, components, checks).");
  } else if (/\[[+-]\]/.test(t)) {
    format = "Kubernetes /healthz verbose text";
    for (const l of t.split(/\r?\n/)) {
      const m = /^\[([+-])\](\S+)/.exec(l.trim());
      if (m) items.push({ name: m[2], status: m[1] === "+" ? "OK" : "FAIL" });
    }
    overallText = /check passed/i.test(t) ? "OK" : /failed/i.test(t) ? "FAIL" : "";
  } else if (/^(ok|up|pass|healthy|alive)$/i.test(t)) {
    format = "plain text";
    overallText = t.toUpperCase();
  } else if (t) warnings.push("The body is not JSON and not a known text format.");
  const bad = items.filter((i) => DOWN.has(i.status));
  const warn = items.filter((i) => i.status === "WARN");
  let overall: HealthReport["overall"] = overallText
    ? UP.has(overallText)
      ? "healthy"
      : DOWN.has(overallText)
        ? "unhealthy"
        : overallText === "WARN"
          ? "degraded"
          : "unknown"
    : "unknown";
  if (overall === "healthy" && (bad.length || warn.length)) {
    overall = "degraded";
    warnings.push("Overall status says healthy but some components are not.");
  }
  if (overall === "unknown" && items.length) overall = bad.length ? "unhealthy" : "healthy";
  if (httpStatus !== null) {
    if (overall === "unhealthy" && httpStatus < 400)
      warnings.push(
        `Body says unhealthy but HTTP status is ${httpStatus}: load balancers and Kubernetes probes only look at the status code (use 503).`,
      );
    if (overall === "healthy" && httpStatus >= 400) warnings.push(`Body says healthy but HTTP status is ${httpStatus}.`);
  }
  return { format, overall, items, warnings };
}

const reportLines = (r: HealthReport): string[] => [
  `Health format: ${r.format}`,
  `Overall: ${r.overall.toUpperCase()}`,
  ...(r.items.length
    ? [
        "",
        table(
          ["Component", "Status"],
          r.items.map((i) => [i.name, i.status]),
        ),
      ]
    : []),
  ...r.warnings.map((w) => `Warning: ${w}`),
];

export const PERF_HEALTH_TOOLS: ApiToolMap = {
  "api-health-check-tester": defineTool({
    nameKh: "កម្មវិធីសាកល្បង health check API",
    desc: [
      "Calls a health endpoint from your browser (or analyzes a pasted /health response) and interprets it: Spring Boot Actuator, MicroProfile Health, IETF health+json or Kubernetes /healthz text, with per-component status and warnings such as status DOWN served with HTTP 200.",
      "ហៅ endpoint health ពីកម្មវិធីរុករករបស់អ្នក (ឬវិភាគ response /health ដែលបិទភ្ជាប់) ហើយបកស្រាយ៖ Spring Boot Actuator, MicroProfile Health, IETF health+json ឬអត្ថបទ Kubernetes /healthz ជាមួយ status ក្នុងមួយសមាសភាគ និងការព្រមានដូចជា status DOWN ដែលឆ្លើយជាមួយ HTTP 200។",
    ],
    use: [
      "Check a service's health endpoint or understand what a pasted health document means.",
      "ពិនិត្យ endpoint health របស់សេវា ឬយល់ថាឯកសារ health ដែលបិទភ្ជាប់មានន័យអ្វី។",
    ],
    kind: "network",
    sensitive: true,
    options: [
      box(
        "Optional: a pasted health response body to analyze (used when no URL is set).",
        "ជាជម្រើស៖ ខ្លឹមសារ response health ដែលបិទភ្ជាប់សម្រាប់វិភាគ (ប្រើពេលមិនកំណត់ URL)។",
        false,
      ),
      ...netOptions({ method: "none" }),
      tx("expectStatus", "200", "Expected HTTP status code(s), comma separated.", "HTTP status code ដែលរំពឹង បំបែកដោយក្បៀស។"),
    ],
    samples: [
      { input: "", options: { url: "https://api.example.com/actuator/health", dryRun: true } },
      {
        input:
          '{"status":"DOWN","components":{"db":{"status":"DOWN","details":{"error":"timeout"}},"diskSpace":{"status":"UP"},"redis":{"status":"UP"}}}',
        options: { dryRun: true },
      },
    ],
    limits: [
      "A browser can read the answer only when the server allows it (CORS); otherwise use the cURL command shown. Browsers cannot probe raw TCP ports, and health checks from a browser do not prove the service is reachable from your cluster.",
      "កម្មវិធីរុករកអាចអានចម្លើយតែពេល server អនុញ្ញាត (CORS) បើមិនដូច្នេះប្រើពាក្យបញ្ជា cURL ដែលបានបង្ហាញ។ កម្មវិធីរុករកមិនអាចស៊ើបអង្កេត TCP port ឆៅបានទេ។",
    ],
    related: ["api-health-check-configuration-generator", "api-readiness-probe-generator", "api-liveness-probe-generator"],
    run: async ({ options, text }) => {
      const o = new Opts(options);
      const url = (o.str("url", "", false, null, 8000) ?? "").trim();
      const expect = statusList(o.str("expectStatus", "200") ?? "200");
      if (!url) {
        if (!text.trim())
          fail("MISSING_INPUT", [
            "Set a URL to call, or paste a health response to analyze.",
            "កំណត់ URL ដើម្បីហៅ ឬបិទភ្ជាប់ response health ដើម្បីវិភាគ។",
          ]);
        return out(
          ["Health analysis (pasted response, nothing was sent)", "", ...reportLines(analyzeHealth(text, null))].join("\n") + "\n",
          "health-check.txt",
          "text/plain",
          { sent: false },
        );
      }
      const built = buildRequest("", o, { method: "GET" });
      const ex = await executeRequest("Health check", built, o, {
        after: (r) => {
          if (isFailure(r)) return ["Verdict: UNREACHABLE (see the explanation above)"];
          const a = analyzeHealth(r.bodyText, r.status);
          return [
            `Expected status ${expect.join(" or ")}: ${expect.includes(r.status) ? "MATCH" : `MISMATCH (got ${r.status})`}`,
            "",
            ...reportLines(a),
          ];
        },
      });
      return out(ex.text, "health-check.txt", "text/plain", { sent: !ex.dryRun });
    },
  }),

  "api-health-check-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត configuration health check API",
    desc: [
      "Generates health check configuration for Spring Boot Actuator, a Docker HEALTHCHECK, docker-compose, a Kubernetes container probe, an AWS ALB target group (CloudFormation) or HAProxy, from one set of path, interval, timeout and threshold values.",
      "បង្កើត configuration health check សម្រាប់ Spring Boot Actuator, Docker HEALTHCHECK, docker-compose, probe container របស់ Kubernetes, AWS ALB target group (CloudFormation) ឬ HAProxy ពីតម្លៃ path ចន្លោះ timeout និង threshold មួយឈុត។",
    ],
    use: [
      "Keep the health check of an API consistent across the runtime, the orchestrator and the load balancer.",
      "រក្សា health check របស់ API ឲ្យស្របគ្នារវាង runtime orchestrator និង load balancer។",
    ],
    kind: "generator",
    options: [
      se(
        "target",
        ["spring-actuator", "docker", "docker-compose", "kubernetes", "aws-alb", "haproxy"],
        "kubernetes",
        "Where the health check will run.",
        "កន្លែងដែល health check នឹងដំណើរការ។",
      ),
      tx("path", "/health", "Health endpoint path.", "path នៃ endpoint health។"),
      nu("port", 8080, 1, 65535, "Port of the service.", "port របស់សេវា។"),
      nu("intervalSec", 15, 5, 300, "Seconds between checks.", "វិនាទីរវាងការពិនិត្យ។"),
      nu(
        "timeoutSec",
        3,
        2,
        120,
        "Seconds before a check times out (must be below the interval).",
        "វិនាទីមុន check ផុតពេល (ត្រូវតែតិចជាង interval)។",
      ),
      nu("healthy", 2, 2, 10, "Consecutive successes to be healthy.", "ជោគជ័យជាប់គ្នាដើម្បីមានសុខភាពល្អ។"),
      nu("unhealthy", 3, 2, 10, "Consecutive failures to be unhealthy.", "បរាជ័យជាប់គ្នាដើម្បីមិនមានសុខភាព។"),
      nu("expectStatus", 200, 100, 599, "Expected HTTP status.", "HTTP status ដែលរំពឹង។"),
      tx("name", "api", "Name of the service / container.", "ឈ្មោះសេវា / container។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { target: "aws-alb", path: "/actuator/health/readiness", timeoutSec: 5, intervalSec: 30 } },
    ],
    related: ["api-readiness-probe-generator", "api-liveness-probe-generator", "api-gateway-health-check-generator"],
    ui: { outputLanguage: "code" },
    run: fromForm((o) => {
      const t = o.choice(
        "target",
        ["spring-actuator", "docker", "docker-compose", "kubernetes", "aws-alb", "haproxy"] as const,
        "kubernetes",
      );
      const path = pathOf(o);
      const port = o.int("port", 8080, 1, 65535);
      const iv = o.int("intervalSec", 15, 5, 300);
      const to = o.int("timeoutSec", 3, 2, 120);
      if (to >= iv) fail("INVALID_OPTION", ["timeoutSec must be smaller than intervalSec.", "timeoutSec ត្រូវតែតូចជាង intervalSec។"]);
      const ok = o.int("healthy", 2, 2, 10);
      const bad = o.int("unhealthy", 3, 2, 10);
      const status = o.int("expectStatus", 200, 100, 599);
      const name = ident(o, "name", "api");
      const url = `http://localhost:${port}${path}`;
      let code: string;
      let file: string;
      switch (t) {
        case "spring-actuator":
          file = "application.yml";
          code =
            yaml({
              management: {
                endpoints: { web: { exposure: { include: "health,info" } } },
                endpoint: { health: { "show-details": "when-authorized", probes: { enabled: true } } },
                health: { livenessstate: { enabled: true }, readinessstate: { enabled: true } },
              },
            }) + `# Liveness: /actuator/health/liveness   Readiness: /actuator/health/readiness   Combined: /actuator/health\n`;
          break;
        case "docker":
          file = "Dockerfile";
          code = `HEALTHCHECK --interval=${iv}s --timeout=${to}s --start-period=15s --retries=${bad} \\\n  CMD curl -fsS ${url} || exit 1\n# curl must exist in the image; -f makes any HTTP status >= 400 a failure.\n`;
          break;
        case "docker-compose":
          file = "docker-compose.yml";
          code = yaml({
            services: {
              [name]: {
                healthcheck: {
                  test: ["CMD", "curl", "-fsS", url],
                  interval: `${iv}s`,
                  timeout: `${to}s`,
                  retries: bad,
                  start_period: "15s",
                },
              },
            },
          });
          break;
        case "kubernetes":
          file = "probe.yaml";
          code = yaml({
            readinessProbe: {
              httpGet: { path, port },
              periodSeconds: iv,
              timeoutSeconds: to,
              successThreshold: ok > 1 ? ok : 1,
              failureThreshold: bad,
            },
            livenessProbe: { httpGet: { path, port }, periodSeconds: iv, timeoutSeconds: to, successThreshold: 1, failureThreshold: bad },
          });
          code +=
            "# Paste under spec.containers[] of your Deployment. Kubernetes treats 200 to 399 as success (expectStatus is not configurable).\n";
          break;
        case "aws-alb":
          file = "target-group.yaml";
          code = yaml({
            Resources: {
              ApiTargetGroup: {
                Type: "AWS::ElasticLoadBalancingV2::TargetGroup",
                Properties: {
                  Name: name,
                  Protocol: "HTTP",
                  Port: port,
                  VpcId: "<VPC_ID>",
                  TargetType: "ip",
                  HealthCheckProtocol: "HTTP",
                  HealthCheckPath: path,
                  HealthCheckPort: "traffic-port",
                  HealthCheckIntervalSeconds: iv,
                  HealthCheckTimeoutSeconds: to,
                  HealthyThresholdCount: ok,
                  UnhealthyThresholdCount: bad,
                  Matcher: { HttpCode: String(status) },
                },
              },
            },
          });
          break;
        default:
          file = "haproxy.cfg";
          code = `backend ${name}\n    option httpchk\n    http-check send meth GET uri ${path}\n    http-check expect status ${status}\n    server app1 127.0.0.1:${port} check inter ${iv}s fastinter 2s downinter ${iv}s rise ${ok} fall ${bad}\n`;
      }
      return out(code, file, "text/plain", { target: t });
    }),
  }),
};

// ------------------------------------------------------------------------------------------------- probes

function probeGenerator(kind: "readiness" | "liveness") {
  const live = kind === "liveness";
  return defineTool({
    nameKh: live ? "កម្មវិធីបង្កើត liveness probe API" : "កម្មវិធីបង្កើត readiness probe API",
    desc: live
      ? [
          "Generates a Kubernetes liveness probe (HTTP, TCP, exec or gRPC) inside a ready-to-apply Deployment, with the Spring Boot actuator setting, optional startup probe and checks of the documented field rules.",
          "បង្កើត liveness probe របស់ Kubernetes (HTTP TCP exec ឬ gRPC) ក្នុង Deployment ដែលរួចរាល់ប្រើ ជាមួយការកំណត់ Spring Boot actuator startup probe ជាជម្រើស និងការពិនិត្យច្បាប់វាលដែលមានឯកសារ។",
        ]
      : [
          "Generates a Kubernetes readiness probe (HTTP, TCP, exec or gRPC) inside a ready-to-apply Deployment, with the Spring Boot actuator setting, optional startup probe and checks of the documented field rules.",
          "បង្កើត readiness probe របស់ Kubernetes (HTTP TCP exec ឬ gRPC) ក្នុង Deployment ដែលរួចរាល់ប្រើ ជាមួយការកំណត់ Spring Boot actuator startup probe ជាជម្រើស និងការពិនិត្យច្បាប់វាលដែលមានឯកសារ។",
        ],
    use: live
      ? [
          "Let Kubernetes restart a deadlocked container without restarting healthy ones because a dependency is down.",
          "ឲ្យ Kubernetes ចាប់ផ្ដើម container ដែលជាប់គាំងឡើងវិញ ដោយមិនចាប់ផ្ដើម container ល្អទេ ពេល dependency ដាច់។",
        ]
      : [
          "Keep traffic away from pods that are starting or temporarily unable to serve, without restarting them.",
          "រក្សាចរាចរណ៍ឲ្យឆ្ងាយពី pod ដែលកំពុងចាប់ផ្ដើម ឬមិនអាចបម្រើបណ្ដោះអាសន្ន ដោយមិនចាប់ផ្ដើមវាឡើងវិញ។",
        ],
    kind: "generator" as const,
    options: [
      se("type", ["http", "tcp", "exec", "grpc"], "http", "Probe mechanism.", "យន្តការ probe។"),
      tx("path", live ? "/actuator/health/liveness" : "/actuator/health/readiness", "HTTP path (http type).", "path HTTP (ប្រភេទ http)។"),
      tx("port", "8080", "Container port number or IANA port name.", "លេខ port របស់ container ឬឈ្មោះ port IANA។"),
      se("scheme", ["HTTP", "HTTPS"], "HTTP", "Scheme for http probes.", "scheme សម្រាប់ probe http។"),
      ar("command", "cat\n/tmp/healthy", "exec type: the command, one argument per line.", "ប្រភេទ exec៖ ពាក្យបញ្ជា មួយអាគុយម៉ង់ក្នុងមួយបន្ទាត់។"),
      tx(
        "grpcService",
        "",
        "grpc type: optional service name for the gRPC health protocol.",
        "ប្រភេទ grpc៖ ឈ្មោះសេវាជាជម្រើសសម្រាប់ gRPC health protocol។",
      ),
      nu("initialDelaySeconds", live ? 30 : 10, 0, 3600, "Seconds before the first probe.", "វិនាទីមុន probe ដំបូង។"),
      nu("periodSeconds", 10, 1, 3600, "Seconds between probes.", "វិនាទីរវាង probe។"),
      nu("timeoutSeconds", 2, 1, 600, "Seconds before a probe times out.", "វិនាទីមុន probe ផុតពេល។"),
      nu(
        "successThreshold",
        1,
        1,
        20,
        live ? "Must be 1 for liveness probes." : "Consecutive successes to become ready.",
        live ? "ត្រូវតែជា 1 សម្រាប់ liveness probe។" : "ជោគជ័យជាប់គ្នាដើម្បីរួចរាល់។",
      ),
      nu("failureThreshold", 3, 1, 100, "Consecutive failures before acting.", "បរាជ័យជាប់គ្នាមុនធ្វើសកម្មភាព។"),
      bo(
        "startupProbe",
        false,
        "Also add a startup probe (protects slow starters from the liveness probe).",
        "បន្ថែម startup probe ផងដែរ (ការពារកម្មវិធីចាប់ផ្ដើមយឺតពី liveness probe)។",
      ),
      tx("name", "api", "Deployment and container name (lowercase DNS label).", "ឈ្មោះ Deployment និង container (DNS label អក្សរតូច)។"),
      tx("image", "registry.example.com/api:1.0.0", "Container image reference.", "ឯកសារយោង image របស់ container។"),
      se(
        "output",
        ["kubernetes", "spring-boot", "both"],
        "kubernetes",
        "Output: the Deployment, the Spring Boot application.yml, or both documents.",
        "លទ្ធផល៖ Deployment, application.yml របស់ Spring Boot ឬឯកសារទាំងពីរ។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { type: "tcp", port: "5432", startupProbe: true, output: "both", failureThreshold: 5 } },
    ] as [{ input: string; options: Record<string, unknown> }, { input: string; options: Record<string, unknown> }],
    limits: live
      ? [
          "Keep the liveness endpoint free of external dependencies: a database outage must not restart every pod. gRPC probes need Kubernetes 1.24+ and a service implementing grpc.health.v1.",
          "រក្សា endpoint liveness ឲ្យគ្មាន dependency ខាងក្រៅ៖ ការដាច់មូលដ្ឋានទិន្នន័យមិនត្រូវចាប់ផ្ដើម pod ទាំងអស់ឡើងវិញទេ។ gRPC probe ត្រូវការ Kubernetes 1.24+ និងសេវាដែលអនុវត្ត grpc.health.v1។",
        ]
      : [
          "Readiness may include dependencies the service cannot work without. gRPC probes need Kubernetes 1.24+ and a service implementing grpc.health.v1.",
          "readiness អាចរួមបញ្ចូល dependency ដែលសេវាមិនអាចដំណើរការបើគ្មាន។ gRPC probe ត្រូវការ Kubernetes 1.24+ និងសេវាដែលអនុវត្ត grpc.health.v1។",
        ],
    related: live
      ? ["api-readiness-probe-generator", "api-health-check-configuration-generator"]
      : ["api-liveness-probe-generator", "api-health-check-configuration-generator"],
    ui: { outputLanguage: "yaml" as const },
    run: fromForm((o) => {
      const type = o.choice("type", ["http", "tcp", "exec", "grpc"] as const, "http");
      const portRaw = (o.str("port", "8080", false, null, 20) ?? "8080").trim();
      const port: number | string = /^\d+$/.test(portRaw) ? Number(portRaw) : portRaw;
      if (typeof port === "number" ? port < 1 || port > 65535 : !/^[a-z][a-z0-9-]{0,14}$/.test(port))
        fail("INVALID_OPTION", [
          "port must be 1-65535 or an IANA service name (max 15 characters).",
          "port ត្រូវតែ 1-65535 ឬឈ្មោះសេវា IANA (អតិបរមា 15 តួអក្សរ)។",
        ]);
      const name = (o.str("name", "api", false, null, 63) ?? "api").trim();
      if (!/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(name))
        fail("INVALID_OPTION", ["name must be a lowercase DNS label.", "name ត្រូវតែជា DNS label អក្សរតូច។"]);
      const image = (o.str("image", "registry.example.com/api:1.0.0", false, null, 300) ?? "").trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9._/:@-]*$/.test(image))
        fail("INVALID_OPTION", ["image must be a plain image reference.", "image ត្រូវតែជាឯកសារយោង image ធម្មតា។"]);
      const succ = o.int("successThreshold", 1, 1, 20);
      if (live && succ !== 1)
        fail("INVALID_OPTION", [
          "successThreshold must be 1 for liveness and startup probes (Kubernetes rule).",
          "successThreshold ត្រូវតែជា 1 សម្រាប់ liveness និង startup probe (ច្បាប់ Kubernetes)។",
        ]);
      const handler: Record<string, unknown> =
        type === "http"
          ? {
              httpGet: {
                path: pathOf(o, live ? "/actuator/health/liveness" : "/actuator/health/readiness"),
                port,
                scheme: o.choice("scheme", ["HTTP", "HTTPS"] as const, "HTTP"),
              },
            }
          : type === "tcp"
            ? { tcpSocket: { port } }
            : type === "grpc"
              ? {
                  grpc: {
                    port:
                      typeof port === "number"
                        ? port
                        : fail("INVALID_OPTION", ["gRPC probes need a numeric port.", "gRPC probe ត្រូវការ port ជាលេខ។"]),
                    ...((o.str("grpcService", "", false, null, 100) ?? "").trim() ? { service: o.str("grpcService", "")!.trim() } : {}),
                  },
                }
              : {
                  exec: {
                    command: (o.str("command", "", false, null, 2000) ?? "")
                      .split(/\r?\n/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                };
      if (type === "exec" && !(handler.exec as { command: string[] }).command.length)
        fail("MISSING_OPTION", ["exec needs a command.", "exec ត្រូវការពាក្យបញ្ជា។"]);
      const timing = {
        initialDelaySeconds: o.int("initialDelaySeconds", 10, 0),
        periodSeconds: o.int("periodSeconds", 10, 1),
        timeoutSeconds: o.int("timeoutSeconds", 2, 1),
        successThreshold: succ,
        failureThreshold: o.int("failureThreshold", 3, 1),
      };
      const container: Record<string, unknown> = {
        name,
        image,
        ...(typeof port === "number" ? { ports: [{ containerPort: port }] } : {}),
        [live ? "livenessProbe" : "readinessProbe"]: { ...handler, ...timing },
      };
      if (o.bool("startupProbe", false))
        container.startupProbe = {
          ...handler,
          periodSeconds: 5,
          timeoutSeconds: timing.timeoutSeconds,
          failureThreshold: 30,
          successThreshold: 1,
        };
      const deployment = {
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: { name },
        spec: {
          replicas: 2,
          selector: { matchLabels: { app: name } },
          template: { metadata: { labels: { app: name } }, spec: { containers: [container] } },
        },
      };
      const spring = {
        management: {
          endpoint: {
            health: {
              probes: { enabled: true },
              group: live ? { liveness: { include: "livenessState" } } : { readiness: { include: "readinessState" } },
            },
          },
          health: { [live ? "livenessstate" : "readinessstate"]: { enabled: true } },
        },
      };
      const form = o.choice("output", ["kubernetes", "spring-boot", "both"] as const, "kubernetes");
      const code =
        form === "kubernetes" ? yaml(deployment) : form === "spring-boot" ? yaml(spring) : `${yaml(deployment)}---\n${yaml(spring)}`;
      return out(code, form === "spring-boot" ? "application.yml" : "deployment.yaml", "application/yaml", { kind, type });
    }),
  });
}

// ------------------------------------------------------------------------------------------------- synthetic monitoring

const SYN_FORMATS = ["blackbox-module", "blackbox-scrape", "gatus", "postman-monitor"] as const;

export const PERF_SYNTHETIC_TOOLS: ApiToolMap = {
  "api-synthetic-monitoring-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត configuration synthetic monitoring API",
    desc: [
      "Generates a synthetic (black-box) check for an API: a Prometheus blackbox exporter module and its scrape job, a Gatus endpoint with conditions, or a Postman collection with test scripts ready for a Postman monitor.",
      "បង្កើតការត្រួតពិនិត្យ synthetic (black-box) សម្រាប់ API៖ module របស់ Prometheus blackbox exporter និង scrape job របស់វា endpoint Gatus ជាមួយលក្ខខណ្ឌ ឬ Postman collection ជាមួយ script តេស្តដែលរួចរាល់សម្រាប់ Postman monitor។",
    ],
    use: [
      "Probe an API from outside on a schedule and alert on status, latency or body content.",
      "ស៊ើបអង្កេត API ពីខាងក្រៅតាមកាលវិភាគ ហើយជូនដំណឹងលើ status latency ឬខ្លឹមសារ body។",
    ],
    kind: "generator",
    sensitive: true,
    options: [
      se("format", SYN_FORMATS, "blackbox-module", "Which monitoring tool to generate for.", "ឧបករណ៍ monitoring ណាដែលត្រូវបង្កើតសម្រាប់។"),
      tx("name", "orders_api", "Check name (letters, digits, - and _).", "ឈ្មោះការត្រួតពិនិត្យ (អក្សរ លេខ - និង _)។"),
      tx("url", "https://api.example.com/health", "The URL to probe (http or https).", "URL ដែលត្រូវស៊ើបអង្កេត (http ឬ https)។"),
      se("method", ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"], "GET", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
      tx("expectStatus", "200", "Accepted status codes, comma separated.", "status code ដែលទទួលយក បំបែកដោយក្បៀស។"),
      nu("intervalSec", 60, 5, 86400, "Seconds between probes.", "វិនាទីរវាង probe។"),
      nu("timeoutSec", 10, 1, 300, "Probe timeout in seconds.", "timeout របស់ probe គិតជាវិនាទី។"),
      nu("maxLatencyMs", 800, 1, 600000, "Latency objective in ms (gatus and postman).", "គោលដៅ latency គិតជា ms (gatus និង postman)។"),
      tx(
        "bodyRegex",
        "",
        "Optional regular expression the body must match (blackbox, postman).",
        "regular expression ជាជម្រើសដែល body ត្រូវផ្គូផ្គង (blackbox postman)។",
      ),
      ar(
        "headers",
        "",
        "Request headers, one `Name: value` per line. Use placeholders, never real tokens.",
        "header សំណើ មួយ `Name: value` ក្នុងមួយបន្ទាត់។ ប្រើ placeholder មិនមែន token ពិតទេ។",
      ),
      tx(
        "exporter",
        "blackbox-exporter:9115",
        "blackbox-scrape only: host:port of the blackbox exporter.",
        "blackbox-scrape តែប៉ុណ្ណោះ៖ host:port នៃ blackbox exporter។",
      ),
      bo("followRedirects", true, "Follow redirects (blackbox).", "តាមការបញ្ជូនបន្ត (blackbox)។"),
    ],
    samples: [
      { input: "", options: {} },
      {
        input: "",
        options: {
          format: "postman-monitor",
          url: "https://api.example.com/v1/status",
          expectStatus: "200,204",
          bodyRegex: '"status":\\s*"ok"',
          headers: "Authorization: Bearer <TOKEN>",
        },
      },
    ],
    limits: [
      "Only generates configuration; nothing is monitored from here. A probe sees what a client sees from the probe location only, so run it from several regions for a real picture.",
      "បង្កើតតែ configuration ប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានត្រួតពិនិត្យពីទីនេះទេ។ probe ឃើញអ្វីដែល client ឃើញពីទីតាំង probe តែប៉ុណ្ណោះ ដូច្នេះដំណើរការពីតំបន់ច្រើនដើម្បីទទួលបានរូបភាពពិត។",
    ],
    related: ["api-health-check-tester", "api-load-test-script-generator"],
    ui: { outputLanguage: "yaml" },
    run: fromForm((o) => {
      const f = o.choice("format", SYN_FORMATS, "blackbox-module");
      const name = ident(o, "name", "orders_api");
      const url = parseHttpUrl((o.str("url", "", false, null, 2000) ?? "").trim());
      const method = o.choice("method", ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"] as const, "GET");
      const codes = statusList(o.str("expectStatus", "200") ?? "200");
      const iv = o.int("intervalSec", 60, 5);
      const to = o.int("timeoutSec", 10, 1);
      const lat = o.int("maxLatencyMs", 800, 1);
      const re = (o.str("bodyRegex", "", false, null, 200) ?? "").trim();
      if (re) {
        if (unsafeRegex(re))
          fail("UNSAFE_PATTERN", [
            "The regular expression could backtrack catastrophically and was refused.",
            "regular expression អាច backtrack ខ្លាំង ហើយត្រូវបានបដិសេធ។",
          ]);
        try {
          new RegExp(re);
        } catch {
          fail("INVALID_OPTION", ["bodyRegex is not a valid regular expression.", "bodyRegex មិនមែនជា regular expression ត្រឹមត្រូវទេ។"]);
        }
      }
      const headers: Record<string, string> = {};
      for (const l of longText(o.str("headers", "", false, null, 20000)).split(/\r?\n/)) {
        if (!l.trim()) continue;
        const i = l.indexOf(":");
        if (i < 1 || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(l.slice(0, i).trim()))
          fail("INVALID_OPTION", ["Header line `{l}` must be Name: value.", "បន្ទាត់ header `{l}` ត្រូវតែជា Name: value។"], {
            l: l.slice(0, 30),
          });
        const v = l.slice(i + 1).trim();
        if (/[\r\n\u0000]/.test(v))
          fail("INVALID_OPTION", ["Header values cannot contain line breaks.", "តម្លៃ header មិនអាចមានការបំបែកបន្ទាត់ទេ។"]);
        Object.defineProperty(headers, l.slice(0, i).trim(), { value: v, enumerable: true, writable: true, configurable: true });
      }
      const mod = `http_${name.replace(/-/g, "_")}`;
      let code: string;
      let file: string;
      if (f === "blackbox-module") {
        file = "blackbox.yml";
        code = yaml({
          modules: {
            [mod]: {
              prober: "http",
              timeout: `${to}s`,
              http: {
                method,
                valid_status_codes: codes,
                follow_redirects: o.bool("followRedirects", true),
                preferred_ip_protocol: "ip4",
                ...(Object.keys(headers).length ? { headers } : {}),
                ...(re ? { fail_if_body_not_matches_regexp: [re] } : {}),
              },
            },
          },
        });
      } else if (f === "blackbox-scrape") {
        file = "prometheus.yml";
        const ex = (o.str("exporter", "blackbox-exporter:9115", false, null, 200) ?? "").trim();
        if (!/^[A-Za-z0-9._-]+(:\d{1,5})?$/.test(ex))
          fail("INVALID_OPTION", ["exporter must be host or host:port.", "exporter ត្រូវតែជា host ឬ host:port។"]);
        code = yaml({
          scrape_configs: [
            {
              job_name: `blackbox-${name}`,
              metrics_path: "/probe",
              params: { module: [mod] },
              scrape_interval: `${iv}s`,
              scrape_timeout: `${Math.min(to, iv)}s`,
              static_configs: [{ targets: [url.toString()] }],
              relabel_configs: [
                { source_labels: ["__address__"], target_label: "__param_target" },
                { source_labels: ["__param_target"], target_label: "instance" },
                { target_label: "__address__", replacement: ex },
              ],
            },
          ],
        });
      } else if (f === "gatus") {
        file = "config.yaml";
        const conds = [`[STATUS] == ${codes.length === 1 ? codes[0] : `any(${codes.join(", ")})`}`, `[RESPONSE_TIME] < ${lat}`];
        if (re && /^[A-Za-z0-9 _:.-]+$/.test(re)) conds.push(`[BODY] == pat(*${re}*)`);
        code = yaml({
          endpoints: [
            {
              name,
              url: url.toString(),
              method,
              interval: `${iv}s`,
              ...(Object.keys(headers).length ? { headers } : {}),
              conditions: conds,
            },
          ],
        });
        if (re && !/^[A-Za-z0-9 _:.-]+$/.test(re))
          code +=
            "# bodyRegex was not added: Gatus body conditions use pat() glob patterns; use a literal text instead of a regular expression.\n";
      } else {
        file = "collection.json";
        const exec = [
          `pm.test("Status is one of ${codes.join(", ")}", function () {`,
          `  pm.expect(pm.response.code).to.be.oneOf(${JSON.stringify(codes)});`,
          "});",
          `pm.test("Response time below ${lat} ms", function () {`,
          `  pm.expect(pm.response.responseTime).to.be.below(${lat});`,
          "});",
          ...(re
            ? [
                'pm.test("Body matches pattern", function () {',
                `  pm.expect(pm.response.text()).to.match(new RegExp(${JSON.stringify(re)}));`,
                "});",
              ]
            : []),
        ];
        const col = {
          info: { name, schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
          item: [
            {
              name,
              event: [{ listen: "test", script: { type: "text/javascript", exec } }],
              request: {
                method,
                header: Object.entries(headers).map(([key, value]) => ({ key, value })),
                url: {
                  raw: url.toString(),
                  protocol: url.protocol.replace(":", ""),
                  host: url.hostname.split("."),
                  ...(url.port ? { port: url.port } : {}),
                  path: url.pathname.split("/").filter(Boolean),
                  ...(url.search ? { query: [...url.searchParams].map(([key, value]) => ({ key, value })) } : {}),
                },
              },
            },
          ],
        };
        code = pretty(col) + "\n";
      }
      return out(code, file, f === "postman-monitor" ? "application/json" : "application/yaml", { format: f });
    }),
  }),
};

export const PERF_CONFIG_ALL: ApiToolMap = {
  ...PERF_CONFIG_TOOLS,
  ...PERF_HEALTH_TOOLS,
  "api-readiness-probe-generator": probeGenerator("readiness"),
  "api-liveness-probe-generator": probeGenerator("liveness"),
  ...PERF_SYNTHETIC_TOOLS,
};
void fromBoth;
void parseDoc;
