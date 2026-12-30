/* A03: rebase, history, reflog, stash, remote, refspec, ssh, tag and semver tools. Answers follow git's documented formats and semver.org precedence. */
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const todo = "pick 1a2b3c4 add f1\npick 5d6e7f8 add f2\nfixup 9a8b7c6 fixup! add f1\n";
const conflictMd = "line\n<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> f\n";
const reflog =
  "a1b2c3d (HEAD -> main) HEAD@{0}: reset: moving to HEAD~1\n9f8e7d6 HEAD@{1}: commit: Add payment retry\n5c4b3a2 HEAD@{2}: commit: Fix totals";
const tags = "v1.0.0|2025-12-01T09:00:00+00:00|tag|Release one\nv1.1.0|2026-01-12T12:00:00+00:00|commit|light";

const rows: Row[] = [
  ["git-rebase-todo-editor", { autosquash: true }, todo, ["pick 1a2b3c4 add f1", "fixup 9a8b7c6 fixup! add f1", "pick 5d6e7f8 add f2"]],
  ["git-rebase-todo-validator", {}, "fixup 1a2b3c4 first\nbogus 2 x\n", [h("fixup"), h("bogus")]],
  [
    "git-rebase-conflict-analyzer",
    {},
    "interactive rebase in progress; onto 8f3a2c1\nUnmerged paths:\n\tboth modified:   src/pay.js\n",
    [h("src/pay.js"), h("git rebase --continue"), h("--abort")],
  ],
  [
    "git-history-cleanup-planner",
    {},
    "f3a9c01 WIP\ne2b8d00 fixup! add parser\nb9a5f7d add parser\n",
    [h("fixup"), h("add parser"), h("git rebase -i")],
  ],
  ["git-reflog-viewer", { kind: "reset" }, reflog, [h("moving to HEAD~1"), n("Fix totals")]],
  ["git-reflog-analyzer", {}, reflog, [h("reset"), h("commit"), h("9f8e7d6")]],
  [
    "git-cherry-pick-conflict-analyzer",
    {},
    "error: could not apply 9a8b7c6... Add retry\nCONFLICT (content): Merge conflict in src/pay.js\n",
    [h("content: src/pay.js"), h("git cherry-pick --continue"), h("--abort")],
  ],
  [
    "git-bisect-result-analyzer",
    {},
    `${"9".repeat(40)} is the first bad commit\ncommit ${"9".repeat(40)}\nAuthor: Dev <d@x.test>\nDate:   Mon Jan 12 10:00:00 2026 +0000\n\n    Refactor price rounding\n\n src/price.js | 4 ++--\n 1 file changed, 2 insertions(+), 2 deletions(-)`,
    [h("9999999"), h("Refactor price rounding"), h("git show 999999999999"), h("git bisect reset")],
  ],
  ["git-recovery-impact-analyzer", {}, "git reset --hard HEAD~3", [h("reflog"), h("uncommitted")]],
  [
    "git-destructive-command-warning-tool",
    {},
    "git fetch\ngit reset --hard origin/main\ngit push --force origin main\ngit clean -fdx\n",
    [h("reset --hard"), h("--force-with-lease"), h("clean -fdx")],
  ],
  [
    "git-stash-command-builder",
    { mode: "push", message: "wip login", includeUntracked: true },
    "",
    ["git stash push -m 'wip login' --include-untracked"],
  ],
  [
    "git-stash-output-parser",
    { format: "json" },
    "stash@{0}: On main: login WIP\nstash@{1}: WIP on feature/x: 1a2b3c4 fix: parser",
    [h('"branch": "main"'), h('"branch": "feature/x"'), h("login WIP"), h("1a2b3c4")],
  ],
  [
    "git-stash-comparison",
    {},
    " a.txt | 3 ++-\n b.txt | 1 +\n 2 files changed\n---\n a.txt | 5 +++--\n c.txt | 2 ++\n 2 files changed",
    [h("b.txt"), h("c.txt"), h("a.txt")],
  ],
  [
    "git-stash-conflict-analyzer",
    {},
    "Auto-merging src/app.ts\nCONFLICT (content): Merge conflict in src/app.ts\nThe stash entry is kept in case you need it again.",
    [h("src/app.ts"), h("git stash drop")],
  ],

  [
    "git-remote-url-parser",
    { format: "json" },
    "git@gitlab.com:group/sub/app.git\nssh://git@h.test:2222/o/r.git",
    [h('"host": "gitlab.com"'), h("group/sub"), h('"port": "2222"')],
  ],
  [
    "git-remote-url-validator",
    {},
    "https://github.com/o/r.git\nhttps://u:tok3n-q@github.com/o/r.git\nnot a url",
    [h("tok3n-q") && n("tok3n-q"), h("not a url")],
  ],
  [
    "git-remote-branch-comparison",
    {},
    "origin/main\norigin/old\n---\norigin/main\norigin/new",
    ["Only in list 1 (1): origin/old", "Only in list 2 (1): origin/new", "Same (1)"],
  ],

  ["git-tag-generator", { mode: "annotated", tagName: "v2.0.0", message: "Rel two" }, "", ["git tag --annotate -m 'Rel two' v2.0.0"]],
  ["git-tag-comparison", {}, "v1.0.0\nv1.2.0\n---\nv1.0.0\nv2.0.0", [h("v1.2.0"), h("v2.0.0")]],
  ["git-tag-history-viewer", { newestFirst: true }, tags, [h("v1.1.0"), h("v1.0.0"), h("Release one")]],
  [
    "git-tag-metadata-inspector",
    {},
    `object ${"a".repeat(40)}\ntype commit\ntag v1.2.0\ntagger Ada <ada@x.test> 1768471200 +0200\n\nRelease 1.2.0`,
    [h("v1.2.0"), h("commit"), h("2026-01-15"), h("Ada")],
  ],
  [
    "git-tag-version-analyzer",
    {},
    "v1.0.0\nv1.0.1\nv1.1.0-rc.1\nv1.1.0\nv2.0.0\nbuild-42",
    [
      h("Latest stable      : 2.0.0"),
      h("Latest pre-release : 1.1.0-rc.1"),
      h("1.0.0 -> 1.0.1  patch"),
      h("1.1.0 -> 2.0.0  major"),
      h("other: 1 (build-42)"),
    ],
  ],
  [
    "git-duplicate-tag-analyzer",
    {},
    `${"a".repeat(40)} refs/tags/v1.0.0\n${"a".repeat(40)} refs/tags/release-1\n${"b".repeat(40)} refs/tags/v1.1.0`,
    [h("v1.0.0"), h("release-1")],
  ],
  ["semantic-version-validator", {}, "1.2.3\n1.0.0-rc.1+build.5\n01.2.3\n1.2", [h("01.2.3"), h("rc.1"), h("build.5")]],
  [
    "git-release-notes-generator",
    { version: "1.2.0", hashes: true, skipChore: true },
    "a1b2c3d feat: dark mode\nb2c3d4e fix: ring\nc3d4e5f chore: deps",
    [h("1.2.0"), h("dark mode"), h("ring"), n("deps")],
  ],
  [
    "git-changelog-generator",
    { version: "1.2.0", date: "2026-02-03" },
    "a1b2c3d feat: dark mode\nb2c3d4e fix: ring",
    [h("## [1.2.0] - 2026-02-03"), h("### Added"), h("### Fixed"), h("dark mode")],
  ],
];

describe("A03 git history, remotes and tags", () => {
  it.each(rows)("%s", (...row) => check(row as Row));

  // semver.org §11: 1.0.0-rc.1 < 1.0.0 < 1.9.0 < 1.10.0 < 2.0.0-beta
  it("semantic-version-sorter", async () => {
    const { output } = await import("./a03-util");
    const out = await output("semantic-version-sorter", { order: "ascending" }, "1.10.0\n1.9.0\n1.0.0-rc.1\n1.0.0\n2.0.0-beta");
    expect(
      out
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => /^\d/.test(l)),
    ).toEqual(["1.0.0-rc.1", "1.0.0", "1.9.0", "1.10.0", "2.0.0-beta"]);
  });
  it("semantic-version-comparator", async () => {
    const { output } = await import("./a03-util");
    const out = await output("semantic-version-comparator", {}, "1.0.0 1.0.1\n1.0.0-rc.1 1.0.0\n1.10.0 1.9.0\n1.0.0+a 1.0.0+b");
    for (const want of [/1\.0\.0\s*<\s*1\.0\.1/, /1\.0\.0-rc\.1\s*<\s*1\.0\.0/, /1\.10\.0\s*>\s*1\.9\.0/, /1\.0\.0\+a\s*=+\s*1\.0\.0\+b/])
      expect(out).toMatch(want);
  });
  // npm range ^1.2.0 means >=1.2.0 <2.0.0-0
  it("semantic-version-range-validator", async () => {
    const { output } = await import("./a03-util");
    const out = await output("semantic-version-range-validator", { range: "^1.2.0" }, "1.2.0\n1.9.9\n2.0.0\n1.3.0-beta.1\n1.1.9");
    const no = ["2.0.0", "1.3.0-beta.1", "1.1.9"];
    for (const v of ["1.2.0", "1.9.9", ...no]) {
      const line = out.split("\n").find((l) => l.trim().endsWith(` ${v}`));
      expect(line, out).toBeDefined();
      expect(/\bno\b|not|outside|✗|fail|does not/i.test(line!), line).toBe(no.includes(v));
    }
  });
  it("git-tag-name-validator", async () => {
    const { output } = await import("./a03-util");
    const names = ["v1.2.3", "release-2026", "bad..tag", "end.lock", "sp ace", "ok/sub"];
    const valid = (t: string) => {
      try {
        execFileSync("git", ["check-ref-format", `refs/tags/${t}`]);
        return true;
      } catch {
        return false;
      }
    };
    const out = await output("git-tag-name-validator", {}, names.join("\n"));
    for (const t of names) {
      const line = out.split("\n").find((l) => l.includes(t));
      expect(line, out).toBeDefined();
      expect(/invalid|not |error|✗|bad:|reject/i.test(line!), `${t}: ${line}`).toBe(!valid(t));
    }
  });
  for (const slug of ["git-refspec-parser", "git-refspec-validator"])
    it(slug, async () => {
      const { output } = await import("./a03-util");
      const out = await output(slug, {}, "+refs/heads/*:refs/remotes/origin/*\nrefs/heads/*:refs/x/y\n:refs/heads/gone");
      expect(out, out).toContain("refs/remotes/origin/*");
      // git: a '*' must appear on both sides or on neither
      expect(out, out).toMatch(/\*/);
      // the validator rejects the one-sided pattern, the parser only splits and labels the delete
      expect(out, out).toMatch(slug.endsWith("validator") ? /INVALID refs\/heads\/\*:refs\/x\/y/ : /\(none\)\s+refs\/heads\/gone\s+delete/);
    });
});
