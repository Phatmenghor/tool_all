/* Sample pasted outputs of agent A (deterministic, no clock). The tab separated log is what LOG_COMMAND prints. */

const MUL = [2654435761, 40503, 2246822519, 3266489917, 668265263];
/** A reproducible 40 digit hexadecimal id. */
export const hex = (n: number): string => MUL.map((m) => (Math.imul(n + 1, m) >>> 0).toString(16).padStart(8, "0")).join("");

interface Row {
  who: 0 | 1 | 2;
  date: string;
  subject: string;
  files: [number, number, string][];
}
const WHO: [string, string][] = [
  ["Ada Lovelace", "ada@example.com"],
  ["Grace Hopper", "grace@example.com"],
  ["Linus Torvalds", "linus@example.com"],
];
const ROWS: Row[] = [
  { who: 0, date: "2026-01-12T17:45:10+00:00", subject: "docs: describe the release process", files: [[22, 0, "docs/release.md"]] },
  {
    who: 1,
    date: "2026-01-12T09:15:00+02:00",
    subject: "fix(api): handle empty response",
    files: [
      [6, 2, "src/api/client.ts"],
      [14, 0, "tests/client.test.ts"],
    ],
  },
  {
    who: 2,
    date: "2026-01-09T22:05:30-05:00",
    subject: "feat(parser)!: drop the legacy range syntax",
    files: [
      [40, 55, "src/parser/range.ts"],
      [3, 3, "README.md"],
    ],
  },
  {
    who: 0,
    date: "2026-01-07T11:00:00+00:00",
    subject: "refactor: split the config loader",
    files: [
      [88, 61, "src/config/load.ts"],
      [30, 0, "src/config/schema.ts"],
    ],
  },
  {
    who: 1,
    date: "2026-01-05T08:30:00+00:00",
    subject: "feat(ui): add dark mode toggle",
    files: [
      [75, 4, "src/ui/theme.ts"],
      [12, 1, "src/ui/App.tsx"],
      [9, 0, "src/ui/theme.css"],
    ],
  },
  {
    who: 0,
    date: "2025-12-18T14:20:00+00:00",
    subject: "chore: bump dependencies",
    files: [
      [120, 118, "package-lock.json"],
      [2, 2, "package.json"],
    ],
  },
  { who: 2, date: "2025-12-10T10:10:10+01:00", subject: "fix: crash on startup without config", files: [[4, 1, "src/main.ts"]] },
  {
    who: 0,
    date: "2025-12-01T09:00:00+00:00",
    subject: "feat: initial import",
    files: [
      [300, 0, "src/main.ts"],
      [41, 0, "README.md"],
    ],
  },
];

/** `git log --numstat --date=iso-strict --format="%H%x09%an%x09%ae%x09%aI%x09%s"` of a small invented repository. */
export const SAMPLE_LOG = ROWS.map((r, i) => {
  const [n, e] = WHO[r.who];
  return [`${hex(i)}\t${n}\t${e}\t${r.date}\t${r.subject}`, ...r.files.map(([a, d, p]) => `${a}\t${d}\t${p}`), ""].join("\n");
})
  .join("\n")
  .trimEnd();

export const SAMPLE_ONELINE = ROWS.map((r, i) => `${hex(i).slice(0, 7)}${i === 0 ? " (HEAD -> main, tag: v1.2.0)" : ""} ${r.subject}`).join(
  "\n",
);

/** `git log --all --format="%H|%P|%D|%s"` for the graph tools: a feature branch merged into main. */
export const SAMPLE_GRAPH = [
  `${hex(10)}|${hex(8)} ${hex(9)}|HEAD -> main|Merge branch 'feature/login'`,
  `${hex(9)}|${hex(7)}|feature/login|feat: login form`,
  `${hex(8)}|${hex(7)}||fix: typo in readme`,
  `${hex(7)}|${hex(6)}|tag: v1.0.0|chore: release 1.0.0`,
  `${hex(6)}||origin/main|feat: initial import`,
].join("\n");

export const SAMPLE_BRANCH_VV = [
  `* main                 ${hex(1).slice(0, 7)} [origin/main] docs: describe the release process`,
  `  feature/login        ${hex(2).slice(0, 7)} [origin/feature/login: ahead 2, behind 1] feat: login form`,
  `  old/experiment       ${hex(3).slice(0, 7)} [origin/old/experiment: gone] wip experiment`,
  `  local-only           ${hex(4).slice(0, 7)} fix: try something`,
].join("\n");

export const SAMPLE_LS_FILES = [
  ".github/workflows/ci.yml",
  ".gitignore",
  "README.md",
  "docs/release.md",
  "docs/guide/setup.md",
  "package.json",
  "package-lock.json",
  "src/main.ts",
  "src/api/client.ts",
  "src/config/load.ts",
  "src/ui/App.tsx",
  "src/ui/theme.css",
  "tests/client.test.ts",
  "assets/logo.png",
].join("\n");

export const SAMPLE_COUNT_OBJECTS = [
  "count: 214",
  "size: 868.00 KiB",
  "in-pack: 15230",
  "packs: 3",
  "size-pack: 42.50 MiB",
  "prune-packable: 12",
  "garbage: 0",
  "size-garbage: 0 bytes",
].join("\n");

export const SAMPLE_MESSAGES = ["feat(parser): add range support", "fixed the thing.", "Update README"].join("\n");

/** `git shortlog -sne HEAD` */
export const SAMPLE_SHORTLOG = [
  "    42\tAda Lovelace <ada@example.com>",
  "    17\tGrace Hopper <grace@example.org>",
  "     5\tLinus T <linus@example.net>",
].join("\n");

/** `git blame` default format of a small file. */
export const SAMPLE_BLAME = [
  `^${hex(1).slice(0, 7)} (Ada Lovelace    2025-12-01 09:00:00 +0000  1) import { run } from "./run";`,
  `${hex(2).slice(0, 8)} (Grace Hopper    2026-01-05 08:30:00 +0000  2) export function main() {`,
  `${hex(2).slice(0, 8)} (Grace Hopper    2026-01-05 08:30:00 +0000  3)   return run();`,
  `${hex(3).slice(0, 8)} (Ada Lovelace    2026-01-12 09:15:00 +0200  4) }`,
].join("\n");

/** `git ls-tree -r -l HEAD` */
export const SAMPLE_LSTREE = [
  `100644 blob ${hex(1)}   48213\tassets/logo.png`,
  `100644 blob ${hex(2)} 5242880\tdata/dump.sql`,
  `100644 blob ${hex(3)}    2210\tsrc/main.ts`,
  `100755 blob ${hex(4)}     310\tscripts/build.sh`,
  `100644 blob ${hex(5)}  912004\tdocs/manual.pdf`,
  `160000 commit ${hex(6)}       -\tvendor/lib`,
].join("\n");

/** `gh pr list --state all --json number,author,createdAt,mergedAt,closedAt,additions,deletions,reviews` */
export const SAMPLE_PR_JSON = JSON.stringify([
  {
    number: 1,
    author: { login: "ada" },
    createdAt: "2026-01-02T09:00:00Z",
    mergedAt: "2026-01-03T15:00:00Z",
    closedAt: "2026-01-03T15:00:00Z",
    additions: 120,
    deletions: 30,
    reviews: [{ author: { login: "grace" } }],
  },
  {
    number: 2,
    author: { login: "grace" },
    createdAt: "2026-01-05T10:00:00Z",
    mergedAt: "2026-01-05T16:30:00Z",
    closedAt: "2026-01-05T16:30:00Z",
    additions: 15,
    deletions: 2,
    reviews: [],
  },
  {
    number: 3,
    author: { login: "linus" },
    createdAt: "2026-01-08T08:00:00Z",
    mergedAt: null,
    closedAt: "2026-01-09T08:00:00Z",
    additions: 900,
    deletions: 400,
    reviews: [{ author: { login: "ada" } }, { author: { login: "grace" } }],
  },
  {
    number: 4,
    author: { login: "ada" },
    createdAt: "2026-01-12T12:00:00Z",
    mergedAt: null,
    closedAt: null,
    additions: 40,
    deletions: 5,
    reviews: [],
  },
]);

/** GitLab `GET /projects/:id/merge_requests?state=all` */
export const SAMPLE_MR_JSON = JSON.stringify([
  {
    iid: 1,
    state: "merged",
    author: { username: "ada" },
    created_at: "2026-01-02T09:00:00Z",
    merged_at: "2026-01-03T15:00:00Z",
    closed_at: null,
    changes_count: "12",
  },
  {
    iid: 2,
    state: "closed",
    author: { username: "grace" },
    created_at: "2026-01-04T10:00:00Z",
    merged_at: null,
    closed_at: "2026-01-06T10:00:00Z",
    changes_count: "3",
  },
  {
    iid: 3,
    state: "opened",
    author: { username: "ada" },
    created_at: "2026-01-10T10:00:00Z",
    merged_at: null,
    closed_at: null,
    changes_count: "40",
  },
]);
