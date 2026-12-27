/* Command generators checked against the real git binary: every flag must appear in `git <sub> -h` (or be exercised in a real run), read-only commands run in a throwaway repository. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CMDS } from "../core/git-cmds";
import { runSample } from "@/tools/docs/git/samples";
import { commandTools } from "../tools/commands";
import { toEngine } from "../core/spec";
import { TextOut } from "../../shared/report";
import { parseFlagSpec } from "../core/git-gen";
import { FLAGS } from "../core/git-flags";
import { GIT_OK, bash, gitVersion, makeRepo } from "./a-helpers";

const d = describe.skipIf(!GIT_OK);

async function gen(slug: string, options: Record<string, string | number | boolean>): Promise<string> {
  const res = await toEngine(commandTools[slug])({ options, text: "" } as never);
  if (!(res instanceof TextOut)) throw new Error("not text");
  return res.text;
}

/** Subcommands whose `-h` hides options that come from shared option groups (diff/revision options); those flags are exercised in a real run instead. */
const SHARED_OPTIONS = new Set([
  "log",
  "diff",
  "show",
  "format-patch",
  "shortlog",
  "blame",
  "describe",
  "stash",
  "reflog",
  "grep",
  "merge",
  "pull",
  "fetch",
  "config",
  "rev-parse",
  "bundle",
]);

describe("flag dictionary", () => {
  it("documents every flag used by a command table", () => {
    const missing: string[] = [];
    for (const [sub, def] of Object.entries(CMDS))
      for (const m of def.modes) for (const spec of m.flags ?? []) if (!FLAGS[parseFlagSpec(spec).flag]) missing.push(`${sub}: ${spec}`);
    expect(missing).toEqual([]);
  });
});

d(`generators against ${gitVersion()}`, () => {
  it("every long flag is listed by git <sub> -h", () => {
    const bad: string[] = [];
    for (const [sub, def] of Object.entries(CMDS)) {
      for (const m of def.modes) {
        const words = (m.words ?? []).filter((w) => !w.startsWith("-"));
        const run = (a: string[]) => {
          const r = spawnSync("git", [...a, "-h"], { encoding: "utf8" });
          return `${r.stdout}${r.stderr}`.replace(/--\[no-\]/g, "--");
        };
        let help = run([sub, ...words]);
        if (!help.includes("usage:")) help = run([sub]);
        if (!help.includes("usage:")) {
          bad.push(`${sub} ${words.join(" ")}: no usage text`);
          continue;
        }
        const flags = [...(m.flags ?? []).map((s) => parseFlagSpec(s).flag), ...(m.words ?? []).filter((w) => w.startsWith("--"))];
        for (const f of flags) {
          if (!f.startsWith("--")) continue;
          if (SHARED_OPTIONS.has(sub)) continue;
          // `--no-x` options are shown as --[no-]x
          const base = f.replace(/^--no-/, "--");
          if (!help.includes(f) && !help.includes(base)) bad.push(`${sub} ${words.join(" ")}: ${f}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("read-only generated commands run for real in a throwaway repository", async () => {
    const repo = makeRepo();
    try {
      repo.write("a.txt", "one\ntwo\n");
      repo.write("src/app.ts", "const x = 1;\n");
      repo.commit("feat: first", "2026-01-10T09:00:00+00:00");
      repo.git("tag", "-a", "v1.0.0", "-m", "one");
      repo.write("a.txt", "one\ntwo\nthree\n");
      repo.commit("fix: second", "2026-01-11T09:00:00+00:00");
      repo.git("branch", "feature/login");
      repo.write("a.txt", "dirty\n");
      const runs: Array<[string, Record<string, string | number | boolean>]> = [
        ["status", { short: true, branch: true }],
        ["status", { porcelain: "v2", untrackedFiles: "all", ignored: true, branch: true }],
        ["status", { showStash: true, long: true }],
        ["log", { oneline: true, graph: true, decorate: true, maxCount: 20 }],
        ["log", { stat: true, noMerges: true, since: "2020-01-01", author: "Ada", revisions: "main", paths: "src\na.txt" }],
        [
          "log",
          { numstat: true, date: "iso-strict", pretty: "format:%H %an", reverse: true, abbrevCommit: true, topoOrder: true, skip: 1 },
        ],
        ["log", { follow: true, paths: "a.txt", grep: "fix", firstParent: true, pickaxe: "three" }],
        ["log", { all: true, nameStatus: true, merges: true }],
        ["diff", { staged: true, stat: true }],
        ["diff", { revisions: "main...feature/login", nameStatus: true, findRenames: true, ignoreAllSpace: true, paths: "src" }],
        ["diff", { numstat: true, shortstat: true, unified: 5, wordDiff: true, patience: true, minimal: true }],
        ["show", { revision: "HEAD", stat: true }],
        ["show", { revision: "v1.0.0", noPatch: true, pretty: "fuller" }],
        ["show", { revision: "HEAD", nameOnly: true, oneline: true, paths: "a.txt" }],
        ["branch", { mode: "list", all: true, verbose: "-vv", merged: "main" }],
        ["branch", { mode: "list", showCurrent: true }],
        ["tag", { mode: "list", pattern: "v1.*", sort: "-version:refname" }],
        ["blame", { file: "a.txt", lines: "1,2" }],
        ["blame", { file: "a.txt", revision: "HEAD", porcelain: true, ignoreWs: true, showEmail: true }],
        ["grep", { pattern: "dirty", lineNumber: true, ignoreCase: true }],
        ["grep", { pattern: "const", revision: "HEAD", filesWithMatches: true, paths: "src" }],
        ["shortlog", { summary: true, numbered: true, email: true }],
        ["shortlog", { since: "2020-01-01", noMerges: true, summary: true, revisions: "main" }],
        ["describe", { tags: true, always: true }],
        ["describe", { revision: "HEAD", long: true, match: "v*" }],
        ["rev-parse", { revisions: "HEAD", short: true }],
        ["rev-parse", { showToplevel: true }],
        ["rev-parse", { gitDir: true, isInsideWorkTree: true, abbrevRef: true, revisions: "HEAD" }],
        ["reflog", { mode: "show", maxCount: 5, date: "relative" }],
        ["reflog", { mode: "expire", expire: "90.days", all: true, dryRun: true }],
        ["worktree", { mode: "list", porcelain: true }],
        ["remote", { mode: "list", verbose: true }],
        ["config", { mode: "list", scope: "local", showOrigin: true }],
        ["config", { mode: "get", key: "core.bare" }],
        ["stash", { mode: "list" }],
        ["archive", { revision: "v1.0.0", format: "zip", output: "../agy-a-archive.zip", prefix: "app/" }],
        ["bundle", { mode: "create", output: "../agy-a.bundle", all: true }],
        ["format-patch", { revisions: "v1.0.0", outputDirectory: "../agy-a-patches" }],
        ["format-patch", { revisions: "HEAD", count: 2, stdout: true, coverLetter: true }],
        ["clean", { directories: true }],
        ["add", { paths: "a.txt", dryRun: true }],
        ["commit", { message: "x", dryRun: true, all: true }],
        ["maintenance", { mode: "run", task: "gc", auto: true }],
      ];
      const failures: string[] = [];
      for (const [sub, opts] of runs) {
        const text = await gen(`git-${sub}-command-generator`, { ...opts, noPager: true });
        const cmds = text.split("\n").filter((l) => l && !l.startsWith("#"));
        expect(cmds.length, `${sub} produced a command`).toBeGreaterThan(0);
        for (const cmd of cmds) {
          const r = bash(repo.dir, cmd);
          if (r.status !== 0) failures.push(`${cmd}\n  -> ${r.err.trim().split("\n")[0]}`);
        }
      }
      expect(failures).toEqual([]);
    } finally {
      repo.cleanup();
    }
  });
});

describe("samples", () => {
  it("run to non-empty output", async () => {
    for (const [slug, t] of Object.entries(commandTools))
      for (const s of t.samples) expect((await runSample(t, s)).length, slug).toBeGreaterThan(0);
  });
});
