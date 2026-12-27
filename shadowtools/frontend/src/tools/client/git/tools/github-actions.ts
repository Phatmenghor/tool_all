/* github-actions.ts (agent C): continuation of github.ts. */
import {} from "yaml";
import { O, bo, invalid, nu, out, pathArg, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { ACT, TAGGED, csv, ident, oneLine, secretName, withNote, yml } from "../core/c-gh";
import {} from "../core/git-url";
import {} from "../../yaml/tools/platform/ci";
import {} from "./github-more";

const envGen = tool({
  kh: "កម្មវិធីបង្កើតបរិស្ថាន GitHub Actions",
  kind: "gen",
  subj: [
    "a workflow job that deploys to a GitHub environment (approval, secrets and URL) and the gh commands that create the environment",
    "job របស់ workflow ដែល deploy ទៅបរិស្ថាន GitHub (ការអនុម័ត អាថ៌កំបាំង និង URL) និងពាក្យបញ្ជា gh ដែលបង្កើតបរិស្ថាន",
  ],
  options: [
    tx("environment", "production", "Environment name.", "ឈ្មោះបរិស្ថាន។"),
    tx("url", "https://shop.example.com", "Deployment URL shown on the run.", "URL deployment ដែលបង្ហាញលើ run។"),
    O.main(),
  ],
  samples: [{}, { environment: "staging", url: "https://staging.example.com", main: "develop" }],
  related: [
    "github-actions-deployment-workflow-generator",
    "github-actions-secret-reference-generator",
    "github-branch-protection-rule-generator",
  ],
  refs: ["github-actions", "github-actions-workflow-syntax"],
  run: (o) => {
    const env = ident(o.str("environment", "production") ?? "", "environment");
    const url = oneLine(o.str("url", "") ?? "", "url");
    if (url && !/^https:\/\/[^\s]+$/.test(url)) invalid("url must start with https://");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const doc = {
      name: `deploy-${env}`,
      on: { push: { branches: [main] } },
      permissions: { contents: "read" },
      concurrency: { group: `deploy-${env}`, "cancel-in-progress": false },
      jobs: {
        deploy: {
          "runs-on": "ubuntu-latest",
          environment: { name: env, ...(url ? { url } : {}) },
          steps: [
            { uses: ACT.checkout },
            { name: "Deploy", run: "./scripts/deploy.sh", env: { DEPLOY_TOKEN: "${{ secrets.DEPLOY_TOKEN }}" } },
          ],
        },
      },
    };
    return out(
      [
        withNote(yml(doc).trimEnd()),
        "",
        "# Create the environment and require a reviewer (settings need admin rights; replace REVIEWER_ID with the numeric user id):",
        `gh api -X PUT repos/OWNER/REPO/environments/${env} --input - <<'JSON'`,
        `{"wait_timer": 0, "reviewers": [{"type": "User", "id": REVIEWER_ID}], "deployment_branch_policy": {"protected_branches": true, "custom_branch_policies": false}}`,
        "JSON",
        `# environment secret: gh secret set DEPLOY_TOKEN --env ${env}`,
      ].join("\n"),
      `deploy-${env}.yml`,
    );
  },
});

const secretRef = tool({
  kh: "កម្មវិធីបង្កើតឯកសារយោងអាថ៌កំបាំង GitHub Actions",
  kind: "gen",
  subj: [
    "how a workflow reads secrets safely (env scoping) and the gh commands to set them without typing the value",
    "របៀបដែល workflow អានអាថ៌កំបាំងដោយសុវត្ថិភាព (វិសាលភាព env) និងពាក្យបញ្ជា gh ដើម្បីកំណត់វាដោយមិនវាយតម្លៃ",
  ],
  options: [
    tx("names", "NPM_TOKEN, DEPLOY_KEY", "Comma-separated secret names.", "ឈ្មោះអាថ៌កំបាំង បំបែកដោយក្បៀស។"),
    se("scope", ["repo", "environment", "org"], "repo", "Where the secret is stored.", "កន្លែងរក្សាទុកអាថ៌កំបាំង។"),
    tx("environment", "production", "Environment name (scope environment).", "ឈ្មោះបរិស្ថាន (scope environment)។"),
  ],
  samples: [{}, { names: "API_KEY", scope: "environment", environment: "staging" }],
  related: ["github-actions-environment-generator", "github-actions-workflow-analyzer", "git-credential-rotation-checklist-generator"],
  refs: ["github-actions-security", "github-actions"],
  run: (o) => {
    const names = csv(o.str("names", "")).map(secretName);
    if (!names.length) invalid("enter at least one secret name");
    const sc = o.choice("scope", ["repo", "environment", "org"] as const, "repo");
    const env = sc === "environment" ? ident(o.str("environment", "production") ?? "", "environment") : "";
    const flag = sc === "environment" ? `--env ${env}` : sc === "org" ? "--org ACME" : "";
    return out(
      [
        `# Set (gh asks for the value; nothing is stored in shell history)`,
        ...names.map((n) => `gh secret set ${n} ${flag}`.trim()),
        "",
        "# Use: give the secret to the one step that needs it, not to the whole job",
        "steps:",
        "  - name: Publish",
        "    run: ./publish.sh",
        "    env:",
        ...names.map((n) => `      ${n}: \${{ secrets.${n} }}`),
        "",
        "# Rules",
        "# - never echo a secret or put it in a command line (use env)",
        "# - secrets are not passed to workflows triggered by forks",
        "# - prefer OIDC (id-token: write) to cloud providers over long-lived keys",
        ...(sc === "environment" ? [`# - the job must declare  environment: ${env}  to read it`] : []),
      ].join("\n"),
      "secrets.txt",
    );
  },
});

const RT: Record<string, { key: string; vals: string[]; setup: (v: string) => Record<string, unknown>; run: string }> = {
  node: {
    key: "node",
    vals: ["20", "22"],
    setup: (v) => ({ uses: ACT.node, with: { "node-version": v, cache: "npm" } }),
    run: "npm ci && npm test",
  },
  python: {
    key: "python",
    vals: ["3.11", "3.12"],
    setup: (v) => ({ uses: ACT.python, with: { "python-version": v } }),
    run: "pip install -r requirements.txt && pytest",
  },
  java: {
    key: "java",
    vals: ["17", "21"],
    setup: (v) => ({ uses: TAGGED.java, with: { distribution: "temurin", "java-version": v } }),
    run: "mvn -B verify",
  },
  go: { key: "go", vals: ["1.22", "1.23"], setup: (v) => ({ uses: TAGGED.go, with: { "go-version": v } }), run: "go test ./..." },
};
const matrix = tool({
  kh: "កម្មវិធីបង្កើត Matrix របស់ GitHub Actions",
  kind: "gen",
  subj: [
    "a build matrix workflow (runtime versions by operating systems, with exclude and fail-fast)",
    "workflow matrix សម្រាប់ build (កំណែ runtime តាមប្រព័ន្ធប្រតិបត្តិការ ជាមួយ exclude និង fail-fast)",
  ],
  options: [
    se("runtime", Object.keys(RT), "node", "Runtime.", "runtime។"),
    tx("versions", "", "Comma-separated versions (empty uses the defaults).", "កំណែ បំបែកដោយក្បៀស (ទទេប្រើលំនាំដើម)។"),
    tx("os", "ubuntu-latest, windows-latest", "Comma-separated runner labels.", "label runner បំបែកដោយក្បៀស។"),
    bo("failFast", false, "Stop other jobs when one fails.", "បញ្ឈប់ job ផ្សេងនៅពេលមួយបរាជ័យ។"),
    tx("exclude", "", "One combination to exclude as os:version (for example windows-latest:20).", "ការរួមបញ្ចូលមួយដែលត្រូវដកចេញជា os:version។"),
  ],
  samples: [{}, { runtime: "python", versions: "3.10, 3.12", os: "ubuntu-latest", failFast: true }],
  related: [
    "github-actions-cache-configuration-generator",
    "github-actions-artifact-configuration-generator",
    "github-actions-workflow-analyzer",
  ],
  refs: ["github-actions-workflow-syntax", "github-actions"],
  run: (o) => {
    const r = RT[o.choice("runtime", Object.keys(RT), "node")];
    const vers = csv(o.str("versions", "")).length ? csv(o.str("versions", "")) : r.vals;
    const osl = csv(o.str("os", "ubuntu-latest"));
    for (const v of vers) if (!/^[A-Za-z0-9._-]{1,20}$/.test(v)) invalid("versions use letters, digits and . _ -");
    for (const v of osl) if (!/^[a-z0-9.-]{3,40}$/.test(v)) invalid("runner labels use lowercase letters, digits, . and -");
    const ex = (o.str("exclude", "") ?? "").trim();
    const exc = ex
      ? (() => {
          const [a, b] = ex.split(":");
          if (!a || !b || !/^[a-z0-9.-]+$/.test(a) || !/^[A-Za-z0-9._-]+$/.test(b)) invalid("exclude must be os:version");
          return [{ os: a, [r.key]: b }];
        })()
      : [];
    const doc = {
      name: "ci",
      on: { push: { branches: ["main"] }, pull_request: null },
      permissions: { contents: "read" },
      jobs: {
        test: {
          name: `\${{ matrix.os }} / ${r.key} \${{ matrix.${r.key} }}`,
          "runs-on": "${{ matrix.os }}",
          strategy: { "fail-fast": o.bool("failFast", false), matrix: { os: osl, [r.key]: vers, ...(exc.length ? { exclude: exc } : {}) } },
          steps: [{ uses: ACT.checkout }, r.setup(`\${{ matrix.${r.key} }}`), { run: r.run }],
        },
      },
    };
    return out(withNote(yml(doc).trimEnd()), "ci-matrix.yml");
  },
});

const CACHE: Record<string, { path: string[]; key: string; restore: string[] }> = {
  npm: { path: ["~/.npm"], key: "${{ runner.os }}-npm-${{ hashFiles('**/package-lock.json') }}", restore: ["${{ runner.os }}-npm-"] },
  pip: { path: ["~/.cache/pip"], key: "${{ runner.os }}-pip-${{ hashFiles('**/requirements.txt') }}", restore: ["${{ runner.os }}-pip-"] },
  maven: { path: ["~/.m2/repository"], key: "${{ runner.os }}-maven-${{ hashFiles('**/pom.xml') }}", restore: ["${{ runner.os }}-maven-"] },
  gradle: {
    path: ["~/.gradle/caches", "~/.gradle/wrapper"],
    key: "${{ runner.os }}-gradle-${{ hashFiles('**/*.gradle*', '**/gradle-wrapper.properties') }}",
    restore: ["${{ runner.os }}-gradle-"],
  },
  go: {
    path: ["~/go/pkg/mod", "~/.cache/go-build"],
    key: "${{ runner.os }}-go-${{ hashFiles('**/go.sum') }}",
    restore: ["${{ runner.os }}-go-"],
  },
  cargo: {
    path: ["~/.cargo/registry", "~/.cargo/git", "target"],
    key: "${{ runner.os }}-cargo-${{ hashFiles('**/Cargo.lock') }}",
    restore: ["${{ runner.os }}-cargo-"],
  },
};
const cache = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Cache របស់ GitHub Actions",
  kind: "gen",
  subj: [
    "a cache step for a package manager with a lock file hash key and restore keys",
    "ជំហាន cache សម្រាប់កម្មវិធីគ្រប់គ្រងកញ្ចប់ជាមួយ key hash ឯកសារ lock និង restore keys",
  ],
  options: [
    se("manager", Object.keys(CACHE), "npm", "Package manager.", "កម្មវិធីគ្រប់គ្រងកញ្ចប់។"),
    bo(
      "branchScoped",
      false,
      "Add the branch name to the key (more cache misses, fewer collisions).",
      "បន្ថែមឈ្មោះ branch ទៅ key (miss ច្រើនជាង ការជំនួសតិចជាង)។",
    ),
  ],
  samples: [{}, { manager: "gradle", branchScoped: true }],
  related: [
    "github-actions-matrix-configuration-generator",
    "github-actions-artifact-configuration-generator",
    "github-actions-workflow-analyzer",
  ],
  refs: ["github-actions-workflow-syntax", "github-actions"],
  run: (o) => {
    const c = CACHE[o.choice("manager", Object.keys(CACHE), "npm")];
    const br = o.bool("branchScoped", false) ? "${{ github.ref_name }}-" : "";
    const key = br ? c.key.replace("${{ runner.os }}-", `\${{ runner.os }}-${br}`) : c.key;
    return out(
      [
        withNote(
          yml({
            steps: [
              {
                name: "Cache dependencies",
                uses: TAGGED.cache,
                with: { path: c.path.join("\n"), key, "restore-keys": c.restore.join("\n") },
              },
            ],
          }).trimEnd(),
        ),
        "",
        "# A cache can be written by any workflow run on that ref, including pull requests from the same repository: never cache secrets or build outputs you deploy.",
        "# Caches not used for 7 days are removed; the repository limit is 10 GB.",
      ].join("\n"),
      "cache-step.yml",
    );
  },
});

const artifact = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Artifact របស់ GitHub Actions",
  kind: "gen",
  subj: [
    "upload and download artifact steps between jobs, with retention and missing-file behavior",
    "ជំហាន upload និង download artifact រវាង job ជាមួយរយៈពេលរក្សាទុក និងអាកប្បកិរិយាពេលឯកសារបាត់",
  ],
  options: [
    tx("name", "build-output", "Artifact name.", "ឈ្មោះ artifact។"),
    tx("path", "dist/", "Path to upload.", "ផ្លូវដែលត្រូវ upload។"),
    nu("retention", 7, 1, 90, "Days to keep it.", "ចំនួនថ្ងៃដែលត្រូវរក្សាទុក។"),
    se("missing", ["error", "warn", "ignore"], "error", "If no file matches.", "ប្រសិនបើគ្មានឯកសារត្រូវគ្នា។"),
  ],
  samples: [{}, { name: "coverage", path: "coverage/lcov.info", retention: 30, missing: "warn" }],
  related: [
    "github-actions-cache-configuration-generator",
    "github-actions-deployment-workflow-generator",
    "github-actions-workflow-analyzer",
  ],
  refs: ["github-actions-workflow-syntax", "github-actions"],
  run: (o) => {
    const name = ident(o.str("name", "build-output") ?? "", "name", 80);
    const p = pathArg(o.str("path", "dist/") ?? "", "path");
    if (!/^[A-Za-z0-9._*\/-]+$/.test(p)) invalid("path may use letters, digits and . _ - / *");
    const doc = {
      jobs: {
        build: {
          "runs-on": "ubuntu-latest",
          steps: [
            { run: "npm run build" },
            {
              uses: TAGGED.upload,
              with: {
                name,
                path: p,
                "retention-days": o.int("retention", 7, 1, 90),
                "if-no-files-found": o.choice("missing", ["error", "warn", "ignore"] as const, "error"),
              },
            },
          ],
        },
        deploy: { needs: "build", "runs-on": "ubuntu-latest", steps: [{ uses: TAGGED.download, with: { name, path: p } }] },
      },
    };
    return out(
      [
        withNote(yml(doc).trimEnd()),
        "",
        "# Artifacts are visible to everyone who can read the repository and may contain files from the workspace: exclude .env, keys and .git.",
      ].join("\n"),
      "artifact-steps.yml",
    );
  },
});

const deploy = tool({
  kh: "កម្មវិធីបង្កើត Workflow Deployment របស់ GitHub Actions",
  kind: "gen",
  subj: [
    "a deployment workflow with a build job, an approved deploy job, concurrency and optional OIDC login",
    "workflow deployment ជាមួយ job build, job deploy ដែលបានអនុម័ត concurrency និងការចូល OIDC ស្រេចចិត្ត",
  ],
  options: [
    tx("environment", "production", "Environment name.", "ឈ្មោះបរិស្ថាន។"),
    se("trigger", ["push-main", "tag", "manual"], "push-main", "What starts it.", "អ្វីដែលចាប់ផ្តើមវា។"),
    se(
      "cloud",
      ["none", "aws", "azure", "gcp"],
      "none",
      "OIDC login to a cloud (no long-lived keys).",
      "ចូល OIDC ទៅ cloud (គ្មាន key រយៈពេលវែង)។",
    ),
    tx(
      "command",
      "./scripts/deploy.sh",
      "Deploy command (a script path or a simple command).",
      "ពាក្យបញ្ជា deploy (ផ្លូវស្គ្រីប ឬពាក្យបញ្ជាសាមញ្ញ)។",
    ),
  ],
  samples: [{}, { environment: "staging", trigger: "tag", cloud: "aws" }],
  related: ["github-actions-environment-generator", "github-actions-artifact-configuration-generator", "github-release-workflow-generator"],
  refs: ["github-actions-security", "github-actions-workflow-syntax"],
  run: (o) => {
    const env = ident(o.str("environment", "production") ?? "", "environment");
    const cmd = oneLine(o.str("command", "./scripts/deploy.sh") ?? "", "command");
    if (/[;&|`$<>\\]/.test(cmd) || !/^[A-Za-z0-9_.\/~]/.test(cmd))
      invalid("command must be a plain command that starts with a program or script name, without ; & | ` $ < > or \\");
    const tr = o.choice("trigger", ["push-main", "tag", "manual"] as const, "push-main");
    const cloud = o.choice("cloud", ["none", "aws", "azure", "gcp"] as const, "none");
    const on = tr === "tag" ? { push: { tags: ["v*"] } } : tr === "manual" ? { workflow_dispatch: null } : { push: { branches: ["main"] } };
    const login = {
      aws: [
        {
          uses: "aws-actions/configure-aws-credentials@v4",
          with: { "role-to-assume": "${{ vars.AWS_ROLE_ARN }}", "aws-region": "${{ vars.AWS_REGION }}" },
        },
      ],
      azure: [
        {
          uses: "azure/login@v2",
          with: {
            "client-id": "${{ vars.AZURE_CLIENT_ID }}",
            "tenant-id": "${{ vars.AZURE_TENANT_ID }}",
            "subscription-id": "${{ vars.AZURE_SUBSCRIPTION_ID }}",
          },
        },
      ],
      gcp: [
        {
          uses: "google-github-actions/auth@v2",
          with: { workload_identity_provider: "${{ vars.GCP_WIF_PROVIDER }}", service_account: "${{ vars.GCP_SERVICE_ACCOUNT }}" },
        },
      ],
      none: [],
    }[cloud];
    const doc = {
      name: `deploy-${env}`,
      on,
      permissions: { contents: "read" },
      concurrency: { group: `deploy-${env}`, "cancel-in-progress": false },
      jobs: {
        build: {
          "runs-on": "ubuntu-latest",
          steps: [{ uses: ACT.checkout }, { run: "./scripts/build.sh" }, { uses: TAGGED.upload, with: { name: "release", path: "dist/" } }],
        },
        deploy: {
          needs: "build",
          "runs-on": "ubuntu-latest",
          environment: env,
          permissions: { contents: "read", ...(cloud !== "none" ? { "id-token": "write" } : {}) },
          steps: [{ uses: TAGGED.download, with: { name: "release", path: "dist/" } }, ...login, { name: "Deploy", run: cmd }],
        },
      },
    };
    return out(withNote(yml(doc).trimEnd()), `deploy-${env}.yml`);
  },
});

export const githubActionTools: Record<string, GitTool> = {
  "github-actions-environment-generator": envGen,
  "github-actions-secret-reference-generator": secretRef,
  "github-actions-matrix-configuration-generator": matrix,
  "github-actions-cache-configuration-generator": cache,
  "github-actions-artifact-configuration-generator": artifact,
  "github-actions-deployment-workflow-generator": deploy,
};
