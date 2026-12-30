/* A03: statistics tools. A four-commit log (git log --numstat) whose totals are added up by hand. */
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { GIT_ENGINES } from "..";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const c = (sha: string, who: string, date: string, subject: string, files: string[] = []) =>
  [`${sha.repeat(40)}\t${who}\t${who.toLowerCase()}@x.test\t${date}\t${subject}`, ...files, ""].join("\n");
// Totals: 4 commits; +25 -6. Ada: 3 commits +22 -5. Grace: 1 commit +3 -1. a.ts: 2 changes +13 -1. January +18 -6, February +7 -0.
const LOG = [
  c("d", "Ada", "2026-02-02T13:00:00+00:00", "Merge branch x"),
  c("c", "Ada", "2026-02-02T12:00:00+00:00", "docs: notes", ["7\t0\td.md"]),
  c("b", "Grace", "2026-01-06T11:00:00+00:00", "fix crash in parser", ["3\t1\ta.ts"]),
  c("a", "Ada", "2026-01-05T10:00:00+00:00", "feat: start", ["10\t0\ta.ts", "5\t5\tb.ts"]),
].join("\n");
const prs = JSON.stringify([
  {
    number: 1,
    author: { login: "ada" },
    createdAt: "2026-01-01T00:00:00Z",
    mergedAt: "2026-01-01T10:00:00Z",
    closedAt: "2026-01-01T10:00:00Z",
    additions: 100,
    deletions: 20,
    reviews: [],
  },
  {
    number: 2,
    author: { login: "bob" },
    createdAt: "2026-01-02T00:00:00Z",
    mergedAt: "2026-01-03T06:00:00Z",
    closedAt: "2026-01-03T06:00:00Z",
    additions: 10,
    deletions: 0,
    reviews: [],
  },
  {
    number: 3,
    author: { login: "ada" },
    createdAt: "2026-01-04T00:00:00Z",
    mergedAt: null,
    closedAt: null,
    additions: 1,
    deletions: 1,
    reviews: [],
  },
]);
const mrs = JSON.stringify([
  {
    iid: 1,
    state: "merged",
    author: { username: "ada" },
    created_at: "2026-01-01T00:00:00Z",
    merged_at: "2026-01-01T10:00:00Z",
    closed_at: null,
    changes_count: "12",
  },
  {
    iid: 2,
    state: "merged",
    author: { username: "bob" },
    created_at: "2026-01-02T00:00:00Z",
    merged_at: "2026-01-03T06:00:00Z",
    closed_at: null,
    changes_count: "3",
  },
  {
    iid: 3,
    state: "opened",
    author: { username: "ada" },
    created_at: "2026-01-04T00:00:00Z",
    merged_at: null,
    closed_at: null,
    changes_count: "1",
  },
]);
const blame = [
  "aaaaaaaa (Ada   2025-12-01 09:00:00 +0000 1) one",
  "bbbbbbbb (Grace 2026-01-05 08:30:00 +0000 2) two",
  "bbbbbbbb (Grace 2026-01-05 08:30:00 +0000 3) three",
  "bbbbbbbb (Grace 2026-01-05 08:30:00 +0000 4) four",
].join("\n");

const rows: Row[] = [
  ["git-log-viewer", { files: true, limit: 100 }, LOG, [h("feat: start"), h("fix crash in parser"), h("a.ts"), h("Grace")]],
  ["git-log-parser", { format: "json" }, LOG, [h('"feat: start"'), h('"added": 10'), h('"deleted": 5'), h('"grace@x.test"')]],
  [
    "git-log-formatter",
    { preset: "template", template: "{short}|{author}|{subject}" },
    LOG,
    ["bbbbbbb|Grace|fix crash in parser", "aaaaaaa|Ada|feat: start"],
  ],
  ["git-log-filter", { author: "Grace" }, LOG, [h("fix crash in parser"), n("feat: start"), n("docs: notes")]],
  ["git-log-search-tool", { query: "crash", where: "subject" }, LOG, [h("fix crash in parser"), n("docs: notes")]],
  ["git-log-statistics-analyzer", {}, LOG, ["Commits 4, authors 2, +25 -6, average 7.8 lines per commit", h("Mon   3 "), h("Tue   1 ")]],
  ["git-shortlog-analyzer", {}, "    42\tAda <a@x.test>\n    17\tGrace <g@x.test>\n     1\tLin <l@x.test>", [h("60"), h("70"), h("Ada")]],
  ["git-contributor-statistics-generator", { format: "csv", byEmail: true }, LOG, [h("Ada"), h("3"), h("22"), h("Grace")]],
  ["git-author-statistics-analyzer", { author: "Ada" }, LOG, [h("3"), h("22"), h("5")]],
  [
    "git-commit-count-calculator",
    { by: "author" },
    LOG,
    ["4 commits", h("Ada <ada@x.test>                      3 "), h("Grace <grace@x.test>                  1 ")],
  ],
  ["git-commit-frequency-calculator", {}, LOG, [h("4")]],
  ["git-commit-timeline-generator", { format: "text", perMonth: 5 }, LOG, [h("2026-01"), h("2026-02"), h("docs: notes")]],
  ["git-contribution-heatmap-generator", {}, LOG, [h("2026"), h("Mon"), h("Tue")]],
  ["git-file-change-frequency-analyzer", { top: 15 }, LOG, [h("a.ts"), h("b.ts"), h("d.md")]],
  ["git-code-churn-analyzer", { top: 10 }, LOG, [h("a.ts"), h("14")]],
  ["git-lines-added-calculator", { by: "author" }, LOG, [h("22"), h("25")]],
  ["git-lines-deleted-calculator", { by: "month" }, LOG, [h("2026-01"), h("6")]],
  [
    "git-file-ownership-analyzer",
    { top: 15 },
    LOG,
    [h("a.ts  Ada <ada@x.test>  50%    2"), h("b.ts  Ada <ada@x.test>  100%   1        single author")],
  ],
  ["git-blame-output-viewer", {}, blame, [h("Ada"), h("Grace"), h("three")]],
  ["git-blame-statistics-analyzer", {}, blame, [h("Grace"), h("75"), h("25")]],
  ["git-repository-growth-analyzer", {}, LOG, [h("2026-01"), h("2026-02"), h("12"), h("19")]],
  [
    "git-large-file-analyzer",
    { thresholdKb: 1024, top: 10 },
    "100644 blob 3c6ef36200013c6e0bd794ee85655c7a4fa9d65e 5242880\tdata/dump.sql\n100644 blob daa66d130001daa591c35f6548180ab7777ec18d    2048\tsrc/m.ts",
    [h("data/dump.sql"), h("5.00 MiB  100.0%  data/dump.sql"), h("git lfs track")],
  ],
  [
    "git-branch-activity-analyzer",
    {},
    "feature/old|2025-06-01T10:00:00+00:00|Ada|origin/feature/old|[gone]|x\nmain|2026-01-14T08:00:00+00:00|Ada|origin/main||y",
    [h("feature/old"), h("gone"), h("main")],
  ],
  // stable tags 2025-12-01, 2025-12-11, 2025-12-31: gaps of 10 and 20 days, mean 15
  [
    "git-release-frequency-analyzer",
    { stableOnly: true },
    "v1.0.0|2025-12-01T00:00:00+00:00|tag|a\nv1.0.1|2025-12-11T00:00:00+00:00|tag|b\nv1.1.0-rc.1|2025-12-20T00:00:00+00:00|tag|c\nv1.1.0|2025-12-31T00:00:00+00:00|tag|d",
    [h("15"), h("v1.1.0"), h("3")],
  ],
  // lead times 30 h, 6 h, 144 h: median 30 h, mean 60 h
  [
    "git-lead-time-calculator",
    {},
    "PR-1,2026-01-02T00:00:00Z,2026-01-03T06:00:00Z\nPR-2,2026-01-05T10:00:00Z,2026-01-05T16:00:00Z\nPR-3,2026-01-08T00:00:00Z,2026-01-14T00:00:00Z",
    ["Mean 2d 12h   median 1d 6h   90th percentile 5d 1h   max 6d 0h", h("PR-3         6d 0h")],
  ],
  // merged after 10 h and 30 h: median 20 h
  [
    "git-pull-request-metrics-calculator",
    {},
    prs,
    [h("merged 2  closed unmerged 0  open 1"), h("median 20h 0m"), h("median 10, largest 120"), "2 ada", "1 bob"],
  ],
  [
    "git-merge-request-metrics-calculator",
    {},
    mrs,
    [h("merged 2  closed unmerged 0  open 1"), h("median 20h 0m"), h("median 3, largest 12"), "2 ada", "1 bob"],
  ],
  ["git-development-activity-report-generator", { title: "Rep-Q" }, LOG, [h("Rep-Q"), h("Ada"), h("25")]],
  [
    "git-repository-statistics-report-generator",
    {},
    `count: 214\nsize: 868.00 KiB\nin-pack: 15230\npacks: 3\nsize-pack: 42.50 MiB\nprune-packable: 12\ngarbage: 0\nsize-garbage: 0 bytes\n---\n${LOG}`,
    [h("Packed objects: 15230 in 3 pack(s) (42.5 MiB)"), "- Ada: 3 commits", "- Lines: +25 / -6"],
  ],
  ["git-log-to-json-converter", { files: true }, LOG, [h('"subject": "feat: start"'), h('"path": "b.ts"')]],
  [
    "git-log-to-csv-converter",
    {},
    LOG,
    ["hash,author,email,date,subject,files,added,deleted,merge", h(",Grace,grace@x.test,2026-01-06,fix crash in parser,1,3,1,no")],
  ],
  ["git-statistics-exporter", { format: "json" }, LOG, [h('"author": "Ada <ada@x.test>"'), '"added": 25,', '"added": 22,']],
];

describe("A03 git statistics", () => {
  it.each(rows)("%s", (...row) => check(row as Row));

  it("git-log-to-excel-converter", async () => {
    const r = (await GIT_ENGINES["git-log-to-excel-converter"]({ options: { sheetName: "S9" }, text: LOG })) as unknown as { blob: Blob };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.blob.arrayBuffer());
    const rowsOf = wb
      .getWorksheet("S9")!
      .getSheetValues()
      .filter(Boolean)
      .map((v) => (v as unknown[]).slice(1).map(String));
    expect(rowsOf[0]).toEqual(["hash", "author", "email", "date", "subject", "files", "added", "deleted", "merge"]);
    expect(rowsOf).toHaveLength(5);
    expect(rowsOf[3]).toEqual(["b".repeat(40), "Grace", "grace@x.test", "2026-01-06", "fix crash in parser", "1", "3", "1", "no"]);
  });
});
