import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { reviewTools } from "../tools/review";
import { tidy, summarizeLog } from "../tools/review";
import { categorize, detectBreaking, readDiff, riskOf, sizeOf } from "../tools/review-more";
import { compilePattern, ownersOf, parseCodeowners } from "../core/c-codeowners";
import { scanDiff } from "../core/c-diffscan";
import { FAKE_GH_TOKEN, FAKE_AWS_KEY, SAMPLE_DIFF } from "../core/c-samples";
import { hostile, injection, run, samplesWork } from "./c-util";

const T = reviewTools;
describe("review tools", () => {
  it("has 27 tools whose samples run deterministically", async () => {
    expect(Object.keys(T)).toHaveLength(27);
    await samplesWork(T);
  });
  it("PR title is conventional, bounded and validated", async () => {
    const t = await run(T["pull-request-title-generator"], "Added search endpoint for users", {
      type: "feat",
      scope: "api",
      ticket: "PROJ-123",
    });
    expect(t.split("\n")[0]).toBe("feat(api): add search endpoint for users (PROJ-123)");
    expect(tidy("x ".repeat(100), 40).length).toBeLessThanOrEqual(40);
    await injection(T["pull-request-title-generator"], "scope", { input: "x" });
    await expect(run(T["merge-request-title-generator"], "x", { draft: true, ticket: "no way" })).rejects.toThrow();
    expect((await run(T["merge-request-title-generator"], "do it", { draft: true })).startsWith("Draft: ")).toBe(true);
  });
  it("summary groups conventional commits and flags breaking ones", () => {
    const s = summarizeLog("a1b2c3d feat(api): add x\nb2c3d4e feat!: drop node 16\nfix: y\nplain subject");
    expect(s.groups.feat).toHaveLength(2);
    expect(s.breaking).toEqual(["drop node 16"]);
    expect(s.groups.other).toEqual(["plain subject"]);
  });
  it("diff reader follows hunk counters, even when content starts with --- or +++", () => {
    const d = scanDiff([
      "diff --git a/x.md b/x.md",
      "--- a/x.md",
      "+++ b/x.md",
      "@@ -1,2 +1,2 @@",
      "--- not a header",
      "+++ also content",
      " keep",
    ]);
    expect(d.files).toHaveLength(1);
    expect(d.files[0].added).toBe(1);
    expect(d.files[0].removed).toBe(1);
  });
  it("analysis of the sample diff finds the risky things", () => {
    const s = readDiff(SAMPLE_DIFF);
    expect(s.files.map((f) => f.path)).toContain("config/app.env");
    expect(detectBreaking(s).map((b) => b.id)).toEqual(
      expect.arrayContaining(["exported-api-removed", "sql-drop", "sql-not-null", "major-bump"]),
    );
    const r = riskOf(s);
    expect(r.level).toBe("high");
    expect(r.reasons.join(" ")).toMatch(/secret/);
    expect(sizeOf(5, 1)).toBe("XS");
    expect(sizeOf(5000, 3)).toBe("XL");
    expect(categorize("package-lock.json")).toBe("lock");
    expect(categorize("db/migrations/1.sql")).toBe("migration");
  });
  it("analyzers never echo the secrets of a diff and are sensitive", async () => {
    for (const slug of [
      "pull-request-diff-analyzer",
      "pull-request-breaking-change-detector",
      "pull-request-risk-assessment-tool",
      "pull-request-size-analyzer",
      "pull-request-changed-files-analyzer",
    ]) {
      expect(T[slug].sensitive, slug).toBe(true);
      const o = await run(T[slug], SAMPLE_DIFF);
      expect(o, slug).not.toContain(FAKE_GH_TOKEN);
      expect(o, slug).not.toContain(FAKE_AWS_KEY);
    }
  });
  it("CODEOWNERS follows the documented GitHub examples (last match wins)", () => {
    const rules = parseCodeowners(
      [
        "* @global",
        "**/logs @octocat2",
        "*.js @js",
        "/build/logs/ @logs",
        "docs/* docs@example.com",
        "/docs/ @doctocat",
        "apps/ @octocat",
        "/docs/**/*.md @md",
      ].join("\n"),
    );
    const who = (p: string) => ownersOf(rules, p)?.owners.join(",");
    expect(who("README")).toBe("@global");
    expect(who("src/a.js")).toBe("@js");
    expect(who("build/logs/x.log")).toBe("@logs");
    expect(who("docs/x.txt")).toBe("@doctocat");
    expect(who("apps/web/x.ts")).toBe("@octocat");
    expect(who("deep/dir/logs")).toBe("@octocat2");
    expect(who("docs/a/b.md")).toBe("@md");
    const only = parseCodeowners("docs/* @a");
    expect(ownersOf(only, "docs/file.txt")?.owners).toEqual(["@a"]);
    expect(ownersOf(only, "docs/sub/file.txt")).toBeNull();
    expect(ownersOf(only, "x/docs/file.txt")).toBeNull();
    expect(compilePattern("")).toBeNull();
  });
  it("CODEOWNERS validator reports the problems", async () => {
    const o = await run(T["codeowners-validator"], "* @a\n!docs/ @b\n/src/[ab].ts bad-owner\n* @c\n", {});
    expect(o).toMatch(/negation/);
    expect(o).toMatch(/character ranges/);
    expect(o).toMatch(/not @user/);
    expect(o).toMatch(/overrides all/);
    expect(await run(T["codeowners-pattern-tester"], "* @a\n/docs/ @d", { paths: "docs/x.md, y.ts" })).toMatch(/docs\/x.md\s+@d/);
    await expect(run(T["codeowners-generator"], "/a/ @ok bad", {})).rejects.toThrow();
  });
  it("issue templates parse as GitHub issue forms", async () => {
    for (const slug of ["issue-template-generator", "bug-report-template-generator", "feature-request-template-generator"]) {
      const y = parse(await run(T[slug], "", { platform: "github" })) as {
        name: string;
        body: { type: string; id?: string; attributes: { label?: string } }[];
      };
      expect(y.name).toBeTruthy();
      expect(y.body.length).toBeGreaterThan(2);
      const ids = y.body.filter((b) => b.id).map((b) => b.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const b of y.body.filter((x) => x.type !== "markdown")) expect(b.attributes.label).toBeTruthy();
    }
    await expect(run(T["issue-template-generator"], "", { labels: "a;b$(x)" })).rejects.toThrow();
  });
  it("approval rules never contain a token and validate repo names", async () => {
    const t = await run(T["pull-request-approval-rule-generator"], "", { repo: "acme/widgets", branch: "main" });
    expect(t).toContain("gh api -X PUT repos/acme/widgets/branches/main/protection");
    expect(t).not.toMatch(/ghp_|Bearer [A-Za-z0-9]/);
    await expect(run(T["pull-request-approval-rule-generator"], "", { repo: "a/b; rm -rf /" })).rejects.toThrow();
    const g = await run(T["pull-request-approval-rule-generator"], "", { platform: "gitlab", repo: "group%2Fproject" });
    expect(g).toContain("$GITLAB_TOKEN");
  });
  it("survives hostile input", async () => {
    await hostile(T);
  }, 180_000);
});
