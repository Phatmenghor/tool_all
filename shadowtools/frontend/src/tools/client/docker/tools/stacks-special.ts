/* Docker Tools: stack generators with their own logic: Ollama + Qwen, Harbor (harbor.yml and installer), microservices and the custom multi-service stack. */
import { pick } from "../core/c-kit";
import type { Json } from "../core/docker-common";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { buildStack, PARTS, stackCompose } from "../core/stacks";
import { harborYml } from "./registry-more";
import { SAMPLE_B, readStack, stackOptions } from "./stacks-base";

const REL = [
  "docker-compose-generator",
  "docker-compose-validator",
  "docker-compose-production-configuration-generator",
  "docker-compose-analyzer",
];
const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
const APP_PARTS = ["spring", "node", "python", "fastapi", "django", "laravel", "generic"];

export const stackSpecial: Record<string, DockerTool> = {
  "ollama-qwen-stack-generator": mk({
    kh: "កម្មវិធីបង្កើត Stack Ollama + Qwen សម្រាប់ Docker Compose",
    ov: [
      "Generates a Docker Compose file for Ollama with an Open WebUI front end and a one-shot service that pulls a Qwen model into the persistent models volume. CPU only by default; the file explains how to add an NVIDIA GPU.",
      "បង្កើតឯកសារ Docker Compose សម្រាប់ Ollama ជាមួយ Open WebUI និងសេវាមួយដងដែលទាញម៉ូដែល Qwen ចូល volume ម៉ូដែលអចិន្ត្រៃយ៍។ CPU តែប៉ុណ្ណោះជាលំនាំដើម៖ ឯកសារពន្យល់របៀបបន្ថែម GPU NVIDIA។",
    ],
    use: ["Use it for a private local chat model on your own machine.", "ប្រើសម្រាប់ម៉ូដែលជជែកក្នុងម៉ាស៊ីនឯកជននៅលើកុំព្យូទ័ររបស់អ្នក។"],
    lim: limit(
      "Model sizes are large (several GB) and need enough RAM: this page cannot check your hardware or that the model tag exists in the Ollama library. The first pull needs internet access.",
      "ម៉ូដែលមានទំហំធំ (ច្រើន GB) ហើយត្រូវការ RAM គ្រប់គ្រាន់៖ ទំព័រនេះមិនអាចពិនិត្យផ្នែករឹងរបស់អ្នក ឬថា tag ម៉ូដែលមាននៅក្នុងបណ្ណាល័យ Ollama ទេ។ ការទាញលើកដំបូងត្រូវការអ៊ីនធឺណិត។",
      ["generated"],
    ),
    input: false,
    opts: [
      ...stackOptions,
      tx("model", "qwen2.5:7b", "Model to pull (name:tag).", "ម៉ូដែលដែលត្រូវទាញ (name:tag)។"),
      bo("webui", true, "Include Open WebUI.", "រួមបញ្ចូល Open WebUI។"),
    ],
    s: [
      { project: "ai", model: "qwen2.5:7b", webui: true },
      { ...SAMPLE_B, model: "qwen2.5:1.5b", webui: false },
    ],
    rel: REL,
    refs: ["compose-spec", "compose-file", "volumes"],
    run: (o) => {
      const so = readStack(o);
      const model = (o.str("model", "qwen2.5:7b") ?? "").trim();
      if (!/^[a-z0-9][a-z0-9._-]*(?::[A-Za-z0-9._-]+)?$/.test(model)) fail("badInput", { message: "model: use the form name:tag" });
      const b = buildStack(["ollama", ...(o.bool("webui", true) ? ["open-webui"] : [])], so);
      b.services["ollama-pull"] = {
        image: (b.services.ollama as Json).image,
        entrypoint: ["ollama", "pull", model],
        environment: { OLLAMA_HOST: "http://ollama:11434" },
        depends_on: { ollama: { condition: so.healthchecks ? "service_healthy" : "service_started" } },
        restart: "no",
      };
      b.notes.push(
        `the ollama-pull service downloads ${model} once and then exits; list models with: docker compose exec ollama ollama list`,
      );
      return out(stackCompose("Ollama + Qwen stack", b, so), "compose.yaml", { services: Object.keys(b.services).length });
    },
  }),
  "harbor-stack-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Harbor សម្រាប់ Docker Compose",
    ov: [
      "Harbor is installed by its own installer, which generates the Docker Compose file from harbor.yml: this tool writes a harbor.yml (hostname, HTTP or HTTPS, data volume, optional Trivy scanner) with placeholder passwords you must change, and the commands of the official offline installer. It does not invent a compose file for Harbor.",
      "Harbor ត្រូវបានដំឡើងដោយកម្មវិធីដំឡើងផ្ទាល់ខ្លួនដែលបង្កើតឯកសារ Docker Compose ពី harbor.yml៖ ឧបករណ៍នេះសរសេរ harbor.yml (hostname HTTP ឬ HTTPS volume ទិន្នន័យ កម្មវិធីស្កេន Trivy ជាជម្រើស) ជាមួយកន្លែងដាក់ពាក្យសម្ងាត់ដែលអ្នកត្រូវផ្លាស់ប្តូរ និងពាក្យបញ្ជារបស់កម្មវិធីដំឡើង offline ផ្លូវការ។ វាមិនប្រឌិតឯកសារ compose សម្រាប់ Harbor ទេ។",
    ],
    use: [
      "Use it to prepare a private registry with a web UI, projects, roles and vulnerability scanning.",
      "ប្រើដើម្បីរៀបចំ registry ឯកជនដែលមាន UI គេហទំព័រ គម្រោង តួនាទី និងការស្កេនភាពងាយរងគ្រោះ។",
    ],
    lim: limit(
      "The harbor.yml keys follow the layout of the v2.x template: compare with harbor.yml.tmpl of the release you download. Passwords are placeholders and the installer refuses nothing: you must set strong ones. A real domain and a certificate are needed for HTTPS.",
      "កូនសោ harbor.yml តាមប្លង់នៃគំរូ v2.x៖ សូមប្រៀបធៀបជាមួយ harbor.yml.tmpl នៃកំណែដែលអ្នកទាញយក។ ពាក្យសម្ងាត់ជាកន្លែងដាក់ ហើយកម្មវិធីដំឡើងមិនបដិសេធអ្វីទេ៖ អ្នកត្រូវកំណត់ពាក្យសម្ងាត់ខ្លាំង។ HTTPS ត្រូវការដែន និងវិញ្ញាបនបត្រពិត។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      tx(
        "hostname",
        "registry.example.com",
        "Host name clients use (not localhost or an IP for production).",
        "ឈ្មោះម៉ាស៊ីនដែលអតិថិជនប្រើ (មិនមែន localhost ឬ IP សម្រាប់ផលិតកម្ម)។",
      ),
      bo("https", true, "Serve HTTPS with a certificate (recommended).", "ផ្តល់ HTTPS ជាមួយវិញ្ញាបនបត្រ (ណែនាំ)។"),
      nu("httpPort", 80, 1, 65535, "HTTP port.", "ច្រក HTTP។"),
      nu("httpsPort", 443, 1, 65535, "HTTPS port.", "ច្រក HTTPS។"),
      tx("certificate", "/etc/harbor/certs/registry.crt", "Certificate path on the host.", "ផ្លូវវិញ្ញាបនបត្រលើម៉ាស៊ីន។"),
      tx(
        "privateKey",
        "/etc/harbor/certs/registry.key",
        "Private key path on the host (the key is never read here).",
        "ផ្លូវសោឯកជនលើម៉ាស៊ីន (សោមិនត្រូវបានអានទីនេះទេ)។",
      ),
      tx("dataVolume", "/data/harbor", "Folder for registry data.", "ថតសម្រាប់ទិន្នន័យ registry។"),
      bo("trivy", true, "Install the Trivy vulnerability scanner.", "ដំឡើងកម្មវិធីស្កេនភាពងាយរងគ្រោះ Trivy។"),
      tx("version", "v2.11.1", "Harbor release to download.", "កំណែ Harbor ដែលត្រូវទាញយក។"),
    ],
    s: [
      { hostname: "registry.example.com", https: true, httpPort: 80, httpsPort: 443, trivy: true, version: "v2.11.1" },
      { hostname: "harbor.lan", https: false, httpPort: 8080, trivy: false, dataVolume: "/srv/harbor", version: "v2.11.1" },
    ],
    rel: ["docker-registry-configuration-generator", "private-docker-registry-setup-generator", "harbor-configuration-generator"],
    refs: ["docker-hub", "oci-distribution-spec", "engine-security"],
    run: (o) => {
      const host = (o.str("hostname", "") ?? "").trim();
      if (!/^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/.test(host))
        fail("badInput", { message: "hostname is not a valid host name" });
      const https = o.bool("https", true);
      const path = (k: string, d: string): string => {
        const v = (o.str(k, d) ?? "").trim();
        if (!/^[\w./:\\-]+$/.test(v) || v.includes("..")) fail("badInput", { message: `${k}: letters, digits and / . _ - : only` });
        return v;
      };
      const version = (o.str("version", "v2.11.1") ?? "").trim();
      if (!/^v\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?$/.test(version)) fail("badInput", { message: "version: use the form v2.11.1" });
      const trivy = o.bool("trivy", true);
      const y = harborYml({
        hostname: host,
        https,
        httpPort: o.int("httpPort", 80, 1, 65535),
        httpsPort: o.int("httpsPort", 443, 1, 65535),
        certificate: path("certificate", "/etc/harbor/certs/registry.crt"),
        privateKey: path("privateKey", "/etc/harbor/certs/registry.key"),
        dataVolume: path("dataVolume", "/data/harbor"),
        externalUrl: "",
      });
      const cmds = [
        pick([
          `# 1) download the offline installer and its signature from the Harbor releases page (https://github.com/goharbor/harbor/releases) for ${version}, then verify the checksum or signature`,
          `# 1) ទាញយកកម្មវិធីដំឡើងក្រៅបណ្ដាញកំណែ ${version} និងហត្ថលេខាពីទំព័រចេញផ្សាយ Harbor (https://github.com/goharbor/harbor/releases) រួចផ្ទៀងផ្ទាត់ checksum ឬហត្ថលេខា`,
        ]),
        `# 2) ${pick(["extract it:", "ពន្លាឯកសារ៖"])}    tar xzf harbor-offline-installer-${version}.tgz && cd harbor`,
        pick([
          "# 3) put the file above in this folder as harbor.yml and set both passwords",
          "# 3) ដាក់ឯកសារខាងលើក្នុងថតនេះដោយប្រើឈ្មោះ harbor.yml ហើយកំណត់ពាក្យសម្ងាត់ទាំងពីរ",
        ]),
        https
          ? pick([
              "# 4) place the certificate and key at the paths above (readable only by root)",
              "# 4) ដាក់វិញ្ញាបនបត្រ និងសោតាមផ្លូវខាងលើ (មានតែ root ដែលអាចអានបាន)",
            ])
          : pick([
              "# 4) HTTP only: clients need insecure-registries in daemon.json; prefer HTTPS for anything beyond a lab",
              "# 4) សម្រាប់ HTTP តែប៉ុណ្ណោះ ម៉ាស៊ីនភ្ញៀវត្រូវការ insecure-registries ក្នុង daemon.json។ ប្រើ HTTPS សម្រាប់បរិស្ថានក្រៅពីការសាកល្បង",
            ]),
        `# 5) ${pick(["generate the compose file and start:", "បង្កើតឯកសារ Compose រួចចាប់ផ្តើម៖"])}  sudo ./install.sh${trivy ? " --with-trivy" : ""}`,
        `# 6) ${pick(["later:", "ពេលក្រោយ៖"])}  docker compose -f docker-compose.yml down / up -d   ${pick(["(inside the harbor folder)", "(ក្នុងថត harbor)"])}`,
      ];
      return out([...y, "", ...cmds].join("\n"), "harbor.yml");
    },
  }),
  "microservices-stack-generator": mk({
    kh: "កម្មវិធីបង្កើត Stack Microservices សម្រាប់ Docker Compose",
    ov: [
      "Generates a Docker Compose file for several microservices (one per line, name or name:port): each is built from ./services/NAME on a private network and reaches the shared database, Redis and message broker you select, and an Nginx gateway is the only service with a published port.",
      "បង្កើតឯកសារ Docker Compose សម្រាប់ microservices ច្រើន (មួយក្នុងមួយបន្ទាត់ ឈ្មោះ ឬ ឈ្មោះ:ច្រក)៖ នីមួយៗត្រូវបាន build ពី ./services/NAME លើបណ្តាញឯកជន ហើយទៅដល់មូលដ្ឋានទិន្នន័យ Redis និង message broker ដែលបានជ្រើសរើស ហើយ gateway Nginx ជាសេវាតែមួយគត់ដែលមានច្រកបោះពុម្ព។",
    ],
    use: [
      "Use it as the skeleton of a multi-service system you will split and deploy.",
      "ប្រើជាគ្រោងនៃប្រព័ន្ធសេវាច្រើនដែលអ្នកនឹងបំបែក និងដាក់ពង្រាយ។",
    ],
    lim: limit(
      "All services share one database here for simplicity: a real microservice design usually gives each service its own. The Nginx routes (./nginx/default.conf) are yours to write.",
      "សេវាទាំងអស់ចែករំលែកមូលដ្ឋានទិន្នន័យតែមួយទីនេះដើម្បីឲ្យងាយ៖ ការរចនា microservice ពិតជាធម្មតាផ្តល់មួយក្នុងមួយសេវា។ ផ្លូវ Nginx (./nginx/default.conf) ជារបស់អ្នកដែលត្រូវសរសេរ។",
      ["generated"],
    ),
    input: false,
    opts: [
      ...stackOptions,
      ta(
        "services",
        "Services, one per line: name or name:port (default port 8080).",
        "សេវា មួយក្នុងមួយបន្ទាត់៖ ឈ្មោះ ឬ ឈ្មោះ:ច្រក (ច្រកលំនាំដើម 8080)។",
        "users\norders:8081\npayments:8082",
      ),
      bo("postgres", true, "Include PostgreSQL.", "រួមបញ្ចូល PostgreSQL។"),
      bo("redis", true, "Include Redis.", "រួមបញ្ចូល Redis។"),
      bo("rabbitmq", false, "Include RabbitMQ.", "រួមបញ្ចូល RabbitMQ។"),
    ],
    s: [
      { project: "shop", services: "users\norders:8081\npayments:8082", postgres: true, redis: true, rabbitmq: false },
      { ...SAMPLE_B, services: "api", postgres: false, redis: false, rabbitmq: true },
    ],
    rel: REL,
    refs: ["compose-spec", "networking", "compose-file"],
    run: (o) => {
      const so = readStack(o);
      const svcs = lines(o.str("services", "") ?? "").map((l) => {
        const m = /^([a-z][a-z0-9-]{0,30})(?::(\d{1,5}))?$/.exec(l);
        if (!m || (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 65535)))
          fail("badInput", { message: `bad service "${l.slice(0, 40)}" (name or name:port; lower case letters, digits and -)` });
        return { name: m[1], port: m[2] ?? "8080" };
      });
      if (svcs.length === 0) fail("emptyInput", { name: "service" });
      if (svcs.length > 20) fail("tooManyItems", { max: 20 });
      if (new Set(svcs.map((s) => s.name)).size !== svcs.length) fail("badInput", { message: "service names must be unique" });
      const infra = [
        ...(o.bool("postgres", true) ? ["postgres"] : []),
        ...(o.bool("redis", true) ? ["redis"] : []),
        ...(o.bool("rabbitmq", false) ? ["rabbitmq"] : []),
      ];
      if (svcs.some((s) => infra.includes(s.name) || s.name === "gateway"))
        fail("badInput", { message: "a service name collides with postgres, redis, rabbitmq or gateway" });
      const b = buildStack(infra, { ...so, publish: "none" });
      const cond = so.healthchecks ? "service_healthy" : "service_started";
      for (const s of svcs) {
        const svc: Json = {
          build: { context: `./services/${s.name}` },
          environment: {
            PORT: s.port,
            ...(infra.includes("postgres") ? { DB_HOST: "postgres", DB_NAME: so.dbName, DB_USER: so.dbUser } : {}),
            ...(infra.includes("redis") ? { REDIS_HOST: "redis" } : {}),
            ...(infra.includes("rabbitmq") ? { RABBITMQ_HOST: "rabbitmq" } : {}),
          },
          restart: so.restart,
          depends_on: Object.fromEntries(infra.map((i) => [i, { condition: cond }])),
        };
        if (infra.includes("postgres")) {
          if (so.secrets === "file") {
            (svc.environment as Json).DB_PASSWORD_FILE = "/run/secrets/postgres_password";
            svc.secrets = ["postgres_password"];
          } else {
            (svc.environment as Json).DB_PASSWORD = "${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in .env}";
            b.vars.POSTGRES_PASSWORD ??= "change-me";
          }
        }
        if (svc.restart === "no") delete svc.restart;
        if (Object.keys(svc.depends_on as Json).length === 0) delete svc.depends_on;
        b.services[s.name] = svc;
      }
      b.services.gateway = {
        image: "nginx:1.27-alpine",
        ports: so.publish === "none" ? [] : [so.publish === "loopback" ? "127.0.0.1:8080:80" : "8080:80"],
        volumes: ["./nginx/default.conf:/etc/nginx/conf.d/default.conf:ro"],
        depends_on: Object.fromEntries(svcs.map((s) => [s.name, { condition: "service_started" }])),
        ...(so.restart !== "no" ? { restart: so.restart } : {}),
      };
      if ((b.services.gateway.ports as unknown[]).length === 0) delete b.services.gateway.ports;
      b.notes.push(
        `create ./nginx/default.conf with one location per service, for example: location /${svcs[0].name}/ { proxy_pass http://${svcs[0].name}:${svcs[0].port}/; }`,
      );
      return out(stackCompose("Microservices stack", b, so), "compose.yaml", { services: Object.keys(b.services).length });
    },
  }),
  "custom-multi-service-stack-generator": mk({
    kh: "កម្មវិធីបង្កើត Stack សេវាច្រើនផ្ទាល់ខ្លួនសម្រាប់ Docker Compose",
    ov: [
      "Builds a Docker Compose file from the building blocks you list, one per line (postgres, redis, kafka, grafana, spring, next and others: see the list in the message when a name is unknown), with the same pinned images, healthchecks, loopback ports and secret handling as the ready-made stacks. Conflicting blocks, such as two application types, are refused.",
      "បង្កើតឯកសារ Docker Compose ពីប្លុកសាងសង់ដែលអ្នករាយ មួយក្នុងមួយបន្ទាត់ (postgres redis kafka grafana spring next និងផ្សេងទៀត៖ មើលបញ្ជីក្នុងសារពេលឈ្មោះមិនស្គាល់) ជាមួយរូបភាពខ្ទាស់ healthcheck ច្រក loopback និងការគ្រប់គ្រងសម្ងាត់ដូច stack ដែលរួចរាល់។ ប្លុកដែលប៉ះទង្គិចគ្នា ដូចជាប្រភេទកម្មវិធីពីរ ត្រូវបានបដិសេធ។",
    ],
    use: ["Use it when none of the ready-made stacks matches your combination.", "ប្រើពេលគ្មាន stack ដែលរួចរាល់ណាត្រូវនឹងការបន្សំរបស់អ្នក។"],
    lim: limit(
      "Blocks are not added automatically: a block that needs another (wordpress needs mysql, kibana needs elasticsearch) is reported as a note when it is missing. Some blocks need config files you create (prometheus, haproxy, nginx).",
      "ប្លុកមិនត្រូវបានបន្ថែមដោយស្វ័យប្រវត្តិទេ៖ ប្លុកដែលត្រូវការប្លុកមួយទៀត (wordpress ត្រូវការ mysql kibana ត្រូវការ elasticsearch) ត្រូវបានរាយការណ៍ជាកំណត់ត្រាពេលបាត់។ ប្លុកខ្លះត្រូវការឯកសារកំណត់ដែលអ្នកបង្កើត (prometheus haproxy nginx)។",
      ["generated"],
    ),
    input: false,
    opts: [...stackOptions, ta("blocks", "Building blocks, one per line.", "ប្លុកសាងសង់ មួយក្នុងមួយបន្ទាត់។", "postgres\nredis\nfastapi")],
    s: [
      { project: "demo", blocks: "postgres\nredis\nfastapi" },
      { ...SAMPLE_B, blocks: "prometheus\ngrafana\nloki" },
    ],
    rel: REL,
    refs: ["compose-spec", "compose-file", "compose-env"],
    run: (o) => {
      const so = readStack(o);
      const blocks = [...new Set(lines(o.str("blocks", "") ?? "").map((l) => l.toLowerCase()))];
      if (blocks.length === 0) fail("emptyInput", { name: "block" });
      if (blocks.length > 30) fail("tooManyItems", { max: 30 });
      const unknown = blocks.filter((b) => !Object.hasOwn(PARTS, b));
      if (unknown.length)
        fail("badInput", { message: `unknown block ${unknown.slice(0, 3).join(", ")}. Known: ${Object.keys(PARTS).join(", ")}` });
      const apps = blocks.filter((b) => APP_PARTS.includes(b));
      if (apps.length > 1)
        fail("badInput", { message: `${apps.join(" and ")} all define the service "app": choose one application block` });
      if (blocks.includes("kafka") && blocks.includes("kafka-kraft"))
        fail("badInput", { message: "kafka and kafka-kraft both define the service kafka" });
      const own = blocks.filter((b) => ["sonarqube", "keycloak", "kong"].includes(b));
      if (own.length > 1 || (own.length === 1 && blocks.includes("postgres")))
        fail("badInput", {
          message: `${own.join(", ")} bring their own PostgreSQL service: do not combine them with each other or with postgres`,
        });
      const NEED: Record<string, string[]> = {
        wordpress: ["mysql"],
        phpmyadmin: ["mysql"],
        pgadmin: ["postgres"],
        pgbouncer: ["postgres"],
        redisinsight: ["redis"],
        mongoexpress: ["mongodb"],
        kibana: ["elasticsearch"],
        "kafka-ui": ["kafka"],
        "open-webui": ["ollama"],
        grafana: [],
        next: [],
      };
      const b = buildStack(blocks, so);
      for (const [k, need] of Object.entries(NEED))
        if (blocks.includes(k)) for (const n of need) if (!blocks.includes(n)) b.notes.push(`${k} expects ${n}, which is not in the list`);
      return out(stackCompose("Custom multi-service stack", b, so), "compose.yaml", { services: Object.keys(b.services).length });
    },
  }),
};
