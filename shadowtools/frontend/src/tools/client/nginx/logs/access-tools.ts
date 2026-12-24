/* Access log analyzers (7 tools): summary, HTTP status codes, traffic timeline, response times, IP traffic, upstream responses, and suspicious requests. */
import { add, finish, newReport, type ScanReport } from "../analyze/report-model";
import { statusInfo } from "../diagnose/knowledge";
import { defineScanTool } from "../scan";
import { area, num, sel, txt, type OptSpec } from "../tools/common";
import {
  bump,
  formatBytes,
  formatSeconds,
  isPrivateIp,
  LOG_LIMITS,
  percentile,
  Reservoir,
  streamAccessLog,
  topN,
  type AccessParseResult,
} from "./engine";
import type { AccessRecord } from "./parse";

const G = "Logging & Monitoring" as const;

export const SAMPLE_ACCESS_LOG = `203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0" request_time=0.012 upstream_response_time="0.010" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.9 - - [23/Dec/2026:02:10:12 +0000] "GET /static/app.js HTTP/1.1" 200 88211 "https://example.com/" "Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0" request_time=0.003 upstream_response_time="-" upstream_addr="-" upstream_status="-"
198.51.100.7 - - [23/Dec/2026:02:10:15 +0000] "GET /api/items?id=1%20UNION%20SELECT%20username,password%20FROM%20users HTTP/1.1" 500 162 "-" "sqlmap/1.7.11#stable (https://sqlmap.org)" request_time=0.250 upstream_response_time="0.248" upstream_addr="10.0.0.12:3000" upstream_status="500"
198.51.100.7 - - [23/Dec/2026:02:10:16 +0000] "GET /.env HTTP/1.1" 404 146 "-" "sqlmap/1.7.11#stable (https://sqlmap.org)" request_time=0.001 upstream_response_time="-" upstream_addr="-" upstream_status="-"
192.0.2.44 - - [23/Dec/2026:02:11:02 +0000] "POST /wp-login.php HTTP/1.1" 200 4300 "-" "Mozilla/5.0" request_time=0.402 upstream_response_time="0.400" upstream_addr="10.0.0.11:3000" upstream_status="200"
192.0.2.44 - - [23/Dec/2026:02:11:03 +0000] "POST /wp-login.php HTTP/1.1" 200 4300 "-" "Mozilla/5.0" request_time=0.380 upstream_response_time="0.379" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api/orders HTTP/1.1" 502 157 "-" "curl/8.5.0" request_time=60.001 upstream_response_time="60.000, 0.001" upstream_addr="10.0.0.12:3000, 10.0.0.11:3000" upstream_status="504, 200"
203.0.113.21 - - [23/Dec/2026:02:12:10 +0000] "GET /../../etc/passwd HTTP/1.1" 400 150 "-" "-" request_time=0.000 upstream_response_time="-" upstream_addr="-" upstream_status="-"
203.0.113.22 - - [23/Dec/2026:02:12:44 +0000] "GET /about HTTP/2.0" 200 3012 "-" "Googlebot/2.1 (+http://www.google.com/bot.html)" request_time=0.020 upstream_response_time="0.019" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.22 - - [23/Dec/2026:02:12:45 +0000] "GET /missing HTTP/2.0" 404 146 "-" "Googlebot/2.1 (+http://www.google.com/bot.html)" request_time=0.004 upstream_response_time="0.004" upstream_addr="10.0.0.11:3000" upstream_status="404"
`;

function accessOpts(...extra: OptSpec[]): OptSpec[] {
  return [
    area("input", "Access log (paste, or use Open file for large logs)", SAMPLE_ACCESS_LOG, {
      rows: 14,
      help: "Up to 200 MB in a file (.log or .gz). Lines are parsed in your browser and never uploaded.",
    }),
    sel("format", "Log format", "auto", [
      ["auto", "Detect automatically"],
      ["combined", "nginx combined / main"],
      ["json", "JSON lines"],
      ["leef", "LEEF"],
      ["custom", "Custom log_format (below)"],
    ]),
    txt("logFormat", "Custom log_format string", "", {
      placeholder: '$remote_addr - $remote_user [$time_local] "$request" $status $body_bytes_sent',
      help: "Only for the custom format: paste the log_format line from your nginx.conf.",
    }),
    ...extra,
  ];
}

const pct = (part: number, total: number) => (total ? `${((part / total) * 100).toFixed(1)}%` : "0.0%");

const utf8 = new TextDecoder();

/** URL-decode every valid %XX run; a bad escape or bad UTF-8 elsewhere must not hide the rest from the rules. */
function safeDecode(s: string): string {
  return s
    .replace(/\+/g, " ")
    .replace(/(?:%[0-9a-f]{2})+/gi, (run) => utf8.decode(Uint8Array.from(run.slice(1).split("%"), (hex) => Number.parseInt(hex, 16))));
}

function clampNum(v: unknown, def: number, min: number, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

function addBrowserNote(r: ScanReport, meta: AccessParseResult): void {
  r.notes.push(`Parsed locally in your browser from ${meta.source}; nothing was uploaded.`);
  if (meta.unparsed > 0) r.notes.push(`${meta.unparsed} line(s) did not match the selected log format and were skipped.`);
  if (meta.longLines > 0) r.notes.push(`${meta.longLines} line(s) longer than ${LOG_LIMITS.lineChars / 1024} KB were skipped.`);
}

// ------------------------------------------------------------------------------------------------ 1. Access Log Analyzer
defineScanTool({
  slug: "nginx-access-log-analyzer",
  name: "Access Log Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "topN"],
  options: accessOpts(num("topN", "Rows in each table", 10, 3, 100)),
  sample: { label: "Sample log with attacks and errors", options: {} },
  async run(input) {
    const limit = Math.trunc(clampNum(input.options.topN, 10, 3, 100));
    const statusMap = new Map<number, number>();
    const classCounts = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, other: 0 };
    const paths = new Map<string, number>();
    const ips = new Map<string, number>();
    const methods = new Map<string, number>();
    const agents = new Map<string, number>();
    const rt = new Reservoir();
    let totalBytes = 0;
    let firstTs = Infinity;
    let lastTs = -Infinity;

    const meta = await streamAccessLog(input, (rec) => {
      statusMap.set(rec.status, (statusMap.get(rec.status) ?? 0) + 1);
      if (rec.status >= 200 && rec.status < 300) classCounts["2xx"] += 1;
      else if (rec.status >= 300 && rec.status < 400) classCounts["3xx"] += 1;
      else if (rec.status >= 400 && rec.status < 500) classCounts["4xx"] += 1;
      else if (rec.status >= 500 && rec.status < 600) classCounts["5xx"] += 1;
      else classCounts.other += 1;

      bump(paths, rec.path);
      bump(ips, rec.ip);
      bump(methods, rec.method);
      if (rec.userAgent) bump(agents, rec.userAgent);
      totalBytes += rec.bytes;
      if (rec.requestTime !== null) rt.add(rec.requestTime);
      if (rec.time !== null) {
        if (rec.time < firstTs) firstTs = rec.time;
        if (rec.time > lastTs) lastTs = rec.time;
      }
    });

    const r = newReport("Access log analysis", "input");
    const n = meta.parsed;
    const rate5 = (classCounts["5xx"] / n) * 100;
    const rate4 = (classCounts["4xx"] / n) * 100;

    if (classCounts["5xx"] > 0 && rate5 >= 1) {
      add(r, {
        id: "RATE_5XX",
        severity: rate5 >= 5 ? "high" : "medium",
        title: `Elevated 5xx server error rate (${rate5.toFixed(1)}%)`,
        detail: `${classCounts["5xx"]} of ${n} requests returned 5xx server errors.`,
        fix: "Inspect error.log and upstream health for 500/502/503/504 responses.",
      });
    }
    if (classCounts["4xx"] > 0 && rate4 >= 10) {
      add(r, {
        id: "RATE_4XX",
        severity: rate4 >= 30 ? "medium" : "low",
        title: `High 4xx client error rate (${rate4.toFixed(1)}%)`,
        detail: `${classCounts["4xx"]} of ${n} requests returned 4xx errors (missing pages, bad requests or scanner probes).`,
        fix: "Check top 404/400 paths with the HTTP Status Code Analyzer or Suspicious Request Analyzer.",
      });
    }
    if (!r.findings.length) {
      add(r, {
        id: "ACCESS_OK",
        severity: "pass",
        title: "Access log error rates look healthy",
        detail: `${n.toLocaleString()} requests parsed with low 4xx/5xx error rates.`,
      });
    }

    r.tables.push({
      title: "Status codes",
      columns: ["Status", "Meaning", "Count", "Share"],
      rows: [...statusMap.entries()].sort((a, b) => b[1] - a[1]).map(([code, cnt]) => [code, statusInfo(code)[0], cnt, pct(cnt, n)]),
    });
    r.tables.push({
      title: "Top paths",
      columns: ["Path", "Requests", "Share"],
      rows: topN(paths, limit).map(([p, cnt]) => [p, cnt, pct(cnt, n)]),
    });
    r.tables.push({
      title: "Top client IPs",
      columns: ["IP", "Requests", "Share"],
      rows: topN(ips, limit).map(([ip, cnt]) => [ip, cnt, pct(cnt, n)]),
    });
    r.tables.push({
      title: "HTTP methods",
      columns: ["Method", "Requests", "Share"],
      rows: topN(methods, limit).map(([m, cnt]) => [m, cnt, pct(cnt, n)]),
    });
    if (agents.size) {
      r.tables.push({
        title: "Top user agents",
        columns: ["User-Agent", "Requests", "Share"],
        rows: topN(agents, limit).map(([ua, cnt]) => [ua, cnt, pct(cnt, n)]),
      });
    }

    r.charts.push({
      title: "Responses by status class",
      items: [
        { label: "2xx", value: classCounts["2xx"] },
        { label: "3xx", value: classCounts["3xx"] },
        { label: "4xx", value: classCounts["4xx"] },
        { label: "5xx", value: classCounts["5xx"] },
      ].filter((x) => x.value > 0),
    });

    const rtSorted = rt.seen ? rt.sorted() : [];
    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: n,
      uniqueIPs: ips.size,
      errors4xx: classCounts["4xx"],
      errors5xx: classCounts["5xx"],
      bandwidth: formatBytes(totalBytes),
      ...(rt.seen ? { p95ResponseTime: formatSeconds(percentile(rtSorted, 95)) } : {}),
      ...(Number.isFinite(firstTs) ? { span: `${new Date(firstTs).toISOString()} .. ${new Date(lastTs).toISOString()}` } : {}),
    };
    addBrowserNote(r, meta);
    return finish(r, "Access log analyzed", "Issues found in access log");
  },
});

// ------------------------------------------------------------------------------------------------ 2. HTTP Status Code Analyzer
defineScanTool({
  slug: "nginx-http-status-code-analyzer",
  name: "HTTP Status Code Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "topN"],
  options: accessOpts(num("topN", "Rows in each table", 5, 3, 100)),
  async run(input) {
    const limit = Math.trunc(clampNum(input.options.topN, 5, 3, 100));
    const statusMap = new Map<number, number>();
    const pathsByCode = new Map<number, Map<string, number>>();
    const classCounts = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };

    const meta = await streamAccessLog(input, (rec) => {
      statusMap.set(rec.status, (statusMap.get(rec.status) ?? 0) + 1);
      if (rec.status >= 200 && rec.status < 300) classCounts["2xx"] += 1;
      else if (rec.status >= 300 && rec.status < 400) classCounts["3xx"] += 1;
      else if (rec.status >= 400 && rec.status < 500) classCounts["4xx"] += 1;
      else if (rec.status >= 500 && rec.status < 600) classCounts["5xx"] += 1;

      if (rec.status >= 400) {
        let pm = pathsByCode.get(rec.status);
        if (!pm) {
          pm = new Map<string, number>();
          pathsByCode.set(rec.status, pm);
        }
        bump(pm, rec.path, 1, 5000);
      }
    });

    const r = newReport("HTTP status code analysis", "input");
    const n = meta.parsed;

    const notable: [number, "critical" | "high" | "medium" | "low", string][] = [
      [500, "high", "Check application logs and stack traces for unhandled exceptions."],
      [502, "high", "Check that the upstream service is running and reachable from nginx."],
      [503, "high", "Check upstream capacity, maintenance mode or rate-limiting (limit_req)."],
      [504, "high", "Inspect slow endpoints and proxy_read_timeout / upstream timeouts."],
      [499, "medium", "Clients closed the connection before nginx answered; optimize slow upstreams."],
      [429, "medium", "Rate limits are triggering; confirm whether traffic is legitimate or abusive."],
      [404, "low", "Fix broken links, missing assets or filter out scanner probes."],
      [403, "low", "Verify file permissions, index directive and allow/deny rules."],
      [401, "low", "Check authentication credentials or brute-force attempts."],
      [400, "low", "Check malformed client requests, large headers/cookies or traversal probes."],
    ];

    for (const [code, sev, fix] of notable) {
      const cnt = statusMap.get(code) ?? 0;
      if (!cnt) continue;
      const [label, desc] = statusInfo(code);
      add(r, {
        id: `STATUS_${code}`,
        severity: sev,
        title: `${cnt.toLocaleString()} × HTTP ${code} ${label} (${pct(cnt, n)})`,
        detail: desc,
        fix,
      });
    }

    if (!r.findings.length) {
      add(r, {
        id: "STATUS_CLEAN",
        severity: "pass",
        title: "No 4xx or 5xx error responses",
        detail: `All ${n.toLocaleString()} parsed requests succeeded or redirected cleanly.`,
      });
    }

    r.tables.push({
      title: "Status code breakdown",
      columns: ["Status", "Meaning", "Count", "Share"],
      rows: [...statusMap.entries()].sort((a, b) => b[1] - a[1]).map(([code, cnt]) => [code, statusInfo(code)[0], cnt, pct(cnt, n)]),
    });

    // Per-error-code top paths tables (prioritize 5xx and 404/400/403)
    const errorCodes = [...pathsByCode.entries()].sort((a, b) => (statusMap.get(b[0]) ?? 0) - (statusMap.get(a[0]) ?? 0)).slice(0, 5);
    for (const [code, pm] of errorCodes) {
      r.tables.push({
        title: `Top paths returning ${code}`,
        columns: ["Path", "Count"],
        rows: topN(pm, limit).map(([p, cnt]) => [p, cnt]),
      });
    }

    r.charts.push({
      title: "Requests by status class",
      items: [
        { label: "2xx", value: classCounts["2xx"] },
        { label: "3xx", value: classCounts["3xx"] },
        { label: "4xx", value: classCounts["4xx"] },
        { label: "5xx", value: classCounts["5xx"] },
      ].filter((x) => x.value > 0),
    });

    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: n,
      ok2xx: classCounts["2xx"],
      redirect3xx: classCounts["3xx"],
      client4xx: classCounts["4xx"],
      server5xx: classCounts["5xx"],
    };
    addBrowserNote(r, meta);
    return finish(r, "Status codes look healthy", "Error status codes found");
  },
});

// ------------------------------------------------------------------------------------------------ 3. Request Traffic Analyzer
defineScanTool({
  slug: "nginx-request-traffic-analyzer",
  name: "Request Traffic Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "bars"],
  options: accessOpts(num("bars", "Bars in the charts", 40, 10, 120)),
  async run(input) {
    const maxBars = Math.trunc(clampNum(input.options.bars, 40, 10, 120));
    const minuteReqs = new Map<number, number>();
    const minuteBytes = new Map<number, number>();
    const methods = new Map<string, number>();
    const protocols = new Map<string, number>();
    const pathBytes = new Map<string, number>();
    let totalBytes = 0;
    let untimed = 0;

    const meta = await streamAccessLog(input, (rec) => {
      totalBytes += rec.bytes;
      bump(methods, rec.method);
      bump(protocols, rec.protocol);
      bump(pathBytes, rec.path, rec.bytes);
      if (rec.time !== null) {
        const minKey = Math.floor(rec.time / 60_000) * 60_000;
        minuteReqs.set(minKey, (minuteReqs.get(minKey) ?? 0) + 1);
        minuteBytes.set(minKey, (minuteBytes.get(minKey) ?? 0) + rec.bytes);
      } else {
        untimed += 1;
      }
    });

    const r = newReport("Request traffic analysis", "input");
    const n = meta.parsed;

    // Build timeline buckets capped to maxBars while preserving exact total request sum.
    const sortedMins = [...minuteReqs.keys()].sort((a, b) => a - b);
    const items: { label: string; value: number }[] = [];
    if (sortedMins.length) {
      const start = sortedMins[0]!;
      const end = sortedMins[sortedMins.length - 1]!;
      const spanMin = Math.max(1, Math.round((end - start) / 60_000) + 1);
      const bucketMin = Math.max(1, Math.ceil(spanMin / maxBars));
      const bucketMs = bucketMin * 60_000;
      // Every bucket of the span is listed, so quiet periods show and count in the average.
      const buckets = new Array<number>(Math.floor((end - start) / bucketMs) + 1).fill(0);
      for (const [ts, cnt] of minuteReqs) buckets[Math.floor((ts - start) / bucketMs)]! += cnt;
      const multiDay = new Date(start).toISOString().slice(0, 10) !== new Date(end).toISOString().slice(0, 10);
      buckets.forEach((cnt, i) => {
        const iso = new Date(start + i * bucketMs).toISOString();
        items.push({ label: multiDay ? iso.slice(5, 16).replace("T", " ") : iso.slice(11, 16), value: cnt });
      });
    }
    const timedBuckets = items.length;
    if (untimed > 0) items.push({ label: "(no timestamp)", value: untimed });

    r.charts.push({ title: "Requests over time (UTC)", unit: "req", items });

    if (timedBuckets >= 3) {
      const vals = items.slice(0, timedBuckets).map((i) => i.value);
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const peak = Math.max(...vals);
      if (peak >= Math.max(10, avg * 3)) {
        const peakItem = items.find((i) => i.value === peak)!;
        add(r, {
          id: "TRAFFIC_SPIKE",
          severity: "medium",
          title: `Traffic spike at ${peakItem.label} (${peak} requests)`,
          detail: `Peak bucket is ${(peak / avg).toFixed(1)}× the average (${avg.toFixed(1)} req/bucket).`,
          fix: "Check whether the spike came from a campaign, a bot or a retry storm.",
        });
      }
    }
    if (!r.findings.length) {
      add(r, {
        id: "TRAFFIC_STEADY",
        severity: "pass",
        title: "No sharp traffic spikes detected",
        detail: `${n.toLocaleString()} requests (${formatBytes(totalBytes)}) across ${items.length} time bucket(s).`,
      });
    }

    r.tables.push({
      title: "Top paths by bandwidth",
      columns: ["Path", "Bandwidth", "Share"],
      rows: topN(pathBytes, 10).map(([p, b]) => [p, formatBytes(b), pct(b, totalBytes)]),
    });
    r.tables.push({
      title: "HTTP methods",
      columns: ["Method", "Requests", "Share"],
      rows: topN(methods, 10).map(([m, cnt]) => [m, cnt, pct(cnt, n)]),
    });
    r.tables.push({
      title: "HTTP protocols",
      columns: ["Protocol", "Requests", "Share"],
      rows: topN(protocols, 10).map(([p, cnt]) => [p, cnt, pct(cnt, n)]),
    });

    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: n,
      bandwidth: formatBytes(totalBytes),
      avgBytesPerRequest: formatBytes(totalBytes / n),
      buckets: items.length,
    };
    addBrowserNote(r, meta);
    return finish(r, "Traffic profile computed", "Traffic anomalies detected");
  },
});

// ------------------------------------------------------------------------------------------------ 4. Response Time Analyzer
defineScanTool({
  slug: "nginx-response-time-analyzer",
  name: "Response Time Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "slowSeconds"],
  options: accessOpts(num("topN", "Rows in each table", 10, 3, 100), num("slowSeconds", "Slow request threshold (s)", 1, 0.05, 600)),
  async run(input) {
    const limit = Math.trunc(clampNum(input.options.topN, 10, 3, 100));
    const slowSec = clampNum(input.options.slowSeconds, 1, 0.05, 600);
    const rt = new Reservoir();
    const byPath = new Map<string, { count: number; sum: number; max: number }>();
    const slowest: { time: number; status: number; method: string; path: string; ip: string }[] = [];
    let slowCount = 0;
    let timeoutHits = 0;
    const hist = [
      { label: "< 50 ms", max: 0.05, count: 0 },
      { label: "50-200 ms", max: 0.2, count: 0 },
      { label: "200-500 ms", max: 0.5, count: 0 },
      { label: "0.5-1 s", max: 1, count: 0 },
      { label: "1-5 s", max: 5, count: 0 },
      { label: "5-30 s", max: 30, count: 0 },
      { label: ">= 30 s", max: Infinity, count: 0 },
    ];

    const meta = await streamAccessLog(input, (rec) => {
      if (rec.requestTime === null) return;
      const t = rec.requestTime;
      rt.add(t);
      if (t >= slowSec) slowCount += 1;
      // A long download or poll is not a timeout: require a status that a timeout leaves behind.
      if (t >= 59.5 && (rec.status === 504 || rec.status === 499 || /\b504\b/.test(rec.upstreamStatus ?? ""))) timeoutHits += 1;
      for (const b of hist) {
        if (t < b.max) {
          b.count += 1;
          break;
        }
      }
      const cur = byPath.get(rec.path);
      if (cur) {
        cur.count += 1;
        cur.sum += t;
        if (t > cur.max) cur.max = t;
      } else if (byPath.size < 20_000) {
        byPath.set(rec.path, { count: 1, sum: t, max: t });
      }
      if (slowest.length < limit || t > slowest[slowest.length - 1]!.time) {
        slowest.push({ time: t, status: rec.status, method: rec.method, path: rec.path, ip: rec.ip });
        slowest.sort((a, b) => b.time - a.time);
        if (slowest.length > limit) slowest.pop();
      }
    });

    const r = newReport("Response time analysis", "input");
    if (rt.seen === 0) {
      add(r, {
        id: "NO_REQUEST_TIME",
        severity: "info",
        title: "No $request_time values found in this log",
        detail: "The standard nginx combined log format does not record response time, so latency percentiles cannot be calculated.",
        fix: "Add request_time=$request_time to your log_format (or use the Log Format Generator) and reload nginx.",
      });
      r.summary = { source: meta.source, format: meta.format, requests: meta.parsed, timedRequests: 0 };
      addBrowserNote(r, meta);
      return finish(r, "No timing field in log", "No timing field in log");
    }

    const sorted = rt.sorted();
    const p50 = percentile(sorted, 50);
    const p90 = percentile(sorted, 90);
    const p95 = percentile(sorted, 95);
    const p99 = percentile(sorted, 99);

    if (timeoutHits > 0) {
      add(r, {
        id: "TIMEOUT_HITS",
        severity: "high",
        title: `${timeoutHits} request(s) hit the ~60 s default timeout`,
        detail: "Requests clustering at 60 s usually mean nginx hit proxy_read_timeout / fastcgi_read_timeout waiting on an upstream.",
        fix: "Investigate slow upstream handlers or database queries; raise proxy_read_timeout only on endpoints that legitimately need it.",
      });
    }
    if (slowCount > 0) {
      add(r, {
        id: "SLOW_REQUESTS",
        severity: p95 >= slowSec ? "high" : "medium",
        title: `${slowCount} request(s) exceeded ${slowSec} s (${pct(slowCount, rt.seen)})`,
        detail: `p95 is ${formatSeconds(p95)}, p99 is ${formatSeconds(p99)}, max is ${formatSeconds(rt.max)}.`,
        fix: "Profile the slowest paths below and compare $request_time against $upstream_response_time.",
      });
    }
    if (!r.findings.length) {
      add(r, {
        id: "LATENCY_OK",
        severity: "pass",
        title: `All timed requests finished under ${slowSec} s`,
        detail: `p50 ${formatSeconds(p50)}, p95 ${formatSeconds(p95)}, max ${formatSeconds(rt.max)}.`,
      });
    }

    r.charts.push({
      title: "Response time distribution",
      unit: "req",
      items: hist.map((b) => ({ label: b.label, value: b.count })),
    });
    r.tables.push({
      title: "Slowest endpoints (by max time)",
      columns: ["Path", "Requests", "Avg", "Max"],
      rows: [...byPath.entries()]
        .sort((a, b) => b[1].max - a[1].max)
        .slice(0, limit)
        .map(([p, s]) => [p, s.count, formatSeconds(s.sum / s.count), formatSeconds(s.max)]),
    });
    r.tables.push({
      title: "Slowest individual requests",
      columns: ["Time", "Status", "Method", "Path", "Client IP"],
      rows: slowest.map((x) => [formatSeconds(x.time), x.status, x.method, x.path, x.ip]),
    });

    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: meta.parsed,
      timedRequests: rt.seen,
      p50: formatSeconds(p50),
      p90: formatSeconds(p90),
      p95: formatSeconds(p95),
      p99: formatSeconds(p99),
      max: formatSeconds(rt.max),
    };
    addBrowserNote(r, meta);
    return finish(r, "Response times look healthy", "Slow requests or timeouts detected");
  },
});

// ------------------------------------------------------------------------------------------------ 5. IP Traffic Analyzer
defineScanTool({
  slug: "nginx-ip-traffic-analyzer",
  name: "IP Traffic Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "topN"],
  options: accessOpts(num("topN", "Rows in each table", 15, 3, 100)),
  async run(input) {
    const limit = Math.trunc(clampNum(input.options.topN, 15, 3, 100));
    const stats = new Map<
      string,
      { reqs: number; errors: number; bytes: number; topPath: string; topPathCount: number; paths: Map<string, number> }
    >();
    let privateReqs = 0;

    const meta = await streamAccessLog(input, (rec) => {
      if (isPrivateIp(rec.ip)) privateReqs += 1;
      let s = stats.get(rec.ip);
      if (!s) {
        if (stats.size >= 50_000) return;
        s = { reqs: 0, errors: 0, bytes: 0, topPath: rec.path, topPathCount: 0, paths: new Map() };
        stats.set(rec.ip, s);
      }
      s.reqs += 1;
      if (rec.status >= 400) s.errors += 1;
      s.bytes += rec.bytes;
      if (s.paths.size < 50 || s.paths.has(rec.path)) {
        const c = (s.paths.get(rec.path) ?? 0) + 1;
        s.paths.set(rec.path, c);
        if (c > s.topPathCount) {
          s.topPathCount = c;
          s.topPath = rec.path;
        }
      }
    });

    const r = newReport("IP traffic analysis", "input");
    const n = meta.parsed;
    const ranked = [...stats.entries()].sort((a, b) => b[1].reqs - a[1].reqs);

    if (privateReqs / n >= 0.8) {
      add(r, {
        id: "PRIVATE_CLIENTS",
        severity: "medium",
        title: `Most requests (${pct(privateReqs, n)}) come from private / loopback IPs`,
        detail: "nginx is likely logging the address of a reverse proxy, load balancer or Docker bridge instead of the real visitor IP.",
        fix: "Configure set_real_ip_from <proxy_cidr>; real_ip_header X-Forwarded-For; real_ip_recursive on; in nginx.",
      });
    }

    const top = ranked[0];
    if (top && n >= 20 && top[1].reqs / n >= 0.5) {
      add(r, {
        id: "SINGLE_IP_DOMINANCE",
        severity: "medium",
        title: `Single IP ${top[0]} accounts for ${pct(top[1].reqs, n)} of all traffic`,
        detail: `${top[1].reqs.toLocaleString()} requests (${top[1].errors} errors) from one address.`,
        fix: "Verify whether this is a proxy, health checker, scraper or abusive client; add limit_req if needed.",
      });
    }

    const noisy = ranked.find(([, s]) => s.reqs >= 5 && s.errors / s.reqs >= 0.5);
    if (noisy) {
      add(r, {
        id: "HIGH_ERROR_IP",
        severity: "low",
        title: `IP ${noisy[0]} has a ${pct(noisy[1].errors, noisy[1].reqs)} error rate`,
        detail: `${noisy[1].errors} of ${noisy[1].reqs} requests returned 4xx/5xx.`,
        fix: "Inspect this IP in the Suspicious Request Analyzer to check for scanning or brute force.",
      });
    }

    if (!r.findings.length) {
      add(r, {
        id: "IP_DIST_OK",
        severity: "pass",
        title: "Client IP distribution looks normal",
        detail: `${stats.size.toLocaleString()} unique client IPs across ${n.toLocaleString()} requests.`,
      });
    }

    r.tables.push({
      title: "Top client IPs",
      columns: ["IP", "Requests", "Share", "Errors (4xx/5xx)", "Bandwidth", "Top path"],
      rows: ranked.slice(0, limit).map(([ip, s]) => [ip, s.reqs, pct(s.reqs, n), s.errors, formatBytes(s.bytes), s.topPath]),
    });

    r.charts.push({
      title: "Top client IPs",
      unit: "req",
      items: ranked.slice(0, Math.min(limit, 15)).map(([ip, s]) => ({ label: ip, value: s.reqs })),
    });

    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: n,
      uniqueIPs: stats.size,
      privateIPRequests: privateReqs,
    };
    addBrowserNote(r, meta);
    return finish(r, "IP traffic analyzed", "IP traffic issues detected");
  },
});

// ------------------------------------------------------------------------------------------------ 6. Upstream Response Analyzer
defineScanTool({
  slug: "nginx-upstream-response-analyzer",
  name: "Upstream Response Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "slowSeconds"],
  options: accessOpts(num("slowSeconds", "Slow upstream threshold (s)", 1, 0.05, 600)),
  async run(input) {
    const slowSec = clampNum(input.options.slowSeconds, 1, 0.05, 600);
    const upstreams = new Map<string, { reqs: number; err5xx: number; retries: number; times: Reservoir }>();
    const allTimes = new Reservoir();
    let withUpstream = 0;
    let retried = 0;
    let err5xx = 0;
    let slowCount = 0;

    const meta = await streamAccessLog(input, (rec) => {
      const hasAddr = Boolean(rec.upstreamAddr);
      const hasTime = Boolean(rec.upstreamResponseTime?.length);
      const hasStatus = Boolean(rec.upstreamStatus);
      if (!hasAddr && !hasTime && !hasStatus) return;

      withUpstream += 1;
      // nginx separates retries with "," and internal redirects (a new upstream group) with " : ".
      const groups = (v: string) => v.split(/\s+:\s+/).map((g) => g.split(/\s*,\s*/).filter(Boolean));
      const addrGroups = groups(rec.upstreamAddr ?? "(unknown)");
      const statusGroups = groups(rec.upstreamStatus ?? "");
      const addrs = addrGroups.flat();
      const statuses = statusGroups.flat();
      const times = rec.upstreamResponseTime ?? [];

      const attempts = Math.max(addrs.length, statuses.length, times.length);
      const layout = rec.upstreamAddr ? addrGroups : rec.upstreamStatus ? statusGroups : [times];
      if (layout.some((g) => g.length > 1)) retried += 1;
      const groupEnds = new Set<number>();
      let end = -1;
      for (const g of layout) groupEnds.add((end += g.length));

      for (let i = 0; i < attempts; i++) {
        const addr = addrs[i] ?? addrs[addrs.length - 1] ?? "(unknown)";
        const st = Number(statuses[i] ?? statuses[statuses.length - 1] ?? 0);
        const t = times[i];
        let u = upstreams.get(addr);
        if (!u) {
          if (upstreams.size >= 5000) continue;
          u = { reqs: 0, err5xx: 0, retries: 0, times: new Reservoir(2000) };
          upstreams.set(addr, u);
        }
        u.reqs += 1;
        if (st >= 500 && st < 600) {
          u.err5xx += 1;
          err5xx += 1;
        }
        if (i < attempts - 1 && !groupEnds.has(i)) u.retries += 1;
        if (t !== undefined && t !== null) {
          u.times.add(t);
          allTimes.add(t);
          if (t >= slowSec) slowCount += 1;
        }
      }
    });

    const r = newReport("Upstream response analysis", "input");
    if (withUpstream === 0) {
      add(r, {
        id: "NO_UPSTREAM",
        severity: "info",
        title: "No upstream fields found in this log",
        detail: "The log does not include $upstream_addr, $upstream_status or $upstream_response_time.",
        fix: 'Add upstream_addr="$upstream_addr" upstream_status="$upstream_status" upstream_response_time="$upstream_response_time" to your log_format.',
      });
      r.summary = { source: meta.source, format: meta.format, requests: meta.parsed, upstreamRequests: 0, retried: 0 };
      addBrowserNote(r, meta);
      return finish(r, "No upstream fields in log", "No upstream fields in log");
    }

    if (retried > 0) {
      add(r, {
        id: "RETRIES",
        severity: "medium",
        title: `${retried} request(s) retried across multiple upstream attempts`,
        detail: "Comma-separated upstream_addr / upstream_status values mean nginx failed on one peer and retried via proxy_next_upstream.",
        fix: "Check the failing peer's health, timeouts and max_fails / fail_timeout settings.",
      });
    }
    if (err5xx > 0) {
      add(r, {
        id: "UPSTREAM_5XX",
        severity: "high",
        title: `${err5xx} upstream attempt(s) returned 5xx`,
        detail: "Backends returned 500/502/503/504 errors.",
        fix: "Inspect the affected upstream server logs and health checks.",
      });
    }
    if (slowCount > 0) {
      add(r, {
        id: "UPSTREAM_SLOW",
        severity: "medium",
        title: `${slowCount} upstream response(s) exceeded ${slowSec} s`,
        detail: `Max upstream response time was ${formatSeconds(allTimes.max)}.`,
        fix: "Profile slow backend endpoints and database queries.",
      });
    }
    if (!r.findings.length) {
      add(r, {
        id: "UPSTREAM_OK",
        severity: "pass",
        title: "Upstream responses look healthy",
        detail: `${withUpstream.toLocaleString()} proxied requests with no retries or 5xx errors.`,
      });
    }

    r.tables.push({
      title: "Upstream servers",
      columns: ["Upstream", "Attempts", "5xx", "Failed before retry", "p95", "Max"],
      rows: [...upstreams.entries()]
        .sort((a, b) => b[1].reqs - a[1].reqs)
        .map(([addr, u]) => {
          const s = u.times.sorted();
          return [
            addr,
            u.reqs,
            u.err5xx,
            u.retries,
            s.length ? formatSeconds(percentile(s, 95)) : "-",
            s.length ? formatSeconds(u.times.max) : "-",
          ];
        }),
    });

    const sorted = allTimes.sorted();
    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: meta.parsed,
      upstreamRequests: withUpstream,
      retried,
      upstream5xx: err5xx,
      ...(sorted.length ? { p95UpstreamTime: formatSeconds(percentile(sorted, 95)), maxUpstreamTime: formatSeconds(allTimes.max) } : {}),
    };
    addBrowserNote(r, meta);
    return finish(r, "Upstreams look healthy", "Upstream errors or retries detected");
  },
});

// ------------------------------------------------------------------------------------------------ 7. Suspicious Request Analyzer
interface AttackRule {
  id: string;
  title: string;
  baseSeverity: "high" | "medium";
  detail: string;
  fix: string;
  test: (rec: AccessRecord, decodedUri: string) => boolean;
}

const ATTACK_RULES: AttackRule[] = [
  {
    id: "SQLI",
    title: "SQL injection attempt",
    baseSeverity: "high",
    detail: "Request URI contains SQL injection syntax (UNION SELECT, boolean tautology, SLEEP/BENCHMARK or stacked query).",
    fix: "Use parameterized queries in the application; consider rate-limiting or WAF rules for abusive IPs.",
    test: (_r, u) =>
      /\bunion\s+(?:all\s+)?select\b/i.test(u) ||
      /(?:'|%27)\s*(?:or|and)\s+['"]?\d+['"]?\s*=\s*['"]?\d+/i.test(u) ||
      /\b(?:sleep|benchmark|waitfor\s+delay|pg_sleep)\s*\(/i.test(u) ||
      /;\s*(?:drop|delete|insert|update|alter)\s+(?:table|from|into)\b/i.test(u),
  },
  {
    id: "TRAVERSAL",
    title: "Path traversal attempt",
    baseSeverity: "high",
    detail: "Request URI attempts to escape the document root using ../ sequences or sensitive OS paths.",
    fix: "Ensure nginx alias/root blocks do not expose parent directories and keep merge_slashes on.",
    test: (r, u) =>
      /(?:\.\.[/\\]){2,}|(?:^|[/\\])\.\.[/\\](?:etc|proc|windows|winnt|boot\.ini)/i.test(u) ||
      /%2e%2e(?:%2f|%5c|\/)/i.test(r.uri) ||
      /\/etc\/(?:passwd|shadow|hosts)\b/i.test(u),
  },
  {
    id: "LOG4SHELL",
    title: "Log4Shell (JNDI) exploit attempt",
    baseSeverity: "high",
    detail: "Request URI or User-Agent contains a ${jndi:...} lookup payload targeting Log4j.",
    fix: "Verify no backend Java service uses vulnerable Log4j versions and block ${jndi: payloads at the edge.",
    test: (r, u) => /\$\{[^}]*jndi\s*:/i.test(u) || /\$\{[^}]*jndi\s*:/i.test(r.userAgent ?? ""),
  },
  {
    id: "XSS",
    title: "Cross-site scripting (XSS) probe",
    baseSeverity: "medium",
    detail: "Request URI contains HTML/JavaScript injection patterns.",
    fix: "Encode output in the application and enforce a strict Content-Security-Policy header.",
    test: (_r, u) => /<\s*script\b|javascript\s*:|\bon(?:error|load|mouseover|focus)\s*=/i.test(u),
  },
  {
    id: "SENSITIVE_FILE",
    title: "Sensitive file or backup probe",
    baseSeverity: "medium",
    detail: "Client probed for secrets, dotfiles, VCS metadata or config backups (.env, .git, wp-config, etc.).",
    fix: "Block dotfiles in nginx with `location ~ /\\.(?!well-known) { deny all; }` and never store backups in the web root.",
    test: (_r, u) =>
      /(?:^|\/)(?:\.env(?:\.[^/?]*)?|\.git(?:\/|$)|\.htaccess|\.htpasswd|\.svn(?:\/|$)|\.DS_Store|wp-config\.php(?:\.bak|~)?|composer\.json|phpinfo\.php|server-status|actuator(?:\/env|\/heapdump)?)(?:[?#]|$)/i.test(
        u,
      ),
  },
  {
    id: "SCANNER_UA",
    title: "Security scanner User-Agent",
    baseSeverity: "medium",
    detail: "Requests came from a known vulnerability scanner or automated exploit tool.",
    fix: "Review whether this was an authorized security scan; otherwise block or rate-limit the source IP.",
    test: (r) =>
      /\b(?:sqlmap|nikto|nessus|acunetix|masscan|zgrab|nmap|wpscan|dirbuster|gobuster|ffuf|nuclei|hydra|burpsuite)\b/i.test(
        r.userAgent ?? "",
      ),
  },
];

const LOGIN_PATH_RE = /^\/(?:wp-login\.php|xmlrpc\.php|login|signin|admin\/login|api\/(?:v\d+\/)?(?:auth\/)?login|oauth\/token)(?:$|\?)/i;

defineScanTool({
  slug: "nginx-suspicious-request-analyzer",
  name: "Suspicious Request Analyzer",
  group: G,
  kind: "analyzer",
  basic: ["format", "bruteThreshold"],
  options: accessOpts(
    num("topN", "Rows in each table", 10, 3, 100),
    num("bruteThreshold", "Brute force: failed login attempts per IP", 10, 3, 1000),
  ),
  async run(input) {
    const limit = Math.trunc(clampNum(input.options.topN, 10, 3, 100));
    const bruteThreshold = Math.trunc(clampNum(input.options.bruteThreshold, 10, 3, 1000));

    const hits = new Map<string, { count: number; ok2xx: number; evidence: string }>();
    const suspiciousIps = new Map<string, number>();
    const loginAttempts = new Map<string, { count: number; ok2xx: number; sample: string }>();

    const meta = await streamAccessLog(input, (rec) => {
      const decoded = safeDecode(rec.uri);
      let matched = false;
      for (const rule of ATTACK_RULES) {
        if (!rule.test(rec, decoded)) continue;
        matched = true;
        const is2xx = rec.status >= 200 && rec.status < 300;
        const cur = hits.get(rule.id);
        const ev = `${rec.ip} "${rec.method} ${decoded}" ${rec.status}${rec.userAgent ? ` (${rec.userAgent})` : ""}`.slice(0, 260);
        if (cur) {
          cur.count += 1;
          if (is2xx) cur.ok2xx += 1;
        } else {
          hits.set(rule.id, { count: 1, ok2xx: is2xx ? 1 : 0, evidence: ev });
        }
      }
      if (rec.method === "POST" && LOGIN_PATH_RE.test(rec.path)) {
        const cur = loginAttempts.get(rec.ip);
        const is2xx = rec.status >= 200 && rec.status < 300;
        if (cur) {
          cur.count += 1;
          if (is2xx) cur.ok2xx += 1;
        } else if (loginAttempts.size < 20_000) {
          loginAttempts.set(rec.ip, {
            count: 1,
            ok2xx: is2xx ? 1 : 0,
            sample: `${rec.ip} "${rec.method} ${rec.path}" ${rec.status}`,
          });
        }
      }
      if (matched) bump(suspiciousIps, rec.ip);
    });

    const r = newReport("Suspicious request analysis", "input");

    for (const rule of ATTACK_RULES) {
      const h = hits.get(rule.id);
      if (!h) continue;
      add(r, {
        id: rule.id,
        severity: h.ok2xx > 0 ? "critical" : rule.baseSeverity,
        title: `${rule.title} (${h.count} hit${h.count === 1 ? "" : "s"}${h.ok2xx > 0 ? `, ${h.ok2xx} returned 2xx` : ""})`,
        detail:
          h.ok2xx > 0
            ? `${rule.detail} At least one matching request returned HTTP 2xx — verify the application was not affected.`
            : rule.detail,
        fix: rule.fix,
        evidence: h.evidence,
      });
    }

    const bruteIps = [...loginAttempts.entries()].filter(([, v]) => v.count >= bruteThreshold).sort((a, b) => b[1].count - a[1].count);
    if (bruteIps.length) {
      for (const [ip, v] of bruteIps) bump(suspiciousIps, ip, v.count);
      const topBrute = bruteIps[0]!;
      add(r, {
        id: "BRUTE_FORCE",
        severity: topBrute[1].ok2xx > 0 ? "high" : "medium",
        title: `Possible login brute force from ${bruteIps.length} IP(s) (top: ${topBrute[0]}, ${topBrute[1].count} POSTs)`,
        detail: `${topBrute[0]} sent ${topBrute[1].count} POST requests to a login endpoint (threshold ${bruteThreshold}).`,
        fix: "Add a strict limit_req zone on login endpoints, enable account lockout/MFA or deploy fail2ban.",
        evidence: topBrute[1].sample,
      });
    }

    if (!r.findings.length) {
      add(r, {
        id: "CLEAN",
        severity: "pass",
        title: "No suspicious request patterns detected",
        detail: `Scanned ${meta.parsed.toLocaleString()} requests against SQLi, path traversal, Log4Shell, XSS, sensitive-file, scanner and brute-force rules.`,
      });
    }

    if (suspiciousIps.size) {
      r.tables.push({
        title: "Top suspicious client IPs",
        columns: ["IP", "Suspicious hits"],
        rows: topN(suspiciousIps, limit).map(([ip, cnt]) => [ip, cnt]),
      });
    }

    r.summary = {
      source: meta.source,
      format: meta.format,
      requests: meta.parsed,
      suspiciousCategories: hits.size + (bruteIps.length ? 1 : 0),
      suspiciousIPs: suspiciousIps.size,
    };
    addBrowserNote(r, meta);
    return finish(r, "No suspicious activity found", "Suspicious requests detected in access log");
  },
});
