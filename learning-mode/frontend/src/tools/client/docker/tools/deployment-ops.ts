/* Docker Tools: deployment verification, checklist, Ansible playbook and Terraform configuration generators. Output only. */
import { readRunSpec, runOptions } from "../core/c-deploy";
import { bo, ident, invalid, items, lim, nu, pick, se, shellOpt, ta, tool, tx, type DockerTool } from "../core/c-kit";
import { Script, type Flavor } from "../core/c-script";
import { out } from "../core/spec";
import { stringifyYaml } from "../../yaml/core";

const MD = "text/plain";

function httpUrl(v: string): string {
  const s = v.trim();
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return invalid(`url: ${s.slice(0, 50)}`);
  }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || /["'`$\s\\]/.test(s) || s.length > 300)
    invalid(`url: ${s.slice(0, 50)}`);
  return s;
}

const verify = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីបផ្ទៀងផ្ទាត់ Deployment Docker",
  ov: [
    "Generates a read-only script that, after a deployment, checks that each container is running and healthy, has not restarted too often, and that each URL answers with a 2xx status, then exits non-zero if anything fails.",
    "បង្កើតស្គ្រីបអានតែប៉ុណ្ណោះដែលក្រោយ deploy ពិនិត្យថា container នីមួយៗកំពុងរត់ និង healthy មិនបាន restart ញឹកពេក ហើយ URL នីមួយៗឆ្លើយតបជាមួយ 2xx បន្ទាប់មកចេញមិនមែនសូន្យបើមានអ្វីបរាជ័យ។",
  ],
  use: [
    "Use it as the last step of a deploy script or pipeline, so a bad release fails the job.",
    "ប្រើវាជាជំហានចុងក្រោយនៃស្គ្រីប deploy ឬ pipeline ដើម្បីការចេញផ្សាយអាក្រក់ធ្វើឱ្យការងារបរាជ័យ។",
  ],
  limit: lim(
    "A 2xx answer proves the page responds, not that the application works. URLs with a user name or password are refused so no credentials end up in the script.",
    "ចម្លើយ 2xx បង្ហាញថាទំព័រឆ្លើយតប មិនមែនថាកម្មវិធីដំណើរការត្រឹមត្រូវទេ។ URL ដែលមានឈ្មោះអ្នកប្រើ ឬពាក្យសម្ងាត់ត្រូវបានបដិសេធ ដើម្បីកុំឱ្យព័ត៌មានសម្ងាត់ដល់ក្នុងស្គ្រីប។",
    "generated",
  ),
  input: true,
  options: [
    ta("input", "Containers to check, one per line.", "container ដែលត្រូវពិនិត្យ មួយក្នុងមួយបន្ទាត់។", "", true),
    ta("urls", "URLs that must answer 2xx, one per line (optional).", "URL ដែលត្រូវឆ្លើយ 2xx មួយក្នុងមួយបន្ទាត់ (ស្រេចចិត្ត)។"),
    nu("maxRestarts", 0, 0, 1000, "Fail when the restart count is above this number.", "បរាជ័យពេលចំនួន restart លើសពីលេខនេះ។"),
    shellOpt,
  ],
  samples: [
    { input: "web\ndb", urls: "http://localhost:8080/health" },
    { input: "api", maxRestarts: 2, shell: "powershell" },
  ],
  related: [
    "docker-health-monitoring-script-generator",
    "docker-deployment-script-generator",
    "docker-installation-verification-script-generator",
  ],
  refs: ["cli-reference", "run-reference"],
  run: (o, text) => {
    const names = items(text, 50).map((n) => ident(n, "container"));
    if (!names.length) invalid("no container");
    const urls = items(o.str("urls", "")!, 30).map(httpUrl);
    const maxR = o.int("maxRestarts", 0, 0, 1000);
    const f = o.str("shell", "bash") as Flavor;
    const fmt = "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}|{{.RestartCount}}";
    const sc = new Script(f, "Verify a deployment (read-only)", false);
    if (sc.bash) {
      sc.raw("FAIL=0");
      for (const n of names) {
        sc.raw(`info="$(docker inspect --format '${fmt}' '${n}' 2>/dev/null || echo 'missing|none|0')"`);
        sc.raw('IFS="|" read -r st hl rc <<<"$info"');
        sc.raw(
          `if [ "$st" = running ] && [ "$hl" != unhealthy ] && [ "$hl" != starting ] && [ "$rc" -le ${maxR} ]; then echo "ok   ${n} ($st, health $hl, restarts $rc)"; else echo "FAIL ${n} ($st, health $hl, restarts $rc)"; FAIL=1; fi`,
        );
      }
      for (const u of urls) sc.raw(`if curl -fsS -m 10 -o /dev/null '${u}'; then echo "ok   ${u}"; else echo "FAIL ${u}"; FAIL=1; fi`);
      sc.raw("exit $FAIL");
    } else {
      sc.raw("$fail = 0");
      for (const n of names) {
        sc.raw(`$info = docker inspect --format '${fmt}' '${n}' 2>$null; if ($LASTEXITCODE -ne 0) { $info = 'missing|none|0' }`);
        sc.raw("$st, $hl, $rc = $info -split '\\|'");
        sc.raw(
          `if ($st -eq 'running' -and $hl -ne 'unhealthy' -and $hl -ne 'starting' -and [int]$rc -le ${maxR}) { Write-Host "ok   ${n} ($st, health $hl, restarts $rc)" } else { Write-Host "FAIL ${n} ($st, health $hl, restarts $rc)"; $fail = 1 }`,
        );
      }
      for (const u of urls)
        sc.raw(
          `try { Invoke-WebRequest -Uri '${u}' -UseBasicParsing -TimeoutSec 10 | Out-Null; Write-Host "ok   ${u}" } catch { Write-Host "FAIL ${u}"; $fail = 1 }`,
        );
      sc.raw("exit $fail");
    }
    return out(sc.toString(), `verify.${f === "bash" ? "sh" : "ps1"}`, { containers: names.length }, MD);
  },
});

type P = [string, string];
const CHECKS: Record<string, P[]> = {
  image: [
    ["The image uses a fixed version tag or digest, not latest.", "image ប្រើ tag កំណែថេរ ឬ digest មិនមែន latest។"],
    ["The image was scanned and has no unaccepted critical findings.", "image ត្រូវបានស្កេន ហើយគ្មានការរកឃើញធ្ងន់ធ្ងរដែលមិនទទួលយក។"],
    ["The container runs as a non-root user.", "container ដំណើរការជាអ្នកប្រើដែលមិនមែន root។"],
  ],
  config: [
    [
      "Secrets come from env files, Docker secrets or a vault, not from the image or the Compose file.",
      "secret មកពីឯកសារ env Docker secrets ឬ vault មិនមែនពី image ឬឯកសារ Compose។",
    ],
    ["Memory and CPU limits are set.", "ដែនកំណត់អង្គចងចាំ និង CPU ត្រូវបានកំណត់។"],
    ["A restart policy is set and a health check exists.", "គោលនយោបាយ restart ត្រូវបានកំណត់ ហើយមាន health check។"],
    ["Log rotation is configured (max-size, max-file).", "ការបង្វិល log ត្រូវបានកំណត់ (max-size, max-file)។"],
    ["Only the needed ports are published, on the right interface.", "មានតែច្រកចាំបាច់ត្រូវបានបោះពុម្ពលើ interface ត្រឹមត្រូវ។"],
  ],
  data: [
    [
      "Persistent data is on named volumes and a restore was tested from a backup.",
      "ទិន្នន័យអចិន្ត្រៃយ៍នៅលើ volume ដែលមានឈ្មោះ ហើយការស្តារត្រូវបានសាកល្បងពី backup។",
    ],
    ["Database migrations are backward compatible with the running version.", "ការ migrate មូលដ្ឋានទិន្នន័យត្រូវគ្នាក្រោយជាមួយកំណែដែលកំពុងរត់។"],
  ],
  release: [
    ["The previous version is kept and the rollback command was rehearsed.", "កំណែមុនត្រូវបានរក្សា ហើយពាក្យបញ្ជា rollback ត្រូវបានហាត់។"],
    ["The deploy waits for healthy and the verification script passes.", "deploy រង់ចាំ healthy ហើយស្គ្រីបផ្ទៀងផ្ទាត់ជាប់។"],
    ["Monitoring and alerts cover the new version.", "ការត្រួតពិនិត្យ និងការជូនដំណឹងគ្របដណ្តប់កំណែថ្មី។"],
    ["The change window and the people on call are agreed.", "ពេលវេលាផ្លាស់ប្តូរ និងអ្នកត្រៀមខ្លួនត្រូវបានយល់ព្រម។"],
  ],
};
const checklist = tool({
  kh: "ឧបករណ៍បង្កើតបញ្ជីត្រួតពិនិត្យ Deployment Docker",
  ov: [
    "Builds a deployment checklist for Docker: image, configuration, data and release steps, adapted to your environment and whether the service has a database or exposed ports.",
    "បង្កើតបញ្ជីត្រួតពិនិត្យ deploy សម្រាប់ Docker៖ image ការកំណត់រចនាសម្ព័ន្ធ ទិន្នន័យ និងជំហានចេញផ្សាយ ដែលសម្របតាមបរិស្ថានរបស់អ្នក និងថា service មានមូលដ្ឋានទិន្នន័យ ឬច្រកដែលបើកឬអត់។",
  ],
  use: ["Use it as a review step before a production release or a handover.", "ប្រើវាជាជំហានត្រួតពិនិត្យមុនការចេញផ្សាយ production ឬការប្រគល់។"],
  limit: lim(
    "It is a general checklist, not an audit of your system; add your own organisation's requirements.",
    "វាជាបញ្ជីត្រួតពិនិត្យទូទៅ មិនមែនការសវនកម្មប្រព័ន្ធរបស់អ្នកទេ៖ បន្ថែមតម្រូវការរបស់អង្គការអ្នកខ្លួនឯង។",
  ),
  options: [
    se("environment", ["production", "uat", "testing", "development"], "production", "Target environment.", "បរិស្ថានគោលដៅ។"),
    bo("database", true, "The service uses a database or volume data.", "service ប្រើមូលដ្ឋានទិន្នន័យ ឬទិន្នន័យ volume។"),
    bo("public", true, "The service is reachable from the internet.", "service អាចចូលដល់ពីអ៊ីនធឺណិត។"),
  ],
  samples: [{}, { environment: "development", database: false, public: false }],
  related: [
    "docker-production-deployment-reference",
    "docker-deployment-verification-script-generator",
    "docker-zero-downtime-deployment-planner",
  ],
  refs: ["engine-security", "dockerfile-best-practices"],
  run: (o) => {
    const env = o.str("environment", "production", false, ["production", "uat", "testing", "development"])!;
    const db = o.bool("database", true);
    const pub = o.bool("public", true);
    const L = [`# ${pick(["Docker deployment checklist", "បញ្ជីត្រួតពិនិត្យ deploy Docker"])}: ${env}`, ""];
    const sec = (title: P, items2: P[]) => {
      L.push(`## ${pick(title)}`, "", ...items2.map((i) => `- [ ] ${pick(i)}`), "");
    };
    sec(["Image", "image"], CHECKS.image);
    sec(["Configuration", "ការកំណត់រចនាសម្ព័ន្ធ"], env === "development" ? CHECKS.config.slice(0, 1) : CHECKS.config);
    if (db) sec(["Data", "ទិន្នន័យ"], CHECKS.data);
    if (pub)
      sec(
        ["Exposure", "ការបើកចំហ"],
        [
          [
            "TLS terminates at a reverse proxy with a valid certificate and HTTP redirects to HTTPS.",
            "TLS បញ្ចប់នៅ reverse proxy ជាមួយវិញ្ញាបនបត្រត្រឹមត្រូវ ហើយ HTTP បញ្ជូនបន្តទៅ HTTPS។",
          ],
          [
            "The Docker socket and the daemon port are not exposed, and published ports pass through the firewall.",
            "socket Docker និងច្រក daemon មិនត្រូវបានបើកចំហ ហើយច្រកដែលបោះពុម្ពឆ្លងកាត់ firewall។",
          ],
        ],
      );
    if (env !== "development") sec(["Release", "ការចេញផ្សាយ"], CHECKS.release);
    return out(L.join("\n"), "deployment-checklist.md", { environment: env }, "text/markdown");
  },
});

// ------------------------------------------------------------------------------------------------- ansible
const ansible = tool({
  kh: "ឧបករណ៍បង្កើត Ansible Playbook សម្រាប់ Docker",
  ov: [
    "Generates an Ansible playbook with the community.docker collection that pulls an image and runs a container with restart policy and ports. Secrets are references to Ansible Vault variables with no_log on the task.",
    "បង្កើត Ansible playbook ជាមួយ collection community.docker ដែលទាញ image និងដំណើរការ container ជាមួយគោលនយោបាយ restart និងច្រក។ secret គឺជាឯកសារយោងទៅអថេរ Ansible Vault ជាមួយ no_log លើ task។",
  ],
  use: [
    "Use it to deploy the same container to a group of servers from one inventory.",
    "ប្រើវាដើម្បី deploy container ដូចគ្នាទៅក្រុម server ពី inventory តែមួយ។",
  ],
  limit: lim(
    "Not run here: check it with ansible-playbook --syntax-check and --check on a test host. Needs the collection (ansible-galaxy collection install community.docker) and Docker on the target. Secret names you list must exist in your vault.",
    "មិនបានដំណើរការនៅទីនេះទេ៖ ពិនិត្យវាជាមួយ ansible-playbook --syntax-check និង --check លើ host សាកល្បង។ ត្រូវការ collection (ansible-galaxy collection install community.docker) និង Docker លើគោលដៅ។ ឈ្មោះ secret ដែលអ្នករាយត្រូវមានក្នុង vault របស់អ្នក។",
    "generated",
    "secrets",
  ),
  sensitive: true,
  options: [
    ...runOptions.filter((x) => !["timeout", "envFile", "network", "readOnly", "user"].includes(x.name)),
    tx("hosts", "docker_hosts", "Inventory group or host pattern.", "ក្រុម inventory ឬលំនាំ host។"),
    ta(
      "secretVars",
      "Environment variables taken from Vault variables: NAME per line; the value comes from vault_NAME.",
      "អថេរបរិស្ថានដែលយកពីអថេរ Vault៖ NAME មួយក្នុងមួយបន្ទាត់៖ តម្លៃមកពី vault_NAME។",
    ),
    bo("become", true, "Run with privilege escalation (become).", "ដំណើរការជាមួយការលើកសិទ្ធិ (become)។"),
  ],
  samples: [
    {},
    {
      name: "api",
      image: "ghcr.io/acme/api:1.2.0",
      ports: "127.0.0.1:3000:3000",
      secretVars: "DB_PASSWORD\nJWT_SECRET",
      memory: "512m",
      hosts: "web",
    },
  ],
  related: ["docker-terraform-configuration-generator", "docker-deployment-script-generator", "docker-production-deployment-reference"],
  refs: ["run-reference", "cli-reference"],
  run: (o) => {
    const s = readRunSpec(o);
    const secrets = items(o.str("secretVars", "")!, 30).map((v) => {
      if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v)) invalid(`variable: ${v.slice(0, 30)}`);
      return v;
    });
    const hosts = o.str("hosts", "docker_hosts")!;
    if (!/^[A-Za-z0-9_.:*,!&-]{1,100}$/.test(hosts)) invalid("hosts");
    const task: Record<string, unknown> = {
      name: `Run ${s.name}`,
      "community.docker.docker_container": {
        name: s.name,
        image: s.image,
        state: "started",
        pull: "always",
        restart_policy: s.restart,
        ...(s.ports.length ? { published_ports: s.ports } : {}),
        ...(s.volumes.length ? { volumes: s.volumes } : {}),
        ...(s.memory ? { memory: s.memory } : {}),
        ...(s.cpus ? { cpus: Number(s.cpus) } : {}),
        security_opts: ["no-new-privileges:true"],
        ...(secrets.length ? { env: Object.fromEntries(secrets.map((v) => [v, `{{ vault_${v} }}`])) } : {}),
      },
      ...(secrets.length ? { no_log: true } : {}),
    };
    const play = [{ name: `Deploy ${s.name}`, hosts, become: o.bool("become", true), tasks: [task] }];
    const text = `# Requires: ansible-galaxy collection install community.docker\n# Secrets: store vault_<NAME> variables with ansible-vault, never in this file.\n${stringifyYaml(play, { indent: 2 })}`;
    return out(text, `deploy-${s.name}.yml`, {}, "text/yaml");
  },
});

// ------------------------------------------------------------------------------------------------- terraform
const hcl = (v: string) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\$\{/g, "$${").replace(/%\{/g, "%%{")}"`;
const terraform = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Terraform សម្រាប់ Docker",
  ov: [
    "Generates a Terraform configuration for the kreuzwerker/docker provider with a pinned provider version, an image and a container with ports, volumes, restart policy and memory.",
    "បង្កើតការកំណត់ Terraform សម្រាប់ provider kreuzwerker/docker ជាមួយកំណែ provider ដែលចាក់សោ image និង container ជាមួយច្រក volume គោលនយោបាយ restart និងអង្គចងចាំ។",
  ],
  use: [
    "Use it when containers are part of infrastructure you already manage with Terraform.",
    "ប្រើវាពេល container ជាផ្នែកនៃហេដ្ឋារចនាសម្ព័ន្ធដែលអ្នកគ្រប់គ្រងរួចហើយជាមួយ Terraform។",
  ],
  limit: lim(
    "Not validated with terraform here: run terraform fmt, validate and plan. The provider talks to the Docker daemon you point it at; the default is the local socket, so do not point it at a remote daemon without TLS. Check the pinned version against the registry.",
    "មិនត្រូវបានផ្ទៀងផ្ទាត់ជាមួយ terraform នៅទីនេះទេ៖ ដំណើរការ terraform fmt, validate និង plan។ provider និយាយជាមួយ Docker daemon ដែលអ្នកចង្អុលទៅ លំនាំដើមគឺ socket មូលដ្ឋាន ដូច្នេះកុំចង្អុលទៅ daemon ពីចម្ងាយដោយគ្មាន TLS។ ពិនិត្យកំណែដែលចាក់សោជាមួយ registry។",
    "generated",
  ),
  options: [...runOptions.filter((x) => !["timeout", "envFile", "network", "readOnly", "user", "cpus"].includes(x.name))],
  samples: [
    {},
    {
      name: "api",
      image: "ghcr.io/acme/api:1.2.0",
      ports: "127.0.0.1:3000:3000",
      volumes: "apidata:/var/lib/api",
      memory: "512m",
      restart: "on-failure",
    },
  ],
  related: ["docker-ansible-playbook-generator", "docker-deployment-script-generator"],
  refs: ["run-reference", "cli-reference"],
  run: (o) => {
    const s = readRunSpec(o);
    const rn = s.name.replace(/[^A-Za-z0-9_]/g, "_");
    const mem = /^(\d+)([bkmg]?)$/i.exec(s.memory);
    const mb = mem
      ? Math.max(
          1,
          Math.round(
            Number(mem[1]) *
              ({ b: 1 / 1048576, k: 1 / 1024, m: 1, g: 1024, "": 1 / 1048576 } as Record<string, number>)[mem[2].toLowerCase()],
          ),
        )
      : 0;
    const L = [
      "terraform {",
      "  required_providers {",
      "    docker = {",
      '      source  = "kreuzwerker/docker"',
      '      version = "~> 3.0"',
      "    }",
      "  }",
      "}",
      "",
      'provider "docker" {}',
      "",
      `resource "docker_image" "${rn}" {`,
      `  name         = ${hcl(s.image)}`,
      "  keep_locally = true",
      "}",
      "",
      ...[...new Set(s.volumes.map((v) => v.split(":")[0]).filter((v) => !/^[/.~]|^[A-Za-z]:\\/.test(v)))].flatMap((v) => [
        `resource "docker_volume" "${v.replace(/[^A-Za-z0-9_]/g, "_")}" {`,
        `  name = ${hcl(v)}`,
        "}",
        "",
      ]),
      `resource "docker_container" "${rn}" {`,
      `  name         = ${hcl(s.name)}`,
      `  image        = docker_image.${rn}.image_id`,
      `  restart      = ${hcl(s.restart)}`,
      ...(mb ? [`  memory       = ${mb}`] : []),
      '  security_opts = ["no-new-privileges:true"]',
    ];
    for (const p of s.ports) {
      const m = /^(?:(\d+\.\d+\.\d+\.\d+):)?(\d+):(\d+)(?:\/(tcp|udp))?$/.exec(p);
      if (!m) invalid(`port mapping for Terraform: ${p}`);
      L.push(
        "",
        "  ports {",
        `    internal = ${m![3]}`,
        `    external = ${m![2]}`,
        ...(m![1] ? [`    ip       = ${hcl(m![1])}`] : []),
        ...(m![4] ? [`    protocol = ${hcl(m![4])}`] : []),
        "  }",
      );
    }
    for (const v of s.volumes) {
      const [src, dst, mode] = v.split(":");
      const named = !/^[/.~]|^[A-Za-z]:\\/.test(src);
      L.push(
        "",
        "  volumes {",
        `    container_path = ${hcl(dst)}`,
        named ? `    volume_name    = docker_volume.${src.replace(/[^A-Za-z0-9_]/g, "_")}.name` : `    host_path      = ${hcl(src)}`,
        ...(mode === "ro" ? ["    read_only      = true"] : []),
        "  }",
      );
    }
    L.push("}", "");
    return out(L.join("\n"), "main.tf", {}, MD);
  },
});

export const deploymentOps: Record<string, DockerTool> = {
  "docker-deployment-verification-script-generator": verify,
  "docker-deployment-checklist-generator": checklist,
  "docker-ansible-playbook-generator": ansible,
  "docker-terraform-configuration-generator": terraform,
};
