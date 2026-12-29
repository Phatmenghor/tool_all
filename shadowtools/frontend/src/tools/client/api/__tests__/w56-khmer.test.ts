import { afterEach, expect, it, vi } from "vitest";
import { table } from "../tools/http-common";
import { renderIssues } from "../tools/openapi-a";

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["en", "km"])("localizes report labels while preserving HTTP data and rule identifiers in %s", (lang) => {
  vi.stubGlobal("document", { documentElement: { lang } });
  const report = table(["Name", "Value"], [["X-Example", "Name"]]);
  expect(report.split("\n")[0].trim().split(/ +/)).toEqual(lang === "km" ? ["ឈ្មោះ", "តម្លៃ"] : ["Name", "Value"]);
  expect(report).toContain("X-Example  Name");
  const issue = renderIssues([{ severity: "warning", rule: "info-description", pointer: "/info/description", message: "Example" }]);
  expect(issue.trim().split(/\s+/)).toEqual([lang === "km" ? "ព្រមាន" : "WARNING", "info-description", "/info/description", "Example"]);
});
