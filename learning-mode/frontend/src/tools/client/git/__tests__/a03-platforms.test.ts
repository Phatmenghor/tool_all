/* A03: GitLab, GitHub and other platform generators against their CI/YAML keyword references, REST API docs and CLI manuals. */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });
const gl = { host: "https://gl.test", project: "grp/app" };
const P = "https://gl.test/api/v4/projects/grp%2Fapp";

const rows: Row[] = [
  ["gitlab-repository-configuration-generator", { ...gl, defaultBranch: "trunk", mergeMethod: "ff", squash: "always", pipelineMustSucceed: true, threadsResolved: true, removeSource: true }, "", [h(P), h("default_branch"), h("trunk"), h("merge_method"), h("squash_option"), h("always"), h("only_allow_merge_if_pipeline_succeeds"), h("only_allow_merge_if_all_discussions_are_resolved"), h("remove_source_branch_after_merge")]],
  ["gitlab-repository-url-parser", {}, "git@gitlab.com:acme/platform/api.git\nhttps://gitlab.com/acme/web.git", [h("acme/platform"), h("api"), h("web"), h("gitlab.com")]],
  ["gitlab-cli-command-generator", { action: "mr-create", title: "T one", branch: "main" }, "", [h("glab mr create"), h("--target-branch main"), h("T one")]],
  ["gitlab-api-request-generator", { ...gl, action: "create-branch", branch: "main", source: "feature/x" }, "", [h("POST"), h(`${P}/repository/branches`), h("feature/x"), h("PRIVATE-TOKEN")]],
  ["gitlab-ci-cd-pipeline-analyzer", {}, "stages: [build, test]\nbuild-j:\n  stage: build\n  image: node:latest\n  script: [make]\ntest-j:\n  stage: test\n  script: [make t]\n", [h("build-j"), h("test-j"), h("latest")]],
  ["gitlab-ci-cd-yaml-formatter", { sort: false }, "test:\n    script:   [npm test]\nstages: [test]\n", ["test:", "script: [ npm test ]", "stages: [ test ]"]],
  ["gitlab-ci-cd-job-generator", { name: "j1", stage: "s1", image: "alpine:3.20", script: "make a\nmake b", tags: "linux", artifacts: "out/", needs: "j0", branch: "trunk" }, "", ["j1:", "stage: s1", "image: alpine:3.20", "- make a", "- make b", "- linux", "- out/", "- j0", h("$CI_COMMIT_BRANCH"), h("trunk")]],
  ["gitlab-ci-cd-stage-generator", { stages: "aa,bb", image: "alpine:3.20" }, "", ["stages:", "- aa", "- bb", h("stage: aa"), h("stage: bb"), h("alpine:3.20")]],
  ["gitlab-ci-cd-rules-generator", { preset: "tags-only" }, "", [h("rules:"), h("$CI_COMMIT_TAG")]],
  ["gitlab-ci-cd-workflow-rules-generator", { tags: true, schedule: true, name: "N1" }, "", ["workflow:", h("rules:"), h("merge_request_event"), h("$CI_COMMIT_TAG"), h("schedule"), h("N1")]],
  ["gitlab-ci-cd-variable-configuration-generator", { global: true }, "NODE_ENV=production|Runtime mode\nAPP_PORT=8080", ["variables:", h("NODE_ENV"), h("production"), h("description: Runtime mode"), h("APP_PORT")]],
  ["gitlab-ci-cd-cache-configuration-generator", { preset: "npm", policy: "pull" }, "", ["cache:", h("files:"), h("package-lock.json"), h(".npm/"), h("policy: pull")]],
  ["gitlab-ci-cd-artifact-configuration-generator", { paths: "dist/", expireIn: "3 days", when: "always", junit: "r.xml" }, "", ["artifacts:", "- dist/", "expire_in: 3 days", "when: always", "reports:", h("junit: r.xml")]],
  ["gitlab-ci-cd-environment-generator", { name: "stg", url: "https://s.test", tier: "staging", autoStop: "2 days" }, "", ["environment:", "name: stg", "url: https://s.test", "deployment_tier: staging", "auto_stop_in: 2 days"]],
  ["gitlab-ci-cd-manual-approval-generator", { environment: "production", branch: "trunk", blocking: true }, "", [h("when: manual"), h("allow_failure: false"), h("name: production"), h("trunk")]],
  ["gitlab-ci-cd-scheduled-pipeline-generator", { ...gl, cron: "5 4 * * 1", timezone: "UTC", branch: "trunk", description: "D9" }, "", [h(`${P}/pipeline_schedules`), h("5 4 * * 1"), h("cron_timezone"), h("trunk"), h("D9"), h('$CI_PIPELINE_SOURCE == "schedule"')]],
  ["gitlab-ci-cd-child-pipeline-generator", { mode: "static", file: "ci/c.yml", strategy: "depend" }, "", ["trigger:", "include: ci/c.yml", "strategy: depend"]],
  ["gitlab-ci-cd-multi-project-pipeline-generator", { downstream: "g/down", branch: "trunk", strategy: "depend" }, "", ["trigger:", "project: g/down", "branch: trunk", "strategy: depend"]],
  ["gitlab-ci-cd-include-configuration-generator", { type: "project", path: "/t/b.yml", project: "g/tpl", ref: "v2.0.0" }, "", ["include:", h("project: g/tpl"), h("ref: v2.0.0"), h("file: /t/b.yml")]],
  ["gitlab-runner-configuration-generator", { host: "https://gl.test", name: "r1", concurrent: 7, executor: "docker" }, "", ["concurrent = 7", "[[runners]]", h('name = "r1"'), h('url = "https://gl.test"'), h('executor = "docker"'), h("[runners.docker]")]],
  ["gitlab-runner-registration-command-generator", { host: "https://gl.test", executor: "docker", image: "alpine:3.20", description: "rr" }, "", [h("gitlab-runner register"), h("--non-interactive"), h("--url"), h("https://gl.test"), h("--token"), h("--executor"), h("--docker-image"), h("alpine:3.20"), n("--registration-token")]],
  ["gitlab-docker-runner-configuration-generator", { host: "https://gl.test", name: "r2", concurrent: 2, image: "alpine:3.20", dind: true }, "", [h('executor = "docker"'), h('image = "alpine:3.20"'), h("privileged = true")]],
  ["gitlab-shell-runner-configuration-generator", { host: "https://gl.test", name: "r3", concurrent: 2 }, "", [h('executor = "shell"'), h('name = "r3"'), "concurrent = 2"]],
  // access levels: 0 no one, 30 developer, 40 maintainer, 60 admin
  ["gitlab-protected-branch-generator", { ...gl, branch: "trunk", push: "no-one", merge: "maintainer" }, "", [h(`${P}/protected_branches`), h("trunk"), h("push_access_level"), h("merge_access_level"), h("=0"), h("=40")]],
  ["gitlab-protected-tag-generator", { ...gl, pattern: "v*", create: "developer" }, "", [h(`${P}/protected_tags`), h("v*"), h("create_access_level"), h("30")]],
  ["gitlab-merge-request-template-generator", { checks: "C one\nC two", labels: "lbl-z", squash: true }, "", ["- [ ] C one", "- [ ] C two", h('/label ~"lbl-z"')]],
  ["gitlab-merge-request-approval-rule-generator", { ...gl, name: "Rule Z", approvals: 2, userIds: "12,34" }, "", [h(`${P}/approval_rules`), h("Rule Z"), h("approvals_required"), h("2"), h("user_ids"), h("12"), h("34")]],
  ["gitlab-codeowners-generator", {}, "* @acme/all\n[Docs] | docs/ | @acme/writers", ["* @acme/all", "[Docs]", "docs/ @acme/writers"]],
  ["gitlab-webhook-configuration-generator", { ...gl, url: "https://hk.test/x", events: "push,merge_requests" }, "", [h(`${P}/hooks`), h("https://hk.test/x"), h("push_events"), h("merge_requests_events")]],
  ["gitlab-repository-migration-planner", { from: "github", source: "https://github.com/a/b.git", target: "git@gl.test:a/b.git", lfs: true }, "", [h("git clone --mirror https://github.com/a/b.git"), h("git@gl.test:a/b.git"), h("git lfs fetch --all")]],
  ["gitlab-backup-command-generator", { install: "docker", container: "gl1", skip: "registry" }, "", [h("docker exec"), h("gl1"), h("gitlab-backup create"), h("SKIP=registry"), h("gitlab-secrets.json")]],
  ["gitlab-restore-command-generator", { install: "omnibus", backup: "1700000000_2026_01_15_17.0.0", confirm: true }, "", [h("gitlab-ctl stop puma"), h("gitlab-ctl stop sidekiq"), h("gitlab-backup restore BACKUP=1700000000_2026_01_15_17.0.0"), h("gitlab-ctl reconfigure")]],
  ["gitlab-pipeline-troubleshooting-tool", { host: "gitlab.com" }, "This job is stuck because the project doesn't have any runners online assigned to it", [h("runner"), h("tag")]],

  ["github-repository-configuration-generator", { owner: "o1", repo: "r1", description: "D1", merge: "squash", deleteBranch: true, wiki: false, projects: false, topics: "aa, bb" }, "", [h("gh repo edit o1/r1"), h("--enable-squash-merge"), h("--enable-merge-commit=false"), h("--delete-branch-on-merge"), h("--enable-wiki=false"), h("--add-topic")]],
  ["github-repository-url-parser", {}, "git@github.com:o2/r2.git", [h("o2"), h("r2"), h("https://github.com/o2/r2")]],
  ["github-cli-command-generator", { task: "pr-merge", number: 42, owner: "o1", repo: "r1" }, "", [h("gh pr merge 42")]],
  ["github-api-request-generator", { method: "POST", path: "/repos/o/r/issues", body: '{"title":"t"}' }, "", [h("-X POST"), h("https://api.github.com/repos/o/r/issues"), h("Accept: application/vnd.github+json"), h("X-GitHub-Api-Version"), h('"title":"t"')]],
  ["github-actions-workflow-analyzer", {}, "name: c\non:\n  pull_request_target:\njobs:\n  j1:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n      - run: echo ${{ github.event.pull_request.title }}\n", [h("pull_request_target"), h("github.event.pull_request.title")]],
  ["github-actions-environment-generator", { environment: "prod-x", url: "https://p.test", main: "trunk" }, "", [h("environment:"), h("name: prod-x"), h("url: https://p.test"), h("trunk")]],
  ["github-actions-secret-reference-generator", { names: "TOK_A, TOK_B", scope: "environment", environment: "stg" }, "", [h("gh secret set TOK_A --env stg"), h("${{ secrets.TOK_A }}"), h("${{ secrets.TOK_B }}")]],
  ["github-actions-matrix-configuration-generator", { runtime: "node", versions: "18, 20", os: "ubuntu-latest, windows-latest", failFast: false }, "", [h("strategy:"), h("fail-fast: false"), h("matrix:"), h("windows-latest"), h("actions/setup-node@"), h("${{ matrix.os }}")]],
  ["github-actions-cache-configuration-generator", { manager: "pip" }, "", [h("actions/cache@"), h("~/.cache/pip"), h("hashFiles("), h("restore-keys:")]],
  ["github-actions-artifact-configuration-generator", { name: "n1", path: "out/", retention: 9, missing: "warn" }, "", [h("actions/upload-artifact@"), h("actions/download-artifact@"), h("name: n1"), h("path: out/"), h("retention-days: 9"), h("if-no-files-found: warn")]],
  ["github-actions-deployment-workflow-generator", { environment: "production", trigger: "tag", cloud: "aws", command: "./d.sh" }, "", [h("tags:"), h("environment:"), h("id-token: write"), h("aws-actions/configure-aws-credentials@"), h("./d.sh")]],
  ["github-actions-reusable-workflow-generator", { name: "rw", input: "node-version", secret: "NPM_TOKEN" }, "", [h("workflow_call:"), h("inputs:"), h("node-version:"), h("secrets:"), h("NPM_TOKEN"), h("uses: "), h("${{ inputs.node-version }}")]],
  ["github-branch-protection-rule-generator", { owner: "o", repo: "r", main: "trunk", approvals: 2, checks: "build", admins: true, signed: true }, "", [h("repos/o/r/branches/trunk/protection"), h('"required_approving_review_count": 2'), h('"enforce_admins": true'), h('"build"'), h("required_signatures")]],
  ["github-repository-ruleset-generator", { owner: "o", repo: "r", target: "tag", pattern: "refs/tags/v*", enforcement: "active", approvals: 1 }, "", [h("repos/o/r/rulesets"), h('"target": "tag"'), h('"enforcement": "active"'), h('"include"'), h("refs/tags/v*")]],
  ["github-pull-request-template-generator", { style: "security", screenshots: false }, "", [h("- [ ]"), h("ecur"), n("Screenshot")]],
  ["github-issue-template-generator", { kind: "bug", labels: "lab-q" }, "", [h("name:"), h("description:"), h("body:"), h("lab-q"), h("type: textarea"), h("blank_issues_enabled")]],
  ["github-dependabot-configuration-generator", { ecosystems: "npm, docker", directory: "/a", interval: "daily", group: true, limit: 7 }, "", ["version: 2", "updates:", h("package-ecosystem: npm"), h("package-ecosystem: docker"), h("directory: /a"), h("interval: daily"), h("open-pull-requests-limit: 7"), h("groups:")]],
  ["github-codeql-workflow-generator", { languages: "go, python", main: "trunk", queries: "security-extended" }, "", [h("github/codeql-action/init@"), h("github/codeql-action/analyze@"), h("security-events: write"), h("queries: security-extended"), h("trunk"), h("go"), h("python")]],
  ["github-pages-deployment-generator", { site: "node", dir: "pub", main: "trunk" }, "", [h("pages: write"), h("id-token: write"), h("actions/upload-pages-artifact@"), h("actions/deploy-pages@"), h("path: pub"), h("trunk")]],
  ["github-release-workflow-generator", { tagPattern: "v*.*.*", assets: "out/*", prerelease: true }, "", [h("v*.*.*"), h("contents: write"), h("gh release create"), h("--prerelease"), h("out/*"), h("--generate-notes")]],
  ["github-readme-generator", { owner: "o", repo: "r9", tagline: "Tag L", license: "MIT", install: "make i", usage: "make u" }, "", ["# r9", h("Tag L"), h("make i"), h("make u"), h("MIT"), h("https://github.com/o/r9")]],
  ["github-badge-generator", { owner: "o", repo: "r", workflow: "t.yml", branch: "trunk" }, "", [h("https://github.com/o/r/actions/workflows/t.yml/badge.svg?branch=trunk"), h("https://img.shields.io/github/license/o/r")]],
  ["github-repository-migration-planner", { source: "bitbucket", lfs: true, submodules: true }, "", [h("git clone --mirror"), h("git push --mirror"), h("git lfs fetch --all"), h(".gitmodules")]],

  ["bitbucket-repository-configuration-generator", { workspace: "ws", repo: "r", mainBranch: "trunk", private: true, description: "d" }, "", [h("https://api.bitbucket.org/2.0/repositories/ws/r"), h('"is_private":true'), h("--request PUT"), h('"mainbranch":{"type":"branch","name":"trunk"}')]],
  ["bitbucket-pipeline-generator", { stack: "python", branch: "trunk" }, "", [h("image: python:"), h("pipelines:"), h("- step:"), h("trunk:"), h("pip install")]],
  ["bitbucket-pipeline-validator", {}, "image: node:22\npipelines:\n  default:\n    - step:\n        name: Test\n", [h("script")]],
  ["bitbucket-pull-request-template-generator", { checks: "K1; K2", ticket: "AB-9" }, "", [h("- [ ] K1"), h("- [ ] K2"), h("AB-9")]],
  ["bitbucket-branch-restriction-generator", { workspace: "ws", repo: "r", pattern: "trunk", approvals: 2, builds: true }, "", [h("repositories/ws/r/branch-restrictions"), h("require_approvals_to_merge"), h("require_passing_builds_to_merge"), h('"pattern":"trunk"'), h('"value":2')]],
  ["azure-devops-repository-configuration-generator", { organization: "https://dev.azure.com/o1", project: "P1", repo: "R1", defaultBranch: "trunk" }, "", ["az devops configure --defaults organization=https://dev.azure.com/o1 project=P1", "az repos create --name R1", "az repos update --repository R1 --default-branch refs/heads/trunk"]],
  ["azure-devops-pipeline-generator", { stack: "maven", branch: "trunk" }, "", [h("trigger:"), h("trunk"), h("vmImage:"), h("mvn")]],
  ["azure-devops-branch-policy-generator", { repoId: "rid-1", branch: "trunk", reviewers: 3, buildId: "55", squashOnly: true }, "", [h("az repos policy approver-count create"), h("--minimum-approver-count 3"), h("--branch trunk"), h("--repository-id rid-1"), h("az repos policy build create"), h("--build-definition-id 55"), h("--blocking true"), h("--enabled true"), h("az repos policy merge-strategy create")]],
  ["azure-devops-pull-request-template-generator", { checks: "K1; K2", ticket: "AB-9" }, "", [h("- [ ] K1"), h("AB-9"), h(".azuredevops/pull_request_template.md")]],
  ["gitea-repository-configuration-generator", { host: "https://g.test", owner: "o", repo: "r", defaultBranch: "trunk", squash: true, rebase: false, approvals: 2 }, "", [h("https://g.test/api/v1/repos/o/r"), h('"default_branch"'), h('"allow_squash_merge":true'), h('"allow_rebase":false'), h('"required_approvals":2'), h("branch_protections")]],
  ["forgejo-repository-configuration-generator", { host: "https://f.test", owner: "o", repo: "r", defaultBranch: "trunk", approvals: 1 }, "", [h("https://f.test/api/v1/repos/o/r"), h('"default_branch"'), h("branch_protections")]],
  ["gitea-actions-workflow-generator", { stack: "node", branch: "trunk" }, "", [h(".gitea/workflows/"), h("runs-on:"), h("trunk"), h("npm ci")]],
  ["forgejo-actions-workflow-generator", { stack: "python", branch: "trunk" }, "", [h(".forgejo/workflows/"), h("runs-on:"), h("trunk"), h("pip install")]],
  ["gerrit-git-workflow-generator", { host: "g.test", port: 29418, project: "a/w", branch: "trunk", topic: "tp", user: "u1" }, "", [h("ssh://u1@g.test:29418/a/w"), h("git push origin HEAD:refs/for/trunk%topic=tp"), h("commit-msg"), h("git commit --amend")]],
  ["git-platform-migration-planner", { from: "gerrit", to: "github", source: "ssh://u@g.test:29418/a", target: "git@github.com:a/b.git", lfs: false }, "", [h("git clone --mirror ssh://u@g.test:29418/a"), h("git@github.com:a/b.git")]],
  ["git-platform-comparison-tool", { platforms: "github,gitlab", format: "markdown" }, "", [h("GitHub"), h("GitLab"), h("|"), n("Bitbucket")]],
];

describe("A03 git platform tools", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
