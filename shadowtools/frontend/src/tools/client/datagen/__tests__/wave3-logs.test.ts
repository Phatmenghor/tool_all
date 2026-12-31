import { expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const lineCases: [string, RegExp][] = [
  ["application", /^\S+ ERROR \[[^\]]+\] .+ user=\S+ requestId=[a-f0-9]{12}$/],
  ["server", /^\S+ web-01 \w+\[\d+\]: ERROR .+$/],
  ["nginx-access", /^\S+ - - \[.+ \+0000\] "[A-Z]+ \/\S* HTTP\/1\.1" [45]\d\d \d+ "-" ".+"$/],
  [
    "nginx-error",
    /^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d \[error\] \d+#0: \*\d+ .+, client: \S+, server: example\.test, request: ".+ HTTP\/1\.1"$/,
  ],
  ["apache-access", /^\S+ - \S+ \[.+ \+0000\] "[A-Z]+ \/\S* HTTP\/1\.1" [45]\d\d \d+ "https:\/\/example\.test\/" ".+"$/],
  ["apache-error", /^\[\w{3} \w{3} \d\d \d\d:\d\d:\d\d\.\d{6} \d{4}\] \[error\] \[pid \d+\] \[client \S+:\d+\] .+$/],
  ["spring-boot", /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3}  ERROR \d+ --- \[[^\]]+\] [\w.]+ : .+$/],
  ["java-exception", /^\S+ ERROR java\.[\w.]+Exception: .+\n\tat .+\.java:\d+\)\n\tat .+\.java:\d+\)\n\tat .+\.java:\d+\)$/],
  [
    "python-error",
    /^\S+ ERROR Traceback \(most recent call last\):\n  File ".+\.py", line \d+, in \w+\n[^\n]+\n  File ".+\.py", line \d+, in \w+\n    raise \w+Error\(".+"\)$/,
  ],
  ["postgresql", /^\d{4}-\d\d-\d\d \S+ UTC \[\d+\] ERROR:  .+$/],
  ["mysql", /^\S+ \d+ \[ERROR\] \[MY-\d{6}\] \[Server\] .+$/],
  ["kubernetes", /^\S+ E\d{4} \d+ \w+\.go:\d+\] pod=default\/[\w-]+ .+$/],
  ["linux-syslog", /^\w{3}\s+\d{1,2} \d\d:\d\d:\d\d web-01 \w+\[\d+\]: .+$/],
  ["structured", /^time=\S+ level=error service=\S+ msg="[^"]+" user=\S+ duration_ms=\d+ request_id=[a-f0-9]{12}$/],
  ["cef", /^CEF:0\|[^|]+\|[^|]+\|[^|]+\|\d+\|[^|]+\|[0-9]\|src=\S+ dst=\S+ spt=\d+ dpt=\d+ suser=\S+ rt=\d+$/],
  ["leef", /^LEEF:2\.0\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|\^\|src=[^^]+\^dst=[^^]+\^usrName=[^^]+\^devTime=[^^]+\^sev=\d+$/],
  ["http-request", /^\S+ [A-Z]+ \/\S* [45]\d\d \d+ms \d+B \S+ ".+"$/],
  ["http-error", /^\S+ [A-Z]+ \/\S* [45]\d\d .+ client=\S+ trace=[a-f0-9]{16}$/],
];
const from = Date.UTC(2026, 1, 2, 3, 4, 5);
async function logs(slug: string, count: number) {
  const result = await DG_ENGINES[slug]({
    text: "",
    options: { count, format: "json", seed: slug, errorPercent: 100, anchor: new Date(from).toISOString() },
  });
  expect(result).toBeInstanceOf(TextOut);
  return (result as TextOut).text
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
}
for (const [index, [name, pattern]] of lineCases.entries()) {
  const slug = name === "linux-syslog" ? "linux-syslog-generator" : `${name}-log-generator`;
  it(`[${slug}] parses the forced-error records in the requested log grammar`, async () => {
    const count = index + 2;
    const rows = await logs(slug, count);
    expect(rows).toHaveLength(count);
    for (const row of rows) expect(row.line).toMatch(pattern);
  });
}
const structuredCases = [
  ["docker-log-generator", { stream: "stderr", time: expect.stringMatching(/Z$/), log: expect.stringMatching(/^ERROR .+\n$/) }],
  ["node-js-log-generator", { level: 50, time: expect.any(Number), reqId: expect.stringMatching(/^[0-9a-f]{8}$/) }],
  ["json-log-generator", { level: "ERROR", timestamp: expect.stringMatching(/Z$/), requestId: expect.stringMatching(/^[0-9a-f]{12}$/) }],
] as const;
for (const [slug, expected] of structuredCases) {
  it(`[${slug}] parses JSON Lines with error-level fields`, async () => {
    const rows = await logs(slug, 4);
    expect(rows).toHaveLength(4);
    for (const row of rows) expect(row).toMatchObject(expected);
  });
}
const metrics = [
  ["cpu-usage-data-generator", "cpu_usage_percent", "%"],
  ["memory-usage-data-generator", "memory_used_percent", "%"],
  ["disk-usage-data-generator", "disk_used_percent", "%"],
  ["network-usage-data-generator", "network_throughput_mbps", "Mbps"],
  ["api-latency-data-generator", "api_latency_ms", "ms"],
] as const;
for (const [index, [slug, metric, unit]] of metrics.entries()) {
  it(`[${slug}] records exactly spaced samples with the expected unit`, async () => {
    const intervalSeconds = 7 + index;
    const output = (await DG_ENGINES[slug]({
      text: "",
      options: { points: 3, intervalSeconds, format: "json", seed: slug, anchor: new Date(from).toISOString() },
    })) as TextOut;
    const rows = JSON.parse(output.text);
    expect(rows).toHaveLength(3);
    for (const [i, row] of rows.entries()) {
      expect(Date.parse(row.timestamp)).toBe(from - (3 - i) * intervalSeconds * 1000);
      expect(row).toMatchObject({ metric, unit });
      expect(row.value).toBeGreaterThanOrEqual(0);
      if (unit === "%") expect(row.value).toBeLessThanOrEqual(100);
    }
  });
}
