/* CODEOWNERS tools, issue and bug/feature templates and the contribution guide (agent C). */
import { stringify } from "yaml";
import { inp, invalid, lines, out, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { OWNER_RE, ownersOf, parseCodeowners } from "../core/c-codeowners";

const OWN_IN = () => inp("Paste the CODEOWNERS file.", "បិទភ្ជាប់ឯកសារ CODEOWNERS។");
const SAMPLE_OWNERS =
  "# default owner\n* @acme/maintainers\n\n# docs\n/docs/ @acme/docs-team\n*.md docs@example.com\n\n# api code and its tests\n/src/api/ @acme/api-team\n/src/api/**/*.test.ts @acme/qa\ndocs/* @doctocat\n";

const generator = tool({
  kh: "កម្មវិធីបង្កើតឯកសារ CODEOWNERS",
  kind: "gen",
  subj: ["a CODEOWNERS file from lines such as `/src/api/ @acme/api-team`", "ឯកសារ CODEOWNERS ពីបន្ទាត់ដូចជា `/src/api/ @acme/api-team`"],
  input: true,
  options: [
    inp(
      "One rule per line: a path pattern, then one or more owners (@user, @org/team or an e-mail).",
      "មួយច្បាប់ក្នុងមួយបន្ទាត់៖ លំនាំផ្លូវ បន្ទាប់មកម្ចាស់មួយ ឬច្រើន (@user, @org/team ឬអ៊ីមែល)។",
    ),
    se(
      "platform",
      ["github", "gitlab"],
      "github",
      "Where the file will live: .github/CODEOWNERS (GitHub) or .gitlab/CODEOWNERS (GitLab).",
      "កន្លែងដែលឯកសារនឹងនៅ៖ .github/CODEOWNERS (GitHub) ឬ .gitlab/CODEOWNERS (GitLab)។",
    ),
    tx("fallback", "", "Optional owner for everything else (adds a * rule first).", "ម្ចាស់ស្រេចចិត្តសម្រាប់អ្វីៗផ្សេងទៀត (បន្ថែមច្បាប់ * មុនគេ)។"),
  ],
  samples: [
    { input: "/src/api/ @acme/api-team\n*.md docs@example.com\n/.github/ @acme/devops", fallback: "@acme/maintainers" },
    { input: "docs/* @doctocat\n/build/logs/ @octocat", platform: "gitlab" },
  ],
  related: ["codeowners-validator", "codeowners-pattern-tester", "merge-request-approval-configuration-generator"],
  refs: ["github-codeowners", "gitlab-codeowners"],
  run: (o, text) => {
    const fb = (o.str("fallback", "") ?? "").trim();
    const rules = lines(text)
      .map((l) => l.trim())
      .filter((l) => !l.startsWith("#"));
    const res: string[] = [
      `# CODEOWNERS for ${o.str("platform", "github") === "gitlab" ? ".gitlab/CODEOWNERS" : ".github/CODEOWNERS"}`,
      "# The last matching pattern wins, so put general rules first and specific ones later.",
    ];
    if (fb) {
      if (!OWNER_RE.test(fb)) invalid(`fallback owner "${fb.slice(0, 40)}" is not valid`);
      res.push(`* ${fb}`);
    }
    for (const r of rules) {
      const [pattern, ...owners] = r.split(/\s+/);
      if (owners.length === 0) invalid(`line "${r.slice(0, 60)}" has no owner`);
      for (const w of owners) if (!OWNER_RE.test(w)) invalid(`owner "${w.slice(0, 40)}" must be @user, @org/team or an e-mail`);
      if (/^!|[[\]]/.test(pattern) && o.str("platform", "github") === "github")
        invalid(`pattern "${pattern.slice(0, 40)}" uses syntax GitHub does not support (! or [ ])`);
      res.push(`${pattern} ${owners.join(" ")}`);
    }
    return out(res.join("\n"), "CODEOWNERS");
  },
});

export function checkOwners(text: string, platform: "github" | "gitlab"): { findings: string[]; rules: number } {
  const f: string[] = [];
  if (text.length > 3 * 1024 * 1024 && platform === "github") f.push("error: file is larger than 3 MB; GitHub ignores it");
  const rules = parseCodeowners(text);
  const seen = new Map<string, number>();
  let any = false;
  for (const r of rules) {
    if (!r.pattern) {
      if (platform === "github") f.push(`line ${r.line}: warning: section headings are GitLab syntax; GitHub does not support them`);
      continue;
    }
    any = true;
    if (platform === "github") {
      if (r.pattern.startsWith("!")) f.push(`line ${r.line}: error: negation (!) is not supported in CODEOWNERS`);
      if (/\[|\]/.test(r.pattern)) f.push(`line ${r.line}: error: character ranges ([ ]) are not supported`);
      if (/\\(?!#)/.test(r.pattern)) f.push(`line ${r.line}: error: escaping with a backslash is only supported for \\#`);
    }
    if (r.error) f.push(`line ${r.line}: error: ${r.error}`);
    if (r.owners.length === 0) f.push(`line ${r.line}: warning: no owner, this removes ownership for ${r.pattern}`);
    for (const w of r.owners)
      if (!OWNER_RE.test(w)) f.push(`line ${r.line}: error: owner "${w.slice(0, 40)}" is not @user, @org/team or an e-mail`);
    const key = `${r.section}|${r.pattern}`;
    if (seen.has(key))
      f.push(`line ${r.line}: warning: pattern ${r.pattern} repeats line ${seen.get(key)}; the earlier rule has no effect`);
    seen.set(key, r.line);
    if (/^\*$/.test(r.pattern) && r.line !== rules.find((x) => x.pattern)?.line)
      f.push(`line ${r.line}: warning: a * rule after other rules overrides all of them (last match wins)`);
    if (r.pattern.includes("**") && /\*\*\w|\w\*\*/.test(r.pattern))
      f.push(`line ${r.line}: warning: ** next to other characters behaves like * `);
  }
  if (!any) f.push("error: no rules found");
  return { findings: f, rules: rules.filter((r) => r.pattern).length };
}
const validator = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ឯកសារ CODEOWNERS",
  kind: "analyze",
  subj: [
    "a CODEOWNERS file for syntax errors, unsupported patterns and rules that have no effect",
    "ឯកសារ CODEOWNERS ដើម្បីរកកំហុសវាក្យសម្ព័ន្ធ លំនាំដែលមិនគាំទ្រ និងច្បាប់ដែលគ្មានប្រសិទ្ធភាព",
  ],
  extra: [
    "It cannot tell whether a user or team exists; the host checks that when the file is read.",
    "វាមិនអាចដឹងថាអ្នកប្រើ ឬក្រុមមានដែរឬទេ៖ host ពិនិត្យនៅពេលអានឯកសារ។",
  ],
  input: true,
  options: [OWN_IN(), se("platform", ["github", "gitlab"], "github", "Rules to check against.", "ច្បាប់ដែលត្រូវពិនិត្យ។")],
  samples: [{ input: SAMPLE_OWNERS }, { input: "* @a\n!docs/ @b\n/src/[ab].ts bad-owner\n* @c\n", platform: "github" }],
  related: ["codeowners-generator", "codeowners-pattern-tester", "git-repository-security-analyzer"],
  refs: ["github-codeowners", "gitlab-codeowners"],
  run: (o, text) => {
    const r = checkOwners(text, o.choice("platform", ["github", "gitlab"] as const, "github"));
    return out(
      [`${r.rules} rules checked`, ...(r.findings.length ? r.findings : ["no problems found"])].join("\n"),
      "codeowners-check.txt",
      { problems: r.findings.length },
    );
  },
});

const tester = tool({
  kh: "កម្មវិធីសាកល្បងលំនាំ CODEOWNERS",
  kind: "analyze",
  subj: [
    "which owners a CODEOWNERS file assigns to the file paths you list (the last matching pattern wins)",
    "ម្ចាស់ដែលឯកសារ CODEOWNERS កំណត់ទៅផ្លូវឯកសារដែលអ្នកបញ្ជី (លំនាំដែលត្រូវគ្នាចុងក្រោយឈ្នះ)",
  ],
  extra: [
    "Matching follows the documented GitHub rules but is an approximation; confirm with the host's own CODEOWNERS error list.",
    "ការផ្គូផ្គងធ្វើតាមច្បាប់ GitHub ដែលមានឯកសារ ប៉ុន្តែជាការប៉ាន់ស្មាន៖ បញ្ជាក់ជាមួយបញ្ជីកំហុស CODEOWNERS របស់ host។",
  ],
  input: true,
  options: [
    OWN_IN(),
    tx(
      "paths",
      "src/api/users.ts\ndocs/guide.md\ndocs/api/intro.md\nREADME.md",
      "File paths to test, separated by new lines or commas.",
      "ផ្លូវឯកសារដែលត្រូវសាកល្បង បំបែកដោយបន្ទាត់ថ្មី ឬក្បៀស។",
    ),
  ],
  samples: [
    { input: SAMPLE_OWNERS, paths: "src/api/users.ts\ndocs/guide.md\ndocs/api/intro.md\nREADME.md\nsrc/api/a/b.test.ts" },
    { input: "*.js @fe\n/apps/ @apps\n/apps/web/ @web", paths: "apps/web/index.js, lib/x.js, apps/api/y.go" },
  ],
  related: ["codeowners-validator", "codeowners-generator", "pull-request-changed-files-analyzer"],
  refs: ["github-codeowners", "gitlab-codeowners"],
  run: (o, text) => {
    const rules = parseCodeowners(text);
    if (!rules.some((r) => r.pattern)) invalid("the CODEOWNERS text has no rules");
    const paths = (o.str("paths", "") ?? "")
      .split(/[\n,]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paths.length === 0 || paths.length > 5000) invalid("give 1 to 5000 paths");
    const rows = paths.map((p) => {
      if (/[\u0000-\u001f]/.test(p)) invalid("a path contains a control character");
      const r = ownersOf(rules, p);
      return r ? `${p.padEnd(36)} ${r.owners.join(" ") || "(no owner)"}   [line ${r.line}: ${r.pattern}]` : `${p.padEnd(36)} (no owner)`;
    });
    return out(rows.join("\n"), "codeowners-test.txt", { paths: paths.length });
  },
});

// ------------------------------------------------------------------------------------------------- issue templates
type IssueKind = "bug" | "feature" | "question" | "task";
const FORM: Record<
  IssueKind,
  {
    name: string;
    desc: string;
    title: string;
    labels: string[];
    fields: { type: string; id: string; label: string; desc?: string; ph?: string; req: boolean; opts?: string[] }[];
  }
> = {
  bug: {
    name: "Bug report",
    desc: "Report something that is not working",
    title: "[Bug]: ",
    labels: ["bug", "triage"],
    fields: [
      { type: "textarea", id: "what", label: "What happened?", desc: "Describe the problem and what you expected instead.", req: true },
      { type: "textarea", id: "steps", label: "Steps to reproduce", ph: "1. Go to ...\n2. Click ...", req: true },
      { type: "input", id: "version", label: "Version", ph: "1.4.2", req: true },
      { type: "dropdown", id: "os", label: "Operating system", req: false, opts: ["Windows", "macOS", "Linux", "Other"] },
      { type: "textarea", id: "logs", label: "Logs or screenshots", desc: "Remove secrets and personal data first.", req: false },
    ],
  },
  feature: {
    name: "Feature request",
    desc: "Suggest an idea",
    title: "[Feature]: ",
    labels: ["enhancement"],
    fields: [
      { type: "textarea", id: "problem", label: "What problem does this solve?", req: true },
      { type: "textarea", id: "solution", label: "What would you like to happen?", req: true },
      { type: "textarea", id: "alternatives", label: "Alternatives you considered", req: false },
      { type: "checkboxes", id: "contrib", label: "Contribution", req: false, opts: ["I would like to work on this"] },
    ],
  },
  question: {
    name: "Question",
    desc: "Ask how to do something",
    title: "[Question]: ",
    labels: ["question"],
    fields: [
      { type: "textarea", id: "question", label: "Your question", req: true },
      { type: "textarea", id: "tried", label: "What have you tried?", req: false },
    ],
  },
  task: {
    name: "Task",
    desc: "Track a piece of work",
    title: "[Task]: ",
    labels: ["task"],
    fields: [
      { type: "textarea", id: "goal", label: "Goal", req: true },
      { type: "textarea", id: "done", label: "Definition of done", desc: "One checkbox per item.", ph: "- [ ] ...", req: true },
    ],
  },
};
export function issueTemplate(kind: IssueKind, platform: "github" | "gitlab", title?: string, labels?: string[]): string {
  const t = FORM[kind];
  if (platform === "gitlab") {
    return [
      `<!-- .gitlab/issue_templates/${t.name.replace(/ /g, "_")}.md -->`,
      `## ${t.name}`,
      "",
      ...t.fields.flatMap((f) => [`### ${f.label}${f.req ? " (required)" : ""}`, f.desc ?? "", ""]),
      `/label ${(labels ?? t.labels).map((l) => `~"${l}"`).join(" ")}`,
    ].join("\n");
  }
  const body = [
    {
      type: "markdown",
      attributes: { value: `Thanks for taking the time to fill this out. Please do not include passwords, tokens or personal data.` },
    },
    ...t.fields.map((f) => ({
      type: f.type,
      id: f.id,
      attributes: {
        label: f.label,
        ...(f.desc ? { description: f.desc } : {}),
        ...(f.ph ? { placeholder: f.ph } : {}),
        ...(f.type === "dropdown" ? { options: f.opts } : {}),
        ...(f.type === "checkboxes" ? { options: (f.opts ?? []).map((l) => ({ label: l })) } : {}),
      },
      ...(f.type === "markdown" || f.type === "checkboxes" ? {} : { validations: { required: f.req } }),
    })),
  ];
  return stringify({ name: t.name, description: t.desc, title: title ?? t.title, labels: labels ?? t.labels, body }, { lineWidth: 0 });
}
const labelsOk = (s: string): string[] => {
  const ls = s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  for (const l of ls) if (!/^[\w .:/-]{1,50}$/.test(l)) invalid(`label "${l.slice(0, 20)}" is not allowed`);
  return ls;
};
const issueTool = (fixed: IssueKind | null, kh: string, en: string, khs: string, rel: string[]): GitTool =>
  tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    options: [
      ...(fixed ? [] : [se("kind", ["bug", "feature", "question", "task"], "bug", "Kind of issue.", "ប្រភេទ issue។")]),
      se(
        "platform",
        ["github", "gitlab"],
        "github",
        "GitHub issue form (YAML) or GitLab description template (Markdown).",
        "ទម្រង់ issue របស់ GitHub (YAML) ឬគំរូការពិពណ៌នារបស់ GitLab (Markdown)។",
      ),
      tx("title", "", "Title prefix (leave empty for the default).", "បុព្វបទចំណងជើង (ទុកទទេសម្រាប់លំនាំដើម)។"),
      tx("labels", "", "Labels, comma separated (empty for the default).", "ស្លាក បំបែកដោយក្បៀស (ទទេសម្រាប់លំនាំដើម)។"),
    ],
    samples: [
      { ...(fixed ? {} : { kind: "bug" }), platform: "github" },
      { ...(fixed ? {} : { kind: "feature" }), platform: "gitlab", labels: "needs-triage, customer" },
    ],
    related: rel,
    refs: ["github-templates", "gitlab-merge-requests"],
    run: (o) => {
      const k = fixed ?? o.choice("kind", ["bug", "feature", "question", "task"] as const, "bug");
      const title = (o.str("title", "") ?? "").trim();
      if (/[\u0000-\u001f]/.test(title) || title.length > 80) invalid("title prefix must be a short single line");
      const labels = labelsOk(o.str("labels", "") ?? "");
      const platform = o.choice("platform", ["github", "gitlab"] as const, "github");
      return out(
        issueTemplate(k, platform, title || undefined, labels.length ? labels : undefined),
        platform === "github" ? `${k}.yml` : `${k}.md`,
        {},
        platform === "github" ? "application/yaml" : "text/markdown",
      );
    },
  });

const SECTIONS = ["welcome", "setup", "workflow", "commits", "testing", "review", "security", "conduct"];
const guide = tool({
  kh: "កម្មវិធីបង្កើតមគ្គុទ្ទេសក៍ចូលរួមចំណែក",
  kind: "gen",
  subj: [
    "a CONTRIBUTING.md guide (setup, workflow, commit style, tests, review, security reporting)",
    "មគ្គុទ្ទេសក៍ CONTRIBUTING.md (ការដំឡើង លំហូរការងារ រចនាប័ទ្ម commit test ការត្រួតពិនិត្យ ការរាយការណ៍សុវត្ថិភាព)",
  ],
  options: [
    tx("project", "My Project", "Project name.", "ឈ្មោះគម្រោង។"),
    tx("main", "main", "Default branch.", "branch លំនាំដើម។"),
    tx("test", "npm test", "Command that runs the tests.", "ពាក្យបញ្ជាដែលរត់ test។"),
    se("commits", ["conventional", "free"], "conventional", "Commit message style.", "រចនាប័ទ្មសារ commit។"),
    tx("security", "security@example.com", "Where to report vulnerabilities privately.", "កន្លែងរាយការណ៍ភាពងាយរងគ្រោះជាឯកជន។"),
    tx("sections", SECTIONS.join(", "), `Sections to include: ${SECTIONS.join(", ")}.`, `ផ្នែកដែលត្រូវរួមបញ្ចូល៖ ${SECTIONS.join(", ")}។`),
  ],
  samples: [{}, { project: "Widgets", main: "develop", test: "make test", commits: "free", sections: "setup, workflow, testing" }],
  related: ["git-repository-contribution-workflow-generator", "pull-request-template-generator", "issue-template-generator"],
  refs: ["github-templates", "conventional-commits", "github-pull-requests"],
  run: (o) => {
    const project = (o.str("project", "My Project") ?? "").trim();
    if (!project || /[\u0000-\u001f#`]/.test(project) || project.length > 80)
      invalid("project name must be a short single line without # or `");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const test = (o.str("test", "npm test") ?? "").trim();
    if (/[\u0000-\u001f`]/.test(test)) invalid("test command must be a single line without backticks");
    const sec = (o.str("security", "") ?? "").trim();
    if (sec && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(sec) && !/^https:\/\/[^\s]+$/.test(sec))
      invalid("security contact must be an e-mail or an https URL");
    const want = (o.str("sections", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const w of want) if (!SECTIONS.includes(w)) invalid(`unknown section "${w.slice(0, 30)}"`);
    const conv = o.choice("commits", ["conventional", "free"] as const, "conventional") === "conventional";
    const S: Record<string, string[]> = {
      welcome: [`# Contributing to ${project}`, "", "Thank you for helping. This guide explains how to propose a change."],
      setup: [
        "## Set up",
        "",
        "1. Fork the repository and clone your fork.",
        "2. Install the dependencies described in the README.",
        `3. Run \`${test}\` to check that everything passes before you change anything.`,
      ],
      workflow: [
        "## Workflow",
        "",
        `1. Create a branch from \`${main}\`: \`git switch -c fix/short-description\`.`,
        "2. Make small, focused commits.",
        `3. Push your branch and open a pull request against \`${main}\`.`,
        "4. Keep the branch up to date and answer review comments.",
      ],
      commits: [
        "## Commit messages",
        "",
        conv
          ? "We use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): short description`, for example `fix(api): handle empty body`."
          : "Write a short imperative first line (under 72 characters), then a blank line and the reason for the change.",
      ],
      testing: ["## Tests", "", `Add or update tests for every change. Run \`${test}\` before pushing.`],
      review: [
        "## Review",
        "",
        "A maintainer reviews every pull request. Expect questions; they are about the change, not about you.",
        "Please keep pull requests small and describe how you tested them.",
      ],
      security: [
        "## Security",
        "",
        sec
          ? `Do not open a public issue for a vulnerability. Report it privately to ${sec}.`
          : "Do not open a public issue for a vulnerability. Use the private reporting feature of the host.",
        "Never commit secrets, tokens or personal data.",
      ],
      conduct: ["## Code of conduct", "", "Be respectful and constructive. Harassment is not tolerated."],
    };
    return out((want.length ? want : SECTIONS).map((s) => S[s].join("\n")).join("\n\n"), "CONTRIBUTING.md", {}, "text/markdown");
  },
});

export const reviewOwnersTools: Record<string, GitTool> = {
  "codeowners-generator": generator,
  "codeowners-validator": validator,
  "codeowners-pattern-tester": tester,
  "issue-template-generator": issueTool(
    null,
    "កម្មវិធីបង្កើតគំរូ Issue",
    "an issue template (GitHub issue form or GitLab description template) for the kind you choose",
    "គំរូ issue (ទម្រង់ issue របស់ GitHub ឬគំរូការពិពណ៌នារបស់ GitLab) តាមប្រភេទដែលអ្នកជ្រើស",
    ["bug-report-template-generator", "feature-request-template-generator", "contribution-guide-generator"],
  ),
  "bug-report-template-generator": issueTool(
    "bug",
    "កម្មវិធីបង្កើតគំរូរបាយការណ៍កំហុស",
    "a bug report template with reproduction steps, version and logs",
    "គំរូរបាយការណ៍កំហុសដែលមានជំហានបង្កើតឡើងវិញ ជំនាន់ និង log",
    ["issue-template-generator", "feature-request-template-generator", "github-issue-template-generator"],
  ),
  "feature-request-template-generator": issueTool(
    "feature",
    "កម្មវិធីបង្កើតគំរូសំណើមុខងារ",
    "a feature request template with the problem, the wanted behavior and alternatives",
    "គំរូសំណើមុខងារដែលមានបញ្ហា អាកប្បកិរិយាដែលចង់បាន និងជម្រើសផ្សេង",
    ["issue-template-generator", "bug-report-template-generator", "github-issue-template-generator"],
  ),
  "contribution-guide-generator": guide,
};
