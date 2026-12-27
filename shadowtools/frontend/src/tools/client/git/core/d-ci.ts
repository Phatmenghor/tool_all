/* CI/CD pipeline model of agent D and one renderer per platform. A pipeline is described once (jobs, triggers, secrets by name) and rendered as
 * GitHub Actions, GitLab CI, Bitbucket Pipelines, Azure Pipelines, Gitea/Forgejo Actions or a declarative Jenkinsfile. Text only, no secret values. */
import { hash, yml } from "./d-kit";

export const PLATFORMS = ["github", "gitlab", "bitbucket", "azure", "gitea", "forgejo", "jenkins"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const STACKS = [
  "node",
  "nextjs",
  "python",
  "maven",
  "gradle",
  "spring-boot-maven",
  "spring-boot-gradle",
  "docker",
  "generic",
] as const;
export type Stack = (typeof STACKS)[number];
export type Stage = "test" | "build" | "scan" | "deploy" | "release";

export const PLATFORM_FILE: Record<Platform, string> = {
  github: ".github/workflows/ci.yml",
  gitlab: ".gitlab-ci.yml",
  bitbucket: "bitbucket-pipelines.yml",
  azure: "azure-pipelines.yml",
  gitea: ".gitea/workflows/ci.yml",
  forgejo: ".forgejo/workflows/ci.yml",
  jenkins: "Jenkinsfile",
};

export interface StackDef {
  image: string;
  /** Lines that prepare the toolchain after checkout (install dependencies). */
  install: string[];
  lint: string[];
  test: string[];
  build: string[];
  artifacts: string[];
  cache: { gha?: string; gitlab: string[]; bitbucket?: string };
  setup: "node" | "python" | "java" | "gradle" | "none";
  reports?: string;
}

export function stackDef(stack: Stack, runtime: string): StackDef {
  const v = runtime.trim();
  switch (stack) {
    case "node":
    case "nextjs":
      return {
        image: `node:${v || "22"}`,
        install: ["npm ci"],
        lint: ["npm run lint --if-present"],
        test: ["npm test --if-present"],
        build: ["npm run build --if-present"],
        artifacts: stack === "nextjs" ? [".next/"] : ["dist/"],
        cache: { gha: "npm", gitlab: [".npm/"], bitbucket: "node" },
        setup: "node",
      };
    case "python":
      return {
        image: `python:${v || "3.12"}`,
        install: ["python -m pip install --upgrade pip", "python -m pip install -r requirements.txt"],
        lint: [],
        test: ["python -m pytest"],
        build: ["python -m compileall -q ."],
        artifacts: [],
        cache: { gha: "pip", gitlab: [".cache/pip/"], bitbucket: "pip" },
        setup: "python",
      };
    case "maven":
    case "spring-boot-maven":
      return {
        image: `maven:3.9-eclipse-temurin-${v || "21"}`,
        install: [],
        lint: [],
        test: ["mvn -B -ntp verify"],
        build: ["mvn -B -ntp -DskipTests package"],
        artifacts: ["target/*.jar"],
        cache: { gha: "maven", gitlab: [".m2/repository/"], bitbucket: "maven" },
        setup: "java",
      };
    case "gradle":
    case "spring-boot-gradle":
      return {
        image: `gradle:8-jdk${v || "21"}`,
        install: [],
        lint: [],
        test: ["./gradlew --no-daemon test"],
        build: ["./gradlew --no-daemon build -x test"],
        artifacts: ["build/libs/*.jar"],
        cache: { gha: "gradle", gitlab: [".gradle/caches/", ".gradle/wrapper/"], bitbucket: "gradle" },
        setup: "gradle",
      };
    case "docker":
      return {
        image: "docker:27",
        install: [],
        lint: [],
        test: [],
        build: ["docker build -t app:ci ."],
        artifacts: [],
        cache: { gitlab: [] },
        setup: "none",
      };
    default:
      return {
        image: "alpine:3.20",
        install: [],
        lint: [],
        test: ["make test"],
        build: ["make build"],
        artifacts: [],
        cache: { gitlab: [] },
        setup: "none",
      };
  }
}

export interface Job {
  id: string;
  title: string;
  stage: Stage;
  needs: string[];
  script: string[];
  /** Run the stack install/toolchain first. */
  toolchain?: boolean;
  secrets?: string[];
  env?: Record<string, string>;
  /** Branch, tag pattern or "pr" restriction. */
  branch?: string;
  tag?: string;
  manual?: boolean;
  environment?: string;
  artifacts?: string[];
  /** Jobs that publish files needed by later jobs. */
  uploads?: boolean;
  downloads?: boolean;
  docker?: boolean;
  image?: string;
  /** GitHub job permissions (least privilege), raw GitLab job keys, full clone and manual-run inputs. */
  perms?: Record<string, string>;
  gitlab?: Record<string, unknown>;
  fullHistory?: boolean;
  inputs?: { name: string; description: string }[];
}

export interface Pipeline {
  name: string;
  stack: Stack;
  runtime: string;
  branch: string;
  tags?: string;
  pr: boolean;
  dispatch?: boolean;
  schedule?: string;
  jobs: Job[];
  notes: string[];
  /** Jenkins only: replaces the default agent line. */
  agentLine?: string;
}

const stageOrder: Stage[] = ["test", "scan", "build", "release", "deploy"];
const GH_NOTE = [
  "Actions are referenced by major version for readability. For production, pin each `uses:` to a full commit SHA (Dependabot can keep them current).",
  "Secrets are referenced by name only. Create them in the repository or environment settings; no secret value is written here.",
];

function ghSetup(sd: StackDef, runtime: string): Record<string, unknown>[] {
  const v = runtime.trim();
  if (sd.setup === "node") return [{ uses: "actions/setup-node@v4", with: { "node-version": v || "22", cache: "npm" } }];
  if (sd.setup === "python") return [{ uses: "actions/setup-python@v5", with: { "python-version": v || "3.12", cache: "pip" } }];
  if (sd.setup === "java")
    return [{ uses: "actions/setup-java@v4", with: { distribution: "temurin", "java-version": v || "21", cache: "maven" } }];
  if (sd.setup === "gradle")
    return [
      { uses: "actions/setup-java@v4", with: { distribution: "temurin", "java-version": v || "21" } },
      { uses: "gradle/actions/setup-gradle@v4" },
    ];
  return [];
}

const refCond = (j: Job, p: Pipeline, gh: boolean): string | undefined => {
  const c: string[] = [];
  if (j.branch === "pr") c.push(gh ? "github.event_name == 'pull_request'" : "");
  else if (j.branch) c.push(gh ? `github.ref == 'refs/heads/${j.branch}' && github.event_name != 'pull_request'` : "");
  if (j.tag) c.push(gh ? "startsWith(github.ref, 'refs/tags/')" : "");
  void p;
  return c.filter(Boolean).join(" && ") || undefined;
};

export function renderGithub(p: Pipeline, flavor: "github" | "gitea" | "forgejo" = "github"): string {
  const sd = stackDef(p.stack, p.runtime);
  const on: Record<string, unknown> = { push: { branches: [p.branch], ...(p.tags ? { tags: [p.tags] } : {}) } };
  if (p.pr) on.pull_request = { branches: [p.branch] };
  const inputs = p.jobs.flatMap((j) => j.inputs ?? []);
  if (p.dispatch || inputs.length)
    on.workflow_dispatch = inputs.length
      ? {
          inputs: Object.fromEntries(
            inputs.map((i) => [i.name.toLowerCase(), { description: i.description, required: true, type: "string" }]),
          ),
        }
      : {};
  if (p.schedule) on.schedule = [{ cron: p.schedule }];
  const jobs: Record<string, unknown> = {};
  const needsRegistry = p.jobs.some((j) => j.docker && j.stage === "release");
  for (const j of p.jobs) {
    const steps: Record<string, unknown>[] = [
      { uses: "actions/checkout@v4", with: { "persist-credentials": false, ...(j.fullHistory ? { "fetch-depth": 0 } : {}) } },
    ];
    if (j.toolchain !== false && sd.setup !== "none") steps.push(...ghSetup(sd, p.runtime));
    if (j.downloads)
      steps.push({
        uses: flavor === "gitea" ? "actions/download-artifact@v3" : "actions/download-artifact@v4",
        with: { name: "build-output" },
      });
    if (j.toolchain !== false && j.stage !== "deploy") for (const l of sd.install) steps.push({ name: l, run: l });
    for (const l of j.script) steps.push({ name: l.split("\n")[0].slice(0, 60), run: l });
    if (j.uploads && j.artifacts?.length)
      steps.push({
        uses: flavor === "gitea" ? "actions/upload-artifact@v3" : "actions/upload-artifact@v4",
        with: { name: "build-output", path: j.artifacts.join("\n"), "if-no-files-found": "ignore", "retention-days": 7 },
      });
    const job: Record<string, unknown> = { name: j.title, "runs-on": "ubuntu-latest", "timeout-minutes": 30 };
    if (j.needs.length) job.needs = j.needs;
    const cond = refCond(j, p, true);
    if (cond) job.if = cond;
    if (j.environment) job.environment = j.environment;
    if (j.stage === "deploy" || j.stage === "release")
      job.concurrency = { group: `${j.id}-\${{ github.ref }}`, "cancel-in-progress": false };
    if (j.perms && flavor !== "gitea") job.permissions = j.perms;
    else if (j.stage === "release" && j.docker && flavor === "github") job.permissions = { contents: "read", packages: "write" };
    const env: Record<string, string> = { ...(j.env ?? {}) };
    for (const i of j.inputs ?? []) env[i.name] = `\${{ inputs.${i.name.toLowerCase()} }}`;
    for (const s of j.secrets ?? []) env[s] = `\${{ secrets.${s} }}`;
    if (Object.keys(env).length) job.env = env;
    job.steps = steps;
    jobs[j.id] = job;
  }
  const doc = { name: p.name, on, permissions: { contents: "read" }, jobs };
  const notes = [...GH_NOTE, ...p.notes];
  if (flavor !== "github")
    notes.push(
      flavor === "gitea"
        ? "Gitea Actions: save as .gitea/workflows/ci.yml (or .github/workflows). It needs an act_runner with the `ubuntu-latest` label; upload/download-artifact@v3 is used because v4 is not supported by Gitea."
        : "Forgejo Actions: save as .forgejo/workflows/ci.yml. It needs a forgejo-runner with the `ubuntu-latest` label; short action names resolve against the instance's DEFAULT_ACTIONS_URL.",
    );
  void needsRegistry;
  return `${hash([`${p.name} (${flavor === "github" ? "GitHub Actions" : flavor === "gitea" ? "Gitea Actions" : "Forgejo Actions"}): save as ${PLATFORM_FILE[flavor]}`, ...notes])}\n${yml(doc)}`;
}

// -------------------------------------------------------------------------------------------------------------------- GitLab CI
function glRules(j: Job, p: Pipeline): Record<string, unknown>[] | undefined {
  const when = j.manual ? { when: "manual" } : {};
  if (j.branch === "pr") return [{ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' }];
  const r: Record<string, unknown>[] = [];
  if (j.branch) r.push({ if: `$CI_COMMIT_BRANCH == "${j.branch}"`, ...when });
  if (j.tag)
    r.push({
      if: `$CI_COMMIT_TAG =~ /^${j.tag
        .replace(/\*/g, ".*")
        .replace(/\./g, "\\.")
        .replace(/\\\.\.\*/g, ".*")}/`,
      ...when,
    });
  if (!r.length && j.manual) r.push({ if: "$CI_COMMIT_BRANCH", when: "manual" });
  void p;
  return r.length ? r : undefined;
}

export function renderGitlab(p: Pipeline): string {
  const sd = stackDef(p.stack, p.runtime);
  const stages = stageOrder.filter((s) => p.jobs.some((j) => j.stage === s));
  const wf: Record<string, unknown>[] = [];
  if (p.pr) wf.push({ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' });
  wf.push({ if: `$CI_COMMIT_BRANCH == "${p.branch}"` });
  if (p.tags) wf.push({ if: "$CI_COMMIT_TAG" });
  if (p.jobs.some((j) => j.inputs?.length)) wf.push({ if: '$CI_PIPELINE_SOURCE == "web"' });
  const doc: Record<string, unknown> = { stages, workflow: { rules: wf }, default: { image: sd.image, interruptible: true } };
  if (sd.cache.gitlab.length) {
    const lock =
      p.stack === "node" || p.stack === "nextjs"
        ? "package-lock.json"
        : p.stack === "python"
          ? "requirements.txt"
          : p.stack.includes("gradle")
            ? "build.gradle"
            : "pom.xml";
    doc.cache = { key: { files: [lock] }, paths: sd.cache.gitlab };
  }
  const variables: Record<string, string> = {};
  if (p.stack === "maven" || p.stack === "spring-boot-maven") variables.MAVEN_OPTS = "-Dmaven.repo.local=$CI_PROJECT_DIR/.m2/repository";
  if (p.stack === "python") variables.PIP_CACHE_DIR = "$CI_PROJECT_DIR/.cache/pip";
  if (p.stack === "gradle" || p.stack === "spring-boot-gradle") variables.GRADLE_USER_HOME = "$CI_PROJECT_DIR/.gradle";
  if (Object.keys(variables).length) doc.variables = variables;
  for (const j of p.jobs) {
    const job: Record<string, unknown> = { stage: j.stage };
    if (j.image) job.image = j.image;
    else if (j.docker) {
      job.image = "docker:27";
      job.services = ["docker:27-dind"];
    }
    if (j.needs.length) job.needs = j.needs;
    const before =
      j.toolchain !== false && j.stage !== "deploy"
        ? sd.install.map((l) => (l === "npm ci" ? "npm ci --cache .npm --prefer-offline" : l))
        : [];
    job.script = [...before, ...j.script];
    const env: Record<string, unknown> = { ...(j.env ?? {}) };
    for (const i of j.inputs ?? []) env[i.name] = { value: "", description: i.description };
    if (j.fullHistory) env.GIT_DEPTH = "0";
    if (Object.keys(env).length) job.variables = env;
    const rules = j.inputs?.length ? [{ if: '$CI_PIPELINE_SOURCE == "web"' }] : glRules(j, p);
    if (rules) job.rules = rules;
    if (j.environment) job.environment = { name: j.environment };
    if (j.stage === "deploy" || j.stage === "release") job.resource_group = j.environment ?? j.id;
    if (j.uploads && j.artifacts?.length) job.artifacts = { paths: j.artifacts, expire_in: "1 week" };
    doc[j.id] = { ...job, ...(j.gitlab ?? {}) };
  }
  const secrets = [...new Set(p.jobs.flatMap((j) => j.secrets ?? []))].filter((s) => s !== "GITHUB_TOKEN");
  const notes = [
    "Define secrets as masked (and, for deploys, protected) CI/CD variables under Settings > CI/CD > Variables. Only the names appear below.",
    ...(secrets.length ? [`Variables expected: ${secrets.join(", ")}`] : []),
    ...p.notes,
  ];
  return `${hash([`${p.name} (GitLab CI/CD): save as .gitlab-ci.yml`, ...notes])}\n${yml(doc)}`;
}

// -------------------------------------------------------------------------------------------------------------------- Bitbucket
export function renderBitbucket(p: Pipeline): string {
  const sd = stackDef(p.stack, p.runtime);
  const step = (j: Job): Record<string, unknown> => {
    const s: Record<string, unknown> = { name: j.title };
    if (j.image) s.image = j.image;
    if (sd.cache.bitbucket && j.toolchain !== false) s.caches = [sd.cache.bitbucket];
    if (j.docker) s.services = ["docker"];
    if (j.environment) s.deployment = j.environment === "production" ? "production" : j.environment === "uat" ? "staging" : "test";
    if (j.manual) s.trigger = "manual";
    s.script = [...(j.toolchain !== false && j.stage !== "deploy" ? sd.install : []), ...j.script];
    if (j.uploads && j.artifacts?.length) s.artifacts = j.artifacts.map((a) => (a.endsWith("/") ? `${a}**` : a));
    return s;
  };
  const wrap = (js: Job[]) => js.map((j) => ({ step: step(j) }));
  const onPr = p.jobs.filter((j) => j.stage === "test" || j.stage === "scan" || j.stage === "build");
  const onBranch = p.jobs.filter((j) => j.branch !== "pr" && !j.tag && !j.inputs?.length);
  const onTag = p.jobs.filter((j) => j.tag);
  const pipelines: Record<string, unknown> = {};
  const custom = p.jobs.filter((j) => j.inputs?.length);
  if (custom.length)
    pipelines.custom = Object.fromEntries(
      custom.map((j) => [
        j.id,
        [{ variables: (j.inputs ?? []).map((i) => ({ name: i.name })) }, { step: { ...step(j), trigger: undefined } }],
      ]),
    );
  if (p.pr) pipelines["pull-requests"] = { "**": wrap(onPr) };
  if (onBranch.length || !custom.length) pipelines.branches = { [p.branch]: wrap(onBranch.length ? onBranch : p.jobs) };
  if (p.tags) pipelines.tags = { [p.tags]: wrap(onTag.length ? onTag : p.jobs) };
  const doc = { image: sd.image, pipelines };
  const secrets = [...new Set(p.jobs.flatMap((j) => j.secrets ?? []))];
  const notes = [
    "Add secrets as secured repository or deployment variables (Repository settings > Pipelines). Only the names appear below.",
    ...(secrets.length ? [`Variables expected: ${secrets.join(", ")}`] : []),
    ...p.notes,
  ];
  return `${hash([`${p.name} (Bitbucket Pipelines): save as bitbucket-pipelines.yml`, ...notes])}\n${yml(doc)}`;
}

// -------------------------------------------------------------------------------------------------------------------- Azure Pipelines
export function renderAzure(p: Pipeline): string {
  const sd = stackDef(p.stack, p.runtime);
  const v = p.runtime.trim();
  const tools: Record<string, unknown>[] =
    sd.setup === "node"
      ? [{ task: "NodeTool@0", inputs: { versionSpec: `${v || "22"}.x` } }]
      : sd.setup === "python"
        ? [{ task: "UsePythonVersion@0", inputs: { versionSpec: v || "3.12" } }]
        : sd.setup === "java" || sd.setup === "gradle"
          ? [
              {
                task: "JavaToolInstaller@0",
                inputs: { versionSpec: v || "21", jdkArchitectureOption: "x64", jdkSourceOption: "PreInstalled" },
              },
            ]
          : [];
  const stages: Record<string, unknown>[] = [];
  for (const j of p.jobs) {
    const env: Record<string, string> = { ...(j.env ?? {}) };
    for (const s of j.secrets ?? []) env[s] = `$(${s})`;
    for (const i of j.inputs ?? []) env[i.name] = `\${{ parameters.${i.name.toLowerCase()} }}`;
    const steps: Record<string, unknown>[] = [];
    if (j.toolchain !== false && j.stage !== "deploy") steps.push(...tools, ...sd.install.map((l) => ({ script: l, displayName: l })));
    for (const l of j.script)
      steps.push({ script: l, displayName: l.split("\n")[0].slice(0, 60), ...(Object.keys(env).length ? { env } : {}) });
    if (j.uploads && j.artifacts?.length)
      steps.push({
        task: "PublishPipelineArtifact@1",
        inputs: { targetPath: j.artifacts[0].replace(/\*.*$/, "") || ".", artifact: "build-output" },
      });
    const cond: string[] = ["succeeded()"];
    if (j.branch && j.branch !== "pr") cond.push(`eq(variables['Build.SourceBranch'], 'refs/heads/${j.branch}')`);
    if (j.tag) cond.push("startsWith(variables['Build.SourceBranch'], 'refs/tags/')");
    const jobDef: Record<string, unknown> = j.environment
      ? { deployment: j.id, displayName: j.title, environment: j.environment, strategy: { runOnce: { deploy: { steps } } } }
      : { job: j.id, displayName: j.title, steps };
    stages.push({
      stage: j.id,
      displayName: j.title,
      ...(j.needs.length ? { dependsOn: j.needs } : {}),
      condition: cond.length > 1 ? `and(${cond.join(", ")})` : "succeeded()",
      jobs: [jobDef],
    });
  }
  const params = p.jobs
    .flatMap((j) => j.inputs ?? [])
    .map((i) => ({ name: i.name.toLowerCase(), displayName: i.description, type: "string" }));
  const doc = {
    ...(params.length ? { parameters: params } : {}),
    trigger: { branches: { include: [p.branch] }, ...(p.tags ? { tags: { include: [p.tags] } } : {}) },
    ...(p.pr ? { pr: { branches: { include: [p.branch] } } } : { pr: "none" }),
    pool: { vmImage: "ubuntu-latest" },
    stages,
  };
  const notes = [
    "Secret variables are not passed to scripts automatically: they are mapped through `env:` below by name. Define them in a variable group or the pipeline UI and mark them secret.",
    "Approvals and checks for an environment are configured on the environment (Pipelines > Environments), not in this file.",
    ...p.notes,
  ];
  return `${hash([`${p.name} (Azure Pipelines): save as azure-pipelines.yml`, ...notes])}\n${yml(doc)}`;
}

// -------------------------------------------------------------------------------------------------------------------- Jenkins
const gq = (s: string): string => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export function renderJenkins(p: Pipeline): string {
  const sd = stackDef(p.stack, p.runtime);
  const params = p.jobs.flatMap((j) => j.inputs ?? []);
  const out: string[] = [
    ...hash([
      `${p.name} (Jenkins declarative pipeline): save as Jenkinsfile`,
      "Credentials are referenced by id only; create them in Manage Jenkins > Credentials.",
      "`when { branch }` and `when { tag }` need a Multibranch Pipeline job.",
      ...p.notes,
    ])
      .split("\n")
      .map((l) => l.replace(/^#/, "//")),
    "pipeline {",
    p.agentLine ?? (sd.setup === "none" && p.stack !== "docker" ? "  agent any" : `  agent { docker { image ${gq(sd.image)} } }`),
    "  options {",
    "    timestamps()",
    "    disableConcurrentBuilds()",
    "    timeout(time: 30, unit: 'MINUTES')",
    "  }",
    ...(params.length
      ? [
          "  parameters {",
          ...params.map((i) => `    string(name: ${gq(i.name)}, defaultValue: '', description: ${gq(i.description)})`),
          "  }",
        ]
      : []),
    "  stages {",
  ];
  for (const j of p.jobs) {
    out.push(`    stage(${gq(j.title)}) {`);
    const when: string[] = [];
    if (j.branch && j.branch !== "pr") when.push(`branch ${gq(j.branch)}`);
    if (j.branch === "pr") when.push("changeRequest()");
    if (j.tag) when.push(`tag ${gq(j.tag)}`);
    if (when.length) out.push(`      when { ${when.join(" ")} }`);
    if (j.manual) out.push(`      input { message ${gq(`Run ${j.title}?`)}; ok 'Run' }`);
    out.push("      steps {");
    const body = [...(j.toolchain !== false && j.stage !== "deploy" ? sd.install : []), ...j.script];
    const secrets = j.secrets ?? [];
    const shLines = body.map((l) => (l.includes("\n") ? `sh '''${l.replace(/'''/g, "").replace(/\\/g, "\\\\")}'''` : `sh ${gq(l)}`));
    if (secrets.length) {
      out.push(
        `        withCredentials([${secrets.map((s) => `string(credentialsId: ${gq(s.toLowerCase().replace(/_/g, "-"))}, variable: ${gq(s)})`).join(", ")}]) {`,
      );
      for (const l of shLines) out.push(`          ${l}`);
      out.push("        }");
    } else for (const l of shLines) out.push(`        ${l}`);
    if (j.uploads && j.artifacts?.length)
      out.push(`        archiveArtifacts artifacts: ${gq(j.artifacts.join(","))}, allowEmptyArchive: true`);
    out.push("      }", "    }");
  }
  out.push(
    "  }",
    "  post {",
    "    failure { echo 'Pipeline failed: see the console output of the failing stage.' }",
    "    cleanup { cleanWs() }",
    "  }",
    "}",
  );
  return out.join("\n");
}

export function renderPipeline(platform: Platform, p: Pipeline): string {
  switch (platform) {
    case "github":
      return renderGithub(p, "github");
    case "gitea":
      return renderGithub(p, "gitea");
    case "forgejo":
      return renderGithub(p, "forgejo");
    case "gitlab":
      return renderGitlab(p);
    case "bitbucket":
      return renderBitbucket(p);
    case "azure":
      return renderAzure(p);
    default:
      return renderJenkins(p);
  }
}

// -------------------------------------------------------------------------------------------------------------------- job factories
export interface BuildOpts {
  stack: Stack;
  runtime: string;
  branch: string;
  tags?: string;
  pr?: boolean;
}

export const testJob = (stack: Stack, runtime: string, needs: string[] = []): Job => {
  const sd = stackDef(stack, runtime);
  return {
    id: "test",
    title: "Test",
    stage: "test",
    needs,
    toolchain: true,
    script: [...sd.lint, ...sd.test].length ? [...sd.lint, ...sd.test] : ["echo 'no test command for this stack'"],
  };
};

export const buildJob = (stack: Stack, runtime: string, needs: string[] = []): Job => {
  const sd = stackDef(stack, runtime);
  return {
    id: "build",
    title: "Build",
    stage: "build",
    needs,
    toolchain: true,
    script: sd.build.length ? sd.build : ["echo 'no build command for this stack'"],
    artifacts: sd.artifacts,
    uploads: sd.artifacts.length > 0,
  };
};

export type DeployKind = "compose-ssh" | "kubectl" | "script";
export const DEPLOY_KINDS: readonly DeployKind[] = ["compose-ssh", "kubectl", "script"];

export function deployJob(
  kind: DeployKind,
  env: string,
  needs: string[],
  opts: { branch?: string; tag?: string; manual?: boolean; hasArtifacts?: boolean } = {},
): Job {
  const up = env.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  const base: Job = {
    id: `deploy-${env}`,
    title: `Deploy ${env}`,
    stage: "deploy",
    needs,
    environment: env,
    toolchain: false,
    downloads: opts.hasArtifacts,
    ...opts,
    script: [],
  };
  if (kind === "compose-ssh")
    return {
      ...base,
      secrets: [`${up}_DEPLOY_HOST`, `${up}_DEPLOY_USER`, `${up}_DEPLOY_SSH_KEY`, `${up}_DEPLOY_KNOWN_HOSTS`],
      script: [
        [
          "install -m 700 -d ~/.ssh",
          `printf '%s\\n' "$${up}_DEPLOY_SSH_KEY" > ~/.ssh/id_deploy`,
          "chmod 600 ~/.ssh/id_deploy",
          `printf '%s\\n' "$${up}_DEPLOY_KNOWN_HOSTS" > ~/.ssh/known_hosts`,
          `ssh -i ~/.ssh/id_deploy -o StrictHostKeyChecking=yes "$${up}_DEPLOY_USER@$${up}_DEPLOY_HOST" 'cd /srv/app && docker compose pull && docker compose up -d --remove-orphans'`,
        ].join("\n"),
      ],
    };
  if (kind === "kubectl")
    return {
      ...base,
      secrets: [`${up}_KUBE_CONFIG`],
      script: [
        [
          "install -m 700 -d ~/.kube",
          `printf '%s' "$${up}_KUBE_CONFIG" | base64 -d > ~/.kube/config`,
          "chmod 600 ~/.kube/config",
          "kubectl rollout status deployment/app --timeout=120s",
        ].join("\n"),
      ],
    };
  return { ...base, script: [`./scripts/deploy.sh ${env}`] };
}

export function pipelineOf(name: string, b: BuildOpts, jobs: Job[], notes: string[] = [], extra: Partial<Pipeline> = {}): Pipeline {
  return { name, stack: b.stack, runtime: b.runtime, branch: b.branch, tags: b.tags, pr: b.pr ?? true, jobs, notes, ...extra };
}
