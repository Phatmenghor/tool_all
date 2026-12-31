import { expect, it } from "vitest";
import { API_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, text: string, options: Record<string, unknown>) => (await API_ENGINES[slug]({ text, options })) as TextOut;

it.each([
  ["api-response-time-calculator", "", { dnsMs: 5, connectMs: 10, tlsMs: 20, waitMs: 40, downloadMs: 80 }, { totalMs: 155 }],
  ["api-latency-analyzer", "0.09\n0.01\n0.05\n0.02", { unit: "s" }, { count: 4, p95: 90, p99: 90 }],
  ["api-throughput-calculator", "", { requests: 195, failed: 15, durationSec: 15 }, { rps: 13 }],
  [
    "api-requests-per-second-calculator",
    "",
    { mode: "volume", period: "hour", requests: 2700, peakFactor: 4 },
    { avgRps: 0.75, peakRps: 3 },
  ],
  ["api-concurrent-request-calculator", "", { rps: 150, latencyMs: 200, headroom: 25, perInstance: 10 }, { inFlight: 30, instances: 4 }],
  ["api-error-rate-calculator", "", { total: 200, errors4xx: 3, errors5xx: 7, timeouts: 2 }, { errorRate: 6, serverRate: 4.5 }],
  ["api-success-rate-calculator", "", { total: 80, successes: 68, targetPercent: 99 }, { rate: 85 }],
  ["api-availability-calculator", "", { mode: "measured", downtimeMinutes: 3, periodHours: 5 }, { availability: 99 }],
  ["api-sla-calculator", "", { target: 95, outageMinutes: 85, period: "Day" }, { budgetSec: 4320, breached: true }],
  ["api-timeout-calculator", "", { basePercentileMs: 220, marginPercent: 15 }, { timeoutMs: 253 }],
  [
    "api-exponential-backoff-calculator",
    "",
    { jitter: "none", retries: 5, baseMs: 30, factor: 3, capMs: 400 },
    { totalMs: 1190, worstMs: 1190 },
  ],
  ["api-connection-pool-calculator", "", { rps: 200, holdMs: 40, cores: 4, instances: 3, dbMaxConnections: 60 }, { pool: 8, total: 24 }],
  ["api-rate-limit-capacity-calculator", "", { limit: 300, windowSec: 60, offeredRps: 4, clients: 2 }, { refillRps: 5, rejectPct: 37.5 }],
  [
    "api-bandwidth-calculator",
    "",
    { rps: 100, requestBytes: 1000, responseBytes: 2000, compression: 50, headerBytes: 250 },
    { outboundMbps: 1, inboundMbps: 1 },
  ],
  ["api-response-size-analyzer", '{ "é": "😊" }', {}, { minified: Buffer.byteLength('{"é":"😊"}') }],
  ["api-performance-comparison", "1\n10\n20", { other: "3\n15\n25", thresholdPercent: 20 }, { p95ChangePct: 25, regression: true }],
  [
    "api-performance-report-generator",
    "/read,30,200\n/read,40,200\n/write,80,503",
    { p95TargetMs: 50, errorTargetPercent: 10 },
    { endpoints: 2, failing: 1 },
  ],
] as const)("%s agrees with an independently computed result", async (slug, input, options, expected) => {
  expect((await run(slug, input, options)).meta).toMatchObject(expected);
});

it("api-compression-ratio-calculator reports 4:1 compression and 75% saved", async () => {
  const result = await run("api-compression-ratio-calculator", "", { originalBytes: 680, compressedBytes: 170 });
  expect(result.text).toMatch(/given sizes\s*\|\s*680\s*\|\s*170\s*\|\s*4(?:\.0+)?\s*[:×]?\s*1?\s*\|\s*75(?:\.0+)?%/);
});

it("api-latency-analyzer computes the ranks for a large reversed input and rejects invalid samples", async () => {
  const input = Array.from({ length: 3000 }, (_, i) => 3000 - i).join("\n");
  expect((await run("api-latency-analyzer", input, {})).meta).toMatchObject({ count: 3000, p95: 2850, p99: 2970 });
  await expect(run("api-latency-analyzer", "", {})).rejects.toThrow();
  await expect(run("api-latency-analyzer", "not a number", {})).rejects.toThrow();
});

it("api-sla-calculator gives a validation error for an unknown period", async () => {
  await expect(run("api-sla-calculator", "", { period: "day-ish" })).rejects.toThrow(/supported SLA period/);
});
