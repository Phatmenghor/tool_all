/* A03: every generated hook or install script must parse with the shell its shebang names (`sh -n` / `bash -n`). */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { output } from "./a03-util";

const slugs = [
  "git-hook-generator",
  "git-pre-commit-hook-generator",
  "git-prepare-commit-msg-hook-generator",
  "git-commit-msg-hook-generator",
  "git-post-commit-hook-generator",
  "git-pre-push-hook-generator",
  "git-pre-rebase-hook-generator",
  "git-post-checkout-hook-generator",
  "git-post-merge-hook-generator",
  "git-post-rewrite-hook-generator",
  "git-pre-receive-hook-generator",
  "git-update-hook-generator",
  "git-post-receive-hook-generator",
  "git-formatting-hook-generator",
  "git-linting-hook-generator",
  "git-unit-test-hook-generator",
  "git-secret-detection-hook-generator",
  "git-branch-naming-validation-hook-generator",
  "git-large-file-validation-hook-generator",
  "git-hook-installation-script-generator",
];

describe("A03 hook scripts parse", () => {
  it.each(slugs)("%s", async (slug) => {
    const script = await output(slug, {});
    const shell = /^#!.*\bbash\b/.test(script) ? "bash" : "sh";
    expect(script.startsWith("#!")).toBe(true);
    const r = spawnSync(shell, ["-n"], { input: script, encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });
});
