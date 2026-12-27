/* The 39 command definitions behind the "Git ... Command Generator" tools: modes, positionals, flags, destructive guards and two samples each.
 * Flags are validated against `git <sub> -h` and real runs in __tests__/a-commands-real.test.ts. */
import { bo, se, tx, nu } from "./git-common";
import type { CmdDef, Danger, Mode, Vals } from "./git-gen";

const A = (...a: string[]): string[] => a;
const rev = (v: Vals, k: string, d = "HEAD") => v.s(k) || d;

const PUSH: Mode = {
  id: "",
  pos: ["remote", "branch"],
  flags: [
    "--set-upstream",
    "--tags",
    "--follow-tags",
    "--delete",
    "--dry-run",
    "--atomic",
    "--no-verify",
    "--prune",
    "--mirror",
    "--all",
    "--verbose",
    "--quiet",
    "--push-option=",
  ],
  extraOpts: [
    bo(
      "forceWithLease",
      false,
      "Overwrite the remote branch only if it still points where you expect (replaces the unsafe --force; --force is never generated).",
      "សរសេរជាន់ remote branch តែនៅពេលវានៅតែចង្អុលទៅកន្លែងដែលអ្នកសង្ឃឹម (ជំនួស --force ដែលមិនសុវត្ថិភាព; --force មិនត្រូវបានបង្កើតឡើយ)។",
    ),
    tx(
      "expect",
      "",
      "Expected remote value for --force-with-lease, for example origin/feature (empty uses the remote-tracking branch).",
      "តម្លៃ remote ដែលរំពឹងសម្រាប់ --force-with-lease ឧទាហរណ៍ origin/feature (ទទេប្រើ remote-tracking branch)។",
    ),
    bo(
      "forceIfIncludes",
      true,
      "Add --force-if-includes (Git 2.30+) so the lease is also checked against what you fetched.",
      "បន្ថែម --force-if-includes (Git 2.30+) ដើម្បីពិនិត្យ lease ជាមួយអ្វីដែលអ្នកបាន fetch។",
    ),
  ],
  extra: (v) =>
    v.b("forceWithLease")
      ? [
          v.s("branch") && v.s("expect") ? `--force-with-lease=${v.s("branch")}:${v.s("expect")}` : "--force-with-lease",
          ...(v.b("forceIfIncludes") ? ["--force-if-includes"] : []),
        ]
      : [],
  dry: ["--dry-run"],
  danger: (v) => {
    const remote = rev(v, "remote", "origin");
    const br = v.s("branch");
    const what: string[] = [];
    if (v.b("forceWithLease")) what.push("overwrites remote history");
    if (v.b("delete")) what.push("deletes a remote branch or tag");
    if (v.b("mirror")) what.push("mirrors every ref and deletes remote refs missing locally");
    if (v.b("prune")) what.push("removes remote refs without a local counterpart");
    if (!what.length) return null;
    return {
      warn: `This push ${what.join(" and ")}. Teammates who pulled the old commits must reset their branches; recovery needs someone who still has them.`,
      preview: [
        A("fetch", remote),
        A("log", "--oneline", br ? `${remote}/${br}..${br}` : "@{upstream}..HEAD"),
        A("push", "--dry-run", ...(br ? [remote, br] : [remote])),
      ],
      backup: [A("branch", `backup/${br || "pre-push"}`, br || "HEAD"), A("bundle", "create", "pre-push.bundle", "--all")],
      recover: "git reflog on a clone that had the old tip, then push it back; ask the host (GitHub/GitLab) support if nobody has it.",
    } as Danger;
  },
  notes: ["Plain --force is intentionally not generated; never force-push a protected branch."],
};

const RESET_BACKUP = (target: string): string[][] => [
  A("branch", "backup/before-reset", "HEAD"),
  A("stash", "push", "--include-untracked", "--message", `before reset to ${target}`),
];

export const CMDS: Record<string, CmdDef> = {
  init: {
    sub: "init",
    en: "create an empty repository (or reinitialize one)",
    kh: "បង្កើត repository ទទេ",
    ref: "git-init",
    modes: [
      {
        id: "",
        pos: ["directory"],
        flags: ["--bare", "--initial-branch=", "--object-format=sha1|sha256", "--shared", "--template=", "--separate-git-dir=", "--quiet"],
        notes: ["--initial-branch needs Git 2.28+."],
      },
    ],
    samples: [
      { directory: "my-project", initialBranch: "main" },
      { directory: "/srv/git/app.git", bare: true, initialBranch: "main", shared: true, shell: "bash" },
    ],
  },
  clone: {
    sub: "clone",
    en: "copy a repository into a new directory",
    kh: "ចម្លង repository ទៅថតថ្មី",
    ref: "git-clone",
    modes: [
      {
        id: "",
        pos: ["url!", "directory"],
        flags: [
          "--branch=",
          "--depth=#",
          "--single-branch",
          "--recurse-submodules",
          "--shallow-submodules",
          "--filter=",
          "--bare",
          "--mirror",
          "--no-checkout",
          "--origin=",
          "--sparse",
          "--no-tags",
          "--jobs=#",
          "--quiet",
        ],
        notes: ["--filter needs a server with partial clone support."],
      },
    ],
    samples: [
      { url: "https://github.com/example/app.git" },
      {
        url: "git@github.com:example/app.git",
        directory: "app",
        branch: "develop",
        depth: 1,
        singleBranch: true,
        filter: "blob:none",
        recurseSubmodules: true,
      },
    ],
  },
  add: {
    sub: "add",
    en: "stage files for the next commit",
    kh: "ដាក់ឯកសារចូល staging សម្រាប់ commit បន្ទាប់",
    ref: "git-add",
    modes: [
      {
        id: "",
        pos: ["paths"],
        flags: [
          "--all",
          "--update",
          "--patch",
          "--intent-to-add",
          "--dry-run",
          "--verbose",
          "--force",
          "--interactive",
          "--ignore-errors",
          "--renormalize",
        ],
        dry: ["--dry-run"],
        notes: ["--force also adds files that .gitignore excludes: check them with git status first."],
      },
    ],
    samples: [{ paths: "src/app.ts\nREADME.md" }, { patch: true, paths: "src", verbose: true }],
  },
  commit: {
    sub: "commit",
    en: "record staged changes as a new commit",
    kh: "កត់ត្រាការផ្លាស់ប្តូរ staged ជា commit ថ្មី",
    ref: "git-commit",
    modes: [
      {
        id: "",
        pos: ["paths"],
        flags: [
          "--message=",
          "--all",
          "--amend",
          "--no-edit",
          "--signoff",
          "--gpg-sign",
          "--no-verify",
          "--allow-empty",
          "--author=",
          "--date=",
          "--dry-run",
          "--fixup=",
          "--verbose",
          "--quiet",
          "--reset-author",
        ],
        dry: ["--dry-run"],
        notes: [
          "Blank lines in the message become separate -m paragraphs (subject, then body).",
          "--amend rewrites the last commit; do not amend a commit that is already pushed to a shared branch.",
        ],
      },
    ],
    samples: [
      { message: "fix: handle empty input" },
      { message: "feat(parser): add range support\n\nAccept a..b ranges in the filter.", signoff: true, gpgSign: true, all: true },
    ],
  },
  push: {
    sub: "push",
    en: "update a remote branch with your commits",
    kh: "ធ្វើបច្ចុប្បន្នភាព remote branch ដោយ commit របស់អ្នក",
    ref: "git-push",
    modes: [PUSH],
    samples: [
      { remote: "origin", branch: "main", setUpstream: true },
      { remote: "origin", branch: "feature/login", forceWithLease: true, expect: "origin/feature/login", confirm: true },
    ],
  },
  pull: {
    sub: "pull",
    en: "fetch from a remote and integrate the changes",
    kh: "ទាញពី remote ហើយបញ្ចូលការផ្លាស់ប្តូរ",
    ref: "git-pull",
    modes: [
      {
        id: "",
        pos: ["remote", "branch"],
        flags: [
          "--rebase=false|true|merges|interactive",
          "--ff-only",
          "--no-ff",
          "--autostash",
          "--prune",
          "--tags",
          "--all",
          "--depth=#",
          "--verbose",
          "--quiet",
          "--no-commit",
          "--squash",
        ],
        notes: ["pull --rebase rewrites your unpushed local commits; --ff-only refuses anything that is not a fast-forward."],
      },
    ],
    samples: [
      { remote: "origin", branch: "main", ffOnly: true },
      { rebase: "merges", autostash: true, prune: true },
    ],
  },
  fetch: {
    sub: "fetch",
    en: "download objects and refs from a remote",
    kh: "ទាញយក object និង ref ពី remote",
    ref: "git-fetch",
    modes: [
      {
        id: "",
        pos: ["remote"],
        flags: [
          "--all",
          "--prune",
          "--prune-tags",
          "--tags",
          "--no-tags",
          "--depth=#",
          "--unshallow",
          "--dry-run",
          "--jobs=#",
          "--verbose",
          "--quiet",
          "--filter=",
        ],
        dry: ["--dry-run"],
      },
    ],
    samples: [
      { remote: "origin", prune: true },
      { all: true, tags: true, jobs: 4, dryRun: true },
    ],
  },
  status: {
    sub: "status",
    en: "show the working tree state",
    kh: "បង្ហាញស្ថានភាពនៃ working tree",
    ref: "git-status",
    modes: [
      {
        id: "",
        pos: ["paths"],
        flags: [
          "--short",
          "--branch",
          "--porcelain=v1|v2",
          "--long",
          "--ignored",
          "--untracked-files=no|normal|all",
          "--show-stash",
          "--verbose",
        ],
      },
    ],
    samples: [
      { short: true, branch: true },
      { porcelain: "v2", untrackedFiles: "all", ignored: true, branch: true },
    ],
  },
  log: {
    sub: "log",
    en: "show the commit history",
    kh: "បង្ហាញប្រវត្តិ commit",
    ref: "git-log",
    modes: [
      {
        id: "",
        pos: ["revisions", "paths"],
        flags: [
          "--oneline",
          "--graph",
          "--decorate",
          "--all",
          "--stat",
          "--numstat",
          "--shortstat",
          "--name-only",
          "--name-status",
          "--patch",
          "--max-count=#",
          "--since=",
          "--until=",
          "--author=",
          "--committer=",
          "--grep=",
          "--merges",
          "--no-merges",
          "--first-parent",
          "--follow",
          "--reverse",
          "--date=iso-strict|iso|short|relative|raw|unix|human|local",
          "--pretty=",
          "--abbrev-commit",
          "--topo-order",
          "--skip=#",
          "-S=:pickaxe",
          "-G=:pickaxeRegex",
        ],
        notes: ["--follow works for a single file path only."],
      },
    ],
    samples: [
      { oneline: true, graph: true, decorate: true, maxCount: 20 },
      { since: "2026-01-01", author: "alice", stat: true, noMerges: true, revisions: "main..feature/login", paths: "src" },
    ],
  },
  diff: {
    sub: "diff",
    en: "show changes between commits, the index and the working tree",
    kh: "បង្ហាញការផ្លាស់ប្តូររវាង commit, index និង working tree",
    ref: "git-diff",
    modes: [
      {
        id: "",
        pos: ["revisions", "paths"],
        flags: [
          "--staged",
          "--stat",
          "--numstat",
          "--shortstat",
          "--name-only",
          "--name-status",
          "--check",
          "--word-diff",
          "--ignore-all-space",
          "--ignore-space-change",
          "--unified=#",
          "--minimal",
          "--patience",
          "--histogram",
          "--find-renames",
          "--diff-filter=",
          "--no-index",
          "--summary",
          "--exit-code",
          "--binary",
          "--quiet",
        ],
        notes: ["main...feature (three dots) compares the feature branch with its merge base; main..feature compares tips."],
      },
    ],
    samples: [
      { staged: true, stat: true },
      { revisions: "main...feature", nameStatus: true, findRenames: true, ignoreAllSpace: true, paths: "src" },
    ],
  },
  show: {
    sub: "show",
    en: "show a commit, tag or file at a revision",
    kh: "បង្ហាញ commit, tag ឬឯកសារនៅ revision មួយ",
    ref: "git-show",
    modes: [
      {
        id: "",
        pos: ["revision", "paths"],
        flags: ["--stat", "--name-only", "--name-status", "--pretty=", "--no-patch", "--oneline", "--numstat", "--shortstat"],
      },
    ],
    samples: [
      { revision: "HEAD", stat: true },
      { revision: "v1.0.0", noPatch: true, pretty: "fuller" },
    ],
  },
  branch: {
    sub: "branch",
    en: "list, create, rename or delete branches",
    kh: "រាយ បង្កើត ប្តូរឈ្មោះ ឬលុប branch",
    ref: "git-branch",
    modes: [
      {
        id: "list",
        pos: ["pattern"],
        flags: ["--all", "--remotes", "--merged=:merged", "--no-merged=:noMerged", "--contains=", "--sort=", "--show-current"],
        extraOpts: [
          se(
            "verbose",
            ["none", "-v", "-vv"],
            "none",
            "Verbosity: -v shows the last commit, -vv also the upstream.",
            "ភាពលម្អិត៖ -v បង្ហាញ commit ចុងក្រោយ -vv បង្ហាញ upstream ផងដែរ។",
          ),
        ],
        extra: () => [],
      },
      { id: "create", pos: ["branch!", "startPoint"], flags: ["--track", "--no-track"] },
      { id: "rename", words: ["--move"], pos: ["branch!", "newName!"] },
      { id: "copy", words: ["--copy"], pos: ["branch!", "newName!"] },
      {
        id: "delete",
        words: ["--delete"],
        pos: ["branch!"],
        flags: ["--force"],
        danger: (v, p): Danger | null =>
          v.b("force")
            ? {
                warn: `branch --delete --force removes "${p.branch}" even if its commits exist nowhere else. Anything not merged is only reachable through the reflog for about 30 to 90 days.`,
                preview: [
                  A("branch", "--merged", "main"),
                  A("log", "--oneline", `main..${p.branch}`),
                  A("branch", "--verbose", "--list", p.branch),
                ],
                backup: [A("branch", `backup/${p.branch}`, p.branch), A("rev-parse", p.branch)],
                recover: `git branch ${p.branch} <hash printed by git rev-parse>, or find it in git reflog.`,
              }
            : null,
        notes: [
          "Without --force Git deletes only fully merged branches (like -d). A remote branch needs git push <remote> --delete <branch>.",
        ],
      },
      { id: "set-upstream", pos: ["branch"], flags: ["--set-upstream-to=:upstream"] },
      { id: "unset-upstream", words: ["--unset-upstream"], pos: ["branch"] },
    ],
    samples: [
      { mode: "create", branch: "feature/login", startPoint: "main" },
      { mode: "delete", branch: "feature/old", force: true, confirm: true },
    ],
  },
  checkout: {
    sub: "checkout",
    en: "switch branches or restore files (older all-in-one command)",
    kh: "ប្តូរ branch ឬស្តារឯកសារ (ពាក្យបញ្ជាចាស់ទាំងអស់ក្នុងមួយ)",
    ref: "git-checkout",
    modes: [
      {
        id: "switch",
        pos: ["branch!"],
        flags: ["--force"],
        danger: (v) =>
          v.b("force")
            ? {
                warn: "checkout --force throws away uncommitted changes in tracked files.",
                preview: [A("status", "--short"), A("diff", "--stat")],
                backup: [A("stash", "push", "--include-untracked", "--message", "before forced checkout")],
                recover: "git stash pop restores them from the backup stash.",
              }
            : null,
      },
      {
        id: "create",
        words: ["-b"],
        pos: ["branch!", "startPoint"],
        flags: ["--track"],
        notes: ["Prefer git switch --create on Git 2.23+."],
      },
      { id: "detach", words: ["--detach"], pos: ["revision!"] },
      {
        id: "paths",
        pos: ["revision", "paths!"],
        danger: (v, p) => ({
          warn: `checkout of paths overwrites ${p.paths} in the working tree (and index) with the version from ${v.s("revision") || "the index"}: uncommitted edits to those files are lost.`,
          preview: [
            A(
              "status",
              "--short",
              "--",
              ...p.paths
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean),
            ),
            A(
              "diff",
              "--stat",
              "--",
              ...p.paths
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean),
            ),
          ],
          backup: [
            A(
              "stash",
              "push",
              "--message",
              "before checkout of paths",
              "--",
              ...p.paths
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean),
            ),
          ],
          recover: "git stash pop brings the edits back.",
        }),
        notes: ["Prefer git restore --source <rev> -- <paths> on Git 2.23+."],
      },
    ],
    samples: [
      { mode: "create", branch: "feature/x", startPoint: "main" },
      { mode: "paths", revision: "HEAD", paths: "src/app.ts", confirm: true },
    ],
  },
  switch: {
    sub: "switch",
    en: "switch branches",
    kh: "ប្តូរ branch",
    ref: "git-switch",
    modes: [
      {
        id: "switch",
        pos: ["branch!"],
        flags: ["--discard-changes", "--guess"],
        needs: "2.23",
        danger: (v) =>
          v.b("discardChanges")
            ? {
                warn: "switch --discard-changes throws away uncommitted changes in tracked files.",
                preview: [A("status", "--short"), A("diff", "--stat")],
                backup: [A("stash", "push", "--include-untracked", "--message", "before switch --discard-changes")],
                recover: "git stash pop restores them from the backup stash.",
              }
            : null,
      },
      { id: "create", words: ["--create"], pos: ["branch!", "startPoint"], flags: ["--track", "--no-track"], needs: "2.23" },
      { id: "detach", words: ["--detach"], pos: ["revision!"], needs: "2.23" },
      {
        id: "orphan",
        words: ["--orphan"],
        pos: ["branch!"],
        needs: "2.23",
        notes: ["An orphan branch starts with no history; tracked files stay staged until you remove them."],
      },
    ],
    samples: [
      { mode: "create", branch: "feature/x" },
      { mode: "switch", branch: "main", discardChanges: true, confirm: true },
    ],
  },
  restore: {
    sub: "restore",
    en: "restore working tree files or unstage changes",
    kh: "ស្តារឯកសារក្នុង working tree ឬ unstage ការផ្លាស់ប្តូរ",
    ref: "git-restore",
    modes: [
      {
        id: "",
        pos: ["paths!"],
        flags: ["--staged", "--worktree", "--source=", "--patch", "--quiet"],
        needs: "2.23",
        danger: (v, p) => {
          const overwrites = !v.b("staged") || v.b("worktree");
          if (!overwrites) return null;
          const list = p.paths
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          return {
            warn: `restore overwrites ${list.join(", ")} in the working tree: uncommitted edits to them are lost and are not in the reflog. Use --staged to only unstage.`,
            preview: [A("status", "--short", "--", ...list), A("diff", "--stat", "--", ...list)],
            backup: [A("stash", "push", "--message", "before restore", "--", ...list)],
            recover: "git stash pop restores the edits from the backup stash.",
          };
        },
      },
    ],
    samples: [
      { paths: "src/app.ts", staged: true },
      { paths: "src/app.ts", source: "HEAD~1", confirm: true },
    ],
  },
  reset: {
    sub: "reset",
    en: "move HEAD and optionally the index and working tree",
    kh: "ផ្លាស់ទី HEAD និង index ឬ working tree តាមការជ្រើសរើស",
    ref: "git-reset",
    modes: [
      {
        id: "commit",
        pos: ["revision"],
        extraOpts: [
          se(
            "resetMode",
            ["mixed", "soft", "hard", "keep", "merge"],
            "mixed",
            "How far the reset goes: soft keeps index and files, mixed keeps files, hard overwrites both.",
            "ការ reset ទៅដល់កម្រិតណា៖ soft រក្សា index និងឯកសារ mixed រក្សាឯកសារ hard សរសេរជាន់ទាំងពីរ។",
          ),
        ],
        extra: (v) => [`--${v.s("resetMode") || "mixed"}`],
        danger: (v) =>
          (v.s("resetMode") || "mixed") === "hard"
            ? {
                warn: `reset --hard to ${rev(v, "revision")} discards every uncommitted change in tracked files and moves the branch. Commits that become unreachable stay in the reflog for about 30 to 90 days; uncommitted edits cannot be recovered.`,
                preview: [A("status", "--short"), A("diff", "--stat", "HEAD"), A("log", "--oneline", `${rev(v, "revision")}..HEAD`)],
                backup: RESET_BACKUP(rev(v, "revision")),
                recover: "git reset --hard ORIG_HEAD, or git reflog and git reset --hard HEAD@{n}.",
              }
            : null,
      },
      { id: "paths", pos: ["revision", "paths!"], notes: ["reset -- <paths> only unstages; prefer git restore --staged on Git 2.23+."] },
    ],
    samples: [
      { resetMode: "soft", revision: "HEAD~1" },
      { resetMode: "hard", revision: "origin/main", confirm: true },
    ],
  },
  revert: {
    sub: "revert",
    en: "create new commits that undo earlier commits",
    kh: "បង្កើត commit ថ្មីដែលបកក្រោយ commit មុនៗ",
    ref: "git-revert",
    modes: [
      {
        id: "revert",
        pos: ["revisions!"],
        flags: ["--no-edit", "--no-commit", "--mainline=#", "--signoff"],
        notes: ["For a merge commit pass --mainline=1 (usually) to pick the parent to keep."],
      },
      { id: "continue", words: ["--continue"] },
      { id: "abort", words: ["--abort"] },
      { id: "skip", words: ["--skip"] },
    ],
    samples: [{ revisions: "a1b2c3d" }, { revisions: "HEAD~3..HEAD", noEdit: true, noCommit: true }],
  },
  merge: {
    sub: "merge",
    en: "join one or more histories together",
    kh: "បញ្ចូលប្រវត្តិមួយ ឬច្រើនចូលគ្នា",
    ref: "git-merge",
    modes: [
      {
        id: "merge",
        pos: ["revisions!"],
        flags: [
          "--no-ff",
          "--ff-only",
          "--squash",
          "--no-commit",
          "--strategy=",
          "--strategy-option=",
          "--message=",
          "--signoff",
          "--gpg-sign",
          "--autostash",
          "--verbose",
          "--quiet",
        ],
        dry: ["--no-commit", "--no-ff"],
        notes: [
          "Preview with --no-commit --no-ff, inspect git status, then undo with git merge --abort.",
          "-X theirs / -X ours silently prefers one side on conflicts; review the result.",
        ],
      },
      { id: "abort", words: ["--abort"] },
      { id: "continue", words: ["--continue"] },
      { id: "quit", words: ["--quit"] },
    ],
    samples: [
      { revisions: "feature/login", noFf: true },
      { revisions: "feature/x", squash: true, strategyOption: "patience" },
    ],
  },
  rebase: {
    sub: "rebase",
    en: "reapply commits on top of another base",
    kh: "អនុវត្ត commit ឡើងវិញលើមូលដ្ឋានផ្សេង",
    ref: "git-rebase",
    modes: [
      {
        id: "rebase",
        pos: ["upstream"],
        flags: ["--onto=", "--interactive", "--autosquash", "--rebase-merges", "--update-refs", "--autostash", "--quiet"],
        extraOpts: [
          bo(
            "published",
            false,
            "These commits are already pushed to a branch others use: the command is withheld until you confirm.",
            "commit ទាំងនេះបាន push ទៅ branch ដែលអ្នកដទៃប្រើ៖ ពាក្យបញ្ជាត្រូវបានទុកមិនបង្ហាញរហូតដល់អ្នកបញ្ជាក់។",
          ),
        ],
        danger: (v): Danger => ({
          warn: "rebase rewrites commits: every rebased commit gets a new hash. Do not rebase commits that others already pulled; if you did push them, the next push needs --force-with-lease and teammates must reset.",
          preview: [A("status"), A("log", "--oneline", `${v.s("upstream") || "@{upstream}"}..HEAD`)],
          backup: [A("branch", "backup/pre-rebase", "HEAD")],
          recover: "git rebase --abort during the rebase, or git reset --hard backup/pre-rebase afterwards (also ORIG_HEAD).",
          needsConfirm: v.b("published"),
        }),
        notes: ["--update-refs needs Git 2.38+.", "-i opens your editor with the todo list."],
      },
      { id: "continue", words: ["--continue"] },
      { id: "abort", words: ["--abort"] },
      { id: "skip", words: ["--skip"] },
    ],
    samples: [{ upstream: "main" }, { mode: "rebase", onto: "main", upstream: "old-base", interactive: true, autosquash: true }],
  },
  "cherry-pick": {
    sub: "cherry-pick",
    en: "apply the changes of existing commits",
    kh: "អនុវត្តការផ្លាស់ប្តូរនៃ commit ដែលមានស្រាប់",
    ref: "git-cherry-pick",
    modes: [
      {
        id: "pick",
        pos: ["revisions!"],
        flags: ["-x:appendRef", "--no-commit", "--mainline=#", "--signoff", "--allow-empty"],
        notes: ["-x records the source hash in the message; leave it out for private branches only."],
      },
      { id: "continue", words: ["--continue"] },
      { id: "abort", words: ["--abort"] },
      { id: "skip", words: ["--skip"] },
    ],
    samples: [{ revisions: "abc1234" }, { revisions: "abc1234 def5678", appendRef: true, signoff: true }],
  },
  stash: {
    sub: "stash",
    en: "save uncommitted changes aside",
    kh: "រក្សាទុកការផ្លាស់ប្តូរដែលមិនទាន់ commit ទុកមួយឡែក",
    ref: "git-stash",
    modes: [
      {
        id: "push",
        words: ["push"],
        pos: ["paths"],
        flags: ["--message=", "--include-untracked", "--all", "--keep-index", "--patch"],
        needs: "2.13",
        notes: ["--include-untracked also stashes new files; --all adds ignored files."],
      },
      { id: "pop", words: ["pop"], pos: ["stash"], flags: ["--index", "--quiet"] },
      { id: "apply", words: ["apply"], pos: ["stash"], flags: ["--index", "--quiet"] },
      { id: "list", words: ["list"], flags: ["--stat"] },
      { id: "show", words: ["show"], pos: ["stash"], flags: ["--patch", "--stat", "--include-untracked"] },
      {
        id: "drop",
        words: ["drop"],
        pos: ["stash"],
        danger: (v) => {
          const s = v.s("stash") || "stash@{0}";
          return {
            warn: `stash drop removes ${s} for good. Its commit stays in the object store until gc, reachable only through git fsck --unreachable.`,
            preview: [A("stash", "list"), A("stash", "show", "--patch", s)],
            backup: [A("rev-parse", s), A("stash", "branch", "rescue/dropped-stash", s)],
            recover: "git stash store -m recovered <hash printed by rev-parse>, or git fsck --unreachable | grep commit.",
          };
        },
      },
      {
        id: "clear",
        words: ["clear"],
        danger: () => ({
          warn: "stash clear removes every stash entry at once. The commits stay in the object store until gc and are recoverable only with git fsck --unreachable.",
          preview: [A("stash", "list")],
          backup: [A("rev-parse", "refs/stash"), A("stash", "list", "--stat")],
          recover: "git fsck --no-reflogs --unreachable | grep commit, then git stash store -m recovered <hash>.",
        }),
      },
      { id: "branch", words: ["branch"], pos: ["branch!", "stash"] },
    ],
    samples: [
      { mode: "push", message: "WIP login form", includeUntracked: true },
      { mode: "drop", stash: "stash@{1}", confirm: true },
    ],
  },
  tag: {
    sub: "tag",
    en: "list, create, verify or delete tags",
    kh: "រាយ បង្កើត ផ្ទៀងផ្ទាត់ ឬលុប tag",
    ref: "git-tag",
    modes: [
      { id: "list", words: ["--list"], pos: ["pattern"], flags: ["--sort=", "--points-at=", "--contains="] },
      { id: "lightweight", pos: ["tagName!", "revision"] },
      {
        id: "annotated",
        words: ["--annotate"],
        pos: ["tagName!", "revision"],
        flags: ["--message="],
        notes: ["Release tags should be annotated: they carry author, date and message."],
      },
      {
        id: "signed",
        words: ["--sign"],
        pos: ["tagName!", "revision"],
        flags: ["--message="],
        notes: ["Needs a configured GPG or SSH signing key (user.signingkey)."],
      },
      { id: "verify", words: ["--verify"], pos: ["tagName!"] },
      {
        id: "delete",
        words: ["--delete"],
        pos: ["tagName!"],
        danger: (_v, p) => ({
          warn: `Deleting the local tag ${p.tagName} loses what it points at unless you note the hash. The remote copy stays until you delete it there too.`,
          preview: [A("tag", "--list", p.tagName), A("show", "--no-patch", p.tagName)],
          backup: [A("rev-parse", p.tagName)],
          recover: `git tag ${p.tagName} <hash printed by rev-parse>.`,
        }),
      },
    ],
    samples: [
      { mode: "annotated", tagName: "v1.2.0", message: "Release 1.2.0" },
      { mode: "list", pattern: "v1.*", sort: "-version:refname" },
    ],
  },
  remote: {
    sub: "remote",
    en: "manage the set of tracked remote repositories",
    kh: "គ្រប់គ្រងសំណុំ remote repository ដែលតាមដាន",
    ref: "git-remote",
    modes: [
      { id: "list", flags: ["--verbose"] },
      { id: "add", words: ["add"], pos: ["name!", "url!"], flags: ["--fetch", "--tags", "--no-tags"] },
      {
        id: "remove",
        words: ["remove"],
        pos: ["name!"],
        danger: (_v, p): Danger => ({
          warn: `remote remove deletes the remote "${p.name}" and all of its remote-tracking branches and its configuration. The remote repository itself is not touched.`,
          preview: [A("remote", "--verbose"), A("branch", "--remotes", "--list", `${p.name}/*`)],
          backup: [A("config", "--get-regexp", `^remote\\.${p.name}\\.`)],
          recover: `git remote add ${p.name} <url> and git fetch ${p.name}.`,
          needsConfirm: false,
        }),
      },
      { id: "rename", words: ["rename"], pos: ["name!", "newName!"] },
      { id: "set-url", words: ["set-url"], flags: ["--push", "--add", "--delete"], pos: ["name!", "url!"] },
      { id: "get-url", words: ["get-url"], pos: ["name!"], flags: ["--push", "--all"] },
      { id: "show", words: ["show"], pos: ["name!"] },
      { id: "prune", words: ["prune"], pos: ["name!"], flags: ["--dry-run"], dry: ["--dry-run"] },
    ],
    samples: [
      { mode: "add", name: "origin", url: "https://github.com/example/app.git" },
      { mode: "prune", name: "origin", dryRun: true },
    ],
  },
  config: {
    sub: "config",
    en: "get and set repository or user configuration",
    kh: "អាន និងកំណត់ការកំណត់ repository ឬអ្នកប្រើ",
    ref: "git-config",
    modes: [
      {
        id: "get",
        words: ["--get"],
        pos: ["key!"],
        flags: ["--show-origin", "--type=bool|int|path"],
        extraOpts: [
          se(
            "scope",
            ["default", "local", "global", "system", "worktree"],
            "default",
            "Which configuration file: local (.git/config), global (~/.gitconfig), system or worktree.",
            "ឯកសារការកំណត់ណាមួយ៖ local (.git/config), global (~/.gitconfig), system ឬ worktree។",
          ),
        ],
        extra: (v) => (v.s("scope") && v.s("scope") !== "default" ? [`--${v.s("scope")}`] : []),
      },
      {
        id: "set",
        pos: ["key!", "value!"],
        flags: ["--add", "--type=bool|int|path"],
        extra: (v) => (v.s("scope") && v.s("scope") !== "default" ? [`--${v.s("scope")}`] : []),
        guard: (_v, p) =>
          /^http(\..*)?\.sslverify$/i.test(p.key) && /^(false|0|no|off)$/i.test(p.value)
            ? "# REFUSED: http.sslVerify=false switches certificate verification off for every connection, so anyone on the network path can read or alter your repository traffic.\n# Fix the cause instead:\ngit config --global http.sslCAInfo /path/to/company-ca.pem      # trust your company root CA\n# or, on Windows with Git for Windows: git config --global http.sslBackend schannel   # use the Windows certificate store\n# Only as a one-off diagnostic, never saved: git -c http.sslVerify=false <command>   # disables verification for that single command"
            : null,
        notes: ["Values that start a program (core.sshCommand, core.pager, alias.x=!cmd) run with your rights; only set values you wrote."],
      },
      {
        id: "unset",
        words: ["--unset"],
        pos: ["key!"],
        extra: (v) => (v.s("scope") && v.s("scope") !== "default" ? [`--${v.s("scope")}`] : []),
      },
      {
        id: "list",
        words: ["--list"],
        flags: ["--show-origin"],
        extra: (v) => (v.s("scope") && v.s("scope") !== "default" ? [`--${v.s("scope")}`] : []),
      },
    ],
    samples: [
      { mode: "set", scope: "global", key: "user.name", value: "Ada Lovelace" },
      { mode: "list", scope: "local", showOrigin: true },
    ],
  },
  clean: {
    sub: "clean",
    en: "remove untracked files from the working tree",
    kh: "លុបឯកសារដែលមិនបានតាមដានពី working tree",
    ref: "git-clean",
    modes: [
      {
        id: "",
        pos: ["paths"],
        flags: ["-d:directories", "-x:ignored", "--dry-run", "--quiet", "--exclude="],
        defaults: { dryRun: true },
        extra: (v) => (v.b("dryRun") ? [] : ["--force"]),
        danger: (v) =>
          v.b("dryRun")
            ? null
            : {
                warn: "clean --force deletes untracked files for good: they are not in Git, not in the reflog and not in the trash. -d also removes directories, -x removes ignored files such as .env or build output.",
                preview: [A("clean", "--dry-run", ...(v.b("directories") ? ["-d"] : []), ...(v.b("ignored") ? ["-x"] : []))],
                backup: [A("stash", "push", "--include-untracked", ...(v.b("ignored") ? ["--all"] : []), "--message", "before clean")],
                recover: "git stash pop restores the files from the backup stash.",
              },
        notes: ["Dry run is on by default: it only lists what would be deleted."],
      },
    ],
    samples: [{ directories: true }, { dryRun: false, directories: true, confirm: true }],
  },
  blame: {
    sub: "blame",
    en: "show who last changed each line of a file",
    kh: "បង្ហាញអ្នកដែលផ្លាស់ប្តូរបន្ទាត់នីមួយៗនៃឯកសារចុងក្រោយ",
    ref: "git-blame",
    modes: [
      {
        id: "",
        pos: ["revision", "file!"],
        flags: [
          "-L=:lines",
          "-w:ignoreWs",
          "--porcelain",
          "--line-porcelain",
          "--show-email",
          "--ignore-rev=",
          "--date=iso|short|relative",
        ],
      },
    ],
    samples: [
      { file: "src/app.ts", lines: "10,40" },
      { file: "src/app.ts", revision: "v1.0.0", porcelain: true, ignoreWs: true },
    ],
  },
  bisect: {
    sub: "bisect",
    en: "binary search the history for the commit that introduced a bug",
    kh: "ស្វែងរកគោលពីរក្នុងប្រវត្តិ ដើម្បីរក commit ដែលបង្កប៉ុន្តែ bug",
    ref: "git-bisect",
    modes: [
      {
        id: "start",
        words: ["start"],
        pos: ["badRev", "goodRev"],
        notes: ["bisect check out older commits; commit or stash your work first and finish with git bisect reset."],
      },
      { id: "good", words: ["good"], pos: ["revision"] },
      { id: "bad", words: ["bad"], pos: ["revision"] },
      { id: "skip", words: ["skip"], pos: ["revision"] },
      {
        id: "run",
        words: ["run"],
        pos: ["command!"],
        notes: ["The script runs on every step: exit 0 means good, 1 to 127 (except 125) bad, 125 skip. Read it before you run it."],
      },
      { id: "log", words: ["log"] },
      { id: "reset", words: ["reset"] },
    ],
    samples: [
      { mode: "start", badRev: "HEAD", goodRev: "v1.0.0" },
      { mode: "run", command: "./test.sh" },
    ],
  },
  reflog: {
    sub: "reflog",
    en: "show or prune the history of where HEAD and branches pointed",
    kh: "បង្ហាញ ឬកាត់ប្រវត្តិនៃកន្លែងដែល HEAD និង branch ធ្លាប់ចង្អុល",
    ref: "git-reflog",
    modes: [
      { id: "show", words: ["show"], pos: ["revision"], flags: ["--date=iso|relative|short", "--max-count=#", "--all"] },
      {
        id: "expire",
        words: ["expire"],
        flags: ["--expire=", "--all", "--dry-run", "--rewrite", "--verbose"],
        dry: ["--dry-run"],
        danger: (v): Danger | null =>
          v.b("dryRun")
            ? null
            : {
                warn: "reflog expire permanently removes the entries that let you recover lost commits and branches.",
                preview: [
                  A("reflog", "expire", "--dry-run", "--verbose", ...(v.s("expire") ? [`--expire=${v.s("expire")}`] : []), "--all"),
                ],
                backup: [A("bundle", "create", "before-reflog-expire.bundle", "--all"), A("reflog", "--date=iso")],
                recover: "None for the removed entries; keep the bundle.",
              },
      },
      {
        id: "delete",
        words: ["delete"],
        pos: ["revision!"],
        danger: (v) => ({
          warn: `reflog delete removes the entry ${v.s("revision")} from the safety net.`,
          preview: [A("reflog", "--date=iso")],
          backup: [A("bundle", "create", "before-reflog-delete.bundle", "--all")],
          recover: "None for the removed entry; keep the bundle.",
        }),
      },
      { id: "exists", words: ["exists"], pos: ["revision!"] },
    ],
    samples: [
      { mode: "show", maxCount: 20, date: "relative" },
      { mode: "expire", expire: "90.days", all: true, dryRun: true },
    ],
  },
  worktree: {
    sub: "worktree",
    en: "manage several working trees of one repository",
    kh: "គ្រប់គ្រង working tree ច្រើននៃ repository តែមួយ",
    ref: "git-worktree",
    modes: [
      {
        id: "add",
        words: ["add"],
        flags: ["-b=:newBranch", "--detach", "--lock", "--force"],
        pos: ["path!", "branch"],
        notes: ["The directory must be outside the current working tree."],
      },
      { id: "list", words: ["list"], flags: ["--porcelain", "--verbose"] },
      {
        id: "remove",
        words: ["remove"],
        pos: ["path!"],
        flags: ["--force"],
        danger: (v, p) =>
          v.b("force")
            ? {
                warn: `worktree remove --force deletes ${p.path} even if it has uncommitted or untracked changes.`,
                preview: [A("worktree", "list"), A("-C", p.path, "status", "--short")],
                backup: [A("-C", p.path, "stash", "push", "--include-untracked", "--message", "before worktree remove")],
                recover: "The stash lives in the shared repository: git stash list shows it.",
              }
            : null,
      },
      { id: "prune", words: ["prune"], flags: ["--dry-run", "--verbose", "--expire="], dry: ["--dry-run"] },
      { id: "move", words: ["move"], pos: ["path!", "newPath!"] },
      { id: "lock", words: ["lock"], pos: ["path!"], flags: ["--reason="] },
      { id: "unlock", words: ["unlock"], pos: ["path!"] },
    ],
    samples: [
      { mode: "add", path: "../app-hotfix", newBranch: "hotfix/1.2.1", branch: "main" },
      { mode: "remove", path: "../app-hotfix", force: true, confirm: true },
    ],
  },
  submodule: {
    sub: "submodule",
    en: "initialize, update and inspect submodules",
    kh: "កំណត់ចាប់ផ្តើម ធ្វើបច្ចុប្បន្នភាព និងពិនិត្យ submodule",
    ref: "git-submodule",
    modes: [
      {
        id: "add",
        words: ["add"],
        flags: ["--branch=", "--name=", "--force"],
        pos: ["subUrl!", "subPath"],
        notes: ["The submodule is pinned to a commit; commit .gitmodules and the new path."],
      },
      { id: "status", words: ["status"], flags: ["--recursive"] },
      { id: "init", words: ["init"], pos: ["paths"] },
      { id: "update", words: ["update"], flags: ["--init", "--recursive", "--remote"], pos: ["paths"] },
      { id: "sync", words: ["sync"], flags: ["--recursive"] },
      {
        id: "deinit",
        words: ["deinit"],
        flags: ["--force", "--all"],
        pos: ["paths"],
        danger: (v) =>
          v.b("force")
            ? {
                warn: "submodule deinit --force discards local changes inside the submodule working tree.",
                preview: [A("submodule", "status"), A("submodule", "foreach", "git status --short")],
                backup: [A("submodule", "foreach", "git stash push --include-untracked --message before-deinit")],
                recover: "git stash list inside the submodule shows the backup.",
              }
            : null,
      },
    ],
    samples: [
      { mode: "add", subUrl: "https://github.com/example/lib.git", subPath: "vendor/lib", branch: "main" },
      { mode: "update", init: true, recursive: true },
    ],
  },
  archive: {
    sub: "archive",
    en: "create a zip or tar archive of files from a revision",
    kh: "បង្កើត archive zip ឬ tar នៃឯកសារពី revision មួយ",
    ref: "git-archive",
    modes: [
      {
        id: "",
        pos: ["revision!", "paths"],
        flags: ["--format=zip|tar|tar.gz|tgz", "--prefix=", "--output=", "--verbose"],
        notes: ["Only tracked files at that revision are archived (no .git directory, no untracked files)."],
      },
    ],
    samples: [
      { revision: "v1.0.0", format: "zip", output: "app-1.0.zip", prefix: "app-1.0/" },
      { revision: "HEAD", format: "tar.gz", output: "snapshot.tar.gz", paths: "src" },
    ],
  },
  bundle: {
    sub: "bundle",
    en: "move a repository or part of it in a single file",
    kh: "ផ្លាស់ទី repository ឬផ្នែកមួយនៃវាក្នុងឯកសារតែមួយ",
    ref: "git-bundle",
    modes: [
      { id: "create", words: ["create"], lead: ["output!"], pos: ["revisions"], flags: ["--all"] },
      { id: "verify", words: ["verify"], pos: ["output!"] },
      { id: "list-heads", words: ["list-heads"], pos: ["output!"] },
    ],
    samples: [
      { mode: "create", output: "repo.bundle", all: true },
      { mode: "create", output: "since-v1.bundle", revisions: "v1.0.0..HEAD" },
    ],
  },
  "format-patch": {
    sub: "format-patch",
    en: "write commits as e-mail style patch files",
    kh: "សរសេរ commit ជាឯកសារ patch ទម្រង់អ៊ីមែល",
    ref: "git-format-patch",
    modes: [
      {
        id: "",
        pos: ["revisions"],
        flags: ["--output-directory=", "--stdout", "--cover-letter", "--numbered", "--signoff", "--root", "--subject-prefix="],
        extraOpts: [
          nu(
            "count",
            0,
            0,
            1000,
            "Number of latest commits (-<n>); 0 = use the revisions field.",
            "ចំនួន commit ចុងក្រោយ (-<n>); 0 = ប្រើវាលរបស់ revision។",
          ),
        ],
        extra: (v) => (v.n("count") > 0 ? [`-${v.n("count")}`] : []),
      },
    ],
    samples: [
      { revisions: "origin/main", outputDirectory: "patches" },
      { revisions: "HEAD", count: 3, stdout: true, coverLetter: true },
    ],
  },
  apply: {
    sub: "apply",
    en: "apply a patch to files and the index",
    kh: "អនុវត្ត patch ទៅលើឯកសារ និង index",
    ref: "git-apply",
    modes: [
      {
        id: "",
        pos: ["patch!"],
        flags: [
          "--check",
          "--stat",
          "--summary",
          "--3way:threeWay",
          "--reject",
          "--reverse",
          "--index",
          "--whitespace=nowarn|warn|fix|error",
          "--ignore-whitespace",
          "--verbose",
        ],
        dry: ["--check"],
        notes: ["Run with --check first: it tests whether the patch applies without touching files."],
      },
    ],
    samples: [
      { patch: "fix.patch", check: true },
      { patch: "fix.patch", threeWay: true, whitespace: "fix", index: true },
    ],
  },
  grep: {
    sub: "grep",
    en: "search tracked files for a pattern",
    kh: "ស្វែងរកលំនាំក្នុងឯកសារដែលបានតាមដាន",
    ref: "git-grep",
    modes: [
      {
        id: "",
        pos: ["pattern!", "revision", "paths"],
        flags: [
          "--line-number",
          "--ignore-case",
          "--word-regexp",
          "--fixed-strings",
          "--extended-regexp",
          "--count",
          "--files-with-matches",
          "--untracked",
          "--heading",
        ],
      },
    ],
    samples: [
      { pattern: "TODO", lineNumber: true, ignoreCase: true },
      { pattern: "fetchUser", revision: "v1.0.0", filesWithMatches: true, paths: "src" },
    ],
  },
  shortlog: {
    sub: "shortlog",
    en: "summarize the history by author",
    kh: "សង្ខេបប្រវត្តិតាមអ្នកនិពន្ធ",
    ref: "git-shortlog",
    modes: [
      {
        id: "",
        pos: ["revisions"],
        flags: ["--summary", "--numbered", "--email", "--since=", "--until=", "--no-merges", "--group=author|committer"],
        defaults: { revisions: "HEAD" },
        notes: ["Without a revision, shortlog reads standard input when it is not a terminal; HEAD is added automatically."],
      },
    ],
    samples: [
      { summary: true, numbered: true, email: true },
      { since: "2026-01-01", noMerges: true, summary: true, revisions: "main" },
    ],
  },
  describe: {
    sub: "describe",
    en: "name a commit after the nearest tag",
    kh: "ដាក់ឈ្មោះ commit តាម tag ដែលនៅជិតបំផុត",
    ref: "git-describe",
    modes: [
      {
        id: "",
        pos: ["revision"],
        flags: ["--tags", "--abbrev=#", "--long", "--dirty", "--match=", "--always", "--first-parent"],
        guard: (v) =>
          v.b("dirty") && v.s("revision")
            ? "# git describe: --dirty only works for the working tree, not together with a revision (Git refuses it). Remove either the revision or --dirty."
            : null,
      },
    ],
    samples: [
      { tags: true, always: true },
      { revision: "HEAD~5", long: true, match: "v*" },
    ],
  },
  "rev-parse": {
    sub: "rev-parse",
    en: "print revision hashes and repository paths",
    kh: "បោះពុម្ព hash revision និងផ្លូវ repository",
    ref: "git-rev-parse",
    modes: [
      {
        id: "",
        pos: ["revisions"],
        flags: [
          "--abbrev-ref",
          "--short",
          "--git-dir",
          "--show-toplevel",
          "--is-inside-work-tree",
          "--show-prefix",
          "--verify",
          "--symbolic-full-name",
          "--git-common-dir",
          "--is-bare-repository",
        ],
      },
    ],
    samples: [{ revisions: "HEAD", short: true }, { showToplevel: true }],
  },
  maintenance: {
    sub: "maintenance",
    en: "schedule or run repository maintenance tasks",
    kh: "កំណត់កាលវិភាគ ឬរត់ការងារថែទាំ repository",
    ref: "git-maintenance",
    modes: [
      { id: "run", words: ["run"], flags: ["--task=", "--auto", "--quiet"], needs: "2.29" },
      {
        id: "start",
        words: ["start"],
        needs: "2.31",
        notes: ["Registers the repository and schedules hourly, daily and weekly background tasks."],
      },
      { id: "stop", words: ["stop"], needs: "2.31" },
      { id: "register", words: ["register"], needs: "2.29" },
      { id: "unregister", words: ["unregister"], flags: ["--force"], needs: "2.29" },
    ],
    samples: [{ mode: "start" }, { mode: "run", task: "gc", auto: true }],
  },
};

export const CMD_ORDER = Object.keys(CMDS);
