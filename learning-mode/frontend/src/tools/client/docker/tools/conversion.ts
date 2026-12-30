/* Docker Tools: conversions between docker run, Compose, scripts, Podman, Kubernetes, Helm, Swarm, Ansible, CI/CD and systemd. Nothing is executed; every result lists what could not be converted. */
import { parseCompose, servicesOf, stringifyCompose } from "../core/compose";
import {
  composeToHelm,
  composeToK8s,
  composeToPodman,
  composeToScript,
  composeToSwarm,
  commandsToPipeline,
  joinWithCwd,
  normalizeCwd,
  runToAnsible,
  runToPodman,
  runToSystemd,
  runsToScript,
  translatePaths,
  yamlDocs,
  type Ci,
  type PathStyle,
} from "../core/convert";
import { fail } from "../core/errors";
import { requireText, tokenize, type Shell } from "../core/docker-common";
import { runFromWords, runsToCompose, runWords, serviceToRun, splitCommands } from "../core/dockerrun";
import { parseDockerWords } from "../core/cli-flags";
import { bo, limit, mk, nu, O, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { stringifyYaml } from "../../yaml/core";

const SHELL = ["bash", "powershell", "cmd"] as const;
const CONV = limit(
  "The conversion is rule based: options without an equivalent in the target are listed in the notes, not guessed. Nothing is run or validated against a cluster, daemon or registry: check the result with the target tool (docker compose config, kubectl apply --dry-run=client, helm lint, podman).",
  "ការបម្លែងផ្អែកលើច្បាប់៖ ជម្រើសដែលគ្មានសមមូលក្នុងគោលដៅត្រូវបានរាយក្នុងកំណត់ចំណាំ មិនត្រូវបានទាយទេ។ គ្មានអ្វីត្រូវបានដំណើរការ ឬផ្ទៀងផ្ទាត់នឹង cluster daemon ឬ registry ទេ៖ សូមពិនិត្យលទ្ធផលជាមួយឧបករណ៍គោលដៅ (docker compose config kubectl apply --dry-run=client helm lint podman)។",
  ["static", "secrets"],
);
const notesBlock = (notes: readonly string[], c = "#"): string =>
  notes.length ? `\n${notes.map((n) => `${c} note: ${n}`).join("\n")}\n` : "";
const runs = (t: string, shell: Shell) => {
  const specs = splitCommands(requireText(t, "docker run command"), shell)
    .filter((w) => /^(docker|podman|sudo)$/.test(w[0] ?? "") || w.includes("docker"))
    .map((w) => runFromWords(w));
  if (specs.length === 0) fail("badInput", { message: "no docker run command found" });
  if (specs.length > 200) fail("badInput", { message: "too many docker run commands: convert at most 200 at a time" });
  for (const s of specs) {
    if (s.image === "") fail("badInput", { message: "a docker run command has no image" });
  }
  return specs;
};
const compose = (t: string) => {
  const c = parseCompose(requireText(t, "Compose file"));
  if (Object.keys(servicesOf(c)).length === 0) fail("badInput", { message: "the Compose file has no services" });
  return c;
};
const RUN_S = "docker run -d --name web -p 8080:80 -v data:/usr/share/nginx/html --restart unless-stopped -e MODE=prod nginx:1.27-alpine";
const COMPOSE_S =
  "services:\n  web:\n    image: nginx:1.27-alpine\n    ports: ['8080:80']\n    volumes: ['data:/usr/share/nginx/html']\n    depends_on: [api]\n    restart: unless-stopped\n  api:\n    image: ghcr.io/example/api:1.0\n    environment:\n      LOG_LEVEL: info\n      API_TOKEN: change-me\n    healthcheck:\n      test: ['CMD-SHELL', 'wget -q --spider http://127.0.0.1:3000/health']\n      interval: 30s\nvolumes:\n  data:\n";
const COMPOSE_S2 =
  "name: shop\nservices:\n  db:\n    image: postgres:17\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASSWORD:?set it}\n    volumes: ['pgdata:/var/lib/postgresql/data']\n  app:\n    build: ./app\n    ports: ['3000:3000']\n    depends_on:\n      db: {condition: service_healthy}\nvolumes:\n  pgdata:\n";
const REFS = ["run-reference", "compose-spec"];
const shellOpt = O.shell;

export const conversionTools: Record<string, DockerTool> = {
  "docker-run-to-docker-compose": mk({
    kh: "កម្មវិធីបម្លែង Docker Run ទៅ Docker Compose",
    ov: [
      "Converts one or several docker run commands into a Compose file: ports, environment, volumes (named volumes are declared), networks (declared external), restart policy, limits and healthchecks.",
      "បម្លែងពាក្យបញ្ជា docker run មួយ ឬច្រើនទៅជាឯកសារ Compose៖ ច្រក បរិស្ថាន volume (volume មានឈ្មោះត្រូវបានប្រកាស) បណ្តាញ (ប្រកាសជាខាងក្រៅ) គោលនយោបាយចាប់ផ្តើមឡើងវិញ ដែនកំណត់ និង healthcheck។",
    ],
    use: [
      "Use it to move a long run line into version-controlled configuration.",
      "ប្រើដើម្បីផ្លាស់ទីបន្ទាត់ run វែងទៅក្នុងការកំណត់រចនាសម្ព័ន្ធដែលគ្រប់គ្រងកំណែ។",
    ],
    lim: CONV,
    sensitive: true,
    opts: [shellOpt],
    s: [
      { input: RUN_S },
      {
        input:
          "docker run -d --name api --network backend -p 127.0.0.1:3000:3000 -e DB_PASSWORD=hunter2 --memory 512m ghcr.io/example/api:1.0\ndocker run -d --name cache redis:7",
      },
    ],
    rel: ["docker-compose-to-docker-run", "docker-run-command-generator", "docker-compose-validator"],
    refs: REFS,
    run: (o, t) => {
      const specs = runs(t, o.choice("shell", SHELL, "bash"));
      for (const s of specs)
        s.env = s.env.map((e) =>
          /^[^=]*(PASS|SECRET|TOKEN|KEY)[^=]*=./i.test(e) ? `${e.split("=")[0]}=\${${e.split("=")[0]}:?set ${e.split("=")[0]} in .env}` : e,
        );
      const r = runsToCompose(specs);
      return out(stringifyCompose(r.compose) + notesBlock(r.notes), "compose.yaml", { services: specs.length });
    },
  }),
  "docker-compose-to-docker-run": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose ទៅ Docker Run",
    ov: [
      "Converts every Compose service into a docker run command (in dependency order), with names, ports, volumes, environment, restart, limits and healthchecks, for bash, PowerShell or cmd.",
      "បម្លែងសេវា Compose នីមួយៗទៅជាពាក្យបញ្ជា docker run (តាមលំដាប់ dependency) ជាមួយឈ្មោះ ច្រក volume បរិស្ថាន ចាប់ផ្តើមឡើងវិញ ដែនកំណត់ និង healthcheck សម្រាប់ bash PowerShell ឬ cmd។",
    ],
    use: [
      "Use it to run a service without Compose or to understand what a Compose service really does.",
      "ប្រើដើម្បីរត់សេវាដោយគ្មាន Compose ឬយល់ថាសេវា Compose ធ្វើអ្វីពិតប្រាកដ។",
    ],
    lim: CONV,
    sensitive: true,
    opts: [shellOpt, O.multiline, O.project],
    s: [
      { input: COMPOSE_S, project: "demo" },
      { input: COMPOSE_S2, project: "shop", shell: "powershell" },
    ],
    rel: ["docker-run-to-docker-compose", "docker-compose-to-shell-script", "docker-command-formatter"],
    refs: REFS,
    run: (o, t) => {
      const shell = o.choice("shell", SHELL, "bash");
      const c = compose(t);
      const lines: string[] = [];
      const notes: string[] = [];
      for (const [n, svc] of Object.entries(servicesOf(c))) {
        const r = serviceToRun(n, svc, (o.str("project", "demo") ?? "demo").trim());
        notes.push(...r.warnings);
        lines.push(joinWithCwd(runWords(r, "run"), shell, o.bool("multiline", true)));
      }
      return out(lines.join("\n\n") + notesBlock(notes, shell === "cmd" ? "REM" : "#"), "docker-run.txt");
    },
  }),
  "docker-run-to-shell-script": mk({
    kh: "កម្មវិធីបម្លែង Docker Run ទៅស្គ្រីប Shell",
    ov: [
      "Wraps docker run commands in a safe script: it creates the networks and volumes first, skips containers that already exist (it never removes anything) and is written for bash, PowerShell or cmd.",
      "ខ្ចប់ពាក្យបញ្ជា docker run ក្នុងស្គ្រីបសុវត្ថិភាព៖ បង្កើតបណ្តាញ និង volume មុន រំលង container ដែលមានរួចហើយ (មិនលុបអ្វីទេ) ហើយសរសេរសម្រាប់ bash PowerShell ឬ cmd។",
    ],
    use: ["Use it for repeatable setup scripts on servers without Compose.", "ប្រើសម្រាប់ស្គ្រីបដំឡើងដែលអាចធ្វើឡើងវិញលើម៉ាស៊ីនបម្រើដែលគ្មាន Compose។"],
    lim: CONV,
    sensitive: true,
    opts: [shellOpt, O.multiline],
    s: [
      { input: RUN_S },
      { input: "docker run -d --name db --network backend -v pgdata:/var/lib/postgresql/data postgres:17", shell: "powershell" },
    ],
    rel: ["docker-compose-to-shell-script", "docker-run-to-docker-compose", "docker-command-to-systemd-service"],
    refs: REFS,
    run: (o, t) => {
      const shell = o.choice("shell", SHELL, "bash");
      const r = runsToScript(runs(t, shell), shell, o.bool("multiline", true));
      return out(r.text, shell === "bash" ? "setup.sh" : shell === "powershell" ? "setup.ps1" : "setup.cmd");
    },
  }),
  "docker-compose-to-shell-script": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose ទៅស្គ្រីប Shell",
    ov: [
      "Turns a Compose file into a script of docker network, volume, build and run commands in dependency order, waiting for dependencies that need service_healthy. Existing containers are skipped, never removed.",
      "បម្លែងឯកសារ Compose ទៅជាស្គ្រីបនៃពាក្យបញ្ជា docker network volume build និង run តាមលំដាប់ dependency ដោយរង់ចាំ dependency ដែលត្រូវការ service_healthy។ container ដែលមានរួចហើយត្រូវបានរំលង មិនលុបទេ។",
    ],
    use: ["Use it when Compose is not installed on the target machine.", "ប្រើពេល Compose មិនត្រូវបានដំឡើងលើម៉ាស៊ីនគោលដៅ។"],
    lim: limit(
      "The script approximates docker compose up; Compose features without a docker run flag (profiles, extends, secrets, configs, develop) are not converted.",
      "ស្គ្រីបប្រហែល docker compose up៖ លក្ខណៈ Compose ដែលគ្មានទង់ docker run (profiles extends secrets configs develop) មិនត្រូវបានបម្លែងទេ។",
      ["static", "secrets"],
    ),
    sensitive: true,
    opts: [shellOpt, O.multiline, O.project],
    s: [
      { input: COMPOSE_S, project: "demo" },
      { input: COMPOSE_S2, project: "shop", shell: "powershell" },
    ],
    rel: ["docker-run-to-shell-script", "docker-compose-to-docker-run", "docker-compose-command-generator"],
    refs: REFS,
    run: (o, t) => {
      const shell = o.choice("shell", SHELL, "bash");
      const r = composeToScript(compose(t), (o.str("project", "demo") ?? "demo").trim(), shell, o.bool("multiline", true));
      return out(
        r.text + notesBlock(r.notes, shell === "cmd" ? "REM" : "#"),
        shell === "bash" ? "up.sh" : shell === "powershell" ? "up.ps1" : "up.cmd",
      );
    },
  }),
  "docker-run-to-podman-run": mk({
    kh: "កម្មវិធីបម្លែង Docker Run ទៅ Podman Run",
    ov: [
      "Rewrites docker run as podman run: fully qualified image names, the Podman socket instead of docker.sock, host.containers.internal, an optional SELinux Z label on bind mounts, and notes about rootless limits.",
      "សរសេរ docker run ឡើងវិញជា podman run៖ ឈ្មោះរូបភាពពេញលេញ socket របស់ Podman ជំនួស docker.sock host.containers.internal ស្លាក SELinux Z ជាជម្រើសលើ bind mount និងកំណត់ចំណាំអំពីដែនកំណត់ rootless។",
    ],
    use: ["Use it when moving a workload from Docker to rootless Podman.", "ប្រើពេលផ្លាស់ទីបន្ទុកការងារពី Docker ទៅ Podman rootless។"],
    lim: CONV,
    sensitive: true,
    opts: [
      shellOpt,
      O.multiline,
      bo(
        "selinux",
        false,
        "Add the Z label to bind mounts (relabels host folders for SELinux).",
        "បន្ថែមស្លាក Z ទៅ bind mount (ដាក់ស្លាកថតម៉ាស៊ីនឡើងវិញសម្រាប់ SELinux)។",
      ),
    ],
    s: [
      { input: RUN_S },
      { input: "docker run -d -p 80:80 -v ./site:/usr/share/nginx/html --add-host host.docker.internal:host-gateway nginx", selinux: true },
    ],
    rel: ["docker-compose-to-podman-compose", "docker-run-command-generator", "docker-command-to-systemd-service"],
    refs: ["podman", ...REFS],
    run: (o, t) => {
      const shell = o.choice("shell", SHELL, "bash");
      const blocks = runs(t, shell).map((s) => {
        const r = runToPodman(s, o.bool("selinux", false));
        return joinWithCwd(r.words, shell, o.bool("multiline", true)) + notesBlock(r.notes, shell === "cmd" ? "REM" : "#");
      });
      return out(blocks.join("\n"), "podman-run.txt");
    },
  }),
  "docker-compose-to-podman-compose": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose ទៅ Podman Compose",
    ov: [
      "Adapts a Compose file for podman-compose or podman compose: qualified image names, the Podman socket, host.containers.internal, optional SELinux labels, and warnings for depends_on conditions, deploy limits and privileged ports.",
      "សម្រួលឯកសារ Compose សម្រាប់ podman-compose ឬ podman compose៖ ឈ្មោះរូបភាពពេញលេញ socket របស់ Podman host.containers.internal ស្លាក SELinux ជាជម្រើស និងការព្រមានសម្រាប់លក្ខខណ្ឌ depends_on ដែនកំណត់ deploy និងច្រកឯកសិទ្ធិ។",
    ],
    use: ["Use it when running a Compose project on Podman.", "ប្រើពេលរត់គម្រោង Compose លើ Podman។"],
    lim: CONV,
    sensitive: true,
    opts: [bo("selinux", false, "Add the Z label to bind mounts.", "បន្ថែមស្លាក Z ទៅ bind mount។")],
    s: [{ input: COMPOSE_S }, { input: COMPOSE_S2, selinux: true }],
    rel: ["docker-run-to-podman-run", "docker-compose-converter", "docker-compose-to-docker-swarm-stack"],
    refs: ["podman", ...REFS],
    run: (o, t) => {
      const r = composeToPodman(compose(t), o.bool("selinux", false));
      return out(stringifyCompose(r.compose) + notesBlock(r.notes), "compose.yaml");
    },
  }),
  "docker-run-to-kubernetes-manifest": mk({
    kh: "កម្មវិធីបម្លែង Docker Run ទៅ Kubernetes Manifest",
    ov: [
      "Converts docker run commands into Kubernetes Deployment, Service and PersistentVolumeClaim manifests: ports, environment (secret-looking names reference a Secret, no value is written), limits, security context and healthcheck probes.",
      "បម្លែងពាក្យបញ្ជា docker run ទៅជា manifest Deployment Service និង PersistentVolumeClaim របស់ Kubernetes៖ ច្រក បរិស្ថាន (ឈ្មោះដែលមើលទៅដូចសម្ងាត់យោង Secret គ្មានតម្លៃត្រូវបានសរសេរ) ដែនកំណត់ security context និង probe healthcheck។",
    ],
    use: ["Use it as a first draft when moving a container to a cluster.", "ប្រើជាសេចក្តីព្រាងដំបូងពេលផ្លាស់ទី container ទៅ cluster។"],
    lim: CONV,
    sensitive: true,
    opts: [
      shellOpt,
      tx("namespace", "", "Namespace (empty: none).", "namespace (ទទេ៖ គ្មាន)។"),
      nu("replicas", 1, 1, 100, "Replicas.", "ចំនួនច្បាប់ចម្លង។"),
      se("serviceType", ["ClusterIP", "NodePort", "LoadBalancer"], "ClusterIP", "Service type.", "ប្រភេទ Service។"),
    ],
    s: [
      { input: RUN_S },
      {
        input: "docker run -d --name api -p 3000:3000 -e DB_PASSWORD=x --memory 512m --cpus 1 ghcr.io/example/api:1.0",
        namespace: "prod",
        replicas: 2,
        serviceType: "LoadBalancer",
      },
    ],
    rel: ["docker-compose-to-kubernetes-manifest", "docker-compose-to-helm-chart", "docker-run-to-docker-compose"],
    refs: ["kubernetes", ...REFS],
    run: (o, t) => {
      const c = runsToCompose(runs(t, o.choice("shell", SHELL, "bash"))).compose;
      const r = composeToK8s(c, {
        namespace: (o.str("namespace", "") ?? "").trim(),
        replicas: o.int("replicas", 1, 1, 100),
        serviceType: o.choice("serviceType", ["ClusterIP", "NodePort", "LoadBalancer"] as const, "ClusterIP"),
        storage: "1Gi",
      });
      return out(yamlDocs(r.docs) + notesBlock(r.notes), "manifests.yaml", { documents: r.docs.length });
    },
  }),
  "docker-compose-to-kubernetes-manifest": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose ទៅ Kubernetes Manifest",
    ov: [
      "Converts a Compose file into Kubernetes manifests: one Deployment and Service per service, PersistentVolumeClaims for named volumes, probes from healthchecks, resource limits, and Secret references instead of values.",
      "បម្លែងឯកសារ Compose ទៅជា manifest Kubernetes៖ Deployment និង Service មួយក្នុងមួយសេវា PersistentVolumeClaim សម្រាប់ volume មានឈ្មោះ probe ពី healthcheck ដែនកំណត់ធនធាន និងការយោង Secret ជំនួសតម្លៃ។",
    ],
    use: ["Use it to start a Kubernetes migration; review every note.", "ប្រើដើម្បីចាប់ផ្តើមការផ្លាស់ប្តូរទៅ Kubernetes សូមពិនិត្យគ្រប់កំណត់ចំណាំ។"],
    lim: CONV,
    sensitive: true,
    opts: [
      tx("namespace", "", "Namespace (empty: none).", "namespace (ទទេ៖ គ្មាន)។"),
      nu("replicas", 1, 1, 100, "Replicas.", "ចំនួនច្បាប់ចម្លង។"),
      se("serviceType", ["ClusterIP", "NodePort", "LoadBalancer"], "ClusterIP", "Service type.", "ប្រភេទ Service។"),
      tx("storage", "1Gi", "Size of each PersistentVolumeClaim.", "ទំហំនៃ PersistentVolumeClaim នីមួយៗ។"),
    ],
    s: [{ input: COMPOSE_S }, { input: COMPOSE_S2, namespace: "shop", replicas: 2, serviceType: "NodePort", storage: "5Gi" }],
    rel: ["docker-compose-to-helm-chart", "docker-run-to-kubernetes-manifest", "docker-compose-converter"],
    refs: ["kubernetes", "compose-spec"],
    run: (o, t) => {
      const r = composeToK8s(compose(t), {
        namespace: (o.str("namespace", "") ?? "").trim(),
        replicas: o.int("replicas", 1, 1, 100),
        serviceType: o.choice("serviceType", ["ClusterIP", "NodePort", "LoadBalancer"] as const, "ClusterIP"),
        storage: (o.str("storage", "1Gi") ?? "1Gi").trim(),
      });
      return out(yamlDocs(r.docs) + notesBlock(r.notes), "manifests.yaml", { documents: r.docs.length });
    },
  }),
  "docker-compose-to-helm-chart": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose ទៅ Helm Chart",
    ov: [
      "Generates a small generic Helm chart from a Compose file: Chart.yaml, values.yaml with one entry per service (image, replicas, ports, plain environment, resources) and templates that loop over the services to render Deployments and Services.",
      "បង្កើត Helm chart ទូទៅតូចមួយពីឯកសារ Compose៖ Chart.yaml values.yaml ជាមួយធាតុមួយក្នុងមួយសេវា (រូបភាព ច្បាប់ចម្លង ច្រក បរិស្ថានធម្មតា ធនធាន) និង template ដែលវិលលើសេវាដើម្បីបង្កើត Deployment និង Service។",
    ],
    use: [
      "Use it as a starting chart; add Secrets, volumes and probes as the notes say.",
      "ប្រើជា chart ចាប់ផ្តើម បន្ថែម Secrets volume និង probe តាមកំណត់ចំណាំ។",
    ],
    lim: limit(
      "The templates were not rendered here: run helm lint and helm template before installing. Secrets, volumes and probes are listed in the notes and are not templated.",
      "template មិនត្រូវបាន render ទីនេះទេ៖ ដំណើរការ helm lint និង helm template មុនដំឡើង។ Secrets volume និង probe ត្រូវបានរាយក្នុងកំណត់ចំណាំ ហើយមិនត្រូវបាន template ទេ។",
      ["static", "secrets"],
    ),
    sensitive: true,
    opts: [
      tx("chartName", "myapp", "Chart name (lower-case).", "ឈ្មោះ chart (អក្សរតូច)។"),
      tx("chartVersion", "0.1.0", "Chart version (SemVer).", "កំណែ chart (SemVer)។"),
    ],
    s: [
      { input: COMPOSE_S, chartName: "demo", chartVersion: "0.1.0" },
      { input: COMPOSE_S2, chartName: "shop", chartVersion: "1.2.0" },
    ],
    rel: ["docker-compose-to-kubernetes-manifest", "docker-run-to-kubernetes-manifest", "docker-compose-to-docker-swarm-stack"],
    refs: ["helm", "kubernetes"],
    run: (o, t) => {
      const name = (o.str("chartName", "myapp") ?? "").trim();
      const ver = (o.str("chartVersion", "0.1.0") ?? "").trim();
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) fail("badInput", { message: "chart names use lower-case letters, digits and -" });
      if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(ver)) fail("badInput", { message: "the chart version must be SemVer (1.2.3)" });
      const r = composeToHelm(compose(t), { name, version: ver });
      const body = Object.entries(r.files)
        .map(([f, x]) => `# ===== file: ${name}/${f} =====\n${x}`)
        .join("\n");
      return out(body + notesBlock(r.notes), `${name}-chart.txt`, { files: Object.keys(r.files).length });
    },
  }),
  "docker-compose-to-docker-swarm-stack": mk({
    kh: "កម្មវិធីបម្លែង Docker Compose ទៅ Docker Swarm Stack",
    ov: [
      "Prepares a Compose file for docker stack deploy: removes keys Swarm ignores (build, container_name, depends_on...), turns restart and limits into deploy settings, adds replicas and a rolling update policy.",
      "រៀបចំឯកសារ Compose សម្រាប់ docker stack deploy៖ លុបគ្រាប់ចុចដែល Swarm មិនអើពើ (build container_name depends_on...) បម្លែង restart និងដែនកំណត់ទៅជាការកំណត់ deploy បន្ថែមច្បាប់ចម្លង និងគោលនយោបាយធ្វើបច្ចុប្បន្នភាពរំកិល។",
    ],
    use: ["Use it to move a single-host Compose project onto a Swarm.", "ប្រើដើម្បីផ្លាស់ទីគម្រោង Compose ម៉ាស៊ីនតែមួយទៅ Swarm។"],
    lim: CONV,
    sensitive: true,
    opts: [],
    s: [{ input: COMPOSE_S }, { input: COMPOSE_S2 }],
    rel: ["docker-compose-to-kubernetes-manifest", "docker-compose-to-podman-compose", "docker-compose-validator"],
    refs: ["swarm", "compose-spec"],
    run: (_o, t) => {
      const r = composeToSwarm(compose(t));
      return out(stringifyCompose(r.compose) + notesBlock(r.notes), "stack.yaml");
    },
  }),
};

const cmdConv = (target: Shell, tools: string): DockerTool =>
  mk({
    kh:
      target === "powershell"
        ? "កម្មវិធីបម្លែងពាក្យបញ្ជា Docker ទៅ PowerShell"
        : target === "bash"
          ? "កម្មវិធីបម្លែងពាក្យបញ្ជា Docker ទៅ Bash"
          : "កម្មវិធីបម្លែងពាក្យបញ្ជា Docker ទៅ Windows CMD",
    ov: [
      `Rewrites a docker command for ${tools}: quoting, the line continuation character, the current-folder variable and, if you ask, Windows, Git Bash or WSL spellings of host paths in -v. The command itself is not changed.`,
      `សរសេរពាក្យបញ្ជា docker ឡើងវិញសម្រាប់ ${tools}៖ សញ្ញាសម្រង់ តួអក្សរបន្តបន្ទាត់ អថេរថតបច្ចុប្បន្ន និងបើអ្នកស្នើ ទម្រង់ Windows Git Bash ឬ WSL នៃផ្លូវម៉ាស៊ីនក្នុង -v។ ពាក្យបញ្ជាខ្លួនឯងមិនត្រូវបានផ្លាស់ប្តូរទេ។`,
    ],
    use: [
      "Use it when a command from a Linux blog must run on Windows, or the other way round.",
      "ប្រើពេលពាក្យបញ្ជាពី blog Linux ត្រូវដំណើរការលើ Windows ឬផ្ទុយមកវិញ។",
    ],
    lim: limit(
      "Only quoting and the current-folder variable are translated; environment variable syntax inside the container command and shell features such as pipes are not.",
      "មានតែសញ្ញាសម្រង់ និងអថេរថតបច្ចុប្បន្នប៉ុណ្ណោះត្រូវបានបកប្រែ៖ វាក្យសម្ព័ន្ធអថេរបរិស្ថានក្នុងពាក្យបញ្ជា container និងលក្ខណៈសែលដូចជា pipe មិនត្រូវបានបកប្រែទេ។",
      ["static", "secrets"],
    ),
    sensitive: true,
    opts: [
      se(
        "from",
        ["bash", "powershell", "cmd"],
        target === "bash" ? "powershell" : "bash",
        "Shell the command was written for.",
        "សែលដែលពាក្យបញ្ជាត្រូវបានសរសេរសម្រាប់។",
      ),
      O.multiline,
      se(
        "paths",
        ["keep", "msys", "wsl", "windows"],
        "keep",
        "Host path spelling in -v: keep, Git Bash (/c/Users), WSL (/mnt/c/Users) or Windows (C:/Users).",
        "ទម្រង់ផ្លូវម៉ាស៊ីនក្នុង -v៖ keep Git Bash (/c/Users) WSL (/mnt/c/Users) ឬ Windows (C:/Users)។",
      ),
    ],
    s:
      target === "bash"
        ? [
            { input: "docker run --rm -it -v ${PWD}:/app -w /app node:22 npm test", from: "powershell", paths: "keep" },
            { input: "docker run -v C:\\Users\\me\\data:/data alpine ls /data", from: "cmd", paths: "msys" },
          ]
        : target === "powershell"
          ? [
              { input: 'docker run --rm -it -v "$(pwd)":/app -w /app node:22 npm test', from: "bash", paths: "keep" },
              { input: "docker run -e 'A=b c' -v /c/work:/work alpine sh -c 'echo $A'", from: "bash", paths: "windows" },
            ]
          : [
              { input: 'docker run --rm -v "$(pwd)":/app node:22 npm test', from: "bash", paths: "keep" },
              { input: "docker ps --format '{{.Names}}'", from: "bash", paths: "keep" },
            ],
    rel: ["docker-command-formatter", "docker-command-to-bash", "docker-command-to-powershell", "docker-command-to-windows-cmd"].filter(
      (x) => x !== `docker-command-to-${target === "cmd" ? "windows-cmd" : target}`,
    ),
    refs: ["cli-reference", "desktop-windows"],
    run: (o, t) => {
      const from = o.choice("from", SHELL, "bash");
      const words = tokenize(requireText(t, "docker command"), from)
        .filter((w) => w !== "\n")
        .map(normalizeCwd);
      if (words.some((w) => ["|", "&&", "||", ";"].includes(w)))
        fail("badInput", { message: "enter a single docker command (no pipe, && or ;)" });
      parseDockerWords(words);
      return out(
        joinWithCwd(
          translatePaths(words, o.choice("paths", ["keep", "msys", "wsl", "windows"] as const, "keep") as PathStyle),
          target,
          o.bool("multiline", true),
        ),
        "docker-command.txt",
      );
    },
  });
conversionTools["docker-command-to-powershell"] = cmdConv("powershell", "PowerShell");
conversionTools["docker-command-to-bash"] = cmdConv("bash", "bash (Linux, macOS, WSL, Git Bash)");
conversionTools["docker-command-to-windows-cmd"] = cmdConv("cmd", "the Windows command prompt (cmd.exe)");

conversionTools["docker-command-to-ansible-task"] = mk({
  kh: "កម្មវិធីបម្លែងពាក្យបញ្ជា Docker ទៅ Ansible Task",
  ov: [
    "Converts a docker run command into an Ansible play with a community.docker.docker_container task. Secret values become variables to keep in Ansible Vault.",
    "បម្លែងពាក្យបញ្ជា docker run ទៅជា play របស់ Ansible ដែលមាន task community.docker.docker_container។ តម្លៃសម្ងាត់ក្លាយជាអថេរដែលត្រូវរក្សាក្នុង Ansible Vault។",
  ],
  use: ["Use it to manage containers with Ansible instead of shell commands.", "ប្រើដើម្បីគ្រប់គ្រង container ជាមួយ Ansible ជំនួសពាក្យបញ្ជាសែល។"],
  lim: CONV,
  sensitive: true,
  opts: [shellOpt],
  s: [
    { input: RUN_S },
    { input: "docker run -d --name api -p 3000:3000 -e DB_PASSWORD=x --memory 512m --read-only ghcr.io/example/api:1.0" },
  ],
  rel: ["docker-command-to-systemd-service", "docker-command-to-ci-cd-pipeline", "docker-run-to-docker-compose"],
  refs: ["cli-reference"],
  run: (o, t) => {
    const r = runToAnsible(runs(t, o.choice("shell", SHELL, "bash"))[0]);
    return out(stringifyYaml([r.play], { indent: 2 }) + notesBlock(r.notes), "playbook.yml");
  },
});
conversionTools["docker-command-to-ci-cd-pipeline"] = mk({
  kh: "កម្មវិធីបម្លែងពាក្យបញ្ជា Docker ទៅ CI/CD Pipeline",
  ov: [
    "Puts docker commands (one per line) into a pipeline for GitHub Actions, GitLab CI, Azure Pipelines or Jenkins, with an optional registry login that reads the credentials from CI secrets and uses --password-stdin.",
    "ដាក់ពាក្យបញ្ជា docker (មួយក្នុងមួយបន្ទាត់) ក្នុង pipeline សម្រាប់ GitHub Actions GitLab CI Azure Pipelines ឬ Jenkins ជាមួយការចូល registry ជាជម្រើសដែលអានព័ត៌មានសម្គាល់ពី CI secrets ហើយប្រើ --password-stdin។",
  ],
  use: ["Use it to turn a manual build and push into a pipeline.", "ប្រើដើម្បីបម្លែងការ build និង push ដោយដៃទៅជា pipeline។"],
  lim: limit(
    "Only the job skeleton is generated: runners, caches, triggers and secret names (REGISTRY_USER, REGISTRY_TOKEN) must be set up in your CI system. Secret values on the commands are not copied.",
    "បង្កើតតែគ្រោងការងារប៉ុណ្ណោះ៖ runner cache trigger និងឈ្មោះ secret (REGISTRY_USER REGISTRY_TOKEN) ត្រូវតែរៀបចំក្នុងប្រព័ន្ធ CI របស់អ្នក។ តម្លៃសម្ងាត់លើពាក្យបញ្ជាមិនត្រូវបានចម្លងទេ។",
    ["generated", "secrets"],
  ),
  sensitive: true,
  opts: [
    shellOpt,
    se("ci", ["github", "gitlab", "azure", "jenkins"], "github", "CI system.", "ប្រព័ន្ធ CI។"),
    tx("registry", "ghcr.io", "Registry to log in to (empty: no login step).", "registry ដែលត្រូវចូល (ទទេ៖ គ្មានជំហានចូល)។"),
  ],
  s: [
    {
      input: "docker build -t ghcr.io/example/app:${GITHUB_SHA} .\ndocker push ghcr.io/example/app:${GITHUB_SHA}",
      ci: "github",
      registry: "ghcr.io",
    },
    { input: "docker build -t registry.example.com/app:1.0 .", ci: "gitlab", registry: "" },
  ],
  rel: ["docker-command-to-ansible-task", "docker-build-command-generator", "docker-login-command-generator"],
  refs: ["github-actions", "cli-reference"],
  run: (o, t) => {
    const shell = o.choice("shell", SHELL, "bash");
    const groups = splitCommands(requireText(t, "docker commands"), shell);
    const cmds = groups
      .map((g) => {
        const p = parseDockerWords(g);
        if (!p.known) fail("badInput", { message: `docker ${p.sub || "(nothing)"} is not a docker command this tool knows` });
        return g.map((w) => (/^[A-Za-z0-9_@%+=:,./${}-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`)).join(" ");
      })
      .map((c) => c.replace(/(-e|--env) ([A-Za-z_]*(?:PASS|SECRET|TOKEN|KEY)[A-Za-z_]*)=\S+/gi, "$1 $2"));
    const reg = (o.str("registry", "") ?? "").trim();
    return out(
      commandsToPipeline(
        cmds,
        o.choice("ci", ["github", "gitlab", "azure", "jenkins"] as const, "github") as Ci,
        reg ? { registry: reg, userVar: "REGISTRY_USER", tokenVar: "REGISTRY_TOKEN" } : null,
      ),
      "pipeline.txt",
    );
  },
});
conversionTools["docker-command-to-systemd-service"] = mk({
  kh: "កម្មវិធីបម្លែងពាក្យបញ្ជា Docker ទៅ Systemd Service",
  ov: [
    "Writes a systemd unit that runs the container in the foreground (--rm, no -d), stops it cleanly, restarts it with systemd and keeps secret values out of the unit by using an EnvironmentFile.",
    "សរសេរ unit របស់ systemd ដែលរត់ container នៅផ្ទៃខាងមុខ (--rm គ្មាន -d) បញ្ឈប់វាដោយស្អាត ចាប់ផ្តើមវាឡើងវិញដោយ systemd និងរក្សាតម្លៃសម្ងាត់ឲ្យនៅក្រៅ unit ដោយប្រើ EnvironmentFile។",
  ],
  use: [
    "Use it to start a container at boot on a server without Compose or an orchestrator.",
    "ប្រើដើម្បីចាប់ផ្តើម container ពេលបើកម៉ាស៊ីនលើម៉ាស៊ីនបម្រើដែលគ្មាន Compose ឬ orchestrator។",
  ],
  lim: CONV,
  sensitive: true,
  opts: [
    shellOpt,
    tx("description", "Docker container", "Unit description.", "ការពិពណ៌នា unit។"),
    tx(
      "docker",
      "/usr/bin/docker",
      "Path of the docker binary (systemd needs an absolute path).",
      "ផ្លូវនៃ docker binary (systemd ត្រូវការផ្លូវពេញ)។",
    ),
  ],
  s: [
    { input: RUN_S, description: "Web server", docker: "/usr/bin/docker" },
    {
      input: "docker run -d --name db -e POSTGRES_PASSWORD=x -v pgdata:/var/lib/postgresql/data postgres:17",
      description: "Database",
      docker: "/usr/bin/docker",
    },
  ],
  rel: ["docker-command-to-ansible-task", "docker-run-to-shell-script", "docker-run-to-podman-run"],
  refs: ["cli-reference"],
  run: (o, t) => {
    const docker = (o.str("docker", "/usr/bin/docker") ?? "").trim();
    if (!docker.startsWith("/")) fail("badInput", { message: "systemd needs an absolute path for docker" });
    const r = runToSystemd(runs(t, o.choice("shell", SHELL, "bash"))[0], {
      description: ((o.str("description", "Docker container") ?? "").trim() || "Docker container").replace(/[\r\n]/g, " "),
      docker,
    });
    return out(r.text + notesBlock(r.notes), "container.service");
  },
});
