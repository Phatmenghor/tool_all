/* Other Git Platform Tools (agent D): Bitbucket, Azure Repos, Gitea, Forgejo and Gerrit generators, a platform migration planner and a comparison table.
 * Text only. Tokens are read from environment variables and never written; TLS verification is never disabled. */
import { ident, items, maskSecrets, noCredUrl, oneLine, textLines, yml } from "../core/d-kit";
import { deployJob, buildJob, pipelineOf, renderBitbucket, renderAzure, renderGithub, testJob, STACKS, type Stack } from "../core/d-ci";
import { PLATFORM_REFS, bitbucketCheck } from "../core/d-plat";
import { bo, destructive, inp, invalid, out, refName, se, sq, tool, tx, type GitOption, type GitTool, type Opts } from "../core/c-kit";
import { parseYaml, documentValue } from "../../yaml/core";

const SL = [
  "bitbucket-repository-configuration-generator",
  "bitbucket-pipeline-generator",
  "bitbucket-pipeline-validator",
  "bitbucket-pull-request-template-generator",
  "bitbucket-branch-restriction-generator",
  "azure-devops-repository-configuration-generator",
  "azure-devops-pipeline-generator",
  "azure-devops-branch-policy-generator",
  "azure-devops-pull-request-template-generator",
  "gitea-repository-configuration-generator",
  "gitea-actions-workflow-generator",
  "forgejo-repository-configuration-generator",
  "forgejo-actions-workflow-generator",
  "gerrit-git-workflow-generator",
  "git-platform-migration-planner",
  "git-platform-comparison-tool",
];
const rl = (self: string, extra: string[] = []) =>
  SL.filter((s) => s !== self)
    .slice(0, 3)
    .concat(extra);
const NOTE: [string, string] = [
  "Generated text only; nothing is sent to the platform. Tokens are read from environment variables. Check endpoints against the version of the platform you run.",
  "បង្កើតតែអត្ថបទ គ្មានអ្វីត្រូវបានផ្ញើទៅវេទិកាទេ។ តូខឹនត្រូវបានអានពីអថេរបរិស្ថាន។ ពិនិត្យ endpoint ជាមួយជំនាន់វេទិកាដែលអ្នកប្រើ។",
];
const gen = (
  self: string,
  kh: string,
  en: string,
  khs: string,
  refs: string[],
  options: GitOption[],
  samples: GitTool["samples"],
  run: (o: Opts) => string,
  file = "output.txt",
  mime = "text/plain",
  extraRel: string[] = [],
): GitTool =>
  tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    extra: NOTE,
    options,
    samples,
    related: rl(self, extraRel),
    refs,
    run: (o) => out(run(o), file, {}, mime),
  });
/** A workspace, owner or repository slug: one path segment, never "/" or "..", because it is placed into an API URL. */
const ws = (o: Opts, n: string, d: string): string => {
  const v = ident(o.str(n, d) ?? "", n, 80);
  if (v.includes("/") || v.includes("..") || v.includes(":") || v.includes("@"))
    invalid(`${n} "${v.slice(0, 40)}" must be a single name without / .. : or @`);
  return v;
};
const shOpt = (): GitOption =>
  se("shell", ["bash", "powershell"], "bash", "Shell: bash (curl) or PowerShell.", "សែល៖ bash (curl) ឬ PowerShell។");

/** curl or Invoke-RestMethod with JSON body; the token comes from an environment variable. */
function call(o: Opts, method: string, url: string, header: string, envVar: string, body?: unknown): string {
  const sh = o.choice("shell", ["bash", "powershell"] as const, "bash");
  const json = body === undefined ? "" : JSON.stringify(body);
  if (sh === "bash")
    return [
      `curl --fail-with-body --request ${method} \\`,
      `  --header "${header.replace("TOKEN", `$${envVar}`)}" \\`,
      ...(json ? ['  --header "Content-Type: application/json" \\', `  --data ${sq(json)} \\`] : []),
      `  ${sq(url)}`,
    ].join("\n");
  return [
    `Invoke-RestMethod -Method ${method[0] + method.slice(1).toLowerCase()} \``,
    `  -Headers @{ Authorization = "${header.split(": ")[1].replace("TOKEN", `$env:${envVar}`)}" } \``,
    ...(json ? [`  -ContentType 'application/json' \``, `  -Body '${json.replace(/'/g, "''")}' \``] : []),
    `  -Uri '${url}'`,
  ].join("\n");
}
const tokenHelp = (sh: string, v: string) =>
  sh === "bash"
    ? `# Token: read -rs ${v} && export ${v}   (least scope; never paste it into a command)`
    : `# Token: $env:${v} = Read-Host   (least scope; never paste it into a command)`;

const BB = "Authorization: Bearer TOKEN";
const bbRepo = gen(
  "bitbucket-repository-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ repository Bitbucket",
  "an API call that configures a Bitbucket Cloud repository (main branch, privacy, merge strategies)",
  "ការហៅ API ដែលកំណត់ repository Bitbucket Cloud (branch មេ ឯកជនភាព វិធី merge)",
  ["bitbucket-docs"],
  [
    shOpt(),
    tx("workspace", "acme", "Workspace slug.", "slug workspace។"),
    tx("repo", "web-app", "Repository slug.", "slug repository។"),
    tx("mainBranch", "main", "Main branch.", "branch មេ។"),
    bo("private", true, "Private repository.", "repository ឯកជន។"),
    tx("description", "Web application", "Description.", "ការពិពណ៌នា។"),
  ],
  [{}, { workspace: "team", repo: "api", private: false, shell: "powershell" }],
  (o) =>
    `${tokenHelp(o.choice("shell", ["bash", "powershell"] as const, "bash"), "BITBUCKET_TOKEN")}\n# Repository or workspace access token with the repository:admin scope.\n${call(o, "PUT", `https://api.bitbucket.org/2.0/repositories/${ws(o, "workspace", "acme")}/${ws(o, "repo", "web-app")}`, BB, "BITBUCKET_TOKEN", { is_private: o.bool("private", true), description: oneLine(o.str("description", "") ?? "", "description", 200), mainbranch: { type: "branch", name: refName(o.str("mainBranch", "main") ?? "main") } })}\n# Merge strategies and default reviewers: Repository settings > Merge strategies / Default reviewers.`,
);

function platPipeline(
  self: string,
  kh: string,
  en: string,
  khs: string,
  platform: "bitbucket" | "azure" | "gitea" | "forgejo",
  refs: string[],
  samples: GitTool["samples"],
): GitTool {
  return tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    extra: [
      "The pipeline is a starting point built from the shared model: test, build and an optional deploy job that reads secrets by name. Validate it with the platform's own tools before merging.",
      "pipeline ជាចំណុចចាប់ផ្តើមបង្កើតពីម៉ូដែលរួម៖ test, build និង job deploy ស្រេចចិត្តដែលអានសម្ងាត់តាមឈ្មោះ។ ផ្ទៀងផ្ទាត់ជាមួយឧបករណ៍របស់វេទិកាមុន merge។",
    ],
    options: [
      se("stack", STACKS, "node", "Project stack.", "ប្រភេទគម្រោង។"),
      tx("branch", "main", "Branch that triggers the pipeline.", "branch ដែលបង្កឱ្យ pipeline ដំណើរការ។"),
      tx("runtime", "", "Runtime version (22, 3.12, 21). Empty: default.", "ជំនាន់ runtime (22, 3.12, 21)។ ទទេ៖ លំនាំដើម។"),
      bo(
        "deploy",
        false,
        "Add a manual production deploy job (docker compose over SSH with pinned host key).",
        "បន្ថែម job deploy production ដោយដៃ (docker compose តាម SSH ជាមួយ host key ដែលបានកំណត់)។",
      ),
    ],
    samples,
    related: rl(self, ["git-ci-cd-workflow-generator"]),
    refs,
    run: (o) => {
      const stack = o.choice("stack", STACKS, "node") as Stack;
      const rt = (o.str("runtime", "") ?? "").trim();
      if (rt) ident(rt, "runtime", 20);
      const b = { stack, runtime: rt, branch: refName(o.str("branch", "main") ?? "main"), pr: true };
      const jobs = [testJob(stack, rt), buildJob(stack, rt, ["test"])];
      if (o.bool("deploy", false))
        jobs.push(deployJob("compose-ssh", "production", ["build"], { branch: b.branch, manual: true, hasArtifacts: false }));
      const p = pipelineOf("CI", b, jobs);
      return out(
        platform === "bitbucket" ? renderBitbucket(p) : platform === "azure" ? renderAzure(p) : renderGithub(p, platform),
        platform === "bitbucket" ? "bitbucket-pipelines.yml" : platform === "azure" ? "azure-pipelines.yml" : "ci.yml",
        {},
        "application/yaml",
      );
    },
  });
}

const bbValidator = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Bitbucket Pipelines",
  kind: "analyze",
  subj: [
    "a pasted bitbucket-pipelines.yml (structure, steps, deployments, secrets)",
    "bitbucket-pipelines.yml ដែលបានបិទភ្ជាប់ (រចនាសម្ព័ន្ធ step deployment និងសម្ងាត់)",
  ],
  extra: [
    "Static structure check, not Bitbucket's own validator: use the built-in validator of the Bitbucket editor for the authoritative result.",
    "ការពិនិត្យរចនាសម្ព័ន្ធឋិត មិនមែនឧបករណ៍ផ្ទៀងផ្ទាត់ផ្ទាល់របស់ Bitbucket ទេ៖ ប្រើឧបករណ៍ក្នុង editor របស់ Bitbucket សម្រាប់លទ្ធផលផ្លូវការ។",
  ],
  input: true,
  sensitive: true,
  options: [inp("Paste bitbucket-pipelines.yml.", "បិទភ្ជាប់ bitbucket-pipelines.yml។")],
  samples: [
    {
      input:
        "image: node:22\npipelines:\n  default:\n    - step:\n        name: Test\n        script:\n          - npm ci\n          - npm test\n",
    },
    {
      input:
        "pipelines:\n  branches:\n    main:\n      - step:\n          deployment: production\n          script:\n            - export TOKEN=abcd1234abcd1234abcd\n",
    },
  ],
  related: rl("bitbucket-pipeline-validator", ["yaml-validator"]),
  refs: ["bitbucket-pipelines", "bitbucket-docs"],
  run: (_o, text) => {
    if (!text.trim()) invalid("paste the pipeline file first");
    const raw = documentValue(parseYaml(text)[0]);
    const f = bitbucketCheck(raw, text);
    const c = (l: string) => f.filter((x) => x.level === l).length;
    return out(
      [
        `Bitbucket Pipelines check: ${c("error")} error(s), ${c("warning")} warning(s), ${c("info")} note(s)`,
        "",
        ...(f.length ? f.map((x) => `[${x.level}] ${x.msg}`) : ["No findings."]),
      ].join("\n"),
      "bitbucket-check.txt",
    );
  },
});

const prTemplate = (self: string, kh: string, en: string, khs: string, path: string, refs: string[]): GitTool =>
  tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    extra: NOTE,
    options: [
      tx(
        "checks",
        "Tests pass; Docs updated; No secrets in the diff",
        "Checklist items separated by semicolons.",
        "ធាតុបញ្ជីត្រួតពិនិត្យ ផ្តាច់ដោយ semicolon។",
      ),
      tx("ticket", "PROJ-123", "Ticket key prefix shown in the template.", "បុព្វបទ ticket ដែលបង្ហាញក្នុងគំរូ។"),
    ],
    samples: [{}, { checks: "Migration included; Feature flag added", ticket: "ABC-1" }],
    related: rl(self),
    refs,
    run: (o) =>
      out(
        [
          `<!-- Save as ${path} -->`,
          "## Summary",
          "",
          `Ticket: ${oneLine(o.str("ticket", "") ?? "", "ticket", 40)}`,
          "",
          "## Changes",
          "- ",
          "",
          "## How to test",
          "1. ",
          "",
          "## Checklist",
          ...items((o.str("checks", "") ?? "").replace(/;/g, "\n")).map((c) => `- [ ] ${oneLine(c, "check", 150)}`),
        ].join("\n"),
        path.split("/").pop() ?? "template.md",
        {},
        "text/markdown",
      ),
  });

const bbRestr = gen(
  "bitbucket-branch-restriction-generator",
  "កម្មវិធីបង្កើតការរឹតបន្តឹង branch របស់ Bitbucket",
  "API calls for Bitbucket branch restrictions (no force push, no deletion, required approvals and builds)",
  "ការហៅ API សម្រាប់ការរឹតបន្តឹង branch របស់ Bitbucket (ហាម force push ហាមលុប ត្រូវការអនុម័ត និង build)",
  ["bitbucket-docs"],
  [
    shOpt(),
    tx("workspace", "acme", "Workspace slug.", "slug workspace។"),
    tx("repo", "web-app", "Repository slug.", "slug repository។"),
    tx("pattern", "main", "Branch pattern.", "លំនាំ branch។"),
    {
      name: "approvals",
      type: "number",
      default: 1,
      min: 1,
      max: 10,
      desc: ["Approvals required to merge.", "ចំនួនការអនុម័តដែលត្រូវការដើម្បី merge។"],
    },
    bo("builds", true, "Require passing builds to merge.", "ត្រូវការ build ជោគជ័យដើម្បី merge។"),
  ],
  [{}, { pattern: "release/*", approvals: 2, builds: false, shell: "powershell" }],
  (o) => {
    const pat = oneLine(o.str("pattern", "main") ?? "", "pattern", 80);
    if (!/^[A-Za-z0-9._/*-]+$/.test(pat)) invalid("pattern may only contain letters, digits, . _ - / *");
    const url = `https://api.bitbucket.org/2.0/repositories/${ws(o, "workspace", "acme")}/${ws(o, "repo", "web-app")}/branch-restrictions`;
    const kinds: [string, number | undefined][] = [
      ["force", undefined],
      ["delete", undefined],
      ["require_approvals_to_merge", o.int("approvals", 1, 1, 10)],
    ];
    if (o.bool("builds", true)) kinds.push(["require_passing_builds_to_merge", 1]);
    const sh = o.choice("shell", ["bash", "powershell"] as const, "bash");
    return [
      tokenHelp(sh, "BITBUCKET_TOKEN"),
      ...kinds.map(([k, v]) =>
        call(o, "POST", url, BB, "BITBUCKET_TOKEN", { kind: k, branch_match_kind: "glob", pattern: pat, ...(v ? { value: v } : {}) }),
      ),
    ].join("\n\n");
  },
);

const azRepo = gen(
  "azure-devops-repository-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ repository Azure DevOps",
  "Azure CLI commands that create a repository and set its default branch",
  "ពាក្យបញ្ជា Azure CLI ដែលបង្កើត repository និងកំណត់ branch លំនាំដើម",
  ["azure-repos"],
  [
    tx("organization", "https://dev.azure.com/acme", "Organization URL.", "URL អង្គការ។"),
    tx("project", "Web", "Project name.", "ឈ្មោះគម្រោង។"),
    tx("repo", "web-app", "Repository name.", "ឈ្មោះ repository។"),
    tx("defaultBranch", "main", "Default branch.", "branch លំនាំដើម។"),
  ],
  [{}, { project: "Platform", repo: "api", defaultBranch: "develop" }],
  (o) => {
    const org = noCredUrl(o.str("organization", "") ?? "", "organization");
    if (!/^https:\/\/(dev\.azure\.com\/[A-Za-z0-9._-]+|[A-Za-z0-9.-]+\/[A-Za-z0-9._/-]+)$/.test(org))
      invalid("organization must be an https URL such as https://dev.azure.com/acme");
    const p = oneLine(o.str("project", "") ?? "", "project", 64),
      r = ident(o.str("repo", "") ?? "", "repo", 64);
    if (!/^[A-Za-z0-9 ._-]+$/.test(p)) invalid("project has characters that are not allowed");
    return [
      "# Sign in once: az login   (and: az extension add --name azure-devops)",
      `az devops configure --defaults organization=${org} project=${sq(p)}`,
      `az repos create --name ${r}`,
      `az repos update --repository ${r} --default-branch refs/heads/${refName(o.str("defaultBranch", "main") ?? "main")}`,
      "",
      "# Remote to add locally:",
      `git remote add origin git@ssh.dev.azure.com:v3/${org.split("/").pop()}/${encodeURIComponent(p)}/${r}`,
    ].join("\n");
  },
);

const azPolicy = gen(
  "azure-devops-branch-policy-generator",
  "កម្មវិធីបង្កើត branch policy របស់ Azure DevOps",
  "az repos policy commands: minimum reviewers, build validation, comment resolution and merge strategy",
  "ពាក្យបញ្ជា az repos policy៖ អ្នកត្រួតពិនិត្យអប្បបរមា ការផ្ទៀងផ្ទាត់ build ការដោះស្រាយមតិ និងវិធី merge",
  ["azure-repos"],
  [
    tx(
      "repoId",
      "<repository-id>",
      "Repository id (az repos show --repository NAME --query id).",
      "id repository (az repos show --repository NAME --query id)។",
    ),
    tx("branch", "main", "Branch.", "branch។"),
    { name: "reviewers", type: "number", default: 2, min: 1, max: 10, desc: ["Minimum number of reviewers.", "ចំនួនអ្នកត្រួតពិនិត្យអប្បបរមា។"] },
    tx("buildId", "<build-definition-id>", "Build definition id for build validation.", "id និយមន័យ build សម្រាប់ការផ្ទៀងផ្ទាត់ build។"),
    bo("squashOnly", false, "Allow squash merge only.", "អនុញ្ញាតតែ squash merge។"),
  ],
  [{}, { branch: "release", reviewers: 1, squashOnly: true }],
  (o) => {
    const rid = oneLine(o.str("repoId", "") ?? "", "repoId", 80),
      bid = oneLine(o.str("buildId", "") ?? "", "buildId", 40),
      br = refName(o.str("branch", "main") ?? "main");
    if (!/^[A-Za-z0-9<>-]+$/.test(rid) || !/^[A-Za-z0-9<>-]+$/.test(bid)) invalid("ids may only contain letters, digits and dashes");
    const common = `--repository-id ${rid} --branch ${br} --blocking true --enabled true`;
    return [
      `az repos policy approver-count create ${common} --minimum-approver-count ${o.int("reviewers", 2, 1, 10)} --creator-vote-counts false --allow-downvotes false --reset-on-source-push true`,
      `az repos policy build create ${common} --build-definition-id ${bid} --display-name "CI" --queue-on-source-update-only true --manual-queue-only false --valid-duration 720`,
      `az repos policy comment-required create ${common}`,
      `az repos policy merge-strategy create ${common} --use-squash-merge ${o.bool("squashOnly", false)} --allow-no-fast-forward ${!o.bool("squashOnly", false)} --allow-rebase false --allow-rebase-merge false`,
    ].join("\n");
  },
);

const giteaRepo = (slug: string, kh: string, product: string, khp: string): GitTool =>
  gen(
    slug,
    kh,
    `an API call that configures a ${product} repository (default branch, merge styles, branch protection)`,
    `ការហៅ API ដែលកំណត់ repository ${khp} (branch លំនាំដើម រចនាប័ទ្ម merge ការការពារ branch)`,
    [slug.startsWith("forgejo") ? "forgejo-docs" : "gitea-docs"],
    [
      shOpt(),
      tx("host", "https://git.example.com", "Instance URL (no credentials).", "URL instance (គ្មានព័ត៌មានសម្ងាត់)។"),
      tx("owner", "acme", "Owner or organization.", "ម្ចាស់ ឬអង្គការ។"),
      tx("repo", "web-app", "Repository name.", "ឈ្មោះ repository។"),
      tx("defaultBranch", "main", "Default branch.", "branch លំនាំដើម។"),
      bo("squash", true, "Allow squash merges.", "អនុញ្ញាត squash merge។"),
      bo("rebase", false, "Allow rebase merges.", "អនុញ្ញាត rebase merge។"),
      {
        name: "approvals",
        type: "number",
        default: 1,
        min: 0,
        max: 10,
        desc: ["Approvals required on the protected branch.", "ចំនួនការអនុម័តដែលត្រូវការលើ branch ដែលការពារ។"],
      },
    ],
    [{}, { owner: "team", repo: "api", rebase: true, approvals: 2, shell: "powershell" }],
    (o) => {
      const host = noCredUrl(o.str("host", "") ?? "", "host").replace(/\/+$/, "");
      if (!/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(host)) invalid("host must look like https://git.example.com");
      const base = `${host}/api/v1/repos/${ws(o, "owner", "acme")}/${ws(o, "repo", "web-app")}`;
      const br = refName(o.str("defaultBranch", "main") ?? "main");
      const sh = o.choice("shell", ["bash", "powershell"] as const, "bash");
      const H = "Authorization: token TOKEN";
      return [
        tokenHelp(sh, "GIT_TOKEN"),
        `# ${product} API token with repository write scope; the same API shape works on Gitea and Forgejo.`,
        call(o, "PATCH", base, H, "GIT_TOKEN", {
          default_branch: br,
          allow_merge_commits: true,
          allow_squash_merge: o.bool("squash", true),
          allow_rebase: o.bool("rebase", false),
          delete_branch_after_merge: true,
        }),
        "",
        call(o, "POST", `${base}/branch_protections`, H, "GIT_TOKEN", {
          branch_name: br,
          enable_push: false,
          required_approvals: o.int("approvals", 1, 0, 10),
          block_on_rejected_reviews: true,
          dismiss_stale_approvals: true,
        }),
      ].join("\n");
    },
  );

const gerrit = gen(
  "gerrit-git-workflow-generator",
  "កម្មវិធីបង្កើត workflow Git របស់ Gerrit",
  "the Gerrit change workflow: push to refs/for, Change-Id hook, amend for patch sets and a project ACL snippet",
  "workflow ការផ្លាស់ប្តូររបស់ Gerrit៖ push ទៅ refs/for, hook Change-Id, amend សម្រាប់ patch set និងឧទាហរណ៍ ACL គម្រោង",
  ["gerrit-docs"],
  [
    tx("host", "gerrit.example.com", "Gerrit host.", "host Gerrit។"),
    { name: "port", type: "number", default: 29418, min: 1, max: 65535, desc: ["SSH port.", "ច្រក SSH។"] },
    tx("project", "acme/web", "Project name.", "ឈ្មោះគម្រោង។"),
    tx("branch", "main", "Target branch.", "branch គោលដៅ។"),
    tx("topic", "login-fix", "Change topic.", "ប្រធានបទនៃការផ្លាស់ប្តូរ។"),
    tx("user", "jdoe", "Your Gerrit username.", "ឈ្មោះអ្នកប្រើ Gerrit របស់អ្នក។"),
  ],
  [{}, { host: "review.acme.test", port: 29418, project: "tools/cli", branch: "develop", topic: "docs", user: "alice" }],
  (o) => {
    const host = ident(o.str("host", "") ?? "", "host", 100),
      user = ident(o.str("user", "") ?? "", "user", 40),
      proj = oneLine(o.str("project", "") ?? "", "project", 100),
      port = o.int("port", 29418, 1, 65535),
      br = refName(o.str("branch", "main") ?? "main"),
      topic = ident(o.str("topic", "x") ?? "", "topic", 60);
    if (!/^[A-Za-z0-9._/-]+$/.test(proj)) invalid("project may only contain letters, digits and . _ - /");
    return [
      `# One-time setup (Gerrit uses a commit-msg hook that adds a Change-Id footer)`,
      `git clone "ssh://${user}@${host}:${port}/${proj}" && cd "${proj.split("/").pop()}"`,
      `scp -p -P ${port} ${user}@${host}:hooks/commit-msg .git/hooks/   # or: gitdir=$(git rev-parse --git-dir); curl -Lo "$gitdir/hooks/commit-msg" https://${host}/tools/hooks/commit-msg && chmod +x "$gitdir/hooks/commit-msg"`,
      "",
      "# Each change = one commit. Work, then publish for review (a change is created or a new patch set added)",
      `git push origin HEAD:refs/for/${br}%topic=${topic}`,
      "",
      "# Address review comments: amend the SAME commit (keep the Change-Id line) and push again",
      "git commit --amend",
      `git push origin HEAD:refs/for/${br}%topic=${topic}`,
      "",
      "# Optional: git-review does the push for you:  git review -t " + topic,
      "",
      "# Terms: Gerrit calls a pull request a 'change'; each push to a change is a 'patch set'; votes are Code-Review and Verified labels; submit merges according to the project's submit type.",
      "# Project ACL fragment (refs/meta/config, project.config) giving reviewers the Code-Review label:",
      '[access "refs/heads/*"]',
      "\tlabel-Code-Review = -2..+2 group Registered Users",
      "\tpush = group Project Owners",
      '[access "refs/for/refs/heads/*"]',
      "\tpush = group Registered Users",
    ].join("\n");
  },
);

const PLATS = ["github", "gitlab", "bitbucket", "azure-devops", "gitea", "forgejo", "gerrit"] as const;
const TERMS: Record<string, string[]> = {
  "Code review unit": [
    "Pull request",
    "Merge request",
    "Pull request",
    "Pull request",
    "Pull request",
    "Pull request",
    "Change (patch sets)",
  ],
  "CI/CD": [
    "GitHub Actions",
    "GitLab CI/CD (.gitlab-ci.yml)",
    "Bitbucket Pipelines",
    "Azure Pipelines",
    "Gitea Actions (GitHub-like)",
    "Forgejo Actions (GitHub-like)",
    "None built in (Zuul/Jenkins via plugins)",
  ],
  "Branch protection": [
    "Rulesets / protected branches",
    "Protected branches + push rules",
    "Branch restrictions",
    "Branch policies",
    "Branch protection",
    "Branch protection",
    "ACLs on refs + labels",
  ],
  "Code owners file": [
    "CODEOWNERS",
    "CODEOWNERS (sections)",
    "Default reviewers (no file)",
    "Required reviewers policy",
    "CODEOWNERS (basic)",
    "CODEOWNERS (basic)",
    "owners plugin / ACL",
  ],
  "Issue tracking": ["Issues + Projects", "Issues + boards", "Jira integration", "Azure Boards", "Issues", "Issues", "External tracker"],
  "Container registry": ["GHCR", "GitLab registry", "Not built in", "Azure Container Registry", "Packages", "Packages", "None"],
  "Self-hosting": [
    "Enterprise Server",
    "Free/Premium self-managed",
    "Data Center",
    "Azure DevOps Server",
    "Yes (MIT)",
    "Yes (GPL)",
    "Yes (Apache-2.0)",
  ],
};
const compare = tool({
  kh: "កម្មវិធីប្រៀបធៀបវេទិកា Git",
  kind: "ref",
  subj: [
    "Git hosting platforms side by side (terms, CI, protection, ownership, hosting)",
    "វេទិកា hosting របស់ Git ប្រៀបធៀបគ្នា (ពាក្យ CI ការការពារ ម្ចាស់កូដ hosting)",
  ],
  options: [
    tx(
      "platforms",
      "github,gitlab,bitbucket,azure-devops",
      `Platforms to compare, comma separated: ${PLATS.join(", ")}.`,
      "វេទិកាដែលត្រូវប្រៀបធៀប ផ្តាច់ដោយក្បៀស។",
    ),
    se("format", ["markdown", "text"], "markdown", "Table format.", "ទម្រង់តារាង។"),
  ],
  samples: [{}, { platforms: "gitea,forgejo,gerrit", format: "text" }],
  related: rl("git-platform-comparison-tool", ["github-vs-gitlab"]),
  refs: PLATFORM_REFS,
  run: (o) => {
    const pick = items(o.str("platforms", "") ?? "").map((p) => {
      if (!PLATS.includes(p as never)) invalid(`unknown platform ${p}`);
      return PLATS.indexOf(p as never);
    });
    if (pick.length < 2) invalid("choose at least two platforms");
    const head = ["", ...pick.map((i) => PLATS[i])];
    const rows = Object.entries(TERMS).map(([k, v]) => [k, ...pick.map((i) => v[i])]);
    const md = o.choice("format", ["markdown", "text"] as const, "markdown") === "markdown";
    const L = md
      ? [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)]
      : [head.join("\t"), ...rows.map((r) => r.join("\t"))];
    return out(
      [...L, "", "Summary of common features as of 2026; products change. Check each platform's documentation before deciding."].join("\n"),
      "platform-comparison.md",
      {},
      "text/markdown",
    );
  },
});

const migrate = tool({
  kh: "កម្មវិធីរៀបចំផែនការផ្លាស់ប្តូរវេទិកា Git",
  kind: "guard",
  subj: [
    "moving a repository between Git platforms and what does not move with the Git data",
    "ការផ្លាស់ប្តូរ repository រវាងវេទិកា Git និងអ្វីដែលមិនផ្លាស់ទីជាមួយទិន្នន័យ Git",
  ],
  options: [
    se("from", PLATS, "bitbucket", "Source platform.", "វេទិកាប្រភព។"),
    se("to", PLATS, "gitlab", "Target platform.", "វេទិកាគោលដៅ។"),
    tx("source", "git@bitbucket.org:acme/app.git", "Source URL (no credentials).", "URL ប្រភព (គ្មានព័ត៌មានសម្ងាត់)។"),
    tx("target", "git@gitlab.com:acme/app.git", "New EMPTY target URL (no credentials).", "URL គោលដៅថ្មីដែលទទេ (គ្មានព័ត៌មានសម្ងាត់)។"),
    bo("lfs", false, "Uses Git LFS.", "ប្រើ Git LFS។"),
    bo("confirm", false, "I understand: show the mirror push.", "ខ្ញុំយល់ហើយ៖ បង្ហាញ mirror push។"),
  ],
  samples: [
    {},
    {
      from: "github",
      to: "forgejo",
      source: "https://github.com/acme/app.git",
      target: "ssh://git@git.acme.test/acme/app.git",
      lfs: true,
      confirm: true,
    },
  ],
  related: rl("git-platform-migration-planner", ["gitlab-repository-migration-planner"]),
  refs: PLATFORM_REFS,
  run: (o) => {
    const f = o.choice("from", PLATS, "bitbucket"),
      t = o.choice("to", PLATS, "gitlab");
    if (f === t) invalid("source and target platform are the same");
    const src = noCredUrl(o.str("source", "") ?? "", "source"),
      dst = noCredUrl(o.str("target", "") ?? "", "target");
    const L = [
      `# Plan: ${f} -> ${t}`,
      "",
      "# 1. Mirror clone (all branches and tags)",
      `git clone --mirror ${src} app.git && cd app.git`,
      "git for-each-ref | wc -l   # ref count to compare later",
      ...(o.bool("lfs", false) ? ["git lfs fetch --all"] : []),
      "",
      destructive({
        title: "a mirror push writes all refs and deletes target refs not present in the source",
        lost: "anything in the target that is not in the source",
        recover: "only from a backup of the target",
        preview: [`git ls-remote ${dst}   # must be empty`, `git push --mirror --dry-run ${dst}`],
        backup: ["git bundle create ../source-backup.bundle --all"],
        command: [`git push --mirror ${dst}`, ...(o.bool("lfs", false) ? [`git lfs push --all ${dst}`] : [])],
        confirm: o.bool("confirm", false),
      }),
      "",
      "# 2. Verify",
      `git ls-remote ${dst} | wc -l`,
      "",
      "# 3. What does NOT move with the Git data (recreate or use the platform importer):",
      "- Pull/merge requests, review comments and approvals (importers keep some; terms differ: PR vs MR vs change)",
      "- Issues, wikis, releases and release assets, packages, container images",
      "- CI configuration: a different language per platform (convert with the pipeline generators of this family)",
      "- Branch protection, CODEOWNERS semantics, webhooks, deploy keys, secrets and CI variables (never exported by design)",
      "- Users and permissions: map accounts first so authorship links to real users (.mailmap if emails differ)",
      "",
      "# 4. Cutover: freeze the source, run the final mirror, update remotes (`git remote set-url origin " +
        dst +
        "`), archive the old repository read-only.",
    ];
    if (f === "gerrit" || t === "gerrit")
      L.push(
        "",
        "# Gerrit note: changes live in refs/changes/*; they are not branches. Decide whether to keep review history (extra import) or only heads and tags.",
      );
    return out(L.join("\n"), "platform-migration.sh");
  },
});

export const platformTools: Record<string, GitTool> = {
  "bitbucket-repository-configuration-generator": bbRepo,
  "bitbucket-pipeline-generator": platPipeline(
    "bitbucket-pipeline-generator",
    "កម្មវិធីបង្កើត Bitbucket Pipelines",
    "a bitbucket-pipelines.yml with test, build and an optional manual deploy",
    "bitbucket-pipelines.yml ជាមួយ test, build និង deploy ដោយដៃស្រេចចិត្ត",
    "bitbucket",
    ["bitbucket-pipelines"],
    [{ stack: "node" }, { stack: "maven", runtime: "21", deploy: true }],
  ),
  "bitbucket-pipeline-validator": bbValidator,
  "bitbucket-pull-request-template-generator": prTemplate(
    "bitbucket-pull-request-template-generator",
    "កម្មវិធីបង្កើតគំរូ pull request របស់ Bitbucket",
    "a Bitbucket pull request description template (default description)",
    "គំរូពិពណ៌នា pull request របស់ Bitbucket",
    ".bitbucket/PULL_REQUEST_TEMPLATE.md",
    ["bitbucket-docs"],
  ),
  "bitbucket-branch-restriction-generator": bbRestr,
  "azure-devops-repository-configuration-generator": azRepo,
  "azure-devops-pipeline-generator": platPipeline(
    "azure-devops-pipeline-generator",
    "កម្មវិធីបង្កើត Azure Pipelines",
    "an azure-pipelines.yml with test, build and an optional deployment job on an environment",
    "azure-pipelines.yml ជាមួយ test, build និង job deployment ស្រេចចិត្តលើបរិស្ថាន",
    "azure",
    ["azure-pipelines"],
    [{ stack: "python" }, { stack: "gradle", runtime: "17", deploy: true }],
  ),
  "azure-devops-branch-policy-generator": azPolicy,
  "azure-devops-pull-request-template-generator": prTemplate(
    "azure-devops-pull-request-template-generator",
    "កម្មវិធីបង្កើតគំរូ pull request របស់ Azure DevOps",
    "an Azure Repos pull request template (.azuredevops/pull_request_template.md)",
    "គំរូ pull request របស់ Azure Repos",
    ".azuredevops/pull_request_template.md",
    ["azure-repos"],
  ),
  "gitea-repository-configuration-generator": giteaRepo(
    "gitea-repository-configuration-generator",
    "កម្មវិធីបង្កើតការកំណត់ repository Gitea",
    "Gitea",
    "Gitea",
  ),
  "gitea-actions-workflow-generator": platPipeline(
    "gitea-actions-workflow-generator",
    "កម្មវិធីបង្កើត workflow Gitea Actions",
    "a Gitea Actions workflow (GitHub-compatible syntax, act_runner)",
    "workflow Gitea Actions (វាក្យសម្ព័ន្ធដូច GitHub act_runner)",
    "gitea",
    ["gitea-docs", "github-actions-workflow-syntax"],
    [{ stack: "node" }, { stack: "python", deploy: true }],
  ),
  "forgejo-repository-configuration-generator": giteaRepo(
    "forgejo-repository-configuration-generator",
    "កម្មវិធីបង្កើតការកំណត់ repository Forgejo",
    "Forgejo",
    "Forgejo",
  ),
  "forgejo-actions-workflow-generator": platPipeline(
    "forgejo-actions-workflow-generator",
    "កម្មវិធីបង្កើត workflow Forgejo Actions",
    "a Forgejo Actions workflow (GitHub-like syntax, forgejo-runner)",
    "workflow Forgejo Actions (វាក្យសម្ព័ន្ធដូច GitHub forgejo-runner)",
    "forgejo",
    ["forgejo-docs", "github-actions-workflow-syntax"],
    [
      { stack: "maven", runtime: "21" },
      { stack: "nextjs", deploy: true },
    ],
  ),
  "gerrit-git-workflow-generator": gerrit,
  "git-platform-migration-planner": migrate,
  "git-platform-comparison-tool": compare,
};
void yml;
void maskSecrets;
void textLines;
