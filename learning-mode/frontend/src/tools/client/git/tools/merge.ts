import { gitLabel } from "../core/kh-table";
/* Git Tools module merge (agent B): merge command builders, strategies, three-way merge and conflict marker tools. */
import { Graph, parseGraphLog } from "../core/b-graph";
import { hasMarkers, parseConflicts, resolveConflicts, stripMarkers, type Choice } from "../core/b-conflict";
import { merge3Text, wordDiff } from "../core/b-diffalg";
import { SAMPLE_CONFLICT, SAMPLE_CONFLICT_DIFF3, SAMPLE_GRAPH_LOG } from "../core/b-samples";
import {
  bo,
  clean,
  destructive,
  G,
  inp,
  json,
  kv,
  mk,
  need,
  note,
  nu,
  out,
  pad,
  refOpt,
  section,
  se,
  shellOf,
  splitSections,
  table,
  ta,
  tx,
  withRelated,
  type GitTool,
  type Opts,
  S,
} from "../core/b-kit";
import { mergeMore } from "./merge-more";

const SHELL = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
const SRC = tx("source", "feature/login", "Branch (or commit) to merge in.", "branch (ឬ commit) ដែលត្រូវបញ្ចូល។");
const TGT = tx("target", "main", "Branch that receives the merge.", "branch ដែលទទួលការបញ្ចូល។");
const IN_FILE = inp(
  "Paste a file that contains <<<<<<< ======= >>>>>>> conflict markers.",
  "បិទភ្ជាប់ឯកសារដែលមានសញ្ញា conflict <<<<<<< ======= >>>>>>>។",
);
const mrefs = ["git-merge", "pro-git"] as const;

export const mergeTools: Record<string, GitTool> = withRelated({
  "git-merge-command-builder": mk({
    kind: "gen",
    refs: mrefs,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Merge",
    ov: [
      "Builds a git merge command from your choices (fast-forward mode, strategy, strategy option, message) with read-only checks before and abort steps after.",
      "បង្កើតពាក្យបញ្ជា git merge ពីជម្រើសរបស់អ្នក (របៀប fast-forward យុទ្ធសាស្ត្រ ជម្រើសយុទ្ធសាស្ត្រ សារ) ជាមួយការពិនិត្យអានតែប៉ុណ្ណោះមុន និងជំហានបោះបង់ក្រោយ។",
    ],
    opts: [
      SRC,
      TGT,
      se(
        "ff",
        ["default", "ff-only", "no-ff", "squash"],
        "default",
        "Fast-forward behaviour: default lets git decide, ff-only refuses a merge commit, no-ff always makes one, squash stages the changes without a merge commit.",
        "របៀប fast-forward៖ default ឲ្យ git សម្រេច ff-only បដិសេធ merge commit no-ff បង្កើតជានិច្ច squash ដាក់ការផ្លាស់ប្តូរដោយគ្មាន merge commit។",
      ),
      se(
        "strategy",
        ["default", "ort", "recursive", "resolve", "octopus", "ours", "subtree"],
        "default",
        "Merge strategy (-s). ours keeps your tree and only records the merge.",
        "យុទ្ធសាស្ត្របញ្ចូល (-s)។ ours រក្សា tree របស់អ្នក ហើយកត់ត្រាតែការបញ្ចូល។",
      ),
      se(
        "strategyOption",
        ["none", "ours", "theirs", "patience", "histogram", "ignore-space-change", "ignore-all-space", "renormalize", "no-renames"],
        "none",
        "Strategy option (-X). ours/theirs only decide conflicting hunks.",
        "ជម្រើសយុទ្ធសាស្ត្រ (-X)។ ours/theirs សម្រេចតែ hunk ដែលមានជម្លោះ។",
      ),
      tx("message", "", "Merge commit message (-m). Empty uses git's default.", "សារ merge commit (-m)។ ទទេប្រើលំនាំដើមរបស់ git។"),
      bo("signoff", false, "Add a Signed-off-by line.", "បន្ថែមបន្ទាត់ Signed-off-by។"),
      bo(
        "noCommit",
        false,
        "Stop before committing so you can inspect the result (--no-commit).",
        "ឈប់មុន commit ដើម្បីពិនិត្យលទ្ធផល (--no-commit)។",
      ),
      bo("preflight", true, "Include the read-only checks to run first.", "រួមបញ្ចូលការពិនិត្យអានតែប៉ុណ្ណោះដែលត្រូវរត់មុន។"),
      SHELL,
    ],
    s: [
      { source: "feature/login" },
      {
        source: "release/1.2",
        target: "main",
        ff: "no-ff",
        message: "Merge release 1.2",
        strategyOption: "patience",
        signoff: true,
        shell: "powershell",
      },
    ],
    run: (o) => {
      const src = refOpt(o, "source", "feature/login");
      const tgt = refOpt(o, "target", "main");
      const ff = S(o, "ff", "default");
      const strat = S(o, "strategy", "default");
      const sopt = S(o, "strategyOption", "none");
      const msg = S(o, "message", "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      const args = ["merge"];
      if (ff === "ff-only") args.push("--ff-only");
      if (ff === "no-ff") args.push("--no-ff");
      if (ff === "squash") args.push("--squash");
      if (strat !== "default") args.push("-s", strat);
      if (sopt !== "none") args.push("-X", sopt);
      if (o.bool("signoff")) args.push("--signoff");
      if (o.bool("noCommit") && ff !== "squash") args.push("--no-commit");
      if (msg && ff !== "squash") args.push("-m", msg);
      args.push(src);
      const parts = [note(o, `Merge ${src} into ${tgt}`)];
      if (o.bool("preflight", true))
        parts.push(
          section(o, "1. Read-only checks (nothing changes)", [
            G(o, "fetch", "--all", "--prune"),
            G(o, "status", "--short"),
            G(o, "log", "--oneline", `${tgt}..${src}`),
            G(o, "diff", "--stat", `${tgt}...${src}`),
            G(o, "merge-tree", "--write-tree", tgt, src) +
              `   ${note(o, "dry run, Git 2.38+: prints a tree id, or the conflicting files")}`,
          ]),
        );
      parts.push(section(o, gitLabel("2. Merge"), [G(o, "switch", tgt), G(o, "merge", ...args.slice(1))]));
      if (ff === "squash")
        parts.push(
          section(o, "3. Squash leaves the changes staged: commit them yourself", [G(o, "commit", "-m", msg || `Squash merge ${src}`)]),
        );
      parts.push(
        section(o, "If the merge stops on conflicts", [
          G(o, "status"),
          `${note(o, "edit the conflicted files, then:")} ${G(o, "add", "<file>")}`,
          G(o, "commit"),
          note(o, "or give up and restore the state before the merge:"),
          G(o, "merge", "--abort"),
        ]),
      );
      const warn: string[] = [];
      if (strat === "ours")
        warn.push("WARNING: -s ours records the merge but throws away ALL changes of the other branch. It is not the same as -X ours.");
      if (sopt === "theirs" || sopt === "ours")
        warn.push(`NOTE: -X ${sopt} silently prefers one side in every conflicting hunk: review git diff afterwards.`);
      if (strat === "octopus")
        warn.push("NOTE: octopus merges several branches at once and refuses to resolve conflicts; give more than one branch name.");
      return out([...warn, ...(warn.length ? [""] : []), ...parts].join("\n"), "merge.sh", {});
    },
  }),

  "git-merge-strategy-selector": mk({
    kind: "calc",
    input: false,
    refs: ["git-merge", "git-rebase", "pro-git"],
    kh: "កម្មវិធីជ្រើសរើសយុទ្ធសាស្ត្របញ្ចូល Git",
    ov: [
      "Answer a few questions about the history you want and the branch you are merging, and get a recommended merge style with the command and the trade-offs.",
      "ឆ្លើយសំណួរមួយចំនួនអំពីប្រវត្តិដែលអ្នកចង់បាន និង branch ដែលអ្នកបញ្ចូល ហើយទទួលបានរបៀបបញ្ចូលដែលបានណែនាំ ជាមួយពាក្យបញ្ជា និងការដោះដូរ។",
    ],
    use: [
      "Pick the situation and preferences, then read the recommendation and the alternatives.",
      "ជ្រើសស្ថានភាព និងចំណូលចិត្ត រួចអានការណែនាំ និងជម្រើសផ្សេង។",
    ],
    opts: [
      se(
        "situation",
        [
          "feature-into-main",
          "main-into-feature",
          "hotfix-to-release",
          "long-lived-branches",
          "several-branches-at-once",
          "vendor-import",
          "abandon-branch-keep-record",
        ],
        "feature-into-main",
        "What you are doing.",
        "អ្វីដែលអ្នកកំពុងធ្វើ។",
      ),
      se(
        "history",
        ["keep-everything", "linear", "one-commit"],
        "keep-everything",
        "The history you want on the target: every commit with a merge commit, a straight line, or one commit per feature.",
        "ប្រវត្តិដែលអ្នកចង់បាននៅលើគោលដៅ៖ គ្រប់ commit ជាមួយ merge commit បន្ទាត់ត្រង់ ឬ commit មួយក្នុងមួយមុខងារ។",
      ),
      bo("shared", true, "The source branch was already pushed or used by other people.", "branch ប្រភពត្រូវបាន push រួច ឬមនុស្សផ្សេងប្រើ។"),
      bo("manyCommits", false, "The branch has noisy commits (wip, fixup, typo).", "branch មាន commit រញ៉េរញ៉ៃ (wip, fixup, typo)។"),
      TGT,
      SRC,
      SHELL,
    ],
    s: [
      { situation: "feature-into-main", history: "linear", shared: false, manyCommits: true },
      { situation: "hotfix-to-release", history: "keep-everything", shared: true },
    ],
    run: (o) => {
      const sit = S(o, "situation", "feature-into-main");
      const hist = S(o, "history", "keep-everything");
      const shared = o.bool("shared", true);
      const noisy = o.bool("manyCommits");
      const tgt = refOpt(o, "target", "main");
      const src = refOpt(o, "source", "feature/login");
      let rec: string;
      let cmds: string[];
      let why: string[];
      if (sit === "several-branches-at-once") {
        rec = "octopus merge";
        cmds = [G(o, "switch", tgt), G(o, "merge", "branch-a", "branch-b", "branch-c")];
        why = [
          "Only works when the branches do not conflict with each other.",
          "If any conflict appears git aborts: merge them one at a time instead.",
        ];
      } else if (sit === "vendor-import") {
        rec = "subtree merge";
        cmds = [G(o, "merge", "-s", "subtree", "--allow-unrelated-histories", src)];
        why = ["Brings an unrelated history in under a directory.", "See git subtree for a friendlier workflow."];
      } else if (sit === "abandon-branch-keep-record") {
        rec = "merge -s ours (record only)";
        cmds = [G(o, "switch", tgt), G(o, "merge", "-s", "ours", "-m", `Record ${src} as merged`, src)];
        why = [
          "The merge commit says the branch was merged, but none of its changes are taken.",
          "Use it only to mark an abandoned line as integrated.",
        ];
      } else if (sit === "main-into-feature") {
        if (shared || hist === "keep-everything") {
          rec = "merge the target into the feature branch";
          cmds = [G(o, "switch", src), G(o, "merge", tgt)];
          why = ["Safe for shared branches: no commit is rewritten.", "Produces a merge commit on the feature branch."];
        } else {
          rec = "rebase the feature branch onto the target";
          cmds = [
            G(o, "switch", src),
            G(o, "rebase", tgt),
            `${note(o, "then, once, because history was rewritten:")} ${G(o, "push", "--force-with-lease")}`,
          ];
          why = ["Keeps a straight line.", "Rewrites the branch: do not do it when others based work on it."];
        }
      } else if (hist === "one-commit" || (noisy && hist !== "keep-everything")) {
        rec = "squash merge";
        cmds = [G(o, "switch", tgt), G(o, "merge", "--squash", src), G(o, "commit", "-m", `Add ${src}`)];
        why = [
          "One clean commit per feature on the target.",
          "The branch's own commits are not in the target history: delete the branch afterwards with -D (git cannot see it as merged).",
        ];
      } else if (hist === "linear") {
        if (shared) {
          rec = "squash merge (rebase would rewrite a shared branch)";
          cmds = [G(o, "switch", tgt), G(o, "merge", "--squash", src), G(o, "commit")];
          why = ["The branch is shared, so rebasing it would rewrite commits others use."];
        } else {
          rec = "rebase, then fast-forward merge";
          cmds = [G(o, "switch", src), G(o, "rebase", tgt), G(o, "switch", tgt), G(o, "merge", "--ff-only", src)];
          why = ["Straight history with every commit kept.", "Only for branches nobody else uses."];
        }
      } else if (sit === "hotfix-to-release" || sit === "long-lived-branches") {
        rec = "merge commit (--no-ff)";
        cmds = [G(o, "switch", tgt), G(o, "merge", "--no-ff", src)];
        why = [
          "A merge commit keeps the integration point visible and easy to revert (git revert -m 1).",
          "Merge long-lived branches in both directions regularly to keep conflicts small.",
        ];
      } else {
        rec = "merge commit (--no-ff)";
        cmds = [G(o, "switch", tgt), G(o, "merge", "--no-ff", src)];
        why = ["Keeps every commit and the point where the feature joined.", "Easy to undo as a unit with git revert -m 1 <merge>."];
      }
      return out(
        [
          `Recommended: ${rec}`,
          "",
          ...cmds,
          "",
          "Why",
          ...why.map((w) => `- ${w}`),
          "",
          "Always preview first: git merge-tree --write-tree <target> <source>  (Git 2.38+)",
        ].join("\n"),
        "strategy.txt",
        {},
      );
    },
  }),

  "git-fast-forward-merge-generator": mk({
    kind: "gen",
    refs: mrefs,
    kh: "កម្មវិធីបង្កើត Git Fast-Forward Merge",
    ov: [
      "Generates the commands for a fast-forward only merge, the check that tells you whether one is possible, and what to do when it is not.",
      "បង្កើតពាក្យបញ្ជាសម្រាប់ការបញ្ចូលបែប fast-forward តែប៉ុណ្ណោះ ការពិនិត្យដែលប្រាប់ថាវាអាចធ្វើបានឬអត់ និងអ្វីដែលត្រូវធ្វើនៅពេលវាមិនអាច។",
    ],
    opts: [
      SRC,
      TGT,
      bo(
        "setDefault",
        false,
        "Also show how to make --ff-only the default for pulls and merges.",
        "បង្ហាញផងដែរពីរបៀបធ្វើ --ff-only ជាលំនាំដើមសម្រាប់ pull និង merge។",
      ),
      SHELL,
    ],
    s: [{ source: "feature/login" }, { source: "hotfix/1.2.1", target: "release/1.2", setDefault: true, shell: "cmd" }],
    run: (o) => {
      const src = refOpt(o, "source", "feature/login");
      const tgt = refOpt(o, "target", "main");
      const lines = [
        section(o, "1. Can it be a fast-forward? (exit code 0 = yes)", [
          G(o, "fetch", "origin"),
          G(o, "merge-base", "--is-ancestor", tgt, src),
        ]),
        section(o, gitLabel("2. Merge"), [G(o, "switch", tgt), G(o, "merge", "--ff-only", src)]),
        section(o, 'If git says "Not possible to fast-forward": the target has commits the branch lacks', [
          `${note(o, "option A: bring the branch up to date, then fast-forward")}`,
          G(o, "switch", src),
          G(o, "rebase", tgt),
          G(o, "switch", tgt),
          G(o, "merge", "--ff-only", src),
          note(o, "option B: accept a merge commit instead"),
          G(o, "merge", "--no-ff", src),
        ]),
      ];
      if (o.bool("setDefault"))
        lines.push(
          section(o, "Optional: only allow fast-forward merges when pulling (Git 2.0+)", [
            G(o, "config", "--global", "pull.ff", "only"),
            G(o, "config", "--global", "merge.ff", "only"),
          ]),
        );
      return out(lines.join("\n"), "ff-merge.sh", {});
    },
  }),

  "git-no-fast-forward-merge-generator": mk({
    kind: "gen",
    refs: mrefs,
    kh: "កម្មវិធីបង្កើត Git No-Fast-Forward Merge",
    ov: [
      "Generates a git merge --no-ff command that always creates a merge commit, with message, optional log summary and the config to make it the default for a branch.",
      "បង្កើតពាក្យបញ្ជា git merge --no-ff ដែលបង្កើត merge commit ជានិច្ច ជាមួយសារ សេចក្តីសង្ខេប log ជាជម្រើស និងការកំណត់ដើម្បីធ្វើវាជាលំនាំដើមសម្រាប់ branch។",
    ],
    opts: [
      SRC,
      TGT,
      tx("message", "", "Merge message (empty keeps git's default).", "សារបញ្ចូល (ទទេរក្សាលំនាំដើមរបស់ git)។"),
      nu(
        "log",
        0,
        0,
        100,
        "Add the one-line summaries of up to this many merged commits to the message (--log=<n>); 0 turns it off.",
        "បន្ថែមសេចក្តីសង្ខេបមួយបន្ទាត់នៃ commit ដែលបានបញ្ចូលរហូតដល់ចំនួននេះក្នុងសារ (--log=<n>); 0 បិទ។",
      ),
      bo(
        "setConfig",
        false,
        "Show how to make no-ff the default for the target branch.",
        "បង្ហាញពីរបៀបធ្វើ no-ff ជាលំនាំដើមសម្រាប់ branch គោលដៅ។",
      ),
      SHELL,
    ],
    s: [
      { source: "feature/login" },
      { source: "feature/search", target: "develop", message: "Merge feature/search", log: 10, setConfig: true },
    ],
    run: (o) => {
      const src = refOpt(o, "source", "feature/login");
      const tgt = refOpt(o, "target", "main");
      const msg = S(o, "message", "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      const log = o.int("log", 0, 0, 100);
      const a = ["merge", "--no-ff"];
      if (log > 0) a.push(`--log=${log}`);
      if (msg) a.push("-m", msg);
      a.push(src);
      const lines = [
        section(o, "Merge with a merge commit, even when a fast-forward would be possible", [G(o, "switch", tgt), G(o, ...a)]),
        section(o, "Check the result", [
          G(o, "log", "--graph", "--oneline", "--first-parent", "-5"),
          G(o, "show", "--stat", "--first-parent", "HEAD"),
        ]),
        section(o, "Undo it later as one unit (new commit, safe on shared branches)", [G(o, "revert", "-m", "1", "<merge-commit>")]),
      ];
      if (o.bool("setConfig"))
        lines.push(
          section(o, `Make --no-ff the default for merges into ${tgt}`, [
            G(o, "config", `branch.${tgt}.mergeoptions`, "--no-ff"),
            note(o, "or for every merge (Git 1.7.6+):"),
            G(o, "config", "--global", "merge.ff", "false"),
          ]),
        );
      return out(lines.join("\n"), "no-ff-merge.sh", {});
    },
  }),

  "git-squash-merge-generator": mk({
    kind: "gen",
    refs: mrefs,
    kh: "កម្មវិធីបង្កើត Git Squash Merge",
    ov: [
      "Generates a squash merge: the commands, a commit message with the list of squashed commits and optional co-author lines, and the branch cleanup (which needs -D and a confirmation).",
      "បង្កើត squash merge៖ ពាក្យបញ្ជា សារ commit ជាមួយបញ្ជី commit ដែលបានបង្រួម និងបន្ទាត់អ្នកនិពន្ធរួមជាជម្រើស និងការសម្អាត branch (ដែលត្រូវការ -D និងការបញ្ជាក់)។",
    ],
    opts: [
      SRC,
      TGT,
      tx("subject", "Add login", "Subject line of the squash commit.", "បន្ទាត់ប្រធានបទនៃ squash commit។"),
      ta(
        "commits",
        "One-line summaries of the squashed commits (optional), one per line.",
        "សេចក្តីសង្ខេបមួយបន្ទាត់នៃ commit ដែលបានបង្រួម (ជាជម្រើស) មួយក្នុងមួយបន្ទាត់។",
      ),
      ta("coAuthors", "Co-authors, one per line: Name <email>.", "អ្នកនិពន្ធរួម មួយក្នុងមួយបន្ទាត់៖ ឈ្មោះ <email>។"),
      bo(
        "confirm",
        false,
        "I understand: show the command that deletes the squashed branch with -D.",
        "ខ្ញុំយល់ហើយ៖ បង្ហាញពាក្យបញ្ជាដែលលុប branch ដែលបានបង្រួមដោយ -D។",
      ),
      SHELL,
    ],
    s: [
      {
        source: "feature/login",
        subject: "Add login form",
        commits: "Add form\nFix typo\nWire submit handler",
        coAuthors: "Sok Dara <dara@example.com>",
      },
      { source: "bugfix/null-check", subject: "Fix null check", confirm: true },
    ],
    run: (o) => {
      const src = refOpt(o, "source", "feature/login");
      const tgt = refOpt(o, "target", "main");
      const subject =
        S(o, "subject", "")
          .replace(/[\r\n]+/g, " ")
          .trim() || `Squash ${src}`;
      const commits = clean(S(o, "commits", ""))
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const co = clean(S(o, "coAuthors", ""))
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const body = [
        ...(commits.length ? ["", ...commits.map((c) => `* ${c}`)] : []),
        ...(co.length ? ["", ...co.map((c) => `Co-authored-by: ${c.replace(/[\r\n]/g, " ")}`)] : []),
      ];
      const msgArgs = ["commit", "-m", subject, ...(body.length ? ["-m", body.join("\n").trim()] : [])];
      const lines = [
        section(o, "1. Preview what will be squashed", [
          G(o, "log", "--oneline", `${tgt}..${src}`),
          G(o, "diff", "--stat", `${tgt}...${src}`),
        ]),
        section(o, "2. Squash merge (stages the changes, creates no commit)", [
          G(o, "switch", tgt),
          G(o, "merge", "--squash", src),
          G(o, ...msgArgs),
        ]),
        section(o, "3. Verify: no difference must remain between the branch and the target", [G(o, "diff", "--stat", tgt, src)]),
      ];
      lines.push(
        destructive({
          warn: `Deleting ${src} with -D drops its commits from your repository: after a squash git cannot see the branch as merged, so plain -d refuses.`,
          recover: `git reflog, then git branch ${src} <sha> (until reflog entries expire, 90 days by default)`,
          preview: [G(o, "log", "--oneline", `${tgt}..${src}`), G(o, "diff", "--stat", tgt, src)],
          backup: [G(o, "branch", `backup/${src.replace(/\//g, "-")}`, src)],
          command: [G(o, "branch", "-D", src), G(o, "push", "origin", "--delete", src)],
          confirm: o.bool("confirm"),
        }),
      );
      return out(lines.join("\n"), "squash-merge.sh", {});
    },
  }),

  "git-merge-conflict-viewer": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-merge", "git-mergetool"],
    kh: "កម្មវិធីមើលជម្លោះ Git Merge",
    ov: [
      "Shows every conflict of a pasted file: location, labels, our and their lines side by side, the base lines for diff3 style and a few lines of context.",
      "បង្ហាញជម្លោះនីមួយៗនៃឯកសារដែលបានបិទភ្ជាប់៖ ទីតាំង ស្លាក បន្ទាត់របស់យើង និងរបស់ពួកគេដាក់ជាប់គ្នា បន្ទាត់មូលដ្ឋានសម្រាប់ទម្រង់ diff3 និងបរិបទមួយចំនួន។",
    ],
    opts: [IN_FILE, nu("width", 40, 16, 120, "Column width of the side-by-side view.", "ទទឹងជួរនៃទិដ្ឋភាពពីរជួរ។")],
    s: [{ input: SAMPLE_CONFLICT }, { input: SAMPLE_CONFLICT_DIFF3, width: 30 }],
    run: (o, text) => {
      const p = parseConflicts(need(text));
      if (p.conflicts.length === 0 && p.problems.length === 0) return out("No conflict markers found.", "conflicts.txt", { conflicts: 0 });
      const w = o.int("width", 40, 16, 120);
      const cut = (s: string) => (s.length > w ? `${s.slice(0, w - 1)}…` : s);
      const lines: string[] = [`${p.conflicts.length} conflict(s) in ${p.lines} lines`];
      for (const c of p.conflicts) {
        lines.push("", `Conflict ${c.index}: lines ${c.start}-${c.end}  ours "${c.oursLabel}" vs theirs "${c.theirsLabel}"`);
        const n = Math.max(c.ours.length, c.theirs.length);
        lines.push(`${pad(`OURS (${c.ours.length})`, w)} | THEIRS (${c.theirs.length})`, `${"-".repeat(w)}-+-${"-".repeat(w)}`);
        for (let i = 0; i < n; i += 1) lines.push(`${pad(cut(c.ours[i] ?? ""), w)} | ${cut(c.theirs[i] ?? "")}`);
        if (c.base) lines.push(`BASE "${c.baseLabel}":`, ...c.base.map((b) => `  ${b}`));
      }
      for (const pr of p.problems) lines.push("", `PROBLEM line ${pr.line}: ${pr.message}`);
      return out(lines.join("\n"), "conflicts.txt", { conflicts: p.conflicts.length, problems: p.problems.length });
    },
  }),

  "git-merge-conflict-parser": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-merge"],
    kh: "កម្មវិធីញែកជម្លោះ Git Merge",
    ov: [
      "Parses conflict markers (merge, diff3 and zdiff3 styles) into JSON: line ranges, labels and the lines of each side.",
      "ញែកសញ្ញា conflict (ទម្រង់ merge, diff3 និង zdiff3) ទៅជា JSON៖ ជួរបន្ទាត់ ស្លាក និងបន្ទាត់នៃផ្នែកនីមួយៗ។",
    ],
    opts: [IN_FILE],
    s: [{ input: SAMPLE_CONFLICT }, { input: SAMPLE_CONFLICT_DIFF3 }],
    run: (_o, text) => {
      const p = parseConflicts(need(text));
      return out(
        json({
          lines: p.lines,
          conflicts: p.conflicts.map((c) => ({
            index: c.index,
            start: c.start,
            separator: c.mid,
            end: c.end,
            oursLabel: c.oursLabel,
            theirsLabel: c.theirsLabel,
            baseLabel: c.baseLabel,
            ours: c.ours,
            base: c.base,
            theirs: c.theirs,
          })),
          problems: p.problems,
        }),
        "conflicts.json",
        { conflicts: p.conflicts.length },
        "application/json",
      );
    },
  }),

  "git-three-way-merge-tool": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-merge", "git-mergetool"],
    kh: "ឧបករណ៍បញ្ចូលបីផ្លូវរបស់ Git",
    ov: [
      "Merges three versions of a text (common ancestor, ours, theirs) the way git merge-file does, with conflict markers in merge, diff3 or zdiff3 style or an automatic choice.",
      "បញ្ចូលអត្ថបទបីកំណែ (បុព្វបុរសរួម របស់យើង របស់ពួកគេ) ដូច git merge-file ជាមួយសញ្ញា conflict ក្នុងទម្រង់ merge, diff3 ឬ zdiff3 ឬជម្រើសស្វ័យប្រវត្តិ។",
    ],
    opts: [
      inp(
        "Three sections: a line === BASE === then the common ancestor, === OURS === then your version, === THEIRS === then the other version.",
        "បីផ្នែក៖ បន្ទាត់ === BASE === រួចបុព្វបុរសរួម === OURS === រួចកំណែរបស់អ្នក === THEIRS === រួចកំណែផ្សេង។",
      ),
      se(
        "style",
        ["merge", "diff3", "zdiff3"],
        "merge",
        "Conflict marker style (merge.conflictStyle).",
        "ទម្រង់សញ្ញា conflict (merge.conflictStyle)។",
      ),
      se(
        "favor",
        ["none", "ours", "theirs", "union"],
        "none",
        "Resolve conflicts automatically: ours, theirs, or union (both sides). none keeps markers.",
        "ដោះស្រាយជម្លោះដោយស្វ័យប្រវត្តិ៖ ours, theirs ឬ union (ទាំងពីរ)។ none រក្សាសញ្ញា។",
      ),
      tx("oursLabel", "ours", "Label after <<<<<<<.", "ស្លាកបន្ទាប់ពី <<<<<<<។"),
      tx("theirsLabel", "theirs", "Label after >>>>>>>.", "ស្លាកបន្ទាប់ពី >>>>>>>។"),
    ],
    s: [
      { input: "=== BASE ===\nline1\nline2\nline3\n=== OURS ===\nline1\nours2\nline3\n=== THEIRS ===\nline1\nline2\nline3\nline4\n" },
      {
        input: "=== BASE ===\ncolor: red\n=== OURS ===\ncolor: blue\n=== THEIRS ===\ncolor: green\n",
        style: "diff3",
        oursLabel: "HEAD",
        theirsLabel: "feature",
      },
    ],
    run: (o, text) => {
      const s = splitSections(clean(text), ["BASE", "OURS", "THEIRS"]);
      const nlx = (x: string) => (x === "" || x.endsWith("\n") ? x : `${x}\n`);
      const style = o.choice("style", ["merge", "diff3", "zdiff3"], "merge");
      const r = merge3Text(nlx(s.BASE), nlx(s.OURS), nlx(s.THEIRS), {
        oursLabel: S(o, "oursLabel", "ours").replace(/[\r\n]/g, " "),
        theirsLabel: S(o, "theirsLabel", "theirs").replace(/[\r\n]/g, " "),
        baseLabel: "base",
        style,
      });
      const favor = S(o, "favor", "none");
      if (favor !== "none" && r.conflicts > 0) {
        const res = resolveConflicts(r.text, favor as Choice);
        return out(res.text, "merged.txt", { conflicts: 0, autoResolved: res.resolved });
      }
      return out(r.text, "merged.txt", { conflicts: r.conflicts });
    },
  }),

  "git-merge-conflict-detector": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-merge", "git-status"],
    kh: "កម្មវិធីរកជម្លោះ Git Merge",
    ov: [
      "Detects conflicts in pasted text: marker blocks in a file, the unmerged codes of git status --short (UU, AA, DU...), or CONFLICT lines of a merge, rebase or cherry-pick output.",
      "រកជម្លោះក្នុងអត្ថបទដែលបានបិទភ្ជាប់៖ ប្លុកសញ្ញាក្នុងឯកសារ កូដ unmerged នៃ git status --short (UU, AA, DU...) ឬបន្ទាត់ CONFLICT នៃលទ្ធផល merge, rebase ឬ cherry-pick។",
    ],
    opts: [
      inp(
        "Paste a file with markers, git status --short output, or the text printed by a failed merge.",
        "បិទភ្ជាប់ឯកសារដែលមានសញ្ញា លទ្ធផល git status --short ឬអត្ថបទដែលបោះពុម្ពដោយ merge ដែលបរាជ័យ។",
      ),
    ],
    s: [
      {
        input:
          "Auto-merging src/app.js\nCONFLICT (content): Merge conflict in src/app.js\nCONFLICT (modify/delete): old.txt deleted in HEAD and modified in feature.\nAutomatic merge failed; fix conflicts and then commit the result.\n",
      },
      { input: "UU src/app.js\nAA docs/readme.md\nDU old.txt\nM  ok.txt\n?? new.txt\n" },
    ],
    run: (_o, text) => {
      const t = need(text);
      const lines: string[] = [];
      let found = 0;
      const codes: Record<string, string> = {
        UU: "both modified",
        AA: "both added",
        DD: "both deleted",
        AU: "added by us",
        UA: "added by them",
        DU: "deleted by us, modified by them",
        UD: "deleted by them, modified by us",
      };
      for (const l of t.split(/\r?\n/)) {
        const m = /^(UU|AA|DD|AU|UA|DU|UD) (.+)$/.exec(l);
        if (m) {
          found += 1;
          lines.push(`unmerged ${m[1]}: ${m[2]}  (${codes[m[1]]})`);
        }
        const c = /^CONFLICT \(([^)]+)\): (.*)$/.exec(l.trim());
        if (c) {
          found += 1;
          lines.push(`conflict [${c[1]}]: ${c[2]}`);
        }
      }
      if (hasMarkers(t)) {
        const p = parseConflicts(t);
        found += p.conflicts.length;
        lines.push(
          `${p.conflicts.length} marker block(s)${p.conflicts.length ? `: lines ${p.conflicts.map((c) => `${c.start}-${c.end}`).join(", ")}` : ""}`,
        );
        for (const pr of p.problems) lines.push(`marker problem at line ${pr.line}: ${pr.message}`);
      }
      const head = found === 0 ? ["No conflict found."] : [`${found} conflict item(s) found.`, ""];
      const next =
        found === 0
          ? []
          : [
              "",
              "Next: git status (see Unmerged paths), edit each file, git add <file>, then git commit (merge) or git rebase --continue / git cherry-pick --continue. To give up: git merge --abort / git rebase --abort.",
            ];
      return out([...head, ...lines, ...next].join("\n"), "detected.txt", { found });
    },
  }),

  ...mergeMore,
});

export type { Opts };
export { kv, shellOf, table, json, wordDiff, stripMarkers, Graph, parseGraphLog, SAMPLE_GRAPH_LOG, G, pad };
