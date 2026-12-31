/* Docker Tools: Compose generators (service, network, volume, environment, secrets, config, healthcheck, restart, resources, ports, profiles, override and production/development/testing configurations). Every output is a complete Compose file that the shared parser re-reads in the tests. */
import { composeGeneratorsPart1 } from "./compose-gen-p2";
import { REFS } from "./compose-gen-p1";
import { parseSize, requireText, str, type Json } from "../core/docker-common";
import { mergeCompose, parseCompose, parsePort, portRange, servicesOf } from "../core/compose";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { buildStack, stackCompose } from "../core/stacks";
import {
  svcName,
  imageOpt,
  lines,
  name,
  doc,
  text,
  kv,
  ok,
  stackOpts,
  projectOpt,
  appPort,
  publishOpt,
  dbOpt,
  cacheOpt,
  SIMPLE_APP,
  composeHealth,
} from "./compose-gen-p1";
export * from "./compose-gen-p1";
export * from "./compose-gen-p2";

export const composeGenerators: Record<string, DockerTool> = {
  ...composeGeneratorsPart1,
  "docker-compose-restart-policy-generator": mk({
    kh: "កម្មវិធីបង្កើតគោលនយោបាយចាប់ផ្តើមឡើងវិញ Docker Compose",
    ov: [
      "Generates a restart policy: no, always, unless-stopped or on-failure with a maximum retry count, plus the Swarm deploy.restart_policy equivalent with delay and window, and explains how each one behaves after a crash, a daemon restart and docker stop.",
      "បង្កើតគោលនយោបាយចាប់ផ្តើមឡើងវិញ៖ no always unless-stopped ឬ on-failure ជាមួយចំនួនព្យាយាមអតិបរមា បូក deploy.restart_policy សម្រាប់ Swarm ជាមួយ delay និង window ហើយពន្យល់ពីរបៀបដែលនីមួយៗដើរតួក្រោយការគាំង ការចាប់ផ្តើម daemon ឡើងវិញ និង docker stop។",
    ],
    use: [
      "Use it to choose between always and unless-stopped, or to limit retry loops for a failing job.",
      "ប្រើដើម្បីជ្រើសរវាង always និង unless-stopped ឬកំណត់រង្វិលព្យាយាមសម្រាប់ការងារដែលបរាជ័យ។",
    ],
    lim: limit(
      "on-failure only restarts on a non-zero exit code; a container that fails to start repeatedly can loop. The behaviour table describes documented behaviour and is not tested on your machine.",
      "on-failure ចាប់ផ្តើមឡើងវិញតែលើកូដចេញមិនមែនសូន្យប៉ុណ្ណោះ។ container ដែលចាប់ផ្តើមមិនបានម្តងហើយម្តងទៀតអាចរង្វិល។ តារាងឥរិយាបថពិពណ៌នាឥរិយាបថដែលបានកត់ត្រា ហើយមិនត្រូវបានសាកល្បងលើម៉ាស៊ីនរបស់អ្នកទេ។",
      ["generated"],
    ),
    input: false,
    opts: [
      svcName,
      imageOpt,
      se("policy", ["no", "always", "unless-stopped", "on-failure"], "unless-stopped", "Restart policy.", "គោលនយោបាយចាប់ផ្តើមឡើងវិញ។"),
      nu("maxRetries", 3, 0, 100, "Maximum retries for on-failure (0: unlimited).", "ការព្យាយាមអតិបរមាសម្រាប់ on-failure (0៖ គ្មានកំណត់)។"),
      bo(
        "swarm",
        false,
        "Also add deploy.restart_policy (used by docker stack deploy).",
        "បន្ថែម deploy.restart_policy ផងដែរ (ប្រើដោយ docker stack deploy)។",
      ),
    ],
    s: [
      { service: "web", policy: "unless-stopped" },
      { service: "job", policy: "on-failure", maxRetries: 5, swarm: true },
    ],
    rel: ["docker-container-restart-policy-analyzer", "docker-restart-command-generator", "docker-compose-optimizer"],
    refs: ["compose-file", "docker-hub", ...REFS],
    run: (o) => {
      const p = o.str("policy", "unless-stopped") ?? "unless-stopped";
      const r = o.int("maxRetries", 3, 0, 100);
      const s: Json = {
        image: (o.str("image", "") ?? "").trim() || "nginx:1.27-alpine",
        restart: p === "on-failure" && r > 0 ? `on-failure:${r}` : p,
      };
      if (o.bool("swarm", false))
        s.deploy = {
          restart_policy: {
            condition: p === "no" ? "none" : p === "on-failure" ? "on-failure" : "any",
            delay: "5s",
            ...(p === "on-failure" && r > 0 ? { max_attempts: r } : {}),
            window: "60s",
          },
        };
      const table = [
        "# behaviour: policy | after a crash | daemon restart | docker stop",
        "# no | stays stopped | stays stopped | stopped",
        "# always | restarts | starts | restarts when the daemon restarts",
        "# unless-stopped | restarts | starts unless you stopped it | stays stopped",
        "# on-failure[:n] | restarts on non-zero exit (at most n times) | starts if it had failed | stays stopped",
      ];
      return out(`${text(doc({ [name(o)]: s }))}${table.join("\n")}\n`, "compose.yaml");
    },
  }),
  "docker-compose-resource-limit-generator": mk({
    kh: "កម្មវិធីបង្កើតដែនកំណត់ធនធាន Docker Compose",
    ov: [
      "Generates CPU, memory and process limits for a service with deploy.resources.limits and reservations (honoured by Compose v2), and the equivalent mem_limit, cpus and pids_limit fields, validating the numbers and that the reservation does not exceed the limit.",
      "បង្កើតដែនកំណត់ CPU មេម៉ូរី និងដំណើរការសម្រាប់សេវាជាមួយ deploy.resources.limits និង reservations (គោរពដោយ Compose v2) និងវាល mem_limit cpus និង pids_limit ដែលស្មើគ្នា ដោយផ្ទៀងផ្ទាត់លេខ និងថា reservation មិនលើសដែនកំណត់។",
    ],
    use: [
      "Use it to stop one container from using all the memory or CPUs of the host.",
      "ប្រើដើម្បីបញ្ឈប់ container មួយពីការប្រើមេម៉ូរី ឬ CPU ទាំងអស់របស់ម៉ាស៊ីន។",
    ],
    lim: limit(
      "Limits are only requests to the Docker daemon: suitable values depend on your application, which this tool cannot measure. Memory limits can OOM-kill a process that needs more; measure with docker stats first.",
      "ដែនកំណត់ជាការស្នើសុំទៅ Docker daemon តែប៉ុណ្ណោះ៖ តម្លៃសមស្របអាស្រ័យលើកម្មវិធីរបស់អ្នក ដែលឧបករណ៍នេះមិនអាចវាស់បាន។ ដែនកំណត់មេម៉ូរីអាចសម្លាប់ដំណើរការដែលត្រូវការច្រើនជាង៖ សូមវាស់ដោយ docker stats ជាមុន។",
      ["generated"],
    ),
    input: false,
    opts: [
      svcName,
      imageOpt,
      tx("cpus", "1.0", "CPU limit (1.5 means one and a half cores).", "ដែនកំណត់ CPU (1.5 មានន័យថាមួយស្នូលកន្លះ)។"),
      tx("memory", "512m", "Memory limit (512m, 2g).", "ដែនកំណត់មេម៉ូរី (512m 2g)។"),
      tx("memoryReservation", "256m", "Soft memory reservation (empty: none).", "ការកក់មេម៉ូរីទន់ (ទទេ៖ គ្មាន)។"),
      nu("pids", 200, 0, 100000, "Maximum number of processes (0: unlimited).", "ចំនួនដំណើរការអតិបរមា (0៖ គ្មានកំណត់)។"),
    ],
    s: [
      { service: "api", cpus: "1.5", memory: "1g", memoryReservation: "512m", pids: 300 },
      { service: "worker", cpus: "0.5", memory: "256m", memoryReservation: "", pids: 0 },
    ],
    rel: ["docker-container-resource-limit-generator", "docker-container-cpu-limit-calculator", "docker-container-memory-limit-calculator"],
    refs: ["resource-constraints", ...REFS],
    run: (o) => {
      const cpus = Number(o.str("cpus", "1.0"));
      const mem = parseSize(o.str("memory", "512m") ?? "");
      const resv = (o.str("memoryReservation", "") ?? "").trim();
      const rb = resv === "" ? null : parseSize(resv);
      if (!Number.isFinite(cpus) || cpus <= 0 || cpus > 1024) fail("badInput", { message: "cpus must be a positive number" });
      if (mem === null || mem < 6 * 1024 * 1024) fail("badInput", { message: "memory must be at least 6m (for example 512m or 2g)" });
      if (resv !== "" && (rb === null || rb > mem))
        fail("badInput", { message: "the memory reservation must be a size that does not exceed the limit" });
      const pids = o.int("pids", 200, 0, 100_000);
      const s: Json = {
        image: (o.str("image", "") ?? "").trim() || "nginx:1.27-alpine",
        deploy: {
          resources: {
            limits: { cpus: String(cpus), memory: (o.str("memory", "512m") ?? "").trim(), ...(pids > 0 ? { pids } : {}) },
            ...(resv ? { reservations: { memory: resv } } : {}),
          },
        },
      };
      return out(text(doc({ [name(o)]: s })), "compose.yaml", { limitBytes: mem });
    },
  }),
  "docker-compose-port-mapping-generator": mk({
    kh: "កម្មវិធីបង្កើតការផ្គូផ្គងច្រក Docker Compose",
    ov: [
      "Builds a validated ports list from lines like 8080:80, 443, 9000-9002:9000-9002/udp: quotes every mapping (so YAML never reads 80:80 as a base-60 number), can bind everything to 127.0.0.1, and flags duplicate host ports and ranges of different lengths.",
      "បង្កើតបញ្ជាច្រកដែលបានផ្ទៀងផ្ទាត់ពីបន្ទាត់ដូចជា 8080:80 443 9000-9002:9000-9002/udp៖ ដាក់សញ្ញាសម្រង់គ្រប់ការផ្គូផ្គង (ដូច្នេះ YAML មិនអាន 80:80 ជាលេខគោល 60) អាចចងអ្វីៗទាំងអស់ទៅ 127.0.0.1 និងសម្គាល់ច្រកម៉ាស៊ីនស្ទួន និងជួរដែលមានប្រវែងខុសគ្នា។",
    ],
    use: [
      "Use it to publish only the ports you need, and only on the interfaces you need.",
      "ប្រើដើម្បីបោះពុម្ពតែច្រកដែលអ្នកត្រូវការ ហើយតែលើចំណុចប្រទាក់ដែលអ្នកត្រូវការ។",
    ],
    lim: limit(
      "Whether a host port is free on your machine is not checked. A port published without an address listens on all interfaces: with loopback binding the service is reachable only from this machine.",
      "ការពិនិត្យថាច្រកម៉ាស៊ីនទំនេរលើម៉ាស៊ីនរបស់អ្នកមិនត្រូវបានធ្វើទេ។ ច្រកដែលបោះពុម្ពដោយគ្មានអាសយដ្ឋានស្តាប់លើគ្រប់ចំណុចប្រទាក់៖ ជាមួយការចង loopback សេវាអាចចូលដំណើរការបានតែពីម៉ាស៊ីននេះប៉ុណ្ណោះ។",
      ["generated"],
    ),
    opts: [svcName, imageOpt, bo("loopback", true, "Bind every published port to 127.0.0.1.", "ចងរាល់ច្រកដែលបានបោះពុម្ពទៅ 127.0.0.1។")],
    s: [
      { input: "8080:80\n443:443", service: "web", image: "nginx:1.27-alpine" },
      { input: "9000-9002:9000-9002/udp\n5432", service: "db", image: "postgres:17", loopback: false },
    ],
    rel: ["docker-compose-port-conflict-detector", "dockerfile-port-extractor", "docker-container-port-mapping-inspector"],
    refs: ["networking", ...REFS],
    run: (o, t) => {
      const ports: string[] = [];
      const seen = new Set<string>();
      for (const l of lines(requireText(t, "port mapping"))) {
        const p = parsePort(l);
        if (!p) fail("badInput", { message: `cannot read ${l.slice(0, 30)}` });
        const r1 = portRange(p.published);
        const r2 = portRange(p.target);
        if (p.published !== "" && r1.length === 0) fail("badInput", { message: `bad host port ${p.published}` });
        if (r2.length === 0) fail("badInput", { message: `bad container port ${p.target}` });
        if (p.published !== "" && r1.length !== r2.length && r2.length > 1)
          fail("badInput", { message: `${l}: the ranges have different lengths` });
        for (const hp of r1) {
          const k = `${hp}/${p.protocol}/${p.hostIp}`;
          if (seen.has(k)) fail("badInput", { message: `host port ${hp}/${p.protocol} appears twice` });
          seen.add(k);
        }
        const ip = p.hostIp || (o.bool("loopback", true) && p.published !== "" ? "127.0.0.1" : "");
        ports.push(
          `${ip ? `${ip}:` : ""}${p.published !== "" ? `${p.published}:` : ""}${p.target}${p.protocol !== "tcp" ? `/${p.protocol}` : ""}`,
        );
      }
      return out(text(ok(doc({ [name(o)]: { image: (o.str("image", "") ?? "").trim() || "nginx:1.27-alpine", ports } }))), "compose.yaml", {
        ports: ports.length,
      });
    },
  }),
  "docker-compose-profile-generator": mk({
    kh: "កម្មវិធីបង្កើត Profile Docker Compose",
    ov: [
      "Assigns Compose profiles to services (lines like adminer=debug,tools) and prints the docker compose --profile commands to start only the selected groups. Services without a profile always start.",
      "កំណត់ Compose profiles ដល់សេវា (បន្ទាត់ដូចជា adminer=debug,tools) ហើយបោះពុម្ពពាក្យបញ្ជា docker compose --profile ដើម្បីចាប់ផ្តើមតែក្រុមដែលបានជ្រើស។ សេវាគ្មាន profile ចាប់ផ្តើមជានិច្ច។",
    ],
    use: [
      "Use it to keep debug tools, test runners and seed jobs out of a normal docker compose up.",
      "ប្រើដើម្បីរក្សាឧបករណ៍ debug កម្មវិធីរត់តេស្ត និងការងារ seed ឲ្យនៅក្រៅ docker compose up ធម្មតា។",
    ],
    lim: limit(
      "A service another service depends on must have a profile that is also active, or Compose reports an error; the generated services use placeholder images that you replace.",
      "សេវាដែលសេវាផ្សេងពឹងផ្អែកត្រូវតែមាន profile ដែលសកម្មផងដែរ បើមិនដូច្នោះ Compose រាយការណ៍កំហុស។ សេវាដែលបានបង្កើតប្រើរូបភាពកន្លែងដាក់ដែលអ្នកជំនួស។",
      ["generated"],
    ),
    s: [{ input: "web\nadminer=debug\ntests=test" }, { input: "api\nworker=jobs\nmailpit=dev,debug" }],
    rel: ["docker-compose-override-generator", "docker-compose-testing-configuration-generator", "docker-compose-service-generator"],
    refs: ["compose-profiles", ...REFS],
    run: (_o, t) => {
      const svcs: Json = {};
      const profiles = new Set<string>();
      for (const l of lines(requireText(t, "service"))) {
        const [n, ps] = kv(l);
        if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(n)) fail("badInput", { message: `bad service name ${n.slice(0, 30)}` });
        const pl = ps
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
        for (const p of pl) {
          if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(p)) fail("badInput", { message: `bad profile ${p.slice(0, 30)}` });
          profiles.add(p);
        }
        svcs[n] = { image: `REPLACE_WITH_${n.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_IMAGE`, ...(pl.length ? { profiles: pl } : {}) };
      }
      const cmds = [
        "docker compose up -d  # services without a profile",
        ...[...profiles].map((p) => `docker compose --profile ${p} up -d`),
        ...(profiles.size > 1 ? [`docker compose ${[...profiles].map((p) => `--profile ${p}`).join(" ")} up -d`] : []),
        'COMPOSE_PROFILES="*" docker compose up -d  # every profile (bash); in PowerShell: $env:COMPOSE_PROFILES="*"',
      ];
      return out(`${text(doc(svcs))}\n${cmds.map((c) => `# ${c}`).join("\n")}\n`, "compose.yaml", { profiles: profiles.size });
    },
  }),
  "docker-compose-override-generator": mk({
    kh: "កម្មវិធីបង្កើត Override Docker Compose",
    ov: [
      "Reads your base Compose file and writes the override file for development, production or testing: only the keys that change (loopback ports, bind mounts and develop.watch for built services, restart policies, log rotation, resource limits, tmpfs), ready to be merged automatically as compose.override.yaml.",
      "អានឯកសារ Compose មូលដ្ឋានរបស់អ្នក ហើយសរសេរឯកសារ override សម្រាប់ការអភិវឌ្ឍ ផលិតកម្ម ឬការសាកល្បង៖ មានតែគ្រាប់ចុចដែលផ្លាស់ប្តូរ (ច្រក loopback bind mount និង develop.watch សម្រាប់សេវាដែលបាន build គោលនយោបាយចាប់ផ្តើមឡើងវិញ ការបង្វិលកំណត់ហេតុ ដែនកំណត់ធនធាន tmpfs) រួចរាល់ត្រូវបានបញ្ចូលគ្នាដោយស្វ័យប្រវត្តិជា compose.override.yaml។",
    ],
    use: [
      "Use it to keep one base file and small per-environment overrides instead of copies.",
      "ប្រើដើម្បីរក្សាឯកសារមូលដ្ឋានមួយ និង override តូចៗក្នុងមួយបរិស្ថាន ជំនួសឲ្យច្បាប់ចម្លង។",
    ],
    lim: limit(
      "The override is a starting point derived from rules, not from your application: check ports, paths and limits. Merge it with the Compose Merger to preview the result.",
      "override ជាចំណុចចាប់ផ្តើមដែលទទួលបានពីច្បាប់ មិនមែនពីកម្មវិធីរបស់អ្នកទេ៖ សូមពិនិត្យច្រក ផ្លូវ និងដែនកំណត់។ បញ្ចូលវាដោយ Compose Merger ដើម្បីមើលលទ្ធផលជាមុន។",
      ["static"],
    ),
    opts: [
      se(
        "environment",
        ["development", "production", "testing"],
        "development",
        "Environment the override is written for.",
        "បរិស្ថានដែល override ត្រូវបានសរសេរសម្រាប់។",
      ),
    ],
    s: [
      {
        input: "services:\n  web:\n    build: ./web\n    ports: ['8080:80']\n  db:\n    image: postgres:17\n    ports: ['5432:5432']\n",
        environment: "development",
      },
      { input: "services:\n  web:\n    image: ghcr.io/example/web:1.0.0\n  db:\n    image: postgres:17\n", environment: "production" },
    ],
    rel: [
      "docker-compose-merger",
      "docker-compose-production-configuration-generator",
      "docker-compose-development-configuration-generator",
    ],
    refs: ["compose-file", "compose-watch", ...REFS],
    run: (o, t) => {
      const c = parseCompose(t);
      const env = o.str("environment", "development") ?? "development";
      const ov: Json = {};
      for (const [n, s] of Object.entries(servicesOf(c))) {
        const x: Json = {};
        const ports = (Array.isArray(s.ports) ? s.ports : []).map((p) => parsePort(p)).filter((p) => p !== null);
        if (env === "development") {
          if (ports.length)
            x.ports = ports
              .filter((p) => p.published !== "")
              .map((p) => `127.0.0.1:${p.published}:${p.target}${p.protocol !== "tcp" ? `/${p.protocol}` : ""}`);
          if (s.build !== undefined) {
            x.develop = {
              watch: [
                { action: "sync", path: "./src", target: "/app/src" },
                { action: "rebuild", path: "./package.json" },
              ],
            };
            x.environment = { LOG_LEVEL: "debug" };
          }
          x.restart = "no";
        } else if (env === "production") {
          x.restart = "unless-stopped";
          x.logging = { driver: "json-file", options: { "max-size": "10m", "max-file": "3" } };
          x.deploy = { resources: { limits: { cpus: "1.0", memory: "512m" } } };
          x.security_opt = ["no-new-privileges:true"];
        } else {
          x.restart = "no";
          if (/postgres|mysql|mariadb/.test(str(s.image)))
            x.tmpfs = [/postgres/.test(str(s.image)) ? "/var/lib/postgresql/data" : "/var/lib/mysql"];
        }
        if (Object.keys(x).length) ov[n] = x;
      }
      if (Object.keys(ov).length === 0) fail("badInput", { message: "no services to override" });
      const merged = mergeCompose(c, doc(ov));
      void merged;
      return out(
        text(
          doc(ov),
          `${env === "development" ? "compose.override.yaml" : env === "production" ? "compose.prod.yaml" : "compose.test.yaml"}: merge with the base file (docker compose -f compose.yaml -f <this file> up)`,
        ),
        "compose.override.yaml",
      );
    },
  }),
  "docker-compose-production-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ផលិតកម្ម Docker Compose",
    ov: [
      "Generates a production-minded Compose file: pinned images, restart policies, healthchecks with depends_on conditions, log rotation, CPU and memory limits, databases that are not published, secrets from .env, and a read-only security baseline, for an application with an optional database and Redis.",
      "បង្កើតឯកសារ Compose សម្រាប់ផលិតកម្ម៖ រូបភាពដែលបានខ្ទាស់ គោលនយោបាយចាប់ផ្តើមឡើងវិញ healthcheck ជាមួយលក្ខខណ្ឌ depends_on ការបង្វិលកំណត់ហេតុ ដែនកំណត់ CPU និងមេម៉ូរី មូលដ្ឋានទិន្នន័យដែលមិនបោះពុម្ព secrets ពី .env និងមូលដ្ឋានសុវត្ថិភាព សម្រាប់កម្មវិធីមួយជាមួយមូលដ្ឋានទិន្នន័យ និង Redis ជាជម្រើស។",
    ],
    use: [
      "Use it as the starting point for a single-host deployment; for clusters use an orchestrator.",
      "ប្រើជាចំណុចចាប់ផ្តើមសម្រាប់ការដាក់ពង្រាយម៉ាស៊ីនតែមួយ។ សម្រាប់ cluster ប្រើ orchestrator។",
    ],
    lim: limit(
      "Production readiness also needs backups, monitoring, TLS and an update process that this file does not provide. Replace the application image with your own pinned tag; no image is verified here.",
      "ភាពរួចរាល់សម្រាប់ផលិតកម្មក៏ត្រូវការការបម្រុងទុក ការត្រួតពិនិត្យ TLS និងដំណើរការធ្វើបច្ចុប្បន្នភាព ដែលឯកសារនេះមិនផ្តល់ទេ។ ជំនួសរូបភាពកម្មវិធីដោយ tag ដែលបានខ្ទាស់របស់អ្នក គ្មានរូបភាពណាត្រូវបានផ្ទៀងផ្ទាត់ទីនេះទេ។",
      ["generated"],
    ),
    input: false,
    opts: [
      projectOpt,
      tx("image", "ghcr.io/example/app:1.0.0", "Application image (pinned tag).", "រូបភាពកម្មវិធី (tag ដែលបានខ្ទាស់)។"),
      appPort,
      dbOpt,
      cacheOpt,
      publishOpt,
      bo(
        "secretFiles",
        false,
        "Use Docker secrets files for database passwords where the image supports it.",
        "ប្រើឯកសារ Docker secrets សម្រាប់ពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ កន្លែងដែលរូបភាពគាំទ្រ។",
      ),
    ],
    s: [
      { project: "shop", image: "ghcr.io/example/shop:2.3.1", appPort: 8080, database: "postgres", redis: true },
      { project: "blog", image: "ghcr.io/example/blog:1.0.0", database: "mysql", redis: false, publish: "none", secretFiles: true },
    ],
    rel: [
      "docker-compose-development-configuration-generator",
      "docker-compose-testing-configuration-generator",
      "docker-compose-security-analyzer",
    ],
    refs: ["engine-security", ...REFS],
    run: (o) => envStack(o, "prod"),
  }),
  "docker-compose-development-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់អភិវឌ្ឍ Docker Compose",
    ov: [
      "Generates a development Compose file: the application built from source with develop.watch for live sync and rebuild, a database and Redis on loopback ports for your tools, no restart policy and debug-friendly environment values.",
      "បង្កើតឯកសារ Compose សម្រាប់ការអភិវឌ្ឍ៖ កម្មវិធីដែលបាន build ពីកូដប្រភពជាមួយ develop.watch សម្រាប់ sync និង rebuild បន្តផ្ទាល់ មូលដ្ឋានទិន្នន័យ និង Redis លើច្រក loopback សម្រាប់ឧបករណ៍របស់អ្នក គ្មានគោលនយោបាយចាប់ផ្តើមឡើងវិញ និងតម្លៃបរិស្ថានងាយ debug។",
    ],
    use: ["Use it for a local dev loop with docker compose up --watch.", "ប្រើសម្រាប់រង្វិលអភិវឌ្ឍក្នុងម៉ាស៊ីនជាមួយ docker compose up --watch។"],
    lim: limit(
      "develop.watch needs Docker Compose 2.22 or later and a source layout that matches the paths (./src to /app/src); adjust them. Development passwords are placeholders in .env: never reuse them in production.",
      "develop.watch ត្រូវការ Docker Compose 2.22 ឬថ្មីជាង និងប្លង់ប្រភពដែលត្រូវនឹងផ្លូវ (./src ទៅ /app/src)៖ សូមកែតម្រូវ។ ពាក្យសម្ងាត់អភិវឌ្ឍជាកន្លែងដាក់ក្នុង .env៖ កុំប្រើឡើងវិញក្នុងផលិតកម្ម។",
      ["generated"],
    ),
    input: false,
    opts: [
      projectOpt,
      appPort,
      dbOpt,
      cacheOpt,
      bo("mail", false, "Include Mailpit (a local SMTP catcher on port 8025).", "រួមបញ្ចូល Mailpit (កម្មវិធីចាប់ SMTP ក្នុងម៉ាស៊ីនលើច្រក 8025)។"),
    ],
    s: [
      { project: "shop", appPort: 3000, database: "postgres", redis: true },
      { project: "api", appPort: 8080, database: "mongodb", redis: false, mail: true },
    ],
    rel: [
      "docker-compose-production-configuration-generator",
      "docker-compose-override-generator",
      "docker-compose-testing-configuration-generator",
    ],
    refs: ["compose-watch", ...REFS],
    run: (o) => envStack(o, "dev"),
  }),
  "docker-compose-testing-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់សាកល្បង Docker Compose",
    ov: [
      "Generates a Compose file for integration tests: a throw-away database on tmpfs (no data survives), a test runner service in a test profile that exits with the test result, and docker compose up --abort-on-container-exit --exit-code-from tests to use in CI.",
      "បង្កើតឯកសារ Compose សម្រាប់តេស្តរួមបញ្ចូល៖ មូលដ្ឋានទិន្នន័យបោះចោលលើ tmpfs (គ្មានទិន្នន័យនៅសល់) សេវារត់តេស្តក្នុង profile test ដែលចេញជាមួយលទ្ធផលតេស្ត និង docker compose up --abort-on-container-exit --exit-code-from tests សម្រាប់ប្រើក្នុង CI។",
    ],
    use: ["Use it in CI so tests always start from a clean database.", "ប្រើក្នុង CI ដើម្បីឲ្យតេស្តចាប់ផ្តើមពីមូលដ្ឋានទិន្នន័យស្អាតជានិច្ច។"],
    lim: limit(
      "The test command (npm test, pytest, mvn verify) is yours to set; the file does not check that your tests pass or that tmpfs is large enough for your data set.",
      "ពាក្យបញ្ជាតេស្ត (npm test pytest mvn verify) ជារបស់អ្នកដែលត្រូវកំណត់។ ឯកសារមិនពិនិត្យថាតេស្តរបស់អ្នកជោគជ័យ ឬ tmpfs ធំគ្រប់គ្រាន់សម្រាប់សំណុំទិន្នន័យរបស់អ្នកទេ។",
      ["generated"],
    ),
    input: false,
    opts: [
      projectOpt,
      appPort,
      dbOpt,
      cacheOpt,
      tx("testCommand", "npm test", "Command the test runner executes.", "ពាក្យបញ្ជាដែលកម្មវិធីរត់តេស្តប្រតិបត្តិ។"),
    ],
    s: [
      { project: "shop", database: "postgres", redis: false, testCommand: "npm test" },
      { project: "api", database: "mysql", redis: true, testCommand: "mvn -B verify" },
    ],
    rel: [
      "docker-compose-development-configuration-generator",
      "docker-compose-profile-generator",
      "docker-compose-production-configuration-generator",
    ],
    refs: ["compose-profiles", ...REFS],
    run: (o) => envStack(o, "test"),
  }),
};

export type EnvOpts = {
  str: (n: string, d?: string | null) => string | null;
  int: (n: string, d: number, lo?: number | null, hi?: number | null) => number;
  bool: (n: string, d?: boolean) => boolean;
};
export function envStack(o: EnvOpts, mode: "dev" | "prod" | "test") {
  const so = stackOpts(o, mode);
  const db = o.str("database", "postgres") ?? "none";
  const parts = [...(db === "none" ? [] : [db]), ...(o.bool("redis", false) ? ["redis"] : []), "generic"];
  const b = buildStack(parts, so);
  const app = b.services[SIMPLE_APP];
  if (mode === "prod") {
    const image = (o.str("image", "ghcr.io/example/app:1.0.0") ?? "").trim();
    delete app.build;
    app.image = image;
    app.read_only = true;
    app.tmpfs = ["/tmp"];
    app.cap_drop = ["ALL"];
    app.security_opt = ["no-new-privileges:true"];
    app.healthcheck = composeHealth("http-wget", so.appPort, "/health", "", {
      interval: "30s",
      timeout: "3s",
      retries: 3,
      startPeriod: "20s",
    });
    for (const n of Object.keys(b.services)) if (n !== SIMPLE_APP) delete b.services[n].ports;
  } else if (mode === "dev") {
    app.develop = {
      watch: [
        { action: "sync", path: "./src", target: "/app/src" },
        { action: "rebuild", path: "./package.json" },
      ],
    };
    app.environment = { ...(app.environment as Json), LOG_LEVEL: "debug" };
    if (o.bool("mail", false)) {
      b.services.mailpit = {
        image: "axllent/mailpit:v1.21",
        ports: so.publish === "none" ? [] : [`127.0.0.1:8025:8025`, `127.0.0.1:1025:1025`],
      };
      (app.environment as Json).SMTP_HOST = "mailpit";
      (app.environment as Json).SMTP_PORT = "1025";
    }
  } else {
    const t = (o.str("testCommand", "npm test") ?? "npm test").trim().split(/\s+/);
    delete app.ports;
    app.command = t;
    app.profiles = ["test"];
    app.restart = "no";
    b.services.tests = app;
    delete b.services[SIMPLE_APP];
    for (const n of Object.keys(b.services)) {
      const s = b.services[n];
      delete s.ports;
      if (/postgres/.test(str(s.image))) {
        s.tmpfs = ["/var/lib/postgresql/data"];
        s.volumes = [];
      } else if (/mysql|mariadb/.test(str(s.image))) {
        s.tmpfs = ["/var/lib/mysql"];
        s.volumes = [];
      }
      if (Array.isArray(s.volumes) && s.volumes.length === 0) delete s.volumes;
    }
    b.volumes = b.volumes.filter((v) => !/postgres|mysql|mariadb|redis/.test(v));
    const tt = b.services.tests;
    tt.environment = tt.environment ?? {};
    b.notes.push(
      "run: docker compose --profile test up --build --abort-on-container-exit --exit-code-from tests; then docker compose --profile test down -v",
    );
  }
  const title = { dev: "development", prod: "production", test: "integration test" }[mode];
  const text = stackCompose(`${so.project}: ${title} configuration`, b, so);
  const c = parseCompose(text);
  ok(c);
  return out(text, "compose.yaml", { services: Object.keys(b.services).length });
}
