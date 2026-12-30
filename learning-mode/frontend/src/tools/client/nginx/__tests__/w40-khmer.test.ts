import { afterEach, expect, it, vi } from "vitest";
import { analysisReport, issuesReport } from "../report";
import { validate } from "../validator";
import { khLine } from "../kh";

it("keeps troubleshooting step numbers", () => {
  expect(khLine("3. Fix the application (queries, external calls) or scale the workers")).toMatch(/^3[.] កែបញ្ហា/);
});

afterEach(() => vi.unstubAllGlobals());

it("localizes exported nginx diagnostics while preserving identifiers and source issues", () => {
  const validation = validate("unknown_w40 on;");
  const original = issuesReport(validation.issues, "json");
  expect(original).toContain("Unknown directive");
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  const plain = issuesReport(validation.issues, "text");
  expect(plain).toContain("ហេតុផល៖");
  expect(plain).not.toMatch(/Why:|Fix:|Unknown directive/);
  const issue = JSON.parse(issuesReport(validation.issues, "json")).issues.find((i: { code: string }) => i.code === "NGX101");
  expect(issue.message).toBe('Directive មិនស្គាល់ "unknown_w40"។');
  expect(issue.severity).toBe("warning");
  expect(issuesReport(validation.issues, "csv")).toContain('warning,NGX101,"Directive មិនស្គាល់ ""unknown_w40""។"');
  expect(issuesReport(validation.issues, "markdown")).toContain("| ការព្រមាន | NGX101 |");
  const result = { validation, findings: [], summary: { security: 0, performance: 0, reliability: 0 }, score: 100, grade: "A" };
  expect(analysisReport(result, "markdown")).toContain("**ពិន្ទុ**: 100");
  expect(JSON.parse(analysisReport(result, "json")).validation.issues).toContainEqual(issue);
  vi.unstubAllGlobals();
  expect(issuesReport(validation.issues, "json")).toBe(original);
});
