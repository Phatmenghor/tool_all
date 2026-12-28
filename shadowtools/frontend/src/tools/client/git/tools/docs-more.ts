/* Git Documentation and Project Templates (agent D), part 2: team guides generated from the choices of the project. */
import { gen } from "../core/d-docs-kit";
import { items, oneLine } from "../core/d-kit";
import { bo, invalid, nu, se, tx, type GitTool } from "../core/c-kit";

const line = (v: string, n: string, max = 120) => oneLine(v, n, max);
const MODELS = ["trunk", "github-flow", "gitflow", "release-branches"] as const;
const modelOpt = () => se("model", MODELS, "github-flow", "Branching model.", "គំរូ branch។");
const MODEL_TEXT: Record<string, string> = {
  trunk:
    "Everyone integrates into `main` at least daily through short-lived branches (hours to two days). Unfinished work hides behind feature flags.",
  "github-flow": "`main` is always deployable. Work happens on a short-lived branch, is reviewed in a pull request, merged, then deployed.",
  gitflow:
    "Long-lived `main` (releases) and `develop` (integration); `feature/*`, `release/*` and `hotfix/*` branches. Suited to scheduled, versioned releases.",
  "release-branches":
    "Development on `main`; a `release/x.y` branch is cut for each supported version and receives only cherry-picked fixes.",
};

const repoDoc = gen(
  "git-repository-documentation-generator",
  "កម្មវិធីបង្កើតឯកសារ repository Git",
  "a docs/GIT.md that records the repository's branches, remotes, protection rules and everyday commands",
  "docs/GIT.md ដែលកត់ត្រា branch remote ច្បាប់ការពារ និងពាក្យបញ្ជាប្រចាំថ្ងៃរបស់ repository",
  [
    tx("name", "my-project", "Repository name.", "ឈ្មោះ repository។"),
    tx("defaultBranch", "main", "Default branch.", "branch លំនាំដើម។"),
    modelOpt(),
    tx("remote", "origin", "Remote name.", "ឈ្មោះ remote។"),
    bo(
      "protected",
      true,
      "Describe branch protection (reviews and status checks required).",
      "ពិពណ៌នាការការពារ branch (តម្រូវឱ្យមាន review និង status check)។",
    ),
  ],
  [{}, { model: "gitflow", protected: false, defaultBranch: "develop" }],
  (o) => {
    const b = line(o.str("defaultBranch", "main") ?? "", "defaultBranch", 60);
    return [
      `# Git setup of ${line(o.str("name", "") ?? "", "name", 80)}`,
      "",
      "## Branches",
      "",
      `- Default branch: \`${b}\``,
      `- Model: ${MODEL_TEXT[o.choice("model", MODELS, "github-flow")]}`,
      ...(o.bool("protected", true)
        ? [
            `- \`${b}\` is protected: no direct pushes, no force pushes, a pull request with at least one approval and passing checks is required.`,
          ]
        : []),
      "",
      "## Remote",
      "",
      `- \`${line(o.str("remote", "origin") ?? "", "remote", 40)}\`: use SSH or HTTPS with a credential helper; never put a token in the remote URL.`,
      "",
      "## Everyday commands",
      "",
      "```bash",
      `git switch ${b} && git pull --ff-only`,
      "git switch -c <type>/<short-name>",
      "git add -p && git commit",
      "git push -u origin HEAD",
      "```",
      "",
    ].join("\n");
  },
  "docs-GIT.md",
);

const setup = gen(
  "git-project-setup-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំរៀបចំគម្រោង Git",
  "a project setup guide: create the repository, first commit, .gitignore, remote, protection and CI",
  "ការណែនាំរៀបចំគម្រោង៖ បង្កើត repository commit ដំបូង .gitignore remote ការការពារ និង CI",
  [
    tx("name", "my-project", "Project name.", "ឈ្មោះគម្រោង។"),
    tx("branch", "main", "Default branch.", "branch លំនាំដើម។"),
    se("host", ["github", "gitlab", "bitbucket", "gitea"], "github", "Host.", "host។"),
  ],
  [{}, { host: "gitlab", branch: "trunk" }],
  (o) => {
    const n = line(o.str("name", "") ?? "", "name", 60).replace(/[^A-Za-z0-9._-]+/g, "-"),
      br = line(o.str("branch", "main") ?? "", "branch", 40),
      h = o.choice("host", ["github", "gitlab", "bitbucket", "gitea"] as const, "github");
    if (!/^[A-Za-z0-9._/-]+$/.test(br)) invalid("branch has characters that are not allowed");
    return [
      `# Setting up ${n}`,
      "",
      "1. Create the repository",
      "",
      "```bash",
      `mkdir ${n} && cd ${n}`,
      `git init -b ${br}`,
      "```",
      "",
      "2. Add the basics: README.md, LICENSE, .gitignore, .gitattributes (`* text=auto`), CONTRIBUTING.md.",
      "",
      "3. First commit",
      "",
      "```bash",
      "git add -A && git status   # review what is staged: no secrets, no build output",
      'git commit -m "chore: initial commit"',
      "```",
      "",
      `4. Create an empty repository on ${h} (no README there), then connect it:`,
      "",
      "```bash",
      `git remote add origin git@${{ github: "github.com", gitlab: "gitlab.com", bitbucket: "bitbucket.org", gitea: "<host>" }[h]}:<owner>/${n}.git`,
      `git push -u origin ${br}`,
      "```",
      "",
      "5. Protect the default branch: require pull requests, approvals and status checks; disallow force pushes.",
      "",
      "6. Add CI that runs the tests on every pull request.",
      "",
    ].join("\n");
  },
  "PROJECT_SETUP.md",
);

const team = gen(
  "git-team-development-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំអភិវឌ្ឍន៍ជាក្រុម",
  "a team Git guide: branching model, commit rules, review and merge rules, force-push policy",
  "ការណែនាំ Git សម្រាប់ក្រុម៖ គំរូ branch ច្បាប់ commit ច្បាប់ review និង merge គោលនយោបាយ force-push",
  [
    modelOpt(),
    se("merge", ["squash", "merge-commit", "rebase"], "squash", "Merge strategy for pull requests.", "យុទ្ធសាស្ត្រ merge សម្រាប់ pull request។"),
    nu("reviewers", 1, 0, 5, "Required approvals.", "ការអនុម័តដែលតម្រូវ។"),
  ],
  [{}, { model: "trunk", merge: "rebase", reviewers: 2 }],
  (o) => {
    const m = o.choice("merge", ["squash", "merge-commit", "rebase"] as const, "squash");
    return [
      "# How our team uses Git",
      "",
      "## Branching",
      "",
      MODEL_TEXT[o.choice("model", MODELS, "github-flow")],
      "",
      "## Merging",
      "",
      {
        squash: "Pull requests are squash-merged: one commit per change on the default branch; write the final message carefully.",
        "merge-commit": "Pull requests are merged with a merge commit; history shows each branch.",
        rebase: "Pull requests are rebased and fast-forwarded: linear history, so every commit must build.",
      }[m],
      "",
      "## Review",
      "",
      `- ${o.int("reviewers", 1, 0, 5)} approval(s) required; the author does not merge before CI is green.`,
      "- Review for correctness, tests, security and readability; small pull requests get reviewed faster.",
      "",
      "## Rules",
      "",
      "- Never rewrite shared branches. On your own branch use `git push --force-with-lease`, not `--force`.",
      "- No secrets in commits; if one leaks, rotate it first, then clean history.",
      "- Commit messages: see the commit convention guide.",
      "",
    ].join("\n");
  },
  "TEAM_GIT_GUIDE.md",
);

const naming = gen(
  "git-branch-naming-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំការដាក់ឈ្មោះ branch",
  "a branch naming guide with prefixes, examples, forbidden characters and a validation regex",
  "ការណែនាំការដាក់ឈ្មោះ branch ដែលមាន prefix ឧទាហរណ៍ តួអក្សរហាម និង regex សម្រាប់ផ្ទៀងផ្ទាត់",
  [
    tx("prefixes", "feature, fix, hotfix, chore, docs, release", "Allowed prefixes, comma separated.", "prefix ដែលអនុញ្ញាត ផ្តាច់ដោយក្បៀស។"),
    bo("ticket", true, "Require a ticket id such as PROJ-123.", "តម្រូវឱ្យមាន ticket id ដូចជា PROJ-123។"),
  ],
  [{}, { prefixes: "feat, fix", ticket: false }],
  (o) => {
    const ps = items(o.str("prefixes", "") ?? "").map((p) => {
      if (!/^[a-z][a-z0-9-]{0,20}$/.test(p)) invalid(`prefix "${p.slice(0, 20)}" must be lowercase letters, digits or -`);
      return p;
    });
    if (!ps.length) invalid("give at least one prefix");
    const t = o.bool("ticket", true);
    const re = `^(${ps.join("|")})/${t ? "[A-Z]+-[0-9]+-" : ""}[a-z0-9]+(-[a-z0-9]+)*$`;
    return [
      "# Branch naming",
      "",
      `Format: \`<type>/${t ? "<TICKET>-" : ""}<short-description>\``,
      "",
      "| Prefix | Use |",
      "|---|---|",
      ...ps.map(
        (p) =>
          `| \`${p}/\` | ${({ feature: "new functionality", feat: "new functionality", fix: "bug fix", hotfix: "urgent production fix", chore: "maintenance", docs: "documentation", release: "release preparation" } as Record<string, string>)[p] ?? "see team agreement"} |`,
      ),
      "",
      "## Rules",
      "",
      "- lowercase, words separated by `-`, at most about 50 characters",
      "- no spaces, `~ ^ : ? * [ \\`, no `..`, no leading `-`, no trailing `/` or `.lock`",
      "",
      "## Examples",
      "",
      `- \`${ps[0]}/${t ? "PROJ-123-" : ""}add-login-form\``,
      "",
      "## Validate",
      "",
      "```bash",
      `git rev-parse --abbrev-ref HEAD | grep -Eq '${re}' || echo "branch name does not match the convention"`,
      "```",
      "",
    ].join("\n");
  },
  "BRANCH_NAMING.md",
);

const commits = gen(
  "git-commit-convention-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំទម្រង់ commit",
  "a commit message convention guide (Conventional Commits or free style) with examples and a commit-msg hook",
  "ការណែនាំទម្រង់សារ commit (Conventional Commits ឬសេរី) ជាមួយឧទាហរណ៍ និង commit-msg hook",
  [
    se("style", ["conventional", "free"], "conventional", "Style.", "ទម្រង់។"),
    nu("subjectMax", 72, 20, 120, "Maximum subject length.", "ប្រវែងប្រធានបទអតិបរមា។"),
  ],
  [{}, { style: "free", subjectMax: 50 }],
  (o) => {
    const max = o.int("subjectMax", 72, 20, 120);
    return o.choice("style", ["conventional", "free"] as const, "conventional") === "conventional"
      ? [
          "# Commit message convention",
          "",
          "```text",
          "<type>(<scope>)<!>: <summary>",
          "",
          "<body: what and why>",
          "",
          "<footer: BREAKING CHANGE: ..., Closes #123>",
          "```",
          "",
          "Types: feat (minor), fix (patch), docs, style, refactor, perf, test, build, ci, chore, revert. `!` or a BREAKING CHANGE footer means a major version.",
          "",
          `Subject: imperative, no final period, at most ${max} characters.`,
          "",
          "## Examples",
          "",
          "- `feat(auth): add password reset`",
          "- `fix(api)!: rename id to uuid`",
          "",
          "## Enforce with a hook (.git/hooks/commit-msg, executable)",
          "",
          "```bash",
          "#!/usr/bin/env bash",
          'msg=$(head -1 "$1")',
          `printf '%s\\n' "$msg" | grep -Eq '^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\\([a-z0-9-]+\\))?!?: .{1,${max}}$' || { echo "Use: type(scope): summary"; exit 1; }`,
          "```",
          "",
        ].join("\n")
      : [
          "# Commit message convention",
          "",
          `1. Subject: imperative mood ("Add", not "Added"), at most ${max} characters, no final period.`,
          "2. Blank line, then a body that explains why, wrapped at about 72 characters.",
          "3. Reference the issue in the footer: `Refs #123`.",
          "",
          "Example:",
          "",
          "```text",
          "Add retry to the upload client",
          "",
          "Uploads failed on flaky networks; retry three times with backoff.",
          "",
          "Refs #123",
          "```",
          "",
        ].join("\n");
  },
  "COMMIT_CONVENTION.md",
);

const review = gen(
  "git-code-review-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំ code review",
  "a code review guide: what to check, size limits, response times and etiquette",
  "ការណែនាំ code review៖ អ្វីដែលត្រូវពិនិត្យ ដែនកំណត់ទំហំ ពេលឆ្លើយតប និងសុជីវធម៌",
  [
    nu("maxLines", 400, 50, 5000, "Preferred maximum changed lines per pull request.", "ចំនួនបន្ទាត់ផ្លាស់ប្តូរអតិបរមាដែលពេញចិត្តក្នុងមួយ pull request។"),
    nu("hours", 24, 1, 168, "Target hours to the first review.", "ម៉ោងគោលដៅទៅការ review ដំបូង។"),
  ],
  [{}, { maxLines: 200, hours: 8 }],
  (o) =>
    [
      "# Code review guide",
      "",
      "## Authors",
      "",
      `- Keep pull requests under about ${o.int("maxLines", 400, 50, 5000)} changed lines; split larger work.`,
      "- Describe the why, how it was tested and anything risky; self-review the diff first.",
      "",
      "## Reviewers",
      "",
      `- Give a first response within ${o.int("hours", 24, 1, 168)} hours.`,
      "- Check: correctness and edge cases, tests, security (input handling, secrets, permissions), performance, readability, docs.",
      "- Separate blocking comments from suggestions (prefix `nit:`).",
      "- Critique the code, not the person; ask questions before assuming.",
      "",
      "## Merging",
      "",
      "- All conversations resolved, checks green, required approvals present.",
      "- The author merges, unless the team agreed otherwise.",
      "",
    ].join("\n"),
  "CODE_REVIEW.md",
);

const release = gen(
  "git-release-management-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំគ្រប់គ្រងការចេញផ្សាយ",
  "a release management guide: versioning, tagging, changelog, hotfixes and rollback",
  "ការណែនាំគ្រប់គ្រងការចេញផ្សាយ៖ ការដាក់ជំនាន់ ការដាក់ tag changelog hotfix និងការ rollback",
  [
    se("versioning", ["semver", "calver"], "semver", "Versioning scheme.", "គម្រោងដាក់ជំនាន់។"),
    tx("branch", "main", "Release branch.", "branch ចេញផ្សាយ។"),
    bo("signedTags", true, "Sign release tags (git tag -s).", "ចុះហត្ថលេខា tag ចេញផ្សាយ (git tag -s)។"),
  ],
  [{}, { versioning: "calver", signedTags: false }],
  (o) => {
    const b = line(o.str("branch", "main") ?? "", "branch", 60),
      s = o.bool("signedTags", true),
      sv = o.choice("versioning", ["semver", "calver"] as const, "semver") === "semver";
    return [
      "# Release management",
      "",
      `Versioning: ${sv ? "Semantic Versioning (MAJOR.MINOR.PATCH)" : "Calendar versioning (YYYY.MM.PATCH)"}.`,
      "",
      "## Steps",
      "",
      "1. Make sure CI is green on the release commit and the changelog is updated.",
      "2. Tag the release:",
      "",
      "```bash",
      `git switch ${b} && git pull --ff-only`,
      `git tag ${s ? "-s" : "-a"} v<version> -m "Release v<version>"`,
      "git push origin v<version>",
      "```",
      "",
      "3. Publish release notes from the changelog; attach build artifacts with checksums.",
      "",
      "## Hotfix",
      "",
      "Branch from the release tag, fix, test, tag a new patch version, then merge the fix back into the default branch.",
      "",
      "## Rollback",
      "",
      "Redeploy the previous tag. Never delete or move a published tag; publish a new version instead.",
      "",
    ].join("\n");
  },
  "RELEASE_PROCESS.md",
);

const onboard = gen(
  "git-repository-onboarding-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំស្វាគមន៍ repository",
  "an onboarding guide for new contributors: access, clone, first branch, first pull request",
  "ការណែនាំស្វាគមន៍អ្នកចូលរួមថ្មី៖ ការចូលប្រើ clone branch ដំបូង និង pull request ដំបូង",
  [
    tx(
      "repo",
      "git@github.com:owner/my-project.git",
      "Clone URL (SSH or https, no credentials).",
      "URL clone (SSH ឬ https គ្មាន credential)។",
    ),
    tx("setup", "npm install", "Setup command.", "ពាក្យបញ្ជារៀបចំ។"),
    tx("test", "npm test", "Test command.", "ពាក្យបញ្ជាតេស្ត។"),
  ],
  [{}, { repo: "https://github.com/owner/app.git", setup: "make setup", test: "make test" }],
  (o) => {
    const r = line(o.str("repo", "") ?? "", "repo", 200);
    if (!/^(https:\/\/[^\s@]+|git@[\w.-]+:[\w./-]+|ssh:\/\/git@[\w.:/-]+)$/.test(r))
      invalid("repo must be an https:// or git@ URL without credentials");
    return [
      "# Welcome: your first day",
      "",
      "## 1. Access",
      "",
      "Ask for access to the repository and the CI. Add your SSH public key to the host (never share the private key).",
      "",
      "## 2. Clone and set up",
      "",
      "```bash",
      `git clone ${r}`,
      "cd " + (r.split(/[/:]/).pop() ?? "repo").replace(/\.git$/, ""),
      'git config user.name "Your Name" && git config user.email "you@example.com"',
      line(o.str("setup", "") ?? "", "setup", 100),
      line(o.str("test", "") ?? "", "test", 100),
      "```",
      "",
      "## 3. First change",
      "",
      "```bash",
      "git switch -c docs/fix-typo",
      'git add -p && git commit -m "docs: fix typo"',
      "git push -u origin HEAD",
      "```",
      "",
      "Open a pull request, link the issue, and respond to review comments.",
      "",
      "## Where to look",
      "",
      "README.md, CONTRIBUTING.md, SECURITY.md and docs/GIT.md.",
      "",
    ].join("\n");
  },
  "ONBOARDING.md",
);

const migration = gen(
  "git-repository-migration-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំផ្លាស់ប្តូរ repository",
  "a repository migration guide (host to host, or SVN to Git) with verification and cut-over steps",
  "ការណែនាំផ្លាស់ប្តូរ repository (host ទៅ host ឬ SVN ទៅ Git) ជាមួយការផ្ទៀងផ្ទាត់ និងជំហានប្តូរ",
  [
    se("from", ["git-host", "svn", "mercurial"], "git-host", "Source system.", "ប្រព័ន្ធប្រភព។"),
    bo("lfs", false, "The repository uses Git LFS.", "repository ប្រើ Git LFS។"),
  ],
  [{}, { from: "svn", lfs: true }],
  (o) => {
    const f = o.choice("from", ["git-host", "svn", "mercurial"] as const, "git-host");
    return [
      "# Repository migration",
      "",
      "## Before",
      "",
      "- Announce a freeze date; list integrations (CI, webhooks, deploy keys, protected branches, issues).",
      "- Take a backup you can restore from.",
      "",
      "## Copy the history",
      "",
      "```bash",
      ...(f === "git-host"
        ? [
            "git clone --mirror <old-url> repo.git && cd repo.git",
            "git push --mirror <new-url>   # DESTRUCTIVE on the target: use an EMPTY new repository",
          ]
        : f === "svn"
          ? [
              "git svn clone <svn-url> --stdlayout --authors-file=authors.txt repo",
              "# convert branches and tags, then push to the new empty repository",
            ]
          : ["# use a converter such as git-remote-hg or hg-fast-export, then verify the history", "git push <new-url> --all"]),
      ...(o.bool("lfs", false) ? ["git lfs fetch --all", "git lfs push --all <new-url>"] : []),
      "```",
      "",
      "## Verify",
      "",
      "```bash",
      "git for-each-ref | wc -l   # compare branch and tag counts on both sides",
      "git rev-parse main   # compare the tip commit",
      "```",
      "",
      "## Cut over",
      "",
      "1. Make the old repository read-only.",
      "2. Update remotes everywhere: `git remote set-url origin <new-url>`.",
      "3. Re-create CI secrets and webhooks (they do not migrate).",
      "4. Keep the old repository archived for a few weeks.",
      "",
    ].join("\n");
  },
  "MIGRATION.md",
);

export const docsMoreTools: Record<string, GitTool> = {
  "git-repository-documentation-generator": repoDoc,
  "git-project-setup-guide-generator": setup,
  "git-team-development-guide-generator": team,
  "git-branch-naming-guide-generator": naming,
  "git-commit-convention-guide-generator": commits,
  "git-code-review-guide-generator": review,
  "git-release-management-guide-generator": release,
  "git-repository-onboarding-guide-generator": onboard,
  "git-repository-migration-guide-generator": migration,
};
