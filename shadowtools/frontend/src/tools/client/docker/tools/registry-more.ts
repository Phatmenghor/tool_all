/* Docker Tools: Docker Hub reference inspection, Harbor, GitLab, GitHub, AWS, Azure and Google registries, migration between registries and retention policies. */
import { registryMorePart1 } from "./registry-more-p1";
import { pick } from "../core/c-kit";
import { comment } from "../core/cmdgen";
import { quote, type Json } from "../core/docker-common";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, O, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { SHELL, HOST, REPO, nl, lines, req, loginStdin } from "./registry-more-p1";
export * from "./registry-more-p1";

export const registryMore: Record<string, DockerTool> = {
  ...registryMorePart1,
  "azure-acr-login-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Login Azure ACR",
    ov: [
      "Generates the Docker login for Azure Container Registry: az acr login (interactive user), an exposed access token for a user without Docker installed, or a service principal whose secret is read from an environment variable through --password-stdin, plus tag and push steps.",
      "បង្កើត Docker login សម្រាប់ Azure Container Registry៖ az acr login (អ្នកប្រើអន្តរកម្ម) token ចូលប្រើដែលបង្ហាញសម្រាប់អ្នកប្រើដែលគ្មាន Docker ឬ service principal ដែលសម្ងាត់ត្រូវបានអានពីអថេរបរិស្ថានតាម --password-stdin ព្រមទាំងជំហាន tag និង push។",
    ],
    use: ["Use it for developer machines and CI pipelines that push to ACR.", "ប្រើសម្រាប់កុំព្យូទ័រអ្នកអភិវឌ្ឍន៍ និង pipeline CI ដែល push ទៅ ACR។"],
    lim: limit(
      "az acr login tokens last about three hours. Do not use the registry admin account for automation: use a service principal or managed identity. Registry names are 5-50 lower case letters and digits.",
      "token របស់ az acr login មានអាយុប្រហែលបីម៉ោង។ កុំប្រើគណនីអ្នកគ្រប់គ្រង registry សម្រាប់ស្វ័យប្រវត្តិកម្ម៖ ប្រើ service principal ឬ managed identity។ ឈ្មោះ registry ជាអក្សរតូច និងលេខ 5-50 តួ។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      O.shell,
      se("method", ["az-login", "token", "service-principal"], "az-login", "Login method.", "វិធីសាស្ត្រ login។"),
      tx("registry", "myregistry", "Registry name (without .azurecr.io).", "ឈ្មោះ registry (គ្មាន .azurecr.io)។"),
      se("cloud", ["azurecr.io", "azurecr.us", "azurecr.cn"], "azurecr.io", "Cloud suffix.", "កន្ទុយ cloud។"),
      tx(
        "appId",
        "00000000-0000-0000-0000-000000000000",
        "Service principal application (client) ID.",
        "លេខសម្គាល់កម្មវិធី (client) របស់ service principal។",
      ),
      tx("repository", "team/app", "Repository.", "repository។"),
      tx("tag", "1.0.0", "Tag.", "tag។"),
    ],
    s: [
      { method: "az-login", registry: "myregistry", cloud: "azurecr.io", repository: "team/app", tag: "1.0.0" },
      {
        method: "service-principal",
        registry: "myregistry",
        cloud: "azurecr.io",
        appId: "11111111-2222-3333-4444-555555555555",
        repository: "team/app",
        tag: "2.0.0",
        shell: "powershell",
      },
    ],
    rel: ["aws-ecr-login-command-generator", "google-artifact-registry-login-command-generator", "docker-image-push-command-builder"],
    refs: ["login-reference", "docker-hub", "oci-distribution-spec"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const name = req(o.str("registry", ""), /^[a-z0-9]{5,50}$/, "registry", "5-50 lower case letters and digits");
      const server = `${name}.${o.choice("cloud", ["azurecr.io", "azurecr.us", "azurecr.cn"] as const, "azurecr.io")}`;
      const repo = req(o.str("repository", ""), REPO, "repository", "lower case path such as team/app");
      const tag = req(o.str("tag", ""), /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/, "tag", "a valid image tag");
      const m = o.choice("method", ["az-login", "token", "service-principal"] as const, "az-login");
      const c = (en: string, kh: string): string => comment(shell, pick([en, kh]));
      const L: string[] = [];
      if (m === "az-login")
        L.push(c("sign in to Azure first (az login), then:", "ចូល Azure ជាមុន (az login) រួចដំណើរការ៖"), `az acr login --name ${name}`);
      else if (m === "token")
        L.push(
          c(
            "for machines without a Docker daemon: prints an access token (valid about 3 hours)",
            "សម្រាប់ម៉ាស៊ីនដែលគ្មាន Docker daemon៖ បង្ហាញ token ចូលប្រើដែលមានសុពលភាពប្រហែល 3 ម៉ោង",
          ),
          `az acr login --name ${name} --expose-token --output tsv --query accessToken`,
          c(
            "then use it as the password of the user 00000000-0000-0000-0000-000000000000:",
            "បន្ទាប់មក ប្រើ token នេះជាពាក្យសម្ងាត់សម្រាប់អ្នកប្រើ 00000000-0000-0000-0000-000000000000៖",
          ),
          loginStdin("ACR_TOKEN", server, "00000000-0000-0000-0000-000000000000", shell),
        );
      else
        L.push(
          c(
            "ACR_SP_SECRET is the service principal secret, read from your environment or secret store",
            "ACR_SP_SECRET ជាតម្លៃសម្ងាត់របស់ service principal ដែលអានពីអថេរបរិស្ថាន ឬឃ្លាំងរក្សាទុកតម្លៃសម្ងាត់",
          ),
          loginStdin("ACR_SP_SECRET", server, req(o.str("appId", ""), /^[0-9a-fA-F-]{36}$/, "appId", "a GUID"), shell),
        );
      L.push(`docker tag ${repo.split("/").pop()}:${tag} ${server}/${repo}:${tag}`, `docker push ${server}/${repo}:${tag}`);
      return out(L.join(nl(shell)), "acr-login.txt");
    },
  }),
  "google-artifact-registry-login-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Login Google Artifact Registry",
    ov: [
      "Generates the Docker login for Google Artifact Registry: gcloud auth configure-docker (credential helper), an access token piped into docker login --password-stdin, and the commands to create a Docker repository and to tag and push to REGION-docker.pkg.dev/PROJECT/REPOSITORY/IMAGE.",
      "បង្កើត Docker login សម្រាប់ Google Artifact Registry៖ gcloud auth configure-docker (កម្មវិធីជំនួយព័ត៌មានសម្គាល់) access token បញ្ជូនទៅ docker login --password-stdin និងពាក្យបញ្ជាបង្កើត repository Docker និង tag និង push ទៅ REGION-docker.pkg.dev/PROJECT/REPOSITORY/IMAGE។",
    ],
    use: ["Use it for workstations and CI that push to Google Cloud.", "ប្រើសម្រាប់កុំព្យូទ័រ និង CI ដែល push ទៅ Google Cloud។"],
    lim: limit(
      "The account needs the Artifact Registry Writer role on the repository. Access tokens last about an hour. Locations (us, europe, asia or a region) are checked for shape only.",
      "គណនីត្រូវការតួនាទី Artifact Registry Writer លើ repository។ access token មានអាយុប្រហែលមួយម៉ោង។ ទីតាំង (us europe asia ឬតំបន់) ត្រូវបានពិនិត្យតែរូបរាង។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      O.shell,
      se("method", ["helper", "token"], "helper", "Credential helper or access token.", "កម្មវិធីជំនួយព័ត៌មានសម្គាល់ ឬ access token។"),
      tx("location", "europe-west1", "Location (region or multi-region).", "ទីតាំង (តំបន់ ឬពហុតំបន់)។"),
      tx("project", "my-project", "Google Cloud project ID.", "លេខសម្គាល់គម្រោង Google Cloud។"),
      tx("repository", "docker-repo", "Artifact Registry repository.", "repository របស់ Artifact Registry។"),
      tx("image", "app", "Image name.", "ឈ្មោះរូបភាព។"),
      tx("tag", "1.0.0", "Tag.", "tag។"),
      bo("createRepo", true, "Include the create-repository command.", "រួមបញ្ចូលពាក្យបញ្ជាបង្កើត repository។"),
    ],
    s: [
      {
        method: "helper",
        location: "europe-west1",
        project: "my-project",
        repository: "docker-repo",
        image: "app",
        tag: "1.0.0",
        createRepo: true,
      },
      {
        method: "token",
        location: "us",
        project: "my-project",
        repository: "docker-repo",
        image: "api",
        tag: "2.0.0",
        createRepo: false,
        shell: "powershell",
      },
    ],
    rel: ["aws-ecr-login-command-generator", "azure-acr-login-command-generator", "docker-image-push-command-builder"],
    refs: ["login-reference", "docker-hub", "oci-distribution-spec"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const loc = req(
        o.str("location", ""),
        /^(?:us|eu|europe|asia|[a-z]+-[a-z]+\d+)(?:-[a-z]+\d*)?$/,
        "location",
        "us, europe, asia or a region such as europe-west1",
      );
      const project = req(
        o.str("project", ""),
        /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/,
        "project",
        "6-30 characters, lower case letters, digits and -",
      );
      const repo = req(o.str("repository", ""), /^[a-z][a-z0-9-]{0,62}$/, "repository", "lower case letters, digits and -");
      const image = req(o.str("image", ""), REPO, "image", "lower case path");
      const tag = req(o.str("tag", ""), /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/, "tag", "a valid image tag");
      const host = `${loc}-docker.pkg.dev`;
      const c = (t: string): string => comment(shell, t);
      const L: string[] = [];
      if (o.bool("createRepo", true))
        L.push(
          c("create the repository once"),
          `gcloud artifacts repositories create ${repo} --repository-format=docker --location=${loc} --project=${project}`,
        );
      if (o.choice("method", ["helper", "token"] as const, "helper") === "helper")
        L.push(c("adds a credential helper entry to ~/.docker/config.json; no secret is stored"), `gcloud auth configure-docker ${host}`);
      else
        L.push(
          c("a short-lived access token goes through stdin"),
          shell === "bash"
            ? `gcloud auth print-access-token | docker login -u oauth2accesstoken --password-stdin https://${host}`
            : `gcloud auth print-access-token | docker login -u oauth2accesstoken --password-stdin https://${host}`,
        );
      L.push(
        `docker tag ${image.split("/").pop()}:${tag} ${host}/${project}/${repo}/${image}:${tag}`,
        `docker push ${host}/${project}/${repo}/${image}:${tag}`,
      );
      return out(L.join(nl(shell)), "gar-login.txt");
    },
  }),
  "docker-registry-migration-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបផ្លាស់ប្តូរ Docker Registry",
    ov: [
      "Generates a script that copies a list of images from one registry to another, either with skopeo copy --all (keeps multi-platform images and digests) or with docker pull, tag and push. A dry run mode only prints the commands. Both registries must already be logged in; no credentials appear in the script.",
      "បង្កើតស្គ្រីបដែលចម្លងបញ្ជីរូបភាពពី registry មួយទៅមួយទៀត ដោយ skopeo copy --all (រក្សារូបភាពពហុប្រព័ន្ធ និង digest) ឬដោយ docker pull tag និង push។ របៀប dry run បោះពុម្ពតែពាក្យបញ្ជា។ registry ទាំងពីរត្រូវតែបាន login រួចហើយ៖ គ្មានព័ត៌មានសម្គាល់ក្នុងស្គ្រីបទេ។",
    ],
    use: ["Use it to move to a new registry or to mirror a set of images.", "ប្រើដើម្បីផ្លាស់ទៅ registry ថ្មី ឬ mirror សំណុំរូបភាព។"],
    lim: limit(
      "Nothing is verified: check the tag lists on both sides afterwards (skopeo list-tags or the tag viewer). The docker method only copies the platform of the machine running it; use skopeo for multi-platform images. Large copies take time and bandwidth.",
      "គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់ទេ៖ ពិនិត្យបញ្ជី tag ទាំងសងខាងក្រោយ (skopeo list-tags ឬកម្មវិធីមើល tag)។ វិធី docker ចម្លងតែប្រព័ន្ធនៃម៉ាស៊ីនដែលរត់វា៖ ប្រើ skopeo សម្រាប់រូបភាពពហុប្រព័ន្ធ។ ការចម្លងធំត្រូវការពេល និងបញ្ជូនទិន្នន័យ។",
      ["generated"],
    ),
    input: false,
    opts: [
      se("shell", ["bash", "powershell"], "bash", "Script language.", "ភាសាស្គ្រីប។"),
      se("method", ["skopeo", "docker"], "skopeo", "Copy method.", "វិធីសាស្ត្រចម្លង។"),
      tx("source", "registry.old.example.com", "Source registry host.", "ម៉ាស៊ីន registry ប្រភព។"),
      tx("target", "registry.new.example.com", "Target registry host.", "ម៉ាស៊ីន registry គោលដៅ។"),
      ta(
        "images",
        "Images, one repository:tag per line (without the registry host).",
        "រូបភាព មួយ repository:tag ក្នុងមួយបន្ទាត់ (គ្មានម៉ាស៊ីន registry)។",
        "team/app:1.0.0\nteam/api:2.3.1",
      ),
      bo("dryRun", true, "Print the commands instead of running them.", "បោះពុម្ពពាក្យបញ្ជាជំនួសឲ្យការរត់ពួកវា។"),
    ],
    s: [
      {
        shell: "bash",
        method: "skopeo",
        source: "registry.old.example.com",
        target: "registry.new.example.com",
        images: "team/app:1.0.0\nteam/api:2.3.1",
        dryRun: true,
      },
      {
        shell: "powershell",
        method: "docker",
        source: "registry.old.example.com",
        target: "registry.new.example.com",
        images: "team/app:1.0.0",
        dryRun: false,
      },
    ],
    rel: ["docker-registry-image-tag-viewer", "docker-registry-backup-script-generator", "docker-image-push-command-builder"],
    refs: ["oci-distribution-spec", "docker-hub", "login-reference"],
    run: (o) => {
      const ps = o.choice("shell", ["bash", "powershell"] as const, "bash") === "powershell";
      const src = req(o.str("source", ""), HOST, "source", "not a valid host name");
      const dst = req(o.str("target", ""), HOST, "target", "not a valid host name");
      const imgs = lines(o.str("images", "") ?? "").map((i) => {
        if (!/^[a-z0-9][a-z0-9._/-]*:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(i))
          fail("badInput", { message: `bad image "${i.slice(0, 60)}" (repository:tag)` });
        return i;
      });
      if (imgs.length === 0) fail("emptyInput", { name: "image" });
      if (imgs.length > 500) fail("tooManyItems", { max: 500 });
      const dry = o.bool("dryRun", true);
      const run = (cmd: string): string => (dry ? (ps ? `Write-Output '${cmd.replace(/'/g, "''")}'` : `echo ${quote(cmd)}`) : cmd);
      const sk = o.choice("method", ["skopeo", "docker"] as const, "skopeo") === "skopeo";
      const L = ps
        ? [
            "$ErrorActionPreference = 'Stop'",
            "# both registries must already be logged in (docker login --password-stdin, or skopeo login)",
          ]
        : [
            "#!/usr/bin/env bash",
            "set -euo pipefail",
            "# both registries must already be logged in (docker login --password-stdin, or skopeo login)",
          ];
      for (const i of imgs)
        L.push(
          ...(sk
            ? [run(`skopeo copy --all docker://${src}/${i} docker://${dst}/${i}`)]
            : [run(`docker pull ${src}/${i}`), run(`docker tag ${src}/${i} ${dst}/${i}`), run(`docker push ${dst}/${i}`)]),
        );
      L.push(
        `# afterwards compare tags on both sides: ${sk ? `skopeo list-tags docker://${dst}/${imgs[0].split(":")[0]}` : `docker manifest inspect ${dst}/${imgs[0]}`}`,
      );
      return out(L.join("\n"), ps ? "migrate-images.ps1" : "migrate-images.sh", { images: imgs.length });
    },
  }),
  "docker-registry-image-retention-policy-generator": mk({
    kh: "កម្មវិធីបង្កើតគោលនយោបាយរក្សារូបភាព Docker Registry",
    ov: [
      "Generates an image retention or lifecycle policy for the registry you use: Amazon ECR lifecycle policy JSON, a Harbor retention policy JSON, GitLab container expiration policy settings, or a plan for a plain registry (delete by tag then garbage collect). Choose how many recent images to keep, which tags to protect and when to expire untagged images.",
      "បង្កើតគោលនយោបាយរក្សារូបភាព ឬវដ្តជីវិតសម្រាប់ registry ដែលអ្នកប្រើ៖ JSON គោលនយោបាយវដ្តជីវិត Amazon ECR JSON គោលនយោបាយរក្សារបស់ Harbor ការកំណត់គោលនយោបាយផុតកំណត់ container របស់ GitLab ឬផែនការសម្រាប់ registry ធម្មតា (លុបតាម tag រួច garbage collect)។ ជ្រើសរើសចំនួនរូបភាពថ្មីៗដែលត្រូវរក្សា tag ណាត្រូវការពារ និងពេលណាធ្វើឲ្យរូបភាពគ្មាន tag ផុតកំណត់។",
    ],
    use: ["Use it to stop a registry from growing without limit.", "ប្រើដើម្បីបញ្ឈប់ registry មិនឲ្យធំឡើងគ្មានដែនកំណត់។"],
    lim: limit(
      "Policies delete images permanently once applied: ECR policies have a preview in the console, Harbor can dry-run a retention rule: use them first. JSON field names follow each provider's documentation at the time of writing; confirm before applying.",
      "គោលនយោបាយលុបរូបភាពជាអចិន្ត្រៃយ៍ពេលអនុវត្ត៖ គោលនយោបាយ ECR មានការមើលជាមុនក្នុង console Harbor អាច dry-run ច្បាប់រក្សា៖ ប្រើវាមុន។ ឈ្មោះវាល JSON តាមឯកសាររបស់អ្នកផ្តលនីមួយៗពេលសរសេរ៖ បញ្ជាក់មុនអនុវត្ត។",
      ["generated"],
    ),
    input: false,
    opts: [
      se("target", ["ecr", "harbor", "gitlab", "registry"], "ecr", "Registry type.", "ប្រភេទ registry។"),
      nu("keepLast", 10, 1, 1000, "Keep this many most recent images.", "រក្សារូបភាពថ្មីៗចំនួននេះ។"),
      nu(
        "untaggedDays",
        14,
        1,
        3650,
        "Expire untagged images after this many days (ECR).",
        "ធ្វើឲ្យរូបភាពគ្មាន tag ផុតកំណត់បន្ទាប់ពីចំនួនថ្ងៃនេះ (ECR)។",
      ),
      tx(
        "protectPatterns",
        "v*,release-*",
        "Tag patterns to always keep (comma separated; prefix patterns end with *).",
        "លំនាំ tag ដែលត្រូវរក្សាជានិច្ច (បំបែកដោយក្បៀស៖ លំនាំ prefix បញ្ចប់ដោយ *)។",
      ),
      nu("projectId", 1, 1, 1000000, "Harbor project ID.", "លេខសម្គាល់គម្រោង Harbor។"),
      se("gitlabOlderThan", ["7d", "14d", "30d", "90d"], "90d", "GitLab: remove tags older than.", "GitLab៖ លុប tag ចាស់ជាង។"),
    ],
    s: [
      { target: "ecr", keepLast: 10, untaggedDays: 14, protectPatterns: "v*,release-*" },
      { target: "gitlab", keepLast: 25, protectPatterns: "main,v.*", gitlabOlderThan: "30d" },
    ],
    rel: [
      "docker-registry-garbage-collection-command-generator",
      "docker-registry-image-tag-viewer",
      "harbor-project-configuration-generator",
    ],
    refs: ["docker-hub", "oci-distribution-spec", "prune"],
    run: (o) => {
      const keep = o.int("keepLast", 10, 1, 1000);
      const protect = (o.str("protectPatterns", "") ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      for (const p of protect)
        if (!/^[A-Za-z0-9_.*-]{1,100}$/.test(p)) fail("badInput", { message: `bad tag pattern "${p.slice(0, 40)}"` });
      const t = o.choice("target", ["ecr", "harbor", "gitlab", "registry"] as const, "ecr");
      if (t === "ecr") {
        const prefixes = protect.filter((p) => /^[^*]+\*$/.test(p)).map((p) => p.slice(0, -1));
        const rules: Json[] = [];
        let n = 1;
        if (prefixes.length)
          rules.push({
            rulePriority: n++,
            description: "keep tagged releases (never expires: the count is very high)",
            selection: { tagStatus: "tagged", tagPrefixList: prefixes, countType: "imageCountMoreThan", countNumber: 100000 },
            action: { type: "expire" },
          });
        rules.push(
          {
            rulePriority: n++,
            description: `expire untagged images after ${o.int("untaggedDays", 14, 1, 3650)} days`,
            selection: {
              tagStatus: "untagged",
              countType: "sinceImagePushed",
              countUnit: "days",
              countNumber: o.int("untaggedDays", 14, 1, 3650),
            },
            action: { type: "expire" },
          },
          {
            rulePriority: n++,
            description: `keep the last ${keep} images`,
            selection: { tagStatus: "any", countType: "imageCountMoreThan", countNumber: keep },
            action: { type: "expire" },
          },
        );
        return out(`${JSON.stringify({ rules }, null, 2)}\n`, "ecr-lifecycle-policy.json");
      }
      if (t === "harbor") {
        const rule = (template: string, params: Json, pattern: string): Json => ({
          disabled: false,
          action: "retain",
          template,
          params,
          tag_selectors: [{ kind: "doublestar", decoration: "matches", pattern }],
          scope_selectors: { repository: [{ kind: "doublestar", decoration: "repoMatches", pattern: "**" }] },
        });
        return out(
          `${JSON.stringify({ algorithm: "or", rules: [rule("latestPushedK", { latestPushedK: keep }, "**"), ...protect.map((p) => rule("always", {}, p))], trigger: { kind: "Schedule", settings: { cron: "0 0 2 * * *" } }, scope: { level: "project", ref: o.int("projectId", 1, 1, 1000000) } }, null, 2)}\n`,
          "harbor-retention.json",
        );
      }
      if (t === "gitlab") {
        const keepN = [1, 5, 10, 25, 50, 100].filter((x) => x >= keep)[0] ?? 100;
        const re = protect.length ? protect.map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")).join("|") : "";
        return out(
          `${JSON.stringify({ container_expiration_policy_attributes: { enabled: true, cadence: "1d", keep_n: keepN, older_than: o.str("gitlabOlderThan", "90d"), name_regex_delete: ".*", ...(re ? { name_regex_keep: re } : {}) } }, null, 2)}\n\n${comment("bash", `PUT /projects/:id/ with this body (GitLab keeps ${keepN}: its allowed values are 1, 5, 10, 25, 50 and 100). Preview which tags it would remove in the project's Packages and registries settings.`)}\n`,
          "gitlab-cleanup.json",
        );
      }
      return out(
        [
          comment("bash", "A plain registry has no policy engine: use this plan"),
          comment("bash", "1) list tags:      GET /v2/NAME/tags/list   (see the API request tool)"),
          comment(
            "bash",
            `2) choose the tags to remove: everything except the newest ${keep} and these patterns: ${protect.join(", ") || "(none)"}`,
          ),
          comment("bash", "3) read each digest with a HEAD request (preview), then DELETE the manifest by digest"),
          comment("bash", "4) garbage collection (dry run first, registry read-only)"),
          comment("bash", "needs storage.delete.enabled: true in config.yml"),
        ].join("\n"),
        "retention-plan.txt",
      );
    },
  }),
};
