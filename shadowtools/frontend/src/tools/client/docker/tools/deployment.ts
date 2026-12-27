/* Docker Tools: deployment script generators (one container, Compose, per-environment, lifecycle, rolling, blue-green, canary, rollback). Output only: nothing is run by this page. */
import { PROFILES, deployRoutine, portSpec, readRunSpec, runArgs, runOptions, type Profile } from "../core/c-deploy";
import {
  bo,
  ident,
  image,
  invalid,
  items,
  lim,
  nu,
  path,
  pick,
  shellOpt,
  ta,
  tool,
  tx,
  type DockerOption,
  type DockerTool,
  type Sample,
} from "../core/c-kit";
import { Script, cat, ref, type Flavor } from "../core/c-script";
import { stringifyCompose, type Json } from "../core/compose";
import { out } from "../core/spec";
import { deploymentMore } from "./deployment-more";

const fileFor = (f: Flavor, stem: string) => `${stem}.${f === "bash" ? "sh" : "ps1"}`;
const MD = "text/plain";

// ------------------------------------------------------------------------------------------------- one container
const single = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Deploy Docker",
  ov: [
    "Generates a deployment script for one container: pull the image, keep the running container as NAME-previous, start the new one with hardening flags, wait until it is healthy and roll back automatically if it is not.",
    "បង្កើតស្គ្រីប deploy សម្រាប់ container មួយ៖ ទាញ image រក្សា container ដែលកំពុងរត់ជា NAME-previous ចាប់ផ្តើមមួយថ្មីជាមួយទង់ការពារ រង់ចាំរហូត healthy ហើយ rollback ដោយស្វ័យប្រវត្តិប្រសិនបើមិនបាន។",
  ],
  use: [
    "Use it to deploy a single-container service to a server without writing the script by hand.",
    "ប្រើវាដើម្បី deploy service ដែលមាន container តែមួយទៅ server ដោយមិនចាំបាច់សរសេរស្គ្រីបដោយដៃ។",
  ],
  limit: lim(
    "The old container is renamed, never removed, except an older NAME-previous backup. Without a HEALTHCHECK in the image the wait only checks that the container is running.",
    "container ចាស់ត្រូវបានប្តូរឈ្មោះ មិនត្រូវបានលុបទេ លើកលែងតែ backup NAME-previous ចាស់ជាង។ បើគ្មាន HEALTHCHECK ក្នុង image ការរង់ចាំពិនិត្យតែថា container កំពុងរត់ប៉ុណ្ណោះ។",
    "generated",
    "secrets",
  ),
  options: [...runOptions, shellOpt],
  samples: [{}, { name: "api", image: "ghcr.io/acme/api:1.4.2", ports: "127.0.0.1:3000:3000", memory: "512m", shell: "powershell" }],
  related: [
    "docker-rollback-script-generator",
    "docker-deployment-verification-script-generator",
    "docker-production-deployment-reference",
  ],
  refs: ["run-reference", "resource-constraints", "engine-security"],
  run: (o) => {
    const s = readRunSpec(o);
    const f = o.str("shell", "bash") as Flavor;
    const sc = new Script(f, `Deploy ${s.name} (${s.image})`);
    deployRoutine(sc, s);
    return out(sc.toString(), fileFor(f, `deploy-${s.name}`), {}, MD);
  },
});

// ------------------------------------------------------------------------------------------------- compose
const composeOptions: DockerOption[] = [
  tx("dir", ".", "Project directory that holds the Compose file.", "ថតគម្រោងដែលមានឯកសារ Compose។"),
  tx("file", "compose.yaml", "Compose file name (relative to the directory).", "ឈ្មោះឯកសារ Compose (ទាក់ទងនឹងថត)។"),
  tx("project", "", "Optional project name (-p).", "ឈ្មោះគម្រោងស្រេចចិត្ត (-p)។"),
  ta("input", "Optional services to act on, one per line (empty = all).", "service ស្រេចចិត្តដែលត្រូវធ្វើសកម្មភាព មួយក្នុងមួយបន្ទាត់ (ទទេ = ទាំងអស់)។"),
  shellOpt,
];
function composeBase(o: import("../../shared/opts").Opts, text: string) {
  const f = o.str("shell", "bash") as Flavor;
  const dir = path(o.str("dir", ".")!, "dir");
  const file = path(o.str("file", "compose.yaml")!, "file");
  const project = o.str("project", "")!;
  const services = items(text, 100).map((s) => ident(s, "service"));
  const base = ["compose", "-f", file, ...(project ? ["-p", ident(project, "project")] : [])];
  return { f, dir, file, project, services, base };
}

const composeDeploy = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Deploy Docker Compose",
  ov: [
    "Generates a script that validates a Compose file, pulls the images, starts the services with --wait so it only succeeds when they are healthy, and prints the status.",
    "បង្កើតស្គ្រីបដែលផ្ទៀងផ្ទាត់ឯកសារ Compose ទាញ image ចាប់ផ្តើម service ជាមួយ --wait ដើម្បីជោគជ័យតែពេល healthy ហើយបោះពុម្ពស្ថានភាព។",
  ],
  use: [
    "Use it for a repeatable Compose deployment on a server or in a pipeline.",
    "ប្រើវាសម្រាប់ការ deploy Compose ដែលអាចធ្វើឡើងវិញបាននៅលើ server ឬក្នុង pipeline។",
  ],
  limit: lim(
    "Orphan containers are removed only when you tick the option; volumes are never removed by this script. Compose --wait needs Docker Compose v2.1 or newer.",
    "container កំព្រាត្រូវបានលុបតែពេលអ្នកធីកជម្រើស៖ ស្គ្រីបនេះមិនដែលលុប volume ទេ។ Compose --wait ត្រូវការ Docker Compose v2.1 ឬថ្មីជាង។",
    "generated",
  ),
  input: true,
  options: [
    ...composeOptions,
    nu("waitTimeout", 120, 10, 3600, "Seconds to wait for healthy services.", "វិនាទីដែលត្រូវរង់ចាំ service healthy។"),
    bo(
      "removeOrphans",
      false,
      "Remove containers of services no longer in the file (--remove-orphans).",
      "លុប container នៃ service ដែលលែងមានក្នុងឯកសារ (--remove-orphans)។",
    ),
    bo("pull", true, "Pull newer images before starting.", "ទាញ image ថ្មីជាងមុនចាប់ផ្តើម។"),
  ],
  samples: [{ input: "" }, { input: "web\napi", dir: "/srv/shop", project: "shop", removeOrphans: true, shell: "powershell" }],
  related: [
    "docker-compose-command-reference",
    "docker-production-deployment-generator",
    "docker-deployment-verification-script-generator",
  ],
  refs: ["compose-cli", "compose-file"],
  run: (o, text) => {
    const c = composeBase(o, text);
    const sc = new Script(c.f, "Deploy a Compose project");
    sc.run(c.f === "bash" ? "cd" : "Set-Location", c.dir);
    sc.docker(...c.base, "config", "--quiet");
    if (o.bool("pull", true)) sc.docker(...c.base, "pull", ...c.services);
    sc.docker(
      ...c.base,
      "up",
      "-d",
      "--wait",
      "--wait-timeout",
      String(o.int("waitTimeout", 120, 10, 3600)),
      ...(o.bool("removeOrphans", false) ? ["--remove-orphans"] : []),
      ...c.services,
    );
    sc.docker(...c.base, "ps");
    return out(sc.toString(), fileFor(c.f, "deploy-compose"), {}, MD);
  },
});

// ------------------------------------------------------------------------------------------------- per environment
const ENV_NAMES = {
  production: ["Production", "Production", "ផលិតកម្ម"],
  development: ["Development", "Development", "អភិវឌ្ឍន៍"],
  uat: ["UAT", "UAT", "UAT"],
  testing: ["Testing", "Testing", "សាកល្បង"],
} as const;

function envCompose(p: Profile, env: string, o: import("../../shared/opts").Opts) {
  const name = ident(o.str("name", "app")!, "name");
  const img = image(o.str("image", "nginx:1.27-alpine")!);
  const ports = items(o.str("ports", "8080:80")!, 20).map(portSpec);
  const volumes = items(o.str("volumes", "")!, 30);
  const hc = o.str("healthcheck", "")!;
  if (/[\r\n\0]/.test(hc) || hc.length > 300) invalid("healthcheck");
  const named = new Set<string>();
  for (const v of volumes) {
    if (!/^[^\s"'`$\u0000-\u001f]+:[^\s"'`$\u0000-\u001f]+(?::(?:ro|rw|z|Z))?$/.test(v)) invalid(`volume: ${v.slice(0, 40)}`);
    const src = v.split(":")[0];
    if (!/^[/.~]|^[A-Za-z]:\\/.test(src)) named.add(ident(src, "volume"));
  }
  const svc: Json = {
    image: img,
    restart: p.restart === "no" ? "no" : p.restart,
    ports: ports.map((x) => (p.loopback && !/^\d+\.\d+\.\d+\.\d+:/.test(x) && x.includes(":") ? `127.0.0.1:${x}` : x)),
    environment: { APP_ENV: p.appEnv },
    ...(volumes.length ? { volumes } : {}),
    ...(hc ? { healthcheck: { test: ["CMD-SHELL", hc], interval: "30s", timeout: "5s", retries: 3, start_period: "20s" } } : {}),
    ...(p.readOnly ? { read_only: true, tmpfs: ["/tmp"] } : {}),
    cap_drop: ["ALL"],
    security_opt: ["no-new-privileges:true"],
    ...(p.memory ? { deploy: { resources: { limits: { memory: p.memory, cpus: p.cpus } } } } : {}),
    logging: { driver: "json-file", options: { "max-size": p.logMax, "max-file": "3" } },
  };
  const doc: Json = {
    name: `${name}-${env}`,
    services: { [name]: svc },
    ...(named.size ? { volumes: Object.fromEntries([...named].map((v) => [v, {}])) } : {}),
  };
  return { text: stringifyCompose(doc), name };
}

const envOptions: DockerOption[] = [
  tx("name", "app", "Service name.", "ឈ្មោះ service។"),
  tx("image", "nginx:1.27-alpine", "Image with a version tag.", "image ជាមួយ tag កំណែ។"),
  tx("ports", "8080:80", "Port mappings, comma separated.", "ការផ្គូផ្គងច្រក បំបែកដោយសញ្ញាក្បៀស។"),
  ta("volumes", "Volumes, one per line or comma separated: data:/var/lib/app", "volume មួយក្នុងមួយបន្ទាត់ ឬបំបែកដោយសញ្ញាក្បៀស៖ data:/var/lib/app"),
  tx(
    "healthcheck",
    "",
    "Optional health check command run inside the container, for example curl -fsS http://localhost/ || exit 1.",
    "ពាក្យបញ្ជា health check ស្រេចចិត្តដែលដំណើរការក្នុង container ឧទាហរណ៍ curl -fsS http://localhost/ || exit 1។",
  ),
];

function envTool(key: keyof typeof ENV_NAMES, related: string[], sample2: Sample): DockerTool {
  const p = PROFILES[key];
  const n = ENV_NAMES[key];
  return tool({
    kh: `ឧបករណ៍បង្កើត Deployment ${n[2]} Docker`,
    ov: [
      `Generates a Compose file tuned for ${n[1]}: restart ${p.restart}, ${p.memory ? `memory ${p.memory} and ${p.cpus} CPU limits, ` : "no resource limits, "}${p.loopback ? "ports bound to 127.0.0.1, " : ""}${p.readOnly ? "read-only root file system, " : ""}dropped capabilities and rotated logs.`,
      `បង្កើតឯកសារ Compose សម្រាប់ ${n[2]}៖ restart ${p.restart}, ${p.memory ? `ដែនកំណត់អង្គចងចាំ ${p.memory} និង CPU ${p.cpus}, ` : "គ្មានដែនកំណត់ធនធាន, "}${p.loopback ? "ច្រកភ្ជាប់ទៅ 127.0.0.1, " : ""}${p.readOnly ? "ប្រព័ន្ធឯកសាររូតអានតែប៉ុណ្ណោះ, " : ""}លុបសមត្ថភាព និងបង្វិល log។`,
    ],
    use: [
      `Use it as a starting point for the ${n[0]} environment of a service. ${p.tagNote[0]}`,
      `ប្រើវាជាចំណុចចាប់ផ្តើមសម្រាប់បរិស្ថាន ${n[2]} នៃ service។ ${p.tagNote[1]}`,
    ],
    limit: lim(
      "The numbers are conservative defaults, not measurements of your application: tune memory, CPU and the health check after observing real usage. Secrets belong in env files or Docker secrets, never in this file.",
      "លេខគឺជាលំនាំដើមប្រុងប្រយ័ត្ន មិនមែនការវាស់វែងកម្មវិធីរបស់អ្នកទេ៖ កែតម្រូវអង្គចងចាំ CPU និង health check បន្ទាប់ពីសង្កេតការប្រើពិត។ secret ត្រូវនៅក្នុងឯកសារ env ឬ Docker secrets កុំដាក់ក្នុងឯកសារនេះ។",
      "generated",
    ),
    options: envOptions,
    samples: [{}, sample2],
    related: ["docker-compose-deployment-script-generator", "docker-production-deployment-reference", ...related],
    refs: ["compose-spec", "compose-file", "resource-constraints"],
    run: (o) => {
      const r = envCompose(p, key, o);
      const head = `# ${n[0]} Compose file for ${r.name}. Deploy: docker compose -f compose.${key}.yaml up -d --wait\n# ${p.tagNote[0]}\n`;
      return out(head + r.text, `compose.${key}.yaml`, {}, "text/yaml");
    },
  });
}

// ------------------------------------------------------------------------------------------------- lifecycle
type Kind = "start" | "stop" | "restart" | "rebuild";
const KIND_TEXT: Record<Kind, { slug: string; kh: string; en: string; khName: string; verb: string; cmd: string }> = {
  start: {
    slug: "docker-startup-script-generator",
    kh: "ឧបករណ៍បង្កើតស្គ្រីបចាប់ផ្តើម Docker",
    en: "start",
    khName: "ចាប់ផ្តើម",
    verb: "starts",
    cmd: "up",
  },
  stop: {
    slug: "docker-shutdown-script-generator",
    kh: "ឧបករណ៍បង្កើតស្គ្រីបបិទ Docker",
    en: "shut down",
    khName: "បិទ",
    verb: "stops",
    cmd: "stop",
  },
  restart: {
    slug: "docker-restart-script-generator",
    kh: "ឧបករណ៍បង្កើតស្គ្រីបចាប់ផ្តើមឡើងវិញ Docker",
    en: "restart",
    khName: "ចាប់ផ្តើមឡើងវិញ",
    verb: "restarts",
    cmd: "restart",
  },
  rebuild: {
    slug: "docker-rebuild-script-generator",
    kh: "ឧបករណ៍បង្កើតស្គ្រីប Rebuild Docker",
    en: "rebuild",
    khName: "rebuild",
    verb: "rebuilds",
    cmd: "build",
  },
};
function lifecycle(kind: Kind): DockerTool {
  const t = KIND_TEXT[kind];
  const extra: DockerOption[] =
    kind === "rebuild"
      ? [
          bo("noCache", false, "Build without the layer cache (slower).", "build ដោយគ្មាន layer cache (យឺតជាង)។"),
          bo("pull", true, "Pull newer base images while building.", "ទាញ base image ថ្មីពេល build។"),
        ]
      : kind === "stop"
        ? [
            bo(
              "down",
              false,
              "Use compose down (removes the containers and networks, never the volumes) instead of stop.",
              "ប្រើ compose down (លុប container និង network មិនដែលលុប volume) ជំនួស stop។",
            ),
            nu("graceTimeout", 30, 1, 600, "Seconds a container gets to stop gracefully.", "វិនាទីដែល container មានដើម្បីបញ្ឈប់ដោយសុភាព។"),
          ]
        : kind === "restart"
          ? [nu("graceTimeout", 30, 1, 600, "Seconds a container gets to stop gracefully.", "វិនាទីដែល container មានដើម្បីបញ្ឈប់ដោយសុភាព។")]
          : [];
  return tool({
    kh: t.kh,
    ov: [
      `Generates a script that ${t.verb} a Compose project (or named services) with the checks that make it safe: the file is validated first and the result is shown.`,
      `បង្កើតស្គ្រីបដែល${t.khName} គម្រោង Compose (ឬ service ដែលបានដាក់ឈ្មោះ) ជាមួយការត្រួតពិនិត្យដែលធ្វើឱ្យវាសុវត្ថិភាព៖ ឯកសារត្រូវបានផ្ទៀងផ្ទាត់មុន ហើយបង្ហាញលទ្ធផល។`,
    ],
    use: [
      `Use it when you want a script you can keep next to the Compose file to ${t.en} the project the same way every time.`,
      `ប្រើវាពេលអ្នកចង់បានស្គ្រីបដែលអាចរក្សាទុកក្បែរឯកសារ Compose ដើម្បី${t.khName} គម្រោងតាមរបៀបដូចគ្នារាល់ពេល។`,
    ],
    limit: lim(
      kind === "stop"
        ? "Volumes are never removed. compose down removes containers and networks, so it needs the option."
        : "Volumes and data are never removed by this script.",
      kind === "stop" ? "volume មិនត្រូវបានលុបទេ។ compose down លុប container និង network ដូច្នេះវាត្រូវការជម្រើស។" : "ស្គ្រីបនេះមិនលុប volume និងទិន្នន័យទេ។",
      "generated",
    ),
    input: true,
    options: [...composeOptions, ...extra],
    samples: [{ input: "" }, { input: "web", dir: "/srv/app", shell: "powershell" }],
    related: ["docker-compose-deployment-script-generator", "docker-compose-command-reference"],
    refs: ["compose-cli", "compose-file"],
    run: (o, text) => {
      const c = composeBase(o, text);
      const sc = new Script(c.f, `Compose ${t.en}`);
      sc.run(c.f === "bash" ? "cd" : "Set-Location", c.dir);
      sc.docker(...c.base, "config", "--quiet");
      const grace = String(o.int("graceTimeout", 30, 1, 600));
      if (kind === "start") sc.docker(...c.base, "up", "-d", "--wait", ...c.services);
      else if (kind === "stop") sc.docker(...c.base, o.bool("down", false) ? "down" : "stop", "-t", grace, ...c.services);
      else if (kind === "restart") sc.docker(...c.base, "restart", "-t", grace, ...c.services);
      else {
        sc.docker(
          ...c.base,
          "build",
          ...(o.bool("pull", true) ? ["--pull"] : []),
          ...(o.bool("noCache", false) ? ["--no-cache"] : []),
          ...c.services,
        );
        sc.docker(...c.base, "up", "-d", "--wait", ...c.services);
      }
      sc.docker(...c.base, "ps");
      return out(sc.toString(), fileFor(c.f, `compose-${kind}`), {}, MD);
    },
  });
}

// ------------------------------------------------------------------------------------------------- rolling
const rolling = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Rolling Deployment Docker",
  ov: [
    "Generates a script that updates N replicas of one container one at a time. Each replica gets its own loopback port; the next one is touched only after the previous is healthy, and the script stops and rolls that replica back on failure.",
    "បង្កើតស្គ្រីបដែលធ្វើបច្ចុប្បន្នភាព replica ចំនួន N នៃ container មួយម្តងមួយ។ replica នីមួយៗមានច្រក loopback ផ្ទាល់ខ្លួន៖ ស្គ្រីបប៉ះ replica បន្ទាប់តែក្រោយពីមុនធ្វើ healthy ហើយបញ្ឈប់ និង rollback replica នោះពេលបរាជ័យ។",
  ],
  use: [
    "Use it for a service behind a load balancer on plain Docker, without Swarm or Kubernetes.",
    "ប្រើវាសម្រាប់ service ដែលនៅពីក្រោយ load balancer លើ Docker ធម្មតា ដោយគ្មាន Swarm ឬ Kubernetes។",
  ],
  limit: lim(
    "A load balancer must send traffic to ports base+1..base+N and stop sending to a replica that is down; this script does not configure one. Capacity drops by one replica during each step.",
    "load balancer ត្រូវផ្ញើចរាចរណ៍ទៅច្រក base+1..base+N ហើយឈប់ផ្ញើទៅ replica ដែលធ្លាក់៖ ស្គ្រីបនេះមិនកំណត់រចនាសម្ព័ន្ធមួយទេ។ សមត្ថភាពធ្លាក់មួយ replica ក្នុងជំហាននីមួយៗ។",
    "generated",
  ),
  options: [
    ...runOptions.filter((x) => !["ports", "name", "image"].includes(x.name)),
    tx("name", "web", "Base container name; replicas are NAME-1, NAME-2, ...", "ឈ្មោះ container មូលដ្ឋាន៖ replica គឺ NAME-1, NAME-2, ..."),
    tx("image", "nginx:1.27-alpine", "New image with a version tag.", "image ថ្មីជាមួយ tag កំណែ។"),
    nu("replicas", 3, 2, 10, "Number of replicas.", "ចំនួន replica។"),
    nu(
      "basePort",
      8080,
      1024,
      65000,
      "First host port; replica i listens on 127.0.0.1:(base+i).",
      "ច្រក host ដំបូង៖ replica i ស្តាប់លើ 127.0.0.1:(base+i)។",
    ),
    nu("containerPort", 80, 1, 65535, "Port the application listens on in the container.", "ច្រកដែលកម្មវិធីស្តាប់ក្នុង container។"),
    shellOpt,
  ],
  samples: [{}, { name: "api", image: "ghcr.io/acme/api:2.0.0", replicas: 2, basePort: 9000, containerPort: 3000, shell: "powershell" }],
  related: ["docker-blue-green-deployment-generator", "docker-rollback-script-generator", "docker-zero-downtime-deployment-planner"],
  refs: ["run-reference", "resource-constraints"],
  run: (o) => {
    const base = readRunSpec(o);
    const n = o.int("replicas", 3, 2, 10);
    const bp = o.int("basePort", 8080, 1024, 65000);
    const cp = o.int("containerPort", 80, 1, 65535);
    const f = o.str("shell", "bash") as Flavor;
    const sc = new Script(f, `Rolling deployment of ${base.image} over ${n} replicas`);
    for (let i = 1; i <= n; i++) {
      sc.blank().comment(`Replica ${i} of ${n}`);
      deployRoutine(sc, { ...base, name: `${base.name}-${i}`, ports: [`127.0.0.1:${bp + i}:${cp}`] });
    }
    return out(sc.toString(), fileFor(f, `rolling-${base.name}`), { replicas: n }, MD);
  },
});

// ------------------------------------------------------------------------------------------------- blue-green
const blueGreen = tool({
  kh: "ឧបករណ៍បង្កើត Blue-Green Deployment Docker",
  ov: [
    "Generates a bash script that runs the new version as the idle colour (blue on port A, green on port B), waits until it is healthy, checks the URL, switches an nginx upstream file and reloads nginx. The old colour keeps running for instant rollback.",
    "បង្កើតស្គ្រីប bash ដែលដំណើរការកំណែថ្មីជាពណ៌ទំនេរ (blue លើច្រក A green លើច្រក B) រង់ចាំ healthy ពិនិត្យ URL ប្តូរឯកសារ upstream របស់ nginx ហើយ reload nginx។ ពណ៌ចាស់បន្តរត់សម្រាប់ rollback ភ្លាមៗ។",
  ],
  use: [
    "Use it for releases where you want a switch with no downtime and a one-command way back.",
    "ប្រើវាសម្រាប់ការចេញផ្សាយដែលអ្នកចង់ប្តូរដោយគ្មាន downtime និងមានវិធីត្រឡប់ក្រោយដោយពាក្យបញ្ជាមួយ។",
  ],
  limit: lim(
    "Needs nginx on the host that includes the generated upstream file and proxies to it. Database changes must be backward compatible because both versions can run at once. Linux and bash only.",
    "ត្រូវការ nginx លើ host ដែលរួមបញ្ចូលឯកសារ upstream ដែលបង្កើត ហើយ proxy ទៅវា។ ការផ្លាស់ប្តូរមូលដ្ឋានទិន្នន័យត្រូវត្រូវគ្នាក្រោយ ព្រោះកំណែទាំងពីរអាចរត់ក្នុងពេលតែមួយ។ Linux និង bash តែប៉ុណ្ណោះ។",
    "generated",
  ),
  options: [
    ...runOptions.filter((x) => !["ports", "timeout"].includes(x.name)),
    nu("bluePort", 8081, 1024, 65000, "Host port of blue.", "ច្រក host របស់ blue។"),
    nu("greenPort", 8082, 1024, 65000, "Host port of green.", "ច្រក host របស់ green។"),
    nu("containerPort", 80, 1, 65535, "Port the application listens on in the container.", "ច្រកដែលកម្មវិធីស្តាប់ក្នុង container។"),
    tx("healthPath", "/", "HTTP path that returns 2xx when the new colour is ready.", "ផ្លូវ HTTP ដែលត្រឡប់ 2xx ពេលពណ៌ថ្មីរួចរាល់។"),
    tx(
      "upstreamFile",
      "/etc/nginx/conf.d/app-upstream.conf",
      "Path of the nginx include file the script rewrites.",
      "ផ្លូវឯកសារ include របស់ nginx ដែលស្គ្រីបសរសេរឡើងវិញ។",
    ),
    nu("timeout", 60, 5, 600, "Seconds to wait for the new colour.", "វិនាទីដែលត្រូវរង់ចាំពណ៌ថ្មី។"),
  ],
  samples: [
    {},
    { name: "shop", image: "ghcr.io/acme/shop:3.1.0", bluePort: 9001, greenPort: 9002, containerPort: 3000, healthPath: "/healthz" },
  ],
  related: [
    "docker-canary-deployment-configuration-generator",
    "docker-rollback-script-generator",
    "docker-zero-downtime-deployment-planner",
  ],
  refs: ["run-reference", "networking"],
  run: (o) => {
    const s = readRunSpec(o);
    const bp = o.int("bluePort", 8081, 1024, 65000);
    const gp = o.int("greenPort", 8082, 1024, 65000);
    if (bp === gp) invalid("bluePort and greenPort must differ");
    const cp = o.int("containerPort", 80, 1, 65535);
    const hp = o.str("healthPath", "/")!;
    if (!/^\/[A-Za-z0-9._~/%-]*$/.test(hp)) invalid("healthPath");
    const up = path(o.str("upstreamFile", "/etc/nginx/conf.d/app-upstream.conf")!, "upstreamFile");
    const to = o.int("timeout", 60, 5, 600);
    const sc = new Script("bash", `Blue-green deployment of ${s.name}`);
    sc.set("UPSTREAM", up).set("IMAGE", s.image);
    sc.raw(`BLUE_PORT=${bp}`).raw(`GREEN_PORT=${gp}`);
    sc.comment("The colour that is live is stored in the upstream file; the other colour is the target.");
    sc.raw(
      `if grep -q "127.0.0.1:$GREEN_PORT" "$UPSTREAM" 2>/dev/null; then LIVE=green; NEW=blue; NEW_PORT=$BLUE_PORT; else LIVE=blue; NEW=green; NEW_PORT=$GREEN_PORT; fi`,
    );
    sc.raw('echo "live: $LIVE, deploying to: $NEW (port $NEW_PORT)"');
    sc.docker("pull", ref("IMAGE"));
    sc.blank().comment("Replace only the idle colour's old container (the live one is not touched).");
    sc.raw(`docker rm -f "${s.name}-$NEW" >/dev/null 2>&1 || true`);
    const spec = { ...s, ports: [] as string[] };
    const args = runArgs(spec, cat(s.name, "-", ref("NEW")), ref("IMAGE"));
    args.splice(args.indexOf("--restart"), 0, "-p", cat("127.0.0.1:", ref("NEW_PORT"), `:${cp}`));
    sc.docker(...args);
    sc.waitHealthy(cat(s.name, "-", ref("NEW")), to, () => sc.raw(`docker rm -f "${s.name}-$NEW" >/dev/null 2>&1 || true`));
    sc.raw(`curl -fsS -m 5 "http://127.0.0.1:$NEW_PORT${hp}" >/dev/null || { echo "URL check failed on the new colour" >&2; exit 1; }`);
    sc.blank().comment("Switch traffic: rewrite the upstream, test the nginx configuration and reload only if it is valid.");
    sc.raw('cp "$UPSTREAM" "$UPSTREAM.bak" 2>/dev/null || true');
    sc.raw(`printf 'upstream ${s.name}_backend {\\n  server 127.0.0.1:%s;\\n}\\n' "$NEW_PORT" > "$UPSTREAM"`);
    sc.raw(
      'if nginx -t; then nginx -s reload; else echo "nginx config invalid, restoring" >&2; cp "$UPSTREAM.bak" "$UPSTREAM"; exit 1; fi',
    );
    sc.echo(cat("Switched to ", ref("NEW"), `. The ${"old colour"} stays running: to roll back, restore the .bak file and reload nginx.`));
    return out(sc.toString(), `blue-green-${s.name}.sh`, {}, MD);
  },
});

// ------------------------------------------------------------------------------------------------- canary
const canary = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Canary Deployment Docker",
  ov: [
    "Generates an nginx configuration that sends a chosen percentage of requests to a canary container and the rest to stable, plus the docker run commands for both.",
    "បង្កើតការកំណត់ nginx ដែលផ្ញើភាគរយនៃសំណើដែលបានជ្រើសទៅ container canary ហើយនៅសល់ទៅ stable ព្រមទាំងពាក្យបញ្ជា docker run សម្រាប់ទាំងពីរ។",
  ],
  use: [
    "Use it to try a new version on a small share of traffic before a full rollout.",
    "ប្រើវាដើម្បីសាកល្បងកំណែថ្មីលើចរាចរណ៍មួយចំណែកតូចមុនការ rollout ពេញលេញ។",
  ],
  limit: lim(
    "split_clients splits by a hash, so the share is approximate and a given client address stays on the same side. It does not watch error rates: you decide when to promote or abort.",
    "split_clients បំបែកតាម hash ដូច្នេះចំណែកគឺប្រហាក់ប្រហែល ហើយអាសយដ្ឋានអតិថិជនមួយនៅខាងដដែល។ វាមិនមើលអត្រាកំហុសទេ៖ អ្នកសម្រេចពេល promote ឬបោះបង់។",
    "generated",
  ),
  options: [
    tx("name", "web", "Service name.", "ឈ្មោះ service។"),
    tx("stableImage", "nginx:1.26-alpine", "Stable image.", "image stable។"),
    tx("canaryImage", "nginx:1.27-alpine", "Canary image.", "image canary។"),
    nu("percent", 10, 1, 50, "Percentage of requests sent to the canary.", "ភាគរយនៃសំណើដែលផ្ញើទៅ canary។"),
    nu("stablePort", 8081, 1024, 65000, "Host port of stable.", "ច្រក host របស់ stable។"),
    nu("canaryPort", 8082, 1024, 65000, "Host port of canary.", "ច្រក host របស់ canary។"),
    nu("containerPort", 80, 1, 65535, "Application port in the containers.", "ច្រកកម្មវិធីក្នុង container។"),
    nu("listen", 80, 1, 65535, "Port nginx listens on.", "ច្រកដែល nginx ស្តាប់។"),
  ],
  samples: [
    {},
    { name: "api", percent: 25, stableImage: "acme/api:1.0.0", canaryImage: "acme/api:1.1.0", containerPort: 3000, listen: 8080 },
  ],
  related: [
    "docker-blue-green-deployment-generator",
    "docker-rolling-deployment-script-generator",
    "docker-zero-downtime-deployment-planner",
  ],
  refs: ["run-reference", "networking"],
  run: (o) => {
    const name = ident(o.str("name", "web")!, "name");
    const st = image(o.str("stableImage", "nginx:1.26-alpine")!);
    const ca = image(o.str("canaryImage", "nginx:1.27-alpine")!);
    const pc = o.int("percent", 10, 1, 50);
    const sp = o.int("stablePort", 8081, 1024, 65000);
    const cpo = o.int("canaryPort", 8082, 1024, 65000);
    if (sp === cpo) invalid("stablePort and canaryPort must differ");
    const cp = o.int("containerPort", 80, 1, 65535);
    const ls = o.int("listen", 80, 1, 65535);
    const text = `# nginx: ${pc}% of requests go to the canary, the rest to stable.
# Put the split_clients block in the http context and the server block in conf.d.
split_clients "\${remote_addr}${name}" $${name.replace(/[^A-Za-z0-9]/g, "_")}_pool {
    ${pc}%   ${name}_canary;
    *        ${name}_stable;
}

upstream ${name}_stable { server 127.0.0.1:${sp}; }
upstream ${name}_canary { server 127.0.0.1:${cpo}; }

server {
    listen ${ls};
    location / {
        proxy_pass http://$${name.replace(/[^A-Za-z0-9]/g, "_")}_pool;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        add_header X-Release $${name.replace(/[^A-Za-z0-9]/g, "_")}_pool always;
    }
}

# Containers (run once, then reload nginx after nginx -t):
#   docker run -d --name ${name}-stable --restart unless-stopped -p 127.0.0.1:${sp}:${cp} ${st}
#   docker run -d --name ${name}-canary --restart unless-stopped -p 127.0.0.1:${cpo}:${cp} ${ca}
# Promote: run the canary image as stable. Abort: docker stop ${name}-canary and set the canary share to 0.
`;
    return out(text, `canary-${name}.conf`, { percent: pc }, MD);
  },
});

// ------------------------------------------------------------------------------------------------- planner
const planner = tool({
  kh: "ឧបករណ៍រៀបចំផែនការ Zero-Downtime Deployment Docker",
  ov: [
    "Builds a zero-downtime deployment plan from your answers: strategy, health checks, database migrations, stateful data and sessions, with the risks that apply to your case.",
    "បង្កើតផែនការ deploy គ្មាន downtime ពីចម្លើយរបស់អ្នក៖ យុទ្ធសាស្ត្រ health check ការ migrate មូលដ្ឋានទិន្នន័យ ទិន្នន័យ stateful និង session ជាមួយហានិភ័យដែលអនុវត្តចំពោះករណីរបស់អ្នក។",
  ],
  use: [
    "Use it before a production release to choose between rolling, blue-green and canary.",
    "ប្រើវាមុនការចេញផ្សាយ production ដើម្បីជ្រើសរវាង rolling blue-green និង canary។",
  ],
  limit: lim(
    "The plan is advice from rules about common setups, not an analysis of your system. Downtime cannot be guaranteed by any tool.",
    "ផែនការគឺជាដំបូន្មានពីច្បាប់អំពីការរៀបចំទូទៅ មិនមែនការវិភាគប្រព័ន្ធរបស់អ្នកទេ។ គ្មានឧបករណ៍ណាអាចធានា downtime សូន្យបានទេ។",
  ),
  options: [
    nu("instances", 2, 1, 50, "Instances behind the load balancer.", "ចំនួន instance នៅពីក្រោយ load balancer។"),
    bo("healthcheck", true, "The image has a working health check.", "image មាន health check ដែលដំណើរការ។"),
    bo("migrations", false, "The release changes the database schema.", "ការចេញផ្សាយផ្លាស់ប្តូរ schema មូលដ្ឋានទិន្នន័យ។"),
    bo("stateful", false, "The container keeps data on a volume.", "container រក្សាទិន្នន័យលើ volume។"),
    bo("sessions", false, "Users have in-memory sessions.", "អ្នកប្រើមាន session ក្នុងអង្គចងចាំ។"),
    bo("loadBalancer", true, "A load balancer or reverse proxy is in front.", "មាន load balancer ឬ reverse proxy នៅខាងមុខ។"),
  ],
  samples: [{}, { instances: 1, healthcheck: false, migrations: true, stateful: true, sessions: true, loadBalancer: false }],
  related: [
    "docker-rolling-deployment-script-generator",
    "docker-blue-green-deployment-generator",
    "docker-canary-deployment-configuration-generator",
  ],
  refs: ["run-reference", "networking"],
  run: (o) => {
    const n = o.int("instances", 2, 1, 50);
    const hc = o.bool("healthcheck", true);
    const mig = o.bool("migrations", false);
    const st = o.bool("stateful", false);
    const se2 = o.bool("sessions", false);
    const lb = o.bool("loadBalancer", true);
    const L: string[] = [`# ${pick(["Zero-downtime deployment plan", "ផែនការ deploy គ្មាន downtime"])}`, ""];
    const strategy = !lb || n < 2 || st ? "blue-green" : "rolling";
    L.push(`## ${pick(["Recommended strategy", "យុទ្ធសាស្ត្រដែលណែនាំ"])}: ${n < 2 || !lb ? "blue-green with a proxy switch" : strategy}`, "");
    if (n < 2)
      L.push(
        pick([
          "- One instance cannot be updated in place without a gap: run the new version next to it (blue-green) and switch.",
          "- instance តែមួយមិនអាចធ្វើបច្ចុប្បន្នភាពនៅនឹងកន្លែងដោយគ្មានចន្លោះទេ៖ ដំណើរការកំណែថ្មីក្បែរវា (blue-green) ហើយប្តូរ។",
        ]),
      );
    else
      L.push(
        pick([
          "- Replace one instance at a time, keep capacity, wait for healthy before the next.",
          "- ជំនួស instance មួយម្តងៗ រក្សាសមត្ថភាព រង់ចាំ healthy មុនបន្ទាប់។",
        ]),
      );
    if (!lb)
      L.push(
        pick([
          "- Without a load balancer or reverse proxy there is no place to switch traffic: add one (nginx, Traefik, Caddy) first.",
          "- បើគ្មាន load balancer ឬ reverse proxy គ្មានកន្លែងប្តូរចរាចរណ៍ទេ៖ បន្ថែមមួយ (nginx, Traefik, Caddy) មុន។",
        ]),
      );
    L.push("", `## ${pick(["Checks", "ការត្រួតពិនិត្យ"])}`, "");
    L.push(
      hc
        ? pick(["- [x] Health check exists: make the deploy wait for healthy.", "- [x] មាន health check៖ ធ្វើឱ្យ deploy រង់ចាំ healthy។"])
        : pick([
            "- [ ] Add a HEALTHCHECK first: without it 'running' is the only signal and a broken app looks fine.",
            "- [ ] បន្ថែម HEALTHCHECK មុន៖ បើគ្មានវា 'running' គឺជាសញ្ញាតែមួយ ហើយកម្មវិធីខូចមើលទៅធម្មតា។",
          ]),
    );
    L.push(
      mig
        ? pick([
            "- [ ] Use expand/contract migrations: add columns first, deploy, remove old ones in a later release, so the old and new version both work during the switch.",
            "- [ ] ប្រើ migration expand/contract៖ បន្ថែម column មុន deploy លុបចាស់ក្នុងការចេញផ្សាយក្រោយ ដើម្បីកំណែចាស់ និងថ្មីដំណើរការទាំងពីរពេលប្តូរ។",
          ])
        : pick(["- [x] No schema change: old and new versions can run together.", "- [x] គ្មានការផ្លាស់ប្តូរ schema៖ កំណែចាស់ និងថ្មីអាចរត់ជាមួយគ្នា។"]),
    );
    if (st)
      L.push(
        pick([
          "- [ ] A volume cannot be written safely by two versions at once: stop the writer before starting the new one, or move state to a database service.",
          "- [ ] volume មិនអាចសរសេរដោយសុវត្ថិភាពដោយពីរកំណែក្នុងពេលតែមួយទេ៖ បញ្ឈប់អ្នកសរសេរមុនចាប់ផ្តើមកំណែថ្មី ឬផ្លាស់ទីស្ថានភាពទៅ service មូលដ្ឋានទិន្នន័យ។",
        ]),
      );
    if (se2)
      L.push(
        pick([
          "- [ ] In-memory sessions are lost when an instance stops: use a shared store (Redis) or signed cookies.",
          "- [ ] session ក្នុងអង្គចងចាំបាត់ពេល instance ឈប់៖ ប្រើកន្លែងផ្ទុករួម (Redis) ឬ cookie ដែលចុះហត្ថលេខា។",
        ]),
      );
    L.push(
      pick([
        "- [ ] Handle SIGTERM and set a stop timeout so in-flight requests finish.",
        "- [ ] ដោះស្រាយ SIGTERM និងកំណត់ stop timeout ដើម្បីសំណើដែលកំពុងដំណើរការបញ្ចប់។",
      ]),
      pick([
        "- [ ] Keep the previous version available for rollback until the new one is proven.",
        "- [ ] រក្សាកំណែមុនសម្រាប់ rollback រហូតទាល់តែកំណែថ្មីបានបង្ហាញ។",
      ]),
    );
    return out(L.join("\n"), "zero-downtime-plan.md", { strategy }, "text/markdown");
  },
});

// ------------------------------------------------------------------------------------------------- rollback
const rollback = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Rollback Docker",
  ov: [
    "Generates a rollback script: the failing container is stopped and renamed for inspection (not removed), then the previous backup container is restored, or the previous image you give is started.",
    "បង្កើតស្គ្រីប rollback៖ container ដែលបរាជ័យត្រូវបានបញ្ឈប់ និងប្តូរឈ្មោះសម្រាប់ត្រួតពិនិត្យ (មិនលុប) បន្ទាប់មក container backup មុនត្រូវបានស្តារ ឬ image មុនដែលអ្នកផ្តល់ត្រូវបានចាប់ផ្តើម។",
  ],
  use: ["Use it as the 'undo' next to a deployment script.", "ប្រើវាជា 'undo' ក្បែរស្គ្រីប deploy។"],
  limit: lim(
    "It cannot undo database or volume changes made by the failed version. The failed container is kept as NAME-failed so you can read its logs; remove it yourself when finished.",
    "វាមិនអាចលុបចោលការផ្លាស់ប្តូរមូលដ្ឋានទិន្នន័យ ឬ volume ដែលបានធ្វើដោយកំណែដែលបរាជ័យទេ។ container ដែលបរាជ័យត្រូវបានរក្សាជា NAME-failed ដើម្បីអ្នកអាចអាន log របស់វា៖ លុបវាខ្លួនឯងពេលរួចរាល់។",
    "generated",
  ),
  options: [...runOptions, shellOpt],
  samples: [{}, { name: "api", image: "ghcr.io/acme/api:1.3.9", ports: "127.0.0.1:3000:3000", shell: "powershell" }],
  related: ["docker-deployment-script-generator", "docker-ci-cd-rollback-pipeline-generator", "docker-swarm-service-rollback-generator"],
  refs: ["run-reference", "cli-reference"],
  run: (o) => {
    const s = readRunSpec(o);
    const f = o.str("shell", "bash") as Flavor;
    const sc = new Script(f, `Roll back ${s.name}`);
    const NAME = ref("NAME");
    const PREV = cat(s.name, "-previous");
    sc.set("NAME", s.name);
    sc.docker("stop", "-t", String(s.stopTimeout), NAME);
    sc.docker("rename", NAME, cat(s.name, "-failed"));
    sc.branch(
      "docker",
      ["container", "inspect", PREV],
      () => {
        sc.comment("The previous container from the last deploy exists: bring it back.");
        sc.docker("rename", PREV, NAME);
        sc.docker("start", NAME);
      },
      () => {
        sc.comment(`No NAME-previous container: start the image you asked for (${s.image}).`);
        sc.docker(...runArgs(s, NAME));
      },
    );
    sc.waitHealthy(NAME, s.timeout);
    sc.echo(`Rolled back. The failed container is kept as ${s.name}-failed for inspection.`);
    return out(sc.toString(), fileFor(f, `rollback-${s.name}`), {}, MD);
  },
});

export const deploymentTools: Record<string, DockerTool> = {
  "docker-deployment-script-generator": single,
  "docker-compose-deployment-script-generator": composeDeploy,
  "docker-production-deployment-generator": envTool("production", ["docker-uat-deployment-generator"], {
    name: "shop",
    image: "ghcr.io/acme/shop:2.4.1",
    ports: "443:8443",
    volumes: "shopdata:/var/lib/shop",
    healthcheck: "curl -fsS http://localhost:8443/health || exit 1",
  }),
  "docker-development-deployment-generator": envTool("development", ["docker-testing-deployment-generator"], {
    name: "web",
    image: "node:22-alpine",
    ports: "3000:3000",
    volumes: "./src:/app/src",
  }),
  "docker-uat-deployment-generator": envTool("uat", ["docker-production-deployment-generator"], {
    name: "web",
    image: "acme/web:1.9.0-rc1",
    ports: "8080:80",
  }),
  "docker-testing-deployment-generator": envTool("testing", ["docker-development-deployment-generator"], {
    name: "api",
    image: "acme/api:ci-123",
    ports: "3000:3000",
    healthcheck: "wget -qO- http://localhost:3000/ || exit 1",
  }),
  "docker-startup-script-generator": lifecycle("start"),
  "docker-shutdown-script-generator": lifecycle("stop"),
  "docker-restart-script-generator": lifecycle("restart"),
  "docker-rebuild-script-generator": lifecycle("rebuild"),
  "docker-rolling-deployment-script-generator": rolling,
  "docker-blue-green-deployment-generator": blueGreen,
  "docker-canary-deployment-configuration-generator": canary,
  "docker-zero-downtime-deployment-planner": planner,
  "docker-rollback-script-generator": rollback,
  ...deploymentMore,
};
