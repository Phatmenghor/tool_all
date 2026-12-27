/* Shared kit of the CI/CD tools (agent D): pipelines for GitHub Actions, GitLab CI, Bitbucket, Azure Pipelines, Gitea/Forgejo and Jenkins from one model.
 * Output is configuration text only; nothing is executed and no secret value is ever written (secrets are referenced by name). */
import {
  DEPLOY_KINDS,
  PLATFORMS,
  STACKS,
  deployJob,
  pipelineOf,
  renderPipeline,
  stackDef,
  type BuildOpts,
  type DeployKind,
  type Job,
  type Platform,
  type Stack,
} from "./d-ci";
import { ident, items, rel } from "./d-kit";
import { bo, invalid, out, refName, se, tool, tx, type GitOption, type GitTool, type Opts, type Pair } from "./c-kit";

export const CICD_SLUGS = [
  "git-ci-cd-workflow-generator",
  "git-build-pipeline-generator",
  "git-test-pipeline-generator",
  "git-deployment-pipeline-generator",
  "git-branch-based-deployment-generator",
  "git-tag-based-deployment-generator",
  "git-environment-based-deployment-generator",
  "git-development-deployment-generator",
  "git-uat-deployment-generator",
  "git-production-deployment-generator",
  "git-deployment-approval-workflow-generator",
  "git-docker-build-pipeline-generator",
  "git-docker-compose-deployment-generator",
];
export const CICD_ALL = [
  ...CICD_SLUGS,
  "git-spring-boot-pipeline-generator",
  "git-nextjs-pipeline-generator",
  "git-nodejs-pipeline-generator",
  "git-python-pipeline-generator",
  "git-maven-pipeline-generator",
  "git-gradle-pipeline-generator",
  "git-jenkins-pipeline-generator",
  "jenkinsfile-generator",
  "jenkinsfile-validator",
  "git-sonarqube-pipeline-generator",
  "git-security-scan-pipeline-generator",
  "git-automated-release-pipeline-generator",
  "git-deployment-rollback-generator",
  "gitops-workflow-generator",
  "gitops-repository-structure-generator",
  "argo-cd-gitops-configuration-generator",
  "flux-gitops-configuration-generator",
  "git-ci-cd-checklist-generator",
];
export const CI_REFS = ["github-actions-workflow-syntax", "gitlab-ci-yaml", "bitbucket-pipelines", "azure-pipelines", "jenkins-docs"];

// ------------------------------------------------------------------------------------------------- shared options
export const platformOpt = (def: Platform = "github"): GitOption =>
  se(
    "platform",
    PLATFORMS,
    def,
    "CI platform: github, gitlab, bitbucket, azure, gitea, forgejo or jenkins.",
    "វេទិកា CI៖ github, gitlab, bitbucket, azure, gitea, forgejo ឬ jenkins។",
  );
export const stackOpt = (def: Stack = "node"): GitOption =>
  se(
    "stack",
    STACKS,
    def,
    "Project stack that decides the install, test and build commands.",
    "ប្រភេទគម្រោងដែលកំណត់ពាក្យបញ្ជា install, test និង build។",
  );
export const branchOpt = (): GitOption => tx("branch", "main", "Branch that triggers the pipeline.", "branch ដែលបង្កឱ្យ pipeline ដំណើរការ។");
export const runtimeOpt = (): GitOption =>
  tx(
    "runtime",
    "",
    "Runtime version such as 22 (Node), 3.12 (Python) or 21 (Java). Empty uses the default.",
    "ជំនាន់ runtime ដូចជា 22 (Node), 3.12 (Python) ឬ 21 (Java)។ ទទេ ប្រើតម្លៃលំនាំដើម។",
  );
export const deployOpt = (def: DeployKind = "compose-ssh"): GitOption =>
  se(
    "deploy",
    DEPLOY_KINDS,
    def,
    "How the deploy job reaches the server: compose-ssh (docker compose over SSH), kubectl or script (your own scripts/deploy.sh).",
    "របៀបដែល job deploy ទៅដល់ម៉ាស៊ីនបម្រើ៖ compose-ssh (docker compose តាម SSH), kubectl ឬ script (scripts/deploy.sh របស់អ្នក)។",
  );
export const prOpt = (): GitOption =>
  bo("pr", true, "Also run on pull requests / merge requests.", "ដំណើរការលើ pull request / merge request ផងដែរ។");
export const envOpt = (def: string): GitOption =>
  tx(
    "environment",
    def,
    "Deployment environment name (development, uat, production).",
    "ឈ្មោះបរិស្ថាន deploy (development, uat, production)។",
  );

export interface Common {
  platform: Platform;
  b: BuildOpts;
  deploy: DeployKind;
  env: string;
}
export function readCommon(o: Opts, fixedStack?: Stack, fixedPlatform?: Platform): Common {
  const platform = fixedPlatform ?? o.choice("platform", PLATFORMS, "github");
  const stack = fixedStack ?? o.choice("stack", STACKS, "node");
  const runtime = (o.str("runtime", "") ?? "").trim();
  if (runtime) ident(runtime, "runtime", 20);
  const tags = (o.str("tags", "") ?? "").trim();
  if (tags && !/^[A-Za-z0-9._*/-]{1,40}$/.test(tags)) invalid("tag pattern may only contain letters, digits, . _ - / and *");
  return {
    platform,
    b: { stack, runtime, branch: refName(o.str("branch", "main") ?? "main", "branch"), tags: tags || undefined, pr: o.bool("pr", true) },
    deploy: o.choice("deploy", DEPLOY_KINDS, "compose-ssh"),
    env: ident((o.str("environment", "production") ?? "production").toLowerCase(), "environment", 30),
  };
}
const fileOf = (p: Platform) =>
  p === "jenkins"
    ? "Jenkinsfile"
    : p === "gitlab"
      ? ".gitlab-ci.yml"
      : p === "bitbucket"
        ? "bitbucket-pipelines.yml"
        : p === "azure"
          ? "azure-pipelines.yml"
          : "ci.yml";
export const emit = (platform: Platform, text: string): ReturnType<typeof out> =>
  out(text, fileOf(platform), { platform }, platform === "jenkins" ? "text/plain" : "application/yaml");

/** Compact definition of a pipeline generator. */
interface Def {
  kh: string;
  subj: Pair;
  stack?: Stack;
  platform?: Platform;
  extraOptions?: GitOption[];
  jobs: (c: Common, o: Opts) => Job[];
  notes?: (c: Common) => string[];
  tune?: (c: Common, o: Opts) => Partial<import("./d-ci").Pipeline>;
  samples: [Record<string, string | number | boolean>, Record<string, string | number | boolean>];
  tags?: boolean;
  title: string;
  extra?: Pair;
}
export function gen(self: string, d: Def): GitTool {
  const options: GitOption[] = [
    ...(d.platform ? [] : [platformOpt()]),
    ...(d.stack ? [] : [stackOpt()]),
    branchOpt(),
    runtimeOpt(),
    prOpt(),
    ...(d.tags
      ? [tx("tags", "v*", "Tag pattern that triggers the pipeline (for example v*).", "លំនាំ tag ដែលបង្កឱ្យ pipeline ដំណើរការ (ឧទាហរណ៍ v*)។")]
      : []),
    ...(d.extraOptions ?? []),
  ];
  return tool({
    kh: d.kh,
    kind: "gen",
    subj: d.subj,
    extra: d.extra ?? [
      "The configuration is a starting point: commands assume the usual files of the stack (package-lock.json, pom.xml, requirements.txt). Secrets are referenced by name only. Validate the file with the platform's own linter before merging.",
      "ការកំណត់ជាចំណុចចាប់ផ្តើម៖ ពាក្យបញ្ជាសន្មតឯកសារទូទៅរបស់ stack (package-lock.json, pom.xml, requirements.txt)។ សម្ងាត់ត្រូវបានយោងតាមឈ្មោះប៉ុណ្ណោះ។ ត្រូវផ្ទៀងផ្ទាត់ឯកសារជាមួយ linter របស់វេទិកាមុន merge។",
    ],
    options,
    samples: d.samples,
    related: rel(self, CICD_ALL, 3).concat(["github-actions-workflow-generator", "gitlab-ci-cd-generator"]).slice(0, 5),
    refs: CI_REFS,
    run: (o) => {
      const c = readCommon(o, d.stack, d.platform);
      const p = pipelineOf(d.title, c.b, d.jobs(c, o), d.notes?.(c) ?? [], d.tune?.(c, o) ?? {});
      return emit(c.platform, renderPipeline(c.platform, p));
    },
  });
}

export const needsOf = (...ids: string[]): string[] => ids;
export const withDeploy = (c: Common, env: string, needs: string[], extra: Partial<Job> = {}): Job => {
  const sd = stackDef(c.b.stack, c.b.runtime);
  return { ...deployJob(c.deploy, env, needs, { branch: c.b.branch, hasArtifacts: sd.artifacts.length > 0 }), ...extra };
};

/** `develop=development,release/*=uat,main=production` into branch/environment pairs. */
export function branchMap(text: string): [string, string][] {
  const res: [string, string][] = [];
  for (const part of items(text)) {
    const [b, e] = part.split("=").map((s) => s.trim());
    if (!b || !e) invalid(`"${part}" must look like branch=environment`);
    res.push([refName(b, "branch"), ident(e.toLowerCase(), "environment", 30)]);
  }
  if (!res.length) invalid("give at least one branch=environment pair");
  if (res.length > 8) invalid("at most 8 environments");
  return res;
}
