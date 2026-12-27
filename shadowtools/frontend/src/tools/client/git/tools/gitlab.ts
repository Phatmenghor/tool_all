/* GitLab Tools (agent D), part 1: repository settings, URL, CLI and API generators, the pipeline analyzer and formatter, and CI/CD fragments.
 * Text only: API calls read the token from $GITLAB_TOKEN and nothing is sent anywhere. */
import { GL_REFS, apiCall, hostOpt, projectOpt, readHost, readProject, shellOf, shellOpt, tokenNote } from "../core/d-gl";
import { ident, items, maskSecrets, oneLine, rel, textLines, yml } from "../core/d-kit";
import { bo, inp, invalid, nu, out, refName, se, ta, tool, tx, type GitTool } from "../core/c-kit";
import { parseGitUrl } from "../core/git-url";
import { parseYaml, documentValue } from "../../yaml/core";
import { inspectGitlab } from "../../yaml/tools/platform/ci";
import { gitlabMoreTools } from "./gitlab-more";
import { Document, isMap, isScalar, isPair } from "yaml";
import { parseCron } from "../../cron/core/cron-parse";

export const GL_SLUGS = [
  "gitlab-repository-configuration-generator",
  "gitlab-repository-url-parser",
  "gitlab-cli-command-generator",
  "gitlab-api-request-generator",
  "gitlab-ci-cd-pipeline-analyzer",
  "gitlab-ci-cd-yaml-formatter",
  "gitlab-ci-cd-job-generator",
  "gitlab-ci-cd-stage-generator",
  "gitlab-ci-cd-rules-generator",
  "gitlab-ci-cd-workflow-rules-generator",
  "gitlab-ci-cd-variable-configuration-generator",
  "gitlab-ci-cd-cache-configuration-generator",
  "gitlab-ci-cd-artifact-configuration-generator",
  "gitlab-ci-cd-environment-generator",
  "gitlab-ci-cd-manual-approval-generator",
  "gitlab-ci-cd-scheduled-pipeline-generator",
  "gitlab-ci-cd-child-pipeline-generator",
  "gitlab-ci-cd-multi-project-pipeline-generator",
  "gitlab-ci-cd-include-configuration-generator",
  "gitlab-runner-configuration-generator",
  "gitlab-runner-registration-command-generator",
  "gitlab-docker-runner-configuration-generator",
  "gitlab-shell-runner-configuration-generator",
  "gitlab-protected-branch-generator",
  "gitlab-protected-tag-generator",
  "gitlab-merge-request-template-generator",
  "gitlab-merge-request-approval-rule-generator",
  "gitlab-codeowners-generator",
  "gitlab-webhook-configuration-generator",
  "gitlab-repository-migration-planner",
  "gitlab-backup-command-generator",
  "gitlab-restore-command-generator",
  "gitlab-pipeline-troubleshooting-tool",
];
const R = (self: string, n = 3) => rel(self, GL_SLUGS, n).concat(["gitlab-ci-cd-generator"]);
const E_GEN: [string, string] = [
  "Generated text only; nothing is sent to GitLab. Check key names against the GitLab version you run.",
  "បង្កើតតែអត្ថបទ គ្មានអ្វីត្រូវបានផ្ញើទៅ GitLab ទេ។ ពិនិត្យឈ្មោះ key ជាមួយជំនាន់ GitLab ដែលអ្នកប្រើ។",
];

const repoConfig = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ repository GitLab",
  kind: "gen",
  subj: [
    "GitLab project settings (merge method, squash, pipelines must succeed) as an API call plus the matching UI path",
    "ការកំណត់គម្រោង GitLab (វិធី merge, squash, pipeline ត្រូវជោគជ័យ) ជាការហៅ API និងផ្លូវ UI ដែលត្រូវគ្នា",
  ],
  extra: E_GEN,
  options: [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    tx("defaultBranch", "main", "Default branch.", "branch លំនាំដើម។"),
    se(
      "mergeMethod",
      ["merge", "rebase_merge", "ff"],
      "merge",
      "Merge method: merge commit, merge commit with semi-linear history, or fast-forward only.",
      "វិធី merge៖ merge commit, merge commit ប្រវត្តិពាក់កណ្តាលលីនេអ៊ែរ ឬ fast-forward តែប៉ុណ្ណោះ។",
    ),
    se(
      "squash",
      ["default_off", "default_on", "always", "never"],
      "default_off",
      "Squash option for merge requests.",
      "ជម្រើស squash សម្រាប់ merge request។",
    ),
    bo("pipelineMustSucceed", true, "Merge only when the pipeline succeeds.", "merge តែនៅពេល pipeline ជោគជ័យ។"),
    bo("threadsResolved", true, "All discussion threads must be resolved before merging.", "ត្រូវដោះស្រាយការពិភាក្សាទាំងអស់មុន merge។"),
    bo("removeSource", true, "Delete the source branch after merge by default.", "លុប branch ប្រភពបន្ទាប់ពី merge តាមលំនាំដើម។"),
  ],
  samples: [
    { project: "acme/web" },
    {
      host: "https://git.acme.test",
      project: "acme/platform/api",
      shell: "powershell",
      mergeMethod: "ff",
      squash: "always",
      pipelineMustSucceed: false,
    },
  ],
  related: R("gitlab-repository-configuration-generator"),
  refs: GL_REFS,
  run: (o) => {
    const h = readHost(o),
      p = readProject(o),
      sh = shellOf(o);
    const f: [string, string][] = [
      ["default_branch", refName(o.str("defaultBranch", "main") ?? "main")],
      ["merge_method", o.choice("mergeMethod", ["merge", "rebase_merge", "ff"] as const, "merge")],
      ["squash_option", o.choice("squash", ["default_off", "default_on", "always", "never"] as const, "default_off")],
      ["only_allow_merge_if_pipeline_succeeds", String(o.bool("pipelineMustSucceed", true))],
      ["only_allow_merge_if_all_discussions_are_resolved", String(o.bool("threadsResolved", true))],
      ["remove_source_branch_after_merge", String(o.bool("removeSource", true))],
    ];
    return out(
      [
        tokenNote(sh),
        "",
        apiCall(sh, "PUT", `${h}/api/v4/projects/${p.enc}`, f),
        "",
        "# Same settings in the UI: Settings > General > Merge requests, and Settings > Repository > Branch defaults.",
      ].join("\n"),
      "gitlab-project-settings.txt",
    );
  },
});

const urlParser = tool({
  kh: "កម្មវិធីបកស្រាយ URL repository GitLab",
  kind: "analyze",
  subj: [
    "GitLab repository URLs (HTTPS, SSH, scp-like) into group, subgroups, project and API path",
    "URL repository GitLab (HTTPS, SSH, scp-like) ទៅជា group, subgroup, project និងផ្លូវ API",
  ],
  input: true,
  sensitive: true,
  options: [inp("One repository URL per line.", "URL repository មួយក្នុងមួយបន្ទាត់។")],
  samples: [
    { input: "git@gitlab.com:acme/platform/api.git\nhttps://gitlab.com/acme/web.git" },
    { input: "ssh://git@git.acme.test:2222/team/sub/tool.git\nhttps://oauth2:glpat-abcdefghij1234567890@gitlab.com/acme/web.git" },
  ],
  related: R("gitlab-repository-url-parser").concat(["git-repository-url-converter"]),
  refs: GL_REFS,
  run: (_o, text) => {
    const L: string[] = [];
    for (const line of textLines(text).filter((l) => l.trim())) {
      const u = parseGitUrl(line.trim());
      const parts = u.path
        .replace(/^\/+/, "")
        .replace(/\.git$/, "")
        .split("/");
      const project = parts.pop() ?? "";
      L.push(
        `URL:        ${maskSecrets(line.trim())}`,
        `Host:       ${u.host}${u.port ? `:${u.port}` : ""}`,
        `Group:      ${parts[0] ?? "(none)"}`,
        `Subgroups:  ${parts.slice(1).join("/") || "(none)"}`,
        `Project:    ${project}`,
        `Full path:  ${[...parts, project].join("/")}`,
        `API id:     ${[...parts, project].join("%2F")}   (GET /api/v4/projects/<id>)`,
      );
      if (u.user && (u.password || /^(oauth2|gitlab-ci-token)$/.test(u.user)))
        L.push(
          "WARNING:    this URL carries credentials; remove them and use a credential helper or SSH. Rotate the token if it was ever stored or shared.",
        );
      L.push("");
    }
    if (!L.length) invalid("enter at least one URL");
    return out(L.join("\n"), "gitlab-urls.txt");
  },
});

const CLI_ACTIONS = [
  "mr-create",
  "mr-list",
  "mr-merge",
  "mr-checkout",
  "ci-status",
  "ci-view",
  "pipeline-run",
  "issue-create",
  "repo-clone",
  "release-create",
] as const;
const cli = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា glab របស់ GitLab",
  kind: "cmd",
  subj: [
    "glab (GitLab CLI) commands for merge requests, pipelines, issues and releases",
    "ពាក្យបញ្ជា glab (GitLab CLI) សម្រាប់ merge request, pipeline, issue និង release",
  ],
  options: [
    se("action", CLI_ACTIONS, "mr-create", "What to do.", "អ្វីដែលត្រូវធ្វើ។"),
    tx("title", "Add retry logic", "Title for merge requests, issues and releases.", "ចំណងជើងសម្រាប់ merge request, issue និង release។"),
    tx("branch", "main", "Target branch, or branch for pipelines.", "branch គោលដៅ ឬ branch សម្រាប់ pipeline។"),
    tx("id", "12", "Merge request number or tag name.", "លេខ merge request ឬឈ្មោះ tag។"),
    tx("project", "group/project", "Project path for repo-clone.", "ផ្លូវគម្រោងសម្រាប់ repo-clone។"),
  ],
  samples: [{ action: "mr-create" }, { action: "release-create", id: "v1.2.0", title: "Release 1.2.0" }],
  related: R("gitlab-cli-command-generator"),
  refs: GL_REFS,
  run: (o) => {
    const a = o.choice("action", CLI_ACTIONS, "mr-create");
    const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
    const title = oneLine(o.str("title", "") ?? "", "title", 150);
    const br = refName(o.str("branch", "main") ?? "main");
    const id = oneLine(o.str("id", "") ?? "", "id", 60);
    if (id && !/^[A-Za-z0-9._-]+$/.test(id)) invalid("id may only contain letters, digits, . _ -");
    const proj = readProject(o).raw;
    const M: Record<string, string> = {
      "mr-create": `glab mr create --title ${q(title)} --target-branch ${br} --remove-source-branch --fill`,
      "mr-list": "glab mr list --state opened",
      "mr-merge": `glab mr merge ${id} --squash --remove-source-branch   # review the MR and pipeline first`,
      "mr-checkout": `glab mr checkout ${id}`,
      "ci-status": `glab ci status --branch ${br}`,
      "ci-view": `glab ci view ${br}`,
      "pipeline-run": `glab ci run --branch ${br}`,
      "issue-create": `glab issue create --title ${q(title)}`,
      "repo-clone": `glab repo clone ${proj}`,
      "release-create": `glab release create ${id} --name ${q(title)} --notes ${q(`Release ${id}`)}`,
    };
    return out(
      [
        "# Install and sign in once: glab auth login   (stores the token in your OS credential store; do not paste tokens into commands)",
        M[a],
      ].join("\n"),
      "glab.sh",
    );
  },
});

const API_ACTIONS = [
  "get-project",
  "list-pipelines",
  "create-pipeline",
  "list-merge-requests",
  "create-merge-request",
  "create-branch",
  "list-protected-branches",
  "create-release",
] as const;
const apiGen = tool({
  kh: "កម្មវិធីបង្កើតសំណើ API របស់ GitLab",
  kind: "gen",
  subj: ["GitLab REST API v4 requests with the token read from an environment variable", "សំណើ GitLab REST API v4 ដោយអានតូខឹនពីអថេរបរិស្ថាន"],
  extra: E_GEN,
  options: [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    se("action", API_ACTIONS, "list-pipelines", "API operation.", "ប្រតិបត្តិការ API។"),
    tx("branch", "main", "Branch or ref.", "branch ឬ ref។"),
    tx("title", "My change", "Merge request title or release name.", "ចំណងជើង merge request ឬឈ្មោះ release។"),
    tx(
      "source",
      "feature/x",
      "Source branch for a merge request, or the ref a new branch starts from.",
      "branch ប្រភពសម្រាប់ merge request ឬ ref ដែល branch ថ្មីចាប់ផ្តើម។",
    ),
  ],
  samples: [
    { action: "list-pipelines" },
    { action: "create-merge-request", source: "feature/login", title: "Add login", shell: "powershell", project: "acme/web" },
  ],
  related: R("gitlab-api-request-generator"),
  refs: GL_REFS,
  run: (o) => {
    const h = readHost(o),
      p = readProject(o),
      sh = shellOf(o);
    const a = o.choice("action", API_ACTIONS, "list-pipelines");
    const base = `${h}/api/v4/projects/${p.enc}`;
    const br = refName(o.str("branch", "main") ?? "main");
    const src = refName(o.str("source", "feature/x") ?? "feature/x", "source");
    const title = oneLine(o.str("title", "") ?? "", "title", 150);
    const enc = (s: string) => encodeURIComponent(s);
    const calls: Record<string, string> = {
      "get-project": apiCall(sh, "GET", base),
      "list-pipelines": apiCall(sh, "GET", `${base}/pipelines?ref=${enc(br)}&per_page=20`),
      "create-pipeline": apiCall(sh, "POST", `${base}/pipeline`, [["ref", br]]),
      "list-merge-requests": apiCall(sh, "GET", `${base}/merge_requests?state=opened`),
      "create-merge-request": apiCall(sh, "POST", `${base}/merge_requests`, [
        ["source_branch", src],
        ["target_branch", br],
        ["title", title],
        ["remove_source_branch", "true"],
      ]),
      "create-branch": apiCall(sh, "POST", `${base}/repository/branches`, [
        ["branch", src],
        ["ref", br],
      ]),
      "list-protected-branches": apiCall(sh, "GET", `${base}/protected_branches`),
      "create-release": apiCall(sh, "POST", `${base}/releases`, [
        ["tag_name", br],
        ["name", title],
      ]),
    };
    return out([tokenNote(sh), "", calls[a]].join("\n"), "gitlab-api.txt");
  },
});

// ------------------------------------------------------------------------------------------------- analyzer and formatter
interface Finding {
  level: "error" | "warning" | "info";
  msg: string;
}
export function analyzePipeline(text: string): { summary: string[]; findings: Finding[] } {
  const docs = parseYaml(text);
  const raw = documentValue(docs[0]);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) invalid("the file must be a YAML mapping");
  const v = raw as Record<string, unknown>;
  const reserved = new Set([
    "stages",
    "variables",
    "default",
    "workflow",
    "include",
    "image",
    "services",
    "cache",
    "before_script",
    "after_script",
    "spec",
  ]);
  const jobs = Object.entries(v).filter(
    ([k, x]) => !reserved.has(k) && !k.startsWith(".") && x && typeof x === "object" && !Array.isArray(x),
  ) as [string, Record<string, unknown>][];
  const stages = Array.isArray(v.stages) ? (v.stages as string[]) : ["build", "test", "deploy"];
  const f: Finding[] = inspectGitlab(v).map((x) => ({
    level: (x as { severity?: string }).severity === "error" ? "error" : "warning",
    msg: `${(x as { path: string }).path}: ${(x as { message: string }).message}`,
  }));
  const summary = [`Stages: ${stages.join(" > ")}`, `Jobs: ${jobs.length}`];
  for (const s of stages)
    summary.push(
      `  ${s}: ${
        jobs
          .filter(([, j]) => (j.stage ?? "test") === s)
          .map(([k]) => k)
          .join(", ") || "(no jobs)"
      }`,
    );
  const inc = v.include;
  if (inc) summary.push(`Includes: ${Array.isArray(inc) ? inc.length : 1}`);
  for (const [k, j] of jobs) {
    if (j.only || j.except) f.push({ level: "warning", msg: `${k}: only/except are deprecated; use rules.` });
    if (!j.rules && !j.only && !j.except && !j.trigger && !v.workflow)
      f.push({ level: "info", msg: `${k}: no rules: the job runs on every pipeline.` });
    const img = (j.image ?? v.image ?? (v.default as Record<string, unknown> | undefined)?.image) as unknown;
    const iname = typeof img === "string" ? img : typeof img === "object" && img ? String((img as { name?: string }).name ?? "") : "";
    if (iname && (!/[:@]/.test(iname) || /:latest$/.test(iname)))
      f.push({ level: "warning", msg: `${k}: image "${iname}" is not pinned to a version or digest.` });
    if (j.allow_failure === true) f.push({ level: "info", msg: `${k}: allow_failure: true hides failures of this job.` });
    if (j.when === "manual" && j.allow_failure === undefined)
      f.push({
        level: "info",
        msg: `${k}: a manual job without allow_failure: false does not block the pipeline (allow_failure defaults to true).`,
      });
    const scripts = JSON.stringify(j.script ?? "");
    if (/curl[^"]*\|\s*(ba)?sh/.test(scripts)) f.push({ level: "warning", msg: `${k}: pipes a download into a shell.` });
    if (/sslVerify|GIT_SSL_NO_VERIFY|--insecure|\s-k\s/.test(scripts))
      f.push({ level: "warning", msg: `${k}: TLS verification is disabled in a script.` });
    if (j.dependencies && j.needs)
      f.push({ level: "info", msg: `${k}: needs and dependencies together: needs already limits artifact download.` });
  }
  if (!v.cache && !jobs.some(([, j]) => j.cache))
    f.push({ level: "info", msg: "No cache configured: dependency downloads repeat in every job." });
  if (!v.workflow)
    f.push({ level: "info", msg: "No workflow:rules: branch and merge request pipelines can run twice for the same commit." });
  const flat = text.split("\n");
  flat.forEach((l, i) => {
    if (/(password|token|secret|api[_-]?key)\s*:\s*['"]?[A-Za-z0-9/+_=.-]{12,}/i.test(l) && !/\$\{?[A-Z_]+/.test(l))
      f.push({
        level: "error",
        msg: `line ${i + 1}: a literal secret value is in the file (${maskSecrets(l.trim()).slice(0, 60)}). Move it to a masked CI/CD variable and rotate it.`,
      });
  });
  return { summary, findings: f };
}

const analyzer = tool({
  kh: "កម្មវិធីវិភាគ pipeline GitLab CI/CD",
  kind: "analyze",
  subj: [
    "a pasted .gitlab-ci.yml (stages, jobs, rules, images, caches, literal secrets)",
    ".gitlab-ci.yml ដែលបានបិទភ្ជាប់ (stage, job, rules, image, cache, សម្ងាត់ដែលសរសេរត្រង់)",
  ],
  extra: [
    "Static check of the YAML text only. Use the CI Lint of your GitLab (Pipeline editor) for the authoritative result, especially with include and templates.",
    "ការពិនិត្យអត្ថបទ YAML ប៉ុណ្ណោះ។ ប្រើ CI Lint របស់ GitLab សម្រាប់លទ្ធផលផ្លូវការ ជាពិសេសជាមួយ include និង template។",
  ],
  input: true,
  sensitive: true,
  options: [inp("Paste .gitlab-ci.yml.", "បិទភ្ជាប់ .gitlab-ci.yml។")],
  samples: [
    {
      input:
        "stages: [build, test]\nbuild:\n  stage: build\n  image: node:latest\n  script: [npm ci, npm run build]\n  only: [main]\ntest:\n  stage: test\n  script: [npm test]\n",
    },
    {
      input:
        'stages: [deploy]\nworkflow:\n  rules:\n    - if: $CI_COMMIT_BRANCH == "main"\ndeploy:\n  stage: deploy\n  image: alpine:3.20\n  script: [./deploy.sh]\n  when: manual\n  environment: production\n',
    },
  ],
  related: R("gitlab-ci-cd-pipeline-analyzer").concat(["gitlab-ci-cd-validator"]),
  refs: GL_REFS,
  run: (_o, text) => {
    if (!text.trim()) invalid("paste the pipeline file first");
    const r = analyzePipeline(text);
    const c = (l: string) => r.findings.filter((x) => x.level === l).length;
    return out(
      [
        `Pipeline analysis: ${c("error")} error(s), ${c("warning")} warning(s), ${c("info")} note(s)`,
        "",
        ...r.summary,
        "",
        ...(r.findings.length ? r.findings.map((x) => `[${x.level}] ${x.msg}`) : ["No findings."]),
      ].join("\n"),
      "pipeline-analysis.txt",
    );
  },
});

const ORDER = [
  "spec",
  "include",
  "stages",
  "workflow",
  "variables",
  "default",
  "image",
  "services",
  "cache",
  "before_script",
  "after_script",
];
export function formatCi(text: string, sortTop: boolean): string {
  const [doc] = parseYaml(text) as Document[];
  if (sortTop && isMap(doc.contents)) {
    const rank = (p: unknown) => {
      const k = isPair(p) && isScalar(p.key) ? String(p.key.value) : "";
      const i = ORDER.indexOf(k);
      return i >= 0 ? i : k.startsWith(".") ? ORDER.length : ORDER.length + 1;
    };
    doc.contents.items = [...doc.contents.items].sort((a, b) => rank(a) - rank(b));
  }
  return doc.toString({ indent: 2, lineWidth: 0 });
}
const formatter = tool({
  kh: "កម្មវិធីរៀបចំទម្រង់ YAML របស់ GitLab CI/CD",
  kind: "gen",
  subj: [
    "a .gitlab-ci.yml with consistent indentation and an optional canonical top-level key order",
    ".gitlab-ci.yml ជាមួយការចូលបន្ទាត់ស្មើគ្នា និងលំដាប់ key កម្រិតកំពូលតាមបែបបទជាជម្រើស",
  ],
  extra: [
    "Comments are kept; anchors and merge keys are kept as written. The result is not validated against the GitLab schema.",
    "មតិយោបល់ត្រូវបានរក្សា anchor និង merge key ត្រូវបានរក្សាដូចដែលសរសេរ។ លទ្ធផលមិនត្រូវបានផ្ទៀងផ្ទាត់ជាមួយ schema GitLab ទេ។",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste .gitlab-ci.yml.", "បិទភ្ជាប់ .gitlab-ci.yml។"),
    bo(
      "sort",
      true,
      "Order top-level keys: include, stages, workflow, variables, default, templates, then jobs.",
      "តម្រៀប key កម្រិតកំពូល៖ include, stages, workflow, variables, default, template រួច job។",
    ),
  ],
  samples: [
    { input: "test:\n    script:   [npm test]\nstages: [test]\nvariables:\n      CI_DEBUG_TRACE: 'false'\n", sort: true },
    { input: "# keep me\nbuild:\n  script:\n  - make\n", sort: false },
  ],
  related: R("gitlab-ci-cd-yaml-formatter").concat(["yaml-formatter"]),
  refs: GL_REFS,
  run: (o, text) => {
    if (!text.trim()) invalid("paste the pipeline file first");
    return out(formatCi(text, o.bool("sort", true)), ".gitlab-ci.yml", {}, "application/yaml");
  },
});

// ------------------------------------------------------------------------------------------------- CI fragments
const frag = (
  self: string,
  kh: string,
  en: string,
  khs: string,
  options: GitTool["options"],
  samples: GitTool["samples"],
  run: (o: Parameters<GitTool["run"]>[0]) => string,
  file = ".gitlab-ci.yml",
): GitTool =>
  tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    extra: E_GEN,
    options,
    samples,
    related: R(self),
    refs: GL_REFS,
    run: (o) => out(run(o), file, {}, "application/yaml"),
  });

const lines = (o: Parameters<GitTool["run"]>[0], name: string, def: string): string[] =>
  items((o.str(name, def) ?? "").replace(/;/g, "\n"));

const job = frag(
  "gitlab-ci-cd-job-generator",
  "កម្មវិធីបង្កើត job របស់ GitLab CI/CD",
  "a GitLab CI job with image, script, rules, tags, artifacts and needs",
  "job GitLab CI ជាមួយ image, script, rules, tags, artifacts និង needs",
  [
    tx("name", "build", "Job name.", "ឈ្មោះ job។"),
    tx("stage", "build", "Stage name.", "ឈ្មោះ stage។"),
    tx("image", "node:22", "Docker image (pin a version).", "Docker image (កំណត់ជំនាន់)។"),
    tx("script", "npm ci; npm run build", "Script lines separated by semicolons.", "បន្ទាត់ script ផ្តាច់ដោយ semicolon។"),
    tx("tags", "", "Runner tags, comma separated.", "tag របស់ runner ផ្តាច់ដោយក្បៀស។"),
    tx("artifacts", "dist/", "Artifact paths, comma separated.", "ផ្លូវ artifact ផ្តាច់ដោយក្បៀស។"),
    tx("needs", "", "Jobs this job needs, comma separated.", "job ដែល job នេះត្រូវការ ផ្តាច់ដោយក្បៀស។"),
    tx("branch", "main", "Run only on this branch (empty: every pipeline).", "រត់តែលើ branch នេះ (ទទេ៖ គ្រប់ pipeline)។"),
  ],
  [
    { name: "build" },
    {
      name: "unit-tests",
      stage: "test",
      image: "python:3.12",
      script: "pip install -r requirements.txt; pytest",
      artifacts: "",
      needs: "build",
      tags: "docker",
    },
  ],
  (o) => {
    const name = ident(o.str("name", "build") ?? "", "name", 60);
    const j: Record<string, unknown> = {
      stage: ident(o.str("stage", "build") ?? "", "stage", 40),
      image: ident(o.str("image", "") ?? "", "image", 120),
      script: lines(o, "script", ""),
    };
    if (!(j.script as string[]).length) invalid("give at least one script line");
    const tags = lines(o, "tags", ""),
      art = lines(o, "artifacts", ""),
      needs = lines(o, "needs", "");
    if (tags.length) j.tags = tags.map((t) => ident(t, "tag", 40));
    if (needs.length) j.needs = needs.map((t) => ident(t, "need", 60));
    if (art.length) j.artifacts = { paths: art, expire_in: "1 week" };
    const br = (o.str("branch", "main") ?? "").trim();
    if (br) j.rules = [{ if: `$CI_COMMIT_BRANCH == "${refName(br)}"` }];
    return yml({ [name]: j });
  },
);

const stagesGen = frag(
  "gitlab-ci-cd-stage-generator",
  "កម្មវិធីបង្កើត stage របស់ GitLab CI/CD",
  "a stages list with one starter job per stage and notes on .pre and .post",
  "បញ្ជី stage ជាមួយ job ចាប់ផ្តើមមួយក្នុងមួយ stage និងកំណត់ចំណាំអំពី .pre និង .post",
  [
    tx("stages", "build,test,deploy", "Stage names in order, comma separated.", "ឈ្មោះ stage តាមលំដាប់ ផ្តាច់ដោយក្បៀស។"),
    tx("image", "alpine:3.20", "Image of the starter jobs.", "image របស់ job ចាប់ផ្តើម។"),
  ],
  [{}, { stages: "lint,build,test,package,release", image: "node:22" }],
  (o) => {
    const st = lines(o, "stages", "build,test,deploy").map((s) => ident(s, "stage", 40));
    if (!st.length || st.length > 12) invalid("give 1 to 12 stages");
    const doc: Record<string, unknown> = { stages: st };
    for (const s of st)
      doc[`${s}-job`] = { stage: s, image: ident(o.str("image", "alpine:3.20") ?? "", "image", 120), script: [`echo "${s} stage"`] };
    return `# Stages run in order; jobs of one stage run in parallel. Use needs: for a DAG. .pre runs before the first stage, .post after the last.\n${yml(doc)}`;
  },
);

const RULE_PRESETS = [
  "branch-and-mr",
  "default-branch-only",
  "tags-only",
  "manual-on-default",
  "schedule-only",
  "changes-paths",
  "no-duplicates",
] as const;
export function rulesFor(preset: (typeof RULE_PRESETS)[number], branch: string, paths: string[]): unknown[] {
  switch (preset) {
    case "branch-and-mr":
      return [{ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' }, { if: `$CI_COMMIT_BRANCH == "${branch}"` }];
    case "default-branch-only":
      return [{ if: "$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH" }];
    case "tags-only":
      return [{ if: "$CI_COMMIT_TAG =~ /^v\\d+\\.\\d+\\.\\d+/" }];
    case "manual-on-default":
      return [{ if: "$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH", when: "manual" }];
    case "schedule-only":
      return [{ if: '$CI_PIPELINE_SOURCE == "schedule"' }];
    case "changes-paths":
      return [
        { if: '$CI_PIPELINE_SOURCE == "merge_request_event"', changes: paths },
        { if: `$CI_COMMIT_BRANCH == "${branch}"`, changes: paths },
      ];
    default:
      return [{ if: "$CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS", when: "never" }, { if: "$CI_COMMIT_BRANCH" }];
  }
}
const rulesGen = frag(
  "gitlab-ci-cd-rules-generator",
  "កម្មវិធីបង្កើត rules របស់ GitLab CI/CD",
  "a job rules block from a preset (merge requests, default branch, tags, manual, schedule, changed paths)",
  "block rules របស់ job ពី preset (merge request, default branch, tag, manual, schedule, path ដែលបានផ្លាស់ប្តូរ)",
  [
    se("preset", RULE_PRESETS, "branch-and-mr", "Rule preset.", "preset rule។"),
    tx("branch", "main", "Branch name for presets that need one.", "ឈ្មោះ branch សម្រាប់ preset ដែលត្រូវការ។"),
    tx("paths", "src/**/*, package.json", "Paths for changes-paths, comma separated.", "ផ្លូវសម្រាប់ changes-paths ផ្តាច់ដោយក្បៀស។"),
  ],
  [{ preset: "branch-and-mr" }, { preset: "changes-paths", paths: "docs/**/*, mkdocs.yml" }],
  (o) => {
    const paths = lines(o, "paths", "src/**/*").map((p) => oneLine(p, "path", 100));
    return yml({
      "my-job": {
        script: ["echo job"],
        rules: rulesFor(o.choice("preset", RULE_PRESETS, "branch-and-mr"), refName(o.str("branch", "main") ?? "main"), paths),
      },
    });
  },
);

const wfRules = frag(
  "gitlab-ci-cd-workflow-rules-generator",
  "កម្មវិធីបង្កើត workflow:rules របស់ GitLab CI/CD",
  "workflow:rules that avoid duplicate branch and merge request pipelines",
  "workflow:rules ដែលជៀសវាង pipeline ស្ទួនរវាង branch និង merge request",
  [
    bo("tags", true, "Allow pipelines for tags.", "អនុញ្ញាត pipeline សម្រាប់ tag។"),
    bo("schedule", true, "Allow scheduled pipelines.", "អនុញ្ញាត pipeline តាមកាលវិភាគ។"),
    tx("name", "$CI_COMMIT_REF_NAME: $CI_COMMIT_TITLE", "Pipeline name template (workflow:name).", "គំរូឈ្មោះ pipeline (workflow:name)។"),
  ],
  [{}, { tags: false, schedule: false, name: "Pipeline for $CI_COMMIT_BRANCH" }],
  (o) => {
    const rules: unknown[] = [
      { if: '$CI_PIPELINE_SOURCE == "merge_request_event"' },
      { if: "$CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS", when: "never" },
      { if: "$CI_COMMIT_BRANCH" },
    ];
    if (o.bool("tags", true)) rules.push({ if: "$CI_COMMIT_TAG" });
    if (o.bool("schedule", true)) rules.push({ if: '$CI_PIPELINE_SOURCE == "schedule"' });
    return `# A push to a branch with an open merge request runs the merge request pipeline only.\n${yml({ workflow: { name: oneLine(o.str("name", "") ?? "", "name", 120), rules } })}`;
  },
);

const looksSecret = (v: string) =>
  /^(ghp_|glpat-|xox|AKIA|sk_live|eyJ)|BEGIN [A-Z ]*PRIVATE KEY/.test(v) ||
  (v.length >= 24 && /^[A-Za-z0-9/+_=-]+$/.test(v) && /\d/.test(v) && /[A-Za-z]/.test(v));
const variables = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់អថេរ GitLab CI/CD",
  kind: "scan",
  subj: [
    "a variables block (with descriptions and expand rules) from NAME=value lines",
    "block variables (ជាមួយការពិពណ៌នា និងច្បាប់ expand) ពីបន្ទាត់ NAME=value",
  ],
  input: true,
  sensitive: true,
  options: [
    inp(
      "One NAME=value[|description] per line. Do not paste secrets: values that look like secrets are refused.",
      "NAME=value[|description] មួយក្នុងមួយបន្ទាត់។ កុំបិទភ្ជាប់សម្ងាត់៖ តម្លៃដែលមើលទៅដូចសម្ងាត់ត្រូវបានបដិសេធ។",
    ),
    bo(
      "global",
      true,
      "Emit a top-level variables: block (otherwise a job-level block).",
      "បង្កើត variables: កម្រិតកំពូល (បើមិនដូច្នេះ កម្រិត job)។",
    ),
  ],
  samples: [
    { input: "NODE_ENV=production|Runtime mode\nAPP_PORT=8080\nGIT_DEPTH=20" },
    { input: "DEPLOY_TARGET=staging|Where to deploy\nSKIP_TESTS=false", global: false },
  ],
  related: R("gitlab-ci-cd-variable-configuration-generator"),
  refs: GL_REFS,
  run: (o, text) => {
    const v: Record<string, unknown> = {};
    for (const l of textLines(text).filter((x) => x.trim() && !x.trim().startsWith("#"))) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=([^|]*)(?:\|(.*))?$/.exec(l.trim());
      if (!m) invalid(`"${l.slice(0, 40)}" must look like NAME=value|description`);
      if (looksSecret(m![2].trim()) || /(PASSWORD|TOKEN|SECRET|PRIVATE_KEY)/i.test(m![1]))
        invalid(
          `${m![1]} looks like a secret: create it as a masked, protected variable in Settings > CI/CD > Variables instead of writing it in the file`,
        );
      v[m![1]] = m![3] ? { value: m![2].trim(), description: m![3].trim() } : m![2].trim();
    }
    if (!Object.keys(v).length) invalid("enter at least one variable");
    const doc = o.bool("global", true)
      ? { variables: v }
      : { "my-job": { variables: v, script: ["env | sort | grep -v -i -E 'token|secret|password'"] } };
    return out(
      `# Non-secret values only. Secrets belong in masked/protected CI/CD variables or an external secrets manager.\n${yml(doc)}`,
      ".gitlab-ci.yml",
      {},
      "application/yaml",
    );
  },
});

const cache = frag(
  "gitlab-ci-cd-cache-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ cache របស់ GitLab CI/CD",
  "a cache block keyed on a lock file with pull-push policy",
  "block cache ដែលប្រើ lock file ជា key ជាមួយ policy pull-push",
  [
    se("preset", ["npm", "pip", "maven", "gradle", "custom"], "npm", "Toolchain preset.", "preset toolchain។"),
    tx("keyFile", "", "Lock file for the cache key (empty: preset default).", "lock file សម្រាប់ key cache (ទទេ៖ លំនាំដើមរបស់ preset)។"),
    tx("paths", ".cache/", "Paths for the custom preset, comma separated.", "ផ្លូវសម្រាប់ preset custom ផ្តាច់ដោយក្បៀស។"),
    se("policy", ["pull-push", "pull", "push"], "pull-push", "Cache policy.", "policy cache។"),
  ],
  [{ preset: "npm" }, { preset: "custom", paths: "vendor/, .build/", keyFile: "composer.lock", policy: "pull" }],
  (o) => {
    const p = o.choice("preset", ["npm", "pip", "maven", "gradle", "custom"] as const, "npm");
    const d: Record<string, [string, string[]]> = {
      npm: ["package-lock.json", [".npm/"]],
      pip: ["requirements.txt", [".cache/pip/"]],
      maven: ["pom.xml", [".m2/repository/"]],
      gradle: ["build.gradle", [".gradle/caches/", ".gradle/wrapper/"]],
      custom: ["", lines(o, "paths", ".cache/")],
    };
    const kf = (o.str("keyFile", "") ?? "").trim() || d[p][0];
    const key = kf ? { files: [oneLine(kf, "keyFile", 80)] } : "$CI_COMMIT_REF_SLUG";
    return `# The cache is best effort and not guaranteed; use artifacts for files that later jobs must have.\n${yml({ cache: { key, paths: d[p][1], policy: o.choice("policy", ["pull-push", "pull", "push"] as const, "pull-push") } })}`;
  },
);

const artifacts = frag(
  "gitlab-ci-cd-artifact-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ artifact របស់ GitLab CI/CD",
  "an artifacts block (paths, expiry, test and coverage reports)",
  "block artifacts (ផ្លូវ ការផុតកំណត់ របាយការណ៍ test និង coverage)",
  [
    tx("paths", "dist/", "Artifact paths, comma separated.", "ផ្លូវ artifact ផ្តាច់ដោយក្បៀស។"),
    tx("expireIn", "1 week", "Expiry (for example 1 week, 30 days, never).", "ផុតកំណត់ (ឧទាហរណ៍ 1 week, 30 days, never)។"),
    se("when", ["on_success", "always", "on_failure"], "on_success", "When to upload.", "ពេលផ្ទុកឡើង។"),
    tx("junit", "", "JUnit XML report path (optional).", "ផ្លូវរបាយការណ៍ JUnit XML (ស្រេចចិត្ត)។"),
    tx("coverage", "", "Cobertura coverage report path (optional).", "ផ្លូវរបាយការណ៍ coverage Cobertura (ស្រេចចិត្ត)។"),
  ],
  [
    { paths: "dist/" },
    {
      paths: "target/*.jar",
      junit: "target/surefire-reports/TEST-*.xml",
      coverage: "target/site/cobertura/coverage.xml",
      when: "always",
      expireIn: "30 days",
    },
  ],
  (o) => {
    const a: Record<string, unknown> = {
      paths: lines(o, "paths", "dist/"),
      expire_in: oneLine(o.str("expireIn", "1 week") ?? "", "expireIn", 30),
      when: o.choice("when", ["on_success", "always", "on_failure"] as const, "on_success"),
    };
    const reports: Record<string, unknown> = {};
    const j = (o.str("junit", "") ?? "").trim(),
      c = (o.str("coverage", "") ?? "").trim();
    if (j) reports.junit = oneLine(j, "junit", 150);
    if (c) reports.coverage_report = { coverage_format: "cobertura", path: oneLine(c, "coverage", 150) };
    if (Object.keys(reports).length) a.reports = reports;
    return yml({ "my-job": { script: ["make build"], artifacts: a } });
  },
);

const environment = frag(
  "gitlab-ci-cd-environment-generator",
  "កម្មវិធីបង្កើតបរិស្ថានរបស់ GitLab CI/CD",
  "deploy and stop jobs for an environment with URL, tier and auto-stop",
  "job deploy និង stop សម្រាប់បរិស្ថានជាមួយ URL, tier និង auto-stop",
  [
    tx("name", "staging", "Environment name.", "ឈ្មោះបរិស្ថាន។"),
    tx("url", "https://staging.example.com", "Environment URL.", "URL បរិស្ថាន។"),
    se("tier", ["production", "staging", "testing", "development", "other"], "staging", "Deployment tier.", "កម្រិត deploy។"),
    tx("autoStop", "1 week", "Stop after this period of inactivity (empty: never).", "បញ្ឈប់បន្ទាប់ពីរយៈពេលអសកម្មនេះ (ទទេ៖ មិនដែល)។"),
  ],
  [{}, { name: "review/$CI_COMMIT_REF_SLUG", url: "https://$CI_ENVIRONMENT_SLUG.example.com", tier: "development", autoStop: "3 days" }],
  (o) => {
    const name = oneLine(o.str("name", "staging") ?? "", "name", 80);
    const stop = `stop-${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    const env: Record<string, unknown> = {
      name,
      url: oneLine(o.str("url", "") ?? "", "url", 200),
      deployment_tier: o.choice("tier", ["production", "staging", "testing", "development", "other"] as const, "staging"),
      on_stop: stop,
    };
    const as = (o.str("autoStop", "") ?? "").trim();
    if (as) env.auto_stop_in = oneLine(as, "autoStop", 30);
    return yml({
      [`deploy-${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")}`]: {
        stage: "deploy",
        script: ["./scripts/deploy.sh"],
        environment: env,
      },
      [stop]: { stage: "deploy", script: ["./scripts/teardown.sh"], when: "manual", environment: { name, action: "stop" } },
    });
  },
);

const manual = frag(
  "gitlab-ci-cd-manual-approval-generator",
  "កម្មវិធីបង្កើតការអនុម័តដោយដៃរបស់ GitLab CI/CD",
  "a manual deploy job that blocks the pipeline until a person runs it, for a protected environment",
  "job deploy ដោយដៃដែលទប់ pipeline រហូតដល់មនុស្សរត់វា សម្រាប់បរិស្ថានដែលការពារ",
  [
    tx("environment", "production", "Environment name.", "ឈ្មោះបរិស្ថាន។"),
    tx("branch", "main", "Branch allowed to deploy.", "branch ដែលអនុញ្ញាតឱ្យ deploy។"),
    bo("blocking", true, "allow_failure: false: the pipeline waits for the manual job.", "allow_failure: false៖ pipeline រង់ចាំ job ដោយដៃ។"),
  ],
  [{}, { environment: "staging", blocking: false }],
  (o) => {
    const env = ident(o.str("environment", "production") ?? "", "environment", 40);
    return `# Add the environment under Settings > CI/CD > Protected environments and list who may deploy/approve (approvals need GitLab Premium).\n${yml({ [`deploy-${env}`]: { stage: "deploy", script: ["./scripts/deploy.sh"], rules: [{ if: `$CI_COMMIT_BRANCH == "${refName(o.str("branch", "main") ?? "main")}"`, when: "manual" }], allow_failure: !o.bool("blocking", true), environment: { name: env }, resource_group: env } })}`;
  },
);

const schedule = frag(
  "gitlab-ci-cd-scheduled-pipeline-generator",
  "កម្មវិធីបង្កើត pipeline តាមកាលវិភាគរបស់ GitLab",
  "a job that runs only in scheduled pipelines, plus the API call that creates the schedule",
  "job ដែលរត់តែក្នុង pipeline តាមកាលវិភាគ និងការហៅ API ដែលបង្កើតកាលវិភាគ",
  [
    hostOpt(),
    projectOpt(),
    shellOpt(),
    tx("cron", "0 2 * * 1-5", "Cron expression (5 fields).", "កន្សោម cron (៥ វាល)។"),
    tx("timezone", "UTC", "Cron time zone (IANA name).", "តំបន់ម៉ោង cron (ឈ្មោះ IANA)។"),
    tx("branch", "main", "Branch the schedule runs on.", "branch ដែលកាលវិភាគរត់។"),
    tx("description", "Nightly build", "Schedule description.", "ការពិពណ៌នាកាលវិភាគ។"),
  ],
  [{}, { cron: "30 6 * * 0", timezone: "Asia/Phnom_Penh", description: "Weekly report", shell: "powershell" }],
  (o) => {
    const cron = oneLine(o.str("cron", "") ?? "", "cron", 60);
    const pr = parseCron(cron, "gitlab");
    if (!pr.ok) invalid(`cron expression is not valid: ${pr.issues[0]?.msg?.[0] ?? "check the five fields"}`);
    const sh = shellOf(o),
      h = readHost(o),
      p = readProject(o);
    const tz = oneLine(o.str("timezone", "UTC") ?? "", "timezone", 50);
    if (!/^[A-Za-z0-9_+/-]+$/.test(tz)) invalid("timezone must be an IANA name such as UTC or Asia/Phnom_Penh");
    return [
      "# 1. Job that runs only for schedules (add to .gitlab-ci.yml)",
      yml({
        "nightly-job": { stage: "test", script: ["./scripts/nightly.sh"], rules: [{ if: '$CI_PIPELINE_SOURCE == "schedule"' }] },
      }).trimEnd(),
      "",
      "# 2. Create the schedule (or: CI/CD > Schedules > New schedule)",
      tokenNote(sh),
      apiCall(sh, "POST", `${h}/api/v4/projects/${p.enc}/pipeline_schedules`, [
        ["description", oneLine(o.str("description", "") ?? "", "description", 100)],
        ["ref", refName(o.str("branch", "main") ?? "main")],
        ["cron", cron],
        ["cron_timezone", tz],
        ["active", "true"],
      ]),
      "",
      "# GitLab runs schedules at the cron time in the chosen time zone, with a delay depending on runner load. The owner of the schedule must have permission to run the pipeline.",
    ].join("\n");
  },
);

export const gitlabTools: Record<string, GitTool> = {
  "gitlab-repository-configuration-generator": repoConfig,
  "gitlab-repository-url-parser": urlParser,
  "gitlab-cli-command-generator": cli,
  "gitlab-api-request-generator": apiGen,
  "gitlab-ci-cd-pipeline-analyzer": analyzer,
  "gitlab-ci-cd-yaml-formatter": formatter,
  "gitlab-ci-cd-job-generator": job,
  "gitlab-ci-cd-stage-generator": stagesGen,
  "gitlab-ci-cd-rules-generator": rulesGen,
  "gitlab-ci-cd-workflow-rules-generator": wfRules,
  "gitlab-ci-cd-variable-configuration-generator": variables,
  "gitlab-ci-cd-cache-configuration-generator": cache,
  "gitlab-ci-cd-artifact-configuration-generator": artifacts,
  "gitlab-ci-cd-environment-generator": environment,
  "gitlab-ci-cd-manual-approval-generator": manual,
  "gitlab-ci-cd-scheduled-pipeline-generator": schedule,
  ...gitlabMoreTools,
};
void nu;
void ta;
