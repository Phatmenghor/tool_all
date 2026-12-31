/* A03: pull/merge request, CODEOWNERS, hook, LFS, submodule and cleanup tools. Numbers are hand computed; patterns follow the GitHub/GitLab docs. */
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { check, output, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const bashOk = (s: string) => expect(() => execFileSync("bash", ["-n"], { input: s }), s).not.toThrow();
const COMMITS =
  "a1b2c3d feat(api): add user search\nb2c3d4e fix(auth): refresh token check\nc3d4e5f docs: update guide\nd4e5f6a feat!: drop Node 16\ne5f6a7b chore(deps): bump vite";
const DIFF =
  'diff --git a/src/api/users.ts b/src/api/users.ts\nindex 111..222 100644\n--- a/src/api/users.ts\n+++ b/src/api/users.ts\n@@ -1,4 +1,3 @@\n import { db } from "../db";\n-export function getUser(id: string) {\n-  return db.find(id);\n+export function getUserById(id: string) {\n }\ndiff --git a/package-lock.json b/package-lock.json\nindex 111..222 100644\n--- a/package-lock.json\n+++ b/package-lock.json\n@@ -1 +1,3 @@\n-a\n+b\n+c\n+d\n';
const FILES =
  "src/api/users.ts\nsrc/api/users.test.ts\ndocs/guide.md\npackage.json\n.github/workflows/ci.yml\ndb/migrations/0042_add_locale.sql";
const OWNERS =
  "* @acme/maintainers\n/docs/ @acme/docs-team\n*.md docs@example.com\n/src/api/ @acme/api-team\n/src/api/**/*.test.ts @acme/qa\n";
const SUB = '[submodule "shared"]\n\tpath = libs/shared\n\turl = https://github.com/acme/shared.git\n\tbranch = main\n';
const oid = "4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393";
const POINTER = `version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize 12345\n`;
const WT = `worktree /h/app\nHEAD ${"1".repeat(40)}\nbranch refs/heads/main\n\nworktree /h/hot\nHEAD ${"2".repeat(40)}\nbranch refs/heads/hotfix\nlocked usb drive\n\nworktree /h/old\nHEAD ${"3".repeat(40)}\ndetached\nprunable gitdir file points to non-existent location\n`;
const COUNT =
  "count: 1422\nsize: 5.20 MiB\nin-pack: 31870\npacks: 14\nsize-pack: 412.50 MiB\nprune-packable: 3\ngarbage: 2\nsize-garbage: 1.10 MiB";

const rows: Row[] = [
  [
    "pull-request-title-generator",
    { type: "feat", scope: "api", breaking: false, max: 72 },
    "Added search endpoint for users",
    ["feat(api): add search endpoint for users"],
  ],
  [
    "merge-request-title-generator",
    { type: "fix", ticket: "", draft: true, max: 72 },
    "Fixed login loop",
    [h("Draft:"), h("fix: fix login loop")],
  ],
  [
    "pull-request-description-generator",
    { why: "users asked", test: "npm test", issue: "12" },
    "Add search endpoint\nIndex the users table",
    [h("Add search endpoint"), h("users asked"), h("npm test"), h("#12")],
  ],
  [
    "merge-request-description-generator",
    { why: "users asked", test: "npm test", issue: "12" },
    "Add search endpoint\nIndex the users table",
    [h("Index the users table"), h("users asked"), h("#12")],
  ],
  ["pull-request-summary-generator", {}, COMMITS, [h("add user search"), h("drop Node 16"), h("refresh token check")]],
  ["merge-request-summary-generator", {}, COMMITS, [h("add user search"), h("drop Node 16"), h("bump vite")]],
  [
    "pull-request-diff-analyzer",
    {},
    DIFF,
    ["2 files changed, 4 insertions(+), 3 deletions(-)", h("modified +   1 -   2  src/api/users.ts")],
  ],
  ["pull-request-changed-files-analyzer", { depth: 1 }, FILES, [h("6"), h("db/migrations/0042_add_locale.sql"), h(".github")]],
  // lock file ignored: only users.ts remains, 1 added and 2 removed
  ["pull-request-size-analyzer", { ignoreLocks: true }, DIFF, ["Size: XS  (3 changed lines in 1 files)"]],
  ["pull-request-breaking-change-detector", {}, DIFF, [h("getUser")]],
  [
    "pull-request-risk-assessment-tool",
    {},
    `${DIFF}diff --git a/db/migrations/1.sql b/db/migrations/1.sql\n--- a/db/migrations/1.sql\n+++ b/db/migrations/1.sql\n@@ -0,0 +1 @@\n+DROP TABLE users;\n`,
    [h("migration")],
  ],
  [
    "pull-request-template-generator",
    { sections: "summary, testing", kind: "bugfix" },
    "",
    ["## Summary", "## How was this tested?", h("Added a test that fails without the fix")],
  ],
  [
    "merge-request-template-generator",
    { sections: "summary, testing", kind: "bugfix", labels: "bug" },
    "",
    ["## Summary", '/label ~"bug"'],
  ],
  ["pull-request-checklist-generator", { kind: "feature", security: true }, "", [h("- [ ] "), h("Tests"), h("secret")]],
  [
    "merge-request-checklist-generator",
    { kind: "release", security: true },
    "",
    ["- [ ] Version and changelog bumped", "- [ ] Rollback plan written"],
  ],
  ["pull-request-review-checklist-generator", { focus: "design, tests" }, "", ["### Design", "### Tests", n("### Security")]],
  [
    "pull-request-review-comment-generator",
    { kind: "nit", observation: "Typo in name", why: "It confuses readers" },
    "",
    [h("nit"), h("Typo in name"), h("It confuses readers")],
  ],
  [
    "pull-request-approval-rule-generator",
    { platform: "github", repo: "o/r", branch: "main", approvals: 2, codeOwners: true, dismissStale: true, checks: "ci" },
    "",
    [
      h("repos/o/r/branches/main/protection"),
      h('"required_approving_review_count": 2'),
      h('"require_code_owner_reviews": true'),
      h('"dismiss_stale_reviews": true'),
      h('"ci"'),
    ],
  ],
  [
    "merge-request-approval-configuration-generator",
    { project: "g%2Fp", approvals: 2, owners: "@be", preventAuthor: true },
    "",
    [h("projects/g%2Fp/"), h("approvals_required"), h("merge_requests_author_approval")],
  ],
  ["pull-request-merge-strategy-selector", { history: "linear", commits: "messy", shared: false }, "", [h("Squash")]],
  [
    "git-merge-strategy-selector",
    { situation: "feature-into-main", history: "linear", shared: true, target: "main", source: "feature/login" },
    "",
    [h("git switch main"), h("feature/login")],
  ],

  ["codeowners-generator", {}, "/src/api/ @acme/api-team\n*.md docs@example.com", ["/src/api/ @acme/api-team", h("*.md docs@example.com")]],
  ["codeowners-validator", { platform: "github" }, "!*.log @a\n/x/ owner-without-at\n[ab].js @a", [h("line 1"), h("line 2"), h("line 3")]],
  [
    "contribution-guide-generator",
    { project: "Zeta", main: "trunk", test: "make check", commits: "conventional", security: "sec@x.test" },
    "",
    [h("Zeta"), h("trunk"), h("make check"), h("Conventional Commits"), h("sec@x.test")],
  ],
  [
    "issue-template-generator",
    { kind: "bug", platform: "github", title: "[Bug] ", labels: "bug" },
    "",
    [h("name:"), h("[Bug]"), h("labels"), h("Steps to reproduce")],
  ],
  [
    "bug-report-template-generator",
    { platform: "github", labels: "bug" },
    "",
    ["name: Bug report", h("Steps to reproduce"), h("what you expected")],
  ],
  ["feature-request-template-generator", { platform: "gitlab", labels: "enhancement" }, "", ['/label ~"enhancement"']],
  ["git-workflow-best-practices-checker", {}, "* master\n  temp\n  feat/login", [h("temp")]],
  [
    "git-line-ending-analyzer",
    {},
    "i/crlf  w/crlf  attr/                   \tdocs/readme.txt\ni/mixed w/crlf  attr/text=auto          \tlegacy/old.bat\ni/lf    w/lf    attr/text=auto eol=lf   \tsrc/app.js",
    [h("docs/readme.txt"), h("legacy/old.bat"), h("git add --renormalize")],
  ],
  [
    "git-ssh-config-validator",
    {},
    "Host *\n    StrictHostKeyChecking no\nHost a\n    AddKeysToAgnet yes\nHost a\n    Port 22",
    [h("StrictHostKeyChecking"), h("AddKeysToAgnet"), h("Host a is defined again (first on line 3)")],
  ],
  [
    "git-ssh-known-hosts-inspector",
    {},
    "github.com,140.82.112.3 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n|1|c2FsdA==|aGFzaA== ssh-rsa AAAAB3NzaC1yc2E=",
    [h("github.com"), h("SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU"), h("hashed")],
  ],
  [
    "git-credential-helper-inspector",
    {},
    "file:/etc/gitconfig\tcredential.helper=manager\nfile:/home/d/.gitconfig\tcredential.helper=store",
    [h("store"), h("plain")],
  ],
  [
    "git-authentication-troubleshooting-tool",
    {},
    "git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.",
    ["SSH key not accepted", h("ssh -vT git@"), h("ssh-add -l")],
  ],

  ["git-hook-validator", { hook: "pre-commit" }, "npm test\n", [h("Result: NOT OK"), h("no shebang")]],
  [
    "git-hook-script-analyzer",
    { hook: "pre-push" },
    "#!/bin/sh\nwhile read -r a b c d; do\n  echo $c\ndone\nrm -rf $TMP\nexit 0",
    [h("rm -rf"), h("pre-push")],
  ],
  [
    "git-hook-troubleshooting-tool",
    { os: "linux" },
    "hint: The '.git/hooks/pre-commit' hook was ignored because it's not set as executable.",
    [h("The hook is not executable"), h("chmod +x .git/hooks/<hook>")],
  ],

  ["git-lfs-pointer-file-viewer", {}, POINTER, [h(oid), h("12345"), h("sha256")]],
  ["git-lfs-pointer-file-validator", {}, POINTER, ["VALID: the text follows the Git LFS pointer file spec v1."]],
  // 52428800 = 50 MiB, 8388608 = 8 MiB, 3145728 = 3 MiB, 2048 bytes is below the 1 MiB threshold
  [
    "git-lfs-file-size-analyzer",
    { thresholdMb: 1, top: 10 },
    `100644 blob ${"1".repeat(40)}  52428800\tassets/hero.psd\n100644 blob ${"2".repeat(40)}    2048\tsrc/app.ts\n100644 blob ${"3".repeat(40)}  8388608\tassets/intro.mp4`,
    [h("assets/hero.psd"), h("assets/intro.mp4"), h("git lfs track '*.psd'"), n("*.ts")],
  ],
  // 200 files x 25 MB x 6 versions = 30000 MB = 29.30 GB
  [
    "git-lfs-storage-usage-calculator",
    { files: 200, sizeMb: 25, versions: 6, years: 3, quotaGb: 10 },
    "",
    ["Per year of new versions: 23.3 GiB", "year 1: 27.9 GiB", "After 3 years: 74.5 GiB"],
  ],
  // (10 devs x 20 + 600 CI x (1-0.8)) = 320 x 1.5 GB = 480 GB
  [
    "git-lfs-bandwidth-calculator",
    { devs: 10, fetchesPerDev: 20, ciRuns: 600, cacheHit: 80, checkoutGb: 1.5, quotaGb: 10 },
    "",
    [h("480")],
  ],
  [
    "git-lfs-migration-planner",
    { patterns: "*.psd, *.zip", scope: "history", people: 5 },
    "",
    ["git lfs migrate info --everything --include='*.psd,*.zip'", h("git clone --mirror"), h("force push")],
  ],
  [
    "git-lfs-configuration-analyzer",
    {},
    "*.psd filter=lfs diff=lfs merge=lfs -text\n*.zip filter=lfs\n[lfs]\n\turl = https://u:s3cretpass@h.test/r\n",
    [h("*.zip"), n("s3cretpass")],
  ],
  [
    "git-lfs-troubleshooting-tool",
    {},
    "Error downloading object: a.psd (4d7a214): Smudge error: [404] Object does not exist on the server",
    [h("git lfs push")],
  ],
  [
    "git-submodule-status-analyzer",
    {},
    ` ${"1".repeat(40)} libs/a (v1)\n-${"2".repeat(40)} libs/b\n+${"3".repeat(40)} libs/c (heads/main)\nU${"4".repeat(40)} libs/d`,
    [h("not initialised") && h("libs/b"), h("git submodule update --init"), h("libs/c"), h("libs/d"), h("onflict")],
  ],
  [
    "gitmodules-file-generator",
    {},
    "shared libs/shared https://github.com/acme/shared.git main",
    [h('[submodule "shared"]'), h("path = libs/shared"), h("url = https://github.com/acme/shared.git"), h("branch = main")],
  ],
  ["gitmodules-file-validator", {}, `${SUB}[submodule "x"]\n\tpath = libs/shared\n`, [h("url"), h("libs/shared")]],
  [
    "git-submodule-dependency-visualizer",
    {},
    `${SUB}## libs/shared\n[submodule "icons"]\n\tpath = icons\n\turl = https://github.com/acme/icons.git`,
    [h("libs/shared"), h("icons")],
  ],
  ["git-worktree-configuration-analyzer", {}, WT, [h("/h/hot"), h("usb drive"), h("git worktree prune")]],

  [
    "git-credential-rotation-checklist-generator",
    { kind: "aws", pushed: true },
    "",
    [h("aws iam create-access-key"), h("CloudTrail"), h("it was pushed")],
  ],
  [
    "git-untracked-file-cleanup-planner",
    { confirm: false },
    "?? node_modules/\n?? notes.txt\n M src/app.ts\n?? debug.log",
    [h("notes.txt"), h("git clean -n"), n("src/app.ts")],
  ],
  [
    "git-ignored-file-cleanup-planner",
    { confirm: false },
    "!! node_modules/\n!! .env\n M src/a.ts",
    [h("node_modules/"), h(".env"), h("git clean -ndX") && h("-X"), n("src/a.ts")],
  ],
  [
    "git-stale-branch-cleanup-planner",
    { days: 90, protect: "main", base: "main", confirm: true },
    "main 2026-01-14\nold/x 2000-06-01\nnew/y 2099-01-10\ngone/z 2099-03-02 [gone]",
    [h("old/x"), h("gone/z"), n("new/y"), h("git branch")],
  ],
  [
    "git-large-file-cleanup-planner",
    { minMb: 5, method: "filter-repo", confirm: true },
    `blob ${"a".repeat(40)} 187400000 assets/video.mp4\nblob ${"b".repeat(40)} 1200 README.md`,
    [h("assets/video.mp4"), h("git filter-repo"), n("README.md")],
  ],
  [
    "git-old-tag-cleanup-planner",
    { days: 365, keep: "^v?[0-9]+\\.[0-9]+\\.[0-9]+$", remote: "origin", confirm: true },
    "v1.0.0 2000-01-10\nrc-1 2000-02-01\nbuild-9 2099-05-05",
    [h("git tag -d rc-1") && h("rc-1"), n("build-9"), h("git push")],
  ],
  ["git-unused-worktree-cleanup-generator", { confirm: true }, WT, [h("git worktree prune"), n("git worktree remove /h/app")]],
  ["git-object-storage-analyzer", {}, COUNT, [h("31870"), h("412.5"), h("14")]],
  [
    "git-packfile-inspector",
    { top: 10 },
    `${"a".repeat(40)} commit 245 160 12\n${"b".repeat(40)} blob 187400000 90112345 172\n${"c".repeat(40)} blob 4000 310 90112615 1 ${"b".repeat(40)}`,
    [h("bbbbbbb"), h("deltified: 1 (33%)"), h("longest chain: 1")],
  ],
  ["git-cleanup-impact-analyzer", {}, "git clean -fdx", [h("ignored"), h("-n")]],
  [
    "git-repository-performance-analyzer",
    { symptom: "status-slow", files: 50000, os: "linux" },
    "",
    [h("git config core.untrackedCache true"), h("core.fsmonitor")],
  ],
  [
    "git-command-validator",
    { shell: "bash" },
    "git commit -m 'ok'\ngit push --force origin main\ngit statuss",
    [h("--force"), h("statuss")],
  ],
];

describe("A03 git collaboration, LFS and cleanup", () => {
  it.each(rows)("%s", (...row) => check(row as Row));

  // GitHub docs: the last matching pattern wins; docs/* does not match nested files
  it("codeowners-pattern-tester", async () => {
    const out = await output("codeowners-pattern-tester", { paths: "src/api/users.ts\nsrc/api/v1/a.test.ts\ndocs/a.md\nlib/x.c" }, OWNERS);
    for (const [path, owner] of [
      ["src/api/users.ts", "@acme/api-team"],
      ["src/api/v1/a.test.ts", "@acme/qa"],
      ["docs/a.md", "docs@example.com"],
      ["lib/x.c", "@acme/maintainers"],
    ]) {
      const line = out.split("\n").find((l) => l.startsWith(path));
      expect(line, out).toContain(owner);
    }
  });
  // gitattributes: a pattern without a slash matches at any depth, `**` crosses directories
  it("git-lfs-tracking-pattern-tester", async () => {
    const out = await output(
      "git-lfs-tracking-pattern-tester",
      { paths: "a/b/hero.psd\ndocs/img/x/y.png\nsrc/main.ts" },
      "*.psd filter=lfs diff=lfs merge=lfs -text\ndocs/img/** filter=lfs diff=lfs merge=lfs -text",
    );
    const line = (p: string) => out.split("\n").find((l) => l.includes(p))!;
    expect(line("a/b/hero.psd"), out).toContain("*.psd");
    expect(line("docs/img/x/y.png"), out).toContain("docs/img/**");
    expect(line("src/main.ts"), out).toMatch(/^plain /);
    expect(line("src/main.ts"), out).not.toContain("*.psd");
  });
  it("git-diagnostic-script-generator", async () => {
    const out = await output("git-diagnostic-script-generator", { shell: "bash", problem: "network", host: "h.test" }, "");
    bashOk(out);
    for (const s of ["git --version", "h.test", "git remote -v"]) expect(out).toContain(s);
  });
  it("git-repository-cleanup-planner", async () => {
    const out = await output("git-repository-cleanup-planner", { shell: "bash" }, "");
    bashOk(out);
    expect(out).toContain("git gc");
    expect(out).toContain("git bundle create before-prune.bundle --all");
    // without the confirmation option the history-destroying command must not be printed
    expect(out).not.toMatch(/^git (reflog expire|gc .*--prune=now)/m);
  });
  it("git-troubleshooting-report-generator", async () => {
    const out = await output(
      "git-troubleshooting-report-generator",
      { title: "push fails", command: "git push origin main" },
      "fatal: unable to access 'https://m:ghp_abcdefghijklmnop1234567890abcdef@github.com/a/b.git/': The requested URL returned error: 403",
    );
    expect(out).toContain("push fails");
    expect(out).toContain("403");
    expect(out).not.toContain("ghp_abcdefghijklmnop1234567890abcdef");
  });
});
