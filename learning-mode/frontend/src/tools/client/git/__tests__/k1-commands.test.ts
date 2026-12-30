import { describe, expect, it } from "vitest";
import { GIT_ENGINES } from "..";
import { TextOut } from "../../shared/report";

async function run(slug: string, options: Record<string, unknown>, text = "") {
  const output = await GIT_ENGINES[slug]({ options, text });
  if (!(output instanceof TextOut)) throw new Error("Expected command text");
  return output.text;
}

// Argument order and explicit flags follow the Git command synopsis. No generated commands are executed.
const commands: [string, Record<string, unknown>, string][] = [
  ["init", { directory: "worktree-one" }, "init worktree-one"],
  ["clone", { url: "https://example.test/org/aurora.git", directory: "aurora" }, "clone https://example.test/org/aurora.git aurora"],
  ["add", { paths: "src/first.txt\nsrc/second.txt", dryRun: true }, "add --dry-run -- src/first.txt src/second.txt"],
  ["commit", { message: "ship-v3", all: true }, "commit -m ship-v3 --all"],
  ["push", { remote: "staging", branch: "release/v4", dryRun: true }, "push --dry-run staging release/v4"],
  ["pull", { remote: "integration", branch: "release/v5", ffOnly: true }, "pull --ff-only integration release/v5"],
  ["fetch", { remote: "upstream", prune: true }, "fetch --prune upstream"],
  ["status", { short: true, paths: "src/status.txt" }, "status --short -- src/status.txt"],
  ["log", { maxCount: 7, revisions: "release/v6" }, "log --max-count=7 release/v6"],
  ["diff", { revisions: "base..topic", paths: "src/diff.txt" }, "diff base..topic -- src/diff.txt"],
  ["show", { revision: "HEAD~3", paths: "src/show.txt" }, "show HEAD~3 -- src/show.txt"],
  ["branch", { mode: "create", branch: "topic/bravo", startPoint: "HEAD~2" }, "branch topic/bravo HEAD~2"],
  ["checkout", { mode: "paths", revision: "v2.1.0", paths: "src/checkout.txt", confirm: true }, "checkout v2.1.0 -- src/checkout.txt"],
  ["switch", { mode: "create", branch: "topic/switch", startPoint: "HEAD~4" }, "switch --create topic/switch HEAD~4"],
  ["restore", { staged: true, paths: "src/restore.txt", confirm: true }, "restore --staged -- src/restore.txt"],
  ["reset", { mode: "paths", revision: "HEAD~5", paths: "src/reset.txt" }, "reset HEAD~5 -- src/reset.txt"],
  ["revert", { revisions: "0123456" }, "revert 0123456"],
  ["merge", { revisions: "topic/merge", ffOnly: true }, "merge --ff-only topic/merge"],
  ["rebase", { upstream: "release/v7" }, "rebase release/v7"],
  ["cherry-pick", { revisions: "abcdef1" }, "cherry-pick abcdef1"],
  ["stash", { mode: "push", paths: "src/stash.txt" }, "stash push -- src/stash.txt"],
  ["tag", { mode: "lightweight", tagName: "v8.1.0", revision: "HEAD~6" }, "tag v8.1.0 HEAD~6"],
  ["remote", { mode: "rename", name: "previous", newName: "mirror" }, "remote rename previous mirror"],
  ["config", { mode: "get", key: "core.editor" }, "config --get core.editor"],
  ["clean", { paths: "scratch/clean", directories: true }, "clean -d --dry-run -- scratch/clean"],
  ["blame", { revision: "HEAD~7", file: "src/blame.txt" }, "blame HEAD~7 -- src/blame.txt"],
  ["bisect", { mode: "start", badRev: "v9.0", goodRev: "v8.0" }, "bisect start v9.0 v8.0"],
  ["reflog", { mode: "show", revision: "refs/heads/stable" }, "reflog show refs/heads/stable"],
  ["worktree", { mode: "lock", path: "../test-worktree" }, "worktree lock ../test-worktree"],
  ["submodule", { mode: "update", paths: "vendor/submodule", init: true }, "submodule update --init -- vendor/submodule"],
  ["archive", { revision: "v10.0", paths: "dist/assets" }, "archive v10.0 -- dist/assets"],
  ["bundle", { mode: "verify", output: "release-v11.bundle" }, "bundle verify release-v11.bundle"],
  ["format-patch", { revisions: "main..topic", stdout: true }, "format-patch --stdout main..topic"],
  ["apply", { patch: "review-v12.patch", check: true }, "apply --check -- review-v12.patch"],
  ["grep", { pattern: "k1-pattern", revision: "v13.0", paths: "lib/grep.txt" }, "grep -e k1-pattern v13.0 -- lib/grep.txt"],
  ["shortlog", { revisions: "v14.0", summary: true }, "shortlog --summary v14.0"],
  ["describe", { revision: "v15.0", tags: true }, "describe --tags v15.0"],
  ["rev-parse", { revisions: "refs/heads/release", short: true }, "rev-parse --short refs/heads/release"],
  ["maintenance", { mode: "run", task: "commit-graph" }, "maintenance run --task=commit-graph"],
];

describe("Git known answers", () => {
  it.each(commands)("git-%s-command-generator", async (sub, options, command) => {
    const actual = await run(`git-${sub}-command-generator`, { shell: "bash", noPager: true, ...options });
    expect(actual).toMatch(new RegExp(`^git --no-pager ${command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
  });

  it("git-command-parser", async () => {
    const actual = await run("git-command-parser", {}, "git -C sandbox log --max-count=4 v1 -- src/f.txt");
    expect(actual).toMatch(/max-count[^\n]*4/);
    expect(actual).toContain("src/f.txt");
    expect(actual).toContain("sandbox");
  });

  it("git-command-explainer", async () => {
    const actual = await run("git-command-explainer", {}, "git checkout v2 -- lib/generated.txt");
    expect(actual).toContain('After "--" only file paths: lib/generated.txt');
    expect(actual).toMatch(/Alternative:.*git switch.*git restore/);
  });
});

it("git-command-builder", async () => {
  const output = await run("git-command-builder", {
    subcommand: "log",
    flags: "--max-count=6",
    args: "release/5",
    paths: "src/release.txt",
  });
  expect(output.trim()).toBe("git log --max-count=6 release/5 -- src/release.txt");
});

it("git-command-validator", async () => {
  const output = await run("git-command-validator", {}, "git status --short\ngit nonexistent-k1-command");
  expect(output).toMatch(/ERROR unknown subcommand "nonexistent-k1-command"/);
  expect(output).not.toMatch(/ERROR[^\n]*status/);
  await expect(run("git-command-validator", {}, "x".repeat(5_000_001))).rejects.toMatchObject({ code: "INPUT_TOO_LARGE" });
});
