/* Docker Tools: Docker Hub reference inspection, Harbor, GitLab, GitHub, AWS, Azure and Google registries, migration between registries and retention policies. (part 1 of 2) */
import { stringifyYaml } from "../../yaml/core";
import { pick } from "../core/c-kit";
import { comment } from "../core/cmdgen";
import { parseImageRef, quote, requireText, type Json, type Shell } from "../core/docker-common";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, O, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";

export const SHELL = ["bash", "powershell", "cmd"] as const;
export const HOST =
  /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*(?::\d{1,5})?$/;
export const REPO = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*$/;
export const nl = (s: Shell): string => (s === "cmd" ? "\r\n" : "\n");
export const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
export const req = (v: string | null, re: RegExp, what: string, hint: string): string => {
  const x = (v ?? "").trim();
  if (!re.test(x)) fail("badInput", { message: `${what}: ${hint}` });
  return x;
};
export const yaml = (o: Json): string => stringifyYaml(o, { indent: 2, sortKeys: false });
/** Reads the secret from the environment of the target shell: never typed here. */
export const envRef = (n: string, shell: Shell): string => (shell === "bash" ? `"$${n}"` : shell === "powershell" ? `$env:${n}` : `%${n}%`);
/** Pipes an environment variable into docker login --password-stdin. */
export const loginStdin = (n: string, server: string, user: string, shell: Shell): string =>
  shell === "bash"
    ? `printf '%s' ${envRef(n, shell)} | docker login ${server} --username ${quote(user)} --password-stdin`
    : shell === "powershell"
      ? `${envRef(n, shell)} | docker login ${server} --username ${user} --password-stdin`
      : `echo ${envRef(n, shell)}| docker login ${server} --username ${user} --password-stdin`;

export interface HarborOpts {
  hostname: string;
  https: boolean;
  httpPort: number;
  httpsPort: number;
  certificate: string;
  privateKey: string;
  dataVolume: string;
  externalUrl: string;
}
export function harborYml(h: HarborOpts): string[] {
  return [
    pick([
      "# harbor.yml (compare with harbor.yml.tmpl of the release you install)",
      "# harbor.yml (ប្រៀបធៀបជាមួយ harbor.yml.tmpl នៃកំណែដែលអ្នកដំឡើង)",
    ]),
    `hostname: ${h.hostname}`,
    "",
    "http:",
    `  port: ${h.httpPort}`,
    ...(h.https ? ["", "https:", `  port: ${h.httpsPort}`, `  certificate: ${h.certificate}`, `  private_key: ${h.privateKey}`] : []),
    ...(h.externalUrl ? ["", `external_url: ${h.externalUrl}`] : []),
    "",
    pick([
      "# CHANGE BOTH PASSWORDS BEFORE RUNNING THE INSTALLER (use a password manager; do not commit this file)",
      "# ប្តូរពាក្យសម្ងាត់ទាំងពីរមុនដំណើរការកម្មវិធីដំឡើង (ប្រើកម្មវិធីគ្រប់គ្រងពាក្យសម្ងាត់ ហើយកុំ commit ឯកសារនេះ)",
    ]),
    "harbor_admin_password: CHANGE_ME_ADMIN_PASSWORD",
    "",
    "database:",
    "  password: CHANGE_ME_DATABASE_PASSWORD",
    "  max_idle_conns: 100",
    "  max_open_conns: 900",
    "",
    `data_volume: ${h.dataVolume}`,
    "",
    "log:",
    "  level: info",
    "  local:",
    "    rotate_count: 50",
    "    rotate_size: 200M",
    "    location: /var/log/harbor",
    "",
  ];
}

export const registryMorePart1: Record<string, DockerTool> = {
  "docker-hub-image-reference-inspector": mk({
    kh: "កម្មវិធីពិនិត្យឯកសារយោងរូបភាព Docker Hub",
    ov: [
      "Explains image references the way Docker Hub resolves them: official images (library/), user and organisation repositories, the implied docker.io and latest, the canonical name, the pull command, and the page on hub.docker.com. Other registries are named but not looked up.",
      "ពន្យល់ឯកសារយោងរូបភាពតាមរបៀបដែល Docker Hub ដោះស្រាយ៖ រូបភាពផ្លូវការ (library/) repository របស់អ្នកប្រើ និងអង្គការ docker.io និង latest ដែលបានបញ្ជាក់ដោយអចេតនា ឈ្មោះ canonical ពាក្យបញ្ជា pull និងទំព័រលើ hub.docker.com។ registry ផ្សេងត្រូវបានដាក់ឈ្មោះ ប៉ុន្តែមិនត្រូវបានរកមើលទេ។",
    ],
    use: [
      "Use it to see what 'nginx', 'bitnami/redis' or 'ghcr.io/org/app' really refers to.",
      "ប្រើដើម្បីមើលថា 'nginx' 'bitnami/redis' ឬ 'ghcr.io/org/app' ពិតជាយោងទៅអ្វី។",
    ],
    lim: limit(
      "Nothing is fetched: whether an image or tag exists, is official or is deprecated cannot be known from the name. Docker Hub applies pull rate limits that depend on your account.",
      "គ្មានអ្វីត្រូវបានទាញទេ៖ ថាតើរូបភាព ឬ tag មាន ជាផ្លូវការ ឬលែងប្រើ មិនអាចដឹងពីឈ្មោះបានទេ។ Docker Hub អនុវត្តដែនកំណត់អត្រា pull ដែលអាស្រ័យលើគណនីរបស់អ្នក។",
      ["pasted"],
    ),
    s: [
      { input: "nginx\nbitnami/redis:7.2\nghcr.io/org/app@sha256:" + "a".repeat(64) },
      { input: "docker.io/library/alpine:3.20\nlocalhost:5000/team/app:1\nUPPER/case" },
    ],
    rel: ["docker-image-reference-parser", "docker-registry-url-parser", "docker-image-pull-command-builder"],
    refs: ["docker-hub", "oci-distribution-spec"],
    run: (_o, t) => ({
      references: requireText(t, "image references")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 500)
        .map((l) => {
          const r = parseImageRef(l);
          const hub = r.isHub && r.issues.length === 0;
          const official = hub && r.path.startsWith("library/");
          const name = r.path.replace(/^library\//, "");
          return {
            input: l.slice(0, 200),
            valid: r.issues.length === 0,
            issues: r.issues,
            registry: r.domain,
            dockerHub: r.isHub,
            official: hub ? official : null,
            canonical: r.issues.length ? null : r.canonical,
            tag: r.tag || (r.digest ? "" : "latest (implied)"),
            digest: r.digest || null,
            pullCommand: r.issues.length ? null : `docker pull ${l}`,
            hubPage: hub ? (official ? `https://hub.docker.com/_/${name}` : `https://hub.docker.com/r/${name}`) : null,
            advice: [
              ...(r.implicitLatest ? ["no tag: latest is used; pin a version or a digest"] : []),
              ...(hub ? ["Docker Hub: anonymous pulls are rate limited"] : []),
            ],
          };
        }),
    }),
  }),
  "harbor-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Harbor",
    ov: [
      "Generates harbor.yml for the Harbor installer: host name, HTTP and HTTPS, optional external URL behind a proxy, data volume and logging, with placeholder passwords you must replace. Use the Harbor Stack Generator for the installer commands.",
      "បង្កើត harbor.yml សម្រាប់កម្មវិធីដំឡើង Harbor៖ ឈ្មោះម៉ាស៊ីន HTTP និង HTTPS external URL ជាជម្រើសក្រោយ proxy volume ទិន្នន័យ និងកំណត់ហេតុ ជាមួយពាក្យសម្ងាត់កន្លែងដាក់ដែលអ្នកត្រូវជំនួស។ ប្រើកម្មវិធីបង្កើត Harbor Stack សម្រាប់ពាក្យបញ្ជាកម្មវិធីដំឡើង។",
    ],
    use: [
      "Use it to start from a clean harbor.yml and change only what you need.",
      "ប្រើដើម្បីចាប់ផ្តើមពី harbor.yml ស្អាត ហើយផ្លាស់ប្តូរតែអ្វីដែលអ្នកត្រូវការ។",
    ],
    lim: limit(
      "Keys follow the v2.x template and Harbor adds options between releases: compare with harbor.yml.tmpl. Passwords are placeholders. The generated file is not tested against an installer here.",
      "កូនសោតាមគំរូ v2.x ហើយ Harbor បន្ថែមជម្រើសរវាងកំណែ៖ ប្រៀបធៀបជាមួយ harbor.yml.tmpl។ ពាក្យសម្ងាត់ជាកន្លែងដាក់។ ឯកសារដែលបានបង្កើតមិនត្រូវបានសាកល្បងជាមួយកម្មវិធីដំឡើងទីនេះទេ។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      tx("hostname", "registry.example.com", "Host name clients use.", "ឈ្មោះម៉ាស៊ីនដែលអតិថិជនប្រើ។"),
      bo("https", true, "Serve HTTPS.", "ផ្តល់ HTTPS។"),
      nu("httpPort", 80, 1, 65535, "HTTP port.", "ច្រក HTTP។"),
      nu("httpsPort", 443, 1, 65535, "HTTPS port.", "ច្រក HTTPS។"),
      tx("certificate", "/etc/harbor/certs/registry.crt", "Certificate path on the host.", "ផ្លូវវិញ្ញាបនបត្រលើម៉ាស៊ីន។"),
      tx("privateKey", "/etc/harbor/certs/registry.key", "Private key path on the host.", "ផ្លូវសោឯកជនលើម៉ាស៊ីន។"),
      tx("dataVolume", "/data/harbor", "Data folder.", "ថតទិន្នន័យ។"),
      tx(
        "externalUrl",
        "",
        "External URL when Harbor is behind a proxy (https://...; empty: none).",
        "URL ខាងក្រៅពេល Harbor នៅក្រោយ proxy (https://... ទទេ៖ គ្មាន)។",
      ),
    ],
    s: [
      { hostname: "registry.example.com", https: true },
      { hostname: "harbor.internal.example.com", https: false, httpPort: 8080, externalUrl: "https://harbor.example.com" },
    ],
    rel: ["harbor-stack-generator", "harbor-project-configuration-generator", "private-docker-registry-setup-generator"],
    refs: ["docker-hub", "oci-distribution-spec", "engine-security"],
    run: (o) => {
      const path = (k: string): string => req(o.str(k, ""), /^[\w./:\\-]+$/, k, "letters, digits and / . _ - : only");
      return out(
        harborYml({
          hostname: req(o.str("hostname", ""), HOST, "hostname", "not a valid host name"),
          https: o.bool("https", true),
          httpPort: o.int("httpPort", 80, 1, 65535),
          httpsPort: o.int("httpsPort", 443, 1, 65535),
          certificate: path("certificate"),
          privateKey: path("privateKey"),
          dataVolume: path("dataVolume"),
          externalUrl:
            (o.str("externalUrl", "") ?? "").trim() === ""
              ? ""
              : req(o.str("externalUrl", ""), /^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/, "externalUrl", "http(s)://host[:port]"),
        }).join("\n"),
        "harbor.yml",
      );
    },
  }),
  "harbor-project-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់គម្រោង Harbor",
    ov: [
      "Generates the JSON body for creating a Harbor project through the API (name, public or private, storage quota, vulnerability scanning on push, blocking of vulnerable images above a severity, content trust) and the curl command, which asks for the admin password at a prompt. Registry robot accounts are better than personal passwords for CI.",
      "បង្កើតតួ JSON សម្រាប់បង្កើតគម្រោង Harbor តាម API (ឈ្មោះ សាធារណៈ ឬឯកជន កូតាទំហំ ការស្កេនភាពងាយរងគ្រោះពេល push ការទប់ស្កាត់រូបភាពងាយរងគ្រោះលើសពីកម្រិតធ្ងន់ធ្ងរ ការទុកចិត្តមាតិកា) និងពាក្យបញ្ជា curl ដែលសួរពាក្យសម្ងាត់អ្នកគ្រប់គ្រងនៅ prompt។ គណនី robot ល្អជាងពាក្យសម្ងាត់ផ្ទាល់ខ្លួនសម្រាប់ CI។",
    ],
    use: ["Use it to create projects with consistent security settings.", "ប្រើដើម្បីបង្កើតគម្រោងដែលមានការកំណត់សុវត្ថិភាពស្របគ្នា។"],
    lim: limit(
      "Field names follow the Harbor v2.0 API (POST /api/v2.0/projects): confirm them in your instance's Swagger page. The command asks for the password interactively and keeps TLS verification on.",
      "ឈ្មោះវាលតាម Harbor v2.0 API (POST /api/v2.0/projects)៖ បញ្ជាក់ក្នុងទំព័រ Swagger នៃ instance របស់អ្នក។ ពាក្យបញ្ជាសួរពាក្យសម្ងាត់ដោយអន្តរកម្ម ហើយទុកការផ្ទៀងផ្ទាត់ TLS បើក។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      O.shell,
      tx("harbor", "registry.example.com", "Harbor host.", "ម៉ាស៊ីន Harbor។"),
      tx("project", "team-a", "Project name (lower case).", "ឈ្មោះគម្រោង (អក្សរតូច)។"),
      bo("public", false, "Public project (anyone can pull).", "គម្រោងសាធារណៈ (អ្នកណាក៏អាច pull)។"),
      nu("quotaGb", 0, 0, 100000, "Storage quota in GB (0: unlimited).", "កូតាទំហំជា GB (0៖ គ្មានកំណត់)។"),
      bo("autoScan", true, "Scan images on push.", "ស្កេនរូបភាពពេល push។"),
      se(
        "blockSeverity",
        ["none", "low", "medium", "high", "critical"],
        "high",
        "Block pulling images with vulnerabilities at or above this severity.",
        "ទប់ស្កាត់ការ pull រូបភាពដែលមានភាពងាយរងគ្រោះនៅ ឬលើសពីកម្រិតនេះ។",
      ),
      bo("contentTrust", false, "Require signed images (content trust).", "តម្រូវឲ្យរូបភាពមានហត្ថលេខា (ការទុកចិត្តមាតិកា)។"),
    ],
    s: [
      { harbor: "registry.example.com", project: "team-a", public: false, quotaGb: 50, autoScan: true, blockSeverity: "high" },
      {
        harbor: "harbor.lan",
        project: "public-mirror",
        public: true,
        quotaGb: 0,
        autoScan: false,
        blockSeverity: "none",
        contentTrust: true,
        shell: "powershell",
      },
    ],
    rel: ["harbor-configuration-generator", "harbor-stack-generator", "docker-registry-api-request-generator"],
    refs: ["docker-hub", "oci-distribution-spec", "login-reference"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const h = req(o.str("harbor", ""), HOST, "harbor", "not a valid host name");
      const project = req(o.str("project", ""), /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/, "project", "2-255 lower case letters, digits and . _ -");
      const sev = o.choice("blockSeverity", ["none", "low", "medium", "high", "critical"] as const, "high");
      const body: Json = {
        project_name: project,
        public: o.bool("public", false),
        storage_limit: o.int("quotaGb", 0, 0, 100000) > 0 ? o.int("quotaGb", 0, 0, 100000) * 1024 ** 3 : -1,
        metadata: {
          public: String(o.bool("public", false)),
          auto_scan: String(o.bool("autoScan", true)),
          prevent_vul: String(sev !== "none"),
          ...(sev !== "none" ? { severity: sev } : {}),
          enable_content_trust: String(o.bool("contentTrust", false)),
        },
      };
      const json = JSON.stringify(body, null, 2);
      const url = `https://${h}/api/v2.0/projects`;
      const cmd =
        shell === "bash"
          ? `curl --fail --silent --show-error --user admin --header 'Content-Type: application/json' --data @project.json ${quote(url)}`
          : shell === "powershell"
            ? `curl.exe --fail --silent --show-error --user admin --header "Content-Type: application/json" --data "@project.json" "${url}"`
            : `curl --fail --silent --show-error --user admin --header "Content-Type: application/json" --data @project.json "${url}"`;
      const guidance = pick([
        "save the JSON above as project.json, then run (curl asks for the password; use a robot account or an admin you trust, over HTTPS):",
        "រក្សាទុក JSON ខាងលើជា project.json រួចដំណើរការពាក្យបញ្ជា (curl នឹងសួរពាក្យសម្ងាត់។ ប្រើគណនី robot ឬគណនីអ្នកគ្រប់គ្រងដែលអ្នកទុកចិត្ត តាម HTTPS)៖",
      ]);
      return out(`${json}\n\n${comment(shell, guidance)}\n${cmd}`, "project.json");
    },
  }),
  "gitlab-container-registry-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Container Registry របស់ GitLab",
    ov: [
      "Generates the gitlab.rb lines that enable the GitLab Container Registry (external URL, certificate paths, storage path) and a .gitlab-ci.yml job that builds and pushes an image using the CI_REGISTRY variables and a password read through --password-stdin. No token is typed here.",
      "បង្កើតបន្ទាត់ gitlab.rb ដែលបើក GitLab Container Registry (URL ខាងក្រៅ ផ្លូវវិញ្ញាបនបត្រ ផ្លូវ storage) និងការងារ .gitlab-ci.yml ដែល build និង push រូបភាពដោយប្រើអថេរ CI_REGISTRY និងពាក្យសម្ងាត់ដែលអានតាម --password-stdin។ គ្មាន token ត្រូវបានវាយទីនេះទេ។",
    ],
    use: [
      "Use it to turn on the registry of a self-managed GitLab and to push from CI.",
      "ប្រើដើម្បីបើក registry នៃ GitLab ដែលគ្រប់គ្រងដោយខ្លួនឯង និង push ពី CI។",
    ],
    lim: limit(
      "gitlab.rb keys follow the Linux package (Omnibus); Helm and source installs use other settings. Run gitlab-ctl reconfigure after editing. Docker-in-Docker needs a privileged runner: consider Kaniko or BuildKit rootless instead.",
      "កូនសោ gitlab.rb តាមកញ្ចប់ Linux (Omnibus)៖ ការដំឡើង Helm និងប្រភពប្រើការកំណត់ផ្សេង។ រត់ gitlab-ctl reconfigure បន្ទាប់ពីកែ។ Docker-in-Docker ត្រូវការ runner ឯកសិទ្ធិ៖ សូមពិចារណា Kaniko ឬ BuildKit rootless ជំនួស។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      tx("registryUrl", "https://registry.gitlab.example.com", "Registry external URL.", "URL ខាងក្រៅរបស់ registry។"),
      tx("certificate", "/etc/gitlab/ssl/registry.gitlab.example.com.crt", "Certificate path.", "ផ្លូវវិញ្ញាបនបត្រ។"),
      tx("key", "/etc/gitlab/ssl/registry.gitlab.example.com.key", "Key path.", "ផ្លូវសោ។"),
      tx("storagePath", "/var/opt/gitlab/gitlab-rails/shared/registry", "Registry storage path.", "ផ្លូវ storage របស់ registry។"),
      bo("ciJob", true, "Include the .gitlab-ci.yml job.", "រួមបញ្ចូលការងារ .gitlab-ci.yml។"),
    ],
    s: [
      { registryUrl: "https://registry.gitlab.example.com", ciJob: true },
      { registryUrl: "https://registry.example.org:5050", ciJob: false },
    ],
    rel: [
      "docker-command-to-ci-cd-pipeline",
      "docker-registry-authentication-configuration-generator",
      "github-container-registry-configuration-generator",
    ],
    refs: ["login-reference", "docker-hub", "engine-security"],
    run: (o) => {
      const url = req(o.str("registryUrl", ""), /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/, "registryUrl", "an https:// URL");
      const p = (k: string): string => req(o.str(k, ""), /^[\w./:\\-]+$/, k, "letters, digits and / . _ - : only");
      const rb = [
        "# /etc/gitlab/gitlab.rb",
        `registry_external_url '${url}'`,
        "gitlab_rails['registry_enabled'] = true",
        `registry_nginx['ssl_certificate'] = "${p("certificate")}"`,
        `registry_nginx['ssl_certificate_key'] = "${p("key")}"`,
        `gitlab_rails['registry_path'] = "${p("storagePath")}"`,
        "",
        "# then:  sudo gitlab-ctl reconfigure",
      ];
      const ci = o.bool("ciJob", true)
        ? [
            "",
            "# .gitlab-ci.yml",
            yaml({
              build: {
                image: "docker:27",
                services: ["docker:27-dind"],
                variables: { DOCKER_TLS_CERTDIR: "/certs" },
                before_script: [
                  'echo "$CI_REGISTRY_PASSWORD" | docker login "$CI_REGISTRY" --username "$CI_REGISTRY_USER" --password-stdin',
                ],
                script: [
                  'docker build --pull --tag "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA" .',
                  'docker push "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"',
                ],
                rules: [{ if: "$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH" }],
              },
            })
              .trimEnd()
              .split("\n")
              .map((l) => `# ${l}`)
              .join("\n")
              .replace(/^# /, ""),
          ].map((l, i) => (i === 2 ? `# ${l}` : l))
        : [];
      return out([...rb, ...ci.map((l) => (l.startsWith("#") || l === "" ? l : `# ${l}`))].join("\n"), "gitlab-registry.txt");
    },
  }),
  "github-container-registry-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ GitHub Container Registry",
    ov: [
      "Generates the commands for ghcr.io: the login with a personal access token read from an environment variable through --password-stdin, tag and push (names are lower-cased because ghcr.io requires it), OCI labels that link the package to its repository, and a GitHub Actions workflow that logs in with GITHUB_TOKEN and pushes with the packages: write permission.",
      "បង្កើតពាក្យបញ្ជាសម្រាប់ ghcr.io៖ login ដោយ personal access token ដែលអានពីអថេរបរិស្ថានតាម --password-stdin tag និង push (ឈ្មោះត្រូវបានដាក់អក្សរតូច ព្រោះ ghcr.io តម្រូវ) ស្លាក OCI ដែលភ្ជាប់កញ្ចប់ទៅ repository របស់វា និង workflow GitHub Actions ដែល login ដោយ GITHUB_TOKEN ហើយ push ដោយសិទ្ធិ packages: write។",
    ],
    use: ["Use it to publish images next to your code on GitHub.", "ប្រើដើម្បីផ្សាយរូបភាពក្បែរកូដរបស់អ្នកលើ GitHub។"],
    lim: limit(
      "A new package is private until you change its visibility on GitHub. A personal access token needs the write:packages scope: prefer GITHUB_TOKEN in Actions. Action versions are pinned at the time of writing.",
      "កញ្ចប់ថ្មីជាឯកជនរហូតដល់អ្នកផ្លាស់ប្តូរភាពមើលឃើញលើ GitHub។ personal access token ត្រូវការ scope write:packages៖ ចូលចិត្ត GITHUB_TOKEN ក្នុង Actions។ កំណែ action ត្រូវបានខ្ទាស់ពេលសរសេរ។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      O.shell,
      tx("owner", "my-org", "GitHub user or organisation.", "អ្នកប្រើ ឬអង្គការ GitHub។"),
      tx("repository", "my-app", "Repository (also the image name).", "repository (ក៏ជាឈ្មោះរូបភាព)។"),
      tx("tag", "1.0.0", "Image tag.", "tag រូបភាព។"),
      tx("user", "my-user", "GitHub user name for login.", "ឈ្មោះអ្នកប្រើ GitHub សម្រាប់ login។"),
      bo("workflow", true, "Include the GitHub Actions workflow.", "រួមបញ្ចូល workflow GitHub Actions។"),
    ],
    s: [
      { owner: "my-org", repository: "my-app", tag: "1.0.0", user: "my-user", workflow: true },
      { owner: "My-Org", repository: "Service.API", tag: "2.1.0", user: "dev", workflow: false, shell: "powershell" },
    ],
    rel: ["gitlab-container-registry-configuration-generator", "docker-command-to-ci-cd-pipeline", "docker-image-push-command-builder"],
    refs: ["github-actions", "login-reference", "docker-hub"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const owner = req(
        (o.str("owner", "") ?? "").toLowerCase(),
        /^[a-z0-9](?:[a-z0-9-]{0,38})$/,
        "owner",
        "GitHub user or organisation name",
      );
      const repo = req((o.str("repository", "") ?? "").toLowerCase(), /^[a-z0-9._-]+$/, "repository", "letters, digits and . _ -");
      const tag = req(o.str("tag", ""), /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/, "tag", "a valid image tag");
      const user = req(o.str("user", ""), /^[A-Za-z0-9-]{1,39}$/, "user", "a GitHub user name");
      const img = `ghcr.io/${owner}/${repo}`;
      const c = (t: string): string => comment(shell, t);
      const L = [
        c("login: GHCR_TOKEN is a personal access token with write:packages, read from your environment"),
        loginStdin("GHCR_TOKEN", "ghcr.io", user, shell),
        `docker build --label org.opencontainers.image.source=https://github.com/${owner}/${repo} --tag ${img}:${tag} .`,
        `docker push ${img}:${tag}`,
        c("the package is private by default: change its visibility in the package settings if needed"),
      ];
      if (o.bool("workflow", true))
        L.push(
          "",
          ...[
            "# .github/workflows/publish.yml",
            ...yaml({
              name: "publish",
              on: { push: { tags: ["v*"] } },
              permissions: { contents: "read", packages: "write" },
              jobs: {
                push: {
                  "runs-on": "ubuntu-latest",
                  steps: [
                    { uses: "actions/checkout@v4" },
                    {
                      uses: "docker/login-action@v3",
                      with: { registry: "ghcr.io", username: "${{ github.actor }}", password: "${{ secrets.GITHUB_TOKEN }}" },
                    },
                    { uses: "docker/build-push-action@v6", with: { context: ".", push: true, tags: `${img}:\${{ github.ref_name }}` } },
                  ],
                },
              },
            })
              .trimEnd()
              .split("\n"),
          ].map((l) => (l.startsWith("#") ? l : `# ${l}`)),
        );
      return out(L.join(nl(shell)), "ghcr.txt");
    },
  }),
  "aws-ecr-login-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Login AWS ECR",
    ov: [
      "Generates the Docker login for Amazon ECR (private or public) with aws ecr get-login-password piped into docker login --password-stdin, the commands to create a repository with image scanning and immutable tags, and the tag and push steps. Also shows the credential helper alternative.",
      "បង្កើត Docker login សម្រាប់ Amazon ECR (ឯកជន ឬសាធារណៈ) ដោយ aws ecr get-login-password បញ្ជូនទៅ docker login --password-stdin ពាក្យបញ្ជាបង្កើត repository ជាមួយការស្កេនរូបភាព និង tag មិនអាចផ្លាស់ប្តូរ និងជំហាន tag និង push។ ក៏បង្ហាញជម្រើសកម្មវិធីជំនួយព័ត៌មានសម្គាល់។",
    ],
    use: ["Use it for CI jobs or a workstation that pushes to ECR.", "ប្រើសម្រាប់ការងារ CI ឬកុំព្យូទ័រដែល push ទៅ ECR។"],
    lim: limit(
      "The ECR token is valid for 12 hours. The AWS CLI must already be configured with credentials (a role is better than keys). Account IDs and regions are checked for shape only.",
      "token ECR មានសុពលភាព 12 ម៉ោង។ AWS CLI ត្រូវតែត្រូវបានកំណត់ជាមួយព័ត៌មានសម្គាល់រួចហើយ (តួនាទីល្អជាងសោ)។ លេខសម្គាល់គណនី និងតំបន់ត្រូវបានពិនិត្យតែរូបរាងប៉ុណ្ណោះ។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      O.shell,
      se("kind", ["private", "public"], "private", "ECR private registry or ECR Public.", "ECR ឯកជន ឬ ECR Public។"),
      tx("account", "123456789012", "12 digit AWS account ID (private).", "លេខគណនី AWS 12 ខ្ទង់ (ឯកជន)។"),
      tx("region", "us-east-1", "AWS region.", "តំបន់ AWS។"),
      tx("repository", "team/app", "Repository.", "repository។"),
      tx("tag", "1.0.0", "Tag.", "tag។"),
      bo(
        "createRepo",
        true,
        "Include the create-repository command (scan on push, immutable tags).",
        "រួមបញ្ចូលពាក្យបញ្ជាបង្កើត repository (ស្កេនពេល push tag មិនអាចផ្លាស់ប្តូរ)។",
      ),
    ],
    s: [
      { kind: "private", account: "123456789012", region: "us-east-1", repository: "team/app", tag: "1.0.0", createRepo: true },
      { kind: "public", region: "us-east-1", repository: "my-alias/app", tag: "latest", createRepo: false, shell: "powershell" },
    ],
    rel: ["azure-acr-login-command-generator", "google-artifact-registry-login-command-generator", "docker-image-push-command-builder"],
    refs: ["login-reference", "docker-hub", "oci-distribution-spec"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const region = req(o.str("region", ""), /^[a-z]{2}(?:-[a-z]+)+-\d$/, "region", "for example us-east-1");
      const repo = req(o.str("repository", ""), REPO, "repository", "lower case path such as team/app");
      const tag = req(o.str("tag", ""), /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/, "tag", "a valid image tag");
      const c = (t: string): string => comment(shell, t);
      if (o.choice("kind", ["private", "public"] as const, "private") === "public") {
        const reg = "public.ecr.aws";
        return out(
          [
            c("ECR Public tokens are only issued in us-east-1"),
            shell === "bash"
              ? `aws ecr-public get-login-password --region us-east-1 | docker login --username AWS --password-stdin ${reg}`
              : `aws ecr-public get-login-password --region us-east-1 | docker login --username AWS --password-stdin ${reg}`,
            `docker tag ${repo.split("/").pop()}:${tag} ${reg}/${repo}:${tag}`,
            `docker push ${reg}/${repo}:${tag}`,
          ].join(nl(shell)),
          "ecr-login.txt",
        );
      }
      const acct = req(o.str("account", ""), /^\d{12}$/, "account", "12 digits");
      const reg = `${acct}.dkr.ecr.${region}.amazonaws.com${region.startsWith("cn-") ? ".cn" : ""}`;
      const L = [
        c("login: the token is valid for 12 hours and goes through stdin"),
        `aws ecr get-login-password --region ${region} | docker login --username AWS --password-stdin ${reg}`,
      ];
      if (o.bool("createRepo", true))
        L.push(
          c("create the repository once"),
          `aws ecr create-repository --repository-name ${repo} --region ${region} --image-scanning-configuration scanOnPush=true --image-tag-mutability IMMUTABLE`,
        );
      L.push(
        `docker tag ${repo.split("/").pop()}:${tag} ${reg}/${repo}:${tag}`,
        `docker push ${reg}/${repo}:${tag}`,
        c(
          'alternative without tokens in the Docker config: install amazon-ecr-credential-helper and set { "credHelpers": { "' +
            reg +
            '": "ecr-login" } } in ~/.docker/config.json',
        ),
      );
      return out(L.join(nl(shell)), "ecr-login.txt");
    },
  }),
};
