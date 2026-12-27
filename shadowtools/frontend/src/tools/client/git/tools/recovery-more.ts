/* Git Tools module recovery (agent B): guides, the command builder and the risk tools. Part 2 of 2. */
import { SHELL_OPT } from "../core/b-hist";
import {
  assess,
  bo,
  destructive,
  G,
  inp,
  mk,
  need,
  note,
  out,
  parseCommand,
  refOpt,
  revOpt,
  S,
  section,
  se,
  table,
  tx,
  type GitTool,
} from "../core/b-kit";

const RF = ["git-reflog", "git-reset", "pro-git"] as const;
const CONFIRM = bo("confirm", false, "I understand: show the destructive command.", "ខ្ញុំយល់ហើយ៖ បង្ហាញពាក្យបញ្ជាដែលបំផ្លាញ។");
const BR = tx("branch", "main", "The branch you are working on.", "branch ដែលអ្នកកំពុងធ្វើការ។");

const SCENARIOS = [
  "undo-commit",
  "undo-pushed-commit",
  "discard-changes",
  "unstage",
  "restore-file",
  "lost-commit",
  "deleted-branch",
  "detached-head",
  "bad-merge",
  "bad-rebase",
  "bad-reset",
  "dropped-stash",
] as const;

export const recoveryMore: Record<string, GitTool> = {
  "git-undo-merge-guide-generator": mk({
    kind: "gen",
    refs: ["git-merge", "git-revert", "git-reflog"],
    kh: "មគ្គុទ្ទេសក៍មិនធ្វើ Git Merge",
    ov: [
      "How to undo a merge: still in progress (abort), finished locally (reset to ORIG_HEAD), or pushed (revert -m 1), each with checks first.",
      "របៀបមិនធ្វើ merge៖ កំពុងដំណើរការ (abort) បានបញ្ចប់នៅមូលដ្ឋាន (reset ទៅ ORIG_HEAD) ឬ push រួច (revert -m 1) ជាមួយការពិនិត្យមុន។",
    ],
    opts: [
      se("state", ["in-progress", "finished-local", "pushed"], "finished-local", "Where the merge is.", "merge នៅទីណា។"),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [{ state: "in-progress" }, { state: "finished-local", confirm: true }],
    run: (o) => {
      const st = S(o, "state", "finished-local");
      if (st === "in-progress")
        return out([section(o, "Merge stopped on conflicts", [G(o, "status"), G(o, "merge", "--abort")])].join("\n"), "undo-merge.sh", {});
      if (st === "pushed")
        return out(
          section(o, "Pushed: never rewrite shared history, revert the merge", [
            G(o, "show", "--format=%P", "--no-patch", "<merge-sha>"),
            G(o, "revert", "-m", "1", "<merge-sha>"),
            G(o, "push"),
          ]) + `\n${note(o, "to merge the same branch again later, first revert this revert")}`,
          "undo-merge.sh",
          {},
        );
      return out(
        [
          section(o, "Read-only: is the merge the last thing you did?", [G(o, "log", "--oneline", "--graph", "-6"), G(o, "reflog", "-5")]),
          destructive({
            warn: "reset --hard ORIG_HEAD removes the merge commit and discards uncommitted changes.",
            recover: "git reflog keeps the merge commit for ~90 days",
            preview: [G(o, "diff", "--stat", "ORIG_HEAD", "HEAD"), G(o, "status", "--short")],
            backup: [G(o, "branch", "backup/with-merge")],
            command: [G(o, "reset", "--hard", "ORIG_HEAD")],
            confirm: o.bool("confirm"),
          }),
          note(o, "ORIG_HEAD is overwritten by the next reset/merge/rebase: use HEAD~1 (first parent) if other commands ran since"),
        ].join("\n"),
        "undo-merge.sh",
        {},
      );
    },
  }),

  "git-undo-rebase-guide-generator": mk({
    kind: "gen",
    refs: ["git-rebase", "git-reflog", "git-reset"],
    kh: "មគ្គុទ្ទេសក៍មិនធ្វើ Git Rebase",
    ov: [
      "Go back to where the branch was before a rebase using ORIG_HEAD or the reflog, with the usual checks first.",
      "ត្រឡប់ទៅកន្លែងដែល branch នៅមុន rebase ដោយប្រើ ORIG_HEAD ឬ reflog ជាមួយការពិនិត្យធម្មតាមុន។",
    ],
    opts: [BR, CONFIRM, SHELL_OPT],
    s: [{ branch: "feature/login" }, { branch: "main", confirm: true }],
    run: (o) => {
      const br = refOpt(o, "branch", "main");
      return out(
        [
          section(o, "Find the pre-rebase state (read-only)", [
            G(o, "reflog", "show", br, "-20"),
            note(o, "look for the entry just before 'rebase (start)' or 'rebase: checkout'"),
          ]),
          section(o, "Compare before you move", [G(o, "range-diff", `${br}@{1}...${br}`), G(o, "diff", "--stat", `${br}@{1}`, br)]),
          destructive({
            warn: "Moving the branch back drops the rebased commits from the branch and discards uncommitted work.",
            recover: "the rebased tip stays in the reflog",
            preview: [G(o, "log", "--oneline", `${br}@{1}`, "-5")],
            backup: [G(o, "branch", "backup/after-rebase", br)],
            command: [G(o, "reset", "--hard", "ORIG_HEAD"), note(o, `or, if other commands ran since: git reset --hard ${br}@{N}`)],
            confirm: o.bool("confirm"),
          }),
        ].join("\n"),
        "undo-rebase.sh",
        {},
      );
    },
  }),

  "git-undo-cherry-pick-guide-generator": mk({
    kind: "gen",
    refs: ["git-cherry-pick", "git-revert", "git-reset"],
    kh: "មគ្គុទ្ទេសក៍មិនធ្វើ Git Cherry-pick",
    ov: [
      "Undo a cherry-pick: abort while it is in progress, drop the commit if local, or revert it when pushed.",
      "មិនធ្វើ cherry-pick៖ abort ពេលកំពុងដំណើរការ ទម្លាក់ commit ពេលនៅមូលដ្ឋាន ឬ revert ពេល push រួច។",
    ],
    opts: [
      se("state", ["in-progress", "committed-local", "pushed"], "committed-local", "Where the cherry-pick is.", "cherry-pick នៅទីណា។"),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [{ state: "in-progress" }, { state: "committed-local", confirm: true }],
    run: (o) => {
      const st = S(o, "state", "committed-local");
      if (st === "in-progress")
        return out(section(o, "Stopped by a conflict", [G(o, "status"), G(o, "cherry-pick", "--abort")]), "undo-cherry-pick.sh", {});
      if (st === "pushed")
        return out(
          section(o, "Pushed: add an undo commit", [G(o, "revert", "<the-cherry-picked-commit>"), G(o, "push")]),
          "undo-cherry-pick.sh",
          {},
        );
      return out(
        [
          section(o, "Read-only", [G(o, "log", "--oneline", "-3")]),
          destructive({
            warn: "reset --hard HEAD~1 removes the picked commit and discards uncommitted work.",
            recover: "git reflog",
            preview: [G(o, "show", "--stat", "HEAD")],
            backup: [G(o, "branch", "backup/with-pick")],
            command: [G(o, "reset", "--hard", "HEAD~1")],
            confirm: o.bool("confirm"),
          }),
          note(o, "gentler: git reset --soft HEAD~1 keeps the changes staged"),
        ].join("\n"),
        "undo-cherry-pick.sh",
        {},
      );
    },
  }),

  "git-undo-reset-recovery-guide": mk({
    kind: "gen",
    refs: RF,
    kh: "មគ្គុទ្ទេសក៍ស្តារក្រោយ Git Reset",
    ov: [
      "Recover after a reset: committed work comes back from the reflog or ORIG_HEAD; uncommitted work lost to --hard cannot, except for staged files that git saw (dangling blobs).",
      "ស្តារក្រោយ reset៖ ការងារដែលបាន commit ត្រឡប់មកវិញពី reflog ឬ ORIG_HEAD។ ការងារដែលមិនទាន់ commit ហើយបាត់ដោយ --hard មិនអាចទេ លើកលែងឯកសារ staged ដែល git ឃើញ (dangling blob)។",
    ],
    limPlus: [
      "Never-staged edits destroyed by reset --hard are not in git at all; only an editor backup or file history can help.",
      "ការកែដែលមិនធ្លាប់ stage ហើយត្រូវបំផ្លាញដោយ reset --hard មិនមានក្នុង git ទាល់តែសោះ មានតែការបម្រុងរបស់កម្មវិធីកែ ឬប្រវត្តិឯកសារទេដែលអាចជួយ។",
    ],
    opts: [CONFIRM, SHELL_OPT],
    s: [{}, { confirm: true }],
    run: (o) =>
      out(
        [
          section(o, "1. Look (read-only)", [G(o, "reflog", "--date=relative", "-15"), G(o, "log", "--oneline", "ORIG_HEAD", "-5")]),
          section(o, "2. Keep a pointer to the old state", [G(o, "branch", "rescue/before-reset", "ORIG_HEAD")]),
          destructive({
            warn: "Moving the branch back to the old tip discards uncommitted work again.",
            recover: "the rescue branch above",
            preview: [G(o, "diff", "--stat", "HEAD", "ORIG_HEAD")],
            backup: [G(o, "stash", "push", "-u", "-m", "before-undo-reset")],
            command: [G(o, "reset", "--hard", "ORIG_HEAD")],
            confirm: o.bool("confirm"),
          }),
          section(o, "Staged-but-lost files (after reset --hard)", [
            G(o, "fsck", "--lost-found"),
            note(o, "blobs appear in .git/lost-found/other/; inspect with: git show <blob-sha>"),
          ]),
        ].join("\n"),
        "undo-reset.sh",
        {},
      ),
  }),

  "git-detached-head-recovery-generator": mk({
    kind: "gen",
    refs: ["git-switch", "git-reflog", "pro-git", "git-checkout"],
    kh: "កម្មវិធីបង្កើតការស្តារ Detached HEAD",
    ov: [
      "Saves commits made on a detached HEAD by naming them with a branch, or goes back to a branch without keeping them.",
      "រក្សាទុក commit ដែលបានធ្វើលើ detached HEAD ដោយដាក់ឈ្មោះ branch ឬត្រឡប់ទៅ branch ដោយមិនរក្សាវា។",
    ],
    opts: [
      tx("name", "rescue/detached-work", "Name of the new branch.", "ឈ្មោះ branch ថ្មី។"),
      BR,
      bo("keep", true, "Keep the commits made while detached.", "រក្សា commit ដែលបានធ្វើពេល detached។"),
      SHELL_OPT,
    ],
    s: [{ name: "rescue/detached-work" }, { keep: false, branch: "main" }],
    run: (o) => {
      const n = refOpt(o, "name", "rescue/detached-work");
      const b = refOpt(o, "branch", "main");
      return out(
        o.bool("keep", true)
          ? [
              section(o, "Read-only: are there commits that no branch has?", [
                G(o, "status"),
                G(o, "log", "--oneline", "--branches", "--not", "--decorate", "-1", "HEAD"),
                G(o, "reflog", "-10"),
              ]),
              section(o, "Keep them: put a branch on the current commit", [G(o, "switch", "-c", n)]),
              note(o, `later: git switch ${b} && git merge ${n}`),
            ].join("\n")
          : [
              section(o, "Leave without keeping the detached commits", [G(o, "switch", b)]),
              note(o, "git warns and prints the id of the left-behind tip; it stays in the reflog for ~90 days: git branch rescue <id>"),
            ].join("\n"),
        "detached-head.sh",
        {},
      );
    },
  }),

  "git-deleted-branch-recovery-generator": mk({
    kind: "gen",
    refs: RF,
    kh: "កម្មវិធីបង្កើតការស្តារ Branch ដែលបានលុប",
    ov: [
      "Brings back a deleted branch: find its last commit in the reflog (or git fsck) and recreate the branch there. Remote branches: restore from the hosting UI or any clone.",
      "នាំ branch ដែលបានលុបត្រឡប់មកវិញ៖ រក commit ចុងក្រោយក្នុង reflog (ឬ git fsck) ហើយបង្កើត branch ឡើងវិញនៅទីនោះ។ branch នៅ remote៖ ស្តារពី UI របស់ host ឬ clone ណាមួយ។",
    ],
    opts: [
      tx("branch", "feature/login", "Name of the deleted branch.", "ឈ្មោះ branch ដែលបានលុប។"),
      tx("sha", "", "The commit id if you already know it.", "commit id បើអ្នកដឹងរួចហើយ។"),
      SHELL_OPT,
    ],
    s: [{ branch: "feature/login" }, { branch: "feature/login", sha: "9f8e7d6" }],
    run: (o) => {
      const b = refOpt(o, "branch", "feature/login");
      const sha = S(o, "sha", "") ? revOpt(o, "sha", "") : "<sha>";
      return out(
        [
          ...(S(o, "sha", "")
            ? []
            : [
                section(o, "1. Find the last commit of the branch", [
                  G(o, "reflog", "--all", "--date=iso"),
                  note(o, `look for 'checkout: moving from ${b} to ...' (the id before it is the tip)`),
                  G(o, "fsck", "--lost-found", "--no-reflogs"),
                ]),
              ]),
          section(o, "2. Recreate it", [G(o, "show", "--stat", sha), G(o, "branch", b, sha)]),
          section(o, "If it also existed on the remote", [G(o, "fetch", "origin"), G(o, "switch", "-c", b, `origin/${b}`)]),
        ].join("\n"),
        "restore-branch.sh",
        {},
      );
    },
  }),

  "git-lost-stash-recovery-guide": mk({
    kind: "gen",
    refs: ["git-stash", "git-reflog", "pro-git", "git-cat-file"],
    kh: "មគ្គុទ្ទេសក៍ស្តារ Stash ដែលបាត់",
    ov: [
      "Recovers a dropped or popped stash: list dangling commits that look like stashes with git fsck, inspect them and apply the one you want.",
      "ស្តារ stash ដែលបានទម្លាក់ ឬ pop៖ រាយ commit dangling ដែលមើលទៅដូច stash ដោយ git fsck ពិនិត្យ ហើយអនុវត្តមួយដែលអ្នកចង់បាន។",
    ],
    limPlus: [
      "Works only until git gc prunes the objects (default two weeks for unreachable objects).",
      "ដំណើរការបានរហូតដល់ git gc លុបវត្ថុ (លំនាំដើមពីរសប្តាហ៍សម្រាប់វត្ថុដែលមិនអាចចូលដល់)។",
    ],
    opts: [
      tx(
        "sha",
        "",
        "Stash commit id if you saw it when dropping it (git stash drop prints it).",
        "commit id របស់ stash បើអ្នកបានឃើញពេលទម្លាក់ (git stash drop បោះពុម្ពវា)។",
      ),
      SHELL_OPT,
    ],
    s: [{}, { sha: "9f8e7d6" }],
    run: (o) => {
      const sha = S(o, "sha", "") ? revOpt(o, "sha", "") : "<sha>";
      return out(
        [
          ...(S(o, "sha", "")
            ? []
            : [
                section(o, "1. List candidate stash commits (read-only)", [
                  G(o, "fsck", "--unreachable", "--no-reflogs"),
                  note(o, "keep the 'unreachable commit <sha>' lines; a stash commit has 2 or 3 parents and a 'WIP on ...' message"),
                  G(o, "log", "--merges", "--no-walk", "--format=%h %ci %s", "<sha>"),
                ]),
              ]),
          section(o, "2. Inspect", [G(o, "show", "--stat", sha), G(o, "diff", `${sha}^1`, sha)]),
          section(o, "3. Bring it back", [
            G(o, "stash", "apply", sha),
            note(o, "or keep it as a real stash entry again:"),
            G(o, "stash", "store", "-m", "recovered stash", sha),
          ]),
        ].join("\n"),
        "recover-stash.sh",
        {},
      );
    },
  }),

  "git-unreachable-object-recovery-guide": mk({
    kind: "gen",
    refs: ["git-reflog", "git-cat-file", "pro-git"],
    kh: "មគ្គុទ្ទេសក៍ស្តារវត្ថុដែលមិនអាចចូលដល់ Git",
    ov: [
      "Finds dangling and unreachable commits, blobs and trees with git fsck and restores them, plus how to stop git gc from deleting them.",
      "រក commit blob និង tree ដែល dangling និងមិនអាចចូលដល់ដោយ git fsck ហើយស្តារវា ព្រមទាំងរបៀបបញ្ឈប់ git gc មិនឱ្យលុបវា។",
    ],
    opts: [se("type", ["commit", "blob", "tree"], "commit", "Kind of object to look for.", "ប្រភេទវត្ថុដែលត្រូវរក។"), SHELL_OPT],
    s: [{ type: "commit" }, { type: "blob" }],
    run: (o) => {
      const t = S(o, "type", "commit");
      const rec =
        t === "commit"
          ? [G(o, "show", "<sha>"), G(o, "branch", "rescue/found", "<sha>")]
          : t === "blob"
            ? [G(o, "cat-file", "-p", "<sha>")]
            : [G(o, "ls-tree", "-r", "<sha>"), G(o, "read-tree", "--prefix=recovered/", "<sha>")];
      return out(
        [
          section(o, "1. List (read-only, nothing is deleted)", [
            G(o, "fsck", "--unreachable", "--no-reflogs"),
            G(o, "fsck", "--lost-found"),
          ]),
          section(o, `2. Inspect and restore a ${t}`, rec),
          section(o, "3. Protect everything until you are done", [
            G(o, "config", "gc.auto", "0"),
            note(o, "never run git gc --prune=now or git reflog expire --expire-unreachable=now before you are finished"),
            note(o, "undo the protection afterwards: git config --unset gc.auto"),
          ]),
        ].join("\n"),
        "unreachable.sh",
        {},
      );
    },
  }),

  "git-recovery-command-builder": mk({
    kind: "gen",
    refs: RF,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្តារ Git",
    ov: [
      "Pick what went wrong (wrong commit, pushed mistake, lost branch, bad merge ...) and get the matching safe commands, checks first, destructive steps only when confirmed.",
      "ជ្រើសអ្វីដែលខុស (commit ខុស កំហុសបាន push branch បាត់ merge ខុស ...) ហើយទទួលពាក្យបញ្ជាសុវត្ថិភាពដែលត្រូវគ្នា ការពិនិត្យមុន ជំហានបំផ្លាញតែពេលបានបញ្ជាក់។",
    ],
    opts: [
      se("scenario", SCENARIOS, "undo-commit", "What went wrong.", "អ្វីដែលខុស។"),
      tx("target", "HEAD", "Commit, branch or path the scenario is about.", "commit, branch ឬផ្លូវដែលសេណារីយ៉ូនិយាយអំពី។"),
      CONFIRM,
      SHELL_OPT,
    ],
    s: [{ scenario: "undo-commit" }, { scenario: "bad-reset", target: "main", confirm: true }],
    run: (o) => {
      const sc = S(o, "scenario", "undo-commit");
      const t = revOpt(o, "target", "HEAD");
      const c = o.bool("confirm");
      const hard = (why: string, cmd: string[]) =>
        destructive({
          warn: why,
          recover: "git reflog (committed work only)",
          preview: [G(o, "status", "--short"), G(o, "reflog", "-8")],
          backup: [G(o, "branch", "backup/before-recovery")],
          command: cmd,
          confirm: c,
        });
      const plans: Record<string, string> = {
        "undo-commit": [G(o, "reset", "--soft", `${t}~1`), note(o, "keeps changes staged; if pushed use: git revert " + t)].join("\n"),
        "undo-pushed-commit": [G(o, "revert", t), G(o, "push")].join("\n"),
        "discard-changes": hard("Discards uncommitted changes in tracked files.", [G(o, "restore", "--staged", "--worktree", "--", ".")]),
        unstage: G(o, "restore", "--staged", "--", t === "HEAD" ? "." : t),
        "restore-file": [
          G(o, "restore", "--source=HEAD~1", "--", t === "HEAD" ? "<path>" : t),
          note(o, "overwrites the file: copy it first if it has edits"),
        ].join("\n"),
        "lost-commit": [G(o, "reflog", "-20"), G(o, "branch", "rescue", "<sha-from-reflog>")].join("\n"),
        "deleted-branch": [G(o, "reflog", "--all"), G(o, "branch", t === "HEAD" ? "<name>" : t, "<sha>")].join("\n"),
        "detached-head": G(o, "switch", "-c", "rescue/detached"),
        "bad-merge": hard("Removes the merge commit and discards uncommitted work.", [G(o, "reset", "--hard", "ORIG_HEAD")]),
        "bad-rebase": hard("Moves the branch back to before the rebase.", [G(o, "reset", "--hard", "ORIG_HEAD")]),
        "bad-reset": hard("Moves the branch back to the pre-reset tip.", [G(o, "reset", "--hard", "ORIG_HEAD")]),
        "dropped-stash": [G(o, "fsck", "--unreachable", "--no-reflogs"), G(o, "stash", "apply", "<sha>")].join("\n"),
      };
      return out(
        [
          note(o, `Scenario: ${sc}`),
          section(o, "Look first", [G(o, "status"), G(o, "reflog", "-8")]),
          section(o, "Recover", [plans[sc] ?? ""]),
        ].join("\n"),
        "recovery.sh",
        {},
      );
    },
  }),

  "git-recovery-impact-analyzer": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-reflog", "git-reset", "git-clean", "pro-git"],
    kh: "កម្មវិធីវិភាគផលប៉ះពាល់នៃការស្តារ Git",
    ov: [
      "For a git command you are about to run, says what it changes, whether the result can be recovered (reflog, only the stash, not at all) and the safe preview to run first.",
      "សម្រាប់ពាក្យបញ្ជា git ដែលអ្នកនឹងរត់ ប្រាប់ថាវាផ្លាស់ប្តូរអ្វី តើលទ្ធផលអាចស្តារបានទេ (reflog តែ stash មិនអាច) និងការមើលជាមុនដែលត្រូវរត់មុន។",
    ],
    opts: [
      inp("One git command, for example: git reset --hard HEAD~3", "ពាក្យបញ្ជា git មួយ ឧទាហរណ៍៖ git reset --hard HEAD~3"),
      se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the command is written for.", "សែលដែលពាក្យបញ្ជាត្រូវបានសរសេរសម្រាប់។"),
    ],
    s: [{ input: "git reset --hard HEAD~3" }, { input: "git clean -fdx" }],
    run: (o, text) => {
      const line =
        need(text)
          .split(/\r?\n/)
          .find((l) => l.trim()) ?? "";
      const p = parseCommand(line, o.choice("shell", ["bash", "powershell", "cmd"] as const, "bash"));
      if (!p.ok) return out(`Cannot read the command: ${p.error}`, "impact.txt", { ok: false });
      const f = assess(p);
      const sub = p.sub;
      const recov: Record<string, [string, string]> = {
        reset: [
          "Branch pointer and index; with --hard also tracked files in the working tree.",
          "Committed work: yes (reflog / ORIG_HEAD). Uncommitted tracked edits after --hard: no.",
        ],
        clean: ["Deletes untracked files (and with -x ignored files).", "No: the files were never in git."],
        checkout: ["Switches branch, or with paths overwrites files.", "Path overwrites of uncommitted edits: no."],
        restore: ["Overwrites working tree or index files.", "Uncommitted edits: no. Staged content: only as a dangling blob."],
        rebase: ["Rewrites the commits of the branch.", "Yes: ORIG_HEAD and the reflog hold the old tip."],
        branch: ["Creates, renames or deletes branch names.", "Deleted branch: yes via reflog while it has not expired."],
        push: ["Updates the remote.", "Depends on the remote; a force push removes remote commits for others."],
        stash: ["Saves or drops your uncommitted work.", "Dropped stash: yes with git fsck until gc."],
        gc: ["Prunes unreachable objects.", "No once pruned."],
        reflog: ["Edits the safety net itself.", "No."],
        "filter-branch": ["Rewrites every commit.", "Only from a backup clone."],
        "filter-repo": ["Rewrites every commit.", "Only from a backup clone."],
      };
      const [what, can] = recov[sub] ?? ["See the manual for this command.", "Unknown: assume not recoverable until you have checked."];
      const prev: Record<string, string> = {
        reset: "git status && git log --oneline <target>..HEAD",
        clean: "git clean -nd",
        checkout: "git diff",
        restore: "git diff",
        rebase: "git log --oneline <base>..HEAD",
        branch: "git branch -vv",
        push: "git push --dry-run",
        stash: "git stash list",
        gc: "git count-objects -vH",
      };
      return out(
        [
          `Command: ${p.tokens.join(" ")}`,
          `Subcommand: ${sub}`,
          "",
          `Changes: ${what}`,
          `Recoverable: ${can}`,
          `Preview first: ${prev[sub] ?? "git status"}`,
          "",
          ...(f.length ? ["Findings", ...f.map((x) => `  [${x.severity}] ${x.text}`)] : ["No special risk found by the checks."]),
        ].join("\n"),
        "impact.txt",
        { findings: f.length },
      );
    },
  }),

  "git-destructive-command-warning-tool": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-reset", "git-clean", "git-reflog", "git-push"],
    kh: "ឧបករណ៍ព្រមានពាក្យបញ្ជា Git ដែលបំផ្លាញ",
    ov: [
      "Scans pasted commands or a whole script and flags destructive ones (reset --hard, push --force, clean -f, branch -D, filter-branch, gc --prune=now, reflog expire) with a safer alternative for each.",
      "ស្កេនពាក្យបញ្ជា ឬស្គ្រីបទាំងមូលដែលបានបិទភ្ជាប់ ហើយដាក់ទង់ពាក្យបញ្ជាដែលបំផ្លាញ (reset --hard, push --force, clean -f, branch -D, filter-branch, gc --prune=now, reflog expire) ជាមួយជម្រើសសុវត្ថិភាពជាងសម្រាប់នីមួយៗ។",
    ],
    limPlus: [
      "Static text check: it does not run anything and cannot see aliases, shell functions or variables.",
      "ការពិនិត្យអត្ថបទឋិតិវន្ត៖ វាមិនរត់អ្វីទេ ហើយមើលមិនឃើញ alias មុខងារសែល ឬអថេរ។",
    ],
    opts: [inp("Commands, one per line (comments and blank lines are ignored).", "ពាក្យបញ្ជា មួយក្នុងមួយបន្ទាត់ (មតិ និងបន្ទាត់ទទេត្រូវបានមិនអើពើ)។")],
    s: [
      { input: "git fetch\ngit reset --hard origin/main\ngit push --force origin main\ngit clean -fdx\n" },
      { input: "git status\ngit log --oneline\ngit branch -D old-feature\n" },
    ],
    run: (_o, text) => {
      const alt: Record<string, string> = {
        "reset-hard": "git stash push -u first, or git reset --keep <target>",
        "push-force": "git push --force-with-lease --force-if-includes",
        "push-plus": "git push --force-with-lease",
        clean: "git clean -nd first (dry run), then without -x",
        "branch-D": "git branch -d (refuses unmerged work) or tag the tip first",
        rewrite: "work on a mirror clone: git clone --mirror",
        "prune-now": "let git gc expire objects by default",
        reflog: "do not expire the reflog; it is your undo history",
        "push-delete": "ask the owner; git push --dry-run first",
        "stash-drop": "git stash show -p first; git stash apply instead of pop",
        "stash-clear": "git stash list first",
      };
      const rows: (string | number)[][] = [];
      let n = 0;
      for (const raw of need(text).split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        n += 1;
        const p = parseCommand(line);
        for (const f of assess(p).filter((x) => x.severity !== "info"))
          rows.push([n, line.slice(0, 60), f.severity, alt[f.id] ?? "run a read-only preview first (git status, --dry-run)"]);
      }
      const danger = rows.filter((r) => r[2] === "danger").length;
      return out(
        [
          `${n} command(s) scanned, ${rows.length} finding(s), ${danger} dangerous`,
          "",
          rows.length ? table(["#", "Command", "Level", "Safer way"], rows) : "Nothing destructive was found.",
        ].join("\n"),
        "warnings.txt",
        { findings: rows.length, danger },
      );
    },
  }),

  "git-reset-vs-revert-comparison": mk({
    kind: "calc",
    input: false,
    refs: ["git-reset", "git-revert", "git-reset-demystified"],
    kh: "ការប្រៀបធៀប Git Reset និង Git Revert",
    ov: [
      "Side by side: reset (soft, mixed, hard) versus revert, what each changes (history, index, files), safety for pushed work and how to undo each.",
      "ប្រៀបធៀបគ្នា៖ reset (soft, mixed, hard) ទល់នឹង revert អ្វីដែលនីមួយៗផ្លាស់ប្តូរ (ប្រវត្តិ index ឯកសារ) សុវត្ថិភាពសម្រាប់ការងារដែលបាន push និងរបៀបមិនធ្វើនីមួយៗ។",
    ],
    opts: [se("detail", ["table", "when"], "table", "Comparison table or a when-to-use guide.", "តារាងប្រៀបធៀប ឬមគ្គុទ្ទេសក៍ពេលប្រើ។")],
    s: [{ detail: "table" }, { detail: "when" }],
    run: (o) => {
      if (S(o, "detail", "table") === "when")
        return out(
          [
            "Use reset when",
            "  - the commits exist only on your machine",
            "  - you want to redo, combine or drop local commits",
            "",
            "Use revert when",
            "  - the commits are pushed or shared",
            "  - you need an audit trail: the undo is itself a commit",
            "",
            "Never use reset --hard on a shared branch followed by a force push without --force-with-lease and a heads-up to the team.",
          ].join("\n"),
          "reset-vs-revert.txt",
          {},
        );
      return out(
        table(
          ["Command", "Moves branch", "Index", "Working files", "History", "Safe if pushed", "Undo"],
          [
            ["reset --soft", "yes", "kept", "kept", "rewritten", "no", "reset --soft ORIG_HEAD"],
            ["reset --mixed", "yes", "reset", "kept", "rewritten", "no", "reset ORIG_HEAD"],
            ["reset --hard", "yes", "reset", "OVERWRITTEN", "rewritten", "no", "reset --hard ORIG_HEAD (committed work only)"],
            ["revert", "adds a commit", "updated", "updated", "added to", "yes", "revert the revert"],
          ],
        ),
        "reset-vs-revert.txt",
        {},
      );
    },
  }),
};
