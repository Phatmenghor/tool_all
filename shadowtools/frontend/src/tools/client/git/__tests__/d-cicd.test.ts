import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { parseYaml, documentValue } from "../../yaml/core";
import { inspectGithub, inspectGitlab } from "../../yaml/tools/platform/ci";
import { PLATFORMS, STACKS } from "../core/d-ci";
import { cicdTools } from "../tools/cicd";
import { checkJenkinsfile } from "../tools/cicd-more";
import { hostile, rejectsBad, run, samplesWork } from "./d-util";

const yamlOf = (t: string) => documentValue(parseYaml(t)[0]);
const strip = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.startsWith("//"))
    .join("\n");

describe("cicd tools", () => {
  it("has 31 tools whose samples run deterministically", async () => {
    expect(Object.keys(cicdTools)).toHaveLength(31);
    await samplesWork(cicdTools);
  });
  it("every pipeline tool renders valid YAML for every YAML platform and stack", async () => {
    for (const slug of ["git-ci-cd-workflow-generator", "git-deployment-pipeline-generator", "git-tag-based-deployment-generator"]) {
      for (const platform of PLATFORMS) {
        if (platform === "jenkins") continue;
        for (const stack of STACKS) {
          const text = await run(cicdTools[slug], "", { platform, stack });
          expect(() => yamlOf(text), `${slug} ${platform} ${stack}`).not.toThrow();
        }
      }
    }
  });
  it("GitHub and GitLab output passes the YAML family inspectors without errors", async () => {
    for (const slug of Object.keys(cicdTools)) {
      for (const platform of ["github", "gitlab"] as const) {
        const t = cicdTools[slug];
        if (t.input || slug === "git-ci-cd-checklist-generator" || !t.options.some((o) => o.name === "platform")) continue;
        const text = await run(t, "", { platform });
        const v = yamlOf(text);
        const f = platform === "github" ? inspectGithub(v) : inspectGitlab(v);
        const errors = f.filter((x) => (x as { severity?: string }).severity === "error");
        expect(errors, `${slug} ${platform}: ${JSON.stringify(errors).slice(0, 300)}`).toEqual([]);
      }
    }
  });
  it("never writes a secret value, pull_request_target or disabled SSL", async () => {
    for (const [slug, t] of Object.entries(cicdTools)) {
      if (t.input) continue;
      const text = await run(t, "", t.options.some((o) => o.name === "platform") ? { platform: "github" } : {});
      expect(text, slug).not.toMatch(/pull_request_target|sslVerify|GIT_SSL_NO_VERIFY|BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{20}/);
    }
  });
  it("deploy jobs use environments, concurrency and secrets by name", async () => {
    const text = await run(cicdTools["git-deployment-pipeline-generator"], "", { platform: "github", environment: "production" });
    expect(text).toContain("${{ secrets.PRODUCTION_DEPLOY_SSH_KEY }}");
    expect(text).toContain("concurrency:");
    expect(text).toContain("environment: production");
    expect(text).toContain("StrictHostKeyChecking=yes");
  });
  it("embedded deploy and rollback scripts pass bash -n", async () => {
    const t = await run(cicdTools["git-deployment-rollback-generator"], "", { platform: "github" });
    const v = yamlOf(t) as { jobs: Record<string, { steps: { run?: string }[] }> };
    const script = Object.values(v.jobs)[0]
      .steps.map((s) => s.run ?? "")
      .join("\n");
    const r = spawnSync("bash", ["-n"], { input: script });
    expect(r.status, String(r.stderr)).toBe(0);
  });
  it("rollback validates the version and the options reject hostile values", async () => {
    const t = await run(cicdTools["git-deployment-rollback-generator"], "", { platform: "gitlab" });
    expect(t).toContain("invalid version");
    await rejectsBad(cicdTools["git-deployment-pipeline-generator"], "branch");
    await rejectsBad(cicdTools["git-deployment-pipeline-generator"], "environment");
    await rejectsBad(cicdTools["git-deployment-pipeline-generator"], "runtime");
    await expect(
      run(cicdTools["argo-cd-gitops-configuration-generator"], "", { repo: "https://u:tok@git.example.com/a.git" }),
    ).rejects.toThrow();
    await expect(run(cicdTools["flux-gitops-configuration-generator"], "", { path: "../etc" })).rejects.toThrow();
  });
  it("argo cd and flux output parse and use the documented API versions", async () => {
    const a = yamlOf(await run(cicdTools["argo-cd-gitops-configuration-generator"], "", {})) as {
      apiVersion: string;
      spec: { syncPolicy: { automated: unknown } };
    };
    expect(a.apiVersion).toBe("argoproj.io/v1alpha1");
    expect(a.spec.syncPolicy.automated).toBeTruthy();
    const f = parseYaml(
      (await run(cicdTools["flux-gitops-configuration-generator"], "", {}))
        .split("\n")
        .filter((l) => !l.startsWith("flux bootstrap") && !l.startsWith("#"))
        .join("\n"),
    );
    expect(f).toHaveLength(2);
  });
  it("jenkins checker flags interpolated secrets and unbalanced braces, accepts a clean file", async () => {
    const bad = checkJenkinsfile(`pipeline { agent any\n stages { stage('a') { steps { sh "x --password \${DEPLOY_PASSWORD}" } } }`);
    expect(bad.some((f) => f.level === "error" && /interpolated/.test(f.msg))).toBe(true);
    expect(bad.some((f) => /Unbalanced braces/.test(f.msg))).toBe(true);
    const good = await run(cicdTools["jenkinsfile-generator"], "", { stack: "node" });
    expect(checkJenkinsfile(strip(good)).filter((f) => f.level === "error")).toEqual([]);
    await hostile({ v: cicdTools["jenkinsfile-validator"] });
  });
  it("the Jenkinsfile braces and parentheses are balanced for every stack", async () => {
    for (const stack of STACKS) {
      const t = strip(await run(cicdTools["jenkinsfile-generator"], "", { stack, withDeploy: true }));
      expect(
        checkJenkinsfile(t).filter((f) => f.level === "error"),
        stack,
      ).toEqual([]);
    }
  });
  it.skipIf(!gitAvailable())("is checked against a real git binary for the branch names it accepts", () => {
    for (const b of ["main", "release/1.x", "feature/x-1"]) execFileSync("git", ["check-ref-format", "--branch", b]);
  });
});

function gitAvailable(): boolean {
  return spawnSync("git", ["--version"]).status === 0;
}
