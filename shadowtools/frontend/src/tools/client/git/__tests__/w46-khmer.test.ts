import { expect, it, vi, afterEach } from "vitest";
import { toEngine } from "../core/spec";
import { repositoryTools } from "../tools/repository";
import { branchMoreTools } from "../tools/branch-more";
import { mergeMore } from "../tools/merge-more";
import { TextOut } from "../../shared/report";

afterEach(() => {
  vi.unstubAllGlobals();
});
it.each([
  [repositoryTools["git-repository-inspector"], 0, "Ahead 2, behind 1", "នាំមុខ 2 នៅក្រោយ 1", "origin/main"],
  [repositoryTools["git-repository-inspector"], 1, "resolve the conflicts", "ដោះស្រាយការប៉ះទង្គិច", "feature/x"],
  [branchMoreTools["git-branch-divergence-analyzer"], 1, "in sync", "ស្របគ្នា", "git pull --ff-only"],
  [mergeMore["git-merge-base-calculator"], 1, "B is an ancestor", "ចំនួន commit ដែលមានតែក្នុង A៖ 3", "git merge-base --all d4 a1"],
] as const)("renders Git sample %#", async (tool, index, en, km, raw) => {
  const options = tool.samples[index];
  for (const lang of ["en", "km"]) {
    vi.stubGlobal("document", { documentElement: { lang } });
    const result = await toEngine(tool)({ text: String(options.input), options });
    expect(result).toBeInstanceOf(TextOut);
    const { text } = result as TextOut;
    expect(text).toContain(raw);
    expect(text).toContain(lang === "km" ? km : en);
    expect(text).not.toContain(lang === "km" ? en : km);
  }
});
