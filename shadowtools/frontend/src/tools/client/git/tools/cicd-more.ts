/* Git CI/CD and Deployment Tools (agent D), part 2: stack pipelines, Jenkins, scans, releases, rollback, GitOps and the checklist. */
import { buildJob, deployJob, stackDef, testJob, type Job } from "../core/d-ci";
import {
  CICD_ALL,
  CI_REFS,
  branchOpt,
  deployOpt,
  emit,
  envOpt,
  gen,
  needsOf,
  platformOpt,
  readCommon,
  runtimeOpt,
  withDeploy,
} from "../core/d-cicd-kit";
import { ident, items, maskSecrets, noCredUrl, oneLine, rel, relPath, textLines, yml } from "../core/d-kit";
import { bo, inp, invalid, out, refName, se, tool, tx, type GitTool } from "../core/c-kit";

const stackTool = (
  self: string,
  kh: string,
  en: string,
  khs: string,
  stack: Parameters<typeof gen>[1]["stack"],
  samples: Parameters<typeof gen>[1]["samples"],
  deploy = false,
): GitTool =>
  gen(self, {
    kh,
    subj: [en, khs],
    stack,
    title: `${stack} CI`,
    extraOptions: deploy ? [deployOpt(), envOpt("production")] : [],
    jobs: (c) => {
      const jobs: Job[] = [testJob(c.b.stack, c.b.runtime), buildJob(c.b.stack, c.b.runtime, needsOf("test"))];
      if (deploy) jobs.push(withDeploy(c, c.env, needsOf("build"), { manual: c.env === "production" }));
      return jobs;
    },
    samples,
  });

const springBoot = gen("git-spring-boot-pipeline-generator", {
  kh: "កម្មវិធីបង្កើត pipeline Spring Boot សម្រាប់ Git",
  subj: [
    "a Spring Boot pipeline (Maven or Gradle) that runs the tests, builds the jar and optionally deploys",
    "pipeline Spring Boot (Maven ឬ Gradle) ដែលរត់ test, build jar និងអាច deploy",
  ],
  title: "Spring Boot",
  stack: "spring-boot-maven",
  extraOptions: [
    se("tool", ["maven", "gradle"], "maven", "Build tool of the project.", "ឧបករណ៍ build របស់គម្រោង។"),
    deployOpt(),
    envOpt("production"),
    bo("withDeploy", false, "Add a deploy job after the build.", "បន្ថែម job deploy បន្ទាប់ពី build។"),
  ],
  jobs: (c, o) => {
    const stack = o.choice("tool", ["maven", "gradle"] as const, "maven") === "gradle" ? "spring-boot-gradle" : "spring-boot-maven";
    const jobs: Job[] = [testJob(stack, c.b.runtime), buildJob(stack, c.b.runtime, needsOf("test"))];
    if (o.bool("withDeploy", false))
      jobs.push(deployJob(c.deploy, c.env, needsOf("build"), { branch: c.b.branch, hasArtifacts: true, manual: c.env === "production" }));
    return jobs;
  },
  tune: (_c, o) => ({
    stack: o.choice("tool", ["maven", "gradle"] as const, "maven") === "gradle" ? "spring-boot-gradle" : "spring-boot-maven",
  }),
  samples: [
    { platform: "github", tool: "maven", runtime: "21" },
    { platform: "gitlab", tool: "gradle", runtime: "17", withDeploy: true, environment: "staging" },
  ],
});

// ------------------------------------------------------------------------------------------------- Jenkins
interface JFinding {
  line: number;
  level: "error" | "warning" | "info";
  msg: string;
}
export function checkJenkinsfile(text: string): JFinding[] {
  const L = textLines(text, 20_000);
  const f: JFinding[] = [];
  const add = (line: number, level: JFinding["level"], msg: string) => f.push({ line, level, msg });
  const code = L.map((l) => l.replace(/\/\/.*$/, ""));
  const joined = code.join("\n");
  const stripped = joined.replace(/'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');
  const count = (re: RegExp): number => (stripped.match(re) ?? []).length;
  if (count(/\{/g) !== count(/\}/g))
    add(1, "error", `Unbalanced braces: ${count(/\{/g)} opening and ${count(/\}/g)} closing (strings and comments excluded).`);
  if (count(/\(/g) !== count(/\)/g)) add(1, "error", "Unbalanced parentheses.");
  const declarative = /^\s*pipeline\s*\{/m.test(joined);
  const scripted = /^\s*node\s*(\(|\{)/m.test(joined);
  if (!declarative && !scripted) add(1, "error", "No `pipeline {` (declarative) or `node {` (scripted) block found.");
  if (scripted && !declarative)
    add(1, "info", "Scripted pipeline: the declarative syntax is easier to validate and is the recommended starting point.");
  if (declarative) {
    if (!/\bagent\b/.test(stripped)) add(1, "error", "A declarative pipeline needs an `agent` directive.");
    if (!/\bstages\s*\{/.test(stripped)) add(1, "error", "A declarative pipeline needs a `stages { }` block.");
    const stageCount = count(/\bstage\s*\(/g);
    const stepsCount = count(/\bsteps\s*\{/g) + count(/\bparallel\s*\{/g) + count(/\bstages\s*\{\s*stage/g) * 0;
    if (stageCount && stepsCount < stageCount - count(/\bparallel\s*\{/g))
      add(
        1,
        "warning",
        `${stageCount} stage(s) but only ${stepsCount} steps/parallel block(s): every stage needs steps, stages or parallel.`,
      );
    if (!/\boptions\s*\{[^}]*timeout/.test(joined))
      add(1, "info", "No `timeout` in options: a hung build holds the executor until someone cancels it.");
    if (!/\bpost\s*\{/.test(stripped)) add(1, "info", "No `post { }` section: add cleanup or notification for failure cases.");
  }
  L.forEach((raw, i) => {
    const n = i + 1;
    const l = raw.replace(/\/\/.*$/, "");
    if (/\bagent\s+any\b/.test(l))
      add(
        n,
        "warning",
        "`agent any` runs on any executor, including ones with credentials or tools you did not intend. Prefer a label or a docker agent.",
      );
    if (/\b(sh|bat|powershell)\s*\(?\s*"[^"]*\$\{?[A-Za-z_]*(?:PASS|PASSWORD|TOKEN|SECRET|KEY)[A-Za-z_]*\}?/i.test(l))
      add(
        n,
        "error",
        `Secret interpolated by Groovy in a double-quoted step: \`${maskSecrets(raw.trim()).slice(0, 90)}\`. Use single quotes so the shell reads the variable and Jenkins can mask it.`,
      );
    if (/\b(password|passwd|token|secret|api[_-]?key)\s*[=:]\s*['"][^'"$]{6,}['"]/i.test(l) && !/credentialsId/.test(l))
      add(
        n,
        "error",
        `Hardcoded credential-looking value: \`${maskSecrets(raw.trim()).slice(0, 90)}\`. Store it in Jenkins credentials and read it with withCredentials.`,
      );
    if (/(curl|wget)[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b/.test(l))
      add(n, "warning", "Pipes a download into a shell. Download, verify a checksum or signature, then run it.");
    if (/\s(-k|--insecure)\b|sslVerify\s*=?\s*false|GIT_SSL_NO_VERIFY|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/.test(l))
      add(n, "warning", "TLS verification is disabled. Fix the CA bundle (http.sslCAInfo) instead of turning the check off.");
    if (/\bgit\s+push\b[^\n]*--force(?!-with-lease)|\bgit\s+push\s+-f\b/.test(l))
      add(
        n,
        "warning",
        "Force push from a pipeline. Use --force-with-lease and a protected-branch aware token, or avoid pushing history changes from CI.",
      );
    if (/\bdeleteDir\(\)|rm\s+-rf\s+\/(?:\s|$)/.test(l))
      add(n, "info", "Destructive cleanup step: confirm the workspace path is what you expect.");
    if (/\bcheckout\s*\(?\s*(?:scm|\[)/.test(l) === false && /\bgit\s+url\s*:\s*['"]https?:\/\/[^'"@\s]+:[^'"@\s]+@/.test(l))
      add(n, "error", "Credentials inside a repository URL. Use `credentialsId` instead.");
  });
  return f.sort((a, b) => a.line - b.line);
}

const jenkinsValidator = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Jenkinsfile",
  kind: "analyze",
  subj: ["a pasted Jenkinsfile (structure, secrets, risky steps)", "Jenkinsfile ដែលបានបិទភ្ជាប់ (រចនាសម្ព័ន្ធ សម្ងាត់ និងជំហានមានហានិភ័យ)"],
  extra: [
    "This is a static text check, not the Jenkins parser: use `JENKINS_URL/pipeline-model-converter/validate` or the Jenkins CLI `declarative-linter` for an authoritative syntax check.",
    "នេះជាការត្រួតពិនិត្យអត្ថបទ មិនមែនឧបករណ៍ parse របស់ Jenkins ទេ៖ ប្រើ declarative-linter ឬ pipeline-model-converter/validate សម្រាប់ការពិនិត្យជាផ្លូវការ។",
  ],
  input: true,
  sensitive: true,
  options: [inp("Paste the Jenkinsfile.", "បិទភ្ជាប់ Jenkinsfile។")],
  samples: [
    {
      input: `pipeline {
  agent any
  stages {
    stage('Build') {
      steps {
        sh "deploy --password \${DEPLOY_PASSWORD}"
      }
    }
  }
}`,
    },
    {
      input: `pipeline {
  agent { label 'linux' }
  options { timeout(time: 30, unit: 'MINUTES') }
  stages {
    stage('Test') {
      steps { sh 'npm ci && npm test' }
    }
  }
  post { always { cleanWs() } }
}`,
    },
  ],
  related: ["jenkinsfile-generator", "git-jenkins-pipeline-generator", "git-security-scan-pipeline-generator"],
  refs: ["jenkins-docs", "git-docs"],
  run: (_o, text) => {
    if (!text.trim()) invalid("paste a Jenkinsfile first");
    const f = checkJenkinsfile(text);
    const err = f.filter((x) => x.level === "error").length;
    const warn = f.filter((x) => x.level === "warning").length;
    const head = `Jenkinsfile check: ${err} error(s), ${warn} warning(s), ${f.length - err - warn} note(s)`;
    return out(
      [
        head,
        "",
        ...(f.length ? f.map((x) => `[${x.level}] line ${x.line}: ${x.msg}`) : ["No problems found by the static rules."]),
        "",
        "Secret-looking values are masked above. Static rules cannot prove the pipeline runs.",
      ].join("\n"),
      "jenkinsfile-check.txt",
      { errors: err, warnings: warn },
    );
  },
});

const jenkinsGen = gen("git-jenkins-pipeline-generator", {
  kh: "កម្មវិធីបង្កើត pipeline Jenkins សម្រាប់ Git",
  subj: [
    "a declarative Jenkins pipeline for the stack you choose, with timeout, credentials by id and cleanup",
    "pipeline Jenkins បែប declarative សម្រាប់ stack ដែលអ្នកជ្រើស ជាមួយ timeout, credentials តាម id និងការសម្អាត",
  ],
  platform: "jenkins",
  title: "Jenkins CI",
  extraOptions: [
    deployOpt(),
    bo("withDeploy", false, "Add a deploy stage that needs a manual approval.", "បន្ថែមដំណាក់កាល deploy ដែលត្រូវការអនុម័តដោយដៃ។"),
  ],
  jobs: (c, o) => {
    const j: Job[] = [testJob(c.b.stack, c.b.runtime), buildJob(c.b.stack, c.b.runtime, needsOf("test"))];
    if (o.bool("withDeploy", false)) j.push(deployJob(c.deploy, "production", needsOf("build"), { branch: c.b.branch, manual: true }));
    return j;
  },
  samples: [
    { stack: "maven", runtime: "21" },
    { stack: "node", withDeploy: true, deploy: "compose-ssh" },
  ],
});

const jenkinsfileGen = gen("jenkinsfile-generator", {
  kh: "កម្មវិធីបង្កើត Jenkinsfile",
  subj: [
    "a Jenkinsfile with the agent you choose (docker image, label or any), test and build stages and credentials by id",
    "Jenkinsfile ជាមួយ agent ដែលអ្នកជ្រើស (docker image, label ឬ any) ដំណាក់កាល test និង build និង credentials តាម id",
  ],
  platform: "jenkins",
  title: "Jenkinsfile",
  extraOptions: [
    se(
      "agent",
      ["docker", "label", "any"],
      "docker",
      "Agent type: docker (an image per stack), label (a node label) or any.",
      "ប្រភេទ agent៖ docker (image តាម stack), label (label របស់ node) ឬ any។",
    ),
    tx("label", "linux", "Node label when agent is label.", "label របស់ node នៅពេល agent ជា label។"),
    bo("withDeploy", false, "Add a deploy stage that needs a manual approval.", "បន្ថែមដំណាក់កាល deploy ដែលត្រូវការអនុម័តដោយដៃ។"),
    deployOpt(),
  ],
  jobs: (c, o) => {
    const j: Job[] = [testJob(c.b.stack, c.b.runtime), buildJob(c.b.stack, c.b.runtime, needsOf("test"))];
    if (o.bool("withDeploy", false)) j.push(deployJob(c.deploy, "production", needsOf("build"), { branch: c.b.branch, manual: true }));
    return j;
  },
  tune: (_c, o) => {
    const a = o.choice("agent", ["docker", "label", "any"] as const, "docker");
    if (a === "any") return { agentLine: "  agent any" };
    if (a === "label")
      return { agentLine: `  agent { label '${ident(o.str("label", "linux") ?? "linux", "label", 40).replace(/'/g, "")}' }` };
    return {};
  },
  samples: [
    { stack: "nextjs", agent: "docker" },
    { stack: "gradle", agent: "label", label: "build-linux", withDeploy: true },
  ],
});

// ------------------------------------------------------------------------------------------------- scans, releases, rollback
const sonar = gen("git-sonarqube-pipeline-generator", {
  kh: "កម្មវិធីបង្កើត pipeline SonarQube សម្រាប់ Git",
  subj: [
    "a pipeline that runs a SonarQube analysis with the token taken from a secret",
    "pipeline ដែលរត់ការវិភាគ SonarQube ដោយយក token ពី secret",
  ],
  title: "SonarQube analysis",
  extraOptions: [
    tx("projectKey", "my-org_my-app", "SonarQube project key.", "កូនសោគម្រោង SonarQube។"),
    tx("host", "https://sonarqube.example.com", "SonarQube server URL (no credentials).", "URL ម៉ាស៊ីនបម្រើ SonarQube (គ្មានព័ត៌មានសម្ងាត់)។"),
  ],
  jobs: (c, o) => {
    const key = ident(o.str("projectKey", "my-org_my-app") ?? "", "projectKey", 100);
    const host = noCredUrl(o.str("host", "https://sonarqube.example.com") ?? "", "host");
    if (!/^https?:\/\//.test(host)) invalid("host must start with http:// or https://");
    const st = c.b.stack;
    const cmd = st.includes("maven")
      ? `mvn -B -ntp verify org.sonarsource.scanner.maven:sonar-maven-plugin:sonar -Dsonar.projectKey=${key} -Dsonar.host.url=${host}`
      : st.includes("gradle")
        ? `./gradlew --no-daemon build sonar -Dsonar.projectKey=${key} -Dsonar.host.url=${host}`
        : `sonar-scanner -Dsonar.projectKey=${key} -Dsonar.host.url=${host}`;
    return [
      {
        id: "sonar",
        title: "SonarQube analysis",
        stage: "scan",
        needs: [],
        toolchain: st !== "docker",
        script: [cmd],
        secrets: ["SONAR_TOKEN"],
        fullHistory: true,
        branch: c.b.branch,
      },
    ];
  },
  notes: () => [
    "The scanner reads the SONAR_TOKEN environment variable. Create a project analysis token in SonarQube and store it as a secret. The sonar-scanner CLI must be installed on the runner or use the vendor's scanner image/action.",
    "Full history is requested (shallow clones give wrong blame and new-code detection).",
  ],
  samples: [
    { platform: "github", stack: "maven", projectKey: "acme_shop" },
    { platform: "gitlab", stack: "node", projectKey: "acme_web", host: "https://sonar.acme.test" },
  ],
});

const security = gen("git-security-scan-pipeline-generator", {
  kh: "កម្មវិធីបង្កើត pipeline ស្កេនសុវត្ថិភាព",
  subj: [
    "a pipeline that scans the repository for secrets (Gitleaks) and vulnerabilities (Trivy) with redacted output",
    "pipeline ដែលស្កេន repository រកអាថ៌កំបាំង (Gitleaks) និងភាពងាយរងគ្រោះ (Trivy) ដោយបិទបាំងលទ្ធផល",
  ],
  title: "Security scan",
  extraOptions: [
    se(
      "severity",
      ["HIGH,CRITICAL", "MEDIUM,HIGH,CRITICAL", "CRITICAL"],
      "HIGH,CRITICAL",
      "Trivy severities that fail the job.",
      "កម្រិត Trivy ដែលធ្វើឱ្យ job បរាជ័យ។",
    ),
  ],
  jobs: (c, o) => {
    const sev = o.choice("severity", ["HIGH,CRITICAL", "MEDIUM,HIGH,CRITICAL", "CRITICAL"] as const, "HIGH,CRITICAL");
    return [
      {
        id: "security-scan",
        title: "Secret and vulnerability scan",
        stage: "scan",
        needs: [],
        toolchain: false,
        docker: true,
        fullHistory: true,
        branch: undefined,
        script: [
          'docker run --rm -v "$PWD:/repo" ghcr.io/gitleaks/gitleaks:latest detect --source /repo --redact --no-banner',
          `docker run --rm -v "$PWD:/src" aquasec/trivy:latest fs --exit-code 1 --severity ${sev} /src`,
        ],
      },
    ];
  },
  notes: () => [
    "Gitleaks runs with --redact so a found secret is never printed in the log. If one is found: rotate it first, then remove it from history.",
    "Pin the scanner images to a version or digest for reproducible results; `latest` is used here for readability. Needs a runner with Docker.",
  ],
  samples: [
    { platform: "github", severity: "HIGH,CRITICAL" },
    { platform: "gitlab", severity: "CRITICAL", branch: "develop" },
  ],
});

const release = gen("git-automated-release-pipeline-generator", {
  kh: "កម្មវិធីបង្កើត pipeline ចេញផ្សាយស្វ័យប្រវត្តិ",
  subj: [
    "a pipeline that builds and publishes a release when a version tag is pushed",
    "pipeline ដែល build និងបោះពុម្ពការចេញផ្សាយនៅពេល push tag ជំនាន់",
  ],
  title: "Release",
  tags: true,
  jobs: (c) => {
    const tag = c.b.tags ?? "v*";
    const sd = stackDef(c.b.stack, c.b.runtime);
    const files = sd.artifacts.length ? sd.artifacts.map((a) => (a.endsWith("/") ? a : a)).join(" ") : "";
    const relJob: Job = {
      id: "release",
      title: "Publish release",
      stage: "release",
      needs: needsOf("build"),
      toolchain: false,
      tag,
      downloads: sd.artifacts.length > 0,
      environment: undefined,
      script: [],
    };
    if (c.platform === "github" || c.platform === "gitea" || c.platform === "forgejo")
      return [
        { ...testJob(c.b.stack, c.b.runtime), tag },
        { ...buildJob(c.b.stack, c.b.runtime, needsOf("test")), tag },
        {
          ...relJob,
          perms: { contents: "write" },
          secrets: ["GITHUB_TOKEN"],
          script: [`GH_TOKEN="$GITHUB_TOKEN" gh release create "$GITHUB_REF_NAME" --generate-notes ${files}`.trim()],
        },
      ];
    if (c.platform === "gitlab")
      return [
        { ...testJob(c.b.stack, c.b.runtime), tag },
        { ...buildJob(c.b.stack, c.b.runtime, needsOf("test")), tag },
        {
          ...relJob,
          image: "registry.gitlab.com/gitlab-org/release-cli:latest",
          script: ['echo "Creating release $CI_COMMIT_TAG"'],
          gitlab: { release: { tag_name: "$CI_COMMIT_TAG", description: "Release $CI_COMMIT_TAG" } },
        },
      ];
    return [
      { ...testJob(c.b.stack, c.b.runtime), tag },
      { ...buildJob(c.b.stack, c.b.runtime, needsOf("test")), tag },
    ];
  },
  notes: (c) =>
    c.platform === "github" || c.platform === "gitea" || c.platform === "forgejo" || c.platform === "gitlab"
      ? ["The release job is the only job with write permission. Protect the tag pattern so only maintainers can trigger it."]
      : [
          "This platform has no native release object: the pipeline tests and builds the tag and keeps the artifacts. Publish them with your artifact repository or the platform's Downloads API.",
        ],
  samples: [
    { platform: "github", stack: "maven", tags: "v*" },
    { platform: "gitlab", stack: "node", tags: "v*" },
  ],
});

const rollback = gen("git-deployment-rollback-generator", {
  kh: "កម្មវិធីបង្កើតការត្រឡប់ deploy ក្រោយ",
  subj: [
    "a manually started rollback pipeline that redeploys a chosen, validated version",
    "pipeline ត្រឡប់ក្រោយដែលចាប់ផ្តើមដោយដៃ ហើយ deploy ជំនាន់ដែលបានជ្រើស និងផ្ទៀងផ្ទាត់ឡើងវិញ",
  ],
  title: "Rollback",
  stack: "docker",
  extraOptions: [envOpt("production")],
  jobs: (c) => {
    const up = c.env.toUpperCase().replace(/[^A-Z0-9]/g, "_");
    const d = deployJob("compose-ssh", c.env, [], { branch: undefined, manual: true });
    return [
      {
        ...d,
        id: "rollback",
        title: `Rollback ${c.env}`,
        inputs: [
          { name: "ROLLBACK_VERSION", description: "Image tag or release tag to redeploy (letters, digits, dot, dash, underscore)" },
        ],
        script: [
          [
            'case "$ROLLBACK_VERSION" in *[!A-Za-z0-9._-]*|"") echo "invalid version" >&2; exit 1;; esac',
            "install -m 700 -d ~/.ssh",
            `printf '%s\\n' "$${up}_DEPLOY_SSH_KEY" > ~/.ssh/id_deploy`,
            "chmod 600 ~/.ssh/id_deploy",
            `printf '%s\\n' "$${up}_DEPLOY_KNOWN_HOSTS" > ~/.ssh/known_hosts`,
            `ssh -i ~/.ssh/id_deploy -o StrictHostKeyChecking=yes "$${up}_DEPLOY_USER@$${up}_DEPLOY_HOST" "cd /srv/app && IMAGE_TAG=$ROLLBACK_VERSION docker compose up -d"`,
          ].join("\n"),
        ],
      },
    ];
  },
  notes: () => [
    "Run it manually with the version to restore. The version is validated before it reaches the shell. A rollback of code does not undo database migrations: check that the previous version works with the current schema.",
    "The compose file must read IMAGE_TAG (image: registry/app:${IMAGE_TAG}).",
  ],
  samples: [
    { platform: "github", environment: "production" },
    { platform: "gitlab", environment: "staging" },
  ],
});

// ------------------------------------------------------------------------------------------------- GitOps
const gitopsWorkflow = gen("gitops-workflow-generator", {
  kh: "កម្មវិធីបង្កើត workflow GitOps",
  subj: [
    "a CI job that builds an image and updates the image tag in a separate GitOps repository for Argo CD or Flux to apply",
    "job CI ដែល build រូបភាព ហើយធ្វើបច្ចុប្បន្នភាព tag រូបភាពក្នុង repository GitOps ដាច់ដោយឡែក ដើម្បី Argo CD ឬ Flux អនុវត្ត",
  ],
  title: "GitOps image update",
  stack: "docker",
  extraOptions: [
    tx(
      "configRepo",
      "git@git.example.com:acme/app-config.git",
      "Config repository URL (SSH recommended, no credentials).",
      "URL repository config (ណែនាំ SSH គ្មានព័ត៌មានសម្ងាត់)។",
    ),
    tx(
      "overlay",
      "overlays/staging",
      "Kustomize overlay directory that holds the image tag.",
      "ថត overlay របស់ Kustomize ដែលរក្សា tag រូបភាព។",
    ),
    tx("image", "registry.example.com/acme/app", "Image repository (no tag).", "repository រូបភាព (គ្មាន tag)។"),
  ],
  jobs: (c, o) => {
    const repo = noCredUrl(o.str("configRepo", "") ?? "", "configRepo");
    const overlay = relPath(o.str("overlay", "overlays/staging") ?? "", "overlay");
    if (overlay.includes("..")) invalid("overlay must not contain ..");
    const image = ident(o.str("image", "") ?? "", "image", 150);
    const sha =
      c.platform === "gitlab"
        ? "$CI_COMMIT_SHA"
        : c.platform === "bitbucket"
          ? "$BITBUCKET_COMMIT"
          : c.platform === "azure"
            ? "$BUILD_SOURCEVERSION"
            : c.platform === "jenkins"
              ? "$GIT_COMMIT"
              : "$GITHUB_SHA";
    return [
      {
        id: "gitops-update",
        title: "Update GitOps repository",
        stage: "deploy",
        needs: [],
        toolchain: false,
        branch: c.b.branch,
        secrets: ["GITOPS_DEPLOY_KEY"],
        script: [
          [
            "install -m 700 -d ~/.ssh",
            "printf '%s\\n' \"$GITOPS_DEPLOY_KEY\" > ~/.ssh/id_gitops && chmod 600 ~/.ssh/id_gitops",
            'export GIT_SSH_COMMAND="ssh -i ~/.ssh/id_gitops -o StrictHostKeyChecking=yes"',
            `git clone --depth 1 ${repo} config`,
            `cd config/${overlay}`,
            `kustomize edit set image ${image}=${image}:${sha}`,
            'git config user.name "ci-bot" && git config user.email "ci-bot@users.noreply.example.com"',
            `git commit -am "ci: deploy ${sha}" && git push origin HEAD`,
          ].join("\n"),
        ],
      },
    ];
  },
  notes: () => [
    "Prerequisite: the image was built and pushed by an earlier job, and ~/.ssh/known_hosts already pins the Git host (add a GITOPS_KNOWN_HOSTS secret as in the compose deploy). Use a write deploy key limited to the config repository only.",
    "The cluster pulls the change (Argo CD or Flux). CI never needs cluster credentials.",
  ],
  samples: [{ platform: "github" }, { platform: "gitlab", overlay: "overlays/production", image: "registry.example.com/acme/web" }],
});

const structure = tool({
  kh: "កម្មវិធីបង្កើតរចនាសម្ព័ន្ធ repository GitOps",
  kind: "gen",
  subj: [
    "a GitOps repository layout with base and per-environment overlays and the commands that create it",
    "ប្លង់ repository GitOps ជាមួយ base និង overlay តាមបរិស្ថាន និងពាក្យបញ្ជាដែលបង្កើតវា",
  ],
  options: [
    se(
      "layout",
      ["env-directories", "env-branches", "repo-per-environment"],
      "env-directories",
      "How environments are separated.",
      "របៀបញែកបរិស្ថាន។",
    ),
    tx("apps", "web,api", "Application names, separated by commas.", "ឈ្មោះកម្មវិធី ផ្តាច់ដោយក្បៀស។"),
    tx("environments", "development,staging,production", "Environment names, separated by commas.", "ឈ្មោះបរិស្ថាន ផ្តាច់ដោយក្បៀស។"),
  ],
  samples: [
    { layout: "env-directories", apps: "web,api" },
    { layout: "env-branches", apps: "shop", environments: "staging,production" },
  ],
  related: ["gitops-workflow-generator", "argo-cd-gitops-configuration-generator", "flux-gitops-configuration-generator"],
  refs: ["argo-cd-docs", "flux-docs"],
  run: (o) => {
    const layout = o.choice("layout", ["env-directories", "env-branches", "repo-per-environment"] as const, "env-directories");
    const apps = items(o.str("apps", "web,api") ?? "").map((a) => ident(a.toLowerCase(), "app", 40));
    const envs = items(o.str("environments", "development,staging,production") ?? "").map((a) => ident(a.toLowerCase(), "environment", 30));
    if (!apps.length || !envs.length || apps.length > 20 || envs.length > 8) invalid("give 1 to 20 apps and 1 to 8 environments");
    const L: string[] = [];
    if (layout === "env-directories") {
      L.push("# One repository, one directory per environment (Kustomize overlays)", "", "gitops-config/");
      for (const a of apps) {
        L.push(`  apps/${a}/base/{deployment.yaml,service.yaml,kustomization.yaml}`);
        for (const e of envs) L.push(`  apps/${a}/overlays/${e}/kustomization.yaml`);
      }
      L.push(
        "  clusters/<cluster>/  (Argo CD Applications or Flux Kustomizations)",
        "",
        "# Create it",
        "mkdir -p gitops-config && cd gitops-config",
      );
      for (const a of apps) L.push(`mkdir -p apps/${a}/base ${envs.map((e) => `apps/${a}/overlays/${e}`).join(" ")}`);
      L.push(
        "",
        "# apps/<app>/overlays/<env>/kustomization.yaml",
        yml({
          apiVersion: "kustomize.config.k8s.io/v1beta1",
          kind: "Kustomization",
          resources: ["../../base"],
          images: [{ name: "registry.example.com/acme/app", newTag: "1.0.0" }],
        }),
      );
      L.push(
        "Promotion = a pull request that changes `newTag` in the next environment's overlay. Reviews and history are the audit trail.",
      );
    } else if (layout === "env-branches") {
      L.push("# One repository, one long-lived branch per environment", "", "gitops-config/ (same tree on every branch)");
      for (const a of apps) L.push(`  apps/${a}/{deployment.yaml,service.yaml,kustomization.yaml}`);
      L.push(
        "",
        "Branches: " + envs.join(", "),
        ...envs.map((e) => `git branch ${e}`),
        "",
        "Promotion = merge or cherry-pick between branches.",
        "Trade-off: branch drift and merge conflicts between environments are the common problems of this layout; directories are usually easier to review.",
      );
    } else {
      L.push("# One repository per environment", "");
      for (const e of envs) L.push(`${e}-config/`, ...apps.map((a) => `  ${a}/{deployment.yaml,service.yaml,kustomization.yaml}`));
      L.push(
        "",
        "Promotion = a pull request from the lower repository's change to the next one (CI can open it).",
        "Trade-off: strongest access separation (production repo can have stricter permissions) at the cost of more repositories to keep in sync.",
      );
    }
    return out(L.join("\n"), "gitops-structure.txt");
  },
});

const argo = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ GitOps របស់ Argo CD",
  kind: "gen",
  subj: [
    "an Argo CD Application manifest that syncs a path of a Git repository to a namespace",
    "manifest Argo CD Application ដែលធ្វើសមកាលកម្មផ្លូវក្នុង repository Git ទៅ namespace",
  ],
  extra: [
    "Use an https or ssh repository URL without credentials: register private repositories in Argo CD (Settings > Repositories) instead of writing a token in the manifest.",
    "ប្រើ URL repository https ឬ ssh ដោយគ្មានព័ត៌មានសម្ងាត់៖ ចុះឈ្មោះ repository ឯកជនក្នុង Argo CD ជំនួសការសរសេរ token ក្នុង manifest។",
  ],
  options: [
    tx("name", "web-staging", "Application name (lowercase letters, digits, dashes).", "ឈ្មោះ Application (អក្សរតូច លេខ និងសញ្ញាដាច់)។"),
    tx("repo", "https://git.example.com/acme/app-config.git", "Repository URL without credentials.", "URL repository ដោយគ្មានព័ត៌មានសម្ងាត់។"),
    tx("path", "apps/web/overlays/staging", "Path inside the repository.", "ផ្លូវក្នុង repository។"),
    tx("revision", "main", "Branch, tag or commit to track.", "branch, tag ឬ commit ដែលត្រូវតាមដាន។"),
    tx("namespace", "web", "Destination namespace.", "namespace គោលដៅ។"),
    tx("project", "default", "Argo CD project.", "គម្រោង Argo CD។"),
    bo("automated", true, "Enable automated sync.", "បើកការធ្វើសមកាលកម្មស្វ័យប្រវត្តិ។"),
    bo(
      "prune",
      false,
      "With automated sync: delete resources that are no longer in Git.",
      "ជាមួយការធ្វើសមកាលកម្មស្វ័យប្រវត្តិ៖ លុបធនធានដែលលែងមានក្នុង Git។",
    ),
    bo(
      "selfHeal",
      true,
      "With automated sync: revert manual changes in the cluster.",
      "ជាមួយការធ្វើសមកាលកម្មស្វ័យប្រវត្តិ៖ ត្រឡប់ការកែប្រែដោយដៃក្នុង cluster។",
    ),
  ],
  samples: [
    { name: "web-staging" },
    {
      name: "api-prod",
      repo: "git@git.example.com:acme/app-config.git",
      path: "apps/api/overlays/production",
      revision: "v1.4.0",
      namespace: "api",
      automated: false,
    },
  ],
  related: ["flux-gitops-configuration-generator", "gitops-repository-structure-generator", "gitops-workflow-generator"],
  refs: ["argo-cd-docs"],
  run: (o) => {
    const name = ident(o.str("name", "") ?? "", "name", 60).toLowerCase();
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) invalid("name must be lowercase letters, digits and dashes");
    const repo = noCredUrl(o.str("repo", "") ?? "", "repo");
    const path = relPath(o.str("path", ".") ?? ".", "path");
    if (path.includes("..")) invalid("path must not contain ..");
    const auto = o.bool("automated", true);
    const doc = {
      apiVersion: "argoproj.io/v1alpha1",
      kind: "Application",
      metadata: { name, namespace: "argocd", finalizers: ["resources-finalizer.argocd.argoproj.io"] },
      spec: {
        project: ident(o.str("project", "default") ?? "default", "project", 60),
        source: { repoURL: repo, targetRevision: oneLine(o.str("revision", "main") ?? "main", "revision", 100), path },
        destination: {
          server: "https://kubernetes.default.svc",
          namespace: ident(o.str("namespace", "default") ?? "default", "namespace", 60),
        },
        syncPolicy: {
          ...(auto ? { automated: { prune: o.bool("prune", false), selfHeal: o.bool("selfHeal", true) } } : {}),
          syncOptions: ["CreateNamespace=true"],
        },
      },
    };
    return out(
      `# Argo CD Application: apply with: kubectl apply -f application.yaml  (review first; prune deletes resources removed from Git)\n${yml(doc)}`,
      "application.yaml",
      {},
      "application/yaml",
    );
  },
});

const flux = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ GitOps របស់ Flux",
  kind: "gen",
  subj: [
    "Flux GitRepository and Kustomization manifests plus the flux bootstrap command for a repository path",
    "manifest GitRepository និង Kustomization របស់ Flux ព្រមទាំងពាក្យបញ្ជា flux bootstrap សម្រាប់ផ្លូវ repository",
  ],
  extra: [
    "Private repositories need a secret created with `flux create secret git`; no credentials are written to the manifests. The API versions are the GA ones of Flux 2.x.",
    "repository ឯកជនត្រូវការ secret បង្កើតដោយ `flux create secret git`៖ គ្មានព័ត៌មានសម្ងាត់ត្រូវបានសរសេរក្នុង manifest។ ជំនាន់ API ជាជំនាន់ GA របស់ Flux 2.x។",
  ],
  options: [
    tx("name", "apps", "Name used for the GitRepository and the Kustomization.", "ឈ្មោះសម្រាប់ GitRepository និង Kustomization។"),
    tx("repo", "ssh://git@git.example.com/acme/fleet.git", "Repository URL without credentials.", "URL repository ដោយគ្មានព័ត៌មានសម្ងាត់។"),
    tx("branch", "main", "Branch to follow.", "branch ដែលត្រូវតាម។"),
    tx("path", "./clusters/production", "Path inside the repository to apply.", "ផ្លូវក្នុង repository ដែលត្រូវអនុវត្ត។"),
    tx("interval", "10m", "Reconcile interval (for example 1m, 10m, 1h).", "ចន្លោះ reconcile (ឧទាហរណ៍ 1m, 10m, 1h)។"),
    bo("prune", true, "Delete cluster resources that were removed from Git.", "លុបធនធាន cluster ដែលត្រូវបានយកចេញពី Git។"),
  ],
  samples: [
    { name: "apps" },
    { name: "infra", repo: "https://git.example.com/acme/infra.git", path: "./infrastructure", interval: "1h", prune: false },
  ],
  related: ["argo-cd-gitops-configuration-generator", "gitops-repository-structure-generator", "gitops-workflow-generator"],
  refs: ["flux-docs"],
  run: (o) => {
    const name = ident(o.str("name", "apps") ?? "", "name", 60).toLowerCase();
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) invalid("name must be lowercase letters, digits and dashes");
    const interval = (o.str("interval", "10m") ?? "").trim();
    if (!/^\d{1,3}[smh]$/.test(interval)) invalid("interval must look like 30s, 10m or 1h");
    const repo = noCredUrl(o.str("repo", "") ?? "", "repo");
    const branch = refName(o.str("branch", "main") ?? "main", "branch");
    const path = relPath(o.str("path", "./") ?? "./", "path");
    if (path.includes("..")) invalid("path must not contain ..");
    const a = {
      apiVersion: "source.toolkit.fluxcd.io/v1",
      kind: "GitRepository",
      metadata: { name, namespace: "flux-system" },
      spec: { interval, url: repo, ref: { branch } },
    };
    const b = {
      apiVersion: "kustomize.toolkit.fluxcd.io/v1",
      kind: "Kustomization",
      metadata: { name, namespace: "flux-system" },
      spec: { interval, path, prune: o.bool("prune", true), sourceRef: { kind: "GitRepository", name }, timeout: "5m" },
    };
    return out(
      [
        `# Flux manifests: commit them to the repository Flux watches (review first; prune deletes resources removed from Git)`,
        yml(a).trimEnd(),
        "---",
        yml(b).trimEnd(),
        "",
        "# Bootstrap (run once, from a machine with cluster access; authentication is handled by flux, no token is written here)",
        `flux bootstrap git --url=${repo} --branch=${branch} --path=${path}`,
      ].join("\n"),
      "flux.yaml",
      {},
      "application/yaml",
    );
  },
});

const checklist = tool({
  kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យ CI/CD",
  kind: "gen",
  subj: ["a CI/CD checklist for review before a pipeline goes to production", "បញ្ជីត្រួតពិនិត្យ CI/CD សម្រាប់ពិនិត្យមុន pipeline ទៅ production"],
  options: [
    platformOpt(),
    bo("docker", true, "Include container image items.", "រួមបញ្ចូលចំណុចអំពីរូបភាព container។"),
    bo("deploy", true, "Include deployment and rollback items.", "រួមបញ្ចូលចំណុច deploy និងត្រឡប់ក្រោយ។"),
  ],
  samples: [{ platform: "github" }, { platform: "gitlab", docker: false, deploy: false }],
  related: ["git-ci-cd-workflow-generator", "git-deployment-approval-workflow-generator", "git-security-scan-pipeline-generator"],
  refs: CI_REFS,
  run: (o) => {
    const p = o.choice("platform", ["github", "gitlab", "bitbucket", "azure", "gitea", "forgejo", "jenkins"] as const, "github");
    const secretWhere: Record<string, string> = {
      github: "repository or environment secrets",
      gitlab: "masked and protected CI/CD variables",
      bitbucket: "secured repository/deployment variables",
      azure: "secret variables or Key Vault",
      gitea: "repository secrets",
      forgejo: "repository secrets",
      jenkins: "Jenkins credentials",
    };
    const L = [
      `# CI/CD checklist (${p})`,
      "",
      "## Source and triggers",
      "- [ ] Pipeline file is reviewed like code (CODEOWNERS on the pipeline directory)",
      "- [ ] Triggers are limited to the branches and tags you intend; pull requests from forks get no secrets",
      "- [ ] Branch protection: required status checks, no force push to the default branch",
      "",
      "## Build and test",
      "- [ ] Dependencies are installed from a lock file (npm ci, pip with hashes, mvn with a wrapper)",
      "- [ ] Tests, lint and a build run on every pull request; failures block merging",
      "- [ ] Caches are keyed on the lock file; artifacts have an expiry",
      "- [ ] Third-party actions/images/plugins are pinned (commit SHA or digest) and updated by a bot",
      "",
      "## Secrets and permissions",
      `- [ ] Secrets live in ${secretWhere[p]}; none are in the repository, logs or URLs`,
      "- [ ] The pipeline token has least privilege (read-only by default, write only in the job that needs it)",
      "- [ ] A secret scanner runs on pushes (Gitleaks/TruffleHog) and secret leaks have a rotation procedure",
      ...(o.bool("docker", true)
        ? [
            "",
            "## Images",
            "- [ ] Base images are pinned and scanned (Trivy/Grype); images are tagged with the commit SHA",
            "- [ ] Registry credentials are scoped to push for this repository only",
          ]
        : []),
      ...(o.bool("deploy", true)
        ? [
            "",
            "## Deploy and rollback",
            "- [ ] Environments are separate (development, staging, production) with their own secrets",
            "- [ ] Production needs an approval and runs one deployment at a time (concurrency / resource group)",
            "- [ ] A rollback path is documented and has been tried (previous version, database migration compatibility)",
            "- [ ] Deploys use pinned SSH host keys or a pull-based tool (Argo CD, Flux); SSL verification is never disabled",
          ]
        : []),
      "",
      "## Operations",
      "- [ ] Failed pipelines notify the owning team; runner logs do not keep secrets",
      "- [ ] Runner/agent images are updated regularly; self-hosted runners are not shared across trust levels",
    ];
    return out(L.join("\n"), "ci-cd-checklist.md", {}, "text/markdown");
  },
});

export const cicdMoreTools: Record<string, GitTool> = {
  "git-spring-boot-pipeline-generator": springBoot,
  "git-nextjs-pipeline-generator": stackTool(
    "git-nextjs-pipeline-generator",
    "កម្មវិធីបង្កើត pipeline Next.js សម្រាប់ Git",
    "a Next.js pipeline that installs, lints, tests and builds the app and keeps the .next output",
    "pipeline Next.js ដែល install, lint, test និង build កម្មវិធី ហើយរក្សាលទ្ធផល .next",
    "nextjs",
    [
      { platform: "github", runtime: "22" },
      { platform: "azure", runtime: "20", branch: "develop" },
    ],
  ),
  "git-nodejs-pipeline-generator": stackTool(
    "git-nodejs-pipeline-generator",
    "កម្មវិធីបង្កើត pipeline Node.js សម្រាប់ Git",
    "a Node.js pipeline with npm ci, lint, tests, build and optional deploy",
    "pipeline Node.js ជាមួយ npm ci, lint, test, build និង deploy ជាជម្រើស",
    "node",
    [{ platform: "github" }, { platform: "gitlab", runtime: "20", deploy: "script", environment: "staging" }],
    true,
  ),
  "git-python-pipeline-generator": stackTool(
    "git-python-pipeline-generator",
    "កម្មវិធីបង្កើត pipeline Python សម្រាប់ Git",
    "a Python pipeline that installs requirements and runs pytest",
    "pipeline Python ដែល install requirements ហើយរត់ pytest",
    "python",
    [
      { platform: "github", runtime: "3.12" },
      { platform: "bitbucket", runtime: "3.11" },
    ],
  ),
  "git-maven-pipeline-generator": stackTool(
    "git-maven-pipeline-generator",
    "កម្មវិធីបង្កើត pipeline Maven សម្រាប់ Git",
    "a Maven pipeline with a cached local repository, verify and package",
    "pipeline Maven ជាមួយ local repository ដែលបាន cache, verify និង package",
    "maven",
    [
      { platform: "github", runtime: "21" },
      { platform: "gitlab", runtime: "17" },
    ],
  ),
  "git-gradle-pipeline-generator": stackTool(
    "git-gradle-pipeline-generator",
    "កម្មវិធីបង្កើត pipeline Gradle សម្រាប់ Git",
    "a Gradle pipeline that uses the wrapper with caching, test and build",
    "pipeline Gradle ដែលប្រើ wrapper ជាមួយ cache, test និង build",
    "gradle",
    [
      { platform: "github", runtime: "21" },
      { platform: "bitbucket", runtime: "17" },
    ],
  ),
  "git-jenkins-pipeline-generator": jenkinsGen,
  "jenkinsfile-generator": jenkinsfileGen,
  "jenkinsfile-validator": jenkinsValidator,
  "git-sonarqube-pipeline-generator": sonar,
  "git-security-scan-pipeline-generator": security,
  "git-automated-release-pipeline-generator": release,
  "git-deployment-rollback-generator": rollback,
  "gitops-workflow-generator": gitopsWorkflow,
  "gitops-repository-structure-generator": structure,
  "argo-cd-gitops-configuration-generator": argo,
  "flux-gitops-configuration-generator": flux,
  "git-ci-cd-checklist-generator": checklist,
};
void emit;
void branchOpt;
void runtimeOpt;
void readCommon;
void rel;
void CICD_ALL;
