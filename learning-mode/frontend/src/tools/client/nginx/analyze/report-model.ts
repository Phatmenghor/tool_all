/* The report every analyzer and diagnostic tool returns (findings with severity, tables, charts, commands) and its Markdown / CSV exporters. */
import { toCsv } from "../report";

export type Severity = "critical" | "high" | "medium" | "low" | "info" | "pass";

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info", "pass"];

export interface ScanFinding {
  id: string;
  severity: Severity;
  title: string;
  /** Why it matters. */
  detail: string;
  /** What to change. Empty for passes. */
  fix?: string;
  /** The exact evidence (header value, log line, directive). */
  evidence?: string;
}

export interface ReportTable {
  title: string;
  columns: string[];
  rows: (string | number | null)[][];
}

export interface ReportChart {
  title: string;
  unit?: string;
  items: { label: string; value: number }[];
}

export interface CommandHint {
  os: "Linux / macOS" | "Windows" | "Any";
  label: string;
  command: string;
}

export interface ScanReport {
  title: string;
  mode: "public" | "local" | "input";
  verdict: { level: "good" | "warn" | "bad" | "info"; text: string };
  score?: number | null;
  grade?: string | null;
  summary: Record<string, string | number | boolean | null>;
  findings: ScanFinding[];
  tables: ReportTable[];
  charts: ReportChart[];
  commands: CommandHint[];
  notes: string[];
  [key: string]: unknown;
}

/** An empty report to fill in. */
export function newReport(title: string, mode: ScanReport["mode"]): ScanReport {
  return { title, mode, verdict: { level: "info", text: "" }, summary: {}, findings: [], tables: [], charts: [], commands: [], notes: [] };
}

/** Add a finding. */
export function add(r: ScanReport, f: ScanFinding): void {
  r.findings.push(f);
}

/** Sort findings from the worst to the best. */
export function sortFindings(list: ScanFinding[]): ScanFinding[] {
  return [...list].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
}

const WEIGHT: Record<Severity, number> = { critical: 30, high: 18, medium: 9, low: 4, info: 0, pass: 0 };

/** 0-100 score from the findings (each finding subtracts its weight). */
export function scoreOf(list: ScanFinding[]): number {
  return Math.max(0, 100 - list.reduce((a, f) => a + WEIGHT[f.severity], 0));
}

export function gradeOf(score: number): string {
  return score >= 95 ? "A+" : score >= 85 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F";
}

/** Count of findings per severity, for the summary line. */
export function severityCounts(list: ScanFinding[]): Record<Severity, number> {
  const out = Object.fromEntries(SEVERITY_ORDER.map((s) => [s, 0])) as Record<Severity, number>;
  for (const f of list) out[f.severity] += 1;
  return out;
}

/** Fill score, grade, counts and verdict from the findings. */
export function finish(r: ScanReport, passText: string, failText: string): ScanReport {
  r.findings = sortFindings(r.findings);
  const c = severityCounts(r.findings);
  r.score = scoreOf(r.findings);
  r.grade = gradeOf(r.score);
  const bad = c.critical + c.high;
  const warn = c.medium + c.low;
  r.verdict = bad ? { level: "bad", text: failText } : warn ? { level: "warn", text: failText } : { level: "good", text: passText };
  r.summary = {
    score: r.score,
    grade: r.grade,
    ...r.summary,
    critical: c.critical,
    high: c.high,
    medium: c.medium,
    low: c.low,
    passed: c.pass,
  };
  return r;
}

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** The whole report as Markdown. */
export function reportToMarkdown(r: ScanReport): string {
  const out: string[] = [`# ${r.title}`, "", `**Mode:** ${r.mode} - **Result:** ${r.verdict.text || "-"}`, ""];
  const sum = Object.entries(r.summary).filter(([, v]) => v !== null && v !== "");
  if (sum.length) out.push(...sum.map(([k, v]) => `- **${k}**: ${v}`), "");
  if (r.findings.length) {
    out.push("## Findings", "", "| Severity | Finding | Why | Fix |", "|---|---|---|---|");
    for (const f of r.findings)
      out.push(
        `| ${f.severity} | ${esc(f.title)} | ${esc(f.detail)}${f.evidence ? ` (\`${esc(f.evidence)}\`)` : ""} | ${esc(f.fix ?? "")} |`,
      );
    out.push("");
  }
  for (const t of r.tables) {
    out.push(`## ${t.title}`, "", `| ${t.columns.join(" | ")} |`, `|${t.columns.map(() => "---").join("|")}|`);
    for (const row of t.rows) out.push(`| ${row.map((c) => esc(String(c ?? ""))).join(" | ")} |`);
    out.push("");
  }
  for (const c of r.charts) {
    out.push(`## ${c.title}`, "");
    for (const i of c.items) out.push(`- ${i.label}: ${i.value}${c.unit ? ` ${c.unit}` : ""}`);
    out.push("");
  }
  if (r.notes.length) out.push("## Notes", "", ...r.notes.map((n) => `- ${n}`), "");
  if (r.commands.length) out.push("## Commands", "", ...r.commands.flatMap((c) => [`${c.label} (${c.os}):`, "```", c.command, "```"]), "");
  return out.join("\n");
}

/** The findings as CSV (spreadsheet-safe). */
export function reportToCsv(r: ScanReport): string {
  return toCsv(r.findings as unknown as Record<string, unknown>[], ["severity", "id", "title", "detail", "fix", "evidence"]);
}

/** The tables as CSV when there are no findings (log analyzers): the first table. */
export function firstTableCsv(r: ScanReport): string {
  const t = r.tables[0];
  if (!t) return reportToCsv(r);
  return toCsv(
    t.rows.map((row) => Object.fromEntries(t.columns.map((c, i) => [c, row[i]]))),
    t.columns,
  );
}

/** Narrow unknown engine output back to a ScanReport (the panel receives plain JSON). */
export function isScanReport(v: unknown): v is ScanReport {
  const o = v as Partial<ScanReport> | null;
  return !!o && typeof o === "object" && typeof o.title === "string" && Array.isArray(o.findings) && Array.isArray(o.tables) && !!o.verdict;
}
