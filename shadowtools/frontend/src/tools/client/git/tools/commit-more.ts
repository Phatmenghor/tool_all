/* Git Commit Tools part 2 (agent A): rewriting commands, hashes, inspection and analysis of pasted logs. */
import { gitLine, type Shell } from "../core/git-cli";
import { bo, c, destructive, fail, inp, line, mk, need, nu, out, readLines, se, table, tx, type GitTool } from "../core/git-common";
import {} from "../core/conventional";
import { parseGitDate } from "../core/git-log";
import { commitAnalysisTools } from "./commit-analysis";
import {} from "../core/a-samples";
import { blocks, dayKey } from "../core/a-kit";

const R = ["git-commit", "git-log", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const g = (sh: Shell, ...a: string[]): string => gitLine(a, sh);
const lim = (cmd: string): [string, string] => [`Input command: ${cmd}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${cmd}`];
const revOk = (v: string): string => {
  if (
    !v ||
    v.startsWith("-") ||
    /[\s~^:?*[\\]/.test(v.replace(/[~^]\d*/g, "")) ||
    (v.includes("..") && !/^[\w./@{}-]+\.\.[\w./@{}-]+$/.test(v))
  )
    fail("aBadRef", { name: "revision", detail: "invalid revision" });
  return v;
};
const HASH = /^[0-9a-f]{4,64}$/i;

const amend = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជាកែ Git Commit",
  ov: [
    "Generates git commit --amend variants (new message, add forgotten files, keep the message, reset the author) and, if the commit was already pushed, the warning and the force-with-lease push it needs.",
    "បង្កើតទម្រង់ git commit --amend (សារថ្មី បន្ថែមឯកសារដែលភ្លេច រក្សាសារ កំណត់អ្នកនិពន្ធឡើងវិញ) ហើយប្រសិនបើ commit ត្រូវបាន push រួច ការព្រមាន និង push force-with-lease ដែលវាត្រូវការ។",
  ],
  limPlus: [
    "Amending creates a new commit; the pushed form is withheld until you confirm.",
    "ការកែបង្កើត commit ថ្មី ទម្រង់ដែល push ត្រូវបានទុកមិនបង្ហាញរហូតដល់អ្នកបញ្ជាក់។",
  ],
  opts: [
    se("what", ["message", "add-files", "no-edit", "reset-author"], "message", "What to change.", "អ្វីដែលត្រូវផ្លាស់ប្តូរ។"),
    tx("message", "Better subject", "New message (for message).", "សារថ្មី (សម្រាប់ message)។"),
    tx("paths", ".", "Files to add (for add-files).", "ឯកសារដែលត្រូវបន្ថែម (សម្រាប់ add-files)។"),
    bo("pushed", false, "The commit was already pushed.", "commit ត្រូវបាន push រួចហើយ។"),
    c("remote"),
    c("branch"),
    c("confirm"),
    c("shell"),
  ],
  s: [
    { what: "message", message: "Better subject" },
    { what: "no-edit", pushed: true, confirm: true, branch: "feature/x" },
  ],
  refs: R,
  run: (o) => {
    const sh = SH(o);
    const what = o.str("what", "message") ?? "message";
    const cmd =
      what === "message"
        ? g(sh, "commit", "--amend", "--message", line(o, "message", "", true))
        : what === "add-files"
          ? `${g(sh, "add", "--", ...line(o, "paths", ".").split(/\s+/))}\n${g(sh, "commit", "--amend", "--no-edit")}`
          : what === "no-edit"
            ? g(sh, "commit", "--amend", "--no-edit")
            : g(sh, "commit", "--amend", "--reset-author", "--no-edit");
    const rm = line(o, "remote", "origin", true);
    const br = line(o, "branch", "main", true);
    if (rm.startsWith("-") || br.startsWith("-")) fail("aOptionStart", { name: "branch" });
    const L = [
      "# Before: see what you are about to replace",
      g(sh, "show", "--stat", "HEAD"),
      g(sh, "branch", "backup/before-amend"),
      "",
      "# Amend (replaces the last commit with a new one)",
      cmd,
    ];
    if (o.bool("pushed"))
      L.push(
        "",
        destructive({
          warn: "The old commit is already on the remote. Amending rewrites it; a normal push is rejected and teammates who pulled it will have to reset.",
          preview: [g(sh, "fetch", rm), g(sh, "push", "--dry-run", "--force-with-lease", rm, br)],
          backup: [g(sh, "branch", "backup/before-amend", `${rm}/${br}`)],
          command: [g(sh, "push", "--force-with-lease", "--force-if-includes", rm, br)],
          confirm: o.bool("confirm"),
          recover: `git reset --hard backup/before-amend`,
        }),
      );
    return out(L.join("\n"), "commit-amend.txt");
  },
});

const squash = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Squash Git Commit",
  ov: [
    "Generates the ways to squash the last N commits into one: reset --soft plus commit, interactive rebase with fixup, or merge --squash for a whole branch. A backup branch comes first; pushed history needs the confirmation.",
    "បង្កើតវិធី squash N commit ចុងក្រោយជាមួយ៖ reset --soft បូក commit, interactive rebase ជាមួយ fixup ឬ merge --squash សម្រាប់ branch ទាំងមូល។ branch បម្រុងទុកមកមុន ប្រវត្តិដែលបាន push ត្រូវការការបញ្ជាក់។",
  ],
  opts: [
    nu("count", 3, 2, 500, "Number of commits to squash.", "ចំនួន commit ដែលត្រូវ squash។"),
    tx("message", "feat: add export", "Message of the squashed commit.", "សារនៃ commit ដែលបាន squash។"),
    tx("branch", "feature/x", "Branch to merge with --squash (alternative).", "branch ដែលត្រូវ merge ជាមួយ --squash (ជម្រើសផ្សេង)។"),
    bo("pushed", false, "The commits were already pushed.", "commit ត្រូវបាន push រួចហើយ។"),
    c("remote"),
    c("confirm"),
    c("shell"),
  ],
  s: [
    { count: 3, message: "feat: add export" },
    { count: 5, message: "fix: login", pushed: true, confirm: true },
  ],
  refs: [...R, "git-rebase", "git-rewriting-history"],
  run: (o) => {
    const sh = SH(o);
    const n = o.int("count", 3, 2, 500);
    const msg = line(o, "message", "", true);
    const br = line(o, "branch", "feature/x", true);
    const rm = line(o, "remote", "origin", true);
    if (br.startsWith("-") || rm.startsWith("-")) fail("aOptionStart", { name: "branch" });
    const cur = [
      "# Backup and preview",
      g(sh, "branch", "backup/before-squash"),
      g(sh, "log", "--oneline", `-${n}`),
      "",
      "# A. reset --soft (simple, keeps all changes staged)",
      g(sh, "reset", "--soft", `HEAD~${n}`),
      g(sh, "commit", "--message", msg),
      "",
      "# B. interactive: mark all but the first commit as fixup (f)",
      g(sh, "rebase", "--interactive", `HEAD~${n}`),
      "",
      "# C. a whole branch into the current one",
      g(sh, "merge", "--squash", br),
      g(sh, "commit", "--message", msg),
    ];
    if (o.bool("pushed"))
      cur.push(
        "",
        destructive({
          warn: `The ${n} commits are already on ${rm}. Squashing rewrites them; teammates working on top of them must rebase.`,
          preview: [g(sh, "push", "--dry-run", "--force-with-lease", rm, "HEAD")],
          backup: [g(sh, "branch", "backup/before-squash")],
          command: [g(sh, "push", "--force-with-lease", "--force-if-includes", rm, "HEAD")],
          confirm: o.bool("confirm"),
          recover: "git reset --hard backup/before-squash",
        }),
      );
    return out(cur.join("\n"), "commit-squash.txt");
  },
});

const split = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតមគ្គុទ្ទេសក៍បំបែក Git Commit",
  ov: [
    "Generates a step by step guide to split one commit into several: interactive rebase with edit, reset the commit, stage parts with git add -p, commit each part and continue.",
    "បង្កើតមគ្គុទ្ទេសក៍ជាជំហានៗដើម្បីបំបែក commit មួយទៅជាច្រើន៖ interactive rebase ជាមួយ edit reset commit ដាក់ផ្នែកដោយ git add -p commit ផ្នែកនីមួយៗ និងបន្ត។",
  ],
  opts: [
    tx("commit", "HEAD~2", "The commit to split (hash or HEAD~N).", "commit ដែលត្រូវបំបែក (hash ឬ HEAD~N)។"),
    nu("parts", 2, 2, 10, "Number of resulting commits.", "ចំនួន commit លទ្ធផល។"),
    c("shell"),
  ],
  s: [
    { commit: "HEAD~2", parts: 2 },
    { commit: "1a2b3c4", parts: 3 },
  ],
  refs: [...R, "git-rebase", "git-rewriting-history"],
  run: (o) => {
    const sh = SH(o);
    const cm = revOk(line(o, "commit", "", true));
    const parts = o.int("parts", 2, 2, 10);
    return out(
      [
        "# 0. Safety copy",
        g(sh, "branch", "backup/before-split"),
        "# 1. Stop at the commit",
        g(sh, "rebase", "--interactive", `${cm}^`),
        "#    in the editor change 'pick' to 'edit' for that commit, save",
        "# 2. Undo the commit but keep the changes",
        g(sh, "reset", "HEAD^"),
        ...Array.from({ length: parts - 1 }, (_, i) => [
          `# ${3 + i * 1}. Part ${i + 1}: choose hunks`,
          g(sh, "add", "--patch"),
          g(sh, "commit", "--message", `part ${i + 1}`),
        ]).flat(),
        `# Last part: everything left`,
        g(sh, "add", "--all"),
        g(sh, "commit", "--message", `part ${parts}`),
        "# Finish",
        g(sh, "rebase", "--continue"),
        "",
        "# Problems: git rebase --abort, or restore the backup: git reset --hard backup/before-split",
        "# Never split commits that others already pulled.",
      ].join("\n"),
      "commit-split.txt",
    );
  },
});

const reorder = mk({
  kind: "parse",
  kh: "ឧបករណ៍រៀបចំផែនការតម្រៀប Git Commit ឡើងវិញ",
  ov: [
    "Builds the todo list for an interactive rebase that puts commits in a new order: paste the current order (git log --oneline --reverse), then --- and the wanted order of short hashes. Reports commits you dropped or forgot.",
    "បង្កើតបញ្ជីការងារសម្រាប់ interactive rebase ដែលដាក់ commit តាមលំដាប់ថ្មី៖ បិទភ្ជាប់លំដាប់បច្ចុប្បន្ន (git log --oneline --reverse) បន្ទាប់មក --- និងលំដាប់ដែលចង់បាននៃ hash ខ្លី។ រាយការណ៍ commit ដែលអ្នកទម្លាក់ ឬភ្លេច។",
  ],
  limPlus: lim("git log --oneline --reverse <base>..HEAD"),
  opts: [inp("Current list, a line with only ---, then the new order (hashes).", "បញ្ជីបច្ចុប្បន្ន បន្ទាត់ដែលមានតែ --- បន្ទាប់មកលំដាប់ថ្មី (hash)។")],
  s: [
    { input: "aaa1111 first\nbbb2222 second\nccc3333 third\n---\nccc3333\naaa1111\nbbb2222" },
    { input: "aaa1111 a\nbbb2222 b\nccc3333 c\n---\nbbb2222\naaa1111" },
  ],
  refs: [...R, "git-rebase"],
  run: (_o, text) => {
    const [a, b] = blocks(need(text));
    const cur = readLines(a).map((l) => {
      const [h, ...r] = l.split(/\s+/);
      return [h, r.join(" ")] as const;
    });
    const want = readLines(b).map((l) => l.split(/\s+/)[0]);
    const find = (h: string) => cur.find(([x]) => x.startsWith(h) || h.startsWith(x));
    for (const h of want) if (!find(h)) fail("aBadValue", { name: h });
    const used = new Set(want.map((h) => find(h)![0]));
    const dropped = cur.filter(([h]) => !used.has(h));
    return out(
      [
        "# Replace the todo list of git rebase --interactive <base> with:",
        ...want.map((h) => `pick ${find(h)![0]} ${find(h)![1]}`),
        "",
        ...(dropped.length
          ? [`# WARNING: these commits are not in the new order and would be LOST:`, ...dropped.map(([h, m]) => `#   ${h} ${m}`)]
          : ["# every commit is kept"]),
        "",
        "# Moving commits can cause conflicts: git rebase --abort restores everything.",
        "# Only for commits that are not pushed yet.",
      ].join("\n"),
      "commit-reorder.txt",
    );
  },
});

const hashValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Hash របស់ Git Commit",
  ov: [
    "Validates commit hashes: 40 hex characters (SHA-1), 64 (SHA-256), or an abbreviation of 4 to 39 characters, and reports the length, case and why a line is not a hash. It cannot tell whether a commit exists.",
    "ផ្ទៀងផ្ទាត់ hash របស់ commit៖ 40 តួអក្សរ hex (SHA-1) 64 (SHA-256) ឬអក្សរកាត់ 4 ដល់ 39 តួអក្សរ ហើយរាយការណ៍ប្រវែង អក្សរតូចធំ និងមូលហេតុដែលបន្ទាត់មិនមែនជា hash។ វាមិនអាចដឹងថា commit មានឬអត់ទេ។",
  ],
  opts: [inp("One hash per line.", "hash មួយក្នុងមួយបន្ទាត់។")],
  s: [{ input: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d\n1a2b3c4\nHEAD~1" }, { input: `${"a".repeat(64)}\nxyz1234\n1a2` }],
  refs: [...R, "git-rev-parse"],
  run: (_o, text) =>
    out(
      readLines(text)
        .map((l) => {
          if (!HASH.test(l))
            return `INVALID ${l.slice(0, 70)}  ${/^[0-9a-f]*$/i.test(l) ? "too short (minimum 4)" : /[^0-9a-f]/i.test(l) ? "contains non-hex characters (a revision name, not a hash)" : "invalid"}`;
          const kind =
            l.length === 40
              ? "full SHA-1"
              : l.length === 64
                ? "full SHA-256"
                : l.length > 40 && l.length < 64
                  ? "abbreviation (longer than SHA-1, not a full SHA-256)"
                  : "abbreviation";
          return `OK      ${l.slice(0, 70)}  ${kind}, ${l.length} characters${/[A-F]/.test(l) ? ", upper case (Git accepts it, lower case is canonical)" : ""}${l.length < 7 ? ", short: likely ambiguous in a large repository" : ""}`;
        })
        .join("\n"),
      "commit-hash-validate.txt",
    ),
});

const shortener = mk({
  kind: "parse",
  kh: "ឧបករណ៍កាត់ Hash របស់ Git Commit",
  ov: [
    "Shortens full hashes to the shortest prefix that is still unique inside the pasted list (at least the chosen minimum, default 7) and shows the git config core.abbrev setting. Uniqueness in the real repository needs git rev-parse --short.",
    "កាត់ hash ពេញលេញទៅជាបុព្វបទខ្លីបំផុតដែលនៅតែមិនស្ទួនក្នុងបញ្ជីដែលបានបិទភ្ជាប់ (យ៉ាងហោចណាស់អប្បបរមាដែលបានជ្រើស លំនាំដើម 7) និងបង្ហាញការកំណត់ core.abbrev។ ភាពមិនស្ទួនក្នុង repository ពិតត្រូវការ git rev-parse --short។",
  ],
  opts: [inp("Full hashes, one per line.", "hash ពេញលេញ មួយក្នុងមួយបន្ទាត់។"), nu("min", 7, 4, 40, "Minimum length.", "ប្រវែងអប្បបរមា។")],
  s: [
    {
      input: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d\n1a2b3c4aaaaaa08192a3b4c5d6e7f8091a2b3c4d\nffffffffffffffffffffffffffffffffffffffff",
    },
    { input: "abcdef0123456789abcdef0123456789abcdef01", min: 10 },
  ],
  refs: [...R, "git-rev-parse"],
  run: (o, text) => {
    const hs = readLines(text).map((h) => {
      if (!/^[0-9a-f]{40}$|^[0-9a-f]{64}$/i.test(h)) fail("aBadValue", { name: h.slice(0, 20) });
      return h.toLowerCase();
    });
    const min = o.int("min", 7, 4, 40);
    const rows = hs.map((h) => {
      let n = min;
      while (n < h.length && hs.some((x) => x !== h && x.startsWith(h.slice(0, n)))) n += 1;
      return [h.slice(0, n), n, h];
    });
    return out(
      [
        table(["short", "length", "full"], rows),
        "",
        "# Make Git print longer abbreviations everywhere",
        "git config --global core.abbrev 10",
        "# One-off: git log --abbrev=12 --oneline",
      ].join("\n"),
      "commit-hash-short.txt",
    );
  },
});

const metadata = mk({
  kind: "parse",
  kh: "ឧបករណ៍ពិនិត្យ Metadata របស់ Git Commit",
  ov: [
    "Reads git cat-file -p <commit> or git show --format=fuller output and lists tree, parents, author and committer with local time and offset, whether they differ, signature presence and the message.",
    "អានលទ្ធផល git cat-file -p <commit> ឬ git show --format=fuller ហើយរាយ tree parent អ្នកនិពន្ធ និងអ្នក commit ជាមួយម៉ោងក្នុងតំបន់ និង offset ថាតើពួកគេខុសគ្នាឬអត់ វត្តមានហត្ថលេខា និងសារ។",
  ],
  opts: [
    inp(
      "Output of git cat-file -p <commit> or git show --format=fuller --no-patch.",
      "លទ្ធផលនៃ git cat-file -p <commit> ឬ git show --format=fuller --no-patch។",
    ),
  ],
  s: [
    {
      input: `tree ${"b".repeat(40)}\nparent ${"c".repeat(40)}\nauthor Ada Lovelace <ada@example.com> 1768471200 +0200\ncommitter Grace Hopper <grace@example.org> 1768474800 +0000\n\nfeat: add export\n\nBody text`,
    },
    {
      input:
        "commit 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d\nAuthor:     Ada <ada@example.com>\nAuthorDate: Thu Jan 15 12:00:00 2026 +0200\nCommit:     Ada <ada@example.com>\nCommitDate: Thu Jan 15 12:00:00 2026 +0200\n\n    fix: crash",
    },
  ],
  refs: [...R, "git-cat-file"],
  run: (_o, text) => {
    const t = need(text);
    const get = (re: RegExp) => re.exec(t)?.[1]?.trim() ?? "";
    const raw = (k: string) => {
      const m = new RegExp(`^${k} (.*) (\\d+) ([+-]\\d{4})$`, "m").exec(t);
      return m ? { who: m[1], date: parseGitDate(`${m[2]} ${m[3]}`) } : null;
    };
    const fmt = (d: ReturnType<typeof parseGitDate>) =>
      d
        ? `${dayKey(d)} ${String(d.h).padStart(2, "0")}:${String(d.mi).padStart(2, "0")} (UTC${d.offset >= 0 ? "+" : "-"}${String(Math.floor(Math.abs(d.offset) / 60)).padStart(2, "0")}:${String(Math.abs(d.offset) % 60).padStart(2, "0")})`
        : "";
    const a = raw("author");
    const cm = raw("committer");
    const rows: [string, string][] = [
      ["commit", get(/^commit ([0-9a-f]{7,64})/m) || "(not shown by cat-file)"],
      ["tree", get(/^tree ([0-9a-f]+)/m) || "-"],
      ["parents", [...t.matchAll(/^parent ([0-9a-f]+)/gm)].map((m) => m[1].slice(0, 12)).join(", ") || "none (root commit)"],
      ["author", a ? `${a.who}  ${fmt(a.date)}` : get(/^Author:\s+(.*)$/m) + "  " + get(/^AuthorDate:\s+(.*)$/m)],
      ["committer", cm ? `${cm.who}  ${fmt(cm.date)}` : get(/^Commit:\s+(.*)$/m) + "  " + get(/^CommitDate:\s+(.*)$/m)],
    ];
    if (a && cm) rows.push(["author = committer", a.who === cm.who ? "yes" : "no (rebase, cherry-pick or patch applied by someone else)"]);
    rows.push(
      ["signature", /gpgsig|-----BEGIN (PGP|SSH) SIGNATURE-----/.test(t) ? "present (not verified here: git verify-commit)" : "none"],
      ["merge", (t.match(/^parent /gm) ?? []).length > 1 ? "yes" : "no"],
    );
    if (!a && !/^Author:/m.test(t)) fail("aNothing", { expected: "git cat-file -p or git show --format=fuller output" });
    const msg = t.split(/\n\n/).slice(1).join("\n\n").replace(/^ {4}/gm, "").trim().split("\n")[0];
    rows.push(["subject", msg || "-"]);
    const w = Math.max(...rows.map(([k]) => k.length));
    return out(rows.map(([k, v]) => `${k.padEnd(w)} : ${v}`).join("\n"), "commit-metadata.txt");
  },
});

export const commitMoreTools: Record<string, GitTool> = {
  "git-commit-amendment-command-generator": amend,
  "git-commit-squash-command-generator": squash,
  "git-commit-split-guide-generator": split,
  "git-commit-reorder-planner": reorder,
  "git-commit-hash-validator": hashValidator,
  "git-commit-hash-shortener": shortener,
  "git-commit-metadata-inspector": metadata,
  ...commitAnalysisTools,
};
