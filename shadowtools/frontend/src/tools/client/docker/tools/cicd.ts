/* Docker Tools: CI/CD pipeline generators. One model (core/c-ci.ts) rendered for six CI systems; secrets are only ever referenced by CI variable names. Output only: nothing is run by this page. */
import {
  FILE,
  MIME,
  RENDER,
  cacheOption,
  ciOptions,
  deployDirOption,
  platformsOption,
  readPipe,
  severityOption,
  testOption,
  type Pipe,
} from "../core/c-ci";
import {
  bo,
  ident,
  image,
  inputD,
  invalid,
  lim,
  pick,
  se,
  shellOpt,
  tool,
  tx,
  type DockerOption,
  type DockerTool,
  type Sample,
} from "../core/c-kit";
import { Script, type Flavor } from "../core/c-script";
import { out } from "../core/spec";
import { cicdChecks } from "./cicd-checks";

const PIN: [string, string] = [
  " Action, image and tool versions are major or minor tags written for current releases: verify them and pin to commit SHAs or digests before production. The pipeline was not run on the CI service.",
  " កំណែ action image និងឧបករណ៍គឺជា tag ធំ ឬតូចដែលសរសេរសម្រាប់ការចេញផ្សាយបច្ចុប្បន្ន៖ ផ្ទៀងផ្ទាត់ និងចាក់សោទៅ commit SHA ឬ digest មុន production។ pipeline មិនត្រូវបានដំណើរការលើសេវា CI ទេ។",
];

interface Gen {
  kh: string;
  ov: [string, string];
  use: [string, string];
  flags: Partial<Pipe>;
  extra?: DockerOption[];
  fixed?: boolean;
  samples: [Sample, Sample];
  related: string[];
  sensitive?: boolean;
}
const FLAG_NAMES = ["push", "scan", "sign", "sbom", "deploy", "approval"] as const;

function gen(g: Gen): DockerTool {
  const opts = [
    ...(g.fixed ? ciOptions.filter((x) => x.name !== "platform") : ciOptions),
    platformsOption,
    cacheOption,
    testOption,
    ...(g.extra ?? []),
  ];
  const names = new Set(opts.map((x) => x.name));
  return tool({
    kh: g.kh,
    ov: g.ov,
    use: g.use,
    limit: lim(
      "Credentials are references to CI secrets or variables that you create; no value is ever written. Deployment uses SSH with a pinned host key, never StrictHostKeyChecking=no." +
        PIN[0],
      "ព័ត៌មានសម្ងាត់គឺជាឯកសារយោងទៅ secret ឬអថេរ CI ដែលអ្នកបង្កើត៖ គ្មានតម្លៃណាត្រូវបានសរសេរទេ។ ការ deploy ប្រើ SSH ជាមួយ host key ដែលចាក់សោ មិនដែល StrictHostKeyChecking=no។" +
        PIN[1],
      "generated",
    ),
    options: opts,
    sensitive: g.sensitive,
    samples: g.samples,
    related: ["docker-ci-cd-reference", "docker-ci-cd-configuration-validator", ...g.related],
    refs: ["github-actions", "build-cache", "buildkit", "login-reference"],
    run: (o) => {
      const flags: Partial<Pipe> = { ...g.flags };
      for (const f of FLAG_NAMES) if (names.has(f)) flags[f] = o.bool(f, g.flags[f] ?? false);
      const p = readPipe(o, flags);
      if (p.deploy && !p.push && !p.rollback) invalid("deploy needs push");
      return out(RENDER[p.platform](p), FILE[p.platform].split("/").pop()!, { platform: p.platform }, MIME[p.platform]);
    },
  });
}

const stageFlags = [
  bo("push", true, "Push the image to the registry on the default branch.", "push image ទៅ registry លើសាខាលំនាំដើម។"),
  bo("scan", false, "Add a Trivy vulnerability scan that fails the build.", "បន្ថែមការស្កេនភាពងាយរងគ្រោះ Trivy ដែលធ្វើឱ្យ build បរាជ័យ។"),
  severityOption,
  bo(
    "deploy",
    false,
    "Add a deploy stage (SSH to a server running Docker Compose).",
    "បន្ថែមដំណាក់កាល deploy (SSH ទៅ server ដែលដំណើរការ Docker Compose)។",
  ),
  bo("approval", true, "Require a manual approval before deploying.", "តម្រូវការយល់ព្រមដោយដៃមុន deploy។"),
  deployDirOption,
];

const fixedGen = (kh: string, en: string, khSys: string, platform: Pipe["platform"], related: string[]): DockerTool =>
  gen({
    kh,
    ov: [
      `Generates a ${en} pipeline that builds the Docker image with Buildx, tags it, pushes it with a login through standard input, and can scan, sign and deploy it.`,
      `បង្កើត pipeline ${khSys} ដែល build image Docker ជាមួយ Buildx បន្ថែម tag push វាជាមួយការចូលតាម standard input ហើយអាចស្កេន ចុះហត្ថលេខា និង deploy វា។`,
    ],
    use: [
      `Use it as the first version of ${en} for a repository that has a Dockerfile.`,
      `ប្រើវាជាកំណែដំបូងនៃ ${khSys} សម្រាប់ repository ដែលមាន Dockerfile។`,
    ],
    flags: { platform },
    fixed: true,
    extra: stageFlags,
    samples: [
      {},
      {
        image: "docker.io/acme/web",
        registry: "dockerhub",
        testCommand: "npm test",
        scan: true,
        platforms: "linux/amd64,linux/arm64",
        deploy: true,
      },
    ],
    related,
  });

// ------------------------------------------------------------------------------------------------- tagging
const TAG_STRATEGIES = ["semver", "git-sha", "branch", "date", "combined"] as const;
const SEMVER =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

function tagList(
  strategy: string,
  v: string,
  sha: string,
  branch: string,
  date: string,
): { tag: string; mutable: boolean; note: [string, string] }[] {
  const m = SEMVER.exec(v);
  const r: { tag: string; mutable: boolean; note: [string, string] }[] = [];
  const add = (tag: string, mutable: boolean, en: string, kh: string) => r.push({ tag, mutable, note: [en, kh] });
  if ((strategy === "semver" || strategy === "combined") && m) {
    add(
      `${m[1]}.${m[2]}.${m[3]}${m[4] ? `-${m[4]}` : ""}`,
      false,
      "Exact version: never moves, deploy this one.",
      "កំណែពិតប្រាកដ៖ មិនផ្លាស់ទី deploy នេះ។",
    );
    if (!m[4]) {
      add(`${m[1]}.${m[2]}`, true, "Moves with every patch release.", "ផ្លាស់ទីជាមួយការចេញផ្សាយ patch គ្រប់ពេល។");
      add(`${m[1]}`, true, "Moves with every minor release.", "ផ្លាស់ទីជាមួយការចេញផ្សាយ minor គ្រប់ពេល។");
    }
  }
  if (strategy === "git-sha" || strategy === "combined")
    add(`sha-${sha.slice(0, 7)}`, false, "Traceable to one commit.", "តាមដានទៅ commit មួយ។");
  if (strategy === "branch" || strategy === "combined")
    add(
      branch.replace(/[^A-Za-z0-9_.-]/g, "-"),
      true,
      "Latest build of the branch; for test environments.",
      "build ចុងក្រោយនៃសាខា៖ សម្រាប់បរិស្ថានសាកល្បង។",
    );
  if (strategy === "date")
    add(
      date.replace(/-/g, ""),
      false,
      "Build date, unique only if you build once a day.",
      "កាលបរិច្ឆេទ build ប្លែកតែបើអ្នក build ម្តងក្នុងមួយថ្ងៃ។",
    );
  if (!r.length) invalid("version: use MAJOR.MINOR.PATCH");
  return r;
}

const tagging = tool({
  kh: "ឧបករណ៍បង្កើតយុទ្ធសាស្ត្រ Tag Image Docker",
  ov: [
    "Builds an image tagging strategy (semver, git SHA, branch, date or a combination) with the exact tags for your version, which tags are mutable, the docker tag commands and a docker/metadata-action snippet.",
    "បង្កើតយុទ្ធសាស្ត្រ tag image (semver git SHA សាខា កាលបរិច្ឆេទ ឬការផ្សំ) ជាមួយ tag ពិតប្រាកដសម្រាប់កំណែរបស់អ្នក tag មួយណាអាចផ្លាស់ប្តូរ ពាក្យបញ្ជា docker tag និងកូដ docker/metadata-action។",
  ],
  use: ["Use it to agree on how images are named before the pipeline is written.", "ប្រើវាដើម្បីយល់ស្របលើរបៀបដាក់ឈ្មោះ image មុនសរសេរ pipeline។"],
  limit: lim(
    "Mutable tags (major, minor, branch) can point to different images over time: deploy by the immutable tag or the digest. The date tag assumes one build per day.",
    "tag ដែលអាចផ្លាស់ប្តូរ (major minor សាខា) អាចចង្អុលទៅ image ផ្សេងគ្នាតាមពេល៖ deploy តាម tag ដែលមិនផ្លាស់ប្តូរ ឬ digest។ tag កាលបរិច្ឆេទសន្មត់ថា build មួយក្នុងមួយថ្ងៃ។",
    "generated",
  ),
  options: [
    tx("image", "ghcr.io/acme/app", "Image name without a tag.", "ឈ្មោះ image គ្មាន tag។"),
    se("strategy", TAG_STRATEGIES, "combined", "Tagging strategy.", "យុទ្ធសាស្ត្រ tag។"),
    tx(
      "version",
      "1.4.2",
      "Release version (MAJOR.MINOR.PATCH, optional -prerelease).",
      "កំណែចេញផ្សាយ (MAJOR.MINOR.PATCH, -prerelease ស្រេចចិត្ត)។",
    ),
    tx("sha", "a1b2c3d4e5f6", "Commit SHA.", "SHA របស់ commit។"),
    tx("branch", "main", "Branch name.", "ឈ្មោះសាខា។"),
    tx("date", "2026-01-15", "Build date (YYYY-MM-DD).", "កាលបរិច្ឆេទ build (YYYY-MM-DD)។"),
  ],
  samples: [{}, { strategy: "semver", version: "2.0.0-rc.1", image: "docker.io/acme/web" }],
  related: ["docker-semantic-version-tag-generator", "docker-image-reference", "docker-build-pipeline-generator"],
  refs: ["dockerfile-best-practices", "docker-hub", "github-actions"],
  run: (o) => {
    const img = image(o.str("image", "ghcr.io/acme/app")!);
    const strategy = o.str("strategy", "combined", false, TAG_STRATEGIES)!;
    const sha = o.str("sha", "a1b2c3d4e5f6")!;
    if (!/^[0-9a-f]{7,40}$/i.test(sha)) invalid("sha");
    const br = o.str("branch", "main")!;
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,60}$/.test(br)) invalid("branch");
    const date = o.str("date", "2026-01-15")!;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) invalid("date");
    const tags = tagList(strategy, o.str("version", "1.4.2")!.trim(), sha, br, date);
    const L = [
      `# ${pick(["Image tags", "tag image"])}: ${strategy}`,
      "",
      `| tag | ${pick(["mutable", "ផ្លាស់ប្តូរបាន"])} | ${pick(["meaning", "អត្ថន័យ"])} |`,
      "| --- | --- | --- |",
      ...tags.map((t) => `| ${t.tag} | ${t.mutable ? "yes" : "no"} | ${pick(t.note)} |`),
      "",
      "```sh",
      ...tags.map((t) => `docker tag ${img}:build ${img}:${t.tag}`),
      ...tags.map((t) => `docker push ${img}:${t.tag}`),
      "```",
      "",
      pick([
        "Never deploy `latest`: deploy the immutable tag or the digest (image@sha256:...).",
        "កុំ deploy `latest`៖ deploy tag ដែលមិនផ្លាស់ប្តូរ ឬ digest (image@sha256:...)។",
      ]),
      "",
      "```yaml",
      "- uses: docker/metadata-action@v5",
      "  with:",
      `    images: ${img}`,
      "    tags: |",
      "      type=semver,pattern={{version}}",
      "      type=semver,pattern={{major}}.{{minor}}",
      "      type=sha",
      "      type=ref,event=branch",
      "```",
    ];
    return out(L.join("\n"), "tagging-strategy.md", { tags: tags.length }, "text/markdown");
  },
});

const semverTags = tool({
  kh: "ឧបករណ៍បង្កើត Tag កំណែ Semantic សម្រាប់ Docker",
  ov: [
    "Turns a semantic version (and an optional bump) into the Docker tags to publish: the exact version, minor and major aliases, and latest only for stable releases. Pre-releases get only the exact tag.",
    "ប្តូរកំណែ semantic (និង bump ស្រេចចិត្ត) ទៅជា tag Docker ដែលត្រូវបោះពុម្ព៖ កំណែពិតប្រាកដ alias minor និង major និង latest សម្រាប់តែការចេញផ្សាយស្ថិរភាព។ pre-release ទទួលតែ tag ពិតប្រាកដ។",
  ],
  use: [
    "Use it in a release job to compute tags from a Git tag such as v1.4.2.",
    "ប្រើវាក្នុងការងារចេញផ្សាយដើម្បីគណនា tag ពី Git tag ដូចជា v1.4.2។",
  ],
  limit: lim(
    "Follows semver 2.0.0 syntax; build metadata (+...) is dropped because Docker tags cannot contain +. Versions below 1.0.0 get no major alias because 0.x makes no compatibility promise.",
    "អនុវត្តតាមវាក្យសម្ព័ន្ធ semver 2.0.0៖ metadata build (+...) ត្រូវបានលុបព្រោះ tag Docker មិនអាចមាន + ទេ។ កំណែក្រោម 1.0.0 មិនមាន alias major ទេព្រោះ 0.x មិនសន្យាភាពត្រូវគ្នា។",
    "generated",
  ),
  input: true,
  options: [
    inputD(
      "Version or Git tag, for example 1.4.2 or v2.0.0-rc.1 (first line is used).",
      "កំណែ ឬ Git tag ឧទាហរណ៍ 1.4.2 ឬ v2.0.0-rc.1 (បន្ទាត់ដំបូងត្រូវបានប្រើ)។",
    ),
    se("bump", ["none", "patch", "minor", "major"], "none", "Bump the version first.", "បង្កើនកំណែជាមុន។"),
    bo("latest", true, "Also tag latest for a stable release.", "ដាក់ tag latest សម្រាប់ការចេញផ្សាយស្ថិរភាពផងដែរ។"),
    tx("image", "ghcr.io/acme/app", "Image name for the commands.", "ឈ្មោះ image សម្រាប់ពាក្យបញ្ជា។"),
  ],
  samples: [{ input: "v1.4.2" }, { input: "2.0.0-rc.1", bump: "none", latest: true }],
  related: ["docker-image-tagging-strategy-generator", "docker-ci-cd-reference", "docker-image-reference"],
  refs: ["dockerfile-best-practices", "docker-hub", "github-actions"],
  run: (o, text) => {
    const first =
      text
        .split(/\r?\n/)
        .find((l) => l.trim())
        ?.trim() ?? "";
    if (first.length > 100) invalid("version");
    const m = SEMVER.exec(first);
    if (!m) invalid(`version: ${first.slice(0, 40)}`);
    let [maj, min, pat] = [Number(m![1]), Number(m![2]), Number(m![3])];
    const pre = m![4];
    const bump = o.str("bump", "none", false, ["none", "patch", "minor", "major"])!;
    if (bump === "major") [maj, min, pat] = [maj + 1, 0, 0];
    else if (bump === "minor") [min, pat] = [min + 1, 0];
    else if (bump === "patch") pat = pre ? pat : pat + 1;
    const img = image(o.str("image", "ghcr.io/acme/app")!);
    const prerelease = bump === "none" ? pre : undefined;
    const tags = [`${maj}.${min}.${pat}${prerelease ? `-${prerelease}` : ""}`];
    if (!prerelease) {
      tags.push(`${maj}.${min}`);
      if (maj > 0) tags.push(`${maj}`);
      if (o.bool("latest", true)) tags.push("latest");
    }
    const L = [
      `# ${pick(["Tags for", "tag សម្រាប់"])} ${tags[0]}`,
      "",
      ...tags.map((t) => `- ${t}`),
      "",
      "```sh",
      ...tags.map((t) => `docker tag ${img}:build ${img}:${t}`),
      ...tags.map((t) => `docker push ${img}:${t}`),
      "```",
    ];
    if (prerelease)
      L.push(
        "",
        pick([
          "Pre-release: only the exact tag is published, so floating tags and latest keep pointing at the last stable release.",
          "pre-release៖ បោះពុម្ពតែ tag ពិតប្រាកដ ដូច្នេះ tag អណ្តែត និង latest បន្តចង្អុលទៅការចេញផ្សាយស្ថិរភាពចុងក្រោយ។",
        ]),
      );
    return out(L.join("\n"), "semver-tags.md", { tags: tags.length }, "text/markdown");
  },
});

// ------------------------------------------------------------------------------------------------- registry login
const LOGIN_KINDS = ["dockerhub", "ghcr", "gitlab", "ecr", "acr", "gar", "custom"] as const;
const loginTool = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីបចូល Docker Registry",
  ov: [
    "Generates a docker login script for Docker Hub, GitHub, GitLab, AWS ECR, Azure ACR, Google Artifact Registry or any registry. The secret is read from an environment variable and piped through --password-stdin; it is never part of the command line or the script.",
    "បង្កើតស្គ្រីប docker login សម្រាប់ Docker Hub, GitHub, GitLab, AWS ECR, Azure ACR, Google Artifact Registry ឬ registry ណាមួយ។ secret ត្រូវបានអានពីអថេរបរិស្ថាន ហើយបញ្ជូនតាម --password-stdin៖ វាមិនដែលជាផ្នែកនៃបន្ទាត់ពាក្យបញ្ជា ឬស្គ្រីបទេ។",
  ],
  use: [
    "Use it in CI jobs and on servers so no one types or stores a password in a script.",
    "ប្រើវាក្នុងការងារ CI និងលើ server ដើម្បីគ្មាននរណាវាយ ឬរក្សាពាក្យសម្ងាត់ក្នុងស្គ្រីប។",
  ],
  limit: lim(
    "Without a credential helper docker login stores the token base64-encoded in ~/.docker/config.json: use a credential store on workstations and log out in CI. Short-lived cloud tokens (ECR, ACR, GAR) expire in hours.",
    "បើគ្មាន credential helper docker login រក្សា token ជា base64 ក្នុង ~/.docker/config.json៖ ប្រើ credential store លើកុំព្យូទ័រ និង logout ក្នុង CI។ token ពពកដែលមានអាយុខ្លី (ECR ACR GAR) ផុតកំណត់ក្នុងប៉ុន្មានម៉ោង។",
    "generated",
    "secrets",
  ),
  sensitive: true,
  options: [
    se("registry", LOGIN_KINDS, "dockerhub", "Registry type.", "ប្រភេទ registry។"),
    tx(
      "host",
      "",
      "Registry host for gitlab, acr, gar or custom (for example registry.example.com).",
      "host registry សម្រាប់ gitlab, acr, gar ឬ custom (ឧទាហរណ៍ registry.example.com)។",
    ),
    tx("userVar", "REGISTRY_USER", "Environment variable that holds the user name.", "អថេរបរិស្ថានដែលផ្ទុកឈ្មោះអ្នកប្រើ។"),
    tx(
      "tokenVar",
      "REGISTRY_TOKEN",
      "Environment variable that holds the access token (never the account password).",
      "អថេរបរិស្ថានដែលផ្ទុក access token (មិនមែនពាក្យសម្ងាត់គណនីទេ)។",
    ),
    tx(
      "region",
      "eu-west-1",
      "AWS region (ecr) or Google location (gar), for example europe-west1.",
      "តំបន់ AWS (ecr) ឬទីតាំង Google (gar) ឧទាហរណ៍ europe-west1។",
    ),
    tx("account", "123456789012", "AWS account id (ecr).", "លេខសម្គាល់គណនី AWS (ecr)។"),
    shellOpt,
  ],
  samples: [{}, { registry: "ecr", region: "us-east-1", account: "123456789012", shell: "powershell" }],
  related: ["docker-registry-authentication-error-analyzer", "docker-github-actions-workflow-generator", "docker-registry-reference"],
  refs: ["login-reference", "docker-hub", "engine-security"],
  run: (o) => {
    const kind = o.str("registry", "dockerhub", false, LOGIN_KINDS)!;
    const f = o.str("shell", "bash") as Flavor;
    const hostOpt = o.str("host", "")!.trim();
    const needsHost = ["gitlab", "acr", "gar", "custom"].includes(kind);
    if (needsHost && !hostOpt) invalid("host is required for this registry");
    if (hostOpt && !/^[A-Za-z0-9][A-Za-z0-9.-]{0,200}(:\d{1,5})?$/.test(hostOpt)) invalid("host");
    const userVar = ident(o.str("userVar", "REGISTRY_USER")!, "userVar");
    const tokVar = ident(o.str("tokenVar", "REGISTRY_TOKEN")!, "tokenVar");
    const region = o.str("region", "eu-west-1")!;
    const account = o.str("account", "123456789012")!;
    if (!/^[a-z0-9-]{3,30}$/.test(region) || !/^\d{12}$/.test(account)) invalid("region or account");
    const bash = f === "bash";
    const sc = new Script(f, `Log in to ${kind}`, false);
    const u = bash ? `"$${userVar}"` : `$env:${userVar}`;
    const t = bash ? `"$${tokVar}"` : `$env:${tokVar}`;
    const pipeLogin = (host: string, user: string, tok: string) =>
      sc.raw(
        bash
          ? `printf '%s' ${tok} | docker login ${host} -u ${user} --password-stdin`
          : `${tok} | docker login ${host} -u ${user} --password-stdin`,
      );
    sc.comment(`The secret comes from ${tokVar}; set it in your CI secret store or shell, never in this file.`);
    if (kind === "dockerhub") pipeLogin("", u, t);
    else if (kind === "ghcr") pipeLogin("ghcr.io", u, t);
    else if (kind === "ecr") {
      sc.comment(
        "Needs the AWS CLI with credentials from the environment, an instance role or SSO. The password is a token valid for 12 hours.",
      );
      sc.raw(
        bash
          ? `aws ecr get-login-password --region ${region} | docker login --username AWS --password-stdin ${account}.dkr.ecr.${region}.amazonaws.com`
          : `aws ecr get-login-password --region ${region} | docker login --username AWS --password-stdin ${account}.dkr.ecr.${region}.amazonaws.com`,
      );
    } else if (kind === "gar") {
      sc.comment("Needs gcloud authenticated (service account or workload identity).");
      sc.raw(`gcloud auth print-access-token | docker login -u oauth2accesstoken --password-stdin ${hostOpt}`);
    } else if (kind === "acr") {
      sc.comment("Token or service principal secret; alternatively: az acr login --name <registry> after az login.");
      pipeLogin(hostOpt, u, t);
    } else pipeLogin(hostOpt, u, t);
    sc.blank().comment(
      "When the job is finished: " +
        (kind === "ecr"
          ? "docker logout " + account + ".dkr.ecr." + region + ".amazonaws.com"
          : kind === "dockerhub"
            ? "docker logout"
            : `docker logout ${kind === "ghcr" ? "ghcr.io" : hostOpt}`),
    );
    return out(sc.toString(), `registry-login.${bash ? "sh" : "ps1"}`, {}, "text/plain");
  },
});

export const cicdTools: Record<string, DockerTool> = {
  "docker-github-actions-workflow-generator": fixedGen(
    "ឧបករណ៍បង្កើត GitHub Actions Workflow សម្រាប់ Docker",
    "GitHub Actions",
    "GitHub Actions",
    "github",
    ["docker-gitlab-ci-pipeline-generator"],
  ),
  "docker-gitlab-ci-pipeline-generator": fixedGen("ឧបករណ៍បង្កើត GitLab CI Pipeline សម្រាប់ Docker", "GitLab CI", "GitLab CI", "gitlab", [
    "docker-github-actions-workflow-generator",
  ]),
  "docker-jenkins-pipeline-generator": fixedGen("ឧបករណ៍បង្កើត Jenkins Pipeline សម្រាប់ Docker", "Jenkins declarative", "Jenkins", "jenkins", [
    "docker-azure-devops-pipeline-generator",
  ]),
  "docker-azure-devops-pipeline-generator": fixedGen(
    "ឧបករណ៍បង្កើត Azure DevOps Pipeline សម្រាប់ Docker",
    "Azure DevOps",
    "Azure DevOps",
    "azure",
    ["docker-bitbucket-pipeline-generator"],
  ),
  "docker-bitbucket-pipeline-generator": fixedGen("ឧបករណ៍បង្កើត Bitbucket Pipeline សម្រាប់ Docker", "Bitbucket", "Bitbucket", "bitbucket", [
    "docker-circleci-configuration-generator",
  ]),
  "docker-circleci-configuration-generator": fixedGen("ឧបករណ៍បង្កើតការកំណត់ CircleCI សម្រាប់ Docker", "CircleCI", "CircleCI", "circleci", [
    "docker-jenkins-pipeline-generator",
  ]),
  "docker-build-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline Build Docker",
    ov: [
      "Generates a build-only pipeline for your CI system: Buildx builds the image on every push and pull request without publishing it.",
      "បង្កើត pipeline build តែប៉ុណ្ណោះសម្រាប់ប្រព័ន្ធ CI របស់អ្នក៖ Buildx build image គ្រប់ push និង pull request ដោយមិនបោះពុម្ពវា។",
    ],
    use: ["Use it to check that the Dockerfile builds on every change.", "ប្រើវាដើម្បីពិនិត្យថា Dockerfile build បានគ្រប់ការផ្លាស់ប្តូរ។"],
    flags: { push: false },
    samples: [{}, { platform: "gitlab", cache: "registry" }],
    related: ["docker-test-pipeline-generator", "docker-push-pipeline-generator"],
  }),
  "docker-test-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline សាកល្បង Docker",
    ov: [
      "Generates a pipeline that runs your test command and then builds the image, without publishing.",
      "បង្កើត pipeline ដែលដំណើរការពាក្យបញ្ជាសាកល្បងរបស់អ្នក ហើយបន្ទាប់មក build image ដោយមិនបោះពុម្ព។",
    ],
    use: [
      "Use it to gate every pull request on tests plus a successful image build.",
      "ប្រើវាដើម្បីឱ្យ pull request នីមួយៗត្រូវជាប់ការសាកល្បង និង build image ជោគជ័យ។",
    ],
    flags: { push: false },
    samples: [{ testCommand: "npm test" }, { platform: "circleci", testCommand: "make test" }],
    related: ["docker-build-pipeline-generator", "docker-image-security-scan-pipeline-generator"],
  }),
  "docker-push-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline Push Docker",
    ov: [
      "Generates a pipeline that builds the image and pushes it to the registry on the default branch and on version tags, with a login through standard input.",
      "បង្កើត pipeline ដែល build image ហើយ push វាទៅ registry លើសាខាលំនាំដើម និង tag កំណែ ជាមួយការចូលតាម standard input។",
    ],
    use: [
      "Use it when you only need publishing, with deployment done elsewhere.",
      "ប្រើវាពេលអ្នកត្រូវការតែការបោះពុម្ព ហើយ deploy ធ្វើនៅកន្លែងផ្សេង។",
    ],
    flags: { push: true },
    samples: [{}, { platform: "bitbucket", registry: "dockerhub", image: "docker.io/acme/app" }],
    related: ["docker-registry-login-script-generator", "docker-image-tagging-strategy-generator"],
  }),
  "docker-deployment-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline Deploy Docker",
    ov: [
      "Generates build, push and deploy stages: the deploy connects over SSH with a pinned host key and runs docker compose pull and up --wait on the server, optionally after a manual approval.",
      "បង្កើតដំណាក់កាល build push និង deploy៖ deploy ភ្ជាប់តាម SSH ជាមួយ host key ដែលចាក់សោ ហើយដំណើរការ docker compose pull និង up --wait លើ server ដោយអាចមានការយល់ព្រមដោយដៃមុន។",
    ],
    use: ["Use it for a small production server that runs Docker Compose.", "ប្រើវាសម្រាប់ server production តូចដែលដំណើរការ Docker Compose។"],
    flags: { push: true, deploy: true },
    extra: [bo("approval", true, "Require a manual approval before deploying.", "តម្រូវការយល់ព្រមដោយដៃមុន deploy។"), deployDirOption],
    samples: [{}, { platform: "gitlab", approval: false, deployDir: "/opt/shop" }],
    related: [
      "docker-deployment-approval-workflow-generator",
      "docker-ci-cd-rollback-pipeline-generator",
      "docker-compose-deployment-script-generator",
    ],
  }),
  "docker-multi-architecture-ci-build-generator": gen({
    kh: "ឧបករណ៍បង្កើត CI Build Docker ច្រើន Architecture",
    ov: [
      "Generates a CI build for several CPU architectures (amd64, arm64 and more) with QEMU and Buildx, publishing one multi-platform manifest.",
      "បង្កើត CI build សម្រាប់ស្ថាបត្យកម្ម CPU ច្រើន (amd64, arm64 និងច្រើនទៀត) ជាមួយ QEMU និង Buildx ដោយបោះពុម្ព manifest ពហុវេទិកាមួយ។",
    ],
    use: [
      "Use it to ship one image that runs on Intel servers and ARM machines.",
      "ប្រើវាដើម្បីបញ្ជូន image មួយដែលដំណើរការលើ server Intel និងម៉ាស៊ីន ARM។",
    ],
    flags: { push: true },
    samples: [{ platforms: "linux/amd64,linux/arm64" }, { platform: "gitlab", platforms: "linux/amd64,linux/arm64,linux/arm/v7" }],
    related: ["docker-architecture-compatibility-analyzer", "docker-buildx-reference", "docker-manifest-reference"],
  }),
  "docker-build-cache-ci-configuration-generator": gen({
    kh: "ឧបករណ៍បង្កើតការកំណត់ Build Cache សម្រាប់ CI",
    ov: [
      "Generates a CI build that reuses layers between runs with a registry cache or the GitHub Actions cache (mode=max), so unchanged layers are not rebuilt.",
      "បង្កើត CI build ដែលប្រើ layer ឡើងវិញរវាងការដំណើរការជាមួយ registry cache ឬ cache របស់ GitHub Actions (mode=max) ដូច្នេះ layer ដែលមិនផ្លាស់ប្តូរមិនត្រូវ build ឡើងវិញ។",
    ],
    use: [
      "Use it when CI builds are slow because every run starts with an empty cache.",
      "ប្រើវាពេល CI build យឺតព្រោះរាល់ការដំណើរការចាប់ផ្តើមដោយ cache ទទេ។",
    ],
    flags: { push: true },
    samples: [{ cache: "registry" }, { cache: "gha" }],
    related: ["docker-build-cache-error-analyzer", "docker-buildkit-reference", "docker-image-optimization-reference"],
  }),
  "docker-image-security-scan-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline ស្កេនសុវត្ថិភាព Image Docker",
    ov: [
      "Generates a pipeline that builds the image and scans it with Trivy, failing on the severities you choose before anything is pushed or deployed.",
      "បង្កើត pipeline ដែល build image ហើយស្កេនវាជាមួយ Trivy ដោយបរាជ័យលើកម្រិតធ្ងន់ធ្ងរដែលអ្នកជ្រើស មុនអ្វីមួយត្រូវបាន push ឬ deploy។",
    ],
    use: ["Use it to stop known vulnerable images at the pipeline.", "ប្រើវាដើម្បីបញ្ឈប់ image ដែលមានភាពងាយរងគ្រោះស្គាល់នៅ pipeline។"],
    flags: { scan: true, push: true },
    extra: [severityOption],
    samples: [{}, { severity: "CRITICAL", platform: "gitlab" }],
    related: ["docker-image-signing-pipeline-generator", "docker-sbom-pipeline-generator", "docker-security-reference"],
  }),
  "docker-image-signing-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline ចុះហត្ថលេខា Image Docker",
    ov: [
      "Generates a pipeline that signs the pushed image by digest with cosign: keyless with the CI's OIDC identity on GitHub, or a private key held as a CI secret elsewhere.",
      "បង្កើត pipeline ដែលចុះហត្ថលេខា image ដែលបាន push តាម digest ជាមួយ cosign៖ keyless ជាមួយអត្តសញ្ញាណ OIDC របស់ CI លើ GitHub ឬសោឯកជនដែលរក្សាជា secret CI នៅកន្លែងផ្សេង។",
    ],
    use: [
      "Use it so deployments can verify that an image came from your pipeline.",
      "ប្រើវាដើម្បី deployment អាចផ្ទៀងផ្ទាត់ថា image មកពី pipeline របស់អ្នក។",
    ],
    flags: { sign: true, push: true },
    sensitive: true,
    samples: [{}, { platform: "gitlab" }],
    related: ["docker-image-security-scan-pipeline-generator", "docker-sbom-pipeline-generator", "docker-security-reference"],
  }),
  "docker-sbom-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline SBOM សម្រាប់ Docker",
    ov: [
      "Generates a pipeline that publishes an SBOM and a provenance attestation with the image using Buildx (--sbom=true, --provenance=mode=max).",
      "បង្កើត pipeline ដែលបោះពុម្ព SBOM និង provenance attestation ជាមួយ image ដោយប្រើ Buildx (--sbom=true, --provenance=mode=max)។",
    ],
    use: ["Use it to give consumers a list of the packages inside the image.", "ប្រើវាដើម្បីផ្តល់អ្នកប្រើនូវបញ្ជីកញ្ចប់ក្នុង image។"],
    flags: { sbom: true, push: true },
    samples: [{}, { platform: "azure" }],
    related: ["docker-image-signing-pipeline-generator", "docker-image-security-scan-pipeline-generator", "docker-oci-image-reference"],
  }),
  "docker-deployment-approval-workflow-generator": gen({
    kh: "ឧបករណ៍បង្កើត Workflow យល់ព្រម Deployment Docker",
    ov: [
      "Generates a deployment pipeline that waits for a human approval: GitHub environment reviewers, GitLab manual jobs, a Jenkins input step, Azure environment approvals, Bitbucket manual triggers or a CircleCI approval job.",
      "បង្កើត pipeline deploy ដែលរង់ចាំការយល់ព្រមពីមនុស្ស៖ អ្នកពិនិត្យបរិស្ថាន GitHub ការងារដោយដៃ GitLab ជំហាន input Jenkins ការយល់ព្រមបរិស្ថាន Azure ការបង្ក្រាបដោយដៃ Bitbucket ឬការងារយល់ព្រម CircleCI។",
    ],
    use: ["Use it so production deploys need a second person.", "ប្រើវាដើម្បី deploy production ត្រូវការមនុស្សទីពីរ។"],
    flags: { push: true, deploy: true, approval: true },
    extra: [deployDirOption],
    samples: [{}, { platform: "jenkins" }],
    related: ["docker-deployment-pipeline-generator", "docker-ci-cd-rollback-pipeline-generator"],
  }),
  "docker-ci-cd-rollback-pipeline-generator": gen({
    kh: "ឧបករណ៍បង្កើត Pipeline Rollback CI/CD Docker",
    ov: [
      "Generates a manually started pipeline that redeploys a previous image tag you enter, over SSH with a pinned host key and docker compose up --wait.",
      "បង្កើត pipeline ចាប់ផ្តើមដោយដៃដែល deploy tag image មុនដែលអ្នកបញ្ចូលឡើងវិញ តាម SSH ជាមួយ host key ដែលចាក់សោ និង docker compose up --wait។",
    ],
    use: ["Use it as the one-click way back when a release goes wrong.", "ប្រើវាជាវិធីត្រឡប់ក្រោយដោយចុចមួយដងពេលការចេញផ្សាយខុស។"],
    flags: { rollback: true, deploy: true, push: false },
    extra: [deployDirOption],
    samples: [{}, { platform: "gitlab" }],
    related: ["docker-rollback-script-generator", "docker-deployment-pipeline-generator"],
  }),
  "docker-image-tagging-strategy-generator": tagging,
  "docker-semantic-version-tag-generator": semverTags,
  "docker-registry-login-script-generator": loginTool,
  ...cicdChecks,
};
