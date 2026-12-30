/* GitHub Tools (agent C), part 2: reusable workflows, branch rules and rulesets, templates, Dependabot, CodeQL, Pages, releases, README, badges and migration. */
import { O, bo, invalid, nu, out, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { ACT, TAGGED, csv, ident, oneLine, owner, repoName, withNote, yml } from "../core/c-gh";
import { githubExtraTools } from "./github-extra";

const REPO = () => [
  tx("owner", "acme", "Owner (user or organization).", "ម្ចាស់ (អ្នកប្រើ ឬអង្គការ)។"),
  tx("repo", "shop", "Repository name.", "ឈ្មោះ repository។"),
];

const reusable = tool({
  kh: "កម្មវិធីបង្កើត Reusable Workflow របស់ GitHub Actions",
  kind: "gen",
  subj: [
    "a reusable workflow (workflow_call with inputs and secrets) and the caller job that uses it",
    "reusable workflow (workflow_call ជាមួយ inputs និង secrets) និង job ហៅដែលប្រើវា",
  ],
  options: [
    tx("name", "build-test", "File name of the reusable workflow (without .yml).", "ឈ្មោះឯកសារនៃ reusable workflow (គ្មាន .yml)។"),
    tx("input", "node-version", "Name of one string input.", "ឈ្មោះ input string មួយ។"),
    tx("secret", "NPM_TOKEN", "Name of one secret the workflow needs (empty for none).", "ឈ្មោះអាថ៌កំបាំងមួយដែល workflow ត្រូវការ (ទទេគឺគ្មាន)។"),
  ],
  samples: [{}, { name: "lint", input: "path", secret: "" }],
  related: [
    "github-actions-matrix-configuration-generator",
    "github-actions-secret-reference-generator",
    "github-actions-workflow-analyzer",
  ],
  refs: ["github-actions-workflow-syntax", "github-actions"],
  run: (o) => {
    const name = ident(o.str("name", "build-test") ?? "", "name");
    const input = ident(o.str("input", "node-version") ?? "", "input");
    const sec = (o.str("secret", "") ?? "").trim();
    if (sec && !/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(sec)) invalid("secret names use letters, digits and _");
    const called = {
      name,
      on: {
        workflow_call: {
          inputs: { [input]: { description: `value for ${input}`, required: false, type: "string", default: "20" } },
          ...(sec ? { secrets: { [sec]: { required: true } } } : {}),
        },
      },
      permissions: { contents: "read" },
      jobs: {
        run: {
          "runs-on": "ubuntu-latest",
          steps: [
            { uses: ACT.checkout },
            { name: "Show input", run: `echo "${input}=$VALUE"`, env: { VALUE: `\${{ inputs.${input} }}` } },
            ...(sec ? [{ name: "Use secret", run: "./use-secret.sh", env: { [sec]: `\${{ secrets.${sec} }}` } }] : []),
          ],
        },
      },
    };
    const caller = {
      name: "ci",
      on: { push: { branches: ["main"] } },
      permissions: { contents: "read" },
      jobs: {
        call: {
          uses: `./.github/workflows/${name}.yml`,
          with: { [input]: "22" },
          ...(sec ? { secrets: { [sec]: `\${{ secrets.${sec} }}` } } : {}),
        },
      },
    };
    return out(
      [
        `# .github/workflows/${name}.yml`,
        withNote(yml(called).trimEnd()),
        "",
        "# .github/workflows/ci.yml (the caller)",
        "# pass the secrets you list, not 'secrets: inherit'",
        yml(caller).trimEnd(),
      ].join("\n"),
      `${name}.yml`,
    );
  },
});

const bpRule = tool({
  kh: "កម្មវិធីបង្កើតច្បាប់ការពារ Branch របស់ GitHub",
  kind: "cmd",
  subj: [
    "a branch protection rule as a gh api command (reviews, status checks, no force push)",
    "ច្បាប់ការពារ branch ជាពាក្យបញ្ជា gh api (ការត្រួតពិនិត្យ status checks គ្មាន force push)",
  ],
  extra: [
    "The command changes repository settings and needs admin rights: read it before you run it.",
    "ពាក្យបញ្ជាផ្លាស់ប្តូរការកំណត់ repository ហើយត្រូវការសិទ្ធិអ្នកគ្រប់គ្រង៖ អានវាមុនប្រើ។",
  ],
  options: [
    ...REPO(),
    O.main(),
    nu("approvals", 1, 0, 6, "Required approving reviews.", "ការត្រួតពិនិត្យអនុម័តដែលត្រូវការ។"),
    tx(
      "checks",
      "build",
      "Comma-separated required status check names (empty for none).",
      "ឈ្មោះ status check ដែលត្រូវការ បំបែកដោយក្បៀស (ទទេគឺគ្មាន)។",
    ),
    bo("admins", true, "Apply the rules to administrators too.", "អនុវត្តច្បាប់លើអ្នកគ្រប់គ្រងផងដែរ។"),
    bo("signed", false, "Require signed commits (a separate API call).", "ត្រូវការ commit ដែលបានចុះហត្ថលេខា (ការហៅ API ដាច់ដោយឡែក)។"),
  ],
  samples: [{}, { owner: "acme-labs", repo: "api", main: "develop", approvals: 2, checks: "build, test", admins: false, signed: true }],
  related: [
    "github-repository-ruleset-generator",
    "git-branch-protection-security-analyzer",
    "git-force-push-protection-configuration-generator",
  ],
  refs: ["github-protected-branches", "github-docs"],
  run: (o) => {
    const own = owner(o.str("owner", "acme") ?? "");
    const rep = repoName(o.str("repo", "shop") ?? "");
    const br = refName(o.str("main", "main") ?? "main", "branch");
    const checks = csv(o.str("checks", "")).map((c) => oneLine(c, "check", 100));
    const n = o.int("approvals", 1, 0, 6);
    const body = {
      required_status_checks: checks.length ? { strict: true, contexts: checks } : null,
      enforce_admins: o.bool("admins", true),
      required_pull_request_reviews:
        n > 0 ? { required_approving_review_count: n, dismiss_stale_reviews: true, require_code_owner_reviews: false } : null,
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
      required_linear_history: false,
      required_conversation_resolution: true,
    };
    return out(
      [
        `gh api -X PUT repos/${own}/${rep}/branches/${br}/protection --input - <<'JSON'`,
        JSON.stringify(body, null, 2),
        "JSON",
        ...(o.bool("signed", false)
          ? [
              "",
              `gh api -X POST repos/${own}/${rep}/branches/${br}/protection/required_signatures -H "Accept: application/vnd.github+json"`,
            ]
          : []),
        "",
        `# check the result: gh api repos/${own}/${rep}/branches/${br}/protection`,
      ].join("\n"),
      "branch-protection.sh",
    );
  },
});

const ruleset = tool({
  kh: "កម្មវិធីបង្កើត Ruleset របស់ GitHub Repository",
  kind: "cmd",
  subj: [
    "a repository ruleset (JSON and the gh api command) for branches or tags",
    "ruleset របស់ repository (JSON និងពាក្យបញ្ជា gh api) សម្រាប់ branch ឬ tag",
  ],
  extra: [
    "Start with enforcement evaluate to see what would be blocked before you switch to active.",
    "ចាប់ផ្តើមជាមួយ enforcement evaluate ដើម្បីមើលអ្វីដែលនឹងត្រូវបានរារាំងមុនប្តូរទៅ active។",
  ],
  options: [
    ...REPO(),
    se("target", ["branch", "tag"], "branch", "What the ruleset covers.", "អ្វីដែល ruleset គ្របដណ្តប់។"),
    tx(
      "pattern",
      "~DEFAULT_BRANCH",
      "Ref pattern (~DEFAULT_BRANCH, refs/heads/release/*, refs/tags/v*).",
      "លំនាំ ref (~DEFAULT_BRANCH, refs/heads/release/*, refs/tags/v*)។",
    ),
    se(
      "enforcement",
      ["evaluate", "active", "disabled"],
      "evaluate",
      "evaluate only reports (needs an organization plan), active enforces.",
      "evaluate រាយការណ៍តែប៉ុណ្ណោះ active បង្ខំ។",
    ),
    nu("approvals", 1, 0, 10, "Required approvals (branch targets).", "ការអនុម័តដែលត្រូវការ (គោលដៅ branch)។"),
  ],
  samples: [{}, { target: "tag", pattern: "refs/tags/v*", enforcement: "active" }],
  related: ["github-branch-protection-rule-generator", "git-protected-tag-configuration-generator", "git-signed-commit-policy-generator"],
  refs: ["github-rulesets", "github-docs"],
  run: (o) => {
    const own = owner(o.str("owner", "acme") ?? "");
    const rep = repoName(o.str("repo", "shop") ?? "");
    const target = o.choice("target", ["branch", "tag"] as const, "branch");
    const pat = (o.str("pattern", "~DEFAULT_BRANCH") ?? "").trim();
    if (!/^(~DEFAULT_BRANCH|~ALL|refs\/(?:heads|tags)\/[A-Za-z0-9._\/*?-]{1,100})$/.test(pat))
      invalid("pattern must be ~DEFAULT_BRANCH, ~ALL or refs/heads/... or refs/tags/...");
    const n = o.int("approvals", 1, 0, 10);
    const rules: unknown[] = [
      { type: "deletion" },
      { type: "non_fast_forward" },
      ...(target === "tag"
        ? [{ type: "update" }]
        : n > 0
          ? [
              {
                type: "pull_request",
                parameters: {
                  required_approving_review_count: n,
                  dismiss_stale_reviews_on_push: true,
                  require_code_owner_review: false,
                  require_last_push_approval: false,
                  required_review_thread_resolution: true,
                },
              },
            ]
          : []),
    ];
    const body = {
      name: `${target} protection`,
      target,
      enforcement: o.choice("enforcement", ["evaluate", "active", "disabled"] as const, "evaluate"),
      conditions: { ref_name: { include: [pat], exclude: [] } },
      rules,
      bypass_actors: [],
    };
    return out(
      [
        `gh api -X POST repos/${own}/${rep}/rulesets --input - <<'JSON'`,
        JSON.stringify(body, null, 2),
        "JSON",
        "",
        "# review the result under Settings > Rules > Rulesets; bypass_actors is empty on purpose",
      ].join("\n"),
      "ruleset.sh",
    );
  },
});

const prTemplate = tool({
  kh: "កម្មវិធីបង្កើតគំរូ Pull Request របស់ GitHub",
  kind: "gen",
  subj: [
    "a .github/pull_request_template.md with a summary, testing, checklist and issue links",
    "ឯកសារ .github/pull_request_template.md ជាមួយសេចក្តីសង្ខេប ការសាកល្បង បញ្ជីត្រួតពិនិត្យ និងតំណ issue",
  ],
  options: [
    se("style", ["standard", "short", "security"], "standard", "Amount of detail.", "បរិមាណព័ត៌មានលម្អិត។"),
    bo("screenshots", true, "Ask for screenshots.", "សុំរូបថតអេក្រង់។"),
  ],
  samples: [{}, { style: "security", screenshots: false }],
  related: ["github-issue-template-generator", "pull-request-template-generator", "github-repository-configuration-generator"],
  refs: ["github-templates", "github-pull-requests"],
  run: (o) => {
    const st = o.choice("style", ["standard", "short", "security"] as const, "standard");
    const L = ["## Summary", "", "<!-- What changes and why? -->", "", "Closes #", ""];
    if (st !== "short") L.push("## How was it tested?", "", "- [ ] Unit tests", "- [ ] Manual test (steps):", "");
    if (o.bool("screenshots", true) && st === "standard") L.push("## Screenshots", "", "<!-- Before / after, if the UI changed -->", "");
    L.push(
      "## Checklist",
      "",
      "- [ ] The title follows the commit convention",
      "- [ ] Documentation is updated",
      ...(st !== "short" ? ["- [ ] No breaking change, or it is described above"] : []),
    );
    if (st === "security")
      L.push(
        "",
        "## Security",
        "",
        "- [ ] No secrets, tokens or personal data in the diff or the logs",
        "- [ ] Input is validated and output is encoded",
        "- [ ] New dependencies were reviewed",
        "- [ ] Permissions and access checks are unchanged or reviewed",
      );
    return out(L.join("\n"), "pull_request_template.md", {}, "text/markdown");
  },
});

const issueTemplate = tool({
  kh: "កម្មវិធីបង្កើតគំរូ Issue របស់ GitHub",
  kind: "gen",
  subj: [
    "an issue form (YAML) for a bug report or a feature request, plus the config.yml that disables blank issues",
    "ទម្រង់ issue (YAML) សម្រាប់របាយការណ៍កំហុស ឬសំណើលក្ខណៈពិសេស បូក config.yml ដែលបិទ issue ទទេ",
  ],
  options: [
    se("kind", ["bug", "feature"], "bug", "Kind of issue.", "ប្រភេទ issue។"),
    tx("labels", "bug", "Comma-separated labels.", "label បំបែកដោយក្បៀស។"),
    tx(
      "contact",
      "https://github.com/acme/shop/discussions",
      "Link for questions (config.yml, empty for none).",
      "តំណសម្រាប់សំណួរ (config.yml ទទេគឺគ្មាន)។",
    ),
  ],
  samples: [{}, { kind: "feature", labels: "enhancement, needs-triage", contact: "" }],
  related: ["github-pull-request-template-generator", "github-readme-generator", "github-repository-configuration-generator"],
  refs: ["github-templates", "github-docs"],
  run: (o) => {
    const bug = o.choice("kind", ["bug", "feature"] as const, "bug") === "bug";
    const labels = csv(o.str("labels", "")).map((l) => oneLine(l, "label", 50));
    const field = (id: string, label: string, ph: string, req = true) => ({
      type: "textarea",
      id,
      attributes: { label, placeholder: ph },
      validations: { required: req },
    });
    const form = {
      name: bug ? "Bug report" : "Feature request",
      description: bug ? "Something does not work" : "Suggest an idea",
      title: bug ? "[Bug]: " : "[Feature]: ",
      labels,
      body: bug
        ? [
            field("what", "What happened?", "Describe the problem"),
            field("steps", "Steps to reproduce", "1. ...\n2. ..."),
            field("expected", "Expected behavior", "What should happen"),
            { type: "input", id: "version", attributes: { label: "Version" }, validations: { required: false } },
            { type: "markdown", attributes: { value: "Do not paste passwords, tokens or personal data. Remove them from logs first." } },
          ]
        : [
            field("problem", "What problem does this solve?", "Describe the need"),
            field("solution", "Proposed solution", "How could it work?"),
            field("alternatives", "Alternatives considered", "Other options", false),
          ],
    };
    const contact = (o.str("contact", "") ?? "").trim();
    if (contact && !/^https:\/\/[^\s]+$/.test(contact)) invalid("contact must be an https:// link");
    const cfg = {
      blank_issues_enabled: false,
      ...(contact ? { contact_links: [{ name: "Questions", url: contact, about: "Ask here instead of opening an issue" }] } : {}),
    };
    return out(
      [
        `# .github/ISSUE_TEMPLATE/${bug ? "bug_report" : "feature_request"}.yml`,
        yml(form).trimEnd(),
        "",
        "# .github/ISSUE_TEMPLATE/config.yml",
        yml(cfg).trimEnd(),
      ].join("\n"),
      `${bug ? "bug_report" : "feature_request"}.yml`,
    );
  },
});

const ECO = ["npm", "pip", "maven", "gradle", "gomod", "cargo", "docker", "github-actions", "composer", "bundler", "nuget"];
const dependabot = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Dependabot របស់ GitHub",
  kind: "gen",
  subj: [
    "a .github/dependabot.yml for the ecosystems you pick, with schedule, grouping and a pull request limit",
    "ឯកសារ .github/dependabot.yml សម្រាប់ ecosystem ដែលអ្នកជ្រើស ជាមួយកាលវិភាគ ការដាក់ក្រុម និងដែនកំណត់ pull request",
  ],
  options: [
    tx("ecosystems", "npm, github-actions", `Comma-separated: ${ECO.join(", ")}.`, `បំបែកដោយក្បៀស៖ ${ECO.join(", ")}។`),
    tx("directory", "/", "Directory of the manifest.", "ថតនៃ manifest។"),
    se("interval", ["daily", "weekly", "monthly"], "weekly", "How often.", "ញឹកញាប់ប៉ុណ្ណា។"),
    bo("group", true, "Group minor and patch updates into one pull request.", "ដាក់ក្រុមការអាប់ដេត minor និង patch ក្នុង pull request មួយ។"),
    nu("limit", 5, 1, 50, "Open pull request limit per ecosystem.", "ដែនកំណត់ pull request បើកក្នុងមួយ ecosystem។"),
  ],
  samples: [{}, { ecosystems: "pip, docker, github-actions", interval: "monthly", group: false, limit: 3 }],
  related: ["github-codeql-workflow-generator", "github-actions-workflow-analyzer", "git-security-checklist-generator"],
  refs: ["github-dependabot", "github-docs"],
  run: (o) => {
    const eco = csv(o.str("ecosystems", "npm")).map((e) => (ECO.includes(e) ? e : invalid(`unknown ecosystem ${e}`)));
    if (!eco.length) invalid("choose at least one ecosystem");
    const dir = (o.str("directory", "/") ?? "/").trim();
    if (!/^\/[A-Za-z0-9._\/-]{0,100}$/.test(dir) || dir.includes("..")) invalid("directory must start with / and use path characters only");
    const iv = o.choice("interval", ["daily", "weekly", "monthly"] as const, "weekly");
    const doc = {
      version: 2,
      updates: eco.map((e) => ({
        "package-ecosystem": e,
        directory: e === "github-actions" ? "/" : dir,
        schedule: { interval: iv },
        "open-pull-requests-limit": o.int("limit", 5, 1, 50),
        ...(o.bool("group", true) ? { groups: { "minor-and-patch": { "update-types": ["minor", "patch"] } } } : {}),
      })),
    };
    return out(yml(doc).trimEnd(), "dependabot.yml");
  },
});

const LANG: Record<string, string> = {
  javascript: "javascript-typescript",
  typescript: "javascript-typescript",
  python: "python",
  java: "java-kotlin",
  kotlin: "java-kotlin",
  go: "go",
  csharp: "csharp",
  cpp: "c-cpp",
  ruby: "ruby",
  swift: "swift",
  actions: "actions",
};
const codeql = tool({
  kh: "កម្មវិធីបង្កើត Workflow CodeQL របស់ GitHub",
  kind: "gen",
  subj: [
    "a CodeQL code scanning workflow with languages, a weekly schedule and least-privilege permissions",
    "workflow ស្កេនកូដ CodeQL ជាមួយភាសា កាលវិភាគប្រចាំសប្តាហ៍ និងសិទ្ធិតិចបំផុត",
  ],
  options: [
    tx(
      "languages",
      "javascript, python",
      `Comma-separated: ${Object.keys(LANG).join(", ")}.`,
      `បំបែកដោយក្បៀស៖ ${Object.keys(LANG).join(", ")}។`,
    ),
    O.main(),
    se("queries", ["default", "security-extended", "security-and-quality"], "default", "Query suite.", "ឈុតសំណួរ។"),
  ],
  samples: [{}, { languages: "java, go", main: "develop", queries: "security-extended" }],
  related: ["github-dependabot-configuration-generator", "github-actions-workflow-analyzer", "git-security-checklist-generator"],
  refs: ["github-actions", "github-docs"],
  run: (o) => {
    const langs = [...new Set(csv(o.str("languages", "javascript")).map((l) => LANG[l] ?? invalid(`unknown language ${l}`)))];
    if (!langs.length) invalid("choose at least one language");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const qs = o.choice("queries", ["default", "security-extended", "security-and-quality"] as const, "default");
    const doc = {
      name: "codeql",
      on: { push: { branches: [main] }, pull_request: { branches: [main] }, schedule: [{ cron: "17 3 * * 1" }] },
      permissions: { contents: "read" },
      jobs: {
        analyze: {
          "runs-on": "ubuntu-latest",
          permissions: { contents: "read", "security-events": "write", actions: "read" },
          strategy: { "fail-fast": false, matrix: { language: langs } },
          steps: [
            { uses: ACT.checkout },
            {
              uses: TAGGED.codeqlInit,
              with: { languages: "${{ matrix.language }}", ...(qs !== "default" ? { queries: qs } : {}), "build-mode": "none" },
            },
            { uses: TAGGED.codeqlAnalyze, with: { category: "/language:${{ matrix.language }}" } },
          ],
        },
      },
    };
    return out(
      withNote(
        yml(doc).trimEnd() +
          "\n# build-mode none works for interpreted languages, Java, C# and C/C++ extraction; use autobuild or manual for compiled languages that need a build",
      ),
      "codeql.yml",
    );
  },
});

export const githubMoreTools: Record<string, GitTool> = {
  "github-actions-reusable-workflow-generator": reusable,
  "github-branch-protection-rule-generator": bpRule,
  "github-repository-ruleset-generator": ruleset,
  "github-pull-request-template-generator": prTemplate,
  "github-issue-template-generator": issueTemplate,
  "github-dependabot-configuration-generator": dependabot,
  "github-codeql-workflow-generator": codeql,
  ...githubExtraTools,
};
