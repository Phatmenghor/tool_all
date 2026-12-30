/* A03: CI/CD generators (each provider's YAML keywords and the stack's own build commands), Git signing/hardening commands. */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const b = { branch: "trunk" };
const gha = (extra: object = {}) => ({ platform: "github", stack: "node", ...b, ...extra });

const rows: Row[] = [
  [
    "git-ci-cd-workflow-generator",
    gha({ pr: true }),
    "",
    ["on:", "push:", "pull_request:", h("trunk"), h("actions/checkout@"), h("actions/setup-node@"), h("npm ci"), h("npm test")],
  ],
  [
    "git-build-pipeline-generator",
    { platform: "gitlab", stack: "nextjs", ...b },
    "",
    [h("image: node:"), h("npm ci"), h("npm run build"), h("trunk")],
  ],
  ["git-test-pipeline-generator", gha({ stack: "python" }), "", [h("actions/setup-python@"), h("pip install"), h("pytest")]],
  [
    "git-deployment-pipeline-generator",
    gha({ deploy: "compose-ssh", environment: "stg-e" }),
    "",
    [h("environment: stg-e"), h("docker compose"), h("ssh"), h("needs:")],
  ],
  [
    "git-branch-based-deployment-generator",
    { platform: "gitlab", stack: "node", ...b, map: "develop=development,trunk=production" },
    "",
    [h("develop"), h("trunk"), h("development"), h("production"), h("$CI_COMMIT_BRANCH")],
  ],
  [
    "git-tag-based-deployment-generator",
    gha({ stack: "maven", tags: "rel-*" }),
    "",
    [h("tags:"), h("rel-*"), h("mvn -B"), h("environment:")],
  ],
  [
    "git-environment-based-deployment-generator",
    { platform: "gitlab", stack: "node", ...b, environments: "development,uat,production" },
    "",
    [h("name: development"), h("name: uat"), h("name: production"), h("when: manual")],
  ],
  ["git-development-deployment-generator", gha(), "", [h("environment: development"), h("trunk")]],
  ["git-uat-deployment-generator", gha(), "", [h("environment: uat"), h("trunk")]],
  ["git-production-deployment-generator", { platform: "gitlab", stack: "node", ...b }, "", [h("name: production"), h("when: manual")]],
  ["git-deployment-approval-workflow-generator", gha(), "", [h("environment: production"), h("reviewers")]],
  [
    "git-docker-build-pipeline-generator",
    { platform: "bitbucket", ...b, image: "img-d" },
    "",
    [h('IMAGE="$REGISTRY/img-d"'), h("docker login"), h("docker build"), h("docker push")],
  ],
  [
    "git-docker-compose-deployment-generator",
    { platform: "github", ...b, environment: "production" },
    "",
    [h("docker compose"), h("up -d"), h("environment: production")],
  ],
  [
    "git-spring-boot-pipeline-generator",
    { platform: "github", ...b, tool: "maven", runtime: "21" },
    "",
    [h("actions/setup-java@"), h('java-version: "21"'), h("mvn -B"), h("verify")],
  ],
  [
    "git-nextjs-pipeline-generator",
    { platform: "github", ...b, runtime: "22" },
    "",
    [h('node-version: "22"'), h("npm ci"), h("npm run build"), h("path: .next/")],
  ],
  ["git-nodejs-pipeline-generator", { platform: "gitlab", ...b, runtime: "20" }, "", [h("image: node:20"), h("npm ci"), h("npm test")]],
  [
    "git-python-pipeline-generator",
    { platform: "github", ...b, runtime: "3.12" },
    "",
    [h('python-version: "3.12"'), h("pip install"), h("pytest")],
  ],
  ["git-maven-pipeline-generator", { platform: "gitlab", ...b, runtime: "21" }, "", [h("image: maven:"), h("-21"), h("mvn -B")]],
  ["git-gradle-pipeline-generator", { platform: "github", ...b, runtime: "21" }, "", [h("./gradlew"), h('java-version: "21"')]],
  [
    "git-jenkins-pipeline-generator",
    { stack: "maven", ...b, runtime: "21" },
    "",
    ["pipeline {", h("stages {"), h("stage('"), h("mvn -B"), h("archiveArtifacts")],
  ],
  [
    "jenkinsfile-generator",
    { stack: "nextjs", ...b, agent: "label", label: "lab-9" },
    "",
    ["pipeline {", h("label 'lab-9'"), h("npm ci"), h("npm run build")],
  ],
  [
    "jenkinsfile-validator",
    {},
    "pipeline {\n  agent any\n  stages {\n    stage('Build') {\n      steps {\n        sh 'make'\n      }\n    }\n  }\n",
    [h("brace")],
  ],
  [
    "git-sonarqube-pipeline-generator",
    { platform: "github", stack: "maven", ...b, projectKey: "org_key", host: "https://sq.test" },
    "",
    [h("sonar.projectKey=org_key"), h("https://sq.test"), h("SONAR_TOKEN"), h("fetch-depth: 0")],
  ],
  [
    "git-security-scan-pipeline-generator",
    { platform: "github", stack: "node", ...b, severity: "CRITICAL" },
    "",
    [h("gitleaks"), h("trivy"), h("CRITICAL"), n("HIGH")],
  ],
  [
    "git-automated-release-pipeline-generator",
    { platform: "github", stack: "maven", ...b, tags: "v*" },
    "",
    [h("tags:"), h("v*"), h("gh release create"), h("contents: write")],
  ],
  [
    "git-deployment-rollback-generator",
    { platform: "github", ...b, environment: "production" },
    "",
    [h("workflow_dispatch"), h("inputs:"), h("environment: production")],
  ],
  [
    "gitops-workflow-generator",
    { platform: "github", ...b, configRepo: "git@g.test:a/cfg.git", overlay: "overlays/qa", image: "r.test/x" },
    "",
    [h("g.test"), h("overlays/qa"), h("kustomize edit set image"), h("r.test/x"), h("git push")],
  ],
  [
    "gitops-repository-structure-generator",
    { layout: "env-directories", apps: "web,api", environments: "dev,prd" },
    "",
    [h("web"), h("api"), h("base"), h("overlays"), h("dev"), h("prd"), h("kustomization.yaml")],
  ],
  [
    "argo-cd-gitops-configuration-generator",
    {
      name: "ap1",
      repo: "https://g.test/r.git",
      path: "apps/x",
      revision: "trunk",
      namespace: "ns9",
      project: "default",
      automated: true,
      prune: true,
      selfHeal: true,
    },
    "",
    [
      "apiVersion: argoproj.io/v1alpha1",
      "kind: Application",
      h("name: ap1"),
      h("repoURL: https://g.test/r.git"),
      h("path: apps/x"),
      h("targetRevision: trunk"),
      h("namespace: ns9"),
      "automated:",
      "prune: true",
      "selfHeal: true",
      h("server: https://kubernetes.default.svc"),
    ],
  ],
  [
    "flux-gitops-configuration-generator",
    { name: "fx", repo: "ssh://git@g.test/r.git", branch: "trunk", path: "./c/p", interval: "5m", prune: true },
    "",
    [
      "apiVersion: source.toolkit.fluxcd.io/v1",
      "kind: GitRepository",
      "apiVersion: kustomize.toolkit.fluxcd.io/v1",
      "kind: Kustomization",
      h("url: ssh://git@g.test/r.git"),
      h("branch: trunk"),
      h("path: ./c/p"),
      h("interval: 5m"),
      "prune: true",
      "sourceRef:",
    ],
  ],
  ["git-ci-cd-checklist-generator", { platform: "gitlab", docker: true, deploy: false }, "", [h("- [ ]"), h("image")]],

  [
    "git-gpg-signing-configuration-generator",
    { key: "3AA5C34371567BD2", scope: "global", signAll: true, signTags: true },
    "",
    [
      "git config --global user.signingkey 3AA5C34371567BD2",
      "git config --global commit.gpgsign true",
      "git config --global tag.gpgSign true",
      h("gpg --armor --export 3AA5C34371567BD2"),
    ],
  ],
  [
    "git-ssh-commit-signing-configuration-generator",
    { keyFile: "~/.ssh/k.pub", email: "d@x.test", scope: "global", allowed: "~/.config/git/as" },
    "",
    [
      "git config --global gpg.format ssh",
      h("git config --global user.signingkey"),
      h("git config --global gpg.ssh.allowedSignersFile"),
      h("d@x.test"),
    ],
  ],
  [
    "git-commit-signature-verification-generator",
    { range: "main..HEAD", count: 7 },
    "",
    [h("git verify-commit"), h("%G?"), h("main..HEAD")],
  ],
  ["git-tag-signature-verification-generator", { tag: "v2.1.0", pattern: "v2*" }, "", [h("git tag -v v2.1.0"), h("v2*")]],
  [
    "git-signed-commit-policy-generator",
    { main: "trunk", remote: "origin", strictness: "trusted" },
    "",
    [h("Require signed commits"), h("--format=%G?"), h("origin/trunk")],
  ],
  [
    "git-force-push-protection-configuration-generator",
    { where: "bare-repository", main: "trunk" },
    "",
    [h("receive.denyNonFastForwards true"), h("receive.denyDeletes true")],
  ],
  [
    "git-protected-tag-configuration-generator",
    { pattern: "rel-*", host: "gitlab" },
    "",
    [h("protected_tags"), h("rel-*"), h("create_access_level")],
  ],
  [
    "git-sensitive-file-removal-planner",
    { path: "cfg/secret.env", pushed: true },
    "",
    ["git rm --cached -- cfg/secret.env", h("Rotate first"), h("git add .gitignore")],
  ],
  [
    "git-history-secret-removal-planner",
    { host: "github", collaborators: 4, public: true },
    "",
    [h("ROTATE THE SECRET"), h("git clone --mirror"), h("git filter-repo"), h("refs/pull/*"), h("4 clone(s)")],
  ],
  [
    "git-credential-rotation-checklist-generator",
    { kind: "aws", pushed: true },
    "",
    [h("aws iam create-access-key / delete-access-key"), h("CloudTrail"), h("delete the old key"), h("it was pushed")],
  ],
  [
    "git-filter-repo-command-generator",
    { mode: "remove-path", path: "a/b.pem", remote: "origin", confirm: true },
    "",
    [h("git clone --mirror"), h("git filter-repo"), h("--invert-paths"), h("a/b.pem"), h("git push")],
  ],
  [
    "git-history-secret-scan-command-generator",
    { tool: "git", scope: "since", since: "2025-02-01", pattern: "AKIA[0-9A-Z]{16}" },
    "",
    [h("git log --all --since=2025-02-01"), h("--pickaxe-regex -S'AKIA[0-9A-Z]{16}'")],
  ],
  [
    "trufflehog-scan-command-generator",
    { source: "filesystem", target: "./src", verify: true, onlyVerified: true },
    "",
    [h("trufflehog filesystem"), h("./src"), h("--results=verified")],
  ],
  [
    "gitleaks-configuration-generator",
    { ruleId: "my-rule", regex: "zz_[0-9]{8}", allowPaths: "docs/.*", allowRegexes: "EXAMPLE" },
    "",
    ["[extend]", h("useDefault = true"), "[[rules]]", h('id = "my-rule"'), h("zz_[0-9]{8}"), h("docs/.*"), h("EXAMPLE")],
  ],
];

describe("A03 git ci/cd and signing", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
