/* Report building blocks shared by the log analyzers: options, time buckets, tables and the common summary. */
import { ClientToolError } from "../../shared/report";
import type { ClientToolInput } from "@/tools/types";
import { Opts } from "../../shared/opts";
import { add, type ReportChart, type ScanReport } from "../analyze/report-model";
import { area, num, sel, txt, type OptSpec } from "../tools/common";
import { analyzeLog, LogStats, type LogSourceInfo } from "./engine";
import { type LogFormatId } from "./parse";

export const SAMPLE_ACCESS = `203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0" request_time=0.012 upstream_response_time="0.010" upstream_addr="10.0.0.11:3000" upstream_status="200"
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

/** The log input options every access log tool has. */
export const logOpts = (sample = SAMPLE_ACCESS): OptSpec[] => [
  area("input", "Access log (paste, or use Open file for large logs)", sample, {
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
];

export const topNOpt = (def = 10): OptSpec => num("topN", "Rows in each table", def, 3, 100);

export interface LogRun {
  stats: LogStats;
  info: LogSourceInfo;
  o: Opts;
}

/** Parse the log from the engine input; refuses logs where nothing could be parsed. */
export async function runLog(input: ClientToolInput, each?: Parameters<typeof analyzeLog>[1]["each"]): Promise<LogRun> {
  const o = new Opts(input.options);
  const text = o.str("input", "") || input.text || "";
  if (!text.trim() && !(input.files && input.files.length))
    throw new ClientToolError("MISSING_OPTION", "Paste an access log or open a log file first.");
  const format = o.choice("format", ["auto", "combined", "json", "leef", "custom"] as const, "auto") as LogFormatId;
  const customFormat = o.str("logFormat", "") ?? "";
  const { stats, info } = await analyzeLog(
    { text, files: input.files, onProgress: input.onProgress },
    { format, customFormat, ...(each ? { each } : {}) },
  );
  if (stats.parsed === 0) {
    throw new ClientToolError(
      "INVALID_INPUT",
      `No line could be parsed (${stats.lines} line(s) read, format: ${stats.format || format}). First line: ${(stats.skippedSamples[0] ?? "").slice(0, 120)}. Pick the right log format, or choose Custom and paste your log_format.`,
    );
  }
  return { stats, info, o };
}

/** Summary every log report starts with, plus parse-quality findings. */
export function baseSummary(r: ScanReport, s: LogStats, info: LogSourceInfo): void {
  r.summary = {
    source: info.source,
    format: s.format,
    lines: s.lines,
    parsed: s.parsed,
    skipped: s.skipped,
    from: s.first !== null ? new Date(s.first).toISOString().slice(0, 19).replace("T", " ") + " UTC" : null,
    to: s.last !== null ? new Date(s.last).toISOString().slice(0, 19).replace("T", " ") + " UTC" : null,
    totalBytes: s.bytes,
    ...r.summary,
  };
  if (info.truncated)
    add(r, {
      id: "LOG_TRUNCATED",
      severity: "info",
      title: "The log was cut at 200 MB",
      detail: "Only the first 200 MB were analysed to protect your browser's memory.",
      fix: "Analyse the rest separately (split -l or logrotate'd files).",
    });
  if (s.skipped > 0 && s.skipped / s.lines > 0.1)
    add(r, {
      id: "LOG_PARSE_RATE",
      severity: "medium",
      title: `${s.skipped} of ${s.lines} lines could not be parsed`,
      detail: "Results cover only the parsed lines. A different log_format may be in use.",
      fix: "Choose the matching format, or Custom with your log_format string.",
      evidence: s.skippedSamples[0],
    });
  r.notes.push(
    "The log was read in chunks inside your browser and was not uploaded. Large logs are processed on the page thread with periodic pauses, so keep the tab open.",
  );
}

/** Choose a bucket length (minutes) so a range fits in about `bars` bars. */
export function bucketMinutes(spanMin: number, bars = 40): number {
  const steps = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 10080];
  return steps.find((s) => spanMin / s <= bars) ?? 10080;
}

const label = (ms: number, bucket: number) => {
  const d = new Date(ms);
  const iso = d.toISOString();
  return bucket >= 1440 ? iso.slice(5, 10) : `${iso.slice(5, 10)} ${iso.slice(11, 16)}`;
};

export interface TimePoint {
  label: string;
  n: number;
  bytes: number;
  e4: number;
  e5: number;
  start: number;
}

/** Re-bucket the per-minute counters. */
export function timeline(s: LogStats, bars = 40): { bucket: number; points: TimePoint[] } {
  if (!s.minutes.size) return { bucket: 1, points: [] };
  const keys = [...s.minutes.keys()];
  const min = Math.min(...keys);
  const max = Math.max(...keys);
  const bucket = bucketMinutes(max - min + 1, bars);
  const map = new Map<number, TimePoint>();
  for (const [k, v] of s.minutes) {
    const b = Math.floor(k / bucket) * bucket;
    let p = map.get(b);
    if (!p) {
      p = { label: label(b * 60_000, bucket), n: 0, bytes: 0, e4: 0, e5: 0, start: b * 60_000 };
      map.set(b, p);
    }
    p.n += v.n;
    p.bytes += v.bytes;
    p.e4 += v.e4;
    p.e5 += v.e5;
  }
  return { bucket, points: [...map.values()].sort((a, b) => a.start - b.start) };
}

export const pct = (a: number, b: number): string => (b ? `${((a / b) * 100).toFixed(1)}%` : "0%");
export const fmtBytes = (n: number): string =>
  n >= 1073741824
    ? `${(n / 1073741824).toFixed(2)} GB`
    : n >= 1048576
      ? `${(n / 1048576).toFixed(1)} MB`
      : n >= 1024
        ? `${(n / 1024).toFixed(1)} KB`
        : `${n} B`;
export const sec = (v: number | null): string => (v === null ? "" : v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);

export const barChart = (title: string, items: [string, number][], unit?: string): ReportChart => ({
  title,
  ...(unit ? { unit } : {}),
  items: items.map(([label, value]) => ({ label, value })),
});

const BOT =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|embedly|quora|pinterest|semrush|ahrefs|mj12|dotbot|petalbot|bytespider|yandex|baidu|duckduck|curl|wget|python-requests|go-http-client|okhttp|java\/|libwww|httpclient|scrapy|headless/i;
export const isBot = (ua: string): boolean => !ua || ua === "-" || BOT.test(ua);

/** Class of a status code, e.g. 2xx. */
export const statusClass = (c: number): string => `${Math.floor(c / 100)}xx`;
