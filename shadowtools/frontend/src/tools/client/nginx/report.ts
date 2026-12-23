/* Exporters for validation issues and analysis findings: JSON, Markdown and CSV. */
import type { AnalysisResult } from "./analyzer";
import type { Issue } from "./validator";

export type ReportFormat = "json" | "markdown" | "csv" | "text";

const csvCell = (v: unknown): string => {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const toCsv = (rows: Record<string, unknown>[], cols: string[]): string =>
  [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";

export function issuesToText(issues: Issue[]): string {
  if (!issues.length) return "No problems found.\n";
  return (
    issues
      .map(
        (i) =>
          `${i.line}:${i.col}  ${i.severity.toUpperCase().padEnd(7)} ${i.code}  ${i.message}\n      Why: ${i.explanation}\n      Fix: ${i.fix}`,
      )
      .join("\n") + "\n"
  );
}

export function issuesReport(issues: Issue[], format: ReportFormat, summary: Record<string, unknown> = {}): string {
  if (format === "json") return JSON.stringify({ summary, issues }, null, 2) + "\n";
  if (format === "csv")
    return toCsv(issues as unknown as Record<string, unknown>[], ["line", "col", "severity", "code", "message", "explanation", "fix"]);
  if (format === "markdown") {
    const head = Object.entries(summary).map(([k, v]) => `- **${k}**: ${v}`);
    const rows = issues.map(
      (i) => `| ${i.line}:${i.col} | ${i.severity} | ${i.code} | ${i.message.replace(/\|/g, "\\|")} | ${i.fix.replace(/\|/g, "\\|")} |`,
    );
    return [
      "# Nginx configuration report",
      "",
      ...head,
      "",
      "| Line | Severity | Code | Problem | Fix |",
      "|---|---|---|---|---|",
      ...rows,
      "",
    ].join("\n");
  }
  return issuesToText(issues);
}

export function analysisReport(a: AnalysisResult, format: ReportFormat): string {
  const summary = { score: a.score, grade: a.grade, ...a.summary, errors: a.validation.errors, warnings: a.validation.warnings };
  if (format === "json") return JSON.stringify(a, null, 2) + "\n";
  if (format === "csv")
    return toCsv(a.findings as unknown as Record<string, unknown>[], ["line", "category", "severity", "id", "title", "message", "fix"]);
  if (format === "markdown") {
    const head = Object.entries(summary).map(([k, v]) => `- **${k}**: ${v}`);
    const rows = a.findings.map((f) => `| ${f.line} | ${f.category} | ${f.severity} | ${f.title} | ${f.fix.replace(/\|/g, "\\|")} |`);
    return [
      "# Nginx configuration analysis",
      "",
      ...head,
      "",
      "| Line | Category | Severity | Finding | Fix |",
      "|---|---|---|---|---|",
      ...rows,
      "",
    ].join("\n");
  }
  const lines = [
    `Score ${a.score}/100 (grade ${a.grade}) - security ${a.summary.security}, performance ${a.summary.performance}, reliability ${a.summary.reliability}`,
    "",
  ];
  for (const f of a.findings)
    lines.push(`[${f.severity.toUpperCase()}] ${f.category} line ${f.line}: ${f.title}\n    ${f.message}\n    Fix: ${f.fix}`);
  if (a.validation.issues.length) lines.push("", "Validation:", issuesToText(a.validation.issues));
  return lines.join("\n") + "\n";
}
