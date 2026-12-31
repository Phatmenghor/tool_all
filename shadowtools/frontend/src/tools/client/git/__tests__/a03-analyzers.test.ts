/* A03: analyzers. Each input is built so the right answer can be counted by hand; object ids are recomputed with node's sha. */
import { createHash } from "node:crypto";
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const oid = (algo: string, body: string) =>
  createHash(algo)
    .update(`blob ${Buffer.byteLength(body)}\0${body}`)
    .digest("hex");
const c = (sha: string, who: string, date: string, subject: string, files: string[] = []) =>
  [`${sha.repeat(40)}\t${who}\t${who.toLowerCase()}@x.test\t${date}\t${subject}`, ...files, ""].join("\n");
const LOG = [
  c("d", "Ada", "2026-02-02T13:00:00+00:00", "wip"),
  c("c", "Ada", "2026-02-02T12:00:00+00:00", "docs: notes", ["7\t0\td.md"]),
  c("b", "Grace", "2026-01-06T11:00:00+00:00", "fix: crash in parser", ["3\t1\ta.ts"]),
  c("a", "Ada", "2026-01-05T10:00:00+00:00", "feat: start", ["10\t0\ta.ts", "5\t5\tb.ts"]),
].join("\n");
const TREE = "README.md\ndocs/a.md\nsrc/x.ts\nsrc/api/y.ts\nsrc/api/z.ts";
const COUNT =
  "count: 214\nsize: 868.00 KiB\nin-pack: 15230\npacks: 3\nsize-pack: 42.50 MiB\nprune-packable: 12\ngarbage: 0\nsize-garbage: 0 bytes";
// m merges a2 (main) and b2 (feature), both built on a1
const GRAPH =
  "cccc3333|aaaa2222 bbbb2222|HEAD -> main|Merge feature\naaaa2222|aaaa1111||Main work\nbbbb2222|aaaa1111|feature|Side work\naaaa1111|||Start";
const BRANCHES =
  "* main                 3c6ef36 [origin/main] docs\n  feature/login        daa66d1 [origin/feature/login: ahead 2, behind 1] feat: login\n  old/exp       78dde6c [origin/old/exp: gone] try";

const rows: Row[] = [
  [
    "git-repository-inspector",
    {},
    "## main...origin/main [ahead 2, behind 1]\n M src/a.ts\nM  src/b.ts\n?? notes.txt",
    ["Branch: main  upstream: origin/main", "Ahead 2, behind 1", "Staged 1, unstaged 1, untracked 1, conflicted 0"],
  ],
  ["git-repository-structure-analyzer", { levels: 2 }, TREE, [h("src/api"), h("docs")]],
  ["git-repository-statistics-analyzer", { top: 10 }, TREE, [h("5"), h(".ts"), h(".md")]],
  ["git-repository-size-analyzer", {}, COUNT, [h("42.5"), h("15230")]],
  [
    "git-repository-health-analyzer",
    {},
    `${COUNT}\ndangling blob ${"a".repeat(40)}\nmissing tree ${"b".repeat(40)}`,
    [h("missing"), h("dangling")],
  ],
  [
    "git-repository-history-analyzer",
    {},
    LOG,
    [h("Commits 4, merges 0"), h("Authors: 2"), h("aaaaaaa 20 lines"), h("First 2026-01-05, last 2026-02-02")],
  ],
  ["git-repository-comparison", {}, "a.txt\nb.txt\nsrc/x.ts\n---\na.txt\nsrc/x.ts\nsrc/y.ts", [h("b.txt"), h("src/y.ts")]],
  ["git-repository-file-inventory", { format: "csv" }, TREE, [h("src/api/y.ts"), h("ts")]],
  ["git-repository-object-inspector", { mode: "hash-blob", algorithm: "sha1" }, "hello\n", [h(oid("sha1", "hello\n"))]],
  ["git-repository-object-inspector", { mode: "hash-blob", algorithm: "sha256" }, "abc\n", [h(oid("sha256", "abc\n"))]],

  [
    "git-branch-name-validator",
    { strict: false },
    "feature/ok\nbad..name\n-lead\nx.lock\nhas space\nok@{x",
    [h("feature/ok"), h("bad..name"), h("x.lock")],
  ],
  ["git-branch-naming-convention-generator", { types: "feat,bug", ticket: true, max: 40 }, "", [h("feat"), h("bug"), h("40")]],
  [
    "git-branch-comparison",
    {},
    "* main\n  feature/a\n  feature/b\n---\n* main\n  feature/b\n  feature/c",
    [h("feature/a"), h("feature/c")],
  ],
  [
    "git-branch-difference-analyzer",
    {},
    "A\tsrc/new.ts\nM\tsrc/app.ts\nD\told.txt\nR100\ta.txt\tb.txt",
    ["4 files: 1 added, 1 modified, 1 deleted, 1 renamed", "(root)     2", "src        2"],
  ],
  ["git-branch-divergence-analyzer", {}, BRANCHES, [h("feature/login  diverged"), h("2      1"), h("old/exp"), h("upstream gone")]],
  ["git-branch-dependency-analyzer", {}, GRAPH, [h("feature"), h("main")]],
  [
    "git-branch-history-visualizer",
    {},
    GRAPH,
    [h("main     4                  2"), h("feature  2                  0"), h("main Merge feature")],
  ],
  ["git-branch-graph-visualizer", { format: "svg" }, GRAPH, [h("<svg"), h("Side work"), h("</svg>")]],
  ["git-branch-cleanup-planner", { base: "main", confirm: false }, BRANCHES, [h("old/exp"), h("git branch"), n("delete feature/login")]],
  [
    "git-stale-branch-detector",
    { days: 90 },
    "feature/old|2025-06-01T10:00:00+00:00|Ada|||x\nmain|2099-01-14T08:00:00+00:00|Ada|||y",
    [h("feature/old")],
  ],
  [
    "git-merged-branch-detector",
    { base: "main", remote: "origin" },
    "  done-one\n* main\n  done-two",
    ["git branch --delete done-one done-two", h("Merged into main: 2")],
  ],
  [
    "git-unmerged-branch-detector",
    { base: "main", remote: "origin" },
    "  open-one\n  open-two",
    [h("open-one"), h("open-two"), h("git log")],
  ],

  ["git-commit-message-validator", { subjectMax: 50, bodyMax: 72 }, "Add range support\nsecond line with no blank line", [h("blank")]],
  [
    "git-commit-message-formatter",
    { wrap: 40, stripComments: true },
    "add feature  \nbody text that is long enough to be wrapped at forty columns for sure yes\n# comment",
    ["add feature", "body text that is long enough to be", n("# comment")],
  ],
  [
    "git-commit-message-parser",
    { format: "json" },
    "Add range\n\nBody here.\n\nCloses: #12\nCo-authored-by: Ada <ada@x.test>",
    [h('"subject": "Add range"'), h("Body here."), h('"Closes"'), h('"#12"'), h("Co-authored-by")],
  ],
  [
    "conventional-commit-validator",
    { types: "feat,fix", maxHeader: 72 },
    "feat(api): add export\n---\nfixed: stuff",
    [h("fixed"), h("type")],
  ],
  [
    "conventional-commit-parser",
    { format: "json" },
    "feat(api)!: drop v1\n\nBody\n\nBREAKING CHANGE: v1 removed\nCloses #3",
    [h('"type": "feat"'), h('"scope": "api"'), h('"breaking": true'), h("v1 removed")],
  ],
  ["git-commit-type-selector", {}, "fix crash when the cart is empty", [h("fix")]],
  ["git-commit-scope-generator", {}, "src/api/client.ts\nsrc/api/types.ts\ntests/api/client.test.ts", [h("api")]],
  ["git-commit-subject-analyzer", {}, "Add range support to the parser\nfixed stuff.\nwip", [h("wip"), h("31"), h("imperative")]],
  [
    "git-commit-description-generator",
    { verb: "add", object: "export button", reason: "users need csv" },
    "",
    [h("Add export button   (17 chars)"), h("users need csv")],
  ],
  ["git-commit-hash-validator", {}, "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d\n1a2b3c4\nHEAD~1\nzzz", [h("zzz"), h("full"), h("abbrev")]],
  // the first two share 7 hex digits, so 8 are needed to tell them apart
  [
    "git-commit-hash-shortener",
    { min: 7 },
    "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d\n1a2b3c4aaaaaa08192a3b4c5d6e7f8091a2b3c4d\nffffffffffffffffffffffffffffffffffffffff",
    [h("1a2b3c4d"), h("1a2b3c4a"), h("fffffff")],
  ],
  [
    "git-commit-metadata-inspector",
    {},
    `tree ${"b".repeat(40)}\nparent ${"c".repeat(40)}\nauthor Ada <ada@x.test> 1768471200 +0200\ncommitter Grace <g@x.test> 1768474800 +0000\n\nfeat: add export`,
    [h("2026-01-15 12:00 (UTC+02:00)"), h("2026-01-15 11:00 (UTC+00:00)"), h("Grace"), h("parents            : cccccccccccc")],
  ],
  ["git-commit-statistics-analyzer", {}, LOG, [h("4"), h("25"), h("6")]],
  ["git-commit-history-viewer", { author: "Grace" }, LOG, [h("crash in parser"), n("docs: notes")]],
  [
    "git-commit-comparison",
    {},
    "aaaaaaa feat: one\nbbbbbbb fix: two\n---\nbbbbbbb fix: two\nccccccc docs: three",
    [h("feat: one"), h("docs: three")],
  ],
  ["git-commit-range-analyzer", { top: 5 }, LOG, ["4 commits by 2 authors, +25 -6 lines", h("aaaaaaa +15/-5 feat: start")]],
  ["git-commit-contribution-analyzer", {}, LOG, [h("Ada"), h("75"), h("Grace"), h("25")]],
  ["git-commit-frequency-analyzer", { by: "month" }, LOG, [h("2026-01"), h("2026-02")]],
  ["git-commit-activity-heatmap", {}, LOG, ["Mon            # ##", "Tue             #", h("Busiest hour: 10:00")]],
  ["git-commit-quality-checker", {}, LOG, [h("wip"), h("dddddd")]],
  ["git-commit-history-visualizer", { limit: 50 }, GRAPH, [h("Merge feature"), h("*")]],
  ["git-commit-dag-visualizer", { format: "mermaid", limit: 60 }, GRAPH, [h("flowchart BT"), h("ccccccc".slice(0, 4)), h("-->")]],
  [
    "conventional-changelog-generator",
    { version: "2.0.0" },
    "feat(api)!: drop v1\nfeat(ui): dark mode\nfix(ui): focus ring\nchore: deps\nupdated readme",
    [h("## 2.0.0"), h("**api:** drop v1"), h("Suggested bump: major"), h("dark mode"), h("focus ring")],
  ],
  [
    "git-branching-strategy-visualizer",
    {},
    "main\ndevelop from main\nfeature/login from develop\nrelease/1.0 from develop",
    [h("develop"), h("feature/login"), h("release/1.0")],
  ],
  [
    "git-repository-cleanup-analyzer",
    {},
    "count: 1422\nsize: 5.20 MiB\nin-pack: 31870\npacks: 14\nsize-pack: 412.50 MiB\nprune-packable: 3\ngarbage: 2\nsize-garbage: 1.10 MiB",
    [h("14"), h("git gc")],
  ],
  [
    "git-repository-size-optimization-advisor",
    {},
    "count: 1422\nsize: 5.20 MiB\nin-pack: 31870\npacks: 14\nsize-pack: 412.50 MiB\nprune-packable: 3\ngarbage: 2\nsize-garbage: 1.10 MiB",
    [h("412"), h("git gc")],
  ],
];

describe("A03 git analyzers", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
