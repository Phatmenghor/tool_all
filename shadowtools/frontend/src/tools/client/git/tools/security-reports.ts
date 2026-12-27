/* Git Security Tools, part 3: branch/tag/force-push protection, access review, Gitleaks and TruffleHog helpers and the security checklist. */
import {} from "../core/c-secrets";
import { O, inp, invalid, out, pathArg, refName, se, sq, tool, tx, type GitTool } from "../core/c-kit";
import { securityGitTools } from "./security-gitleaks";

const REFS = ["github-protected-branches", "github-secret-scanning", "gitleaks", "trufflehog"];
const yes = (v: unknown) => v === true || (typeof v === "object" && v !== null && (v as { enabled?: unknown }).enabled === true);

const branchAnalyzer = tool({
  kh: "កម្មវិធីវិភាគការការពារ Branch",
  kind: "analyze",
  subj: [
    "the JSON of a branch protection rule (gh api repos/OWNER/REPO/branches/BRANCH/protection) for missing safeguards",
    "JSON នៃច្បាប់ការពារ branch (gh api repos/OWNER/REPO/branches/BRANCH/protection) ដើម្បីរកការការពារដែលបាត់",
  ],
  input: true,
  options: [inp("Paste the JSON returned by the GitHub branch protection API.", "បិទភ្ជាប់ JSON ដែលបានមកពី GitHub branch protection API។")],
  samples: [
    {
      input: JSON.stringify({
        required_pull_request_reviews: { required_approving_review_count: 1, dismiss_stale_reviews: false },
        enforce_admins: { enabled: false },
        allow_force_pushes: { enabled: true },
        allow_deletions: { enabled: false },
        required_status_checks: { strict: false, contexts: [] },
        required_linear_history: { enabled: false },
      }),
    },
    {
      input: JSON.stringify({
        required_pull_request_reviews: {
          required_approving_review_count: 2,
          dismiss_stale_reviews: true,
          require_code_owner_reviews: true,
        },
        enforce_admins: { enabled: true },
        allow_force_pushes: { enabled: false },
        allow_deletions: { enabled: false },
        required_status_checks: { strict: true, contexts: ["build"] },
        required_signatures: { enabled: true },
        required_conversation_resolution: { enabled: true },
      }),
    },
  ],
  related: [
    "github-branch-protection-rule-generator",
    "git-force-push-protection-configuration-generator",
    "git-signed-commit-policy-generator",
  ],
  refs: REFS,
  run: (_o, text) => {
    let j: Record<string, unknown>;
    try {
      j = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return invalid("not valid JSON");
    }
    if (typeof j !== "object" || j === null || Array.isArray(j)) invalid("expected a JSON object");
    const rv = j.required_pull_request_reviews as
      { required_approving_review_count?: number; dismiss_stale_reviews?: boolean; require_code_owner_reviews?: boolean } | undefined;
    const sc = j.required_status_checks as { strict?: boolean; contexts?: unknown[]; checks?: unknown[] } | undefined;
    const f: string[] = [];
    if (!rv) f.push("HIGH: pull requests are not required: anyone with write access can push straight to the branch");
    else {
      if ((rv.required_approving_review_count ?? 0) < 1) f.push("HIGH: no approving review is required");
      else if (rv.required_approving_review_count === 1) f.push("INFO: one approval is required; two is common for critical branches");
      if (!rv.dismiss_stale_reviews) f.push("MEDIUM: stale approvals are kept after new commits (dismiss_stale_reviews)");
      if (!rv.require_code_owner_reviews) f.push("LOW: code owner review is not required");
    }
    if (!yes(j.enforce_admins)) f.push("MEDIUM: administrators can bypass the rule (enforce_admins)");
    if (yes(j.allow_force_pushes)) f.push("HIGH: force pushes are allowed: history can be rewritten");
    if (yes(j.allow_deletions)) f.push("HIGH: the branch can be deleted");
    if (!sc || (!sc.contexts?.length && !sc.checks?.length)) f.push("MEDIUM: no required status checks: a merge does not need green CI");
    else if (!sc.strict) f.push("LOW: the branch does not have to be up to date before merging (strict)");
    if (!yes(j.required_signatures)) f.push("LOW: signed commits are not required");
    if (!yes(j.required_conversation_resolution)) f.push("LOW: conversations need not be resolved before merging");
    return out(
      [
        f.length ? `${f.length} finding(s)` : "No gaps found in the fields checked.",
        ...f,
        "",
        "Rulesets and organization rules are separate from this API: check them as well.",
      ].join("\n"),
      "branch-protection-analysis.txt",
      { findings: f.length },
    );
  },
});

const protectedTag = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Protected Tag",
  kind: "gen",
  subj: [
    "protected tag settings for GitHub (ruleset JSON) and GitLab (API call) so release tags cannot be moved or deleted",
    "ការកំណត់ protected tag សម្រាប់ GitHub (ruleset JSON) និង GitLab (API call) ដើម្បីកុំឱ្យ tag release ត្រូវបានផ្លាស់ប្តូរ ឬលុប",
  ],
  options: [
    tx("pattern", "v*", "Tag pattern to protect.", "លំនាំ tag ដែលត្រូវការពារ។"),
    se("host", ["github", "gitlab"], "github", "Host.", "host។"),
  ],
  samples: [{}, { pattern: "release-*", host: "gitlab" }],
  related: [
    "git-tag-signature-verification-generator",
    "github-repository-ruleset-generator",
    "git-force-push-protection-configuration-generator",
  ],
  refs: REFS,
  run: (o) => {
    const pat = pathArg(o.str("pattern", "v*") ?? "", "pattern");
    if (!/^[A-Za-z0-9._*?/-]+$/.test(pat)) invalid("pattern may use letters, digits and . _ - / * ?");
    if (o.choice("host", ["github", "gitlab"] as const, "github") === "gitlab")
      return out(
        [
          `# GitLab: only Maintainers may create the tag; nobody may push over or delete a protected tag`,
          `curl --fail --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \\`,
          `  --data-urlencode ${sq(`name=${pat}`)} --data "create_access_level=40" \\`,
          `  "https://gitlab.example.com/api/v4/projects/$PROJECT_ID/protected_tags"`,
          "# $GITLAB_TOKEN is read from your environment; never put a token in the command text",
        ].join("\n"),
        "protected-tag.sh",
      );
    const rule = {
      name: `protect ${pat} tags`,
      target: "tag",
      enforcement: "active",
      conditions: { ref_name: { include: [`refs/tags/${pat}`], exclude: [] } },
      rules: [{ type: "deletion" }, { type: "update" }, { type: "non_fast_forward" }],
      bypass_actors: [],
    };
    return out(
      [
        "# Create with: gh api repos/OWNER/REPO/rulesets --method POST --input tag-ruleset.json",
        JSON.stringify(rule, null, 2),
        "",
        "# Settings > Rules > Rulesets shows the same rule in the web interface.",
      ].join("\n"),
      "tag-ruleset.json.txt",
    );
  },
});

const forcePush = tool({
  kh: "កម្មវិធីបង្កើតការការពារ Force Push",
  kind: "gen",
  subj: [
    "settings that stop force pushes and deletions on the server, plus a safer local alias",
    "ការកំណត់ដែលបញ្ឈប់ force push និងការលុបនៅលើ server បូករួមទាំង alias មូលដ្ឋានដែលមានសុវត្ថិភាពជាង",
  ],
  options: [
    se("where", ["bare-repository", "github", "gitlab", "local"], "bare-repository", "Where to apply it.", "កន្លែងអនុវត្ត។"),
    O.main(),
  ],
  samples: [{}, { where: "local", main: "master" }],
  related: [
    "git-branch-protection-security-analyzer",
    "github-branch-protection-rule-generator",
    "git-protected-tag-configuration-generator",
  ],
  refs: REFS,
  run: (o) => {
    const main = refName(o.str("main", "main") ?? "main", "main");
    const w = o.choice("where", ["bare-repository", "github", "gitlab", "local"] as const, "bare-repository");
    const text = {
      "bare-repository": [
        "# run inside the bare repository on the server",
        "git config receive.denyNonFastForwards true   # refuse force pushes",
        "git config receive.denyDeletes true            # refuse branch and tag deletion",
        "git config receive.denyCurrentBranch refuse    # only for non-bare repositories",
      ],
      github: [
        `# Branch protection of ${main}: leave "Allow force pushes" and "Allow deletions" OFF`,
        `gh api -X PUT repos/OWNER/REPO/branches/${main}/protection --input protection.json   # allow_force_pushes: false, allow_deletions: false`,
      ],
      gitlab: [
        `# Settings > Repository > Protected branches: ${main}, "Allowed to force push" OFF`,
        `# API: curl --request POST --header "PRIVATE-TOKEN: $GITLAB_TOKEN" "https://gitlab.example.com/api/v4/projects/$PROJECT_ID/protected_branches?name=${main}&allow_force_push=false"`,
      ],
      local: [
        "# a safer habit: --force-with-lease refuses to overwrite commits you have not seen",
        "git config --global alias.pushf 'push --force-with-lease --force-if-includes'",
        `git config --global branch.${main}.pushRemote no_push   # pushing ${main} directly fails (set to a remote name that does not exist)`,
        "# or block it with a pre-push hook (see the hook generators)",
      ],
    }[w];
    return out(text.join("\n"), "force-push-protection.sh");
  },
});

const access = tool({
  kh: "បញ្ជីត្រួតពិនិត្យការត្រួតពិនិត្យសិទ្ធិចូលប្រើ Repository",
  kind: "gen",
  subj: [
    "a repository access review checklist (people, tokens, deploy keys, apps, branch rules)",
    "បញ្ជីត្រួតពិនិត្យការត្រួតពិនិត្យសិទ្ធិចូលប្រើ repository (មនុស្ស token deploy key កម្មវិធី ច្បាប់ branch)",
  ],
  options: [
    se("host", ["github", "gitlab", "generic"], "github", "Host.", "host។"),
    se("size", ["small", "organization"], "small", "Team size.", "ទំហំក្រុម។"),
  ],
  samples: [{}, { host: "gitlab", size: "organization" }],
  related: ["git-security-checklist-generator", "git-credential-rotation-checklist-generator", "git-branch-protection-security-analyzer"],
  refs: REFS,
  run: (o) => {
    const h = o.choice("host", ["github", "gitlab", "generic"] as const, "github");
    const org = o.choice("size", ["small", "organization"] as const, "small") === "organization";
    const where = {
      github: [
        "Settings > Collaborators and teams",
        "Settings > Deploy keys",
        "Settings > Integrations (GitHub Apps) and Developer settings (tokens)",
      ],
      gitlab: [
        "Project information > Members",
        "Settings > Repository > Deploy keys and Deploy tokens",
        "Settings > Access tokens and Integrations",
      ],
      generic: ["the member list", "deploy keys", "tokens and integrations"],
    }[h];
    return out(
      [
        "# Repository access review",
        "",
        `- [ ] Members (${where[0]}): remove people who left or changed role; give the lowest role that works`,
        "- [ ] Prefer groups or teams over single users",
        `- [ ] Deploy keys and tokens (${where[1]}): delete unused ones; each should be read-only unless it must push`,
        `- [ ] Apps and integrations (${where[2]}): remove unused apps; check their scopes`,
        "- [ ] Personal tokens: use fine-grained tokens with an expiry; no tokens in CI variables that are not needed",
        "- [ ] Two-factor authentication required for everyone",
        "- [ ] Branch and tag rules: pull requests, reviews, no force push (see the branch protection analyzer)",
        "- [ ] Secret scanning and push protection enabled",
        "- [ ] Outside collaborators and forks: who can see private code",
        ...(org
          ? [
              "- [ ] SSO / SAML enforced and SCIM or an offboarding checklist in place",
              "- [ ] Audit log reviewed (look for new keys, new members, permission changes)",
              "- [ ] Owners/admins: at least two, no more than needed",
            ]
          : []),
        "- [ ] Write down the date and who reviewed; repeat every quarter",
      ].join("\n"),
      "access-review.md",
      {},
      "text/markdown",
    );
  },
});

export const securityReportTools: Record<string, GitTool> = {
  "git-branch-protection-security-analyzer": branchAnalyzer,
  "git-protected-tag-configuration-generator": protectedTag,
  "git-force-push-protection-configuration-generator": forcePush,
  "git-repository-access-review-checklist": access,
  ...securityGitTools,
};
