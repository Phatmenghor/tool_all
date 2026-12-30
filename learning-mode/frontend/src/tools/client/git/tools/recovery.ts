/* Git Tools module recovery (agent B): reset, revert, restore and undo command generators. Part 1 of 2. */
import { CONFIRM_PUSH, SHELL_OPT } from "../core/b-hist";
import {
  bo,
  destructive,
  G,
  mk,
  note,
  nu,
  out,
  pathOpt,
  refOpt,
  revOpt,
  S,
  section,
  se,
  tx,
  withRelated,
  type GitTool,
} from "../core/b-kit";
import { recoveryMore } from "./recovery-more";

const RS = ["git-reset", "git-reset-demystified", "pro-git"] as const;
const RV = ["git-revert", "pro-git"] as const;
const RT = ["git-restore", "git-reflog"] as const;
const CONFIRM = bo(
  "confirm",
  false,
  "I understand: show the destructive command (it discards uncommitted work or rewrites history).",
  "ខ្ញុំយល់ហើយ៖ បង្ហាញពាក្យបញ្ជាដែលបំផ្លាញ (វាបោះបង់ការងារដែលមិនទាន់ commit ឬសរសេរប្រវត្តិឡើងវិញ)។",
);
const TARGET = tx(
  "target",
  "HEAD~1",
  "Where to move to (HEAD~N, a commit id, a branch).",
  "កន្លែងដែលត្រូវផ្លាស់ទីទៅ (HEAD~N, commit id, branch)។",
);
const PATH = tx("path", "src/app.js", "File path (relative to the repository root).", "ផ្លូវឯកសារ (ទាក់ទងនឹងឫស repository)។");

export const recoveryTools: Record<string, GitTool> = withRelated({
  "git-soft-reset-command-generator": mk({
    kind: "gen",
    refs: RS,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Soft Reset",
    ov: [
      "git reset --soft moves the branch back and keeps every change staged: the safe way to redo or combine the last commits.",
      "git reset --soft ផ្លាស់ទី branch ថយក្រោយ ហើយរក្សាការផ្លាស់ប្តូរទាំងអស់ក្នុង stage៖ វិធីសុវត្ថិភាពដើម្បីធ្វើឡើងវិញ ឬបញ្ចូលគ្នា commit ចុងក្រោយ។",
    ],
    opts: [
      TARGET,
      bo("pushed", false, "The commits were already pushed (adds the warning).", "commit ត្រូវបាន push រួច (បន្ថែមការព្រមាន)។"),
      SHELL_OPT,
    ],
    s: [{ target: "HEAD~1" }, { target: "HEAD~3", pushed: true }],
    run: (o) => {
      const t = revOpt(o, "target", "HEAD~1");
      return out(
        [
          ...(o.bool("pushed")
            ? [
                note(
                  o,
                  "WARNING: these commits are on the remote. After this you must not push normally; prefer git revert for shared branches.",
                ),
              ]
            : []),
          section(o, "Read-only: what will be un-committed", [G(o, "log", "--oneline", `${t}..HEAD`), G(o, "diff", "--stat", t, "HEAD")]),
          section(o, "Soft reset: history moves, files and index stay", [G(o, "reset", "--soft", t)]),
          note(o, "afterwards git status shows the changes as staged; commit again when ready"),
          note(o, "undo this reset: git reset --soft ORIG_HEAD"),
        ].join("\n"),
        "soft-reset.sh",
        {},
      );
    },
  }),

  "git-mixed-reset-command-generator": mk({
    kind: "gen",
    refs: RS,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Mixed Reset",
    ov: [
      "git reset (mixed, the default) moves the branch back and unstages, but keeps the file contents: use it to split a commit or start staging again.",
      "git reset (mixed ជាលំនាំដើម) ផ្លាស់ទី branch ថយក្រោយ និងដក stage ប៉ុន្តែរក្សាមាតិកាឯកសារ៖ ប្រើដើម្បីបំបែក commit ឬចាប់ផ្តើម stage ឡើងវិញ។",
    ],
    opts: [TARGET, SHELL_OPT],
    s: [{ target: "HEAD~1" }, { target: "a1b2c3d" }],
    run: (o) => {
      const t = revOpt(o, "target", "HEAD~1");
      return out(
        [
          section(o, "Read-only", [G(o, "log", "--oneline", `${t}..HEAD`), G(o, "status", "--short")]),
          section(o, "Mixed reset", [G(o, "reset", "--mixed", t)]),
          note(o, "your files are untouched; untracked files stay as they are"),
          note(o, "undo: git reset ORIG_HEAD"),
        ].join("\n"),
        "mixed-reset.sh",
        {},
      );
    },
  }),

  "git-hard-reset-command-generator": mk({
    kind: "gen",
    refs: RS,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Hard Reset",
    ov: [
      "git reset --hard moves the branch AND overwrites the working tree: uncommitted changes are lost. The command is shown only after you confirm, with a preview and a backup first.",
      "git reset --hard ផ្លាស់ទី branch និងសរសេរជាន់លើ working tree៖ ការផ្លាស់ប្តូរដែលមិនទាន់ commit ត្រូវបាត់។ ពាក្យបញ្ជាត្រូវបានបង្ហាញបន្ទាប់ពីអ្នកបញ្ជាក់ ជាមួយការមើលជាមុន និងការបម្រុង។",
    ],
    opts: [TARGET, CONFIRM, SHELL_OPT],
    s: [{ target: "HEAD~1" }, { target: "origin/main", confirm: true }],
    run: (o) => {
      const t = revOpt(o, "target", "HEAD~1");
      return out(
        destructive({
          warn: "reset --hard overwrites tracked files in the working tree and moves the branch. Uncommitted work cannot be recovered; committed work stays in the reflog.",
          recover: "git reflog, then git reset --hard <sha> (committed work only)",
          preview: [G(o, "status", "--short"), G(o, "diff", "--stat"), G(o, "log", "--oneline", `${t}..HEAD`)],
          backup: [G(o, "branch", "backup/before-hard-reset"), G(o, "stash", "push", "--include-untracked", "-m", "before-hard-reset")],
          command: [G(o, "reset", "--hard", t)],
          confirm: o.bool("confirm"),
        }),
        "hard-reset.sh",
        {},
      );
    },
  }),

  "git-revert-commit-generator": mk({
    kind: "gen",
    refs: RV,
    kh: "កម្មវិធីបង្កើត Git Revert Commit",
    ov: [
      "git revert adds a new commit that undoes an old one without changing history: the right undo for pushed work.",
      "git revert បន្ថែម commit ថ្មីដែលមិនធ្វើ commit ចាស់ដោយមិនផ្លាស់ប្តូរប្រវត្តិ៖ ការមិនធ្វើត្រឹមត្រូវសម្រាប់ការងារដែលបាន push។",
    ],
    opts: [
      tx("commit", "a1b2c3d", "The commit to undo.", "commit ដែលត្រូវមិនធ្វើ។"),
      bo("noCommit", false, "Stage the undo without committing (-n).", "stage ការមិនធ្វើដោយមិន commit (-n)។"),
      bo("noEdit", true, "Keep the default message (--no-edit).", "រក្សាសារលំនាំដើម (--no-edit)។"),
      SHELL_OPT,
    ],
    s: [{ commit: "a1b2c3d" }, { commit: "HEAD~2", noCommit: true }],
    run: (o) => {
      const c = revOpt(o, "commit", "a1b2c3d");
      const args = ["revert", ...(o.bool("noCommit") ? ["-n"] : o.bool("noEdit", true) ? ["--no-edit"] : []), c];
      return out(
        [
          section(o, "Read-only: what will be undone", [G(o, "show", "--stat", c)]),
          section(o, "Revert", [G(o, ...args)]),
          section(o, "If it conflicts", [G(o, "status"), G(o, "revert", "--continue"), G(o, "revert", "--abort")]),
          note(o, "this is safe for pushed branches: history is only added to"),
        ].join("\n"),
        "revert.sh",
        {},
      );
    },
  }),

  "git-revert-merge-commit-generator": mk({
    kind: "gen",
    refs: RV,
    kh: "កម្មវិធីបង្កើត Git Revert Merge Commit",
    ov: [
      "Reverting a merge needs -m <parent>; this tool shows how to pick the parent, and the follow-up needed to merge the same branch again later.",
      "ការ revert merge ត្រូវការ -m <parent>៖ ឧបករណ៍នេះបង្ហាញរបៀបជ្រើស parent និងជំហានបន្តដើម្បីបញ្ចូល branch ដដែលម្តងទៀតនៅពេលក្រោយ។",
    ],
    opts: [
      tx("merge", "a1b2c3d", "The merge commit.", "merge commit។"),
      nu(
        "parent",
        1,
        1,
        8,
        "Mainline parent number: 1 = the branch that was merged INTO (almost always).",
        "លេខ parent សំខាន់៖ 1 = branch ដែលបានបញ្ចូលទៅក្នុង (ស្ទើរតែជានិច្ច)។",
      ),
      SHELL_OPT,
    ],
    s: [{ merge: "a1b2c3d" }, { merge: "e4f5a6b", parent: 2 }],
    run: (o) => {
      const m = revOpt(o, "merge", "a1b2c3d");
      const p = o.int("parent", 1, 1, 8);
      return out(
        [
          section(o, "Which parent is the mainline? (read-only)", [
            G(o, "show", "--format=%H%n%P", "--no-patch", m),
            note(o, "the parents are listed in order: 1 = branch merged into, 2 = branch merged in"),
          ]),
          section(o, "Revert the merge", [G(o, "revert", "-m", String(p), m)]),
          "",
          note(o, "IMPORTANT: git now thinks the merged branch is already in. To merge it again later, first undo this revert:"),
          G(o, "revert", "<sha-of-this-revert-commit>"),
          note(o, "otherwise the new merge brings only commits made after the first merge"),
        ].join("\n"),
        "revert-merge.sh",
        {},
      );
    },
  }),

  "git-revert-commit-range-generator": mk({
    kind: "gen",
    refs: RV,
    kh: "កម្មវិធីបង្កើត Git Revert Commit Range",
    ov: [
      "Reverts a range of commits: A..B (excludes A) or A^..B, one revert commit each or a single combined commit (-n), newest first.",
      "revert ជួរ commit៖ A..B (មិនរាប់ A) ឬ A^..B មួយ revert commit ក្នុងមួយ ឬ commit តែមួយរួម (-n) ថ្មីបំផុតមុន។",
    ],
    opts: [
      tx("from", "a1b2c3d", "Oldest commit to undo.", "commit ចាស់បំផុតដែលត្រូវមិនធ្វើ។"),
      tx("to", "e4f5a6b", "Newest commit to undo.", "commit ថ្មីបំផុតដែលត្រូវមិនធ្វើ។"),
      bo("single", false, "One combined revert commit (-n then commit).", "revert commit តែមួយរួម (-n បន្ទាប់មក commit)។"),
      SHELL_OPT,
    ],
    s: [
      { from: "a1b2c3d", to: "e4f5a6b" },
      { from: "a1b2c3d", to: "HEAD", single: true },
    ],
    run: (o) => {
      const a = revOpt(o, "from", "a1b2c3d");
      const b = revOpt(o, "to", "HEAD");
      const range = `${a}^..${b}`;
      return out(
        [
          section(o, "Read-only: the commits that will be undone (newest first)", [G(o, "log", "--oneline", range)]),
          section(
            o,
            o.bool("single") ? "One combined revert" : "Revert each commit (newest first, git does this order)",
            o.bool("single")
              ? [G(o, "revert", "-n", range), G(o, "commit", "-m", `Revert ${a}..${b}`)]
              : [G(o, "revert", "--no-edit", range)],
          ),
          section(o, "If it conflicts", [G(o, "revert", "--continue"), G(o, "revert", "--skip"), G(o, "revert", "--abort")]),
          note(o, "merge commits inside the range need -m 1 and cannot be reverted by a range; revert them one by one"),
        ].join("\n"),
        "revert-range.sh",
        {},
      );
    },
  }),

  "git-unstage-file-command-generator": mk({
    kind: "gen",
    refs: RT,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Unstage File",
    ov: [
      "Removes a file from the staging area without touching its content: git restore --staged (or reset on old Git).",
      "ដកឯកសារចេញពី staging area ដោយមិនប៉ះមាតិការបស់វា៖ git restore --staged (ឬ reset នៅលើ Git ចាស់)។",
    ],
    opts: [
      PATH,
      bo("all", false, "Unstage everything.", "ដក stage ទាំងអស់។"),
      bo("legacy", false, "Use git reset HEAD (Git before 2.23).", "ប្រើ git reset HEAD (Git មុន 2.23)។"),
      SHELL_OPT,
    ],
    s: [{ path: "src/app.js" }, { path: "src/app.js", all: true, legacy: true }],
    run: (o) => {
      const p = o.bool("all") ? "." : pathOpt(o, "path", "src/app.js");
      return out(
        [
          section(o, "Read-only", [G(o, "status", "--short")]),
          section(o, "Unstage (content stays)", [o.bool("legacy") ? G(o, "reset", "HEAD", "--", p) : G(o, "restore", "--staged", "--", p)]),
          note(o, "the working tree file is not changed"),
        ].join("\n"),
        "unstage.sh",
        {},
      );
    },
  }),

  "git-restore-file-command-generator": mk({
    kind: "gen",
    refs: RT,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Restore File",
    ov: [
      "Restores a file from the index, HEAD or any commit. Restoring the working tree overwrites your edits, so that form needs confirmation and shows a diff and backup first.",
      "ស្តារឯកសារពី index, HEAD ឬ commit ណាមួយ។ ការស្តារ working tree សរសេរជាន់លើការកែរបស់អ្នក ដូច្នេះទម្រង់នោះត្រូវការការបញ្ជាក់ និងបង្ហាញ diff និងការបម្រុងមុន។",
    ],
    opts: [
      PATH,
      tx(
        "source",
        "",
        "Restore from this commit (empty = the index for the working tree, HEAD for --staged).",
        "ស្តារពី commit នេះ (ទទេ = index សម្រាប់ working tree, HEAD សម្រាប់ --staged)។",
      ),
      bo(
        "staged",
        false,
        "Restore the index instead of the working tree (no data loss).",
        "ស្តារ index ជំនួស working tree (គ្មានការបាត់បង់ទិន្នន័យ)។",
      ),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [
      { path: "src/app.js", staged: true },
      { path: "src/app.js", source: "HEAD~2", confirm: true },
    ],
    run: (o) => {
      const p = pathOpt(o, "path", "src/app.js");
      const src = S(o, "source", "") ? revOpt(o, "source", "") : "";
      if (o.bool("staged"))
        return out(
          [
            section(o, "Read-only", [G(o, "diff", "--cached", "--", p)]),
            section(o, "Restore the index (your file is untouched)", [
              G(o, "restore", ...(src ? [`--source=${src}`] : []), "--staged", "--", p),
            ]),
          ].join("\n"),
          "restore.sh",
          {},
        );
      return out(
        destructive({
          warn: `restore overwrites ${p} in the working tree: edits that are not committed are lost.`,
          recover: "none for uncommitted edits (a stash copy is made below)",
          preview: [G(o, "diff", "--", p)],
          backup: [G(o, "stash", "push", "--", p), note(o, `or copy it: cp ${p} ${p}.bak`)],
          command: [G(o, "restore", ...(src ? [`--source=${src}`] : []), "--worktree", "--", p)],
          confirm: o.bool("confirm"),
        }),
        "restore.sh",
        {},
      );
    },
  }),

  "git-restore-deleted-file-generator": mk({
    kind: "gen",
    refs: RT,
    kh: "កម្មវិធីបង្កើតការស្តារឯកសារដែលបានលុប Git",
    ov: [
      "Brings back a deleted file: from the index or HEAD when the deletion is not committed, or from the commit before the deletion, found with git log --diff-filter=D.",
      "នាំឯកសារដែលបានលុបត្រឡប់មកវិញ៖ ពី index ឬ HEAD ពេលការលុបមិនទាន់ commit ឬពី commit មុនការលុប ដែលរកឃើញដោយ git log --diff-filter=D។",
    ],
    opts: [PATH, tx("deletedIn", "", "The commit that deleted it (empty = find it).", "commit ដែលបានលុបវា (ទទេ = រកវា)។"), SHELL_OPT],
    s: [{ path: "docs/old.md" }, { path: "docs/old.md", deletedIn: "e4f5a6b" }],
    run: (o) => {
      const p = pathOpt(o, "path", "docs/old.md");
      const d = S(o, "deletedIn", "") ? revOpt(o, "deletedIn", "") : "";
      return out(
        [
          section(o, "A. Deleted but not committed", [
            G(o, "restore", "--", p),
            note(o, "if it was `git rm`-ed (staged):"),
            G(o, "restore", "--staged", "--worktree", "--", p),
          ]),
          section(
            o,
            "B. Deleted in an earlier commit",
            d
              ? [G(o, "restore", `--source=${d}^`, "--", p)]
              : [
                  G(o, "log", "--diff-filter=D", "--oneline", "--", p),
                  note(o, "the first line is the commit that deleted it; take the file from its parent:"),
                  G(o, "restore", "--source=<sha>^", "--", p),
                ],
          ),
          note(o, "older Git: git checkout <sha>^ -- <path>"),
        ].join("\n"),
        "restore-deleted.sh",
        {},
      );
    },
  }),

  "git-restore-previous-file-version-generator": mk({
    kind: "gen",
    refs: RT,
    kh: "កម្មវិធីបង្កើតការស្តារឯកសារជំនាន់មុន Git",
    ov: [
      "Looks at an older version of one file and restores it (whole file) or only some hunks, without touching other files.",
      "មើលជំនាន់ចាស់នៃឯកសារមួយ ហើយស្តារវា (ទាំងឯកសារ) ឬតែមួយចំនួន hunk ដោយមិនប៉ះឯកសារផ្សេង។",
    ],
    opts: [
      PATH,
      tx("version", "HEAD~3", "Commit that has the version you want.", "commit ដែលមានជំនាន់ដែលអ្នកចង់បាន។"),
      bo("hunks", false, "Pick hunks interactively (-p) instead of the whole file.", "ជ្រើស hunk ដោយអន្តរកម្ម (-p) ជំនួសឯកសារទាំងមូល។"),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [
      { path: "src/app.js", version: "HEAD~3" },
      { path: "src/app.js", version: "v1.0", hunks: true, confirm: true },
    ],
    run: (o) => {
      const p = pathOpt(o, "path", "src/app.js");
      const v = revOpt(o, "version", "HEAD~3");
      return out(
        [
          section(o, "1. Read-only: history and differences of this file", [
            G(o, "log", "--oneline", "--follow", "--", p),
            G(o, "diff", v, "--", p),
            G(o, "show", `${v}:${p}`),
          ]),
          section(
            o,
            "2. Restore",
            o.bool("confirm")
              ? [
                  G(o, "restore", ...(o.bool("hunks") ? ["-p"] : []), `--source=${v}`, "--", p),
                  note(o, "your current edits of this file are replaced: the diff above showed them"),
                ]
              : [
                  note(o, "withheld: tick the confirmation option; it overwrites the current file"),
                  note(o, `safe alternative: git show ${v}:${p} > ${p}.old`),
                ],
          ),
        ].join("\n"),
        "restore-version.sh",
        {},
      );
    },
  }),

  "git-undo-last-commit-generator": mk({
    kind: "gen",
    refs: RS,
    kh: "កម្មវិធីបង្កើតការមិនធ្វើ Commit ចុងក្រោយ Git",
    ov: [
      "Undo the last commit the right way for your situation: keep the changes staged, keep them unstaged, throw them away (confirmed), amend, or revert when it is already pushed.",
      "មិនធ្វើ commit ចុងក្រោយតាមវិធីត្រឹមត្រូវសម្រាប់ស្ថានភាពរបស់អ្នក៖ រក្សាក្នុង stage មិន stage បោះបង់ (បានបញ្ជាក់) amend ឬ revert ពេល push រួច។",
    ],
    opts: [
      se(
        "mode",
        ["keep-staged", "keep-unstaged", "discard", "amend", "pushed"],
        "keep-staged",
        "What to do with the changes of that commit.",
        "អ្វីដែលត្រូវធ្វើជាមួយការផ្លាស់ប្តូរនៃ commit នោះ។",
      ),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [{ mode: "keep-staged" }, { mode: "discard", confirm: true }],
    run: (o) => {
      const m = S(o, "mode", "keep-staged");
      const look = section(o, "Read-only: the commit you are undoing", [G(o, "show", "--stat", "HEAD")]);
      if (m === "pushed")
        return out(
          [look, section(o, "Already pushed: add a commit that undoes it", [G(o, "revert", "HEAD")])].join("\n"),
          "undo-commit.sh",
          {},
        );
      if (m === "amend")
        return out(
          [
            look,
            section(o, "Change the commit instead of removing it", [G(o, "add", "<files>"), G(o, "commit", "--amend")]),
            note(o, "if it was pushed, the next push needs --force-with-lease"),
          ].join("\n"),
          "undo-commit.sh",
          {},
        );
      if (m === "discard")
        return out(
          [
            look,
            destructive({
              warn: "reset --hard deletes the commit's changes from your files.",
              recover: "git reflog (the commit stays for ~90 days)",
              preview: [G(o, "status", "--short")],
              backup: [G(o, "branch", "backup/last-commit")],
              command: [G(o, "reset", "--hard", "HEAD~1")],
              confirm: o.bool("confirm"),
            }),
          ].join("\n"),
          "undo-commit.sh",
          {},
        );
      return out(
        [
          look,
          section(o, m === "keep-staged" ? "Undo the commit, keep changes staged" : "Undo the commit, keep changes unstaged", [
            G(o, "reset", m === "keep-staged" ? "--soft" : "--mixed", "HEAD~1"),
          ]),
          note(o, "undo this: git reset --soft ORIG_HEAD"),
        ].join("\n"),
        "undo-commit.sh",
        {},
      );
    },
  }),

  "git-undo-local-changes-generator": mk({
    kind: "gen",
    refs: RT,
    kh: "កម្មវិធីបង្កើតការមិនធ្វើការផ្លាស់ប្តូរមូលដ្ឋាន Git",
    ov: [
      "Discard local changes safely: one file, all tracked files, or untracked files (git clean). Destructive forms need confirmation, a dry run and a stash backup first.",
      "បោះបង់ការផ្លាស់ប្តូរមូលដ្ឋានដោយសុវត្ថិភាព៖ ឯកសារមួយ ឯកសារតាមដានទាំងអស់ ឬឯកសារមិនតាមដាន (git clean)។ ទម្រង់បំផ្លាញត្រូវការការបញ្ជាក់ dry run និងការបម្រុង stash មុន។",
    ],
    opts: [
      se("scope", ["file", "tracked", "untracked", "everything"], "tracked", "What to discard.", "អ្វីដែលត្រូវបោះបង់។"),
      PATH,
      bo(
        "ignored",
        false,
        "Also remove ignored files (clean -x): can delete .env and build caches.",
        "លុបឯកសារដែលមិនអើពើផងដែរ (clean -x)៖ អាចលុប .env និងឃ្លាំងសម្ងាត់។",
      ),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [{ scope: "tracked" }, { scope: "everything", confirm: true }],
    run: (o) => {
      const scope = S(o, "scope", "tracked");
      const p = pathOpt(o, "path", "src/app.js");
      const cmds: string[] = [];
      if (scope === "file") cmds.push(G(o, "restore", "--", p));
      if (scope === "tracked" || scope === "everything") cmds.push(G(o, "restore", "--staged", "--worktree", "--", "."));
      if (scope === "untracked" || scope === "everything") cmds.push(G(o, "clean", "-fd", ...(o.bool("ignored") ? ["-x"] : [])));
      return out(
        destructive({
          warn: `Discarding ${scope} changes is permanent for anything not committed.${o.bool("ignored") ? " -x also removes ignored files such as .env and local config." : ""}`,
          recover: "stash backup below (tracked and untracked files)",
          preview: [
            G(o, "status", "--short"),
            G(o, "diff", "--stat"),
            ...(scope === "untracked" || scope === "everything" ? [G(o, "clean", "-nd", ...(o.bool("ignored") ? ["-x"] : []))] : []),
          ],
          backup: [G(o, "stash", "push", "--include-untracked", "-m", "before-discard")],
          command: cmds,
          confirm: o.bool("confirm"),
        }),
        "undo-local.sh",
        {},
      );
    },
  }),

  ...recoveryMore,
});

export { CONFIRM_PUSH, nu, refOpt };
