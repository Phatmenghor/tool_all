import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { parseYaml } from "../../yaml/core";
import { gitlabTools } from "../tools/gitlab";
import { analyzePipeline, formatCi } from "../tools/gitlab";
import { hostile, rejectsBad, run, samplesWork } from "./d-util";

const yamlOk = (t: string) => expect(() => parseYaml(t)).not.toThrow();

describe("gitlab tools", () => {
  it("has 33 tools whose samples run deterministically", async () => {
    expect(Object.keys(gitlabTools)).toHaveLength(33);
    await samplesWork(gitlabTools);
  });
  it("CI fragment generators produce valid YAML", async () => {
    for (const s of [
      "gitlab-ci-cd-job-generator",
      "gitlab-ci-cd-stage-generator",
      "gitlab-ci-cd-rules-generator",
      "gitlab-ci-cd-workflow-rules-generator",
      "gitlab-ci-cd-cache-configuration-generator",
      "gitlab-ci-cd-artifact-configuration-generator",
      "gitlab-ci-cd-environment-generator",
      "gitlab-ci-cd-manual-approval-generator",
      "gitlab-ci-cd-child-pipeline-generator",
      "gitlab-ci-cd-multi-project-pipeline-generator",
      "gitlab-ci-cd-include-configuration-generator",
    ])
      for (const i of [0, 1] as const) yamlOk((await run(gitlabTools[s], "", gitlabTools[s].samples[i])).replace(/^#.*\n/gm, ""));
  });
  it("API calls read the token from the environment and never inline it", async () => {
    for (const s of [
      "gitlab-api-request-generator",
      "gitlab-protected-branch-generator",
      "gitlab-protected-tag-generator",
      "gitlab-webhook-configuration-generator",
      "gitlab-repository-configuration-generator",
    ]) {
      const t = await run(gitlabTools[s], "", {});
      expect(t).toContain("$GITLAB_TOKEN");
      expect(t).not.toMatch(/glpat-|PRIVATE-TOKEN: [A-Za-z0-9]/);
      expect(t).not.toMatch(/sslVerify|--insecure/);
      const sh = spawnSync("bash", ["-n"], {
        input: t
          .split("\n")
          .filter((l) => !l.startsWith("#"))
          .join("\n"),
      });
      expect(sh.status, `${s}: ${sh.stderr}`).toBe(0);
    }
  });
  it("webhook requires https and keeps TLS verification on", async () => {
    await expect(run(gitlabTools["gitlab-webhook-configuration-generator"], "", { url: "http://x.example.com" })).rejects.toThrow();
    expect(await run(gitlabTools["gitlab-webhook-configuration-generator"], "", {})).toContain("enable_ssl_verification=true");
  });
  it("destructive restore and migration withhold the command until confirm", async () => {
    for (const s of ["gitlab-restore-command-generator", "gitlab-repository-migration-planner"]) {
      const a = await run(gitlabTools[s], "", { confirm: false });
      expect(a).toContain("WARNING");
      expect(a).not.toMatch(/^(sudo gitlab-backup restore|git push --mirror git)/m);
      const b = await run(gitlabTools[s], "", { confirm: true });
      expect(b).toMatch(/gitlab-backup restore|git push --mirror/);
      expect(b.indexOf("STEP 1")).toBeLessThan(b.search(/gitlab-backup restore|git push --mirror/));
    }
  });
  it("rejects credentials in URLs and hostile option values", async () => {
    await expect(
      run(gitlabTools["gitlab-repository-migration-planner"], "", { source: "https://u:tok@github.com/a/b.git" }),
    ).rejects.toThrow();
    await rejectsBad(gitlabTools["gitlab-protected-branch-generator"], "branch");
    await rejectsBad(gitlabTools["gitlab-api-request-generator"], "project");
    await rejectsBad(gitlabTools["gitlab-api-request-generator"], "host");
  });
  it("variables tool refuses secrets; codeowners validates; urls mask credentials", async () => {
    await expect(run(gitlabTools["gitlab-ci-cd-variable-configuration-generator"], "API_TOKEN=abc")).rejects.toThrow();
    await expect(
      run(gitlabTools["gitlab-ci-cd-variable-configuration-generator"], "X=ghp_abcdefghijklmnopqrstuvwxyz0123456789"),
    ).rejects.toThrow();
    await expect(run(gitlabTools["gitlab-codeowners-generator"], "docs/ nobody")).rejects.toThrow();
    const u = await run(gitlabTools["gitlab-repository-url-parser"], "https://oauth2:glpat-abcdefghij1234567890@gitlab.com/a/b/c.git");
    expect(u).not.toContain("glpat-abcdefghij1234567890");
    expect(u).toContain("a%2Fb%2Fc");
    expect(u).toContain("WARNING");
  });
  it("scheduled pipeline validates the cron with the Cron engine", async () => {
    await expect(run(gitlabTools["gitlab-ci-cd-scheduled-pipeline-generator"], "", { cron: "61 * * * *" })).rejects.toThrow();
  });
  it("analyzer and formatter work on real YAML and keep comments", () => {
    const r = analyzePipeline("stages: [a]\nj:\n  stage: a\n  image: x:latest\n  only: [main]\n  script: [echo]\n");
    expect(r.findings.some((f) => /not pinned/.test(f.msg))).toBe(true);
    expect(r.findings.some((f) => /deprecated/.test(f.msg))).toBe(true);
    expect(formatCi("# keep\nb:\n    script: [x]\nstages: [t]\n", true)).toMatch(/^# keep|stages:[\s\S]*b:/);
    expect(() => analyzePipeline("- a\n- b")).toThrow();
  });
  it("hostile text input stays within the error contract", async () => {
    await hostile(gitlabTools);
  });
});
