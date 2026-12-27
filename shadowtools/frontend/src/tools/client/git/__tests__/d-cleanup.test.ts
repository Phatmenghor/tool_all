import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanupTools } from "../tools/cleanup";
import { hostile, run, samplesWork } from "./d-util";

const hasGit = spawnSync("git", ["--version"]).status === 0;
const DESTRUCTIVE =
  /^(git clean -f|git gc --prune=now|git prune -v|git branch -d|git tag -d|git push \S+ --delete \S+\s*$|git worktree remove|git lfs migrate import|git filter-repo)/m;

describe("cleanup tools", () => {
  it("has 24 tools whose samples run deterministically", async () => {
    expect(Object.keys(cleanupTools)).toHaveLength(24);
    await samplesWork(cleanupTools);
  });
  it("destructive commands appear only with confirm, after a preview and a backup", async () => {
    const cases: [string, Record<string, unknown>, string][] = [
      ["git-garbage-collection-command-generator", { prune: "now" }, ""],
      ["git-prune-command-generator", { expire: "now" }, ""],
      ["git-clean-dry-run-generator", { ignored: "also" }, ""],
      ["git-remote-reference-cleanup-generator", { deleteBranch: "feature/old" }, ""],
      ["git-untracked-file-cleanup-planner", {}, "?? build/\n?? tmp.log\n"],
      ["git-stale-branch-cleanup-planner", {}, "old 2020-01-01\n"],
      ["git-old-tag-cleanup-planner", {}, "nightly-1 2020-01-01\n"],
      [
        "git-unused-worktree-cleanup-generator",
        {},
        "worktree /a\nHEAD 1\nbranch refs/heads/main\n\nworktree /b\nHEAD 2\nbranch refs/heads/x\n",
      ],
      ["git-large-file-cleanup-planner", {}, "blob 3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a 187400000 big.bin\n"],
    ];
    for (const [slug, opt, text] of cases) {
      const without = await run(cleanupTools[slug], text, opt);
      expect(without, slug).not.toMatch(DESTRUCTIVE);
      const withC = await run(cleanupTools[slug], text, { ...opt, confirm: true });
      expect(withC, slug).toMatch(DESTRUCTIVE);
      expect(withC.search(/preview/i), slug).toBeGreaterThanOrEqual(0);
      expect(withC.search(/backup/i), slug).toBeGreaterThanOrEqual(0);
      expect(
        withC.indexOf("git clean -n") >= 0 ||
          withC.indexOf("-n") >= 0 ||
          /dry|preview|fsck|--merged|ls-remote|status|migrate info|rev-list/.test(withC),
        slug,
      ).toBe(true);
    }
  });
  it("protected branches and release tags are never listed", async () => {
    const b = await run(
      cleanupTools["git-stale-branch-cleanup-planner"],
      "main 2020-01-01\ndevelop 2020-01-01\nrelease/1.0 2020-01-01\nold 2020-01-01\n",
      { confirm: true },
    );
    expect(b).toContain("old");
    expect(b).not.toMatch(/git branch -d '?(main|develop|release)/);
    const t = await run(cleanupTools["git-old-tag-cleanup-planner"], "v1.0.0 2020-01-01\nnightly 2020-01-01\n", { confirm: true });
    expect(t).not.toMatch(/tag -d[^\n]*v1\.0\.0/);
  });
  it("count-objects analysis uses A's parser (KiB without -H)", async () => {
    const t = await run(
      cleanupTools["git-object-storage-analyzer"],
      "count: 10\nsize: 4\nin-pack: 90\npacks: 3\nsize-pack: 2048\nprune-packable: 0\ngarbage: 0\nsize-garbage: 0",
    );
    expect(t).toContain("2.00 MiB");
    await expect(run(cleanupTools["git-object-storage-analyzer"], "hello")).rejects.toThrow();
  });
  it("the impact analyzer classifies clean, gc and branch deletion", async () => {
    expect(await run(cleanupTools["git-cleanup-impact-analyzer"], "git clean -fdx")).toMatch(/ignored files/);
    expect(await run(cleanupTools["git-cleanup-impact-analyzer"], "git clean -n")).toMatch(/Dry run/);
    expect(await run(cleanupTools["git-cleanup-impact-analyzer"], "git branch -D x")).toMatch(/unmerged/);
  });
  it("generated shell passes bash -n and the maintenance script has no destructive command", async () => {
    for (const slug of [
      "git-repository-maintenance-script-generator",
      "git-garbage-collection-command-generator",
      "git-repack-command-generator",
      "git-repository-backup-verification-generator",
      "git-maintenance-configuration-generator",
      "git-commit-graph-maintenance-generator",
      "git-multi-pack-index-maintenance-generator",
    ]) {
      const t = await run(cleanupTools[slug], "", {});
      expect(spawnSync("bash", ["-n"], { input: t }).status, slug).toBe(0);
    }
    const s = await run(cleanupTools["git-repository-maintenance-script-generator"], "", {});
    expect(s.replace(/^#.*$/gm, "")).not.toMatch(/prune=now|git clean -f|reset --hard|branch -D/);
  });
  it("rejects bad cron and hostile paths", async () => {
    await expect(run(cleanupTools["git-scheduled-maintenance-generator"], "", { cron: "99 99 * * *" })).rejects.toThrow();
    await expect(run(cleanupTools["git-scheduled-maintenance-generator"], "", { repo: "/srv/x; rm -rf /" })).rejects.toThrow();
    await expect(run(cleanupTools["git-repository-maintenance-script-generator"], "", { path: "--upload-pack=x" })).rejects.toThrow();
    await expect(run(cleanupTools["git-clean-dry-run-generator"], "", { exclude: "a;b" })).rejects.toThrow();
  });
  it.skipIf(!hasGit)("git clean -n and gc commands behave as described in a real temp repository", () => {
    const dir = mkdtempSync(join(tmpdir(), "d-clean-"));
    const g = (...a: string[]) =>
      spawnSync("git", a, {
        cwd: dir,
        env: {
          PATH: process.env.PATH ?? "",
          HOME: dir,
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_AUTHOR_NAME: "t",
          GIT_AUTHOR_EMAIL: "t@e.x",
          GIT_COMMITTER_NAME: "t",
          GIT_COMMITTER_EMAIL: "t@e.x",
        } as unknown as NodeJS.ProcessEnv,
      });
    try {
      g("init", "-q");
      writeFileSync(join(dir, "a.txt"), "a");
      g("add", "a.txt");
      g("commit", "-q", "-m", "a");
      writeFileSync(join(dir, "junk.log"), "x");
      const dry = g("clean", "-n", "-d");
      expect(dry.stdout.toString()).toContain("junk.log");
      expect(g("count-objects", "-vH").stdout.toString()).toMatch(/^count: \d+/m);
      expect(g("gc", "--quiet").status).toBe(0);
      expect(g("fsck", "--full").status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("hostile text input stays within the error contract", async () => {
    await hostile(cleanupTools);
  });
});
