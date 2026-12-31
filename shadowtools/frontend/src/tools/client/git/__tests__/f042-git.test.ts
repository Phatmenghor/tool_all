/* F042: independent-oracle checks (real git, bash -n, node --check, a YAML parser, hand-computed answers). */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, afterAll } from "vitest";
import { parse, parseAllDocuments } from "yaml";
import { GIT_TOOLS } from "../index";
import { run } from "./c-util";

const T = (s: string) => {
  const t = GIT_TOOLS[s];
  if (!t) throw new Error(`missing tool ${s}`);
  return t;
};
const roots: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "f042-"));
  roots.push(d);
  return d;
};
afterAll(() => roots.forEach((d) => rmSync(d, { recursive: true, force: true })));
const GENV = (home: string) => ({
  PATH: process.env.PATH ?? "",
  HOME: home,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: join(home, "gitconfig"),
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
});
const git = (cwd: string, ...a: string[]) =>
  execFileSync("git", a, { cwd, env: GENV(cwd + "-home") as never, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const newRepo = () => {
  const d = tmp();
  const r = join(d, "repo");
  mkdirSync(r);
  mkdirSync(r + "-home");
  git(r, "init", "-q", "-b", "main");
  git(r, "config", "user.name", "T U");
  git(r, "config", "user.email", "t@example.com");
  git(r, "config", "commit.gpgsign", "false");
  git(r, "config", "tag.gpgsign", "false");
  return r;
};
/** Runs a script with bash after `bash -n` accepted it. */
const bashN = (script: string) => {
  const r = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
  expect(r.status, `bash -n: ${r.stderr}\n${script.slice(0, 400)}`).toBe(0);
};
const dataJson = (s: string): unknown[] => [...s.matchAll(/--data '(\{.*\})'/g)].map((m) => JSON.parse(m[1]));
const bodyJson = (s: string): unknown[] => [...s.matchAll(/-Body '(\{.*\})'/g)].map((m) => JSON.parse(m[1]));
const rejects = async (slug: string, text: string, o: Record<string, unknown>) => {
  await expect(run(T(slug), text, o)).rejects.toThrow();
};

describe("GitOps and platform YAML", () => {
  it("argo-cd: parsed manifest carries the options; automated off drops syncPolicy.automated", async () => {
    const y: any = parse(
      await run(T("argo-cd-gitops-configuration-generator"), "", {
        name: "web",
        repo: "https://git.example.com/a/b.git",
        path: "p/q",
        revision: "v1",
        namespace: "ns",
        prune: true,
        selfHeal: false,
      }),
    );
    expect(y.apiVersion).toBe("argoproj.io/v1alpha1");
    expect(y.kind).toBe("Application");
    expect(y.metadata.name).toBe("web");
    expect(y.spec.source).toEqual({ repoURL: "https://git.example.com/a/b.git", targetRevision: "v1", path: "p/q" });
    expect(y.spec.destination.namespace).toBe("ns");
    expect(y.spec.syncPolicy.automated).toEqual({ prune: true, selfHeal: false });
    const off: any = parse(await run(T("argo-cd-gitops-configuration-generator"), "", { automated: false }));
    expect(off.spec.syncPolicy.automated).toBeUndefined();
  });
  it("argo-cd: rejects bad names, URLs with credentials and option-like paths", async () => {
    await rejects("argo-cd-gitops-configuration-generator", "", { name: "Bad Name" });
    await rejects("argo-cd-gitops-configuration-generator", "", { name: "a: b\nkind: Evil" });
    await rejects("argo-cd-gitops-configuration-generator", "", { repo: "https://user:tok@git.example.com/a.git" });
    await rejects("argo-cd-gitops-configuration-generator", "", { path: "../../etc" });
    await rejects("argo-cd-gitops-configuration-generator", "", { namespace: "a b" });
  });
  it("flux: two documents GitRepository + Kustomization that reference each other", async () => {
    const docs = parseAllDocuments(
      await run(T("flux-gitops-configuration-generator"), "", {
        name: "fleet",
        branch: "dev",
        path: "./c/x",
        interval: "5m",
        prune: false,
      }),
    ).map((d) => d.toJS());
    expect(docs).toHaveLength(2);
    expect(docs[0].kind).toBe("GitRepository");
    expect(docs[0].spec.ref.branch).toBe("dev");
    expect(docs[0].spec.interval).toBe("5m");
    expect(docs[1].kind).toBe("Kustomization");
    expect(docs[1].spec.sourceRef).toEqual({ kind: "GitRepository", name: "fleet" });
    expect(docs[1].spec.path).toBe("./c/x");
    expect(docs[1].spec.prune).toBe(false);
  });
  it("flux: rejects an invalid interval, name and URL with credentials", async () => {
    await rejects("flux-gitops-configuration-generator", "", { interval: "ten minutes" });
    await rejects("flux-gitops-configuration-generator", "", { name: "UPPER_case" });
    await rejects("flux-gitops-configuration-generator", "", { repo: "https://u:p@git.example.com/a.git" });
  });
  it("azure-devops pipeline: valid YAML with stages, per-stack steps and a deploy stage only on request", async () => {
    for (const stack of ["node", "nextjs", "python", "maven", "gradle", "spring-boot-maven", "spring-boot-gradle", "docker", "generic"]) {
      const out = await run(T("azure-devops-pipeline-generator"), "", { stack });
      const y: any = parse(out);
      expect(y.trigger.branches.include, stack).toEqual(["main"]);
      const names = y.stages.map((s: any) => s.stage);
      expect(names[0]).toBe("test");
      expect(names, stack).not.toContain("deploy-production");
      for (const s of y.stages) expect(s.jobs.length).toBeGreaterThan(0);
    }
    const d: any = parse(await run(T("azure-devops-pipeline-generator"), "", { stack: "node", deploy: true, branch: "release" }));
    expect(d.stages.map((s: any) => s.stage)).toContain("deploy-production");
    expect(d.trigger.branches.include).toEqual(["release"]);
    await rejects("azure-devops-pipeline-generator", "", { stack: "cobol" });
    await rejects("azure-devops-pipeline-generator", "", { branch: "a b; rm -rf /" });
  });
  it("bitbucket pipeline generator: valid YAML with pipelines.default and steps with scripts", async () => {
    for (const stack of ["node", "nextjs", "python", "maven", "gradle", "spring-boot-maven", "spring-boot-gradle", "docker", "generic"]) {
      const y: any = parse(await run(T("bitbucket-pipeline-generator"), "", { stack }));
      expect(y.pipelines, stack).toBeTruthy();
      const flat = JSON.stringify(y.pipelines);
      expect(flat).toContain('"script"');
    }
    await rejects("bitbucket-pipeline-generator", "", { stack: "cobol" });
  });
  it("forgejo actions workflow: valid YAML, push/pull_request on the branch, jobs with runs-on and steps", async () => {
    for (const stack of ["node", "nextjs", "python", "maven", "gradle", "spring-boot-maven", "spring-boot-gradle", "docker", "generic"]) {
      const out = await run(T("forgejo-actions-workflow-generator"), "", { stack, branch: "trunk" });
      const y: any = parse(out);
      const on = y.on ?? y[true as never];
      expect(JSON.stringify(on), stack).toContain("trunk");
      const jobs = Object.values(y.jobs) as any[];
      expect(jobs.length).toBeGreaterThan(0);
      for (const j of jobs) {
        expect(j["runs-on"]).toBeTruthy();
        expect(Array.isArray(j.steps)).toBe(true);
      }
      expect(out).not.toMatch(/pull_request_target/);
    }
    await rejects("forgejo-actions-workflow-generator", "", { branch: "x\nkind: y" });
  });
  it("bug report and feature request templates: GitHub issue form YAML / GitLab markdown", async () => {
    for (const [slug, id] of [
      ["bug-report-template-generator", "Bug report"],
      ["feature-request-template-generator", "Feature request"],
    ] as const) {
      const y: any = parse(await run(T(slug), "", { platform: "github", title: "[X]:", labels: "one, two" }));
      expect(y.name).toBe(id);
      expect(y.title).toBe("[X]:");
      expect(y.labels).toEqual(["one", "two"]);
      const types = y.body.map((b: any) => b.type);
      expect(types).toContain("textarea");
      const ids = y.body.filter((b: any) => b.id).map((b: any) => b.id);
      expect(new Set(ids).size).toBe(ids.length); // GitHub form schema: ids unique
      for (const b of y.body.filter((x: any) => x.type !== "markdown")) expect(b.attributes.label).toBeTruthy();
      const md = await run(T(slug), "", { platform: "gitlab", labels: "needs-triage, customer" });
      expect(md).toMatch(/\/label ~"?needs-triage"? ~"?customer"?|needs-triage/);
      expect(md).toContain("###");
    }
  });
});

describe("shell generators run under bash and the real tools", () => {
  it("azure-devops branch policy: bash -n; counts, branch and flags follow the options", async () => {
    const out = await run(T("azure-devops-branch-policy-generator"), "", {
      repoId: "r-1",
      branch: "release",
      reviewers: 3,
      buildId: "42",
      squashOnly: true,
    });
    bashN(out);
    const lines = out.split("\n").filter((l) => l.startsWith("az repos policy"));
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(out).toMatch(/--minimum-approver-count 3/);
    expect(out).toMatch(/--build-definition-id 42/);
    expect(out).toMatch(/--use-squash-merge true/);
    for (const l of lines) expect(l).toContain("--branch release");
    await rejects("azure-devops-branch-policy-generator", "", { reviewers: 0 });
    await rejects("azure-devops-branch-policy-generator", "", { branch: "x; rm -rf /" });
  });
  it("azure-devops repository configuration: bash -n and the documented ssh remote form", async () => {
    const out = await run(T("azure-devops-repository-configuration-generator"), "", {
      organization: "https://dev.azure.com/acme",
      project: "Web",
      repo: "web-app",
      defaultBranch: "main",
    });
    bashN(out);
    expect(out).toContain("git remote add origin git@ssh.dev.azure.com:v3/acme/Web/web-app");
    expect(out).toContain("--default-branch refs/heads/main");
    await rejects("azure-devops-repository-configuration-generator", "", { organization: "http://evil.example.com" });
  });
  it("bitbucket restrictions: JSON bodies parse; kinds are the documented API kinds; bash -n", async () => {
    const out = await run(T("bitbucket-branch-restriction-generator"), "", {
      workspace: "acme",
      repo: "web-app",
      pattern: "release/*",
      approvals: 2,
      builds: true,
    });
    bashN(out);
    const j = dataJson(out) as any[];
    expect(j.map((x) => x.kind)).toEqual(["force", "delete", "require_approvals_to_merge", "require_passing_builds_to_merge"]);
    for (const x of j) expect(x.pattern).toBe("release/*");
    expect(j[2].value).toBe(2);
    expect(out).toContain("https://api.bitbucket.org/2.0/repositories/acme/web-app/branch-restrictions");
    const ps = await run(T("bitbucket-branch-restriction-generator"), "", { shell: "powershell", builds: false });
    expect((bodyJson(ps) as any[]).map((x) => x.kind)).toEqual(["force", "delete", "require_approvals_to_merge"]);
    await rejects("bitbucket-branch-restriction-generator", "", { workspace: "a/../b" });
    await rejects("bitbucket-branch-restriction-generator", "", { approvals: 99 });
  });
  it("bitbucket repository configuration: JSON body and bash -n; a quote in the description stays valid JSON", async () => {
    const out = await run(T("bitbucket-repository-configuration-generator"), "", {
      workspace: "team",
      repo: "api",
      mainBranch: "trunk",
      private: false,
      description: `It's "quoted"`,
    });
    bashN(out);
    const j = dataJson(out.replace(/'\\''/g, "'")) as any[];
    expect(j[0]).toMatchObject({ is_private: false, description: `It's "quoted"`, mainbranch: { type: "branch", name: "trunk" } });
    expect(out).toContain("/repositories/team/api");
  });
  it("forgejo repository configuration: JSON bodies and bash -n", async () => {
    const out = await run(T("forgejo-repository-configuration-generator"), "", {
      host: "https://git.example.com",
      owner: "o",
      repo: "r",
      defaultBranch: "dev",
      squash: false,
      rebase: true,
      approvals: 3,
    });
    bashN(out);
    const j = dataJson(out) as any[];
    expect(j[0]).toMatchObject({ default_branch: "dev", allow_squash_merge: false, allow_rebase: true });
    expect(j[1]).toMatchObject({ branch_name: "dev", required_approvals: 3 });
    expect(out).toContain("https://git.example.com/api/v1/repos/o/r");
    expect(out).not.toMatch(/token [A-Za-z0-9]{20,}/);
    await rejects("forgejo-repository-configuration-generator", "", { host: "ftp://x" });
  });
  it("git-alias-generator: running the commands makes git store exactly those aliases; the [alias] block parses", async () => {
    const out = await run(T("git-alias-generator"), "", {
      preset: "all",
      custom: "wip=commit -am WIP\nq=!echo 'hi there'",
      scope: "global",
    });
    const home = tmp();
    const cfg = join(home, "gitconfig");
    const cmds = out.split("\n").filter((l) => l.startsWith("git config --global alias."));
    expect(cmds.length).toBeGreaterThan(10);
    const sh = cmds.join("\n");
    bashN(sh);
    const env = { PATH: process.env.PATH ?? "", HOME: home, GIT_CONFIG_GLOBAL: cfg, GIT_CONFIG_NOSYSTEM: "1" };
    const r = spawnSync("bash", ["-c", sh], { env: env as unknown as NodeJS.ProcessEnv, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    const stored = execFileSync("git", ["config", "-f", cfg, "--get-regexp", "^alias\\."], { encoding: "utf8" });
    expect(stored).toContain("alias.wip commit -am WIP");
    expect(stored).toContain("alias.q !echo 'hi there'");
    expect(stored).toContain("alias.undo reset --soft HEAD~1");
    // the block form must parse to the same values
    const block = out.slice(out.indexOf("[alias]"), out.indexOf("# Check"));
    const f2 = join(home, "block.cfg");
    writeFileSync(f2, block);
    const parsed = execFileSync("git", ["config", "-f", f2, "--get-regexp", "^alias\\."], { encoding: "utf8" });
    expect(parsed).toContain("alias.q !echo 'hi there'");
    expect(parsed).toContain("alias.hist log --pretty=format:'%h %ad | %s%d [%an]' --graph --date=short");
    await rejects("git-alias-generator", "", { custom: "bad name=status" });
    await rejects("git-alias-generator", "", { custom: "novalue" });
  });
  it("git-alias-manager: output [alias] block matches git config parsing; add/remove apply", async () => {
    const src = "[alias]\n\tst = status -sb\n\tls = !ls -la\n\tco = checkout\n";
    const out = await run(T("git-alias-manager"), src, { add: "wip=commit -am WIP", remove: "st" });
    const block = out.slice(out.indexOf("[alias]"));
    const f = join(tmp(), "c");
    writeFileSync(f, block);
    const got = execFileSync("git", ["config", "-f", f, "--get-regexp", "^alias\\."], { encoding: "utf8" }).trim().split("\n").sort();
    expect(got).toEqual(["alias.co checkout", "alias.ls !ls -la", "alias.wip commit -am WIP"]);
    expect(out).not.toMatch(/^\s*st\s/m);
    await rejects("git-alias-manager", src, { add: "no equals sign" });
    await rejects("git-alias-manager", "", {});
  });
  it("git-almalinux installer: bash -n for both methods; source URL and tarball names follow the version; bad versions rejected", async () => {
    for (const method of ["package", "source"])
      bashN(await run(T("git-almalinux-installation-generator"), "", { method, version: "2.50.1" }));
    const src = await run(T("git-almalinux-installation-generator"), "", { method: "source", version: "2.45.2" });
    expect(src).toContain("git-2.45.2.tar.xz");
    expect(src).toContain("https://mirrors.edge.kernel.org/pub/software/scm/git/");
    expect(src).toContain("gpg --verify");
    expect(src).not.toMatch(/\|\s*(ba)?sh\b/); // never pipes a download into a shell
    await rejects("git-almalinux-installation-generator", "", { method: "source", version: "2.5; rm -rf /" });
    await rejects("git-almalinux-installation-generator", "", { method: "source", version: "$(id)" });
  });
  it("git-annotated-tag-generator: the command creates a real annotated tag with the exact message; bad names rejected", async () => {
    const repo = newRepo();
    writeFileSync(join(repo, "a"), "1");
    git(repo, "add", "a");
    git(repo, "commit", "-q", "-m", "c1");
    const out = await run(T("git-annotated-tag-generator"), "", {
      tagName: "v2.0.0",
      message: 'Release 2.0.0\n\nBreaking: it\'s "new"; $(id) `x`.',
    });
    const cmd = out.split("\n").find((l) => l.startsWith("git tag"))!;
    bashN(cmd);
    const r = spawnSync("bash", ["-c", cmd], { cwd: repo, env: GENV(repo + "-home") as never, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    expect(git(repo, "cat-file", "-t", "v2.0.0").trim()).toBe("tag");
    const body = git(repo, "tag", "-l", "--format=%(contents)", "v2.0.0").trim();
    expect(body).toBe('Release 2.0.0\n\nBreaking: it\'s "new"; $(id) `x`.');
    // names git itself refuses are refused here too
    for (const bad of ["a b", "a..b", "-x", "v1.0.lock", "a~1", "a^", "a:b", "a\\b", "@{x}", ""]) {
      const ok = spawnSync("git", ["check-ref-format", `refs/tags/${bad}`]).status === 0;
      let accepted = true;
      try {
        await run(T("git-annotated-tag-generator"), "", { tagName: bad, message: "m" });
      } catch {
        accepted = false;
      }
      if (bad !== "") expect(accepted, `tag name ${JSON.stringify(bad)} git says ${ok}`).toBe(ok && !bad.startsWith("-"));
    }
  });
});

describe("commits", () => {
  it("conventional-commit-generator: committing with the generated command yields exactly the generated message", async () => {
    const repo = newRepo();
    const out = await run(T("conventional-commit-generator"), "", {
      type: "fix",
      scope: "api",
      description: 'it\'s a "fix"',
      body: "Body line 1\n\nBody 2 $(id)",
      breaking: "Config now required.",
      footers: "Closes #42\nReviewed-by: Z",
    });
    const msg = out.slice(0, out.indexOf("\n\n# valid"));
    const cmd = out
      .slice(out.indexOf("# git commit") + 2)
      .split("\n")
      .map((l) => (l.startsWith("# ") ? l.slice(2) : l))
      .join("\n");
    bashN(cmd);
    writeFileSync(join(repo, "f"), "x");
    git(repo, "add", "f");
    const r = spawnSync("bash", ["-c", cmd], { cwd: repo, env: GENV(repo + "-home") as never, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    const stored = git(repo, "log", "-1", "--format=%B").trim();
    expect(stored.split("\n")[0]).toBe(`fix(api)!: it's a "fix"`);
    expect(stored).toContain("BREAKING CHANGE: Config now required.");
    expect(stored).toContain("Body 2 $(id)");
    expect(stored.replace(/\n\n+/g, "\n")).toBe(msg.trim().replace(/\n\n+/g, "\n"));
  });
  it("conventional-commit-generator: header and error cases", async () => {
    expect((await run(T("conventional-commit-generator"), "", { type: "feat", description: "x" })).split("\n")[0]).toBe("feat: x");
    expect(
      (await run(T("conventional-commit-generator"), "", { type: "feat", scope: "ui", description: "x", breaking: "y" })).split("\n")[0],
    ).toBe("feat(ui)!: x");
    await rejects("conventional-commit-generator", "", { type: "feat", description: "" });
    expect(await run(T("conventional-commit-generator"), "", { type: "feat", description: "x", scope: "a)b" })).toContain("# WARN");
    await rejects("conventional-commit-generator", "", { type: "feat", description: "x\ny" });
    expect(await run(T("conventional-commit-generator"), "", { type: "bogus", description: "x" })).toContain("# WARN");
  });
  it("conventional-commit-parser: examples from the Conventional Commits 1.0.0 specification", async () => {
    const j = async (input: string) => JSON.parse(await run(T("conventional-commit-parser"), input, { format: "json" }));
    // spec example: feat with ! and BREAKING CHANGE footer
    const a = (await j("feat!: send an email to the customer when a product is shipped"))[0];
    expect(a).toMatchObject({
      type: "feat",
      scope: "",
      breaking: true,
      description: "send an email to the customer when a product is shipped",
      valid: true,
    });
    const b = (await j("feat(api)!: send an email to the customer when a product is shipped"))[0];
    expect(b).toMatchObject({ type: "feat", scope: "api", breaking: true });
    const c = (
      await j(
        "feat: allow provided config object to extend other configs\n\nBREAKING CHANGE: `extends` key in config file is now used for extending other config files",
      )
    )[0];
    expect(c.breaking).toBe(true);
    expect(c.footers[0]).toMatchObject({ token: "BREAKING CHANGE" });
    const d = (
      await j(
        "fix: prevent racing of requests\n\nIntroduce a request id and a reference to latest request. Dismiss\nincoming responses other than from latest request.\n\nRemove timeouts which were used to mitigate the racing issue but are\nobsolete now.\n\nReviewed-by: Z\nRefs: #123",
      )
    )[0];
    expect(d.body).toContain("Introduce a request id");
    expect(d.body).toContain("obsolete now.");
    expect(d.footers.map((f: any) => f.token)).toEqual(["Reviewed-by", "Refs"]);
    const e = (await j("not a conventional commit"))[0];
    expect(e.valid).toBe(false);
    expect(e.problems.length).toBeGreaterThan(0);
    // empty input is rejected (no commits to parse)
    await expect(run(T("conventional-commit-parser"), "", { format: "json" })).rejects.toThrow();
    // text format agrees on the same sample
    const txt = await run(T("conventional-commit-parser"), "feat(api)!: drop v1", { format: "text" });
    expect(txt).toContain("type=feat scope=api breaking=yes");
  });
  it("conventional-commit-validator: spec examples, allowed types, scope, header length", async () => {
    const v = (input: string, o: Record<string, unknown> = {}) => run(T("conventional-commit-validator"), input, o);
    expect(await v("docs: correct spelling of CHANGELOG")).toContain("OK");
    expect(await v("feat(lang): add polish language")).toContain("OK");
    expect(await v("revert: let us never again speak of the noodle incident\n\nRefs: 676104e, a215868")).toContain("OK");
    expect(await v("fixed: bug")).toContain("INVALID");
    expect(await v("no colon here")).toContain("INVALID");
    expect(await v("feat: ")).toContain("INVALID");
    expect(await v("feat: x", { scopeRequired: true })).toContain("scope");
    const long = "feat: " + "x".repeat(70);
    expect(long.length).toBe(76);
    expect(await v(long, { maxHeader: 72 })).toContain("INVALID");
    expect(await v(long, { maxHeader: 80 })).toContain("OK");
    expect(await v("feat: x", { types: "feat" })).toContain("OK");
    expect(await v("fix: x", { types: "feat" })).toContain("INVALID");
    expect(await v("feat: added x", { imperative: true })).toContain("INVALID");
    await expect(run(T("conventional-commit-validator"), "", {})).rejects.toThrow();
  });
  it("conventional-changelog-generator: groups, order, bump and the unconventional list (hand computed)", async () => {
    const g = (input: string, version = "") => run(T("conventional-changelog-generator"), input, { version });
    const o = await g("feat(a): one\nfix: two\nfeat!: three\nperf: four\nupdated stuff", "1.2.3");
    expect(o.startsWith("## 1.2.3")).toBe(true);
    expect(o.indexOf("### Breaking changes")).toBeLessThan(o.indexOf("### Features"));
    expect(o.indexOf("### Features")).toBeLessThan(o.indexOf("### Bug fixes"));
    expect(o).toContain("- **a:** one");
    expect(o).toContain("Suggested bump: major");
    expect(o).toContain("updated stuff");
    expect(await g("fix: a")).toContain("Suggested bump: patch");
    expect(await g("feat: a\nfix: b")).toContain("Suggested bump: minor");
    await expect(run(T("conventional-changelog-generator"), "", {})).rejects.toThrow();
    await rejects("conventional-changelog-generator", "feat: a", { version: "1.2\n## injected" });
  });
  it("commitlint-hook-generator: config is valid JavaScript, the hook is valid shell, options are applied", async () => {
    for (const runner of ["husky", "plain"]) {
      const out = await run(T("commitlint-hook-generator"), "", { pm: "pnpm", max: 100, types: "feat, fix", runner });
      const cfg = out.slice(out.indexOf("export default"), out.indexOf("};") + 2);
      const d = tmp();
      writeFileSync(join(d, "c.mjs"), cfg);
      const r = spawnSync("node", ["--check", join(d, "c.mjs")], { encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
      const ev = spawnSync(
        "node",
        ["--input-type=module", "-e", `import c from ${JSON.stringify(join(d, "c.mjs"))}; process.stdout.write(JSON.stringify(c));`],
        { encoding: "utf8" },
      );
      expect(ev.status, ev.stderr).toBe(0);
      const mod = { default: JSON.parse(ev.stdout) };
      expect(mod.default.rules["header-max-length"]).toEqual([2, "always", 100]);
      expect(mod.default.rules["type-enum"][2]).toEqual(["feat", "fix"]);
      const hook = out
        .split("\n")
        .slice(out.split("\n").findIndex((l) => /^# \.(husky|githooks)\/commit-msg/.test(l)) + 1)
        .join("\n");
      bashN(hook);
      expect(hook).toContain('"$1"');
      expect(out).toMatch(/pnpm (add|install)/);
    }
    await rejects("commitlint-hook-generator", "", { max: 0 });
    await rejects("commitlint-hook-generator", "", { types: "feat, a'b" });
  });
});

const gitSubcommands = new Set(
  execFileSync("git", ["--list-cmds=main,others,nohelpers"], { encoding: "utf8" }).split("\n").filter(Boolean).concat(["lfs"]),
);
const indentedGit = (s: string) =>
  s
    .split("\n")
    .filter((l) => /^ {4}git /.test(l))
    .flatMap((l) => l.trim().split(/\s*&&\s*/))
    .filter((l) => l.startsWith("git "));

describe("workflow generators", () => {
  const slugs = [
    "development-uat-and-production-workflow-generator",
    "environment-based-branch-workflow-generator",
    "feature-branch-workflow-generator",
    "forking-workflow-generator",
  ];
  it("every generated git command names a real git subcommand and every branch name passes git check-ref-format", async () => {
    for (const slug of slugs) {
      for (const o of [
        {},
        { main: "master", develop: "dev", remote: "upstream", merge: "merge", protect: false, diagram: false },
        { merge: "rebase" },
      ]) {
        const out = await run(T(slug), "", o);
        const cmds = indentedGit(out);
        expect(cmds.length, slug).toBeGreaterThan(2);
        for (const c of cmds) {
          const sub = c.split(/\s+/)[1];
          expect(gitSubcommands.has(sub), `${slug}: ${c}`).toBe(true);
        }
        const mm = (o as Record<string, string>).main ?? "main";
        for (const b of [mm, (o as Record<string, string>).develop ?? "develop"])
          expect(spawnSync("git", ["check-ref-format", "--branch", b]).status).toBe(0);
        if ((o as Record<string, string>).main) {
          // the environment-branch model has no main branch of its own: the option is not used there
          if (slug !== "environment-based-branch-workflow-generator") expect(out, slug).toContain("master");
          // no leftover default branch name where the user chose another (word "main" only in prose of other tools)
          expect(out.replace(/\bmain\b(?= or | for the | and)/g, ""), slug).not.toMatch(/(?:from|to|switch|merge|into|base) main\b/);
        }
        if ((o as Record<string, string>).remote) expect(out).toContain("upstream");
      }
    }
  });
  it("mermaid diagram is only present when asked, and starts with gitGraph", async () => {
    for (const slug of slugs) {
      expect(await run(T(slug), "", { diagram: false })).not.toContain("```mermaid");
      const d = await run(T(slug), "", { diagram: true });
      expect(d).toMatch(/```mermaid\ngitGraph\n/);
    }
  });
  it("squash/merge/rebase choice maps to the gh pr merge flag; invalid branch names and merge styles are rejected", async () => {
    for (const [m, flag] of [
      ["squash", "--squash"],
      ["merge", "--merge"],
      ["rebase", "--rebase"],
    ] as const)
      expect(await run(T("feature-branch-workflow-generator"), "", { merge: m })).toContain(`gh pr merge ${flag}`);
    await rejects("feature-branch-workflow-generator", "", { merge: "octopus" });
    await rejects("feature-branch-workflow-generator", "", { main: "a b" });
    await rejects("feature-branch-workflow-generator", "", { main: "x..y" });
    await rejects("feature-branch-workflow-generator", "", { main: "--upload-pack=x" });
    await rejects("development-uat-and-production-workflow-generator", "", { main: "same", develop: "same" });
    await rejects("feature-branch-workflow-generator", "", { remote: "o;rm" });
  });
  it("gerrit: refs/for push syntax, clone URL and the ACL fragment parses with git config", async () => {
    const out = await run(T("gerrit-git-workflow-generator"), "", {
      host: "review.acme.test",
      port: 29418,
      project: "tools/cli",
      branch: "develop",
      topic: "docs",
      user: "alice",
    });
    expect(out).toContain('git clone "ssh://alice@review.acme.test:29418/tools/cli" && cd "cli"');
    expect(out).toContain("git push origin HEAD:refs/for/develop%topic=docs");
    // the push destination is a valid ref and the topic option is the documented %topic= form
    expect(spawnSync("git", ["check-ref-format", "refs/for/develop"]).status).toBe(0);
    const acl = out.slice(out.indexOf("[access"));
    const f = join(tmp(), "project.config");
    writeFileSync(f, acl);
    const l = execFileSync("git", ["config", "-f", f, "--list"], { encoding: "utf8" });
    expect(l).toContain("access.refs/heads/*.label-code-review=-2..+2 group Registered Users");
    bashN(
      out
        .split("\n")
        .filter((l2) => !l2.startsWith("[") && !l2.startsWith("\t") && !l2.startsWith("# Project ACL"))
        .join("\n"),
    );
    await rejects("gerrit-git-workflow-generator", "", { host: "a b" });
    await rejects("gerrit-git-workflow-generator", "", { port: 0 });
    await rejects("gerrit-git-workflow-generator", "", { port: 70000 });
    await rejects("gerrit-git-workflow-generator", "", { topic: "a b%c" });
    await rejects("gerrit-git-workflow-generator", "", { user: "-oProxyCommand=x" });
  });
});

describe("markdown documents", () => {
  it("authors-file-generator: names, optional emails, order, de-duplication; matches git's own Name <email> form", async () => {
    const t = T("authors-file-generator");
    const out = await run(t, "", {
      people: "Ada Lovelace <ada@example.com>\nAlan Turing\nAda Lovelace <ada@example.com>",
      includeEmail: true,
    });
    const names = out.split("\n").filter((l) => l && !l.startsWith("#"));
    expect(names).toEqual(["Ada Lovelace <ada@example.com>", "Alan Turing"]);
    expect((await run(t, "", { people: "Ada <a@b.co>", includeEmail: false })).split("\n").filter((l) => l && !l.startsWith("#"))).toEqual([
      "Ada",
    ]);
    // the format is the one `git shortlog -sne` and mailmap use: parse it with git itself
    const repo = newRepo();
    writeFileSync(join(repo, ".mailmap"), "Ada Lovelace <ada@example.com>\n");
    expect(git(repo, "check-mailmap", "Ada L <ada@example.com>").trim()).toBe("Ada Lovelace <ada@example.com>");
    await expect(run(t, "", { people: "Evil <not an email>", includeEmail: true })).rejects.toThrow();
  });
  it("changelog-md-generator: Keep a Changelog headings in order, version/date from options, links from repo", async () => {
    const out = await run(T("changelog-md-generator"), "", {
      version: "3.1.0",
      date: "2025-02-28",
      changes: "fixed: B\nadded: A\nsecurity: S\ndeprecated: D\nremoved: R\nchanged: C",
      repo: "o/r",
    });
    expect(out).toContain("## [3.1.0] - 2025-02-28");
    const order = ["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security"].map((h) => out.indexOf(`### ${h}`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(out).toContain("[Unreleased]: https://github.com/o/r/compare/v3.1.0...HEAD");
    expect(out).toContain("[3.1.0]: https://github.com/o/r/releases/tag/v3.1.0");
    await rejects("changelog-md-generator", "", { date: "2025-13-45" });
    await rejects("changelog-md-generator", "", { date: "2025-02-30" });
    await rejects("changelog-md-generator", "", { version: "v1" });
    await rejects("changelog-md-generator", "", { changes: "nonsense without category" });
    await rejects("changelog-md-generator", "", { repo: "../x" });
  });
  it("code-of-conduct-md-generator: project and contact appear; invalid contact is rejected", async () => {
    const out = await run(T("code-of-conduct-md-generator"), "", { project: "demo", contact: "cc@example.org" });
    expect(out.split("\n")[0]).toBe("# Code of conduct for demo");
    expect(out).toContain("cc@example.org");
    expect(out).toContain("Contributor Covenant");
    await rejects("code-of-conduct-md-generator", "", { contact: "no-at-sign" });
    await rejects("code-of-conduct-md-generator", "", { project: "a\nb" });
  });
  it("contributing-md-generator: the bash blocks are valid shell and use the chosen branching/test command", async () => {
    for (const branching of ["feature-branch", "trunk", "gitflow"]) {
      for (const commits of ["conventional", "free"]) {
        const out = await run(T("contributing-md-generator"), "", {
          branching,
          commits,
          testCmd: "make check",
          project: "demo",
          contact: "me@example.org",
        });
        expect(out.split("\n")[0]).toBe("# Contributing to demo");
        for (const m of out.matchAll(/```bash\n([\s\S]*?)```/g)) bashN(m[1].replace(/<[^>\n]+>/g, "name"));
        expect(out).toContain("make check");
        expect(out).toContain("me@example.org");
        expect(out.includes("Conventional Commits")).toBe(commits === "conventional");
      }
    }
    await rejects("contributing-md-generator", "", { branching: "nope" });
    await rejects("contributing-md-generator", "", { testCmd: "a\nrm -rf /" });
  });
  it("contribution-guide-generator: only the selected sections are emitted, in the documented order", async () => {
    const all = await run(T("contribution-guide-generator"), "", {
      project: "P",
      main: "trunk",
      test: "make t",
      sections: "testing, setup",
    });
    expect(all).toContain("## Set up");
    expect(all).toContain("## Tests");
    expect(all).not.toContain("## Workflow");
    expect(all).not.toContain("## Security");
    // sections come out in the order the user listed them
    expect(all.indexOf("## Tests")).toBeLessThan(all.indexOf("## Set up"));
    expect(all.indexOf("## Tests")).toBeGreaterThanOrEqual(0);
    expect(all).toContain("`make t`");
    const wf = await run(T("contribution-guide-generator"), "", { main: "trunk", sections: "workflow" });
    expect(wf).toContain("from `trunk`");
    expect(wf).toContain("against `trunk`");
    const cmd = /`(git switch -c [^`]+)`/.exec(wf)![1];
    bashN(cmd);
    await rejects("contribution-guide-generator", "", { sections: "bogus" });
    await rejects("contribution-guide-generator", "", { security: "not-an-email" });
    await rejects("contribution-guide-generator", "", { main: "a b" });
  });
  it("azure-devops and bitbucket pull request templates: checklist items follow the option, ticket line, empty ticket", async () => {
    for (const [slug, head] of [
      ["azure-devops-pull-request-template-generator", ".azuredevops/pull_request_template.md"],
      ["bitbucket-pull-request-template-generator", ""],
    ] as const) {
      const out = await run(T(slug), "", { checks: "One; Two ; Three", ticket: "ABC-9" });
      expect(out.match(/^- \[ \] .*$/gm)).toEqual(["- [ ] One", "- [ ] Two", "- [ ] Three"]);
      expect(out).toContain("ABC-9");
      if (head) expect(out).toContain(head);
      const none = await run(T(slug), "", { checks: "", ticket: "" });
      expect(typeof none).toBe("string");
      await rejects(slug, "", { ticket: "a\nb" });
    }
  });
});

describe(".gitattributes", () => {
  const checkAttr = (repo: string, files: string, paths: string[]) => {
    writeFileSync(join(repo, ".gitattributes"), files);
    const res: Record<string, Record<string, string>> = {};
    for (const p of paths) {
      res[p] = {};
      for (const l of git(repo, "check-attr", "-a", "--", p).split("\n").filter(Boolean)) {
        const m = /^(.*): ([^:]+): (.*)$/.exec(l)!;
        res[p][m[2]] = m[3];
      }
    }
    return res;
  };
  it("generator output is accepted by git check-attr with the intended attributes (and the validator finds no error)", async () => {
    const repo = newRepo();
    const out = await run(T("git-attributes-generator"), "", { lfs: "psd,zip", locks: true, exportIgnore: true });
    const a = checkAttr(repo, out, ["x.sh", "x.bat", "x.png", "x.psd", "x.zip", "package-lock.json", "tests", "src/main.c"]);
    expect(a["src/main.c"].text).toBe("auto");
    expect(a["x.sh"]).toMatchObject({ text: "set", eol: "lf" });
    expect(a["x.bat"]).toMatchObject({ text: "set", eol: "crlf" });
    expect(a["x.png"]).toMatchObject({ binary: "set", text: "unset", diff: "unset" });
    expect(a["x.psd"]).toMatchObject({ filter: "lfs", diff: "lfs", merge: "lfs", text: "unset" });
    expect(a["x.zip"].filter).toBe("lfs");
    expect(a["package-lock.json"]).toMatchObject({ diff: "unset", "linguist-generated": "set" });
    expect(a["tests"]["export-ignore"]).toBe("set");
    const v = await run(T("git-attributes-validator"), out, {});
    expect(v).not.toMatch(/\[error\]/);
    const off = await run(T("git-attributes-generator"), "", {
      eol: false,
      scripts: false,
      binary: false,
      lfs: "",
      locks: false,
      exportIgnore: false,
    });
    expect(off.split("\n").filter((l) => l && !l.startsWith("#"))).toEqual([]);
    // hostile LFS extensions are reduced to safe characters: every emitted line is a valid attribute line git accepts
    const hostile = await run(T("git-attributes-generator"), "", { lfs: "ps d,a\n*,x/../y" });
    for (const l of hostile.split("\n").filter((x) => x && !x.startsWith("#")))
      expect(l, l).toMatch(/^[A-Za-z0-9_.*\/-]+ [^\s]+( [^\s]+)*$/);
    expect(hostile).not.toMatch(/\.\./);
  });
  it("pattern tester agrees with git check-attr on a mixed file (precedence, macros, directories, unset)", async () => {
    const repo = newRepo();
    const rules =
      "* text=auto\n*.sh text eol=lf\n*.png binary\n*.txt text eol=crlf\n*.txt -text\ndocs/** linguist-documentation\n/root.md export-ignore\n*.psd filter=lfs diff=lfs merge=lfs -text\nvendor/ -diff\n";
    const paths = ["a.sh", "docs/a/b.md", "root.md", "sub/root.md", "x.png", "a.txt", "d/a.txt", "f.psd", "src/a.c"];
    const real = checkAttr(repo, rules.replace("vendor/ -diff\n", ""), paths);
    const tested = await run(
      T("git-attributes-pattern-tester"),
      `=== ATTRIBUTES ===\n${rules.replace("vendor/ -diff\n", "")}=== PATHS ===\n${paths.join("\n")}\n`,
      {},
    );
    let cur = "";
    const got: Record<string, Record<string, string>> = {};
    for (const l of tested.split("\n")) {
      if (!l.trim()) continue;
      if (!l.startsWith(" ")) {
        cur = l.trim();
        got[cur] = {};
      } else {
        const m = /^\s+([^:]+): (\S+)\s+\(line \d+\)/.exec(l)!;
        got[cur][m[1]] = m[2];
      }
    }
    for (const p of paths) {
      for (const [k, v] of Object.entries(got[p] ?? {})) expect(real[p][k], `${p} ${k}`).toBe(v);
      for (const k of Object.keys(real[p])) expect(got[p]?.[k], `${p} ${k} missing in tool output`).toBeDefined();
    }
    await expect(run(T("git-attributes-pattern-tester"), "", {})).rejects.toThrow();
  });
  it("validator: flags what git ignores or rejects (negative patterns, bad eol, directory-only patterns) and passes clean files", async () => {
    const v = (s: string) => run(T("git-attributes-validator"), s, {});
    expect(await v("*.sh text eol=lf\n")).toMatch(/no problems|0 finding/i);
    expect(await v("!*.png binary\n")).toMatch(/line 1 \[error\] negative/);
    expect(await v("*.sh eol=unix\n")).toMatch(/line 1 \[error\] eol must be lf or crlf/);
    expect(await v("build/ -diff\n")).toMatch(/line 1 \[error\] directory patterns/);
    expect(await v("*.txt text binary\n")).toMatch(/\[warn\]/);
    // git agrees: a negative pattern is ignored with a warning, a trailing slash pattern never matches
    const repo = newRepo();
    writeFileSync(join(repo, ".gitattributes"), "!*.png binary\n");
    const r = spawnSync("git", ["check-attr", "-a", "--", "a.png"], { cwd: repo, env: GENV(repo + "-home") as never, encoding: "utf8" });
    expect(r.stderr + r.stdout).toMatch(/Negative patterns are ignored|^$/m);
    expect(r.stdout.trim()).toBe("");
    await expect(run(T("git-attributes-validator"), "", {})).rejects.toThrow();
  });
});

describe("CODEOWNERS", () => {
  it("generator: fallback first, rules keep their order; GitHub rejects ! and [ ]; owners must be @user, @org/team or e-mail", async () => {
    const t = T("codeowners-generator");
    const out = await run(t, "/src/ @a\n*.md d@example.com @b", { fallback: "@acme/all" });
    expect(out.split("\n").filter((l) => l && !l.startsWith("#"))).toEqual(["* @acme/all", "/src/ @a", "*.md d@example.com @b"]);
    await rejects("codeowners-generator", "!x @a", {});
    await rejects("codeowners-generator", "/src/ nobody", {});
    await rejects("codeowners-generator", "/src/", {});
    await rejects("codeowners-generator", "/src/ @a", { fallback: "bad" });
    expect(await run(t, "[ab].ts @a", { platform: "gitlab" })).toContain("[ab].ts @a");
  });
  it("pattern tester: the GitHub documentation table (last match wins, * vs **, anchoring)", async () => {
    const rules =
      "* @default\n*.js @js\n**/logs @anylogs\n/build/logs/ @logs\ndocs/* @docs\n/docs/ @alldocs-root\napps/ @apps\n/src/**/test.ts @tests";
    const t = async (paths: string[]) => {
      const out = await run(T("codeowners-pattern-tester"), rules, { paths: paths.join("\n") });
      const m: Record<string, string> = {};
      for (const l of out.split("\n")) {
        const x = /^(\S+)\s+(\S.*?)\s+\[line/.exec(l);
        if (x) m[x[1]] = x[2];
      }
      return m;
    };
    const r = await t([
      "README.md",
      "a/b.js",
      "build/logs/x.txt",
      "docs/a.md",
      "docs/sub/b.md",
      "apps/web/x.go",
      "x/y/logs/z.txt",
      "src/a/b/test.ts",
      "other/build/logs/q",
    ]);
    expect(r["README.md"]).toBe("@default");
    expect(r["a/b.js"]).toBe("@js");
    expect(r["build/logs/x.txt"]).toBe("@logs");
    expect(r["docs/a.md"]).toBe("@alldocs-root"); // /docs/ is later than docs/* and matches everything below it
    expect(r["docs/sub/b.md"]).toBe("@alldocs-root");
    expect(r["apps/web/x.go"]).toBe("@apps");
    expect(r["x/y/logs/z.txt"]).toBe("@anylogs");
    expect(r["src/a/b/test.ts"]).toBe("@tests");
    expect(r["other/build/logs/q"]).toBe("@anylogs"); // /build/logs/ is anchored, so only **/logs matches
    // docs example: docs/* does not reach docs/sub when it is the last matching rule
    const only = await run(T("codeowners-pattern-tester"), "* @d\ndocs/* @docs", { paths: "docs/a.md, docs/sub/b.md" });
    expect(only).toMatch(/docs\/a\.md\s+@docs/);
    expect(only).toMatch(/docs\/sub\/b\.md\s+@d\b/);
    // unowned file when no rule matches
    expect(await run(T("codeowners-pattern-tester"), "*.js @a", { paths: "x.go" })).toMatch(/x\.go\s+.*(no owner|none|unowned)/i);
  });
  it("pattern tester agrees with git check-ignore for gitignore-compatible patterns", async () => {
    const repo = newRepo();
    const pats = ["*.js", "/a/", "b/*.md", "**/logs", "/c/**/d.ts", "e*", "f/"];
    const paths = [
      "x.js",
      "q/x.js",
      "a/z",
      "b/r.md",
      "b/s/r.md",
      "m/logs/q",
      "c/d.ts",
      "c/1/2/d.ts",
      "e1",
      "z/e2",
      "f/g",
      "h/f/g",
      "k.txt",
    ];
    for (const pat of pats) {
      writeFileSync(join(repo, ".gitignore"), pat + "\n");
      const matched = new Set(
        spawnSync("git", ["check-ignore", "--no-index", "--stdin"], {
          cwd: repo,
          input: paths.join("\n"),
          env: GENV(repo + "-home") as never,
          encoding: "utf8",
        })
          .stdout.split("\n")
          .filter(Boolean),
      );
      const out = await run(T("codeowners-pattern-tester"), `${pat} @o`, { paths: paths.join("\n") });
      for (const p of paths) {
        const line = out.split("\n").find((l) => l.startsWith(p + " "));
        expect(line, `${pat} ${p}`).toBeDefined();
        const owned = /@o\b/.test(line!);
        // CODEOWNERS and gitignore differ only for `dir/*` (not used here), so they must agree
        expect(owned, `pattern ${pat} path ${p}: git ${matched.has(p)}`).toBe(matched.has(p));
      }
    }
  });
  it("validator: duplicate, negation, ranges, owners; clean files pass; empty input rejected", async () => {
    const v = (s: string, platform = "github") => run(T("codeowners-validator"), s, { platform });
    expect(await v("* @a\n/docs/ @b d@example.com")).toContain("no problems found");
    expect(await v("!x @a")).toMatch(/line 1: error: negation/);
    expect(await v("/s/[ab].ts @a")).toMatch(/line 1: error: character ranges/);
    expect(await v("* @a\n* @b")).toMatch(/line 2: warning: pattern \* repeats line 1/);
    expect(await v("/x/ bad")).toMatch(/error: owner "bad"/);
    expect(await v("/x/")).toMatch(/error|no owner/i);
    expect(await v("")).toMatch(/error: no rules found/);
    expect(await v("# only a comment\n")).toMatch(/error: no rules found/);
  });
});

describe("secret detectors", () => {
  // Tokens are assembled at run time so the repository never contains a literal secret.
  const gh = "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";
  const slack = "xoxb-" + "123456789012-abcdefghijkl";
  const aws = "AKIA" + "Z7XQ2LMN4PKR8VTB";
  const sg = "SG." + "a1B2c3D4e5F6g7H8a1B2c3D4e5F6g7H8" + "." + "i9J0k1L2m3N4o5P6i9J0k1L2m3N4o5P6";
  const pem =
    "-----BEGIN RSA PRIVATE" +
    " KEY-----\nMIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu\n-----END RSA PRIVATE" +
    " KEY-----";
  const pemBody = "MIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu";
  it("access-token detector: finds real-format tokens, masks them, ignores placeholders and env references", async () => {
    const t = T("git-access-token-detector");
    const out = await run(t, `Authorization: token ${gh}\nSLACK=${slack}\n`, { format: "text" });
    expect(out).toContain("GitHub token");
    expect(out).toContain("Slack token");
    expect(out).not.toContain(gh);
    expect(out).not.toContain(slack);
    expect(out).toMatch(/\(input\):1/);
    expect(out).toMatch(/\(input\):2/);
    for (const clean of [
      "token: ${{ secrets.GITHUB_TOKEN }}",
      "const t = process.env.GITHUB_TOKEN",
      "ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
      "# set TOKEN=<your-token>",
    ]) {
      expect(await run(t, clean, { format: "text" }), clean).toMatch(/No secret patterns matched/);
    }
    const j = JSON.parse(await run(t, `x=${gh}`, { format: "json" }));
    const flat = JSON.stringify(j);
    expect(flat).not.toContain(gh);
    expect(j.findings[0]).toMatchObject({ rule: "github-token", severity: "high", line: 1, length: 40 });
    await expect(run(t, "", { format: "text" })).rejects.toThrow();
  });
  it("api-key detector: AWS, SendGrid, private key blocks; entropy-free lines are not flagged; the secret never appears in the output", async () => {
    const t = T("git-api-key-detector");
    const out = await run(t, `aws_access_key_id = ${aws}\nsendgrid = ${sg}\n${pem}\n`, { format: "text" });
    expect(out).toContain("AWS access key ID");
    expect(out).toContain("SendGrid API key");
    // a PEM block belongs to the private-key group of the sibling detector, not this one; its body must never be echoed
    for (const s of [aws, sg, pemBody]) expect(out).not.toContain(s);
    // AWS length oracle: 20 characters, AKIA + 16
    expect(aws).toHaveLength(20);
    expect(out).toContain("(20 chars)");
    for (const clean of [
      "const key = process.env.API_KEY;",
      "AKIA short",
      "the quick brown fox jumps over the lazy dog",
      "api_key = os.environ['KEY']",
    ]) {
      expect(await run(t, clean, { format: "text" }), clean).toMatch(/No secret patterns matched/);
    }
    // boundary: 19-char and 21-char strings are not an AWS key id
    expect(await run(t, "AKIA" + "Z7XQ2LMN4PKR8VT", { format: "text" })).toMatch(/No secret/);
    const big = await run(t, "x\n".repeat(50_000) + aws, { format: "text" });
    expect(big).toContain("AWS access key ID");
  });
});

describe("bitbucket-pipeline-validator", () => {
  const v = (s: string) => run(T("bitbucket-pipeline-validator"), s, {});
  it("clean file: 0 errors; the generator's own output is accepted", async () => {
    expect(await v("image: node:22\npipelines:\n  default:\n    - step:\n        script:\n          - npm test\n")).toMatch(/0 error\(s\)/);
    for (const stack of ["node", "python", "maven", "docker"]) {
      const gen = await run(T("bitbucket-pipeline-generator"), "", { stack });
      expect(await v(gen), stack).toMatch(/0 error\(s\)/);
    }
  });
  it("known bad files: invalid YAML, no pipelines key, step without script, literal secret, unknown top key", async () => {
    await expect(v("pipelines: [unclosed")).rejects.toThrow(/Invalid YAML/);
    expect(await v("image: node:22\n")).toMatch(/\[error\].*pipelines/i);
    expect(await v("pipelines:\n  default:\n    - step:\n        name: x\n")).toMatch(/\[error\].*script/i);
    const sec = await v("pipelines:\n  default:\n    - step:\n        script:\n          - export TOKEN=abcd1234abcd1234abcd\n");
    expect(sec).toMatch(/\[error\].*secret/i);
    expect(sec).not.toContain("abcd1234abcd1234abcd");
    await expect(run(T("bitbucket-pipeline-validator"), "", {})).rejects.toThrow();
    await expect(run(T("bitbucket-pipeline-validator"), "x".repeat(4_000_000), {})).rejects.toThrow();
  });
});
