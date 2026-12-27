import { describe, expect, it } from "vitest";
import { workflowTools } from "../tools/workflow";
import { branchTree } from "../tools/workflow";
import { checkBranches } from "../tools/workflow-more";
import { hostile, injection, run, samplesWork } from "./c-util";

describe("workflow tools", () => {
  it("has 24 tools whose samples run deterministically", async () => {
    expect(Object.keys(workflowTools)).toHaveLength(24);
    await samplesWork(workflowTools);
  });
  it("model outputs name the configured branches and a Mermaid diagram", async () => {
    const t = await run(workflowTools["git-flow-workflow-generator"], "", { main: "master", develop: "next" });
    expect(t).toContain("master");
    expect(t).toContain("release/<version>");
    expect(t).toContain("gitGraph");
  });
  it("rejects bad ref names and same main/develop", async () => {
    await injection(workflowTools["git-flow-workflow-generator"], "main");
    await expect(run(workflowTools["git-flow-workflow-generator"], "", { main: "x", develop: "x" })).rejects.toThrow();
  });
  it("rollback never emits reset --hard without confirm, and warns first", async () => {
    const t = workflowTools["git-rollback-workflow-generator"];
    const safe = await run(t, "", { method: "reset-hard", ref: "HEAD~2" });
    expect(safe).not.toMatch(/^git reset --hard/m);
    expect(safe).toContain("WARNING");
    expect(safe).toContain("STEP 1");
    const full = await run(t, "", { method: "reset-hard", ref: "HEAD~2", confirm: true });
    expect(full).toMatch(/^git reset --hard HEAD~2$/m);
    expect(full.indexOf("STEP 1")).toBeLessThan(full.search(/^git reset --hard/m));
    await injection(t, "ref");
  });
  it("hotfix and monorepo validate their inputs", async () => {
    await expect(run(workflowTools["git-hotfix-workflow-generator"], "", { version: "1.2; rm -rf /" })).rejects.toThrow();
    await expect(
      run(workflowTools["git-monorepo-workflow-generator"], "", { url: "https://user:tok@github.com/a/b.git" }),
    ).rejects.toThrow();
    await expect(run(workflowTools["git-monorepo-workflow-generator"], "", { packages: "../etc" })).rejects.toThrow();
  });
  it("branch tree detects cycles and renders", () => {
    expect(branchTree("b from a\nc from b").ascii).toContain("`-- c");
    expect(() => branchTree("a from b\nb from a")).toThrow();
    expect(() => branchTree("-x from main")).toThrow();
  });
  it("branch checker finds naming problems", () => {
    const r = checkBranches("* main\n  master\n  Feature_X\n  wip-test");
    expect(r.warn.join("\n")).toMatch(/both main and master/);
    expect(r.warn.join("\n")).toMatch(/inconsistent naming/);
    expect(r.warn.join("\n")).toMatch(/stale/);
  });
  it("survives hostile input", async () => {
    await hostile(workflowTools);
  }, 120_000);
});
