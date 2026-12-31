/* Docker Tools: Swarm networks, secrets, configs, placement, resources, rolling update, health, topology, analysis, high availability and troubleshooting. Output only. */
import { num, obj, parseInspect, renderFindings, scan, str } from "../core/c-diag";
import { bo, ident, inputD, invalid, items, lim, nu, oneLine, pick, se, shellOpt, tool, tx, type DockerTool } from "../core/c-kit";
import { Script, shq, type Flavor } from "../core/c-script";
import { constraint, readService, serviceOptions } from "../core/c-swarm";
import { parseCompose, servicesOf } from "../core/compose";
import { out } from "../core/spec";

const T = "text/plain";
const REFS = ["swarm", "swarm-secrets", "cli-reference"];
const ext = (f: Flavor) => (f === "bash" ? "sh" : "ps1");

const overlay = tool({
  kh: "ឧបករណ៍បង្កើតបណ្តាញ Overlay របស់ Docker Swarm",
  ov: [
    "Generates docker network create --driver overlay with subnet, gateway, attachable, internal and encryption options, and the firewall ports the overlay needs.",
    "បង្កើត docker network create --driver overlay ជាមួយជម្រើស subnet gateway attachable internal និងការអ៊ីនគ្រីប ព្រមទាំងច្រក firewall ដែល overlay ត្រូវការ។",
  ],
  use: ["Use it to give services a private network that spans all nodes.", "ប្រើវាដើម្បីផ្តល់ service នូវបណ្តាញឯកជនដែលគ្របដណ្តប់ node ទាំងអស់។"],
  limit: lim(
    "Encryption (--opt encrypted) uses IPsec and costs throughput; it needs ESP (protocol 50) between nodes. A subnet that overlaps your LAN or another network breaks routing: check docker network ls first.",
    "ការអ៊ីនគ្រីប (--opt encrypted) ប្រើ IPsec ហើយចំណាយ throughput៖ វាត្រូវការ ESP (protocol 50) រវាង node។ subnet ដែលត្រួត LAN ឬបណ្តាញផ្សេងធ្វើឱ្យ routing ខូច៖ ពិនិត្យ docker network ls ជាមុន។",
    "generated",
  ),
  options: [
    tx("name", "appnet", "Network name.", "ឈ្មោះបណ្តាញ។"),
    tx("subnet", "10.20.0.0/24", "Subnet CIDR (optional).", "subnet CIDR (ស្រេចចិត្ត)។"),
    tx("gateway", "", "Gateway address inside the subnet (optional).", "អាសយដ្ឋាន gateway ក្នុង subnet (ស្រេចចិត្ត)។"),
    bo("encrypted", false, "Encrypt overlay traffic between nodes.", "អ៊ីនគ្រីបចរាចរណ៍ overlay រវាង node។"),
    bo("attachable", false, "Allow standalone containers to attach.", "អនុញ្ញាតឱ្យ container ឯករាជ្យភ្ជាប់។"),
    bo("internal", false, "No outbound access outside the network.", "គ្មានការចូលដំណើរការចេញក្រៅបណ្តាញ។"),
  ],
  samples: [{}, { name: "backend", subnet: "10.30.0.0/24", gateway: "10.30.0.1", encrypted: true, attachable: true, internal: true }],
  related: ["docker-network-driver-reference", "docker-swarm-service-generator", "docker-firewall-setup-generator"],
  refs: ["networking", "swarm", "cli-reference"],
  run: (o) => {
    const name = ident(o.str("name", "appnet")!, "name");
    const sub = o.str("subnet", "")!;
    const gw = o.str("gateway", "")!;
    const cidr = /^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/;
    if (sub && !cidr.test(sub)) invalid("subnet");
    if (gw && !/^\d{1,3}(\.\d{1,3}){3}$/.test(gw)) invalid("gateway");
    if (gw && !sub) invalid("gateway needs a subnet");
    const parts = [
      "docker network create --driver overlay",
      ...(o.bool("attachable", false) ? ["--attachable"] : []),
      ...(o.bool("internal", false) ? ["--internal"] : []),
      ...(o.bool("encrypted", false) ? ["--opt encrypted"] : []),
      ...(sub ? [`--subnet ${sub}`] : []),
      ...(gw ? [`--gateway ${gw}`] : []),
      name,
    ];
    const L = [
      "# Check for overlaps first: docker network ls; docker network inspect --format '{{json .IPAM.Config}}' $(docker network ls -q)",
      parts.join(" \\\n  "),
      "",
      "# Firewall between nodes: 7946/tcp+udp, 4789/udp" + (o.bool("encrypted", false) ? ", and ESP (IP protocol 50)" : ""),
      `# Remove later (only when no service uses it): docker network rm ${name}`,
    ];
    return out(L.join("\n"), "overlay-network.sh", {}, T);
  },
});

const secrets = tool({
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Docker Swarm Secrets",
  ov: [
    "Generates docker secret create commands that read the value from standard input or a file, never from the command line, with the matching --secret flag and the file path inside the container.",
    "បង្កើតពាក្យបញ្ជា docker secret create ដែលអានតម្លៃពី standard input ឬឯកសារ មិនដែលពីបន្ទាត់ពាក្យបញ្ជា ជាមួយទង់ --secret ដែលត្រូវគ្នា និងផ្លូវឯកសារក្នុង container។",
  ],
  use: [
    "Use it to hand passwords, tokens and keys to services without putting them in environment variables.",
    "ប្រើវាដើម្បីប្រគល់ពាក្យសម្ងាត់ token និងសោទៅ service ដោយមិនដាក់ក្នុងអថេរបរិស្ថាន។",
  ],
  limit: lim(
    "Secrets are immutable: to rotate, create a new name (db_password_v2) and update the service. They are encrypted in the Raft log and only in memory (tmpfs) inside the task. Anyone with manager access can read them back via a service they control.",
    "secrets មិនអាចផ្លាស់ប្តូរ៖ ដើម្បីបង្វិល បង្កើតឈ្មោះថ្មី (db_password_v2) ហើយធ្វើបច្ចុប្បន្នភាព service។ ពួកវាត្រូវបានអ៊ីនគ្រីបក្នុង Raft log និងនៅក្នុងអង្គចងចាំ (tmpfs) តែក្នុង task។ អ្នកដែលមានសិទ្ធិ manager អាចអានវាវិញតាម service ដែលពួកគេគ្រប់គ្រង។",
    "generated",
    "secrets",
  ),
  sensitive: true,
  input: true,
  options: [
    inputD("Secret names, one per line.", "ឈ្មោះ secret មួយក្នុងមួយបន្ទាត់។"),
    se(
      "source",
      ["stdin-env", "file"],
      "stdin-env",
      "Where the value comes from: an environment variable (stdin) or a file.",
      "ប្រភពតម្លៃ៖ អថេរបរិស្ថាន (stdin) ឬឯកសារ។",
    ),
    tx(
      "filePrefix",
      "./secrets/",
      "Directory of the files when the source is file (name.txt per secret).",
      "ថតនៃឯកសារពេលប្រភពជាឯកសារ (name.txt ក្នុងមួយ secret)។",
    ),
    shellOpt,
  ],
  samples: [{ input: "db_password\napi_key" }, { input: "tls_key", source: "file", filePrefix: "/root/secrets/", shell: "powershell" }],
  related: ["docker-secrets-reference", "docker-swarm-configs-generator", "docker-swarm-service-generator"],
  refs: ["swarm-secrets", "compose-secrets", "swarm"],
  run: (o, text) => {
    const names = items(text.replace(/\r?\n/g, ","), 50).map((n) => ident(n, "secret"));
    if (!names.length) invalid("no secret");
    const f = o.str("shell", "bash") as Flavor;
    const file = o.str("source", "stdin-env", false, ["stdin-env", "file"]) === "file";
    const prefix = oneLine(o.str("filePrefix", "./secrets/")!, "filePrefix", 200);
    if (/["'`$]/.test(prefix)) invalid("filePrefix");
    const sc = new Script(f, "Create swarm secrets (run on a manager)", false);
    for (const n of names) {
      const v = n.toUpperCase().replace(/[^A-Z0-9]/g, "_");
      if (file) sc.raw(`docker secret create ${n} ${f === "bash" ? shq(`${prefix}${n}.txt`) : `'${prefix}${n}.txt'`}`);
      else
        sc.comment(`Set ${v}_VALUE in your shell or CI first; it is never written here.`).raw(
          f === "bash" ? `printf '%s' "$${v}_VALUE" | docker secret create ${n} -` : `$env:${v}_VALUE | docker secret create ${n} -`,
        );
    }
    sc.blank().comment("Use in a service (the file appears at /run/secrets/NAME):");
    for (const n of names) sc.comment(`  --secret source=${n},target=${n},mode=0400`);
    sc.comment(
      "Rotate: create NAME_v2, docker service update --secret-rm NAME --secret-add source=NAME_v2,target=NAME SERVICE, then docker secret rm NAME",
    );
    sc.comment("List (names only, values cannot be read back): docker secret ls");
    return out(sc.toString(), `swarm-secrets.${ext(f)}`, { secrets: names.length }, T);
  },
});

const configs = tool({
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Docker Swarm Configs",
  ov: [
    "Generates docker config create commands for non-sensitive configuration files (nginx.conf, app settings), the --config flag to mount them, and the rotate steps.",
    "បង្កើតពាក្យបញ្ជា docker config create សម្រាប់ឯកសារកំណត់រចនាសម្ព័ន្ធដែលមិនសម្ងាត់ (nginx.conf ការកំណត់កម្មវិធី) ទង់ --config ដើម្បី mount ពួកវា និងជំហានបង្វិល។",
  ],
  use: [
    "Use it to ship configuration files to services without baking them into the image.",
    "ប្រើវាដើម្បីបញ្ជូនឯកសារកំណត់រចនាសម្ព័ន្ធទៅ service ដោយមិនដាក់ក្នុង image។",
  ],
  limit: lim(
    "Configs are not encrypted: never put passwords or keys in them, use secrets. They are immutable like secrets and limited to 500 KB.",
    "configs មិនត្រូវបានអ៊ីនគ្រីបទេ៖ កុំដាក់ពាក្យសម្ងាត់ ឬសោក្នុងវា ប្រើ secrets។ ពួកវាមិនអាចផ្លាស់ប្តូរដូច secrets ហើយកំណត់ត្រឹម 500 KB។",
    "generated",
  ),
  input: true,
  options: [
    inputD("One per line: name=path, for example nginx_conf=./nginx.conf", "មួយក្នុងមួយបន្ទាត់៖ name=path ឧទាហរណ៍ nginx_conf=./nginx.conf"),
    tx(
      "target",
      "/etc/app/",
      "Directory inside the container (the file is mounted as DIR/name).",
      "ថតក្នុង container (ឯកសារត្រូវបាន mount ជា DIR/name)។",
    ),
  ],
  samples: [
    { input: "nginx_conf=./nginx.conf" },
    { input: "app_settings=./config/app.json\nlogging=./config/log.yaml", target: "/srv/conf/" },
  ],
  related: ["docker-swarm-secrets-generator", "docker-swarm-stack-generator", "docker-swarm-service-generator"],
  refs: ["swarm", "compose-file", "cli-reference"],
  run: (o, text) => {
    const tgt = oneLine(o.str("target", "/etc/app/")!, "target", 200);
    if (!/^\/[A-Za-z0-9_./-]*$/.test(tgt)) invalid("target");
    const dir = tgt.endsWith("/") ? tgt : `${tgt}/`;
    const L: string[] = [];
    const flags: string[] = [];
    for (const l of items(text.replace(/\r?\n/g, ","), 50)) {
      const m = /^([A-Za-z0-9][A-Za-z0-9_.-]*)=([^"'`$\s]+)$/.exec(l);
      if (!m) invalid(`config: ${l.slice(0, 40)}`);
      L.push(`docker config create ${m![1]} ${m![2]}`);
      flags.push(`  --config source=${m![1]},target=${dir}${m![1]}`);
    }
    L.push(
      "",
      "# Mount in a service:",
      ...flags.map((x) => `#${x}`),
      "# Rotate: create NAME_v2 from the new file, update the service with --config-rm NAME --config-add source=NAME_v2,target=..., then docker config rm NAME",
      "# Inspect (not secret): docker config inspect --pretty NAME",
    );
    return out(L.join("\n"), "swarm-configs.sh", {}, T);
  },
});

const placement = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ទីតាំង Docker Swarm Placement",
  ov: [
    "Generates --constraint and --placement-pref flags (and the Compose deploy.placement block) from node role, hostname and label conditions, and the docker node update commands that create the labels.",
    "បង្កើតទង់ --constraint និង --placement-pref (និងប្លុក Compose deploy.placement) ពីលក្ខខណ្ឌតួនាទី hostname និង label របស់ node និងពាក្យបញ្ជា docker node update ដែលបង្កើត label។",
  ],
  use: [
    "Use it to pin databases to labelled nodes, keep apps off managers and spread replicas across zones.",
    "ប្រើវាដើម្បីភ្ជាប់មូលដ្ឋានទិន្នន័យទៅ node ដែលមាន label រក្សាកម្មវិធីឱ្យឆ្ងាយពី manager និងចែកចាយ replica ឆ្លងតំបន់។",
  ],
  limit: lim(
    "A constraint no node satisfies leaves tasks pending forever. Constraints only decide where a task starts; they do not move a running task when labels change until it is rescheduled.",
    "ការកំណត់ដែលគ្មាន node បំពេញទុក task ឱ្យរង់ចាំជារៀងរហូត។ ការកំណត់សម្រេចតែកន្លែងដែល task ចាប់ផ្តើម៖ វាមិនផ្លាស់ទី task ដែលកំពុងរត់ពេល label ផ្លាស់ប្តូរទេ រហូតដល់វាត្រូវបានកំណត់កាលវិភាគឡើងវិញ។",
    "generated",
  ),
  input: true,
  options: [
    inputD(
      "Constraints, one per line: node.role==worker, node.labels.disk==ssd, node.hostname!=old-1",
      "ការកំណត់ មួយក្នុងមួយបន្ទាត់៖ node.role==worker, node.labels.disk==ssd, node.hostname!=old-1",
    ),
    tx("spread", "node.labels.zone", "Spread replicas evenly over this label (optional).", "ចែកចាយ replica ស្មើគ្នាលើ label នេះ (ស្រេចចិត្ត)។"),
  ],
  samples: [{ input: "node.role==worker\nnode.labels.disk==ssd" }, { input: "node.labels.zone!=c", spread: "node.labels.zone" }],
  related: [
    "docker-swarm-node-configuration-generator",
    "docker-swarm-service-generator",
    "docker-swarm-high-availability-configuration-generator",
  ],
  refs: REFS,
  run: (o, text) => {
    const cs = items(text.replace(/\r?\n/g, ","), 30).map(constraint);
    const sp = o.str("spread", "")!.trim();
    if (sp && !/^(node|engine)\.labels\.[A-Za-z0-9_.-]+$/.test(sp)) invalid("spread");
    const labels = [...new Set(cs.map((c) => /^node\.labels\.([A-Za-z0-9_.-]+)/.exec(c)?.[1]).filter(Boolean))] as string[];
    const L = [
      "# Flags for docker service create / update:",
      ...cs.map((c) => `--constraint ${shq(c)}`),
      ...(sp ? [`--placement-pref ${shq(`spread=${sp}`)}`] : []),
      "",
      "# Compose / stack file:",
      "deploy:",
      "  placement:",
      "    constraints:",
      ...cs.map((c) => `      - ${c}`),
      ...(sp ? ["    preferences:", `      - spread: ${sp}`] : []),
      "",
      "# Create the labels the constraints need (on a manager):",
      ...labels.map((l) => `docker node update --label-add ${l}=VALUE NODE`),
      "",
      "# Check where tasks landed: docker service ps SERVICE --format '{{.Name}} {{.Node}} {{.CurrentState}}'",
    ];
    return out(L.join("\n"), "placement.txt", {}, T);
  },
});

const resources = tool({
  kh: "ឧបករណ៍បង្កើតដែនកំណត់ធនធាន Docker Swarm",
  ov: [
    "Generates CPU and memory limits and reservations for a service as docker service flags and as the Compose deploy.resources block, and explains the difference: reservations schedule, limits enforce.",
    "បង្កើតដែនកំណត់ និងការកក់ CPU និងអង្គចងចាំសម្រាប់ service ជាទង់ docker service និងជាប្លុក Compose deploy.resources ហើយពន្យល់ភាពខុសគ្នា៖ ការកក់កំណត់កាលវិភាគ ដែនកំណត់បង្ខំ។",
  ],
  use: ["Use it so one service cannot starve the others on a node.", "ប្រើវាដើម្បី service មួយមិនអាចដកជីវិត service ផ្សេងលើ node។"],
  limit: lim(
    "The numbers are inputs, not measurements: observe real use (docker stats) before you set them. A memory limit below real use gets the task OOM-killed; reservations larger than free capacity leave tasks pending.",
    "លេខគឺជាធាតុបញ្ចូល មិនមែនការវាស់វែងទេ៖ សង្កេតការប្រើពិត (docker stats) មុនកំណត់។ ដែនកំណត់អង្គចងចាំក្រោមការប្រើពិតធ្វើឱ្យ task ត្រូវសម្លាប់ដោយ OOM៖ ការកក់ធំជាងសមត្ថភាពទំនេរទុក task ឱ្យរង់ចាំ។",
    "generated",
  ),
  options: serviceOptions.filter((x) => ["name", "limitCpu", "limitMemory", "reserveCpu", "reserveMemory"].includes(x.name)),
  samples: [
    { limitCpu: "0.5", limitMemory: "256M", reserveCpu: "0.25", reserveMemory: "128M" },
    { name: "db", limitCpu: "2", limitMemory: "2G", reserveMemory: "1G" },
  ],
  related: ["docker-resource-limit-reference", "docker-container-oom-error-analyzer", "docker-swarm-service-scale-generator"],
  refs: ["resource-constraints", "swarm", "cli-reference"],
  run: (o) => {
    const s = readService(o);
    if (!s.limitCpu && !s.limitMem && !s.reserveCpu && !s.reserveMem) invalid("set at least one value");
    const L = [
      `# docker service update ${s.name}`,
      ...[
        ["--limit-cpu", s.limitCpu],
        ["--limit-memory", s.limitMem],
        ["--reserve-cpu", s.reserveCpu],
        ["--reserve-memory", s.reserveMem],
      ]
        .filter((x) => x[1])
        .map(([f, v]) => `  ${f} ${v} \\`),
      `  ${s.name}`,
      "",
      "# Compose / stack file:",
      "deploy:",
      "  resources:",
      ...(s.limitCpu || s.limitMem
        ? ["    limits:", ...(s.limitCpu ? [`      cpus: '${s.limitCpu}'`] : []), ...(s.limitMem ? [`      memory: ${s.limitMem}`] : [])]
        : []),
      ...(s.reserveCpu || s.reserveMem
        ? [
            "    reservations:",
            ...(s.reserveCpu ? [`      cpus: '${s.reserveCpu}'`] : []),
            ...(s.reserveMem ? [`      memory: ${s.reserveMem}`] : []),
          ]
        : []),
      "",
      pick([
        "# Reservations decide which node can host a task; limits are enforced at runtime (CPU throttled, memory OOM-killed).",
        "# ការកក់កំណត់ថា node ណាអាចផ្ទុក task៖ ដែនកំណត់ត្រូវបានបង្ខំពេលដំណើរការ (CPU ត្រូវបានកាត់បន្ថយ អង្គចងចាំ OOM-kill)។",
      ]),
    ];
    return out(L.join("\n"), "resources.txt", {}, T);
  },
});

const rolling = tool({
  kh: "ឧបករណ៍បង្កើតការ Rolling Update របស់ Docker Swarm",
  ov: [
    "Generates update and rollback policy flags and the Compose update_config and rollback_config blocks: parallelism, delay, monitor period, failure ratio, failure action and start-first or stop-first order.",
    "បង្កើតទង់គោលនយោបាយ update និង rollback និងប្លុក Compose update_config និង rollback_config៖ parallelism ការពន្យារពេល រយៈពេលតាមដាន សមាមាត្របរាជ័យ សកម្មភាពបរាជ័យ និងលំដាប់ start-first ឬ stop-first។",
  ],
  use: ["Use it to make updates gradual and self-healing.", "ប្រើវាដើម្បីធ្វើឱ្យការធ្វើបច្ចុប្បន្នភាពបន្តិចម្តងៗ និងជួសជុលខ្លួនឯង។"],
  limit: lim(
    "Automatic rollback only works when tasks can be judged: add a health check or a monitor period long enough to see a crash. start-first needs spare capacity and cannot be used with fixed published host ports.",
    "rollback ស្វ័យប្រវត្តិដំណើរការតែពេល task អាចត្រូវបានវិនិច្ឆ័យ៖ បន្ថែម health check ឬរយៈពេលតាមដានវែងល្មមឃើញការគាំង។ start-first ត្រូវការសមត្ថភាពបម្រុង ហើយមិនអាចប្រើជាមួយច្រក host ដែលបោះពុម្ពថេរទេ។",
    "generated",
  ),
  options: [
    tx("name", "web", "Service name.", "ឈ្មោះ service។"),
    nu("parallelism", 1, 0, 100, "Tasks updated at once (0 = all).", "task ដែលធ្វើបច្ចុប្បន្នភាពក្នុងពេលតែមួយ (0 = ទាំងអស់)។"),
    tx("delay", "10s", "Delay between batches.", "ការពន្យារពេលរវាងបាច់។"),
    tx("monitor", "30s", "Time to watch each task after it starts.", "ពេលវេលាតាមដាន task នីមួយៗបន្ទាប់ពីចាប់ផ្តើម។"),
    tx("maxFailureRatio", "0.1", "Failure ratio that triggers the failure action (0 to 1).", "សមាមាត្របរាជ័យដែលបង្កសកម្មភាពបរាជ័យ (0 ដល់ 1)។"),
    se("failureAction", ["pause", "continue", "rollback"], "rollback", "On failure.", "ពេលបរាជ័យ។"),
    se("order", ["stop-first", "start-first"], "start-first", "Order.", "លំដាប់។"),
  ],
  samples: [
    {},
    { name: "api", parallelism: 2, delay: "30s", monitor: "60s", maxFailureRatio: "0.25", failureAction: "pause", order: "stop-first" },
  ],
  related: ["docker-swarm-service-update-generator", "docker-swarm-health-check-generator", "docker-swarm-service-rollback-generator"],
  refs: REFS,
  run: (o) => {
    const n = ident(o.str("name", "web")!, "name");
    const d = o.str("delay", "10s")!;
    const m = o.str("monitor", "30s")!;
    const r = o.str("maxFailureRatio", "0.1")!;
    for (const v of [d, m]) if (!/^\d{1,4}(ns|us|ms|s|m|h)$/.test(v)) invalid(`duration: ${v.slice(0, 10)}`);
    if (!/^(0(\.\d{1,3})?|1(\.0+)?)$/.test(r)) invalid("maxFailureRatio");
    const p = o.int("parallelism", 1, 0, 100);
    const fa = o.str("failureAction", "rollback", false, ["pause", "continue", "rollback"])!;
    const ord = o.str("order", "start-first", false, ["stop-first", "start-first"])!;
    const L = [
      `docker service update \\`,
      `  --update-parallelism ${p} --update-delay ${d} --update-monitor ${m} \\`,
      `  --update-max-failure-ratio ${r} --update-failure-action ${fa} --update-order ${ord} \\`,
      `  --rollback-parallelism 1 --rollback-delay 0s --rollback-monitor ${m} --rollback-order stop-first \\`,
      `  ${n}`,
      "",
      "# Compose / stack file:",
      "deploy:",
      "  update_config:",
      `    parallelism: ${p}`,
      `    delay: ${d}`,
      `    monitor: ${m}`,
      `    max_failure_ratio: ${r}`,
      `    failure_action: ${fa}`,
      `    order: ${ord}`,
      "  rollback_config:",
      "    parallelism: 1",
      "    delay: 0s",
      `    monitor: ${m}`,
      "    order: stop-first",
    ];
    return out(L.join("\n"), "rolling-update.txt", {}, T);
  },
});

const health = tool({
  kh: "ឧបករណ៍បង្កើត Health Check របស់ Docker Swarm",
  ov: [
    "Generates a health check for a Swarm service as docker service flags, the Compose healthcheck block and a Dockerfile HEALTHCHECK, with a sensible interval, timeout, retries and start period.",
    "បង្កើត health check សម្រាប់ service Swarm ជាទង់ docker service ប្លុក Compose healthcheck និង HEALTHCHECK ក្នុង Dockerfile ជាមួយ interval timeout retries និង start period សមរម្យ។",
  ],
  use: [
    "Use it so rolling updates wait for healthy tasks and unhealthy tasks are replaced.",
    "ប្រើវាដើម្បីការធ្វើបច្ចុប្បន្នភាព rolling រង់ចាំ task healthy ហើយ task មិន healthy ត្រូវបានជំនួស។",
  ],
  limit: lim(
    "The command runs inside the container, so it needs curl or wget in the image. A check that is too strict replaces healthy tasks; a check that only tests the process proves little.",
    "ពាក្យបញ្ជាដំណើរការក្នុង container ដូច្នេះត្រូវការ curl ឬ wget ក្នុង image។ ការពិនិត្យតឹងពេកជំនួស task healthy៖ ការពិនិត្យដែលសាកល្បងតែដំណើរការបង្ហាញតិចតួច។",
    "generated",
  ),
  options: [
    tx("name", "web", "Service name.", "ឈ្មោះ service។"),
    tx("cmd", "curl -fsS http://localhost:8080/health || exit 1", "Command that exits 0 when healthy.", "ពាក្យបញ្ជាដែលចេញ 0 ពេល healthy។"),
    tx("interval", "30s", "Interval.", "interval។"),
    tx("timeout", "5s", "Timeout.", "timeout។"),
    nu("retries", 3, 1, 20, "Failures before unhealthy.", "ការបរាជ័យមុន unhealthy។"),
    tx("startPeriod", "20s", "Start period (failures ignored).", "start period (ការបរាជ័យមិនអើពើ)។"),
  ],
  samples: [{}, { name: "api", cmd: "wget -qO- http://localhost:3000/ready || exit 1", interval: "15s", retries: 5 }],
  related: ["docker-health-check-reference", "docker-container-health-check-error-analyzer", "docker-swarm-rolling-update-generator"],
  refs: ["dockerfile-reference", "compose-file", "swarm"],
  run: (o) => {
    const n = ident(o.str("name", "web")!, "name");
    const cmd = o.str("cmd", "")!;
    if (!cmd || cmd.length > 300 || /[\r\n\0"]/.test(cmd)) invalid("cmd");
    const ds = ["interval", "timeout", "startPeriod"].map((k) => o.str(k, k === "interval" ? "30s" : k === "timeout" ? "5s" : "20s")!);
    for (const v of ds) if (!/^\d{1,4}(ns|us|ms|s|m|h)$/.test(v)) invalid(`duration: ${v.slice(0, 10)}`);
    const r = o.int("retries", 3, 1, 20);
    const L = [
      `docker service update --health-cmd ${shq(cmd)} --health-interval ${ds[0]} --health-timeout ${ds[1]} --health-retries ${r} --health-start-period ${ds[2]} ${n}`,
      "",
      "# Compose / stack file:",
      "healthcheck:",
      `  test: ["CMD-SHELL", "${cmd}"]`,
      `  interval: ${ds[0]}`,
      `  timeout: ${ds[1]}`,
      `  retries: ${r}`,
      `  start_period: ${ds[2]}`,
      "",
      "# Dockerfile:",
      `HEALTHCHECK --interval=${ds[0]} --timeout=${ds[1]} --start-period=${ds[2]} --retries=${r} CMD ${cmd}`,
      "",
      `# Watch: docker service ps ${n}   (unhealthy tasks are shut down and replaced)`,
    ];
    return out(L.join("\n"), "healthcheck.txt", {}, T);
  },
});

// ------------------------------------------------------------------------------------------------- topology
function parseNodeLs(text: string) {
  const rows = text.split(/\r?\n/).filter((l) => l.trim());
  const h = rows.findIndex((l) => /\bHOSTNAME\b/.test(l) && /\bSTATUS\b/.test(l));
  if (h < 0) return [];
  const head = rows[h];
  const cols = ["ID", "HOSTNAME", "STATUS", "AVAILABILITY", "MANAGER STATUS", "ENGINE VERSION"]
    .map((c) => [c, head.indexOf(c)] as const)
    .filter((c) => c[1] >= 0);
  return rows.slice(h + 1, h + 501).map((r) => {
    const rec: Record<string, string> = {};
    cols.forEach(([c, at], i) => {
      rec[c] = r.slice(at, i + 1 < cols.length ? cols[i + 1][1] : undefined).trim();
    });
    rec.self = r.includes("*") ? "yes" : "";
    rec.ID = (rec.ID ?? "").replace(/\*/g, "").trim();
    return rec;
  });
}
const topology = tool({
  kh: "ឧបករណ៍បង្ហាញរចនាសម្ព័ន្ធ Docker Swarm",
  ov: [
    "Draws a Docker Swarm cluster from docker node ls output (or docker node inspect JSON): managers and workers, leader, status and availability as a text tree and a Mermaid diagram.",
    "គូរ cluster Docker Swarm ពីលទ្ធផល docker node ls (ឬ JSON docker node inspect)៖ manager និង worker leader ស្ថានភាព និងភាពអាចរកបានជាមែកធាងអត្ថបទ និងដ្យាក្រាម Mermaid។",
  ],
  use: ["Use it to document or explain a cluster in a ticket.", "ប្រើវាដើម្បីចងក្រងឯកសារ ឬពន្យល់ cluster ក្នុងសំបុត្រ។"],
  limit: lim(
    "Draws only the nodes you paste, from one moment. It does not show which tasks run where.",
    "គូរតែ node ដែលអ្នកបិទភ្ជាប់ ពីពេលតែមួយ។ វាមិនបង្ហាញថា task ណាដំណើរការនៅឯណាទេ។",
    "pasted",
  ),
  input: true,
  options: [inputD("Paste docker node ls output or docker node inspect JSON.", "បិទភ្ជាប់លទ្ធផល docker node ls ឬ JSON docker node inspect។")],
  samples: [
    {
      input:
        "ID                            HOSTNAME   STATUS    AVAILABILITY   MANAGER STATUS   ENGINE VERSION\nabc123 *                      mgr-1      Ready     Active         Leader           28.0.4\ndef456                        mgr-2      Ready     Active         Reachable        28.0.4\nghi789                        wkr-1      Ready     Active                          28.0.4\njkl012                        wkr-2      Down      Drain                           27.5.1\n",
    },
    {
      input: JSON.stringify([
        {
          ID: "a1",
          Spec: { Role: "manager", Availability: "active" },
          Description: { Hostname: "m1" },
          Status: { State: "ready" },
          ManagerStatus: { Leader: true, Reachability: "reachable" },
        },
        { ID: "b2", Spec: { Role: "worker", Availability: "active" }, Description: { Hostname: "w1" }, Status: { State: "ready" } },
      ]),
    },
  ],
  related: ["docker-swarm-node-inspect-analyzer", "docker-swarm-configuration-analyzer", "docker-swarm-reference"],
  refs: REFS,
  run: (_o, text) => {
    interface N {
      host: string;
      role: "manager" | "worker";
      status: string;
      avail: string;
      mgr: string;
    }
    let nodes: N[] = [];
    const objs = parseInspect(text);
    if (objs?.length)
      nodes = objs.map((n) => ({
        host: str(obj(n.Description).Hostname) || str(n.ID).slice(0, 8),
        role: str(obj(n.Spec).Role) === "manager" ? "manager" : "worker",
        status: str(obj(n.Status).State) || "?",
        avail: str(obj(n.Spec).Availability) || "?",
        mgr: obj(n.ManagerStatus).Leader === true ? "Leader" : str(obj(n.ManagerStatus).Reachability),
      })) as N[];
    else
      nodes = parseNodeLs(text).map((r) => ({
        host: r.HOSTNAME || r.ID,
        role: r["MANAGER STATUS"] ? "manager" : "worker",
        status: r.STATUS ?? "?",
        avail: r.AVAILABILITY ?? "?",
        mgr: r["MANAGER STATUS"] ?? "",
      })) as N[];
    if (!nodes.length) invalid("no nodes found");
    const id = (h: string, i: number) => `n${i}_${h.replace(/[^A-Za-z0-9]/g, "")}`;
    const L = [
      `# ${pick(["Swarm topology", "រចនាសម្ព័ន្ធ Swarm"])}`,
      "",
      "```text",
      "swarm",
      ...["manager", "worker"].flatMap((r) => [
        `├── ${r}s`,
        ...nodes.filter((n) => n.role === r).map((n) => `│   ├── ${n.host}  [${n.status}, ${n.avail}${n.mgr ? `, ${n.mgr}` : ""}]`),
      ]),
      "```",
      "",
      "```mermaid",
      "graph TD",
      "  S((swarm))",
      ...nodes.flatMap((n, i) => [
        `  ${id(n.host, i)}["${n.host.replace(/"/g, "'")}<br/>${n.role} ${n.status} ${n.avail}${n.mgr === "Leader" ? "<br/>leader" : ""}"]`,
        `  S --> ${id(n.host, i)}`,
      ]),
      "```",
    ];
    const m = nodes.filter((n) => n.role === "manager").length;
    if (m && m % 2 === 0)
      L.push(
        "",
        pick([
          "Note: an even number of managers has no more fault tolerance than one fewer.",
          "ចំណាំ៖ ចំនួន manager គូមិនមានការអត់ឱនកំហុសច្រើនជាងមួយតិចជាងនោះទេ។",
        ]),
      );
    return out(L.join("\n"), "swarm-topology.md", { nodes: nodes.length }, "text/markdown");
  },
});

// ------------------------------------------------------------------------------------------------- configuration analyzer
const analyzer = tool({
  kh: "ឧបករណ៍វិភាគការកំណត់ Docker Swarm",
  ov: [
    "Reviews a stack file or docker service inspect JSON for production readiness: replicas, resource limits, health check, update and rollback policy, placement and published ports.",
    "ពិនិត្យឯកសារ stack ឬ JSON docker service inspect សម្រាប់ភាពរួចរាល់ production៖ replicas ដែនកំណត់ធនធាន health check គោលនយោបាយ update និង rollback ការកំណត់ទីតាំង និងច្រកដែលបោះពុម្ព។",
  ],
  use: ["Use it as a review before a stack goes to production.", "ប្រើវាជាការត្រួតពិនិត្យមុន stack ទៅ production។"],
  limit: lim(
    "Looks only at the pasted file or JSON; it cannot know your cluster's capacity or traffic. Findings are advice, not errors.",
    "មើលតែឯកសារ ឬ JSON ដែលបានបិទភ្ជាប់៖ វាមិនអាចដឹងសមត្ថភាព ឬចរាចរណ៍របស់ cluster អ្នកទេ។ លទ្ធផលគឺជាដំបូន្មាន មិនមែនកំហុសទេ។",
    "pasted",
  ),
  input: true,
  options: [
    inputD("Paste a stack (Compose) file or docker service inspect JSON.", "បិទភ្ជាប់ឯកសារ stack (Compose) ឬ JSON docker service inspect។"),
  ],
  samples: [
    {
      input:
        "services:\n  web:\n    image: nginx:1.27\n    deploy:\n      replicas: 1\n  api:\n    image: ghcr.io/acme/api:1.2.0\n    healthcheck:\n      test: [CMD, curl, -f, http://localhost/]\n    deploy:\n      replicas: 3\n      resources:\n        limits: { cpus: '0.5', memory: 256M }\n      update_config: { order: start-first, failure_action: rollback }\n      placement:\n        constraints: [node.role==worker]\n",
    },
    {
      input: JSON.stringify([
        {
          Spec: {
            Name: "web",
            Mode: { Replicated: { Replicas: 2 } },
            TaskTemplate: {
              ContainerSpec: { Image: "nginx:1.27@sha256:abc" },
              Resources: { Limits: { MemoryBytes: 268435456 } },
              Placement: { Constraints: ["node.role==worker"] },
            },
            UpdateConfig: { Parallelism: 1, FailureAction: "pause" },
          },
        },
      ]),
    },
  ],
  related: ["docker-swarm-stack-validator", "docker-swarm-high-availability-configuration-generator", "docker-swarm-troubleshooting-tool"],
  refs: REFS,
  run: (_o, text) => {
    const hits: string[] = [];
    const insp = text.trimStart().startsWith("[") || text.trimStart().startsWith("{") ? parseInspect(text) : null;
    const check = (
      name: string,
      reps: number | null,
      limits: boolean,
      health: boolean,
      update: boolean,
      rollback: boolean,
      place: boolean,
      image: string,
    ) => {
      if ((reps ?? 1) < 2)
        hits.push(
          `${name}: ${pick([
            `${reps ?? 1} replica: no redundancy during node failure or update.`,
            `មាន replica ចំនួន ${reps ?? 1}៖ គ្មាន replica បម្រុងពេល node មានបញ្ហា ឬពេលធ្វើបច្ចុប្បន្នភាព។`,
          ])}`,
        );
      if (!limits) hits.push(`${name}: ${pick(["no resource limits.", "គ្មានការកំណត់កម្រិតប្រើប្រាស់ធនធាន។"])}`);
      if (!health) hits.push(`${name}: ${pick(["no health check.", "គ្មានការត្រួតពិនិត្យស្ថានភាពដំណើរការ។"])}`);
      if (!update)
        hits.push(`${name}: ${pick(["no update policy (defaults: stop-first).", "គ្មានគោលការណ៍ធ្វើបច្ចុប្បន្នភាព (លំនាំដើម៖ stop-first)។"])}`);
      else if (!rollback) hits.push(`${name}: ${pick(["failure action is not rollback.", "ការកំណត់ពេលមានបញ្ហាមិនប្រើ rollback ទេ។"])}`);
      if (!place)
        hits.push(`${name}: ${pick(["no placement constraints (may run on managers).", "គ្មានលក្ខខណ្ឌកំណត់ទីតាំង (អាចដំណើរការលើ manager)។"])}`);
      if (!/[:@]/.test(image.split("/").pop() ?? "") || /:latest$/.test(image))
        hits.push(`${name}: ${pick(["image has no fixed version.", "image មិនបានកំណត់កំណែជាក់លាក់។"])}`);
    };
    if (insp?.length) {
      for (const s of insp) {
        const sp = obj(s.Spec);
        const tt = obj(sp.TaskTemplate);
        const reps = num(obj(obj(sp.Mode).Replicated).Replicas);
        check(
          str(sp.Name) || "service",
          reps,
          Object.keys(obj(obj(tt.Resources).Limits)).length > 0,
          !!obj(obj(tt.ContainerSpec).Healthcheck).Test,
          !!sp.UpdateConfig,
          str(obj(sp.UpdateConfig).FailureAction) === "rollback",
          (obj(tt.Placement).Constraints as unknown[] | undefined)?.length ? true : false,
          str(obj(tt.ContainerSpec).Image),
        );
      }
    } else {
      for (const [name, raw] of Object.entries(servicesOf(parseCompose(text)))) {
        const s = obj(raw);
        const d = obj(s.deploy);
        const uc = obj(d.update_config);
        check(
          name,
          num(d.replicas),
          !!obj(d.resources).limits,
          !!s.healthcheck,
          !!d.update_config,
          str(uc.failure_action) === "rollback",
          !!obj(d.placement).constraints,
          str(s.image),
        );
      }
    }
    const L = [
      `# ${pick(["Swarm configuration review", "ការពិនិត្យការកំណត់ Swarm"])}`,
      "",
      ...(hits.length
        ? hits.map((h) => `- ${h}`)
        : [pick(["Nothing to improve was found by these checks.", "មិនរកឃើញអ្វីត្រូវកែលម្អដោយការត្រួតពិនិត្យទាំងនេះទេ។"])]),
    ];
    return out(L.join("\n"), "swarm-review.md", { findings: hits.length }, "text/markdown");
  },
});

// ------------------------------------------------------------------------------------------------- HA
const ha = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ High Availability របស់ Docker Swarm",
  ov: [
    "Plans a highly available swarm: number of managers and the failures they tolerate, spreading managers and workers over zones, keeping workloads off managers, autolock and backup steps, with the commands.",
    "រៀបចំផែនការ swarm ដែលមាន high availability៖ ចំនួន manager និងការបរាជ័យដែលពួកវាអត់ឱន ការចែកចាយ manager និង worker ឆ្លងតំបន់ ការរក្សាបន្ទុកឱ្យឆ្ងាយពី manager autolock និងជំហាន backup ជាមួយពាក្យបញ្ជា។",
  ],
  use: ["Use it when you design or review a production cluster.", "ប្រើវាពេលអ្នករចនា ឬពិនិត្យ cluster production។"],
  limit: lim(
    "Quorum maths is exact (a majority of managers must be reachable); everything else is guidance. Spreading across zones helps only if the network between them is fast and reliable: Raft is sensitive to latency.",
    "គណិតវិទ្យា quorum គឺច្បាស់លាស់ (ភាគច្រើននៃ manager ត្រូវចូលដល់បាន)៖ អ្វីៗផ្សេងគឺជាការណែនាំ។ ការចែកចាយឆ្លងតំបន់ជួយតែបើបណ្តាញរវាងពួកវាលឿន និងអាចទុកចិត្តបាន៖ Raft ងាយរងឥទ្ធិពលពី latency។",
    "generated",
  ),
  options: [
    nu("managers", 3, 1, 9, "Number of managers.", "ចំនួន manager។"),
    nu("workers", 3, 0, 500, "Number of workers.", "ចំនួន worker។"),
    tx("zones", "a,b,c", "Zone names, comma separated.", "ឈ្មោះតំបន់ បំបែកដោយសញ្ញាក្បៀស។"),
    bo("drainManagers", true, "Keep application tasks off the managers (drain).", "រក្សា task កម្មវិធីឱ្យឆ្ងាយពី manager (drain)។"),
    bo("autolock", true, "Plan autolock.", "រៀបចំ autolock។"),
  ],
  samples: [{}, { managers: 5, workers: 10, zones: "eu1,eu2", drainManagers: false, autolock: false }],
  related: [
    "docker-swarm-initialization-command-generator",
    "docker-swarm-placement-constraint-generator",
    "docker-backup-and-restore-reference",
  ],
  refs: REFS,
  run: (o) => {
    const m = o.int("managers", 3, 1, 9);
    const w = o.int("workers", 3, 0, 500);
    const zones = items(o.str("zones", "a,b,c")!, 10).map((z) => ident(z, "zone"));
    if (!zones.length) invalid("zones");
    const quorum = Math.floor(m / 2) + 1;
    const tol = m - quorum;
    const L = [
      `# ${pick(["High availability plan", "ផែនការ high availability"])}`,
      "",
      `- ${pick(["Managers", "manager"])}: ${m}; quorum ${quorum}; ${pick(["tolerates the loss of", "អត់ឱនការបាត់បង់"])} ${tol} ${pick(["manager(s)", "manager"])}.`,
      `- ${pick(["Workers", "worker"])}: ${w}.`,
    ];
    if (m % 2 === 0)
      L.push(
        `- ${pick(["Warning: an even number of managers tolerates the same failures as one fewer and splits more easily in a network partition. Use an odd number.", "ព្រមាន៖ ចំនួន manager គូអត់ឱនការបរាជ័យដូចមួយតិចជាង ហើយបំបែកងាយជាងក្នុងការបែងចែកបណ្តាញ។ ប្រើចំនួនសេស។"])}`,
      );
    if (m === 1)
      L.push(
        `- ${pick(["A single manager is a single point of failure: the cluster cannot be changed while it is down.", "manager តែមួយគឺជាចំណុចបរាជ័យតែមួយ៖ cluster មិនអាចផ្លាស់ប្តូរពេលវាធ្លាក់។"])}`,
      );
    if (m > 7)
      L.push(
        `- ${pick(["More than 7 managers slows Raft consensus: Docker recommends at most 7.", "manager លើស 7 បន្ថយកិច្ចព្រមព្រៀង Raft៖ Docker ណែនាំអតិបរមា 7។"])}`,
      );
    L.push(
      "",
      `## ${pick(["Zones", "តំបន់"])}`,
      "",
      ...Array.from({ length: m }, (_, i) => `- manager-${i + 1}: zone ${zones[i % zones.length]}`),
      ...(w ? Array.from({ length: Math.min(w, 30) }, (_, i) => `- worker-${i + 1}: zone ${zones[i % zones.length]}`) : []),
    );
    L.push(
      "",
      "## Commands",
      "",
      "```sh",
      ...Array.from({ length: m }, (_, i) => `docker node update --label-add zone=${zones[i % zones.length]} manager-${i + 1}`),
      ...(o.bool("drainManagers", true)
        ? Array.from({ length: m }, (_, i) => `docker node update --availability drain manager-${i + 1}`)
        : []),
      ...(o.bool("autolock", true) ? ["docker swarm update --autolock=true   # save the printed unlock key outside the swarm"] : []),
      "# Spread replicas of each service over the zones:",
      "#   --placement-pref 'spread=node.labels.zone'",
      "# Back up (on a manager, with docker stopped there): /var/lib/docker/swarm",
      "```",
    );
    return out(L.join("\n"), "swarm-ha-plan.md", { quorum }, "text/markdown");
  },
});

// ------------------------------------------------------------------------------------------------- troubleshooting
const trouble = tool({
  kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Docker Swarm",
  ov: [
    "Matches pasted Swarm output or errors (no leader, pending tasks, overlay overlap, join failures, missing secrets, unlock) to known causes and read-only commands that confirm them.",
    "ផ្គូផ្គងលទ្ធផល ឬកំហុស Swarm ដែលបានបិទភ្ជាប់ (គ្មាន leader task រង់ចាំ overlay ត្រួតគ្នា ការចូលរួមបរាជ័យ secrets បាត់ ដោះសោ) ជាមួយមូលហេតុស្គាល់ និងពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលបញ្ជាក់វា។",
  ],
  use: ["Use it when a service will not start or a node will not join.", "ប្រើវាពេល service មិនចាប់ផ្តើម ឬ node មិនចូលរួម។"],
  limit: lim(
    "Pattern matching on common messages; a clean result does not prove the cluster is healthy. Suggestions never include --force-new-cluster unless quorum is lost, and then only after a backup.",
    "ការផ្គូផ្គងលំនាំលើសារទូទៅ៖ លទ្ធផលស្អាតមិនបញ្ជាក់ថា cluster មានសុខភាពល្អទេ។ ការណែនាំមិនរួមបញ្ចូល --force-new-cluster ទេលើកលែងតែ quorum បាត់ ហើយបន្ទាប់ពី backup។",
    "pasted",
  ),
  input: true,
  options: [
    inputD("Paste docker service ps, docker node ls, error messages or logs.", "បិទភ្ជាប់ docker service ps docker node ls សារកំហុស ឬ log។"),
  ],
  samples: [
    {
      input:
        "Error response from daemon: rpc error: code = Unknown desc = The swarm does not have a leader. It's possible that too few managers are online.",
    },
    {
      input:
        'ID   NAME    IMAGE   NODE   DESIRED STATE   CURRENT STATE   ERROR\nx1   web.1   nginx   -      Running         Pending 5 minutes ago   "no suitable node (scheduling constraints not satisfied on 3 nodes)"',
    },
  ],
  related: ["docker-swarm-node-inspect-analyzer", "docker-swarm-topology-visualizer", "docker-troubleshooting-reference"],
  refs: REFS,
  run: (_o, text) => {
    const r = scan(text, ["swarm", "network", "port", "pull"]);
    return out(renderFindings("Swarm Troubleshooting", r), "swarm-troubleshooting.md", { findings: r.findings.length }, "text/markdown");
  },
});

export const swarmMore: Record<string, DockerTool> = {
  "docker-swarm-overlay-network-generator": overlay,
  "docker-swarm-secrets-generator": secrets,
  "docker-swarm-configs-generator": configs,
  "docker-swarm-placement-constraint-generator": placement,
  "docker-swarm-resource-limit-generator": resources,
  "docker-swarm-rolling-update-generator": rolling,
  "docker-swarm-health-check-generator": health,
  "docker-swarm-topology-visualizer": topology,
  "docker-swarm-configuration-analyzer": analyzer,
  "docker-swarm-high-availability-configuration-generator": ha,
  "docker-swarm-troubleshooting-tool": trouble,
};
