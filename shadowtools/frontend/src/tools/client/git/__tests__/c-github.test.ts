import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { inspectGithub } from "../../yaml/tools/platform/ci";
import { githubTools } from "../tools/github";
import { hostile, injection, run, runSample, samplesWork } from "./c-util";

const T = githubTools;
const WORKFLOWS = [
  "github-actions-environment-generator",
  "github-actions-matrix-configuration-generator",
  "github-actions-deployment-workflow-generator",
  "github-actions-reusable-workflow-generator",
  "github-codeql-workflow-generator",
  "github-pages-deployment-generator",
  "github-release-workflow-generator",
];
const yamlPart = (t: string) =>
  t
    .split("\n")
    .filter((l) => !/^# (?:Create|environment|\.github|pass|the |Enable|Pages|build-mode|check)/.test(l))
    .join("\n");

describe("github tools", () => {
  it("has 23 tools whose samples run deterministically", async () => {
    expect(Object.keys(T)).toHaveLength(23);
    await samplesWork(T);
  });
  it("generated workflows parse, pass the YAML family validator and stay least-privilege", async () => {
    for (const s of [
      "github-actions-matrix-configuration-generator",
      "github-actions-deployment-workflow-generator",
      "github-codeql-workflow-generator",
      "github-pages-deployment-generator",
      "github-release-workflow-generator",
    ]) {
      for (const i of [0, 1] as const) {
        const text = await runSample(T[s], i);
        const doc = parse(text) as Record<string, unknown>;
        const errors = inspectGithub(doc).filter((f) => f.severity === "error");
        expect(errors, `${s}[${i}] ${JSON.stringify(errors)}`).toEqual([]);
        expect(doc.permissions, s).toBeDefined();
        expect(doc.permissions).not.toBe("write-all");
        expect(text, s).not.toMatch(/pull_request_target/);
        expect(text, s).not.toMatch(/\$\{\{\s*github\.event\./);
      }
    }
    for (const s of WORKFLOWS) expect(await runSample(T[s], 0), s).toMatch(/pinned commit|@v\d/);
  });
  it("environment and reusable outputs contain valid YAML documents", async () => {
    const env = await run(T["github-actions-environment-generator"], "");
    const doc = parse(yamlPart(env.split("\n# Create")[0])) as { jobs: { deploy: { environment: { name: string } } } };
    expect(doc.jobs.deploy.environment.name).toBe("production");
    const re = await run(T["github-actions-reusable-workflow-generator"], "");
    const parts = re.split("# .github/workflows/ci.yml (the caller)");
    expect(
      parse(
        parts[0]
          .split("\n")
          .filter((l) => !l.startsWith("#"))
          .join("\n"),
      ).on.workflow_call,
    ).toBeDefined();
    expect(
      parse(
        parts[1]
          .split("\n")
          .filter((l) => !l.startsWith("#"))
          .join("\n"),
      ).jobs.call.uses,
    ).toMatch(/^\.\/\.github\/workflows\//);
  });
  it("analyzer finds the classic problems and passes a clean pinned workflow", async () => {
    const bad = await runSample(T["github-actions-workflow-analyzer"], 0);
    expect(bad).toMatch(/pull_request_target checks out/);
    expect(bad).toMatch(/shell injection/);
    expect(bad).toMatch(/not pinned/);
    const good = await runSample(T["github-actions-workflow-analyzer"], 1);
    expect(good).not.toMatch(/ERROR/);
    await expect(run(T["github-actions-workflow-analyzer"], "a: [")).rejects.toThrow();
    await expect(run(T["github-actions-workflow-analyzer"], "a: &a [*a]\nb: *a")).rejects.toThrow();
  });
  it("api requests never carry a token and reject bad input", async () => {
    const o = await run(T["github-api-request-generator"], "", { method: "POST", path: "/repos/a/b/issues", body: '{"title":"x"}' });
    expect(o).toContain("$GITHUB_TOKEN");
    expect(o).not.toMatch(/ghp_|github_pat_/);
    await expect(run(T["github-api-request-generator"], "", { path: "/x/../y" })).rejects.toThrow();
    await expect(run(T["github-api-request-generator"], "", { path: "https://evil.example/x" })).rejects.toThrow();
    await expect(run(T["github-api-request-generator"], "", { method: "GET", body: "{}" })).rejects.toThrow();
    await expect(run(T["github-api-request-generator"], "", { method: "POST", body: "{x" })).rejects.toThrow();
    await injection(T["github-api-request-generator"], "path");
  });
  it("url parser handles forms and masks credentials", async () => {
    expect(await run(T["github-repository-url-parser"], "git@github.com:acme/shop.git")).toMatch(/Owner:\s+acme/);
    expect(await run(T["github-repository-url-parser"], "https://github.com/acme/shop/pull/12/files")).toMatch(/Repository:\s+shop/);
    const c = await run(T["github-repository-url-parser"], "https://u:s3cretpassw0rd@github.com/acme/shop.git");
    expect(c).not.toContain("s3cretpassw0rd");
    await expect(run(T["github-repository-url-parser"], "https://gitlab.com/a/b.git")).rejects.toThrow();
  });
  it("secret commands never take values on the command line", async () => {
    const s = await run(T["github-actions-secret-reference-generator"], "", { names: "A_B, C" });
    expect(s).toMatch(/^gh secret set A_B$/m);
    expect(s).not.toMatch(/--body|-b /);
    await expect(run(T["github-actions-secret-reference-generator"], "", { names: "GITHUB_X" })).rejects.toThrow();
    await expect(run(T["github-actions-secret-reference-generator"], "", { names: "A;rm" })).rejects.toThrow();
  });
  it("injection in names, branches and paths is rejected or quoted", async () => {
    for (const [s, f] of [
      ["github-repository-configuration-generator", "repo"],
      ["github-cli-command-generator", "branch"],
      ["github-branch-protection-rule-generator", "main"],
      ["github-repository-ruleset-generator", "pattern"],
      ["github-actions-deployment-workflow-generator", "command"],
      ["github-actions-artifact-configuration-generator", "path"],
      ["github-actions-environment-generator", "url"],
      ["github-dependabot-configuration-generator", "directory"],
    ] as const)
      await injection(T[s], f);
  });
  it("free text is shell-quoted", async () => {
    const o = await run(T["github-repository-configuration-generator"], "", { description: "it's $(id); rm -rf /" });
    expect(o).toContain("--description 'it'\\''s $(id); rm -rf /'");
    const t = await run(T["github-cli-command-generator"], "", { title: "a `b` $(c)" });
    expect(t).toContain("'a `b` $(c)'");
  });
  it("branch protection and ruleset JSON are valid and safe", async () => {
    const b = await run(T["github-branch-protection-rule-generator"], "");
    const json = JSON.parse(b.split("<<'JSON'\n")[1].split("\nJSON")[0]);
    expect(json.allow_force_pushes).toBe(false);
    expect(json.enforce_admins).toBe(true);
    const r = await run(T["github-repository-ruleset-generator"], "");
    expect(JSON.parse(r.split("<<'JSON'\n")[1].split("\nJSON")[0]).enforcement).toBe("evaluate");
  });
  it("dependabot and issue form output are valid YAML", async () => {
    const d = parse(await run(T["github-dependabot-configuration-generator"], "")) as { version: number; updates: unknown[] };
    expect(d.version).toBe(2);
    expect(d.updates).toHaveLength(2);
    const i = await run(T["github-issue-template-generator"], "");
    expect(parse(i.split("\n# .github/ISSUE_TEMPLATE/config.yml")[0].split("\n").slice(1).join("\n")).body.length).toBeGreaterThan(2);
  });
  it.skipIf(
    !(() => {
      try {
        execFileSync("bash", ["--version"], { stdio: "ignore" });
        return true;
      } catch {
        return false;
      }
    })(),
  )("shell parts of gh/api outputs pass bash -n", async () => {
    const dir = mkdtempSync(join(tmpdir(), "git-c-gh-"));
    try {
      for (const s of [
        "github-cli-command-generator",
        "github-api-request-generator",
        "github-repository-configuration-generator",
        "github-branch-protection-rule-generator",
        "github-repository-ruleset-generator",
      ]) {
        for (const i of [0, 1] as const) {
          const f = join(dir, `${s}-${i}.sh`);
          writeFileSync(f, await runSample(T[s], i));
          const r = spawnSync("bash", ["-n", f], { encoding: "utf8" });
          expect(r.status, `${s}[${i}] ${r.stderr}`).toBe(0);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("survives hostile input", async () => {
    await hostile(T);
  }, 180_000);
});
