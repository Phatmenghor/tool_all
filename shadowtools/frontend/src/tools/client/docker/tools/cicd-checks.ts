/* Docker Tools: CI/CD configuration validator and pipeline analyzer. Static text checks plus the YAML family's structural checks for GitHub Actions and GitLab CI; nothing is executed and secret values are never printed. */
import { documentValue, parseYaml } from "../../yaml/core";
import { inspectGithub, inspectGitlab } from "../../yaml/tools/platform/ci";
import { docLines, inputD, lim, pick, tool, type DockerTool } from "../core/c-kit";
import { redact } from "../core/c-kit";
import { out } from "../core/spec";

type Plat = "github" | "gitlab" | "jenkins" | "azure" | "bitbucket" | "circleci" | "unknown";
export function detect(text: string): Plat {
  if (/^\s*pipeline\s*\{/m.test(text) || /^\s*node\s*\{/m.test(text)) return "jenkins";
  if (/^\s*pipelines:\s*$/m.test(text)) return "bitbucket";
  if (/^\s*workflows:\s*$/m.test(text) && /^\s*version:\s*2/m.test(text)) return "circleci";
  if (/^\s*jobs:\s*$/m.test(text) && (/^\s*on:|^\s*"on":|^\s*runs-on:|^\s*\s+uses:/m.test(text) || /runs-on:/.test(text))) return "github";
  if (
    /^\s*(trigger:|pool:|stages:[\s\S]*?- stage:|steps:[\s\S]*?- (task|script):)/m.test(text) &&
    /\btask:\s*\w+@\d|vmImage|- stage:/.test(text)
  )
    return "azure";
  if (/^\s*(stages:|[A-Za-z0-9_.-]+:\s*$)[\s\S]*\bscript:/m.test(text)) return "gitlab";
  return "unknown";
}

interface Hit {
  sev: "error" | "warning" | "info";
  line: number;
  en: string;
  kh: string;
}
const SECRET_KEY =
  /\b([A-Za-z0-9_.-]*(?:password|passwd|secret|token|api[_-]?key|private[_-]?key|credential)[A-Za-z0-9_.-]*)\s*[:=]\s*(\S+)/i;
const SAFE_VALUE = /^["']?(\$|\$\{\{|\$\(|<|%|\{\{|\*\*\*|null|~|""|''|true|false|\[|\||>)/i;

export function check(text: string): { plat: Plat; hits: Hit[]; lines: string[] } {
  const lines = docLines(text);
  const plat = detect(text);
  const hits: Hit[] = [];
  const add = (sev: Hit["sev"], line: number, en: string, kh: string) => hits.push({ sev, line, en, kh });
  lines.forEach((raw, i) => {
    const l = raw.slice(0, 2000);
    const n = i + 1;
    if (/^\s*#/.test(l)) return;
    if (/docker\s+login\b[^\n]*\s(-p\b|--password\b(?!-stdin))/.test(l))
      add(
        "error",
        n,
        "docker login with the password on the command line: it appears in process lists and logs. Use --password-stdin.",
        "docker login ជាមួយពាក្យសម្ងាត់លើបន្ទាត់ពាក្យបញ្ជា៖ វាលេចក្នុងបញ្ជីដំណើរការ និង log។ ប្រើ --password-stdin។",
      );
    if (/StrictHostKeyChecking[ =]no|UserKnownHostsFile[ =]\/dev\/null/.test(l))
      add(
        "error",
        n,
        "SSH host key checking is disabled: pin the host key in known_hosts.",
        "ការត្រួតពិនិត្យ host key SSH ត្រូវបានបិទ៖ ចាក់សោ host key ក្នុង known_hosts។",
      );
    if (
      /NODE_TLS_REJECT_UNAUTHORIZED[=:]\s*["']?0|\bcurl\b[^\n|]*\s-k\b|--insecure\b|insecure-registr|GIT_SSL_NO_VERIFY|verify[_-]?ssl[=:]\s*false/i.test(
        l,
      )
    )
      add(
        "error",
        n,
        "TLS certificate verification is disabled: fix the certificate or add the CA instead.",
        "ការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ TLS ត្រូវបានបិទ៖ ជួសជុលវិញ្ញាបនបត្រ ឬបន្ថែម CA ជំនួស។",
      );
    const sk = SECRET_KEY.exec(l);
    if (sk && !SAFE_VALUE.test(sk[2]) && sk[2].length >= 4 && !/^(secrets|vars|env)\./i.test(sk[2]))
      add(
        "error",
        n,
        `A value for "${sk[1]}" looks hardcoded: move it to a CI secret (the value is not shown here).`,
        `តម្លៃសម្រាប់ "${sk[1]}" មើលទៅដូចជាសរសេរជាប់៖ ផ្លាស់ទីវាទៅ secret CI (តម្លៃមិនត្រូវបានបង្ហាញទេ)។`,
      );
    if (
      /(\bimage:\s*|FROM\s+|docker\s+(pull|run)\s+[^\n]*?)[A-Za-z0-9._/-]+:latest\b/.test(l) ||
      (/\bimage:\s*["']?[A-Za-z0-9._/-]+["']?\s*$/.test(l) && !/[:@$]/.test(l.split("image:")[1] ?? "x:"))
    )
      add(
        "warning",
        n,
        "An image without a version tag or with :latest changes without notice: pin a version or digest.",
        "image គ្មាន tag កំណែ ឬមាន :latest ផ្លាស់ប្តូរដោយមិនប្រាប់៖ ចាក់សោកំណែ ឬ digest។",
      );
    if (/\bprivileged:\s*true\b|--privileged\b/.test(l))
      add(
        "warning",
        n,
        "Privileged containers give the job root on the runner host.",
        "container ដែលមានសិទ្ធិពិសេសផ្តល់ការងារ root លើ host runner។",
      );
    if (/docker\.sock/.test(l))
      add(
        "warning",
        n,
        "Mounting the Docker socket gives the job control of the host's Docker daemon.",
        "mount socket Docker ផ្តល់ការងារនូវការគ្រប់គ្រង Docker daemon របស់ host។",
      );
    if (/DOCKER_TLS_CERTDIR:\s*["']{2}|DOCKER_HOST:\s*tcp:\/\/[^\s]*:2375/.test(l))
      add(
        "warning",
        n,
        "Docker-in-Docker without TLS (port 2375): enable TLS with DOCKER_TLS_CERTDIR=/certs.",
        "Docker-in-Docker គ្មាន TLS (ច្រក 2375)៖ បើក TLS ជាមួយ DOCKER_TLS_CERTDIR=/certs។",
      );
    const act = /\buses:\s*([\w.-]+\/[\w./-]+)@(\S+)/.exec(l);
    if (act && !/^[0-9a-f]{40}$/i.test(act[2]))
      add(
        /^(main|master|latest|head)$/i.test(act[2]) ? "warning" : "info",
        n,
        `Action ${act[1]}@${act[2]} is not pinned to a commit SHA.`,
        `action ${act[1]}@${act[2]} មិនត្រូវបានចាក់សោទៅ commit SHA ទេ។`,
      );
    if (/pull_request_target/.test(l))
      add(
        "warning",
        n,
        "pull_request_target runs with secrets: never check out and run code from the pull request in it.",
        "pull_request_target ដំណើរការជាមួយ secret៖ កុំ checkout និងដំណើរការកូដពី pull request ក្នុងវា។",
      );
    if (
      /\$\{\{\s*github\.event\.(issue|pull_request|comment|head_commit)[^}]*(title|body|message|ref)\b[^}]*\}\}/.test(l) &&
      /\brun:|^\s+-?\s*[a-z]/.test(l)
    )
      add(
        "warning",
        n,
        "Untrusted event text used in a script can inject commands: pass it through an environment variable.",
        "អត្ថបទព្រឹត្តិការណ៍ដែលមិនទុកចិត្តដែលប្រើក្នុងស្គ្រីបអាចបញ្ចូលពាក្យបញ្ជា៖ បញ្ជូនវាតាមអថេរបរិស្ថាន។",
      );
    if (/\bdocker\s+(push|build)\b/.test(l) && /\b(sudo)\b/.test(l))
      add("info", n, "sudo is not needed for docker on a CI runner image.", "មិនត្រូវការ sudo សម្រាប់ docker លើ runner CI ទេ។");
  });
  if (plat === "github" && !/^\s*permissions:/m.test(text))
    add(
      "warning",
      1,
      "No permissions block: the token gets the repository default. Declare the least privilege.",
      "គ្មានប្លុក permissions៖ token ទទួលលំនាំដើមរបស់ repository។ ប្រកាសសិទ្ធិតិចបំផុត។",
    );
  if (
    /docker\s+(buildx\s+)?build\b|build-push-action/.test(text) &&
    !/cache-from|--cache-from|type=gha|cache:|restore_cache|save_cache|docker_layer_caching/.test(text)
  )
    add(
      "info",
      1,
      "No build cache is configured: every run rebuilds all layers.",
      "គ្មាន build cache ត្រូវបានកំណត់៖ រាល់ការដំណើរការ build layer ទាំងអស់ឡើងវិញ។",
    );
  if (/docker\s+push|push:\s*true|buildAndPush|--push/.test(text) && !/trivy|grype|docker scout|snyk|scan/i.test(text))
    add("info", 1, "The image is pushed without a vulnerability scan step.", "image ត្រូវបាន push ដោយគ្មានជំហានស្កេនភាពងាយរងគ្រោះ។");
  if (plat !== "github" && plat !== "gitlab") return { plat, hits, lines };
  try {
    const docs = parseYaml(text);
    const value = documentValue(docs[0]);
    const fs = plat === "github" ? inspectGithub(value) : inspectGitlab(value);
    for (const f of fs.slice(0, 50)) {
      if (/\b(pin|SHA|permissions)\b/i.test(f.message) && hits.some((h) => h.line === 1 || h.en.includes("pinned"))) continue;
      hits.push({ sev: f.severity, line: 0, en: `${f.path}: ${f.message}`, kh: `${f.path}: ${f.message}` });
    }
  } catch {
    hits.push({
      sev: "error",
      line: 0,
      en: "The file is not valid YAML or is too large to parse here.",
      kh: "ឯកសារមិនមែនជា YAML ត្រឹមត្រូវ ឬធំពេកមិនអាច parse នៅទីនេះ។",
    });
  }
  return { plat, hits, lines };
}

const validator = tool({
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ការកំណត់ CI/CD សម្រាប់ Docker",
  ov: [
    "Checks a pasted CI/CD file (GitHub Actions, GitLab CI, Jenkinsfile, Azure DevOps, Bitbucket, CircleCI) for Docker mistakes: password on the command line, disabled SSH or TLS verification, hardcoded secrets, latest tags, privileged mode, the Docker socket, unpinned actions, and structure problems.",
    "ពិនិត្យឯកសារ CI/CD ដែលបានបិទភ្ជាប់ (GitHub Actions, GitLab CI, Jenkinsfile, Azure DevOps, Bitbucket, CircleCI) រកកំហុស Docker៖ ពាក្យសម្ងាត់លើបន្ទាត់ពាក្យបញ្ជា ការបិទការផ្ទៀងផ្ទាត់ SSH ឬ TLS secret សរសេរជាប់ tag latest របៀបពិសេស socket Docker action មិនចាក់សោ និងបញ្ហារចនាសម្ព័ន្ធ។",
  ],
  use: ["Use it as a review step before you commit a pipeline.", "ប្រើវាជាជំហានពិនិត្យមុន commit pipeline។"],
  limit: lim(
    "Line patterns and the YAML family's GitHub/GitLab structure checks, not a run of the pipeline. Findings show the line and the key name, never the secret value. Jenkins, Azure, Bitbucket and CircleCI get pattern checks only.",
    "លំនាំបន្ទាត់ និងការត្រួតពិនិត្យរចនាសម្ព័ន្ធ GitHub/GitLab របស់ក្រុម YAML មិនមែនការដំណើរការ pipeline ទេ។ លទ្ធផលបង្ហាញបន្ទាត់ និងឈ្មោះ key មិនដែលតម្លៃ secret ទេ។ Jenkins, Azure, Bitbucket និង CircleCI ទទួលតែការត្រួតពិនិត្យលំនាំ។",
    "pasted",
  ),
  sensitive: true,
  input: true,
  options: [inputD("Paste the CI/CD file.", "បិទភ្ជាប់ឯកសារ CI/CD។")],
  samples: [
    {
      input:
        "name: ci\non: push\njobs:\n  b:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@main\n      - run: docker login -u me -p hunter2secret ghcr.io\n      - run: docker build -t app:latest .\n",
    },
    {
      input:
        'stages: [build]\nbuild:\n  stage: build\n  image: docker:27\n  services: [docker:27-dind]\n  variables:\n    DOCKER_TLS_CERTDIR: "/certs"\n  script:\n    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"\n    - docker build -t "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA" .\n',
    },
  ],
  related: ["docker-ci-cd-pipeline-analyzer", "docker-ci-cd-reference", "docker-github-actions-workflow-generator"],
  refs: ["github-actions", "login-reference", "engine-security"],
  run: (_o, text) => {
    const { plat, hits } = check(text);
    const L = [`# ${pick(["CI/CD configuration check", "ការត្រួតពិនិត្យការកំណត់ CI/CD"])}`, "", `${pick(["Detected", "រកឃើញ"])}: ${plat}`, ""];
    const order = { error: 0, warning: 1, info: 2 } as const;
    hits.sort((a, b) => order[a.sev] - order[b.sev] || a.line - b.line);
    if (!hits.length) L.push(pick(["No problems found by these checks.", "មិនរកឃើញបញ្ហាដោយការត្រួតពិនិត្យទាំងនេះទេ។"]));
    for (const h of hits.slice(0, 200)) L.push(`- **${h.sev}**${h.line ? ` (line ${h.line})` : ""}: ${redact(pick([h.en, h.kh]))}`);
    return out(L.join("\n"), "ci-validation.md", { errors: hits.filter((h) => h.sev === "error").length, platform: plat }, "text/markdown");
  },
});

const analyzer = tool({
  kh: "ឧបករណ៍វិភាគ Pipeline CI/CD សម្រាប់ Docker",
  ov: [
    "Summarises what a pasted CI/CD file does with Docker: the detected system, build, scan, sign, push and deploy steps, registries and images used, caching, platforms and where secrets are referenced by name.",
    "សង្ខេបអ្វីដែលឯកសារ CI/CD ដែលបានបិទភ្ជាប់ធ្វើជាមួយ Docker៖ ប្រព័ន្ធដែលរកឃើញ ជំហាន build scan sign push និង deploy registry និង image ដែលប្រើ caching វេទិកា និងកន្លែងដែល secret ត្រូវបានយោងតាមឈ្មោះ។",
  ],
  use: ["Use it to understand an inherited pipeline quickly.", "ប្រើវាដើម្បីយល់ pipeline ដែលទទួលមរតកបានលឿន។"],
  limit: lim(
    "Keyword detection on the text: a step hidden in an included or templated file is not seen. Secret references show names only.",
    "ការរកឃើញពាក្យគន្លឹះលើអត្ថបទ៖ ជំហានដែលលាក់ក្នុងឯកសារ include ឬ template មិនត្រូវបានឃើញទេ។ ឯកសារយោង secret បង្ហាញតែឈ្មោះ។",
    "pasted",
  ),
  sensitive: true,
  input: true,
  options: [inputD("Paste the CI/CD file.", "បិទភ្ជាប់ឯកសារ CI/CD។")],
  samples: [
    {
      input:
        "name: docker\non:\n  push:\n    branches: [main]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: docker/login-action@v3\n        with:\n          registry: ghcr.io\n          username: ${{ github.actor }}\n          password: ${{ secrets.GITHUB_TOKEN }}\n      - uses: docker/build-push-action@v6\n        with:\n          push: true\n          tags: ghcr.io/acme/app:1.0.0\n          cache-from: type=gha\n          platforms: linux/amd64,linux/arm64\n      - run: trivy image ghcr.io/acme/app:1.0.0\n",
    },
    {
      input:
        "pipeline {\n  agent any\n  stages {\n    stage('Build') { steps { sh 'docker build -t acme/app:1 .' } }\n    stage('Push') { steps { withCredentials([usernamePassword(credentialsId: 'reg', usernameVariable: 'U', passwordVariable: 'P')]) { sh 'echo \"$P\" | docker login -u \"$U\" --password-stdin' } } }\n  }\n}\n",
    },
  ],
  related: ["docker-ci-cd-configuration-validator", "docker-ci-cd-reference"],
  refs: ["github-actions", "build-cache", "buildkit"],
  run: (_o, text) => {
    const { plat, lines } = check(text);
    const j = lines.join("\n").slice(0, 2_000_000);
    const has = (re: RegExp) => re.test(j);
    const images = [
      ...new Set(
        [...j.matchAll(/\b(?:images?|image|tags?|--tag|-t|repository):?\s+["']?([A-Za-z0-9][A-Za-z0-9._/-]*(?::[A-Za-z0-9._-]+)?)/g)]
          .map((m) => m[1])
          .filter((s) => s.includes("/") || s.includes(":")),
      ),
    ].slice(0, 15);
    const secrets = [
      ...new Set(
        [...j.matchAll(/(?:secrets\.|credentialsId:\s*['"]|\$\{?)([A-Za-z_][A-Za-z0-9_-]{2,60})/g)]
          .map((m) => m[1])
          .filter((s) => /pass|token|secret|key|cred|registry|ssh|cosign/i.test(s)),
      ),
    ].slice(0, 30);
    const row = (en: string, kh: string, on: boolean) => `| ${pick([en, kh])} | ${on ? "yes" : "no"} |`;
    const L = [
      `# ${pick(["Pipeline summary", "សង្ខេប pipeline"])}`,
      "",
      `${pick(["System", "ប្រព័ន្ធ"])}: ${plat}`,
      "",
      "| | |",
      "| --- | --- |",
      row("build", "build", has(/docker\s+(buildx\s+)?build|build-push-action|buildAndPush|Docker@2/)),
      row("push", "push", has(/docker\s+push|push:\s*true|buildAndPush|--push/)),
      row("registry login", "ចូល registry", has(/docker\s+login|login-action|containerRegistry/)),
      row("login via stdin", "ចូលតាម stdin", has(/--password-stdin|login-action|containerRegistry/)),
      row("vulnerability scan", "ស្កេនភាពងាយរងគ្រោះ", has(/trivy|grype|docker scout|snyk/i)),
      row("signing (cosign)", "ចុះហត្ថលេខា (cosign)", has(/cosign|notation/i)),
      row("SBOM / provenance", "SBOM / provenance", has(/--sbom|sbom:|provenance|syft/i)),
      row("build cache", "build cache", has(/cache-from|type=gha|restore_cache|docker_layer_caching/)),
      row("multi-platform", "ពហុវេទិកា", has(/platforms?[:=\s]+["']?linux\/\w+[^\n]*,|--platform[= ]\S*,/)),
      row("deploy step", "ជំហាន deploy", has(/\bdeploy\b|compose up|docker stack deploy|kubectl|ssh /i)),
      row("manual approval", "ការយល់ព្រមដោយដៃ", has(/environment:|when:\s*manual|input\s*\{|type:\s*approval|trigger:\s*manual/)),
      "",
    ];
    L.push(
      `## ${pick(["Images referenced", "image ដែលបានយោង"])}`,
      "",
      ...(images.length ? images.map((i) => `- ${i}`) : ["-"]),
      "",
      `## ${pick(["Secrets referenced (names only)", "secret ដែលបានយោង (តែឈ្មោះ)"])}`,
      "",
      ...(secrets.length ? secrets.map((s) => `- ${s}`) : ["-"]),
    );
    return out(L.join("\n"), "ci-summary.md", { platform: plat }, "text/markdown");
  },
});

export const cicdChecks: Record<string, DockerTool> = {
  "docker-ci-cd-configuration-validator": validator,
  "docker-ci-cd-pipeline-analyzer": analyzer,
};
