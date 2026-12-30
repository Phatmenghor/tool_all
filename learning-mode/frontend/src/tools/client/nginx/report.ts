/* Exporters for validation issues and analysis findings: JSON, Markdown and CSV. */
import { khActive, khLine, khs } from "./kh";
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

const labels: Record<string, string> = {
  valid: "ត្រឹមត្រូវ",
  errors: "កំហុស",
  warnings: "ការព្រមាន",
  infos: "ព័ត៌មាន",
  checkedAs: "បរិបទ",
  edition: "ប្រភេទ",
  grade: "និទ្ទេស",
  score: "ពិន្ទុ",
  security: "សុវត្ថិភាព",
  performance: "ប្រសិទ្ធភាព",
  reliability: "ភាពជឿជាក់",
  error: "កំហុស",
  warning: "ការព្រមាន",
  info: "ព័ត៌មាន",
  high: "ខ្ពស់",
  medium: "មធ្យម",
  low: "ទាប",
};
const label = (key: string) => (khActive() ? (labels[key] ?? key) : key);
const heading = (summary: Record<string, unknown>) =>
  Object.entries(summary).map(([k, v]) => {
    const value = khActive() && typeof v === "boolean" ? (v ? "បាទ/ចាស" : "ទេ") : v;
    return `- **${label(k)}**: ${value}`;
  });

// Translate prose before escaping fields. Keep machine-readable keys and enum values stable.
function localizedIssues(issues: Issue[]): Issue[] {
  return issues.map((i) => ({ ...i, message: khs(i.message), explanation: khs(i.explanation), fix: khs(i.fix) }));
}

export function issuesReport(issues: Issue[], format: ReportFormat, summary: Record<string, unknown> = {}): string {
  if (format !== "text" && khActive()) issues = localizedIssues(issues);
  if (format === "json") return JSON.stringify({ summary, issues }, null, 2) + "\n";
  if (format === "csv")
    return toCsv(issues as unknown as Record<string, unknown>[], ["line", "col", "severity", "code", "message", "explanation", "fix"]);
  if (format === "markdown") {
    const head = heading(summary);
    const rows = issues.map(
      (i) =>
        `| ${i.line}:${i.col} | ${label(i.severity)} | ${i.code} | ${i.message.replace(/\|/g, "\\|")} | ${i.fix.replace(/\|/g, "\\|")} |`,
    );
    return [
      khActive() ? "# របាយការណ៍ការកំណត់រចនាសម្ព័ន្ធ Nginx" : "# Nginx configuration report",
      "",
      ...head,
      "",
      khActive() ? "| បន្ទាត់ | កម្រិត | កូដ | បញ្ហា | ដំណោះស្រាយ |" : "| Line | Severity | Code | Problem | Fix |",
      "|---|---|---|---|---|",
      ...rows,
      "",
    ].join("\n");
  }
  return reportText(issuesToText(issues));
}

export function analysisReport(a: AnalysisResult, format: ReportFormat): string {
  const summary = { score: a.score, grade: a.grade, ...a.summary, errors: a.validation.errors, warnings: a.validation.warnings };
  if (format !== "text" && khActive()) {
    a = {
      ...a,
      validation: { ...a.validation, issues: localizedIssues(a.validation.issues) },
      findings: a.findings.map((f) => ({ ...f, title: khs(f.title), message: khs(f.message), fix: khs(f.fix) })),
    };
  }
  if (format === "json") return JSON.stringify(a, null, 2) + "\n";
  if (format === "csv")
    return toCsv(a.findings as unknown as Record<string, unknown>[], ["line", "category", "severity", "id", "title", "message", "fix"]);
  if (format === "markdown") {
    const head = heading(summary);
    const rows = a.findings.map(
      (f) => `| ${f.line} | ${label(f.category)} | ${label(f.severity)} | ${f.title} | ${f.fix.replace(/\|/g, "\\|")} |`,
    );
    return [
      khActive() ? "# ការវិភាគការកំណត់រចនាសម្ព័ន្ធ Nginx" : "# Nginx configuration analysis",
      "",
      ...head,
      "",
      khActive() ? "| បន្ទាត់ | ប្រភេទ | កម្រិត | លទ្ធផល | ដំណោះស្រាយ |" : "| Line | Category | Severity | Finding | Fix |",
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
  return reportText(lines.join("\n") + "\n");
}

function reportText(text: string): string {
  return khActive() ? text.split("\n").map(khLine).join("\n") : text;
}
