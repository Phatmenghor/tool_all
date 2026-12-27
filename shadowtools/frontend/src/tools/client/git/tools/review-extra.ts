/* review-extra.ts (agent C): continuation of review-more.ts. */
import { bo, invalid, lines, nu, out, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { scanDiff, type DiffScan } from "../core/c-diffscan";
import {} from "../core/c-secrets";
import {} from "../core/c-samples";
import {} from "./review-owners";

export type Category = "source" | "test" | "docs" | "config" | "ci" | "deps" | "lock" | "migration" | "asset" | "infra" | "other";
export function categorize(path: string): Category {
  const p = path.toLowerCase();
  if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|cargo\.lock|gemfile\.lock|go\.sum|composer\.lock)$/.test(p))
    return "lock";
  if (/(^|\/)(package\.json|pom\.xml|build\.gradle(\.kts)?|requirements[^/]*\.txt|pyproject\.toml|cargo\.toml|go\.mod|gemfile)$/.test(p))
    return "deps";
  if (/(^|\/)\.github\/|(^|\/)\.gitlab-ci\.yml$|jenkinsfile$|(^|\/)\.circleci\//.test(p)) return "ci";
  if (/(^|\/)(migrations?|db\/migrate|flyway)\//.test(p) || /\bV\d+__.*\.sql$/i.test(path)) return "migration";
  if (/\.(?:test|spec)\.[a-z]+$|(^|\/)(__tests__|tests?|spec)\//.test(p)) return "test";
  if (/\.(?:md|mdx|rst|txt|adoc)$|(^|\/)docs?\//.test(p)) return "docs";
  if (/(^|\/)(dockerfile|docker-compose[^/]*\.ya?ml|terraform|helm|k8s|kubernetes)(\/|$|\.)|\.tf$/.test(p)) return "infra";
  if (/\.(?:png|jpe?g|gif|svg|ico|webp|woff2?|ttf|mp4|pdf)$/.test(p)) return "asset";
  if (/\.(?:ya?ml|json|toml|ini|env|conf|properties|xml)$|(^|\/)\.[a-z]+rc$/.test(p)) return "config";
  if (/\.(?:ts|tsx|js|jsx|mjs|java|kt|py|go|rs|rb|php|cs|c|cc|cpp|h|hpp|swift|scala|sql|sh|css|scss|html|vue|svelte)$/.test(p))
    return "source";
  return "other";
}
const text5 = (t: string) => {
  if (t.length > 5_000_000) invalid("the diff is larger than 5 MB");
  return lines(t, true, 100_000);
};
export const readDiff = (text: string): DiffScan => {
  const s = scanDiff(text5(text));
  if (s.files.length === 0) invalid("no file changes found: paste the output of git diff, git show or git format-patch");
  return s;
};

const BR = (o: { str: (n: string, d: string) => string | null }) => refName(o.str("branch", "main") ?? "main", "branch");
const approvalRule = tool({
  kh: "កម្មវិធីបង្កើតច្បាប់អនុម័តរបស់ Pull Request",
  kind: "gen",
  subj: [
    "approval rules for a protected branch (GitHub branch protection or ruleset, GitLab approval rules) as an API script",
    "ច្បាប់អនុម័តសម្រាប់ branch ដែលបានការពារ (GitHub branch protection ឬ ruleset ច្បាប់អនុម័ត GitLab) ជាស្គ្រីប API",
  ],
  sensitive: true,
  extra: [
    "The script reads the token from an environment variable and never contains it. Applying it changes repository settings.",
    "ស្គ្រីបអានតូខឹនពីអថេរបរិស្ថាន ហើយមិនមានវាទេ។ ការអនុវត្តវាផ្លាស់ប្តូរការកំណត់ repository។",
  ],
  options: [
    se("platform", ["github", "gitlab"], "github", "Host.", "host។"),
    tx(
      "repo",
      "OWNER/REPO",
      "Repository as owner/name (GitHub) or the numeric project id or path (GitLab).",
      "repository ជា owner/name (GitHub) ឬលេខ project ឬផ្លូវ (GitLab)។",
    ),
    tx("branch", "main", "Protected branch.", "branch ដែលបានការពារ។"),
    nu("approvals", 1, 0, 10, "Required approvals.", "ចំនួនការអនុម័តដែលត្រូវការ។"),
    bo("codeOwners", true, "Require review from code owners.", "តម្រូវការត្រួតពិនិត្យពី code owners។"),
    bo("dismissStale", true, "Dismiss approvals when new commits are pushed.", "បដិសេធការអនុម័តនៅពេលមាន commit ថ្មី។"),
    tx("checks", "ci", "Required status check names, comma separated (GitHub).", "ឈ្មោះ status check ដែលត្រូវការ បំបែកដោយក្បៀស (GitHub)។"),
  ],
  samples: [{}, { platform: "gitlab", repo: "group%2Fproject", approvals: 2, codeOwners: false }],
  related: [
    "pull-request-merge-strategy-selector",
    "github-branch-protection-rule-generator",
    "merge-request-approval-configuration-generator",
  ],
  refs: ["github-protected-branches", "github-rulesets", "gitlab-protected-branches"],
  run: (o) => {
    const br = BR(o);
    const n = o.int("approvals", 1, 0, 10);
    const repo = (o.str("repo", "OWNER/REPO") ?? "").trim();
    const code = o.bool("codeOwners", true);
    const dismiss = o.bool("dismissStale", true);
    if (o.choice("platform", ["github", "gitlab"] as const, "github") === "github") {
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) invalid("repo must look like owner/name");
      const checks = (o.str("checks", "ci") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const c of checks) if (!/^[\w .:/()-]{1,80}$/.test(c)) invalid(`check name "${c.slice(0, 20)}" is not allowed`);
      const body = {
        required_status_checks: { strict: true, contexts: checks },
        enforce_admins: true,
        required_pull_request_reviews: {
          required_approving_review_count: n,
          require_code_owner_reviews: code,
          dismiss_stale_reviews: dismiss,
        },
        restrictions: null,
        required_linear_history: false,
        allow_force_pushes: false,
        allow_deletions: false,
      };
      return out(
        [
          `# Needs the GitHub CLI (gh) signed in with a token that can administer ${repo}. No token is written here.`,
          `# Review first: this changes branch protection of ${br}.`,
          `gh api -X PUT repos/${repo}/branches/${br}/protection --input - <<'JSON'`,
          JSON.stringify(body, null, 2),
          "JSON",
        ].join("\n"),
        "branch-protection.sh",
      );
    }
    if (!/^[A-Za-z0-9_.%-]+$/.test(repo)) invalid("project id or URL-encoded path only");
    return out(
      [
        `# GitLab approvals for ${br}. The token comes from the environment: export GITLAB_TOKEN first (never type it in the command).`,
        `curl --fail --silent --show-error --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \\`,
        `  --header "Content-Type: application/json" \\`,
        `  --data '${JSON.stringify({ name: `Approvals for ${br}`, approvals_required: n, applies_to_all_protected_branches: false, rule_type: code ? "any_approver" : "regular" })}' \\`,
        `  "https://gitlab.com/api/v4/projects/${repo}/approval_rules"`,
        "",
        `# ${dismiss ? "Also enable: Settings > Merge requests > Remove all approvals when commits are added." : ""}`,
      ]
        .join("\n")
        .trimEnd(),
      "approval-rules.sh",
    );
  },
});

const strategy = tool({
  kh: "កម្មវិធីជ្រើសរើសយុទ្ធសាស្ត្រ merge របស់ Pull Request",
  kind: "gen",
  subj: [
    "a merge method (merge commit, squash or rebase) from how your team works",
    "វិធី merge (merge commit, squash ឬ rebase) ពីរបៀបដែលក្រុមរបស់អ្នកធ្វើការ",
  ],
  options: [
    se(
      "history",
      ["linear", "preserve"],
      "linear",
      "Do you want a linear history or to keep each branch visible?",
      "តើអ្នកចង់បានប្រវត្តិជាបន្ទាត់ត្រង់ ឬរក្សា branch នីមួយៗឱ្យមើលឃើញ?",
    ),
    se("commits", ["messy", "clean"], "messy", "Quality of the commits inside a branch.", "គុណភាព commit ក្នុង branch។"),
    bo("shared", false, "Other people build on the branch before it merges.", "អ្នកផ្សេងបង្កើតលើ branch មុនវា merge។"),
    bo("revertEasy", true, "You want to revert a whole pull request with one command.", "អ្នកចង់ revert pull request ទាំងមូលដោយពាក្យបញ្ជាមួយ។"),
    bo("signed", false, "Commits are signed and the signatures must survive.", "commit ត្រូវបានចុះហត្ថលេខា ហើយហត្ថលេខាត្រូវតែនៅ។"),
  ],
  samples: [{}, { history: "preserve", commits: "clean", shared: true, signed: true }],
  related: ["pull-request-approval-rule-generator", "git-team-workflow-generator", "git-merge-strategy-comparison"],
  refs: ["git-merge", "git-rebase", "github-pull-requests"],
  run: (o) => {
    const why: string[] = [];
    let pick = "squash";
    const h = o.choice("history", ["linear", "preserve"] as const, "linear");
    const clean = o.choice("commits", ["messy", "clean"] as const, "messy") === "clean";
    if (o.bool("signed", false)) {
      pick = "merge";
      why.push("squash and rebase on the host create new commits, so the original signatures are replaced; a merge commit keeps them");
    } else if (o.bool("shared", false)) {
      pick = "merge";
      why.push("others build on the branch, so rewriting its commits (squash or rebase) would break their work");
    } else if (h === "preserve") {
      pick = "merge";
      why.push("a merge commit keeps the branch visible in history");
    } else if (clean) {
      pick = "rebase";
      why.push("clean, meaningful commits and a linear history: rebase merge keeps each commit");
    } else why.push("messy work-in-progress commits are best collapsed into one with a good message (squash)");
    if (o.bool("revertEasy", true))
      why.push(
        pick === "merge"
          ? "revert a merge with git revert -m 1 <merge>"
          : "squash gives one commit per pull request, so a revert is a single commit",
      );
    return out(
      [
        `Recommended merge method: ${pick}`,
        "",
        ...why.map((x) => `- ${x}`),
        "",
        "Host setting",
        "- GitHub: Settings > General > Pull Requests (allow only the methods you want).",
        "- GitLab: Settings > Merge requests > Merge method and Squash commits.",
        "",
        "Trade-off: squash loses individual commits, rebase rewrites commit ids, merge adds merge commits.",
      ].join("\n"),
      "merge-strategy.md",
      { pick },
      "text/markdown",
    );
  },
});

const mrApproval = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់អនុម័តរបស់ Merge Request",
  kind: "gen",
  subj: [
    "a GitLab merge request approval setup (project settings, approval rule and CODEOWNERS section)",
    "ការដំឡើងការអនុម័ត merge request របស់ GitLab (ការកំណត់ project ច្បាប់អនុម័ត និងផ្នែក CODEOWNERS)",
  ],
  sensitive: true,
  extra: [
    "The script reads the token from the environment and never contains it. Applying it changes project settings.",
    "ស្គ្រីបអានតូខឹនពីបរិស្ថាន ហើយមិនមានវាទេ។ ការអនុវត្តវាផ្លាស់ប្តូរការកំណត់ project។",
  ],
  options: [
    tx("project", "group%2Fproject", "Project id or URL-encoded path.", "លេខ project ឬផ្លូវដែលអ៊ិនកូដ URL។"),
    nu("approvals", 2, 1, 10, "Approvals required.", "ចំនួនការអនុម័តដែលត្រូវការ។"),
    tx("owners", "@backend-team", "Owners for the CODEOWNERS section (@user or @group).", "ម្ចាស់សម្រាប់ផ្នែក CODEOWNERS (@user ឬ @group)។"),
    bo("preventAuthor", true, "Prevent authors from approving their own merge request.", "ហាមអ្នកនិពន្ធអនុម័ត merge request របស់ខ្លួន។"),
  ],
  samples: [{}, { approvals: 1, owners: "@docs-team", preventAuthor: false }],
  related: ["pull-request-approval-rule-generator", "codeowners-generator", "merge-request-template-generator"],
  refs: ["gitlab-merge-requests", "gitlab-codeowners", "gitlab-protected-branches"],
  run: (o) => {
    const project = (o.str("project", "group%2Fproject") ?? "").trim();
    if (!/^[A-Za-z0-9_.%-]+$/.test(project)) invalid("project id or URL-encoded path only");
    const owners = (o.str("owners", "@backend-team") ?? "").split(/[\s,]+/).filter(Boolean);
    for (const w of owners)
      if (!/^@[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(w)) invalid(`owner "${w.slice(0, 30)}" must look like @name`);
    const n = o.int("approvals", 2, 1, 10);
    return out(
      [
        `# 1. Project-level approval settings (token from the environment: export GITLAB_TOKEN first)`,
        `curl --fail --silent --show-error --request PUT --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \\`,
        `  --data "merge_requests_author_approval=${!o.bool("preventAuthor", true)}" --data "disable_overriding_approvers_per_merge_request=true" \\`,
        `  "https://gitlab.com/api/v4/projects/${project}/approvals"`,
        "",
        "# 2. An approval rule",
        `curl --fail --silent --show-error --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \\`,
        `  --data "name=Default&approvals_required=${n}" "https://gitlab.com/api/v4/projects/${project}/approval_rules"`,
        "",
        "# 3. CODEOWNERS (GitLab section syntax, add to .gitlab/CODEOWNERS)",
        `[Reviewers][${n}]`,
        `* ${owners.join(" ")}`,
      ].join("\n"),
      "mr-approvals.sh",
    );
  },
});

export const reviewExtraTools: Record<string, GitTool> = {
  "pull-request-approval-rule-generator": approvalRule,
  "pull-request-merge-strategy-selector": strategy,
  "merge-request-approval-configuration-generator": mrApproval,
};
