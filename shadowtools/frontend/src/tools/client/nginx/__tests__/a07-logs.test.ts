import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "nginx-tools";
const log = [
  '192.0.2.3 - - [28/Dec/2026:10:15:00 +0700] "GET /a HTTP/1.1" 200 10 "-" "fixture" request_time=0.010',
  '192.0.2.3 - - [28/Dec/2026:10:15:30 +0700] "GET /a HTTP/1.1" 502 20 "-" "fixture" request_time=0.100',
  '10.1.2.3 - - [28/Dec/2026:10:17:00 +0700] "GET /b HTTP/1.1" 404 30 "-" "fixture" request_time=0.300',
  '192.0.2.4 - - [28/Dec/2026:10:17:01 +0700] "GET /c HTTP/1.1" 301 40 "-" "fixture" request_time=0.900',
].join("\n");
const nginx = (slug: string, input = log, options: Record<string, unknown> = {}) => run(category, slug, { input, ...options });

kat(category, "nginx-access-log-analyzer", "Hand-summed status classes unique IPs and bytes", async () => {
  expect(await nginx("nginx-access-log-analyzer")).toMatchObject({
    summary: { requests: 4, uniqueIPs: 3, errors4xx: 1, errors5xx: 1, bandwidth: "100 B" },
  });
});

kat(category, "nginx-http-status-code-analyzer", "Hand-grouped HTTP status classes", async () => {
  expect(await nginx("nginx-http-status-code-analyzer")).toMatchObject({
    summary: { requests: 4, ok2xx: 1, redirect3xx: 1, client4xx: 1, server5xx: 1 },
  });
});

kat(category, "nginx-request-traffic-analyzer", "Hand-computed UTC minute buckets and bandwidth", async () => {
  const result = await nginx("nginx-request-traffic-analyzer");
  expect(result.summary).toMatchObject({ requests: 4, bandwidth: "100 B", avgBytesPerRequest: "25 B", buckets: 3 });
  expect(result.charts[0].items).toEqual([
    { label: "03:15", value: 2 },
    { label: "03:16", value: 0 },
    { label: "03:17", value: 2 },
  ]);
});

kat(category, "nginx-response-time-analyzer", "Hand-computed nearest-rank percentiles", async () => {
  expect(await nginx("nginx-response-time-analyzer")).toMatchObject({
    summary: { requests: 4, timedRequests: 4, p50: "100 ms", p90: "900 ms", p95: "900 ms", p99: "900 ms", max: "900 ms" },
  });
});

kat(category, "nginx-ip-traffic-analyzer", "Hand-counted IP group and RFC 1918 private range", async () => {
  const result = await nginx("nginx-ip-traffic-analyzer");
  expect(result.summary).toMatchObject({ requests: 4, uniqueIPs: 3, privateIPRequests: 1 });
  expect(result.tables[0].rows[0]).toEqual(["192.0.2.3", 2, "50.0%", 1, "30 B", "/a"]);
});

kat(category, "nginx-upstream-response-analyzer", "Hand-traced retry and upstream attempt statuses", async () => {
  const input = [
    {
      remote_addr: "192.0.2.1",
      request: "GET /a HTTP/1.1",
      status: 200,
      upstream_addr: "127.0.0.1:8080, 127.0.0.1:8081",
      upstream_status: "502, 200",
      upstream_response_time: "0.007, 0.031",
    },
    { remote_addr: "192.0.2.2", request: "GET /b HTTP/1.1", status: 200 },
  ]
    .map((row) => JSON.stringify(row))
    .join("\n");
  expect(await nginx("nginx-upstream-response-analyzer", input, { format: "json" })).toMatchObject({
    summary: { requests: 2, upstreamRequests: 1, retried: 1, upstream5xx: 1, p95UpstreamTime: "31 ms", maxUpstreamTime: "31 ms" },
  });
});

kat(category, "nginx-error-log-analyzer", "Hand-counted severities and malformed lines", async () => {
  const input = "2026/12/28 03:15:00 [crit] 5#0: fixture failure\n2026/12/28 03:15:01 [notice] 5#0: fixture started\ninvalid line";
  expect(await nginx("nginx-error-log-analyzer", input)).toMatchObject({
    summary: { parsed: 2, unparsed: 1, criticalLines: 1 },
  });
});

kat(category, "nginx-status-analyzer", "Hand-calculated stub_status ratios and dropped connections", async () => {
  const input = "Active connections: 15\nserver accepts handled requests\n 100 80 200\nReading: 2 Writing: 3 Waiting: 10";
  expect(await nginx("nginx-status-analyzer", input, { mode: "local", capacity: 100 })).toMatchObject({
    summary: { format: "stub_status", active: 15, reading: 2, writing: 3, waiting: 10, dropped: 20, requestsPerConn: 2.5 },
  });
});
