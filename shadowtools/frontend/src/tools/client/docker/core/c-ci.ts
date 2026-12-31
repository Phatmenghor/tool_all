/* Shared CI/CD pipeline model of the Docker tools: one description rendered for GitHub Actions, GitLab CI, Jenkins, Azure DevOps, Bitbucket Pipelines and CircleCI. Credentials are always references to CI secrets, never values; docker login always uses --password-stdin. Action and image versions are major tags: pin them to commit SHAs for production. */
import type { Opts } from "../../shared/opts";
import { stringifyYaml } from "../../yaml/core";
import { bo, image, invalid, se, tx, type DockerOption } from "./c-kit";

export const PLATFORMS = ["github", "gitlab", "jenkins", "azure", "bitbucket", "circleci"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const REGISTRIES = ["ghcr", "dockerhub", "gitlab", "custom"] as const;

export interface Pipe {
  platform: Platform;
  image: string;
  registry: (typeof REGISTRIES)[number];
  host: string;
  branch: string;
  context: string;
  dockerfile: string;
  test: string;
  platforms: string;
  cache: "none" | "registry" | "gha";
  push: boolean;
  scan: boolean;
  severity: string;
  sign: boolean;
  sbom: boolean;
  deploy: boolean;
  approval: boolean;
  rollback: boolean;
  deployDir: string;
  semver: boolean;
}

export const ciOptions: DockerOption[] = [
  se("platform", PLATFORMS, "github", "CI system to generate for.", "ប្រព័ន្ធ CI ដែលត្រូវបង្កើតសម្រាប់។"),
  tx("image", "ghcr.io/acme/app", "Image name without a tag, including the registry host.", "ឈ្មោះ image គ្មាន tag រួមទាំង host registry។"),
  se("registry", REGISTRIES, "ghcr", "Registry whose login variables are used.", "registry ដែលអថេរចូលរបស់វាត្រូវបានប្រើ។"),
  tx("branch", "main", "Default branch that publishes images.", "សាខាលំនាំដើមដែលបោះពុម្ព image។"),
  tx("context", ".", "Build context path.", "ផ្លូវ build context។"),
  tx("dockerfile", "Dockerfile", "Dockerfile path.", "ផ្លូវ Dockerfile។"),
];
export const cacheOption = se(
  "cache",
  ["none", "registry", "gha"],
  "registry",
  "Build cache backend (gha works on GitHub Actions only).",
  "backend build cache (gha ដំណើរការលើ GitHub Actions តែប៉ុណ្ណោះ)។",
);
export const platformsOption = tx(
  "platforms",
  "linux/amd64,linux/arm64",
  "Target platforms, comma separated.",
  "វេទិកាគោលដៅ បំបែកដោយសញ្ញាក្បៀស។",
);
export const testOption = tx(
  "testCommand",
  "",
  "Optional test command run before the image is built, for example npm test.",
  "ពាក្យបញ្ជាសាកល្បងស្រេចចិត្តដែលដំណើរការមុន build image ឧទាហរណ៍ npm test។",
);
export const severityOption = se(
  "severity",
  ["CRITICAL", "CRITICAL,HIGH", "CRITICAL,HIGH,MEDIUM"],
  "CRITICAL,HIGH",
  "Severities that fail the scan.",
  "កម្រិតធ្ងន់ធ្ងរដែលធ្វើឱ្យការស្កេនបរាជ័យ។",
);
export const deployDirOption = tx(
  "deployDir",
  "/srv/app",
  "Directory with the Compose file on the server.",
  "ថតដែលមានឯកសារ Compose លើ server។",
);
export const flagOptions = (...names: string[]): DockerOption[] =>
  [bo("approval", true, "Require a manual approval before deploying.", "តម្រូវការយល់ព្រមដោយដៃមុន deploy។")].filter((o) =>
    names.includes(o.name),
  );

const SAFE_CMD = /^[A-Za-z0-9 _./:=@,+-]*$/;
const safePath = (v: string, what: string): string =>
  // a leading "./" is the usual way to write a relative context, so it is accepted
  /^(\.\/)?[A-Za-z0-9_][A-Za-z0-9_./-]{0,200}$/.test(v) && !v.includes("..") ? v : invalid(`${what}: ${v.slice(0, 40)}`);
export function readPipe(o: Opts, flags: Partial<Pipe>): Pipe {
  const img = image(o.str("image", "ghcr.io/acme/app")!);
  if (/:[^/]+$/.test(img) || img.includes("@")) invalid("image: give the name without a tag or digest");
  const test = o.str("testCommand", "")!.trim();
  if (test && (!SAFE_CMD.test(test) || test.length > 200))
    invalid("testCommand: plain words only (no pipes, redirects, quotes or substitutions)");
  const branch = o.str("branch", "main")!;
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,60}$/.test(branch)) invalid("branch");
  const plats = o
    .str("platforms", "linux/amd64")!
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!plats.length || !plats.every((p) => /^linux\/(amd64|arm64|arm\/v[67]|386|ppc64le|s390x|riscv64)$/.test(p))) invalid("platforms");
  const cache = o.str("cache", "registry", false, ["none", "registry", "gha"]) as Pipe["cache"];
  const platform = o.str("platform", "github", false, PLATFORMS) as Platform;
  if (cache === "gha" && platform !== "github") invalid("cache gha works on GitHub Actions only");
  return {
    platform,
    image: img,
    registry: o.str("registry", "ghcr", false, REGISTRIES) as Pipe["registry"],
    host: img.split("/")[0].includes(".") ? img.split("/")[0] : "docker.io",
    branch,
    context: o.str("context", ".")! === "." ? "." : safePath(o.str("context", ".")!, "context"),
    dockerfile: safePath(o.str("dockerfile", "Dockerfile")!, "dockerfile"),
    test,
    platforms: plats.join(","),
    cache,
    push: false,
    scan: false,
    severity: o.str("severity", "CRITICAL,HIGH")!,
    sign: false,
    sbom: false,
    deploy: false,
    approval: false,
    rollback: false,
    deployDir: /^\/[A-Za-z0-9_./-]{1,200}$/.test(o.str("deployDir", "/srv/app")!) ? o.str("deployDir", "/srv/app")! : invalid("deployDir"),
    semver: true,
    ...flags,
  };
}

// ------------------------------------------------------------------------------------------------- shared fragments
const LOGIN: Record<Pipe["registry"], { user: string; pass: string; host: string }> = {
  ghcr: { user: "${{ github.actor }}", pass: "${{ secrets.GITHUB_TOKEN }}", host: "ghcr.io" },
  dockerhub: { user: "${{ secrets.DOCKERHUB_USERNAME }}", pass: "${{ secrets.DOCKERHUB_TOKEN }}", host: "docker.io" },
  gitlab: { user: "${{ secrets.REGISTRY_USER }}", pass: "${{ secrets.REGISTRY_TOKEN }}", host: "registry.gitlab.com" },
  custom: { user: "${{ vars.REGISTRY_USER }}", pass: "${{ secrets.REGISTRY_TOKEN }}", host: "" },
};
const remoteCmd = (p: Pipe, tag: string) =>
  `cd ${p.deployDir} && IMAGE_TAG=${tag} docker compose pull && IMAGE_TAG=${tag} docker compose up -d --wait`;
/** Shell lines that deploy over SSH with a pinned host key (no StrictHostKeyChecking=no). Variables: SSH_PRIVATE_KEY, SSH_KNOWN_HOSTS, DEPLOY_USER, DEPLOY_HOST. */
const sshLines = (p: Pipe, tag: string): string[] => [
  "mkdir -p ~/.ssh && chmod 700 ~/.ssh",
  'printf "%s\\n" "$SSH_PRIVATE_KEY" > ~/.ssh/deploy_key && chmod 600 ~/.ssh/deploy_key',
  'printf "%s\\n" "$SSH_KNOWN_HOSTS" > ~/.ssh/known_hosts',
  `ssh -i ~/.ssh/deploy_key -o StrictHostKeyChecking=yes "$DEPLOY_USER@$DEPLOY_HOST" '${remoteCmd(p, tag)}'`,
  "rm -f ~/.ssh/deploy_key",
];
const buildxArgs = (p: Pipe, tags: string[], cacheRef: string): string => {
  const a = ["docker", "buildx", "build", "--file", p.dockerfile, "--platform", p.platforms, ...tags.flatMap((t) => ["--tag", t])];
  if (p.cache === "registry")
    a.push("--cache-from", `type=registry,ref=${cacheRef}`, "--cache-to", `type=registry,ref=${cacheRef},mode=max`);
  if (p.sbom) a.push("--sbom=true", "--provenance=mode=max");
  a.push(p.push ? "--push" : p.platforms.includes(",") ? "--output type=cacheonly" : "--load", p.context);
  return a.join(" ");
};
const cacheRef = (p: Pipe) => `${p.image}:buildcache`;
const dockerLoginSh = (host: string, user: string, tokenVar: string) =>
  `echo "$${tokenVar}" | docker login ${host} -u "${user}" --password-stdin`;

// ------------------------------------------------------------------------------------------------- GitHub Actions
function github(p: Pipe): string {
  const steps: Record<string, unknown>[] = [{ uses: "actions/checkout@v4" }];
  if (p.test) steps.push({ name: "Test", run: p.test });
  // anything but the runner's own amd64 has to be named, and needs QEMU emulation
  const cross = p.platforms !== "linux/amd64";
  if (cross) steps.push({ uses: "docker/setup-qemu-action@v3" });
  steps.push({ uses: "docker/setup-buildx-action@v3" });
  const L = LOGIN[p.registry];
  if (p.push)
    steps.push({
      name: "Log in to the registry",
      if: "github.event_name != 'pull_request'",
      uses: "docker/login-action@v3",
      with: { ...(L.host ? { registry: L.host } : { registry: "${{ vars.REGISTRY_HOST }}" }), username: L.user, password: L.pass },
    });
  steps.push({
    id: "meta",
    uses: "docker/metadata-action@v5",
    with: {
      images: p.image,
      tags: [
        "type=ref,event=branch",
        "type=ref,event=pr",
        ...(p.semver ? ["type=semver,pattern={{version}}", "type=semver,pattern={{major}}.{{minor}}"] : []),
        "type=sha",
      ].join("\n"),
    },
  });
  const w: Record<string, unknown> = {
    context: p.context,
    file: p.dockerfile,
    push: p.push ? "${{ github.event_name != 'pull_request' }}" : false,
    tags: "${{ steps.meta.outputs.tags }}",
    labels: "${{ steps.meta.outputs.labels }}",
  };
  if (cross) w.platforms = p.platforms;
  if (p.cache === "gha") Object.assign(w, { "cache-from": "type=gha", "cache-to": "type=gha,mode=max" });
  if (p.cache === "registry")
    Object.assign(w, { "cache-from": `type=registry,ref=${cacheRef(p)}`, "cache-to": `type=registry,ref=${cacheRef(p)},mode=max` });
  if (p.sbom) Object.assign(w, { sbom: true, provenance: "mode=max" });
  steps.push({ id: "build", uses: "docker/build-push-action@v6", with: w });
  if (p.scan)
    steps.push({
      name: "Scan the image",
      uses: "aquasecurity/trivy-action@0.28.0",
      with: {
        "image-ref": `${p.image}:\${{ steps.meta.outputs.version }}`,
        severity: p.severity,
        "exit-code": "1",
        "ignore-unfixed": true,
      },
    });
  if (p.sign)
    steps.push(
      { uses: "sigstore/cosign-installer@v3" },
      {
        name: "Sign the image by digest (keyless)",
        if: "github.event_name != 'pull_request'",
        run: `cosign sign --yes ${p.image}@\${{ steps.build.outputs.digest }}`,
      },
    );
  const perms: Record<string, string> = {
    contents: "read",
    ...(p.push && p.registry === "ghcr" ? { packages: "write" } : {}),
    ...(p.sign ? { "id-token": "write" } : {}),
  };
  const jobs: Record<string, unknown> = { build: { "runs-on": "ubuntu-latest", permissions: perms, steps } };
  if (p.deploy) {
    jobs.deploy = {
      needs: "build",
      "runs-on": "ubuntu-latest",
      if: `github.ref == 'refs/heads/${p.branch}'`,
      ...(p.approval ? { environment: "production" } : {}),
      steps: [
        {
          name: "Deploy over SSH",
          env: {
            SSH_PRIVATE_KEY: "${{ secrets.SSH_PRIVATE_KEY }}",
            SSH_KNOWN_HOSTS: "${{ secrets.SSH_KNOWN_HOSTS }}",
            DEPLOY_USER: "${{ vars.DEPLOY_USER }}",
            DEPLOY_HOST: "${{ vars.DEPLOY_HOST }}",
          },
          run: sshLines(p, "sha-${GITHUB_SHA::7}").join("\n"),
        },
      ],
    };
  }
  const on = p.rollback
    ? { workflow_dispatch: { inputs: { tag: { description: "Image tag to roll back to", required: true } } } }
    : { push: { branches: [p.branch], tags: ["v*"] }, pull_request: { branches: [p.branch] } };
  if (p.rollback) {
    const tag = "${{ inputs.tag }}";
    return stringifyYaml(
      {
        name: "rollback",
        on,
        permissions: { contents: "read" },
        jobs: {
          rollback: {
            "runs-on": "ubuntu-latest",
            ...(p.approval ? { environment: "production" } : {}),
            steps: [
              {
                name: "Redeploy the chosen tag",
                env: {
                  SSH_PRIVATE_KEY: "${{ secrets.SSH_PRIVATE_KEY }}",
                  SSH_KNOWN_HOSTS: "${{ secrets.SSH_KNOWN_HOSTS }}",
                  DEPLOY_USER: "${{ vars.DEPLOY_USER }}",
                  DEPLOY_HOST: "${{ vars.DEPLOY_HOST }}",
                  TAG: tag,
                },
                run: sshLines(p, '"$TAG"').join("\n"),
              },
            ],
          },
        },
      },
      { indent: 2 },
    );
  }
  return stringifyYaml(
    {
      name: "docker",
      on,
      permissions: { contents: "read" },
      concurrency: { group: "${{ github.workflow }}-${{ github.ref }}", "cancel-in-progress": true },
      jobs,
    },
    { indent: 2 },
  );
}

// ------------------------------------------------------------------------------------------------- GitLab CI
function gitlab(p: Pipe): string {
  const r =
    p.registry === "gitlab"
      ? { user: "$CI_REGISTRY_USER", tok: "CI_REGISTRY_PASSWORD", host: "$CI_REGISTRY" }
      : { user: "$REGISTRY_USER", tok: "REGISTRY_TOKEN", host: p.host };
  const img = p.registry === "gitlab" ? "$CI_REGISTRY_IMAGE" : p.image;
  const tagRef = p.rollback ? "$TAG" : "$CI_COMMIT_SHORT_SHA";
  const dind = { image: "docker:27", services: ["docker:27-dind"], variables: { DOCKER_TLS_CERTDIR: "/certs" } };
  const build: Record<string, unknown> = {
    stage: "build",
    ...dind,
    script: [
      dockerLoginSh(r.host, r.user, r.tok),
      `docker buildx create --use --name ci >/dev/null`,
      buildxArgs({ ...p, push: p.push }, [`${img}:${tagRef}`, ...(p.push ? [`${img}:latest-${p.branch}`] : [])], `${img}:buildcache`),
    ],
    rules: [{ if: "$CI_PIPELINE_SOURCE == 'merge_request_event'" }, { if: `$CI_COMMIT_BRANCH == "${p.branch}"` }],
  };
  const jobs: Record<string, unknown> = {};
  const stages: string[] = [];
  if (p.test) {
    stages.push("test");
    jobs.test = { stage: "test", script: [p.test] };
  }
  stages.push("build");
  jobs.build = build;
  if (p.scan) {
    stages.push("scan");
    jobs.scan = {
      stage: "scan",
      image: { name: "aquasec/trivy:0.57.1", entrypoint: [""] },
      script: [`trivy image --severity ${p.severity} --exit-code 1 --ignore-unfixed ${img}:${tagRef}`],
      rules: [{ if: `$CI_COMMIT_BRANCH == "${p.branch}"` }],
    };
  }
  if (p.sign) {
    stages.push("sign");
    jobs.sign = {
      stage: "sign",
      image: "gcr.io/projectsigstore/cosign:v2.4.1",
      script: [`cosign sign --yes --key env://COSIGN_PRIVATE_KEY ${img}:${tagRef}`],
      rules: [{ if: `$CI_COMMIT_BRANCH == "${p.branch}"` }],
    };
  }
  if (p.deploy || p.rollback) {
    stages.push("deploy");
    jobs[p.rollback ? "rollback" : "deploy"] = {
      stage: "deploy",
      image: "alpine:3.21",
      before_script: ["apk add --no-cache openssh-client"],
      script: sshLines(p, p.rollback ? '"$TAG"' : "$CI_COMMIT_SHORT_SHA"),
      environment: "production",
      ...(p.approval || p.rollback ? { when: "manual" } : {}),
      rules: [{ if: `$CI_COMMIT_BRANCH == "${p.branch}"`, when: p.approval || p.rollback ? "manual" : "on_success" }],
    };
    if (p.rollback) delete (jobs.rollback as Record<string, unknown>).when;
  }
  return `# Variables to define in Settings > CI/CD (masked/protected): ${p.registry === "gitlab" ? "" : "REGISTRY_USER, REGISTRY_TOKEN, "}${p.sign ? "COSIGN_PRIVATE_KEY (file or masked), COSIGN_PASSWORD, " : ""}${p.deploy || p.rollback ? "SSH_PRIVATE_KEY, SSH_KNOWN_HOSTS, DEPLOY_USER, DEPLOY_HOST" : ""}\n# docker:dind needs a privileged runner: use a dedicated runner or switch to Kaniko/BuildKit rootless.\n${stringifyYaml({ stages, ...jobs }, { indent: 2 })}`;
}

// ------------------------------------------------------------------------------------------------- Jenkins
function jenkins(p: Pipe): string {
  const S: string[] = [];
  if (p.test) S.push(`    stage('Test') { steps { sh '${p.test}' } }`);
  const local = { ...p, push: false, platforms: p.platforms.split(",")[0] };
  S.push(`    stage('Build') { steps { sh '${buildxArgs(local, [`${p.image}:build`], cacheRef(p))}' } }`);
  if (p.scan)
    S.push(`    stage('Scan') { steps { sh 'trivy image --severity ${p.severity} --exit-code 1 --ignore-unfixed ${p.image}:build' } }`);
  if (p.push)
    S.push(`    stage('Push') {
      when { branch '${p.branch}' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'registry-credentials', usernameVariable: 'REG_USER', passwordVariable: 'REG_TOKEN')]) {
          sh '''
            echo "$REG_TOKEN" | docker login ${p.host} -u "$REG_USER" --password-stdin
            ${buildxArgs({ ...p, push: true }, [`${p.image}:$GIT_COMMIT`], cacheRef(p))}
            docker logout ${p.host}
          '''
        }
      }
    }`);
  if (p.sign)
    S.push(
      `    stage('Sign') {\n      steps { withCredentials([file(credentialsId: 'cosign-key', variable: 'COSIGN_KEY'), string(credentialsId: 'cosign-password', variable: 'COSIGN_PASSWORD')]) { sh 'cosign sign --yes --key "$COSIGN_KEY" ${p.image}:"$GIT_COMMIT"' } }\n    }`,
    );
  if (p.deploy || p.rollback) {
    const input = p.approval || p.rollback ? `      input { message 'Deploy to production?'\n              ok 'Deploy' }\n` : "";
    S.push(
      `    stage('${p.rollback ? "Rollback" : "Deploy"}') {\n      when { branch '${p.branch}' }\n${input}      steps {\n        sshagent(credentials: ['deploy-ssh-key']) {\n          sh '''\n            ssh -o StrictHostKeyChecking=yes "$DEPLOY_USER@$DEPLOY_HOST" '${remoteCmd(p, p.rollback ? "$TAG" : "$GIT_COMMIT")}'\n          '''\n        }\n      }\n    }`,
    );
  }
  return `// Credentials (Jenkins > Credentials): registry-credentials${p.sign ? ", cosign-key, cosign-password" : ""}${p.deploy || p.rollback ? ", deploy-ssh-key (add the server to known_hosts on the agent)" : ""}.\n// The secret is expanded by the shell from the environment, never by Groovy string interpolation.\npipeline {\n  agent any\n  options { timeout(time: 30, unit: 'MINUTES'); disableConcurrentBuilds() }\n${p.rollback ? "  parameters { string(name: 'TAG', description: 'Image tag to roll back to') }\n" : ""}  stages {\n${S.join("\n")}\n  }\n}\n`;
}

// ------------------------------------------------------------------------------------------------- Azure DevOps
function azure(p: Pipe): string {
  const tag = p.rollback ? "${{ parameters.tag }}" : "$(Build.SourceVersion)";
  const steps: unknown[] = [];
  if (p.test) steps.push({ script: p.test, displayName: "Test" });
  if (p.platforms === "linux/amd64")
    steps.push({
      task: "Docker@2",
      displayName: p.push ? "Build and push" : "Build",
      inputs: {
        command: p.push ? "buildAndPush" : "build",
        repository: p.image.split("/").slice(1).join("/") || p.image,
        dockerfile: p.dockerfile,
        buildContext: p.context,
        containerRegistry: "registryServiceConnection",
        tags: tag,
      },
    });
  else {
    // Docker@2 cannot select a target platform, so it only signs in and buildx does the build
    if (p.push)
      steps.push({ task: "Docker@2", displayName: "Log in", inputs: { command: "login", containerRegistry: "registryServiceConnection" } });
    steps.push({
      script: [
        "# Other architectures need QEMU binfmt handlers registered on the agent host beforehand (see tonistiigi/binfmt)",
        "docker buildx create --use --name ci",
        buildxArgs(p, [`${p.image}:${tag}`], cacheRef(p)),
      ].join("\n"),
      displayName: p.push ? "Build and push" : "Build",
    });
  }
  if (p.scan)
    steps.push({
      script: `docker run --rm aquasec/trivy:0.57.1 image --severity ${p.severity} --exit-code 1 --ignore-unfixed ${p.image}:${tag}`,
      displayName: "Scan",
    });
  if (p.sign)
    steps.push({
      script: `cosign sign --yes --key env://COSIGN_PRIVATE_KEY ${p.image}:${tag}`,
      displayName: "Sign",
      env: { COSIGN_PRIVATE_KEY: "$(COSIGN_PRIVATE_KEY)", COSIGN_PASSWORD: "$(COSIGN_PASSWORD)" },
    });
  const stages: unknown[] = [{ stage: "Build", jobs: [{ job: "build", pool: { vmImage: "ubuntu-latest" }, steps }] }];
  if (p.deploy || p.rollback)
    stages.push({
      stage: p.rollback ? "Rollback" : "Deploy",
      dependsOn: "Build",
      condition: `and(succeeded(), eq(variables['Build.SourceBranchName'], '${p.branch}'))`,
      jobs: [
        {
          deployment: "deploy",
          environment: "production",
          pool: { vmImage: "ubuntu-latest" },
          strategy: {
            runOnce: {
              deploy: {
                steps: [
                  {
                    script: sshLines(p, p.rollback ? '"$TAG"' : "$(Build.SourceVersion)").join("\n"),
                    displayName: "Deploy over SSH",
                    env: {
                      SSH_PRIVATE_KEY: "$(SSH_PRIVATE_KEY)",
                      SSH_KNOWN_HOSTS: "$(SSH_KNOWN_HOSTS)",
                      DEPLOY_USER: "$(DEPLOY_USER)",
                      DEPLOY_HOST: "$(DEPLOY_HOST)",
                      ...(p.rollback ? { TAG: "${{ parameters.tag }}" } : {}),
                    },
                  },
                ],
              },
            },
          },
        },
      ],
    });
  return `# Create the service connection 'registryServiceConnection' and mark SSH/cosign variables secret.${p.approval || p.rollback ? "\n# Approvals: add an approval check to the 'production' environment (Pipelines > Environments)." : ""}\n${stringifyYaml({ trigger: { branches: { include: [p.branch] } }, ...(p.rollback ? { parameters: [{ name: "tag", type: "string" }] } : {}), stages }, { indent: 2 })}`;
}

// ------------------------------------------------------------------------------------------------- Bitbucket
function bitbucket(p: Pipe): string {
  const login = dockerLoginSh(p.host, "$REGISTRY_USER", "REGISTRY_TOKEN");
  const tag = "$BITBUCKET_COMMIT";
  const steps: unknown[] = [];
  if (p.test) steps.push({ step: { name: "Test", script: [p.test] } });
  steps.push({
    step: {
      name: p.push ? "Build and push" : "Build",
      services: ["docker"],
      caches: ["docker"],
      script: [...(p.push ? [login] : []), buildxArgs(p, [`${p.image}:${tag}`], cacheRef(p))],
    },
  });
  if (p.scan)
    steps.push({
      step: {
        name: "Scan",
        services: ["docker"],
        script: [`docker run --rm aquasec/trivy:0.57.1 image --severity ${p.severity} --exit-code 1 --ignore-unfixed ${p.image}:${tag}`],
      },
    });
  if (p.sign)
    steps.push({
      step: {
        name: "Sign",
        image: "gcr.io/projectsigstore/cosign:v2.4.1",
        script: [`cosign sign --yes --key env://COSIGN_PRIVATE_KEY ${p.image}:${tag}`],
      },
    });
  if (p.deploy || p.rollback)
    steps.push({
      step: {
        name: p.rollback ? "Rollback" : "Deploy",
        deployment: "production",
        ...(p.approval || p.rollback ? { trigger: "manual" } : {}),
        script: sshLines(p, p.rollback ? '"$TAG"' : tag),
      },
    });
  return `# Repository variables (secured): REGISTRY_USER, REGISTRY_TOKEN${p.sign ? ", COSIGN_PRIVATE_KEY, COSIGN_PASSWORD" : ""}${p.deploy || p.rollback ? ", SSH_PRIVATE_KEY, SSH_KNOWN_HOSTS, DEPLOY_USER, DEPLOY_HOST" : ""}\n${stringifyYaml({ image: "atlassian/default-image:4", definitions: { services: { docker: { memory: 2048 } } }, pipelines: { branches: { [p.branch]: steps } } }, { indent: 2 })}`;
}

// ------------------------------------------------------------------------------------------------- CircleCI
function circleci(p: Pipe): string {
  const tag = "$CIRCLE_SHA1";
  const jobSteps: unknown[] = ["checkout", { setup_remote_docker: { docker_layer_caching: false } }];
  if (p.test) jobSteps.push({ run: { name: "Test", command: p.test } });
  if (p.push) jobSteps.push({ run: { name: "Log in", command: dockerLoginSh(p.host, "$REGISTRY_USER", "REGISTRY_TOKEN") } });
  jobSteps.push({ run: { name: "Build", command: buildxArgs(p, [`${p.image}:${tag}`], cacheRef(p)) } });
  if (p.scan)
    jobSteps.push({
      run: {
        name: "Scan",
        command: `docker run --rm aquasec/trivy:0.57.1 image --severity ${p.severity} --exit-code 1 --ignore-unfixed ${p.image}:${tag}`,
      },
    });
  const jobs: Record<string, unknown> = { build: { docker: [{ image: "cimg/base:2025.01" }], steps: jobSteps } };
  const wf: unknown[] = [{ build: { filters: { branches: { only: p.branch } } } }];
  if (p.deploy || p.rollback) {
    jobs.deploy = {
      docker: [{ image: "cimg/base:2025.01" }],
      steps: ["checkout", { run: { name: "Deploy over SSH", command: sshLines(p, p.rollback ? '"$TAG"' : tag).join("\n") } }],
    };
    if (p.approval || p.rollback) wf.push({ hold: { type: "approval", requires: ["build"] } });
    wf.push({ deploy: { requires: [p.approval || p.rollback ? "hold" : "build"] } });
  }
  return `# Project settings: REGISTRY_USER, REGISTRY_TOKEN${p.sign ? ", COSIGN_PRIVATE_KEY" : ""}${p.deploy || p.rollback ? ", SSH_PRIVATE_KEY, SSH_KNOWN_HOSTS, DEPLOY_USER, DEPLOY_HOST (and TAG for a rollback run)" : ""}\n${stringifyYaml({ version: 2.1, jobs, workflows: { docker: { jobs: wf } } }, { indent: 2 })}`;
}

export const RENDER: Record<Platform, (p: Pipe) => string> = { github, gitlab, jenkins, azure, bitbucket, circleci };
export const FILE: Record<Platform, string> = {
  github: ".github/workflows/docker.yml",
  gitlab: ".gitlab-ci.yml",
  jenkins: "Jenkinsfile",
  azure: "azure-pipelines.yml",
  bitbucket: "bitbucket-pipelines.yml",
  circleci: ".circleci/config.yml",
};
export const MIME: Record<Platform, string> = {
  github: "text/yaml",
  gitlab: "text/yaml",
  jenkins: "text/plain",
  azure: "text/yaml",
  bitbucket: "text/yaml",
  circleci: "text/yaml",
};
