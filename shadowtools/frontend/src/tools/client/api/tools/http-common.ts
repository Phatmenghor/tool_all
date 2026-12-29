/* Shared helpers of the HTTP tool files: report formatting, shared option definitions and the network wrapper. */
import { Opts } from "../../shared/opts";
import type { Issue } from "../core/http";
import { emptyRequest, type RequestSpec } from "../core/request";
import { CORS_NOTE, isFailure, previewOf, sendRequest, type SendFailure, type SendResult } from "../core/send";
import { LIMITS, boolOpt, numOpt, pick, type ApiOption, type Pair } from "../core/spec";

export const TAB = "\u0009";

/** Aligned plain-text table. */
const columns: Record<string, string> = {
  "Name": "ឈ្មោះ",
  "Canonical": "ឈ្មោះស្តង់ដារ",
  "Value": "តម្លៃ",
  "Code": "កូដ",
  "Reason": "មូលហេតុ",
  "Class": "ក្រុម",
  "Meaning": "អត្ថន័យ",
  "Method": "វិធីសាស្ត្រ",
  "Safe": "មានសុវត្ថិភាព",
  "Idempotent": "លទ្ធផលដដែលពេលធ្វើឡើងវិញ",
  "Cacheable": "អាចរក្សាទុកក្នុងឃ្លាំងបណ្ដោះអាសន្ន",
  "Request body": "តួសំណើ",
  "Defined in": "កំណត់ក្នុង",
  "Field": "វាល",
  "Decoded": "ក្រោយឌិកូដ",
  "Status": "ស្ថានភាព",
  "Kind": "ប្រភេទ",
  "Cache / note": "ឃ្លាំងបណ្ដោះអាសន្ន / កំណត់ចំណាំ"
};

export function table(head: string[], rows: string[][]): string {
  head = head.map((label) => pick([label, columns[label] ?? label]));
  const all = [head, ...rows];
  const w = head.map((_, i) => Math.min(60, Math.max(...all.map((r) => (r[i] ?? "").length))));
  const line = (r: string[]) =>
    r
      .map((c, i) => (i === r.length - 1 ? (c ?? "") : (c ?? "").padEnd(w[i])))
      .join("  ")
      .trimEnd();
  return [line(head), line(w.map((n) => "-".repeat(n))), ...rows.map(line)].join("\n");
}

export const section = (title: string, body: string): string => `== ${title} ==\n${body.trim() ? body.trimEnd() : "(none)"}\n`;

export function fmtIssues(issues: readonly Issue[], hideInfo = false): string {
  const list = issues.filter((i) => !hideInfo || i.level !== "info");
  const order = { error: 0, warn: 1, info: 2 } as const;
  return [...list]
    .sort((a, b) => order[a.level] - order[b.level])
    .map((i) => `[${i.level.toUpperCase()}] ${i.message}`)
    .join("\n");
}

export const countIssues = (issues: readonly Issue[]): { errors: number; warnings: number; infos: number } => ({
  errors: issues.filter((i) => i.level === "error").length,
  warnings: issues.filter((i) => i.level === "warn").length,
  infos: issues.filter((i) => i.level === "info").length,
});

export const verdict = (issues: readonly Issue[]): string => {
  const c = countIssues(issues);
  return c.errors
    ? `INVALID: ${c.errors} error(s), ${c.warnings} warning(s)`
    : c.warnings
      ? `VALID with ${c.warnings} warning(s)`
      : "VALID";
};

/** Pairs of option definitions reused across the HTTP tools. */
export const HEADERS_IN: Pair = [
  "Header lines (`Name: value`), optionally preceded by a request line or status line. CRLF or LF.",
  "បន្ទាត់ header (`ឈ្មោះ: តម្លៃ`) អាចមានបន្ទាត់សំណើ ឬបន្ទាត់ស្ថានភាពនៅខាងមុខ។ CRLF ឬ LF។",
];
export const REDACT_DESC: Pair = [
  "Replace credentials (Authorization, Cookie, API keys) in the output with <redacted>.",
  "ជំនួសព័ត៌មានសម្ងាត់ (Authorization, Cookie, API key) ក្នុងលទ្ធផលដោយ <redacted>។",
];

export const redactOpt = (def = true): ApiOption => ({ name: "redact", type: "boolean", default: def, desc: REDACT_DESC });

/** Options every request-sending HTTP tool has. */
export const netOptions = (): ApiOption[] => [boolOpt("dryRun", false), redactOpt(true), numOpt("timeoutMs", 15000, 100, LIMITS.timeoutMs)];

export const modeOption = (): ApiOption => ({
  name: "mode",
  type: "select",
  default: "auto",
  options: [{ value: "auto" }, { value: "request" }, { value: "response" }],
  desc: ["Whether the headers are a request, a response or detected automatically.", "ថា header ជាសំណើ ការឆ្លើយតប ឬរកឃើញដោយស្វ័យប្រវត្តិ។"],
});

/** The test seam: a fetch implementation passed through the options object. */
export function fetchOf(o: Opts): typeof fetch | undefined {
  const f = o.raw.fetchImpl;
  return typeof f === "function" ? (f as typeof fetch) : undefined;
}

export function requestSpec(method: string, url: string, headers: { name: string; value: string }[] = []): RequestSpec {
  const s = emptyRequest();
  s.method = method;
  s.url = url;
  s.headers = headers;
  return s;
}

export const isUrlInput = (t: string): boolean => /^\s*https?:\/\/\S+\s*$/i.test(t);

export interface Fetched {
  res?: SendResult;
  fail?: SendFailure;
  text: string;
}

/** Previews or sends one request and returns the text block every network tool prints first. */
export async function runNetwork(spec: RequestSpec, o: Opts, how: { noteForBrowser?: string[] } = {}): Promise<Fetched> {
  const pv = previewOf(spec);
  const lines: string[] = [];
  lines.push(`Target: ${pv.target.host} (${pv.target.kind})`);
  for (const n of pv.notes) lines.push(n);
  for (const n of how.noteForBrowser ?? []) lines.push(n);
  lines.push("", "Equivalent cURL:", pv.curl);
  if (o.bool("dryRun", false)) {
    lines.push("", "Dry run: nothing was sent.");
    return { text: lines.join("\n") };
  }
  const res = await sendRequest(spec, {
    timeoutMs: o.int("timeoutMs", 15000, 100, LIMITS.timeoutMs),
    fetchImpl: fetchOf(o),
    followRedirects: true,
    maxBodyBytes: 4096,
  });
  if (isFailure(res)) {
    lines.push("", `Request failed (${res.kind}) after ${res.timeMs} ms: ${res.message}`, pick(CORS_NOTE));
    return { fail: res, text: lines.join("\n") };
  }
  return { res, text: lines.join("\n") };
}
