/* A03: the commit graph, compared row by row with `git log --graph` (column padding between lanes removed). */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { output } from "./a03-util";

const squash = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/^([*|\\/ ]+)/, (g) => g.replace(/ /g, "")).replace(/\s+$/, ""))
    .filter(Boolean);

describe("A03 graph against git", () => {
  it("git-commit-tree-visualizer", async () => {
    const dir = mkdtempSync(join(tmpdir(), "a03-gr-"));
    let real: string, log: string;
    try {
      let t = 1_700_000_000;
      const git = (...a: string[]) =>
        execFileSync("git", ["-C", dir, ...a], {
          encoding: "utf8",
          env: {
            ...process.env,
            GIT_CONFIG_GLOBAL: "/dev/null",
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_AUTHOR_NAME: "A",
            GIT_AUTHOR_EMAIL: "a@x",
            GIT_COMMITTER_NAME: "A",
            GIT_COMMITTER_EMAIL: "a@x",
            GIT_AUTHOR_DATE: `${t} +0000`,
            GIT_COMMITTER_DATE: `${t++} +0000`,
          },
        });
      const commit = (m: string) => git("commit", "-q", "--allow-empty", "-m", m);
      git("init", "-q", "-b", "main");
      commit("Start");
      git("switch", "-q", "-c", "feature");
      commit("Side");
      git("switch", "-q", "main");
      commit("Main work");
      git("merge", "-q", "--no-ff", "-m", "Merge feature", "feature");
      real = git("log", "--graph", "--all", "--date-order", "--pretty=format:%h (%D) %s");
      log = git("log", "--all", "--date-order", "--format=%h|%p|%D|%s");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const got = await output("git-commit-tree-visualizer", { format: "ascii" }, log);
    expect(squash(got.replace(/$/gm, ""))).toEqual(squash(real.replace(/ \(\) /g, " ")));
    // the spaced form with an empty ref field
    const spaced = await output("git-commit-tree-visualizer", { format: "ascii" }, "a2a2 a1a1 | | Main work\na1a1 | | Start");
    expect(spaced).toContain("a2a2 Main work");
    expect(spaced).not.toContain("(|");
  });
});
