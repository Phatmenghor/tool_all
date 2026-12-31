import { afterEach, expect, it, vi } from "vitest";
import { table } from "../core/git-common";
import { GIT_TOOLS } from "../index";
import { toEngine } from "../core/spec";
import { TextOut } from "../../shared/report";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("localizes headers without changing identical file names or values", () => {
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  const lines = table(["File", "State"], [["File", "State"]]).split("\n");
  expect(lines[0]).toMatch(/^ឯកសារ +ស្ថានភាព$/);
  expect(lines[2]).toMatch(/^File +State$/);
});

it.each([
  ["git-submodule-vs-subtree-comparison", "plain git clone is enough", "ប្រើតែ git clone បានហើយ", "git submodule update --remote"],
  ["git-workflow-comparison", "deploy from main", "ដាក់ឱ្យប្រើពី main", "GitHub Flow"],
])("renders %s in both languages and keeps Git literals", async (slug, en, km, literal) => {
  for (const lang of ["en", "km"]) {
    vi.stubGlobal("document", { documentElement: { lang } });
    const result = await toEngine(GIT_TOOLS[slug])({ text: "", options: {} });
    expect(result).toBeInstanceOf(TextOut);
    const { text } = result as TextOut;
    expect(text).toContain(lang === "km" ? km : en);
    expect(text).not.toContain(lang === "km" ? en : km);
    expect(text).toContain(literal);
  }
});
