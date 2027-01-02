/* The one-line answer shown beside a ready-made option value, taken from what the tool's engine returned. */
import type { ClientToolOutput } from "@/tools/types";

const MAX = 120;

/** null when there is nothing short to show (a file, a page), "" when nothing matched. */
export function rowResult(slug: string, option: string, output: ClientToolOutput): string | null {
  let data: unknown = output.json ?? output.text;
  if (data === undefined) data = output.file || output.html ? undefined : output;
  if (data === undefined) return null;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      /* plain text */
    }
  }
  const report = (data ?? {}) as Record<string, unknown>;
  if (slug === "regex-tester") {
    const matches = (report.matches ?? []) as { match: string }[];
    data = option === "replacement" ? report.replaced : matches.map((m) => m.match).join(", ");
  } else if (slug === "cron-expression-parser") data = report.description;
  else if (slug === "unix-timestamp-converter") data = report.iso8601Utc;
  else if (slug === "scientific-calculator") data = report.answer;
  const text = (typeof data === "string" ? data : JSON.stringify(data ?? null)).replace(/\s*\n\s*/g, " ").trim();
  return text.length > MAX ? `${text.slice(0, MAX - 1)}…` : text;
}
