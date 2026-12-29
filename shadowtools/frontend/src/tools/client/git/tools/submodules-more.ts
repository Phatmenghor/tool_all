import { gitLabel } from "../core/kh-table";
/* Git Subtree and Worktree Tools (agent C): subtree commands, migration planner, worktree commands, analyzer, workflow and the submodule vs subtree comparison. */
import { O, bo, destructive, inp, invalid, out, pathArg, q, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { parseWorktrees, repoUrl, subPath } from "../core/c-submod";

const REFS = ["git-subtree", "git-worktree", "pro-git"];
const prefixOpt = () =>
  tx("prefix", "libs/shared", "Directory (prefix) of the subtree in your repository.", "ថត (prefix) នៃ subtree ក្នុង repository របស់អ្នក។");
const urlOpt = () =>
  tx("url", "https://github.com/acme/shared.git", "Repository URL without credentials.", "URL repository ដោយគ្មានព័ត៌មានសម្ងាត់។");
const refOpt = () => tx("ref", "main", "Branch or tag of the other repository.", "branch ឬ tag នៃ repository ផ្សេង។");
const sub = (kind: "add" | "pull" | "push"): GitTool =>
  tool({
    kh: {
      add: "កម្មវិធីបង្កើតពាក្យបញ្ជា git subtree add",
      pull: "កម្មវិធីបង្កើតពាក្យបញ្ជា git subtree pull",
      push: "កម្មវិធីបង្កើតពាក្យបញ្ជា git subtree push",
    }[kind],
    kind: "cmd",
    subj: {
      add: [
        "a git subtree add command (copy another repository into a directory)",
        "ពាក្យបញ្ជា git subtree add (ចម្លង repository ផ្សេងចូលថតមួយ)",
      ],
      pull: [
        "a git subtree pull command (merge upstream changes into the directory)",
        "ពាក្យបញ្ជា git subtree pull (merge ការផ្លាស់ប្តូរពី upstream ចូលថត)",
      ],
      push: [
        "a git subtree push command (send your changes of the directory back to the other repository)",
        "ពាក្យបញ្ជា git subtree push (ផ្ញើការផ្លាស់ប្តូរនៃថតត្រឡប់ទៅ repository ផ្សេង)",
      ],
    }[kind] as [string, string],
    options: [
      prefixOpt(),
      urlOpt(),
      refOpt(),
      ...(kind !== "push"
        ? [
            bo(
              "squash",
              true,
              "Squash the subtree history into one commit (--squash). Use it the same way every time.",
              "បង្រួមប្រវត្តិ subtree ជា commit មួយ (--squash)។ ប្រើវាដូចគ្នារាល់ដង។",
            ),
          ]
        : []),
    ],
    samples: [{}, { prefix: "vendor/ui", url: "git@github.com:acme/ui.git", ref: "v2.1.0", ...(kind !== "push" ? { squash: false } : {}) }],
    related: ["git-subtree-split-command-generator", "git-subtree-migration-planner", "git-submodule-vs-subtree-comparison"],
    refs: REFS,
    run: (o) => {
      const p = q("bash")(subPath(o.str("prefix", "libs/shared") ?? ""));
      const url = q("bash")(repoUrl(o.str("url", "") ?? "", "url", false));
      const ref = refName(o.str("ref", "main") ?? "main", "ref");
      const sq2 = o.bool("squash", true) ? " --squash" : "";
      const cmd = {
        add: `git subtree add --prefix=${p} ${url} ${ref}${sq2}`,
        pull: `git subtree pull --prefix=${p} ${url} ${ref}${sq2}`,
        push: `git subtree push --prefix=${p} ${url} ${ref}`,
      }[kind];
      const note = {
        add: ["# needs a clean working tree and at least one commit", "# git subtree is shipped in contrib: check git subtree -h"],
        pull: ["# pull with the same --squash choice as the add; mixing them leaves duplicate history"],
        push: [
          "# pushes the commits that touch the prefix to the other repository (new commits are created; the push is a normal fast-forward)",
          "git push --dry-run is not available for subtree: check the target with git ls-remote first",
        ],
      }[kind];
      return out([cmd, ...note].join("\n"), `subtree-${kind}.sh`);
    },
  });

const split = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git subtree split",
  kind: "cmd",
  subj: [
    "a git subtree split command (extract the history of a directory into its own branch)",
    "ពាក្យបញ្ជា git subtree split (ដកស្រង់ប្រវត្តិនៃថតមួយចូល branch ផ្ទាល់ខ្លួន)",
  ],
  options: [
    prefixOpt(),
    tx("branch", "split/shared", "New branch that will hold the extracted history.", "branch ថ្មីដែលនឹងផ្ទុកប្រវត្តិដែលបានដកស្រង់។"),
    tx(
      "rejoin",
      "",
      "Add --rejoin (yes) to merge the split back so later splits are faster.",
      "បន្ថែម --rejoin (yes) ដើម្បី merge ការបំបែកត្រឡប់ ឱ្យការបំបែកក្រោយលឿនជាង។",
    ),
  ],
  samples: [{}, { prefix: "services/billing", branch: "billing-only", rejoin: "yes" }],
  related: ["git-subtree-push-command-generator", "git-subtree-migration-planner", "git-filter-repo-command-generator"],
  refs: REFS,
  run: (o) => {
    const p = q("bash")(subPath(o.str("prefix", "libs/shared") ?? ""));
    const b = refName(o.str("branch", "split/shared") ?? "", "branch");
    return out(
      [
        `git subtree split --prefix=${p} --branch ${b}${(o.str("rejoin", "") ?? "") === "yes" ? " --rejoin" : ""}`,
        "# the branch holds only the history of that directory (new commit ids); the original branch is not changed",
        "# publish it to a new repository:",
        `git push <new-repository-url> ${b}:main`,
      ].join("\n"),
      "subtree-split.sh",
    );
  },
});

const migration = tool({
  kh: "កម្មវិធីរៀបចំផែនការធ្វើចំណាកស្រុក submodule និង subtree",
  kind: "guard",
  subj: [
    "a plan to change a dependency between submodule and subtree (backup, import, switch, verify)",
    "ផែនការផ្លាស់ប្តូរភាពអាស្រ័យរវាង submodule និង subtree (បម្រុងទុក នាំចូល ប្តូរ ផ្ទៀងផ្ទាត់)",
  ],
  extra: [
    "The plan only lists the steps. The removal of the old submodule is destructive and comes from the submodule removal guide with its confirm option.",
    "ផែនការបង្ហាញតែជំហានប៉ុណ្ណោះ។ ការលុប submodule ចាស់មានគ្រោះថ្នាក់ ហើយមកពីមគ្គុទ្ទេសក៍លុប submodule ជាមួយជម្រើសបញ្ជាក់។",
  ],
  options: [
    se(
      "direction",
      ["submodule-to-subtree", "subtree-to-submodule"],
      "submodule-to-subtree",
      "Direction of the change.",
      "ទិសដៅនៃការផ្លាស់ប្តូរ។",
    ),
    prefixOpt(),
    urlOpt(),
    refOpt(),
  ],
  samples: [{}, { direction: "subtree-to-submodule", prefix: "vendor/ui", url: "git@github.com:acme/ui.git", ref: "stable" }],
  related: ["git-submodule-remove-guide-generator", "git-subtree-add-command-generator", "git-submodule-vs-subtree-comparison"],
  refs: REFS,
  run: (o) => {
    const p = q("bash")(subPath(o.str("prefix", "libs/shared") ?? ""));
    const url = q("bash")(repoUrl(o.str("url", "") ?? "", "url", false));
    const ref = refName(o.str("ref", "main") ?? "main", "ref");
    const toTree =
      o.choice("direction", ["submodule-to-subtree", "subtree-to-submodule"] as const, "submodule-to-subtree") === "submodule-to-subtree";
    return out(
      [
        toTree ? "Plan: submodule to subtree" : "Plan: subtree to submodule",
        "",
        "1. Work on a branch and make a backup",
        "   git switch -c migrate-dependency",
        "   git bundle create ../before-migration.bundle --all",
        "",
        "2. Record what is used now",
        toTree ? `   git submodule status -- ${p}   # note the commit` : "   git log --oneline -- " + p + " | head",
        "",
        toTree
          ? "3. Remove the submodule (destructive: use the submodule removal guide, run its preview and backup first)"
          : "3. Remove the directory from the index and commit",
        toTree ? "" : `   git rm -r -- ${p}   # the files stay in history`,
        "",
        "4. Add the replacement",
        toTree ? `   git subtree add --prefix=${p} ${url} ${ref} --squash` : `   git submodule add -b ${ref} -- ${url} ${p}`,
        "",
        "5. Verify",
        "   git status --short",
        "   git diff --stat origin/HEAD...HEAD",
        "   build and run the tests",
        "",
        "6. Tell the team",
        toTree
          ? "   Submodule pointers disappear: everyone runs git submodule deinit for the old path after pulling."
          : "   Everyone must run git submodule update --init after pulling.",
        "",
        "No rewrite of shared history is involved in either direction.",
      ]
        .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
        .join("\n"),
      "dependency-migration.md",
      {},
      "text/markdown",
    );
  },
});

const wtPath = () =>
  tx("path", "../app-hotfix", "Directory of the worktree (outside the main working tree).", "ថតនៃ worktree (ក្រៅ working tree មេ)។");
const wpath = (v: string) => {
  const p = pathArg(v, "path");
  if (!/^[A-Za-z0-9._/~-]+$/.test(p)) invalid("path may use letters, digits and . _ - / ~");
  return p;
};
const wtAdd = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git worktree add",
  kind: "cmd",
  subj: [
    "a git worktree add command (a second working directory for another branch)",
    "ពាក្យបញ្ជា git worktree add (ថតធ្វើការទីពីរសម្រាប់ branch ផ្សេង)",
  ],
  options: [
    wtPath(),
    tx("branch", "hotfix/1.2.1", "Branch to check out (or create with newBranch).", "branch ដែលត្រូវ checkout (ឬបង្កើតជាមួយ newBranch)។"),
    bo("newBranch", true, "Create the branch (-b) from the start point.", "បង្កើត branch (-b) ពីចំណុចចាប់ផ្តើម។"),
    tx("start", "origin/main", "Start point for a new branch.", "ចំណុចចាប់ផ្តើមសម្រាប់ branch ថ្មី។"),
    bo("detach", false, "Detached HEAD at the start point (--detach), ignores the branch.", "HEAD ដាច់ដោយឡែកនៅចំណុចចាប់ផ្តើម (--detach)។"),
    bo("lock", false, "Lock it, for a path on a removable drive (--lock).", "ចាក់សោវា សម្រាប់ផ្លូវលើដ្រាយចល័ត (--lock)។"),
    O.shell(),
  ],
  samples: [{}, { path: "../app-review", branch: "feat/search", newBranch: false, detach: false, lock: true, shell: "powershell" }],
  related: ["git-worktree-list-command-generator", "git-worktree-remove-command-generator", "git-worktree-workflow-generator"],
  refs: REFS,
  run: (o) => {
    const qq = q(o.choice("shell", ["bash", "powershell"] as const, "bash"));
    const path = qq(wpath(o.str("path", "../app-hotfix") ?? ""));
    const br = refName(o.str("branch", "hotfix/1.2.1") ?? "", "branch");
    const start = refName(o.str("start", "origin/main") ?? "origin/main", "start");
    const lock = o.bool("lock", false) ? " --lock" : "";
    const cmd = o.bool("detach", false)
      ? `git worktree add --detach${lock} ${path} ${start}`
      : o.bool("newBranch", true)
        ? `git worktree add${lock} -b ${br} ${path} ${start}`
        : `git worktree add${lock} ${path} ${br}`;
    return out([cmd, "# a branch can be checked out in only one worktree at a time", `cd ${path}`].join("\n"), "worktree-add.sh");
  },
});
const wtList = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git worktree list",
  kind: "cmd",
  subj: [
    "a git worktree list command (plain or porcelain with lock and prune reasons)",
    "ពាក្យបញ្ជា git worktree list (ធម្មតា ឬ porcelain ជាមួយមូលហេតុចាក់សោ និង prune)",
  ],
  options: [
    bo(
      "porcelain",
      false,
      "Machine-readable output (--porcelain), which the analyzer tool reads.",
      "លទ្ធផលសម្រាប់ម៉ាស៊ីនអាន (--porcelain) ដែលឧបករណ៍វិភាគអាន។",
    ),
    bo("verbose", true, "Show lock and prune reasons (-v, Git 2.31+).", "បង្ហាញមូលហេតុចាក់សោ និង prune (-v, Git 2.31+)។"),
  ],
  samples: [{}, { porcelain: true, verbose: false }],
  related: ["git-worktree-configuration-analyzer", "git-worktree-add-command-generator", "git-worktree-prune-command-generator"],
  refs: REFS,
  run: (o) =>
    out(
      `git worktree list${o.bool("porcelain", false) ? " --porcelain" : ""}${o.bool("verbose", true) && !o.bool("porcelain", false) ? " -v" : ""}`,
      "worktree-list.sh",
    ),
});
const wtMove = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git worktree move",
  kind: "cmd",
  subj: ["a git worktree move command (relocate a linked worktree)", "ពាក្យបញ្ជា git worktree move (ផ្លាស់ទី worktree ដែលភ្ជាប់)"],
  options: [
    tx("from", "../app-hotfix", "Current path.", "ផ្លូវបច្ចុប្បន្ន។"),
    tx("to", "../archive/app-hotfix", "New path.", "ផ្លូវថ្មី។"),
    O.shell(),
  ],
  samples: [{}, { from: "../a", to: "../b", shell: "powershell" }],
  related: ["git-worktree-list-command-generator", "git-worktree-lock-command-generator", "git-worktree-prune-command-generator"],
  refs: REFS,
  run: (o) => {
    const qq = q(o.choice("shell", ["bash", "powershell"] as const, "bash"));
    return out(
      [
        `git worktree move ${qq(wpath(o.str("from", "../app-hotfix") ?? ""))} ${qq(wpath(o.str("to", "../archive/app-hotfix") ?? ""))}`,
        "# the main worktree cannot be moved, and a locked worktree needs the flag twice (--force --force)",
        "# if you moved the directory by hand instead: git worktree repair",
      ].join("\n"),
      "worktree-move.sh",
    );
  },
});
const wtRemove = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git worktree remove",
  kind: "guard",
  subj: ["a git worktree remove (delete a linked worktree directory)", "git worktree remove (លុបថត worktree ដែលភ្ជាប់)"],
  options: [
    tx("path", "../app-hotfix", "Worktree path.", "ផ្លូវ worktree។"),
    bo(
      "force",
      false,
      "Use --force: removes it even with uncommitted changes or untracked files.",
      "ប្រើ --force៖ លុបវាទោះមានការផ្លាស់ប្តូរមិនទាន់ commit ឬឯកសារមិនបានតាមដាន។",
    ),
    O.confirm(),
  ],
  samples: [{}, { path: "../app-review", force: true, confirm: true }],
  related: ["git-worktree-prune-command-generator", "git-worktree-list-command-generator", "git-worktree-lock-command-generator"],
  refs: REFS,
  run: (o) => {
    const p = q("bash")(wpath(o.str("path", "../app-hotfix") ?? ""));
    const force = o.bool("force", false);
    return out(
      destructive({
        title: `removing the worktree ${p} deletes its directory${force ? " even with uncommitted work (--force)" : ""}`,
        lost: force
          ? "uncommitted changes and untracked files in that worktree"
          : "nothing if the worktree is clean (Git refuses to remove a dirty one)",
        recover: "committed work stays in the branch; uncommitted and untracked files are not recoverable",
        preview: [`git -C ${p} status --short`, `git -C ${p} log --oneline @{u}..   # unpushed commits`, "git worktree list -v"],
        backup: [`git -C ${p} stash push --include-untracked -m "before worktree remove"   # the stash is shared by all worktrees`],
        command: [`git worktree remove${force ? " --force" : ""} ${p}`],
        confirm: o.bool("confirm", false),
      }),
      "worktree-remove.sh",
    );
  },
});
const wtPrune = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git worktree prune",
  kind: "guard",
  subj: [
    "a git worktree prune (delete the records of worktrees whose directory is gone)",
    "git worktree prune (លុបកំណត់ត្រានៃ worktree ដែលថតបាត់)",
  ],
  options: [
    tx("expire", "", "Only prune records older than this (for example 2.weeks.ago).", "prune តែកំណត់ត្រាចាស់ជាងនេះ (ឧទាហរណ៍ 2.weeks.ago)។"),
    O.confirm(),
  ],
  samples: [{}, { expire: "2.weeks.ago", confirm: true }],
  related: ["git-worktree-remove-command-generator", "git-worktree-list-command-generator", "git-worktree-configuration-analyzer"],
  refs: REFS,
  run: (o) => {
    const e = (o.str("expire", "") ?? "").trim();
    if (e && !/^[A-Za-z0-9. ]+$/.test(e)) invalid("expire may use letters, digits, dots and spaces");
    const ex = e ? ` --expire=${q("bash")(e)}` : "";
    return out(
      destructive({
        title: "git worktree prune forgets worktrees whose directory no longer exists",
        lost: "the administrative records in .git/worktrees (their branches and commits are kept)",
        recover: "move the directory back before pruning; after pruning, run git worktree repair or add the worktree again",
        preview: [`git worktree prune --dry-run --verbose${ex}`, "git worktree list -v   # prunable entries are marked"],
        backup: ["cp -a .git/worktrees ../worktrees-backup"],
        command: [`git worktree prune --verbose${ex}`],
        confirm: o.bool("confirm", false),
      }),
      "worktree-prune.sh",
    );
  },
});
const wtLock = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git worktree lock",
  kind: "cmd",
  subj: [
    "git worktree lock and unlock commands (protect a worktree from pruning)",
    "ពាក្យបញ្ជា git worktree lock និង unlock (ការពារ worktree ពីការ prune)",
  ],
  options: [
    tx("path", "/mnt/usb/app-review", "Worktree path.", "ផ្លូវ worktree។"),
    tx("reason", "on a removable drive", "Reason shown by git worktree list.", "មូលហេតុដែលបង្ហាញដោយ git worktree list។"),
    O.shell(),
  ],
  samples: [{}, { path: "../app-review", reason: "long review", shell: "powershell" }],
  related: ["git-worktree-prune-command-generator", "git-worktree-move-command-generator", "git-worktree-list-command-generator"],
  refs: REFS,
  run: (o) => {
    const qq = q(o.choice("shell", ["bash", "powershell"] as const, "bash"));
    const p = qq(wpath(o.str("path", "") ?? ""));
    const r = (o.str("reason", "") ?? "").trim();
    if (/[\u0000-\u001f]/.test(r) || r.length > 120) invalid("reason must be one short line");
    return out(
      [
        `git worktree lock${r ? ` --reason ${qq(r)}` : ""} ${p}`,
        "# unlock when the drive or the work is back:",
        `git worktree unlock ${p}`,
      ].join("\n"),
      "worktree-lock.sh",
    );
  },
});

const wtAnalyze = tool({
  kh: "កម្មវិធីវិភាគការកំណត់ Git Worktree",
  kind: "analyze",
  subj: [
    "git worktree list --porcelain output: linked worktrees, branches, detached HEADs, locks and prunable entries",
    "លទ្ធផល git worktree list --porcelain៖ worktree ដែលភ្ជាប់ branch HEAD ដាច់ដោយឡែក ការចាក់សោ និងធាតុដែលអាច prune",
  ],
  input: true,
  options: [inp("Paste git worktree list --porcelain.", "បិទភ្ជាប់ git worktree list --porcelain។")],
  samples: [
    {
      input:
        "worktree /home/me/app\nHEAD 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b\nbranch refs/heads/main\n\nworktree /home/me/app-hotfix\nHEAD 2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c\nbranch refs/heads/hotfix/1.2.1\nlocked on a removable drive\n\nworktree /home/me/app-old\nHEAD 3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d\ndetached\nprunable gitdir file points to non-existent location\n",
    },
    { input: "worktree /srv/repo.git\nbare\n" },
  ],
  related: ["git-worktree-list-command-generator", "git-worktree-prune-command-generator", "git-worktree-workflow-generator"],
  refs: REFS,
  run: (_o, text) => {
    const w = parseWorktrees(text);
    if (!w.length) invalid("no worktree entries found");
    const f: string[] = [];
    const seen = new Map<string, string>();
    for (const x of w) {
      if (x.branch) {
        if (seen.has(x.branch)) f.push(`branch ${x.branch} appears in ${seen.get(x.branch)} and ${x.path}`);
        seen.set(x.branch, x.path);
      }
      if (x.prunable !== null) f.push(`${x.path} is prunable (${x.prunable || "directory missing"}): git worktree prune --dry-run`);
      if (x.detached) f.push(`${x.path} has a detached HEAD: commits made there can be lost; create a branch (git switch -c name)`);
      if (x.locked !== null) f.push(`${x.path} is locked${x.locked ? ` (${x.locked})` : ""}: pruning and removal need unlock`);
    }
    return out(
      [
        `${w.length} entries (${w.filter((x) => x.bare).length} bare, ${w.filter((x) => !x.bare).length - 1} linked besides the main one)`,
        "",
        ...w.map(
          (x, i) =>
            `${i === 0 ? "main  " : "linked"} ${x.path}  ${x.bare ? "(bare)" : x.detached ? `(detached ${x.head.slice(0, 8)})` : x.branch || "?"}${x.locked !== null ? " [locked]" : ""}${x.prunable !== null ? " [prunable]" : ""}`,
        ),
        "",
        f.length ? "Findings" : "No problems found.",
        ...f.map((x) => `- ${x}`),
      ].join("\n"),
      "worktree-analysis.txt",
      { findings: f.length },
    );
  },
});

const wtFlow = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារ Git Worktree",
  kind: "gen",
  subj: [
    "a worktree workflow for a situation: urgent hotfix, reviewing a pull request, or a long build in parallel",
    "លំហូរការងារ worktree សម្រាប់ស្ថានភាពមួយ៖ hotfix បន្ទាន់ ការត្រួតពិនិត្យ pull request ឬ build យូរស្របគ្នា",
  ],
  options: [
    se("scenario", ["hotfix", "review", "parallel-build"], "hotfix", "Situation.", "ស្ថានភាព។"),
    O.main(),
    O.remote(),
    tx("name", "app", "Project directory name used for the sibling worktree.", "ឈ្មោះថតគម្រោងដែលប្រើសម្រាប់ worktree ជិតខាង។"),
  ],
  samples: [{}, { scenario: "review", main: "master", remote: "upstream", name: "shop" }],
  related: ["git-worktree-add-command-generator", "git-worktree-remove-command-generator", "git-hotfix-workflow-generator"],
  refs: REFS,
  run: (o) => {
    const sc = o.choice("scenario", ["hotfix", "review", "parallel-build"] as const, "hotfix");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const name = o.str("name", "app") ?? "app";
    if (!/^[A-Za-z0-9._-]+$/.test(name)) invalid("name may use letters, digits and . _ -");
    const dir = `../${name}-${sc}`;
    const body = {
      hotfix: [
        "# You are in the middle of a feature and a hotfix arrives: do not stash, add a worktree",
        `git fetch ${remote}`,
        `git worktree add -b hotfix/urgent ${dir} ${remote}/${main}`,
        `cd ${dir}`,
        "# fix, test, commit, push, open the pull request",
        "git add -p && git commit",
        `git push -u ${remote} hotfix/urgent`,
      ],
      review: [
        "# Review a pull request without touching your own work",
        `git fetch ${remote} pull/123/head:pr-123   # GitHub; GitLab: merge-requests/123/head`,
        `git worktree add ${dir} pr-123`,
        `cd ${dir}`,
        "# run it, test it, then come back",
      ],
      "parallel-build": [
        "# Keep a long build or test run going on one commit while you continue working",
        `git worktree add --detach ${dir} ${remote}/${main}`,
        `cd ${dir} && <your long build command>`,
      ],
    }[sc];
    return out(
      [
        ...body,
        "",
        "# when done (see the removal tool for the preview and backup steps)",
        `cd - && git worktree remove ${dir}`,
        "git branch -d hotfix/urgent   # only if it was merged",
      ].join("\n"),
      "worktree-workflow.sh",
    );
  },
});

const compare = tool({
  kh: "ការប្រៀបធៀប Git Submodule និង Subtree",
  kind: "ref",
  subj: [
    "Git submodules and Git subtree side by side (history, cloning, updating, contributing back, tooling)",
    "Git submodule និង Git subtree ដាក់ទន្ទឹមគ្នា (ប្រវត្តិ ការ clone ការអាប់ដេត ការចូលរួមត្រឡប់ ឧបករណ៍)",
  ],
  options: [se("format", ["table", "markdown"], "table", "Plain table or Markdown table.", "តារាងធម្មតា ឬតារាង Markdown។")],
  samples: [{}, { format: "markdown" }],
  related: ["git-submodule-add-command-generator", "git-subtree-add-command-generator", "git-subtree-migration-planner"],
  refs: ["git-submodule", "git-subtree", "pro-git"],
  run: (o) => {
    const rows = [
      ["", "Submodule", "Subtree"],
      ["What is stored", "a pointer to one commit of the other repository", "a copy of the files, with merged history"],
      ["Clone", "needs --recurse-submodules or a second command", "plain git clone is enough"],
      ["Update", "git submodule update --remote, then commit the pointer", "git subtree pull (merge)"],
      ["Contribute back", "commit and push inside the submodule", "git subtree push (creates new commits)"],
      ["Repository size", "small", "grows with the imported history (--squash helps)"],
      ["Pitfalls", "detached HEAD, forgotten pointer commits, CI needs extra steps", "history mix, inconsistent --squash use"],
      ["Tooling", "built in, widely supported by hosts", "contrib command, less IDE support"],
      ["Best for", "pinned, versioned dependencies you rarely edit", "code you vendor and sometimes change, simple for users"],
    ].map((row) => row.map(gitLabel));
    if (o.choice("format", ["table", "markdown"] as const, "table") === "markdown")
      return out(
        [`| ${rows[0].join(" | ")} |`, "|---|---|---|", ...rows.slice(1).map((r) => `| ${r.join(" | ")} |`)].join("\n"),
        "submodule-vs-subtree.md",
        {},
        "text/markdown",
      );
    const w = [0, 1, 2].map((i) => Math.max(...rows.map((r) => r[i].length)));
    return out(
      rows
        .map((r, i) =>
          [
            r
              .map((c, j) => c.padEnd(w[j]))
              .join("  ")
              .trimEnd(),
            ...(i === 0 ? [w.map((n) => "-".repeat(n)).join("  ")] : []),
          ].join("\n"),
        )
        .join("\n"),
      "submodule-vs-subtree.txt",
    );
  },
});

export const subtreeTools: Record<string, GitTool> = {
  "git-subtree-add-command-generator": sub("add"),
  "git-subtree-pull-command-generator": sub("pull"),
  "git-subtree-push-command-generator": sub("push"),
  "git-subtree-split-command-generator": split,
  "git-subtree-migration-planner": migration,
  "git-worktree-add-command-generator": wtAdd,
  "git-worktree-list-command-generator": wtList,
  "git-worktree-move-command-generator": wtMove,
  "git-worktree-remove-command-generator": wtRemove,
  "git-worktree-prune-command-generator": wtPrune,
  "git-worktree-lock-command-generator": wtLock,
  "git-worktree-configuration-analyzer": wtAnalyze,
  "git-worktree-workflow-generator": wtFlow,
  "git-submodule-vs-subtree-comparison": compare,
};
