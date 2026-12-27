/* Git Workflow Tools, part 2: team, pull/merge request, review, hotfix, rollback, contribution, monorepo, multi-repo and the branch-list checker. */
import { O, bo, destructive, inp, invalid, lines, nu, out, refName, revArg, se, sq, tool, tx, type GitTool } from "../core/c-kit";

const REFS = ["git-workflows", "git-branching", "pro-git"];

const team = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារក្រុម Git",
  kind: "gen",
  subj: [
    "a team Git workflow agreement (branches, reviews, merge rules, definition of done)",
    "កិច្ចព្រមព្រៀងលំហូរការងារ Git របស់ក្រុម (branch ការត្រួតពិនិត្យ ច្បាប់ merge និយមន័យនៃការបញ្ចប់)",
  ],
  options: [
    nu("members", 6, 1, 500, "Number of developers in the team.", "ចំនួនអ្នកអភិវឌ្ឍក្នុងក្រុម។"),
    nu("approvals", 1, 0, 10, "Approvals required before a merge.", "ចំនួនការអនុម័តដែលត្រូវការមុន merge។"),
    se("merge", ["squash", "merge", "rebase"], "squash", "Merge method used on the host.", "វិធី merge ដែលប្រើនៅលើ host។"),
    O.main(),
    bo("ci", true, "Require passing CI checks before merge.", "តម្រូវឱ្យ CI ជាប់មុន merge។"),
  ],
  samples: [{}, { members: 25, approvals: 2, merge: "merge", main: "master", ci: true }],
  related: ["git-code-review-workflow-generator", "git-branching-strategy-generator", "pull-request-approval-rule-generator"],
  refs: REFS,
  run: (o) => {
    const m = o.int("members", 6, 1, 500);
    const a = o.int("approvals", 1, 0, 10);
    const main = refName(o.str("main", "main") ?? "main", "main");
    const merge = o.choice("merge", ["squash", "merge", "rebase"] as const, "squash");
    const ci = o.bool("ci", true);
    const t = [
      "Team Git workflow agreement",
      "===========================",
      `Team size: ${m}. Default branch: ${main}.`,
      "",
      "Branches",
      `- ${main} is protected; nobody pushes to it directly.`,
      "- Work happens on short-lived branches named type/short-description (feat/, fix/, docs/, chore/).",
      m > 15
        ? "- With a team this size prefer a merge queue and CODEOWNERS so reviews do not queue on one person."
        : "- Keep branches under a few days old; rebase or merge the default branch when it moves.",
      "",
      "Review and merge",
      `- ${a === 0 ? "No approval is required (acceptable only for very small trusted teams)." : `${a} approval${a > 1 ? "s" : ""} required; the author cannot approve their own change.`}`,
      `- Merge method: ${merge}.${merge === "squash" ? " The squash title must follow the commit convention." : ""}`,
      ci
        ? "- All required CI checks must pass; a red default branch is fixed or reverted first."
        : "- CI checks are advisory (not recommended).",
      "- Resolve every review thread before merging.",
      "",
      "Definition of done",
      "- Tests added or updated, documentation updated, no new secrets, changelog entry when user-visible.",
      "",
      "Release and hotfix",
      `- Releases are tagged on ${main}; hotfixes follow the hotfix workflow and are merged back the same day.`,
    ];
    return out(t.join("\n"), "team-workflow.md", {}, "text/markdown");
  },
});

const prFlow = (host: "github" | "gitlab"): GitTool =>
  tool({
    kh: host === "github" ? "កម្មវិធីបង្កើតលំហូរការងារ Pull Request របស់ Git" : "កម្មវិធីបង្កើតលំហូរការងារ Merge Request របស់ Git",
    kind: "gen",
    subj:
      host === "github"
        ? [
            "a pull request workflow with the gh and git commands for each step",
            "លំហូរការងារ pull request ជាមួយពាក្យបញ្ជា gh និង git សម្រាប់ជំហាននីមួយៗ",
          ]
        : [
            "a merge request workflow with the glab and git commands for each step",
            "លំហូរការងារ merge request ជាមួយពាក្យបញ្ជា glab និង git សម្រាប់ជំហាននីមួយៗ",
          ],
    options: [
      O.main(),
      O.remote(),
      tx("branch", host === "github" ? "feat/add-search" : "feat/add-search", "Name of the topic branch.", "ឈ្មោះ topic branch។"),
      se("merge", ["squash", "merge", "rebase"], "squash", "Merge method.", "វិធី merge។"),
      bo("draft", true, "Open as a draft first.", "បើកជា draft ជាមុន។"),
    ],
    samples: [{}, { main: "develop", remote: "upstream", branch: "fix/login", merge: "rebase", draft: false }],
    related:
      host === "github"
        ? ["git-merge-request-workflow-generator", "pull-request-template-generator", "git-code-review-workflow-generator"]
        : ["git-pull-request-workflow-generator", "merge-request-template-generator", "git-code-review-workflow-generator"],
    refs: host === "github" ? ["github-pull-requests", "git-workflows"] : ["gitlab-merge-requests", "git-workflows"],
    run: (o) => {
      const main = refName(o.str("main", "main") ?? "main", "main");
      const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
      const br = refName(o.str("branch", "feat/add-search") ?? "x", "branch");
      const merge = o.choice("merge", ["squash", "merge", "rebase"] as const, "squash");
      const draft = o.bool("draft", true);
      const gh = host === "github";
      const t = [
        `# ${gh ? "Pull request" : "Merge request"} workflow (commands for you to review and run)`,
        "",
        "# 1. start from an up-to-date base",
        `git fetch ${remote}`,
        `git switch -c ${br} ${remote}/${main}`,
        "",
        "# 2. commit small, reviewable steps",
        "git add -p",
        "git commit",
        "",
        `# 3. publish and open the ${gh ? "pull request" : "merge request"}`,
        gh ? `git push -u ${remote} ${br}` : `git push -u -o merge_request.create -o merge_request.target=${main} ${remote} ${br}`,
        gh
          ? `gh pr create --base ${main} --head ${br} --fill${draft ? " --draft" : ""}`
          : `glab mr create --target-branch ${main} --fill${draft ? " --draft" : ""}`,
        "",
        "# 4. follow the checks and address review comments",
        gh ? "gh pr checks --watch" : "glab ci status",
        gh ? "gh pr view --comments" : "glab mr view --comments",
        "",
        "# 5. keep the branch current if the base moved",
        `git fetch ${remote} && git rebase ${remote}/${main}`,
        `git push --force-with-lease=${br} --force-if-includes ${remote} ${br}   # only your own review branch; never the shared base`,
        "",
        "# 6. mark ready and merge after approval and green checks",
        gh ? "gh pr ready" : "glab mr update --ready",
        gh
          ? `gh pr merge --${merge} --delete-branch`
          : ["glab mr merge", merge === "merge" ? "" : `--${merge}`, "--remove-source-branch"].filter(Boolean).join(" "),
        "",
        "# 7. clean up locally",
        `git switch ${main} && git pull --ff-only && git branch -d ${br}`,
      ];
      return out(t.join("\n"), `${gh ? "pr" : "mr"}-workflow.sh`);
    },
  });

const review = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារត្រួតពិនិត្យកូដ Git",
  kind: "gen",
  subj: [
    "a code review workflow (roles, response times, size limit, comment labels)",
    "លំហូរការងារត្រួតពិនិត្យកូដ (តួនាទី ពេលវេលាឆ្លើយតប ដែនកំណត់ទំហំ ស្លាកមតិយោបល់)",
  ],
  options: [
    nu("sla", 24, 1, 240, "Hours within which a first review is expected.", "ម៉ោងដែលរំពឹងថានឹងមានការត្រួតពិនិត្យដំបូង។"),
    nu(
      "maxLines",
      400,
      10,
      100000,
      "Preferred maximum changed lines per pull request.",
      "ចំនួនបន្ទាត់ផ្លាស់ប្តូរអតិបរមាដែលពេញចិត្តក្នុងមួយ pull request។",
    ),
    nu("reviewers", 1, 1, 10, "Reviewers per change.", "អ្នកត្រួតពិនិត្យក្នុងមួយការផ្លាស់ប្តូរ។"),
  ],
  samples: [{}, { sla: 8, maxLines: 250, reviewers: 2 }],
  related: ["pull-request-review-checklist-generator", "pull-request-review-comment-generator", "git-team-workflow-generator"],
  refs: ["github-pull-requests", "gitlab-merge-requests", "git-workflows"],
  run: (o) => {
    const sla = o.int("sla", 24, 1, 240);
    const max = o.int("maxLines", 400, 10, 100000);
    const rv = o.int("reviewers", 1, 1, 10);
    return out(
      [
        "Code review workflow",
        "====================",
        "Author",
        `- Keep the change under about ${max} changed lines; split larger work into stacked or sequential pull requests.`,
        "- Write what changed and why, how it was tested and what to look at first.",
        "- Review your own diff before asking others.",
        "",
        "Reviewer",
        `- ${rv} reviewer${rv > 1 ? "s" : ""} per change; first response within ${sla} hours (working hours).`,
        "- Review in this order: design and risk, correctness and tests, readability, style (leave style to linters).",
        "- Label comments: blocking: must change; suggestion: optional; question: needs an answer; nit: trivial, no need to reply.",
        "",
        "Resolution",
        "- The author answers every thread; the thread opener resolves it.",
        "- Approve only what you would be willing to maintain. Re-review after substantial changes.",
        "- Merge when approvals are in, checks are green and no blocking thread is open.",
      ].join("\n"),
      "code-review-workflow.md",
      {},
      "text/markdown",
    );
  },
});

const hotfix = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារ hotfix របស់ Git",
  kind: "gen",
  subj: [
    "a hotfix workflow for an urgent production fix, with the merge-back and tag steps",
    "លំហូរការងារ hotfix សម្រាប់ជួសជុលបន្ទាន់លើផលិតកម្ម រួមទាំងជំហាន merge ត្រឡប់ និង tag",
  ],
  options: [
    O.main(),
    tx(
      "develop",
      "develop",
      "Integration branch the fix is merged back into (git-flow style teams).",
      "branch បញ្ចូលគ្នាដែលត្រូវ merge ការជួសជុលត្រឡប់ចូល។",
    ),
    tx("version", "1.4.1", "Version of the hotfix release.", "ជំនាន់នៃការចេញផ្សាយ hotfix។"),
    se(
      "base",
      ["main", "release"],
      "main",
      "Where the hotfix branches from: the default branch or a release branch.",
      "កន្លែងដែល hotfix បំបែកពី៖ branch លំនាំដើម ឬ release branch។",
    ),
    O.remote(),
  ],
  samples: [{}, { main: "master", develop: "dev", version: "2.0.3", base: "release", remote: "upstream" }],
  related: ["git-rollback-workflow-generator", "git-release-workflow-generator", "git-flow-workflow-generator"],
  refs: ["git-workflows", "git-tag", "git-cherry-pick"],
  run: (o) => {
    const main = refName(o.str("main", "main") ?? "main", "main");
    const dev = refName(o.str("develop", "develop") ?? "develop", "develop");
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const v = o.str("version", "1.4.1") ?? "";
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(v)) invalid("version must look like 1.4.1");
    const base = o.choice("base", ["main", "release"] as const, "main");
    const from = base === "main" ? main : `release/${v.split(".").slice(0, 2).join(".")}`;
    return out(
      [
        `# Hotfix ${v}: review each step, then run it in your own terminal`,
        `git fetch ${remote} --tags`,
        `git switch -c hotfix/${v} ${remote}/${from}`,
        "# make the smallest possible fix, add a test that fails without it",
        "git add -p && git commit",
        "",
        "# open a pull request for the fix and get it reviewed and green",
        `git push -u ${remote} hotfix/${v}`,
        `gh pr create --base ${from} --head hotfix/${v} --fill`,
        "",
        "# after the merge, tag the release on the branch that ships",
        `git switch ${from} && git pull --ff-only`,
        `git tag -a v${v} -m "Hotfix ${v}"`,
        `git push ${remote} v${v}`,
        "",
        `# merge the fix back so it is not lost${base === "release" ? " (fix lands in the default branch as well)" : ""}`,
        base === "release"
          ? `git switch ${main} && git cherry-pick -x v${v}`
          : `git switch ${dev} && git merge --no-ff ${main}   # only when you use a ${dev} branch`,
        "# delete the hotfix branch after both merges",
        `git branch -d hotfix/${v}`,
      ].join("\n"),
      "hotfix-workflow.sh",
    );
  },
});

const rollback = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារ rollback របស់ Git",
  kind: "guard",
  subj: [
    "a Git rollback (revert commit, revert merge, restore a file, or a local hard reset)",
    "ការ rollback Git (revert commit, revert merge, restore ឯកសារ ឬ hard reset ក្នុងម៉ាស៊ីន)",
  ],
  options: [
    se(
      "method",
      ["revert", "revert-merge", "restore-file", "reset-hard"],
      "revert",
      "Rollback method. revert is the safe default for shared branches.",
      "វិធី rollback។ revert ជាលំនាំដើមដែលមានសុវត្ថិភាពសម្រាប់ branch ដែលចែករំលែក។",
    ),
    tx("ref", "HEAD", "Commit to undo or go back to (sha, tag or HEAD~N).", "commit ដែលត្រូវ undo ឬត្រឡប់ទៅ (sha, tag ឬ HEAD~N)។"),
    tx("path", "src/app.ts", "File for restore-file.", "ឯកសារសម្រាប់ restore-file។"),
    tx("branch", "main", "Branch you are on.", "branch ដែលអ្នកកំពុងប្រើ។"),
    O.confirm(),
  ],
  samples: [
    { method: "revert", ref: "a1b2c3d" },
    { method: "reset-hard", ref: "HEAD~2", branch: "feat/search" },
  ],
  related: ["git-hotfix-workflow-generator", "git-workflow-best-practices-checker", "git-reset-command-generator"],
  refs: ["git-revert", "git-reset", "git-reflog", "git-restore"],
  run: (o) => {
    const method = o.choice("method", ["revert", "revert-merge", "restore-file", "reset-hard"] as const, "revert");
    const ref = revArg(o.str("ref", "HEAD") ?? "HEAD", "ref");
    const br = refName(o.str("branch", "main") ?? "main", "branch");
    if (method === "revert")
      return out(
        [
          `# Safe rollback: adds a new commit that undoes ${ref}; history is not rewritten, so it is safe on shared branches.`,
          `git show --stat ${ref}`,
          `git revert ${ref}`,
          `git push origin ${br}`,
        ].join("\n"),
        "rollback.sh",
      );
    if (method === "revert-merge")
      return out(
        [
          "# Revert a merge commit: -m 1 keeps the first parent (the branch you merged into). Check with: git show --format=%P -s " + ref,
          `git show --stat ${ref}`,
          `git revert -m 1 ${ref}`,
          "# Note: re-merging the same branch later needs the revert reverted first (git revert <the-revert-sha>).",
        ].join("\n"),
        "rollback.sh",
      );
    if (method === "restore-file") {
      const p = o.str("path", "src/app.ts") ?? "";
      if (!p || p.startsWith("-")) invalid("path must not be empty or start with a dash");
      return out(
        [
          `# Restore one file from ${ref} into the working tree (overwrites your uncommitted edits of that file)`,
          `git diff ${ref} -- ${sq(p)}`,
          `git restore --source=${ref} -- ${sq(p)}`,
        ].join("\n"),
        "rollback.sh",
      );
    }
    return out(
      destructive({
        title: `git reset --hard ${ref} moves ${br} back and discards uncommitted work`,
        lost: "all commits after the target on this branch (they stay only in the reflog) and every uncommitted change in tracked files",
        recover: "commits: git reflog, for about 90 days by default (gc.reflogExpire); uncommitted changes: not recoverable",
        preview: [`git status --short`, `git log --oneline ${ref}..HEAD`, `git diff --stat ${ref}`],
        backup: [`git branch backup/${br}-before-reset`, 'git stash push --include-untracked -m "before reset"   # keeps uncommitted work'],
        command: [
          `git reset --hard ${ref}`,
          `# if the branch was already pushed, do NOT force-push a shared branch; use git revert instead`,
        ],
        confirm: o.bool("confirm", false),
      }),
      "rollback.sh",
    );
  },
});

const contrib = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារចូលរួមចំណែក Git",
  kind: "gen",
  subj: [
    "the contribution steps for an open source project (fork, sync, branch, pull request)",
    "ជំហានចូលរួមចំណែកសម្រាប់គម្រោង open source (fork, sync, branch, pull request)",
  ],
  options: [
    tx("upstream", "OWNER/REPO", "Upstream repository as owner/name.", "repository ដើមជា owner/name។"),
    O.main(),
    tx("branch", "fix/typo", "Name of your topic branch.", "ឈ្មោះ topic branch របស់អ្នក។"),
  ],
  samples: [{}, { upstream: "acme/widgets", main: "master", branch: "docs/install-guide" }],
  related: ["forking-workflow-generator", "contribution-guide-generator", "git-pull-request-workflow-generator"],
  refs: ["github-pull-requests", "git-workflows"],
  run: (o) => {
    const up = o.str("upstream", "OWNER/REPO") ?? "";
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(up)) invalid("upstream must look like owner/name");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const br = refName(o.str("branch", "fix/typo") ?? "", "branch");
    const repo = up.split("/")[1];
    return out(
      [
        `# Contribute to ${up}`,
        `gh repo fork ${up} --clone`,
        `cd ${repo}`,
        "# gh adds the upstream remote; without gh:",
        `# git remote add upstream https://github.com/${up}.git`,
        "",
        "# keep your fork current (fast-forward only: it never rewrites your history)",
        `git fetch upstream`,
        `git switch ${main} && git merge --ff-only upstream/${main}`,
        `git push origin ${main}`,
        "",
        `git switch -c ${br}`,
        "# read CONTRIBUTING.md, make the change, run the project tests",
        "git add -p && git commit -s   # -s adds a Signed-off-by line when the project asks for DCO",
        `git push -u origin ${br}`,
        `gh pr create --repo ${up} --fill`,
      ].join("\n"),
      "contribution-workflow.sh",
    );
  },
});

const mono = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារ monorepo របស់ Git",
  kind: "gen",
  subj: [
    "a monorepo Git workflow (partial clone, sparse checkout, CODEOWNERS, path-filtered CI, per-package tags)",
    "លំហូរការងារ Git សម្រាប់ monorepo (partial clone, sparse checkout, CODEOWNERS, CI តាមផ្លូវ, tag តាមកញ្ចប់)",
  ],
  options: [
    tx("url", "https://github.com/acme/mono.git", "Repository URL without credentials.", "URL repository ដោយគ្មានព័ត៌មានសម្ងាត់។"),
    tx("packages", "packages/api, packages/web", "Comma-separated package directories you work on.", "ថតកញ្ចប់ដែលអ្នកធ្វើការ បំបែកដោយក្បៀស។"),
    O.main(),
  ],
  samples: [{}, { url: "git@github.com:acme/mono.git", packages: "services/billing, libs/shared", main: "trunk" }],
  related: ["git-multi-repository-workflow-generator", "codeowners-generator", "git-sparse-checkout-generator"],
  refs: ["git-sparse-checkout", "git-clone", "github-codeowners"],
  run: (o) => {
    const url = o.str("url", "https://github.com/acme/mono.git") ?? "";
    if (/\/\/[^/@\s]*:[^/@\s]+@/.test(url)) invalid("the URL must not contain credentials; use SSH or a credential helper");
    if (!/^(https:\/\/|ssh:\/\/|git@)[^\s'"`$;|&<>]+$/.test(url)) invalid("enter an https or ssh repository URL");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const pk = (o.str("packages", "packages/api, packages/web") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (pk.length === 0 || pk.length > 50) invalid("give 1 to 50 package directories");
    for (const p of pk)
      if (!/^[A-Za-z0-9_./-]+$/.test(p) || p.startsWith("-") || p.includes(".."))
        invalid(`package path "${p.slice(0, 40)}" is not allowed`);
    const repo = (url.split("/").pop() ?? "repo").replace(/\.git$/, "") || "repo";
    return out(
      [
        `# Monorepo workflow (Git 2.37+ for sparse-checkout cone mode)`,
        `git clone --filter=blob:none --no-checkout ${url}`,
        `cd ${repo}`,
        `git sparse-checkout init --cone`,
        `git sparse-checkout set ${pk.join(" ")}`,
        `git switch ${main}`,
        "",
        "# one change touches one package; keep commits scoped: feat(api): ...",
        "# CODEOWNERS: /packages/api/ @acme/api-team",
        "# CI: run a package pipeline only when its path changed",
        "#   GitHub:  on: pull_request: paths: ['packages/api/**']",
        "#   GitLab:  rules: - changes: ['packages/api/**/*']",
        "",
        "# per-package release tags (so versions do not collide)",
        ...pk.map((p) => `# git tag -a ${p.split("/").pop()}@1.2.0 -m "${p.split("/").pop()} 1.2.0"`),
        "",
        "# widen the checkout later",
        `git sparse-checkout add libs/shared`,
      ].join("\n"),
      "monorepo-workflow.sh",
    );
  },
});

const multi = tool({
  kh: "កម្មវិធីបង្កើតលំហូរការងារ Git ពហុ repository",
  kind: "gen",
  subj: [
    "a multi-repository workflow (how repositories depend on each other, versioning and coordinated releases)",
    "លំហូរការងារពហុ repository (របៀបដែល repository ពឹងពាក់គ្នា ការដាក់ជំនាន់ និងការចេញផ្សាយសម្របសម្រួល)",
  ],
  options: [
    se(
      "coupling",
      ["packages", "submodules", "release-train"],
      "packages",
      "How repositories depend on each other.",
      "របៀបដែល repository ពឹងពាក់គ្នា។",
    ),
    tx("repos", "api, web, shared", "Comma-separated repository names.", "ឈ្មោះ repository បំបែកដោយក្បៀស។"),
  ],
  samples: [{}, { coupling: "submodules", repos: "app, engine, assets" }],
  related: ["git-monorepo-workflow-generator", "git-submodule-vs-subtree-comparison", "git-submodule-configuration-generator"],
  refs: ["git-submodule", "semver", "git-workflows"],
  run: (o) => {
    const repos = (o.str("repos", "api, web, shared") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (repos.length < 2 || repos.length > 100) invalid("give 2 to 100 repository names");
    for (const r of repos) if (!/^[A-Za-z0-9_.-]+$/.test(r)) invalid(`repository name "${r.slice(0, 40)}" is not allowed`);
    const c = o.choice("coupling", ["packages", "submodules", "release-train"] as const, "packages");
    const how = {
      packages: [
        "Each repository publishes versioned packages (semver) to a registry; consumers pin a version range and update through automated pull requests (Dependabot or Renovate).",
        "Breaking changes bump the major version and ship with a migration note.",
      ],
      submodules: [
        "Consumers pin an exact commit of each dependency with git submodule; updates are explicit pull requests that move the pointer.",
        "Always clone with --recurse-submodules and run git submodule update --init --recursive after switching branches.",
      ],
      "release-train": [
        "All repositories release together on a fixed cadence; a manifest repository lists the tested set of versions.",
        "Cross-repository changes land behind feature flags so each repository can merge independently.",
      ],
    }[c];
    return out(
      [
        "Multi-repository workflow",
        "=========================",
        `Repositories: ${repos.join(", ")}`,
        `Coupling: ${c}`,
        "",
        ...how.map((h) => `- ${h}`),
        "- A change that spans repositories gets one tracking issue linking every pull request.",
        "- Each repository keeps its own CI; add a smoke test that checks the combined set.",
        "- Protect the default branch of every repository the same way.",
      ].join("\n"),
      "multi-repo-workflow.md",
      {},
      "text/markdown",
    );
  },
});

// -------------------------------------------------------------------------------------------- best-practice checker
export function checkBranches(text: string): { pass: string[]; warn: string[]; count: number } {
  const names = new Set<string>();
  for (const raw of lines(text)) {
    let l = raw.replace(/^[*+]?\s+/, "").trim();
    if (l.includes("->")) continue;
    l = l.replace(/^remotes\/[^/]+\//, "").replace(/\s+[0-9a-f]{7,40}\s.*$/, "");
    if (l && !l.startsWith("(")) names.add(l);
  }
  if (names.size === 0) invalid("no branch names found");
  const all = [...names];
  const warn: string[] = [];
  const pass: string[] = [];
  const has = (n: string) => names.has(n);
  if (has("main") && has("master")) warn.push("both main and master exist: keep one default branch");
  else if (has("main") || has("master")) pass.push(`default branch found (${has("main") ? "main" : "master"})`);
  else warn.push("no main or master branch in the list (fine only if you use another default name)");
  const prefixed = all.filter((n) => /^[a-z]+\//.test(n));
  const long = all.filter(
    (n) => !n.includes("/") && !["main", "master", "develop", "dev", "staging", "production", "trunk", "uat", "pre-production"].includes(n),
  );
  if (prefixed.length / all.length < 0.5 && all.length > 4)
    warn.push("fewer than half of the branches use a type prefix (feat/, fix/, docs/)");
  else pass.push("most branches use a type prefix");
  const bad = all.filter((n) => /[A-Z]/.test(n) || /_/.test(n) || n.length > 60);
  if (bad.length)
    warn.push(`inconsistent naming (upper case, underscores or very long): ${bad.slice(0, 5).join(", ")}${bad.length > 5 ? ", ..." : ""}`);
  else pass.push("names are lower case and not too long");
  const stale = all.filter((n) => /(^|[/-])(wip|temp|tmp|test|old|backup|bak|delete)([/-]|$)/i.test(n));
  if (stale.length) warn.push(`looks temporary or stale: ${stale.slice(0, 5).join(", ")}; delete merged branches`);
  if (long.length > 3)
    warn.push(`${long.length} unprefixed branches that are not standard long-lived names: ${long.slice(0, 5).join(", ")}`);
  if (all.length > 50) warn.push(`${all.length} branches: prune merged branches (git branch --merged, git fetch --prune)`);
  else pass.push(`branch count is manageable (${all.length})`);
  if (all.some((n) => /^\d+$/.test(n))) warn.push("branch named only with digits can be confused with a revision");
  return { pass, warn, count: all.length };
}

const checker = tool({
  kh: "កម្មវិធីពិនិត្យការអនុវត្តល្អបំផុតនៃលំហូរការងារ Git",
  kind: "analyze",
  subj: [
    "a branch list (the output of `git branch -a`) against branching best practices",
    "បញ្ជី branch (លទ្ធផលនៃ `git branch -a`) ធៀបនឹងការអនុវត្តល្អបំផុតនៃ branching",
  ],
  input: true,
  options: [
    inp("Paste the output of git branch -a (or one branch name per line).", "បិទភ្ជាប់លទ្ធផលនៃ git branch -a (ឬឈ្មោះ branch មួយក្នុងមួយបន្ទាត់)។"),
  ],
  samples: [
    {
      input:
        "* main\n  feat/login\n  fix/timeout\n  remotes/origin/main\n  remotes/origin/HEAD -> origin/main\n  remotes/origin/feat/login",
    },
    { input: "  master\n  main\n  Feature_X\n  wip-test\n  old-backup\n  hotfix\n  bugs\n  jan\n  v2" },
  ],
  related: ["git-workflow-comparison", "git-branching-strategy-generator", "git-team-workflow-generator"],
  refs: ["git-branch", "git-check-ref-format", "git-workflows"],
  run: (_o, text) => {
    const r = checkBranches(text);
    return out(
      [
        `Checked ${r.count} branches`,
        "",
        ...r.pass.map((p) => `PASS  ${p}`),
        ...r.warn.map((w) => `WARN  ${w}`),
        "",
        r.warn.length
          ? `${r.warn.length} suggestion(s). These are heuristics based on names only.`
          : "No naming problems found by these heuristics.",
      ].join("\n"),
      "workflow-check.txt",
      { warnings: r.warn.length },
    );
  },
});

export const workflowMoreTools: Record<string, GitTool> = {
  "git-team-workflow-generator": team,
  "git-pull-request-workflow-generator": prFlow("github"),
  "git-merge-request-workflow-generator": prFlow("gitlab"),
  "git-code-review-workflow-generator": review,
  "git-hotfix-workflow-generator": hotfix,
  "git-rollback-workflow-generator": rollback,
  "git-repository-contribution-workflow-generator": contrib,
  "git-monorepo-workflow-generator": mono,
  "git-multi-repository-workflow-generator": multi,
  "git-workflow-best-practices-checker": checker,
};
