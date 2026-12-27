/* Docker Tools: Compose generators (service, network, volume, environment, secrets, config, healthcheck, restart, resources, ports, profiles, override and production/development/testing configurations). Every output is a complete Compose file that the shared parser re-reads in the tests. (part 2 of 3) */
import { isSecretName, parseDuration, parseSize, requireText, unique, type Json } from "../core/docker-common";
import { parsePort } from "../core/compose";
import { fail } from "../core/errors";
import { limit, mk, nu, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { REFS, GEN, svcName, imageOpt, lines, name, doc, text, kv, ok, composeHealth } from "./compose-gen-p1";

export const composeGeneratorsPart1: Record<string, DockerTool> = {
  "docker-compose-service-generator": mk({
    kh: "កម្មវិធីបង្កើតសេវា Docker Compose",
    ov: [
      "Builds a Compose service from plain fields: image, ports, environment, volumes (named volumes are declared for you), restart policy, command, dependencies and networks.",
      "បង្កើតសេវា Compose ពីវាលធម្មតា៖ រូបភាព ច្រក បរិស្ថាន volume (volume ដែលមានឈ្មោះត្រូវបានប្រកាសឲ្យអ្នក) គោលនយោបាយចាប់ផ្តើមឡើងវិញ ពាក្យបញ្ជា dependency និងបណ្តាញ។",
    ],
    use: [
      "Use it to add a correct service block to an existing stack or to start a new file.",
      "ប្រើដើម្បីបន្ថែមប្លុកសេវាត្រឹមត្រូវទៅ stack ដែលមានស្រាប់ ឬចាប់ផ្តើមឯកសារថ្មី។",
    ],
    lim: GEN,
    input: false,
    opts: [
      svcName,
      imageOpt,
      ta("ports", "Port mappings, one per line (8080:80).", "ការផ្គូផ្គងច្រក មួយក្នុងមួយបន្ទាត់ (8080:80)។"),
      ta(
        "environment",
        "KEY=value lines. Secret-looking names become ${NAME:?} references instead of values.",
        "បន្ទាត់ KEY=value។ ឈ្មោះដែលមើលទៅដូចព័ត៌មានសម្ងាត់ក្លាយជាការយោង ${NAME:?} ជំនួសតម្លៃ។",
      ),
      ta(
        "volumes",
        "Volumes, one per line (data:/var/lib/data or ./conf:/etc/conf:ro).",
        "volume មួយក្នុងមួយបន្ទាត់ (data:/var/lib/data ឬ ./conf:/etc/conf:ro)។",
      ),
      se("restart", ["no", "always", "unless-stopped", "on-failure"], "unless-stopped", "Restart policy.", "គោលនយោបាយចាប់ផ្តើមឡើងវិញ។"),
      tx("command", "", "Override the image command (words separated by spaces).", "ជំនួសពាក្យបញ្ជារូបភាព (ពាក្យបំបែកដោយចន្លោះ)។"),
      tx(
        "dependsOn",
        "",
        "Services this one depends on, separated by commas (they are added as empty placeholders when missing).",
        "សេវាដែលសេវានេះពឹងផ្អែក បំបែកដោយសញ្ញាក្បៀស (ពួកវាត្រូវបានបន្ថែមជាកន្លែងដាក់ទទេប្រសិនបើបាត់)។",
      ),
    ],
    s: [
      { service: "web", image: "nginx:1.27-alpine", ports: "8080:80", volumes: "./html:/usr/share/nginx/html:ro" },
      {
        service: "api",
        image: "ghcr.io/example/api:1.4.0",
        ports: "127.0.0.1:3000:3000",
        environment: "LOG_LEVEL=info\nDB_PASSWORD=real-secret",
        volumes: "api-data:/data",
        dependsOn: "db",
      },
    ],
    rel: ["docker-compose-generator", "docker-compose-editor", "docker-compose-health-check-generator"],
    refs: REFS,
    run: (o) => {
      const n = name(o);
      const s: Json = { image: (o.str("image", "nginx") ?? "nginx").trim() };
      const cmd = (o.str("command", "") ?? "").trim();
      if (cmd) s.command = cmd.split(/\s+/);
      const env: Json = {};
      for (const l of lines(o.str("environment", ""))) {
        const [k, v] = kv(l);
        env[k] = isSecretName(k) ? `\${${k}:?set ${k} in .env}` : v;
      }
      if (Object.keys(env).length) s.environment = env;
      const ports = lines(o.str("ports", ""));
      for (const p of ports) if (!parsePort(p)) fail("badInput", { message: `bad port ${p.slice(0, 30)}` });
      if (ports.length) s.ports = ports;
      const vols = lines(o.str("volumes", ""));
      if (vols.length) s.volumes = vols;
      const r = o.str("restart", "unless-stopped") ?? "unless-stopped";
      if (r !== "no") s.restart = r;
      const dep = (o.str("dependsOn", "") ?? "").split(/[\s,]+/).filter(Boolean);
      const services: Json = { [n]: s };
      if (dep.length) {
        s.depends_on = dep;
        for (const d of dep) services[d] = { image: `REPLACE_WITH_${d.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_IMAGE` };
      }
      const named = unique(vols.map((v) => v.split(":")[0]).filter((v) => v !== "" && !/^[./~]|^[A-Za-z]:[\\/]|\//.test(v)));
      return out(text(ok(doc(services, named.length ? { volumes: Object.fromEntries(named.map((v) => [v, {}])) } : {}))), "compose.yaml");
    },
  }),
  "docker-compose-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញ Docker Compose",
    ov: [
      "Generates the networks section of a Compose file from lines such as backend internal subnet=172.28.0.0/16, with driver, internal, attachable, subnet, gateway and external options, plus a service attached to every network.",
      "បង្កើតផ្នែកបណ្តាញនៃឯកសារ Compose ពីបន្ទាត់ដូចជា backend internal subnet=172.28.0.0/16 ជាមួយជម្រើស driver internal attachable subnet gateway និង external បូកសេវាមួយដែលភ្ជាប់ទៅគ្រប់បណ្តាញ។",
    ],
    use: [
      "Use it to isolate tiers (frontend, backend, database) so only the services that must talk can.",
      "ប្រើដើម្បីញែកថ្នាក់ (frontend backend database) ដើម្បីឲ្យមានតែសេវាដែលត្រូវនិយាយគ្នាប៉ុណ្ណោះអាចធ្វើបាន។",
    ],
    lim: limit(
      "Subnets are not checked for overlap with your host or VPN networks; an internal network has no route to the outside, so a service only on it cannot pull data from the internet.",
      "Subnet មិនត្រូវបានពិនិត្យការត្រួតគ្នាជាមួយបណ្តាញម៉ាស៊ីន ឬ VPN របស់អ្នកទេ។ បណ្តាញ internal គ្មានផ្លូវទៅខាងក្រៅ ដូច្នេះសេវាដែលនៅលើវាតែប៉ុណ្ណោះមិនអាចទាញទិន្នន័យពីអ៊ីនធឺណិតបានទេ។",
      ["generated"],
    ),
    opts: [svcName, imageOpt],
    s: [
      { input: "frontend\nbackend internal subnet=172.28.0.0/16", service: "app", image: "ghcr.io/example/app:1.0.0" },
      { input: "shared external name=corp-net\nlab driver=bridge attachable", service: "tool", image: "alpine:3.20" },
    ],
    rel: ["docker-compose-volume-generator", "docker-compose-dependency-visualizer", "docker-compose-service-generator"],
    refs: ["networking", ...REFS],
    run: (o, t) => {
      const nets: Json = {};
      for (const l of lines(requireText(t, "network"))) {
        const w = l.split(/\s+/);
        const n = w[0];
        if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(n)) fail("badInput", { message: `bad network name ${n.slice(0, 30)}` });
        const def: Json = {};
        const ipam: Json = {};
        for (const x of w.slice(1)) {
          const [k, v] = kv(x);
          if (x === "internal") def.internal = true;
          else if (x === "attachable") def.attachable = true;
          else if (x === "external") def.external = true;
          else if (k === "driver") def.driver = v;
          else if (k === "name") def.name = v;
          else if (k === "subnet" || k === "gateway") {
            ipam.config ??= [{}];
            (ipam.config as Json[])[0][k] = v;
          } else fail("badInput", { message: `unknown network option ${k}` });
        }
        if (Object.keys(ipam).length) def.ipam = ipam;
        nets[n] = def;
      }
      const names = Object.keys(nets);
      if (names.length === 0) fail("emptyInput", { name: "network" });
      return out(
        text(
          ok(doc({ [name(o)]: { image: (o.str("image", "alpine:3.20") ?? "alpine:3.20").trim(), networks: names } }, { networks: nets })),
        ),
        "compose.yaml",
      );
    },
  }),
  "docker-compose-volume-generator": mk({
    kh: "កម្មវិធីបង្កើត Volume Docker Compose",
    ov: [
      "Generates volume definitions and the matching mounts: local named volumes, bind mounts, NFS (type nfs with addr and device), tmpfs with a size, and external volumes, with a service that mounts each one.",
      "បង្កើតនិយមន័យ volume និងការម៉ោនដែលត្រូវគ្នា៖ volume មានឈ្មោះក្នុងមូលដ្ឋាន bind mount NFS (type nfs ជាមួយ addr និង device) tmpfs ជាមួយទំហំ និង volume ខាងក្រៅ ជាមួយសេវាដែលម៉ោនវានីមួយៗ។",
    ],
    use: [
      "Use it to get the volume syntax right for persistence, shared storage or scratch space.",
      "ប្រើដើម្បីទទួលបានវាក្យសម្ព័ន្ធ volume ត្រឹមត្រូវសម្រាប់ការរក្សាទុក ទំហំផ្ទុកចែករំលែក ឬទំហំទុកបណ្តោះអាសន្ន។",
    ],
    lim: limit(
      "Bind-mount host paths must exist and be shared with Docker (Docker Desktop shares only some folders; use /c/Users/... or WSL paths on Windows). Deleting a named volume deletes its data: back it up first.",
      "ផ្លូវម៉ាស៊ីនរបស់ bind mount ត្រូវតែមាន ហើយចែករំលែកជាមួយ Docker (Docker Desktop ចែករំលែកតែថតខ្លះ៖ ប្រើ /c/Users/... ឬផ្លូវ WSL លើ Windows)។ ការលុប volume មានឈ្មោះលុបទិន្នន័យរបស់វា៖ សូមបម្រុងទុកជាមុន។",
      ["generated"],
    ),
    opts: [svcName, imageOpt],
    s: [
      { input: "data local\nlogs tmpfs size=64m\nconf bind path=./conf ro", service: "app", image: "nginx:1.27-alpine" },
      {
        input: "shared nfs addr=10.0.0.5 device=:/exports/shared\nbackup external name=prod-backup",
        service: "worker",
        image: "alpine:3.20",
      },
    ],
    rel: ["docker-compose-network-generator", "docker-container-mount-inspector", "docker-compose-service-generator"],
    refs: ["volumes", "bind-mounts", "tmpfs", ...REFS],
    run: (o, t) => {
      const vols: Json = {};
      const mounts: unknown[] = [];
      for (const l of lines(requireText(t, "volume"))) {
        const w = l.split(/\s+/);
        const n = w[0];
        const type = w[1] ?? "local";
        const opt = Object.fromEntries(w.slice(2).map(kv));
        const ro = w.includes("ro");
        if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(n)) fail("badInput", { message: `bad volume name ${n.slice(0, 30)}` });
        const target = `/mnt/${n}`;
        if (type === "local") {
          vols[n] = {};
          mounts.push(`${n}:${target}${ro ? ":ro" : ""}`);
        } else if (type === "external") {
          vols[n] = { external: true, ...(opt.name ? { name: opt.name } : {}) };
          mounts.push(`${n}:${target}${ro ? ":ro" : ""}`);
        } else if (type === "nfs") {
          if (!opt.addr || !opt.device) fail("badInput", { message: `${n}: nfs needs addr= and device=` });
          vols[n] = { driver: "local", driver_opts: { type: "nfs", o: `addr=${opt.addr},rw,nfsvers=4`, device: opt.device } };
          mounts.push(`${n}:${target}${ro ? ":ro" : ""}`);
        } else if (type === "tmpfs") {
          if (opt.size && parseSize(opt.size) === null) fail("badInput", { message: `${n}: bad size` });
          mounts.push({ type: "tmpfs", target, ...(opt.size ? { tmpfs: { size: parseSize(opt.size) } } : {}) });
        } else if (type === "bind") {
          if (!opt.path) fail("badInput", { message: `${n}: bind needs path=` });
          mounts.push(`${opt.path}:${target}${ro ? ":ro" : ""}`);
        } else fail("badInput", { message: `${n}: unknown type ${type} (local, bind, nfs, tmpfs, external)` });
      }
      if (mounts.length === 0) fail("emptyInput", { name: "volume" });
      return out(
        text(
          ok(
            doc(
              { [name(o)]: { image: (o.str("image", "alpine:3.20") ?? "alpine:3.20").trim(), volumes: mounts } },
              Object.keys(vols).length ? { volumes: vols } : {},
            ),
          ),
        ),
        "compose.yaml",
      );
    },
  }),
  "docker-compose-environment-generator": mk({
    kh: "កម្មវិធីបង្កើតបរិស្ថាន Docker Compose",
    ov: [
      "Turns KEY=value lines into the environment part of a Compose service in your chosen style: inline map, env_file, or ${VAR} interpolation from .env, and writes the matching .env.example. Names that look like secrets never get a value in the compose file.",
      "បម្លែងបន្ទាត់ KEY=value ទៅជាផ្នែកបរិស្ថាននៃសេវា Compose តាមរចនាប័ទ្មដែលអ្នកជ្រើស៖ map ក្នុងបន្ទាត់ env_file ឬការបញ្ចូល ${VAR} ពី .env ហើយសរសេរ .env.example ដែលត្រូវគ្នា។ ឈ្មោះដែលមើលទៅដូចព័ត៌មានសម្ងាត់មិនដែលទទួលតម្លៃក្នុងឯកសារ compose ទេ។",
    ],
    use: [
      "Use it to keep configuration out of the compose file and secrets out of version control.",
      "ប្រើដើម្បីរក្សាការកំណត់រចនាសម្ព័ន្ធនៅក្រៅឯកសារ compose និងព័ត៌មានសម្ងាត់នៅក្រៅការគ្រប់គ្រងកំណែ។",
    ],
    lim: limit(
      "Values you type for secret-looking names are discarded on purpose. The output is not validated against what the application reads.",
      "តម្លៃដែលអ្នកវាយសម្រាប់ឈ្មោះដែលមើលទៅដូចព័ត៌មានសម្ងាត់ត្រូវបានបោះចោលដោយចេតនា។ លទ្ធផលមិនត្រូវបានផ្ទៀងផ្ទាត់នឹងអ្វីដែលកម្មវិធីអានទេ។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    opts: [
      svcName,
      imageOpt,
      se(
        "style",
        ["inline", "env_file", "interpolation"],
        "interpolation",
        "inline: values in the file; env_file: a file reference; interpolation: ${VAR} read from .env.",
        "inline៖ តម្លៃក្នុងឯកសារ env_file៖ ឯកសារយោង interpolation៖ ${VAR} អានពី .env។",
      ),
    ],
    s: [
      { input: "APP_ENV=production\nLOG_LEVEL=info\nDB_PASSWORD=do-not-keep", service: "api", image: "ghcr.io/example/api:1.0.0" },
      { input: "A=1\nB=2", service: "worker", image: "alpine:3.20", style: "env_file" },
    ],
    rel: [
      "docker-compose-environment-variable-extractor",
      "docker-compose-environment-variable-validator",
      "docker-compose-secrets-generator",
    ],
    refs: ["compose-env", ...REFS],
    run: (o, t) => {
      const pairs = lines(requireText(t, "KEY=value")).map(kv);
      for (const [k] of pairs)
        if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(k)) fail("badInput", { message: `bad variable name ${k.slice(0, 30)}` });
      const style = o.str("style", "interpolation") ?? "interpolation";
      const n = name(o);
      const s: Json = { image: (o.str("image", "alpine:3.20") ?? "alpine:3.20").trim() };
      const example: string[] = [];
      if (style === "env_file") {
        s.env_file = ["./.env"];
        pairs.forEach(([k, v]) => example.push(`${k}=${isSecretName(k) ? "change-me" : v}`));
      } else {
        const env: Json = {};
        for (const [k, v] of pairs) {
          if (style === "inline" && !isSecretName(k)) env[k] = v;
          else {
            env[k] = isSecretName(k) ? `\${${k}:?set ${k} in .env}` : `\${${k}:-${v}}`;
            example.push(`${k}=${isSecretName(k) ? "change-me" : v}`);
          }
        }
        s.environment = env;
        if (style === "inline") pairs.filter(([k]) => isSecretName(k)).forEach(([k]) => example.push(`${k}=change-me`));
      }
      return out(
        `${text(doc({ [n]: s }))}\n# ---- .env.example (never commit the real .env) ----\n${example.map((l) => `# ${l}`).join("\n")}\n`,
        "compose.yaml",
        { variables: pairs.length },
      );
    },
  }),
  "docker-compose-secrets-generator": mk({
    kh: "កម្មវិធីបង្កើត Secrets Docker Compose",
    ov: [
      "Generates a Compose file that uses file-based secrets (mounted at /run/secrets/NAME) for the names you list, sets the *_FILE environment variable convention, and prints commands for bash and PowerShell that create each secret file with a random value and restrictive permissions. No secret value is ever written into the compose file.",
      "បង្កើតឯកសារ Compose ដែលប្រើ secrets ផ្អែកលើឯកសារ (ម៉ោនត្រង់ /run/secrets/NAME) សម្រាប់ឈ្មោះដែលអ្នករាយ កំណត់អនុសញ្ញាអថេរ *_FILE ហើយបោះពុម្ពពាក្យបញ្ជាសម្រាប់ bash និង PowerShell ដែលបង្កើតឯកសារ secret នីមួយៗដោយតម្លៃចៃដន្យ និងសិទ្ធិតឹងរ៉ឹង។ គ្មានតម្លៃសម្ងាត់ណាត្រូវបានសរសេរក្នុងឯកសារ compose ទេ។",
    ],
    use: [
      "Use it to move database and API passwords out of environment variables.",
      "ប្រើដើម្បីផ្លាស់ទីពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ និង API ចេញពីអថេរបរិស្ថាន។",
    ],
    lim: limit(
      "Only images that read *_FILE variables or a file path (postgres, mysql, mariadb, mongo, grafana...) can use the mounted file; for others read /run/secrets/NAME in your entrypoint. File secrets in plain Compose are bind-mounted files, not encrypted: protect the secrets/ folder and keep it out of git.",
      "មានតែរូបភាពដែលអាន *_FILE ឬផ្លូវឯកសារ (postgres mysql mariadb mongo grafana...) អាចប្រើឯកសារដែលបានម៉ោន។ សម្រាប់ផ្សេងទៀតអាន /run/secrets/NAME ក្នុង entrypoint របស់អ្នក។ secrets ឯកសារក្នុង Compose ធម្មតាជាឯកសារ bind mount មិនមែនអ៊ិនគ្រីបទេ៖ សូមការពារថត secrets/ ហើយរក្សាវាឲ្យនៅក្រៅ git។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    opts: [
      svcName,
      imageOpt,
      tx(
        "fileVariable",
        "POSTGRES_PASSWORD_FILE",
        "Environment variable the image reads for the file path (empty: none).",
        "អថេរបរិស្ថានដែលរូបភាពអានសម្រាប់ផ្លូវឯកសារ (ទទេ៖ គ្មាន)។",
      ),
    ],
    s: [
      { input: "db_password", service: "db", image: "postgres:17", fileVariable: "POSTGRES_PASSWORD_FILE" },
      { input: "api_key\njwt_secret", service: "api", image: "ghcr.io/example/api:1.0.0", fileVariable: "" },
    ],
    rel: [
      "docker-compose-environment-generator",
      "docker-compose-security-analyzer",
      "docker-registry-authentication-configuration-generator",
    ],
    refs: ["compose-secrets", ...REFS],
    run: (o, t) => {
      const names = lines(requireText(t, "secret name"));
      for (const x of names)
        if (!/^[a-z0-9][a-z0-9_.-]*$/.test(x))
          fail("badInput", { message: `secret names are lower-case words, and values are never accepted (${x.slice(0, 20)})` });
      const fv = (o.str("fileVariable", "") ?? "").trim();
      if (fv && !/^[A-Z_][A-Z0-9_]*$/.test(fv)) fail("badInput", { message: "bad file variable" });
      const s: Json = { image: (o.str("image", "alpine:3.20") ?? "alpine:3.20").trim(), secrets: names };
      if (fv) s.environment = { [fv]: `/run/secrets/${names[0]}` };
      const c = doc({ [name(o)]: s }, { secrets: Object.fromEntries(names.map((x) => [x, { file: `./secrets/${x}.txt` }])) });
      const bash = [
        "# bash (Linux, macOS, WSL, Git Bash)",
        "umask 077",
        "mkdir -p secrets",
        ...names.map((x) => `head -c 32 /dev/urandom | base64 | tr -d '\\n' > secrets/${x}.txt`),
        "echo 'secrets/' >> .gitignore",
      ];
      const ps = [
        "# PowerShell (Windows)",
        "New-Item -ItemType Directory -Force secrets | Out-Null",
        ...names.map(
          (x) =>
            `[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]]) | Set-Content -NoNewline secrets/${x}.txt`,
        ),
        "Add-Content .gitignore 'secrets/'",
      ];
      return out(`${text(ok(c))}\n${[...bash, "", ...ps].map((l) => `# ${l}`).join("\n")}\n`, "compose.yaml", { secrets: names.length });
    },
  }),
  "docker-compose-config-generator": mk({
    kh: "កម្មវិធីបង្កើត Config Docker Compose",
    ov: [
      "Generates Compose configs: files or inline content mounted read-only into services (for example nginx.conf), with target path, mode and the service that uses them. Inline content needs Compose 2.23.1 or later.",
      "បង្កើត configs របស់ Compose៖ ឯកសារ ឬមាតិកាក្នុងបន្ទាត់ដែលម៉ោនជា read-only ទៅក្នុងសេវា (ឧទាហរណ៍ nginx.conf) ជាមួយផ្លូវគោលដៅ ម៉ូត និងសេវាដែលប្រើវា។ មាតិកាក្នុងបន្ទាត់ត្រូវការ Compose 2.23.1 ឬថ្មីជាង។",
    ],
    use: [
      "Use it for non-secret configuration files; use secrets for credentials.",
      "ប្រើសម្រាប់ឯកសារកំណត់រចនាសម្ព័ន្ធដែលមិនមែនសម្ងាត់ ប្រើ secrets សម្រាប់ព័ត៌មានសម្ងាត់។",
    ],
    lim: limit(
      "Config files are read from the path on the machine that runs Compose; the content is not checked for the application's syntax.",
      "ឯកសារ config ត្រូវបានអានពីផ្លូវលើម៉ាស៊ីនដែលដំណើរការ Compose ហើយមាតិកាមិនត្រូវបានពិនិត្យតាមវាក្យសម្ព័ន្ធរបស់កម្មវិធីទេ។",
      ["generated"],
    ),
    opts: [
      svcName,
      imageOpt,
      tx("target", "/etc/nginx/conf.d/default.conf", "Path inside the container.", "ផ្លូវក្នុង container។"),
      tx("configName", "app_config", "Name of the config.", "ឈ្មោះ config។"),
      tx(
        "file",
        "./conf/default.conf",
        "Host file path (used when no inline content is given).",
        "ផ្លូវឯកសារម៉ាស៊ីន (ប្រើពេលគ្មានមាតិកាក្នុងបន្ទាត់)។",
      ),
      ta("content", "Inline content (optional).", "មាតិកាក្នុងបន្ទាត់ (ជាជម្រើស)។"),
    ],
    s: [
      { service: "web", image: "nginx:1.27-alpine" },
      {
        service: "web",
        image: "nginx:1.27-alpine",
        content: "server {\n  listen 80;\n  location / { return 200 'ok'; }\n}",
        configName: "nginx_conf",
      },
    ],
    rel: ["docker-compose-secrets-generator", "docker-compose-volume-generator", "docker-compose-service-generator"],
    refs: ["compose-file", ...REFS],
    input: false,
    run: (o) => {
      const cn = name(o, "configName", "app_config");
      const content = o.str("content", "", false, null, 100_000) ?? "";
      const def: Json = content.trim() ? { content } : { file: (o.str("file", "./conf/default.conf") ?? "").trim() };
      return out(
        text(
          ok(
            doc(
              {
                [name(o)]: {
                  image: (o.str("image", "nginx:1.27-alpine") ?? "").trim(),
                  configs: [{ source: cn, target: (o.str("target", "/etc/app.conf") ?? "").trim(), mode: 0o444 }],
                },
              },
              { configs: { [cn]: def } },
            ),
          ),
        ),
        "compose.yaml",
      );
    },
  }),
  "docker-compose-health-check-generator": mk({
    kh: "កម្មវិធីបង្កើត Health Check Docker Compose",
    ov: [
      "Generates a service healthcheck for Compose (test, interval, timeout, retries, start_period) for HTTP, TCP, PostgreSQL, MySQL, Redis or a custom command, plus a dependent service that waits with depends_on: condition: service_healthy.",
      "បង្កើត healthcheck របស់សេវាសម្រាប់ Compose (test interval timeout retries start_period) សម្រាប់ HTTP TCP PostgreSQL MySQL Redis ឬពាក្យបញ្ជាផ្ទាល់ខ្លួន បូកសេវាដែលពឹងផ្អែកដែលរង់ចាំដោយ depends_on: condition: service_healthy។",
    ],
    use: [
      "Use it so dependent services start only after the database or API is really ready.",
      "ប្រើដើម្បីឲ្យសេវាដែលពឹងផ្អែកចាប់ផ្តើមតែក្រោយពេលមូលដ្ឋានទិន្នន័យ ឬ API រួចរាល់ពិតប្រាកដ។",
    ],
    lim: limit(
      "The probe runs inside the container, so its tool (wget, curl, nc, pg_isready...) must exist there. Healthy means the probe passed, not that the application works end to end.",
      "probe រត់ក្នុង container ដូច្នេះឧបករណ៍របស់វា (wget curl nc pg_isready...) ត្រូវតែមានក្នុងនោះ។ Healthy មានន័យថា probe ជោគជ័យ មិនមែនថាកម្មវិធីដំណើរការពីដើមដល់ចប់ទេ។",
      ["generated"],
    ),
    input: false,
    opts: [
      svcName,
      imageOpt,
      se(
        "type",
        ["http-wget", "http-curl", "http-python", "tcp", "pg", "mysql", "redis", "cmd"],
        "http-wget",
        "How to probe.",
        "របៀប probe។",
      ),
      nu("port", 8080, 1, 65535, "Port to probe.", "ច្រកដែលត្រូវ probe។"),
      tx("path", "/health", "HTTP path.", "ផ្លូវ HTTP។"),
      tx("command", "", "Custom command for type cmd.", "ពាក្យបញ្ជាផ្ទាល់ខ្លួនសម្រាប់ប្រភេទ cmd។"),
      tx("interval", "30s", "Time between probes.", "ពេលវេលារវាង probe។"),
      tx("timeout", "3s", "Probe timeout.", "ពេលវេលាអស់ probe។"),
      nu("retries", 3, 1, 20, "Failures before unhealthy.", "ការបរាជ័យមុនមិនមានសុខភាព។"),
      tx("startPeriod", "20s", "Grace period at start.", "រយៈពេលអត់ឱនពេលចាប់ផ្តើម។"),
    ],
    s: [
      { service: "api", image: "ghcr.io/example/api:1.0.0", type: "http-wget", port: 8080, path: "/actuator/health" },
      { service: "db", image: "postgres:17", type: "pg", port: 5432, interval: "10s", retries: 5 },
    ],
    rel: ["dockerfile-health-check-generator", "docker-container-health-check-analyzer", "docker-compose-dependency-analyzer"],
    refs: REFS,
    run: (o) => {
      const d = (n: string, def: string): string => {
        const v = (o.str(n, def) ?? def).trim();
        if (parseDuration(v) === null) fail("badInput", { message: `bad duration ${n}` });
        return v;
      };
      const n = name(o);
      const hc = composeHealth(
        o.str("type", "http-wget") ?? "http-wget",
        o.int("port", 8080, 1, 65535),
        o.str("path", "/health") ?? "/health",
        o.str("command", "") ?? "",
        {
          interval: d("interval", "30s"),
          timeout: d("timeout", "3s"),
          retries: o.int("retries", 3, 1, 20),
          startPeriod: d("startPeriod", "20s"),
        },
      );
      return out(
        text(
          ok(
            doc({
              [n]: { image: (o.str("image", "") ?? "").trim() || "alpine:3.20", healthcheck: hc },
              [`${n}-client`]: {
                image: "alpine:3.20",
                command: ["sh", "-c", "echo started after healthy"],
                depends_on: { [n]: { condition: "service_healthy" } },
              },
            }),
          ),
        ),
        "compose.yaml",
      );
    },
  }),
};
