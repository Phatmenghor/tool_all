/* GitLab Tools (agent D), part 2: pipelines of pipelines, includes, runners, protections, templates, webhooks, migration, backup and troubleshooting. */
import { GL_REFS, apiCall, confirmOpt, hostOpt, projectOpt, readHost, readProject, shellOf, shellOpt, tokenNote } from "../core/d-gl";
import { diagnose, renderDiagnosis } from "../core/d-diag";
import type { Rule } from "../core/d-diag";
import { ident, items, noCredUrl, oneLine, relPath, textLines, yml } from "../core/d-kit";
import { bo, destructive, inp, invalid, out, refName, se, ta, tool, tx, type GitOption, type GitTool, type Opts } from "../core/c-kit";

const E_GEN: [string, string] = [
  "Generated text only; nothing is sent to GitLab or a server. Check key names against the GitLab version you run.",
  "បង្កើតតែអត្ថបទ គ្មានអ្វីត្រូវបានផ្ញើទៅ GitLab ឬម៉ាស៊ីនបម្រើទេ។ ពិនិត្យឈ្មោះ key ជាមួយជំនាន់ GitLab ដែលអ្នកប្រើ។",
];
const ALL = [
  "gitlab-ci-cd-child-pipeline-generator",
  "gitlab-ci-cd-multi-project-pipeline-generator",
  "gitlab-ci-cd-include-configuration-generator",
  "gitlab-runner-configuration-generator",
  "gitlab-runner-registration-command-generator",
  "gitlab-protected-branch-generator",
  "gitlab-merge-request-template-generator",
  "gitlab-codeowners-generator",
  "gitlab-webhook-configuration-generator",
  "gitlab-backup-command-generator",
];
const rl = (self: string) =>
  ALL.filter((s) => s !== self)
    .slice(0, 3)
    .concat(["gitlab-ci-cd-generator"]);
const lines = (o: Opts, name: string, def: string): string[] => items((o.str(name, def) ?? "").replace(/;/g, "\n"));

const gen = (
  self: string,
  kh: string,
  en: string,
  khs: string,
  options: GitOption[],
  samples: GitTool["samples"],
  run: (o: Opts) => string,
  file = "output.txt",
  mime = "text/plain",
): GitTool =>
  tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    extra: E_GEN,
    options,
    samples,
    related: rl(self),
    refs: GL_REFS,
    run: (o) => out(run(o), file, {}, mime),
  });

const child = gen(
  "gitlab-ci-cd-child-pipeline-generator",
  "កម្មវិធីបង្កើត child pipeline របស់ GitLab",
  "a parent pipeline that triggers a static or dynamically generated child pipeline",
  "parent pipeline ដែលបង្ក child pipeline បែបឋិត ឬបង្កើតថាមវន្ត",
  [
    se(
      "mode",
      ["static", "dynamic"],
      "static",
      "static: include a file from the repository. dynamic: a job generates the child YAML as an artifact.",
      "static៖ include ឯកសារពី repository។ dynamic៖ job បង្កើត YAML child ជា artifact។",
    ),
    tx("file", "ci/child.yml", "Child pipeline file (static).", "ឯកសារ child pipeline (static)។"),
    se(
      "strategy",
      ["depend", "mirror", "none"],
      "depend",
      "depend or mirror: the parent job waits and reports the child status.",
      "depend ឬ mirror៖ job parent រង់ចាំ និងរាយការណ៍ស្ថានភាព child។",
    ),
  ],
  [{ mode: "static" }, { mode: "dynamic", strategy: "mirror" }],
  (o) => {
    const strat = o.choice("strategy", ["depend", "mirror", "none"] as const, "depend");
    const s = strat === "none" ? {} : strat === "mirror" ? { strategy: "mirror" } : { strategy: "depend" };
    if (o.choice("mode", ["static", "dynamic"] as const, "static") === "static")
      return yml({ "run-child": { stage: "test", trigger: { include: relPath(o.str("file", "ci/child.yml") ?? "", "file"), ...s } } });
    return yml({
      "generate-child": { stage: "build", script: ["./scripts/generate-child.sh > child.yml"], artifacts: { paths: ["child.yml"] } },
      "run-child": {
        stage: "test",
        needs: ["generate-child"],
        trigger: { include: [{ artifact: "child.yml", job: "generate-child" }], ...s },
      },
    });
  },
  ".gitlab-ci.yml",
  "application/yaml",
);

const multi = gen(
  "gitlab-ci-cd-multi-project-pipeline-generator",
  "កម្មវិធីបង្កើត pipeline ពហុគម្រោងរបស់ GitLab",
  "a trigger job that starts a pipeline in another project",
  "job trigger ដែលចាប់ផ្តើម pipeline ក្នុងគម្រោងផ្សេង",
  [
    tx("downstream", "group/downstream-project", "Path of the downstream project.", "ផ្លូវគម្រោង downstream។"),
    tx("branch", "main", "Downstream branch.", "branch downstream។"),
    se(
      "strategy",
      ["depend", "mirror", "none"],
      "depend",
      "Wait for the downstream pipeline (depend or mirror) or fire and forget.",
      "រង់ចាំ pipeline downstream ឬបាញ់ហើយបំភ្លេច។",
    ),
    bo("forward", false, "Forward pipeline variables to the downstream pipeline.", "បញ្ជូនអថេរ pipeline ទៅ pipeline downstream។"),
  ],
  [{}, { downstream: "acme/deploy/infra", branch: "release", strategy: "mirror", forward: true }],
  (o) => {
    const dp = readProject(
      { str: (n: string, d: string | null) => (n === "project" ? o.str("downstream", d) : d) } as unknown as Opts,
      "project",
    ).raw;
    const t: Record<string, unknown> = { project: dp, branch: refName(o.str("branch", "main") ?? "main") };
    const st = o.choice("strategy", ["depend", "mirror", "none"] as const, "depend");
    if (st !== "none") t.strategy = st;
    if (o.bool("forward", false)) t.forward = { pipeline_variables: true, yaml_variables: true };
    return `# The downstream project must allow the triggering user to run pipelines. Forwarding variables sends them to another project: do it only for trusted projects.\n${yml({ "trigger-downstream": { stage: "deploy", trigger: t } })}`;
  },
  ".gitlab-ci.yml",
  "application/yaml",
);

const include = gen(
  "gitlab-ci-cd-include-configuration-generator",
  "កម្មវិធីបង្កើត include របស់ GitLab CI/CD",
  "include entries for local files, another project, a remote URL or a GitLab template",
  "entry include សម្រាប់ឯកសារក្នុង repository គម្រោងផ្សេង URL ឬ template GitLab",
  [
    se("type", ["local", "project", "remote", "template"], "project", "Where the file comes from.", "ប្រភពឯកសារ។"),
    tx(
      "path",
      "/templates/build.yml",
      "File path, URL, or template name (for example Jobs/SAST.gitlab-ci.yml).",
      "ផ្លូវឯកសារ URL ឬឈ្មោះ template។",
    ),
    tx("project", "group/ci-templates", "Project path (type project).", "ផ្លូវគម្រោង (type project)។"),
    tx(
      "ref",
      "v1.0.0",
      "Tag or commit of the included project (do not use a moving branch).",
      "tag ឬ commit នៃគម្រោងដែល include (កុំប្រើ branch ដែលផ្លាស់ប្តូរ)។",
    ),
  ],
  [{ type: "project" }, { type: "template", path: "Jobs/SAST.gitlab-ci.yml" }],
  (o) => {
    const t = o.choice("type", ["local", "project", "remote", "template"] as const, "project");
    const path = oneLine(o.str("path", "") ?? "", "path", 300);
    let entry: Record<string, unknown>;
    let note = "";
    if (t === "local") entry = { local: relPath(path.replace(/^\//, ""), "path") && path };
    else if (t === "template") entry = { template: ident(path, "template", 120) };
    else if (t === "remote") {
      entry = { remote: noCredUrl(path, "path") };
      if (!/^https:\/\//.test(path)) invalid("remote includes must use https");
      note =
        "# A remote include is fetched at every pipeline run: anyone who controls that URL controls your pipeline. Prefer a project include with a pinned tag.";
    } else
      entry = {
        project: readProject({ str: (n: string, d: string | null) => (n === "project" ? o.str("project", d) : d) } as unknown as Opts).raw,
        ref: ident(o.str("ref", "v1.0.0") ?? "", "ref", 80),
        file: path,
      };
    return `${note ? note + "\n" : ""}${yml({ include: [entry] })}`;
  },
  ".gitlab-ci.yml",
  "application/yaml",
);

const toml = (executor: string, o: Opts, _dockerImage = "alpine:3.20", extra: string[] = []): string => {
  const url = readHost(o);
  const name = ident(o.str("name", "my-runner") ?? "", "name", 60);
  const conc = Math.max(1, Math.min(64, o.int("concurrent", 4, 1, 64)));
  return [
    `concurrent = ${conc}`,
    "check_interval = 0",
    "shutdown_timeout = 0",
    "",
    "[session_server]",
    "  session_timeout = 1800",
    "",
    "[[runners]]",
    `  name = "${name}"`,
    `  url = "${url}"`,
    '  # Authentication token (glrt-...) is written by "gitlab-runner register". Never commit this file with the token in it.',
    '  token = "<runner authentication token>"',
    `  executor = "${executor}"`,
    ...extra,
  ].join("\n");
};
const runnerOpts = (): GitOption[] => [
  hostOpt(),
  tx("name", "my-runner", "Runner name.", "ឈ្មោះ runner។"),
  {
    name: "concurrent",
    type: "number",
    default: 4,
    min: 1,
    max: 64,
    desc: ["Jobs that may run at the same time on this host.", "ចំនួន job ដែលអាចរត់ក្នុងពេលតែមួយលើ host នេះ។"],
  },
];
const runnerCfg = gen(
  "gitlab-runner-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ GitLab Runner",
  "a GitLab Runner config.toml for the executor you choose",
  "config.toml របស់ GitLab Runner សម្រាប់ executor ដែលអ្នកជ្រើស",
  [...runnerOpts(), se("executor", ["docker", "shell", "kubernetes"], "docker", "Executor.", "executor។")],
  [{ executor: "docker" }, { executor: "kubernetes", name: "k8s-runner", concurrent: 10 }],
  (o) => {
    const e = o.choice("executor", ["docker", "shell", "kubernetes"] as const, "docker");
    return toml(
      e,
      o,
      "alpine:3.20",
      e === "docker"
        ? ["  [runners.docker]", '    image = "alpine:3.20"', "    privileged = false", '    pull_policy = ["if-not-present"]']
        : e === "kubernetes"
          ? ["  [runners.kubernetes]", '    namespace = "gitlab-runner"', '    image = "alpine:3.20"', "    privileged = false"]
          : ["  # shell executor: jobs run as the gitlab-runner user on this host (no isolation)."],
    );
  },
  "config.toml",
);

const reg = gen(
  "gitlab-runner-registration-command-generator",
  "កម្មវិធីបង្កើតពាក្យបញ្ជាចុះឈ្មោះ GitLab Runner",
  "a non-interactive gitlab-runner register command that reads the token from an environment variable",
  "ពាក្យបញ្ជា gitlab-runner register ដែលអានតូខឹនពីអថេរបរិស្ថាន",
  [
    hostOpt(),
    se("executor", ["docker", "shell", "kubernetes"], "docker", "Executor.", "executor។"),
    tx("image", "alpine:3.20", "Default image for the docker executor.", "image លំនាំដើមសម្រាប់ docker executor។"),
    tx("description", "build-runner", "Runner description.", "ការពិពណ៌នា runner។"),
  ],
  [{}, { executor: "shell", description: "shell-runner" }],
  (o) => {
    const e = o.choice("executor", ["docker", "shell", "kubernetes"] as const, "docker");
    const a = [
      "sudo gitlab-runner register --non-interactive \\",
      `  --url ${readHost(o)} \\`,
      '  --token "$RUNNER_TOKEN" \\',
      `  --executor ${e} \\`,
      ...(e === "docker" ? [`  --docker-image ${ident(o.str("image", "alpine:3.20") ?? "", "image", 100)} \\`] : []),
      `  --description ${JSON.stringify(oneLine(o.str("description", "") ?? "", "description", 60))}`,
    ];
    return [
      "# Create the runner in the GitLab UI first (Settings > CI/CD > Runners > New project runner): it shows an authentication token (glrt-...).",
      "# The older registration token flow is deprecated. Put the token in the environment, not in this command:",
      "read -rs RUNNER_TOKEN && export RUNNER_TOKEN",
      ...a,
    ].join("\n");
  },
  "register-runner.sh",
);

const dockerRunner = gen(
  "gitlab-docker-runner-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ Docker Runner របស់ GitLab",
  "a Docker executor config with pull policy, volumes and optional Docker-in-Docker",
  "ការកំណត់ Docker executor ជាមួយ pull policy, volume និង Docker-in-Docker ជាជម្រើស",
  [
    ...runnerOpts(),
    tx("image", "alpine:3.20", "Default image.", "image លំនាំដើម។"),
    bo(
      "dind",
      false,
      "Enable Docker-in-Docker (privileged = true). Privileged containers can take over the host: only for trusted projects.",
      "បើក Docker-in-Docker (privileged = true)។ container privileged អាចគ្រប់គ្រង host បាន៖ សម្រាប់គម្រោងដែលទុកចិត្តតែប៉ុណ្ណោះ។",
    ),
    bo(
      "socket",
      false,
      "Mount /var/run/docker.sock instead (gives jobs control of the host Docker).",
      "mount /var/run/docker.sock ជំនួស (ផ្តល់ការគ្រប់គ្រង Docker របស់ host ដល់ job)។",
    ),
  ],
  [{}, { dind: true, name: "dind-runner" }],
  (o) => {
    const dind = o.bool("dind", false),
      sock = o.bool("socket", false);
    const vol = sock ? ['"/var/run/docker.sock:/var/run/docker.sock"', '"/cache"'] : dind ? ['"/certs/client"', '"/cache"'] : ['"/cache"'];
    return (
      (dind || sock
        ? "# SECURITY: this runner can control the host's Docker. Use it only for trusted projects, on a dedicated machine, with protected runners.\n"
        : "") +
      toml("docker", o, "", [
        "  [runners.docker]",
        `    image = "${ident(o.str("image", "alpine:3.20") ?? "", "image", 100)}"`,
        `    privileged = ${dind && !sock}`,
        "    disable_cache = false",
        `    volumes = [${vol.join(", ")}]`,
        '    pull_policy = ["if-not-present"]',
        "    shm_size = 0",
      ])
    );
  },
  "config.toml",
);

const shellRunner = gen(
  "gitlab-shell-runner-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ Shell Runner របស់ GitLab",
  "a shell executor config with the security notes and a dedicated user setup",
  "ការកំណត់ shell executor ជាមួយកំណត់ចំណាំសុវត្ថិភាព និងការរៀបចំអ្នកប្រើពិសេស",
  [...runnerOpts(), se("shell", ["bash", "sh", "pwsh"], "bash", "Shell used by jobs.", "សែលដែល job ប្រើ។")],
  [{}, { shell: "pwsh", name: "windows-shell" }],
  (o) =>
    `# SECURITY: the shell executor runs jobs directly on this machine as the gitlab-runner user, with no isolation between jobs or projects.\n# Use it only for trusted code, keep the machine dedicated, and mark the runner protected/locked to its projects.\n# Do not add gitlab-runner to the docker or sudo group.\n${toml("shell", o, "", [`  shell = "${o.choice("shell", ["bash", "sh", "pwsh"] as const, "bash")}"`])}`,
  "config.toml",
);

const LEVELS = ["no-one", "developer", "maintainer", "admin"] as const;
const lvl: Record<string, string> = { "no-one": "0", developer: "30", maintainer: "40", admin: "60" };
const protBranch = gen(
  "gitlab-protected-branch-generator",
  "កម្មវិធីបង្កើត protected branch របស់ GitLab",
  "an API call that protects a branch (who may push and merge, no force push)",
  "ការហៅ API ដែលការពារ branch (អ្នកណាអាច push និង merge ហាមបង្ខំ push)",
  [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    tx("branch", "main", "Branch name or wildcard (release/*).", "ឈ្មោះ branch ឬ wildcard (release/*)។"),
    se("push", LEVELS, "no-one", "Who may push.", "អ្នកណាអាច push។"),
    se("merge", LEVELS, "maintainer", "Who may merge.", "អ្នកណាអាច merge។"),
    bo("codeOwners", false, "Require Code Owner approval (Premium).", "តម្រូវការអនុម័តពី Code Owner (Premium)។"),
  ],
  [{}, { project: "acme/platform/api", branch: "release/*", push: "maintainer", codeOwners: true, shell: "powershell" }],
  (o) => {
    const b = oneLine(o.str("branch", "main") ?? "", "branch", 80);
    if (!/^[A-Za-z0-9._/*-]+$/.test(b)) invalid("branch may only contain letters, digits, . _ - / *");
    const sh = shellOf(o);
    return [
      tokenNote(sh),
      "",
      apiCall(sh, "POST", `${readHost(o)}/api/v4/projects/${readProject(o).enc}/protected_branches`, [
        ["name", b],
        ["push_access_level", lvl[o.choice("push", LEVELS, "no-one")]],
        ["merge_access_level", lvl[o.choice("merge", LEVELS, "maintainer")]],
        ["allow_force_push", "false"],
        ["code_owner_approval_required", String(o.bool("codeOwners", false))],
      ]),
      "",
      "# Force push stays off. Also in the UI: Settings > Repository > Protected branches.",
    ].join("\n");
  },
  "protected-branch.txt",
);

const protTag = gen(
  "gitlab-protected-tag-generator",
  "កម្មវិធីបង្កើត protected tag របស់ GitLab",
  "an API call that protects a tag pattern so only the chosen role can create release tags",
  "ការហៅ API ដែលការពារលំនាំ tag ដើម្បីតែតួនាទីដែលជ្រើសអាចបង្កើត tag ចេញផ្សាយ",
  [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    tx("pattern", "v*", "Tag name or wildcard.", "ឈ្មោះ tag ឬ wildcard។"),
    se(
      "create",
      ["developer", "maintainer", "admin", "no-one"],
      "maintainer",
      "Who may create matching tags.",
      "អ្នកណាអាចបង្កើត tag ដែលត្រូវគ្នា។",
    ),
  ],
  [{}, { pattern: "release-*", create: "no-one", shell: "powershell" }],
  (o) => {
    const t = oneLine(o.str("pattern", "v*") ?? "", "pattern", 60);
    if (!/^[A-Za-z0-9._*-]+$/.test(t)) invalid("pattern may only contain letters, digits, . _ - *");
    const sh = shellOf(o);
    return [
      tokenNote(sh),
      "",
      apiCall(sh, "POST", `${readHost(o)}/api/v4/projects/${readProject(o).enc}/protected_tags`, [
        ["name", t],
        ["create_access_level", lvl[o.choice("create", ["developer", "maintainer", "admin", "no-one"] as const, "maintainer")]],
      ]),
    ].join("\n");
  },
  "protected-tag.txt",
);

const mrTemplate = tool({
  kh: "កម្មវិធីបង្កើតគំរូ merge request របស់ GitLab",
  kind: "gen",
  subj: ["a merge request description template with a checklist and quick actions", "គំរូពិពណ៌នា merge request ជាមួយបញ្ជីត្រួតពិនិត្យ និង quick action"],
  extra: E_GEN,
  options: [
    tx(
      "checks",
      "Tests added or updated; Documentation updated; No secrets in the diff",
      "Checklist items separated by semicolons.",
      "ធាតុបញ្ជីត្រួតពិនិត្យ ផ្តាច់ដោយ semicolon។",
    ),
    tx("labels", "needs-review", "Labels added by the /label quick action, comma separated.", "label ដែលបន្ថែមដោយ /label ផ្តាច់ដោយក្បៀស។"),
    bo("squash", true, "Add the /squash quick action.", "បន្ថែម quick action /squash។"),
  ],
  samples: [{}, { checks: "Migration included; Rollback plan written", labels: "backend, needs-review", squash: false }],
  related: rl("gitlab-merge-request-template-generator"),
  refs: ["gitlab-merge-requests", "gitlab-docs"],
  run: (o) => {
    const checks = lines(o, "checks", "").map((c) => oneLine(c, "check", 150));
    const labels = lines(o, "labels", "").map((l) => ident(l, "label", 40));
    return out(
      [
        "<!-- Save as .gitlab/merge_request_templates/Default.md -->",
        "## What does this change do?",
        "",
        "## Why?",
        "",
        "Closes #",
        "",
        "## How was it tested?",
        "",
        "## Checklist",
        ...checks.map((c) => `- [ ] ${c}`),
        "",
        ...(labels.length ? [`/label ${labels.map((l) => `~"${l}"`).join(" ")}`] : []),
        "/assign_reviewer @",
        ...(o.bool("squash", true) ? ["/squash"] : []),
      ].join("\n"),
      "Default.md",
      {},
      "text/markdown",
    );
  },
});

const approval = gen(
  "gitlab-merge-request-approval-rule-generator",
  "កម្មវិធីបង្កើតច្បាប់អនុម័ត merge request",
  "an API call that creates a merge request approval rule (GitLab Premium)",
  "ការហៅ API ដែលបង្កើតច្បាប់អនុម័ត merge request (GitLab Premium)",
  [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    tx("name", "Backend review", "Rule name.", "ឈ្មោះច្បាប់។"),
    { name: "approvals", type: "number", default: 1, min: 1, max: 10, desc: ["Approvals required.", "ចំនួនការអនុម័តដែលត្រូវការ។"] },
    tx("userIds", "", "User ids, comma separated.", "id អ្នកប្រើ ផ្តាច់ដោយក្បៀស។"),
    tx("groupIds", "", "Group ids, comma separated.", "id ក្រុម ផ្តាច់ដោយក្បៀស។"),
  ],
  [{ userIds: "12,34" }, { name: "Security", approvals: 2, groupIds: "99", shell: "powershell" }],
  (o) => {
    const num = (n: string) =>
      lines(o, n, "").map((x) => {
        if (!/^\d+$/.test(x)) invalid(`${n} must be numbers`);
        return x;
      });
    const sh = shellOf(o);
    const f: [string, string][] = [
      ["name", oneLine(o.str("name", "") ?? "", "name", 80)],
      ["approvals_required", String(o.int("approvals", 1, 1, 10))],
    ];
    const u = num("userIds"),
      g = num("groupIds");
    if (!u.length && !g.length) invalid("give at least one user id or group id");
    if (u.length) f.push(["user_ids", u.join(",")]);
    if (g.length) f.push(["group_ids", g.join(",")]);
    return [
      tokenNote(sh),
      "# Approval rules need GitLab Premium or Ultimate (Free has only CODEOWNERS and 'approvals required' on Premium).",
      apiCall(sh, "POST", `${readHost(o)}/api/v4/projects/${readProject(o).enc}/approval_rules`, f),
    ].join("\n");
  },
  "approval-rule.txt",
);

const codeowners = tool({
  kh: "កម្មវិធីបង្កើត CODEOWNERS របស់ GitLab",
  kind: "gen",
  subj: [
    "a GitLab CODEOWNERS file with sections, optional sections and approval counts",
    "ឯកសារ CODEOWNERS របស់ GitLab ជាមួយ section, section ស្រេចចិត្ត និងចំនួនការអនុម័ត",
  ],
  extra: [...E_GEN],
  input: true,
  options: [
    inp(
      "One rule per line: `section | pattern | owners`, or `pattern owners` for the default section. Prefix the section with ^ for an optional section; add [2] after it for two approvals.",
      "ច្បាប់មួយក្នុងមួយបន្ទាត់៖ `section | pattern | owners` ឬ `pattern owners` សម្រាប់ section លំនាំដើម។ ^ មុនឈ្មោះ section ជា section ស្រេចចិត្ត [2] ជាការអនុម័តពីរ។",
    ),
  ],
  samples: [
    { input: "* @acme/maintainers\n[Docs] | docs/ | @acme/writers\n^[Experimental][2] | lab/ | @alice @bob" },
    { input: "[Backend] | /src/api/ | @acme/backend\n[Backend] | *.sql | @acme/dba" },
  ],
  related: rl("gitlab-codeowners-generator").concat(["codeowners-generator"]),
  refs: ["gitlab-codeowners", "gitlab-docs"],
  run: (_o, text) => {
    const sections = new Map<string, string[]>();
    const order: string[] = [];
    for (const l of textLines(text).filter((x) => x.trim() && !x.trim().startsWith("#"))) {
      const parts = l.includes("|") ? l.split("|").map((p) => p.trim()) : ["", ...(/^(\S+)\s+(.+)$/.exec(l.trim())?.slice(1, 3) ?? [])];
      const [sec, pat, own] = parts.length === 3 ? parts : ["", "", ""];
      if (!pat || !own) invalid(`cannot read the rule "${l.slice(0, 50)}"`);
      if (!/^[^\s#]+$/.test(pat)) invalid(`pattern "${pat.slice(0, 40)}" must have no spaces`);
      if (!/^(@[A-Za-z0-9_./-]+|[^\s@]+@[^\s@]+\.[^\s@]+)(\s+(@[A-Za-z0-9_./-]+|[^\s@]+@[^\s@]+\.[^\s@]+))*$/.test(own))
        invalid(`owners "${own.slice(0, 40)}" must be @user, @group or an email`);
      if (sec && !/^\^?\[[^\]\n]{1,60}\](\[\d{1,2}\])?$/.test(sec))
        invalid(`section "${sec.slice(0, 40)}" must look like [Name], ^[Name] or [Name][2]`);
      if (!sections.has(sec)) {
        sections.set(sec, []);
        order.push(sec);
      }
      sections.get(sec)!.push(`${pat} ${own}`);
    }
    if (!order.length) invalid("enter at least one rule");
    const L = ["# CODEOWNERS (GitLab): the last matching pattern in a section wins; each section is evaluated separately.", ""];
    for (const s of order) {
      if (s) L.push(s);
      L.push(...sections.get(s)!, "");
    }
    return out(L.join("\n"), "CODEOWNERS");
  },
});

const webhook = gen(
  "gitlab-webhook-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ webhook របស់ GitLab",
  "an API call that adds a project webhook with a secret token read from the environment and TLS verification on",
  "ការហៅ API ដែលបន្ថែម webhook គម្រោងជាមួយ secret token ពីបរិស្ថាន និងបើកការផ្ទៀងផ្ទាត់ TLS",
  [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    tx("url", "https://hooks.example.com/gitlab", "Receiver URL (https, no credentials).", "URL អ្នកទទួល (https គ្មានព័ត៌មានសម្ងាត់)។"),
    tx(
      "events",
      "push,merge_requests,pipeline",
      "Events: push, tag_push, merge_requests, issues, pipeline, releases, note.",
      "ព្រឹត្តិការណ៍៖ push, tag_push, merge_requests, issues, pipeline, releases, note។",
    ),
  ],
  [{}, { events: "tag_push,releases", shell: "powershell" }],
  (o) => {
    const url = noCredUrl(o.str("url", "") ?? "", "url");
    if (!/^https:\/\//.test(url)) invalid("the receiver URL must use https");
    const map: Record<string, string> = {
      push: "push_events",
      tag_push: "tag_push_events",
      merge_requests: "merge_requests_events",
      issues: "issues_events",
      pipeline: "pipeline_events",
      releases: "releases_events",
      note: "note_events",
    };
    const f: [string, string][] = [
      ["url", url],
      ["token", "$WEBHOOK_SECRET"],
      ["enable_ssl_verification", "true"],
    ];
    for (const e of lines(o, "events", "push")) {
      if (!map[e]) invalid(`unknown event ${e}`);
      f.push([map[e], "true"]);
    }
    const sh = shellOf(o);
    const call = apiCall(
      sh,
      "POST",
      `${readHost(o)}/api/v4/projects/${readProject(o).enc}/hooks`,
      f.filter(([k]) => k !== "token"),
    );
    return [
      tokenNote(sh),
      sh === "bash"
        ? "# Webhook secret: read -rs WEBHOOK_SECRET && export WEBHOOK_SECRET   (the receiver compares it with the X-Gitlab-Token header, constant time)"
        : "# $env:WEBHOOK_SECRET = '<random secret>'  (the receiver compares it with the X-Gitlab-Token header)",
      sh === "bash"
        ? call
            .replace(/\n  '/, '\n  --data-urlencode "token=$WEBHOOK_SECRET" \\\n  \'')
            .replace(
              / \\\n  --data-urlencode "token=\$WEBHOOK_SECRET" \\\n  '(https)/,
              ` \\\n  --data-urlencode "token=$WEBHOOK_SECRET" \\\n  '$1`,
            )
        : call.replace("-Body @{ ", "-Body @{ token = $env:WEBHOOK_SECRET; "),
      "",
      "# TLS verification stays enabled. The receiver must verify the token and respond quickly (GitLab times out after 10 seconds).",
    ].join("\n");
  },
  "webhook.txt",
);

const FROM = ["github", "bitbucket", "azure-devops", "gitea", "svn", "local-git"] as const;
const migration = tool({
  kh: "កម្មវិធីរៀបចំផែនការផ្លាស់ប្តូរ repository ទៅ GitLab",
  kind: "guard",
  subj: [
    "moving a repository to GitLab (mirror clone, LFS, verification, cutover)",
    "ការផ្លាស់ប្តូរ repository ទៅ GitLab (mirror clone, LFS, ការផ្ទៀងផ្ទាត់ និងការផ្លាស់ប្តូរចុងក្រោយ)",
  ],
  options: [
    se("from", FROM, "github", "Where the repository comes from.", "ប្រភពរបស់ repository។"),
    tx("source", "https://github.com/acme/app.git", "Source URL (no credentials).", "URL ប្រភព (គ្មានព័ត៌មានសម្ងាត់)។"),
    tx(
      "target",
      "git@gitlab.example.com:acme/app.git",
      "New EMPTY GitLab project URL (no credentials).",
      "URL គម្រោង GitLab ថ្មីដែលទទេ (គ្មានព័ត៌មានសម្ងាត់)។",
    ),
    bo("lfs", false, "The repository uses Git LFS.", "repository ប្រើ Git LFS។"),
    confirmOpt(),
  ],
  samples: [{}, { from: "svn", source: "https://svn.acme.test/repos/app", lfs: true, confirm: true }],
  related: rl("gitlab-repository-migration-planner").concat(["git-platform-migration-planner"]),
  refs: ["gitlab-docs", "git-clone", "git-push"],
  run: (o) => {
    const from = o.choice("from", FROM, "github"),
      src = noCredUrl(o.str("source", "") ?? "", "source"),
      dst = noCredUrl(o.str("target", "") ?? "", "target");
    const L = [
      `# Migration plan: ${from} -> GitLab`,
      "",
      "# 0. Prepare: create an EMPTY project in GitLab (no README). Freeze pushes on the source during the final copy. Note users, protected branches, CI and webhooks: they are not part of the Git data.",
      "",
    ];
    if (from === "svn")
      L.push(
        "# 1. Convert SVN history (author mapping file authors.txt: 'svnuser = Name <mail>')",
        `git svn clone ${src} --stdlayout --authors-file=authors.txt app-converted`,
        "cd app-converted",
        "",
      );
    else L.push("# 1. Mirror clone (every branch and tag)", `git clone --mirror ${src} app.git`, "cd app.git", "");
    L.push(
      "# 2. Read-only checks before the copy",
      "git count-objects -vH",
      "git for-each-ref | wc -l   # number of refs; compare after the push",
      "git ls-remote " + dst + "   # must be empty",
      "",
    );
    if (o.bool("lfs", false)) L.push("# 3. LFS objects", "git lfs fetch --all", "");
    L.push(
      destructive({
        title: "pushing a mirror writes ALL refs to the target and deletes target refs that the source does not have",
        lost: "everything already in the target project that is not in the source",
        recover: "none on the target unless it has a backup; the source stays unchanged",
        preview: [`git push --mirror --dry-run ${dst}`],
        backup: ["git bundle create ../source-backup.bundle --all"],
        command: [`git push --mirror ${dst}`, ...(o.bool("lfs", false) ? [`git lfs push --all ${dst}`] : [])],
        confirm: o.bool("confirm", false),
      }),
    );
    L.push(
      "",
      "# 4. Verify: same ref count and heads",
      `git ls-remote ${dst} | wc -l`,
      "git fsck --full",
      "",
      "# 5. Cutover: update remotes everywhere (git remote set-url origin " +
        dst +
        "), re-create CI variables and webhooks, protect branches, archive the old repository.",
    );
    return out(L.join("\n"), "gitlab-migration.sh");
  },
});

const BK = ["omnibus", "docker", "helm", "source"] as const;
const bk = gen(
  "gitlab-backup-command-generator",
  "កម្មវិធីបង្កើតពាក្យបញ្ជាបម្រុងទុក GitLab",
  "GitLab backup commands (data and configuration are separate) for Omnibus, Docker, Helm or source installs",
  "ពាក្យបញ្ជាបម្រុងទុក GitLab (ទិន្នន័យ និងការកំណត់ដាច់ពីគ្នា) សម្រាប់ Omnibus, Docker, Helm ឬប្រភព",
  [
    se("install", BK, "omnibus", "Installation type.", "ប្រភេទការដំឡើង។"),
    tx("container", "gitlab", "Container name (docker).", "ឈ្មោះ container (docker)។"),
    tx(
      "skip",
      "",
      "Parts to skip, comma separated (for example registry,artifacts).",
      "ផ្នែកដែលត្រូវរំលង ផ្តាច់ដោយក្បៀស (ឧទាហរណ៍ registry,artifacts)។",
    ),
  ],
  [{}, { install: "docker", skip: "registry" }],
  (o) => {
    const i = o.choice("install", BK, "omnibus");
    const skip = lines(o, "skip", "").map((s) => {
      if (!/^[a-z_]+$/.test(s)) invalid("skip names are lowercase words");
      return s;
    });
    const S = skip.length ? ` SKIP=${skip.join(",")}` : "";
    const c = ident(o.str("container", "gitlab") ?? "", "container", 60);
    const cmd = {
      omnibus: [`sudo gitlab-backup create${S}`, "sudo gitlab-ctl backup-etc   # configuration and secrets are NOT in the data backup"],
      docker: [`docker exec -t ${c} gitlab-backup create${S}`, `docker exec -t ${c} gitlab-ctl backup-etc`],
      helm: [
        "kubectl exec -it <toolbox-pod> -- backup-utility" + (skip.length ? ` --skip ${skip.join(",")}` : ""),
        "# save the secrets: kubectl get secret <release>-rails-secret -o yaml > rails-secret.yaml  (store it encrypted)",
      ],
      source: [`sudo -u git -H bundle exec rake gitlab:backup:create RAILS_ENV=production${S}`],
    }[i];
    return [
      "# GitLab backup (writes to the configured backup path, default /var/opt/gitlab/backups). Restores need the SAME GitLab version.",
      ...cmd,
      "",
      "# Always back up gitlab-secrets.json and gitlab.rb (/etc/gitlab): without gitlab-secrets.json encrypted data (CI variables, 2FA) cannot be restored.",
      "# Copy the archive off the machine and test a restore on a spare server.",
    ].join("\n");
  },
  "gitlab-backup.sh",
);

const restore = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្តារ GitLab",
  kind: "guard",
  subj: [
    "restoring a GitLab backup (it replaces the database and repositories)",
    "ការស្តារការបម្រុងទុក GitLab (វាជំនួសមូលដ្ឋានទិន្នន័យ និង repository)",
  ],
  options: [
    se("install", ["omnibus", "docker"], "omnibus", "Installation type.", "ប្រភេទការដំឡើង។"),
    tx(
      "backup",
      "1700000000_2026_01_15_17.5.0",
      "Backup id (the file name without _gitlab_backup.tar).",
      "id ការបម្រុងទុក (ឈ្មោះឯកសារដោយគ្មាន _gitlab_backup.tar)។",
    ),
    tx("container", "gitlab", "Container name (docker).", "ឈ្មោះ container (docker)។"),
    confirmOpt(),
  ],
  samples: [{}, { install: "docker", backup: "1700000000_2026_01_15_17.5.0", confirm: true }],
  related: rl("gitlab-backup-command-generator"),
  refs: ["gitlab-docs"],
  run: (o) => {
    const id = ident(o.str("backup", "") ?? "", "backup", 100);
    if (!/^[0-9]+_[0-9_.A-Za-z-]+$/.test(id)) invalid("backup id looks like 1700000000_2026_01_15_17.5.0");
    const d = o.choice("install", ["omnibus", "docker"] as const, "omnibus");
    const c = ident(o.str("container", "gitlab") ?? "", "container", 60);
    const x = (s: string) => (d === "docker" ? `docker exec -it ${c} ${s}` : `sudo ${s}`);
    return out(
      destructive({
        title: "restore REPLACES the GitLab database and all repositories with the backup content",
        lost: "all data created after the backup was made",
        recover: "only from another backup: take a fresh one first (preview and backup steps)",
        preview: [
          `ls -l /var/opt/gitlab/backups/${id}_gitlab_backup.tar`,
          x("gitlab-rake gitlab:env:info   # version must equal the backup version"),
        ],
        backup: [x("gitlab-backup create"), "# also copy /etc/gitlab/gitlab-secrets.json and gitlab.rb"],
        command: [
          x("gitlab-ctl stop puma"),
          x("gitlab-ctl stop sidekiq"),
          x(`gitlab-backup restore BACKUP=${id}`),
          x("gitlab-ctl reconfigure"),
          x("gitlab-ctl restart"),
          x("gitlab-rake gitlab:check SANITIZE=true"),
        ],
        confirm: o.bool("confirm", false),
      }),
      "gitlab-restore.sh",
    );
  },
});

const GL_RULES: Rule[] = [
  {
    id: "stuck",
    tags: ["gl"],
    test: [/This job is stuck because/i, /no (active )?runners? (online )?(with|matching)/i, /stuck.*(pending|runner)/i],
    title: "Job is pending: no runner can take it",
    why: [
      "No online runner has the tags the job asks for.",
      "The runner is protected and the branch is not, or the runner is locked to another project.",
      "All runners are busy (concurrent limit).",
    ],
    fix: [
      "Compare the job `tags:` with the runner tags (Settings > CI/CD > Runners).",
      "Remove tags the job does not need, or start/register a runner with them.",
      "Check that runners are online and not restricted to protected branches.",
    ],
  },
  {
    id: "yaml",
    tags: ["gl"],
    test: [
      /yaml invalid/i,
      /jobs:[\w-]+ config should/i,
      /chosen stage does not exist/i,
      /config should be a hash/i,
      /unknown keys in `.*`/i,
      /rules:.* invalid/i,
      /needs.*(not found|does not exist)/i,
      /job .* needs .* not exist/i,
    ],
    title: "The pipeline configuration is invalid",
    why: [
      "A typo in a key, a stage that is not listed under stages:, a `needs` entry for a job that is not in the pipeline, or wrong indentation.",
    ],
    fix: [
      "Open the Pipeline editor > Validate (CI Lint) and read the first error.",
      "Check that the job's stage is in the stages list and that every needs: job exists with matching rules.",
      "Run the file through the GitLab CI analyzer of this site.",
    ],
  },
  {
    id: "no-pipeline",
    tags: ["gl"],
    test: [
      /No stages \/ jobs for this pipeline/i,
      /Pipeline will not run for the selected trigger/i,
      /workflow:rules/i,
      /no pipeline.*created/i,
    ],
    title: "No pipeline was created",
    why: ["workflow:rules or every job's rules evaluated to false for this trigger (branch, tag, merge request, schedule)."],
    fix: [
      "Check workflow:rules and each job's rules against $CI_PIPELINE_SOURCE and $CI_COMMIT_BRANCH.",
      "Print them in a test job (`echo $CI_PIPELINE_SOURCE`) on a branch where rules allow it.",
    ],
  },
  {
    id: "dind",
    tags: ["gl"],
    test: [
      /Cannot connect to the Docker daemon/i,
      /docker: command not found/i,
      /Is the docker daemon running/i,
      /tcp:\/\/docker:2375/i,
      /certificate signed by unknown authority.*docker/i,
    ],
    title: "Docker daemon not reachable in the job",
    why: [
      "The job has no Docker-in-Docker service or socket mount.",
      "TLS settings of dind and the client disagree (DOCKER_HOST, DOCKER_TLS_CERTDIR).",
    ],
    fix: [
      'Use image `docker:27` with `services: [docker:27-dind]` and set DOCKER_TLS_CERTDIR: "/certs".',
      "The runner must be privileged for dind (trusted projects only), or use a rootless builder such as Kaniko or Buildah.",
    ],
  },
  {
    id: "registry-denied",
    tags: ["gl"],
    test: [
      /denied: requested access to the resource is denied/i,
      /unauthorized: HTTP Basic: Access denied/i,
      /Error response from daemon: Get .*unauthorized/i,
    ],
    title: "Registry login or permission denied",
    why: [
      "No docker login in the job, or the image path does not match the project path.",
      "The job token is not allowed to push to that registry.",
    ],
    fix: [
      'Log in with predefined variables: `echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"`.',
      "Use the image name `$CI_REGISTRY_IMAGE` (it matches the project path).",
      "For another project's registry use a deploy token with read_registry/write_registry.",
    ],
  },
  {
    id: "job-token",
    tags: ["gl"],
    test: [
      /could not read Username for 'https:\/\/gitlab/i,
      /remote: HTTP Basic: Access denied/i,
      /CI_JOB_TOKEN/i,
      /403.*job token/i,
      /The requested URL returned error: 403/i,
    ],
    title: "The job token cannot access that project",
    why: ["CI_JOB_TOKEN only reaches projects in its allowlist (Settings > CI/CD > Job token permissions)."],
    fix: [
      "Add the calling project to the target project's job token allowlist.",
      "Clone with `https://gitlab-ci-token:$CI_JOB_TOKEN@host/...` only inside the job; never print or store it.",
    ],
  },
  {
    id: "timeout",
    tags: ["gl"],
    test: [/execution took longer than/i, /Job's log exceeded limit/i, /ERROR: Job failed: (execution took|timeout)/i],
    title: "The job hit a time or log limit",
    why: ["A hung process, a wait for input, or a very slow step.", "Verbose output (a debug trace) exceeded the log size."],
    fix: [
      "Find the last output line: that step hangs.",
      "Raise `timeout:` on the job only if the work is legitimately long.",
      "Reduce log volume; never enable CI_DEBUG_TRACE in shared pipelines (it prints secret variables).",
    ],
  },
  {
    id: "artifact-cache",
    tags: ["gl"],
    test: [
      /Uploading artifacts .*(failed|too large)/i,
      /WARNING: .* no matching files/i,
      /Failed to extract cache/i,
      /Artifacts? .*(too large|exceeded)/i,
      /ERROR: Uploading artifacts/i,
    ],
    title: "Artifact or cache problem",
    why: [
      "The path does not exist (relative to the project directory) or is excluded by .gitignore with `untracked`.",
      "The artifact exceeds the size limit; the cache key changed.",
    ],
    fix: [
      "Check the path relative to $CI_PROJECT_DIR and print it with `ls` before the job ends.",
      "Reduce the size or raise the instance limit; use `expire_in`.",
      "Caches are best effort: use artifacts for data later jobs need.",
    ],
  },
  {
    id: "exit1",
    tags: ["gl"],
    test: [/ERROR: Job failed: exit code \d+/i, /Cleaning up project directory/i, /command terminated with exit code/i],
    title: "A script command returned a non-zero exit code",
    why: ["The failing command is the last one printed above the `ERROR: Job failed` line."],
    fix: [
      "Read the lines before the error, not the error line itself.",
      'Reproduce locally in the same image: `docker run --rm -it -v "$PWD":/w -w /w <image> sh`.',
    ],
  },
];
const troubleshoot = tool({
  kh: "កម្មវិធីដោះស្រាយបញ្ហា pipeline របស់ GitLab",
  kind: "analyze",
  subj: [
    "a GitLab pipeline error or job log (pending jobs, invalid YAML, Docker, registry, tokens, limits)",
    "កំហុស pipeline ឬ log job របស់ GitLab (job រង់ចាំ YAML មិនត្រឹមត្រូវ Docker registry តូខឹន និងដែនកំណត់)",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste the job log or the pipeline error message.", "បិទភ្ជាប់ log job ឬសារកំហុស pipeline។"),
    tx("host", "gitlab.com", "GitLab host.", "host GitLab។"),
  ],
  samples: [
    { input: "This job is stuck because the project doesn't have any runners online assigned to it. Go to project CI settings" },
    {
      input:
        "$ docker build -t $CI_REGISTRY_IMAGE .\nCannot connect to the Docker daemon at tcp://docker:2375. Is the docker daemon running?\nERROR: Job failed: exit code 1",
    },
  ],
  related: ["gitlab-ci-cd-pipeline-analyzer", "gitlab-ci-cd-generator", "git-error-analyzer"],
  refs: ["gitlab-ci", "gitlab-docs"],
  run: (o, text) => {
    if (!text.trim()) invalid("paste the log first");
    const m = diagnose(text, GL_RULES);
    return out(
      renderDiagnosis("GitLab pipeline troubleshooting", m, [], {
        remote: "origin",
        branch: "main",
        host: ident(o.str("host", "gitlab.com") ?? "", "host", 100),
        path: ".",
        os: "linux",
      }),
      "gitlab-pipeline-diagnosis.txt",
    );
  },
});

export const gitlabMoreTools: Record<string, GitTool> = {
  "gitlab-ci-cd-child-pipeline-generator": child,
  "gitlab-ci-cd-multi-project-pipeline-generator": multi,
  "gitlab-ci-cd-include-configuration-generator": include,
  "gitlab-runner-configuration-generator": runnerCfg,
  "gitlab-runner-registration-command-generator": reg,
  "gitlab-docker-runner-configuration-generator": dockerRunner,
  "gitlab-shell-runner-configuration-generator": shellRunner,
  "gitlab-protected-branch-generator": protBranch,
  "gitlab-protected-tag-generator": protTag,
  "gitlab-merge-request-template-generator": mrTemplate,
  "gitlab-merge-request-approval-rule-generator": approval,
  "gitlab-codeowners-generator": codeowners,
  "gitlab-webhook-configuration-generator": webhook,
  "gitlab-repository-migration-planner": migration,
  "gitlab-backup-command-generator": bk,
  "gitlab-restore-command-generator": restore,
  "gitlab-pipeline-troubleshooting-tool": troubleshoot,
};
void ta;
