import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { parseYaml } from "../../yaml/core";
import { platformTools } from "../tools/platforms";
import { hostile, rejectsBad, run, samplesWork } from "./d-util";

const strip = (t: string) => t.replace(/^#.*\n/gm, "");

describe("other platform tools", () => {
  it("has 16 tools whose samples run deterministically", async () => {
    expect(Object.keys(platformTools)).toHaveLength(16);
    await samplesWork(platformTools);
  });
  it("pipeline generators emit valid YAML for every stack", async () => {
    for (const s of [
      "bitbucket-pipeline-generator",
      "azure-devops-pipeline-generator",
      "gitea-actions-workflow-generator",
      "forgejo-actions-workflow-generator",
    ])
      for (const stack of ["node", "nextjs", "python", "maven", "gradle", "spring-boot-maven", "docker", "generic"]) {
        const text = strip(await run(platformTools[s], "", { stack, deploy: true }));
        expect(() => parseYaml(text), `${s} ${stack}`).not.toThrow();
      }
    for (const s of ["bitbucket-pipeline-generator", "azure-devops-pipeline-generator", "gitea-actions-workflow-generator"]) {
      const t = await run(platformTools[s], "", { stack: "node", deploy: true });
      expect(() => parseYaml(t)).not.toThrow();
      expect(t).not.toMatch(/StrictHostKeyChecking=no|sslVerify/);
    }
  });
  it("the Bitbucket validator accepts the generated file and flags secrets and missing scripts", async () => {
    const gen = await run(platformTools["bitbucket-pipeline-generator"], "", { stack: "node", deploy: true });
    const ok = await run(platformTools["bitbucket-pipeline-validator"], gen);
    expect(ok).toContain("0 error(s)");
    const bad = await run(
      platformTools["bitbucket-pipeline-validator"],
      "pipelines:\n  default:\n    - step:\n        script: []\n        name: x\n  oops: {}\n",
    );
    expect(bad).toMatch(/non-empty `script`/);
    expect(bad).toMatch(/Unknown pipeline type/);
    expect(
      await run(
        platformTools["bitbucket-pipeline-validator"],
        "pipelines:\n  default:\n    - step:\n        script:\n          - export PASSWORD=supersecretvalue123\n",
      ),
    ).toMatch(/literal secret/);
  });
  it("API generators read tokens from the environment and pass bash -n", async () => {
    for (const s of [
      "bitbucket-repository-configuration-generator",
      "bitbucket-branch-restriction-generator",
      "gitea-repository-configuration-generator",
      "forgejo-repository-configuration-generator",
    ]) {
      const t = await run(platformTools[s], "", {});
      expect(t).toMatch(/\$(BITBUCKET_TOKEN|GIT_TOKEN)/);
      expect(t).not.toMatch(/Bearer [A-Za-z0-9]{10}|sslVerify|--insecure/);
      const r = spawnSync("bash", ["-n"], { input: strip(t) });
      expect(r.status, `${s}: ${r.stderr}`).toBe(0);
    }
  });
  it("rejects credentials in URLs and hostile values", async () => {
    await expect(
      run(platformTools["gitea-repository-configuration-generator"], "", { host: "https://u:tok@git.example.com" }),
    ).rejects.toThrow();
    await expect(
      run(platformTools["azure-devops-repository-configuration-generator"], "", { organization: "https://u:tok@dev.azure.com/x" }),
    ).rejects.toThrow();
    await expect(
      run(platformTools["git-platform-migration-planner"], "", { source: "https://u:tok@github.com/a/b.git" }),
    ).rejects.toThrow();
    await expect(run(platformTools["git-platform-migration-planner"], "", { from: "github", to: "github" })).rejects.toThrow();
    await rejectsBad(platformTools["bitbucket-branch-restriction-generator"], "pattern");
    await rejectsBad(platformTools["gerrit-git-workflow-generator"], "topic");
    await rejectsBad(platformTools["azure-devops-branch-policy-generator"], "repoId");
  });
  it("migration withholds the mirror push until confirmed and lists what does not move", async () => {
    const a = await run(platformTools["git-platform-migration-planner"], "", {});
    expect(a).not.toMatch(/^git push --mirror git/m);
    expect(a).toContain("does NOT move");
    expect(await run(platformTools["git-platform-migration-planner"], "", { confirm: true })).toMatch(/^git push --mirror git@/m);
  });
  it("comparison has the requested columns and rejects unknown platforms", async () => {
    const t = await run(platformTools["git-platform-comparison-tool"], "", { platforms: "github,gerrit" });
    expect(t).toContain("| github | gerrit |");
    await expect(run(platformTools["git-platform-comparison-tool"], "", { platforms: "github,nope" })).rejects.toThrow();
  });
  it("hostile text input stays within the error contract", async () => {
    await hostile(platformTools);
  });
});
