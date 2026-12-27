/* Git CI/CD and Deployment Tools (agent D), part 1: test, build and deploy pipelines by branch, tag and environment. */
import { deployJob, buildJob, stackDef, testJob, type Job } from "../core/d-ci";
import { ident, items } from "../core/d-kit";
import { invalid, tx, type GitTool } from "../core/c-kit";
import { branchMap, deployOpt, envOpt, gen, needsOf, withDeploy } from "../core/d-cicd-kit";
import { cicdMoreTools } from "./cicd-more";

const base: Record<string, GitTool> = {
  "git-ci-cd-workflow-generator": gen("git-ci-cd-workflow-generator", {
    kh: "កម្មវិធីបង្កើត workflow CI/CD សម្រាប់ Git",
    subj: [
      "a CI/CD workflow (test and build) for the platform and stack you choose",
      "workflow CI/CD (test និង build) សម្រាប់វេទិកា និង stack ដែលអ្នកជ្រើស",
    ],
    title: "CI",
    jobs: (c) => [testJob(c.b.stack, c.b.runtime), buildJob(c.b.stack, c.b.runtime, needsOf("test"))],
    samples: [
      { platform: "github", stack: "node" },
      { platform: "gitlab", stack: "maven", runtime: "21", branch: "develop", pr: false },
    ],
  }),
  "git-build-pipeline-generator": gen("git-build-pipeline-generator", {
    kh: "កម្មវិធីបង្កើត pipeline build សម្រាប់ Git",
    subj: [
      "a build pipeline that compiles the project and keeps the build output as an artifact",
      "pipeline build ដែល compile គម្រោង ហើយរក្សាលទ្ធផល build ជា artifact",
    ],
    title: "Build",
    jobs: (c) => [buildJob(c.b.stack, c.b.runtime)],
    samples: [
      { platform: "github", stack: "nextjs" },
      { platform: "bitbucket", stack: "gradle", runtime: "17" },
    ],
  }),
  "git-test-pipeline-generator": gen("git-test-pipeline-generator", {
    kh: "កម្មវិធីបង្កើត pipeline test សម្រាប់ Git",
    subj: [
      "a test pipeline that installs dependencies and runs lint and tests on every push and pull request",
      "pipeline test ដែល install dependencies ហើយរត់ lint និង test រាល់ push និង pull request",
    ],
    title: "Tests",
    jobs: (c) => [testJob(c.b.stack, c.b.runtime)],
    samples: [
      { platform: "github", stack: "python" },
      { platform: "azure", stack: "maven", runtime: "17", pr: true },
    ],
  }),
  "git-deployment-pipeline-generator": gen("git-deployment-pipeline-generator", {
    kh: "កម្មវិធីបង្កើត pipeline deploy សម្រាប់ Git",
    subj: [
      "a test, build and deploy pipeline with an environment and a secret-based deploy job",
      "pipeline test, build និង deploy ជាមួយបរិស្ថាន និង job deploy ដែលប្រើ secret",
    ],
    title: "Deploy",
    extraOptions: [deployOpt(), envOpt("production")],
    jobs: (c) => [
      testJob(c.b.stack, c.b.runtime),
      buildJob(c.b.stack, c.b.runtime, needsOf("test")),
      withDeploy(c, c.env, needsOf("build")),
    ],
    notes: (c) => [`The deploy job uses the "${c.env}" environment. Add required reviewers on that environment for production.`],
    samples: [
      { platform: "github", stack: "node", deploy: "compose-ssh", environment: "production" },
      { platform: "gitlab", stack: "spring-boot-maven", deploy: "kubectl", environment: "staging" },
    ],
  }),
  "git-branch-based-deployment-generator": gen("git-branch-based-deployment-generator", {
    kh: "កម្មវិធីបង្កើតការ deploy តាម branch សម្រាប់ Git",
    subj: [
      "a pipeline that deploys each branch to its own environment (develop to development, main to production)",
      "pipeline ដែល deploy branch នីមួយៗទៅបរិស្ថានរបស់វា (develop ទៅ development, main ទៅ production)",
    ],
    title: "Branch deployments",
    extraOptions: [
      tx(
        "map",
        "develop=development,main=production",
        "Branch to environment pairs, separated by commas (branch=environment).",
        "គូ branch ទៅបរិស្ថាន ផ្តាច់ដោយក្បៀស (branch=environment)។",
      ),
      deployOpt(),
    ],
    jobs: (c, o) => {
      const pairs = branchMap(o.str("map", "develop=development,main=production") ?? "");
      const sd = stackDef(c.b.stack, c.b.runtime);
      return [
        testJob(c.b.stack, c.b.runtime),
        buildJob(c.b.stack, c.b.runtime, needsOf("test")),
        ...pairs.map(([b, e]) => ({
          ...deployJob(c.deploy, e, needsOf("build"), { branch: b, hasArtifacts: sd.artifacts.length > 0, manual: e === "production" }),
        })),
      ];
    },
    samples: [
      { platform: "gitlab", stack: "node" },
      { platform: "github", stack: "python", map: "develop=development,release=uat,main=production", deploy: "script" },
    ],
  }),
  "git-tag-based-deployment-generator": gen("git-tag-based-deployment-generator", {
    kh: "កម្មវិធីបង្កើតការ deploy តាម tag សម្រាប់ Git",
    subj: [
      "a pipeline that builds and deploys only when a version tag such as v1.2.3 is pushed",
      "pipeline ដែល build និង deploy តែនៅពេល push tag ជំនាន់ដូចជា v1.2.3",
    ],
    title: "Tag deployments",
    tags: true,
    extraOptions: [deployOpt(), envOpt("production")],
    jobs: (c) => {
      const sd = stackDef(c.b.stack, c.b.runtime);
      return [
        testJob(c.b.stack, c.b.runtime),
        { ...buildJob(c.b.stack, c.b.runtime, needsOf("test")), tag: c.b.tags ?? "v*" },
        {
          ...deployJob(c.deploy, c.env, needsOf("build"), { tag: c.b.tags ?? "v*", hasArtifacts: sd.artifacts.length > 0 }),
          branch: undefined,
        },
      ];
    },
    notes: () => [
      "Protect the tag pattern (GitLab: protected tags, GitHub: tag rulesets) so that only maintainers can create release tags.",
    ],
    samples: [
      { platform: "github", stack: "maven", tags: "v*" },
      { platform: "gitlab", stack: "docker", tags: "release-*", environment: "production" },
    ],
  }),
  "git-environment-based-deployment-generator": gen("git-environment-based-deployment-generator", {
    kh: "កម្មវិធីបង្កើតការ deploy តាមបរិស្ថានសម្រាប់ Git",
    subj: [
      "a pipeline that promotes a build through environments in order (development, uat, production)",
      "pipeline ដែលដំឡើងកំណែ build តាមបរិស្ថានតាមលំដាប់ (development, uat, production)",
    ],
    title: "Environment promotion",
    extraOptions: [
      tx(
        "environments",
        "development,uat,production",
        "Environments in promotion order, separated by commas. The last one needs a manual approval.",
        "បរិស្ថានតាមលំដាប់ផ្សព្វផ្សាយ ផ្តាច់ដោយក្បៀស។ ចុងក្រោយត្រូវការការអនុម័តដោយដៃ។",
      ),
      deployOpt(),
    ],
    jobs: (c, o) => {
      const envs = items(o.str("environments", "development,uat,production") ?? "").map((e) => ident(e.toLowerCase(), "environment", 30));
      if (envs.length < 1 || envs.length > 6) invalid("give between 1 and 6 environments");
      const sd = stackDef(c.b.stack, c.b.runtime);
      const jobs: Job[] = [testJob(c.b.stack, c.b.runtime), buildJob(c.b.stack, c.b.runtime, needsOf("test"))];
      envs.forEach((e, i) =>
        jobs.push(
          deployJob(c.deploy, e, i === 0 ? needsOf("build") : needsOf(`deploy-${envs[i - 1]}`), {
            branch: c.b.branch,
            hasArtifacts: sd.artifacts.length > 0,
            manual: i === envs.length - 1 && envs.length > 1,
          }),
        ),
      );
      return jobs;
    },
    samples: [
      { platform: "gitlab", stack: "node" },
      { platform: "azure", stack: "python", environments: "staging,production", deploy: "script" },
    ],
  }),
};

const envTool = (
  self: string,
  kh: string,
  env: string,
  en: string,
  khs: string,
  manual: boolean,
  samples: [Record<string, string | number | boolean>, Record<string, string | number | boolean>],
): GitTool =>
  gen(self, {
    kh,
    subj: [en, khs],
    title: `Deploy ${env}`,
    extraOptions: [deployOpt()],
    jobs: (c) => {
      const sd = stackDef(c.b.stack, c.b.runtime);
      return [
        testJob(c.b.stack, c.b.runtime),
        buildJob(c.b.stack, c.b.runtime, needsOf("test")),
        deployJob(c.deploy, env, needsOf("build"), { branch: c.b.branch, hasArtifacts: sd.artifacts.length > 0, manual }),
      ];
    },
    notes: () =>
      manual
        ? [
            "Production deploy is manual: it waits for a person to start it (GitLab: manual job, Azure/GitHub: required reviewers on the environment).",
          ]
        : [],
    samples,
  });

const more: Record<string, GitTool> = {
  "git-development-deployment-generator": envTool(
    "git-development-deployment-generator",
    "កម្មវិធីបង្កើតការ deploy ទៅបរិស្ថាន development",
    "development",
    "a pipeline that deploys every successful build of the branch to the development environment",
    "pipeline ដែល deploy រាល់ build ជោគជ័យនៃ branch ទៅបរិស្ថាន development",
    false,
    [
      { platform: "github", stack: "node", branch: "develop" },
      { platform: "gitlab", stack: "spring-boot-gradle", branch: "develop", deploy: "script" },
    ],
  ),
  "git-uat-deployment-generator": envTool(
    "git-uat-deployment-generator",
    "កម្មវិធីបង្កើតការ deploy ទៅបរិស្ថាន UAT",
    "uat",
    "a pipeline that deploys release builds to the UAT environment for acceptance testing",
    "pipeline ដែល deploy build ចេញផ្សាយទៅបរិស្ថាន UAT សម្រាប់ការធ្វើតេស្តទទួលយក",
    false,
    [
      { platform: "github", stack: "nextjs", branch: "release" },
      { platform: "azure", stack: "maven", branch: "release", deploy: "kubectl" },
    ],
  ),
  "git-production-deployment-generator": envTool(
    "git-production-deployment-generator",
    "កម្មវិធីបង្កើតការ deploy ទៅបរិស្ថាន production",
    "production",
    "a production deployment pipeline with a manual approval step and a protected environment",
    "pipeline deploy ទៅ production ជាមួយជំហានអនុម័តដោយដៃ និងបរិស្ថានដែលការពារ",
    true,
    [
      { platform: "gitlab", stack: "node" },
      { platform: "github", stack: "python", deploy: "script" },
    ],
  ),
  "git-deployment-approval-workflow-generator": gen("git-deployment-approval-workflow-generator", {
    kh: "កម្មវិធីបង្កើត workflow អនុម័តការ deploy",
    subj: [
      "a deployment workflow where staging deploys automatically and production waits for an approval",
      "workflow deploy ដែល staging deploy ដោយស្វ័យប្រវត្តិ ហើយ production រង់ចាំការអនុម័ត",
    ],
    title: "Deploy with approval",
    extraOptions: [deployOpt()],
    jobs: (c) => {
      const sd = stackDef(c.b.stack, c.b.runtime);
      const a = sd.artifacts.length > 0;
      return [
        testJob(c.b.stack, c.b.runtime),
        buildJob(c.b.stack, c.b.runtime, needsOf("test")),
        deployJob(c.deploy, "staging", needsOf("build"), { branch: c.b.branch, hasArtifacts: a }),
        deployJob(c.deploy, "production", needsOf("deploy-staging"), { branch: c.b.branch, hasArtifacts: a, manual: true }),
      ];
    },
    notes: () => [
      "Approval is configured outside the file: GitHub environment 'production' > Required reviewers; Azure Pipelines environment > Approvals and checks; GitLab protected environment with 'Required approvals'; Jenkins uses the `input` step; Bitbucket uses a manual trigger plus deployment permissions.",
    ],
    samples: [
      { platform: "github", stack: "node" },
      { platform: "jenkins", stack: "maven", runtime: "17" },
    ],
  }),
  "git-docker-build-pipeline-generator": gen("git-docker-build-pipeline-generator", {
    kh: "កម្មវិធីបង្កើត pipeline build Docker សម្រាប់ Git",
    subj: [
      "a pipeline that builds a Docker image and pushes it to the registry of the platform",
      "pipeline ដែល build រូបភាព Docker ហើយ push ទៅ registry របស់វេទិកា",
    ],
    title: "Docker image",
    stack: "docker",
    extraOptions: [tx("image", "app", "Image name (repository path without registry).", "ឈ្មោះរូបភាព (ផ្លូវ repository ដោយគ្មាន registry)។")],
    jobs: (c, o) => {
      const image = ident((o.str("image", "app") ?? "app").toLowerCase(), "image", 80);
      const p = c.platform;
      const login: Record<string, string[]> = {
        github: [
          "IMAGE=\"ghcr.io/$(echo \"$GITHUB_REPOSITORY\" | tr '[:upper:]' '[:lower:]')\"",
          'echo "$GITHUB_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin',
        ],
        gitlab: [
          'IMAGE="$CI_REGISTRY_IMAGE"',
          'echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"',
        ],
      };
      const lines = login[p] ?? [
        `IMAGE="$REGISTRY/${image}"`,
        'echo "$REGISTRY_TOKEN" | docker login "$REGISTRY" -u "$REGISTRY_USER" --password-stdin',
      ];
      const sha =
        p === "github" || p === "gitea" || p === "forgejo"
          ? "$GITHUB_SHA"
          : p === "gitlab"
            ? "$CI_COMMIT_SHA"
            : p === "bitbucket"
              ? "$BITBUCKET_COMMIT"
              : p === "azure"
                ? "$BUILD_SOURCEVERSION"
                : "$GIT_COMMIT";
      const script = [[...lines, `docker build -t "$IMAGE:${sha}" .`, `docker push "$IMAGE:${sha}"`].join("\n")];
      const secrets = p === "github" ? ["GITHUB_TOKEN"] : p === "gitlab" ? [] : ["REGISTRY_USER", "REGISTRY_TOKEN"];
      return [
        {
          id: "docker-image",
          title: "Build and push image",
          stage: "release",
          needs: [],
          toolchain: false,
          docker: true,
          script,
          secrets,
          env: (p === "github" || p === "gitlab" ? {} : { REGISTRY: "registry.example.com" }) as Record<string, string>,
          branch: c.b.branch,
        },
      ];
    },
    notes: () => [
      "The image is tagged with the commit SHA (immutable). Add a release tag or `latest` only from a protected branch or tag job.",
    ],
    samples: [
      { platform: "github", image: "app" },
      { platform: "bitbucket", image: "team/app", branch: "main" },
    ],
  }),
  "git-docker-compose-deployment-generator": gen("git-docker-compose-deployment-generator", {
    kh: "កម្មវិធីបង្កើតការ deploy Docker Compose សម្រាប់ Git",
    subj: [
      "a pipeline that deploys with docker compose over SSH using secrets and a pinned host key",
      "pipeline ដែល deploy ដោយ docker compose តាម SSH ដោយប្រើ secret និង host key ដែលបានកំណត់",
    ],
    title: "Compose deploy",
    stack: "docker",
    extraOptions: [envOpt("production")],
    jobs: (c) => [{ ...deployJob("compose-ssh", c.env, [], { branch: c.b.branch, manual: c.env === "production" }), downloads: false }],
    notes: (c) => [
      `Secrets: ${c.env.toUpperCase()}_DEPLOY_HOST, _DEPLOY_USER, _DEPLOY_SSH_KEY (a dedicated deploy key, never your personal key) and _DEPLOY_KNOWN_HOSTS (the server's host key line, verified out of band).`,
      "StrictHostKeyChecking stays on: the pipeline refuses to connect to a host whose key does not match the pinned one.",
    ],
    samples: [
      { platform: "github", environment: "production" },
      { platform: "gitlab", environment: "staging", branch: "develop" },
    ],
  }),
};

export const cicdTools: Record<string, GitTool> = { ...base, ...more, ...cicdMoreTools };
