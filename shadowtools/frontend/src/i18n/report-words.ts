/**
 * Khmer for the fixed words of text reports built by engines: section headings, table headers, metric names and
 * reference terms (`reportWords` in the message parts). Anything not listed stays as written.
 */
import { categoryTextKey } from "./category-text";
import { translator } from "./index";
import { runtimeT } from "./runtime";

/** One fixed word in the page language. */
export function reportWord(english: string): string {
  const key = `reportWords.${categoryTextKey(english)}`;
  const out = runtimeT(key);
  // The key ignores case and punctuation ("--retry" is not "Retry"), so the English entry must be this very word;
  // and an English page keeps the engine's own capitals.
  const listed = translator("en")(key).toLowerCase() === english.toLowerCase();
  return !listed || out.toLowerCase() === english.toLowerCase() ? english : out;
}

/** A section heading, including "Browser request: request", "...: failed (timeout)" and "Certificate 1". */
export function reportTitle(english: string): string {
  const step = /^(.+): (request|response|failed)( \(.*\))?$/.exec(english);
  if (step) return `${reportWord(step[1])}: ${reportWord(step[2])}${step[3] ?? ""}`;
  const numbered = /^(.+) (\d+)$/.exec(english);
  if (numbered) return `${reportWord(numbered[1])} ${numbered[2]}`;
  return reportWord(english);
}

/** Tables whose first column is a fixed metric name, not the visitor's data. */
const METRIC_TABLES = new Set(["Metric", "Metric (ms)", "Measure", "Estimate"]);

/** Header cells, and the first column of metric tables, in the page language. */
export function reportTable<T>(head: string[], rows: T[][]): { head: string[]; rows: (T | string)[][] } {
  return {
    head: head.map(reportWord),
    rows: METRIC_TABLES.has(head[0]) ? rows.map((r) => r.map((c, i) => (i === 0 && typeof c === "string" ? reportWord(c) : c))) : rows,
  };
}
