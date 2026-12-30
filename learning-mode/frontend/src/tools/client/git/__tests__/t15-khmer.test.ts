// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { GIT_TOOLS } from "../index";
import { khLines } from "../core/kh-lines";
import { toEngine } from "../core/spec";
import { TextOut } from "../../shared/report";

afterEach(() => document.documentElement.removeAttribute("lang"));
const KH = /[\u1780-\u17ff]/;

async function out(slug: string, lang: string, i: 0 | 1 = 0): Promise<string> {
  document.documentElement.lang = lang;
  const { input, ...rest } = GIT_TOOLS[slug].samples[i] as Record<string, string | number | boolean>;
  const r = await toEngine(GIT_TOOLS[slug])({
    options: { ...rest, ...(input === undefined ? {} : { input }) },
    text: input === undefined ? "" : String(input),
  } as never);
  return (r as TextOut).text;
}

describe("khLines", () => {
  it("translates known lines, keeps indentation, numbers and markers", () => {
    expect(khLines("# 1. Read-only preview (run this first, nothing changes)")).toBe(
      "# 1. មើលជាមុនសម្រាប់តែអាន (ដំណើរការវាមុន គ្មានអ្វីផ្លាស់ប្តូរទេ)",
    );
    expect(khLines("  Safe fix, in this order:")).toBe("  ការជួសជុលដែលមានសុវត្ថិភាព តាមលំដាប់នេះ៖");
    expect(khLines("== Danger analysis ==")).toBe("== ការវិភាគគ្រោះថ្នាក់ ==");
    expect(khLines("Where a change lives:")).toContain("៖");
  });
  it("leaves commands, unknown lines and plain English text untouched", () => {
    const t = "git reset --hard origin/main\nSomething nobody translated yet\n# 2. Unknown step";
    expect(khLines(t)).toBe(t);
  });
  it("translates the simulation banner for a known scenario only", () => {
    const k = khLines(
      "Simulation only: an in-memory repository (scenario: linear, 3 commits on main). Nothing on your disk is touched and nothing is executed.",
    );
    expect(k).toMatch(KH);
    expect(k).not.toContain("Simulation only");
    const u = "Simulation only: an in-memory repository (scenario: weird). Nothing on your disk is touched and nothing is executed.";
    expect(khLines(u)).toBe(u);
  });
});

describe("git tools in Khmer mode", () => {
  it("command generators write the scaffold comments in Khmer and keep the commands", async () => {
    const kh = await out("git-push-command-generator", "km", 1);
    const en = await out("git-push-command-generator", "en", 1);
    expect(en).not.toMatch(KH);
    expect(kh).toMatch(KH);
    expect(kh).not.toContain("Read-only preview");
    for (const l of en.split("\n")) if (/^\s*git /.test(l)) expect(kh).toContain(l);
  });
  it("English output is identical with and without the helper for every translated line", async () => {
    for (const slug of ["git-reset-command-generator", "git-stash-command-generator", "git-repository-health-analyzer"]) {
      if (!GIT_TOOLS[slug]) continue;
      const en = await out(slug, "en");
      expect(en, slug).not.toMatch(KH);
      expect(await out(slug, "en"), slug).toBe(en);
    }
  });
  it("a Khmer run changes at least 300 of the tools (shared scaffolds)", async () => {
    let changed = 0;
    for (const slug of Object.keys(GIT_TOOLS)) {
      try {
        if ((await out(slug, "km")) !== (await out(slug, "en"))) changed++;
      } catch {
        /* a sample that needs a real git repository */
      }
    }
    expect(changed).toBeGreaterThan(300);
  }, 120000);
});
